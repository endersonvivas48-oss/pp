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
  getShopFloorSpriteTexture,
  useFloorRenderMode,
} from './floorSpriteRenderer';
import {
  getAgedParchmentTexture,
  getOrganicFlameTexture,
  getShopPurpleBannerTexture,
  getSoftRadialHaloTexture,
  getWarmLightGlowTexture,
  getWorkshopStoneWallTexture,
  getWorkshopWoodPlankTexture,
} from './cityTextures';
import {
  getBrushedMetalRoughnessMap,
  getContactShadowTexture,
  getStoneGrainBumpMap,
} from './battleTextures';

export interface ShopDialogueData {
  speaker: string;
  role: string;
  text: string;
  actionText?: string;
  action?: () => void;
  avatarImgUrl?: string;
  candidateAvatarUrls?: string[];
}

interface ShopInteriorProps {
  playerName: string;
  onExitShop: () => void;
  onOpenStoreCatalog: () => void;
  isModalActive?: boolean;
  activeDialogue: ShopDialogueData | null;
  setActiveDialogue: (d: ShopDialogueData | null) => void;
}

const NOOP_RAYCAST = () => {};

/**
 * Crea un arco de piedra segmentado para las arcadas traseras y laterales de la tienda.
 */
function createShopStoneArchGeometry(
  halfSpan: number,
  springY: number,
  rise: number,
  thickness: number,
  depth: number,
  segments = 9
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

    const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.12;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const isKeystone = i === Math.floor(segments / 2);

    parts.push({
      geometry: new THREE.BoxGeometry(
        segLen,
        isKeystone ? thickness * 1.24 : thickness,
        isKeystone ? depth * 1.12 : depth
      ),
      position: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0],
      rotation: [0, 0, ang],
    });
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Construye en 1 sola geometría las pilastras de madera oscura y arcos de piedra
 * a lo largo del muro curvo trasero de la tienda.
 */
function createShopWallArcadeGeometry(): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation?: [number, number, number];
  }> = [];

  const count = 9;
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.46 + (i / (count - 1)) * (Math.PI * 0.92);
    const px = Math.sin(ang) * 16.95;
    const pz = -Math.cos(ang) * 16.95;
    parts.push({
      geometry: new THREE.BoxGeometry(0.76, 11.2, 0.72),
      position: [px, 5.6, pz],
      rotation: [0, -ang, 0],
    });
    parts.push({
      geometry: new THREE.BoxGeometry(0.98, 0.5, 0.92),
      position: [px, 0.25, pz],
      rotation: [0, -ang, 0],
    });
    parts.push({
      geometry: new THREE.BoxGeometry(1.0, 0.44, 0.92),
      position: [px, 10.65, pz],
      rotation: [0, -ang, 0],
    });

    if (i < count - 1) {
      const nextAng = -Math.PI * 0.46 + ((i + 1) / (count - 1)) * (Math.PI * 0.92);
      const midAng = (ang + nextAng) * 0.5;
      const mx = Math.sin(midAng) * 16.95;
      const mz = -Math.cos(midAng) * 16.95;
      parts.push({
        geometry: new THREE.BoxGeometry(4.85, 0.62, 0.64),
        position: [mx, 9.55, mz],
        rotation: [0, -midAng, 0],
      });
      // Clave central del arco superior
      parts.push({
        geometry: new THREE.BoxGeometry(0.86, 0.95, 0.76),
        position: [mx, 9.3, mz],
        rotation: [0, -midAng, 0],
      });
    }
  }

  return markGeometryAsShared(mergeStaticGeometries(parts));
}

/**
 * Crea una estantería medieval de madera tallada (asentada en Y = 0).
 */
function createShopBookcaseWoodGeometry(): THREE.BufferGeometry {
  return markGeometryAsShared(
    mergeStaticGeometries([
      // Panel trasero
      { geometry: new THREE.BoxGeometry(4.8, 5.4, 0.16), position: [0, 2.7, -0.44] },
      // Costados laterales
      { geometry: new THREE.BoxGeometry(0.24, 5.5, 0.98), position: [-2.32, 2.75, 0] },
      { geometry: new THREE.BoxGeometry(0.24, 5.5, 0.98), position: [2.32, 2.75, 0] },
      // Divisoria central vertical sutil
      { geometry: new THREE.BoxGeometry(0.14, 5.05, 0.84), position: [0, 2.75, -0.02] },
      // Zócalo inferior (Y = 0) y 4 repisas horizontales
      { geometry: new THREE.BoxGeometry(4.94, 0.3, 1.06), position: [0, 0.15, 0.04] },
      { geometry: new THREE.BoxGeometry(4.78, 0.14, 0.9), position: [0, 1.15, 0] },
      { geometry: new THREE.BoxGeometry(4.78, 0.14, 0.9), position: [0, 2.4, 0] },
      { geometry: new THREE.BoxGeometry(4.78, 0.14, 0.9), position: [0, 3.65, 0] },
      { geometry: new THREE.BoxGeometry(4.78, 0.14, 0.9), position: [0, 4.8, 0] },
      // Cornisa superior
      { geometry: new THREE.BoxGeometry(5.16, 0.34, 1.16), position: [0, 5.48, 0.08] },
    ])
  );
}

/**
 * Crea un grupo de frascos redondeados de pociones con cuello y tapón de corcho
 * descansando exactamente sobre su balda (local y = 0).
 */
function createPotionBottleGeo(style: 'round' | 'tall' | 'flask'): THREE.BufferGeometry {
  if (style === 'round') {
    return markGeometryAsShared(
      mergeStaticGeometries([
        { geometry: new THREE.SphereGeometry(0.17, 10, 8), position: [0, 0.17, 0], scale: [1, 0.96, 1] },
        { geometry: new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), position: [0, 0.36, 0] },
        { geometry: new THREE.CylinderGeometry(0.068, 0.056, 0.05, 8), position: [0, 0.45, 0] },
      ])
    );
  }
  if (style === 'tall') {
    return markGeometryAsShared(
      mergeStaticGeometries([
        { geometry: new THREE.CylinderGeometry(0.11, 0.14, 0.38, 10), position: [0, 0.19, 0] },
        { geometry: new THREE.CylinderGeometry(0.05, 0.08, 0.14, 8), position: [0, 0.44, 0] },
        { geometry: new THREE.CylinderGeometry(0.062, 0.052, 0.05, 8), position: [0, 0.52, 0] },
      ])
    );
  }
  return markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.075, 0.18, 0.28, 10), position: [0, 0.14, 0] },
      { geometry: new THREE.CylinderGeometry(0.048, 0.07, 0.16, 8), position: [0, 0.35, 0] },
      { geometry: new THREE.CylinderGeometry(0.06, 0.05, 0.048, 8), position: [0, 0.44, 0] },
    ])
  );
}

