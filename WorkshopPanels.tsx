import React, { useMemo } from 'react';
import { gameAudio } from './utils';
import { DieData, Orb } from './types';
import { IsometricDieCard } from './IsometricDieCard';
import { getOrbAllCandidateUrls, getOrbImageCacheKey } from './irvbeOrbImages';
import { getDieImageCandidateUrls } from './diceImageMap';
import { CachedImage } from './CachedImage';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import { formatOrbElementLabel, getOrbElementBadgeCss } from './gameVisualStyles';
import {
  GOLD_BOX_STYLE,
  GOLD_DISABLED_BTN_CLASS,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_TAB_ACTIVE_CLASS,
} from './themeTokens';
import type { DeckPreset } from './WorkshopView';
import type { WorkshopRarityFilter } from './useWorkshopActions';

const RARITY_FILTER_OPTIONS: WorkshopRarityFilter[] = [
  'TODOS',
  'CON_RANURAS',
  'LEGENDARIO',
  'EPICO',
  'RARO',
  'NORMAL',
];

const RARITY_FILTER_LABELS: Record<WorkshopRarityFilter, string> = {
  TODOS: 'Todos',
  CON_RANURAS: 'Con Ranuras',
  LEGENDARIO: 'Legendario',
  EPICO: 'Épico',
  RARO: 'Raro',
  NORMAL: 'Normal',
};

const WorkshopRarityFilterBar: React.FC<{
  value: WorkshopRarityFilter;
  onChange: (r: WorkshopRarityFilter) => void;
}> = ({ value, onChange }) => (
  <div
    className="inline-flex flex-nowrap items-center gap-0.5 sm:gap-1 max-w-full overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden bg-[#060f20]/92 p-1 rounded-xl border text-[10px] font-serif"
    style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
  >
    {RARITY_FILTER_OPTIONS.map((r) => {
      const isActive = value === r;
      return (
        <button
          key={r}
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            onChange(r);
          }}
          className={`px-2 sm:px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer border ${
            isActive
              ? GOLD_TAB_ACTIVE_CLASS
              : 'text-[#cfc3ab] hover:text-[#fff6e0] hover:bg-[#0d1d38]/80 border-transparent'
          }`}
        >
          {RARITY_FILTER_LABELS[r]}
        </button>
      );
    })}
  </div>
);

