import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { getConfig } from './constants';
import { isMobileOptimizationTarget } from './glbRuntimeOptimizer';
import { UnitData, FloatingText, SpellVFX, SpecialHexRune, RolledDieResult } from './types';
import { getHexTileRunicTexture } from './battleTextures';
import { getHexFloorSpriteTexture, useFloorRenderMode } from './floorSpriteRenderer';
import { ThreeSceneCleanup } from './ThreeSceneCleanup';
import { SharedWebGLScene, useSharedWebglState } from './SharedWebGLStage';
import { CombatPostFx } from './CombatPostFx';
import { usePerformanceProfile } from './performanceProfileStore';
import { useCombatHudPrefs } from './combatHudPrefsStore';
import {
  calculateAttackDamagePreview,
  computeReachableMoveHexes,
} from './tacticalCombatFormulas';
import { HEX_GRID, HEX_MAP, getHexDistance } from './hexGrid';
import { disposeCombatTransientResources } from './combatBoardAssets';
import {
  InstancedHexTilesBoard,
  InstancedHexBorderHighlights,
  SpecialHexRunesRenderer,
  HexBorderHighlightEntry,
  ArenaEnvironment,
  WeatherBannerSprite,
  ResponsiveCameraRig,
  CombatEnvironmentIBL,
  GameLighting,
} from './CombatBoard3D';
import { UnitPawn } from './UnitPawn3D';
import {
  AttackTrajectoryArc,
  FloatingTextsRenderer,
  SpellVFXRenderer,
  RollingDice3D,
  ImpactSparkBursts,
} from './CombatEffects3D';
import {
  CombatTransientFxStore,
  useCombatTransientFxSnapshot,
} from './CombatTransientFxContext';

const EMPTY_FLOATING_TEXTS: FloatingText[] = [];
const EMPTY_SPELL_VFX_LIST: SpellVFX[] = [];

const CombatTransientFxCanvasLayer = React.memo(function CombatTransientFxCanvasLayer({
  store,
  fallbackTexts = EMPTY_FLOATING_TEXTS,
  fallbackVfxList = EMPTY_SPELL_VFX_LIST,
  isPaused,
}: {
  store?: CombatTransientFxStore | null;
  fallbackTexts?: FloatingText[];
  fallbackVfxList?: SpellVFX[];
  isPaused: boolean;
}) {
  const snapshot = useCombatTransientFxSnapshot(store ?? null);
  const texts = store ? snapshot.floatingTexts : fallbackTexts;
  const vfxList = store ? snapshot.spellVFXList : fallbackVfxList;

  return (
    <>
      <SpellVFXRenderer vfxList={vfxList} isPaused={isPaused} />
      <FloatingTextsRenderer texts={texts} isPaused={isPaused} />
    </>
  );
});

export {
  isCombatEnvironmentModelReady,
  isCombatEnvironmentLoadSettled,
  preloadCombatEnvironmentModel,
  disposeCombatBoardAsset,
  disposeCombatTransientResources,
} from './combatBoardAssets';

export type { HexCoord } from './hexGrid';
export {
  HEX_RADIUS,
  HEX_WIDTH,
  HEX_HEIGHT,
  HEX_GRID,
  HEX_MAP,
  AI_MASTER_START_HEX,
  PLAYER_MASTER_START_HEX,
  getHexDistance,
} from './hexGrid';

interface GameCanvasProps {
  units: UnitData[];
  selectedUnitId: string | null;
  cellMov: number[];
  cellAtq: number[];
  cellInv: number[];
  rollingDice: boolean;
  transientFxStore?: CombatTransientFxStore | null;
  floatingTexts?: FloatingText[];
  spellVFXList?: SpellVFX[];
  specialRunes?: SpecialHexRune[];
  hoveredEnemyUnit?: UnitData | null;
  hoveredUnit?: UnitData | null;
  activeSpellId?: string | null;
  jugadorActivo?: 1 | 2;
  rolledDiceResults?: RolledDieResult[];
  cameraMode?: 'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC';
  boardRotation?: number;
  hideHealthBars?: boolean;
  creatureMode?: boolean;
  hideCreatureBadges?: boolean;
  hideWeatherBanner?: boolean;
  currentOpponentId?: string;
  timeOfDay?: 0 | 1 | 2;
  weatherModifierName?: string;
  weatherModifierDesc?: string;
  onTileClick: (id: number) => void;
  onTileHover?: (rune: SpecialHexRune | null) => void;
  onUnitClick: (unit: UnitData) => void;
  onUnitHover?: (unit: UnitData | null) => void;
  onExitToHub?: () => void;
  isPaused: boolean;
}

