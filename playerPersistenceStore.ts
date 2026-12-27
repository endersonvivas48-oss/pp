import { ColiseumDifficulty, DieData, Orb } from './types';
import { MasterCustomizationData } from './MasterPieceModal';
import { dexieStorage, DBReadResult, unwrapDexieFallbackValue } from './dexieStorage';
import { AchievementProgression } from './types';
import { Achievement } from './TrophyModal';
import { DailyContract } from './TavernInterior';
import {
  StoryProgressState,
  loadStoryProgressState,
  normalizeStoryProgressState,
} from './storyModeProgress';

/**
 * Instantánea canónica de los recursos de campaña y perfil para el rollback de Torneos.
 * El progreso del Modo Historia NO forma parte de esta instantánea y nunca se revierte
 * al perder un Torneo de Campaña.
 */
export interface CampaignResourcesSnapshot {
  gold: number;
  deck: DieData[];
  orbs: Orb[];
  maxHp: number;
  level: number;
  exp: number;
  masterAtkBonus: number;
  masterStartingManaBonus: number;
  masterShieldChargeLevel: number;
  unlockedSpells: string[];
  maxSpellSlots: number;
  equippedSpells: string[];
  masterCustomization: MasterCustomizationData;
  forgeInventory: Record<string, number>;
  forgeMasteryLevel: number;
  forgeMasteryExp: number;
  forgeTotalAttempts: number;
  forgeTotalSuccesses: number;
  deckPresets: { name: string; dieIds: string[] }[];
  activeDeckPresetIndex: number | null;
  achievements: Achievement[];
  tieredAchievements: AchievementProgression[];
  dailyContracts: DailyContract[];
  dailyContractsDate?: string;
  defeatedTournamentContenders: string[];
  statsWon: number;
  statsMinionsSummoned: number;
  statsTitansAwakened: number;
  campaign1LossCount: number;
  survivalHighScore?: number;
  survivalHighScoresByDifficulty?: Record<ColiseumDifficulty, number>;
  statsColiseumLosses?: number;
  completedHouseTutorials?: string[];
}

export type TournamentRollbackSnapshot = CampaignResourcesSnapshot;

export interface CampaignProgressData {
  status: 'INACTIVA' | 'EN_PROGRESO' | 'PAUSADA' | 'FINALIZADA';
  phase: 'ALLEY' | 'TOURNAMENT';
  fight: number;
  defeated: string[];
  round: 1 | 2 | 3;
  completed: boolean;
  completionsCount: number;
  claimedReward: boolean;
  campaignLosses: number;
  tournamentSavedSnapshot?: TournamentRollbackSnapshot | null;
  rngState?: {
    seed: number;
    rollCount: number;
    luckModifier: number;
  };
  lastSavedTimestamp?: number;
}

/**
 * Perfil compartido del jugador entre Modo Campaña y Modo Historia.
 * Es el ÚNICO bloque compartido entre ambos modos.
 */
export interface SharedPlayerProfileState {
  playerName: string;
  playerGold: number;
  playerDeck: DieData[];
  orbBank: Orb[];
  unlockedSpells: string[];
  maxSpellSlots: number;
  equippedSpells: string[];
  survivalHighScore: number;
  survivalHighScoresByDifficulty?: Partial<Record<ColiseumDifficulty, number>>;
  statsWon: number;
  statsColiseumLosses: number;
  statsMinionsSummoned: number;
  statsTitansAwakened: number;
  playerExp: number;
  playerLevel: number;
  maxPlayerHp: number;
  masterAtkBonus: number;
  masterStartingManaBonus: number;
  masterShieldChargeLevel: number;
  forgeInventory: Record<string, number>;
  forgeMasteryLevel: number;
  forgeMasteryExp: number;
  forgeTotalAttempts: number;
  forgeTotalSuccesses: number;
  masterCustomization: MasterCustomizationData;
  completedHouseTutorials: string[];
  deckPresets?: { name: string; dieIds: string[] }[];
  activeDeckPresetIndex?: number | null;
  dailyContracts?: DailyContract[];
  dailyContractsDate?: string;
}

export interface SavedSharedPlayerProfileData extends Partial<SharedPlayerProfileState> {
  schemaVersion?: number;
  claimedAchievements?: string[];
  unlockedAchievements?: string[];
  achievementProgress?: Record<string, number>;
  tieredAchievements?: AchievementProgression[];
  timestamp?: number;
}

export interface SavedStoryModeProgressData {
  schemaVersion: number;
  playerName: string;
  storyProgress: StoryProgressState;
  lastSavedTimestamp: number;
}

/**
 * Estado persistente del Modo Campaña (guardado individual de Campaña + perfil compartido).
 * No contiene progreso del Modo Historia.
 */
export interface PlayerPersistentState extends SharedPlayerProfileState {
  activeCampaignIndex: number;
  unlockedCampaigns: number[];
  campaignsProgress: Record<number, CampaignProgressData>;
  campaignPhase: 'ALLEY' | 'TOURNAMENT';
  alleyCurrentFight: number;
  defeatedAlleyOpponents: string[];
  campaign1LossCount: number;
  statsCampaignLosses: number;
  tournamentRound: 1 | 2 | 3;
  defeatedTournamentContenders?: string[];
}

export interface SavedPlayerProgressData extends Partial<PlayerPersistentState> {
  schemaVersion?: number;
  claimedAchievements?: string[];
  unlockedAchievements?: string[];
  achievementProgress?: Record<string, number>;
  tieredAchievements?: AchievementProgression[];
  statsLost?: number;
  timestamp?: number;
  /** Campo heredado únicamente para migración desde v2 hacia `story_mode_save`. */
  storyProgress?: StoryProgressState;
}

export const CURRENT_SAVE_SCHEMA_VERSION = 3;

// Migraciones versionadas del guardado de Campaña:
// - 0 -> 1: establece línea base versionada para partidas previas sin schemaVersion.
// - 1 -> 2: preservación compatible.
// - 2 -> 3: separa el Modo Historia en su propio slot independiente (`story_mode_save`)
//           y el perfil compartido en `player_profile_save`.
const SAVE_MIGRATIONS: Record<number, (data: SavedPlayerProgressData) => SavedPlayerProgressData> = {
  0: (data) => data,
  1: (data) => data,
  2: (data) => data,
};

export function migrateSaveData(raw: unknown): SavedPlayerProgressData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const candidate = raw as SavedPlayerProgressData;
  if (!candidate.playerName) {
    return null;
  }

  const detectedVersion =
    typeof candidate.schemaVersion === 'number' && Number.isFinite(candidate.schemaVersion)
      ? candidate.schemaVersion
      : 0;

  if (detectedVersion > CURRENT_SAVE_SCHEMA_VERSION) {
    console.warn(
      `El guardado tiene schemaVersion=${detectedVersion}, más reciente que la soportada (${CURRENT_SAVE_SCHEMA_VERSION}). Se cargará sin modificar.`
    );
    return candidate;
  }

  let data: SavedPlayerProgressData = { ...candidate };
  for (let version = detectedVersion; version < CURRENT_SAVE_SCHEMA_VERSION; version++) {
    const migrateStep = SAVE_MIGRATIONS[version];
    if (migrateStep) {
      data = migrateStep(data);
    }
  }

  data.schemaVersion = CURRENT_SAVE_SCHEMA_VERSION;
  return data;
}

export const SAVE_STORAGE_KEY = 'dungeon_dice_save';
export const PLAYER_PROFILE_STORAGE_KEY = 'dungeon_dice_player_profile';
export const STORY_SAVE_STORAGE_KEY = 'dungeon_dice_story_save';

export function getCampaignSaveStorageKey(campaignIndex: number): string {
  return `dungeon_dice_campaign_${campaignIndex}_save`;
}

