import { useEffect, useState } from 'react';

export type KeybindingScope = 'combat' | 'city';

export type KeybindingActionId =
  | 'combat_roll_dice'
  | 'combat_pass_turn'
  | 'combat_grimoire'
  | 'combat_reserve'
  | 'combat_undo'
  | 'combat_special'
  | 'combat_rotate_left'
  | 'combat_rotate_right'
  | 'combat_reset_rotation'
  | 'combat_history'
  | 'combat_camera'
  | 'combat_creature_mode'
  | 'combat_weather'
  | 'combat_health_bars'
  | 'combat_retire'
  | 'city_weather'
  | 'city_rotate_left'
  | 'city_rotate_right'
  | 'city_reset_rotation'
  | 'city_zoom'
  | 'city_camera_mode'
  | 'city_fullscreen'
  | 'city_toggle_top_bar'
  | 'city_toggle_hud';

export type KeybindingsMap = Record<KeybindingActionId, string>;

export interface KeybindingDefinition {
  id: KeybindingActionId;
  scope: KeybindingScope;
  label: string;
  description: string;
  defaultKey: string;
}

export const KEYBINDING_DEFINITIONS: readonly KeybindingDefinition[] = [
  // COMBATE
  {
    id: 'combat_roll_dice',
    scope: 'combat',
    label: 'Tirar Dados',
    description: 'Lanza los 3 dados de tu turno',
    defaultKey: 'f',
  },
  {
    id: 'combat_pass_turn',
    scope: 'combat',
    label: 'Pasar Turno',
    description: 'Finaliza tu turno actual',
    defaultKey: ' ',
  },
  {
    id: 'combat_grimoire',
    scope: 'combat',
    label: 'Grimorio',
    description: 'Abre o cancela hechizos',
    defaultKey: 'g',
  },
  {
    id: 'combat_reserve',
    scope: 'combat',
    label: 'Reserva',
    description: 'Abre tus fichas guardadas',
    defaultKey: 'tab',
  },
  {
    id: 'combat_undo',
    scope: 'combat',
    label: 'Deshacer Movimiento',
    description: 'Revierte el último desplazamiento',
    defaultKey: 'z',
  },
  {
    id: 'combat_special',
    scope: 'combat',
    label: 'Acción Especial',
    description: 'Guardar +3M, cancelar o transmutar',
    defaultKey: 'r',
  },
  {
    id: 'combat_rotate_left',
    scope: 'combat',
    label: 'Rotar Tablero Izq.',
    description: 'Gira la arena hacia la izquierda',
    defaultKey: 'q',
  },
  {
    id: 'combat_rotate_right',
    scope: 'combat',
    label: 'Rotar Tablero Der.',
    description: 'Gira la arena hacia la derecha',
    defaultKey: 'e',
  },
  {
    id: 'combat_reset_rotation',
    scope: 'combat',
    label: 'Centrar Tablero (0°)',
    description: 'Restablece la orientación de la arena',
    defaultKey: '0',
  },
  {
    id: 'combat_history',
    scope: 'combat',
    label: 'Historial de Batalla',
    description: 'Muestra u oculta el registro táctico',
    defaultKey: 'h',
  },
  {
    id: 'combat_camera',
    scope: 'combat',
    label: 'Cambiar Cámara',
    description: 'Alterna entre Táctica, Isométrica y Cinemática',
    defaultKey: 'c',
  },
  {
    id: 'combat_creature_mode',
    scope: 'combat',
    label: 'Modo Criatura',
    description: 'Alterna la vista compacta de fichas',
    defaultKey: 'm',
  },
  {
    id: 'combat_weather',
    scope: 'combat',
    label: 'Ciclo Solar',
    description: 'Consulta los efectos de Alba, Ocaso y Noche',
    defaultKey: 'i',
  },
  {
    id: 'combat_health_bars',
    scope: 'combat',
    label: 'Barras de Vida',
    description: 'Muestra u oculta las barras en el tablero',
    defaultKey: 'v',
  },
  {
    id: 'combat_retire',
    scope: 'combat',
    label: 'Rendirse',
    description: 'Solicita retirada del combate actual',
    defaultKey: '-',
  },

  // CIUDAD
  {
    id: 'city_weather',
    scope: 'city',
    label: 'Ciclo Solar',
    description: 'Abre el panel de clima y efectos',
    defaultKey: 't',
  },
  {
    id: 'city_rotate_left',
    scope: 'city',
    label: 'Girar Cámara Izq.',
    description: 'Rota la cámara de la ciudad -45°',
    defaultKey: 'q',
  },
  {
    id: 'city_rotate_right',
    scope: 'city',
    label: 'Girar Cámara Der.',
    description: 'Rota la cámara de la ciudad +45°',
    defaultKey: 'r',
  },
  {
    id: 'city_reset_rotation',
    scope: 'city',
    label: 'Centrar Cámara (0°)',
    description: 'Vuelve la cámara a su ángulo inicial',
    defaultKey: '0',
  },
  {
    id: 'city_zoom',
    scope: 'city',
    label: 'Cambiar Zoom',
    description: 'Alterna entre 1x, 1.6x, 2.4x y 3.4x',
    defaultKey: 'z',
  },
  {
    id: 'city_camera_mode',
    scope: 'city',
    label: 'Vista de Cámara',
    description: 'Cambia entre 3ª Persona, Aérea y Peatonal',
    defaultKey: 'p',
  },
  {
    id: 'city_fullscreen',
    scope: 'city',
    label: 'Pantalla Completa',
    description: 'Activa o sale de pantalla completa',
    defaultKey: 'f',
  },
  {
    id: 'city_toggle_top_bar',
    scope: 'city',
    label: 'Barra Superior',
    description: 'Muestra u oculta la barra superior',
    defaultKey: 'b',
  },
  {
    id: 'city_toggle_hud',
    scope: 'city',
    label: 'Ocultar / Ver HUD',
    description: 'Alterna toda la interfaz en la ciudad',
    defaultKey: 'h',
  },
] as const;

