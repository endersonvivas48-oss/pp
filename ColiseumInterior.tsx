import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gameAudio } from './utils';
import { markGeometryAsShared, useSceneTimer } from './ThreeSceneCleanup';
import { mergeStaticGeometries } from './InstancedGlbGroup';
import { isMobileOptimizationTarget } from './glbRuntimeOptimizer';
import { useInteriorNavigation } from './useInteriorNavigation';
import { InteriorShell, InteriorNpcItem } from './InteriorShell';
import { getInteriorNpcPortraitUrls } from './npcPortraitResolver';
import {
  getCarpetSpriteTexture,
  getColiseumFloorSpriteTexture,
  getColiseumSandRingSpriteTexture,
  useFloorRenderMode,
} from './floorSpriteRenderer';
import {
  MedievalBannerPlacement,
  WavingMedievalBanners,
} from './MedievalCityAtmosphere';
import {
  getCrucibleEmberBedTexture,
  getOrganicFlameTexture,
  getSoftRadialHaloTexture,
  getWarmLightGlowTexture,
  getWorkshopStoneWallTexture,
} from './cityTextures';
import {
  getBrushedMetalRoughnessMap,
  getContactShadowTexture,
  getStoneGrainBumpMap,
} from './battleTextures';

export interface ColiseumDialogueData {
  speaker: string;
  role: string;
  text: string;
  actionText?: string;
  action?: () => void;
  avatarImgUrl?: string;
  candidateAvatarUrls?: string[];
}

interface ColiseumInteriorProps {
  playerName: string;
  campaignPhase: 'ALLEY' | 'TOURNAMENT';
  alleyFightNumber: number;
  isColiseumCleared?: boolean;
  isRepeatedTournament?: boolean;
  tournamentRound?: 1 | 2 | 3;
  onExitColiseum: () => void;
  onStartTournamentBattle: () => void;
  onStartSurvivalColiseum: () => void;
  onOpenGladiatorDuel?: () => void;
  isModalActive?: boolean;
  activeDialogue: ColiseumDialogueData | null;
  setActiveDialogue: (d: ColiseumDialogueData | null) => void;
}

const NOOP_RAYCAST = () => {};
const tempSparkDummy = new THREE.Object3D();

/**
 * Crea un arco de piedra medieval segmentado (voussoirs) entre x = -halfSpan y x = +halfSpan.
 */
function createColiseumStoneArchGeometry(
  halfSpan: number,
  springY: number,
  rise: number,
  thickness: number,
  depth: number,
  segments = 11
): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation: [number, number, number];
  }> = [];

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = Math.PI * (1 - t0);
    const a1 = Math.PI * (1 - t1);

    const x0 = Math.cos(a0) * halfSpan;
    const y0 = springY + Math.sin(a0) * rise;
    const x1 = Math.cos(a1) * halfSpan;
    const y1 = springY + Math.sin(a1) * rise;

    const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.14;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const isKeystone = i === Math.floor(segments / 2);

    parts.push({
      geometry: new THREE.BoxGeometry(
        segLen,
        isKeystone ? thickness * 1.24 : thickness,
        isKeystone ? depth * 1.14 : depth
      ),
      position: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0],
      rotation: [0, 0, ang],
    });
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Construye en una sola geometría ligera los pilares curvos, arcadas inferiores/superiores
 * y cornisas del anfiteatro medieval para eliminar el fondo negro plano cuidando los FPS.
 */