export function getCampaignIdbSlotKey(campaignIndex: number): string {
  return `campaign_${campaignIndex}_slot`;
}

export type SavedGameModeKind = 'NONE' | 'CAMPAIGN' | 'STORY_ONLY' | 'BOTH';

export interface LocalSavedGameSummary {
  hasCampaignSave: boolean;
  hasSharedProfile: boolean;
  hasStorySave: boolean;
  hasHydratableSave: boolean;
  mode: SavedGameModeKind;
}

export interface LoadedPersistenceBundle {
  /** Guardado real de Campaña (`main_save` + `campaign_*_slot`), o null si nunca se guardó Campaña. */
  campaignSave: SavedPlayerProgressData | null;
  /** Perfil compartido hidratable más reciente (desde `player_profile_save` o `main_save`). */
  sharedProfile: SavedSharedPlayerProfileData | null;
  /** Guardado individual de Modo Historia (`story_mode_save` o migración legacy). */
  storySave: SavedStoryModeProgressData | null;
  hasCampaignSave: boolean;
  hasStorySave: boolean;
  hasHydratableSave: boolean;
  mode: SavedGameModeKind;
}

function isValidSharedProfileRecord(raw: unknown): raw is SavedSharedPlayerProfileData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as SavedSharedPlayerProfileData;
  if (typeof candidate.playerName !== 'string' || candidate.playerName.trim().length === 0) {
    return false;
  }
  const hasDeck = Array.isArray(candidate.playerDeck) && candidate.playerDeck.length > 0;
  const hasCoreStats =
    typeof candidate.playerGold === 'number' || typeof candidate.playerLevel === 'number';
  return hasDeck || hasCoreStats;
}

function isValidCampaignSaveRecord(raw: unknown): raw is SavedPlayerProgressData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const candidate = raw as SavedPlayerProgressData;
  if (typeof candidate.playerName !== 'string' || candidate.playerName.trim().length === 0) {
    return false;
  }
  const hasCampaignsMap = Boolean(
    candidate.campaignsProgress &&
      typeof candidate.campaignsProgress === 'object' &&
      !Array.isArray(candidate.campaignsProgress) &&
      Object.keys(candidate.campaignsProgress).length > 0
  );
  const hasLegacyCampaignFields = Boolean(
    candidate.campaignPhase === 'ALLEY' ||
      candidate.campaignPhase === 'TOURNAMENT' ||
      typeof candidate.alleyCurrentFight === 'number' ||
      (Array.isArray(candidate.unlockedCampaigns) && candidate.unlockedCampaigns.length > 0)
  );
  return hasCampaignsMap || hasLegacyCampaignFields;
}

function computeSavedGameMode(
  hasCampaignSave: boolean,
  hasStorySave: boolean,
  hasSharedProfile: boolean
): { hasHydratableSave: boolean; mode: SavedGameModeKind } {
  if (hasCampaignSave) {
    return {
      hasHydratableSave: true,
      mode: hasStorySave ? 'BOTH' : 'CAMPAIGN',
    };
  }
  if (hasStorySave && hasSharedProfile) {
    return {
      hasHydratableSave: true,
      mode: 'STORY_ONLY',
    };
  }
  return {
    hasHydratableSave: false,
    mode: 'NONE',
  };
}

export function getLocalSavedGameSummary(): LocalSavedGameSummary {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return {
        hasCampaignSave: false,
        hasSharedProfile: false,
        hasStorySave: false,
        hasHydratableSave: false,
        mode: 'NONE',
      };
    }
    const localCampaign = loadPlayerProgressFromStorage();
    const localProfile = readLocalSharedPlayerProfile();
    const localStory = readLocalStoryModeSave();

    const hasCampaignSave = Boolean(localCampaign);
    const hasSharedProfile = Boolean(localProfile || localCampaign);
    const hasStorySave = Boolean(localStory);
    const { hasHydratableSave, mode } = computeSavedGameMode(
      hasCampaignSave,
      hasStorySave,
      hasSharedProfile
    );

    return {
      hasCampaignSave,
      hasSharedProfile,
      hasStorySave,
      hasHydratableSave,
      mode,
    };
  } catch {
    return {
      hasCampaignSave: false,
      hasSharedProfile: false,
      hasStorySave: false,
      hasHydratableSave: false,
      mode: 'NONE',
    };
  }
}

export function hasAnyLocalSavedGame(): boolean {
  return getLocalSavedGameSummary().hasHydratableSave;
}

/**
 * Comprueba de forma asíncrona si ya existe un perfil compartido comprometido en disco
 * (`player_profile_save` o `main_save` en localStorage o IndexedDB).
 */
export async function hasPersistedSharedProfileAsync(): Promise<boolean> {
  if (readLocalSharedPlayerProfile() || loadPlayerProgressFromStorage()) {
    return true;
  }
  try {
    const [idbProfile, idbMain] = await Promise.all([
      dexieStorage.get<SavedSharedPlayerProfileData>('gameProgress', 'player_profile_save'),
      dexieStorage.get<SavedPlayerProgressData>('gameProgress', 'main_save'),
    ]);
    return isValidSharedProfileRecord(idbProfile) || isValidSharedProfileRecord(idbMain);
  } catch {
    return false;
  }
}

function buildSharedProfilePayload(
  profile: SharedPlayerProfileState,
  achievements: Achievement[],
  tieredAchievements: AchievementProgression[],
  timestamp: number
): SavedSharedPlayerProfileData {
  const achievementProgress: Record<string, number> = {};
  achievements.forEach((a) => {
    if (typeof a.progress === 'number' && a.progress > 0) {
      achievementProgress[a.id] = a.progress;
    }
  });

  return {
    playerName: profile.playerName,
    playerGold: profile.playerGold,
    playerDeck: profile.playerDeck,
    orbBank: profile.orbBank,
    unlockedSpells: profile.unlockedSpells,
    maxSpellSlots: profile.maxSpellSlots,
    equippedSpells: profile.equippedSpells,
    survivalHighScore: profile.survivalHighScore,
    survivalHighScoresByDifficulty: profile.survivalHighScoresByDifficulty,
    statsWon: profile.statsWon,
    statsColiseumLosses: profile.statsColiseumLosses,
    statsMinionsSummoned: profile.statsMinionsSummoned,
    statsTitansAwakened: profile.statsTitansAwakened,
    playerExp: profile.playerExp,
    playerLevel: profile.playerLevel,
    maxPlayerHp: profile.maxPlayerHp,
    masterAtkBonus: profile.masterAtkBonus,
    masterStartingManaBonus: profile.masterStartingManaBonus,
    masterShieldChargeLevel: profile.masterShieldChargeLevel,
    forgeInventory: profile.forgeInventory,
    forgeMasteryLevel: profile.forgeMasteryLevel,
    forgeMasteryExp: profile.forgeMasteryExp,
    forgeTotalAttempts: profile.forgeTotalAttempts,
    forgeTotalSuccesses: profile.forgeTotalSuccesses,
    masterCustomization: profile.masterCustomization,
    completedHouseTutorials: profile.completedHouseTutorials,
    deckPresets: profile.deckPresets,
    activeDeckPresetIndex: profile.activeDeckPresetIndex,
    dailyContracts: profile.dailyContracts,
    dailyContractsDate: profile.dailyContractsDate,
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    claimedAchievements: achievements.filter((a) => a.isClaimed).map((a) => a.id),
    unlockedAchievements: achievements
      .filter((a) => a.isUnlocked || a.isClaimed)
      .map((a) => a.id),
    achievementProgress,
    tieredAchievements,
    timestamp,
  };
}

