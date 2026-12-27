import { useEffect, useState } from 'react';

export type CommandWheelStyle = 'RADIAL' | 'LIST';
export type BoardTileStyle = 'CLASSIC' | 'TRANSLUCENT';

export interface NormalizedHudAnchor {
  leftRatio: number | null;
  bottomRatio: number | null;
}

export interface CombatHudUserPrefs {
  wheelAnchor: NormalizedHudAnchor;
  shortcutsAnchor: NormalizedHudAnchor;
  wheelScaleOverride: number | null;
  buttonGapLevel: 0 | 1 | 2;
  wheelStyle: CommandWheelStyle;
  boardTileStyle: BoardTileStyle;
}

const COMBAT_HUD_PREFS_STORAGE_KEY = 'dungeon_dice_combat_hud_prefs_v1';

export function createDefaultCombatHudPrefs(): CombatHudUserPrefs {
  return {
    wheelAnchor: {
      leftRatio: 0.001,
      bottomRatio: 0.238,
    },
    shortcutsAnchor: {
      leftRatio: 0.004,
      bottomRatio: 0.026,
    },
    wheelScaleOverride: 0.9,
    buttonGapLevel: 1,
    wheelStyle: 'RADIAL',
    boardTileStyle: 'CLASSIC',
  };
}

function clampUnit(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(0, Math.min(1, Math.round(val * 1000) / 1000));
}

function sanitizePrefs(raw: unknown): CombatHudUserPrefs {
  const def = createDefaultCombatHudPrefs();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<CombatHudUserPrefs>;

  const rawWheelScale = r.wheelScaleOverride;
  const wheelScaleOverride =
    typeof rawWheelScale === 'number' && Number.isFinite(rawWheelScale)
      ? Math.max(0.55, Math.min(1.35, Math.round(rawWheelScale * 100) / 100))
      : null;

  const buttonGapLevel: 0 | 1 | 2 =
    r.buttonGapLevel === 0 || r.buttonGapLevel === 1 || r.buttonGapLevel === 2
      ? r.buttonGapLevel
      : def.buttonGapLevel;

  const wheelStyle: CommandWheelStyle = r.wheelStyle === 'LIST' ? 'LIST' : 'RADIAL';
  const boardTileStyle: BoardTileStyle =
    r.boardTileStyle === 'TRANSLUCENT' ? 'TRANSLUCENT' : 'CLASSIC';

  return {
    wheelAnchor: {
      leftRatio: clampUnit(r.wheelAnchor?.leftRatio),
      bottomRatio: clampUnit(r.wheelAnchor?.bottomRatio),
    },
    shortcutsAnchor: {
      leftRatio: clampUnit(r.shortcutsAnchor?.leftRatio),
      bottomRatio: clampUnit(r.shortcutsAnchor?.bottomRatio),
    },
    wheelScaleOverride,
    buttonGapLevel,
    wheelStyle,
    boardTileStyle,
  };
}

function readInitialPrefs(): CombatHudUserPrefs {
  if (typeof window === 'undefined') return createDefaultCombatHudPrefs();
  try {
    const raw = window.localStorage.getItem(COMBAT_HUD_PREFS_STORAGE_KEY);
    if (!raw) return createDefaultCombatHudPrefs();
    const parsed = sanitizePrefs(JSON.parse(raw));
    // Migrar antiguos valores predeterminados a la nueva disposición fijada del HUD
    const isLegacyDefaultWheel =
      (parsed.wheelAnchor.leftRatio === null && parsed.wheelAnchor.bottomRatio === null) ||
      (parsed.wheelAnchor.leftRatio === 0 &&
        (parsed.wheelAnchor.bottomRatio === null || parsed.wheelAnchor.bottomRatio === 0.413));
    const isLegacyDefaultShortcuts =
      parsed.shortcutsAnchor.leftRatio === 0 && parsed.shortcutsAnchor.bottomRatio === 0;
    if (isLegacyDefaultWheel && isLegacyDefaultShortcuts) {
      return createDefaultCombatHudPrefs();
    }
    return parsed;
  } catch {
    return createDefaultCombatHudPrefs();
  }
}

let currentCombatHudPrefs: CombatHudUserPrefs = readInitialPrefs();
const prefsListeners = new Set<(prefs: CombatHudUserPrefs) => void>();
const openEditorListeners = new Set<() => void>();

