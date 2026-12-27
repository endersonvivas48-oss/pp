import React from 'react';
import { getDieImageCandidateUrls, getDieImageCacheKey } from './diceImageMap';
import { getSpellImageCandidateUrls } from './spellImageMap';
import { DieData, Orb } from './types';
import {
  CATALOG_PURCHASABLE_DICE,
  CatalogPurchasableDie,
  CatalogSpell,
  RARIDADES,
} from './gameCatalogData';
import { OrbThumbnailProps } from './OrbThumbnail';
import { CachedImage } from './CachedImage';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import { GOLD_DISABLED_BTN_CLASS, GOLD_PRIMARY_BTN_CLASS } from './themeTokens';
import {
  formatOrbElementLabel,
  getDieRarityStyle,
  getOrbElementBadgeCss,
} from './gameVisualStyles';
import { LockIcon } from './UiIcons';

export const ShopBuyDicePanel: React.FC<{
  blurMd: string;
  GoldCoinIcon: React.FC<{ size?: number }>;
  onBuyDie: (die: CatalogPurchasableDie) => void;
}> = ({ blurMd, GoldCoinIcon, onBuyDie }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
    {CATALOG_PURCHASABLE_DICE.map((die) => {
      const candidateUrls = getDieImageCandidateUrls(die.name, die.key, die.rarity);
      return (
        <div
          key={die.key}
          className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_10px_28px_rgba(2,6,23,0.72)] hover:border-amber-300/80 hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_16px_rgba(212,154,58,0.18)] transition-all duration-200 group ${blurMd}`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.86)',
            borderColor: 'rgba(217, 168, 72, 0.4)',
          }}
        >
          <div>
            <div
              className="w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center"
              style={{ borderColor: 'rgba(217, 168, 72, 0.24)' }}
            >
              <CachedImage
                cacheKey={`shop_die_${die.key}`}
                candidateUrls={candidateUrls}
                alt={die.name}
                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              />
            </div>
            <div className="flex items-start justify-between gap-2 mb-1">
              <h5 className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] leading-snug">
                {die.name}
              </h5>
              <span
                className="text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border bg-[#050b18]/92 whitespace-nowrap shrink-0"
                style={{ borderColor: `${die.color}70`, color: die.color }}
              >
                {die.slots} {die.slots === 1 ? 'Ranura' : 'Ranuras'}
              </span>
            </div>
            <p className="text-[11px] text-[#e2d6be] font-sans leading-snug mb-2.5">{die.desc}</p>
          </div>
          <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
            <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
              <span>{die.price.toLocaleString('en-US')}</span>
              <GoldCoinIcon size={14} />
            </span>
            <button
              type="button"
              onClick={() => onBuyDie(die)}
              className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase border transition-all duration-200 ${GOLD_PRIMARY_BTN_CLASS}`}
            >
              Comprar
            </button>
          </div>
        </div>
      );
    })}
  </div>
);

