import React, { useEffect, useState, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import {
  getMeshMaterials,
  isMeshObject,
  markAsSharedAsset,
  markGeometryAsShared,
  markMaterialAsShared,
  MaterialWithTextures,
  disposeObject3DResources,
} from './ThreeSceneCleanup';
import { MAIN_CDN, MAIN_RAW } from './assetSources';
import {
  loadGltfFromUrl,
  getOrderedGlbUrlsForKey,
  markGlbUrlResult,
  isGlbLoadAbortError,
} from './gltfLoaderSingleton';
import {
  optimizeGlbSceneAsync,
  isMobileOptimizationTarget,
  isPreoptimizedMobileGlbUrl,
} from './glbRuntimeOptimizer';
import {
  getCityBazaarHubBumpTexture,
  getCityBazaarHubSpriteTexture,
  getCityBoulevardCobbleBumpTexture,
  getCityBoulevardCobbleSpriteTexture,
  getCityGroundBumpTexture,
  getCityGroundDecalTexture,
  getCityGroundSpriteTexture,
  getCityOrganicPathBumpTexture,
  getCityOrganicPathSpriteTexture,
  getCityPlazaMedallionSpriteTexture,
  getFloorRenderMode,
  useFloorRenderMode,
} from './floorSpriteRenderer';

// URLs candidatas oficiales del modelo 3D GLB del suelo
const FLOOR_GLB_URLS = [`${MAIN_CDN}/floor.glb`, `${MAIN_RAW}/floor.glb`];

interface FloorMeshAsset {
  scene: THREE.Group;
  baseWidth: number;
  baseDepth: number;
}

let cachedFloorAsset: FloorMeshAsset | null = null;
let isFloorLoading = false;
let hasFloorLoadSettled = false;
let hasFloorLoadAttempted = false;
let floorEpoch = 0;
let floorAbortController: AbortController | null = null;
const floorListeners: Array<(asset: FloorMeshAsset | null) => void> = [];

export function isCityFloorGlbSettled(): boolean {
  if (getFloorRenderMode() === 'SPRITES') {
    return true;
  }
  return (hasFloorLoadSettled && cachedFloorAsset !== null) || hasFloorLoadAttempted;
}

export function preloadCityFloorGlb(): Promise<FloorMeshAsset | null> {
  if (getFloorRenderMode() === 'SPRITES') {
    return Promise.resolve(null);
  }
  if (cachedFloorAsset) {
    hasFloorLoadSettled = true;
    return Promise.resolve(cachedFloorAsset);
  }
  return new Promise((resolve) => {
    loadFloorModel((asset) => resolve(asset));
  });
}

function removeFloorListener(listener: (asset: FloorMeshAsset | null) => void): void {
  const idx = floorListeners.indexOf(listener);
  if (idx !== -1) {
    floorListeners.splice(idx, 1);
  }
}

function loadFloorModel(onLoaded: (asset: FloorMeshAsset | null) => void) {
  if (cachedFloorAsset) {
    hasFloorLoadSettled = true;
    onLoaded(cachedFloorAsset);
    return;
  }

  if (!floorListeners.includes(onLoaded)) {
    floorListeners.push(onLoaded);
  }
  if (isFloorLoading) return;
  isFloorLoading = true;

  const loadEpoch = floorEpoch;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  floorAbortController = controller;

  const glbCacheKey = `glb_floor_${isMobileOptimizationTarget() ? 'm' : 'd'}`;
  const effectiveUrls = getOrderedGlbUrlsForKey(FLOOR_GLB_URLS, glbCacheKey);

  const flushListeners = (asset: FloorMeshAsset | null) => {
    const pending = floorListeners.splice(0, floorListeners.length);
    pending.forEach((l) => l(asset));
  };

  const tryUrl = (idx: number) => {
    if (loadEpoch !== floorEpoch || controller?.signal.aborted) {
      if (floorAbortController === controller) floorAbortController = null;
      if (loadEpoch === floorEpoch) {
        isFloorLoading = false;
        flushListeners(null);
      }
      return;
    }

    if (idx >= effectiveUrls.length) {
      if (loadEpoch === floorEpoch) {
        isFloorLoading = false;
        hasFloorLoadSettled = false;
        if (!controller?.signal.aborted) {
          hasFloorLoadAttempted = true;
        }
        if (floorAbortController === controller) floorAbortController = null;
        flushListeners(null);
      }
      return;
    }

    const url = effectiveUrls[idx];
    loadGltfFromUrl(url, controller?.signal)
      .then(async (gltf) => {
        if (loadEpoch !== floorEpoch || controller?.signal.aborted) {
          if (gltf?.scene) disposeObject3DResources(gltf.scene, true);
          return;
        }
        if (gltf && gltf.scene) {
          const rawScene = gltf.scene as THREE.Group;
          const root = await optimizeGlbSceneAsync(rawScene, 'FLOOR', {
            preoptimizedMobile: isPreoptimizedMobileGlbUrl(url),
          });

          if (loadEpoch !== floorEpoch || controller?.signal.aborted) {
            disposeObject3DResources(root, true);
            if (root !== rawScene) disposeObject3DResources(rawScene, true);
            return;
          }

          markGlbUrlResult(glbCacheKey, url, true);

          root.traverse((child: THREE.Object3D) => {
            if (isMeshObject(child) && child.material) {
              getMeshMaterials(child.material).forEach((rawMat) => {
                const mat = rawMat as MaterialWithTextures;
                if (typeof mat.roughness === 'number') {
                  mat.roughness = Math.max(0.8, mat.roughness);
                }
                if ('envMapIntensity' in mat) {
                  mat.envMapIntensity = Math.min(0.4, mat.envMapIntensity ?? 0.4);
                }
              });
            }
          });

          const bbox = new THREE.Box3().setFromObject(root);
          const size = bbox.getSize(new THREE.Vector3());
          const center = bbox.getCenter(new THREE.Vector3());

          root.position.set(-center.x, -bbox.min.y, -center.z);

          const wrapper = new THREE.Group();
          wrapper.add(root);
          markAsSharedAsset(wrapper);

          const width = size.x > 0.5 ? size.x : 20;
          const depth = size.z > 0.5 ? size.z : 20;

          cachedFloorAsset = {
            scene: wrapper,
            baseWidth: width,
            baseDepth: depth,
          };

          isFloorLoading = false;
          hasFloorLoadSettled = true;
          hasFloorLoadAttempted = true;
          if (floorAbortController === controller) floorAbortController = null;
          flushListeners(cachedFloorAsset);
        } else {
          tryUrl(idx + 1);
        }
      })
      .catch((err) => {
        if (loadEpoch !== floorEpoch || isGlbLoadAbortError(err) || controller?.signal.aborted) {
          if (loadEpoch === floorEpoch) {
            isFloorLoading = false;
            if (floorAbortController === controller) floorAbortController = null;
            flushListeners(null);
          }
          return;
        }
        markGlbUrlResult(glbCacheKey, url, false);
        tryUrl(idx + 1);
      });
  };

  tryUrl(0);
}

export function disposeCityFloorGlbAsset(): void {
  floorEpoch += 1;
  if (floorAbortController) {
    try {
      floorAbortController.abort();
    } catch (_) {}
    floorAbortController = null;
  }
  if (cachedFloorAsset) {
    disposeObject3DResources(cachedFloorAsset.scene, true);
    cachedFloorAsset = null;
  }
  isFloorLoading = false;
  hasFloorLoadSettled = false;
  hasFloorLoadAttempted = false;
  const pending = floorListeners.splice(0, floorListeners.length);
  pending.forEach((l) => l(null));
}

interface TileTransform {
  pos: [number, number, number];
  scale: [number, number, number];
}

function InstancedFloorSubmesh({
  geometry,
  material,
  localMatrix,
  tiles,
  receiveShadow,
  onPointerDown,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
  tiles: TileTransform[];
  receiveShadow: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const finalMatrix = useMemo(() => new THREE.Matrix4(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    tiles.forEach((t, i) => {
      dummy.position.set(t.pos[0], t.pos[1], t.pos[2]);
      dummy.scale.set(t.scale[0], t.scale[1], t.scale[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      finalMatrix.multiplyMatrices(dummy.matrix, localMatrix);
      mesh.setMatrixAt(i, finalMatrix);
    });
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [tiles, dummy, finalMatrix, localMatrix]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, tiles.length]}
      receiveShadow={receiveShadow}
      frustumCulled={true}
      onPointerDown={onPointerDown}
    />
  );
}

const DECAL_PLANE_GEO = markGeometryAsShared(new THREE.PlaneGeometry(2.1, 2.1));
const UNIT_FLOOR_PLANE_GEO = markGeometryAsShared(new THREE.PlaneGeometry(1, 1));

interface OrganicFloorPathSegment {
  id: string;
  cx: number;
  cz: number;
  width: number;
  length: number;
  rotZ: number;
  repeatY: number;
  yOffset: number;
}

function createOrganicPathSegment(
  id: string,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  width: number,
  yOffset = 0.009
): OrganicFloorPathSegment {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  return {
    id,
    cx: (x1 + x2) * 0.5,
    cz: (z1 + z2) * 0.5,
    width,
    length,
    // Plano en XY rotado [-PI/2, 0, rotZ] orienta su eje local +Y hacia (-sin(rotZ), 0, -cos(rotZ))
    rotZ: Math.atan2(-dx, -dz),
    repeatY: Math.max(1, Math.round((length / Math.max(3.6, width * 0.9)) * 2) / 2),
    yOffset,
  };
}

// Red orgánica de caminos de adoquines irregulares y tierra pisada del Distrito Suroeste (Bazar):
// conecta la entrada de la plaza (-17, 18) con el cruce central (-34, 22), el paso norte hacia el
// castillo (-34, 4 -> -34, -12), los puestos del bazar (este y oeste) y la Tienda de Solomon.
const SW_BAZAAR_ORGANIC_PATHS: OrganicFloorPathSegment[] = [
  // 1. Acceso desde el Bulevar Sur atravesando la entrada del Bazar (-17, 18)
  createOrganicPathSegment('sw_entry_boulevard', -6.0, 18.0, -19.6, 18.0, 5.8, 0.0085),
  // 2. Enlace diagonal desde la entrada (-19.2, 18.1) hacia la plazoleta central del Bazar (-34, 22)
  createOrganicPathSegment('sw_entry_to_hub', -19.0, 18.0, -34.2, 22.2, 6.0, 0.009),
  // 3. Calzada norte-sur del Bazar hacia el paso del Castillo (-34, 22 -> -34, 4 -> -34, -12)
  createOrganicPathSegment('sw_hub_to_castle', -34.0, 22.8, -34.0, -12.5, 6.2, 0.0095),
  // 4. Sendero diagonal desde el cruce del Bazar (-34, 22) hasta el atrio de la Tienda de Solomon
  createOrganicPathSegment('sw_hub_to_shop', -34.4, 22.4, -45.33, 43.2, 6.2, 0.0092),
  // 5. Paseo frente a los puestos orientales del Bazar (stall_0 y stall_1) desde la entrada hacia el norte
  createOrganicPathSegment('sw_east_stalls_walk', -23.0, 19.2, -23.0, 3.8, 5.0, 0.0088),
  // 6. Enlace diagonal desde el cruce del Bazar (-34, 22) hacia los puestos orientales (-22.8, 11.4)
  createOrganicPathSegment('sw_hub_to_east_stalls', -33.6, 21.4, -22.8, 11.2, 4.8, 0.0086),
  // 7. Enlace norte desde los puestos orientales (-22.6, 4.2) hacia el paso del Castillo (-34, 4)
  createOrganicPathSegment('sw_stalls_to_castle_gate', -22.6, 4.2, -34.4, 4.0, 4.8, 0.0087),
  // 8. Sendero oeste desde el cruce del Bazar (-34, 22) hacia los puestos occidentales (stall_8)
  createOrganicPathSegment('sw_hub_to_west_stall_n', -34.2, 22.0, -51.8, 18.8, 4.8, 0.0087),
  // 9. Ramal suroeste desde el atrio/camino de la Tienda hacia el puesto occidental sur (stall_9)
  createOrganicPathSegment('sw_shop_to_west_stall_s', -41.5, 34.8, -51.8, 35.4, 4.4, 0.0086),
];

const SW_BAZAAR_COBBLE_HUBS: Array<{
  id: string;
  x: number;
  z: number;
  size: number;
  rotZ: number;
  yOffset: number;
}> = [
  // Plazoleta central de encuentro en el corazón del Distrito Suroeste
  { id: 'sw_hub_center', x: -34.0, z: 22.2, size: 13.8, rotZ: 0.35, yOffset: 0.0108 },
  // Atrio adoquinado frente a la puerta de la Tienda Arcana de Solomon
  { id: 'sw_hub_shop_door', x: -45.33, z: 42.0, size: 11.4, rotZ: -0.45, yOffset: 0.0106 },
];

interface DecalPlacement {
  x: number;
  z: number;
  rotY: number;
  scale: number;
}

function buildCityGroundDecalPlacements(): Record<0 | 1 | 2 | 3, DecalPlacement[]> {
  const groups: Record<0 | 1 | 2 | 3, DecalPlacement[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
  };

  for (let i = 0; i < 64; i++) {
    const h1 = Math.abs(Math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + 1.919) * 24634.6345) % 1;
    const h3 = Math.abs(Math.sin(i * 39.425 + 9.731) * 19531.1173) % 1;

    const x = -54 + h1 * 108;
    const z = -42 + h2 * 88;

    // Excluir fuente central, iglesia sur y zonas interiores de edificios
    if (Math.hypot(x, z) < 9.2) continue;
    if (Math.abs(x) < 12 && z > 38) continue;
    if (Math.abs(x) > 22 && Math.abs(z - 18) < 12) continue;
    if (x > 22 && Math.abs(z + 18) < 11) continue;
    if (Math.abs(x) < 18 && z < -34) continue;
    if (Math.abs(x) > 48) continue;

    const variant = (i % 4) as 0 | 1 | 2 | 3;
    groups[variant].push({
      x,
      z,
      rotY: variant === 0 ? Math.floor(h3 * 4) * (Math.PI / 2) : h3 * Math.PI * 2,
      scale: variant === 0 ? 1.05 : 0.8 + h3 * 0.45,
    });
  }

  // Guijarros, brotes de musgo, hojas caídas y losas gastadas en los márgenes de la Plaza Suroeste (Bazar)
  // (respetando > 3 m de holgura alrededor de los marcadores de transición (-17, 18) y (-34, 4))
  const swBazaarDecals: Array<{ x: number; z: number; variant: 0 | 1 | 2 | 3; scale: number; rotY: number }> = [
    { x: -27.5, z: 24.5, variant: 2, scale: 1.05, rotY: 0.4 },
    { x: -39.5, z: 26.8, variant: 2, scale: 0.95, rotY: 1.8 },
    { x: -30.2, z: 16.4, variant: 1, scale: 0.9, rotY: 2.3 },
    { x: -38.8, z: 13.8, variant: 1, scale: 1.0, rotY: 0.9 },
    { x: -45.4, z: 16.5, variant: 3, scale: 1.1, rotY: 1.2 },
    { x: -48.6, z: 22.8, variant: 2, scale: 0.95, rotY: 2.7 },
    { x: -43.2, z: 32.2, variant: 3, scale: 1.05, rotY: 0.5 },
    { x: -37.2, z: 37.5, variant: 2, scale: 1.0, rotY: 1.4 },
    { x: -26.8, z: 8.6, variant: 2, scale: 0.92, rotY: 2.9 },
    { x: -24.8, z: 24.6, variant: 3, scale: 1.08, rotY: 0.7 },
    { x: -49.2, z: 38.4, variant: 1, scale: 0.95, rotY: 1.9 },
    { x: -28.6, z: 40.4, variant: 3, scale: 1.12, rotY: 2.1 },
    { x: -34.0, z: 22.2, variant: 0, scale: 1.15, rotY: 0 },
    { x: -45.3, z: 41.2, variant: 0, scale: 1.08, rotY: Math.PI / 2 },
    { x: -51.4, z: 11.4, variant: 1, scale: 1.0, rotY: 0.3 },
    { x: -53.8, z: 26.2, variant: 3, scale: 1.0, rotY: 2.5 },
  ];

  for (const d of swBazaarDecals) {
    groups[d.variant].push({ x: d.x, z: d.z, rotY: d.rotY, scale: d.scale });
  }

  return groups;
}

const CITY_GROUND_DECAL_PLACEMENTS = buildCityGroundDecalPlacements();

function CityGroundSpriteDecalLayer({
  variant,
  timeOfDay,
  placements,
}: {
  variant: 0 | 1 | 2 | 3;
  timeOfDay: 0 | 1 | 2;
  placements: DecalPlacement[];
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const texture = useMemo(() => getCityGroundDecalTexture(variant, timeOfDay), [variant, timeOfDay]);
  const material = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    return markMaterialAsShared(mat);
  }, [texture]);

  useEffect(() => {
    return () => {
      try {
        material.dispose();
      } catch (_) {}
    };
  }, [material]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || placements.length === 0) return;
    placements.forEach((p, idx) => {
      dummy.position.set(p.x, 0.02 + variant * 0.002, p.z);
      dummy.rotation.set(-Math.PI / 2, 0, p.rotY);
      dummy.scale.set(p.scale, p.scale, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [placements, dummy, variant]);

  if (placements.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[DECAL_PLANE_GEO, material, placements.length]}
      frustumCulled={true}
      renderOrder={3}
    />
  );
}

export interface CityFloorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function CityFloor3D({
  extent = 270,
  bounds,
  sectionKey = 'all',
  campaignIndex = 0,
  timeOfDay = 0,
  fallbackMap,
  fallbackColor = '#52433d',
  onPointerDown,
}: {
  extent?: number;
  bounds?: CityFloorBounds;
  sectionKey?: string;
  campaignIndex?: number;
  timeOfDay?: 0 | 1 | 2;
  fallbackMap?: THREE.Texture;
  fallbackColor?: string;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const floorMode = useFloorRenderMode();
  const [floorAsset, setFloorAsset] = useState<FloorMeshAsset | null>(() => cachedFloorAsset);

  useEffect(() => {
    if (floorMode !== '3D') return;
    let isMounted = true;
    const handleFloorLoaded = (asset: FloorMeshAsset | null) => {
      if (isMounted && asset) {
        setFloorAsset(asset);
      }
    };
    loadFloorModel(handleFloorLoaded);
    return () => {
      isMounted = false;
      removeFloorListener(handleFloorLoaded);
    };
  }, [floorMode]);

  const tiles: TileTransform[] = useMemo(() => {
    if (floorMode !== '3D' || !floorAsset) return [];

    const isMobileDevice = isMobileOptimizationTarget();
    const targetTileSize = isMobileDevice ? 22.0 : 14.0;
    const scaleX = targetTileSize / floorAsset.baseWidth;
    const scaleZ = targetTileSize / floorAsset.baseDepth;
    const avgScale = (scaleX + scaleZ) / 2;

    const effectiveTileSize = targetTileSize;
    const halfExtent = extent / 2;
    const countX = Math.ceil(extent / effectiveTileSize);
    const countZ = Math.ceil(extent / effectiveTileSize);

    const startX = -halfExtent + effectiveTileSize / 2;
    const startZ = -halfExtent + effectiveTileSize / 2;

    const list: TileTransform[] = [];
    const halfTile = effectiveTileSize * 0.5;
    for (let ix = 0; ix < countX; ix++) {
      for (let iz = 0; iz < countZ; iz++) {
        const x = startX + ix * effectiveTileSize;
        const z = startZ + iz * effectiveTileSize;
        if (bounds) {
          if (
            x + halfTile < bounds.minX ||
            x - halfTile > bounds.maxX ||
            z + halfTile < bounds.minZ ||
            z - halfTile > bounds.maxZ
          ) {
            continue;
          }
        }
        list.push({
          pos: [x, -0.02, z],
          scale: [avgScale, avgScale, avgScale],
        });
      }
    }
    return list;
  }, [floorMode, floorAsset, extent, bounds]);

  const submeshes = useMemo(() => {
    if (floorMode !== '3D' || !floorAsset) return [];
    floorAsset.scene.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(floorAsset.scene.matrixWorld).invert();
    const list: Array<{
      id: string;
      geometry: THREE.BufferGeometry;
      material: THREE.Material | THREE.Material[];
      localMatrix: THREE.Matrix4;
    }> = [];
    let counter = 0;
    floorAsset.scene.traverse((child: THREE.Object3D) => {
      if (isMeshObject(child) && child.geometry && child.material) {
        const localMatrix = new THREE.Matrix4().multiplyMatrices(rootInv, child.matrixWorld);
        list.push({
          id: `floor_mesh_${counter++}`,
          geometry: child.geometry,
          material: child.material,
          localMatrix,
        });
      }
    });
    return list;
  }, [floorMode, floorAsset]);

  const isMobile = isMobileOptimizationTarget();
  const hasInstancedFloor = floorMode === '3D' && tiles.length > 0 && submeshes.length > 0;

  const fallbackCenterX = bounds ? (bounds.minX + bounds.maxX) * 0.5 : 0;
  const fallbackCenterZ = bounds ? (bounds.minZ + bounds.maxZ) * 0.5 : 0;
  const fallbackW = bounds ? Math.max(20, bounds.maxX - bounds.minX) : extent;
  const fallbackD = bounds ? Math.max(20, bounds.maxZ - bounds.minZ) : extent;

  const spriteRepeatX = Math.max(6, Math.round(fallbackW / 6.5));
  const spriteRepeatY = Math.max(6, Math.round(fallbackD / 6.5));

  const groundSpriteTex = useMemo(
    () => getCityGroundSpriteTexture(campaignIndex, timeOfDay, spriteRepeatX, spriteRepeatY),
    [campaignIndex, timeOfDay, spriteRepeatX, spriteRepeatY]
  );
  const boulevardCobbleTex = useMemo(
    () => getCityBoulevardCobbleSpriteTexture(campaignIndex, timeOfDay, 10),
    [campaignIndex, timeOfDay]
  );
  const sidePathCobbleTex = useMemo(
    () => getCityBoulevardCobbleSpriteTexture(campaignIndex, timeOfDay, 6),
    [campaignIndex, timeOfDay]
  );
  const sidePathShortCobbleTex = useMemo(
    () => getCityBoulevardCobbleSpriteTexture(campaignIndex, timeOfDay, 2.5),
    [campaignIndex, timeOfDay]
  );
  const groundBumpTex = useMemo(
    () => getCityGroundBumpTexture(campaignIndex, timeOfDay, spriteRepeatX, spriteRepeatY),
    [campaignIndex, timeOfDay, spriteRepeatX, spriteRepeatY]
  );
  const boulevardCobbleBumpTex = useMemo(
    () => getCityBoulevardCobbleBumpTexture(campaignIndex, timeOfDay, 10),
    [campaignIndex, timeOfDay]
  );
  const sidePathCobbleBumpTex = useMemo(
    () => getCityBoulevardCobbleBumpTexture(campaignIndex, timeOfDay, 6),
    [campaignIndex, timeOfDay]
  );
  const sidePathShortCobbleBumpTex = useMemo(
    () => getCityBoulevardCobbleBumpTexture(campaignIndex, timeOfDay, 2.5),
    [campaignIndex, timeOfDay]
  );
  const plazaMedallionTex = useMemo(
    () => getCityPlazaMedallionSpriteTexture(timeOfDay),
    [timeOfDay]
  );
  const bazaarHubTex = useMemo(
    () => getCityBazaarHubSpriteTexture(campaignIndex, timeOfDay),
    [campaignIndex, timeOfDay]
  );
  const bazaarHubBumpTex = useMemo(
    () => getCityBazaarHubBumpTexture(campaignIndex, timeOfDay),
    [campaignIndex, timeOfDay]
  );
  const bazaarPathTextures = useMemo(
    () =>
      SW_BAZAAR_ORGANIC_PATHS.map((seg) => ({
        seg,
        map: getCityOrganicPathSpriteTexture(campaignIndex, timeOfDay, seg.repeatY),
        bumpMap: getCityOrganicPathBumpTexture(campaignIndex, timeOfDay, seg.repeatY),
      })),
    [campaignIndex, timeOfDay]
  );

  if (floorMode === 'SPRITES') {
    return (
      <group>
        {/* Suelo principal de tierra y arena HD-2D */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[fallbackCenterX, 0, fallbackCenterZ]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
        >
          <planeGeometry args={[fallbackW, fallbackD]} />
          <meshStandardMaterial
            color="#ffffff"
            map={groundSpriteTex}
            bumpMap={groundBumpTex}
            bumpScale={0.06}
            roughness={0.92}
            metalness={0.02}
          />
        </mesh>

        {/* Calzada principal Norte-Sur del Bulevar con bordillo sutil de piedra y transición orgánica al suelo */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.008, -2]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
          renderOrder={1}
        >
          <planeGeometry args={[14.4, 102]} />
          <meshStandardMaterial
            color="#ffffff"
            map={boulevardCobbleTex}
            bumpMap={boulevardCobbleBumpTex}
            bumpScale={0.13}
            roughness={0.86}
            transparent
            alphaTest={0.04}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        {/* Senderos de piedra con bordillo sutil y bordes suavizados hacia Tienda, Taberna y Forja */}
        <mesh
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[27.125, 0.007, 30.5]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
          renderOrder={1}
        >
          <planeGeometry args={[8.0, 41.75]} />
          <meshStandardMaterial
            color="#ffffff"
            map={sidePathCobbleTex}
            bumpMap={sidePathCobbleBumpTex}
            bumpScale={0.12}
            roughness={0.85}
            transparent
            alphaTest={0.04}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        <mesh
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[-16.675, 0.007, 31]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
          renderOrder={1}
        >
          <planeGeometry args={[8.0, 20.85]} />
          <meshStandardMaterial
            color="#ffffff"
            map={sidePathShortCobbleTex}
            bumpMap={sidePathShortCobbleBumpTex}
            bumpScale={0.12}
            roughness={0.85}
            transparent
            alphaTest={0.04}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[-30.5, 0.007, 34]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
          renderOrder={1}
        >
          <planeGeometry args={[8.0, 12.8]} />
          <meshStandardMaterial
            color="#ffffff"
            map={sidePathShortCobbleTex}
            bumpMap={sidePathShortCobbleBumpTex}
            bumpScale={0.12}
            roughness={0.85}
            transparent
            alphaTest={0.04}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        <mesh
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[28.125, 0.007, -3]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
          renderOrder={1}
        >
          <planeGeometry args={[8.0, 43.75]} />
          <meshStandardMaterial
            color="#ffffff"
            map={sidePathCobbleTex}
            bumpMap={sidePathCobbleBumpTex}
            bumpScale={0.12}
            roughness={0.85}
            transparent
            alphaTest={0.04}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        {/* Red de caminos irregulares de adoquines y tierra pisada del Distrito Suroeste (Bazar) */}
        {bazaarPathTextures.map(({ seg, map, bumpMap }) => (
          <mesh
            key={seg.id}
            geometry={UNIT_FLOOR_PLANE_GEO}
            position={[seg.cx, seg.yOffset, seg.cz]}
            rotation={[-Math.PI / 2, 0, seg.rotZ]}
            scale={[seg.width, seg.length, 1]}
            receiveShadow={!isMobile}
            onPointerDown={onPointerDown}
            renderOrder={1}
          >
            <meshStandardMaterial
              color="#ffffff"
              map={map}
              bumpMap={bumpMap}
              bumpScale={0.11}
              roughness={0.88}
              transparent
              alphaTest={0.04}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
          </mesh>
        ))}

        {/* Plazoleta central de encuentro del Bazar y atrio frente a la Tienda de Solomon */}
        {SW_BAZAAR_COBBLE_HUBS.map((hub) => (
          <mesh
            key={hub.id}
            geometry={UNIT_FLOOR_PLANE_GEO}
            position={[hub.x, hub.yOffset, hub.z]}
            rotation={[-Math.PI / 2, 0, hub.rotZ]}
            scale={[hub.size, hub.size, 1]}
            receiveShadow={!isMobile}
            onPointerDown={onPointerDown}
            renderOrder={1}
          >
            <meshStandardMaterial
              color="#ffffff"
              map={bazaarHubTex}
              bumpMap={bazaarHubBumpTex}
              bumpScale={0.12}
              roughness={0.86}
              transparent
              alphaTest={0.04}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        ))}

        {/* Gran Medallón Rúnico de la Plaza Central bajo la fuente */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.015, 0]}
          onPointerDown={onPointerDown}
          renderOrder={2}
        >
          <planeGeometry args={[17.5, 17.5]} />
          <meshStandardMaterial
            color="#ffffff"
            map={plazaMedallionTex}
            transparent
            alphaTest={0.08}
            roughness={0.76}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>

        {/* Sprites decorativos planos en el piso (runas, musgo, guijarros y hojas/brasas) */}
        {([0, 1, 2, 3] as const).map((variant) => (
          <CityGroundSpriteDecalLayer
            key={`city_decal_layer_${variant}_${timeOfDay}`}
            variant={variant}
            timeOfDay={timeOfDay}
            placements={CITY_GROUND_DECAL_PLACEMENTS[variant]}
          />
        ))}
      </group>
    );
  }

  return (
    <group>
      {!hasInstancedFloor && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[fallbackCenterX, 0, fallbackCenterZ]}
          receiveShadow={!isMobile}
          onPointerDown={onPointerDown}
        >
          <planeGeometry args={[fallbackW, fallbackD]} />
          <meshStandardMaterial
            color={fallbackColor}
            map={fallbackMap}
            roughness={0.8}
          />
        </mesh>
      )}

      {hasInstancedFloor &&
        submeshes.map((sub) => (
          <InstancedFloorSubmesh
            key={`${sub.id}_${sectionKey}_${tiles.length}`}
            geometry={sub.geometry}
            material={sub.material}
            localMatrix={sub.localMatrix}
            tiles={tiles}
            receiveShadow={!isMobile}
            onPointerDown={onPointerDown}
          />
        ))}
    </group>
  );
}
