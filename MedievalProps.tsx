import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  getMeshMaterials,
  isMeshObject,
  markAsSharedAsset,
  markGeometryAsShared,
  markMaterialAsShared,
  MaterialWithTextures,
} from './ThreeSceneCleanup';
import { MAIN_CDN, MAIN_RAW } from './assetSources';
import { createSharedGlbAssetLoader, useSharedGlbAsset } from './gltfLoaderSingleton';
import { isMobileOptimizationTarget } from './glbRuntimeOptimizer';
import { InstancedGlbGroup, InstancedTransformItem, mergeStaticGeometries } from './InstancedGlbGroup';
import {
  getFoliageCanopyTexture,
  getOakBarkTexture,
  getSubtleWeatheringGrainTexture,
} from './cityTextures';

/**
 * Crea una copa foliar orgánica con desplazamiento radial sutil para evitar
 * dodecaedros geométricos uniformes en los árboles del fondo.
 */
function createOrganicCanopyGeometry(
  radius: number,
  detail: number,
  seed: number
): THREE.BufferGeometry {
  const geom = new THREE.DodecahedronGeometry(radius, detail);
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const ripple =
      1 +
      Math.sin(nx * 4.2 + seed) * 0.08 +
      Math.cos(ny * 3.7 - seed * 1.3) * 0.07 +
      Math.sin(nz * 4.5 + seed * 0.7) * 0.08;
    // Achatar ligeramente la parte inferior de cada racimo foliar para mayor volumen natural
    const ySquash = ny < 0 ? 0.86 : 1.04;
    pos.setXYZ(i, x * ripple, y * ripple * ySquash, z * ripple);
  }
  geom.computeVertexNormals();
  return markGeometryAsShared(geom);
}

// ========================================================
// GEOMETRÍAS Y MATERIALES COMPARTIDOS PARA PROPS Y ÁRBOLES
// ========================================================
const propGeos = {
  planterPot: markGeometryAsShared(new THREE.CylinderGeometry(0.55, 0.38, 0.9, 10)),
  planterRim: markGeometryAsShared(new THREE.CylinderGeometry(0.62, 0.55, 0.12, 10)),
  planterSoil: markGeometryAsShared(new THREE.CircleGeometry(0.5, 12)),
  planterFoliageMain: markGeometryAsShared(new THREE.DodecahedronGeometry(0.65, 1)),
  planterFoliageTop: markGeometryAsShared(new THREE.DodecahedronGeometry(0.55, 1)),
  planterFlower: markGeometryAsShared(new THREE.SphereGeometry(0.14, 6, 6)),
  oakTrunk: markGeometryAsShared(new THREE.CylinderGeometry(0.3, 0.55, 4.0, 8)),
  oakRoots: markGeometryAsShared(new THREE.CylinderGeometry(0.65, 0.9, 0.5, 7)),
  oakBranch: markGeometryAsShared(new THREE.CylinderGeometry(0.16, 0.26, 1.8, 6)),
  oakCanopyMain: createOrganicCanopyGeometry(2.05, 1, 1.3),
  oakCanopySide: createOrganicCanopyGeometry(1.75, 1, 3.7),
  oakCanopyTop: createOrganicCanopyGeometry(1.65, 1, 6.1),
  sack: markGeometryAsShared(new THREE.SphereGeometry(0.38, 8, 8)),
};

const propMats = {
  barrelWood: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#8f6545', roughness: 0.88 })),
  barrelIron: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.4 })),
  crateWood: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#a3754e', roughness: 0.9 })),
  crateBrace: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.88 })),
  planterClay: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#7c3f1d', roughness: 0.88 })),
  planterRim: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#9a4d25', roughness: 0.85 })),
  planterSoil: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#2d1b0e', roughness: 0.95 })),
  planterLeafDark: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#2d6a2e', roughness: 0.85, flatShading: true })),
  planterLeafLight: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#3a8a3a', roughness: 0.85, flatShading: true })),
  oakBark: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#8f7259', roughness: 0.94 })),
  oakRoots: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#6b5442', roughness: 0.96 })),
  oakBranch: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#856952', roughness: 0.92 })),
  oakLeafDark: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#2a4d22', roughness: 0.88 })),
  oakLeafLight: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#4d7c38', roughness: 0.85 })),
  sack: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.95 })),
};

