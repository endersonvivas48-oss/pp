import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Game from './Game';
import { useIsMobile, isAndroidDevice } from './utils';
import { getHexDistance, HEX_MAP } from './hexGrid';
import {
  BattleHud,
  getCombatUnitPortraitCacheKey,
  getCombatUnitPortraitUrls,
} from './BattleHud';
import { CombatDecisionModals, BankedCrestModalData, CombatSpellItem, LimitModalData, SpellConfirmModalData } from './CombatDecisionModals';
import { CachedImage } from './CachedImage';
import {
  BankedCrestItem,
  FloatingText,
  Orb,
  RolledDieResult,
  SpecialHexRune,
  SpellVFX,
  UnitData,
} from './types';
import { BattleToast, CombatLogEntry, useBattleToast } from './BattleFeedbackContext';
import {
  CombatUiProvider,
  resolveLiveHoveredUnit,
  useCombatCameraState,
  useCombatHoverActions,
  useCombatHoverState,
  useCombatHudDrawer,
  useCombatHudLayout,
} from './CombatUiContext';
import { useCombatTransientFxActions } from './CombatTransientFxContext';
import { HouseTutorialLesson } from './houseTutorialsData';
import { CATALOG_GRIMOIRE_SPELLS } from './gameCatalogData';
import {
  calculateAttackDamagePreview,
  getUnitActiveStatusEffects,
} from './tacticalCombatFormulas';
import { resolveSovereignPassiveStats } from './sovereignPassives';
import { getHaloCandidateUrls } from './masterImageMap';
import { getTrophyBadgeCandidateUrls } from './trophyImageMap';
import { getCachedVerifiedUrl } from './imageOptimizer';
import { OrbEffectBadges, getOrbGameplayEffects } from './orbEffectsDisplay';
import {
  GOLD_BOX_SOLID_STYLE,
  GOLD_EYEBROW_COLOR,
  GOLD_PANEL_INNER_STYLE,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
} from './themeTokens';
import { getOrbElementBadgeCss } from './gameVisualStyles';
import {
  BoltIcon,
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  CrownIcon,
  FlameIcon,
  MoonIcon,
  OrbGemIcon,
  SearchIcon,
  ShieldEmblemIcon,
  SkullIcon,
  SnowflakeIcon,
  SparklesIcon,
  StatusEffectVectorIcon,
  SwordIcon,
} from './UiIcons';
import type { EmergentGladiatorBark } from './useCombatResolution';

const Combat3DCanvasBridge = React.memo(function Combat3DCanvasBridge({
  units,
  selectedUnitId,
  perspectiveOwner,
  jugadorActivo,
  activeSpellId,
  cellMov,
  cellAtq,
  cellInv,
  rollingDiceAnimation,
  floatingTexts,
  spellVFXList,
  specialRunes,
  resultadoDados,
  cityTimeOfDay,
  currentOpponentId,
  invocacionPendiente,
  isCombatLoadingActive,
  isGameMenuOpen,
  isHowToPlayOpen,
  isOverlayBlockingHud,
  gameStateStatus,
  onTileClick,
  onUnitClick,
  onExitToHub,
}: {
  units: UnitData[];
  selectedUnitId: string | null;
  perspectiveOwner: 1 | 2;
  jugadorActivo: 1 | 2;
  activeSpellId: string | null;
  cellMov: number[];
  cellAtq: number[];
  cellInv: number[];
  rollingDiceAnimation: boolean;
  floatingTexts?: FloatingText[];
  spellVFXList?: SpellVFX[];
  specialRunes: SpecialHexRune[];
  resultadoDados: RolledDieResult[];
  cityTimeOfDay: 0 | 1 | 2;
  currentOpponentId: string;
  invocacionPendiente: boolean;
  isCombatLoadingActive: boolean;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  isOverlayBlockingHud: boolean;
  gameStateStatus: string;
  onTileClick: (hexId: number) => void;
  onUnitClick: (unit: UnitData) => void;
  onExitToHub?: () => void;
}) {
  const { battleCameraMode, boardRotation, manualHideHealthBars, creatureMode } =
    useCombatCameraState();
  const { hoveredUnit } = useCombatHoverState();
  const hoverActions = useCombatHoverActions();
  const { activeHudDrawer } = useCombatHudDrawer();
  const { fxStore } = useCombatTransientFxActions();
  const isMobile = useIsMobile();
  const liveHoveredUnit = useMemo(
    () => resolveLiveHoveredUnit(hoveredUnit, units),
    [hoveredUnit, units]
  );

  const selectedUnit = useMemo(
    () => (selectedUnitId ? units.find((u) => u.id === selectedUnitId) ?? null : null),
    [selectedUnitId, units]
  );

  const handleArenaTileClick = useCallback(
    (hexId: number) => {
      hoverActions?.setHoveredUnit(null);
      if (!specialRunes.some((r) => r.hexId === hexId)) {
        hoverActions?.setHoveredSpecialRune(null);
      }
      onTileClick(hexId);
    },
    [hoverActions, specialRunes, onTileClick]
  );

  const handleArenaUnitClick = useCallback(
    (unit: UnitData) => {
      const isAttackingTarget = Boolean(
        selectedUnit && unit.dueño !== 1 && cellAtq.includes(unit.posicion)
      );
      const isSelectingReadyAlly = Boolean(
        !invocacionPendiente &&
          unit.dueño === 1 &&
          !unit.yaSeMovio &&
          !unit.isFrozen &&
          unit.id !== selectedUnitId
      );

      onUnitClick(unit);

      if (
        invocacionPendiente ||
        activeHudDrawer === 'spell_aim' ||
        isAttackingTarget ||
        isSelectingReadyAlly
      ) {
        hoverActions?.setHoveredUnit(null);
        return;
      }

      const isTouchEnv =
        isMobile ||
        (typeof window !== 'undefined' &&
          ('ontouchstart' in window || navigator.maxTouchPoints > 0));
      if (isTouchEnv) {
        if (unit.id === selectedUnitId) {
          hoverActions?.setHoveredUnit(null);
        } else {
          hoverActions?.setHoveredUnit((prev) => (prev?.id === unit.id ? null : unit));
        }
      }
    },
    [
      selectedUnit,
      cellAtq,
      invocacionPendiente,
      activeHudDrawer,
      selectedUnitId,
      onUnitClick,
      isMobile,
      hoverActions,
    ]
  );

  const handleTileHover = useCallback(
    (rune: SpecialHexRune | null) => {
      hoverActions?.setHoveredSpecialRune(rune);
    },
    [hoverActions]
  );

  const handleUnitHover = useCallback(
    (unit: UnitData | null) => {
      hoverActions?.setHoveredUnit(unit);
    },
    [hoverActions]
  );

  const weatherModifierName =
    cityTimeOfDay === 1
      ? 'Atardecer de Brasas Ígneas'
      : cityTimeOfDay === 2
      ? 'Noche Mística y Velo Lunar'
      : 'Sol del Alba Sagrada';

  const weatherModifierDesc =
    cityTimeOfDay === 1
      ? '+1 Daño adicional a criaturas con Orbe de Fuego / Magma'
      : cityTimeOfDay === 2
      ? '+1 Daño con Orbe Oscuro / Hielo y +1 Curación en Robo de Vida'
      : 'Combate en equilibrio bajo la luz del día (sin bonos elementales)';

  return (
    <Game
      units={units}
      selectedUnitId={selectedUnitId}
      cellMov={cellMov}
      cellAtq={cellAtq}
      cellInv={cellInv}
      rollingDice={rollingDiceAnimation}
      transientFxStore={fxStore}
      floatingTexts={floatingTexts}
      spellVFXList={spellVFXList}
      specialRunes={specialRunes}
      hoveredEnemyUnit={
        liveHoveredUnit && liveHoveredUnit.dueño !== perspectiveOwner ? liveHoveredUnit : null
      }
      hoveredUnit={liveHoveredUnit}
      activeSpellId={activeSpellId}
      jugadorActivo={jugadorActivo}
      rolledDiceResults={resultadoDados}
      cameraMode={battleCameraMode}
      boardRotation={boardRotation}
      currentOpponentId={currentOpponentId}
      timeOfDay={cityTimeOfDay}
      weatherModifierName={weatherModifierName}
      weatherModifierDesc={weatherModifierDesc}
      creatureMode={creatureMode}
      hideHealthBars={
        manualHideHealthBars ||
        Boolean(invocacionPendiente) ||
        isCombatLoadingActive ||
        isGameMenuOpen ||
        isHowToPlayOpen ||
        isOverlayBlockingHud ||
        gameStateStatus === 'VICTORY' ||
        gameStateStatus === 'GAME_OVER'
      }
      hideCreatureBadges={
        Boolean(invocacionPendiente) ||
        isCombatLoadingActive ||
        isGameMenuOpen ||
        isHowToPlayOpen ||
        isOverlayBlockingHud ||
        gameStateStatus === 'VICTORY' ||
        gameStateStatus === 'GAME_OVER'
      }
      hideWeatherBanner={
        Boolean(invocacionPendiente) ||
        isCombatLoadingActive ||
        isGameMenuOpen ||
        isHowToPlayOpen ||
        isOverlayBlockingHud ||
        gameStateStatus === 'VICTORY' ||
        gameStateStatus === 'GAME_OVER'
      }
      onTileClick={handleArenaTileClick}
      onTileHover={handleTileHover}
      onUnitClick={handleArenaUnitClick}
      onUnitHover={handleUnitHover}
      onExitToHub={onExitToHub}
      isPaused={isGameMenuOpen || isHowToPlayOpen || isCombatLoadingActive}
    />
  );
});

