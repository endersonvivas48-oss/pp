import React, { useState, useEffect, useRef, useMemo } from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { DieData } from './types';
import { getDieImageCandidateUrls, getDieImageCacheKey } from './diceImageMap';
import { CachedImage } from './CachedImage';
import {
  CATALOG_CREATURES_J1,
  CATALOG_ASCENDED_TITANS,
  calculateCreatureStats,
} from './gameCatalogData';

import {
  ESCAPE_PRIORITY,
  SHARED_EXIT_ICON_CANDIDATES as EXIT_ICON_CANDIDATES,
  useEscapeLayer,
} from './MenuShell';

export interface NewCampaignModalProps {
  isOpen: boolean;
  nameInput: string;
  setNameInput: (name: string) => void;
  onConfirmName: (e?: React.FormEvent) => boolean | void | Promise<boolean | void>;
  onClose: () => void;
  assignedSummary: {
    name: string;
    hasEpic: boolean;
    hasLegendary: boolean;
    slots: number;
  } | null;
  secretCodeActivatedModal: boolean;
  playerDeck: DieData[];
  onConfirmSummary: () => void;
  FullscreenGameLogo: React.FC<{ className?: string }>;
}

interface AmbientMote {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  kind: 'ember' | 'dust';
  color: string;
}

const AMBIENT_MOTES: AmbientMote[] = Array.from({ length: 18 }, (_, i) => {
  const isEmber = i % 2 === 0;
  return {
    id: i,
    leftPct: 4 + ((i * 19) % 92),
    sizePx: isEmber ? 2.5 + (i % 2) : 2 + (i % 2),
    durationSec: isEmber ? 4.4 + (i % 5) * 0.65 : 5.6 + (i % 4) * 0.8,
    delaySec: -(i * 0.48),
    driftPx: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6),
    kind: isEmber ? 'ember' : 'dust',
    color: isEmber
      ? i % 4 === 0
        ? '#e89d42'
        : '#e2b659'
      : '#f3dea8',
  };
});

function DieFacePips({ value, dotColor = '#fbbf24' }: { value: number; dotColor?: string }) {
  const dotsMap: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [
      [28, 28],
      [72, 72],
    ],
    3: [
      [26, 26],
      [50, 50],
      [74, 74],
    ],
    4: [
      [28, 28],
      [72, 28],
      [28, 72],
      [72, 72],
    ],
    5: [
      [26, 26],
      [74, 26],
      [50, 50],
      [26, 74],
      [74, 74],
    ],
    6: [
      [28, 24],
      [72, 24],
      [28, 50],
      [72, 50],
      [28, 76],
      [72, 76],
    ],
  };
  const points = dotsMap[value] || dotsMap[1];
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full block">
      {points.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={10} fill={dotColor} />
      ))}
    </svg>
  );
}

