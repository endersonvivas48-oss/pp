import React from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_SOLID_STYLE,
  GOLD_DESTRUCTIVE_BTN_CLASS,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
  useEscapeLayer,
} from './MenuShell';
import { BookIcon, CrossedSwordsIcon, LockIcon } from './UiIcons';

import { MAIN_CDN, MAIN_RAW } from './assetSources';

export interface ConfirmationModalsProps {
  // 1. Reset / New Campaign Confirm
  showResetConfirmModal: boolean;
  setShowResetConfirmModal: (open: boolean) => void;
  onConfirmReset: () => void;

  // 2. Save Game Confirm Modal
  showSaveConfirmModal: boolean;
  setShowSaveConfirmModal: (open: boolean) => void;
  saveModalScope?: 'CAMPAIGN' | 'STORY' | 'CHOOSE';
  isCampaignSaveLocked?: boolean;
  onExecuteSaveGame: (scope?: 'CAMPAIGN' | 'STORY') => void;

  // 4. Return to Title Confirm
  showReturnTitleConfirmModal: boolean;
  setShowReturnTitleConfirmModal: (open: boolean) => void;
  onConfirmReturnToTitle: () => void;

  // 5. Exit Game Confirm Modal
  showExitConfirmModal: boolean;
  setShowExitConfirmModal: (open: boolean) => void;
  onConfirmExitGame: () => void;
}

