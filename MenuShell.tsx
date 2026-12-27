import React, { useEffect, useRef } from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { CachedImage } from './CachedImage';
import { MAIN_CDN as MAIN_CDN_BASE, MAIN_RAW as MAIN_RAW_BASE } from './assetSources';
import { GOLD_BOX_STYLE, GOLD_PRIMARY_BTN_CLASS } from './themeTokens';
import { LockIcon } from './UiIcons';

export * from './themeTokens';

export const SHARED_EXIT_ICON_CANDIDATES = [
  `${MAIN_CDN_BASE}/icono_salir.webp`,
  `${MAIN_RAW_BASE}/icono_salir.webp`,
];

/**
 * Niveles semánticos de prioridad para la pila única de cierre con Escape (`useEscapeLayer`).
 * Mayor valor = capa más superficial (consume Escape primero y bloquea capas inferiores).
 * Dentro de un mismo nivel de prioridad, se resuelve en orden LIFO (última montada primero).
 */
export const ESCAPE_PRIORITY = {
  SCREEN_FALLBACK: 10,
  SCREEN: 30,
  WORLD_DIALOGUE: 35,
  SCREEN_SUB_OVERLAY: 40,
  HUD_OVERLAY: 60,
  COMBAT_MODAL: 70,
  BATTLE_END_BLOCKER: 80,
  MODAL: 85,
  MODAL_SUB_OVERLAY: 92,
  LOADING_BLOCKER: 98,
  CONFIRM_AND_ALERT: 105,
  CRITICAL_FLOW: 112,
} as const;

export interface EscapeLayerControl {
  /** Marca el evento Escape como consumido por esta capa y detiene la propagación a capas inferiores. */
  consume: (options?: { preventDefault?: boolean; stopImmediate?: boolean }) => void;
  /** Detiene la propagación a capas inferiores sin llamar a preventDefault(). */
  stopPropagation: () => void;
  /** Indica si una capa previa en esta pila ya consumió el evento. */
  readonly isConsumed: boolean;
}

export type EscapeLayerHandler = (
  e: KeyboardEvent,
  control: EscapeLayerControl
) => boolean | void;

export interface UseEscapeLayerOptions {
  enabled?: boolean;
  /** Preservado por compatibilidad: todas las capas se despachan en la pila única en fase capture. */
  capture?: boolean;
  priority?: number;
  onEscape: EscapeLayerHandler;
}

interface RegisteredEscapeLayer {
  id: number;
  order: number;
  priority: number;
  enabledRef: React.MutableRefObject<boolean>;
  onEscapeRef: React.MutableRefObject<EscapeLayerHandler>;
}

let nextEscapeLayerSeq = 0;
const escapeLayerStack: RegisteredEscapeLayer[] = [];
let isEscapeListenerAttached = false;

/**
 * Devuelve `true` si existe al menos una capa activa registrada con prioridad >= `minPriority`.
 * Permite a los atajos no-Escape evitar activarse detrás de modales globales sin cablear banderas manuales.
 */
export function hasActiveEscapeLayerAtLeast(
  minPriority: number = ESCAPE_PRIORITY.MODAL
): boolean {
  for (let i = 0; i < escapeLayerStack.length; i++) {
    const layer = escapeLayerStack[i];
    if (layer.enabledRef.current && layer.priority >= minPriority) {
      return true;
    }
  }
  return false;
}

function dispatchUnifiedEscapeStack(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || escapeLayerStack.length === 0) return;

  const snapshot = [...escapeLayerStack].sort(
    (a, b) => a.priority - b.priority || a.order - b.order
  );

  let consumed = false;
  const control: EscapeLayerControl = {
    get isConsumed() {
      return consumed;
    },
    stopPropagation() {
      consumed = true;
      e.stopPropagation();
    },
    consume(options) {
      consumed = true;
      if (options?.preventDefault !== false) {
        e.preventDefault();
      }
      e.stopPropagation();
      if (options?.stopImmediate !== false) {
        e.stopImmediatePropagation();
      }
    },
  };

  for (let i = snapshot.length - 1; i >= 0; i--) {
    const layer = snapshot[i];
    if (!layer.enabledRef.current) continue;
    const handled = layer.onEscapeRef.current(e, control);
    if (handled === true && !consumed) {
      control.consume();
    }
    if (consumed) {
      break;
    }
  }
}

const handleGlobalEscapeCapture = (e: KeyboardEvent) => {
  dispatchUnifiedEscapeStack(e);
};

function syncEscapeWindowListener(): void {
  if (typeof window === 'undefined') return;

  if (escapeLayerStack.length > 0 && !isEscapeListenerAttached) {
    window.addEventListener('keydown', handleGlobalEscapeCapture, true);
    isEscapeListenerAttached = true;
  } else if (escapeLayerStack.length === 0 && isEscapeListenerAttached) {
    window.removeEventListener('keydown', handleGlobalEscapeCapture, true);
    isEscapeListenerAttached = false;
  }
}

