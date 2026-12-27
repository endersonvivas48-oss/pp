/**
 * Capa de abstracción IndexedDB tipo Dexie / Promise-based Database Engine
 * Provee transacciones asíncronas basadas en promesas, cero bloqueos en el hilo principal
 * y soporte resiliente offline para inventario de dados, orbes, progresos y personalización.
 *
 * Garantías de sincronización multi-almacenamiento:
 * 1. Circuit-breaker de disponibilidad de IndexedDB (evita timeouts repetidos si IDB está desactivado o bloqueado).
 * 2. Sobres versionados con marca de tiempo (`updatedAt`) en IDB, respaldo `localStorage` y memoria volátil
 *    para elegir siempre la versión más reciente y evitar que datos viejos sobreescriban guardados más nuevos.
 * 3. Limpieza inmediata de claves `idb_fallback_*` obsoletas en `localStorage` en cuanto IDB confirma escritura
 *    (y soporte `skipLocalStorageFallback` para claves que ya poseen clave canónica propia en `localStorage`).
 * 4. Reconciliación automática: si IDB vuelve a estar disponible tras guardar offline/sin IDB, re-hidrata IDB
 *    desde el respaldo más reciente y elimina el espejo temporal.
 */

const DB_NAME = 'TorneoCampeonesDB';
const DB_VERSION = 1;
const IDB_RETRY_COOLDOWN_MS = 30_000;

export type DexieStoreName = 'gameProgress' | 'inventory' | 'customization';

export interface DBRecord<T = unknown> {
  key: string;
  data: T;
  updatedAt: number;
}

export interface DBReadResult<T = unknown> {
  data: T;
  updatedAt: number;
  source: 'idb' | 'localStorage' | 'memory';
}

export interface DBSetOptions {
  /**
   * Si es `true`, cuando IndexedDB no esté disponible no se escribirá una copia duplicada
   * en `localStorage` bajo `idb_fallback_*` (útil cuando el llamador ya persiste la clave canónica
   * en `localStorage`, evitando triplicar cuota y crear copias divergentes).
   */
  skipLocalStorageFallback?: boolean;
  /** Marca de tiempo explícita (ms) para mantener coherencia atómica entre múltiples claves de un guardado. */
  updatedAt?: number;
}

interface FallbackEnvelope<T = unknown> {
  __dexieEnvelope: true;
  data: T;
  updatedAt: number;
}

interface MemoryEntry<T = unknown> {
  data: T;
  updatedAt: number;
}

/** Campos de los registros que inspecciona la purga de caché. */
interface StoredRecordMeta {
  playerName?: string;
  timestamp?: number;
  lastSavedTimestamp?: number;
  schemaVersion?: number;
  status?: string;
  completed?: boolean;
  expiresAt?: number;
  campaignsProgress?: Record<string | number, StoredRecordMeta | undefined>;
  playerDeck?: unknown[];
  orbBank?: unknown[];
  forgeInventory?: Record<string, unknown>;
  masterCustomization?: Record<string, unknown>;
  tieredAchievements?: unknown[];
}

interface RecordFreshness {
  updatedAt: number;
  schemaVersion: number;
}

interface ParsedCanonicalRecord extends RecordFreshness {
  data: unknown;
}

const VALID_STORES: readonly DexieStoreName[] = ['gameProgress', 'inventory', 'customization'];

const DIRECT_CANONICAL_STORAGE_KEYS: Record<string, string> = {
  gameProgress_main_save: 'dungeon_dice_save',
  gameProgress_player_profile_save: 'dungeon_dice_player_profile',
  gameProgress_story_mode_save: 'dungeon_dice_story_save',
};

const EMBEDDED_PROFILE_FIELD_BY_STORE_KEY: Record<string, keyof StoredRecordMeta> = {
  inventory_player_deck: 'playerDeck',
  inventory_player_orbs: 'orbBank',
  inventory_forge_inventory: 'forgeInventory',
  customization_master_piece: 'masterCustomization',
  customization_tiered_achievements: 'tieredAchievements',
};

function isFallbackEnvelope<T>(raw: unknown): raw is FallbackEnvelope<T> {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      (raw as { __dexieEnvelope?: unknown }).__dexieEnvelope === true &&
      'data' in raw
  );
}

function inferRecordTimestamp(data: unknown): number {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 0;
  const obj = data as { timestamp?: unknown; lastSavedTimestamp?: unknown; updatedAt?: unknown };
  for (const field of [obj.timestamp, obj.lastSavedTimestamp, obj.updatedAt]) {
    if (typeof field === 'number' && Number.isFinite(field) && field > 0) {
      return field;
    }
  }
  return 0;
}

function resolveRecordUpdatedAt(explicitUpdatedAt: unknown, data: unknown): number {
  if (
    typeof explicitUpdatedAt === 'number' &&
    Number.isFinite(explicitUpdatedAt) &&
    explicitUpdatedAt > 0
  ) {
    return explicitUpdatedAt;
  }
  return inferRecordTimestamp(data);
}

function inferRecordSchemaVersion(data: unknown): number {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 0;
  const v = (data as { schemaVersion?: unknown }).schemaVersion;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
}

function compareRecordFreshness(a: RecordFreshness, b: RecordFreshness): number {
  if (a.updatedAt !== b.updatedAt) {
    return a.updatedAt - b.updatedAt;
  }
  return a.schemaVersion - b.schemaVersion;
}

function parseFallbackStorageKey(
  storageKey: string
): { storeName: DexieStoreName; key: string } | null {
  for (const storeName of VALID_STORES) {
    const prefix = `idb_fallback_${storeName}_`;
    if (storageKey.startsWith(prefix) && storageKey.length > prefix.length) {
      return { storeName, key: storageKey.slice(prefix.length) };
    }
  }
  return null;
}

