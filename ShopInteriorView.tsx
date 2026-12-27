import React, { useMemo } from 'react';
import { ShopInterior, ShopDialogueData } from './ShopInterior';
import { TypewriterDialogue } from './TypewriterDialogue';
import { ThreeSceneCleanup } from './ThreeSceneCleanup';
import { InteriorViewShell } from './InteriorViewShell';
import { virtualInput } from './virtualInput';

const SHOP_CANVAS_CAMERA = {
  position: [0, 9.2, 16.5] as [number, number, number],
  lookAt: [0, 1.3, 2.9] as [number, number, number],
  fov: 45,
  near: 0.5,
  far: 90,
};

export interface ShopInteriorViewProps {
  playerName: string;
  isModalActive: boolean;
  shopActiveDialogue: ShopDialogueData | null;
  setShopActiveDialogue: (d: ShopDialogueData | null) => void;
  onOpenStoreCatalog: () => void;
  onExitShop: () => void;
  onOpenGameMenu?: () => void;
}

export const ShopInteriorView: React.FC<ShopInteriorViewProps> = ({
  playerName,
  isModalActive,
  shopActiveDialogue,
  setShopActiveDialogue,
  onOpenStoreCatalog,
  onExitShop,
  onOpenGameMenu,
}) => {
  const shopSceneContent = useMemo(
    () => (
      <>
        <ThreeSceneCleanup isSharedCanvas />
        <ShopInterior
          playerName={playerName}
          isModalActive={isModalActive}
          activeDialogue={shopActiveDialogue}
          setActiveDialogue={setShopActiveDialogue}
          onOpenStoreCatalog={onOpenStoreCatalog}
          onExitShop={onExitShop}
        />
      </>
    ),
    [
      playerName,
      isModalActive,
      shopActiveDialogue,
      setShopActiveDialogue,
      onOpenStoreCatalog,
      onExitShop,
    ]
  );

  return (
    <InteriorViewShell
      sceneKey="shop_interior"
      camera={SHOP_CANVAS_CAMERA}
      sceneContent={shopSceneContent}
      isHudVisible={!shopActiveDialogue && !isModalActive}
      onOpenGameMenu={onOpenGameMenu}
      isDialogueOpen={Boolean(shopActiveDialogue && !isModalActive)}
      onCloseDialogue={() => setShopActiveDialogue(null)}
      dialogue={
        shopActiveDialogue && (
          <TypewriterDialogue
            speaker={shopActiveDialogue.speaker}
            role={shopActiveDialogue.role}
            fullText={shopActiveDialogue.text}
            avatarIcon="💎"
            avatarImgUrl={shopActiveDialogue.avatarImgUrl}
            candidateAvatarUrls={shopActiveDialogue.candidateAvatarUrls}
            color="#c084fc"
            actionText={shopActiveDialogue.actionText}
            onAction={() => {
              virtualInput.reset();
              if (shopActiveDialogue.action) shopActiveDialogue.action();
            }}
            onClose={() => {
              virtualInput.reset();
              setShopActiveDialogue(null);
            }}
          />
        )
      }
    />
  );
};

export default ShopInteriorView;
