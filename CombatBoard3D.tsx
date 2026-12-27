import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getConfig } from './constants';
import { HEX_GRID, HEX_MAP } from './hexGrid';
import { SpecialHexRune, UnitData } from './types';
import { BoardTileStyle } from './combatHudPrefsStore';
import { isMobileOptimizationTarget } from './glbRuntimeOptimizer';
import { usePerformanceProfile } from './performanceProfileStore';
import {
  getArenaVoidTexture,
  getHexHighlightFillTexture,
  getSpecialRuneSigilTexture,
} from './battleTextures';
import { StudioEnvironmentIBL } from './ThreeSceneCleanup';
import {
  useTableroGlbModel,
  actionRingGeometry,
  hexBorderGlowOuterGeometry,
  specialRuneSigilGeometry,
  specialRuneOrbitRingGeometry,
  specialRuneCrystalGeometry,
  hexGridRingGeometry,
  hexGridRingTranslucentGeometry,
  hexTilePrismGeometry,
  hexGridLineMaterial,
  hexGridLineCreatureMaterial,
  hexGridLineTranslucentMaterial,
  hexGridLineTranslucentCreatureMaterial,
  drawRoundedRectPath,
  starFieldGeometry,
  fallbackBoardGeos,
  fallbackBoardMats,
  arenaEnvGeos,
} from './combatBoardAssets';

const tempV3 = new THREE.Vector3();
const tempColor = new THREE.Color();
const tileDummyObject = new THREE.Object3D();
const NOOP_RAYCAST = () => {};
const FALLBACK_BOARD_PILLAR_ANGLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
const boardTileGeometry = hexTilePrismGeometry.clone();
// La baldosa mantiene su cara superior en la misma altura y se prolonga hacia abajo
// (faldón). Así la junta muestra el canto de la baldosa, nunca la plataforma iluminada.
boardTileGeometry.scale(0.955, 0.955, 12);
boardTileGeometry.translate(0, 0, -0.88);

