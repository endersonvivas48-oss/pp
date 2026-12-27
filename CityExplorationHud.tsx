import React, { useEffect, useRef, useState } from 'react';
import { Settings, Footprints } from 'lucide-react';
import { gameAudio, isAndroidDevice } from './utils';
import { TimeOfDayEffectsPopover, getTimeOfDayVariant } from './TimeOfDayEffectsPopover';
import { ESCAPE_PRIORITY, GOLD_PILL_STYLE, useEscapeLayer } from './MenuShell';
import { useLastInputDevice } from './input';
import { formatKeyLabel, useKeybindings } from './keybindingsStore';
import type { CityCameraMode } from './CityOverworld';

function formatCurrentClockTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const TimeOfDayIconSvg: React.FC<{ timeOfDay: 0 | 1 | 2; className?: string }> = ({
  timeOfDay,
  className = 'w-3.5 h-3.5',
}) => {
  if (timeOfDay === 1) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 10V6" />
        <path d="m4.93 10.93 1.41 1.41" />
        <path d="m17.66 12.34 1.41-1.41" />
        <path d="M2 18h20" />
        <path d="M7 18a5 5 0 0 1 10 0" />
      </svg>
    );
  }
  if (timeOfDay === 2) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.354 15.354A9 9 0 0 1 8.646 3.646 9.003 9.003 0 0 0 12 21a9.003 9.003 0 0 0 8.354-5.646z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
};