const Game = React.memo(function Game({
  units,
  selectedUnitId,
  cellMov,
  cellAtq,
  cellInv,
  rollingDice,
  transientFxStore = null,
  floatingTexts = EMPTY_FLOATING_TEXTS,
  spellVFXList = EMPTY_SPELL_VFX_LIST,
  specialRunes = [],
  hoveredEnemyUnit = null,
  hoveredUnit = null,
  activeSpellId = null,
  jugadorActivo = 1,
  rolledDiceResults = [],
  cameraMode = 'TACTICAL',
  boardRotation = 0,
  hideHealthBars = false,
  creatureMode = false,
  hideCreatureBadges = false,
  hideWeatherBanner = false,
  currentOpponentId = 'default',
  timeOfDay = 0,
  weatherModifierName,
  weatherModifierDesc,
  onTileClick,
  onTileHover,
  onUnitClick,
  onUnitHover,
  onExitToHub,
  isPaused,
}: GameCanvasProps) {
  const isMobileClient = isMobileOptimizationTarget();
  const performanceProfile = usePerformanceProfile();
  const isCombatPostFxEnabled =
    !isMobileClient &&
    (performanceProfile.id === 'QUALITY' || performanceProfile.id === 'BALANCED');

  const camX = getConfig('cameraX');
  const camY = getConfig('cameraY');
  const camZ = getConfig('cameraZ');
  const fov = getConfig('fov');
  const canvasCamera = useMemo(
    () => ({
      position: [camX, camY, camZ] as [number, number, number],
      lookAt: [0, -1.4, -1.2] as [number, number, number],
      fov,
      near: 0.1,
      far: 1000,
    }),
    [camX, camY, camZ, fov]
  );
  const combatDpr = useMemo<[number, number]>(
    () => (isMobileClient ? [1, 1.2] : [1, 1.5]),
    [isMobileClient]
  );

  const trajectoryData = useMemo(() => {
    if (!selectedUnitId || !hoveredEnemyUnit) return null;
    const attacker = units.find((u) => u.id === selectedUnitId);
    if (
      !attacker ||
      attacker.hpActual <= 0 ||
      hoveredEnemyUnit.hpActual <= 0 ||
      attacker.yaSeMovio ||
      attacker.isFrozen ||
      attacker.dueño === hoveredEnemyUnit.dueño
    ) {
      return null;
    }

    const attackerCoord = HEX_MAP[attacker.posicion];
    const targetCoord = HEX_MAP[hoveredEnemyUnit.posicion];
    if (!attackerCoord || !targetCoord) return null;
    if (!cellAtq.includes(hoveredEnemyUnit.posicion)) return null;

    const calc = calculateAttackDamagePreview(attacker, hoveredEnemyUnit, timeOfDay, 0, units);

    return {
      attackerCoord,
      targetCoord,
      damageAmount: calc.totalEstimatedDamage,
      targetHpBefore: hoveredEnemyUnit.hpActual,
      targetHpAfter: calc.remainingHp,
      isPhoenixWillResurrect: calc.isPhoenixWillResurrect,
      resurrectionKind: calc.resurrectionKind,
      resurrectionHp: calc.resurrectionHp,
    };
  }, [selectedUnitId, hoveredEnemyUnit, units, cellAtq, timeOfDay]);

  const floorMode = useFloorRenderMode();
  const { boardTileStyle } = useCombatHudPrefs();
  const isTranslucentTiles = boardTileStyle === 'TRANSLUCENT';
  const runicTileTexture = useMemo(() => {
    const tex =
      floorMode === 'SPRITES'
        ? getHexFloorSpriteTexture(timeOfDay)
        : getHexTileRunicTexture();
    if (tex) {
      tex.userData = tex.userData || {};
      tex.userData.sharedAsset = true;
    }
    return tex;
  }, [floorMode, timeOfDay]);

  const [hoveredBoardHexId, setHoveredBoardHexId] = useState<number | null>(null);
  const effectiveHoveredHexId =
    hoveredUnit && hoveredUnit.hpActual > 0 ? hoveredUnit.posicion : hoveredBoardHexId;

  const selectedUnitHex = useMemo(() => {
    if (!selectedUnitId) return -1;
    return units.find((u) => u.id === selectedUnitId)?.posicion ?? -1;
  }, [selectedUnitId, units]);

  const gravityBlockedHexes = useMemo(() => {
    const blocked = new Set<number>();
    units.forEach((u) => {
      if (u.esMaestra && u.hpActual > 0 && (u.gravityTurns || 0) > 0) {
        HEX_GRID.forEach((c) => {
          if (getHexDistance(u.posicion, c.id) === 1) {
            blocked.add(c.id);
          }
        });
      }
    });
    return blocked;
  }, [units]);

  // Casillas alcanzables y objetivos válidos cuando hay un hechizo seleccionado o en confirmación
  const spellHighlightData = useMemo(() => {
    const targetHexes: number[] = [];
    const rangeHexes: number[] = [];
    if (!activeSpellId) {
      return { targetHexes, rangeHexes };
    }

    const livingUnits = units.filter((u) => u.hpActual > 0);
    const myMaster = livingUnits.find((u) => u.dueño === 1 && u.esMaestra) || null;
    const targetSet = new Set<number>();
    const rangeSet = new Set<number>();

    if (activeSpellId === 'rayo') {
      if (myMaster) {
        for (let i = 0; i < HEX_GRID.length; i++) {
          const dist = getHexDistance(myMaster.posicion, HEX_GRID[i].id);
          if (dist >= 1 && dist <= 3) {
            rangeSet.add(HEX_GRID[i].id);
          }
        }
      }
      livingUnits.forEach((u) => {
        if (u.dueño !== 1 && (!myMaster || getHexDistance(myMaster.posicion, u.posicion) <= 3)) {
          targetSet.add(u.posicion);
        }
      });
    } else if (activeSpellId === 'ira_ra') {
      livingUnits.forEach((u) => {
        if (u.dueño !== 1) targetSet.add(u.posicion);
      });
      if (effectiveHoveredHexId !== null) {
        const hoverCoord = HEX_MAP[effectiveHoveredHexId];
        if (hoverCoord) {
          HEX_GRID.forEach((c) => {
            if (c.r === hoverCoord.r) rangeSet.add(c.id);
          });
        }
      }
    } else if (activeSpellId === 'juicio') {
      const allies = livingUnits.filter((u) => u.dueño === 1);
      livingUnits.forEach((u) => {
        if (
          u.dueño !== 1 &&
          !u.esMaestra &&
          allies.some((a) => getHexDistance(a.posicion, u.posicion) === 1)
        ) {
          targetSet.add(u.posicion);
        }
      });
    } else if (activeSpellId === 'prision') {
      livingUnits.forEach((u) => {
        if (u.dueño !== 1 && !u.esMaestra) targetSet.add(u.posicion);
      });
    } else if (activeSpellId === 'escudo') {
      livingUnits.forEach((u) => {
        if (u.dueño === 1) targetSet.add(u.posicion);
      });
    } else if (activeSpellId === 'vinculo') {
      livingUnits.forEach((u) => {
        if (u.dueño === 1 && !u.esMaestra) targetSet.add(u.posicion);
      });
    } else if (activeSpellId === 'transposicion') {
      livingUnits.forEach((u) => {
        if (!myMaster || u.id !== myMaster.id) targetSet.add(u.posicion);
      });
    } else if (activeSpellId === 'tormenta') {
      livingUnits.forEach((u) => {
        if (u.dueño !== 1) targetSet.add(u.posicion);
      });
    } else if (activeSpellId === 'gravedad') {
      if (myMaster) {
        HEX_GRID.forEach((c) => {
          if (getHexDistance(myMaster.posicion, c.id) === 1) {
            rangeSet.add(c.id);
          }
        });
      }
    } else if (activeSpellId === 'supremo') {
      const rivalMinions = livingUnits.filter((u) => u.dueño !== 1 && !u.esMaestra);
      if (rivalMinions.length > 0) {
        const strongest = [...rivalMinions].sort(
          (a, b) => b.nivel - a.nivel || b.hpActual - a.hpActual
        )[0];
        if (strongest) targetSet.add(strongest.posicion);
      }
    }

    targetSet.forEach((id) => targetHexes.push(id));
    rangeSet.forEach((id) => {
      if (!targetSet.has(id)) rangeHexes.push(id);
    });
    return { targetHexes, rangeHexes };
  }, [activeSpellId, units, effectiveHoveredHexId]);

  // Previsualización táctica al pasar el cursor sobre el tablero o sobre una unidad sin acción fija
  const hoverPreviewData = useMemo(() => {
    const moveSet = new Set<number>();
    const attackSet = new Set<number>();
    const enemyThreatMoveSet = new Set<number>();
    const neighborHintSet = new Set<number>();

    const hasActiveAction =
      Boolean(selectedUnitId) || Boolean(activeSpellId) || cellInv.length > 0;
    if (hasActiveAction || effectiveHoveredHexId === null) {
      return { moveSet, attackSet, enemyThreatMoveSet, neighborHintSet };
    }

    const livingUnits = units.filter((u) => u.hpActual > 0);
    const hoveredUnitOnBoard =
      (hoveredUnit && hoveredUnit.hpActual > 0 ? hoveredUnit : null) ||
      livingUnits.find((u) => u.posicion === effectiveHoveredHexId) ||
      null;

    if (hoveredUnitOnBoard) {
      const reachable = computeReachableMoveHexes(hoveredUnitOnBoard, livingUnits);
      if (hoveredUnitOnBoard.dueño === 1) {
        if (!hoveredUnitOnBoard.isFrozen && (!hoveredUnitOnBoard.yaSeMovio || jugadorActivo === 2)) {
          reachable.forEach((id) => moveSet.add(id));
        }
      } else {
        if (!hoveredUnitOnBoard.isFrozen) {
          reachable.forEach((id) => enemyThreatMoveSet.add(id));
        }
      }

      livingUnits.forEach((other) => {
        if (
          other.dueño !== hoveredUnitOnBoard.dueño &&
          getHexDistance(hoveredUnitOnBoard.posicion, other.posicion) === 1
        ) {
          attackSet.add(other.posicion);
        }
      });
    } else {
      for (let i = 0; i < HEX_GRID.length; i++) {
        if (getHexDistance(effectiveHoveredHexId, HEX_GRID[i].id) === 1) {
          neighborHintSet.add(HEX_GRID[i].id);
        }
      }
    }

    return { moveSet, attackSet, enemyThreatMoveSet, neighborHintSet };
  }, [selectedUnitId, activeSpellId, cellInv.length, effectiveHoveredHexId, units, hoveredUnit, jugadorActivo]);

  const specialRuneByHexId = useMemo(() => {
    const map = new Map<number, SpecialHexRune>();
    for (let i = 0; i < specialRunes.length; i++) {
      map.set(specialRunes[i].hexId, specialRunes[i]);
    }
    return map;
  }, [specialRunes]);

  const occupiedHexIds = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < units.length; i++) {
      if (units[i].hpActual > 0) {
        set.add(units[i].posicion);
      }
    }
    return set;
  }, [units]);

  const { hexBorderHighlights, runeSurfaceYByHex } = useMemo(() => {
    const movSet = new Set(cellMov);
    const atkSet = new Set(cellAtq);
    const invSet = new Set(cellInv);
    const spellTargetSet = new Set(spellHighlightData.targetHexes);
    const spellRangeSet = new Set(spellHighlightData.rangeHexes);

    const list: HexBorderHighlightEntry[] = [];
    const surfaceMap = new Map<number, number>();

    for (let i = 0; i < HEX_GRID.length; i++) {
      const coord = HEX_GRID[i];
      const id = coord.id;
      const isHovered = effectiveHoveredHexId === id;
      const isSel = selectedUnitHex === id;
      const isAtk = atkSet.has(id);
      const isSpellTarget = spellTargetSet.has(id);
      const isSpellRange = spellRangeSet.has(id);
      const isInv = invSet.has(id);
      const isMov = movSet.has(id);
      const isGravity = gravityBlockedHexes.has(id);
      const rune = specialRuneByHexId.get(id) || null;
      const isPreviewMove = hoverPreviewData.moveSet.has(id);
      const isPreviewAtk = hoverPreviewData.attackSet.has(id);
      const isEnemyThreat = hoverPreviewData.enemyThreatMoveSet.has(id);
      const isNeighborHint = hoverPreviewData.neighborHintSet.has(id);

      if (rune) {
        let tileTopY = isHovered ? 0.128 : 0.118;
        if (isSel) tileTopY = isHovered ? 0.152 : 0.148;
        else if (isAtk || isSpellTarget) tileTopY = isHovered ? 0.148 : 0.138;
        else if (isInv) tileTopY = isHovered ? 0.152 : 0.142;
        else if (isMov) tileTopY = isHovered ? 0.142 : 0.132;
        else if (isSpellRange) tileTopY = isHovered ? 0.128 : 0.116;
        surfaceMap.set(id, tileTopY);
      }

      if (isAtk) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.148 : 0.138,
          borderColor: isHovered ? '#fecaca' : '#ff4d4f',
          glowColor: '#ef4444',
          borderIntensity: isHovered ? 1.4 : 1.25,
          glowIntensity: isHovered ? 1.35 : 1.15,
        });
      } else if (isSpellTarget) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.148 : 0.138,
          borderColor: isHovered ? '#fef08a' : '#fb923c',
          glowColor: '#f97316',
          borderIntensity: isHovered ? 1.38 : 1.22,
          glowIntensity: isHovered ? 1.3 : 1.1,
        });
      } else if (isInv) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.152 : 0.142,
          borderColor: isHovered ? '#fef9c3' : '#fde047',
          glowColor: '#f59e0b',
          borderIntensity: isHovered ? 1.35 : 1.2,
          glowIntensity: isHovered ? 1.28 : 1.08,
        });
      } else if (isSel) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.152 : 0.148,
          borderColor: '#bae6fd',
          glowColor: '#38bdf8',
          borderIntensity: 1.22,
          glowIntensity: 0.9,
        });
      } else if (isMov) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.142 : 0.132,
          borderColor: isHovered ? '#cffafe' : '#22d3ee',
          glowColor: '#06b6d4',
          borderIntensity: isHovered ? 1.36 : 1.2,
          glowIntensity: isHovered ? 1.3 : 1.1,
        });
      } else if (isSpellRange) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.128 : 0.116,
          borderColor: isHovered ? '#fdba74' : '#f97316',
          glowColor: '#ea580c',
          borderIntensity: isHovered ? 1.05 : 0.85,
          glowIntensity: isHovered ? 0.78 : 0.55,
        });
      } else if (isPreviewAtk) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.116 : 0.104,
          borderColor: '#fb7185',
          glowColor: '#ef4444',
          borderIntensity: 0.95,
          glowIntensity: 0.68,
        });
      } else if (isPreviewMove) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.116 : 0.104,
          borderColor: '#38bdf8',
          glowColor: '#06b6d4',
          borderIntensity: 0.85,
          glowIntensity: 0.55,
        });
      } else if (isEnemyThreat) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.116 : 0.104,
          borderColor: '#fb923c',
          glowColor: '#ea580c',
          borderIntensity: 0.78,
          glowIntensity: 0.48,
        });
      } else if (isGravity) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.116 : 0.104,
          borderColor: '#818cf8',
          glowColor: '#6366f1',
          borderIntensity: 0.9,
          glowIntensity: 0.62,
        });
      } else if (rune) {
        const runeBorderColor =
          rune.type === 'LAVA'
            ? isHovered
              ? '#fed7aa'
              : '#fb923c'
            : rune.type === 'HEAL'
            ? isHovered
              ? '#a7f3d0'
              : '#34d399'
            : isHovered
            ? '#bae6fd'
            : '#38bdf8';
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: isHovered ? 0.128 : 0.118,
          borderColor: runeBorderColor,
          glowColor: rune.emissive || rune.color,
          borderIntensity: isHovered ? 1.1 : 0.92,
          glowIntensity: isHovered ? 0.85 : 0.62,
        });
      } else if (isHovered) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: 0.116,
          borderColor: isTranslucentTiles ? '#f5d27b' : '#67e8f9',
          glowColor: isTranslucentTiles ? '#e2b659' : '#22d3ee',
          borderIntensity: isTranslucentTiles ? 0.96 : 0.88,
          glowIntensity: isTranslucentTiles ? 0.56 : 0.45,
        });
      } else if (isNeighborHint) {
        list.push({
          worldX: coord.worldX,
          worldZ: coord.worldZ,
          surfaceY: 0.104,
          borderColor: isTranslucentTiles ? '#e8d6ae' : '#38bdf8',
          glowColor: isTranslucentTiles ? '#c4a468' : '#0284c7',
          borderIntensity: isTranslucentTiles ? 0.38 : 0.42,
          glowIntensity: isTranslucentTiles ? 0.16 : 0.2,
        });
      }
    }

    return { hexBorderHighlights: list, runeSurfaceYByHex: surfaceMap };
  }, [
    cellMov,
    cellAtq,
    cellInv,
    spellHighlightData,
    effectiveHoveredHexId,
    selectedUnitHex,
    gravityBlockedHexes,
    specialRuneByHexId,
    hoverPreviewData,
    isTranslucentTiles,
  ]);

  const { isContextLost, retryWebgl } = useSharedWebglState();
  const [contextLostTimedOut, setContextLostTimedOut] = useState(false);

  useEffect(() => {
    if (!isContextLost) {
      setContextLostTimedOut(false);
      return;
    }
    const timerId = window.setTimeout(() => {
      setContextLostTimedOut(true);
    }, 3500);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [isContextLost]);

  const handleRetryWebglCanvas = useCallback(() => {
    disposeCombatTransientResources({ disposeBoardGlb: isMobileClient });
    setContextLostTimedOut(false);
    retryWebgl();
  }, [isMobileClient, retryWebgl]);

  const handlePointerMissed = useCallback(() => {
    setHoveredBoardHexId(null);
    if (onUnitHover) onUnitHover(null);
  }, [onUnitHover]);

  const handlePawnHover = useCallback(
    (unit: UnitData, hovered: boolean) => {
      if (onUnitHover) {
        onUnitHover(hovered ? unit : null);
      }
    },
    [onUnitHover]
  );

  useEffect(() => {
    return () => {
      disposeCombatTransientResources({ disposeBoardGlb: isMobileClient });
    };
  }, [isMobileClient]);

  const combatSceneContent = useMemo(
    () => (
      <>
        <ThreeSceneCleanup isSharedCanvas />
        <CombatEnvironmentIBL timeOfDay={timeOfDay} />
        <ResponsiveCameraRig
          cameraMode={cameraMode}
          boardRotation={boardRotation}
          isPaused={isPaused}
          units={units}
        />
        <GameLighting timeOfDay={timeOfDay} />
        <ArenaEnvironment timeOfDay={timeOfDay} />

        {weatherModifierName && !hideWeatherBanner && !isPaused && (
          <WeatherBannerSprite
            weatherModifierName={weatherModifierName}
            weatherModifierDesc={weatherModifierDesc}
          />
        )}

        <InstancedHexTilesBoard
          runicTexture={runicTileTexture}
          specialRunes={specialRunes}
          cellMov={cellMov}
          cellAtq={cellAtq}
          cellInv={cellInv}
          spellTargetHexes={spellHighlightData.targetHexes}
          spellRangeHexes={spellHighlightData.rangeHexes}
          selectedUnitHex={selectedUnitHex}
          creatureMode={creatureMode}
          boardTileStyle={boardTileStyle}
          onTileClick={onTileClick}
          onTileHover={onTileHover}
          onHoveredHexChange={setHoveredBoardHexId}
        />

        <InstancedHexBorderHighlights
          highlights={hexBorderHighlights}
          isPaused={isPaused}
        />

        <SpecialHexRunesRenderer
          specialRunes={specialRunes}
          occupiedHexIds={occupiedHexIds}
          surfaceYByHex={runeSurfaceYByHex}
          isPaused={isPaused}
        />

        {trajectoryData && (
          <AttackTrajectoryArc
            attackerCoord={trajectoryData.attackerCoord}
            targetCoord={trajectoryData.targetCoord}
            damageAmount={trajectoryData.damageAmount}
            targetHpBefore={trajectoryData.targetHpBefore}
            targetHpAfter={trajectoryData.targetHpAfter}
            isPhoenixWillResurrect={trajectoryData.isPhoenixWillResurrect}
            resurrectionKind={trajectoryData.resurrectionKind}
            resurrectionHp={trajectoryData.resurrectionHp}
          />
        )}

        <group>
          {units.map((unit) => (
            <UnitPawn
              key={unit.id}
              unit={unit}
              isSelected={unit.id === selectedUnitId}
              hideHealthBar={hideHealthBars}
              creatureMode={creatureMode}
              hideCreatureBadge={hideCreatureBadges}
              isPaused={isPaused}
              currentOpponentId={currentOpponentId}
              onClick={onUnitClick}
              onHover={handlePawnHover}
            />
          ))}
        </group>

        <RollingDice3D
          rolling={rollingDice}
          rolledDiceResults={rolledDiceResults}
          isPaused={isPaused}
        />

        <CombatTransientFxCanvasLayer
          store={transientFxStore}
          fallbackTexts={floatingTexts}
          fallbackVfxList={spellVFXList}
          isPaused={isPaused}
        />

        <ImpactSparkBursts units={units} isPaused={isPaused} />

        {isCombatPostFxEnabled && (
          <CombatPostFx strength={0.26} radius={0.35} threshold={0.95} />
        )}
      </>
    ),
    [
      timeOfDay,
      cameraMode,
      boardRotation,
      isPaused,
      weatherModifierName,
      hideWeatherBanner,
      weatherModifierDesc,
      runicTileTexture,
      specialRunes,
      cellMov,
      cellAtq,
      cellInv,
      spellHighlightData,
      selectedUnitHex,
      creatureMode,
      boardTileStyle,
      onTileClick,
      onTileHover,
      hexBorderHighlights,
      occupiedHexIds,
      runeSurfaceYByHex,
      trajectoryData,
      units,
      selectedUnitId,
      hideHealthBars,
      hideCreatureBadges,
      currentOpponentId,
      onUnitClick,
      handlePawnHover,
      rollingDice,
      rolledDiceResults,
      transientFxStore,
      floatingTexts,
      spellVFXList,
      isCombatPostFxEnabled,
    ]
  );

  return (
    <div className="flex-1 w-full min-h-0 relative z-10 pointer-events-none overflow-hidden">
      <SharedWebGLScene
        sceneKey="combat_arena"
        camera={canvasCamera}
        shadows={!isMobileClient}
        dpr={combatDpr}
        onPointerMissed={handlePointerMissed}
      >
        {combatSceneContent}
      </SharedWebGLScene>

      {isContextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/80 pointer-events-auto">
          <div className="max-w-sm w-full px-5 py-4 rounded-2xl bg-slate-900/95 border border-amber-500/70 text-center shadow-2xl flex flex-col items-center gap-3">
            <div className="text-amber-300 font-serif font-bold text-sm">
              {contextLostTimedOut
                ? 'No se restauraron los gráficos 3D automáticamente'
                : 'Restaurando gráficos 3D...'}
            </div>
            <p className="text-[11px] text-slate-300 font-sans leading-snug">
              {contextLostTimedOut
                ? 'Tu dispositivo suspendió la memoria WebGL. Puedes recargar la escena 3D o volver al Hub de campaña.'
                : 'Esperando al navegador para recuperar la escena de combate.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                type="button"
                onClick={handleRetryWebglCanvas}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-serif font-black text-xs shadow-lg transition active:scale-95 cursor-pointer"
              >
                🔄 Reintentar 3D
              </button>
              {onExitToHub && contextLostTimedOut && (
                <button
                  type="button"
                  onClick={onExitToHub}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-serif font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer"
                >
                  🏠 Volver al Hub
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

Game.displayName = 'Game';

export default Game;
