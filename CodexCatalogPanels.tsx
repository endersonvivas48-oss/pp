import React from 'react';
import { gameAudio } from './utils';
import { getDieImageCandidateUrls, getDieImageCacheKey } from './diceImageMap';
import { getOrbAllCandidateUrls } from './irvbeOrbImages';
import { OrbThumbnail } from './OrbThumbnail';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import { getGladiatorPortraitUrls } from './gladiatorImageMap';
import { getSpellImageCandidateUrls } from './spellImageMap';
import { DieData, Orb } from './types';
import { AlleyOpponent, TournamentContender } from './campaignData';
import { CachedImage } from './CachedImage';
import {
  GOLD_BOX_SOLID_STYLE,
  GOLD_BOX_STYLE,
  GOLD_CARD_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_TITLE_COLOR,
  MenuHeader,
} from './MenuShell';
import {
  formatOrbElementLabel,
  getDieRarityStyle,
  getOrbElementStyle,
} from './gameVisualStyles';
import { SearchIcon } from './UiIcons';
import {
  MAIN_RAW as MAIN_RAW_BASE,
  MAIN_CDN as MAIN_CDN_BASE,
} from './assetSources';
import {
  CATALOG_ASCENDED_TITANS,
  CATALOG_CREATURES_J1,
  CATALOG_CREATURES_J2,
  CATALOG_PURCHASABLE_DICE,
} from './gameCatalogData';
import { CODEX_SPELLS_LIST, CodexTabId, InspectedCodexItem } from './useCodexData';

