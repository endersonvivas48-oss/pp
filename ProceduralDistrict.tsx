import React, { useMemo, useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from './SafeHtml';
import {
  isMeshObject,
  markAsSharedAsset,
  markGeometryAsShared,
  markMaterialAsShared,
  disposeObject3DResources,
} from './ThreeSceneCleanup';
import { MAIN_CDN, MAIN_RAW } from './assetSources';
import {
  loadGltfFromUrl,
  getOrderedGlbUrlsForKey,
  markGlbUrlResult,
  isGlbLoadAbortError,
  getRepoGlbFilesAsync,
} from './gltfLoaderSingleton';
import {
  optimizeGlbSceneAsync,
  isMobileOptimizationTarget,
  isPreoptimizedMobileGlbUrl,
} from './glbRuntimeOptimizer';
import { mergeStaticGeometries } from './InstancedGlbGroup';
import {
  MedievalBannerPlacement,
  WavingMedievalBanners,
} from './MedievalCityAtmosphere';
import {
  getArenaShieldTexture,
  getDistantBuildingFacadeTexture,
  getOakBarkTexture,
  getOrganicFlameTexture,
  getRoofTileTexture,
  getSoftRadialHaloTexture,
  getSoftSmokeWispTexture,
  getSubtleWeatheringGrainTexture,
  getWarmLightGlowTexture,
} from './cityTextures';

interface ProceduralDistrictProps {
  id: string;
  name: string;
  label: string;
  type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN';
  position: [number, number, number];
  doorPos?: [number, number, number];
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  labelProximityRadius?: number;
  rotationY?: number;
  timeOfDay?: 0 | 1 | 2;
  isModalActive?: boolean;
  isEditorMode?: boolean;
  onEditorSelect?: () => void;
  onEnterBuilding?: () => void;
}

// URLs de modelos 3D GLB oficiales
const DISTRICT_GLB_URLS: Record<string, string[]> = {
  TAVERN: [
    `${MAIN_CDN}/taverna.glb`,
    `${MAIN_RAW}/taverna.glb`,
  ],
  FORGE: [
    `${MAIN_CDN}/forja.glb`,
    `${MAIN_RAW}/forja.glb`,
  ],
  // temd.glb pesa 20.66 MB: jsDelivr rechaza archivos > 20 MB con 403,
  // por eso el espejo raw se intenta primero.
  SHOP: [
    `${MAIN_RAW}/temd.glb`,
    `${MAIN_CDN}/temd.glb`,
  ],
  ARENA: [
    `${MAIN_CDN}/coli.glb`,
    `${MAIN_RAW}/coli.glb`,
  ],
};

const DISTRICT_DISCOVERY_TOKENS: Record<'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN', string[]> = {
  TAVERN: ['tavern', 'tabern', 'posada', 'meson'],
  FORGE: ['forja', 'forge', 'taller', 'herrer'],
  SHOP: ['temd', 'tienda', 'shop', 'bazar'],
  ARENA: ['coli', 'arena', 'coliseo'],
};

const DISTRICT_TARGET_SIZES: Record<string, number> = {
  TAVERN: 20.0,
  FORGE: 19.0,
  SHOP: 22.0,
  ARENA: 32.0,
};

const cachedGlbScenes: Record<string, THREE.Group | null> = {};
const glbLoadPromises: Record<string, Promise<THREE.Group | null> | null> = {};
const districtSettledMap: Record<string, boolean> = {};
const districtAttemptedMap: Record<string, boolean> = {};
const districtEpochs: Record<string, number> = {};
const districtAbortControllers: Record<string, AbortController | null> = {};

export function isDistrictGlbSettled(type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN'): boolean {
  return Boolean((districtSettledMap[type] && cachedGlbScenes[type]) || districtAttemptedMap[type]);
}

function getMeshTriangleCount(geom: THREE.BufferGeometry): number {
  const idx = geom.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geom.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function isNonMeshRenderable(obj: THREE.Object3D): boolean {
  const rec = obj as THREE.Object3D & {
    isLine?: boolean;
    isLineSegments?: boolean;
    isLineLoop?: boolean;
    isPoints?: boolean;
    isSprite?: boolean;
  };
  return Boolean(
    rec.isLine || rec.isLineSegments || rec.isLineLoop || rec.isPoints || rec.isSprite
  );
}

function hasOnlyInvisibleMaterials(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
  if (mats.length === 0) return false;
  return mats.every((mat) => {
    const m = mat as THREE.Material & { transparent?: boolean; opacity?: number };
    return m.visible === false || (Boolean(m.transparent) && typeof m.opacity === 'number' && m.opacity <= 0.02);
  });
}

interface RobustVertexBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  p02X: number;
  p98X: number;
  p10X: number;
  p90X: number;
  p02Y: number;
  p98Y: number;
  p10Y: number;
  p90Y: number;
  p02Z: number;
  p98Z: number;
  p10Z: number;
  p90Z: number;
  sampleCount: number;
}

function computeRobustWorldVertexBounds(meshes: THREE.Mesh[]): RobustVertexBounds | null {
  let totalVerts = 0;
  for (const m of meshes) {
    const pos = m.geometry?.getAttribute?.('position');
    if (pos && pos.count >= 3) {
      totalVerts += pos.count;
    }
  }
  if (totalVerts < 3) return null;

  const sampleStride = Math.max(1, Math.floor(totalVerts / 24000));
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const tmpV = new THREE.Vector3();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let globalIdx = 0;

  for (const m of meshes) {
    const pos = m.geometry?.getAttribute?.('position');
    if (!pos || pos.count < 3) continue;
    m.updateMatrixWorld(true);
    for (let i = 0; i < pos.count; i++) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld);
      if (Number.isFinite(tmpV.x) && Number.isFinite(tmpV.y) && Number.isFinite(tmpV.z)) {
        if (tmpV.x < minX) minX = tmpV.x;
        if (tmpV.x > maxX) maxX = tmpV.x;
        if (tmpV.y < minY) minY = tmpV.y;
        if (tmpV.y > maxY) maxY = tmpV.y;
        if (tmpV.z < minZ) minZ = tmpV.z;
        if (tmpV.z > maxZ) maxZ = tmpV.z;
        if (globalIdx % sampleStride === 0) {
          xs.push(tmpV.x);
          ys.push(tmpV.y);
          zs.push(tmpV.z);
        }
        globalIdx += 1;
      }
    }
  }

  if (xs.length < 3 || !Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(minZ)) {
    return null;
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  zs.sort((a, b) => a - b);

  const q = (arr: number[], p: number) =>
    arr[Math.min(arr.length - 1, Math.max(0, Math.floor((arr.length - 1) * p)))];

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    p02X: q(xs, 0.02),
    p98X: q(xs, 0.98),
    p10X: q(xs, 0.1),
    p90X: q(xs, 0.9),
    p02Y: q(ys, 0.02),
    p98Y: q(ys, 0.98),
    p10Y: q(ys, 0.1),
    p90Y: q(ys, 0.9),
    p02Z: q(zs, 0.02),
    p98Z: q(zs, 0.98),
    p10Z: q(zs, 0.1),
    p90Z: q(zs, 0.9),
    sampleCount: xs.length,
  };
}

