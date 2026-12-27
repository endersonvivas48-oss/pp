import React, { useState, useEffect } from 'react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { getCampaignImageCandidateUrls } from './campaignImageMap';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  MenuScreenShell,
  MenuHeader,
  MenuIconRail,
  useEscapeLayer,
} from './MenuShell';

export interface CampaignProgressEntry {
  status: 'INACTIVA' | 'EN_PROGRESO' | 'PAUSADA' | 'FINALIZADA';
  phase: 'ALLEY' | 'TOURNAMENT';
  fight: number;
  defeated: string[];
  round: 1 | 2 | 3;
  completed: boolean;
  completionsCount: number;
  claimedReward: boolean;
  campaignLosses: number;
  lastSavedTimestamp?: number;
}

export interface CampaignSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCampaignIndex: number;
  setSelectedCampaignIndex: (idx: number) => void;
  unlockedCampaigns: number[];
  activeCampaignIndex: number;
  campaignsProgress: Record<number, CampaignProgressEntry>;
  isTournamentInProgress?: boolean;
  onLaunchCampaign: (indexToLaunch?: number, restartForce?: boolean) => void;
  onShowLockedAlert: (modalData: {
    campaignTitle: string;
    description: string;
    requirement: string;
    accentColor: string;
  }) => void;
}

