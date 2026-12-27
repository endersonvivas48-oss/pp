import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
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
  getCitySkyDomeTexture,
  getCitadelMountainTexture,
  getDistantBuildingFacadeTexture,
  getFountainBaseGlowTexture,
  getFountainStreamTexture,
  getFountainWaterShimmerTexture,
  getFountainWaterSurfaceTexture,
  getHorizonHazeTexture,
  getMedievalBannerTexture,
  getOakBarkTexture,
  getOrganicFlameTexture,
  getRoofTileTexture,
  getSoftRadialHaloTexture,
  getSubtleWeatheringGrainTexture,
  getWarmLightGlowTexture,
  MedievalBannerVariant,
} from './cityTextures';

function syncSharedMatMap(
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
  tex: THREE.Texture
): void {
  if (mat.map !== tex) {
    mat.map = tex;
    mat.needsUpdate = true;
  }
}

/**
 * Construye una geometría de montaña esculpida con crestas, vaguadas y colores de vértice
 * (base sombreada -> laderas rocosas -> cumbre suavizada por la bruma) para evitar conos planos.
 */
function createSculptedMountainGeometry(
  radius: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  seed: number
): THREE.BufferGeometry {
  const geom = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments, true);
  const pos = geom.getAttribute('position');
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const halfH = height * 0.5;

  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yNorm = THREE.MathUtils.clamp((y + halfH) / Math.max(0.001, height), 0, 1);
    const radialDist = Math.hypot(x, z);
    const angle = radialDist > 0.0001 ? Math.atan2(z, x) : 0;

    // Crestas y barrancos suaves (continuos en 0 / 2PI por usar múltiplos enteros de angle)
    const ridgeWave =
      Math.sin(angle * 3 + seed * 1.7) * 0.14 +
      Math.cos(angle * 5 - seed * 2.3) * 0.09 +
      Math.sin(angle * 2 + yNorm * 4.5 + seed) * 0.07;

    if (radialDist > 0.01 && yNorm < 0.96) {
      const radialFactor = 1 + ridgeWave * (1 - yNorm * 0.45);
      x *= radialFactor;
      z *= radialFactor;
      y += Math.sin(angle * 4 + seed * 3.1) * height * 0.035 * Math.sin(yNorm * Math.PI);
    } else if (yNorm >= 0.96) {
      // Suavizar ligeramente la punta exacta para evitar un pico geométrico artificial
      x += Math.cos(seed) * radius * 0.04;
      z += Math.sin(seed) * radius * 0.04;
    }

    pos.setXYZ(i, x, y, z);

    // Sombreado direccional suave + degradado de altitud en color de vértice
    const sunShade = 0.88 + 0.14 * Math.cos(angle - 0.85);
    const ridgeShade = 1.0 + ridgeWave * 0.55;
    const baseR = THREE.MathUtils.lerp(0.56, 0.96, Math.pow(yNorm, 0.85));
    const baseG = THREE.MathUtils.lerp(0.6, 0.97, Math.pow(yNorm, 0.85));
    const baseB = THREE.MathUtils.lerp(0.62, 1.0, Math.pow(yNorm, 0.8));

    colors[i * 3] = THREE.MathUtils.clamp(baseR * sunShade * ridgeShade, 0.35, 1.0);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(baseG * sunShade * ridgeShade, 0.38, 1.0);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(baseB * sunShade * ridgeShade, 0.42, 1.0);
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return markGeometryAsShared(geom);
}

const MEDIEVAL_STALL_URL_CANDIDATES = [
  `${MAIN_CDN}/medieval_stall.glb`,
  `${MAIN_RAW}/medieval_stall.glb`,
];

const MEDIEVAL_FOUNTAIN_URL_CANDIDATES = [
  `${MAIN_CDN}/medieval_fountain_empty.glb`,
  `${MAIN_RAW}/medieval_fountain_empty.glb`,
];

const MEDIEVAL_LAMP_URL_CANDIDATES = [
  `${MAIN_CDN}/medieval_lamp_post.glb`,
  `${MAIN_RAW}/medieval_lamp_post.glb`,
];

// Optimización de texturas y mallas para móviles
function optimizeSceneForMobile(scene: THREE.Group) {
  const isMobile = isMobileOptimizationTarget();
  scene.traverse((child: THREE.Object3D) => {
    if (isMeshObject(child)) {
      child.castShadow = !isMobile;
      child.receiveShadow = !isMobile;
      if (child.material) {
        getMeshMaterials(child.material).forEach((rawMat) => {
          const mat = rawMat as MaterialWithTextures;
          mat.depthWrite = true;
          if (isMobile && mat.map) {
            mat.map.generateMipmaps = true;
            mat.map.minFilter = THREE.LinearMipmapLinearFilter;
            mat.map.needsUpdate = true;
          }
        });
      }
    }
  });
}

function normalizeAndWrapAtmosphereModel(rootScene: THREE.Group, targetHeight: number): THREE.Group {
  const bbox = new THREE.Box3().setFromObject(rootScene);
  const center = bbox.getCenter(new THREE.Vector3());
  const minY = bbox.min.y;
  const size = bbox.getSize(new THREE.Vector3());

  const naturalHeight = size.y > 0.05 ? size.y : 1.0;
  const autoScale = targetHeight / naturalHeight;

  rootScene.position.set(-center.x * autoScale, -minY * autoScale, -center.z * autoScale);
  rootScene.scale.set(autoScale, autoScale, autoScale);

  const wrapperGroup = new THREE.Group();
  wrapperGroup.add(rootScene);
  optimizeSceneForMobile(wrapperGroup);
  return markAsSharedAsset(wrapperGroup);
}

const stallGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  MEDIEVAL_STALL_URL_CANDIDATES,
  (root) => normalizeAndWrapAtmosphereModel(root, 4.2),
  undefined,
  'PROP'
);

interface FountainWaterMetrics {
  basinWaterY: number;
  basinWaterRadius: number;
  upperTierY: number | null;
  upperTierRadius: number;
  streamTopY: number;
  streamStartRadius: number;
  streamEndRadius: number;
  topJetTopY: number | null;
  topJetStartRadius: number;
  topJetEndRadius: number;
}

const DEFAULT_FOUNTAIN_WATER_METRICS: FountainWaterMetrics = {
  basinWaterY: 0.72,
  basinWaterRadius: 3.45,
  upperTierY: 2.68,
  upperTierRadius: 1.52,
  streamTopY: 2.64,
  streamStartRadius: 1.6,
  streamEndRadius: 1.98,
  topJetTopY: 3.75,
  topJetStartRadius: 0.45,
  topJetEndRadius: 0.78,
};

/**
 * Mide automáticamente la altura del cuenco, radio interior del agua y nivel superior
 * de `medieval_fountain_empty.glb` (ya normalizado a altura 4.2) para ajustar el agua
 * animada y los hilos verticales sin atravesar la piedra.
 */
function computeFountainWaterMetrics(wrapperGroup: THREE.Group): FountainWaterMetrics {
  wrapperGroup.updateMatrixWorld(true);

  let totalVerts = 0;
  wrapperGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (pos) totalVerts += pos.count;
  });

  if (totalVerts < 16) return DEFAULT_FOUNTAIN_WATER_METRICS;

  const stride = Math.max(1, Math.floor(totalVerts / 18000));
  const tmpV = new THREE.Vector3();
  const vertsR: number[] = [];
  const vertsY: number[] = [];
  let maxY = 0;
  let maxR = 0;
  let gIdx = 0;

  wrapperGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      if (gIdx++ % stride !== 0) continue;
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(child.matrixWorld);
      if (!Number.isFinite(tmpV.x) || !Number.isFinite(tmpV.y) || !Number.isFinite(tmpV.z)) {
        continue;
      }
      const r = Math.hypot(tmpV.x, tmpV.z);
      vertsR.push(r);
      vertsY.push(tmpV.y);
      if (tmpV.y > maxY) maxY = tmpV.y;
      if (r > maxR) maxR = r;
    }
  });

  if (vertsR.length < 16 || maxY < 1.2 || maxR < 0.8) {
    return DEFAULT_FOUNTAIN_WATER_METRICS;
  }

  const numSlices = 42;
  const sliceH = maxY / numSlices;
  const sliceMaxR = new Float32Array(numSlices);

  for (let i = 0; i < vertsR.length; i++) {
    const s = Math.min(numSlices - 1, Math.max(0, Math.floor(vertsY[i] / sliceH)));
    if (vertsR[i] > sliceMaxR[s]) sliceMaxR[s] = vertsR[i];
  }

  // 1. Detectar el borde superior del cuenco inferior (mitad baja de la fuente)
  const lowerMaxSlice = Math.min(numSlices - 4, Math.floor(numSlices * 0.48));
  let basinOuterR = 0;
  for (let s = 1; s <= lowerMaxSlice; s++) {
    if (sliceMaxR[s] > basinOuterR) basinOuterR = sliceMaxR[s];
  }

  let rimSlice = Math.max(4, Math.floor(numSlices * 0.18));
  const rimThresh = basinOuterR * 0.68;
  for (let s = lowerMaxSlice; s >= 2; s--) {
    if (sliceMaxR[s] >= rimThresh) {
      rimSlice = s;
      break;
    }
  }
  const rimTopY = (rimSlice + 0.5) * sliceH;
  const rimOuterR = Math.max(basinOuterR * 0.72, sliceMaxR[rimSlice]);

  // Verificar altura del fondo interior del cuenco para que el agua siempre quede visible arriba
  const innerFloorYs: number[] = [];
  for (let i = 0; i < vertsR.length; i++) {
    const r = vertsR[i];
    const y = vertsY[i];
    if (y < rimTopY - 0.04 && r > rimOuterR * 0.3 && r < rimOuterR * 0.68) {
      innerFloorYs.push(y);
    }
  }
  let interiorFloorY = rimTopY * 0.55;
  if (innerFloorYs.length >= 8) {
    innerFloorYs.sort((a, b) => a - b);
    interiorFloorY = innerFloorYs[Math.floor(innerFloorYs.length * 0.72)];
  }

  const basinWaterY = THREE.MathUtils.clamp(
    Math.max(rimTopY - 0.15, interiorFloorY + 0.12),
    0.38,
    Math.max(0.45, rimTopY - 0.04)
  );
  const basinWaterRadius = THREE.MathUtils.clamp(rimOuterR * 0.84, 1.4, maxR * 0.9);

  // 2. Medir columna central y detectar un posible nivel/cuenco superior
  const midStartSlice = Math.min(numSlices - 2, rimSlice + 2);
  const midEndSlice = Math.min(numSlices - 3, Math.floor(numSlices * 0.68));
  let midShaftR = rimOuterR * 0.35;
  let foundMid = false;
  for (let s = midStartSlice; s <= midEndSlice; s++) {
    if (sliceMaxR[s] > 0.02 && (!foundMid || sliceMaxR[s] < midShaftR)) {
      midShaftR = sliceMaxR[s];
      foundMid = true;
    }
  }

  const upperSearchStart = Math.min(numSlices - 3, rimSlice + 4);
  const upperSearchEnd = Math.max(upperSearchStart, numSlices - 4);
  let upperPeakSlice = -1;
  let upperPeakR = 0;
  for (let s = upperSearchStart; s <= upperSearchEnd; s++) {
    if (sliceMaxR[s] > upperPeakR) {
      upperPeakR = sliceMaxR[s];
      upperPeakSlice = s;
    }
  }

  const hasUpperBowl = upperPeakSlice !== -1 && upperPeakR > Math.max(0.32, midShaftR * 1.15);

  if (hasUpperBowl) {
    let upperLipSlice = upperPeakSlice;
    for (let s = Math.min(upperSearchEnd, upperPeakSlice + 4); s >= upperPeakSlice; s--) {
      if (sliceMaxR[s] >= upperPeakR * 0.82) {
        upperLipSlice = s;
        break;
      }
    }
    const upperLipY = THREE.MathUtils.clamp(
      (upperLipSlice + 0.45) * sliceH,
      basinWaterY + 0.95,
      maxY - 0.25
    );
    const upperTierRadius = THREE.MathUtils.clamp(
      upperPeakR * 0.82,
      0.28,
      basinWaterRadius * 0.62
    );
    const streamStartRadius = THREE.MathUtils.clamp(
      upperPeakR * 0.9,
      Math.max(0.24, midShaftR + 0.14),
      basinWaterRadius * 0.66
    );
    const streamEndRadius = THREE.MathUtils.clamp(
      streamStartRadius + 0.28,
      streamStartRadius + 0.12,
      basinWaterRadius * 0.78
    );

    const hasTopFinial = maxY - upperLipY >= 0.58;
    const topSlice = Math.min(numSlices - 2, Math.floor((maxY - 0.35) / sliceH));
    const topSpoutR = sliceMaxR[topSlice] > 0.02 ? sliceMaxR[topSlice] : 0.24;

    return {
      basinWaterY,
      basinWaterRadius,
      upperTierY: upperLipY - 0.05,
      upperTierRadius,
      streamTopY: upperLipY - 0.03,
      streamStartRadius,
      streamEndRadius,
      topJetTopY: hasTopFinial ? THREE.MathUtils.clamp(maxY - 0.32, upperLipY + 0.45, maxY - 0.15) : null,
      topJetStartRadius: THREE.MathUtils.clamp(topSpoutR * 0.82, 0.0, upperTierRadius * 0.52),
      topJetEndRadius: THREE.MathUtils.clamp(
        Math.max(topSpoutR + 0.18, upperTierRadius * 0.55),
        0.18,
        upperTierRadius * 0.78
      ),
    };
  }

  // Fuente de un solo cuenco con surtidor/poste central superior
  const streamTopY = THREE.MathUtils.clamp(maxY * 0.72, basinWaterY + 1.0, maxY - 0.22);
  const topSliceIdx = Math.min(numSlices - 1, Math.max(0, Math.floor(streamTopY / sliceH)));
  const spoutR = sliceMaxR[topSliceIdx];
  const hasCentralColumn = midShaftR > 0.16;
  const streamStartRadius = hasCentralColumn
    ? THREE.MathUtils.clamp(Math.max(spoutR, midShaftR) + 0.08, 0.22, basinWaterRadius * 0.48)
    : 0;
  const streamEndRadius = hasCentralColumn
    ? THREE.MathUtils.clamp(streamStartRadius + 0.26, streamStartRadius + 0.14, basinWaterRadius * 0.65)
    : 0;

  return {
    basinWaterY,
    basinWaterRadius,
    upperTierY: null,
    upperTierRadius: 0,
    streamTopY,
    streamStartRadius,
    streamEndRadius,
    topJetTopY: null,
    topJetStartRadius: 0,
    topJetEndRadius: 0,
  };
}

const fountainGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  MEDIEVAL_FOUNTAIN_URL_CANDIDATES,
  (root) => {
    const wrapped = normalizeAndWrapAtmosphereModel(root, 4.2);
    wrapped.userData.fountainWaterMetrics = computeFountainWaterMetrics(wrapped);
    return wrapped;
  },
  undefined,
  'HERO_BUILDING'
);

/**
 * Localiza con precisión el centro interior de la jaula/linterna colgante de `medieval_lamp_post.glb`
 * (ya normalizado a altura 5.4) para que la llama y su halo queden exactamente dentro del soporte.
 */
function computeLampLanternAnchor(wrapperGroup: THREE.Group): [number, number, number] {
  wrapperGroup.updateMatrixWorld(true);

  // 1. Si existe una sub-malla específica de cristal/linterna/emisiva, usar su centro exacto
  const glassBox = new THREE.Box3();
  let foundGlass = false;
  const subBox = new THREE.Box3();
  const subSize = new THREE.Vector3();
  const subCenter = new THREE.Vector3();

  wrapperGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry) return;
    const mats = getMeshMaterials(child.material);
    const nameMatch = /glass|lantern|flame|light|bulb|glow|candle|fire|crystal/i.test(
      `${child.name || ''} ${mats.map((m) => m.name || '').join(' ')}`
    );
    const matMatch = mats.some((rawMat) => {
      const m = rawMat as THREE.MeshStandardMaterial;
      const hasEmissive =
        m.emissive instanceof THREE.Color &&
        m.emissive.r + m.emissive.g + m.emissive.b > 0.25 &&
        (m.emissiveIntensity ?? 1) > 0.1;
      const isTranslucentGlass =
        Boolean(m.transparent) && typeof m.opacity === 'number' && m.opacity < 0.92;
      return hasEmissive || isTranslucentGlass;
    });

    if (nameMatch || matMatch) {
      subBox.setFromObject(child);
      if (!subBox.isEmpty()) {
        subBox.getSize(subSize);
        subBox.getCenter(subCenter);
        if (
          subSize.y > 0.1 &&
          subSize.y < 1.8 &&
          subSize.x < 1.8 &&
          subSize.z < 1.8 &&
          subCenter.y > 2.0 &&
          subCenter.y < 5.15
        ) {
          glassBox.union(subBox);
          foundGlass = true;
        }
      }
    }
  });

  if (foundGlass && !glassBox.isEmpty()) {
    glassBox.getSize(subSize);
    glassBox.getCenter(subCenter);
    if (subSize.y < 1.9 && subSize.x < 1.9 && subSize.z < 1.9) {
      return [subCenter.x, subCenter.y, subCenter.z];
    }
  }

  // 2. Análisis geométrico de vértices (funciona también cuando el GLB es una sola malla fusionada)
  const vertsX: number[] = [];
  const vertsY: number[] = [];
  const vertsZ: number[] = [];
  let totalVerts = 0;
  wrapperGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (pos) totalVerts += pos.count;
  });

  const stride = Math.max(1, Math.floor(totalVerts / 18000));
  const tmpV = new THREE.Vector3();
  let gIdx = 0;
  wrapperGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      if (gIdx++ % stride !== 0) continue;
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(child.matrixWorld);
      if (Number.isFinite(tmpV.x) && Number.isFinite(tmpV.y) && Number.isFinite(tmpV.z)) {
        vertsX.push(tmpV.x);
        vertsY.push(tmpV.y);
        vertsZ.push(tmpV.z);
      }
    }
  });

  if (vertsX.length < 12) {
    return [0, 4.15, 0];
  }

  // 2a. Eje del poste vertical (sección media-baja y ∈ [0.7, 2.35])
  let pMinX = Infinity;
  let pMaxX = -Infinity;
  let pMinZ = Infinity;
  let pMaxZ = -Infinity;
  let poleSamples = 0;
  for (let i = 0; i < vertsX.length; i++) {
    const y = vertsY[i];
    if (y >= 0.7 && y <= 2.35) {
      const x = vertsX[i];
      const z = vertsZ[i];
      if (x < pMinX) pMinX = x;
      if (x > pMaxX) pMaxX = x;
      if (z < pMinZ) pMinZ = z;
      if (z > pMaxZ) pMaxZ = z;
      poleSamples++;
    }
  }
  const poleX = poleSamples > 0 ? (pMinX + pMaxX) * 0.5 : 0;
  const poleZ = poleSamples > 0 ? (pMinZ + pMaxZ) * 0.5 : 0;
  const poleRadius =
    poleSamples > 0
      ? THREE.MathUtils.clamp(Math.hypot(pMaxX - pMinX, pMaxZ - pMinZ) * 0.5, 0.12, 0.42)
      : 0.2;

  // 2b. Alcance horizontal en la parte superior para detectar el brazo volado de la linterna
  let maxR = 0;
  for (let i = 0; i < vertsX.length; i++) {
    if (vertsY[i] < 2.2) continue;
    const r = Math.hypot(vertsX[i] - poleX, vertsZ[i] - poleZ);
    if (r > maxR) maxR = r;
  }

  if (maxR < poleRadius + 0.3) {
    return [poleX, 4.42, poleZ];
  }

  // 2c. Dirección del brazo y cota inferior real de la jaula colgante (zona externa r >= maxR * 0.6)
  let sumDx = 0;
  let sumDz = 0;
  const outerYs: number[] = [];
  const tipThresh = Math.max(poleRadius + 0.24, maxR * 0.6);
  for (let i = 0; i < vertsX.length; i++) {
    const y = vertsY[i];
    if (y < 2.0) continue;
    const dx = vertsX[i] - poleX;
    const dz = vertsZ[i] - poleZ;
    const r = Math.hypot(dx, dz);
    if (r >= tipThresh) {
      sumDx += dx;
      sumDz += dz;
      outerYs.push(y);
    }
  }

  if (outerYs.length < 4) {
    return [poleX, 4.12, poleZ];
  }

  const dirLen = Math.hypot(sumDx, sumDz);
  if (dirLen / outerYs.length < maxR * 0.25) {
    return [poleX, 4.25, poleZ];
  }
  const dirX = sumDx / dirLen;
  const dirZ = sumDz / dirLen;

  outerYs.sort((a, b) => a - b);
  const cageFloorY = outerYs[Math.min(outerYs.length - 1, Math.floor(outerYs.length * 0.05))];
  const cageSliceTopY = Math.min(cageFloorY + 0.9, 4.78);
  const cageProjMin = Math.max(poleRadius + 0.18, maxR * 0.42);

  // 2d. Aislar únicamente los vértices de la jaula colgante (bajo el brazo de madera/hierro)
  let cMinX = Infinity;
  let cMaxX = -Infinity;
  let cMinY = Infinity;
  let cMaxY = -Infinity;
  let cMinZ = Infinity;
  let cMaxZ = -Infinity;
  let cageCount = 0;

  for (let i = 0; i < vertsX.length; i++) {
    const y = vertsY[i];
    if (y < cageFloorY - 0.02 || y > cageSliceTopY) continue;
    const dx = vertsX[i] - poleX;
    const dz = vertsZ[i] - poleZ;
    const proj = dx * dirX + dz * dirZ;
    if (proj < cageProjMin) continue;
    const x = vertsX[i];
    const z = vertsZ[i];
    if (x < cMinX) cMinX = x;
    if (x > cMaxX) cMaxX = x;
    if (y < cMinY) cMinY = y;
    if (y > cMaxY) cMaxY = y;
    if (z < cMinZ) cMinZ = z;
    if (z > cMaxZ) cMaxZ = z;
    cageCount++;
  }

  if (cageCount < 4) {
    const fallbackY = THREE.MathUtils.clamp(cageFloorY + 0.36, 2.9, 4.45);
    return [poleX + dirX * (maxR * 0.72), fallbackY, poleZ + dirZ * (maxR * 0.72)];
  }

  const cx = (cMinX + cMaxX) * 0.5;
  const cz = (cMinZ + cMaxZ) * 0.5;
  const cageHeight = Math.max(0.28, cMaxY - cMinY);
  const cy = THREE.MathUtils.clamp(cMinY + cageHeight * 0.44, 2.75, 4.55);

  return [cx, cy, cz];
}

const lampGlbLoader = createSharedGlbAssetLoader<THREE.Group>(
  MEDIEVAL_LAMP_URL_CANDIDATES,
  (root) => {
    const wrapped = normalizeAndWrapAtmosphereModel(root, 5.4);
    wrapped.userData.lanternLightAnchor = computeLampLanternAnchor(wrapped);
    return wrapped;
  },
  undefined,
  'PROP'
);

let cachedLowPolyStallTemplate: THREE.Group | null = null;
let cachedStallDrapesTemplate: THREE.Group | null = null;
let cachedLowPolyLampTemplate: THREE.Group | null = null;
let cachedLowPolyFountainTemplate: THREE.Group | null = null;

function getLowPolyFountainTemplate(): THREE.Group {
  if (cachedLowPolyFountainTemplate) return cachedLowPolyFountainTemplate;

  const isMobile = isMobileOptimizationTarget();
  const group = new THREE.Group();

  const stoneGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(4.4, 4.8, 0.55, 14), position: [0, 0.275, 0] },
    { geometry: new THREE.TorusGeometry(3.8, 0.36, 6, 16), position: [0, 0.68, 0], rotation: [Math.PI / 2, 0, 0] },
    { geometry: new THREE.CylinderGeometry(0.95, 1.35, 2.2, 10), position: [0, 1.35, 0] },
    { geometry: new THREE.CylinderGeometry(1.9, 1.1, 0.45, 12), position: [0, 2.5, 0] },
    { geometry: new THREE.CylinderGeometry(0.55, 0.75, 1.4, 10), position: [0, 3.25, 0] },
  ]);
  const stoneMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 })
  );
  const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
  stoneMesh.castShadow = !isMobile;
  stoneMesh.receiveShadow = !isMobile;
  group.add(stoneMesh);

  // Fondo oscuro húmedo del cuenco bajo el agua translúcida animada
  const basinBedGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(3.62, 3.62, 0.08, 16), position: [0, 0.56, 0] },
    { geometry: new THREE.CylinderGeometry(1.6, 1.6, 0.06, 12), position: [0, 2.63, 0] },
  ]);
  const basinBedMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#1e3a52', roughness: 0.85 })
  );
  const basinBedMesh = new THREE.Mesh(basinBedGeo, basinBedMat);
  basinBedMesh.receiveShadow = !isMobile;
  group.add(basinBedMesh);

  const crestGeo = mergeStaticGeometries([
    { geometry: new THREE.OctahedronGeometry(0.5), position: [0, 4.25, 0] },
  ]);
  const crestMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 })
  );
  const crestMesh = new THREE.Mesh(crestGeo, crestMat);
  crestMesh.castShadow = !isMobile;
  group.add(crestMesh);

  group.userData.fountainWaterMetrics = {
    basinWaterY: 0.68,
    basinWaterRadius: 3.55,
    upperTierY: 2.71,
    upperTierRadius: 1.56,
    streamTopY: 2.68,
    streamStartRadius: 1.68,
    streamEndRadius: 2.08,
    topJetTopY: 3.85,
    topJetStartRadius: 0.52,
    topJetEndRadius: 0.88,
  } as FountainWaterMetrics;

  cachedLowPolyFountainTemplate = markAsSharedAsset(group);
  return cachedLowPolyFountainTemplate;
}

function getLowPolyStallTemplate(): THREE.Group {
  const barkTex = getOakBarkTexture();
  const grainTex = getSubtleWeatheringGrainTexture();
  if (cachedLowPolyStallTemplate) {
    cachedLowPolyStallTemplate.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.material) return;
      const m = child.material as THREE.MeshStandardMaterial;
      if (child.userData.stallPart === 'wood') syncSharedMatMap(m, barkTex);
      else if (child.userData.stallPart === 'canopy') syncSharedMatMap(m, grainTex);
    });
    return cachedLowPolyStallTemplate;
  }

  const group = new THREE.Group();

  // Estructura de madera (mostrador + 4 postes + travesaños) combinada en 1 geometría
  const woodGeo = mergeStaticGeometries([
    { geometry: new THREE.BoxGeometry(3.4, 1.05, 1.8), position: [0, 0.525, 0] },
    { geometry: new THREE.BoxGeometry(0.18, 3.2, 0.18), position: [-1.55, 1.6, -0.85] },
    { geometry: new THREE.BoxGeometry(0.18, 3.2, 0.18), position: [1.55, 1.6, -0.85] },
    { geometry: new THREE.BoxGeometry(0.18, 2.85, 0.18), position: [-1.55, 1.42, 0.85] },
    { geometry: new THREE.BoxGeometry(0.18, 2.85, 0.18), position: [1.55, 1.42, 0.85] },
    { geometry: new THREE.BoxGeometry(3.3, 0.16, 0.16), position: [0, 2.85, 0.85] },
  ]);
  const woodMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#a37752',
      map: barkTex,
      roughness: 0.9,
    })
  );
  const woodMesh = new THREE.Mesh(woodGeo, woodMat);
  woodMesh.userData.stallPart = 'wood';
  group.add(woodMesh);

  // Toldo textil inclinado del puesto de mercado
  const canopyGeo = mergeStaticGeometries([
    {
      geometry: new THREE.BoxGeometry(3.85, 0.22, 2.55),
      position: [0, 3.15, 0],
      rotation: [0.18, 0, 0],
    },
    {
      geometry: new THREE.BoxGeometry(3.85, 0.45, 0.12),
      position: [0, 2.85, 1.2],
    },
  ]);
  const canopyMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#b43b3b',
      map: grainTex,
      roughness: 0.84,
    })
  );
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.userData.stallPart = 'canopy';
  group.add(canopyMesh);

  cachedLowPolyStallTemplate = markAsSharedAsset(group);
  return cachedLowPolyStallTemplate;
}

const STALL_DRAPE_PALETTES: Array<{ drape: string; trim: string }> = [
  { drape: '#9f2b2b', trim: '#d6a145' }, // Carmesí y oro
  { drape: '#2d5a47', trim: '#d99b38' }, // Esmeralda y azafrán
  { drape: '#344f7a', trim: '#c98838' }, // Índigo y ocre
  { drape: '#7c3a69', trim: '#d6a756' }, // Ciruela arcana y lino dorado
  { drape: '#9c5a25', trim: '#c7433c' }, // Ocre especia y terracota
];

