import React, { useState, useEffect, useRef } from 'react';
import { gameAudio, isAndroidDevice, useViewportMetrics } from './utils';
import { getTrophyBadgeCandidateUrls, getTrophyBackgroundCandidateUrls } from './trophyImageMap';
import { CachedImage } from './CachedImage';
import { ESCAPE_PRIORITY, useEscapeLayer } from './MenuShell';

export interface Achievement {
  id: string;
  name: string;
  desc?: string;
  description?: string;
  icon: string;
  category?: 'COMBAT' | 'CAMPAIGN' | 'COLISEUM' | 'FORGE' | 'SPELLS' | string;
  isUnlocked: boolean;
  isClaimed: boolean;
  rewardType: string;
  rewardAmount: number;
  rewardGold?: number;
  rewardLabel?: string;
  rewardDieId?: string;
  rewardSpellId?: string;
  requiresCampaign4?: boolean;
  progress?: number;
  maxProgress?: number;
}

export type Trophy = Achievement;

export type TrophyFilterCategory = 'ALL' | 'CONTRACTS' | 'COMBAT' | 'CAMPAIGN' | 'COLISEUM' | 'FORGE' | 'SPELLS';

function getTrophyCategoryLabel(category: string | undefined, isCampaign4Unlocked: boolean): string {
  switch (category) {
    case 'CONTRACTS':
      return 'CONTRATOS';
    case 'COMBAT':
      return 'COMBATE';
    case 'COLISEUM':
      return 'COLISEO';
    case 'CAMPAIGN':
      return 'CAMPAÑAS';
    case 'FORGE':
      return isCampaign4Unlocked ? 'FORJA Y DADOS' : 'DADOS Y ORBES';
    case 'SPELLS':
      return 'GRIMORIO';
    default:
      return category || 'GENERAL';
  }
}

interface TrophyModalProps {
  isOpen: boolean;
  onClose: () => void;
  trophies?: Achievement[];
  achievements?: Achievement[];
  onClaimReward?: (achievementId: string) => void;
  onOpenTieredModal?: () => void;
  activeCategory?: TrophyFilterCategory;
  setActiveCategory?: (category: TrophyFilterCategory) => void;
  isCampaign4Unlocked?: boolean;
  fontSize?: number;
}

// Componente para la insignia individual de cada logro con visibilidad nítida y ajuste perfecto
function TrophyBadgeImage({
  trophy,
  isUnlocked,
  className = '',
}: {
  trophy: Achievement;
  isUnlocked: boolean;
  className?: string;
}) {
  const cacheKey = `trophy_${trophy.id}`;
  const candidateUrls = getTrophyBadgeCandidateUrls(trophy.id);

  return (
    <CachedImage
      cacheKey={cacheKey}
      candidateUrls={candidateUrls}
      alt={trophy.name}
      fallbackPlaceholder={
        <span className={`text-2xl select-none ${isUnlocked ? 'opacity-100' : 'opacity-45 grayscale'}`}>
          🏆
        </span>
      }
      className={`w-full h-full object-contain filter ${
        isUnlocked
          ? 'brightness-110 contrast-112 drop-shadow-[0_0_10px_rgba(245,158,11,0.48)] group-hover:scale-105 transition-transform duration-300'
          : 'opacity-90 group-hover:opacity-100 transition-opacity'
      } ${className}`}
      style={
        isUnlocked
          ? undefined
          : {
              filter: 'grayscale(0.55) brightness(1.18) contrast(1.16) saturate(0.72)',
            }
      }
    />
  );
}

// Componente de fondo de pantalla completa con soporte de caché persistente
function FullscreenTrophyBackground() {
  const cacheKey = 'bg_trophy';
  const candidateUrls = getTrophyBackgroundCandidateUrls();

  return (
    <CachedImage
      cacheKey={cacheKey}
      candidateUrls={candidateUrls}
      alt="Fondo Salón de Trofeos"
      className="fixed inset-0 w-full h-[100dvh] object-cover object-center filter brightness-90 contrast-105 pointer-events-none select-none z-0"
      fallbackPlaceholder={<div className="fixed inset-0 w-full h-[100dvh] bg-slate-950 z-0" />}
    />
  );
}