function pruneOutlierMeshesAndVertices(rootScene: THREE.Group): void {
  rootScene.updateMatrixWorld(true);

  const nonMeshJunk: THREE.Object3D[] = [];
  const meshEntries: Array<{
    mesh: THREE.Mesh;
    box: THREE.Box3;
    center: THREE.Vector3;
    size: THREE.Vector3;
    diag: number;
    tris: number;
  }> = [];

  const invalidMeshes: THREE.Mesh[] = [];
  rootScene.traverse((child: THREE.Object3D) => {
    if (isNonMeshRenderable(child)) {
      nonMeshJunk.push(child);
      return;
    }
    if (!isMeshObject(child)) return;
    if (!child.visible || !child.geometry || hasOnlyInvisibleMaterials(child)) {
      invalidMeshes.push(child);
      return;
    }
    const pos = child.geometry.getAttribute?.('position');
    if (!pos || pos.count < 3) {
      invalidMeshes.push(child);
      return;
    }
    // Recalcular boundingBox desde los vértices reales (evita min/max obsoletos de GLB/Meshopt)
    try {
      child.geometry.computeBoundingBox();
    } catch (_) {}
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) {
      invalidMeshes.push(child);
      return;
    }
    const size = box.getSize(new THREE.Vector3());
    const diag = size.length();
    if (!Number.isFinite(diag) || diag <= 1e-5) {
      invalidMeshes.push(child);
      return;
    }
    meshEntries.push({
      mesh: child,
      box,
      center: box.getCenter(new THREE.Vector3()),
      size,
      diag,
      tris: Math.max(1, getMeshTriangleCount(child.geometry)),
    });
  });

  if (nonMeshJunk.length > 0) {
    for (const junk of nonMeshJunk) {
      junk.visible = false;
      junk.removeFromParent();
    }
  }

  if (meshEntries.length > 0 && invalidMeshes.length > 0) {
    for (const bad of invalidMeshes) {
      bad.visible = false;
      bad.removeFromParent();
    }
  }

  if (meshEntries.length === 0) return;

  // 1. Poda de sub-mallas atípicas desconectadas (marcadores, planos de sombra o fragmentos flotantes)
  if (meshEntries.length > 1) {
    const totalTris = meshEntries.reduce((acc, m) => acc + m.tris, 0);
    // Elegir la malla principal por cantidad de triángulos (evita que un plano gigante de 2 tris sea ancla)
    const anchor = [...meshEntries].sort((a, b) => b.tris - a.tris || b.diag - a.diag)[0];

    const coreBox = anchor.box.clone();
    const expandedCore = anchor.box
      .clone()
      .expandByScalar(Math.max(anchor.diag * 0.55, 1e-3));

    const kept = new Set<THREE.Mesh>([anchor.mesh]);
    let changed = true;
    while (changed) {
      changed = false;
      const coreCenter = coreBox.getCenter(new THREE.Vector3());
      for (const entry of meshEntries) {
        if (kept.has(entry.mesh)) continue;
        const isSignificant = entry.tris >= totalTris * 0.12;
        if (
          expandedCore.intersectsBox(entry.box) ||
          (isSignificant && entry.center.distanceTo(coreCenter) <= anchor.diag * 1.45)
        ) {
          kept.add(entry.mesh);
          coreBox.union(entry.box);
          expandedCore
            .copy(coreBox)
            .expandByScalar(Math.max(coreBox.getSize(new THREE.Vector3()).length() * 0.45, 1e-3));
          changed = true;
        }
      }
    }

    for (const entry of meshEntries) {
      if (kept.has(entry.mesh)) continue;
      if (entry.tris < totalTris * 0.15 && !expandedCore.intersectsBox(entry.box)) {
        entry.mesh.visible = false;
        entry.mesh.removeFromParent();
      }
    }
  }

  // 2. Poda de triángulos/vértices atípicos (escaneo exacto 100% de min/max + cuantiles p02/p10/p90/p98)
  rootScene.updateMatrixWorld(true);
  const remainingMeshes: THREE.Mesh[] = [];
  rootScene.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.visible || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (pos && pos.count >= 3) {
      remainingMeshes.push(child);
    }
  });
  if (remainingMeshes.length === 0) return;

  const stats = computeRobustWorldVertexBounds(remainingMeshes);
  if (!stats || stats.sampleCount < 24) return;

  const span96X = Math.max(1e-4, stats.p98X - stats.p02X);
  const span80X = Math.max(1e-4, stats.p90X - stats.p10X);
  const span96Y = Math.max(1e-4, stats.p98Y - stats.p02Y);
  const span80Y = Math.max(1e-4, stats.p90Y - stats.p10Y);
  const span96Z = Math.max(1e-4, stats.p98Z - stats.p02Z);
  const span80Z = Math.max(1e-4, stats.p90Z - stats.p10Z);

  const trimLowX10 = stats.p10X - stats.minX > span80X * 0.85;
  const trimLowX02 = stats.p02X - stats.minX > span96X * 0.45;
  const trimHighX90 = stats.maxX - stats.p90X > span80X * 0.85;
  const trimHighX98 = stats.maxX - stats.p98X > span96X * 0.45;

  const trimLowY10 = stats.p10Y - stats.minY > span80Y * 0.65;
  const trimLowY02 = stats.p02Y - stats.minY > span96Y * 0.18;
  const trimHighY90 = stats.maxY - stats.p90Y > span80Y * 0.85;
  const trimHighY98 = stats.maxY - stats.p98Y > span96Y * 0.45;

  const trimLowZ10 = stats.p10Z - stats.minZ > span80Z * 0.85;
  const trimLowZ02 = stats.p02Z - stats.minZ > span96Z * 0.45;
  const trimHighZ90 = stats.maxZ - stats.p90Z > span80Z * 0.85;
  const trimHighZ98 = stats.maxZ - stats.p98Z > span96Z * 0.45;

  if (
    !trimLowX10 &&
    !trimLowX02 &&
    !trimHighX90 &&
    !trimHighX98 &&
    !trimLowY10 &&
    !trimLowY02 &&
    !trimHighY90 &&
    !trimHighY98 &&
    !trimLowZ10 &&
    !trimLowZ02 &&
    !trimHighZ90 &&
    !trimHighZ98
  ) {
    return;
  }

  const safeMinX = Math.max(
    trimLowX10 ? stats.p10X - span80X * 0.35 : -Infinity,
    trimLowX02 ? stats.p02X - span96X * 0.2 : -Infinity
  );
  const safeMaxX = Math.min(
    trimHighX90 ? stats.p90X + span80X * 0.35 : Infinity,
    trimHighX98 ? stats.p98X + span96X * 0.2 : Infinity
  );
  const safeMinY = Math.max(
    trimLowY10 ? stats.p10Y - span80Y * 0.28 : -Infinity,
    trimLowY02 ? stats.p02Y - span96Y * 0.06 : -Infinity
  );
  const safeMaxY = Math.min(
    trimHighY90 ? stats.p90Y + span80Y * 0.35 : Infinity,
    trimHighY98 ? stats.p98Y + span96Y * 0.2 : Infinity
  );
  const safeMinZ = Math.max(
    trimLowZ10 ? stats.p10Z - span80Z * 0.35 : -Infinity,
    trimLowZ02 ? stats.p02Z - span96Z * 0.2 : -Infinity
  );
  const safeMaxZ = Math.min(
    trimHighZ90 ? stats.p90Z + span80Z * 0.35 : Infinity,
    trimHighZ98 ? stats.p98Z + span96Z * 0.2 : Infinity
  );

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  const perMeshResults = remainingMeshes.map((m) => {
    const geom = m.geometry;
    const pos = geom.getAttribute('position');
    if (!pos) return { mesh: m, triCount: 0, dropped: 0, keptIndices: [] as number[], keptGroupIds: [] as number[] };
    const idx = geom.getIndex();
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (triCount === 0) {
      return { mesh: m, triCount: 0, dropped: 0, keptIndices: [] as number[], keptGroupIds: [] as number[] };
    }

    const hasGroups = Array.isArray(geom.groups) && geom.groups.length > 0;
    const findGroupMatIdx = (indexPos: number): number => {
      if (!hasGroups) return 0;
      for (let g = 0; g < geom.groups.length; g++) {
        const grp = geom.groups[g];
        if (indexPos >= grp.start && indexPos < grp.start + grp.count) {
          return grp.materialIndex ?? 0;
        }
      }
      return 0;
    };

    const keptIndices: number[] = [];
    const keptGroupIds: number[] = [];
    let dropped = 0;

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      vA.set(pos.getX(i0), pos.getY(i0), pos.getZ(i0)).applyMatrix4(m.matrixWorld);
      vB.set(pos.getX(i1), pos.getY(i1), pos.getZ(i1)).applyMatrix4(m.matrixWorld);
      vC.set(pos.getX(i2), pos.getY(i2), pos.getZ(i2)).applyMatrix4(m.matrixWorld);

      const cx = (vA.x + vB.x + vC.x) / 3;
      const cy = (vA.y + vB.y + vC.y) / 3;
      const cz = (vA.z + vB.z + vC.z) / 3;

      const inside =
        Number.isFinite(cx) &&
        Number.isFinite(cy) &&
        Number.isFinite(cz) &&
        cx >= safeMinX &&
        cx <= safeMaxX &&
        cy >= safeMinY &&
        cy <= safeMaxY &&
        cz >= safeMinZ &&
        cz <= safeMaxZ;

      if (inside) {
        keptIndices.push(i0, i1, i2);
        if (hasGroups) {
          keptGroupIds.push(findGroupMatIdx(t * 3));
        }
      } else {
        dropped++;
      }
    }

    return { mesh: m, triCount, dropped, keptIndices, keptGroupIds };
  });

  const meshesWithKeptGeometry = perMeshResults.filter((r) => r.keptIndices.length >= 3).length;

  for (const res of perMeshResults) {
    const { mesh: m, triCount, dropped, keptIndices, keptGroupIds } = res;
    if (dropped === 0 || triCount === 0) continue;

    // Si una sub-malla entera quedó fuera del núcleo y existen otras mallas válidas, eliminarla por completo
    if (keptIndices.length < 3 && meshesWithKeptGeometry > 0) {
      m.visible = false;
      m.removeFromParent();
      continue;
    }

    if (keptIndices.length >= 3 && dropped < triCount * 0.65) {
      const geom = m.geometry;
      const pos = geom.getAttribute('position');
      const norm = geom.getAttribute('normal');
      const uv = geom.getAttribute('uv');
      const uv1 = geom.getAttribute('uv1');
      const col = geom.getAttribute('color');
      const remap = new Map<number, number>();
      const outPos: number[] = [];
      const outNorm: number[] = [];
      const outUv: number[] = [];
      const outUv1: number[] = [];
      const outCol: number[] = [];
      const outIdx: number[] = [];

      const mapVert = (origIdx: number): number => {
        let mapped = remap.get(origIdx);
        if (mapped === undefined) {
          mapped = remap.size;
          remap.set(origIdx, mapped);
          outPos.push(pos.getX(origIdx), pos.getY(origIdx), pos.getZ(origIdx));
          if (norm) outNorm.push(norm.getX(origIdx), norm.getY(origIdx), norm.getZ(origIdx));
          if (uv) outUv.push(uv.getX(origIdx), uv.getY(origIdx));
          if (uv1) outUv1.push(uv1.getX(origIdx), uv1.getY(origIdx));
          if (col) outCol.push(col.getX(origIdx), col.getY(origIdx), col.getZ(origIdx));
        }
        return mapped;
      };

      const nextGeom = new THREE.BufferGeometry();
      if (keptGroupIds.length > 0 && Array.isArray(geom.groups) && geom.groups.length > 0) {
        const byMat = new Map<number, number[]>();
        for (let t = 0; t < keptGroupIds.length; t++) {
          const matId = keptGroupIds[t];
          let bucket = byMat.get(matId);
          if (!bucket) {
            bucket = [];
            byMat.set(matId, bucket);
          }
          bucket.push(keptIndices[t * 3], keptIndices[t * 3 + 1], keptIndices[t * 3 + 2]);
        }
        for (const [matId, indices] of byMat.entries()) {
          const start = outIdx.length;
          for (const origIdx of indices) {
            outIdx.push(mapVert(origIdx));
          }
          nextGeom.addGroup(start, indices.length, matId);
        }
      } else {
        for (const origIdx of keptIndices) {
          outIdx.push(mapVert(origIdx));
        }
      }

      nextGeom.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
      if (norm) nextGeom.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
      else nextGeom.computeVertexNormals();
      if (uv) nextGeom.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
      if (uv1) nextGeom.setAttribute('uv1', new THREE.Float32BufferAttribute(outUv1, 2));
      if (col) nextGeom.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3));
      nextGeom.setIndex(outIdx);
      nextGeom.computeBoundingBox();
      nextGeom.computeBoundingSphere();
      m.geometry = nextGeom;
      if (!geom.userData?.sharedAsset && !geom.userData?.isGlobalCache) {
        try {
          geom.dispose();
        } catch (_) {}
      }
    }
  }
}

function hasRenderableGeometry(group: THREE.Object3D): boolean {
  let validMeshes = 0;
  group.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.visible || !child.geometry) return;
    const pos = child.geometry.getAttribute?.('position');
    if (pos && pos.count >= 3) {
      validMeshes += 1;
    }
  });
  return validMeshes > 0;
}