const planterFlowerMatCache = new Map<string, THREE.MeshStandardMaterial>();
const oakTintMatCache = new Map<string, THREE.MeshStandardMaterial>();

const OAK_DAY_PALETTE = {
  bark: '#8f7259',
  roots: '#6b5442',
  branch: '#856952',
  leafDark: '#2a4d22',
  leafLight: '#4d7c38',
  leafRoughnessDark: 0.88,
  leafRoughnessLight: 0.85,
};

// Paleta nocturna desaturada y oscura en tono verde-azulado para integrarse con la luna y la niebla
const OAK_NIGHT_PALETTE = {
  bark: '#3f4956',
  roots: '#313945',
  branch: '#3a4451',
  leafDark: '#13252c',
  leafLight: '#213b44',
  leafRoughnessDark: 0.94,
  leafRoughnessLight: 0.92,
};

function applyOakTreeTimeOfDayPalette(timeOfDay: 0 | 1 | 2): void {
  const pal = timeOfDay === 2 ? OAK_NIGHT_PALETTE : OAK_DAY_PALETTE;
  propMats.oakBark.color.set(pal.bark);
  propMats.oakRoots.color.set(pal.roots);
  propMats.oakBranch.color.set(pal.branch);
  propMats.oakLeafDark.color.set(pal.leafDark);
  propMats.oakLeafDark.roughness = pal.leafRoughnessDark;
  propMats.oakLeafLight.color.set(pal.leafLight);
  propMats.oakLeafLight.roughness = pal.leafRoughnessLight;
}

/**
 * Ajusta el color base de la copa de un roble según el horario:
 * - Día / Atardecer: conserva el verde natural original.
 * - Noche: desatura y oscurece hacia un verde-azulado oscuro acorde a la luz lunar y la niebla.
 */
export function resolveOakCanopyColorForTimeOfDay(
  baseColor: THREE.Color,
  timeOfDay: 0 | 1 | 2,
  variationRank = 0.5
): THREE.Color {
  if (timeOfDay !== 2) {
    return baseColor;
  }
  const hsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(hsl);
  const nightHue = THREE.MathUtils.lerp(hsl.h, 0.525, 0.78) + (variationRank - 0.5) * 0.025;
  const nightSat = THREE.MathUtils.clamp(hsl.s * 0.48, 0.2, 0.32);
  const nightLight = THREE.MathUtils.clamp(hsl.l * 0.56, 0.12, 0.18);
  baseColor.setHSL(((nightHue % 1) + 1) % 1, nightSat, nightLight);
  return baseColor;
}

function refreshOakSharedTextures(): void {
  const barkTex = getOakBarkTexture();
  const foliageTex = getFoliageCanopyTexture();

  for (const m of [propMats.oakBark, propMats.oakRoots, propMats.oakBranch]) {
    if (m.map !== barkTex) {
      m.map = barkTex;
      m.needsUpdate = true;
    }
  }
  for (const m of [propMats.oakLeafDark, propMats.oakLeafLight]) {
    if (m.map !== foliageTex) {
      m.map = foliageTex;
      m.needsUpdate = true;
    }
  }
  oakTintMatCache.forEach((m) => {
    if (m.map !== foliageTex) {
      m.map = foliageTex;
      m.needsUpdate = true;
    }
  });
}

function getPlanterFlowerMat(flowerColor: string): THREE.MeshStandardMaterial {
  let mat = planterFlowerMatCache.get(flowerColor);
  if (!mat) {
    mat = markMaterialAsShared(new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.5 }));
    planterFlowerMatCache.set(flowerColor, mat);
  }
  return mat;
}

function getOakTintMat(tint: string): THREE.MeshStandardMaterial {
  const foliageTex = getFoliageCanopyTexture();
  let mat = oakTintMatCache.get(tint);
  if (!mat) {
    mat = markMaterialAsShared(
      new THREE.MeshStandardMaterial({ color: tint, map: foliageTex, roughness: 0.86 })
    );
    oakTintMatCache.set(tint, mat);
  } else if (mat.map !== foliageTex) {
    mat.map = foliageTex;
    mat.needsUpdate = true;
  }
  return mat;
}

// URLs candidatas oficiales del modelo 3D GLB de cajas de provisiones (CDN primero)
const CRATES_GLB_URLS = [
  `${MAIN_CDN}/cajas.glb`,
  `${MAIN_RAW}/cajas.glb`,
];

