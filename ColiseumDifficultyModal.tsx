import React from 'react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { ColiseumDifficulty } from './types';
import { getColiseumImageCandidateUrls } from './coliseumImageMap';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  MenuScreenShell,
  MenuHeader,
  MenuIconRail,
  useEscapeLayer,
} from './MenuShell';

export interface ColiseumDifficultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  survivalDifficulty: ColiseumDifficulty;
  setSurvivalDifficulty: (diff: ColiseumDifficulty) => void;
  onStartSurvival: (diff: ColiseumDifficulty) => void;
  MAIN_RAW_BASE: string;
  MAIN_CDN_BASE: string;
}

export const ColiseumDifficultyModal: React.FC<ColiseumDifficultyModalProps> = ({
  isOpen,
  onClose,
  survivalDifficulty,
  setSurvivalDifficulty,
  onStartSurvival,
  MAIN_RAW_BASE,
  MAIN_CDN_BASE,
}) => {
  const isCompact = useCompactViewport(460, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onClose();
    },
  });

  if (!isOpen) return null;

  const diffKey =
    survivalDifficulty === 'PESADILLA'
      ? 'NIGHTMARE'
      : survivalDifficulty === 'HEROICO'
      ? 'HEROIC'
      : 'NORMAL';

  const bgCandidates = [
    ...getColiseumImageCandidateUrls(diffKey),
    ...getColiseumImageCandidateUrls('GENERAL'),
  ];

  const coliseumDifficultiesList = [
    {
      id: 'NORMAL' as ColiseumDifficulty,
      mapKey: 'NORMAL' as const,
      title: 'NORMAL',
      badge: 'x1.0 Oro',
      color: '#f0c05a',
      desc: 'Reglas estándar de supervivencia. Los rivales escalan progresivamente en cada oleada.',
      bonus: 'Oro estándar',
      iconFile: 'normal',
      handicapKey: 'NORMAL' as const,
    },
    {
      id: 'HEROICO' as ColiseumDifficulty,
      mapKey: 'HEROIC' as const,
      title: 'HEROICO',
      badge: 'x1.8 Oro',
      color: '#f59e0b',
      desc: 'Los rivales inician con +2 HP extra y lanzan más hechizos agresivos en cada turno.',
      bonus: '+80% de Oro por oleada',
      iconFile: 'heroico',
      handicapKey: 'HARD' as const,
    },
    {
      id: 'PESADILLA' as ColiseumDifficulty,
      mapKey: 'NIGHTMARE' as const,
      title: 'PESADILLA',
      badge: 'x3.0 Oro + Minerales',
      color: '#f43f5e',
      desc: 'El Rey Carmesí ataca de inmediato. ¡Runas de terreno activas desde Oleada 3 y botín de forja garantizado!',
      bonus: 'x3 Oro + Botín de Fragua',
      iconFile: 'mitico',
      handicapKey: 'TITAN' as const,
    },
  ];

  const selectedDiffMeta =
    coliseumDifficultiesList.find((d) => d.id === survivalDifficulty) ||
    coliseumDifficultiesList[0];

  const getColiseumDifficultyIconCandidates = (diffItem: (typeof coliseumDifficultiesList)[0]) => {
    if (diffItem.id === 'NORMAL') {
      return [
        `${MAIN_CDN_BASE}/normal.webp`,
        `${MAIN_RAW_BASE}/normal.webp`,
      ];
    }
    if (diffItem.id === 'HEROICO') {
      return [
        `${MAIN_CDN_BASE}/heroico.webp`,
        `${MAIN_RAW_BASE}/heroico.webp`,
      ];
    }
    // PESADILLA
    return [
      `${MAIN_CDN_BASE}/mitico.webp`,
      `${MAIN_RAW_BASE}/mitico.webp`,
    ];
  };

  const goldBoxStyle: React.CSSProperties = {
    backgroundColor: 'rgba(10, 16, 30, 0.86)',
    borderColor: 'rgba(217, 168, 72, 0.45)',
    boxShadow:
      '0 14px 36px rgba(2, 6, 23, 0.84), 0 0 18px rgba(212, 154, 58, 0.12), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
  };

  return (
    <MenuScreenShell
      positioning="fixed"
      zIndexClass="z-[150]"
      onBackdropClick={onClose}
      vignetteClassName="from-transparent via-black/35 to-black/80"
      background={
        <CachedImage
          key={`coli_full_bg_${diffKey}`}
          cacheKey={`coli_bg_${diffKey}`}
          candidateUrls={bgCandidates}
          alt={`Fondo Coliseo ${selectedDiffMeta.title}`}
          className="w-full h-full object-cover object-center filter brightness-65 contrast-120 scale-100 transition-all duration-500 animate-fadeIn pointer-events-none select-none"
        />
      }
    >
      <MenuHeader
        eyebrow="COLISEO DE CAMPEONES"
        eyebrowColor="rgba(232, 214, 174, 0.85)"
        title={`DIFICULTAD ${selectedDiffMeta.title}`}
        titleColor="#f0c05a"
        boxed
        boxBorderClass="border-amber-400/45"
        boxStyle={goldBoxStyle}
        maxWidthClass="max-w-4xl"
        onBack={onClose}
        backButtonProps={{
          variant: 'pill',
          tone: 'gold',
          label: 'VOLVER',
          ariaLabel: 'Volver',
        }}
        stopPropagation
      />

      <MenuIconRail
        items={coliseumDifficultiesList.map((diff) => ({
          id: diff.id,
          title: diff.title,
          color: diff.color,
          cacheKey: `coliseum_diff_icon_${diff.id}`,
          candidateUrls: getColiseumDifficultyIconCandidates(diff),
          ariaLabel: `Dificultad ${diff.title}`,
        }))}
        activeId={survivalDifficulty}
        isCompact={isCompact}
        variant="cover"
        theme="gold"
        showActiveRing
        blendScreen={false}
        imageClassName="w-full h-full object-contain p-1.5 sm:p-2 filter contrast-110 pointer-events-none select-none transition-all duration-300"
        desktopSizeStyle={{ width: 'clamp(50px, 13vh, 80px)', height: 'clamp(50px, 13vh, 80px)' }}
        onSelect={(id) => {
          setSurvivalDifficulty(id as ColiseumDifficulty);
          gameAudio.playCrispClick();
        }}
        onHoverSelect={(id) => {
          setSurvivalDifficulty(id as ColiseumDifficulty);
          gameAudio.playCrispClick();
        }}
      />

      {/* PIE DE PANTALLA: PANEL INFORMATIVO Y BOTÓN PRINCIPAL ALINEADOS */}
      <div
        className="relative z-10 w-full max-w-4xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 pb-2.5 sm:pb-3 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex-1 w-full sm:max-w-xl px-4 sm:px-5 py-3 rounded-2xl border ${blurMd} text-left flex flex-col justify-center animate-fadeIn`}
          style={goldBoxStyle}
        >
          <span className="text-xs sm:text-[13px] font-sans font-medium text-[#f3ecdc] leading-snug block">
            {selectedDiffMeta.desc}
          </span>
          <div className="text-[11px] sm:text-xs font-mono mt-1.5 leading-snug">
            <span className="text-[#dfd2b8]">Bonificación: </span>
            <strong className="font-bold text-[#f3c969]">{selectedDiffMeta.bonus}</strong>
          </div>
        </div>

        {/* BOTÓN PRINCIPAL DORADO/ÁMBAR DE ALTO CONTRASTE */}
        <button
          type="button"
          onClick={() => {
            gameAudio.playConfirmSelect();
            onStartSurvival(survivalDifficulty);
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-2 py-3 sm:py-3.5 px-6 sm:px-7 rounded-xl bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 text-[#090d16] border border-[#f6dfa2] shadow-[0_10px_28px_rgba(2,6,23,0.78),0_0_24px_rgba(218,162,64,0.34),inset_0_1px_0_rgba(255,248,220,0.48)] hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_30px_rgba(235,191,96,0.48),inset_0_1px_0_rgba(255,248,220,0.58)] transition-all duration-200 transform active:scale-95 cursor-pointer shrink-0"
        >
          <span className="text-xs sm:text-[13px] font-black font-serif tracking-[0.14em] uppercase text-center leading-tight sm:whitespace-nowrap">
            INGRESAR A LA ARENA ({selectedDiffMeta.title})
          </span>
        </button>
      </div>
    </MenuScreenShell>
  );
};

export default ColiseumDifficultyModal;
