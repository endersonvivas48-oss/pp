import React, { useState, useEffect, useRef, useMemo } from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { CachedImage } from './CachedImage';
import { useResolvedDialoguePortraitUrls } from './npcPortraitResolver';
import { resolveNpcSpriteProfileBySpeaker } from './npcSpriteRegistry';
import { renderNpcPortraitDataUrl } from './npcSpriteDrawer';
import { CityDialogueChainStep, CityDialogueConditionSeal } from './types';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_HEADER_STRONG_STYLE,
  GOLD_BOX_SOLID_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  hasActiveEscapeLayerAtLeast,
} from './MenuShell';
import { ChevronIcon, CrossedSwordsIcon, LockIcon, PlayTriangleIcon, StarIcon } from './UiIcons';

export interface TypewriterDialogueProps {
  speaker: string;
  role?: string;
  fullText: string;
  rewardNote?: string;
  avatarIcon?: string;
  avatarImgUrl?: string;
  candidateAvatarUrls?: string[];
  color?: string;
  actionText?: string;
  onAction?: () => void;
  secondaryActionText?: string;
  onSecondaryAction?: () => void;
  onClose: () => void;
  voicePitch?: number; // pitch variation
  variant?: 'default' | 'smt_story';
  chainSteps?: CityDialogueChainStep[];
  conditionSeal?: CityDialogueConditionSeal;
  lockedActionText?: string;
}

const MAGATSUHI_PARTICLE_SEEDS = [
  { left: '6%', size: 4, delay: '0s', dur: '3.2s', drift: '-6px' },
  { left: '14%', size: 6, delay: '0.7s', dur: '4.1s', drift: '8px' },
  { left: '24%', size: 3, delay: '1.3s', dur: '3.6s', drift: '-4px' },
  { left: '36%', size: 5, delay: '0.4s', dur: '4.5s', drift: '10px' },
  { left: '49%', size: 4, delay: '1.8s', dur: '3.4s', drift: '-8px' },
  { left: '62%', size: 6, delay: '0.9s', dur: '4.2s', drift: '6px' },
  { left: '74%', size: 3, delay: '1.5s', dur: '3.8s', drift: '-5px' },
  { left: '85%', size: 5, delay: '0.2s', dur: '4.4s', drift: '9px' },
  { left: '93%', size: 4, delay: '1.1s', dur: '3.5s', drift: '-7px' },
];

