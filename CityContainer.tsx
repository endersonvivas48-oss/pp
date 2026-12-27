import React, { useCallback, useEffect, useState } from 'react';
import { gameAudio, isEditableEventTarget } from './utils';
import { ESCAPE_PRIORITY, hasActiveEscapeLayerAtLeast } from './MenuShell';
import {
  formatKeyLabel,
  isKeyBoundInScope,
  normalizeEventKey,
  useKeybindings,
} from './keybindingsStore';
import { BattleRewardModalData, CityDialogueData } from './types';
import { StoryCityModeData } from './storyModeTypes';
import { ResidentialHouseData } from './MedievalHouse';
import { CampaignProgressData } from './playerPersistenceStore';
import { InspectedCreatureData } from './SecondaryModals';
import { AppScreen } from './classicAchievementsData';
import { ErrorBoundary } from './ErrorBoundary';
import { CityExplorationView } from './CityExplorationView';
import { CityExplorationHud } from './CityExplorationHud';
import type { CityCameraMode } from './CityOverworld';
import {
  CityLayoutEditorOverlay,
  CityEditorSelection,
} from './CityLayoutEditorOverlay';

export interface CityContainerProps {
  isCodexOpen: boolean;
  isCampaignLoadingActive: boolean;
  isCityModelsReady: boolean;
  citySceneRetryKey: number;
  activeCampaignIndex: number;
  isForgeUnlocked: boolean;
  playerName: string;
  campaignsProgress: Record<number, CampaignProgressData>;
  isGameMenuOpen: boolean;
  isTrophyModalOpen: boolean;
  showSaveConfirmModal: boolean;
  inspectedCreature: InspectedCreatureData | null;
  pendingRewardModal: BattleRewardModalData | null;
  isAnyGlobalModalOpen: boolean;
  isTopHudVisible: boolean;
  setIsTopHudVisible: React.Dispatch<React.SetStateAction<boolean>>;
  cityTimeOfDay: 0 | 1 | 2;
  cityCameraAngle: number;
  setCityCameraAngle: React.Dispatch<React.SetStateAction<number>>;
  cityZoomLevel: number;
  setCityZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  isFullscreen: boolean;
  toggleAppFullscreen: () => void;
  setIsGameMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCityEditorOpen: boolean;
  setIsCityEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  cityEditorSelectedEntity: CityEditorSelection | null;
  setCityEditorSelectedEntity: React.Dispatch<React.SetStateAction<CityEditorSelection | null>>;
  cityEditorMoveOnFloorClick: boolean;
  setCityEditorMoveOnFloorClick: React.Dispatch<React.SetStateAction<boolean>>;
  cityEditorSnapToGrid: boolean;
  setCityEditorSnapToGrid: React.Dispatch<React.SetStateAction<boolean>>;
  cityEditorShowAllSections: boolean;
  setCityEditorShowAllSections: React.Dispatch<React.SetStateAction<boolean>>;
  lastCityPlayerPos: [number, number, number];
  setLastCityPlayerPos: React.Dispatch<React.SetStateAction<[number, number, number]>>;
  activeCityDialogue: CityDialogueData | null;
  setActiveCityDialogue: React.Dispatch<React.SetStateAction<CityDialogueData | null>>;
  campaignPhase: 'ALLEY' | 'TOURNAMENT';
  alleyCurrentFight: number;
  defeatedAlleyOpponents: string[];
  onStartAlleyFight: (oppId: string, spawnPos?: [number, number, number]) => void;
  onEnterArena: () => void;
  onEnterShop: () => void;
  onEnterWorkshop: () => void;
  onEnterTavern: () => void;
  onOpenCodex: () => void;
  onOpenSpellbook: () => void;
  onReturnToHub: () => void;
  onEnterHouse: (house: ResidentialHouseData) => void;
  setCitySceneError: React.Dispatch<React.SetStateAction<string | null>>;
  setIsCitySceneReady: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCampaignLoadingActive: React.Dispatch<React.SetStateAction<boolean>>;
  setCurrentScreen: React.Dispatch<React.SetStateAction<AppScreen>>;
  isStoryMode?: boolean;
  storyModeData?: StoryCityModeData;
  onReturnToStoryMode?: () => void;
}

