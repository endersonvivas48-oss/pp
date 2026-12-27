import React, { useState, useEffect, useRef } from 'react';
import { gameAudio, isAndroidDevice, useCompactViewport } from './utils';
import { getCachedVerifiedUrl } from './imageOptimizer';
import { CachedImage } from './CachedImage';
import { getTrophyBadgeCandidateUrls } from './trophyImageMap';
import { getHaloCandidateUrls } from './masterImageMap';
import { CampaignProgressData } from './playerPersistenceStore';
import { Achievement } from './TrophyModal';
import {
  ESCAPE_PRIORITY,
  MenuScreenShell,
  MenuHeader,
  MenuIconRail,
  MenuFooterInfoPanel,
  MenuSectionOverlay,
  useEscapeLayer,
} from './MenuShell';

import { MAIN_RAW as MAIN_RAW_BASE, MAIN_CDN as MAIN_CDN_BASE } from './assetSources';

const DEFAULT_STATS_BG_CANDIDATES = [
  `${MAIN_CDN_BASE}/fondo_cyty.webp`,
  `${MAIN_RAW_BASE}/fondo_cyty.webp`,
];

export interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerName: string;
  statsWon: number;
  statsCampaignLosses: number;
  statsColiseumLosses: number;
  survivalHighScore: number;
  statsMinionsSummoned: number;
  campaignsProgress: Record<number, CampaignProgressData>;
  achievements: Achievement[];
  unlockedCampaigns: number[];
  maxPlayerHp: number;
  playerLevel: number;
  playerExp: number;
  forgeMasteryLevel?: number;
  forgeMasteryExp?: number;
  forgeTotalAttempts?: number;
  forgeTotalSuccesses?: number;
  onOpenAchievements?: () => void;
  FullscreenStatsBackground?: React.FC<{ className?: string }>;
}

function DefaultStatsBackground({ className = '' }: { className?: string }) {
  const cached = getCachedVerifiedUrl('bg_menu_city');
  const candidateUrls = cached
    ? [cached, ...DEFAULT_STATS_BG_CANDIDATES.filter((u) => u !== cached)]
    : DEFAULT_STATS_BG_CANDIDATES;

  return (
    <CachedImage
      cacheKey="bg_menu_city"
      candidateUrls={candidateUrls}
      alt="Registro Militar del Reino"
      loading="eager"
      className={`absolute inset-0 w-full h-full object-cover object-center filter brightness-90 transition-opacity duration-300 pointer-events-none select-none ${className}`}
    />
  );
}

const CAMPAIGN_LABELS = [
  { idx: 0, name: 'El Camino al Torneo', color: '#f59e0b', trophyId: 'ach_tourney_champ' },
  { idx: 1, name: 'Señores del Calabozo', color: '#c084fc', trophyId: 'ach_camp_2' },
  { idx: 2, name: 'Torneíllo del Recluta', color: '#34d399', trophyId: 'ach_camp_3' },
  { idx: 3, name: 'Trono de las Sombras', color: '#f43f5e', trophyId: 'ach_camp_4' },
];