function persistAndNotify(next: CombatHudUserPrefs): void {
  currentCombatHudPrefs = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(COMBAT_HUD_PREFS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (_) {}
  prefsListeners.forEach((cb) => {
    try {
      cb(next);
    } catch (_) {}
  });
}

export function getCombatHudPrefs(): CombatHudUserPrefs {
  return currentCombatHudPrefs;
}

export function updateCombatHudPrefs(
  patch: Partial<CombatHudUserPrefs> | ((prev: CombatHudUserPrefs) => CombatHudUserPrefs)
): void {
  const prev = currentCombatHudPrefs;
  const candidate =
    typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
  persistAndNotify(sanitizePrefs(candidate));
}

export function resetCombatHudPrefs(): void {
  persistAndNotify(createDefaultCombatHudPrefs());
}

export function hasCustomCombatHudPrefs(prefs: CombatHudUserPrefs = currentCombatHudPrefs): boolean {
  const def = createDefaultCombatHudPrefs();
  return (
    prefs.wheelAnchor.leftRatio !== def.wheelAnchor.leftRatio ||
    prefs.wheelAnchor.bottomRatio !== def.wheelAnchor.bottomRatio ||
    prefs.shortcutsAnchor.leftRatio !== def.shortcutsAnchor.leftRatio ||
    prefs.shortcutsAnchor.bottomRatio !== def.shortcutsAnchor.bottomRatio ||
    prefs.wheelScaleOverride !== def.wheelScaleOverride ||
    prefs.buttonGapLevel !== def.buttonGapLevel ||
    prefs.wheelStyle !== def.wheelStyle ||
    prefs.boardTileStyle !== def.boardTileStyle
  );
}

export function useCombatHudPrefs(): CombatHudUserPrefs {
  const [prefs, setPrefs] = useState<CombatHudUserPrefs>(() => currentCombatHudPrefs);
  useEffect(() => {
    setPrefs(currentCombatHudPrefs);
    const listener = (next: CombatHudUserPrefs) => setPrefs(next);
    prefsListeners.add(listener);
    return () => {
      prefsListeners.delete(listener);
    };
  }, []);
  return prefs;
}

export function requestOpenCombatHudEditor(): void {
  openEditorListeners.forEach((cb) => {
    try {
      cb();
    } catch (_) {}
  });
}

export function subscribeOpenCombatHudEditor(cb: () => void): () => void {
  openEditorListeners.add(cb);
  return () => {
    openEditorListeners.delete(cb);
  };
}

function fmtNumOrNull(v: number | null): string {
  return v === null ? 'null' : String(v);
}

/**
 * Genera un resumen JSON compacto de la disposición actual del HUD de combate
 * para poder copiarlo o pegarlo y fijarlo como configuración predeterminada.
 */
export function generateCombatHudDiffJson(
  prefs: CombatHudUserPrefs = currentCombatHudPrefs,
  viewport?: { width: number; height: number }
): string {
  const payload: Record<string, unknown> = {
    wheelAnchor: prefs.wheelAnchor,
    shortcutsAnchor: prefs.shortcutsAnchor,
    wheelScaleOverride: prefs.wheelScaleOverride,
    buttonGapLevel: prefs.buttonGapLevel,
    wheelStyle: prefs.wheelStyle,
    boardTileStyle: prefs.boardTileStyle,
  };
  if (viewport) {
    payload.referenceViewport = {
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
    };
  }
  return JSON.stringify(payload, null, 2);
}

/**
 * Genera el bloque TypeScript listo para reemplazar `createDefaultCombatHudPrefs()`
 * en `combatHudPrefsStore.ts` y fijar el HUD permanentemente en el código.
 */
export function generateCombatHudExportTs(
  prefs: CombatHudUserPrefs = currentCombatHudPrefs
): string {
  return `// ============================================================================
// POSICIÓN DE COMANDOS FIJADA DESDE EL EDITOR HUD -> Aplicar en combatHudPrefsStore.ts
// ============================================================================

export function createDefaultCombatHudPrefs(): CombatHudUserPrefs {
  return {
    wheelAnchor: {
      leftRatio: ${fmtNumOrNull(prefs.wheelAnchor.leftRatio)},
      bottomRatio: ${fmtNumOrNull(prefs.wheelAnchor.bottomRatio)},
    },
    shortcutsAnchor: {
      leftRatio: ${fmtNumOrNull(prefs.shortcutsAnchor.leftRatio)},
      bottomRatio: ${fmtNumOrNull(prefs.shortcutsAnchor.bottomRatio)},
    },
    wheelScaleOverride: ${fmtNumOrNull(prefs.wheelScaleOverride)},
    buttonGapLevel: ${prefs.buttonGapLevel},
    wheelStyle: '${prefs.wheelStyle}',
    boardTileStyle: '${prefs.boardTileStyle}',
  };
}`;
}