export function useEscapeLayer({
  enabled = true,
  priority = ESCAPE_PRIORITY.SCREEN,
  onEscape,
}: UseEscapeLayerOptions): void {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  const pendingOrderRef = useRef<number | null>(null);
  if (enabled) {
    if (pendingOrderRef.current === null) {
      pendingOrderRef.current = ++nextEscapeLayerSeq;
    }
  } else {
    pendingOrderRef.current = null;
  }

  useEffect(() => {
    if (!enabled) return;

    const id = ++nextEscapeLayerSeq;
    const order = pendingOrderRef.current ?? id;
    const entry: RegisteredEscapeLayer = {
      id,
      order,
      priority,
      enabledRef,
      onEscapeRef,
    };

    escapeLayerStack.push(entry);
    syncEscapeWindowListener();

    return () => {
      const idx = escapeLayerStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        escapeLayerStack.splice(idx, 1);
      }
      syncEscapeWindowListener();
    };
  }, [enabled, priority]);
}

export interface VolverButtonProps {
  onClick: () => void;
  label?: string;
  ariaLabel?: string;
  glowRgba?: string;
  insetGlowRgba?: string;
  hoverTextClass?: string;
  cacheKey?: string;
  candidateUrls?: string[];
  className?: string;
  variant?: 'icon' | 'pill';
  tone?: 'cyan' | 'gold';
}

export const VolverButton: React.FC<VolverButtonProps> = ({
  onClick,
  label = 'VOLVER',
  ariaLabel = 'Volver',
  glowRgba = 'rgba(56, 189, 248, 0.35)',
  insetGlowRgba = 'rgba(34, 211, 238, 0.18)',
  hoverTextClass = 'group-hover:text-cyan-300',
  cacheKey = 'icono_salir_main',
  candidateUrls = SHARED_EXIT_ICON_CANDIDATES,
  className = '',
  variant = 'icon',
  tone = 'cyan',
}) => {
  const blurMd = isAndroidDevice() ? '' : 'backdrop-blur-md';

  if (variant === 'pill') {
    const isGold = tone === 'gold';
    return (
      <button
        type="button"
        onClick={() => {
          gameAudio.playCrispClick();
          onClick();
        }}
        className={`inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-full border ${
          isGold
            ? 'border-amber-400/45 hover:border-amber-300/85 text-amber-100 hover:text-white'
            : 'border-cyan-400/45 hover:border-cyan-300/85 text-cyan-100 hover:text-white'
        } outline-none focus:outline-none transition-all duration-200 active:scale-95 cursor-pointer group ${blurMd} shrink-0 ${className}`}
        style={{
          backgroundColor: 'rgba(4, 11, 26, 0.9)',
          boxShadow: isGold
            ? '0 0 28px rgba(2, 6, 23, 0.85), 0 0 14px rgba(212, 154, 58, 0.16)'
            : '0 0 28px rgba(2, 6, 23, 0.85), 0 0 14px rgba(6, 182, 212, 0.16)',
        }}
        aria-label={ariaLabel}
      >
        <span
          aria-hidden="true"
          className={`text-sm sm:text-base font-sans font-bold leading-none ${
            isGold ? 'text-amber-300' : 'text-cyan-300'
          } group-hover:-translate-x-0.5 transition-transform`}
        >
          ←
        </span>
        <span
          className={`font-serif font-bold tracking-[0.16em] text-[10.5px] sm:text-xs uppercase leading-none ${
            isGold
              ? 'text-amber-100/95 group-hover:text-amber-200'
              : `text-cyan-100/95 ${hoverTextClass}`
          } transition-colors`}
        >
          {label}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        gameAudio.playCrispClick();
        onClick();
      }}
      className={`flex flex-col items-center justify-center p-1.5 sm:p-2 px-3 rounded-xl border border-cyan-400/45 hover:border-cyan-300/80 outline-none focus:outline-none transition-all duration-300 transform active:scale-95 cursor-pointer group relative ${blurMd} shrink-0 ${className}`}
      style={{
        backgroundColor: 'rgba(4, 11, 26, 0.88)',
        boxShadow: `0 0 26px ${glowRgba}, inset 0 0 14px ${insetGlowRgba}`,
      }}
      aria-label={ariaLabel}
    >
      <CachedImage
        cacheKey={cacheKey}
        candidateUrls={candidateUrls}
        alt={label}
        loading="eager"
        fallbackPlaceholder={<></>}
        className="w-7 h-7 sm:w-8 sm:h-8 object-contain filter brightness-115 contrast-110 pointer-events-none group-hover:scale-110 transition-transform"
        style={{ mixBlendMode: 'screen' }}
      />
      <span
        className={`font-serif font-bold tracking-widest text-cyan-100/90 ${hoverTextClass} transition-colors text-[9px] sm:text-[10px] mt-0.5`}
      >
        {label}
      </span>
    </button>
  );
};

