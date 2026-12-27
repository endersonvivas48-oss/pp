import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SpecialHexRune, UnitData } from './types';
import { useViewportMetrics } from './utils';
import {
  CombatHudUserPrefs,
  createDefaultCombatHudPrefs,
  subscribeOpenCombatHudEditor,
  useCombatHudPrefs,
} from './combatHudPrefsStore';

export type BattleCameraMode = 'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC';

export interface CombatCameraState {
  battleCameraMode: BattleCameraMode;
  boardRotation: number;
  manualHideHealthBars: boolean;
  creatureMode: boolean;
}

export interface CombatCameraActions {
  setBattleCameraMode: React.Dispatch<React.SetStateAction<BattleCameraMode>>;
  setBoardRotation: React.Dispatch<React.SetStateAction<number>>;
  setManualHideHealthBars: React.Dispatch<React.SetStateAction<boolean>>;
  setCreatureMode: React.Dispatch<React.SetStateAction<boolean>>;
  rotateLeft: () => void;
  rotateRight: () => void;
  resetRotation: () => void;
  cycleCameraMode: () => void;
  toggleHealthBars: () => void;
  toggleCreatureMode: () => void;
}

export interface CombatHoverState {
  hoveredUnit: UnitData | null;
  hoveredSpecialRune: SpecialHexRune | null;
}

export interface CombatHoverActions {
  setHoveredUnit: React.Dispatch<React.SetStateAction<UnitData | null>>;
  setHoveredSpecialRune: React.Dispatch<React.SetStateAction<SpecialHexRune | null>>;
}

export interface CombatHudEditorContextValue {
  isHudLayoutEditorOpen: boolean;
  setIsHudLayoutEditorOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export type ActiveCombatHudDrawer = 'none' | 'grimoire' | 'crests' | 'log' | 'spell_aim';

export interface CombatHudDrawerContextValue {
  activeHudDrawer: ActiveCombatHudDrawer;
  setActiveHudDrawer: React.Dispatch<React.SetStateAction<ActiveCombatHudDrawer>>;
}

const CombatCameraStateContext: React.Context<CombatCameraState> =
  createContext<CombatCameraState>({
    battleCameraMode: 'TACTICAL',
    boardRotation: 0,
    manualHideHealthBars: true,
    creatureMode: false,
  });

const CombatCameraActionsContext: React.Context<CombatCameraActions | null> =
  createContext<CombatCameraActions | null>(null);

const CombatHoverStateContext: React.Context<CombatHoverState> = createContext<CombatHoverState>({
  hoveredUnit: null,
  hoveredSpecialRune: null,
});

const CombatHoverActionsContext: React.Context<CombatHoverActions | null> =
  createContext<CombatHoverActions | null>(null);

const CombatHudEditorContext: React.Context<CombatHudEditorContextValue> =
  createContext<CombatHudEditorContextValue>({
    isHudLayoutEditorOpen: false,
    setIsHudLayoutEditorOpen: () => {},
  });

const CombatHudDrawerContext: React.Context<CombatHudDrawerContextValue> =
  createContext<CombatHudDrawerContextValue>({
    activeHudDrawer: 'none',
    setActiveHudDrawer: () => {},
  });

export function resolveLiveHoveredUnit(
  hoveredUnit: UnitData | null,
  units: readonly UnitData[]
): UnitData | null {
  if (!hoveredUnit) return null;
  const liveUnit = units.find((u) => u.id === hoveredUnit.id);
  return liveUnit && liveUnit.hpActual > 0 ? liveUnit : null;
}

export const CombatUiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [battleCameraMode, setBattleCameraMode] = useState<BattleCameraMode>('TACTICAL');
  const [boardRotation, setBoardRotation] = useState<number>(0);
  const [manualHideHealthBars, setManualHideHealthBars] = useState<boolean>(true);
  const [creatureMode, setCreatureMode] = useState<boolean>(false);