function createColiseumArcadeGeometry(): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation?: [number, number, number];
  }> = [];

  // 1. Pilastras y arcos decorativos en el muro inferior del ruedo (r = 15.65, y = 0..3.6)
  const lowerCount = 11;
  for (let i = 0; i < lowerCount; i++) {
    const ang = -Math.PI * 0.68 + (i / (lowerCount - 1)) * (Math.PI * 1.36);
    const px = Math.sin(ang) * 15.65;
    const pz = -Math.cos(ang) * 15.65;
    // Pilastra saliente
    parts.push({
      geometry: new THREE.BoxGeometry(0.95, 3.55, 0.85),
      position: [px, 1.775, pz],
      rotation: [0, -ang, 0],
    });
    // Dintel/arcada sutil conectando con la siguiente pilastra
    if (i < lowerCount - 1) {
      const nextAng = -Math.PI * 0.68 + ((i + 1) / (lowerCount - 1)) * (Math.PI * 1.36);
      const midAng = (ang + nextAng) * 0.5;
      const mx = Math.sin(midAng) * 15.72;
      const mz = -Math.cos(midAng) * 15.72;
      parts.push({
        geometry: new THREE.BoxGeometry(3.55, 0.55, 0.72),
        position: [mx, 3.25, mz],
        rotation: [0, -midAng, 0],
      });
    }
  }

  // 2. Arcada monumental superior sobre las gradas (r = 20.9, y = 7.4..13.2)
  const upperCount = 13;
  for (let i = 0; i < upperCount; i++) {
    const ang = -Math.PI * 0.72 + (i / (upperCount - 1)) * (Math.PI * 1.44);
    const px = Math.sin(ang) * 20.9;
    const pz = -Math.cos(ang) * 20.9;
    parts.push({
      geometry: new THREE.BoxGeometry(1.15, 5.8, 1.05),
      position: [px, 10.3, pz],
      rotation: [0, -ang, 0],
    });
    if (i < upperCount - 1) {
      const nextAng = -Math.PI * 0.72 + ((i + 1) / (upperCount - 1)) * (Math.PI * 1.44);
      const midAng = (ang + nextAng) * 0.5;
      const mx = Math.sin(midAng) * 20.85;
      const mz = -Math.cos(midAng) * 20.85;
      parts.push({
        geometry: new THREE.BoxGeometry(3.85, 0.88, 1.0),
        position: [mx, 12.6, mz],
        rotation: [0, -midAng, 0],
      });
      // Clave/bóveda sugerida del arco superior
      parts.push({
        geometry: new THREE.BoxGeometry(1.0, 1.25, 0.92),
        position: [mx, 11.95, mz],
        rotation: [0, -midAng, 0],
      });
    }
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Crea la geometría de gradas escalonadas concéntricas del anfiteatro (4 niveles en sombra)
 * en 1 sola geometría fusionada.
 */
function createColiseumSeatingTiersGeometry(): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
  }> = [];

  const tierSpecs = [
    { rInner: 16.0, rOuter: 17.3, y: 3.7, h: 0.95 },
    { rInner: 17.2, rOuter: 18.5, y: 4.75, h: 1.05 },
    { rInner: 18.4, rOuter: 19.7, y: 5.85, h: 1.1 },
    { rInner: 19.6, rOuter: 21.0, y: 6.95, h: 1.15 },
  ];

  // Segmentos curvos alrededor del anfiteatro (-130° a +130° hacia -Z)
  const arcSegs = 20;
  for (const tier of tierSpecs) {
    const midR = (tier.rInner + tier.rOuter) * 0.5;
    const depth = tier.rOuter - tier.rInner + 0.15;
    for (let s = 0; s < arcSegs; s++) {
      const a0 = -Math.PI * 0.72 + (s / arcSegs) * (Math.PI * 1.44);
      const a1 = -Math.PI * 0.72 + ((s + 1) / arcSegs) * (Math.PI * 1.44);
      const am = (a0 + a1) * 0.5;
      const segW = 2 * midR * Math.sin((a1 - a0) * 0.5) + 0.18;
      const box = new THREE.BoxGeometry(segW, tier.h, depth);
      box.rotateY(-am);
      parts.push({
        geometry: box,
        position: [Math.sin(am) * midR, tier.y, -Math.cos(am) * midR],
      });
    }
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

// ========================================================
// GEOMETRÍAS COMPARTIDAS DEL COLISEO MEDIEVAL
// ========================================================
const coliseumGeos = {
  // 1. Suelo de la arena (superficie superior exactamente en Y = 0)
  floorSlab: markGeometryAsShared(new THREE.CylinderGeometry(20.6, 21.2, 0.45, 36)),
  arenaSandCircle: markGeometryAsShared(new THREE.CylinderGeometry(13.5, 13.5, 0.03, 32)),
  arenaSandSpritePlane: markGeometryAsShared(new THREE.PlaneGeometry(27, 27)),
  carpetImperial: markGeometryAsShared(new THREE.PlaneGeometry(5.6, 20.5)),

  // 2. Muros curvos del coliseo, gradas en sombra y arcadas (260° alrededor de -Z)
  podiumWall: markGeometryAsShared(
    new THREE.CylinderGeometry(16.05, 16.25, 3.6, 36, 1, true, Math.PI * 0.28, Math.PI * 1.44)
  ),
  podiumCornice: markGeometryAsShared(
    new THREE.TorusGeometry(15.9, 0.3, 6, 36, Math.PI * 1.44)
  ),
  outerRotundaWall: markGeometryAsShared(
    new THREE.CylinderGeometry(21.6, 21.9, 16.5, 36, 1, true, Math.PI * 0.25, Math.PI * 1.5)
  ),
  upperBalconyCornice: markGeometryAsShared(
    new THREE.TorusGeometry(21.1, 0.42, 6, 36, Math.PI * 1.44)
  ),
  seatingTiers: createColiseumSeatingTiersGeometry(),
  arcadeStonework: createColiseumArcadeGeometry(),
  // Receso oscuro detrás de la arcada superior para dar profundidad a los arcos
  arcadeBackingDark: markGeometryAsShared(
    new THREE.CylinderGeometry(22.15, 22.15, 16.5, 28, 1, true, Math.PI * 0.24, Math.PI * 1.52)
  ),

  // Gran Arco del Triunfo medieval trasero con pilastras y rastrillo en sombra
  triumphalArchRing: createColiseumStoneArchGeometry(4.1, 3.8, 3.4, 0.85, 1.15, 11),
  triumphalArchPiers: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.5, 4.1, 1.35), position: [-4.15, 2.05, 0] },
      { geometry: new THREE.BoxGeometry(1.5, 4.1, 1.35), position: [4.15, 2.05, 0] },
      { geometry: new THREE.BoxGeometry(1.75, 0.34, 1.55), position: [-4.15, 3.92, 0] },
      { geometry: new THREE.BoxGeometry(1.75, 0.34, 1.55), position: [4.15, 3.92, 0] },
      // Muro de fondo oscuro en el vano del arco
      { geometry: new THREE.BoxGeometry(7.2, 6.8, 0.35), position: [0, 3.4, -0.58] },
    ])
  ),
  triumphalPortcullis: markGeometryAsShared(
    mergeStaticGeometries([
      // Barras verticales y horizontales de rastrillo medieval en hierro forjado
      { geometry: new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6), position: [-2.4, 3.6, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.06, 5.8, 6), position: [-1.2, 3.9, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.06, 6.0, 6), position: [0, 4.0, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.06, 5.8, 6), position: [1.2, 3.9, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6), position: [2.4, 3.6, -0.22] },
      { geometry: new THREE.BoxGeometry(6.6, 0.14, 0.12), position: [0, 2.5, -0.22] },
      { geometry: new THREE.BoxGeometry(6.4, 0.14, 0.12), position: [0, 4.1, -0.22] },
      { geometry: new THREE.BoxGeometry(5.2, 0.14, 0.12), position: [0, 5.6, -0.22] },
    ])
  ),

  // 3. Columnas medievales de piedra rústica (sin franjas azul celeste sci-fi) + antorcha
  columnStone: markGeometryAsShared(
    mergeStaticGeometries([
      // Plinto cuadrado escalonado apoyado en Y = 0
      { geometry: new THREE.BoxGeometry(1.75, 0.42, 1.75), position: [0, 0.21, 0] },
      { geometry: new THREE.BoxGeometry(1.42, 0.34, 1.42), position: [0, 0.59, 0] },
      // Fuste ochavado de piedra rústica
      { geometry: new THREE.CylinderGeometry(0.56, 0.64, 8.8, 8), position: [0, 5.16, 0] },
      // Anillos tallados sutiles de piedra (no emisivos)
      { geometry: new THREE.CylinderGeometry(0.67, 0.69, 0.26, 8), position: [0, 2.6, 0] },
      { geometry: new THREE.CylinderGeometry(0.64, 0.66, 0.26, 8), position: [0, 5.6, 0] },
      { geometry: new THREE.CylinderGeometry(0.62, 0.64, 0.26, 8), position: [0, 8.4, 0] },
      // Capitel de piedra
      { geometry: new THREE.BoxGeometry(1.48, 0.36, 1.48), position: [0, 9.74, 0] },
      { geometry: new THREE.BoxGeometry(1.76, 0.28, 1.76), position: [0, 10.06, 0] },
    ])
  ),
  columnIronAndTorchSconce: markGeometryAsShared(
    mergeStaticGeometries([
      // Cinchas de hierro forjado discretas
      { geometry: new THREE.CylinderGeometry(0.64, 0.64, 0.09, 8), position: [0, 2.4, 0] },
      { geometry: new THREE.CylinderGeometry(0.61, 0.61, 0.09, 8), position: [0, 5.4, 0] },
      // Soporte de antorcha montado en la cara frontal (+Z) de la columna
      { geometry: new THREE.BoxGeometry(0.2, 0.48, 0.1), position: [0, 3.55, 0.64] },
      {
        geometry: new THREE.CylinderGeometry(0.05, 0.04, 0.62, 6),
        position: [0, 3.74, 0.84],
        rotation: [0.42, 0, 0],
      },
      { geometry: new THREE.CylinderGeometry(0.15, 0.09, 0.22, 8), position: [0, 3.98, 0.96] },
    ])
  ),

  // 4. Braseros de arena (pedestal + cuenco de hierro forjado, Y = 0..1.76, sin conos rígidos)
  brazierStandAndBowl: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.74, 0.92, 0.32, 8), position: [0, 0.16, 0] },
      { geometry: new THREE.CylinderGeometry(0.38, 0.52, 1.12, 8), position: [0, 0.88, 0] },
      { geometry: new THREE.CylinderGeometry(0.84, 0.48, 0.5, 10), position: [0, 1.58, 0] },
      {
        geometry: new THREE.TorusGeometry(0.82, 0.085, 6, 12),
        position: [0, 1.82, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
    ])
  ),
  brazierEmberDisc: markGeometryAsShared(new THREE.CircleGeometry(0.74, 18)),
  brazierRimCoals: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.DodecahedronGeometry(0.2, 0), position: [-0.52, 1.84, 0.22] },
      { geometry: new THREE.DodecahedronGeometry(0.18, 0), position: [0.5, 1.83, 0.28] },
      { geometry: new THREE.DodecahedronGeometry(0.21, 0), position: [0.08, 1.85, -0.54] },
      { geometry: new THREE.DodecahedronGeometry(0.18, 0), position: [-0.44, 1.82, -0.36] },
      { geometry: new THREE.DodecahedronGeometry(0.19, 0), position: [0.48, 1.83, -0.28] },
      { geometry: new THREE.DodecahedronGeometry(0.17, 0), position: [-0.08, 1.83, 0.54] },
    ])
  ),

  // 5. Estrado Imperial Escalonado del Heraldo (superficie superior en Y = 0.64, borde frontal en Z = -4.95)
  daisLowerStep: markGeometryAsShared(
    new THREE.CylinderGeometry(6.2, 6.45, 0.32, 24, 1, false, Math.PI / 2, Math.PI)
  ),
  daisUpperStage: markGeometryAsShared(
    new THREE.CylinderGeometry(5.45, 5.6, 0.32, 24, 1, false, Math.PI / 2, Math.PI)
  ),
  daisFrontRimGold: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(12.4, 0.07, 0.12), position: [0, 0.31, -4.52] },
      { geometry: new THREE.BoxGeometry(10.9, 0.07, 0.12), position: [0, 0.63, -4.97] },
    ])
  ),
  daisTopCarpetInlay: markGeometryAsShared(
    new THREE.CircleGeometry(4.95, 24, 0, Math.PI)
  ),

  // Planos ligeros para derrames de luz, sombras y partículas
  quadPlane: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
};

