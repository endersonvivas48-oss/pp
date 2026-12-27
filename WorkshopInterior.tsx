import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gameAudio } from './utils';
import {
  markGeometryAsShared,
  useSceneTimer,
} from './ThreeSceneCleanup';
import { mergeStaticGeometries } from './InstancedGlbGroup';
import { isMobileOptimizationTarget } from './glbRuntimeOptimizer';
import { useInteriorNavigation } from './useInteriorNavigation';
import { InteriorShell, InteriorNpcItem } from './InteriorShell';
import { getInteriorNpcPortraitUrls } from './npcPortraitResolver';
import {
  getArenaShieldTexture,
  getCrucibleEmberBedTexture,
  getOakBarkTexture,
  getOrganicFlameTexture,
  getSoftRadialHaloTexture,
  getSoftSmokeWispTexture,
  getWarmLightGlowTexture,
  getWorkshopFirebrickTexture,
  getWorkshopFlagstoneFloorTexture,
  getWorkshopStoneWallTexture,
  getWorkshopWoodPlankTexture,
} from './cityTextures';
import {
  getBrushedMetalRoughnessMap,
  getContactShadowTexture,
  getStoneGrainBumpMap,
} from './battleTextures';

export interface WorkshopDialogueData {
  speaker: string;
  role: string;
  text: string;
  actionText?: string;
  action?: () => void;
  secondaryActionText?: string;
  secondaryAction?: () => void;
  avatarImgUrl?: string;
  candidateAvatarUrls?: string[];
}

interface WorkshopInteriorProps {
  playerName: string;
  isForgeUnlocked?: boolean;
  onExitWorkshop: () => void;
  onOpenWorkshopCatalog: () => void;
  onOpenForgeCatalog: () => void;
  isModalActive?: boolean;
  activeDialogue: WorkshopDialogueData | null;
  setActiveDialogue: (d: WorkshopDialogueData | null) => void;
}

const NOOP_RAYCAST = () => {};
const tempWorkshopDummy = new THREE.Object3D();
const tempWorkshopSpinQuat = new THREE.Quaternion();
const tempWorkshopFinalQuat = new THREE.Quaternion();
const tempWorkshopZAxis = new THREE.Vector3(0, 0, 1);

/**
 * Crea un arco de piedra medieval segmentado (voussoirs) entre x = -halfSpan y x = +halfSpan.
 */
function createStoneArchGeometry(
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
    const tm = (t0 + t1) * 0.5;
    const a0 = Math.PI * (1 - t0);
    const a1 = Math.PI * (1 - t1);

    const x0 = Math.cos(a0) * halfSpan;
    const y0 = springY + Math.sin(a0) * rise;
    const x1 = Math.cos(a1) * halfSpan;
    const y1 = springY + Math.sin(a1) * rise;

    const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.14;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const isKeystone = i === Math.floor(segments / 2);
    const blockThick = isKeystone ? thickness * 1.24 : thickness;
    const blockDepth = isKeystone ? depth * 1.12 : depth;

    parts.push({
      geometry: new THREE.BoxGeometry(segLen, blockThick, blockDepth),
      position: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0],
      rotation: [0, 0, ang],
    });
    // Pequeña ménsula decorativa en los arranques del arco
    if (tm < 0.08 || tm > 0.92) {
      parts.push({
        geometry: new THREE.BoxGeometry(0.95, 0.48, depth * 1.2),
        position: [tm < 0.5 ? -halfSpan + 0.1 : halfSpan - 0.1, springY - 0.2, 0],
        rotation: [0, 0, 0],
      });
    }
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