// ========================================================
// GEOMETRÍAS COMPARTIDAS DE LA TIENDA ARCANA MEDIEVAL
// ========================================================
const shopGeos = {
  // 1. Suelo de mármol oscuro, alfombra morada limpia (detiene antes del mostrador) y rotonda
  floorSlab: markGeometryAsShared(new THREE.CylinderGeometry(18.2, 18.8, 0.42, 34)),
  velvetCarpet: markGeometryAsShared(new THREE.PlaneGeometry(5.4, 16.4)),
  rotundaLowerWoodDado: markGeometryAsShared(
    new THREE.CylinderGeometry(17.35, 17.45, 2.9, 32, 1, true, Math.PI * 0.5, Math.PI)
  ),
  rotundaUpperStoneWall: markGeometryAsShared(
    new THREE.CylinderGeometry(17.5, 17.65, 8.8, 32, 1, true, Math.PI * 0.5, Math.PI)
  ),
  rotundaDadoRail: markGeometryAsShared(new THREE.TorusGeometry(17.28, 0.16, 6, 32, Math.PI)),
  rotundaCornice: markGeometryAsShared(new THREE.TorusGeometry(17.3, 0.34, 6, 32, Math.PI)),
  wallArcade: createShopWallArcadeGeometry(),
  ceilingDeck: markGeometryAsShared(new THREE.CircleGeometry(18.4, 32)),
  timberLongBeam: markGeometryAsShared(new THREE.BoxGeometry(0.54, 0.62, 35.5)),
  timberCrossBeam: markGeometryAsShared(new THREE.BoxGeometry(35.5, 0.54, 0.6)),
  centralBackArch: createShopStoneArchGeometry(4.6, 3.6, 3.3, 0.68, 0.9, 9),

  // Columnas medievales de piedra/madera con base, fuste y soporte de farola (sin brillo morado plano)
  columnStoneBody: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.38, 0.36, 1.38), position: [0, 0.18, 0] },
      { geometry: new THREE.BoxGeometry(1.08, 0.3, 1.08), position: [0, 0.51, 0] },
      { geometry: new THREE.CylinderGeometry(0.42, 0.48, 8.4, 10), position: [0, 4.86, 0] },
      { geometry: new THREE.BoxGeometry(1.1, 0.3, 1.1), position: [0, 9.21, 0] },
      { geometry: new THREE.BoxGeometry(1.34, 0.24, 1.34), position: [0, 9.48, 0] },
    ])
  ),
  columnTrimBands: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.5, 0.51, 0.14, 10), position: [0, 2.2, 0] },
      { geometry: new THREE.CylinderGeometry(0.47, 0.49, 0.14, 10), position: [0, 5.4, 0] },
      { geometry: new THREE.CylinderGeometry(0.46, 0.47, 0.14, 10), position: [0, 8.2, 0] },
    ])
  ),
  wallLanternBracket: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.18, 0.44, 0.08), position: [0, 0, 0] },
      { geometry: new THREE.BoxGeometry(0.08, 0.08, 0.5), position: [0, 0.2, 0.25] },
      { geometry: new THREE.ConeGeometry(0.3, 0.22, 6), position: [0, 0.12, 0.46] },
      { geometry: new THREE.CylinderGeometry(0.19, 0.15, 0.08, 6), position: [0, -0.34, 0.46] },
      { geometry: new THREE.CylinderGeometry(0.02, 0.02, 0.44, 5), position: [-0.12, -0.11, 0.58] },
      { geometry: new THREE.CylinderGeometry(0.02, 0.02, 0.44, 5), position: [0.12, -0.11, 0.58] },
      { geometry: new THREE.CylinderGeometry(0.02, 0.02, 0.44, 5), position: [-0.12, -0.11, 0.34] },
      { geometry: new THREE.CylinderGeometry(0.02, 0.02, 0.44, 5), position: [0.12, -0.11, 0.34] },
    ])
  ),

  // Colgantes de tela morada/dorada
  drapeRodIron: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.CylinderGeometry(0.05, 0.05, 2.35, 6),
        position: [0, 0, 0],
        rotation: [0, 0, Math.PI / 2],
      },
      { geometry: new THREE.SphereGeometry(0.08, 6, 6), position: [-1.2, 0, 0] },
      { geometry: new THREE.SphereGeometry(0.08, 6, 6), position: [1.2, 0, 0] },
    ])
  ),
  drapeCloth: markGeometryAsShared(new THREE.PlaneGeometry(2.15, 4.7)),

  // Ventanas arqueadas de vidrio emplomado discretas (no bloques neón)
  windowFrame: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(2.0, 3.0, 0.22), position: [0, 0, 0] },
      { geometry: new THREE.BoxGeometry(0.14, 2.8, 0.26), position: [0, 0, 0.04] },
      { geometry: new THREE.BoxGeometry(1.8, 0.14, 0.26), position: [0, 0.3, 0.04] },
      { geometry: new THREE.BoxGeometry(2.26, 0.22, 0.34), position: [0, -1.52, 0.08] },
    ])
  ),
  windowGlass: markGeometryAsShared(new THREE.PlaneGeometry(1.7, 2.65)),

  // 2. Mostrador decorado de madera frente a Solomon (Y = 0..1.08, centrado en Z = -4.95)
  counterWoodBody: markGeometryAsShared(
    mergeStaticGeometries([
      // Cuerpo frontal recto (ancho 8.6, alto 0.96, fondo 1.02)
      { geometry: new THREE.BoxGeometry(8.6, 0.96, 1.02), position: [0, 0.48, 0] },
      // Encimera gruesa de madera noble (Y = 0.96..1.08)
      { geometry: new THREE.BoxGeometry(9.0, 0.12, 1.3), position: [0, 1.02, 0.08] },
      // Zócalo inferior de apoyo en Y = 0
      { geometry: new THREE.BoxGeometry(8.8, 0.16, 1.12), position: [0, 0.08, 0.04] },
      // Pilastras y molduras frontales decorativas
      { geometry: new THREE.BoxGeometry(0.26, 0.88, 0.14), position: [-4.05, 0.48, 0.52] },
      { geometry: new THREE.BoxGeometry(0.26, 0.88, 0.14), position: [-2.0, 0.48, 0.52] },
      { geometry: new THREE.BoxGeometry(0.26, 0.88, 0.14), position: [0, 0.48, 0.52] },
      { geometry: new THREE.BoxGeometry(0.26, 0.88, 0.14), position: [2.0, 0.48, 0.52] },
      { geometry: new THREE.BoxGeometry(0.26, 0.88, 0.14), position: [4.05, 0.48, 0.52] },
      // Retornos laterales cortos enmarcando a Solomon
      { geometry: new THREE.BoxGeometry(0.86, 0.96, 1.7), position: [-3.9, 0.48, -1.25] },
      { geometry: new THREE.BoxGeometry(1.04, 0.12, 1.8), position: [-3.9, 1.02, -1.25] },
      { geometry: new THREE.BoxGeometry(0.86, 0.96, 1.7), position: [3.9, 0.48, -1.25] },
      { geometry: new THREE.BoxGeometry(1.04, 0.12, 1.8), position: [3.9, 1.02, -1.25] },
    ])
  ),
  // Paño de terciopelo morado drapeado sobre el centro del mostrador con moldura dorada
  counterVelvetFront: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(2.35, 0.78, 0.06), position: [0, 0.62, 0.6] },
      { geometry: new THREE.BoxGeometry(2.35, 0.04, 1.24), position: [0, 1.085, 0.08] },
    ])
  ),
  counterBrassTrim: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.CylinderGeometry(0.05, 0.05, 8.6, 8),
        position: [0, 0.2, 0.66],
        rotation: [0, 0, Math.PI / 2],
      },
      { geometry: new THREE.BoxGeometry(8.92, 0.06, 0.08), position: [0, 0.95, 0.69] },
      { geometry: new THREE.BoxGeometry(2.44, 0.06, 0.08), position: [0, 0.24, 0.61] },
    ])
  ),

  // Balanza de latón detallada con dos platillos (descansa en Y = 0 sobre el mostrador)
  balanceScaleBrass: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.24, 0.3, 0.08, 12), position: [0, 0.04, 0] },
      { geometry: new THREE.CylinderGeometry(0.042, 0.056, 0.78, 8), position: [0, 0.45, 0] },
      { geometry: new THREE.SphereGeometry(0.072, 8, 8), position: [0, 0.86, 0] },
      // Brazo horizontal
      {
        geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.94, 8),
        position: [0, 0.78, 0],
        rotation: [0, 0, Math.PI / 2],
      },
      // Cadenas/soportes y platillos izquierdo y derecho
      { geometry: new THREE.CylinderGeometry(0.014, 0.014, 0.34, 5), position: [-0.42, 0.6, 0] },
      { geometry: new THREE.CylinderGeometry(0.014, 0.014, 0.34, 5), position: [0.42, 0.6, 0] },
      { geometry: new THREE.CylinderGeometry(0.19, 0.14, 0.05, 12), position: [-0.42, 0.42, 0] },
      { geometry: new THREE.CylinderGeometry(0.19, 0.14, 0.05, 12), position: [0.42, 0.42, 0] },
    ])
  ),
  // Pequeñas pilas de monedas de oro y pergaminos sobre el mostrador
  coinStacksGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.095, 0.095, 0.08, 10), position: [0, 0.04, 0] },
      { geometry: new THREE.CylinderGeometry(0.095, 0.095, 0.14, 10), position: [0.18, 0.07, 0.07] },
      { geometry: new THREE.CylinderGeometry(0.095, 0.095, 0.05, 10), position: [0.12, 0.025, -0.14] },
      { geometry: new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10), position: [-0.14, 0.015, 0.12] },
    ])
  ),
  counterScrollsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      // Pergamino extendido
      { geometry: new THREE.BoxGeometry(0.92, 0.022, 0.56), position: [0, 0.011, 0], rotation: [0, -0.18, 0] },
      {
        geometry: new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8),
        position: [-0.45, 0.045, -0.08],
        rotation: [Math.PI / 2, 0, -0.18],
      },
      // Pergamino enrollado al lado
      {
        geometry: new THREE.CylinderGeometry(0.055, 0.055, 0.62, 8),
        position: [0.68, 0.055, -0.1],
        rotation: [Math.PI / 2, 0, 0.25],
      },
    ])
  ),
  openTomeCover: markGeometryAsShared(new THREE.BoxGeometry(0.76, 0.06, 0.52)),
  openTomePages: markGeometryAsShared(new THREE.BoxGeometry(0.68, 0.08, 0.44)),

  // Velas sobre palmatoria de latón para iluminar con suavidad los extremos del mostrador
  candleHolder: markGeometryAsShared(new THREE.CylinderGeometry(0.14, 0.18, 0.05, 10)),
  candleWax: markGeometryAsShared(new THREE.CylinderGeometry(0.05, 0.056, 0.34, 8)),

  // 3. Estanterías, libros con lomos dorados, frascos y pedestales tallados con gemas asentadas
  bookcaseWood: createShopBookcaseWoodGeometry(),
  potionRound: createPotionBottleGeo('round'),
  potionTall: createPotionBottleGeo('tall'),
  potionFlask: createPotionBottleGeo('flask'),
  bookGeo: markGeometryAsShared(new THREE.BoxGeometry(0.22, 0.62, 0.44)),
  bookFlatGeo: markGeometryAsShared(new THREE.BoxGeometry(0.62, 0.15, 0.44)),
  shelfGemGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.OctahedronGeometry(0.17, 0), position: [0, 0.19, 0], scale: [0.85, 1.35, 0.85] },
      { geometry: new THREE.OctahedronGeometry(0.11, 0), position: [0.13, 0.12, 0.06], rotation: [0.2, 0.3, -0.35] },
    ])
  ),

  // Pedestales de exhibición junto a Silas y Milo (descansan exactamente en Y = 0; cojín termina en Y = 1.26)
  pedestalStoneGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.18, 0.22, 1.18), position: [0, 0.11, 0] },
      { geometry: new THREE.BoxGeometry(0.92, 0.18, 0.92), position: [0, 0.31, 0] },
      { geometry: new THREE.CylinderGeometry(0.32, 0.38, 0.64, 10), position: [0, 0.72, 0] },
      { geometry: new THREE.BoxGeometry(0.98, 0.18, 0.98), position: [0, 1.13, 0] },
    ])
  ),
  pedestalCushionGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.38, 0.42, 0.1, 12), position: [0, 1.27, 0] },
    ])
  ),
  pedestalGoldRingGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.TorusGeometry(0.41, 0.036, 6, 16), position: [0, 1.23, 0], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.TorusGeometry(0.35, 0.032, 6, 14), position: [0, 0.42, 0], rotation: [Math.PI / 2, 0, 0] },
    ])
  ),
  // Drusa de gemas facetadas asentada directamente sobre el cojín del pedestal (base en Y = 1.30, sin flotar)
  pedestalGemClusterGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.14, 0.2, 0.08, 8), position: [0, 1.34, 0] },
      { geometry: new THREE.OctahedronGeometry(0.24, 0), position: [0, 1.62, 0], scale: [0.85, 1.45, 0.85] },
      { geometry: new THREE.OctahedronGeometry(0.15, 0), position: [-0.18, 1.48, 0.08], rotation: [0.22, 0.4, 0.42], scale: [0.8, 1.25, 0.8] },
      { geometry: new THREE.OctahedronGeometry(0.14, 0), position: [0.17, 1.46, -0.07], rotation: [-0.18, -0.3, -0.38], scale: [0.8, 1.2, 0.8] },
      { geometry: new THREE.OctahedronGeometry(0.12, 0), position: [0.04, 1.42, 0.16], rotation: [0.38, 0.2, 0.1], scale: [0.8, 1.15, 0.8] },
    ])
  ),

  // Cofre de madera y barriles sutiles cerca de los rincones traseros (sin bloquear paso)
  chestWoodGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.42, 0.68, 0.88), position: [0, 0.34, 0] },
      {
        geometry: new THREE.CylinderGeometry(0.44, 0.44, 1.42, 8, 1, false, 0, Math.PI),
        position: [0, 0.68, 0],
        rotation: [0, 0, Math.PI / 2],
      },
    ])
  ),
  chestBrassStrapsGeo: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.1, 0.72, 0.92), position: [-0.46, 0.36, 0] },
      { geometry: new THREE.BoxGeometry(0.1, 0.72, 0.92), position: [0.46, 0.36, 0] },
      { geometry: new THREE.BoxGeometry(0.22, 0.2, 0.12), position: [0, 0.62, 0.45] },
    ])
  ),

  quadPlane: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
};

