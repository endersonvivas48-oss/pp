import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  ShaderPass,
} from 'three-stdlib';

export interface CombatPostFxProps {
  /** Activa el composer de bloom. Si es false se usa el render por defecto de R3F. */
  enabled?: boolean;
  /** Intensidad del bloom. */
  strength?: number;
  /** Radio de dispersion del bloom. */
  radius?: number;
  /** Luminancia minima (espacio lineal) para emitir bloom. */
  threshold?: number;
}

const OUTPUT_TONEMAPPING_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    varying vec2 vUv;

    vec3 RRTAndODTFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    vec3 ACESFilmicToneMappingCustom(vec3 color) {
      const mat3 ACESInputMat = mat3(
        vec3(0.59719, 0.07600, 0.02840),
        vec3(0.35458, 0.90834, 0.13383),
        vec3(0.04823, 0.01566, 0.83777)
      );
      const mat3 ACESOutputMat = mat3(
        vec3( 1.60475, -0.10208, -0.00327),
        vec3(-0.53108,  1.10813, -0.07276),
        vec3(-0.07367, -0.00605,  1.07602)
      );
      color *= uExposure / 0.6;
      color = ACESInputMat * color;
      color = RRTAndODTFit(color);
      color = ACESOutputMat * color;
      return clamp(color, 0.0, 1.0);
    }

    vec3 linearToSRGBCustom(vec3 c) {
      return mix(
        pow(c, vec3(0.41666)) * 1.055 - vec3(0.055),
        c * 12.92,
        vec3(lessThanEqual(c, vec3(0.0031308)))
      );
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 mapped = ACESFilmicToneMappingCustom(max(texel.rgb, vec3(0.0)));
      gl_FragColor = vec4(linearToSRGBCustom(mapped), texel.a);
    }
  `,
};

/**
 * Postprocesado de la Arena de Combate.
 *
 * - Usa pases de `three/examples/jsm` compatibles con el runtime.
 * - Se monta dentro del `<Canvas>` compartido y toma el control del render con
 *   `useFrame(..., 1)`; R3F omite su render automatico cuando hay prioridad > 0.
 * - `RenderPass` dibuja en un buffer HalfFloat lineal: el bloom trabaja en HDR y
 *   el pase final aplica ACES Filmic + sRGB, igual que el resto del juego.
 * - Recrea el composer si cambia el contexto WebGL, la escena o la camara, y
 *   libera sus render targets al desmontar (incluye remontajes por `retryKey`).
 */
export const CombatPostFx = React.memo(function CombatPostFx({
  enabled = true,
  strength = 0.26,
  radius = 0.35,
  threshold = 0.95,
}: CombatPostFxProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);

  const composerRef = useRef<EffectComposer | null>(null);
  const bloomRef = useRef<UnrealBloomPass | null>(null);
  const outputPassRef = useRef<ShaderPass | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, size.width),
      Math.max(1, size.height),
      {
        type: THREE.HalfFloatType,
      }
    );
    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(gl.getPixelRatio());

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      strength,
      radius,
      threshold
    );
    composer.addPass(bloomPass);

    const outputPass = new ShaderPass(OUTPUT_TONEMAPPING_SHADER);
    outputPass.material.toneMapped = false;
    outputPass.uniforms.uExposure.value = gl.toneMappingExposure ?? 1.0;
    composer.addPass(outputPass);

    composer.setSize(Math.max(1, size.width), Math.max(1, size.height));

    composerRef.current = composer;
    bloomRef.current = bloomPass;
    outputPassRef.current = outputPass;

    return () => {
      composerRef.current = null;
      bloomRef.current = null;
      outputPassRef.current = null;
      try {
        renderPass.dispose();
      } catch (_) {}
      try {
        bloomPass.dispose();
      } catch (_) {}
      try {
        outputPass.dispose();
      } catch (_) {}
      try {
        composer.dispose();
      } catch (_) {}
      try {
        renderTarget.dispose();
      } catch (_) {}
    };
    // El composer se recrea solo cuando cambia el contexto, la escena o la camara.
    // Tamano y parametros se sincronizan en el efecto siguiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, gl, scene, camera]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    composer.setPixelRatio(dpr);
    composer.setSize(Math.max(1, size.width), Math.max(1, size.height));
    if (bloomRef.current) {
      bloomRef.current.strength = strength;
      bloomRef.current.radius = radius;
      bloomRef.current.threshold = threshold;
    }
  }, [dpr, size.width, size.height, strength, radius, threshold]);

  useFrame((state) => {
    const composer = composerRef.current;
    if (!enabled || !composer) {
      // Sin composer replicamos el render por defecto de R3F: la suscripcion
      // con prioridad 1 desactiva su render automatico.
      state.gl.render(state.scene, state.camera);
      return;
    }
    if (outputPassRef.current) {
      outputPassRef.current.uniforms.uExposure.value = state.gl.toneMappingExposure ?? 1.0;
    }
    composer.render();
  }, 1);

  return null;
});