export const CityContainer: React.FC<CityContainerProps> = ({
  isCodexOpen,
  isCampaignLoadingActive,
  isCityModelsReady,
  citySceneRetryKey,
  activeCampaignIndex,
  isForgeUnlocked,
  playerName,
  campaignsProgress,
  isGameMenuOpen,
  isTrophyModalOpen,
  showSaveConfirmModal,
  inspectedCreature,
  pendingRewardModal,
  isAnyGlobalModalOpen,
  isTopHudVisible,
  setIsTopHudVisible,
  cityTimeOfDay,
  cityCameraAngle,
  setCityCameraAngle,
  cityZoomLevel,
  setCityZoomLevel,
  isFullscreen,
  toggleAppFullscreen,
  setIsGameMenuOpen,
  isCityEditorOpen,
  setIsCityEditorOpen,
  cityEditorSelectedEntity,
  setCityEditorSelectedEntity,
  cityEditorMoveOnFloorClick,
  setCityEditorMoveOnFloorClick,
  cityEditorSnapToGrid,
  setCityEditorSnapToGrid,
  cityEditorShowAllSections,
  setCityEditorShowAllSections,
  lastCityPlayerPos,
  setLastCityPlayerPos,
  activeCityDialogue,
  setActiveCityDialogue,
  campaignPhase,
  alleyCurrentFight,
  defeatedAlleyOpponents,
  onStartAlleyFight,
  onEnterArena,
  onEnterShop,
  onEnterWorkshop,
  onEnterTavern,
  onOpenCodex,
  onOpenSpellbook,
  onReturnToHub,
  onEnterHouse,
  setCitySceneError,
  setIsCitySceneReady,
  setIsCampaignLoadingActive,
  setCurrentScreen,
  isStoryMode = false,
  storyModeData,
  onReturnToStoryMode,
}) => {
  const [isHudHidden, setIsHudHidden] = useState(false);
  const [isWeatherInfoOpen, setIsWeatherInfoOpen] = useState(false);
  const [cityCameraResetNonce, setCityCameraResetNonce] = useState(0);
  const [cityCameraMode, setCityCameraMode] = useState<CityCameraMode>('THIRD_PERSON');
  const isPedestrianMode = cityCameraMode === 'PEDESTRIAN';
  const [isStoryCinematicActive, setIsStoryCinematicActive] = useState(false);
  const keybindings = useKeybindings();

  const cycleCityCameraMode = useCallback(() => {
    setCityCameraMode((previous) => {
      const next: CityCameraMode =
        previous === 'THIRD_PERSON'
          ? 'AERIAL'
          : previous === 'AERIAL'
          ? 'PEDESTRIAN'
          : 'THIRD_PERSON';
      if (next === 'PEDESTRIAN' || next === 'THIRD_PERSON') {
        setCityZoomLevel(1.0);
      }
      return next;
    });
  }, [setCityZoomLevel]);

  useEffect(() => {
    if (!isStoryMode) {
      setIsStoryCinematicActive(false);
    }
  }, [isStoryMode]);

  useEffect(() => {
    if (isHudHidden) {
      setIsWeatherInfoOpen(false);
    }
  }, [isHudHidden]);

  const handleRotateCameraLeft = useCallback(
    () => setCityCameraAngle((prev) => prev - Math.PI / 4),
    [setCityCameraAngle]
  );
  const handleRotateCameraRight = useCallback(
    () => setCityCameraAngle((prev) => prev + Math.PI / 4),
    [setCityCameraAngle]
  );
  const handleResetCameraAngle = useCallback(() => {
    setCityCameraAngle(0);
    setCityCameraResetNonce((n) => n + 1);
  }, [setCityCameraAngle]);
  const handleCycleCityZoom = useCallback(() => {
    if (isPedestrianMode) return;
    setCityZoomLevel((prev) =>
      prev === 1.0 ? 1.6 : prev === 1.6 ? 2.4 : prev === 2.4 ? 3.4 : 1.0
    );
  }, [isPedestrianMode, setCityZoomLevel]);
  const handleStepCityZoom = useCallback(
    (direction: 'in' | 'out') => {
      if (isPedestrianMode) return;
      const steps = [1.0, 1.6, 2.4, 3.4];
      setCityZoomLevel((prev) => {
        const idx = steps.indexOf(prev);
        const curIdx = idx >= 0 ? idx : 0;
        const nextIdx =
          direction === 'out'
            ? Math.min(steps.length - 1, curIdx + 1)
            : Math.max(0, curIdx - 1);
        return steps[nextIdx];
      });
    },
    [isPedestrianMode, setCityZoomLevel]
  );
  const handleToggleTopBar = useCallback(() => {
    setIsHudHidden(false);
    setIsTopHudVisible((prev) => !prev);
  }, [setIsTopHudVisible]);
  const handleToggleWeatherInfoShortcut = useCallback(() => {
    setIsHudHidden(false);
    if (!isTopHudVisible) {
      setIsTopHudVisible(true);
      setIsWeatherInfoOpen(true);
      return;
    }
    setIsWeatherInfoOpen((prev) => !prev);
  }, [isTopHudVisible, setIsTopHudVisible]);

  const handleCitySceneReady = useCallback(() => {
    setCitySceneError(null);
    setIsCitySceneReady(true);
  }, [setCitySceneError, setIsCitySceneReady]);
  const isModalBlockingHudToggle = Boolean(
    isAnyGlobalModalOpen ||
      isCodexOpen ||
      isGameMenuOpen ||
      isTrophyModalOpen ||
      showSaveConfirmModal ||
      inspectedCreature ||
      pendingRewardModal ||
      activeCityDialogue ||
      isCityEditorOpen ||
      isStoryCinematicActive
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isModalBlockingHudToggle) return;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.HUD_OVERLAY + 2)) return;
      if (isEditableEventTarget(event.target)) {
        return;
      }

      const key = normalizeEventKey(event.key);
      const isExplicitlyBound = isKeyBoundInScope(key, 'city', keybindings);
      const matchesCityAction = (actionKey: string, fallbackAliases?: readonly string[]): boolean => {
        if (key === actionKey) return true;
        if (!isExplicitlyBound && fallbackAliases && fallbackAliases.includes(key)) {
          return true;
        }
        return false;
      };

      if (matchesCityAction(keybindings.city_toggle_hud)) {
        event.preventDefault();
        gameAudio.playCrispClick();
        setIsHudHidden((previous) => !previous);
        return;
      }
      if (matchesCityAction(keybindings.city_toggle_top_bar)) {
        event.preventDefault();
        gameAudio.playCrispClick();
        handleToggleTopBar();
        return;
      }
      if (matchesCityAction(keybindings.city_weather)) {
        event.preventDefault();
        gameAudio.playCrispClick();
        handleToggleWeatherInfoShortcut();
        return;
      }
      if (matchesCityAction(keybindings.city_rotate_left, ['['])) {
        event.preventDefault();
        gameAudio.playCrispClick();
        handleRotateCameraLeft();
        return;
      }
      if (matchesCityAction(keybindings.city_rotate_right, [']'])) {
        event.preventDefault();
        gameAudio.playCrispClick();
        handleRotateCameraRight();
        return;
      }
      if (matchesCityAction(keybindings.city_reset_rotation, ['home'])) {
        event.preventDefault();
        gameAudio.playCrispClick();
        handleResetCameraAngle();
        return;
      }
      if (matchesCityAction(keybindings.city_zoom)) {
        if (!isPedestrianMode) {
          event.preventDefault();
          gameAudio.playCrispClick();
          handleCycleCityZoom();
        }
        return;
      }
      if (!isExplicitlyBound && (key === '+' || key === '=')) {
        if (!isPedestrianMode) {
          event.preventDefault();
          gameAudio.playCrispClick();
          handleStepCityZoom('in');
        }
        return;
      }
      if (!isExplicitlyBound && (key === '-' || key === '_')) {
        if (!isPedestrianMode) {
          event.preventDefault();
          gameAudio.playCrispClick();
          handleStepCityZoom('out');
        }
        return;
      }
      if (matchesCityAction(keybindings.city_camera_mode, ['c'])) {
        event.preventDefault();
        gameAudio.playCrispClick();
        cycleCityCameraMode();
        return;
      }
      if (matchesCityAction(keybindings.city_fullscreen)) {
        event.preventDefault();
        gameAudio.playCrispClick();
        toggleAppFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isModalBlockingHudToggle,
    isPedestrianMode,
    handleToggleTopBar,
    handleToggleWeatherInfoShortcut,
    handleRotateCameraLeft,
    handleRotateCameraRight,
    handleResetCameraAngle,
    handleCycleCityZoom,
    handleStepCityZoom,
    cycleCityCameraMode,
    toggleAppFullscreen,
    keybindings,
  ]);

  const isEditorOverlayActive = Boolean(
    isCityEditorOpen && !isAnyGlobalModalOpen && !activeCityDialogue && !isStoryCinematicActive
  );

  return (
    <>
      {!isCodexOpen && !isHudHidden && !isStoryCinematicActive && (
        <CityExplorationHud
          isTopHudVisible={isTopHudVisible}
          onToggleTopHud={() => setIsTopHudVisible((prev) => !prev)}
          isWeatherInfoOpen={isWeatherInfoOpen}
          setIsWeatherInfoOpen={setIsWeatherInfoOpen}
          cityTimeOfDay={cityTimeOfDay}
          cityCameraAngle={cityCameraAngle}
          setCityCameraAngle={setCityCameraAngle}
          onResetCameraAngle={handleResetCameraAngle}
          cityZoomLevel={cityZoomLevel}
          setCityZoomLevel={setCityZoomLevel}
          cityCameraMode={cityCameraMode}
          onCycleCameraMode={cycleCityCameraMode}
          isPedestrianMode={isPedestrianMode}
          onTogglePedestrianMode={cycleCityCameraMode}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleAppFullscreen}
          onOpenGameMenu={() => setIsGameMenuOpen(true)}
        />
      )}

      {!isCodexOpen && (
        <CityLayoutEditorOverlay
          isOpen={isEditorOverlayActive}
          onClose={() => setIsCityEditorOpen(false)}
          activeCampaignIndex={activeCampaignIndex}
          playerPos={lastCityPlayerPos}
          selectedEntity={cityEditorSelectedEntity}
          onSelectEntity={setCityEditorSelectedEntity}
          moveOnFloorClick={cityEditorMoveOnFloorClick}
          setMoveOnFloorClick={setCityEditorMoveOnFloorClick}
          snapToGrid={cityEditorSnapToGrid}
          setSnapToGrid={setCityEditorSnapToGrid}
          showAllSections={cityEditorShowAllSections}
          setShowAllSections={setCityEditorShowAllSections}
          onFocusPosition={(pos) => setLastCityPlayerPos(pos)}
        />
      )}

      {(!isCampaignLoadingActive || isCityModelsReady) && (
        <ErrorBoundary
          key={`eb_city_${citySceneRetryKey}`}
          fallbackTitle="ERROR EN EL ENTORNO 3D DE LA CIUDAD"
          fallbackMessage="El dispositivo no pudo renderizar la escena 3D de la Ciudadela."
          onError={(err) => {
            const errMsg =
              err instanceof Error
                ? err.message
                : 'No se pudo inicializar el entorno 3D de la Ciudadela.';
            setCitySceneError(errMsg);
          }}
          onResetToSafeScreen={() => {
            setCitySceneError(null);
            setIsCitySceneReady(false);
            setIsCampaignLoadingActive(false);
            setIsStoryCinematicActive(false);
            if (isStoryMode && onReturnToStoryMode) {
              onReturnToStoryMode();
            } else {
              setCurrentScreen('CAMPAIGN_HUB');
            }
          }}
        >
          <CityExplorationView
            key={`city_view_${citySceneRetryKey}`}
            playerName={playerName}
            activeCampaignIndex={activeCampaignIndex}
            isForgeUnlocked={isForgeUnlocked}
            isChampionOfCampaign={Boolean(
              campaignsProgress[activeCampaignIndex]?.completed &&
                campaignPhase !== 'ALLEY'
            )}
            completionsCount={campaignsProgress[activeCampaignIndex]?.completionsCount || 0}
            isGameMenuOpen={isGameMenuOpen}
            isCodexOpen={isCodexOpen}
            isTrophyOpen={isTrophyModalOpen}
            isSaveModalOpen={showSaveConfirmModal}
            isInspecting={Boolean(inspectedCreature)}
            pendingRewardModal={pendingRewardModal}
            isGlobalModalOpen={isAnyGlobalModalOpen}
            cityCameraAngle={cityCameraAngle}
            cityCameraResetNonce={cityCameraResetNonce}
            onRotateCameraLeft={handleRotateCameraLeft}
            onRotateCameraRight={handleRotateCameraRight}
            cityZoomLevel={cityZoomLevel}
            cityCameraMode={cityCameraMode}
            isPedestrianMode={isPedestrianMode}
            activeCityDialogue={activeCityDialogue}
            setActiveCityDialogue={setActiveCityDialogue}
            lastCityPlayerPos={lastCityPlayerPos}
            setLastCityPlayerPos={setLastCityPlayerPos}
            campaignPhase={campaignPhase}
            alleyCurrentFight={alleyCurrentFight}
            defeatedAlleyOpponents={defeatedAlleyOpponents}
            cityTimeOfDay={cityTimeOfDay}
            onStartAlleyFight={onStartAlleyFight}
            onEnterArena={onEnterArena}
            onEnterShop={onEnterShop}
            onEnterWorkshop={onEnterWorkshop}
            onEnterTavern={onEnterTavern}
            onOpenCodex={onOpenCodex}
            onOpenSpellbook={onOpenSpellbook}
            onReturnToHub={onReturnToHub}
            onEnterHouse={onEnterHouse}
            onSceneReady={handleCitySceneReady}
            onSceneError={setCitySceneError}
            isStoryMode={isStoryMode}
            storyModeData={storyModeData}
            onReturnToStoryMode={isStoryMode ? onReturnToStoryMode : undefined}
            isStoryCinematicActive={isStoryCinematicActive}
            onStoryCinematicActiveChange={setIsStoryCinematicActive}
            isCityLoadingActive={isCampaignLoadingActive}
            isHudHidden={isHudHidden}
            isEditorMode={isEditorOverlayActive}
            editorSelectedEntity={cityEditorSelectedEntity}
            onEditorSelectEntity={setCityEditorSelectedEntity}
            editorMoveOnFloorClick={cityEditorMoveOnFloorClick}
            editorSnapToGrid={cityEditorSnapToGrid}
            editorShowAllSections={cityEditorShowAllSections}
          />
        </ErrorBoundary>
      )}

      {isHudHidden && !isModalBlockingHudToggle && (
        <button
          type="button"
          onClick={() => setIsHudHidden(false)}
          className="fixed bottom-2 left-2 z-40 px-2 py-1 rounded-lg bg-[#040b1a]/85 border border-cyan-400/40 text-cyan-200 text-[9px] font-mono font-bold shadow-lg cursor-pointer hover:border-cyan-300"
          aria-label="Mostrar controles de la ciudad"
        >
          {formatKeyLabel(keybindings.city_toggle_hud)} · HUD
        </button>
      )}
    </>
  );
};
