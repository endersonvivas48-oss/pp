import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { gameAudio } from './utils';
import { useStableCallback } from './useStableCallback';
import { getConfig } from './constants';
import {
  DieData,
  Orb,
  UnitData,
  ColiseumDifficulty,
  AchievementProgression,
} from './types';
import { AlleyOpponent, TournamentContender } from './campaignData';
import { HouseTutorialLesson } from './houseTutorialsData';
import { RARIDADES } from './gameCatalogData';
import { DailyContract } from './TavernInterior';
import {
  getOrRotateDailyContracts,
  getTodayDateKey,
  isValidDailyContractsList,
  sanitizeDailyContractsForCampaigns,
} from './dailyContractSystem';
import { MasterCustomizationData } from './MasterPieceModal';
import { Achievement } from './TrophyModal';
import {
  INITIAL_TIERED_ACHIEVEMENTS,
  mergeTieredAchievementsWithDefaults,
} from './AchievementsModal';
import {
  evaluateClassicAchievements,
  evaluateTieredAchievements,
  syncMutualAchievementClaims,
} from './achievementEvaluator';
import { evaluateSovereignUnlocks } from './sovereignPassives';
import {
  savePlayerProgressToStorage,
  saveStoryModeSaveToStorage,
  loadAllSavesFromStorageAsync,
  getLocalSavedGameSummary,
  hasPersistedSharedProfileAsync,
  CampaignProgressData,
  SavedGameModeKind,
  SavedSharedPlayerProfileData,
  SharedPlayerProfileState,
  TournamentRollbackSnapshot,
} from './playerPersistenceStore';
import {
  createDieInstance,
  ensureUniqueOrbInSet,
  normalizePlayerInventoryIds,
  normalizeTournamentSnapshotIds,
} from './itemIdUtils';
import {
  StoryProgressState,
  applyStoryGuidanceSeenToProgress,
  applyStoryVictoryToProgress,
  createInitialStoryProgressState,
} from './storyModeProgress';
import { StoryEncounterCombatContext, StoryId } from './storyModeTypes';

export type SaveModalScope = 'CAMPAIGN' | 'STORY' | 'CHOOSE';
export type CampaignExecutionStatus = 'INACTIVA' | 'EN_PROGRESO' | 'PAUSADA' | 'FINALIZADA';

export interface CampaignRngState {
  seed: number;
  rollCount: number;
  luckModifier: number;
}

export function createInitialForgeInventory(): Record<string, number> {
  return {
    obsidiana_sombras: 0,
    polvo_astral: 0,
    lingote_runico: 0,
    chispa_vacio: 0,
    cristal_eterio: 0,
    lagrima_fenix: 0,
    piedra_filosofal_astral: 0,
    nucleo_adamantio_puro: 0,
    esencia_del_titan_belico: 0,
    orbe_de_ranura_ancestral: 0,
  };
}

export function createDefaultDeckPresets(): { name: string; dieIds: string[] }[] {
  return [
    { name: 'Mazo Principal (Equilibrado)', dieIds: [] },
    { name: 'Mazo Furia (Agresivo)', dieIds: [] },
    { name: 'Mazo Bastión (Defensivo)', dieIds: [] },
  ];
}

export function createInitialCampaignRng(): Record<number, CampaignRngState> {
  return {
    0: { seed: 849201, rollCount: 0, luckModifier: 1.0 },
    1: { seed: 624103, rollCount: 0, luckModifier: 1.0 },
    2: { seed: 395817, rollCount: 0, luckModifier: 1.0 },
    3: { seed: 918274, rollCount: 0, luckModifier: 1.0 },
  };
}

export function createInitialCampaignsProgress(
  allUnlocked = false
): Record<number, CampaignProgressData> {
  return {
    0: {
      status: 'EN_PROGRESO',
      phase: 'ALLEY',
      fight: 1,
      defeated: [],
      round: 1,
      completed: false,
      completionsCount: 0,
      claimedReward: false,
      campaignLosses: 0,
      rngState: { seed: 849201, rollCount: 0, luckModifier: 1.0 },
    },
    1: {
      status: allUnlocked ? 'EN_PROGRESO' : 'INACTIVA',
      phase: 'ALLEY',
      fight: 1,
      defeated: [],
      round: 1,
      completed: false,
      completionsCount: 0,
      claimedReward: false,
      campaignLosses: 0,
      rngState: { seed: 624103, rollCount: 0, luckModifier: 1.0 },
    },
    2: {
      status: allUnlocked ? 'EN_PROGRESO' : 'INACTIVA',
      phase: 'ALLEY',
      fight: 1,
      defeated: [],
      round: 1,
      completed: false,
      completionsCount: 0,
      claimedReward: false,
      campaignLosses: 0,
      rngState: { seed: 395817, rollCount: 0, luckModifier: 1.0 },
    },
    3: {
      status: allUnlocked ? 'EN_PROGRESO' : 'INACTIVA',
      phase: 'ALLEY',
      fight: 1,
      defeated: [],
      round: 1,
      completed: false,
      completionsCount: 0,
      claimedReward: false,
      campaignLosses: 0,
      rngState: { seed: 918274, rollCount: 0, luckModifier: 1.0 },
    },
  };
}

export function stepCampaignRng(
  current: CampaignRngState | undefined,
  fallbackSeed: number
): { value: number; nextState: CampaignRngState } {
  const base = current || {
    seed: fallbackSeed,
    rollCount: 0,
    luckModifier: 1.0,
  };
  let s = base.seed;

  s = (s ^ (s >>> 13)) >>> 0;
  s = (Math.imul(s, 1597334677) + 1013904223) >>> 0;
  s = (s ^ (s >>> 16)) >>> 0;
  if (s === 0) s = fallbackSeed;

  return {
    value: (s >>> 0) / 4294967296,
    nextState: {
      seed: s,
      rollCount: base.rollCount + 1,
      luckModifier: base.luckModifier || 1.0,
    },
  };
}

export function generateNewCampaignDeck(randomFn: () => number = Math.random): {
  deck: DieData[];
  hasEpic: boolean;
  hasLegendary: boolean;
} {
  const deck: DieData[] = [];
  const hasLegendary = randomFn() < 0.1;
  const hasEpic = randomFn() < 0.5;

  const legendaryIdx = hasLegendary ? Math.floor(randomFn() * 24) + 1 : -1;
  let epicIdx = -1;
  if (hasEpic) {
    do {
      epicIdx = Math.floor(randomFn() * 24) + 1;
    } while (epicIdx === legendaryIdx);
  }

  for (let i = 1; i <= 24; i++) {
    const isLegendary = i === legendaryIdx;
    const isEpic = i === epicIdx;

    let rarity = RARIDADES.NORMAL;
    let name = `Dado ${i}`;

    if (isLegendary) {
      rarity = RARIDADES.LEGENDARIO;
      name = `Dado Legendario ${i}`;
    } else if (isEpic) {
      rarity = RARIDADES.EPICO;
      name = `Dado Épico ${i}`;
    }

    deck.push(
      createDieInstance(
        {
          name,
          rarity,
          level: 1,
          attachedOrbs: [],
          enMazo: true,
        },
        'd_init'
      )
    );
  }

  return { deck, hasEpic, hasLegendary };
}

export interface UseCampaignPersistenceParams {
  isAppMountedRef: React.MutableRefObject<boolean>;
  currentScreenRef: React.MutableRefObject<string>;
  isTutorialBattleActiveRef: React.MutableRefObject<boolean>;
  tutorialSavedEquippedSpellsRef: React.MutableRefObject<string[] | null>;
  achievements: Achievement[];
  achievementsRef: React.MutableRefObject<Achievement[]>;
  setAchievements: React.Dispatch<React.SetStateAction<Achievement[]>>;
  setAchievementsInternal: React.Dispatch<React.SetStateAction<Achievement[]>>;
  tieredAchievements: AchievementProgression[];
  setTieredAchievements: React.Dispatch<React.SetStateAction<AchievementProgression[]>>;
  setTieredAchievementsInternal: React.Dispatch<React.SetStateAction<AchievementProgression[]>>;
  tieredAchievementsRef: React.MutableRefObject<AchievementProgression[]>;
  clearPendingAchievementToasts?: () => void;
  claimingTierKeysRef: React.MutableRefObject<Set<string>>;
  claimingTrophyIdsRef: React.MutableRefObject<Set<string>>;
  unitsRef: React.MutableRefObject<UnitData[]>;
  setFichas: React.Dispatch<
    React.SetStateAction<{ J1: Record<number, number>; J2: Record<number, number> }>
  >;
  manaRef: React.MutableRefObject<{ J1: number; J2: number }>;
  setIsSurvivalMode: React.Dispatch<React.SetStateAction<boolean>>;
  lastPlayedSurvivalDifficultyRef: React.MutableRefObject<ColiseumDifficulty>;
  setIsGladiatorDuelMode: React.Dispatch<React.SetStateAction<boolean>>;
  setGladiatorDuelRival: React.Dispatch<React.SetStateAction<TournamentContender | null>>;
  setPendingTournamentContender: React.Dispatch<React.SetStateAction<TournamentContender | null>>;
  triggerBattleMessage: (text: string, color?: string) => void;
  triggerHapticFeedback: (pattern?: number | number[]) => void;
  onNavigateScreen: (screen: 'CAMPAIGN_HUB' | 'STORY_MODE' | 'TITLE') => void;
  getLiveCombatSnapshot: () => {
    units: UnitData[];
    fichas: { J1: Record<number, number>; J2: Record<number, number> };
    isSurvivalMode: boolean;
    isGladiatorDuelMode: boolean;
    survivalWave: number;
    survivalDifficulty: ColiseumDifficulty;
    activeTournamentContender: TournamentContender | null;
    activeAlleyOpponent: AlleyOpponent | null;
    activeHouseTutorial: HouseTutorialLesson | null;
    justCrownedChampion: boolean;
  };
}

