import React, { useState, useRef } from 'react';
import { gameAudio, isAndroidDevice } from './utils';
import {
  ESCAPE_PRIORITY,
  GOLD_BOX_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TAB_ACTIVE_CLASS,
  GOLD_TAB_INACTIVE_CLASS,
  GOLD_TITLE_COLOR,
  MenuHeader,
  MenuScreenShell,
  MenuSectionOverlay,
  useEscapeLayer,
} from './MenuShell';
import { DieData, Orb } from './types';
import { CatalogSpell } from './gameCatalogData';
import { OrbThumbnailProps } from './OrbThumbnail';
import { useShopTransactions } from './useShopTransactions';
import {
  ShopBuyDicePanel,
  ShopSellDicePanel,
  ShopBuyOrbsPanel,
  ShopSellOrbsPanel,
  ShopBuySpellsPanel,
} from './ShopCatalogPanels';

export interface ShopViewProps {
  playerGold: number;
  setPlayerGold: React.Dispatch<React.SetStateAction<number>>;
  playerDeck: DieData[];
  setPlayerDeck: React.Dispatch<React.SetStateAction<DieData[]>>;
  orbBank: Orb[];
  setOrbBank: React.Dispatch<React.SetStateAction<Orb[]>>;
  unlockedSpells: string[];
  setUnlockedSpells: React.Dispatch<React.SetStateAction<string[]>>;
  maxSpellSlots: number;
  setMaxSpellSlots: React.Dispatch<React.SetStateAction<number>>;
  playerLevel?: number;
  isModalActive?: boolean;
  onClose: () => void;
  GRIMOIRE_SPELLS: Record<string, CatalogSpell>;
  ELEMENT_ORBS: Orb[];
  OrbThumbnail: React.FC<OrbThumbnailProps>;
  GoldCoinIcon: React.FC<{ size?: number }>;
  FullscreenShopBackground: React.FC;
  MAIN_CDN_BASE: string;
  MAIN_RAW_BASE: string;
}

