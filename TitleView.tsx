import React from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import type { SavedGameModeKind } from './playerPersistenceStore';

export interface TitleViewProps {
  hasSavedGame: boolean;
  savedGameMode?: SavedGameModeKind;
  checkHasActualSavedGame: () => boolean;
  titleSelectedIndex: number;
  setTitleSelectedIndex: (idx: number) => void;
  onContinue: () => void;
  onNewCampaign: () => void;
  onExit: () => void;
  onOpenAssetDownloader: () => void;
  FullscreenGameLogo: React.FC<{ className?: string }>;
}

interface TitleMenuOption {
  id: 'continue' | 'new' | 'exit';
  label: string;
  onClick: () => void;
}

const TITLE_AMBIENT_EMBERS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: number;
  duration: string;
  delay: string;
  driftX: string;
  opacity: number;
}> = [
  { left: '8%', bottom: '-4%', size: 2.5, duration: '17s', delay: '-2s', driftX: '14px', opacity: 0.34 },
  { left: '18%', bottom: '-5%', size: 2, duration: '20s', delay: '-9s', driftX: '-12px', opacity: 0.28 },
  { left: '30%', bottom: '-4%', size: 2.5, duration: '16s', delay: '-5s', driftX: '12px', opacity: 0.28 },
  { left: '70%', bottom: '-4%', size: 2.5, duration: '18s', delay: '-11s', driftX: '-14px', opacity: 0.28 },
  { left: '82%', bottom: '-5%', size: 2, duration: '19s', delay: '-4s', driftX: '10px', opacity: 0.3 },
  { left: '92%', bottom: '-4%', size: 3, duration: '15.5s', delay: '-7s', driftX: '-12px', opacity: 0.34 },
];

