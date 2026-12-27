import React, { useState, useEffect, useRef } from 'react';
import { loadingManagerBridge } from './loadingManagerBridge';
import { CachedImage } from './CachedImage';
import { gameAudio, isAndroidDevice } from './utils';
import {
  preloadCombatEnvironmentModel,
  isCombatEnvironmentLoadSettled,
} from './Game';
import {
  LOADING_TIP_ROTATION_MS,
  getVisibleLoadingTips,
  pickInitialTipIndex,
} from './loadingTipsData';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_SOLID_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  useEscapeLayer,
} from './MenuShell';
import { BookIcon, CrossedSwordsIcon, StarIcon, WarningTriangleIcon } from './UiIcons';
import { playStoryCombatImpactStinger } from './melancholicMusicSynth';

import { MAIN_RAW as MAIN_RAW_BASE, MAIN_CDN as MAIN_CDN_BASE } from './assetSources';

export interface CombatPreloaderScreenProps {
  isOpen: boolean;
  encounterTitle: string;
  encounterSubtitle?: string;
  accentColor?: string;
  bgUrl?: string;
  bgCandidates?: string[];
  isForgeUnlocked?: boolean;
  isStoryTransition?: boolean;
  onBoardReady?: () => void;
  onCancel?: () => void;
  onLoaded: () => void;
}

