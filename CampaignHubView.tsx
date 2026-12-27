import React, { useEffect, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
  MenuScreenShell,
  MenuHeader,
  hasActiveEscapeLayerAtLeast,
} from './MenuShell';
import { MAIN_CDN as MAIN_CDN_BASE, MAIN_RAW as MAIN_RAW_BASE } from './assetSources';

const SAVE_ICON_CANDIDATES = [
  `${MAIN_CDN_BASE}/icono_guardar.webp`,
  `${MAIN_RAW_BASE}/icono_guardar.webp`,
];

const CAMP_BG_CANDIDATES = [
  `${MAIN_CDN_BASE}/campamento.webp`,
  `${MAIN_RAW_BASE}/campamento.webp`,
];

export interface CampaignHubViewProps {
  onReturnToTitle: () => void;
  onEnterCity: () => void;
  onOpenStoryMode?: () => void;
  onOpenCampaigns: () => void;
  onOpenColiseum: () => void;
  onOpenWorkshop: () => void;
  onOpenShop: () => void;
  onOpenCodex: () => void;
  onOpenSpellbook: () => void;
  onOpenGameMenu?: () => void;
  onSaveGame?: () => void;
  hasStartedAnyCampaign?: boolean;
  hasEnteredCampaignSession?: boolean;
  isForgeUnlocked?: boolean;
  isKeyboardNavigationBlocked?: boolean;
  onOpenForge?: () => void;
}

