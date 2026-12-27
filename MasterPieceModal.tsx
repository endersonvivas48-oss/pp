import React, { useState, useRef } from 'react';
import { Orb } from './types';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { getOrbAllCandidateUrls, getOrbImageCacheKey } from './irvbeOrbImages';
import { getCachedVerifiedUrl } from './imageOptimizer';
import {
  MASTER_BACKGROUND_CANDIDATES,
  MASTER_AVATAR_CANDIDATES,
  getHaloCandidateUrls,
} from './masterImageMap';
import { getTrophyBadgeCandidateUrls } from './trophyImageMap';
import { CachedImage } from './CachedImage';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_SOLID_STYLE,
  GOLD_DESTRUCTIVE_BTN_CLASS,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_SCROLLBAR_CLASS,
  GOLD_TITLE_COLOR,
  MenuScreenShell,
  MenuHeader,
  MenuIconRail,
  MenuFooterInfoPanel,
  MenuSectionOverlay,
  useEscapeLayer,
} from './MenuShell';
import { formatOrbElementLabel, getOrbElementBadgeCss } from './gameVisualStyles';
import { LockIcon, OrbGemIcon } from './UiIcons';
import {
  MASTER_HALOS_CATALOG,
  MASTER_TITLES_CATALOG,
  getHaloPassiveAtLevel,
  getSovereignRankTier,
  getTitlePassiveAtLevel,
  resolveSovereignPassiveStats,
} from './sovereignPassives';
import { hasShieldOrb } from './tacticalCombatFormulas';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import { createUniqueOrbId } from './itemIdUtils';

import { MAIN_RAW as MAIN_RAW_BASE, MAIN_CDN as MAIN_CDN_BASE } from './assetSources';

export interface MasterCustomizationData {
  title: string;
  avatarColor: string;
  attachedOrbs: Orb[];
  orbSlots?: (Orb | null)[];
  unlockedTitles?: string[];
  unlockedHalos?: string[];
}

interface MasterPieceModalProps {
  playerName: string;
  playerLevel: number;
  maxPlayerHp?: number;
  masterAtkBonus?: number;
  masterStartingManaBonus?: number;
  masterShieldChargeLevel?: number;
  masterCustomization: MasterCustomizationData;
  onUpdateMasterCustomization: React.Dispatch<React.SetStateAction<MasterCustomizationData>>;
  orbBank: Orb[];
  onUpdateOrbBank: (updater: (prev: Orb[]) => Orb[]) => void;
  triggerNotification?: (text: string, color?: string) => void;
  onClose: () => void;
}

function getNormalizedOrbSlots(customization: MasterCustomizationData): (Orb | null)[] {
  if (Array.isArray(customization.orbSlots)) {
    return [0, 1, 2].map((idx) => customization.orbSlots![idx] ?? null);
  }
  const attached = customization.attachedOrbs || [];
  return [0, 1, 2].map((idx) => attached[idx] ?? null);
}

const AVATAR_COLORS = MASTER_HALOS_CATALOG;

function FullscreenMasterBackground() {
  const cachedBg = getCachedVerifiedUrl('master_throne');
  const candidateUrls = cachedBg
    ? [cachedBg, ...MASTER_BACKGROUND_CANDIDATES.filter((u) => u !== cachedBg)]
    : MASTER_BACKGROUND_CANDIDATES;

  return (
    <CachedImage
      cacheKey="master_throne"
      candidateUrls={candidateUrls}
      alt="Trono del Rey Soberano"
      loading="eager"
      className="absolute inset-0 w-full h-full object-cover object-center filter brightness-90 contrast-105 transition-opacity duration-300 pointer-events-none select-none"
    />
  );
}

