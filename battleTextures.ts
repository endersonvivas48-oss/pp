import * as THREE from 'three';
import { HexRuneType } from './types';

let cachedHexTileRunicTexture: THREE.CanvasTexture | null = null;
let cachedArenaFloorTexture: THREE.CanvasTexture | null = null;
let cachedBrushedMetalRoughnessMap: THREE.CanvasTexture | null = null;
let cachedClothWeaveBumpMap: THREE.CanvasTexture | null = null;
let cachedClothLeatherRoughnessMap: THREE.CanvasTexture | null = null;
let cachedStoneGrainBumpMap: THREE.CanvasTexture | null = null;
let cachedContactShadowTexture: THREE.CanvasTexture | null = null;
let cachedHexHighlightFillTexture: THREE.CanvasTexture | null = null;
let cachedArenaVoidTextures: (THREE.CanvasTexture | null)[] = [null, null];
const cachedSpecialRuneSigilTextures: Partial<Record<HexRuneType, THREE.CanvasTexture>> = {};

function disposeSingleTexture(tex: THREE.CanvasTexture | null): null {
  if (!tex) return null;
  try {
    if (typeof ImageBitmap !== 'undefined' && tex.image instanceof ImageBitmap) {
      tex.image.close();
    }
  } catch (_) {}
  try {
    tex.dispose();
  } catch (_) {}
  return null;
}

/**
 * Libera las texturas pesadas (512x512) exclusivas del tablero de batalla al salir del combate
 * para recuperar VRAM sin afectar mapas PBR compartidos por materiales estáticos de NPCs.
 */
export function disposeCombatTransientTextures(): void {
  cachedHexTileRunicTexture = disposeSingleTexture(cachedHexTileRunicTexture);
  cachedHexHighlightFillTexture = disposeSingleTexture(cachedHexHighlightFillTexture);
  cachedArenaFloorTexture = disposeSingleTexture(cachedArenaFloorTexture);
  cachedArenaVoidTextures = cachedArenaVoidTextures.map((tex) => disposeSingleTexture(tex));
  (['LAVA', 'HEAL', 'MANA'] as HexRuneType[]).forEach((runeType) => {
    const tex = cachedSpecialRuneSigilTextures[runeType];
    if (tex) {
      disposeSingleTexture(tex);
      delete cachedSpecialRuneSigilTextures[runeType];
    }
  });
}

/**
 * Textura procedural de alto contraste para los sigilos de runas especiales del tablero
 * (LAVA, HEAL, MANA), diseñada para distinguirse al instante desde la cámara táctica.
 */
/**
 * Máscara radial luminosa blanca para el brillo interior de las casillas activas
 * (movimiento, ataque, invocación y hechizos): intensa en los bordes del hexágono
 * y translúcida en el centro para iluminar toda la baldosa sin tapar las runas.
 */
export function getHexHighlightFillTexture(): THREE.CanvasTexture {
  if (cachedHexHighlightFillTexture) return cachedHexHighlightFillTexture;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.49;

  // Gradiente radial: centro luminoso translúcido que se intensifica hacia el borde del hexágono
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.56, 'rgba(255, 255, 255, 0.58)');
  grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 1.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Anillo interior fino que refuerza la lectura geométrica de la casilla
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedHexHighlightFillTexture = texture;
  return texture;
}

