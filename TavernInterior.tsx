import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from './SafeHtml';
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
  getCarpetSpriteTexture,
  getTavernFloorSpriteTexture,
  useFloorRenderMode,
} from './floorSpriteRenderer';
import {
  getAgedParchmentTexture,
  getCrucibleEmberBedTexture,
  getOakBarkTexture,
  getOrganicFlameTexture,
  getSoftRadialHaloTexture,
  getWarmLightGlowTexture,
  getWorkshopFirebrickTexture,
  getWorkshopStoneWallTexture,
  getWorkshopWoodPlankTexture,
} from './cityTextures';
import {
  getBrushedMetalRoughnessMap,
  getContactShadowTexture,
  getStoneGrainBumpMap,
} from './battleTextures';

export interface DailyContract {
  id: string;
  title: string;
  desc: string;
  targetCount: number;
  currentCount: number;
  rewardGold: number;
  rewardType: 'GOLD' | 'ORB' | 'DIE';
  rewardLabel: string;
  rewardMaterials?: Record<string, number>;
  isCompleted: boolean;
  isClaimed: boolean;
  category: 'COMBAT' | 'TITAN' | 'SPELL' | 'VICTORY' | 'DUNGEON' | 'RECRUIT' | 'SHADOW';
  campaignRequirement?: number;
  requiredPlayerLevel?: number;
  missionTypeKey?: 'ASESINO' | 'TANQUE' | 'MAGO' | 'TRAMPERO' | 'CAMPEON' | 'DUNGEON_ABYSS' | 'RECRUIT_HONOR' | 'SHADOW_PURGE';
}

export interface TavernDialogueData {
  speaker: string;
  role: string;
  text: string;
  actionText?: string;
  action?: () => void;
  avatarImgUrl?: string;
  candidateAvatarUrls?: string[];
}

interface TavernInteriorProps {
  playerName: string;
  onExitTavern: () => void;
  contracts: DailyContract[];
  onClaimContract: (contractId: string) => void;
  onOpenSpellbook: () => void;
  onOpenCodex: () => void;
  isModalActive?: boolean;
  activeDialogue: TavernDialogueData | null;
  setActiveDialogue: (d: TavernDialogueData | null) => void;
  isContractBoardOpen: boolean;
  setIsContractBoardOpen: (b: boolean) => void;
}

const NOOP_RAYCAST = () => {};

/**
 * Crea las pilastras de madera adosadas a la rotonda de piedra de la taberna en 1 sola geometría.
 */
function createTavernWallPilastersGeometry(): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation?: [number, number, number];
  }> = [];

  const count = 9;
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.48 + (i / (count - 1)) * (Math.PI * 0.96);
    const px = Math.sin(ang) * 19.0;
    const pz = -Math.cos(ang) * 19.0;
    parts.push({
      geometry: new THREE.BoxGeometry(0.75, 11.4, 0.72),
      position: [px, 5.7, pz],
      rotation: [0, -ang, 0],
    });
    // Zócalo y capitel de la pilastra
    parts.push({
      geometry: new THREE.BoxGeometry(0.95, 0.55, 0.9),
      position: [px, 0.275, pz],
      rotation: [0, -ang, 0],
    });
    parts.push({
      geometry: new THREE.BoxGeometry(0.96, 0.42, 0.92),
      position: [px, 11.0, pz],
      rotation: [0, -ang, 0],
    });
    // Tornapunta diagonal hacia las vigas del techo
    parts.push({
      geometry: new THREE.BoxGeometry(0.42, 2.35, 0.42),
      position: [Math.sin(ang) * 18.0, 9.8, -Math.cos(ang) * 18.0],
      rotation: [0.58, -ang, 0],
    });
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Crea el mobiliario de estantería trasera de madera con nichos y tablas (1 sola geometría).
 */
function createBackBarShelfWoodGeometry(): THREE.BufferGeometry {
  return markGeometryAsShared(
    mergeStaticGeometries([
      // Panel trasero
      { geometry: new THREE.BoxGeometry(3.8, 4.4, 0.14), position: [0, 2.2, -0.32] },
      // Costados laterales
      { geometry: new THREE.BoxGeometry(0.18, 4.5, 0.76), position: [-1.85, 2.25, 0] },
      { geometry: new THREE.BoxGeometry(0.18, 4.5, 0.76), position: [1.85, 2.25, 0] },
      // 4 repisas horizontales (incluye zócalo base en Y = 0)
      { geometry: new THREE.BoxGeometry(3.9, 0.22, 0.84), position: [0, 0.11, 0.02] },
      { geometry: new THREE.BoxGeometry(3.84, 0.14, 0.74), position: [0, 1.35, 0] },
      { geometry: new THREE.BoxGeometry(3.84, 0.14, 0.74), position: [0, 2.45, 0] },
      { geometry: new THREE.BoxGeometry(3.84, 0.14, 0.74), position: [0, 3.45, 0] },
      // Cornisa superior
      { geometry: new THREE.BoxGeometry(4.15, 0.28, 0.94), position: [0, 4.48, 0.06] },
    ])
  );
}

/**
 * Crea un grupo de botellas de cristal medievales para las estanterías detrás de Brom.
 */
function createShelfBottleGroupGeometry(seed: number): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
  }> = [];

  const shelvesY = [1.42, 2.52, 3.52];
  shelvesY.forEach((sy, sIdx) => {
    const offsets = [-1.35, -0.82, -0.25, 0.32, 0.88, 1.38];
    offsets.forEach((ox, bIdx) => {
      if ((bIdx + sIdx + seed) % 4 === 0) return;
      const h = 0.34 + ((bIdx * 7 + sIdx * 3 + seed) % 4) * 0.065;
      const r = 0.1 + ((bIdx + seed) % 2) * 0.025;
      parts.push({
        geometry: new THREE.CylinderGeometry(r * 0.85, r, h, 8),
        position: [ox, sy + h * 0.5, 0.04 + ((bIdx % 2) - 0.5) * 0.12],
      });
      // Cuello fino de la botella
      parts.push({
        geometry: new THREE.CylinderGeometry(r * 0.34, r * 0.42, 0.18, 6),
        position: [ox, sy + h + 0.09, 0.04 + ((bIdx % 2) - 0.5) * 0.12],
      });
    });
  });

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Crea una mesa redonda medieval con pedestal macizo y 4 taburetes de madera (todo asentado en Y = 0).
 */
