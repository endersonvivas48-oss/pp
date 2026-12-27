import { useMemo } from 'react';
import { MAIN_CDN, MAIN_RAW, orderRemoteAndLocalCandidates } from './assetSources';
import { getLocalAssetCandidates } from './localAssetManifest';
import { resolveNpcSpriteProfile, resolveNpcSpriteProfileBySpeaker } from './npcSpriteRegistry';
import { PORTRAIT_FILE_BY_KEY } from './portraitRegistry';

function normalizePortraitToken(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function getInteriorNpcPortraitUrls(opts: {
  id: string;
  name: string;
  extraTokens?: string[];
  extraUrls?: string[];
}): string[] {
  const normId = normalizePortraitToken(opts.id);
  const prof =
    resolveNpcSpriteProfile(opts.id, opts.id) || resolveNpcSpriteProfileBySpeaker(opts.name);
  const slug = prof ? normalizePortraitToken(prof.spriteSlug) : '';

  const lookupKeys = [
    normId,
    slug,
    ...(opts.extraTokens || []).map(normalizePortraitToken),
  ].filter(Boolean);

  for (const key of lookupKeys) {
    if (key in PORTRAIT_FILE_BY_KEY) {
      const exactFile = PORTRAIT_FILE_BY_KEY[key];
      if (!exactFile) return [];
      const urls = [
        ...(opts.extraUrls || []),
        `${MAIN_CDN}/${exactFile}`,
        `${MAIN_RAW}/${exactFile}`,
      ];
      const localUrls = getLocalAssetCandidates(`portrait_${key}`, exactFile);
      return orderRemoteAndLocalCandidates(urls, localUrls);
    }
  }

  if (opts.extraUrls && opts.extraUrls.length > 0) {
    return opts.extraUrls;
  }

  const fallbackToken = slug || normId;
  if (!fallbackToken) return [];
  return [`${MAIN_CDN}/${fallbackToken}.webp`, `${MAIN_RAW}/${fallbackToken}.webp`];
}

export function useResolvedDialoguePortraitUrls(
  speaker: string,
  baseCandidates: string[]
): string[] {
  const baseKey = baseCandidates.join('|');

  return useMemo(() => {
    if (baseCandidates.length > 0) {
      return baseCandidates;
    }
    const prof = resolveNpcSpriteProfileBySpeaker(speaker);
    if (!prof) return [];
    const exactFile = PORTRAIT_FILE_BY_KEY[normalizePortraitToken(prof.spriteSlug)];
    if (!exactFile) return [];
    return [`${MAIN_CDN}/${exactFile}`, `${MAIN_RAW}/${exactFile}`];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speaker, baseKey]);
}