function parseCampaignSlotIndex(key: string): number | null {
  const match = /^campaign_(\d+)_slot$/.exec(key);
  if (!match) return null;
  const idx = parseInt(match[1], 10);
  return Number.isFinite(idx) ? idx : null;
}

function getDirectCanonicalLocalStorageKey(
  storeName: DexieStoreName,
  key: string
): string | null {
  const direct = DIRECT_CANONICAL_STORAGE_KEYS[`${storeName}_${key}`];
  if (direct) return direct;
  if (storeName === 'gameProgress') {
    const campIdx = parseCampaignSlotIndex(key);
    if (campIdx !== null) {
      return `dungeon_dice_campaign_${campIdx}_save`;
    }
  }
  return null;
}

function hasValidDirectCanonicalShape(
  storeName: DexieStoreName,
  key: string,
  data: unknown
): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const obj = data as Record<string, unknown>;
  if (storeName === 'gameProgress') {
    if (key === 'main_save' || key === 'player_profile_save') {
      return typeof obj.playerName === 'string' && obj.playerName.trim().length > 0;
    }
    if (key === 'story_mode_save') {
      return Boolean(obj.storyProgress && typeof obj.storyProgress === 'object');
    }
    if (parseCampaignSlotIndex(key) !== null) {
      return 'phase' in obj || 'status' in obj || 'fight' in obj;
    }
  }
  return true;
}

function containerHasEmbeddedMirrorField(
  containerData: unknown,
  storeName: DexieStoreName,
  key: string
): boolean {
  if (!containerData || typeof containerData !== 'object' || Array.isArray(containerData)) {
    return false;
  }
  const field = EMBEDDED_PROFILE_FIELD_BY_STORE_KEY[`${storeName}_${key}`];
  if (!field) return false;
  const value = (containerData as StoredRecordMeta)[field];
  if (field === 'playerDeck' || field === 'orbBank' || field === 'tieredAchievements') {
    return Array.isArray(value);
  }
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function preparePromotedCanonicalPayload(
  storeName: DexieStoreName,
  key: string,
  data: unknown,
  updatedAt: number
): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  if (updatedAt <= 0 || inferRecordTimestamp(data) >= updatedAt) return data;
  const clone = { ...(data as Record<string, unknown>) };
  if (storeName === 'gameProgress' && (key === 'story_mode_save' || parseCampaignSlotIndex(key) !== null)) {
    clone.lastSavedTimestamp = updatedAt;
  } else {
    clone.timestamp = updatedAt;
  }
  return clone;
}

/**
 * Desempaqueta un valor potencialmente guardado como `FallbackEnvelope` o JSON plano heredado.
 */
export function unwrapDexieFallbackValue<T>(raw: unknown): { data: T; updatedAt: number } | null {
  if (raw === null || raw === undefined) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (isFallbackEnvelope<T>(parsed)) {
      const ts = resolveRecordUpdatedAt(parsed.updatedAt, parsed.data);
      return { data: parsed.data, updatedAt: ts };
    }
    return { data: parsed as T, updatedAt: inferRecordTimestamp(parsed) };
  } catch {
    return null;
  }
}

class TacticalDexieDB {
  private dbPromise: Promise<IDBDatabase> | null = null;
  // Estrategia de respaldo en memoria volátil con timestamp por si IndexedDB y LocalStorage fallan simultáneamente
  private memoryFallback: Map<string, MemoryEntry<unknown>> = new Map();
  private idbAvailability: 'unknown' | 'available' | 'unavailable' = 'unknown';
  private idbPermanentlyUnavailable = false;
  private idbUnavailableUntil = 0;