function ConfirmDialogShell({
  zIndexClass = 'z-[160]',
  eyebrow,
  title,
  accentColor,
  eyebrowColor,
  titleColor,
  isGoldTheme = false,
  deepBackdrop = false,
  maxWidthClass = 'max-w-xs sm:max-w-sm',
  onBackdropClick,
  background,
  children,
}: {
  zIndexClass?: string;
  eyebrow: string;
  title: string;
  accentColor: string;
  eyebrowColor?: string;
  titleColor?: string;
  isGoldTheme?: boolean;
  deepBackdrop?: boolean;
  maxWidthClass?: string;
  onBackdropClick: () => void;
  background?: React.ReactNode;
  children: React.ReactNode;
}) {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} overflow-y-auto touch-auto p-4 flex items-center justify-center animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
        background
          ? 'bg-[#020617]'
          : deepBackdrop
          ? isAndroid
            ? 'bg-[#02040a]/95'
            : `bg-[#02050c]/88 ${blurMd}`
          : isAndroid
          ? 'bg-[#020617]/92'
          : `bg-[#020617]/82 ${blurMd}`
      }`}
      onClick={onBackdropClick}
    >
      {background}

      <div
        className={`relative z-10 m-auto ${maxWidthClass} w-full max-h-[calc(100dvh-16px)] overflow-y-auto border rounded-2xl p-5 sm:p-6 shadow-2xl text-center flex flex-col items-center pointer-events-auto ${blurMd}`}
        style={
          isGoldTheme
            ? {
                ...GOLD_BOX_SOLID_STYLE,
                boxShadow: deepBackdrop
                  ? '0 28px 72px rgba(0, 0, 0, 0.94), 0 0 22px rgba(212, 154, 58, 0.14), inset 0 1px 0 rgba(251, 191, 36, 0.1)'
                  : GOLD_BOX_SOLID_STYLE.boxShadow,
              }
            : {
                ...GOLD_BOX_SOLID_STYLE,
                borderColor: accentColor ? `${accentColor}65` : GOLD_BOX_SOLID_STYLE.borderColor,
              }
        }
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-80"
          style={{
            background: isGoldTheme
              ? 'radial-gradient(circle at 50% 0%, rgba(218, 160, 62, 0.12) 0%, transparent 62%)'
              : `radial-gradient(circle at 50% 0%, ${accentColor}16 0%, transparent 62%)`,
          }}
        />

        <div className="relative z-10 w-full flex flex-col items-center border-b border-amber-500/20 pb-2.5 mb-3.5">
          <span
            className="text-[9.5px] font-mono font-bold tracking-[0.2em] uppercase"
            style={{ color: eyebrowColor || GOLD_EYEBROW_COLOR }}
          >
            {eyebrow}
          </span>
          <h3
            className="text-base sm:text-lg font-black font-serif tracking-wider uppercase mt-0.5 leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,1)]"
            style={{ color: titleColor || GOLD_TITLE_COLOR }}
          >
            {title}
          </h3>
        </div>

        <div className="relative z-10 w-full flex flex-col items-center">{children}</div>
      </div>
    </div>
  );
}

export const ConfirmationModals: React.FC<ConfirmationModalsProps> = ({
  showResetConfirmModal,
  setShowResetConfirmModal,
  onConfirmReset,
  showSaveConfirmModal,
  setShowSaveConfirmModal,
  saveModalScope = 'CAMPAIGN',
  isCampaignSaveLocked = false,
  onExecuteSaveGame,
  showReturnTitleConfirmModal,
  setShowReturnTitleConfirmModal,
  onConfirmReturnToTitle,
  showExitConfirmModal,
  setShowExitConfirmModal,
  onConfirmExitGame,
}) => {
  useEscapeLayer({
    enabled: showExitConfirmModal,
    priority: ESCAPE_PRIORITY.CONFIRM_AND_ALERT + 2,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setShowExitConfirmModal(false);
    },
  });

  useEscapeLayer({
    enabled: showSaveConfirmModal || showReturnTitleConfirmModal || showResetConfirmModal,
    priority: ESCAPE_PRIORITY.CONFIRM_AND_ALERT,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      if (showSaveConfirmModal) {
        setShowSaveConfirmModal(false);
      } else if (showReturnTitleConfirmModal) {
        setShowReturnTitleConfirmModal(false);
      } else if (showResetConfirmModal) {
        setShowResetConfirmModal(false);
      }
    },
  });

  const stoneBgCandidates = [
    `${MAIN_CDN}/fondo_guardar_piedra.webp`,
    `${MAIN_RAW}/fondo_guardar_piedra.webp`,
  ];

  return (
    <>
      {/* 1. MODAL DE CONFIRMACIÓN DE REINICIO DE CAMPAÑA */}
      {showResetConfirmModal && (
        <ConfirmDialogShell
          eyebrow="ADVERTENCIA DE REGISTRO"
          title="¿INICIAR NUEVA CAMPAÑA?"
          accentColor={GOLD_TITLE_COLOR}
          isGoldTheme
          onBackdropClick={() => setShowResetConfirmModal(false)}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            Tienes una partida guardada. No existe autoguardado automático: al iniciar una nueva campaña,{' '}
            <strong className="text-[#f0c05a]">tu partida anterior se conservará intacta</strong> hasta que pulses expresamente{' '}
            <strong className="text-[#b8cda8]">GUARDAR</strong> (desde el Campamento de Guerra o la barra superior de la Ciudad) y confirmes el guardado.
          </div>
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setShowResetConfirmModal(false)}
              className={`py-2.5 px-3 rounded-xl font-serif font-bold text-xs tracking-wider border transition uppercase ${GOLD_SECONDARY_BTN_CLASS}`}
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => {
                setShowResetConfirmModal(false);
                gameAudio.playConfirmSelect();
                onConfirmReset();
              }}
              className={`py-2.5 px-3 rounded-xl font-serif font-black text-xs tracking-wider transition transform border uppercase ${GOLD_PRIMARY_BTN_CLASS}`}
            >
              Continuar
            </button>
          </div>
        </ConfirmDialogShell>
      )}

      {/* 2. MODAL DE CONFIRMACIÓN DE GUARDADO */}
      {showSaveConfirmModal && (
        <ConfirmDialogShell
          eyebrow={
            saveModalScope === 'STORY'
              ? 'ARCHIVO INDIVIDUAL • HISTORIA'
              : saveModalScope === 'CHOOSE'
              ? 'GUARDADOS INDIVIDUALES'
              : 'ARCHIVO INDIVIDUAL • CAMPAÑA'
          }
          title={
            saveModalScope === 'STORY'
              ? '¿GUARDAR MODO HISTORIA?'
              : saveModalScope === 'CHOOSE'
              ? '¿QUÉ AVANCE GUARDAR?'
              : '¿GUARDAR MODO CAMPAÑA?'
          }
          accentColor={GOLD_TITLE_COLOR}
          isGoldTheme
          onBackdropClick={() => setShowSaveConfirmModal(false)}
          background={
            <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-black">
              <CachedImage
                cacheKey="bg_save_stone"
                candidateUrls={stoneBgCandidates}
                alt="Fondo Piedra Grabada"
                loading="eager"
                className="w-full h-full object-cover filter brightness-65 contrast-115 scale-100 transition-all duration-700"
              />
              <div className="absolute inset-0 bg-radial-vignette from-transparent via-black/40 to-black/85" />
            </div>
          }
        >
          {saveModalScope === 'CHOOSE' ? (
            <>
              <div
                className="w-full border rounded-2xl p-3.5 mb-3.5 text-xs text-[#e8dcc4] leading-relaxed font-sans"
                style={GOLD_PANEL_INNER_STYLE}
              >
                <strong className="text-[#b8cda8] font-semibold">Campaña</strong> y{' '}
                <strong className="text-[#f0c05a] font-semibold">Modo Historia</strong> tienen guardados
                independientes y no se sobrescriben entre sí; solo comparten tu{' '}
                <strong className="text-[#f6e8c8] font-semibold">perfil de jugador</strong> (oro, dados, orbes y
                hechizos).
              </div>
              <div className="flex flex-col gap-2.5 w-full">
                <div className="grid grid-cols-2 gap-2.5 w-full">
                  <button
                    type="button"
                    disabled={isCampaignSaveLocked}
                    onClick={() => onExecuteSaveGame('CAMPAIGN')}
                    className={`py-2.5 px-2.5 rounded-xl font-serif font-bold text-[11px] tracking-wider transition-all duration-200 border uppercase inline-flex items-center justify-center gap-1.5 ${
                      isCampaignSaveLocked
                        ? 'bg-[#0b1322]/80 text-slate-400 border-slate-600/60 cursor-not-allowed'
                        : 'bg-[#0f2218]/92 hover:bg-[#173324]/95 text-[#e8efe5] hover:text-[#fff6e0] border-[#6e8a64]/60 hover:border-[#e6be68] shadow-[inset_0_1px_0_rgba(184,205,168,0.14),0_4px_14px_rgba(2,6,23,0.65)] active:scale-95 cursor-pointer'
                    }`}
                  >
                    {isCampaignSaveLocked ? (
                      <LockIcon className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <CrossedSwordsIcon className="w-4 h-4 text-[#b8cda8]" />
                    )}
                    <span>Campaña</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExecuteSaveGame('STORY')}
                    className="py-2.5 px-2.5 rounded-xl bg-[#1b150b]/92 hover:bg-[#2b200f]/95 text-[#f4e6c7] hover:text-[#fff6e0] font-serif font-bold text-[11px] tracking-wider transition-all duration-200 transform active:scale-95 border border-[#d9a848]/58 hover:border-[#f3d184] shadow-[inset_0_1px_0_rgba(251,191,36,0.14),0_4px_14px_rgba(2,6,23,0.65)] cursor-pointer uppercase inline-flex items-center justify-center gap-1.5"
                  >
                    <BookIcon className="w-4 h-4 text-[#ecc05f]" />
                    <span>Historia</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                  className={`w-full py-2 px-3 rounded-xl font-serif font-bold text-xs tracking-wider border transition uppercase ${GOLD_SECONDARY_BTN_CLASS}`}
                >
                  Cancelar
                </button>
              </div>
            </>
          ) : (
            <>
              <div
                className="w-full rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans border"
                style={GOLD_PANEL_INNER_STYLE}
              >
                {saveModalScope === 'STORY' ? (
                  <>
                    Se grabará tu avance individual del{' '}
                    <strong className="text-[#f0c05a]">Modo Historia</strong> junto con tu{' '}
                    <strong className="text-[#e8d6ae]">perfil de jugador</strong>, sin alterar tu
                    guardado de Campaña.
                  </>
                ) : (
                  <>
                    Se grabará tu avance individual de{' '}
                    <strong className="text-[#b8cda8]">Campaña</strong> junto con tu{' '}
                    <strong className="text-[#e8d6ae]">perfil de jugador</strong>, sin alterar tu
                    guardado del Modo Historia.
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5 w-full">
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                  className={`py-2.5 px-3 rounded-xl font-serif font-bold text-xs tracking-wider border transition uppercase ${GOLD_SECONDARY_BTN_CLASS}`}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => onExecuteSaveGame(saveModalScope)}
                  className={`py-2.5 px-3 rounded-xl font-serif font-black text-xs tracking-wider transition transform border uppercase ${GOLD_PRIMARY_BTN_CLASS}`}
                >
                  {saveModalScope === 'STORY' ? 'Guardar Historia' : 'Guardar Campaña'}
                </button>
              </div>
            </>
          )}
        </ConfirmDialogShell>
      )}

      {/* 4. MODAL DE CONFIRMACIÓN DE REGRESAR A LA PORTADA */}
      {showReturnTitleConfirmModal && (
        <ConfirmDialogShell
          eyebrow="ABANDONAR SESIÓN ACTIVA"
          title="¿VOLVER A LA PORTADA?"
          accentColor="#e6b655"
          isGoldTheme
          deepBackdrop
          maxWidthClass="max-w-xs sm:max-w-sm"
          onBackdropClick={() => setShowReturnTitleConfirmModal(false)}
        >
          <div
            className="w-full bg-[#071329]/88 border rounded-2xl p-3.5 mb-4 text-xs text-[#e8dcc4] leading-relaxed font-sans"
            style={{ borderColor: 'rgba(217, 168, 72, 0.36)' }}
          >
            Cualquier cambio o avance que{' '}
            <strong className="text-[#f0c05a] font-semibold">no hayas guardado</strong> con el botón{' '}
            <strong className="text-[#f0c05a] font-semibold">GUARDAR</strong> se perderá al regresar al
            título principal.
          </div>
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setShowReturnTitleConfirmModal(false);
              }}
              className="py-2.5 px-3 rounded-xl bg-[#071329]/95 hover:bg-[#0e1f3d] focus-visible:bg-[#0e1f3d] text-[#f2e6ce] hover:text-[#fff6e0] font-serif font-bold text-xs tracking-wider border border-[#d9a848]/65 hover:border-[#f3d184] focus-visible:border-[#f3d184] shadow-[inset_0_1px_0_rgba(251,191,36,0.12),0_4px_14px_rgba(2,6,23,0.7)] hover:shadow-[0_0_16px_rgba(218,162,64,0.28),inset_0_1px_0_rgba(255,244,210,0.2)] focus-visible:shadow-[0_0_16px_rgba(218,162,64,0.3)] outline-none transition-all duration-200 active:scale-95 cursor-pointer uppercase"
            >
              Permanecer
            </button>
            <button
              type="button"
              onClick={onConfirmReturnToTitle}
              className="py-2.5 px-3 rounded-xl text-[#f5ece1] hover:text-[#fff8ef] font-serif font-bold text-xs tracking-wider transition-all duration-200 transform active:scale-95 border border-[#a35a52]/70 hover:border-[#c97e70] hover:brightness-115 shadow-[inset_0_1px_0_rgba(245,208,197,0.12),0_4px_14px_rgba(2,6,23,0.72)] outline-none focus-visible:ring-1 focus-visible:ring-[#c97e70] cursor-pointer uppercase"
              style={{
                background: 'linear-gradient(180deg, #5e1d24 0%, #3f1218 100%)',
              }}
            >
              Sí, Salir
            </button>
          </div>
        </ConfirmDialogShell>
      )}

      {/* 5. MODAL DE SALIR DEL JUEGO / CERRAR APP */}
      {showExitConfirmModal && (
        <ConfirmDialogShell
          zIndexClass="z-[170]"
          eyebrow="CIERRE DE APLICACIÓN"
          title="SALIR DEL JUEGO"
          accentColor="#a35a68"
          isGoldTheme
          onBackdropClick={() => setShowExitConfirmModal(false)}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            En dispositivos móviles o APK, la aplicación se cerrará por completo. En navegador web o iframe puedes cerrar esta pestaña o volver al menú.
          </div>
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={() => setShowExitConfirmModal(false)}
              className={`py-2.5 px-3 rounded-xl font-serif font-bold text-xs tracking-wider border transition uppercase ${GOLD_PRIMARY_BTN_CLASS}`}
            >
              Volver
            </button>
            <button
              type="button"
              onClick={onConfirmExitGame}
              className={`py-2.5 px-3 rounded-xl font-serif font-bold text-xs tracking-wider transition transform border uppercase ${GOLD_DESTRUCTIVE_BTN_CLASS}`}
            >
              Cerrar App
            </button>
          </div>
        </ConfirmDialogShell>
      )}
    </>
  );
};

export default ConfirmationModals;