export const CampaignSelectorModal: React.FC<CampaignSelectorModalProps> = ({
  isOpen,
  onClose,
  selectedCampaignIndex,
  setSelectedCampaignIndex,
  unlockedCampaigns,
  activeCampaignIndex,
  campaignsProgress,
  isTournamentInProgress = false,
  onLaunchCampaign,
  onShowLockedAlert,
}) => {
  const [confirmRestartIdx, setConfirmRestartIdx] = useState<number | null>(null);
  const isCompact = useCompactViewport(500, 640);

  useEffect(() => {
    setConfirmRestartIdx(null);
  }, [isOpen, selectedCampaignIndex]);

  const handleClose = () => {
    setConfirmRestartIdx(null);
    onClose();
  };

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      handleClose();
    },
  });

  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  if (!isOpen) return null;

  const campaignMetaList = [
    {
      idx: 0,
      num: 1,
      title: 'El Camino al Torneo',
      badge: 'OFICIAL',
      accent: '#f59e0b',
      sub: 'El torneo del legado por la corona suprema',
      desc: 'Supera 12 duelos en las callejuelas para clasificar y conquistar el Torneo de 8 Gladiadores.',
      reward: 'Corona del Alba, +6 HP y Dados Épicos',
      phaseInfo: '12 Callejuela • 3 Torneo',
    },
    {
      idx: 1,
      num: 2,
      title: 'Señores del Calabozo',
      badge: 'NIVEL MEDIO',
      accent: '#c084fc',
      sub: 'Profundidades abisales y trampas',
      desc: 'Enfrenta 12 guardianes con muros tácticos, veneno y el Torneo Élite de los 8 Señores.',
      reward: '+8 HP Máx, Orbe de Adamantio y Ranura Extra',
      phaseInfo: '12 Guardianes • 3 Torneo Élite',
    },
    {
      idx: 2,
      num: 3,
      title: 'Torneíllo del Recluta',
      badge: 'DIDÁCTICO',
      accent: '#34d399',
      sub: 'Camino didáctico de perfeccionamiento',
      desc: '12 combates accesibles de práctica y Torneo de Aficionados del Gran Maestro de la Arena.',
      reward: '+5 HP Máx, 500 Oro y Dado Raro Santificado',
      phaseInfo: '12 Práctica • 3 Aficionados',
    },
    {
      idx: 3,
      num: 4,
      title: 'Trono de las Sombras',
      badge: 'MODO MAESTRO',
      accent: '#f43f5e',
      sub: unlockedCampaigns.includes(3)
        ? 'Máxima dificultad y acceso a la Gran Forja'
        : 'El desafío definitivo de máxima dificultad',
      desc: 'La Purga de los Caídos (12 estrategas oscuros) y el Torneo Supremo de los 8 Emperadores.',
      reward: unlockedCampaigns.includes(3)
        ? '+12 HP Máx, Corona del Abismo y Fragua'
        : '+12 HP Máx, Dado Divino y Corona del Abismo',
      phaseInfo: '12 Purga • 3 Emperadores',
    },
  ];

  const selectedMeta = campaignMetaList[selectedCampaignIndex] || campaignMetaList[0];
  const selectedProg = campaignsProgress[selectedCampaignIndex];
  const isSelectedUnlocked = unlockedCampaigns.includes(selectedCampaignIndex);
  const isSelectedCompleted = Boolean(selectedProg?.completed);

  // URLs dinámicas de la campaña seleccionada
  const selectedCampCandidates = getCampaignImageCandidateUrls(selectedCampaignIndex);

  const getCampaignProgressSummary = (prog?: CampaignProgressEntry) => {
    if (!prog) return { label: 'Sin Iniciar', detail: 'Combate 1', status: 'INACTIVA' };
    if (prog.completed) {
      return {
        label: `¡Conquistada! (${prog.completionsCount || 1}★)`,
        detail: 'Torneo Finalizado con Éxito',
        status: 'FINALIZADA',
      };
    }
    if (prog.phase === 'TOURNAMENT') {
      const roundName = prog.round === 3 ? 'Final' : prog.round === 2 ? 'Semifinales' : 'Cuartos de final';
      return {
        label: `Gran Torneo (${roundName})`,
        detail: `Ronda ${prog.round}/3 en la Arena`,
        status: 'EN_PROGRESO',
      };
    }
    const fight = prog.fight || 1;
    const defeatedCount = prog.defeated?.length || 0;
    return {
      label: `Callejuela (${fight}/12)`,
      detail: `${defeatedCount} rivales derrotados`,
      status: fight > 1 || defeatedCount > 0 ? 'EN_PROGRESO' : 'INACTIVA',
    };
  };

  const handleLaunchOrAlert = (idx: number, restart = false) => {
    const isUnlocked = unlockedCampaigns.includes(idx);
    const meta = campaignMetaList[idx] || campaignMetaList[0];
    if (isTournamentInProgress && (idx !== activeCampaignIndex || restart)) {
      gameAudio.playErrorBuzz();
      onLaunchCampaign(idx, restart);
      return;
    }
    if (isUnlocked) {
      gameAudio.playConfirmSelect();
      onLaunchCampaign(idx, restart);
    } else {
      gameAudio.playErrorBuzz();
      onShowLockedAlert({
        campaignTitle: `Campaña ${meta.num}: ${meta.title}`,
        description: meta.sub,
        requirement:
          idx === 3
            ? 'Debes coronarte Campeón Supremo en las Campañas 1, 2 y 3 para romper el sello del Trono.'
            : idx === 2
            ? 'Debes conquistar la Campaña 1 o resistir 20 combates en las Callejuelas.'
            : 'Debes conquistar la Campaña 1 (El Camino al Torneo) para desbloquear este desafío.',
        accentColor: meta.accent,
      });
    }
  };

  const handleIconClick = (idx: number) => {
    if (selectedCampaignIndex === idx) {
      handleLaunchOrAlert(idx);
    } else {
      setConfirmRestartIdx(null);
      setSelectedCampaignIndex(idx);
      gameAudio.playCrispClick();
    }
  };

  const currentSummary = getCampaignProgressSummary(selectedProg);
  const hasExistingProgress = Boolean(
    selectedProg &&
      (selectedProg.fight > 1 ||
        (selectedProg.defeated && selectedProg.defeated.length > 0) ||
        selectedProg.phase === 'TOURNAMENT' ||
        selectedProg.completed)
  );
  const isSwitchBlockedByTournament =
    isTournamentInProgress && selectedCampaignIndex !== activeCampaignIndex;
  const isRestartBlockedByTournament = isTournamentInProgress;

  const goldBoxStyle: React.CSSProperties = {
    backgroundColor: 'rgba(10, 16, 30, 0.86)',
    borderColor: 'rgba(217, 168, 72, 0.45)',
    boxShadow:
      '0 14px 36px rgba(2, 6, 23, 0.82), 0 0 18px rgba(212, 154, 58, 0.12), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
  };

  return (
    <MenuScreenShell
      positioning="fixed"
      zIndexClass="z-[150]"
      onBackdropClick={handleClose}
      veilClassName=""
      vignetteClassName=""
      background={
        <CachedImage
          key={`camp_bg_full_${selectedCampaignIndex}`}
          cacheKey={`camp_bg_${selectedCampaignIndex}`}
          candidateUrls={selectedCampCandidates}
          alt={`Fondo Campaña ${selectedMeta.num}`}
          className="w-full h-full object-cover scale-100 transition-all duration-500 animate-fadeIn pointer-events-none select-none"
        />
      }
    >
      <MenuHeader
        eyebrow="MODO RÁPIDO • GUARDADO INDIVIDUAL DE CAMPAÑAS"
        eyebrowColor="rgba(232, 214, 174, 0.85)"
        eyebrowExtra={
          <span
            className="text-[9.5px] px-2.5 py-0.5 rounded-full font-mono font-bold bg-[#050b18]/92 text-amber-200/90 border whitespace-nowrap"
            style={{ borderColor: 'rgba(217, 168, 72, 0.42)' }}
          >
            Ranura {selectedMeta.num} Aislada
          </span>
        }
        title={`CAMPAÑA ${selectedMeta.num}: ${selectedMeta.title}`}
        titleColor="#f0c05a"
        boxed
        boxBorderClass="border-amber-400/45"
        boxStyle={goldBoxStyle}
        onBack={handleClose}
        backButtonProps={{
          variant: 'pill',
          tone: 'gold',
          label: 'VOLVER',
          ariaLabel: 'Volver',
        }}
        stopPropagation
      />

      <MenuIconRail
        items={campaignMetaList.map((item) => {
          const isUnlocked = unlockedCampaigns.includes(item.idx);
          const prog = campaignsProgress[item.idx];
          return {
            id: item.idx,
            title: item.title,
            color: item.accent,
            cacheKey: `camp_icon_banner_${item.idx}`,
            candidateUrls: getCampaignImageCandidateUrls(item.idx),
            locked: !isUnlocked,
            badgeText:
              isUnlocked && (prog?.completed || (prog?.completionsCount || 0) > 0)
                ? `★ ${prog?.completionsCount || 1}`
                : undefined,
          };
        })}
        activeId={selectedCampaignIndex}
        isCompact={isCompact}
        variant="cover"
        theme="gold"
        showActiveRing
        desktopSizeStyle={{ width: 'clamp(46px, 13vh, 80px)', height: 'clamp(46px, 13vh, 80px)' }}
        onSelect={(id) => handleIconClick(Number(id))}
        onHoverSelect={(id) => {
          const idx = Number(id);
          setConfirmRestartIdx(null);
          setSelectedCampaignIndex(idx);
          gameAudio.playCrispClick();
        }}
      />

      {/* PIE DE PANTALLA: PANEL DE PROGRESO INDIVIDUAL Y CONTROLES DE CONTINUAR / REINICIAR */}
      <div
        className="relative z-10 w-full max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3 pb-2.5 sm:pb-3 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tarjeta de estado de avance individual */}
        <div
          className={`flex-1 w-full max-w-xl px-4 sm:px-5 py-3 rounded-2xl border ${blurMd} text-left animate-fadeIn flex flex-col`}
          style={goldBoxStyle}
        >
          <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 pb-2 mb-2">
            <span className="text-xs sm:text-sm font-serif font-black text-[#f0c05a] tracking-wide">
              {selectedMeta.title}
            </span>
            <span
              className="text-[10px] font-mono px-2.5 py-0.5 rounded-full font-bold border whitespace-nowrap inline-flex items-center gap-1"
              style={
                isSelectedCompleted
                  ? {
                      backgroundColor: 'rgba(6, 78, 59, 0.78)',
                      borderColor: 'rgba(52, 211, 153, 0.6)',
                      color: '#86efac',
                    }
                  : isSelectedUnlocked
                  ? {
                      backgroundColor: 'rgba(5, 11, 24, 0.92)',
                      borderColor: 'rgba(217, 168, 72, 0.45)',
                      color: '#efe6d4',
                    }
                  : {
                      backgroundColor: 'rgba(69, 10, 10, 0.78)',
                      borderColor: 'rgba(248, 113, 113, 0.48)',
                      color: '#fca5a5',
                    }
              }
            >
              {isSelectedUnlocked ? (
                <span>{currentSummary.label}</span>
              ) : (
                <>
                  <span>Bloqueada</span>
                  <span aria-hidden="true">🔒</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono">
            <span className="text-[#ded2bc]">Avance Guardado:</span>
            <strong className="text-[#f0c05a] font-bold">
              {isSelectedUnlocked ? currentSummary.detail : 'Requiere desbloqueo'}
            </strong>
          </div>

          <div className="text-[11px] text-[#ded2bc] font-sans mt-1 leading-snug">
            Recompensa:{' '}
            <span className="text-[#f3cc73] font-medium">{selectedMeta.reward}</span>
          </div>

          {(isSelectedCompleted || (selectedProg?.completionsCount || 0) > 0) && (
            <div className="text-[10.5px] text-amber-200/85 font-sans mt-1.5 leading-snug">
              Repetición de Torneo: Cuartos y Semifinales otorgan EXP (0 Oro) hasta ganar la Gran Final (+1000 Oro).
            </div>
          )}

          {isTournamentInProgress && (
            <div className="text-[10.5px] text-rose-300 font-sans font-bold mt-1.5 leading-snug">
              🔒 Torneo en curso en Campaña {activeCampaignIndex + 1}: concluye la Gran Final o resuelve el torneo antes de cambiar o reiniciar campaña.
            </div>
          )}
        </div>

        {/* BOTONES DE ACCIÓN: CONTINUAR / REANUDAR Y REINICIAR INDIVIDUAL */}
        <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto justify-end">
          {/* Botón de Reiniciar Campaña individual (si ya tiene avance o fue completada) */}
          {isSelectedUnlocked && hasExistingProgress && (
            <button
              type="button"
              disabled={isRestartBlockedByTournament}
              onClick={() => {
                if (isRestartBlockedByTournament) {
                  gameAudio.playErrorBuzz();
                  return;
                }
                if (confirmRestartIdx === selectedCampaignIndex) {
                  setConfirmRestartIdx(null);
                  handleLaunchOrAlert(selectedCampaignIndex, true);
                } else {
                  setConfirmRestartIdx(selectedCampaignIndex);
                  gameAudio.playCrispClick();
                }
              }}
              className={`flex items-center gap-1.5 py-2.5 px-4 rounded-xl border transition-all duration-200 transform ${blurMd} shadow-lg text-xs font-serif font-bold tracking-wider ${
                isRestartBlockedByTournament
                  ? 'bg-[#070e1c]/75 border-slate-700 text-slate-500 cursor-not-allowed opacity-60'
                  : 'bg-[#040b1a]/92 border-amber-400/42 hover:border-amber-300/85 text-[#e8dcc4] hover:text-[#fff6e0] hover:bg-[#0b1830]/95 hover:shadow-[0_0_16px_rgba(212,154,58,0.22)] active:scale-95 cursor-pointer'
              }`}
            >
              <span>{isRestartBlockedByTournament ? '🔒' : '↺'}</span>
              <span>{confirmRestartIdx === selectedCampaignIndex ? '¿Confirmar Reinicio?' : 'Reiniciar'}</span>
            </button>
          )}

          {/* Botón Principal: Continuar o Iniciar (dorado/ámbar cálido con texto oscuro) */}
          <button
            type="button"
            disabled={isSwitchBlockedByTournament}
            onClick={() => handleLaunchOrAlert(selectedCampaignIndex, false)}
            className={`flex items-center justify-center gap-2 py-2.5 sm:py-3 px-6 sm:px-8 rounded-xl border transition-all duration-200 transform ${
              isSwitchBlockedByTournament
                ? 'cursor-not-allowed opacity-60 bg-[#0a1222]/90 border-slate-700'
                : isSelectedUnlocked
                ? 'active:scale-95 cursor-pointer bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 border-[#f6dfa2] shadow-[0_10px_28px_rgba(2,6,23,0.78),0_0_24px_rgba(218,162,64,0.34),inset_0_1px_0_rgba(255,248,220,0.48)] hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_30px_rgba(235,191,96,0.48),inset_0_1px_0_rgba(255,248,220,0.58)]'
                : 'active:scale-95 cursor-pointer bg-[#040b1a]/92 border-amber-400/30 hover:border-amber-400/55 shadow-[0_8px_20px_rgba(2,6,23,0.75)]'
            } ${blurMd}`}
          >
            <span
              className={`text-xs sm:text-sm font-black font-serif tracking-[0.14em] uppercase whitespace-nowrap ${
                isSelectedUnlocked && !isSwitchBlockedByTournament ? 'text-[#090d16]' : 'text-[#c9bda8]'
              }`}
            >
              {isSwitchBlockedByTournament
                ? 'TORNEO EN CURSO 🔒'
                : isSelectedUnlocked
                ? hasExistingProgress
                  ? `CONTINUAR CAMPAÑA ${selectedMeta.num}`
                  : `INICIAR CAMPAÑA ${selectedMeta.num}`
                : 'CAMPAÑA BLOQUEADA 🔒'}
            </span>
          </button>
        </div>
      </div>
    </MenuScreenShell>
  );
};

export default CampaignSelectorModal;
