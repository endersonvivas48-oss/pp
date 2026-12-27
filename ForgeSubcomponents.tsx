import React, { useMemo } from 'react';
import { gameAudio } from './utils';
import { FORGE_MATERIALS, ForgeMaterial, ForgeRecipe } from './forgeSystemData';
import { DieRarity, Orb } from './types';
import { getDieImageCandidateUrls, getDieImageCacheKey } from './diceImageMap';
import { getOrbAllCandidateUrls } from './irvbeOrbImages';
import { getForgeMaterialImageUrls, getForgeFailImageUrls } from './forgeImageMap';
import { CachedImage } from './CachedImage';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import {
  formatOrbElementLabel,
  getDieRarityBadgeByRecipeId,
  getDieRarityStyle,
} from './gameVisualStyles';
import {
  GOLD_BOX_SOLID_STYLE,
  GOLD_BOX_STYLE,
  GOLD_DISABLED_BTN_CLASS,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
} from './themeTokens';
import { StarIcon } from './UiIcons';

export const MAX_FORGE_MASTERY_LEVEL = 12;

export interface ForgeResultData {
  success: boolean;
  title: string;
  itemName: string;
  itemDetails: string;
  color: string;
  icon: string;
  expGained: number;
  message: string;
  itemType?: 'DIE' | 'ORB';
  itemId?: string;
  itemTemplateId?: string;
  itemRarity?: string;
  itemElement?: Orb['element'];
}