// URLs candidatas oficiales del modelo 3D GLB de barriles (CDN primero)
const BARREL_GLB_URLS = [
  `${MAIN_CDN}/barrel.glb`,
  `${MAIN_RAW}/barrel.glb`,
];

// URLs candidatas oficiales del modelo 3D GLB de macetas / tiestos (CDN primero)
const POT_GLB_URLS = [
  `${MAIN_CDN}/pot-v1.glb`,
  `${MAIN_RAW}/pot-v1.glb`,
];

function normalizePropGlbScene(
  root: THREE.Group,
  targetSize: number,
  options?: { isPot?: boolean; minDimThreshold?: number }
): THREE.Group {
  const isMobile = isMobileOptimizationTarget();
  root.traverse((child: THREE.Object3D) => {
    if (isMeshObject(child)) {
      child.castShadow = !isMobile;
      child.receiveShadow = !isMobile;
      if (child.geometry) {
        if (typeof child.geometry.computeBoundingBox === 'function') {
          child.geometry.computeBoundingBox();
        }
        if (typeof child.geometry.computeBoundingSphere === 'function') {
          child.geometry.computeBoundingSphere();
        }
      }
      if (child.material) {
        getMeshMaterials(child.material).forEach((rawMat) => {
          const mat = rawMat as MaterialWithTextures;
          mat.depthWrite = true;
          if (options?.isPot) {
            mat.transparent = false;
            mat.opacity = 1.0;
          }
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.needsUpdate = true;
          }
        });
      }
    }
  });

  if (options?.isPot) {
    root.updateMatrixWorld(true);
  }
  const bbox = new THREE.Box3().setFromObject(root);
  const size = bbox.getSize(new THREE.Vector3());
  const center = bbox.getCenter(new THREE.Vector3());

  const maxDim = Math.max(size.x, size.y, size.z);
  const threshold = options?.minDimThreshold ?? 0.05;
  const scale = maxDim > threshold ? targetSize / maxDim : 1.0;

  root.position.set(-center.x * scale, -bbox.min.y * scale, -center.z * scale);
  root.scale.set(scale, scale, scale);

  const wrapper = new THREE.Group();
  wrapper.add(root);
  return markAsSharedAsset(wrapper);
}

const cratesGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  CRATES_GLB_URLS,
  (root) => normalizePropGlbScene(root, 1.3),
  undefined,
  'PROP'
);

const barrelGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  BARREL_GLB_URLS,
  (root) => normalizePropGlbScene(root, 1.25),
  undefined,
  'PROP'
);

const potGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  POT_GLB_URLS,
  (root) => normalizePropGlbScene(root, 0.95, { isPot: true, minDimThreshold: 0.001 }),
  'MedievalProps',
  'PROP'
);

let cachedLowPolyBarrelTemplate: THREE.Group | null = null;
let cachedLowPolyCrateTemplate: THREE.Group | null = null;
let cachedSackTemplate: THREE.Group | null = null;
let cachedClothBoltTemplate: THREE.Group | null = null;
let cachedLowPolyPlanterTemplate: THREE.Group | null = null;
let cachedOakTreeTemplate: THREE.Group | null = null;

function refreshProvisionPropTextures(): void {
  const barkTex = getOakBarkTexture();
  const grainTex = getSubtleWeatheringGrainTexture();
  for (const m of [propMats.barrelWood, propMats.crateWood, propMats.crateBrace]) {
    if (m.map !== barkTex) {
      m.map = barkTex;
      m.needsUpdate = true;
    }
  }
  if (propMats.sack.map !== grainTex) {
    propMats.sack.map = grainTex;
    propMats.sack.needsUpdate = true;
  }
}