function parseSharedProfileRecord(raw: unknown): SavedSharedPlayerProfileData | null {
  if (!raw) return null;
  try {
    const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
    const parsed = unwrapped ? unwrapped.data : typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (isValidSharedProfileRecord(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function pickNewestSharedProfile(
  ...candidates: Array<SavedSharedPlayerProfileData | null | undefined>
): SavedSharedPlayerProfileData | null {
  let best: SavedSharedPlayerProfileData | null = null;
  let bestTime = -1;
  for (const cand of candidates) {
    if (!isValidSharedProfileRecord(cand)) continue;
    const ts = typeof cand.timestamp === 'number' && Number.isFinite(cand.timestamp) ? cand.timestamp : 0;
    if (!best || ts > bestTime) {
      best = cand;
      bestTime = ts;
    }
  }
  return best;
}

function readLocalSharedPlayerProfile(): SavedSharedPlayerProfileData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const primary = parseSharedProfileRecord(localStorage.getItem(PLAYER_PROFILE_STORAGE_KEY));
    const fallback = parseSharedProfileRecord(
      localStorage.getItem('idb_fallback_gameProgress_player_profile_save')
    );
    // Rescate compatible si una versión previa escribió un perfil sin datos de campaña en SAVE_STORAGE_KEY
    let legacyProfileInMainKey: SavedSharedPlayerProfileData | null = null;
    if (!primary && !fallback) {
      const rawMain = localStorage.getItem(SAVE_STORAGE_KEY);
      if (rawMain) {
        const parsedMain = JSON.parse(rawMain);
        if (!isValidCampaignSaveRecord(parsedMain) && isValidSharedProfileRecord(parsedMain)) {
          legacyProfileInMainKey = parsedMain;
        }
      }
    }
    return pickNewestSharedProfile(primary, fallback, legacyProfileInMainKey);
  } catch {
    return null;
  }
}

function overlaySharedProfileOntoSave(
  baseSave: SavedPlayerProgressData,
  profile: SavedSharedPlayerProfileData
): SavedPlayerProgressData {
  return {
    ...baseSave,
    playerName: profile.playerName ?? baseSave.playerName,
    playerGold: profile.playerGold ?? baseSave.playerGold,
    playerDeck: Array.isArray(profile.playerDeck) ? profile.playerDeck : baseSave.playerDeck,
    orbBank: Array.isArray(profile.orbBank) ? profile.orbBank : baseSave.orbBank,
    unlockedSpells: Array.isArray(profile.unlockedSpells)
      ? profile.unlockedSpells
      : baseSave.unlockedSpells,
    maxSpellSlots: profile.maxSpellSlots ?? baseSave.maxSpellSlots,
    equippedSpells: Array.isArray(profile.equippedSpells)
      ? profile.equippedSpells
      : baseSave.equippedSpells,
    survivalHighScore: profile.survivalHighScore ?? baseSave.survivalHighScore,
    survivalHighScoresByDifficulty:
      profile.survivalHighScoresByDifficulty ?? baseSave.survivalHighScoresByDifficulty,
    statsWon: profile.statsWon ?? baseSave.statsWon,
    statsColiseumLosses: profile.statsColiseumLosses ?? baseSave.statsColiseumLosses,
    statsMinionsSummoned: profile.statsMinionsSummoned ?? baseSave.statsMinionsSummoned,
    statsTitansAwakened: profile.statsTitansAwakened ?? baseSave.statsTitansAwakened,
    playerExp: profile.playerExp ?? baseSave.playerExp,
    playerLevel: profile.playerLevel ?? baseSave.playerLevel,
    maxPlayerHp: profile.maxPlayerHp ?? baseSave.maxPlayerHp,
    masterAtkBonus: profile.masterAtkBonus ?? baseSave.masterAtkBonus,
    masterStartingManaBonus: profile.masterStartingManaBonus ?? baseSave.masterStartingManaBonus,
    masterShieldChargeLevel: profile.masterShieldChargeLevel ?? baseSave.masterShieldChargeLevel,
    forgeInventory: profile.forgeInventory ?? baseSave.forgeInventory,
    forgeMasteryLevel: profile.forgeMasteryLevel ?? baseSave.forgeMasteryLevel,
    forgeMasteryExp: profile.forgeMasteryExp ?? baseSave.forgeMasteryExp,
    forgeTotalAttempts: profile.forgeTotalAttempts ?? baseSave.forgeTotalAttempts,
    forgeTotalSuccesses: profile.forgeTotalSuccesses ?? baseSave.forgeTotalSuccesses,
    masterCustomization: profile.masterCustomization ?? baseSave.masterCustomization,
    completedHouseTutorials: Array.isArray(profile.completedHouseTutorials)
      ? profile.completedHouseTutorials
      : baseSave.completedHouseTutorials,
    deckPresets: Array.isArray(profile.deckPresets) ? profile.deckPresets : baseSave.deckPresets,
    activeDeckPresetIndex:
      profile.activeDeckPresetIndex !== undefined
        ? profile.activeDeckPresetIndex
        : baseSave.activeDeckPresetIndex,
    dailyContracts: Array.isArray(profile.dailyContracts)
      ? profile.dailyContracts
      : baseSave.dailyContracts,
    dailyContractsDate: profile.dailyContractsDate ?? baseSave.dailyContractsDate,
    claimedAchievements: Array.isArray(profile.claimedAchievements)
      ? profile.claimedAchievements
      : baseSave.claimedAchievements,
    unlockedAchievements: Array.isArray(profile.unlockedAchievements)
      ? profile.unlockedAchievements
      : baseSave.unlockedAchievements,
    achievementProgress: profile.achievementProgress ?? baseSave.achievementProgress,
    tieredAchievements: Array.isArray(profile.tieredAchievements)
      ? profile.tieredAchievements
      : baseSave.tieredAchievements,
  };
}

function parseStorySaveRecord(raw: unknown): SavedStoryModeProgressData | null {
  if (!raw) return null;
  try {
    const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
    const parsed = (
      unwrapped ? unwrapped.data : typeof raw === 'string' ? JSON.parse(raw) : raw
    ) as Partial<SavedStoryModeProgressData>;
    if (!parsed || typeof parsed !== 'object' || !parsed.storyProgress) return null;
    return {
      schemaVersion:
        typeof parsed.schemaVersion === 'number'
          ? parsed.schemaVersion
          : CURRENT_SAVE_SCHEMA_VERSION,
      playerName: typeof parsed.playerName === 'string' ? parsed.playerName : 'Viajero',
      storyProgress: normalizeStoryProgressState(parsed.storyProgress),
      lastSavedTimestamp:
        typeof parsed.lastSavedTimestamp === 'number' && Number.isFinite(parsed.lastSavedTimestamp)
          ? parsed.lastSavedTimestamp
          : 0,
    };
  } catch {
    return null;
  }
}

function readLocalStoryModeSave(): SavedStoryModeProgressData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const primary = parseStorySaveRecord(localStorage.getItem(STORY_SAVE_STORAGE_KEY));
    const fallback = parseStorySaveRecord(
      localStorage.getItem('idb_fallback_gameProgress_story_mode_save')
    );
    if (!primary) return fallback;
    if (!fallback) return primary;
    return fallback.lastSavedTimestamp > primary.lastSavedTimestamp ? fallback : primary;
  } catch {
    return null;
  }
}

/**
 * Guarda de forma INDIVIDUAL el progreso del Modo Historia (`story_mode_save`)
 * sin tocar el guardado de Campaña (`main_save` ni `campaign_*_slot`).
 * Opcionalmente actualiza también el perfil compartido del jugador (`player_profile_save`).
 */