export const InstancedHexGridLines = React.memo(function InstancedHexGridLines({
  creatureMode = false,
  boardTileStyle = 'CLASSIC',
  meshRefExternal,
}: {
  creatureMode?: boolean;
  boardTileStyle?: BoardTileStyle;
  meshRefExternal?: React.MutableRefObject<THREE.InstancedMesh | null>;
}) {
  const localMeshRef = useRef<THREE.InstancedMesh>(null);
  const meshRef = meshRefExternal ?? localMeshRef;
  const isTranslucent = boardTileStyle === 'TRANSLUCENT';

  useEffect(() => {
    if (!meshRef.current) return;
    const baseRingY = isTranslucent ? 0.10 : 0.108;
    HEX_GRID.forEach((coord, idx) => {
      tileDummyObject.position.set(coord.worldX, baseRingY, coord.worldZ);
      tileDummyObject.rotation.set(-Math.PI / 2, 0, 0);
      tileDummyObject.scale.set(1, 1, 1);
      tileDummyObject.updateMatrix();
      meshRef.current!.setMatrixAt(idx, tileDummyObject.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [isTranslucent, meshRef]);

  return (
    <instancedMesh
      key={isTranslucent ? 'hex_lines_translucent' : 'hex_lines_classic'}
      ref={meshRef}
      args={[
        isTranslucent ? hexGridRingTranslucentGeometry : hexGridRingGeometry,
        isTranslucent
          ? creatureMode
            ? hexGridLineTranslucentCreatureMaterial
            : hexGridLineTranslucentMaterial
          : creatureMode
          ? hexGridLineCreatureMaterial
          : hexGridLineMaterial,
        HEX_GRID.length,
      ]}
      renderOrder={isTranslucent ? 0 : 0}
      raycast={NOOP_RAYCAST}
    />
  );
});

export interface HexBorderHighlightEntry {
  worldX: number;
  worldZ: number;
  surfaceY: number;
  borderColor: string;
  glowColor: string;
  borderIntensity: number;
  glowIntensity: number;
}

export const InstancedHexBorderHighlights = React.memo(function InstancedHexBorderHighlights({
  highlights,
  isPaused = false,
}: {
  highlights: HexBorderHighlightEntry[];
  isPaused?: boolean;
}) {
  const borderMeshRef = useRef<THREE.InstancedMesh>(null);
  const glowMeshRef = useRef<THREE.InstancedMesh>(null);

  const fillTexture = useMemo(() => getHexHighlightFillTexture(), []);

  const materials = useMemo(() => {
    const borderMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      map: fillTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { borderMat, glowMat };
  }, [fillTexture]);

  useEffect(() => {
    return () => {
      materials.borderMat.dispose();
      materials.glowMat.dispose();
    };
  }, [materials]);

  // Asegurar que el buffer instanceColor exista desde el primer frame incluso si highlights inicia vacío
  useEffect(() => {
    const borderMesh = borderMeshRef.current;
    const glowMesh = glowMeshRef.current;
    if (!borderMesh || !glowMesh) return;
    tempColor.set('#ffffff');
    if (!borderMesh.instanceColor) borderMesh.setColorAt(0, tempColor);
    if (!glowMesh.instanceColor) glowMesh.setColorAt(0, tempColor);
  }, []);

  useEffect(() => {
    const borderMesh = borderMeshRef.current;
    const glowMesh = glowMeshRef.current;
    if (!borderMesh || !glowMesh) return;

    const count = Math.min(highlights.length, HEX_GRID.length);
    borderMesh.count = count;
    glowMesh.count = count;

    for (let i = 0; i < count; i++) {
      const h = highlights[i];

      tileDummyObject.position.set(h.worldX, h.surfaceY + 0.022, h.worldZ);
      tileDummyObject.rotation.set(-Math.PI / 2, 0, 0);
      tileDummyObject.scale.set(1, 1, 1);
      tileDummyObject.updateMatrix();
      borderMesh.setMatrixAt(i, tileDummyObject.matrix);
      tempColor.set(h.borderColor).multiplyScalar(h.borderIntensity);
      borderMesh.setColorAt(i, tempColor);

      tileDummyObject.position.set(h.worldX, h.surfaceY + 0.016, h.worldZ);
      tileDummyObject.updateMatrix();
      glowMesh.setMatrixAt(i, tileDummyObject.matrix);
      tempColor.set(h.glowColor).multiplyScalar(h.glowIntensity);
      glowMesh.setColorAt(i, tempColor);
    }

    borderMesh.instanceMatrix.needsUpdate = true;
    glowMesh.instanceMatrix.needsUpdate = true;
    if (borderMesh.instanceColor) borderMesh.instanceColor.needsUpdate = true;
    if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
  }, [highlights]);

  useFrame((state) => {
    if (isPaused || highlights.length === 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 3.4);
    materials.borderMat.opacity = 0.88 + pulse * 0.12;
    materials.glowMat.opacity = 0.62 + pulse * 0.18;
  });

  return (
    <group>
      <instancedMesh
        ref={glowMeshRef}
        args={[hexBorderGlowOuterGeometry, materials.glowMat, HEX_GRID.length]}
        frustumCulled={false}
        renderOrder={3}
        raycast={NOOP_RAYCAST}
      />
      <instancedMesh
        ref={borderMeshRef}
        args={[actionRingGeometry, materials.borderMat, HEX_GRID.length]}
        frustumCulled={false}
        renderOrder={4}
        raycast={NOOP_RAYCAST}
      />
    </group>
  );
});

const SpecialHexRuneItem = React.memo(function SpecialHexRuneItem({
  rune,
  worldX,
  worldZ,
  surfaceY,
  isOccupied,
  isPaused,
  phaseOffset,
}: {
  rune: SpecialHexRune;
  worldX: number;
  worldZ: number;
  surfaceY: number;
  isOccupied: boolean;
  isPaused: boolean;
  phaseOffset: number;
}) {
  const sigilMeshRef = useRef<THREE.Mesh>(null);
  const orbitRingRef = useRef<THREE.Mesh>(null);
  const crystalRef = useRef<THREE.Mesh>(null);

  const sigilTexture = useMemo(() => getSpecialRuneSigilTexture(rune.type), [rune.type]);

  const materials = useMemo(() => {
    const sigilMat = new THREE.MeshBasicMaterial({
      map: sigilTexture,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: rune.emissive,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: rune.emissive,
      emissive: rune.color,
      emissiveIntensity: 0.8,
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.92,
    });
    return { sigilMat, ringMat, crystalMat };
  }, [sigilTexture, rune.emissive, rune.color]);

  useEffect(() => {
    return () => {
      materials.sigilMat.dispose();
      materials.ringMat.dispose();
      materials.crystalMat.dispose();
    };
  }, [materials]);

  useFrame((state, delta) => {
    if (isPaused) return;
    const t = state.clock.elapsedTime + phaseOffset;
    const clampedDelta = Math.min(delta, 0.05);
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);

    materials.sigilMat.opacity = isOccupied ? 0.78 + pulse * 0.14 : 0.88 + pulse * 0.12;
    materials.ringMat.opacity = 0.52 + pulse * 0.26;

    if (sigilMeshRef.current) {
      const s = 0.96 + pulse * 0.06;
      sigilMeshRef.current.scale.set(s, s, 1);
    }
    if (orbitRingRef.current) {
      orbitRingRef.current.rotation.z += clampedDelta * 0.55;
      const rs = 0.97 + pulse * 0.07;
      orbitRingRef.current.scale.set(rs, rs, 1);
    }
    if (crystalRef.current && !isOccupied) {
      crystalRef.current.position.y = surfaceY + 0.44 + Math.sin(t * 2.4) * 0.08;
      crystalRef.current.rotation.y += clampedDelta * 1.35;
    }
  });

  return (
    <group position={[worldX, 0, worldZ]}>
      {/* Sigilo luminoso de alto contraste sobre la cara superior del hexágono */}
      <mesh
        ref={sigilMeshRef}
        geometry={specialRuneSigilGeometry}
        material={materials.sigilMat}
        position={[0, surfaceY + 0.028, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={5}
        raycast={NOOP_RAYCAST}
      />

      {/* Aro rúnico giratorio */}
      <mesh
        ref={orbitRingRef}
        geometry={specialRuneOrbitRingGeometry}
        material={materials.ringMat}
        position={[0, surfaceY + 0.031, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={5}
        raycast={NOOP_RAYCAST}
      />

      {/* Cristal flotante sutil cuando la casilla está libre */}
      {!isOccupied && (
        <mesh
          ref={crystalRef}
          geometry={specialRuneCrystalGeometry}
          material={materials.crystalMat}
          position={[0, surfaceY + 0.44, 0]}
          scale={[0.85, 1.35, 0.85]}
          raycast={NOOP_RAYCAST}
        />
      )}
    </group>
  );
});

export const SpecialHexRunesRenderer = React.memo(function SpecialHexRunesRenderer({
  specialRunes,
  occupiedHexIds,
  surfaceYByHex,
  isPaused = false,
}: {
  specialRunes: SpecialHexRune[];
  occupiedHexIds: Set<number>;
  surfaceYByHex: Map<number, number>;
  isPaused?: boolean;
}) {
  if (!specialRunes || specialRunes.length === 0) return null;

  return (
    <group>
      {specialRunes.map((rune, index) => {
        const coord = HEX_MAP[rune.hexId];
        if (!coord) return null;
        const surfaceY = surfaceYByHex.get(rune.hexId) ?? 0.118;
        return (
          <SpecialHexRuneItem
            key={`special_rune_${rune.hexId}_${rune.type}`}
            rune={rune}
            worldX={coord.worldX}
            worldZ={coord.worldZ}
            surfaceY={surfaceY}
            isOccupied={occupiedHexIds.has(rune.hexId)}
            isPaused={isPaused}
            phaseOffset={index * 1.7}
          />
        );
      })}
    </group>
  );
});

export const InstancedHexTilesBoard = React.memo(function InstancedHexTilesBoard({
  runicTexture,
  specialRunes = [],
  cellMov,
  cellAtq,
  cellInv,
  spellTargetHexes = [],
  spellRangeHexes = [],
  selectedUnitHex,
  creatureMode = false,
  boardTileStyle = 'CLASSIC',
  onTileClick,
  onTileHover,
  onHoveredHexChange,
}: {
  runicTexture?: THREE.CanvasTexture;
  specialRunes?: SpecialHexRune[];
  cellMov: number[];
  cellAtq: number[];
  cellInv: number[];
  spellTargetHexes?: number[];
  spellRangeHexes?: number[];
  selectedUnitHex: number;
  creatureMode?: boolean;
  boardTileStyle?: BoardTileStyle;
  onTileClick?: (id: number) => void;
  onTileHover?: (rune: SpecialHexRune | null) => void;
  onHoveredHexChange?: (hexId: number | null) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const gridLinesRef = useRef<THREE.InstancedMesh | null>(null);
  const hoveredIdxRef = useRef<number | null>(null);
  const lastHoveredRuneHexRef = useRef<number | null>(null);
  const isTranslucent = boardTileStyle === 'TRANSLUCENT';

  const classicMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: runicTexture,
        roughness: 0.58,
        metalness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    [runicTexture]
  );

  const translucentMaterials = useMemo(() => {
    // Grupo 0 (tapa superior): cristal/resina ahumada bronce oscuro realmente transparente,
    // sin reflejo especular lechoso bajo las luces de la arena.
    const topMat = new THREE.MeshBasicMaterial({
      color: '#2e2217',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: true,
    });
    // Grupo 1 (paredes laterales): mismo grosor/altura 3D, mismo tinte cálido oscuro más denso
    // para revelar el volumen translúcido de cada hexágono sobre la piedra base.
    const sideMat = new THREE.MeshBasicMaterial({
      color: '#2b2016',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: true,
    });
    return [topMat, sideMat];
  }, []);

  useEffect(() => {
    return () => {
      classicMaterial.dispose();
    };
  }, [classicMaterial]);

  useEffect(() => {
    return () => {
      translucentMaterials.forEach((mat) => mat.dispose());
    };
  }, [translucentMaterials]);

  const runeByHexId = useMemo(() => {
    const map = new Map<number, SpecialHexRune>();
    for (let i = 0; i < specialRunes.length; i++) {
      map.set(specialRunes[i].hexId, specialRunes[i]);
    }
    return map;
  }, [specialRunes]);

  const movSet = useMemo(() => new Set(cellMov), [cellMov]);
  const atkSet = useMemo(() => new Set(cellAtq), [cellAtq]);
  const invSet = useMemo(() => new Set(cellInv), [cellInv]);
  const spellTargetSet = useMemo(() => new Set(spellTargetHexes), [spellTargetHexes]);
  const spellRangeSet = useMemo(() => new Set(spellRangeHexes), [spellRangeHexes]);

  const baseTileStates = useMemo(() => {
    return HEX_GRID.map((coord) => {
      const rune = runeByHexId.get(coord.id) || null;
      const isSel = selectedUnitHex === coord.id;
      const isAtk = atkSet.has(coord.id);
      const isSpellTarget = spellTargetSet.has(coord.id);
      const isSpellRange = spellRangeSet.has(coord.id);
      const isInv = invSet.has(coord.id);
      const isMov = movSet.has(coord.id);

      let color = isTranslucent ? '#ffffff' : '#94a9c4';
      let hoverColor = isTranslucent ? '#fff2cc' : '#b9cde6';
      let y = 0.02;
      let hoverY = 0.036;

      if (isSel) {
        color = '#bae6fd';
        hoverColor = '#e0f2fe';
        y = 0.068;
        hoverY = 0.072;
      } else if (isAtk) {
        color = '#fca5a5';
        hoverColor = '#fecaca';
        y = 0.058;
        hoverY = 0.068;
      } else if (isSpellTarget) {
        color = '#fdba74';
        hoverColor = '#fed7aa';
        y = 0.058;
        hoverY = 0.068;
      } else if (isInv) {
        color = '#fde68a';
        hoverColor = '#fef3c7';
        y = 0.062;
        hoverY = 0.072;
      } else if (isMov) {
        color = '#67e8f9';
        hoverColor = '#a5f3fc';
        y = 0.052;
        hoverY = 0.062;
      } else if (isSpellRange) {
        color = '#9a3412';
        hoverColor = '#c2410c';
        y = 0.036;
        hoverY = 0.048;
      } else if (rune) {
        color = rune.emissive || rune.color;
        hoverColor =
          rune.type === 'LAVA'
            ? '#fdba74'
            : rune.type === 'HEAL'
            ? '#6ee7b7'
            : '#7dd3fc';
        y = 0.038;
        hoverY = 0.048;
      }

      return { color, hoverColor, y, hoverY, coord, rune };
    });
  }, [
    isTranslucent,
    runeByHexId,
    selectedUnitHex,
    atkSet,
    spellTargetSet,
    spellRangeSet,
    invSet,
    movSet,
  ]);

  const writeTileInstance = (idx: number, isHovered: boolean) => {
    const mesh = meshRef.current;
    const item = baseTileStates[idx];
    if (!mesh || !item) return;

    const effectiveColor = isHovered ? item.hoverColor : item.color;
    const effectiveY = isHovered ? item.hoverY : item.y;

    tileDummyObject.position.set(item.coord.worldX, effectiveY, item.coord.worldZ);
    tileDummyObject.scale.set(1, 1, 1);
    tileDummyObject.rotation.set(-Math.PI / 2, 0, 0);
    tileDummyObject.updateMatrix();
    mesh.setMatrixAt(idx, tileDummyObject.matrix);

    tempColor.set(effectiveColor);
    mesh.setColorAt(idx, tempColor);

    if (isTranslucent && gridLinesRef.current) {
      tileDummyObject.position.set(item.coord.worldX, effectiveY + 0.08, item.coord.worldZ);
      tileDummyObject.updateMatrix();
      gridLinesRef.current.setMatrixAt(idx, tileDummyObject.matrix);
    }
  };

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.material = isTranslucent ? translucentMaterials : classicMaterial;

    const activeHoverIdx = hoveredIdxRef.current;
    const linesMesh = gridLinesRef.current;
    for (let idx = 0; idx < baseTileStates.length; idx++) {
      const item = baseTileStates[idx];
      const isHovered = activeHoverIdx === idx;
      const effectiveColor = isHovered ? item.hoverColor : item.color;
      const effectiveY = isHovered ? item.hoverY : item.y;

      tileDummyObject.position.set(item.coord.worldX, effectiveY, item.coord.worldZ);
      tileDummyObject.scale.set(1, 1, 1);
      tileDummyObject.rotation.set(-Math.PI / 2, 0, 0);
      tileDummyObject.updateMatrix();
      mesh.setMatrixAt(idx, tileDummyObject.matrix);

      tempColor.set(effectiveColor);
      mesh.setColorAt(idx, tempColor);

      if (isTranslucent && linesMesh) {
        tileDummyObject.position.set(item.coord.worldX, effectiveY + 0.08, item.coord.worldZ);
        tileDummyObject.updateMatrix();
        linesMesh.setMatrixAt(idx, tileDummyObject.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    if (isTranslucent && linesMesh) {
      linesMesh.instanceMatrix.needsUpdate = true;
    }
  }, [baseTileStates, isTranslucent, classicMaterial, translucentMaterials]);

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[boardTileGeometry, undefined, HEX_GRID.length]}
        renderOrder={isTranslucent ? 1 : 0}
        castShadow={false}
        receiveShadow={false}
        onClick={(e) => {
          if (e.instanceId !== undefined && e.instanceId >= 0 && e.instanceId < HEX_GRID.length) {
            e.stopPropagation();
            const coord = HEX_GRID[e.instanceId];
            if (coord && onTileClick) onTileClick(coord.id);
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch') return;
          const nextIdx = e.instanceId;
          if (nextIdx === undefined || nextIdx < 0 || nextIdx >= HEX_GRID.length) return;
          e.stopPropagation();
          if (hoveredIdxRef.current === nextIdx) return;

          const prevIdx = hoveredIdxRef.current;
          hoveredIdxRef.current = nextIdx;

          if (prevIdx !== null) {
            writeTileInstance(prevIdx, false);
          }
          writeTileInstance(nextIdx, true);

          if (meshRef.current) {
            meshRef.current.instanceMatrix.needsUpdate = true;
            if (meshRef.current.instanceColor) {
              meshRef.current.instanceColor.needsUpdate = true;
            }
          }
          if (isTranslucent && gridLinesRef.current) {
            gridLinesRef.current.instanceMatrix.needsUpdate = true;
          }

          const hoveredCoord = baseTileStates[nextIdx]?.coord;
          if (onHoveredHexChange) {
            onHoveredHexChange(hoveredCoord ? hoveredCoord.id : null);
          }

          if (onTileHover) {
            const nextRune = baseTileStates[nextIdx]?.rune || null;
            const nextRuneHex = nextRune ? nextRune.hexId : null;
            if (nextRuneHex !== lastHoveredRuneHexRef.current) {
              lastHoveredRuneHexRef.current = nextRuneHex;
              onTileHover(nextRune);
            }
          }
        }}
        onPointerOut={() => {
          const prevIdx = hoveredIdxRef.current;
          if (prevIdx !== null) {
            hoveredIdxRef.current = null;
            writeTileInstance(prevIdx, false);
            if (meshRef.current) {
              meshRef.current.instanceMatrix.needsUpdate = true;
              if (meshRef.current.instanceColor) {
                meshRef.current.instanceColor.needsUpdate = true;
              }
            }
            if (isTranslucent && gridLinesRef.current) {
              gridLinesRef.current.instanceMatrix.needsUpdate = true;
            }
          }
          if (onHoveredHexChange) {
            onHoveredHexChange(null);
          }
          if (lastHoveredRuneHexRef.current !== null) {
            lastHoveredRuneHexRef.current = null;
            if (onTileHover) onTileHover(null);
          }
        }}
      />

      <InstancedHexGridLines
        creatureMode={creatureMode}
        boardTileStyle={boardTileStyle}
        meshRefExternal={gridLinesRef}
      />
    </group>
  );
});

function FallbackArenaBoardBase({ timeOfDay = 0 }: { timeOfDay?: 0 | 1 | 2 }) {
  const isMobile = isMobileOptimizationTarget();
  const runeMat =
    timeOfDay === 1
      ? fallbackBoardMats.runeGlowSunset
      : timeOfDay === 2
      ? fallbackBoardMats.runeGlowNight
      : fallbackBoardMats.runeGlowDay;

  return (
    <group position={[0, 0, 0]}>
      <mesh
        geometry={fallbackBoardGeos.upperDeck}
        material={fallbackBoardMats.stoneDeck}
        position={[0, -0.32, 0]}
        rotation={[0, Math.PI / 6, 0]}
        receiveShadow={!isMobile}
      />
      <mesh
        geometry={fallbackBoardGeos.lowerPlinth}
        material={fallbackBoardMats.obsidianPlinth}
        position={[0, -0.98, 0]}
        rotation={[0, Math.PI / 6, 0]}
        receiveShadow={!isMobile}
      />
      <mesh
        geometry={fallbackBoardGeos.runicRim}
        material={runeMat}
        position={[0, -0.08, 0]}
        rotation={[-Math.PI / 2, 0, Math.PI / 6]}
      />
      <mesh
        geometry={fallbackBoardGeos.outerRim}
        material={fallbackBoardMats.brassTrim}
        position={[0, -0.56, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      {FALLBACK_BOARD_PILLAR_ANGLES.map((ang, idx) => {
        const px = Math.cos(ang) * 8.65;
        const pz = Math.sin(ang) * 8.65;
        return (
          <group key={idx} position={[px, -0.45, pz]}>
            <mesh
              geometry={fallbackBoardGeos.pillar}
              material={fallbackBoardMats.obsidianPlinth}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
            />
            <mesh
              geometry={fallbackBoardGeos.pillarOrb}
              material={runeMat}
              position={[0, 1.05, 0]}
            />
          </group>
        );
      })}
    </group>
  );
}

const ARENA_SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vSkyDirection;

  void main() {
    vSkyDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARENA_SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 bottomColor;
  uniform float horizonGlow;
  uniform float horizonSharpness;

  varying vec3 vSkyDirection;

  void main() {
    float elevation = clamp(vSkyDirection.y, -1.0, 1.0);

    float upperMix = smoothstep(0.0, 1.0, pow(max(elevation, 0.0), 0.55));
    float lowerMix = smoothstep(0.0, 1.0, clamp(-elevation * 2.2, 0.0, 1.0));

    vec3 sky = mix(horizonColor, topColor, upperMix);
    sky = mix(sky, bottomColor, lowerMix);

    float glowBand = pow(1.0 - clamp(abs(elevation) * 2.0, 0.0, 1.0), horizonSharpness);
    sky += horizonColor * glowBand * horizonGlow;

    gl_FragColor = vec4(sky, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface ArenaSkyPalette {
  top: string;
  horizon: string;
  bottom: string;
  glow: number;
  sharpness: number;
}

function getArenaSkyPalette(timeOfDay: 0 | 1 | 2): ArenaSkyPalette {
  if (timeOfDay === 1) {
    return { top: '#451a03', horizon: '#9a3412', bottom: '#7c2d12', glow: 0.55, sharpness: 4.0 };
  }
  if (timeOfDay === 2) {
    return { top: '#020617', horizon: '#1e1b4b', bottom: '#0f172a', glow: 0.5, sharpness: 3.0 };
  }
  return { top: '#0c192e', horizon: '#1e3a8a', bottom: '#1e293b', glow: 0.35, sharpness: 3.5 };
}

export const ArenaEnvironment = React.memo(function ArenaEnvironment({
  timeOfDay = 0,
}: {
  timeOfDay?: 0 | 1 | 2;
}) {
  const { model: officialTablero } = useTableroGlbModel();
  const skyPalette = useMemo(() => getArenaSkyPalette(timeOfDay), [timeOfDay]);
  const profile = usePerformanceProfile();
  const isMobileDevice = isMobileOptimizationTarget();
  const voidEnabled = !isMobileDevice && profile.id !== 'BATTERY';
  const voidStrength = !voidEnabled
    ? 0
    : profile.id === 'QUALITY'
    ? 1
    : profile.id === 'BALANCED'
    ? 0.85
    : 0.5;

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          topColor: { value: new THREE.Color(skyPalette.top) },
          horizonColor: { value: new THREE.Color(skyPalette.horizon) },
          bottomColor: { value: new THREE.Color(skyPalette.bottom) },
          horizonGlow: { value: skyPalette.glow },
          horizonSharpness: { value: skyPalette.sharpness },
        },
        vertexShader: ARENA_SKY_VERTEX_SHADER,
        fragmentShader: ARENA_SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [skyPalette]
  );

  const voidLayers = useMemo(() => {
    if (!voidEnabled || voidStrength <= 0) return null;
    const accentTint =
      timeOfDay === 2 ? '#7dd3fc' : timeOfDay === 1 ? '#ffffff' : '#cfe3ff';
    const accent = new THREE.Color(skyPalette.horizon).lerp(
      new THREE.Color(accentTint),
      timeOfDay === 2 ? 0.6 : timeOfDay === 1 ? 0.5 : 0.45
    );
    const secondary = new THREE.Color(skyPalette.horizon)
      .lerp(new THREE.Color(skyPalette.top), 0.45)
      .lerp(
        new THREE.Color(
          timeOfDay === 2 ? '#a5b4fc' : timeOfDay === 1 ? '#ffffff' : '#a9c6f2'
        ),
        timeOfDay === 1 ? 0.35 : 0.3
      );
    const makeLayer = (
      variant: 0 | 1,
      color: THREE.Color,
      opacity: number,
      scale: number,
      y: number,
      rotation: number
    ) => ({
      material: new THREE.MeshBasicMaterial({
        map: getArenaVoidTexture(variant),
        color,
        transparent: true,
        opacity: opacity * voidStrength,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
      scale,
      y,
      rotation,
    });
    return [
      makeLayer(0, accent, 0.32, 1, -4.55, 0.6),
      makeLayer(1, secondary, 0.22, 0.62, -4.15, 2.2),
    ];
  }, [skyPalette, voidEnabled, voidStrength]);

  const voidLayerARef = useRef<THREE.Group>(null);
  const voidLayerBRef = useRef<THREE.Group>(null);
  const dustGroupRef = useRef<THREE.Group>(null);
  const debrisField = useMemo(() => {
    if (!voidEnabled) return null;
    const count =
      profile.id === 'QUALITY' ? 20 : profile.id === 'BALANCED' ? 13 : 8;
    const geometry = new THREE.IcosahedronGeometry(1, 0);
    const material = new THREE.MeshStandardMaterial({
      color: '#1c2d4a',
      roughness: 0.92,
      metalness: 0.08,
      emissive: '#16345f',
      emissiveIntensity: 0.55,
      envMapIntensity: 0.5,
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    type DebrisItem = {
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rx: number;
      ry: number;
      rz: number;
      spinX: number;
      spinY: number;
      bobAmp: number;
      bobSpeed: number;
      phase: number;
    };
    const items: DebrisItem[] = [];
    let seed = 0x3c9b7f21;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 15 + rand() * 16;
      const base = 0.55 + rand() * 1.05;
      const item: DebrisItem = {
        x: Math.cos(angle) * radius,
        y: -2 + rand() * 7.5,
        z: Math.sin(angle) * radius,
        sx: base * (0.7 + rand() * 0.6),
        sy: base * (0.5 + rand() * 0.7),
        sz: base * (0.7 + rand() * 0.6),
        rx: rand() * Math.PI,
        ry: rand() * Math.PI,
        rz: rand() * Math.PI,
        spinX: (rand() - 0.5) * 0.08,
        spinY: (rand() - 0.5) * 0.12,
        bobAmp: 0.15 + rand() * 0.35,
        bobSpeed: 0.2 + rand() * 0.35,
        phase: rand() * Math.PI * 2,
      };
      items.push(item);
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.rx, item.ry, item.rz);
      dummy.scale.set(item.sx, item.sy, item.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return { geometry, material, mesh, dummy, items };
  }, [voidEnabled, profile.id]);
  const dustField = useMemo(() => {
    if (!voidEnabled) return null;
    const count =
      profile.id === 'QUALITY' ? 170 : profile.id === 'BALANCED' ? 110 : 60;
    const positions = new Float32Array(count * 3);
    let seed = 0x7a1c9e3b;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 13.5 + rand() * 28;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = -4 + rand() * 17;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: timeOfDay === 1 ? '#fed7aa' : timeOfDay === 2 ? '#bae6fd' : '#c7ddff',
      size: 0.09,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry, material };
  }, [voidEnabled, profile.id, timeOfDay]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  useEffect(() => {
    if (!voidLayers) return;
    return () => {
      voidLayers.forEach((layer) => layer.material.dispose());
    };
  }, [voidLayers]);

  useEffect(() => {
    if (!dustField) return;
    return () => {
      dustField.geometry.dispose();
      dustField.material.dispose();
    };
  }, [dustField]);

  useEffect(() => {
    if (!debrisField) return;
    return () => {
      debrisField.mesh.dispose();
      debrisField.geometry.dispose();
      debrisField.material.dispose();
    };
  }, [debrisField]);

  useFrame((state, delta) => {
    if (!voidLayers) return;
    const clampedDelta = Math.min(delta, 0.05);
    if (voidLayerARef.current) voidLayerARef.current.rotation.y += clampedDelta * 0.008;
    if (voidLayerBRef.current) voidLayerBRef.current.rotation.y -= clampedDelta * 0.005;
    if (dustGroupRef.current) dustGroupRef.current.rotation.y += clampedDelta * 0.012;
    if (debrisField) {
      const elapsed = state.clock.elapsedTime;
      const { mesh, dummy, items } = debrisField;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        dummy.position.set(
          item.x,
          item.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp,
          item.z
        );
        dummy.rotation.set(
          item.rx + elapsed * item.spinX,
          item.ry + elapsed * item.spinY,
          item.rz
        );
        dummy.scale.set(item.sx, item.sy, item.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <mesh
        position={[0, -2, 0]}
        geometry={arenaEnvGeos.skyDome}
        material={skyMaterial}
      />

      <points geometry={starFieldGeometry}>
        <pointsMaterial
          size={timeOfDay === 1 ? 0.35 : 0.45}
          color={timeOfDay === 1 ? '#fed7aa' : timeOfDay === 2 ? '#7dd3fc' : '#ffffff'}
          transparent
          opacity={0.85}
        />
      </points>

      <mesh position={[0, -5, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={arenaEnvGeos.abyssMist}>
        <meshBasicMaterial color={skyPalette.top} transparent opacity={0.65} />
      </mesh>

      {voidLayers &&
        voidLayers.map((layer, index) => (
          <group
            key={`arena_void_${index}`}
            ref={index === 0 ? voidLayerARef : voidLayerBRef}
            position={[0, layer.y, 0]}
            rotation={[0, layer.rotation, 0]}
          >
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[layer.scale, layer.scale, 1]}
              geometry={arenaEnvGeos.abyssMist}
              material={layer.material}
            />
          </group>
        ))}

      {dustField && (
        <group ref={dustGroupRef}>
          <points geometry={dustField.geometry} material={dustField.material} />
        </group>
      )}

      {debrisField && <primitive object={debrisField.mesh} />}

      {officialTablero ? (
        <primitive object={officialTablero} />
      ) : (
        <FallbackArenaBoardBase timeOfDay={timeOfDay} />
      )}
    </group>
  );
});

export const WeatherBannerSprite = React.memo(function WeatherBannerSprite({
  weatherModifierName,
  weatherModifierDesc,
}: {
  weatherModifierName: string;
  weatherModifierDesc?: string;
}) {
  const bannerRes = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawRoundedRectPath(ctx, 26, 8, canvas.width - 52, 40, 20);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 21px serif';
      ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
      ctx.fillText(weatherModifierName, canvas.width / 2, 29, canvas.width - 80);

      if (weatherModifierDesc) {
        ctx.font = '600 17px sans-serif';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
        ctx.fillText(weatherModifierDesc, canvas.width / 2, 70, canvas.width - 36);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      depthTest: false,
    });
    return { tex, mat };
  }, [weatherModifierName, weatherModifierDesc]);

  useEffect(() => {
    return () => {
      try {
        bannerRes.tex.dispose();
      } catch (_) {}
      try {
        bannerRes.mat.dispose();
      } catch (_) {}
    };
  }, [bannerRes]);

  return (
    <sprite
      position={[0, 6.2, -8.5]}
      scale={[5.6, 1.05, 1]}
      material={bannerRes.mat}
      renderOrder={8}
    />
  );
});

const EMPTY_UNITS: UnitData[] = [];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

export const ResponsiveCameraRig = React.memo(function ResponsiveCameraRig({
  cameraMode = 'TACTICAL',
  boardRotation = 0,
  isPaused = false,
  units = EMPTY_UNITS,
}: {
  cameraMode?: 'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC';
  boardRotation?: number;
  isPaused?: boolean;
  units?: UnitData[];
}) {
  const { camera, size } = useThree();
  const profile = usePerformanceProfile();
  const isMobileDevice = isMobileOptimizationTarget();
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const targetPosRef = useRef(new THREE.Vector3(0, 18, 12));
  const targetLookRef = useRef(new THREE.Vector3(0, -1.4, -1.2));
  const currentRotRef = useRef<number>(boardRotation);
  const baseCamPosRef = useRef<THREE.Vector3 | null>(null);
  const prevHpRef = useRef<Map<string, number>>(new Map());
  const hpInitializedRef = useRef(false);
  const traumaRef = useRef(0);
  const fovOffsetRef = useRef(0);

  const profileShake =
    profile.id === 'QUALITY'
      ? 1
      : profile.id === 'BALANCED'
      ? 0.7
      : profile.id === 'PERFORMANCE'
      ? 0.35
      : 0;
  const shakeScale = isMobileDevice || reducedMotion ? 0 : profileShake;
  const fovScale =
    isMobileDevice || reducedMotion
      ? 0
      : profile.id === 'QUALITY'
      ? 1
      : profile.id === 'BALANCED'
      ? 0.5
      : 0;

  // Cualquier bajada de HP alimenta la sacudida, sin tocar la resolución del combate.
  useEffect(() => {
    const prevHp = prevHpRef.current;
    if (!hpInitializedRef.current) {
      for (let i = 0; i < units.length; i++) {
        prevHp.set(units[i].id, units[i].hpActual);
      }
      hpInitializedRef.current = true;
      return;
    }
    let strongestHit = 0;
    let masterHit = false;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      const before = prevHp.get(unit.id);
      if (before !== undefined && unit.hpActual < before) {
        const lost = before - unit.hpActual;
        if (lost > strongestHit) strongestHit = lost;
        if (unit.esMaestra) masterHit = true;
      }
      if (before !== unit.hpActual) prevHp.set(unit.id, unit.hpActual);
    }
    if (strongestHit <= 0 || shakeScale <= 0) return;
    const intensity = 0.3 + Math.min(0.4, strongestHit * 0.05) + (masterHit ? 0.1 : 0);
    traumaRef.current = Math.min(1, traumaRef.current + intensity);
  }, [units, shakeScale]);

  // Al salir del combate, el micro-FOV vuelve a su valor base.
  useEffect(() => {
    return () => {
      if (fovOffsetRef.current !== 0 && camera instanceof THREE.PerspectiveCamera) {
        camera.fov -= fovOffsetRef.current;
        camera.updateProjectionMatrix();
        fovOffsetRef.current = 0;
      }
    };
  }, [camera]);

  useFrame((state, delta) => {
    if (isPaused) {
      traumaRef.current = 0;
      if (fovOffsetRef.current !== 0) {
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.fov -= fovOffsetRef.current;
          camera.updateProjectionMatrix();
        }
        fovOffsetRef.current = 0;
      }
      return;
    }
    const aspect = size.width / Math.max(1, size.height);
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    const clampedDelta = Math.min(delta, 0.05);

    const rotLerpRate = 1 - Math.exp(-10 * clampedDelta);
    currentRotRef.current = THREE.MathUtils.lerp(currentRotRef.current, boardRotation, rotLerpRate);
    const theta = currentRotRef.current;

    let baseDist = 12.0;
    let baseY = 18.0;
    let lookDist = -1.2;
    let lookY = -1.4;

    if (cameraMode === 'TACTICAL') {
      if (aspect < 0.8) {
        baseDist = 14.5;
        baseY = 22.0;
        lookDist = -1.2;
        lookY = -1.8;
      } else if (aspect < 1.3) {
        baseDist = 13.0;
        baseY = 19.5;
        lookDist = -1.2;
        lookY = -1.5;
      } else {
        baseDist = 11.5;
        baseY = 17.5;
        lookDist = -1.2;
        lookY = -1.3;
      }
    } else if (cameraMode === 'ISOMETRIC') {
      if (aspect < 0.8) {
        baseDist = 15.5;
        baseY = 16.0;
        lookDist = -0.5;
        lookY = 0.2;
      } else {
        baseDist = 13.0;
        baseY = 13.5;
        lookDist = -0.5;
        lookY = 0.5;
      }
    } else if (cameraMode === 'CINEMATIC') {
      if (aspect < 0.8) {
        baseDist = 11.5;
        baseY = 10.5;
        lookDist = 0;
        lookY = 1.2;
      } else {
        baseDist = 9.5;
        baseY = 8.5;
        lookDist = 0;
        lookY = 1.4;
      }
    }

    const camX = Math.sin(theta) * baseDist;
    const camZ = Math.cos(theta) * baseDist;
    const lookX = Math.sin(theta) * lookDist;
    const lookZ = Math.cos(theta) * lookDist;

    targetPosRef.current.set(camX, baseY, camZ);
    targetLookRef.current.set(lookX, lookY, lookZ);

    if (!baseCamPosRef.current) baseCamPosRef.current = camera.position.clone();
    const lerpRate = 1 - Math.exp(-8 * clampedDelta);
    baseCamPosRef.current.lerp(targetPosRef.current, lerpRate);

    traumaRef.current = Math.max(0, traumaRef.current - clampedDelta * 2.2);
    const amplitude = traumaRef.current * traumaRef.current;

    camera.position.copy(baseCamPosRef.current);
    tempV3.copy(targetLookRef.current);
    camera.lookAt(tempV3);

    if (amplitude > 0.0001 && shakeScale > 0) {
      const t = state.clock.elapsedTime;
      const nX = Math.sin(t * 47.3) * 0.6 + Math.sin(t * 29.7 + 1.3) * 0.4;
      const nY = Math.sin(t * 53.9 + 2.1) * 0.6 + Math.sin(t * 31.1 + 0.6) * 0.4;
      const nR = Math.sin(t * 37.7 + 4.2) * 0.7 + Math.sin(t * 61.3 + 1.1) * 0.3;
      const strength = amplitude * shakeScale;
      camera.translateX(nX * 0.32 * strength);
      camera.translateY(nY * 0.22 * strength);
      camera.rotateZ(nR * 0.01 * strength);
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const nextFovOffset = fovScale > 0 && amplitude > 0.0001 ? -1.6 * amplitude * fovScale : 0;
      const baseFov = camera.fov - fovOffsetRef.current;
      if (Math.abs(baseFov + nextFovOffset - camera.fov) > 0.0005) {
        camera.fov = baseFov + nextFovOffset;
        camera.updateProjectionMatrix();
      }
      fovOffsetRef.current = nextFovOffset;
    }
  });

  return null;
});

export const CombatEnvironmentIBL = React.memo(function CombatEnvironmentIBL({
  timeOfDay = 0,
}: {
  timeOfDay?: 0 | 1 | 2;
}) {
  return (
    <StudioEnvironmentIBL
      environmentIntensity={timeOfDay === 1 ? 0.46 : timeOfDay === 2 ? 0.34 : 0.42}
      exposure={0.84}
      label="CombatEnvironmentIBL"
    />
  );
});

export const GameLighting = React.memo(function GameLighting({
  timeOfDay = 0,
}: {
  timeOfDay?: 0 | 1 | 2;
}) {
  const ambientIntensity = getConfig('ambientIntensity');
  const sunIntensity = getConfig('sunIntensity');
  const hemiIntensity = getConfig('hemiIntensity');
  const hemiSkyColor = getConfig('hemiSkyColor');
  const hemiGroundColor = getConfig('hemiGroundColor');

  const performanceProfile = usePerformanceProfile();
  const isMobileDevice = isMobileOptimizationTarget();
  const enableShadows = !isMobileDevice;
  const shadowResolution = performanceProfile.id === 'QUALITY' && !isMobileDevice ? 2048 : 1024;

  const sunColor = timeOfDay === 1 ? '#f97316' : timeOfDay === 2 ? '#93c5fd' : '#ffffff';
  const effectiveSunIntensity =
    timeOfDay === 1 ? sunIntensity * 1.15 : timeOfDay === 2 ? sunIntensity * 0.78 : sunIntensity;
  const effectiveAmbient =
    timeOfDay === 1
      ? ambientIntensity * 1.05
      : timeOfDay === 2
      ? Math.max(1.45, ambientIntensity * 0.92)
      : ambientIntensity;
  const effectiveHemiSky =
    timeOfDay === 1 ? '#fbbf24' : timeOfDay === 2 ? '#7dd3fc' : hemiSkyColor;
  const effectiveHemiGround =
    timeOfDay === 1 ? '#451a03' : timeOfDay === 2 ? '#1e293b' : hemiGroundColor;

  return (
    <>
      <hemisphereLight args={[effectiveHemiSky, effectiveHemiGround, hemiIntensity * 0.72]} />
      <directionalLight
        position={[8, 22, 10]}
        intensity={effectiveSunIntensity * 0.72}
        color={sunColor}
        castShadow={enableShadows}
        shadow-mapSize={[shadowResolution, shadowResolution]}
        shadow-camera-near={0.5}
        shadow-camera-far={45}
        shadow-camera-left={-10.5}
        shadow-camera-right={10.5}
        shadow-camera-top={10.5}
        shadow-camera-bottom={-10.5}
        shadow-bias={-0.0005}
      />
      <directionalLight
        position={[-6, 18, -8]}
        intensity={timeOfDay === 2 ? 0.55 : 0.72}
        color={timeOfDay === 1 ? '#fde047' : timeOfDay === 2 ? '#7dd3fc' : '#f8fafc'}
      />
      <ambientLight intensity={effectiveAmbient * 0.62} />
      <pointLight
        position={[0, 10, 0]}
        intensity={timeOfDay === 2 ? 26 : 14}
        color={timeOfDay === 1 ? '#fed7aa' : timeOfDay === 2 ? '#93c5fd' : '#e0e7ff'}
        distance={32}
        decay={1.6}
      />
      <directionalLight
        position={[-4, 9, -14]}
        intensity={timeOfDay === 1 ? 0.6 : timeOfDay === 2 ? 0.38 : 0.5}
        color={timeOfDay === 1 ? '#fb923c' : timeOfDay === 2 ? '#a5b4fc' : '#93c5fd'}
      />
    </>
  );
});
