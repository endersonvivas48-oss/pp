import React, { useState } from 'react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  MenuHeader,
  MenuIconRail,
  MenuScreenShell,
  useEscapeLayer,
} from './MenuShell';
import { MAIN_CDN as MAIN_CDN_BASE, MAIN_RAW as MAIN_RAW_BASE } from './assetSources';
import { STORY_MODE_CHRONICLES } from './storyModeRegistry';
import { getStoryEncountersForStory } from './storyGuideSystem';
import { StoryId } from './storyModeTypes';
import { StoryProgressState } from './storyModeProgress';

export interface StoryModeViewProps {
  storyProgress: StoryProgressState;
  initialSelectedStoryId?: StoryId;
  onSelectStoryToPlay: (storyId: StoryId, linkedCampaignIndex: 0 | 1 | 2 | 3) => void;
  onSaveStory?: () => void;
  onClose: () => void;
  isEscapeBlocked?: boolean;
}

function getStoryBgCandidates(fileName: string): string[] {
  return [
    `${MAIN_CDN_BASE}/${fileName}`,
    `${MAIN_RAW_BASE}/${fileName}`,
    `${MAIN_CDN_BASE}/master_throne.webp`,
    `${MAIN_RAW_BASE}/master_throne.webp`,
  ];
}

export const StoryModeView: React.FC<StoryModeViewProps> = ({
  storyProgress,
  initialSelectedStoryId = 'story_1' as StoryId,
  onSelectStoryToPlay,
  onSaveStory,
  onClose,
  isEscapeBlocked = false,
}) => {
  const [selectedStoryId, setSelectedStoryId] = useState<StoryId>(initialSelectedStoryId);
  const isCompact = useCompactViewport(500, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  const selectedStory =
    STORY_MODE_CHRONICLES.find((s) => s.id === selectedStoryId) || STORY_MODE_CHRONICLES[0];

  useEscapeLayer({
    enabled: !isEscapeBlocked,
    priority: ESCAPE_PRIORITY.SCREEN,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onClose();
    },
  });

  const launchSelectedStory = (storyIdToPlay: StoryId) => {
    const target =
      STORY_MODE_CHRONICLES.find((s) => s.id === storyIdToPlay) || STORY_MODE_CHRONICLES[0];
    gameAudio.playConfirmSelect();
    onSelectStoryToPlay(target.id, target.linkedCampaignIndex);
  };

  const completedInSelected =
    storyProgress.completedEncountersByStory[selectedStory.id]?.length || 0;
  const totalInSelected = getStoryEncountersForStory(selectedStory.id).length;

  const goldBoxStyle: React.CSSProperties = {
    backgroundColor: 'rgba(10, 16, 30, 0.86)',
    borderColor: 'rgba(217, 168, 72, 0.45)',
    boxShadow:
      '0 12px 32px rgba(2, 6, 23, 0.78), 0 0 18px rgba(212, 154, 58, 0.12), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
  };

  return (
    <MenuScreenShell
      positioning="absolute"
      zIndexClass="z-20"
      veilClassName="from-[#020617]/55 via-[#060c1a]/28 to-[#1a1309]/18"
      vignetteClassName="from-transparent via-black/38 to-black/84"
      background={
        <CachedImage
          key={`story_bg_${selectedStory.id}`}
          cacheKey={`story_bg_${selectedStory.id}`}
          candidateUrls={getStoryBgCandidates(selectedStory.coverImageFile)}
          alt={selectedStory.title}
          loading="eager"
          fallbackPlaceholder={
            <div className="w-full h-full bg-gradient-to-br from-slate-950 via-amber-950/30 to-black" />
          }
          className="w-full h-full object-cover object-center filter brightness-72 contrast-110 transition-all duration-500 pointer-events-none select-none"
        />
      }
    >
      <style>{`
        @keyframes smvCardSwap {
          0% { opacity: 0.5; transform: translate3d(0, 3px, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        .smv-card-swap {
          animation: smvCardSwap 240ms ease-out;
        }
      `}</style>

      <MenuHeader
        eyebrow={`MODO HISTORIA • LORE EN LA CIUDAD (${selectedStory.eraLabel})`}
        eyebrowColor="rgba(232, 214, 174, 0.85)"
        title={`HISTORIA ${selectedStory.storyNumber}: ${selectedStory.linkedCampaignTitle}`}
        titleColor="#f0c05a"
        boxed
        boxBorderClass="border-amber-400/45"
        boxStyle={goldBoxStyle}
        extraClassName="flex-wrap sm:flex-nowrap"
        rightActions={
          onSaveStory ? (
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                onSaveStory();
              }}
              className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full border border-amber-400/45 hover:border-amber-300/85 text-amber-100 hover:text-white outline-none focus:outline-none transition-all duration-200 active:scale-95 cursor-pointer group ${blurMd} shrink-0`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.88)',
                boxShadow:
                  '0 0 24px rgba(2, 6, 23, 0.82), 0 0 12px rgba(212, 154, 58, 0.14)',
              }}
              aria-label="Guardar progreso del Modo Historia"
              title="Guardar Modo Historia (archivo individual)"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 group-hover:scale-105 transition-transform shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2.5 18.5 9 12 21.5 5.5 9 12 2.5z" />
                <path d="M5.5 9h13" />
                <path d="M12 2.5 9.2 9 12 21.5 14.8 9 12 2.5z" />
              </svg>
              <span className="font-serif font-bold tracking-[0.15em] text-[10px] sm:text-xs uppercase leading-none text-amber-100/95 group-hover:text-amber-200 transition-colors whitespace-nowrap">
                GUARDAR
              </span>
            </button>
          ) : undefined
        }
        onBack={onClose}
        backButtonProps={{
          variant: 'pill',
          tone: 'gold',
          label: 'VOLVER',
          ariaLabel: 'Volver',
        }}
      />

      <MenuIconRail
        items={STORY_MODE_CHRONICLES.map((story) => ({
          id: story.id,
          title: story.title,
          color: story.accentColor,
          cacheKey: `story_cover_${story.id}`,
          candidateUrls: getStoryBgCandidates(story.coverImageFile),
          badgeText: `H${story.storyNumber}`,
        }))}
        activeId={selectedStoryId}
        isCompact={isCompact}
        variant="cover"
        theme="gold"
        showActiveRing
        desktopSizeStyle={{
          width: 'clamp(48px, 12.5vh, 78px)',
          height: 'clamp(48px, 12.5vh, 78px)',
        }}
        onSelect={(id) => {
          const sId = id as StoryId;
          if (selectedStoryId === sId) {
            launchSelectedStory(sId);
          } else {
            gameAudio.playCrispClick();
            setSelectedStoryId(sId);
          }
        }}
        onHoverSelect={(id) => {
          const sId = id as StoryId;
          setSelectedStoryId(sId);
          gameAudio.playCrispClick();
        }}
        sideContent={
          <div
            key={selectedStory.id}
            className={`smv-card-swap hidden md:flex flex-col self-center flex-none h-auto min-h-0 gap-2 max-w-md px-5 py-4 rounded-2xl border ${blurMd}`}
            style={{
              height: 'auto',
              minHeight: 0,
              alignSelf: 'center',
              backgroundColor: 'rgba(10, 16, 30, 0.84)',
              borderColor: 'rgba(217, 168, 72, 0.45)',
              boxShadow:
                '0 18px 46px rgba(2, 6, 23, 0.85), 0 0 22px rgba(212, 154, 58, 0.12), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
            }}
          >
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-amber-200/85 m-0">
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 text-amber-300 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v15.5a1.5 1.5 0 0 0-1.5-1.5H4.5A2.5 2.5 0 0 1 2 16.5Z" />
                <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v15.5a1.5 1.5 0 0 1 1.5-1.5h6a2.5 2.5 0 0 0 2.5-2.5Z" />
              </svg>
              <span>
                Crónica Jugable en Ciudad 3D • Historia {selectedStory.storyNumber}
              </span>
            </div>
            <h3 className="m-0 text-base sm:text-[17px] font-serif font-black uppercase tracking-wide text-[#f0c05a] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] leading-snug">
              {selectedStory.title}
            </h3>
            <p className="m-0 text-xs sm:text-[12.5px] text-[#efe6d4] font-sans leading-relaxed">
              {selectedStory.synopsis}
            </p>
            <div className="m-0 pt-2 border-t border-amber-500/20 text-[11px] sm:text-[11.5px] text-[#dfd2b8] font-sans leading-snug">
              <strong className="text-[#f0c05a] font-semibold">Eventos en la Ciudadela:</strong>{' '}
              {selectedStory.centralConflict}
            </div>
          </div>
        }
      />

      {/* BARRA INFERIOR UNIFICADA: SIN DUPLICIDAD NI ETIQUETAS REPETIDAS */}
      <div
        className="relative z-10 w-full max-w-5xl flex items-center justify-center pb-1.5 sm:pb-2.5 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`w-full max-w-2xl px-5 sm:px-6 py-3 rounded-2xl border ${blurMd} flex flex-col items-center text-center gap-2.5`}
          style={goldBoxStyle}
        >
          <span className="text-xs sm:text-sm font-sans font-medium text-[#efe6d4] leading-snug break-words">
            {selectedStory.subtitle}
          </span>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#050b18]/92 border text-[10.5px] font-mono font-bold uppercase tracking-wider text-amber-200/95 whitespace-nowrap"
              style={{ borderColor: 'rgba(217, 168, 72, 0.42)' }}
            >
              {totalInSelected > 0
                ? `${completedInSelected}/${totalInSelected} EVENTOS`
                : `HISTORIA ${selectedStory.storyNumber}`}
            </span>

            <button
              type="button"
              onClick={() => launchSelectedStory(selectedStory.id)}
              className="inline-flex items-center justify-center gap-1.5 px-5 sm:px-6 py-2 rounded-xl bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 text-[#090d16] font-serif font-black text-xs sm:text-[13px] tracking-[0.14em] uppercase border border-[#f6dfa2] shadow-[0_6px_20px_rgba(2,6,23,0.7),0_0_22px_rgba(218,162,64,0.34),inset_0_1px_0_rgba(255,248,220,0.48)] hover:shadow-[0_8px_24px_rgba(2,6,23,0.78),0_0_28px_rgba(235,191,96,0.48),inset_0_1px_0_rgba(255,248,220,0.58)] transition-all duration-200 transform active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <span>ENTRAR A LA CIUDAD ▸</span>
            </button>
          </div>
        </div>
      </div>
    </MenuScreenShell>
  );
};

export default StoryModeView;
