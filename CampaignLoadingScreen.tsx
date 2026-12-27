import React, { useState, useEffect, useRef } from 'react';
import { loadingManagerBridge } from './loadingManagerBridge';
import {
  preloadCityEnvironmentModels,
  isCityEnvironmentLoadSettled,
  getCityPreloadProgress,
  forceSettleCityEnvironmentPreload,
} from './cityEnvironmentPreloader';
import { getCampaignImageCandidateUrls } from './campaignImageMap';
import { CachedImage } from './CachedImage';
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
import { BookIcon, StarIcon, WarningTriangleIcon } from './UiIcons';

import { MAIN_RAW as MAIN_RAW_BASE, MAIN_CDN as MAIN_CDN_BASE } from './assetSources';

const PRELOAD_STALL_FALLBACK_MS = 8000;
const PRELOAD_TOTAL_MAX_MS = 18000;
const PRELOAD_SKIP_HINT_MS = 5000;
const SCENE_AUTO_RETRY_MS = 9000;
const SCENE_READY_TIMEOUT_MS = 20000;

export interface CampaignLoadingScreenProps {
  isOpen: boolean;
  campaignTitle: string;
  campaignNumber: number;
  accentColor: string;
  bgUrl?: string;
  isForgeUnlocked?: boolean;
  isSceneReady?: boolean;
  sceneError?: string | null;
  onModelsReady?: () => void;
  onRetryScene?: () => void;
  onCancel?: () => void;
  onLoaded: () => void;
}

