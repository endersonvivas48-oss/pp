import React, { useState, useEffect, useRef } from 'react';
import { AchievementProgression } from './types';
import { gameAudio, isAndroidDevice, useViewportMetrics } from './utils';
import {
  TIERED_TROPHY_IMAGE_MAP,
  getTrophyBadgeCandidateUrls,
  getTrophyBackgroundCandidateUrls,
} from './trophyImageMap';
import { CachedImage } from './CachedImage';
import { ESCAPE_PRIORITY, useEscapeLayer } from './MenuShell';

const LOCKED_TIER_STYLE = {
  bgGradient: 'radial-gradient(circle at center, rgba(148,163,184,0.24) 0%, rgba(30,41,59,0.22) 55%, transparent 80%)',
  glowShadow: 'inset 0 0 10px rgba(148,163,184,0.12)',
  trailBorder: 'border-slate-500/65',
  textColor: '#94a3b8',
};

// Estilos de estela y resplandor dinámicos en el fondo según el nivel de dificultad
const TIER_GLOW_STYLES: Record<
  number,
  {
    bgGradient: string;
    glowShadow: string;
    trailBorder: string;
    textColor: string;
  }
> = {
  0: LOCKED_TIER_STYLE,
  1: {
    // Bronce
    bgGradient: 'radial-gradient(circle at center, rgba(205,127,50,0.4) 0%, rgba(120,53,15,0.2) 55%, transparent 80%)',
    glowShadow: '0 0 20px rgba(205,127,50,0.55)',
    trailBorder: 'border-amber-700/80',
    textColor: '#cd7f32',
  },
  2: {
    // Plata
    bgGradient: 'radial-gradient(circle at center, rgba(226,232,240,0.45) 0%, rgba(148,163,184,0.22) 55%, transparent 80%)',
    glowShadow: '0 0 22px rgba(226,232,240,0.65)',
    trailBorder: 'border-slate-300/80',
    textColor: '#e2e8f0',
  },
  3: {
    // Oro
    bgGradient: 'radial-gradient(circle at center, rgba(251,191,36,0.5) 0%, rgba(217,119,6,0.25) 55%, transparent 80%)',
    glowShadow: '0 0 26px rgba(251,191,36,0.75)',
    trailBorder: 'border-yellow-400',
    textColor: '#fbbf24',
  },
  4: {
    // Leyenda
    bgGradient: 'radial-gradient(circle at center, rgba(192,132,252,0.55) 0%, rgba(147,51,234,0.3) 55%, transparent 80%)',
    glowShadow: '0 0 32px rgba(192,132,252,0.9)',
    trailBorder: 'border-purple-400',
    textColor: '#c084fc',
  },
};

// Componente para renderizar la imagen oficial del logro con estela y resplandor dinámico según nivel
function TieredBadgeImg({
  achievementId,
  levelNumber,
  isUnlocked,
  className = '',
}: {
  achievementId: string;
  levelNumber: number;
  isUnlocked: boolean;
  className?: string;
}) {
  const trophyKey = TIERED_TROPHY_IMAGE_MAP[achievementId] || achievementId;
  const candidateUrls = getTrophyBadgeCandidateUrls(trophyKey);
  const cacheKey = `tiered_icon_${trophyKey}`;
  const tierGlow =
    !isUnlocked || levelNumber <= 0
      ? LOCKED_TIER_STYLE
      : TIER_GLOW_STYLES[levelNumber] || LOCKED_TIER_STYLE;

  return (
    <div
      className={`relative w-full h-full rounded-2xl p-1 flex items-center justify-center shrink-0 overflow-hidden transition-all duration-300 border ${tierGlow.trailBorder} ${className}`}
      style={{
        boxShadow: isUnlocked ? tierGlow.glowShadow : 'none',
      }}
    >
      {/* Fondo con estela de energía que evoluciona cromáticamente por nivel */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 pointer-events-none ${
          isUnlocked ? 'opacity-100 animate-pulse' : 'opacity-25'
        }`}
        style={{
          background: tierGlow.bgGradient,
        }}
      />

      {/* Halo de luz rotatorio de estela */}
      {isUnlocked && levelNumber >= 2 && (
        <div
          className="absolute -inset-1 opacity-45 blur-sm pointer-events-none"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${tierGlow.textColor} 180deg, transparent 360deg)`,
          }}
        />
      )}

      {/* Imagen oficial del logro */}
      <div className="relative z-10 w-full h-full flex items-center justify-center">
        <CachedImage
          cacheKey={cacheKey}
          candidateUrls={candidateUrls}
          alt="Insignia Logro"
          fallbackPlaceholder={
            <span className={`text-2xl select-none ${isUnlocked ? 'opacity-100' : 'opacity-70'}`}>
              🏅
            </span>
          }
          className={`w-full h-full object-contain transition-all ${
            isUnlocked
              ? 'brightness-110 contrast-110 drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]'
              : 'opacity-90 group-hover:opacity-100'
          }`}
          style={
            isUnlocked
              ? undefined
              : {
                  filter: 'grayscale(0.55) brightness(1.24) contrast(1.18) saturate(0.72)',
                }
          }
        />
      </div>
    </div>
  );
}