export function getSpecialRuneSigilTexture(type: HexRuneType): THREE.CanvasTexture {
  const existing = cachedSpecialRuneSigilTextures[type];
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const palette =
    type === 'LAVA'
      ? {
          auraInner: 'rgba(251, 146, 60, 0.56)',
          auraMid: 'rgba(234, 88, 12, 0.28)',
          ring: '#fb923c',
          ringGlow: '#f97316',
          main: '#ffedd5',
          accent: '#f97316',
          core: '#fef08a',
          strokeDark: 'rgba(67, 20, 7, 0.92)',
        }
      : type === 'HEAL'
      ? {
          auraInner: 'rgba(52, 211, 153, 0.54)',
          auraMid: 'rgba(5, 150, 105, 0.26)',
          ring: '#34d399',
          ringGlow: '#10b981',
          main: '#d1fae5',
          accent: '#10b981',
          core: '#ecfdf5',
          strokeDark: 'rgba(6, 46, 36, 0.92)',
        }
      : {
          auraInner: 'rgba(56, 189, 248, 0.56)',
          auraMid: 'rgba(2, 132, 199, 0.28)',
          ring: '#38bdf8',
          ringGlow: '#0ea5e9',
          main: '#e0f2fe',
          accent: '#38bdf8',
          core: '#f0f9ff',
          strokeDark: 'rgba(8, 36, 66, 0.92)',
        };

  // 1. Halo radial suave contenido dentro del hexágono
  const grad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.45);
  grad.addColorStop(0, palette.auraInner);
  grad.addColorStop(0.55, palette.auraMid);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  // 2. Anillo hexagonal rúnico + círculo arcano interior
  ctx.save();
  ctx.shadowColor = palette.ringGlow;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = palette.ring;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i + Math.PI / 6;
    const x = cx + Math.cos(ang) * (size * 0.39);
    const y = cy + Math.sin(ang) * (size * 0.39);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.31, 0, Math.PI * 2);
  ctx.stroke();

  // 6 marcas rúnicas cardinales en el aro
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (size * 0.28), cy + Math.sin(ang) * (size * 0.28));
    ctx.lineTo(cx + Math.cos(ang) * (size * 0.35), cy + Math.sin(ang) * (size * 0.35));
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Emblema central nítido e inconfundible por tipo de runa
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = palette.ringGlow;
  ctx.shadowBlur = 14;

  if (type === 'LAVA') {
    // Llama estilizada con núcleo dorado
    ctx.beginPath();
    ctx.moveTo(cx, cy - 56);
    ctx.bezierCurveTo(cx + 30, cy - 22, cx + 46, cy + 8, cx + 32, cy + 36);
    ctx.quadraticCurveTo(cx + 18, cy + 54, cx, cy + 54);
    ctx.quadraticCurveTo(cx - 24, cy + 54, cx - 36, cy + 32);
    ctx.bezierCurveTo(cx - 46, cy + 10, cx - 32, cy - 16, cx - 14, cy - 30);
    ctx.quadraticCurveTo(cx - 18, cy - 12, cx - 8, cy - 8);
    ctx.quadraticCurveTo(cx - 12, cy - 34, cx, cy - 56);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = palette.strokeDark;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.main;
    ctx.stroke();

    // Núcleo de llama interior
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18);
    ctx.quadraticCurveTo(cx + 18, cy + 6, cx + 12, cy + 28);
    ctx.quadraticCurveTo(cx, cy + 38, cx - 12, cy + 28);
    ctx.quadraticCurveTo(cx - 18, cy + 8, cx, cy - 18);
    ctx.closePath();
    ctx.fillStyle = palette.core;
    ctx.fill();
  } else if (type === 'HEAL') {
    // Cruz rúnica de curación + gota luminosa central
    const armLen = 46;
    const armHalf = 14;
    ctx.beginPath();
    ctx.moveTo(cx - armHalf, cy - armLen);
    ctx.lineTo(cx + armHalf, cy - armLen);
    ctx.lineTo(cx + armHalf, cy - armHalf);
    ctx.lineTo(cx + armLen, cy - armHalf);
    ctx.lineTo(cx + armLen, cy + armHalf);
    ctx.lineTo(cx + armHalf, cy + armHalf);
    ctx.lineTo(cx + armHalf, cy + armLen);
    ctx.lineTo(cx - armHalf, cy + armLen);
    ctx.lineTo(cx - armHalf, cy + armHalf);
    ctx.lineTo(cx - armLen, cy + armHalf);
    ctx.lineTo(cx - armLen, cy - armHalf);
    ctx.lineTo(cx - armHalf, cy - armHalf);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = palette.strokeDark;
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.main;
    ctx.stroke();

    // Gota / diamante de manantial en el centro
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22);
    ctx.quadraticCurveTo(cx + 16, cy + 2, cx, cy + 20);
    ctx.quadraticCurveTo(cx - 16, cy + 2, cx, cy - 22);
    ctx.closePath();
    ctx.fillStyle = palette.core;
    ctx.fill();
  } else {
    // Rayo / chispa de Maná Cósmico con destello central
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 56);
    ctx.lineTo(cx - 32, cy + 4);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 16, cy + 56);
    ctx.lineTo(cx + 34, cy - 8);
    ctx.lineTo(cx + 4, cy - 8);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = palette.strokeDark;
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.main;
    ctx.stroke();

    // Núcleo brillante del rayo
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 30);
    ctx.lineTo(cx - 14, cy - 2);
    ctx.lineTo(cx + 2, cy - 2);
    ctx.lineTo(cx - 5, cy + 28);
    ctx.lineTo(cx + 16, cy - 2);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.closePath();
    ctx.fillStyle = palette.core;
    ctx.fill();
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedSpecialRuneSigilTextures[type] = texture;
  return texture;
}