export interface MenuHeaderProps {
  eyebrow: string;
  eyebrowColorClass?: string;
  eyebrowColor?: string;
  eyebrowExtra?: React.ReactNode;
  title: string;
  titleColor?: string;
  titleExtra?: React.ReactNode;
  boxed?: boolean;
  boxBorderClass?: string;
  boxStyle?: React.CSSProperties;
  maxWidthClass?: string;
  alignItemsClass?: string;
  extraClassName?: string;
  rightActions?: React.ReactNode;
  onBack?: () => void;
  backButtonProps?: Omit<VolverButtonProps, 'onClick'>;
  stopPropagation?: boolean;
}

export const MenuHeader: React.FC<MenuHeaderProps> = ({
  eyebrow,
  eyebrowColorClass = 'text-cyan-400',
  eyebrowColor,
  eyebrowExtra,
  title,
  titleColor = '#ffffff',
  titleExtra,
  boxed = true,
  boxBorderClass = 'border-cyan-400/45',
  boxStyle,
  maxWidthClass = 'max-w-5xl',
  alignItemsClass = 'items-center',
  extraClassName = '',
  rightActions,
  onBack,
  backButtonProps,
  stopPropagation = false,
}) => {
  const blurMd = isAndroidDevice() ? '' : 'backdrop-blur-md';

  return (
    <div
      className={`relative z-10 w-full ${maxWidthClass} flex ${alignItemsClass} justify-between pt-1 pointer-events-auto gap-2 ${extraClassName}`}
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
    >
      <div
        className={
          boxed
            ? `flex flex-col text-left min-w-0 px-3.5 py-2 rounded-2xl bg-[#040b1a]/90 border ${boxBorderClass} shadow-[0_0_28px_rgba(2,6,23,0.85),0_0_16px_rgba(6,182,212,0.16)] ${blurMd}`
            : `flex flex-col text-left min-w-0 px-3.5 py-1.5 rounded-xl bg-[#040b1a]/80 border border-cyan-400/35 shadow-lg ${blurMd}`
        }
        style={boxStyle}
      >
        {eyebrowExtra ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold tracking-[0.2em] uppercase drop-shadow ${eyebrowColorClass}`}
              style={eyebrowColor ? { color: eyebrowColor } : undefined}
            >
              {eyebrow}
            </span>
            {eyebrowExtra}
          </div>
        ) : (
          <span
            className={`text-[10px] font-mono font-bold tracking-[0.2em] uppercase drop-shadow ${eyebrowColorClass}`}
            style={eyebrowColor ? { color: eyebrowColor } : undefined}
          >
            {eyebrow}
          </span>
        )}
        <div className={`flex flex-wrap items-center gap-2 ${eyebrowExtra ? 'mt-0.5' : ''}`}>
          <h2
            className="text-base sm:text-2xl font-black font-serif tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,1)] uppercase transition-colors leading-tight break-words"
            style={{ color: titleColor }}
          >
            {title}
          </h2>
          {titleExtra}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {rightActions}
        {onBack && <VolverButton onClick={onBack} {...backButtonProps} />}
      </div>
    </div>
  );
};

export interface MenuScreenShellProps {
  positioning?: 'absolute' | 'fixed';
  zIndexClass?: string;
  background: React.ReactNode;
  veilClassName?: string;
  vignetteClassName?: string;
  onBackdropClick?: () => void;
  children: React.ReactNode;
}

export const MenuScreenShell: React.FC<MenuScreenShellProps> = ({
  positioning = 'absolute',
  zIndexClass = 'z-20',
  background,
  veilClassName = 'from-[#020617]/82 via-blue-950/42 to-cyan-900/18',
  vignetteClassName = 'from-transparent via-[#020617]/35 to-[#020617]/88',
  onBackdropClick,
  children,
}) => {
  return (
    <div
      className={`${positioning} inset-0 overflow-hidden select-none bg-[#020617] ${zIndexClass} flex flex-col items-center justify-between p-3 sm:p-6 animate-fadeIn`}
      onClick={onBackdropClick}
    >
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#020617]">
        {background}
        {veilClassName.trim() !== '' && (
          <div className={`absolute inset-0 bg-gradient-to-tr ${veilClassName} pointer-events-none`} />
        )}
        {vignetteClassName.trim() !== '' && (
          <div
            className={`absolute inset-0 bg-radial-vignette ${vignetteClassName} pointer-events-none`}
          />
        )}
      </div>
      {children}
    </div>
  );
};

export interface MenuFooterInfoPanelProps {
  description: string;
  badge: string;
  color: string;
  theme?: 'default' | 'gold';
  borderClass?: string;
  buttonVariant?: 'default' | 'accentDark';
  warningNote?: string;
  onEnter: () => void;
}

export const MenuFooterInfoPanel: React.FC<MenuFooterInfoPanelProps> = ({
  description,
  badge,
  color,
  theme = 'default',
  borderClass = 'border-cyan-400/45 hover:border-cyan-300/80',
  buttonVariant = 'default',
  warningNote,
  onEnter,
}) => {
  const blurMd = isAndroidDevice() ? '' : 'backdrop-blur-md';
  const isAccentDark = buttonVariant === 'accentDark';
  const isGoldTheme = theme === 'gold';

  if (isGoldTheme) {
    return (
      <div
        className="relative z-10 w-full max-w-4xl flex items-center justify-center pb-2 sm:pb-3 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          onClick={onEnter}
          className={`w-full max-w-2xl px-5 sm:px-6 py-3 rounded-2xl border ${blurMd} text-center animate-fadeIn transition-all duration-200 cursor-pointer relative overflow-hidden group`}
          style={GOLD_BOX_STYLE}
        >
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(218, 160, 62, 0.16) 0%, transparent 66%)',
            }}
          />
          <span className="relative z-10 text-xs sm:text-sm font-sans font-medium text-[#efe6d4] block leading-snug break-words">
            {description}
          </span>
          {warningNote && (
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-lg bg-amber-950/65 border border-amber-400/45 text-[10px] sm:text-[11px] font-sans font-semibold text-amber-200 leading-snug max-w-full">
              <span aria-hidden="true">⚠</span>
              <span>{warningNote}</span>
            </span>
          )}
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 mt-2.5">
            <span
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#050b18]/92 border text-[10.5px] font-mono font-bold uppercase tracking-wider text-amber-200/95 whitespace-nowrap"
              style={{ borderColor: 'rgba(217, 168, 72, 0.42)' }}
            >
              {badge}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEnter();
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-5 sm:px-6 py-1.5 sm:py-2 rounded-xl font-serif font-black text-xs sm:text-[13px] tracking-[0.14em] uppercase border transition-all duration-200 transform whitespace-nowrap ${GOLD_PRIMARY_BTN_CLASS}`}
            >
              <span>ENTRAR ▸</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative z-10 w-full max-w-4xl flex items-center justify-center pb-2 sm:pb-3 pointer-events-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={onEnter}
        className={`w-full max-w-xl px-5 sm:px-6 py-3 rounded-2xl bg-[#040b1a]/92 border ${
          isAccentDark ? 'transition-all duration-200 hover:brightness-110' : borderClass
        } ${blurMd} text-center shadow-[0_0_40px_rgba(2,6,23,0.9),0_0_20px_rgba(6,182,212,0.18)] animate-fadeIn transition transform active:scale-[0.99] cursor-pointer relative overflow-hidden`}
        style={
          isAccentDark
            ? {
                borderColor: `${color}66`,
                boxShadow: `0 0 40px rgba(2, 6, 23, 0.92), 0 0 22px ${color}24`,
              }
            : undefined
        }
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-60"
          style={{
            background: `radial-gradient(circle at 50% 0%, ${color}24 0%, transparent 68%)`,
          }}
        />
        <span className="relative z-10 text-xs sm:text-sm font-sans font-semibold text-slate-100 block leading-snug break-words">
          {description}
        </span>
        {warningNote && (
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-lg bg-amber-950/65 border border-amber-400/45 text-[10px] sm:text-[11px] font-sans font-semibold text-amber-200 leading-snug max-w-full">
            <span aria-hidden="true">⚠</span>
            <span>{warningNote}</span>
          </span>
        )}
        <div className="relative z-10 flex justify-center mt-2">
          <span
            className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-3.5 sm:px-4 py-1.5 rounded-xl text-[10px] sm:text-[10.5px] font-mono font-bold uppercase tracking-wider border max-w-full text-center transition-all duration-200"
            style={
              isAccentDark
                ? {
                    color: '#ffffff',
                    borderColor: color,
                    backgroundColor: 'rgba(4, 11, 26, 0.86)',
                    boxShadow: `0 0 18px ${color}55, inset 0 0 12px ${color}26`,
                  }
                : {
                    color: '#ffffff',
                    borderColor: `${color}85`,
                    background: `linear-gradient(90deg, rgba(37, 99, 235, 0.72), ${color}55)`,
                  }
            }
          >
            <span>{badge}</span>
            <span>• ENTRAR ▸</span>
          </span>
        </div>
      </button>
    </div>
  );
};

export interface MenuIconRailItem {
  id: string | number;
  title: string;
  color: string;
  cacheKey: string;
  candidateUrls: string[];
  locked?: boolean;
  badgeText?: string;
  ariaLabel?: string;
}

export interface MenuIconRailProps {
  items: MenuIconRailItem[];
  activeId: string | number;
  isCompact: boolean;
  variant?: 'luminous' | 'cover' | 'menu';
  theme?: 'default' | 'gold';
  showActiveRing?: boolean;
  blendScreen?: boolean;
  imageClassName?: string;
  compactWrapClassName?: string;
  desktopSizeStyle?: { width: string; height: string };
  compactSizeClassName?: string;
  desktopSizeClassName?: string;
  gapClassName?: string;
  framedRail?: boolean;
  alignWithHeader?: boolean;
  sideContent?: React.ReactNode;
  wrapperClassName?: string;
  onSelect: (id: string | number, e: React.MouseEvent<HTMLButtonElement>) => void;
  onHoverSelect?: (id: string | number) => void;
}

export const MenuIconRail: React.FC<MenuIconRailProps> = ({
  items,
  activeId,
  isCompact,
  variant = 'luminous',
  theme = 'default',
  showActiveRing = false,
  blendScreen,
  imageClassName,
  compactWrapClassName = 'max-w-[290px] sm:max-w-sm',
  desktopSizeStyle,
  compactSizeClassName = 'w-12 h-12 sm:w-14 sm:h-14',
  desktopSizeClassName = 'w-12 h-12 sm:w-14 sm:h-14 md:w-15 md:h-15',
  gapClassName = 'gap-3 sm:gap-4',
  framedRail = false,
  alignWithHeader = false,
  sideContent,
  wrapperClassName = '',
  onSelect,
  onHoverSelect,
}) => {
  const isLuminous = variant === 'luminous';
  const isCover = variant === 'cover';
  const isMenu = variant === 'menu';
  const isGoldTheme = theme === 'gold';
  const useScreenBlend = blendScreen ?? !isCover;
  const blurMd = isAndroidDevice() ? '' : 'backdrop-blur-md';

  return (
    <div
      className={`relative z-10 w-full max-w-5xl flex-1 min-h-0 flex ${
        sideContent && isCompact ? 'flex-col sm:flex-row items-start sm:items-center' : 'flex-row items-center'
      } justify-start pointer-events-auto ${
        alignWithHeader ? 'px-0' : 'px-2 sm:px-6'
      } my-auto gap-4 ${isLuminous || framedRail ? 'overflow-visible' : ''} ${wrapperClassName}`}
      style={
        alignWithHeader
          ? { paddingLeft: 0, paddingRight: 0, overflow: framedRail ? 'visible' : undefined }
          : framedRail
          ? { overflow: 'visible' }
          : undefined
      }
      onClick={(e) => e.stopPropagation()}
    >
      {framedRail && (
        <style>{`
          .pg-framed-rail-icon {
            position: relative;
            z-index: 1;
            transform: scale(1);
            transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
            will-change: transform;
          }
          .pg-framed-rail-icon:hover,
          .pg-framed-rail-icon[data-active="true"] {
            transform: scale(1.16);
            z-index: 10;
          }
          .pg-framed-rail-icon.pg-framed-gold:hover:not([aria-disabled="true"]) {
            border-color: #f0c05a !important;
            box-shadow: 0 10px 24px rgba(0, 0, 0, 0.85), 0 0 16px rgba(218, 162, 64, 0.42), inset 0 0 10px rgba(218, 162, 64, 0.18) !important;
          }
          .pg-framed-rail-icon:active:not([aria-disabled="true"]) {
            transform: scale(1.06);
            z-index: 10;
          }
        `}</style>
      )}
      <div
        className={`${
          isCompact
            ? `flex flex-row flex-wrap items-center justify-start ${
                framedRail
                  ? `gap-2 p-2.5 rounded-2xl border ${
                      isGoldTheme ? 'border-amber-400/42' : 'border-cyan-400/25'
                    } ${
                      isGoldTheme
                        ? 'shadow-[0_14px_34px_rgba(2,6,23,0.84),0_0_16px_rgba(212,154,58,0.1)]'
                        : 'shadow-[0_8px_28px_rgba(2,6,23,0.72)]'
                    } overflow-visible ${blurMd}`
                  : 'gap-3 sm:gap-3.5 py-3 px-2 max-h-full overflow-y-auto touch-pan-y'
              } ${compactWrapClassName}`
            : isLuminous
            ? `flex flex-col items-center justify-center ${gapClassName} shrink-0 px-4 sm:px-6 py-4 overflow-visible`
            : framedRail
            ? `flex flex-col items-center justify-start ${gapClassName} shrink-0 overflow-visible p-2 rounded-2xl border ${
                isGoldTheme ? 'border-amber-400/42' : 'border-cyan-400/25'
              } ${
                isGoldTheme
                  ? 'shadow-[0_14px_34px_rgba(2,6,23,0.84),0_0_16px_rgba(212,154,58,0.1),inset_0_1px_0_rgba(251,191,36,0.08)]'
                  : 'shadow-[0_8px_28px_rgba(2,6,23,0.72)]'
              } ${blurMd}`
            : `flex flex-col items-center justify-start ${gapClassName} shrink-0 max-h-full overflow-y-auto touch-pan-y py-3 px-4 -mx-2`
        } [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
        style={
          framedRail
            ? {
                backgroundColor: isGoldTheme ? 'rgba(10, 16, 30, 0.82)' : 'rgba(4, 11, 26, 0.58)',
                borderColor: isGoldTheme ? 'rgba(217, 168, 72, 0.42)' : undefined,
                overflow: 'visible',
                marginLeft: alignWithHeader ? 0 : undefined,
              }
            : undefined
        }
      >
        {items.map((item) => {
          const isSelected = activeId === item.id;
          const isLocked = Boolean(item.locked);
          const ringClass = showActiveRing
            ? isGoldTheme
              ? ' ring-2 ring-amber-300/80'
              : ' ring-2 ring-cyan-300/80'
            : '';

          const scaleClass = framedRail
            ? `group pg-framed-rail-icon ${isGoldTheme ? 'pg-framed-gold ' : ''}${
                isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
              }`
            : isLocked
            ? isGoldTheme
              ? `group cursor-not-allowed ${isSelected ? `scale-105 z-20${ringClass}` : 'scale-95 hover:scale-100'}`
              : `opacity-45 grayscale cursor-not-allowed ${isSelected ? 'scale-105 z-20' : 'scale-95'}`
            : isCover
            ? `group active:scale-95 cursor-pointer ${
                isSelected
                  ? isCompact
                    ? `scale-110 z-30${ringClass}`
                    : `scale-110 sm:scale-[1.16] z-30 translate-x-1 sm:translate-x-2${ringClass}`
                  : isGoldTheme
                  ? 'scale-95 hover:scale-100'
                  : 'scale-95 opacity-85 hover:opacity-100 hover:scale-100'
              }`
            : `group active:scale-95 cursor-pointer ${
                isSelected
                  ? isCompact
                    ? 'scale-110 z-30'
                    : isLuminous
                    ? isGoldTheme
                      ? 'scale-110 sm:scale-[1.18] z-30 translate-x-1 sm:translate-x-2'
                      : 'scale-115 sm:scale-125 z-30 translate-x-1 sm:translate-x-2'
                    : 'scale-120 sm:scale-125 z-30 translate-x-2'
                  : isGoldTheme
                  ? 'scale-95 sm:scale-100 hover:scale-105'
                  : 'scale-95 sm:scale-100 opacity-90 hover:opacity-100 hover:scale-105'
              }`;

          return (
            <button
              key={item.id}
              type="button"
              data-active={framedRail ? (isSelected ? 'true' : 'false') : undefined}
              onClick={(e) => onSelect(item.id, e)}
              onPointerEnter={
                onHoverSelect && !isLocked
                  ? (e) => {
                      if (e.pointerType === 'mouse' && activeId !== item.id) {
                        onHoverSelect(item.id);
                      }
                    }
                  : undefined
              }
              aria-disabled={isLocked || undefined}
              aria-label={item.ariaLabel || item.title}
              className={`${
                isCompact ? compactSizeClassName : desktopSizeStyle ? '' : desktopSizeClassName
              } aspect-square shrink-0 box-border ${
                framedRail ? 'rounded-xl' : 'rounded-2xl'
              } border outline-none focus:outline-none flex items-center justify-center ${
                isLuminous ? 'p-1.5 sm:p-2' : framedRail && isMenu ? 'p-1.5' : ''
              } ${
                framedRail ? '' : 'transition-all duration-200 transform'
              } relative ${
                isLuminous ? 'overflow-visible' : 'overflow-hidden'
              } ${isGoldTheme && !isSelected && !isLocked ? 'hover:!border-[#d9a848]/80' : ''} ${scaleClass}`}
              style={{
                width: !isCompact && desktopSizeStyle ? desktopSizeStyle.width : undefined,
                height: !isCompact && desktopSizeStyle ? desktopSizeStyle.height : undefined,
                isolation: framedRail ? 'isolate' : undefined,
                boxSizing: 'border-box',
                borderColor: framedRail
                  ? isSelected && !isLocked
                    ? isGoldTheme
                      ? '#f0c05a'
                      : item.color
                    : isGoldTheme
                    ? 'rgba(217, 168, 72, 0.3)'
                    : 'rgba(56, 189, 248, 0.28)'
                  : isLocked
                  ? isGoldTheme
                    ? isSelected
                      ? '#e0b152'
                      : 'rgba(217, 168, 72, 0.28)'
                    : 'rgba(71, 85, 105, 0.5)'
                  : isSelected
                  ? isGoldTheme
                    ? '#f0c05a'
                    : item.color
                  : isGoldTheme
                  ? 'rgba(217, 168, 72, 0.34)'
                  : 'rgba(56, 189, 248, 0.28)',
                backgroundColor: framedRail
                  ? isSelected && !isLocked
                    ? 'rgba(6, 15, 34, 0.94)'
                    : 'rgba(4, 11, 26, 0.92)'
                  : isLocked
                  ? isGoldTheme
                    ? 'rgba(6, 11, 22, 0.92)'
                    : 'rgba(15, 23, 42, 0.78)'
                  : isSelected
                  ? isGoldTheme
                    ? 'rgba(10, 16, 30, 0.94)'
                    : 'rgba(8, 25, 58, 0.9)'
                  : isGoldTheme
                  ? 'rgba(6, 11, 24, 0.88)'
                  : 'rgba(4, 11, 26, 0.86)',
                boxShadow: framedRail
                  ? isSelected && !isLocked
                    ? isGoldTheme
                      ? '0 10px 24px rgba(0, 0, 0, 0.85), 0 0 18px rgba(218, 162, 64, 0.45), inset 0 0 10px rgba(218, 162, 64, 0.2)'
                      : `0 0 18px ${item.color}88, inset 0 0 10px ${item.color}32`
                    : 'inset 0 0 8px rgba(2, 6, 23, 0.72)'
                  : isLocked
                  ? isGoldTheme
                    ? isSelected
                      ? '0 12px 26px rgba(0, 0, 0, 0.88), 0 0 18px rgba(217, 168, 72, 0.32)'
                      : '0 10px 24px rgba(0, 0, 0, 0.82), 0 4px 12px rgba(2, 6, 23, 0.9)'
                    : '0 0 10px rgba(244, 63, 94, 0.2), inset 0 0 8px rgba(15, 23, 42, 0.9)'
                  : isSelected
                  ? isGoldTheme
                    ? '0 14px 30px rgba(0, 0, 0, 0.88), 0 0 22px rgba(226, 178, 86, 0.48), inset 0 0 14px rgba(226, 178, 86, 0.18)'
                    : `0 0 28px ${item.color}95, inset 0 0 16px ${item.color}42`
                  : isGoldTheme
                  ? '0 10px 24px rgba(0, 0, 0, 0.82), 0 4px 12px rgba(2, 6, 23, 0.9), inset 0 0 10px rgba(2, 6, 23, 0.55)'
                  : `0 0 16px rgba(2, 6, 23, 0.75), 0 0 12px ${item.color}26`,
              }}
            >
              {(isLuminous || (framedRail && isSelected && !isLocked)) && (
                <div
                  className={`absolute inset-0 ${
                    framedRail ? 'rounded-xl' : 'rounded-2xl'
                  } overflow-hidden pointer-events-none transition-opacity duration-300`}
                  style={{
                    background: isGoldTheme
                      ? isSelected
                        ? 'radial-gradient(circle at center, rgba(232, 186, 88, 0.34) 0%, transparent 74%)'
                        : `radial-gradient(circle at center, ${item.color}24 0%, transparent 74%)`
                      : `radial-gradient(circle at center, ${item.color}${
                          framedRail ? '32' : '55'
                        } 0%, transparent 78%)`,
                    opacity: isSelected ? 1 : isGoldTheme ? 0.45 : 0.55,
                  }}
                />
              )}

              {framedRail && isMenu ? (
                <span
                  className={`relative z-10 w-full h-full flex items-center justify-center overflow-hidden rounded-lg ${
                    isLocked ? 'opacity-45 grayscale' : ''
                  }`}
                >
                  <CachedImage
                    cacheKey={item.cacheKey}
                    candidateUrls={item.candidateUrls}
                    alt={item.title}
                    loading="eager"
                    fallbackPlaceholder={<></>}
                    className="w-full h-full max-w-full max-h-full object-contain filter brightness-105 contrast-105 pointer-events-none select-none transition-transform duration-200"
                    style={useScreenBlend ? { mixBlendMode: 'screen' } : undefined}
                  />
                </span>
              ) : (
                <CachedImage
                  cacheKey={item.cacheKey}
                  candidateUrls={item.candidateUrls}
                  alt={item.title}
                  loading="eager"
                  fallbackPlaceholder={<></>}
                  className={
                    imageClassName
                      ? `${imageClassName} ${
                          isGoldTheme && !isSelected && !isLocked
                            ? 'opacity-72 brightness-[0.76] saturate-[0.78] scale-100 group-hover:opacity-100 group-hover:brightness-105 group-hover:saturate-100'
                            : isSelected
                            ? 'scale-105 opacity-100'
                            : 'scale-100'
                        }`
                      : isCover
                      ? `w-full h-full object-cover filter transition-all duration-300 pointer-events-none select-none ${
                          isLocked
                            ? isGoldTheme
                              ? 'grayscale brightness-[0.52] contrast-105 opacity-75 scale-100'
                              : 'brightness-105 contrast-110 scale-100 grayscale opacity-40'
                            : isSelected
                            ? 'brightness-105 contrast-110 scale-110'
                            : isGoldTheme
                            ? 'brightness-[0.72] contrast-105 saturate-[0.72] opacity-70 scale-100 group-hover:brightness-95 group-hover:saturate-100 group-hover:opacity-95'
                            : 'brightness-105 contrast-110 scale-100'
                        }`
                      : isMenu
                      ? 'w-full h-full object-contain p-2 filter brightness-110 contrast-110 pointer-events-none select-none transition-transform duration-300'
                      : isGoldTheme && !isSelected && !isLocked
                      ? 'w-full h-full object-contain filter brightness-[0.82] contrast-105 saturate-[0.85] opacity-75 pointer-events-none select-none transition-all duration-300 relative z-10 group-hover:brightness-110 group-hover:saturate-100 group-hover:opacity-100'
                      : 'w-full h-full object-contain filter brightness-110 contrast-110 pointer-events-none select-none transition-all duration-300 relative z-10'
                  }
                  style={useScreenBlend ? { mixBlendMode: 'screen' } : undefined}
                />
              )}

              {isCover && isGoldTheme && !isSelected && !isLocked && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[#040a16]/35 group-hover:bg-[#040a16]/10 pointer-events-none transition-colors duration-300 z-[5]"
                />
              )}

              {item.badgeText && !isLocked && (
                <div
                  className={
                    isGoldTheme
                      ? isSelected
                        ? 'absolute top-1 right-1 bg-gradient-to-r from-[#d4a03f] to-[#f0c869] text-[#090d16] border border-[#f8e6b4]/85 font-mono font-black text-[9px] leading-tight px-1.5 py-[1px] rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.75)] opacity-100 z-20'
                        : 'absolute top-1 right-1 bg-[#081224] text-[#e5d9bf] border border-[#d9a848]/45 font-mono font-bold text-[9px] leading-tight px-1.5 py-[1px] rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.75)] opacity-100 z-20'
                      : 'absolute top-1 right-1 bg-cyan-400 text-slate-950 font-black text-[8px] px-1.5 rounded-full shadow z-20'
                  }
                >
                  {item.badgeText}
                </div>
              )}

              {isLocked && (
                <div
                  className={
                    isMenu
                      ? 'absolute top-0.5 right-0.5 px-1 py-0.5 rounded-md bg-slate-950/90 border border-rose-500/60 text-[9px] leading-none shadow z-30 pointer-events-none'
                      : isGoldTheme
                      ? 'absolute inset-0 bg-[#050a16]/52 flex items-center justify-center pointer-events-none z-20'
                      : 'absolute inset-0 bg-[#020617]/65 flex items-center justify-center pointer-events-none z-20'
                  }
                  aria-hidden="true"
                >
                  {isGoldTheme && !isMenu ? (
                    <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#060c1a]/82 border border-[#d9a848]/40 flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.8)]">
                      <LockIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#e0d0af]" />
                    </span>
                  ) : (
                    <span className={isMenu ? '' : 'text-xl sm:text-2xl drop-shadow'}>🔒</span>
                  )}
                </div>
              )}

              {isSelected && !isLocked && (
                <div
                  className={`absolute ${
                    framedRail ? 'bottom-0.5 w-1.5 h-1.5' : isGoldTheme ? 'bottom-1 w-1.5 h-1.5' : '-bottom-1 w-2 h-2'
                  } rounded-full shadow-[0_0_12px_currentColor] z-20 ${isGoldTheme ? '' : 'animate-pulse'}`}
                  style={{
                    backgroundColor: isGoldTheme ? '#f0c05a' : item.color,
                    color: isGoldTheme ? '#f0c05a' : item.color,
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
      {sideContent}
    </div>
  );
};

export interface MenuSectionOverlayProps {
  isOpen: boolean;
  zIndexClass?: string;
  hidden?: boolean;
  backdropTone?: 'standard' | 'subtle';
  onClose: () => void;
  header: React.ReactNode;
  contentClassName?: string;
  children: React.ReactNode;
}

export const MenuSectionOverlay: React.FC<MenuSectionOverlayProps> = ({
  isOpen,
  zIndexClass = 'z-50',
  hidden = false,
  backdropTone = 'standard',
  onClose,
  header,
  contentClassName = 'my-auto',
  children,
}) => {
  if (!isOpen) return null;

  const isAndroid = isAndroidDevice();
  const blurSoft = isAndroid ? '' : backdropTone === 'subtle' ? 'backdrop-blur-[2px]' : 'backdrop-blur-[4px]';
  const bgClass = isAndroid
    ? backdropTone === 'subtle'
      ? 'bg-[#020617]/84'
      : 'bg-[#020617]/90'
    : backdropTone === 'subtle'
    ? `bg-[#020617]/74 ${blurSoft}`
    : `bg-[#020617]/82 ${blurSoft}`;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} overflow-hidden touch-auto select-none ${bgClass} flex flex-col items-center justify-between p-3 sm:p-6 animate-fadeIn ${
        hidden ? 'invisible pointer-events-none' : ''
      }`}
      onClick={onClose}
    >
      {header}
      <div
        className={`relative z-10 w-full max-w-5xl flex-1 min-h-0 flex flex-col justify-start pointer-events-auto overflow-y-auto touch-pan-y px-1 sm:px-3 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${contentClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