function getLowPolyPlanterTemplate(): THREE.Group {
  if (cachedLowPolyPlanterTemplate) return cachedLowPolyPlanterTemplate;
  const group = new THREE.Group();

  const clayGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(0.55, 0.38, 0.9, 10), position: [0, 0.45, 0] },
    { geometry: new THREE.CylinderGeometry(0.62, 0.55, 0.12, 10), position: [0, 0.88, 0] },
  ]);
  group.add(new THREE.Mesh(clayGeo, propMats.planterClay));

  group.add(
    new THREE.Mesh(
      mergeStaticGeometries([
        {
          geometry: new THREE.CircleGeometry(0.5, 12),
          position: [0, 0.86, 0],
          rotation: [-Math.PI / 2, 0, 0],
        },
      ]),
      propMats.planterSoil
    )
  );

  group.add(
    new THREE.Mesh(
      mergeStaticGeometries([
        { geometry: new THREE.DodecahedronGeometry(0.65, 1), position: [0, 1.25, 0] },
        {
          geometry: new THREE.DodecahedronGeometry(0.55, 1),
          position: [0.2, 1.45, 0.1],
          scale: [0.7, 0.7, 0.7],
        },
      ]),
      propMats.planterLeafDark
    )
  );

  const flowersGeo = mergeStaticGeometries([
    { geometry: new THREE.SphereGeometry(0.14, 6, 6), position: [-0.25, 1.6, -0.05] },
    { geometry: new THREE.SphereGeometry(0.14, 6, 6), position: [0.2, 1.6, 0.1] },
    { geometry: new THREE.SphereGeometry(0.14, 6, 6), position: [0, 1.6, 0.25] },
  ]);
  const flowersMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
  );
  const flowersMesh = new THREE.Mesh(flowersGeo, flowersMat);
  flowersMesh.userData.tintSlot = 'flower';
  group.add(flowersMesh);

  cachedLowPolyPlanterTemplate = markAsSharedAsset(group);
  return cachedLowPolyPlanterTemplate;
}

function getOakTreeTemplate(): THREE.Group {
  refreshOakSharedTextures();
  const foliageTex = getFoliageCanopyTexture();

  if (cachedOakTreeTemplate) {
    cachedOakTreeTemplate.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.material) return;
      const mat = child.material as THREE.MeshStandardMaterial;
      if (child.userData?.tintSlot === 'canopy' && mat.map !== foliageTex) {
        mat.map = foliageTex;
        mat.needsUpdate = true;
      }
    });
    return cachedOakTreeTemplate;
  }
  const group = new THREE.Group();

  const barkGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(0.3, 0.58, 4.0, 8), position: [0, 2.0, 0] },
    { geometry: new THREE.CylinderGeometry(0.65, 0.92, 0.55, 7), position: [0, 0.275, 0] },
    {
      geometry: new THREE.CylinderGeometry(0.16, 0.26, 1.85, 6),
      position: [0.52, 3.4, 0.08],
      rotation: [0.06, 0, 0.46],
    },
    {
      geometry: new THREE.CylinderGeometry(0.16, 0.26, 1.8, 6),
      position: [-0.52, 3.3, -0.06],
      rotation: [-0.08, 0, -0.46],
    },
  ]);
  group.add(new THREE.Mesh(barkGeo, propMats.oakBark));

  // Copa media (teñida por instancia con textura foliar moteada para volumen natural)
  const mainCanopyGeo = mergeStaticGeometries(
    [
      { geometry: propGeos.oakCanopyMain, position: [0, 5.25, 0] },
      {
        geometry: propGeos.oakCanopySide,
        position: [0.25, 4.85, 1.15],
        scale: [0.76, 0.72, 0.78],
      },
    ],
    { disposeSourceGeometries: false }
  );
  const mainCanopyMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#f2f7ec',
      map: foliageTex,
      roughness: 0.86,
    })
  );
  const mainCanopyMesh = new THREE.Mesh(mainCanopyGeo, mainCanopyMat);
  mainCanopyMesh.userData.tintSlot = 'canopy';
  group.add(mainCanopyMesh);

  // Racimos inferiores sombreados para profundidad entre ramas
  const sideCanopyGeo = mergeStaticGeometries(
    [
      {
        geometry: propGeos.oakCanopySide,
        position: [-1.45, 4.6, 0.35],
        scale: [0.88, 0.78, 0.88],
      },
      {
        geometry: propGeos.oakCanopySide,
        position: [1.45, 4.7, -0.35],
        scale: [0.84, 0.78, 0.86],
      },
      {
        geometry: propGeos.oakCanopySide,
        position: [-0.25, 4.45, -1.25],
        scale: [0.82, 0.74, 0.84],
      },
    ],
    { disposeSourceGeometries: false }
  );
  group.add(new THREE.Mesh(sideCanopyGeo, propMats.oakLeafDark));

  // Corona superior iluminada por el cielo nublado
  const topCanopyGeo = mergeStaticGeometries(
    [
      {
        geometry: propGeos.oakCanopyTop,
        position: [0.1, 6.55, -0.15],
        scale: [0.88, 0.86, 0.88],
      },
      {
        geometry: propGeos.oakCanopyTop,
        position: [-0.85, 5.95, 0.4],
        scale: [0.64, 0.62, 0.64],
      },
    ],
    { disposeSourceGeometries: false }
  );
  group.add(new THREE.Mesh(topCanopyGeo, propMats.oakLeafLight));

  cachedOakTreeTemplate = markAsSharedAsset(group);
  return cachedOakTreeTemplate;
}