  const [hoveredUnit, setHoveredUnitRaw] = useState<UnitData | null>(null);
  const [hoveredSpecialRune, setHoveredSpecialRune] = useState<SpecialHexRune | null>(null);
  const [isHudLayoutEditorOpen, setIsHudLayoutEditorOpen] = useState<boolean>(false);
  const [activeHudDrawer, setActiveHudDrawer] = useState<ActiveCombatHudDrawer>('none');

  const setHoveredUnit = useCallback<React.Dispatch<React.SetStateAction<UnitData | null>>>(
    (value) => {
      setHoveredUnitRaw((prev) => {
        const next = typeof value === 'function' ? value(prev) : value;
        if (!next || next.hpActual <= 0) return null;
        return next;
      });
    },
    []
  );

  useEffect(() => {
    return subscribeOpenCombatHudEditor(() => {
      setIsHudLayoutEditorOpen(true);
    });
  }, []);

  const rotateLeft = useCallback(() => {
    setBoardRotation((prev) => prev - Math.PI / 3);
  }, []);

  const rotateRight = useCallback(() => {
    setBoardRotation((prev) => prev + Math.PI / 3);
  }, []);

  const resetRotation = useCallback(() => {
    setBoardRotation(0);
  }, []);

  const cycleCameraMode = useCallback(() => {
    setBattleCameraMode((prev) =>
      prev === 'TACTICAL' ? 'ISOMETRIC' : prev === 'ISOMETRIC' ? 'CINEMATIC' : 'TACTICAL'
    );
  }, []);

  const toggleHealthBars = useCallback(() => {
    setManualHideHealthBars((prev) => !prev);
  }, []);

  const toggleCreatureMode = useCallback(() => {
    setCreatureMode((prev) => !prev);
  }, []);

  const cameraState = useMemo(
    () => ({ battleCameraMode, boardRotation, manualHideHealthBars, creatureMode }),
    [battleCameraMode, boardRotation, manualHideHealthBars, creatureMode]
  );

  const cameraActions = useMemo<CombatCameraActions>(
    () => ({
      setBattleCameraMode,
      setBoardRotation,
      setManualHideHealthBars,
      setCreatureMode,
      rotateLeft,
      rotateRight,
      resetRotation,
      cycleCameraMode,
      toggleHealthBars,
      toggleCreatureMode,
    }),
    [rotateLeft, rotateRight, resetRotation, cycleCameraMode, toggleHealthBars, toggleCreatureMode]
  );

  const hoverState = useMemo(
    () => ({ hoveredUnit, hoveredSpecialRune }),
    [hoveredUnit, hoveredSpecialRune]
  );

  const hoverActions = useMemo<CombatHoverActions>(
    () => ({ setHoveredUnit, setHoveredSpecialRune }),
    [setHoveredUnit]
  );

  const hudEditorValue = useMemo<CombatHudEditorContextValue>(
    () => ({ isHudLayoutEditorOpen, setIsHudLayoutEditorOpen }),
    [isHudLayoutEditorOpen]
  );

  const hudDrawerValue = useMemo<CombatHudDrawerContextValue>(
    () => ({ activeHudDrawer, setActiveHudDrawer }),
    [activeHudDrawer]
  );

  return (
    <CombatCameraActionsContext.Provider value={cameraActions}>
      <CombatCameraStateContext.Provider value={cameraState}>
        <CombatHoverActionsContext.Provider value={hoverActions}>
          <CombatHoverStateContext.Provider value={hoverState}>
            <CombatHudEditorContext.Provider value={hudEditorValue}>
              <CombatHudDrawerContext.Provider value={hudDrawerValue}>
                {children}
              </CombatHudDrawerContext.Provider>
            </CombatHudEditorContext.Provider>
          </CombatHoverStateContext.Provider>
        </CombatHoverActionsContext.Provider>
      </CombatCameraStateContext.Provider>
    </CombatCameraActionsContext.Provider>
  );
};