// Fondo de pantalla completa oficial de la Sala de Logros Avanzados
function FullscreenTieredTrophyBackground() {
  const cacheKey = 'bg_trophy_tiered';
  const candidateUrls = getTrophyBackgroundCandidateUrls();

  return (
    <CachedImage
      cacheKey={cacheKey}
      candidateUrls={candidateUrls}
      alt="Fondo Sala de Logros"
      className="fixed inset-0 w-full h-[100dvh] object-cover object-center filter brightness-90 contrast-105 pointer-events-none select-none z-0"
      fallbackPlaceholder={<div className="fixed inset-0 w-full h-[100dvh] bg-slate-950 z-0" />}
    />
  );
}

// 4 LOGROS AVANZADOS 100% EXCLUSIVOS Y DIFERENCIADOS DE LOS LOGROS CLÁSICOS:
// 1. "Maestro de la Fosa" (Supervivencia pura y rachas en el Coliseo Infinito)
// 2. "Alquimia Prohibida" (Lanzamiento masivo y sinergias del Grimorio)
// 3. "La Gran Cruzada" (Campañas secundarias, victorias acumuladas y duelos de gladiadores)
// 4. "Señor de las Runas" (Forja de nivel superior, dados de 3 ranuras y maestría de taller)
export const INITIAL_TIERED_ACHIEVEMENTS: AchievementProgression[] = [
  {
    id: 'tiered_maestro_supervivencia',
    name: 'Maestro de la Fosa',
    description: 'Récords de resistencia y dominio táctico en las oleadas progresivas del Coliseo Infinito.',
    category: 'COLISEO',
    currentValue: 0,
    unlockedLevel: 0,
    claimedLevels: [],
    tiers: [
      {
        tier: 'BRONZE',
        levelNumber: 1,
        tierName: 'Bronce',
        conditionDesc: 'Alcanza la Oleada 5 en el Coliseo Infinito.',
        target: 5,
        rewardGold: 180,
        rewardMaterials: '2x Obsidiana de las Sombras',
        materialAwards: { obsidiana_sombras: 2 },
        badgeIcon: '🥉',
        badgeColor: '#cd7f32',
      },
      {
        tier: 'SILVER',
        levelNumber: 2,
        tierName: 'Plata',
        conditionDesc: 'Alcanza la Oleada 10 y derrota al Campeón de la Fosa.',
        target: 10,
        rewardGold: 400,
        rewardMaterials: '2x Polvo de Estrella Astral',
        materialAwards: { polvo_astral: 2 },
        badgeIcon: '🥈',
        badgeColor: '#e2e8f0',
      },
      {
        tier: 'GOLD',
        levelNumber: 3,
        tierName: 'Oro',
        conditionDesc: 'Alcanza la Oleada 15 en dificultad Heroica.',
        target: 15,
        rewardGold: 750,
        rewardMaterials: '2x Lingote Rúnico Primordial',
        materialAwards: { lingote_runico: 2 },
        badgeIcon: '🥇',
        badgeColor: '#fbbf24',
      },
      {
        tier: 'LEGEND',
        levelNumber: 4,
        tierName: 'Leyenda',
        conditionDesc: 'Sobrevive hasta la Oleada 20 en Modo Pesadilla.',
        target: 20,
        rewardGold: 1600,
        rewardMaterials: '1x Piedra Filosofal Astral (Catalizador 100% Éxito)',
        materialAwards: { piedra_filosofal_astral: 1 },
        badgeIcon: '👑',
        badgeColor: '#c084fc',
      },
    ],
  },
  {
    id: 'tiered_alquimia_prohibida',
    name: 'Alquimia Prohibida',
    description: 'Canalización avanzada de hechizos arcanos, manipulación de maná y control de campo.',
    category: 'GRIMORIO',
    currentValue: 0,
    unlockedLevel: 0,
    claimedLevels: [],
    tiers: [
      {
        tier: 'BRONZE',
        levelNumber: 1,
        tierName: 'Bronce',
        conditionDesc: 'Desbloquea 3 hechizos en tu Grimorio y equípalos en combate.',
        target: 3,
        rewardGold: 150,
        rewardMaterials: '2x Polvo de Estrella Astral',
        materialAwards: { polvo_astral: 2 },
        badgeIcon: '🥉',
        badgeColor: '#cd7f32',
      },
      {
        tier: 'SILVER',
        levelNumber: 2,
        tierName: 'Plata',
        conditionDesc: 'Desbloquea 6 hechizos y amplía tu Grimorio a 2 ranuras activas.',
        target: 6,
        rewardGold: 350,
        rewardMaterials: '2x Cristal Etéreo Pulsante',
        materialAwards: { cristal_eterio: 2 },
        badgeIcon: '🥈',
        badgeColor: '#e2e8f0',
      },
      {
        tier: 'GOLD',
        levelNumber: 3,
        tierName: 'Oro',
        conditionDesc: 'Desbloquea 8 hechizos incluyendo Transposición y Tormenta.',
        target: 8,
        rewardGold: 700,
        rewardMaterials: '2x Chispa del Vacío',
        materialAwards: { chispa_vacio: 2 },
        badgeIcon: '🥇',
        badgeColor: '#fbbf24',
      },
      {
        tier: 'LEGEND',
        levelNumber: 4,
        tierName: 'Leyenda',
        conditionDesc: 'Domina los 10 hechizos del Grimorio Supremo incluyendo Sentencia Sagrada.',
        target: 10,
        rewardGold: 1500,
        rewardMaterials: '1x Esencia del Titán Bélico (Catalizador +4 ATK)',
        materialAwards: { esencia_del_titan_belico: 1 },
        badgeIcon: '👑',
        badgeColor: '#c084fc',
      },
    ],
  },
  {
    id: 'tiered_gran_cruzada',
    name: 'La Gran Cruzada',
    description: 'Consagración militar absoluta derrotando rivales de todas las ligas del reino.',
    category: 'CAMPAÑA',
    currentValue: 0,
    unlockedLevel: 0,
    claimedLevels: [],
    tiers: [
      {
        tier: 'BRONZE',
        levelNumber: 1,
        tierName: 'Bronce',
        conditionDesc: 'Acumula 15 victorias en combate militar.',
        target: 15,
        rewardGold: 160,
        rewardMaterials: '2x Obsidiana de las Sombras',
        materialAwards: { obsidiana_sombras: 2 },
        badgeIcon: '🥉',
        badgeColor: '#cd7f32',
      },
      {
        tier: 'SILVER',
        levelNumber: 2,
        tierName: 'Plata',
        conditionDesc: 'Acumula 35 victorias y conquista al menos 2 campañas distintas.',
        target: 35,
        rewardGold: 400,
        rewardMaterials: '2x Lingote Rúnico Primordial',
        materialAwards: { lingote_runico: 2 },
        badgeIcon: '🥈',
        badgeColor: '#e2e8f0',
      },
      {
        tier: 'GOLD',
        levelNumber: 3,
        tierName: 'Oro',
        conditionDesc: 'Acumula 60 victorias y corona 3 campañas del reino.',
        target: 60,
        rewardGold: 850,
        rewardMaterials: '1x Núcleo de Adamantio Puro (Catalizador +5 HP)',
        materialAwards: { nucleo_adamantio_puro: 1 },
        badgeIcon: '🥇',
        badgeColor: '#fbbf24',
      },
      {
        tier: 'LEGEND',
        levelNumber: 4,
        tierName: 'Leyenda',
        conditionDesc: 'Alcanza 100 victorias totales y derrota al Emperador del Trono de las Sombras.',
        target: 100,
        rewardGold: 2200,
        rewardMaterials: '1x Sello de Ranura Ancestral (Catalizador +1 Ranura)',
        materialAwards: { orbe_de_ranura_ancestral: 1 },
        badgeIcon: '👑',
        badgeColor: '#c084fc',
      },
    ],
  },
  {
    id: 'tiered_senor_de_las_runas',
    name: 'Señor de las Runas',
    description: 'Perfeccionamiento supremo de la forja, gemas elementales y dados de 3 ranuras.',
    category: 'FORJA',
    currentValue: 0,
    unlockedLevel: 0,
    claimedLevels: [],
    tiers: [
      {
        tier: 'BRONZE',
        levelNumber: 1,
        tierName: 'Bronce',
        conditionDesc: 'Alcanza el Nivel 3 de Maestría en la Forja.',
        target: 3,
        rewardGold: 150,
        rewardMaterials: '2x Polvo de Estrella Astral',
        materialAwards: { polvo_astral: 2 },
        badgeIcon: '🥉',
        badgeColor: '#cd7f32',
      },
      {
        tier: 'SILVER',
        levelNumber: 2,
        tierName: 'Plata',
        conditionDesc: 'Alcanza el Nivel 6 de Maestría y crea 3 dados con al menos 2 orbes engarzados.',
        target: 6,
        rewardGold: 350,
        rewardMaterials: '2x Lágrima Ígnea del Fénix',
        materialAwards: { lagrima_fenix: 2 },
        badgeIcon: '🥈',
        badgeColor: '#e2e8f0',
      },
      {
        tier: 'GOLD',
        levelNumber: 3,
        tierName: 'Oro',
        conditionDesc: 'Alcanza el Nivel 9 de Maestría y forja un dado Legendario de 3 orbes.',
        target: 9,
        rewardGold: 750,
        rewardMaterials: '2x Chispa del Vacío',
        materialAwards: { chispa_vacio: 2 },
        badgeIcon: '🥇',
        badgeColor: '#fbbf24',
      },
      {
        tier: 'LEGEND',
        levelNumber: 4,
        tierName: 'Leyenda',
        conditionDesc: 'Alcanza el Nivel 12 Máximo de Maestría en la Forja con un mazo de 24 dados reforzados.',
        target: 12,
        rewardGold: 1800,
        rewardMaterials: '1x Piedra Filosofal Astral + 1x Sello de Ranura Ancestral',
        materialAwards: { piedra_filosofal_astral: 1, orbe_de_ranura_ancestral: 1 },
        badgeIcon: '👑',
        badgeColor: '#c084fc',
      },
    ],
  },
];

