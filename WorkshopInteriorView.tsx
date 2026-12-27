import React, { useCallback, useMemo } from 'react';
import { WorkshopInterior, WorkshopDialogueData } from './WorkshopInterior';
import { TypewriterDialogue } from './TypewriterDialogue';
import { ThreeSceneCleanup } from './ThreeSceneCleanup';
import { InteriorViewShell } from './InteriorViewShell';
import { virtualInput } from './virtualInput';

const WORKSHOP_CANVAS_CAMERA = {
  position: [0, 9.5, 17.5] as [number, number, number],
  lookAt: [0, 1.3, 3.5] as [number, number, number],
  fov: 45,
  near: 0.5,
  far: 90,
};

export interface WorkshopInteriorViewProps {
  playerName: string;
  isForgeUnlocked: boolean;
  isModalActive: boolean;
  workshopActiveDialogue: WorkshopDialogueData | null;
  setWorkshopActiveDialogue?: (d: WorkshopDialogueData | null) => void;
  setActiveDialogue?: (d: WorkshopDialogueData | null) => void;
  onOpenWorkshopCatalog: () => void;
  onOpenForgeCatalog: () => void;
  onExitWorkshop: () => void;
  onOpenGameMenu?: () => void;
}

export const WorkshopInteriorView: React.FC<WorkshopInteriorViewProps> = ({
  playerName,
  isForgeUnlocked,
  isModalActive,
  workshopActiveDialogue,
  setWorkshopActiveDialogue,
  setActiveDialogue,
  onOpenWorkshopCatalog,
  onOpenForgeCatalog,
  onExitWorkshop,
  onOpenGameMenu,
}) => {
  const setDialogue = useCallback(
    (d: WorkshopDialogueData | null) => {
      if (setWorkshopActiveDialogue) {
        setWorkshopActiveDialogue(d);
      } else if (setActiveDialogue) {
        setActiveDialogue(d);
      }
    },
    [setWorkshopActiveDialogue, setActiveDialogue]
  );

  const workshopSceneContent = useMemo(
    () => (
      <>
        <ThreeSceneCleanup isSharedCanvas />
        <WorkshopInterior
          playerName={playerName}
          isForgeUnlocked={isForgeUnlocked}
          isModalActive={isModalActive}
          activeDialogue={workshopActiveDialogue}
          setActiveDialogue={setDialogue}
          onOpenWorkshopCatalog={onOpenWorkshopCatalog}
          onOpenForgeCatalog={onOpenForgeCatalog}
          onExitWorkshop={onExitWorkshop}
        />
      </>
    ),
    [
      playerName,
      isForgeUnlocked,
      isModalActive,
      workshopActiveDialogue,
      setDialogue,
      onOpenWorkshopCatalog,
      onOpenForgeCatalog,
      onExitWorkshop,
    ]
  );

  return (
    <InteriorViewShell
      sceneKey="workshop_interior"
      camera={WORKSHOP_CANVAS_CAMERA}
      sceneContent={workshopSceneContent}
      isHudVisible={!workshopActiveDialogue && !isModalActive}
      onOpenGameMenu={onOpenGameMenu}
      isDialogueOpen={Boolean(workshopActiveDialogue && !isModalActive)}
      onCloseDialogue={() => setDialogue(null)}
      dialogue={
        workshopActiveDialogue && (
          <TypewriterDialogue
            speaker={workshopActiveDialogue.speaker}
            role={workshopActiveDialogue.role}
            fullText={workshopActiveDialogue.text}
            avatarIcon="🔨"
            avatarImgUrl={workshopActiveDialogue.avatarImgUrl}
            candidateAvatarUrls={workshopActiveDialogue.candidateAvatarUrls}
            color="#f97316"
            actionText={workshopActiveDialogue.actionText}
            onAction={() => {
              virtualInput.reset();
              if (workshopActiveDialogue.action) workshopActiveDialogue.action();
            }}
            secondaryActionText={workshopActiveDialogue.secondaryActionText}
            onSecondaryAction={
              workshopActiveDialogue.secondaryAction
                ? () => {
                    virtualInput.reset();
                    workshopActiveDialogue.secondaryAction?.();
                  }
                : undefined
            }
            onClose={() => {
              virtualInput.reset();
              setDialogue(null);
            }}
          />
        )
      }
    />
  );
};

export default WorkshopInteriorView;