export function useCombatCameraState(): CombatCameraState {
  return useContext(CombatCameraStateContext) as CombatCameraState;
}

export function useCombatCameraActions(): CombatCameraActions | null {
  return useContext(CombatCameraActionsContext) as CombatCameraActions | null;
}

export function useCombatHoverState(): CombatHoverState {
  return useContext(CombatHoverStateContext) as CombatHoverState;
}

export function useCombatHoverActions(): CombatHoverActions | null {
  return useContext(CombatHoverActionsContext) as CombatHoverActions | null;
}

export function useCombatHudEditor(): CombatHudEditorContextValue {
  return useContext(CombatHudEditorContext) as CombatHudEditorContextValue;
}

export function useCombatHudDrawer(): CombatHudDrawerContextValue {
  return useContext(CombatHudDrawerContext) as CombatHudDrawerContextValue;
}

export const COMMAND_WHEEL_BASE_W = 284;
export const COMMAND_WHEEL_BASE_H = 268;
export const COMMAND_LIST_BASE_W = 232;
export const COMMAND_LIST_BASE_H = 248;
export const COMMAND_WHEEL_TOUCH_BASE_W = 304;
export const COMMAND_WHEEL_TOUCH_BASE_H = 316;
export const COMMAND_LIST_TOUCH_BASE_W = 272;
export const COMMAND_LIST_TOUCH_BASE_H = 316;

export interface CombatHudLayoutMetrics {
  vw: number;
  vh: number;
  isCompactHud: boolean;
  isShortViewport: boolean;
  enemyTopClearancePx: number;
  topSafePx: number;
  bottomBarHeight: number;
  wheelBaseW: number;
  wheelBaseH: number;
  autoWheelScale: number;
  wheelScale: number;
  wheelLeftPx: number;
  wheelBottomPx: number;
  wheelMinLeftPx: number;
  wheelMaxLeftPx: number;
  wheelMinBottomPx: number;
  wheelMaxBottomPx: number;
  wheelVisualWidth: number;
  wheelVisualHeight: number;
  shortcutsLeftPx: number;
  shortcutsBottomPx: number;
  shortcutsMinLeftPx: number;
  shortcutsMaxLeftPx: number;
  shortcutsMinBottomPx: number;
  shortcutsMaxBottomPx: number;
  masterPortraitSize: number;
  masterInfoW: number;
  partyPortraitW: number;
  partyPortraitH: number;
  partyBarW: number;
  partyGapPx: number;
  partyShowName: boolean;
  partyRightPadPx: number;
  rightRailWidth: number;
  inspectRightPx: number;
  inspectWidth: number;
  inspectImgHeight: number;
  corridorLeftPx: number;
  corridorRightPx: number;
  corridorWidth: number;
}