  constructor() {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      try {
        window.addEventListener('storage', (ev: StorageEvent) => {
          if (ev.key === null) {
            this.memoryFallback.clear();
            return;
          }
          if (
            ev.key.startsWith('idb_fallback_') ||
            ev.key.startsWith('dungeon_dice_')
          ) {
            this.memoryFallback.clear();
          }
        });
      } catch (_) {}
    }
  }

  private getFallbackStorageKey(storeName: DexieStoreName, key: string): string {
    return `idb_fallback_${storeName}_${key}`;
  }

  private isQuotaExceededError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { name?: unknown; code?: unknown };
    return (
      e.name === 'QuotaExceededError' ||
      e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      e.code === 22 ||
      e.code === 1014
    );
  }

  private isClosedConnectionError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { name?: unknown; message?: unknown };
    const msg = String(e.message || '').toLowerCase();
    return (
      e.name === 'InvalidStateError' ||
      msg.includes('closing') ||
      msg.includes('closed')
    );
  }

  private isPermanentUnavailableError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { name?: unknown; message?: unknown };
    const name = String(e.name || '');
    const msg = String(e.message || '').toLowerCase();
    return (
      name === 'SecurityError' ||
      name === 'NotSupportedError' ||
      msg.includes('not supported') ||
      msg.includes('access to storage is denied') ||
      msg.includes('disabled')
    );
  }

  private markIdbUnavailable(err: unknown): void {
    this.idbAvailability = 'unavailable';
    if (this.isPermanentUnavailableError(err)) {
      this.idbPermanentlyUnavailable = true;
      this.idbUnavailableUntil = Number.POSITIVE_INFINITY;
    } else {
      this.idbUnavailableUntil = Date.now() + IDB_RETRY_COOLDOWN_MS;
    }
  }

  private canAttemptIdb(): boolean {
    if (typeof window === 'undefined' || !window.indexedDB) {
      this.idbAvailability = 'unavailable';
      this.idbPermanentlyUnavailable = true;
      return false;
    }
    if (this.idbPermanentlyUnavailable) return false;
    if (this.idbAvailability === 'unavailable' && Date.now() < this.idbUnavailableUntil) {
      return false;
    }
    return true;
  }

  /**
   * Indica si IndexedDB está disponible (o aún no ha fallado en la sesión actual).
   */
  isIndexedDbAvailable(): boolean {
    return this.canAttemptIdb();
  }

  /**
   * Elimina cualquier espejo residual `idb_fallback_*` en `localStorage` para esta clave.
   */
  clearLocalStorageFallback(storeName: DexieStoreName, key: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(this.getFallbackStorageKey(storeName, key));
      }
    } catch (_) {}
  }

  /**
   * Limpia la caché volátil en memoria (p. ej. al detectar cambios externos en `localStorage`).
   */
  clearMemoryCache(): void {
    this.memoryFallback.clear();
  }

  private readParsedLocalStorageRecord(storageKey: string): ParsedCanonicalRecord | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
      if (!unwrapped || unwrapped.data === null || unwrapped.data === undefined) return null;
      return {
        data: unwrapped.data,
        updatedAt: unwrapped.updatedAt,
        schemaVersion: inferRecordSchemaVersion(unwrapped.data),
      };
    } catch {
      return null;
    }
  }

  private resolveCanonicalFreshness(
    storeName: DexieStoreName,
    key: string,
    idbRecordMeta?: Map<string, RecordFreshness>
  ): {
    bestCanonical: RecordFreshness | null;
    directCanonicalKey: string | null;
    directCanonical: RecordFreshness | null;
  } {
    let bestCanonical: RecordFreshness | null = null;
    const consider = (cand: RecordFreshness | null) => {
      if (!cand) return;
      if (!bestCanonical || compareRecordFreshness(cand, bestCanonical) > 0) {
        bestCanonical = cand;
      }
    };

    const directCanonicalKey = getDirectCanonicalLocalStorageKey(storeName, key);
    let directCanonical: RecordFreshness | null = null;
    if (directCanonicalKey) {
      const parsedDirect = this.readParsedLocalStorageRecord(directCanonicalKey);
      if (parsedDirect && hasValidDirectCanonicalShape(storeName, key, parsedDirect.data)) {
        directCanonical = {
          updatedAt: parsedDirect.updatedAt,
          schemaVersion: parsedDirect.schemaVersion,
        };
        consider(directCanonical);
      }
    }

    // Cobertura canónica embebida en dungeon_dice_player_profile / dungeon_dice_save
    if (storeName === 'gameProgress' && key === 'player_profile_save') {
      const mainLocal = this.readParsedLocalStorageRecord('dungeon_dice_save');
      if (mainLocal && hasValidDirectCanonicalShape('gameProgress', 'player_profile_save', mainLocal.data)) {
        consider({ updatedAt: mainLocal.updatedAt, schemaVersion: mainLocal.schemaVersion });
      }
    } else if (storeName === 'gameProgress') {
      const campIdx = parseCampaignSlotIndex(key);
      if (campIdx !== null) {
        const mainLocal = this.readParsedLocalStorageRecord('dungeon_dice_save');
        const mainObj = mainLocal?.data as StoredRecordMeta | undefined;
        const slotInMain = mainObj?.campaignsProgress?.[campIdx];
        if (slotInMain && hasValidDirectCanonicalShape('gameProgress', key, slotInMain)) {
          consider({
            updatedAt: resolveRecordUpdatedAt(slotInMain.lastSavedTimestamp, mainLocal?.data),
            schemaVersion: mainLocal?.schemaVersion || 0,
          });
        }
      }
    } else if (storeName === 'inventory' || storeName === 'customization') {
      for (const containerKey of ['dungeon_dice_player_profile', 'dungeon_dice_save']) {
        const container = this.readParsedLocalStorageRecord(containerKey);
        if (container && containerHasEmbeddedMirrorField(container.data, storeName, key)) {
          consider({ updatedAt: container.updatedAt, schemaVersion: container.schemaVersion });
        }
      }
    }

    if (idbRecordMeta) {
      consider(idbRecordMeta.get(`${storeName}_${key}`) ?? null);
    }

    return { bestCanonical, directCanonicalKey, directCanonical };
  }

  private clearLocalStorageFallbackIfNotNewer(
    storeName: DexieStoreName,
    key: string,
    writtenFreshness: RecordFreshness
  ): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const fallbackKey = this.getFallbackStorageKey(storeName, key);
    try {
      const raw = window.localStorage.getItem(fallbackKey);
      if (!raw) return;
      const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
      if (!unwrapped) {
        window.localStorage.removeItem(fallbackKey);
        return;
      }
      const fallbackFreshness: RecordFreshness = {
        updatedAt: unwrapped.updatedAt,
        schemaVersion: inferRecordSchemaVersion(unwrapped.data),
      };
      if (compareRecordFreshness(writtenFreshness, fallbackFreshness) >= 0) {
        window.localStorage.removeItem(fallbackKey);
      }
    } catch (_) {}
  }

  private clearLocalStorageFallbackIfSuperseded(storeName: DexieStoreName, key: string): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const fallbackKey = this.getFallbackStorageKey(storeName, key);
    try {
      const raw = window.localStorage.getItem(fallbackKey);
      if (!raw) return;
      const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
      if (!unwrapped) {
        window.localStorage.removeItem(fallbackKey);
        return;
      }
      const fallbackFreshness: RecordFreshness = {
        updatedAt: unwrapped.updatedAt,
        schemaVersion: inferRecordSchemaVersion(unwrapped.data),
      };
      const { bestCanonical } = this.resolveCanonicalFreshness(storeName, key);
      if (bestCanonical && compareRecordFreshness(bestCanonical, fallbackFreshness) >= 0) {
        window.localStorage.removeItem(fallbackKey);
      }
    } catch (_) {}
  }

  /**
   * Elimina ÚNICAMENTE claves efímeras de caché y copias `idb_fallback_*` obsoletas/duplicadas
   * en localStorage. Antes de purgar cualquier fallback comprueba si existe una copia canónica
   * (en localStorage o confirmada en IndexedDB) y compara `updatedAt`/versión para conservar
   * siempre el registro más reciente y nunca borrar el único respaldo válido de un dato.
   */
  private purgeLocalStorageCacheKeys(
    excludeKey?: string,
    idbRecordMeta?: Map<string, RecordFreshness>
  ): number {
    if (typeof window === 'undefined' || !window.localStorage) return 0;

    let removedCount = 0;
    const ephemeralKeys: string[] = [];
    const fallbackKeys: string[] = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k === excludeKey) continue;
        if (
          k.startsWith('cache_') ||
          k.startsWith('temp_') ||
          k.startsWith('asset_candidate_')
        ) {
          ephemeralKeys.push(k);
        } else if (k.startsWith('idb_fallback_')) {
          fallbackKeys.push(k);
        }
      }

      // 1. Purgar primero exclusivamente claves efímeras de caché
      for (const k of ephemeralKeys) {
        try {
          localStorage.removeItem(k);
          removedCount++;
        } catch (_) {}
      }

      // 2. Clasificar claves `idb_fallback_*`: borrar corruptas u obsoletas/duplicadas primero,
      //    y promover las más recientes hacia su clave canónica antes de liberar duplicados.
      const newerFallbacksToPromote: Array<{
        fallbackKey: string;
        directCanonicalKey: string;
        storeName: DexieStoreName;
        key: string;
        data: unknown;
        updatedAt: number;
      }> = [];

      for (const fallbackKey of fallbackKeys) {
        let raw: string | null = null;
        try {
          raw = localStorage.getItem(fallbackKey);
        } catch {
          continue;
        }
        if (!raw) continue;

        const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
        if (!unwrapped || unwrapped.data === null || unwrapped.data === undefined) {
          // Respaldo corrupto o vacío: seguro de purgar
          try {
            localStorage.removeItem(fallbackKey);
            removedCount++;
          } catch (_) {}
          continue;
        }

        const parsedKey = parseFallbackStorageKey(fallbackKey);
        if (!parsedKey) continue;

        const fallbackFreshness: RecordFreshness = {
          updatedAt: unwrapped.updatedAt,
          schemaVersion: inferRecordSchemaVersion(unwrapped.data),
        };
        const { bestCanonical, directCanonicalKey, directCanonical } =
          this.resolveCanonicalFreshness(parsedKey.storeName, parsedKey.key, idbRecordMeta);

        if (bestCanonical && compareRecordFreshness(bestCanonical, fallbackFreshness) >= 0) {
          // Ya existe una copia canónica igual o más reciente: el fallback es duplicado/obsoleto
          try {
            localStorage.removeItem(fallbackKey);
            removedCount++;
          } catch (_) {}
          continue;
        }

        if (
          directCanonicalKey &&
          directCanonical &&
          compareRecordFreshness(fallbackFreshness, directCanonical) > 0 &&
          hasValidDirectCanonicalShape(parsedKey.storeName, parsedKey.key, unwrapped.data)
        ) {
          // El fallback es estrictamente más reciente que la copia canónica en localStorage:
          // intentar promover el dato más nuevo a la clave canónica sin arriesgar pérdida.
          newerFallbacksToPromote.push({
            fallbackKey,
            directCanonicalKey,
            storeName: parsedKey.storeName,
            key: parsedKey.key,
            data: unwrapped.data,
            updatedAt: unwrapped.updatedAt,
          });
        }
        // En cualquier otro caso (único respaldo válido o espejo más reciente que su contenedor),
        // se conserva intacto el fallback para jamás perder datos.
      }

      // 3. Consolidar fallbacks más recientes en su clave canónica para conservar siempre el dato
      //    más nuevo y liberar la copia duplicada obsoleta.
      for (const item of newerFallbacksToPromote) {
        const promotedPayload = preparePromotedCanonicalPayload(
          item.storeName,
          item.key,
          item.data,
          item.updatedAt
        );
        let serializedPromoted: string;
        try {
          serializedPromoted = JSON.stringify(promotedPayload);
        } catch {
          continue;
        }

        try {
          localStorage.setItem(item.directCanonicalKey, serializedPromoted);
          localStorage.removeItem(item.fallbackKey);
          removedCount++;
        } catch (promoteErr) {
          if (this.isQuotaExceededError(promoteErr)) {
            // Confirmar que el fallback más reciente sigue intacto antes de purgar la copia canónica obsoleta
            try {
              if (localStorage.getItem(item.fallbackKey)) {
                localStorage.removeItem(item.directCanonicalKey);
                removedCount++;
                try {
                  localStorage.setItem(item.directCanonicalKey, serializedPromoted);
                  localStorage.removeItem(item.fallbackKey);
                } catch (_) {
                  // Si no cupo reescribir la clave canónica, el fallback más reciente sigue intacto en disco
                }
              }
            } catch (_) {}
          }
        }
      }
    } catch (_) {}

    return removedCount;
  }

  private getDB(): Promise<IDBDatabase> {
    if (!this.canAttemptIdb()) {
      return Promise.reject(new Error('IndexedDB unavailable or disabled in this environment'));
    }

    if (this.dbPromise) {
      return this.dbPromise;
    }

    const openPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const failOpen = (err: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.dbPromise === openPromise) {
          this.dbPromise = null;
        }
        this.markIdbUnavailable(err);
        reject(err instanceof Error ? err : new Error(String(err || 'IndexedDB open failed')));
      };

      const timer = setTimeout(() => {
        failOpen(new Error('IndexedDB open timeout'));
      }, 3500);

      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;

          // Stores organizados para consultas complejas y alto rendimiento
          if (!db.objectStoreNames.contains('gameProgress')) {
            db.createObjectStore('gameProgress', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('inventory')) {
            db.createObjectStore('inventory', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('customization')) {
            db.createObjectStore('customization', { keyPath: 'key' });
          }
        };

        request.onsuccess = () => {
          clearTimeout(timer);
          const db = request.result;
          if (settled) {
            try {
              db.close();
            } catch (_) {}
            return;
          }
          settled = true;
          this.idbAvailability = 'available';
          this.idbUnavailableUntil = 0;

          db.onclose = () => {
            if (this.dbPromise === openPromise) {
              this.dbPromise = null;
            }
          };
          db.onversionchange = () => {
            try {
              db.close();
            } catch (_) {}
            if (this.dbPromise === openPromise) {
              this.dbPromise = null;
            }
          };

          resolve(db);
        };

        request.onerror = () => {
          failOpen(request.error || new Error('IndexedDB open error'));
        };

        request.onblocked = () => {
          failOpen(new Error('IndexedDB open blocked'));
        };
      } catch (err) {
        failOpen(err);
      }
    });

    this.dbPromise = openPromise;
    return openPromise;
  }

  private async runWithRecoverableDB<R>(op: (db: IDBDatabase) => Promise<R>): Promise<R> {
    const db = await this.getDB();
    try {
      return await op(db);
    } catch (err) {
      if (this.isClosedConnectionError(err)) {
        this.dbPromise = null;
        const freshDb = await this.getDB();
        return await op(freshDb);
      }
      throw err;
    }
  }

  /**
   * Purga el almacén IndexedDB de blobs binarios de imágenes (`ddb_blobs_db_v4`)
   * y cachés HTTP de imágenes efímeras para liberar espacio real de cuota sin tocar partidas guardadas.
   */
  private async purgeExternalImageBlobCaches(): Promise<void> {
    if (typeof window === 'undefined') return;

    // 1. Limpiar almacén de blobs binarios de imágenes en IndexedDB ('ddb_blobs_db_v4' / legacy)
    if (this.canAttemptIdb() && window.indexedDB) {
      if (typeof window.indexedDB.databases === 'function') {
        try {
          const dbs = await window.indexedDB.databases();
          const legacyBlobDbs = dbs
            .map((d) => d.name)
            .filter((name): name is string =>
              Boolean(name && /^ddb_blobs_db_v[1-3]$/.test(name))
            );
          await Promise.all(
            legacyBlobDbs.map(
              (name) =>
                new Promise<void>((resolve) => {
                  try {
                    const delReq = window.indexedDB.deleteDatabase(name);
                    delReq.onsuccess = () => resolve();
                    delReq.onerror = () => resolve();
                    delReq.onblocked = () => resolve();
                  } catch (_) {
                    resolve();
                  }
                })
            )
          );
        } catch (_) {}
      }

      try {
        await new Promise<void>((resolve) => {
          const req = window.indexedDB.open('ddb_blobs_db_v4', 1);
          req.onupgradeneeded = () => {
            const blobDb = req.result;
            if (!blobDb.objectStoreNames.contains('blobs')) {
              blobDb.createObjectStore('blobs');
            }
          };
          req.onsuccess = () => {
            const blobDb = req.result;
            try {
              if (blobDb.objectStoreNames.contains('blobs')) {
                const tx = blobDb.transaction('blobs', 'readwrite');
                tx.objectStore('blobs').clear();
                tx.oncomplete = () => {
                  try {
                    blobDb.close();
                  } catch (_) {}
                  resolve();
                };
                tx.onerror = () => {
                  try {
                    blobDb.close();
                  } catch (_) {}
                  resolve();
                };
              } else {
                blobDb.close();
                resolve();
              }
            } catch (_) {
              try {
                blobDb.close();
              } catch (__) {}
              resolve();
            }
          };
          req.onerror = () => resolve();
        });
      } catch (_) {}
    }

    // 2. Limpiar Cache Storage transitoria de imágenes (preservando la descarga manual offline si no es necesario)
    if ('caches' in window && window.caches) {
      try {
        await window.caches.delete('ddb-images-cache-v4');
      } catch (_) {}
    }
  }

  /**
   * Limpieza de emergencia por cuota de almacenamiento agotada (QuotaExceededError).
   * Inspecciona los 3 objectStores ('gameProgress', 'inventory', 'customization'),
   * elimina cachés, claves obsoletas/desconocidas y espejos redundantes de slots cuando
   * existe `main_save`, además de purgar blobs binarios cacheados (`ddb_blobs_db_v4`)
   * y claves temporales de LocalStorage.
   */
  async purgeStaleCache(options?: {
    aggressive?: boolean;
    excludeStore?: DexieStoreName;
    excludeKey?: string;
  }): Promise<void> {
    const aggressive = Boolean(options?.aggressive);
    const protectedKeysByStore: Record<DexieStoreName, Set<string>> = {
      gameProgress: new Set([
        'main_save',
        'player_profile_save',
        'story_mode_save',
        'campaign_0_slot',
        'campaign_1_slot',
        'campaign_2_slot',
        'campaign_3_slot',
      ]),
      inventory: new Set(['player_deck', 'player_orbs', 'forge_inventory']),
      customization: new Set(['master_piece', 'tiered_achievements']),
    };

    const survivingIdbMeta = new Map<string, RecordFreshness>();

    if (this.canAttemptIdb()) {
      try {
        const db = await this.getDB();

        // Leer los registros canónicos en gameProgress (`main_save` y `player_profile_save`)
        // con su `updatedAt` y versión reales para jamás purgar espejos o slots más recientes.
        let mainSaveRecord: ParsedCanonicalRecord | null = null;
        let playerProfileRecord: ParsedCanonicalRecord | null = null;
        try {
          const [rawMain, rawProfile] = await Promise.all([
            new Promise<DBRecord<StoredRecordMeta> | undefined>((resolve) => {
              const tx = db.transaction('gameProgress', 'readonly');
              const req = tx.objectStore('gameProgress').get('main_save');
              req.onsuccess = () => resolve(req.result as DBRecord<StoredRecordMeta> | undefined);
              req.onerror = () => resolve(undefined);
            }),
            new Promise<DBRecord<StoredRecordMeta> | undefined>((resolve) => {
              const tx = db.transaction('gameProgress', 'readonly');
              const req = tx.objectStore('gameProgress').get('player_profile_save');
              req.onsuccess = () => resolve(req.result as DBRecord<StoredRecordMeta> | undefined);
              req.onerror = () => resolve(undefined);
            }),
          ]);
          if (rawMain?.data && hasValidDirectCanonicalShape('gameProgress', 'main_save', rawMain.data)) {
            mainSaveRecord = {
              data: rawMain.data,
              updatedAt: resolveRecordUpdatedAt(rawMain.updatedAt, rawMain.data),
              schemaVersion: inferRecordSchemaVersion(rawMain.data),
            };
          }
          if (
            rawProfile?.data &&
            hasValidDirectCanonicalShape('gameProgress', 'player_profile_save', rawProfile.data)
          ) {
            playerProfileRecord = {
              data: rawProfile.data,
              updatedAt: resolveRecordUpdatedAt(rawProfile.updatedAt, rawProfile.data),
              schemaVersion: inferRecordSchemaVersion(rawProfile.data),
            };
          }
        } catch (_) {}

        const canonicalProfileContainers: ParsedCanonicalRecord[] = [
          playerProfileRecord,
          mainSaveRecord,
        ].filter((rec): rec is ParsedCanonicalRecord => rec !== null);

        const storeNames: DexieStoreName[] = ['gameProgress', 'inventory', 'customization'];
        const now = Date.now();

        for (const sName of storeNames) {
          try {
            await new Promise<void>((resolve) => {
              const tx = db.transaction(sName, 'readwrite');
              const store = tx.objectStore(sName);
              const req = store.openCursor();

              req.onsuccess = (e) => {
                const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
                if (cursor) {
                  const record = cursor.value as DBRecord<StoredRecordMeta>;
                  const key = record?.key;
                  const isExcluded = sName === options?.excludeStore && key === options?.excludeKey;
                  const recordFreshness: RecordFreshness = {
                    updatedAt: resolveRecordUpdatedAt(record?.updatedAt, record?.data),
                    schemaVersion: inferRecordSchemaVersion(record?.data),
                  };

                  let shouldDelete = false;
                  if (key && !isExcluded) {
                    const isTempOrCachePrefix =
                      key.startsWith('temp_') ||
                      key.startsWith('cache_') ||
                      key.startsWith('asset_candidate_') ||
                      key.startsWith('idb_fallback_') ||
                      key.startsWith('stale_');
                    const isUnrecognizedKey = !protectedKeysByStore[sName].has(key);
                    const data = record?.data;
                    const expiresAt =
                      data && typeof data === 'object' && 'expiresAt' in data
                        ? Number((data as { expiresAt?: unknown }).expiresAt)
                        : NaN;
                    const isExpiredRecord =
                      Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt < now;

                    // En gameProgress, un campaign_*_slot solo es prescindible si main_save existe,
                    // cubre ese slot (o es un slot inactivo sin completar) y su timestamp es >= al del slot.
                    let isSupersededCampaignSlot = false;
                    if (
                      sName === 'gameProgress' &&
                      key !== 'main_save' &&
                      key.startsWith('campaign_') &&
                      mainSaveRecord !== null
                    ) {
                      const campIdx = parseCampaignSlotIndex(key);
                      const mainObj = mainSaveRecord.data as StoredRecordMeta;
                      const slotInMain =
                        campIdx !== null ? mainObj.campaignsProgress?.[campIdx] : undefined;
                      const mainSlotCoverage: RecordFreshness = {
                        updatedAt: slotInMain
                          ? resolveRecordUpdatedAt(slotInMain.lastSavedTimestamp, mainSaveRecord.data)
                          : mainSaveRecord.updatedAt,
                        schemaVersion: mainSaveRecord.schemaVersion,
                      };
                      const isInactiveEmpty = Boolean(
                        record.data &&
                          record.data.status === 'INACTIVA' &&
                          !record.data.completed
                      );
                      if (
                        (Boolean(slotInMain) || isInactiveEmpty) &&
                        compareRecordFreshness(mainSlotCoverage, recordFreshness) >= 0
                      ) {
                        isSupersededCampaignSlot = true;
                      }
                    }

                    // En modo agresivo, liberar espejos redundantes de inventory/customization ÚNICAMENTE
                    // cuando existe una copia canónica (player_profile_save o main_save) que contiene ese campo
                    // y tiene updatedAt/versión >= al espejo, evitando descartar el dato más reciente.
                    let isRedundantMirror = false;
                    if (aggressive && (sName === 'inventory' || sName === 'customization')) {
                      isRedundantMirror = canonicalProfileContainers.some(
                        (container) =>
                          containerHasEmbeddedMirrorField(container.data, sName, key) &&
                          compareRecordFreshness(container, recordFreshness) >= 0
                      );
                    }

                    shouldDelete =
                      isTempOrCachePrefix ||
                      isUnrecognizedKey ||
                      isExpiredRecord ||
                      isSupersededCampaignSlot ||
                      isRedundantMirror;
                  }

                  if (shouldDelete) {
                    cursor.delete();
                  } else if (key) {
                    survivingIdbMeta.set(`${sName}_${key}`, recordFreshness);
                  }
                  cursor.continue();
                }
              };
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
          } catch (_) {}
        }
        const registerCoveredIdbMeta = (metaKey: string, freshness: RecordFreshness) => {
          const prev = survivingIdbMeta.get(metaKey);
          if (!prev || compareRecordFreshness(freshness, prev) > 0) {
            survivingIdbMeta.set(metaKey, freshness);
          }
        };

        // Propagar cobertura canónica de los contenedores sobrevivientes en IDB hacia espejos/slots
        for (const [containerKey, containerRecord] of [
          ['gameProgress_player_profile_save', playerProfileRecord],
          ['gameProgress_main_save', mainSaveRecord],
        ] as const) {
          if (!containerRecord || !survivingIdbMeta.has(containerKey)) continue;
          const containerFreshness: RecordFreshness = {
            updatedAt: containerRecord.updatedAt,
            schemaVersion: containerRecord.schemaVersion,
          };
          for (const [mirrorStoreKey] of Object.entries(EMBEDDED_PROFILE_FIELD_BY_STORE_KEY)) {
            const sep = mirrorStoreKey.indexOf('_');
            const mStore = mirrorStoreKey.slice(0, sep) as DexieStoreName;
            const mKey = mirrorStoreKey.slice(sep + 1);
            if (containerHasEmbeddedMirrorField(containerRecord.data, mStore, mKey)) {
              registerCoveredIdbMeta(mirrorStoreKey, containerFreshness);
            }
          }
          if (containerKey === 'gameProgress_main_save') {
            if (hasValidDirectCanonicalShape('gameProgress', 'player_profile_save', containerRecord.data)) {
              registerCoveredIdbMeta('gameProgress_player_profile_save', containerFreshness);
            }
            const mainObj = containerRecord.data as StoredRecordMeta;
            if (mainObj.campaignsProgress && typeof mainObj.campaignsProgress === 'object') {
              for (const [idxStr, slotVal] of Object.entries(mainObj.campaignsProgress)) {
                if (slotVal && hasValidDirectCanonicalShape('gameProgress', `campaign_${idxStr}_slot`, slotVal)) {
                  registerCoveredIdbMeta(`gameProgress_campaign_${idxStr}_slot`, {
                    updatedAt: resolveRecordUpdatedAt(slotVal.lastSavedTimestamp, containerRecord.data),
                    schemaVersion: containerRecord.schemaVersion,
                  });
                }
              }
            }
          }
        }
      } catch (_) {}
    }

    // Liberar espacio real de blobs binarios de imágenes en IndexedDB y Cache Storage
    await this.purgeExternalImageBlobCaches();

    // Limpieza selectiva en LocalStorage respetando copias canónicas, IDB sobreviviente y updatedAt
    const excludeFallbackKey =
      options?.excludeStore && options?.excludeKey
        ? this.getFallbackStorageKey(options.excludeStore, options.excludeKey)
        : undefined;
    this.purgeLocalStorageCacheKeys(excludeFallbackKey, survivingIdbMeta);
  }

  private async writeRecordToIdb<T>(
    storeName: DexieStoreName,
    key: string,
    data: T,
    updatedAt: number
  ): Promise<void> {
    await this.runWithRecoverableDB(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const record: DBRecord<T> = { key, data, updatedAt };
          let settled = false;

          const finishReject = (err: unknown) => {
            if (settled) return;
            settled = true;
            reject(err || new Error('IndexedDB transaction failed'));
          };

          tx.oncomplete = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          tx.onabort = () => finishReject(tx.error || new Error('IndexedDB transaction aborted'));
          tx.onerror = () => finishReject(tx.error || new Error('IndexedDB transaction error'));

          const req = store.put(record);
          req.onerror = () => finishReject(req.error);
        })
    );
  }

  async set<T>(
    storeName: DexieStoreName,
    key: string,
    data: T,
    options?: DBSetOptions
  ): Promise<boolean> {
    const updatedAt =
      typeof options?.updatedAt === 'number' && Number.isFinite(options.updatedAt)
        ? options.updatedAt
        : Date.now();
    const memoryKey = `${storeName}_${key}`;
    this.memoryFallback.set(memoryKey, { data, updatedAt });

    const tryWriteIdb = async (): Promise<boolean> => {
      if (!this.canAttemptIdb()) return false;
      try {
        await this.writeRecordToIdb(storeName, key, data, updatedAt);
        return true;
      } catch (err) {
        if (this.isQuotaExceededError(err)) {
          try {
            await this.purgeStaleCache({ excludeStore: storeName, excludeKey: key });
            await this.writeRecordToIdb(storeName, key, data, updatedAt);
            return true;
          } catch (retryErr) {
            if (this.isQuotaExceededError(retryErr)) {
              try {
                await this.purgeStaleCache({
                  aggressive: true,
                  excludeStore: storeName,
                  excludeKey: key,
                });
                await this.writeRecordToIdb(storeName, key, data, updatedAt);
                return true;
              } catch (_) {}
            }
          }
        }
        return false;
      }
    };

    const idbOk = await tryWriteIdb();
    if (idbOk) {
      // IndexedDB quedó al día: eliminar la copia residual `idb_fallback_*` solo si no es más reciente
      // que la escritura confirmada, evitando resucitar estado obsoleto ni borrar datos más nuevos.
      this.clearLocalStorageFallbackIfNotNewer(storeName, key, {
        updatedAt,
        schemaVersion: inferRecordSchemaVersion(data),
      });
      return true;
    }

    // Si el llamador ya persiste esta entidad en su clave canónica de `localStorage`
    // (o es un espejo secundario embebido en el guardado principal), NO duplicar en `idb_fallback_*`
    // y limpiar únicamente si ya existe una copia canónica igual o más reciente.
    if (options?.skipLocalStorageFallback) {
      this.clearLocalStorageFallbackIfSuperseded(storeName, key);
      return false;
    }

    // Fallback 1: LocalStorage con sobre versionado y protección selectiva ante fallo de cuota
    const fallbackKey = this.getFallbackStorageKey(storeName, key);
    const envelope: FallbackEnvelope<T> = {
      __dexieEnvelope: true,
      data,
      updatedAt,
    };
    const serialized = JSON.stringify(envelope);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(fallbackKey, serialized);
        return true;
      }
    } catch (lsErr) {
      // Si localStorage también se llena, purgar ÚNICAMENTE cachés y fallbacks obsoletos (nunca localStorage.clear())
      if (this.isQuotaExceededError(lsErr)) {
        try {
          const removed = this.purgeLocalStorageCacheKeys(fallbackKey);
          if (removed > 0) {
            localStorage.setItem(fallbackKey, serialized);
            return true;
          }
        } catch (_) {}
      }
    }

    return false;
  }

  /**
   * Lee el valor reconciliando IndexedDB, respaldo `localStorage` (`idb_fallback_*`) y memoria volátil
   * por marca de tiempo `updatedAt`, devolviendo siempre la copia más reciente con sus metadatos.
   */
  async getWithMeta<T>(storeName: DexieStoreName, key: string): Promise<DBReadResult<T> | null> {
    let idbResult: DBReadResult<T> | null = null;
    if (this.canAttemptIdb()) {
      try {
        const record = await this.runWithRecoverableDB(
          (db) =>
            new Promise<DBRecord<T> | null>((resolve, reject) => {
              const tx = db.transaction(storeName, 'readonly');
              const store = tx.objectStore(storeName);
              const req = store.get(key);

              req.onsuccess = () => {
                const res = req.result as DBRecord<T> | undefined;
                resolve(res && res.data !== undefined && res.data !== null ? res : null);
              };
              req.onerror = () => reject(req.error);
            })
        );
    if (record) {
          const ts = resolveRecordUpdatedAt(record.updatedAt, record.data);
          idbResult = { data: record.data, updatedAt: ts, source: 'idb' };
        }
      } catch (_) {}
    }

    let lsResult: DBReadResult<T> | null = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(this.getFallbackStorageKey(storeName, key));
        if (raw) {
          const unwrapped = unwrapDexieFallbackValue<T>(raw);
          if (unwrapped) {
            lsResult = {
              data: unwrapped.data,
              updatedAt: unwrapped.updatedAt,
              source: 'localStorage',
            };
          }
        }
      }
    } catch (_) {}

    let memResult: DBReadResult<T> | null = null;
    const mem = this.memoryFallback.get(`${storeName}_${key}`) as MemoryEntry<T> | undefined;
    if (mem && mem.data !== undefined && mem.data !== null) {
      memResult = {
        data: mem.data,
        updatedAt: mem.updatedAt,
        source: 'memory',
      };
    }

    let best: DBReadResult<T> | null = null;
    for (const cand of [idbResult, lsResult, memResult]) {
      if (!cand) continue;
      if (!best || cand.updatedAt > best.updatedAt) {
        best = cand;
      }
    }

    if (!best) return null;

    // Auto-sanación silenciosa entre capas si IDB está operativo:
    // - Si IDB está al día o más nuevo que `idb_fallback_*`, eliminar el fallback obsoleto en localStorage.
    // - Si `idb_fallback_*` era más nuevo que IDB (guardado mientras IDB estuvo desactivado), subirlo a IDB y limpiar el fallback.
    if (this.idbAvailability === 'available' && lsResult) {
      if (idbResult && idbResult.updatedAt >= lsResult.updatedAt) {
        this.clearLocalStorageFallbackIfNotNewer(storeName, key, {
          updatedAt: idbResult.updatedAt,
          schemaVersion: inferRecordSchemaVersion(idbResult.data),
        });
      } else if (best.source === 'localStorage') {
        const promotedFreshness: RecordFreshness = {
          updatedAt: best.updatedAt,
          schemaVersion: inferRecordSchemaVersion(best.data),
        };
        void this.writeRecordToIdb(storeName, key, best.data, best.updatedAt)
          .then(() => this.clearLocalStorageFallbackIfNotNewer(storeName, key, promotedFreshness))
          .catch(() => {});
      }
    }

    return best;
  }

  async get<T>(storeName: DexieStoreName, key: string): Promise<T | null> {
    const res = await this.getWithMeta<T>(storeName, key);
    return res ? res.data : null;
  }

  async delete(storeName: DexieStoreName, key: string): Promise<void> {
    this.memoryFallback.delete(`${storeName}_${key}`);

    if (this.canAttemptIdb()) {
      try {
        await this.runWithRecoverableDB(
          (db) =>
            new Promise<void>((resolve, reject) => {
              const tx = db.transaction(storeName, 'readwrite');
              const store = tx.objectStore(storeName);
              const req = store.delete(key);

              req.onsuccess = () => resolve();
              req.onerror = () => reject(req.error);
            })
        );
      } catch (_) {}
    }

    this.clearLocalStorageFallback(storeName, key);
  }
}

export const dexieStorage = new TacticalDexieDB();
