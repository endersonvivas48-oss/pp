import * as THREE from 'three';

/**
 * Texturas procedurales cacheadas y optimizadas mediante Canvas en memoria
 * para la Ciudad de las Siete Puertas
 */
const textureCache = new Map<string, THREE.CanvasTexture>();

export function disposeCityTextures(): void {
  textureCache.forEach((tex) => {
    try {
      if (typeof ImageBitmap !== 'undefined' && tex.image instanceof ImageBitmap) {
        tex.image.close();
      }
    } catch (_) {}
    try {
      tex.dispose();
    } catch (_) {}
  });
  textureCache.clear();
}

export function createProceduralTexture(
  cacheKey: string,
  generator: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  size = 256,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  generator(ctx, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 1. Textura de Calzada de Adoquines Medievales Claros
export function getCobblestoneRoadTexture(): THREE.CanvasTexture {
  return createProceduralTexture(
    'cobblestone_road',
    (ctx, w, h) => {
      // Fondo de mortero de piedra claro
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, w, h);

      const rows = 8;
      const cols = 8;
      const rh = h / rows;
      const rw = w / cols;

      for (let r = 0; r < rows; r++) {
        const offsetX = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + offsetX + 2;
          const y = r * rh + 2;
          const pw = rw - 4;
          const ph = rh - 4;

          const seed = Math.sin(r * 19 + c * 37);
          const lightness = 52 + Math.floor(seed * 12);
          ctx.fillStyle = `hsl(210, 16%, ${lightness}%)`;
          ctx.fillRect(x, y, pw, ph);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.fillRect(x, y, pw, 2);
          ctx.fillRect(x, y, 2, ph);

          ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
          ctx.fillRect(x, y + ph - 2, pw, 2);
          ctx.fillRect(x + pw - 2, y, 2, ph);
        }
      }

      // Granulado sutil de piedra
      for (let i = 0; i < 400; i++) {
        const gx = Math.random() * w;
        const gy = Math.random() * h;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)';
        ctx.fillRect(gx, gy, 2, 2);
      }
    },
    256,
    6,
    6
  );
}

// 2. Textura de Fachada de Sillar de Piedra Clara
export function getStoneWallTexture(baseHue = 210, baseSat = 20): THREE.CanvasTexture {
  return createProceduralTexture(
    `stone_wall_${baseHue}_${baseSat}`,
    (ctx, w, h) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, h);

      const rows = 8;
      const cols = 5;
      const rh = h / rows;
      const rw = w / cols;

      for (let r = 0; r < rows; r++) {
        const offsetX = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + offsetX + 2;
          const y = r * rh + 2;
          const pw = rw - 4;
          const ph = rh - 4;

          const val = 48 + Math.floor(Math.sin(r * 23 + c * 31) * 10);
          ctx.fillStyle = `hsl(${baseHue}, ${baseSat}%, ${val}%)`;
          ctx.fillRect(x, y, pw, ph);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.fillRect(x, y, pw, 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.fillRect(x, y + ph - 2, pw, 2);
        }
      }
    },
    256,
    3,
    2
  );
}

// 3. Textura de Tejas de Arcilla con Variación Tonal y Desgaste Sutil
export function getRoofTileTexture(colorHex = '#b91c1c'): THREE.CanvasTexture {
  return createProceduralTexture(
    `roof_tile_${colorHex}`,
    (ctx, w, h) => {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, 0, w, h);

      const rows = 12;
      const cols = 10;
      const rh = h / rows;
      const rw = w / cols;

      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const offsetX = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + offsetX;
          ctx.fillStyle = colorHex;
          ctx.fillRect(x + 1, y + 2, rw - 2, rh - 3);

          // Variación sutil de sombra/luz por teja individual (determinista)
          const seed = Math.sin(r * 31.7 + c * 17.3) * 43758.5453;
          const frac = seed - Math.floor(seed);
          if (frac < 0.42) {
            ctx.fillStyle = `rgba(15, 23, 42, ${(0.08 + frac * 0.22).toFixed(2)})`;
            ctx.fillRect(x + 1, y + 2, rw - 2, rh - 3);
          } else if (frac > 0.72) {
            ctx.fillStyle = `rgba(255, 248, 235, ${((frac - 0.72) * 0.32).toFixed(2)})`;
            ctx.fillRect(x + 1, y + 2, rw - 2, rh - 3);
          }

          // Borde inferior sombreado y canto superior iluminado
          ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
          ctx.fillRect(x + 1, y + rh - 3, rw - 2, 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(x + 1, y + 2, rw - 2, 1.5);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.fillRect(x + rw - 2, y + 2, 1.5, rh - 3);
        }
      }

      // Sombreado vertical suave desde cumbrera hacia alero
      const shadeGrad = ctx.createLinearGradient(0, 0, 0, h);
      shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      shadeGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
      shadeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
      ctx.fillStyle = shadeGrad;
      ctx.fillRect(0, 0, w, h);
    },
    256,
    2,
    4
  );
}

// 4. Textura de Mármol de la Plaza Central Ritual
export function getAstralPlazaTexture(): THREE.CanvasTexture {
  return createProceduralTexture(
    'astral_plaza',
    (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.44, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 7; i++) {
        const angle = (i * Math.PI * 2) / 7;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle) * w * 0.44, cy + Math.sin(angle) * h * 0.44);
        ctx.stroke();
      }
    },
    256,
    1,
    1
  );
}