export const TitleView: React.FC<TitleViewProps> = ({
  hasSavedGame,
  savedGameMode = 'CAMPAIGN',
  checkHasActualSavedGame,
  titleSelectedIndex,
  setTitleSelectedIndex,
  onContinue,
  onNewCampaign,
  onExit,
  onOpenAssetDownloader,
  FullscreenGameLogo,
}) => {
  const hasActualSave = hasSavedGame && checkHasActualSavedGame();
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  const menuOptions: TitleMenuOption[] = [
    ...(hasActualSave
      ? [
          {
            id: 'continue' as const,
            label: savedGameMode === 'STORY_ONLY' ? 'CONTINUAR HISTORIA' : 'CONTINUAR CAMPAÑA',
            onClick: onContinue,
          },
        ]
      : []),
    {
      id: 'new',
      label: 'NUEVA CAMPAÑA',
      onClick: onNewCampaign,
    },
    {
      id: 'exit',
      label: 'SALIR DEL JUEGO',
      onClick: onExit,
    },
  ];

  const safeSelectedIndex = Math.min(titleSelectedIndex, menuOptions.length - 1);

  return (
    <div
      className="relative w-full h-full bg-[#060405] overflow-hidden flex flex-col justify-between select-none z-20 pointer-events-auto animate-fadeIn"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 40%, #1d140e 0%, #0d090b 58%, #050304 100%)',
      }}
    >
      <style>{`
        @keyframes ddbTitleLogoFloat {
          0%, 100% {
            transform: translate3d(0px, -2px, 0) scale(1);
          }
          50% {
            transform: translate3d(0px, 2px, 0) scale(1.008);
          }
        }
        @keyframes ddbTitleEmberRise {
          0% {
            transform: translate3d(0, 0, 0) scale(0.8);
            opacity: 0;
          }
          20% {
            opacity: var(--ember-opacity, 0.3);
          }
          75% {
            opacity: var(--ember-opacity, 0.22);
          }
          100% {
            transform: translate3d(var(--ember-drift, 12px), -88vh, 0) scale(1.05);
            opacity: 0;
          }
        }
        .ddb-title-logo-float {
          animation: ddbTitleLogoFloat 6.5s ease-in-out infinite;
          will-change: transform;
        }
        /* Capa de fondo full-bleed que elimina franjas negras y bordes rectos */
        .ddb-title-bg-cover img {
          position: absolute !important;
          inset: 0 !important;
          width: 100% !important;
          height: 100% !important;
          object-fit: cover !important;
          object-position: center center !important;
          filter: blur(16px) brightness(0.42) saturate(1.05) !important;
          opacity: 1 !important;
          transform: scale(1.08);
        }
        .ddb-title-bg-cover--mobile img {
          filter: blur(9px) brightness(0.42) saturate(1.05) !important;
        }
        /* Ilustración principal grande, nítida y fundida en sus bordes con el fondo */
        .ddb-title-logo-blend {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          max-width: 100%;
          max-height: 100%;
        }
        .ddb-title-logo-blend img {
          position: relative !important;
          inset: auto !important;
          display: block !important;
          height: min(82dvh, 100%) !important;
          width: auto !important;
          max-width: 98vw !important;
          max-height: 82dvh !important;
          object-fit: contain !important;
          object-position: center center !important;
          filter: brightness(1.05) contrast(1.06) saturate(1.06) !important;
          opacity: 1 !important;
          -webkit-mask-image:
            linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%),
            linear-gradient(to bottom, transparent 0%, #000 4%, #000 90%, transparent 100%),
            radial-gradient(ellipse 14% 16% at 96% 94%, transparent 0%, transparent 38%, #000 80%);
          -webkit-mask-composite: source-in;
          mask-image:
            linear-gradient(to right, transparent 0%, #000 10%, #000 90%, transparent 100%),
            linear-gradient(to bottom, transparent 0%, #000 4%, #000 90%, transparent 100%),
            radial-gradient(ellipse 14% 16% at 96% 94%, transparent 0%, transparent 38%, #000 80%);
          mask-composite: intersect;
        }
        @media (max-aspect-ratio: 4/3) {
          .ddb-title-logo-blend img {
            width: 98vw !important;
            height: auto !important;
            max-height: 78dvh !important;
          }
        }
        @media (max-height: 500px) {
          .ddb-title-logo-blend img {
            height: 76dvh !important;
            max-height: 76dvh !important;
          }
        }
        .ddb-title-ember {
          animation: ddbTitleEmberRise var(--ember-dur, 17s) linear infinite;
          animation-delay: var(--ember-delay, 0s);
          will-change: transform, opacity;
        }
        /* Borde dorado/ámbar cálido tenue unificado (CACHÉ OFFLINE, ENTER y botones inactivos) */
        .ddb-title-gold-outline {
          border-color: rgba(217, 168, 72, 0.45);
        }
        .ddb-title-gold-outline:hover,
        .ddb-title-gold-outline:focus-visible {
          border-color: rgba(252, 211, 77, 0.85);
          box-shadow: 0 6px 20px rgba(2, 6, 23, 0.75), 0 0 18px rgba(212, 154, 58, 0.28);
        }
      `}</style>

      {/* Capa de fondo full-bleed (ocupa todo el viewport sin franjas negras) */}
      <div className="fixed inset-0 w-full h-full pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className={`absolute inset-0 w-full h-full ddb-title-bg-cover ${
            isAndroid ? 'ddb-title-bg-cover--mobile' : ''
          }`}
        >
          <FullscreenGameLogo />
        </div>

        {/* Viñeta muy suave en los bordes extremos */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 42%, rgba(20, 14, 9, 0) 35%, rgba(6, 5, 8, 0.48) 78%, rgba(3, 2, 4, 0.85) 100%)',
          }}
        />

        {/* Brasas doradas muy discretas en los laterales */}
        {!isAndroid &&
          TITLE_AMBIENT_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              className="ddb-title-ember absolute rounded-full"
              style={
                {
                  left: ember.left,
                  bottom: ember.bottom,
                  width: `${ember.size}px`,
                  height: `${ember.size}px`,
                  background:
                    'radial-gradient(circle, #fde6a4 0%, #d99b38 60%, rgba(217, 155, 56, 0) 100%)',
                  boxShadow: '0 0 6px rgba(224, 170, 74, 0.35)',
                  '--ember-dur': ember.duration,
                  '--ember-delay': ember.delay,
                  '--ember-drift': ember.driftX,
                  '--ember-opacity': String(ember.opacity),
                } as React.CSSProperties
              }
            />
          ))}
      </div>

      {/* Botón superior izquierdo: descarga / caché offline */}
      <button
        type="button"
        onClick={() => {
          gameAudio.playCrispClick();
          onOpenAssetDownloader();
        }}
        className={`ddb-title-gold-outline absolute top-3 left-3 sm:top-4 sm:left-5 z-40 px-3 sm:px-3.5 h-9 sm:h-9 rounded-xl bg-[#040b1a]/88 hover:bg-[#0b1830]/92 text-amber-200/90 hover:text-amber-100 border shadow-[0_6px_18px_rgba(2,6,23,0.7)] flex items-center gap-2 text-[10.5px] sm:text-xs font-mono font-bold tracking-[0.12em] transition-all duration-200 transform active:scale-95 cursor-pointer ${blurMd} select-none group`}
        aria-label="Descargar Assets a Disco"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300/90 group-hover:translate-y-0.5 transition-transform shrink-0"
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span className="hidden sm:inline">CACHÉ OFFLINE</span>
      </button>

      {/* --- ZONA SUPERIOR-CENTRAL: ILUSTRACIÓN PRINCIPAL (~80% ALTO) FUNDIDA CON EL FONDO --- */}
      <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
        <div className="ddb-title-logo-blend ddb-title-logo-float w-full h-full">
          <FullscreenGameLogo />
        </div>
      </div>

      {/* Degradado oscuro suave exclusivamente detrás de la franja inferior de botones */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 sm:h-32 z-[15]"
        style={{
          background:
            'linear-gradient(180deg, rgba(4, 7, 16, 0) 0%, rgba(4, 7, 16, 0.58) 46%, rgba(3, 6, 14, 0.9) 100%)',
        }}
      />

      {/* --- ZONA INFERIOR: FILA HORIZONTAL COMPACTA DE BOTONES + PIE --- */}
      <div className="relative z-20 shrink-0 w-full flex flex-col items-center px-4 sm:px-6 md:px-8 pt-1.5 pb-3 sm:pb-4 [@media(max-height:500px)]:pb-2">
        <div
          className={`grid grid-cols-1 gap-2.5 sm:gap-3 md:gap-4 w-full max-w-[300px] ${
            menuOptions.length >= 3
              ? 'sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:max-w-[900px]'
              : 'sm:grid-cols-[repeat(2,minmax(0,1fr))] sm:max-w-[540px]'
          }`}
        >
          {menuOptions.map((opt, index) => {
            const isSelected = safeSelectedIndex === index;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTitleSelectedIndex(index);
                  opt.onClick();
                }}
                onMouseEnter={() => {
                  if (safeSelectedIndex !== index) {
                    setTitleSelectedIndex(index);
                  }
                }}
                onFocus={() => setTitleSelectedIndex(index)}
                className={`w-full min-w-0 cursor-pointer transition-all duration-200 text-center px-3 md:px-4 lg:px-6 py-2 sm:py-2.5 [@media(max-height:500px)]:py-1.5 rounded-xl border uppercase font-serif not-italic tracking-[0.09em] md:tracking-[0.12em] lg:tracking-[0.14em] leading-none outline-none focus:outline-none flex items-center justify-center active:scale-[0.98] ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] font-black border-[#f6dfa2] shadow-[0_0_22px_rgba(218,162,64,0.38),inset_0_1px_0_rgba(255,248,220,0.48)] scale-[1.02] z-10'
                    : `ddb-title-gold-outline bg-[#040b1a]/90 text-[#e8dcc4] font-bold hover:text-[#fff6e0] hover:bg-[#0a162d]/92 shadow-[0_6px_18px_rgba(2,6,23,0.72)] ${blurMd}`
                }`}
              >
                <span className="text-[11px] md:text-[13px] lg:text-[14.5px] font-serif not-italic whitespace-nowrap">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Pie de pantalla compacto y consistente */}
        <div
          className="mt-2 sm:mt-2.5 [@media(max-height:500px)]:mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[#d4c4a6]/85 font-mono text-[10px] sm:text-xs tracking-[0.1em]"
          style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.92)' }}
        >
          <span
            className="bg-[#0a1428]/92 text-amber-200 px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wider shadow-[inset_0_1px_0_rgba(251,191,36,0.12)]"
            style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
          >
            ENTER
          </span>
          <span>Seleccionar</span>
          <span className="text-amber-400/55" aria-hidden="true">
            •
          </span>
          <span>© 2026 DUNGEON DICE TEAM</span>
        </div>
      </div>
    </div>
  );
};

export default TitleView;