function createRoundTableWithStoolsWoodGeometry(): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation?: [number, number, number];
  }> = [
    // Base en cruz apoyada en Y = 0
    { geometry: new THREE.BoxGeometry(1.75, 0.18, 0.34), position: [0, 0.09, 0] },
    { geometry: new THREE.BoxGeometry(0.34, 0.18, 1.75), position: [0, 0.09, 0] },
    // Pedestal central robusto
    { geometry: new THREE.CylinderGeometry(0.28, 0.38, 0.72, 10), position: [0, 0.5, 0] },
    // Tablero redondo de roble (superficie superior en Y = 0.96)
    { geometry: new THREE.CylinderGeometry(1.72, 1.72, 0.16, 18), position: [0, 0.88, 0] },
  ];

  // 4 taburetes rústicos repartidos alrededor de la mesa (patas asentadas estrictamente en Y = 0)
  const stoolAngles = [0.68, 2.46, 3.82, 5.6];
  stoolAngles.forEach((ang) => {
    const sx = Math.cos(ang) * 2.18;
    const sz = Math.sin(ang) * 2.18;
    // Asiento redondo del taburete
    parts.push({
      geometry: new THREE.CylinderGeometry(0.42, 0.39, 0.09, 10),
      position: [sx, 0.46, sz],
    });
    // 3 patas inclinadas apoyadas en Y = 0
    for (let leg = 0; leg < 3; leg++) {
      const la = ang + leg * ((Math.PI * 2) / 3);
      parts.push({
        geometry: new THREE.CylinderGeometry(0.048, 0.058, 0.48, 6),
        position: [sx + Math.cos(la) * 0.22, 0.23, sz + Math.sin(la) * 0.22],
        rotation: [Math.sin(la) * 0.16, 0, -Math.cos(la) * 0.16],
      });
    }
  });

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