/**
 * Plantilla instanciada de telas colgantes, paños de mostrador y rollos textiles
 * que visten los puestos del mercado sin ampliar su huella de colisión.
 */
function getStallDrapesTemplate(): THREE.Group {
  const weaveTex = getSubtleWeatheringGrainTexture();
  if (cachedStallDrapesTemplate) {
    cachedStallDrapesTemplate.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.material) return;
      const m = child.material as THREE.MeshStandardMaterial;
      syncSharedMatMap(m, weaveTex);
    });
    return cachedStallDrapesTemplate;
  }

  const group = new THREE.Group();

  // Paño frontal sobre el mostrador + cortinas laterales atadas a los postes
  const drapeGeo = mergeStaticGeometries([
    // Tapete/paño cayendo por el frente del mostrador
    { geometry: new THREE.BoxGeometry(1.75, 0.06, 1.35), position: [-0.45, 1.07, 0.15] },
    {
      geometry: new THREE.BoxGeometry(1.75, 0.56, 0.08),
      position: [-0.45, 0.8, 0.84],
      rotation: [0.09, 0, 0],
    },
    // Caídas textiles laterales bajo el toldo (izquierda y derecha)
    {
      geometry: new THREE.BoxGeometry(0.12, 1.15, 0.52),
      position: [-1.52, 2.22, 0.42],
      rotation: [0.06, 0, 0.08],
    },
    {
      geometry: new THREE.BoxGeometry(0.12, 1.15, 0.52),
      position: [1.52, 2.22, 0.42],
      rotation: [0.06, 0, -0.08],
    },
    // Paño trasero colgando a media altura
    { geometry: new THREE.BoxGeometry(2.5, 0.72, 0.07), position: [0, 2.52, -0.82] },
  ]);
  const drapeMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: weaveTex,
      roughness: 0.9,
    })
  );
  const drapeMesh = new THREE.Mesh(drapeGeo, drapeMat);
  drapeMesh.userData.tintSlot = 'drape';
  group.add(drapeMesh);

  // Rollos de tela apilados en un extremo del mostrador + banderines decorativos bajo el alero
  const trimGeo = mergeStaticGeometries([
    {
      geometry: new THREE.CylinderGeometry(0.13, 0.13, 0.86, 10),
      position: [0.95, 1.18, 0.12],
      rotation: [Math.PI / 2, 0, 0.12],
    },
    {
      geometry: new THREE.CylinderGeometry(0.12, 0.12, 0.82, 10),
      position: [1.22, 1.17, 0.16],
      rotation: [Math.PI / 2, 0, -0.08],
    },
    {
      geometry: new THREE.CylinderGeometry(0.12, 0.12, 0.84, 10),
      position: [1.08, 1.37, 0.14],
      rotation: [Math.PI / 2, 0, 0.04],
    },
    // Banderines triangulares colgando del borde frontal del toldo
    { geometry: new THREE.ConeGeometry(0.2, 0.34, 3), position: [-1.05, 2.66, 0.92], rotation: [Math.PI, 0, 0] },
    { geometry: new THREE.ConeGeometry(0.2, 0.34, 3), position: [-0.35, 2.66, 0.92], rotation: [Math.PI, 0, 0] },
    { geometry: new THREE.ConeGeometry(0.2, 0.34, 3), position: [0.35, 2.66, 0.92], rotation: [Math.PI, 0, 0] },
    { geometry: new THREE.ConeGeometry(0.2, 0.34, 3), position: [1.05, 2.66, 0.92], rotation: [Math.PI, 0, 0] },
  ]);
  const trimMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: weaveTex,
      roughness: 0.86,
    })
  );
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.userData.tintSlot = 'trim';
  group.add(trimMesh);

  cachedStallDrapesTemplate = markAsSharedAsset(group);
  return cachedStallDrapesTemplate;
}

function getLowPolyLampTemplate(): THREE.Group {
  if (cachedLowPolyLampTemplate) return cachedLowPolyLampTemplate;

  const group = new THREE.Group();

  // Poste colgante de madera y hierro forjado con jaula abierta centrada en [0.58, 4.12, 0]
  const ironGeo = mergeStaticGeometries([
    { geometry: new THREE.CylinderGeometry(0.28, 0.38, 0.42, 6), position: [-0.25, 0.21, 0] },
    { geometry: new THREE.CylinderGeometry(0.09, 0.14, 4.85, 6), position: [-0.25, 2.62, 0] },
    // Brazo superior volado y escuadra
    { geometry: new THREE.BoxGeometry(1.12, 0.14, 0.14), position: [0.22, 5.02, 0] },
    {
      geometry: new THREE.BoxGeometry(0.55, 0.09, 0.09),
      position: [0.02, 4.76, 0],
      rotation: [0, 0, 0.72],
    },
    // Cadena corta + tejadillo y base de la jaula colgante
    { geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), position: [0.58, 4.8, 0] },
    { geometry: new THREE.ConeGeometry(0.36, 0.28, 6), position: [0.58, 4.54, 0] },
    { geometry: new THREE.CylinderGeometry(0.22, 0.16, 0.1, 6), position: [0.58, 3.82, 0] },
    // Cuatro barrotes finos de la jaula
    { geometry: new THREE.CylinderGeometry(0.022, 0.022, 0.62, 5), position: [0.39, 4.14, 0.18] },
    { geometry: new THREE.CylinderGeometry(0.022, 0.022, 0.62, 5), position: [0.77, 4.14, 0.18] },
    { geometry: new THREE.CylinderGeometry(0.022, 0.022, 0.62, 5), position: [0.39, 4.14, -0.18] },
    { geometry: new THREE.CylinderGeometry(0.022, 0.022, 0.62, 5), position: [0.77, 4.14, -0.18] },
  ]);
  const ironMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#272c36', metalness: 0.58, roughness: 0.55 })
  );
  group.add(new THREE.Mesh(ironGeo, ironMat));

  group.userData.lanternLightAnchor = [0.58, 4.12, 0] as [number, number, number];
  cachedLowPolyLampTemplate = markAsSharedAsset(group);
  return cachedLowPolyLampTemplate;
}

export function isMedievalStallGlbSettled(): boolean {
  return stallGlbLoader.isSettledOrAttempted();
}

export function isMedievalFountainGlbSettled(): boolean {
  return fountainGlbLoader.isSettledOrAttempted();
}

export function isMedievalLampGlbSettled(): boolean {
  return lampGlbLoader.isSettledOrAttempted();
}

export function isCityAtmosphereGlbsSettled(): boolean {
  return (
    isMedievalStallGlbSettled() &&
    isMedievalFountainGlbSettled() &&
    isMedievalLampGlbSettled()
  );
}

export function preloadMedievalStallGlb(): Promise<THREE.Group | null> {
  return stallGlbLoader.load();
}

export function preloadMedievalFountainGlb(): Promise<THREE.Group | null> {
  return fountainGlbLoader.load();
}

export function preloadMedievalLampGlb(): Promise<THREE.Group | null> {
  return lampGlbLoader.load();
}

export function disposeCityAtmosphereGlbAssets(): void {
  stallGlbLoader.disposeCachedAsset();
  fountainGlbLoader.disposeCachedAsset();
  lampGlbLoader.disposeCachedAsset();
}

const fountainBaseSkirtGeo = markGeometryAsShared(
  new THREE.CylinderGeometry(1.06, 0.99, 1.38, 28, 1, true)
);
const fountainBasePoolGeo = markGeometryAsShared(new THREE.PlaneGeometry(1, 1));
const fountainMoteQuadGeo = markGeometryAsShared(new THREE.PlaneGeometry(1, 1));
const fountainWaterDiscGeo = markGeometryAsShared(new THREE.CircleGeometry(1, 28));
const tempFountainDummy = new THREE.Object3D();
const tempFountainInvParentQuat = new THREE.Quaternion();
const tempFountainLocalCamQuat = new THREE.Quaternion();

/**
 * Construye una sola geometría ligera (1 draw call) con los hilos de agua verticales/arqueados
 * cayendo desde el nivel superior hacia el cuenco de la fuente.
 */
