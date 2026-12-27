import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ResidentialHouseData } from './MedievalHouse';
import { HouseInteriorScene } from './HouseInteriorScene';
import { gameAudio, isAndroidDevice } from './utils';
import { ThreeSceneCleanup } from './ThreeSceneCleanup';
import { InteriorViewShell } from './InteriorViewShell';
import { virtualInput } from './virtualInput';
import { TypewriterDialogue } from './TypewriterDialogue';
import { HOUSE_TUTORIAL_LESSONS, isHouseBattleLesson } from './houseTutorialsData';
import { getInteriorNpcPortraitUrls } from './npcPortraitResolver';
import { GOLD_BOX_STYLE, GOLD_EYEBROW_COLOR, GOLD_TITLE_COLOR } from './themeTokens';

const HOUSE_CANVAS_CAMERA = {
  position: [0, 8.5, 13.0] as [number, number, number],
  lookAt: [0, 1.4, 1.3] as [number, number, number],
  fov: 46,
  near: 0.5,
  far: 90,
};

export interface HouseInteriorViewProps {
  currentVisitedHouse: ResidentialHouseData;
  playerName: string;
  isAnyGlobalModalOpen: boolean;
  isHouseDialogueOpen: boolean;
  setIsHouseDialogueOpen: (open: boolean) => void;
  completedHouseTutorials: string[];
  setCompletedHouseTutorials: React.Dispatch<React.SetStateAction<string[]>>;
  onExit: () => void;
  onStartLessonCombat: (house: ResidentialHouseData) => void;
  onUnlockAllTutorialsAchievement?: () => void;
  onOpenGameMenu?: () => void;
  triggerNotification?: (text: string, color?: string) => void;
}

