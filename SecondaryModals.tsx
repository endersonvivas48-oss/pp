import React from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import { InspectedImageRenderer } from './InspectedImageRenderer';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_SOLID_STYLE,
  GOLD_BOX_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
  MenuHeader,
  useEscapeLayer,
} from './MenuShell';

/**
 * Quita emojis y símbolos decorativos de los textos de criaturas.
 * Cada replace usa una clase de un solo elemento para no formar
 * secuencias ZWJ ambiguas.
 */
function stripDecorativeSymbols(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\u2600-\u27BF]/gu, '')
    .replace(/\uFE0F/gu, '')
    .replace(/\u200D/gu, '');
}

export interface InspectedCreatureData {
  nombre: string;
  imgUrl: string;
  candidateUrls?: string[];
  nivel: number | string;
  rango: string;
  hp?: number;
  atk?: number;
  desc: string;
  color: string;
  extra?: string;
  isSpell?: boolean;
  costeMana?: number;
  category?: string;
}

export interface SecondaryModalsProps {
  // Alerta de campaña bloqueada
  lockedCampaignAlertModal: {
    campaignTitle: string;
    description: string;
    requirement: string;
    accentColor: string;
  } | null;
  onCloseLockedCampaignAlert: () => void;

  // Modal de aviso cuando el mazo no tiene exactamente 24 dados
  deckIncompleteModal: {
    count: number;
    needed: number;
    destinationName: string;
  } | null;
  onCloseDeckIncomplete: () => void;

  // Modal cuando el mazo ya tiene los 24 dados equipados (límite máximo)
  deckFullModal: boolean;
  onCloseDeckFull: () => void;

  // Modal de notificación por código secreto activado
  secretCodeActivatedModal: boolean;
  onCloseSecretCodeModal: () => void;

  // Modal de desbloqueo secreto de Campaña 3 tras 20 derrotas
  showSecretUnlockModal: boolean;
  onCloseSecretUnlockModal: () => void;

  // Modal de observación detallada de criatura/hechizo
  inspectedCreature?: InspectedCreatureData | null;
  onCloseInspectedCreature?: () => void;
  FullscreenCodexBackground?: React.FC<{ className?: string }>;

  // Modal de guía "Cómo Jugar"
  isHowToPlayOpen?: boolean;
  onCloseHowToPlay?: () => void;
}