function buildSafeNormalizedDistrictWrapper(
  rawScene: THREE.Group,
  targetSize: number,
  type?: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN',
  skipPrune = false
): THREE.Group | null {
  const innerGroup = new THREE.Group();
  innerGroup.add(rawScene);
  if (!skipPrune) {
    pruneOutlierMeshesAndVertices(innerGroup);
  }
  if (!hasRenderableGeometry(innerGroup)) {
    innerGroup.remove(rawScene);
    return null;
  }

  innerGroup.position.set(0, 0, 0);
  innerGroup.rotation.set(0, 0, 0);
  innerGroup.scale.set(1, 1, 1);
  innerGroup.updateMatrixWorld(true);

  const visibleMeshes: THREE.Mesh[] = [];
  innerGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.visible || !child.geometry || hasOnlyInvisibleMaterials(child)) return;
    const pos = child.geometry.getAttribute?.('position');
    if (pos && pos.count >= 3) {
      try {
        child.geometry.computeBoundingBox();
      } catch (_) {}
      visibleMeshes.push(child);
    }
  });

  const stats = computeRobustWorldVertexBounds(visibleMeshes);
  if (!stats) {
    innerGroup.remove(rawScene);
    return null;
  }

  // Usar límites robustos ante cualquier vértice atípico residual para que nunca
  // encoja ni haga flotar el edificio sobre el suelo (especialmente en GLBs móviles)
  const coreSpanX = Math.max(1e-4, stats.p98X - stats.p02X);
  const coreSpanY = Math.max(1e-4, stats.p98Y - stats.p02Y);
  const coreSpanZ = Math.max(1e-4, stats.p98Z - stats.p02Z);

  const effMinX = stats.p02X - stats.minX > coreSpanX * 0.25 ? stats.p02X : stats.minX;
  const effMaxX = stats.maxX - stats.p98X > coreSpanX * 0.25 ? stats.p98X : stats.maxX;
  const effMinY = stats.p02Y - stats.minY > coreSpanY * 0.06 ? stats.p02Y : stats.minY;
  const effMaxY = stats.maxY - stats.p98Y > coreSpanY * 0.25 ? stats.p98Y : stats.maxY;
  const effMinZ = stats.p02Z - stats.minZ > coreSpanZ * 0.25 ? stats.p02Z : stats.minZ;
  const effMaxZ = stats.maxZ - stats.p98Z > coreSpanZ * 0.25 ? stats.p98Z : stats.maxZ;

  const sizeX = Math.max(0, effMaxX - effMinX);
  const sizeY = Math.max(0, effMaxY - effMinY);
  const sizeZ = Math.max(0, effMaxZ - effMinZ);
  const centerX = (effMinX + effMaxX) * 0.5;
  const centerZ = (effMinZ + effMaxZ) * 0.5;

  const footprintMax = Math.max(sizeX, sizeZ);
  const maxDim = Math.max(sizeX, sizeY, sizeZ);
  const normDim =
    type === 'TAVERN' && footprintMax > 0.01
      ? Math.max(footprintMax, sizeY * 0.72)
      : maxDim;

  if (
    !Number.isFinite(normDim) ||
    normDim <= 0.001 ||
    !Number.isFinite(centerX) ||
    !Number.isFinite(effMinY) ||
    !Number.isFinite(centerZ)
  ) {
    innerGroup.remove(rawScene);
    return null;
  }

  const scale = targetSize / normDim;
  // Asentar la base ligeramente a -0.02 para evitar cualquier rendija visual sobre el empedrado
  innerGroup.position.set(-centerX * scale, -effMinY * scale - 0.02, -centerZ * scale);
  innerGroup.scale.set(scale, scale, scale);

  // Añadir grano/revoque sutil únicamente a materiales opacos totalmente planos sin textura ni vertexColors
  // para que ningún edificio lejano del GLB luzca como geometría plástica lisa.
  const subtleGrainTex = getSubtleWeatheringGrainTexture();
  innerGroup.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.geometry || !child.material) return;
    const hasVertexColors = Boolean(child.geometry.getAttribute?.('color'));
    const hasUv = Boolean(child.geometry.getAttribute?.('uv'));
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const rawMat of mats) {
      if (type === 'FORGE' && (!rawMat.transparent || (rawMat.opacity ?? 1) > 0.05)) {
        rawMat.side = THREE.DoubleSide;
        rawMat.shadowSide = THREE.DoubleSide;
        rawMat.needsUpdate = true;
      }
      if (
        rawMat instanceof THREE.MeshStandardMaterial ||
        rawMat instanceof THREE.MeshPhysicalMaterial
      ) {
        if (type === 'ARENA' && !rawMat.transparent) {
          // Asegurar respuesta de piedra escultórica a luces rasantes cálidas/frías sin añadir ventanas
          rawMat.roughness = Math.min(0.92, Math.max(rawMat.roughness ?? 0.82, 0.76));
          rawMat.metalness = Math.min(rawMat.metalness ?? 0.1, 0.2);
          rawMat.needsUpdate = true;
        }
        if (
          !hasVertexColors &&
          hasUv &&
          !rawMat.map &&
          !rawMat.transparent &&
          rawMat.metalness < 0.55
        ) {
          rawMat.map = subtleGrainTex;
          rawMat.roughness = Math.max(rawMat.roughness ?? 0.8, 0.78);
          rawMat.needsUpdate = true;
        }
      }
    }
  });

  const wrapper = new THREE.Group();
  wrapper.add(innerGroup);
  markAsSharedAsset(wrapper);
  return wrapper;
}

// Carga bajo demanda perezosa unificada (sin descargar modelos al importar el archivo)
export function loadDistrictGlbModel(type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN'): Promise<THREE.Group | null> {
  if (cachedGlbScenes[type]) {
    districtSettledMap[type] = true;
    districtAttemptedMap[type] = true;
    return Promise.resolve(cachedGlbScenes[type]);
  }
  if (glbLoadPromises[type]) {
    return glbLoadPromises[type]!;
  }

  const loadEpoch = districtEpochs[type] || 0;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  districtAbortControllers[type] = controller;

  const glbCacheKey = `glb_district_v3_${type}_${isMobileOptimizationTarget() ? 'm' : 'd'}`;
  const rawCandidateUrls = DISTRICT_GLB_URLS[type] || [];
  const urls = getOrderedGlbUrlsForKey(rawCandidateUrls, glbCacheKey);
  const targetSize = DISTRICT_TARGET_SIZES[type] || 32.0;

  const tryLoadFromUrlList = async (candidateUrls: string[]): Promise<THREE.Group | null> => {
    for (const url of candidateUrls) {
      if (loadEpoch !== (districtEpochs[type] || 0) || controller?.signal.aborted) {
        return null;
      }
      try {
        const gltf = await loadGltfFromUrl(url, controller?.signal);

        if (loadEpoch !== (districtEpochs[type] || 0) || controller?.signal.aborted) {
          if (gltf?.scene) disposeObject3DResources(gltf.scene, true);
          return null;
        }

        if (gltf && gltf.scene) {
          const rawScene = gltf.scene as THREE.Group;
          if (type !== 'FORGE') {
            pruneOutlierMeshesAndVertices(rawScene);
          }
          let root: THREE.Group = rawScene;
          try {
            const optimized = await optimizeGlbSceneAsync(rawScene, 'HERO_BUILDING', {
              preoptimizedMobile: isPreoptimizedMobileGlbUrl(url),
            });
            if (optimized && optimized.children.length > 0 && hasRenderableGeometry(optimized)) {
              root = optimized;
            }
          } catch (_) {
            root = rawScene;
          }

          if (loadEpoch !== (districtEpochs[type] || 0) || controller?.signal.aborted) {
            disposeObject3DResources(root, true);
            if (root !== rawScene) disposeObject3DResources(rawScene, true);
            return null;
          }

          let wrapper = buildSafeNormalizedDistrictWrapper(
            root,
            targetSize,
            type,
            type === 'FORGE' || root === rawScene
          );
          if (!wrapper && root !== rawScene) {
            disposeObject3DResources(root, true);
            wrapper = buildSafeNormalizedDistrictWrapper(rawScene, targetSize, type, true);
          }

          if (!wrapper) {
            console.warn(`[ProceduralDistrict:${type}] Geometría inválida al normalizar ${url}`);
            disposeObject3DResources(rawScene, true);
            markGlbUrlResult(glbCacheKey, url, false);
            continue;
          }

          markGlbUrlResult(glbCacheKey, url, true);
          cachedGlbScenes[type] = wrapper;
          districtSettledMap[type] = true;
          districtAttemptedMap[type] = true;
          return wrapper;
        }
      } catch (err) {
        if (
          loadEpoch !== (districtEpochs[type] || 0) ||
          isGlbLoadAbortError(err) ||
          controller?.signal.aborted
        ) {
          return null;
        }
        console.warn(`[ProceduralDistrict:${type}] Error cargando ${url}:`, err);
        markGlbUrlResult(glbCacheKey, url, false);
      }
    }
    return null;
  };

  let promise: Promise<THREE.Group | null> | null = null;
  promise = (async (): Promise<THREE.Group | null> => {
    const loadedPrimary = await tryLoadFromUrlList(urls);
    if (loadedPrimary) return loadedPrimary;
    if (loadEpoch !== (districtEpochs[type] || 0) || controller?.signal.aborted) {
      return null;
    }

    // Descubrimiento en vivo en el repositorio si las rutas canónicas fallaron (ej. cambio de nombre o subcarpeta)
    const repoGlbs = await getRepoGlbFilesAsync().catch(() => [] as string[]);
    if (loadEpoch !== (districtEpochs[type] || 0) || controller?.signal.aborted) {
      return null;
    }
    if (repoGlbs.length > 0) {
      const tokens = DISTRICT_DISCOVERY_TOKENS[type] || [];
      const seen = new Set(urls);
      const discoveredUrls: string[] = [];
      for (const relPath of repoGlbs) {
        const lower = relPath.toLowerCase();
        if (tokens.some((tok) => lower.includes(tok))) {
          const clean = relPath.replace(/^\/+/, '');
          for (const candidate of [`${MAIN_CDN}/${clean}`, `${MAIN_RAW}/${clean}`]) {
            if (!seen.has(candidate)) {
              seen.add(candidate);
              discoveredUrls.push(candidate);
            }
          }
        }
      }
      if (discoveredUrls.length > 0) {
        const loadedDiscovered = await tryLoadFromUrlList(
          getOrderedGlbUrlsForKey(discoveredUrls, glbCacheKey)
        );
        if (loadedDiscovered) return loadedDiscovered;
      }
    }

    if (loadEpoch === (districtEpochs[type] || 0)) {
      districtSettledMap[type] = false;
      districtAttemptedMap[type] = true;
    }
    return null;
  })().finally(() => {
    if (glbLoadPromises[type] === promise) {
      glbLoadPromises[type] = null;
    }
    if (districtAbortControllers[type] === controller) {
      districtAbortControllers[type] = null;
    }
  });

  glbLoadPromises[type] = promise;
  return promise;
}

export function disposeDistrictGlbAssets(): void {
  (['ARENA', 'SHOP', 'FORGE', 'TAVERN'] as const).forEach((type) => {
    districtEpochs[type] = (districtEpochs[type] || 0) + 1;
    const controller = districtAbortControllers[type];
    if (controller) {
      try {
        controller.abort();
      } catch (_) {}
      districtAbortControllers[type] = null;
    }
    const cached = cachedGlbScenes[type];
    if (cached) {
      disposeObject3DResources(cached, true);
    }
    cachedGlbScenes[type] = null;
    glbLoadPromises[type] = null;
    districtSettledMap[type] = false;
    districtAttemptedMap[type] = false;
  });
}

