import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { virtualInput } from './virtualInput';

export type InputDeviceKind = 'gamepad' | 'keyboard' | 'touch';

function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Devuelve `true` si el objetivo del evento de teclado pertenece a un campo editable
 * (`input`, `textarea`, `select` o `contentEditable`) para evitar disparar atajos del juego al escribir.
 */
export function isEditableEventTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tagName = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) {
    return true;
  }
  if (typeof el.getAttribute === 'function') {
    const contentEditable = el.getAttribute('contenteditable');
    if (
      contentEditable === '' ||
      contentEditable === 'true' ||
      contentEditable === 'plaintext-only'
    ) {
      return true;
    }
  }
  if (typeof el.closest === 'function') {
    return Boolean(
      el.closest(
        'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'
      )
    );
  }
  return false;
}

function isNonGameplayKeyEvent(e: KeyboardEvent): boolean {
  if (e.isComposing || e.keyCode === 229 || isEditableEventTarget(e.target)) {
    return true;
  }
  if (
    e.key === 'Unidentified' ||
    e.key.startsWith('AudioVolume') ||
    e.key.startsWith('Media')
  ) {
    return true;
  }
  return false;
}

let currentLastInputDevice: InputDeviceKind = isCoarsePointerDevice() ? 'touch' : 'keyboard';
const inputDeviceListeners = new Set<() => void>();
let activeDeviceWatcherCount = 0;
let stopDeviceWatchers: (() => void) | null = null;

export function getLastInputDevice(): InputDeviceKind {
  return currentLastInputDevice;
}

export function setLastInputDevice(next: InputDeviceKind): void {
  if (currentLastInputDevice === next) return;
  currentLastInputDevice = next;
  inputDeviceListeners.forEach((listener) => {
    try {
      listener();
    } catch (_) {
      // ignore subscriber errors
    }
  });
}

function hasAnyConnectedGamepad(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return false;
  }
  const pads = navigator.getGamepads();
  if (!pads) return false;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i]?.connected) return true;
  }
  return false;
}

function startGlobalInputDeviceWatchers(): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastMouseX: number | null = null;
  let lastMouseY: number | null = null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (isNonGameplayKeyEvent(e)) return;
    setLastInputDevice('keyboard');
  };

  const onPointerDown = (e: PointerEvent) => {
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    setLastInputDevice(isTouch ? 'touch' : 'keyboard');
  };

  const onWheel = () => {
    setLastInputDevice('keyboard');
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (lastMouseX === null || lastMouseY === null) {
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      return;
    }
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    if (dx * dx + dy * dy >= 18 * 18) {
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      setLastInputDevice('keyboard');
    }
  };

  const onGamepadConnected = () => {
    setLastInputDevice('gamepad');
  };

  const onGamepadDisconnected = () => {
    if (!hasAnyConnectedGamepad()) {
      setLastInputDevice(isCoarsePointerDevice() ? 'touch' : 'keyboard');
    }
  };

  let rafId = 0;
  const pollGamepadActivity = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      if (pads) {
        let activeGamepadInput = false;
        for (let i = 0; i < pads.length; i++) {
          const gp = pads[i];
          if (!gp || !gp.connected) continue;
          for (let b = 0; b < gp.buttons.length; b++) {
            const btn = gp.buttons[b];
            if (btn && (btn.pressed || btn.value > 0.5)) {
              activeGamepadInput = true;
              break;
            }
          }
          if (!activeGamepadInput) {
            for (let a = 0; a < gp.axes.length; a++) {
              if (Math.abs(gp.axes[a] || 0) > 0.28) {
                activeGamepadInput = true;
                break;
              }
            }
          }
          if (activeGamepadInput) break;
        }
        if (activeGamepadInput) {
          setLastInputDevice('gamepad');
        }
      }
    }
    rafId = window.requestAnimationFrame(pollGamepadActivity);
  };

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
  window.addEventListener('wheel', onWheel, { passive: true, capture: true });
  window.addEventListener('gamepadconnected', onGamepadConnected);
  window.addEventListener('gamepaddisconnected', onGamepadDisconnected);
  rafId = window.requestAnimationFrame(pollGamepadActivity);

  return () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointermove', onPointerMove, true);
    window.removeEventListener('wheel', onWheel, true);
    window.removeEventListener('gamepadconnected', onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
  };
}