function StatEmblem({
  trophyId,
  iconFile,
  haloHex,
  color,
  alt,
  sizeClass = 'w-11 h-11 sm:w-12 sm:h-12',
  dimmed = false,
  subtleGoldBorder = false,
  brighten = false,
  softGlow = false,
  extraCrisp = false,
}: {
  trophyId?: string;
  iconFile?: string;
  haloHex?: string;
  color: string;
  alt: string;
  sizeClass?: string;
  dimmed?: boolean;
  subtleGoldBorder?: boolean;
  brighten?: boolean;
  softGlow?: boolean;
  extraCrisp?: boolean;
}) {
  let cacheKey = '';
  let candidateUrls: string[] = [];
  let isLuminous = false;

  if (trophyId) {
    cacheKey = `trophy_${trophyId}`;
    const raw = getTrophyBadgeCandidateUrls(trophyId);
    const cached = getCachedVerifiedUrl(cacheKey);
    candidateUrls = cached ? [cached, ...raw.filter((u) => u !== cached)] : raw;
  } else if (haloHex) {
    const keyHex = haloHex.toLowerCase();
    cacheKey = `halo_${keyHex}`;
    const raw = getHaloCandidateUrls(keyHex);
    const cached = getCachedVerifiedUrl(cacheKey);
    candidateUrls = cached ? [cached, ...raw.filter((u) => u !== cached)] : raw;
    isLuminous = true;
  } else if (iconFile) {
    cacheKey = `hub_icon_${iconFile}`;
    const raw = [`${MAIN_CDN_BASE}/${iconFile}.webp`, `${MAIN_RAW_BASE}/${iconFile}.webp`];
    const cached = getCachedVerifiedUrl(cacheKey);
    candidateUrls = cached ? [cached, ...raw.filter((u) => u !== cached)] : raw;
    isLuminous = true;
  }

  const imageFilter = dimmed
    ? 'brightness(1.22) contrast(1.16) saturate(0.45)'
    : extraCrisp
    ? isLuminous
      ? `brightness(1.38) contrast(1.24) saturate(1.1) drop-shadow(0 0 4px ${color}99)`
      : `brightness(1.34) contrast(1.24) saturate(1.12) drop-shadow(0 0 4px ${color}77)`
    : brighten
    ? isLuminous
      ? `brightness(1.24) contrast(1.18) drop-shadow(0 0 7px ${color})`
      : `brightness(1.3) contrast(1.22) saturate(1.12) drop-shadow(0 0 6px ${color}99)`
    : isLuminous
    ? `drop-shadow(0 0 6px ${color})`
    : `drop-shadow(0 0 5px ${color}80)`;

  return (
    <span
      className={`${sizeClass} rounded-xl border ${
        subtleGoldBorder ? 'bg-[#071329]/95 p-1.5' : 'bg-slate-950/95 p-1'
      } flex items-center justify-center overflow-hidden shrink-0 relative`}
      style={{
        borderColor: dimmed
          ? 'rgba(148, 163, 184, 0.42)'
          : subtleGoldBorder
          ? 'rgba(217, 170, 78, 0.32)'
          : `${color}88`,
        boxShadow: dimmed
          ? 'inset 0 0 10px rgba(148, 163, 184, 0.14)'
          : subtleGoldBorder
          ? softGlow
            ? `inset 0 0 12px ${color}26, 0 0 6px ${color}14`
            : `inset 0 0 14px ${color}3d, 0 0 10px ${color}24`
          : `0 0 14px ${color}42, inset 0 0 10px ${color}24`,
      }}
    >
      {subtleGoldBorder && !dimmed && (
        <span
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, ${color}${softGlow ? '22' : '30'} 0%, transparent 72%)`,
          }}
        />
      )}
      {subtleGoldBorder && dimmed && (
        <span
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at center, rgba(148, 163, 184, 0.16) 0%, transparent 72%)',
          }}
        />
      )}
      <CachedImage
        cacheKey={cacheKey}
        candidateUrls={candidateUrls}
        alt={alt}
        loading="eager"
        className={`w-full h-full object-contain relative z-10 ${
          isLuminous ? 'mix-blend-screen scale-110' : ''
        } ${dimmed ? 'opacity-80' : ''}`}
        style={imageFilter ? { filter: imageFilter } : undefined}
        fallbackPlaceholder={
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5"
            fill="none"
            stroke={color}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2" />
          </svg>
        }
      />
    </span>
  );
}

function CrownMicroIcon({ className = 'w-3 h-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18zm1 2h16v1.5H4V20z" />
    </svg>
  );
}

function LockMicroIcon({ className = 'w-3 h-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen,
  onClose,
  playerName,
  statsWon,
  statsCampaignLosses,
  statsColiseumLosses,
  survivalHighScore,
  statsMinionsSummoned,
  campaignsProgress,
  achievements,
  unlockedCampaigns,
  maxPlayerHp,
  playerLevel,
  playerExp,
  forgeMasteryLevel = 1,
  forgeMasteryExp = 0,
  forgeTotalAttempts = 0,
  forgeTotalSuccesses = 0,
  onOpenAchievements,
  FullscreenStatsBackground,
}) => {
  const [activeTab, setActiveTab] = useState<'COMBATE' | 'CAMPANAS' | 'SOBERANO'>('COMBATE');
  const [isSectionModalOpen, setIsSectionModalOpen] = useState<boolean>(false);
  const isSectionModalOpenRef = useRef<boolean>(false);
  isSectionModalOpenRef.current = isSectionModalOpen;

  useEscapeLayer({
    enabled: isOpen && isSectionModalOpen,
    priority: ESCAPE_PRIORITY.MODAL_SUB_OVERLAY,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      isSectionModalOpenRef.current = false;
      setIsSectionModalOpen(false);
    },
  });

  useEscapeLayer({
    enabled: isOpen,
    priority: ESCAPE_PRIORITY.MODAL + 1,
    onEscape: (_e, control) => {
      control.consume();
      gameAudio.playCrispClick();
      isSectionModalOpenRef.current = false;
      setIsSectionModalOpen(false);
      onClose();
    },
  });
  const isCompact = useCompactViewport(460, 640);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  useEffect(() => {
    if (!isOpen) {
      isSectionModalOpenRef.current = false;
      setIsSectionModalOpen(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const BackgroundComponent = FullscreenStatsBackground || DefaultStatsBackground;

  const totalMatches = statsWon + statsCampaignLosses + statsColiseumLosses;
  const winRate = totalMatches > 0 ? Math.round((statsWon / totalMatches) * 100) : 0;
  const completedCampaignsCount = [0, 1, 2, 3].filter((idx) => campaignsProgress[idx]?.completed).length;
  const totalCampaignCrowns = [0, 1, 2, 3].reduce(
    (acc, idx) => acc + (campaignsProgress[idx]?.completionsCount || 0),
    0
  );
  const maxForgeLevel = 12;
  const clampedForgeLevel = Math.min(maxForgeLevel, Math.max(1, forgeMasteryLevel));
  const isAtMaxForgeMastery = clampedForgeLevel >= maxForgeLevel;
  const forgeExpCap = clampedForgeLevel * 100;
  const displayedForgeExp = isAtMaxForgeMastery ? forgeExpCap : Math.min(forgeMasteryExp, forgeExpCap);
  const forgeSuccessBonus = Math.max(0, (clampedForgeLevel - 1) * 5);
  const isForgeUnlocked = unlockedCampaigns.includes(3);
  const visibleAchievements = achievements.filter(
    (a) => !a.requiresCampaign4 || unlockedCampaigns.includes(3)
  );
  const claimedAchievementsCount = visibleAchievements.filter((a) => a.isClaimed).length;
  const unlockedAchievementsCount = visibleAchievements.filter((a) => a.isUnlocked).length;
  const pendingClaimCount = Math.max(0, unlockedAchievementsCount - claimedAchievementsCount);
  const achievementsPct =
    visibleAchievements.length > 0
      ? Math.round((unlockedAchievementsCount / visibleAchievements.length) * 100)
      : 0;
  const topInProgressAchievements = visibleAchievements
    .filter((a) => !a.isUnlocked && typeof a.maxProgress === 'number' && a.maxProgress > 0)
    .sort((a, b) => {
      const aPct = (a.progress || 0) / (a.maxProgress || 1);
      const bPct = (b.progress || 0) / (b.maxProgress || 1);
      if (bPct !== aPct) return bPct - aPct;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 4);

  const getStatsIconCandidates = (fileNames: string[]) => {
    const urls: string[] = [];
    fileNames.forEach((fileBase) => {
      urls.push(
        `${MAIN_CDN_BASE}/${fileBase}.webp`,
        `${MAIN_RAW_BASE}/${fileBase}.webp`
      );
    });
    return urls;
  };

  const statsSections = [
    {
      id: 'COMBATE' as const,
      title: 'BALANCE DE COMBATE',
      sub: `Victorias y Desempeño de ${playerName}`,
      color: '#34d399',
      badge: `${statsWon} Victorias • ${winRate}% Efectividad`,
      desc: 'Consulta tu historial de victorias, efectividad global, invocaciones y derrotas registradas en el reino.',
      iconCandidates: getStatsIconCandidates(['icono_estadisticas']),
    },
    {
      id: 'CAMPANAS' as const,
      title: 'CONQUISTAS Y LOGROS',
      sub: 'Campañas Superadas y Trofeos',
      color: '#fbbf24',
      badge: `${completedCampaignsCount}/4 Campañas • ${unlockedAchievementsCount}/${visibleAchievements.length} Logros (${achievementsPct}%)`,
      desc: 'Revisa tus campañas conquistadas, coronaciones totales y el progreso de tus logros desbloqueados y en curso.',
      iconCandidates: getStatsIconCandidates(['icono_trofeos']),
    },
    {
      id: 'SOBERANO' as const,
      title: 'COLISEO Y SOBERANO',
      sub: isForgeUnlocked
        ? `Rango Nivel ${playerLevel} • ${maxPlayerHp} HP • Forja Nv.${clampedForgeLevel}`
        : `Rango Nivel ${playerLevel} • ${maxPlayerHp} HP`,
      color: '#38bdf8',
      badge: isForgeUnlocked
        ? `Oleada ${survivalHighScore} • Nivel ${playerLevel} • Forja Nv.${clampedForgeLevel}`
        : `Oleada ${survivalHighScore} • Nivel ${playerLevel}`,
      desc: isForgeUnlocked
        ? 'Inspecciona tu récord en el Coliseo Infinito, la salud del Soberano, tu rango de héroe y tu Maestría de Forja.'
        : 'Inspecciona tu récord en el Coliseo Infinito, la salud del Soberano y tu rango de héroe.',
      iconCandidates: getStatsIconCandidates(['icono_ficha_maestra']),
    },
  ];

  const selectedSec = statsSections.find((s) => s.id === activeTab) || statsSections[0];

  const openSectionModal = (tabId: typeof activeTab) => {
    if (isSectionModalOpenRef.current) return;
    isSectionModalOpenRef.current = true;
    gameAudio.playConfirmSelect();
    setActiveTab(tabId);
    setIsSectionModalOpen(true);
  };

  const closeSectionModal = () => {
    isSectionModalOpenRef.current = false;
    setIsSectionModalOpen(false);
  };

  const isGoldOverlay =
    activeTab === 'COMBATE' || activeTab === 'CAMPANAS' || activeTab === 'SOBERANO';
  const statsBackProps = {
    glowRgba: 'rgba(52, 211, 153, 0.55)',
    insetGlowRgba: 'rgba(52, 211, 153, 0.35)',
    hoverTextClass: 'group-hover:text-emerald-300',
  };
  const combatBackProps = {
    variant: 'pill' as const,
    tone: 'gold' as const,
    label: 'VOLVER',
    ariaLabel: 'Volver',
  };
  const combatHeaderBoxStyle: React.CSSProperties = {
    backgroundColor: 'rgba(4, 11, 26, 0.9)',
    boxShadow: '0 0 28px rgba(2, 6, 23, 0.88), 0 0 18px rgba(212, 154, 58, 0.14)',
  };

  return (
    <MenuScreenShell
      positioning="fixed"
      zIndexClass="z-[150]"
      background={<BackgroundComponent />}
    >
      {!isSectionModalOpen && (
        <>
          <MenuHeader
            eyebrow={`ESTADÍSTICAS DE ${playerName.toUpperCase()} • NIVEL ${playerLevel}`}
            eyebrowColorClass="text-emerald-400"
            boxBorderClass="border-emerald-500/50"
            title={selectedSec.title}
            titleColor={selectedSec.color}
            onBack={() => {
              closeSectionModal();
              onClose();
            }}
            backButtonProps={statsBackProps}
          />

          <MenuIconRail
            items={statsSections.map((sec) => ({
              id: sec.id,
              title: sec.title,
              color: sec.color,
              cacheKey: `stats_sec_icon_${sec.id}`,
              candidateUrls: sec.iconCandidates,
            }))}
            activeId={activeTab}
            isCompact={isCompact}
            variant="luminous"
            desktopSizeStyle={{ width: 'clamp(50px, 13vh, 78px)', height: 'clamp(50px, 13vh, 78px)' }}
            gapClassName="gap-3.5 sm:gap-5"
            onSelect={(id, e) => {
              const secId = id as typeof activeTab;
              if (activeTab === secId || e.detail >= 2) {
                openSectionModal(secId);
              } else {
                setActiveTab(secId);
                gameAudio.playCrispClick();
              }
            }}
            onHoverSelect={(id) => {
              setActiveTab(id as typeof activeTab);
              gameAudio.playCrispClick();
            }}
          />

          <MenuFooterInfoPanel
            description={selectedSec.desc}
            badge={selectedSec.badge}
            color={selectedSec.color}
            borderClass="border-emerald-500/40 hover:border-emerald-400"
            onEnter={() => openSectionModal(selectedSec.id)}
          />
        </>
      )}

      {/* SUB-VISTA DETALLADA DE LA SECCIÓN ACTIVA (reutiliza el único fondo de Estadísticas) */}
      <MenuSectionOverlay
        isOpen={isSectionModalOpen}
        zIndexClass="z-[155]"
        onClose={closeSectionModal}
        header={
          <MenuHeader
            eyebrow={`REGISTRO MILITAR • ${playerName.toUpperCase()}`}
            eyebrowColorClass={isGoldOverlay ? 'text-amber-200/80' : 'text-emerald-400'}
            boxBorderClass={isGoldOverlay ? 'border-amber-400/40' : 'border-emerald-500/50'}
            boxStyle={isGoldOverlay ? combatHeaderBoxStyle : undefined}
            extraClassName={isGoldOverlay ? 'mb-3 sm:mb-4' : 'mb-2'}
            title={selectedSec.title}
            titleColor={isGoldOverlay ? '#f0c05a' : selectedSec.color}
            onBack={closeSectionModal}
            backButtonProps={isGoldOverlay ? combatBackProps : statsBackProps}
            stopPropagation
          />
        }
      >
            {/* SECCIÓN 1: BALANCE DE COMBATE */}
            {activeTab === 'COMBATE' && (
              <div className="min-h-full flex flex-col justify-center py-6 sm:py-10 px-1 sm:px-2">
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-4 sm:gap-5 w-full">
                  <div
                    className={`sm:col-span-2 p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90">
                      Victorias Totales
                    </span>
                    <div className="flex items-center gap-3.5 mt-3">
                      <StatEmblem
                        trophyId="ach_alley_first"
                        color="#34d399"
                        alt="Victorias Totales"
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-3xl sm:text-4xl font-black font-mono text-emerald-400 leading-none">
                        {statsWon}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-3.5 pt-2.5 border-t border-amber-500/20">
                      Batallas ganadas en Callejuela, Torneo y Coliseo.
                    </span>
                  </div>

                  <div
                    className={`sm:col-span-2 p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90">
                      Efectividad Global
                    </span>
                    <div className="flex items-center gap-3.5 mt-3">
                      <StatEmblem
                        trophyId="ach_untouchable_king"
                        color="#22d3ee"
                        alt="Efectividad Global"
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-3xl sm:text-4xl font-black font-mono text-cyan-300 leading-none">
                        {winRate}%
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-3.5 pt-2.5 border-t border-amber-500/20">
                      Sobre un total de {totalMatches} combates disputados.
                    </span>
                  </div>

                  <div
                    className={`sm:col-span-2 p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90">
                      Criaturas Invocadas
                    </span>
                    <div className="flex items-center gap-3.5 mt-3">
                      <StatEmblem
                        trophyId="ach_minions_4"
                        color="#c084fc"
                        alt="Criaturas Invocadas"
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-3xl sm:text-4xl font-black font-mono text-purple-300 leading-none">
                        {statsMinionsSummoned}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-3.5 pt-2.5 border-t border-amber-500/20">
                      Total de aliados desplegados en tableros hexagonales.
                    </span>
                  </div>

                  <div
                    className={`sm:col-span-2 sm:col-start-2 p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90">
                      Derrotas en Campaña
                    </span>
                    <div className="flex items-center gap-3.5 mt-3">
                      <StatEmblem
                        trophyId="ach_camp_4"
                        color="#fb7185"
                        alt="Derrotas en Campaña"
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-3xl sm:text-4xl font-black font-mono text-rose-400 leading-none">
                        {statsCampaignLosses}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-3.5 pt-2.5 border-t border-amber-500/20">
                      Cuentan para secretos ocultos del reino.
                    </span>
                  </div>

                  <div
                    className={`sm:col-span-2 sm:col-start-4 p-4 sm:p-5 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90">
                      Derrotas en Coliseo
                    </span>
                    <div className="flex items-center gap-3.5 mt-3">
                      <StatEmblem
                        trophyId="ach_coliseum_first_win"
                        color="#fbbf24"
                        alt="Derrotas en Coliseo"
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-3xl sm:text-4xl font-black font-mono text-amber-400 leading-none">
                        {statsColiseumLosses}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-3.5 pt-2.5 border-t border-amber-500/20">
                      Caídas registradas en el Modo Supervivencia.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* SECCIÓN 2: CONQUISTAS, CAMPAÑAS Y LOGROS */}
            {activeTab === 'CAMPANAS' && (
              <div className="space-y-4 pb-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div
                    className={`p-4 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90 block">
                      Campañas Superadas
                    </span>
                    <div className="flex items-center gap-3 mt-2.5">
                      <StatEmblem
                        trophyId="ach_all_campaigns"
                        color="#fbbf24"
                        alt="Campañas Superadas"
                        sizeClass="w-11 h-11"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-xl sm:text-2xl font-black font-mono text-amber-300 leading-tight">
                        {completedCampaignsCount} / 4 Conquistadas
                      </span>
                    </div>
                  </div>

                  <div
                    className={`p-4 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90 block">
                      Total de Coronaciones
                    </span>
                    <div className="flex items-center gap-3 mt-2.5">
                      <StatEmblem
                        trophyId="ach_tourney_champ"
                        color="#34d399"
                        alt="Total de Coronaciones"
                        sizeClass="w-11 h-11"
                        subtleGoldBorder
                        brighten
                      />
                      <span className="text-xl sm:text-2xl font-black font-mono text-emerald-400 leading-tight">
                        {totalCampaignCrowns} Veces Coronadas
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenAchievements) {
                        gameAudio.playCrispClick();
                        closeSectionModal();
                        onOpenAchievements();
                      }
                    }}
                    disabled={!onOpenAchievements}
                    className={`group p-4 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] text-left transition flex flex-col justify-between ${
                      onOpenAchievements
                        ? 'hover:border-amber-300/75 hover:bg-[#081730]/92 cursor-pointer active:scale-[0.99]'
                        : ''
                    }`}
                  >
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-300/90 flex items-center justify-between gap-2">
                      <span>Logros ({unlockedAchievementsCount} Desbl.)</span>
                      {onOpenAchievements && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#071329]/90 border border-amber-400/40 text-amber-200 group-hover:text-amber-100 group-hover:border-amber-300/80 group-hover:bg-amber-950/35 text-[9.5px] font-mono font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition">
                          VER SALA ▸
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-3 mt-2.5">
                      <StatEmblem
                        iconFile="icono_trofeos"
                        color="#f59e0b"
                        alt="Sala de Logros"
                        sizeClass="w-11 h-11"
                        subtleGoldBorder
                        brighten
                      />
                      <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <span className="text-2xl font-black font-mono text-emerald-400 whitespace-nowrap leading-none">
                          {claimedAchievementsCount} / {visibleAchievements.length}
                        </span>
                        {pendingClaimCount > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/55 text-[10px] font-mono font-bold text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.18)] whitespace-nowrap shrink-0">
                            {pendingClaimCount} por reclamar
                          </span>
                        ) : (
                          <span className="text-[10.5px] font-mono font-bold text-amber-300/90 whitespace-nowrap shrink-0">
                            {achievementsPct}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2 bg-[#071329] rounded-full border border-amber-500/25 overflow-hidden mt-2.5">
                      <div
                        className="h-full bg-gradient-to-r from-[#c48a2b] to-[#f0c05a] rounded-full transition-all duration-300"
                        style={{ width: `${achievementsPct}%` }}
                      />
                    </div>
                  </button>
                </div>

                {topInProgressAchievements.length > 0 && (
                  <div
                    className={`p-4 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)]`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h4 className="text-xs sm:text-sm font-serif font-black text-amber-300 tracking-wide">
                        PRÓXIMOS LOGROS EN PROGRESO
                      </h4>
                      {onOpenAchievements && (
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            closeSectionModal();
                            onOpenAchievements();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#071329]/90 border border-amber-400/40 text-amber-200 hover:text-amber-100 hover:border-amber-300/80 hover:bg-amber-950/35 text-[9.5px] font-mono font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition cursor-pointer"
                        >
                          VER TODOS ▸
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {topInProgressAchievements.map((ach) => {
                        const maxP = ach.maxProgress || 1;
                        const curP = Math.min(maxP, Math.max(0, ach.progress || 0));
                        const pct = Math.round((curP / maxP) * 100);
                        return (
                          <div
                            key={ach.id}
                            className="p-3 rounded-xl bg-[#071329]/85 border border-amber-400/20 flex items-center gap-2.5"
                          >
                            <StatEmblem
                              trophyId={ach.id}
                              color="#f59e0b"
                              alt={ach.name}
                              sizeClass="w-10 h-10"
                              subtleGoldBorder
                              brighten
                            />
                            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-serif font-bold text-xs text-slate-100 truncate">
                                  {ach.name}
                                </span>
                                <span className="text-[10px] font-mono font-bold text-amber-300 shrink-0">
                                  {curP} / {maxP} ({pct}%)
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-[#040b1a] rounded-full border border-amber-500/20 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-[#c48a2b] to-[#f0c05a] rounded-full transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div
                  className={`p-4 rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)]`}
                >
                  <h4 className="text-xs sm:text-sm font-serif font-black text-amber-300 tracking-wide mb-3">
                    ESTADO POR CAMPAÑA DEL REINO
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {CAMPAIGN_LABELS.map((camp) => {
                      const prog = campaignsProgress[camp.idx];
                      const isUnlocked = unlockedCampaigns.includes(camp.idx);
                      const isCompleted = Boolean(prog?.completed);
                      const completions = prog?.completionsCount || 0;

                      return (
                        <div
                          key={camp.idx}
                          className="p-3 rounded-xl bg-[#071329]/85 border border-amber-400/20 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StatEmblem
                              trophyId={camp.trophyId}
                              color={camp.color}
                              alt={camp.name}
                              sizeClass="w-10 h-10"
                              dimmed={!isUnlocked}
                              subtleGoldBorder
                              brighten
                            />
                            <div className="min-w-0">
                              <span className="text-[10px] font-mono text-slate-300/85 block">
                                Campaña {camp.idx + 1}
                              </span>
                              <span
                                className="font-serif font-bold text-xs sm:text-sm block truncate"
                                style={{ color: camp.color }}
                              >
                                {camp.name}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-full border shrink-0 inline-flex items-center gap-1.5 ${
                              isCompleted
                                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
                                : isUnlocked
                                ? 'bg-amber-950/70 text-amber-200 border-amber-400/45'
                                : 'bg-[#0a1426]/95 text-slate-200/90 border-slate-500/55'
                            }`}
                          >
                            {isCompleted ? (
                              <>
                                <CrownMicroIcon className="w-3 h-3 text-amber-300" />
                                <span>{completions}x</span>
                              </>
                            ) : isUnlocked ? (
                              'En Curso'
                            ) : (
                              <>
                                <LockMicroIcon className="w-3 h-3 text-amber-200/80" />
                                <span>Sellada</span>
                              </>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SECCIÓN 3: COLISEO Y SOBERANO */}
            {activeTab === 'SOBERANO' && (
              <div className="min-h-full flex flex-col justify-center py-6 sm:py-10 px-1 sm:px-2">
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${
                    isForgeUnlocked ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                  } gap-4 sm:gap-5 w-full`}
                >
                  <div
                    className={`p-5 sm:p-6 min-h-[168px] sm:min-h-[188px] rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10.5px] font-mono uppercase tracking-widest text-slate-300/90">
                      Récord en Coliseo
                    </span>
                    <div className="flex items-center gap-4 mt-4">
                      <StatEmblem
                        trophyId="ach_coliseum_wave_10"
                        color="#e8b84b"
                        alt="Récord en Coliseo"
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                        subtleGoldBorder
                        softGlow
                        extraCrisp
                      />
                      <span className="text-2xl sm:text-3xl font-black font-mono text-amber-300 leading-tight">
                        Oleada {survivalHighScore}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-4 pt-3 border-t border-amber-500/20 leading-snug">
                      Máxima oleada superada en el Coliseo Infinito.
                    </span>
                  </div>

                  <div
                    className={`p-5 sm:p-6 min-h-[168px] sm:min-h-[188px] rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10.5px] font-mono uppercase tracking-widest text-slate-300/90">
                      Salud Máxima del Soberano
                    </span>
                    <div className="flex items-center gap-4 mt-4">
                      <StatEmblem
                        haloHex="#ef4444"
                        color="#f08080"
                        alt="Salud Máxima del Soberano"
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                        subtleGoldBorder
                        softGlow
                        extraCrisp
                      />
                      <span className="text-2xl sm:text-3xl font-black font-mono text-rose-300 leading-tight">
                        {maxPlayerHp} HP
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-4 pt-3 border-t border-amber-500/20 leading-snug">
                      Vitalidad base permanente de tu Rey Soberano.
                    </span>
                  </div>

                  <div
                    className={`p-5 sm:p-6 min-h-[168px] sm:min-h-[188px] rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                  >
                    <span className="text-[10.5px] font-mono uppercase tracking-widest text-slate-300/90">
                      Nivel de Rango del Héroe
                    </span>
                    <div className="flex items-center gap-4 mt-4">
                      <StatEmblem
                        iconFile="icono_ficha_maestra"
                        color="#7dd3fc"
                        alt="Nivel de Rango del Héroe"
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                        subtleGoldBorder
                        softGlow
                        extraCrisp
                      />
                      <span className="text-2xl sm:text-3xl font-black font-mono text-sky-300 leading-tight">
                        Nivel {playerLevel}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-300 font-sans mt-4 pt-3 border-t border-amber-500/20 leading-snug">
                      Experiencia acumulada: {playerExp} EXP.
                    </span>
                  </div>

                  {isForgeUnlocked && (
                    <div
                      className={`p-5 sm:p-6 min-h-[168px] sm:min-h-[188px] rounded-2xl bg-[#040b1a]/88 border border-amber-400/35 ${blurMd} shadow-[0_12px_32px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex flex-col justify-between`}
                    >
                      <span className="text-[10.5px] font-mono uppercase tracking-widest text-slate-300/90">
                        Nivel de Maestría de Forja
                      </span>
                      <div className="flex items-center gap-4 mt-4">
                        <StatEmblem
                          trophyId="ach_forge_first_die"
                          color="#c084fc"
                          alt="Nivel de Maestría de Forja"
                          sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                          subtleGoldBorder
                          softGlow
                          extraCrisp
                        />
                        <span className="text-2xl sm:text-3xl font-black font-mono text-purple-300 leading-tight">
                          Nivel {clampedForgeLevel}/{maxForgeLevel}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-slate-300 font-sans mt-4 pt-3 border-t border-amber-500/20 leading-snug">
                        {`EXP: ${displayedForgeExp}/${forgeExpCap} • +${forgeSuccessBonus}% éxito (${forgeTotalSuccesses}/${forgeTotalAttempts} forjas).`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
      </MenuSectionOverlay>
    </MenuScreenShell>
  );
};

export default StatsModal;