function useDistrictModel(type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN'): THREE.Group | null {
  const [model, setModel] = useState<THREE.Group | null>(() => cachedGlbScenes[type] || null);

  useEffect(() => {
    let isMounted = true;
    if (cachedGlbScenes[type]) {
      setModel(cachedGlbScenes[type]);
      return;
    }

    loadDistrictGlbModel(type).then((scene) => {
      if (isMounted && scene) {
        setModel(scene);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [type]);

  return model;
}

// Caché perezosa por tipo de distrito: se construye solo si un edificio necesita fallback mientras carga o tras fallo de CDN
const districtFallbackCache: Partial<Record<'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN', THREE.Group>> = {};

function refreshDistrictFallbackTextures(
  group: THREE.Group,
  type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN'
): void {
  const stoneTex = getDistantBuildingFacadeTexture('stone');
  const wallTex =
    type === 'TAVERN'
      ? getDistantBuildingFacadeTexture('tavern')
      : type === 'FORGE'
      ? getDistantBuildingFacadeTexture('forge')
      : type === 'SHOP'
      ? getDistantBuildingFacadeTexture('shop')
      : stoneTex;
  const roofHex =
    type === 'ARENA'
      ? '#8b2d30'
      : type === 'TAVERN'
      ? '#7c3f21'
      : type === 'FORGE'
      ? '#2b5575'
      : '#5b3778';
  const roofTex = getRoofTileTexture(roofHex);
  const timberTex = getOakBarkTexture();

  group.traverse((child: THREE.Object3D) => {
    if (!isMeshObject(child) || !child.material) return;
    const mat = child.material as THREE.MeshStandardMaterial;
    const role = child.userData?.fallbackRole;
    const targetTex =
      role === 'wall'
        ? wallTex
        : role === 'roof'
        ? roofTex
        : role === 'stone'
        ? stoneTex
        : role === 'timber'
        ? timberTex
        : null;
    if (targetTex && mat.map !== targetTex) {
      mat.map = targetTex;
      mat.needsUpdate = true;
    }
  });
}

function getDistrictFallbackTemplate(type: 'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN'): THREE.Group {
  const cached = districtFallbackCache[type];
  if (cached) {
    refreshDistrictFallbackTextures(cached, type);
    return cached;
  }

  const isMobile = isMobileOptimizationTarget();
  const group = new THREE.Group();

  const stoneMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#9aa6b5',
      map: getDistantBuildingFacadeTexture('stone'),
      roughness: 0.9,
    })
  );
  const timberMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#6b4a33',
      map: getOakBarkTexture(),
      roughness: 0.9,
    })
  );
  const goldMat = markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#d49a3a', metalness: 0.72, roughness: 0.35 })
  );

  if (type === 'ARENA') {
    const wallGeo = mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(23.5, 25.0, 1.4, 16), position: [0, 0.7, 0] },
      { geometry: new THREE.CylinderGeometry(21.0, 22.0, 10.5, 16), position: [0, 6.45, 0] },
      {
        geometry: new THREE.TorusGeometry(21.4, 0.85, 6, 16),
        position: [0, 11.9, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
      { geometry: new THREE.BoxGeometry(9.4, 9.8, 4.8), position: [0, 4.9, 20.5] },
      { geometry: new THREE.BoxGeometry(10.6, 1.2, 5.4), position: [0, 10.1, 20.5] },
    ]);
    const roofGeo = mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(22.2, 22.6, 1.4, 16), position: [0, 12.7, 0] },
      { geometry: new THREE.ConeGeometry(4.5, 4.2, 10), position: [-9.0, 13.6, 18.0] },
      { geometry: new THREE.ConeGeometry(4.5, 4.2, 10), position: [9.0, 13.6, 18.0] },
    ]);
    const portalGeo = markGeometryAsShared(new THREE.BoxGeometry(4.6, 6.2, 1.2));
    portalGeo.translate(0, 3.1, 22.6);

    const roofMat = markMaterialAsShared(
      new THREE.MeshStandardMaterial({
        color: '#c99393',
        map: getRoofTileTexture('#8b2d30'),
        roughness: 0.78,
      })
    );
    const portalMat = markMaterialAsShared(
      new THREE.MeshStandardMaterial({
        color: '#451a03',
        emissive: '#ef4444',
        emissiveIntensity: 0.35,
      })
    );

    const wallMesh = new THREE.Mesh(wallGeo, stoneMat);
    wallMesh.userData.fallbackRole = 'stone';
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.userData.fallbackRole = 'roof';
    const portalMesh = new THREE.Mesh(portalGeo, portalMat);

    [wallMesh, roofMesh, portalMesh].forEach((m) => {
      m.castShadow = !isMobile;
      m.receiveShadow = !isMobile;
      group.add(m);
    });
  } else {
    const isTavern = type === 'TAVERN';
    const isForge = type === 'FORGE';
    const w = type === 'SHOP' ? 24 : 21;
    const d = type === 'SHOP' ? 22 : 19;
    const h = type === 'SHOP' ? 10 : 8.5;
    const doorZ = isTavern ? -d / 2 - 0.3 : d / 2 + 0.3;

    const facadeVariant = isTavern ? 'tavern' : isForge ? 'forge' : 'shop';
    const roofHex = isTavern ? '#7c3f21' : isForge ? '#2b5575' : '#5b3778';
    const bodyTint = isTavern ? '#d4c3b0' : isForge ? '#aeb8c6' : '#c0b5d4';
    const roofTint = isTavern ? '#ccb39f' : isForge ? '#a5c2d9' : '#c9b4de';

    const foundationGeo = mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(w + 2.4, 1.2, d + 2.4), position: [0, 0.6, 0] },
      { geometry: new THREE.BoxGeometry(w + 0.8, 0.7, d + 0.8), position: [0, h + 1.05, 0] },
      // Chimenea lateral de piedra para romper la silueta rectangular
      {
        geometry: new THREE.BoxGeometry(2.4, h + 5.8, 2.4),
        position: [w * 0.32, (h + 5.8) / 2 + 0.8, -d * 0.28],
      },
    ]);
    const bodyGeo = mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(w, h, d), position: [0, h / 2 + 1.1, 0] },
      {
        geometry: new THREE.CylinderGeometry(2.75, 2.95, h + 3.2, 12),
        position: [-w / 2 + 1.4, (h + 3.2) / 2 + 0.6, d / 2 - 1.4],
      },
      {
        geometry: new THREE.CylinderGeometry(2.75, 2.95, h + 3.2, 12),
        position: [w / 2 - 1.4, (h + 3.2) / 2 + 0.6, d / 2 - 1.4],
      },
    ]);
    const timberGeo = mergeStaticGeometries([
      // Pilares de madera en esquinas y cornisa de alero
      { geometry: new THREE.BoxGeometry(0.95, h + 0.4, 0.95), position: [-w / 2, h / 2 + 1.1, -d / 2] },
      { geometry: new THREE.BoxGeometry(0.95, h + 0.4, 0.95), position: [w / 2, h / 2 + 1.1, -d / 2] },
      { geometry: new THREE.BoxGeometry(w + 1.2, 0.65, 0.65), position: [0, h * 0.55 + 1.1, d / 2 + 0.15] },
      { geometry: new THREE.BoxGeometry(w + 1.2, 0.65, 0.65), position: [0, h * 0.55 + 1.1, -d / 2 - 0.15] },
      { geometry: new THREE.BoxGeometry(0.65, 0.65, d + 1.2), position: [w / 2 + 0.15, h * 0.55 + 1.1, 0] },
      { geometry: new THREE.BoxGeometry(0.65, 0.65, d + 1.2), position: [-w / 2 - 0.15, h * 0.55 + 1.1, 0] },
    ]);
    const roofGeo = mergeStaticGeometries([
      {
        geometry: new THREE.ConeGeometry(Math.max(w, d) * 0.8, 7.0, 4),
        position: [0, h + 4.7, 0],
        rotation: [0, Math.PI / 4, 0],
      },
      {
        geometry: new THREE.ConeGeometry(3.4, 3.8, 12),
        position: [-w / 2 + 1.4, h + 5.5, d / 2 - 1.4],
      },
      {
        geometry: new THREE.ConeGeometry(3.4, 3.8, 12),
        position: [w / 2 - 1.4, h + 5.5, d / 2 - 1.4],
      },
    ]);
    const trimGeo = mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(3.8, 5.2, 0.8), position: [0, 3.2, doorZ] },
      { geometry: new THREE.SphereGeometry(0.65, 8, 8), position: [0, h + 8.3, 0] },
    ]);

    const bodyMat = markMaterialAsShared(
      new THREE.MeshStandardMaterial({
        color: bodyTint,
        map: getDistantBuildingFacadeTexture(facadeVariant),
        roughness: 0.88,
      })
    );
    const roofMat = markMaterialAsShared(
      new THREE.MeshStandardMaterial({
        color: roofTint,
        map: getRoofTileTexture(roofHex),
        roughness: 0.78,
      })
    );

    const foundationMesh = new THREE.Mesh(foundationGeo, stoneMat);
    foundationMesh.userData.fallbackRole = 'stone';
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.userData.fallbackRole = 'wall';
    const timberMesh = new THREE.Mesh(timberGeo, timberMat);
    timberMesh.userData.fallbackRole = 'timber';
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.userData.fallbackRole = 'roof';
    const trimMesh = new THREE.Mesh(trimGeo, goldMat);

    [foundationMesh, bodyMesh, timberMesh, roofMesh, trimMesh].forEach((m) => {
      m.castShadow = !isMobile;
      m.receiveShadow = !isMobile;
      group.add(m);
    });
  }

  districtFallbackCache[type] = markAsSharedAsset(group);
  return districtFallbackCache[type]!;
}

const colosseumBrazierGeos = {
  // Brasero ceremonial de entrada asentado estrictamente en Y = 0
  stand: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.68, 0.84, 0.34, 8), position: [0, 0.17, 0] },
      { geometry: new THREE.CylinderGeometry(0.32, 0.44, 1.22, 8), position: [0, 0.95, 0] },
      { geometry: new THREE.CylinderGeometry(0.76, 0.42, 0.48, 10), position: [0, 1.76, 0] },
      {
        geometry: new THREE.TorusGeometry(0.74, 0.08, 6, 12),
        position: [0, 2.0, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
    ])
  ),
  crownBowl: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.62, 0.36, 0.42, 8), position: [0, 0.21, 0] },
      {
        geometry: new THREE.TorusGeometry(0.62, 0.07, 6, 10),
        position: [0, 0.42, 0],
        rotation: [Math.PI / 2, 0, 0],
      },
    ])
  ),
  embers: markGeometryAsShared(new THREE.CylinderGeometry(0.62, 0.46, 0.14, 10)),
  archGlowPlane: markGeometryAsShared(new THREE.PlaneGeometry(7.6, 6.4)),
  archFloorSpill: markGeometryAsShared(new THREE.PlaneGeometry(16.8, 12.6)),
  brazierFloorPool: markGeometryAsShared(new THREE.PlaneGeometry(7.4, 7.4)),
  particleQuad: markGeometryAsShared(new THREE.PlaneGeometry(1, 1)),
};