function createFountainStreamsGeometry(metrics: FountainWaterMetrics): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vCursor = 0;

  const appendStreamTube = (
    angle: number,
    startR: number,
    endR: number,
    topY: number,
    bottomY: number,
    topRadius: number,
    bottomRadius: number,
    radialSegs: number,
    heightSegs: number
  ) => {
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const tanX = -dirZ;
    const tanZ = dirX;
    const baseVertex = vCursor;

    for (let h = 0; h <= heightSegs; h++) {
      const u = h / heightSegs; // 0 arriba -> 1 abajo
      const rCenter = startR + (endR - startR) * Math.pow(u, 0.62);
      const yCenter = topY - (topY - bottomY) * (u * u * 0.68 + u * 0.32);
      const tubeR = THREE.MathUtils.lerp(topRadius, bottomRadius, u);
      const cx = dirX * rCenter;
      const cz = dirZ * rCenter;
      const vCoord = 1 - u;

      for (let s = 0; s <= radialSegs; s++) {
        const theta = (s / radialSegs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const px = cx + (dirX * cosT + tanX * sinT) * tubeR;
        const pz = cz + (dirZ * cosT + tanZ * sinT) * tubeR;
        positions.push(px, yCenter, pz);
        uvs.push(s / radialSegs, vCoord);
        vCursor++;
      }
    }

    const rowStride = radialSegs + 1;
    for (let h = 0; h < heightSegs; h++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = baseVertex + h * rowStride + s;
        const b = a + rowStride;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
  };

  if (metrics.streamStartRadius <= 0.14) {
    // Hilo vertical central fino cayendo directo al centro del cuenco
    appendStreamTube(
      0,
      0,
      0,
      metrics.streamTopY,
      metrics.basinWaterY - 0.04,
      0.04,
      0.068,
      8,
      6
    );
  } else {
    // 4 hilos delgados y translúcidos cayendo desde el nivel superior hacia el cuenco inferior
    for (let k = 0; k < 4; k++) {
      const ang = k * (Math.PI * 0.5) + Math.PI * 0.25;
      appendStreamTube(
        ang,
        metrics.streamStartRadius,
        metrics.streamEndRadius,
        metrics.streamTopY,
        metrics.basinWaterY - 0.04,
        0.031,
        0.052,
        6,
        6
      );
    }
  }

  // Hilo superior adicional fino cayendo desde el remate alto hacia el cuenco superior (si existe)
  if (metrics.topJetTopY !== null && metrics.upperTierY !== null) {
    if (metrics.topJetStartRadius <= 0.12) {
      appendStreamTube(
        0,
        0,
        0,
        metrics.topJetTopY,
        metrics.upperTierY - 0.03,
        0.028,
        0.046,
        6,
        4
      );
    } else {
      for (let k = 0; k < 4; k++) {
        const ang = k * (Math.PI * 0.5);
        appendStreamTube(
          ang,
          metrics.topJetStartRadius,
          metrics.topJetEndRadius,
          metrics.topJetTopY,
          metrics.upperTierY - 0.03,
          0.022,
          0.036,
          5,
          4
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pequeñas ondas de espuma en los puntos de caída del agua (1 sola geometría fusionada).
 */
function createFountainSplashGeometry(metrics: FountainWaterMetrics): THREE.BufferGeometry {
  const parts: Array<{
    geometry: THREE.BufferGeometry;
    position: [number, number, number];
    rotation: [number, number, number];
  }> = [];

  if (metrics.streamStartRadius <= 0.14) {
    parts.push({
      geometry: new THREE.PlaneGeometry(0.95, 0.95),
      position: [0, metrics.basinWaterY + 0.018, 0],
      rotation: [-Math.PI / 2, 0, 0],
    });
  } else {
    for (let k = 0; k < 4; k++) {
      const ang = k * (Math.PI * 0.5) + Math.PI * 0.25;
      parts.push({
        geometry: new THREE.PlaneGeometry(0.76, 0.76),
        position: [
          Math.cos(ang) * metrics.streamEndRadius,
          metrics.basinWaterY + 0.018,
          Math.sin(ang) * metrics.streamEndRadius,
        ],
        rotation: [-Math.PI / 2, 0, 0],
      });
    }
  }

  return mergeStaticGeometries(parts);
}

interface MagicCircleMoteSpec {
  baseAngle: number;
  radius: number;
  maxHeight: number;
  speed: number;
  phase: number;
  size: number;
  swayAmp: number;
  swayFreq: number;
}

/**
 * Fuente Medieval Central de la Gran Plaza:
 * Incluye un sutil reflejo azulado sobre la base de piedra y partículas luminosas suaves
 * elevándose lentamente desde el anillo del círculo mágico en horario nocturno/vespertino.
 */
export function MedievalCentralFountain({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1.0, 1.0, 1.0],
  timeOfDay = 0,
  isPaused = false,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  timeOfDay?: 0 | 1 | 2;
  isPaused?: boolean;
}) {
  const isMobile = isMobileOptimizationTarget();
  const fountainScene = useSharedGlbAsset(fountainGlbLoader, false);
  const skirtMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const poolMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const motesMeshRef = useRef<THREE.InstancedMesh>(null);
  const basinWaterRef = useRef<THREE.Mesh>(null);
  const basinShimmerRef = useRef<THREE.Mesh>(null);
  const upperWaterRef = useRef<THREE.Mesh>(null);
  const splashMeshRef = useRef<THREE.Mesh>(null);
  const streamMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const shimmerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const splashMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const animTimeRef = useRef(0);

  const instanceClone = useMemo(() => {
    const src = fountainScene || getLowPolyFountainTemplate();
    return src.clone(true);
  }, [fountainScene]);

  const waterMetrics = useMemo<FountainWaterMetrics>(() => {
    const src = fountainScene || getLowPolyFountainTemplate();
    const raw = src.userData?.fountainWaterMetrics as FountainWaterMetrics | undefined;
    return raw || DEFAULT_FOUNTAIN_WATER_METRICS;
  }, [fountainScene]);

  const streamsGeo = useMemo(() => createFountainStreamsGeometry(waterMetrics), [waterMetrics]);
  const splashGeo = useMemo(() => createFountainSplashGeometry(waterMetrics), [waterMetrics]);

  useEffect(() => {
    return () => {
      try {
        streamsGeo.dispose();
      } catch (_) {}
      try {
        splashGeo.dispose();
      } catch (_) {}
    };
  }, [streamsGeo, splashGeo]);

  const localBaseRadius = useMemo(() => {
    const box = new THREE.Box3().setFromObject(instanceClone);
    if (box.isEmpty()) return 4.35;
    const size = box.getSize(new THREE.Vector3());
    return THREE.MathUtils.clamp(Math.max(size.x, size.z) * 0.5, 3.1, 5.2);
  }, [instanceClone]);

  const showMagicAtmosphere = timeOfDay === 2 || timeOfDay === 1;
  const isNight = timeOfDay === 2;
  const isSunset = timeOfDay === 1;
  const baseGlowTex = useMemo(() => getFountainBaseGlowTexture(), []);
  const blueHaloTex = useMemo(() => getSoftRadialHaloTexture('#60c5ff'), []);
  const waterSurfaceTex = useMemo(() => getFountainWaterSurfaceTexture(), []);
  const waterShimmerTex = useMemo(() => getFountainWaterShimmerTexture(), []);
  const streamBaseTex = useMemo(() => getFountainStreamTexture(), []);

  // Clon ligero de la textura del chorro (comparte el mismo canvas) para desplazar UV sin mutar la caché global
  const streamScrollTex = useMemo(() => {
    const cloned = streamBaseTex.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(1, 1.8);
    cloned.needsUpdate = true;
    return cloned;
  }, [streamBaseTex]);

  useEffect(() => {
    return () => {
      try {
        streamScrollTex.dispose();
      } catch (_) {}
    };
  }, [streamScrollTex]);

  useEffect(() => {
    if (streamMatRef.current) {
      streamMatRef.current.blending = isNight
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
      streamMatRef.current.needsUpdate = true;
    }
  }, [isNight]);

  const moteCount = isMobile ? 10 : 16;
  const moteSpecs = useMemo<MagicCircleMoteSpec[]>(() => {
    const specs: MagicCircleMoteSpec[] = [];
    for (let i = 0; i < moteCount; i++) {
      const h1 = ((Math.sin(i * 37.3 + 4.1) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 91.7 + 11.9) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 63.1 + 7.4) * 19531.1173) % 1 + 1) % 1;
      specs.push({
        baseAngle: (i / moteCount) * Math.PI * 2 + (h1 - 0.5) * 0.35,
        // Nacen sobre el anillo del círculo mágico (radios ~4.2 a 7.4 alrededor de la fuente)
        radius: 4.2 + h2 * 3.2,
        maxHeight: 2.9 + h3 * 2.0,
        speed: 0.085 + h1 * 0.055,
        phase: i / moteCount + h2 * 0.25,
        size: 0.34 + h3 * 0.28,
        swayAmp: 0.18 + h1 * 0.22,
        swayFreq: 0.75 + h2 * 0.65,
      });
    }
    return specs;
  }, [moteCount]);

  const moteMat = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: blueHaloTex,
      color: '#bae6fd',
      transparent: true,
      opacity: isNight ? 0.68 : 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
  }, [blueHaloTex, isNight]);

  useEffect(() => {
    return () => {
      try {
        moteMat.dispose();
      } catch (_) {}
    };
  }, [moteMat]);

  const moteArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [fountainMoteQuadGeo, moteMat, moteCount],
    [moteMat, moteCount]
  );

  useFrame((state, delta) => {
    if (!isPaused) {
      animTimeRef.current += Math.min(Math.max(0, delta || 0), 0.05);
    }
    const t = animTimeRef.current;

    // 1. Animación suave de agua en el cuenco y caída vertical del chorro (activa todo el día)
    if (basinWaterRef.current) {
      basinWaterRef.current.rotation.z = t * 0.14;
      basinWaterRef.current.position.y = waterMetrics.basinWaterY + Math.sin(t * 1.7) * 0.008;
    }
    if (basinShimmerRef.current) {
      const rippleBreath = 1 + Math.sin(t * 1.95) * 0.028;
      basinShimmerRef.current.rotation.z = -t * 0.22;
      basinShimmerRef.current.position.y =
        waterMetrics.basinWaterY + 0.012 + Math.cos(t * 1.7) * 0.006;
      basinShimmerRef.current.scale.set(
        waterMetrics.basinWaterRadius * 0.98 * rippleBreath,
        waterMetrics.basinWaterRadius * 0.98 * rippleBreath,
        1
      );
    }
    if (shimmerMatRef.current) {
      const shimmerBase = isNight ? 0.5 : isSunset ? 0.44 : 0.36;
      shimmerMatRef.current.opacity = shimmerBase * (0.86 + 0.14 * Math.sin(t * 2.3));
    }
    if (upperWaterRef.current && waterMetrics.upperTierY !== null) {
      upperWaterRef.current.rotation.z = -t * 0.2;
      upperWaterRef.current.position.y = waterMetrics.upperTierY + Math.sin(t * 2.2) * 0.006;
    }
    // Desplazamiento vertical descendente del hilo de agua
    streamScrollTex.offset.y = (t * 1.45) % 1;
    if (streamMatRef.current) {
      const streamBase = isNight ? 0.58 : isSunset ? 0.54 : 0.5;
      streamMatRef.current.opacity = streamBase * (0.9 + 0.1 * Math.sin(t * 5.2));
    }
    if (splashMeshRef.current && splashMatRef.current) {
      const splashPulse = 0.97 + 0.045 * Math.sin(t * 3.6);
      splashMeshRef.current.scale.set(splashPulse, 1, splashPulse);
      splashMatRef.current.opacity = (isNight ? 0.36 : 0.24) * (0.82 + 0.18 * Math.cos(t * 3.6));
    }

    // 2. Atmósfera nocturna/vespertina de la base y partículas del círculo mágico
    if (!showMagicAtmosphere) return;

    const pulse = 0.9 + 0.1 * Math.sin(t * 1.45);
    if (skirtMatRef.current) {
      skirtMatRef.current.opacity = (isNight ? 0.44 : 0.18) * pulse;
    }
    if (poolMatRef.current) {
      poolMatRef.current.opacity = (isNight ? 0.32 : 0.12) * pulse;
    }

    const mesh = motesMeshRef.current;
    if (!mesh) return;
    if (mesh.parent) {
      mesh.parent.getWorldQuaternion(tempFountainInvParentQuat).invert();
      tempFountainLocalCamQuat.copy(tempFountainInvParentQuat).multiply(state.camera.quaternion);
    } else {
      tempFountainLocalCamQuat.copy(state.camera.quaternion);
    }

    for (let i = 0; i < moteSpecs.length; i++) {
      const m = moteSpecs[i];
      const progress = (t * m.speed + m.phase) % 1;
      const angle = m.baseAngle + t * 0.075 + Math.sin(t * m.swayFreq + i) * 0.08;
      const r = m.radius + Math.sin(t * m.swayFreq * 0.8 + i * 1.7) * m.swayAmp;
      const y = 0.08 + progress * m.maxHeight;
      // Envolvente suave al nacer y al desvanecerse arriba
      const envelope = Math.pow(Math.sin(progress * Math.PI), 0.75);
      const twinkle = 0.86 + 0.14 * Math.sin(t * 2.8 + i * 2.3);
      const s = m.size * envelope * twinkle;

      tempFountainDummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      tempFountainDummy.quaternion.copy(tempFountainLocalCamQuat);
      tempFountainDummy.scale.set(s, s, 1);
      tempFountainDummy.updateMatrix();
      mesh.setMatrixAt(i, tempFountainDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const worldBaseRadius = localBaseRadius * ((scale[0] + scale[2]) * 0.5);

  return (
    <group position={position} rotation={rotation}>
      <primitive object={instanceClone} scale={scale} position={[0, 0, 0]} />

      {/* Agua animada translúcida en el cuenco e hilo vertical cayendo desde el nivel superior */}
      <group scale={scale}>
        {/* Plano circular translúcido de agua celeste en el cuenco principal */}
        <mesh
          ref={basinWaterRef}
          geometry={fountainWaterDiscGeo}
          position={[0, waterMetrics.basinWaterY, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[waterMetrics.basinWaterRadius, waterMetrics.basinWaterRadius, 1]}
          renderOrder={3}
          raycast={NOOP_LAMP_RAYCAST}
        >
          <meshLambertMaterial
            map={waterSurfaceTex}
            color={isNight ? '#7dd3fc' : isSunset ? '#93c5fd' : '#bae6fd'}
            emissive={isNight ? '#0c4a6e' : '#0369a1'}
            emissiveIntensity={isNight ? 0.55 : isSunset ? 0.3 : 0.22}
            transparent
            opacity={isNight ? 0.78 : 0.82}
            depthWrite={false}
          />
        </mesh>

        {/* Capa aditiva ligera de ondas y reflejos giratorios sobre el cuenco */}
        <mesh
          ref={basinShimmerRef}
          geometry={fountainWaterDiscGeo}
          position={[0, waterMetrics.basinWaterY + 0.012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[waterMetrics.basinWaterRadius * 0.98, waterMetrics.basinWaterRadius * 0.98, 1]}
          renderOrder={4}
          raycast={NOOP_LAMP_RAYCAST}
        >
          <meshBasicMaterial
            ref={shimmerMatRef}
            map={waterShimmerTex}
            color={isNight ? '#bae6fd' : '#e0f2fe'}
            transparent
            opacity={isNight ? 0.52 : 0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Espejo de agua en el nivel superior (cuando la fuente tiene cuenco alto) */}
        {waterMetrics.upperTierY !== null && waterMetrics.upperTierRadius > 0.2 && (
          <mesh
            ref={upperWaterRef}
            geometry={fountainWaterDiscGeo}
            position={[0, waterMetrics.upperTierY, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[waterMetrics.upperTierRadius, waterMetrics.upperTierRadius, 1]}
            renderOrder={3}
            raycast={NOOP_LAMP_RAYCAST}
          >
            <meshLambertMaterial
              map={waterSurfaceTex}
              color={isNight ? '#7dd3fc' : '#bae6fd'}
              emissive={isNight ? '#0c4a6e' : '#0369a1'}
              emissiveIntensity={isNight ? 0.55 : 0.24}
              transparent
              opacity={0.78}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Hilo(s) de agua vertical fino y translúcido cayendo desde el nivel superior hacia el centro */}
        <mesh
          geometry={streamsGeo}
          renderOrder={5}
          raycast={NOOP_LAMP_RAYCAST}
        >
          <meshBasicMaterial
            ref={streamMatRef}
            map={streamScrollTex}
            color={isNight ? '#93c5fd' : isSunset ? '#7dd3fc' : '#58c4f6'}
            transparent
            opacity={isNight ? 0.58 : isSunset ? 0.54 : 0.5}
            blending={isNight ? THREE.AdditiveBlending : THREE.NormalBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>

        {/* Espuma suave azulada donde el hilo de agua cae sobre el cuenco */}
        <mesh
          ref={splashMeshRef}
          geometry={splashGeo}
          renderOrder={5}
          raycast={NOOP_LAMP_RAYCAST}
        >
          <meshBasicMaterial
            ref={splashMatRef}
            map={blueHaloTex}
            color={isNight ? '#bae6fd' : '#7dd3fc'}
            transparent
            opacity={isNight ? 0.36 : 0.24}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {showMagicAtmosphere && (
        <>
          {/* Leve reflejo/brillo azulado bañado sobre la base de piedra de la fuente */}
          <mesh
            geometry={fountainBaseSkirtGeo}
            position={[0, 0.72, 0]}
            scale={[worldBaseRadius * 0.99, 1, worldBaseRadius * 0.99]}
            renderOrder={4}
            raycast={NOOP_LAMP_RAYCAST}
          >
            <meshBasicMaterial
              ref={skirtMatRef}
              map={baseGlowTex}
              color="#7dd3fc"
              transparent
              opacity={isNight ? 0.44 : 0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>

          {/* Suave halo de rebote azulado en la unión de la piedra con el círculo mágico */}
          <mesh
            geometry={fountainBasePoolGeo}
            position={[0, 0.024, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[worldBaseRadius * 2.55, worldBaseRadius * 2.55, 1]}
            renderOrder={3}
            raycast={NOOP_LAMP_RAYCAST}
          >
            <meshBasicMaterial
              ref={poolMatRef}
              map={blueHaloTex}
              color="#38bdf8"
              transparent
              opacity={isNight ? 0.32 : 0.12}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>

          {/* Partículas luminosas azul claro flotando lentamente hacia arriba desde el anillo mágico */}
          <instancedMesh
            ref={motesMeshRef}
            args={moteArgs}
            frustumCulled={false}
            renderOrder={5}
            raycast={NOOP_LAMP_RAYCAST}
          />
        </>
      )}
    </group>
  );
}

// ========================================================
// GEOMETRÍAS Y MATERIALES COMPARTIDOS PARA ATMÓSFERA Y ESTRUCTURAS
// ========================================================
const lampQuadGeo = markGeometryAsShared(new THREE.PlaneGeometry(1, 1));
const lampGroundPoolGeo = markGeometryAsShared(new THREE.PlaneGeometry(7.2, 7.2));
const lampFlameMatCache = new Map<string, THREE.MeshBasicMaterial>();
const lampCoreMatCache = new Map<string, THREE.MeshBasicMaterial>();
const lampHaloMatCache = new Map<string, THREE.MeshBasicMaterial>();
const lampGroundPoolMatCache = new Map<string, THREE.MeshBasicMaterial>();
const DEFAULT_LAMP_ANCHOR: [number, number, number] = [0, 4.12, 0];
const NOOP_LAMP_RAYCAST = () => {};

// Variables scratch pre-alocadas a nivel de módulo para animar llamas/halos sin asignaciones en useFrame
const tempLampDummy = new THREE.Object3D();
const tempLampTiltQuat = new THREE.Quaternion();
const tempLampFinalQuat = new THREE.Quaternion();
const tempLampZAxis = new THREE.Vector3(0, 0, 1);

function getLampFlameMat(timeOfDay: 0 | 1 | 2): THREE.MeshBasicMaterial {
  const flameTex = getOrganicFlameTexture('lantern');
  const key = `flame_${timeOfDay}`;
  let mat = lampFlameMatCache.get(key);
  if (!mat) {
    mat = markMaterialAsShared(
      new THREE.MeshBasicMaterial({
        map: flameTex,
        color: '#ffd89a',
        transparent: true,
        opacity: timeOfDay === 2 ? 0.96 : timeOfDay === 1 ? 0.9 : 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    lampFlameMatCache.set(key, mat);
  } else if (mat.map !== flameTex) {
    mat.map = flameTex;
    mat.needsUpdate = true;
  }
  return mat;
}

function getLampCoreMat(timeOfDay: 0 | 1 | 2): THREE.MeshBasicMaterial {
  const coreTex = getOrganicFlameTexture('core');
  const key = `core_${timeOfDay}`;
  let mat = lampCoreMatCache.get(key);
  if (!mat) {
    mat = markMaterialAsShared(
      new THREE.MeshBasicMaterial({
        map: coreTex,
        color: '#fff8dc',
        transparent: true,
        opacity: timeOfDay === 2 ? 0.95 : timeOfDay === 1 ? 0.85 : 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    lampCoreMatCache.set(key, mat);
  } else if (mat.map !== coreTex) {
    mat.map = coreTex;
    mat.needsUpdate = true;
  }
  return mat;
}

function getLampHaloMat(lightColor: string, timeOfDay: 0 | 1 | 2): THREE.MeshBasicMaterial {
  const haloTex = getSoftRadialHaloTexture(lightColor);
  const key = `${lightColor}_${timeOfDay}`;
  let mat = lampHaloMatCache.get(key);
  if (!mat) {
    mat = markMaterialAsShared(
      new THREE.MeshBasicMaterial({
        map: haloTex,
        color: '#ffbe66',
        transparent: true,
        opacity: timeOfDay === 2 ? 0.82 : timeOfDay === 1 ? 0.58 : 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    lampHaloMatCache.set(key, mat);
  } else if (mat.map !== haloTex) {
    mat.map = haloTex;
    mat.needsUpdate = true;
  }
  return mat;
}

function getLampGroundPoolMat(timeOfDay: 0 | 1 | 2): THREE.MeshBasicMaterial {
  const glowTex = getWarmLightGlowTexture('#ff9f38');
  const key = `pool_${timeOfDay}`;
  let mat = lampGroundPoolMatCache.get(key);
  if (!mat) {
    mat = markMaterialAsShared(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffab44',
        transparent: true,
        opacity: timeOfDay === 2 ? 0.32 : timeOfDay === 1 ? 0.18 : 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    lampGroundPoolMatCache.set(key, mat);
  } else if (mat.map !== glowTex) {
    mat.map = glowTex;
    mat.needsUpdate = true;
  }
  return mat;
}

const obeliskGeos = {
  baseLower: markGeometryAsShared(new THREE.CylinderGeometry(3.2, 3.6, 0.4, 24)),
  baseUpper: markGeometryAsShared(new THREE.CylinderGeometry(2.5, 2.9, 0.3, 24)),
  dialPlate: markGeometryAsShared(new THREE.CircleGeometry(2.2, 24)),
  shaft: markGeometryAsShared(new THREE.CylinderGeometry(0.4, 0.85, 7.2, 4)),
  cap: markGeometryAsShared(new THREE.ConeGeometry(0.55, 1.4, 4)),
  gnomon: markGeometryAsShared(new THREE.CylinderGeometry(0.06, 0.1, 3.2, 8)),
};

const obeliskMats = {
  baseLower: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 })),
  baseUpper: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })),
  dialPlate: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.7, roughness: 0.3 })),
  shaft: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7, metalness: 0.2 })),
  cap: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.9, roughness: 0.15 })),
  gnomon: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.85, roughness: 0.2 })),
};

const forgeDetailGeos = {
  chimney: markGeometryAsShared(new THREE.BoxGeometry(1.8, 5.0, 1.8)),
  chimneyCap: markGeometryAsShared(new THREE.ConeGeometry(1.4, 1.0, 8)),
  hearth: markGeometryAsShared(new THREE.BoxGeometry(2.4, 2.4, 2.4)),
  fireOpening: markGeometryAsShared(new THREE.PlaneGeometry(1.4, 1.2)),
  anvilStump: markGeometryAsShared(new THREE.CylinderGeometry(0.5, 0.6, 0.9, 12)),
  anvilBody: markGeometryAsShared(new THREE.BoxGeometry(0.7, 0.4, 1.2)),
  anvilHorn: markGeometryAsShared(new THREE.ConeGeometry(0.3, 0.5, 10)),
};

const forgeDetailMats = {
  chimney: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 })),
  chimneyCap: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 })),
  hearth: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.95 })),
  fireGlow: markMaterialAsShared(new THREE.MeshBasicMaterial({ color: '#ea580c' })),
  anvilStump: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 })),
  anvilSteel: markMaterialAsShared(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.25 })),
};