// ========================================================
// GEOMETRÍAS COMPARTIDAS DE LA GRAN TABERNA MEDIEVAL
// ========================================================
const tavernGeos = {
  // 1. Suelo, alfombra limpia frente a la barra, muros curvos con zócalo de madera y vigas
  floorSlab: markGeometryAsShared(new THREE.CylinderGeometry(20.0, 20.6, 0.42, 36)),
  carpetMain: markGeometryAsShared(new THREE.PlaneGeometry(5.6, 17.8)),
  lyraStageRug: markGeometryAsShared(new THREE.CircleGeometry(2.35, 24)),
  lyraStageRugBorder: markGeometryAsShared(new THREE.RingGeometry(2.22, 2.35, 36)),
  rotundaUpperStoneWall: markGeometryAsShared(
    new THREE.CylinderGeometry(19.5, 19.65, 9.6, 36, 1, true, Math.PI * 0.5, Math.PI)
  ),
  rotundaLowerWoodDado: markGeometryAsShared(
    new THREE.CylinderGeometry(19.35, 19.45, 3.0, 36, 1, true, Math.PI * 0.5, Math.PI)
  ),
  rotundaDadoRail: markGeometryAsShared(
    new THREE.TorusGeometry(19.28, 0.18, 6, 36, Math.PI)
  ),
  rotundaUpperCornice: markGeometryAsShared(
    new THREE.TorusGeometry(19.3, 0.36, 6, 36, Math.PI)
  ),
  ceilingDeck: markGeometryAsShared(new THREE.CircleGeometry(20.2, 32)),
  wallPilasters: createTavernWallPilastersGeometry(),
  timberLongBeam: markGeometryAsShared(new THREE.BoxGeometry(0.58, 0.68, 39)),
  timberCrossBeam: markGeometryAsShared(new THREE.BoxGeometry(39, 0.58, 0.64)),

  // 2. Barra de madera tallada de Brom (X ∈ [-4.9, 4.9], Z centrado en -5.1, altura exacta 1.08m)
  barCounterWood: markGeometryAsShared(
    mergeStaticGeometries([
      // Cuerpo macizo frontal de la barra (Y = 0..0.98)
      { geometry: new THREE.BoxGeometry(9.6, 0.98, 0.96), position: [0, 0.49, 0] },
      // Encimera gruesa de tablones con vuelo delantero (Y = 0.98..1.1)
      { geometry: new THREE.BoxGeometry(10.0, 0.12, 1.24), position: [0, 1.04, 0.08] },
      // Molduras verticales divisorias en el frente
      { geometry: new THREE.BoxGeometry(0.24, 0.92, 0.12), position: [-4.55, 0.46, 0.5] },
      { geometry: new THREE.BoxGeometry(0.24, 0.92, 0.12), position: [-2.28, 0.46, 0.5] },
      { geometry: new THREE.BoxGeometry(0.24, 0.92, 0.12), position: [0, 0.46, 0.5] },
      { geometry: new THREE.BoxGeometry(0.24, 0.92, 0.12), position: [2.28, 0.46, 0.5] },
      { geometry: new THREE.BoxGeometry(0.24, 0.92, 0.12), position: [4.55, 0.46, 0.5] },
      // Zócalo inferior de madera
      { geometry: new THREE.BoxGeometry(9.8, 0.16, 1.08), position: [0, 0.08, 0.04] },
      // Dos retornos laterales cortos que enmarcan la zona de Brom
      { geometry: new THREE.BoxGeometry(0.92, 0.98, 1.8), position: [-4.45, 0.49, -1.25] },
      { geometry: new THREE.BoxGeometry(1.12, 0.12, 1.9), position: [-4.45, 1.04, -1.25] },
      { geometry: new THREE.BoxGeometry(0.92, 0.98, 1.8), position: [4.45, 0.49, -1.25] },
      { geometry: new THREE.BoxGeometry(1.12, 0.12, 1.9), position: [4.45, 1.04, -1.25] },
    ])
  ),
  barFootrailIron: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.CylinderGeometry(0.055, 0.055, 9.6, 8),
        position: [0, 0.22, 0.66],
        rotation: [0, 0, Math.PI / 2],
      },
      { geometry: new THREE.BoxGeometry(0.08, 0.24, 0.18), position: [-4.1, 0.18, 0.56] },
      { geometry: new THREE.BoxGeometry(0.08, 0.24, 0.18), position: [0, 0.18, 0.56] },
      { geometry: new THREE.BoxGeometry(0.08, 0.24, 0.18), position: [4.1, 0.18, 0.56] },
    ])
  ),
  backBarShelfWood: createBackBarShelfWoodGeometry(),
  backBarBottlesA: createShelfBottleGroupGeometry(1),
  backBarBottlesB: createShelfBottleGroupGeometry(3),

  // Chimenea central de piedra detrás de Brom (z = -11.4)
  hearthStoneBody: markGeometryAsShared(
    mergeStaticGeometries([
      // Hogar/base
      { geometry: new THREE.BoxGeometry(5.6, 0.36, 2.8), position: [0, 0.18, 0.2] },
      // Pilares laterales del hogar
      { geometry: new THREE.BoxGeometry(1.3, 3.3, 2.4), position: [-2.0, 1.85, 0] },
      { geometry: new THREE.BoxGeometry(1.3, 3.3, 2.4), position: [2.0, 1.85, 0] },
      // Fondo oscuro refractario
      { geometry: new THREE.BoxGeometry(2.9, 3.4, 0.8), position: [0, 1.9, -0.88] },
      // Repisa gruesa superior de chimenea
      { geometry: new THREE.BoxGeometry(6.0, 0.48, 2.75), position: [0, 3.65, 0.1] },
      // Campana/tiro trapezoidal ascendiendo al techo
      { geometry: new THREE.CylinderGeometry(1.4, 2.9, 3.2, 4), position: [0, 5.4, -0.1], rotation: [0, Math.PI / 4, 0] },
      { geometry: new THREE.BoxGeometry(2.4, 5.4, 2.0), position: [0, 9.2, -0.25] },
    ])
  ),
  hearthEmberDisc: markGeometryAsShared(new THREE.CircleGeometry(1.18, 16)),
  hearthLogs: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.16, 0.19, 1.75, 8), position: [-0.35, 0.56, 0.08], rotation: [0.1, 0.4, 1.28] },
      { geometry: new THREE.CylinderGeometry(0.15, 0.18, 1.7, 8), position: [0.35, 0.56, -0.04], rotation: [-0.1, -0.35, -1.25] },
    ])
  ),

  // Barril de roble con aros de hierro (para detrás de la barra y rincón de Darek)
  barrelWood: markGeometryAsShared(new THREE.CylinderGeometry(0.58, 0.62, 1.38, 14)),
  barrelHoops: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.TorusGeometry(0.61, 0.032, 6, 14), position: [0, 0.42, 0], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.TorusGeometry(0.63, 0.032, 6, 14), position: [0, 0, 0], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.TorusGeometry(0.61, 0.032, 6, 14), position: [0, -0.42, 0], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),

  // 3. Tablón rectangular de contratos con teja/cornisa, marco tallado, pergaminos y sellos de lacre
  boardBackingWood: markGeometryAsShared(new THREE.BoxGeometry(4.3, 2.75, 0.14)),
  boardFrameWood: markGeometryAsShared(
    mergeStaticGeometries([
      // Marco exterior grueso
      { geometry: new THREE.BoxGeometry(4.62, 0.28, 0.26), position: [0, 1.4, 0.04] },
      { geometry: new THREE.BoxGeometry(4.62, 0.26, 0.26), position: [0, -1.4, 0.04] },
      { geometry: new THREE.BoxGeometry(0.28, 3.04, 0.26), position: [-2.18, 0, 0.04] },
      { geometry: new THREE.BoxGeometry(0.28, 3.04, 0.26), position: [2.18, 0, 0.04] },
      // Pequeño tejadillo inclinado protector
      { geometry: new THREE.BoxGeometry(4.95, 0.16, 0.65), position: [0, 1.62, 0.18], rotation: [0.35, 0, 0] },
      // Dos postes de apoyo bajando hasta el suelo (el grupo está en y = 3.2)
      { geometry: new THREE.BoxGeometry(0.24, 3.25, 0.24), position: [-1.85, -1.62, -0.02] },
      { geometry: new THREE.BoxGeometry(0.24, 3.25, 0.24), position: [1.85, -1.62, -0.02] },
    ])
  ),
  boardCornerIron: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.38, 0.38, 0.3), position: [-2.18, 1.4, 0.05] },
      { geometry: new THREE.BoxGeometry(0.38, 0.38, 0.3), position: [2.18, 1.4, 0.05] },
      { geometry: new THREE.BoxGeometry(0.38, 0.38, 0.3), position: [-2.18, -1.4, 0.05] },
      { geometry: new THREE.BoxGeometry(0.38, 0.38, 0.3), position: [2.18, -1.4, 0.05] },
    ])
  ),
  boardParchments: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.PlaneGeometry(0.92, 1.08), position: [-1.35, 0.45, 0.09], rotation: [0, 0, -0.06] },
      { geometry: new THREE.PlaneGeometry(1.02, 1.12), position: [-0.08, 0.4, 0.095], rotation: [0, 0, 0.04] },
      { geometry: new THREE.PlaneGeometry(0.94, 1.02), position: [1.22, 0.48, 0.09], rotation: [0, 0, -0.08] },
      { geometry: new THREE.PlaneGeometry(0.98, 0.96), position: [-1.08, -0.7, 0.092], rotation: [0, 0, 0.07] },
      { geometry: new THREE.PlaneGeometry(0.9, 0.92), position: [0.18, -0.74, 0.09], rotation: [0, 0, -0.05] },
      { geometry: new THREE.PlaneGeometry(0.92, 0.94), position: [1.34, -0.66, 0.095], rotation: [0, 0, 0.05] },
    ])
  ),
  boardWaxSeals: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), position: [-1.34, 0.06, 0.11], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), position: [-0.05, 0.0, 0.115], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), position: [1.25, 0.1, 0.11], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), position: [-1.08, -1.04, 0.112], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.075, 0.075, 0.04, 10), position: [1.34, -0.98, 0.115], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),
  boardBrassTacks: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [-1.38, 0.91, 0.11] },
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [-0.06, 0.88, 0.115] },
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [1.18, 0.92, 0.11] },
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [-1.05, -0.28, 0.112] },
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [0.16, -0.34, 0.11] },
      { geometry: new THREE.SphereGeometry(0.045, 6, 6), position: [1.32, -0.24, 0.115] },
    ])
  ),

  // 4. Mesas redondas con taburetes, jarras con espuma y velas encendidas
  roundTableWithStoolsWood: createRoundTableWithStoolsWoodGeometry(),
  roundTableIronRim: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.TorusGeometry(1.73, 0.036, 6, 22), position: [0, 0.88, 0], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),
  mugBody: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.11, 0.13, 0.28, 10), position: [0, 0.14, 0] },
      { geometry: new THREE.TorusGeometry(0.085, 0.02, 5, 8, Math.PI), position: [0.12, 0.14, 0], rotation: [0, 0, -Math.PI / 2] },
    ])
  ),
  mugFoam: markGeometryAsShared(new THREE.CylinderGeometry(0.1, 0.105, 0.06, 10)),
  candleHolder: markGeometryAsShared(new THREE.CylinderGeometry(0.16, 0.2, 0.05, 10)),
  candleWax: markGeometryAsShared(new THREE.CylinderGeometry(0.055, 0.062, 0.34, 8)),

  // Faroles colgantes y de pared de hierro forjado
  hangingLanternIron: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.026, 0.026, 3.0, 6), position: [0, 1.85, 0] },
      { geometry: new THREE.ConeGeometry(0.46, 0.28, 6), position: [0, 0.38, 0] },
      { geometry: new THREE.CylinderGeometry(0.28, 0.24, 0.08, 6), position: [0, -0.34, 0] },
      { geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.68, 5), position: [-0.22, 0.0, 0.22] },
      { geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.68, 5), position: [0.22, 0.0, 0.22] },
      { geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.68, 5), position: [-0.22, 0.0, -0.22] },
      { geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.68, 5), position: [0.22, 0.0, -0.22] },
    ])
  ),
  wallLanternSconceIron: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.2, 0.48, 0.08), position: [0, 0, 0] },
      { geometry: new THREE.BoxGeometry(0.08, 0.08, 0.52), position: [0, 0.22, 0.26] },
      { geometry: new THREE.ConeGeometry(0.32, 0.22, 6), position: [0, 0.14, 0.46] },
      { geometry: new THREE.CylinderGeometry(0.2, 0.16, 0.08, 6), position: [0, -0.36, 0.46] },
    ])
  ),

  quadPlane: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
};

