import { buildCascadingAssetUrls } from './assetManager';
import { optimizeCandidateUrls } from './imageOptimizer';
import {
  MAIN_CDN as MAIN_REPO_CDN,
  MAIN_RAW as MAIN_REPO_RAW,
  orderRemoteAndLocalCandidates,
} from './assetSources';
import { getLocalAssetCandidates } from './localAssetManifest';

export type ColiseumBackgroundType = 'GENERAL' | 'NORMAL' | 'HEROIC' | 'NIGHTMARE';

/** Fuente única de verdad para los fondos `.webp` del Coliseo. */
export const COLISEUM_BACKGROUND_FILES: Record<ColiseumBackgroundType, string> = {
  GENERAL: 'coliseo_fondo.webp',
  NORMAL: 'coliseo_normal.webp',
  HEROIC: 'coliseo_heroico.webp',
  NIGHTMARE: 'coliseo_pesadilla.webp',
};

export const COLISEUM_BACKGROUNDS: string[] = buildCascadingAssetUrls(
  'backgrounds',
  COLISEUM_BACKGROUND_FILES.GENERAL,
  [
    `${MAIN_REPO_CDN}/${COLISEUM_BACKGROUND_FILES.GENERAL}`,
    `${MAIN_REPO_RAW}/${COLISEUM_BACKGROUND_FILES.GENERAL}`,
  ]
);

export function getColiseumImageCandidateUrls(type: ColiseumBackgroundType): string[] {
  const cacheKey = `coli_bg_${type}`;
  const file = COLISEUM_BACKGROUND_FILES[type] || COLISEUM_BACKGROUND_FILES.GENERAL;
  const localUrls = getLocalAssetCandidates(cacheKey, `coliseo/${file}`, file);

  const remoteUrls: string[] = [`${MAIN_REPO_CDN}/${file}`, `${MAIN_REPO_RAW}/${file}`];

  return optimizeCandidateUrls(cacheKey, orderRemoteAndLocalCandidates(remoteUrls, localUrls));
}