export function mergeTieredAchievementsWithDefaults(
  saved?: AchievementProgression[] | null
): AchievementProgression[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return INITIAL_TIERED_ACHIEVEMENTS;
  }
  return INITIAL_TIERED_ACHIEVEMENTS.map((template) => {
    const match = saved.find((s) => s.id === template.id);
    if (!match) return template;
    return {
      ...template,
      currentValue: typeof match.currentValue === 'number' ? match.currentValue : template.currentValue,
      unlockedLevel: typeof match.unlockedLevel === 'number' ? match.unlockedLevel : template.unlockedLevel,
      claimedLevels: Array.isArray(match.claimedLevels) ? match.claimedLevels : template.claimedLevels,
    };
  });
}

interface TieredAchievementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  achievements: AchievementProgression[];
  onClaimTierReward: (achievementId: string, levelNumber: number) => void | Promise<void>;
  onOpenClassicModal?: () => void;
  isCampaign4Unlocked?: boolean;
  fontSize?: number;
}

export function TieredAchievementsModal({
  isOpen,
  onClose,
  achievements,
  onClaimTierReward,
  onOpenClassicModal,
  isCampaign4Unlocked = false,
  fontSize = 12,
}: TieredAchievementsModalProps) {
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';
  const { height: viewportHeight } = useViewportMetrics();
  const isShortViewport = viewportHeight < 540;
  const [filter, setFilter] = useState<'TODOS' | 'COLISEO' | 'CAMPAÑA' | 'GRIMORIO' | 'FORJA'>('TODOS');
  const [inspectedAchId, setInspectedAchId] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [claimingKeys, setClaimingKeys] = useState<string[]>([]);
  const claimingKeysRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const releaseClaimingKey = (claimKey: string) => {
    claimingKeysRef.current.delete(claimKey);
    if (isMountedRef.current) {
      setClaimingKeys((prev) =>
        prev.includes(claimKey) ? prev.filter((k) => k !== claimKey) : prev
      );
    }
  };

  useEscapeLayer({
    enabled: isOpen && inspectedAchId !== null,
    priority: ESCAPE_PRIORITY.MODAL_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setInspectedAchId(null);
    },
  });

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL + 1,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      setInspectedAchId(null);
      onCloseRef.current();
    },
  });

  useEffect(() => {
    if (!isOpen) {
      setInspectedAchId(null);
      claimingKeysRef.current.clear();
      setClaimingKeys([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const claimedSet = new Set<string>();
    achievements.forEach((a) => {
      a.claimedLevels.forEach((lvl) => claimedSet.add(`${a.id}:${lvl}`));
    });
    claimingKeysRef.current.forEach((key) => {
      if (claimedSet.has(key)) {
        claimingKeysRef.current.delete(key);
      }
    });
    setClaimingKeys((prev) => {
      const next = prev.filter((k) => !claimedSet.has(k));
      return next.length === prev.length ? prev : next;
    });
  }, [achievements]);

  const handleCloseModal = () => {
    setInspectedAchId(null);
    onClose();
  };

  if (!isOpen) return null;

  const visibleAchievements = isCampaign4Unlocked
    ? achievements
    : achievements.filter((a) => a.category !== 'FORJA');
  const activeFilter = !isCampaign4Unlocked && filter === 'FORJA' ? 'TODOS' : filter;
  const filtered = visibleAchievements.filter(
    (a) => activeFilter === 'TODOS' || a.category === activeFilter
  );
  const totalTiers = visibleAchievements.reduce((acc, a) => acc + a.tiers.length, 0);
  const unlockedTiers = visibleAchievements.reduce(
    (acc, a) => acc + Math.min(a.unlockedLevel, a.tiers.length),
    0
  );
  const tiersPct = totalTiers > 0 ? Math.round((unlockedTiers / totalTiers) * 100) : 0;
  const inspectedTierAch = inspectedAchId
    ? visibleAchievements.find((a) => a.id === inspectedAchId) || null
    : null;

  return (
    <div
      className={`fixed inset-0 z-[130] bg-[#020617]/95 overflow-y-auto touch-pan-y flex flex-col items-center justify-start sm:justify-center p-2 sm:p-4 md:p-6 ${blurMd} animate-fadeIn [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
      onClick={() => {
        gameAudio.playCrispClick();
        if (inspectedTierAch) {
          setInspectedAchId(null);
        } else {
          handleCloseModal();
        }
      }}
    >
      {/* Fondo completo oficial */}
      <FullscreenTieredTrophyBackground />

      {/* Velo atmosférico oscuro cálido */}
      <div className="fixed inset-0 bg-gradient-to-tr from-[#020617]/88 via-[#070f20]/50 to-[#1f160a]/25 pointer-events-none z-[1]" />

      <style>{`
        .pg-tiered-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(212, 154, 58, 0.5) rgba(7, 19, 41, 0.4);
        }
        .pg-tiered-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .pg-tiered-scroll::-webkit-scrollbar-track {
          background: rgba(7, 19, 41, 0.45);
          border-radius: 9999px;
        }
        .pg-tiered-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(224, 176, 82, 0.65), rgba(182, 125, 39, 0.55));
          border-radius: 9999px;
        }
        .pg-tiered-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(235, 191, 96, 0.8);
        }
      `}</style>

      {/* VISTA PRINCIPAL */}
      {!inspectedTierAch && (
        <div
          className={`m-auto w-full max-w-5xl bg-[#040b1a]/90 border border-amber-400/40 rounded-2xl p-3 sm:p-4 md:p-5 shadow-[0_0_55px_rgba(2,6,23,0.95),0_0_24px_rgba(212,154,58,0.14)] flex flex-col items-stretch relative z-10 ${
            isShortViewport
              ? 'max-h-[94dvh] overflow-y-auto touch-pan-y pg-tiered-scroll'
              : 'max-h-[92dvh] overflow-hidden'
          }`}
          style={{
            backgroundColor: 'rgba(4, 11, 26, 0.9)',
            backdropFilter: isAndroid ? undefined : 'blur(12px)',
            WebkitBackdropFilter: isAndroid ? undefined : 'blur(12px)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* CABECERA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 mb-2.5 border-b border-amber-500/20 shrink-0 gap-2 sm:gap-3">
            <div className="text-left min-w-0 flex-1">
              <span className="text-[9px] font-mono font-bold tracking-[0.2em] text-amber-300/80 uppercase block">
                MAESTRÍA ESCALONADA
              </span>
              <h2 className="text-sm sm:text-lg md:text-xl font-serif font-black text-white tracking-wider leading-tight">
                SALA DE LOGROS AVANZADOS
              </h2>
              {!isShortViewport && (
                <p className="text-[10.5px] sm:text-xs text-slate-200/90 leading-snug mt-0.5">
                  Retos exclusivos de alto nivel. Selecciona cualquier insignia para ampliar su detalle y reclamar sus recompensas.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
              <div className="flex items-center gap-2 bg-[#071329]/90 px-2.5 py-1.5 rounded-xl border border-amber-400/35 shadow">
                <div className="text-left leading-tight">
                  <span className="text-[9px] text-slate-300/85 block font-serif">Progreso</span>
                  <span className="font-mono font-black text-amber-300 text-[11px] sm:text-xs whitespace-nowrap">
                    {unlockedTiers} / {totalTiers} ({tiersPct}%)
                  </span>
                </div>
                <div className="w-14 sm:w-20 h-2 bg-[#040b1a] rounded-lg border border-amber-500/25 overflow-hidden shrink-0">
                  <div
                    className="h-full bg-gradient-to-r from-[#b8822a] to-[#e6b655] rounded-md transition-all duration-500"
                    style={{ width: `${tiersPct}%` }}
                  />
                </div>
              </div>

              {onOpenClassicModal && (
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setInspectedAchId(null);
                    onOpenClassicModal();
                  }}
                  className="py-1.5 px-3 sm:py-2 sm:px-3.5 rounded-xl bg-[#071329]/92 hover:bg-amber-950/35 text-amber-200 hover:text-amber-100 font-serif font-bold text-[11px] sm:text-xs tracking-wider border border-amber-400/50 hover:border-amber-300/85 hover:shadow-[0_0_14px_rgba(212,154,58,0.22)] shadow transition transform active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>CLÁSICOS</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  handleCloseModal();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full border border-amber-400/45 hover:border-amber-300/85 text-amber-100 hover:text-white bg-[#040b1a]/90 font-serif font-bold text-[10.5px] sm:text-xs tracking-[0.14em] uppercase shadow-[0_0_20px_rgba(2,6,23,0.75)] transition transform active:scale-95 cursor-pointer shrink-0 whitespace-nowrap group"
                aria-label="Volver"
              >
                <span
                  aria-hidden="true"
                  className="text-sm font-sans font-bold leading-none text-amber-300 group-hover:-translate-x-0.5 transition-transform"
                >
                  ←
                </span>
                <span>VOLVER</span>
              </button>
            </div>
          </div>

          {/* BARRA DE FILTROS */}
          <div className="w-full flex items-center gap-1.5 sm:gap-2 mb-3.5 p-1.5 bg-[#060f20]/88 rounded-xl border border-amber-400/25 shrink-0 overflow-x-auto touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {(isCampaign4Unlocked
              ? (['TODOS', 'COLISEO', 'CAMPAÑA', 'GRIMORIO', 'FORJA'] as const)
              : (['TODOS', 'COLISEO', 'CAMPAÑA', 'GRIMORIO'] as const)
            ).map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  gameAudio.playCrispClick();
                  setFilter(cat);
                }}
                className={`shrink-0 sm:flex-1 py-1.5 px-3 rounded-lg text-[10px] sm:text-xs font-serif font-bold transition whitespace-nowrap border cursor-pointer ${
                  activeFilter === cat
                    ? 'bg-[#0e1c36]/95 text-amber-200 border-amber-400/75 font-black shadow-[inset_0_0_12px_rgba(212,154,58,0.22),0_0_10px_rgba(212,154,58,0.14)]'
                    : 'bg-slate-900/55 text-slate-300/80 border-transparent hover:border-amber-400/35 hover:bg-amber-950/20 hover:text-amber-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* CUADRÍCULA SIMÉTRICA DE LOGROS AVANZADOS */}
          <div
            className={`w-full pr-0.5 grid grid-cols-1 md:grid-cols-4 gap-3 sm:gap-3.5 content-start ${
              isShortViewport
                ? 'shrink-0 overflow-visible pb-1'
                : 'flex-1 min-h-[220px] overflow-y-auto touch-pan-y pb-1 pg-tiered-scroll'
            }`}
          >
            {filtered.map((ach, idx) => {
              const isUnlocked = ach.unlockedLevel > 0;
              const hasUnclaimed = ach.tiers.some(
                (t) => ach.unlockedLevel >= t.levelNumber && !ach.claimedLevels.includes(t.levelNumber)
              );
              const safeCardFontSize = Math.min(13, Math.max(11, fontSize));
              const isCenteredOrphan = filtered.length % 2 === 1 && idx === filtered.length - 1;

              return (
                <div
                  key={ach.id}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setInspectedAchId(ach.id);
                  }}
                  className={`md:col-span-2 ${
                    isCenteredOrphan ? 'md:col-start-2' : ''
                  } p-3.5 sm:p-4 rounded-2xl border transition transform active:scale-[0.99] text-left flex items-start sm:items-center gap-3.5 cursor-pointer group relative shadow-lg h-auto ${
                    hasUnclaimed
                      ? 'border-amber-400/90 bg-[#071329]/95 shadow-[0_0_18px_rgba(245,158,11,0.32)]'
                      : isUnlocked
                      ? 'border-amber-400/55 bg-[#071329]/92 hover:border-amber-300/85 hover:shadow-[0_0_14px_rgba(212,154,58,0.22)]'
                      : 'border-slate-700/75 bg-[#060e1f]/90 hover:bg-[#091429]/95 hover:border-amber-500/40'
                  }`}
                >
                  <div className="w-14 h-14 sm:w-16 sm:h-16 min-w-[56px] min-h-[56px] shrink-0 rounded-2xl bg-[#0b1629]/85">
                    <TieredBadgeImg
                      achievementId={ach.id}
                      levelNumber={ach.unlockedLevel}
                      isUnlocked={isUnlocked}
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-serif font-black text-xs sm:text-sm text-amber-200 group-hover:text-amber-100 leading-snug break-words">
                        {ach.name}
                      </h4>
                      <span
                        className={`text-[8.5px] sm:text-[9px] px-2 py-0.5 rounded-full font-mono font-bold shrink-0 whitespace-nowrap border ${
                          isUnlocked
                            ? 'border-amber-500/45 bg-amber-950/75 text-amber-300'
                            : 'border-slate-600/65 bg-[#0b1629]/95 text-slate-300/90'
                        }`}
                      >
                        {ach.unlockedLevel === 0
                          ? 'BLOQUEADO'
                          : ach.unlockedLevel === 1
                          ? 'BRONCE'
                          : ach.unlockedLevel === 2
                          ? 'PLATA'
                          : ach.unlockedLevel === 3
                          ? 'ORO'
                          : 'LEYENDA'}
                      </span>
                    </div>

                    <p
                      style={{ fontSize: `${safeCardFontSize}px` }}
                      className="text-slate-200/90 leading-snug break-words"
                    >
                      {ach.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[9.5px] text-slate-400 border-t border-amber-500/15 pt-1.5 mt-0.5">
                      <span className="text-amber-300/90 font-mono text-[9px] uppercase font-bold whitespace-nowrap tracking-wide">
                        {ach.category}
                      </span>
                      <span className="text-amber-200/75 group-hover:text-amber-200 font-sans flex items-center gap-1 whitespace-nowrap transition-colors">
                        🔍 Toca para ampliar
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL EXPANDIDO DE DESCRIPCIÓN Y NIVELES */}
      {inspectedTierAch && (
        <div
          className={`m-auto w-[94vw] max-w-2xl max-h-[92dvh] overflow-y-auto touch-pan-y bg-[#040b1a]/95 border border-amber-400/45 rounded-2xl p-4 sm:p-6 shadow-[0_0_60px_rgba(2,6,23,0.95),0_0_24px_rgba(212,154,58,0.18)] ${blurMd} flex flex-col relative z-20 animate-fadeIn pointer-events-auto pg-tiered-scroll`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Botón de cerrar detalle */}
          <button
            onClick={() => setInspectedAchId(null)}
            className="absolute top-3 right-3 text-slate-300 hover:text-amber-200 text-base font-bold w-8 h-8 rounded-full bg-[#071329]/90 border border-amber-500/30 flex items-center justify-center transition hover:border-amber-400/80 cursor-pointer shrink-0"
            aria-label="Volver a la lista"
          >
            ✕
          </button>

          {/* Detalle cabecera expandida */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 mb-4 pb-4 border-b border-amber-500/30">
            <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0">
              <TieredBadgeImg
                achievementId={inspectedTierAch.id}
                levelNumber={inspectedTierAch.unlockedLevel}
                isUnlocked={inspectedTierAch.unlockedLevel > 0}
              />
            </div>
            <div className="text-center sm:text-left flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                <h3 className="font-serif font-black text-lg sm:text-xl text-amber-300 drop-shadow">
                  {inspectedTierAch.name}
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900 border border-amber-500/40 text-amber-400 uppercase font-mono">
                  {inspectedTierAch.category}
                </span>
              </div>
              <p style={{ fontSize: `${Math.max(fontSize, 12)}px` }} className="text-slate-200 leading-relaxed mb-2">
                {inspectedTierAch.description}
              </p>
              <div className="text-xs text-amber-400 font-mono">
                Rango Actual:{' '}
                <span className="font-bold">
                  {inspectedTierAch.unlockedLevel === 0
                    ? '🔒 Sin desbloquear'
                    : inspectedTierAch.unlockedLevel === 1
                    ? '🥉 Nivel Bronce'
                    : inspectedTierAch.unlockedLevel === 2
                    ? '🥈 Nivel Plata'
                    : inspectedTierAch.unlockedLevel === 3
                    ? '🥇 Nivel Oro'
                    : '👑 Nivel Leyenda'}
                </span>
              </div>
            </div>
          </div>

          {/* 4 NIVELES DE PROGRESIÓN CON SUS ESTELAS Y RECOMPENSAS DINÁMICAS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            {inspectedTierAch.tiers.map((tier) => {
              const isUnlocked = inspectedTierAch.unlockedLevel >= tier.levelNumber;
              const isClaimed = inspectedTierAch.claimedLevels.includes(tier.levelNumber);
              const canClaim = isUnlocked && !isClaimed;
              const tierGlow = TIER_GLOW_STYLES[tier.levelNumber] || LOCKED_TIER_STYLE;

              return (
                <div
                  key={tier.levelNumber}
                  className={`rounded-2xl p-3 border flex flex-col justify-between transition relative overflow-hidden ${
                    isClaimed
                      ? 'bg-emerald-950/20 border-emerald-500/40 text-slate-400'
                      : canClaim
                      ? 'bg-amber-950/40 border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.4)] ring-1 ring-amber-300 animate-pulse'
                      : isUnlocked
                      ? 'bg-slate-900/80 border-slate-700 text-slate-200'
                      : 'bg-black/50 border-slate-800/80 opacity-60 text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-11 h-11 shrink-0">
                      <TieredBadgeImg
                        achievementId={inspectedTierAch.id}
                        levelNumber={tier.levelNumber}
                        isUnlocked={isUnlocked}
                      />
                    </div>
                    <div>
                      <span
                        className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full font-serif"
                        style={{ color: tierGlow.textColor, backgroundColor: `${tierGlow.textColor}22` }}
                      >
                        Nivel {tier.levelNumber}: {tier.tierName}
                      </span>
                      <p style={{ fontSize: `${Math.max(11, fontSize - 1)}px` }} className="leading-snug text-slate-200 font-medium mt-1">
                        {tier.conditionDesc}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 text-[10px] space-y-1">
                    {/* Indicador numérico y barra de progreso hacia el objetivo del tier */}
                    <div className="space-y-1 my-1">
                      <div className="flex items-center justify-between font-mono text-[9.5px]">
                        <span className="text-slate-400">Progreso:</span>
                        <span className={isUnlocked ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>
                          {Math.min(tier.target, inspectedTierAch.currentValue || 0)} / {tier.target}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-black rounded-full overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, ((inspectedTierAch.currentValue || 0) / tier.target) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-amber-400 font-bold">
                      <span>Oro acumulable:</span>
                      <span>+{tier.rewardGold} 🪙</span>
                    </div>
                    {isCampaign4Unlocked && (
                      <div className="text-purple-300 font-mono text-[9px] leading-snug break-words">
                        💎 {tier.rewardMaterials}
                      </div>
                    )}

                    <div className="pt-2">
                      {isClaimed ? (
                        <div className="w-full py-1 text-center font-serif text-[10px] font-bold text-emerald-400 bg-emerald-950/40 rounded-lg border border-emerald-600/40">
                          ✓ RECOMPENSA COBRADA
                        </div>
                      ) : canClaim ? (
                        <button
                          type="button"
                          disabled={claimingKeys.includes(`${inspectedTierAch.id}:${tier.levelNumber}`)}
                          onClick={() => {
                            const claimKey = `${inspectedTierAch.id}:${tier.levelNumber}`;
                            if (
                              claimingKeysRef.current.has(claimKey) ||
                              inspectedTierAch.unlockedLevel < tier.levelNumber ||
                              inspectedTierAch.claimedLevels.includes(tier.levelNumber)
                            ) {
                              return;
                            }
                            claimingKeysRef.current.add(claimKey);
                            setClaimingKeys((prev) =>
                              prev.includes(claimKey) ? prev : [...prev, claimKey]
                            );
                            void (async () => {
                              try {
                                gameAudio.playPowerupChime();
                                await Promise.resolve(
                                  onClaimTierReward(inspectedTierAch.id, tier.levelNumber)
                                );
                              } catch (err) {
                                console.error('Error claiming tiered achievement reward:', err);
                              } finally {
                                releaseClaimingKey(claimKey);
                              }
                            })();
                          }}
                          className={`w-full py-1.5 text-center font-serif text-[11px] font-black rounded-lg shadow-md transition ${
                            claimingKeys.includes(`${inspectedTierAch.id}:${tier.levelNumber}`)
                              ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                              : 'text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 transform active:scale-95 cursor-pointer'
                          }`}
                        >
                          {claimingKeys.includes(`${inspectedTierAch.id}:${tier.levelNumber}`)
                            ? 'RECLAMANDO...'
                            : `¡RECLAMAR NIVEL ${tier.tierName.toUpperCase()}!`}
                        </button>
                      ) : (
                        <div className="w-full py-1 text-center font-serif text-[10px] text-slate-500 bg-black/40 rounded-lg border border-slate-800">
                          {isUnlocked ? 'Desbloqueado' : 'Bloqueado'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Botón inferior de retorno */}
          <button
            onClick={() => setInspectedAchId(null)}
            className="w-full py-2.5 px-4 rounded-full bg-[#071329]/90 hover:bg-amber-950/35 text-amber-200 font-serif font-bold text-xs sm:text-sm tracking-wider border border-amber-400/50 hover:border-amber-300/85 shadow transition transform active:scale-95 cursor-pointer shrink-0"
          >
            ← VOLVER A LA LISTA
          </button>
        </div>
      )}
    </div>
  );
}