export function subscribeLastInputDevice(listener: () => void): () => void {
  inputDeviceListeners.add(listener);
  activeDeviceWatcherCount += 1;
  if (activeDeviceWatcherCount === 1 && !stopDeviceWatchers) {
    stopDeviceWatchers = startGlobalInputDeviceWatchers();
  }
  return () => {
    inputDeviceListeners.delete(listener);
    activeDeviceWatcherCount = Math.max(0, activeDeviceWatcherCount - 1);
    if (activeDeviceWatcherCount === 0 && stopDeviceWatchers) {
      stopDeviceWatchers();
      stopDeviceWatchers = null;
    }
  };
}

export function useLastInputDevice(): InputDeviceKind {
  const [device, setDevice] = useState<InputDeviceKind>(() => getLastInputDevice());
  useEffect(() => {
    setDevice(getLastInputDevice());
    return subscribeLastInputDevice(() => {
      setDevice(getLastInputDevice());
    });
  }, []);
  return device;
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse/touch). */
export interface PointerState {
  nx: number;
  ny: number;
  clientX: number;
  clientY: number;
  down: boolean;
}

/** Snapshot of the input state at a given frame. */
export interface InputSnapshot {
  actions: Record<InputAction, boolean>;
  pointer: PointerState;
  /** Valores analógicos normalizados del joystick o stick gamepad (-1 a 1) */
  axisX: number;
  axisY: number;
  gamepadConnected: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
  A: 'left',
  D: 'right',
  W: 'up',
  S: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Escape: 'cancel',
};

function createEmptyActions(): Record<InputAction, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    confirm: false,
    cancel: false,
    tap: false,
  };
}

function getPointerNDC(
  event: PointerEvent,
  container: HTMLElement,
): { nx: number; ny: number; clientX: number; clientY: number } {
  const rect = container.getBoundingClientRect();
  const clientX = event.clientX - rect.left;
  const clientY = event.clientY - rect.top;
  const nx = rect.width > 0 ? (clientX / rect.width) * 2 - 1 : 0;
  const ny = rect.height > 0 ? -(clientY / rect.height) * 2 + 1 : 0;
  return { nx, ny, clientX, clientY };
}

/**
 * Hook de entradas unificado con soporte completo para:
 * 1. Teclado estándar (WASD, Flechas, Enter, Espacio).
 * 2. Puntero táctil y ratón (NDC para raycasting 3D).
 * 3. Joysticks analógicos y Gamepads USB / Bluetooth (Standard Gamepad API de navegadores y Android).
 * 4. Joystick virtual en pantalla sincronizado a través de `virtualInput`.
 */