const COLISEUM_COLUMN_SPECS: Array<{ pos: [number, number, number]; rotY: number }> = [
  { pos: [-9.2, 0, -10.3], rotY: 0.38 },
  { pos: [-4.9, 0, -11.3], rotY: 0.16 },
  { pos: [4.9, 0, -11.3], rotY: -0.16 },
  { pos: [9.2, 0, -10.3], rotY: -0.38 },
];

// 4 Braseros principales de la arena (alineados con los 4 obstáculos circulares)
const COLISEUM_BRAZIER_POSITIONS: [number, number, number][] = [
  [-11.5, 0, 1.0],
  [11.5, 0, 1.0],
  [-5.5, 0, -5.0],
  [5.5, 0, -5.0],
];

// Estandartes rojos y dorados anclados a la cornisa del muro curvo del ruedo y al arco monumental trasero
const COLISEUM_WALL_BANNERS: MedievalBannerPlacement[] = [
  // Anclados en la cornisa del muro inferior del ruedo (r ≈ 15.5, y = 3.55 -> cuelgan hasta y = 0.55)
  { position: [-14.3, 3.55, -6.1], rotationY: 1.16, width: 1.45, height: 3.0, variant: 'crimson', phase: 0.2 },
  { position: [-11.4, 3.55, -10.5], rotationY: 0.82, width: 1.5, height: 3.05, variant: 'crimson', phase: 1.3 },
  { position: [-6.9, 3.55, -13.85], rotationY: 0.46, width: 1.55, height: 3.1, variant: 'crimson', phase: 2.4 },
  { position: [6.9, 3.55, -13.85], rotationY: -0.46, width: 1.55, height: 3.1, variant: 'crimson', phase: 0.9 },
  { position: [11.4, 3.55, -10.5], rotationY: -0.82, width: 1.5, height: 3.05, variant: 'crimson', phase: 2.0 },
  { position: [14.3, 3.55, -6.1], rotationY: -1.16, width: 1.45, height: 3.0, variant: 'crimson', phase: 3.1 },
  // Estandartes altos flanqueando el Gran Arco del Triunfo trasero y la arcada superior
  { position: [-4.15, 7.1, -11.75], rotationY: 0, width: 1.65, height: 3.9, variant: 'crimson', phase: 1.7 },
  { position: [4.15, 7.1, -11.75], rotationY: 0, width: 1.65, height: 3.9, variant: 'crimson', phase: 2.8 },
  { position: [-12.2, 11.4, -16.6], rotationY: 0.62, width: 2.0, height: 4.5, variant: 'crimson', phase: 0.6 },
  { position: [12.2, 11.4, -16.6], rotationY: -0.62, width: 2.0, height: 4.5, variant: 'crimson', phase: 2.2 },
];

interface ColiseumSparkSpec {
  originX: number;
  originY: number;
  originZ: number;
  riseHeight: number;
  speed: number;
  phase: number;
  driftX: number;
  driftZ: number;
  swayAmp: number;
  swayFreq: number;
  size: number;
}

interface ColiseumBrazierRefs {
  outer: THREE.Sprite | null;
  mid: THREE.Sprite | null;
  core: THREE.Sprite | null;
  halo: THREE.Sprite | null;
}