/**
 * Textura PBR procedural compartida de metal cepillado (roughnessMap lineal)
 * para realzar los reflejos IBL en armaduras, yelmos, coronas y hojas de armas.
 */
export function getBrushedMetalRoughnessMap(): THREE.CanvasTexture {
  if (cachedBrushedMetalRoughnessMap) {
    return cachedBrushedMetalRoughnessMap;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  // Líneas de cepillado fino horizontal/diagonal
  for (let y = 0; y < size; y++) {
    const band = 175 + Math.floor((Math.sin(y * 0.7) * 0.5 + (Math.random() - 0.5)) * 45);
    const v = Math.min(245, Math.max(120, band));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 18 + Math.random() * 52;
    const shade = Math.random() > 0.5 ? 238 : 132;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.35)`;
    ctx.lineWidth = Math.random() > 0.7 ? 1.4 : 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedBrushedMetalRoughnessMap = texture;
  return texture;
}

/**
 * Textura PBR procedural compartida de tejido entramado (bumpMap lineal)
 * para túnicas, capas, capuchas y alas textiles.
 */
export function getClothWeaveBumpMap(): THREE.CanvasTexture {
  if (cachedClothWeaveBumpMap) {
    return cachedClothWeaveBumpMap;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const checker = ((x / step) + (y / step)) % 2 === 0;
      const base = checker ? 168 : 96;
      const jitter = Math.floor((Math.random() - 0.5) * 20);
      const v = Math.min(240, Math.max(40, base + jitter));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, step - 1, step - 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedClothWeaveBumpMap = texture;
  return texture;
}

/**
 * Textura PBR procedural compartida de rugosidad para tela y cuero (roughnessMap lineal)
 * que aporta micro-variación mate/satinada a túnicas, pantalones, delantales y botas.
 */
export function getClothLeatherRoughnessMap(): THREE.CanvasTexture {
  if (cachedClothLeatherRoughnessMap) {
    return cachedClothLeatherRoughnessMap;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c4c4c4';
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const weave = Math.sin(x * 0.85) * 14 + Math.cos(y * 0.85) * 14;
      const grain = (Math.random() - 0.5) * 34;
      const v = Math.min(250, Math.max(140, 198 + weave + grain));
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedClothLeatherRoughnessMap = texture;
  return texture;
}

/**
 * Textura PBR procedural compartida de grano mineral/cuero (bumpMap lineal)
 * para armaduras de roca, gólems, arcos de madera y grebas.
 */
export function getStoneGrainBumpMap(): THREE.CanvasTexture {
  if (cachedStoneGrainBumpMap) {
    return cachedStoneGrainBumpMap;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 128 + (Math.random() - 0.5) * 90;
    const v = Math.min(255, Math.max(0, n));
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 10 + Math.random() * 28;
    const ang = Math.random() * Math.PI * 2;
    ctx.strokeStyle = Math.random() > 0.4 ? 'rgba(30,30,30,0.45)' : 'rgba(220,220,220,0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedStoneGrainBumpMap = texture;
  return texture;
}

/**
 * Textura radial suave compartida para sombra de contacto bajo los pies de personajes/sprites
 * y pedestales (núcleo oscuro de contacto + penumbra difuminada sin bordes duros).
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTexture) {
    return cachedContactShadowTexture;
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.49);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.94)');
  grad.addColorStop(0.32, 'rgba(2, 4, 12, 0.82)');
  grad.addColorStop(0.56, 'rgba(2, 4, 12, 0.52)');
  grad.addColorStop(0.78, 'rgba(2, 4, 12, 0.2)');
  grad.addColorStop(0.92, 'rgba(2, 4, 12, 0.04)');
  grad.addColorStop(1.0, 'rgba(2, 4, 12, 0)');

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
  cachedContactShadowTexture = texture;
  return texture;
}

/**
 * Textura procedural de Hexágono Rúnico de Piedra Antigua.
 * Genera bisel exterior, relieve de cantería y runas arcanas concéntricas.
 */
export function getHexTileRunicTexture(): THREE.CanvasTexture {
  if (cachedHexTileRunicTexture) {
    return cachedHexTileRunicTexture;
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 1. Base de Granito Oscuro
  ctx.fillStyle = '#1e2532';
  ctx.fillRect(0, 0, size, size);

  // 2. Grano y ruido mineral
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 26;
    data[i] = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise + 2));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise + 6));
  }
  ctx.putImageData(imgData, 0, 0);

  // 3. Bisel Hexagonal Interior
  const cx = size / 2;
  const cy = size / 2;
  const rad = size * 0.44;

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    const x = cx + rad * Math.cos(angle);
    const y = cy + rad * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#0f141d';
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.strokeStyle = '#38bdf8';
  ctx.shadowColor = '#0284c7';
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.restore();

  // 4. Glifo Rúnico Central y Círculos de Canalización
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.62)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Estrella rúnica interna de 6 puntas
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a1 = (Math.PI / 3) * i;
    const a2 = (Math.PI / 3) * ((i + 2) % 6);
    ctx.moveTo(cx + Math.cos(a1) * size * 0.22, cy + Math.sin(a1) * size * 0.22);
    ctx.lineTo(cx + Math.cos(a2) * size * 0.22, cy + Math.sin(a2) * size * 0.22);
  }
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedHexTileRunicTexture = texture;
  return texture;
}

/**
 * Textura procedural de la Fosa del Coliseo y Arena de Combate.
 * Genera losas circulares de cantería y arena compactada.
 */
export function getArenaFloorTexture(): THREE.CanvasTexture {
  if (cachedArenaFloorTexture) {
    return cachedArenaFloorTexture;
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base oscura de arena volcánica y grava
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, size, size);

  // Ruido de arena
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random();
    ctx.fillStyle = r < 0.3 ? '#1e293b' : r < 0.7 ? '#0b0f19' : '#334155';
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Anillos concéntricos de cantería
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#090d16';
  for (let radius = 50; radius < size * 0.75; radius += 42) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedArenaFloorTexture = texture;
  return texture;
}

/**
 * Niebla/nebulosa procedural para el vacio que rodea el tablero.
 * Dos variantes con semilla fija; el alfa se desvanece en circulo para que
 * el plano de 140x140 no muestre bordes ni esquinas.
 */
export function getArenaVoidTexture(variant: 0 | 1 = 0): THREE.CanvasTexture {
  const cached = cachedArenaVoidTextures[variant];
  if (cached) {
    return cached;
  }
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    cachedArenaVoidTextures[variant] = fallback;
    return fallback;
  }
  ctx.clearRect(0, 0, size, size);

  let seed = variant === 0 ? 0x51f15e5d : 0x9e3779b9;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  ctx.globalCompositeOperation = 'lighter';

  const drawBlob = (cx: number, cy: number, radius: number, alpha: number) => {
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
    gradient.addColorStop(0.35, `rgba(255,255,255,${alpha * 0.62})`);
    gradient.addColorStop(0.7, `rgba(255,255,255,${alpha * 0.2})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  // Velo tenue de baja frecuencia: mantiene cuerpo cuando el plano se ve
  // en angulo rasante y el mipmap difumina los detalles pequenos.
  for (let i = 0; i < 8; i++) {
    drawBlob(
      rand() * size,
      rand() * size,
      size * (0.25 + rand() * 0.15),
      0.05 + rand() * 0.02
    );
  }

  // 36 racimos: halo suave + nucleos pequenos que marcan la silueta.
  for (let i = 0; i < 36; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const radius = size * (0.05 + rand() * 0.1);
    drawBlob(cx, cy, radius, 0.16 + rand() * 0.08);
    const cores = 2 + Math.floor(rand() * 4);
    for (let k = 0; k < cores; k++) {
      const angle = rand() * Math.PI * 2;
      const distance = radius * (0.1 + rand() * 0.6);
      drawBlob(
        cx + Math.cos(angle) * distance,
        cy + Math.sin(angle) * distance,
        size * (0.006 + rand() * 0.02),
        0.45 + rand() * 0.2
      );
    }
  }

  // Filamentos finos para dar direccion a la niebla.
  for (let i = 0; i < 18; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const length = size * (0.12 + rand() * 0.38);
    const width = size * (0.01 + rand() * 0.024);
    const angle = rand() * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.scale(length / width, 1);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, width);
    gradient.addColorStop(0, `rgba(255,255,255,${0.2 + rand() * 0.1})`);
    gradient.addColorStop(0.55, `rgba(255,255,255,${0.08 + rand() * 0.06})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, width, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Desvanecido circular: el borde del plano queda invisible.
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.12,
    size / 2,
    size / 2,
    size * 0.5
  );
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.5, 'rgba(0,0,0,0.95)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0.55)');
  fade.addColorStop(0.92, 'rgba(0,0,0,0.18)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.userData = texture.userData || {};
  texture.userData.sharedAsset = true;
  cachedArenaVoidTextures[variant] = texture;
  return texture;
}
