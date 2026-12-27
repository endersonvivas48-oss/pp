import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { RotateCw, Settings } from 'lucide-react';
import { gameAudio, isAndroidDevice, isEditableEventTarget } from './utils';
import { useLastInputDevice } from './input';
import { ESCAPE_PRIORITY, hasActiveEscapeLayerAtLeast, useEscapeLayer } from './MenuShell';
import {
  GOLD_BOX_SOLID_STYLE,
  GOLD_PANEL_INNER_STYLE,
  GOLD_PRIMARY_BTN_CLASS,
  GOLD_SECONDARY_BTN_CLASS,
  GOLD_TITLE_COLOR,
} from './themeTokens';
import { CloseIcon, InfoIcon, SpellVectorIcon } from './UiIcons';
import {
  formatKeyLabel,
  isKeyBoundInScope,
  normalizeEventKey,
  useKeybindings,
} from './keybindingsStore';
import { UnitData } from './types';
import { CombatLogEntry, useBattleFeedbackActions, useBattleLog } from './BattleFeedbackContext';
import {
  ActiveCombatHudDrawer,
  resolveLiveHoveredUnit,
  useCombatCameraActions,
  useCombatCameraState,
  useCombatHoverActions,
  useCombatHoverState,
  useCombatHudDrawer,
  useCombatHudEditor,
  useCombatHudLayout,
} from './CombatUiContext';
import {
  updateCombatHudPrefs,
  useCombatHudPrefs,
} from './combatHudPrefsStore';
import {
  CombatHudLayoutEditor,
  HudEditorTarget,
} from './CombatHudLayoutEditor';
import { SpellItem } from './GrimoireView';
import { CachedImage } from './CachedImage';
import { getGladiatorPortraitUrls } from './gladiatorImageMap';
import { getHexDistance } from './hexGrid';
import { calculateAttackDamagePreview, getUnitShieldCharges } from './tacticalCombatFormulas';
import { TimeOfDayEffectsPopover, getTimeOfDayVariant } from './TimeOfDayEffectsPopover';

import { MAIN_CDN as MAIN_CDN_BASE, MAIN_RAW as MAIN_RAW_BASE } from './assetSources';

export const PLAYER_MASTER_PORTRAIT_URLS = [
  `${MAIN_CDN_BASE}/master_avatar.webp`,
  `${MAIN_RAW_BASE}/master_avatar.webp`,
];

export function getCombatUnitPortraitUrls(unit: UnitData, currentOpponentId: string): string[] {
  if (unit.esAscendido) {
    const titanIndex = unit.ascendidoTipo || 1;
    return [
      `${MAIN_CDN_BASE}/asc${titanIndex}.webp`,
      `${MAIN_RAW_BASE}/asc${titanIndex}.webp`,
    ];
  }
  if (unit.esMaestra) {
    if (unit.dueño === 1) {
      return PLAYER_MASTER_PORTRAIT_URLS;
    }
    return getGladiatorPortraitUrls(currentOpponentId, unit.nombre);
  }
  const lvl = unit.nivel || 1;
  return [
    `${MAIN_CDN_BASE}/l${lvl}.webp`,
    `${MAIN_RAW_BASE}/l${lvl}.webp`,
  ];
}

export function getCombatUnitPortraitCacheKey(unit: UnitData, currentOpponentId: string): string {
  if (unit.esAscendido) {
    return `unit_inspect_titan_${unit.ascendidoTipo || 1}`;
  }
  if (unit.esMaestra) {
    if (unit.dueño === 1) {
      return 'unit_inspect_master_j1';
    }
    const normName = (unit.nombre || 'rival')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    return `unit_inspect_master_j2_${currentOpponentId}_${normName}`;
  }
  return `unit_inspect_minion_lvl_${unit.nivel || 1}`;
}

export interface BattleHudProps {
  units: UnitData[];
  selectedUnitId?: string | null;
  selectedUnit?: UnitData | null;
  cellAtq?: number[];
  onSelectUnit?: (unit: UnitData) => void;
  currentOpponentId?: string;
  jugadorActivo: 1 | 2;
  mana: { J1: number; J2: number };
  playerName: string;
  dadosLanzados: boolean;
  rollingDiceAnimation: boolean;
  isActionLocked?: boolean;
  onRollDice: () => void;
  invocacionPendiente: boolean;
  nivelPendiente?: number;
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
  cityTimeOfDay: 0 | 1 | 2;
  battleCameraMode?: 'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC';
  setBattleCameraMode?: React.Dispatch<React.SetStateAction<'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC'>>;
  boardRotation?: number;
  setBoardRotation?: React.Dispatch<React.SetStateAction<number>>;
  manualHideHealthBars?: boolean;
  setManualHideHealthBars?: React.Dispatch<React.SetStateAction<boolean>>;
  creatureMode?: boolean;
  setCreatureMode?: React.Dispatch<React.SetStateAction<boolean>>;
  fichas: { J1: Record<number, number>; J2: Record<number, number> };
  onSummonBankedCrest: (lvl: number) => void;
  isLogOpen?: boolean;
  setIsLogOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  combatLog?: CombatLogEntry[];
  GRIMOIRE_SPELLS_DATA: Record<string, SpellItem>;
  onOpenGameMenu?: () => void;
  isKeyboardActive?: boolean;
}

const CREST_LEVELS = [1, 2, 3, 4, 5, 6] as const;

type PromptTone =
  | 'cyan'
  | 'amber'
  | 'rose'
  | 'white'
  | 'primary'
  | 'muted'
  | 'emerald'
  | 'gold'
  | 'goldDark';

const KeycapPrompt = React.memo(function KeycapPrompt({
  label,
  tone = 'gold',
  size = 'sm',
}: {
  label: string;
  tone?: PromptTone;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const toneClass =
    tone === 'goldDark'
      ? 'bg-[#090d16]/90 text-[#f5d27b] border-[#090d16]/90 border-b-[#020612] shadow-sm'
      : tone === 'gold'
      ? 'bg-[#050b18]/95 text-[#f0d9a3] border-[#d9a848]/60 border-b-[#8c6420]'
      : tone === 'primary'
      ? 'bg-[#090d16]/90 text-[#f5d27b] border-[#090d16]/90 border-b-[#020612] shadow-sm'
      : tone === 'amber'
      ? 'bg-[#211809]/95 text-[#f5d27b] border-[#d9a848]/80 border-b-[#8c6420]'
      : tone === 'rose'
      ? 'bg-[#260e12]/95 text-[#e6bec2] border-[#8c3d46]/75 border-b-[#4d1e24]'
      : tone === 'emerald'
      ? 'bg-emerald-950/95 text-emerald-200 border-emerald-400/90 border-b-emerald-700'
      : tone === 'muted'
      ? 'bg-slate-900/90 text-slate-400 border-slate-700/80 border-b-slate-950'
      : tone === 'white'
      ? 'bg-[#050b18]/95 text-[#f3ecdc] border-[#d9a848]/45 border-b-[#7d5f28]'
      : 'bg-[#050b18]/95 text-[#e8d6ae] border-[#d9a848]/50 border-b-[#7d5f28]';

  const sizeClass =
    size === 'lg'
      ? 'min-w-[26px] h-6 px-1.5 text-[11px]'
      : size === 'md'
      ? 'min-w-[24px] h-[22px] px-1.5 text-[10.5px]'
      : size === 'xs'
      ? 'min-w-[18px] h-[18px] px-1 text-[9px]'
      : 'min-w-[20px] h-5 px-1.5 text-[9.5px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border border-b-2 font-mono font-black leading-none tracking-tight shrink-0 shadow-sm select-none ${toneClass} ${sizeClass}`}
    >
      {label}
    </span>
  );
});

const GamepadFacePrompt = React.memo(function GamepadFacePrompt({
  button,
  disabled = false,
  size = 'md',
}: {
  button: 'A' | 'B' | 'X' | 'Y';
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const colorClass = disabled
    ? 'bg-slate-700 text-slate-400 border-slate-500'
    : button === 'A'
    ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.75)]'
    : button === 'B'
    ? 'bg-rose-500 text-white border-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.6)]'
    : button === 'X'
    ? 'bg-sky-400 text-slate-950 border-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.65)]'
    : 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.65)]';

  const sizeClass =
    size === 'lg'
      ? 'w-6 h-6 text-[12px]'
      : size === 'sm'
      ? 'w-[18px] h-[18px] text-[9.5px]'
      : 'w-5 h-5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border font-sans font-black leading-none shrink-0 select-none ${colorClass} ${sizeClass}`}
    >
      {button}
    </span>
  );
});

const GamepadTriggerPrompt = React.memo(function GamepadTriggerPrompt({
  label,
  kind = 'bumper',
  active = false,
  size = 'sm',
}: {
  label: 'LB' | 'RB' | 'LT' | 'RT';
  kind?: 'bumper' | 'trigger';
  active?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const shapeClass = kind === 'trigger' ? 'rounded-t-lg rounded-b-sm' : 'rounded-full';
  const toneClass = active
    ? 'bg-cyan-400 text-slate-950 border-cyan-100 shadow-[0_0_10px_rgba(34,211,238,0.65)]'
    : 'bg-slate-900/95 text-cyan-200 border-cyan-400/80';
  const sizeClass =
    size === 'md'
      ? 'h-[22px] min-w-[28px] px-1.5 text-[10px]'
      : size === 'xs'
      ? 'h-[17px] min-w-[22px] px-1 text-[8.5px]'
      : 'h-[19px] min-w-[24px] px-1.5 text-[9px]';

  return (
    <span
      className={`inline-flex items-center justify-center border font-mono font-black leading-none tracking-tight shrink-0 shadow-sm select-none ${shapeClass} ${toneClass} ${sizeClass}`}
    >
      {label}
    </span>
  );
});

const GamepadDpadPrompt = React.memo(function GamepadDpadPrompt({
  direction,
  active = false,
  tone = 'cyan',
  size = 'sm',
}: {
  direction: 'up' | 'down' | 'left' | 'right';
  active?: boolean;
  tone?: 'cyan' | 'amber' | 'rose';
  size?: 'sm' | 'md';
}) {
  const highlight =
    tone === 'amber' ? '#fbbf24' : tone === 'rose' ? '#fb7185' : '#22d3ee';
  const dim = '#475569';
  const boxSize = size === 'md' ? 'w-5 h-5' : 'w-[18px] h-[18px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border bg-slate-950/95 p-[2px] shrink-0 select-none ${
        active ? 'border-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.55)]' : 'border-slate-600/80'
      } ${boxSize}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" className="w-full h-full">
        {/* Up */}
        <path
          d="M6.2 1.2 H9.8 V5.8 H6.2 Z"
          rx="1"
          fill={direction === 'up' ? highlight : dim}
        />
        {/* Down */}
        <path
          d="M6.2 10.2 H9.8 V14.8 H6.2 Z"
          rx="1"
          fill={direction === 'down' ? highlight : dim}
        />
        {/* Left */}
        <path
          d="M1.2 6.2 H5.8 V9.8 H1.2 Z"
          rx="1"
          fill={direction === 'left' ? highlight : dim}
        />
        {/* Right */}
        <path
          d="M10.2 6.2 H14.8 V9.8 H10.2 Z"
          rx="1"
          fill={direction === 'right' ? highlight : dim}
        />
        {/* Center */}
        <rect x="6" y="6" width="4" height="4" fill="#1e293b" />
      </svg>
    </span>
  );
});

const TouchActionIcon = React.memo(function TouchActionIcon({
  kind,
  className = 'w-4 h-4',
}: {
  kind: 'dice' | 'grimoire' | 'undo' | 'log' | 'camera' | 'creature' | 'flag';
  className?: string;
}) {
  if (kind === 'dice') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
        <circle cx="8.5" cy="8.5" r="1.25" fill="currentColor" stroke="none" />
        <circle cx="15.5" cy="8.5" r="1.25" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
        <circle cx="8.5" cy="15.5" r="1.25" fill="currentColor" stroke="none" />
        <circle cx="15.5" cy="15.5" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'grimoire') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z" />
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M12 7.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'undo') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 7L4 12l5 5" />
        <path d="M4 12h10a5 5 0 0 1 0 10h-2" />
      </svg>
    );
  }
  if (kind === 'log') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
        <path d="M8 9h8" />
        <path d="M8 13h8" />
        <path d="M8 17h5" />
      </svg>
    );
  }
  if (kind === 'camera') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5 12 3" />
        <circle cx="12" cy="12" r="2.2" />
      </svg>
    );
  }
  if (kind === 'creature') {
    return (
      <svg
        viewBox="0 0 24 24"
        className={`${className} shrink-0`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7 8L5.5 4.5L9.5 6.5" />
        <path d="M17 8L18.5 4.5L14.5 6.5" />
        <circle cx="12" cy="12" r="6" />
        <circle cx="10" cy="12" r="1" fill="currentColor" stroke="none" />
        <circle cx="14" cy="12" r="1" fill="currentColor" stroke="none" />
        <path d="M8.5 19H15.5" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21V4" />
      <path d="M5 4h11l-2.5 4L16 12H5" />
    </svg>
  );
});