export async function saveStoryModeSaveToStorage(params: {
  storyProgress: StoryProgressState;
  sharedProfile?: SharedPlayerProfileState;
  achievements?: Achievement[];
  tieredAchievements?: AchievementProgression[];
  saveSharedProfile?: boolean;
}): Promise<boolean> {
  try {
    const now = Date.now();
    const storyPayload: SavedStoryModeProgressData = {
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      playerName: params.sharedProfile?.playerName || 'Viajero',
      storyProgress: normalizeStoryProgressState(params.storyProgress),
      lastSavedTimestamp: now,
    };

    let localStoryOk = false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORY_SAVE_STORAGE_KEY, JSON.stringify(storyPayload));
        dexieStorage.clearLocalStorageFallback('gameProgress', 'story_mode_save');
        localStoryOk = true;
      }
    } catch (_) {}

    const idbOpts = { skipLocalStorageFallback: localStoryOk, updatedAt: now };
    const idbWrites: Promise<boolean>[] = [
      dexieStorage.set('gameProgress', 'story_mode_save', storyPayload, idbOpts),
    ];

    if (
      params.saveSharedProfile !== false &&
      params.sharedProfile &&
      params.achievements &&
      params.tieredAchievements
    ) {
      const profilePayload = buildSharedProfilePayload(
        params.sharedProfile,
        params.achievements,
        params.tieredAchievements,
        now
      );
      let localProfileOk = false;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(PLAYER_PROFILE_STORAGE_KEY, JSON.stringify(profilePayload));
          dexieStorage.clearLocalStorageFallback('gameProgress', 'player_profile_save');
          localProfileOk = true;
        }
      } catch (_) {}

      const profileIdbOpts = { skipLocalStorageFallback: localProfileOk, updatedAt: now };
      const mirrorIdbOpts = { skipLocalStorageFallback: true, updatedAt: now };

      idbWrites.push(
        dexieStorage.set('gameProgress', 'player_profile_save', profilePayload, profileIdbOpts),
        dexieStorage.set('inventory', 'player_deck', params.sharedProfile.playerDeck, mirrorIdbOpts),
        dexieStorage.set('inventory', 'player_orbs', params.sharedProfile.orbBank, mirrorIdbOpts),
        dexieStorage.set(
          'inventory',
          'forge_inventory',
          params.sharedProfile.forgeInventory,
          mirrorIdbOpts
        ),
        dexieStorage.set(
          'customization',
          'master_piece',
          params.sharedProfile.masterCustomization,
          mirrorIdbOpts
        ),
        dexieStorage.set(
          'customization',
          'tiered_achievements',
          params.tieredAchievements,
          mirrorIdbOpts
        )
      );
    }

    const idbResults = await Promise.all(idbWrites);
    const idbStoryOk = idbResults[0] === true;
    return localStoryOk || idbStoryOk;
  } catch (e) {
    console.error('Error saving Story Mode progress:', e);
    return false;
  }
}

/**
 * Carga y reconcilia de forma INDIVIDUAL el guardado del Modo Historia (`story_mode_save`)
 * entre localStorage e IndexedDB, con migración transparente desde partidas antiguas si aún
 * no existe un archivo individual de Historia.
 */
export async function loadStoryModeSaveFromStorageAsync(options?: {
  fallbackPlayerName?: string;
  legacyEmbeddedStory?: StoryProgressState;
}): Promise<SavedStoryModeProgressData | null> {
  const localStory = readLocalStoryModeSave();
  let idbStory: SavedStoryModeProgressData | null = null;
  let idbStorySource: DBReadResult<SavedStoryModeProgressData>['source'] | null = null;

  try {
    const rawIdbMeta = await dexieStorage.getWithMeta<SavedStoryModeProgressData>(
      'gameProgress',
      'story_mode_save'
    );
    if (rawIdbMeta) {
      idbStory = parseStorySaveRecord(rawIdbMeta.data);
      idbStorySource = rawIdbMeta.source;
    }
  } catch (_) {}

  const newest =
    idbStory && (!localStory || idbStory.lastSavedTimestamp > localStory.lastSavedTimestamp)
      ? idbStory
      : localStory;

  if (newest) {
    const localTime = localStory?.lastSavedTimestamp || 0;
    const idbTime = idbStorySource === 'idb' && idbStory ? idbStory.lastSavedTimestamp || 0 : -1;

    if (!localStory || newest.lastSavedTimestamp > localTime) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORY_SAVE_STORAGE_KEY, JSON.stringify(newest));
          dexieStorage.clearLocalStorageFallback('gameProgress', 'story_mode_save');
        }
      } catch (_) {}
    }

    // Reconciliación bidireccional: si `localStorage` es más reciente que IndexedDB (p. ej. tras reactivar IDB),
    // sincronizar el avance hacia IndexedDB en segundo plano.
    if (dexieStorage.isIndexedDbAvailable() && newest.lastSavedTimestamp > idbTime) {
      void dexieStorage
        .set('gameProgress', 'story_mode_save', newest, {
          skipLocalStorageFallback: true,
          updatedAt: newest.lastSavedTimestamp || Date.now(),
        })
        .catch(() => {});
    }

    return newest;
  }

  // Migración de respaldo única para partidas previas (v2 embebida o clave legacy por playerName)
  const legacyFromMain = options?.legacyEmbeddedStory
    ? normalizeStoryProgressState(options.legacyEmbeddedStory)
    : null;
  const legacyFromLocal = loadStoryProgressState(options?.fallbackPlayerName);
  const hasLegacyMainProgress = Boolean(
    legacyFromMain &&
      (legacyFromMain.totalStoryWins > 0 ||
        Object.values(legacyFromMain.completedEncountersByStory).some((arr) => arr.length > 0) ||
        Object.values(legacyFromMain.introSeenByStory).some(Boolean))
  );
  const hasLegacyLocalProgress = Boolean(
    legacyFromLocal.totalStoryWins > 0 ||
      Object.values(legacyFromLocal.completedEncountersByStory).some((arr) => arr.length > 0) ||
      Object.values(legacyFromLocal.introSeenByStory).some(Boolean)
  );

  if (hasLegacyMainProgress && legacyFromMain) {
    return {
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      playerName: options?.fallbackPlayerName || 'Viajero',
      storyProgress: legacyFromMain,
      lastSavedTimestamp: 0,
    };
  }
  if (hasLegacyLocalProgress) {
    return {
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      playerName: options?.fallbackPlayerName || 'Viajero',
      storyProgress: legacyFromLocal,
      lastSavedTimestamp: 0,
    };
  }

  return null;
}

const campaignSlotMemoryCache = new Map<number, CampaignProgressData>();
const hydratedCampaignSlots = new Set<number>();
const inFlightCampaignSlotReads = new Map<number, Promise<CampaignProgressData | null>>();

export function resetPersistenceMemoryCaches(): void {
  campaignSlotMemoryCache.clear();
  hydratedCampaignSlots.clear();
  dexieStorage.clearMemoryCache();
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  try {
    window.addEventListener('storage', (ev: StorageEvent) => {
      if (
        ev.key === null ||
        ev.key === SAVE_STORAGE_KEY ||
        ev.key === PLAYER_PROFILE_STORAGE_KEY ||
        ev.key === STORY_SAVE_STORAGE_KEY ||
        ev.key.startsWith('dungeon_dice_campaign_') ||
        ev.key.startsWith('idb_fallback_')
      ) {
        campaignSlotMemoryCache.clear();
        hydratedCampaignSlots.clear();
      }
    });
  } catch (_) {}
}

function parseCampaignSlotRecord(raw: unknown): CampaignProgressData | null {
  if (!raw) return null;
  try {
    const unwrapped = unwrapDexieFallbackValue<unknown>(raw);
    const parsed = unwrapped ? unwrapped.data : typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (
      parsed &&
      typeof parsed === 'object' &&
      ('phase' in parsed || 'status' in parsed || 'fight' in parsed)
    ) {
      return parsed as CampaignProgressData;
    }
    return null;
  } catch {
    return null;
  }
}