const CombatHoverHudColumn = React.memo(function CombatHoverHudColumn({
  units,
  specialRunes,
  selectedUnit,
  perspectiveOwner,
  jugadorActivo,
  cellAtq,
  invocacionPendiente,
  nivelPendiente,
  isOverlayBlockingHud,
  cityTimeOfDay,
  currentOpponentId,
}: {
  units: UnitData[];
  specialRunes: SpecialHexRune[];
  selectedUnit: UnitData | null;
  perspectiveOwner: 1 | 2;
  jugadorActivo: 1 | 2;
  cellAtq: number[];
  invocacionPendiente: boolean;
  nivelPendiente: number;
  isOverlayBlockingHud: boolean;
  cityTimeOfDay: 0 | 1 | 2;
  currentOpponentId: string;
}) {
  const { hoveredUnit } = useCombatHoverState();
  const hoverActions = useCombatHoverActions();
  const { activeHudDrawer } = useCombatHudDrawer();
  const isSpellAiming = activeHudDrawer === 'spell_aim';
  const playerPartyCount = useMemo(
    () => units.filter((u) => u.dueño === 1).length,
    [units]
  );
  const hudLayout = useCombatHudLayout(playerPartyCount);

  const liveHoveredUnit = useMemo(
    () => resolveLiveHoveredUnit(hoveredUnit, units),
    [hoveredUnit, units]
  );
  const inspectedUnit = isSpellAiming ? null : liveHoveredUnit;
  const candidateUrls = useMemo(
    () => (inspectedUnit ? getCombatUnitPortraitUrls(inspectedUnit, currentOpponentId) : []),
    [inspectedUnit, currentOpponentId]
  );

  const canBeAttacked = useMemo(
    () =>
      Boolean(
        inspectedUnit &&
          inspectedUnit.dueño !== perspectiveOwner &&
          selectedUnit &&
          jugadorActivo === perspectiveOwner &&
          !selectedUnit.yaSeMovio &&
          !selectedUnit.isFrozen &&
          cellAtq.includes(inspectedUnit.posicion)
      ),
    [inspectedUnit, perspectiveOwner, selectedUnit, jugadorActivo, cellAtq]
  );

  const attackPreview = useMemo(() => {
    if (!canBeAttacked || !selectedUnit || !inspectedUnit) return null;
    return calculateAttackDamagePreview(selectedUnit, inspectedUnit, cityTimeOfDay, 0, units);
  }, [canBeAttacked, selectedUnit, inspectedUnit, cityTimeOfDay, units]);

  const sovPassives = useMemo(() => {
    if (!inspectedUnit || !inspectedUnit.esMaestra) return null;
    return resolveSovereignPassiveStats(
      inspectedUnit.masterTitle,
      inspectedUnit.haloColor,
      inspectedUnit.nivel || 1
    );
  }, [inspectedUnit]);

  const inspectedUnitOrbs = useMemo(
    () => (inspectedUnit ? inspectedUnit.equippedOrbs || inspectedUnit.orbs || [] : []),
    [inspectedUnit]
  );

  const inspectedUnitEffects = useMemo(
    () =>
      inspectedUnit
        ? getUnitActiveStatusEffects(inspectedUnit, units, specialRunes, cityTimeOfDay)
        : [],
    [inspectedUnit, units, specialRunes, cityTimeOfDay]
  );

  return (
    <div
      className="absolute z-30 pointer-events-none flex flex-col items-end gap-1.5"
      style={{
        top: hudLayout.topSafePx,
        right: hudLayout.inspectRightPx,
        bottom: hudLayout.bottomBarHeight + 8,
        width: hudLayout.inspectWidth,
      }}
    >
      {/* AVISO PERMANENTE COMPACTO DURANTE INVOCACIÓN ACTIVA */}
      {invocacionPendiente && (
        <div className="w-full pointer-events-auto animate-fadeIn shrink-0">
          <div
            className={`${hudLayout.isCompactHud ? 'p-1.5 rounded-xl' : 'p-2.5 rounded-2xl'} border ${
              isAndroidDevice() ? '' : 'backdrop-blur-md'
            } flex flex-col gap-0.5 sm:gap-1 text-left`}
            style={GOLD_BOX_SOLID_STYLE}
          >
            <div className="flex items-center gap-1.5">
              <SparklesIcon className="w-3.5 h-3.5 text-[#f0c05a]" />
              <span
                className="font-serif font-black text-[9.5px] sm:text-[11px] uppercase tracking-wider"
                style={{ color: GOLD_TITLE_COLOR }}
              >
                {nivelPendiente === 7 ? 'INVOCANDO TITÁN' : `INVOCANDO NIVEL ${nivelPendiente}`}
              </span>
            </div>
            <p className="text-[9px] sm:text-[10.5px] text-[#f0e6d2] font-sans leading-snug">
              Toca una <strong className="text-[#f0c05a]">casilla dorada</strong> junto a tu Soberano
              para colocar{' '}
              {nivelPendiente === 7
                ? 'tu Titán Ascendido.'
                : nivelPendiente > 0
                ? `tu criatura de Nivel ${nivelPendiente}.`
                : 'tu criatura.'}
            </p>
          </div>
        </div>
      )}

      {/* BOTÓN COMPACTO PARA INSPECCIONAR LA UNIDAD SELECCIONADA EN MÓVIL */}
      {selectedUnit && !inspectedUnit && !invocacionPendiente && !isSpellAiming && !isOverlayBlockingHud && (
        <button
          type="button"
          onClick={() => hoverActions?.setHoveredUnit(selectedUnit)}
          className={`pointer-events-auto px-2.5 py-1 rounded-xl border text-[9.5px] sm:text-[10px] font-serif font-bold flex items-center gap-1.5 transition max-w-full shrink-0 ${GOLD_SECONDARY_BTN_CLASS} ${
            isAndroidDevice() ? '' : 'backdrop-blur-md'
          }`}
        >
          <SearchIcon className="w-3 h-3 text-[#f0c05a]" />
          <span className="truncate">{selectedUnit.nombre}</span>
        </button>
      )}

      {/* INSPECCIÓN DE UNIDAD SELECCIONADA / HOVER */}
      {inspectedUnit && !invocacionPendiente && (
        <div
          className={`w-full max-h-full border rounded-2xl ${
            hudLayout.isCompactHud ? 'p-2' : 'p-2.5 sm:p-3'
          } pointer-events-auto flex flex-col animate-fadeIn min-h-0 ${
            isAndroidDevice() ? '' : 'backdrop-blur-md'
          }`}
          style={{
            ...GOLD_BOX_SOLID_STYLE,
            borderColor: 'rgba(217, 168, 72, 0.45)',
          }}
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#d9a848]/30 pb-1.5 mb-2 shrink-0">
            <div className="flex items-start gap-1.5 min-w-0 flex-1">
              <span className="mt-[2px] text-[#f0c05a] shrink-0">
                {inspectedUnit.esMaestra ? (
                  <CrownIcon className="w-3.5 h-3.5" />
                ) : inspectedUnit.esAscendido ? (
                  <BoltIcon className="w-3.5 h-3.5" />
                ) : (
                  <ShieldEmblemIcon className="w-3.5 h-3.5" />
                )}
              </span>
              <span
                className="font-serif font-black text-[10.5px] sm:text-[11.5px] leading-snug tracking-wide uppercase break-words min-w-0"
                style={{ color: GOLD_TITLE_COLOR }}
              >
                {inspectedUnit.nombre}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`text-[8px] px-1.5 py-0.5 rounded-md font-serif font-bold border leading-none whitespace-nowrap ${
                  inspectedUnit.dueño === 1
                    ? 'bg-[#0a101e]/92 text-[#f0e6ce] border-[#d9a848]/50'
                    : 'bg-[#2c1115]/92 text-[#e8c6c9] border-[#8c3d46]/65'
                }`}
              >
                {inspectedUnit.dueño === 1 ? 'Aliado' : 'Rival'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  hoverActions?.setHoveredUnit(null);
                }}
                className={`w-5 h-5 rounded-md border flex items-center justify-center transition shrink-0 ${GOLD_SECONDARY_BTN_CLASS}`}
                aria-label="Cerrar ficha"
              >
                <CloseIcon className="w-2.5 h-2.5 text-[#f3e6c8]" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto pr-0.5 space-y-1.5 flex-1 min-h-0 touch-auto text-left [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {attackPreview && (
              <div
                className="p-1.5 rounded-xl border text-center shadow-md"
                style={{
                  backgroundColor: 'rgba(42, 16, 22, 0.92)',
                  borderColor: 'rgba(163, 90, 96, 0.65)',
                }}
              >
                <span className="inline-flex items-center justify-center gap-1 text-[8px] font-serif font-black text-[#f0c8cb] uppercase tracking-wider">
                  <SwordIcon className="w-3 h-3 text-[#e8a8ad]" />
                  <span>Previsualización de Ataque</span>
                </span>
                <span className="text-[9.5px] font-bold text-[#f3ecdc] flex flex-wrap items-center justify-center gap-1 mt-0.5">
                  <span>Daño:</span>
                  <strong className="text-[#f0c05a]">
                    -{attackPreview.totalEstimatedDamage} HP
                  </strong>
                  {attackPreview.shieldNote && (
                    <span className="text-[8px] text-[#e8d6ae]">{attackPreview.shieldNote}</span>
                  )}
                  {(attackPreview.fireResidualDmg > 0 || attackPreview.poisonDmg > 0) && (
                    <span className="text-[7.5px] text-[#e6b89a] inline-flex items-center gap-0.5">
                      ({attackPreview.effectiveDmg}
                      {attackPreview.fireResidualDmg ? (
                        <span className="inline-flex items-center gap-0.5">
                          +{attackPreview.fireResidualDmg}
                          <FlameIcon className="w-2.5 h-2.5 text-[#f0c05a]" />
                        </span>
                      ) : null}
                      {attackPreview.poisonDmg ? (
                        <span className="inline-flex items-center gap-0.5">
                          +{attackPreview.poisonDmg}
                          <SkullIcon className="w-2.5 h-2.5 text-[#d8ccb4]" />
                        </span>
                      ) : null}
                      )
                    </span>
                  )}
                </span>
                <div className="text-[8px] text-[#e2d6be] flex items-center justify-center gap-1 mt-0.5">
                  <span>Vida restante:</span>
                  <strong
                    className={`inline-flex items-center gap-0.5 ${
                      attackPreview.willFall
                        ? 'text-[#e89ea2]'
                        : attackPreview.resurrectionKind
                        ? 'text-[#f0c05a]'
                        : 'text-[#d8ccb4]'
                    }`}
                  >
                    {attackPreview.resurrectionKind === 'PHOENIX' ? (
                      <>
                        <span>10 HP (RENACERÁ)</span>
                        <FlameIcon className="w-2.5 h-2.5 text-[#f0c05a]" />
                      </>
                    ) : attackPreview.resurrectionKind === 'SHADOW_ORB' ? (
                      <>
                        <span>1 HP (RENACERÁ)</span>
                        <MoonIcon className="w-2.5 h-2.5 text-[#e8d6ae]" />
                      </>
                    ) : (
                      <>
                        <span>
                          {attackPreview.remainingHp} HP {attackPreview.willFall ? '(CAERÁ)' : ''}
                        </span>
                        {attackPreview.willFall && (
                          <SkullIcon className="w-2.5 h-2.5 text-[#e89ea2]" />
                        )}
                      </>
                    )}
                  </strong>
                </div>
              </div>
            )}

            <div
              className="flex w-full rounded-xl overflow-hidden border relative items-center justify-center p-1 shrink-0"
              style={{
                height: hudLayout.inspectImgHeight,
                backgroundColor: 'rgba(6, 12, 24, 0.9)',
                borderColor: 'rgba(217, 168, 72, 0.45)',
              }}
            >
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  background: `radial-gradient(circle, ${
                    inspectedUnit.dueño === 1 ? '#d9a848' : '#a35a68'
                  } 0%, transparent 72%)`,
                }}
              />
              <CachedImage
                cacheKey={getCombatUnitPortraitCacheKey(inspectedUnit, currentOpponentId)}
                candidateUrls={candidateUrls}
                alt={inspectedUnit.nombre}
                className="w-full h-full object-contain object-center filter brightness-95 z-10 drop-shadow"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 text-center text-xs shrink-0">
              <div className="p-1 rounded-lg border" style={GOLD_PANEL_INNER_STYLE}>
                <div className="text-[8px] font-serif text-[#d8ccb4]">Vida</div>
                <div className="font-mono font-black text-[#f3ecdc] text-[10px]">
                  {inspectedUnit.hpActual}/{inspectedUnit.hpMax}
                </div>
              </div>
              <div className="p-1 rounded-lg border" style={GOLD_PANEL_INNER_STYLE}>
                <div className="text-[8px] font-serif text-[#d8ccb4]">Ataque</div>
                <div className="font-mono font-black text-[#df9a9e] text-[10px]">
                  {inspectedUnit.daño} ATK
                </div>
              </div>
              <div className="p-1 rounded-lg border" style={GOLD_PANEL_INNER_STYLE}>
                <div className="text-[8px] font-serif text-[#d8ccb4]">Nivel</div>
                <div
                  className="font-mono font-black text-[10px]"
                  style={{ color: GOLD_TITLE_COLOR }}
                >
                  {inspectedUnit.esMaestra
                    ? `Rey Nv.${inspectedUnit.nivel}`
                    : `Nv.${inspectedUnit.nivel}`}
                </div>
              </div>
            </div>

            <div
              className="p-1.5 rounded-xl border space-y-1 shrink-0"
              style={{
                ...GOLD_PANEL_INNER_STYLE,
                borderColor: inspectedUnitEffects.some((ef) => ef.tone === 'negative')
                  ? 'rgba(163, 90, 96, 0.55)'
                  : GOLD_PANEL_INNER_STYLE.borderColor,
              }}
            >
              <div className="flex items-center justify-between gap-1 text-[8px] font-mono font-bold border-b border-[#d9a848]/20 pb-0.5">
                <span
                  className="inline-flex items-center gap-1 uppercase tracking-wider"
                  style={{ color: GOLD_TITLE_COLOR }}
                >
                  <SparklesIcon className="w-3 h-3 text-[#f0c05a]" />
                  <span>EFECTOS ACTIVOS</span>
                </span>
                <span className="text-[#e8d6ae]">{inspectedUnitEffects.length}</span>
              </div>
              {inspectedUnitEffects.length === 0 ? (
                <p className="text-[8.5px] text-[#d8ccb4]/85 font-sans leading-tight">
                  Sin efectos activos.
                </p>
              ) : (
                <div className="space-y-1">
                  {inspectedUnitEffects.map((ef) => (
                    <div
                      key={ef.id}
                      className={`px-1.5 py-1 rounded-lg border text-[8.5px] leading-snug ${
                        ef.tone === 'negative'
                          ? 'bg-[#2c1115]/75 border-[#8c3d46]/55 text-[#f0c8cb]'
                          : 'bg-[#0a101e]/85 border-[#d9a848]/30 text-[#f3ecdc]'
                      }`}
                    >
                      <div className="font-serif font-bold flex items-center gap-1.5 min-w-0">
                        <StatusEffectVectorIcon
                          effectId={ef.id}
                          className={`w-3 h-3 ${
                            ef.tone === 'negative' ? 'text-[#e8a8ad]' : 'text-[#f0c05a]'
                          }`}
                        />
                        <span className="break-words min-w-0">{ef.label}</span>
                      </div>
                      <p className="text-[7.5px] text-[#dfd2b8]/95 font-sans leading-snug mt-0.5">
                        {ef.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {sovPassives && (
              <div
                className="p-1.5 rounded-xl border space-y-1 shrink-0"
                style={GOLD_PANEL_INNER_STYLE}
              >
                <div className="flex items-center justify-between gap-1 text-[8px] font-mono font-bold border-b border-[#d9a848]/20 pb-0.5">
                  <span
                    className="inline-flex items-center gap-1 uppercase tracking-wider"
                    style={{ color: GOLD_TITLE_COLOR }}
                  >
                    <CrownIcon className="w-3 h-3 text-[#f0c05a]" />
                    <span>TÍTULO Y AUREOLA</span>
                  </span>
                  <span style={{ color: GOLD_EYEBROW_COLOR }}>
                    Rango{' '}
                    {sovPassives.rankTier === 3 ? 'III' : sovPassives.rankTier === 2 ? 'II' : 'I'}
                  </span>
                </div>
                {!sovPassives.titleDef && !sovPassives.haloDef ? (
                  <p className="text-[8.5px] text-[#d8ccb4]/85 font-sans leading-tight">
                    Sin título ni aureola activos.
                  </p>
                ) : (
                  <>
                    {sovPassives.titleDef && (() => {
                      const titleTrophyId = sovPassives.titleDef.badgeTrophyId;
                      const titleBadgeCacheKey = `trophy_${titleTrophyId}`;
                      const rawTitleUrls = getTrophyBadgeCandidateUrls(titleTrophyId);
                      const cachedTitleUrl = getCachedVerifiedUrl(titleBadgeCacheKey);
                      const titleBadgeCandidates = cachedTitleUrl
                        ? [cachedTitleUrl, ...rawTitleUrls.filter((u) => u !== cachedTitleUrl)]
                        : rawTitleUrls;
                      return (
                        <div className="text-[8.5px] leading-snug">
                          <span className="font-serif font-bold flex items-center gap-1.5 text-[#f3ecdc] min-w-0">
                            <span
                              className="w-4 h-4 rounded-md overflow-hidden bg-[#050b18]/95 border inline-flex items-center justify-center shrink-0 p-[1px]"
                              style={{ borderColor: 'rgba(217, 168, 72, 0.5)' }}
                            >
                              <CachedImage
                                cacheKey={titleBadgeCacheKey}
                                candidateUrls={titleBadgeCandidates}
                                alt={sovPassives.titleDef.name}
                                loading="eager"
                                className="w-full h-full object-contain filter brightness-105 contrast-110"
                                fallbackPlaceholder={
                                  <CrownIcon className="w-3 h-3 text-[#f0c05a]" />
                                }
                              />
                            </span>
                            <span className="break-words min-w-0">{sovPassives.titleDef.name}</span>
                          </span>
                          <span className="text-[#e8d6ae] font-mono text-[8px] block mt-0.5 leading-snug">
                            {sovPassives.titleSummaryLines.join(' • ')}
                          </span>
                        </div>
                      );
                    })()}
                    {sovPassives.haloDef && (() => {
                      const haloHexKey = sovPassives.haloDef.hex.toLowerCase();
                      const rawHaloUrls = getHaloCandidateUrls(haloHexKey);
                      const cachedHaloUrl = getCachedVerifiedUrl(`halo_${haloHexKey}`);
                      const haloCandidates = cachedHaloUrl
                        ? [cachedHaloUrl, ...rawHaloUrls.filter((u) => u !== cachedHaloUrl)]
                        : rawHaloUrls;
                      return (
                        <div className="text-[8.5px] leading-snug pt-1 border-t border-[#d9a848]/20">
                          <span className="font-serif font-bold flex items-center gap-1.5 text-[#f3ecdc] min-w-0">
                            <span
                              className="w-4 h-4 rounded-md overflow-hidden bg-[#050b18]/95 border inline-flex items-center justify-center shrink-0"
                              style={{ borderColor: 'rgba(217, 168, 72, 0.5)' }}
                            >
                              <CachedImage
                                cacheKey={`halo_${haloHexKey}`}
                                candidateUrls={haloCandidates}
                                alt={sovPassives.haloDef.label}
                                loading="eager"
                                className="w-full h-full object-contain mix-blend-screen scale-110"
                                style={{ filter: `drop-shadow(0 0 4px ${sovPassives.haloDef.hex})` }}
                                fallbackPlaceholder={
                                  <span
                                    className="w-2 h-2 rounded-full inline-block shrink-0"
                                    style={{ backgroundColor: sovPassives.haloDef.hex }}
                                  />
                                }
                              />
                            </span>
                            <span className="break-words min-w-0">{sovPassives.haloDef.label}</span>
                          </span>
                          <span className="text-[#e8d6ae] font-mono text-[8px] block mt-0.5 leading-snug">
                            {sovPassives.haloSummaryLines.join(' • ')}
                          </span>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {inspectedUnitOrbs.length > 0 && (
              <div
                className="p-1.5 rounded-xl border space-y-1.5 shrink-0"
                style={GOLD_PANEL_INNER_STYLE}
              >
                <div className="flex items-center justify-between text-[8px] font-mono font-bold border-b border-[#d9a848]/20 pb-0.5">
                  <span
                    className="inline-flex items-center gap-1 uppercase tracking-wider"
                    style={{ color: GOLD_TITLE_COLOR }}
                  >
                    <OrbGemIcon className="w-3 h-3 text-[#f0c05a]" />
                    <span>ORBES ACTIVOS</span>
                  </span>
                  <span className="text-[#e8d6ae]">{inspectedUnitOrbs.length}</span>
                </div>
                {inspectedUnitOrbs.map((orb, idx) => {
                  const effectsInfo = getOrbGameplayEffects(orb);
                  return (
                    <div
                      key={`${orb.id || orb.name}_${idx}`}
                      className="pt-1 first:pt-0 border-t first:border-t-0 border-[#d9a848]/20"
                    >
                      <div className="flex items-start justify-between gap-1.5 text-[8.5px]">
                        <span className="font-serif font-bold text-[#f3ecdc] leading-snug break-words min-w-0">
                          {orb.name}
                        </span>
                        <span
                          className="text-[7.5px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 whitespace-nowrap leading-none"
                          style={getOrbElementBadgeCss(orb.element)}
                        >
                          {effectsInfo.statSummary}
                        </span>
                      </div>
                      <OrbEffectBadges orb={orb} compact className="mt-1" />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="text-[8px] text-[#d8ccb4] flex items-center justify-between border-t border-[#d9a848]/25 pt-1 shrink-0">
              <span className="inline-flex items-center gap-1">
                {inspectedUnit.isFrozen ? (
                  <>
                    <SnowflakeIcon className="w-3 h-3 text-[#e8d6ae]" />
                    <span>
                      Congelado
                      {(inspectedUnit.frozenTurns || 0) > 0
                        ? ` (${inspectedUnit.frozenTurns}T)`
                        : ''}
                    </span>
                  </>
                ) : inspectedUnit.yaSeMovio ? (
                  <>
                    <ClockIcon className="w-3 h-3 text-[#d8ccb4]" />
                    <span>Descansa</span>
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-3 h-3 text-[#f0c05a]" />
                    <span>Listo</span>
                  </>
                )}
              </span>
              <span className="font-mono text-[#e8d6ae]">#{inspectedUnit.posicion}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

function normalizeBattleNoticeText(text: string): string {
  return text
    .replace(/^[^\p{L}\p{N}¡¿+\-("']+/u, '')
    .replace(/\bLv\.\s*(\d+)/gi, 'Nv. $1')
    .trim();
}

function isAlertBattleToastColor(color?: string): boolean {
  const c = (color || '').toLowerCase();
  return c === '#ef4444' || c === '#f87171' || c === '#f43f5e' || c === '#f59e0b';
}

function resolveGoldToastTextColor(color?: string): string {
  const c = (color || '').toLowerCase();
  if (c === '#ef4444' || c === '#f87171' || c === '#f43f5e') return '#f0c8cb';
  if (c === '#10b981' || c === '#34d399') return '#e8dcc4';
  if (c === '#fbbf24' || c === '#f59e0b' || c === '#f0c05a') return '#f0c05a';
  return '#f3ecdc';
}

const CombatCenterNoticesStack = React.memo(function CombatCenterNoticesStack({
  partyCount,
  propBattleMessage,
  invocacionPendiente,
  isOverlayBlockingHud,
  emergentGladiatorBark,
  setEmergentGladiatorBark,
  activeHouseTutorial,
  tutorialCurrentStep,
  completedHouseTutorials,
  onFinishTutorialEarly,
}: {
  partyCount: number;
  propBattleMessage?: BattleToast | null;
  invocacionPendiente: boolean;
  isOverlayBlockingHud: boolean;
  emergentGladiatorBark: EmergentGladiatorBark | null;
  setEmergentGladiatorBark: React.Dispatch<React.SetStateAction<EmergentGladiatorBark | null>>;
  activeHouseTutorial: HouseTutorialLesson | null;
  tutorialCurrentStep: number;
  completedHouseTutorials: string[];
  onFinishTutorialEarly?: () => void;
}) {
  const ctxBattleMessage = useBattleToast();
  const battleMessage = propBattleMessage !== undefined ? propBattleMessage : ctxBattleMessage;
  const { hoveredSpecialRune } = useCombatHoverState();
  const hoverActions = useCombatHoverActions();
  const { activeHudDrawer } = useCombatHudDrawer();
  const hudLayout = useCombatHudLayout(partyCount);
  const [isTutorialMinimized, setIsTutorialMinimized] = useState(false);

  useEffect(() => {
    setIsTutorialMinimized(false);
  }, [activeHouseTutorial?.houseId, tutorialCurrentStep]);

  const isDrawerBlockingCenter = activeHudDrawer !== 'none';
  const showBattleToast = Boolean(
    battleMessage &&
      !isOverlayBlockingHud &&
      (!invocacionPendiente || isAlertBattleToastColor(battleMessage.color))
  );
  const showTutorialTopPill = Boolean(
    activeHouseTutorial && !isOverlayBlockingHud && isDrawerBlockingCenter
  );
  const showTutorialInBottomStack = Boolean(
    activeHouseTutorial && !isOverlayBlockingHud && !isDrawerBlockingCenter
  );
  const showBottomStack = Boolean(
    showBattleToast ||
      hoveredSpecialRune ||
      (emergentGladiatorBark && !activeHouseTutorial) ||
      showTutorialInBottomStack
  );

  if (!showBottomStack && !showTutorialTopPill) {
    return null;
  }

  const fitsBetweenRails = hudLayout.corridorWidth >= 210;
  const centerStackStyle: React.CSSProperties = fitsBetweenRails
    ? {
        left: hudLayout.corridorLeftPx + hudLayout.corridorWidth * 0.5,
        transform: 'translateX(-50%)',
        width: Math.min(430, hudLayout.corridorWidth),
        bottom: hudLayout.bottomBarHeight + (hudLayout.isCompactHud ? 4 : 8),
      }
    : {
        left: '50%',
        transform: 'translateX(-50%)',
        width: Math.min(360, hudLayout.vw - 16),
        bottom: hudLayout.wheelBottomPx + hudLayout.wheelVisualHeight + 8,
      };

  const activeTutorialStepDef = activeHouseTutorial?.guideSteps.find(
    (s) => s.stepNumber === tutorialCurrentStep
  );
  const isTutorialAllDone = Boolean(
    activeHouseTutorial && tutorialCurrentStep > activeHouseTutorial.guideSteps.length
  );

  const tutorialTopPillStyle: React.CSSProperties =
    hudLayout.vw >= 640
      ? {
          top: hudLayout.vh < 500 ? 46 : 52,
          right: hudLayout.rightRailWidth + 10,
          maxWidth: Math.min(
            380,
            Math.max(170, hudLayout.vw - Math.min(410, Math.round(hudLayout.vw * 0.48)) - hudLayout.rightRailWidth - 18)
          ),
        }
      : {
          top: Math.max(hudLayout.topSafePx + 8, 58),
          left: '50%',
          transform: 'translateX(-50%)',
          maxWidth: Math.min(360, hudLayout.vw - 16),
        };

  return (
    <>
      {showTutorialTopPill && activeHouseTutorial && (
        <div
          className="absolute z-20 pointer-events-none animate-fadeIn"
          style={tutorialTopPillStyle}
        >
          <div
            className={`px-2.5 py-1 rounded-full border border-cyan-400/70 bg-[#040b1a]/92 shadow-lg ${
              isAndroidDevice() ? '' : 'backdrop-blur-md'
            } flex items-center gap-1.5 text-[9.5px] sm:text-[10px] font-serif font-bold text-slate-100`}
          >
            <span className="text-cyan-300 shrink-0 font-mono font-black">
              🎓 {isTutorialAllDone ? 'LISTO' : `${tutorialCurrentStep}/${activeHouseTutorial.guideSteps.length}`}
            </span>
            <span className="truncate">
              {isTutorialAllDone
                ? '¡Lección completada!'
                : activeTutorialStepDef?.instruction || activeHouseTutorial.title}
            </span>
          </div>
        </div>
      )}

      {showBottomStack && (
        <div
          className="absolute z-20 pointer-events-none flex flex-col items-center justify-end gap-1.5"
          style={centerStackStyle}
        >
      {/* AVISO TRANSITORIO DE COMBATE */}
      {showBattleToast && battleMessage && (
        <div className="w-full max-w-md pointer-events-none animate-fadeIn flex justify-center">
          <div
            className={`px-3.5 py-2 rounded-2xl border ${
              isAndroidDevice() ? '' : 'backdrop-blur-md'
            } font-serif font-bold tracking-wide text-[11px] sm:text-xs text-left flex items-center gap-2 max-w-full`}
            style={
              battleMessage.color.toLowerCase() === '#ef4444' ||
              battleMessage.color.toLowerCase() === '#f87171'
                ? {
                    backgroundColor: 'rgba(28, 12, 16, 0.92)',
                    borderColor: 'rgba(163, 90, 96, 0.65)',
                    boxShadow: '0 14px 32px rgba(2, 6, 23, 0.85)',
                  }
                : GOLD_BOX_SOLID_STYLE
            }
          >
            <BoltIcon className="w-3.5 h-3.5 text-[#f0c05a] shrink-0" />
            <span
              className="leading-snug text-[#f3ecdc]"
              style={{ color: resolveGoldToastTextColor(battleMessage.color) }}
            >
              {battleMessage.segments && battleMessage.segments.length > 0
                ? battleMessage.segments.map((seg, idx) => (
                    <span
                      key={idx}
                      style={{
                        color: seg.color
                          ? resolveGoldToastTextColor(seg.color)
                          : resolveGoldToastTextColor(battleMessage.color),
                      }}
                      className={seg.bold ? 'font-black' : undefined}
                    >
                      {idx === 0
                        ? normalizeBattleNoticeText(seg.text)
                        : seg.text.replace(/\bLv\.\s*(\d+)/gi, 'Nv. $1')}
                    </span>
                  ))
                : normalizeBattleNoticeText(battleMessage.text)}
            </span>
          </div>
        </div>
      )}

      {/* TOOLTIP DE RUNA ESPECIAL */}
      {hoveredSpecialRune && (
        <div className="w-full max-w-md pointer-events-auto animate-fadeIn">
          <div
            className={`bg-[#040b1a]/95 border rounded-2xl p-2 sm:p-2.5 shadow-2xl ${
              isAndroidDevice() ? '' : 'backdrop-blur-md'
            } flex items-center gap-2.5 text-left`}
            style={{
              borderColor: hoveredSpecialRune.color,
              boxShadow: `0 0 20px ${hoveredSpecialRune.emissive}45`,
            }}
          >
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center text-base sm:text-lg shrink-0"
              style={{
                backgroundColor: `${hoveredSpecialRune.color}22`,
                borderColor: hoveredSpecialRune.emissive,
              }}
            >
              {hoveredSpecialRune.symbol}
            </div>
            <div className="flex-1 min-w-0 pr-1">
              <div className="flex items-center justify-between mb-0.5 gap-2">
                <span
                  className="font-serif font-black text-[11px] sm:text-xs truncate"
                  style={{ color: hoveredSpecialRune.emissive }}
                >
                  {hoveredSpecialRune.title}
                </span>
                <span className="text-[9px] font-mono text-slate-400 shrink-0">
                  #{hoveredSpecialRune.hexId}
                </span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] text-slate-200 font-sans leading-tight">
                {hoveredSpecialRune.desc}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                hoverActions?.setHoveredSpecialRune(null);
              }}
              className="text-slate-400 hover:text-white text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* GLOBO EMERGENTE DEL GLADIADOR */}
      {emergentGladiatorBark && !activeHouseTutorial && (
        <div className="w-full max-w-md pointer-events-auto animate-fadeIn">
          <div
            className={`bg-[#040b1a]/95 border border-rose-400/75 rounded-2xl p-2 sm:p-2.5 shadow-2xl ${
              isAndroidDevice() ? '' : 'backdrop-blur-md'
            } flex items-center gap-2.5`}
          >
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl overflow-hidden bg-slate-950 border border-rose-400/70 shrink-0 shadow-md relative flex items-center justify-center">
              <CachedImage
                cacheKey={`bark_${emergentGladiatorBark.name}`}
                candidateUrls={emergentGladiatorBark.portraitUrls}
                alt={emergentGladiatorBark.name}
                className="w-full h-full object-cover filter brightness-95"
              />
              <span className="text-lg absolute -z-10">⚔️</span>
            </div>

            <div className="flex-1 min-w-0 pr-1 text-left">
              <div className="flex items-center justify-between mb-0.5 gap-2">
                <span className="font-serif font-black text-[11px] text-rose-300 truncate">
                  {emergentGladiatorBark.name}
                </span>
                <span className="text-[8px] font-mono font-bold px-1.5 py-0.2 rounded bg-rose-950/80 text-rose-200 border border-rose-500/50 shrink-0">
                  ¡CRISIS!
                </span>
              </div>
              <p className="text-[9.5px] sm:text-[10.5px] font-serif italic text-amber-200 leading-snug">
                {emergentGladiatorBark.quote}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setEmergentGladiatorBark(null)}
              className="text-slate-400 hover:text-white text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 shrink-0 self-start cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* GUÍA DIDÁCTICA PASO A PASO (TUTORIAL) */}
      {showTutorialInBottomStack && activeHouseTutorial && (
        <div
          className="w-full max-w-lg pointer-events-auto animate-fadeIn flex justify-center"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {isTutorialMinimized && !isTutorialAllDone ? (
            <button
              type="button"
              onClick={() => setIsTutorialMinimized(false)}
              className={`px-3 py-1 rounded-full bg-[#040b1a]/95 border border-cyan-400/75 shadow-xl ${
                isAndroidDevice() ? '' : 'backdrop-blur-md'
              } flex items-center gap-1.5 text-[10px] font-serif font-black text-cyan-200 cursor-pointer active:scale-95 transition`}
              aria-label="Mostrar guía de la lección"
            >
              <span>🎓</span>
              <span>
                Paso {tutorialCurrentStep}/{activeHouseTutorial.guideSteps.length}
              </span>
              <span className="text-cyan-400 text-[9px]">▴</span>
            </button>
          ) : (
            <div
              className={`w-full bg-[#040b1a]/95 border border-cyan-400/75 rounded-2xl p-2 sm:p-2.5 shadow-2xl ${
                isAndroidDevice() ? '' : 'backdrop-blur-md'
              } flex flex-col gap-1 text-center`}
            >
              <div className="flex items-center justify-between border-b border-cyan-500/25 pb-1 gap-1.5">
                <span className="text-[9.5px] sm:text-[10px] font-serif font-black text-cyan-300 tracking-wider flex items-center gap-1 truncate">
                  <span>🎓 GUÍA:</span>
                  <span className="truncate">{activeHouseTutorial.title}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[8.5px] font-mono px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">
                    Paso {tutorialCurrentStep}/{activeHouseTutorial.guideSteps.length}
                  </span>
                  {!isTutorialAllDone && (
                    <button
                      type="button"
                      onClick={() => setIsTutorialMinimized(true)}
                      className="w-5 h-5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold flex items-center justify-center cursor-pointer active:scale-95"
                      aria-label="Minimizar guía de la lección"
                      title="Minimizar guía"
                    >
                      ▾
                    </button>
                  )}
                </div>
              </div>

              {isTutorialAllDone ? (
                <div className="py-1">
                  <p className="text-xs font-serif font-black text-emerald-400">
                    🎉 ¡OBJETIVO CUMPLIDO!
                  </p>
                  <p className="text-[10px] text-cyan-200/90 mt-0.5">
                    El instructor se acerca para felicitarte...
                  </p>
                </div>
              ) : (
                <div className="py-0.5 text-left">
                  <p className="text-[10.5px] sm:text-xs font-serif font-bold text-slate-100 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center text-[9px] shrink-0 font-mono font-black">
                      {tutorialCurrentStep}
                    </span>
                    <span>{activeTutorialStepDef?.instruction}</span>
                  </p>
                  <p className="text-[9.5px] text-cyan-200/90 font-sans italic ml-5.5 mt-0.5">
                    💡 {activeTutorialStepDef?.hint}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </>
  );
});

const CombatHoverSyncController: React.FC<{
  units: UnitData[];
  specialRunes: SpecialHexRune[];
  invocacionPendiente: boolean;
  isOverlayBlockingHud: boolean;
  gameStateStatus: string;
}> = ({ units, specialRunes, invocacionPendiente, isOverlayBlockingHud, gameStateStatus }) => {
  const hoverActions = useCombatHoverActions();

  useEffect(() => {
    if (!hoverActions) return;
    if (invocacionPendiente || isOverlayBlockingHud || gameStateStatus !== 'PLAYING') {
      hoverActions.setHoveredUnit(null);
      hoverActions.setHoveredSpecialRune(null);
      return;
    }
    hoverActions.setHoveredUnit((prev) => resolveLiveHoveredUnit(prev, units));
  }, [units, invocacionPendiente, isOverlayBlockingHud, gameStateStatus, hoverActions]);

  useEffect(() => {
    hoverActions?.setHoveredSpecialRune(null);
  }, [specialRunes, hoverActions]);

  return null;
};

export interface CombatArenaViewProps {
  units: UnitData[];
  selectedUnitId: string | null;
  cellMov: number[];
  cellAtq: number[];
  cellInv: number[];
  rollingDiceAnimation: boolean;
  floatingTexts?: FloatingText[];
  spellVFXList?: SpellVFX[];
  specialRunes: SpecialHexRune[];
  resultadoDados: RolledDieResult[];
  cityTimeOfDay: 0 | 1 | 2;
  isGameMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  isCombatLoadingActive: boolean;
  gameStateStatus: string;
  onTileClick: (hexId: number) => void;
  onUnitClick: (unit: UnitData) => void;

  jugadorActivo: 1 | 2;
  mana: { J1: number; J2: number };
  playerName: string;
  dadosLanzados: boolean;
  isCombatActionLocked: boolean;
  onRollDice: () => void;
  invocacionPendiente: boolean;
  nivelPendiente: number;
  esTransmutacionDirecta: boolean;
  isBankedSummonPending?: boolean;
  onBankCrest: () => void;
  onCancelInvocation: () => void;
  onSummonWithMana: () => void;
  equippedSpells: string[];
  hechizoEnEspera: string | null;
  onSelectSpell: (spellId: string) => void;
  onCancelSpell: () => void;
  lastPlayerMoveAction: { unitId: string; fromHex: number; toHex: number } | null;
  onUndoMove: () => void;
  onPassTurn: () => void;
  onRetire: () => void;
  campaignPhase: 'ALLEY' | 'TOURNAMENT';
  isTutorialBattle?: boolean;
  isAlleyBattle?: boolean;
  isSurvivalMode: boolean;
  isGladiatorDuelMode: boolean;
  fichas: { J1: Record<number, number>; J2: Record<number, number> };
  onSummonBankedCrest: (lvl: number) => void;
  isLogOpen?: boolean;
  setIsLogOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  combatLog?: CombatLogEntry[];

  currentOpponentId: string;
  selectBankedCrestModal: BankedCrestModalData | null;
  onCloseBankedCrestModal: () => void;
  onExecuteSummonFromBank: (lvl: number, crest?: BankedCrestItem) => void;
  modalLimiteCriaturas: LimitModalData | null;
  onBankCrestFromLimit: (lvl: number) => void;
  onConvertCrestToMana: () => void;
  showRetireConfirm: boolean;
  onCloseRetireConfirm: () => void;
  onExecuteRetire: () => void;
  modalEleccionDoble: { lvl: number; maestria: number } | null;
  onCloseModalEleccionDoble: () => void;
  onSummonDouble: () => void;
  onBankDouble: () => void;
  modalEscalera: { d1: number; d2: number; d3: number } | null;
  onCloseModalEscalera: () => void;
  onChooseLadderBuff: (choice: 'HP' | 'MANA' | 'ATK') => void;
  spellToConfirm: SpellConfirmModalData | null;
  onCloseSpellToConfirm: () => void;
  onConfirmCastSpell: (spell: CombatSpellItem) => void;

  emergentGladiatorBark: EmergentGladiatorBark | null;
  setEmergentGladiatorBark: React.Dispatch<React.SetStateAction<EmergentGladiatorBark | null>>;
  activeHouseTutorial: HouseTutorialLesson | null;
  tutorialCurrentStep: number;
  completedHouseTutorials: string[];
  onFinishTutorialEarly?: () => void;

  battleMessage?: BattleToast | null;
  hasBattleMessage?: boolean;
  isOverlayBlockingHud: boolean;
  onOpenGameMenu?: () => void;
  onExitToHub?: () => void;
}

export const CombatArenaView: React.FC<CombatArenaViewProps> = React.memo(
  ({
    units,
    selectedUnitId,
    cellMov,
    cellAtq,
    cellInv,
    rollingDiceAnimation,
    floatingTexts,
    spellVFXList,
    specialRunes,
    resultadoDados,
    cityTimeOfDay,
    isGameMenuOpen,
    isHowToPlayOpen,
    isCombatLoadingActive,
    gameStateStatus,
    onTileClick,
    onUnitClick,
    jugadorActivo,
    mana,
    playerName,
    dadosLanzados,
    isCombatActionLocked,
    onRollDice,
    invocacionPendiente,
    nivelPendiente,
    esTransmutacionDirecta,
    isBankedSummonPending = false,
    onBankCrest,
    onCancelInvocation,
    onSummonWithMana,
    equippedSpells,
    hechizoEnEspera,
    onSelectSpell,
    onCancelSpell,
    lastPlayerMoveAction,
    onUndoMove,
    onPassTurn,
    onRetire,
    campaignPhase,
    isTutorialBattle = false,
    isAlleyBattle = false,
    isSurvivalMode,
    isGladiatorDuelMode,
    fichas,
    onSummonBankedCrest,
    isLogOpen,
    setIsLogOpen,
    combatLog,
    currentOpponentId,
    selectBankedCrestModal,
    onCloseBankedCrestModal,
    onExecuteSummonFromBank,
    modalLimiteCriaturas,
    onBankCrestFromLimit,
    onConvertCrestToMana,
    showRetireConfirm,
    onCloseRetireConfirm,
    onExecuteRetire,
    modalEleccionDoble,
    onCloseModalEleccionDoble,
    onSummonDouble,
    onBankDouble,
    modalEscalera,
    onCloseModalEscalera,
    onChooseLadderBuff,
    spellToConfirm,
    onCloseSpellToConfirm,
    onConfirmCastSpell,
    emergentGladiatorBark,
    setEmergentGladiatorBark,
    activeHouseTutorial,
    tutorialCurrentStep,
    completedHouseTutorials,
    onFinishTutorialEarly,
    battleMessage,
    isOverlayBlockingHud,
    onOpenGameMenu,
    onExitToHub,
  }) => {
    const selectedUnit = useMemo(
      () => (selectedUnitId ? units.find((u) => u.id === selectedUnitId) ?? null : null),
      [selectedUnitId, units]
    );
    const perspectiveOwner: 1 | 2 = selectedUnit ? selectedUnit.dueño : 1;

    const modalEleccionDobleData = useMemo(() => {
      if (!modalEleccionDoble) return null;
      const pairDice = resultadoDados.filter((d) => d.valor === modalEleccionDoble.lvl);
      const resolvedCrestDie =
        pairDice.find((d) => (d.dieRef?.attachedOrbs?.length || 0) > 0) ||
        pairDice[0] ||
        resultadoDados[0];
      const inheritedOrbs: Orb[] = [];
      const seenDieIds = new Set<string>();
      pairDice.slice(0, 2).forEach((entry) => {
        const dieRef = entry?.dieRef;
        if (!dieRef) return;
        if (dieRef.id && seenDieIds.has(dieRef.id)) return;
        if (dieRef.id) seenDieIds.add(dieRef.id);
        if (dieRef.attachedOrbs && dieRef.attachedOrbs.length > 0) {
          inheritedOrbs.push(...dieRef.attachedOrbs);
        }
      });
      return {
        lvl: modalEleccionDoble.lvl,
        level: modalEleccionDoble.lvl,
        maestria: modalEleccionDoble.maestria,
        crestDie: resolvedCrestDie,
        faceValue: modalEleccionDoble.lvl,
        inheritedOrbs,
      };
    }, [modalEleccionDoble, resultadoDados]);

    const maxMinionsReached = useMemo(
      () => units.filter((u) => u.dueño === 1 && !u.esMaestra && u.hpActual > 0).length >= 6,
      [units]
    );

    const noFreeInvocationCells = useMemo(() => {
      if (!modalEleccionDoble) return false;
      const master = units.find((u) => u.dueño === 1 && u.esMaestra && u.hpActual > 0);
      if (!master) return true;
      const rivalGravityMasters = units.filter(
        (u) => u.dueño !== 1 && u.esMaestra && u.hpActual > 0 && (u.gravityTurns || 0) > 0
      );
      return !Object.keys(HEX_MAP).some((key) => {
        const cellId = parseInt(key, 10);
        if (getHexDistance(master.posicion, cellId) !== 1) return false;
        if (units.some((u) => u.posicion === cellId)) return false;
        return !rivalGravityMasters.some((gm) => getHexDistance(gm.posicion, cellId) === 1);
      });
    }, [modalEleccionDoble, units]);

    const modalEscaleraData = useMemo(() => {
      if (!modalEscalera) return null;
      return {
        d1: modalEscalera.d1,
        d2: modalEscalera.d2,
        d3: modalEscalera.d3,
        sorted: [modalEscalera.d1, modalEscalera.d2, modalEscalera.d3],
        count: 3,
      };
    }, [modalEscalera]);

    return (
      <CombatUiProvider>
        <div className="flex-1 w-full min-h-0 relative z-10 flex flex-col pointer-events-none">
          <CombatHoverSyncController
            units={units}
            specialRunes={specialRunes}
            invocacionPendiente={invocacionPendiente}
            isOverlayBlockingHud={isOverlayBlockingHud}
            gameStateStatus={gameStateStatus}
          />

          {/* 3D R3F WebGL Canvas aislado de hover y barra de cámara */}
          <Combat3DCanvasBridge
            units={units}
            selectedUnitId={selectedUnitId}
            perspectiveOwner={perspectiveOwner}
            jugadorActivo={jugadorActivo}
            activeSpellId={hechizoEnEspera || spellToConfirm?.id || null}
            cellMov={cellMov}
            cellAtq={cellAtq}
            cellInv={cellInv}
            rollingDiceAnimation={rollingDiceAnimation}
            floatingTexts={floatingTexts}
            spellVFXList={spellVFXList}
            specialRunes={specialRunes}
            resultadoDados={resultadoDados}
            cityTimeOfDay={cityTimeOfDay}
            currentOpponentId={currentOpponentId}
            invocacionPendiente={invocacionPendiente}
            isCombatLoadingActive={isCombatLoadingActive}
            isGameMenuOpen={isGameMenuOpen}
            isHowToPlayOpen={isHowToPlayOpen}
            isOverlayBlockingHud={isOverlayBlockingHud}
            gameStateStatus={gameStateStatus}
            onTileClick={onTileClick}
            onUnitClick={onUnitClick}
            onExitToHub={onExitToHub}
          />

          {/* HUD DE COMBATE ESTILIZADO (Banner de Objetivo, Unidades Derecha y Rueda Radial de Comandos) */}
          <BattleHud
            units={units}
            selectedUnitId={selectedUnitId}
            selectedUnit={selectedUnit}
            cellAtq={cellAtq}
            onSelectUnit={onUnitClick}
            currentOpponentId={currentOpponentId}
            jugadorActivo={jugadorActivo}
            mana={mana}
            playerName={playerName}
            dadosLanzados={dadosLanzados}
            rollingDiceAnimation={rollingDiceAnimation}
            isActionLocked={isCombatActionLocked}
            onRollDice={onRollDice}
            invocacionPendiente={invocacionPendiente}
            nivelPendiente={nivelPendiente}
            esTransmutacionDirecta={esTransmutacionDirecta}
            isBankedSummonPending={isBankedSummonPending}
            onBankCrest={onBankCrest}
            onCancelInvocation={onCancelInvocation}
            onSummonWithMana={onSummonWithMana}
            equippedSpells={equippedSpells}
            hechizoEnEspera={hechizoEnEspera}
            onSelectSpell={onSelectSpell}
            onCancelSpell={onCancelSpell}
            lastPlayerMoveAction={lastPlayerMoveAction}
            onUndoMove={onUndoMove}
            onPassTurn={onPassTurn}
            onRetire={onRetire}
            campaignPhase={campaignPhase}
            isTutorialBattle={isTutorialBattle}
            isAlleyBattle={isAlleyBattle}
            isSurvivalMode={isSurvivalMode}
            isGladiatorDuelMode={isGladiatorDuelMode}
            cityTimeOfDay={cityTimeOfDay}
            fichas={fichas}
            onSummonBankedCrest={onSummonBankedCrest}
            isLogOpen={isLogOpen}
            setIsLogOpen={setIsLogOpen}
            combatLog={combatLog}
            GRIMOIRE_SPELLS_DATA={CATALOG_GRIMOIRE_SPELLS}
            onOpenGameMenu={onOpenGameMenu}
            isKeyboardActive={!isOverlayBlockingHud && gameStateStatus === 'PLAYING'}
          />

          {/* COLUMNA DERECHA DE INSPECCIÓN DETALLADA / INVOCACIÓN PENDIENTE */}
          <CombatHoverHudColumn
            units={units}
            specialRunes={specialRunes}
            selectedUnit={selectedUnit}
            perspectiveOwner={perspectiveOwner}
            jugadorActivo={jugadorActivo}
            cellAtq={cellAtq}
            invocacionPendiente={invocacionPendiente}
            nivelPendiente={nivelPendiente}
            isOverlayBlockingHud={isOverlayBlockingHud}
            cityTimeOfDay={cityTimeOfDay}
            currentOpponentId={currentOpponentId}
          />

          {/* MODALES DE DECISIÓN DE COMBATE */}
          <CombatDecisionModals
            selectBankedCrestModal={selectBankedCrestModal}
            onCloseBankedCrestModal={onCloseBankedCrestModal}
            onExecuteSummonFromBank={onExecuteSummonFromBank}
            modalLimiteCriaturas={modalLimiteCriaturas}
            onBankCrestFromLimit={onBankCrestFromLimit}
            onConvertCrestToMana={onConvertCrestToMana}
            showRetireConfirm={showRetireConfirm}
            onCloseRetireConfirm={onCloseRetireConfirm}
            onExecuteRetire={onExecuteRetire}
            modalEleccionDoble={modalEleccionDobleData}
            onCloseModalEleccionDoble={onCloseModalEleccionDoble}
            onSummonDouble={onSummonDouble}
            onBankDouble={onBankDouble}
            maxMinionsReached={maxMinionsReached}
            noFreeInvocationCells={noFreeInvocationCells}
            modalEscalera={modalEscaleraData}
            onCloseModalEscalera={onCloseModalEscalera}
            onChooseLadderBuff={onChooseLadderBuff}
            spellToConfirm={spellToConfirm}
            onCloseSpellToConfirm={onCloseSpellToConfirm}
            onConfirmCastSpell={onConfirmCastSpell}
            playerMana={mana.J1}
          />

          {/* PILA COORDINADA DE AVISOS CENTRALES-INFERIORES */}
          <CombatCenterNoticesStack
            partyCount={units.filter((u) => u.dueño === 1).length}
            propBattleMessage={battleMessage}
            invocacionPendiente={invocacionPendiente}
            isOverlayBlockingHud={isOverlayBlockingHud}
            emergentGladiatorBark={emergentGladiatorBark}
            setEmergentGladiatorBark={setEmergentGladiatorBark}
            activeHouseTutorial={activeHouseTutorial}
            tutorialCurrentStep={tutorialCurrentStep}
            completedHouseTutorials={completedHouseTutorials}
            onFinishTutorialEarly={onFinishTutorialEarly}
          />
        </div>
      </CombatUiProvider>
    );
  }
);

CombatArenaView.displayName = 'CombatArenaView';
