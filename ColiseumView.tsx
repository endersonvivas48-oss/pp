import React, { useMemo } from 'react';
import { ColiseumInterior, ColiseumDialogueData } from './ColiseumInterior';
import { COLISEUM_BACKGROUNDS } from './gladiatorImageMap';
import { TypewriterDialogue } from './TypewriterDialogue';
import { ThreeSceneCleanup } from './ThreeSceneCleanup';
import { InteriorViewShell } from './InteriorViewShell';
import { virtualInput } from './virtualInput';
import { CachedImage } from './CachedImage';

const COLISEUM_CANVAS_CAMERA = {
  position: [0, 10.2, 18.5] as [number, number, number],
  lookAt: [0, 1.4, 4.3] as [number, number, number],
  fov: 45,
  near: 0.5,
  far: 90,
};

export interface ColiseumViewProps {
  playerName: string;
  campaignPhase: 'ALLEY' | 'TOURNAMENT';
  alleyFightNumber: number;
  isColiseumCleared: boolean;
  isRepeatedTournament?: boolean;
  tournamentRound?: 1 | 2 | 3;
  isModalActive: boolean;
  activeDialogue: ColiseumDialogueData | null;
  setActiveDialogue: (d: ColiseumDialogueData | null) => void;
  onStartTournamentBattle: () => void;
  onStartSurvivalColiseum: () => void;
  onOpenGladiatorDuel: () => void;
  onExitColiseum: () => void;
  onOpenGameMenu?: () => void;
}

export const ColiseumView: React.FC<ColiseumViewProps> = ({
  playerName,
  campaignPhase,
  alleyFightNumber,
  isColiseumCleared,
  isRepeatedTournament = false,
  tournamentRound = 1 as 1 | 2 | 3,
  isModalActive,
  activeDialogue,
  setActiveDialogue,
  onStartTournamentBattle,
  onStartSurvivalColiseum,
  onOpenGladiatorDuel,
  onExitColiseum,
  onOpenGameMenu,
}) => {
  const coliseumSceneContent = useMemo(
    () => (
      <>
        <ThreeSceneCleanup isSharedCanvas />
        <ColiseumInterior
          playerName={playerName}
          campaignPhase={campaignPhase}
          alleyFightNumber={alleyFightNumber}
          isColiseumCleared={isColiseumCleared}
          isRepeatedTournament={isRepeatedTournament}
          tournamentRound={tournamentRound}
          isModalActive={isModalActive}
          activeDialogue={activeDialogue}
          setActiveDialogue={setActiveDialogue}
          onStartTournamentBattle={onStartTournamentBattle}
          onStartSurvivalColiseum={onStartSurvivalColiseum}
          onOpenGladiatorDuel={onOpenGladiatorDuel}
          onExitColiseum={onExitColiseum}
        />
      </>
    ),
    [
      playerName,
      campaignPhase,
      alleyFightNumber,
      isColiseumCleared,
      isRepeatedTournament,
      tournamentRound,
      isModalActive,
      activeDialogue,
      setActiveDialogue,
      onStartTournamentBattle,
      onStartSurvivalColiseum,
      onOpenGladiatorDuel,
      onExitColiseum,
    ]
  );

  return (
    <InteriorViewShell
      sceneKey="coliseum_interior"
      camera={COLISEUM_CANVAS_CAMERA}
      sceneContent={coliseumSceneContent}
      contextLostBackground={
        <div className="absolute inset-0 pointer-events-none opacity-35">
          <CachedImage
            cacheKey="bg_coliseum_interior"
            candidateUrls={COLISEUM_BACKGROUNDS}
            alt="Fondo Coliseo Subterráneo"
            className="w-full h-full object-cover filter brightness-45 contrast-125"
            fallbackPlaceholder={<></>}
          />
        </div>
      }
      isHudVisible={!activeDialogue && !isModalActive}
      onOpenGameMenu={onOpenGameMenu}
      isDialogueOpen={Boolean(activeDialogue && !isModalActive)}
      onCloseDialogue={() => setActiveDialogue(null)}
      dialogue={
        activeDialogue && (
          <TypewriterDialogue
            speaker={activeDialogue.speaker}
            role={activeDialogue.role}
            fullText={activeDialogue.text}
            avatarIcon="🏆"
            avatarImgUrl={activeDialogue.avatarImgUrl}
            candidateAvatarUrls={activeDialogue.candidateAvatarUrls}
            color="#ef4444"
            actionText={activeDialogue.actionText}
            onAction={() => {
              virtualInput.reset();
              if (activeDialogue.action) activeDialogue.action();
            }}
            onClose={() => {
              virtualInput.reset();
              setActiveDialogue(null);
            }}
          />
        )
      }
    />
  );
};

export default ColiseumView;