export const CampaignHubView: React.FC<CampaignHubViewProps> = ({
  onReturnToTitle,
  onEnterCity,
  onOpenStoryMode,
  onOpenCampaigns,
  onOpenColiseum,
  onOpenWorkshop,
  onOpenShop,
  onOpenCodex,
  onOpenSpellbook,
  onOpenGameMenu,
  onSaveGame,
  hasStartedAnyCampaign = false,
  hasEnteredCampaignSession = false,
  isForgeUnlocked = false,
  isKeyboardNavigationBlocked = false,
  onOpenForge,
}) => {
  // Estado del elemento activo/posado para el cambio de fondo dinámico en tiempo real
  const [activeItemKey, setActiveItemKey] = useState<string>('campamento');
  const isCompact = useCompactViewport(500, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  const getCampIconCandidates = (fileBase: string) => [
    `${MAIN_CDN_BASE}/${fileBase}.webp`,
    `${MAIN_RAW_BASE}/${fileBase}.webp`,
  ];

  // El icono de CIUDAD solo debe aparecer cuando ya se ha iniciado la campaña en curso
  const canShowCity = Boolean(hasStartedAnyCampaign && hasEnteredCampaignSession);

  const hubItems: Array<{
    id: string;
    title: string;
    sub: string;
    iconFile: string | null;
    color: string;
    bgCandidates: string[];
    action: () => void;
  }> = [
    ...(canShowCity
      ? [
          {
            id: 'city',
            title: 'CIUDAD',
            sub: 'Exploración Urbana 3D',
            iconFile: 'icono_reanudar',
            color: '#10b981',
            bgCandidates: [
              `${MAIN_CDN_BASE}/fondo_cyty.webp`,
              `${MAIN_RAW_BASE}/fondo_cyty.webp`,
            ],
            action: onEnterCity,
          },
        ]
      : []),
    ...(onOpenStoryMode
      ? [
          {
            id: 'story_mode',
            title: 'MODO HISTORIA',
            sub: 'Lore Expandido (4 Crónicas)',
            iconFile: 'icono_historia',
            color: '#fbbf24',
            bgCandidates: [
              `${MAIN_CDN_BASE}/master_throne.webp`,
              `${MAIN_RAW_BASE}/master_throne.webp`,
            ],
            action: onOpenStoryMode,
          },
        ]
      : []),
    {
      id: 'campaign',
      title: 'CAMPAÑAS',
      sub: 'Modo Rápido de Combate',
      iconFile: 'icono_campana',
      color: '#f59e0b',
      bgCandidates: [
        `${MAIN_CDN_BASE}/campana_1.webp`,
        `${MAIN_RAW_BASE}/campana_1.webp`,
      ],
      action: onOpenCampaigns,
    },
    {
      id: 'coliseum',
      title: 'COLISEO',
      sub: 'Gran Arena y Supervivencia',
      iconFile: 'icono_coliseo',
      color: '#f43f5e',
      bgCandidates: [
        `${MAIN_CDN_BASE}/coliseo_fondo.webp`,
        `${MAIN_RAW_BASE}/coliseo_fondo.webp`,
      ],
      action: onOpenColiseum,
    },
    {
      id: 'workshop',
      title: 'TALLER',
      sub: 'Gestión de Dados y Orbes',
      iconFile: 'icono_taller',
      color: '#38bdf8',
      bgCandidates: [
        `${MAIN_CDN_BASE}/fondo_taller.webp`,
        `${MAIN_RAW_BASE}/fondo_taller.webp`,
      ],
      action: onOpenWorkshop,
    },
    ...(isForgeUnlocked && onOpenForge
      ? [
          {
            id: 'forge',
            title: 'FORJA',
            sub: 'Gran Fragua Alquímica',
            iconFile: 'icono_forja',
            color: '#c084fc',
            bgCandidates: [
              `${MAIN_CDN_BASE}/forja_fondo.webp`,
              `${MAIN_RAW_BASE}/forja_fondo.webp`,
            ],
            action: onOpenForge,
          },
        ]
      : []),
    {
      id: 'shop',
      title: 'TIENDA',
      sub: 'Bazar Místico de Salomón',
      iconFile: 'icono_tienda',
      color: '#e879f9',
      bgCandidates: [
        `${MAIN_CDN_BASE}/solomon.webp`,
        `${MAIN_RAW_BASE}/solomon.webp`,
      ],
      action: onOpenShop,
    },
    {
      id: 'codex',
      title: 'CÓDICE',
      sub: 'Compendio y Bestiario',
      iconFile: 'icono_codice',
      color: '#fbbf24',
      bgCandidates: [
        `${MAIN_CDN_BASE}/codice.webp`,
        `${MAIN_RAW_BASE}/codice.webp`,
      ],
      action: onOpenCodex,
    },
    {
      id: 'spellbook',
      title: 'GRIMORIO',
      sub: 'Libro de Hechizos',
      iconFile: 'icono_grimorio',
      color: '#34d399',
      bgCandidates: [
        `${MAIN_CDN_BASE}/libro.webp`,
        `${MAIN_RAW_BASE}/libro.webp`,
      ],
      action: onOpenSpellbook,
    },
  ];

  // Determinar los candidatos de fondo según el elemento activo/posado
  const activeHubItem = hubItems.find((item) => item.id === activeItemKey);
  const bgCacheKey = activeHubItem ? `hub_bg_${activeHubItem.id}` : 'bg_camp';
  const currentBgCandidates = activeHubItem
    ? Array.from(new Set([...activeHubItem.bgCandidates, ...CAMP_BG_CANDIDATES]))
    : CAMP_BG_CANDIDATES;

  // Título y categoría dinámica de la pantalla actual en la cabecera superior
  const currentScreenTitle = activeHubItem ? activeHubItem.title : 'CAMPAMENTO';
  const currentScreenCategory = activeHubItem ? activeHubItem.sub : 'CAMPAMENTO DE GUERRA';
  const hubHeaderBoxStyle: React.CSSProperties = {
    ...GOLD_BOX_STYLE,
    transition: 'box-shadow 260ms ease, border-color 260ms ease',
  };

  const hubNavStateRef = useRef({
    hubItems,
    activeItemKey,
    isKeyboardNavigationBlocked,
  });
  hubNavStateRef.current = {
    hubItems,
    activeItemKey,
    isKeyboardNavigationBlocked,
  };

  useEffect(() => {
    const handleHubKeyDown = (e: KeyboardEvent) => {
      const { hubItems: items, activeItemKey: currentKey, isKeyboardNavigationBlocked: blocked } =
        hubNavStateRef.current;
      if (blocked || hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.MODAL) || items.length === 0) {
        return;
      }

      const currentIdx = items.findIndex((item) => item.id === currentKey);
      if (e.key === 'ArrowRight' || e.key === 'Right' || e.key === 'ArrowDown' || e.key === 'Down') {
        e.preventDefault();
        gameAudio.playCrispClick();
        const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % items.length;
        setActiveItemKey(items[nextIdx].id);
      } else if (e.key === 'ArrowLeft' || e.key === 'Left' || e.key === 'ArrowUp' || e.key === 'Up') {
        e.preventDefault();
        gameAudio.playCrispClick();
        const prevIdx =
          currentIdx === -1 ? items.length - 1 : (currentIdx - 1 + items.length) % items.length;
        setActiveItemKey(items[prevIdx].id);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const targetEl = (e.target as HTMLElement | null) || (document.activeElement as HTMLElement | null);
        const isInteractiveTarget = Boolean(
          targetEl &&
            targetEl.closest(
              'button, a, input, textarea, select, [role="button"], [contenteditable="true"]'
            )
        );
        if (isInteractiveTarget || currentIdx === -1) return;
        e.preventDefault();
        gameAudio.playConfirmSelect();
        items[currentIdx].action();
      }
    };

    window.addEventListener('keydown', handleHubKeyDown);
    return () => window.removeEventListener('keydown', handleHubKeyDown);
  }, []);

  return (
    <MenuScreenShell
      positioning="absolute"
      zIndexClass="z-20"
      veilClassName=""
      vignetteClassName=""
      background={
        <CachedImage
          key={bgCacheKey}
          cacheKey={bgCacheKey}
          candidateUrls={currentBgCandidates}
          alt={currentScreenTitle}
          loading="eager"
          fallbackPlaceholder={
            <div className="w-full h-full bg-gradient-to-br from-slate-950 via-amber-950/30 to-black" />
          }
          className="w-full h-full object-cover object-center scale-100 transition-all duration-500 animate-fadeIn pointer-events-none select-none"
        />
      }
    >
      <style>{`
        @keyframes chvTextFade {
          0% { opacity: 0.35; transform: translate3d(0, 2px, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        .chv-smooth-swap {
          animation: chvTextFade 240ms ease-out;
        }
        .chv-medallion {
          transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
            border-color 220ms ease,
            box-shadow 240ms ease,
            background-color 220ms ease,
            opacity 220ms ease;
          will-change: transform;
        }
        .chv-header-gold h2,
        .chv-header-gold span {
          transition: color 260ms ease, opacity 260ms ease;
        }
      `}</style>

      <MenuHeader
        eyebrow={currentScreenCategory}
        eyebrowColorClass="transition-all duration-300"
        eyebrowColor={GOLD_EYEBROW_COLOR}
        title={currentScreenTitle}
        titleColor={GOLD_TITLE_COLOR}
        boxed
        boxBorderClass="border-amber-400/45"
        boxStyle={hubHeaderBoxStyle}
        alignItemsClass="items-center"
        extraClassName="chv-header-gold"
        onBack={onReturnToTitle}
        backButtonProps={{
          variant: 'pill',
          tone: 'gold',
          label: 'VOLVER',
          ariaLabel: 'Salir a la Portada Principal',
        }}
        rightActions={
          <div className="relative group shrink-0">
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                if (onOpenGameMenu) {
                  onOpenGameMenu();
                } else {
                  onSaveGame?.();
                }
              }}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-amber-400/45 hover:border-amber-300/85 flex items-center justify-center p-1 transition-all duration-200 transform active:scale-95 cursor-pointer relative overflow-hidden ${blurMd}`}
              aria-label="Ajustes y Menú de Juego"
              title="Ajustes y Menú de Juego"
              style={{
                backgroundColor: 'rgba(4, 11, 26, 0.88)',
                boxShadow:
                  '0 6px 18px rgba(2, 6, 23, 0.82), 0 0 12px rgba(212, 154, 58, 0.14), inset 0 0 10px rgba(212, 154, 58, 0.1)',
              }}
            >
              <div
                className="absolute inset-0 pointer-events-none opacity-45 group-hover:opacity-85 transition-opacity"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(226, 178, 86, 0.28) 0%, transparent 72%)',
                }}
              />
              <CachedImage
                cacheKey="icono_guardar_main"
                candidateUrls={SAVE_ICON_CANDIDATES}
                alt="Menú de Juego"
                loading="eager"
                fallbackPlaceholder={<></>}
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain filter brightness-110 contrast-110 pointer-events-none group-hover:scale-110 transition-transform relative z-10"
                style={{ mixBlendMode: 'screen' }}
              />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none absolute top-full right-0 mt-1.5 px-2.5 py-1 rounded-lg bg-[#040b1a]/95 border border-amber-400/45 text-[10px] font-mono font-bold text-amber-100/95 tracking-wide whitespace-nowrap shadow-[0_6px_18px_rgba(2,6,23,0.9)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 z-40"
            >
              Ajustes del Reino
            </span>
          </div>
        }
      />

      {/* FILA CENTRAL DE MEDALLONES CIRCULARES (SIN TEXTO DEBAJO) */}
      <div className="relative z-10 w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center my-auto pointer-events-auto py-4 sm:py-6 overflow-y-auto touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex flex-wrap items-center justify-center gap-3.5 sm:gap-5 md:gap-6 px-4 py-5">
          {hubItems.map((item) => {
            const isHovered = activeItemKey === item.id;
            const iconCandidates = item.iconFile ? getCampIconCandidates(item.iconFile) : [];

            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isHovered}
                aria-label={item.title}
                onClick={() => {
                  if (activeItemKey === item.id) {
                    gameAudio.playConfirmSelect();
                    item.action();
                  } else {
                    gameAudio.playCrispClick();
                    setActiveItemKey(item.id);
                  }
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse' && activeItemKey !== item.id) {
                    setActiveItemKey(item.id);
                    gameAudio.playHoverMicroTone();
                  }
                }}
                className={`chv-medallion ${
                  isCompact
                    ? 'w-[54px] h-[54px] sm:w-[62px] sm:h-[62px]'
                    : 'w-[62px] h-[62px] sm:w-[76px] sm:h-[76px] md:w-[84px] md:h-[84px]'
                } shrink-0 rounded-full outline-none focus:outline-none flex items-center justify-center p-1.5 sm:p-2 active:scale-95 cursor-pointer relative overflow-hidden ${
                  isAndroid ? '' : 'backdrop-blur-md'
                } ${
                  isHovered
                    ? isCompact
                      ? 'scale-110 z-30 border-[1.5px] ring-1 ring-amber-200/55'
                      : 'scale-110 sm:scale-[1.14] z-30 -translate-y-1.5 border-[1.5px] ring-1 ring-amber-200/60'
                    : 'scale-95 sm:scale-100 border opacity-92 hover:opacity-100 hover:scale-105'
                }`}
                style={{
                  borderColor: isHovered ? '#f0c05a' : 'rgba(217, 168, 72, 0.3)',
                  backgroundColor: isHovered ? 'rgba(12, 18, 34, 0.92)' : 'rgba(4, 11, 26, 0.86)',
                  boxShadow: isHovered
                    ? '0 14px 28px rgba(0, 0, 0, 0.88), 0 0 22px rgba(226, 178, 86, 0.46), inset 0 0 14px rgba(226, 178, 86, 0.2)'
                    : '0 10px 24px rgba(0, 0, 0, 0.82), 0 4px 10px rgba(2, 6, 23, 0.88), inset 0 0 10px rgba(2, 6, 23, 0.55)',
                }}
              >
                {/* Resplandor radial cálido sutil detrás del medallón */}
                <div
                  className="absolute inset-0 rounded-full pointer-events-none transition-opacity duration-300"
                  style={{
                    background: isHovered
                      ? 'radial-gradient(circle at center, rgba(232, 186, 88, 0.34) 0%, transparent 74%)'
                      : `radial-gradient(circle at center, ${item.color}2e 0%, transparent 74%)`,
                    opacity: isHovered ? 1 : 0.65,
                  }}
                />

                {/* Ilustración oficial con Caché Persistente */}
                {item.iconFile ? (
                  <CachedImage
                    cacheKey={`hub_icon_${item.iconFile}`}
                    candidateUrls={iconCandidates}
                    alt={item.title}
                    loading="eager"
                    fallbackPlaceholder={
                      item.id === 'story_mode' ? (
                        <BookOpen
                          className={`w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.55)] pointer-events-none select-none transition-transform duration-300 relative z-10 ${
                            isHovered ? 'scale-110' : 'scale-100'
                          }`}
                        />
                      ) : (
                        <></>
                      )
                    }
                    className={`w-full h-full object-contain filter brightness-110 contrast-110 pointer-events-none select-none transition-transform duration-300 relative z-10 ${
                      isHovered ? 'scale-110' : 'scale-100'
                    }`}
                    style={{
                      mixBlendMode: 'screen',
                    }}
                  />
                ) : (
                  <BookOpen
                    className={`w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.55)] pointer-events-none select-none transition-transform duration-300 relative z-10 ${
                      isHovered ? 'scale-110' : 'scale-100'
                    }`}
                  />
                )}

                {/* Pequeño punto dorado discreto indicando selección */}
                {isHovered && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#f0c05a] shadow-[0_0_8px_rgba(240,192,90,0.85)] z-20"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* PIE DE PANTALLA: BOTÓN PRINCIPAL DORADO/ÁMBAR CENTRADO BAJO EL EJE DEL TRONO */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-center pb-2 sm:pb-3 pointer-events-auto min-h-[46px]">
        {activeHubItem ? (
          <button
            key={activeHubItem.id}
            type="button"
            onClick={() => {
              gameAudio.playConfirmSelect();
              activeHubItem.action();
            }}
            className={`chv-smooth-swap flex items-center justify-center gap-2 py-2.5 sm:py-3 px-7 sm:px-9 rounded-xl border transition-all duration-200 transform ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            <span className="text-xs sm:text-sm font-black font-serif tracking-[0.16em] uppercase whitespace-nowrap">
              ENTRAR A {activeHubItem.title} ▸
            </span>
          </button>
        ) : (
          <div className="h-[42px]" aria-hidden="true" />
        )}
      </div>
    </MenuScreenShell>
  );
};

export default CampaignHubView;