export function resolveOrbRecipeElement(recipe: ForgeRecipe): Orb['element'] {
  if (recipe.orbStats?.element) {
    return recipe.orbStats.element;
  }
  const searchText = `${recipe.id} ${recipe.name} ${recipe.resultPreview.name} ${recipe.description}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (
    searchText.includes('fuego') ||
    searchText.includes('ignea') ||
    searchText.includes('fenix') ||
    searchText.includes('llama')
  ) {
    return 'Fuego';
  }
  if (searchText.includes('hielo') || searchText.includes('glacial') || searchText.includes('escarcha')) {
    return 'Hielo';
  }
  if (
    searchText.includes('rayo') ||
    searchText.includes('relampago') ||
    searchText.includes('trueno') ||
    searchText.includes('electric')
  ) {
    return 'Rayo';
  }
  if (
    searchText.includes('vampir') ||
    searchText.includes('oscur') ||
    searchText.includes('sangre') ||
    searchText.includes('abisal')
  ) {
    return 'Oscuro';
  }
  if (searchText.includes('viento') || searchText.includes('cefiro') || searchText.includes('aire')) {
    return 'Viento';
  }
  if (searchText.includes('sombra') || searchText.includes('umbri')) return 'Sombra';
  if (
    searchText.includes('luz') ||
    searchText.includes('solar') ||
    searchText.includes('alba') ||
    searchText.includes('sagrad')
  ) {
    return 'Luz';
  }
  if (searchText.includes('venen') || searchText.includes('toxic')) return 'Veneno';
  if (searchText.includes('metal') || searchText.includes('acero') || searchText.includes('adamantio')) {
    return 'Metal';
  }
  if (searchText.includes('cosm') || searchText.includes('astral') || searchText.includes('singularidad')) {
    return 'Cósmico';
  }
  return 'Tierra';
}

function formatDieRecipeBadge(details: string): string {
  return details
    .replace(/\bRareza\s+/i, '')
    .replace(/\bNivel\s+/i, 'Nv. ')
    .replace(/\s+M[áa]ximas\b/i, '')
    .trim();
}

export const ForgeCatalystSelector = React.memo(function ForgeCatalystSelector({
  forgeTab,
  forgeInventory,
  selectedForgeCatalyst,
  onSelectCatalyst,
  blurMd,
}: {
  forgeTab: 'RECETAS_DADOS' | 'RECETAS_ORBES';
  forgeInventory: Record<string, number>;
  selectedForgeCatalyst: string | null;
  onSelectCatalyst: (catalystId: string | null) => void;
  blurMd: string;
}) {
  const catalysts = useMemo(
    () =>
      Object.values(FORGE_MATERIALS).filter(
        (m) => m.isCatalyst && (forgeTab !== 'RECETAS_ORBES' || !m.bonusSlots)
      ),
    [forgeTab]
  );

  return (
    <div className={`mb-4 p-3 sm:px-4 rounded-2xl border ${blurMd}`} style={GOLD_BOX_STYLE}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-7 h-7 rounded-lg bg-[#050b18]/92 border border-amber-400/35 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <StarIcon className="w-4 h-4 text-[#f0c05a]" />
          </span>
          <div className="min-w-0">
            <h4 className="font-serif font-black text-xs text-[#f0c05a] tracking-wide">
              CATALIZADOR DE IMBUICIÓN ASTRAL (OPCIONAL)
            </h4>
            <p className="text-[10.5px] text-[#d8ccb4]/90 font-sans leading-snug">
              {forgeTab === 'RECETAS_ORBES'
                ? 'Garantiza 100% éxito o añade bonificaciones de salud y ataque al orbe (los de estadísticas se preservan si falla).'
                : 'Garantiza 100% éxito o añade bonificaciones de salud, ataque y ranuras (los de estadísticas se preservan si falla).'}
            </p>
          </div>
        </div>
        {selectedForgeCatalyst && (
          <button
            type="button"
            onClick={() => onSelectCatalyst(null)}
            className="text-[10px] font-mono font-bold text-[#f0c05a] hover:text-amber-200 underline cursor-pointer shrink-0"
          >
            Quitar Catalizador
          </button>
        )}
      </div>

      <div
        className={`grid gap-2.5 ${
          forgeTab === 'RECETAS_ORBES' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {catalysts.map((cat) => {
          const owned = forgeInventory[cat.id] || 0;
          const isSelected = selectedForgeCatalyst === cat.id;
          const catImgUrls = getForgeMaterialImageUrls(cat.id, cat.name);
          return (
            <button
              key={cat.id}
              type="button"
              disabled={owned <= 0}
              onClick={() => {
                if (owned <= 0) return;
                onSelectCatalyst(isSelected ? null : cat.id);
                gameAudio.playCrispClick();
              }}
              className={`p-2.5 rounded-xl border text-left transition-all duration-200 relative flex flex-col justify-between gap-1.5 h-full ${
                isSelected
                  ? 'bg-[#191408]/92 border-[#f0c05a] shadow-[0_0_16px_rgba(218,162,64,0.38),inset_0_1px_0_rgba(255,244,210,0.16)]'
                  : owned > 0
                  ? 'bg-[#050b18]/88 border-amber-400/28 hover:border-amber-300/70 hover:bg-[#0b152a]/92 cursor-pointer'
                  : 'bg-[#040914]/55 border-slate-800/70 opacity-45 cursor-not-allowed'
              }`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <div
                  className="w-8 h-8 rounded-lg bg-[#030712]/90 border overflow-hidden shrink-0 flex items-center justify-center relative"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.35)' }}
                >
                  <CachedImage
                    cacheKey={`forge_cat_${cat.id}`}
                    candidateUrls={catImgUrls}
                    alt={cat.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="text-sm absolute inset-0 flex items-center justify-center -z-10">
                    {cat.icon}
                  </span>
                </div>
                <span className="text-[10.5px] font-mono font-bold text-[#f0c05a] bg-[#040a16]/90 px-2 py-0.5 rounded-full border border-amber-400/40 leading-none shrink-0">
                  x{owned}
                </span>
              </div>

              <div className="min-w-0 w-full flex-1 flex flex-col justify-end">
                <span
                  className="font-serif font-bold text-[11px] sm:text-[11.5px] leading-snug whitespace-normal break-words block"
                  style={{ color: isSelected ? '#fde68a' : '#f4ebda' }}
                >
                  {cat.name}
                </span>
                <span
                  className="text-[10px] font-mono font-bold mt-0.5 block leading-tight"
                  style={{ color: cat.rarityColor }}
                >
                  {cat.guaranteesSuccess && '100% Éxito'}
                  {cat.bonusHp ? `+${cat.bonusHp} HP` : ''}
                  {cat.bonusAtk ? `+${cat.bonusAtk} ATK` : ''}
                  {cat.bonusSlots ? `+${cat.bonusSlots} Ranura` : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});

export const ForgeRecipeCard = React.memo(function ForgeRecipeCard({
  recipe,
  forgeInventory,
  forgeMasteryLevel,
  activeCatalyst,
  RARIDADES,
  descFontSize,
  blurMd,
  onCraft,
}: {
  recipe: ForgeRecipe;
  forgeInventory: Record<string, number>;
  forgeMasteryLevel: number;
  activeCatalyst: ForgeMaterial | null;
  RARIDADES: Record<string, DieRarity>;
  descFontSize: number;
  blurMd: string;
  onCraft: (recipe: ForgeRecipe) => void;
}) {
  const isOrb = recipe.type === 'ORB';
  const isLegendaryDie = !isOrb && recipe.id === 'recipe_die_legendary';
  const canCraft = recipe.requiredMaterials.every(
    (m) => (forgeInventory[m.materialId] || 0) >= m.amount
  );

  const masteryBonus = (forgeMasteryLevel - 1) * 5;
  const isGuaranteed = Boolean(activeCatalyst?.guaranteesSuccess);
  const effectiveRate = isGuaranteed ? 100 : Math.min(100, recipe.baseSuccessRate + masteryBonus);

  const orbElement = useMemo(() => (isOrb ? resolveOrbRecipeElement(recipe) : null), [isOrb, recipe]);

  const previewOrb = useMemo<Orb | null>(() => {
    if (!isOrb || !orbElement) return null;
    return {
      id: recipe.id,
      templateId: recipe.id,
      name: recipe.resultPreview.name,
      element: orbElement,
      effect: recipe.resultPreview.details,
      price: recipe.orbStats?.price ?? 250,
      bonusHp: (recipe.orbStats?.bonusHp ?? 3) + (activeCatalyst?.bonusHp || 0),
      bonusAtk: (recipe.orbStats?.bonusAtk ?? 1) + (activeCatalyst?.bonusAtk || 0),
    };
  }, [isOrb, orbElement, recipe, activeCatalyst]);

  const previewEffects = useMemo(
    () => (previewOrb ? getOrbGameplayEffects(previewOrb) : null),
    [previewOrb]
  );

  const candidateUrls = useMemo(() => {
    if (isOrb && orbElement) {
      return getOrbAllCandidateUrls(recipe.resultPreview.name, orbElement, recipe.id);
    }
    const recipeRarityName =
      recipe.id === 'recipe_die_legendary'
        ? RARIDADES.LEGENDARIO.name
        : recipe.id === 'recipe_die_epic'
        ? RARIDADES.EPICO.name
        : RARIDADES.RARO.name;
    return getDieImageCandidateUrls(recipe.resultPreview.name, recipe.id, recipeRarityName);
  }, [isOrb, orbElement, recipe, RARIDADES]);

  const badgeColors = isOrb
    ? {
        color: '#f0c05a',
        borderColor: 'rgba(217, 168, 72, 0.55)',
      }
    : getDieRarityBadgeByRecipeId(recipe.id, recipe.resultPreview.color);

  const dieBadgeLabel = formatDieRecipeBadge(recipe.resultPreview.details);

  return (
    <div
      className={`p-3.5 rounded-2xl border flex flex-col h-full transition-all duration-200 group ${blurMd} ${
        isLegendaryDie
          ? 'hover:border-[#f5d27b]'
          : 'hover:border-amber-300/75'
      }`}
      style={{
        backgroundColor: 'rgba(10, 16, 30, 0.86)',
        borderColor: isLegendaryDie ? 'rgba(230, 184, 92, 0.72)' : 'rgba(217, 168, 72, 0.4)',
        boxShadow: isLegendaryDie
          ? '0 14px 34px rgba(2, 6, 23, 0.84), 0 0 18px rgba(218, 162, 64, 0.18), inset 0 1px 0 rgba(251, 191, 36, 0.14)'
          : '0 12px 28px rgba(2, 6, 23, 0.8), inset 0 1px 0 rgba(251, 191, 36, 0.06)',
      }}
    >
      <div className="flex flex-col flex-1">
        <div
          className="w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center shrink-0"
          style={{
            borderColor: isLegendaryDie
              ? 'rgba(230, 184, 92, 0.46)'
              : 'rgba(217, 168, 72, 0.24)',
          }}
        >
          <CachedImage
            cacheKey={isOrb ? `forge_orb_recipe_${recipe.id}` : `forge_die_recipe_${recipe.id}`}
            candidateUrls={candidateUrls}
            alt={recipe.resultPreview.name}
            className={
              isOrb
                ? 'w-full h-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform duration-300'
                : 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-300'
            }
          />
          <span
            className="absolute top-1.5 right-1.5 text-[9px] px-2 py-0.5 rounded-full font-serif font-bold border bg-[#040a16]/90 whitespace-nowrap leading-none shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            style={{
              borderColor: badgeColors.borderColor,
              color: badgeColors.color,
            }}
          >
            {isOrb && orbElement && previewEffects
              ? `${formatOrbElementLabel(orbElement)} • ${previewEffects.statSummary}`
              : dieBadgeLabel}
          </span>
        </div>

        <h5
          className={`font-serif font-bold text-xs sm:text-sm leading-snug whitespace-normal break-words min-h-[2.4rem] mb-1 transition-colors ${
            isLegendaryDie
              ? 'text-[#f5d27b] group-hover:text-amber-200'
              : 'text-[#fffaf0] group-hover:text-amber-300'
          }`}
        >
          {recipe.resultPreview.name}
        </h5>

        {isOrb && previewOrb && previewEffects ? (
          <>
            <p
              style={{ fontSize: `${Math.max(11, descFontSize)}px` }}
              className="text-[#e2d6be] font-sans leading-snug mb-1.5"
            >
              {previewEffects.fullDescription}
            </p>
            <OrbEffectBadges orb={previewOrb} compact className="mb-2" />
          </>
        ) : (
          <p
            style={{ fontSize: `${Math.max(11, descFontSize)}px` }}
            className="text-[#d8ccb4]/90 font-sans leading-snug mb-2.5 min-h-[2.6rem]"
          >
            {recipe.description}
          </p>
        )}

        <div className="mt-auto">
          <div className="flex items-center justify-between bg-[#050b18]/85 px-2.5 py-1.5 rounded-xl border border-amber-500/20 mb-2 text-[10.5px]">
            <span className="text-[#d8ccb4] font-serif">Tasa de Éxito:</span>
            <span
              className={`font-mono font-bold ${
                effectiveRate >= 100
                  ? 'text-[#f5d27b]'
                  : effectiveRate >= 80
                  ? 'text-emerald-300'
                  : 'text-[#f0c05a]'
              }`}
            >
              {isGuaranteed ? '100% GARANTIZADO' : `${effectiveRate}%`}
            </span>
          </div>

          <div className="bg-[#050b18]/85 rounded-xl p-2.5 border border-amber-500/20 space-y-1 mb-2.5 min-h-[4.9rem]">
            <span className="text-[9.5px] font-serif font-bold text-[#d8ccb4] block mb-0.5 uppercase tracking-wide">
              Requisitos:
            </span>
            {recipe.requiredMaterials.map((req) => {
              const matInfo = FORGE_MATERIALS[req.materialId];
              const currentOwned = forgeInventory[req.materialId] || 0;
              const hasEnough = currentOwned >= req.amount;
              return (
                <div
                  key={req.materialId}
                  className={`flex items-center justify-between text-[10.5px] ${
                    hasEnough ? 'text-[#e8dcc4]' : 'text-rose-300 font-bold'
                  }`}
                >
                  <span>
                    {matInfo?.icon} {matInfo?.name.split(' ')[0]}
                  </span>
                  <span className="font-mono">
                    {currentOwned} / {req.amount}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-serif text-[#d8ccb4]/90">
          {canCraft
            ? isOrb
              ? 'Listo para cristalizar'
              : 'Listo para forjar'
            : 'Faltan materiales'}
        </span>
        <button
          type="button"
          disabled={!canCraft}
          onClick={() => {
            if (canCraft) onCraft(recipe);
          }}
          className={`py-1.5 px-4 rounded-xl font-serif font-black text-[11px] tracking-[0.1em] uppercase border transition-all duration-200 whitespace-nowrap ${
            canCraft ? GOLD_PRIMARY_BTN_CLASS : GOLD_DISABLED_BTN_CLASS
          }`}
        >
          {isOrb ? 'Cristalizar' : 'Forjar'}
        </button>
      </div>
    </div>
  );
});

export const ForgeResultModal = React.memo(function ForgeResultModal({
  result,
  isAtMaxMastery,
  blurMd,
  onClose,
}: {
  result: ForgeResultData;
  isAtMaxMastery: boolean;
  blurMd: string;
  onClose: () => void;
}) {
  const isSuccess = result.success;
  const dieRarityStyle =
    isSuccess && result.itemType === 'DIE' && result.itemRarity
      ? getDieRarityStyle(result.itemRarity)
      : null;

  const detailSegments = result.itemDetails.split(' • ');
  const hasSeparateRarityLabel =
    Boolean(dieRarityStyle) && detailSegments.length > 0 && /^Rareza\s+/i.test(detailSegments[0]);
  const rarityLabelText = hasSeparateRarityLabel ? detailSegments[0] : null;
  const remainingDetailsText = hasSeparateRarityLabel
    ? detailSegments.slice(1).join(' • ')
    : result.itemDetails;

  const modalStyle: React.CSSProperties = isSuccess
    ? {
        ...GOLD_BOX_SOLID_STYLE,
        borderColor: 'rgba(217, 168, 72, 0.45)',
      }
    : {
        backgroundColor: GOLD_BOX_SOLID_STYLE.backgroundColor,
        borderColor: 'rgba(163, 90, 96, 0.62)',
        boxShadow:
          '0 18px 46px rgba(2, 6, 23, 0.9), 0 0 18px rgba(163, 90, 96, 0.16), inset 0 1px 0 rgba(245, 208, 197, 0.08)',
      };

  const imageFrameStyle: React.CSSProperties = isSuccess
    ? {
        backgroundColor: 'rgba(6, 12, 24, 0.86)',
        borderColor: 'rgba(217, 168, 72, 0.45)',
        boxShadow:
          '0 10px 26px rgba(2, 6, 23, 0.8), 0 0 14px rgba(212, 154, 58, 0.12), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
      }
    : {
        backgroundColor: 'rgba(6, 12, 24, 0.86)',
        borderColor: 'rgba(163, 90, 96, 0.55)',
        boxShadow:
          '0 10px 26px rgba(2, 6, 23, 0.8), 0 0 14px rgba(163, 90, 96, 0.16)',
      };

  return (
    <div
      className={`fixed inset-0 bg-[#020617]/78 z-[195] overflow-y-auto touch-pan-y p-4 flex flex-col items-center justify-center ${blurMd} animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
      onClick={onClose}
    >
      <div
        className={`m-auto max-w-sm w-full border rounded-3xl p-5 sm:p-6 text-center flex flex-col items-center max-h-[92dvh] overflow-y-auto touch-pan-y pointer-events-auto ${blurMd} [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
        style={modalStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-full h-40 sm:h-44 rounded-2xl border overflow-hidden relative mb-3 flex items-center justify-center"
          style={imageFrameStyle}
        >
          {result.success ? (
            result.itemType === 'DIE' ? (
              <CachedImage
                cacheKey={getDieImageCacheKey(result.itemName, result.itemId, result.itemRarity)}
                candidateUrls={getDieImageCandidateUrls(
                  result.itemName,
                  result.itemId,
                  result.itemRarity
                )}
                alt={result.itemName}
                className="w-full h-full object-contain filter drop-shadow-[0_0_20px_rgba(255,255,255,0.3)] transform scale-105"
              />
            ) : (
              <CachedImage
                cacheKey={`forge_res_orb_${result.itemId || result.itemName}`}
                candidateUrls={getOrbAllCandidateUrls(
                  result.itemName,
                  result.itemElement || 'Oscuro',
                  result.itemTemplateId || result.itemId
                )}
                alt={result.itemName}
                className="w-full h-full object-contain filter drop-shadow-[0_0_20px_rgba(168,85,247,0.4)] transform scale-105"
              />
            )
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <CachedImage
                cacheKey={`forge_fail_${result.itemType}`}
                candidateUrls={getForgeFailImageUrls(result.itemType === 'ORB' ? 'ORB' : 'DIE')}
                alt={result.title}
                className="w-full h-full object-contain filter drop-shadow-[0_0_25px_rgba(239,68,68,0.7)]"
              />
              <span className="text-5xl absolute -z-10 animate-bounce">{result.icon}</span>
            </div>
          )}
        </div>

        <span
          className="text-[10px] font-mono uppercase tracking-widest font-bold px-3 py-0.5 rounded-full mb-1 border"
          style={
            isSuccess
              ? {
                  backgroundColor: 'rgba(6, 12, 24, 0.88)',
                  borderColor: 'rgba(217, 168, 72, 0.34)',
                  color: GOLD_EYEBROW_COLOR,
                }
              : {
                  backgroundColor: 'rgba(42, 16, 22, 0.9)',
                  borderColor: 'rgba(163, 90, 96, 0.55)',
                  color: '#e8b8bc',
                }
          }
        >
          {result.success ? 'RANGO DE ARTÍFICE' : 'INESTABILIDAD MATERIAL'}
        </span>

        <h3
          className="text-lg sm:text-xl font-black font-serif tracking-widest mb-2 leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
          style={{ color: isSuccess ? GOLD_TITLE_COLOR : '#e6a8ad' }}
        >
          {result.title}
        </h3>

        <div
          className="w-full p-3.5 rounded-2xl border mb-3 text-center flex flex-col items-center gap-1 shadow-inner"
          style={GOLD_PANEL_INNER_STYLE}
        >
          <span className="font-serif font-black text-sm text-[#f3ecdc] leading-snug">
            {result.itemName}
          </span>
          {hasSeparateRarityLabel && dieRarityStyle && rarityLabelText ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-0.5 text-[11px] font-sans leading-tight">
              <span
                className="px-2 py-0.5 rounded-full font-serif font-bold text-[9.5px] border leading-none shrink-0"
                style={{
                  backgroundColor: dieRarityStyle.pillBg,
                  borderColor: dieRarityStyle.pillBorder,
                  color: dieRarityStyle.pillText,
                }}
              >
                {rarityLabelText}
              </span>
              {remainingDetailsText && (
                <span className="text-[#dfd2b8]">{remainingDetailsText}</span>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-[#dfd2b8] font-sans leading-tight">
              {result.itemDetails}
            </span>
          )}
          <p className="w-full text-[10px] text-[#e8dcc4]/90 font-serif italic mt-1 border-t border-[#d9a848]/22 pt-1.5 leading-snug">
            «{result.message}»
          </p>
        </div>

        <div
          className="w-full border rounded-xl px-3 py-2 mb-4 flex items-center justify-between gap-2 text-xs font-serif font-bold text-[#e8dcc4]"
          style={GOLD_PANEL_INNER_STYLE}
        >
          <span>Experiencia de Maestría:</span>
          <span
            className="font-mono font-bold text-right"
            style={{ color: GOLD_TITLE_COLOR }}
          >
            {result.expGained <= 0
              ? `NIVEL MÁXIMO (${MAX_FORGE_MASTERY_LEVEL}/${MAX_FORGE_MASTERY_LEVEL})`
              : isAtMaxMastery
              ? `+${result.expGained} EXP • ¡NIVEL MÁXIMO!`
              : `+${result.expGained} EXP`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            gameAudio.playCrispClick();
          }}
          className={`w-full py-2.5 px-6 rounded-xl font-serif font-black text-xs sm:text-sm tracking-[0.1em] uppercase transition-all duration-200 transform border ${
            isSuccess ? GOLD_PRIMARY_BTN_CLASS : GOLD_SECONDARY_BTN_CLASS
          }`}
        >
          {result.success ? 'RECOGER ARTÍCULO' : 'CONTINUAR'}
        </button>
      </div>
    </div>
  );
});
