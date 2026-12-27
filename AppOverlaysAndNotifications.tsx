import React, { useEffect, useRef } from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { CATALOG_ASCENDED_TITANS } from './gameCatalogData';
import { BattleToast, useBattleToast } from './BattleFeedbackContext';
import { ESCAPE_PRIORITY, useEscapeLayer } from './MenuShell';
import type { AchievementUnlockToastData } from './CampaignPlayerContext';
import { CachedImage } from './CachedImage';
import { getTrophyBadgeCandidateUrls, resolveAchievementBadgeKey } from './trophyImageMap';
import { FullscreenMenuBackground } from './ScreenBackgrounds';

type ScreenOrientationLockType =
  | 'any'
  | 'natural'
  | 'landscape'
  | 'portrait'
  | 'portrait-primary'
  | 'portrait-secondary'
  | 'landscape-primary'
  | 'landscape-secondary';

type ScreenOrientationWithLock = Omit<ScreenOrientation, 'lock'> & {
  lock?: (orientation: ScreenOrientationLockType) => Promise<void>;
};

export function PortraitOrientationOverlay({
  onContinueCompact,
}: {
  onContinueCompact?: () => void;
}) {
  return (
    <div
      onClick={async () => {
        try {
          const orientation = window.screen.orientation as
            | ScreenOrientationWithLock
            | undefined;
          if (orientation?.lock) {
            await orientation.lock('landscape');
          }
        } catch (e) {
          // Ignore
        }
      }}
      className={`fixed inset-0 z-[200] bg-black/95 flex flex-col items-center justify-center p-6 text-center select-none ${
        isAndroidDevice() ? '' : 'backdrop-blur-md'
      }`}
    >
      <div className="w-20 h-20 rounded-3xl bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-4xl mb-4 shadow-[0_0_40px_rgba(245,158,11,0.6)] animate-pulse">
        🔄
      </div>
      <h2 className="text-xl sm:text-2xl font-black font-serif tracking-widest text-amber-300 mb-2">
        GIRA TU DISPOSITIVO
      </h2>
      <p className="text-xs sm:text-sm text-slate-300 max-w-xs font-sans leading-relaxed mb-6">
        Para disfrutar de la mejor experiencia táctica en el tablero 3D y los dados, te{' '}
        <strong>recomendamos colocar tu dispositivo en posición horizontal</strong>.
      </p>
      <div className="px-5 py-2.5 rounded-full bg-black/90 border border-amber-500/60 text-xs font-serif font-bold text-amber-300 shadow mb-4">
        📱 Modo Horizontal (Landscape) Recomendado
      </div>
      {onContinueCompact && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            gameAudio.playCrispClick();
            onContinueCompact();
          }}
          className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 text-xs sm:text-sm font-serif font-black tracking-wide shadow-lg transition cursor-pointer"
        >
          Continuar en modo compacto / vertical
        </button>
      )}
    </div>
  );
}

const SPLASH_EMBERS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: number;
  duration: string;
  delay: string;
  driftX: string;
  opacity: number;
}> = [
  { left: '12%', bottom: '-4%', size: 3, duration: '14s', delay: '0s', driftX: '18px', opacity: 0.45 },
  { left: '22%', bottom: '-6%', size: 2, duration: '18s', delay: '-5s', driftX: '-14px', opacity: 0.35 },
  { left: '30%', bottom: '-4%', size: 3, duration: '16s', delay: '-9s', driftX: '12px', opacity: 0.4 },
  { left: '38%', bottom: '-5%', size: 2, duration: '15s', delay: '-2s', driftX: '-18px', opacity: 0.32 },
  { left: '46%', bottom: '-4%', size: 3.5, duration: '19s', delay: '-11s', driftX: '10px', opacity: 0.38 },
  { left: '54%', bottom: '-6%', size: 2, duration: '17s', delay: '-7s', driftX: '-12px', opacity: 0.36 },
  { left: '63%', bottom: '-4%', size: 3, duration: '14.5s', delay: '-4s', driftX: '16px', opacity: 0.42 },
  { left: '72%', bottom: '-5%', size: 2.5, duration: '16.5s', delay: '-12s', driftX: '-16px', opacity: 0.38 },
  { left: '81%', bottom: '-4%', size: 3, duration: '17.5s', delay: '-6s', driftX: '14px', opacity: 0.4 },
  { left: '89%', bottom: '-6%', size: 2, duration: '15.5s', delay: '-3s', driftX: '-10px', opacity: 0.34 },
  { left: '18%', bottom: '18%', size: 2, duration: '13s', delay: '-8s', driftX: '20px', opacity: 0.3 },
  { left: '49%', bottom: '12%', size: 2.5, duration: '16s', delay: '-14s', driftX: '-14px', opacity: 0.34 },
  { left: '76%', bottom: '16%', size: 2, duration: '14s', delay: '-10s', driftX: '12px', opacity: 0.32 },
  { left: '6%', bottom: '8%', size: 2.5, duration: '18.5s', delay: '-1s', driftX: '15px', opacity: 0.3 },
];