// 5. Textura Procedural de Cúpula Celeste con Nubes Suaves por Ciclo Solar y Campaña
export function getCitySkyDomeTexture(
  timeOfDay: 0 | 1 | 2,
  campaignIndex: number
): THREE.CanvasTexture {
  const modeKey =
    timeOfDay === 1
      ? 'sunset'
      : timeOfDay === 2
      ? 'night'
      : campaignIndex === 1
      ? 'abyss'
      : campaignIndex === 3
      ? 'necropolis'
      : 'daylight';
  const cacheKey = `city_skydome_${modeKey}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (modeKey === 'sunset') {
    grad.addColorStop(0.0, '#1e1b3a');
    grad.addColorStop(0.24, '#5b2a4a');
    grad.addColorStop(0.42, '#b4533c');
    grad.addColorStop(0.52, '#f59e42');
    grad.addColorStop(0.62, '#7c3f24');
    grad.addColorStop(1.0, '#2c1810');
  } else if (modeKey === 'night') {
    grad.addColorStop(0.0, '#020617');
    grad.addColorStop(0.3, '#0b1530');
    grad.addColorStop(0.48, '#1e2e4f');
    grad.addColorStop(0.58, '#152036');
    grad.addColorStop(1.0, '#090e1a');
  } else if (modeKey === 'abyss') {
    grad.addColorStop(0.0, '#120826');
    grad.addColorStop(0.28, '#2d154f');
    grad.addColorStop(0.48, '#5b347a');
    grad.addColorStop(0.58, '#2e1c42');
    grad.addColorStop(1.0, '#12091d');
  } else if (modeKey === 'necropolis') {
    grad.addColorStop(0.0, '#040c1a');
    grad.addColorStop(0.3, '#0f253c');
    grad.addColorStop(0.49, '#244b66');
    grad.addColorStop(0.6, '#132638');
    grad.addColorStop(1.0, '#07111c');
  } else {
    // Cielo matutino (08:50): degradado azul claro suave y aireado hacia un horizonte luminoso
    grad.addColorStop(0.0, '#4b8ad0');
    grad.addColorStop(0.2, '#72ace2');
    grad.addColorStop(0.37, '#9fcaf0');
    grad.addColorStop(0.49, '#cfe5f6');
    grad.addColorStop(0.58, '#bfd9ee');
    grad.addColorStop(1.0, '#7d99b5');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Estrellas sutiles para noche y atmósferas oscuras
  if (modeKey === 'night' || modeKey === 'necropolis' || modeKey === 'abyss') {
    for (let i = 0; i < 150; i++) {
      const sx = ((Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1 + 1) % 1;
      const sy = (((Math.sin(i * 269.5 + 11.3) * 43758.5453) % 1 + 1) % 1) * 0.44;
      const alpha = 0.25 + (((i * 19) % 10) / 10) * 0.65;
      const r = i % 7 === 0 ? 1.5 : 0.9;
      ctx.fillStyle = `rgba(226, 238, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx * w, sy * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bandas suaves de nubes pictóricas a lo largo del horizonte superior (sin costura horizontal)
  const cloudColorMain =
    modeKey === 'sunset'
      ? 'rgba(255, 208, 152, 0.28)'
      : modeKey === 'night'
      ? 'rgba(148, 178, 224, 0.14)'
      : modeKey === 'abyss'
      ? 'rgba(196, 154, 245, 0.18)'
      : modeKey === 'necropolis'
      ? 'rgba(125, 211, 252, 0.15)'
      : 'rgba(255, 253, 248, 0.42)';

  const cloudColorShadow =
    modeKey === 'sunset'
      ? 'rgba(124, 45, 58, 0.24)'
      : modeKey === 'night'
      ? 'rgba(30, 41, 72, 0.25)'
      : modeKey === 'abyss'
      ? 'rgba(59, 24, 96, 0.25)'
      : modeKey === 'necropolis'
      ? 'rgba(15, 38, 62, 0.24)'
      : 'rgba(154, 184, 216, 0.2)';

  const drawWrappedCloud = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string
  ) => {
    const offsets = [-w, 0, w];
    for (const off of offsets) {
      const px = cx + off;
      if (px + rx < -10 || px - rx > w + 10) continue;
      ctx.save();
      ctx.translate(px, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const cg = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      cg.addColorStop(0, color);
      cg.addColorStop(0.52, color);
      cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const cloudCount = modeKey === 'daylight' ? 20 : 34;
  for (let i = 0; i < cloudCount; i++) {
    const u = ((Math.sin(i * 73.1 + 9.2) * 43758.5453) % 1 + 1) % 1;
    const v =
      modeKey === 'daylight'
        ? 0.16 + (((Math.sin(i * 191.7 + 4.1) * 43758.5453) % 1 + 1) % 1) * 0.25
        : 0.14 + (((Math.sin(i * 191.7 + 4.1) * 43758.5453) % 1 + 1) % 1) * 0.31;
    const rx = modeKey === 'daylight' ? 28 + ((i * 19) % 36) : 38 + ((i * 23) % 62);
    const ry = modeKey === 'daylight' ? 7 + ((i * 7) % 9) : 10 + ((i * 11) % 16);
    drawWrappedCloud(u * w, v * h + 3, rx * 1.04, ry * 0.88, cloudColorShadow);
    drawWrappedCloud(u * w, v * h, rx, ry, cloudColorMain);
  }

  // Brillo solar o lunar suave cerca del horizonte
  const orbX = w * 0.32;
  const orbY = modeKey === 'sunset' ? h * 0.44 : modeKey === 'daylight' ? h * 0.35 : h * 0.31;
  const orbRadius = modeKey === 'sunset' ? 92 : modeKey === 'daylight' ? 84 : 68;
  const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, orbRadius);
  if (modeKey === 'sunset') {
    orbGrad.addColorStop(0, 'rgba(255, 241, 194, 0.72)');
    orbGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.34)');
    orbGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  } else if (modeKey === 'night' || modeKey === 'necropolis') {
    orbGrad.addColorStop(0, 'rgba(224, 242, 254, 0.55)');
    orbGrad.addColorStop(0.3, 'rgba(125, 211, 252, 0.18)');
    orbGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  } else if (modeKey === 'abyss') {
    orbGrad.addColorStop(0, 'rgba(233, 213, 255, 0.45)');
    orbGrad.addColorStop(0.35, 'rgba(168, 85, 247, 0.18)');
    orbGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  } else {
    orbGrad.addColorStop(0, 'rgba(255, 249, 226, 0.72)');
    orbGrad.addColorStop(0.38, 'rgba(255, 234, 188, 0.28)');
    orbGrad.addColorStop(1, 'rgba(255, 234, 188, 0)');
  }
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbRadius, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 6. Textura de Placa Flotante 3D Ligera para Nombres de Personajes/NPCs
export function getFloatingNameplateTexture(
  titleLine: string,
  subtitleLine?: string,
  titleColor = '#bef264',
  subtitleColor = '#a7f3d0'
): THREE.CanvasTexture {
  const safeTitle = (titleLine || '').trim().slice(0, 28);
  const safeSub = (subtitleLine || '').trim().slice(0, 32);
  const cacheKey = `nameplate_${safeTitle}|${safeSub}|${titleColor}|${subtitleColor}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 320;
  const h = 84;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (safeSub) {
    ctx.font = '700 22px Georgia, serif';
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.94)';
    ctx.lineWidth = 6;
    ctx.strokeText(safeTitle, w / 2, 26);
    ctx.fillStyle = titleColor;
    ctx.fillText(safeTitle, w / 2, 26);

    ctx.font = '700 17px system-ui, -apple-system, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeText(`<${safeSub}>`, w / 2, 54);
    ctx.fillStyle = subtitleColor;
    ctx.fillText(`<${safeSub}>`, w / 2, 54);
  } else {
    ctx.font = '800 24px Georgia, serif';
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.94)';
    ctx.lineWidth = 6;
    ctx.strokeText(safeTitle, w / 2, h / 2);
    ctx.fillStyle = titleColor;
    ctx.fillText(safeTitle, w / 2, h / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 7. Textura Procedural de Montañas Rocosas y Crestas con Degradado Atmosférico
export function getCitadelMountainTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'citadel_mountain_rock_v1',
    (ctx, w, h) => {
      // Degradado vertical desde base boscosa/terrosa sombreada hasta crestas rocosas brumosas
      const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0.0, '#d7dde6');
      baseGrad.addColorStop(0.22, '#aeb7c4');
      baseGrad.addColorStop(0.54, '#838c99');
      baseGrad.addColorStop(0.82, '#5c6662');
      baseGrad.addColorStop(1.0, '#434d44');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Estratos y aristas diagonales de roca escarpada (deterministas)
      for (let i = 0; i < 48; i++) {
        const s1 = Math.sin(i * 47.3 + 11.1) * 43758.5453;
        const s2 = Math.sin(i * 91.7 + 23.4) * 29713.1729;
        const s3 = Math.sin(i * 19.9 + 5.7) * 18371.4321;
        const u = s1 - Math.floor(s1);
        const v = s2 - Math.floor(s2);
        const f = s3 - Math.floor(s3);

        const x0 = u * w;
        const y0 = v * h;
        const dx = (f > 0.5 ? 1 : -1) * (16 + (i % 5) * 11);
        const dy = 26 + (i % 4) * 16;

        ctx.strokeStyle =
          i % 2 === 0
            ? `rgba(20, 28, 38, ${(0.12 + (i % 3) * 0.05).toFixed(2)})`
            : `rgba(232, 238, 246, ${(0.08 + (i % 3) * 0.04).toFixed(2)})`;
        ctx.lineWidth = 3 + (i % 4) * 2.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + dx, y0 + dy);
        ctx.stroke();

        // Repetición horizontal sin costura
        ctx.beginPath();
        ctx.moveTo(x0 - w, y0);
        ctx.lineTo(x0 - w + dx, y0 + dy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0 + w, y0);
        ctx.lineTo(x0 + w + dx, y0 + dy);
        ctx.stroke();
      }

      // Manchas sutiles de piedra, vegetación baja y neblina de cumbre
      for (let i = 0; i < 420; i++) {
        const rx = ((Math.sin(i * 127.1 + 7.3) * 43758.5453) % 1 + 1) % 1;
        const ry = ((Math.sin(i * 269.5 + 19.1) * 43758.5453) % 1 + 1) % 1;
        const sz = 2 + (i % 5) * 1.4;
        if (ry > 0.65) {
          ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 66, 44, 0.16)' : 'rgba(22, 30, 34, 0.14)';
        } else if (ry < 0.28) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(241, 245, 249, 0.14)' : 'rgba(100, 116, 139, 0.12)';
        } else {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 41, 59, 0.12)' : 'rgba(226, 232, 240, 0.1)';
        }
        ctx.fillRect(rx * w, ry * h, sz, sz);
      }
    },
    256,
    2,
    1
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// 8. Textura Procedural de Fachada para Edificios Lejanos y Muralla del Castillo
export type DistantFacadeVariant = 'tavern' | 'shop' | 'forge' | 'stone' | 'citadel' | 'neutral_plaster';

export function getDistantBuildingFacadeTexture(
  variant: DistantFacadeVariant
): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    `distant_facade_${variant}_v1`,
    (ctx, w, h) => {
      if (variant === 'tavern' || variant === 'neutral_plaster') {
        // Estuco cálido/marrón medieval con entramado de vigas de roble, zócalo de piedra y ventanas
        const isNeutral = variant === 'neutral_plaster';
        const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
        wallGrad.addColorStop(0, isNeutral ? '#d4d0c8' : '#966b47');
        wallGrad.addColorStop(0.55, isNeutral ? '#e5e1d8' : '#ab7d55');
        wallGrad.addColorStop(0.82, isNeutral ? '#c7c2b8' : '#855c3c');
        wallGrad.addColorStop(1, isNeutral ? '#949aa3' : '#57534e');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(0, 0, w, h);

        // Variación orgánica de yeso/revoque y vetas sutiles
        for (let i = 0; i < 360; i++) {
          const rx = ((Math.sin(i * 83.7 + 4.1) * 43758.5453) % 1 + 1) % 1;
          const ry = ((Math.sin(i * 197.3 + 12.9) * 43758.5453) % 1 + 1) % 1;
          const bw = 4 + (i % 5) * 3;
          const bh = 3 + (i % 4) * 2;
          ctx.fillStyle =
            i % 2 === 0 ? 'rgba(42, 24, 12, 0.08)' : 'rgba(255, 244, 224, 0.08)';
          ctx.fillRect(rx * w, ry * h, bw, bh);
        }

        // Zócalo inferior de mampostería de piedra
        const plinthY = Math.round(h * 0.78);
        ctx.fillStyle = isNeutral ? '#7a8088' : '#58534d';
        ctx.fillRect(0, plinthY, w, h - plinthY);
        for (let r = 0; r < 3; r++) {
          const sy = plinthY + r * ((h - plinthY) / 3);
          const off = (r % 2) * 16;
          for (let c = -1; c < 9; c++) {
            const sx = c * 32 + off;
            const tone = 44 + ((r * 13 + c * 7) % 12);
            ctx.fillStyle = `hsl(30, 8%, ${tone}%)`;
            ctx.fillRect(sx + 2, sy + 2, 28, (h - plinthY) / 3 - 4);
          }
        }

        // Entramado de vigas de madera oscura (verticales, horizontales y diagonales)
        const beamColor = isNeutral ? '#5a4a3f' : '#3d2515';
        const beamHighlight = isNeutral ? 'rgba(255,255,255,0.12)' : 'rgba(217, 165, 110, 0.16)';
        ctx.fillStyle = beamColor;
        // Vigas horizontales (alero, entreplanta y sobre-zócalo)
        ctx.fillRect(0, 0, w, 12);
        ctx.fillRect(0, Math.round(h * 0.42), w, 11);
        ctx.fillRect(0, plinthY - 8, w, 9);
        // Pilares verticales
        for (const vx of [0, 62, 124, 186, 246]) {
          ctx.fillRect(vx, 0, 10, plinthY);
          ctx.fillStyle = beamHighlight;
          ctx.fillRect(vx + 2, 0, 2, plinthY);
          ctx.fillStyle = beamColor;
        }
        // Riostras diagonales en planta superior
        ctx.strokeStyle = beamColor;
        ctx.lineWidth = 7;
        for (const bx of [8, 132]) {
          ctx.beginPath();
          ctx.moveTo(bx, Math.round(h * 0.42));
          ctx.lineTo(bx + 54, 12);
          ctx.stroke();
        }

        // Ventanas medievales empotradas con cálido resplandor tenue (solo en fachada completa)
        if (!isNeutral) {
          for (const wx of [24, 86, 148, 210]) {
            for (const wy of [32, 134]) {
              ctx.fillStyle = '#29180d';
              ctx.fillRect(wx - 3, wy - 3, 28, 36);
              const winGrad = ctx.createLinearGradient(wx, wy, wx, wy + 30);
              winGrad.addColorStop(0, '#452815');
              winGrad.addColorStop(0.5, '#b4692b');
              winGrad.addColorStop(1, '#e6a756');
              ctx.fillStyle = winGrad;
              ctx.fillRect(wx, wy, 22, 30);
              // Parteluz de plomo
              ctx.fillStyle = '#29180d';
              ctx.fillRect(wx + 10, wy, 2, 30);
              ctx.fillRect(wx, wy + 14, 22, 2);
              // Repisa
              ctx.fillStyle = '#4a2f1d';
              ctx.fillRect(wx - 5, wy + 31, 32, 4);
            }
          }
        }

        // Sombra suave bajo el alero
        const eaveShadow = ctx.createLinearGradient(0, 0, 0, 42);
        eaveShadow.addColorStop(0, 'rgba(15, 10, 8, 0.36)');
        eaveShadow.addColorStop(1, 'rgba(15, 10, 8, 0)');
        ctx.fillStyle = eaveShadow;
        ctx.fillRect(0, 0, w, 42);
        return;
      }

      // Variantes de mampostería medieval (shop, forge, stone, citadel)
      const palette =
        variant === 'shop'
          ? { mortar: '#221c33', hue: 262, sat: 22, light: 36, winGlow: '#c084fc', hasWindows: true }
          : variant === 'forge'
          ? { mortar: '#1e2733', hue: 212, sat: 16, light: 36, winGlow: '#fb923c', hasWindows: true }
          : variant === 'citadel'
          ? { mortar: '#3b4656', hue: 215, sat: 12, light: 50, winGlow: '#334155', hasWindows: false }
          : { mortar: '#2f3a48', hue: 214, sat: 13, light: 44, winGlow: '#f59e0b', hasWindows: false };

      ctx.fillStyle = palette.mortar;
      ctx.fillRect(0, 0, w, h);

      const rows = variant === 'citadel' ? 12 : 10;
      const cols = variant === 'citadel' ? 7 : 6;
      const rh = h / rows;
      const rw = w / cols;

      for (let r = 0; r < rows; r++) {
        const offsetX = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + offsetX + 1.5;
          const y = r * rh + 1.5;
          const pw = rw - 3;
          const ph = rh - 3;

          const n = Math.sin(r * 29.1 + c * 41.7) * 43758.5453;
          const frac = n - Math.floor(n);
          const l = palette.light + Math.round((frac - 0.5) * 14);
          ctx.fillStyle = `hsl(${palette.hue}, ${palette.sat}%, ${l}%)`;
          ctx.fillRect(x, y, pw, ph);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fillRect(x, y, pw, 1.5);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.fillRect(x, y + ph - 1.5, pw, 1.5);
        }
      }

      // Saeteras oscuras para la muralla y torres del castillo
      if (variant === 'citadel') {
        for (const sx of [48, 128, 208]) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
          ctx.fillRect(sx - 3, 56, 6, 28);
          ctx.fillRect(sx - 7, 66, 14, 4);
        }
      } else if (palette.hasWindows) {
        for (const wx of [34, 118, 202]) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(wx - 3, 58, 24, 34);
          ctx.fillStyle = palette.winGlow;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(wx, 62, 18, 26);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(wx + 8, 62, 2, 26);
          ctx.fillRect(wx, 74, 18, 2);
        }
      }

      // Sombreado vertical ambiental (base más húmeda/oscura, parte alta ligeramente más clara)
      const aoGrad = ctx.createLinearGradient(0, 0, 0, h);
      aoGrad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
      aoGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.05)');
      aoGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
      aoGrad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
      ctx.fillStyle = aoGrad;
      ctx.fillRect(0, 0, w, h);
    },
    256,
    variant === 'citadel' ? 4 : 2,
    variant === 'citadel' ? 2 : 1
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 9. Textura Procedural de Follaje Moteado para Copas de Árboles (compatible con tintado)
export function getFoliageCanopyTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'foliage_canopy_dappled_v1',
    (ctx, w, h) => {
      // Base neutra clara para multiplicar limpiamente con el color verde de cada copa
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#f4f7ee');
      grad.addColorStop(0.55, '#d2dec8');
      grad.addColorStop(1.0, '#8da084');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Racimos de hojas superpuestos con luces y sombras orgánicas (sin costura)
      for (let i = 0; i < 240; i++) {
        const s1 = Math.sin(i * 113.1 + 9.4) * 43758.5453;
        const s2 = Math.sin(i * 251.7 + 3.1) * 28191.7321;
        const s3 = Math.sin(i * 61.3 + 17.8) * 15913.2173;
        const cx = (s1 - Math.floor(s1)) * w;
        const cy = (s2 - Math.floor(s2)) * h;
        const f = s3 - Math.floor(s3);
        const r = 7 + (i % 6) * 2.8;

        ctx.fillStyle =
          f < 0.36
            ? 'rgba(34, 52, 28, 0.24)'
            : f < 0.72
            ? 'rgba(164, 188, 146, 0.24)'
            : 'rgba(248, 252, 232, 0.28)';

        for (const ox of [-w, 0, w]) {
          const px = cx + ox;
          if (px + r < 0 || px - r > w) continue;
          ctx.beginPath();
          ctx.ellipse(px, cy, r * 1.15, r * 0.78, f * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    256,
    2,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 10. Textura Procedural de Corteza de Roble para Troncos
export function getOakBarkTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'oak_bark_v1',
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#6a4e39');
      grad.addColorStop(0.65, '#533b2a');
      grad.addColorStop(1.0, '#36261a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 64; i++) {
        const s1 = Math.sin(i * 71.3 + 2.9) * 43758.5453;
        const x = (s1 - Math.floor(s1)) * w;
        const lw = 1.5 + (i % 4) * 1.4;
        ctx.strokeStyle =
          i % 2 === 0 ? 'rgba(24, 15, 10, 0.38)' : 'rgba(156, 124, 96, 0.22)';
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 4, h * 0.35, x - 4, h * 0.7, x + 2, h);
        ctx.stroke();
      }
    },
    128,
    2,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 11. Textura Procedural de Banda de Neblina Atmosférica para el Horizonte
export function getHorizonHazeTexture(hexColor: string): THREE.CanvasTexture {
  const safeHex = (hexColor || '#bcc6d4').toLowerCase();
  const cacheKey = `horizon_haze_${safeHex}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(safeHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.92)`);
  grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.68)`);
  grad.addColorStop(0.56, `rgba(${r}, ${g}, ${b}, 0.24)`);
  grad.addColorStop(0.82, `rgba(${r}, ${g}, ${b}, 0.0)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 12. Textura sutil de grano mineral/revoque neutro para romper planos lisos en edificios lejanos
export function getSubtleWeatheringGrainTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'subtle_weathering_grain_v1',
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#eae6df');
      grad.addColorStop(0.5, '#f5f3ee');
      grad.addColorStop(1.0, '#d2cec6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 480; i++) {
        const rx = ((Math.sin(i * 91.3 + 5.7) * 43758.5453) % 1 + 1) % 1;
        const ry = ((Math.sin(i * 173.9 + 11.2) * 43758.5453) % 1 + 1) % 1;
        const sz = 2 + (i % 5) * 1.6;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(40, 32, 26, 0.07)' : 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(rx * w, ry * h, sz, sz);
      }

      // Sutiles juntas horizontales de mampostería/vigas
      ctx.fillStyle = 'rgba(30, 26, 22, 0.07)';
      for (let y = 16; y < h; y += 32) {
        ctx.fillRect(0, y, w, 2);
      }
    },
    256,
    2,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 13. Textura radial cálida para charcos de luz de farolas, braseros y pórtico del Coliseo
export function getWarmLightGlowTexture(hexColor = '#ffaa44'): THREE.CanvasTexture {
  const safeHex = (hexColor || '#ffaa44').toLowerCase();
  const cacheKey = `warm_light_glow_${safeHex}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(safeHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const coreR = Math.min(255, r + 42);
  const coreG = Math.min(255, g + 58);
  const coreB = Math.min(255, b + 88);

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * 0.02, c, c, size * 0.49);
  grad.addColorStop(0.0, `rgba(${coreR}, ${coreG}, ${coreB}, 0.96)`);
  grad.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, 0.68)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.24)`);
  grad.addColorStop(0.84, `rgba(${r}, ${g}, ${b}, 0.05)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 14. Textura de halo radial ultra-suave (sin borde recortado) para farolas y braseros nocturnos
export function getSoftRadialHaloTexture(hexColor = '#ff9e38'): THREE.CanvasTexture {
  const safeHex = (hexColor || '#ff9e38').toLowerCase();
  const cacheKey = `soft_radial_halo_v2_${safeHex}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(safeHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  const coreR = Math.min(255, r + 48);
  const coreG = Math.min(255, g + 72);
  const coreB = Math.min(255, b + 110);

  const c = size * 0.5;
  // Llega a alpha = 0 en 0.475 * size para garantizar margen completamente limpio sin borde cuadrado
  const grad = ctx.createRadialGradient(c, c, 0, c, c, size * 0.475);
  grad.addColorStop(0.0, `rgba(${coreR}, ${coreG}, ${coreB}, 0.82)`);
  grad.addColorStop(0.14, `rgba(${r}, ${g}, ${b}, 0.52)`);
  grad.addColorStop(0.32, `rgba(${r}, ${g}, ${b}, 0.24)`);
  grad.addColorStop(0.54, `rgba(${r}, ${g}, ${b}, 0.085)`);
  grad.addColorStop(0.76, `rgba(${r}, ${g}, ${b}, 0.022)`);
  grad.addColorStop(0.92, `rgba(${r}, ${g}, ${b}, 0.003)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 15. Textura procedural orgánica de llama suave (sin formas triangulares/cónicas duras)
export type OrganicFlameVariant = 'outer' | 'mid' | 'core' | 'lantern';

export function getOrganicFlameTexture(variant: OrganicFlameVariant): THREE.CanvasTexture {
  const cacheKey = `organic_flame_v1_${variant}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Dibuja un lóbulo de llama orgánico con bordes difuminados usando gradiente vertical + suave difuminado
  const drawSoftFlameLobe = (
    cx: number,
    baseY: number,
    width: number,
    height: number,
    tipLeanX: number,
    stops: Array<[number, string]>,
    blurPx: number
  ) => {
    ctx.save();
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx}px)`;
    }
    const topY = baseY - height;
    const grad = ctx.createLinearGradient(cx, baseY + width * 0.25, cx + tipLeanX, topY);
    for (const [stop, color] of stops) {
      grad.addColorStop(stop, color);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, baseY + width * 0.26);
    ctx.bezierCurveTo(
      cx - width * 0.92,
      baseY + width * 0.14,
      cx - width * 0.82,
      baseY - height * 0.44,
      cx + tipLeanX,
      topY
    );
    ctx.bezierCurveTo(
      cx + width * 0.82,
      baseY - height * 0.44,
      cx + width * 0.92,
      baseY + width * 0.14,
      cx,
      baseY + width * 0.26
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  if (variant === 'outer') {
    // Base cálida difusa envolviendo las brasas
    const baseGlow = ctx.createRadialGradient(128, 178, 8, 128, 166, 92);
    baseGlow.addColorStop(0.0, 'rgba(255, 166, 54, 0.72)');
    baseGlow.addColorStop(0.45, 'rgba(249, 108, 22, 0.34)');
    baseGlow.addColorStop(0.8, 'rgba(194, 52, 12, 0.08)');
    baseGlow.addColorStop(1.0, 'rgba(194, 52, 12, 0)');
    ctx.fillStyle = baseGlow;
    ctx.fillRect(0, 0, size, size);

    // Tres lenguas suaves superpuestas (izquierda, derecha y central) para silueta orgánica
    drawSoftFlameLobe(
      102,
      196,
      36,
      118,
      -12,
      [
        [0.0, 'rgba(255, 176, 66, 0.65)'],
        [0.45, 'rgba(249, 104, 22, 0.55)'],
        [0.82, 'rgba(220, 58, 14, 0.22)'],
        [1.0, 'rgba(180, 32, 8, 0)'],
      ],
      8
    );
    drawSoftFlameLobe(
      154,
      198,
      34,
      110,
      14,
      [
        [0.0, 'rgba(255, 170, 58, 0.62)'],
        [0.45, 'rgba(249, 100, 20, 0.52)'],
        [0.82, 'rgba(216, 54, 14, 0.2)'],
        [1.0, 'rgba(180, 32, 8, 0)'],
      ],
      8
    );
    drawSoftFlameLobe(
      128,
      202,
      50,
      158,
      7,
      [
        [0.0, 'rgba(255, 202, 88, 0.9)'],
        [0.36, 'rgba(255, 134, 30, 0.82)'],
        [0.72, 'rgba(234, 72, 16, 0.44)'],
        [0.92, 'rgba(196, 38, 10, 0.1)'],
        [1.0, 'rgba(180, 28, 8, 0)'],
      ],
      7
    );
  } else if (variant === 'mid') {
    // Capa intermedia dorado-ámbar con ligera curvatura opuesta a 'outer'
    const midGlow = ctx.createRadialGradient(128, 174, 6, 128, 160, 74);
    midGlow.addColorStop(0.0, 'rgba(255, 232, 136, 0.82)');
    midGlow.addColorStop(0.5, 'rgba(255, 162, 46, 0.36)');
    midGlow.addColorStop(1.0, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = midGlow;
    ctx.fillRect(0, 0, size, size);

    drawSoftFlameLobe(
      128,
      198,
      40,
      138,
      -9,
      [
        [0.0, 'rgba(255, 244, 176, 0.95)'],
        [0.4, 'rgba(255, 198, 68, 0.85)'],
        [0.78, 'rgba(255, 122, 26, 0.36)'],
        [1.0, 'rgba(234, 88, 12, 0)'],
      ],
      6
    );
  } else if (variant === 'core') {
    // Núcleo incandescente blanco-amarillo muy suave
    const coreGlow = ctx.createRadialGradient(128, 170, 4, 128, 162, 58);
    coreGlow.addColorStop(0.0, 'rgba(255, 253, 240, 0.96)');
    coreGlow.addColorStop(0.38, 'rgba(255, 236, 146, 0.68)');
    coreGlow.addColorStop(0.75, 'rgba(255, 178, 56, 0.16)');
    coreGlow.addColorStop(1.0, 'rgba(255, 150, 32, 0)');
    ctx.fillStyle = coreGlow;
    ctx.fillRect(0, 0, size, size);

    drawSoftFlameLobe(
      128,
      194,
      26,
      98,
      3,
      [
        [0.0, 'rgba(255, 254, 245, 0.98)'],
        [0.48, 'rgba(255, 240, 154, 0.82)'],
        [0.84, 'rgba(255, 186, 62, 0.24)'],
        [1.0, 'rgba(255, 154, 34, 0)'],
      ],
      5
    );
  } else {
    // 'lantern': llama orgánica centrada de linterna/lámpara de aceite (núcleo blanco-amarillo -> punta naranja suave)
    const aura = ctx.createRadialGradient(128, 134, 6, 128, 134, 86);
    aura.addColorStop(0.0, 'rgba(255, 224, 132, 0.72)');
    aura.addColorStop(0.4, 'rgba(255, 158, 46, 0.32)');
    aura.addColorStop(0.76, 'rgba(234, 98, 20, 0.06)');
    aura.addColorStop(1.0, 'rgba(234, 98, 20, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, size, size);

    drawSoftFlameLobe(
      128,
      188,
      44,
      142,
      4,
      [
        [0.0, 'rgba(255, 214, 102, 0.92)'],
        [0.35, 'rgba(255, 154, 38, 0.85)'],
        [0.72, 'rgba(242, 92, 18, 0.42)'],
        [0.92, 'rgba(210, 56, 12, 0.09)'],
        [1.0, 'rgba(190, 42, 10, 0)'],
      ],
      7
    );
    drawSoftFlameLobe(
      128,
      180,
      25,
      96,
      -2,
      [
        [0.0, 'rgba(255, 254, 244, 0.98)'],
        [0.45, 'rgba(255, 238, 148, 0.86)'],
        [0.82, 'rgba(255, 178, 56, 0.26)'],
        [1.0, 'rgba(255, 140, 28, 0)'],
      ],
      4
    );
  }

  // Máscara radial muy suave para garantizar alpha = 0 estricto en los bordes del canvas
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const edgeMask = ctx.createRadialGradient(128, 132, size * 0.28, 128, 132, size * 0.48);
  edgeMask.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  edgeMask.addColorStop(0.78, 'rgba(255, 255, 255, 1)');
  edgeMask.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = edgeMask;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 16. Textura vertical de reflejo azulado suave para la base de piedra de la fuente central
export function getFountainBaseGlowTexture(): THREE.CanvasTexture {
  const cacheKey = 'fountain_base_blue_glow_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Degradado vertical suave: nace desde el círculo mágico en la base y se disuelve hacia arriba
  const vGrad = ctx.createLinearGradient(0, h, 0, 0);
  vGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0.04)');
  vGrad.addColorStop(0.14, 'rgba(125, 211, 252, 0.62)');
  vGrad.addColorStop(0.38, 'rgba(56, 189, 248, 0.32)');
  vGrad.addColorStop(0.68, 'rgba(56, 189, 248, 0.09)');
  vGrad.addColorStop(0.9, 'rgba(56, 189, 248, 0.015)');
  vGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Ondulaciones suaves horizontales sin costura para simular reflejo rúnico sobre la piedra
  for (let i = 0; i < 10; i++) {
    const u = (i / 10) * w;
    const rx = 18 + (i % 3) * 8;
    const ry = 22 + (i % 2) * 10;
    const cy = h * 0.78 - (i % 3) * 6;
    for (const ox of [-w, 0, w]) {
      const px = u + ox;
      if (px + rx < 0 || px - rx > w) continue;
      ctx.save();
      ctx.translate(px, cy);
      ctx.scale(1, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0.0, 'rgba(186, 230, 253, 0.32)');
      rg.addColorStop(0.55, 'rgba(96, 165, 250, 0.12)');
      rg.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Asegurar desvanecimiento limpio a alpha = 0 en el borde superior
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createLinearGradient(0, h, 0, 0);
  mask.addColorStop(0.0, 'rgba(255, 255, 255, 0.7)');
  mask.addColorStop(0.12, 'rgba(255, 255, 255, 1)');
  mask.addColorStop(0.75, 'rgba(255, 255, 255, 0.65)');
  mask.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 17. Textura orgánica de voluta de humo muy tenue para braseros encendidos
export function getSoftSmokeWispTexture(): THREE.CanvasTexture {
  const cacheKey = 'soft_smoke_wisp_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs: Array<[number, number, number, number]> = [
    [128, 132, 76, 0.55],
    [104, 120, 56, 0.42],
    [152, 126, 54, 0.4],
    [124, 102, 52, 0.36],
    [136, 152, 50, 0.32],
  ];

  for (const [px, py, rad, alpha] of puffs) {
    const grad = ctx.createRadialGradient(px, py, 4, px, py, rad);
    grad.addColorStop(0.0, `rgba(220, 228, 240, ${alpha.toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(186, 198, 214, ${(alpha * 0.48).toFixed(2)})`);
    grad.addColorStop(0.82, `rgba(148, 163, 184, ${(alpha * 0.1).toFixed(2)})`);
    grad.addColorStop(1.0, 'rgba(148, 163, 184, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Máscara radial estricta para eliminar cualquier borde del quad
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(128, 128, size * 0.12, 128, 128, size * 0.46);
  mask.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  mask.addColorStop(0.68, 'rgba(255, 255, 255, 0.72)');
  mask.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 18. Textura Procedural de Estandartes Medievales de Tela (Azul Real con Borde Dorado / Rojo Carmesí)
export type MedievalBannerVariant = 'royal_blue' | 'crimson';

export function getMedievalBannerTexture(variant: MedievalBannerVariant): THREE.CanvasTexture {
  const cacheKey = `medieval_banner_cloth_v1_${variant}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const isBlue = variant === 'royal_blue';
  const baseTop = isBlue ? '#1c428a' : '#9b1c24';
  const baseMid = isBlue ? '#163573' : '#7f161d';
  const baseBot = isBlue ? '#0f234d' : '#580e14';
  const goldLight = '#f6d167';
  const goldMid = '#d4a02c';
  const goldDark = '#8a5d10';

  // Silueta de estandarte medieval acabado en punta
  const traceBannerPath = (inset = 0) => {
    const left = 6 + inset;
    const right = w - 6 - inset;
    const top = inset;
    const hemShoulderY = h - 46 - inset * 0.6;
    const tipY = h - 6 - inset * 1.1;
    const midX = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, hemShoulderY);
    ctx.lineTo(midX, tipY);
    ctx.lineTo(left, hemShoulderY);
    ctx.closePath();
  };

  ctx.save();
  traceBannerPath(0);
  ctx.clip();

  // Fondo de tela con degradado vertical
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0.0, baseTop);
  bgGrad.addColorStop(0.55, baseMid);
  bgGrad.addColorStop(1.0, baseBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Pliegues verticales suaves de tela colgada
  for (let i = 0; i < 4; i++) {
    const fx = 24 + i * 26;
    const foldGrad = ctx.createLinearGradient(fx - 12, 0, fx + 12, 0);
    foldGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    foldGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.14)');
    foldGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.08)');
    foldGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(fx - 12, 0, 24, h);
  }

  // Trama sutil de lino/tejido pesado
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 4; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
  for (let x = 6; x < w; x += 6) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Banda superior de sujeción a la barra + sombra suave bajo el travesaño
  ctx.fillStyle = goldDark;
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = goldMid;
  ctx.fillRect(0, 3, w, 4);
  const topShadow = ctx.createLinearGradient(0, 10, 0, 32);
  topShadow.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 10, w, 22);

  // Borde dorado exterior e hilo interior bordado
  traceBannerPath(3);
  ctx.lineWidth = 7;
  ctx.strokeStyle = goldMid;
  ctx.stroke();

  traceBannerPath(3);
  ctx.lineWidth = 2;
  ctx.strokeStyle = goldLight;
  ctx.stroke();

  traceBannerPath(11);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = isBlue ? 'rgba(246, 209, 103, 0.72)' : 'rgba(246, 209, 103, 0.58)';
  ctx.stroke();

  // Emblema heráldico geométrico en el pecho del estandarte
  const cx = w * 0.5;
  const cy = h * 0.41;

  ctx.save();
  ctx.translate(cx, cy);
  if (isBlue) {
    // Emblema dorado real: rombo heráldico con estrella de cuatro puntas
    ctx.fillStyle = 'rgba(10, 22, 48, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(26, 0);
    ctx.lineTo(0, 34);
    ctx.lineTo(-26, 0);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = goldLight;
    ctx.stroke();

    ctx.fillStyle = goldMid;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(6, -6);
    ctx.lineTo(20, 0);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 24);
    ctx.lineTo(-6, 6);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = goldLight;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Emblema carmesí de la Arena: blasón dorado con chevrones de combate
    ctx.fillStyle = 'rgba(44, 6, 10, 0.45)';
    ctx.beginPath();
    ctx.moveTo(-22, -26);
    ctx.lineTo(22, -26);
    ctx.lineTo(22, 2);
    ctx.lineTo(0, 30);
    ctx.lineTo(-22, 2);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = goldLight;
    ctx.stroke();

    ctx.strokeStyle = goldMid;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-13, -8);
    ctx.lineTo(0, 6);
    ctx.lineTo(13, -8);
    ctx.moveTo(-10, -18);
    ctx.lineTo(0, -6);
    ctx.lineTo(10, -18);
    ctx.stroke();
  }
  ctx.restore();

  // Sombra sutil de envejecimiento en el borde inferior
  const botWear = ctx.createLinearGradient(0, h - 70, 0, h);
  botWear.addColorStop(0, 'rgba(0, 0, 0, 0)');
  botWear.addColorStop(1, 'rgba(8, 10, 18, 0.34)');
  ctx.fillStyle = botWear;
  ctx.fillRect(0, h - 70, w, 70);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 19. Textura Procedural de Agua Translúcida para el Cuenco de la Fuente Central
export function getFountainWaterSurfaceTexture(): THREE.CanvasTexture {
  const cacheKey = 'fountain_water_surface_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Base azulada/celeste con mayor profundidad cerca del pedestal y claridad hacia los bordes
  const baseGrad = ctx.createRadialGradient(c, c, size * 0.05, c, c, size * 0.49);
  baseGrad.addColorStop(0.0, 'rgba(14, 116, 178, 0.84)');
  baseGrad.addColorStop(0.28, 'rgba(26, 154, 219, 0.78)');
  baseGrad.addColorStop(0.62, 'rgba(56, 189, 248, 0.72)');
  baseGrad.addColorStop(0.88, 'rgba(125, 211, 252, 0.66)');
  baseGrad.addColorStop(0.96, 'rgba(186, 230, 253, 0.45)');
  baseGrad.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  // Ondas concéntricas suaves con variación angular determinista
  for (let ring = 0; ring < 7; ring++) {
    const baseR = size * (0.12 + ring * 0.055);
    ctx.beginPath();
    const steps = 48;
    for (let s = 0; s <= steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const wobble =
        Math.sin(a * 3 + ring * 1.4) * 2.2 + Math.cos(a * 5 - ring * 2.1) * 1.4;
      const r = baseR + wobble;
      const px = c + Math.cos(a) * r;
      const py = c + Math.sin(a) * r;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle =
      ring % 2 === 0 ? 'rgba(224, 242, 254, 0.28)' : 'rgba(125, 211, 252, 0.22)';
    ctx.lineWidth = ring % 2 === 0 ? 2.2 : 1.6;
    ctx.stroke();
  }

  // Motas suaves de cáusticas y brillos de superficie
  for (let i = 0; i < 42; i++) {
    const s1 = ((Math.sin(i * 47.1 + 3.7) * 43758.5453) % 1 + 1) % 1;
    const s2 = ((Math.sin(i * 93.3 + 11.2) * 29713.1729) % 1 + 1) % 1;
    const ang = s1 * Math.PI * 2;
    const dist = size * (0.12 + s2 * 0.33);
    const rx = 5 + (i % 4) * 2.8;
    const ry = 2.2 + (i % 3) * 1.1;
    ctx.save();
    ctx.translate(c + Math.cos(ang) * dist, c + Math.sin(ang) * dist);
    ctx.rotate(ang + Math.PI * 0.5);
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(240, 249, 255, 0.32)' : 'rgba(186, 230, 253, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 20. Capa Aditiva de Cáusticas y Reflejos Giratorios para el Agua de la Fuente
export function getFountainWaterShimmerTexture(): THREE.CanvasTexture {
  const cacheKey = 'fountain_water_shimmer_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Arcos de brillo celeste giratorios para simular movimiento continuo de ondas
  for (let i = 0; i < 18; i++) {
    const s1 = ((Math.sin(i * 61.7 + 2.3) * 43758.5453) % 1 + 1) % 1;
    const s2 = ((Math.sin(i * 117.1 + 8.9) * 29713.1729) % 1 + 1) % 1;
    const r = size * (0.13 + s1 * 0.31);
    const startA = s2 * Math.PI * 2;
    const arcLen = 0.45 + (i % 4) * 0.24;
    ctx.beginPath();
    ctx.arc(c, c, r, startA, startA + arcLen);
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(224, 242, 254, 0.42)' : 'rgba(125, 211, 252, 0.34)';
    ctx.lineWidth = 2.0 + (i % 3) * 1.1;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Halo central suave donde cae el agua
  const centerShimmer = ctx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.44);
  centerShimmer.addColorStop(0.0, 'rgba(224, 242, 254, 0.26)');
  centerShimmer.addColorStop(0.45, 'rgba(125, 211, 252, 0.14)');
  centerShimmer.addColorStop(0.85, 'rgba(56, 189, 248, 0.03)');
  centerShimmer.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = centerShimmer;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 21. Textura Vertical Continua para Hilos de Agua Cayendo en la Fuente
export function getFountainStreamTexture(): THREE.CanvasTexture {
  const cacheKey = 'fountain_water_stream_v2';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Base azulada translúcida natural (sin saturar a blanco opaco de día)
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0.0, 'rgba(38, 152, 218, 0.16)');
  hGrad.addColorStop(0.28, 'rgba(72, 184, 242, 0.44)');
  hGrad.addColorStop(0.5, 'rgba(148, 218, 252, 0.6)');
  hGrad.addColorStop(0.72, 'rgba(72, 184, 242, 0.44)');
  hGrad.addColorStop(1.0, 'rgba(38, 152, 218, 0.16)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);

  // Filamentos verticales suaves y brillos celestes (sin costura vertical para desplazamiento infinito)
  for (let i = 0; i < 26; i++) {
    const s1 = ((Math.sin(i * 53.7 + 1.9) * 43758.5453) % 1 + 1) % 1;
    const s2 = ((Math.sin(i * 109.3 + 7.4) * 29713.1729) % 1 + 1) % 1;
    const x = s1 * w;
    const y = s2 * h;
    const streakW = 1.6 + (i % 3) * 1.1;
    const streakH = 22 + (i % 5) * 13;
    const alpha = i % 2 === 0 ? 0.36 : 0.2;

    for (const oy of [-h, 0, h]) {
      const py = y + oy;
      if (py + streakH < 0 || py - streakH > h) continue;
      const g = ctx.createLinearGradient(x, py, x, py + streakH);
      g.addColorStop(0, 'rgba(125, 211, 252, 0)');
      g.addColorStop(0.45, `rgba(208, 238, 255, ${alpha})`);
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - streakW * 0.5, py, streakW, streakH);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 22. Textura Procedural de Escudo Heráldico de Gladiador para la Entrada del Coliseo
export function getArenaShieldTexture(): THREE.CanvasTexture {
  const cacheKey = 'arena_gladiator_shield_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  const r = size * 0.48;

  ctx.clearRect(0, 0, size, size);

  // Base de madera pintada carmesí con ligero sombreado radial
  const baseGrad = ctx.createRadialGradient(c - 10, c - 10, 6, c, c, r);
  baseGrad.addColorStop(0.0, '#b91c1c');
  baseGrad.addColorStop(0.58, '#881313');
  baseGrad.addColorStop(1.0, '#450a0a');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();

  // Cuadrantes alternados azul real muy oscuro para heráldica de torneo
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r * 0.84, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = 'rgba(23, 52, 112, 0.72)';
  ctx.fillRect(c, 0, c, c);
  ctx.fillRect(0, c, c, c);

  // Vetas sutiles de tablones verticales y marcas de combate
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let x = 16; x < size; x += 18) {
    ctx.fillRect(x, 0, 1.5, size);
  }
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(28, 42);
  ctx.lineTo(54, 58);
  ctx.moveTo(76, 86);
  ctx.lineTo(98, 72);
  ctx.stroke();

  // Cruz/aspas doradas heráldicas
  ctx.strokeStyle = '#d4a02c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(c, 8);
  ctx.lineTo(c, size - 8);
  ctx.moveTo(8, c);
  ctx.lineTo(size - 8, c);
  ctx.stroke();

  ctx.strokeStyle = '#f6d167';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c, 8);
  ctx.lineTo(c, size - 8);
  ctx.moveTo(8, c);
  ctx.lineTo(size - 8, c);
  ctx.stroke();
  ctx.restore();

  // Aro metálico exterior con remaches de bronce
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(c, c, r - 3.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#e2b552';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(c, c, r - 7.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f6d167';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = c + Math.cos(a) * (r - 3.5);
    const ry = c + Math.sin(a) * (r - 3.5);
    ctx.beginPath();
    ctx.arc(rx, ry, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Umbo central de hierro y oro
  const bossGrad = ctx.createRadialGradient(c - 3, c - 3, 2, c, c, 15);
  bossGrad.addColorStop(0.0, '#fef08a');
  bossGrad.addColorStop(0.45, '#d4a02c');
  bossGrad.addColorStop(1.0, '#5c3c0e');
  ctx.fillStyle = bossGrad;
  ctx.beginPath();
  ctx.arc(c, c, 14, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 23. Textura de Suelo de Losas Irregulares del Taller con Hollín y Manchas de Carbón
export function getWorkshopFlagstoneFloorTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'workshop_flagstone_soot_v1',
    (ctx, w, h) => {
      // Base de mortero oscuro con polvo de carbón
      ctx.fillStyle = '#181412';
      ctx.fillRect(0, 0, w, h);

      // Lajas irregulares (Voronoi determinista en 64x64 escalado suavemente)
      const grid = 64;
      const sites: Array<{ x: number; y: number; shade: number; warm: number }> = [];
      const cols = 6;
      const rows = 6;
      const cw = grid / cols;
      const ch = grid / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h1 = ((Math.sin(r * 37.1 + c * 73.7 + 4.2) * 43758.5453) % 1 + 1) % 1;
          const h2 = ((Math.sin(r * 91.3 + c * 19.9 + 11.7) * 29713.1729) % 1 + 1) % 1;
          const h3 = ((Math.sin(r * 53.7 + c * 41.3 + 2.1) * 19531.1173) % 1 + 1) % 1;
          sites.push({
            x: (c + 0.18 + h1 * 0.64) * cw,
            y: (r + 0.18 + h2 * 0.64) * ch,
            shade: 25 + Math.round(h3 * 14),
            warm: Math.round((h1 - 0.5) * 8),
          });
        }
      }

      const work = document.createElement('canvas');
      work.width = grid;
      work.height = grid;
      const wCtx = work.getContext('2d')!;
      const img = wCtx.createImageData(grid, grid);
      const data = img.data;
      const half = grid * 0.5;

      for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
          let d1 = 1e9;
          let d2 = 1e9;
          let bestIdx = 0;
          for (let i = 0; i < sites.length; i++) {
            let dx = x + 0.5 - sites[i].x;
            let dy = y + 0.5 - sites[i].y;
            if (dx > half) dx -= grid;
            else if (dx < -half) dx += grid;
            if (dy > half) dy -= grid;
            else if (dy < -half) dy += grid;
            const d = dx * dx + dy * dy;
            if (d < d1) {
              d2 = d1;
              d1 = d;
              bestIdx = i;
            } else if (d < d2) {
              d2 = d;
            }
          }
          const gap = Math.sqrt(d2) - Math.sqrt(d1);
          const off = (y * grid + x) * 4;
          const n = (((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1 - 0.5) * 14;
          if (gap < 0.72) {
            data[off] = Math.max(0, 22 + n);
            data[off + 1] = Math.max(0, 19 + n);
            data[off + 2] = Math.max(0, 17 + n);
            data[off + 3] = 255;
          } else {
            const s = sites[bestIdx];
            const bevel = gap < 1.5 ? -8 : 0;
            const base = s.shade * 2.4 + bevel + n;
            data[off] = Math.max(18, Math.min(130, base + 6 + s.warm));
            data[off + 1] = Math.max(16, Math.min(122, base + 2 + s.warm * 0.5));
            data[off + 2] = Math.max(15, Math.min(116, base - 3));
            data[off + 3] = 255;
          }
        }
      }
      wCtx.putImageData(img, 0, 0);

      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(work, 0, 0, grid, grid, 0, 0, w, h);

      // Manchas orgánicas de hollín y carbón pisado (sin costura)
      for (let i = 0; i < 16; i++) {
        const sx = (((Math.sin(i * 67.3 + 5.1) * 43758.5453) % 1 + 1) % 1) * w;
        const sy = (((Math.sin(i * 113.9 + 9.4) * 29713.1729) % 1 + 1) % 1) * h;
        const rad = 18 + (i % 5) * 10;
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            const px = sx + ox;
            const py = sy + oy;
            if (px + rad < 0 || px - rad > w || py + rad < 0 || py - rad > h) continue;
            const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
            g.addColorStop(0, i % 3 === 0 ? 'rgba(10, 7, 6, 0.42)' : 'rgba(28, 22, 19, 0.28)');
            g.addColorStop(1, 'rgba(10, 7, 6, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Escoria fina y motas de polvo mineral
      for (let i = 0; i < 240; i++) {
        const gx = (((Math.sin(i * 91.7 + 1.3) * 43758.5453) % 1 + 1) % 1) * w;
        const gy = (((Math.sin(i * 211.1 + 7.9) * 29713.1729) % 1 + 1) % 1) * h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(214, 196, 178, 0.08)' : 'rgba(8, 6, 5, 0.22)';
        ctx.fillRect(gx, gy, 2, 2);
      }
    },
    256,
    6,
    6
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 24. Textura de Muro de Piedra Rústica y Ladrillo Medieval Oscuro para el Taller
export function getWorkshopStoneWallTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'workshop_rustic_stone_wall_v1',
    (ctx, w, h) => {
      ctx.fillStyle = '#1b1614';
      ctx.fillRect(0, 0, w, h);

      const rows = 10;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const cols = r % 3 === 0 ? 5 : 4;
        const rw = w / cols;
        const offsetX = (r % 2) * (rw * 0.48);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + offsetX + 2;
          const y = r * rh + 2;
          const pw = rw - 4;
          const ph = rh - 4;

          const s1 = ((Math.sin(r * 29.3 + c * 53.1 + 3.7) * 43758.5453) % 1 + 1) % 1;
          const s2 = ((Math.sin(r * 71.7 + c * 17.9 + 9.1) * 29713.1729) % 1 + 1) % 1;
          const hue = s2 > 0.72 ? 20 : 28;
          const sat = s2 > 0.72 ? 24 : 11;
          const light = 22 + Math.round(s1 * 13);

          ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
          ctx.fillRect(x, y, pw, ph);

          ctx.fillStyle = 'rgba(255, 228, 196, 0.1)';
          ctx.fillRect(x, y, pw, 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.fillRect(x, y + ph - 2.5, pw, 2.5);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
          ctx.fillRect(x + pw - 2, y, 2, ph);
        }
      }

      // Hollín acumulado hacia la parte superior del muro
      const sootGrad = ctx.createLinearGradient(0, 0, 0, h);
      sootGrad.addColorStop(0.0, 'rgba(8, 5, 4, 0.46)');
      sootGrad.addColorStop(0.35, 'rgba(12, 8, 6, 0.14)');
      sootGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
      sootGrad.addColorStop(1.0, 'rgba(10, 7, 5, 0.34)');
      ctx.fillStyle = sootGrad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 320; i++) {
        const gx = (((Math.sin(i * 83.1 + 2.3) * 43758.5453) % 1 + 1) % 1) * w;
        const gy = (((Math.sin(i * 179.7 + 8.1) * 29713.1729) % 1 + 1) % 1) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 232, 204, 0.07)';
        ctx.fillRect(gx, gy, 2.5, 2.5);
      }
    },
    256,
    7,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 25. Textura de Ladrillo Refractario de Horno/Forja con Hollín
export function getWorkshopFirebrickTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'workshop_firebrick_v1',
    (ctx, w, h) => {
      ctx.fillStyle = '#1a110e';
      ctx.fillRect(0, 0, w, h);

      const rows = 12;
      const cols = 6;
      const rh = h / rows;
      const rw = w / cols;

      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * rw + off + 1.5;
          const y = r * rh + 1.5;
          const s = ((Math.sin(r * 41.3 + c * 61.7) * 43758.5453) % 1 + 1) % 1;
          const hue = 14 + Math.round(s * 12);
          const sat = 36 + Math.round(s * 16);
          const light = 22 + Math.round(s * 12);
          ctx.fillStyle = `hsl(${hue}, ${sat}%, ${light}%)`;
          ctx.fillRect(x, y, rw - 3, rh - 3);

          ctx.fillStyle = 'rgba(255, 200, 150, 0.11)';
          ctx.fillRect(x, y, rw - 3, 1.5);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(x, y + rh - 4.5, rw - 3, 2);
        }
      }

      const soot = ctx.createLinearGradient(0, 0, 0, h);
      soot.addColorStop(0.0, 'rgba(10, 6, 5, 0.42)');
      soot.addColorStop(0.55, 'rgba(0, 0, 0, 0.08)');
      soot.addColorStop(1.0, 'rgba(24, 12, 8, 0.25)');
      ctx.fillStyle = soot;
      ctx.fillRect(0, 0, w, h);
    },
    256,
    2,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 26. Textura de Tablones de Roble Oscuro para Vigas, Mesas y Barriles del Taller
export function getWorkshopWoodPlankTexture(): THREE.CanvasTexture {
  const tex = createProceduralTexture(
    'workshop_oak_planks_v1',
    (ctx, w, h) => {
      ctx.fillStyle = '#3b2416';
      ctx.fillRect(0, 0, w, h);

      const planks = 4;
      const ph = h / planks;
      for (let p = 0; p < planks; p++) {
        const y0 = p * ph;
        const tone = p % 2 === 0 ? '#4d301d' : '#422818';
        ctx.fillStyle = tone;
        ctx.fillRect(0, y0 + 1.5, w, ph - 3);

        for (let i = 0; i < 14; i++) {
          const gy = y0 + 3 + (i / 14) * (ph - 6);
          ctx.strokeStyle =
            i % 2 === 0 ? 'rgba(20, 10, 5, 0.28)' : 'rgba(180, 130, 86, 0.14)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(w * 0.33, gy + 2, w * 0.66, gy - 2, w, gy);
          ctx.stroke();
        }

        ctx.fillStyle = '#1b0f08';
        ctx.fillRect(0, y0, w, 2);
      }
    },
    256,
    2,
    2
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 27. Textura Radial de Brasas y Carbón Vivo para el Crisol de Tarek y la Forja Central
// (Núcleo cálido dorado -> naranja profundo -> rojo brasa -> borde oscuro carbonizado, sin aspecto plano)
export function getCrucibleEmberBedTexture(): THREE.CanvasTexture {
  const cacheKey = 'workshop_crucible_ember_bed_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  // Base radial cálida desde núcleo vivo hasta carbón oscuro en la periferia
  const baseGrad = ctx.createRadialGradient(c, c, size * 0.03, c, c, size * 0.5);
  baseGrad.addColorStop(0.0, '#ffcf72');
  baseGrad.addColorStop(0.22, '#ff8f34');
  baseGrad.addColorStop(0.46, '#d94814');
  baseGrad.addColorStop(0.7, '#7c1d0d');
  baseGrad.addColorStop(0.88, '#2b120c');
  baseGrad.addColorStop(1.0, '#160c09');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Trozos irregulares de carbón oscuro con grietas incandescentes entre medias
  for (let i = 0; i < 42; i++) {
    const s1 = ((Math.sin(i * 57.3 + 4.1) * 43758.5453) % 1 + 1) % 1;
    const s2 = ((Math.sin(i * 113.7 + 9.8) * 29713.1729) % 1 + 1) % 1;
    const s3 = ((Math.sin(i * 31.1 + 2.7) * 19531.1173) % 1 + 1) % 1;
    const ang = s1 * Math.PI * 2;
    const dist = size * (0.08 + Math.pow(s2, 0.72) * 0.39);
    const px = c + Math.cos(ang) * dist;
    const py = c + Math.sin(ang) * dist;
    const rx = 8 + s3 * 13;
    const ry = 6 + ((i * 7) % 10);
    const radialNorm = dist / (size * 0.48);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s3 * Math.PI);
    const alpha = 0.28 + radialNorm * 0.56;
    ctx.fillStyle =
      radialNorm > 0.55
        ? `rgba(22, 12, 10, ${alpha.toFixed(2)})`
        : `rgba(82, 22, 10, ${(alpha * 0.82).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pequeños focos vivos de brasa entre los carbones centrales
  for (let i = 0; i < 16; i++) {
    const s1 = ((Math.sin(i * 89.1 + 13.4) * 43758.5453) % 1 + 1) % 1;
    const s2 = ((Math.sin(i * 167.3 + 5.2) * 29713.1729) % 1 + 1) % 1;
    const ang = s1 * Math.PI * 2;
    const dist = size * (0.04 + s2 * 0.28);
    const px = c + Math.cos(ang) * dist;
    const py = c + Math.sin(ang) * dist;
    const rad = 6 + (i % 4) * 4;
    const glow = ctx.createRadialGradient(px, py, 1, px, py, rad);
    glow.addColorStop(0.0, 'rgba(255, 228, 148, 0.72)');
    glow.addColorStop(0.5, 'rgba(255, 126, 36, 0.34)');
    glow.addColorStop(1.0, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 28. Textura de Pergamino Envejecido con Líneas Finas Simulando Texto Escrito (Tablón de Contratos)
export function getAgedParchmentTexture(): THREE.CanvasTexture {
  const cacheKey = 'tavern_aged_parchment_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 128;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base de pergamino cálido apagado y envejecido
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, h * 0.65);
  bg.addColorStop(0.0, '#cdb48a');
  bg.addColorStop(0.62, '#b6986d');
  bg.addColorStop(1.0, '#8d6e49');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Manchas suaves de envejecimiento y humedad en el papel
  for (let i = 0; i < 12; i++) {
    const sx = (((Math.sin(i * 47.1 + 3.2) * 43758.5453) % 1 + 1) % 1) * w;
    const sy = (((Math.sin(i * 93.7 + 8.4) * 29713.1729) % 1 + 1) % 1) * h;
    const rad = 12 + (i % 4) * 8;
    const stain = ctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    stain.addColorStop(0, i % 2 === 0 ? 'rgba(92, 64, 38, 0.22)' : 'rgba(68, 46, 26, 0.16)');
    stain.addColorStop(1, 'rgba(92, 64, 38, 0)');
    ctx.fillStyle = stain;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Borde ligeramente oscurecido para integrar el papel contra la madera
  ctx.strokeStyle = 'rgba(64, 42, 24, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // Encabezado sutil y pocas líneas oscuras finas simulando texto escrito a pluma
  ctx.fillStyle = 'rgba(54, 36, 22, 0.62)';
  ctx.fillRect(22, 26, w - 44, 4);
  ctx.fillStyle = 'rgba(72, 46, 26, 0.35)';
  ctx.fillRect(28, 34, w - 56, 1.5);

  const lineSpecs: Array<[number, number]> = [
    [48, 0.88],
    [60, 0.74],
    [72, 0.9],
    [84, 0.64],
    [100, 0.84],
    [112, 0.58],
  ];
  ctx.fillStyle = 'rgba(58, 39, 24, 0.5)';
  for (const [ly, ratio] of lineSpecs) {
    const lineW = (w - 36) * ratio;
    ctx.fillRect(18, ly, lineW, 2.2);
  }

  // Trazo corto simulando firma o rúbrica inferior izquierda
  ctx.strokeStyle = 'rgba(52, 34, 20, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(18, 134);
  ctx.quadraticCurveTo(32, 127, 46, 134);
  ctx.quadraticCurveTo(56, 138, 66, 131);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

// 29. Textura de Colgante / Estandarte de Tela Morada y Dorada para la Tienda Arcana
export function getShopPurpleBannerTexture(): THREE.CanvasTexture {
  const cacheKey = 'shop_purple_gold_banner_v1';
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const goldLight = '#f4cd68';
  const goldMid = '#c9932c';
  const goldDark = '#785012';

  const traceBannerPath = (inset = 0) => {
    const left = 6 + inset;
    const right = w - 6 - inset;
    const top = inset;
    const hemShoulderY = h - 46 - inset * 0.6;
    const tipY = h - 6 - inset * 1.1;
    const midX = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right, hemShoulderY);
    ctx.lineTo(midX, tipY);
    ctx.lineTo(left, hemShoulderY);
    ctx.closePath();
  };

  ctx.save();
  traceBannerPath(0);
  ctx.clip();

  // Base de terciopelo morado oscuro y elegante
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0.0, '#4c2172');
  bgGrad.addColorStop(0.55, '#361557');
  bgGrad.addColorStop(1.0, '#1e0b36');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Pliegues verticales suaves de tela colgada
  for (let i = 0; i < 4; i++) {
    const fx = 24 + i * 26;
    const foldGrad = ctx.createLinearGradient(fx - 12, 0, fx + 12, 0);
    foldGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    foldGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.18)');
    foldGrad.addColorStop(0.65, 'rgba(255, 240, 255, 0.08)');
    foldGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(fx - 12, 0, 24, h);
  }

  // Trama sutil textil
  ctx.fillStyle = 'rgba(255, 245, 255, 0.035)';
  for (let y = 4; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  // Banda superior bajo el travesaño
  ctx.fillStyle = goldDark;
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = goldMid;
  ctx.fillRect(0, 3, w, 4);
  const topShadow = ctx.createLinearGradient(0, 10, 0, 34);
  topShadow.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
  topShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 10, w, 24);

  // Borde dorado bordado
  traceBannerPath(3);
  ctx.lineWidth = 7;
  ctx.strokeStyle = goldMid;
  ctx.stroke();

  traceBannerPath(3);
  ctx.lineWidth = 2;
  ctx.strokeStyle = goldLight;
  ctx.stroke();

  traceBannerPath(11);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(244, 205, 104, 0.65)';
  ctx.stroke();

  // Emblema dorado de gremio mercantil / gema astral
  const cx = w * 0.5;
  const cy = h * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(20, 8, 36, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(16, 0);
  ctx.lineTo(0, 18);
  ctx.lineTo(-16, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = goldMid;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = goldLight;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(4, -2);
  ctx.lineTo(10, 0);
  ctx.lineTo(4, 2);
  ctx.lineTo(0, 10);
  ctx.lineTo(-4, 2);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-4, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Sombra sutil en la punta inferior
  const botWear = ctx.createLinearGradient(0, h - 70, 0, h);
  botWear.addColorStop(0, 'rgba(0, 0, 0, 0)');
  botWear.addColorStop(1, 'rgba(10, 4, 20, 0.36)');
  ctx.fillStyle = botWear;
  ctx.fillRect(0, h - 70, w, 70);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  textureCache.set(cacheKey, texture);
  return texture;
}