export const NewCampaignModal: React.FC<NewCampaignModalProps> = ({
  isOpen,
  nameInput,
  setNameInput,
  onConfirmName,
  onClose,
  assignedSummary,
  secretCodeActivatedModal,
  playerDeck,
  onConfirmSummary,
  FullscreenGameLogo,
}) => {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const blurSm = isAndroid ? '' : 'backdrop-blur-sm';
  const visibleMotes = useMemo(() => (isAndroid ? AMBIENT_MOTES.slice(0, 8) : AMBIENT_MOTES), [isAndroid]);
  const summaryDice = useMemo(() => playerDeck.slice(0, 24), [playerDeck]);
  const totalDiceCount = summaryDice.length;

  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [inspectedDieIdx, setInspectedDieIdx] = useState<number | null>(null);
  const [isCollecting, setIsCollecting] = useState<boolean>(false);
  const [isSubmittingName, setIsSubmittingName] = useState<boolean>(false);
  const isSubmittingNameRef = useRef<boolean>(false);

  const revealTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const collectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const [hasScrollBelow, setHasScrollBelow] = useState<boolean>(false);
  const inspectScrollRef = useRef<HTMLDivElement | null>(null);
  const [inspectHasScrollBelow, setInspectHasScrollBelow] = useState<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  const assignedSummaryRef = useRef(assignedSummary);
  assignedSummaryRef.current = assignedSummary;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEscapeLayer({
    enabled: Boolean(assignedSummary) && inspectedDieIdx !== null,
    priority: ESCAPE_PRIORITY.CRITICAL_FLOW + 3,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setInspectedDieIdx(null);
    },
  });

  useEscapeLayer({
    enabled: isOpen || Boolean(assignedSummary),
    priority: ESCAPE_PRIORITY.CRITICAL_FLOW,
    onEscape: (_e, control) => {
      control.consume();
      if (assignedSummaryRef.current) {
        return;
      }
      if (isOpenRef.current && !isSubmittingNameRef.current) {
        gameAudio.playCrispClick();
        onCloseRef.current();
      }
    },
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (submitResetTimerRef.current) {
        clearTimeout(submitResetTimerRef.current);
        submitResetTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (submitResetTimerRef.current) {
      clearTimeout(submitResetTimerRef.current);
      submitResetTimerRef.current = null;
    }
    isSubmittingNameRef.current = false;
    setIsSubmittingName(false);
  }, [isOpen, assignedSummary]);

  const resetSubmittingState = () => {
    if (submitResetTimerRef.current) {
      clearTimeout(submitResetTimerRef.current);
      submitResetTimerRef.current = null;
    }
    isSubmittingNameRef.current = false;
    if (isMountedRef.current) {
      setIsSubmittingName(false);
    }
  };

  const handleSubmitName = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSubmittingNameRef.current) return;
    isSubmittingNameRef.current = true;
    setIsSubmittingName(true);

    try {
      const result = onConfirmName(e);
      if (result === false) {
        resetSubmittingState();
        return;
      }
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        (result as Promise<unknown>)
          .then((resolved) => {
            if (resolved === false || isOpenRef.current) {
              resetSubmittingState();
            }
          })
          .catch(() => {
            resetSubmittingState();
          });
        return;
      }
      if (result !== true) {
        if (submitResetTimerRef.current) {
          clearTimeout(submitResetTimerRef.current);
        }
        submitResetTimerRef.current = setTimeout(() => {
          submitResetTimerRef.current = null;
          if (isMountedRef.current && isOpenRef.current) {
            resetSubmittingState();
          }
        }, 180);
      }
    } catch (_) {
      resetSubmittingState();
    }
  };

  const clearRevealTimers = () => {
    revealTimersRef.current.forEach((t) => clearTimeout(t));
    revealTimersRef.current = [];
  };

  useEffect(() => {
    clearRevealTimers();
    if (collectTimerRef.current) {
      clearTimeout(collectTimerRef.current);
      collectTimerRef.current = null;
    }

    if (!assignedSummary) {
      setRevealedCount(0);
      setInspectedDieIdx(null);
      setIsCollecting(false);
      return;
    }

    setRevealedCount(0);
    setInspectedDieIdx(null);
    setIsCollecting(false);

    // Revelación progresiva en oleadas por fila (4 filas de 6 dados) con choque de piedra/metal
    const rowWavePauseMs = 150;
    const perDieStepMs = 60;

    summaryDice.forEach((die, idx) => {
      const rowIdx = Math.floor(idx / 6);
      const colIdx = idx % 6;
      const delayMs = 220 + rowIdx * (6 * perDieStepMs + rowWavePauseMs) + colIdx * perDieStepMs;

      const timerId = setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, idx + 1));

        const rarityName = die.rarity?.name || 'Normal';
        if (rarityName === 'Legendario') {
          gameAudio.playSwordClash();
          gameAudio.playLevelUpStinger();
        } else if (rarityName === 'Épico') {
          gameAudio.playSwordClash();
          gameAudio.playPowerupChime();
        } else if (colIdx === 0 || colIdx === 3) {
          gameAudio.playFootstepStone();
          if (colIdx === 0) {
            gameAudio.playSwordClash();
          }
        }
      }, delayMs);

      revealTimersRef.current.push(timerId);
    });

    return () => {
      clearRevealTimers();
      if (collectTimerRef.current) {
        clearTimeout(collectTimerRef.current);
        collectTimerRef.current = null;
      }
    };
  }, [assignedSummary, summaryDice]);

  useEffect(() => {
    if (!assignedSummary) {
      setHasScrollBelow(false);
      return;
    }
    const updateScrollIndicator = () => {
      const el = gridScrollRef.current;
      if (!el) {
        setHasScrollBelow(false);
        return;
      }
      setHasScrollBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 6);
    };
    const rafId = requestAnimationFrame(updateScrollIndicator);
    const el = gridScrollRef.current;
    if (el) {
      el.addEventListener('scroll', updateScrollIndicator, { passive: true });
    }
    window.addEventListener('resize', updateScrollIndicator);
    return () => {
      cancelAnimationFrame(rafId);
      if (el) {
        el.removeEventListener('scroll', updateScrollIndicator);
      }
      window.removeEventListener('resize', updateScrollIndicator);
    };
  }, [assignedSummary, revealedCount, inspectedDieIdx]);

  useEffect(() => {
    if (inspectedDieIdx === null) {
      setInspectHasScrollBelow(false);
      return;
    }
    const updateInspectScroll = () => {
      const el = inspectScrollRef.current;
      if (!el) {
        setInspectHasScrollBelow(false);
        return;
      }
      setInspectHasScrollBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 6);
    };
    const rafId = requestAnimationFrame(updateInspectScroll);
    const el = inspectScrollRef.current;
    if (el) {
      el.addEventListener('scroll', updateInspectScroll, { passive: true });
    }
    window.addEventListener('resize', updateInspectScroll);
    return () => {
      cancelAnimationFrame(rafId);
      if (el) {
        el.removeEventListener('scroll', updateInspectScroll);
      }
      window.removeEventListener('resize', updateInspectScroll);
    };
  }, [inspectedDieIdx]);

  if (!isOpen && !assignedSummary) return null;

  const isRevealComplete = revealedCount >= totalDiceCount;

  const handleRevealAllNow = () => {
    if (isRevealComplete || isCollecting) return;
    clearRevealTimers();
    setRevealedCount(totalDiceCount);
    gameAudio.playSwordClash();
    gameAudio.playPowerupChime();
  };

  const handleEnterCamp = () => {
    if (isCollecting) return;
    clearRevealTimers();
    setInspectedDieIdx(null);
    setRevealedCount(totalDiceCount);
    setIsCollecting(true);
    gameAudio.playCoinPickup();
    gameAudio.playPowerupChime();

    collectTimerRef.current = setTimeout(() => {
      setIsCollecting(false);
      onConfirmSummary();
    }, 620);
  };

  const inspectedDie =
    inspectedDieIdx !== null && summaryDice[inspectedDieIdx]
      ? summaryDice[inspectedDieIdx]
      : null;

  const getCollectVector = (idx: number) => {
    const col = idx % 8;
    const row = Math.floor(idx / 8);
    const offsetX = (6.5 - col) * 38;
    const offsetY = (3.4 - row) * 62;
    return { offsetX, offsetY };
  };

  const accentColor = assignedSummary?.hasLegendary
    ? '#e6b655'
    : assignedSummary?.hasEpic
    ? '#c084fc'
    : '#d9a848';

  return (
    <>
      <style>{`
        @keyframes ncmLogoFloat {
          0%, 100% {
            transform: translate3d(0px, -8px, 0) scale(1.05);
          }
          50% {
            transform: translate3d(0px, 8px, 0) scale(1.08);
          }
        }
        @keyframes ncmEmberRise {
          0% { transform: translate3d(0, 12px, 0) scale(0.5); opacity: 0; }
          18% { opacity: 0.9; }
          75% { opacity: 0.65; }
          100% { transform: translate3d(var(--ncm-drift, 16px), -180px, 0) scale(1.15); opacity: 0; }
        }
        @keyframes ncmDustFloat {
          0% { transform: translate3d(0, 0, 0) scale(0.7); opacity: 0.15; }
          50% { transform: translate3d(var(--ncm-drift, -14px), -55px, 0) scale(1.2); opacity: 0.75; }
          100% { transform: translate3d(0, -110px, 0) scale(0.6); opacity: 0; }
        }
        @keyframes ncmHeaderPulse {
          0%, 100% {
            box-shadow: 0 10px 28px rgba(2, 6, 23, 0.85), 0 0 16px rgba(212, 154, 58, 0.14);
          }
          50% {
            box-shadow: 0 10px 30px rgba(2, 6, 23, 0.88), 0 0 24px rgba(226, 178, 86, 0.28);
          }
        }
        @keyframes ncmDieDropReveal {
          0% {
            opacity: 0;
            transform: translate3d(0, -24px, 0) scale(0.65) rotateZ(-6deg);
            filter: brightness(2) saturate(1.35);
          }
          62% {
            opacity: 1;
            transform: translate3d(0, 3px, 0) scale(1.07) rotateZ(1.5deg);
            filter: brightness(1.3);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1) rotateZ(0deg);
            filter: brightness(1);
          }
        }
        @keyframes ncmMysteryAura {
          0%, 100% {
            box-shadow: inset 0 0 14px rgba(217, 168, 72, 0.22), 0 0 8px rgba(180, 128, 36, 0.16);
          }
          50% {
            box-shadow: inset 0 0 22px rgba(235, 191, 96, 0.42), 0 0 16px rgba(218, 162, 64, 0.34);
          }
        }
        @keyframes ncmLegendaryGlow {
          0%, 100% {
            box-shadow: 0 0 18px rgba(245, 158, 11, 0.42), inset 0 0 14px rgba(245, 158, 11, 0.14);
          }
          50% {
            box-shadow: 0 0 26px rgba(251, 191, 36, 0.65), inset 0 0 18px rgba(251, 191, 36, 0.22);
          }
        }
        .ncm-logo-float {
          animation: ncmLogoFloat 5.5s ease-in-out infinite;
          will-change: transform;
        }
        .ncm-header-pulse {
          animation: ncmHeaderPulse 3.4s ease-in-out infinite;
        }
        .ncm-die-reveal {
          animation: ncmDieDropReveal 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .ncm-mystery-tile {
          animation: ncmMysteryAura 1.6s ease-in-out infinite;
        }
        .ncm-legendary-card {
          animation: ncmLegendaryGlow 2.8s ease-in-out infinite;
        }
        .ncm-gold-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(217, 168, 72, 0.55) rgba(4, 11, 26, 0.35);
        }
        .ncm-gold-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .ncm-gold-scroll::-webkit-scrollbar-track {
          background: rgba(4, 11, 26, 0.4);
          border-radius: 9999px;
        }
        .ncm-gold-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(226, 178, 86, 0.7), rgba(182, 125, 39, 0.58));
          border-radius: 9999px;
        }
        .ncm-gold-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(244, 204, 116, 0.85);
        }
        .ncm-inspect-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(217, 168, 72, 0.42) transparent;
        }
        .ncm-inspect-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .ncm-inspect-scroll::-webkit-scrollbar-track {
          background: transparent;
          margin: 6px 0;
        }
        .ncm-inspect-scroll::-webkit-scrollbar-thumb {
          background: rgba(217, 168, 72, 0.42);
          border-radius: 9999px;
        }
        .ncm-inspect-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(235, 191, 96, 0.65);
        }
        .ncm-name-input {
          background-color: #0b1120 !important;
          color: #f8f4e8 !important;
          caret-color: #e6b85c !important;
          text-align: center;
          border: 1px solid rgba(230, 184, 92, 0.45) !important;
          outline: none !important;
          color-scheme: dark;
          box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.45);
          transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .ncm-name-input:hover {
          background-color: #0b1120 !important;
          color: #f8f4e8 !important;
          border-color: rgba(230, 184, 92, 0.72) !important;
        }
        .ncm-name-input:focus,
        .ncm-name-input:focus-visible,
        .ncm-name-input:active {
          background-color: #0b1120 !important;
          color: #f8f4e8 !important;
          caret-color: #e6b85c !important;
          border-color: rgba(240, 198, 108, 0.92) !important;
          outline: none !important;
          box-shadow: 0 0 0 1px rgba(230, 184, 92, 0.35), 0 0 20px rgba(218, 162, 64, 0.34), inset 0 0 10px rgba(218, 162, 64, 0.12) !important;
        }
        .ncm-name-input::placeholder,
        .ncm-name-input::-webkit-input-placeholder,
        .ncm-name-input::-moz-placeholder {
          color: rgba(248, 244, 232, 0.5) !important;
          opacity: 1 !important;
        }
        .ncm-name-input:-webkit-autofill,
        .ncm-name-input:-webkit-autofill:hover,
        .ncm-name-input:-webkit-autofill:active,
        .ncm-name-input:autofill {
          -webkit-box-shadow: 0 0 0 1000px #0b1120 inset !important;
          box-shadow: 0 0 0 1000px #0b1120 inset !important;
          -webkit-text-fill-color: #f8f4e8 !important;
          background-color: #0b1120 !important;
          color: #f8f4e8 !important;
          caret-color: #e6b85c !important;
          border: 1px solid rgba(230, 184, 92, 0.45) !important;
          transition: background-color 99999s ease-in-out 0s !important;
        }
        .ncm-name-input:-webkit-autofill:focus,
        .ncm-name-input:autofill:focus {
          -webkit-box-shadow: 0 0 0 1000px #0b1120 inset, 0 0 0 1px rgba(230, 184, 92, 0.35), 0 0 20px rgba(218, 162, 64, 0.34) !important;
          box-shadow: 0 0 0 1000px #0b1120 inset, 0 0 0 1px rgba(230, 184, 92, 0.35), 0 0 20px rgba(218, 162, 64, 0.34) !important;
          -webkit-text-fill-color: #f8f4e8 !important;
          background-color: #0b1120 !important;
          color: #f8f4e8 !important;
          caret-color: #e6b85c !important;
          border-color: rgba(240, 198, 108, 0.92) !important;
          outline: none !important;
        }
      `}</style>

      {/* 1. ELECCIÓN DE NOMBRE PARA NUEVA CAMPAÑA (ESTILO MEDIEVAL-FANTASÍA AZUL MARINO / DORADO) */}
      {isOpen && !assignedSummary && (
        <div className="fixed inset-0 z-[95] overflow-hidden select-none bg-[#04060c] flex flex-col items-center justify-between p-3 sm:p-6 animate-fadeIn">
          {/* Fondo artístico desenfocado con viñeta oscura suave para separar el modal */}
          <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#04060c]">
            <div
              className="absolute inset-0 ncm-logo-float"
              style={{
                filter: isAndroid
                  ? 'brightness(0.55) saturate(0.9)'
                  : 'blur(3px) brightness(0.52) saturate(0.92)',
              }}
            >
              <FullscreenGameLogo className="opacity-80 contrast-105" />
            </div>
            <div
              className={`absolute inset-0 bg-gradient-to-tr from-[#03060f]/90 via-[#070d1c]/62 to-[#1a130a]/40 ${blurSm}`}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 50%, rgba(4, 9, 22, 0.42) 0%, rgba(3, 6, 14, 0.72) 56%, rgba(2, 4, 10, 0.94) 100%)',
              }}
            />
          </div>

          {/* Barra superior limpia (sin botón VOLVER redundante con CANCELAR) */}
          <div className="relative z-10 w-full max-w-5xl flex items-center justify-start pt-1 pointer-events-auto gap-2">
            <div
              className={`flex flex-col text-left px-4 py-2 rounded-2xl bg-[#040b1a]/92 border ${blurMd}`}
              style={{
                borderColor: 'rgba(217, 168, 72, 0.45)',
                boxShadow:
                  '0 10px 28px rgba(2, 6, 23, 0.85), 0 0 18px rgba(212, 154, 58, 0.14)',
              }}
            >
              <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-amber-200/80 uppercase drop-shadow">
                NUEVA AVENTURA • EL LEGADO
              </span>
              <h2 className="text-lg sm:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] text-[#f0c05a] uppercase">
                SÉ BIENVENIDO, VIAJERO
              </h2>
            </div>
          </div>

          {/* Tarjeta central de identidad del invocador */}
          <div
            className={`relative z-10 my-auto max-w-md w-full bg-[#040b1a]/94 border rounded-2xl p-5 sm:p-7 text-center flex flex-col items-center overflow-hidden ${blurMd}`}
            style={{
              borderColor: 'rgba(217, 168, 72, 0.48)',
              boxShadow:
                '0 24px 68px rgba(0, 0, 0, 0.9), 0 0 52px rgba(2, 6, 23, 0.96), 0 0 24px rgba(212, 154, 58, 0.14), inset 0 1px 0 rgba(251, 191, 36, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="absolute inset-0 pointer-events-none opacity-85"
              style={{
                background:
                  'radial-gradient(circle at 50% 0%, rgba(218, 160, 62, 0.12) 0%, transparent 62%)',
              }}
            />

            <div className="relative z-10 w-full flex flex-col items-center">
              <span className="text-[10px] font-mono font-bold tracking-[0.22em] text-amber-200/85 uppercase mb-1.5">
                IDENTIDAD DEL INVOCADOR
              </span>
              <p className="text-xs sm:text-sm font-serif text-[#ede2cc] mb-5 leading-relaxed">
                ¿Cuál es tu nombre antes de forjar tus 24 dados iniciales?
              </p>

              <form
                onSubmit={handleSubmitName}
                className="w-full flex flex-col items-center gap-4"
              >
                <input
                  type="text"
                  maxLength={20}
                  autoFocus
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      return;
                    }
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      handleSubmitName(e);
                    }
                  }}
                  placeholder="Escribe tu nombre..."
                  className="ncm-name-input w-full px-4 py-3 rounded-xl text-center font-serif font-bold text-sm sm:text-base"
                  style={{
                    backgroundColor: '#0b1120',
                    color: '#f8f4e8',
                    caretColor: '#e6b85c',
                  }}
                />

                <div className="grid grid-cols-2 gap-3 w-full">
                  <button
                    type="button"
                    disabled={isSubmittingName}
                    onClick={() => {
                      if (isSubmittingNameRef.current) return;
                      gameAudio.playCrispClick();
                      onClose();
                    }}
                    className="py-2.5 px-4 rounded-xl bg-[#040b1a]/92 hover:bg-[#0b1830]/95 text-[#e8dcc4] hover:text-[#fff6e0] font-serif font-bold text-xs tracking-wider border border-amber-400/45 hover:border-amber-300/85 hover:shadow-[0_0_16px_rgba(212,154,58,0.22)] transition cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed uppercase"
                  >
                    CANCELAR
                  </button>

                  <button
                    type="button"
                    disabled={isSubmittingName}
                    onClick={() => handleSubmitName()}
                    className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 text-[#090d16] font-serif font-black text-xs sm:text-sm tracking-wider border border-[#f6dfa2] shadow-[0_0_22px_rgba(218,162,64,0.34),inset_0_1px_0_rgba(255,248,220,0.48)] transition transform active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed uppercase"
                  >
                    {isSubmittingName ? 'FORJANDO...' : 'FORJAR DESTINO'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="w-full h-2" />
        </div>
      )}

      {/* 2. PANTALLA COMPLETA DE DESTINO FORJADO (ESTILO MEDIEVAL-FANTASÍA AZUL MARINO / DORADO) */}
      {assignedSummary && (
        <div className="fixed inset-0 z-[96] overflow-hidden select-none bg-[#04060c] flex flex-col items-center justify-between p-2.5 sm:p-4 md:p-5 animate-fadeIn">
          {/* FONDO MUY OSCURECIDO Y DESENFOCADO PARA EVITAR RUIDO VISUAL */}
          <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#04060c]">
            <div
              className="absolute inset-0 scale-105"
              style={{
                filter: isAndroid
                  ? 'brightness(0.28) saturate(0.75)'
                  : 'blur(12px) brightness(0.26) saturate(0.72)',
              }}
            >
              <FullscreenGameLogo className="opacity-65 contrast-105" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-tr from-[#03060f]/94 via-[#060c1a]/78 to-[#171109]/58 pointer-events-none" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 48%, rgba(4, 9, 22, 0.5) 0%, rgba(3, 6, 14, 0.8) 58%, rgba(2, 4, 10, 0.96) 100%)',
              }}
            />
            {!inspectedDie && (
              <div
                className="absolute inset-0 opacity-45 pointer-events-none"
                style={{
                  background: `radial-gradient(circle at 50% 46%, ${accentColor}1a 0%, transparent 65%)`,
                }}
              />
            )}
            {!inspectedDie && visibleMotes.map((m) => (
              <span
                key={m.id}
                className="absolute rounded-full pointer-events-none opacity-70"
                style={
                  {
                    left: `${m.leftPct}%`,
                    bottom: m.kind === 'ember' ? '3%' : `${15 + (m.id % 5) * 14}%`,
                    width: `${m.sizePx}px`,
                    height: `${m.sizePx}px`,
                    backgroundColor: m.color,
                    boxShadow: isAndroid ? undefined : `0 0 ${m.sizePx * 2.5}px ${m.color}`,
                    ['--ncm-drift' as string]: `${m.driftPx}px`,
                    animation: `${m.kind === 'ember' ? 'ncmEmberRise' : 'ncmDustFloat'} ${m.durationSec}s linear ${m.delaySec}s infinite`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* BARRA SUPERIOR */}
          <div
            className={`relative z-10 w-full max-w-6xl flex flex-wrap items-center justify-between pt-0.5 gap-2 shrink-0 ${
              inspectedDie ? 'invisible pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <div
              className={`flex flex-col text-left px-4 py-1.5 sm:py-2 rounded-2xl bg-[#040b1a]/92 border ${blurMd} ${isAndroid ? '' : 'ncm-header-pulse'}`}
              style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
            >
              <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-amber-200/80 uppercase drop-shadow">
                FORJA DEL DESTINO • MAZO INICIAL ({totalDiceCount} DADOS)
              </span>
              <h2 className="text-base sm:text-xl md:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] uppercase text-[#f0c05a]">
                ¡DESTINO FORJADO, {assignedSummary.name.toUpperCase()}!
              </h2>
            </div>

            {/* Botón Revelar Todo en la esquina superior derecha */}
            {!isRevealComplete && !isCollecting && (
              <div className="flex flex-wrap items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={handleRevealAllNow}
                  className={`px-4 py-2 rounded-xl bg-[#040b1a]/92 hover:bg-amber-950/40 text-amber-200 hover:text-amber-100 border border-amber-400/55 hover:border-amber-300/90 text-[10.5px] sm:text-xs font-serif font-bold tracking-wider shadow-[0_6px_18px_rgba(2,6,23,0.72),0_0_14px_rgba(212,154,58,0.18)] transition active:scale-95 cursor-pointer ${blurMd}`}
                >
                  REVELAR TODO ⚡
                </button>
              </div>
            )}
          </div>

          {/* ZONA CENTRAL: CONTENEDOR LIMPIO Y CUADRÍCULA 8x3 DE LOS 24 DADOS */}
          <div
            className={`relative z-10 w-full max-w-6xl flex-1 min-h-0 flex flex-col my-2 sm:my-2.5 gap-2 sm:gap-2.5 ${
              inspectedDie ? 'invisible pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {secretCodeActivatedModal && (
              <div
                className={`w-full p-2.5 sm:p-3 bg-[#040b1a]/92 border rounded-2xl shadow-[0_0_22px_rgba(212,154,58,0.22)] ${blurMd} text-center animate-pulse shrink-0`}
                style={{ borderColor: 'rgba(217, 168, 72, 0.55)' }}
              >
                <span className="font-serif font-black text-xs sm:text-sm text-amber-300 block">
                  ★ ¡CÓDIGO SHIN ACTIVADO — DESBLOQUEO TOTAL!
                </span>
                <span className="text-[10.5px] text-slate-200 font-sans mt-0.5 block">
                  4 Campañas conquistadas, todos los Luchadores en Bestiario, todos los Dados y Orbes en inventario, 10 Materiales de Forja, 10 Hechizos, Títulos, Aureolas, Nivel 20 y Logros listos para auditar en el Taller, Códice y Fragua.
                </span>
              </div>
            )}

            {/* Barra informativa centrada */}
            <div className="flex justify-center shrink-0">
              <div
                className={`inline-flex items-center justify-center px-4 sm:px-5 py-1.5 sm:py-2 rounded-xl bg-[#040b1a]/90 border ${blurMd} shadow-[0_6px_18px_rgba(2,6,23,0.68)] max-w-full`}
                style={{ borderColor: 'rgba(217, 168, 72, 0.4)' }}
              >
                <p className="text-[10.5px] sm:text-xs text-[#e8dcc4] font-sans text-center leading-snug">
                  {isCollecting
                    ? 'Transfiriendo tus dados al Taller de Campaña...'
                    : 'Toca o haz clic en cualquier dado revelado para inspeccionar sus 6 caras rúnicas y estadísticas.'}
                </p>
              </div>
            </div>

            {/* Panel contenedor sutil con borde dorado fino para la cuadrícula */}
            <div
              className={`relative flex-1 min-h-0 flex flex-col rounded-2xl bg-[#040b1a]/58 border overflow-hidden ${blurSm}`}
              style={{
                borderColor: 'rgba(217, 168, 72, 0.3)',
                boxShadow:
                  'inset 0 0 28px rgba(2, 6, 23, 0.55), 0 12px 34px rgba(2, 6, 23, 0.6)',
              }}
            >
              <div
                ref={gridScrollRef}
                className="flex-1 min-h-0 overflow-y-auto touch-pan-y p-2.5 sm:p-3 ncm-gold-scroll"
              >
                {/* Cuadrícula 8x3 en escritorio para mostrar los 24 dados completos */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 sm:gap-2.5 pb-1">
                  {summaryDice.map((die, dIdx) => {
                    const isRevealed = dIdx < revealedCount;
                    const rarityName = die.rarity?.name || 'Normal';
                    const dieCacheKey = getDieImageCacheKey(die.name, die.id, rarityName);
                    const candidateUrls = getDieImageCandidateUrls(die.name, die.id, rarityName);
                    const isLegendary = rarityName === 'Legendario';
                    const isEpic = rarityName === 'Épico';
                    const isRare = rarityName === 'Raro';
                    const isSelectedInspect = inspectedDieIdx === dIdx;
                    const rarityColor = die.rarity?.color || '#cbd5e1';

                    const cubeBg = isLegendary
                      ? 'bg-gradient-to-br from-amber-500 via-yellow-400 to-amber-600 text-black'
                      : isEpic
                      ? 'bg-gradient-to-br from-purple-600 via-fuchsia-500 to-purple-800 text-white'
                      : isRare
                      ? 'bg-gradient-to-br from-cyan-500 via-sky-400 to-blue-600 text-white'
                      : 'bg-gradient-to-br from-slate-600 via-slate-500 to-slate-700 text-white';

                    const { offsetX, offsetY } = getCollectVector(dIdx);

                    if (!isRevealed) {
                      return (
                        <div
                          key={die.id || dIdx}
                          className={`p-2 rounded-xl bg-[#040b1a]/88 border min-h-[118px] sm:min-h-[126px] flex flex-col items-center justify-center relative overflow-hidden ${blurMd} ${isAndroid ? '' : 'ncm-mystery-tile'}`}
                          style={{ borderColor: 'rgba(217, 168, 72, 0.34)' }}
                        >
                          <div
                            className="absolute inset-0 pointer-events-none opacity-65"
                            style={{
                              background:
                                'radial-gradient(circle at center, rgba(226,178,86,0.28) 0%, rgba(168,108,32,0.1) 60%, transparent 88%)',
                            }}
                          />
                          <span className="text-xl relative z-10 animate-pulse text-amber-300 drop-shadow-[0_0_10px_rgba(245,158,11,0.75)]">
                            ✦
                          </span>
                          <span className="text-[9.5px] font-mono font-bold text-amber-200/90 mt-1.5 relative z-10 tracking-widest">
                            SELLADO
                          </span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={die.id || dIdx}
                        type="button"
                        onClick={() => {
                          if (isCollecting) return;
                          gameAudio.playCrispClick();
                          setInspectedDieIdx((prev) => (prev === dIdx ? null : dIdx));
                        }}
                        className={`p-2 rounded-xl border flex flex-col justify-between text-left relative group cursor-pointer shadow-lg ${
                          isCollecting ? '' : 'ncm-die-reveal'
                        } ${
                          isSelectedInspect
                            ? 'bg-[#0c1930]/96 ring-2 ring-amber-300 border-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.55)]'
                            : isLegendary
                            ? `bg-[#141007]/95 border-amber-300 hover:border-amber-200 ring-1 ring-amber-400/55 ${isAndroid ? '' : 'ncm-legendary-card'}`
                            : isEpic
                            ? 'bg-[#0a0c1e]/94 border-purple-400/80 shadow-[0_0_16px_rgba(192,132,252,0.28)] hover:border-purple-200'
                            : isRare
                            ? 'bg-[#051024]/94 border-sky-400/60 hover:border-amber-300/80 hover:shadow-[0_0_16px_rgba(218,162,64,0.26)]'
                            : 'bg-[#050d1e]/92 border-slate-500/45 hover:border-amber-300/80 hover:shadow-[0_0_16px_rgba(218,162,64,0.26)]'
                        }`}
                        style={{
                          borderColor: isSelectedInspect
                            ? '#fcd34d'
                            : isLegendary
                            ? '#fbbf24'
                            : isEpic
                            ? '#c084fc'
                            : isRare
                            ? 'rgba(125, 211, 252, 0.58)'
                            : undefined,
                          transitionProperty: 'transform, opacity, border-color, box-shadow',
                          transitionDuration: isCollecting ? '460ms' : '180ms',
                          transitionTimingFunction: isCollecting ? 'cubic-bezier(0.55, 0.055, 0.675, 0.19)' : 'ease-out',
                          transitionDelay: isCollecting ? `${dIdx * 12}ms` : '0ms',
                          transform: isCollecting
                            ? `translate3d(${offsetX}px, ${offsetY}px, 0) scale(0.12) rotate(12deg)`
                            : 'translate3d(0, 0, 0) scale(1)',
                          opacity: isCollecting ? 0 : 1,
                        }}
                      >
                        <div
                          className={`w-full h-14 sm:h-[60px] lg:h-[66px] rounded-lg overflow-hidden relative mb-1.5 flex items-center justify-center p-1 border ${
                            isLegendary
                              ? 'bg-gradient-to-b from-amber-950/60 to-[#090704] border-amber-400/50'
                              : 'bg-[#030712]/90 border-slate-700/75 group-hover:border-amber-400/45'
                          }`}
                        >
                          <CachedImage
                            cacheKey={dieCacheKey}
                            candidateUrls={candidateUrls}
                            alt={die.name}
                            loading="eager"
                            className="w-full h-full object-contain filter drop-shadow group-hover:scale-110 transition-transform duration-200 relative z-10"
                            fallbackPlaceholder={
                              <div className={`w-10 h-10 flex items-center justify-center ${cubeBg} rounded-lg p-1`}>
                                <DieFacePips
                                  value={Math.min(6, Math.max(1, die.level || 1))}
                                  dotColor={isLegendary ? '#000000' : '#ffffff'}
                                />
                              </div>
                            }
                          />
                          {isLegendary && (
                            <span className="absolute top-0.5 left-1 z-20 text-[10px] text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)] pointer-events-none">
                              ★
                            </span>
                          )}
                          <span className="absolute top-1 right-1 z-20 opacity-0 group-hover:opacity-100 transition-opacity text-[9px] bg-black/85 px-1.5 py-0.2 rounded-full border border-amber-400/50 text-amber-200 pointer-events-none">
                            🔍
                          </span>
                        </div>

                        <div className="min-w-0 w-full">
                          <span
                            className="font-serif font-bold text-[11px] sm:text-[11.5px] leading-tight truncate block"
                            style={{
                              color: isLegendary
                                ? '#fcd34d'
                                : isEpic || isRare
                                ? rarityColor
                                : '#f8f3e6',
                            }}
                          >
                            {die.name}
                          </span>
                          <div className="flex items-center justify-between gap-1 mt-1 pt-1 border-t border-amber-500/18">
                            <span
                              className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-full border leading-none"
                              style={
                                isLegendary
                                  ? {
                                      color: '#fef08a',
                                      borderColor: 'rgba(251, 191, 36, 0.72)',
                                      backgroundColor: 'rgba(217, 119, 6, 0.28)',
                                    }
                                  : isEpic || isRare
                                  ? {
                                      color: rarityColor,
                                      borderColor: `${rarityColor}66`,
                                      backgroundColor: `${rarityColor}1e`,
                                    }
                                  : {
                                      color: '#e2e8f0',
                                      borderColor: 'rgba(148, 163, 184, 0.5)',
                                      backgroundColor: 'rgba(100, 116, 139, 0.22)',
                                    }
                              }
                            >
                              {rarityName}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold leading-none ${
                                isLegendary ? 'text-amber-200' : 'text-[#d8ccb4]'
                              }`}
                            >
                              {die.rarity?.slots ?? 0}R
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Degradado inferior sutil solo cuando hay más tarjetas debajo del scroll */}
              {hasScrollBelow && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#040b1a] via-[#040b1a]/65 to-transparent z-20"
                />
              )}
            </div>
          </div>

          {/* PIE DE PANTALLA */}
          <div
            className={`relative z-10 w-full max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1 pb-0.5 shrink-0 ${
              inspectedDie ? 'invisible pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {/* Tarjeta informativa izquierda */}
            <div
              className={`flex-1 w-full sm:max-w-xl px-4 py-2 rounded-2xl bg-[#040b1a]/92 border ${blurMd} text-left shadow-[0_8px_24px_rgba(2,6,23,0.75)] flex items-center gap-3`}
              style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
            >
              <div className="min-w-0">
                {assignedSummary.hasLegendary ? (
                  <>
                    <span className="text-xs font-serif font-black text-[#f0c05a] block truncate">
                      ★ ¡DADO LEGENDARIO OBTENIDO! (3 ranuras doradas)
                    </span>
                    <span className="text-[10.5px] text-[#e2d6be] font-sans block truncate">
                      {assignedSummary.hasEpic
                        ? 'Además incluye Dado Épico (2 ranuras) • Toca un dado para ver sus 6 caras.'
                        : 'Podrás engarzar hasta 3 orbes elementales en el Taller de Dados.'}
                    </span>
                  </>
                ) : assignedSummary.hasEpic ? (
                  <>
                    <span className="text-xs font-serif font-black text-purple-300 block truncate">
                      ✦ ¡DADO ÉPICO OBTENIDO! (2 ranuras de orbes)
                    </span>
                    <span className="text-[10.5px] text-[#e2d6be] font-sans block truncate">
                      Equípale orbes en el Taller para potenciar tus invocaciones.
                    </span>
                  </>
                ) : (
                  <span className="text-[10.5px] sm:text-xs text-[#e8dcc4] font-sans block truncate">
                    Fusión, orbes y preajustes disponibles en el Taller del Campamento.
                  </span>
                )}
              </div>
            </div>

            {/* Botón principal dorado/ámbar cálido */}
            <button
              type="button"
              disabled={isCollecting}
              onClick={handleEnterCamp}
              className="w-full sm:w-auto flex items-center justify-center gap-2 py-2.5 px-6 sm:px-7 rounded-xl bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 text-[#090d16] border border-[#f6dfa2] shadow-[0_0_24px_rgba(218,162,64,0.38),inset_0_1px_0_rgba(255,248,220,0.48)] transition-all duration-200 transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-60"
            >
              <span className="text-xs sm:text-sm font-black font-serif tracking-widest uppercase">
                {isCollecting
                  ? `GUARDANDO ${totalDiceCount} DADOS...`
                  : 'ENTRAR AL CAMPAMENTO'}
              </span>
            </button>
          </div>

          {/* SUBMODAL INSPECTOR DETALLADO */}
          {inspectedDie && inspectedDieIdx !== null && (
            <div
              className="fixed inset-0 z-[105] flex flex-col items-center justify-between gap-4 sm:gap-5 p-3 sm:p-6 select-none bg-[#04060c] overflow-hidden animate-fadeIn"
              onClick={() => {
                gameAudio.playCrispClick();
                setInspectedDieIdx(null);
              }}
            >
              {/* Fondo atmosférico oscurecido y desenfocado (cohesión con el resto de pantallas) */}
              <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#04060c]">
                <div
                  className="absolute inset-0 scale-105"
                  style={{
                    filter: isAndroid
                      ? 'brightness(0.24) saturate(0.72)'
                      : 'blur(12px) brightness(0.22) saturate(0.7)',
                  }}
                >
                  <FullscreenGameLogo className="opacity-65 contrast-105" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-tr from-[#03060f]/94 via-[#060c1a]/76 to-[#171109]/55 pointer-events-none" />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(ellipse at 50% 48%, rgba(4, 9, 22, 0.45) 0%, rgba(3, 6, 14, 0.8) 58%, rgba(2, 4, 10, 0.96) 100%)',
                  }}
                />
              </div>

              {/* Barra superior */}
              <div
                className="relative z-10 w-full max-w-5xl flex items-center justify-between pt-0.5 pointer-events-auto gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className={`flex flex-col text-left px-4 py-2 rounded-2xl bg-[#040b1a]/92 border shadow-lg ${blurMd}`}
                  style={{
                    borderColor: 'rgba(217, 168, 72, 0.45)',
                    boxShadow:
                      '0 10px 28px rgba(2, 6, 23, 0.85), 0 0 16px rgba(212, 154, 58, 0.14)',
                  }}
                >
                  <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-amber-200/80 uppercase drop-shadow">
                    INSPECCIÓN DE DADO • #{inspectedDieIdx + 1}/{totalDiceCount}
                  </span>
                  <h2 className="text-lg sm:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,1)] uppercase text-[#f0c05a]">
                    {inspectedDie.name}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setInspectedDieIdx(null);
                  }}
                  className={`inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-full border border-amber-400/45 hover:border-amber-300/85 text-amber-100 hover:text-white outline-none focus:outline-none transition-all duration-200 active:scale-95 cursor-pointer group ${blurMd} shrink-0`}
                  style={{
                    backgroundColor: 'rgba(4, 11, 26, 0.92)',
                    boxShadow:
                      '0 0 24px rgba(2, 6, 23, 0.85), 0 0 12px rgba(212, 154, 58, 0.16)',
                  }}
                  aria-label="Cerrar inspector de dado"
                >
                  <span
                    aria-hidden="true"
                    className="text-sm sm:text-base font-sans font-bold leading-none text-amber-300 group-hover:-translate-x-0.5 transition-transform"
                  >
                    ←
                  </span>
                  <span className="font-serif font-bold tracking-[0.16em] text-[10.5px] sm:text-xs uppercase leading-none text-amber-100/95 group-hover:text-amber-200 transition-colors">
                    VOLVER
                  </span>
                </button>
              </div>

              {/* Contenedor central de observación */}
              <div
                className={`relative z-10 w-full max-w-xl my-auto flex flex-col bg-[#040b1a]/94 border rounded-2xl overflow-hidden ${blurMd} max-h-[calc(100dvh-132px)] sm:max-h-[calc(100dvh-148px)] pointer-events-auto`}
                style={{
                  borderColor: 'rgba(217, 168, 72, 0.45)',
                  boxShadow:
                    '0 22px 60px rgba(0, 0, 0, 0.9), 0 0 46px rgba(2, 6, 23, 0.94), 0 0 20px rgba(212, 154, 58, 0.14), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  ref={inspectScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto touch-pan-y ncm-inspect-scroll my-1.5 mr-1.5 pl-4 sm:pl-5 pr-2.5 sm:pr-3 py-2.5 sm:py-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-3.5 border-b border-amber-500/20 pb-2.5">
                    <div
                      className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl bg-[#071124] border overflow-hidden shrink-0 flex items-center justify-center p-1.5"
                      style={{
                        borderColor: 'rgba(217, 168, 72, 0.55)',
                        boxShadow:
                          'inset 0 0 12px rgba(212, 154, 58, 0.14), 0 4px 14px rgba(0, 0, 0, 0.5)',
                      }}
                    >
                      <CachedImage
                        cacheKey={getDieImageCacheKey(
                          inspectedDie.name,
                          inspectedDie.id,
                          inspectedDie.rarity?.name
                        )}
                        candidateUrls={getDieImageCandidateUrls(
                          inspectedDie.name,
                          inspectedDie.id,
                          inspectedDie.rarity?.name
                        )}
                        alt={inspectedDie.name}
                        loading="eager"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 text-left flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border leading-tight"
                          style={
                            (inspectedDie.rarity?.name || 'Normal') === 'Normal'
                              ? {
                                  color: '#e2e8f0',
                                  borderColor: 'rgba(148, 163, 184, 0.5)',
                                  backgroundColor: 'rgba(100, 116, 139, 0.22)',
                                }
                              : {
                                  color: inspectedDie.rarity?.color,
                                  borderColor: `${inspectedDie.rarity?.color}70`,
                                  backgroundColor: `${inspectedDie.rarity?.color}20`,
                                }
                          }
                        >
                          {inspectedDie.rarity?.name || 'Normal'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-200/95">
                          <svg
                            viewBox="0 0 24 24"
                            className="w-3.5 h-3.5 shrink-0 text-amber-300"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.85"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
                            <path d="M2 9h20" />
                            <path d="M10 3l-2 6 4 12 4-12-2-6" />
                          </svg>
                          <span>
                            {inspectedDie.rarity?.slots ?? 0}{' '}
                            {(inspectedDie.rarity?.slots ?? 0) === 1 ? 'ranura de orbe' : 'ranuras de orbes'}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] text-slate-300">
                        <span className="text-slate-300/85 font-serif font-bold">Ranuras:</span>
                        {(inspectedDie.rarity?.slots ?? 0) === 0 ? (
                          <span className="text-slate-300/75 italic">Sin ranuras (fusiona 3 en el Taller)</span>
                        ) : (
                          Array.from({ length: inspectedDie.rarity?.slots ?? 0 }).map((_, sIdx) => (
                            <span
                              key={sIdx}
                              className="w-4 h-4 rounded-full border border-dashed border-amber-400/70 bg-slate-900 inline-flex items-center justify-center text-[8px] text-amber-300"
                            >
                              ◇
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Las 6 Caras del Dado */}
                  <div className="text-left">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300 block mb-1.5">
                      Caras Rúnicas del Dado (1 – 6):
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[1, 2, 3, 4, 5, 6].map((faceVal) => {
                        const creature = CATALOG_CREATURES_J1.find((c) => c.nivel === faceVal);
                        const titan = CATALOG_ASCENDED_TITANS.find((t) => t.id === faceVal);
                        const baseStats = calculateCreatureStats(faceVal, 1);

                        return (
                          <div
                            key={faceVal}
                            className="p-2 rounded-xl bg-[#071124]/88 border border-amber-500/20 flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="w-6 h-6 rounded-md bg-slate-900 border border-amber-500/45 p-0.5 shrink-0">
                                <DieFacePips value={faceVal} dotColor="#f0c05a" />
                              </div>
                              <span className="text-[9px] font-mono font-bold text-slate-300">
                                Cara {faceVal} • Nv. {faceVal}
                              </span>
                            </div>
                            <span className="font-serif font-bold text-[10px] text-slate-100 truncate">
                              {creature?.nombre || `Guardián Nv. ${faceVal}`}
                            </span>
                            <div className="flex items-center justify-between text-[9px] font-mono">
                              <span className="text-emerald-400">{baseStats.hp} HP</span>
                              <span className="text-rose-400">{baseStats.atk} ATK</span>
                              <span className="text-sky-300">{creature?.mov ?? 1} MOV</span>
                            </div>
                            {titan && (
                              <span className="text-[8.5px] text-amber-300/90 font-sans truncate border-t border-amber-500/15 pt-0.5">
                                Triple: {titan.name}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-300 font-sans leading-snug bg-[#071124]/80 border border-amber-500/20 rounded-xl p-2 text-center">
                    Empareja 2 caras iguales para invocar la criatura de ese nivel (el 3.er dado define su Rango de Maestría) o consigue un triple idéntico para despertar un Titán Ascendido.
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setInspectedDieIdx((prev) =>
                          prev === null ? 0 : (prev - 1 + totalDiceCount) % totalDiceCount
                        );
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#071124]/92 hover:bg-amber-950/35 text-[#e8dcc4] hover:text-amber-100 border border-amber-400/40 hover:border-amber-300/80 text-[10.5px] font-serif font-bold cursor-pointer active:scale-95 transition"
                    >
                      ◀ Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setInspectedDieIdx((prev) =>
                          prev === null ? 0 : (prev + 1) % totalDiceCount
                        );
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#071124]/92 hover:bg-amber-950/35 text-[#e8dcc4] hover:text-amber-100 border border-amber-400/40 hover:border-amber-300/80 text-[10.5px] font-serif font-bold cursor-pointer active:scale-95 transition"
                    >
                      Siguiente ▶
                    </button>
                  </div>
                </div>

                {/* Degradado oscuro sutil en el borde inferior cuando hay contenido oculto bajo scroll */}
                {inspectHasScrollBelow && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#040b1a] via-[#040b1a]/70 to-transparent z-20"
                  />
                )}
              </div>

              <div className="w-full h-0.5 shrink-0" />
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default NewCampaignModal;