export function TypewriterDialogue({
  speaker,
  role,
  fullText,
  rewardNote,
  avatarIcon = '💬',
  avatarImgUrl,
  candidateAvatarUrls,
  color = '#38bdf8',
  actionText,
  onAction,
  secondaryActionText,
  onSecondaryAction,
  onClose,
  voicePitch = 1,
  variant = 'default',
  chainSteps,
  conditionSeal,
  lockedActionText,
}: TypewriterDialogueProps) {
  const isSmtStory = variant === 'smt_story';
  const hasChain = Boolean(chainSteps && chainSteps.length > 0);
  const [chainIdx, setChainIdx] = useState(0);

  const chainKey = useMemo(
    () =>
      chainSteps
        ? chainSteps.map((s) => `${s.speaker}|${s.text.slice(0, 24)}`).join('||')
        : '',
    [chainSteps]
  );

  useEffect(() => {
    setChainIdx(0);
  }, [chainKey, speaker, fullText]);

  const currentStep = hasChain && chainSteps ? chainSteps[chainIdx] || chainSteps[0] : null;
  const activeSpeaker = currentStep ? currentStep.speaker : speaker;
  const activeRole = currentStep ? currentStep.role : role;
  const activeFullText = currentStep ? currentStep.text : fullText;
  const activeColor = currentStep?.color || color || '#38bdf8';
  const isPlayerLine = Boolean(currentStep?.isPlayer);
  const isTacticalGuideLine = Boolean(currentStep?.isTacticalGuide);
  const isLastChainStep = !hasChain || !chainSteps || chainIdx >= chainSteps.length - 1;

  const [displayedText, setDisplayedText] = useState('');
  const [isFinished, setIsFinished] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const textIndexRef = useRef(0);
  const fullTextRef = useRef(activeFullText);
  fullTextRef.current = activeFullText;
  const voicePitchRef = useRef(voicePitch);
  voicePitchRef.current = isPlayerLine ? 1.15 : isTacticalGuideLine ? 0.9 : voicePitch;
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textScrollRef = useRef<HTMLDivElement | null>(null);
  const lastToneTimeRef = useRef<number>(0);
  const isAndroid = isAndroidDevice();

  const isLockedFinalAction = Boolean(
    isLastChainStep && conditionSeal && !conditionSeal.isUnlocked && actionText && onAction
  );

  const isFinishedRef = useRef(isFinished);
  isFinishedRef.current = isFinished;
  const advanceRef = useRef<() => void>(() => {});

  const effectiveCandidateUrls = currentStep?.candidateAvatarUrls ?? candidateAvatarUrls;
  const effectiveAvatarImgUrl = currentStep?.avatarImgUrl ?? avatarImgUrl;

  const baseCandidates = (
    effectiveCandidateUrls && effectiveCandidateUrls.length > 0
      ? effectiveCandidateUrls
      : effectiveAvatarImgUrl
      ? [effectiveAvatarImgUrl]
      : []
  ).filter(Boolean);

  const resolvedCandidates = useResolvedDialoguePortraitUrls(activeSpeaker, baseCandidates);

  const safeSpeakerKey = (activeSpeaker || 'speaker')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '_');
  const avatarCacheKey = `dialogue_portrait_v3_${safeSpeakerKey}`;

  const proceduralPortraitFallbackUrl = useMemo(() => {
    const profile = resolveNpcSpriteProfileBySpeaker(activeSpeaker);
    if (!profile) return '';
    return renderNpcPortraitDataUrl(profile, activeColor);
  }, [activeSpeaker, activeColor]);
  const isLongText = activeFullText.length > 130;

  useEffect(() => {
    setDisplayedText('');
    setIsFinished(false);
    setIsExpanded(false);
    textIndexRef.current = 0;
    if (timeoutIdRef.current) {
      clearTimeout(timeoutIdRef.current);
    }

    const tick = () => {
      if (textIndexRef.current < fullTextRef.current.length) {
        textIndexRef.current++;
        const nextChar = fullTextRef.current[textIndexRef.current - 1];
        setDisplayedText(fullTextRef.current.slice(0, textIndexRef.current));

        // Pequeño tintineo vocal con variación de tono (throttled en Android)
        const minToneIntervalMs = isAndroid ? 95 : 42;
        const stepModulo = isAndroid ? 3 : 2;
        if (textIndexRef.current % stepModulo === 0 && nextChar !== ' ') {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (now - lastToneTimeRef.current >= minToneIntervalMs) {
            lastToneTimeRef.current = now;
            try {
              gameAudio.playHoverMicroTone(voicePitchRef.current);
            } catch (_) {}
          }
        }

        const delay =
          nextChar === '.' || nextChar === '!' || nextChar === '?'
            ? 72
            : nextChar === ','
            ? 42
            : 22;
        timeoutIdRef.current = setTimeout(tick, delay);
      } else {
        setIsFinished(true);
      }
    };

    timeoutIdRef.current = setTimeout(tick, 35);

    return () => {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
    };
  }, [activeFullText, activeSpeaker, chainIdx, isAndroid]);

  useEffect(() => {
    if (!isFinished && textScrollRef.current) {
      textScrollRef.current.scrollTop = textScrollRef.current.scrollHeight;
    }
  }, [displayedText, isFinished]);

  const handleFastForward = () => {
    if (!isFinishedRef.current) {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
      textIndexRef.current = fullTextRef.current.length;
      setDisplayedText(fullTextRef.current);
      setIsFinished(true);
      gameAudio.playCrispClick();
    }
  };

  const handleAdvanceOrConfirm = () => {
    if (!isFinishedRef.current) {
      handleFastForward();
      return;
    }
    if (hasChain && chainSteps && chainIdx < chainSteps.length - 1) {
      gameAudio.playCrispClick();
      setChainIdx((prev) => prev + 1);
      return;
    }
    if (isLockedFinalAction) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playConfirmSelect();
    if (actionText && onAction) {
      onAction();
    } else {
      onClose();
    }
  };
  advanceRef.current = handleAdvanceOrConfirm;

  // Soporte de teclado (Enter / Espacio para acelerar o avanzar)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.MODAL)) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl && targetEl.closest('button, input, textarea, select')) return;

      e.preventDefault();
      e.stopPropagation();
      advanceRef.current();
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleBoxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isFinished) {
      handleFastForward();
    } else if (hasChain && chainSteps && chainIdx < chainSteps.length - 1) {
      gameAudio.playCrispClick();
      setChainIdx((prev) => prev + 1);
    } else if (!actionText && !secondaryActionText) {
      gameAudio.playCrispClick();
      onClose();
    }
  };

  if (isSmtStory) {
    const particlesToRender = isAndroid
      ? MAGATSUHI_PARTICLE_SEEDS.slice(0, 5)
      : MAGATSUHI_PARTICLE_SEEDS;
    const speakerLabel = (activeSpeaker || '').trim() || 'CRÓNICA';
    const cleanLockedLabel = (lockedActionText || 'Sello Bloqueado').replace(/^🔒\s*/, '').trim();
    const rawPrimaryLabel = !isLastChainStep
      ? 'Siguiente Línea'
      : isLockedFinalAction
      ? cleanLockedLabel
      : (actionText || 'Continuar').trim();
    const hasPrimarySwords =
      isLastChainStep &&
      !isLockedFinalAction &&
      (/^⚔️?\s*/.test(rawPrimaryLabel) || /retar a duelo/i.test(rawPrimaryLabel));
    const cleanPrimaryLabel = rawPrimaryLabel.replace(/^⚔️?\s*/, '').trim();

    return (
      <div
        className="relative w-[96vw] max-w-4xl mb-2 sm:mb-4 pointer-events-auto select-none font-sans"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={handleBoxClick}
      >
        <style>{`
          @keyframes smtMagatsuhiRise {
            0% {
              transform: translate3d(0, 14px, 0) scale(0.7);
              opacity: 0;
            }
            20% {
              opacity: 0.55;
            }
            80% {
              opacity: 0.35;
            }
            100% {
              transform: translate3d(var(--smt-drift, 6px), -95px, 0) scale(1.15);
              opacity: 0;
            }
          }
          @keyframes smtPortraitSlideIn {
            0% {
              transform: translate3d(-44px, 0, 0) scale(0.92);
              opacity: 0;
            }
            100% {
              transform: translate3d(0, 0, 0) scale(1);
              opacity: 1;
            }
          }
          @keyframes smtSilhouetteFlash {
            0% {
              opacity: 0.72;
            }
            45% {
              opacity: 0.36;
            }
            100% {
              opacity: 0;
            }
          }
          @keyframes smtPortraitBreathe {
            0%, 100% {
              transform: translate3d(0, 0px, 0) scale(1);
            }
            50% {
              transform: translate3d(0, -3.5px, 0) scale(1.022);
            }
          }
          @keyframes smtNextLineBlink {
            0%, 49% {
              opacity: 1;
              transform: translateY(0px);
            }
            50%, 100% {
              opacity: 0.25;
              transform: translateY(2px);
            }
          }
          .smt-portrait-slide {
            animation: smtPortraitSlideIn 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
          }
          .smt-silhouette-flash {
            animation: smtSilhouetteFlash 0.44s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          .smt-portrait-breathe {
            animation: smtPortraitBreathe 3.4s ease-in-out infinite;
          }
          .smt-next-blink {
            animation: smtNextLineBlink 0.9s steps(2, start) infinite;
          }
        `}</style>

        {/* --- BARRA SUPERIOR EQUILIBRADA: IDENTIDAD DEL PERSONAJE + PROGRESO + ACCIONES --- */}
        <div className="relative flex flex-wrap items-end justify-between gap-2 px-1.5 sm:px-4 mb-[-8px] z-20">
          {/* Nombre del personaje y rol (izquierda, sobre el retrato) */}
          <div
            className={`inline-flex items-baseline gap-2.5 text-[#f0c05a] px-3.5 sm:px-4.5 py-1.5 rounded-xl border border-l-[3px] max-w-full sm:max-w-[52%] ${
              isAndroid ? '' : 'backdrop-blur-md'
            }`}
            style={{
              ...GOLD_BOX_HEADER_STRONG_STYLE,
              borderLeftColor: '#e2b659',
            }}
          >
            <span className="text-xs sm:text-base font-serif font-black tracking-wider uppercase text-[#f0c05a] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] truncate">
              {speakerLabel}
            </span>
            {activeRole && (
              <span
                className="text-[9px] sm:text-[10px] font-mono font-bold tracking-[0.14em] uppercase truncate shrink-0 max-w-[140px] sm:max-w-[200px]"
                style={{ color: 'rgba(232, 214, 174, 0.85)' }}
              >
                {activeRole}
              </span>
            )}
          </div>

          {/* Indicador de rombos + botones (derecha) */}
          <div
            className="flex flex-wrap items-center justify-end gap-1.5 pb-1 ml-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {hasChain && chainSteps && (
              <div
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[9.5px] font-mono font-bold text-[#e8d6ae] ${
                  isAndroid ? '' : 'backdrop-blur-md'
                }`}
                style={{
                  backgroundColor: 'rgba(10, 16, 30, 0.9)',
                  borderColor: 'rgba(217, 168, 72, 0.42)',
                }}
              >
                {chainSteps.map((_, idx) => (
                  <span
                    key={idx}
                    className="w-2 h-2 transition-all"
                    style={{
                      backgroundColor:
                        idx === chainIdx
                          ? '#f0c05a'
                          : idx < chainIdx
                          ? '#d8ccb4'
                          : 'rgba(217, 168, 72, 0.18)',
                      boxShadow: idx === chainIdx ? '0 0 6px rgba(240, 192, 90, 0.65)' : undefined,
                      transform: idx === chainIdx ? 'rotate(45deg) scale(1.15)' : 'rotate(45deg)',
                    }}
                  />
                ))}
                <span className="ml-0.5 leading-none">
                  {chainIdx + 1}/{chainSteps.length}
                </span>
              </div>
            )}

            {isLongText && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  setIsExpanded((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1 mr-1.5 sm:mr-2 px-2.5 py-1.5 rounded-lg text-[10px] font-serif font-bold tracking-wider uppercase border transition whitespace-nowrap ${GOLD_SECONDARY_BTN_CLASS} ${
                  isAndroid ? '' : 'backdrop-blur-md'
                }`}
                style={{ borderColor: GOLD_PANEL_INNER_STYLE.borderColor }}
              >
                <ChevronIcon direction={isExpanded ? 'up' : 'down'} className="w-3 h-3 text-[#e8d6ae]" />
                <span>{isExpanded ? 'Contraer' : 'Ampliar'}</span>
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleAdvanceOrConfirm();
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-1.5 rounded-xl font-serif font-black text-[11px] sm:text-xs tracking-[0.08em] uppercase border transition-all duration-200 whitespace-nowrap ${
                isLockedFinalAction
                  ? 'bg-[#2a1216]/95 text-[#e6b2b0] border-[#8f4949]/75 cursor-not-allowed'
                  : GOLD_PRIMARY_BTN_CLASS
              }`}
            >
              {isLockedFinalAction && <LockIcon className="w-3.5 h-3.5 text-[#e6b2b0]" />}
              {hasPrimarySwords && <CrossedSwordsIcon className="w-3.5 h-3.5 text-[#090d16]" />}
              <span>{cleanPrimaryLabel}</span>
              {!isLastChainStep && <PlayTriangleIcon className="w-3 h-3 text-[#090d16]" />}
            </button>

            {secondaryActionText && onSecondaryAction && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  onSecondaryAction();
                }}
                className={`px-3.5 py-1.5 rounded-lg font-serif font-bold text-[10.5px] sm:text-xs tracking-wider uppercase border transition whitespace-nowrap ${GOLD_SECONDARY_BTN_CLASS} ${
                  isAndroid ? '' : 'backdrop-blur-md'
                }`}
              >
                {secondaryActionText}
              </button>
            )}
          </div>
        </div>

        {/* --- CAJA PRINCIPAL DE DIÁLOGO (AZUL MARINO OSCURO + BORDE DORADO FINO) --- */}
        <div
          className={`relative rounded-2xl overflow-hidden border px-4 sm:px-7 pt-6 sm:pt-7 pb-5 sm:pb-6 flex flex-row items-center gap-3.5 sm:gap-5 ${
            isAndroid ? '' : 'backdrop-blur-md'
          }`}
          style={GOLD_BOX_SOLID_STYLE}
        >
          {/* Línea superior sutil en dorado/ámbar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[1px] pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(217, 168, 72, 0.15) 0%, rgba(240, 192, 90, 0.65) 45%, rgba(217, 168, 72, 0.15) 100%)',
            }}
          />

          {/* Partículas ambientales sutiles en dorado tenue */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
            {particlesToRender.map((p, pIdx) => (
              <span
                key={pIdx}
                className="absolute bottom-0 rounded-full"
                style={
                  {
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    backgroundColor: '#e8c675',
                    boxShadow: `0 0 ${p.size * 2.5}px rgba(232, 198, 117, 0.45)`,
                    '--smt-drift': p.drift,
                    animation: `smtMagatsuhiRise ${p.dur} linear ${p.delay} infinite`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* Retrato Animado con marco dorado fino */}
          <div
            key={`smt_portrait_${activeSpeaker}_${chainIdx}`}
            className="relative z-10 w-16 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl overflow-hidden bg-[#050b18] border shadow-lg flex items-center justify-center smt-portrait-slide"
            style={{
              borderColor: 'rgba(217, 168, 72, 0.58)',
              boxShadow:
                '0 8px 22px rgba(2, 6, 23, 0.85), inset 0 1px 0 rgba(251, 191, 36, 0.14)',
            }}
          >
            <div className="w-full h-full smt-portrait-breathe">
              <CachedImage
                key={`${avatarCacheKey}_${resolvedCandidates[0] || 'fallback'}`}
                cacheKey={avatarCacheKey}
                candidateUrls={resolvedCandidates}
                alt={activeSpeaker}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover object-top scale-105"
                fallbackPlaceholder={
                  proceduralPortraitFallbackUrl ? (
                    <img
                      src={proceduralPortraitFallbackUrl}
                      alt={activeSpeaker}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-2xl sm:text-3xl">{avatarIcon}</span>
                  )
                }
              />
            </div>

            {/* Destello suave de entrada al cambiar de personaje */}
            <div
              className="absolute inset-0 pointer-events-none smt-silhouette-flash"
              style={{
                background:
                  'linear-gradient(135deg, rgba(255, 248, 220, 0.85) 0%, rgba(217, 168, 72, 0.55) 70%, rgba(255, 248, 220, 0.85) 100%)',
                mixBlendMode: 'screen',
              }}
            />
          </div>

          {/* Texto Encadenado con Scroll Seguro y Cursor Dorado */}
          <div
            ref={textScrollRef}
            className={`relative z-10 flex-1 min-w-0 pr-8 ${
              isExpanded ? 'max-h-[40dvh] sm:max-h-[34dvh]' : 'max-h-28 sm:max-h-36'
            } overflow-y-auto touch-pan-y cursor-pointer [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden transition-all duration-200`}
          >
            <p
              className={`text-sm sm:text-lg md:text-xl font-medium tracking-wide drop-shadow min-h-[2.75rem] sm:min-h-[3.5rem] leading-relaxed whitespace-pre-wrap break-words ${
                isTacticalGuideLine
                  ? 'text-[#f5dfa6]'
                  : isPlayerLine
                  ? 'text-[#f0e6d2]'
                  : 'text-[#f3ecdc]'
              }`}
            >
              {displayedText}
              {!isFinished && (
                <span
                  className="inline-block w-2 sm:w-2.5 h-4 sm:h-6 ml-1 animate-pulse align-middle rounded-[1px]"
                  style={{
                    backgroundColor: '#f0c05a',
                    boxShadow: '0 0 8px rgba(240, 192, 90, 0.55)',
                  }}
                />
              )}
            </p>
          </div>

          {/* Indicador parpadeante de siguiente línea / cierre en dorado */}
          {isFinished && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleAdvanceOrConfirm();
              }}
              aria-label={isLastChainStep ? 'Confirmar diálogo' : 'Siguiente línea'}
              className="absolute right-4 sm:right-6 bottom-2.5 sm:bottom-3.5 z-20 cursor-pointer p-1 text-[#f0c05a] hover:text-[#fae29c] smt-next-blink"
            >
              <ChevronIcon direction="down" strokeWidth={3} className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const rawActionLabel = actionText || 'Continuar';
  const showCrossedSwordsIcon =
    /^⚔️?\s*/.test(rawActionLabel) || /retar a duelo/i.test(rawActionLabel);
  const cleanActionLabel = rawActionLabel.replace(/^⚔️?\s*/, '').trim();

  return (
    <div
      className="relative w-[96vw] max-w-4xl mb-2 sm:mb-4 pointer-events-auto select-none font-sans animate-fadeIn"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleBoxClick}
    >
      {/* --- PLACA DE IDENTIFICACIÓN DEL PERSONAJE (Superior Izquierda) --- */}
      <div
        className={`relative sm:absolute sm:-top-5 left-2 sm:left-6 z-20 inline-flex items-baseline gap-2.5 text-[#f0c05a] px-4 sm:px-5 py-1.5 rounded-xl border border-l-[3px] max-w-[90%] sm:max-w-[66%] -mb-1 sm:mb-0 ${
          isAndroid ? '' : 'backdrop-blur-md'
        }`}
        style={{
          ...GOLD_BOX_HEADER_STRONG_STYLE,
          borderLeftColor: '#e2b659',
        }}
      >
        <span className="text-sm sm:text-base md:text-lg font-serif font-black tracking-wider uppercase text-[#f0c05a] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] truncate">
          {activeSpeaker}
        </span>
        {activeRole && (
          <span
            className="text-[9.5px] sm:text-[10.5px] font-mono font-bold tracking-[0.16em] uppercase truncate shrink-0 max-w-[180px] sm:max-w-[260px]"
            style={{ color: 'rgba(232, 214, 174, 0.86)' }}
          >
            {activeRole}
          </span>
        )}
      </div>

      {/* --- BOTONES DE ACCIÓN EN EL BORDE SUPERIOR DERECHO --- */}
      <div
        className="sm:absolute sm:-top-4 right-2 sm:right-6 z-20 flex flex-wrap items-center justify-end gap-2 mb-1.5 sm:mb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {isLongText && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              gameAudio.playCrispClick();
              setIsExpanded((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1 mr-1.5 sm:mr-2 px-2.5 py-1.5 rounded-lg text-[10px] font-serif font-bold tracking-wider uppercase border transition whitespace-nowrap ${GOLD_SECONDARY_BTN_CLASS} ${
              isAndroid ? '' : 'backdrop-blur-md'
            }`}
            style={{ borderColor: GOLD_PANEL_INNER_STYLE.borderColor }}
          >
            <ChevronIcon
              direction={isExpanded ? 'up' : 'down'}
              className="w-3 h-3 text-[#e8d6ae]"
            />
            <span>{isExpanded ? 'Contraer' : 'Ampliar'}</span>
          </button>
        )}

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleAdvanceOrConfirm();
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-1.5 rounded-xl font-serif font-black text-[11px] sm:text-xs tracking-[0.08em] uppercase border transition-all duration-200 whitespace-nowrap ${GOLD_PRIMARY_BTN_CLASS}`}
        >
          {showCrossedSwordsIcon && <CrossedSwordsIcon className="w-3.5 h-3.5 text-[#090d16]" />}
          <span>{cleanActionLabel}</span>
        </button>

        {secondaryActionText && onSecondaryAction && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              gameAudio.playConfirmSelect();
              onSecondaryAction();
            }}
            className={`px-4 sm:px-5 py-1.5 rounded-xl font-serif font-bold text-[11px] sm:text-xs tracking-wider uppercase border transition whitespace-nowrap ${GOLD_SECONDARY_BTN_CLASS}`}
          >
            {secondaryActionText}
          </button>
        )}
      </div>

      {/* --- CAJA PRINCIPAL DE DIÁLOGO --- */}
      <div
        className={`relative rounded-2xl border overflow-hidden px-4 sm:px-7 pt-6 sm:pt-7 pb-5 sm:pb-6 flex flex-row items-center gap-3.5 sm:gap-5 ${
          isAndroid ? '' : 'backdrop-blur-md'
        }`}
        style={GOLD_BOX_SOLID_STYLE}
      >
        {/* Línea superior sutil en dorado/ámbar */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[1px] pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(217, 168, 72, 0.15) 0%, rgba(240, 192, 90, 0.65) 45%, rgba(217, 168, 72, 0.15) 100%)',
          }}
        />

        {/* Retrato Izquierdo con borde dorado fino */}
        <div
          className="w-14 h-14 sm:w-20 sm:h-20 shrink-0 rounded-xl overflow-hidden bg-[#050b18] border shadow-lg relative flex items-center justify-center"
          style={{
            borderColor: 'rgba(217, 168, 72, 0.55)',
            boxShadow:
              '0 6px 18px rgba(2, 6, 23, 0.85), inset 0 1px 0 rgba(251, 191, 36, 0.14)',
          }}
        >
          <CachedImage
            key={`${avatarCacheKey}_${resolvedCandidates[0] || 'fallback'}`}
            cacheKey={avatarCacheKey}
            candidateUrls={resolvedCandidates}
            alt={activeSpeaker}
            loading="eager"
            decoding="async"
            className="w-full h-full object-cover object-top scale-105 filter brightness-100"
            fallbackPlaceholder={
              proceduralPortraitFallbackUrl ? (
                <img
                  src={proceduralPortraitFallbackUrl}
                  alt={activeSpeaker}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="text-2xl sm:text-3xl animate-pulse">{avatarIcon}</span>
              )
            }
          />
        </div>

        {/* Texto del Diálogo con Scroll Seguro y Cursor Dorado */}
        <div
          ref={textScrollRef}
          className={`flex-1 min-w-0 pr-7 ${
            isExpanded ? 'max-h-[42dvh] sm:max-h-[38dvh]' : 'max-h-28 sm:max-h-36'
          } overflow-y-auto touch-pan-y cursor-pointer [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden transition-all duration-200`}
        >
          <p className="text-[#f3ecdc] text-sm sm:text-lg md:text-xl font-medium tracking-wide drop-shadow min-h-[2.75rem] sm:min-h-[3.5rem] leading-relaxed whitespace-pre-wrap break-words">
            {displayedText}
            {!isFinished && (
              <span
                className="inline-block w-2 sm:w-2.5 h-4 sm:h-6 ml-1 animate-pulse align-middle rounded-[1px]"
                style={{
                  backgroundColor: '#f0c05a',
                  boxShadow: '0 0 8px rgba(240, 192, 90, 0.55)',
                }}
              />
            )}
          </p>
          {rewardNote && (
            <div
              className="mt-2 pt-1.5 border-t inline-flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-mono tracking-wide"
              style={{
                borderColor: 'rgba(217, 168, 72, 0.24)',
                color: GOLD_EYEBROW_COLOR,
              }}
            >
              <StarIcon className="w-3.5 h-3.5 text-[#e8d6ae]" />
              <span>{rewardNote}</span>
            </div>
          )}
        </div>

        {/* --- FLECHA INDICADORA DE AVANCE (Derecha Inferior) --- */}
        {isFinished && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleAdvanceOrConfirm();
            }}
            aria-label={
              !isLastChainStep
                ? 'Siguiente línea'
                : actionText
                ? 'Confirmar diálogo'
                : 'Cerrar diálogo'
            }
            className="absolute right-4 sm:right-6 bottom-2.5 sm:bottom-3.5 text-[#f0c05a] hover:text-[#fae29c] animate-bounce cursor-pointer p-1 transition-colors"
          >
            <ChevronIcon direction="down" strokeWidth={3} className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        )}
      </div>
    </div>
  );
}