// Props temáticos de arena flanqueando la entrada del Coliseo (todos asentados estrictamente en Y = 0)
const colosseumEntrancePropGeos = {
  // Columna baja de piedra tallada con pedestal escalonado y capitel (altura 2.02m)
  lowColumnStone: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(1.18, 0.24, 1.18), position: [0, 0.12, 0] },
      { geometry: new THREE.BoxGeometry(0.94, 0.18, 0.94), position: [0, 0.33, 0] },
      { geometry: new THREE.CylinderGeometry(0.36, 0.42, 1.32, 8), position: [0, 1.08, 0] },
      { geometry: new THREE.BoxGeometry(0.92, 0.16, 0.92), position: [0, 1.82, 0] },
      { geometry: new THREE.BoxGeometry(1.06, 0.14, 1.06), position: [0, 1.97, 0] },
    ])
  ),
  // Asta de hierro forjado y lanza ornamental sobre la columna baja para sostener el estandarte pequeño
  lowColumnIron: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.CylinderGeometry(0.16, 0.22, 0.14, 8), position: [0, 2.11, 0] },
      { geometry: new THREE.CylinderGeometry(0.048, 0.06, 2.02, 8), position: [0, 3.16, 0] },
      { geometry: new THREE.ConeGeometry(0.1, 0.34, 6), position: [0, 4.32, 0] },
      { geometry: new THREE.SphereGeometry(0.08, 6, 6), position: [0, 4.12, 0] },
    ])
  ),
  // Soporte de madera para armas/lanzas + astiles de 4 lanzas (descansa sobre Y = 0)
  weaponRackWood: markGeometryAsShared(
    mergeStaticGeometries([
      // Patas de apoyo anchas sobre el suelo (Y = 0)
      { geometry: new THREE.BoxGeometry(0.22, 0.16, 1.06), position: [-0.95, 0.08, 0] },
      { geometry: new THREE.BoxGeometry(0.22, 0.16, 1.06), position: [0.95, 0.08, 0] },
      // Postes verticales del caballete
      { geometry: new THREE.BoxGeometry(0.16, 1.62, 0.18), position: [-0.95, 0.89, -0.05] },
      { geometry: new THREE.BoxGeometry(0.16, 1.62, 0.18), position: [0.95, 0.89, -0.05] },
      // Travesaños horizontales (inferior y barra muescada superior)
      { geometry: new THREE.BoxGeometry(2.08, 0.14, 0.22), position: [0, 0.34, 0.06] },
      { geometry: new THREE.BoxGeometry(2.14, 0.15, 0.2), position: [0, 1.42, -0.04] },
      // Astiles de 4 lanzas apoyadas con ligera inclinación hacia atrás
      {
        geometry: new THREE.CylinderGeometry(0.036, 0.04, 2.55, 6),
        position: [-0.62, 1.28, -0.02],
        rotation: [-0.1, 0, 0.04],
      },
      {
        geometry: new THREE.CylinderGeometry(0.036, 0.04, 2.75, 6),
        position: [-0.22, 1.38, -0.02],
        rotation: [-0.08, 0, -0.02],
      },
      {
        geometry: new THREE.CylinderGeometry(0.036, 0.04, 2.68, 6),
        position: [0.22, 1.34, -0.02],
        rotation: [-0.11, 0, 0.03],
      },
      {
        geometry: new THREE.CylinderGeometry(0.038, 0.042, 2.86, 6),
        position: [0.62, 1.43, -0.02],
        rotation: [-0.09, 0, -0.04],
      },
    ])
  ),
  // Puntas de lanza de acero, hoja de alabarda y mandoble de arena (captan reflejos cálidos del fuego)
  weaponRackSteel: markGeometryAsShared(
    mergeStaticGeometries([
      // Puntas de lanza
      {
        geometry: new THREE.ConeGeometry(0.095, 0.44, 4),
        position: [-0.67, 2.7, -0.15],
        rotation: [-0.1, Math.PI / 4, 0.04],
      },
      {
        geometry: new THREE.ConeGeometry(0.105, 0.5, 4),
        position: [-0.2, 2.93, -0.13],
        rotation: [-0.08, Math.PI / 4, -0.02],
      },
      {
        geometry: new THREE.ConeGeometry(0.098, 0.46, 4),
        position: [0.18, 2.84, -0.17],
        rotation: [-0.11, Math.PI / 4, 0.03],
      },
      // Alabarda en el extremo derecho
      {
        geometry: new THREE.ConeGeometry(0.095, 0.42, 4),
        position: [0.68, 3.01, -0.15],
        rotation: [-0.09, Math.PI / 4, -0.04],
      },
      {
        geometry: new THREE.BoxGeometry(0.32, 0.42, 0.04),
        position: [0.82, 2.64, -0.12],
        rotation: [-0.09, 0, -0.08],
      },
      // Mandoble de gladiador apoyado al frente del soporte
      {
        geometry: new THREE.BoxGeometry(0.14, 1.18, 0.035),
        position: [0.02, 0.88, 0.14],
        rotation: [-0.14, 0, 0.05],
      },
      {
        geometry: new THREE.BoxGeometry(0.46, 0.07, 0.07),
        position: [-0.01, 1.48, 0.05],
        rotation: [-0.14, 0, 0.05],
      },
    ])
  ),
  // Aros de bronce, guardas y empuñaduras ornamentales
  weaponRackBronze: markGeometryAsShared(
    mergeStaticGeometries([
      { geometry: new THREE.BoxGeometry(0.24, 0.18, 0.24), position: [-0.95, 1.69, -0.05] },
      { geometry: new THREE.BoxGeometry(0.24, 0.18, 0.24), position: [0.95, 1.69, -0.05] },
      { geometry: new THREE.CylinderGeometry(0.052, 0.052, 0.12, 6), position: [-0.65, 2.46, -0.13] },
      { geometry: new THREE.CylinderGeometry(0.055, 0.055, 0.12, 6), position: [-0.21, 2.66, -0.11] },
      { geometry: new THREE.CylinderGeometry(0.052, 0.052, 0.12, 6), position: [0.2, 2.59, -0.14] },
      { geometry: new THREE.CylinderGeometry(0.055, 0.055, 0.12, 6), position: [0.66, 2.78, -0.13] },
      {
        geometry: new THREE.CylinderGeometry(0.032, 0.032, 0.28, 6),
        position: [-0.02, 1.65, 0.03],
        rotation: [-0.14, 0, 0.05],
      },
      { geometry: new THREE.SphereGeometry(0.065, 6, 6), position: [-0.03, 1.8, 0.01] },
    ])
  ),
  // Escudo redondo de gladiador apoyado con el borde inferior tocando Y = 0
  shieldFace: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.CylinderGeometry(0.56, 0.56, 0.07, 18),
        position: [0, 0.59, 0.08],
        rotation: [Math.PI / 2 - 0.24, 0, 0],
      },
    ])
  ),
  shieldRimAndBoss: markGeometryAsShared(
    mergeStaticGeometries([
      {
        geometry: new THREE.TorusGeometry(0.56, 0.045, 6, 18),
        position: [0, 0.59, 0.1],
        rotation: [-0.24, 0, 0],
      },
      {
        geometry: new THREE.SphereGeometry(0.14, 10, 8),
        position: [0, 0.6, 0.13],
        scale: [1, 1, 0.55],
      },
    ])
  ),
};

const colosseumBrazierMats = {
  iron: markMaterialAsShared(
    new THREE.MeshStandardMaterial({ color: '#272c36', metalness: 0.72, roughness: 0.48 })
  ),
  embers: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 2.4,
      roughness: 0.6,
      toneMapped: false,
    })
  ),
};

const colosseumEntrancePropMats = {
  columnStone: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#b4bcc7',
      roughness: 0.84,
      metalness: 0.06,
    })
  ),
  rackWood: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#9c714c',
      roughness: 0.86,
      metalness: 0.05,
    })
  ),
  rackSteel: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.78,
      roughness: 0.3,
    })
  ),
  rackBronze: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#d4a02c',
      metalness: 0.76,
      roughness: 0.34,
    })
  ),
  shieldFace: markMaterialAsShared(
    new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.68,
      metalness: 0.18,
    })
  ),
};

function syncColosseumEntrancePropTextures(): void {
  const stoneTex = getDistantBuildingFacadeTexture('stone');
  const woodTex = getOakBarkTexture();
  const shieldTex = getArenaShieldTexture();

  if (colosseumEntrancePropMats.columnStone.map !== stoneTex) {
    colosseumEntrancePropMats.columnStone.map = stoneTex;
    colosseumEntrancePropMats.columnStone.needsUpdate = true;
  }
  if (colosseumEntrancePropMats.rackWood.map !== woodTex) {
    colosseumEntrancePropMats.rackWood.map = woodTex;
    colosseumEntrancePropMats.rackWood.needsUpdate = true;
  }
  if (colosseumEntrancePropMats.shieldFace.map !== shieldTex) {
    colosseumEntrancePropMats.shieldFace.map = shieldTex;
    colosseumEntrancePropMats.shieldFace.needsUpdate = true;
  }
}

const NOOP_COLOSSEUM_RAYCAST = () => {};
const TOTAL_COLOSSEUM_BRAZIERS = 6;
const tempBrazierDummy = new THREE.Object3D();
const tempBrazierQuat = new THREE.Quaternion();
const tempBrazierSpinQuat = new THREE.Quaternion();
const tempBrazierInvParentQuat = new THREE.Quaternion();
const tempBrazierLocalCamQuat = new THREE.Quaternion();
const tempBrazierZAxis = new THREE.Vector3(0, 0, 1);

interface BrazierFireRefs {
  outer: THREE.Sprite | null;
  mid: THREE.Sprite | null;
  core: THREE.Sprite | null;
  halo: THREE.Sprite | null;
}

interface BrazierParticleSpec {
  brazierIndex: number;
  phase: number;
  speed: number;
  riseHeight: number;
  baseOffsetX: number;
  baseOffsetZ: number;
  driftX: number;
  driftZ: number;
  swayAmp: number;
  swayFreq: number;
  size: number;
  spinSpeed: number;
}

/**
 * Iluminación arquitectónica del Coliseo (sin añadir ventanas al modelo 3D):
 * - Luz cálida suave saliendo desde el arco de la entrada principal + derrame sobre el empedrado.
 * - Dos braseros encendidos flanqueando la entrada principal y cuatro braseros en la corona superior,
 *   con llamas orgánicas multicapa (blanco-amarillo en el núcleo a naranja suave en las puntas)
 *   y halos radiales difuminados con parpadeo sutil.
 */