export function MasterPieceModal({
  playerName,
  playerLevel,
  maxPlayerHp = 20,
  masterAtkBonus = 0,
  masterStartingManaBonus = 0,
  masterShieldChargeLevel = 0,
  masterCustomization,
  onUpdateMasterCustomization,
  orbBank,
  onUpdateOrbBank,
  triggerNotification,
  onClose,
}: MasterPieceModalProps) {
  const [activeTab, setActiveTab] = useState<'IDENTIDAD' | 'AUREOLA' | 'ORBES'>('IDENTIDAD');
  const [isSectionModalOpen, setIsSectionModalOpen] = useState<boolean>(false);
  const isSectionModalOpenRef = useRef<boolean>(false);
  isSectionModalOpenRef.current = isSectionModalOpen;

  useEscapeLayer({
    enabled: isSectionModalOpen,
    priority: ESCAPE_PRIORITY.MODAL_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      isSectionModalOpenRef.current = false;
      setIsSectionModalOpen(false);
    },
  });

  useEscapeLayer({
    enabled: true,
    priority: ESCAPE_PRIORITY.MODAL + 1,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onClose();
    },
  });
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const selectedSlotIndexRef = useRef<number | null>(selectedSlotIndex);
  selectedSlotIndexRef.current = selectedSlotIndex;
  const masterCustomizationRef = useRef<MasterCustomizationData>(masterCustomization);
  masterCustomizationRef.current = masterCustomization;
  const orbBankRef = useRef<Orb[]>(orbBank);
  orbBankRef.current = orbBank;
  const isCompact = useCompactViewport(460, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  const maxSlots = playerLevel >= 7 ? 3 : playerLevel >= 5 ? 2 : playerLevel >= 3 ? 1 : 0;
  const nextSlotUnlockLevel = playerLevel < 3 ? 3 : playerLevel < 5 ? 5 : playerLevel < 7 ? 7 : null;

  const totalStats = masterCustomization.attachedOrbs.reduce(
    (acc, orb) => {
      acc.hp += orb.bonusHp || 0;
      acc.atk += orb.bonusAtk || 0;
      return acc;
    },
    { hp: 0, atk: 0 }
  );

  const unlockedTitlesList = masterCustomization.unlockedTitles || [];
  const unlockedHalosSet = new Set(
    (masterCustomization.unlockedHalos || []).map((h) => h.toLowerCase())
  );
  const isTitleUnlocked = (titleName: string) => unlockedTitlesList.includes(titleName);
  const isHaloUnlocked = (hex: string) => unlockedHalosSet.has(hex.toLowerCase());

  const unlockedTitleDefs = MASTER_TITLES_CATALOG.filter((titleDef) =>
    isTitleUnlocked(titleDef.name)
  );
  const unlockedHaloDefs = AVATAR_COLORS.filter((haloDef) => isHaloUnlocked(haloDef.hex));

  const equippedTitle =
    masterCustomization.title && isTitleUnlocked(masterCustomization.title)
      ? masterCustomization.title
      : '';
  const equippedHaloColor =
    masterCustomization.avatarColor && isHaloUnlocked(masterCustomization.avatarColor)
      ? masterCustomization.avatarColor
      : '';
  const uiAccentColor = equippedHaloColor || '#38bdf8';

  const sovereignPassives = resolveSovereignPassiveStats(
    equippedTitle || undefined,
    equippedHaloColor || undefined,
    playerLevel
  );
  const rankTier = getSovereignRankTier(playerLevel);
  const rankLabel = rankTier === 3 ? 'Rango III (Nv.12+)' : rankTier === 2 ? 'Rango II (Nv.6-11)' : 'Rango I (Nv.1-5)';
  const effectiveRealHp = maxPlayerHp + totalStats.hp + sovereignPassives.bonusHp;
  const effectiveRealAtk = 6 + masterAtkBonus + totalStats.atk + sovereignPassives.bonusAtk;
  const effectiveStartingMana = Math.min(10, masterStartingManaBonus + sovereignPassives.startingManaBonus);
  const effectiveStartingShields =
    masterShieldChargeLevel +
    (hasShieldOrb(masterCustomization.attachedOrbs) ? 1 : 0) +
    sovereignPassives.startingShieldCharges;
  const effectiveMasterMove = 1 + sovereignPassives.masterExtraMove;

  const cachedAvatar = getCachedVerifiedUrl('master_avatar');
  const avatarCandidates = cachedAvatar
    ? [cachedAvatar, ...MASTER_AVATAR_CANDIDATES.filter((u) => u !== cachedAvatar)]
    : MASTER_AVATAR_CANDIDATES;

  const orbSlots = getNormalizedOrbSlots(masterCustomization);
  const currentHaloUrls = equippedHaloColor ? getHaloCandidateUrls(equippedHaloColor) : [];
  const cachedHalo = equippedHaloColor ? getCachedVerifiedUrl(`halo_${equippedHaloColor}`) : '';
  const haloCandidates = cachedHalo
    ? [cachedHalo, ...currentHaloUrls.filter((u) => u !== cachedHalo)]
    : currentHaloUrls;

  const getMasterIconCandidates = (primaryNames: string[]) => {
    const urls: string[] = [];
    primaryNames.forEach((fileBase) => {
      urls.push(
        `${MAIN_CDN_BASE}/${fileBase}.webp`,
        `${MAIN_RAW_BASE}/${fileBase}.webp`
      );
    });
    return urls;
  };

  const masterSections = [
    {
      id: 'IDENTIDAD' as const,
      title: 'REY SOBERANO',
      sub: `Comandante ${playerName} • Nivel ${playerLevel}`,
      color: uiAccentColor,
      badge: `${effectiveRealHp} HP • ${effectiveRealAtk} ATK • ${unlockedTitleDefs.length} ${
        unlockedTitleDefs.length === 1 ? 'Título' : 'Títulos'
      }`,
      desc: 'Equipa los títulos heráldicos que hayas ganado para activar pasivas permanentes en tu Soberano.',
      iconCandidates: getMasterIconCandidates(['icono_ficha_maestra']),
    },
    {
      id: 'AUREOLA' as const,
      title: 'AUREOLA ELEMENTAL',
      sub:
        AVATAR_COLORS.find((c) => c.hex.toLowerCase() === equippedHaloColor.toLowerCase())?.label ||
        'Sin Aureola Equipada',
      color: '#fbbf24',
      badge: `${unlockedHaloDefs.length} ${
        unlockedHaloDefs.length === 1 ? 'Aureola Obtenida' : 'Aureolas Obtenidas'
      }`,
      desc: 'Activa las aureolas elementales que hayas ganado para rodear a tu Soberano en el tablero 3D.',
      iconCandidates: getMasterIconCandidates(['icono_forja_orbes']),
    },
    {
      id: 'ORBES' as const,
      title: 'RANURAS DE ORBES',
      sub: 'Engarce de Poder Permanente',
      color: '#a855f7',
      badge: `${masterCustomization.attachedOrbs.length}/${maxSlots} Ranuras • ${orbBank.length} Orbes`,
      desc: 'Engarza orbes elementales directamente en tu Rey Soberano para potenciar permanentemente su salud y ataque.',
      iconCandidates: getMasterIconCandidates(['icono_taller_orbes']),
    },
  ];

  const selectedSec = masterSections.find((s) => s.id === activeTab) || masterSections[0];

  const openSectionModal = (tabId: typeof activeTab) => {
    if (isSectionModalOpenRef.current) return;
    isSectionModalOpenRef.current = true;
    gameAudio.playConfirmSelect();
    setActiveTab(tabId);
    setIsSectionModalOpen(true);
  };

  const closeSectionModal = () => {
    isSectionModalOpenRef.current = false;
    setIsSectionModalOpen(false);
  };

  const handleEquipOrb = (orbToEquip: Orb) => {
    if (orbToEquip.minHeroLevel && playerLevel < orbToEquip.minHeroLevel) {
      gameAudio.playErrorBuzz();
      if (triggerNotification) {
        triggerNotification(
          `🔒 Requiere que tu héroe alcance el Nivel ${orbToEquip.minHeroLevel} para poder engarzar el ${orbToEquip.name}.`,
          '#f59e0b'
        );
      }
      return;
    }

    const liveBank = orbBankRef.current;
    const liveBankIdx =
      liveBank.indexOf(orbToEquip) !== -1
        ? liveBank.indexOf(orbToEquip)
        : orbToEquip.id
        ? liveBank.findIndex((o) => o.id === orbToEquip.id)
        : -1;
    // Bloqueo síncrono contra doble tap: si el orbe ya salió del banco en este render, ignorar
    if (liveBankIdx === -1) return;

    const liveOrbToEquip = liveBank[liveBankIdx];
    const liveCustom = masterCustomizationRef.current;
    const liveSlots = getNormalizedOrbSlots(liveCustom);
    // Bloqueo síncrono contra doble tap por referencia de objeto exacta
    if (liveSlots.some((slotOrb) => slotOrb === liveOrbToEquip)) {
      return;
    }

    let targetSlot = selectedSlotIndexRef.current;
    if (targetSlot === null || targetSlot >= maxSlots) {
      const firstFree = [0, 1, 2].slice(0, maxSlots).find((idx) => !liveSlots[idx]);
      if (firstFree === undefined) {
        gameAudio.playErrorBuzz();
        if (triggerNotification) {
          triggerNotification(
            '⚠️ Todas las ranuras están ocupadas. Pulsa "Quitar" en una ranura antes de engarzar otro orbe.',
            '#f59e0b'
          );
        }
        return;
      }
      targetSlot = firstFree;
    }

    if (targetSlot >= maxSlots) return;

    const existingOrb = liveSlots[targetSlot];
    const collidesInOtherSlot = Boolean(
      liveOrbToEquip.id &&
        liveSlots.some((slotOrb, idx) => idx !== targetSlot && slotOrb?.id === liveOrbToEquip.id)
    );
    const orbForSlot: Orb =
      !liveOrbToEquip.id || collidesInOtherSlot
        ? {
            ...liveOrbToEquip,
            templateId: liveOrbToEquip.templateId || liveOrbToEquip.id,
            id: createUniqueOrbId('o_meq'),
          }
        : liveOrbToEquip;

    const nextSlots = [...liveSlots];
    nextSlots[targetSlot] = orbForSlot;

    const nextCustom: MasterCustomizationData = {
      ...liveCustom,
      orbSlots: nextSlots,
      attachedOrbs: nextSlots.filter((o): o is Orb => Boolean(o)),
    };
    masterCustomizationRef.current = nextCustom;

    const filteredLiveBank = liveBank.filter((_, idx) => idx !== liveBankIdx);
    let returnedExistingOrb: Orb | null = null;
    if (existingOrb && !filteredLiveBank.includes(existingOrb)) {
      const hasExistingCollision = Boolean(
        existingOrb.id && filteredLiveBank.some((o) => o.id === existingOrb.id)
      );
      returnedExistingOrb =
        !existingOrb.id || hasExistingCollision
          ? {
              ...existingOrb,
              templateId: existingOrb.templateId || existingOrb.id,
              id: createUniqueOrbId('o_msw'),
            }
          : existingOrb;
    }
    orbBankRef.current = returnedExistingOrb
      ? [...filteredLiveBank, returnedExistingOrb]
      : filteredLiveBank;

    selectedSlotIndexRef.current = null;
    setSelectedSlotIndex(null);
    onUpdateMasterCustomization((prev) => ({
      ...prev,
      orbSlots: nextSlots,
      attachedOrbs: nextSlots.filter((o): o is Orb => Boolean(o)),
    }));

    onUpdateOrbBank((prev) => {
      const refIdx = prev.indexOf(liveOrbToEquip);
      const targetIdx =
        refIdx !== -1
          ? refIdx
          : liveOrbToEquip.id
          ? prev.findIndex((o) => o.id === liveOrbToEquip.id)
          : -1;
      if (targetIdx === -1) return prev;

      const filtered = prev.filter((_, idx) => idx !== targetIdx);
      if (!returnedExistingOrb || filtered.includes(returnedExistingOrb)) {
        return filtered;
      }
      if (returnedExistingOrb.id && filtered.some((o) => o.id === returnedExistingOrb!.id)) {
        return [
          ...filtered,
          {
            ...returnedExistingOrb,
            templateId: returnedExistingOrb.templateId || returnedExistingOrb.id,
            id: createUniqueOrbId('o_msw'),
          },
        ];
      }
      return [...filtered, returnedExistingOrb];
    });

    gameAudio.playPowerupChime();
  };

  const handleUnequipOrb = (slotIdx: number) => {
    const liveCustom = masterCustomizationRef.current;
    const liveSlots = getNormalizedOrbSlots(liveCustom);
    const orbToUnequip = liveSlots[slotIdx];
    // Bloqueo síncrono contra doble tap: si la ranura ya fue vaciada en este frame, ignorar
    if (!orbToUnequip) return;

    const nextSlots = [...liveSlots];
    nextSlots[slotIdx] = null;
    const nextCustom: MasterCustomizationData = {
      ...liveCustom,
      orbSlots: nextSlots,
      attachedOrbs: nextSlots.filter((o): o is Orb => Boolean(o)),
    };
    masterCustomizationRef.current = nextCustom;

    const liveBank = orbBankRef.current;
    const hasIdCollision = Boolean(
      orbToUnequip.id && liveBank.some((o) => o.id === orbToUnequip.id)
    );
    const orbToBank: Orb =
      !orbToUnequip.id || hasIdCollision
        ? {
            ...orbToUnequip,
            templateId: orbToUnequip.templateId || orbToUnequip.id,
            id: createUniqueOrbId('o_mun'),
          }
        : orbToUnequip;
    if (!liveBank.includes(orbToBank)) {
      orbBankRef.current = [...liveBank, orbToBank];
    }

    onUpdateMasterCustomization((prev) => ({
      ...prev,
      orbSlots: nextSlots,
      attachedOrbs: nextSlots.filter((o): o is Orb => Boolean(o)),
    }));
    onUpdateOrbBank((prev) => {
      if (prev.includes(orbToBank)) return prev;
      if (orbToBank.id && prev.some((o) => o.id === orbToBank.id)) {
        return [
          ...prev,
          {
            ...orbToBank,
            templateId: orbToBank.templateId || orbToBank.id,
            id: createUniqueOrbId('o_mun'),
          },
        ];
      }
      return [...prev, orbToBank];
    });

    if (selectedSlotIndexRef.current === slotIdx) {
      selectedSlotIndexRef.current = null;
      setSelectedSlotIndex(null);
    }
    gameAudio.playCrispClick();
  };

  const isIdentityOverlay =
    isSectionModalOpen &&
    (activeTab === 'IDENTIDAD' || activeTab === 'AUREOLA' || activeTab === 'ORBES');
  const masterBackProps = {
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    insetGlowRgba: 'rgba(56, 189, 248, 0.35)',
    hoverTextClass: 'group-hover:text-cyan-300',
  };
  const identityBackProps = {
    variant: 'pill' as const,
    tone: 'gold' as const,
    label: 'VOLVER',
    ariaLabel: 'Volver',
  };
  const identityHeaderBoxStyle: React.CSSProperties = {
    backgroundColor: 'rgba(4, 11, 26, 0.9)',
    boxShadow: '0 0 28px rgba(2, 6, 23, 0.88), 0 0 18px rgba(212, 154, 58, 0.14)',
  };

  const renderSovereignCard = (useGoldTheme = false) => (
    <div
      className={`p-4 sm:p-5 rounded-2xl ${
        useGoldTheme
          ? 'bg-[#040b1a]/88 border border-amber-400/40 shadow-[0_12px_32px_rgba(2,6,23,0.75),0_0_22px_rgba(212,154,58,0.12),inset_0_1px_0_rgba(251,191,36,0.08)] h-full'
          : 'bg-black/85 border-2 shadow-2xl'
      } flex flex-col items-center text-center relative overflow-hidden ${blurMd}`}
      style={
        useGoldTheme
          ? undefined
          : {
              borderColor: `${uiAccentColor}90`,
              boxShadow: `0 0 35px ${uiAccentColor}30`,
            }
      }
    >
      <div
        className={`relative ${
          useGoldTheme ? 'w-40 h-40 sm:w-44 sm:h-44 mb-2.5' : 'w-36 h-36 mb-3'
        } flex items-center justify-center`}
      >
        {equippedHaloColor && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center scale-125 z-0">
            <CachedImage
              key={`halo_preview_${equippedHaloColor}`}
              cacheKey={`halo_${equippedHaloColor}`}
              candidateUrls={haloCandidates}
              alt="Aureola de Poder"
              loading="eager"
              fallbackPlaceholder={<></>}
              className="w-full h-full object-contain mix-blend-screen animate-pulse"
              style={{
                filter: `drop-shadow(0 0 12px ${equippedHaloColor})`,
              }}
            />
          </div>
        )}

        <div
          className={`${
            useGoldTheme
              ? 'w-32 h-32 sm:w-36 sm:h-36 border shadow-[0_8px_28px_rgba(0,0,0,0.82),0_0_18px_rgba(212,154,58,0.22),inset_0_0_0_1px_rgba(251,191,36,0.18)]'
              : 'w-24 h-24 border-2 shadow-[0_0_25px_rgba(0,0,0,0.8)]'
          } rounded-2xl overflow-hidden relative z-10 bg-[#071329] flex items-center justify-center`}
          style={{
            borderColor: useGoldTheme
              ? equippedHaloColor || 'rgba(224, 176, 82, 0.72)'
              : equippedHaloColor || '#475569',
          }}
        >
          <CachedImage
            cacheKey="master_avatar"
            candidateUrls={avatarCandidates}
            alt="Rey Soberano"
            className="w-full h-full object-cover"
          />
          <span
            className={`absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
              useGoldTheme
                ? 'bg-[#040b1a]/92 text-amber-200 border-amber-400/55 shadow-md'
                : 'bg-black/85 text-amber-300 border-amber-400/50'
            }`}
          >
            {useGoldTheme ? `Nv. ${playerLevel}` : `Lv.${playerLevel}`}
          </span>
        </div>
      </div>

      <h3
        className="font-serif font-black text-sm sm:text-base tracking-wide relative z-10"
        style={{
          color: useGoldTheme
            ? equippedTitle
              ? '#f0c05a'
              : '#e2e8f0'
            : equippedTitle
            ? uiAccentColor
            : '#cbd5e1',
        }}
      >
        {equippedTitle || 'Soberano sin Título'}
      </h3>
      <span
        className={`text-xs font-mono mt-0.5 relative z-10 ${
          useGoldTheme ? 'text-slate-300/90' : 'text-slate-300'
        }`}
      >
        Comandante {playerName}
      </span>

      <div
        className={`grid grid-cols-2 gap-2.5 w-full mt-4 pt-3 border-t ${
          useGoldTheme ? 'border-amber-500/20' : 'border-slate-800'
        } relative z-10`}
      >
        <div
          className={`rounded-xl p-2.5 border ${
            useGoldTheme
              ? 'bg-[#071329]/88 border-amber-500/20'
              : 'bg-slate-950/90 border-slate-800'
          }`}
        >
          <span
            className={`text-[10px] block font-mono ${
              useGoldTheme ? 'text-slate-300/85' : 'text-slate-400'
            }`}
          >
            SALUD REAL
          </span>
          <strong
            className={`${
              useGoldTheme ? 'text-rose-300 text-base' : 'text-rose-400 text-sm'
            } font-serif font-black`}
          >
            {effectiveRealHp} HP
            {totalStats.hp + sovereignPassives.bonusHp > 0 && (
              <span className="text-[11px] text-emerald-400">
                {' '}
                (+{totalStats.hp + sovereignPassives.bonusHp})
              </span>
            )}
          </strong>
        </div>
        <div
          className={`rounded-xl p-2.5 border ${
            useGoldTheme
              ? 'bg-[#071329]/88 border-amber-500/20'
              : 'bg-slate-950/90 border-slate-800'
          }`}
        >
          <span
            className={`text-[10px] block font-mono ${
              useGoldTheme ? 'text-slate-300/85' : 'text-slate-400'
            }`}
          >
            ATAQUE REAL
          </span>
          <strong
            className={`${
              useGoldTheme ? 'text-amber-300 text-base' : 'text-amber-400 text-sm'
            } font-serif font-black`}
          >
            {effectiveRealAtk} ATK
            {totalStats.atk + sovereignPassives.bonusAtk > 0 && (
              <span className="text-[11px] text-emerald-400">
                {' '}
                (+{totalStats.atk + sovereignPassives.bonusAtk})
              </span>
            )}
          </strong>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 w-full mt-2 relative z-10 font-mono">
        <div
          className={`rounded-lg py-2 px-1.5 border ${
            useGoldTheme
              ? 'bg-[#071329]/82 border-amber-500/20'
              : 'bg-slate-950/80 border-slate-800/80'
          }`}
        >
          <span
            className={`block ${
              useGoldTheme ? 'text-slate-300/85 text-[9.5px]' : 'text-slate-400 text-[9px]'
            }`}
          >
            MANÁ INI.
          </span>
          <strong
            className={
              useGoldTheme
                ? 'text-sky-300 text-xs sm:text-sm font-serif font-black'
                : 'text-cyan-300 text-[10px]'
            }
          >
            {useGoldTheme ? `${effectiveStartingMana} MP` : `${effectiveStartingMana}M`}
          </strong>
        </div>
        <div
          className={`rounded-lg py-2 px-1.5 border ${
            useGoldTheme
              ? 'bg-[#071329]/82 border-amber-500/20'
              : 'bg-slate-950/80 border-slate-800/80'
          }`}
        >
          <span
            className={`block ${
              useGoldTheme ? 'text-slate-300/85 text-[9.5px]' : 'text-slate-400 text-[9px]'
            }`}
          >
            ESCUDOS
          </span>
          <strong
            className={
              useGoldTheme
                ? 'text-emerald-300 text-xs sm:text-sm font-serif font-black'
                : 'text-emerald-300 text-[10px]'
            }
          >
            {effectiveStartingShields}
          </strong>
        </div>
        <div
          className={`rounded-lg py-2 px-1.5 border ${
            useGoldTheme
              ? 'bg-[#071329]/82 border-amber-500/20'
              : 'bg-slate-950/80 border-slate-800/80'
          }`}
        >
          <span
            className={`block ${
              useGoldTheme ? 'text-slate-300/85 text-[9.5px]' : 'text-slate-400 text-[9px]'
            }`}
          >
            MOVILIDAD
          </span>
          <strong
            className={
              useGoldTheme
                ? 'text-amber-300 text-xs sm:text-sm font-serif font-black'
                : 'text-amber-300 text-[10px]'
            }
          >
            {effectiveMasterMove} cas.
          </strong>
        </div>
      </div>

      <div
        className={`w-full mt-3 pt-2.5 border-t ${
          useGoldTheme ? 'border-amber-500/20' : 'border-slate-800/80'
        } text-left space-y-1.5 relative z-10`}
      >
        <div className="flex items-center justify-between text-[10px] font-mono">
          <span className={useGoldTheme ? 'text-amber-200/85 font-bold tracking-wider' : 'text-cyan-300 font-bold'}>
            PASIVAS ACTIVAS
          </span>
          {!useGoldTheme && <span className="text-amber-300/90">{rankLabel}</span>}
        </div>
        {sovereignPassives.titleSummaryLines.length === 0 &&
        sovereignPassives.haloSummaryLines.length === 0 &&
        masterCustomization.attachedOrbs.length === 0 ? (
          <div
            className={`text-[10.5px] rounded-lg px-2.5 py-2 leading-snug border ${
              useGoldTheme
                ? 'text-slate-300/90 bg-[#071329]/80 border-amber-500/18'
                : 'text-slate-400 bg-slate-950/75 border-slate-800'
            }`}
          >
            Sin títulos, aureolas ni orbes equipados. Los títulos, aureolas y orbes que ganes aparecerán disponibles para equipar.
          </div>
        ) : (
          <>
            {sovereignPassives.titleSummaryLines.length > 0 && sovereignPassives.titleDef && (() => {
              const titleTrophyId = sovereignPassives.titleDef.badgeTrophyId;
              const titleBadgeCacheKey = `trophy_${titleTrophyId}`;
              const rawTitleUrls = getTrophyBadgeCandidateUrls(titleTrophyId);
              const cachedTitleUrl = getCachedVerifiedUrl(titleBadgeCacheKey);
              const titleBadgeCandidates = cachedTitleUrl
                ? [cachedTitleUrl, ...rawTitleUrls.filter((u) => u !== cachedTitleUrl)]
                : rawTitleUrls;
              return (
                <div
                  className={`text-[10.5px] text-slate-200 border rounded-lg px-2.5 py-1.5 ${
                    useGoldTheme
                      ? 'bg-[#071329]/85 border-amber-500/25'
                      : 'bg-slate-950/80 border-cyan-500/30'
                  }`}
                >
                  <span
                    className="font-serif font-bold inline-flex items-center gap-1.5 align-middle mr-1"
                    style={{ color: sovereignPassives.titleDef.color || '#f0c05a' }}
                  >
                    <span
                      className="w-4 h-4 rounded-md overflow-hidden bg-slate-950/95 border inline-flex items-center justify-center shrink-0 p-[1px]"
                      style={{ borderColor: `${sovereignPassives.titleDef.color}80` }}
                    >
                      <CachedImage
                        cacheKey={titleBadgeCacheKey}
                        candidateUrls={titleBadgeCandidates}
                        alt={sovereignPassives.titleDef.name}
                        loading="eager"
                        className="w-full h-full object-contain filter brightness-105 contrast-110"
                        fallbackPlaceholder={<span>{sovereignPassives.titleDef.icon}</span>}
                      />
                    </span>
                    <span>{sovereignPassives.titleDef.passiveName}:</span>
                  </span>
                  <span className="text-slate-300">{sovereignPassives.titleSummaryLines.join(' • ')}</span>
                </div>
              );
            })()}
            {sovereignPassives.haloSummaryLines.length > 0 && (
              <div
                className={`text-[10.5px] text-slate-200 border rounded-lg px-2.5 py-1.5 ${
                  useGoldTheme
                    ? 'bg-[#071329]/85 border-amber-500/25'
                    : 'bg-slate-950/80 border-amber-500/30'
                }`}
              >
                <span
                  className="font-serif font-bold inline-flex items-center gap-1.5 align-middle mr-1"
                  style={{ color: equippedHaloColor || '#fbbf24' }}
                >
                  {equippedHaloColor && (
                    <span
                      className="w-4 h-4 rounded-md overflow-hidden bg-slate-950/95 border inline-flex items-center justify-center shrink-0"
                      style={{ borderColor: `${equippedHaloColor}80` }}
                    >
                      <CachedImage
                        cacheKey={`halo_${equippedHaloColor.toLowerCase()}`}
                        candidateUrls={haloCandidates}
                        alt={sovereignPassives.haloDef?.label || 'Aureola'}
                        loading="eager"
                        className="w-full h-full object-contain mix-blend-screen scale-110"
                        style={{ filter: `drop-shadow(0 0 4px ${equippedHaloColor})` }}
                        fallbackPlaceholder={<span>{sovereignPassives.haloDef?.icon}</span>}
                      />
                    </span>
                  )}
                  <span>{sovereignPassives.haloDef?.passiveName}:</span>
                </span>
                <span className="text-slate-300">{sovereignPassives.haloSummaryLines.join(' • ')}</span>
              </div>
            )}
            {masterCustomization.attachedOrbs.length > 0 && (
              <div
                className={`text-[10px] text-slate-200 border rounded-lg px-2.5 py-1.5 space-y-1 ${
                  useGoldTheme
                    ? 'bg-[#071329]/85 border-amber-500/25'
                    : 'bg-slate-950/80 border-purple-500/35'
                }`}
              >
                <span className="font-serif font-bold text-purple-300 block">
                  🔮 Orbes del Soberano ({masterCustomization.attachedOrbs.length})
                </span>
                {masterCustomization.attachedOrbs.map((orb, idx) => (
                  <div key={`${orb.id || orb.name}_${idx}`} className="text-[9.5px] text-slate-300">
                    <span className="font-bold text-purple-200">{orb.name}: </span>
                    <span>{getOrbGameplayEffects(orb).compactSummary}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <MenuScreenShell
      positioning="fixed"
      zIndexClass="z-[150]"
      background={<FullscreenMasterBackground />}
    >
      {!isSectionModalOpen && (
        <>
          <MenuHeader
            eyebrow={`FICHA MAESTRA • NIVEL ${playerLevel} (${maxSlots} RANURAS)`}
            eyebrowColorClass="text-cyan-400"
            boxBorderClass="border-cyan-500/50"
            title={selectedSec.title}
            titleColor={selectedSec.color}
            onBack={onClose}
            backButtonProps={masterBackProps}
          />

          <MenuIconRail
            items={masterSections.map((sec) => ({
              id: sec.id,
              title: sec.title,
              color: sec.color,
              cacheKey: `master_sec_icon_${sec.id}`,
              candidateUrls: sec.iconCandidates,
            }))}
            activeId={activeTab}
            isCompact={isCompact}
            variant="luminous"
            desktopSizeStyle={{ width: 'clamp(50px, 13vh, 78px)', height: 'clamp(50px, 13vh, 78px)' }}
            gapClassName="gap-3.5 sm:gap-5"
            onSelect={(id, e) => {
              const secId = id as typeof activeTab;
              if (activeTab === secId || e.detail >= 2) {
                openSectionModal(secId);
              } else {
                setActiveTab(secId);
                gameAudio.playCrispClick();
              }
            }}
            onHoverSelect={(id) => {
              setActiveTab(id as typeof activeTab);
              gameAudio.playCrispClick();
            }}
          />

          <MenuFooterInfoPanel
            description={selectedSec.desc}
            badge={selectedSec.badge}
            color={selectedSec.color}
            borderClass="border-cyan-500/40 hover:border-cyan-400"
            onEnter={() => openSectionModal(selectedSec.id)}
          />
        </>
      )}

      {/* SUB-VISTA DETALLADA DE LA SECCIÓN ACTIVA SIN CAJA MODAL OPACA (reutiliza el único fondo del Trono) */}
      <MenuSectionOverlay
        isOpen={isSectionModalOpen}
        zIndexClass="z-[155]"
        onClose={closeSectionModal}
        contentClassName={activeTab === 'ORBES' ? 'my-0 overflow-hidden' : 'my-auto'}
        header={
          <MenuHeader
            eyebrow="FICHA MAESTRA • PERSONALIZACIÓN"
            eyebrowColor={isIdentityOverlay ? GOLD_EYEBROW_COLOR : undefined}
            eyebrowColorClass={isIdentityOverlay ? '' : 'text-cyan-400'}
            boxBorderClass={isIdentityOverlay ? 'border-amber-400/45' : 'border-cyan-500/50'}
            boxStyle={isIdentityOverlay ? identityHeaderBoxStyle : undefined}
            extraClassName={activeTab === 'ORBES' ? 'mb-2' : isIdentityOverlay ? 'mb-3' : 'mb-2'}
            title={selectedSec.title}
            titleColor={isIdentityOverlay ? GOLD_TITLE_COLOR : selectedSec.color}
            onBack={closeSectionModal}
            backButtonProps={isIdentityOverlay ? identityBackProps : masterBackProps}
            stopPropagation
          />
        }
      >
            {/* SECCIÓN 1: IDENTIDAD Y TÍTULO HERÁLDICO */}
            {activeTab === 'IDENTIDAD' && (
              <div className="min-h-full flex flex-col justify-center py-2 sm:py-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch pb-2">
                  <div className="md:col-span-5 flex flex-col">{renderSovereignCard(true)}</div>

                  <div className="md:col-span-7 flex flex-col">
                    <div
                      className={`p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/40 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.75),0_0_22px_rgba(212,154,58,0.12),inset_0_1px_0_rgba(251,191,36,0.08)] flex-1 flex flex-col min-h-[300px] md:min-h-0`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-amber-500/20">
                        <h4 className="text-xs sm:text-sm font-serif font-black text-amber-300 tracking-wide">
                          TÍTULOS HERÁLDICOS OBTENIDOS ({unlockedTitleDefs.length})
                        </h4>
                        <span className="text-[10px] font-mono font-bold text-amber-200 px-2.5 py-0.5 rounded-full bg-amber-950/55 border border-amber-400/45 whitespace-nowrap shrink-0">
                          {rankLabel}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-300/95 font-sans mb-3.5 leading-snug">
                        Equipa cualquiera de los títulos que hayas ganado. Sus efectos pasivos escalan en los niveles 6 y 12.
                      </p>

                      {unlockedTitleDefs.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center rounded-xl bg-[#071329]/75 border border-amber-500/20 text-slate-300/90 text-xs font-sans">
                          <span
                            aria-hidden="true"
                            className="w-12 h-12 rounded-2xl bg-[#040b1a]/90 border border-amber-400/30 flex items-center justify-center mb-3 shadow-[inset_0_0_14px_rgba(212,154,58,0.18)]"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="w-6 h-6 text-amber-300/80"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.65"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M12 3l2.6 5.3 5.9.8-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.8L12 3z" />
                            </svg>
                          </span>
                          <span className="block font-serif font-bold text-sm text-amber-100/95 mb-1.5">
                            Aún no has ganado ningún título heráldico.
                          </span>
                          <span className="max-w-xs leading-relaxed text-slate-300/85">
                            Cuando conquistes títulos durante tu aventura, aparecerán aquí listos para equipar.
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {unlockedTitleDefs.map((titleDef) => {
                            const titleOption = titleDef.name;
                            const isSelectedTitle = equippedTitle === titleOption;
                            const passiveInfo = getTitlePassiveAtLevel(titleOption, playerLevel);
                            const badgeCacheKey = `trophy_${titleDef.badgeTrophyId}`;
                            const rawBadgeUrls = getTrophyBadgeCandidateUrls(titleDef.badgeTrophyId);
                            const cachedBadgeUrl = getCachedVerifiedUrl(badgeCacheKey);
                            const badgeCandidates = cachedBadgeUrl
                              ? [cachedBadgeUrl, ...rawBadgeUrls.filter((u) => u !== cachedBadgeUrl)]
                              : rawBadgeUrls;
                            return (
                              <button
                                key={titleDef.id}
                                type="button"
                                onClick={() => {
                                  const nextTitle = isSelectedTitle ? '' : titleOption;
                                  gameAudio.playConfirmSelect();
                                  const nextCustom: MasterCustomizationData = {
                                    ...masterCustomizationRef.current,
                                    title: nextTitle,
                                  };
                                  masterCustomizationRef.current = nextCustom;
                                  onUpdateMasterCustomization((prev) => ({
                                    ...prev,
                                    title: nextTitle,
                                  }));
                                }}
                                className={`p-3 rounded-xl border text-left transition transform flex items-start gap-3 active:scale-95 cursor-pointer ${
                                  isSelectedTitle
                                    ? 'bg-[#0e1e38]/92 border-amber-400/85 text-amber-100 shadow-[0_0_16px_rgba(212,154,58,0.28),inset_0_0_12px_rgba(212,154,58,0.16)]'
                                    : 'bg-[#071329]/82 border-amber-500/20 text-slate-300 hover:border-amber-400/55 hover:text-white'
                                }`}
                              >
                                <span
                                  className="w-11 h-11 rounded-xl border shrink-0 mt-0.5 flex items-center justify-center overflow-hidden bg-[#040b1a]/95 p-0.5 relative"
                                  style={{
                                    borderColor: isSelectedTitle ? 'rgba(240, 192, 90, 0.85)' : `${titleDef.color}88`,
                                    boxShadow: isSelectedTitle
                                      ? `0 0 14px ${titleDef.color}70, inset 0 0 8px ${titleDef.color}30`
                                      : `0 0 10px ${titleDef.color}35`,
                                  }}
                                >
                                  <CachedImage
                                    cacheKey={badgeCacheKey}
                                    candidateUrls={badgeCandidates}
                                    alt={titleOption}
                                    loading="eager"
                                    className="w-full h-full object-contain filter brightness-110 contrast-110"
                                    style={{
                                      filter: `drop-shadow(0 0 5px ${titleDef.color}80)`,
                                    }}
                                    fallbackPlaceholder={
                                      <span className="text-lg select-none">{titleDef.icon}</span>
                                    }
                                  />
                                </span>
                                <div className="min-w-0 flex-1 flex flex-col gap-1">
                                  <div className="flex items-start justify-between gap-2 w-full">
                                    <span
                                      className="font-serif font-black text-xs leading-snug"
                                      style={{ color: titleDef.color }}
                                    >
                                      {titleOption}
                                    </span>
                                    {isSelectedTitle ? (
                                      <span className="text-[9px] font-mono font-black text-amber-200 shrink-0 px-1.5 py-0.5 rounded bg-amber-950/75 border border-amber-400/60">
                                        ACTIVO
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-mono text-emerald-300/90 shrink-0">
                                        EQUIPAR
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10.5px] font-mono font-bold text-emerald-300">
                                    {titleDef.passiveName}: {passiveInfo.summaryLines.join(' • ')}
                                  </span>
                                  <span className="text-[10px] font-sans leading-snug text-slate-300/80">
                                    {titleDef.flavor}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECCIÓN 2: AUREOLA ELEMENTAL */}
            {activeTab === 'AUREOLA' && (
              <div className="min-h-full flex flex-col justify-center py-2 sm:py-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch pb-2">
                  <div className="md:col-span-5 flex flex-col">{renderSovereignCard(true)}</div>

                  <div className="md:col-span-7 flex flex-col">
                    <div
                      className={`p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/40 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.75),0_0_22px_rgba(212,154,58,0.12),inset_0_1px_0_rgba(251,191,36,0.08)] flex-1 flex flex-col min-h-[300px] md:min-h-0`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-amber-500/20">
                        <h4 className="text-xs sm:text-sm font-serif font-black text-amber-300 tracking-wide">
                          AUREOLAS ELEMENTALES OBTENIDAS ({unlockedHaloDefs.length})
                        </h4>
                        <span className="text-[10px] font-mono font-bold text-amber-200 px-2.5 py-0.5 rounded-full bg-amber-950/55 border border-amber-400/45 whitespace-nowrap shrink-0">
                          {rankLabel}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-300/95 font-sans mb-3.5 leading-snug">
                        Activa cualquiera de las aureolas que hayas ganado. Su potencia escala en los niveles 6 y 12.
                      </p>

                      {unlockedHaloDefs.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center rounded-xl bg-[#071329]/75 border border-amber-500/20 text-slate-300/90 text-xs font-sans">
                          <span
                            aria-hidden="true"
                            className="w-12 h-12 rounded-2xl bg-[#040b1a]/90 border border-amber-400/30 flex items-center justify-center mb-3 shadow-[inset_0_0_14px_rgba(212,154,58,0.18)]"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="w-6 h-6 text-amber-300/80"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.65"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="12" cy="12" r="7.5" />
                              <circle cx="12" cy="12" r="3.5" strokeDasharray="2 2.5" />
                            </svg>
                          </span>
                          <span className="block font-serif font-bold text-sm text-amber-100/95 mb-1.5">
                            Aún no has ganado ninguna aureola elemental.
                          </span>
                          <span className="max-w-xs leading-relaxed text-slate-300/85">
                            Cuando consigas aureolas durante tu aventura, aparecerán aquí listas para activar.
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {unlockedHaloDefs.map((c) => {
                            const haloHexKey = c.hex.toLowerCase();
                            const isSelected = equippedHaloColor.toLowerCase() === haloHexKey;
                            const haloPassive = getHaloPassiveAtLevel(c.hex, playerLevel);
                            const rawHaloUrls = getHaloCandidateUrls(haloHexKey);
                            const cachedHaloUrl = getCachedVerifiedUrl(`halo_${haloHexKey}`);
                            const haloItemCandidates = cachedHaloUrl
                              ? [cachedHaloUrl, ...rawHaloUrls.filter((u) => u !== cachedHaloUrl)]
                              : rawHaloUrls;
                            return (
                              <button
                                key={c.hex}
                                type="button"
                                onClick={() => {
                                  const nextHalo = isSelected ? '' : c.hex;
                                  gameAudio.playConfirmSelect();
                                  const nextCustom: MasterCustomizationData = {
                                    ...masterCustomizationRef.current,
                                    avatarColor: nextHalo,
                                  };
                                  masterCustomizationRef.current = nextCustom;
                                  onUpdateMasterCustomization((prev) => ({
                                    ...prev,
                                    avatarColor: nextHalo,
                                  }));
                                }}
                                className={`p-3 rounded-xl border text-left transition transform flex items-start gap-3 active:scale-95 cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#0e1e38]/92 border-amber-400/85 text-amber-100 shadow-[0_0_16px_rgba(212,154,58,0.28),inset_0_0_12px_rgba(212,154,58,0.16)]'
                                    : 'bg-[#071329]/82 border-amber-500/20 text-slate-300 hover:border-amber-400/55 hover:text-white'
                                }`}
                              >
                                <span
                                  className="w-11 h-11 rounded-xl border shrink-0 mt-0.5 flex items-center justify-center overflow-hidden bg-[#040b1a]/95 p-0.5 relative"
                                  style={{
                                    borderColor: isSelected ? 'rgba(240, 192, 90, 0.85)' : `${c.hex}88`,
                                    boxShadow: isSelected
                                      ? `0 0 14px ${c.hex}75, inset 0 0 8px ${c.hex}35`
                                      : `0 0 10px ${c.hex}35`,
                                  }}
                                >
                                  <CachedImage
                                    cacheKey={`halo_${haloHexKey}`}
                                    candidateUrls={haloItemCandidates}
                                    alt={c.label}
                                    loading="eager"
                                    className="w-full h-full object-contain mix-blend-screen scale-110"
                                    style={{
                                      filter: `drop-shadow(0 0 5px ${c.hex})`,
                                    }}
                                    fallbackPlaceholder={
                                      <span
                                        className={`w-full h-full rounded-lg flex items-center justify-center text-sm ${c.bg}`}
                                      >
                                        {c.icon}
                                      </span>
                                    }
                                  />
                                </span>
                                <div className="min-w-0 flex-1 flex flex-col gap-1">
                                  <div className="flex items-start justify-between gap-2 w-full">
                                    <span
                                      className="font-serif font-black text-xs leading-snug truncate"
                                      style={{ color: c.hex }}
                                    >
                                      {c.label}
                                    </span>
                                    {isSelected ? (
                                      <span className="text-[9px] font-mono font-black text-amber-200 shrink-0 px-1.5 py-0.5 rounded bg-amber-950/75 border border-amber-400/60">
                                        ACTIVA
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-mono text-emerald-300/90 shrink-0">
                                        ACTIVAR
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10.5px] font-mono font-bold text-emerald-300">
                                    {c.passiveName}: {haloPassive.summaryLines.join(' • ')}
                                  </span>
                                  <span className="text-[10px] font-sans leading-snug text-slate-300/80">
                                    {c.flavor}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECCIÓN 3: RANURAS ELEMENTALES Y BANCO DE ORBES (ranuras fijas visibles arriba al hacer scroll) */}
            {activeTab === 'ORBES' && (() => {
              const equippedCountByKey = new Map<string, number>();
              for (const eqOrb of masterCustomization.attachedOrbs) {
                const key = (eqOrb.templateId || eqOrb.name || '').trim().toLowerCase();
                if (!key) continue;
                equippedCountByKey.set(key, (equippedCountByKey.get(key) || 0) + 1);
              }

              return (
                <div className="h-full min-h-0 flex flex-col gap-2.5 sm:gap-3">
                  {/* Panel superior fijo: siempre muestra qué orbes están equipados */}
                  <div
                    className={`shrink-0 p-2.5 sm:p-3.5 rounded-2xl border ${blurMd}`}
                    style={GOLD_BOX_SOLID_STYLE}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 mb-2 border-b border-[#d9a848]/25">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <OrbGemIcon className="w-3.5 h-3.5 text-[#f0c05a]" />
                        <h4
                          className="text-[11px] sm:text-xs font-serif font-black tracking-wide uppercase"
                          style={{ color: GOLD_TITLE_COLOR }}
                        >
                          ORBES EQUIPADOS ({masterCustomization.attachedOrbs.length}/{maxSlots})
                        </h4>
                        <span className="hidden md:inline text-[10.5px] text-[#d8ccb4]/85 font-sans">
                          • Potencian permanentemente a tu Soberano
                        </span>
                      </div>
                      {nextSlotUnlockLevel && (
                        <span
                          className="inline-flex items-center gap-1 text-[9.5px] sm:text-[10px] text-[#e8d6ae] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#050b18]/92 border whitespace-nowrap shrink-0"
                          style={{ borderColor: 'rgba(217, 168, 72, 0.42)' }}
                        >
                          <LockIcon className="w-3 h-3 text-[#f0c05a]" />
                          <span>Siguiente ranura: Nv. {nextSlotUnlockLevel}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                      {[0, 1, 2].map((slotIdx) => {
                        const isUnlocked = slotIdx < maxSlots;
                        const attached = orbSlots[slotIdx];
                        const isSelected = selectedSlotIndex === slotIdx;

                        if (!isUnlocked) {
                          const unlockLevel = slotIdx === 0 ? 3 : slotIdx === 1 ? 5 : 7;
                          return (
                            <div
                              key={slotIdx}
                              className="min-h-[58px] sm:min-h-[68px] rounded-xl border border-dashed border-[#d9a848]/32 bg-[#060c18]/72 flex items-center justify-center gap-2 px-2 py-1.5 text-left"
                            >
                              <span
                                aria-hidden="true"
                                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#040b1a]/90 border border-[#d9a848]/30 flex items-center justify-center shrink-0"
                              >
                                <LockIcon className="w-3.5 h-3.5 text-[#d8ccb4]/80" />
                              </span>
                              <div className="min-w-0 leading-tight">
                                <span className="text-[10px] sm:text-xs text-[#efe6d4] font-serif font-bold block">
                                  Ranura {slotIdx + 1}
                                </span>
                                <span className="text-[9px] sm:text-[10px] text-[#e8d6ae]/85 font-mono">
                                  Nv. {unlockLevel}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        if (attached) {
                          const orbCandidateUrls = getOrbAllCandidateUrls(
                            attached.name,
                            attached.element,
                            attached.templateId || attached.id
                          );
                          const attachedEffects = getOrbGameplayEffects(attached);
                          return (
                            <div
                              key={slotIdx}
                              className={`min-h-[58px] sm:min-h-[68px] rounded-xl border flex flex-col justify-between gap-1 px-2 py-1.5 sm:px-2.5 sm:py-2 transition ${
                                isSelected
                                  ? 'bg-[#121e34]/95 border-[#f6dfa2] shadow-[0_0_16px_rgba(218,162,64,0.3)]'
                                  : 'bg-[#0a162c]/92 border-[#d9a848]/58 shadow-[0_4px_14px_rgba(2,6,23,0.65),inset_0_1px_0_rgba(251,191,36,0.1)]'
                              }`}
                            >
                              <div className="flex items-start gap-1.5 sm:gap-2 min-w-0">
                                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg overflow-hidden bg-[#040b1a]/92 border border-[#d9a848]/50 flex items-center justify-center p-0.5 shrink-0">
                                  <CachedImage
                                    cacheKey={getOrbImageCacheKey(
                                      attached.name,
                                      attached.element,
                                      attached.templateId || attached.id
                                    )}
                                    candidateUrls={orbCandidateUrls}
                                    alt={attached.name}
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="flex items-start justify-between gap-1">
                                    <span
                                      className="font-serif font-black text-[10px] sm:text-[11px] leading-snug break-words min-w-0"
                                      style={{ color: GOLD_TITLE_COLOR }}
                                    >
                                      {attached.name}
                                    </span>
                                    <span className="text-[8.5px] font-mono text-[#d8ccb4]/75 shrink-0">
                                      #{slotIdx + 1}
                                    </span>
                                  </div>
                                  <span className="text-[8.5px] sm:text-[9.5px] text-[#e8dcc4] font-mono block mt-0.5">
                                    {attachedEffects.statSummary}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                                <div className="min-w-0 flex-1 [@media(max-height:480px)]:hidden">
                                  <OrbEffectBadges orb={attached} compact />
                                </div>
                                <span className="hidden [@media(max-height:480px)]:inline-flex text-[8px] px-1.5 py-0.5 rounded-full font-serif font-bold border leading-none shrink-0" style={getOrbElementBadgeCss(attached.element)}>
                                  {formatOrbElementLabel(attached.element)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUnequipOrb(slotIdx)}
                                  className={`px-2 py-0.5 rounded-lg text-[9px] sm:text-[9.5px] font-serif font-bold border transition shrink-0 ${GOLD_DESTRUCTIVE_BTN_CLASS}`}
                                >
                                  Quitar
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={slotIdx}
                            type="button"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              setSelectedSlotIndex(isSelected ? null : slotIdx);
                            }}
                            className={`min-h-[58px] sm:min-h-[68px] rounded-xl border border-dashed flex items-center justify-center gap-2 px-2 py-1.5 text-left transition cursor-pointer active:scale-95 ${
                              isSelected
                                ? 'border-[#f0c05a] bg-[#132038]/92 shadow-[0_0_16px_rgba(218,162,64,0.28)]'
                                : 'border-[#d9a848]/45 hover:border-[#f0c05a]/80 bg-[#060c18]/75'
                            }`}
                          >
                            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[#d9a848]/45 bg-[#0a101e]/85 flex items-center justify-center text-sm sm:text-base text-[#f0c05a] font-bold leading-none shrink-0">
                              ＋
                            </span>
                            <div className="min-w-0 leading-tight">
                              <span
                                className="text-[10px] sm:text-xs font-serif font-bold block"
                                style={{ color: GOLD_TITLE_COLOR }}
                              >
                                Ranura {slotIdx + 1} Libre
                              </span>
                              <span className="text-[9px] sm:text-[10px] text-[#e2d6be]/90 block">
                                {isSelected ? 'Elige un orbe abajo' : 'Toca para elegir'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Banco inferior con scroll independiente y barra dorada visible */}
                  <div
                    className={`flex-1 min-h-0 flex flex-col p-3 sm:p-4 rounded-2xl border ${blurMd}`}
                    style={GOLD_BOX_SOLID_STYLE}
                  >
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#d9a848]/25">
                      <h4
                        className="text-[11px] sm:text-xs font-serif font-black tracking-wide uppercase"
                        style={{ color: GOLD_TITLE_COLOR }}
                      >
                        BANCO DE ORBES DISPONIBLES ({orbBank.length})
                      </h4>
                      <div className="flex items-center gap-1.5">
                        {selectedSlotIndex !== null && (
                          <span className="text-[9.5px] sm:text-[10px] text-[#090d16] bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] font-mono font-black px-2.5 py-0.5 rounded-full border border-[#f6dfa2] animate-pulse whitespace-nowrap">
                            Engarzando en Ranura {selectedSlotIndex + 1}
                          </span>
                        )}
                      </div>
                    </div>

                    {orbBank.length === 0 ? (
                      <div
                        className="flex-1 py-8 px-6 flex flex-col items-center justify-center text-center rounded-xl border text-[#e2d6be] text-xs font-sans"
                        style={GOLD_PANEL_INNER_STYLE}
                      >
                        <span
                          aria-hidden="true"
                          className="w-11 h-11 rounded-2xl bg-[#040b1a]/90 border border-[#d9a848]/35 flex items-center justify-center mb-2.5"
                        >
                          <OrbGemIcon className="w-5 h-5 text-[#f0c05a]" />
                        </span>
                        <span
                          className="block font-serif font-bold text-sm mb-1"
                          style={{ color: GOLD_TITLE_COLOR }}
                        >
                          No tienes orbes disponibles en tu banco.
                        </span>
                        <span className="max-w-md leading-relaxed text-[#d8ccb4]/90">
                          Gana batallas en la Callejuela o compra orbes en la Tienda de Solomon.
                        </span>
                      </div>
                    ) : maxSlots === 0 ? (
                      <div
                        className="flex-1 py-8 px-6 flex flex-col items-center justify-center text-center rounded-xl border text-[#e8d6ae] text-xs font-sans"
                        style={GOLD_PANEL_INNER_STYLE}
                      >
                        <span
                          className="inline-flex items-center gap-1.5 font-serif font-bold text-sm mb-1"
                          style={{ color: GOLD_TITLE_COLOR }}
                        >
                          <LockIcon className="w-4 h-4 text-[#f0c05a]" />
                          <span>Las ranuras de la Ficha Maestra están bloqueadas.</span>
                        </span>
                        <span className="text-[#e2d6be]/90 max-w-md leading-relaxed">
                          Alcanza el Nivel 3 venciendo duelistas en la Callejuela para desbloquear tu primera ranura.
                        </span>
                      </div>
                    ) : (
                      <div
                        className={`flex-1 min-h-0 overflow-y-auto touch-pan-y pr-1.5 ${GOLD_SCROLLBAR_CLASS}`}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pb-1">
                          {orbBank.map((orb, oIdx) => {
                            const orbCandidateUrls = getOrbAllCandidateUrls(
                              orb.name,
                              orb.element,
                              orb.templateId || orb.id
                            );
                            const isLevelLocked = Boolean(
                              orb.minHeroLevel && playerLevel < orb.minHeroLevel
                            );
                            const effectsInfo = getOrbGameplayEffects(orb);
                            const matchKey = (orb.templateId || orb.name || '').trim().toLowerCase();
                            const equippedCopies = equippedCountByKey.get(matchKey) || 0;
                            return (
                              <button
                                key={orb.id || `orb_${oIdx}`}
                                type="button"
                                onClick={() => handleEquipOrb(orb)}
                                className={`p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-all duration-150 active:scale-[0.98] ${
                                  isLevelLocked
                                    ? 'border-[#d9a848]/22 bg-[#060c18]/70 opacity-75 cursor-not-allowed'
                                    : equippedCopies > 0
                                    ? 'border-[#f0c05a]/55 hover:border-[#f6dfa2] bg-[#0e1a2f]/90 hover:bg-[#13223d]/95 cursor-pointer shadow-[0_4px_14px_rgba(2,6,23,0.6),inset_0_0_0_1px_rgba(240,192,90,0.12)]'
                                    : 'border-[#d9a848]/30 hover:border-[#f0c05a]/75 bg-[#0a101e]/86 hover:bg-[#101b30]/92 cursor-pointer shadow-[0_4px_12px_rgba(2,6,23,0.55)]'
                                }`}
                              >
                                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#040b1a]/92 border border-[#d9a848]/38 flex items-center justify-center shrink-0 p-0.5 mt-0.5">
                                  <CachedImage
                                    cacheKey={getOrbImageCacheKey(
                                      orb.name,
                                      orb.element,
                                      orb.templateId || orb.id
                                    )}
                                    candidateUrls={orbCandidateUrls}
                                    alt={orb.name}
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <span
                                      className="font-serif font-bold text-xs leading-snug break-words min-w-0"
                                      style={{ color: GOLD_TITLE_COLOR }}
                                    >
                                      {orb.name}
                                    </span>
                                    <span
                                      className="text-[8.5px] px-1.5 py-0.5 rounded-full border font-serif font-bold shrink-0 leading-none"
                                      style={getOrbElementBadgeCss(orb.element)}
                                    >
                                      {formatOrbElementLabel(orb.element)}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span className="text-[10px] text-[#e8d6ae] font-mono font-bold">
                                      {effectsInfo.statSummary}
                                    </span>
                                    {equippedCopies > 0 && (
                                      <span className="text-[8.5px] px-1.5 py-0.5 rounded-full bg-[#241b0c]/92 border border-[#d9a848]/55 text-[#f5d27b] font-mono font-bold leading-none whitespace-nowrap">
                                        {equippedCopies === 1
                                          ? 'Equipado'
                                          : `Equipado ×${equippedCopies}`}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[9.5px] text-[#e2d6be]/90 font-sans leading-snug block mt-0.5">
                                    {effectsInfo.fullDescription}
                                  </span>
                                  <OrbEffectBadges orb={orb} compact className="mt-1" />
                                  {isLevelLocked && (
                                    <span className="inline-flex items-center gap-1 text-[9px] text-[#f0c05a] font-mono font-bold mt-1">
                                      <LockIcon className="w-3 h-3 text-[#f0c05a]" />
                                      <span>Req. Nivel {orb.minHeroLevel}</span>
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </MenuSectionOverlay>
    </MenuScreenShell>
  );
}