export function SplashScreenOverlay({ onContinue }: { onContinue: () => void }) {
  const isAndroid = isAndroidDevice();

  return (
    <div
      onClick={() => {
        gameAudio.playConfirmSelect();
        onContinue();
      }}
      className="relative w-full h-full bg-[#090608] overflow-hidden flex items-center justify-center cursor-pointer select-none z-30 animate-fadeIn"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 48%, #261810 0%, #110b0c 52%, #060405 100%)',
      }}
    >
      <style>{`
        @keyframes ddbSplashPromptBreathe {
          0%, 100% { opacity: 0.48; }
          50% { opacity: 0.96; }
        }
        @keyframes ddbSplashEmberRise {
          0% {
            transform: translate3d(0, 0, 0) scale(0.8);
            opacity: 0;
          }
          18% {
            opacity: var(--ember-opacity, 0.38);
          }
          75% {
            opacity: var(--ember-opacity, 0.32);
          }
          100% {
            transform: translate3d(var(--ember-drift, 14px), -92vh, 0) scale(1.1);
            opacity: 0;
          }
        }
        @keyframes ddbSplashBgSlowZoom {
          0%, 100% { transform: scale(1.03); }
          50% { transform: scale(1.08); }
        }
        .ddb-splash-prompt-breathe {
          animation: ddbSplashPromptBreathe 3.2s ease-in-out infinite;
          will-change: opacity;
        }
        .ddb-splash-ember {
          animation: ddbSplashEmberRise var(--ember-dur, 16s) linear infinite;
          animation-delay: var(--ember-delay, 0s);
          will-change: transform, opacity;
        }
        .ddb-splash-bg-motion {
          animation: ddbSplashBgSlowZoom 22s ease-in-out infinite;
          will-change: transform;
        }
      `}</style>

      {/* Fondo medieval ilustrado reutilizado, oscurecido y con ligero desenfoque */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className={`absolute inset-0 ${isAndroid ? '' : 'ddb-splash-bg-motion'}`}
          style={{
            filter: isAndroid
              ? 'brightness(0.32) saturate(0.82) contrast(1.08)'
              : 'blur(3.5px) brightness(0.34) saturate(0.82) contrast(1.08)',
          }}
        >
          <FullscreenMenuBackground className="brightness-100 opacity-95" />
        </div>

        {/* Tinte cálido tenue y viñeta profunda hacia los bordes */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(28, 17, 9, 0.28) 0%, rgba(12, 8, 7, 0.68) 54%, rgba(4, 3, 4, 0.94) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5, 4, 5, 0.72) 0%, rgba(10, 7, 6, 0.12) 45%, rgba(5, 4, 5, 0.8) 100%)',
          }}
        />
      </div>

      {/* Partículas/brasas doradas muy discretas subiendo lentamente */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {(isAndroid ? SPLASH_EMBERS.slice(0, 8) : SPLASH_EMBERS).map((ember, idx) => (
          <span
            key={idx}
            className="ddb-splash-ember absolute rounded-full"
            style={
              {
                left: ember.left,
                bottom: ember.bottom,
                width: `${ember.size}px`,
                height: `${ember.size}px`,
                background:
                  'radial-gradient(circle, #fde6a4 0%, #d99b38 58%, rgba(217, 155, 56, 0) 100%)',
                boxShadow: '0 0 8px rgba(224, 170, 74, 0.45)',
                '--ember-dur': ember.duration,
                '--ember-delay': ember.delay,
                '--ember-drift': ember.driftX,
                '--ember-opacity': String(ember.opacity),
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Halo dorado/ámbar cálido muy sutil detrás del logotipo */}
      <div
        className="absolute pointer-events-none rounded-full"
        aria-hidden="true"
        style={{
          width: 'min(76vw, 680px)',
          height: 'min(52vh, 380px)',
          background:
            'radial-gradient(ellipse at center, rgba(218, 160, 62, 0.17) 0%, rgba(168, 108, 32, 0.08) 44%, transparent 74%)',
        }}
      />

      {/* Contenido central: Logotipo medieval-fantasía */}
      <div className="relative z-10 w-full max-w-6xl text-center flex flex-col items-center px-6 sm:px-10 md:px-16">
        <div className="relative inline-block max-w-full">
          {/* Halo de relieve suave detrás del título */}
          <h1
            aria-hidden="true"
            className="font-serif font-black tracking-[0.02em] leading-[1.04] select-none pointer-events-none absolute inset-0"
            style={{
              fontSize: 'clamp(1.75rem, 6.2vw, 5.2rem)',
              color: 'rgba(218, 158, 56, 0.28)',
              filter: 'blur(12px)',
            }}
          >
            DUNGEON DICE BATTLE
          </h1>
          {/* Título principal en marfil cálido / dorado metálico suave */}
          <h1
            className="relative font-serif font-black tracking-[0.02em] leading-[1.04]"
            style={{
              fontSize: 'clamp(1.75rem, 6.2vw, 5.2rem)',
              backgroundImage:
                'linear-gradient(180deg, #fffaf0 0%, #f4e2b8 50%, #c99742 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter:
                'drop-shadow(0 5px 10px rgba(0, 0, 0, 0.88)) drop-shadow(0 0 22px rgba(212, 154, 58, 0.28))',
            }}
          >
            DUNGEON DICE BATTLE
          </h1>
        </div>

        {/* Subtítulo "EL LEGADO" con líneas horizontales doradas difuminadas */}
        <div className="mt-4 sm:mt-5 w-full max-w-md sm:max-w-lg flex flex-col items-center">
          <div
            aria-hidden="true"
            className="w-full h-px"
            style={{
              background:
                'linear-gradient(90deg, rgba(212,154,58,0) 0%, rgba(226,178,86,0.68) 32%, rgba(247,219,148,0.9) 50%, rgba(226,178,86,0.68) 68%, rgba(212,154,58,0) 100%)',
            }}
          />
          <div
            className="py-2 sm:py-2.5 px-6 sm:px-10 tracking-[0.3em] sm:tracking-[0.44em] text-[#e8ba62] uppercase font-serif font-semibold"
            style={{
              fontSize: 'clamp(0.75rem, 1.35vw, 1.05rem)',
              textShadow: '0 2px 8px rgba(0, 0, 0, 0.85), 0 0 14px rgba(212, 154, 58, 0.28)',
            }}
          >
            EL LEGADO
          </div>
          <div
            aria-hidden="true"
            className="w-full h-px"
            style={{
              background:
                'linear-gradient(90deg, rgba(212,154,58,0) 0%, rgba(226,178,86,0.68) 32%, rgba(247,219,148,0.9) 50%, rgba(226,178,86,0.68) 68%, rgba(212,154,58,0) 100%)',
            }}
          />
        </div>

        {/* Única indicación de entrada, centrada y con respiración lenta */}
        <p
          className="mt-6 sm:mt-7 font-sans font-medium tracking-[0.14em] sm:tracking-[0.2em] text-[#e6d7ba] uppercase ddb-splash-prompt-breathe"
          style={{
            fontSize: 'clamp(0.68rem, 1vw, 0.8rem)',
            textShadow: '0 2px 8px rgba(0, 0, 0, 0.9)',
          }}
        >
          Toca o pulsa cualquier tecla para entrar
        </p>
      </div>

      {/* Pie inferior discreto y legible */}
      <div
        className="absolute bottom-5 right-6 sm:bottom-6 sm:right-8 text-[#cfc0a2]/75 font-mono text-[10px] sm:text-xs tracking-[0.12em]"
        style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.9)' }}
      >
        © 2026 DUNGEON DICE TEAM
      </div>
    </div>
  );
}

export function AscendedCutsceneOverlay({
  cutscene,
  onClose,
}: {
  cutscene: {
    titan: (typeof CATALOG_ASCENDED_TITANS)[0];
    ownerName: string;
    isPlayer: boolean;
  };
  onClose: () => void;
}) {
  useEscapeLayer({
    enabled: true,
    priority: ESCAPE_PRIORITY.COMBAT_MODAL + 1,
    onEscape: (_e, control) => {
      control.consume();
      onClose();
    },
  });

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4 animate-fadeIn cursor-pointer ${
        isAndroidDevice() ? '' : 'backdrop-blur-md'
      }`}
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="max-w-sm w-full bg-slate-950/95 border-2 rounded-3xl p-5 shadow-2xl text-center flex flex-col items-center gap-2"
        style={{
          borderColor: cutscene.titan.color,
          boxShadow: `0 0 45px ${cutscene.titan.color}66`,
        }}
      >
        <span
          className="text-[10px] font-mono font-bold uppercase tracking-widest px-3 py-0.5 rounded-full border"
          style={{
            color: cutscene.titan.color,
            borderColor: `${cutscene.titan.color}66`,
            backgroundColor: `${cutscene.titan.color}1a`,
          }}
        >
          {cutscene.isPlayer ? '¡TRIPLE SAGRADO DEL SOBERANO!' : '¡TRIPLE SAGRADO RIVAL!'}
        </span>
        <h3
          className="text-lg sm:text-xl font-black font-serif tracking-wider uppercase"
          style={{ color: cutscene.titan.color }}
        >
          {cutscene.titan.name}
        </h3>
        <p className="text-xs text-slate-300 font-sans">
          Invocado por <strong>{cutscene.ownerName}</strong> ({cutscene.titan.roll}) •{' '}
          {cutscene.titan.hp} HP / {cutscene.titan.atk} ATK
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-1 px-5 py-1.5 rounded-full font-serif font-black text-xs text-black transition active:scale-95 cursor-pointer"
          style={{ backgroundColor: cutscene.titan.color }}
        >
          CONTINUAR
        </button>
      </div>
    </div>
  );
}

export function DevTestingPanel({
  onClose,
  onAddGold,
  onMaxMana,
  onDamageAiMaster,
  onInvokeTitan,
}: {
  onClose: () => void;
  onAddGold: () => void;
  onMaxMana: () => void;
  onDamageAiMaster: () => void;
  onInvokeTitan: () => void;
}) {
  useEscapeLayer({
    enabled: true,
    priority: ESCAPE_PRIORITY.MODAL,
    onEscape: (_e, control) => {
      control.consume();
      onClose();
    },
  });

  return (
    <div className="fixed top-16 right-4 w-72 bg-slate-900/95 border border-cyan-500/40 rounded-xl p-3 shadow-2xl z-50 text-xs">
      <div className="flex justify-between items-center border-b border-slate-800 pb-2 mb-2 font-bold text-cyan-400">
        <span>MODO DESARROLLADOR</span>
        <button onClick={onClose} className="text-slate-400 hover:text-white">
          ✕
        </button>
      </div>
      <div className="space-y-2">
        <button
          onClick={onAddGold}
          className="w-full py-1 px-2 rounded bg-amber-600/80 hover:bg-amber-500 text-white font-bold"
        >
          +500 Oro
        </button>
        <button
          onClick={onMaxMana}
          className="w-full py-1 px-2 rounded bg-blue-600/80 hover:bg-blue-500 text-white font-bold"
        >
          Max Maná (10)
        </button>
        <button
          onClick={onDamageAiMaster}
          className="w-full py-1 px-2 rounded bg-rose-700 hover:bg-rose-600 text-white font-bold"
        >
          Dañar Maestra IA (-8 HP)
        </button>
        <button
          onClick={onInvokeTitan}
          className="w-full py-1 px-2 rounded bg-purple-700 hover:bg-purple-600 text-white font-bold"
        >
          Invocar Titán Ascendido
        </button>
      </div>
    </div>
  );
}

export function GlobalBattleToast({
  message,
}: {
  message: BattleToast;
}) {
  return (
    <div className="fixed top-2.5 sm:top-3 left-1/2 -translate-x-1/2 pointer-events-none z-[210] w-auto max-w-[min(360px,calc(100vw-11rem))] sm:max-w-md animate-fadeIn">
      <div
        className={`px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-2xl border bg-black/90 shadow-2xl ${
          isAndroidDevice() ? '' : 'backdrop-blur-md'
        } font-serif font-bold tracking-wide text-[11px] sm:text-xs text-left flex items-center gap-2`}
        style={{
          borderColor: `${message.color}90`,
          boxShadow: `0 0 24px ${message.color}38`,
        }}
      >
        <span className="text-sm sm:text-base shrink-0 animate-pulse">⚡</span>
        <div className="flex-1 min-w-0 leading-snug" style={{ color: message.color }}>
          {message.segments && message.segments.length > 0
            ? message.segments.map((seg, idx) => (
                <span
                  key={idx}
                  style={{ color: seg.color || message.color }}
                  className={seg.bold ? 'font-black' : undefined}
                >
                  {seg.text}
                </span>
              ))
            : message.text}
        </div>
      </div>
    </div>
  );
}

export const GlobalBattleToastSlot = React.memo(function GlobalBattleToastSlot({
  visibleOutsideCombat,
}: {
  visibleOutsideCombat: boolean;
}) {
  const battleMessage = useBattleToast();
  if (!visibleOutsideCombat || !battleMessage) return null;
  return <GlobalBattleToast message={battleMessage} />;
});

export const AchievementUnlockBannerSlot = React.memo(function AchievementUnlockBannerSlot({
  canDisplay,
  queue,
  onDismiss,
  onOpenAchievements,
}: {
  canDisplay: boolean;
  queue: AchievementUnlockToastData[];
  onDismiss: () => void;
  onOpenAchievements?: (kind: 'CLASSIC' | 'TIERED') => void;
}) {
  const current = canDisplay && queue.length > 0 ? queue[0] : null;
  const lastSoundIdRef = useRef<string | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!current) return;
    if (lastSoundIdRef.current !== current.id) {
      lastSoundIdRef.current = current.id;
      gameAudio.playPowerupChime();
    }
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [current]);

  if (!current) return null;

  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const resolvedBadgeKey = resolveAchievementBadgeKey(current.achievementId);
  const badgeCacheKey =
    current.kind === 'TIERED' ? `tiered_icon_${resolvedBadgeKey}` : `trophy_${resolvedBadgeKey}`;
  const badgeCandidateUrls = getTrophyBadgeCandidateUrls(resolvedBadgeKey);

  return (
    <div
      className="fixed top-[5.75rem] sm:top-[6.25rem] right-3 sm:right-6 z-[185] pointer-events-none max-w-[min(325px,calc(100vw-1.5rem))] w-full animate-fadeIn"
      role="status"
      aria-live="polite"
    >
      <div
        onClick={() => {
          gameAudio.playConfirmSelect();
          onOpenAchievements?.(current.kind);
        }}
        className={`pointer-events-auto cursor-pointer group relative rounded-2xl border bg-[#040b1a]/94 p-3 pr-9 shadow-2xl transition-all duration-200 transform hover:scale-[1.015] active:scale-[0.985] flex items-center gap-3 ${blurMd}`}
        style={{
          borderColor: 'rgba(217, 168, 72, 0.55)',
          boxShadow: `0 14px 36px rgba(2, 6, 23, 0.88), 0 0 20px ${current.accentColor}26, inset 0 1px 0 rgba(251, 191, 36, 0.12)`,
        }}
      >
        <div
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border p-1 flex items-center justify-center shrink-0 overflow-hidden bg-[#071124]/92"
          style={{
            borderColor: 'rgba(217, 168, 72, 0.48)',
            boxShadow: `inset 0 0 12px ${current.accentColor}28, 0 0 12px ${current.accentColor}24`,
          }}
        >
          <CachedImage
            cacheKey={badgeCacheKey}
            candidateUrls={badgeCandidateUrls}
            alt={current.title}
            loading="eager"
            fallbackPlaceholder={<span className="text-xl select-none">{current.icon}</span>}
            className="w-full h-full object-contain filter brightness-110 contrast-110"
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[9px] sm:text-[9.5px] font-mono font-black uppercase tracking-widest"
              style={{ color: current.accentColor }}
            >
              {current.kind === 'TIERED' ? 'LOGRO AVANZADO' : 'LOGRO DESBLOQUEADO'}
            </span>
            {queue.length > 1 && (
              <span className="text-[8.5px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200">
                +{queue.length - 1}
              </span>
            )}
          </div>
          <div className="text-xs sm:text-[13px] font-serif font-black text-[#fff6e3] leading-tight truncate mt-0.5">
            {current.title}
          </div>
          <p className="text-[10px] text-[#d6cbb6] font-sans leading-snug line-clamp-2 mt-0.5">
            {current.subtitle}
          </p>
          <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-amber-500/20">
            {current.rewardText ? (
              <span className="text-[9.5px] font-mono font-bold text-[#f0c05a] truncate">
                {current.rewardText}
              </span>
            ) : (
              <span className="text-[9.5px] font-mono font-bold text-emerald-300">
                Recompensa lista
              </span>
            )}
            <span className="text-[9px] font-mono font-bold text-[#f0c05a] group-hover:text-amber-200 shrink-0 uppercase tracking-wide transition-colors">
              Ver ▸
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            gameAudio.playCrispClick();
            onDismiss();
          }}
          aria-label="Cerrar aviso de logro"
          className="absolute top-2 right-2 w-6 h-6 rounded-lg bg-[#040b1a]/92 hover:bg-[#0e1c36] border border-amber-400/45 hover:border-amber-300/85 text-amber-200/85 hover:text-amber-100 text-[11px] font-bold leading-none flex items-center justify-center cursor-pointer transition-colors"
        >
          ×
        </button>
      </div>
    </div>
  );
});