const ColosseumEntranceAndCrownLighting = React.memo(function ColosseumEntranceAndCrownLighting({
  entranceZ,
  crownY,
  crownRx,
  crownRz,
  wallBanners,
  timeOfDay,
  isPaused = false,
}: {
  entranceZ: number;
  crownY: number;
  crownRx: number;
  crownRz: number;
  wallBanners: MedievalBannerPlacement[];
  timeOfDay: 0 | 1 | 2;
  isPaused?: boolean;
}) {
  const isMobile = isMobileOptimizationTarget();
  const isNight = timeOfDay === 2;
  const isSunset = timeOfDay === 1;
  const isBraziersLit = isNight || isSunset;
  const archLightRef = useRef<THREE.PointLight>(null);
  const sparksMeshRef = useRef<THREE.InstancedMesh>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);
  const animTimeRef = useRef(0);
  const brazierRefs = useRef<BrazierFireRefs[]>(
    Array.from({ length: TOTAL_COLOSSEUM_BRAZIERS }, () => ({
      outer: null,
      mid: null,
      core: null,
      halo: null,
    }))
  );

  const warmGlowTex = useMemo(() => getWarmLightGlowTexture('#ff9a38'), []);
  const coolGlowTex = useMemo(() => getWarmLightGlowTexture('#7dd3fc'), []);
  const softHaloTex = useMemo(() => getSoftRadialHaloTexture('#ff9b34'), []);
  const sparkGlowTex = useMemo(() => getSoftRadialHaloTexture('#ffb84d'), []);
  const smokeWispTex = useMemo(() => getSoftSmokeWispTexture(), []);
  const flameOuterTex = useMemo(() => getOrganicFlameTexture('outer'), []);
  const flameMidTex = useMemo(() => getOrganicFlameTexture('mid'), []);
  const flameCoreTex = useMemo(() => getOrganicFlameTexture('core'), []);

  // Sincronizar texturas procedurales cacheadas para columnas bajas, soportes de armas, escudos y brasas
  useMemo(() => {
    syncColosseumEntrancePropTextures();
    // Reflejo cálido muy sutil sobre el acero/bronce en horario nocturno o atardecer por la cercanía a los braseros
    const fireSheenHex = isNight ? '#421904' : isSunset ? '#2e1204' : '#000000';
    colosseumEntrancePropMats.rackSteel.emissive.set(fireSheenHex);
    colosseumEntrancePropMats.rackSteel.emissiveIntensity = isNight ? 0.24 : isSunset ? 0.14 : 0;
    colosseumEntrancePropMats.rackBronze.emissive.set(fireSheenHex);
    colosseumEntrancePropMats.rackBronze.emissiveIntensity = isNight ? 0.28 : isSunset ? 0.16 : 0;

    // De día los braseros descansan con carbón apagado; al atardecer y de noche brillan encendidos
    if (isBraziersLit) {
      colosseumBrazierMats.embers.color.set('#f97316');
      colosseumBrazierMats.embers.emissive.set('#ea580c');
      colosseumBrazierMats.embers.emissiveIntensity = isNight ? 2.4 : 1.9;
    } else {
      colosseumBrazierMats.embers.color.set('#2c2927');
      colosseumBrazierMats.embers.emissive.set('#000000');
      colosseumBrazierMats.embers.emissiveIntensity = 0;
    }
  }, [isNight, isSunset, isBraziersLit]);

  // Materiales ligeros por brasero compartiendo las mismas texturas cacheadas para permitir
  // rotación (vaivén) y parpadeo de opacidad independientes sin crear asignaciones en useFrame.
  const brazierSpriteMats = useMemo(() => {
    const haloBaseOpacity = isNight ? 0.78 : isSunset ? 0.56 : 0.28;
    return Array.from({ length: TOTAL_COLOSSEUM_BRAZIERS }, () => ({
      outer: new THREE.SpriteMaterial({
        map: flameOuterTex,
        color: '#ffb05c',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      mid: new THREE.SpriteMaterial({
        map: flameMidTex,
        color: '#ffdf88',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      core: new THREE.SpriteMaterial({
        map: flameCoreTex,
        color: '#fff9e6',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      halo: new THREE.SpriteMaterial({
        map: softHaloTex,
        color: '#ffb454',
        transparent: true,
        opacity: haloBaseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    }));
  }, [flameOuterTex, flameMidTex, flameCoreTex, softHaloTex, isNight, isSunset]);

  useEffect(() => {
    return () => {
      brazierSpriteMats.forEach((set) => {
        set.outer.dispose();
        set.mid.dispose();
        set.core.dispose();
        set.halo.dispose();
      });
    };
  }, [brazierSpriteMats]);

  const entranceBraziers = useMemo<[number, number, number][]>(
    () => [
      [-4.25, 0, entranceZ + 1.05],
      [4.25, 0, entranceZ + 1.05],
    ],
    [entranceZ]
  );

  // Dos columnas bajas con estandartes pequeños y dos soportes de armas/lanzas + escudos apoyados
  // flanqueando el arco principal con pasillo central amplio (>8.5m libres) sin bloquear al jugador.
  const entranceArenaFlanks = useMemo(
    () => [
      {
        side: -1 as const,
        columnPos: [-5.65, 0, entranceZ + 1.95] as [number, number, number],
        columnRotY: 0.24,
        rackPos: [-6.95, 0, entranceZ + 0.65] as [number, number, number],
        rackRotY: 0.46,
        shieldOffset: [0.95, 0, 0.42] as [number, number, number],
        shieldRotY: -0.24,
      },
      {
        side: 1 as const,
        columnPos: [5.65, 0, entranceZ + 1.95] as [number, number, number],
        columnRotY: -0.24,
        rackPos: [6.95, 0, entranceZ + 0.65] as [number, number, number],
        rackRotY: -0.46,
        shieldOffset: [-0.95, 0, 0.42] as [number, number, number],
        shieldRotY: 0.24,
      },
    ],
    [entranceZ]
  );

  // Integrar los dos estandartes pequeños de las columnas bajas en el mismo InstancedMesh ondeante
  const combinedColosseumBanners = useMemo<MedievalBannerPlacement[]>(
    () => [
      ...wallBanners,
      ...entranceArenaFlanks.map((flank, idx) => ({
        position: [
          flank.columnPos[0] + Math.sin(flank.columnRotY) * 0.14,
          3.96,
          flank.columnPos[2] + Math.cos(flank.columnRotY) * 0.14,
        ] as [number, number, number],
        rotationY: flank.columnRotY,
        width: 1.02,
        height: 1.85,
        variant: 'crimson' as const,
        phase: 0.65 + idx * 1.9,
      })),
    ],
    [wallBanners, entranceArenaFlanks]
  );

  const crownBraziers = useMemo<[number, number, number][]>(() => {
    const angles = [-0.88, -0.34, 0.34, 0.88];
    return angles.map((ang) => [
      Math.sin(ang) * crownRx,
      crownY,
      Math.cos(ang) * crownRz,
    ]);
  }, [crownRx, crownRz, crownY]);

  // Orígenes locales del fuego de cada uno de los 6 braseros (2 de entrada + 4 de corona)
  const brazierFlameOrigins = useMemo<[number, number, number][]>(() => {
    const list: [number, number, number][] = [];
    for (const p of entranceBraziers) {
      list.push([p[0], p[1] + 2.25, p[2]]);
    }
    for (const p of crownBraziers) {
      list.push([p[0], p[1] + 0.68, p[2]]);
    }
    return list;
  }, [entranceBraziers, crownBraziers]);

  // Conteo deliberadamente bajo para preservar FPS: 3 chispas/brasero en PC (2 en móvil)
  const sparksPerBrazier = isMobile ? 2 : 3;
  const sparkCount = TOTAL_COLOSSEUM_BRAZIERS * sparksPerBrazier;
  const sparkSpecs = useMemo<BrazierParticleSpec[]>(() => {
    const out: BrazierParticleSpec[] = [];
    for (let b = 0; b < TOTAL_COLOSSEUM_BRAZIERS; b++) {
      for (let k = 0; k < sparksPerBrazier; k++) {
        const idx = b * sparksPerBrazier + k;
        const h1 = ((Math.sin(idx * 41.7 + 3.2) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.sin(idx * 79.3 + 12.6) * 29713.1729) % 1 + 1) % 1;
        const h3 = ((Math.sin(idx * 23.9 + 8.1) * 19531.1173) % 1 + 1) % 1;
        out.push({
          brazierIndex: b,
          phase: k / sparksPerBrazier + h1 * 0.28,
          speed: 0.19 + h2 * 0.11,
          riseHeight: (b < 2 ? 3.2 : 3.7) + h3 * 1.4,
          baseOffsetX: (h1 - 0.5) * 0.55,
          baseOffsetZ: (h2 - 0.5) * 0.55,
          driftX: 0.22 + (h3 - 0.35) * 0.65,
          driftZ: (h2 - 0.5) * 0.45,
          swayAmp: 0.18 + h1 * 0.2,
          swayFreq: 1.4 + h3 * 1.1,
          size: 0.16 + h2 * 0.12,
          spinSpeed: 0,
        });
      }
    }
    return out;
  }, [sparksPerBrazier]);

  // Humo muy tenue: 2 volutas/brasero en PC (1 en móvil)
  const smokePerBrazier = isMobile ? 1 : 2;
  const smokeCount = TOTAL_COLOSSEUM_BRAZIERS * smokePerBrazier;
  const smokeSpecs = useMemo<BrazierParticleSpec[]>(() => {
    const out: BrazierParticleSpec[] = [];
    for (let b = 0; b < TOTAL_COLOSSEUM_BRAZIERS; b++) {
      for (let k = 0; k < smokePerBrazier; k++) {
        const idx = b * smokePerBrazier + k;
        const h1 = ((Math.sin(idx * 53.1 + 6.7) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.sin(idx * 97.9 + 1.4) * 29713.1729) % 1 + 1) % 1;
        out.push({
          brazierIndex: b,
          phase: k / smokePerBrazier + h1 * 0.35,
          speed: 0.11 + h2 * 0.045,
          riseHeight: (b < 2 ? 3.9 : 4.4) + h1 * 1.1,
          baseOffsetX: (h1 - 0.5) * 0.35,
          baseOffsetZ: (h2 - 0.5) * 0.35,
          driftX: 0.45 + (h1 - 0.25) * 0.65,
          driftZ: (h2 - 0.5) * 0.5,
          swayAmp: 0.22 + h2 * 0.18,
          swayFreq: 0.7 + h1 * 0.45,
          size: 1.65 + h2 * 0.75,
          spinSpeed: (idx % 2 === 0 ? 1 : -1) * (0.16 + h1 * 0.14),
        });
      }
    }
    return out;
  }, [smokePerBrazier]);

  const sparkMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: sparkGlowTex,
        color: '#ffd080',
        transparent: true,
        opacity: isNight ? 0.9 : isSunset ? 0.72 : 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [sparkGlowTex, isNight, isSunset]
  );

  const smokeMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: smokeWispTex,
        color: isNight ? '#7c8ba3' : isSunset ? '#9ca3af' : '#cbd5e1',
        transparent: true,
        opacity: isNight ? 0.13 : isSunset ? 0.11 : 0.075,
        depthWrite: false,
      }),
    [smokeWispTex, isNight, isSunset]
  );

  useEffect(() => {
    return () => {
      try {
        sparkMat.dispose();
      } catch (_) {}
      try {
        smokeMat.dispose();
      } catch (_) {}
    };
  }, [sparkMat, smokeMat]);

  const sparkArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [colosseumBrazierGeos.particleQuad, sparkMat, sparkCount],
    [sparkMat, sparkCount]
  );
  const smokeArgs = useMemo<[THREE.BufferGeometry, THREE.Material, number]>(
    () => [colosseumBrazierGeos.particleQuad, smokeMat, smokeCount],
    [smokeMat, smokeCount]
  );

  const baseArchIntensity = isNight ? 68 : isSunset ? 38 : 0;
  const baseHaloOpacity = isNight ? 0.78 : isSunset ? 0.56 : 0;

  useFrame((state, delta) => {
    if (!isBraziersLit) {
      if (archLightRef.current && archLightRef.current.intensity !== 0) {
        archLightRef.current.intensity = 0;
      }
      return;
    }

    if (!isPaused) {
      animTimeRef.current += Math.min(Math.max(0, delta || 0), 0.05);
    }
    const t = animTimeRef.current;
    if (archLightRef.current) {
      const pulse =
        1 +
        Math.sin(t * 4.5) * 0.065 +
        Math.cos(t * 7.8) * 0.035 +
        Math.sin(t * 13.1) * 0.018;
      archLightRef.current.intensity = baseArchIntensity * pulse;
    }

    for (let i = 0; i < TOTAL_COLOSSEUM_BRAZIERS; i++) {
      const refs = brazierRefs.current[i];
      const mats = brazierSpriteMats[i];
      if (!refs || !mats) continue;

      const isCrown = i >= 2;
      const sizeMult = isCrown ? 0.9 : 1.04;
      const w1 = Math.sin(t * 5.9 + i * 1.93);
      const w2 = Math.cos(t * 9.4 + i * 2.87);
      const w3 = Math.sin(t * 14.7 + i * 1.29);
      const stretch = 1 + w1 * 0.085 + w2 * 0.045 + w3 * 0.025;
      const squashX = 1 - (stretch - 1) * 0.36;

      if (refs.outer) {
        refs.outer.scale.set(1.52 * sizeMult * squashX, 1.92 * sizeMult * stretch, 1);
        mats.outer.rotation = w1 * 0.085 + w3 * 0.03;
        mats.outer.opacity = 0.84 + w2 * 0.08;
      }
      if (refs.mid) {
        const midStretch = 1 + w2 * 0.075 - w1 * 0.035;
        refs.mid.scale.set(1.16 * sizeMult * (1 - (midStretch - 1) * 0.3), 1.48 * sizeMult * midStretch, 1);
        mats.mid.rotation = -w2 * 0.075 + w1 * 0.025;
        mats.mid.opacity = 0.85 + w1 * 0.08;
      }
      if (refs.core) {
        const corePulse = 1 + w3 * 0.065 + w1 * 0.04;
        refs.core.scale.set(0.76 * sizeMult * corePulse, 0.96 * sizeMult * corePulse, 1);
        mats.core.rotation = w3 * 0.045;
      }
      if (refs.halo) {
        const haloBase = (isNight ? 4.2 : isSunset ? 3.3 : 2.1) * sizeMult;
        const haloScale = haloBase * (0.94 + stretch * 0.075);
        refs.halo.scale.set(haloScale, haloScale, 1);
        mats.halo.opacity = baseHaloOpacity * (0.92 + w1 * 0.06 + w2 * 0.04);
      }
    }

    const refParent = sparksMeshRef.current?.parent ?? smokeMeshRef.current?.parent ?? null;
    if (refParent) {
      refParent.getWorldQuaternion(tempBrazierInvParentQuat).invert();
      tempBrazierLocalCamQuat.copy(tempBrazierInvParentQuat).multiply(state.camera.quaternion);
    } else {
      tempBrazierLocalCamQuat.copy(state.camera.quaternion);
    }

    // Chispas/brasas cálidas pequeñas ascendiendo lentamente desde cada brasero
    const sparksMesh = sparksMeshRef.current;
    if (sparksMesh) {
      for (let i = 0; i < sparkSpecs.length; i++) {
        const sp = sparkSpecs[i];
        const origin = brazierFlameOrigins[sp.brazierIndex];
        if (!origin) continue;
        const progress = (t * sp.speed + sp.phase) % 1;
        const sway = Math.sin(t * sp.swayFreq + i * 1.9) * sp.swayAmp * (0.35 + progress * 0.65);
        const x = origin[0] + sp.baseOffsetX + sp.driftX * progress + sway;
        const y = origin[1] + 0.35 + sp.riseHeight * progress;
        const z = origin[2] + sp.baseOffsetZ + sp.driftZ * progress;
        const env = Math.pow(Math.sin(progress * Math.PI), 0.68);
        const twinkle = 0.78 + 0.22 * Math.sin(t * 7.4 + i * 3.1);
        const s = sp.size * env * twinkle;

        tempBrazierDummy.position.set(x, y, z);
        tempBrazierDummy.quaternion.copy(tempBrazierLocalCamQuat);
        tempBrazierDummy.scale.set(s, s * 1.25, 1);
        tempBrazierDummy.updateMatrix();
        sparksMesh.setMatrixAt(i, tempBrazierDummy.matrix);
      }
      sparksMesh.instanceMatrix.needsUpdate = true;
    }

    // Volutas de humo muy tenue ascendiendo y disipándose despacio sobre las llamas
    const smokeMesh = smokeMeshRef.current;
    if (smokeMesh) {
      for (let i = 0; i < smokeSpecs.length; i++) {
        const sm = smokeSpecs[i];
        const origin = brazierFlameOrigins[sm.brazierIndex];
        if (!origin) continue;
        const progress = (t * sm.speed + sm.phase) % 1;
        const sway = Math.sin(t * sm.swayFreq + i * 2.4) * sm.swayAmp * progress;
        const x = origin[0] + sm.baseOffsetX + sm.driftX * progress + sway;
        const y = origin[1] + 0.95 + sm.riseHeight * progress;
        const z = origin[2] + sm.baseOffsetZ + sm.driftZ * progress;
        const fadeEnv = Math.sin(progress * Math.PI);
        const expand = 0.55 + progress * 0.85;
        const s = sm.size * expand * fadeEnv;

        tempBrazierSpinQuat.setFromAxisAngle(tempBrazierZAxis, t * sm.spinSpeed + i);
        tempBrazierQuat.copy(tempBrazierLocalCamQuat).multiply(tempBrazierSpinQuat);
        tempBrazierDummy.position.set(x, y, z);
        tempBrazierDummy.quaternion.copy(tempBrazierQuat);
        tempBrazierDummy.scale.set(s, s, 1);
        tempBrazierDummy.updateMatrix();
        smokeMesh.setMatrixAt(i, tempBrazierDummy.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Luz cálida suave emergiendo desde el arco de la entrada principal */}
      <pointLight
        ref={archLightRef}
        position={[0, 3.25, entranceZ + 1.55]}
        color="#ff9b3d"
        intensity={baseArchIntensity}
        distance={32}
        decay={1.8}
      />

      {/* Resplandor interior cálido y derrame en el arco de entrada (solo al atardecer y de noche) */}
      {isBraziersLit && (
        <>
          <mesh
            geometry={colosseumBrazierGeos.archGlowPlane}
            position={[0, 2.7, entranceZ - 0.1]}
            renderOrder={4}
            raycast={NOOP_COLOSSEUM_RAYCAST}
          >
            <meshBasicMaterial
              map={warmGlowTex}
              color="#ff9d3b"
              transparent
              opacity={isNight ? 0.62 : 0.42}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>

          <mesh
            geometry={colosseumBrazierGeos.archFloorSpill}
            position={[0, 0.022, entranceZ + 3.4]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={2}
            raycast={NOOP_COLOSSEUM_RAYCAST}
          >
            <meshBasicMaterial
              map={warmGlowTex}
              color="#ff9e3d"
              transparent
              opacity={isNight ? 0.54 : 0.34}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        </>
      )}

      {/* Variación atmosférica sutil sobre la fachada (baño cálido ascendente desde el pórtico y brillo lunar frío en la corona) sin coste extra de pointLights */}
      {(isNight || isSunset) && (
        <mesh
          geometry={colosseumBrazierGeos.archGlowPlane}
          position={[0, crownY * 0.56, entranceZ + 0.65]}
          scale={[3.2, 2.2, 1]}
          renderOrder={3}
          raycast={NOOP_COLOSSEUM_RAYCAST}
        >
          <meshBasicMaterial
            map={warmGlowTex}
            color="#ffaa4c"
            transparent
            opacity={isNight ? 0.2 : 0.12}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {isNight && (
        <mesh
          geometry={colosseumBrazierGeos.archGlowPlane}
          position={[-9.2, crownY * 0.85, entranceZ - 0.6]}
          scale={[2.6, 1.8, 1]}
          renderOrder={3}
          raycast={NOOP_COLOSSEUM_RAYCAST}
        >
          <meshBasicMaterial
            map={coolGlowTex}
            color="#93c5fd"
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Dos braseros flanqueando la entrada principal (apagados de día; encendidos al atardecer y de noche) */}
      {entranceBraziers.map((pos, idx) => {
        const mats = brazierSpriteMats[idx];
        return (
          <group key={`arena_entry_brazier_${idx}`} position={pos}>
            {isBraziersLit && (
              <mesh
                geometry={colosseumBrazierGeos.brazierFloorPool}
                position={[0, 0.024, 0.35]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={2}
                raycast={NOOP_COLOSSEUM_RAYCAST}
              >
                <meshBasicMaterial
                  map={warmGlowTex}
                  color="#ffa242"
                  transparent
                  opacity={isNight ? 0.34 : 0.2}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  polygonOffset
                  polygonOffsetFactor={-2}
                  polygonOffsetUnits={-2}
                />
              </mesh>
            )}
            <mesh
              geometry={colosseumBrazierGeos.stand}
              material={colosseumBrazierMats.iron}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
            />
            <mesh
              geometry={colosseumBrazierGeos.embers}
              material={colosseumBrazierMats.embers}
              position={[0, 1.98, 0]}
            />
            {isBraziersLit && (
              <>
                <sprite
                  ref={(el) => {
                    brazierRefs.current[idx].halo = el;
                  }}
                  material={mats.halo}
                  position={[0, 2.52, 0]}
                  scale={isNight ? [4.3, 4.3, 1] : [3.3, 3.3, 1]}
                  renderOrder={4}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[idx].outer = el;
                  }}
                  material={mats.outer}
                  position={[0, 2.54, 0]}
                  scale={[1.55, 1.95, 1]}
                  renderOrder={5}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[idx].mid = el;
                  }}
                  material={mats.mid}
                  position={[0, 2.44, 0]}
                  scale={[1.18, 1.5, 1]}
                  renderOrder={6}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[idx].core = el;
                  }}
                  material={mats.core}
                  position={[0, 2.28, 0]}
                  scale={[0.78, 0.98, 1]}
                  renderOrder={7}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
              </>
            )}
          </group>
        );
      })}

      {/* Props temáticos de arena de combate a ambos lados del arco: columnas bajas con estandartes pequeños, soportes de armas/lanzas y escudos apoyados */}
      {entranceArenaFlanks.map((flank, idx) => (
        <group key={`arena_entrance_flank_${idx}`}>
          {/* Columna baja ceremonial de piedra con lanza portaestandarte */}
          <group position={flank.columnPos} rotation={[0, flank.columnRotY, 0]}>
            <mesh
              geometry={colosseumEntrancePropGeos.lowColumnStone}
              material={colosseumEntrancePropMats.columnStone}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
              raycast={NOOP_COLOSSEUM_RAYCAST}
            />
            <mesh
              geometry={colosseumEntrancePropGeos.lowColumnIron}
              material={colosseumBrazierMats.iron}
              castShadow={!isMobile}
              raycast={NOOP_COLOSSEUM_RAYCAST}
            />
          </group>

          {/* Soporte de armas/lanzas con mandoble y escudo heráldico apoyado */}
          <group position={flank.rackPos} rotation={[0, flank.rackRotY, 0]}>
            <mesh
              geometry={colosseumEntrancePropGeos.weaponRackWood}
              material={colosseumEntrancePropMats.rackWood}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
              raycast={NOOP_COLOSSEUM_RAYCAST}
            />
            <mesh
              geometry={colosseumEntrancePropGeos.weaponRackSteel}
              material={colosseumEntrancePropMats.rackSteel}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
              raycast={NOOP_COLOSSEUM_RAYCAST}
            />
            <mesh
              geometry={colosseumEntrancePropGeos.weaponRackBronze}
              material={colosseumEntrancePropMats.rackBronze}
              castShadow={!isMobile}
              receiveShadow={!isMobile}
              raycast={NOOP_COLOSSEUM_RAYCAST}
            />

            {/* Escudo de combate apoyado orientado hacia la luz cálida del arco y los braseros */}
            <group position={flank.shieldOffset} rotation={[0, flank.shieldRotY, 0]}>
              <mesh
                geometry={colosseumEntrancePropGeos.shieldFace}
                material={colosseumEntrancePropMats.shieldFace}
                castShadow={!isMobile}
                receiveShadow={!isMobile}
                raycast={NOOP_COLOSSEUM_RAYCAST}
              />
              <mesh
                geometry={colosseumEntrancePropGeos.shieldRimAndBoss}
                material={colosseumEntrancePropMats.rackBronze}
                castShadow={!isMobile}
                receiveShadow={!isMobile}
                raycast={NOOP_COLOSSEUM_RAYCAST}
              />
            </group>
          </group>
        </group>
      ))}

      {/* Braseros en la corona superior frontal del Coliseo (apagados de día; encendidos al atardecer y de noche) */}
      {crownBraziers.map((pos, idx) => {
        const bIdx = entranceBraziers.length + idx;
        const mats = brazierSpriteMats[bIdx];
        return (
          <group key={`arena_crown_brazier_${idx}`} position={pos}>
            <mesh
              geometry={colosseumBrazierGeos.crownBowl}
              material={colosseumBrazierMats.iron}
            />
            <mesh
              geometry={colosseumBrazierGeos.embers}
              material={colosseumBrazierMats.embers}
              position={[0, 0.4, 0]}
              scale={[0.84, 0.84, 0.84]}
            />
            {isBraziersLit && (
              <>
                <sprite
                  ref={(el) => {
                    brazierRefs.current[bIdx].halo = el;
                  }}
                  material={mats.halo}
                  position={[0, 0.92, 0]}
                  scale={isNight ? [3.8, 3.8, 1] : [2.9, 2.9, 1]}
                  renderOrder={4}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[bIdx].outer = el;
                  }}
                  material={mats.outer}
                  position={[0, 0.94, 0]}
                  scale={[1.38, 1.72, 1]}
                  renderOrder={5}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[bIdx].mid = el;
                  }}
                  material={mats.mid}
                  position={[0, 0.86, 0]}
                  scale={[1.04, 1.32, 1]}
                  renderOrder={6}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
                <sprite
                  ref={(el) => {
                    brazierRefs.current[bIdx].core = el;
                  }}
                  material={mats.core}
                  position={[0, 0.72, 0]}
                  scale={[0.68, 0.86, 1]}
                  renderOrder={7}
                  raycast={NOOP_COLOSSEUM_RAYCAST}
                />
              </>
            )}
          </group>
        );
      })}

      {/* Humo muy tenue y chispas cálidas solo cuando los braseros están encendidos */}
      {isBraziersLit && (
        <>
          <instancedMesh
            ref={smokeMeshRef}
            args={smokeArgs}
            frustumCulled={false}
            renderOrder={3}
            raycast={NOOP_COLOSSEUM_RAYCAST}
          />
          <instancedMesh
            ref={sparksMeshRef}
            args={sparkArgs}
            frustumCulled={false}
            renderOrder={7}
            raycast={NOOP_COLOSSEUM_RAYCAST}
          />
        </>
      )}

      {/* Estandartes medievales de tela ondeando en los muros exteriores y columnas de entrada del Coliseo */}
      <WavingMedievalBanners
        banners={combinedColosseumBanners}
        isPaused={isPaused}
        windStrength={0.9}
      />
    </group>
  );
});