function pickNewestCampaignSlot(
  ...candidates: Array<CampaignProgressData | null | undefined>
): CampaignProgressData | null {
  let best: CampaignProgressData | null = null;
  let bestTime = -1;
  for (const cand of candidates) {
    if (!cand || typeof cand !== 'object') continue;
    const ts = typeof cand.lastSavedTimestamp === 'number' ? cand.lastSavedTimestamp : 0;
    if (!best || ts > bestTime) {
      best = cand;
      bestTime = ts;
    }
  }
  return best;
}

function readLocalIndividualCampaignSlot(campaignIndex: number): CampaignProgressData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const primaryRaw = localStorage.getItem(getCampaignSaveStorageKey(campaignIndex));
    const idbFallbackRaw = localStorage.getItem(
      `idb_fallback_gameProgress_${getCampaignIdbSlotKey(campaignIndex)}`
    );
    return pickNewestCampaignSlot(
      parseCampaignSlotRecord(primaryRaw),
      parseCampaignSlotRecord(idbFallbackRaw)
    );
  } catch {
    return null;
  }
}

function writeLocalCampaignSlot(campaignIndex: number, slotData: CampaignProgressData): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const key = getCampaignSaveStorageKey(campaignIndex);
    const payload = {
      campaignIndex,
      ...slotData,
    };
    localStorage.setItem(key, JSON.stringify(payload));
    dexieStorage.clearLocalStorageFallback('gameProgress', getCampaignIdbSlotKey(campaignIndex));
    return true;
  } catch {
    return false;
  }
}

/**
 * Guarda el progreso individual de una campaña específica en su propio slot persistente
 * tanto en localStorage como en IndexedDB (Dexie), esperando a que el commit de IndexedDB finalice.
 */
export async function saveIndividualCampaignProgress(
  campaignIndex: number,
  campaignData: CampaignProgressData,
  extraContext?: {
    playerName?: string;
    playerLevel?: number;
    timestamp?: number;
  }
): Promise<boolean> {
  try {
    const key = getCampaignSaveStorageKey(campaignIndex);
    const saveTs =
      typeof extraContext?.timestamp === 'number' && Number.isFinite(extraContext.timestamp)
        ? extraContext.timestamp
        : Date.now();
    const payload = {
      campaignIndex,
      ...campaignData,
      playerName: extraContext?.playerName || 'Viajero',
      playerLevel: extraContext?.playerLevel || 1,
      lastSavedTimestamp: saveTs,
    };

    campaignSlotMemoryCache.set(campaignIndex, payload);
    hydratedCampaignSlots.add(campaignIndex);

    let localSlotOk = false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(payload));
        dexieStorage.clearLocalStorageFallback('gameProgress', getCampaignIdbSlotKey(campaignIndex));
        localSlotOk = true;
      }
    } catch (_) {}

    const idbSlotOk = await dexieStorage.set(
      'gameProgress',
      getCampaignIdbSlotKey(campaignIndex),
      payload,
      { skipLocalStorageFallback: localSlotOk, updatedAt: saveTs }
    );
    return localSlotOk || idbSlotOk;
  } catch (e) {
    console.error(`Error saving individual campaign ${campaignIndex}:`, e);
    return false;
  }
}

/**
 * Carga y reconcilia de forma asíncrona el slot individual de una campaña específica
 * combinando localStorage, caché en memoria y `campaign_${idx}_slot` en IndexedDB,
 * rehidratando localStorage automáticamente si IndexedDB contiene un estado más reciente.
 */
export async function loadIndividualCampaignProgressAsync(
  campaignIndex: number
): Promise<CampaignProgressData | null> {
  const existingInFlight = inFlightCampaignSlotReads.get(campaignIndex);
  if (existingInFlight) {
    return existingInFlight;
  }

  let promise: Promise<CampaignProgressData | null> | null = null;
  promise = (async () => {
    const localSlot = readLocalIndividualCampaignSlot(campaignIndex);
    const cachedMemSlot = campaignSlotMemoryCache.get(campaignIndex) || null;
    let idbSlot: CampaignProgressData | null = null;
    let idbSlotSource: DBReadResult<CampaignProgressData>['source'] | null = null;

    try {
      const rawIdbMeta = await dexieStorage.getWithMeta<CampaignProgressData>(
        'gameProgress',
        getCampaignIdbSlotKey(campaignIndex)
      );
      if (rawIdbMeta) {
        idbSlot = parseCampaignSlotRecord(rawIdbMeta.data);
        idbSlotSource = rawIdbMeta.source;
      }
    } catch (_) {}

    hydratedCampaignSlots.add(campaignIndex);
    // Si ninguno de los respaldos persistentes (IDB ni localStorage) tiene datos, limpiar caché en memoria
    // para evitar resucitar un slot borrado externamente.
    if (!localSlot && !idbSlot) {
      campaignSlotMemoryCache.delete(campaignIndex);
      return null;
    }

    const newest = pickNewestCampaignSlot(idbSlot, localSlot, cachedMemSlot);
    if (!newest) {
      return null;
    }

    campaignSlotMemoryCache.set(campaignIndex, newest);
    const localTime = localSlot?.lastSavedTimestamp || 0;
    const idbTime = idbSlotSource === 'idb' && idbSlot ? idbSlot.lastSavedTimestamp || 0 : -1;
    const newestTime = newest.lastSavedTimestamp || 0;
    if (!localSlot || newestTime > localTime) {
      writeLocalCampaignSlot(campaignIndex, newest);
    }
    if (dexieStorage.isIndexedDbAvailable() && newestTime > idbTime) {
      void dexieStorage
        .set('gameProgress', getCampaignIdbSlotKey(campaignIndex), newest, {
          skipLocalStorageFallback: true,
          updatedAt: newestTime || Date.now(),
        })
        .catch(() => {});
    }

    return newest;
  })().finally(() => {
    if (inFlightCampaignSlotReads.get(campaignIndex) === promise) {
      inFlightCampaignSlotReads.delete(campaignIndex);
    }
  });

  inFlightCampaignSlotReads.set(campaignIndex, promise);
  return promise;
}

/**
 * Carga de forma síncrona el archivo de guardado individual de una campaña específica
 * reconciliando localStorage (clave principal y respaldo idb_fallback) con el caché hidratado
 * desde IndexedDB, y disparando una hidratación asíncrona en segundo plano si aún no se consultó IDB.
 */
export function loadIndividualCampaignProgress(campaignIndex: number): CampaignProgressData | null {
  try {
    const localSlot = readLocalIndividualCampaignSlot(campaignIndex);
    const cachedMemSlot = campaignSlotMemoryCache.get(campaignIndex) || null;

    if (
      !hydratedCampaignSlots.has(campaignIndex) &&
      typeof window !== 'undefined' &&
      dexieStorage.isIndexedDbAvailable()
    ) {
      void loadIndividualCampaignProgressAsync(campaignIndex);
    }

    // Si localStorage no tiene el slot y no hay respaldo IDB disponible, no resucitar ni re-escribir desde caché RAM
    if (!localSlot && !dexieStorage.isIndexedDbAvailable()) {
      campaignSlotMemoryCache.delete(campaignIndex);
      return null;
    }

    const newest = pickNewestCampaignSlot(cachedMemSlot, localSlot);
    if (newest) {
      campaignSlotMemoryCache.set(campaignIndex, newest);
    }
    return newest;
  } catch {
    return null;
  }
}

export interface SaveProgressResult {
  ok: boolean;
  partial: boolean;
  failedSlots: string[];
  error?: string;
}

/**
 * Guarda de forma INDIVIDUAL el progreso del Modo Campaña (`main_save` + `campaign_*_slot`)
 * junto con el perfil compartido del jugador (`player_profile_save`),
 * sin tocar ni sobrescribir el guardado individual del Modo Historia (`story_mode_save`).
 * Acumula resultados individuales con `Promise.allSettled` y reporta fallo o guardado parcial
 * indicando exactamente qué ranuras fallaron.
 */