// ========================================================
// GEOMETRÍAS COMPARTIDAS DEL TALLER DE HERRERÍA MEDIEVAL
// ========================================================
const workshopGeos = {
  // 1. Estructura principal: suelo de piedra, muros, techo abovedado, arcos y vigas
  floorSlab: markGeometryAsShared(new THREE.BoxGeometry(31, 0.5, 29)),
  backWall: markGeometryAsShared(new THREE.BoxGeometry(31, 13.5, 1.0)),
  sideWall: markGeometryAsShared(new THREE.BoxGeometry(1.0, 13.5, 29)),
  ceilingDeck: markGeometryAsShared(new THREE.PlaneGeometry(31, 29)),
  stoneArch: createStoneArchGeometry(13.5, 6.4, 3.9, 0.72, 0.95, 11),
  hearthArch: createStoneArchGeometry(1.75, 1.55, 1.35, 0.42, 1.05, 7),

  // Columnas laterales de piedra con base, fuste ochavado y capitel (Y = 0..7.2)
  sideColumnStone: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.38, 0.36, 1.38), position: [0, 0.18, 0] },
      { geometry: new THREE.BoxGeometry(1.12, 0.32, 1.12), position: [0, 0.52, 0] },
      { geometry: new THREE.CylinderGeometry(0.46, 0.52, 5.7, 8), position: [0, 3.53, 0] },
      { geometry: new THREE.BoxGeometry(1.16, 0.32, 1.16), position: [0, 6.52, 0] },
    ])
  ),
  // Aros de hierro y soporte de madera en cada columna lateral
  sideColumnTrim: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.51, 0.53, 0.14, 8), position: [0, 2.2, 0] },
      { geometry: new THREE.CylinderGeometry(0.5, 0.51, 0.14, 8), position: [0, 4.9, 0] },
    ])
  ),
  // Vigas gruesas de madera y ménsulas del techo
  longBeam: markGeometryAsShared(new THREE.BoxGeometry(0.56, 0.68, 28.5)),
  crossBeam: markGeometryAsShared(new THREE.BoxGeometry(28.5, 0.58, 0.62)),
  kneeBrace: markGeometryAsShared(new THREE.BoxGeometry(0.32, 2.25, 0.32)),

  // 2. Forja Central (Maestro Vulkan): mampostería refractaria, hogar abierto, campana y chimenea
  forgeMasonryBase: markGeometryAsShared(
    mergeStaticGeometries([
      // Basamento sólido (descansa en Y = 0)
      { geometry: new THREE.BoxGeometry(6.8, 0.3, 3.6), position: [0, 0.15, 0] },
      // Banco izquierdo y derecho del hogar dejando cámara frontal de fuego abierta
      { geometry: new THREE.BoxGeometry(1.75, 2.95, 3.2), position: [-2.4, 1.72, 0] },
      { geometry: new THREE.BoxGeometry(1.75, 2.95, 3.2), position: [2.4, 1.72, 0] },
      // Muro trasero refractario del hogar
      { geometry: new THREE.BoxGeometry(3.4, 3.25, 0.95), position: [0, 1.85, -1.12] },
      // Cama de ladrillo refractario donde arden las ascuas (Y = 0.3..1.35)
      { geometry: new THREE.BoxGeometry(3.35, 1.05, 2.25), position: [0, 0.82, 0.42] },
      // Repisa delantera del hogar para apoyar tenazas y hierro candente
      { geometry: new THREE.BoxGeometry(6.95, 0.24, 0.55), position: [0, 1.4, 1.65] },
      // Dintel superior sobre el arco de la boca del horno
      { geometry: new THREE.BoxGeometry(6.6, 0.52, 3.3), position: [0, 3.32, 0.05] },
    ])
  ),
  forgeHoodIron: markGeometryAsShared(
    mergeStaticGeometries([
      // Campana piramidal/troncocónica de hierro forjado remachado
      {
        geometry: new THREE.CylinderGeometry(1.55, 4.15, 3.1, 4),
        position: [0, 5.1, 0.15],
        rotation: [0, Math.PI / 4, 0],
      },
      // Conducto de chimenea ascendiendo hasta el techo
      { geometry: new THREE.BoxGeometry(2.35, 6.0, 2.15), position: [0, 9.5, -0.15] },
      // Faja de hierro forjado y parrilla de la boca del fuego
      { geometry: new THREE.BoxGeometry(6.72, 0.18, 3.42), position: [0, 3.6, 0.1] },
      { geometry: new THREE.BoxGeometry(3.0, 0.08, 0.12), position: [0, 1.48, 1.38] },
      { geometry: new THREE.BoxGeometry(0.1, 0.26, 1.4), position: [-0.9, 1.44, 0.65] },
      { geometry: new THREE.BoxGeometry(0.1, 0.26, 1.4), position: [0, 1.44, 0.65] },
      { geometry: new THREE.BoxGeometry(0.1, 0.26, 1.4), position: [0.9, 1.44, 0.65] },
    ])
  ),
  // Cama de ascuas y carbones encendidos con relieve 3D
  forgeCoalBed: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(1.18, 1.48, 0.34, 12), position: [0, 1.48, 0.35] },
      { geometry: new THREE.DodecahedronGeometry(0.45, 0), position: [-0.62, 1.56, 0.45] },
      { geometry: new THREE.DodecahedronGeometry(0.52, 0), position: [0.1, 1.62, 0.25] },
      { geometry: new THREE.DodecahedronGeometry(0.42, 0), position: [0.68, 1.54, 0.42] },
      { geometry: new THREE.DodecahedronGeometry(0.36, 0), position: [-0.18, 1.58, 0.72] },
    ])
  ),
  forgeCharredChunks: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.DodecahedronGeometry(0.24, 0), position: [-1.05, 1.52, 0.78] },
      { geometry: new THREE.DodecahedronGeometry(0.22, 0), position: [1.02, 1.5, 0.72] },
      { geometry: new THREE.DodecahedronGeometry(0.2, 0), position: [-0.45, 1.52, 0.96] },
      { geometry: new THREE.DodecahedronGeometry(0.21, 0), position: [0.48, 1.5, 0.92] },
    ])
  ),

  // Fuelle grande de cuero al lado izquierdo de la forja (Y = 0)
  bellowsFrameWood: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.18, 1.45, 0.18), position: [-0.65, 0.725, -0.55] },
      { geometry: new THREE.BoxGeometry(0.18, 1.45, 0.18), position: [-0.65, 0.725, 0.55] },
      { geometry: new THREE.BoxGeometry(0.18, 1.25, 0.18), position: [0.65, 0.625, -0.4] },
      { geometry: new THREE.BoxGeometry(0.18, 1.25, 0.18), position: [0.65, 0.625, 0.4] },
      { geometry: new THREE.BoxGeometry(1.65, 0.14, 1.28), position: [0, 1.18, 0] },
      // Pala inferior de madera del fuelle
      { geometry: new THREE.BoxGeometry(2.15, 0.12, 1.38), position: [0.08, 1.32, 0] },
      // Poste y palanca superior del fuelle
      { geometry: new THREE.BoxGeometry(0.16, 2.75, 0.16), position: [-0.72, 1.375, -0.62] },
      {
        geometry: new THREE.CylinderGeometry(0.055, 0.065, 2.3, 6),
        position: [-0.35, 2.48, -0.35],
        rotation: [0.22, 0.25, 1.22],
      },
    ])
  ),
  bellowsUpperWood: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(2.1, 0.12, 1.32), position: [0.06, 0, 0] },
      { geometry: new THREE.BoxGeometry(0.32, 0.18, 0.22), position: [-0.88, 0.12, 0] },
    ])
  ),
  bellowsLeather: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.56, 0.66, 0.78, 8), position: [-0.15, 0, 0], scale: [1.35, 1, 0.96] },
      { geometry: new THREE.CylinderGeometry(0.62, 0.56, 0.22, 8), position: [-0.15, -0.18, 0], scale: [1.38, 1, 1.0] },
      { geometry: new THREE.CylinderGeometry(0.62, 0.56, 0.22, 8), position: [-0.15, 0.14, 0], scale: [1.38, 1, 1.0] },
    ])
  ),
  bellowsNozzleIron: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.CylinderGeometry(0.14, 0.34, 1.25, 8),
        position: [1.45, 1.56, 0],
        rotation: [0, 0, -Math.PI / 2],
      },
      { geometry: new THREE.BoxGeometry(0.18, 0.62, 1.36), position: [-0.82, 1.62, 0] },
    ])
  ),

  // Herramientas apoyadas junto a la forja (pala, atizador, tenazas, mazo) — Y = 0
  leaningToolsIron: markGeometryAsShared(
    mergeStaticGeometries([
      // Pala de carbón
      {
        geometry: new THREE.CylinderGeometry(0.032, 0.032, 1.65, 6),
        position: [-0.36, 0.84, -0.06],
        rotation: [-0.18, 0, 0.05],
      },
      {
        geometry: new THREE.BoxGeometry(0.36, 0.44, 0.05),
        position: [-0.39, 0.24, 0.06],
        rotation: [-0.18, 0, 0.05],
      },
      // Atizador largo con gancho
      {
        geometry: new THREE.CylinderGeometry(0.026, 0.026, 1.82, 6),
        position: [0.02, 0.92, -0.08],
        rotation: [-0.16, 0, -0.04],
      },
      {
        geometry: new THREE.BoxGeometry(0.22, 0.06, 0.06),
        position: [0.1, 0.18, 0.05],
        rotation: [0, 0, 0.35],
      },
      // Tenazas grandes de herrero
      {
        geometry: new THREE.BoxGeometry(0.045, 1.28, 0.045),
        position: [0.34, 0.66, -0.02],
        rotation: [-0.2, 0, 0.08],
      },
      {
        geometry: new THREE.BoxGeometry(0.045, 1.28, 0.045),
        position: [0.42, 0.66, -0.02],
        rotation: [-0.2, 0, -0.08],
      },
    ])
  ),

  // Barril de agua para enfriar metal (Y = 0..1.18)
  quenchBarrelWood: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.64, 0.56, 1.18, 14), position: [0, 0.59, 0] },
    ])
  ),
  quenchBarrelHoops: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.TorusGeometry(0.62, 0.036, 6, 16),
        position: [0, 0.24, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        geometry: new THREE.TorusGeometry(0.66, 0.038, 6, 16),
        position: [0, 0.62, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        geometry: new THREE.TorusGeometry(0.65, 0.036, 6, 16),
        position: [0, 1.0, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
    ])
  ),
  quenchBarrelWater: markGeometryAsShared(new THREE.CircleGeometry(0.58, 16)),

  // Yunque pesado de primer plano (misma huella y ubicación exacta [-2.5, 0, 2.0])
  anvilBlockGeo: markGeometryAsShared(new THREE.CylinderGeometry(1.18, 1.42, 0.8, 12)),
  anvilBlockHoopGeo: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.TorusGeometry(1.26, 0.045, 6, 14),
        position: [0, 0.58, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      {
        geometry: new THREE.TorusGeometry(1.36, 0.045, 6, 14),
        position: [0, 0.22, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
    ])
  ),
  anvilBodyGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.56, 0.2, 0.96), position: [0, 0.88, 0] },
      { geometry: new THREE.BoxGeometry(1.16, 0.34, 0.66), position: [0, 1.06, 0] },
      { geometry: new THREE.BoxGeometry(1.58, 0.34, 0.88), position: [0, 1.32, 0] },
    ])
  ),
  anvilHornGeo: markGeometryAsShared(new THREE.ConeGeometry(0.38, 1.18, 10)),
  heavyHammerHeadGeo: markGeometryAsShared(new THREE.BoxGeometry(0.42, 0.26, 0.26)),
  heavyHammerHandleGeo: markGeometryAsShared(new THREE.CylinderGeometry(0.04, 0.045, 0.88, 8)),
  tongsGeo: markGeometryAsShared(new THREE.BoxGeometry(0.08, 0.78, 0.08)),

  // 3. Zona Izquierda (Brant): mesa de grabado con patas, estante, pergaminos, recipientes, cristal azul, cajas, lingotes
  detailedBenchWood: markGeometryAsShared(
    mergeStaticGeometries([
      // Tablero superior grueso
      { geometry: new THREE.BoxGeometry(4.0, 0.16, 1.55), position: [0, 1.02, 0] },
      // 4 patas macizas apoyadas en Y = 0
      { geometry: new THREE.BoxGeometry(0.2, 0.96, 0.2), position: [-1.78, 0.48, -0.6] },
      { geometry: new THREE.BoxGeometry(0.2, 0.96, 0.2), position: [1.78, 0.48, -0.6] },
      { geometry: new THREE.BoxGeometry(0.2, 0.96, 0.2), position: [-1.78, 0.48, 0.6] },
      { geometry: new THREE.BoxGeometry(0.2, 0.96, 0.2), position: [1.78, 0.48, 0.6] },
      // Estante inferior y travesaños
      { geometry: new THREE.BoxGeometry(3.55, 0.1, 1.25), position: [0, 0.28, 0] },
      { geometry: new THREE.BoxGeometry(3.7, 0.14, 0.12), position: [0, 0.88, 0.62] },
    ])
  ),
  brantScrollsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Pergamino abierto sobre la mesa
      { geometry: new THREE.BoxGeometry(0.95, 0.025, 0.62), position: [-0.35, 1.12, 0.12], rotation: [0, 0.14, 0] },
      // Bordes enrollados del pergamino abierto
      {
        geometry: new THREE.CylinderGeometry(0.045, 0.045, 0.64, 8),
        position: [-0.82, 1.14, 0.18],
        rotation: [Math.PI / 2, 0, 0.14],
      },
      {
        geometry: new THREE.CylinderGeometry(0.045, 0.045, 0.64, 8),
        position: [0.12, 1.14, 0.05],
        rotation: [Math.PI / 2, 0, 0.14],
      },
      // Dos pergaminos enrollados apilados a un costado
      {
        geometry: new THREE.CylinderGeometry(0.065, 0.065, 0.68, 8),
        position: [-1.32, 1.17, -0.25],
        rotation: [Math.PI / 2, 0, -0.28],
      },
      {
        geometry: new THREE.CylinderGeometry(0.06, 0.06, 0.64, 8),
        position: [-1.18, 1.17, -0.32],
        rotation: [Math.PI / 2, 0, -0.1],
      },
    ])
  ),
  brantEngravingToolsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Buriles, cinceles y compás de grabado sobre el banco
      { geometry: new THREE.CylinderGeometry(0.022, 0.014, 0.42, 6), position: [0.35, 1.12, 0.32], rotation: [0, 0.4, Math.PI / 2] },
      { geometry: new THREE.CylinderGeometry(0.02, 0.012, 0.38, 6), position: [0.42, 1.12, 0.44], rotation: [0, 0.22, Math.PI / 2] },
      { geometry: new THREE.CylinderGeometry(0.022, 0.014, 0.45, 6), position: [-0.95, 1.12, 0.38], rotation: [0, -0.5, Math.PI / 2] },
      // Martillo fino de cincelado
      { geometry: new THREE.BoxGeometry(0.22, 0.1, 0.1), position: [0.68, 1.15, -0.18], rotation: [0, 0.6, 0] },
      { geometry: new THREE.CylinderGeometry(0.024, 0.026, 0.46, 6), position: [0.56, 1.13, -0.02], rotation: [Math.PI / 2, 0, -0.6] },
    ])
  ),
  brantCrystalClusterGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.OctahedronGeometry(0.26, 0), position: [0, 0.34, 0], scale: [0.85, 1.55, 0.85] },
      { geometry: new THREE.OctahedronGeometry(0.16, 0), position: [-0.18, 0.22, 0.08], rotation: [0.2, 0.4, 0.35], scale: [0.8, 1.4, 0.8] },
      { geometry: new THREE.OctahedronGeometry(0.15, 0), position: [0.16, 0.2, -0.08], rotation: [-0.2, -0.3, -0.32], scale: [0.8, 1.35, 0.8] },
    ])
  ),
  brantCrystalPedestalGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.28, 0.34, 0.14, 8), position: [0, 0.07, 0] },
      { geometry: new THREE.TorusGeometry(0.24, 0.035, 6, 10), position: [0, 0.16, 0], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),
  brantVialsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.07, 0.09, 0.26, 8), position: [1.42, 1.23, -0.35] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8), position: [1.58, 1.21, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.08, 0.09, 0.28, 8), position: [1.28, 1.24, -0.46] },
    ])
  ),

  // Armero de pared izquierdo (soporte de madera + 3 espadas de acero + escudo heráldico)
  wallRackWoodGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(3.8, 0.24, 0.18), position: [0, 0.8, 0] },
      { geometry: new THREE.BoxGeometry(3.8, 0.24, 0.18), position: [0, -0.65, 0] },
      { geometry: new THREE.BoxGeometry(0.22, 2.0, 0.14), position: [-1.6, 0.08, -0.04] },
      { geometry: new THREE.BoxGeometry(0.22, 2.0, 0.14), position: [1.6, 0.08, -0.04] },
    ])
  ),
  wallRackSwordsSteelGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // 3 espadas medievales de acero templado colgadas en vertical
      { geometry: new THREE.BoxGeometry(0.11, 1.58, 0.035), position: [-1.1, 0.18, 0.14] },
      { geometry: new THREE.ConeGeometry(0.065, 0.22, 4), position: [-1.1, 1.06, 0.14], rotation: [0, Math.PI / 4, 0] },
      { geometry: new THREE.BoxGeometry(0.12, 1.72, 0.035), position: [-0.45, 0.24, 0.14] },
      { geometry: new THREE.ConeGeometry(0.07, 0.24, 4), position: [-0.45, 1.2, 0.14], rotation: [0, Math.PI / 4, 0] },
      { geometry: new THREE.BoxGeometry(0.11, 1.54, 0.035), position: [0.2, 0.16, 0.14] },
      { geometry: new THREE.ConeGeometry(0.065, 0.22, 4), position: [0.2, 1.02, 0.14], rotation: [0, Math.PI / 4, 0] },
    ])
  ),
  wallRackSwordsHiltGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.46, 0.07, 0.08), position: [-1.1, -0.58, 0.14] },
      { geometry: new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6), position: [-1.1, -0.78, 0.14] },
      { geometry: new THREE.BoxGeometry(0.5, 0.07, 0.08), position: [-0.45, -0.6, 0.14] },
      { geometry: new THREE.CylinderGeometry(0.035, 0.035, 0.36, 6), position: [-0.45, -0.82, 0.14] },
      { geometry: new THREE.BoxGeometry(0.46, 0.07, 0.08), position: [0.2, -0.58, 0.14] },
      { geometry: new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6), position: [0.2, -0.78, 0.14] },
    ])
  ),
  wallShieldGeo: markGeometryAsShared(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 16)),

  // Cajas de madera, barriles y pila de lingotes de hierro en el suelo (Y = 0)
  crateClusterWoodGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.15, 1.05, 1.15), position: [0, 0.525, 0] },
      { geometry: new THREE.BoxGeometry(0.95, 0.9, 0.95), position: [1.12, 0.45, 0.18], rotation: [0, 0.24, 0] },
      { geometry: new THREE.BoxGeometry(0.82, 0.78, 0.82), position: [0.22, 1.44, -0.05], rotation: [0, -0.18, 0] },
    ])
  ),
  ironIngotStackGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Fila inferior (3 lingotes)
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [-0.58, 0.18, 0] },
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [0, 0.18, 0.03] },
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [0.58, 0.18, -0.02] },
      // Segunda fila (2 lingotes)
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [-0.28, 0.35, 0.01], rotation: [0, 0.05, 0] },
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [0.3, 0.35, -0.01], rotation: [0, -0.06, 0] },
      // Lingote superior
      { geometry: new THREE.BoxGeometry(0.54, 0.16, 0.22), position: [0.02, 0.52, 0], rotation: [0, 0.08, 0] },
    ])
  ),
  ingotPalletWoodGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.88, 0.1, 0.82), position: [0, 0.05, 0] },
    ])
  ),

  // 4. Zona Derecha (Tarek): cuba de agua/aceite de piedra, horno/brasero pequeño, soporte armadura, herramientas pared
  stoneQuenchTroughGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Base y cuatro paredes de piedra tallada dejando hueco interior (Y = 0..0.92)
      { geometry: new THREE.BoxGeometry(2.15, 0.22, 1.25), position: [0, 0.11, 0] },
      { geometry: new THREE.BoxGeometry(2.15, 0.72, 0.22), position: [0, 0.56, -0.51] },
      { geometry: new THREE.BoxGeometry(2.15, 0.72, 0.22), position: [0, 0.56, 0.51] },
      { geometry: new THREE.BoxGeometry(0.24, 0.72, 0.84), position: [-0.95, 0.56, 0] },
      { geometry: new THREE.BoxGeometry(0.24, 0.72, 0.84), position: [0.95, 0.56, 0] },
    ])
  ),
  stoneQuenchOilPlaneGeo: markGeometryAsShared(new THREE.PlaneGeometry(1.68, 0.8)),

  smallBrazierBaseGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Horno/brasero de temple de piedra y ladrillo refractario (Y = 0..1.42)
      { geometry: new THREE.CylinderGeometry(0.88, 1.05, 0.32, 10), position: [0, 0.16, 0] },
      { geometry: new THREE.CylinderGeometry(0.76, 0.84, 0.94, 10), position: [0, 0.79, 0] },
      { geometry: new THREE.TorusGeometry(0.78, 0.11, 6, 12), position: [0, 1.28, 0], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),
  // Superficie radial de brasas del crisol (UV radial exacto para gradiente núcleo cálido -> borde rojizo oscuro)
  smallBrazierEmberDiscGeo: markGeometryAsShared(new THREE.CircleGeometry(0.66, 18)),
  smallBrazierRimCoalsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.DodecahedronGeometry(0.2, 0), position: [-0.46, 1.34, 0.24] },
      { geometry: new THREE.DodecahedronGeometry(0.18, 0), position: [0.44, 1.33, 0.26] },
      { geometry: new THREE.DodecahedronGeometry(0.21, 0), position: [0.05, 1.35, -0.48] },
      { geometry: new THREE.DodecahedronGeometry(0.17, 0), position: [-0.4, 1.32, -0.32] },
      { geometry: new THREE.DodecahedronGeometry(0.18, 0), position: [0.46, 1.33, -0.22] },
      { geometry: new THREE.DodecahedronGeometry(0.16, 0), position: [-0.04, 1.33, 0.5] },
    ])
  ),

  // Sacos de carbón de arpillera apoyados juntos en el suelo (Y = 0) + trozos sueltos de carbón
  coalSackClusterGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Saco principal erguido
      { geometry: new THREE.SphereGeometry(0.46, 10, 8), position: [0, 0.4, 0], scale: [1.05, 0.92, 0.96] },
      { geometry: new THREE.CylinderGeometry(0.2, 0.14, 0.18, 8), position: [0, 0.85, 0] },
      // Segundo saco ligeramente recostado al lado
      {
        geometry: new THREE.SphereGeometry(0.42, 10, 8),
        position: [0.64, 0.34, 0.18],
        rotation: [0.18, 0.3, -0.26],
        scale: [1.04, 0.86, 0.94],
      },
      {
        geometry: new THREE.CylinderGeometry(0.18, 0.13, 0.16, 8),
        position: [0.76, 0.72, 0.24],
        rotation: [0.18, 0.3, -0.26],
      },
      // Saco tumbado delante
      {
        geometry: new THREE.SphereGeometry(0.36, 9, 8),
        position: [0.22, 0.24, 0.58],
        rotation: [0.55, 0.5, 0.2],
        scale: [1.18, 0.72, 0.88],
      },
    ])
  ),
  coalSackSpillGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.DodecahedronGeometry(0.12, 0), position: [-0.42, 0.09, 0.42] },
      { geometry: new THREE.DodecahedronGeometry(0.1, 0), position: [-0.26, 0.07, 0.56] },
      { geometry: new THREE.DodecahedronGeometry(0.11, 0), position: [0.78, 0.08, 0.62] },
      { geometry: new THREE.DodecahedronGeometry(0.09, 0), position: [0.52, 0.07, 0.82] },
    ])
  ),
  temperingMiniAnvilGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.78, 0.16, 0.44), position: [0, 1.18, 0] },
      { geometry: new THREE.BoxGeometry(0.56, 0.22, 0.32), position: [0, 1.34, 0] },
      { geometry: new THREE.BoxGeometry(0.88, 0.18, 0.42), position: [0, 1.5, 0] },
      { geometry: new THREE.ConeGeometry(0.18, 0.52, 8), position: [0.64, 1.5, 0], rotation: [0, 0, -Math.PI / 2] },
    ])
  ),

  // Soporte con piezas de armadura a medio forjar (Y = 0..2.15)
  armorStandWoodGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.95, 0.14, 0.95), position: [0, 0.07, 0] },
      { geometry: new THREE.CylinderGeometry(0.08, 0.1, 1.98, 8), position: [0, 1.06, 0] },
      { geometry: new THREE.BoxGeometry(1.18, 0.12, 0.12), position: [0, 1.68, 0] },
    ])
  ),
  armorStandPiecesIronGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Peto a medio forjar
      { geometry: new THREE.CylinderGeometry(0.38, 0.3, 0.78, 10), position: [0, 1.38, 0], scale: [1.12, 1, 0.72] },
      // Hombrera izquierda y derecha
      { geometry: new THREE.SphereGeometry(0.24, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), position: [-0.52, 1.66, 0], rotation: [0, 0, 0.42] },
      { geometry: new THREE.SphereGeometry(0.24, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), position: [0.52, 1.66, 0], rotation: [0, 0, -0.42] },
      // Yelmo inacabado en la parte superior del soporte
      { geometry: new THREE.CylinderGeometry(0.22, 0.24, 0.34, 10), position: [0, 2.02, 0] },
      { geometry: new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), position: [0, 2.18, 0] },
    ])
  ),

  // Martillos y pinzas colgados en la pared de piedra derecha
  wallToolsIronGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // 3 cabezas de martillo de distintos tamaños
      { geometry: new THREE.BoxGeometry(0.38, 0.2, 0.18), position: [-1.15, 0.78, 0.14] },
      { geometry: new THREE.BoxGeometry(0.32, 0.17, 0.16), position: [-0.45, 0.78, 0.14] },
      { geometry: new THREE.BoxGeometry(0.44, 0.22, 0.2), position: [0.25, 0.78, 0.14] },
      // 2 pares de pinzas/tenazas largas colgadas
      { geometry: new THREE.BoxGeometry(0.05, 1.15, 0.05), position: [0.92, 0.22, 0.14], rotation: [0, 0, 0.07] },
      { geometry: new THREE.BoxGeometry(0.05, 1.15, 0.05), position: [1.0, 0.22, 0.14], rotation: [0, 0, -0.07] },
      { geometry: new THREE.BoxGeometry(0.05, 1.05, 0.05), position: [1.42, 0.28, 0.14], rotation: [0, 0, 0.08] },
      { geometry: new THREE.BoxGeometry(0.05, 1.05, 0.05), position: [1.5, 0.28, 0.14], rotation: [0, 0, -0.08] },
    ])
  ),
  wallToolsHandlesGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.036, 0.042, 0.96, 6), position: [-1.15, 0.26, 0.14] },
      { geometry: new THREE.CylinderGeometry(0.034, 0.04, 0.88, 6), position: [-0.45, 0.3, 0.14] },
      { geometry: new THREE.CylinderGeometry(0.04, 0.046, 1.04, 6), position: [0.25, 0.22, 0.14] },
    ])
  ),

  // Antorchas / linternas de hierro forjado para columnas del fondo y muros
  wallTorchSconceGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.22, 0.52, 0.1), position: [0, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.055, 0.045, 0.68, 6), position: [0, 0.22, 0.24], rotation: [0.44, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.17, 0.1, 0.24, 8), position: [0, 0.48, 0.38] },
      { geometry: new THREE.TorusGeometry(0.17, 0.025, 5, 10), position: [0, 0.6, 0.38], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),

  // Planos ligeros para partículas, sombras de contacto y parches de hollín
  particleQuad: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
  shadowQuad: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
};