export const ShopView: React.FC<ShopViewProps> = ({
  playerGold,
  setPlayerGold,
  playerDeck,
  setPlayerDeck,
  orbBank,
  setOrbBank,
  unlockedSpells,
  setUnlockedSpells,
  maxSpellSlots,
  setMaxSpellSlots,
  playerLevel = 1,
  isModalActive = false,
  onClose,
  GRIMOIRE_SPELLS,
  ELEMENT_ORBS,
  OrbThumbnail,
  GoldCoinIcon,
  FullscreenShopBackground,
  MAIN_CDN_BASE,
  MAIN_RAW_BASE,
}) => {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const [shopMode, setShopMode] = useState<'BUY' | 'SELL'>('BUY');
  const [shopCatalogTab, setShopCatalogTab] = useState<'dados' | 'orbes' | 'hechizos'>('dados');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isModalOpenRef = useRef(false);
  isModalOpenRef.current = isModalOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEscapeLayer({
    enabled: !isModalActive && isModalOpen,
    priority: ESCAPE_PRIORITY.SCREEN_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      isModalOpenRef.current = false;
      setIsModalOpen(false);
    },
  });

  useEscapeLayer({
    enabled: !isModalActive,
    priority: ESCAPE_PRIORITY.SCREEN,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      onCloseRef.current();
    },
  });

  const {
    localNotification,
    sellableDice,
    sellingDieKeys,
    sellingOrbKeys,
    buyDie,
    sellDie,
    buyOrb,
    sellOrb,
    buySpellSlot,
    learnSpell,
  } = useShopTransactions({
    playerGold,
    setPlayerGold,
    playerDeck,
    setPlayerDeck,
    orbBank,
    setOrbBank,
    unlockedSpells,
    setUnlockedSpells,
    maxSpellSlots,
    setMaxSpellSlots,
    playerLevel,
  });

  const goldBalancePill = (
    <div
      className={`inline-flex items-center justify-center gap-2 h-9 sm:h-10 px-3.5 sm:px-4 rounded-full border ${blurMd}`}
      style={{
        backgroundColor: 'rgba(4, 11, 26, 0.9)',
        borderColor: 'rgba(217, 168, 72, 0.45)',
        boxShadow: '0 0 28px rgba(2, 6, 23, 0.85), 0 0 14px rgba(212, 154, 58, 0.16)',
      }}
    >
      <GoldCoinIcon size={16} />
      <span className="font-mono font-black text-[#f0c05a] text-[11px] sm:text-xs tracking-wider leading-none whitespace-nowrap">
        {playerGold.toLocaleString('en-US')} ORO
      </span>
    </div>
  );

  const sharedBackButtonProps = {
    variant: 'pill' as const,
    tone: 'gold' as const,
    label: 'VOLVER',
    ariaLabel: 'Volver',
    className: 'h-9 sm:h-10',
  };

  return (
    <MenuScreenShell
      positioning="absolute"
      zIndexClass="z-20"
      background={<FullscreenShopBackground />}
      vignetteClassName="from-transparent via-[#020617]/30 to-[#020617]/85"
    >
      {!isModalOpen && (
        <>
          <MenuHeader
            eyebrow="BAZAR MÍSTICO"
            eyebrowColor={GOLD_EYEBROW_COLOR}
            title="LA TIENDA DE SALOMÓN"
            titleColor={GOLD_TITLE_COLOR}
            boxed
            boxBorderClass="border-amber-400/45"
            boxStyle={GOLD_BOX_STYLE}
            rightActions={goldBalancePill}
            onBack={onClose}
            backButtonProps={sharedBackButtonProps}
          />

          <div className="relative z-10 w-full max-w-5xl flex-1 flex items-center justify-center pointer-events-none" />

          <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center pb-2 sm:pb-4 pointer-events-auto gap-3.5 sm:gap-4">
            <div
              className={`w-full max-w-md px-5 py-2.5 rounded-2xl border ${blurMd} text-center animate-fadeIn`}
              style={GOLD_BOX_STYLE}
            >
              <span className="text-xs sm:text-[13px] font-serif font-semibold text-[#f3ecdc] tracking-wide">
                «¿Qué quieres hacer hoy, viajero?»
              </span>
            </div>

            <div className="flex items-center justify-center gap-4 sm:gap-6 w-full max-w-lg">
              <button
                type="button"
                onClick={() => {
                  setShopMode('BUY');
                  setIsModalOpen(true);
                  gameAudio.playConfirmSelect();
                }}
                className={`flex-1 flex items-center justify-center py-2.5 sm:py-3 px-6 sm:px-8 rounded-xl border transition-all duration-200 transform ${GOLD_PRIMARY_BTN_CLASS}`}
                aria-label="Comprar"
              >
                <span className="font-serif font-black tracking-[0.14em] text-xs sm:text-sm uppercase">
                  COMPRAR
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShopMode('SELL');
                  setShopCatalogTab('dados');
                  setIsModalOpen(true);
                  gameAudio.playConfirmSelect();
                }}
                className={`flex-1 flex items-center justify-center py-2.5 sm:py-3 px-6 sm:px-8 rounded-xl border transition-all duration-200 transform ${GOLD_SECONDARY_BTN_CLASS} ${blurMd}`}
                aria-label="Vender"
              >
                <span className="font-serif font-black tracking-[0.14em] text-xs sm:text-sm uppercase">
                  VENDER
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      <MenuSectionOverlay
        isOpen={isModalOpen}
        backdropTone="subtle"
        onClose={() => setIsModalOpen(false)}
        header={
          <>
            {localNotification && (
              <div className="fixed top-2.5 sm:top-3 left-1/2 -translate-x-1/2 z-[120] w-auto max-w-[min(360px,calc(100vw-12rem))] sm:max-w-md pointer-events-none animate-fadeIn">
                <div
                  className={`px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-2xl border bg-[#040b1a]/95 shadow-2xl ${blurMd} text-[11px] sm:text-xs font-serif font-bold tracking-wide text-left flex items-center gap-2`}
                  style={{
                    borderColor: `${localNotification.color}95`,
                    color: localNotification.color,
                    boxShadow: `0 0 24px ${localNotification.color}40`,
                  }}
                >
                  <span className="shrink-0">
                    {localNotification.color === '#ef4444' ? (
                      <span className="text-base">⚠️</span>
                    ) : (
                      <GoldCoinIcon size={18} />
                    )}
                  </span>
                  <div className="leading-snug">{localNotification.text}</div>
                </div>
              </div>
            )}

            <MenuHeader
              eyebrow={`BAZAR DE SALOMÓN • ${shopMode === 'BUY' ? 'ADQUISICIONES' : 'VENTA Y TRUEQUE'}`}
              eyebrowColor={GOLD_EYEBROW_COLOR}
              title={shopMode === 'BUY' ? 'COMPRAR ARTÍCULOS' : 'VENDER PERTENENCIAS'}
              titleColor={GOLD_TITLE_COLOR}
              boxed
              boxBorderClass="border-amber-400/45"
              boxStyle={GOLD_BOX_STYLE}
              rightActions={goldBalancePill}
              onBack={() => setIsModalOpen(false)}
              backButtonProps={sharedBackButtonProps}
              stopPropagation
            />
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
          {[
            { id: 'dados' as const, title: 'DADOS DE COMBATE' },
            { id: 'orbes' as const, title: 'ORBES ELEMENTALES' },
            ...(shopMode === 'BUY'
              ? [{ id: 'hechizos' as const, title: 'HECHIZOS Y RANURAS' }]
              : []),
          ].map((tab) => {
            const isActive =
              shopCatalogTab === tab.id ||
              (shopMode === 'SELL' && shopCatalogTab === 'hechizos' && tab.id === 'dados');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setShopCatalogTab(tab.id);
                  gameAudio.playCrispClick();
                }}
                className={`py-1.5 px-3.5 rounded-xl font-serif font-black text-xs uppercase tracking-wider transition-all duration-150 border cursor-pointer ${blurMd} ${
                  isActive ? GOLD_TAB_ACTIVE_CLASS : GOLD_TAB_INACTIVE_CLASS
                }`}
              >
                {tab.title}
              </button>
            );
          })}
        </div>

        <div className="w-full">
          {(shopCatalogTab === 'dados' ||
            (shopMode === 'SELL' && shopCatalogTab === 'hechizos')) &&
            (shopMode === 'BUY' ? (
              <ShopBuyDicePanel
                blurMd={blurMd}
                GoldCoinIcon={GoldCoinIcon}
                onBuyDie={buyDie}
              />
            ) : (
              <ShopSellDicePanel
                sellableDice={sellableDice}
                sellingDieKeys={sellingDieKeys}
                blurMd={blurMd}
                GoldCoinIcon={GoldCoinIcon}
                onSellDie={sellDie}
              />
            ))}

          {shopCatalogTab === 'orbes' &&
            (shopMode === 'BUY' ? (
              <ShopBuyOrbsPanel
                ELEMENT_ORBS={ELEMENT_ORBS}
                playerLevel={playerLevel}
                blurMd={blurMd}
                OrbThumbnail={OrbThumbnail}
                GoldCoinIcon={GoldCoinIcon}
                onBuyOrb={buyOrb}
              />
            ) : (
              <ShopSellOrbsPanel
                orbBank={orbBank}
                sellingOrbKeys={sellingOrbKeys}
                blurMd={blurMd}
                OrbThumbnail={OrbThumbnail}
                GoldCoinIcon={GoldCoinIcon}
                onSellOrb={sellOrb}
              />
            ))}

          {shopCatalogTab === 'hechizos' && shopMode === 'BUY' && (
            <ShopBuySpellsPanel
              GRIMOIRE_SPELLS={GRIMOIRE_SPELLS}
              unlockedSpells={unlockedSpells}
              maxSpellSlots={maxSpellSlots}
              playerLevel={playerLevel}
              blurMd={blurMd}
              MAIN_CDN_BASE={MAIN_CDN_BASE}
              MAIN_RAW_BASE={MAIN_RAW_BASE}
              GoldCoinIcon={GoldCoinIcon}
              onBuySpellSlot={buySpellSlot}
              onLearnSpell={learnSpell}
            />
          )}
        </div>
      </MenuSectionOverlay>
    </MenuScreenShell>
  );
};

export default ShopView;
