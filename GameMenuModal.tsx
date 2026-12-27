import React, { useState, useEffect, useRef } from 'react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { ASSET_MANIFEST } from './assetManifest';
import {
  ESCAPE_PRIORITY,
  MenuScreenShell,
  MenuHeader,
  MenuIconRail,
  MenuFooterInfoPanel,
  useEscapeLayer,
} from './MenuShell';
import {
  refreshRepoSprites,
  setCharacterRenderMode,
  useCharacterRenderMode,
  useRepoSpriteIndexStatus,
} from './spriteCharacterRenderer';
import { setFloorRenderMode, useFloorRenderMode } from './floorSpriteRenderer';
import {
  BoardTileStyle,
  CommandWheelStyle,
  hasCustomCombatHudPrefs,
  requestOpenCombatHudEditor,
  resetCombatHudPrefs,
  updateCombatHudPrefs,
  useCombatHudPrefs,
} from './combatHudPrefsStore';
import {
  PERFORMANCE_PROFILE_IDS,
  PERFORMANCE_PROFILES,
  setPerformanceProfileId,
  usePerformanceProfile,
} from './performanceProfileStore';
import {
  KEYBINDING_DEFINITIONS,
  KeybindingActionId,
  KeybindingScope,
  formatKeyLabel,
  hasCustomKeybindings,
  resetKeybindings,
  setKeybinding,
  useKeybindings,
} from './keybindingsStore';

export interface GameMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentScreen: string;
  isSfxMuted: boolean;
  setIsSfxMuted: React.Dispatch<React.SetStateAction<boolean>>;
  isMusicMuted: boolean;
  setIsMusicMuted: React.Dispatch<React.SetStateAction<boolean>>;
  musicVolume: number;
  setMusicVolume: React.Dispatch<React.SetStateAction<number>>;
  ambienceVolume: number;
  setAmbienceVolume: React.Dispatch<React.SetStateAction<number>>;
  sfxVolume: number;
  setSfxVolume: React.Dispatch<React.SetStateAction<number>>;
  descFontSize: number;
  setDescFontSize: (size: number) => void;
  isFullscreen: boolean;
  toggleAppFullscreen: () => void;
  onOpenMasterPiece: () => void;
  onOpenStats: () => void;
  onOpenTrophies?: () => void;
  onOpenTieredAchievements?: () => void;
  onOpenSaveMenu?: () => void;
  isSaveLockedInTournament?: boolean;
  isStoryModeContext?: boolean;
  isForgeUnlocked?: boolean;
  onReturnToHub: () => void;
  FullscreenMenuBackground: React.FC<{ className?: string }>;
}

type MenuSectionId = 'audio' | 'ficha' | 'logros' | 'avanzados' | 'stats' | 'pantalla' | 'guardar' | 'salir';