interface WorkshopSparkSpec {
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

interface WorkshopSmokeSpec {
  originX: number;
  originY: number;
  originZ: number;
  riseHeight: number;
  speed: number;
  phase: number;
  driftX: number;
  driftZ: number;
  size: number;
  spinSpeed: number;
}

const LATERAL_COLUMNS: Array<{ pos: [number, number, number]; braceDir: number }> = [
  { pos: [-13.35, 0, -9.5], braceDir: 1 },
  { pos: [-13.35, 0, -2.8], braceDir: 1 },
  { pos: [-13.35, 0, 3.8], braceDir: 1 },
  { pos: [-13.35, 0, 9.8], braceDir: 1 },
  { pos: [13.35, 0, -9.5], braceDir: -1 },
  { pos: [13.35, 0, -2.8], braceDir: -1 },
  { pos: [13.35, 0, 3.8], braceDir: -1 },
  { pos: [13.35, 0, 9.8], braceDir: -1 },
];

const WALL_TORCH_SPECS: Array<{ pos: [number, number, number]; rotY: number; isBackColumn?: boolean }> = [
  // Dos antorchas principales montadas sobre la cara frontal de las columnas del fondo
  { pos: [-6.8, 4.35, -10.22], rotY: 0, isBackColumn: true },
  { pos: [6.8, 4.35, -10.22], rotY: 0, isBackColumn: true },
  // Antorchas laterales en los muros del taller
  { pos: [-13.55, 4.1, 3.8], rotY: Math.PI / 2 },
  { pos: [13.55, 4.1, 3.8], rotY: -Math.PI / 2 },
];

const PROP_CONTACT_SHADOWS: Array<{
  pos: [number, number, number];
  scale: [number, number, number];
  isStrong?: boolean;
}> = [
  // Sombra de contacto elíptica doble bajo el yunque central del primer plano (anclado a las losas)
  { pos: [-2.5, 0.018, 2.0], scale: [4.45, 3.35, 1], isStrong: true },
  { pos: [-2.5, 0.019, 2.0], scale: [3.1, 2.45, 1], isStrong: true },
  // Barril de agua de Vulkan y fuelle
  { pos: [4.55, 0.016, -7.45], scale: [1.95, 1.95, 1] },
  { pos: [-4.45, 0.016, -8.5], scale: [2.85, 2.25, 1] },
  // Cajas/barriles/lingotes zona Brant
  { pos: [-11.9, 0.016, 3.9], scale: [3.4, 2.6, 1] },
  { pos: [-10.5, 0.016, -4.8], scale: [2.5, 1.7, 1] },
  // Cuba de piedra, crisol y soporte de armadura zona Tarek
  { pos: [10.85, 0.016, -4.35], scale: [2.8, 2.1, 1] },
  { pos: [11.2, 0.016, 0.45], scale: [2.55, 2.55, 1] },
  { pos: [11.8, 0.016, 3.7], scale: [2.05, 2.05, 1] },
  // Props de relleno en paredes/esquinas del fondo y zona de Tarek
  { pos: [-8.75, 0.016, -9.85], scale: [2.1, 2.0, 1] },
  { pos: [-11.7, 0.016, -9.45], scale: [2.4, 2.1, 1] },
  { pos: [6.0, 0.016, -9.55], scale: [2.3, 2.0, 1] },
  { pos: [8.45, 0.016, -9.7], scale: [2.5, 1.75, 1] },
  { pos: [11.85, 0.016, -9.35], scale: [2.7, 2.3, 1] },
  { pos: [12.1, 0.016, 5.45], scale: [2.45, 1.85, 1] },
];

export function WorkshopInterior({
  playerName,
  isForgeUnlocked = false,
  onExitWorkshop,
  onOpenWorkshopCatalog,
  onOpenForgeCatalog,
  isModalActive = false,
  activeDialogue,
  setActiveDialogue,
}: WorkshopInteriorProps) {
  const isInputBlocked = Boolean(isModalActive || activeDialogue);

  const forgeFireLightRef = useRef<THREE.PointLight>(null);
  const backLeftTorchLightRef = useRef<THREE.PointLight>(null);
  const backRightTorchLightRef = useRef<THREE.PointLight>(null);
  const tarekBrazierLightRef = useRef<THREE.PointLight>(null);
  const brantCrystalLightRef = useRef<THREE.PointLight>(null);
  const bellowsUpperRef = useRef<THREE.Group>(null);
  const bellowsLeatherRef = useRef<THREE.Mesh>(null);
  const brantCrystalRef = useRef<THREE.Mesh>(null);
  const forgeFlameOuterRef = useRef<THREE.Sprite>(null);
  const forgeFlameMidRef = useRef<THREE.Sprite>(null);
  const forgeFlameCoreRef = useRef<THREE.Sprite>(null);
  const forgeHaloRef = useRef<THREE.Sprite>(null);
  const tarekFlameRef = useRef<THREE.Sprite>(null);
  const tarekFlameCoreRef = useRef<THREE.Sprite>(null);
  const tarekHaloRef = useRef<THREE.Sprite>(null);
  const torchFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const torchHaloRefs = useRef<Array<THREE.Sprite | null>>([]);
  const sparksMeshRef = useRef<THREE.InstancedMesh>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);
  const particleAccumRef = useRef(0);
  const timerRef = useSceneTimer();
  const isMobile = isMobileOptimizationTarget();