export function ColiseumInterior({
  campaignPhase,
  alleyFightNumber,
  isColiseumCleared = false,
  isRepeatedTournament = false,
  tournamentRound = 1,
  onExitColiseum,
  onStartTournamentBattle,
  onStartSurvivalColiseum,
  onOpenGladiatorDuel,
  isModalActive = false,
  activeDialogue,
  setActiveDialogue,
}: ColiseumInteriorProps) {
  const isInputBlocked = Boolean(isModalActive || activeDialogue);
  const floorMode = useFloorRenderMode();
  const coliseumFloorSpriteTex = useMemo(() => getColiseumFloorSpriteTexture(), []);
  const coliseumSandSpriteTex = useMemo(() => getColiseumSandRingSpriteTexture(), []);
  const coliseumCarpetSpriteTex = useMemo(() => getCarpetSpriteTexture('#7f1d1d', '#f59e0b'), []);

  const leftBrazierLightRef = useRef<THREE.PointLight>(null);
  const rightBrazierLightRef = useRef<THREE.PointLight>(null);
  const rearCenterLightRef = useRef<THREE.PointLight>(null);
  const wardenCoolLightRef = useRef<THREE.PointLight>(null);
  const sparksMeshRef = useRef<THREE.InstancedMesh>(null);
  const particleAccumRef = useRef(0);
  const timerRef = useSceneTimer();
  const isMobile = isMobileOptimizationTarget();

  const brazierRefs = useRef<ColiseumBrazierRefs[]>(
    COLISEUM_BRAZIER_POSITIONS.map(() => ({
      outer: null,
      mid: null,
      core: null,
      halo: null,
    }))
  );
  const columnTorchFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const columnTorchHaloRefs = useRef<Array<THREE.Sprite | null>>([]);

  // Texturas procedurales cacheadas compartidas
  const textures = useMemo(() => {
    return {
      stoneWall: getWorkshopStoneWallTexture(),
      stoneBump: getStoneGrainBumpMap(),
      metalRough: getBrushedMetalRoughnessMap(),
      contactShadow: getContactShadowTexture(),
      emberBed: getCrucibleEmberBedTexture(),
      flameOuter: getOrganicFlameTexture('outer'),
      flameMid: getOrganicFlameTexture('mid'),
      flameCore: getOrganicFlameTexture('core'),
      flameLantern: getOrganicFlameTexture('lantern'),
      amberHalo: getSoftRadialHaloTexture('#ff8b2c'),
      warmSpill: getWarmLightGlowTexture('#ff8426'),
      wardenTealGlow: getSoftRadialHaloTexture('#2dd4bf'),
      sparkGlow: getSoftRadialHaloTexture('#ffc05e'),
    };
  }, []);

  // Materiales locales del Coliseo (liberados limpiamente al salir sin afectar texturas compartidas)
  const mats = useMemo(() => {
    return {
      floorSprite: new THREE.MeshStandardMaterial({
        color: '#c4b8ad',
        map: coliseumFloorSpriteTex,
        bumpMap: textures.stoneBump,
        bumpScale: 0.08,
        roughness: 0.84,
        metalness: 0.08,
      }),
      floorFallback: new THREE.MeshStandardMaterial({
        color: '#342b26',
        bumpMap: textures.stoneBump,
        bumpScale: 0.08,
        roughness: 0.86,
        metalness: 0.08,
      }),
      sandSprite: new THREE.MeshStandardMaterial({
        color: '#d4c4b4',
        map: coliseumSandSpriteTex,
        bumpMap: textures.stoneBump,
        bumpScale: 0.06,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      carpetSprite: new THREE.MeshStandardMaterial({
        color: '#d8cfc6',
        map: coliseumCarpetSpriteTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.86,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      podiumStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.1,
        color: '#a99b8e',
        roughness: 0.92,
        metalness: 0.05,
        side: THREE.DoubleSide,
      }),
      seatingStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        color: '#6b6058',
        roughness: 0.94,
        metalness: 0.04,
      }),
      outerWallStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        color: '#5a5049',
        roughness: 0.95,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      arcadeDarkBacking: new THREE.MeshBasicMaterial({
        color: '#0c0807',
        side: THREE.DoubleSide,
      }),
      columnStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.1,
        color: '#a89c90',
        roughness: 0.89,
        metalness: 0.06,
      }),
      corniceStone: new THREE.MeshStandardMaterial({
        color: '#7d6e61',
        roughness: 0.84,
        metalness: 0.12,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#343840',
        roughnessMap: textures.metalRough,
        roughness: 0.54,
        metalness: 0.62,
      }),
      daisStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.08,
        color: '#8f7d72',
        roughness: 0.85,
        metalness: 0.1,
      }),
      daisCrimsonTop: new THREE.MeshStandardMaterial({
        color: '#6e1622',
        roughness: 0.82,
        metalness: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      goldTrim: new THREE.MeshStandardMaterial({
        color: '#c98e32',
        roughness: 0.36,
        metalness: 0.76,
      }),
      emberBed: new THREE.MeshStandardMaterial({
        map: textures.emberBed,
        emissiveMap: textures.emberBed,
        color: '#e07a3b',
        emissive: '#e85216',
        emissiveIntensity: 1.65,
        roughness: 0.62,
      }),
      charredCoal: new THREE.MeshStandardMaterial({
        color: '#1b1513',
        roughness: 0.96,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      brazierFloorSpill: new THREE.MeshBasicMaterial({
        map: textures.warmSpill,
        color: '#ff8a2e',
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      wardenFloorTealSpill: new THREE.MeshBasicMaterial({
        map: textures.wardenTealGlow,
        color: '#2dd4bf',
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      torchFlame: new THREE.SpriteMaterial({
        map: textures.flameLantern,
        color: '#ffba5c',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      torchHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff8e32',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      sparkMat: new THREE.MeshBasicMaterial({
        map: textures.sparkGlow,
        color: '#ffc66d',
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };
  }, [textures, coliseumFloorSpriteTex, coliseumSandSpriteTex, coliseumCarpetSpriteTex]);

  // Materiales independientes por brasero para parpadeo y vaivén desfasados (comparten texturas)
  const brazierSpriteMats = useMemo(() => {
    return COLISEUM_BRAZIER_POSITIONS.map(() => ({
      outer: new THREE.SpriteMaterial({
        map: textures.flameOuter,
        color: '#ff7d28',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      mid: new THREE.SpriteMaterial({
        map: textures.flameMid,
        color: '#ffce66',
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      core: new THREE.SpriteMaterial({
        map: textures.flameCore,
        color: '#fff6d6',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      halo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff862c',
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    }));
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => {
        try {
          m.dispose();
        } catch (_) {}
      });
      brazierSpriteMats.forEach((set) => {
        try {
          set.outer.dispose();
          set.mid.dispose();
          set.core.dispose();
          set.halo.dispose();
        } catch (_) {}
      });
    };
  }, [mats, brazierSpriteMats]);

  // Chispas suaves elevándose desde los 4 braseros + unas pocas en suspensión (bajo conteo para FPS)
  const sparkSpecs = useMemo<ColiseumSparkSpec[]>(() => {
    const perBrazier = isMobile ? 3 : 5;
    const airCount = isMobile ? 4 : 8;
    const list: ColiseumSparkSpec[] = [];

    COLISEUM_BRAZIER_POSITIONS.forEach((bp, bIdx) => {
      for (let k = 0; k < perBrazier; k++) {
        const idx = bIdx * perBrazier + k;
        const h1 = ((Math.sin(idx * 47.3 + 2.1) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.sin(idx * 91.7 + 7.4) * 29713.1729) % 1 + 1) % 1;
        const h3 = ((Math.sin(idx * 29.1 + 11.3) * 19531.1173) % 1 + 1) % 1;
        list.push({
          originX: bp[0] + (h1 - 0.5) * 0.65,
          originY: 2.05 + h2 * 0.25,
          originZ: bp[2] + (h3 - 0.5) * 0.65,
          riseHeight: 3.1 + h2 * 1.4,
          speed: 0.21 + h1 * 0.13,
          phase: k / perBrazier + h3 * 0.25,
          driftX: (h2 - 0.5) * 0.75,
          driftZ: (h3 - 0.5) * 0.75,
          swayAmp: 0.16 + h1 * 0.18,
          swayFreq: 1.7 + h2 * 1.2,
          size: 0.15 + h3 * 0.11,
        });
      }
    });

    for (let i = 0; i < airCount; i++) {
      const h1 = ((Math.sin(i * 113.1 + 4.2) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 197.7 + 9.8) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 67.3 + 1.9) * 19531.1173) % 1 + 1) % 1;
      list.push({
        originX: (h1 - 0.5) * 22,
        originY: 1.0 + h3 * 2.5,
        originZ: -7.5 + h2 * 14.5,
        riseHeight: 3.6 + h3 * 2.2,
        speed: 0.08 + h1 * 0.05,
        phase: i / airCount + h2 * 0.3,
        driftX: (h3 - 0.5) * 1.2,
        driftZ: (h1 - 0.5) * 1.0,
        swayAmp: 0.32 + h2 * 0.24,
        swayFreq: 0.85 + h3 * 0.55,
        size: 0.12 + h1 * 0.09,
      });
    }

    return list;
  }, [isMobile]);

  const sparkArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [coliseumGeos.quadPlane, mats.sparkMat, sparkSpecs.length],
    [mats.sparkMat, sparkSpecs.length]
  );

  // NPCs idénticos (sprites, nombres y diálogos intactos); Heraldo apoyado sobre el estrado (y = 0.64) sin recorte
  const coliseumNpcs = [
    {
      id: 'arena_herald',
      name: 'Heraldo Máximo de la Arena',
      title: 'Maestro de Ceremonias del Torneo',
      role: 'CHALLENGER' as const,
      pos: [0, 0.64, -5.8] as [number, number, number],
      color: '#f59e0b',
      dialogue:
        campaignPhase === 'TOURNAMENT'
          ? isRepeatedTournament
            ? `¡Bienvenido de vuelta a la Gran Arena (Ronda ${tournamentRound}/3)! En la repetición del Gran Torneo, Cuartos de Final y Semifinales otorgan EXP de Héroe pero no entregan oro (0 Oro) hasta ganar la Gran Final (+1000 Oro y recompensa especial). ¿Listo para el reto?`
            : `¡Gloria al aspirante! Has superado las 12 pruebas de la callejuela y la Gran Arena abre sus puertas para el Gran Torneo (Ronda ${tournamentRound}/3) con EXP progresiva y oro en juego. ¿Estás listo para batirte por la corona?`
          : '¡Saludos, duelista! Para inscribirte en el cuadro oficial del Gran Torneo debes conquistar primero los 12 combates de la callejuela (' +
            alleyFightNumber +
            '/12 completados). Regresa cuando hayas clasificado como aspirante oficial para iniciar tu camino hacia la corona.',
      hasTournamentAction: campaignPhase === 'TOURNAMENT',
      portraits: getInteriorNpcPortraitUrls({
        id: 'arena_herald',
        name: 'Heraldo Máximo de la Arena',
        extraTokens: ['heraldo', 'heraldo_maximo', 'heraldo_arena', 'valerius'],
      }),
    },
    {
      id: 'gladiator_brutus',
      name: 'Brutus el Invicto',
      title: 'Gladiador de los Siete Asaltos',
      role: 'CHALLENGER' as const,
      pos: [-9.5, 0, 1.0] as [number, number, number],
      color: '#ef4444',
      dialogue: isColiseumCleared
        ? '¿Deseas batirte en duelo directo contra los 6 gladiadores del Gran Torneo? Has demostrado tu temple al conquistar el Coliseo. Selecciona a tu rival en el Desafío de Gladiadores y prueba tu mazo con modificadores de dificultad.'
        : 'El Desafío de Gladiadores solo está reservado para los campeones que hayan conquistado el Coliseo. Supera el Gran Torneo de la arena para que los gladiadores de élite acepten tus desafíos directos.',
      hasDuelAction: isColiseumCleared,
      portraits: getInteriorNpcPortraitUrls({
        id: 'gladiator_brutus',
        name: 'Brutus el Invicto',
        extraTokens: ['brutus', 'brutus_el_invicto', 'brutus_invicto'],
      }),
    },
    {
      id: 'coliseum_warden',
      name: 'Guardián del Foso Infinito',
      title: 'Custodio del Modo Supervivencia',
      role: 'CHALLENGER' as const,
      pos: [9.5, 0, 1.0] as [number, number, number],
      color: '#10b981',
      dialogue:
        'En el Coliseo Infinito las oleadas nunca cesan. Cuanto más resistas, más oro, títulos y minerales de meteorito obtendrás para forjar tu leyenda. ¿Te atreves a descender al foso?',
      hasSurvivalAction: true,
      portraits: getInteriorNpcPortraitUrls({
        id: 'coliseum_warden',
        name: 'Guardián del Foso Infinito',
        extraTokens: ['guardian_foso', 'guardian_del_foso', 'centinela', 'guardian'],
      }),
    },
  ];

  const {
    playerRef,
    isPlayerWalking,
    nearestInteractable,
    setMoveTarget,
    updateInteractablePosition,
    clearInteractablePosition,
  } = useInteriorNavigation({
    initialPosition: [0, 0, 7.5],
    speed: 9.5,
    bounds: { minX: -14.0, maxX: 14.0, minZ: -9.8, maxZ: 13.5 },
    footstepSound: 'stone',
    isInputBlocked,
    cameraConfig: {
      xFactor: 0.45,
      y: 10.2,
      zOffset: 11.2,
      lookAtXFactor: 0.35,
      lookAtY: 1.4,
      lookAtZOffset: -3.2,
    },
    exitZone: { minZ: 12.8, maxAbsX: 3.8, onExit: onExitColiseum },
    interactables: coliseumNpcs.map((npc) => ({
      id: npc.id,
      x: npc.pos[0],
      z: npc.pos[2],
      radius: 3.5,
    })),
    obstacles: [
      // Estrado escalonado central del Heraldo (borde frontal en z = -4.5)
      { type: 'aabb', minX: -5.6, maxX: 5.6, minZ: -8.2, maxZ: -4.2 },
      // 4 Braseros de la arena
      { type: 'circle', x: -11.5, z: 1.0, radius: 1.3 },
      { type: 'circle', x: 11.5, z: 1.0, radius: 1.3 },
      { type: 'circle', x: -5.5, z: -5.0, radius: 1.3 },
      { type: 'circle', x: 5.5, z: -5.0, radius: 1.3 },
    ],
  });

  useFrame((state, delta) => {
    if (isInputBlocked) return;
    const clampedDelta = Math.min(delta, 0.05);
    const t = timerRef.current?.update(clampedDelta) ?? 0;

    // 1. Parpadeo cálido suave de las luces de los braseros + respiración sutil del brillo frío del Guardián
    if (leftBrazierLightRef.current) {
      const fL = 1 + Math.sin(t * 5.7) * 0.075 + Math.cos(t * 10.3) * 0.035;
      leftBrazierLightRef.current.intensity = 40 * fL;
    }
    if (rightBrazierLightRef.current) {
      const fR = 1 + Math.sin(t * 6.1 + 1.9) * 0.075 + Math.cos(t * 11.1) * 0.035;
      rightBrazierLightRef.current.intensity = 34 * fR;
    }
    if (rearCenterLightRef.current) {
      const fC = 1 + Math.sin(t * 5.2 + 0.8) * 0.065 + Math.cos(t * 9.5) * 0.03;
      rearCenterLightRef.current.intensity = 46 * fC;
    }
    if (wardenCoolLightRef.current) {
      wardenCoolLightRef.current.intensity = 15 + Math.sin(t * 1.9) * 2.0;
    }

    // 2. Llamas orgánicas multicapa y halos difuminados en los 4 braseros
    for (let i = 0; i < COLISEUM_BRAZIER_POSITIONS.length; i++) {
      const refs = brazierRefs.current[i];
      const bMats = brazierSpriteMats[i];
      if (!refs || !bMats) continue;

      const w1 = Math.sin(t * 6.0 + i * 1.85);
      const w2 = Math.cos(t * 9.7 + i * 2.65);
      const w3 = Math.sin(t * 14.9 + i * 1.3);
      const stretch = 1 + w1 * 0.085 + w2 * 0.045 + w3 * 0.02;
      const squashX = 1 - (stretch - 1) * 0.34;

      if (refs.outer) {
        refs.outer.scale.set(1.5 * squashX, 1.82 * stretch, 1);
        bMats.outer.rotation = w1 * 0.08 + w3 * 0.025;
        bMats.outer.opacity = 0.82 + w2 * 0.07;
      }
      if (refs.mid) {
        const midStretch = 1 + w2 * 0.07 - w1 * 0.03;
        refs.mid.scale.set(1.12 * (1 - (midStretch - 1) * 0.28), 1.38 * midStretch, 1);
        bMats.mid.rotation = -w2 * 0.065;
        bMats.mid.opacity = 0.8 + w1 * 0.08;
      }
      if (refs.core) {
        const cp = 1 + w3 * 0.06 + w1 * 0.04;
        refs.core.scale.set(0.72 * cp, 0.88 * cp, 1);
      }
      if (refs.halo) {
        const hs = 3.85 * (0.94 + stretch * 0.07);
        refs.halo.scale.set(hs, hs, 1);
        bMats.halo.opacity = 0.48 * (0.92 + w1 * 0.08);
      }
    }

    // 3. Antorchas pequeñas parpadeando en las 4 columnas de piedra del fondo
    for (let i = 0; i < COLISEUM_COLUMN_SPECS.length; i++) {
      const fl = columnTorchFlameRefs.current[i];
      const hl = columnTorchHaloRefs.current[i];
      const tf = 1 + Math.sin(t * 7.1 + i * 2.05) * 0.08 + Math.cos(t * 11.4 + i) * 0.03;
      if (fl) {
        fl.scale.set(0.56, 0.76 * tf, 1);
      }
      if (hl) {
        const hs = 2.45 * (0.95 + tf * 0.05);
        hl.scale.set(hs, hs, 1);
      }
    }

    // 4. Chispas cálidas suaves ascendiendo desde los braseros (throttled ~24 Hz en móviles)
    if (isMobile) {
      particleAccumRef.current += clampedDelta;
      if (particleAccumRef.current < 1 / 24) return;
      particleAccumRef.current = 0;
    }

    const sparksMesh = sparksMeshRef.current;
    if (sparksMesh) {
      const camQuat = state.camera.quaternion;
      for (let i = 0; i < sparkSpecs.length; i++) {
        const sp = sparkSpecs[i];
        const p = (t * sp.speed + sp.phase) % 1;
        const sway = Math.sin(t * sp.swayFreq + i * 1.9) * sp.swayAmp * (0.3 + p * 0.7);
        const env = Math.pow(Math.sin(p * Math.PI), 0.7);
        const twinkle = 0.78 + 0.22 * Math.sin(t * 7.8 + i * 2.7);
        const s = sp.size * env * twinkle;

        tempSparkDummy.position.set(
          sp.originX + sp.driftX * p + sway,
          sp.originY + sp.riseHeight * p,
          sp.originZ + sp.driftZ * p
        );
        tempSparkDummy.quaternion.copy(camQuat);
        tempSparkDummy.scale.set(s, s * 1.22, 1);
        tempSparkDummy.updateMatrix();
        sparksMesh.setMatrixAt(i, tempSparkDummy.matrix);
      }
      sparksMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const shellNpcs: InteriorNpcItem[] = coliseumNpcs.map((npc) => ({
    id: npc.id,
    name: npc.name,
    title: npc.title,
    role: npc.role,
    pos: npc.pos,
    color: npc.color,
    portraitUrls: npc.portraits,
    onInteract: () => {
      if (activeDialogue) return;
      gameAudio.playCrispClick();
      if (npc.id === 'arena_herald') {
        if (campaignPhase === 'TOURNAMENT') {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: '⚔️ Combatir en el Gran Torneo',
            avatarImgUrl: npc.portraits?.[0],
            candidateAvatarUrls: npc.portraits,
            action: () => {
              setActiveDialogue(null);
              onStartTournamentBattle();
            },
          });
        } else {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: '🔒 Torneo Bloqueado (Supera 12 Duelos)',
            avatarImgUrl: npc.portraits?.[0],
            candidateAvatarUrls: npc.portraits,
            action: () => setActiveDialogue(null),
          });
        }
      } else if (npc.hasSurvivalAction) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: 'Desafiar Coliseo Infinito',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            onStartSurvivalColiseum();
          },
        });
      } else if (npc.id === 'gladiator_brutus') {
        if (isColiseumCleared) {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: '⚔️ Desafío de Gladiadores',
            avatarImgUrl: npc.portraits?.[0],
            candidateAvatarUrls: npc.portraits,
            action: () => {
              setActiveDialogue(null);
              if (onOpenGladiatorDuel) onOpenGladiatorDuel();
            },
          });
        } else {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: '🔒 Bloqueado (Supera el Coliseo)',
            avatarImgUrl: npc.portraits?.[0],
            candidateAvatarUrls: npc.portraits,
            action: () => setActiveDialogue(null),
          });
        }
      } else {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '¡Por la gloria!',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => setActiveDialogue(null),
        });
      }
    },
  }));

  return (
    <InteriorShell
      playerRef={playerRef}
      initialPlayerPos={[0, 0, 7.5]}
      isPlayerWalking={isPlayerWalking}
      nearestInteractable={nearestInteractable}
      exitConfig={{
        position: [0, 1.8, 13.0],
        distanceFactor: 18,
        label: 'SALIR A LA CIUDAD',
        visible: !isInputBlocked,
        onExit: onExitColiseum,
      }}
      npcs={shellNpcs}
      showNpcs={!isModalActive}
      showNpcLabels={!isInputBlocked}
      npcLabelDistanceFactor={18}
      npcTheme="amber"
      disableNpcClicks={Boolean(activeDialogue)}
      isInteractBlocked={isInputBlocked}
      onNpcPositionChange={updateInteractablePosition}
      onNpcPositionClear={clearInteractablePosition}
    >
      {/* Fondo cálido oscuro y niebla suave de anfiteatro */}
      <color attach="background" args={['#120b09']} />
      <fog attach="fog" args={['#140c0a', 26, 52]} />

      {/* Luz ambiental cálida muy tenue para revelar muros, arcos y gradas conservando el ambiente oscuro */}
      <ambientLight intensity={1.45} color="#6d4e3b" />
      <hemisphereLight args={['#8d6b52', '#261a14', 0.92]} />
      <directionalLight position={[4, 22, 10]} intensity={1.55} color="#ffdfb8" />

      {/* Luces cálidas de braseros sobre la arena + contraste frío verde-azulado tenue cerca del Guardián */}
      <pointLight
        ref={rearCenterLightRef}
        position={[0, 5.2, -7.8]}
        intensity={46}
        color="#ff8d38"
        distance={28}
        decay={1.35}
      />
      <pointLight
        ref={leftBrazierLightRef}
        position={[-9.5, 3.4, -0.8]}
        intensity={40}
        color="#ff8832"
        distance={22}
        decay={1.45}
      />
      {!isMobile && (
        <pointLight
          ref={rightBrazierLightRef}
          position={[8.5, 3.4, -2.5]}
          intensity={34}
          color="#ff8832"
          distance={20}
          decay={1.45}
        />
      )}
      {/* Contraste frío verde-azulado sutil junto al Guardián del Foso Infinito */}
      <pointLight
        ref={wardenCoolLightRef}
        position={[9.6, 2.5, 2.2]}
        intensity={15}
        color="#2dd4bf"
        distance={13}
        decay={1.65}
      />

      {/* ========================================================
          1. SUELO DE LOSAS DE LA ARENA, RUEDO Y ALFOMBRA (DEBAJO DE LAS SOMBRAS DE CONTACTO)
         ======================================================== */}
      <mesh
        geometry={coliseumGeos.floorSlab}
        material={floorMode === 'SPRITES' ? mats.floorSprite : mats.floorFallback}
        position={[0, -0.225, 0]}
        receiveShadow={!isMobile}
        onPointerDown={(e) => {
          if (isInputBlocked) return;
          e.stopPropagation();
          setMoveTarget(e.point.x, e.point.z);
        }}
      />

      {floorMode === 'SPRITES' ? (
        <mesh
          geometry={coliseumGeos.arenaSandSpritePlane}
          material={mats.sandSprite}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.006, 0]}
          renderOrder={1}
          onPointerDown={(e) => {
            if (isInputBlocked) return;
            e.stopPropagation();
            setMoveTarget(e.point.x, e.point.z);
          }}
        />
      ) : (
        <mesh geometry={coliseumGeos.arenaSandCircle} position={[0, 0.005, 0]}>
          <meshStandardMaterial color="#452b1d" roughness={0.92} />
        </mesh>
      )}

      {/* Alfombra Ceremonial Carmesí en Y = 0.012 (renderOrder 2) para no tapar la sombra del caballero (renderOrder 4) */}
      <mesh
        geometry={coliseumGeos.carpetImperial}
        material={mats.carpetSprite}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 2.2]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />

      {/* Contraste frío verde-azulado tenue sobre las losas cerca del Guardián del Foso Infinito */}
      <mesh
        geometry={coliseumGeos.quadPlane}
        material={mats.wardenFloorTealSpill}
        position={[9.6, 0.014, 1.1]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[7.4, 6.8, 1]}
        renderOrder={3}
        raycast={NOOP_RAYCAST}
      />

      {/* ========================================================
          2. MUROS CURVOS DE PIEDRA, ARCOS, GRADAS EN SOMBRA Y ESTANDARTES
         ======================================================== */}
      {/* Muro inferior curvo del ruedo y cornisa (theta ∈ [0.28π, 1.72π] ya abraza -Z sin rotar) */}
      <mesh
        geometry={coliseumGeos.podiumWall}
        material={mats.podiumStone}
        position={[0, 1.8, 0]}
      />
      <mesh
        geometry={coliseumGeos.podiumCornice}
        material={mats.corniceStone}
        position={[0, 3.6, 0]}
        rotation={[Math.PI / 2, 0, Math.PI * 0.78]}
      />

      {/* Gradas escalonadas concéntricas del coliseo en sombra */}
      <mesh geometry={coliseumGeos.seatingTiers} material={mats.seatingStone} />

      {/* Muro curvo exterior de piedra y respaldo oscuro tras la arcada */}
      <mesh
        geometry={coliseumGeos.outerRotundaWall}
        material={mats.outerWallStone}
        position={[0, 8.25, 0]}
      />
      <mesh
        geometry={coliseumGeos.arcadeBackingDark}
        material={mats.arcadeDarkBacking}
        position={[0, 8.25, 0]}
      />
      <mesh
        geometry={coliseumGeos.upperBalconyCornice}
        material={mats.corniceStone}
        position={[0, 13.0, 0]}
        rotation={[Math.PI / 2, 0, Math.PI * 0.78]}
      />

      {/* Pilastras inferiores y arcada monumental superior de piedra (1 sola geometría fusionada) */}
      <mesh geometry={coliseumGeos.arcadeStonework} material={mats.podiumStone} />

      {/* Gran Arco del Triunfo medieval detrás del estrado del Heraldo */}
      <group position={[0, 0, -12.6]}>
        <mesh geometry={coliseumGeos.triumphalArchPiers} material={mats.podiumStone} />
        <mesh geometry={coliseumGeos.triumphalArchRing} material={mats.columnStone} />
        <mesh geometry={coliseumGeos.triumphalPortcullis} material={mats.forgedIron} />
      </group>

      {/* Estandartes rojos carmesí con borde dorado ondeando suavemente en los muros del coliseo */}
      <WavingMedievalBanners
        banners={COLISEUM_WALL_BANNERS}
        isPaused={isInputBlocked}
        windStrength={0.75}
      />

      {/* ========================================================
          3. COLUMNAS MEDIEVALES DE PIEDRA RÚSTICA CON ANTORCHAS PEQUEÑAS (SIN FRANJAS SCI-FI)
         ======================================================== */}
      {COLISEUM_COLUMN_SPECS.map((col, idx) => (
        <group key={`medieval_col_${idx}`} position={col.pos} rotation={[0, col.rotY, 0]}>
          <mesh
            geometry={coliseumGeos.columnStone}
            material={mats.columnStone}
            castShadow={!isMobile}
            receiveShadow={!isMobile}
          />
          <mesh geometry={coliseumGeos.columnIronAndTorchSconce} material={mats.forgedIron} />
          {/* Sombra de contacto en la base de la columna */}
          <mesh
            geometry={coliseumGeos.quadPlane}
            material={mats.contactShadow}
            position={[0, 0.015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[2.6, 2.6, 1]}
            renderOrder={3}
            raycast={NOOP_RAYCAST}
          />
          {/* Antorcha encendida con llama orgánica suave y halo difuminado */}
          <sprite
            ref={(el) => {
              columnTorchHaloRefs.current[idx] = el;
            }}
            material={mats.torchHalo}
            position={[0, 4.3, 0.98]}
            scale={[2.45, 2.45, 1]}
            renderOrder={4}
            raycast={NOOP_RAYCAST}
          />
          <sprite
            ref={(el) => {
              columnTorchFlameRefs.current[idx] = el;
            }}
            material={mats.torchFlame}
            position={[0, 4.34, 0.98]}
            scale={[0.56, 0.76, 1]}
            renderOrder={5}
            raycast={NOOP_RAYCAST}
          />
        </group>
      ))}

      {/* ========================================================
          4. ESTRADO IMPERIAL ESCALONADO (TOPE EN Y = 0.64; HERALDO APOYADO ENCIMA SIN RECORTE)
         ======================================================== */}
      <group>
        <mesh
          geometry={coliseumGeos.daisLowerStep}
          material={mats.daisStone}
          position={[0, 0.16, -4.5]}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={coliseumGeos.daisUpperStage}
          material={mats.daisStone}
          position={[0, 0.48, -4.95]}
          receiveShadow={!isMobile}
        />
        <mesh geometry={coliseumGeos.daisFrontRimGold} material={mats.goldTrim} />
        {/* Tapete carmesí imperial sobre el estrado (y = 0.644, debajo de la sombra del Heraldo en y = 0.666) */}
        <mesh
          geometry={coliseumGeos.daisTopCarpetInlay}
          material={mats.daisCrimsonTop}
          position={[0, 0.644, -5.02]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* ========================================================
          5. LOS 4 BRASEROS CON LLAMAS ORGÁNICAS, HALOS DIFUMINADOS Y LUZ CÁLIDA EN LA ARENA
         ======================================================== */}
      {COLISEUM_BRAZIER_POSITIONS.map((pos, idx) => {
        const bMats = brazierSpriteMats[idx];
        return (
          <group key={`arena_brazier_${idx}`} position={pos}>
            {/* Derrame de luz cálida proyectado sobre la arena cercana */}
            <mesh
              geometry={coliseumGeos.quadPlane}
              material={mats.brazierFloorSpill}
              position={[0, 0.015, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[6.8, 6.8, 1]}
              renderOrder={3}
              raycast={NOOP_RAYCAST}
            />
            {/* Sombra de contacto oscura bajo la base del brasero */}
            <mesh
              geometry={coliseumGeos.quadPlane}
              material={mats.contactShadow}
              position={[0, 0.017, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[2.4, 2.4, 1]}
              renderOrder={3}
              raycast={NOOP_RAYCAST}
            />
            <mesh
              geometry={coliseumGeos.brazierStandAndBowl}
              material={mats.forgedIron}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
            />
            {/* Lecho de brasas radiales (núcleo cálido -> borde rojizo oscuro) */}
            <mesh
              geometry={coliseumGeos.brazierEmberDisc}
              material={mats.emberBed}
              position={[0, 1.82, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
            <mesh geometry={coliseumGeos.brazierRimCoals} material={mats.charredCoal} />

            {/* Halo radial difuminado (sin bordes duros, AdditiveBlending / depthWrite: false) */}
            <sprite
              ref={(el) => {
                brazierRefs.current[idx].halo = el;
              }}
              material={bMats.halo}
              position={[0, 2.34, 0]}
              scale={[3.85, 3.85, 1]}
              renderOrder={4}
              raycast={NOOP_RAYCAST}
            />
            {/* Llama orgánica en 3 capas (punta naranja-rojiza, cuerpo ámbar y núcleo amarillo-blanco) */}
            <sprite
              ref={(el) => {
                brazierRefs.current[idx].outer = el;
              }}
              material={bMats.outer}
              position={[0, 2.38, 0]}
              scale={[1.5, 1.82, 1]}
              renderOrder={5}
              raycast={NOOP_RAYCAST}
            />
            <sprite
              ref={(el) => {
                brazierRefs.current[idx].mid = el;
              }}
              material={bMats.mid}
              position={[0, 2.28, 0]}
              scale={[1.12, 1.38, 1]}
              renderOrder={6}
              raycast={NOOP_RAYCAST}
            />
            <sprite
              ref={(el) => {
                brazierRefs.current[idx].core = el;
              }}
              material={bMats.core}
              position={[0, 2.12, 0]}
              scale={[0.72, 0.88, 1]}
              renderOrder={7}
              raycast={NOOP_RAYCAST}
            />
          </group>
        );
      })}

      {/* Chispas suaves elevándose desde los braseros (1 sola llamada InstancedMesh) */}
      <instancedMesh
        ref={sparksMeshRef}
        args={sparkArgs}
        frustumCulled={false}
        renderOrder={6}
        raycast={NOOP_RAYCAST}
      />
    </InteriorShell>
  );
}