const DISTRICT_DISPLAY_CONFIG: Record<
  'ARENA' | 'SHOP' | 'FORGE' | 'TAVERN',
  {
    rotationY: number;
    labelPos: [number, number, number];
    isArena?: boolean;
  }
> = {
  TAVERN: { rotationY: Math.PI, labelPos: [0, 5.6, -7.5] },
  FORGE: { rotationY: -Math.PI / 2, labelPos: [0, 5.6, 7.5] },
  SHOP: { rotationY: Math.PI / 2, labelPos: [0, 6.2, 8.0] },
  ARENA: { rotationY: 0, labelPos: [0, 3.2, 13.5], isArena: true },
};

export function ProceduralDistrict({
  label,
  type,
  position,
  doorPos,
  playerPosRef,
  labelProximityRadius = 15,
  rotationY,
  timeOfDay = 0,
  isModalActive = false,
  isEditorMode = false,
  onEditorSelect,
}: ProceduralDistrictProps) {
  const districtModel = useDistrictModel(type);
  const displayMesh = useMemo(() => {
    const src = districtModel || getDistrictFallbackTemplate(type);
    return src.clone(true);
  }, [districtModel, type]);

  const arenaLightAnchor = useMemo(() => {
    if (type !== 'ARENA') return null;
    displayMesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(displayMesh);
    const fallbackAnchor = {
      entranceZ: 13.6,
      crownY: 11.4,
      crownRx: 13.4,
      crownRz: 12.6,
    };
    const widthX = box.isEmpty() ? 30 : Math.max(12, box.max.x - box.min.x);
    const depthZ = box.isEmpty() ? 30 : Math.max(12, box.max.z - box.min.z);
    const entranceZ = box.isEmpty()
      ? fallbackAnchor.entranceZ
      : THREE.MathUtils.clamp(box.max.z - 0.35, 11.8, 22.8);
    const crownY = box.isEmpty()
      ? fallbackAnchor.crownY
      : THREE.MathUtils.clamp(box.max.y - 0.65, 8.2, 15.2);
    const crownRx = box.isEmpty()
      ? fallbackAnchor.crownRx
      : THREE.MathUtils.clamp(widthX * 0.43, 10.5, 20.5);
    const crownRz = box.isEmpty()
      ? fallbackAnchor.crownRz
      : THREE.MathUtils.clamp(depthZ * 0.43, 10.5, 20.5);

    // Muestrear el radio exterior real de la fachada del Coliseo en los ángulos de cada estandarte
    // para colgarlos pegados al muro sin enterrarlos ni dejarlos flotando.
    const bannerSpecs: Array<{ ang: number; variant: 'royal_blue' | 'crimson'; phase: number }> = [
      { ang: -1.06, variant: 'royal_blue', phase: 0.3 },
      { ang: -0.68, variant: 'crimson', phase: 1.5 },
      { ang: -0.34, variant: 'royal_blue', phase: 2.6 },
      { ang: 0.34, variant: 'royal_blue', phase: 0.9 },
      { ang: 0.68, variant: 'crimson', phase: 2.1 },
      { ang: 1.06, variant: 'royal_blue', phase: 3.3 },
    ];
    const maxProjByIdx = bannerSpecs.map(() => 0);
    const dirXList = bannerSpecs.map((s) => Math.sin(s.ang));
    const dirZList = bannerSpecs.map((s) => Math.cos(s.ang));
    const sliceMinY = crownY * 0.42;
    const sliceMaxY = crownY * 0.95;

    let totalVerts = 0;
    displayMesh.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.geometry) return;
      const pos = child.geometry.getAttribute?.('position');
      if (pos) totalVerts += pos.count;
    });
    const stride = Math.max(1, Math.floor(totalVerts / 14000));
    const tmpV = new THREE.Vector3();
    let vIdx = 0;
    displayMesh.traverse((child: THREE.Object3D) => {
      if (!isMeshObject(child) || !child.geometry) return;
      const pos = child.geometry.getAttribute?.('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        if (vIdx++ % stride !== 0) continue;
        tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(child.matrixWorld);
        if (tmpV.y < sliceMinY || tmpV.y > sliceMaxY) continue;
        const rXZ = Math.hypot(tmpV.x, tmpV.z);
        if (rXZ < 4) continue;
        const nx = tmpV.x / rXZ;
        const nz = tmpV.z / rXZ;
        for (let b = 0; b < bannerSpecs.length; b++) {
          const dot = nx * dirXList[b] + nz * dirZList[b];
          if (dot > 0.975) {
            const proj = tmpV.x * dirXList[b] + tmpV.z * dirZList[b];
            if (proj > maxProjByIdx[b]) {
              maxProjByIdx[b] = proj;
            }
          }
        }
      }
    });

    const bannerTopY = THREE.MathUtils.clamp(crownY * 0.87, 6.8, 12.6);
    const bannerHeight = THREE.MathUtils.clamp(crownY * 0.46, 4.2, 5.8);
    const bannerWidth = bannerHeight * 0.37;

    const wallBanners: MedievalBannerPlacement[] = bannerSpecs.map((spec, idx) => {
      const ellipFallback = Math.hypot(
        Math.sin(spec.ang) * widthX * 0.48,
        Math.cos(spec.ang) * depthZ * 0.48
      );
      const wallDist =
        maxProjByIdx[idx] > 8
          ? maxProjByIdx[idx] + 0.42
          : ellipFallback + 0.35;
      return {
        position: [dirXList[idx] * wallDist, bannerTopY, dirZList[idx] * wallDist],
        rotationY: spec.ang,
        width: bannerWidth,
        height: bannerHeight,
        variant: spec.variant,
        phase: spec.phase,
      };
    });

    return { entranceZ, crownY, crownRx, crownRz, wallBanners };
  }, [displayMesh, type]);

  const cfg = DISTRICT_DISPLAY_CONFIG[type];
  const effectiveRotY = typeof rotationY === 'number' ? rotationY : cfg.rotationY;
  const anchorX = doorPos ? doorPos[0] : position[0];
  const anchorZ = doorPos ? doorPos[2] : position[2];

  const [isPlayerNearLabel, setIsPlayerNearLabel] = useState<boolean>(() => {
    if (!playerPosRef) return true;
    const dist = Math.hypot(
      playerPosRef.current.x - anchorX,
      playerPosRef.current.z - anchorZ
    );
    return dist <= labelProximityRadius;
  });
  const isNearLabelRef = useRef<boolean>(isPlayerNearLabel);

  useFrame(() => {
    if (!playerPosRef || isEditorMode) return;
    const dist = Math.hypot(
      playerPosRef.current.x - anchorX,
      playerPosRef.current.z - anchorZ
    );
    const hideRadius = labelProximityRadius + 2;
    const nextNear = isNearLabelRef.current
      ? dist <= hideRadius
      : dist <= labelProximityRadius;
    if (nextNear !== isNearLabelRef.current) {
      isNearLabelRef.current = nextNear;
      setIsPlayerNearLabel(nextNear);
    }
  });

  const shouldShowLabel = !isModalActive && (isEditorMode || isPlayerNearLabel);

  return (
    <group
      position={position}
      rotation={[0, effectiveRotY, 0]}
      onPointerDown={(e) => {
        if (!isEditorMode || isModalActive || !onEditorSelect) return;
        e.stopPropagation();
        onEditorSelect();
      }}
    >
      <primitive object={displayMesh} />
      {type === 'ARENA' && arenaLightAnchor && (
        <ColosseumEntranceAndCrownLighting
          entranceZ={arenaLightAnchor.entranceZ}
          crownY={arenaLightAnchor.crownY}
          crownRx={arenaLightAnchor.crownRx}
          crownRz={arenaLightAnchor.crownRz}
          wallBanners={arenaLightAnchor.wallBanners}
          timeOfDay={timeOfDay}
          isPaused={isModalActive}
        />
      )}
      {shouldShowLabel && (
        <Html position={cfg.labelPos} center distanceFactor={22} zIndexRange={[10, 0]}>
          {isEditorMode && onEditorSelect ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onEditorSelect();
              }}
              className={
                cfg.isArena
                  ? 'px-4 py-2 rounded-full bg-black/95 border-2 border-red-500 text-amber-300 font-serif font-black text-xs sm:text-sm whitespace-nowrap shadow-[0_0_25px_rgba(239,68,68,0.95)] hover:scale-105 active:scale-95 transition transform cursor-pointer pointer-events-auto flex items-center gap-1.5'
                  : 'px-3.5 py-1.5 rounded-full bg-black/95 border-2 border-amber-400 text-amber-300 font-serif font-black text-xs sm:text-sm whitespace-nowrap shadow-[0_0_20px_rgba(245,158,11,0.9)] hover:scale-105 active:scale-95 transition transform cursor-pointer pointer-events-auto'
              }
            >
              {cfg.isArena && <span>⚔️</span>}
              <span>{label}</span>
            </button>
          ) : (
            <div
              className={
                cfg.isArena
                  ? 'px-4 py-2 rounded-full bg-black/90 border-2 border-red-500/85 text-amber-300 font-serif font-black text-xs sm:text-sm whitespace-nowrap shadow-[0_0_20px_rgba(239,68,68,0.75)] select-none pointer-events-none flex items-center gap-1.5'
                  : 'px-3.5 py-1.5 rounded-full bg-black/90 border-2 border-amber-400/85 text-amber-300 font-serif font-black text-xs sm:text-sm whitespace-nowrap shadow-[0_0_16px_rgba(245,158,11,0.7)] select-none pointer-events-none'
              }
            >
              {cfg.isArena && <span>⚔️</span>}
              <span>{label}</span>
            </div>
          )}
        </Html>
      )}
    </group>
  );
}
