import type React from 'react';

export interface OrbElementStyle {
  bg: string;
  border: string;
  text: string;
  themeColor: string;
}

/** Normaliza la etiqueta visible de un elemento de orbe (ej. `'Cosmico'` -> `'Cósmico'`). */
export function formatOrbElementLabel(element?: string): string {
  const raw = (element || '').trim();
  if (/^cosmico$/i.test(raw)) return 'Cósmico';
  return raw;
}

/** Paleta unificada medieval-fantasía para insignias y resplandores de elementos de orbe. */
export function getOrbElementStyle(element?: string): OrbElementStyle {
  const key = (element || '').toLowerCase();
  if (key.includes('fuego') || key.includes('ígneo') || key.includes('igneo')) {
    return {
      bg: 'rgba(42, 18, 14, 0.92)',
      border: 'rgba(194, 97, 58, 0.65)',
      text: '#f5b07a',
      themeColor: '#d96b38',
    };
  }
  if (key.includes('hielo') || key.includes('glac')) {
    return {
      bg: 'rgba(12, 29, 46, 0.92)',
      border: 'rgba(76, 143, 181, 0.6)',
      text: '#9ad3f0',
      themeColor: '#4c8fb5',
    };
  }
  if (key.includes('rayo') || key.includes('trueno') || key.includes('electr')) {
    return {
      bg: 'rgba(38, 29, 10, 0.92)',
      border: 'rgba(217, 168, 72, 0.72)',
      text: '#f5d26b',
      themeColor: '#d9a848',
    };
  }
  if (key.includes('cosm') || key.includes('cósm')) {
    return {
      bg: 'rgba(28, 22, 48, 0.92)',
      border: 'rgba(148, 130, 206, 0.56)',
      text: '#c9bdf0',
      themeColor: '#8e7ec4',
    };
  }
  if (key.includes('oscuro') || key.includes('sangre') || key.includes('vampir')) {
    return {
      bg: 'rgba(36, 14, 24, 0.92)',
      border: 'rgba(163, 90, 104, 0.6)',
      text: '#e6b2be',
      themeColor: '#a35a68',
    };
  }
  if (key.includes('sombra')) {
    return {
      bg: 'rgba(26, 22, 30, 0.92)',
      border: 'rgba(154, 136, 152, 0.52)',
      text: '#cfc2cc',
      themeColor: '#7f6e8a',
    };
  }
  if (key.includes('viento') || key.includes('aire')) {
    return {
      bg: 'rgba(12, 32, 30, 0.92)',
      border: 'rgba(78, 148, 136, 0.6)',
      text: '#9cd6ca',
      themeColor: '#4e9488',
    };
  }
  if (key.includes('tierra') || key.includes('roca')) {
    return {
      bg: 'rgba(32, 24, 15, 0.92)',
      border: 'rgba(156, 122, 74, 0.62)',
      text: '#dec299',
      themeColor: '#9c7a4a',
    };
  }
  if (key.includes('veneno') || key.includes('tóxic') || key.includes('toxic')) {
    return {
      bg: 'rgba(14, 32, 18, 0.92)',
      border: 'rgba(92, 150, 90, 0.6)',
      text: '#a8dc9d',
      themeColor: '#5c965a',
    };
  }
  if (key.includes('luz') || key.includes('solar')) {
    return {
      bg: 'rgba(40, 32, 12, 0.92)',
      border: 'rgba(226, 188, 92, 0.72)',
      text: '#fae08c',
      themeColor: '#e2bc5c',
    };
  }
  if (key.includes('sagrado')) {
    return {
      bg: 'rgba(32, 28, 18, 0.92)',
      border: 'rgba(220, 202, 152, 0.58)',
      text: '#f2e8cc',
      themeColor: '#dccaa0',
    };
  }
  if (key.includes('metal') || key.includes('hierro') || key.includes('acero')) {
    return {
      bg: 'rgba(22, 28, 38, 0.92)',
      border: 'rgba(148, 163, 184, 0.55)',
      text: '#d8e0eb',
      themeColor: '#94a3b8',
    };
  }
  return {
    bg: 'rgba(10, 16, 30, 0.92)',
    border: 'rgba(217, 168, 72, 0.45)',
    text: '#e8d6ae',
    themeColor: '#d9a848',
  };
}

/** Atajo CSSProperties listo para pasarse a `style={getOrbElementBadgeCss(orb.element)}`. */
export function getOrbElementBadgeCss(element?: string): React.CSSProperties {
  const s = getOrbElementStyle(element);
  return {
    backgroundColor: s.bg,
    borderColor: s.border,
    color: s.text,
  };
}

export interface DieRarityVisualStyle {
  pillBg: string;
  pillBorder: string;
  pillText: string;
  topTint: string;
  cardBorder: string;
  sellCardBorder: string;
  sellCardShadow: string;
  titleColor: string;
  cubeBg: string;
  dotColor: string;
  fallbackRarityClass: string;
  borderClass: string;
  selectedGlowClass: string;
  isLegendary: boolean;
}