export const CodexCreaturesPanel: React.FC<{
  faction: 'j1' | 'j2';
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ faction, onInspect }) => {
  const isJ1 = faction === 'j1';
  const list = isJ1 ? CATALOG_CREATURES_J1 : CATALOG_CREATURES_J2;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4 items-stretch">
      {list.map((c) => {
        const candidateUrls = isJ1
          ? [
              `${MAIN_CDN_BASE}/${c.id}.webp`,
              `${MAIN_RAW_BASE}/${c.id}.webp`,
            ]
          : c.candidateUrls || [
              `${MAIN_CDN_BASE}/${c.id.replace('j2_', '')}.webp`,
              `${MAIN_RAW_BASE}/${c.id.replace('j2_', '')}.webp`,
            ];
        const rangoLabel = c.rango === 'Pieza Maestro' ? 'Pieza Maestra' : c.rango;
        const levelBadge = `Nv. ${c.nivel} [${rangoLabel}]`;
        return (
          <div
            key={c.id}
            onClick={() => {
              onInspect({
                title: c.nombre,
                sub: levelBadge,
                desc: c.desc,
                color: isJ1 ? '#f0c05a' : c.color,
                imgUrl: candidateUrls[0],
                candidateUrls,
                stats: [
                  { label: 'Vida', value: `${c.hp} HP`, color: '#6ee7b7' },
                  { label: 'Ataque', value: `${c.atk} ATK`, color: '#fda4af' },
                  {
                    label: 'Movimiento',
                    value: `${c.mov} MOV`,
                    color: isJ1 ? '#f0c05a' : '#fda4af',
                  },
                ],
              });
              gameAudio.playCrispClick();
            }}
            className={`group p-3 sm:p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col h-full ${
              isJ1
                ? 'hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)]'
                : 'border-rose-500/45 hover:border-rose-400/80 shadow-lg'
            }`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: isJ1 ? 'rgba(217, 168, 72, 0.42)' : undefined,
              boxShadow: isJ1
                ? '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)'
                : undefined,
            }}
          >
            <div
              className="w-full h-40 sm:h-44 rounded-xl bg-[#050b18]/92 border overflow-hidden mb-2.5 relative flex items-center justify-center shrink-0"
              style={{
                borderColor: isJ1 ? 'rgba(217, 168, 72, 0.28)' : 'rgba(244, 63, 94, 0.28)',
              }}
            >
              <CachedImage
                cacheKey={`codex_${faction}_${c.id}`}
                candidateUrls={candidateUrls}
                alt={c.nombre}
                className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="flex items-start justify-between gap-2 mb-1.5">
              <span
                className={`font-serif font-bold text-xs sm:text-[13px] leading-snug transition-colors ${
                  isJ1 ? 'text-[#f8f0df] group-hover:text-[#f0c05a]' : 'text-white'
                }`}
              >
                {c.nombre}
              </span>
              <span
                className={`text-[9.5px] px-2 py-0.5 rounded-full font-mono font-bold border whitespace-nowrap shrink-0 leading-tight ${
                  isJ1
                    ? 'bg-[#050b18]/92 text-[#e8d6ae]'
                    : 'bg-[#1a0a10]/90 text-rose-300 border-rose-500/40'
                }`}
                style={isJ1 ? { borderColor: 'rgba(217, 168, 72, 0.45)' } : undefined}
              >
                {levelBadge}
              </span>
            </div>

            <p
              className={`text-[10.5px] sm:text-[11px] font-sans mb-3 leading-relaxed flex-1 ${
                isJ1 ? 'text-[#dfd2b8]' : 'text-slate-300'
              }`}
            >
              {c.desc}
            </p>

            <div
              className="mt-auto flex items-center justify-between text-[11px] sm:text-xs font-mono font-bold pt-2 border-t"
              style={{
                borderColor: isJ1 ? 'rgba(217, 168, 72, 0.22)' : 'rgba(148, 163, 184, 0.2)',
              }}
            >
              <span className={isJ1 ? 'text-emerald-300/95' : 'text-emerald-400'}>{c.hp} HP</span>
              <span className={isJ1 ? 'text-rose-300/95' : 'text-rose-400'}>{c.atk} ATK</span>
              <span className={isJ1 ? 'text-[#f0c05a]' : 'text-rose-300'}>{c.mov} MOV</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const CodexTitansPanel: React.FC<{
  blurMd: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ blurMd, onInspect }) => (
  <div className="w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4 items-stretch">
    {CATALOG_ASCENDED_TITANS.map((titan) => {
      const candidateUrls = [
        titan.imgUrl,
        `${MAIN_RAW_BASE}/asc${titan.id}.webp`,
      ];
      const elemStyle = getOrbElementStyle(titan.element);
      return (
        <div
          key={titan.id}
          onClick={() => {
            onInspect({
              title: titan.name,
              sub: `Titán Ascendido • ${titan.element}`,
              desc: `${titan.desc} ${titan.habilidad}`,
              color: '#f0c05a',
              imgUrl: candidateUrls[0],
              candidateUrls,
              stats: [
                { label: 'Salud', value: `${titan.hp} HP`, color: '#a8c29e' },
                { label: 'Ataque', value: `${titan.atk} ATK`, color: '#e2a39e' },
                { label: 'Elemento', value: titan.element, color: elemStyle.text },
              ],
            });
            gameAudio.playCrispClick();
          }}
          className={`rounded-2xl p-3 sm:p-3.5 border flex flex-col h-full transition-all duration-200 cursor-pointer group hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)] ${blurMd}`}
          style={GOLD_CARD_STYLE}
        >
          <div className="flex flex-col flex-1">
            <div
              className="w-full h-40 sm:h-44 rounded-xl overflow-hidden bg-[#050b18]/92 border relative mb-2.5 flex items-center justify-center shrink-0"
              style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
            >
              <CachedImage
                cacheKey={`codex_titan_${titan.id}`}
                candidateUrls={candidateUrls}
                alt={titan.name}
                className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] leading-snug transition-colors">
                {titan.name}
              </span>
              <span
                className="text-[9.5px] sm:text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border whitespace-nowrap shrink-0 leading-tight"
                style={{
                  backgroundColor: elemStyle.bg,
                  borderColor: elemStyle.border,
                  color: elemStyle.text,
                }}
              >
                {titan.element}
              </span>
            </div>

            <div
              className="p-2.5 rounded-xl text-[#efe2c4] font-sans text-[10.5px] sm:text-[11px] leading-relaxed mb-3 flex-1 border"
              style={{
                backgroundColor: 'rgba(6, 13, 28, 0.82)',
                borderColor: 'rgba(217, 168, 72, 0.26)',
              }}
            >
              {titan.habilidad}
            </div>
          </div>

          <div
            className="mt-auto flex items-center justify-between text-[11px] sm:text-xs pt-2 border-t font-mono font-bold"
            style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
          >
            <span className="text-[#b8cda8]">{titan.hp} HP</span>
            <span className="text-[#e2a39e]">{titan.atk} ATK</span>
            <span className="inline-flex items-center gap-1 font-serif font-bold text-[10.5px] text-[#d8c18b] group-hover:text-[#f5d27b] transition-colors">
              <SearchIcon className="w-3 h-3" />
              <span>Detalle</span>
            </span>
          </div>
        </div>
      );
    })}
  </div>
);

function getBestiaryArchetypeStyle(archetype: string): {
  bg: string;
  border: string;
  text: string;
} {
  const key = archetype.toLowerCase();
  if (key.includes('asesino') || key.includes('sombr')) {
    return {
      bg: 'rgba(42, 16, 22, 0.92)',
      border: 'rgba(176, 86, 98, 0.56)',
      text: '#e6a8ae',
    };
  }
  if (key.includes('baluarte') || key.includes('placas')) {
    return {
      bg: 'rgba(30, 26, 22, 0.92)',
      border: 'rgba(168, 146, 114, 0.52)',
      text: '#dcd0bc',
    };
  }
  if (key.includes('escarcha') || key.includes('mago')) {
    return {
      bg: 'rgba(12, 26, 40, 0.92)',
      border: 'rgba(102, 152, 186, 0.55)',
      text: '#a5cbe3',
    };
  }
  if (key.includes('trampa')) {
    return {
      bg: 'rgba(38, 26, 12, 0.92)',
      border: 'rgba(196, 148, 72, 0.55)',
      text: '#e8c688',
    };
  }
  return {
    bg: 'rgba(18, 24, 38, 0.92)',
    border: 'rgba(180, 160, 120, 0.45)',
    text: '#e2d6be',
  };
}

export const CodexBestiaryPanel: React.FC<{
  defeatedAlley: AlleyOpponent[];
  defeatedTournament: TournamentContender[];
  blurMd: string;
  blurSm: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ defeatedAlley, defeatedTournament, blurMd, blurSm, onInspect }) => (
  <div className="w-full space-y-4">
    <div
      className={`p-3 bg-black/80 rounded-2xl border border-red-500/40 ${blurMd} flex items-center justify-between`}
    >
      <div>
        <h5 className="font-serif font-bold text-xs sm:text-sm text-red-300">
          RIVALES Y GLADIADORES VENCIDOS
        </h5>
        <p className="text-[11px] text-slate-300 font-sans">
          Expedientes de los contrincantes derrotados en la Callejuela y en el Torneo.
        </p>
      </div>
      <span className="text-xs font-mono font-bold text-red-400 bg-red-950/60 px-3 py-1 rounded-full border border-red-500/40">
        {defeatedAlley.length + defeatedTournament.length} DERROTADOS
      </span>
    </div>

    {defeatedAlley.length === 0 && defeatedTournament.length === 0 ? (
      <div
        className={`p-8 bg-black/75 rounded-2xl border border-dashed border-red-500/40 text-center space-y-2 ${blurMd}`}
      >
        <h6 className="font-serif font-bold text-xs sm:text-red-200">
          Aún no has derrotado a ningún rival
        </h6>
        <p className="text-[11px] text-slate-400 font-sans">
          Vence a los duelistas en las Callejuelas o conquista rondas de la Gran Arena para
          registrar sus fichas.
        </p>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
        {defeatedAlley.map((opp) => {
          const portraits = getGladiatorPortraitUrls(opp.id, opp.name);
          const roleStyle = getBestiaryArchetypeStyle(opp.archetype);
          return (
            <div
              key={opp.id}
              onClick={() => {
                onInspect({
                  title: opp.name,
                  sub: `${opp.title} • [${opp.archetype}]`,
                  desc: `${opp.description} Mazo: ${opp.deckTheme}. Recompensa de victoria: +${opp.rewards.gold} Oro.`,
                  color: '#f0c05a',
                  imgUrl: portraits[0] || '',
                  candidateUrls: portraits,
                  stats: [
                    { label: 'Vida', value: `${opp.masterHp} HP`, color: '#b8cda8' },
                    { label: 'Ataque', value: `${opp.masterAtk} ATK`, color: '#e2a39e' },
                    { label: 'Estado', value: '✓ Vencido', color: '#f0c05a' },
                  ],
                });
                gameAudio.playCrispClick();
              }}
              className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col h-full transition-all duration-200 group hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)] ${blurMd} cursor-pointer`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.86)',
                borderColor: 'rgba(217, 168, 72, 0.42)',
                boxShadow:
                  '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
              }}
            >
              <div className="flex flex-col flex-1">
                <div
                  className="w-full h-36 rounded-xl bg-[#050b18]/92 border overflow-hidden relative mb-2.5 flex items-center justify-center shrink-0"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
                >
                  <CachedImage
                    cacheKey={`gladiator_portrait_${opp.id}`}
                    candidateUrls={portraits}
                    alt={opp.name}
                    className="w-full h-full object-cover object-top filter brightness-95 group-hover:scale-105 transition duration-300"
                  />
                  <span
                    className={`absolute top-1.5 right-1.5 text-[9px] font-mono px-2 py-0.5 rounded-full font-bold border leading-tight ${blurSm}`}
                    style={{
                      backgroundColor: 'rgba(15, 34, 24, 0.94)',
                      borderColor: 'rgba(142, 158, 102, 0.58)',
                      color: '#f2ead7',
                    }}
                  >
                    ✓ DERROTADO
                  </span>
                </div>

                <h5 className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] transition-colors leading-snug mb-1">
                  {opp.name}
                </h5>

                <div className="mb-2">
                  <span
                    className="inline-flex items-center text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border whitespace-nowrap leading-tight"
                    style={{
                      backgroundColor: roleStyle.bg,
                      borderColor: roleStyle.border,
                      color: roleStyle.text,
                    }}
                  >
                    {opp.archetype}
                  </span>
                </div>

                <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-2.5 flex-1">
                  {opp.description}
                </p>
              </div>

              <div
                className="mt-auto pt-2 border-t flex items-center justify-between text-[11px] sm:text-xs font-mono font-bold"
                style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
              >
                <span className="text-[#b8cda8]">{opp.masterHp} HP</span>
                <span className="text-[#e2a39e]">{opp.masterAtk} ATK</span>
                <span className="text-[#f0c05a] text-[10.5px]">+{opp.rewards.gold} Oro</span>
              </div>
            </div>
          );
        })}

        {defeatedTournament.map((contender) => {
          const portraits = getGladiatorPortraitUrls(contender.id, contender.name);
          return (
            <div
              key={contender.id}
              onClick={() => {
                onInspect({
                  title: contender.name,
                  sub: `${contender.title} • ${contender.difficulty}`,
                  desc: `${contender.lore} ${contender.quote} Aura: ${contender.specialAura}.`,
                  color: '#f0c05a',
                  imgUrl: portraits[0] || '',
                  candidateUrls: portraits,
                  stats: [
                    { label: 'Vida', value: `${contender.masterHp} HP`, color: '#b8cda8' },
                    { label: 'Ataque', value: `${contender.masterAtk} ATK`, color: '#e2a39e' },
                    {
                      label: 'Fase',
                      value: `Ronda ${contender.phaseRound}/3`,
                      color: '#f0c05a',
                    },
                  ],
                });
                gameAudio.playCrispClick();
              }}
              className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col h-full transition-all duration-200 group hover:border-[#f5d27b] hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_20px_rgba(218,162,64,0.24)] ${blurMd} cursor-pointer`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.86)',
                borderColor: 'rgba(230, 184, 92, 0.6)',
                boxShadow:
                  '0 10px 28px rgba(2, 6, 23, 0.78), inset 0 1px 0 rgba(251, 191, 36, 0.12)',
              }}
            >
              <div className="flex flex-col flex-1">
                <div
                  className="w-full h-36 rounded-xl bg-[#050b18]/92 border overflow-hidden relative mb-2.5 flex items-center justify-center shrink-0"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.34)' }}
                >
                  <CachedImage
                    cacheKey={`gladiator_portrait_${contender.id}`}
                    candidateUrls={portraits}
                    alt={contender.name}
                    className="w-full h-full object-cover object-top filter brightness-100 group-hover:scale-105 transition duration-300"
                  />
                  <span
                    className={`absolute top-1.5 right-1.5 text-[9px] font-mono px-2 py-0.5 rounded-full font-bold border leading-tight ${blurSm}`}
                    style={{
                      backgroundColor: 'rgba(38, 28, 10, 0.94)',
                      borderColor: 'rgba(230, 184, 92, 0.68)',
                      color: '#f5d27b',
                    }}
                  >
                    👑 DESTRONADO
                  </span>
                </div>

                <h5 className="font-serif font-bold text-xs sm:text-sm text-[#f5d27b] group-hover:text-amber-200 transition-colors leading-snug mb-1">
                  {contender.name}
                </h5>

                <div className="mb-2">
                  <span
                    className="inline-flex items-center text-[9.5px] px-2 py-0.5 rounded-full font-mono font-bold border whitespace-nowrap leading-tight"
                    style={{
                      backgroundColor: 'rgba(32, 24, 12, 0.92)',
                      borderColor: 'rgba(217, 168, 72, 0.45)',
                      color: '#e8c675',
                    }}
                  >
                    Ronda {contender.phaseRound}/3
                  </span>
                </div>

                <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-2.5 flex-1">
                  {contender.lore}
                </p>
              </div>

              <div
                className="mt-auto pt-2 border-t flex items-center justify-between text-[11px] sm:text-xs font-mono font-bold"
                style={{ borderColor: 'rgba(217, 168, 72, 0.24)' }}
              >
                <span className="text-[#b8cda8]">{contender.masterHp} HP</span>
                <span className="text-[#e2a39e]">{contender.masterAtk} ATK</span>
                <span className="text-[#e8d6ae] text-[10px]">{contender.difficulty}</span>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const CodexBasicDicePanel: React.FC<{
  blurMd: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ blurMd, onInspect }) => (
  <div className="w-full">
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 mb-4 items-stretch">
      {CATALOG_PURCHASABLE_DICE.map((dieItem) => {
        const candidateUrls = getDieImageCandidateUrls(dieItem.name, dieItem.key, dieItem.rarity);
        const rarityStyle = getDieRarityStyle(dieItem.rarity);
        const { cubeBg, dotColor } = rarityStyle;

        return (
          <div
            key={dieItem.key}
            onClick={() => {
              onInspect({
                title: dieItem.name,
                sub: `Dado Comprable • [${dieItem.rarity}] (${dieItem.slots} ${
                  dieItem.slots === 1 ? 'Ranura' : 'Ranuras'
                })`,
                desc: `${dieItem.desc} Disponible para su adquisición en el Bazar de Salomón por ${dieItem.price.toLocaleString(
                  'en-US'
                )} Monedas de Oro.`,
                color: '#f0c05a',
                imgUrl: candidateUrls[0] || '',
                candidateUrls,
                stats: [
                  { label: 'Rareza', value: dieItem.rarity, color: rarityStyle.pillText },
                  {
                    label: 'Ranuras Orbe',
                    value: `${dieItem.slots} ${dieItem.slots === 1 ? 'Ranura' : 'Ranuras'}`,
                    color: '#f0c05a',
                  },
                  {
                    label: 'Precio Tienda',
                    value: `${dieItem.price.toLocaleString('en-US')} Oro`,
                    color: '#e8d6ae',
                  },
                ],
              });
              gameAudio.playCrispClick();
            }}
            className={`relative overflow-hidden p-3.5 rounded-2xl border flex flex-col h-full group ${blurMd} cursor-pointer transition-all duration-200 hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)]`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: rarityStyle.cardBorder,
              boxShadow:
                '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
            }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{ background: rarityStyle.topTint }}
            />

            <div className="relative z-10 flex flex-col flex-1">
              <div
                className="w-full h-32 rounded-xl bg-[#050b18]/92 border overflow-hidden relative mb-2.5 flex items-center justify-center p-2 shrink-0"
                style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
              >
                <CachedImage
                  cacheKey={`codex_die_basic_${dieItem.key}`}
                  candidateUrls={candidateUrls}
                  alt={dieItem.name}
                  className="w-full h-full object-contain filter drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform duration-300 relative z-10"
                />
                <div
                  className={`absolute inset-0 flex items-center justify-center ${cubeBg} -z-0 rounded-lg p-1 opacity-15`}
                >
                  <svg viewBox="0 0 100 100" className="w-16 h-16 block">
                    <circle cx="50" cy="50" r="10" fill={dotColor} />
                  </svg>
                </div>
                <span
                  className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-mono font-bold bg-[#040a16]/90 border text-[#f0c05a] z-20 leading-tight shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.48)' }}
                >
                  {dieItem.price.toLocaleString('en-US')} Oro
                </span>
              </div>

              <h5 className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] transition-colors leading-snug mb-1">
                {dieItem.name}
              </h5>

              <div className="mb-2">
                <span
                  className="inline-flex items-center text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border whitespace-nowrap leading-tight"
                  style={{
                    backgroundColor: rarityStyle.pillBg,
                    borderColor: rarityStyle.pillBorder,
                    color: rarityStyle.pillText,
                  }}
                >
                  {dieItem.rarity}
                </span>
              </div>

              <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-3 flex-1">
                {dieItem.desc}
              </p>
            </div>

            <div
              className="relative z-10 mt-auto pt-2 border-t flex items-center justify-between gap-2 text-[10.5px] font-serif font-bold"
              style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
            >
              <span className="text-[#d8ccb4]/90 truncate">Bazar de Salomón</span>
              <span className="inline-flex items-center gap-1 text-[#d8c18b] group-hover:text-[#f5d27b] transition-colors shrink-0">
                <SearchIcon className="w-3 h-3" />
                <span>Detalle</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

export const CodexSpecialDicePanel: React.FC<{
  specialAcquiredDiceList: DieData[];
  blurMd: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ specialAcquiredDiceList, blurMd, onInspect }) => (
  <div className="w-full">
    {specialAcquiredDiceList.length === 0 ? (
      <div
        className={`p-8 sm:p-12 rounded-2xl border border-dashed text-center space-y-2.5 ${blurMd}`}
        style={GOLD_CARD_STYLE}
      >
        <h6 className="font-serif font-black text-sm sm:text-base text-[#f0c05a]">
          Aún no has adquirido dados especiales
        </h6>
        <p className="text-xs text-[#dfd2b8] font-sans max-w-md mx-auto leading-relaxed">
          Los dados especiales con orbes engarzados, recetas forjadas en el Taller de Vulkan o
          reliquias únicas de Campaña aparecerán aquí{' '}
          <strong className="text-[#f8f0df]">a medida que los vayas forjando o desbloqueando</strong>.
        </p>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4 items-stretch">
        {specialAcquiredDiceList.map((die) => {
          const rarityName = die.rarity?.name || 'Especial';
          const slotCount = die.rarity?.slots || 1;
          const slotLabel = slotCount === 1 ? 'Ranura' : 'Ranuras';
          const candidateUrls = getDieImageCandidateUrls(die.name, die.id, die.rarity?.name);
          const attachedCount = die.attachedOrbs?.length || 0;
          const rarityStyle = getDieRarityStyle(die.rarity?.name);
          const { cubeBg, dotColor } = rarityStyle;

          return (
            <div
              key={die.id || die.name}
              onClick={() => {
                onInspect({
                  title: die.name,
                  sub: `Dado Especial • [${rarityName}] (${slotCount} ${slotLabel})`,
                  desc: `Artefacto especial en tu poder. Ranuras: ${slotCount} | Orbes engarzados: ${attachedCount}.`,
                  color: '#f0c05a',
                  imgUrl: candidateUrls[0] || '',
                  candidateUrls,
                  stats: [
                    { label: 'Rareza', value: rarityName, color: rarityStyle.pillText },
                    {
                      label: 'Ranuras Orbe',
                      value: `${slotCount} ${slotLabel}`,
                      color: '#f0c05a',
                    },
                    {
                      label: 'Engarzados',
                      value: `${attachedCount} ${attachedCount === 1 ? 'Activo' : 'Activos'}`,
                      color: '#e8d6ae',
                    },
                  ],
                });
                gameAudio.playCrispClick();
              }}
              className={`relative overflow-hidden p-3.5 rounded-2xl border flex flex-col h-full group ${blurMd} cursor-pointer transition-all duration-200 hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)]`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.86)',
                borderColor: rarityStyle.cardBorder,
                boxShadow:
                  '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
              }}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{ background: rarityStyle.topTint }}
              />

              <div className="relative z-10 flex flex-col flex-1">
                <div
                  className="w-full h-32 rounded-xl bg-[#050b18]/92 border overflow-hidden relative mb-2.5 flex items-center justify-center p-2 shrink-0"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
                >
                  <CachedImage
                    cacheKey={getDieImageCacheKey(die.name, die.id, die.rarity?.name)}
                    candidateUrls={candidateUrls}
                    alt={die.name}
                    className="w-full h-full object-contain filter drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform duration-300 relative z-10"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center ${cubeBg} -z-0 rounded-lg p-1 opacity-15`}
                  >
                    <svg viewBox="0 0 100 100" className="w-16 h-16 block">
                      <circle cx="50" cy="50" r="10" fill={dotColor} />
                    </svg>
                  </div>
                  <span
                    className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-serif font-bold border z-20 whitespace-nowrap leading-tight shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
                    style={{
                      backgroundColor: rarityStyle.pillBg,
                      borderColor: rarityStyle.pillBorder,
                      color: rarityStyle.pillText,
                    }}
                  >
                    {rarityName}
                  </span>
                </div>

                <h5 className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] transition-colors leading-snug mb-1.5">
                  {die.name}
                </h5>

                <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-3 flex-1">
                  Ranuras: {slotCount} • Orbes Engarzados: {attachedCount}
                </p>
              </div>

              <div
                className="relative z-10 mt-auto pt-2 border-t flex items-center justify-between gap-2 text-[10.5px] font-serif font-bold"
                style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
              >
                <span className={die.enMazo ? 'text-[#e8d6ae] truncate' : 'text-[#d8ccb4]/85 truncate'}>
                  {die.enMazo ? 'En Mazo de Batalla' : 'Reserva de Dados'}
                </span>
                <span className="inline-flex items-center gap-1 text-[#d8c18b] group-hover:text-[#f5d27b] transition-colors shrink-0">
                  <SearchIcon className="w-3 h-3" />
                  <span>Detalle</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const CodexOrbsPanel: React.FC<{
  consolidatedOrbs: Array<{ orb: Orb; equippedIn: string[] }>;
  blurMd: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ consolidatedOrbs, blurMd, onInspect }) => (
  <div className="w-full">
    {consolidatedOrbs.length === 0 ? (
      <div
        className={`p-8 rounded-2xl border border-dashed text-center space-y-2 ${blurMd}`}
        style={GOLD_CARD_STYLE}
      >
        <h6 className="font-serif font-bold text-xs sm:text-sm text-[#f0c05a]">
          Aún no has descubierto ningún orbe elemental
        </h6>
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch mb-4">
        {consolidatedOrbs.map(({ orb, equippedIn }) => {
          const candidateUrls = getOrbAllCandidateUrls(
            orb.name,
            orb.element,
            orb.templateId || orb.id
          );
          const effectsInfo = getOrbGameplayEffects(orb);
          const elementLabel = formatOrbElementLabel(orb.element);
          const elemStyle = getOrbElementStyle(elementLabel);
          const bonusHp = orb.bonusHp || 0;
          const bonusAtk = orb.bonusAtk || 0;
          const inspectStats: Array<{ label: string; value: string; color: string }> = [
            { label: 'Elemento', value: elementLabel, color: elemStyle.text },
          ];
          if (bonusHp > 0) {
            inspectStats.push({ label: 'Bono Vida', value: `+${bonusHp} HP`, color: '#b8cda8' });
          }
          if (bonusAtk > 0) {
            inspectStats.push({ label: 'Bono Daño', value: `+${bonusAtk} ATK`, color: '#e2a39e' });
          }

          return (
            <div
              key={orb.name}
              onClick={() => {
                onInspect({
                  title: orb.name,
                  sub: `Elemento: ${elementLabel}`,
                  desc: `${effectsInfo.effectDescription}${
                    equippedIn.length > 0 ? ` (Engarzado en: ${equippedIn.join(', ')})` : ''
                  }`,
                  color: '#f0c05a',
                  imgUrl: candidateUrls[0] || '',
                  candidateUrls,
                  stats: inspectStats,
                });
                gameAudio.playCrispClick();
              }}
              className={`p-3.5 rounded-2xl border flex flex-col h-full group ${blurMd} cursor-pointer transition-all duration-200 hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)]`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.86)',
                borderColor: 'rgba(217, 168, 72, 0.42)',
                boxShadow:
                  '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
              }}
            >
              <div className="flex flex-col flex-1">
                <OrbThumbnail
                  element={elementLabel}
                  name={orb.name}
                  orbId={orb.templateId || orb.id}
                  isLargeCard={true}
                  frameBorderColor="rgba(217, 168, 72, 0.28)"
                />
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] transition-colors leading-snug">
                    {orb.name}
                  </span>
                  <span
                    className="text-[9.5px] sm:text-[10px] px-2 py-0.5 rounded-full font-serif font-bold border whitespace-nowrap shrink-0 leading-tight"
                    style={{
                      backgroundColor: elemStyle.bg,
                      borderColor: elemStyle.border,
                      color: elemStyle.text,
                    }}
                  >
                    {elementLabel}
                  </span>
                </div>
                <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-2.5 flex-1">
                  {effectsInfo.effectDescription}
                </p>
                <OrbEffectBadges orb={orb} compact className="mb-2.5" />
              </div>
              <div
                className="mt-auto pt-2 border-t flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono font-bold"
                style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
              >
                <div className="flex items-center gap-3 flex-wrap">
                  {bonusHp > 0 && <span className="text-[#b8cda8]">+{bonusHp} HP</span>}
                  {bonusAtk > 0 && <span className="text-[#e2a39e]">+{bonusAtk} ATK</span>}
                </div>
                <span className="inline-flex items-center gap-1 font-serif font-bold text-[10.5px] text-[#d8c18b] group-hover:text-[#f5d27b] transition-colors shrink-0">
                  <SearchIcon className="w-3 h-3" />
                  <span>Detalle</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const CodexSpellsPanel: React.FC<{
  unlockedSpells: string[];
  blurMd: string;
  onInspect: (item: InspectedCodexItem) => void;
}> = ({ unlockedSpells, blurMd, onInspect }) => (
  <div className="w-full">
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 mb-4 items-stretch">
      {CODEX_SPELLS_LIST.map((sp) => {
        const isLearned = unlockedSpells.includes(sp.id);
        const candidateUrls = getSpellImageCandidateUrls(sp.id, sp.name);
        const isBasic = sp.category.toLowerCase().includes('básic') || sp.category.toLowerCase().includes('basic');

        return (
          <div
            key={sp.id}
            onClick={() => {
              onInspect({
                title: sp.name,
                sub: `${sp.category} • Coste: ${sp.cost} Maná`,
                desc: sp.desc,
                color: '#f0c05a',
                imgUrl: candidateUrls[0] || '',
                candidateUrls,
                stats: [
                  { label: 'Categoría', value: sp.category, color: isBasic ? '#e6dcc8' : '#e8c675' },
                  { label: 'Coste Maná', value: `${sp.cost} Maná`, color: '#f0c05a' },
                  {
                    label: 'Estado',
                    value: isLearned ? 'Desbloqueado' : 'Disponible en Tienda',
                    color: isLearned ? '#b8cda8' : '#e8d6ae',
                  },
                ],
              });
              gameAudio.playCrispClick();
            }}
            className={`p-3.5 rounded-2xl border flex flex-col h-full group ${blurMd} cursor-pointer transition-all duration-200 hover:border-[#f0c05a]/85 hover:shadow-[0_14px_32px_rgba(2,6,23,0.88),0_0_18px_rgba(218,162,64,0.2)] ${
              isLearned ? '' : 'opacity-85 hover:opacity-100'
            }`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.86)',
              borderColor: 'rgba(217, 168, 72, 0.42)',
              boxShadow:
                '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
            }}
          >
            <div className="flex flex-col flex-1">
              <div
                className="w-full h-32 rounded-xl bg-[#050b18]/92 border overflow-hidden relative mb-2.5 flex items-center justify-center p-2 shrink-0"
                style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
              >
                <CachedImage
                  cacheKey={`codex_spell_${sp.id}`}
                  candidateUrls={candidateUrls}
                  alt={sp.name}
                  className="w-full h-full object-contain filter drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] group-hover:scale-105 transition-transform duration-300"
                />
                <span
                  className="absolute top-1.5 right-1.5 text-[9.5px] px-2 py-0.5 rounded-full font-mono font-bold bg-[#040a16]/90 text-[#f3e6c8] border leading-tight whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.48)' }}
                >
                  {sp.cost} Maná
                </span>
              </div>

              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h5 className="font-serif font-bold text-xs sm:text-sm text-[#f8f0df] group-hover:text-[#f0c05a] transition-colors leading-snug">
                  {sp.name}
                </h5>
                <span
                  className="text-[8.5px] sm:text-[9px] px-2 py-0.5 rounded-full font-mono font-bold border shrink-0 whitespace-nowrap leading-tight"
                  style={
                    isLearned
                      ? {
                          backgroundColor: 'rgba(15, 34, 24, 0.94)',
                          borderColor: 'rgba(142, 158, 102, 0.58)',
                          color: '#f2ead7',
                        }
                      : {
                          backgroundColor: 'rgba(5, 11, 24, 0.92)',
                          borderColor: 'rgba(182, 168, 140, 0.35)',
                          color: '#b8ae9c',
                        }
                  }
                >
                  {isLearned ? 'DESBLOQUEADO' : 'BLOQUEADO'}
                </span>
              </div>

              <p className="text-[11px] text-[#dfd2b8] font-sans leading-relaxed mb-3 flex-1">
                {sp.desc}
              </p>
            </div>

            <div
              className="mt-auto pt-2 border-t flex items-center justify-between gap-2 text-[10.5px] font-serif font-bold"
              style={{ borderColor: 'rgba(217, 168, 72, 0.22)' }}
            >
              <span className={isBasic ? 'text-[#dfd2b8]' : 'text-[#e8c675]'}>{sp.category}</span>
              <span className="inline-flex items-center gap-1 text-[#d8c18b] group-hover:text-[#f5d27b] transition-colors shrink-0">
                <SearchIcon className="w-3 h-3" />
                <span>Detalle</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

export const CodexInspectModal: React.FC<{
  inspectedItem: InspectedCodexItem;
  activeTab: CodexTabId;
  isAndroid: boolean;
  blurSm: string;
  blurMd: string;
  onClose: () => void;
}> = ({ inspectedItem, activeTab, isAndroid, blurSm, blurMd, onClose }) => {
  const isPortraitCover =
    activeTab === 'j1' || activeTab === 'j2' || activeTab === 'bestiario';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center gap-2 sm:gap-3 p-2.5 sm:p-4 select-none ${
        isAndroid ? 'bg-[#020612]/90' : `bg-[#020612]/78 ${blurSm}`
      } animate-fadeIn`}
      onClick={onClose}
    >
      <MenuHeader
        eyebrow="INSPECCIÓN DEL SABER"
        eyebrowColor={GOLD_EYEBROW_COLOR}
        title={inspectedItem.title}
        titleColor={GOLD_TITLE_COLOR}
        boxed
        boxBorderClass="border-amber-400/45"
        boxStyle={GOLD_BOX_STYLE}
        onBack={onClose}
        backButtonProps={{
          variant: 'pill',
          tone: 'gold',
          label: 'VOLVER',
          ariaLabel: 'Volver',
        }}
        stopPropagation
      />

      <div className="relative z-10 w-full flex-1 min-h-0 flex items-center justify-center">
        <div
          className={`max-w-lg w-full flex flex-col items-center gap-2 sm:gap-2.5 text-center pointer-events-auto p-3 sm:p-4 border rounded-2xl ${blurMd} animate-scaleUp max-h-full overflow-y-auto touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          style={GOLD_BOX_SOLID_STYLE}
          onClick={(e) => e.stopPropagation()}
        >
          {inspectedItem.imgUrl && (
            <div
              className={`rounded-xl border overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.75)] bg-[#050b18]/92 flex items-center justify-center relative shrink-0 ${
                isPortraitCover
                  ? 'w-[clamp(120px,27dvh,220px)] h-[clamp(128px,32dvh,240px)] p-0'
                  : 'w-[clamp(120px,28dvh,220px)] h-[clamp(120px,28dvh,220px)] p-2'
              }`}
              style={{
                borderColor: 'rgba(217, 168, 72, 0.36)',
              }}
            >
              <CachedImage
                cacheKey={`codex_inspect_${activeTab}_${inspectedItem.title}`}
                candidateUrls={
                  inspectedItem.candidateUrls ||
                  (inspectedItem.imgUrl ? [inspectedItem.imgUrl] : [])
                }
                alt={inspectedItem.title}
                className={
                  isPortraitCover
                    ? 'w-full h-full object-cover object-top'
                    : 'w-full h-full object-contain filter drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]'
                }
              />
            </div>
          )}

          <span
            className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-widest block leading-tight text-[#e8d6ae]"
          >
            {inspectedItem.sub}
          </span>

          <p className="text-[11.5px] sm:text-[13px] text-[#efe6d4] font-sans leading-relaxed max-w-md m-0">
            {inspectedItem.desc}
          </p>

          {inspectedItem.stats && inspectedItem.stats.length > 0 && (
            <div className="grid grid-cols-3 gap-2 w-full pt-0.5 max-w-md shrink-0">
              {inspectedItem.stats.map((st, sIdx) => (
                <div
                  key={sIdx}
                  className="py-1.5 px-2 sm:py-2 sm:px-2.5 rounded-xl bg-[#050b18]/90 border text-center shadow-inner"
                  style={{ borderColor: 'rgba(217, 168, 72, 0.28)' }}
                >
                  <span className="text-[9.5px] sm:text-[10px] text-[#d8ccb4] block font-serif leading-tight">
                    {st.label}
                  </span>
                  <span
                    className="text-xs sm:text-sm font-mono font-bold leading-snug block mt-0.5"
                    style={{ color: st.color || '#f0c05a' }}
                  >
                    {st.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
