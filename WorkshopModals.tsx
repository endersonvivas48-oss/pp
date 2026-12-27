import React from 'react';
import { gameAudio } from './utils';
import { DieData, Orb } from './types';
import { getDieImageCandidateUrls, getDieImageCacheKey } from './diceImageMap';
import { CachedImage } from './CachedImage';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import {
  GOLD_BOX_SOLID_STYLE,
  GOLD_DESTRUCTIVE_BTN_CLASS,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SCROLLBAR_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
} from './themeTokens';
import {
  formatOrbElementLabel,
  getDieRarityStyle,
  getOrbElementBadgeCss,
} from './gameVisualStyles';
import { CloseIcon, OrbGemIcon } from './UiIcons';

export const WorkshopFusionSelectorModal: React.FC<{
  fusionTargetRarity: 'RARO' | 'EPICO' | 'LEGENDARIO';
  playerDeck: DieData[];
  selectedFusionDieIds: string[];
  setSelectedFusionDieIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedDieId: string | null;
  setSelectedDieId: React.Dispatch<React.SetStateAction<string | null>>;
  fusionSubmittingRef: React.MutableRefObject<boolean>;
  blurMd: string;
  getPresetNumbersForDie: (dieId: string) => number[];
  toggleFusionDieSelection: (dieId: string) => void;
  closeFusionSelector: () => void;
  fuseDice: (diceIds: string[], targetRarity: 'RARO' | 'EPICO' | 'LEGENDARIO') => void;
}> = ({
  fusionTargetRarity,
  playerDeck,
  selectedFusionDieIds,
  setSelectedFusionDieIds,
  selectedDieId,
  setSelectedDieId,
  fusionSubmittingRef,
  blurMd,
  getPresetNumbersForDie,
  toggleFusionDieSelection,
  closeFusionSelector,
  fuseDice,
}) => {
  const sourceRarityName =
    fusionTargetRarity === 'RARO'
      ? 'Normal'
      : fusionTargetRarity === 'EPICO'
      ? 'Raro'
      : 'Épico';
  const targetLabel =
    fusionTargetRarity === 'RARO'
      ? 'Dado Raro (1 Ranura)'
      : fusionTargetRarity === 'EPICO'
      ? 'Dado Épico (2 Ranuras)'
      : 'Dado Legendario (3 Ranuras)';
  const accentHex =
    fusionTargetRarity === 'LEGENDARIO'
      ? '#f59e0b'
      : fusionTargetRarity === 'EPICO'
      ? '#c084fc'
      : '#38bdf8';

  const eligibleDice = playerDeck
    .filter((d) => !d.enMazo && (d.rarity?.name || 'Normal') === sourceRarityName)
    .sort((a, b) => {
      const aOrbs = a.attachedOrbs?.length || 0;
      const bOrbs = b.attachedOrbs?.length || 0;
      const aPresets = getPresetNumbersForDie(a.id).length;
      const bPresets = getPresetNumbersForDie(b.id).length;
      const aRisk =
        (aOrbs > 0 ? 4 : 0) +
        (aPresets > 0 ? 2 : 0) +
        ((a.bonusHp || 0) > 0 || (a.bonusAtk || 0) > 0 ? 1 : 0);
      const bRisk =
        (bOrbs > 0 ? 4 : 0) +
        (bPresets > 0 ? 2 : 0) +
        ((b.bonusHp || 0) > 0 || (b.bonusAtk || 0) > 0 ? 1 : 0);
      if (aRisk !== bRisk) return aRisk - bRisk;
      return a.name.localeCompare(b.name);
    });

  const eligibleIdSet = new Set(eligibleDice.map((d) => d.id));
  const validSelectedIds = selectedFusionDieIds.filter((id) => eligibleIdSet.has(id));
  const selectedDiceObjs = eligibleDice.filter((d) => validSelectedIds.includes(d.id));

  const selectedOrbs = selectedDiceObjs.flatMap((d) => d.attachedOrbs || []);
  const diceWithOrbsCount = selectedDiceObjs.filter(
    (d) => (d.attachedOrbs?.length || 0) > 0
  ).length;
  const affectedPresetSet = new Set<number>();
  const diceInPresetsCount = selectedDiceObjs.filter((d) => {
    const pNums = getPresetNumbersForDie(d.id);
    pNums.forEach((n) => affectedPresetSet.add(n));
    return pNums.length > 0;
  }).length;
  const affectedPresetsSorted = Array.from(affectedPresetSet).sort((a, b) => a - b);
  const hasCatalystDice = selectedDiceObjs.some(
    (d) => (d.bonusHp || 0) > 0 || (d.bonusAtk || 0) > 0
  );
  const canConfirmFusion = validSelectedIds.length === 3;

  const safeDiceOnly = eligibleDice.filter(
    (d) =>
      (d.attachedOrbs?.length || 0) === 0 &&
      getPresetNumbersForDie(d.id).length === 0 &&
      (d.bonusHp || 0) === 0 &&
      (d.bonusAtk || 0) === 0
  );

  return (
    <div
      className={`fixed inset-0 bg-black/90 z-[75] overflow-hidden p-2 sm:p-4 md:p-6 flex items-center justify-center ${blurMd} animate-fadeIn`}
      onClick={closeFusionSelector}
    >
      <div
        className={`w-full max-w-2xl bg-black/95 border-2 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-2xl text-slate-200 ${blurMd} max-h-[92dvh] flex flex-col pointer-events-auto relative z-10`}
        style={{
          borderColor: `${accentHex}99`,
          boxShadow: `0 0 45px ${accentHex}40`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5 mb-2.5 shrink-0">
          <div className="min-w-0">
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-widest block"
              style={{ color: accentHex }}
            >
              SELECCIÓN DE SACRIFICIO PARA TRANSMUTACIÓN
            </span>
            <h3 className="text-sm sm:text-base font-black font-serif text-white truncate">
              Elige 3 Dados {sourceRarityName} {'->'} {targetLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              closeFusionSelector();
            }}
            className="px-3 py-1 rounded-full bg-black/80 hover:bg-rose-950 text-rose-300 font-serif font-bold text-[10px] sm:text-xs border border-rose-500/70 transition shrink-0 active:scale-95 cursor-pointer"
          >
            ✕ Cancelar
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-2.5 py-2 rounded-xl bg-slate-950/90 border border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                canConfirmFusion
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              Seleccionados: {validSelectedIds.length} / 3
            </span>
            <span className="text-[10px] text-slate-400 font-sans hidden sm:inline">
              Toca los dados que deseas sacrificar en el caldero.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {safeDiceOnly.length >= 3 && (
              <button
                type="button"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  setSelectedFusionDieIds(safeDiceOnly.slice(0, 3).map((d) => d.id));
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/50 text-[10px] font-serif font-bold transition cursor-pointer active:scale-95"
              >
                ✓ Elegir 3 sin orbes/preajuste
              </button>
            )}
            {validSelectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSelectedFusionDieIds([]);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-serif font-bold transition cursor-pointer active:scale-95"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y pr-1 space-y-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {eligibleDice.length < 3 ? (
            <div className="p-6 text-center rounded-xl bg-slate-950/80 border border-slate-800 text-slate-300 text-xs font-serif">
              Ya no tienes suficientes dados de rareza {sourceRarityName} en reserva para realizar
              esta fusión.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {eligibleDice.map((die) => {
                const selIdx = validSelectedIds.indexOf(die.id);
                const isPicked = selIdx !== -1;
                const presetNums = getPresetNumbersForDie(die.id);
                const hasOrbs = (die.attachedOrbs?.length || 0) > 0;
                const hasCatalyst = (die.bonusHp || 0) > 0 || (die.bonusAtk || 0) > 0;
                const candidateUrls = getDieImageCandidateUrls(die.name, die.id, die.rarity?.name);

                return (
                  <button
                    key={die.id}
                    type="button"
                    onClick={() => toggleFusionDieSelection(die.id)}
                    className={`w-full text-left p-2.5 rounded-xl border-2 transition flex items-center gap-2.5 cursor-pointer active:scale-[0.99] ${
                      isPicked
                        ? 'bg-amber-950/45 border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.35)]'
                        : 'bg-slate-950/85 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-lg bg-black/90 border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                      <CachedImage
                        cacheKey={getDieImageCacheKey(die.name, die.id, die.rarity?.name)}
                        candidateUrls={candidateUrls}
                        alt={die.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-serif font-black text-xs text-white truncate">
                          {die.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-bold border shrink-0 ${
                            isPicked
                              ? 'bg-amber-400 text-black border-amber-200'
                              : 'bg-black/70 text-slate-400 border-slate-700'
                          }`}
                        >
                          {isPicked ? `✓ #${selIdx + 1}` : 'Elegir'}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap gap-1">
                        {hasOrbs && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-sans font-bold bg-purple-950/90 text-purple-200 border border-purple-500/60">
                            💎 {die.attachedOrbs.length} Orbe
                            {die.attachedOrbs.length > 1 ? 's' : ''}:{' '}
                            {die.attachedOrbs.map((o) => o.name.replace('Orbe de ', '')).join(', ')}
                          </span>
                        )}
                        {presetNums.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-cyan-950/90 text-cyan-200 border border-cyan-500/60">
                            🗂️ Preajuste {presetNums.map((n) => `#${n}`).join(', ')}
                          </span>
                        )}
                        {hasCatalyst && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-orange-950/90 text-orange-200 border border-orange-500/60">
                            ⚒️ +{die.bonusHp || 0}HP/+{die.bonusAtk || 0}ATK
                          </span>
                        )}
                        {!hasOrbs && presetNums.length === 0 && !hasCatalyst && (
                          <span className="text-[9.5px] text-emerald-400/90 font-sans">
                            ✓ Sin orbes ni preajustes asociados
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(selectedOrbs.length > 0 || affectedPresetsSorted.length > 0 || hasCatalystDice) && (
          <div className="mt-2.5 p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/60 space-y-1 text-[10.5px] font-sans shrink-0">
            {selectedOrbs.length > 0 && (
              <p className="text-purple-200 leading-snug">
                <strong>
                  💎 Aviso de Orbes ({diceWithOrbsCount} {diceWithOrbsCount === 1 ? 'dado' : 'dados'}):
                </strong>{' '}
                Se desengarzarán <strong>{selectedOrbs.length}</strong> orbe(s) (
                {selectedOrbs.map((o) => o.name).join(', ')}) y volverán automáticamente a tu Cofre
                de Orbes.
              </p>
            )}
            {affectedPresetsSorted.length > 0 && (
              <p className="text-cyan-200 leading-snug">
                <strong>
                  🗂️ Aviso de Preajustes ({diceInPresetsCount}{' '}
                  {diceInPresetsCount === 1 ? 'dado' : 'dados'}):
                </strong>{' '}
                Pertenecen al{' '}
                {affectedPresetsSorted.length === 1
                  ? 'Preajuste guardado'
                  : 'los Preajustes guardados'}{' '}
                <strong>{affectedPresetsSorted.map((n) => `#${n}`).join(', ')}</strong>. Al
                sacrificarlos, ese mazo guardado quedará incompleto y deberá autocompletarse con
                otros dados al cargarlo.
              </p>
            )}
            {hasCatalystDice && (
              <p className="text-orange-200 leading-snug">
                <strong>⚒️ Aviso de Forja:</strong> Uno o más dados elegidos tienen bonos
                permanentes de catalizador (+HP/+ATK) que se perderán al transmutarlos.
              </p>
            )}
          </div>
        )}

        <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              closeFusionSelector();
            }}
            className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 font-serif font-bold text-xs transition cursor-pointer active:scale-95"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canConfirmFusion}
            onClick={() => {
              if (!canConfirmFusion || !fusionTargetRarity || fusionSubmittingRef.current) return;
              fusionSubmittingRef.current = true;
              if (selectedDieId && validSelectedIds.includes(selectedDieId)) {
                setSelectedDieId(null);
              }
              fuseDice(validSelectedIds, fusionTargetRarity);
              closeFusionSelector();
            }}
            className={`px-5 py-2 rounded-full font-serif font-black text-xs tracking-wider border transition transform active:scale-95 ${
              canConfirmFusion
                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black border-amber-200 cursor-pointer shadow-[0_0_20px_rgba(245,158,11,0.65)]'
                : 'bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed'
            }`}
          >
            {canConfirmFusion
              ? `CONFIRMAR FUSIÓN (${validSelectedIds.length}/3)`
              : `ELIGE 3 DADOS (${validSelectedIds.length}/3)`}
          </button>
        </div>
      </div>
    </div>
  );
};

export const WorkshopDieInspectModal: React.FC<{
  selectedDieForOrbs: DieData;
  orbBank: Orb[];
  isAndroid: boolean;
  blurMd: string;
  onClose: () => void;
  onUnequipOrb: (dieId: string, slotIdx: number, orbId?: string, orbRef?: Orb) => void;
  onEquipOrb: (dieId: string, orb: Orb, fallbackIdx?: number) => void;
}> = ({
  selectedDieForOrbs,
  orbBank,
  isAndroid,
  blurMd,
  onClose,
  onUnequipOrb,
  onEquipOrb,
}) => {
  const inspectCandidateUrls = getDieImageCandidateUrls(
    selectedDieForOrbs.name,
    selectedDieForOrbs.id,
    selectedDieForOrbs.rarity?.name
  );
  const rarityStyle = getDieRarityStyle(selectedDieForOrbs.rarity?.name);

  return (
    <div
      className={`fixed inset-0 ${
        isAndroid ? 'bg-[#020617]/92' : `bg-[#020617]/80 ${blurMd}`
      } z-[75] overflow-y-auto touch-pan-y p-2 sm:p-4 md:p-6 flex flex-col items-center justify-start sm:justify-center animate-fadeIn`}
      onClick={onClose}
    >
      <div
        className={`my-auto w-full max-w-md border rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 text-[#f3ecdc] ${blurMd} max-h-[92dvh] flex flex-col pointer-events-auto relative z-10`}
        style={GOLD_BOX_SOLID_STYLE}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start gap-2 border-b border-[#d9a848]/30 pb-2.5 mb-2.5 shrink-0">
          <div className="min-w-0 flex-1 pr-1">
            <h3
              className="text-sm sm:text-base font-black font-serif tracking-wide leading-snug break-words"
              style={{ color: GOLD_TITLE_COLOR }}
            >
              {selectedDieForOrbs.name}
            </h3>
            <span
              className="inline-flex items-center mt-0.5 px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-serif font-bold border leading-none"
              style={{
                backgroundColor: rarityStyle.pillBg,
                borderColor: rarityStyle.pillBorder,
                color: rarityStyle.pillText,
              }}
            >
              Rareza: {selectedDieForOrbs.rarity.name} ({selectedDieForOrbs.rarity.slots}{' '}
              {selectedDieForOrbs.rarity.slots === 1 ? 'ranura' : 'ranuras'})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-serif font-bold text-[10px] sm:text-xs border transition shrink-0 ${GOLD_SECONDARY_BTN_CLASS}`}
            aria-label="Cerrar taller de ranuras"
          >
            <CloseIcon className="w-3 h-3 text-[#f3e6c8]" />
            <span>Cerrar</span>
          </button>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto touch-pan-y pr-1 space-y-3 ${GOLD_SCROLLBAR_CLASS}`}
        >
          <div
            className="flex items-center justify-center p-2.5 rounded-2xl border"
            style={GOLD_PANEL_INNER_STYLE}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#050b18]/92 border overflow-hidden flex items-center justify-center shrink-0"
                style={{
                  borderColor: 'rgba(217, 168, 72, 0.55)',
                  boxShadow:
                    '0 6px 18px rgba(2, 6, 23, 0.8), inset 0 1px 0 rgba(251, 191, 36, 0.12)',
                }}
              >
                <CachedImage
                  cacheKey={getDieImageCacheKey(
                    selectedDieForOrbs.name,
                    selectedDieForOrbs.id,
                    selectedDieForOrbs.rarity?.name
                  )}
                  candidateUrls={inspectCandidateUrls}
                  alt={selectedDieForOrbs.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <span
                  className="text-[11px] sm:text-xs font-mono font-bold block"
                  style={{ color: rarityStyle.pillText }}
                >
                  Rareza: {selectedDieForOrbs.rarity.name}
                </span>
                <span className="text-[10px] text-[#e2d6be] font-sans">
                  {selectedDieForOrbs.rarity.slots}{' '}
                  {selectedDieForOrbs.rarity.slots === 1
                    ? 'ranura de engarce disponible'
                    : 'ranuras de engarce disponibles'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span
                className="text-[11px] font-serif font-bold inline-flex items-center gap-1.5"
                style={{ color: GOLD_TITLE_COLOR }}
              >
                <OrbGemIcon className="w-3.5 h-3.5 text-[#f0c05a]" />
                <span>
                  Ranuras de Orbes: {selectedDieForOrbs.attachedOrbs.length} /{' '}
                  {selectedDieForOrbs.rarity.slots}
                </span>
              </span>
              {selectedDieForOrbs.rarity.slots === 0 && (
                <span className="text-[9.5px] text-[#a89f8e] font-sans">
                  Los dados Normales no admiten orbes
                </span>
              )}
            </div>

            {selectedDieForOrbs.rarity.slots > 0 ? (
              <div className="space-y-1.5">
                {Array.from({ length: selectedDieForOrbs.rarity.slots }).map((_, slotIdx) => {
                  const equipped = selectedDieForOrbs.attachedOrbs[slotIdx];
                  return (
                    <div
                      key={slotIdx}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        equipped
                          ? 'bg-[#0a101e]/88 shadow-[0_4px_14px_rgba(2,6,23,0.65)]'
                          : 'bg-[#060c18]/55 border-dashed border-[#d9a848]/28 text-[#9c9282]'
                      }`}
                      style={equipped ? { borderColor: 'rgba(217, 168, 72, 0.42)' } : undefined}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span className="w-5 h-5 mt-0.5 rounded-full bg-[#050b18]/92 border border-[#d9a848]/45 flex items-center justify-center text-[9px] font-mono font-bold text-[#f0c05a] shrink-0">
                          #{slotIdx + 1}
                        </span>
                        {equipped ? (
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-serif font-bold text-[#f3ecdc] text-[11px] leading-snug break-words">
                                {equipped.name}
                              </span>
                              <span
                                className="text-[8.5px] px-1.5 py-0.5 rounded-full font-serif font-bold border leading-none shrink-0"
                                style={getOrbElementBadgeCss(equipped.element)}
                              >
                                {formatOrbElementLabel(equipped.element)}
                              </span>
                            </div>
                            <div className="text-[9.5px] text-[#e2d6be]/90 font-sans leading-snug mt-0.5">
                              {getOrbGameplayEffects(equipped).fullDescription}
                            </div>
                            <OrbEffectBadges orb={equipped} compact className="mt-1" />
                          </div>
                        ) : (
                          <span className="italic text-[#9c9282] font-sans text-[10px] self-center">
                            Ranura vacía
                          </span>
                        )}
                      </div>

                      {equipped && (
                        <button
                          type="button"
                          onClick={() =>
                            onUnequipOrb(selectedDieForOrbs.id, slotIdx, equipped.id, equipped)
                          }
                          className={`px-2.5 py-1 rounded-xl font-serif font-bold text-[9.5px] border transition shrink-0 ${GOLD_DESTRUCTIVE_BTN_CLASS}`}
                        >
                          Desequipar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="p-2.5 rounded-xl border text-[10px] text-[#d8ccb4]/85 font-sans text-center"
                style={GOLD_PANEL_INNER_STYLE}
              >
                Consigue dados Raros, Épicos o Legendarios en la Tienda para desbloquear ranuras de
                orbes.
              </div>
            )}
          </div>

          {selectedDieForOrbs.rarity.slots > selectedDieForOrbs.attachedOrbs.length && (
            <div className="pt-2 border-t border-[#d9a848]/25">
              <h4
                className="text-[11px] font-serif font-bold mb-1.5 inline-flex items-center gap-1.5"
                style={{ color: GOLD_TITLE_COLOR }}
              >
                <OrbGemIcon className="w-3.5 h-3.5 text-[#f0c05a]" />
                <span>Equipar Orbe desde tu Banco ({orbBank.length} disponibles):</span>
              </h4>

              {orbBank.length === 0 ? (
                <p
                  className="text-[10px] text-[#d8ccb4]/80 italic p-2.5 rounded-xl border text-center font-sans"
                  style={GOLD_PANEL_INNER_STYLE}
                >
                  No tienes orbes en el banco. Adquiere más en la Tienda Mágica.
                </p>
              ) : (
                <div
                  className={`space-y-1.5 max-h-36 overflow-y-auto touch-pan-y pr-1.5 ${GOLD_SCROLLBAR_CLASS}`}
                >
                  {orbBank.map((orb, oIdx) => (
                    <div
                      key={orb.id || `orb_${oIdx}`}
                      className="p-2 rounded-xl bg-[#0a101e]/86 border border-[#d9a848]/30 hover:border-[#f0c05a]/70 hover:bg-[#101b30]/92 flex items-center justify-between gap-2 text-xs transition-all duration-150 shadow-[0_4px_12px_rgba(2,6,23,0.55)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-[#f3ecdc] font-serif text-[11px] leading-snug break-words">
                            {orb.name}
                          </strong>
                          <span
                            className="text-[8.5px] px-1.5 py-0.5 rounded-full font-serif font-bold border leading-none shrink-0"
                            style={getOrbElementBadgeCss(orb.element)}
                          >
                            {formatOrbElementLabel(orb.element)}
                          </span>
                        </div>
                        <div className="text-[9.5px] text-[#e2d6be]/90 font-sans leading-snug mt-0.5">
                          {getOrbGameplayEffects(orb).fullDescription}
                        </div>
                        <OrbEffectBadges orb={orb} compact className="mt-1" />
                      </div>
                      <button
                        type="button"
                        onClick={() => onEquipOrb(selectedDieForOrbs.id, orb, oIdx)}
                        className={`px-3 py-1.5 rounded-xl font-serif font-black text-[9.5px] tracking-wider uppercase border transition shrink-0 whitespace-nowrap ${GOLD_PRIMARY_BTN_CLASS}`}
                      >
                        + Equipar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