  // Texturas procedurales cacheadas (re-enlazadas limpiamente en cada montaje)
  const textures = useMemo(() => {
    return {
      floor: getWorkshopFlagstoneFloorTexture(),
      wall: getWorkshopStoneWallTexture(),
      firebrick: getWorkshopFirebrickTexture(),
      wood: getWorkshopWoodPlankTexture(),
      bark: getOakBarkTexture(),
      shield: getArenaShieldTexture(),
      crucibleEmbers: getCrucibleEmberBedTexture(),
      stoneBump: getStoneGrainBumpMap(),
      metalRough: getBrushedMetalRoughnessMap(),
      contactShadow: getContactShadowTexture(),
      flameOuter: getOrganicFlameTexture('outer'),
      flameMid: getOrganicFlameTexture('mid'),
      flameCore: getOrganicFlameTexture('core'),
      flameLantern: getOrganicFlameTexture('lantern'),
      amberHalo: getSoftRadialHaloTexture('#ff8b2c'),
      blueHalo: getSoftRadialHaloTexture('#38bdf8'),
      warmSpill: getWarmLightGlowTexture('#ff8828'),
      sparkGlow: getSoftRadialHaloTexture('#ffb84d'),
      smokeWisp: getSoftSmokeWispTexture(),
    };
  }, []);