export const ShopSellDicePanel: React.FC<{
  sellableDice: DieData[];
  sellingDieKeys: string[];
  blurMd: string;
  GoldCoinIcon: React.FC<{ size?: number }>;
  onSellDie: (die: DieData, dieSellKey: string, sellPrice: number) => void;
}> = ({ sellableDice, sellingDieKeys, blurMd, GoldCoinIcon, onSellDie }) => {
  if (sellableDice.length === 0) {
    return (
      <div
        className={`p-8 sm:p-10 rounded-2xl border border-dashed text-center space-y-2 ${blurMd}`}
        style={{
          backgroundColor: 'rgba(10, 16, 30, 0.84)',
          borderColor: 'rgba(217, 168, 72, 0.4)',
        }}
      >
        <h6 className="font-serif font-bold text-xs sm:text-sm text-[#f0c05a]">
          No tienes dados disponibles para vender
        </h6>
        <p className="text-[11px] text-[#d8ccb4]/90 max-w-lg mx-auto font-sans leading-relaxed">
          Los dados equipados en tu baraja activa están protegidos para el combate. Solo puedes
          vender dados que estén en la reserva.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
      {sellableDice.map((die, dIdx) => {
        const dieSellKey = die.id || `die::${dIdx}`;
        const isDieBeingSold = sellingDieKeys.includes(dieSellKey);
        const rarityName = die.rarity?.name || 'Normal';
        const candidateUrls = getDieImageCandidateUrls(die.name, die.id, rarityName);
        const baseSellPrice =
          rarityName === 'Legendario'
            ? 300
            : rarityName === 'Épico'
            ? 140
            : rarityName === 'Raro'
            ? 60
            : 15;
        const baseRaritySlots =
          rarityName === 'Legendario'
            ? RARIDADES.LEGENDARIO.slots
            : rarityName === 'Épico'
            ? RARIDADES.EPICO.slots
            : rarityName === 'Raro'
            ? RARIDADES.RARO.slots
            : RARIDADES.NORMAL.slots;
        const extraSlots = Math.max(0, (die.rarity?.slots || 0) - baseRaritySlots);
        const bonusHp = die.bonusHp || 0;
        const bonusAtk = die.bonusAtk || 0;
        const isForged = die.id?.startsWith('d_forge_');
        const catalystBonusGold =
          bonusHp * 25 + bonusAtk * 35 + extraSlots * 200 + (isForged ? 40 : 0);
        const sellPrice = baseSellPrice + catalystBonusGold;
        const rarityStyle = getDieRarityStyle(rarityName);

        return (
          <div
            key={dieSellKey}
            className={`p-3.5 rounded-2xl border flex flex-col justify-between transition-all duration-200 hover:border-amber-300/80 hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_16px_rgba(212,154,58,0.18)] group ${blurMd}`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: rarityStyle.sellCardBorder,
              boxShadow: rarityStyle.sellCardShadow,
            }}
          >
            <div>
              <div
                className="w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center"
                style={{ borderColor: 'rgba(217, 168, 72, 0.24)' }}
              >
                <CachedImage
                  cacheKey={getDieImageCacheKey(die.name, die.id, rarityName)}
                  candidateUrls={candidateUrls}
                  alt={die.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span
                  className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-mono font-bold bg-[#040a16]/90 text-[#e8dcc4] border leading-none shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.38)' }}
                >
                  En Reserva
                </span>
              </div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <h5
                  className="font-serif font-bold text-xs sm:text-sm leading-snug break-words"
                  style={{ color: rarityStyle.titleColor }}
                >
                  {die.name}
                </h5>
                <span
                  className="text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border whitespace-nowrap shrink-0 leading-tight"
                  style={{
                    backgroundColor: rarityStyle.pillBg,
                    borderColor: rarityStyle.pillBorder,
                    color: rarityStyle.pillText,
                  }}
                >
                  {rarityName}
                </span>
              </div>
              <p className="text-[11px] text-[#e2d6be] font-sans leading-snug mb-2">
                Ranuras: {die.rarity?.slots || 0} • Orbes engarzados:{' '}
                {die.attachedOrbs?.length || 0}
              </p>
              {(bonusHp > 0 || bonusAtk > 0 || extraSlots > 0) && (
                <div className="flex flex-wrap gap-1 mb-2">
                  {bonusHp > 0 && (
                    <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-[#0c211a]/90 text-emerald-300 border border-emerald-500/40 font-mono">
                      +{bonusHp} HP Forjado
                    </span>
                  )}
                  {bonusAtk > 0 && (
                    <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-[#2a1216]/90 text-rose-300 border border-rose-500/40 font-mono">
                      +{bonusAtk} ATK Forjado
                    </span>
                  )}
                  {extraSlots > 0 && (
                    <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-[#241a0a]/90 text-[#f3cc73] border border-amber-400/45 font-mono">
                      +{extraSlots} Ranura Extra
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
              <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
                <span>+{sellPrice.toLocaleString('en-US')}</span>
                <GoldCoinIcon size={14} />
              </span>
              <button
                type="button"
                disabled={isDieBeingSold}
                onClick={() => onSellDie(die, dieSellKey, sellPrice)}
                className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase border transition-all duration-200 ${
                  isDieBeingSold ? GOLD_DISABLED_BTN_CLASS : GOLD_PRIMARY_BTN_CLASS
                }`}
              >
                {isDieBeingSold ? 'Vendido' : 'Vender'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const ShopBuyOrbsPanel: React.FC<{
  ELEMENT_ORBS: Orb[];
  playerLevel: number;
  blurMd: string;
  OrbThumbnail: React.FC<OrbThumbnailProps>;
  GoldCoinIcon: React.FC<{ size?: number }>;
  onBuyOrb: (orb: Orb) => void;
}> = ({ ELEMENT_ORBS, playerLevel, blurMd, OrbThumbnail, GoldCoinIcon, onBuyOrb }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
    {ELEMENT_ORBS.map((orb) => {
      const isLevelLocked = Boolean(orb.minHeroLevel && playerLevel < orb.minHeroLevel);
      const effectsInfo = getOrbGameplayEffects(orb);
      const bonusHp = orb.bonusHp || 0;
      const bonusAtk = orb.bonusAtk || 0;
      return (
        <div
          key={orb.id}
          className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_10px_28px_rgba(2,6,23,0.72)] transition-all duration-200 group ${blurMd} ${
            isLevelLocked
              ? 'opacity-75'
              : 'hover:border-amber-300/80 hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_16px_rgba(212,154,58,0.18)]'
          }`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.86)',
            borderColor: isLevelLocked ? 'rgba(217, 168, 72, 0.22)' : 'rgba(217, 168, 72, 0.42)',
          }}
        >
          <div>
            <OrbThumbnail
              element={orb.element}
              name={orb.name}
              orbId={orb.templateId || orb.id}
              isLargeCard={true}
            />
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <span className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] truncate">
                {orb.name}
              </span>
              <span
                className="text-[10px] px-2.5 py-0.5 rounded-full font-serif font-bold border shrink-0 shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                style={getOrbElementBadgeCss(orb.element)}
              >
                {formatOrbElementLabel(orb.element)}
              </span>
            </div>
            {(bonusHp > 0 || bonusAtk > 0) && (
              <div className="flex items-center gap-3 text-[11px] font-mono font-bold mb-1.5">
                {bonusHp > 0 && <span className="text-emerald-300">+{bonusHp} HP</span>}
                {bonusAtk > 0 && <span className="text-rose-300">+{bonusAtk} ATK</span>}
              </div>
            )}
            <p className="text-[11px] text-[#e8dcc4] font-sans leading-snug mb-2">
              {effectsInfo.effectDescription}
            </p>
            <OrbEffectBadges orb={orb} compact className="mb-2" />
            {orb.minHeroLevel && orb.minHeroLevel > 1 && (
              <div
                className={`mb-2 text-[9.5px] font-mono font-bold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                  isLevelLocked
                    ? 'bg-[#191408]/92 text-[#f0c05a] border-amber-400/45'
                    : 'bg-[#081f1a]/90 text-emerald-300 border-emerald-500/45'
                }`}
              >
                {isLevelLocked ? <LockIcon className="w-3 h-3 text-[#f0c05a]" /> : <span>✓</span>}
                <span>Nivel Héroe: Nv. {orb.minHeroLevel}</span>
              </div>
            )}
          </div>
          <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
            <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
              <span>{orb.price.toLocaleString('en-US')}</span>
              <GoldCoinIcon size={14} />
            </span>
            <button
              type="button"
              aria-disabled={isLevelLocked}
              onClick={() => onBuyOrb(orb)}
              className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase transition-all duration-200 border ${
                isLevelLocked ? GOLD_DISABLED_BTN_CLASS : GOLD_PRIMARY_BTN_CLASS
              }`}
            >
              {isLevelLocked ? `Nv. ${orb.minHeroLevel} Requerido` : 'Comprar'}
            </button>
          </div>
        </div>
      );
    })}
  </div>
);

export const ShopSellOrbsPanel: React.FC<{
  orbBank: Orb[];
  sellingOrbKeys: string[];
  blurMd: string;
  OrbThumbnail: React.FC<OrbThumbnailProps>;
  GoldCoinIcon: React.FC<{ size?: number }>;
  onSellOrb: (orb: Orb, oIdx: number, sellKey: string, sellPrice: number) => void;
}> = ({ orbBank, sellingOrbKeys, blurMd, OrbThumbnail, GoldCoinIcon, onSellOrb }) => {
  if (orbBank.length === 0) {
    return (
      <div
        className={`p-8 sm:p-10 rounded-2xl border border-dashed text-center space-y-2 ${blurMd}`}
        style={{
          backgroundColor: 'rgba(10, 16, 30, 0.84)',
          borderColor: 'rgba(217, 168, 72, 0.4)',
        }}
      >
        <h6 className="font-serif font-bold text-xs sm:text-sm text-[#f0c05a]">
          No tienes orbes en tu inventario para vender
        </h6>
        <p className="text-[11px] text-[#d8ccb4]/90 max-w-lg mx-auto font-sans leading-relaxed">
          Solo puedes vender orbes que se encuentren en tu cofre libre del Taller. Los orbes
          engarzados en dados deben desengarzarse primero en el taller si deseas venderlos.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
      {orbBank.map((orb, oIdx) => {
        const sellPrice = Math.floor((orb.price || 100) * 0.6);
        const sellKey = orb.id || `orb::${oIdx}`;
        const isBeingSold = sellingOrbKeys.includes(sellKey);
        const effectsInfo = getOrbGameplayEffects(orb);
        return (
          <div
            key={sellKey}
            className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_10px_28px_rgba(2,6,23,0.72)] hover:border-amber-300/80 hover:shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_16px_rgba(212,154,58,0.18)] transition-all duration-200 group ${blurMd}`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: 'rgba(217, 168, 72, 0.42)',
            }}
          >
            <div>
              <OrbThumbnail
                element={orb.element}
                name={orb.name}
                orbId={orb.templateId || orb.id}
                isLargeCard={true}
              />
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] truncate">
                  {orb.name}
                </span>
                <span
                  className="text-[10px] px-2.5 py-0.5 rounded-full font-serif font-bold border shrink-0 shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                  style={getOrbElementBadgeCss(orb.element)}
                >
                  {formatOrbElementLabel(orb.element)}
                </span>
              </div>
              {((orb.bonusHp || 0) > 0 || (orb.bonusAtk || 0) > 0) && (
                <div className="flex items-center gap-3 text-[11px] font-mono font-bold mb-1.5">
                  {(orb.bonusHp || 0) > 0 && (
                    <span className="text-emerald-300">+{orb.bonusHp} HP</span>
                  )}
                  {(orb.bonusAtk || 0) > 0 && (
                    <span className="text-rose-300">+{orb.bonusAtk} ATK</span>
                  )}
                </div>
              )}
              <p className="text-[11px] text-[#e8dcc4] font-sans leading-snug mb-2">
                {effectsInfo.effectDescription}
              </p>
              <OrbEffectBadges orb={orb} compact className="mb-2" />
            </div>
            <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
              <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
                <span>+{sellPrice.toLocaleString('en-US')}</span>
                <GoldCoinIcon size={14} />
              </span>
              <button
                type="button"
                disabled={isBeingSold}
                onClick={() => onSellOrb(orb, oIdx, sellKey, sellPrice)}
                className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase border transition-all duration-200 ${
                  isBeingSold ? GOLD_DISABLED_BTN_CLASS : GOLD_PRIMARY_BTN_CLASS
                }`}
              >
                {isBeingSold ? 'Vendido' : 'Vender'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const ShopBuySpellsPanel: React.FC<{
  GRIMOIRE_SPELLS: Record<string, CatalogSpell>;
  unlockedSpells: string[];
  maxSpellSlots: number;
  playerLevel: number;
  blurMd: string;
  MAIN_CDN_BASE: string;
  MAIN_RAW_BASE: string;
  GoldCoinIcon: React.FC<{ size?: number }>;
  onBuySpellSlot: () => void;
  onLearnSpell: (sp: CatalogSpell) => void;
}> = ({
  GRIMOIRE_SPELLS,
  unlockedSpells,
  maxSpellSlots,
  playerLevel,
  blurMd,
  MAIN_CDN_BASE,
  MAIN_RAW_BASE,
  GoldCoinIcon,
  onBuySpellSlot,
  onLearnSpell,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
    <div
      className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_12px_30px_rgba(2,6,23,0.82),0_0_18px_rgba(212,154,58,0.16)] group ${blurMd}`}
      style={{
        backgroundColor: 'rgba(10, 16, 30, 0.86)',
        borderColor: 'rgba(230, 184, 92, 0.62)',
      }}
    >
      <div>
        <div
          className="w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center"
          style={{ borderColor: 'rgba(217, 168, 72, 0.35)' }}
        >
          <CachedImage
            cacheKey="ranura_hechizo"
            candidateUrls={[
              `${MAIN_CDN_BASE}/ranura_hechizo.webp`,
              `${MAIN_RAW_BASE}/ranura_hechizo.webp`,
            ]}
            alt="Ranura de Hechizo"
            className="w-full h-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)] group-hover:scale-105 transition duration-300"
          />
          <span
            className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border bg-[#040a16]/90 text-[#f0c05a]"
            style={{ borderColor: 'rgba(217, 168, 72, 0.55)' }}
          >
            {maxSpellSlots}/4 Ranuras
          </span>
        </div>
        <h5 className="font-serif font-black text-xs sm:text-sm text-[#f0c05a] mb-1">
          Ranura de Hechizo
        </h5>
        <p className="text-[11px] text-[#e2d6be] font-sans leading-snug mb-2.5">
          Amplía el límite de tu Grimorio para equipar un conjuro táctico adicional en batalla (hasta
          4 ranuras completas).
        </p>
      </div>

      <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
        <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
          <span>250</span>
          <GoldCoinIcon size={14} />
        </span>

        <button
          type="button"
          aria-disabled={maxSpellSlots >= 4}
          onClick={onBuySpellSlot}
          className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase transition-all duration-200 border ${
            maxSpellSlots >= 4 ? GOLD_DISABLED_BTN_CLASS : GOLD_PRIMARY_BTN_CLASS
          }`}
        >
          {maxSpellSlots >= 4 ? 'Máximo' : 'Desbloquear'}
        </button>
      </div>
    </div>

    {(Object.values(GRIMOIRE_SPELLS) as CatalogSpell[]).map((sp) => {
      const isUnlocked = unlockedSpells.includes(sp.id);
      const requiredLevel = sp.minHeroLevel ?? (sp.category === 'Avanzado' ? 10 : 1);
      const isLevelLocked = playerLevel < requiredLevel;
      const candidateUrls = getSpellImageCandidateUrls(sp.id, sp.name);

      return (
        <div
          key={sp.id}
          className={`p-3.5 rounded-2xl border flex flex-col justify-between shadow-[0_10px_28px_rgba(2,6,23,0.72)] hover:border-amber-300/80 transition-all duration-200 group ${blurMd}`}
          style={{
            backgroundColor: 'rgba(10, 16, 30, 0.86)',
            borderColor: 'rgba(217, 168, 72, 0.4)',
          }}
        >
          <div>
            <div
              className="w-full h-32 rounded-xl bg-[#050b18]/90 border overflow-hidden relative mb-2.5 flex items-center justify-center"
              style={{ borderColor: 'rgba(217, 168, 72, 0.24)' }}
            >
              <CachedImage
                cacheKey={`shop_spell_${sp.id}`}
                candidateUrls={candidateUrls}
                alt={sp.name}
                className="w-full h-full object-contain filter drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)] group-hover:scale-105 transition duration-300"
              />
              <span
                className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border bg-[#040a16]/90 whitespace-nowrap"
                style={{ borderColor: `${sp.color}70`, color: sp.color }}
              >
                {sp.category}
                {requiredLevel > 1 ? ` • Nv. ${requiredLevel}+` : ''} • {sp.cost}M
              </span>
            </div>
            <h5 className="font-serif font-bold text-xs sm:text-sm text-[#fffaf0] mb-1">
              {sp.name}
            </h5>
            <p className="text-[11px] text-[#e2d6be] font-sans leading-snug mb-2.5">{sp.desc}</p>
          </div>
          <div className="pt-2.5 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs font-serif font-bold mt-auto">
            <span className="text-[#f0c05a] font-mono flex items-center gap-1.5">
              <span>{sp.price.toLocaleString('en-US')}</span>
              <GoldCoinIcon size={14} />
            </span>
            {isUnlocked ? (
              <span className="text-emerald-300 text-[10.5px] font-serif font-bold">
                Ya Adquirido
              </span>
            ) : (
              <button
                type="button"
                aria-disabled={isLevelLocked}
                onClick={() => onLearnSpell(sp)}
                className={`py-1.5 px-4 rounded-xl font-serif font-black text-[10.5px] tracking-[0.08em] uppercase transition-all duration-200 border ${
                  isLevelLocked ? GOLD_DISABLED_BTN_CLASS : GOLD_PRIMARY_BTN_CLASS
                }`}
              >
                {isLevelLocked ? `Nv. ${requiredLevel} Requerido` : 'Aprender'}
              </button>
            )}
          </div>
        </div>
      );
    })}
  </div>
);