const KEYBINDINGS_STORAGE_KEY = 'dungeon_dice_keybindings_v1';

const DISALLOWED_KEYS = new Set<string>([
  'escape',
  'shift',
  'control',
  'alt',
  'meta',
  'altgraph',
  'capslock',
  'numlock',
  'scrolllock',
  'contextmenu',
  'printscreen',
  'dead',
  'unidentified',
  'process',
]);

const CITY_RESERVED_MOVEMENT_KEYS = new Set<string>([
  'w',
  'a',
  's',
  'd',
  'e',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
]);

export function createDefaultKeybindings(): KeybindingsMap {
  const map = {} as KeybindingsMap;
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const def = KEYBINDING_DEFINITIONS[i];
    map[def.id] = def.defaultKey;
  }
  return map;
}

export function normalizeEventKey(rawKey: string): string {
  if (!rawKey) return '';
  if (rawKey === ' ' || rawKey === 'Spacebar') return ' ';
  return rawKey.toLowerCase();
}

export function isValidRebindKey(
  rawKey: string,
  scope: KeybindingScope
): { ok: true; key: string } | { ok: false; reason: string } {
  const normalized = normalizeEventKey(rawKey);
  if (!normalized || DISALLOWED_KEYS.has(normalized)) {
    return { ok: false, reason: 'Tecla no permitida para atajos.' };
  }
  if (/^f([1-9]|1[0-2])$/.test(normalized)) {
    return { ok: false, reason: 'Las teclas de función (F1-F12) están reservadas al navegador.' };
  }
  if (/^(audio|media|launch|browser)/.test(normalized)) {
    return { ok: false, reason: 'Tecla multimedia no válida.' };
  }
  if (scope === 'city' && CITY_RESERVED_MOVEMENT_KEYS.has(normalized)) {
    return {
      ok: false,
      reason: 'Tecla reservada para caminar (WASD / Flechas) o interactuar (E) en la ciudad.',
    };
  }
  return { ok: true, key: normalized };
}

export function formatKeyLabel(key: string): string {
  const k = normalizeEventKey(key);
  if (k === ' ') return 'ESP';
  if (k === 'tab') return 'TAB';
  if (k === 'enter') return 'ENT';
  if (k === 'backspace') return 'RET';
  if (k === 'delete') return 'SUP';
  if (k === 'home') return 'INI';
  if (k === 'end') return 'FIN';
  if (k === 'pageup') return 'ReP';
  if (k === 'pagedown') return 'AvP';
  if (k === 'insert') return 'INS';
  if (k === 'arrowup') return '↑';
  if (k === 'arrowdown') return '↓';
  if (k === 'arrowleft') return '←';
  if (k === 'arrowright') return '→';
  if (k.length === 1) return k.toUpperCase();
  return k.slice(0, 4).toUpperCase();
}