  // Materiales locales del taller (se liberan al salir del taller sin afectar texturas compartidas)
  const mats = useMemo(() => {
    return {
      floor: new THREE.MeshStandardMaterial({
        map: textures.floor,
        bumpMap: textures.stoneBump,
        bumpScale: 0.08,
        color: '#c4b6a8',
        roughness: 0.88,
        metalness: 0.06,
      }),
      wall: new THREE.MeshStandardMaterial({
        map: textures.wall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.1,
        color: '#c2b2a4',
        roughness: 0.9,
        metalness: 0.04,
      }),
      stoneArch: new THREE.MeshStandardMaterial({
        map: textures.wall,
        color: '#ad9f94',
        roughness: 0.88,
        metalness: 0.05,
      }),
      firebrick: new THREE.MeshStandardMaterial({
        map: textures.firebrick,
        bumpMap: textures.stoneBump,
        bumpScale: 0.09,
        color: '#c4a08c',
        roughness: 0.88,
        metalness: 0.05,
      }),
      woodDark: new THREE.MeshStandardMaterial({
        map: textures.wood,
        color: '#a88164',
        roughness: 0.85,
        metalness: 0.05,
      }),
      woodBeam: new THREE.MeshStandardMaterial({
        map: textures.wood,
        color: '#8c664a',
        roughness: 0.88,
        metalness: 0.04,
      }),
      barkStump: new THREE.MeshStandardMaterial({
        map: textures.bark,
        color: '#8a644a',
        roughness: 0.92,
      }),
      coalSackBurlap: new THREE.MeshStandardMaterial({
        map: textures.wood,
        color: '#4a3d35',
        roughness: 0.95,
        metalness: 0.02,
      }),
      leather: new THREE.MeshStandardMaterial({
        color: '#6b3d25',
        roughness: 0.82,
        metalness: 0.08,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#454b56',
        roughnessMap: textures.metalRough,
        roughness: 0.54,
        metalness: 0.48,
      }),
      steelBlade: new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughnessMap: textures.metalRough,
        roughness: 0.34,
        metalness: 0.85,
      }),
      bronzeTrim: new THREE.MeshStandardMaterial({
        color: '#c48b35',
        roughness: 0.36,
        metalness: 0.78,
      }),
      parchment: new THREE.MeshStandardMaterial({
        color: '#e7d7b5',
        roughness: 0.88,
        metalness: 0.0,
      }),
      shieldFace: new THREE.MeshStandardMaterial({
        map: textures.shield,
        color: '#d8dee8',
        roughness: 0.65,
        metalness: 0.25,
      }),
      coalsEmissive: new THREE.MeshStandardMaterial({
        map: textures.crucibleEmbers,
        emissiveMap: textures.crucibleEmbers,
        color: '#e07a3b',
        emissive: '#e85216',
        emissiveIntensity: 1.75,
        roughness: 0.62,
      }),
      tarekCrucibleEmbers: new THREE.MeshStandardMaterial({
        map: textures.crucibleEmbers,
        emissiveMap: textures.crucibleEmbers,
        color: '#c9622e',
        emissive: '#d94514',
        emissiveIntensity: 1.32,
        roughness: 0.68,
      }),
      hotIronBar: new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 1.85,
        roughness: 0.38,
        metalness: 0.55,
      }),
      charredCoal: new THREE.MeshStandardMaterial({
        color: '#1b1615',
        roughness: 0.95,
      }),
      quenchWater: new THREE.MeshStandardMaterial({
        color: '#16354d',
        emissive: '#0c273b',
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.35,
      }),
      quenchOil: new THREE.MeshStandardMaterial({
        color: '#122230',
        emissive: '#1e1b18',
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.5,
      }),
      blueCrystal: new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#0ea5e9',
        emissiveIntensity: 2.1,
        roughness: 0.18,
        metalness: 0.25,
        toneMapped: false,
      }),
      blueVial: new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.15,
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
      anvilContactShadow: new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      sootPatch: new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        color: '#120d0b',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      forgeFloorWarmSpill: new THREE.MeshBasicMaterial({
        map: textures.warmSpill,
        color: '#ff9033',
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      tarekFloorWarmSpill: new THREE.MeshBasicMaterial({
        map: textures.warmSpill,
        color: '#ff6e26',
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      brantFloorBlueSpill: new THREE.MeshBasicMaterial({
        map: textures.blueHalo,
        color: '#38bdf8',
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      forgeFlameOuter: new THREE.SpriteMaterial({
        map: textures.flameOuter,
        color: '#ff9e44',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      forgeFlameMid: new THREE.SpriteMaterial({
        map: textures.flameMid,
        color: '#ffd670',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      forgeFlameCore: new THREE.SpriteMaterial({
        map: textures.flameCore,
        color: '#fff6d6',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      forgeHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff9638',
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      tarekFlame: new THREE.SpriteMaterial({
        map: textures.flameOuter,
        color: '#ff7024',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      tarekFlameCore: new THREE.SpriteMaterial({
        map: textures.flameMid,
        color: '#ffbb5c',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      tarekHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff6620',
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      torchFlame: new THREE.SpriteMaterial({
        map: textures.flameLantern,
        color: '#ffb454',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      torchHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff8c30',
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      brantCrystalHalo: new THREE.SpriteMaterial({
        map: textures.blueHalo,
        color: '#60c5ff',
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      sparkMat: new THREE.MeshBasicMaterial({
        map: textures.sparkGlow,
        color: '#ffc66d',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      smokeMat: new THREE.MeshBasicMaterial({
        map: textures.smokeWisp,
        color: '#b8c4d4',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => {
        try {
          m.dispose();
        } catch (_) {}
      });
    };
  }, [mats]);

  // Bajo conteo de chispas (forja central subiendo a la chimenea + brasero de Tarek + mínimas en el aire)
  const sparkSpecs = useMemo<WorkshopSparkSpec[]>(() => {
    const forgeCount = isMobile ? 9 : 14;
    const tarekCount = isMobile ? 3 : 5;
    const airCount = isMobile ? 4 : 6;
    const list: WorkshopSparkSpec[] = [];

    for (let i = 0; i < forgeCount; i++) {
      const h1 = ((Math.sin(i * 41.7 + 2.3) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 83.1 + 7.9) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 19.3 + 5.1) * 19531.1173) % 1 + 1) % 1;
      list.push({
        originX: (h1 - 0.5) * 2.1,
        originY: 1.75 + h2 * 0.4,
        originZ: -8.95 + (h3 - 0.5) * 1.1,
        riseHeight: 3.1 + h2 * 1.3,
        speed: 0.24 + h1 * 0.16,
        phase: i / forgeCount + h3 * 0.2,
        driftX: (h2 - 0.5) * 0.85,
        driftZ: (h3 - 0.65) * 0.65,
        swayAmp: 0.18 + h1 * 0.16,
        swayFreq: 2.2 + h3 * 1.5,
        size: 0.14 + h2 * 0.11,
      });
    }

    for (let i = 0; i < tarekCount; i++) {
      const h1 = ((Math.sin(i * 59.3 + 11.1) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 97.7 + 4.4) * 29713.1729) % 1 + 1) % 1;
      list.push({
        originX: 11.2 + (h1 - 0.5) * 0.85,
        originY: 1.55,
        originZ: 0.45 + (h2 - 0.5) * 0.85,
        riseHeight: 2.4 + h1 * 1.1,
        speed: 0.22 + h2 * 0.14,
        phase: i / tarekCount + h1 * 0.3,
        driftX: (h2 - 0.5) * 0.5,
        driftZ: (h1 - 0.5) * 0.5,
        swayAmp: 0.14 + h2 * 0.12,
        swayFreq: 2.0 + h1 * 1.3,
        size: 0.12 + h1 * 0.09,
      });
    }

    for (let i = 0; i < airCount; i++) {
      const h1 = ((Math.sin(i * 127.1 + 3.1) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 211.7 + 8.7) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 73.9 + 14.3) * 19531.1173) % 1 + 1) % 1;
      list.push({
        originX: (h1 - 0.5) * 18,
        originY: 0.8 + h3 * 2.2,
        originZ: -6.0 + h2 * 12.0,
        riseHeight: 3.4 + h3 * 2.0,
        speed: 0.09 + h1 * 0.06,
        phase: i / airCount + h2 * 0.4,
        driftX: (h3 - 0.5) * 1.2,
        driftZ: (h1 - 0.5) * 1.0,
        swayAmp: 0.35 + h2 * 0.25,
        swayFreq: 0.9 + h3 * 0.6,
        size: 0.11 + h1 * 0.08,
      });
    }

    return list;
  }, [isMobile]);

  // Mínimas volutas de humo y vapor (forja central + barril de agua + cuba de temple de Tarek)
  const smokeSpecs = useMemo<WorkshopSmokeSpec[]>(() => {
    const list: WorkshopSmokeSpec[] = [
      // Humo tenue subiendo hacia la campana de la forja
      { originX: -0.45, originY: 2.35, originZ: -9.1, riseHeight: 2.1, speed: 0.16, phase: 0.0, driftX: 0.2, driftZ: -0.2, size: 1.55, spinSpeed: 0.2 },
      { originX: 0.45, originY: 2.35, originZ: -9.05, riseHeight: 2.2, speed: 0.15, phase: 0.5, driftX: -0.18, driftZ: -0.2, size: 1.65, spinSpeed: -0.18 },
      // Vapor sutil sobre la cuba de agua/aceite de Tarek
      { originX: 10.85, originY: 0.95, originZ: -4.35, riseHeight: 2.1, speed: 0.14, phase: 0.15, driftX: -0.18, driftZ: 0.15, size: 1.35, spinSpeed: 0.16 },
      { originX: 10.95, originY: 0.98, originZ: -4.25, riseHeight: 2.0, speed: 0.13, phase: 0.65, driftX: 0.12, driftZ: -0.14, size: 1.25, spinSpeed: -0.14 },
      // Vapor sutil sobre el barril de agua de Vulkan
      { originX: 4.55, originY: 1.15, originZ: -7.45, riseHeight: 1.7, speed: 0.15, phase: 0.35, driftX: -0.12, driftZ: 0.14, size: 1.05, spinSpeed: 0.15 },
    ];
    if (!isMobile) {
      list.push(
        { originX: 0.0, originY: 2.5, originZ: -9.0, riseHeight: 2.3, speed: 0.17, phase: 0.28, driftX: 0.1, driftZ: -0.25, size: 1.45, spinSpeed: 0.15 },
        { originX: 11.2, originY: 1.95, originZ: 0.45, riseHeight: 2.2, speed: 0.16, phase: 0.72, driftX: -0.15, driftZ: -0.1, size: 1.15, spinSpeed: -0.2 }
      );
    }
    return list;
  }, [isMobile]);

  const sparkArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [workshopGeos.particleQuad, mats.sparkMat, sparkSpecs.length],
    [mats.sparkMat, sparkSpecs.length]
  );
  const smokeArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [workshopGeos.particleQuad, mats.smokeMat, smokeSpecs.length],
    [mats.smokeMat, smokeSpecs.length]
  );

  // NPCs exactamente con sus mismos IDs, nombres, roles, posiciones y diálogos
  const workshopNpcs = [
    {
      id: 'blacksmith_vulkan',
      name: 'Maestro Vulkan',
      title: isForgeUnlocked ? 'Herrero de Dados Ancestrales' : 'Maestro del Taller de Dados',
      role: 'BLACKSMITH' as const,
      pos: [0, 0, -5.8] as [number, number, number],
      color: '#f97316',
      dialogue: isForgeUnlocked
        ? '¡Siente el calor de las brasas, ' +
          playerName +
          '! En este hogar fundimos el acero de batalla y engarzamos orbes elementales en tus dados. ¿Examinamos la mesa de engarce o buscas fundir dados en la Fragua de Meteorito?'
        : '¡Bienvenido al Taller de Dados, ' +
          playerName +
          '! Aquí puedes organizar tu mazo de 24 dados, fusionar dados duplicados y engarzar orbes elementales para potenciar tus invocaciones. ¿Abrimos la mesa del taller?',
      hasWorkshopAction: true,
      hasForgeAction: isForgeUnlocked,
      portraits: getInteriorNpcPortraitUrls({
        id: 'blacksmith_vulkan',
        name: 'Maestro Vulkan',
        extraTokens: ['vulkan', 'forjador', 'maestro_vulkan', 'herrero_vulkan'],
      }),
    },
    {
      id: 'runesmith_brant',
      name: 'Brant el Grabador',
      title: 'Artesano de Ranuras Arcanas',
      role: 'CITIZEN' as const,
      pos: [-9.0, 0, 1.0] as [number, number, number],
      color: '#38bdf8',
      dialogue:
        'Cada dado alberga orbes según su rareza: los normales no tienen ranuras, los raros tienen 1, los épicos 2 y los legendarios hasta 3. No mezcles elementos incompatibles sin consultar el grimorio.',
      portraits: getInteriorNpcPortraitUrls({
        id: 'runesmith_brant',
        name: 'Brant el Grabador',
        extraTokens: ['brant', 'brant_grabador', 'brant_el_grabador', 'grabador_brant'],
      }),
    },
    {
      id: 'smelter_tarek',
      name: isForgeUnlocked ? 'Tarek el Fundidor' : 'Tarek el Maestro de Temple',
      title: isForgeUnlocked ? 'Custodio del Horno de Lava' : 'Experto en Fusión de Dados',
      role: 'CITIZEN' as const,
      pos: [9.0, 0, 1.0] as [number, number, number],
      color: '#ef4444',
      dialogue: isForgeUnlocked
        ? 'El mineral de meteorito arde a más de dos mil grados en el crisol. Solo con ese metal templado podemos moldear los dados de rango Titán en la Fragua de Meteorito.'
        : 'Si acumulas dados repetidos en tu reserva, combínalos en la Fusión de Dados del taller: así elevarás su rareza y abrirás más ranuras para engarzar orbes elementales.',
      portraits: getInteriorNpcPortraitUrls({
        id: 'smelter_tarek',
        name: 'Tarek el Fundidor',
        extraTokens: ['tarek', 'tarek_fundidor', 'tarek_el_fundidor', 'fundidor_tarek'],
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
    initialPosition: [0, 0, 7.0],
    speed: 9.2,
    bounds: { minX: -12.6, maxX: 12.6, minZ: -9.0, maxZ: 12.5 },
    footstepSound: 'stone',
    isInputBlocked,
    cameraConfig: {
      xFactor: 0.45,
      y: 9.5,
      zOffset: 10.5,
      lookAtXFactor: 0.35,
      lookAtY: 1.3,
      lookAtZOffset: -3.5,
    },
    exitZone: { minZ: 11.8, maxAbsX: 3.5, onExit: onExitWorkshop },
    interactables: workshopNpcs.map((npc) => ({
      id: npc.id,
      x: npc.pos[0],
      z: npc.pos[2],
      radius: 3.5,
    })),
    obstacles: [
      // Forja central, fuelle y barril de agua (detrás del Maestro Vulkan)
      { type: 'aabb', minX: -5.7, maxX: 5.5, minZ: -11.5, maxZ: -6.9 },
      // Yunque pesado de hierro en primer plano ([-2.5, 0, 2.0])
      { type: 'circle', x: -2.5, z: 2.0, radius: 1.85 },
      // Mesa de grabado de Brant ([-11.3, 0, -1.6]) y cajas/barriles laterales
      { type: 'aabb', minX: -13.2, maxX: -10.1, minZ: -5.4, maxZ: 0.5 },
      { type: 'aabb', minX: -13.3, maxX: -10.3, minZ: 2.6, maxZ: 5.0 },
      // Zona de Tarek: mesa de templado, cuba de piedra, brasero y soporte de armadura
      { type: 'aabb', minX: 9.9, maxX: 13.2, minZ: -5.4, maxZ: 1.35 },
      { type: 'circle', x: 11.8, z: 3.7, radius: 1.25 },
    ],
  });

  useFrame((state, delta) => {
    if (isInputBlocked) return;
    const clampedDelta = Math.min(delta, 0.05);
    const t = timerRef.current?.update(clampedDelta) ?? 0;

    // 1. Parpadeo cálido y orgánico de las luces del hogar central y brasero de Tarek
    const fWave1 = Math.sin(t * 5.8);
    const fWave2 = Math.cos(t * 10.7);
    const fWave3 = Math.sin(t * 16.3);
    const forgeFlicker = 1 + fWave1 * 0.075 + fWave2 * 0.045 + fWave3 * 0.02;

    if (forgeFireLightRef.current) {
      forgeFireLightRef.current.intensity = 68 * forgeFlicker;
    }
    if (backLeftTorchLightRef.current) {
      const blFlicker = 1 + Math.sin(t * 6.2 + 0.9) * 0.065 + Math.cos(t * 10.4) * 0.03;
      backLeftTorchLightRef.current.intensity = 34 * blFlicker;
    }
    if (backRightTorchLightRef.current) {
      const brFlicker = 1 + Math.sin(t * 6.6 + 2.7) * 0.065 + Math.cos(t * 9.8) * 0.03;
      backRightTorchLightRef.current.intensity = 34 * brFlicker;
    }
    const tWave1 = Math.sin(t * 6.1 + 1.8);
    const tWave2 = Math.cos(t * 10.9 + 0.4);
    const tWave3 = Math.sin(t * 15.2 + 2.3);
    const tarekFlicker = 1 + tWave1 * 0.085 + tWave2 * 0.045 + tWave3 * 0.025;
    if (tarekBrazierLightRef.current) {
      tarekBrazierLightRef.current.intensity = 26 * tarekFlicker;
    }
    mats.tarekCrucibleEmbers.emissiveIntensity = 1.28 * (0.92 + tarekFlicker * 0.08);
    if (brantCrystalLightRef.current) {
      brantCrystalLightRef.current.intensity = 16 + Math.sin(t * 2.1) * 2.2;
    }

    // 2. Respiración sutil del fuelle de cuero y pulso del cristal arcano de Brant
    const pump = 0.5 + 0.5 * Math.sin(t * 1.15);
    if (bellowsUpperRef.current) {
      bellowsUpperRef.current.position.y = 1.98 + pump * 0.18;
      bellowsUpperRef.current.rotation.z = -0.06 - pump * 0.08;
    }
    if (bellowsLeatherRef.current) {
      bellowsLeatherRef.current.scale.set(1, 0.88 + pump * 0.24, 1);
      bellowsLeatherRef.current.position.y = 1.66 + pump * 0.08;
    }
    if (brantCrystalRef.current) {
      brantCrystalRef.current.rotation.y = t * 0.45;
      brantCrystalRef.current.position.y = 0.04 * Math.sin(t * 2.2);
    }

    // 3. Llamas orgánicas multicapa en la forja central, brasero de Tarek y antorchas
    if (forgeFlameOuterRef.current) {
      forgeFlameOuterRef.current.scale.set(
        2.55 * (1 - (forgeFlicker - 1) * 0.35),
        2.25 * forgeFlicker,
        1
      );
      mats.forgeFlameOuter.rotation = fWave1 * 0.065;
    }
    if (forgeFlameMidRef.current) {
      forgeFlameMidRef.current.scale.set(
        1.88 * (1 + fWave2 * 0.04),
        1.78 * (0.98 + forgeFlicker * 0.06),
        1
      );
      mats.forgeFlameMid.rotation = -fWave2 * 0.06;
    }
    if (forgeFlameCoreRef.current) {
      forgeFlameCoreRef.current.scale.set(1.22, 1.16 * (0.95 + fWave3 * 0.07), 1);
    }
    if (forgeHaloRef.current) {
      const hs = 5.4 * (0.95 + forgeFlicker * 0.06);
      forgeHaloRef.current.scale.set(hs, hs * 0.88, 1);
      mats.forgeHalo.opacity = 0.62 * (0.92 + fWave1 * 0.08);
    }
    if (tarekFlameRef.current && tarekHaloRef.current) {
      tarekFlameRef.current.scale.set(
        1.05 * (1 - (tarekFlicker - 1) * 0.32),
        1.22 * tarekFlicker,
        1
      );
      mats.tarekFlame.rotation = tWave1 * 0.075;
      mats.tarekFlame.opacity = 0.74 * (0.9 + tWave2 * 0.1);
      if (tarekFlameCoreRef.current) {
        tarekFlameCoreRef.current.scale.set(
          0.66 * (1 + tWave2 * 0.05),
          0.8 * (0.96 + tarekFlicker * 0.05),
          1
        );
        mats.tarekFlameCore.rotation = -tWave2 * 0.055;
        mats.tarekFlameCore.opacity = 0.68 * (0.9 + tWave1 * 0.1);
      }
      const haloScale = 3.15 * (0.94 + tarekFlicker * 0.07);
      tarekHaloRef.current.scale.set(haloScale, haloScale, 1);
      mats.tarekHalo.opacity = 0.34 * (0.9 + tWave1 * 0.1);
    }
    for (let i = 0; i < WALL_TORCH_SPECS.length; i++) {
      const sp = torchFlameRefs.current[i];
      const halo = torchHaloRefs.current[i];
      const tf = 1 + Math.sin(t * 7.2 + i * 1.9) * 0.08 + Math.cos(t * 11.3 + i) * 0.03;
      const isBack = Boolean(WALL_TORCH_SPECS[i].isBackColumn);
      if (sp) {
        const baseW = isBack ? 0.68 : 0.56;
        const baseH = isBack ? 0.9 : 0.74;
        sp.scale.set(baseW, baseH * tf, 1);
      }
      if (halo) {
        const baseHalo = isBack ? 3.2 : 2.25;
        halo.scale.set(baseHalo * (0.95 + tf * 0.05), baseHalo * (0.95 + tf * 0.05), 1);
      }
    }

    // 4. Partículas suaves de chispas hacia la chimenea y vapor/humo tenue (throttled en móvil)
    if (isMobile) {
      particleAccumRef.current += clampedDelta;
      if (particleAccumRef.current < 1 / 24) return;
      particleAccumRef.current = 0;
    }

    const camQuat = state.camera.quaternion;

    const sparksMesh = sparksMeshRef.current;
    if (sparksMesh) {
      for (let i = 0; i < sparkSpecs.length; i++) {
        const sp = sparkSpecs[i];
        const p = (t * sp.speed + sp.phase) % 1;
        const sway = Math.sin(t * sp.swayFreq + i * 1.7) * sp.swayAmp * (0.3 + p * 0.7);
        const env = Math.pow(Math.sin(p * Math.PI), 0.7);
        const twinkle = 0.78 + 0.22 * Math.sin(t * 8.2 + i * 2.9);
        const s = sp.size * env * twinkle;

        tempWorkshopDummy.position.set(
          sp.originX + sp.driftX * p + sway,
          sp.originY + sp.riseHeight * p,
          sp.originZ + sp.driftZ * p
        );
        tempWorkshopDummy.quaternion.copy(camQuat);
        tempWorkshopDummy.scale.set(s, s * 1.25, 1);
        tempWorkshopDummy.updateMatrix();
        sparksMesh.setMatrixAt(i, tempWorkshopDummy.matrix);
      }
      sparksMesh.instanceMatrix.needsUpdate = true;
    }

    const smokeMesh = smokeMeshRef.current;
    if (smokeMesh) {
      for (let i = 0; i < smokeSpecs.length; i++) {
        const sm = smokeSpecs[i];
        const p = (t * sm.speed + sm.phase) % 1;
        const env = Math.sin(p * Math.PI);
        const s = sm.size * (0.55 + p * 0.85) * env;
        tempWorkshopSpinQuat.setFromAxisAngle(tempWorkshopZAxis, t * sm.spinSpeed + i);
        tempWorkshopFinalQuat.copy(camQuat).multiply(tempWorkshopSpinQuat);
        tempWorkshopDummy.position.set(
          sm.originX + sm.driftX * p + Math.sin(t * 0.8 + i) * 0.18 * p,
          sm.originY + sm.riseHeight * p,
          sm.originZ + sm.driftZ * p
        );
        tempWorkshopDummy.quaternion.copy(tempWorkshopFinalQuat);
        tempWorkshopDummy.scale.set(s, s, 1);
        tempWorkshopDummy.updateMatrix();
        smokeMesh.setMatrixAt(i, tempWorkshopDummy.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const shellNpcs: InteriorNpcItem[] = workshopNpcs.map((npc) => ({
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
      if (npc.hasWorkshopAction) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '⚙️ Abrir Taller de Dados',
          secondaryActionText:
            npc.hasForgeAction && isForgeUnlocked ? '🔥 Fragua de Meteorito' : undefined,
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            onOpenWorkshopCatalog();
          },
          secondaryAction:
            npc.hasForgeAction && isForgeUnlocked
              ? () => {
                  setActiveDialogue(null);
                  onOpenForgeCatalog();
                }
              : undefined,
        });
      } else if (npc.id === 'smelter_tarek') {
        if (isForgeUnlocked) {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: '🔥 Abrir Fragua de Meteorito',
            avatarImgUrl: npc.portraits?.[0],
            candidateAvatarUrls: npc.portraits,
            action: () => {
              setActiveDialogue(null);
              onOpenForgeCatalog();
            },
          });
        } else {
          setActiveDialogue({
            speaker: npc.name,
            role: npc.title,
            text: npc.dialogue,
            actionText: 'Entendido, maestro',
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
          actionText: 'Entendido, maestro',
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
      initialPlayerPos={[0, 0, 7.0]}
      isPlayerWalking={isPlayerWalking}
      nearestInteractable={nearestInteractable}
      exitConfig={{
        position: [0, 1.8, 12.5],
        distanceFactor: 18,
        label: 'SALIR A LA CIUDAD',
        visible: !isInputBlocked,
        onExit: onExitWorkshop,
      }}
      npcs={shellNpcs}
      showNpcs={!isModalActive}
      showNpcLabels={!isInputBlocked}
      npcLabelDistanceFactor={18}
      npcTheme="orange"
      disableNpcClicks={Boolean(activeDialogue)}
      isInteractBlocked={isInputBlocked}
      onNpcPositionChange={updateInteractablePosition}
      onNpcPositionClear={clearInteractablePosition}
    >
      {/* 5. ILUMINACIÓN Y ATMÓSFERA GENERAL DEL TALLER MEDIEVAL */}
      <color attach="background" args={['#140b08']} />
      <fog attach="fog" args={['#160c08', 28, 54]} />

      {/* Luz ambiental cálida suave para revelar piedra, vigas y campana conservando la calidez de herrería */}
      <ambientLight intensity={1.55} color="#6f4d3b" />
      <hemisphereLight args={['#9c7356', '#2c1d16', 1.1]} />
      <directionalLight position={[5, 15, 11]} intensity={1.75} color="#ffdfb8" />

      {/* Luces puntuales cálidas: forja central, dos antorchas de columnas traseras y crisol de Tarek + brillo frío de Brant */}
      <pointLight
        ref={forgeFireLightRef}
        position={[0, 3.4, -7.1]}
        intensity={68}
        color="#ff8d3a"
        distance={28}
        decay={1.35}
      />
      <pointLight
        ref={backLeftTorchLightRef}
        position={[-6.2, 5.1, -9.1]}
        intensity={34}
        color="#ff9b44"
        distance={22}
        decay={1.4}
      />
      <pointLight
        ref={backRightTorchLightRef}
        position={[6.2, 5.1, -9.1]}
        intensity={34}
        color="#ff9b44"
        distance={22}
        decay={1.4}
      />
      <pointLight
        ref={tarekBrazierLightRef}
        position={[10.2, 2.7, 0.35]}
        intensity={26}
        color="#ff782c"
        distance={18}
        decay={1.45}
      />
      <pointLight
        ref={brantCrystalLightRef}
        position={[-9.8, 2.5, -0.5]}
        intensity={16}
        color="#4cc9f0"
        distance={14}
        decay={1.55}
      />
      {/* Rebote cálido moderado en PC para perfilar las losas, el yunque central y el protagonista */}
      {!isMobile && (
        <pointLight
          position={[0, 5.4, 4.4]}
          intensity={16}
          color="#ffc285"
          distance={20}
          decay={1.65}
        />
      )}

      {/* ========================================================
          1. ESTRUCTURA Y ARQUITECTURA (SUELO, MUROS, COLUMNAS, ARCOS Y VIGAS)
         ======================================================== */}
      {/* Suelo de losas irregulares de piedra con hollín y manchas de carbón (superficie exacta en Y = 0) */}
      <mesh
        geometry={workshopGeos.floorSlab}
        material={mats.floor}
        position={[0, -0.25, 0.5]}
        receiveShadow={!isMobile}
        onPointerDown={(e) => {
          if (isInputBlocked) return;
          e.stopPropagation();
          setMoveTarget(e.point.x, e.point.z);
        }}
      />

      {/* Manchas de hollín y carbón concentradas frente a la forja, el yunque y el brasero */}
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.sootPatch}
        position={[0, 0.008, -6.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[9.5, 5.6, 1]}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.sootPatch}
        position={[-2.5, 0.008, 2.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[5.4, 4.8, 1]}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.sootPatch}
        position={[10.5, 0.008, -0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[5.6, 6.2, 1]}
        raycast={NOOP_RAYCAST}
      />

      {/* Derrame de luz cálida en el suelo frente a la forja/crisol y derrame azul tenue junto a Brant */}
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.forgeFloorWarmSpill}
        position={[0, 0.011, -5.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[11.5, 8.2, 1]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.tarekFloorWarmSpill}
        position={[10.8, 0.011, 0.45]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[6.2, 6.2, 1]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={workshopGeos.shadowQuad}
        material={mats.brantFloorBlueSpill}
        position={[-9.8, 0.011, -0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[6.8, 6.4, 1]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />

      {/* Paredes de piedra rústica y ladrillo medieval oscuro delimitando el taller */}
      <mesh
        geometry={workshopGeos.backWall}
        material={mats.wall}
        position={[0, 6.75, -11.4]}
        receiveShadow={!isMobile}
      />
      <mesh
        geometry={workshopGeos.sideWall}
        material={mats.wall}
        position={[-14.2, 6.75, 0.5]}
        receiveShadow={!isMobile}
      />
      <mesh
        geometry={workshopGeos.sideWall}
        material={mats.wall}
        position={[14.2, 6.75, 0.5]}
        receiveShadow={!isMobile}
      />
      {/* Techo oscuro abovedado */}
      <mesh
        geometry={workshopGeos.ceilingDeck}
        material={mats.woodBeam}
        position={[0, 11.4, 0.5]}
        rotation={[Math.PI / 2, 0, 0]}
      />

      {/* Arcos de piedra medievales en el techo enmarcando la nave del taller */}
      {[-9.5, -2.8, 3.8].map((az) => (
        <mesh
          key={`stone_arch_${az}`}
          geometry={workshopGeos.stoneArch}
          material={mats.stoneArch}
          position={[0, 0, az]}
        />
      ))}

      {/* Vigas de madera gruesas longitudinales y transversales */}
      {[-8.4, -3.6, 3.6, 8.4].map((bx) => (
        <mesh
          key={`long_beam_${bx}`}
          geometry={workshopGeos.longBeam}
          material={mats.woodBeam}
          position={[bx, 9.6, 0.5]}
        />
      ))}
      {[-6.2, 0.5, 7.2].map((bz) => (
        <mesh
          key={`cross_beam_${bz}`}
          geometry={workshopGeos.crossBeam}
          material={mats.woodBeam}
          position={[0, 10.1, bz]}
        />
      ))}

      {/* Columnas de piedra laterales con cinchas de hierro y ménsulas de madera */}
      {LATERAL_COLUMNS.map((col, idx) => (
        <group key={`lat_col_${idx}`} position={col.pos}>
          <mesh
            geometry={workshopGeos.sideColumnStone}
            material={mats.stoneArch}
            castShadow={!isMobile}
            receiveShadow={!isMobile}
          />
          <mesh geometry={workshopGeos.sideColumnTrim} material={mats.forgedIron} />
          <mesh
            geometry={workshopGeos.kneeBrace}
            material={mats.woodBeam}
            position={[col.braceDir * 0.72, 6.95, 0]}
            rotation={[0, 0, col.braceDir * -0.55]}
          />
        </group>
      ))}
      {/* Dos columnas de piedra traseras flanqueando el fondo de la forja */}
      {[-6.8, 6.8].map((px) => (
        <group key={`back_col_${px}`} position={[px, 0, -10.8]}>
          <mesh geometry={workshopGeos.sideColumnStone} material={mats.stoneArch} />
          <mesh geometry={workshopGeos.sideColumnTrim} material={mats.forgedIron} />
        </group>
      ))}

      {/* Antorchas en las columnas del fondo y muros laterales con halos difuminados y parpadeo */}
      {WALL_TORCH_SPECS.map((torch, idx) => (
        <group key={`wall_torch_${idx}`} position={torch.pos} rotation={[0, torch.rotY, 0]}>
          <mesh geometry={workshopGeos.wallTorchSconceGeo} material={mats.forgedIron} />
          <sprite
            ref={(el) => {
              torchHaloRefs.current[idx] = el;
            }}
            material={mats.torchHalo}
            position={[0, 0.8, 0.4]}
            scale={torch.isBackColumn ? [3.2, 3.2, 1] : [2.25, 2.25, 1]}
            renderOrder={4}
            raycast={NOOP_RAYCAST}
          />
          <sprite
            ref={(el) => {
              torchFlameRefs.current[idx] = el;
            }}
            material={mats.torchFlame}
            position={[0, 0.82, 0.4]}
            scale={torch.isBackColumn ? [0.68, 0.9, 1] : [0.56, 0.74, 1]}
            renderOrder={5}
            raycast={NOOP_RAYCAST}
          />
        </group>
      ))}

      {/* ========================================================
          2. LA FORJA CENTRAL (MAESTRO VULKAN — DETRÁS DE Z = -5.8)
         ======================================================== */}
      <group position={[0, 0, -9.4]}>
        {/* Cuerpo 3D de ladrillos refractarios con boca abierta */}
        <mesh
          geometry={workshopGeos.forgeMasonryBase}
          material={mats.firebrick}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        {/* Arco refractario sobre la boca del hogar */}
        <mesh
          geometry={workshopGeos.hearthArch}
          material={mats.firebrick}
          position={[0, 0, 1.1]}
        />
        {/* Campana monumental de hierro forjado y chimenea */}
        <mesh
          geometry={workshopGeos.forgeHoodIron}
          material={mats.forgedIron}
          castShadow={!isMobile}
        />
        {/* Cama de ascuas y brasas al rojo naranja-brillante */}
        <mesh geometry={workshopGeos.forgeCoalBed} material={mats.coalsEmissive} />
        <mesh geometry={workshopGeos.forgeCharredChunks} material={mats.charredCoal} />

        {/* Fuego orgánico multicapa + halo cálido suave bajo la campana */}
        <sprite
          ref={forgeHaloRef}
          material={mats.forgeHalo}
          position={[0, 2.25, 0.68]}
          scale={[5.4, 4.75, 1]}
          renderOrder={4}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={forgeFlameOuterRef}
          material={mats.forgeFlameOuter}
          position={[0, 2.38, 0.62]}
          scale={[2.55, 2.25, 1]}
          renderOrder={5}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={forgeFlameMidRef}
          material={mats.forgeFlameMid}
          position={[0, 2.22, 0.66]}
          scale={[1.88, 1.78, 1]}
          renderOrder={6}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={forgeFlameCoreRef}
          material={mats.forgeFlameCore}
          position={[0, 1.98, 0.7]}
          scale={[1.22, 1.16, 1]}
          renderOrder={7}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* Fuelle grande de cuero junto al costado izquierdo de la forja */}
      <group position={[-4.45, 0, -8.5]} rotation={[0, -0.22, 0]}>
        <mesh geometry={workshopGeos.bellowsFrameWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.bellowsNozzleIron} material={mats.forgedIron} />
        <mesh
          ref={bellowsLeatherRef}
          geometry={workshopGeos.bellowsLeather}
          material={mats.leather}
          position={[0, 1.66, 0]}
        />
        <group ref={bellowsUpperRef} position={[0, 2.02, 0]}>
          <mesh geometry={workshopGeos.bellowsUpperWood} material={mats.woodDark} />
        </group>
      </group>

      {/* Herramientas de forja apoyadas (pala, atizador, tenazas) en el costado derecho del hogar */}
      <group position={[3.35, 0, -7.85]} rotation={[0, -0.25, 0]}>
        <mesh geometry={workshopGeos.leaningToolsIron} material={mats.forgedIron} />
      </group>

      {/* Barril de agua para enfriar metal con barra al rojo apoyada en el borde */}
      <group position={[4.55, 0, -7.45]}>
        <mesh
          geometry={workshopGeos.quenchBarrelWood}
          material={mats.woodDark}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
        <mesh
          geometry={workshopGeos.quenchBarrelWater}
          material={mats.quenchWater}
          position={[0, 1.12, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        {/* Barra de acero recién calentado enfriándose en el borde del barril */}
        <mesh position={[0.18, 1.2, 0.08]} rotation={[0.15, 0.4, 0.55]}>
          <boxGeometry args={[0.09, 0.95, 0.04]} />
          <primitive object={mats.hotIronBar} attach="material" />
        </mesh>
      </group>

      {/* ========================================================
          YUNQUE CENTRAL DEL PRIMER PLANO (INTACTO EN [-2.5, 0, 2.0])
         ======================================================== */}
      <group position={[-2.5, 0, 2.0]}>
        <mesh
          geometry={workshopGeos.anvilBlockGeo}
          material={mats.barkStump}
          position={[0, 0.4, 0]}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={workshopGeos.anvilBlockHoopGeo} material={mats.forgedIron} />
        <mesh
          geometry={workshopGeos.anvilBodyGeo}
          material={mats.forgedIron}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={workshopGeos.anvilHornGeo}
          material={mats.steelBlade}
          position={[1.05, 1.32, 0]}
          rotation={[0, 0, -Math.PI / 2]}
        />
        {/* Martillo pesado de forja apoyado sobre el yunque */}
        <group position={[-0.22, 1.58, 0.02]} rotation={[0, 0.3, 0.22]}>
          <mesh geometry={workshopGeos.heavyHammerHeadGeo} material={mats.forgedIron} />
          <mesh
            geometry={workshopGeos.heavyHammerHandleGeo}
            material={mats.woodDark}
            position={[0, -0.38, 0]}
          />
        </group>
        {/* Tenazas de herrero apoyadas */}
        <mesh
          geometry={workshopGeos.tongsGeo}
          material={mats.forgedIron}
          position={[0.32, 1.52, 0.2]}
          rotation={[Math.PI / 2, -0.4, 0]}
        />
      </group>

      {/* ========================================================
          3. ZONA IZQUIERDA (BRANT EL GRABADOR — POS [-9.0, 0, 1.0])
         ======================================================== */}
      {/* Mesa de trabajo de grabado con herramientas, pergaminos, recipientes y cristal azul */}
      <group position={[-11.3, 0, -1.6]} rotation={[0, Math.PI / 2, 0]}>
        <mesh
          geometry={workshopGeos.detailedBenchWood}
          material={mats.woodDark}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={workshopGeos.brantScrollsGeo} material={mats.parchment} />
        <mesh geometry={workshopGeos.brantEngravingToolsGeo} material={mats.steelBlade} />
        <mesh geometry={workshopGeos.brantVialsGeo} material={mats.blueVial} />

        {/* Artefacto / cristal arcano con brillo azul tenue combinando con el orbe de Brant */}
        <group position={[0.92, 1.1, 0.12]}>
          <mesh geometry={workshopGeos.brantCrystalPedestalGeo} material={mats.bronzeTrim} />
          <mesh
            ref={brantCrystalRef}
            geometry={workshopGeos.brantCrystalClusterGeo}
            material={mats.blueCrystal}
          />
          <sprite
            material={mats.brantCrystalHalo}
            position={[0, 0.42, 0]}
            scale={[1.85, 1.85, 1]}
            renderOrder={5}
            raycast={NOOP_RAYCAST}
          />
        </group>
      </group>

      {/* Armero / estante montado en la pared de piedra izquierda con espadas y escudo */}
      <group position={[-13.62, 3.05, -1.5]} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={workshopGeos.wallRackWoodGeo} material={mats.woodDark} />
        <mesh geometry={workshopGeos.wallRackSwordsSteelGeo} material={mats.steelBlade} />
        <mesh geometry={workshopGeos.wallRackSwordsHiltGeo} material={mats.bronzeTrim} />
        <mesh
          geometry={workshopGeos.wallShieldGeo}
          material={mats.shieldFace}
          position={[1.15, 0.1, 0.16]}
          rotation={[Math.PI / 2, 0, 0]}
        />
      </group>

      {/* Cajas de madera, barril y pilas de lingotes de hierro en el suelo (zona izquierda) */}
      <group position={[-12.1, 0, 3.6]} rotation={[0, 0.25, 0]}>
        <mesh
          geometry={workshopGeos.crateClusterWoodGeo}
          material={mats.woodDark}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
      </group>
      <group position={[-11.8, 0, 5.15]}>
        <mesh geometry={workshopGeos.quenchBarrelWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
      </group>
      <group position={[-10.5, 0, -4.8]} rotation={[0, 0.35, 0]}>
        <mesh geometry={workshopGeos.ingotPalletWoodGeo} material={mats.woodDark} />
        <mesh geometry={workshopGeos.ironIngotStackGeo} material={mats.steelBlade} />
      </group>

      {/* ========================================================
          4. ZONA DERECHA (TAREK EL MAESTRO DE TEMPLE — POS [9.0, 0, 1.0])
         ======================================================== */}
      {/* Mesa de templado con yunque auxiliar, pinzas y hoja candente recién templada */}
      <group position={[11.3, 0, -1.75]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh
          geometry={workshopGeos.detailedBenchWood}
          material={mats.woodDark}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={workshopGeos.temperingMiniAnvilGeo} material={mats.forgedIron} />
        {/* Hoja en proceso de templado descansando sobre la mesa */}
        <mesh position={[-1.05, 1.15, 0.18]} rotation={[0, 0.18, 0]}>
          <boxGeometry args={[1.35, 0.04, 0.14]} />
          <primitive object={mats.hotIronBar} attach="material" />
        </mesh>
        {/* Martillo de temple sobre la mesa */}
        <group position={[1.15, 1.18, 0.22]} rotation={[0, -0.5, 0]}>
          <mesh geometry={workshopGeos.heavyHammerHeadGeo} material={mats.forgedIron} scale={[0.75, 0.75, 0.75]} />
          <mesh
            geometry={workshopGeos.heavyHammerHandleGeo}
            material={mats.woodDark}
            position={[0.3, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.8, 0.75, 0.8]}
          />
        </group>
      </group>

      {/* Crisol / horno pequeño de Tarek con brasas degradadas naturales, halo difuminado y parpadeo */}
      <group position={[11.2, 0, 0.45]}>
        <mesh
          geometry={workshopGeos.smallBrazierBaseGeo}
          material={mats.firebrick}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        {/* Lecho radial de brasas con núcleo cálido a borde naranja/rojizo oscuro */}
        <mesh
          geometry={workshopGeos.smallBrazierEmberDiscGeo}
          material={mats.tarekCrucibleEmbers}
          position={[0, 1.3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        {/* Carbones oscuros irregulares alrededor del labio del crisol */}
        <mesh geometry={workshopGeos.smallBrazierRimCoalsGeo} material={mats.charredCoal} />
        {/* Halo difuminado suave (sin círculo plano saturado) */}
        <sprite
          ref={tarekHaloRef}
          material={mats.tarekHalo}
          position={[0, 1.72, 0]}
          scale={[3.15, 3.15, 1]}
          renderOrder={4}
          raycast={NOOP_RAYCAST}
        />
        {/* Llama orgánica en 2 capas (naranja-rojizo exterior + núcleo cálido interior) */}
        <sprite
          ref={tarekFlameRef}
          material={mats.tarekFlame}
          position={[0, 1.78, 0]}
          scale={[1.05, 1.22, 1]}
          renderOrder={5}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={tarekFlameCoreRef}
          material={mats.tarekFlameCore}
          position={[0, 1.62, 0]}
          scale={[0.66, 0.8, 1]}
          renderOrder={6}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* Cuba de piedra con agua/aceite de templado (con vapor sutil encima) */}
      <group position={[10.85, 0, -4.35]} rotation={[0, -0.22, 0]}>
        <mesh
          geometry={workshopGeos.stoneQuenchTroughGeo}
          material={mats.stoneArch}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={workshopGeos.stoneQuenchOilPlaneGeo}
          material={mats.quenchOil}
          position={[0, 0.76, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>

      {/* Soporte con piezas de armadura a medio forjar */}
      <group position={[11.8, 0, 3.7]} rotation={[0, -0.7, 0]}>
        <mesh
          geometry={workshopGeos.armorStandWoodGeo}
          material={mats.woodDark}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={workshopGeos.armorStandPiecesIronGeo}
          material={mats.steelBlade}
          castShadow={!isMobile}
        />
      </group>

      {/* Martillos y pinzas de herrería colgados en la pared de piedra derecha */}
      <group position={[13.62, 3.05, -1.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={workshopGeos.wallRackWoodGeo} material={mats.woodDark} />
        <mesh geometry={workshopGeos.wallToolsIronGeo} material={mats.forgedIron} />
        <mesh geometry={workshopGeos.wallToolsHandlesGeo} material={mats.woodDark} />
      </group>

      {/* ========================================================
          PROPS DE RELLENO EN PAREDES Y ESQUINAS DEL FONDO (LIGEROS, SIN BLOQUEAR EL PASO)
         ======================================================== */}
      {/* Pared trasera izquierda y esquina del fondo: barriles y sacos de carbón */}
      <group position={[-8.75, 0, -9.85]} scale={[0.96, 1.0, 0.96]}>
        <mesh geometry={workshopGeos.quenchBarrelWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
      </group>
      <group position={[-9.95, 0, -9.55]} scale={[0.88, 0.92, 0.88]}>
        <mesh geometry={workshopGeos.quenchBarrelWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
      </group>
      <group position={[-11.75, 0, -9.55]} rotation={[0, 0.45, 0]}>
        <mesh geometry={workshopGeos.coalSackClusterGeo} material={mats.coalSackBurlap} />
        <mesh geometry={workshopGeos.coalSackSpillGeo} material={mats.charredCoal} />
      </group>

      {/* Junto a la forja central y columna trasera derecha: sacos de carbón y pila de lingotes */}
      <group position={[5.95, 0, -9.65]} rotation={[0, -0.35, 0]}>
        <mesh geometry={workshopGeos.coalSackClusterGeo} material={mats.coalSackBurlap} />
        <mesh geometry={workshopGeos.coalSackSpillGeo} material={mats.charredCoal} />
      </group>
      <group position={[8.45, 0, -9.75]} rotation={[0, -0.18, 0]}>
        <mesh geometry={workshopGeos.ingotPalletWoodGeo} material={mats.woodDark} />
        <mesh geometry={workshopGeos.ironIngotStackGeo} material={mats.steelBlade} />
      </group>

      {/* Esquina trasera derecha y pared de la zona de Tarek: barriles y lingotes */}
      <group position={[11.65, 0, -9.55]} scale={[0.95, 1.0, 0.95]}>
        <mesh geometry={workshopGeos.quenchBarrelWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
      </group>
      <group position={[12.6, 0, -8.45]} scale={[0.88, 0.9, 0.88]}>
        <mesh geometry={workshopGeos.quenchBarrelWood} material={mats.woodDark} />
        <mesh geometry={workshopGeos.quenchBarrelHoops} material={mats.forgedIron} />
      </group>
      <group position={[12.1, 0, 5.45]} rotation={[0, -1.25, 0]}>
        <mesh geometry={workshopGeos.ingotPalletWoodGeo} material={mats.woodDark} />
        <mesh geometry={workshopGeos.ironIngotStackGeo} material={mats.steelBlade} />
      </group>

      {/* Sombras de contacto suaves bajo el yunque central y props pesados del suelo */}
      {PROP_CONTACT_SHADOWS.map((sh, idx) => (
        <mesh
          key={`prop_shadow_${idx}`}
          geometry={workshopGeos.shadowQuad}
          material={sh.isStrong ? mats.anvilContactShadow : mats.contactShadow}
          position={sh.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={sh.scale}
          renderOrder={sh.isStrong ? 4 : 3}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* Partículas ligeras: chispas subiendo hacia la chimenea y humo/vapor muy tenue */}
      <instancedMesh
        ref={smokeMeshRef}
        args={smokeArgs}
        frustumCulled={false}
        renderOrder={4}
        raycast={NOOP_RAYCAST}
      />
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