export const TrophyModal: React.FC<TrophyModalProps> = ({
  isOpen,
  onClose,
  trophies: propTrophies,
  achievements: propAchievements,
  onClaimReward,
  onOpenTieredModal,
  activeCategory: externalCategory,
  setActiveCategory: setExternalCategory,
  isCampaign4Unlocked = false,
  fontSize = 12,
}) => {
  const [localCategory, setLocalCategory] = useState<TrophyFilterCategory>('ALL');
  const [inspectedTrophyId, setInspectedTrophyId] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEscapeLayer({
    enabled: isOpen && inspectedTrophyId !== null,
    priority: ESCAPE_PRIORITY.MODAL_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setInspectedTrophyId(null);
    },
  });

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL + 1,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setInspectedTrophyId(null);
      onCloseRef.current();
    },
  });

  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const { height: viewportHeight } = useViewportMetrics();
  const isShortViewport = viewportHeight < 540;

  useEffect(() => {
    if (!isOpen) {
      setInspectedTrophyId(null);
    }
  }, [isOpen]);

  const handleCloseModal = () => {
    setInspectedTrophyId(null);
    onClose();
  };

  if (!isOpen) return null;

  const rawList = Array.isArray(propTrophies)
    ? propTrophies
    : Array.isArray(propAchievements)
    ? propAchievements
    : [];

  // Filtrar logros secretos que requieren Campaña 4 si esta aún no está desbloqueada
  const trophyList = isCampaign4Unlocked
    ? rawList
    : rawList.filter((t) => !t.requiresCampaign4);

  const inspectedTrophy = inspectedTrophyId
    ? trophyList.find((t) => t.id === inspectedTrophyId) || null
    : null;

  const selectedCategory = (externalCategory as TrophyFilterCategory) || localCategory;
  const setSelectedCategory = (cat: TrophyFilterCategory) => {
    setLocalCategory(cat);
    if (setExternalCategory) {
      setExternalCategory(cat);
    }
  };

  const unlockedCount = trophyList.filter((t) => t.isUnlocked).length;
  const totalCount = trophyList.length;
  const percentage = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  // Filtrado por categoría
  const categoryFiltered = trophyList.filter((trophy) => {
    if (selectedCategory === 'ALL') return true;
    return trophy.category === selectedCategory;
  });

  // ORDENAR:
  // 1º: Logros desbloqueados con recompensa pendiente de reclamar (isUnlocked && !isClaimed) -> Primero en la lista
  // 2º: Logros aún en progreso o pendientes de desbloquear (!isUnlocked) -> En el medio
  // 3º: Logros aceptados / reclamados (isClaimed) -> AL FINAL DE LA LISTA
  const getTrophyPriority = (trophy: Achievement) => {
    if (trophy.isUnlocked && !trophy.isClaimed) return 0; // Primero: listos para reclamar
    if (!trophy.isClaimed) return 1; // Segundo: pendientes de desbloquear
    return 2; // Al final: ya aceptados/reclamados
  };

  const filteredTrophies = [...categoryFiltered].sort((a, b) => {
    const priorityA = getTrophyPriority(a);
    const priorityB = getTrophyPriority(b);
    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }

    // Para los pendientes de desbloquear, ordenar primero los que tienen mayor progreso porcentual
    if (priorityA === 1) {
      const aPct = a.maxProgress ? (a.progress || 0) / a.maxProgress : 0;
      const bPct = b.maxProgress ? (b.progress || 0) / b.maxProgress : 0;
      if (bPct !== aPct) return bPct - aPct;
    }

    return a.name.localeCompare(b.name);
  });

  return (
    <div
      className="fixed inset-0 w-full h-[100dvh] bg-[#020617] z-[120] overflow-y-auto touch-pan-y p-2 sm:p-4 md:p-6 flex flex-col items-center justify-start sm:justify-center [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {/* 1. IMAGEN DE FONDO OCUPANDO EL 100% DE LA PANTALLA */}
      <FullscreenTrophyBackground />

      {/* 2. VELO ATMOSFÉRICO OSCURO CÁLIDO */}
      <div className="fixed inset-0 w-full h-[100dvh] bg-gradient-to-tr from-[#020617]/88 via-[#070f20]/50 to-[#1f160a]/25 pointer-events-none z-[1]" />

      <style>{`
        .pg-trophy-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(212, 154, 58, 0.5) rgba(7, 19, 41, 0.4);
        }
        .pg-trophy-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .pg-trophy-scroll::-webkit-scrollbar-track {
          background: rgba(7, 19, 41, 0.45);
          border-radius: 9999px;
        }
        .pg-trophy-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(224, 176, 82, 0.65), rgba(182, 125, 39, 0.55));
          border-radius: 9999px;
        }
        .pg-trophy-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(235, 191, 96, 0.8);
        }
      `}</style>

      {/* 3. VISTA PRINCIPAL */}
      {!inspectedTrophy && (
        <div
          className={`m-auto max-w-5xl w-full bg-[#040b1a]/92 border border-amber-400/40 rounded-2xl p-3 sm:p-4 md:p-5 shadow-[0_0_55px_rgba(2,6,23,0.95),0_0_24px_rgba(212,154,58,0.14)] ${blurMd} text-center flex flex-col items-stretch ${
            isShortViewport
              ? 'max-h-[94dvh] overflow-y-auto touch-pan-y pg-trophy-scroll'
              : 'max-h-[92dvh] overflow-hidden'
          } pointer-events-auto relative z-10`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* CABECERA */}
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mb-2.5 pb-2.5 border-b border-amber-500/20 shrink-0 relative z-10">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="text-left min-w-0">
                <span className="text-[9px] font-mono font-bold tracking-[0.2em] text-amber-300/80 uppercase block">
                  HAZAÑAS DEL REINO
                </span>
                <h3 className="text-sm sm:text-base md:text-lg font-black font-serif tracking-wider text-white drop-shadow leading-tight">
                  SALÓN DE LOGROS Y TROFEOS
                </h3>
                {!isShortViewport && (
                  <p className="text-[10px] sm:text-xs text-slate-300 font-sans leading-snug mt-0.5">
                    {isCampaign4Unlocked
                      ? 'Colecciona medallas legendarias demostrando tu maestría en batalla, torneos y forja'
                      : 'Colecciona medallas legendarias demostrando tu maestría en batalla, torneos y dados'}
                  </p>
                )}
              </div>
            </div>

            {/* BARRA DE PROGRESO GLOBAL, AVANZADOS Y BOTÓN ÚNICO DE SALIDA */}
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
              <div className="flex items-center gap-2 bg-[#071329]/90 px-2.5 py-1.5 rounded-xl border border-amber-400/35 shadow">
                <div className="text-left leading-tight">
                  <span className="text-[9px] text-slate-300/85 block font-serif">Progreso</span>
                  <span className="font-mono font-black text-amber-300 text-[11px] sm:text-xs whitespace-nowrap">
                    {unlockedCount} / {totalCount} ({percentage}%)
                  </span>
                </div>
                <div className="w-14 sm:w-20 h-2 bg-[#040b1a] rounded-lg border border-amber-500/25 overflow-hidden shrink-0">
                  <div
                    className="h-full bg-gradient-to-r from-[#b8822a] to-[#e6b655] rounded-md transition-all duration-500"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>

              {onOpenTieredModal && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenTieredModal();
                  }}
                  className="py-1.5 px-3 sm:py-2 sm:px-3.5 rounded-xl bg-[#071329]/92 hover:bg-amber-950/35 text-amber-200 hover:text-amber-100 border border-amber-400/50 hover:border-amber-300/85 font-serif font-bold text-[11px] sm:text-xs tracking-wider shadow transition transform active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>AVANZADOS</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  handleCloseModal();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full border border-amber-400/45 hover:border-amber-300/85 text-amber-100 hover:text-white bg-[#040b1a]/90 font-serif font-bold text-[10.5px] sm:text-xs tracking-[0.14em] uppercase shadow-[0_0_20px_rgba(2,6,23,0.75)] transition transform active:scale-95 cursor-pointer shrink-0 whitespace-nowrap group"
                aria-label="Volver"
              >
                <span aria-hidden="true" className="text-sm font-sans font-bold leading-none text-amber-300 group-hover:-translate-x-0.5 transition-transform">
                  ←
                </span>
                <span>VOLVER</span>
              </button>
            </div>
          </div>

          {/* BARRA DE BOTONES DE FILTRO (SIN SUPERPOSICIONES DE TEXTO) */}
          <div className="w-full flex items-center gap-1.5 sm:gap-2 mb-3 p-1.5 bg-[#060f20]/88 rounded-xl border border-amber-400/25 shrink-0 overflow-x-auto touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden relative z-10">
            {[
              { id: 'ALL', label: 'TODOS' },
              { id: 'CONTRACTS', label: 'CONTRATOS' },
              { id: 'COMBAT', label: 'COMBATE' },
              { id: 'COLISEUM', label: 'COLISEO' },
              { id: 'CAMPAIGN', label: 'CAMPAÑAS' },
              { id: 'FORGE', label: isCampaign4Unlocked ? 'FORJA Y DADOS' : 'DADOS Y ORBES' },
              { id: 'SPELLS', label: 'GRIMORIO' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id as TrophyFilterCategory)}
                className={`shrink-0 lg:flex-1 py-1.5 px-3 rounded-lg font-serif font-bold text-[10px] sm:text-xs tracking-wide transition whitespace-nowrap cursor-pointer border ${
                  selectedCategory === cat.id
                    ? 'bg-[#0e1c36]/95 text-amber-200 border-amber-400/75 shadow-[inset_0_0_12px_rgba(212,154,58,0.22),0_0_10px_rgba(212,154,58,0.14)] font-black'
                    : 'bg-slate-900/55 text-slate-300/80 hover:text-amber-200 hover:bg-amber-950/20 border-transparent'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* CUADRÍCULA DE LOGROS CON SCROLL DISCRETO DORADO Y SEÑAL DE DEGRADADO INFERIOR */}
          <div
            className={`relative w-full z-10 ${
              isShortViewport ? 'shrink-0' : 'flex-1 min-h-[220px] flex flex-col overflow-hidden'
            }`}
          >
            <div
              className={`w-full pr-1.5 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 content-start ${
                isShortViewport
                  ? 'pb-2 overflow-visible'
                  : 'flex-1 min-h-0 overflow-y-auto touch-pan-y pb-7 pg-trophy-scroll'
              }`}
            >
              {filteredTrophies.map((trophy) => {
                const isUnlocked = trophy.isUnlocked;
                const isClaimed = trophy.isClaimed;
                const isPending = isUnlocked && !isClaimed;
                const descriptionText = trophy.desc || trophy.description || '';
                const hasProgress = typeof trophy.maxProgress === 'number' && trophy.maxProgress > 0;
                const maxProgressVal = trophy.maxProgress || 1;
                const currentProgressVal = isUnlocked
                  ? maxProgressVal
                  : Math.min(maxProgressVal, Math.max(0, trophy.progress || 0));
                const progressPercent = Math.round((currentProgressVal / maxProgressVal) * 100);
                const safeCardFontSize = Math.min(13, Math.max(11, fontSize));

                return (
                  <div
                    key={trophy.id}
                    onClick={() => setInspectedTrophyId(trophy.id)}
                    className={`p-3 sm:p-3.5 rounded-2xl border transition transform active:scale-[0.99] text-left flex items-start sm:items-center gap-3 cursor-pointer group relative shadow-lg h-auto ${
                      isPending
                        ? 'border-amber-400/90 bg-[#071329]/95 shadow-[0_0_18px_rgba(245,158,11,0.3)]'
                        : isUnlocked
                        ? 'border-amber-400/55 bg-[#071329]/92 hover:border-amber-300/85 hover:shadow-[0_0_14px_rgba(212,154,58,0.22)]'
                        : 'border-slate-700/70 bg-[#060e1f]/86 opacity-92 hover:opacity-100 hover:border-amber-500/35'
                    }`}
                  >
                    {/* VITRINA OFICIAL DE LA MEDALLA */}
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] sm:min-w-[64px] sm:min-h-[64px] rounded-xl border overflow-hidden flex items-center justify-center shrink-0 p-1.5 relative shadow-inner ${
                        isPending
                          ? 'border-amber-300/90 bg-amber-950/45 shadow-[0_0_14px_rgba(245,158,11,0.45)]'
                          : isUnlocked
                          ? 'border-amber-400/65 bg-amber-950/28 shadow-[0_0_10px_rgba(212,154,58,0.26)]'
                          : 'border-slate-600/65 bg-[#0b1629]/85'
                      }`}
                    >
                      <TrophyBadgeImage trophy={trophy} isUnlocked={isUnlocked} />

                      {!isUnlocked && (
                        <span className="absolute bottom-0.5 right-0.5 text-[9px] bg-[#040b1a]/90 px-1 rounded border border-slate-500/55 leading-tight text-amber-100/85">
                          🔒
                        </span>
                      )}
                    </div>

                    {/* TEXTOS E INFORMACIÓN DEL LOGRO */}
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4
                          className={`font-serif font-black text-xs sm:text-sm leading-snug break-words ${
                            isPending
                              ? 'text-amber-200'
                              : isUnlocked
                              ? 'text-amber-300 group-hover:text-amber-200'
                              : 'text-slate-200'
                          }`}
                        >
                          {trophy.name}
                        </h4>
                        <span
                          className={`text-[8.5px] sm:text-[9px] px-2 py-0.5 rounded-full font-mono font-bold shrink-0 whitespace-nowrap border ${
                            isPending
                              ? 'bg-amber-950/85 text-amber-200 border-amber-400/80'
                              : isClaimed
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/55'
                              : 'bg-[#0b1629]/95 text-slate-300/85 border-slate-600/60'
                          }`}
                        >
                          {isPending ? 'LISTO' : isClaimed ? '✓ RECLAMADO' : 'BLOQUEADO'}
                        </span>
                      </div>

                      <p
                        style={{ fontSize: `${safeCardFontSize}px` }}
                        className="text-slate-300 font-sans leading-snug break-words"
                      >
                        {descriptionText}
                      </p>

                      {hasProgress && (
                        <div className="pt-0.5">
                          <div className="flex items-center justify-between gap-2 text-[9px] font-mono mb-0.5">
                            <span className="text-slate-300/80">Progreso</span>
                            <span className={`whitespace-nowrap ${isUnlocked ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}`}>
                              {currentProgressVal} / {maxProgressVal} ({progressPercent}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-[#040b1a] rounded-full border border-amber-500/20 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isUnlocked
                                  ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                                  : 'bg-gradient-to-r from-[#b8822a] to-[#e6b655]'
                              }`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[9px] font-mono text-slate-400 border-t border-amber-500/15 pt-1.5 mt-0.5">
                        <span className="text-amber-300/90 font-serif font-bold whitespace-nowrap tracking-wide">
                          {getTrophyCategoryLabel(trophy.category, isCampaign4Unlocked)}
                        </span>

                        {isPending && onClaimReward ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClaimReward(trophy.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-serif font-black text-[9.5px] border border-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.35)] hover:brightness-110 transition shrink-0 whitespace-nowrap cursor-pointer"
                          >
                            Reclamar Recompensa
                          </button>
                        ) : (
                          <span className="text-amber-200/70 font-sans group-hover:text-amber-200 whitespace-nowrap transition-colors">
                            🔍 Toca para ampliar
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {!isShortViewport && filteredTrophies.length > 4 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#040b1a] via-[#040b1a]/55 to-transparent rounded-b-xl z-20"
              />
            )}
          </div>
        </div>
      )}

      {/* 4. MODAL EMERGENTE DE INSPECCIÓN AMPLIADA */}
      {inspectedTrophy && (
        <div
          className={`m-auto w-[92vw] max-w-sm sm:max-w-md max-h-[90dvh] overflow-y-auto touch-pan-y bg-[#040b1a]/96 border border-amber-400/45 rounded-2xl p-5 shadow-[0_0_60px_rgba(2,6,23,0.95),0_0_24px_rgba(212,154,58,0.18)] ${blurMd} text-center flex flex-col items-center relative z-20 animate-fadeIn pointer-events-auto pg-trophy-scroll`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => setInspectedTrophyId(null)}
            className="absolute top-2.5 right-2.5 text-slate-300 hover:text-amber-200 text-base font-bold w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#071329]/90 border border-amber-500/30 flex items-center justify-center transition hover:border-amber-400/80 cursor-pointer shrink-0"
            aria-label="Cerrar detalle"
          >
            ✕
          </button>

          <div
            className={`w-28 h-28 sm:w-36 sm:h-36 min-w-[112px] min-h-[112px] sm:min-w-[144px] sm:min-h-[144px] rounded-3xl border-2 overflow-hidden flex items-center justify-center p-2.5 mb-3 relative shadow-2xl shrink-0 ${
              inspectedTrophy.isUnlocked
                ? 'border-amber-400 bg-amber-950/40 shadow-[0_0_26px_rgba(245,158,11,0.5)] ring-1 ring-amber-300/75'
                : 'border-slate-600/70 bg-[#0b1629]/85'
            }`}
          >
            <TrophyBadgeImage
              trophy={inspectedTrophy}
              isUnlocked={inspectedTrophy.isUnlocked}
              className="scale-110"
            />
          </div>

          <span
            className={`text-[9px] sm:text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border mb-1.5 shrink-0 ${
              inspectedTrophy.isUnlocked
                ? 'bg-emerald-950/85 text-emerald-300 border-emerald-400/70'
                : 'bg-[#0b1629] text-slate-300 border-slate-600/65'
            }`}
          >
            {inspectedTrophy.isUnlocked ? '✓ MEDALLA DESBLOQUEADA' : '🔒 DESAFÍO PENDIENTE'}
          </span>

          <h3 className="font-serif font-black text-base sm:text-lg text-amber-300 mb-1 drop-shadow px-2">
            {inspectedTrophy.name}
          </h3>

          <p className="text-xs sm:text-sm text-slate-200 font-sans leading-relaxed mb-3 max-w-xs px-1">
            {inspectedTrophy.desc || inspectedTrophy.description}
          </p>

          {typeof inspectedTrophy.maxProgress === 'number' && inspectedTrophy.maxProgress > 0 && (() => {
            const safeMax = inspectedTrophy.maxProgress!;
            const safeCur = inspectedTrophy.isUnlocked
              ? safeMax
              : Math.min(safeMax, Math.max(0, inspectedTrophy.progress || 0));
            const pct = Math.round((safeCur / safeMax) * 100);
            return (
              <div className="w-full max-w-xs mb-3 bg-[#071329]/88 border border-amber-500/25 rounded-2xl p-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                  <span className="text-slate-300/85">Progreso del Logro</span>
                  <span className={inspectedTrophy.isUnlocked ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                    {safeCur} / {safeMax} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#040b1a] rounded-full border border-amber-500/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      inspectedTrophy.isUnlocked
                        ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                        : 'bg-gradient-to-r from-[#b8822a] to-[#e6b655]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {inspectedTrophy.rewardLabel && (
                  <div className="text-[10px] font-serif text-amber-300 font-bold mt-1.5">
                    Recompensa: {inspectedTrophy.rewardLabel}
                  </div>
                )}
              </div>
            );
          })()}

          {inspectedTrophy.isUnlocked && !inspectedTrophy.isClaimed && onClaimReward ? (
            <button
              onClick={() => {
                onClaimReward(inspectedTrophy.id);
                setInspectedTrophyId(null);
              }}
              className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-serif font-black text-xs sm:text-sm tracking-wider border border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.35)] hover:brightness-110 transition transform active:scale-95 cursor-pointer shrink-0"
            >
              RECLAMAR RECOMPENSA AHORA
            </button>
          ) : (
            <button
              onClick={() => setInspectedTrophyId(null)}
              className="w-full py-2.5 px-4 rounded-full bg-[#071329]/90 hover:bg-amber-950/35 text-amber-200 font-serif font-bold text-xs sm:text-sm tracking-wider border border-amber-400/50 hover:border-amber-300/85 shadow transition transform active:scale-95 cursor-pointer shrink-0"
            >
              ← VOLVER A LA LISTA
            </button>
          )}
        </div>
      )}
    </div>
  );
};