export function useInput(
  containerRef: RefObject<HTMLDivElement>,
  options: { enabled?: boolean } = {},
): MutableRefObject<InputSnapshot> {
  const { enabled = true } = options;
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: { nx: 0, ny: 0, clientX: 0, clientY: 0, down: false },
    axisX: 0,
    axisY: 0,
    gamepadConnected: false,
  });

  useEffect(() => {
    const keyboardActions: Record<InputAction, boolean> = createEmptyActions();
    const gamepadActions: Record<InputAction, boolean> = createEmptyActions();
    let activePointerId: number | null = null;

    const syncCombinedActions = () => {
      const vState = virtualInput.getState();
      inputRef.current.actions.left = keyboardActions.left || gamepadActions.left || vState.left;
      inputRef.current.actions.right = keyboardActions.right || gamepadActions.right || vState.right;
      inputRef.current.actions.up = keyboardActions.up || gamepadActions.up || vState.up;
      inputRef.current.actions.down = keyboardActions.down || gamepadActions.down || vState.down;
      inputRef.current.actions.confirm = keyboardActions.confirm || gamepadActions.confirm;
      inputRef.current.actions.cancel = keyboardActions.cancel || gamepadActions.cancel;
    };

    const resetAllInputs = () => {
      activePointerId = null;
      (Object.keys(keyboardActions) as InputAction[]).forEach((k) => {
        keyboardActions[k] = false;
        gamepadActions[k] = false;
      });
      virtualInput.reset();
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = { nx: 0, ny: 0, clientX: 0, clientY: 0, down: false };
      inputRef.current.axisX = 0;
      inputRef.current.axisY = 0;
    };

    if (!enabled) {
      resetAllInputs();
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableEventTarget(event.target) || isNonGameplayKeyEvent(event)) {
        return;
      }
      setLastInputDevice('keyboard');
      const action = ACTION_KEYS[event.key];
      if (!action) return;
      keyboardActions[action] = true;
      syncCombinedActions();
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key];
      if (isEditableEventTarget(event.target)) {
        if (action && keyboardActions[action]) {
          keyboardActions[action] = false;
          syncCombinedActions();
        }
        return;
      }
      if (!action) return;
      keyboardActions[action] = false;
      syncCombinedActions();
    };

    const container = containerRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      const isTouch = event.pointerType === 'touch' || event.pointerType === 'pen';
      setLastInputDevice(isTouch ? 'touch' : 'keyboard');
      if (!container) return;
      activePointerId = event.pointerId;
      const pos = getPointerNDC(event, container);
      inputRef.current.pointer = { ...pos, down: true };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!container) return;
      if (
        activePointerId !== null &&
        event.pointerId !== undefined &&
        event.pointerId !== activePointerId
      ) {
        return;
      }
      const pos = getPointerNDC(event, container);
      inputRef.current.pointer = { ...pos, down: inputRef.current.pointer.down };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (
        activePointerId !== null &&
        event.pointerId !== undefined &&
        event.pointerId !== activePointerId
      ) {
        return;
      }
      if (!inputRef.current.pointer.down && !inputRef.current.actions.tap) {
        activePointerId = null;
        return;
      }
      activePointerId = null;
      if (container) {
        const pos = getPointerNDC(event, container);
        inputRef.current.pointer = { ...pos, down: false };
      } else {
        inputRef.current.pointer = { ...inputRef.current.pointer, down: false };
      }
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      resetAllInputs();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    // Soporte para Gamepad / Joystick físico mediante bucle periódico
    let animId: number;
    const pollGamepad = () => {
      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        const gamepads = navigator.getGamepads();
        const gp = gamepads[0] || gamepads[1] || gamepads[2] || gamepads[3];

        if (gp && gp.connected) {
          inputRef.current.gamepadConnected = true;

          // Ejes de la palanca izquierda (Stick izquierdo)
          const rawX = gp.axes[0] || 0;
          const rawY = gp.axes[1] || 0;

          // Zona muerta (deadzone) del 15% para evitar deriva
          const deadzone = 0.15;
          const stickX = Math.abs(rawX) > deadzone ? rawX : 0;
          const stickY = Math.abs(rawY) > deadzone ? rawY : 0;

          inputRef.current.axisX = stickX;
          inputRef.current.axisY = stickY;

          // Botones de dirección (D-Pad del mando)
          const dpadUp = Boolean(gp.buttons[12]?.pressed);
          const dpadDown = Boolean(gp.buttons[13]?.pressed);
          const dpadLeft = Boolean(gp.buttons[14]?.pressed);
          const dpadRight = Boolean(gp.buttons[15]?.pressed);

          // Botón A / X (Confirmar / Tirar / Interactuar)
          const btnA = Boolean(gp.buttons[0]?.pressed);
          // Botón B / Círculo (Cancelar / Menú)
          const btnB = Boolean(gp.buttons[1]?.pressed);

          // Recalcular en cada frame el estado del gamepad (true/false) sin quedar bloqueado al soltar
          gamepadActions.left = stickX < -0.3 || dpadLeft;
          gamepadActions.right = stickX > 0.3 || dpadRight;
          gamepadActions.up = stickY < -0.3 || dpadUp;
          gamepadActions.down = stickY > 0.3 || dpadDown;
          gamepadActions.confirm = btnA;
          gamepadActions.cancel = btnB;

          if (
            gamepadActions.left ||
            gamepadActions.right ||
            gamepadActions.up ||
            gamepadActions.down ||
            gamepadActions.confirm ||
            gamepadActions.cancel
          ) {
            setLastInputDevice('gamepad');
          }

          syncCombinedActions();
        } else {
          if (inputRef.current.gamepadConnected) {
            inputRef.current.gamepadConnected = false;
            inputRef.current.axisX = 0;
            inputRef.current.axisY = 0;
            gamepadActions.left = false;
            gamepadActions.right = false;
            gamepadActions.up = false;
            gamepadActions.down = false;
            gamepadActions.confirm = false;
            gamepadActions.cancel = false;
            syncCombinedActions();
          }
        }
      }
      animId = requestAnimationFrame(pollGamepad);
    };

    const unsubscribeVirtual = virtualInput.subscribe(syncCombinedActions);
    syncCombinedActions();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerUp, true);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (container) {
      container.addEventListener('pointerdown', handlePointerDown);
      container.addEventListener('pointermove', handlePointerMove);
      container.addEventListener('pointerup', handlePointerUp);
      container.addEventListener('pointercancel', handlePointerUp);
    }

    animId = requestAnimationFrame(pollGamepad);

    return () => {
      cancelAnimationFrame(animId);
      unsubscribeVirtual();
      resetAllInputs();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointerup', handlePointerUp, true);
      window.removeEventListener('pointercancel', handlePointerUp, true);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (container) {
        container.removeEventListener('pointerdown', handlePointerDown);
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerup', handlePointerUp);
        container.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [containerRef, enabled]);

  return inputRef;
}