export async function savePlayerProgressToStorage(
  state: PlayerPersistentState,
  achievements: Achievement[],
  tieredAchievements: AchievementProgression[]
): Promise<SaveProgressResult> {
  try {
    const now = Date.now();
    const sharedProfilePayload = buildSharedProfilePayload(
      state,
      achievements,
      tieredAchievements,
      now
    );

    const saveData: SavedPlayerProgressData = {
      ...state,
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      claimedAchievements: sharedProfilePayload.claimedAchievements,
      unlockedAchievements: sharedProfilePayload.unlockedAchievements,
      achievementProgress: sharedProfilePayload.achievementProgress,
      tieredAchievements,
      timestamp: now,
    };

    let localMainOk = false;
    let localProfileOk = false;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
        dexieStorage.clearLocalStorageFallback('gameProgress', 'main_save');
        localMainOk = true;
      } catch (_) {}
      try {
        localStorage.setItem(PLAYER_PROFILE_STORAGE_KEY, JSON.stringify(sharedProfilePayload));
        dexieStorage.clearLocalStorageFallback('gameProgress', 'player_profile_save');
        localProfileOk = true;
      } catch (_) {}
    }

    const mainIdbOpts = { skipLocalStorageFallback: localMainOk, updatedAt: now };
    const profileIdbOpts = { skipLocalStorageFallback: localProfileOk, updatedAt: now };
    const mirrorIdbOpts = { skipLocalStorageFallback: true, updatedAt: now };

    const idbTasks: Array<{
      slot: string;
      kind: 'main' | 'profile' | 'mirror';
      promise: Promise<boolean>;
    }> = [
      {
        slot: 'main_save',
        kind: 'main',
        promise: dexieStorage.set('gameProgress', 'main_save', saveData, mainIdbOpts),
      },
      {
        slot: 'player_profile_save',
        kind: 'profile',
        promise: dexieStorage.set(
          'gameProgress',
          'player_profile_save',
          sharedProfilePayload,
          profileIdbOpts
        ),
      },
      {
        slot: 'inventory:player_deck',
        kind: 'mirror',
        promise: dexieStorage.set('inventory', 'player_deck', state.playerDeck, mirrorIdbOpts),
      },
      {
        slot: 'inventory:player_orbs',
        kind: 'mirror',
        promise: dexieStorage.set('inventory', 'player_orbs', state.orbBank, mirrorIdbOpts),
      },
      {
        slot: 'inventory:forge_inventory',
        kind: 'mirror',
        promise: dexieStorage.set(
          'inventory',
          'forge_inventory',
          state.forgeInventory,
          mirrorIdbOpts
        ),
      },
      {
        slot: 'customization:master_piece',
        kind: 'mirror',
        promise: dexieStorage.set(
          'customization',
          'master_piece',
          state.masterCustomization,
          mirrorIdbOpts
        ),
      },
      {
        slot: 'customization:tiered_achievements',
        kind: 'mirror',
        promise: dexieStorage.set(
          'customization',
          'tiered_achievements',
          tieredAchievements,
          mirrorIdbOpts
        ),
      },
    ];

    const campaignTasks: Array<{ slot: string; promise: Promise<boolean> }> = [];
    if (state.campaignsProgress) {
      Object.entries(state.campaignsProgress).forEach(([idxStr, campData]) => {
        const campIdx = parseInt(idxStr, 10);
        if (!isNaN(campIdx) && campData) {
          campaignTasks.push({
            slot: getCampaignIdbSlotKey(campIdx),
            promise: saveIndividualCampaignProgress(campIdx, campData, {
              playerName: state.playerName,
              playerLevel: state.playerLevel,
              timestamp: now,
            }),
          });
        }
      });
    }

    const [idbSettled, campaignSettled] = await Promise.all([
      Promise.allSettled(idbTasks.map((t) => t.promise)),
      Promise.allSettled(campaignTasks.map((t) => t.promise)),
    ]);

    const idbAvailable = dexieStorage.isIndexedDbAvailable();
    const failedSlots: string[] = [];
    let succeededCount = 0;

    idbSettled.forEach((res, idx) => {
      const task = idbTasks[idx];
      const idbOk = res.status === 'fulfilled' && res.value === true;
      if (task.kind === 'main') {
        if (localMainOk || idbOk) {
          succeededCount++;
        } else {
          failedSlots.push(task.slot);
        }
      } else if (task.kind === 'profile') {
        if (localProfileOk || idbOk) {
          succeededCount++;
        } else {
          failedSlots.push(task.slot);
        }
      } else {
        const coveredLocally = !idbAvailable && localMainOk && localProfileOk;
        if (idbOk || (res.status === 'fulfilled' && coveredLocally)) {
          succeededCount++;
        } else {
          failedSlots.push(task.slot);
        }
      }
    });

    campaignSettled.forEach((res, idx) => {
      const task = campaignTasks[idx];
      if (res.status === 'fulfilled' && res.value === true) {
        succeededCount++;
      } else {
        failedSlots.push(task.slot);
      }
    });

    if (failedSlots.length === 0) {
      return { ok: true, partial: false, failedSlots: [] };
    }

    const partial = succeededCount > 0;
    const errorMsg = partial
      ? `Guardado parcial: fallaron las ranuras (${failedSlots.join(', ')})`
      : `Error al guardar las ranuras (${failedSlots.join(', ')})`;
    console.error(errorMsg);
    return {
      ok: false,
      partial,
      failedSlots,
      error: errorMsg,
    };
  } catch (e) {
    console.error('Error saving game progress:', e);
    return {
      ok: false,
      partial: false,
      failedSlots: ['main_save'],
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

/**
 * Lee de forma síncrona el archivo de guardado principal desde localStorage
 */
export function loadPlayerProgressFromStorage(): SavedPlayerProgressData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = migrateSaveData(JSON.parse(raw));
    if (parsed && isValidCampaignSaveRecord(parsed)) {
      // Migración defensiva para partidas antiguas cuyos campos solo existían en claves auxiliares
      if (parsed.completedHouseTutorials === undefined) {
        try {
          const legacyTuts = localStorage.getItem('HEX_COMPLETED_HOUSE_TUTORIALS');
          if (legacyTuts) parsed.completedHouseTutorials = JSON.parse(legacyTuts);
        } catch (_) {}
      }
      if (parsed.defeatedTournamentContenders === undefined) {
        try {
          const legacyTourney = localStorage.getItem('dungeon_dice_defeated_tourney');
          if (legacyTourney) parsed.defeatedTournamentContenders = JSON.parse(legacyTourney);
        } catch (_) {}
      }
      if (parsed.deckPresets === undefined) {
        try {
          const legacyPresets = localStorage.getItem('dungeon_dice_presets');
          if (legacyPresets) parsed.deckPresets = JSON.parse(legacyPresets);
        } catch (_) {}
      }
      if (parsed.masterCustomization === undefined) {
        try {
          const legacyCustom = localStorage.getItem('dungeon_dice_master_customization');
          if (legacyCustom) parsed.masterCustomization = JSON.parse(legacyCustom);
        } catch (_) {}
      }
      if (parsed.tieredAchievements === undefined) {
        try {
          const legacyTiered = localStorage.getItem('dungeon_dice_tiered_achievements');
          if (legacyTiered) parsed.tieredAchievements = JSON.parse(legacyTiered);
        } catch (_) {}
      }

      // Si existen guardados individuales más recientes para alguna campaña, reconciliarlos
      const activeCampIdx = typeof parsed.activeCampaignIndex === 'number' ? parsed.activeCampaignIndex : 0;
      [0, 1, 2, 3].forEach((campIdx) => {
        const indSave = loadIndividualCampaignProgress(campIdx);
        if (indSave && parsed.campaignsProgress) {
          const currentMain = parsed.campaignsProgress[campIdx];
          const indTime = indSave.lastSavedTimestamp || 0;
          const mainTime = currentMain?.lastSavedTimestamp || parsed.timestamp || 0;
          if (indTime > mainTime) {
            const mergedCamp = {
              ...currentMain,
              ...indSave,
            };
            parsed.campaignsProgress[campIdx] = mergedCamp;
            if (campIdx === activeCampIdx) {
              if (mergedCamp.phase) parsed.campaignPhase = mergedCamp.phase;
              if (mergedCamp.fight !== undefined) parsed.alleyCurrentFight = mergedCamp.fight;
              if (Array.isArray(mergedCamp.defeated)) {
                parsed.defeatedAlleyOpponents = [...mergedCamp.defeated];
              }
              if (mergedCamp.round !== undefined) parsed.tournamentRound = mergedCamp.round;
            }
          }
        }
      });
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Carga y reconcilia de forma asíncrona la partida guardada combinando localStorage
 * y el respaldo completo de IndexedDB (gameProgress/main_save, slots de campaña,
 * inventory/* y customization/*). Si localStorage fue vaciado o está desactualizado,
 * recupera íntegramente el progreso desde IndexedDB y rehidrata localStorage.
 */
/**
 * Carga y reconcilia de forma separada las tres capas de persistencia:
 * 1) `campaignSave` (solo si existe un guardado real de Campaña en `main_save`),
 * 2) `sharedProfile` (el perfil compartido más reciente entre `player_profile_save` y `main_save`),
 * 3) `storySave` (`story_mode_save` o migración legacy).
 * Nunca fabrica un `campaignSave` ficticio ni escribe en `SAVE_STORAGE_KEY` cuando solo existe Modo Historia.
 */
export async function loadAllSavesFromStorageAsync(): Promise<LoadedPersistenceBundle> {
  const localCampaignSave = loadPlayerProgressFromStorage();
  const localSharedProfile = readLocalSharedPlayerProfile();

  let idbMainSave: SavedPlayerProgressData | null = null;
  let idbMainSource: DBReadResult<SavedPlayerProgressData>['source'] | null = null;
  let idbProfileFromInvalidMain: SavedSharedPlayerProfileData | null = null;
  let idbSharedProfile: SavedSharedPlayerProfileData | null = null;
  let idbSharedProfileSource: DBReadResult<SavedSharedPlayerProfileData>['source'] | null = null;
  let idbDeckMeta: DBReadResult<DieData[]> | null = null;
  let idbOrbsMeta: DBReadResult<Orb[]> | null = null;
  let idbForgeInventoryMeta: DBReadResult<Record<string, number>> | null = null;
  let idbMasterPieceMeta: DBReadResult<MasterCustomizationData> | null = null;
  let idbTieredAchievementsMeta: DBReadResult<AchievementProgression[]> | null = null;
  let idbCampaignSlots: Array<CampaignProgressData | null> = [null, null, null, null];

  try {
    const [
      mainSaveMeta,
      sharedProfileMeta,
      deckMeta,
      orbsMeta,
      forgeInvMeta,
      masterPieceMeta,
      tieredAchMeta,
      c0,
      c1,
      c2,
      c3,
    ] = await Promise.all([
      dexieStorage.getWithMeta<SavedPlayerProgressData>('gameProgress', 'main_save'),
      dexieStorage.getWithMeta<SavedSharedPlayerProfileData>('gameProgress', 'player_profile_save'),
      dexieStorage.getWithMeta<DieData[]>('inventory', 'player_deck'),
      dexieStorage.getWithMeta<Orb[]>('inventory', 'player_orbs'),
      dexieStorage.getWithMeta<Record<string, number>>('inventory', 'forge_inventory'),
      dexieStorage.getWithMeta<MasterCustomizationData>('customization', 'master_piece'),
      dexieStorage.getWithMeta<AchievementProgression[]>('customization', 'tiered_achievements'),
      loadIndividualCampaignProgressAsync(0),
      loadIndividualCampaignProgressAsync(1),
      loadIndividualCampaignProgressAsync(2),
      loadIndividualCampaignProgressAsync(3),
    ]);

    const migratedMain = migrateSaveData(mainSaveMeta?.data);
    if (migratedMain && isValidCampaignSaveRecord(migratedMain)) {
      idbMainSave = migratedMain;
      idbMainSource = mainSaveMeta?.source ?? null;
    } else if (migratedMain && isValidSharedProfileRecord(migratedMain)) {
      idbProfileFromInvalidMain = migratedMain;
    }

    if (sharedProfileMeta) {
      idbSharedProfile = parseSharedProfileRecord(sharedProfileMeta.data);
      idbSharedProfileSource = sharedProfileMeta.source;
    }
    idbDeckMeta = deckMeta && Array.isArray(deckMeta.data) ? deckMeta : null;
    idbOrbsMeta = orbsMeta && Array.isArray(orbsMeta.data) ? orbsMeta : null;
    idbForgeInventoryMeta =
      forgeInvMeta && forgeInvMeta.data && typeof forgeInvMeta.data === 'object'
        ? forgeInvMeta
        : null;
    idbMasterPieceMeta =
      masterPieceMeta && masterPieceMeta.data && typeof masterPieceMeta.data === 'object'
        ? masterPieceMeta
        : null;
    idbTieredAchievementsMeta =
      tieredAchMeta && Array.isArray(tieredAchMeta.data) ? tieredAchMeta : null;
    idbCampaignSlots = [c0, c1, c2, c3];
  } catch (_) {}

  const dedicatedSharedProfile = pickNewestSharedProfile(
    idbSharedProfile,
    localSharedProfile,
    idbProfileFromInvalidMain
  );

  // 1. Reconciliar guardado real de Campaña (solo si existe `localCampaignSave` o `idbMainSave`)
  let campaignSave: SavedPlayerProgressData | null = null;
  const localMainTime = localCampaignSave?.timestamp || 0;
  const idbMainTime = idbMainSave?.timestamp || 0;
  const shouldPreferIdbMain = Boolean(
    idbMainSave && (!localCampaignSave || idbMainTime > localMainTime)
  );

  if (localCampaignSave || idbMainSave) {
    campaignSave = shouldPreferIdbMain ? { ...idbMainSave } : { ...localCampaignSave };

    const existingProgress =
      campaignSave.campaignsProgress && typeof campaignSave.campaignsProgress === 'object'
        ? campaignSave.campaignsProgress
        : {};
    const mergedCampaignsProgress: Record<number, CampaignProgressData> = {
      ...existingProgress,
    };
    const activeCampIdx =
      typeof campaignSave.activeCampaignIndex === 'number' ? campaignSave.activeCampaignIndex : 0;

    [0, 1, 2, 3].forEach((campIdx) => {
      const currentMain = mergedCampaignsProgress[campIdx];
      const localSlot = readLocalIndividualCampaignSlot(campIdx);
      const idbSlot = idbCampaignSlots[campIdx];

      const localSlotTime = localSlot?.lastSavedTimestamp || 0;
      const idbSlotTime = idbSlot?.lastSavedTimestamp || 0;
      const mainCampTime = currentMain?.lastSavedTimestamp || campaignSave?.timestamp || 0;

      const newestSlot = pickNewestCampaignSlot(
        idbSlot,
        localSlot,
        campaignSlotMemoryCache.get(campIdx)
      );
      const newestSlotTime = Math.max(
        localSlotTime,
        idbSlotTime,
        newestSlot?.lastSavedTimestamp || 0
      );

      if (newestSlot) {
        campaignSlotMemoryCache.set(campIdx, newestSlot);
        if (!localSlot || newestSlotTime > localSlotTime) {
          writeLocalCampaignSlot(campIdx, newestSlot);
        }
        if (!currentMain || newestSlotTime > mainCampTime) {
          const mergedCamp = {
            ...currentMain,
            ...newestSlot,
          };
          mergedCampaignsProgress[campIdx] = mergedCamp;
          if (campIdx === activeCampIdx && campaignSave) {
            if (mergedCamp.phase) campaignSave.campaignPhase = mergedCamp.phase;
            if (mergedCamp.fight !== undefined) campaignSave.alleyCurrentFight = mergedCamp.fight;
            if (Array.isArray(mergedCamp.defeated)) {
              campaignSave.defeatedAlleyOpponents = [...mergedCamp.defeated];
            }
            if (mergedCamp.round !== undefined) campaignSave.tournamentRound = mergedCamp.round;
          }
        }
      } else if (currentMain) {
        campaignSlotMemoryCache.set(campIdx, currentMain);
        if (!localSlot) {
          writeLocalCampaignSlot(campIdx, currentMain);
        }
      }
    });

    if (Object.keys(mergedCampaignsProgress).length > 0) {
      campaignSave.campaignsProgress = mergedCampaignsProgress;
    }
  }

  // 2. Reconciliar Perfil Compartido del jugador (el más reciente entre `player_profile_save` y `main_save`)
  const rawNewestProfile = pickNewestSharedProfile(dedicatedSharedProfile, campaignSave);
  const sharedProfile: SavedSharedPlayerProfileData | null = rawNewestProfile
    ? { ...rawNewestProfile }
    : null;

  if (sharedProfile) {
    const resolvedProfileTime = sharedProfile.timestamp || 0;
    // Solo aplicar espejos secundarios (`inventory/*`, `customization/*`) si faltan en el perfil principal
    // o si provienen de IndexedDB con una marca de tiempo estrictamente más nueva que `sharedProfile`.
    if (
      (!Array.isArray(sharedProfile.playerDeck) || sharedProfile.playerDeck.length === 0) &&
      idbDeckMeta &&
      idbDeckMeta.data.length > 0
    ) {
      sharedProfile.playerDeck = idbDeckMeta.data;
    }
    if (!Array.isArray(sharedProfile.orbBank) && idbOrbsMeta) {
      sharedProfile.orbBank = idbOrbsMeta.data;
    }
    if (
      (!sharedProfile.forgeInventory || Object.keys(sharedProfile.forgeInventory).length === 0) &&
      idbForgeInventoryMeta
    ) {
      sharedProfile.forgeInventory = idbForgeInventoryMeta.data;
    }
    if (
      idbMasterPieceMeta &&
      (!sharedProfile.masterCustomization ||
        (idbMasterPieceMeta.source === 'idb' && idbMasterPieceMeta.updatedAt > resolvedProfileTime))
    ) {
      sharedProfile.masterCustomization = idbMasterPieceMeta.data;
    }
    if (
      idbTieredAchievementsMeta &&
      idbTieredAchievementsMeta.data.length > 0 &&
      (!sharedProfile.tieredAchievements ||
        (idbTieredAchievementsMeta.source === 'idb' &&
          idbTieredAchievementsMeta.updatedAt > resolvedProfileTime))
    ) {
      sharedProfile.tieredAchievements = idbTieredAchievementsMeta.data;
    }

    const localProfileTime = localSharedProfile?.timestamp || 0;
    const idbProfileTime =
      idbSharedProfileSource === 'idb' && idbSharedProfile
        ? idbSharedProfile.timestamp || 0
        : -1;

    if (
      (!localSharedProfile || resolvedProfileTime > localProfileTime) &&
      typeof localStorage !== 'undefined'
    ) {
      try {
        localStorage.setItem(PLAYER_PROFILE_STORAGE_KEY, JSON.stringify(sharedProfile));
        dexieStorage.clearLocalStorageFallback('gameProgress', 'player_profile_save');
      } catch (_) {}
    }

    // Reconciliación bidireccional: si `localStorage` tiene un perfil más reciente que IndexedDB
    // (por ejemplo tras haber jugado con IDB desactivado y reactivarlo después), actualizar IDB.
    if (dexieStorage.isIndexedDbAvailable() && resolvedProfileTime > idbProfileTime) {
      const syncOpts = {
        skipLocalStorageFallback: true,
        updatedAt: resolvedProfileTime || Date.now(),
      };
      void dexieStorage
        .set('gameProgress', 'player_profile_save', sharedProfile, syncOpts)
        .catch(() => {});
      if (Array.isArray(sharedProfile.playerDeck) && sharedProfile.playerDeck.length > 0) {
        void dexieStorage
          .set('inventory', 'player_deck', sharedProfile.playerDeck, syncOpts)
          .catch(() => {});
      }
      if (Array.isArray(sharedProfile.orbBank)) {
        void dexieStorage
          .set('inventory', 'player_orbs', sharedProfile.orbBank, syncOpts)
          .catch(() => {});
      }
      if (sharedProfile.forgeInventory) {
        void dexieStorage
          .set('inventory', 'forge_inventory', sharedProfile.forgeInventory, syncOpts)
          .catch(() => {});
      }
      if (sharedProfile.masterCustomization) {
        void dexieStorage
          .set('customization', 'master_piece', sharedProfile.masterCustomization, syncOpts)
          .catch(() => {});
      }
      if (Array.isArray(sharedProfile.tieredAchievements)) {
        void dexieStorage
          .set('customization', 'tiered_achievements', sharedProfile.tieredAchievements, syncOpts)
          .catch(() => {});
      }
    }
  }

  // Si existe guardado real de Campaña, proyectar encima el perfil compartido más reciente (p. ej. guardado en Historia)
  // sin alterar nunca el progreso de campañas, y mantener sincronizados `localStorage` e IndexedDB.
  if (campaignSave) {
    if (sharedProfile && (sharedProfile.timestamp || 0) >= (campaignSave.timestamp || 0)) {
      campaignSave = overlaySharedProfileOntoSave(campaignSave, sharedProfile);
    }
    const resolvedCampTime = campaignSave.timestamp || 0;
    const idbMainCommittedTime =
      idbMainSource === 'idb' && idbMainSave ? idbMainSave.timestamp || 0 : -1;

    if (
      (!localCampaignSave || resolvedCampTime > localMainTime) &&
      typeof localStorage !== 'undefined'
    ) {
      try {
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(campaignSave));
        dexieStorage.clearLocalStorageFallback('gameProgress', 'main_save');
      } catch (_) {}
    }

    if (dexieStorage.isIndexedDbAvailable() && resolvedCampTime > idbMainCommittedTime) {
      void dexieStorage
        .set('gameProgress', 'main_save', campaignSave, {
          skipLocalStorageFallback: true,
          updatedAt: resolvedCampTime || Date.now(),
        })
        .catch(() => {});
    }
  }

  // 3. Cargar guardado individual de Modo Historia
  const storySave = await loadStoryModeSaveFromStorageAsync({
    fallbackPlayerName: sharedProfile?.playerName || campaignSave?.playerName,
    legacyEmbeddedStory: campaignSave?.storyProgress,
  });

  const hasCampaignSave = Boolean(campaignSave);
  const hasStorySave = Boolean(storySave);
  const hasSharedProfile = Boolean(sharedProfile);
  const { hasHydratableSave, mode } = computeSavedGameMode(
    hasCampaignSave,
    hasStorySave,
    hasSharedProfile
  );

  return {
    campaignSave,
    sharedProfile,
    storySave,
    hasCampaignSave,
    hasStorySave,
    hasHydratableSave,
    mode,
  };
}

/**
 * Carga y reconcilia el guardado real de Campaña (compatibilidad).
 * Devuelve `null` si nunca se guardó Campaña (nunca fabrica un guardado de campaña desde el perfil de Historia).
 */
export async function loadPlayerProgressFromStorageAsync(): Promise<SavedPlayerProgressData | null> {
  const bundle = await loadAllSavesFromStorageAsync();
  return bundle.campaignSave;
}
