import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createRoot } from 'react-dom/client';

type ReactRoot = ReturnType<typeof createRoot>;

export interface SafeHtmlProps {
  position?: [number, number, number];
  center?: boolean;
  distanceFactor?: number;
  zIndex?: number;
  zIndexRange?: [number, number];
  className?: string;
  style?: React.CSSProperties;
  prepend?: boolean;
  target?: HTMLElement | React.RefObject<HTMLElement | null>;
  /**
   * Contenido DOM proyectado sobre la escena 3D.
   * NOTA ARQUITECTÓNICA: Se monta en una raíz React independiente (`createRoot`), por lo que
   * los hijos NO heredan contextos React (`useContext`) del árbol principal (`App`) ni de R3F.
   * Pasa siempre datos y callbacks de forma explícita por props.
   */
  children?: React.ReactNode;
}

const tempWorldPos = new THREE.Vector3();
const tempProjected = new THREE.Vector3();

function resolveTargetElement(
  target: SafeHtmlProps['target'],
  fallbackParent: HTMLElement | null | undefined
): HTMLElement | null {
  if (target) {
    if (typeof HTMLElement !== 'undefined' && target instanceof HTMLElement) {
      return target;
    }
    if (typeof target === 'object' && 'current' in target && target.current) {
      return target.current;
    }
  }
  return fallbackParent ?? null;
}

/**
 * Reemplazo seguro para React 19 de `<Html>` de `@react-three/drei`.
 * - Crea un nuevo contenedor DOM por ciclo de montaje (sin colisiones de `createRoot`).
 * - Difiere `root.unmount()` al siguiente macrotask para evitar desmontajes síncronos en `useLayoutEffect`.
 * - Lee `state.size` y `state.camera` directamente en `useFrame` para mantener alineación tras redimensionar.
 *
 * @remarks
 * **Aislamiento de contexto React (limitación arquitectónica deliberada):**
 * Este componente monta una raíz DOM independiente con `createRoot(el)` en lugar de `createPortal`
 * para evitar conflictos entre el reconciliador de `@react-three/fiber` y React 19 durante el desmontaje.
 * Como consecuencia, ningún componente hijo dentro de `<SafeHtml>` / `<Html>` hereda contextos React
 * superiores (por ejemplo, `CampaignPlayerContext`, `BattleFeedbackContext`, `CombatHoverContext` o
 * el contexto interno de R3F). Cualquier valor o callback requerido dentro del overlay debe pasarse
 * explícitamente mediante props o re-proveerse dentro de `children`.
 */