function sanitizeKeybindings(raw: unknown): KeybindingsMap {
  const def = createDefaultKeybindings();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Record<string, unknown>;
  const next: KeybindingsMap = { ...def };
  const usedKeysByScope: Record<KeybindingScope, Set<string>> = {
    combat: new Set<string>(),
    city: new Set<string>(),
  };
  const assigned = new Set<KeybindingActionId>();

  // 1. Asignar teclas válidas persistidas evitando duplicados dentro del mismo ámbito
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const item = KEYBINDING_DEFINITIONS[i];
    const candidate = r[item.id];
    if (typeof candidate === 'string') {
      const check = isValidRebindKey(candidate, item.scope);
      if (check.ok && !usedKeysByScope[item.scope].has(check.key)) {
        next[item.id] = check.key;
        usedKeysByScope[item.scope].add(check.key);
        assigned.add(item.id);
      }
    }
  }

  // 2. Para acciones faltantes, inválidas o duplicadas, intentar primero su tecla por defecto si está libre
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const item = KEYBINDING_DEFINITIONS[i];
    if (assigned.has(item.id)) continue;
    if (!usedKeysByScope[item.scope].has(item.defaultKey)) {
      next[item.id] = item.defaultKey;
      usedKeysByScope[item.scope].add(item.defaultKey);
      assigned.add(item.id);
    }
  }

  // 3. Si incluso su tecla por defecto fue tomada por otra acción del mismo ámbito, asignar una tecla libre del ámbito
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const item = KEYBINDING_DEFINITIONS[i];
    if (assigned.has(item.id)) continue;
    const used = usedKeysByScope[item.scope];
    let fallbackKey: string | null = null;
    for (let j = 0; j < KEYBINDING_DEFINITIONS.length; j++) {
      const scopeDef = KEYBINDING_DEFINITIONS[j];
      if (scopeDef.scope === item.scope && !used.has(scopeDef.defaultKey)) {
        fallbackKey = scopeDef.defaultKey;
        break;
      }
    }
    if (!fallbackKey) {
      const extraPool = ['j', 'k', 'l', 'u', 'o', 'n', 'y', 'x', '7', '8', '9'];
      for (let k = 0; k < extraPool.length; k++) {
        const candidate = extraPool[k];
        if (!used.has(candidate) && isValidRebindKey(candidate, item.scope).ok) {
          fallbackKey = candidate;
          break;
        }
      }
    }
    if (fallbackKey) {
      next[item.id] = fallbackKey;
      used.add(fallbackKey);
      assigned.add(item.id);
    }
  }

  return next;
}

function readInitialKeybindings(): KeybindingsMap {
  if (typeof window === 'undefined') return createDefaultKeybindings();
  try {
    const raw = window.localStorage.getItem(KEYBINDINGS_STORAGE_KEY);
    if (!raw) return createDefaultKeybindings();
    return sanitizeKeybindings(JSON.parse(raw));
  } catch {
    return createDefaultKeybindings();
  }
}

let currentKeybindings: KeybindingsMap = readInitialKeybindings();
const keybindingListeners = new Set<(next: KeybindingsMap) => void>();

function persistAndNotify(next: KeybindingsMap): void {
  currentKeybindings = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(KEYBINDINGS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (_) {}
  keybindingListeners.forEach((cb) => {
    try {
      cb(next);
    } catch (_) {}
  });
}

export function getKeybindings(): KeybindingsMap {
  return currentKeybindings;
}

export function setKeybinding(
  actionId: KeybindingActionId,
  rawKey: string
): { ok: true; swappedWith?: string } | { ok: false; reason: string } {
  const def = KEYBINDING_DEFINITIONS.find((d) => d.id === actionId);
  if (!def) return { ok: false, reason: 'Acción desconocida.' };

  const validation = isValidRebindKey(rawKey, def.scope);
  if (!validation.ok) return validation;

  const newKey = validation.key;
  const prevKey = currentKeybindings[actionId];
  if (prevKey === newKey) {
    return { ok: true };
  }

  const next: KeybindingsMap = { ...currentKeybindings };
  let swappedWithLabel: string | undefined;

  // Si otra acción del mismo ámbito ya usa esa tecla, las intercambiamos limpiamente
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const other = KEYBINDING_DEFINITIONS[i];
    if (other.scope === def.scope && other.id !== actionId && next[other.id] === newKey) {
      next[other.id] = prevKey;
      swappedWithLabel = other.label;
      break;
    }
  }

  next[actionId] = newKey;
  persistAndNotify(next);
  return { ok: true, swappedWith: swappedWithLabel };
}

export function resetKeybindings(scope?: KeybindingScope): void {
  const defaults = createDefaultKeybindings();
  if (!scope) {
    persistAndNotify(defaults);
    return;
  }
  const next: KeybindingsMap = { ...currentKeybindings };
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const def = KEYBINDING_DEFINITIONS[i];
    if (def.scope === scope) {
      next[def.id] = defaults[def.id];
    }
  }
  persistAndNotify(next);
}

export function hasCustomKeybindings(
  map: KeybindingsMap = currentKeybindings,
  scope?: KeybindingScope
): boolean {
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const def = KEYBINDING_DEFINITIONS[i];
    if (scope && def.scope !== scope) continue;
    if (map[def.id] !== def.defaultKey) return true;
  }
  return false;
}

export function isKeyBoundInScope(
  key: string,
  scope: KeybindingScope,
  map: KeybindingsMap = currentKeybindings
): boolean {
  const normalized = normalizeEventKey(key);
  for (let i = 0; i < KEYBINDING_DEFINITIONS.length; i++) {
    const def = KEYBINDING_DEFINITIONS[i];
    if (def.scope === scope && map[def.id] === normalized) {
      return true;
    }
  }
  return false;
}

export function useKeybindings(): KeybindingsMap {
  const [bindings, setBindings] = useState<KeybindingsMap>(() => currentKeybindings);
  useEffect(() => {
    setBindings(currentKeybindings);
    const listener = (next: KeybindingsMap) => setBindings(next);
    keybindingListeners.add(listener);
    return () => {
      keybindingListeners.delete(listener);
    };
  }, []);
  return bindings;
}