function getLowPolyBarrelTemplate(): THREE.Group {
  refreshProvisionPropTextures();
  if (cachedLowPolyBarrelTemplate) return cachedLowPolyBarrelTemplate;
  const group = new THREE.Group();

  const woodGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(0.42, 0.45, 1.25, 8), position: [0, 0.625, 0] },
    { geometry: new THREE.CylinderGeometry(0.51, 0.51, 0.48, 8), position: [0, 0.625, 0] },
  ]);
  group.add(new THREE.Mesh(woodGeo, propMats.barrelWood));

  const ironGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(0.46, 0.46, 0.08, 8), position: [0, 1.12, 0] },
    { geometry: new THREE.CylinderGeometry(0.52, 0.52, 0.08, 8), position: [0, 0.63, 0] },
    { geometry: new THREE.CylinderGeometry(0.46, 0.46, 0.08, 8), position: [0, 0.14, 0] },
  ]);
  group.add(new THREE.Mesh(ironGeo, propMats.barrelIron));

  cachedLowPolyBarrelTemplate = markAsSharedAsset(group);
  return cachedLowPolyBarrelTemplate;
}

function getLowPolyCrateTemplate(): THREE.Group {
  refreshProvisionPropTextures();
  if (cachedLowPolyCrateTemplate) return cachedLowPolyCrateTemplate;
  const group = new THREE.Group();

  const woodGeo = mergeStaticGeometries([
    { geometry: new THREE.BoxGeometry(1.0, 1.0, 1.0), position: [0, 0.5, 0] },
  ]);
  group.add(new THREE.Mesh(woodGeo, propMats.crateWood));

  const trimGeo = mergeStaticGeometries([
    { geometry: new THREE.BoxGeometry(1.04, 0.1, 1.04), position: [0, 0.94, 0] },
    { geometry: new THREE.BoxGeometry(1.04, 0.1, 1.04), position: [0, 0.06, 0] },
    { geometry: new THREE.BoxGeometry(1.15, 0.11, 0.04), position: [0, 0.5, 0.51], rotation: [0, 0, Math.PI / 4] },
    { geometry: new THREE.BoxGeometry(1.15, 0.11, 0.04), position: [0, 0.5, -0.51], rotation: [0, 0, -Math.PI / 4] },
  ]);
  group.add(new THREE.Mesh(trimGeo, propMats.crateBrace));

  cachedLowPolyCrateTemplate = markAsSharedAsset(group);
  return cachedLowPolyCrateTemplate;
}

function getSackTemplate(): THREE.Group {
  refreshProvisionPropTextures();
  if (cachedSackTemplate) return cachedSackTemplate;
  const group = new THREE.Group();
  // Saco asentado con base plana sobre Y=0 y atadura superior
  const sackGeo = mergeStaticGeometries([
    { geometry: new THREE.SphereGeometry(0.4, 9, 8), position: [0, 0.34, 0], scale: [1.05, 0.88, 0.95] },
    { geometry: new THREE.CylinderGeometry(0.18, 0.12, 0.14, 8), position: [0, 0.72, 0] },
  ]);
  group.add(new THREE.Mesh(sackGeo, propMats.sack));
  cachedSackTemplate = markAsSharedAsset(group);
  return cachedSackTemplate;
}

/**
 * Fardo medieval de rollos de tela y paño tendido sobre una tarima baja de madera
 * (asentado estrictamente en Y = 0, compatible con tintado por instancia).
 */