const TAVERN_HANGING_LANTERNS: [number, number, number][] = [
  [-6.8, 7.6, -2.5],
  [6.8, 7.6, -2.5],
  [0, 7.8, 3.2],
];

const TAVERN_BACK_WALL_LANTERNS: Array<{ pos: [number, number, number]; rotY: number }> = [
  { pos: [-5.4, 3.8, -10.8], rotY: 0 },
  { pos: [5.4, 3.8, -10.8], rotY: 0 },
  { pos: [-9.2, 4.4, -7.2], rotY: 0.45 },
];

const BAR_MUG_POSITIONS: [number, number, number][] = [
  [-3.2, 1.1, -5.0],
  [-1.35, 1.1, -4.92],
  [1.45, 1.1, -4.95],
  [3.15, 1.1, -5.04],
];

const TABLE_POSITIONS: [number, number, number][] = [
  [-9.5, 0, 3.5],
  [9.5, 0, 3.5],
];

const PROP_CONTACT_SHADOWS: Array<{
  pos: [number, number, number];
  scale: [number, number, number];
}> = [
  { pos: [-9.5, 0.015, 3.5], scale: [5.8, 5.8, 1] },
  { pos: [9.5, 0.015, 3.5], scale: [5.8, 5.8, 1] },
  { pos: [-6.1, 0.015, -9.2], scale: [2.2, 2.2, 1] },
  { pos: [6.1, 0.015, -9.2], scale: [2.2, 2.2, 1] },
  { pos: [11.2, 0.015, -2.5], scale: [2.0, 2.0, 1] },
];