/** Paleta unificada para insignias, tarjetas y respaldos SVG de rareza de dados. */
export function getDieRarityStyle(rarityName?: string): DieRarityVisualStyle {
  if (rarityName === 'Legendario') {
    return {
      pillBg: 'rgba(38, 28, 10, 0.92)',
      pillBorder: 'rgba(230, 184, 92, 0.65)',
      pillText: '#f5d27b',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(218, 162, 64, 0.13) 0%, transparent 62%)',
      cardBorder: 'rgba(217, 168, 72, 0.5)',
      sellCardBorder: 'rgba(230, 184, 92, 0.72)',
      sellCardShadow:
        '0 12px 30px rgba(2, 6, 23, 0.82), 0 0 18px rgba(218, 162, 64, 0.16), inset 0 1px 0 rgba(251, 191, 36, 0.12)',
      titleColor: '#f5d27b',
      cubeBg: 'bg-gradient-to-br from-amber-500 via-yellow-400 to-amber-600 text-black',
      dotColor: '#fbbf24',
      fallbackRarityClass: 'text-amber-400 border-amber-500',
      borderClass: 'border-amber-400',
      selectedGlowClass:
        'border-amber-300 ring-2 ring-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.6)]',
      isLegendary: true,
    };
  }
  if (rarityName === 'Épico') {
    return {
      pillBg: 'rgba(26, 18, 36, 0.92)',
      pillBorder: 'rgba(176, 144, 198, 0.52)',
      pillText: '#d8c2e6',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(168, 134, 192, 0.1) 0%, transparent 62%)',
      cardBorder: 'rgba(217, 168, 72, 0.42)',
      sellCardBorder: 'rgba(182, 144, 208, 0.52)',
      sellCardShadow:
        '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(216, 184, 232, 0.08)',
      titleColor: '#fffaf0',
      cubeBg: 'bg-gradient-to-br from-purple-600 via-fuchsia-500 to-purple-800 text-white',
      dotColor: '#c084fc',
      fallbackRarityClass: 'text-purple-400 border-purple-500',
      borderClass: 'border-purple-400',
      selectedGlowClass:
        'border-purple-300 ring-2 ring-purple-400 shadow-[0_0_20px_rgba(192,132,252,0.6)]',
      isLegendary: false,
    };
  }
  if (rarityName === 'Raro') {
    return {
      pillBg: 'rgba(12, 24, 38, 0.92)',
      pillBorder: 'rgba(126, 164, 198, 0.52)',
      pillText: '#b2d0ea',
      topTint: 'radial-gradient(circle at 50% 0%, rgba(116, 152, 188, 0.1) 0%, transparent 62%)',
      cardBorder: 'rgba(217, 168, 72, 0.42)',
      sellCardBorder: 'rgba(130, 168, 204, 0.5)',
      sellCardShadow:
        '0 10px 28px rgba(2, 6, 23, 0.76), inset 0 1px 0 rgba(168, 204, 235, 0.08)',
      titleColor: '#fffaf0',
      cubeBg: 'bg-gradient-to-br from-cyan-500 via-sky-400 to-blue-600 text-white',
      dotColor: '#38bdf8',
      fallbackRarityClass: 'text-cyan-400 border-cyan-500',
      borderClass: 'border-cyan-400',
      selectedGlowClass:
        'border-cyan-300 ring-2 ring-cyan-400 shadow-[0_0_20px_rgba(56,189,248,0.6)]',
      isLegendary: false,
    };
  }
  return {
    pillBg: 'rgba(10, 16, 30, 0.92)',
    pillBorder: 'rgba(182, 168, 140, 0.42)',
    pillText: '#e6dcc8',
    topTint: 'radial-gradient(circle at 50% 0%, rgba(182, 168, 140, 0.06) 0%, transparent 62%)',
    cardBorder: 'rgba(217, 168, 72, 0.4)',
    sellCardBorder: 'rgba(217, 168, 72, 0.4)',
    sellCardShadow:
      '0 10px 28px rgba(2, 6, 23, 0.72), inset 0 1px 0 rgba(251, 191, 36, 0.06)',
    titleColor: '#fffaf0',
    cubeBg: 'bg-gradient-to-br from-slate-600 via-slate-500 to-slate-700 text-white',
    dotColor: '#ffffff',
    fallbackRarityClass: 'text-slate-300 border-slate-600',
    borderClass: 'border-slate-500',
    selectedGlowClass:
      'border-amber-300 ring-2 ring-amber-400/80 shadow-[0_0_18px_rgba(218,162,64,0.45)]',
    isLegendary: false,
  };
}

/** Resuelve el estilo de rareza a partir del identificador de receta de la Gran Forja. */
export function getDieRarityBadgeByRecipeId(
  recipeId: string,
  fallbackColor: string
): { color: string; borderColor: string } {
  if (recipeId === 'recipe_die_legendary') {
    const s = getDieRarityStyle('Legendario');
    return { color: s.pillText, borderColor: s.pillBorder };
  }
  if (recipeId === 'recipe_die_epic') {
    const s = getDieRarityStyle('Épico');
    return { color: s.pillText, borderColor: s.pillBorder };
  }
  if (recipeId === 'recipe_die_rare') {
    const s = getDieRarityStyle('Raro');
    return { color: s.pillText, borderColor: s.pillBorder };
  }
  return { color: fallbackColor, borderColor: `${fallbackColor}88` };
}