function getClothBoltTemplate(): THREE.Group {
  refreshProvisionPropTextures();
  const weaveTex = getSubtleWeatheringGrainTexture();
  if (cachedClothBoltTemplate) {
    cachedClothBoltTemplate.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.material) return;
      const mat = child.material as THREE.MeshStandardMaterial;
      if (
        (child.userData?.tintSlot === 'cloth' || child.userData?.tintSlot === 'clothAccent') &&
        mat.map !== weaveTex
      ) {
        mat.map = weaveTex;
        mat.needsUpdate = true;
      }
    });
    return cachedClothBoltTemplate;
  }

  const group = new THREE.Group();

  // Tarima baja de madera (descansa sobre Y=0)
  const palletGeo = mergeStaticGeometries([
    { geometry: new THREE.BoxGeometry(1.18, 0.12, 0.9), position: [0, 0.06, 0] },
  ]);
  group.add(new THREE.Mesh(palletGeo, propMats.crateBrace));

  // Dos rollos inferiores + paño doblado cayendo por un costado (tintSlot: 'cloth')
  const clothPrimaryGeo = mergeStaticGeometries([
    {
      geometry: new THREE.CylinderGeometry(0.18, 0.18, 0.96, 10),
      position: [-0.22, 0.3, 0],
      rotation: [Math.PI / 2, 0, 0.06],
    },
    {
      geometry: new THREE.CylinderGeometry(0.18, 0.18, 0.94, 10),
      position: [0.2, 0.3, 0.02],
      rotation: [Math.PI / 2, 0, -0.05],
    },
    {
      geometry: new THREE.BoxGeometry(0.62, 0.28, 0.08),
      position: [-0.2, 0.24, 0.48],
      rotation: [0.22, 0, 0],
    },
  ]);
  const clothPrimaryMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: weaveTex, roughness: 0.9 })
  );
  const clothPrimaryMesh = new THREE.Mesh(clothPrimaryGeo, clothPrimaryMat);
  clothPrimaryMesh.userData.tintSlot = 'cloth';
  group.add(clothPrimaryMesh);

  // Rollo superior contrastado (tintSlot: 'clothAccent')
  const clothAccentGeo = mergeStaticGeometries([
    {
      geometry: new THREE.CylinderGeometry(0.16, 0.16, 0.9, 10),
      position: [0, 0.57, -0.02],
      rotation: [Math.PI / 2, 0, 0.14],
    },
  ]);
  const clothAccentMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#ffffff', map: weaveTex, roughness: 0.88 })
  );
  const clothAccentMesh = new THREE.Mesh(clothAccentGeo, clothAccentMat);
  clothAccentMesh.userData.tintSlot = 'clothAccent';
  group.add(clothAccentMesh);

  cachedClothBoltTemplate = markAsSharedAsset(group);
  return cachedClothBoltTemplate;
}

export function isCratesGlbSettled(): boolean {
  return cratesGlbLoader.isSettledOrAttempted();
}

export function isBarrelGlbSettled(): boolean {
  return barrelGlbLoader.isSettledOrAttempted();
}

export function isPotGlbSettled(): boolean {
  return potGlbLoader.isSettledOrAttempted();
}

export function isMedievalPropsGlbsSettled(): boolean {
  return (
    isCratesGlbSettled() &&
    isBarrelGlbSettled() &&
    isPotGlbSettled()
  );
}

export function preloadCratesGlb(): Promise<THREE.Group | null> {
  return cratesGlbLoader.load();
}

export function preloadBarrelGlb(): Promise<THREE.Group | null> {
  return barrelGlbLoader.load();
}

export function preloadPotGlb(): Promise<THREE.Group | null> {
  return potGlbLoader.load();
}

export function disposeMedievalPropsGlbAssets(): void {
  cratesGlbLoader.disposeCachedAsset();
  barrelGlbLoader.disposeCachedAsset();
  potGlbLoader.disposeCachedAsset();
}

/**
 * Hook para obtener la escena 3D oficial de cajas.glb
 */
export function useCratesGlbModel(disabled = false): THREE.Group | null {
  return useSharedGlbAsset(cratesGlbLoader, disabled);
}

/**
 * Hook para obtener la escena 3D oficial de barrel.glb
 */
export function useBarrelGlbModel(disabled = false): THREE.Group | null {
  return useSharedGlbAsset(barrelGlbLoader, disabled);
}

/**
 * Hook para obtener la escena 3D oficial de pot-v1.glb (maceta)
 */