// 4 columnas de piedra/madera en el fondo con farolas/apliques cálidos suaves
const SHOP_COLUMN_SPECS: Array<{
  pos: [number, number, number];
  hasLantern?: boolean;
  lanternRotY?: number;
  isOuter?: boolean;
}> = [
  { pos: [-7.6, 0, -9.8], hasLantern: true, lanternRotY: 0.34, isOuter: true },
  { pos: [-3.4, 0, -10.8], hasLantern: true, lanternRotY: 0.14 },
  { pos: [3.4, 0, -10.8], hasLantern: true, lanternRotY: -0.14 },
  { pos: [7.6, 0, -9.8], hasLantern: true, lanternRotY: -0.34, isOuter: true },
];

// Colgantes de tela morada y dorada distribuidos sobre la pared curva trasera
const SHOP_WALL_DRAPES: Array<{ pos: [number, number, number]; rotY: number }> = [
  { pos: [-12.6, 6.4, -10.6], rotY: 0.66 },
  { pos: [-7.6, 6.8, -14.8], rotY: 0.36 },
  { pos: [0, 7.2, -16.6], rotY: 0 },
  { pos: [7.6, 6.8, -14.8], rotY: -0.36 },
  { pos: [12.6, 6.4, -10.6], rotY: -0.66 },
];