export const HouseInteriorView: React.FC<HouseInteriorViewProps> = ({
  currentVisitedHouse,
  playerName,
  isAnyGlobalModalOpen,
  isHouseDialogueOpen,
  setIsHouseDialogueOpen,
  completedHouseTutorials,
  setCompletedHouseTutorials,
  onExit,
  onStartLessonCombat,
  onUnlockAllTutorialsAchievement,
  onOpenGameMenu,
  triggerNotification,
}) => {
  const assimilatedHouseIdsRef = useRef<Set<string>>(new Set(completedHouseTutorials));
  const [congratulationHouseId, setCongratulationHouseId] = useState<string | null>(null);
  useEffect(() => {
    assimilatedHouseIdsRef.current = new Set(completedHouseTutorials);
  }, [completedHouseTutorials]);
  useEffect(() => {
    if (!isHouseDialogueOpen) {
      setCongratulationHouseId(null);
    }
  }, [isHouseDialogueOpen, currentVisitedHouse.id]);

  const handleOpenHouseDialogue = useCallback(() => {
    setIsHouseDialogueOpen(true);
  }, [setIsHouseDialogueOpen]);

  const houseSceneContent = useMemo(
    () => (
      <>
        <ThreeSceneCleanup isSharedCanvas />
        <HouseInteriorScene
          house={currentVisitedHouse}
          playerName={playerName}
          isModalActive={isAnyGlobalModalOpen}
          isDialogueOpen={isHouseDialogueOpen}
          onOpenDialogue={handleOpenHouseDialogue}
          onExit={onExit}
        />
      </>
    ),
    [
      currentVisitedHouse,
      playerName,
      isAnyGlobalModalOpen,
      isHouseDialogueOpen,
      handleOpenHouseDialogue,
      onExit,
    ]
  );

  const isGarrick =
    currentVisitedHouse.id === 'house_8' ||
    currentVisitedHouse.resident.name.toLowerCase().includes('garrick');
  const residentIdKey = currentVisitedHouse.id.replace('house_', 'instructor_');
  const residentPortraits = getInteriorNpcPortraitUrls({
    id: currentVisitedHouse.id,
    name: currentVisitedHouse.resident.name,
    extraTokens: [...(isGarrick ? ['garrick_intendente', 'garrick'] : []), residentIdKey],
    extraUrls: currentVisitedHouse.resident.avatarUrl
      ? [currentVisitedHouse.resident.avatarUrl]
      : [],
  });

  const isShowingCongrats = congratulationHouseId === currentVisitedHouse.id;
  const isCompleted = completedHouseTutorials.includes(currentVisitedHouse.id);
  const isBattleLesson = !isCompleted && isHouseBattleLesson(currentVisitedHouse.id);
  const lessonDef = HOUSE_TUTORIAL_LESSONS[currentVisitedHouse.id];
  const dialogueText = isShowingCongrats
    ? lessonDef?.completionQuote ||
      `¡Felicidades, ${playerName || 'Soberano'}! Has completado la lección con éxito.`
    : currentVisitedHouse.resident.tip;
  const actionLabel = isShowingCongrats
    ? '¡GRACIAS! ➔'
    : isCompleted
    ? 'Entendido'
    : isBattleLesson
    ? '⚔️ LECCIÓN'
    : 'ASIMILAR';

  const handleHouseDialogueAction = () => {
    virtualInput.reset();
    if (isShowingCongrats) {
      setCongratulationHouseId(null);
      setIsHouseDialogueOpen(false);
      return;
    }
    if (isCompleted) {
      setIsHouseDialogueOpen(false);
      return;
    }
    if (isBattleLesson) {
      setIsHouseDialogueOpen(false);
      gameAudio.playConfirmSelect();
      onStartLessonCombat(currentVisitedHouse);
      return;
    }
    const houseId = currentVisitedHouse.id;
    if (assimilatedHouseIdsRef.current.has(houseId)) {
      setIsHouseDialogueOpen(false);
      return;
    }
    assimilatedHouseIdsRef.current.add(houseId);
    gameAudio.playVictoryFanfare();
    if (!completedHouseTutorials.includes(houseId)) {
      const nextCount = Math.min(12, completedHouseTutorials.length + 1);
      setCompletedHouseTutorials((prev) => (prev.includes(houseId) ? prev : [...prev, houseId]));
      if (onUnlockAllTutorialsAchievement && nextCount >= 12) {
        onUnlockAllTutorialsAchievement();
      }
      if (triggerNotification) {
        triggerNotification(
          `🎓 ¡Lección de ${currentVisitedHouse.resident.name} completada! (${nextCount}/12)`,
          currentVisitedHouse.resident.color
        );
      }
    }
    setCongratulationHouseId(houseId);
  };

  return (
    <InteriorViewShell
      sceneKey={`house_interior_${currentVisitedHouse.id}`}
      camera={HOUSE_CANVAS_CAMERA}
      rootClassName=""
      sceneContent={houseSceneContent}
      isHudVisible={!isAnyGlobalModalOpen && !isHouseDialogueOpen}
      onOpenGameMenu={onOpenGameMenu}
      headerLeft={
        <div
          className={`border px-4 py-2 rounded-2xl shadow-2xl pointer-events-auto ${
            isAndroidDevice() ? '' : 'backdrop-blur-md'
          }`}
          style={GOLD_BOX_STYLE}
        >
          <span
            className="text-[10px] uppercase font-mono font-bold tracking-[0.2em] block"
            style={{ color: GOLD_EYEBROW_COLOR }}
          >
            HOGAR MEDIEVAL • {currentVisitedHouse.resident.topic}
          </span>
          <h2
            className="text-xs sm:text-base font-serif font-black flex items-center gap-2"
            style={{ color: GOLD_TITLE_COLOR }}
          >
            <span>{currentVisitedHouse.resident.icon}</span>
            <span>{currentVisitedHouse.houseName}</span>
          </h2>
        </div>
      }
      isDialogueOpen={!isAnyGlobalModalOpen && isHouseDialogueOpen}
      allowBackdropClose={!isShowingCongrats}
      onCloseDialogue={() => setIsHouseDialogueOpen(false)}
      dialogueBanner={
        isShowingCongrats ? (
          <div
            className="mb-2 px-3.5 py-1 rounded-full border font-serif font-black text-xs tracking-wider shadow-lg animate-fadeIn"
            style={{
              backgroundColor: 'rgba(15, 34, 24, 0.94)',
              borderColor: 'rgba(142, 158, 102, 0.62)',
              color: '#f2ead7',
            }}
          >
            ¡LECCIÓN COMPLETADA! • Códice {Math.min(12, completedHouseTutorials.length)}/12
          </div>
        ) : undefined
      }
      dialogue={
        <TypewriterDialogue
          speaker={currentVisitedHouse.resident.name}
          role={currentVisitedHouse.resident.title}
          fullText={dialogueText}
          avatarIcon={currentVisitedHouse.resident.icon}
          candidateAvatarUrls={residentPortraits}
          color={currentVisitedHouse.resident.color}
          actionText={actionLabel}
          onAction={handleHouseDialogueAction}
          onClose={() => {
            virtualInput.reset();
            setCongratulationHouseId(null);
            setIsHouseDialogueOpen(false);
          }}
        />
      }
    />
  );
};

export default HouseInteriorView;