function SecondaryNoticeShell({
  zIndexClass = 'z-[180]',
  eyebrow,
  title,
  accentColor,
  maxWidthClass = 'max-w-sm',
  onBackdropClick,
  children,
}: {
  zIndexClass?: string;
  eyebrow: string;
  title: string;
  accentColor: string;
  maxWidthClass?: string;
  onBackdropClick: () => void;
  children: React.ReactNode;
}) {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 animate-fadeIn ${
        isAndroid ? 'bg-[#020617]/92' : `bg-[#020617]/82 ${blurMd}`
      }`}
      onClick={onBackdropClick}
    >
      <div
        className={`${maxWidthClass} w-full border rounded-2xl p-5 sm:p-6 shadow-2xl text-center flex flex-col items-center pointer-events-auto relative overflow-hidden max-h-[90dvh] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${blurMd}`}
        style={GOLD_BOX_SOLID_STYLE}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-75"
          style={{
            background: `radial-gradient(circle at 50% 0%, ${
              accentColor ? `${accentColor}14` : 'rgba(218, 160, 62, 0.12)'
            } 0%, transparent 62%)`,
          }}
        />

        <div className="relative z-10 w-full flex flex-col items-center border-b border-amber-500/20 pb-2.5 mb-3.5">
          <span
            className="text-[9.5px] font-mono font-bold tracking-[0.2em] uppercase"
            style={{ color: GOLD_EYEBROW_COLOR }}
          >
            {eyebrow}
          </span>
          <h3
            className="text-base sm:text-lg font-black font-serif tracking-wider uppercase mt-0.5 leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,1)]"
            style={{ color: GOLD_TITLE_COLOR }}
          >
            {title}
          </h3>
        </div>

        <div className="relative z-10 w-full flex flex-col items-center">{children}</div>
      </div>
    </div>
  );
}

export const SecondaryModals: React.FC<SecondaryModalsProps> = ({
  lockedCampaignAlertModal,
  onCloseLockedCampaignAlert,
  deckIncompleteModal,
  onCloseDeckIncomplete,
  deckFullModal,
  onCloseDeckFull,
  secretCodeActivatedModal,
  onCloseSecretCodeModal,
  showSecretUnlockModal,
  onCloseSecretUnlockModal,
  inspectedCreature,
  onCloseInspectedCreature,
  FullscreenCodexBackground,
  isHowToPlayOpen = false,
  onCloseHowToPlay,
}) => {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  useEscapeLayer({
    enabled: Boolean(inspectedCreature && onCloseInspectedCreature),
    priority: ESCAPE_PRIORITY.CONFIRM_AND_ALERT + 3,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onCloseInspectedCreature?.();
    },
  });

  useEscapeLayer({
    enabled: Boolean(
      lockedCampaignAlertModal ||
        deckIncompleteModal ||
        deckFullModal ||
        secretCodeActivatedModal ||
        showSecretUnlockModal
    ),
    priority: ESCAPE_PRIORITY.CONFIRM_AND_ALERT + 1,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      if (lockedCampaignAlertModal) {
        onCloseLockedCampaignAlert();
      } else if (deckIncompleteModal) {
        onCloseDeckIncomplete();
      } else if (deckFullModal) {
        onCloseDeckFull();
      } else if (secretCodeActivatedModal) {
        onCloseSecretCodeModal();
      } else if (showSecretUnlockModal) {
        onCloseSecretUnlockModal();
      }
    },
  });

  useEscapeLayer({
    enabled: Boolean(isHowToPlayOpen && onCloseHowToPlay),
    priority: ESCAPE_PRIORITY.CONFIRM_AND_ALERT - 2,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onCloseHowToPlay?.();
    },
  });

  return (
    <>
      {/* 1. MODAL DE ALERTA DE CAMPAÑA BLOQUEADA */}
      {lockedCampaignAlertModal && (
        <SecondaryNoticeShell
          eyebrow="ACCESO RESTRINGIDO"
          title={lockedCampaignAlertModal.campaignTitle}
          accentColor={lockedCampaignAlertModal.accentColor}
          maxWidthClass="max-w-md"
          onBackdropClick={onCloseLockedCampaignAlert}
        >
          <p className="text-xs text-[#e2d6be] font-sans leading-relaxed mb-3.5">
            {lockedCampaignAlertModal.description}
          </p>

          <div
            className="w-full p-3.5 rounded-2xl border mb-4 text-left"
            style={GOLD_PANEL_INNER_STYLE}
          >
            <span className="text-[10px] text-[#f0c05a] font-mono font-bold uppercase block mb-1">
              REQUISITO DE DESBLOQUEO:
            </span>
            <p className="text-xs text-[#f3ecdc] font-sans leading-relaxed">
              {lockedCampaignAlertModal.requirement}
            </p>
          </div>

          <button
            type="button"
            onClick={onCloseLockedCampaignAlert}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest transition transform uppercase border ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            Entendido
          </button>
        </SecondaryNoticeShell>
      )}

      {/* 2. MODAL DE AVISO DE MAZO INCOMPLETO (< 24 dados) */}
      {deckIncompleteModal && (
        <SecondaryNoticeShell
          eyebrow="REGLAMENTO DE BARAJA"
          title={deckIncompleteModal.count > 24 ? 'EXCESO EN EL MAZO' : 'MAZO INCOMPLETO'}
          accentColor={GOLD_TITLE_COLOR}
          onBackdropClick={onCloseDeckIncomplete}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            Para {deckIncompleteModal.destinationName} debes llevar exactamente{' '}
            <strong className="text-[#f0c05a]">24 dados equipados</strong>. Actualmente tienes{' '}
            <strong className="text-[#f0c05a]">{deckIncompleteModal.count} dados</strong> (
            {deckIncompleteModal.count > 24
              ? `debes desequipar ${deckIncompleteModal.count - 24}`
              : `te faltan ${deckIncompleteModal.needed} por equipar`}
            ).
          </div>
          <button
            type="button"
            onClick={onCloseDeckIncomplete}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest transition transform uppercase border ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            Configurar Mazo
          </button>
        </SecondaryNoticeShell>
      )}

      {/* 3. MODAL DE AVISO DE MAZO LLENO (24 dados máximos alcanzados) */}
      {deckFullModal && (
        <SecondaryNoticeShell
          eyebrow="REGLAMENTO DE BARAJA"
          title="LÍMITE DE MAZO ALCANZADO (24/24)"
          accentColor={GOLD_TITLE_COLOR}
          onBackdropClick={onCloseDeckFull}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            Tu mazo activo ya cuenta con los <strong className="text-[#f0c05a]">24 dados reglamentarios</strong>. Si deseas equipar un nuevo dado, desequipa primero uno de tu mazo activo hacia la reserva.
          </div>
          <button
            type="button"
            onClick={onCloseDeckFull}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest transition transform uppercase border ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            Entendido
          </button>
        </SecondaryNoticeShell>
      )}

      {/* 4. MODAL DE CÓDIGO SECRETO ACTIVADO */}
      {secretCodeActivatedModal && (
        <SecondaryNoticeShell
          eyebrow="SELLO MAESTRO DESBLOQUEADO"
          title="¡CÓDIGO SECRETO ACTIVADO!"
          accentColor={GOLD_TITLE_COLOR}
          onBackdropClick={onCloseSecretCodeModal}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            ¡Bienvenido, Maestro Shin! Todas las <strong className="text-[#f0c05a]">4 Campañas, Luchadores, Dados, Orbes, Materiales de Forja, Hechizos, Títulos, Aureolas y Logros</strong> han sido desbloqueados al 100% en tu inventario y Códice.
          </div>
          <button
            type="button"
            onClick={onCloseSecretCodeModal}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest transition transform uppercase border ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            Comenzar Aventura
          </button>
        </SecondaryNoticeShell>
      )}

      {/* 5. MODAL DE DESBLOQUEO SECRETO DE CAMPAÑA 3 */}
      {showSecretUnlockModal && (
        <SecondaryNoticeShell
          eyebrow="HAZAÑA DE PERSEVERANCIA"
          title="¡NUEVA CAMPAÑA DESBLOQUEADA!"
          accentColor="#b8cda8"
          onBackdropClick={onCloseSecretUnlockModal}
        >
          <div
            className="w-full border rounded-2xl p-3.5 mb-4 text-xs text-[#f0e6d2] leading-relaxed font-sans"
            style={GOLD_PANEL_INNER_STYLE}
          >
            El Gran Maestro ha sido testigo de tu perseverancia indomable. Has desbloqueado{' '}
            <strong className="text-[#b8cda8]">Campaña 3: El Torneíllo del Recluta</strong> con combates didácticos y dados raros.
          </div>
          <button
            type="button"
            onClick={onCloseSecretUnlockModal}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest transition transform uppercase border ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            Reclamar Desafío
          </button>
        </SecondaryNoticeShell>
      )}

      {/* 6. MODAL DE OBSERVACIÓN DETALLADA */}
      {inspectedCreature && onCloseInspectedCreature && (
        <div
          className={`fixed inset-0 z-[150] overflow-hidden select-none ${
            isAndroid ? 'bg-[#020617]/88' : 'bg-[#020617]/74 backdrop-blur-[3px]'
          } flex flex-col items-center justify-between p-3 sm:p-6 animate-fadeIn`}
          onClick={onCloseInspectedCreature}
        >
          {FullscreenCodexBackground && (
            <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#020617]">
              <FullscreenCodexBackground />
              <div className="absolute inset-0 bg-gradient-to-tr from-[#020617]/82 via-blue-950/42 to-cyan-900/18 pointer-events-none" />
              <div className="absolute inset-0 bg-radial-vignette from-transparent via-[#020617]/30 to-[#020617]/85 pointer-events-none" />
            </div>
          )}

          <MenuHeader
            eyebrow="OBSERVACIÓN DETALLADA"
            eyebrowColor={GOLD_EYEBROW_COLOR}
            title={inspectedCreature.nombre}
            titleColor={GOLD_TITLE_COLOR}
            boxed
            boxBorderClass="border-amber-400/45"
            boxStyle={GOLD_BOX_STYLE}
            onBack={onCloseInspectedCreature}
            backButtonProps={{
              variant: 'pill',
              tone: 'gold',
              label: 'VOLVER',
              ariaLabel: 'Volver',
            }}
            stopPropagation
          />

          <div
            className="relative z-10 w-full max-w-4xl flex-1 min-h-0 flex flex-col md:flex-row items-center justify-start md:justify-center pointer-events-auto my-auto gap-4 md:gap-6 p-2 overflow-y-auto touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`w-full max-w-[clamp(160px,42dvh,360px)] h-[clamp(150px,42dvh,360px)] rounded-2xl bg-slate-950/80 border-2 overflow-hidden relative flex items-center justify-center shadow-2xl ${blurMd} shrink-0`}
              style={{ borderColor: inspectedCreature.color || '#fbbf24' }}
            >
              <InspectedImageRenderer
                imgUrl={inspectedCreature.imgUrl}
                candidateUrls={inspectedCreature.candidateUrls}
                alt={inspectedCreature.nombre}
                color={inspectedCreature.color}
              />
            </div>

            <div
              className={`flex-1 w-full max-w-md bg-black/85 border border-amber-500/40 rounded-2xl p-4 sm:p-5 shadow-2xl ${blurMd} flex flex-col justify-between gap-3 text-slate-200`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-mono font-bold text-amber-300">
                    {inspectedCreature.rango && !/^\d-\d-\d$/.test(inspectedCreature.rango.trim())
                      ? inspectedCreature.rango
                      : 'Titán Ascendido'}
                  </span>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full font-serif font-bold border"
                    style={{
                      borderColor: inspectedCreature.color || '#fbbf24',
                      color: inspectedCreature.color || '#fbbf24',
                    }}
                  >
                    {inspectedCreature.nivel &&
                    !/^\d-\d-\d$/.test(String(inspectedCreature.nivel).trim())
                      ? typeof inspectedCreature.nivel === 'number'
                        ? `Nivel ${inspectedCreature.nivel}`
                        : inspectedCreature.nivel
                      : 'Ascendido'}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 font-sans leading-relaxed pt-1">
                  {stripDecorativeSymbols(inspectedCreature.desc || '').trim()}
                </p>

                {inspectedCreature.extra && (
                  <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-amber-300 font-serif font-bold leading-snug">
                    {stripDecorativeSymbols(inspectedCreature.extra).trim()}
                  </div>
                )}
              </div>

              {(inspectedCreature.hp !== undefined ||
                inspectedCreature.atk !== undefined ||
                inspectedCreature.costeMana !== undefined) && (
                <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between text-xs font-serif font-bold">
                  {inspectedCreature.isSpell ? (
                    <>
                      <span className="text-[#f0c05a]">
                        Coste de Maná: {inspectedCreature.costeMana ?? inspectedCreature.nivel} Maná
                      </span>
                      <span className="text-[#e8d6ae]">
                        Rango: {inspectedCreature.category || 'Grimorio'}
                      </span>
                    </>
                  ) : (
                    <>
                      {inspectedCreature.hp !== undefined && (
                        <span className="text-[#b8cda8]">
                          Puntos de Vida: {inspectedCreature.hp} HP
                        </span>
                      )}
                      {inspectedCreature.atk !== undefined && (
                        <span className="text-[#e2a39e]">
                          Poder de Ataque: {inspectedCreature.atk} ATK
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. HOW TO PLAY GUIDE OVERLAY */}
      {isHowToPlayOpen && onCloseHowToPlay && (
        <SecondaryNoticeShell
          zIndexClass="z-[70]"
          eyebrow="MANUAL DE ESTRATEGIA"
          title="CÓMO JUGAR"
          accentColor={GOLD_TITLE_COLOR}
          maxWidthClass="max-w-md"
          onBackdropClick={onCloseHowToPlay}
        >
          <div className="w-full space-y-2.5 text-xs leading-relaxed text-[#f0e6d2] mb-4 font-sans text-left">
            <div className="p-3 rounded-2xl border" style={GOLD_PANEL_INNER_STYLE}>
              <strong className="text-[#f0c05a] font-serif">1. Mazo Base Nv.1 y Dados de Rareza:</strong> Todos los dados iniciales comienzan en Nivel 1. Al forjar tu aventura tienes probabilidad de recibir dados Raros, Épicos o Legendarios con ranuras para engarzar orbes elementales en el Taller.
            </div>
            <div className="p-3 rounded-2xl border" style={GOLD_PANEL_INNER_STYLE}>
              <strong className="text-[#f0c05a] font-serif">2. Parejas, Escalera Táctica y Titanes Ascendidos:</strong> Una pareja de dados fija el Nivel de la criatura (Nv.1 a Nv.6) y el <strong>tercer dado restante</strong> determina su rango de Maestría. Una secuencia consecutiva (1-2-3 al 4-5-6) activa la <strong>Escalera Táctica</strong> (elige entre +3 HP y Escudo al Soberano, +2 Maná o +1 ATK aliado). ¡Y una tirada triple idéntica (1-1-1 al 6-6-6) desata a un <strong>Titán Ascendido</strong> con poderes únicos al entrar en combate (o +3 Maná si no hay espacio)!
            </div>
            <div className="p-3 rounded-2xl border" style={GOLD_PANEL_INNER_STYLE}>
              <strong className="text-[#f0c05a] font-serif">3. Reserva, Maná y Transmutación (4 Maná):</strong> Solo puedes lanzar 1 vez por turno. Invoca criaturas adyacentes a tu Soberano, guarda la ficha en tu reserva (+3 Maná y despliegue posterior) o aprovecha la tirada sin pareja ni escalera (+1 Maná). Cuando el rival te supere en número de unidades, puedes usar <strong>Transmutación Arcana (4 Maná)</strong> para invocar directamente una criatura aleatoria Nv.1–Nv.4 (70% de éxito; si falla, se pierden 2 Maná).
            </div>
            <div className="p-3 rounded-2xl border" style={GOLD_PANEL_INNER_STYLE}>
              <strong className="text-[#f0c05a] font-serif">4. Condición de Victoria:</strong> Acércate y elimina a la Maestra rival enemiga para ganar la partida.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onCloseHowToPlay();
            }}
            className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs tracking-widest border transition transform uppercase ${GOLD_PRIMARY_BTN_CLASS}`}
          >
            CERRAR GUÍA
          </button>
        </SecondaryNoticeShell>
      )}
    </>
  );
};

export default SecondaryModals;