export const CombatPreloaderScreen: React.FC<CombatPreloaderScreenProps> = ({
  isOpen,
  encounterTitle,
  encounterSubtitle = 'Preparando el campo de batalla...',
  accentColor = '#f59e0b',
  bgUrl,
  bgCandidates,
  isForgeUnlocked = false,
  isStoryTransition = false,
  onBoardReady,
  onCancel,
  onLoaded,
}) => {
  const visibleTips = getVisibleLoadingTips(isForgeUnlocked);
  const [storyImpactActive, setStoryImpactActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [tipIndex, setTipIndex] = useState(() => pickInitialTipIndex(isForgeUnlocked));
  const [isSlowNetwork, setIsSlowNetwork] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  const onBoardReadyRef = useRef(onBoardReady);
  onBoardReadyRef.current = onBoardReady;
  const isLoadedDispatchedRef = useRef(false);
  const isBoardReadyDispatchedRef = useRef(false);

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.LOADING_BLOCKER,
    onEscape: (_e, control) => {
      control.consume();
    },
  });

  const fallbackCandidateUrls: string[] = [
    `${MAIN_CDN_BASE}/coliseo_normal.webp`,
    `${MAIN_RAW_BASE}/coliseo_normal.webp`,
    `${MAIN_CDN_BASE}/coliseo.webp`,
    `${MAIN_RAW_BASE}/coliseo.webp`,
  ];

  const candidateList = (
    bgCandidates && bgCandidates.length > 0
      ? [...bgCandidates, ...fallbackCandidateUrls]
      : bgUrl
      ? [bgUrl, bgUrl.replace(`${MAIN_CDN_BASE}/`, `${MAIN_RAW_BASE}/`), ...fallbackCandidateUrls]
      : fallbackCandidateUrls
  ).filter(Boolean);

  useEffect(() => {
    if (!isOpen) return;
    setTipIndex(pickInitialTipIndex(isForgeUnlocked));
  }, [isOpen, isForgeUnlocked]);

  useEffect(() => {
    if (!isOpen) return;
    const tipTimer = setTimeout(() => {
      setTipIndex((prev) => (prev + 1) % Math.max(1, visibleTips.length));
    }, LOADING_TIP_ROTATION_MS);
    return () => clearTimeout(tipTimer);
  }, [isOpen, tipIndex, visibleTips.length]);

  useEffect(() => {
    if (!isOpen) {
      setProgress(0);
      setStatusText('');
      setIsSlowNetwork(false);
      setLoadFailed(false);
      setStoryImpactActive(false);
      isLoadedDispatchedRef.current = false;
      isBoardReadyDispatchedRef.current = false;
      return;
    }

    if (isStoryTransition) {
      setStoryImpactActive(true);
      playStoryCombatImpactStinger({ muted: gameAudio.getMuteState() });
    } else {
      setStoryImpactActive(false);
    }

    isLoadedDispatchedRef.current = false;
    isBoardReadyDispatchedRef.current = false;
    setIsSlowNetwork(false);
    setLoadFailed(false);
    let cancelled = false;
    let completed = false;
    let hasFailed = false;
    let hasRealLoadingActivity = false;
    let hasManagerOnLoadFired = false;
    let isBoardSettled = isCombatEnvironmentLoadSettled();
    let lastActivityTimestamp = Date.now();
    const openTimestamp = Date.now();
    const SLOW_NETWORK_NOTICE_MS = 12000;
    let dispatchTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let checkInterval: ReturnType<typeof setInterval> | null = null;

    const stopCheckInterval = () => {
      if (checkInterval !== null) {
        clearInterval(checkInterval);
        checkInterval = null;
      }
    };

    const notifyBoardReady = () => {
      if (cancelled) return;
      if (!isBoardReadyDispatchedRef.current) {
        isBoardReadyDispatchedRef.current = true;
        onBoardReadyRef.current?.();
      }
    };

    const dispatchLoaded = () => {
      if (cancelled || completed || hasFailed || isLoadedDispatchedRef.current) return;
      const boardReadyOrSettled = isBoardSettled || isCombatEnvironmentLoadSettled();

      if (!boardReadyOrSettled) {
        return;
      }

      notifyBoardReady();
      completed = true;
      stopCheckInterval();
      isLoadedDispatchedRef.current = true;
      setIsSlowNetwork(false);
      setProgress(100);
      if (dispatchTimeoutId) clearTimeout(dispatchTimeoutId);
      const elapsedMs = Date.now() - openTimestamp;
      const minTransitionMs = isStoryTransition ? 600 : 160;
      const waitMs = Math.max(160, minTransitionMs - elapsedMs);
      dispatchTimeoutId = setTimeout(() => {
        if (!cancelled) {
          onLoadedRef.current();
        }
      }, waitMs);
    };

    if (isBoardSettled) {
      notifyBoardReady();
    } else {
      preloadCombatEnvironmentModel()
        .then((loadedBoard) => {
          if (cancelled) return;
          if (!loadedBoard && !isCombatEnvironmentLoadSettled()) {
            isBoardSettled = false;
            hasFailed = true;
            stopCheckInterval();
            setLoadFailed(true);
            setIsSlowNetwork(false);
            setStatusText(
              typeof navigator !== 'undefined' && navigator.onLine === false
                ? 'Sin conexión WiFi/red al preparar la arena.'
                : 'No se pudo completar la carga de la arena. Revisa tu conexión.'
            );
            return;
          }
          isBoardSettled = true;
          hasFailed = false;
          setLoadFailed(false);
          notifyBoardReady();
          if (hasManagerOnLoadFired || !hasRealLoadingActivity) {
            dispatchLoaded();
          }
        })
        .catch(() => {
          if (cancelled) return;
          isBoardSettled = false;
          hasFailed = true;
          stopCheckInterval();
          setLoadFailed(true);
          setIsSlowNetwork(false);
          setStatusText('Error de red al preparar la arena. Reintenta cuando tengas conexión.');
        });
    }

    const handleOnline = () => {
      if (!cancelled && !completed && !isCombatEnvironmentLoadSettled()) {
        setLoadFailed(false);
        setIsSlowNetwork(false);
        setStatusText('');
        setRetryTrigger((n) => n + 1);
      }
    };
    window.addEventListener('online', handleOnline);

    const unsubscribe = loadingManagerBridge.subscribe({
      onProgress: (_url, itemsLoaded, itemsTotal) => {
        if (cancelled || hasFailed) return;
        hasRealLoadingActivity = true;
        lastActivityTimestamp = Date.now();
        if (!completed) {
          const pct = Math.min(92, Math.round((itemsLoaded / Math.max(1, itemsTotal)) * 100));
          setProgress(pct);
        }
      },
      onLoad: () => {
        if (cancelled || hasFailed) return;
        hasManagerOnLoadFired = true;
        const boardReadyOrSettled = isBoardSettled || isCombatEnvironmentLoadSettled();
        if (boardReadyOrSettled) {
          dispatchLoaded();
        }
      },
    });

    if (!cancelled && !completed && !hasFailed) {
      checkInterval = setInterval(() => {
        if (cancelled || completed || hasFailed) {
          stopCheckInterval();
          return;
        }

        const elapsed = Date.now() - openTimestamp;
        const timeSinceLastActivity = Date.now() - lastActivityTimestamp;
        const boardReadyOrSettled = isBoardSettled || isCombatEnvironmentLoadSettled();

        if (!boardReadyOrSettled) {
          setProgress((prev) => Math.min(90, prev + (prev < 60 ? 8 : 2)));
          if (elapsed >= SLOW_NETWORK_NOTICE_MS) {
            setIsSlowNetwork(true);
          }
          return;
        }

        if (hasManagerOnLoadFired) {
          stopCheckInterval();
          dispatchLoaded();
          return;
        }

        if (hasRealLoadingActivity) {
          if (timeSinceLastActivity > 4000) {
            stopCheckInterval();
            dispatchLoaded();
          }
          return;
        }

        if (elapsed > 260) {
          setProgress((prev) => {
            const next = prev + 25;
            if (next >= 100) {
              stopCheckInterval();
              dispatchLoaded();
              return 100;
            }
            return next;
          });
        }
      }, 120);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      stopCheckInterval();
      if (dispatchTimeoutId) clearTimeout(dispatchTimeoutId);
      unsubscribe();
    };
  }, [isOpen, retryTrigger, isStoryTransition]);

  if (!isOpen) return null;

  const currentTip = visibleTips[tipIndex % Math.max(1, visibleTips.length)];
  const primaryBgKey = candidateList[0] || 'default';
  const isAndroid = isAndroidDevice();
  const panelBlur = isAndroid ? '' : 'backdrop-blur-md';
  const combatIconCandidates = [
    `${MAIN_CDN_BASE}/icono_coliseo.webp`,
    `${MAIN_RAW_BASE}/icono_coliseo.webp`,
    `${MAIN_CDN_BASE}/iconos/icono_coliseo.webp`,
    `${MAIN_RAW_BASE}/iconos/icono_coliseo.webp`,
  ];

  return (
    <div
      className={`fixed inset-0 z-[260] overflow-hidden touch-none select-none bg-[#020617] flex flex-col items-center justify-between p-3 sm:p-6 ${
        storyImpactActive ? 'smt-combat-zoom-surge' : ''
      }`}
    >
      {isStoryTransition && (
        <style>{`
          @keyframes smtCombatZoomSurge {
            0% {
              transform: scale(1.22);
              filter: contrast(1.85) brightness(1.45) saturate(1.3);
            }
            38% {
              transform: scale(1.06);
              filter: contrast(1.35) brightness(1.15);
            }
            100% {
              transform: scale(1);
              filter: contrast(1) brightness(1);
            }
          }
          @keyframes smtCombatFlashFade {
            0% {
              opacity: 0.94;
            }
            45% {
              opacity: 0.36;
            }
            100% {
              opacity: 0;
            }
          }
          @keyframes smtChromaticShiftLeft {
            0% {
              transform: translate3d(-18px, 0, 0) scale(1.16);
              opacity: 0.72;
            }
            100% {
              transform: translate3d(0, 0, 0) scale(1);
              opacity: 0;
            }
          }
          @keyframes smtChromaticShiftRight {
            0% {
              transform: translate3d(18px, 0, 0) scale(1.16);
              opacity: 0.72;
            }
            100% {
              transform: translate3d(0, 0, 0) scale(1);
              opacity: 0;
            }
          }
          .smt-combat-zoom-surge {
            animation: smtCombatZoomSurge 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          .smt-combat-flash-overlay {
            animation: smtCombatFlashFade 0.6s ease-out forwards;
          }
          .smt-chromatic-left {
            animation: smtChromaticShiftLeft 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          .smt-chromatic-right {
            animation: smtChromaticShiftRight 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
        `}</style>
      )}
      {storyImpactActive && (
        <>
          <div
            className="fixed inset-0 z-[280] pointer-events-none smt-combat-flash-overlay"
            style={{
              background: `radial-gradient(circle at center, #ffffff 0%, ${accentColor}cc 45%, #020617 100%)`,
              mixBlendMode: 'screen',
            }}
          />
          <div
            className="fixed inset-0 z-[279] pointer-events-none border-4 border-rose-500/70 smt-chromatic-left"
            style={{
              boxShadow: 'inset 0 0 90px rgba(244, 63, 94, 0.55)',
              mixBlendMode: 'screen',
            }}
          />
          <div
            className="fixed inset-0 z-[279] pointer-events-none border-4 border-cyan-400/70 smt-chromatic-right"
            style={{
              boxShadow: 'inset 0 0 90px rgba(34, 211, 238, 0.55)',
              mixBlendMode: 'screen',
            }}
          />
        </>
      )}
      {/* Fondo panorámico inmersivo temático de la arena */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#020617]">
        <CachedImage
          key={`preloader_bg_${primaryBgKey}`}
          cacheKey={`combat_preloader_bg_${primaryBgKey}`}
          candidateUrls={candidateList}
          alt="Fondo Batalla"
          loading="eager"
          className="w-full h-full object-cover object-center filter brightness-75 contrast-115 scale-100 pointer-events-none select-none"
          fallbackPlaceholder={
            <div
              className="w-full h-full"
              style={{
                background:
                  'radial-gradient(circle at 50% 35%, rgba(217, 168, 72, 0.22) 0%, #090d16 65%, #020617 100%)',
              }}
            />
          }
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top right, rgba(2, 6, 23, 0.78) 0%, rgba(10, 16, 30, 0.34) 55%, rgba(20, 16, 12, 0.14) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 28%, rgba(2, 6, 23, 0.35) 68%, rgba(2, 6, 23, 0.85) 100%)',
          }}
        />
      </div>

      {/* BARRA SUPERIOR */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-between pt-1 gap-2">
        <div
          className={`flex flex-col text-left px-3.5 py-2 sm:px-4 rounded-2xl border ${panelBlur}`}
          style={GOLD_BOX_SOLID_STYLE}
        >
          <span
            className="text-[10px] font-mono font-bold tracking-[0.2em] uppercase drop-shadow"
            style={{ color: 'rgba(232, 214, 174, 0.88)' }}
          >
            ENTRANDO A COMBATE
          </span>
          <h2 className="text-lg sm:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,1)] uppercase text-[#f0c05a] leading-tight">
            {encounterTitle}
          </h2>
        </div>

        <div
          className={`flex items-center gap-2 px-3.5 py-2 rounded-full border shrink-0 ${panelBlur}`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.88)',
            borderColor: 'rgba(217, 168, 72, 0.45)',
            boxShadow:
              '0 10px 28px rgba(2, 6, 23, 0.82), 0 0 14px rgba(212, 154, 58, 0.14), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: '#f0c05a',
              boxShadow: '0 0 8px rgba(240, 192, 90, 0.75)',
            }}
          />
          <span className="font-mono font-black text-xs sm:text-sm tracking-wider text-[#f0c05a] leading-none">
            {progress}%
          </span>
        </div>
      </div>

      {/* CENTRO DESPEJADO PARA LUCIR LA ARENA */}
      <div className="flex-1 pointer-events-none" />

      {/* PIE DE PANTALLA: PANEL INFORMATIVO CON ICONO LUMINOSO Y BARRA DE PROGRESO */}
      <div className="relative z-10 w-full max-w-3xl flex flex-col items-center pb-2 sm:pb-4">
        <div
          className={`w-full px-4 sm:px-6 py-3.5 sm:py-4 rounded-2xl border flex items-center gap-3.5 sm:gap-4 ${panelBlur}`}
          style={GOLD_BOX_SOLID_STYLE}
        >
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center p-1.5 relative overflow-hidden shrink-0"
            style={{
              backgroundColor: 'rgba(5, 11, 24, 0.92)',
              borderColor: 'rgba(217, 168, 72, 0.42)',
              boxShadow:
                '0 8px 22px rgba(2, 6, 23, 0.85), inset 0 0 18px rgba(217, 168, 72, 0.18)',
            }}
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at center, rgba(217, 168, 72, 0.28) 0%, transparent 78%)',
              }}
            />
            <CachedImage
              cacheKey="combat_loading_icon_coliseum"
              candidateUrls={combatIconCandidates}
              alt="Combate"
              loading="eager"
              className="w-full h-full object-contain filter brightness-110 contrast-110 relative z-10"
              style={{ mixBlendMode: 'screen' }}
              fallbackPlaceholder={
                <CrossedSwordsIcon className="w-6 h-6 text-[#f0c05a] relative z-10" />
              }
            />
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2.5">
              <div
                onClick={() => {
                  if (!loadFailed) {
                    setTipIndex((prev) => (prev + 1) % Math.max(1, visibleTips.length));
                  }
                }}
                title={!loadFailed ? 'Toca para ver el siguiente consejo o trivia' : undefined}
                className={`text-xs sm:text-sm font-serif leading-snug flex-1 min-w-0 ${
                  !loadFailed ? 'cursor-pointer' : ''
                }`}
              >
                {loadFailed && statusText ? (
                  <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold">
                    <WarningTriangleIcon className="w-3.5 h-3.5 text-rose-300" />
                    <span>{statusText}</span>
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] sm:text-xs font-black uppercase tracking-wider mr-1.5 text-[#f0c05a] align-baseline">
                      {currentTip.category === 'TRIVIA' ? (
                        <StarIcon className="w-3.5 h-3.5 text-[#e8c675] relative top-[2px]" />
                      ) : (
                        <BookIcon className="w-3.5 h-3.5 text-[#e8c675] relative top-[2px]" />
                      )}
                      <span>{currentTip.category}:</span>
                    </span>
                    <span className="text-[#f3ecdc] font-medium">{currentTip.text}</span>
                  </>
                )}
              </div>
              <span className="text-xs font-mono font-black shrink-0 pt-0.5 text-[#f0c05a]">
                {progress}%
              </span>
            </div>

            <div
              className="w-full h-2.5 rounded-full border overflow-hidden p-0.5 relative shadow-inner"
              style={{
                backgroundColor: 'rgba(5, 11, 24, 0.94)',
                borderColor: 'rgba(217, 168, 72, 0.35)',
              }}
            >
              <div
                className="h-full rounded-full transition-all duration-150 ease-out"
                style={{
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, #b8822a 0%, #e2b659 55%, #f0c05a 100%)',
                  boxShadow: '0 0 12px rgba(218, 162, 64, 0.5)',
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono px-0.5">
              <span className="truncate text-[#dfd2b8]">
                {isSlowNetwork && !loadFailed
                  ? 'Conexión lenta detectada, preparando combate...'
                  : encounterSubtitle || 'Preparando el campo de batalla...'}
              </span>
              <span
                className="uppercase tracking-wider shrink-0 font-bold"
                style={{ color: 'rgba(232, 214, 174, 0.88)' }}
              >
                Arena 3D
              </span>
            </div>

            {(isSlowNetwork || loadFailed) && (
              <div className="flex items-center justify-end gap-2 pt-1.5">
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-3.5 py-1 rounded-xl bg-[#0a101e]/92 hover:bg-[#111d36] text-[#efe5cc] border border-amber-400/40 hover:border-amber-300/75 text-[11px] font-serif font-bold transition active:scale-95 cursor-pointer"
                  >
                    VOLVER
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsSlowNetwork(false);
                    setLoadFailed(false);
                    setProgress(0);
                    setStatusText('');
                    setRetryTrigger((n) => n + 1);
                  }}
                  className={`px-4 py-1 rounded-xl border text-[11px] font-serif font-black tracking-wider transition ${GOLD_PRIMARY_BTN_CLASS}`}
                >
                  REINTENTAR
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CombatPreloaderScreen;
