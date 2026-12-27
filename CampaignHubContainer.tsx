import React from 'react';
import { gameAudio } from './utils';
import { CampaignHubView } from './CampaignHubView';
import { AppScreen } from './classicAchievementsData';

export interface CampaignHubContainerProps {
  isUnresolvedTournament: boolean;
  hasStartedAnyCampaign: boolean;
  hasEnteredCampaignSession: boolean;
  isForgeUnlocked: boolean;
  isKeyboardNavigationBlocked: boolean;
  checkDeckComplete: (destinationName?: string) => boolean;
  triggerBattleMessage: (text: string, color?: string) => void;
  saveProgress: () => void;
  onResumeCampaignCity: () => void;
  setCurrentScreen: React.Dispatch<React.SetStateAction<AppScreen>>;
  setShowReturnTitleConfirmModal: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCampaignSelectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsColiseumDifficultyModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGameMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSurvivalOriginScreen: React.Dispatch<
    React.SetStateAction<'CAMPAIGN_HUB' | 'COLISEUM_INTERIOR'>
  >;
  setPreviousScreenBeforeWorkshop: React.Dispatch<
    React.SetStateAction<'CAMPAIGN_HUB' | 'CITY_EXPLORATION' | 'WORKSHOP_INTERIOR'>
  >;
  setPreviousScreenBeforeShop: React.Dispatch<
    React.SetStateAction<'CAMPAIGN_HUB' | 'CITY_EXPLORATION' | 'SHOP_INTERIOR' | 'SPELLBOOK'>
  >;
  setPreviousScreenBeforeSpellbook: React.Dispatch<
    React.SetStateAction<'CAMPAIGN_HUB' | 'CITY_EXPLORATION' | 'TAVERN_INTERIOR'>
  >;
  setPreviousScreenBeforeForge: React.Dispatch<
    React.SetStateAction<'CAMPAIGN_HUB' | 'CITY_EXPLORATION' | 'WORKSHOP_INTERIOR'>
  >;
}

export const CampaignHubContainer: React.FC<CampaignHubContainerProps> = ({
  isUnresolvedTournament,
  hasStartedAnyCampaign,
  hasEnteredCampaignSession,
  isForgeUnlocked,
  isKeyboardNavigationBlocked,
  checkDeckComplete,
  triggerBattleMessage,
  saveProgress,
  onResumeCampaignCity,
  setCurrentScreen,
  setShowReturnTitleConfirmModal,
  setIsCampaignSelectorOpen,
  setIsColiseumDifficultyModalOpen,
  setIsGameMenuOpen,
  setSurvivalOriginScreen,
  setPreviousScreenBeforeWorkshop,
  setPreviousScreenBeforeShop,
  setPreviousScreenBeforeSpellbook,
  setPreviousScreenBeforeForge,
}) => {
  return (
    <CampaignHubView
      onReturnToTitle={() => setShowReturnTitleConfirmModal(true)}
      onEnterCity={onResumeCampaignCity}
      onOpenCampaigns={() => {
        setIsCampaignSelectorOpen(true);
      }}
      onOpenStoryMode={() => {
        setCurrentScreen('STORY_MODE');
      }}
      onOpenColiseum={() => {
        if (isUnresolvedTournament) {
          gameAudio.playErrorBuzz();
          triggerBattleMessage(
            '⚠️ ¡Torneo en curso sin resolver! Concluye el Gran Torneo antes de entrar al Coliseo Infinito.',
            '#ef4444'
          );
          return;
        }
        if (!checkDeckComplete('entrar al Coliseo')) return;
        setSurvivalOriginScreen('CAMPAIGN_HUB');
        setIsColiseumDifficultyModalOpen(true);
      }}
      onOpenWorkshop={() => {
        setPreviousScreenBeforeWorkshop('CAMPAIGN_HUB');
        setCurrentScreen('WORKSHOP');
      }}
      onOpenShop={() => {
        setPreviousScreenBeforeShop('CAMPAIGN_HUB');
        setCurrentScreen('SHOP');
      }}
      onOpenCodex={() => setCurrentScreen('CODEX_BOOK')}
      onOpenSpellbook={() => {
        setPreviousScreenBeforeSpellbook('CAMPAIGN_HUB');
        setCurrentScreen('SPELLBOOK');
      }}
      onOpenGameMenu={() => setIsGameMenuOpen(true)}
      onSaveGame={saveProgress}
      hasStartedAnyCampaign={hasStartedAnyCampaign}
      hasEnteredCampaignSession={hasEnteredCampaignSession}
      isForgeUnlocked={isForgeUnlocked}
      isKeyboardNavigationBlocked={isKeyboardNavigationBlocked}
      onOpenForge={() => {
        setPreviousScreenBeforeForge('CAMPAIGN_HUB');
        setCurrentScreen('FORGE');
      }}
    />
  );
};