export const WorkshopEquippedPanel: React.FC<{
  activeDice: DieData[];
  sortedActiveDice: DieData[];
  deckPresets: DeckPreset[];
  activeDeckPresetIndex: number | null;
  workshopRarityFilter: WorkshopRarityFilter;
  setWorkshopRarityFilter: (r: WorkshopRarityFilter) => void;
  selectedDieId: string | null;
  onSelectDie: (dieId: string) => void;
  onToggleDieInDeck: (dieId: string, addToDeck: boolean) => void;
  loadDeckFromPreset: (presetIdx: number) => void;
  saveCurrentDeckToPreset: (presetIdx: number) => void;
  blurMd: string;
}> = React.memo(
  ({
    activeDice,
    sortedActiveDice,
    deckPresets,
    activeDeckPresetIndex,
    workshopRarityFilter,
    setWorkshopRarityFilter,
    selectedDieId,
    onSelectDie,
    onToggleDieInDeck,
    loadDeckFromPreset,
    saveCurrentDeckToPreset,
    blurMd,
  }) => {
    const activeDieIdSet = useMemo(() => new Set(activeDice.map((d) => d.id)), [activeDice]);

    return (
      <>
        <div
          className={`mb-4 p-3 sm:px-4 bg-[#040b1a]/88 border border-amber-400/40 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[0_10px_28px_rgba(2,6,23,0.75),inset_0_1px_0_rgba(251,191,36,0.06)] ${blurMd}`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl bg-[#071124]/92 border border-amber-400/35 flex items-center justify-center shrink-0 shadow-[inset_0_0_10px_rgba(212,154,58,0.12)]"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 text-[#d9b66b]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="4" y="6" width="12" height="14" rx="2" />
                <path d="M8 6V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-2" />
                <path d="M8 11h4" />
                <path d="M8 15h3" />
              </svg>
            </span>
            <div>
              <span className="text-xs font-serif font-bold text-[#f0c05a] tracking-wide block">
                PREAJUSTES DE MAZO
              </span>
              <span className="text-[10.5px] text-[#d8ccb4]/85 font-sans">
                Guarda hasta 3 configuraciones de 24 dados y altérnalas al instante.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
            {deckPresets.map((preset, pIdx) => {
              const hasSavedData = Boolean(preset.dieIds && preset.dieIds.length > 0);
              const presetSet = new Set(preset.dieIds || []);
              const matchesCurrentDeck =
                hasSavedData &&
                presetSet.size === activeDieIdSet.size &&
                (preset.dieIds || []).every((id) => activeDieIdSet.has(id));
              const isLoaded = activeDeckPresetIndex === pIdx && matchesCurrentDeck;
              return (
                <div
                  key={pIdx}
                  className="flex items-center gap-1 bg-[#060f20]/90 p-1 rounded-xl border border-amber-500/25"
                >
                  <button
                    type="button"
                    onClick={() => loadDeckFromPreset(pIdx)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-serif font-black transition cursor-pointer ${
                      isLoaded
                        ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] shadow-[0_0_10px_rgba(218,162,64,0.45)]'
                        : hasSavedData
                        ? 'bg-[#0c1a33] text-amber-200 hover:bg-[#132647]'
                        : 'bg-[#081224] text-[#9e9484] hover:text-[#dfd4be]'
                    }`}
                  >
                    #{pIdx + 1} {hasSavedData ? '✓' : '(Vacío)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => saveCurrentDeckToPreset(pIdx)}
                    className="px-2 py-1 rounded-lg bg-[#050c1b] hover:bg-[#0f1c36] text-amber-200 hover:text-amber-100 text-[9.5px] font-mono font-bold border border-amber-400/45 hover:border-amber-300/85 hover:shadow-[0_0_12px_rgba(212,154,58,0.22)] transition-all duration-150 cursor-pointer active:scale-95"
                  >
                    GUARDAR
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div
            className={`flex flex-col gap-2.5 mb-3 p-3 sm:px-4 rounded-2xl border ${blurMd}`}
            style={GOLD_BOX_STYLE}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-xs sm:text-sm font-bold font-serif text-[#f0c05a] tracking-wide">
                  DADOS EN MAZO DE BATALLA ACTIVO (ORGANIZADOS POR RAREZA)
                </h4>
                <p className="text-[11px] text-[#d8ccb4]/90 font-sans mt-0.5">
                  Ordenados por jerarquía: Legendarios, Épicos, Raros y Normales. Toca un dado para
                  engarzar orbes.
                </p>
              </div>
              <span
                className="text-xs font-mono font-bold text-[#f0c05a] bg-[#050b18]/92 px-3 py-1 rounded-full border shrink-0 self-start sm:self-center whitespace-nowrap"
                style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
              >
                {activeDice.length} / 24 DADOS
              </span>
            </div>
            <div className="flex items-center justify-start sm:justify-end">
              <WorkshopRarityFilterBar
                value={workshopRarityFilter}
                onChange={setWorkshopRarityFilter}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4">
            {sortedActiveDice.map((die) => (
              <IsometricDieCard
                key={die.id}
                die={die}
                isSelected={selectedDieId === die.id}
                onSelectById={onSelectDie}
                onActionById={onToggleDieInDeck}
                addToDeckFlag={false}
                actionLabel="✕ Retirar del Mazo"
                actionClass="bg-[#46171d]/90 hover:bg-[#5e1d24] text-[#f5ece1] border-[#a35a52]/65 hover:border-[#c97e70]"
              />
            ))}
          </div>

          {sortedActiveDice.length === 0 && (
            <div
              className={`p-8 text-center bg-black/75 rounded-2xl border border-slate-800 text-slate-300 font-serif ${blurMd}`}
            >
              {activeDice.length === 0
                ? 'No tienes dados equipados en tu mazo. Pasa a la pestaña "Inventario" para equipar.'
                : 'Ningún dado equipado coincide con el filtro seleccionado. Elige "Todos" para ver la lista completa.'}
            </div>
          )}
        </div>
      </>
    );
  }
);

WorkshopEquippedPanel.displayName = 'WorkshopEquippedPanel';

export const WorkshopReservePanel: React.FC<{
  reserveDiceList: DieData[];
  sortedReserveDice: DieData[];
  workshopRarityFilter: WorkshopRarityFilter;
  setWorkshopRarityFilter: (r: WorkshopRarityFilter) => void;
  selectedDieId: string | null;
  onSelectDie: (dieId: string) => void;
  onToggleDieInDeck: (dieId: string, addToDeck: boolean) => void;
  blurMd: string;
}> = React.memo(
  ({
    reserveDiceList,
    sortedReserveDice,
    workshopRarityFilter,
    setWorkshopRarityFilter,
    selectedDieId,
    onSelectDie,
    onToggleDieInDeck,
    blurMd,
  }) => (
    <div>
      <div
        className={`flex flex-col gap-2.5 mb-3 p-3 sm:px-4 rounded-2xl border ${blurMd}`}
        style={GOLD_BOX_STYLE}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold font-serif text-[#f0c05a] tracking-wide">
              DADOS GUARDADOS EN TU INVENTARIO DE RESERVA
            </h4>
            <p className="text-[11px] text-[#d8ccb4]/90 font-sans mt-0.5">
              Ordenados por jerarquía: Legendarios, Épicos, Raros y Normales. Toca &quot;Añadir al
              Mazo&quot; para equipar.
            </p>
          </div>
          <span
            className="text-xs font-mono font-bold text-[#f0c05a] bg-[#050b18]/92 px-3 py-1 rounded-full border shrink-0 self-start sm:self-center whitespace-nowrap"
            style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
          >
            {reserveDiceList.length} Dados
          </span>
        </div>

        <div className="flex items-center justify-start sm:justify-end">
          <WorkshopRarityFilterBar
            value={workshopRarityFilter}
            onChange={setWorkshopRarityFilter}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4">
        {sortedReserveDice.map((die) => (
          <IsometricDieCard
            key={die.id}
            die={die}
            isSelected={selectedDieId === die.id}
            onSelectById={onSelectDie}
            onActionById={onToggleDieInDeck}
            addToDeckFlag={true}
            actionLabel="Añadir al Mazo"
            actionClass="bg-[#142318]/92 hover:bg-[#1d3221] text-[#efe5cc] hover:text-[#fff6e0] border-[#8c9455]/65 hover:border-[#d9b66b] shadow-[inset_0_1px_0_rgba(235,214,158,0.12)]"
          />
        ))}
      </div>

      {sortedReserveDice.length === 0 && (
        <div
          className={`p-8 text-center rounded-2xl border text-[#dfd2b8] font-serif ${blurMd}`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.84)',
            borderColor: 'rgba(217, 168, 72, 0.35)',
          }}
        >
          {reserveDiceList.length === 0
            ? 'Tu inventario de reserva está vacío. Forja nuevos dados en la Fragua o cómpralos en el Bazar de Solomon.'
            : 'Ningún dado en reserva coincide con el filtro seleccionado. Elige "Todos" para ver la lista completa.'}
        </div>
      )}
    </div>
  )
);

WorkshopReservePanel.displayName = 'WorkshopReservePanel';

export const WorkshopOrbsPanel: React.FC<{
  orbBank: Orb[];
  descFontSize: number;
  blurMd: string;
}> = React.memo(({ orbBank, descFontSize, blurMd }) => (
  <div>
    <div
      className={`flex items-center justify-between gap-3 mb-3 p-3 sm:px-4 rounded-2xl border ${blurMd}`}
      style={GOLD_BOX_STYLE}
    >
      <div className="min-w-0">
        <h4 className="text-xs sm:text-sm font-bold font-serif text-[#f0c05a] tracking-wide">
          COFRE DE ORBES ELEMENTALES DISPONIBLES
        </h4>
        <p className="text-[11px] text-[#d8ccb4]/90 font-sans mt-0.5">
          Orbes que tienes en tu poder listos para ser engarzados en las ranuras de tus dados.
        </p>
      </div>
      <span
        className="text-xs font-mono font-bold text-[#f0c05a] bg-[#050b18]/92 px-3 py-1 rounded-full border shrink-0 whitespace-nowrap"
        style={{ borderColor: 'rgba(217, 168, 72, 0.45)' }}
      >
        {orbBank.length} Orbes
      </span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4">
      {orbBank.map((orb, orbIdx) => {
        const candidateUrls = getOrbAllCandidateUrls(
          orb.name,
          orb.element,
          orb.templateId || orb.id
        );
        const effectsInfo = getOrbGameplayEffects(orb);
        const bonusHp = orb.bonusHp || 0;
        const bonusAtk = orb.bonusAtk || 0;
        return (
          <div
            key={orb.id || orbIdx}
            className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_10px_28px_rgba(2,6,23,0.72)] hover:border-amber-300/80 hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_16px_rgba(212,154,58,0.18)] transition-all duration-200 ${blurMd}`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: 'rgba(217, 168, 72, 0.4)',
            }}
          >
            <div>
              <div
                className="w-full h-28 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center"
                style={{ borderColor: 'rgba(217, 168, 72, 0.24)' }}
              >
                <CachedImage
                  cacheKey={getOrbImageCacheKey(orb.name, orb.element, orb.templateId || orb.id)}
                  candidateUrls={candidateUrls}
                  alt={orb.name}
                  className="w-full h-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
                />
                <span
                  className="text-[10px] px-2.5 py-0.5 rounded-full font-serif font-bold border absolute top-2 right-2 shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
                  style={getOrbElementBadgeCss(orb.element)}
                >
                  {formatOrbElementLabel(orb.element)}
                </span>
              </div>
              <span className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] truncate block mb-1">
                {orb.name}
              </span>
              <p
                style={{ fontSize: `${Math.max(11, descFontSize)}px` }}
                className="text-[#e8dcc4] font-sans leading-snug mb-2"
              >
                {effectsInfo.fullDescription}
              </p>
              <OrbEffectBadges orb={orb} compact className="mb-2.5" />
            </div>
            <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold">
              <div className="flex items-center gap-3 flex-wrap">
                {bonusHp > 0 && (
                  <span className="text-emerald-300">+{bonusHp} HP Máx</span>
                )}
                {bonusAtk > 0 && (
                  <span className="text-rose-300">+{bonusAtk} ATK</span>
                )}
              </div>
              <span className="text-[10px] text-[#d8ccb4]/85 font-mono ml-auto shrink-0">
                Disponible
              </span>
            </div>
          </div>
        );
      })}
    </div>

    {orbBank.length === 0 && (
      <div
        className={`p-8 text-center rounded-2xl border text-[#dfd2b8] font-serif ${blurMd}`}
        style={{
          backgroundColor: 'rgba(10, 16, 30, 0.84)',
          borderColor: 'rgba(217, 168, 72, 0.35)',
        }}
      >
        No tienes orbes en tu inventario. Cristalízalos en la Fragua o cómpralos en el Bazar.
      </div>
    )}
  </div>
));

WorkshopOrbsPanel.displayName = 'WorkshopOrbsPanel';

const GemIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`shrink-0 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
    <path d="M2 9h20" />
    <path d="M10 3l-2 6 4 12 4-12-2-6" />
  </svg>
);

export const WorkshopFusionPanel: React.FC<{
  playerDeck: DieData[];
  reserveDiceCount: number;
  blurMd: string;
  onOpenFusionSelector: (rarity: 'RARO' | 'EPICO' | 'LEGENDARIO') => void;
}> = React.memo(({ playerDeck, reserveDiceCount, blurMd, onOpenFusionSelector }) => {
  const { normalCount, rareCount, epicCount } = useMemo(() => {
    let normal = 0;
    let rare = 0;
    let epic = 0;
    for (let i = 0; i < playerDeck.length; i++) {
      const d = playerDeck[i];
      if (d.enMazo) continue;
      if (d.rarity.name === 'Normal') normal++;
      else if (d.rarity.name === 'Raro') rare++;
      else if (d.rarity.name === 'Épico') epic++;
    }
    return { normalCount: normal, rareCount: rare, epicCount: epic };
  }, [playerDeck]);

  const resultUrlsRare = useMemo(
    () => getDieImageCandidateUrls('Dado Raro', 'dado_raro', 'Raro'),
    []
  );
  const resultUrlsEpic = useMemo(
    () => getDieImageCandidateUrls('Dado Épico', 'dado_epico', 'Épico'),
    []
  );
  const resultUrlsLegendary = useMemo(
    () => getDieImageCandidateUrls('Dado Legendario', 'dado_legendario', 'Legendario'),
    []
  );

  const fusionCards: Array<{
    key: 'RARO' | 'EPICO' | 'LEGENDARIO';
    title: string;
    count: number;
    canFuse: boolean;
    cacheKey: string;
    candidateUrls: string[];
    alt: string;
    rarityBadge: string;
    slotsLabel: string;
    descPrefix: string;
    targetName: string;
    descConnector: string;
    targetSlots: string;
    actionLabel: string;
    disabledLabel: string;
    borderColor: string;
    topTint: string;
    innerBorderColor: string;
    badgeTextColor: string;
    badgeBorderColor: string;
    gemColorClass: string;
    imageDropShadow: string;
  }> = [
    {
      key: 'RARO',
      title: 'Dados Normales',
      count: normalCount,
      canFuse: normalCount >= 3,
      cacheKey: 'workshop_fuse_rare',
      candidateUrls: resultUrlsRare,
      alt: 'Dado Raro',
      rarityBadge: 'RARO',
      slotsLabel: '1 Ranura de Orbe',
      descPrefix: 'Transmuta 3 Dados Normales para forjar un',
      targetName: 'Dado Raro',
      descConnector: 'y desbloquear',
      targetSlots: '1 ranura de orbe',
      actionLabel: 'FORJAR RARO',
      disabledLabel: 'Faltan dados normales',
      borderColor: 'rgba(130, 162, 194, 0.48)',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(116, 152, 188, 0.14) 0%, transparent 62%)',
      innerBorderColor: 'rgba(130, 162, 194, 0.36)',
      badgeTextColor: '#b7d4ef',
      badgeBorderColor: 'rgba(130, 162, 194, 0.5)',
      gemColorClass: 'text-[#a8cceb]',
      imageDropShadow: 'drop-shadow-[0_6px_14px_rgba(0,0,0,0.68)]',
    },
    {
      key: 'EPICO',
      title: 'Dados Raros',
      count: rareCount,
      canFuse: rareCount >= 3,
      cacheKey: 'workshop_fuse_epic',
      candidateUrls: resultUrlsEpic,
      alt: 'Dado Épico',
      rarityBadge: 'ÉPICO',
      slotsLabel: '2 Ranuras de Orbes',
      descPrefix: 'Transmuta 3 Dados Raros para forjar un',
      targetName: 'Dado Épico',
      descConnector: 'y desbloquear',
      targetSlots: '2 ranuras de orbes',
      actionLabel: 'FORJAR ÉPICO',
      disabledLabel: 'Faltan dados raros',
      borderColor: 'rgba(176, 146, 120, 0.5)',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(168, 134, 156, 0.14) 0%, transparent 62%)',
      innerBorderColor: 'rgba(176, 146, 120, 0.36)',
      badgeTextColor: '#e2c8dc',
      badgeBorderColor: 'rgba(182, 148, 172, 0.5)',
      gemColorClass: 'text-[#d8b8d2]',
      imageDropShadow: 'drop-shadow-[0_6px_14px_rgba(0,0,0,0.68)]',
    },
    {
      key: 'LEGENDARIO',
      title: 'Dados Épicos',
      count: epicCount,
      canFuse: epicCount >= 3,
      cacheKey: 'workshop_fuse_legendary',
      candidateUrls: resultUrlsLegendary,
      alt: 'Dado Legendario',
      rarityBadge: 'LEGENDARIO',
      slotsLabel: '3 Ranuras de Orbes',
      descPrefix: 'Transmuta 3 Dados Épicos para forjar un',
      targetName: 'Dado Legendario',
      descConnector: 'con',
      targetSlots: '3 ranuras de orbes',
      actionLabel: 'FORJAR LEGENDARIO',
      disabledLabel: 'Faltan dados épicos',
      borderColor: 'rgba(230, 184, 92, 0.68)',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(218, 162, 64, 0.16) 0%, transparent 64%)',
      innerBorderColor: 'rgba(217, 168, 72, 0.44)',
      badgeTextColor: '#f5d27b',
      badgeBorderColor: 'rgba(230, 184, 92, 0.62)',
      gemColorClass: 'text-[#f0c05a]',
      imageDropShadow: 'drop-shadow-[0_6px_16px_rgba(0,0,0,0.72)]',
    },
  ];

  return (
    <div>
      <div
        className={`flex items-center justify-between mb-3.5 p-3 sm:px-4 rounded-2xl border ${blurMd}`}
        style={GOLD_BOX_STYLE}
      >
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-bold font-serif text-[#f0c05a] tracking-wide">
            CALDERO DE TRANSMUTACIÓN Y AUMENTO DE RAREZA
          </h4>
          <p className="text-[11px] text-[#d8ccb4]/90 font-sans mt-0.5 leading-snug">
            Los dados no tienen nivel: cualquier dado puede invocar criaturas del 1 al 6 según tu
            tirada. Al transmutar <strong className="text-[#f3e6c8]">3 dados de igual categoría</strong>{' '}
            aumentas su rareza para{' '}
            <strong className="text-[#f0c05a]">desbloquear más ranuras de orbes elementales</strong>.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mb-4 items-stretch">
        {fusionCards.map((card) => (
          <div
            key={card.key}
            className={`relative overflow-hidden p-3.5 rounded-2xl border flex flex-col h-full transition-all duration-200 ${blurMd} ${
              card.canFuse ? 'hover:brightness-105' : 'opacity-80'
            }`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: card.canFuse ? card.borderColor : 'rgba(217, 168, 72, 0.26)',
              boxShadow: card.canFuse
                ? '0 12px 30px rgba(2, 6, 23, 0.82), inset 0 1px 0 rgba(251, 191, 36, 0.08)'
                : '0 8px 22px rgba(2, 6, 23, 0.72)',
            }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{ background: card.topTint }}
            />

            <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5 min-h-[24px]">
              <span className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] tracking-wide whitespace-nowrap">
                {card.title}
              </span>
              <span
                className="text-[10.5px] font-mono px-2.5 py-0.5 rounded-full font-bold border whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'rgba(5, 11, 24, 0.92)',
                  borderColor: card.canFuse
                    ? 'rgba(217, 168, 72, 0.48)'
                    : 'rgba(148, 163, 184, 0.35)',
                  color: card.canFuse ? '#f0c05a' : '#b4ab9a',
                }}
              >
                {card.count} / 3 dados
              </span>
            </div>

            <div
              className="relative z-10 w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden mb-2.5 flex items-center justify-center p-1.5 shadow-inner shrink-0"
              style={{ borderColor: card.innerBorderColor }}
            >
              <CachedImage
                cacheKey={card.cacheKey}
                candidateUrls={card.candidateUrls}
                alt={card.alt}
                className={`w-full h-full object-cover filter ${card.imageDropShadow} transition-transform duration-200 hover:scale-105`}
              />
              <span
                className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-md text-[9.5px] font-bold font-serif bg-[#040a16]/90 border tracking-wider leading-none"
                style={{
                  color: card.badgeTextColor,
                  borderColor: card.badgeBorderColor,
                }}
              >
                {card.rarityBadge}
              </span>
              <span
                className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-mono font-bold bg-[#040a16]/90 text-[#efe5cc] border leading-none"
                style={{ borderColor: 'rgba(217, 168, 72, 0.42)' }}
              >
                <GemIcon className={`w-3 h-3 ${card.gemColorClass}`} />
                <span>{card.slotsLabel}</span>
              </span>
            </div>

            <p className="relative z-10 text-[11px] text-[#e2d6be] font-sans leading-snug mb-3.5 min-h-[2.75rem]">
              {card.descPrefix}{' '}
              <strong style={{ color: card.badgeTextColor }}>{card.targetName}</strong>{' '}
              {card.descConnector}{' '}
              <strong className="text-[#f0c05a]">{card.targetSlots}</strong>.
            </p>

            <button
              type="button"
              disabled={!card.canFuse}
              onClick={() => card.canFuse && onOpenFusionSelector(card.key)}
              className={`relative z-10 mt-auto w-full h-10 px-3 rounded-xl font-serif font-black text-[11px] sm:text-xs tracking-[0.1em] uppercase border whitespace-nowrap inline-flex items-center justify-center transition-all duration-200 active:scale-[0.98] ${
                card.canFuse ? GOLD_PRIMARY_BTN_CLASS : GOLD_DISABLED_BTN_CLASS
              }`}
            >
              {card.canFuse ? card.actionLabel : card.disabledLabel}
            </button>
          </div>
        ))}
      </div>

      {reserveDiceCount === 0 && (
        <div
          className={`p-8 text-center rounded-2xl border text-[#dfd2b8] font-serif ${blurMd}`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.84)',
            borderColor: 'rgba(217, 168, 72, 0.35)',
          }}
        >
          No tienes dados en tu reserva para transmutar. Retira dados del mazo activo o adquiere
          dados en la tienda.
        </div>
      )}
    </div>
  );
});

WorkshopFusionPanel.displayName = 'WorkshopFusionPanel';