const TopBarKeyHint: React.FC<{ label: string; hiddenOnTouch?: boolean; className?: string }> = ({
  label,
  hiddenOnTouch = false,
  className = '',
}) => {
  if (hiddenOnTouch) return null;
  return (
    <span
      className={`hidden md:inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded border border-[#d9a848]/35 bg-[#050b18]/90 text-[8.5px] font-mono font-bold leading-none text-[#e8dcc4] shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {label}
    </span>
  );
};

export interface CityExplorationHudProps {
  isTopHudVisible: boolean;
  onToggleTopHud: () => void;
  isWeatherInfoOpen?: boolean;
  setIsWeatherInfoOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  cityTimeOfDay: 0 | 1 | 2;
  cityCameraAngle: number;
  setCityCameraAngle: React.Dispatch<React.SetStateAction<number>>;
  onResetCameraAngle?: () => void;
  cityZoomLevel: number;
  setCityZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  cityCameraMode?: CityCameraMode;
  onCycleCameraMode?: () => void;
  isPedestrianMode?: boolean;
  onTogglePedestrianMode?: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenGameMenu: () => void;
}

export const CityExplorationHud: React.FC<CityExplorationHudProps> = ({
  isTopHudVisible,
  onToggleTopHud,
  isWeatherInfoOpen: controlledWeatherInfoOpen,
  setIsWeatherInfoOpen: controlledSetWeatherInfoOpen,
  cityTimeOfDay,
  cityCameraAngle,
  setCityCameraAngle,
  onResetCameraAngle,
  cityZoomLevel,
  setCityZoomLevel,
  cityCameraMode = 'THIRD_PERSON',
  onCycleCameraMode,
  isPedestrianMode = false,
  onTogglePedestrianMode,
  isFullscreen,
  onToggleFullscreen,
  onOpenGameMenu,
}) => {
  const isAndroid = isAndroidDevice();
  const isTouchInput = useLastInputDevice() === 'touch';
  const keybindings = useKeybindings();
  const keyLabels = {
    weather: formatKeyLabel(keybindings.city_weather),
    rotateLeft: formatKeyLabel(keybindings.city_rotate_left),
    rotateRight: formatKeyLabel(keybindings.city_rotate_right),
    resetRotation: formatKeyLabel(keybindings.city_reset_rotation),
    zoom: formatKeyLabel(keybindings.city_zoom),
    cameraMode: formatKeyLabel(keybindings.city_camera_mode),
    fullscreen: formatKeyLabel(keybindings.city_fullscreen),
    toggleTopBar: formatKeyLabel(keybindings.city_toggle_top_bar),
  };
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const [clockText, setClockText] = useState<string>(() => formatCurrentClockTime());
  const [internalWeatherInfoOpen, setInternalWeatherInfoOpen] = useState(false);
  const isWeatherInfoOpen = controlledWeatherInfoOpen ?? internalWeatherInfoOpen;
  const setIsWeatherInfoOpen = controlledSetWeatherInfoOpen ?? setInternalWeatherInfoOpen;
  const weatherInfoContainerRef = useRef<HTMLDivElement>(null);
  const currentWeatherVariant = getTimeOfDayVariant(cityTimeOfDay);

  useEffect(() => {
    setClockText(formatCurrentClockTime());
    const intervalId = window.setInterval(() => {
      setClockText(formatCurrentClockTime());
    }, 15000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!isTopHudVisible) {
      setIsWeatherInfoOpen(false);
    }
  }, [isTopHudVisible]);

  useEscapeLayer({
    enabled: isWeatherInfoOpen,
    priority: ESCAPE_PRIORITY.HUD_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setIsWeatherInfoOpen(false);
    },
  });

  useEffect(() => {
    if (!isWeatherInfoOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const container = weatherInfoContainerRef.current;
      if (container && e.target instanceof Node && container.contains(e.target)) {
        return;
      }
      setIsWeatherInfoOpen(false);
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [isWeatherInfoOpen]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          gameAudio.playCrispClick();
          onToggleTopHud();
        }}
        className={`fixed top-2.5 right-2.5 z-40 p-2 sm:p-2.5 rounded-xl border transition transform active:scale-90 flex items-center justify-center cursor-pointer select-none hover:border-[#f0c05a]/85 ${blurMd} ${
          isTopHudVisible ? 'text-[#f0c05a]' : 'text-[#f5d27b] ring-2 ring-[#d9a848]/45 animate-pulse'
        }`}
        style={{
          backgroundColor: 'rgba(10, 16, 30, 0.86)',
          borderColor: isTopHudVisible ? 'rgba(217, 168, 72, 0.45)' : 'rgba(240, 192, 90, 0.82)',
          boxShadow: isTopHudVisible
            ? '0 6px 18px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(251, 191, 36, 0.08)'
            : '0 8px 22px rgba(2, 6, 23, 0.82), 0 0 16px rgba(218, 162, 64, 0.35)',
        }}
        aria-label={`Alternar barra superior (${keyLabels.toggleTopBar})`}
        title={
          isTouchInput
            ? 'Mostrar / ocultar barra superior'
            : `Mostrar / ocultar barra superior (${keyLabels.toggleTopBar})`
        }
      >
        <Settings
          className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-300 ${
            isTopHudVisible ? '' : 'rotate-90 text-[#f5d27b]'
          }`}
        />
      </button>

      {isTopHudVisible && (
        <header
          className={`w-full max-w-full overflow-x-hidden min-h-12 sm:min-h-14 py-1.5 border-b ${
            isAndroid ? '' : 'backdrop-blur-md'
          } px-2.5 sm:px-4 pr-14 sm:pr-14 flex flex-wrap items-center justify-between gap-1.5 z-30 shrink-0 shadow-lg animate-fadeIn transition-all`}
          style={{
            backgroundColor: 'rgba(8, 13, 25, 0.82)',
            borderColor: 'rgba(217, 168, 72, 0.32)',
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 min-w-0">
            <div ref={weatherInfoContainerRef} className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  setIsWeatherInfoOpen((prev) => !prev);
                }}
                aria-expanded={isWeatherInfoOpen}
                aria-haspopup="dialog"
                aria-label={`Ver efectos del ciclo solar (${currentWeatherVariant.cityLabel})`}
                title={
                  isTouchInput
                    ? 'Ver efectos del ciclo solar en combate'
                    : `Ver efectos del ciclo solar en combate (${keyLabels.weather})`
                }
                className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-xs font-serif font-bold tracking-wide text-[#f3ecdc] border flex items-center gap-1.5 cursor-pointer active:scale-95 transition hover:border-[#f0c05a]/80 hover:text-[#fff6e0] ${blurMd}`}
                style={{
                  ...GOLD_PILL_STYLE,
                  borderColor: isWeatherInfoOpen
                    ? 'rgba(240, 192, 90, 0.9)'
                    : 'rgba(217, 168, 72, 0.45)',
                  backgroundColor: isWeatherInfoOpen
                    ? 'rgba(28, 22, 12, 0.9)'
                    : 'rgba(10, 16, 30, 0.86)',
                }}
              >
                <TimeOfDayIconSvg timeOfDay={cityTimeOfDay} className="w-3.5 h-3.5 text-[#f0c05a]" />
                <span className="text-[#f0c05a] font-black">{currentWeatherVariant.cityLabel}</span>
                <span className="text-[9.5px] font-mono text-[#e8dcc4] ml-0.5">
                  {clockText}
                </span>
                <TopBarKeyHint label={keyLabels.weather} hiddenOnTouch={isTouchInput} />
              </button>

              {isWeatherInfoOpen && (
                <TimeOfDayEffectsPopover
                  currentTimeOfDay={cityTimeOfDay}
                  align="left"
                  blurClass={blurMd}
                  onClose={() => setIsWeatherInfoOpen(false)}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <div
                className={`h-8 sm:h-9 flex items-center gap-1 px-1.5 sm:px-2 rounded-xl border ${blurMd}`}
                style={GOLD_PILL_STYLE}
              >
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setCityCameraAngle((prev) => prev - Math.PI / 4);
                  }}
                  className={`${
                    isTouchInput ? 'h-7 min-w-[34px] px-2.5 text-sm' : 'h-6 px-1.5 text-xs'
                  } rounded-lg flex items-center justify-center gap-1 bg-[#050b18]/85 hover:bg-[#142038] text-[#f0c05a] border border-[#d9a848]/35 hover:border-[#f0c05a]/75 font-bold transition transform active:scale-90 cursor-pointer touch-manipulation`}
                  aria-label="Girar cámara a la izquierda"
                  title={
                    isTouchInput
                      ? 'Girar cámara a la izquierda'
                      : `Girar cámara a la izquierda (${keyLabels.rotateLeft})`
                  }
                >
                  <span className="leading-none">↺</span>
                  <TopBarKeyHint label={keyLabels.rotateLeft} hiddenOnTouch={isTouchInput} />
                </button>

                <span className="text-[9.5px] font-mono font-bold text-[#e8d6ae] px-0.5 select-none">
                  {Math.round(
                    (((cityCameraAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) *
                      (180 / Math.PI)
                  )}
                  °
                </span>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setCityCameraAngle((prev) => prev + Math.PI / 4);
                  }}
                  className={`${
                    isTouchInput ? 'h-7 min-w-[34px] px-2.5 text-sm' : 'h-6 px-1.5 text-xs'
                  } rounded-lg flex items-center justify-center gap-1 bg-[#050b18]/85 hover:bg-[#142038] text-[#f0c05a] border border-[#d9a848]/35 hover:border-[#f0c05a]/75 font-bold transition transform active:scale-90 cursor-pointer touch-manipulation`}
                  aria-label="Girar cámara a la derecha"
                  title={
                    isTouchInput
                      ? 'Girar cámara a la derecha'
                      : `Girar cámara a la derecha (${keyLabels.rotateRight})`
                  }
                >
                  <TopBarKeyHint label={keyLabels.rotateRight} hiddenOnTouch={isTouchInput} />
                  <span className="leading-none">↻</span>
                </button>

                {Math.abs(cityCameraAngle % (Math.PI * 2)) > 0.05 && (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      if (onResetCameraAngle) onResetCameraAngle();
                      else setCityCameraAngle(0);
                    }}
                    className="px-1.5 py-0.5 rounded-lg bg-[#241b0c]/90 hover:bg-[#352811] text-[#f5d27b] border border-[#d9a848]/60 font-mono text-[8.5px] font-bold transition transform active:scale-90 cursor-pointer"
                    aria-label={`Restablecer ángulo de cámara a 0 grados (${keyLabels.resetRotation})`}
                    title={
                      isTouchInput
                        ? 'Restablecer cámara a 0°'
                        : `Restablecer cámara a 0° (${keyLabels.resetRotation})`
                    }
                  >
                    0°
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setCityZoomLevel((prev) =>
                    prev === 1.0 ? 1.6 : prev === 1.6 ? 2.4 : prev === 2.4 ? 3.4 : 1.0
                  );
                }}
                disabled={isPedestrianMode}
                className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[#f3ecdc] border text-xs font-serif font-bold tracking-wider transition transform flex items-center gap-1.5 ${blurMd} ${
                  isPedestrianMode
                    ? 'opacity-45 cursor-not-allowed'
                    : 'hover:border-[#f0c05a]/80 hover:text-[#fff6e0] active:scale-95 cursor-pointer'
                }`}
                style={GOLD_PILL_STYLE}
                aria-label="Alejar o cambiar zoom de la cámara"
                title={
                  isTouchInput
                    ? 'Cambiar zoom de cámara'
                    : `Cambiar zoom de cámara (${keyLabels.zoom}, + acercar / - alejar)`
                }
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5 text-[#f0c05a] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" />
                </svg>
                <span className="font-mono text-[10px] text-[#efe6d4]">
                  {cityZoomLevel === 1.0
                    ? 'VISTA 1x'
                    : cityZoomLevel === 1.6
                    ? 'ALEJADO 1.6x'
                    : cityZoomLevel === 2.4
                    ? 'PANORÁMICA 2.4x'
                    : 'MAPA COMPLETO 3.4x'}
                </span>
                <TopBarKeyHint label={keyLabels.zoom} hiddenOnTouch={isTouchInput} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                gameAudio.playCrispClick();
                if (onCycleCameraMode) {
                  onCycleCameraMode();
                } else {
                  onTogglePedestrianMode?.();
                }
              }}
              className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[10px] font-serif font-black tracking-wide active:scale-95 cursor-pointer select-none transition touch-manipulation ${blurMd} ${
                cityCameraMode === 'THIRD_PERSON'
                  ? 'text-[#090d16] bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] border-[#f6dfa2] shadow-[0_6px_18px_rgba(2,6,23,0.7),0_0_14px_rgba(218,162,64,0.3)] hover:brightness-105'
                  : cityCameraMode === 'PEDESTRIAN'
                  ? 'text-[#f5d27b] border-[#d9a848]/75 hover:border-[#f5d27b]'
                  : 'text-[#f3ecdc] hover:text-[#fff6e0] hover:border-[#f0c05a]/80'
              }`}
              style={
                cityCameraMode === 'THIRD_PERSON'
                  ? undefined
                  : cityCameraMode === 'PEDESTRIAN'
                  ? {
                      backgroundColor: 'rgba(34, 24, 10, 0.9)',
                      boxShadow: '0 6px 18px rgba(2, 6, 23, 0.65), 0 0 12px rgba(218, 162, 64, 0.2)',
                    }
                  : GOLD_PILL_STYLE
              }
              aria-label="Cambiar cámara de la ciudad (3ª Persona, Aérea o Peatonal)"
              title={
                isTouchInput
                  ? 'Cambiar vista de cámara: 3ª Persona / Aérea / Peatonal'
                  : `Cambiar vista de cámara (${keyLabels.cameraMode}): 3ª Persona / Aérea / Peatonal`
              }
            >
              <Footprints className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {cityCameraMode === 'THIRD_PERSON'
                  ? '3ª PERS.'
                  : cityCameraMode === 'AERIAL'
                  ? 'AÉREA'
                  : 'PEATONAL'}
              </span>
              <TopBarKeyHint
                label={keyLabels.cameraMode}
                hiddenOnTouch={isTouchInput}
                className={
                  cityCameraMode === 'THIRD_PERSON'
                    ? '!bg-[#090d16]/85 !border-[#090d16]/85 !text-[#f5d27b]'
                    : ''
                }
              />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                gameAudio.playCrispClick();
                onToggleFullscreen();
              }}
              className={`h-8 sm:h-9 px-2.5 rounded-xl border text-[#f0c05a] hover:text-[#fff6e0] hover:border-[#f0c05a]/80 flex items-center justify-center gap-1.5 font-bold active:scale-95 cursor-pointer select-none touch-manipulation transition ${blurMd}`}
              style={GOLD_PILL_STYLE}
              aria-label="Alternar Pantalla Completa"
              title={
                isTouchInput ? 'Pantalla completa' : `Pantalla completa (${keyLabels.fullscreen})`
              }
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {isFullscreen ? (
                  <>
                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                  </>
                ) : (
                  <>
                    <path d="M15 3h6v6" />
                    <path d="M9 21H3v-6" />
                    <path d="M21 3l-7 7" />
                    <path d="M3 21l7-7" />
                  </>
                )}
              </svg>
              <TopBarKeyHint label={keyLabels.fullscreen} hiddenOnTouch={isTouchInput} />
            </button>

            <button
              type="button"
              onClick={onOpenGameMenu}
              className={`h-8 sm:h-9 px-2.5 sm:px-3 text-xs font-serif font-bold tracking-wider rounded-xl text-[#f3ecdc] hover:text-[#fff6e0] border hover:border-[#f0c05a]/80 transition flex items-center gap-1.5 active:scale-95 cursor-pointer shrink-0 touch-manipulation ${blurMd}`}
              style={GOLD_PILL_STYLE}
              aria-label="Abrir menú del juego"
              title={isTouchInput ? 'Abrir menú del juego' : 'Abrir menú del juego (Esc)'}
            >
              <Settings className="w-3.5 h-3.5 text-[#f0c05a] shrink-0" />
              <span>MENÚ</span>
              <TopBarKeyHint label="ESC" hiddenOnTouch={isTouchInput} />
            </button>
          </div>
        </header>
      )}
    </>
  );
};