export function TavernInterior({
  playerName,
  onExitTavern,
  onOpenSpellbook,
  onOpenCodex,
  isModalActive = false,
  activeDialogue,
  setActiveDialogue,
  isContractBoardOpen,
  setIsContractBoardOpen,
}: TavernInteriorProps) {
  const isInputBlocked = Boolean(isModalActive || activeDialogue || isContractBoardOpen);
  const floorMode = useFloorRenderMode();
  const tavernFloorSpriteTex = useMemo(() => getTavernFloorSpriteTexture(), []);
  const tavernCarpetSpriteTex = useMemo(() => getCarpetSpriteTexture('#6b1028', '#d97706'), []);

  const fireLightRef = useRef<THREE.PointLight>(null);
  const fireOuterRef = useRef<THREE.Sprite>(null);
  const fireMidRef = useRef<THREE.Sprite>(null);
  const fireCoreRef = useRef<THREE.Sprite>(null);
  const fireHaloRef = useRef<THREE.Sprite>(null);
  const candleFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const candleHaloRefs = useRef<Array<THREE.Sprite | null>>([]);
  const wallLanternFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const emberPointsRef = useRef<THREE.Points>(null);
  const particleAccumRef = useRef(0);
  const timerRef = useSceneTimer();
  const isMobile = isMobileOptimizationTarget();

  // Texturas procedurales cacheadas compartidas
  const textures = useMemo(
    () => ({
      stoneWall: getWorkshopStoneWallTexture(),
      woodPlank: getWorkshopWoodPlankTexture(),
      firebrick: getWorkshopFirebrickTexture(),
      bark: getOakBarkTexture(),
      parchment: getAgedParchmentTexture(),
      emberBed: getCrucibleEmberBedTexture(),
      stoneBump: getStoneGrainBumpMap(),
      metalRough: getBrushedMetalRoughnessMap(),
      contactShadow: getContactShadowTexture(),
      flameOuter: getOrganicFlameTexture('outer'),
      flameMid: getOrganicFlameTexture('mid'),
      flameCore: getOrganicFlameTexture('core'),
      flameLantern: getOrganicFlameTexture('lantern'),
      amberHalo: getSoftRadialHaloTexture('#ff9b38'),
      warmSpill: getWarmLightGlowTexture('#ff9234'),
    }),
    []
  );

  // Materiales locales de la Taberna (se liberan al salir sin afectar las texturas cacheadas)
  const mats = useMemo(
    () => ({
      floorSprite: new THREE.MeshStandardMaterial({
        color: '#dfd0bd',
        map: tavernFloorSpriteTex,
        bumpMap: textures.stoneBump,
        bumpScale: 0.055,
        roughness: 0.82,
        metalness: 0.05,
      }),
      floorFallback: new THREE.MeshStandardMaterial({
        color: '#5c341d',
        map: textures.woodPlank,
        roughness: 0.84,
      }),
      carpetSprite: new THREE.MeshStandardMaterial({
        color: '#e5d8d0',
        map: tavernCarpetSpriteTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      stageRug: new THREE.MeshStandardMaterial({
        color: '#6b182c',
        roughness: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      stageRugGoldTrim: new THREE.MeshStandardMaterial({
        color: '#c48f2e',
        roughness: 0.72,
        metalness: 0.28,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      wallStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.09,
        color: '#b89f88',
        roughness: 0.92,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      wallWoodDado: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#9c6e49',
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
      oakWarm: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#a8744a',
        roughness: 0.78,
        metalness: 0.06,
      }),
      oakDark: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#6e4930',
        roughness: 0.86,
        metalness: 0.04,
      }),
      barrelWood: new THREE.MeshStandardMaterial({
        map: textures.bark,
        color: '#9e6c44',
        roughness: 0.84,
      }),
      firebrick: new THREE.MeshStandardMaterial({
        map: textures.firebrick,
        bumpMap: textures.stoneBump,
        bumpScale: 0.09,
        color: '#ba9580',
        roughness: 0.9,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#343840',
        roughnessMap: textures.metalRough,
        roughness: 0.52,
        metalness: 0.65,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: '#c98e32',
        roughness: 0.34,
        metalness: 0.78,
      }),
      emberBed: new THREE.MeshStandardMaterial({
        map: textures.emberBed,
        emissiveMap: textures.emberBed,
        color: '#e07a3b',
        emissive: '#e85216',
        emissiveIntensity: 1.75,
        roughness: 0.62,
      }),
      charredWood: new THREE.MeshStandardMaterial({
        color: '#29170f',
        roughness: 0.95,
      }),
      boardCork: new THREE.MeshStandardMaterial({
        color: '#523420',
        map: textures.bark,
        roughness: 0.92,
      }),
      parchment: new THREE.MeshStandardMaterial({
        map: textures.parchment,
        color: '#d4c3a3',
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
      waxSealRed: new THREE.MeshStandardMaterial({
        color: '#991b1b',
        roughness: 0.55,
      }),
      mugClay: new THREE.MeshStandardMaterial({
        color: '#8f5d38',
        roughness: 0.72,
        metalness: 0.14,
      }),
      mugFoam: new THREE.MeshStandardMaterial({
        color: '#f5ebd1',
        roughness: 0.92,
      }),
      candleWax: new THREE.MeshStandardMaterial({
        color: '#f5e6c8',
        emissive: '#f59e0b',
        emissiveIntensity: 0.35,
        roughness: 0.75,
      }),
      bottlesGreen: new THREE.MeshStandardMaterial({
        color: '#344c42',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.36,
        metalness: 0.14,
      }),
      bottlesAmber: new THREE.MeshStandardMaterial({
        color: '#6c492d',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.34,
        metalness: 0.14,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      warmFloorSpill: new THREE.MeshBasicMaterial({
        map: textures.warmSpill,
        color: '#ff9638',
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      fireOuter: new THREE.SpriteMaterial({
        map: textures.flameOuter,
        color: '#ff8a2e',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      fireMid: new THREE.SpriteMaterial({
        map: textures.flameMid,
        color: '#ffd26a',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      fireCore: new THREE.SpriteMaterial({
        map: textures.flameCore,
        color: '#fff6d6',
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      fireHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff9638',
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      lanternFlame: new THREE.SpriteMaterial({
        map: textures.flameLantern,
        color: '#ffc670',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      lanternHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ff9e3c',
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      emberDust: new THREE.PointsMaterial({
        map: textures.amberHalo,
        size: 0.28,
        color: '#ffbc66',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    }),
    [textures, tavernFloorSpriteTex, tavernCarpetSpriteTex]
  );

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => {
        try {
          m.dispose();
        } catch (_) {}
      });
    };
  }, [mats]);

  // Polvo dorado y brasas suaves en suspensión (bajo conteo para FPS)
  const emberData = useMemo(() => {
    const count = isMobile ? 16 : 30;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = Math.random() * 7.8 + 0.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 20 - 1.5;
      speeds[i] = 0.16 + Math.random() * 0.28;
    }
    return { positions, speeds, count };
  }, [isMobile]);

  /**
   * Disposición exacta de NPCs (sprites, posiciones y etiquetas intactas):
   * - Tabernero Brom: detrás de la barra en [0, 0, -6.8]
   * - Capitán Valen: frente al Tablón de Contratos en [-10.5, 0, -2.5]
   * - Darek el Tahúr: junto al barril de dados en [9.5, 0, -2.5]
   * - Trovadora Lyra: en su alfombra acústica en [6.5, 0, -6.0]
   */
  const tavernNpcs = [
    {
      id: 'barkeeper_brom',
      name: 'Tabernero Brom',
      title: 'Anfitrión de la Taberna',
      role: 'TAVERN_KEEPER' as const,
      pos: [0, 0, -6.8] as [number, number, number],
      color: '#f59e0b',
      dialogue:
        '¡Saludos, ' +
        playerName +
        '! Bienvenido a la Gran Taberna del Dragón Astral. El hogar de leña y piedra calienta a los duelistas exhaustos tras luchar en la Callejuela. ¿Deseas consultar tu Libro de Hechizos o revisar el tablón de contratos?',
      hasSpellbookAction: true,
      portraits: getInteriorNpcPortraitUrls({
        id: 'barkeeper_brom',
        name: 'Tabernero Brom',
        extraTokens: ['brom', 'tabernero_brom'],
      }),
    },
    {
      id: 'hunter_valen',
      name: 'Capitán Valen',
      title: 'Gremio de Cazadores',
      role: 'CHALLENGER' as const,
      pos: [-10.5, 0, -2.5] as [number, number, number],
      color: '#10b981',
      dialogue:
        'Cada amanecer clavo 3 nuevos Contratos de Cazador en el gran tablón de roble al fondo. Supera los desafíos en el Coliseo o la Callejuela y vuelve a reclamar tu recompensa en oro y reliquias.',
      isContractMaster: true,
      portraits: getInteriorNpcPortraitUrls({
        id: 'hunter_valen',
        name: 'Capitán Valen',
        extraTokens: ['valen', 'capitan_valen', 'cazador_valen', 'valen_cazador'],
      }),
    },
    {
      id: 'gambler_darek',
      name: 'Darek el Tahúr',
      title: 'Apostador Veterano',
      role: 'CITIZEN' as const,
      pos: [9.5, 0, -2.5] as [number, number, number],
      color: '#c084fc',
      dialogue:
        'El secreto de los dados reside en no desesperar. Si logras una tirada triple idéntica (como 3-3-3 o 5-5-5), invocarás a un Titán Ascendido que puede voltear una partida perdida en un abrir y cerrar de ojos.',
      portraits: getInteriorNpcPortraitUrls({
        id: 'gambler_darek',
        name: 'Darek el Tahúr',
        extraTokens: ['darek', 'darek_tahur', 'darek_el_tahur', 'tahur_darek'],
      }),
    },
    {
      id: 'minstrel_lyra',
      name: 'Trovadora Lyra',
      title: 'Canta-Historias Astral',
      role: 'CITIZEN' as const,
      pos: [6.5, 0, -6.0] as [number, number, number],
      color: '#ec4899',
      dialogue:
        '«Brillan los dados, ruje el dragón, arden las llamas en el viejo mesón...» ¡Ah, la gloria de los campeones! ¿Te gustaría que revise tu Códice de criaturas místicas?',
      hasCodexAction: true,
      portraits: getInteriorNpcPortraitUrls({
        id: 'minstrel_lyra',
        name: 'Trovadora Lyra',
        extraTokens: ['lyra', 'trovadora_lyra', 'lyra_trovadora', 'bardo_lyra'],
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
    initialPosition: [0, 0, 6.0],
    speed: 9.5,
    bounds: { minX: -14.5, maxX: 14.5, minZ: -8.6, maxZ: 13.5 },
    footstepSound: 'wood',
    isInputBlocked,
    cameraConfig: {
      xFactor: 0.45,
      y: 9.8,
      zOffset: 10.5,
      lookAtXFactor: 0.3,
      lookAtY: 1.4,
      lookAtZOffset: -3.8,
    },
    exitZone: { minZ: 12.6, maxAbsX: 3.8, onExit: onExitTavern },
    interactables: [
      { id: 'CONTRACT_BOARD', x: -11.5, z: -6.2, radius: 4.0 },
      ...tavernNpcs.map((npc) => ({
        id: npc.id,
        x: npc.pos[0],
        z: npc.pos[2],
        radius: 3.5,
      })),
    ],
    obstacles: [
      // Barra de madera y zona interior de servicio de Brom
      { type: 'aabb', minX: -5.25, maxX: 5.25, minZ: -7.8, maxZ: -4.4 },
      // Estanterías traseras y chimenea de piedra
      { type: 'aabb', minX: -6.8, maxX: 6.8, minZ: -12.6, maxZ: -8.9 },
      // Mesas redondas laterales y taburetes
      { type: 'circle', x: -9.5, z: 3.5, radius: 2.35 },
      { type: 'circle', x: 9.5, z: 3.5, radius: 2.35 },
      // Barril de dados junto a Darek
      { type: 'circle', x: 11.2, z: -2.5, radius: 0.9 },
    ],
  });

  useFrame((_, delta) => {
    if (isInputBlocked) return;
    const clampedDelta = Math.min(delta, 0.05);
    const t = timerRef.current?.update(clampedDelta) ?? 0;

    // 1. Parpadeo cálido y orgánico de la chimenea trasera
    const w1 = Math.sin(t * 6.0);
    const w2 = Math.cos(t * 10.6);
    const w3 = Math.sin(t * 15.8);
    const f = 1 + w1 * 0.075 + w2 * 0.04 + w3 * 0.02;

    if (fireLightRef.current) {
      fireLightRef.current.intensity = 56 * f;
    }
    if (fireOuterRef.current) {
      fireOuterRef.current.scale.set(2.3 * (1 - (f - 1) * 0.3), 2.55 * f, 1);
      mats.fireOuter.rotation = w1 * 0.07;
    }
    if (fireMidRef.current) {
      fireMidRef.current.scale.set(1.7, 1.95 * (0.98 + f * 0.05), 1);
      mats.fireMid.rotation = -w2 * 0.06;
    }
    if (fireCoreRef.current) {
      fireCoreRef.current.scale.set(1.05, 1.25 * (0.96 + w3 * 0.06), 1);
    }
    if (fireHaloRef.current) {
      const hs = 5.2 * (0.95 + f * 0.06);
      fireHaloRef.current.scale.set(hs, hs * 0.9, 1);
    }

    // 2. Velas de las mesas y farolas de pared con ligero parpadeo
    for (let i = 0; i < TABLE_POSITIONS.length; i++) {
      const cf = candleFlameRefs.current[i];
      const ch = candleHaloRefs.current[i];
      const p = 1 + Math.sin(t * 7.8 + i * 2.1) * 0.1 + Math.cos(t * 12.6 + i) * 0.04;
      if (cf) cf.scale.set(0.28, 0.38 * p, 1);
      if (ch) ch.scale.set(1.45 * (0.94 + p * 0.06), 1.45 * (0.94 + p * 0.06), 1);
    }
    for (let i = 0; i < TAVERN_BACK_WALL_LANTERNS.length; i++) {
      const lf = wallLanternFlameRefs.current[i];
      if (!lf) continue;
      const p = 1 + Math.sin(t * 6.9 + i * 1.7) * 0.08;
      lf.scale.set(0.46, 0.62 * p, 1);
    }

    // 3. Partículas suaves de brasas/polvo dorado flotando (throttled ~20 Hz en móviles)
    if (emberPointsRef.current) {
      let particleDelta = clampedDelta;
      if (isMobile) {
        particleAccumRef.current += clampedDelta;
        if (particleAccumRef.current < 1 / 20) return;
        particleDelta = particleAccumRef.current;
        particleAccumRef.current = 0;
      }
      const posAttr = emberPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < emberData.count; i++) {
        let y = arr[i * 3 + 1];
        y += emberData.speeds[i] * particleDelta * 0.72;
        if (y > 8.6) {
          y = 0.45;
          arr[i * 3 + 0] = (Math.random() - 0.5) * 24;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 20 - 1.5;
        }
        arr[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;
    }
  });

  const shellNpcs: InteriorNpcItem[] = tavernNpcs.map((npc) => ({
    id: npc.id,
    name: npc.name,
    title: npc.title,
    role: npc.role,
    pos: npc.pos,
    color: npc.color,
    portraitUrls: npc.portraits,
    onInteract: () => {
      if (activeDialogue || isContractBoardOpen) return;
      gameAudio.playCrispClick();
      if (npc.isContractMaster) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '📜 Ver Tablón de Contratos',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            setIsContractBoardOpen(true);
          },
        });
      } else if (npc.hasSpellbookAction) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '📖 Abrir Grimorio',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            onOpenSpellbook();
          },
        });
      } else if (npc.hasCodexAction) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '📜 Abrir Códice',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            onOpenCodex();
          },
        });
      } else {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: 'Entendido, ¡salud!',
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
      initialPlayerPos={[0, 0, 6.0]}
      isPlayerWalking={isPlayerWalking}
      nearestInteractable={nearestInteractable}
      exitConfig={{
        // Visible sobre la parte inferior de la alfombra roja desde la vista inicial y accesible al caminar hacia el sur
        position: [0, 0.65, 8.4],
        distanceFactor: 18,
        label: 'SALIR A LA CIUDAD',
        visible: !isInputBlocked,
        onExit: onExitTavern,
      }}
      npcs={shellNpcs}
      showNpcs={!isModalActive}
      showNpcLabels={!isInputBlocked}
      npcLabelDistanceFactor={18}
      npcTheme="amber"
      disableNpcClicks={Boolean(activeDialogue || isContractBoardOpen)}
      isInteractBlocked={isInputBlocked}
      onNpcPositionChange={updateInteractablePosition}
      onNpcPositionClear={clearInteractablePosition}
      onCustomInteract={(targetId) => {
        if (targetId === 'CONTRACT_BOARD') {
          gameAudio.playCrispClick();
          setIsContractBoardOpen(true);
        }
      }}
    >
      {/* 1. ATMÓSFERA CÁLIDA Y ACOGEDORA DE TABERNA MEDIEVAL */}
      <color attach="background" args={['#1d110a']} />
      <fog attach="fog" args={['#1f120b', 28, 54]} />

      {/* Luz ambiental cálida tenue para leer paredes, vigas, mesas y personajes sin perder el ambiente íntimo */}
      <ambientLight intensity={1.7} color="#8a6042" />
      <hemisphereLight args={['#c29264', '#332014', 1.15]} />
      <directionalLight position={[4, 18, 12]} intensity={1.9} color="#ffe0b5" />

      {/* Chimenea trasera con fuego cálido + iluminación suave en las dos mesas laterales */}
      <pointLight
        ref={fireLightRef}
        position={[0, 3.2, -9.8]}
        intensity={56}
        color="#ff8f3a"
        distance={28}
        decay={1.35}
      />
      <pointLight
        position={[-9.5, 2.5, 3.2]}
        intensity={18}
        color="#ffb562"
        distance={14}
        decay={1.6}
      />
      <pointLight
        position={[9.5, 2.5, 3.2]}
        intensity={18}
        color="#ffb562"
        distance={14}
        decay={1.6}
      />
      {!isMobile && (
        <pointLight
          position={[-9.8, 4.4, -5.8]}
          intensity={20}
          color="#ffaa52"
          distance={14}
          decay={1.55}
        />
      )}

      {/* Polvo dorado / brasas suaves flotando en suspensión */}
      <points ref={emberPointsRef} material={mats.emberDust}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[emberData.positions, 3]}
          />
        </bufferGeometry>
      </points>

      {/* ========================================================
          SUELO DE TABLONES DE ROBLE Y ALFOMBRA LIMPIA (Y < 0.019 DE SOMBRAS)
         ======================================================== */}
      <mesh
        geometry={tavernGeos.floorSlab}
        material={floorMode === 'SPRITES' ? mats.floorSprite : mats.floorFallback}
        position={[0, -0.21, 0]}
        receiveShadow={!isMobile}
        onPointerDown={(e) => {
          if (isInputBlocked) return;
          e.stopPropagation();
          setMoveTarget(e.point.x, e.point.z);
        }}
      />

      {/* Alfombra carmesí comienza delante de la barra (z = -4.4) hasta la salida sur (z = 13.4), sin tocar a Brom ni tapar sombras */}
      <mesh
        geometry={tavernGeos.carpetMain}
        material={mats.carpetSprite}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.011, 4.5]}
        renderOrder={1}
        raycast={NOOP_RAYCAST}
      />

      {/* Alfombra circular discreta con borde dorado fino bajo la tarima de la Trovadora Lyra */}
      <mesh
        geometry={tavernGeos.lyraStageRug}
        material={mats.stageRug}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[6.5, 0.011, -6.0]}
        renderOrder={1}
        raycast={NOOP_RAYCAST}
      />
      <mesh
        geometry={tavernGeos.lyraStageRugBorder}
        material={mats.stageRugGoldTrim}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[6.5, 0.0115, -6.0]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />

      {/* Derrame de luz cálida frente a la barra y bajo las mesas laterales */}
      <mesh
        geometry={tavernGeos.quadPlane}
        material={mats.warmFloorSpill}
        position={[0, 0.013, -7.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[10.5, 6.2, 1]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />
      {TABLE_POSITIONS.map((tp, idx) => (
        <mesh
          key={`table_warm_spill_${idx}`}
          geometry={tavernGeos.quadPlane}
          material={mats.warmFloorSpill}
          position={[tp[0], 0.013, tp[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[7.5, 7.5, 1]}
          renderOrder={2}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* ========================================================
          PAREDES DE MADERA Y PIEDRA MEDIEVAL, PILASTRAS Y VIGAS
         ======================================================== */}
      {/* Zócalo inferior de tablones de roble (Y = 0..3.0) y muro superior de piedra (Y = 3.0..12.6) */}
      <mesh
        geometry={tavernGeos.rotundaLowerWoodDado}
        material={mats.wallWoodDado}
        position={[0, 1.5, 0]}
      />
      <mesh
        geometry={tavernGeos.rotundaUpperStoneWall}
        material={mats.wallStone}
        position={[0, 7.8, 0]}
      />
      {/* Moldura divisoria de madera entre el zócalo y la piedra + cornisa superior (alineadas en -Z) */}
      <mesh
        geometry={tavernGeos.rotundaDadoRail}
        material={mats.oakDark}
        position={[0, 3.0, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={tavernGeos.rotundaUpperCornice}
        material={mats.oakDark}
        position={[0, 11.4, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      {/* Pilastras y tornapuntas de madera alrededor del muro curvo */}
      <mesh geometry={tavernGeos.wallPilasters} material={mats.oakDark} />

      {/* Techo de madera oscura y vigas macizas */}
      <mesh
        geometry={tavernGeos.ceilingDeck}
        material={mats.oakDark}
        position={[0, 11.8, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh geometry={tavernGeos.timberLongBeam} material={mats.oakDark} position={[0, 11.2, 0]} />
      <mesh geometry={tavernGeos.timberLongBeam} material={mats.oakDark} position={[-6.8, 11.2, 0]} />
      <mesh geometry={tavernGeos.timberLongBeam} material={mats.oakDark} position={[6.8, 11.2, 0]} />
      <mesh geometry={tavernGeos.timberCrossBeam} material={mats.oakDark} position={[0, 10.9, -4.5]} />
      <mesh geometry={tavernGeos.timberCrossBeam} material={mats.oakDark} position={[0, 10.9, 4.5]} />

      {/* Faroles colgantes de hierro con llama orgánica y halo difuminado */}
      {TAVERN_HANGING_LANTERNS.map((pos, idx) => (
        <group key={`hanging_lantern_${idx}`} position={pos}>
          <mesh geometry={tavernGeos.hangingLanternIron} material={mats.forgedIron} />
          <sprite
            material={mats.lanternHalo}
            position={[0, 0, 0]}
            scale={[2.9, 2.9, 1]}
            renderOrder={4}
            raycast={NOOP_RAYCAST}
          />
          <sprite
            material={mats.lanternFlame}
            position={[0, 0.02, 0]}
            scale={[0.46, 0.62, 1]}
            renderOrder={5}
            raycast={NOOP_RAYCAST}
          />
        </group>
      ))}

      {/* Farolas cálidas en el muro trasero flanqueando la barra y el tablón de contratos */}
      {TAVERN_BACK_WALL_LANTERNS.map((wl, idx) => (
        <group key={`back_wall_lantern_${idx}`} position={wl.pos} rotation={[0, wl.rotY, 0]}>
          <mesh geometry={tavernGeos.wallLanternSconceIron} material={mats.forgedIron} />
          <sprite
            material={mats.lanternHalo}
            position={[0, -0.08, 0.46]}
            scale={[2.8, 2.8, 1]}
            renderOrder={4}
            raycast={NOOP_RAYCAST}
          />
          <sprite
            ref={(el) => {
              wallLanternFlameRefs.current[idx] = el;
            }}
            material={mats.lanternFlame}
            position={[0, -0.06, 0.46]}
            scale={[0.46, 0.62, 1]}
            renderOrder={5}
            raycast={NOOP_RAYCAST}
          />
        </group>
      ))}

      {/* ========================================================
          BARRA DE MADERA DE BROM, ESTANTERÍAS, BOTELLAS, BARRILES Y CHIMENEA
         ======================================================== */}
      {/* Barra frontal de roble (altura 1.1m — el cuerpo superior de Brom queda completamente limpio arriba) */}
      <group position={[0, 0, -5.1]}>
        <mesh
          geometry={tavernGeos.barCounterWood}
          material={mats.oakWarm}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={tavernGeos.barFootrailIron} material={mats.brass} />
      </group>

      {/* Jarras de cerveza espumosa apoyadas sobre el mostrador de la barra */}
      {BAR_MUG_POSITIONS.map((mp, idx) => (
        <group key={`bar_mug_${idx}`} position={mp}>
          <mesh geometry={tavernGeos.mugBody} material={mats.mugClay} />
          <mesh geometry={tavernGeos.mugFoam} material={mats.mugFoam} position={[0, 0.27, 0]} />
        </group>
      ))}

      {/* Estanterías traseras llenas de botellas a ambos lados de la chimenea */}
      <group position={[-4.2, 0, -10.1]} rotation={[0, 0.14, 0]}>
        <mesh geometry={tavernGeos.backBarShelfWood} material={mats.oakDark} />
        <mesh geometry={tavernGeos.backBarBottlesA} material={mats.bottlesGreen} />
      </group>
      <group position={[4.2, 0, -10.1]} rotation={[0, -0.14, 0]}>
        <mesh geometry={tavernGeos.backBarShelfWood} material={mats.oakDark} />
        <mesh geometry={tavernGeos.backBarBottlesB} material={mats.bottlesAmber} />
      </group>

      {/* Chimenea acogedora de piedra refractaria con brasas radiales y fuego orgánico multicapa */}
      <group position={[0, 0, -11.4]}>
        <mesh geometry={tavernGeos.hearthStoneBody} material={mats.firebrick} />
        <mesh
          geometry={tavernGeos.hearthEmberDisc}
          material={mats.emberBed}
          position={[0, 0.4, 0.08]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <mesh geometry={tavernGeos.hearthLogs} material={mats.charredWood} />
        <sprite
          ref={fireHaloRef}
          material={mats.fireHalo}
          position={[0, 1.55, 0.35]}
          scale={[5.2, 4.7, 1]}
          renderOrder={4}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={fireOuterRef}
          material={mats.fireOuter}
          position={[0, 1.65, 0.25]}
          scale={[2.3, 2.55, 1]}
          renderOrder={5}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={fireMidRef}
          material={mats.fireMid}
          position={[0, 1.48, 0.32]}
          scale={[1.7, 1.95, 1]}
          renderOrder={6}
          raycast={NOOP_RAYCAST}
        />
        <sprite
          ref={fireCoreRef}
          material={mats.fireCore}
          position={[0, 1.25, 0.38]}
          scale={[1.05, 1.25, 1]}
          renderOrder={7}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* Barriles de cerveza/vino detrás de la barra y tonel de dados junto a Darek */}
      {([-6.1, 6.1] as const).map((bx, idx) => (
        <group key={`bar_barrel_${idx}`} position={[bx, 0.69, -9.2]}>
          <mesh geometry={tavernGeos.barrelWood} material={mats.barrelWood} />
          <mesh geometry={tavernGeos.barrelHoops} material={mats.forgedIron} />
        </group>
      ))}
      {/* Barril de dados con jarra junto a Darek el Tahúr */}
      <group position={[11.2, 0.69, -2.5]}>
        <mesh geometry={tavernGeos.barrelWood} material={mats.barrelWood} />
        <mesh geometry={tavernGeos.barrelHoops} material={mats.forgedIron} />
        <group position={[-0.18, 0.69, 0.12]}>
          <mesh geometry={tavernGeos.mugBody} material={mats.mugClay} />
          <mesh geometry={tavernGeos.mugFoam} material={mats.mugFoam} position={[0, 0.27, 0]} />
        </group>
      </group>

      {/* ========================================================
          MESAS REDONDAS LATERALES CON TABURETES, JARRAS Y VELAS ENCENDIDAS
         ======================================================== */}
      {TABLE_POSITIONS.map((tp, idx) => (
        <group key={`tavern_round_table_${idx}`} position={tp}>
          <mesh
            geometry={tavernGeos.roundTableWithStoolsWood}
            material={mats.oakWarm}
            castShadow={!isMobile}
            receiveShadow={!isMobile}
          />
          <mesh geometry={tavernGeos.roundTableIronRim} material={mats.forgedIron} />
          {/* Jarras de cerveza sobre cada mesa */}
          <group position={[-0.62, 0.96, 0.42]}>
            <mesh geometry={tavernGeos.mugBody} material={mats.mugClay} />
            <mesh geometry={tavernGeos.mugFoam} material={mats.mugFoam} position={[0, 0.27, 0]} />
          </group>
          <group position={[0.58, 0.96, -0.35]}>
            <mesh geometry={tavernGeos.mugBody} material={mats.mugClay} />
            <mesh geometry={tavernGeos.mugFoam} material={mats.mugFoam} position={[0, 0.27, 0]} />
          </group>
          {/* Vela encendida en palmatoria de bronce en el centro de la mesa */}
          <group position={[0.04, 0.96, -0.04]}>
            <mesh geometry={tavernGeos.candleHolder} material={mats.brass} position={[0, 0.025, 0]} />
            <mesh geometry={tavernGeos.candleWax} material={mats.candleWax} position={[0, 0.21, 0]} />
            <sprite
              ref={(el) => {
                candleHaloRefs.current[idx] = el;
              }}
              material={mats.lanternHalo}
              position={[0, 0.46, 0]}
              scale={[1.45, 1.45, 1]}
              renderOrder={4}
              raycast={NOOP_RAYCAST}
            />
            <sprite
              ref={(el) => {
                candleFlameRefs.current[idx] = el;
              }}
              material={mats.lanternFlame}
              position={[0, 0.46, 0]}
              scale={[0.28, 0.38, 1]}
              renderOrder={5}
              raycast={NOOP_RAYCAST}
            />
          </group>
        </group>
      ))}

      {/* Sombras de contacto suaves bajo mesas y barriles */}
      {PROP_CONTACT_SHADOWS.map((sh, idx) => (
        <mesh
          key={`tavern_prop_shadow_${idx}`}
          geometry={tavernGeos.quadPlane}
          material={mats.contactShadow}
          position={sh.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={sh.scale}
          renderOrder={3}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* ========================================================
          TABLÓN RECTANGULAR DE CONTRATOS (ESQUINA SUPERIOR IZQUIERDA)
         ======================================================== */}
      <group
        position={[-11.5, 3.2, -6.2]}
        rotation={[0, 0.45, 0]}
        onClick={(e) => {
          if (isInputBlocked || nearestInteractable !== 'CONTRACT_BOARD') return;
          e.stopPropagation();
          gameAudio.playCrispClick();
          setIsContractBoardOpen(true);
        }}
      >
        <mesh geometry={tavernGeos.boardBackingWood} material={mats.boardCork} />
        <mesh geometry={tavernGeos.boardFrameWood} material={mats.oakDark} />
        <mesh geometry={tavernGeos.boardCornerIron} material={mats.forgedIron} />
        <mesh geometry={tavernGeos.boardParchments} material={mats.parchment} />
        <mesh geometry={tavernGeos.boardWaxSeals} material={mats.waxSealRed} />
        <mesh geometry={tavernGeos.boardBrassTacks} material={mats.brass} />

        {!isInputBlocked && (
          <Html position={[0, 2.25, 0]} center distanceFactor={18}>
            {nearestInteractable === 'CONTRACT_BOARD' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  setIsContractBoardOpen(true);
                }}
                className="cursor-pointer py-1.5 px-3.5 rounded-full bg-amber-500 text-black font-serif font-black text-xs border-2 border-white shadow-[0_0_25px_rgba(245,158,11,0.95)] flex items-center gap-1.5 whitespace-nowrap animate-bounce pointer-events-auto"
              >
                <span>📜</span>
                <span>TABLÓN DE CONTRATOS (E)</span>
              </button>
            ) : (
              <div className="py-1.5 px-3.5 rounded-full bg-black/85 text-amber-300 font-serif font-black text-xs border border-amber-500/70 shadow-lg flex items-center gap-1.5 whitespace-nowrap select-none pointer-events-none">
                <span>📜</span>
                <span>TABLÓN DE CONTRATOS</span>
              </div>
            )}
          </Html>
        )}
      </group>
    </InteriorShell>
  );
}
