import React from 'react';
import { isAndroidDevice } from './utils';
import { getOrbAllCandidateUrls, getExactOrbFileName } from './irvbeOrbImages';
import { CachedImage } from './CachedImage';
import { getOrbElementStyle } from './gameVisualStyles';
import { SearchIcon } from './UiIcons';

export interface OrbThumbnailProps {
  element: string;
  name: string;
  orbId?: string;
  className?: string;
  sizeClassName?: string;
  onInspect?: () => void;
  isLargeCard?: boolean;
  frameBorderColor?: string;
}

export const OrbThumbnail: React.FC<OrbThumbnailProps> = ({
  element = 'Cosmos',
  name,
  orbId = '',
  className = '',
  sizeClassName = 'w-10 h-10',
  onInspect,
  isLargeCard = false,
  frameBorderColor,
}) => {
  const isAndroid = isAndroidDevice();
  const exactFile = getExactOrbFileName(name, element, orbId);
  const cacheKey = `orb_${exactFile}`;
  const candidateUrls = getOrbAllCandidateUrls(name, element, orbId);

  // Color temático para el foco de fondo
  const { themeColor } = getOrbElementStyle(element);

  // Versión de tarjeta grande en el Códice y Tienda
  if (isLargeCard) {
    return (
      <div
        onClick={
          onInspect
            ? (e) => {
                e.stopPropagation();
                onInspect();
              }
            : undefined
        }
        className={`w-full h-44 rounded-xl overflow-hidden bg-[#050b18]/92 border flex items-center justify-center relative mb-2.5 group p-1.5 shadow-md ${
          onInspect ? 'cursor-pointer hover:border-amber-400/80' : ''
        }`}
        style={{ borderColor: frameBorderColor || `${themeColor}40` }}
      >
        {/* Resplandor ambiental de fondo */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{ background: `radial-gradient(circle, ${themeColor} 0%, transparent 70%)` }}
        />

        <CachedImage
          cacheKey={cacheKey}
          candidateUrls={candidateUrls}
          alt={name}
          className="w-full h-full object-contain object-center z-10 drop-shadow-md group-hover:scale-105 transition-all duration-300 pointer-events-none"
        />

        {onInspect && (
          <div className="absolute inset-x-2 bottom-2 z-20 flex justify-center opacity-90 group-hover:opacity-100 transition">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect();
              }}
              className={`px-2.5 py-1 rounded-md bg-[#0a101e]/92 text-[10px] font-bold text-[#f0c05a] border border-amber-400/60 shadow flex items-center gap-1 ${
                isAndroid ? '' : 'backdrop-blur-sm'
              } hover:bg-gradient-to-r hover:from-[#b8822a] hover:to-[#e2b659] hover:text-[#090d16] transition cursor-pointer`}
            >
              <SearchIcon className="w-3 h-3" />
              <span>Click para Ampliar</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // Versión compacta para tienda e inventarios
  return (
    <div
      className={`${sizeClassName} rounded-xl bg-slate-950 border border-slate-800 p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-inner relative ${className}`}
    >
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${themeColor} 0%, transparent 70%)` }}
      />
      <CachedImage
        cacheKey={cacheKey}
        candidateUrls={candidateUrls}
        alt={name}
        className="w-full h-full object-contain filter drop-shadow-md relative z-10"
      />
    </div>
  );
};