export function usePotGlbModel(disabled = false): THREE.Group | null {
  return useSharedGlbAsset(potGlbLoader, disabled);
}

/**
 * Renderizador por lotes con InstancedMesh para todos los barriles de la ciudad.
 */
export function InstancedMedievalBarrels({
  instances,
}: {
  instances: InstancedTransformItem[];
}) {
  const isMobile = isMobileOptimizationTarget();
  const glbScene = useBarrelGlbModel(false);

  const activeTemplate = useMemo(() => {
    if (glbScene) return glbScene;
    return getLowPolyBarrelTemplate();
  }, [glbScene]);

  return (
    <InstancedGlbGroup
      template={activeTemplate}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={!isMobile}
    />
  );
}

/**
 * Renderizador por lotes con InstancedMesh para todas las cajas de provisiones de la ciudad.
 */
export function InstancedMedievalCrates({
  instances,
}: {
  instances: InstancedTransformItem[];
}) {
  const isMobile = isMobileOptimizationTarget();
  const glbScene = useCratesGlbModel(false);

  const activeTemplate = useMemo(() => {
    if (glbScene) return glbScene;
    return getLowPolyCrateTemplate();
  }, [glbScene]);

  return (
    <InstancedGlbGroup
      template={activeTemplate}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={!isMobile}
    />
  );
}

/**
 * Renderizador por lotes con InstancedMesh para los sacos de provisiones.
 */
export function InstancedProvisionSacks({
  instances,
}: {
  instances: InstancedTransformItem[];
}) {
  const isMobile = isMobileOptimizationTarget();
  const template = useMemo(() => getSackTemplate(), []);

  return (
    <InstancedGlbGroup
      template={template}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={false}
    />
  );
}

/**
 * Renderizador por lotes con InstancedMesh para fardos y rollos de tela del bazar.
 */
export function InstancedClothBolts({
  instances,
}: {
  instances: InstancedTransformItem[];
}) {
  const isMobile = isMobileOptimizationTarget();
  const template = useMemo(() => getClothBoltTemplate(), []);

  return (
    <InstancedGlbGroup
      template={template}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={!isMobile}
    />
  );
}

/**
 * Renderizador por lotes con InstancedMesh para todos los maceteros ornamentales (8 -> 1 lote).
 */
export function InstancedMedievalPlanters({
  instances,
}: {
  instances: InstancedTransformItem[];
}) {
  const isMobile = isMobileOptimizationTarget();
  const potGlb = usePotGlbModel(false);

  const activeTemplate = useMemo(() => {
    if (potGlb) return potGlb;
    return getLowPolyPlanterTemplate();
  }, [potGlb]);

  return (
    <InstancedGlbGroup
      template={activeTemplate}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={!isMobile}
    />
  );
}

/**
 * Renderizador por lotes con InstancedMesh para todos los robles medievales (64 draw calls -> 4).
 */
export function InstancedMedievalOakTrees({
  instances,
  timeOfDay = 0,
}: {
  instances: InstancedTransformItem[];
  timeOfDay?: 0 | 1 | 2;
}) {
  const isMobile = isMobileOptimizationTarget();
  const template = useMemo(() => getOakTreeTemplate(), []);

  useMemo(() => {
    refreshOakSharedTextures();
    applyOakTreeTimeOfDayPalette(timeOfDay);
    template.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.material) return;
      if (child.userData?.tintSlot === 'canopy') {
        const mat = child.material as THREE.MeshStandardMaterial;
        mat.color.set(timeOfDay === 2 ? '#c4d8e4' : '#f2f7ec');
        mat.roughness = timeOfDay === 2 ? 0.93 : 0.86;
      }
    });
  }, [template, timeOfDay]);

  return (
    <InstancedGlbGroup
      template={template}
      instances={instances}
      castShadow={!isMobile}
      receiveShadow={!isMobile}
    />
  );
}

/**
 * Macetero ornamental con flores y follaje
 * Utiliza el modelo 3D GLB oficial 'pot-v1.glb' si está disponible,
 * o el fallback procedural detallado con flores.
 */