const BattleCameraControls = React.memo(function BattleCameraControls({
  propCameraMode,
  propSetCameraMode,
  propBoardRotation,
  propSetBoardRotation,
  propCreatureMode,
  propSetCreatureMode,
  isTouchInput = false,
}: {
  propCameraMode?: 'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC';
  propSetCameraMode?: React.Dispatch<React.SetStateAction<'TACTICAL' | 'ISOMETRIC' | 'CINEMATIC'>>;
  propBoardRotation?: number;
  propSetBoardRotation?: React.Dispatch<React.SetStateAction<number>>;
  propCreatureMode?: boolean;
  propSetCreatureMode?: React.Dispatch<React.SetStateAction<boolean>>;
  isTouchInput?: boolean;
}) {
  const ctxState = useCombatCameraState();
  const ctxActions = useCombatCameraActions();
  const keybindings = useKeybindings();
  const cameraKeyLabel = formatKeyLabel(keybindings.combat_camera);
  const creatureKeyLabel = formatKeyLabel(keybindings.combat_creature_mode);
  const resetRotKeyLabel = formatKeyLabel(keybindings.combat_reset_rotation);

  const battleCameraMode = propCameraMode ?? ctxState.battleCameraMode;
  const boardRotation = propBoardRotation ?? ctxState.boardRotation;
  const creatureMode = propCreatureMode ?? ctxState.creatureMode;

  const handleResetRotation = useCallback(() => {
    gameAudio.playCrispClick();
    if (propSetBoardRotation) propSetBoardRotation(0);
    else ctxActions?.resetRotation();
  }, [propSetBoardRotation, ctxActions]);

  const handleSelectTacticalView = useCallback(() => {
    gameAudio.playCrispClick();
    if (creatureMode) {
      if (propSetCreatureMode) propSetCreatureMode(false);
      else ctxActions?.setCreatureMode(false);
      return;
    }
    if (propSetCameraMode) {
      propSetCameraMode((prev) =>
        prev === 'TACTICAL' ? 'ISOMETRIC' : prev === 'ISOMETRIC' ? 'CINEMATIC' : 'TACTICAL'
      );
    } else {
      ctxActions?.cycleCameraMode();
    }
  }, [creatureMode, propSetCreatureMode, propSetCameraMode, ctxActions]);

  const handleSelectCreatureView = useCallback(() => {
    gameAudio.playCrispClick();
    if (propSetCreatureMode) propSetCreatureMode((prev) => !prev);
    else ctxActions?.toggleCreatureMode();
  }, [propSetCreatureMode, ctxActions]);

  const tacticalLabel =
    battleCameraMode === 'TACTICAL'
      ? 'TÁCTICA'
      : battleCameraMode === 'ISOMETRIC'
      ? 'ISOM.'
      : 'CINEM.';
  const zoomTag =
    battleCameraMode === 'TACTICAL' ? '1x' : battleCameraMode === 'ISOMETRIC' ? '1.5x' : '2x';
  const isRotated = Math.abs(boardRotation % (Math.PI * 2)) > 0.05;

  return (
    <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
      {/* Switch segmentado único: [ TÁCTICA | CRIATURA ] */}
      <div
        role="group"
        aria-label="Cambiar entre vista táctica y vista criatura"
        className="inline-flex items-center p-0.5 rounded-lg bg-[#050b18]/90 border border-[#d9a848]/35"
      >
        <button
          type="button"
          onClick={handleSelectTacticalView}
          aria-pressed={!creatureMode}
          title={
            creatureMode
              ? `Volver a vista Táctica (${cameraKeyLabel})`
              : `Vista Táctica — clic para alternar ángulo de cámara (${cameraKeyLabel})`
          }
          className={`${
            isTouchInput ? 'h-7 px-2.5 text-[9.5px]' : 'h-5 sm:h-6 px-1.5 sm:px-2 text-[8.5px] sm:text-[9.5px]'
          } rounded-md font-serif font-black tracking-wide flex items-center gap-1 transition cursor-pointer active:scale-95 touch-manipulation ${
            !creatureMode
              ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] border border-[#f6dfa2] shadow-[0_0_10px_rgba(218,162,64,0.28)]'
              : 'text-[#d8ccb4] hover:text-[#fff6e0] border border-transparent'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${isTouchInput ? 'w-3.5 h-3.5' : 'w-3 h-3'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5 12 3" />
            <circle cx="12" cy="12" r="2.2" />
          </svg>
          <span className="hidden sm:inline">{tacticalLabel}</span>
          <span
            className={`text-[7.5px] sm:text-[8px] px-1 rounded font-mono font-bold ${
              !creatureMode
                ? 'bg-[#090d16]/20 text-[#090d16]'
                : 'bg-[#0a1426] text-[#d8ccb4]'
            }`}
          >
            {zoomTag}
          </span>
        </button>

        <button
          type="button"
          onClick={handleSelectCreatureView}
          aria-pressed={creatureMode}
          title={`Modo Criatura (${creatureKeyLabel}): vista compacta de fichas sobre el tablero`}
          className={`${
            isTouchInput ? 'h-7 px-2.5 text-[9.5px]' : 'h-5 sm:h-6 px-1.5 sm:px-2 text-[8.5px] sm:text-[9.5px]'
          } rounded-md font-serif font-black tracking-wide flex items-center gap-1 transition cursor-pointer active:scale-95 touch-manipulation ${
            creatureMode
              ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] border border-[#f6dfa2] shadow-[0_0_10px_rgba(218,162,64,0.28)]'
              : 'text-[#d8ccb4] hover:text-[#fff6e0] border border-transparent'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${isTouchInput ? 'w-3.5 h-3.5' : 'w-3 h-3 sm:w-3.5 sm:h-3.5'} shrink-0`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M7 8L5.5 4.5L9.5 6.5" />
            <path d="M17 8L18.5 4.5L14.5 6.5" />
            <circle cx="12" cy="12" r="6" />
            <circle cx="10" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle cx="14" cy="12" r="1" fill="currentColor" stroke="none" />
            <path d="M8.5 19H15.5" />
          </svg>
          <span className="hidden md:inline">CRIATURA</span>
        </button>
      </div>

      {isRotated && (
        <>
          <span className="w-px h-4 bg-[#d9a848]/30 shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={handleResetRotation}
            className={`${
              isTouchInput ? 'h-7 min-w-[30px] px-2 text-[9.5px]' : 'h-5 sm:h-6 px-1.5 text-[8.5px]'
            } rounded-md flex items-center justify-center bg-[#0a101e]/90 hover:bg-[#142038] text-[#f0c05a] border border-[#d9a848]/50 font-mono font-black transition active:scale-95 cursor-pointer touch-manipulation`}
            aria-label="Restablecer rotación del tablero a 0 grados"
            title={`Restablecer rotación (0°) (${resetRotKeyLabel})`}
          >
            0°
          </button>
        </>
      )}
    </div>
  );
});

/**
 * Subcomponente aislado del banner superior izquierdo (objetivo/Soberano rival,
 * estadísticas inclinadas, miniaturas de fichas invocadas y previsualización de ataque).
 * Suscribe a `useCombatHoverState()` aquí para que pasar el cursor sobre el tablero
 * NO re-renderice la rueda de comandos, la lista aliada, los cajones ni los atajos de teclado.
 */
const EnemyTargetBannerAndThumbnails = React.memo(function EnemyTargetBannerAndThumbnails({
  units,
  selectedUnit,
  cellAtq,
  onSelectUnit,
  currentOpponentId,
  jugadorActivo,
  manaJ2,
  isActionLocked,
  invocacionPendiente,
  hechizoEnEspera,
  cityTimeOfDay,
  isCompactHud,
  isShortViewport,
  GRIMOIRE_SPELLS_DATA,
}: {
  units: UnitData[];
  selectedUnit: UnitData | null;
  cellAtq: number[];
  onSelectUnit?: (unit: UnitData) => void;
  currentOpponentId: string;
  jugadorActivo: 1 | 2;
  manaJ2: number;
  isActionLocked: boolean;
  invocacionPendiente: boolean;
  hechizoEnEspera: string | null;
  cityTimeOfDay: 0 | 1 | 2;
  isCompactHud: boolean;
  isShortViewport: boolean;
  GRIMOIRE_SPELLS_DATA: Record<string, SpellItem>;
}) {
  const { hoveredUnit } = useCombatHoverState();
  const hoverActions = useCombatHoverActions();
  const activeTurn = jugadorActivo === 1;

  const liveHoveredUnit = useMemo(
    () => resolveLiveHoveredUnit(hoveredUnit, units),
    [hoveredUnit, units]
  );

  useEffect(() => {
    if (hoveredUnit && !liveHoveredUnit) {
      hoverActions?.setHoveredUnit((prev) => (prev?.id === hoveredUnit.id ? null : prev));
    }
  }, [hoveredUnit, liveHoveredUnit, hoverActions]);

  const j1Master = useMemo(
    () => units.find((u) => u.dueño === 1 && u.esMaestra && u.hpActual > 0) ?? null,
    [units]
  );

  const j2Master = useMemo(
    () => units.find((u) => u.dueño === 2 && u.esMaestra && u.hpActual > 0) ?? null,
    [units]
  );

  const bannerTarget = useMemo(() => {
    if (liveHoveredUnit && liveHoveredUnit.dueño !== 1) return liveHoveredUnit;
    return j2Master;
  }, [liveHoveredUnit, j2Master]);

  const bannerAttackPreview = useMemo(() => {
    if (
      !bannerTarget ||
      bannerTarget.hpActual <= 0 ||
      !selectedUnit ||
      selectedUnit.hpActual <= 0 ||
      jugadorActivo !== 1 ||
      selectedUnit.yaSeMovio ||
      selectedUnit.isFrozen ||
      !(cellAtq || []).includes(bannerTarget.posicion)
    ) {
      return null;
    }
    return calculateAttackDamagePreview(selectedUnit, bannerTarget, cityTimeOfDay, 0, units);
  }, [bannerTarget, selectedUnit, jugadorActivo, cellAtq, cityTimeOfDay, units]);

  const targetAffinities = useMemo(() => {
    if (!bannerTarget) return [];
    const shields = getUnitShieldCharges(bannerTarget);
    const isTargetMaster = bannerTarget.esMaestra;
    const isFrozen = Boolean(bannerTarget.isFrozen || (bannerTarget.frozenTurns || 0) > 0);
    return [
      {
        label: 'HP',
        value: `${bannerTarget.hpActual}/${bannerTarget.hpMax}`,
        status:
          bannerTarget.hpActual <= Math.ceil(bannerTarget.hpMax * 0.35)
            ? ('down' as const)
            : ('up' as const),
      },
      {
        label: 'ATK',
        value: `${bannerTarget.daño}`,
        status: bannerTarget.daño >= 7 ? ('up' as const) : ('neutral' as const),
      },
      {
        label: 'NV',
        value: isTargetMaster ? `R${bannerTarget.nivel}` : `${bannerTarget.nivel}`,
        status: 'neutral' as const,
      },
      isTargetMaster && bannerTarget.id === j2Master?.id
        ? {
            label: 'MN',
            value: `${manaJ2}`,
            status: manaJ2 >= 4 ? ('up' as const) : ('neutral' as const),
          }
        : {
            label: isFrozen ? 'HEL' : 'EST',
            value: isFrozen ? 'CONG' : bannerTarget.yaSeMovio ? 'DESC' : 'LISTO',
            status: isFrozen ? ('up' as const) : ('neutral' as const),
          },
      {
        label: 'ESC',
        value: shields > 0 ? `${shields}` : '0',
        status: shields > 0 ? ('up' as const) : ('down' as const),
      },
    ];
  }, [bannerTarget, j2Master, manaJ2]);

  const enemySummonedUnits = useMemo(() => {
    const summoned = units.filter((u) => u.dueño === 2 && !u.esMaestra && u.hpActual > 0);
    summoned.sort((a, b) => {
      if (Boolean(a.esAscendido) !== Boolean(b.esAscendido)) return a.esAscendido ? -1 : 1;
      return b.nivel - a.nivel || a.id.localeCompare(b.id);
    });
    return summoned;
  }, [units]);

  const canMeleeAttackEnemy = useCallback(
    (enemy: UnitData | null | undefined): boolean => {
      if (
        !enemy ||
        enemy.hpActual <= 0 ||
        enemy.dueño !== 2 ||
        jugadorActivo !== 1 ||
        isActionLocked ||
        invocacionPendiente ||
        hechizoEnEspera ||
        !selectedUnit ||
        selectedUnit.yaSeMovio ||
        selectedUnit.isFrozen
      ) {
        return false;
      }
      return (cellAtq || []).includes(enemy.posicion);
    },
    [jugadorActivo, isActionLocked, invocacionPendiente, hechizoEnEspera, selectedUnit, cellAtq]
  );

  const isEnemyValidSpellTarget = useCallback(
    (enemy: UnitData | null | undefined): boolean => {
      if (
        !enemy ||
        enemy.hpActual <= 0 ||
        enemy.dueño !== 2 ||
        jugadorActivo !== 1 ||
        isActionLocked ||
        invocacionPendiente ||
        !hechizoEnEspera
      ) {
        return false;
      }
      if (hechizoEnEspera === 'rayo') {
        return !j1Master || getHexDistance(j1Master.posicion, enemy.posicion) <= 3;
      }
      if (hechizoEnEspera === 'juicio') {
        if (enemy.esMaestra) return false;
        return units.some(
          (u) => u.dueño === 1 && u.hpActual > 0 && getHexDistance(u.posicion, enemy.posicion) === 1
        );
      }
      if (hechizoEnEspera === 'prision') {
        return !enemy.esMaestra;
      }
      if (hechizoEnEspera === 'transposicion' || hechizoEnEspera === 'ira_ra') {
        return true;
      }
      return false;
    },
    [jugadorActivo, isActionLocked, invocacionPendiente, hechizoEnEspera, j1Master, units]
  );

  const isJ2MasterAttackable = useMemo(
    () => canMeleeAttackEnemy(j2Master),
    [canMeleeAttackEnemy, j2Master]
  );

  const isJ2MasterSpellTarget = useMemo(
    () => isEnemyValidSpellTarget(j2Master),
    [isEnemyValidSpellTarget, j2Master]
  );

  const j2MasterAttackPreview = useMemo(() => {
    if (!isJ2MasterAttackable || !j2Master || !selectedUnit) return null;
    return calculateAttackDamagePreview(selectedUnit, j2Master, cityTimeOfDay, 0, units);
  }, [isJ2MasterAttackable, j2Master, selectedUnit, cityTimeOfDay, units]);

  const enemySummonPreviews = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateAttackDamagePreview>>();
    if (!selectedUnit || jugadorActivo !== 1 || isActionLocked || invocacionPendiente || hechizoEnEspera) {
      return map;
    }
    if (selectedUnit.yaSeMovio || selectedUnit.isFrozen) return map;
    const atkSet = new Set(cellAtq || []);
    enemySummonedUnits.forEach((enemy) => {
      if (atkSet.has(enemy.posicion)) {
        map.set(
          enemy.id,
          calculateAttackDamagePreview(selectedUnit, enemy, cityTimeOfDay, 0, units)
        );
      }
    });
    return map;
  }, [
    enemySummonedUnits,
    selectedUnit,
    jugadorActivo,
    isActionLocked,
    invocacionPendiente,
    hechizoEnEspera,
    cellAtq,
    cityTimeOfDay,
    units,
  ]);

  const enemyPortraitUrls = useMemo(
    () => (bannerTarget ? getCombatUnitPortraitUrls(bannerTarget, currentOpponentId) : []),
    [bannerTarget, currentOpponentId]
  );
  const enemyPortraitCacheKey = useMemo(
    () => (bannerTarget ? getCombatUnitPortraitCacheKey(bannerTarget, currentOpponentId) : 'enemy_master_fallback'),
    [bannerTarget, currentOpponentId]
  );
  const isEnemyTurn = jugadorActivo === 2;

  const handleEnemyMasterInteraction = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!j2Master || j2Master.hpActual <= 0) return;
      if (hechizoEnEspera && activeTurn && !isActionLocked && !invocacionPendiente) {
        hoverActions?.setHoveredUnit(null);
        onSelectUnit?.(j2Master);
        return;
      }
      if (isJ2MasterAttackable) {
        hoverActions?.setHoveredUnit(null);
        onSelectUnit?.(j2Master);
        return;
      }
      gameAudio.playCrispClick();
      hoverActions?.setHoveredUnit((prev) => (prev?.id === j2Master.id ? null : j2Master));
    },
    [
      j2Master,
      hechizoEnEspera,
      activeTurn,
      isActionLocked,
      invocacionPendiente,
      hoverActions,
      onSelectUnit,
      isJ2MasterAttackable,
    ]
  );

  return (
    <div
      className={`absolute z-20 flex flex-col items-start ${
        isShortViewport ? 'top-1.5 left-2' : 'top-2 left-2 sm:top-3 sm:left-4'
      }`}
      style={{ maxWidth: 'min(470px, 50vw)' }}
    >
      <div className={`flex items-start max-w-full ${isShortViewport ? 'gap-1.5' : 'gap-2'}`}>
        {/* Retrato cuadrado del Soberano / Objetivo Rival con indicador de turno activo */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && j2Master && !liveHoveredUnit) {
              hoverActions?.setHoveredUnit(j2Master);
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse' && j2Master) {
              hoverActions?.setHoveredUnit((prev) => (prev?.id === j2Master.id ? null : prev));
            }
          }}
          onClick={handleEnemyMasterInteraction}
          className={`pointer-events-auto cursor-pointer relative shrink-0 rounded-xl transition-all duration-200 active:scale-95 ${
            isShortViewport
              ? 'w-11 h-11 sm:w-12 sm:h-12'
              : 'w-12 h-12 sm:w-14 sm:h-14 md:w-[66px] md:h-[66px]'
          } ${
            isEnemyTurn
              ? 'ring-2 ring-amber-300/95 shadow-[0_0_24px_rgba(239,68,68,0.9),0_0_16px_rgba(251,191,36,0.75)] scale-[1.03]'
              : isJ2MasterAttackable
              ? 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
              : isJ2MasterSpellTarget
              ? 'ring-2 ring-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.7)]'
              : 'hover:brightness-110'
          }`}
          aria-label={
            isJ2MasterAttackable
              ? `Atacar a ${j2Master?.nombre || 'Soberano Rival'}`
              : `Ver estadísticas de ${bannerTarget?.nombre || 'Soberano Rival'}`
          }
        >
          <div
            className={`w-full h-full rounded-xl overflow-hidden border-2 bg-gradient-to-br from-[#3f0912] via-[#1c060c] to-slate-950 ${
              isEnemyTurn
                ? 'border-red-400'
                : isJ2MasterAttackable
                ? 'border-amber-300'
                : isJ2MasterSpellTarget
                ? 'border-cyan-300'
                : 'border-red-500/75'
            }`}
          >
            <CachedImage
              cacheKey={enemyPortraitCacheKey}
              candidateUrls={enemyPortraitUrls}
              alt={bannerTarget?.nombre || 'Soberano Rival'}
              className="w-full h-full object-cover object-top scale-105"
              fallbackPlaceholder={
                <span className="text-lg flex items-center justify-center h-full text-red-200">
                  👑
                </span>
              }
            />
          </div>
        </button>

        <div className="flex flex-col items-start min-w-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && j2Master && !liveHoveredUnit) {
                hoverActions?.setHoveredUnit(j2Master);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse' && j2Master) {
                hoverActions?.setHoveredUnit((prev) => (prev?.id === j2Master.id ? null : prev));
              }
            }}
            onClick={handleEnemyMasterInteraction}
          className={`pointer-events-auto cursor-pointer bg-gradient-to-r from-[#4f1119] via-[#6e1823] to-[#340a10] text-[#f8f0df] shadow-[0_6px_22px_rgba(2,6,23,0.75)] border-t flex items-center justify-center gap-1.5 max-w-full transition-all active:scale-[0.98] ${
            isShortViewport
              ? 'px-3.5 sm:px-4 py-0.5 min-w-[130px] sm:min-w-[190px]'
              : 'px-3.5 sm:px-5 md:px-6 py-0.5 sm:py-1 min-w-[130px] sm:min-w-[200px] md:min-w-[250px]'
          } ${
            isEnemyTurn
              ? 'border-[#f0c05a] shadow-[0_6px_24px_rgba(120,24,34,0.65),0_0_12px_rgba(218,162,64,0.35)]'
              : isJ2MasterAttackable
              ? 'border-[#f0c05a] shadow-[0_0_20px_rgba(218,162,64,0.45)]'
              : isJ2MasterSpellTarget
              ? 'border-[#e8d6ae] shadow-[0_0_20px_rgba(232,214,174,0.4)]'
              : 'border-[#a3464b]/80 hover:brightness-110'
          }`}
            style={{ clipPath: 'polygon(4% 0, 96% 0, 100% 100%, 0% 100%)' }}
            aria-label={
              isJ2MasterAttackable
                ? `Atacar a ${j2Master?.nombre || 'Soberano Rival'}`
                : `Ver estadísticas de ${bannerTarget?.nombre || 'Soberano Rival'}`
            }
          >
            <h2
              className={`${
                isShortViewport
                  ? 'text-[11px] sm:text-[13px]'
                  : 'text-[11px] sm:text-sm md:text-lg'
              } font-black font-serif tracking-wide text-center drop-shadow uppercase truncate`}
            >
              {bannerTarget?.nombre || 'SOBERANO RIVAL'}
            </h2>
            {isJ2MasterAttackable && j2MasterAttackPreview && (
              <span className="text-[8.5px] sm:text-[10px] px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-mono font-black shrink-0 animate-pulse shadow">
                {j2MasterAttackPreview.willFall
                  ? '💀'
                  : `⚔️-${j2MasterAttackPreview.totalEstimatedDamage}`}
              </span>
            )}
            {isJ2MasterSpellTarget && hechizoEnEspera && (
              <span className="text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded bg-cyan-300 text-slate-950 font-mono font-black shrink-0 animate-pulse shadow">
                {GRIMOIRE_SPELLS_DATA[hechizoEnEspera]?.icon || '✨'}
              </span>
            )}
            {isEnemyTurn && (
              <span className="text-[8px] sm:text-[9.5px] px-1.5 py-0.2 rounded bg-black/55 text-amber-200 font-mono font-black border border-amber-300/75 shrink-0 animate-pulse">
                TURNO RIVAL
              </span>
            )}
          </button>

            <div
              className={`flex flex-wrap items-center pr-2.5 rounded-r-lg border-l-2 border-[#a3464b]/80 ${
                isShortViewport
                  ? 'gap-2 mt-0.5 pl-2 py-0.2'
                  : 'gap-2 sm:gap-3 mt-1 pl-2 sm:pl-3 py-0.5'
              }`}
              style={{ backgroundColor: 'rgba(10, 16, 30, 0.86)' }}
            >
              {targetAffinities.map((stat) => (
                <div key={stat.label} className="flex items-center gap-0.5 sm:gap-1 -skew-x-12">
                  <span
                    className={`${
                      isShortViewport ? 'text-[10px] sm:text-[11px]' : 'text-[10px] sm:text-xs md:text-sm'
                    } font-black ${
                      stat.status === 'up'
                        ? 'text-[#f0d9a3]'
                        : stat.status === 'down'
                        ? 'text-rose-300/95'
                        : 'text-[#bfb39d]'
                    }`}
                  >
                    {stat.label}
                  </span>
                  <span className="text-[9px] sm:text-[11px] font-extrabold text-[#f5efe2] tracking-tighter">
                    {stat.value}
                  </span>
                </div>
              ))}
            </div>
        </div>
      </div>

      {enemySummonedUnits.length > 0 && (
        <div
          className={`pointer-events-auto ${
            isShortViewport ? 'mt-1 pl-0.5' : 'mt-1.5 pl-1'
          } flex items-center gap-1 sm:gap-1.5 max-w-full overflow-x-auto pb-0.5 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {enemySummonedUnits.map((enemy) => {
            const hpPct = Math.max(
              0,
              Math.min(100, (enemy.hpActual / Math.max(1, enemy.hpMax)) * 100)
            );
            const portraitUrls = getCombatUnitPortraitUrls(enemy, currentOpponentId);
            const cacheKey = getCombatUnitPortraitCacheKey(enemy, currentOpponentId);
            const isInspected = liveHoveredUnit?.id === enemy.id;
            const attackPreview = enemySummonPreviews.get(enemy.id) ?? null;
            const isAttackable = Boolean(attackPreview);
            const isSpellTarget = isEnemyValidSpellTarget(enemy);
            const shields = getUnitShieldCharges(enemy);
            const hasOrbs = (enemy.equippedOrbs || enemy.orbs || []).length > 0;
            const isFrozen = Boolean(enemy.isFrozen || (enemy.frozenTurns || 0) > 0);
            const thumbW = isShortViewport ? 46 : isCompactHud ? 46 : 56;
            const thumbH = isShortViewport ? 44 : isCompactHud ? 50 : 60;

            return (
              <button
                key={enemy.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    hoverActions?.setHoveredUnit(enemy);
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    hoverActions?.setHoveredUnit((prev) =>
                      prev?.id === enemy.id ? null : prev
                    );
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hechizoEnEspera && activeTurn && !isActionLocked && !invocacionPendiente) {
                    hoverActions?.setHoveredUnit(null);
                    onSelectUnit?.(enemy);
                    return;
                  }
                  if (isAttackable) {
                    hoverActions?.setHoveredUnit(null);
                    onSelectUnit?.(enemy);
                    return;
                  }
                  gameAudio.playCrispClick();
                  hoverActions?.setHoveredUnit((prev) =>
                    prev?.id === enemy.id ? null : enemy
                  );
                }}
                className={`relative shrink-0 rounded-lg overflow-hidden border-2 transition-all duration-150 cursor-pointer active:scale-95 bg-[#12060c]/95 shadow-lg ${
                  isAttackable
                    ? 'border-amber-300 ring-2 ring-rose-500/90 shadow-[0_0_16px_rgba(244,63,94,0.85)] hover:scale-105'
                    : isSpellTarget
                    ? 'border-cyan-300 ring-2 ring-cyan-400/80 shadow-[0_0_14px_rgba(34,211,238,0.75)] hover:scale-105'
                    : isInspected
                    ? 'border-white ring-2 ring-rose-400/90 scale-105 shadow-[0_0_14px_rgba(244,63,94,0.7)]'
                    : enemy.esAscendido
                    ? 'border-purple-400/85 hover:border-purple-200 hover:scale-105'
                    : 'border-rose-500/70 hover:border-rose-300 hover:scale-105'
                }`}
                style={{ width: thumbW, height: thumbH }}
                aria-label={
                  isAttackable
                    ? `Atacar a ${enemy.nombre} (${enemy.hpActual}/${enemy.hpMax} HP, ${enemy.daño} ATK)`
                    : isSpellTarget
                    ? `Lanzar hechizo sobre ${enemy.nombre}`
                    : `Ver estadísticas de ${enemy.nombre} (${enemy.hpActual}/${enemy.hpMax} HP, ${enemy.daño} ATK)`
                }
                title={`${enemy.nombre} • HP ${enemy.hpActual}/${enemy.hpMax} • ATK ${enemy.daño}${
                  isAttackable ? ' • Clic para atacar' : ' • Clic para ver estadísticas'
                }`}
              >
                <CachedImage
                  cacheKey={cacheKey}
                  candidateUrls={portraitUrls}
                  alt={enemy.nombre}
                  className="w-full h-full object-cover object-top scale-105"
                  fallbackPlaceholder={
                    <span className="text-sm flex items-center justify-center h-full text-rose-200">
                      {enemy.esAscendido ? '⚡' : '🛡️'}
                    </span>
                  }
                />

                <div className="absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/95 via-black/75 to-transparent pointer-events-none" />

                {isAttackable && attackPreview ? (
                  <span className="absolute top-0.5 left-0.5 z-10 px-1 py-0.2 rounded bg-gradient-to-r from-rose-600 to-amber-500 text-white font-mono font-black text-[8px] sm:text-[8.5px] leading-none shadow-[0_0_8px_rgba(244,63,94,0.9)] animate-pulse pointer-events-none">
                    {attackPreview.willFall ? '💀' : `⚔️-${attackPreview.totalEstimatedDamage}`}
                  </span>
                ) : isSpellTarget && hechizoEnEspera ? (
                  <span className="absolute top-0.5 left-0.5 z-10 px-1 py-0.2 rounded bg-cyan-400 text-slate-950 font-mono font-black text-[8.5px] leading-none shadow animate-pulse pointer-events-none">
                    {GRIMOIRE_SPELLS_DATA[hechizoEnEspera]?.icon || '✨'}
                  </span>
                ) : isFrozen ? (
                  <span className="absolute top-0.5 left-0.5 z-10 px-0.5 rounded bg-sky-950/90 border border-sky-400/70 text-[8px] leading-none pointer-events-none">
                    ❄️
                  </span>
                ) : shields > 0 ? (
                  <span className="absolute top-0.5 left-0.5 z-10 px-0.5 rounded bg-emerald-950/90 border border-emerald-400/70 text-[8px] text-emerald-200 font-mono font-bold leading-none pointer-events-none">
                    🛡️{shields > 1 ? shields : ''}
                  </span>
                ) : (enemy.bonusDamageNextTurn || 0) > 0 ? (
                  <span className="absolute top-0.5 left-0.5 z-10 px-0.5 rounded bg-orange-950/90 border border-orange-400/70 text-[8px] leading-none pointer-events-none">
                    🔥
                  </span>
                ) : null}

                <span
                  className={`absolute top-0.5 right-0.5 z-10 px-1 py-0.2 rounded font-mono font-black text-[7.5px] sm:text-[8px] leading-none border pointer-events-none ${
                    enemy.esAscendido
                      ? 'bg-purple-950/90 text-purple-200 border-purple-400/70'
                      : 'bg-black/80 text-rose-200 border-rose-500/45'
                  }`}
                >
                  {enemy.esAscendido ? 'T' : `L${enemy.nivel}`}
                  {hasOrbs ? '•' : ''}
                </span>

                <div className="absolute inset-x-0.5 bottom-0.5 z-10 flex flex-col gap-0.5 pointer-events-none">
                  <div className="flex items-center justify-between px-0.5 leading-none font-mono font-black drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                    <span
                      className={`text-[8.5px] sm:text-[9.5px] tracking-tighter ${
                        enemy.hpActual <= Math.ceil(enemy.hpMax * 0.35)
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {enemy.hpActual}
                    </span>
                    <span className="text-[8px] sm:text-[9px] text-rose-300 tracking-tighter">
                      A{enemy.daño}
                    </span>
                  </div>
                  <div className="w-full h-[3px] rounded-full bg-slate-950/95 border border-rose-950/80 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 to-red-400 transition-all duration-300"
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {bannerAttackPreview && bannerTarget && (
        <div className="mt-1 ml-1.5 sm:ml-3 px-2.5 py-0.5 bg-rose-950/90 border border-rose-400/85 text-white shadow-[0_0_18px_rgba(244,63,94,0.45)] -skew-x-12 animate-pulse">
          <div className="skew-x-12 flex items-center gap-1.5 text-[9.5px] sm:text-xs font-bold">
            <span className="text-rose-300 font-serif font-black">⚔️ ATAQUE:</span>
            <span className="text-amber-300 font-mono">
              -{bannerAttackPreview.totalEstimatedDamage} HP
            </span>
            <span className="text-slate-300">→</span>
            <span
              className={
                bannerAttackPreview.willFall
                  ? 'text-red-400 font-black'
                  : bannerAttackPreview.resurrectionKind
                  ? 'text-orange-300 font-black'
                  : 'text-emerald-300 font-black'
              }
            >
              {bannerAttackPreview.resurrectionKind === 'PHOENIX'
                ? '10 HP (RENACE 🔥)'
                : bannerAttackPreview.resurrectionKind === 'SHADOW_ORB'
                ? '1 HP (RENACE 🌑)'
                : `${bannerAttackPreview.remainingHp} HP${
                    bannerAttackPreview.willFall ? ' (CAERÁ)' : ''
                  }`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
});

const BattleHudInner = ({
  units,
  selectedUnitId = null,
  selectedUnit = null,
  cellAtq = [],
  onSelectUnit,
  currentOpponentId = 'default',
  jugadorActivo,
  mana,
  playerName,
  dadosLanzados,
  rollingDiceAnimation,
  isActionLocked = false,
  onRollDice,
  invocacionPendiente,
  nivelPendiente = 0,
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
  cityTimeOfDay,
  battleCameraMode,
  setBattleCameraMode,
  boardRotation,
  setBoardRotation,
  manualHideHealthBars,
  setManualHideHealthBars,
  creatureMode: propCreatureMode,
  setCreatureMode: propSetCreatureMode,
  fichas,
  onSummonBankedCrest,
  isLogOpen: propIsLogOpen,
  setIsLogOpen: propSetIsLogOpen,
  combatLog: propCombatLog,
  GRIMOIRE_SPELLS_DATA,
  onOpenGameMenu,
  isKeyboardActive = true,
}: BattleHudProps) => {
    const isRetireLocked =
      !isTutorialBattle &&
      !isAlleyBattle &&
      campaignPhase === 'TOURNAMENT' &&
      !isSurvivalMode &&
      !isGladiatorDuelMode;
    const isAndroid = isAndroidDevice();
    const hudPanelBlur = isAndroid ? '' : 'backdrop-blur-md';
    const lastInputDevice = useLastInputDevice();
    const isGamepad = lastInputDevice === 'gamepad';
    const isTouchInput = lastInputDevice === 'touch';
    const keybindings = useKeybindings();
    const keyLabels = useMemo(
      () => ({
        rollDice: formatKeyLabel(keybindings.combat_roll_dice),
        passTurn: formatKeyLabel(keybindings.combat_pass_turn),
        grimoire: formatKeyLabel(keybindings.combat_grimoire),
        reserve: formatKeyLabel(keybindings.combat_reserve),
        undo: formatKeyLabel(keybindings.combat_undo),
        special: formatKeyLabel(keybindings.combat_special),
        rotateLeft: formatKeyLabel(keybindings.combat_rotate_left),
        rotateRight: formatKeyLabel(keybindings.combat_rotate_right),
        history: formatKeyLabel(keybindings.combat_history),
        weather: formatKeyLabel(keybindings.combat_weather),
        retire: formatKeyLabel(keybindings.combat_retire),
      }),
      [keybindings]
    );
    const rotateArcPathId = useId();

    const ctxLog = useBattleLog();
    const { setIsLogOpen: ctxSetIsLogOpen } = useBattleFeedbackActions();
    const ctxCameraState = useCombatCameraState();
    const ctxCameraActions = useCombatCameraActions();
    const isCreatureModeActive = propCreatureMode ?? ctxCameraState.creatureMode;
    const hoverActions = useCombatHoverActions();
    const hudPrefs = useCombatHudPrefs();
    const { isHudLayoutEditorOpen, setIsHudLayoutEditorOpen } = useCombatHudEditor();
    const { setActiveHudDrawer } = useCombatHudDrawer();

    const isLogOpen = propIsLogOpen ?? ctxLog.isLogOpen;
    const combatLog = propCombatLog ?? ctxLog.combatLog;
    const setIsLogOpen = propSetIsLogOpen ?? ctxSetIsLogOpen;

    const [activeRadialDrawer, setActiveRadialDrawer] = useState<'none' | 'grimoire' | 'crests'>(
      'none'
    );
    const [inspectedSpellId, setInspectedSpellId] = useState<string | null>(null);
    const [isWeatherInfoOpen, setIsWeatherInfoOpen] = useState(false);
    const weatherInfoContainerRef = useRef<HTMLDivElement>(null);
    const [hudEditorTarget, setHudEditorTarget] = useState<HudEditorTarget>('wheel');
    const dragStateRef = useRef<{
      target: HudEditorTarget;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startLeftPx: number;
      startBottomPx: number;
    } | null>(null);

    useEffect(() => {
      if (hechizoEnEspera) {
        setInspectedSpellId(null);
        setActiveRadialDrawer('none');
      }
    }, [hechizoEnEspera]);

    useEffect(() => {
      if (jugadorActivo !== 1 || invocacionPendiente) {
        setActiveRadialDrawer('none');
      }
    }, [jugadorActivo, invocacionPendiente]);

    useEffect(() => {
      if (isHudLayoutEditorOpen) {
        setActiveRadialDrawer('none');
        setIsLogOpen(false);
        setIsWeatherInfoOpen(false);
        setHudEditorTarget('wheel');
      }
    }, [isHudLayoutEditorOpen, setIsLogOpen]);

    useEffect(() => {
      if (!isWeatherInfoOpen) return;
      const handleOutsidePointerDown = (e: PointerEvent) => {
        const container = weatherInfoContainerRef.current;
        if (container && e.target instanceof Node && container.contains(e.target)) {
          return;
        }
        setIsWeatherInfoOpen(false);
      };
      window.addEventListener('pointerdown', handleOutsidePointerDown, true);
      return () => window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    }, [isWeatherInfoOpen]);

    const currentHudDrawer: ActiveCombatHudDrawer = hechizoEnEspera
      ? 'spell_aim'
      : jugadorActivo === 1 && activeRadialDrawer !== 'none'
      ? activeRadialDrawer
      : isLogOpen
      ? 'log'
      : 'none';

    useEffect(() => {
      setActiveHudDrawer(currentHudDrawer);
    }, [currentHudDrawer, setActiveHudDrawer]);

    useEffect(() => {
      return () => {
        setActiveHudDrawer('none');
      };
    }, [setActiveHudDrawer]);

    const isOutnumbered = useMemo(() => {
      let playerUnitsCount = 0;
      let enemyUnitsCount = 0;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.esMaestra || u.hpActual <= 0) continue;
        if (u.dueño === 1) playerUnitsCount++;
        else if (u.dueño === 2) enemyUnitsCount++;
      }
      return enemyUnitsCount > playerUnitsCount;
    }, [units]);

    const totalBankedCount = useMemo(
      () => CREST_LEVELS.reduce((acc, lvl) => acc + (fichas.J1[lvl] || 0), 0),
      [fichas.J1]
    );

    const inspectedSpell = useMemo(
      () => (inspectedSpellId ? GRIMOIRE_SPELLS_DATA[inspectedSpellId] ?? null : null),
      [inspectedSpellId, GRIMOIRE_SPELLS_DATA]
    );

    // Lista derecha de unidades del jugador (Soberano primero + criaturas desplegadas)
    const playerPartyMembers = useMemo(() => {
      const myUnits = units.filter((u) => u.dueño === 1);
      myUnits.sort((a, b) => {
        if (a.esMaestra !== b.esMaestra) return a.esMaestra ? -1 : 1;
        return b.nivel - a.nivel || b.hpActual - a.hpActual;
      });
      return myUnits;
    }, [units]);

    const enemySummonCount = useMemo(
      () => units.filter((u) => u.dueño === 2 && !u.esMaestra && u.hpActual > 0).length,
      [units]
    );

    const hudLayout = useCombatHudLayout(
      playerPartyMembers.length,
      isTouchInput,
      enemySummonCount
    );

    const spaceRightOfWheel =
      hudLayout.vw -
      (hudLayout.wheelLeftPx + hudLayout.wheelVisualWidth + hudLayout.rightRailWidth + 24);
    const spaceLeftOfWheel = hudLayout.wheelLeftPx - 20;
    const drawerFitsRight = spaceRightOfWheel >= 208;
    const drawerFitsLeft = !drawerFitsRight && spaceLeftOfWheel >= 208;
    const drawerWidthPx = drawerFitsRight
      ? Math.min(256, Math.max(204, spaceRightOfWheel - 8))
      : drawerFitsLeft
      ? Math.min(256, Math.max(204, spaceLeftOfWheel - 8))
      : Math.min(264, Math.max(200, hudLayout.vw - 28));
    const drawerStackLeftPx = Math.max(
      12,
      Math.min(hudLayout.wheelLeftPx, hudLayout.vw - drawerWidthPx - 12)
    );
    const shortcutsEstWidth = isTouchInput ? 176 : 186;
    const spaceRightOfShortcuts =
      hudLayout.vw - (hudLayout.shortcutsLeftPx + shortcutsEstWidth) - 20;
    const spaceLeftOfShortcuts = hudLayout.shortcutsLeftPx - 20;
    const spellAimPosStyle: React.CSSProperties =
      hudLayout.shortcutsLeftPx < hudLayout.vw * 0.45 && spaceRightOfShortcuts >= 215
        ? {
            right: 10,
            bottom: 8,
            maxWidth: Math.min(390, spaceRightOfShortcuts),
          }
        : hudLayout.shortcutsLeftPx >= hudLayout.vw * 0.45 && spaceLeftOfShortcuts >= 215
        ? {
            left: 10,
            bottom: 8,
            maxWidth: Math.min(390, spaceLeftOfShortcuts),
          }
        : {
            left: '50%',
            transform: 'translateX(-50%)',
            bottom: hudLayout.bottomBarHeight + 8,
            maxWidth: Math.max(220, hudLayout.vw - 16),
          };

    const spaceAboveWheel =
      hudLayout.vh - hudLayout.topSafePx - (hudLayout.wheelBottomPx + hudLayout.wheelVisualHeight) - 14;
    const drawerPosStyle: React.CSSProperties = drawerFitsRight
      ? {
          left: hudLayout.wheelLeftPx + hudLayout.wheelVisualWidth + 12,
          bottom: Math.min(hudLayout.wheelBottomPx, Math.max(hudLayout.bottomBarHeight + 10, 14)),
          width: drawerWidthPx,
          maxHeight: Math.max(150, hudLayout.vh - hudLayout.topSafePx - hudLayout.bottomBarHeight - 18),
        }
      : drawerFitsLeft
      ? {
          left: Math.max(12, hudLayout.wheelLeftPx - drawerWidthPx - 12),
          bottom: Math.min(hudLayout.wheelBottomPx, Math.max(hudLayout.bottomBarHeight + 10, 14)),
          width: drawerWidthPx,
          maxHeight: Math.max(150, hudLayout.vh - hudLayout.topSafePx - hudLayout.bottomBarHeight - 18),
        }
      : spaceAboveWheel >= 135
      ? {
          left: drawerStackLeftPx,
          bottom: hudLayout.wheelBottomPx + hudLayout.wheelVisualHeight + 8,
          width: drawerWidthPx,
          maxHeight: Math.max(135, spaceAboveWheel),
        }
      : {
          left: drawerStackLeftPx,
          top: hudLayout.topSafePx + 6,
          width: drawerWidthPx,
          maxHeight: Math.max(135, hudLayout.vh - hudLayout.topSafePx - hudLayout.bottomBarHeight - 16),
        };

    const handleBankCrestClick = useCallback(() => {
      if (isActionLocked) return;
      onBankCrest();
    }, [isActionLocked, onBankCrest]);

    const handleCancelInvocationClick = useCallback(() => {
      if (isActionLocked) return;
      onCancelInvocation();
    }, [isActionLocked, onCancelInvocation]);

    const handleSummonWithManaClick = useCallback(() => {
      if (isActionLocked) return;
      onSummonWithMana();
    }, [isActionLocked, onSummonWithMana]);

    const handleUndoMoveClick = useCallback(() => {
      if (isActionLocked) return;
      onUndoMove();
    }, [isActionLocked, onUndoMove]);

    const handleCloseInspectedSpell = useCallback(() => {
      setInspectedSpellId(null);
    }, []);

    const handleToggleGrimoireDrawer = useCallback(() => {
      gameAudio.playCrispClick();
      if (hechizoEnEspera) {
        onCancelSpell();
        return;
      }
      setIsLogOpen(false);
      setActiveRadialDrawer((prev) => (prev === 'grimoire' ? 'none' : 'grimoire'));
    }, [hechizoEnEspera, onCancelSpell, setIsLogOpen]);

    const handleToggleCrestsDrawer = useCallback(() => {
      if (hechizoEnEspera) {
        gameAudio.playErrorBuzz();
        return;
      }
      gameAudio.playCrispClick();
      setIsLogOpen(false);
      setActiveRadialDrawer((prev) => (prev === 'crests' ? 'none' : 'crests'));
    }, [hechizoEnEspera, setIsLogOpen]);

    const handleToggleLog = useCallback(() => {
      gameAudio.playCrispClick();
      setActiveRadialDrawer('none');
      setIsLogOpen((prev) => !prev);
    }, [setIsLogOpen]);

    const handleQuickCameraCycle = useCallback(() => {
      gameAudio.playCrispClick();
      if (isCreatureModeActive) {
        if (propSetCreatureMode) propSetCreatureMode(false);
        else ctxCameraActions?.setCreatureMode(false);
        return;
      }
      if (setBattleCameraMode) {
        setBattleCameraMode((prev) =>
          prev === 'TACTICAL' ? 'ISOMETRIC' : prev === 'ISOMETRIC' ? 'CINEMATIC' : 'TACTICAL'
        );
      } else {
        ctxCameraActions?.cycleCameraMode();
      }
    }, [isCreatureModeActive, propSetCreatureMode, setBattleCameraMode, ctxCameraActions]);

    const handleRotateBoardLeft = useCallback(() => {
      gameAudio.playCrispClick();
      if (setBoardRotation) setBoardRotation((prev) => prev - Math.PI / 3);
      else ctxCameraActions?.rotateLeft();
    }, [setBoardRotation, ctxCameraActions]);

    const handleRotateBoardRight = useCallback(() => {
      gameAudio.playCrispClick();
      if (setBoardRotation) setBoardRotation((prev) => prev + Math.PI / 3);
      else ctxCameraActions?.rotateRight();
    }, [setBoardRotation, ctxCameraActions]);

    const handleResetBoardRotation = useCallback(() => {
      gameAudio.playCrispClick();
      if (setBoardRotation) setBoardRotation(0);
      else ctxCameraActions?.resetRotation();
    }, [setBoardRotation, ctxCameraActions]);

    const handleToggleHealthBarsShortcut = useCallback(() => {
      gameAudio.playCrispClick();
      if (setManualHideHealthBars) setManualHideHealthBars((prev) => !prev);
      else ctxCameraActions?.toggleHealthBars();
    }, [setManualHideHealthBars, ctxCameraActions]);

    const handleToggleCreatureModeShortcut = useCallback(() => {
      gameAudio.playCrispClick();
      if (propSetCreatureMode) propSetCreatureMode((prev) => !prev);
      else ctxCameraActions?.toggleCreatureMode();
    }, [propSetCreatureMode, ctxCameraActions]);

    const activeTurn = jugadorActivo === 1;

    const handleHudDragStart = useCallback(
      (target: HudEditorTarget, e: React.PointerEvent<HTMLDivElement>) => {
        if (!isHudLayoutEditorOpen) return;
        e.preventDefault();
        e.stopPropagation();
        setHudEditorTarget(target);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) {}
        dragStateRef.current = {
          target,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startLeftPx:
            target === 'wheel' ? hudLayout.wheelLeftPx : hudLayout.shortcutsLeftPx,
          startBottomPx:
            target === 'wheel' ? hudLayout.wheelBottomPx : hudLayout.shortcutsBottomPx,
        };
      },
      [
        isHudLayoutEditorOpen,
        hudLayout.wheelLeftPx,
        hudLayout.wheelBottomPx,
        hudLayout.shortcutsLeftPx,
        hudLayout.shortcutsBottomPx,
      ]
    );

    const handleHudDragMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragStateRef.current;
        if (!drag || !isHudLayoutEditorOpen || drag.pointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        const dx = e.clientX - drag.startClientX;
        const dy = e.clientY - drag.startClientY;

        if (drag.target === 'wheel') {
          const nextLeft = Math.max(
            hudLayout.wheelMinLeftPx,
            Math.min(hudLayout.wheelMaxLeftPx, drag.startLeftPx + dx)
          );
          const nextBottom = Math.max(
            hudLayout.wheelMinBottomPx,
            Math.min(hudLayout.wheelMaxBottomPx, drag.startBottomPx - dy)
          );
          const spanX = Math.max(1, hudLayout.wheelMaxLeftPx - hudLayout.wheelMinLeftPx);
          const spanY = Math.max(1, hudLayout.wheelMaxBottomPx - hudLayout.wheelMinBottomPx);
          updateCombatHudPrefs({
            wheelAnchor: {
              leftRatio: Math.max(0, Math.min(1, (nextLeft - hudLayout.wheelMinLeftPx) / spanX)),
              bottomRatio: Math.max(
                0,
                Math.min(1, (nextBottom - hudLayout.wheelMinBottomPx) / spanY)
              ),
            },
          });
        } else {
          const nextLeft = Math.max(
            hudLayout.shortcutsMinLeftPx,
            Math.min(hudLayout.shortcutsMaxLeftPx, drag.startLeftPx + dx)
          );
          const nextBottom = Math.max(
            hudLayout.shortcutsMinBottomPx,
            Math.min(hudLayout.shortcutsMaxBottomPx, drag.startBottomPx - dy)
          );
          const spanX = Math.max(1, hudLayout.shortcutsMaxLeftPx - hudLayout.shortcutsMinLeftPx);
          const spanY = Math.max(
            1,
            hudLayout.shortcutsMaxBottomPx - hudLayout.shortcutsMinBottomPx
          );
          updateCombatHudPrefs({
            shortcutsAnchor: {
              leftRatio: Math.max(
                0,
                Math.min(1, (nextLeft - hudLayout.shortcutsMinLeftPx) / spanX)
              ),
              bottomRatio: Math.max(
                0,
                Math.min(1, (nextBottom - hudLayout.shortcutsMinBottomPx) / spanY)
              ),
            },
          });
        }
      },
      [isHudLayoutEditorOpen, hudLayout]
    );

    const handleHudDragEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      dragStateRef.current = null;
    }, []);

    useEscapeLayer({
      enabled:
        isKeyboardActive &&
        (isHudLayoutEditorOpen ||
          isWeatherInfoOpen ||
          activeRadialDrawer !== 'none' ||
          isLogOpen ||
          Boolean(inspectedSpellId)),
      priority: ESCAPE_PRIORITY.HUD_OVERLAY,
      onEscape: (_e, control) => {
        control.consume();
        gameAudio.playCrispClick();
        if (isHudLayoutEditorOpen) {
          setIsHudLayoutEditorOpen(false);
          return;
        }
        if (isWeatherInfoOpen) {
          setIsWeatherInfoOpen(false);
          return;
        }
        if (inspectedSpellId) {
          setInspectedSpellId(null);
          return;
        }
        if (activeRadialDrawer !== 'none') {
          setActiveRadialDrawer('none');
          return;
        }
        if (isLogOpen) {
          setIsLogOpen(false);
        }
      },
    });

    useEffect(() => {
      if (!isKeyboardActive) return;

      const handleBattleKeyDown = (e: KeyboardEvent) => {
        if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
        if (hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.COMBAT_MODAL)) return;

        const targetEl =
          (e.target as HTMLElement | null) || (document.activeElement as HTMLElement | null);
        if (isEditableEventTarget(targetEl)) {
          return;
        }

        const key = normalizeEventKey(e.key);
        const isExplicitlyBound = isKeyBoundInScope(key, 'combat', keybindings);
        const matchesAction = (actionKey: string, legacyAliases?: readonly string[]): boolean => {
          if (key === actionKey) return true;
          if (!isExplicitlyBound && legacyAliases && legacyAliases.includes(key)) {
            return true;
          }
          return false;
        };

        // Atajos globales de HUD disponibles en todo momento durante el combate
        if (matchesAction(keybindings.combat_history)) {
          e.preventDefault();
          handleToggleLog();
          return;
        }
        if (matchesAction(keybindings.combat_camera)) {
          e.preventDefault();
          handleQuickCameraCycle();
          return;
        }
        if (matchesAction(keybindings.combat_rotate_left)) {
          e.preventDefault();
          handleRotateBoardLeft();
          return;
        }
        if (matchesAction(keybindings.combat_rotate_right, ['t'])) {
          e.preventDefault();
          handleRotateBoardRight();
          return;
        }
        if (matchesAction(keybindings.combat_health_bars)) {
          e.preventDefault();
          handleToggleHealthBarsShortcut();
          return;
        }
        if (matchesAction(keybindings.combat_creature_mode)) {
          e.preventDefault();
          handleToggleCreatureModeShortcut();
          return;
        }
        if (matchesAction(keybindings.combat_weather)) {
          e.preventDefault();
          gameAudio.playCrispClick();
          setIsWeatherInfoOpen((prev) => !prev);
          return;
        }
        if (matchesAction(keybindings.combat_reset_rotation, ['home'])) {
          e.preventDefault();
          handleResetBoardRotation();
          return;
        }
        if (matchesAction(keybindings.combat_retire) && !isRetireLocked) {
          e.preventDefault();
          onRetire();
          return;
        }

        if (!activeTurn) return;

        // Evitar que Espacio/Enter re-dispare un botón que quedó enfocado por clic previo
        const focusedButton = targetEl?.closest('button') as HTMLButtonElement | null;

        // Tirar dados: tecla configurada (por defecto F), o alias clásicos Enter / A si no están reasignados
        if (matchesAction(keybindings.combat_roll_dice, ['a', 'enter'])) {
          if (key === 'enter' && focusedButton) {
            return;
          }
          if (
            !dadosLanzados &&
            !rollingDiceAnimation &&
            !isActionLocked &&
            !invocacionPendiente &&
            !hechizoEnEspera
          ) {
            e.preventDefault();
            setInspectedSpellId(null);
            setActiveRadialDrawer('none');
            onRollDice();
            return;
          }
          if (key === keybindings.combat_roll_dice) {
            if (invocacionPendiente && !esTransmutacionDirecta && !isBankedSummonPending) {
              e.preventDefault();
              handleBankCrestClick();
            } else if (invocacionPendiente && (esTransmutacionDirecta || isBankedSummonPending)) {
              e.preventDefault();
              handleCancelInvocationClick();
            } else if (!invocacionPendiente && !hechizoEnEspera && mana.J1 >= 4 && isOutnumbered) {
              e.preventDefault();
              handleSummonWithManaClick();
            }
            return;
          }
          return;
        }

        // Pasar turno: tecla configurada (por defecto Espacio) o B como alias clásico
        if (matchesAction(keybindings.combat_pass_turn, ['b'])) {
          e.preventDefault();
          if (focusedButton && typeof focusedButton.blur === 'function') {
            focusedButton.blur();
          }
          if (!isActionLocked) {
            onPassTurn();
          }
          return;
        }

        // Grimorio: tecla configurada (por defecto G) o Y como alias clásico
        if (matchesAction(keybindings.combat_grimoire, ['y'])) {
          e.preventDefault();
          handleToggleGrimoireDrawer();
          return;
        }

        // Reserva: tecla configurada (por defecto Tab) o X como alias clásico
        if (matchesAction(keybindings.combat_reserve, ['x'])) {
          e.preventDefault();
          if (!hechizoEnEspera) {
            handleToggleCrestsDrawer();
          }
          return;
        }

        if (matchesAction(keybindings.combat_undo, ['backspace'])) {
          if (lastPlayerMoveAction) {
            e.preventDefault();
            handleUndoMoveClick();
          }
          return;
        }

        // Acción Especial (Guardar +3M / Cancelar Inv. / Transmutar 4M)
        if (matchesAction(keybindings.combat_special)) {
          if (invocacionPendiente && !esTransmutacionDirecta && !isBankedSummonPending) {
            e.preventDefault();
            handleBankCrestClick();
            return;
          }
          if (invocacionPendiente && (esTransmutacionDirecta || isBankedSummonPending)) {
            e.preventDefault();
            handleCancelInvocationClick();
            return;
          }
          if (!invocacionPendiente && !hechizoEnEspera && mana.J1 >= 4 && isOutnumbered) {
            e.preventDefault();
            handleSummonWithManaClick();
            return;
          }
          return;
        }

        // Teclas numéricas 1-6 para seleccionar hechizo o ficha en reserva cuando el submenú está abierto
        if (/^[1-6]$/.test(key)) {
          const num = parseInt(key, 10);
          if (activeRadialDrawer === 'grimoire' && !hechizoEnEspera && !invocacionPendiente && !isActionLocked) {
            const spellId = equippedSpells[num - 1];
            const spell = spellId ? GRIMOIRE_SPELLS_DATA[spellId] : undefined;
            if (spell && mana.J1 >= spell.cost) {
              e.preventDefault();
              setInspectedSpellId(null);
              setActiveRadialDrawer('none');
              onSelectSpell(spell.id);
            }
          } else if (activeRadialDrawer === 'crests' && !invocacionPendiente && !isActionLocked) {
            const count = fichas.J1[num] || 0;
            if (count > 0) {
              e.preventDefault();
              setActiveRadialDrawer('none');
              onSummonBankedCrest(num);
            }
          }
        }
      };

      window.addEventListener('keydown', handleBattleKeyDown);
      return () => window.removeEventListener('keydown', handleBattleKeyDown);
    }, [
      isKeyboardActive,
      activeTurn,
      dadosLanzados,
      rollingDiceAnimation,
      isActionLocked,
      invocacionPendiente,
      esTransmutacionDirecta,
      isBankedSummonPending,
      mana.J1,
      isOutnumbered,
      lastPlayerMoveAction,
      activeRadialDrawer,
      hechizoEnEspera,
      equippedSpells,
      GRIMOIRE_SPELLS_DATA,
      fichas.J1,
      playerPartyMembers,
      selectedUnitId,
      onRollDice,
      onPassTurn,
      onSelectSpell,
      onSummonBankedCrest,
      onSelectUnit,
      handleToggleLog,
      handleQuickCameraCycle,
      handleToggleGrimoireDrawer,
      handleToggleCrestsDrawer,
      handleUndoMoveClick,
      handleBankCrestClick,
      handleCancelInvocationClick,
      handleSummonWithManaClick,
      handleRotateBoardLeft,
      handleRotateBoardRight,
      handleResetBoardRotation,
      handleToggleHealthBarsShortcut,
      handleToggleCreatureModeShortcut,
      isRetireLocked,
      onRetire,
      keybindings,
    ]);

    // Lectura edge-triggered de mando (Gamepad API) alineada 1:1 con los iconos del HUD en modo gamepad
    const gamepadActionsRef = useRef({
      activeTurn,
      dadosLanzados,
      rollingDiceAnimation,
      isActionLocked,
      invocacionPendiente,
      esTransmutacionDirecta,
      isBankedSummonPending,
      manaJ1: mana.J1,
      isOutnumbered,
      lastPlayerMoveAction,
      activeRadialDrawer,
      isLogOpen,
      hechizoEnEspera,
      isRetireLocked,
      onRollDice,
      onPassTurn,
      onCancelSpell,
      onRetire,
      handleToggleLog,
      handleQuickCameraCycle,
      handleToggleGrimoireDrawer,
      handleToggleCrestsDrawer,
      handleUndoMoveClick,
      handleBankCrestClick,
      handleCancelInvocationClick,
      handleSummonWithManaClick,
      handleRotateBoardLeft,
      handleRotateBoardRight,
      handleToggleCreatureModeShortcut,
      setActiveRadialDrawer,
      setIsLogOpen,
      setInspectedSpellId,
    });
    gamepadActionsRef.current = {
      activeTurn,
      dadosLanzados,
      rollingDiceAnimation,
      isActionLocked,
      invocacionPendiente,
      esTransmutacionDirecta,
      isBankedSummonPending,
      manaJ1: mana.J1,
      isOutnumbered,
      lastPlayerMoveAction,
      activeRadialDrawer,
      isLogOpen,
      hechizoEnEspera,
      isRetireLocked,
      onRollDice,
      onPassTurn,
      onCancelSpell,
      onRetire,
      handleToggleLog,
      handleQuickCameraCycle,
      handleToggleGrimoireDrawer,
      handleToggleCrestsDrawer,
      handleUndoMoveClick,
      handleBankCrestClick,
      handleCancelInvocationClick,
      handleSummonWithManaClick,
      handleRotateBoardLeft,
      handleRotateBoardRight,
      handleToggleCreatureModeShortcut,
      setActiveRadialDrawer,
      setIsLogOpen,
      setInspectedSpellId,
    };

    useEffect(() => {
      if (!isKeyboardActive) return;
      const prevPressed = new Array<boolean>(16).fill(false);
      let wasConnected = false;
      let wasModalBlocked = hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.COMBAT_MODAL);
      let rafId = 0;

      const syncPressedState = (gp: Gamepad) => {
        for (let i = 0; i < prevPressed.length; i++) {
          const btn = gp.buttons[i];
          prevPressed[i] = Boolean(btn && (btn.pressed || btn.value > 0.55));
        }
      };

      const pollCombatGamepad = () => {
        if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
          const pads = navigator.getGamepads();
          const gp = pads ? pads[0] || pads[1] || pads[2] || pads[3] : null;
          if (gp && gp.connected) {
            const isModalBlocked = hasActiveEscapeLayerAtLeast(ESCAPE_PRIORITY.COMBAT_MODAL);

            // Sincronizar siempre el estado físico real del mando al conectar, mientras haya un
            // modal de combate abierto y en el frame exacto de cierre para evitar falsos flancos
            // y exigir que cualquier botón mantenido se libere antes de disparar acciones.
            if (!wasConnected || isModalBlocked || wasModalBlocked) {
              syncPressedState(gp);
              wasConnected = true;
              wasModalBlocked = isModalBlocked;
            } else {
              const act = gamepadActionsRef.current;
              const isJustPressed = (idx: number): boolean => {
                const btn = gp.buttons[idx];
                const pressed = Boolean(btn && (btn.pressed || btn.value > 0.55));
                const rising = pressed && !prevPressed[idx];
                prevPressed[idx] = pressed;
                return rising;
              };

              const pressA = isJustPressed(0);
              const pressB = isJustPressed(1);
              const pressX = isJustPressed(2);
              const pressY = isJustPressed(3);
              const pressLB = isJustPressed(4);
              const pressRB = isJustPressed(5);
              const pressLT = isJustPressed(6);
              const pressRT = isJustPressed(7);
              const pressDpadUp = isJustPressed(12);
              const pressDpadDown = isJustPressed(13);
              const pressDpadLeft = isJustPressed(14);
              const pressDpadRight = isJustPressed(15);

              // Controles globales de cámara y atajos inferiores
              if (pressLB) act.handleRotateBoardLeft();
              if (pressRB) act.handleRotateBoardRight();
              if (pressLT) act.handleToggleLog();
              if (pressRT) act.handleQuickCameraCycle();
              if (pressDpadDown) act.handleToggleCreatureModeShortcut();
              if (pressDpadRight && !act.isRetireLocked) act.onRetire();

              if (act.activeTurn) {
                if (pressDpadLeft && act.lastPlayerMoveAction) {
                  act.handleUndoMoveClick();
                }
                if (pressDpadUp) {
                  if (
                    act.invocacionPendiente &&
                    !act.esTransmutacionDirecta &&
                    !act.isBankedSummonPending
                  ) {
                    act.handleBankCrestClick();
                  } else if (
                    act.invocacionPendiente &&
                    (act.esTransmutacionDirecta || act.isBankedSummonPending)
                  ) {
                    act.handleCancelInvocationClick();
                  } else if (
                    !act.invocacionPendiente &&
                    !act.hechizoEnEspera &&
                    act.manaJ1 >= 4 &&
                    act.isOutnumbered
                  ) {
                    act.handleSummonWithManaClick();
                  }
                }
                if (pressY) {
                  act.handleToggleGrimoireDrawer();
                }
                if (pressX) {
                  if (act.lastPlayerMoveAction) {
                    act.handleUndoMoveClick();
                  } else if (!act.hechizoEnEspera) {
                    act.handleToggleCrestsDrawer();
                  }
                }
                if (pressA) {
                  if (
                    !act.dadosLanzados &&
                    !act.rollingDiceAnimation &&
                    !act.isActionLocked &&
                    !act.invocacionPendiente &&
                    !act.hechizoEnEspera
                  ) {
                    act.setInspectedSpellId(null);
                    act.setActiveRadialDrawer('none');
                    act.onRollDice();
                  }
                }
                if (pressB) {
                  if (act.hechizoEnEspera) {
                    act.onCancelSpell();
                  } else if (act.activeRadialDrawer !== 'none') {
                    act.setActiveRadialDrawer('none');
                  } else if (act.isLogOpen) {
                    act.setIsLogOpen(false);
                  } else if (!act.isActionLocked) {
                    act.onPassTurn();
                  }
                }
              }
            }
          } else {
            wasConnected = false;
            wasModalBlocked = false;
            for (let i = 0; i < prevPressed.length; i++) {
              prevPressed[i] = false;
            }
          }
        }
        rafId = window.requestAnimationFrame(pollCombatGamepad);
      };

      rafId = window.requestAnimationFrame(pollCombatGamepad);
      return () => window.cancelAnimationFrame(rafId);
    }, [isKeyboardActive]);

    const currentWeatherVariant = getTimeOfDayVariant(cityTimeOfDay);
    const weatherEffectLabel = useMemo(
      () => currentWeatherVariant.shortEffect.replace(/^[^A-Za-zÀ-ÿ0-9+-]+/, '').trim(),
      [currentWeatherVariant.shortEffect]
    );
    const isListStyle = hudPrefs.wheelStyle === 'LIST';
    const canRollDiceNow =
      !dadosLanzados &&
      !rollingDiceAnimation &&
      !isActionLocked &&
      !invocacionPendiente &&
      !hechizoEnEspera;
    const isPassTurnPrimary =
      dadosLanzados && !isActionLocked && !invocacionPendiente && !hechizoEnEspera;
    const radialGapPx = isTouchInput
      ? hudPrefs.buttonGapLevel === 2
        ? 12
        : hudPrefs.buttonGapLevel === 0
        ? 6
        : 9
      : hudPrefs.buttonGapLevel === 2
      ? 15
      : hudPrefs.buttonGapLevel === 0
      ? 5
      : 10;
    const listGapClass = isTouchInput
      ? hudPrefs.buttonGapLevel === 2
        ? 'gap-3'
        : hudPrefs.buttonGapLevel === 0
        ? 'gap-1.5'
        : 'gap-2'
      : hudPrefs.buttonGapLevel === 2
      ? 'gap-2.5'
      : hudPrefs.buttonGapLevel === 0
      ? 'gap-1'
      : 'gap-1.5';

    return (
      <div
        className="fixed inset-0 pointer-events-none select-none overflow-hidden font-sans z-30"
        style={{ WebkitTextSizeAdjust: '100%', textSizeAdjust: '100%' }}
      >
        <CombatHudLayoutEditor
          isOpen={isHudLayoutEditorOpen}
          onClose={() => setIsHudLayoutEditorOpen(false)}
          activeTarget={hudEditorTarget}
          onSelectTarget={setHudEditorTarget}
          hudLayout={hudLayout}
        />
        {/* 1. SUPERIOR IZQUIERDA: BANNER CARMESÍ DE OBJETIVO / SOBERANO RIVAL Y STATS (AISLADO DE HOVER) */}
        <EnemyTargetBannerAndThumbnails
          units={units}
          selectedUnit={selectedUnit}
          cellAtq={cellAtq}
          onSelectUnit={onSelectUnit}
          currentOpponentId={currentOpponentId}
          jugadorActivo={jugadorActivo}
          manaJ2={mana.J2}
          isActionLocked={isActionLocked}
          invocacionPendiente={invocacionPendiente}
          hechizoEnEspera={hechizoEnEspera}
          cityTimeOfDay={cityTimeOfDay}
          isCompactHud={hudLayout.isCompactHud}
          isShortViewport={hudLayout.isShortViewport}
          GRIMOIRE_SPELLS_DATA={GRIMOIRE_SPELLS_DATA}
        />

        {/* 1B. SUPERIOR DERECHA: BARRA UNIFICADA DE ESTADO DEL CAMPO + BOTÓN DISCRETO DE MENÚ */}
        <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-30 flex flex-nowrap items-center justify-end gap-1.5 max-w-[60vw] sm:max-w-[54vw] pointer-events-auto">
          {/* Contenedor único: Clima/Fase | [ TÁCTICA | CRIATURA ] */}
          <div
            className={`${
              isTouchInput ? 'h-9 px-1.5' : 'h-7 sm:h-8 px-1 sm:px-1.5'
            } rounded-xl border shadow-[0_8px_22px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex items-center gap-1 sm:gap-1.5 shrink-0 ${hudPanelBlur}`}
            style={{
              backgroundColor: 'rgba(10, 16, 30, 0.88)',
              borderColor: 'rgba(217, 168, 72, 0.45)',
            }}
          >
            <div ref={weatherInfoContainerRef} className="relative shrink-0">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  gameAudio.playCrispClick();
                  setIsWeatherInfoOpen((prev) => !prev);
                }}
                aria-expanded={isWeatherInfoOpen}
                aria-haspopup="dialog"
                aria-label={`Ver efectos del ciclo solar (${currentWeatherVariant.combatLabel})`}
                title={
                  isTouchInput
                    ? 'Ver efectos del ciclo solar (Alba, Ocaso y Noche)'
                    : `Ver efectos del ciclo solar (Alba, Ocaso y Noche) (${keyLabels.weather})`
                }
                className={`${
                  isTouchInput ? 'h-7 px-2' : 'h-5 sm:h-6 px-1.5 sm:px-2'
                } flex items-center gap-1 sm:gap-1.5 rounded-lg transition active:scale-95 cursor-pointer shrink-0 touch-manipulation ${
                  isWeatherInfoOpen
                    ? 'bg-amber-400/15 text-[#f5d27b] ring-1 ring-[#d9a848]/70'
                    : 'hover:bg-[#142038]/80 text-[#f0e6ce]'
                }`}
              >
                <span className="text-[9px] sm:text-[9.5px] font-serif font-black tracking-wide text-[#f0e6ce]">
                  {currentWeatherVariant.combatLabel}
                </span>
                <span className="hidden xl:inline text-[9px] font-sans text-[#d8ccb4]">
                  • {weatherEffectLabel}
                </span>
              </button>

              {isWeatherInfoOpen && (
                <TimeOfDayEffectsPopover
                  currentTimeOfDay={cityTimeOfDay}
                  align="right"
                  blurClass={hudPanelBlur}
                  onClose={() => setIsWeatherInfoOpen(false)}
                />
              )}
            </div>

            <span className="w-px h-4 bg-[#d9a848]/30 shrink-0" aria-hidden="true" />

            <BattleCameraControls
              propCameraMode={battleCameraMode}
              propSetCameraMode={setBattleCameraMode}
              propBoardRotation={boardRotation}
              propSetBoardRotation={setBoardRotation}
              propCreatureMode={propCreatureMode}
              propSetCreatureMode={propSetCreatureMode}
              isTouchInput={isTouchInput}
            />
          </div>

          {onOpenGameMenu && (
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                onOpenGameMenu();
              }}
              className={`${
                isTouchInput ? 'h-9 px-3 text-[10.5px]' : 'h-7 sm:h-8 px-2 sm:px-2.5 text-[9.5px] sm:text-[10.5px]'
              } rounded-xl hover:bg-[#142038]/92 text-[#f0e6ce] hover:text-[#fff6e0] border hover:border-[#f0c05a]/75 font-serif font-semibold tracking-wider shadow-[0_8px_22px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(251,191,36,0.08)] flex items-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0 touch-manipulation ${hudPanelBlur}`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.88)',
                borderColor: 'rgba(217, 168, 72, 0.45)',
              }}
              aria-label="Abrir menú de pausa y ajustes"
              title="Menú de pausa y ajustes"
            >
              <Settings className="w-3.5 h-3.5 text-[#d9b66b] shrink-0" />
              <span className="hidden sm:inline">MENÚ</span>
            </button>
          )}
        </div>

        {/* 2. DERECHA: PERFIL DEL JUGADOR / INVOCADOR (AZUL/DORADO SIMÉTRICO AL RIVAL) + CRIATURAS */}
        <div
          className="absolute right-0 flex flex-col justify-center items-end overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          style={{
            top: hudLayout.topSafePx,
            bottom: hudLayout.bottomBarHeight + 4,
            paddingRight: hudLayout.partyRightPadPx,
            gap: hudLayout.partyGapPx,
          }}
        >
          {playerPartyMembers.map((member) => {
            const hpPercent = Math.max(
              0,
              Math.min(100, (member.hpActual / Math.max(1, member.hpMax)) * 100)
            );
            const secondaryPercent = member.esMaestra
              ? Math.max(0, Math.min(100, (mana.J1 / 10) * 100))
              : member.isFrozen
              ? 15
              : member.yaSeMovio
              ? 35
              : 100;
            const isSelected = selectedUnitId === member.id;
            const isReady = !member.yaSeMovio && !member.isFrozen && activeTurn;
            const memberShields = getUnitShieldCharges(member);
            const memberFrozen = Boolean(member.isFrozen || (member.frozenTurns || 0) > 0);
            const memberGravity = (member.gravityTurns || 0) > 0;
            const memberLavaBuff = (member.bonusDamageNextTurn || 0) > 0;
            const portraitUrls = getCombatUnitPortraitUrls(member, currentOpponentId);
            const cacheKey = getCombatUnitPortraitCacheKey(member, currentOpponentId);
            const isLowHp = member.hpActual <= Math.ceil(member.hpMax * 0.35);

            if (member.esMaestra) {
              const formattedMana = `${mana.J1}`;
              const displayMasterName = (playerName || member.nombre || 'INVOCADOR').trim();

              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    if (activeTurn && !isActionLocked && !invocacionPendiente) {
                      onSelectUnit?.(member);
                    } else {
                      hoverActions?.setHoveredUnit((prev) =>
                        prev?.id === member.id ? null : member
                      );
                    }
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') {
                      hoverActions?.setHoveredUnit(member);
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') {
                      hoverActions?.setHoveredUnit((prev) =>
                        prev?.id === member.id ? null : prev
                      );
                    }
                  }}
                  className={`relative flex items-center justify-end gap-2.5 group pointer-events-auto cursor-pointer transition-all duration-200 shrink-0 ${
                    isSelected
                      ? '-translate-x-1.5 scale-[1.03]'
                      : activeTurn
                      ? 'hover:-translate-x-1'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                  aria-label={`Seleccionar a ${displayMasterName} (${member.hpActual}/${member.hpMax} HP, ${formattedMana} maná)`}
                >
                  {/* Bloque hermano al banner enemigo: cabecera azul marino/dorado + etiquetas HP / MN */}
                  <div
                    className="flex flex-col items-end min-w-0"
                    style={{
                      minWidth: Math.max(hudLayout.masterInfoW, 192),
                      maxWidth: 'min(290px, 62vw)',
                    }}
                  >
                    {/* Cabecera trapezoidal azul marino oscuro con borde dorado fino */}
                    <div
                      className={`w-full text-[#f8f0df] px-3 sm:px-3.5 py-0.5 sm:py-1 border-t flex items-center justify-end gap-1.5 transition-all ${
                        activeTurn
                          ? 'border-[#f0c05a] shadow-[0_6px_20px_rgba(2,6,23,0.78),0_0_12px_rgba(218,162,64,0.28)]'
                          : 'border-[#d9a848]/45 shadow-[0_4px_14px_rgba(2,6,23,0.72)]'
                      }`}
                      style={{
                        backgroundColor: 'rgba(10, 16, 30, 0.9)',
                        clipPath: 'polygon(4% 0, 96% 0, 100% 100%, 0% 100%)',
                      }}
                    >
                      {activeTurn && (
                        <span className="text-[7.5px] sm:text-[8px] px-1.5 py-[2px] rounded bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] text-[#090d16] font-mono font-black border border-[#f6dfa2] shrink-0 leading-none shadow-sm whitespace-nowrap">
                          TU TURNO
                        </span>
                      )}
                      <span className="text-[11.5px] sm:text-[13px] md:text-[15px] font-black font-serif tracking-wide uppercase text-[#f0c05a] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] whitespace-nowrap">
                        {displayMasterName}
                      </span>
                    </div>

                    {/* Panel simétrico de estadísticas HP / MN + barras de progreso */}
                    <div
                      className={`w-full mt-1 pl-2.5 pr-2.5 sm:pr-3 py-1 rounded-l-lg border-r-2 border-y border-l shadow-lg flex flex-col gap-1 ${hudPanelBlur}`}
                      style={{
                        backgroundColor: 'rgba(10, 16, 30, 0.88)',
                        borderColor: activeTurn
                          ? 'rgba(230, 184, 92, 0.62)'
                          : 'rgba(217, 168, 72, 0.38)',
                      }}
                    >
                      {/* Fila HP + MN limpia sin recorte */}
                      <div className="flex items-center justify-end gap-2.5 sm:gap-3 flex-nowrap whitespace-nowrap">
                        <div className="flex items-baseline gap-1 -skew-x-12 shrink-0">
                          <span
                            className={`text-[10px] sm:text-[11px] font-black ${
                              isLowHp ? 'text-rose-300' : 'text-[#e8d6ae]'
                            }`}
                          >
                            HP
                          </span>
                          <span className="text-[10px] sm:text-xs font-extrabold text-[#f8f0df] tracking-tight font-mono">
                            {member.hpActual}/{member.hpMax}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-1 -skew-x-12 shrink-0">
                          <span className="text-[10px] sm:text-[11px] font-black text-[#f0c05a]">
                            MN
                          </span>
                          <span className="text-[10px] sm:text-xs font-extrabold text-[#f5e6be] tracking-tight font-mono">
                            {formattedMana}
                          </span>
                        </div>
                      </div>

                      {/* Barras nítidas HP (verde oliva/esmeralda sobrio) y Maná (dorado) */}
                      <div className="w-full flex flex-col gap-1 -skew-x-12">
                        <div className="w-full h-[6px] sm:h-[7px] bg-[#050b18]/95 border border-[#d9a848]/35 rounded-sm overflow-hidden shadow-inner">
                          <div
                            className={`h-full transition-all duration-300 ${
                              isLowHp
                                ? 'bg-gradient-to-r from-[#a83842] to-[#d99b42]'
                                : 'bg-gradient-to-r from-[#3f7a5a] via-[#5fa078] to-[#8fc49c]'
                            }`}
                            style={{ width: `${hpPercent}%` }}
                          />
                        </div>
                        <div className="w-[88%] ml-auto h-[4px] sm:h-[5px] bg-[#050b18]/95 border border-[#d9a848]/35 rounded-sm overflow-hidden shadow-inner">
                          <div
                            className="h-full bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#f5d27b] transition-all duration-300"
                            style={{ width: `${secondaryPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Retrato cuadrado ampliado con borde dorado fino */}
                  <div
                    className={`relative shrink-0 rounded-xl transition-all duration-200 ${
                      activeTurn
                        ? isSelected
                          ? 'ring-2 ring-[#f5d27b] shadow-[0_0_24px_rgba(218,162,64,0.5)]'
                          : 'ring-1 ring-[#f0c05a]/90 shadow-[0_0_18px_rgba(218,162,64,0.38)]'
                        : isSelected
                        ? 'ring-1 ring-[#e8d6ae]/80 shadow-[0_0_14px_rgba(218,162,64,0.28)]'
                        : 'shadow-lg'
                    }`}
                    style={{
                      width: hudLayout.masterPortraitSize,
                      height: hudLayout.masterPortraitSize,
                    }}
                  >
                    <div
                      className={`w-full h-full rounded-xl overflow-hidden border bg-gradient-to-br from-[#142038] via-[#0a101e] to-[#050811] ${
                        activeTurn
                          ? 'border-[#f0c05a]'
                          : isSelected
                          ? 'border-[#e8d6ae]'
                          : 'border-[#d9a848]/55'
                      }`}
                    >
                      <CachedImage
                        cacheKey={cacheKey}
                        candidateUrls={portraitUrls}
                        alt={displayMasterName}
                        className="w-full h-full object-cover object-top scale-105"
                        fallbackPlaceholder={
                          <span className="text-xl flex items-center justify-center h-full">
                            👑
                          </span>
                        }
                      />

                      {(memberFrozen || memberShields > 0 || memberGravity || memberLavaBuff) && (
                        <div className="absolute top-1 right-1 z-10 flex items-center gap-0.5 pointer-events-none">
                          {memberFrozen && (
                            <span className="px-0.5 rounded bg-sky-950/90 border border-sky-400/75 text-[8.5px] leading-none">
                              ❄️
                            </span>
                          )}
                          {memberShields > 0 && (
                            <span className="px-1 rounded bg-emerald-950/90 border border-emerald-400/75 text-[8.5px] text-emerald-200 font-mono font-bold leading-none">
                              🛡️{memberShields > 1 ? memberShields : ''}
                            </span>
                          )}
                          {memberGravity && (
                            <span className="px-0.5 rounded bg-indigo-950/90 border border-indigo-400/75 text-[8.5px] leading-none">
                              🌌
                            </span>
                          )}
                          {memberLavaBuff && (
                            <span className="px-0.5 rounded bg-orange-950/90 border border-orange-400/75 text-[8.5px] leading-none">
                              🔥
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            }

            // Criaturas invocadas aliadas (debajo del Soberano, estilo coherente azul/dorado)
            const unitShortName = member.nombre.split('[')[0].trim();
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  if (activeTurn && !isActionLocked && !invocacionPendiente) {
                    onSelectUnit?.(member);
                  } else {
                    hoverActions?.setHoveredUnit((prev) =>
                      prev?.id === member.id ? null : member
                    );
                  }
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    hoverActions?.setHoveredUnit(member);
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    hoverActions?.setHoveredUnit((prev) =>
                      prev?.id === member.id ? null : prev
                    );
                  }
                }}
                className={`relative flex items-center justify-end gap-2 group pointer-events-auto cursor-pointer transition-all duration-150 shrink-0 ${
                  isSelected
                    ? '-translate-x-1.5 scale-105'
                    : isReady
                    ? 'hover:-translate-x-1'
                    : 'opacity-78 hover:opacity-100'
                }`}
                aria-label={`Seleccionar ${member.nombre} (${member.hpActual}/${member.hpMax} HP, ${member.daño} ATK)`}
              >
                {/* Nombre, etiquetas HP/ATK y barras a la izquierda del retrato */}
                <div
                  className="flex flex-col items-end z-10 border-r-2 border-y border-l rounded-l-lg pl-2 pr-1.5 py-0.5 shadow"
                  style={{
                    width: hudLayout.partyBarW,
                    backgroundColor: 'rgba(10, 16, 30, 0.86)',
                    borderColor: isSelected
                      ? 'rgba(240, 192, 90, 0.72)'
                      : 'rgba(217, 168, 72, 0.42)',
                  }}
                >
                  {hudLayout.partyShowName && (
                    <span
                      className={`text-[8.5px] sm:text-[9.5px] font-serif font-black tracking-[0.02em] leading-tight uppercase text-right break-words whitespace-normal drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] max-w-full ${
                        isSelected ? 'text-[#f5d27b]' : 'text-[#f3ecdc]'
                      }`}
                    >
                      {unitShortName}
                    </span>
                  )}

                  <div className="flex items-center justify-end gap-1.5 -skew-x-12 leading-none mt-0.5 mb-0.5">
                    <span className="text-[8.5px] sm:text-[9.5px] font-mono font-black">
                      <span className={isLowHp ? 'text-rose-300' : 'text-[#e8d6ae]'}>HP </span>
                      <span className="text-[#f8f0df]">
                        {member.hpActual}/{member.hpMax}
                      </span>
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-mono font-bold text-[#f0c05a]">
                      ATK {member.daño}
                    </span>
                  </div>

                  {/* Barra HP */}
                  <div
                    className="w-full bg-[#050b18]/95 border border-[#d9a848]/30 overflow-hidden mb-0.5 shadow -skew-x-12"
                    style={{
                      height: hudLayout.partyPortraitH < 44 ? 5 : 6,
                    }}
                  >
                    <div
                      className="h-full bg-gradient-to-r from-[#3f7a5a] to-[#8fc49c] transition-all duration-300"
                      style={{ width: `${hpPercent}%` }}
                    />
                  </div>

                  {/* Barra de energía / estado de turno */}
                  <div
                    className="w-[82%] bg-[#050b18]/95 border border-[#d9a848]/25 overflow-hidden shadow -skew-x-12"
                    style={{
                      height: hudLayout.partyPortraitH < 44 ? 3 : 4,
                    }}
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        member.isFrozen
                          ? 'bg-sky-400/80'
                          : member.yaSeMovio
                          ? 'bg-slate-600'
                          : 'bg-gradient-to-r from-[#b8822a] to-[#e2b659]'
                      }`}
                      style={{ width: `${secondaryPercent}%` }}
                    />
                  </div>
                </div>

                {/* Retrato cuadrado redondeado de la criatura aliada */}
                <div
                  className={`overflow-hidden rounded-lg border shadow-lg relative transition-colors shrink-0 ${
                    isSelected
                      ? 'border-[#f5d27b] ring-1 ring-[#f0c05a]/75'
                      : isReady
                      ? 'border-[#d9a848]/75'
                      : 'border-slate-600/80'
                  }`}
                  style={{
                    width: hudLayout.partyPortraitW,
                    height: hudLayout.partyPortraitH,
                    backgroundColor: member.esAscendido ? '#5b21b6' : '#0f172a',
                  }}
                >
                  <CachedImage
                    cacheKey={cacheKey}
                    candidateUrls={portraitUrls}
                    alt={member.nombre}
                    className="w-full h-full object-cover object-top scale-105"
                    fallbackPlaceholder={
                      <span className="text-base flex items-center justify-center h-full">
                        ⚔️
                      </span>
                    }
                  />
                  {(memberFrozen || memberShields > 0 || memberGravity || memberLavaBuff) && (
                    <div className="absolute top-0.5 right-0.5 z-10 flex items-center gap-0.5 pointer-events-none">
                      {memberFrozen && (
                        <span className="px-0.5 rounded bg-sky-950/90 border border-sky-400/75 text-[8px] leading-none">
                          ❄️
                        </span>
                      )}
                      {memberShields > 0 && (
                        <span className="px-0.5 rounded bg-emerald-950/90 border border-emerald-400/75 text-[8px] text-emerald-200 font-mono font-bold leading-none">
                          🛡️{memberShields > 1 ? memberShields : ''}
                        </span>
                      )}
                      {memberGravity && (
                        <span className="px-0.5 rounded bg-indigo-950/90 border border-indigo-400/75 text-[8px] leading-none">
                          🌌
                        </span>
                      )}
                      {memberLavaBuff && (
                        <span className="px-0.5 rounded bg-orange-950/90 border border-orange-400/75 text-[8px] leading-none">
                          🔥
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 3. RUEDA RADIAL / LISTA DE COMANDOS (MOVIBLE Y ESCALABLE EN ANDROID/PC) */}
        {activeTurn || isHudLayoutEditorOpen ? (
          <div
            onPointerDown={(e) => handleHudDragStart('wheel', e)}
            onPointerMove={handleHudDragMove}
            onPointerUp={handleHudDragEnd}
            onPointerCancel={handleHudDragEnd}
            className={`absolute pointer-events-auto ${
              isHudLayoutEditorOpen
                ? `z-[95] touch-none select-none cursor-grab active:cursor-grabbing rounded-2xl border-2 border-dashed ${
                    hudEditorTarget === 'wheel'
                      ? 'border-amber-400 bg-amber-500/15 shadow-[0_0_26px_rgba(245,158,11,0.45)]'
                      : 'border-cyan-400/70 bg-cyan-500/10'
                  }`
                : 'z-25'
            }`}
            style={{
              left: hudLayout.wheelLeftPx,
              bottom: hudLayout.wheelBottomPx,
              width: hudLayout.wheelVisualWidth,
              height: hudLayout.wheelVisualHeight,
            }}
          >
            {isHudLayoutEditorOpen && (
              <div className="absolute -top-5 left-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono font-black text-[9px] tracking-wide shadow pointer-events-none whitespace-nowrap">
                ✥ ARRASTRA COMANDOS
              </div>
            )}

            <div
              className={`absolute top-0 left-0 flex items-center justify-start ${
                isHudLayoutEditorOpen ? 'pointer-events-none' : ''
              }`}
              style={{
                width: hudLayout.wheelBaseW,
                height: hudLayout.wheelBaseH,
                transform: `scale(${hudLayout.wheelScale})`,
                transformOrigin: 'top left',
              }}
            >
              {isListStyle ? (
                /* MODO LISTA LIMPIA: Botones separados sin solapamiento para pantallas pequeñas */
                <div
                  className={`w-full h-full rounded-2xl border p-2.5 flex flex-col justify-between ${listGapClass}`}
                  style={{
                    backgroundColor: 'rgba(10, 16, 30, 0.88)',
                    borderColor: 'rgba(217, 168, 72, 0.48)',
                    boxShadow:
                      '0 12px 32px rgba(2, 6, 23, 0.82), inset 0 1px 0 rgba(251, 191, 36, 0.09)',
                    ...(isAndroid ? {} : { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }),
                  }}
                >
                  <div className="flex items-center justify-start border-b border-[#d9a848]/30 pb-1">
                    <span className="text-[11px] font-serif font-black tracking-[0.18em] text-[#f0c05a] uppercase">
                      COMANDOS
                    </span>
                  </div>

                  {/* Fila 1: Acción especial o barra táctil ampliada de rotación */}
                  {invocacionPendiente && !esTransmutacionDirecta && !isBankedSummonPending ? (
                    <button
                      type="button"
                      disabled={isActionLocked}
                      onClick={handleBankCrestClick}
                      className={`w-full rounded-xl bg-[#211809]/92 hover:bg-[#2f220d] border border-[#d9a848]/70 text-[#f5d27b] font-serif font-black flex items-center cursor-pointer disabled:opacity-50 active:scale-95 transition touch-manipulation ${
                        isTouchInput
                          ? 'min-h-[46px] px-4 py-2 text-[13px] justify-center'
                          : 'px-2.5 py-1.5 text-[11px] justify-between'
                      }`}
                    >
                      <span>{nivelPendiente === 7 ? 'CANALIZAR (+3M)' : 'GUARDAR (+3M)'}</span>
                      {isGamepad ? (
                        <GamepadDpadPrompt direction="up" tone="amber" size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt label={keyLabels.special} tone="amber" size="xs" />
                      )}
                    </button>
                  ) : invocacionPendiente && (esTransmutacionDirecta || isBankedSummonPending) ? (
                    <button
                      type="button"
                      disabled={isActionLocked}
                      onClick={handleCancelInvocationClick}
                      className={`w-full rounded-xl bg-[#2c1115]/92 hover:bg-[#3d171c] border border-[#a35a52]/70 text-[#f0c8cb] font-serif font-black flex items-center cursor-pointer disabled:opacity-50 active:scale-95 transition touch-manipulation ${
                        isTouchInput
                          ? 'min-h-[46px] px-4 py-2 text-[13px] justify-center'
                          : 'px-2.5 py-1.5 text-[11px] justify-between'
                      }`}
                    >
                      <span>CANCELAR INV.</span>
                      {isGamepad ? (
                        <GamepadDpadPrompt direction="up" tone="rose" size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt label={keyLabels.special} tone="rose" size="xs" />
                      )}
                    </button>
                  ) : !invocacionPendiente && !hechizoEnEspera && mana.J1 >= 4 && isOutnumbered ? (
                    <button
                      type="button"
                      disabled={isActionLocked}
                      onClick={handleSummonWithManaClick}
                      className={`w-full rounded-xl bg-[#0e192d]/92 hover:bg-[#172844] border border-[#d9a848]/65 text-[#f0c05a] font-serif font-black flex items-center cursor-pointer disabled:opacity-50 active:scale-95 transition touch-manipulation ${
                        isTouchInput
                          ? 'min-h-[46px] px-4 py-2 text-[13px] justify-center'
                          : 'px-2.5 py-1.5 text-[11px] justify-between'
                      }`}
                    >
                      <span>TRANSMUTAR 4M</span>
                      {isGamepad ? (
                        <GamepadDpadPrompt direction="up" tone="amber" size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt label={keyLabels.special} tone="gold" size="xs" />
                      )}
                    </button>
                  ) : (
                    <div
                      className={`flex items-center justify-between gap-1.5 bg-[#050b18]/90 border border-[#d9a848]/38 rounded-xl ${
                        isTouchInput ? 'px-2 py-1.5' : 'px-1.5 py-1'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={handleRotateBoardLeft}
                        aria-label={
                          isGamepad
                            ? 'Rotar cámara a la izquierda (LB)'
                            : isTouchInput
                            ? 'Rotar cámara a la izquierda'
                            : `Rotar cámara a la izquierda (${keyLabels.rotateLeft})`
                        }
                        className={`${
                          isTouchInput ? 'h-11 min-w-[66px] px-3.5' : 'h-8 px-2'
                        } rounded-lg bg-[#0a101e] hover:bg-[#142038] border border-[#d9a848]/50 hover:border-[#f0c05a] text-[#f3ecdc] font-black cursor-pointer flex items-center justify-center gap-1 active:scale-95 transition touch-manipulation`}
                      >
                        <span
                          className={`${
                            isTouchInput ? 'text-[22px]' : 'text-[15px]'
                          } leading-none text-[#f0c05a]`}
                        >
                          ↺
                        </span>
                        {isGamepad ? (
                          <GamepadTriggerPrompt label="LB" size="xs" />
                        ) : isTouchInput ? null : (
                          <KeycapPrompt label={keyLabels.rotateLeft} tone="gold" size="xs" />
                        )}
                      </button>
                      <span
                        className={`${
                          isTouchInput ? 'text-[11.5px]' : 'text-[10.5px]'
                        } font-serif font-black tracking-wider text-[#e8d6ae] select-none`}
                      >
                        ROTAR
                      </span>
                      <button
                        type="button"
                        onClick={handleRotateBoardRight}
                        aria-label={
                          isGamepad
                            ? 'Rotar cámara a la derecha (RB)'
                            : isTouchInput
                            ? 'Rotar cámara a la derecha'
                            : `Rotar cámara a la derecha (${keyLabels.rotateRight})`
                        }
                        className={`${
                          isTouchInput ? 'h-11 min-w-[66px] px-3.5' : 'h-8 px-2'
                        } rounded-lg bg-[#0a101e] hover:bg-[#142038] border border-[#d9a848]/50 hover:border-[#f0c05a] text-[#f3ecdc] font-black cursor-pointer flex items-center justify-center gap-1 active:scale-95 transition touch-manipulation`}
                      >
                        {isGamepad ? (
                          <GamepadTriggerPrompt label="RB" size="xs" />
                        ) : isTouchInput ? null : (
                          <KeycapPrompt label={keyLabels.rotateRight} tone="gold" size="xs" />
                        )}
                        <span
                          className={`${
                            isTouchInput ? 'text-[22px]' : 'text-[15px]'
                          } leading-none text-[#f0c05a]`}
                        >
                          ↻
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Fila 2: Grimorio */}
                  <button
                    type="button"
                    onClick={handleToggleGrimoireDrawer}
                    className={`w-full rounded-xl border font-serif font-black flex items-center cursor-pointer active:scale-95 transition touch-manipulation ${
                      isTouchInput
                        ? 'min-h-[48px] px-4 py-2.5 text-[14px] justify-center gap-2'
                        : 'px-2.5 py-1.5 text-[12px] justify-between'
                    } ${
                      hechizoEnEspera
                        ? 'bg-[#211809]/92 border-[#f0c05a] text-[#f5d27b] animate-pulse'
                        : activeRadialDrawer === 'grimoire'
                        ? 'bg-[#1a2438]/95 border-[#f0c05a] text-[#f5d27b]'
                        : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/45 hover:border-[#f0c05a]/80 text-[#f3ecdc]'
                    }`}
                  >
                    {isTouchInput && <TouchActionIcon kind="grimoire" className="w-4 h-4 text-[#f0c05a]" />}
                    <span>{hechizoEnEspera ? 'CANCELAR HECHIZO' : 'GRIMORIO'}</span>
                    {isGamepad ? (
                      <GamepadFacePrompt button="Y" size="md" />
                    ) : isTouchInput ? null : (
                      <KeycapPrompt label={keyLabels.grimoire} tone="gold" size="sm" />
                    )}
                  </button>

                  {/* Fila 3: Reserva / Deshacer + Turno */}
                  <div className={`grid grid-cols-2 ${isTouchInput ? 'gap-2' : 'gap-1.5'}`}>
                    {lastPlayerMoveAction ? (
                      <button
                        type="button"
                        disabled={isActionLocked}
                        onClick={handleUndoMoveClick}
                        className={`rounded-xl bg-[#0e192d]/95 border border-[#d9a848]/70 text-[#f5d27b] font-serif font-black flex items-center cursor-pointer disabled:opacity-50 active:scale-95 transition touch-manipulation ${
                          isTouchInput
                            ? 'min-h-[48px] px-3 py-2 text-[12.5px] justify-center gap-1.5'
                            : 'px-2 py-1.5 text-[10.5px] justify-between gap-1'
                        }`}
                      >
                        {isTouchInput && <TouchActionIcon kind="undo" className="w-4 h-4 text-[#f0c05a]" />}
                        <span className="truncate">DESHACER</span>
                        {isGamepad ? (
                          <GamepadFacePrompt button="X" size="sm" />
                        ) : isTouchInput ? null : (
                          <KeycapPrompt label={keyLabels.undo} tone="gold" size="xs" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(hechizoEnEspera)}
                        onClick={handleToggleCrestsDrawer}
                        className={`rounded-xl border font-serif font-black flex items-center active:scale-95 transition touch-manipulation ${
                          isTouchInput
                            ? 'min-h-[48px] px-3 py-2 text-[12.5px] justify-center gap-1.5'
                            : 'px-2 py-1.5 text-[10.5px] justify-between gap-1'
                        } ${
                          hechizoEnEspera
                            ? 'bg-[#070c17]/60 border-slate-800 text-slate-500 cursor-not-allowed'
                            : activeRadialDrawer === 'crests'
                            ? 'bg-[#1a2438]/95 border-[#f0c05a] text-[#f5d27b] cursor-pointer'
                            : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/45 hover:border-[#f0c05a]/80 text-[#f3ecdc] cursor-pointer'
                        }`}
                      >
                        <span className="truncate">
                          RESERVA{totalBankedCount > 0 ? ` (${totalBankedCount})` : ''}
                        </span>
                        {isGamepad ? (
                          <GamepadFacePrompt button="X" disabled={Boolean(hechizoEnEspera)} size="sm" />
                        ) : isTouchInput ? null : (
                          <KeycapPrompt
                            label={keyLabels.reserve}
                            tone={hechizoEnEspera ? 'muted' : 'gold'}
                            size="xs"
                          />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isActionLocked}
                      onClick={onPassTurn}
                      className={`rounded-xl border font-serif font-black flex items-center cursor-pointer active:scale-95 transition disabled:opacity-50 touch-manipulation ${
                        isTouchInput
                          ? 'min-h-[48px] px-3 py-2 text-[13px] justify-center gap-1.5'
                          : 'px-2 py-1.5 text-[10.5px] justify-between gap-1'
                      } ${
                        isPassTurnPrimary
                          ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] border-[#f6dfa2] text-[#090d16] shadow-[0_0_16px_rgba(218,162,64,0.38)] hover:brightness-105'
                          : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/45 hover:border-[#f0c05a]/80 text-[#f3ecdc]'
                      }`}
                    >
                      <span>TURNO</span>
                      {isGamepad ? (
                        <GamepadFacePrompt button="B" disabled={isActionLocked} size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt
                          label={keyLabels.passTurn}
                          tone={isPassTurnPrimary ? 'goldDark' : 'gold'}
                          size="xs"
                        />
                      )}
                    </button>
                  </div>

                  {/* Fila 4: Tirar Dados (Acción principal destacada en dorado/ámbar cálido) */}
                  <button
                    type="button"
                    disabled={!canRollDiceNow}
                    onClick={() => {
                      setInspectedSpellId(null);
                      setActiveRadialDrawer('none');
                      onRollDice();
                    }}
                    className={`w-full rounded-xl border font-serif font-black tracking-wide flex items-center transition active:scale-95 touch-manipulation ${
                      isTouchInput
                        ? 'min-h-[54px] px-4 py-3 text-[16px] justify-center gap-2.5'
                        : 'px-3 py-2.5 text-[14px] justify-between'
                    } ${
                      !canRollDiceNow
                        ? 'bg-[#081020]/85 border-[#d9a848]/20 text-[#9c9282] cursor-not-allowed'
                        : 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 border-[#f6dfa2] text-[#090d16] shadow-[0_8px_22px_rgba(2,6,23,0.72),0_0_18px_rgba(218,162,64,0.32),inset_0_1px_0_rgba(255,248,220,0.48)] cursor-pointer'
                    }`}
                  >
                    {isTouchInput &&
                      (rollingDiceAnimation ? (
                        <span className="w-6 h-6 rounded-full bg-[#090d16] text-[#f5d27b] flex items-center justify-center shrink-0">
                          <RotateCw className="w-3.5 h-3.5 animate-spin" />
                        </span>
                      ) : (
                        <TouchActionIcon
                          kind="dice"
                          className={`w-5 h-5 ${canRollDiceNow ? 'text-[#090d16]' : 'text-[#9c9282]'}`}
                        />
                      ))}
                    <span className={canRollDiceNow ? 'text-[#090d16]' : 'text-[#9c9282]'}>
                      {dadosLanzados ? 'DADOS LANZADOS' : 'TIRAR DADOS'}
                    </span>
                    {!isTouchInput &&
                      (rollingDiceAnimation ? (
                        <span className="w-6 h-6 rounded-full bg-[#090d16] text-[#f5d27b] flex items-center justify-center shrink-0">
                          <RotateCw className="w-3.5 h-3.5 animate-spin" />
                        </span>
                      ) : isGamepad ? (
                        <GamepadFacePrompt
                          button="A"
                          disabled={!canRollDiceNow}
                          size="md"
                        />
                      ) : (
                        <KeycapPrompt
                          label={keyLabels.rollDice}
                          tone={!canRollDiceNow ? 'muted' : 'goldDark'}
                          size="md"
                        />
                      ))}
                  </button>
                </div>
              ) : (
                /* MODO RADIAL CURVO (100% CONTENIDO EN wheelBaseW x wheelBaseH PARA EL EDITOR HUD) */
                <div className="relative w-full h-full">
                  {/* Respaldo curvo radial azul marino oscuro con borde dorado fino */}
                  <div
                    className={`absolute inset-x-0 bottom-0 ${
                      isTouchInput ? 'top-[64px]' : 'top-[60px]'
                    } rounded-l-2xl rounded-r-[132px] border overflow-hidden pointer-events-none`}
                    style={{
                      backgroundColor: 'rgba(10, 16, 30, 0.88)',
                      backgroundImage:
                        'radial-gradient(circle at -12% 52%, rgba(217, 168, 72, 0.14) 0%, rgba(10, 16, 30, 0.88) 54%, rgba(6, 11, 22, 0.78) 100%)',
                      borderColor: 'rgba(217, 168, 72, 0.45)',
                      backdropFilter: isAndroid ? undefined : 'blur(8px)',
                      WebkitBackdropFilter: isAndroid ? undefined : 'blur(8px)',
                      boxShadow:
                        '0 14px 34px rgba(2, 6, 23, 0.84), inset 0 1px 0 rgba(251, 191, 36, 0.08)',
                    }}
                  >
                    {/* Arco circular dorado sutil estilo astrolabio medieval */}
                    <svg
                      viewBox="0 0 284 208"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      aria-hidden="true"
                    >
                      <circle
                        cx="-22"
                        cy="106"
                        r="100"
                        fill="none"
                        stroke="rgba(217, 168, 72, 0.14)"
                        strokeWidth="12"
                      />
                      <circle
                        cx="-22"
                        cy="106"
                        r="107"
                        fill="none"
                        stroke="rgba(217, 168, 72, 0.34)"
                        strokeWidth="1.2"
                        strokeDasharray="10 6"
                      />
                      <circle
                        cx="-22"
                        cy="106"
                        r="92"
                        fill="none"
                        stroke="rgba(217, 168, 72, 0.22)"
                        strokeWidth="1.1"
                      />
                    </svg>
                  </div>

                  {/* Indicador curvo separado por encima de la rueda para ROTAR */}
                  <div
                    className="absolute left-0 top-0 z-20 w-full pointer-events-none"
                    style={{ height: isTouchInput ? 58 : 46 }}
                  >
                    <svg
                      viewBox={isTouchInput ? '0 0 304 58' : '0 0 284 46'}
                      className="w-full h-full overflow-visible pointer-events-none"
                      aria-hidden="true"
                    >
                      <defs>
                        <path
                          id={rotateArcPathId}
                          d={isTouchInput ? 'M 84 28 Q 152 6 220 28' : 'M 70 24 Q 142 4 214 24'}
                          fill="none"
                        />
                        <linearGradient id={`${rotateArcPathId}_grad`} x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="rgba(217,168,72,0.16)" />
                          <stop offset="22%" stopColor="rgba(217,168,72,0.68)" />
                          <stop offset="50%" stopColor="rgba(245,210,123,0.92)" />
                          <stop offset="78%" stopColor="rgba(217,168,72,0.68)" />
                          <stop offset="100%" stopColor="rgba(217,168,72,0.16)" />
                        </linearGradient>
                      </defs>
                      <path
                        d={isTouchInput ? 'M 86 41 Q 152 22 218 41' : 'M 72 35 Q 142 18 212 35'}
                        fill="none"
                        stroke="rgba(10,16,30,0.68)"
                        strokeWidth="7"
                        strokeLinecap="round"
                      />
                      <path
                        d={isTouchInput ? 'M 86 41 Q 152 22 218 41' : 'M 72 35 Q 142 18 212 35'}
                        fill="none"
                        stroke={`url(#${rotateArcPathId}_grad)`}
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <text
                        fill="#f3e6c8"
                        fontSize={isTouchInput ? '13' : '11.5'}
                        fontWeight="900"
                        letterSpacing="2.8"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'rgba(2, 6, 23, 0.96)',
                          strokeWidth: 4,
                          strokeLinejoin: 'round',
                        }}
                      >
                        <textPath href={`#${rotateArcPathId}`} startOffset="50%" textAnchor="middle">
                          ROTAR
                        </textPath>
                      </text>
                    </svg>

                    {/* Botón curvo: Rotar Izquierda */}
                    <button
                      type="button"
                      onClick={handleRotateBoardLeft}
                      aria-label={
                        isGamepad
                          ? 'Rotar cámara a la izquierda (LB)'
                          : isTouchInput
                          ? 'Rotar cámara a la izquierda'
                          : `Rotar cámara a la izquierda (${keyLabels.rotateLeft})`
                      }
                      title={
                        isGamepad
                          ? 'Rotar cámara a la izquierda (LB)'
                          : isTouchInput
                          ? 'Rotar cámara a la izquierda'
                          : `Rotar cámara a la izquierda (${keyLabels.rotateLeft})`
                      }
                      style={{
                        ...(isTouchInput ? { left: 4, top: 8 } : { left: 4, top: 14 }),
                        backgroundColor: 'rgba(10, 16, 30, 0.92)',
                        borderColor: 'rgba(217, 168, 72, 0.52)',
                      }}
                      className={`pointer-events-auto absolute rounded-full hover:bg-[#142038] border hover:border-[#f0c05a] shadow-[0_6px_16px_rgba(2,6,23,0.75)] flex items-center justify-center gap-1.5 text-[#f3e6c8] hover:text-[#fff6e0] active:scale-95 transition-all cursor-pointer touch-manipulation ${
                        isTouchInput ? 'h-[46px] min-w-[74px] px-3.5' : 'h-[30px] min-w-[64px] px-2'
                      }`}
                    >
                      <span
                        className={`${
                          isTouchInput ? 'text-[23px]' : 'text-[16px]'
                        } leading-none font-black text-[#f0c05a]`}
                      >
                        ↺
                      </span>
                      {isGamepad ? (
                        <GamepadTriggerPrompt label="LB" size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt label={keyLabels.rotateLeft} tone="gold" size="sm" />
                      )}
                    </button>

                    {/* Botón curvo: Rotar Derecha */}
                    <button
                      type="button"
                      onClick={handleRotateBoardRight}
                      aria-label={
                        isGamepad
                          ? 'Rotar cámara a la derecha (RB)'
                          : isTouchInput
                          ? 'Rotar cámara a la derecha'
                          : `Rotar cámara a la derecha (${keyLabels.rotateRight})`
                      }
                      title={
                        isGamepad
                          ? 'Rotar cámara a la derecha (RB)'
                          : isTouchInput
                          ? 'Rotar cámara a la derecha'
                          : `Rotar cámara a la derecha (${keyLabels.rotateRight})`
                      }
                      style={{
                        ...(isTouchInput ? { right: 6, top: 8 } : { right: 8, top: 14 }),
                        backgroundColor: 'rgba(10, 16, 30, 0.92)',
                        borderColor: 'rgba(217, 168, 72, 0.52)',
                      }}
                      className={`pointer-events-auto absolute rounded-full hover:bg-[#142038] border hover:border-[#f0c05a] shadow-[0_6px_16px_rgba(2,6,23,0.75)] flex items-center justify-center gap-1.5 text-[#f3e6c8] hover:text-[#fff6e0] active:scale-95 transition-all cursor-pointer touch-manipulation ${
                        isTouchInput ? 'h-[46px] min-w-[74px] px-3.5' : 'h-[30px] min-w-[64px] px-2'
                      }`}
                    >
                      {isGamepad ? (
                        <GamepadTriggerPrompt label="RB" size="sm" />
                      ) : isTouchInput ? null : (
                        <KeycapPrompt label={keyLabels.rotateRight} tone="gold" size="sm" />
                      )}
                      <span
                        className={`${
                          isTouchInput ? 'text-[23px]' : 'text-[16px]'
                        } leading-none font-black text-[#f0c05a]`}
                      >
                        ↻
                      </span>
                    </button>
                  </div>

                  {/* Etiqueta COMANDOS limpia y legible */}
                  <div
                    className={`absolute left-3 ${
                      isTouchInput ? 'top-[70px]' : 'top-[66px]'
                    } z-20 flex items-center pointer-events-none select-none`}
                  >
                    <span
                      className="-skew-x-12 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border shadow-[0_4px_12px_rgba(2,6,23,0.85)]"
                      style={{
                        backgroundColor: 'rgba(5, 11, 24, 0.92)',
                        borderColor: 'rgba(217, 168, 72, 0.45)',
                      }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#f0c05a]" />
                      <span className="text-[10.5px] font-serif font-black tracking-[0.18em] text-[#f0c05a] uppercase leading-none">
                        COMANDOS
                      </span>
                    </span>
                  </div>

                  {/* Abanico radial de comandos siguiendo la curvatura de la rueda */}
                  <div
                    className={`relative z-10 w-full h-full ${
                      isTouchInput ? 'pt-[90px] pb-2.5 pl-2.5 pr-3' : 'pt-[86px] pb-2.5 pl-2.5 pr-3'
                    } flex flex-col justify-center items-start`}
                    style={{ gap: radialGapPx }}
                  >
                    {/* 3a. Acción Especial contextual en el arco superior */}
                    {invocacionPendiente && !esTransmutacionDirecta && !isBankedSummonPending ? (
                      <button
                        type="button"
                        disabled={isActionLocked}
                        onClick={handleBankCrestClick}
                        className={`${
                          isTouchInput ? 'ml-4 min-h-[38px] px-4 py-1.5' : 'ml-7 px-2.5 py-1'
                        } -skew-x-12 flex items-center gap-2 rounded-lg bg-[#211809]/92 hover:bg-[#2f220d] border border-[#d9a848]/75 text-[#f5d27b] hover:text-[#fff6e0] hover:translate-x-1 active:scale-95 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap leading-tight shadow-[0_4px_14px_rgba(2,6,23,0.7)] touch-manipulation`}
                      >
                        <span className="skew-x-12 flex items-center gap-1.5">
                          {isGamepad ? (
                            <GamepadDpadPrompt direction="up" tone="amber" size="sm" />
                          ) : isTouchInput ? null : (
                            <KeycapPrompt label={keyLabels.special} tone="amber" size="xs" />
                          )}
                          <span
                            className={`${
                              isTouchInput ? 'text-[13.5px]' : 'text-[12px]'
                            } font-black italic tracking-tight`}
                          >
                            {nivelPendiente === 7 ? 'CANALIZAR (+3M)' : 'GUARDAR (+3M)'}
                          </span>
                        </span>
                      </button>
                    ) : invocacionPendiente && (esTransmutacionDirecta || isBankedSummonPending) ? (
                      <button
                        type="button"
                        disabled={isActionLocked}
                        onClick={handleCancelInvocationClick}
                        className={`${
                          isTouchInput ? 'ml-4 min-h-[38px] px-4 py-1.5' : 'ml-7 px-2.5 py-1'
                        } -skew-x-12 flex items-center gap-2 rounded-lg bg-[#2c1115]/92 hover:bg-[#3d171c] border border-[#a35a52]/75 text-[#f0c8cb] hover:text-white hover:translate-x-1 active:scale-95 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap leading-tight touch-manipulation`}
                      >
                        <span className="skew-x-12 flex items-center gap-1.5">
                          {isGamepad ? (
                            <GamepadDpadPrompt direction="up" tone="rose" size="sm" />
                          ) : isTouchInput ? null : (
                            <KeycapPrompt label={keyLabels.special} tone="rose" size="xs" />
                          )}
                          <span
                            className={`${
                              isTouchInput ? 'text-[13.5px]' : 'text-[12px]'
                            } font-black italic tracking-tight`}
                          >
                            CANCELAR INV.
                          </span>
                        </span>
                      </button>
                    ) : !invocacionPendiente && !hechizoEnEspera && mana.J1 >= 4 && isOutnumbered ? (
                      <button
                        type="button"
                        disabled={isActionLocked}
                        onClick={handleSummonWithManaClick}
                        className={`${
                          isTouchInput ? 'ml-4 min-h-[38px] px-4 py-1.5' : 'ml-7 px-2.5 py-1'
                        } -skew-x-12 flex items-center gap-2 rounded-lg bg-[#0e192d]/92 hover:bg-[#172844] border border-[#d9a848]/70 text-[#f5d27b] hover:text-[#fff6e0] hover:translate-x-1 active:scale-95 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap leading-tight shadow-[0_4px_14px_rgba(2,6,23,0.7)] touch-manipulation`}
                      >
                        <span className="skew-x-12 flex items-center gap-1.5">
                          {isGamepad ? (
                            <GamepadDpadPrompt direction="up" tone="amber" size="sm" />
                          ) : isTouchInput ? null : (
                            <KeycapPrompt label={keyLabels.special} tone="gold" size="xs" />
                          )}
                          <span
                            className={`${
                              isTouchInput ? 'text-[13.5px]' : 'text-[12.5px]'
                            } font-black italic tracking-tight`}
                          >
                            TRANSMUTAR 4M
                          </span>
                        </span>
                      </button>
                    ) : null}

                    {/* 3b. GRIMORIO (arco superior-medio del abanico) */}
                    <button
                      type="button"
                      onClick={handleToggleGrimoireDrawer}
                      className={`${
                        isTouchInput
                          ? 'ml-4 min-h-[48px] min-w-[172px] px-5 py-2.5'
                          : 'ml-5 px-3 py-1'
                      } -skew-x-12 rounded-xl border transition-all cursor-pointer whitespace-nowrap leading-tight active:scale-95 touch-manipulation ${
                        hechizoEnEspera
                          ? 'bg-[#211809]/92 border-[#f0c05a] text-[#f5d27b] shadow-[0_0_16px_rgba(218,162,64,0.38)] animate-pulse'
                          : activeRadialDrawer === 'grimoire'
                          ? 'bg-[#1a2438]/95 border-[#f0c05a] text-[#f5d27b] shadow-[0_0_14px_rgba(218,162,64,0.3)] translate-x-1'
                          : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/48 hover:border-[#f0c05a]/85 text-[#f3ecdc] hover:text-[#fff6e0] hover:translate-x-1.5 shadow-[0_4px_14px_rgba(2,6,23,0.75)]'
                      }`}
                    >
                      <span className="skew-x-12 flex items-center justify-center gap-2">
                        {isGamepad ? (
                          <GamepadFacePrompt button="Y" size="md" />
                        ) : isTouchInput ? (
                          <TouchActionIcon kind="grimoire" className="w-[18px] h-[18px] text-[#f0c05a]" />
                        ) : (
                          <KeycapPrompt label={keyLabels.grimoire} tone="gold" size="md" />
                        )}
                        <span
                          className={`${
                            isTouchInput ? 'text-[18px]' : 'text-[16.5px]'
                          } font-serif font-black tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]`}
                        >
                          {hechizoEnEspera ? 'CANCELAR' : 'GRIMORIO'}
                        </span>
                      </span>
                    </button>

                    {/* 3c. Vientre radial: RESERVA / DESHACER + TURNO (abanico central) */}
                    <div
                      className={`ml-1 flex items-center ${
                        isTouchInput ? 'gap-2.5' : 'gap-2'
                      } whitespace-nowrap leading-tight`}
                    >
                      {lastPlayerMoveAction ? (
                        <button
                          type="button"
                          disabled={isActionLocked}
                          onClick={handleUndoMoveClick}
                          className={`-skew-x-12 ${
                            isTouchInput
                              ? 'min-h-[48px] min-w-[122px] px-4 py-2.5'
                              : 'px-2.5 py-1'
                          } rounded-xl bg-[#0e192d]/95 hover:bg-[#172844] border border-[#d9a848]/75 text-[#f5d27b] hover:text-[#fff6e0] hover:scale-105 active:scale-95 transition-all cursor-pointer animate-pulse disabled:opacity-50 shadow-[0_4px_12px_rgba(2,6,23,0.72)] touch-manipulation`}
                        >
                          <span className="skew-x-12 flex items-center justify-center gap-1.5">
                            {isTouchInput && (
                              <TouchActionIcon kind="undo" className="w-4 h-4 text-[#f0c05a]" />
                            )}
                            <span
                              className={`${
                                isTouchInput ? 'text-[15px]' : 'text-[13px]'
                              } font-serif font-black tracking-wide`}
                            >
                              DESHACER
                            </span>
                            {isGamepad ? (
                              <GamepadFacePrompt button="X" size="sm" />
                            ) : isTouchInput ? null : (
                              <KeycapPrompt label={keyLabels.undo} tone="gold" size="xs" />
                            )}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(hechizoEnEspera)}
                          onClick={handleToggleCrestsDrawer}
                          className={`-skew-x-12 ${
                            isTouchInput
                              ? 'min-h-[48px] min-w-[122px] px-4 py-2.5'
                              : 'px-2.5 py-1'
                          } rounded-xl border transition-all shadow-[0_4px_12px_rgba(2,6,23,0.72)] active:scale-95 touch-manipulation ${
                            hechizoEnEspera
                              ? 'bg-[#070c17]/60 border-slate-800/70 text-slate-500 opacity-60 cursor-not-allowed'
                              : activeRadialDrawer === 'crests'
                              ? 'bg-[#1a2438]/95 border-[#f0c05a] text-[#f5d27b] shadow-[0_0_12px_rgba(218,162,64,0.28)] scale-105 cursor-pointer'
                              : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/48 hover:border-[#f0c05a]/85 text-[#f3ecdc] hover:text-[#fff6e0] hover:scale-105 cursor-pointer'
                          }`}
                        >
                          <span className="skew-x-12 flex items-center justify-center gap-1.5">
                            <span
                              className={`${
                                isTouchInput ? 'text-[15px]' : 'text-[13px]'
                              } font-serif font-black tracking-wide`}
                            >
                              RESERVA
                              {totalBankedCount > 0 && (
                                <span
                                  className={`${
                                    isTouchInput ? 'text-[12px]' : 'text-[10.5px]'
                                  } text-[#f0c05a] ml-1`}
                                >
                                  ({totalBankedCount})
                                </span>
                              )}
                            </span>
                            {isGamepad ? (
                              <GamepadFacePrompt
                                button="X"
                                disabled={Boolean(hechizoEnEspera)}
                                size="sm"
                              />
                            ) : isTouchInput ? null : (
                              <KeycapPrompt
                                label={keyLabels.reserve}
                                tone={hechizoEnEspera ? 'muted' : 'gold'}
                                size="xs"
                              />
                            )}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isActionLocked}
                        onClick={onPassTurn}
                        className={`-skew-x-12 ${
                          isTouchInput
                            ? 'min-h-[48px] min-w-[114px] px-4 py-2.5'
                            : 'px-2.5 py-1'
                        } rounded-xl border transition-all cursor-pointer disabled:opacity-50 active:scale-95 touch-manipulation ${
                          isPassTurnPrimary
                            ? 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] border-[#f6dfa2] text-[#090d16] shadow-[0_0_16px_rgba(218,162,64,0.42)] hover:brightness-105 scale-105'
                            : 'bg-[#0a101e]/92 hover:bg-[#142038] border-[#d9a848]/48 hover:border-[#f0c05a]/85 text-[#f3ecdc] hover:text-[#fff6e0] hover:scale-105 shadow-[0_4px_12px_rgba(2,6,23,0.72)]'
                        }`}
                      >
                        <span className="skew-x-12 flex items-center justify-center gap-1.5">
                          {isGamepad ? (
                            <GamepadFacePrompt button="B" disabled={isActionLocked} size="sm" />
                          ) : isTouchInput ? null : (
                            <KeycapPrompt
                              label={keyLabels.passTurn}
                              tone={isPassTurnPrimary ? 'goldDark' : 'gold'}
                              size="xs"
                            />
                          )}
                          <span
                            className={`${
                              isTouchInput ? 'text-[15.5px]' : 'text-[13.5px]'
                            } font-serif font-black tracking-wide`}
                          >
                            TURNO
                          </span>
                        </span>
                      </button>
                    </div>

                    {/* 3d. Acción Principal en el arco inferior: DADOS (dorado/ámbar cálido) */}
                    <button
                      type="button"
                      disabled={!canRollDiceNow}
                      onClick={() => {
                        setInspectedSpellId(null);
                        setActiveRadialDrawer('none');
                        onRollDice();
                      }}
                      className={`${
                        isTouchInput
                          ? 'ml-3 min-h-[56px] min-w-[196px] px-6 py-3'
                          : 'ml-4 px-4 py-1.5'
                      } -skew-x-12 rounded-xl border transition-all whitespace-nowrap leading-tight touch-manipulation ${
                        !canRollDiceNow
                          ? 'bg-[#081020]/85 border-[#d9a848]/22 text-[#9c9282] opacity-80 cursor-not-allowed'
                          : 'bg-gradient-to-r from-[#b8822a] via-[#e2b659] to-[#b8822a] hover:brightness-105 border-[#f6dfa2] text-[#090d16] shadow-[0_8px_24px_rgba(2,6,23,0.76),0_0_20px_rgba(218,162,64,0.34),inset_0_1px_0_rgba(255,248,220,0.48)] hover:shadow-[0_10px_28px_rgba(2,6,23,0.82),0_0_26px_rgba(235,191,96,0.48),inset_0_1px_0_rgba(255,248,220,0.58)] hover:translate-x-1.5 hover:scale-105 active:scale-95 cursor-pointer'
                      }`}
                    >
                      <span className="skew-x-12 flex items-center justify-center gap-2.5">
                        {rollingDiceAnimation ? (
                          <span className="w-6 h-6 rounded-full bg-[#090d16] text-[#f5d27b] font-black flex items-center justify-center shadow-md shrink-0">
                            <RotateCw className="w-3.5 h-3.5 animate-spin" />
                          </span>
                        ) : isGamepad ? (
                          <GamepadFacePrompt
                            button="A"
                            disabled={!canRollDiceNow}
                            size="lg"
                          />
                        ) : isTouchInput ? (
                          <TouchActionIcon
                            kind="dice"
                            className={`w-6 h-6 ${canRollDiceNow ? 'text-[#090d16]' : 'text-[#9c9282]'}`}
                          />
                        ) : (
                          <KeycapPrompt
                            label={keyLabels.rollDice}
                            tone={!canRollDiceNow ? 'muted' : 'goldDark'}
                            size="lg"
                          />
                        )}
                        <span
                          className={`${
                            isTouchInput ? 'text-[22px]' : 'text-[21px]'
                          } font-serif font-black tracking-wide ${
                            canRollDiceNow ? 'text-[#090d16]' : 'text-[#9c9282]'
                          }`}
                        >
                          {dadosLanzados ? 'LANZADOS' : 'DADOS'}
                        </span>
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className="absolute pointer-events-none z-25"
            style={{ left: hudLayout.wheelLeftPx + 8, bottom: hudLayout.bottomBarHeight + 14 }}
          >
            <div className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#040b1a]/90 border-l-4 border-rose-500 -skew-x-12 shadow-[0_0_24px_rgba(244,63,94,0.45)]">
              <span className="skew-x-12 block text-[11px] sm:text-sm font-black italic tracking-wider text-rose-300 uppercase animate-pulse">
                ⏳ TURNO DEL RIVAL EN CURSO...
              </span>
            </div>
          </div>
        )}

        {/* 3B. SUBMENÚS FLOTANTES JUNTO A LA RUEDA RADIAL (GRIMORIO / RESERVA / HISTORIAL) */}
        {hechizoEnEspera && (
          <div
            className="absolute z-30 pointer-events-auto animate-fadeIn"
            style={spellAimPosStyle}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className={`h-8 border rounded-full px-2.5 shadow-[0_8px_22px_rgba(2,6,23,0.8)] ${hudPanelBlur} flex items-center gap-2`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.92)',
                borderColor: 'rgba(217, 168, 72, 0.65)',
              }}
            >
              <SpellVectorIcon
                spellId={hechizoEnEspera}
                className="w-3.5 h-3.5 text-[#f0c05a]"
              />
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="text-[10px] sm:text-[11px] font-black font-serif text-[#f0c05a] truncate">
                  {GRIMOIRE_SPELLS_DATA[hechizoEnEspera]?.name.toUpperCase()}
                </span>
                <span className="hidden sm:inline text-[9.5px] text-[#e8dcc4] font-sans truncate">
                  • Toca objetivo
                </span>
              </div>
              <button
                type="button"
                onClick={onCancelSpell}
                className="shrink-0 ml-auto py-0.5 px-2.5 rounded-full bg-[#2c1115]/95 hover:bg-[#3d171c] text-[#f0c8cb] border border-[#8c3d46]/75 font-serif font-black text-[10px] tracking-wider shadow transition active:scale-95 cursor-pointer whitespace-nowrap"
              >
                ✕ CANCELAR
              </button>
            </div>
          </div>
        )}

        {activeRadialDrawer === 'grimoire' && !hechizoEnEspera && activeTurn && (
          <div
            className="absolute z-30 pointer-events-auto animate-fadeIn overflow-y-auto touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={drawerPosStyle}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className={`border rounded-2xl p-2.5 ${hudPanelBlur}`}
              style={GOLD_BOX_SOLID_STYLE}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#d9a848]/30 pb-1.5 mb-2">
                <div className="min-w-0 flex items-baseline gap-2">
                  <span
                    className="text-[9.5px] font-serif font-black uppercase tracking-wider shrink-0"
                    style={{ color: GOLD_TITLE_COLOR }}
                  >
                    GRIMORIO TÁCTICO
                  </span>
                  <span className="text-[9px] font-mono text-[#e8d6ae] truncate">
                    {mana.J1} Maná disp.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRadialDrawer('none')}
                  aria-label="Cerrar grimorio táctico"
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center transition shrink-0 ${GOLD_SECONDARY_BTN_CLASS}`}
                >
                  <CloseIcon className="w-3 h-3 text-[#f3e6c8]" />
                </button>
              </div>

              {equippedSpells.length === 0 ? (
                <p className="text-[10px] text-[#d8ccb4]/80 text-center py-2">
                  No hay hechizos equipados en el Grimorio.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {equippedSpells.map((spId, idx) => {
                    const sp = GRIMOIRE_SPELLS_DATA[spId];
                    if (!sp) return null;
                    const hasMana = mana.J1 >= sp.cost;
                    const canCast =
                      activeTurn && hasMana && !isActionLocked && !invocacionPendiente;
                    const isInfoOpen = inspectedSpellId === sp.id;

                    return (
                      <div key={sp.id} className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={() => {
                            if (isActionLocked) return;
                            setInspectedSpellId(null);
                            setActiveRadialDrawer('none');
                            onSelectSpell(sp.id);
                          }}
                          disabled={!canCast}
                          className={`flex-1 min-w-0 ${
                            isTouchInput ? 'h-10 px-2.5 text-[11px]' : 'h-8 px-2 text-[10px]'
                          } rounded-xl flex items-center justify-between gap-1.5 font-serif font-bold transition-all duration-150 border touch-manipulation ${
                            canCast
                              ? 'bg-[#0a101e]/92 hover:bg-[#142038] text-[#f3ecdc] hover:text-[#fff6e0] border-[#d9a848]/35 hover:border-[#f0c05a]/85 focus-visible:border-[#f0c05a] focus-visible:outline-none active:scale-95 shadow-[0_4px_12px_rgba(2,6,23,0.6)] cursor-pointer'
                              : 'bg-[#081020]/55 text-[#8c8476] border-[#d9a848]/18 cursor-not-allowed'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            {!isGamepad && !isTouchInput && (
                              <span
                                className={`text-[8.5px] font-mono shrink-0 ${
                                  canCast ? 'text-[#d9b66b]' : 'text-[#6f685c]'
                                }`}
                              >
                                [{idx + 1}]
                              </span>
                            )}
                            <SpellVectorIcon
                              spellId={sp.id}
                              className={`w-3.5 h-3.5 ${
                                canCast ? 'text-[#f0c05a]' : 'text-[#787062]'
                              }`}
                            />
                            <span className="truncate">{sp.name}</span>
                          </span>
                          <span
                            className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md border shrink-0 leading-none ${
                              canCast
                                ? 'bg-[#050b18]/92 border-[#d9a848]/55 text-[#f0c05a]'
                                : 'bg-[#060c18]/70 border-[#d9a848]/18 text-[#787062]'
                            }`}
                          >
                            {sp.cost}M
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedSpellId((prev) => (prev === sp.id ? null : sp.id));
                          }}
                          aria-label={`Ver descripción de ${sp.name}`}
                          className={`${
                            isTouchInput ? 'w-10 h-10' : 'w-8 h-8'
                          } rounded-full border flex items-center justify-center transition-all duration-150 shrink-0 cursor-pointer active:scale-95 touch-manipulation ${
                            isInfoOpen
                              ? 'bg-[#211809]/92 border-[#f0c05a] text-[#f5d27b] shadow-[0_0_10px_rgba(218,162,64,0.28)]'
                              : 'bg-[#0a101e]/88 hover:bg-[#142038] border-[#d9a848]/35 hover:border-[#f0c05a]/80 text-[#e8dcc4] hover:text-[#f5d27b]'
                          }`}
                        >
                          <InfoIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {inspectedSpell && (
                <div
                  className="mt-2 p-2.5 rounded-xl border text-left shadow-xl animate-fadeIn"
                  style={GOLD_PANEL_INNER_STYLE}
                >
                  <div className="flex items-center justify-between gap-1 border-b border-[#d9a848]/25 pb-1 mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SpellVectorIcon
                        spellId={inspectedSpell.id}
                        className="w-3.5 h-3.5 text-[#f0c05a]"
                      />
                      <span
                        className="text-[10.5px] font-serif font-black truncate"
                        style={{ color: GOLD_TITLE_COLOR }}
                      >
                        {inspectedSpell.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseInspectedSpell}
                      aria-label="Cerrar detalle de hechizo"
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${GOLD_SECONDARY_BTN_CLASS}`}
                    >
                      <CloseIcon className="w-2.5 h-2.5 text-[#f3e6c8]" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[8.5px] font-mono text-[#e8d6ae] mb-1">
                    <span>{inspectedSpell.category}</span>
                    <span>Coste: {inspectedSpell.cost} Maná</span>
                  </div>
                  <p className="text-[9.5px] text-[#f3ecdc] font-sans leading-snug mb-2">
                    {inspectedSpell.desc}
                  </p>
                  {activeTurn &&
                  mana.J1 >= inspectedSpell.cost &&
                  !isActionLocked &&
                  !invocacionPendiente ? (
                    <button
                      type="button"
                      onClick={() => {
                        const spId = inspectedSpell.id;
                        setInspectedSpellId(null);
                        setActiveRadialDrawer('none');
                        onSelectSpell(spId);
                      }}
                      className={`w-full py-1.5 px-2 rounded-lg border font-serif font-black text-[10px] tracking-wider uppercase transition ${GOLD_PRIMARY_BTN_CLASS}`}
                    >
                      Lanzar ({inspectedSpell.cost}M)
                    </button>
                  ) : (
                    <span className="text-[8.5px] font-mono text-[#d8ccb4]/75 block text-center">
                      {invocacionPendiente
                        ? 'Coloca o guarda tu invocación primero'
                        : isActionLocked
                        ? 'Acción en curso...'
                        : `Falta maná (${mana.J1}/${inspectedSpell.cost}M)`}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeRadialDrawer === 'crests' && activeTurn && (
          <div
            className="absolute z-30 pointer-events-auto animate-fadeIn overflow-y-auto touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={drawerPosStyle}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className={`border rounded-2xl p-2.5 shadow-[0_14px_34px_rgba(2,6,23,0.9)] ${hudPanelBlur}`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.92)',
                borderColor: 'rgba(217, 168, 72, 0.48)',
              }}
            >
              <div className="flex items-center justify-between border-b border-[#d9a848]/30 pb-1.5 mb-2">
                <span className="text-[10px] font-serif font-black text-[#f0c05a] uppercase tracking-wider">
                  FICHAS EN RESERVA ({totalBankedCount})
                </span>
                <button
                  type="button"
                  onClick={() => setActiveRadialDrawer('none')}
                  className="text-[10px] text-[#d8ccb4] hover:text-[#fff6e0] px-1.5 py-0.5 rounded-lg bg-[#050b18] border border-[#d9a848]/35 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {CREST_LEVELS.map((lvl) => {
                  const count = fichas.J1[lvl] || 0;
                  const canSummon =
                    count > 0 && activeTurn && !invocacionPendiente && !isActionLocked;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={!canSummon}
                      onClick={() => {
                        if (!canSummon) return;
                        setActiveRadialDrawer('none');
                        onSummonBankedCrest(lvl);
                      }}
                      className={`${
                        isTouchInput ? 'py-2.5 px-2.5 text-[11px]' : 'py-1.5 px-2 text-[10px]'
                      } rounded-xl font-mono font-black border transition touch-manipulation ${
                        canSummon
                          ? 'bg-[#191408] text-[#f5d27b] border-[#d9a848]/65 hover:bg-gradient-to-r hover:from-[#b8822a] hover:to-[#e2b659] hover:text-[#090d16] shadow active:scale-95 cursor-pointer'
                          : 'bg-[#050b18]/60 text-slate-600 border-slate-800 cursor-not-allowed'
                      }`}
                    >
                      Nv.{lvl} • {count}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {isLogOpen && (
          <div
            className="absolute z-30 pointer-events-auto animate-fadeIn"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(
                12,
                Math.min(
                  hudLayout.shortcutsLeftPx,
                  hudLayout.vw -
                    Math.min(310, Math.max(220, hudLayout.vw - hudLayout.rightRailWidth - 20)) -
                    12
                )
              ),
              bottom: Math.min(
                Math.max(38, hudLayout.vh - 180),
                hudLayout.shortcutsBottomPx + (isTouchInput ? 34 : 32)
              ),
              width: Math.min(310, Math.max(220, hudLayout.vw - hudLayout.rightRailWidth - 20)),
            }}
          >
            <div
              className={`border rounded-2xl p-2.5 sm:p-3 shadow-2xl ${hudPanelBlur} overflow-y-auto touch-pan-y`}
              style={{
                backgroundColor: 'rgba(10, 16, 30, 0.94)',
                borderColor: 'rgba(217, 168, 72, 0.48)',
                maxHeight: Math.min(
                  215,
                  Math.max(110, hudLayout.vh - hudLayout.topSafePx - hudLayout.bottomBarHeight - 26)
                ),
              }}
            >
              <div className="flex items-center justify-between border-b border-[#d9a848]/30 pb-1.5 mb-1.5">
                <span className="text-[10px] font-serif font-bold text-[#f0c05a] uppercase tracking-wider">
                  HISTORIAL DE BATALLA ({combatLog.length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsLogOpen(false)}
                  aria-label="Cerrar historial de batalla"
                  className={`${
                    isTouchInput ? 'min-w-[32px] min-h-[32px] text-xs' : 'px-1.5 py-0.5 text-[9.5px]'
                  } text-[#d8ccb4] hover:text-[#fff6e0] rounded-lg bg-[#050b18] border border-[#d9a848]/35 hover:border-[#f0c05a]/70 flex items-center justify-center cursor-pointer active:scale-95 transition touch-manipulation`}
                >
                  ✕
                </button>
              </div>
              {combatLog.length === 0 ? (
                <p className="text-[10px] text-slate-400 italic text-center py-2.5">
                  Sin acciones registradas aún.
                </p>
              ) : (
                <div className="space-y-1 text-left">
                  {combatLog.map((log) => (
                    <div
                      key={log.id}
                      className={`${
                        isTouchInput ? 'text-[10.5px] pb-1' : 'text-[9.5px] pb-0.5'
                      } leading-snug font-sans border-b border-slate-800/80 last:border-0`}
                    >
                      <span className="text-[8px] text-slate-500 font-mono mr-1">
                        [{log.time}]
                      </span>
                      {log.segments && log.segments.length > 0 ? (
                        log.segments.map((seg, idx) => (
                          <span
                            key={idx}
                            style={{ color: seg.color || log.color }}
                            className={seg.bold ? 'font-bold' : 'font-semibold'}
                          >
                            {seg.text}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: log.color }} className="font-semibold">
                          {log.text}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. ACCESOS DIRECTOS INFERIORES: SOLO HISTORIAL Y RENDIRSE (BOTONES TÁCTILES CÓMODOS DE 1 TOQUE) */}
        <div
          onPointerDown={(e) => handleHudDragStart('shortcuts', e)}
          onPointerMove={handleHudDragMove}
          onPointerUp={handleHudDragEnd}
          onPointerCancel={handleHudDragEnd}
          className={`absolute flex flex-nowrap items-center pointer-events-auto whitespace-nowrap ${
            isHudLayoutEditorOpen
              ? `z-[95] px-2.5 py-1.5 rounded-xl border-2 border-dashed touch-none select-none cursor-grab active:cursor-grabbing ${
                  hudEditorTarget === 'shortcuts'
                    ? 'border-cyan-300 bg-cyan-500/20 shadow-[0_0_20px_rgba(34,211,238,0.45)]'
                    : 'border-amber-400/60 bg-slate-950/75'
                }`
              : 'z-25'
          }`}
          style={{
            left: hudLayout.shortcutsLeftPx,
            bottom: hudLayout.shortcutsBottomPx,
          }}
        >
          <div
            className={`flex flex-nowrap items-center gap-1.5 ${
              isHudLayoutEditorOpen ? 'pointer-events-none' : ''
            }`}
          >
            <button
              type="button"
              onClick={handleToggleLog}
              aria-pressed={isLogOpen}
              aria-label={`Abrir historial de batalla (${combatLog.length} eventos)`}
              title={
                isTouchInput
                  ? 'Historial de batalla'
                  : `Historial de batalla (${keyLabels.history})`
              }
              style={{
                backgroundColor: isLogOpen ? 'rgba(32, 24, 10, 0.94)' : 'rgba(10, 16, 30, 0.88)',
                borderColor: isLogOpen ? 'rgba(240, 192, 90, 0.85)' : 'rgba(217, 168, 72, 0.45)',
              }}
              className={`flex items-center justify-center rounded-lg border font-bold tracking-wide transition active:scale-95 cursor-pointer touch-manipulation shadow-[0_4px_12px_rgba(2,6,23,0.65)] ${
                isTouchInput
                  ? 'h-7 px-2.5 gap-1.5 text-[10px]'
                  : 'h-6 sm:h-7 px-2.5 gap-1.5 text-[10px]'
              } ${
                isLogOpen
                  ? 'text-[#f5d27b] shadow-[0_0_12px_rgba(218,162,64,0.28)]'
                  : 'hover:bg-[#142038] text-[#f3ecdc] hover:text-[#f5d27b] hover:border-[#f0c05a]/75'
              } ${hudPanelBlur}`}
            >
              {isGamepad ? (
                <GamepadTriggerPrompt label="LT" kind="trigger" active={isLogOpen} size="xs" />
              ) : isTouchInput ? (
                <TouchActionIcon kind="log" className="w-3 h-3 text-[#f0c05a]" />
              ) : (
                <KeycapPrompt
                  label={keyLabels.history}
                  tone={isLogOpen ? 'amber' : 'gold'}
                  size="xs"
                />
              )}
              <span>Historial ({combatLog.length})</span>
            </button>

            <button
              type="button"
              disabled={isRetireLocked}
              onClick={onRetire}
              aria-label={isRetireLocked ? 'Rendirse bloqueado durante el Gran Torneo' : 'Rendirse'}
              title={
                isRetireLocked
                  ? 'No puedes rendirte en el Gran Torneo'
                  : isTouchInput
                  ? 'Rendirse'
                  : `Rendirse (${keyLabels.retire})`
              }
              style={
                isRetireLocked
                  ? { backgroundColor: 'rgba(8, 12, 22, 0.8)', borderColor: 'rgba(71, 85, 105, 0.5)' }
                  : { backgroundColor: 'rgba(26, 11, 15, 0.88)', borderColor: 'rgba(138, 66, 74, 0.65)' }
              }
              className={`flex items-center justify-center rounded-lg border font-bold tracking-wide transition touch-manipulation shadow-[0_4px_12px_rgba(2,6,23,0.65)] ${
                isTouchInput
                  ? 'h-7 px-2.5 gap-1.5 text-[10px]'
                  : 'h-6 sm:h-7 px-2.5 gap-1.5 text-[10px]'
              } ${
                isRetireLocked
                  ? 'text-slate-500 cursor-not-allowed'
                  : 'hover:bg-[#38161c] hover:border-[#b55e67] text-[#e6c2c6] hover:text-[#f8eaec] active:scale-95 cursor-pointer'
              } ${hudPanelBlur}`}
            >
              {isRetireLocked ? (
                <span className="text-[10px] leading-none">🔒</span>
              ) : isGamepad ? (
                <GamepadDpadPrompt direction="right" tone="rose" size="sm" />
              ) : isTouchInput ? (
                <TouchActionIcon kind="flag" className="w-3 h-3 text-[#d98e96]" />
              ) : (
                <KeycapPrompt label={keyLabels.retire} tone="rose" size="xs" />
              )}
              <span>Rendirse</span>
            </button>
          </div>
        </div>
      </div>
    );
};

export const BattleHud = React.memo(BattleHudInner);
BattleHud.displayName = 'BattleHud';

export default BattleHud;