export function useCampaignPersistence({
  isAppMountedRef,
  currentScreenRef,
  isTutorialBattleActiveRef,
  tutorialSavedEquippedSpellsRef,
  achievements,
  achievementsRef,
  setAchievements,
  setAchievementsInternal,
  tieredAchievements,
  setTieredAchievements,
  setTieredAchievementsInternal,
  tieredAchievementsRef,
  clearPendingAchievementToasts,
  claimingTierKeysRef,
  claimingTrophyIdsRef,
  unitsRef,
  setFichas,
  manaRef,
  setIsSurvivalMode,
  lastPlayedSurvivalDifficultyRef,
  setIsGladiatorDuelMode,
  setGladiatorDuelRival,
  setPendingTournamentContender,
  triggerBattleMessage,
  triggerHapticFeedback,
  onNavigateScreen,
  getLiveCombatSnapshot,
}: UseCampaignPersistenceParams) {
  const [forgeInventory, setForgeInventory] = useState<Record<string, number>>(
    createInitialForgeInventory
  );
  const forgeInventoryRef = useRef<Record<string, number>>(forgeInventory);
  forgeInventoryRef.current = forgeInventory;

  const [activeDeckPresetIndex, setActiveDeckPresetIndex] = useState<number | null>(null);
  const [deckPresets, setDeckPresets] = useState<{ name: string; dieIds: string[] }[]>(
    createDefaultDeckPresets
  );

  const campaignRngRef = useRef<Record<number, CampaignRngState>>(createInitialCampaignRng());

  const [playerDeck, setPlayerDeckInternal] = useState<DieData[]>(() => {
    const initialRand = () => {
      const { value, nextState } = stepCampaignRng(campaignRngRef.current[0], 849201);
      campaignRngRef.current[0] = nextState;
      return value;
    };
    return generateNewCampaignDeck(initialRand).deck;
  });
  const playerDeckRef = useRef<DieData[]>(playerDeck);
  const setPlayerDeck: React.Dispatch<React.SetStateAction<DieData[]>> = useCallback((action) => {
    const next = typeof action === 'function' ? action(playerDeckRef.current) : action;
    playerDeckRef.current = next;
    setPlayerDeckInternal(next);
  }, []);

  const [orbBank, setOrbBankInternal] = useState<Orb[]>([]);
  const orbBankRef = useRef<Orb[]>(orbBank);
  const setOrbBank: React.Dispatch<React.SetStateAction<Orb[]>> = useCallback((action) => {
    const next = typeof action === 'function' ? action(orbBankRef.current) : action;
    orbBankRef.current = next;
    setOrbBankInternal(next);
  }, []);

  const [unlockedSpells, setUnlockedSpells] = useState<string[]>(['rayo', 'escudo']);
  const unlockedSpellsRef = useRef<string[]>(unlockedSpells);
  unlockedSpellsRef.current = unlockedSpells;
  const [maxSpellSlots, setMaxSpellSlots] = useState<number>(1);
  const maxSpellSlotsRef = useRef<number>(maxSpellSlots);
  maxSpellSlotsRef.current = maxSpellSlots;
  const [equippedSpells, setEquippedSpells] = useState<string[]>([]);

  const [forgeMasteryLevel, setForgeMasteryLevel] = useState<number>(1);
  const forgeMasteryLevelRef = useRef<number>(forgeMasteryLevel);
  forgeMasteryLevelRef.current = forgeMasteryLevel;
  const [forgeMasteryExp, setForgeMasteryExp] = useState<number>(0);
  const [forgeTotalAttempts, setForgeTotalAttempts] = useState<number>(0);
  const [forgeTotalSuccesses, setForgeTotalSuccesses] = useState<number>(0);

  const [playerName, setPlayerName] = useState<string>('Viajero');
  const [playerGold, setPlayerGold] = useState<number>(() => getConfig('startingGold'));
  const [playerExp, setPlayerExp] = useState<number>(0);
  const [playerLevel, setPlayerLevel] = useState<number>(1);
  const playerLevelRef = useRef<number>(playerLevel);
  playerLevelRef.current = playerLevel;
  const [maxPlayerHp, setMaxPlayerHp] = useState<number>(() => getConfig('masterMaxHp'));
  const [masterAtkBonus, setMasterAtkBonus] = useState<number>(0);
  const [masterStartingManaBonus, setMasterStartingManaBonus] = useState<number>(0);
  const [masterShieldChargeLevel, setMasterShieldChargeLevel] = useState<number>(0);

  const [masterCustomization, setMasterCustomization] = useState<MasterCustomizationData>(() => ({
    title: '',
    avatarColor: '',
    attachedOrbs: [],
    unlockedTitles: [],
    unlockedHalos: [],
  }));
  const masterCustomizationRef = useRef<MasterCustomizationData>(masterCustomization);
  masterCustomizationRef.current = masterCustomization;

  const [activeCampaignIndex, setActiveCampaignIndexInternal] = useState<number>(0);
  const activeCampaignIndexRef = useRef<number>(activeCampaignIndex);
  const setActiveCampaignIndex: React.Dispatch<React.SetStateAction<number>> = useCallback(
    (action) => {
      const next =
        typeof action === 'function' ? action(activeCampaignIndexRef.current) : action;
      activeCampaignIndexRef.current = next;
      setActiveCampaignIndexInternal(next);
    },
    []
  );

  const [selectedCampaignIndex, setSelectedCampaignIndex] = useState(0);

  const [unlockedCampaigns, setUnlockedCampaignsInternal] = useState<number[]>([0]);
  const unlockedCampaignsRef = useRef<number[]>(unlockedCampaigns);
  const setUnlockedCampaigns: React.Dispatch<React.SetStateAction<number[]>> = useCallback(
    (action) => {
      const next = typeof action === 'function' ? action(unlockedCampaignsRef.current) : action;
      unlockedCampaignsRef.current = next;
      setUnlockedCampaignsInternal(next);
    },
    []
  );

  const [campaignsProgress, setCampaignsProgressInternal] = useState<
    Record<number, CampaignProgressData>
  >(() => createInitialCampaignsProgress(false));
  const campaignsProgressRef = useRef<Record<number, CampaignProgressData>>(campaignsProgress);
  const setCampaignsProgress: React.Dispatch<
    React.SetStateAction<Record<number, CampaignProgressData>>
  > = useCallback((action) => {
    const next =
      typeof action === 'function' ? action(campaignsProgressRef.current) : action;
    campaignsProgressRef.current = next;
    setCampaignsProgressInternal(next);
  }, []);

  const [campaignPhase, setCampaignPhaseInternal] = useState<'ALLEY' | 'TOURNAMENT'>('ALLEY');
  const campaignPhaseRef = useRef<'ALLEY' | 'TOURNAMENT'>(campaignPhase);
  const setCampaignPhase: React.Dispatch<React.SetStateAction<'ALLEY' | 'TOURNAMENT'>> =
    useCallback((action) => {
      const next = typeof action === 'function' ? action(campaignPhaseRef.current) : action;
      campaignPhaseRef.current = next;
      setCampaignPhaseInternal(next);
    }, []);

  const [alleyCurrentFight, setAlleyCurrentFightInternal] = useState<number>(1);
  const alleyCurrentFightRef = useRef<number>(alleyCurrentFight);
  const setAlleyCurrentFight: React.Dispatch<React.SetStateAction<number>> = useCallback(
    (action) => {
      const next = typeof action === 'function' ? action(alleyCurrentFightRef.current) : action;
      alleyCurrentFightRef.current = next;
      setAlleyCurrentFightInternal(next);
    },
    []
  );

  const [tournamentRound, setTournamentRoundInternal] = useState<1 | 2 | 3>(1);
  const tournamentRoundRef = useRef<1 | 2 | 3>(tournamentRound);
  const setTournamentRound: React.Dispatch<React.SetStateAction<1 | 2 | 3>> = useCallback(
    (action) => {
      const next = typeof action === 'function' ? action(tournamentRoundRef.current) : action;
      tournamentRoundRef.current = next;
      setTournamentRoundInternal(next);
    },
    []
  );

  const [defeatedAlleyOpponents, setDefeatedAlleyOpponentsInternal] = useState<string[]>([]);
  const defeatedAlleyOpponentsRef = useRef<string[]>(defeatedAlleyOpponents);
  const setDefeatedAlleyOpponents: React.Dispatch<React.SetStateAction<string[]>> = useCallback(
    (action) => {
      const next =
        typeof action === 'function' ? action(defeatedAlleyOpponentsRef.current) : action;
      defeatedAlleyOpponentsRef.current = next;
      setDefeatedAlleyOpponentsInternal(next);
    },
    []
  );
  const [defeatedTournamentContenders, setDefeatedTournamentContenders] = useState<string[]>([]);
  const [campaign1LossCount, setCampaign1LossCount] = useState<number>(0);
  const [tournamentSavedSnapshot, setTournamentSavedSnapshotInternal] =
    useState<TournamentRollbackSnapshot | null>(null);
  const tournamentSavedSnapshotRef = useRef<TournamentRollbackSnapshot | null>(
    tournamentSavedSnapshot
  );
  tournamentSavedSnapshotRef.current = tournamentSavedSnapshot;
  const setTournamentSavedSnapshot: React.Dispatch<
    React.SetStateAction<TournamentRollbackSnapshot | null>
  > = useCallback((action) => {
    const next =
      typeof action === 'function'
        ? (
            action as (
              prev: TournamentRollbackSnapshot | null
            ) => TournamentRollbackSnapshot | null
          )(tournamentSavedSnapshotRef.current)
        : action;
    tournamentSavedSnapshotRef.current = next;
    setTournamentSavedSnapshotInternal(next);
  }, []);

  const [statsWon, setStatsWon] = useState<number>(0);
  const statsWonRef = useRef<number>(statsWon);
  statsWonRef.current = statsWon;
  const [statsCampaignLosses, setStatsCampaignLosses] = useState<number>(0);
  const [statsColiseumLosses, setStatsColiseumLosses] = useState<number>(0);
  const [statsMinionsSummoned, setStatsMinionsSummoned] = useState<number>(0);
  const [statsTitansAwakened, setStatsTitansAwakened] = useState<number>(0);

  const [survivalHighScore, setSurvivalHighScore] = useState<number>(0);
  const survivalHighScoreRef = useRef<number>(survivalHighScore);
  survivalHighScoreRef.current = survivalHighScore;
  const [survivalHighScoresByDifficulty, setSurvivalHighScoresByDifficulty] = useState<
    Record<ColiseumDifficulty, number>
  >({ NORMAL: 0, HEROICO: 0, PESADILLA: 0 });
  const survivalHighScoresByDifficultyRef = useRef<Record<ColiseumDifficulty, number>>(
    survivalHighScoresByDifficulty
  );
  survivalHighScoresByDifficultyRef.current = survivalHighScoresByDifficulty;

  const [completedHouseTutorials, setCompletedHouseTutorials] = useState<string[]>([]);
  const completedHouseTutorialsRef = useRef<string[]>(completedHouseTutorials);
  completedHouseTutorialsRef.current = completedHouseTutorials;

  const [storyProgress, setStoryProgressInternal] = useState<StoryProgressState>(
    createInitialStoryProgressState
  );
  const storyProgressRef = useRef<StoryProgressState>(storyProgress);
  storyProgressRef.current = storyProgress;

  const setStoryProgress: React.Dispatch<React.SetStateAction<StoryProgressState>> = useCallback(
    (action) => {
      const next =
        typeof action === 'function'
          ? (action as (prev: StoryProgressState) => StoryProgressState)(storyProgressRef.current)
          : action;
      storyProgressRef.current = next;
      setStoryProgressInternal(next);
    },
    []
  );

  const recordStoryVictory = useCallback(
    (storyCtx: StoryEncounterCombatContext) => {
      setStoryProgress((prev) =>
        applyStoryVictoryToProgress(prev, storyCtx.storyId, storyCtx.encounter.id)
      );
    },
    [setStoryProgress]
  );

  const markStoryGuidanceSeen = useCallback(
    (storyId: StoryId, milestoneKey: string, markIntroSeen = false) => {
      setStoryProgress((prev) =>
        applyStoryGuidanceSeenToProgress(prev, storyId, milestoneKey, markIntroSeen)
      );
    },
    [setStoryProgress]
  );

  const resetStoryProgress = useCallback(() => {
    setStoryProgress(createInitialStoryProgressState());
  }, [setStoryProgress]);

  const [dailyContracts, setDailyContractsInternal] = useState<DailyContract[]>(() =>
    getOrRotateDailyContracts([0], 1, { persist: false, ignoreStorage: true })
  );
  const dailyContractsRef = useRef<DailyContract[]>(dailyContracts);
  dailyContractsRef.current = dailyContracts;
  const dailyContractsDateRef = useRef<string>(getTodayDateKey());

  const setDailyContracts: React.Dispatch<React.SetStateAction<DailyContract[]>> = useCallback(
    (action) => {
      if (isTutorialBattleActiveRef.current) {
        return;
      }
      setDailyContractsInternal(action);
    },
    [isTutorialBattleActiveRef]
  );

  const syncDailyContractsForToday = useCallback(() => {
    const todayKey = getTodayDateKey();
    if (dailyContractsDateRef.current !== todayKey) {
      dailyContractsDateRef.current = todayKey;
      setDailyContractsInternal(
        getOrRotateDailyContracts(unlockedCampaignsRef.current, playerLevelRef.current, {
          persist: false,
          ignoreStorage: true,
        })
      );
      return;
    }
    setDailyContractsInternal((prev) => {
      if (!prev || prev.length === 0) {
        return getOrRotateDailyContracts(unlockedCampaignsRef.current, playerLevelRef.current, {
          persist: false,
          ignoreStorage: true,
        });
      }
      const sanitized = sanitizeDailyContractsForCampaigns(prev, unlockedCampaignsRef.current);
      const changed = sanitized.some((c, idx) => c.id !== prev[idx]?.id);
      return changed ? sanitized : prev;
    });
  }, []);

  // Cola y modal de subida de nivel de héroe
  const [levelUpChoiceModal, setLevelUpChoiceModalState] = useState<{
    newLevel: number;
  } | null>(null);
  const levelUpChoiceModalRef = useRef<{ newLevel: number } | null>(null);
  const setLevelUpChoiceModal = useCallback((val: { newLevel: number } | null) => {
    levelUpChoiceModalRef.current = val;
    setLevelUpChoiceModalState(val);
  }, []);

  const [pendingLevelUpQueue, setPendingLevelUpQueueState] = useState<number[]>([]);
  const pendingLevelUpQueueRef = useRef<number[]>([]);
  const setPendingLevelUpQueue = useCallback((val: number[]) => {
    pendingLevelUpQueueRef.current = val;
    setPendingLevelUpQueueState(val);
  }, []);

  const applyHeroExpAndComputeLevelUps = useCallback(
    (currentExp: number, currentLevel: number, gainedExp: number) => {
      let nextExp = currentExp + gainedExp;
      let nextLevel = currentLevel;
      const gainedLevels: number[] = [];

      while (nextLevel < 20 && nextExp >= nextLevel * 180) {
        nextExp -= nextLevel * 180;
        nextLevel += 1;
        gainedLevels.push(nextLevel);
      }

      return {
        nextExp,
        nextLevel,
        hasLeveledUp: gainedLevels.length > 0,
        gainedLevels,
      };
    },
    []
  );

  const enqueueLevelUps = useCallback(
    (levels: number[]) => {
      if (!levels || levels.length === 0) return;
      if (!levelUpChoiceModalRef.current) {
        setLevelUpChoiceModal({ newLevel: levels[0] });
        if (levels.length > 1) {
          setPendingLevelUpQueue([...pendingLevelUpQueueRef.current, ...levels.slice(1)]);
        }
      } else {
        setPendingLevelUpQueue([...pendingLevelUpQueueRef.current, ...levels]);
      }
    },
    [setLevelUpChoiceModal, setPendingLevelUpQueue]
  );

  const advanceLevelUpModal = useCallback(
    (expectedLevel?: number) => {
      if (
        expectedLevel !== undefined &&
        levelUpChoiceModalRef.current?.newLevel !== expectedLevel
      ) {
        return;
      }
      const queue = pendingLevelUpQueueRef.current;
      if (queue.length > 0) {
        const [nextLevel, ...rest] = queue;
        setPendingLevelUpQueue(rest);
        setLevelUpChoiceModal({ newLevel: nextLevel });
        gameAudio.playLevelUpStinger();
      } else {
        setLevelUpChoiceModal(null);
      }
    },
    [setLevelUpChoiceModal, setPendingLevelUpQueue]
  );

  const [hasStartedAnyCampaign, setHasStartedAnyCampaign] = useState(false);
  const [hasSavedGame, setHasSavedGame] = useState(
    () => getLocalSavedGameSummary().hasHydratableSave
  );
  const [savedGameMode, setSavedGameMode] = useState<SavedGameModeKind>(
    () => getLocalSavedGameSummary().mode
  );
  const [hasEnteredCampaignSession, setHasEnteredCampaignSession] = useState(false);
  const hasIndexedDbSaveRef = useRef<boolean>(false);
  const loadProgressEpochRef = useRef<number>(0);
  const isSavingGameRef = useRef<boolean>(false);
  const [showSaveConfirmModal, setShowSaveConfirmModal] = useState(false);
  const [saveModalScope, setSaveModalScope] = useState<SaveModalScope>('CAMPAIGN');

  const checkHasActualSavedGame = useCallback((): boolean => {
    return getLocalSavedGameSummary().hasHydratableSave || hasIndexedDbSaveRef.current;
  }, []);

  // Sincronización automática de activeDeckPresetIndex cuando cambia el mazo activo o los preajustes
  useEffect(() => {
    if (activeDeckPresetIndex === null) return;
    const activePreset = deckPresets[activeDeckPresetIndex];
    if (!activePreset || !activePreset.dieIds || activePreset.dieIds.length === 0) {
      setActiveDeckPresetIndex(null);
      return;
    }
    const currentActiveIds = playerDeck.filter((d) => d.enMazo).map((d) => d.id);
    const presetSet = new Set(activePreset.dieIds);
    const stillMatches =
      currentActiveIds.length === presetSet.size &&
      currentActiveIds.every((id) => presetSet.has(id));
    if (!stillMatches) {
      setActiveDeckPresetIndex(null);
    }
  }, [playerDeck, deckPresets, activeDeckPresetIndex]);

  // Verificar partida guardada hidratable al montar (localStorage + IndexedDB fallback recovery)
  useEffect(() => {
    let isMounted = true;
    const mountEpoch = ++loadProgressEpochRef.current;
    const localSummary = getLocalSavedGameSummary();

    if (localSummary.hasHydratableSave) {
      setHasSavedGame(true);
      setSavedGameMode(localSummary.mode);
    } else {
      setHasSavedGame(false);
      setSavedGameMode('NONE');
      setHasStartedAnyCampaign(false);
    }

    loadAllSavesFromStorageAsync()
      .then((bundle) => {
        if (
          !isMounted ||
          !isAppMountedRef.current ||
          mountEpoch !== loadProgressEpochRef.current
        ) {
          return;
        }
        const screenNow = currentScreenRef.current;
        if (screenNow !== 'SPLASH' && screenNow !== 'TITLE') {
          return;
        }
        if (!bundle.hasHydratableSave) {
          hasIndexedDbSaveRef.current = false;
          setHasSavedGame(false);
          setSavedGameMode('NONE');
          return;
        }
        hasIndexedDbSaveRef.current = true;
        setHasSavedGame(true);
        setSavedGameMode(bundle.mode);

        const achSource = bundle.sharedProfile || bundle.campaignSave;
        if (!achSource) return;
        const asyncClaimedIds = Array.isArray(achSource.claimedAchievements)
          ? achSource.claimedAchievements
          : [];
        const asyncUnlockedIds = Array.isArray(achSource.unlockedAchievements)
          ? achSource.unlockedAchievements
          : [];
        const asyncProg =
          achSource.achievementProgress && typeof achSource.achievementProgress === 'object'
            ? achSource.achievementProgress
            : {};
        if (
          asyncClaimedIds.length > 0 ||
          asyncUnlockedIds.length > 0 ||
          Object.keys(asyncProg).length > 0
        ) {
          setAchievementsInternal((prev) =>
            prev.map((a) => {
              const isClaimed = asyncClaimedIds.includes(a.id);
              const isUnlocked = isClaimed || asyncUnlockedIds.includes(a.id);
              const savedProg = typeof asyncProg[a.id] === 'number' ? asyncProg[a.id] : 0;
              const restoredProgress =
                isUnlocked && typeof a.maxProgress === 'number' && a.maxProgress > 0
                  ? Math.max(savedProg, a.maxProgress)
                  : savedProg;
              return { ...a, isClaimed, isUnlocked, progress: restoredProgress };
            })
          );
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [currentScreenRef, isAppMountedRef, setAchievementsInternal]);

  const nextCampaignRandom = useCallback((campIdx?: number): number => {
    const resolvedIdx = campIdx !== undefined ? campIdx : activeCampaignIndexRef.current;
    const { value, nextState } = stepCampaignRng(
      campaignRngRef.current[resolvedIdx],
      849201 + resolvedIdx * 1000
    );
    campaignRngRef.current[resolvedIdx] = nextState;
    return value;
  }, []);

  const rollDieWithCampaignRng = useCallback(
    (campIdx?: number): number => {
      const r = nextCampaignRandom(campIdx);
      return Math.floor(r * 6) + 1;
    },
    [nextCampaignRandom]
  );

  const syncCampaignRngToProgress = useStableCallback((campIdx?: number) => {
    const targetIdx = campIdx !== undefined ? campIdx : activeCampaignIndexRef.current;
    const liveRng = campaignRngRef.current[targetIdx];
    if (!liveRng) return;
    setCampaignsProgress((prev) => {
      const current = prev[targetIdx];
      if (!current) return prev;
      if (
        current.rngState &&
        current.rngState.seed === liveRng.seed &&
        current.rngState.rollCount === liveRng.rollCount &&
        current.rngState.luckModifier === liveRng.luckModifier
      ) {
        return prev;
      }
      return {
        ...prev,
        [targetIdx]: {
          ...current,
          rngState: { ...liveRng },
        },
      };
    });
  });

  const saveCurrentDeckToPreset = useStableCallback((presetIdx: number) => {
    const liveDeck = playerDeckRef.current;
    const activeDieIds = liveDeck.filter((d) => d.enMazo).map((d) => d.id);
    if (activeDieIds.length !== 24) {
      gameAudio.playErrorBuzz();
      triggerBattleMessage(
        `⚠️ Tu mazo debe tener exactamente 24 dados equipados para guardarlo en un preajuste (actual: ${activeDieIds.length}/24).`,
        '#f59e0b'
      );
      return;
    }

    const presetName = deckPresets[presetIdx]?.name || `Preajuste #${presetIdx + 1}`;
    const nextDeckPresets = liveResourcesRef.current.deckPresets.map((preset, idx) =>
      idx === presetIdx ? { ...preset, dieIds: activeDieIds } : preset
    );
    liveResourcesRef.current.deckPresets = nextDeckPresets;
    liveResourcesRef.current.activeDeckPresetIndex = presetIdx;
    setDeckPresets(nextDeckPresets);
    setActiveDeckPresetIndex(presetIdx);
    gameAudio.playPowerupChime();
    triggerBattleMessage(
      `💾 ¡Preajuste #${presetIdx + 1} (${presetName}) actualizado en el Taller!`,
      '#38bdf8'
    );
  });

  const loadDeckFromPreset = useStableCallback((presetIdx: number) => {
    const preset = deckPresets[presetIdx];
    if (!preset || !preset.dieIds || preset.dieIds.length === 0) {
      gameAudio.playErrorBuzz();
      triggerBattleMessage(
        `⚠️ El Preajuste #${presetIdx + 1} está vacío. Configura tu mazo y pulsa "Guardar Preajuste".`,
        '#f59e0b'
      );
      return;
    }

    const liveDeck = playerDeckRef.current;
    const existingIds = new Set(preset.dieIds.filter((id) => liveDeck.some((d) => d.id === id)));
    let didAutoComplete = false;
    if (existingIds.size < 24) {
      const otherDice = liveDeck.filter((d) => !existingIds.has(d.id));
      for (const d of otherDice) {
        if (existingIds.size >= 24) break;
        existingIds.add(d.id);
        didAutoComplete = true;
      }
    }

    const presetSet = new Set(preset.dieIds);
    const matchesExactPreset =
      !didAutoComplete &&
      existingIds.size === presetSet.size &&
      preset.dieIds.every((id) => existingIds.has(id));

    const nextDeck = liveDeck.map((d) => ({
      ...d,
      enMazo: existingIds.has(d.id),
    }));
    const nextActivePresetIndex = matchesExactPreset ? presetIdx : null;
    playerDeckRef.current = nextDeck;
    liveResourcesRef.current.activeDeckPresetIndex = nextActivePresetIndex;
    setPlayerDeck(nextDeck);
    setActiveDeckPresetIndex(nextActivePresetIndex);
    gameAudio.playConfirmSelect();
    triggerBattleMessage(
      matchesExactPreset
        ? `⚔️ ¡Preajuste #${presetIdx + 1} (${preset.name}) cargado al combate!`
        : `⚔️ ¡Preajuste #${presetIdx + 1} (${preset.name}) cargado y completado con dados de reserva!`,
      '#fbbf24'
    );
  });

  const fuseDice = useStableCallback((diceIds: string[], targetRarity: 'RARO' | 'EPICO' | 'LEGENDARIO') => {
    const uniqueSelectedIds = Array.from(new Set(diceIds));
    if (uniqueSelectedIds.length !== 3) return;
    const liveDeck = playerDeckRef.current;
    const selectedDice = liveDeck.filter((d) => uniqueSelectedIds.includes(d.id));
    if (selectedDice.length !== 3) return;

    if (selectedDice.some((d) => d.enMazo)) {
      gameAudio.playErrorBuzz();
      triggerBattleMessage(
        '⚠️ Solo puedes fusionar dados que estén en la Reserva (fuera del mazo).',
        '#ef4444'
      );
      return;
    }

    const expectedSourceRarityName =
      targetRarity === 'RARO'
        ? RARIDADES.NORMAL.name
        : targetRarity === 'EPICO'
        ? RARIDADES.RARO.name
        : RARIDADES.EPICO.name;

    if (selectedDice.some((d) => (d.rarity?.name || 'Normal') !== expectedSourceRarityName)) {
      gameAudio.playErrorBuzz();
      triggerBattleMessage(
        `⚠️ Para forjar un Dado ${targetRarity}, los 3 dados deben ser de rareza ${expectedSourceRarityName}.`,
        '#ef4444'
      );
      return;
    }

    const affectedPresetNumbers = deckPresets
      .map((preset, idx) =>
        preset.dieIds && preset.dieIds.some((id) => uniqueSelectedIds.includes(id)) ? idx + 1 : null
      )
      .filter((num): num is number => num !== null);

    const orbsToRecover: Orb[] = [];
    selectedDice.forEach((d) => {
      if (d.attachedOrbs && d.attachedOrbs.length > 0) {
        orbsToRecover.push(...d.attachedOrbs);
      }
    });

    const rarityObj = RARIDADES[targetRarity] || RARIDADES.RARO;
    const newFusedDie: DieData = createDieInstance(
      {
        name: `Dado ${rarityObj.name}`,
        rarity: rarityObj,
        level: 1,
        attachedOrbs: [],
        enMazo: false,
      },
      `d_fused_${targetRarity.toLowerCase()}`
    );

    const liveDeckNow = playerDeckRef.current;
    const stillPresent = liveDeckNow.filter((d) => uniqueSelectedIds.includes(d.id));
    if (stillPresent.length !== 3) return;
    const nextDeck = [
      ...liveDeckNow.filter((d) => !uniqueSelectedIds.includes(d.id)),
      newFusedDie,
    ];

    if (orbsToRecover.length > 0) {
      const liveOrbBank = orbBankRef.current;
      const existingIds = new Set<string>(
        liveOrbBank.map((o) => o.id).filter((id): id is string => Boolean(id))
      );
      const normalized = orbsToRecover.map((o) =>
        ensureUniqueOrbInSet(o, existingIds, 'o_fuse')
      );
      const nextOrbBank = [...liveOrbBank, ...normalized];
      orbBankRef.current = nextOrbBank;
      setOrbBank(nextOrbBank);
    }

    playerDeckRef.current = nextDeck;
    setPlayerDeck(nextDeck);
    gameAudio.playVictoryFanfare();
    triggerHapticFeedback([40, 60, 40]);
    const orbsNote =
      orbsToRecover.length > 0 ? ` (+${orbsToRecover.length} orbe(s) devueltos al cofre)` : '';
    const presetsNote =
      affectedPresetNumbers.length > 0
        ? ` (Preajuste ${affectedPresetNumbers.map((n) => `#${n}`).join(', ')} requerirá autocompletado)`
        : '';
    const slotsCount = rarityObj.slots;
    const accentColor =
      targetRarity === 'LEGENDARIO'
        ? '#f59e0b'
        : targetRarity === 'EPICO'
        ? '#c084fc'
        : '#38bdf8';
    triggerBattleMessage(
      `✨ ¡FUSIÓN EXITOSA! 3 dados transmutados en: Dado ${rarityObj.name} (${slotsCount} ${
        slotsCount === 1 ? 'Ranura' : 'Ranuras'
      })${orbsNote}${presetsNote}`,
      accentColor
    );
  });

  // Espejo vivo de los recursos escalares de campaña para captura/restauración atómica sin cierres obsoletos
  const liveResourcesRef = useRef({
    playerGold,
    maxPlayerHp,
    playerLevel,
    playerExp,
    masterAtkBonus,
    masterStartingManaBonus,
    masterShieldChargeLevel,
    equippedSpells,
    forgeMasteryExp,
    forgeTotalAttempts,
    forgeTotalSuccesses,
    deckPresets,
    activeDeckPresetIndex,
    defeatedTournamentContenders,
    statsMinionsSummoned,
    statsTitansAwakened,
    campaign1LossCount,
    statsColiseumLosses,
  });
  liveResourcesRef.current = {
    playerGold,
    maxPlayerHp,
    playerLevel,
    playerExp,
    masterAtkBonus,
    masterStartingManaBonus,
    masterShieldChargeLevel,
    equippedSpells,
    forgeMasteryExp,
    forgeTotalAttempts,
    forgeTotalSuccesses,
    deckPresets,
    activeDeckPresetIndex,
    defeatedTournamentContenders,
    statsMinionsSummoned,
    statsTitansAwakened,
    campaign1LossCount,
    statsColiseumLosses,
  };

  /**
   * Construye la instantánea canónica de TODOS los recursos de campaña del jugador
   * desde una única fuente de verdad (reutilizada por el rollback de Torneos).
   */
  const captureCampaignResourcesSnapshot = useCallback((): TournamentRollbackSnapshot => {
    const live = liveResourcesRef.current;
    return {
      gold: live.playerGold,
      deck: structuredClone(playerDeckRef.current),
      orbs: structuredClone(orbBankRef.current),
      maxHp: live.maxPlayerHp,
      level: live.playerLevel,
      exp: live.playerExp,
      masterAtkBonus: live.masterAtkBonus,
      masterStartingManaBonus: live.masterStartingManaBonus,
      masterShieldChargeLevel: live.masterShieldChargeLevel,
      unlockedSpells: [...unlockedSpellsRef.current],
      maxSpellSlots: maxSpellSlotsRef.current,
      equippedSpells: [...live.equippedSpells],
      masterCustomization: structuredClone(masterCustomizationRef.current),
      forgeInventory: { ...forgeInventoryRef.current },
      forgeMasteryLevel: forgeMasteryLevelRef.current,
      forgeMasteryExp: live.forgeMasteryExp,
      forgeTotalAttempts: live.forgeTotalAttempts,
      forgeTotalSuccesses: live.forgeTotalSuccesses,
      deckPresets: structuredClone(live.deckPresets),
      activeDeckPresetIndex: live.activeDeckPresetIndex,
      achievements: structuredClone(achievementsRef.current),
      tieredAchievements: structuredClone(tieredAchievementsRef.current),
      dailyContracts: structuredClone(dailyContractsRef.current),
      dailyContractsDate: dailyContractsDateRef.current,
      defeatedTournamentContenders: [...live.defeatedTournamentContenders],
      statsWon: statsWonRef.current,
      statsMinionsSummoned: live.statsMinionsSummoned,
      statsTitansAwakened: live.statsTitansAwakened,
      campaign1LossCount: live.campaign1LossCount,
      survivalHighScore: survivalHighScoreRef.current,
      survivalHighScoresByDifficulty: { ...survivalHighScoresByDifficultyRef.current },
      statsColiseumLosses: live.statsColiseumLosses,
      completedHouseTutorials: [...completedHouseTutorialsRef.current],
    };
  }, [achievementsRef, tieredAchievementsRef]);

  /**
   * Restaura todos los recursos de campaña desde una instantánea canónica
   * (normalizando IDs de inventario y resincronizando referencias y bloqueos de cobro).
   */
  const applyCampaignResourcesSnapshot = useCallback(
    (rawSnapshot: TournamentRollbackSnapshot): { campaign1LossCount: number } => {
      const normalizedSnap = normalizeTournamentSnapshotIds(rawSnapshot) || rawSnapshot;
      const live = liveResourcesRef.current;

      const restoredDeck = structuredClone(normalizedSnap.deck);
      const restoredOrbs = structuredClone(normalizedSnap.orbs);
      const restoredMasterCustom = normalizedSnap.masterCustomization
        ? structuredClone(normalizedSnap.masterCustomization)
        : masterCustomizationRef.current;
      const restoredPresets = Array.isArray(normalizedSnap.deckPresets)
        ? structuredClone(normalizedSnap.deckPresets)
        : live.deckPresets;
      const restoredForgeInv = { ...normalizedSnap.forgeInventory };
      const restoredAchievements = structuredClone(normalizedSnap.achievements);
      const restoredTiered = structuredClone(normalizedSnap.tieredAchievements);
      const restoredContracts = structuredClone(normalizedSnap.dailyContracts || []);
      const restoredContenders = [...(normalizedSnap.defeatedTournamentContenders || [])];
      const restoredUnlockedSpells = Array.isArray(normalizedSnap.unlockedSpells)
        ? [...normalizedSnap.unlockedSpells]
        : unlockedSpellsRef.current;
      const restoredEquippedSpells = Array.isArray(normalizedSnap.equippedSpells)
        ? [...normalizedSnap.equippedSpells]
        : live.equippedSpells;

      setPlayerGold(normalizedSnap.gold);
      playerDeckRef.current = restoredDeck;
      setPlayerDeck(restoredDeck);
      orbBankRef.current = restoredOrbs;
      setOrbBank(restoredOrbs);
      setMaxPlayerHp(normalizedSnap.maxHp);
      setPlayerLevel(normalizedSnap.level);
      setPlayerExp(normalizedSnap.exp);
      setMasterAtkBonus(normalizedSnap.masterAtkBonus ?? live.masterAtkBonus);
      setMasterStartingManaBonus(
        normalizedSnap.masterStartingManaBonus ?? live.masterStartingManaBonus
      );
      setMasterShieldChargeLevel(
        normalizedSnap.masterShieldChargeLevel ?? live.masterShieldChargeLevel
      );
      unlockedSpellsRef.current = restoredUnlockedSpells;
      setUnlockedSpells(restoredUnlockedSpells);
      if (normalizedSnap.maxSpellSlots !== undefined) {
        maxSpellSlotsRef.current = normalizedSnap.maxSpellSlots;
        setMaxSpellSlots(normalizedSnap.maxSpellSlots);
      }
      setEquippedSpells(restoredEquippedSpells);
      masterCustomizationRef.current = restoredMasterCustom;
      setMasterCustomization(restoredMasterCustom);
      setPendingLevelUpQueue([]);
      setLevelUpChoiceModal(null);
      forgeInventoryRef.current = restoredForgeInv;
      setForgeInventory(restoredForgeInv);
      if (normalizedSnap.forgeMasteryLevel !== undefined) {
        forgeMasteryLevelRef.current = normalizedSnap.forgeMasteryLevel;
        setForgeMasteryLevel(normalizedSnap.forgeMasteryLevel);
      }
      if (normalizedSnap.forgeMasteryExp !== undefined) {
        setForgeMasteryExp(normalizedSnap.forgeMasteryExp);
      }
      if (normalizedSnap.forgeTotalAttempts !== undefined) {
        setForgeTotalAttempts(normalizedSnap.forgeTotalAttempts);
      }
      if (normalizedSnap.forgeTotalSuccesses !== undefined) {
        setForgeTotalSuccesses(normalizedSnap.forgeTotalSuccesses);
      }
      setDeckPresets(restoredPresets);
      if (normalizedSnap.activeDeckPresetIndex !== undefined) {
        setActiveDeckPresetIndex(normalizedSnap.activeDeckPresetIndex);
      }
      clearPendingAchievementToasts?.();
      setAchievementsInternal(restoredAchievements);
      tieredAchievementsRef.current = restoredTiered;
      setTieredAchievementsInternal(restoredTiered);
      dailyContractsRef.current = restoredContracts;
      setDailyContractsInternal(restoredContracts);
      if (normalizedSnap.dailyContractsDate) {
        dailyContractsDateRef.current = normalizedSnap.dailyContractsDate;
      }
      setDefeatedTournamentContenders(restoredContenders);
      statsWonRef.current = normalizedSnap.statsWon;
      setStatsWon(normalizedSnap.statsWon);
      setStatsMinionsSummoned(normalizedSnap.statsMinionsSummoned);
      setStatsTitansAwakened(normalizedSnap.statsTitansAwakened);
      setCampaign1LossCount(normalizedSnap.campaign1LossCount);
      if (normalizedSnap.survivalHighScore !== undefined) {
        survivalHighScoreRef.current = normalizedSnap.survivalHighScore;
        setSurvivalHighScore(normalizedSnap.survivalHighScore);
      }
      if (normalizedSnap.survivalHighScoresByDifficulty) {
        const restoredDiffScores = { ...normalizedSnap.survivalHighScoresByDifficulty };
        survivalHighScoresByDifficultyRef.current = restoredDiffScores;
        setSurvivalHighScoresByDifficulty(restoredDiffScores);
      }
      if (normalizedSnap.statsColiseumLosses !== undefined) {
        setStatsColiseumLosses(normalizedSnap.statsColiseumLosses);
      }
      if (Array.isArray(normalizedSnap.completedHouseTutorials)) {
        completedHouseTutorialsRef.current = [...normalizedSnap.completedHouseTutorials];
        setCompletedHouseTutorials([...normalizedSnap.completedHouseTutorials]);
      }

      claimingTrophyIdsRef.current.clear();
      restoredAchievements.forEach((a: Achievement) => {
        if (a.isClaimed) {
          claimingTrophyIdsRef.current.add(a.id);
        }
      });
      claimingTierKeysRef.current.clear();
      restoredTiered.forEach((ta: AchievementProgression) => {
        ta.claimedLevels.forEach((lvl) => {
          claimingTierKeysRef.current.add(`${ta.id}:${lvl}`);
        });
      });

      return { campaign1LossCount: normalizedSnap.campaign1LossCount };
    },
    [
      claimingTierKeysRef,
      claimingTrophyIdsRef,
      setAchievementsInternal,
      setLevelUpChoiceModal,
      setOrbBank,
      setPendingLevelUpQueue,
      clearPendingAchievementToasts,
      setPlayerDeck,
      setTieredAchievementsInternal,
      tieredAchievementsRef,
    ]
  );

  const captureTournamentSnapshot = useCallback(
    (campIdx?: number): TournamentRollbackSnapshot => {
      const targetCampIdx = campIdx !== undefined ? campIdx : activeCampaignIndexRef.current;
      const snapshot = captureCampaignResourcesSnapshot();
      setTournamentSavedSnapshot(snapshot);
      setCampaignsProgress((prev) => ({
        ...prev,
        [targetCampIdx]: {
          ...prev[targetCampIdx],
          tournamentSavedSnapshot: snapshot,
        },
      }));
      return snapshot;
    },
    [captureCampaignResourcesSnapshot, setCampaignsProgress, setTournamentSavedSnapshot]
  );

  const clearTournamentSnapshot = useCallback(
    (campIdx?: number, options?: { resetRound?: boolean }) => {
      const targetCampIdx = campIdx !== undefined ? campIdx : activeCampaignIndexRef.current;
      setTournamentSavedSnapshot(null);
      setCampaignsProgress((prev) => ({
        ...prev,
        [targetCampIdx]: {
          ...prev[targetCampIdx],
          ...(options?.resetRound ? { round: 1 as const } : {}),
          tournamentSavedSnapshot: null,
        },
      }));
    },
    [setCampaignsProgress, setTournamentSavedSnapshot]
  );

  const restoreTournamentSnapshot = useCallback(
    (campIdx?: number): { restored: boolean; campaign1LossCount: number } => {
      const targetCampIdx = campIdx !== undefined ? campIdx : activeCampaignIndexRef.current;
      const activeSnapshot =
        tournamentSavedSnapshotRef.current ||
        campaignsProgressRef.current[targetCampIdx]?.tournamentSavedSnapshot ||
        null;
      if (!activeSnapshot) {
        return {
          restored: false,
          campaign1LossCount: liveResourcesRef.current.campaign1LossCount,
        };
      }
      const result = applyCampaignResourcesSnapshot(activeSnapshot);
      clearTournamentSnapshot(targetCampIdx, { resetRound: true });
      return {
        restored: true,
        campaign1LossCount: result.campaign1LossCount,
      };
    },
    [applyCampaignResourcesSnapshot, clearTournamentSnapshot]
  );

  const computeIsSaveBlockedByTournament = useCallback((): boolean => {
    const liveSnap = getLiveCombatSnapshot();
    const liveJustCrowned = liveSnap.justCrownedChampion;
    const liveUnresolved = Boolean(
      campaignPhase === 'TOURNAMENT' &&
        !liveJustCrowned &&
        (tournamentRound > 1 || Boolean(tournamentSavedSnapshot))
    );
    return Boolean(
      liveUnresolved ||
        (campaignPhase === 'TOURNAMENT' &&
          currentScreenRef.current === 'COMBAT' &&
          !liveJustCrowned &&
          Boolean(liveSnap.activeTournamentContender) &&
          !liveSnap.isSurvivalMode &&
          !liveSnap.isGladiatorDuelMode &&
          !liveSnap.activeHouseTutorial &&
          !liveSnap.activeAlleyOpponent)
    );
  }, [
    campaignPhase,
    currentScreenRef,
    getLiveCombatSnapshot,
    tournamentRound,
    tournamentSavedSnapshot,
  ]);

  const saveProgress = useStableCallback((scopeOrBlocked?: SaveModalScope | boolean) => {
    const resolvedScope: SaveModalScope =
      scopeOrBlocked === 'STORY' || scopeOrBlocked === 'CAMPAIGN' || scopeOrBlocked === 'CHOOSE'
        ? scopeOrBlocked
        : 'CAMPAIGN';

    if (resolvedScope === 'CAMPAIGN') {
      const isBlocked =
        typeof scopeOrBlocked === 'boolean'
          ? scopeOrBlocked
          : computeIsSaveBlockedByTournament();
      if (isBlocked) {
        triggerBattleMessage(
          '¡TORNEO EN CURSO! No puedes guardar la Campaña hasta finalizar la Gran Final.',
          '#ef4444'
        );
        gameAudio.playErrorBuzz();
        return;
      }
    }

    setSaveModalScope(resolvedScope);
    setShowSaveConfirmModal(true);
    gameAudio.playCrispClick();
  });

  const executeSaveGame = useStableCallback(async (explicitScope?: 'CAMPAIGN' | 'STORY') => {
    if (isSavingGameRef.current) return;
    const targetScope: 'CAMPAIGN' | 'STORY' =
      explicitScope || (saveModalScope === 'STORY' ? 'STORY' : 'CAMPAIGN');

    if (targetScope === 'CAMPAIGN' && computeIsSaveBlockedByTournament()) {
      setShowSaveConfirmModal(false);
      triggerBattleMessage(
        '¡TORNEO EN CURSO! No puedes guardar la Campaña hasta finalizar la Gran Final.',
        '#ef4444'
      );
      gameAudio.playErrorBuzz();
      return;
    }

    isSavingGameRef.current = true;
    loadProgressEpochRef.current += 1;
    try {
      const liveSnap = getLiveCombatSnapshot();
      const liveUnits = unitsRef.current.length > 0 ? unitsRef.current : liveSnap.units;
      const liveFichas = liveSnap.fichas;
      const liveIsSurvival = liveSnap.isSurvivalMode;
      const liveSurvivalWave = liveSnap.survivalWave;
      const liveSurvivalDifficulty = liveSnap.survivalDifficulty;

      const livePlayerDeck = playerDeckRef.current;
      const liveOrbBank = orbBankRef.current;

      const evaluateAchievementsForSave = (
        progressSnapshot: Record<number, CampaignProgressData>
      ) => {
        const evaluatedClassic = evaluateClassicAchievements(achievements, {
          completedHouseTutorialsCount: completedHouseTutorials.length,
          defeatedAlleyOpponentsCount: defeatedAlleyOpponentsRef.current.length,
          campaignsProgress: progressSnapshot,
          playerDeck: livePlayerDeck,
          maxSpellSlots,
          unlockedSpells,
          survivalHighScore,
          survivalWave: liveSurvivalWave,
          isSurvivalMode: liveIsSurvival,
          orbBank: liveOrbBank,
          masterOrbs: masterCustomization.attachedOrbs || [],
          forgeInventory,
          manaJ1: manaRef.current.J1,
          myMinionsCount: liveUnits.filter((u) => u.dueño === 1 && !u.esMaestra).length,
          totalBankedCount: Object.values(liveFichas.J1).reduce((acc, c) => acc + c, 0),
          isTutorialBattleActive: isTutorialBattleActiveRef.current,
        });
        const evaluatedTiered = isTutorialBattleActiveRef.current
          ? tieredAchievements
          : evaluateTieredAchievements(tieredAchievements, {
              statsWon,
              survivalHighScore,
              survivalHighScoresByDifficulty,
              survivalWave: liveSurvivalWave,
              isSurvivalMode: liveIsSurvival,
              survivalDifficulty: liveIsSurvival
                ? liveSurvivalDifficulty
                : lastPlayedSurvivalDifficultyRef.current,
              campaignsProgress: progressSnapshot,
              unlockedSpells,
              maxSpellSlots,
              playerDeck: livePlayerDeck,
              forgeMasteryLevel,
            });
        return syncMutualAchievementClaims(evaluatedClassic, evaluatedTiered);
      };

      const sharedProfile: SharedPlayerProfileState = {
        playerName,
        playerGold,
        playerDeck: livePlayerDeck,
        orbBank: liveOrbBank,
        unlockedSpells,
        maxSpellSlots,
        equippedSpells:
          tutorialSavedEquippedSpellsRef.current !== null
            ? tutorialSavedEquippedSpellsRef.current
            : equippedSpells,
        survivalHighScore,
        survivalHighScoresByDifficulty,
        statsWon,
        statsColiseumLosses,
        statsMinionsSummoned,
        statsTitansAwakened,
        playerExp,
        playerLevel,
        maxPlayerHp,
        masterAtkBonus,
        masterStartingManaBonus,
        masterShieldChargeLevel,
        forgeInventory,
        forgeMasteryLevel,
        forgeMasteryExp,
        forgeTotalAttempts,
        forgeTotalSuccesses,
        masterCustomization,
        completedHouseTutorials,
        deckPresets,
        activeDeckPresetIndex,
        dailyContracts,
        dailyContractsDate: dailyContractsDateRef.current,
      };

      if (targetScope === 'STORY') {
        const isCampaignTournamentActive = computeIsSaveBlockedByTournament();
        const { nextClassic, nextTiered } = evaluateAchievementsForSave(
          campaignsProgressRef.current
        );

        let shouldWriteProfile = !isCampaignTournamentActive;
        let profileToWrite: SharedPlayerProfileState = sharedProfile;
        let classicToWrite: Achievement[] = nextClassic;
        let tieredToWrite: AchievementProgression[] = nextTiered;
        let wrotePreTournamentBaseline = false;

        // Si hay un Torneo de Campaña activo, evitamos sobrescribir un perfil ya comprometido con
        // recompensas aún no confirmadas del torneo; pero si NO existe ningún perfil previo en disco,
        // persistimos la instantánea pre-torneo segura para que nunca quede un `story_mode_save` huérfano.
        if (isCampaignTournamentActive) {
          const alreadyHasCommittedProfile = await hasPersistedSharedProfileAsync();
          if (!alreadyHasCommittedProfile) {
            const preTourneySnap =
              tournamentSavedSnapshotRef.current ||
              campaignsProgressRef.current[activeCampaignIndexRef.current]
                ?.tournamentSavedSnapshot ||
              null;
            shouldWriteProfile = true;
            if (preTourneySnap) {
              wrotePreTournamentBaseline = true;
              profileToWrite = {
                playerName: sharedProfile.playerName,
                playerGold: preTourneySnap.gold,
                playerDeck: structuredClone(preTourneySnap.deck),
                orbBank: structuredClone(preTourneySnap.orbs),
                unlockedSpells: [...preTourneySnap.unlockedSpells],
                maxSpellSlots: preTourneySnap.maxSpellSlots,
                equippedSpells: [...preTourneySnap.equippedSpells],
                survivalHighScore:
                  preTourneySnap.survivalHighScore ?? sharedProfile.survivalHighScore,
                survivalHighScoresByDifficulty:
                  preTourneySnap.survivalHighScoresByDifficulty ??
                  sharedProfile.survivalHighScoresByDifficulty,
                statsWon: preTourneySnap.statsWon,
                statsColiseumLosses:
                  preTourneySnap.statsColiseumLosses ?? sharedProfile.statsColiseumLosses,
                statsMinionsSummoned: preTourneySnap.statsMinionsSummoned,
                statsTitansAwakened: preTourneySnap.statsTitansAwakened,
                playerExp: preTourneySnap.exp,
                playerLevel: preTourneySnap.level,
                maxPlayerHp: preTourneySnap.maxHp,
                masterAtkBonus: preTourneySnap.masterAtkBonus,
                masterStartingManaBonus: preTourneySnap.masterStartingManaBonus,
                masterShieldChargeLevel: preTourneySnap.masterShieldChargeLevel,
                forgeInventory: { ...preTourneySnap.forgeInventory },
                forgeMasteryLevel: preTourneySnap.forgeMasteryLevel,
                forgeMasteryExp: preTourneySnap.forgeMasteryExp,
                forgeTotalAttempts: preTourneySnap.forgeTotalAttempts,
                forgeTotalSuccesses: preTourneySnap.forgeTotalSuccesses,
                masterCustomization: structuredClone(preTourneySnap.masterCustomization),
                completedHouseTutorials: [...(preTourneySnap.completedHouseTutorials || [])],
                deckPresets: structuredClone(preTourneySnap.deckPresets),
                activeDeckPresetIndex: preTourneySnap.activeDeckPresetIndex,
                dailyContracts: structuredClone(preTourneySnap.dailyContracts),
                dailyContractsDate:
                  preTourneySnap.dailyContractsDate ?? dailyContractsDateRef.current,
              };
              classicToWrite = structuredClone(preTourneySnap.achievements);
              tieredToWrite = structuredClone(preTourneySnap.tieredAchievements);
            }
          }
        }

        const success = await saveStoryModeSaveToStorage({
          storyProgress: storyProgressRef.current,
          sharedProfile: profileToWrite,
          achievements: classicToWrite,
          tieredAchievements: tieredToWrite,
          saveSharedProfile: shouldWriteProfile,
        });

        if (!isAppMountedRef.current) return;

        if (success) {
          if (!isCampaignTournamentActive) {
            setAchievements(nextClassic);
            setTieredAchievements(nextTiered);
          }
          hasIndexedDbSaveRef.current = true;
          setHasSavedGame(true);
          setSavedGameMode((prev) =>
            prev === 'CAMPAIGN' || prev === 'BOTH' ? 'BOTH' : 'STORY_ONLY'
          );
          setShowSaveConfirmModal(false);
          gameAudio.playPowerupChime();
          triggerBattleMessage(
            isCampaignTournamentActive
              ? wrotePreTournamentBaseline
                ? '📖 ¡Avance del Modo Historia guardado junto a tu perfil base previo al Torneo!'
                : '📖 ¡Avance del Modo Historia guardado individualmente! (El perfil compartido se actualizará al terminar tu Torneo de Campaña.)'
              : '📖 ¡Guardado del Modo Historia y perfil de jugador actualizado!',
            '#fbbf24'
          );
        } else {
          throw new Error('Story save error');
        }
        return;
      }

      const liveCampaignsProgress = campaignsProgressRef.current;
      const syncedProgress: Record<number, CampaignProgressData> = { ...liveCampaignsProgress };
      [0, 1, 2, 3].forEach((idx) => {
        if (syncedProgress[idx] && campaignRngRef.current[idx]) {
          syncedProgress[idx] = {
            ...syncedProgress[idx],
            rngState: { ...campaignRngRef.current[idx] },
          };
        }
      });

      const liveUnlockedCampaigns = unlockedCampaignsRef.current;
      const liveActiveCampaignIndex = activeCampaignIndexRef.current;
      const safeActiveCampaignIndex = liveUnlockedCampaigns.includes(liveActiveCampaignIndex)
        ? liveActiveCampaignIndex
        : liveUnlockedCampaigns[0] ?? 0;

      const liveActiveCampEntry = syncedProgress[safeActiveCampaignIndex];
      const liveCampaignPhase = campaignPhaseRef.current;
      const liveAlleyCurrentFight = alleyCurrentFightRef.current;
      const liveDefeatedAlleyOpponents = defeatedAlleyOpponentsRef.current;
      const liveTournamentRound = tournamentRoundRef.current;

      const updatedCampaignsProgress: Record<number, CampaignProgressData> = {
        ...syncedProgress,
        [safeActiveCampaignIndex]: {
          status: (liveActiveCampEntry?.completed
            ? 'FINALIZADA'
            : 'PAUSADA') as CampaignExecutionStatus,
          phase: liveCampaignPhase,
          fight: liveAlleyCurrentFight,
          defeated: liveDefeatedAlleyOpponents,
          round: liveSnap.justCrownedChampion ? 1 : liveTournamentRound,
          completed: liveActiveCampEntry?.completed || false,
          completionsCount: liveActiveCampEntry?.completionsCount || 0,
          claimedReward: liveActiveCampEntry?.claimedReward || false,
          campaignLosses: liveActiveCampEntry?.campaignLosses || 0,
          tournamentSavedSnapshot:
            liveActiveCampEntry?.tournamentSavedSnapshot ??
            tournamentSavedSnapshotRef.current ??
            null,
          rngState: campaignRngRef.current[safeActiveCampaignIndex]
            ? { ...campaignRngRef.current[safeActiveCampaignIndex] }
            : liveActiveCampEntry?.rngState || {
                seed: 849201,
                rollCount: 0,
                luckModifier: 1.0,
              },
        },
      };

      const { nextClassic, nextTiered } = evaluateAchievementsForSave(updatedCampaignsProgress);

      const saveResult = await savePlayerProgressToStorage(
        {
          ...sharedProfile,
          activeCampaignIndex: safeActiveCampaignIndex,
          unlockedCampaigns: liveUnlockedCampaigns,
          campaignsProgress: updatedCampaignsProgress,
          campaignPhase: liveCampaignPhase,
          alleyCurrentFight: liveAlleyCurrentFight,
          defeatedAlleyOpponents: liveDefeatedAlleyOpponents,
          campaign1LossCount,
          statsCampaignLosses,
          tournamentRound: liveTournamentRound,
          defeatedTournamentContenders,
        },
        nextClassic,
        nextTiered
      );

      if (!isAppMountedRef.current) return;

      if (saveResult.ok) {
        // Confirmar logros y progreso de Campaña únicamente después de persistir en disco con éxito.
        setAchievements(nextClassic);
        setTieredAchievements(nextTiered);

        hasIndexedDbSaveRef.current = true;
        setCampaignsProgress(updatedCampaignsProgress);
        setHasSavedGame(true);
        setSavedGameMode((prev) =>
          prev === 'STORY_ONLY' || prev === 'BOTH' ? 'BOTH' : 'CAMPAIGN'
        );
        setShowSaveConfirmModal(false);
        gameAudio.playPowerupChime();
        triggerBattleMessage('⚔️ ¡Guardado de Campaña y perfil de jugador actualizado!', '#10b981');
      } else if (saveResult.partial) {
        if (!saveResult.failedSlots.includes('main_save')) {
          setAchievements(nextClassic);
          setTieredAchievements(nextTiered);
          hasIndexedDbSaveRef.current = true;
          setCampaignsProgress(updatedCampaignsProgress);
          setHasSavedGame(true);
          setSavedGameMode((prev) =>
            prev === 'STORY_ONLY' || prev === 'BOTH' ? 'BOTH' : 'CAMPAIGN'
          );
        }
        setShowSaveConfirmModal(false);
        gameAudio.playErrorBuzz();
        triggerBattleMessage(
          `⚠️ Guardado parcial: no se pudieron escribir las ranuras (${saveResult.failedSlots.join(', ')}).`,
          '#f59e0b'
        );
      } else {
        throw new Error(saveResult.error || 'Save error');
      }
    } catch (e) {
      if (!isAppMountedRef.current) return;
      setShowSaveConfirmModal(false);
      gameAudio.playErrorBuzz();
      triggerBattleMessage(
        'No se pudo guardar la partida (almacenamiento lleno o bloqueado).',
        '#ef4444'
      );
    } finally {
      isSavingGameRef.current = false;
    }
  });

  const loadSavedProgress = useStableCallback(async (options?: { targetScreen?: 'CAMPAIGN_HUB' | 'TITLE' }) => {
    const requestEpoch = ++loadProgressEpochRef.current;
    try {
      const targetScreen = options?.targetScreen ?? 'CAMPAIGN_HUB';
      const bundle = await loadAllSavesFromStorageAsync();
      if (!isAppMountedRef.current || requestEpoch !== loadProgressEpochRef.current) {
        return;
      }
      if (targetScreen === 'TITLE' && currentScreenRef.current !== 'TITLE') {
        return;
      }

      if (!bundle.hasHydratableSave) {
        hasIndexedDbSaveRef.current = false;
        setHasSavedGame(false);
        setSavedGameMode('NONE');
        if (targetScreen === 'CAMPAIGN_HUB') {
          triggerBattleMessage('No se encontró ninguna partida guardada.', '#ef4444');
        } else if (targetScreen === 'TITLE') {
          setHasStartedAnyCampaign(false);
          setHasEnteredCampaignSession(false);
        }
        return;
      }

      const campaignData = bundle.campaignSave;
      const profileData: SavedSharedPlayerProfileData =
        bundle.sharedProfile || campaignData || {};

      hasIndexedDbSaveRef.current = true;
      setHasSavedGame(true);
      setSavedGameMode(bundle.mode);

      // 1. Hidratar Modo Historia de forma independiente
      setStoryProgress(
        bundle.storySave ? bundle.storySave.storyProgress : createInitialStoryProgressState()
      );

      // 2. Hidratar estado de Campaña SOLO si existe un guardado real de Campaña (`main_save`)
      let resolvedUnlockedCampaigns: number[] = [0];
      let resolvedCampaignsProgress: Record<number, CampaignProgressData>;

      if (bundle.hasCampaignSave && campaignData) {
        resolvedUnlockedCampaigns =
          Array.isArray(campaignData.unlockedCampaigns) &&
          campaignData.unlockedCampaigns.length > 0
            ? campaignData.unlockedCampaigns
            : [0];
        const rawLoadedCampIdx =
          campaignData.activeCampaignIndex !== undefined ? campaignData.activeCampaignIndex : 0;
        const loadedCampIdx = resolvedUnlockedCampaigns.includes(rawLoadedCampIdx)
          ? rawLoadedCampIdx
          : resolvedUnlockedCampaigns[0] ?? 0;

        setActiveCampaignIndex(loadedCampIdx);
        setSelectedCampaignIndex(loadedCampIdx);
        setUnlockedCampaigns(resolvedUnlockedCampaigns);

        const loadedProgress = campaignData.campaignsProgress;
        if (loadedProgress && Object.keys(loadedProgress).length > 0) {
          resolvedCampaignsProgress = loadedProgress;
          campaignsProgressRef.current = loadedProgress;
          setCampaignsProgress(loadedProgress);
          const freshRng = createInitialCampaignRng();
          [0, 1, 2, 3].forEach((idx) => {
            const rngState = loadedProgress[idx]?.rngState;
            campaignRngRef.current[idx] = rngState ? { ...rngState } : freshRng[idx];
          });
        } else {
          resolvedCampaignsProgress = createInitialCampaignsProgress(false);
          campaignsProgressRef.current = resolvedCampaignsProgress;
          setCampaignsProgress(resolvedCampaignsProgress);
          campaignRngRef.current = createInitialCampaignRng();
        }

        const activeCampSlot = loadedProgress?.[loadedCampIdx];
        const resolvedPhase = activeCampSlot?.phase || campaignData.campaignPhase || 'ALLEY';
        const resolvedFight = activeCampSlot?.fight ?? campaignData.alleyCurrentFight ?? 1;
        const resolvedDefeated =
          activeCampSlot?.defeated || campaignData.defeatedAlleyOpponents || [];
        const resolvedRound = (activeCampSlot?.round ?? campaignData.tournamentRound ?? 1) as
          | 1
          | 2
          | 3;

        setCampaignPhase(resolvedPhase);
        setAlleyCurrentFight(resolvedFight);
        setDefeatedAlleyOpponents(resolvedDefeated);
        setCampaign1LossCount(campaignData.campaign1LossCount ?? 0);
        setStatsCampaignLosses(campaignData.statsCampaignLosses ?? campaignData.statsLost ?? 0);
        setTournamentSavedSnapshot(
          normalizeTournamentSnapshotIds(activeCampSlot?.tournamentSavedSnapshot)
        );
        setTournamentRound(resolvedRound);
        setDefeatedTournamentContenders(
          Array.isArray(campaignData.defeatedTournamentContenders)
            ? campaignData.defeatedTournamentContenders
            : []
        );
      } else {
        // Flujo "Solo Modo Historia": nunca se guardó Campaña.
        // Mantener el estado de Campaña limpio sin fabricar progreso ni habilitar "Reanudar Ciudad".
        resolvedUnlockedCampaigns = [0];
        resolvedCampaignsProgress = createInitialCampaignsProgress(false);
        setActiveCampaignIndex(0);
        setSelectedCampaignIndex(0);
        setUnlockedCampaigns(resolvedUnlockedCampaigns);
        campaignsProgressRef.current = resolvedCampaignsProgress;
        setCampaignsProgress(resolvedCampaignsProgress);
        campaignRngRef.current = createInitialCampaignRng();
        setCampaignPhase('ALLEY');
        setAlleyCurrentFight(1);
        setDefeatedAlleyOpponents([]);
        setCampaign1LossCount(0);
        setStatsCampaignLosses(0);
        setTournamentSavedSnapshot(null);
        setTournamentRound(1);
        setDefeatedTournamentContenders([]);
      }

      // 3. Hidratar íntegramente el Perfil Compartido del Jugador
      if (profileData.playerName) setPlayerName(profileData.playerName);
      if (profileData.playerGold !== undefined) setPlayerGold(profileData.playerGold);

      const rawLoadedPresets =
        Array.isArray(profileData.deckPresets) && profileData.deckPresets.length > 0
          ? profileData.deckPresets
          : createDefaultDeckPresets();
      const normalizedInventory = normalizePlayerInventoryIds({
        playerDeck: Array.isArray(profileData.playerDeck)
          ? profileData.playerDeck
          : playerDeckRef.current,
        orbBank: Array.isArray(profileData.orbBank) ? profileData.orbBank : [],
        masterCustomization: profileData.masterCustomization,
        deckPresets: rawLoadedPresets,
      });

      if (Array.isArray(profileData.playerDeck)) {
        playerDeckRef.current = normalizedInventory.playerDeck;
        setPlayerDeck(normalizedInventory.playerDeck);
      }
      orbBankRef.current = normalizedInventory.orbBank;
      setOrbBank(normalizedInventory.orbBank);
      setFichas({
        J1: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
        J2: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      });
      if (profileData.unlockedSpells) {
        unlockedSpellsRef.current = profileData.unlockedSpells;
        setUnlockedSpells(profileData.unlockedSpells);
      }
      if (profileData.maxSpellSlots) {
        maxSpellSlotsRef.current = profileData.maxSpellSlots;
        setMaxSpellSlots(profileData.maxSpellSlots);
      }
      if (profileData.equippedSpells) setEquippedSpells(profileData.equippedSpells);

      const loadedSurvivalHigh = profileData.survivalHighScore ?? 0;
      survivalHighScoreRef.current = loadedSurvivalHigh;
      setSurvivalHighScore(loadedSurvivalHigh);
      const loadedScoresByDiff: Record<ColiseumDifficulty, number> = {
        NORMAL: profileData.survivalHighScoresByDifficulty?.NORMAL || 0,
        HEROICO: profileData.survivalHighScoresByDifficulty?.HEROICO || 0,
        PESADILLA: profileData.survivalHighScoresByDifficulty?.PESADILLA || 0,
      };
      survivalHighScoresByDifficultyRef.current = loadedScoresByDiff;
      setSurvivalHighScoresByDifficulty(loadedScoresByDiff);
      const loadedStatsWon = profileData.statsWon ?? 0;
      statsWonRef.current = loadedStatsWon;
      setStatsWon(loadedStatsWon);
      setStatsColiseumLosses(profileData.statsColiseumLosses ?? 0);
      setStatsMinionsSummoned(profileData.statsMinionsSummoned ?? 0);
      setStatsTitansAwakened(profileData.statsTitansAwakened ?? 0);
      setPendingLevelUpQueue([]);
      setLevelUpChoiceModal(null);
      setPlayerExp(profileData.playerExp ?? 0);
      const loadedPlayerLevel = profileData.playerLevel ?? 1;
      playerLevelRef.current = loadedPlayerLevel;
      setPlayerLevel(loadedPlayerLevel);
      setMaxPlayerHp(profileData.maxPlayerHp ?? getConfig('masterMaxHp'));
      setMasterAtkBonus(profileData.masterAtkBonus ?? 0);
      setMasterStartingManaBonus(profileData.masterStartingManaBonus ?? 0);
      setMasterShieldChargeLevel(profileData.masterShieldChargeLevel ?? 0);
      setIsSurvivalMode(false);
      setIsGladiatorDuelMode(false);
      setGladiatorDuelRival(null);
      setPendingTournamentContender(null);

      const loadedForgeInv = {
        ...createInitialForgeInventory(),
        ...(profileData.forgeInventory || {}),
      };
      forgeInventoryRef.current = loadedForgeInv;
      setForgeInventory(loadedForgeInv);
      const loadedForgeMasteryLvl = profileData.forgeMasteryLevel ?? 1;
      forgeMasteryLevelRef.current = loadedForgeMasteryLvl;
      setForgeMasteryLevel(loadedForgeMasteryLvl);
      setForgeMasteryExp(profileData.forgeMasteryExp ?? 0);
      setForgeTotalAttempts(profileData.forgeTotalAttempts ?? 0);
      setForgeTotalSuccesses(profileData.forgeTotalSuccesses ?? 0);

      const loadedClaimedIds = Array.isArray(profileData.claimedAchievements)
        ? profileData.claimedAchievements
        : [];
      const loadedUnlockedIds = Array.isArray(profileData.unlockedAchievements)
        ? profileData.unlockedAchievements
        : [];
      const loadedTutorialsForUnlocks = Array.isArray(profileData.completedHouseTutorials)
        ? profileData.completedHouseTutorials
        : [];
      const loadedUntouchableWin =
        loadedClaimedIds.includes('ach_untouchable_king') ||
        loadedUnlockedIds.includes('ach_untouchable_king');

      const evaluatedLoadUnlocks = evaluateSovereignUnlocks({
        campaignsProgress: resolvedCampaignsProgress,
        completedHouseTutorialsCount: loadedTutorialsForUnlocks.length,
        statsTitansAwakened: profileData.statsTitansAwakened ?? 0,
        survivalHighScore: profileData.survivalHighScore ?? 0,
        survivalHighScoresByDifficulty: loadedScoresByDiff,
        unlockedSpellsCount: Array.isArray(profileData.unlockedSpells)
          ? profileData.unlockedSpells.length
          : unlockedSpells.length,
        hasUntouchableKingWin: loadedUntouchableWin,
        existingUnlockedTitles: Array.isArray(profileData.masterCustomization?.unlockedTitles)
          ? profileData.masterCustomization.unlockedTitles
          : [],
        existingUnlockedHalos: Array.isArray(profileData.masterCustomization?.unlockedHalos)
          ? profileData.masterCustomization.unlockedHalos
          : [],
      });

      const rawSavedTitle = profileData.masterCustomization?.title || '';
      const rawSavedHalo = profileData.masterCustomization?.avatarColor || '';
      const sanitizedTitle = evaluatedLoadUnlocks.unlockedTitles.includes(rawSavedTitle)
        ? rawSavedTitle
        : '';
      const sanitizedHalo = evaluatedLoadUnlocks.unlockedHalos.some(
        (h) => h.toLowerCase() === rawSavedHalo.toLowerCase()
      )
        ? rawSavedHalo
        : '';

      const nextLoadedMasterCustom: MasterCustomizationData = {
        title: sanitizedTitle,
        avatarColor: sanitizedHalo,
        attachedOrbs: normalizedInventory.masterCustomization.attachedOrbs,
        ...(Array.isArray(normalizedInventory.masterCustomization.orbSlots)
          ? { orbSlots: normalizedInventory.masterCustomization.orbSlots }
          : {}),
        unlockedTitles: evaluatedLoadUnlocks.unlockedTitles,
        unlockedHalos: evaluatedLoadUnlocks.unlockedHalos,
      };
      masterCustomizationRef.current = nextLoadedMasterCustom;
      setMasterCustomization(nextLoadedMasterCustom);

      const loadedAchProgress =
        profileData.achievementProgress && typeof profileData.achievementProgress === 'object'
          ? profileData.achievementProgress
          : {};
      const loadedTutorials = loadedTutorialsForUnlocks;
      clearPendingAchievementToasts?.();
      completedHouseTutorialsRef.current = loadedTutorials;
      setCompletedHouseTutorials(loadedTutorials);
      setAchievementsInternal((prev) =>
        prev.map((a) => {
          const isClaimed = loadedClaimedIds.includes(a.id);
          if (a.id === 'ach_all_tutorials') {
            return {
              ...a,
              isClaimed,
              progress: Math.min(12, loadedTutorials.length),
              isUnlocked: loadedTutorials.length >= 12 || isClaimed,
            };
          }
          const savedProg =
            typeof loadedAchProgress[a.id] === 'number' ? loadedAchProgress[a.id] : 0;
          const isUnlocked = isClaimed || loadedUnlockedIds.includes(a.id);
          const restoredProgress =
            isUnlocked && typeof a.maxProgress === 'number' && a.maxProgress > 0
              ? Math.max(savedProg, a.maxProgress)
              : savedProg;
          return {
            ...a,
            isClaimed,
            isUnlocked,
            progress: restoredProgress,
          };
        })
      );
      claimingTierKeysRef.current.clear();
      claimingTrophyIdsRef.current.clear();
      loadedClaimedIds.forEach((id) => claimingTrophyIdsRef.current.add(id));
      if (profileData.tieredAchievements && Array.isArray(profileData.tieredAchievements)) {
        const mergedTiered = mergeTieredAchievementsWithDefaults(profileData.tieredAchievements);
        mergedTiered.forEach((ta) => {
          ta.claimedLevels.forEach((lvl) => {
            claimingTierKeysRef.current.add(`${ta.id}:${lvl}`);
          });
        });
        tieredAchievementsRef.current = mergedTiered;
        setTieredAchievementsInternal(mergedTiered);
      } else {
        tieredAchievementsRef.current = INITIAL_TIERED_ACHIEVEMENTS;
        setTieredAchievementsInternal(INITIAL_TIERED_ACHIEVEMENTS);
      }

      const nextLoadedPresets = normalizedInventory.deckPresets;
      setDeckPresets(nextLoadedPresets);
      if (
        typeof profileData.activeDeckPresetIndex === 'number' &&
        profileData.activeDeckPresetIndex >= 0
      ) {
        const loadedDeck = Array.isArray(profileData.playerDeck)
          ? normalizedInventory.playerDeck
          : playerDeck;
        const candidatePreset = nextLoadedPresets[profileData.activeDeckPresetIndex];
        const activeIds = new Set(loadedDeck.filter((d) => d.enMazo).map((d) => d.id));
        const presetIds = candidatePreset?.dieIds || [];
        const presetSet = new Set(presetIds);
        const matchesPreset =
          presetIds.length > 0 &&
          presetSet.size === activeIds.size &&
          presetIds.every((id) => activeIds.has(id));
        setActiveDeckPresetIndex(matchesPreset ? profileData.activeDeckPresetIndex : null);
      } else {
        setActiveDeckPresetIndex(null);
      }

      const todayKey = getTodayDateKey();
      dailyContractsDateRef.current = todayKey;
      const resolvedDailyContracts =
        isValidDailyContractsList(profileData.dailyContracts) &&
        profileData.dailyContractsDate === todayKey
          ? sanitizeDailyContractsForCampaigns(
              profileData.dailyContracts,
              resolvedUnlockedCampaigns
            )
          : getOrRotateDailyContracts(resolvedUnlockedCampaigns, loadedPlayerLevel, {
              persist: false,
              ignoreStorage: true,
            });
      dailyContractsRef.current = resolvedDailyContracts;
      setDailyContractsInternal(resolvedDailyContracts);

      // 4. Navegación coherente según el modo realmente guardado
      if (targetScreen === 'CAMPAIGN_HUB') {
        setHasStartedAnyCampaign(true);
        if (bundle.hasCampaignSave) {
          setHasEnteredCampaignSession(true);
          gameAudio.playConfirmSelect();
          onNavigateScreen('CAMPAIGN_HUB');
        } else {
          setHasEnteredCampaignSession(false);
          gameAudio.playConfirmSelect();
          onNavigateScreen('STORY_MODE');
        }
      } else {
        onNavigateScreen(targetScreen);
      }
    } catch (e) {
      triggerBattleMessage('Error al cargar la partida guardada.', '#ef4444');
    }
  });

  return useMemo(
    () => ({
      forgeInventory,
      setForgeInventory,
      forgeInventoryRef,
      activeDeckPresetIndex,
      setActiveDeckPresetIndex,
      deckPresets,
      setDeckPresets,
      playerDeck,
      setPlayerDeck,
      playerDeckRef,
      orbBank,
      setOrbBank,
      orbBankRef,
      unlockedSpells,
      setUnlockedSpells,
      unlockedSpellsRef,
      maxSpellSlots,
      setMaxSpellSlots,
      maxSpellSlotsRef,
      equippedSpells,
      setEquippedSpells,
      forgeMasteryLevel,
      setForgeMasteryLevel,
      forgeMasteryLevelRef,
      forgeMasteryExp,
      setForgeMasteryExp,
      forgeTotalAttempts,
      setForgeTotalAttempts,
      forgeTotalSuccesses,
      setForgeTotalSuccesses,
      playerName,
      setPlayerName,
      playerGold,
      setPlayerGold,
      playerExp,
      setPlayerExp,
      playerLevel,
      setPlayerLevel,
      playerLevelRef,
      maxPlayerHp,
      setMaxPlayerHp,
      masterAtkBonus,
      setMasterAtkBonus,
      masterStartingManaBonus,
      setMasterStartingManaBonus,
      masterShieldChargeLevel,
      setMasterShieldChargeLevel,
      masterCustomization,
      setMasterCustomization,
      masterCustomizationRef,
      activeCampaignIndex,
      activeCampaignIndexRef,
      setActiveCampaignIndex,
      selectedCampaignIndex,
      setSelectedCampaignIndex,
      unlockedCampaigns,
      setUnlockedCampaigns,
      unlockedCampaignsRef,
      campaignsProgress,
      setCampaignsProgress,
      campaignsProgressRef,
      campaignRngRef,
      nextCampaignRandom,
      rollDieWithCampaignRng,
      syncCampaignRngToProgress,
      campaignPhase,
      campaignPhaseRef,
      setCampaignPhase,
      alleyCurrentFight,
      alleyCurrentFightRef,
      setAlleyCurrentFight,
      tournamentRound,
      tournamentRoundRef,
      setTournamentRound,
      defeatedAlleyOpponents,
      setDefeatedAlleyOpponents,
      defeatedAlleyOpponentsRef,
      defeatedTournamentContenders,
      setDefeatedTournamentContenders,
      campaign1LossCount,
      setCampaign1LossCount,
      tournamentSavedSnapshot,
      setTournamentSavedSnapshot,
      statsWon,
      setStatsWon,
      statsWonRef,
      statsCampaignLosses,
      setStatsCampaignLosses,
      statsColiseumLosses,
      setStatsColiseumLosses,
      statsMinionsSummoned,
      setStatsMinionsSummoned,
      statsTitansAwakened,
      setStatsTitansAwakened,
      survivalHighScore,
      setSurvivalHighScore,
      survivalHighScoreRef,
      survivalHighScoresByDifficulty,
      setSurvivalHighScoresByDifficulty,
      survivalHighScoresByDifficultyRef,
      completedHouseTutorials,
      setCompletedHouseTutorials,
      completedHouseTutorialsRef,
      storyProgress,
      setStoryProgress,
      storyProgressRef,
      recordStoryVictory,
      markStoryGuidanceSeen,
      resetStoryProgress,
      captureCampaignResourcesSnapshot,
      captureTournamentSnapshot,
      restoreTournamentSnapshot,
      clearTournamentSnapshot,
      dailyContracts,
      dailyContractsRef,
      dailyContractsDateRef,
      setDailyContracts,
      setDailyContractsInternal,
      syncDailyContractsForToday,
      levelUpChoiceModal,
      setLevelUpChoiceModal,
      pendingLevelUpQueue,
      setPendingLevelUpQueue,
      applyHeroExpAndComputeLevelUps,
      enqueueLevelUps,
      advanceLevelUpModal,
      hasStartedAnyCampaign,
      setHasStartedAnyCampaign,
      hasSavedGame,
      setHasSavedGame,
      savedGameMode,
      setSavedGameMode,
      hasEnteredCampaignSession,
      setHasEnteredCampaignSession,
      loadProgressEpochRef,
      checkHasActualSavedGame,
      showSaveConfirmModal,
      setShowSaveConfirmModal,
      saveModalScope,
      setSaveModalScope,
      saveCurrentDeckToPreset,
      loadDeckFromPreset,
      fuseDice,
      saveProgress,
      executeSaveGame,
      loadSavedProgress,
    }),
    [
      forgeInventory,
      activeDeckPresetIndex,
      deckPresets,
      playerDeck,
      setPlayerDeck,
      orbBank,
      setOrbBank,
      unlockedSpells,
      maxSpellSlots,
      equippedSpells,
      forgeMasteryLevel,
      forgeMasteryExp,
      forgeTotalAttempts,
      forgeTotalSuccesses,
      playerName,
      playerGold,
      playerExp,
      playerLevel,
      maxPlayerHp,
      masterAtkBonus,
      masterStartingManaBonus,
      masterShieldChargeLevel,
      masterCustomization,
      activeCampaignIndex,
      setActiveCampaignIndex,
      selectedCampaignIndex,
      unlockedCampaigns,
      setUnlockedCampaigns,
      campaignsProgress,
      setCampaignsProgress,
      nextCampaignRandom,
      rollDieWithCampaignRng,
      syncCampaignRngToProgress,
      campaignPhase,
      setCampaignPhase,
      alleyCurrentFight,
      setAlleyCurrentFight,
      tournamentRound,
      setTournamentRound,
      defeatedAlleyOpponents,
      setDefeatedAlleyOpponents,
      defeatedTournamentContenders,
      campaign1LossCount,
      tournamentSavedSnapshot,
      setTournamentSavedSnapshot,
      statsWon,
      statsCampaignLosses,
      statsColiseumLosses,
      statsMinionsSummoned,
      statsTitansAwakened,
      survivalHighScore,
      survivalHighScoresByDifficulty,
      completedHouseTutorials,
      storyProgress,
      setStoryProgress,
      recordStoryVictory,
      markStoryGuidanceSeen,
      resetStoryProgress,
      captureCampaignResourcesSnapshot,
      captureTournamentSnapshot,
      restoreTournamentSnapshot,
      clearTournamentSnapshot,
      dailyContracts,
      setDailyContracts,
      syncDailyContractsForToday,
      levelUpChoiceModal,
      setLevelUpChoiceModal,
      pendingLevelUpQueue,
      setPendingLevelUpQueue,
      applyHeroExpAndComputeLevelUps,
      enqueueLevelUps,
      advanceLevelUpModal,
      hasStartedAnyCampaign,
      hasSavedGame,
      savedGameMode,
      hasEnteredCampaignSession,
      checkHasActualSavedGame,
      showSaveConfirmModal,
      saveModalScope,
      saveCurrentDeckToPreset,
      loadDeckFromPreset,
      fuseDice,
      saveProgress,
      executeSaveGame,
      loadSavedProgress,
    ]
  );
}