const citadelBackdropGeos = {
  ground: markGeometryAsShared(new THREE.PlaneGeometry(340, 110)),
  curtainWall: markGeometryAsShared(new THREE.BoxGeometry(84, 16, 12)),
  curtainCornice: markGeometryAsShared(new THREE.BoxGeometry(86, 1.5, 13.4)),
  merlon: markGeometryAsShared(new THREE.BoxGeometry(4.5, 2.5, 12.5)),
  mainKeep: markGeometryAsShared(new THREE.CylinderGeometry(10, 12, 26, 16)),
  mainKeepCollar: markGeometryAsShared(new THREE.CylinderGeometry(11.3, 10.6, 2.2, 16)),
  mainRoof: markGeometryAsShared(new THREE.ConeGeometry(12.6, 14, 16)),
  sideTower: markGeometryAsShared(new THREE.CylinderGeometry(6.5, 7.5, 24, 16)),
  sideTowerCollar: markGeometryAsShared(new THREE.CylinderGeometry(7.4, 6.8, 1.8, 16)),
  sideRoof: markGeometryAsShared(new THREE.ConeGeometry(8.5, 10, 16)),
  flagPole: markGeometryAsShared(new THREE.CylinderGeometry(0.1, 0.15, 6, 6)),
  flagCloth: markGeometryAsShared(new THREE.BoxGeometry(2.2, 1.4, 0.05)),
  mountainPrimaryA: createSculptedMountainGeometry(46, 68, 9, 4, 1.2),
  mountainPrimaryB: createSculptedMountainGeometry(44, 62, 10, 4, 4.7),
  mountainShoulder: createSculptedMountainGeometry(36, 44, 8, 3, 8.3),
};

const citadelBackdropMats = {
  ground: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#465445', roughness: 0.96 })
  ),
  stoneLight: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#a8b4c4', roughness: 0.9 })
  ),
  stoneDark: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#8391a3', roughness: 0.92 })
  ),
  keepWall: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#94a2b4', roughness: 0.88 })
  ),
  mainRoof: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#c48d8c', roughness: 0.82 })
  ),
  sideRoof: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#cfa09b', roughness: 0.8 })
  ),
  flagPole: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#6b4a33', roughness: 0.85 })
  ),
  flagCloth: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#b44646', roughness: 0.72 })
  ),
  mountainMain: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#7c8694',
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
    })
  ),
  mountainFar: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#919cab',
      vertexColors: true,
      roughness: 0.98,
      metalness: 0.0,
    })
  ),
};

const CITADEL_MERLON_X = [-36, -24, -12, 0, 12, 24, 36];
const CITADEL_TOWER_X = [-38, 38];

export interface MedievalBannerPlacement {
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  variant: MedievalBannerVariant;
  phase?: number;
}

const bannerRodGeo = markGeometryAsShared(
  mergeStaticGeometries([
    // Travesaño horizontal de hierro/madera (ancho normalizado 1.08)
    {
      geometry: new THREE.CylinderGeometry(0.045, 0.045, 1.12, 6),
      position: [0, 0.02, 0],
      rotation: [0, 0, Math.PI / 2],
    },
    // Remates dorados en los extremos del travesaño
    { geometry: new THREE.SphereGeometry(0.072, 6, 6), position: [-0.57, 0.02, 0] },
    { geometry: new THREE.SphereGeometry(0.072, 6, 6), position: [0.57, 0.02, 0] },
    // Dos soportes cortos anclados hacia el muro (-Z)
    { geometry: new THREE.BoxGeometry(0.06, 0.06, 0.34), position: [-0.36, 0.02, -0.17] },
    { geometry: new THREE.BoxGeometry(0.06, 0.06, 0.34), position: [0.36, 0.02, -0.17] },
  ])
);

const bannerRodMat = markMaterialAsShared(
  new THREE.MeshLambertMaterial({ color: '#9c7a3c' })
);

const tempBannerDummy = new THREE.Object3D();

function createWavingBannerGeometry(): {
  geometry: THREE.PlaneGeometry;
  basePositions: Float32Array;
} {
  // Geometría simple de tela (2x6 segmentos = solo 21 vértices / 24 triángulos)
  const geometry = new THREE.PlaneGeometry(1, 1, 2, 6);
  // Borde superior fijado en y = 0; la tela cuelga hacia abajo hasta y = -1
  geometry.translate(0, -0.5, 0);
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const basePositions = new Float32Array(posAttr.array.length);
  basePositions.set(posAttr.array as Float32Array);
  return { geometry, basePositions };
}