export function MedievalPlanter({
  position = [0, 0, 0],
  scale = 1.0,
  flowerColor = '#f59e0b',
}: {
  position?: [number, number, number];
  scale?: number;
  flowerColor?: string;
}) {
  const isMobile = isMobileOptimizationTarget();
  const potGlb = usePotGlbModel(false);

  const clonedPot = useMemo(() => {
    if (!potGlb) return null;
    return potGlb.clone(true);
  }, [potGlb]);

  const flowerMat = useMemo(() => getPlanterFlowerMat(flowerColor), [flowerColor]);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {clonedPot && <primitive object={clonedPot} />}

      {/* Maceta de base y follaje siempre presente o de respaldo */}
      {!clonedPot && (
        <group>
          {/* Maceta de terracota o piedra labrada */}
          <mesh geometry={propGeos.planterPot} material={propMats.planterClay} position={[0, 0.45, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
          <mesh geometry={propGeos.planterRim} material={propMats.planterRim} position={[0, 0.88, 0]} />
          {/* Tierra húmeda */}
          <mesh geometry={propGeos.planterSoil} material={propMats.planterSoil} position={[0, 0.86, 0]} rotation={[-Math.PI / 2, 0, 0]} />
          {/* Follaje denso */}
          <mesh geometry={propGeos.planterFoliageMain} material={propMats.planterLeafDark} position={[0, 1.25, 0]} castShadow={!isMobile} />
          <mesh geometry={propGeos.planterFoliageTop} material={propMats.planterLeafLight} position={[0.2, 1.45, 0.1]} castShadow={!isMobile} scale={0.7} />
          {/* Flores coloridas */}
          {[-0.25, 0.2, 0].map((fx, idx) => (
            <mesh key={idx} geometry={propGeos.planterFlower} material={flowerMat} position={[fx, 1.6, idx * 0.15 - 0.05]} castShadow={!isMobile} />
          ))}
        </group>
      )}
    </group>
  );
}

/**
 * Árbol medieval estilizado (Roble / Broadleaf Tree)
 * Geometrías y materiales cacheados a nivel de módulo.
 */
export function MedievalOakTree({
  position = [0, 0, 0],
  scale = 1.0,
  tint = '#2e5c1e',
  timeOfDay = 0,
}: {
  position?: [number, number, number];
  scale?: number;
  tint?: string;
  timeOfDay?: 0 | 1 | 2;
}) {
  const isMobile = isMobileOptimizationTarget();
  const canopyTintMat = useMemo(() => {
    refreshOakSharedTextures();
    applyOakTreeTimeOfDayPalette(timeOfDay);
    const resolvedHex =
      timeOfDay === 2
        ? `#${resolveOakCanopyColorForTimeOfDay(new THREE.Color(tint), timeOfDay).getHexString()}`
        : tint;
    return getOakTintMat(resolvedHex);
  }, [tint, timeOfDay]);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {/* Tronco de roble estilizado */}
      <mesh geometry={propGeos.oakTrunk} material={propMats.oakBark} position={[0, 2.0, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
      {/* Raíces salientes en la base */}
      <mesh geometry={propGeos.oakRoots} material={propMats.oakRoots} position={[0, 0.25, 0]} receiveShadow={!isMobile} />
      {/* Ramas principales */}
      <mesh geometry={propGeos.oakBranch} material={propMats.oakBranch} position={[0.5, 3.4, 0]} rotation={[0, 0, 0.45]} castShadow={!isMobile} />
      <mesh geometry={propGeos.oakBranch} material={propMats.oakBranch} position={[-0.5, 3.3, 0]} rotation={[0, 0, -0.45]} castShadow={!isMobile} />
      {/* Copa escalonada con geometría dodecaédrica flatShading */}
      <group position={[0, 5.2, 0]}>
        <mesh geometry={propGeos.oakCanopyMain} material={canopyTintMat} position={[0, 0, 0]} castShadow={!isMobile} />
        <mesh geometry={propGeos.oakCanopySide} material={propMats.oakLeafDark} position={[-1.4, -0.5, 0.3]} scale={[0.85, 0.85, 0.85]} castShadow={!isMobile} />
        <mesh geometry={propGeos.oakCanopySide} material={propMats.oakLeafDark} position={[1.4, -0.4, -0.3]} scale={[0.85, 0.85, 0.85]} castShadow={!isMobile} />
        <mesh geometry={propGeos.oakCanopyTop} material={propMats.oakLeafLight} position={[0, 1.3, -0.2]} scale={[0.85, 0.9, 0.85]} castShadow={!isMobile} />
      </group>
    </group>
  );
}