const SHOP_PROP_SHADOWS: Array<{
  pos: [number, number, number];
  scale: [number, number, number];
}> = [
  // Mostrador de Solomon
  { pos: [0, 0.015, -4.95], scale: [10.4, 2.8, 1] },
  // Estanterías laterales
  { pos: [-12.2, 0.015, -1.5], scale: [2.4, 6.0, 1] },
  { pos: [12.2, 0.015, -1.5], scale: [2.4, 6.0, 1] },
  // Pedestales junto a Silas y Milo
  { pos: [-8.5, 0.015, 1.5], scale: [2.2, 2.2, 1] },
  { pos: [8.5, 0.015, 1.5], scale: [2.2, 2.2, 1] },
  // Cofres de esquina
  { pos: [-10.8, 0.015, -7.8], scale: [2.3, 1.8, 1] },
  { pos: [10.8, 0.015, -7.8], scale: [2.3, 1.8, 1] },
];

const SHOP_NPC_REINFORCED_SHADOWS: Array<{
  id: string;
  pos: [number, number, number];
  scale: [number, number, number];
}> = [
  // Sombras elípticas oscuras y suaves reforzadas bajo Silas el Joyero y Milo el Aprendiz
  { id: 'silas', pos: [-8.5, 0.016, -0.5], scale: [2.45, 1.5, 1] },
  { id: 'milo', pos: [8.5, 0.016, -2.5], scale: [2.45, 1.5, 1] },
];