function updateBannerWaveVertices(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  t: number,
  phaseOffset: number,
  windStrength: number
): void {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  for (let i = 0; i < arr.length; i += 3) {
    const bx = basePositions[i];
    const by = basePositions[i + 1]; // 0 en la barra superior -> -1 en la punta inferior
    const bz = basePositions[i + 2];
    const drop = Math.max(0, -by);
    const pinWeight = Math.pow(drop, 1.42);
    const waveZ =
      (Math.sin(t * 2.05 + phaseOffset - drop * 4.1 + bx * 1.35) * 0.052 +
        Math.cos(t * 1.25 + phaseOffset * 1.3 - drop * 2.3) * 0.022) *
      pinWeight *
      windStrength;
    const flutterX =
      Math.sin(t * 1.6 + phaseOffset - drop * 2.7) * 0.012 * pinWeight * windStrength;
    arr[i] = bx + flutterX;
    arr[i + 1] = by;
    arr[i + 2] = bz + waveZ;
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

/**
 * Estandartes medievales de tela (azul real con borde dorado / rojo carmesí) instanciados
 * con geometría simple (21 vértices), material ligero Lambert y ondeo suave con el viento.
 */
export const WavingMedievalBanners = React.memo(function WavingMedievalBanners({
  banners,
  isPaused = false,
  windStrength = 1.0,
}: {
  banners: MedievalBannerPlacement[];
  isPaused?: boolean;
  windStrength?: number;
}) {
  const rodMeshRef = useRef<THREE.InstancedMesh>(null);
  const blueMeshRef = useRef<THREE.InstancedMesh>(null);
  const crimsonMeshRef = useRef<THREE.InstancedMesh>(null);
  const animTimeRef = useRef(0);

  const blueBanners = useMemo(
    () => banners.filter((b) => b.variant === 'royal_blue'),
    [banners]
  );
  const crimsonBanners = useMemo(
    () => banners.filter((b) => b.variant === 'crimson'),
    [banners]
  );

  const blueTex = useMemo(() => getMedievalBannerTexture('royal_blue'), []);
  const crimsonTex = useMemo(() => getMedievalBannerTexture('crimson'), []);

  const blueClothData = useMemo(() => createWavingBannerGeometry(), []);
  const crimsonClothData = useMemo(() => createWavingBannerGeometry(), []);

  const blueMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        map: blueTex,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
      }),
    [blueTex]
  );
  const crimsonMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        map: crimsonTex,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
      }),
    [crimsonTex]
  );

  useEffect(() => {
    return () => {
      try {
        blueClothData.geometry.dispose();
      } catch (_) {}
      try {
        crimsonClothData.geometry.dispose();
      } catch (_) {}
      try {
        blueMat.dispose();
      } catch (_) {}
      try {
        crimsonMat.dispose();
      } catch (_) {}
    };
  }, [blueClothData, crimsonClothData, blueMat, crimsonMat]);

  const rodArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [bannerRodGeo, bannerRodMat, Math.max(1, banners.length)],
    [banners.length]
  );
  const blueArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [blueClothData.geometry, blueMat, Math.max(1, blueBanners.length)],
    [blueClothData.geometry, blueMat, blueBanners.length]
  );
  const crimsonArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [crimsonClothData.geometry, crimsonMat, Math.max(1, crimsonBanners.length)],
    [crimsonClothData.geometry, crimsonMat, crimsonBanners.length]
  );

  // Posicionar las barras de sujeción estáticas una sola vez
  useEffect(() => {
    const rodMesh = rodMeshRef.current;
    if (!rodMesh || banners.length === 0) return;
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      tempBannerDummy.position.set(b.position[0], b.position[1], b.position[2]);
      tempBannerDummy.rotation.set(0, b.rotationY, 0, 'YXZ');
      tempBannerDummy.scale.set(b.width, b.width, b.width);
      tempBannerDummy.updateMatrix();
      rodMesh.setMatrixAt(i, tempBannerDummy.matrix);
    }
    rodMesh.instanceMatrix.needsUpdate = true;
    rodMesh.computeBoundingSphere();
  }, [banners, rodArgs]);

  // Inicializar matrices base de los paños antes del primer frame
  useEffect(() => {
    const applyInitial = (
      mesh: THREE.InstancedMesh | null,
      list: MedievalBannerPlacement[]
    ) => {
      if (!mesh || list.length === 0) return;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        tempBannerDummy.position.set(b.position[0], b.position[1], b.position[2]);
        tempBannerDummy.rotation.set(-0.035, b.rotationY, 0, 'YXZ');
        tempBannerDummy.scale.set(b.width, b.height, b.width);
        tempBannerDummy.updateMatrix();
        mesh.setMatrixAt(i, tempBannerDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    applyInitial(blueMeshRef.current, blueBanners);
    applyInitial(crimsonMeshRef.current, crimsonBanners);
  }, [blueBanners, crimsonBanners, blueArgs, crimsonArgs]);

  useFrame((_, delta) => {
    if (isPaused || banners.length === 0) return;
    const clampedDelta = Math.min(Math.max(0, delta || 0), 0.05);
    animTimeRef.current += clampedDelta;
    const t = animTimeRef.current;

    if (blueBanners.length > 0 && blueMeshRef.current) {
      updateBannerWaveVertices(
        blueClothData.geometry,
        blueClothData.basePositions,
        t,
        0.0,
        windStrength
      );
      for (let i = 0; i < blueBanners.length; i++) {
        const b = blueBanners[i];
        const ph = b.phase ?? i * 1.17;
        const tiltOut = (0.035 + Math.sin(t * 1.45 + ph) * 0.022) * windStrength;
        const swaySide = Math.sin(t * 1.15 + ph * 1.4) * 0.016 * windStrength;
        tempBannerDummy.position.set(b.position[0], b.position[1], b.position[2]);
        tempBannerDummy.rotation.set(-tiltOut, b.rotationY, swaySide, 'YXZ');
        tempBannerDummy.scale.set(b.width, b.height, b.width);
        tempBannerDummy.updateMatrix();
        blueMeshRef.current.setMatrixAt(i, tempBannerDummy.matrix);
      }
      blueMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (crimsonBanners.length > 0 && crimsonMeshRef.current) {
      updateBannerWaveVertices(
        crimsonClothData.geometry,
        crimsonClothData.basePositions,
        t,
        1.85,
        windStrength
      );
      for (let i = 0; i < crimsonBanners.length; i++) {
        const b = crimsonBanners[i];
        const ph = b.phase ?? i * 1.31 + 0.8;
        const tiltOut = (0.035 + Math.sin(t * 1.45 + ph) * 0.022) * windStrength;
        const swaySide = Math.sin(t * 1.15 + ph * 1.4) * 0.016 * windStrength;
        tempBannerDummy.position.set(b.position[0], b.position[1], b.position[2]);
        tempBannerDummy.rotation.set(-tiltOut, b.rotationY, swaySide, 'YXZ');
        tempBannerDummy.scale.set(b.width, b.height, b.width);
        tempBannerDummy.updateMatrix();
        crimsonMeshRef.current.setMatrixAt(i, tempBannerDummy.matrix);
      }
      crimsonMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (banners.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={rodMeshRef}
        args={rodArgs}
        frustumCulled={false}
        raycast={NOOP_LAMP_RAYCAST}
      />
      {blueBanners.length > 0 && (
        <instancedMesh
          ref={blueMeshRef}
          args={blueArgs}
          frustumCulled={false}
          raycast={NOOP_LAMP_RAYCAST}
        />
      )}
      {crimsonBanners.length > 0 && (
        <instancedMesh
          ref={crimsonMeshRef}
          args={crimsonArgs}
          frustumCulled={false}
          raycast={NOOP_LAMP_RAYCAST}
        />
      )}
    </group>
  );
});

const CITADEL_WALL_BANNERS: MedievalBannerPlacement[] = [
  // Estandartes colgando sobre la muralla cortina del castillo del fondo
  { position: [-24, 12.6, 6.45], rotationY: 0, width: 4.2, height: 9.4, variant: 'royal_blue', phase: 0.2 },
  { position: [-10, 12.6, 6.45], rotationY: 0, width: 4.2, height: 9.4, variant: 'crimson', phase: 1.4 },
  { position: [10, 12.6, 6.45], rotationY: 0, width: 4.2, height: 9.4, variant: 'crimson', phase: 2.3 },
  { position: [24, 12.6, 6.45], rotationY: 0, width: 4.2, height: 9.4, variant: 'royal_blue', phase: 3.1 },
  // Estandartes en las dos torres laterales y la torre del homenaje central
  { position: [-38, 19.6, 9.45], rotationY: 0, width: 3.5, height: 8.2, variant: 'royal_blue', phase: 0.9 },
  { position: [38, 19.6, 9.45], rotationY: 0, width: 3.5, height: 8.2, variant: 'royal_blue', phase: 2.7 },
  { position: [0, 27.6, 7.1], rotationY: 0, width: 4.5, height: 10.0, variant: 'crimson', phase: 1.9 },
];

const CITADEL_MOUNTAIN_SPECS: Array<{
  pos: [number, number, number];
  scale: [number, number, number];
  rotY: number;
  variant: 'A' | 'B' | 'SHOULDER';
  isFar?: boolean;
}> = [
  // Cordillera principal esculpida (reemplaza los 4 conos marrones planos)
  { pos: [-124, 29, -156], scale: [1.12, 1.04, 1.05], rotY: 0.4, variant: 'A' },
  { pos: [-54, 31, -158], scale: [1.05, 1.12, 0.96], rotY: 1.9, variant: 'B' },
  { pos: [48, 30, -155], scale: [1.08, 1.08, 1.02], rotY: 3.1, variant: 'A' },
  { pos: [116, 28, -152], scale: [1.14, 0.98, 1.08], rotY: 4.5, variant: 'B' },
  // Estribaciones y picos secundarios más lejanos para silueta de cordillera continua
  { pos: [-88, 22, -166], scale: [1.22, 1.12, 1.15], rotY: 2.4, variant: 'SHOULDER', isFar: true },
  { pos: [-4, 24, -172], scale: [1.32, 1.18, 1.18], rotY: 0.9, variant: 'SHOULDER', isFar: true },
  { pos: [84, 21, -165], scale: [1.24, 1.08, 1.12], rotY: 5.1, variant: 'SHOULDER', isFar: true },
  { pos: [-156, 20, -138], scale: [1.18, 0.96, 1.1], rotY: 1.2, variant: 'SHOULDER', isFar: true },
  { pos: [152, 20, -136], scale: [1.18, 0.94, 1.1], rotY: 3.8, variant: 'SHOULDER', isFar: true },
];

const skyDomeGeo = markGeometryAsShared(new THREE.SphereGeometry(235, 24, 16));
const horizonHazeGeo = markGeometryAsShared(new THREE.CylinderGeometry(132, 132, 54, 48, 1, true));
const nightAtmosphereQuadGeo = markGeometryAsShared(new THREE.PlaneGeometry(1, 1));
const tempStarDummy = new THREE.Object3D();
const tempStarColor = new THREE.Color();
const tempFireflyDummy = new THREE.Object3D();
const tempFireflyColor = new THREE.Color();

interface NightStarSpec {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  baseSize: number;
  twinkleSpeed: number;
  phase: number;
  colorHex: string;
}

const NIGHT_STAR_PALETTE = ['#f1f5ff', '#e0f2fe', '#bfdbfe', '#f8fafc', '#fef3c7'];

/**
 * Estrellas pequeñas y discretas parpadeando suavemente en la parte superior del cielo nocturno
 * (1 sola llamada InstancedMesh, sin fog y detrás de las montañas para oclusión natural).
 */
const NightSkyTwinklingStars = React.memo(function NightSkyTwinklingStars({
  isPaused = false,
}: {
  isPaused?: boolean;
}) {
  const isMobile = isMobileOptimizationTarget();
  const starCount = isMobile ? 32 : 56;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const animTimeRef = useRef(0);
  const accumRef = useRef(0.05);

  const starTex = useMemo(() => getSoftRadialHaloTexture('#f0f6ff'), []);
  const starMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: starTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        fog: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [starTex]
  );

  useEffect(() => {
    return () => {
      try {
        starMat.dispose();
      } catch (_) {}
    };
  }, [starMat]);

  const starSpecs = useMemo<NightStarSpec[]>(() => {
    const list: NightStarSpec[] = [];
    const radius = 218;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < starCount; i++) {
      const h1 = ((Math.sin(i * 127.1 + 19.3) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 269.5 + 7.1) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 61.3 + 41.7) * 19531.1173) % 1 + 1) % 1;
      const h4 = ((Math.sin(i * 93.7 + 13.9) * 15913.2173) % 1 + 1) % 1;

      const az = (i / starCount) * Math.PI * 2 + (h1 - 0.5) * 0.42;
      // 70% en la franja superior visible en 3ª persona (14°–31°), 30% más altas hacia el cenit (31°–58°)
      const el =
        i % 10 < 7 ? 0.245 + h2 * 0.295 : 0.54 + h2 * 0.47;

      const cosEl = Math.cos(el);
      const x = radius * cosEl * Math.cos(az);
      const y = radius * Math.sin(el);
      const z = radius * cosEl * Math.sin(az);

      dummy.position.set(x, y, z);
      dummy.lookAt(0, 0, 0);

      list.push({
        x,
        y,
        z,
        qx: dummy.quaternion.x,
        qy: dummy.quaternion.y,
        qz: dummy.quaternion.z,
        qw: dummy.quaternion.w,
        baseSize: 1.05 + h3 * 1.35,
        twinkleSpeed: 0.8 + h4 * 1.5,
        phase: h1 * Math.PI * 2,
        colorHex: NIGHT_STAR_PALETTE[i % NIGHT_STAR_PALETTE.length],
      });
    }
    return list;
  }, [starCount]);

  const starArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [nightAtmosphereQuadGeo, starMat, starCount],
    [starMat, starCount]
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < starSpecs.length; i++) {
      const s = starSpecs[i];
      tempStarDummy.position.set(s.x, s.y, s.z);
      tempStarDummy.quaternion.set(s.qx, s.qy, s.qz, s.qw);
      tempStarDummy.scale.set(s.baseSize, s.baseSize, 1);
      tempStarDummy.updateMatrix();
      mesh.setMatrixAt(i, tempStarDummy.matrix);
      tempStarColor.set(s.colorHex);
      mesh.setColorAt(i, tempStarColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [starSpecs, starArgs]);

  useFrame((_, delta) => {
    if (isPaused || !meshRef.current) return;
    const clampedDelta = Math.min(Math.max(0, delta || 0), 0.05);
    animTimeRef.current += clampedDelta;
    accumRef.current += clampedDelta;
    if (accumRef.current < 1 / 24) return;
    accumRef.current = 0;

    const t = animTimeRef.current;
    const mesh = meshRef.current;
    for (let i = 0; i < starSpecs.length; i++) {
      const s = starSpecs[i];
      const wave = 0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase);
      const curSize = s.baseSize * (0.62 + 0.44 * wave);
      tempStarDummy.position.set(s.x, s.y, s.z);
      tempStarDummy.quaternion.set(s.qx, s.qy, s.qz, s.qw);
      tempStarDummy.scale.set(curSize, curSize, 1);
      tempStarDummy.updateMatrix();
      mesh.setMatrixAt(i, tempStarDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={starArgs}
      frustumCulled={false}
      renderOrder={-8}
      raycast={NOOP_LAMP_RAYCAST}
    />
  );
});

interface NightFireflySpec {
  baseX: number;
  baseY: number;
  baseZ: number;
  ampX: number;
  ampY: number;
  ampZ: number;
  freqX: number;
  freqY: number;
  freqZ: number;
  phaseX: number;
  phaseY: number;
  phaseZ: number;
  blinkFreq: number;
  blinkPhase: number;
  baseSize: number;
  colorHex: string;
}

const NIGHT_FIREFLY_WARM_COLORS = ['#ffd685', '#ffbe5c', '#ffe6a8'];
const NIGHT_FIREFLY_COOL_COLORS = ['#93c5fd', '#bae6fd', '#7dd3fc'];

/**
 * Conteo bajo de luciérnagas y motas cálidas/azuladas diminutas flotando lentamente
 * por la plaza durante la noche (1 sola llamada InstancedMesh para preservar los FPS).
 */
export const NightPlazaFireflies = React.memo(function NightPlazaFireflies({
  isPaused = false,
  particleScale = 1,
}: {
  isPaused?: boolean;
  particleScale?: number;
}) {
  const isMobile = isMobileOptimizationTarget();
  const count = Math.max(8, Math.round((isMobile ? 14 : 26) * particleScale));
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const animTimeRef = useRef(0);
  const mobileAccumRef = useRef(0);

  const glowTex = useMemo(() => getSoftRadialHaloTexture('#ffffff'), []);
  const fireflyMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [glowTex]
  );

  useEffect(() => {
    return () => {
      try {
        fireflyMat.dispose();
      } catch (_) {}
    };
  }, [fireflyMat]);

  const specs = useMemo<NightFireflySpec[]>(() => {
    const out: NightFireflySpec[] = [];
    for (let i = 0; i < count; i++) {
      const h1 = ((Math.sin(i * 43.7 + 5.1) * 43758.5453) % 1 + 1) % 1;
      const h2 = ((Math.sin(i * 89.3 + 17.4) * 29713.1729) % 1 + 1) % 1;
      const h3 = ((Math.sin(i * 131.9 + 2.7) * 19531.1173) % 1 + 1) % 1;
      const h4 = ((Math.sin(i * 71.1 + 31.2) * 15913.2173) % 1 + 1) % 1;

      // 65% alrededor de la Gran Plaza del Mercado y bulevar central; 35% en plazas laterales
      const isCentral = i % 10 < 7;
      let bx = isCentral ? (h1 - 0.5) * 44 : (h1 - 0.5) * 84;
      let bz = isCentral ? -24 + h2 * 56 : -30 + h2 * 70;

      // Evitar el interior sólido de la fuente central y la zona interior del coliseo
      const distCenter = Math.hypot(bx, bz);
      if (distCenter < 5.0) {
        const ang = h3 * Math.PI * 2;
        bx = Math.cos(ang) * (5.6 + h4 * 4.2);
        bz = Math.sin(ang) * (5.6 + h4 * 4.2);
      }
      if (bz < -32 && Math.abs(bx) < 18) {
        bz = -26 + h2 * 10;
      }

      const isWarm = i % 5 < 3;
      const colorHex = isWarm
        ? NIGHT_FIREFLY_WARM_COLORS[i % NIGHT_FIREFLY_WARM_COLORS.length]
        : NIGHT_FIREFLY_COOL_COLORS[i % NIGHT_FIREFLY_COOL_COLORS.length];

      out.push({
        baseX: bx,
        baseY: 0.75 + h3 * 3.15,
        baseZ: bz,
        ampX: 0.9 + h1 * 1.4,
        ampY: 0.32 + h4 * 0.52,
        ampZ: 0.9 + h2 * 1.4,
        freqX: 0.22 + h3 * 0.22,
        freqY: 0.28 + h4 * 0.26,
        freqZ: 0.2 + h1 * 0.24,
        phaseX: h1 * Math.PI * 2,
        phaseY: h2 * Math.PI * 2,
        phaseZ: h3 * Math.PI * 2,
        blinkFreq: 0.85 + h4 * 1.15,
        blinkPhase: h2 * Math.PI * 2,
        baseSize: 0.24 + h4 * 0.18,
        colorHex,
      });
    }
    return out;
  }, [count]);

  const fireflyArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [nightAtmosphereQuadGeo, fireflyMat, count],
    [fireflyMat, count]
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < specs.length; i++) {
      const f = specs[i];
      tempFireflyDummy.position.set(f.baseX, f.baseY, f.baseZ);
      tempFireflyDummy.scale.set(f.baseSize, f.baseSize, 1);
      tempFireflyDummy.updateMatrix();
      mesh.setMatrixAt(i, tempFireflyDummy.matrix);
      tempFireflyColor.set(f.colorHex);
      mesh.setColorAt(i, tempFireflyColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [specs, fireflyArgs]);

  useFrame((state, delta) => {
    if (isPaused || !meshRef.current) return;
    const clampedDelta = Math.min(Math.max(0, delta || 0), 0.05);
    animTimeRef.current += clampedDelta;
    if (isMobile) {
      mobileAccumRef.current += clampedDelta;
      if (mobileAccumRef.current < 1 / 24) return;
      mobileAccumRef.current = 0;
    }

    const t = animTimeRef.current;
    const camQuat = state.camera.quaternion;
    const mesh = meshRef.current;

    for (let i = 0; i < specs.length; i++) {
      const f = specs[i];
      const x = f.baseX + Math.sin(t * f.freqX + f.phaseX) * f.ampX;
      const y = f.baseY + Math.sin(t * f.freqY + f.phaseY) * f.ampY;
      const z = f.baseZ + Math.cos(t * f.freqZ + f.phaseZ) * f.ampZ;
      const pulse = 0.5 + 0.5 * Math.sin(t * f.blinkFreq + f.blinkPhase);
      const curSize = f.baseSize * (0.28 + 0.72 * pulse * pulse);

      tempFireflyDummy.position.set(x, y, z);
      tempFireflyDummy.quaternion.copy(camQuat);
      tempFireflyDummy.scale.set(curSize, curSize, 1);
      tempFireflyDummy.updateMatrix();
      mesh.setMatrixAt(i, tempFireflyDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={fireflyArgs}
      frustumCulled={false}
      renderOrder={5}
      raycast={NOOP_LAMP_RAYCAST}
    />
  );
});

const distantMountainRingGeo = (() => {
  const specs = Array.from({ length: 16 }).map((_, idx) => {
    const angle = (idx / 16) * Math.PI * 2 + 0.16;
    const dist = 160 + (idx % 3) * 14;
    const radius = 38 + (idx % 4) * 9;
    const height = 40 + (idx % 3) * 16;
    return {
      geometry: createSculptedMountainGeometry(radius, height, 8, 3, idx * 2.13 + 0.5),
      position: [Math.cos(angle) * dist, height * 0.42 - 4, Math.sin(angle) * dist] as [
        number,
        number,
        number
      ],
      rotation: [0, angle * 0.7 + idx * 0.4, 0] as [number, number, number],
    };
  });

  // Fusionar posiciones, normales, UVs y colores de vértice preservando el sombreado esculpido
  let totalVerts = 0;
  let totalIndices = 0;
  for (const s of specs) {
    const pos = s.geometry.getAttribute('position');
    totalVerts += pos.count;
    const idx = s.geometry.getIndex();
    totalIndices += idx ? idx.count : pos.count;
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outUv = new Float32Array(totalVerts * 2);
  const outCol = new Float32Array(totalVerts * 3);
  const outIdx =
    totalVerts <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

  const mat4 = new THREE.Matrix4();
  const normMat3 = new THREE.Matrix3();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  let vOffset = 0;
  let iOffset = 0;
  for (const s of specs) {
    const g = s.geometry;
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const col = g.getAttribute('color');
    p.set(...s.position);
    e.set(...s.rotation);
    q.setFromEuler(e);
    mat4.compose(p, q, sc);
    normMat3.getNormalMatrix(mat4);

    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mat4);
      const dst3 = (vOffset + i) * 3;
      outPos[dst3] = v.x;
      outPos[dst3 + 1] = v.y;
      outPos[dst3 + 2] = v.z;

      n.set(norm.getX(i), norm.getY(i), norm.getZ(i)).applyMatrix3(normMat3).normalize();
      outNorm[dst3] = n.x;
      outNorm[dst3 + 1] = n.y;
      outNorm[dst3 + 2] = n.z;

      const dst2 = (vOffset + i) * 2;
      outUv[dst2] = uv.getX(i);
      outUv[dst2 + 1] = uv.getY(i);

      outCol[dst3] = col.getX(i);
      outCol[dst3 + 1] = col.getY(i);
      outCol[dst3 + 2] = col.getZ(i);
    }

    const idx = g.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        outIdx[iOffset + i] = vOffset + idx.getX(i);
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        outIdx[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    try {
      g.dispose();
    } catch (_) {}
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
  return markGeometryAsShared(merged);
})();

/**
 * Cúpula celeste procedural con nubes suaves, cordillera esculpida 360° y banda de bruma atmosférica
 * para que la vista en tercera persona funda el horizonte sin bordes duros en cualquier dirección.
 */
export const CitySkyDome = React.memo(function CitySkyDome({
  timeOfDay = 0,
  campaignIndex = 0,
  fogColor = '#bcc6d4',
  isPaused = false,
}: {
  timeOfDay?: 0 | 1 | 2;
  campaignIndex?: number;
  fogColor?: string;
  isPaused?: boolean;
}) {
  const skyTexture = useMemo(
    () => getCitySkyDomeTexture(timeOfDay, campaignIndex),
    [timeOfDay, campaignIndex]
  );
  const mountainTexture = useMemo(() => getCitadelMountainTexture(), []);
  const horizonHazeTexture = useMemo(() => getHorizonHazeTexture(fogColor), [fogColor]);

  const mountainColor = useMemo(() => {
    if (timeOfDay === 1) return '#7c5349';
    if (timeOfDay === 2) return '#1f304d';
    if (campaignIndex === 1) return '#3a2452';
    if (campaignIndex === 2) return '#596c85';
    if (campaignIndex === 3) return '#1f3a52';
    return '#84a3c7';
  }, [timeOfDay, campaignIndex]);

  return (
    <group>
      <mesh geometry={skyDomeGeo} renderOrder={-10}>
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          depthWrite={false}
        />
      </mesh>
      {timeOfDay === 2 && <NightSkyTwinklingStars isPaused={isPaused} />}
      <mesh geometry={distantMountainRingGeo} renderOrder={-6}>
        <meshBasicMaterial
          color={mountainColor}
          map={mountainTexture}
          vertexColors
          fog
        />
      </mesh>
      {/* Banda de bruma atmosférica suave en el horizonte para diluir la base de montañas y murallas */}
      <mesh geometry={horizonHazeGeo} position={[0, 17, 0]} renderOrder={-4}>
        <meshBasicMaterial
          map={horizonHazeTexture}
          transparent
          opacity={timeOfDay === 2 ? 0.42 : timeOfDay === 1 ? 0.54 : 0.38}
          side={THREE.DoubleSide}
          fog={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
});

/**
 * Renderizador por lotes con InstancedMesh para los faroles medievales de la ciudad.
 * Cada poste coloca una llama orgánica en 2 capas y un halo radial difuminado (sin bordes duros)
 * centrados exactamente dentro de la jaula colgante, junto con luces puntuales cálidas con parpadeo.
 */
export function InstancedMedievalLampPosts({
  positions,
  lightColor = '#ff9e38',
  timeOfDay = 0,
  playerPosRef,
}: {
  positions: [number, number, number][];
  litIndices?: number[];
  lightColor?: string;
  timeOfDay?: 0 | 1 | 2;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
}) {
  const isMobile = isMobileOptimizationTarget();
  const lampScene = useSharedGlbAsset(lampGlbLoader, false);
  const flameMeshRef = useRef<THREE.InstancedMesh>(null);
  const coreMeshRef = useRef<THREE.InstancedMesh>(null);
  const haloMeshRef = useRef<THREE.InstancedMesh>(null);
  const groundPoolMeshRef = useRef<THREE.InstancedMesh>(null);
  // Presupuesto ligero de pointLights dinámicos (2 en PC, 1 en móvil) para compilación rápida en WebGL,
  // mientras TODAS las farolas muestran llama orgánica, halo radial suave y charco cálido en el suelo.
  const pointLightCount = isMobile ? 1 : 2;
  const pointLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const assignedIndicesRef = useRef<number[]>([]);
  const sortAccumRef = useRef(0.25);

  const activeTemplate = useMemo(() => {
    if (lampScene) return lampScene;
    return getLowPolyLampTemplate();
  }, [lampScene]);

  const lanternAnchor = useMemo<[number, number, number]>(() => {
    const raw = activeTemplate.userData?.lanternLightAnchor;
    if (Array.isArray(raw) && raw.length === 3) {
      return [Number(raw[0]) || 0, Number(raw[1]) || 4.12, Number(raw[2]) || 0];
    }
    return DEFAULT_LAMP_ANCHOR;
  }, [activeTemplate]);

  const instances: InstancedTransformItem[] = useMemo(
    () => positions.map((pos) => ({ position: pos })),
    [positions]
  );

  const warmHaloColor = timeOfDay === 2 || timeOfDay === 1 ? '#ff9e38' : lightColor;
  const flameMat = useMemo(() => getLampFlameMat(timeOfDay), [timeOfDay]);
  const coreMat = useMemo(() => getLampCoreMat(timeOfDay), [timeOfDay]);
  const haloMat = useMemo(() => getLampHaloMat(warmHaloColor, timeOfDay), [warmHaloColor, timeOfDay]);
  const groundPoolMat = useMemo(() => getLampGroundPoolMat(timeOfDay), [timeOfDay]);

  const lampCount = positions.length;
  const flameMeshArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [lampQuadGeo, flameMat, Math.max(1, lampCount)],
    [flameMat, lampCount]
  );
  const coreMeshArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [lampQuadGeo, coreMat, Math.max(1, lampCount)],
    [coreMat, lampCount]
  );
  const haloMeshArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [lampQuadGeo, haloMat, Math.max(1, lampCount)],
    [haloMat, lampCount]
  );
  const poolMeshArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [lampGroundPoolGeo, groundPoolMat, Math.max(1, lampCount)],
    [groundPoolMat, lampCount]
  );

  useEffect(() => {
    const count = positions.length;
    if (count === 0) return;
    const poolMesh = groundPoolMeshRef.current;
    if (!poolMesh) return;

    const [ax, , az] = lanternAnchor;
    for (let i = 0; i < count; i++) {
      const p = positions[i];
      tempLampDummy.position.set(p[0] + ax, p[1] + 0.017, p[2] + az);
      tempLampDummy.rotation.set(-Math.PI / 2, 0, 0);
      tempLampDummy.scale.set(1, 1, 1);
      tempLampDummy.updateMatrix();
      poolMesh.setMatrixAt(i, tempLampDummy.matrix);
    }
    poolMesh.instanceMatrix.needsUpdate = true;
    poolMesh.computeBoundingSphere();
  }, [positions, lanternAnchor, timeOfDay, poolMeshArgs]);

  const isLit = timeOfDay === 1 || timeOfDay === 2;
  const basePointIntensity = timeOfDay === 2 ? 26 : timeOfDay === 1 ? 13 : 0;
  const baseHaloScale = timeOfDay === 2 ? 2.65 : 2.15;

  // Billboarded orgánico de llamas + halos difuminados dentro de cada jaula y parpadeo de luces
  // (apagados automáticamente en horas diurnas; encendidos al atardecer y de noche)
  useFrame((state, delta) => {
    const total = positions.length;
    if (total === 0) return;

    if (!isLit) {
      for (let slot = 0; slot < pointLightCount; slot++) {
        const light = pointLightRefs.current[slot];
        if (light && light.intensity !== 0) {
          light.intensity = 0;
        }
      }
      return;
    }

    const [ax, ay, az] = lanternAnchor;
    const t = state.clock.elapsedTime;
    const camQuat = state.camera.quaternion;
    const flameMesh = flameMeshRef.current;
    const coreMesh = coreMeshRef.current;
    const haloMesh = haloMeshRef.current;

    if (flameMesh || coreMesh || haloMesh) {
      for (let i = 0; i < total; i++) {
        const p = positions[i];
        const fx = p[0] + ax;
        const fy = p[1] + ay;
        const fz = p[2] + az;

        const w1 = Math.sin(t * 5.6 + i * 2.17);
        const w2 = Math.cos(t * 9.3 + i * 3.41);
        const w3 = Math.sin(t * 14.1 + i * 1.13);
        const flicker = 1 + w1 * 0.065 + w2 * 0.04 + w3 * 0.02;

        if (flameMesh) {
          const sway = w1 * 0.075 + w3 * 0.025;
          tempLampTiltQuat.setFromAxisAngle(tempLampZAxis, sway);
          tempLampFinalQuat.copy(camQuat).multiply(tempLampTiltQuat);
          tempLampDummy.position.set(fx, fy + 0.03, fz);
          tempLampDummy.quaternion.copy(tempLampFinalQuat);
          tempLampDummy.scale.set(
            0.46 * (1 - (flicker - 1) * 0.45),
            0.64 * flicker,
            1
          );
          tempLampDummy.updateMatrix();
          flameMesh.setMatrixAt(i, tempLampDummy.matrix);
        }

        if (coreMesh) {
          const coreSway = -w2 * 0.045;
          tempLampTiltQuat.setFromAxisAngle(tempLampZAxis, coreSway);
          tempLampFinalQuat.copy(camQuat).multiply(tempLampTiltQuat);
          tempLampDummy.position.set(fx, fy - 0.03, fz);
          tempLampDummy.quaternion.copy(tempLampFinalQuat);
          tempLampDummy.scale.set(
            0.25 * (1 + w2 * 0.05),
            0.36 * (0.96 + flicker * 0.05),
            1
          );
          tempLampDummy.updateMatrix();
          coreMesh.setMatrixAt(i, tempLampDummy.matrix);
        }

        if (haloMesh) {
          const haloPulse = baseHaloScale * (0.94 + flicker * 0.075);
          tempLampDummy.position.set(fx, fy + 0.02, fz);
          tempLampDummy.quaternion.copy(camQuat);
          tempLampDummy.scale.set(haloPulse, haloPulse, 1);
          tempLampDummy.updateMatrix();
          haloMesh.setMatrixAt(i, tempLampDummy.matrix);
        }
      }

      if (flameMesh) flameMesh.instanceMatrix.needsUpdate = true;
      if (coreMesh) coreMesh.instanceMatrix.needsUpdate = true;
      if (haloMesh) haloMesh.instanceMatrix.needsUpdate = true;
    }

    const activeSlots = Math.min(pointLightCount, total);
    sortAccumRef.current += delta;

    if (sortAccumRef.current >= 0.14 || assignedIndicesRef.current.length !== activeSlots) {
      sortAccumRef.current = 0;
      const refX = playerPosRef ? playerPosRef.current.x : state.camera.position.x;
      const refZ = playerPosRef ? playerPosRef.current.z : state.camera.position.z;

      const chosen = assignedIndicesRef.current;
      chosen.length = 0;

      for (let slot = 0; slot < activeSlots; slot++) {
        let bestIdx = -1;
        let bestDistSq = Infinity;
        for (let i = 0; i < total; i++) {
          if (chosen.includes(i)) continue;
          const p = positions[i];
          const dx = p[0] + ax - refX;
          const dz = p[2] + az - refZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1) {
          chosen.push(bestIdx);
        }
      }
    }

    for (let slot = 0; slot < pointLightCount; slot++) {
      const light = pointLightRefs.current[slot];
      if (!light) continue;
      const lampIdx = assignedIndicesRef.current[slot];
      if (lampIdx === undefined || !positions[lampIdx] || basePointIntensity <= 0) {
        light.intensity = 0;
        continue;
      }
      const p = positions[lampIdx];
      light.position.set(p[0] + ax, p[1] + ay, p[2] + az);
      const lightFlicker =
        1 +
        Math.sin(t * 5.6 + lampIdx * 2.17) * 0.075 +
        Math.cos(t * 9.3 + lampIdx * 3.41) * 0.045 +
        Math.sin(t * 14.1 + lampIdx * 1.13) * 0.025;
      light.intensity = basePointIntensity * lightFlicker;
    }
  });

  return (
    <>
      <InstancedGlbGroup
        template={activeTemplate}
        instances={instances}
        castShadow={!isMobile}
        receiveShadow={!isMobile}
      />

      {positions.length > 0 && isLit && (
        <>
          {/* Halo radial difuminado (sin bordes duros) centrado dentro de cada linterna */}
          <instancedMesh
            ref={haloMeshRef}
            args={haloMeshArgs}
            frustumCulled={false}
            renderOrder={4}
            raycast={NOOP_LAMP_RAYCAST}
          />
          {/* Capa exterior de llama orgánica ámbar-naranja */}
          <instancedMesh
            ref={flameMeshRef}
            args={flameMeshArgs}
            frustumCulled={false}
            renderOrder={5}
            raycast={NOOP_LAMP_RAYCAST}
          />
          {/* Núcleo blanco-amarillo brillante de la llama */}
          <instancedMesh
            ref={coreMeshRef}
            args={coreMeshArgs}
            frustumCulled={false}
            renderOrder={6}
            raycast={NOOP_LAMP_RAYCAST}
          />
          {/* Charco de luz cálida en el empedrado bajo cada farola al atardecer y de noche */}
          <instancedMesh
            ref={groundPoolMeshRef}
            args={poolMeshArgs}
            frustumCulled={false}
            renderOrder={2}
            raycast={NOOP_LAMP_RAYCAST}
          />
        </>
      )}

      {/* Luces puntuales cálidas de radio corto centradas en las farolas cercanas de la plaza */}
      {Array.from({ length: pointLightCount }).map((_, slot) => (
        <pointLight
          key={`plaza_lamp_light_${slot}`}
          ref={(el) => {
            pointLightRefs.current[slot] = el;
          }}
          color="#ffaa42"
          intensity={basePointIntensity}
          distance={18}
          decay={1.8}
        />
      ))}
    </>
  );
}

/**
 * Renderizador por lotes con InstancedMesh para los puestos de mercado medievales
 * junto con sus telas teñidas, paños de mostrador y rollos textiles.
 */
export function InstancedMedievalMarketStalls({
  stalls,
}: {
  stalls: Array<{
    position: [number, number, number];
    rotation?: [number, number, number];
    scale?: [number, number, number];
  }>;
}) {
  const isMobile = isMobileOptimizationTarget();
  const stallScene = useSharedGlbAsset(stallGlbLoader, false);

  const activeTemplate = useMemo(() => {
    if (stallScene) return stallScene;
    return getLowPolyStallTemplate();
  }, [stallScene]);

  const drapesTemplate = useMemo(() => getStallDrapesTemplate(), []);

  const instances: InstancedTransformItem[] = useMemo(
    () =>
      stalls.map((s) => ({
        position: s.position,
        rotation: s.rotation || [0, 0, 0],
        scale: s.scale || [1, 1, 1],
      })),
    [stalls]
  );

  const drapeInstances: InstancedTransformItem[] = useMemo(
    () =>
      stalls.map((s, idx) => {
        const pal = STALL_DRAPE_PALETTES[idx % STALL_DRAPE_PALETTES.length];
        return {
          position: s.position,
          rotation: s.rotation || [0, 0, 0],
          scale: s.scale || [1, 1, 1],
          tintColors: {
            drape: pal.drape,
            trim: pal.trim,
          },
        };
      }),
    [stalls]
  );

  return (
    <>
      <InstancedGlbGroup
        template={activeTemplate}
        instances={instances}
        castShadow={!isMobile}
        receiveShadow={!isMobile}
      />
      <InstancedGlbGroup
        template={drapesTemplate}
        instances={drapeInstances}
        castShadow={!isMobile}
        receiveShadow={!isMobile}
      />
    </>
  );
}

/**
 * Obelisco Reloj de Sol Medieval en la Plaza Principal
 */
export function PlazaObeliskSundial({
  position = [0, 0, 0],
}: {
  position?: [number, number, number];
}) {
  const isMobile = isMobileOptimizationTarget();
  return (
    <group position={position}>
      <mesh geometry={obeliskGeos.baseLower} material={obeliskMats.baseLower} position={[0, 0.2, 0]} receiveShadow={!isMobile} />
      <mesh geometry={obeliskGeos.baseUpper} material={obeliskMats.baseUpper} position={[0, 0.5, 0]} receiveShadow={!isMobile} />
      <mesh
        geometry={obeliskGeos.dialPlate}
        material={obeliskMats.dialPlate}
        position={[0, 0.68, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={!isMobile}
      />
      <mesh geometry={obeliskGeos.shaft} material={obeliskMats.shaft} position={[0, 4.2, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
      <mesh geometry={obeliskGeos.cap} material={obeliskMats.cap} position={[0, 8.2, 0]} castShadow={!isMobile} />
      <mesh
        geometry={obeliskGeos.gnomon}
        material={obeliskMats.gnomon}
        position={[0, 2.2, 0.6]}
        rotation={[0.55, 0, 0]}
        castShadow={!isMobile}
      />
    </group>
  );
}

/**
 * Taller de Herrero Medieval con chimenea de humo humeante y fuego de forja resplandeciente
 */
export function BlacksmithForgeDetail({
  position = [0, 0, 0],
}: {
  position?: [number, number, number];
}) {
  const isMobile = isMobileOptimizationTarget();
  return (
    <group position={position}>
      <mesh geometry={forgeDetailGeos.chimney} material={forgeDetailMats.chimney} position={[0, 6.2, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
      <mesh geometry={forgeDetailGeos.chimneyCap} material={forgeDetailMats.chimneyCap} position={[0, 9.0, 0]} castShadow={!isMobile} />
      <group position={[-2.5, 0, 2.5]}>
        <mesh geometry={forgeDetailGeos.hearth} material={forgeDetailMats.hearth} position={[0, 1.2, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
        <mesh geometry={forgeDetailGeos.fireOpening} material={forgeDetailMats.fireGlow} position={[0, 1.2, 1.22]} />

        <group position={[1.8, 0, 1.5]}>
          <mesh geometry={forgeDetailGeos.anvilStump} material={forgeDetailMats.anvilStump} position={[0, 0.45, 0]} castShadow={!isMobile} receiveShadow={!isMobile} />
          <mesh geometry={forgeDetailGeos.anvilBody} material={forgeDetailMats.anvilSteel} position={[0, 1.1, 0]} castShadow={!isMobile} />
          <mesh
            geometry={forgeDetailGeos.anvilHorn}
            material={forgeDetailMats.anvilSteel}
            position={[0, 1.1, 0.7]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow={!isMobile}
          />
        </group>
      </group>
    </group>
  );
}

/**
 * Paisaje de Fondo Cinemático con castillo texturizado, torres suavizadas y cordillera esculpida
 */
export function MedievalSunsetCitadelBackdrop({
  timeOfDay = 0,
  campaignIndex = 0,
  isPaused = false,
}: {
  timeOfDay?: 0 | 1 | 2;
  campaignIndex?: number;
  isPaused?: boolean;
} = {}) {
  const isMobile = isMobileOptimizationTarget();

  // Sincronizar texturas procedurales cacheadas (seguro ante disposeCityTextures() al volver al Título)
  useMemo(() => {
    const citadelWallTex = getDistantBuildingFacadeTexture('citadel');
    const mainRoofTex = getRoofTileTexture('#8b2d30');
    const sideRoofTex = getRoofTileTexture('#993536');
    const mountainTex = getCitadelMountainTexture();
    const grainTex = getSubtleWeatheringGrainTexture();

    syncSharedMatMap(citadelBackdropMats.stoneLight, citadelWallTex);
    syncSharedMatMap(citadelBackdropMats.stoneDark, citadelWallTex);
    syncSharedMatMap(citadelBackdropMats.keepWall, citadelWallTex);
    syncSharedMatMap(citadelBackdropMats.mainRoof, mainRoofTex);
    syncSharedMatMap(citadelBackdropMats.sideRoof, sideRoofTex);
    syncSharedMatMap(citadelBackdropMats.mountainMain, mountainTex);
    syncSharedMatMap(citadelBackdropMats.mountainFar, mountainTex);
    syncSharedMatMap(citadelBackdropMats.ground, grainTex);

    if (timeOfDay === 1) {
      citadelBackdropMats.mountainMain.color.set('#7a5950');
      citadelBackdropMats.mountainFar.color.set('#966e5e');
      citadelBackdropMats.ground.color.set('#4c3d2c');
    } else if (timeOfDay === 2) {
      citadelBackdropMats.mountainMain.color.set('#2a3a54');
      citadelBackdropMats.mountainFar.color.set('#374966');
      citadelBackdropMats.ground.color.set('#1e293b');
    } else if (campaignIndex === 1) {
      citadelBackdropMats.mountainMain.color.set('#4a3560');
      citadelBackdropMats.mountainFar.color.set('#5e4675');
      citadelBackdropMats.ground.color.set('#2d2238');
    } else if (campaignIndex === 3) {
      citadelBackdropMats.mountainMain.color.set('#2c445c');
      citadelBackdropMats.mountainFar.color.set('#3c5873');
      citadelBackdropMats.ground.color.set('#1c2d3d');
    } else {
      citadelBackdropMats.mountainMain.color.set('#7c91a9');
      citadelBackdropMats.mountainFar.color.set('#96aec9');
      citadelBackdropMats.ground.color.set('#51614d');
    }
  }, [timeOfDay, campaignIndex]);

  return (
    <group position={[0, 0, 0]} scale={[0.78, 0.78, 0.78]}>
      <mesh
        geometry={citadelBackdropGeos.ground}
        material={citadelBackdropMats.ground}
        position={[0, -2, -128]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={!isMobile}
      />

      <group position={[0, 8, -128]}>
        <mesh
          geometry={citadelBackdropGeos.curtainWall}
          material={citadelBackdropMats.stoneLight}
          position={[0, 6, 0]}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={citadelBackdropGeos.curtainCornice}
          material={citadelBackdropMats.stoneDark}
          position={[0, 13.7, 0]}
          receiveShadow={!isMobile}
        />
        {CITADEL_MERLON_X.map((xOff, i) => (
          <mesh
            key={i}
            geometry={citadelBackdropGeos.merlon}
            material={citadelBackdropMats.stoneDark}
            position={[xOff, 15.2, 0]}
            castShadow={!isMobile}
          />
        ))}

        <mesh
          geometry={citadelBackdropGeos.mainKeep}
          material={citadelBackdropMats.keepWall}
          position={[0, 18, -4]}
          castShadow={!isMobile}
          receiveShadow={!isMobile}
        />
        <mesh
          geometry={citadelBackdropGeos.mainKeepCollar}
          material={citadelBackdropMats.stoneDark}
          position={[0, 29.4, -4]}
        />
        <mesh
          geometry={citadelBackdropGeos.mainRoof}
          material={citadelBackdropMats.mainRoof}
          position={[0, 36.2, -4]}
          castShadow={!isMobile}
        />

        {CITADEL_TOWER_X.map((tX, idx) => (
          <group key={idx} position={[tX, 10, 2]}>
            <mesh
              geometry={citadelBackdropGeos.sideTower}
              material={citadelBackdropMats.stoneLight}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
            />
            <mesh
              geometry={citadelBackdropGeos.sideTowerCollar}
              material={citadelBackdropMats.stoneDark}
              position={[0, 11.4, 0]}
            />
            <mesh
              geometry={citadelBackdropGeos.sideRoof}
              material={citadelBackdropMats.sideRoof}
              position={[0, 16.5, 0]}
              castShadow={!isMobile}
            />
            <mesh
              geometry={citadelBackdropGeos.flagPole}
              material={citadelBackdropMats.flagPole}
              position={[0, 23.3, 0]}
            />
            <mesh
              geometry={citadelBackdropGeos.flagCloth}
              material={citadelBackdropMats.flagCloth}
              position={[1.2, 24.8, 0]}
            />
          </group>
        ))}

        {/* Estandartes medievales ondeando suavemente sobre la muralla y torres del castillo */}
        <WavingMedievalBanners
          banners={CITADEL_WALL_BANNERS}
          isPaused={isPaused}
          windStrength={0.95}
        />
      </group>

      {CITADEL_MOUNTAIN_SPECS.map((spec, mIdx) => {
        const geo =
          spec.variant === 'A'
            ? citadelBackdropGeos.mountainPrimaryA
            : spec.variant === 'B'
            ? citadelBackdropGeos.mountainPrimaryB
            : citadelBackdropGeos.mountainShoulder;
        const mat = spec.isFar ? citadelBackdropMats.mountainFar : citadelBackdropMats.mountainMain;
        return (
          <mesh
            key={mIdx}
            geometry={geo}
            material={mat}
            position={spec.pos}
            scale={spec.scale}
            rotation={[0, spec.rotY, 0]}
            castShadow={!isMobile && !spec.isFar}
          />
        );
      })}
    </group>
  );
}