export const CampaignLoadingScreen: React.FC<CampaignLoadingScreenProps> = ({
  isOpen,
  campaignTitle,
  campaignNumber,
  accentColor,
  bgUrl,
  isForgeUnlocked = false,
  isSceneReady = true,
  sceneError = null,
  onModelsReady,
  onRetryScene,
  onCancel,
  onLoaded,
}) => {
  const visibleTips = getVisibleLoadingTips(isForgeUnlocked);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [tipIndex, setTipIndex] = useState(() => pickInitialTipIndex(isForgeUnlocked));
  const [loadFailed, setLoadFailed] = useState(false);
  const [canForceEnter, setCanForceEnter] = useState(false);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;
  const onModelsReadyRef = useRef(onModelsReady);
  onModelsReadyRef.current = onModelsReady;
  const onRetrySceneRef = useRef(onRetryScene);
  onRetrySceneRef.current = onRetryScene;
  const isSceneReadyRef = useRef(isSceneReady);
  isSceneReadyRef.current = isSceneReady;
  const sceneErrorRef = useRef(sceneError);
  sceneErrorRef.current = sceneError;
  const isLoadedDispatchedRef = useRef(false);
  const isModelsReadyDispatchedRef = useRef(false);
  const hasFailedRef = useRef(false);
  const failureKindRef = useRef<'NONE' | 'PRELOAD' | 'SCENE_TIMEOUT' | 'SCENE_ERROR'>('NONE');
  const triggerDispatchCheckRef = useRef<(() => void) | null>(null);

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.LOADING_BLOCKER,
    onEscape: (_e, control) => {
      control.consume();
    },
  });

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
      setLoadFailed(false);
      setCanForceEnter(false);
      hasFailedRef.current = false;
      failureKindRef.current = 'NONE';
      isLoadedDispatchedRef.current = false;
      isModelsReadyDispatchedRef.current = false;
      triggerDispatchCheckRef.current = null;
      return;
    }

    hasFailedRef.current = false;
    failureKindRef.current = 'NONE';
    isLoadedDispatchedRef.current = false;
    isModelsReadyDispatchedRef.current = false;
    setLoadFailed(false);
    setCanForceEnter(false);
    setStatusText('');
    let cancelled = false;
    let completed = false;
    let sceneWatchdogArmed = false;
    let sceneAutoRetryDone = false;
    const preloadStartedAt = Date.now();
    let lastProgressAt = preloadStartedAt;
    let lastObservedLoaded = -1;
    let dispatchTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let sceneAutoRetryTimerId: ReturnType<typeof setTimeout> | null = null;
    let sceneTimeoutTimerId: ReturnType<typeof setTimeout> | null = null;
    let checkInterval: ReturnType<typeof setInterval> | null = null;

    const stopCheckInterval = () => {
      if (checkInterval !== null) {
        clearInterval(checkInterval);
        checkInterval = null;
      }
    };

    const clearSceneWatchdog = () => {
      if (sceneAutoRetryTimerId) {
        clearTimeout(sceneAutoRetryTimerId);
        sceneAutoRetryTimerId = null;
      }
      if (sceneTimeoutTimerId) {
        clearTimeout(sceneTimeoutTimerId);
        sceneTimeoutTimerId = null;
      }
      sceneWatchdogArmed = false;
    };

    const markFailed = (
      message: string,
      kind: 'PRELOAD' | 'SCENE_TIMEOUT' | 'SCENE_ERROR' = 'PRELOAD'
    ) => {
      hasFailedRef.current = true;
      failureKindRef.current = kind;
      stopCheckInterval();
      clearSceneWatchdog();
      setCanForceEnter(false);
      setLoadFailed(true);
      setStatusText(message);
    };

    const armSceneWatchdog = () => {
      if (
        sceneWatchdogArmed ||
        cancelled ||
        completed ||
        hasFailedRef.current ||
        isSceneReadyRef.current
      ) {
        return;
      }
      sceneWatchdogArmed = true;

      if (onRetrySceneRef.current && !sceneAutoRetryDone) {
        sceneAutoRetryTimerId = setTimeout(() => {
          if (
            cancelled ||
            completed ||
            hasFailedRef.current ||
            isSceneReadyRef.current ||
            sceneAutoRetryDone
          ) {
            return;
          }
          sceneAutoRetryDone = true;
          setStatusText('Reintentando inicializar la escena 3D...');
          onRetrySceneRef.current?.();
        }, SCENE_AUTO_RETRY_MS);
      }

      sceneTimeoutTimerId = setTimeout(() => {
        if (cancelled || completed || hasFailedRef.current || isSceneReadyRef.current) return;
        markFailed(
          sceneErrorRef.current ||
            'La escena 3D tardó demasiado en inicializarse (WebGL). Puedes reintentar o volver al campamento.',
          sceneErrorRef.current ? 'SCENE_ERROR' : 'SCENE_TIMEOUT'
        );
      }, SCENE_READY_TIMEOUT_MS);
    };

    const notifyModelsReady = () => {
      if (!isModelsReadyDispatchedRef.current) {
        isModelsReadyDispatchedRef.current = true;
        onModelsReadyRef.current?.();
      }
    };

    const tryDispatchLoaded = () => {
      if (cancelled || completed || hasFailedRef.current || isLoadedDispatchedRef.current) return;
      const settled = isCityEnvironmentLoadSettled();
      if (!settled) return;

      notifyModelsReady();
      const sceneMounted = isSceneReadyRef.current;

      if (!sceneMounted) {
        setProgress((prev) => Math.max(prev, 94));
        if (sceneErrorRef.current) {
          markFailed(sceneErrorRef.current, 'SCENE_ERROR');
        } else {
          armSceneWatchdog();
        }
        return;
      }

      clearSceneWatchdog();
      stopCheckInterval();
      completed = true;
      isLoadedDispatchedRef.current = true;
      setLoadFailed(false);
      setStatusText('');
      setProgress(100);
      if (dispatchTimeoutId) clearTimeout(dispatchTimeoutId);
      dispatchTimeoutId = setTimeout(() => {
        if (!cancelled) {
          onLoadedRef.current();
        }
      }, 160);
    };

    triggerDispatchCheckRef.current = tryDispatchLoaded;

    const runPreloadStrictly = async () => {
      await preloadCityEnvironmentModels((loaded, total, currentLabel) => {
        if (cancelled || completed || hasFailedRef.current) return;
        if (loaded !== lastObservedLoaded) {
          lastObservedLoaded = loaded;
          lastProgressAt = Date.now();
        }
        const pct = Math.min(90, Math.round((loaded / Math.max(1, total)) * 90));
        setProgress((prev) => Math.max(prev, pct));
        if (currentLabel) {
          setStatusText(`${currentLabel} (${loaded}/${total})`);
        }
      }).catch(() => null);

      if (cancelled || completed || hasFailedRef.current) return;

      if (!isCityEnvironmentLoadSettled()) {
        const snapshot = getCityPreloadProgress();
        markFailed(
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? `Sin conexión WiFi/red (${snapshot.loaded}/${snapshot.total}).`
            : `No se pudo completar la carga (${snapshot.loaded}/${snapshot.total}). Revisa tu conexión.`,
          'PRELOAD'
        );
        return;
      }

      setLoadFailed(false);
      notifyModelsReady();
      setProgress((prev) => Math.max(prev, 94));
      tryDispatchLoaded();
    };

    if (!isCityEnvironmentLoadSettled()) {
      runPreloadStrictly();
    } else {
      notifyModelsReady();
      setProgress(94);
      tryDispatchLoaded();
    }

    const handleOnline = () => {
      if (!cancelled && !completed && !isCityEnvironmentLoadSettled()) {
        setRetryTrigger((n) => n + 1);
      }
    };
    window.addEventListener('online', handleOnline);

    const unsubscribe = loadingManagerBridge.subscribe({
      onProgress: (_url, itemsLoaded, itemsTotal) => {
        if (cancelled || completed || hasFailedRef.current) return;
        const currentPreload = getCityPreloadProgress();
        if (currentPreload.loaded > 0 && currentPreload.total > 0) {
          const assetPct = Math.round((currentPreload.loaded / currentPreload.total) * 90);
          setProgress((prev) => Math.max(prev, Math.min(90, assetPct)));
        } else if (itemsTotal > 0) {
          const fallbackPct = Math.round((itemsLoaded / itemsTotal) * 45);
          setProgress((prev) => Math.max(prev, Math.min(45, fallbackPct)));
        }
      },
      onLoad: () => {
        if (cancelled || completed || hasFailedRef.current) return;
        tryDispatchLoaded();
      },
    });

    if (!cancelled && !completed && !hasFailedRef.current) {
      checkInterval = setInterval(() => {
        if (cancelled || completed || hasFailedRef.current) {
          stopCheckInterval();
          return;
        }
        const now = Date.now();
        if (now - preloadStartedAt >= PRELOAD_SKIP_HINT_MS) {
          setCanForceEnter(true);
        }
        if (!isCityEnvironmentLoadSettled()) {
          const snap = getCityPreloadProgress();
          if (snap.loaded !== lastObservedLoaded) {
            lastObservedLoaded = snap.loaded;
            lastProgressAt = now;
          }
          const stalledTooLong = now - lastProgressAt >= PRELOAD_STALL_FALLBACK_MS;
          const exceededTotalCeiling = now - preloadStartedAt >= PRELOAD_TOTAL_MAX_MS;
          if (stalledTooLong || exceededTotalCeiling) {
            forceSettleCityEnvironmentPreload();
          }
        }
        tryDispatchLoaded();
      }, 150);
    }

    return () => {
      cancelled = true;
      triggerDispatchCheckRef.current = null;
      window.removeEventListener('online', handleOnline);
      stopCheckInterval();
      clearSceneWatchdog();
      if (dispatchTimeoutId) clearTimeout(dispatchTimeoutId);
      unsubscribe();
    };
  }, [isOpen, retryTrigger]);

  useEffect(() => {
    if (!isOpen || !isSceneReady || isLoadedDispatchedRef.current) return;
    // Si solo hubo un timeout de espera de WebGL pero la escena 3D ya terminó de montar sin error,
    // recuperarse automáticamente y entrar a la Ciudadela en lugar de quedar atascado al 94%.
    if (hasFailedRef.current) {
      if (failureKindRef.current === 'SCENE_TIMEOUT' && !sceneErrorRef.current) {
        hasFailedRef.current = false;
        failureKindRef.current = 'NONE';
        setLoadFailed(false);
        setStatusText('');
      } else {
        return;
      }
    }
    triggerDispatchCheckRef.current?.();
  }, [isOpen, isSceneReady]);

  useEffect(() => {
    if (!isOpen || !sceneError || isSceneReady || isLoadedDispatchedRef.current) return;
    hasFailedRef.current = true;
    failureKindRef.current = 'SCENE_ERROR';
    setCanForceEnter(false);
    setLoadFailed(true);
    setStatusText(sceneError);
  }, [isOpen, sceneError, isSceneReady]);

  if (!isOpen) return null;

  const campaignIdx = Math.max(0, campaignNumber - 1);
  const campaignBgCandidates = getCampaignImageCandidateUrls(campaignIdx);
  const resolvedBgCandidates = (
    bgUrl
      ? [bgUrl, ...campaignBgCandidates.filter((u) => u !== bgUrl)]
      : campaignBgCandidates
  ).filter(Boolean);

  const currentTip = visibleTips[tipIndex % Math.max(1, visibleTips.length)];

  const cityIconCandidates = [
    `${MAIN_CDN_BASE}/icono_reanudar.webp`,
    `${MAIN_RAW_BASE}/icono_reanudar.webp`,
    `${MAIN_CDN_BASE}/icono_campana.webp`,
    `${MAIN_RAW_BASE}/icono_campana.webp`,
  ];

  return (
    <div className="fixed inset-0 z-[250] overflow-hidden touch-none select-none bg-[#020617] flex flex-col items-center justify-between p-3 sm:p-6">
      {/* Fondo panorámico completo */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#020617]">
        <CachedImage
          key={`camp_loading_bg_${campaignIdx}_${bgUrl || ''}`}
          cacheKey={`camp_bg_${campaignIdx}`}
          candidateUrls={resolvedBgCandidates}
          alt={`Cargando Campaña ${campaignNumber}`}
          loading="eager"
          className="w-full h-full object-cover object-center filter brightness-75 contrast-110 scale-100 pointer-events-none select-none"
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
              'linear-gradient(to top, rgba(2, 6, 23, 0.78) 0%, rgba(10, 16, 30, 0.28) 50%, rgba(2, 6, 23, 0.5) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 32%, rgba(2, 6, 23, 0.34) 70%, rgba(2, 6, 23, 0.84) 100%)',
          }}
        />
      </div>

      {/* BARRA SUPERIOR */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-start pt-1 gap-2">
        <div
          className="flex flex-col text-left px-4 py-2.5 sm:px-5 rounded-2xl border backdrop-blur-md"
          style={GOLD_BOX_SOLID_STYLE}
        >
          <span
            className="text-[10px] font-mono font-bold tracking-[0.2em] uppercase drop-shadow"
            style={{ color: 'rgba(232, 214, 174, 0.9)' }}
          >
            CAMPAÑA {campaignNumber} • EXPLORACIÓN 3D
          </span>
          <h2 className="text-lg sm:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,1)] uppercase text-[#f0c05a] leading-tight">
            {campaignTitle}
          </h2>
        </div>
      </div>

      {/* CENTRO DESPEJADO PARA LUCIR LA ILUSTRACIÓN PANORÁMICA */}
      <div className="flex-1 pointer-events-none" />

      {/* PIE DE PANTALLA: PANEL INFORMATIVO CON ICONO LUMINOSO Y BARRA DE PROGRESO */}
      <div className="relative z-10 w-full max-w-3xl flex flex-col items-center pb-2 sm:pb-4">
        <div
          className="w-full px-4 sm:px-6 py-3.5 sm:py-4 rounded-2xl border backdrop-blur-md flex items-center gap-3.5 sm:gap-4"
          style={GOLD_BOX_SOLID_STYLE}
        >
          {/* Icono oficial con halo radial dorado sobrio */}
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
              cacheKey="camp_loading_icon_city"
              candidateUrls={cityIconCandidates}
              alt="Ciudadela"
              loading="eager"
              className="w-full h-full object-contain filter brightness-110 contrast-110 relative z-10"
              style={{ mixBlendMode: 'screen' }}
              fallbackPlaceholder={
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 text-[#f0c05a] relative z-10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="4" width="16" height="16" rx="3" />
                  <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
                  <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
                </svg>
              }
            />
          </div>

          {/* Barra de progreso y consejo/trivia del juego */}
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
                borderColor: 'rgba(217, 168, 72, 0.36)',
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

            <div className="flex items-center justify-between text-[10.5px] font-mono px-0.5 gap-2">
              <span className="truncate text-[#efe6d4]">
                {progress >= 100
                  ? '¡Ciudadela lista!'
                  : !loadFailed && statusText
                  ? statusText
                  : 'Preparando reino...'}
              </span>
              {canForceEnter && !loadFailed && progress < 100 ? (
                <button
                  type="button"
                  onClick={() => {
                    forceSettleCityEnvironmentPreload();
                    triggerDispatchCheckRef.current?.();
                  }}
                  className="shrink-0 px-3 py-0.5 rounded-lg bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 border border-[#f6dfa2] text-[#090d16] font-serif font-black text-[10px] tracking-wider transition active:scale-95 cursor-pointer"
                >
                  ENTRAR AHORA ➔
                </button>
              ) : (
                <span
                  className="uppercase tracking-wider shrink-0 font-bold"
                  style={{ color: 'rgba(232, 214, 174, 0.9)' }}
                >
                  Ciudadela 3D
                </span>
              )}
            </div>

            {loadFailed && (
              <div className="flex items-center justify-end gap-2 pt-1.5">
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-3.5 py-1.5 rounded-xl bg-[#0a101e]/92 hover:bg-[#142038] text-[#efe5cc] border border-amber-400/40 hover:border-amber-300/75 text-xs font-serif font-bold transition active:scale-95 cursor-pointer"
                  >
                    VOLVER
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLoadFailed(false);
                    setStatusText('');
                    onRetrySceneRef.current?.();
                    setRetryTrigger((n) => n + 1);
                  }}
                  className={`px-4 py-1.5 rounded-xl border text-xs font-serif font-black tracking-wider transition ${GOLD_PRIMARY_BTN_CLASS}`}
                >
                  REINTENTAR CARGA
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CampaignLoadingScreen;