export function SafeHtml({
  position = [0, 0, 0],
  center = false,
  distanceFactor,
  zIndex = 20,
  zIndexRange,
  className,
  style,
  prepend = false,
  target,
  children,
}: SafeHtmlProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { gl } = useThree();

  const elRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<ReactRoot | null>(null);

  const effectiveZIndex = Array.isArray(zIndexRange) ? zIndexRange[0] : zIndex;

  const childrenRef = useRef<React.ReactNode>(children);
  childrenRef.current = children;
  const classNameRef = useRef<string | undefined>(className);
  classNameRef.current = className;
  const styleRef = useRef<React.CSSProperties | undefined>(style);
  styleRef.current = style;
  const centerRef = useRef<boolean>(center);
  centerRef.current = center;
  const distanceFactorRef = useRef<number | undefined>(distanceFactor);
  distanceFactorRef.current = distanceFactor;
  const zIndexRef = useRef<number>(effectiveZIndex);
  zIndexRef.current = effectiveZIndex;

  const lastRenderedRef = useRef<{
    root: ReactRoot | null;
    children: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
  }>({ root: null, children: null });

  const lastLayoutRef = useRef<{
    visible: boolean;
    transform: string;
    width: number;
    height: number;
    distanceFactor?: number;
    center: boolean;
  }>({
    visible: false,
    transform: '',
    width: 0,
    height: 0,
    distanceFactor: undefined,
    center: false,
  });

  // Crear un nodo DOM fresco por cada ciclo de montaje/target/prepend para evitar doble createRoot sobre el mismo elemento
  useEffect(() => {
    const host = resolveTargetElement(target, gl.domElement?.parentElement);
    if (!host) return;

    const el = document.createElement('div');
    el.style.position = 'absolute';
    el.style.top = '0px';
    el.style.left = '0px';
    el.style.transformOrigin = centerRef.current ? 'center center' : '0 0';
    el.style.pointerEvents = 'none';
    el.style.userSelect = 'none';
    el.style.zIndex = String(zIndexRef.current);
    el.style.display = 'none';
    el.style.willChange = 'transform';

    if (prepend && host.firstChild) {
      host.insertBefore(el, host.firstChild);
    } else {
      host.appendChild(el);
    }

    // Raíz React DOM aislada (intencional): evita warnings/errores de desmontaje en React 19 + R3F,
    // pero corta la propagación de React Context desde el árbol padre; los hijos deben recibir props explícitas.
    const root = createRoot(el);
    elRef.current = el;
    rootRef.current = root;
    lastLayoutRef.current = {
      visible: false,
      transform: '',
      width: 0,
      height: 0,
      distanceFactor: distanceFactorRef.current,
      center: centerRef.current,
    };

    const initialChildren = childrenRef.current;
    const initialClassName = classNameRef.current;
    const initialStyle = styleRef.current;
    lastRenderedRef.current = {
      root,
      children: initialChildren,
      className: initialClassName,
      style: initialStyle,
    };

    try {
      root.render(
        <div className={initialClassName} style={initialStyle}>
          {initialChildren}
        </div>
      );
    } catch (_) {}

    return () => {
      el.style.display = 'none';
      el.style.pointerEvents = 'none';
      if (elRef.current === el) elRef.current = null;
      if (rootRef.current === root) rootRef.current = null;
      if (lastRenderedRef.current.root === root) {
        lastRenderedRef.current.root = null;
      }

      window.setTimeout(() => {
        try {
          root.unmount();
        } catch (_) {}
        try {
          if (el.parentNode) {
            el.parentNode.removeChild(el);
          }
        } catch (_) {}
      }, 0);
    };
  }, [gl, target, prepend]);

  // Actualizar propiedades visuales del contenedor sin desmontar el root
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.style.zIndex = String(effectiveZIndex);
    el.style.transformOrigin = center ? 'center center' : '0 0';
  }, [effectiveZIndex, center]);

  // Re-renderizar la raíz DOM aislada solo cuando cambian children, className o style.
  // (No es un `createPortal`: cualquier `useContext` dentro de `children` leerá solo su valor por defecto
  // salvo que exista un Provider explícito dentro del propio subárbol de `children`.)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const prev = lastRenderedRef.current;
    if (
      prev.root === root &&
      prev.children === children &&
      prev.className === className &&
      prev.style === style
    ) {
      return;
    }
    lastRenderedRef.current = { root, children, className, style };
    try {
      root.render(
        <div className={className} style={style}>
          {children}
        </div>
      );
    } catch (_) {}
  }, [children, className, style]);

  useFrame((state) => {
    const el = elRef.current;
    const grp = groupRef.current;
    if (!el || !grp) return;

    const { camera, size } = state;
    grp.getWorldPosition(tempWorldPos);
    tempProjected.copy(tempWorldPos).project(camera);

    const isBehindOrClipped =
      tempProjected.z < -1 ||
      tempProjected.z > 1 ||
      !Number.isFinite(tempProjected.x) ||
      !Number.isFinite(tempProjected.y);

    if (isBehindOrClipped) {
      if (lastLayoutRef.current.visible) {
        el.style.display = 'none';
        lastLayoutRef.current.visible = false;
      }
      return;
    }

    const x = (tempProjected.x * 0.5 + 0.5) * size.width;
    const y = (-tempProjected.y * 0.5 + 0.5) * size.height;

    const activeDistanceFactor = distanceFactorRef.current;
    const activeCenter = centerRef.current;

    let scale = 1;
    if (typeof activeDistanceFactor === 'number' && activeDistanceFactor > 0) {
      const dist = camera.position.distanceTo(tempWorldPos);
      const fovDeg =
        'fov' in camera && typeof (camera as THREE.PerspectiveCamera).fov === 'number'
          ? (camera as THREE.PerspectiveCamera).fov
          : 45;
      const vFOV = fovDeg * (Math.PI / 180);
      const visibleHeight = 2 * Math.tan(vFOV / 2) * Math.max(0.5, dist);
      const rawScale = activeDistanceFactor / Math.max(0.5, visibleHeight);
      scale = Math.min(1.3, Math.max(0.55, rawScale));
    }

    const nextTransform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ${
      activeCenter ? 'translate(-50%, -50%) ' : ''
    }scale(${scale.toFixed(3)})`;

    const prev = lastLayoutRef.current;
    if (!prev.visible) {
      el.style.display = 'block';
      prev.visible = true;
    }

    const viewportChanged =
      prev.width !== size.width ||
      prev.height !== size.height ||
      prev.distanceFactor !== activeDistanceFactor ||
      prev.center !== activeCenter;

    if (viewportChanged || prev.transform !== nextTransform) {
      el.style.transform = nextTransform;
      prev.transform = nextTransform;
      prev.width = size.width;
      prev.height = size.height;
      prev.distanceFactor = activeDistanceFactor;
      prev.center = activeCenter;
    }
  });

  return <group ref={groupRef} position={position} />;
}

/**
 * Alias compatible con `<Html>` de `@react-three/drei` respaldado por {@link SafeHtml}.
 * Recuerda no consumir `useContext` del árbol principal dentro de sus hijos: pasa props explícitas.
 */
export const Html = SafeHtml;
export default SafeHtml;