export const GameMenuModal: React.FC<GameMenuModalProps> = ({
  isOpen,
  onClose,
  currentScreen,
  isSfxMuted,
  setIsSfxMuted,
  isMusicMuted,
  setIsMusicMuted,
  musicVolume,
  setMusicVolume,
  ambienceVolume,
  setAmbienceVolume,
  sfxVolume,
  setSfxVolume,
  descFontSize,
  setDescFontSize,
  isFullscreen,
  toggleAppFullscreen,
  onOpenMasterPiece,
  onOpenStats,
  onOpenTrophies,
  onOpenTieredAchievements,
  onOpenSaveMenu,
  isSaveLockedInTournament = false,
  isStoryModeContext = false,
  isForgeUnlocked = false,
  onReturnToHub,
  FullscreenMenuBackground,
}) => {
  const [activeSection, setActiveSection] = useState<MenuSectionId>('audio');
  const [activeSubModal, setActiveSubModal] = useState<'audio' | 'pantalla' | 'teclas' | null>(null);
  const activeSubModalRef = useRef<'audio' | 'pantalla' | 'teclas' | null>(activeSubModal);
  activeSubModalRef.current = activeSubModal;
  const [keybindTab, setKeybindTab] = useState<KeybindingScope>('combat');
  const [listeningActionId, setListeningActionId] = useState<KeybindingActionId | null>(null);
  const listeningActionIdRef = useRef<KeybindingActionId | null>(null);
  listeningActionIdRef.current = listeningActionId;
  const [rebindFeedback, setRebindFeedback] = useState<{
    text: string;
    tone: 'info' | 'warn';
  } | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<{ title: string; text: string } | null>(null);

  useEscapeLayer({
    enabled: isOpen && activeSubModal !== null,
    priority: ESCAPE_PRIORITY.MODAL_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      if (listeningActionIdRef.current) {
        setListeningActionId(null);
        setRebindFeedback(null);
        return;
      }
      if (activeSubModalRef.current === 'teclas') {
        setActiveSubModal('pantalla');
        return;
      }
      setActiveSubModal(null);
    },
  });

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onClose();
    },
  });
  const isCompact = useCompactViewport(640, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const characterRenderMode = useCharacterRenderMode();
  const floorRenderMode = useFloorRenderMode();
  const repoSpriteStatus = useRepoSpriteIndexStatus();
  const combatHudPrefs = useCombatHudPrefs();
  const performanceProfile = usePerformanceProfile();
  const keybindings = useKeybindings();
  const hasCustomHud = hasCustomCombatHudPrefs(combatHudPrefs);
  const hasCustomKeys = hasCustomKeybindings(keybindings);
  const hasCustomKeysInTab = hasCustomKeybindings(keybindings, keybindTab);
  const blurSm = isAndroid ? '' : 'backdrop-blur-sm';

  const renderBoardTileStyleCard = () => (
    <div
      className={`w-full p-4 rounded-xl border flex flex-col gap-2.5 ${blurMd}`}
      style={{
        backgroundColor: 'rgba(10, 16, 30, 0.88)',
        borderColor: 'rgba(217, 168, 72, 0.45)',
        boxShadow:
          '0 10px 26px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-serif font-bold text-[#f3ecdc]">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0 text-[#f0c05a]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="12 2.5 20.2 7.25 20.2 16.75 12 21.5 3.8 16.75 3.8 7.25 12 2.5" />
          </svg>
          <span className="truncate">Estilo de Celdas</span>
        </span>
        <span className="text-[#f0c05a] font-mono text-[10.5px] font-black shrink-0">
          {combatHudPrefs.boardTileStyle === 'TRANSLUCENT' ? 'Translúcido' : 'Clásico'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { id: 'CLASSIC' as BoardTileStyle, label: 'Clásico' },
            { id: 'TRANSLUCENT' as BoardTileStyle, label: 'Translúcido' },
          ] as const
        ).map((opt) => {
          const isActive = combatHudPrefs.boardTileStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                gameAudio.playCrispClick();
                updateCombatHudPrefs({ boardTileStyle: opt.id });
              }}
              className={`py-2 px-2 rounded-xl font-serif text-xs tracking-wider border transition cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] font-black border-[#f6dfa2] shadow-[0_0_12px_rgba(218,162,64,0.28)]'
                  : 'bg-[#050b18]/88 text-[#e8dcc4] border-[#d9a848]/30 hover:text-[#fff6e0] hover:border-[#f0c05a]/75 font-bold'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] leading-snug text-[#d8ccb4]/90 font-sans">
        {combatHudPrefs.boardTileStyle === 'TRANSLUCENT'
          ? 'Celdas semitransparentes que muestran la piedra inferior con bordes marfil cálido.'
          : 'Celdas hexagonales oscuras sólidas con runas grabadas.'}
      </p>
    </div>
  );

  useEffect(() => {
    if (!isOpen || currentScreen !== 'COMBAT') {
      setBlockedNotice(null);
    }
    if (!isOpen) {
      setActiveSubModal(null);
      setListeningActionId(null);
      setRebindFeedback(null);
    }
  }, [isOpen, currentScreen]);

  useEffect(() => {
    if (activeSubModal !== 'teclas') {
      setListeningActionId(null);
      setRebindFeedback(null);
    }
  }, [activeSubModal]);

  useEffect(() => {
    if (!isOpen || activeSubModal !== 'teclas' || !listeningActionId) return;

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
      if (event.repeat) return;

      if (event.key === 'Escape') {
        gameAudio.playCrispClick();
        setListeningActionId(null);
        setRebindFeedback(null);
        return;
      }

      const result = setKeybinding(listeningActionId, event.key);
      if (result.ok === false) {
        gameAudio.playErrorBuzz();
        setRebindFeedback({ text: result.reason, tone: 'warn' });
        return;
      }

      gameAudio.playConfirmSelect();
      const targetDef = KEYBINDING_DEFINITIONS.find((d) => d.id === listeningActionId);
      const formatted = formatKeyLabel(event.key);
      setListeningActionId(null);
      if (result.swappedWith) {
        setRebindFeedback({
          text: `Tecla ${formatted} asignada a "${targetDef?.label || ''}" (intercambiada con "${result.swappedWith}").`,
          tone: 'info',
        });
      } else {
        setRebindFeedback({
          text: `Tecla ${formatted} asignada a "${targetDef?.label || ''}".`,
          tone: 'info',
        });
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isOpen, activeSubModal, listeningActionId]);

  if (!isOpen) return null;

  const isExitLockedInCombat = currentScreen === 'COMBAT';
  const isMasterPieceLockedInCombat = currentScreen === 'COMBAT';
  const isSaveActionLocked =
    !isStoryModeContext && currentScreen !== 'CAMPAIGN_HUB' && isSaveLockedInTournament;

  const menuSections = [
    {
      id: 'audio' as const,
      title: 'AUDIO Y VOLUMEN',
      sub: 'Efectos sonoros y música ambiental',
      badge: 'SFX y Música',
      color: '#f59e0b',
      manifestKey: 'icon_audio',
      desc: 'Configuración acústica de la partida: ajusta el volumen de música ambiental y los efectos de sonido.',
    },
    {
      id: 'ficha' as const,
      title: 'FICHA MAESTRA',
      sub: 'Títulos reales y orbes engarzados',
      badge: isMasterPieceLockedInCombat ? '🔒 En Combate' : 'Soberano',
      color: '#38bdf8',
      manifestKey: 'icon_ficha_maestra',
      desc: isMasterPieceLockedInCombat
        ? 'No puedes acceder a la Ficha Maestra durante una batalla para evitar cambios a mitad del combate. Concluye la batalla para personalizar a tu Soberano.'
        : 'Personalización de tu Rey Soberano: equipa títulos desbloqueados, aureolas y orbes en la sala del trono.',
    },
    {
      id: 'logros' as const,
      title: 'SALA DE LOGROS',
      sub: 'Trofeos de campaña y hazañas',
      badge: 'Trofeos',
      color: '#f59e0b',
      manifestKey: 'icon_trophies',
      desc: 'Salón de trofeos y hazañas del reino: consulta tus logros clásicos y reclama recompensas desbloqueadas.',
    },
    {
      id: 'avanzados' as const,
      title: 'LOGROS AVANZADOS',
      sub: 'Desafíos de maestría (Bronce, Plata, Oro, Leyenda)',
      badge: 'Maestría',
      color: '#c084fc',
      manifestKey: 'icon_advanced_achievements',
      desc: isForgeUnlocked
        ? 'Desafíos escalonados de maestría: revisa tu progreso por rangos y reclama materiales de forja y oro.'
        : 'Desafíos escalonados de maestría: revisa tu progreso por rangos y reclama recompensas y oro.',
    },
    {
      id: 'stats' as const,
      title: 'ESTADÍSTICAS',
      sub: 'Registro histórico de tiradas y victorias',
      badge: 'Historial',
      color: '#34d399',
      manifestKey: 'icon_stats',
      desc: 'Historial detallado de combates, victorias, invocaciones, titanes despertados y tiradas de dados.',
    },
    {
      id: 'pantalla' as const,
      title: 'PANTALLA Y CONTROLES',
      sub: 'Gráficos, HUD móvil y atajos de teclado',
      badge: 'Interfaz',
      color: '#fbbf24',
      manifestKey: 'icon_display',
      desc: 'Ajusta tamaño de texto, gráficos, posición del HUD en combate, atajos de teclado personalizados y pantalla completa.',
    },
    {
      id: 'guardar' as const,
      title: isStoryModeContext ? 'GUARDAR HISTORIA' : 'GUARDAR PARTIDA',
      sub: isStoryModeContext
        ? 'Guardado individual del Modo Historia'
        : 'Guardado individual (Campaña / Historia)',
      badge: isSaveActionLocked
        ? '🔒 En Torneo'
        : isStoryModeContext
        ? 'Historia'
        : 'Progreso',
      color: isStoryModeContext ? '#fbbf24' : '#10b981',
      manifestKey: 'icon_save',
      desc: isSaveActionLocked
        ? 'No puedes guardar la Campaña mientras disputas el Gran Torneo. Concluye la Gran Final para habilitar el guardado.'
        : isStoryModeContext
        ? 'Guarda tu avance individual del Modo Historia junto con tu perfil de jugador, sin afectar tu guardado de Campaña.'
        : 'Conserva tu avance en archivos individuales de Campaña o Modo Historia compartiendo únicamente tu perfil de jugador.',
    },
    {
      id: 'salir' as const,
      title: 'SALIR AL CAMPAMENTO',
      sub: 'Regresar al cuartel del campamento',
      badge: isExitLockedInCombat ? '🔒 En Combate' : 'Campamento',
      color: '#f43f5e',
      manifestKey: 'icon_camp_exit',
      desc: currentScreen === 'COMBAT'
        ? 'No puedes abandonar durante combate directo. Concluye la batalla o usa el botón Rendirse en la arena.'
        : 'Regresa a la plaza del Campamento de Guerra.',
    },
  ];

  const selectedMeta = menuSections.find((s) => s.id === activeSection) || menuSections[0];

  const getMenuIconCandidateUrls = (manifestKey: string) => {
    const entry = ASSET_MANIFEST[manifestKey];
    if (entry) {
      return [entry.primary, entry.fallback];
    }
    return [];
  };

  const handleOpenSubScreen = (secId: MenuSectionId) => {
    if (secId === 'ficha' && isMasterPieceLockedInCombat) {
      gameAudio.playErrorBuzz();
      setBlockedNotice({
        title: 'Ficha Maestra bloqueada en combate',
        text: 'No puedes modificar la Ficha Maestra durante una batalla activa para evitar cambios a mitad del combate. Concluye la batalla para personalizar a tu Soberano.',
      });
      return;
    }

    if (secId === 'salir' && isExitLockedInCombat) {
      gameAudio.playErrorBuzz();
      setBlockedNotice({
        title: 'Salida bloqueada en combate',
        text: 'No puedes salir al campamento durante un combate activo. Concluye la batalla o usa el botón Rendirse en la arena.',
      });
      return;
    }

    if (secId === 'guardar' && isSaveActionLocked) {
      gameAudio.playErrorBuzz();
      setBlockedNotice({
        title: 'Guardado bloqueado en Torneo',
        text: '¡Torneo en curso! No puedes guardar la Campaña hasta finalizar la Gran Final en la Gran Arena.',
      });
      return;
    }

    setBlockedNotice(null);
    gameAudio.playConfirmSelect();

    if (secId === 'audio') {
      setActiveSubModal('audio');
    } else if (secId === 'pantalla') {
      setActiveSubModal('pantalla');
    } else if (secId === 'ficha') {
      onClose();
      onOpenMasterPiece();
    } else if (secId === 'stats') {
      onClose();
      onOpenStats();
    } else if (secId === 'logros') {
      onClose();
      if (onOpenTrophies) onOpenTrophies();
    } else if (secId === 'avanzados') {
      onClose();
      if (onOpenTieredAchievements) onOpenTieredAchievements();
    } else if (secId === 'guardar') {
      onClose();
      if (onOpenSaveMenu) onOpenSaveMenu();
    } else if (secId === 'salir') {
      onClose();
      onReturnToHub();
    }
  };

  return (
    <MenuScreenShell
      positioning="fixed"
      zIndexClass="z-[150]"
      background={<FullscreenMenuBackground />}
      onBackdropClick={activeSubModal ? undefined : onClose}
    >
      <MenuHeader
        eyebrow="AJUSTES DEL REINO"
        title={selectedMeta.title}
        titleColor={selectedMeta.color}
        titleExtra={
          <>
            {selectedMeta.id === 'ficha' && isMasterPieceLockedInCombat && (
              <span className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/70 text-[10px] font-mono font-bold text-rose-300 uppercase">
                🔒 Bloqueado en combate
              </span>
            )}
            {selectedMeta.id === 'salir' && isExitLockedInCombat && (
              <span className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/70 text-[10px] font-mono font-bold text-rose-300 uppercase">
                🔒 Bloqueado en combate
              </span>
            )}
            {selectedMeta.id === 'guardar' && isSaveActionLocked && (
              <span className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/70 text-[10px] font-mono font-bold text-rose-300 uppercase">
                🔒 Bloqueado en Torneo
              </span>
            )}
          </>
        }
        onBack={onClose}
        backButtonProps={{ variant: 'pill', label: 'VOLVER', ariaLabel: 'Volver' }}
        stopPropagation
      />

      <MenuIconRail
        items={menuSections.map((sec) => {
          const isLocked =
            (sec.id === 'ficha' && isMasterPieceLockedInCombat) ||
            (sec.id === 'salir' && isExitLockedInCombat) ||
            (sec.id === 'guardar' && isSaveActionLocked);
          return {
            id: sec.id,
            title: sec.title,
            color: sec.color,
            cacheKey: `menu_icon_${sec.manifestKey}`,
            candidateUrls: getMenuIconCandidateUrls(sec.manifestKey),
            locked: isLocked,
            ariaLabel: isLocked
              ? sec.id === 'guardar'
                ? `${sec.title} (Bloqueado en Torneo)`
                : `${sec.title} (Bloqueado en combate)`
              : sec.title,
          };
        })}
        activeId={activeSection}
        isCompact={isCompact}
        variant="menu"
        framedRail
        alignWithHeader
        compactWrapClassName="max-w-[270px] sm:max-w-[320px]"
        compactSizeClassName="w-11 h-11 sm:w-12 sm:h-12"
        desktopSizeClassName="w-10 h-10 sm:w-11 sm:h-11 [@media(max-height:760px)]:w-10 [@media(max-height:760px)]:h-10 [@media(max-height:560px)]:w-9 [@media(max-height:560px)]:h-9"
        gapClassName="gap-1.5 [@media(max-height:560px)]:gap-1"
        onSelect={(id, e) => {
          const secId = id as MenuSectionId;
          if (activeSection === secId || e.detail >= 2) {
            handleOpenSubScreen(secId);
          } else {
            setActiveSection(secId);
            setBlockedNotice(null);
            gameAudio.playCrispClick();
          }
        }}
        onHoverSelect={(id) => {
          setActiveSection(id as MenuSectionId);
          setBlockedNotice(null);
          gameAudio.playCrispClick();
        }}
        sideContent={
          blockedNotice && (
            <div className={`flex-1 max-w-md bg-black/90 border-2 border-rose-500/75 rounded-2xl p-4 shadow-[0_0_35px_rgba(244,63,94,0.45)] ${blurMd} animate-fadeIn`}>
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 text-rose-300 font-serif font-black text-xs sm:text-sm uppercase tracking-wider">
                  <span>🔒</span>
                  <span>{blockedNotice.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBlockedNotice(null)}
                  className="text-slate-400 hover:text-white text-xs font-mono px-1.5 py-0.5 rounded border border-slate-700 cursor-pointer"
                  aria-label="Cerrar aviso"
                >
                  ✕
                </button>
              </div>
              <p className="text-xs text-slate-200 font-sans leading-relaxed">
                {blockedNotice.text}
              </p>
            </div>
          )
        }
      />

      <MenuFooterInfoPanel
        description={selectedMeta.desc}
        badge={selectedMeta.badge}
        color={selectedMeta.color}
        buttonVariant="accentDark"
        warningNote={
          selectedMeta.id === 'salir' && !isExitLockedInCombat
            ? 'Recuerda guardar manualmente tu progreso con GUARDAR antes de ir al Campamento.'
            : undefined
        }
        onEnter={() => handleOpenSubScreen(selectedMeta.id)}
      />

      {/* SUB-MODAL DE AUDIO Y VOLUMEN */}
      {activeSubModal === 'audio' && (
        <div
          className={`fixed inset-0 z-[160] overflow-y-auto touch-pan-y ${isAndroid ? 'bg-[#020617]/90' : `bg-[#020617]/82 ${blurSm}`} flex items-center justify-center p-4 animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          onClick={(e) => {
            e.stopPropagation();
            gameAudio.playCrispClick();
            setActiveSubModal(null);
          }}
        >
          <style>{`
            .pg-audio-slider {
              -webkit-appearance: none;
              appearance: none;
              height: 7px;
              border-radius: 9999px;
              outline: none;
            }
            .pg-audio-slider::-webkit-slider-thumb {
              -webkit-appearance: none;
              appearance: none;
              width: 16px;
              height: 16px;
              border-radius: 9999px;
              background: radial-gradient(circle at 35% 32%, #f4d98e 0%, #d49a3a 62%, #9a691f 100%);
              border: 1.5px solid #f7e4b2;
              box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55), 0 0 6px rgba(212, 154, 58, 0.28);
              cursor: pointer;
              transition: transform 0.15s ease, box-shadow 0.15s ease;
            }
            .pg-audio-slider::-webkit-slider-thumb:hover {
              transform: scale(1.1);
              box-shadow: 0 1px 5px rgba(0, 0, 0, 0.6), 0 0 8px rgba(226, 178, 86, 0.42);
            }
            .pg-audio-slider::-moz-range-thumb {
              width: 16px;
              height: 16px;
              border-radius: 9999px;
              background: radial-gradient(circle at 35% 32%, #f4d98e 0%, #d49a3a 62%, #9a691f 100%);
              border: 1.5px solid #f7e4b2;
              box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55), 0 0 6px rgba(212, 154, 58, 0.28);
              cursor: pointer;
              transition: transform 0.15s ease, box-shadow 0.15s ease;
            }
            .pg-audio-slider::-moz-range-thumb:hover {
              transform: scale(1.1);
              box-shadow: 0 1px 5px rgba(0, 0, 0, 0.6), 0 0 8px rgba(226, 178, 86, 0.42);
            }
          `}</style>
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto touch-pan-y p-6 rounded-2xl bg-[#040b1a]/95 border border-amber-400/45 shadow-[0_0_55px_rgba(2,6,23,0.95),0_0_22px_rgba(212,154,58,0.16)] flex flex-col items-center space-y-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-amber-500/25 pb-2.5">
              <div>
                <span className="text-[9.5px] font-mono font-bold tracking-[0.2em] text-amber-400/90 uppercase block">
                  CONFIGURACIÓN SONORA
                </span>
                <h3 className="font-serif font-black text-lg text-white uppercase tracking-wider">
                  AJUSTES DE AUDIO
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubModal(null)}
                className="text-slate-300 hover:text-amber-200 font-mono text-xs px-2.5 py-1 rounded-xl bg-slate-900/75 border border-slate-700/90 hover:border-amber-400/70 hover:bg-amber-950/35 hover:shadow-[0_0_10px_rgba(212,154,58,0.2)] transition cursor-pointer"
              >
                CERRAR
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              <button
                type="button"
                onClick={() => {
                  const newMuted = gameAudio.toggleMute();
                  setIsSfxMuted(newMuted);
                }}
                className="py-3 px-3 rounded-xl bg-slate-900/85 hover:bg-amber-950/30 text-slate-200 hover:text-amber-100 font-serif font-bold text-xs tracking-wider border border-amber-500/25 hover:border-amber-400/70 hover:shadow-[0_0_12px_rgba(212,154,58,0.2)] transition cursor-pointer text-center"
              >
                SFX: <span className={isSfxMuted ? 'text-rose-400' : 'text-emerald-400'}>{isSfxMuted ? 'Silenciado' : 'Activado'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMusicMuted((prev) => !prev)}
                className="py-3 px-3 rounded-xl bg-slate-900/85 hover:bg-amber-950/30 text-slate-200 hover:text-amber-100 font-serif font-bold text-xs tracking-wider border border-amber-500/25 hover:border-amber-400/70 hover:shadow-[0_0_12px_rgba(212,154,58,0.2)] transition cursor-pointer text-center"
              >
                Música: <span className={isMusicMuted ? 'text-rose-400' : 'text-emerald-400'}>{isMusicMuted ? 'Silenciada' : 'Activada'}</span>
              </button>
            </div>

            <div className="w-full bg-slate-950/90 border border-amber-500/25 rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true">🎵</span>
                  <span>Volumen de Música:</span>
                </span>
                <span className="font-mono text-amber-300">{Math.round(musicVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setMusicVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={musicVolume}
                  onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                  className="flex-1 cursor-pointer pg-audio-slider"
                  style={{
                    background: `linear-gradient(to right, #b67d27 0%, #e0b052 ${Math.round(musicVolume * 100)}%, #1e293b ${Math.round(musicVolume * 100)}%, #1e293b 100%)`,
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setMusicVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="w-full bg-slate-950/90 border border-amber-500/25 rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                <span className="inline-flex items-center gap-1.5">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="w-4 h-4 shrink-0 text-amber-300"
                    fill="none"
                  >
                    <path
                      d="M12 2.4c.5 3.1-1.2 4.8-2.4 6.5-.8 1.2-1.1 2.2-1 3.4-.9-.5-1.6-1.4-1.8-2.6C4.9 11.4 4 13.4 4 15.4 4 19.6 7.6 22 12 22s8-2.4 8-6.6c0-4.2-2.7-7.7-4.8-9.7-1.1-1.1-2.2-2.1-3.2-3.3Z"
                      fill="#d99432"
                    />
                    <path
                      d="M12 10.6c.4 1.8-.6 2.9-1.2 3.8-.5.7-.7 1.5-.6 2.4 0 1.8 1.1 3 2.5 3 1.7 0 2.9-1.3 2.9-3.1 0-2.3-1.7-4.2-3.6-6.1Z"
                      fill="#f6da92"
                    />
                  </svg>
                  <span>Volumen de Ambiente:</span>
                </span>
                <span className="font-mono text-amber-300">{Math.round(ambienceVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setAmbienceVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={ambienceVolume}
                  onChange={(e) => setAmbienceVolume(parseFloat(e.target.value))}
                  className="flex-1 cursor-pointer pg-audio-slider"
                  style={{
                    background: `linear-gradient(to right, #b67d27 0%, #e0b052 ${Math.round(ambienceVolume * 100)}%, #1e293b ${Math.round(ambienceVolume * 100)}%, #1e293b 100%)`,
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setAmbienceVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="w-full bg-slate-950/90 border border-amber-500/25 rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true">⚔</span>
                  <span>Volumen de Efectos:</span>
                </span>
                <span className="font-mono text-amber-300">{Math.round(sfxVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSfxVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={sfxVolume}
                  onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                  className="flex-1 cursor-pointer pg-audio-slider"
                  style={{
                    background: `linear-gradient(to right, #b67d27 0%, #e0b052 ${Math.round(sfxVolume * 100)}%, #1e293b ${Math.round(sfxVolume * 100)}%, #1e293b 100%)`,
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setSfxVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-200 font-bold flex items-center justify-center hover:bg-amber-950/40 hover:border-amber-400/75 hover:text-amber-100 hover:shadow-[0_0_10px_rgba(212,154,58,0.22)] active:scale-95 transition text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL DE PANTALLA Y TEXTO */}
      {activeSubModal === 'pantalla' && (
        <div
          className={`fixed inset-0 z-[160] overflow-y-auto touch-pan-y ${isAndroid ? 'bg-[#020617]/90' : `bg-[#020617]/82 ${blurSm}`} flex items-center justify-center p-4 animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          onClick={(e) => {
            e.stopPropagation();
            gameAudio.playCrispClick();
            setActiveSubModal(null);
          }}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-hidden rounded-2xl bg-[#040b1a]/95 border border-amber-400/45 shadow-[0_0_55px_rgba(2,6,23,0.95),0_0_22px_rgba(212,154,58,0.16)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera fija con título y botón CERRAR */}
            <div className="flex items-center justify-between gap-3 w-full px-5 sm:px-6 pt-5 pb-3 border-b border-amber-500/25 bg-[#040b1a]/98 shrink-0">
              <div className="min-w-0">
                <span className="text-[9.5px] font-mono font-bold tracking-[0.2em] text-amber-400/90 uppercase block">
                  INTERFAZ Y LECTURA
                </span>
                <h3 className="font-serif font-black text-base sm:text-lg text-white uppercase tracking-wider leading-tight">
                  PANTALLA Y CONTROLES
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubModal(null)}
                className="text-slate-300 hover:text-amber-200 font-mono text-xs px-2.5 py-1 rounded-xl bg-slate-900/75 border border-slate-700/90 hover:border-amber-400/70 hover:bg-amber-950/35 hover:shadow-[0_0_10px_rgba(212,154,58,0.2)] transition cursor-pointer shrink-0"
              >
                CERRAR
              </button>
            </div>

            {/* Contenido desplazable */}
            <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y w-full px-5 sm:px-6 pt-4 pb-5 space-y-3.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span>Tamaño de Texto:</span>
                  <span className="text-amber-300 font-mono font-black">{descFontSize}px</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[11, 12, 14].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setDescFontSize(size);
                        gameAudio.playCrispClick();
                      }}
                      className={`py-2 px-2 rounded-xl font-serif font-bold text-xs tracking-wider border transition cursor-pointer ${
                        descFontSize === size
                          ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 font-black border-[#f2d68d] shadow-[0_0_10px_rgba(212,154,58,0.28)]'
                          : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                      }`}
                    >
                      {size}px
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span>Personajes (Tablero y Ciudad):</span>
                  <span className="text-amber-300 font-mono font-black">
                    {characterRenderMode === 'SPRITES' ? 'Sprites (Repo)' : 'Modelos 3D'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'SPRITES' as const, label: 'Sprites (Repo)' },
                      { id: '3D' as const, label: 'Modelos 3D' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setCharacterRenderMode(opt.id);
                      }}
                      className={`py-2 px-2 rounded-xl font-serif font-bold text-xs tracking-wider border transition cursor-pointer ${
                        characterRenderMode === opt.id
                          ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 font-black border-[#f2d68d] shadow-[0_0_10px_rgba(212,154,58,0.28)]'
                          : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {characterRenderMode === 'SPRITES' && (
                  <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono text-slate-300 truncate">
                      {repoSpriteStatus.loading
                        ? 'Sincronizando sprites del repositorio...'
                        : repoSpriteStatus.detectedSpriteCount > 0
                        ? `Sprites activos: ${repoSpriteStatus.detectedSpriteCount} archivos en repo`
                        : 'Sprites sincronizados desde repositorio main'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        refreshRepoSprites();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900/85 hover:bg-amber-950/35 text-amber-200 border border-amber-500/35 hover:border-amber-400/75 font-mono text-[9.5px] font-bold cursor-pointer shrink-0 active:scale-95 transition"
                    >
                      ↻ Actualizar
                    </button>
                  </div>
                )}
              </div>

              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span>Piso y Baldosas (Ciudad y Arenas):</span>
                  <span className="text-amber-300 font-mono font-black">
                    {floorRenderMode === 'SPRITES' ? 'Sprites HD-2D' : 'Modelo 3D'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'SPRITES' as const, label: 'Sprites HD-2D' },
                      { id: '3D' as const, label: 'Modelo 3D' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setFloorRenderMode(opt.id);
                      }}
                      className={`py-2 px-2 rounded-xl font-serif font-bold text-xs tracking-wider border transition cursor-pointer ${
                        floorRenderMode === opt.id
                          ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 font-black border-[#f2d68d] shadow-[0_0_10px_rgba(212,154,58,0.28)]'
                          : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {renderBoardTileStyleCard()}

              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span className="inline-flex items-center gap-1.5">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="w-4 h-4 shrink-0 text-amber-300"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="3" />
                      <path d="M12 2.75v2.2M12 19.05v2.2M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2.75 12h2.2M19.05 12h2.2M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55" />
                    </svg>
                    <span>Rendimiento de la Ciudad:</span>
                  </span>
                  <span className="text-amber-300 font-mono font-black">
                    {performanceProfile.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PERFORMANCE_PROFILE_IDS.map((profileId) => {
                    const profile = PERFORMANCE_PROFILES[profileId];
                    const isActive = performanceProfile.id === profileId;
                    return (
                      <button
                        key={profileId}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setPerformanceProfileId(profileId);
                        }}
                        className={`py-2 px-2 rounded-xl font-serif font-bold text-xs tracking-wider border transition cursor-pointer ${
                          isActive
                            ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 font-black border-[#f2d68d] shadow-[0_0_10px_rgba(212,154,58,0.28)]'
                            : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                        }`}
                      >
                        {profile.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10.5px] leading-snug text-slate-300 font-mono">
                  {performanceProfile.summary}
                </p>
              </div>

              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span className="inline-flex items-center gap-1.5">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="w-4 h-4 shrink-0 text-amber-300"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 3.5v17M3.5 12h17" />
                      <path d="M9.5 6 12 3.5 14.5 6M9.5 18 12 20.5 14.5 18M6 9.5 3.5 12 6 14.5M18 9.5 20.5 12 18 14.5" />
                    </svg>
                    <span>Comandos de Combate (Móvil / HUD):</span>
                  </span>
                  <span className="text-amber-300 font-mono font-black">
                    {combatHudPrefs.wheelStyle === 'LIST' ? 'Lista' : 'Radial'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'RADIAL' as CommandWheelStyle, label: 'Rueda Radial' },
                      { id: 'LIST' as CommandWheelStyle, label: 'Lista Limpia' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        updateCombatHudPrefs({ wheelStyle: opt.id });
                      }}
                      className={`py-2 px-2 rounded-xl font-serif font-bold text-xs tracking-wider border transition cursor-pointer ${
                        combatHudPrefs.wheelStyle === opt.id
                          ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 font-black border-[#f2d68d] shadow-[0_0_10px_rgba(212,154,58,0.28)]'
                          : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono">
                  {(
                    [
                      { lvl: 0 as const, label: 'Compacto' },
                      { lvl: 1 as const, label: 'Normal' },
                      { lvl: 2 as const, label: 'Amplio' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.lvl}
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        updateCombatHudPrefs({ buttonGapLevel: opt.lvl });
                      }}
                      className={`py-1.5 px-2 rounded-lg border transition cursor-pointer ${
                        combatHudPrefs.buttonGapLevel === opt.lvl
                          ? 'bg-gradient-to-r from-[#c48a2b] to-[#dfb155] text-slate-950 border-[#f2d68d] font-black shadow-[0_0_8px_rgba(212,154,58,0.24)]'
                          : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:text-amber-200 hover:border-amber-500/45'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {currentScreen === 'COMBAT' && (
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playConfirmSelect();
                        setActiveSubModal(null);
                        onClose();
                        requestOpenCombatHudEditor();
                      }}
                      className="flex-1 py-2 px-3 rounded-xl bg-slate-900/85 hover:bg-amber-950/35 text-amber-200 border border-amber-500/45 hover:border-amber-400/80 font-serif font-black text-xs cursor-pointer transition"
                    >
                      ✥ Mover en Pantalla
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!hasCustomHud}
                    onClick={() => {
                      gameAudio.playCrispClick();
                      resetCombatHudPrefs();
                    }}
                    className={`py-2 px-3 rounded-xl border font-mono text-[10.5px] font-bold transition ${
                      currentScreen === 'COMBAT' ? '' : 'w-full'
                    } ${
                      hasCustomHud
                        ? 'bg-rose-950/90 hover:bg-rose-900 text-rose-200 border-rose-400/60 cursor-pointer'
                        : 'bg-slate-900/75 text-slate-400/85 border-slate-700/80 cursor-not-allowed'
                    }`}
                  >
                    ↺ Restablecer HUD
                  </button>
                </div>
              </div>

              <div className="w-full p-4 rounded-xl bg-slate-950/88 border border-amber-500/25 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs font-serif font-bold text-amber-100/95">
                  <span className="inline-flex items-center gap-1.5">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="w-4 h-4 shrink-0 text-amber-300"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="2.5" y="6" width="19" height="12" rx="2.2" />
                      <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />
                    </svg>
                    <span>Atajos de Teclado:</span>
                  </span>
                  <span className="text-amber-300 font-mono font-black">
                    {hasCustomKeys ? 'Personalizados' : 'Por defecto'}
                  </span>
                </div>
                <p className="text-[10.5px] leading-snug text-slate-300 font-mono">
                  Personaliza las teclas de combate (dados, turno, grimorio, rotar) y de la barra superior en la ciudad.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      setKeybindTab(currentScreen === 'COMBAT' ? 'combat' : 'city');
                      setListeningActionId(null);
                      setRebindFeedback(null);
                      setActiveSubModal('teclas');
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-slate-900/85 hover:bg-amber-950/35 text-amber-200 border border-amber-500/45 hover:border-amber-400/80 hover:shadow-[0_0_12px_rgba(212,154,58,0.2)] font-serif font-black text-xs cursor-pointer transition active:scale-95"
                  >
                    Configurar Teclas
                  </button>
                  <button
                    type="button"
                    disabled={!hasCustomKeys}
                    onClick={() => {
                      gameAudio.playCrispClick();
                      resetKeybindings();
                    }}
                    className={`py-2 px-3 rounded-xl border font-mono text-[10.5px] font-bold transition ${
                      hasCustomKeys
                        ? 'bg-rose-950/90 hover:bg-rose-900 text-rose-200 border-rose-400/60 cursor-pointer'
                        : 'bg-slate-900/75 text-slate-400/85 border-slate-700/80 cursor-not-allowed'
                    }`}
                  >
                    ↺ Restablecer
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  toggleAppFullscreen();
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#071327]/95 hover:bg-amber-950/30 text-amber-100 hover:text-amber-50 font-serif font-black text-xs tracking-wider uppercase border border-amber-400/55 hover:border-amber-300/90 shadow-[0_0_18px_rgba(2,6,23,0.75)] hover:shadow-[0_0_16px_rgba(212,154,58,0.24)] transition cursor-pointer text-center flex items-center justify-center gap-2 active:scale-95 select-none"
              >
                {isFullscreen ? '🗗 Salir de Pantalla Completa' : '⛶ Pantalla Completa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL DE CONFIGURACIÓN DE ATAJOS DE TECLADO */}
      {activeSubModal === 'teclas' && (
        <div
          className={`fixed inset-0 z-[165] overflow-y-auto touch-pan-y ${
            isAndroid ? 'bg-[#020617]/92' : `bg-[#020617]/84 ${blurSm}`
          } flex items-center justify-center p-3 sm:p-4 animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          onClick={(e) => {
            e.stopPropagation();
            if (listeningActionId) {
              setListeningActionId(null);
              return;
            }
            gameAudio.playCrispClick();
            setActiveSubModal('pantalla');
          }}
        >
          <div
            className="w-full max-w-lg max-h-[calc(100dvh-24px)] overflow-hidden p-4 sm:p-5 rounded-2xl bg-[#040b1a]/96 border border-cyan-400/55 shadow-[0_0_55px_rgba(2,6,23,0.95),0_0_28px_rgba(6,182,212,0.24)] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-cyan-500/25 pb-2.5 shrink-0">
              <div>
                <span className="text-[9.5px] font-mono font-bold tracking-[0.2em] text-cyan-400 uppercase block">
                  CONTROLES DE TECLADO
                </span>
                <h3 className="font-serif font-black text-base sm:text-lg text-white uppercase tracking-wider">
                  ATAJOS DE TECLADO
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setListeningActionId(null);
                  setActiveSubModal('pantalla');
                }}
                className="text-slate-200 hover:text-white font-mono text-xs px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400/60 cursor-pointer active:scale-95 transition"
              >
                ← VOLVER
              </button>
            </div>

            {/* Selector de ámbito: Combate vs Ciudad */}
            <div className="grid grid-cols-2 gap-2 shrink-0">
              {(
                [
                  { id: 'combat' as const, label: 'COMBATE' },
                  { id: 'city' as const, label: 'CIUDAD' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setListeningActionId(null);
                    setRebindFeedback(null);
                    setKeybindTab(tab.id);
                  }}
                  className={`py-2 px-3 rounded-xl font-serif font-black text-xs tracking-wider border transition cursor-pointer ${
                    keybindTab === tab.id
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-cyan-300 shadow-[0_0_14px_rgba(37,99,235,0.5)]'
                      : 'bg-slate-900/85 text-slate-400 border-slate-800 hover:text-cyan-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Aviso de captura activa o resultado de cambio */}
            {listeningActionId ? (
              <div className="px-3 py-2 rounded-xl bg-amber-950/85 border border-amber-300/80 text-amber-100 text-[11px] font-mono font-bold text-center animate-pulse shrink-0">
                Pulsa la nueva tecla para &quot;
                {KEYBINDING_DEFINITIONS.find((d) => d.id === listeningActionId)?.label || ''}
                &quot; • Esc para cancelar
              </div>
            ) : rebindFeedback ? (
              <div
                className={`px-3 py-2 rounded-xl border text-[11px] font-mono font-bold text-center shrink-0 ${
                  rebindFeedback.tone === 'warn'
                    ? 'bg-rose-950/85 border-rose-400/75 text-rose-200'
                    : 'bg-cyan-950/85 border-cyan-400/65 text-cyan-100'
                }`}
              >
                {rebindFeedback.text}
              </div>
            ) : (
              <p className="text-[10.5px] font-mono text-slate-300 text-center shrink-0">
                Haz clic en una tecla y pulsa la nueva que deseas asignar. Si ya está en uso, se intercambiarán automáticamente.
              </p>
            )}

            {/* Lista desplazable de atajos del ámbito activo */}
            <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y pr-1 space-y-1.5">
              {KEYBINDING_DEFINITIONS.filter((def) => def.scope === keybindTab).map((def) => {
                const isListening = listeningActionId === def.id;
                const currentKey = keybindings[def.id];
                const isModified = currentKey !== def.defaultKey;

                return (
                  <div
                    key={def.id}
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                      isListening
                        ? 'bg-amber-950/45 border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.3)]'
                        : 'bg-slate-950/85 border-slate-800/90 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-serif font-bold text-white truncate">
                          {def.label}
                        </span>
                        {isModified && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
                        )}
                      </div>
                      <span className="text-[10px] font-sans text-slate-400 block truncate">
                        {def.description}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setRebindFeedback(null);
                        setListeningActionId((prev) => (prev === def.id ? null : def.id));
                      }}
                      className={`min-w-[64px] h-8 px-2.5 rounded-lg border border-b-2 font-mono font-black text-xs tracking-wide transition cursor-pointer shrink-0 active:scale-95 ${
                        isListening
                          ? 'bg-amber-400 text-slate-950 border-amber-200 border-b-amber-600 animate-pulse'
                          : isModified
                          ? 'bg-cyan-950/90 hover:bg-cyan-900 text-amber-200 border-amber-400/80 border-b-amber-600'
                          : 'bg-slate-900 hover:bg-slate-800 text-cyan-200 border-cyan-400/60 border-b-cyan-700'
                      }`}
                      aria-label={`Cambiar tecla para ${def.label} (actual: ${formatKeyLabel(currentKey)})`}
                    >
                      {isListening ? '...' : formatKeyLabel(currentKey)}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Pie del sub-modal con botones de restablecer */}
            <div className="flex items-center gap-2 pt-2 border-t border-cyan-500/20 shrink-0">
              <button
                type="button"
                disabled={!hasCustomKeysInTab}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setListeningActionId(null);
                  resetKeybindings(keybindTab);
                  setRebindFeedback({
                    text:
                      keybindTab === 'combat'
                        ? 'Atajos de combate restablecidos.'
                        : 'Atajos de ciudad restablecidos.',
                    tone: 'info',
                  });
                }}
                className={`flex-1 py-2 px-3 rounded-xl border font-mono text-[10.5px] font-bold transition ${
                  hasCustomKeysInTab
                    ? 'bg-slate-900 hover:bg-slate-800 text-cyan-200 border-cyan-400/50 cursor-pointer'
                    : 'bg-slate-900/60 text-slate-600 border-slate-800 cursor-not-allowed'
                }`}
              >
                ↺ Restablecer {keybindTab === 'combat' ? 'Combate' : 'Ciudad'}
              </button>
              <button
                type="button"
                disabled={!hasCustomKeys}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setListeningActionId(null);
                  resetKeybindings();
                  setRebindFeedback({
                    text: 'Todos los atajos restablecidos por defecto.',
                    tone: 'info',
                  });
                }}
                className={`py-2 px-3 rounded-xl border font-mono text-[10.5px] font-bold transition ${
                  hasCustomKeys
                    ? 'bg-rose-950/90 hover:bg-rose-900 text-rose-200 border-rose-400/60 cursor-pointer'
                    : 'bg-slate-900/60 text-slate-600 border-slate-800 cursor-not-allowed'
                }`}
              >
                ↺ Todo
              </button>
            </div>
          </div>
        </div>
      )}
    </MenuScreenShell>
  );
};

export default GameMenuModal;