export function ShopInterior({
  playerName,
  onExitShop,
  onOpenStoreCatalog,
  isModalActive = false,
  activeDialogue,
  setActiveDialogue,
}: ShopInteriorProps) {
  const isInputBlocked = Boolean(isModalActive || activeDialogue);
  const floorMode = useFloorRenderMode();
  const shopFloorSpriteTex = useMemo(() => getShopFloorSpriteTexture(), []);
  const shopCarpetSpriteTex = useMemo(() => getCarpetSpriteTexture('#4c1d95', '#f59e0b'), []);

  const manaDustPointsRef = useRef<THREE.Points>(null);
  const leftLanternLightRef = useRef<THREE.PointLight>(null);
  const rightLanternLightRef = useRef<THREE.PointLight>(null);
  const counterCandleFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const counterCandleHaloRefs = useRef<Array<THREE.Sprite | null>>([]);
  const columnLanternFlameRefs = useRef<Array<THREE.Sprite | null>>([]);
  const columnLanternHaloRefs = useRef<Array<THREE.Sprite | null>>([]);
  const playerContactShadowRef = useRef<THREE.Mesh>(null);
  const particleAccumRef = useRef(0);
  const timerRef = useSceneTimer();
  const isMobile = isMobileOptimizationTarget();

  // Texturas procedurales cacheadas compartidas
  const textures = useMemo(
    () => ({
      stoneWall: getWorkshopStoneWallTexture(),
      woodPlank: getWorkshopWoodPlankTexture(),
      purpleBanner: getShopPurpleBannerTexture(),
      parchment: getAgedParchmentTexture(),
      stoneBump: getStoneGrainBumpMap(),
      metalRough: getBrushedMetalRoughnessMap(),
      contactShadow: getContactShadowTexture(),
      flameLantern: getOrganicFlameTexture('lantern'),
      amberHalo: getSoftRadialHaloTexture('#ffa244'),
      warmSpill: getWarmLightGlowTexture('#ff9c42'),
      cyanHalo: getSoftRadialHaloTexture('#5cc9e8'),
      dustMote: getSoftRadialHaloTexture('#d8b4fe'),
    }),
    []
  );

  // Materiales locales (liberados al salir sin tocar texturas globales cacheadas)
  const mats = useMemo(
    () => ({
      floorSprite: new THREE.MeshStandardMaterial({
        color: '#cec3da',
        map: shopFloorSpriteTex,
        bumpMap: textures.stoneBump,
        bumpScale: 0.055,
        roughness: 0.62,
        metalness: 0.14,
      }),
      floorFallback: new THREE.MeshStandardMaterial({
        color: '#201334',
        roughness: 0.56,
        metalness: 0.18,
      }),
      carpetSprite: new THREE.MeshStandardMaterial({
        color: '#e6dcef',
        map: shopCarpetSpriteTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.84,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      wallStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.09,
        color: '#b4a5c2',
        roughness: 0.9,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      wallWoodDado: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#8b645c',
        roughness: 0.84,
        side: THREE.DoubleSide,
      }),
      darkOak: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#765346',
        roughness: 0.84,
        metalness: 0.05,
      }),
      counterOak: new THREE.MeshStandardMaterial({
        map: textures.woodPlank,
        color: '#885b42',
        roughness: 0.78,
        metalness: 0.06,
      }),
      columnStone: new THREE.MeshStandardMaterial({
        map: textures.stoneWall,
        bumpMap: textures.stoneBump,
        bumpScale: 0.09,
        color: '#a697b5',
        roughness: 0.87,
        metalness: 0.06,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#32343d',
        roughnessMap: textures.metalRough,
        roughness: 0.52,
        metalness: 0.62,
      }),
      brassGold: new THREE.MeshStandardMaterial({
        color: '#c9932f',
        roughness: 0.34,
        metalness: 0.76,
      }),
      coinGold: new THREE.MeshStandardMaterial({
        color: '#e0aa3a',
        roughness: 0.24,
        metalness: 0.88,
      }),
      velvetPurple: new THREE.MeshStandardMaterial({
        color: '#461b6e',
        roughness: 0.88,
        metalness: 0.06,
      }),
      purpleBanner: new THREE.MeshStandardMaterial({
        map: textures.purpleBanner,
        color: '#f7f0ff',
        emissive: '#220f38',
        emissiveIntensity: 0.22,
        alphaTest: 0.45,
        roughness: 0.82,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
      parchment: new THREE.MeshStandardMaterial({
        map: textures.parchment,
        color: '#d4c3a3',
        roughness: 0.92,
      }),
      tomeCover: new THREE.MeshStandardMaterial({
        color: '#4e1d2f',
        roughness: 0.78,
      }),
      tomePages: new THREE.MeshStandardMaterial({
        color: '#cbb68e',
        roughness: 0.92,
      }),
      bookLeatherRed: new THREE.MeshStandardMaterial({
        color: '#5b2832',
        roughness: 0.82,
      }),
      bookLeatherNavy: new THREE.MeshStandardMaterial({
        color: '#2b2d52',
        roughness: 0.82,
      }),
      bookLeatherBrown: new THREE.MeshStandardMaterial({
        color: '#523828',
        roughness: 0.85,
      }),
      bookLeatherGreen: new THREE.MeshStandardMaterial({
        color: '#26423a',
        roughness: 0.84,
      }),
      // Frascos y gemas con colores naturales desaturados (cero emisión neón plana)
      potionTeal: new THREE.MeshStandardMaterial({
        color: '#3f7b8a',
        emissive: '#0e303c',
        emissiveIntensity: 0.18,
        roughness: 0.24,
        metalness: 0.22,
      }),
      potionAmethyst: new THREE.MeshStandardMaterial({
        color: '#7a5296',
        emissive: '#28133b',
        emissiveIntensity: 0.18,
        roughness: 0.24,
        metalness: 0.22,
      }),
      potionEmerald: new THREE.MeshStandardMaterial({
        color: '#3f7861',
        emissive: '#0f2f23',
        emissiveIntensity: 0.16,
        roughness: 0.26,
        metalness: 0.2,
      }),
      potionAmber: new THREE.MeshStandardMaterial({
        color: '#a87033',
        emissive: '#3a2009',
        emissiveIntensity: 0.16,
        roughness: 0.24,
        metalness: 0.22,
      }),
      potionRuby: new THREE.MeshStandardMaterial({
        color: '#913e54',
        emissive: '#300f1a',
        emissiveIntensity: 0.16,
        roughness: 0.25,
        metalness: 0.22,
      }),
      gemSapphireDisplay: new THREE.MeshStandardMaterial({
        color: '#4ea3c4',
        emissive: '#145873',
        emissiveIntensity: 0.32,
        roughness: 0.18,
        metalness: 0.32,
      }),
      gemAmberDisplay: new THREE.MeshStandardMaterial({
        color: '#c98e3b',
        emissive: '#6e4212',
        emissiveIntensity: 0.28,
        roughness: 0.2,
        metalness: 0.32,
      }),
      windowGlassCyan: new THREE.MeshStandardMaterial({
        color: '#345873',
        emissive: '#16354d',
        emissiveIntensity: 0.48,
        roughness: 0.3,
        metalness: 0.18,
      }),
      windowGlassAmber: new THREE.MeshStandardMaterial({
        color: '#6b4d2b',
        emissive: '#452b12',
        emissiveIntensity: 0.42,
        roughness: 0.3,
        metalness: 0.18,
      }),
      candleWax: new THREE.MeshStandardMaterial({
        color: '#eadac0',
        emissive: '#d97706',
        emissiveIntensity: 0.22,
        roughness: 0.78,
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
      characterContactShadow: new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        color: '#030106',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      warmFloorSpill: new THREE.MeshBasicMaterial({
        map: textures.warmSpill,
        color: '#ffa452',
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      lanternFlame: new THREE.SpriteMaterial({
        map: textures.flameLantern,
        color: '#ffc670',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      lanternHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#ffa248',
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      sapphireHalo: new THREE.SpriteMaterial({
        map: textures.cyanHalo,
        color: '#60c5e8',
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      amberGemHalo: new THREE.SpriteMaterial({
        map: textures.amberHalo,
        color: '#f5b041',
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      manaDustMat: new THREE.PointsMaterial({
        map: textures.dustMote,
        size: 0.24,
        color: '#d8b4fe',
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    }),
    [textures, shopFloorSpriteTex, shopCarpetSpriteTex]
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

  // Polvo suave arcano en suspensión (conteo bajo para cuidar FPS)
  const manaDustData = useMemo(() => {
    const count = isMobile ? 14 : 28;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = Math.random() * 7.6 + 0.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 19 - 1.5;
      speeds[i] = 0.14 + Math.random() * 0.24;
    }
    return { positions, speeds, count };
  }, [isMobile]);

  const shopNpcs = [
    {
      id: 'merchant_solomon',
      name: 'Solomon el Mercader',
      title: 'Maestro de Dados y Reliquias',
      role: 'MERCHANT' as const,
      pos: [0, 0, -6.5] as [number, number, number],
      color: '#c084fc',
      dialogue:
        '¡Bienvenido a mi Gran Bazar Arcano, ' +
        playerName +
        '! Frascos de maná destilado, dados tallados en meteorito astral y tomos de encantamiento descansan en mis vitrinas. ¿Examinamos el Catálogo de Compra o buscas una tasación oficial?',
      hasCatalogAction: true,
      portraits: getInteriorNpcPortraitUrls({
        id: 'merchant_solomon',
        name: 'Solomon el Mercader',
        extraTokens: ['solomon', 'mercader', 'solomon_mercader'],
      }),
    },
    {
      id: 'gem_collector_silas',
      name: 'Silas el Joyero',
      title: 'Tasador de Orbes Legendarios',
      role: 'CITIZEN' as const,
      pos: [-8.5, 0, -0.5] as [number, number, number],
      color: '#38bdf8',
      dialogue:
        'Los orbes con ranura en dados épicos multiplican tus estadísticas de ataque y resistencia. Si encuentras un Orbe Cósmico o de Fuego, no dudes en engarzarlo en tu mejor dado en el taller.',
      portraits: getInteriorNpcPortraitUrls({
        id: 'gem_collector_silas',
        name: 'Silas el Joyero',
        extraTokens: ['silas_joyero', 'silas_el_joyero', 'silas'],
      }),
    },
    {
      id: 'apprentice_milo',
      name: 'Milo el Aprendiz',
      title: 'Guardián del Almacén',
      role: 'CITIZEN' as const,
      pos: [8.5, 0, -2.5] as [number, number, number],
      color: '#34d399',
      dialogue:
        '¡Cuidado con tocar los frascos de extracto de relámpago! Si se rompen desatan chispas en arco voltaico. El maestro Solomon renueva las provisiones con cada victoria en el torneo.',
      portraits: getInteriorNpcPortraitUrls({
        id: 'apprentice_milo',
        name: 'Milo el Aprendiz',
        extraTokens: ['milo', 'milo_aprendiz', 'milo_el_aprendiz', 'aprendiz_milo'],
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
    initialPosition: [0, 0, 6.5],
    speed: 9.2,
    bounds: { minX: -13.0, maxX: 13.0, minZ: -9.5, maxZ: 12.5 },
    footstepSound: 'stone',
    isInputBlocked,
    cameraConfig: {
      xFactor: 0.45,
      y: 9.2,
      zOffset: 10.0,
      lookAtXFactor: 0.35,
      lookAtY: 1.3,
      lookAtZOffset: -3.6,
    },
    exitZone: { minZ: 11.5, maxAbsX: 3.5, onExit: onExitShop },
    interactables: shopNpcs.map((npc) => ({
      id: npc.id,
      x: npc.pos[0],
      z: npc.pos[2],
      radius: 3.5,
    })),
    obstacles: [
      // Mostrador recto de madera frente a Solomon (retornos laterales incluidos)
      { type: 'aabb', minX: -4.85, maxX: 4.85, minZ: -7.1, maxZ: -4.2 },
      // Estanterías laterales izquierda y derecha
      { type: 'aabb', minX: -13.1, maxX: -11.3, minZ: -4.15, maxZ: 1.15 },
      { type: 'aabb', minX: 11.3, maxX: 13.1, minZ: -4.15, maxZ: 1.15 },
      // Pedestales con gemas apoyadas ([ ±8.5, 0, 1.5 ])
      { type: 'circle', x: -8.5, z: 1.5, radius: 1.05 },
      { type: 'circle', x: 8.5, z: 1.5, radius: 1.05 },
      // Cofres decorativos de las esquinas traseras
      { type: 'aabb', minX: -11.7, maxX: -9.8, minZ: -8.6, maxZ: -7.0 },
      { type: 'aabb', minX: 9.8, maxX: 11.7, minZ: -8.6, maxZ: -7.0 },
    ],
  });

  useFrame((_, delta) => {
    // Mantener la sombra elíptica reforzada del caballero siempre centrada bajo sus pies
    if (playerContactShadowRef.current && playerRef.current) {
      playerContactShadowRef.current.position.set(
        playerRef.current.position.x,
        0.017,
        playerRef.current.position.z
      );
    }

    if (isInputBlocked) return;
    const clampedDelta = Math.min(delta, 0.05);
    const t = timerRef.current?.update(clampedDelta) ?? 0;

    // Parpadeo cálido y sutil de las farolas de columna y velas del mostrador
    if (leftLanternLightRef.current) {
      const fl = 1 + Math.sin(t * 5.8 + 0.5) * 0.06 + Math.cos(t * 10.4) * 0.025;
      leftLanternLightRef.current.intensity = 40 * fl;
    }
    if (rightLanternLightRef.current) {
      const fr = 1 + Math.sin(t * 6.2 + 2.1) * 0.06 + Math.cos(t * 9.9) * 0.025;
      rightLanternLightRef.current.intensity = 40 * fr;
    }
    for (let i = 0; i < 2; i++) {
      const cf = counterCandleFlameRefs.current[i];
      const ch = counterCandleHaloRefs.current[i];
      const p = 1 + Math.sin(t * 7.6 + i * 2.3) * 0.09 + Math.cos(t * 12.1 + i) * 0.03;
      if (cf) cf.scale.set(0.24, 0.34 * p, 1);
      if (ch) ch.scale.set(1.28 * (0.94 + p * 0.06), 1.28 * (0.94 + p * 0.06), 1);
    }
    for (let i = 0; i < SHOP_COLUMN_SPECS.length; i++) {
      const lf = columnLanternFlameRefs.current[i];
      const lh = columnLanternHaloRefs.current[i];
      const isOuter = Boolean(SHOP_COLUMN_SPECS[i].isOuter);
      const p = 1 + Math.sin(t * 6.9 + i * 1.7) * 0.08 + Math.cos(t * 11.2 + i) * 0.03;
      if (lf) lf.scale.set(isOuter ? 0.38 : 0.44, (isOuter ? 0.52 : 0.58) * p, 1);
      if (lh) {
        const baseS = isOuter ? 2.6 : 2.95;
        lh.scale.set(baseS * (0.94 + p * 0.06), baseS * (0.94 + p * 0.06), 1);
      }
    }

    // Polvo de maná suave flotando (throttled ~20 Hz en móvil)
    if (manaDustPointsRef.current) {
      let particleDelta = clampedDelta;
      if (isMobile) {
        particleAccumRef.current += clampedDelta;
        if (particleAccumRef.current < 1 / 20) return;
        particleDelta = particleAccumRef.current;
        particleAccumRef.current = 0;
      }
      const posAttr = manaDustPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < manaDustData.count; i++) {
        let y = arr[i * 3 + 1];
        y += manaDustData.speeds[i] * particleDelta * 0.65;
        if (y > 8.2) {
          y = 0.5;
          arr[i * 3 + 0] = (Math.random() - 0.5) * 22;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 19 - 1.5;
        }
        arr[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;
    }
  });

  const shellNpcs: InteriorNpcItem[] = shopNpcs.map((npc) => ({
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
      if (npc.hasCatalogAction) {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: '🛒 Abrir Catálogo',
          avatarImgUrl: npc.portraits?.[0],
          candidateAvatarUrls: npc.portraits,
          action: () => {
            setActiveDialogue(null);
            onOpenStoreCatalog();
          },
        });
      } else {
        setActiveDialogue({
          speaker: npc.name,
          role: npc.title,
          text: npc.dialogue,
          actionText: 'Entendido, gracias',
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
      initialPlayerPos={[0, 0, 6.5]}
      isPlayerWalking={isPlayerWalking}
      nearestInteractable={nearestInteractable}
      exitConfig={{
        position: [0, 1.8, 11.8],
        distanceFactor: 18,
        label: 'SALIR A LA CIUDAD',
        visible: !isInputBlocked,
        onExit: onExitShop,
      }}
      npcs={shellNpcs}
      showNpcs={!isModalActive}
      showNpcLabels={!isInputBlocked}
      npcLabelDistanceFactor={18}
      npcTheme="purple"
      disableNpcClicks={Boolean(activeDialogue)}
      isInteractBlocked={isInputBlocked}
      onNpcPositionChange={updateInteractablePosition}
      onNpcPositionClear={clearInteractablePosition}
    >
      {/* 1. ATMÓSFERA MORADA/DORADA ACOGEDORA (SIN FONDO NEGRO PLANO) */}
      <color attach="background" args={['#1a1026']} />
      <fog attach="fog" args={['#1d1229', 30, 58]} />

      {/* Luz ambiental cálida suave para destacar estandartes morados, estanterías laterales y silueta de Solomon */}
      <ambientLight intensity={2.05} color="#9c7890" />
      <hemisphereLight args={['#c8a0b4', '#382538', 1.3]} />
      <directionalLight position={[5, 19, 11]} intensity={2.0} color="#ffe6c8" />

      {/* Iluminación cálida suave sobre el mostrador y farolas del fondo (bañando estandartes y estanterías laterales) */}
      <pointLight position={[0, 4.8, -5.8]} intensity={44} color="#ffc27d" distance={26} decay={1.35} />
      <pointLight
        ref={leftLanternLightRef}
        position={[-5.4, 4.6, -9.0]}
        intensity={40}
        color="#ffb05a"
        distance={28}
        decay={1.25}
      />
      <pointLight
        ref={rightLanternLightRef}
        position={[5.4, 4.6, -9.0]}
        intensity={40}
        color="#ffb05a"
        distance={28}
        decay={1.25}
      />
      {!isMobile && (
        <pointLight
          position={[-8.5, 2.8, 1.5]}
          intensity={12}
          color="#67c7e8"
          distance={13}
          decay={1.6}
        />
      )}

      {/* Polvo suave arcano en suspensión */}
      <points ref={manaDustPointsRef} material={mats.manaDustMat}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[manaDustData.positions, 3]}
          />
        </bufferGeometry>
      </points>

      {/* ========================================================
          SUELO DE MÁRMOL OSCURO, ALFOMBRA MORADA (TERMINA ANTES DEL MOSTRADOR) Y DETALLE PLANO
         ======================================================== */}
      <mesh
        geometry={shopGeos.floorSlab}
        material={floorMode === 'SPRITES' ? mats.floorSprite : mats.floorFallback}
        position={[0, -0.21, 0]}
        receiveShadow={!isMobile}
        onPointerDown={(e) => {
          if (isInputBlocked) return;
          e.stopPropagation();
          setMoveTarget(e.point.x, e.point.z);
        }}
      />

      {/* Alfombra morada con bordes dorados: empieza en Z = -4.35 (delante del mostrador) y queda DEBAJO de las sombras de los personajes (y = 0.019) */}
      <mesh
        geometry={shopGeos.velvetCarpet}
        material={mats.carpetSprite}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.01, 3.85]}
        renderOrder={1}
        raycast={NOOP_RAYCAST}
      />

      {/* Derrames cálidos muy sutiles de luz frente al mostrador */}
      <mesh
        geometry={shopGeos.quadPlane}
        material={mats.warmFloorSpill}
        position={[0, 0.012, -3.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[10.5, 5.2, 1]}
        renderOrder={2}
        raycast={NOOP_RAYCAST}
      />

      {/* ========================================================
          PAREDES CURVAS DE MADERA OSCURA Y PIEDRA MEDIEVAL, ARCOS Y TELA MORADA/DORADA
         ======================================================== */}
      {/* Zócalo inferior de madera (Y = 0..2.9) y pared superior de piedra medieval (Y = 2.9..11.7) */}
      <mesh
        geometry={shopGeos.rotundaLowerWoodDado}
        material={mats.wallWoodDado}
        position={[0, 1.45, 0]}
      />
      <mesh
        geometry={shopGeos.rotundaUpperStoneWall}
        material={mats.wallStone}
        position={[0, 7.3, 0]}
      />
      {/* Moldura de división madera/piedra y cornisa superior (alineadas hacia -Z) */}
      <mesh
        geometry={shopGeos.rotundaDadoRail}
        material={mats.darkOak}
        position={[0, 2.9, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={shopGeos.rotundaCornice}
        material={mats.brassGold}
        position={[0, 11.1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      {/* Pilastras y arcos de piedra/madera recorriendo la pared curva */}
      <mesh geometry={shopGeos.wallArcade} material={mats.darkOak} />
      <mesh
        geometry={shopGeos.centralBackArch}
        material={mats.columnStone}
        position={[0, 0, -11.4]}
      />

      {/* Techo de roble oscuro y vigas macizas */}
      <mesh
        geometry={shopGeos.ceilingDeck}
        material={mats.darkOak}
        position={[0, 11.6, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh geometry={shopGeos.timberLongBeam} material={mats.darkOak} position={[0, 11.1, 0]} />
      <mesh geometry={shopGeos.timberLongBeam} material={mats.darkOak} position={[-6.0, 11.1, 0]} />
      <mesh geometry={shopGeos.timberLongBeam} material={mats.darkOak} position={[6.0, 11.1, 0]} />
      <mesh geometry={shopGeos.timberCrossBeam} material={mats.darkOak} position={[0, 10.8, -4.0]} />
      <mesh geometry={shopGeos.timberCrossBeam} material={mats.darkOak} position={[0, 10.8, 4.0]} />

      {/* Colgantes de tela morada y dorada sobre las paredes curvas */}
      {SHOP_WALL_DRAPES.map((drape, idx) => (
        <group key={`shop_drape_${idx}`} position={drape.pos} rotation={[0, drape.rotY, 0]}>
          <mesh geometry={shopGeos.drapeRodIron} material={mats.brassGold} />
          <mesh
            geometry={shopGeos.drapeCloth}
            material={mats.purpleBanner}
            position={[0, -2.35, 0.04]}
          />
        </group>
      ))}

      {/* Ventanas arqueadas de vidrio emplomado discretas (sin emisión neón) */}
      {[-9.5, 9.5].map((wx, wIdx) => (
        <group key={`shop_win_${wIdx}`} position={[wx, 5.2, -10.8]} rotation={[0, wIdx === 0 ? 0.35 : -0.35, 0]}>
          <mesh geometry={shopGeos.windowFrame} material={mats.forgedIron} />
          <mesh
            geometry={shopGeos.windowGlass}
            material={wIdx === 0 ? mats.windowGlassCyan : mats.windowGlassAmber}
            position={[0, 0, 0.09]}
          />
        </group>
      ))}

      {/* Columnas de piedra/madera texturizadas (sin brillo morado plano) + 4 farolas/apliques cálidos */}
      {SHOP_COLUMN_SPECS.map((col, idx) => (
        <group key={`shop_col_${idx}`} position={col.pos}>
          <mesh geometry={shopGeos.columnStoneBody} material={mats.columnStone} />
          <mesh geometry={shopGeos.columnTrimBands} material={mats.darkOak} />
          {col.hasLantern && (
            <group position={[0, col.isOuter ? 4.4 : 4.15, 0.44]} rotation={[0, col.lanternRotY ?? 0, 0]}>
              <mesh geometry={shopGeos.wallLanternBracket} material={mats.forgedIron} />
              <sprite
                ref={(el) => {
                  columnLanternHaloRefs.current[idx] = el;
                }}
                material={mats.lanternHalo}
                position={[0, -0.09, 0.46]}
                scale={col.isOuter ? [2.6, 2.6, 1] : [2.95, 2.95, 1]}
                renderOrder={4}
                raycast={NOOP_RAYCAST}
              />
              <sprite
                ref={(el) => {
                  columnLanternFlameRefs.current[idx] = el;
                }}
                material={mats.lanternFlame}
                position={[0, -0.07, 0.46]}
                scale={col.isOuter ? [0.38, 0.52, 1] : [0.44, 0.58, 1]}
                renderOrder={5}
                raycast={NOOP_RAYCAST}
              />
            </group>
          )}
        </group>
      ))}

      {/* Cofres ornamentados en las esquinas traseras */}
      <group position={[-10.8, 0, -7.8]} rotation={[0, 0.45, 0]}>
        <mesh geometry={shopGeos.chestWoodGeo} material={mats.darkOak} />
        <mesh geometry={shopGeos.chestBrassStrapsGeo} material={mats.brassGold} />
      </group>
      <group position={[10.8, 0, -7.8]} rotation={[0, -0.45, 0]}>
        <mesh geometry={shopGeos.chestWoodGeo} material={mats.darkOak} />
        <mesh geometry={shopGeos.chestBrassStrapsGeo} material={mats.brassGold} />
      </group>

      {/* ========================================================
          MOSTRADOR DE MADERA DECORADO DE SOLOMON (CUERPO SUPERIOR LIMPIO DETRÁS)
         ======================================================== */}
      <group position={[0, 0, -4.95]}>
        <mesh
          geometry={shopGeos.counterWoodBody}
          material={mats.counterOak}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh geometry={shopGeos.counterVelvetFront} material={mats.velvetPurple} />
        <mesh geometry={shopGeos.counterBrassTrim} material={mats.brassGold} />

        {/* Balanza de latón con dos platillos (descansando en Y = 1.08) */}
        <group position={[-2.05, 1.08, 0.08]}>
          <mesh geometry={shopGeos.balanceScaleBrass} material={mats.brassGold} />
        </group>

        {/* Pequeñas monedas de oro apiladas */}
        <mesh
          geometry={shopGeos.coinStacksGeo}
          material={mats.coinGold}
          position={[-0.98, 1.08, 0.16]}
        />
        <mesh
          geometry={shopGeos.coinStacksGeo}
          material={mats.coinGold}
          position={[1.75, 1.08, 0.12]}
          rotation={[0, 1.1, 0]}
        />

        {/* Pergaminos envejecidos sobre la barra */}
        <mesh
          geometry={shopGeos.counterScrollsGeo}
          material={mats.parchment}
          position={[2.45, 1.08, 0.04]}
        />

        {/* Tomo de encantamientos abierto sobre el paño morado central */}
        <group position={[0.18, 1.12, 0.08]} rotation={[-0.08, -0.05, 0]}>
          <mesh geometry={shopGeos.openTomeCover} material={mats.tomeCover} />
          <mesh geometry={shopGeos.openTomePages} material={mats.tomePages} position={[0, 0.03, 0]} />
        </group>

        {/* Dos velas suaves en los extremos del mostrador */}
        {([-3.65, 3.65] as const).map((cx, cIdx) => (
          <group key={`counter_candle_${cIdx}`} position={[cx, 1.08, 0.14]}>
            <mesh geometry={shopGeos.candleHolder} material={mats.brassGold} position={[0, 0.025, 0]} />
            <mesh geometry={shopGeos.candleWax} material={mats.candleWax} position={[0, 0.21, 0]} />
            <sprite
              ref={(el) => {
                counterCandleHaloRefs.current[cIdx] = el;
              }}
              material={mats.lanternHalo}
              position={[0, 0.44, 0]}
              scale={[1.28, 1.28, 1]}
              renderOrder={4}
              raycast={NOOP_RAYCAST}
            />
            <sprite
              ref={(el) => {
                counterCandleFlameRefs.current[cIdx] = el;
              }}
              material={mats.lanternFlame}
              position={[0, 0.44, 0]}
              scale={[0.24, 0.34, 1]}
              renderOrder={5}
              raycast={NOOP_RAYCAST}
            />
          </group>
        ))}
      </group>

      {/* ========================================================
          ESTANTERÍAS LATERALES (POCIONES, LIBROS Y GEMAS CON REFLEJOS NATURALES)
         ======================================================== */}
      {/* Estante Lateral Izquierdo (Oeste) */}
      <group position={[-12.2, 0, -1.5]} rotation={[0, Math.PI / 2, 0]}>
        <mesh geometry={shopGeos.bookcaseWood} material={mats.darkOak} />
        {[1.22, 2.47, 3.72].map((sy, sIdx) => (
          <group key={`shelf_l_${sIdx}`} position={[0, sy, 0.02]}>
            {/* Frascos redondeados y cónicos en tonos apagados con leve reflejo vítreo */}
            <mesh geometry={shopGeos.potionRound} material={mats.potionTeal} position={[-1.72, 0, 0.08]} />
            <mesh geometry={shopGeos.potionTall} material={mats.potionAmethyst} position={[-1.26, 0, -0.05]} />
            <mesh geometry={shopGeos.potionFlask} material={mats.potionEmerald} position={[-0.82, 0, 0.06]} />
            <mesh geometry={shopGeos.potionRound} material={mats.potionAmber} position={[-0.38, 0, 0.0]} />
            {/* Tomos encuadernados en cuero (verticales y apilados) */}
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherRed} position={[0.42, 0.31, 0.0]} rotation={[0, 0.04, 0.08]} />
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherNavy} position={[0.68, 0.31, 0.02]} />
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherBrown} position={[0.92, 0.31, -0.02]} />
            <mesh geometry={shopGeos.bookFlatGeo} material={mats.bookLeatherGreen} position={[1.66, 0.075, 0.04]} rotation={[0, 0.12, 0]} />
            <mesh geometry={shopGeos.bookFlatGeo} material={mats.bookLeatherRed} position={[1.66, 0.225, 0.02]} rotation={[0, -0.08, 0]} />
            {/* Pequeña gema facetada apoyada sobre los libros/balda */}
            <mesh
              geometry={shopGeos.shelfGemGeo}
              material={sIdx === 1 ? mats.gemSapphireDisplay : mats.potionAmethyst}
              position={[1.68, 0.3, 0.03]}
            />
          </group>
        ))}
      </group>

      {/* Estante Lateral Derecho (Este) */}
      <group position={[12.2, 0, -1.5]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={shopGeos.bookcaseWood} material={mats.darkOak} />
        {[1.22, 2.47, 3.72].map((sy, sIdx) => (
          <group key={`shelf_r_${sIdx}`} position={[0, sy, 0.02]}>
            <mesh geometry={shopGeos.potionTall} material={mats.potionAmber} position={[-1.72, 0, 0.05]} />
            <mesh geometry={shopGeos.potionRound} material={mats.potionRuby} position={[-1.24, 0, -0.04]} />
            <mesh geometry={shopGeos.potionFlask} material={mats.potionAmethyst} position={[-0.78, 0, 0.08]} />
            <mesh
              geometry={shopGeos.shelfGemGeo}
              material={sIdx === 1 ? mats.gemAmberDisplay : mats.potionTeal}
              position={[-0.36, 0, 0.04]}
            />
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherNavy} position={[0.45, 0.31, 0.02]} />
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherGreen} position={[0.7, 0.31, -0.02]} rotation={[0, 0, -0.06]} />
            <mesh geometry={shopGeos.bookGeo} material={mats.bookLeatherRed} position={[0.98, 0.31, 0.0]} />
            <mesh geometry={shopGeos.potionRound} material={mats.potionTeal} position={[1.5, 0, 0.06]} />
            <mesh geometry={shopGeos.potionTall} material={mats.potionEmerald} position={[1.92, 0, -0.04]} />
          </group>
        ))}
      </group>

      {/* ========================================================
          PEDESTALES JUNTO A SILAS Y MILO (GEMAS APOYADAS SOBRE COJINES, SIN FLOTAR)
         ======================================================== */}
      <group position={[-8.5, 0, 1.5]}>
        <mesh geometry={shopGeos.pedestalStoneGeo} material={mats.columnStone} />
        <mesh geometry={shopGeos.pedestalGoldRingGeo} material={mats.brassGold} />
        <mesh geometry={shopGeos.pedestalCushionGeo} material={mats.velvetPurple} />
        <mesh geometry={shopGeos.pedestalGemClusterGeo} material={mats.gemSapphireDisplay} />
        <sprite
          material={mats.sapphireHalo}
          position={[0, 1.62, 0]}
          scale={[1.7, 1.7, 1]}
          renderOrder={4}
          raycast={NOOP_RAYCAST}
        />
      </group>

      <group position={[8.5, 0, 1.5]}>
        <mesh geometry={shopGeos.pedestalStoneGeo} material={mats.columnStone} />
        <mesh geometry={shopGeos.pedestalGoldRingGeo} material={mats.brassGold} />
        <mesh geometry={shopGeos.pedestalCushionGeo} material={mats.velvetPurple} />
        <mesh geometry={shopGeos.pedestalGemClusterGeo} material={mats.gemAmberDisplay} />
        <sprite
          material={mats.amberGemHalo}
          position={[0, 1.62, 0]}
          scale={[1.7, 1.7, 1]}
          renderOrder={4}
          raycast={NOOP_RAYCAST}
        />
      </group>

      {/* Sombras de contacto suaves bajo mostrador, estanterías, pedestales y cofres (por debajo de las sombras de personajes en Y = 0.019) */}
      {SHOP_PROP_SHADOWS.map((sh, idx) => (
        <mesh
          key={`shop_prop_shadow_${idx}`}
          geometry={shopGeos.quadPlane}
          material={mats.contactShadow}
          position={sh.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={sh.scale}
          renderOrder={3}
          raycast={NOOP_RAYCAST}
        />
      ))}

      {/* Sombras elípticas oscuras reforzadas suavemente bajo Silas el Joyero, Milo el Aprendiz y el caballero */}
      {SHOP_NPC_REINFORCED_SHADOWS.map((sh) => (
        <mesh
          key={`shop_npc_shadow_${sh.id}`}
          geometry={shopGeos.quadPlane}
          material={mats.characterContactShadow}
          position={sh.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={sh.scale}
          renderOrder={3}
          raycast={NOOP_RAYCAST}
        />
      ))}
      <mesh
        ref={playerContactShadowRef}
        geometry={shopGeos.quadPlane}
        material={mats.characterContactShadow}
        position={[0, 0.017, 6.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[2.65, 1.62, 1]}
        renderOrder={3}
        raycast={NOOP_RAYCAST}
      />
    </InteriorShell>
  );
}