export function computeCombatHudLayout(
  vw: number,
  vh: number,
  partyCount: number,
  userPrefs: CombatHudUserPrefs = createDefaultCombatHudPrefs(),
  isTouchInput = false,
  enemySummonCount = 0
): CombatHudLayoutMetrics {
  const safeW = Math.max(320, vw || 1280);
  const safeH = Math.max(260, vh || 720);
  const isCompactHud = safeW < 820 || safeH < 480;
  const isShortViewport = safeH < 520;

  const topSafePx = safeH < 430 || safeW < 700 ? 48 : safeH < 560 ? 54 : 62;
  // Barra inferior compacta de 2 botones directos (Historial + Rendirse)
  const bottomBarHeight = isTouchInput ? 34 : 30;

  // Altura real del bloque enemigo superior izquierdo (Soberano + miniaturas de criaturas)
  const enemyTopOffsetPx = isShortViewport ? 6 : 12;
  const enemyMasterH = isShortViewport ? 48 : safeW < 768 ? 56 : 66;
  const enemyThumbsH =
    enemySummonCount > 0 ? (isShortViewport ? 44 : isCompactHud ? 50 : 60) + (isShortViewport ? 6 : 8) : 0;
  const enemyBlockBottomPx = enemyTopOffsetPx + enemyMasterH + enemyThumbsH;
  const enemyTopClearancePx = enemyBlockBottomPx + (isShortViewport ? 18 : 26);

  const edgeSafeX = isTouchInput ? 12 : safeW < 768 ? 8 : 6;
  const defaultWheelLeftPx = safeW < 640 ? 22 : safeW < 900 ? 34 : 44;
  const defaultWheelBottomPx = bottomBarHeight + (safeH < 430 ? 20 : safeH < 560 ? 44 : 74);

  const estShortcutsW = isTouchInput ? 176 : 186;
  const shortcutsMinLeftPx = edgeSafeX;
  const shortcutsMaxLeftPx = Math.max(edgeSafeX, safeW - estShortcutsW - edgeSafeX);
  const shortcutsMinBottomPx = 6;
  const shortcutsMaxBottomPx = Math.max(6, safeH - 36);

  const shortcutsLeftPx =
    userPrefs.shortcutsAnchor.leftRatio !== null
      ? Math.round(
          shortcutsMinLeftPx +
            Math.max(0, Math.min(1, userPrefs.shortcutsAnchor.leftRatio)) *
              (shortcutsMaxLeftPx - shortcutsMinLeftPx)
        )
      : Math.min(shortcutsMaxLeftPx, Math.max(shortcutsMinLeftPx, defaultWheelLeftPx));

  const shortcutsBottomPx =
    userPrefs.shortcutsAnchor.bottomRatio !== null
      ? Math.round(
          shortcutsMinBottomPx +
            Math.max(0, Math.min(1, userPrefs.shortcutsAnchor.bottomRatio)) *
              (shortcutsMaxBottomPx - shortcutsMinBottomPx)
        )
      : 6;

  const isListStyle = userPrefs.wheelStyle === 'LIST';
  const gapExtraH = isListStyle
    ? userPrefs.buttonGapLevel === 2
      ? 20
      : userPrefs.buttonGapLevel === 0
      ? -14
      : 0
    : userPrefs.buttonGapLevel === 2
    ? 22
    : userPrefs.buttonGapLevel === 0
    ? -16
    : 0;
  const wheelBaseW = isListStyle
    ? isTouchInput
      ? COMMAND_LIST_TOUCH_BASE_W
      : COMMAND_LIST_BASE_W
    : isTouchInput
    ? COMMAND_WHEEL_TOUCH_BASE_W
    : COMMAND_WHEEL_BASE_W;
  const wheelBaseH =
    (isListStyle
      ? isTouchInput
        ? COMMAND_LIST_TOUCH_BASE_H
        : COMMAND_LIST_BASE_H
      : isTouchInput
      ? COMMAND_WHEEL_TOUCH_BASE_H
      : COMMAND_WHEEL_BASE_H) + gapExtraH;

  const usableH = Math.max(150, safeH - topSafePx - bottomBarHeight);
  const wheelAnchoredLeft =
    userPrefs.wheelAnchor.leftRatio === null || userPrefs.wheelAnchor.leftRatio < 0.45;
  const shortcutsBarTopFromBottom = shortcutsBottomPx + (isTouchInput ? 34 : 30);
  const minSafeWheelBottom =
    wheelAnchoredLeft && shortcutsLeftPx < safeW * 0.5
      ? Math.max(bottomBarHeight + 6, shortcutsBarTopFromBottom)
      : 8;

  const widthBudgetRatio = isTouchInput ? (safeW < 520 ? 0.62 : 0.44) : 0.30;
  const heightBudgetRatio = isTouchInput ? 0.92 : 0.62;
  const widthWheelScale = (safeW * widthBudgetRatio) / wheelBaseW;
  const heightWheelScale = (usableH * heightBudgetRatio) / wheelBaseH;
  const autoWheelScale = Math.min(
    1.04,
    Math.max(isTouchInput ? 0.66 : 0.56, Math.min(widthWheelScale, heightWheelScale))
  );

  // Garantizar que la rueda de COMANDOS + ROTAR nunca colisione con las tarjetas enemigas ni con la barra inferior
  const availableLeftCorridorH = Math.max(
    148,
    safeH - (wheelAnchoredLeft ? enemyTopClearancePx : topSafePx) - minSafeWheelBottom
  );
  const maxCorridorScale = Math.max(0.55, availableLeftCorridorH / wheelBaseH);

  const rawWheelScale =
    userPrefs.wheelScaleOverride !== null
      ? Math.max(0.55, Math.min(1.35, userPrefs.wheelScaleOverride))
      : autoWheelScale;
  const wheelScale = isTouchInput
    ? Math.min(
        rawWheelScale,
        maxCorridorScale,
        Math.max(0.66, Math.min(widthWheelScale, heightWheelScale))
      )
    : Math.min(rawWheelScale, maxCorridorScale);

  const wheelVisualWidth = Math.round(wheelBaseW * wheelScale);
  const wheelVisualHeight = Math.round(wheelBaseH * wheelScale);

  const wheelMinLeftPx = edgeSafeX;
  const wheelMaxLeftPx = Math.max(edgeSafeX, safeW - wheelVisualWidth - edgeSafeX);
  const wheelMinBottomPx = isTouchInput ? bottomBarHeight + 6 : 8;
  const wheelMaxBottomPx = Math.max(
    wheelMinBottomPx,
    safeH - wheelVisualHeight - (isTouchInput ? topSafePx * 0.65 : 8)
  );

  const wheelLeftPx =
    userPrefs.wheelAnchor.leftRatio !== null
      ? Math.round(
          wheelMinLeftPx +
            Math.max(0, Math.min(1, userPrefs.wheelAnchor.leftRatio)) *
              (wheelMaxLeftPx - wheelMinLeftPx)
        )
      : Math.min(wheelMaxLeftPx, Math.max(wheelMinLeftPx, defaultWheelLeftPx));

  const rawWheelBottomPx =
    userPrefs.wheelAnchor.bottomRatio !== null
      ? Math.round(
          wheelMinBottomPx +
            Math.max(0, Math.min(1, userPrefs.wheelAnchor.bottomRatio)) *
              (wheelMaxBottomPx - wheelMinBottomPx)
        )
      : Math.min(wheelMaxBottomPx, Math.max(wheelMinBottomPx, defaultWheelBottomPx));

  const enemyZoneRightPx = Math.min(470, safeW * 0.5);
  const maxSafeBottomUnderEnemy = Math.max(
    minSafeWheelBottom,
    safeH - wheelVisualHeight - enemyTopClearancePx
  );
  const wheelBottomPx =
    wheelLeftPx < enemyZoneRightPx
      ? Math.max(minSafeWheelBottom, Math.min(rawWheelBottomPx, maxSafeBottomUnderEnemy))
      : rawWheelBottomPx;

  const count = Math.max(1, partyCount);
  const minionCount = Math.max(0, count - 1);
  const partyGapPx = count >= 5 || usableH < 270 ? 6 : usableH < 390 ? 8 : 11;

  // Retrato cuadrado ampliado (~25-30%) para el Soberano del jugador
  const targetMasterSize =
    safeH < 390 || safeW < 640 ? 54 : safeH < 520 || safeW < 920 ? 64 : 78;
  const maxMasterFromHeight =
    minionCount > 0
      ? Math.max(46, Math.floor(usableH - minionCount * (34 + partyGapPx) - 18))
      : Math.max(48, usableH - 18);
  const masterPortraitSize = Math.max(48, Math.min(80, Math.min(targetMasterSize, maxMasterFromHeight)));
  const masterInfoW =
    safeW < 480 ? 124 : safeW < 680 ? 156 : safeW < 960 ? 196 : 220;

  // Criaturas aliadas debajo del Soberano
  const remainingHForMinions = Math.max(
    40,
    usableH - (masterPortraitSize + 10) - (minionCount > 0 ? partyGapPx * minionCount : 0) - 8
  );
  const maxMinionCardH =
    minionCount > 0 ? Math.floor(remainingHForMinions / minionCount) : 54;
  const targetPortraitH =
    safeH < 390 || safeW < 640 ? 40 : safeH < 520 || safeW < 920 ? 48 : 56;
  const partyPortraitH = Math.max(32, Math.min(58, Math.min(targetPortraitH, maxMinionCardH)));
  const partyPortraitW = Math.round(partyPortraitH * 1.08);
  const partyBarW =
    safeW < 480 ? 78 : safeW < 680 ? 104 : safeW < 960 ? 132 : 156;
  const partyShowName = safeW >= 540 && partyPortraitH >= 36;
  const partyRightPadPx = safeW < 640 ? 10 : safeW < 1024 ? 16 : 22;
  const masterTotalW = masterInfoW + 10 + masterPortraitSize;
  const minionTotalW = partyBarW + 10 + partyPortraitW;
  const rightRailWidth = Math.max(masterTotalW, minionTotalW) + partyRightPadPx;

  const inspectRightPx = rightRailWidth + (safeW < 680 ? 6 : 12);
  const maxNonOverlappingW = Math.max(
    144,
    Math.floor(safeW - defaultWheelLeftPx - wheelVisualWidth - inspectRightPx - 20)
  );
  const inspectWidth = Math.min(
    272,
    Math.max(148, Math.min(Math.round(safeW * 0.27), maxNonOverlappingW))
  );
  const inspectImgHeight =
    safeH < 370 ? 46 : safeH < 460 ? 58 : safeH < 600 ? 74 : 92;

  const wheelIsNearLeft = wheelLeftPx < safeW * 0.45 && wheelBottomPx < safeH * 0.55;
  const corridorLeftPx = wheelIsNearLeft ? wheelLeftPx + wheelVisualWidth + 12 : edgeSafeX;
  const corridorRightPx = rightRailWidth + 10;
  const corridorWidth = Math.max(0, safeW - corridorLeftPx - corridorRightPx);

  return {
    vw: safeW,
    vh: safeH,
    isCompactHud,
    isShortViewport,
    enemyTopClearancePx,
    topSafePx,
    bottomBarHeight,
    wheelBaseW,
    wheelBaseH,
    autoWheelScale,
    wheelScale,
    wheelLeftPx,
    wheelBottomPx,
    wheelMinLeftPx,
    wheelMaxLeftPx,
    wheelMinBottomPx,
    wheelMaxBottomPx,
    wheelVisualWidth,
    wheelVisualHeight,
    shortcutsLeftPx,
    shortcutsBottomPx,
    shortcutsMinLeftPx,
    shortcutsMaxLeftPx,
    shortcutsMinBottomPx,
    shortcutsMaxBottomPx,
    masterPortraitSize,
    masterInfoW,
    partyPortraitW,
    partyPortraitH,
    partyBarW,
    partyGapPx,
    partyShowName,
    partyRightPadPx,
    rightRailWidth,
    inspectRightPx,
    inspectWidth,
    inspectImgHeight,
    corridorLeftPx,
    corridorRightPx,
    corridorWidth,
  };
}

export function useCombatHudLayout(
  partyCount: number,
  isTouchInput = false,
  enemySummonCount = 0
): CombatHudLayoutMetrics {
  const { width, height } = useViewportMetrics();
  const userPrefs = useCombatHudPrefs();
  return useMemo(
    () =>
      computeCombatHudLayout(
        width,
        height,
        partyCount,
        userPrefs,
        isTouchInput,
        enemySummonCount
      ),
    [width, height, partyCount, userPrefs, isTouchInput, enemySummonCount]
  );
}
