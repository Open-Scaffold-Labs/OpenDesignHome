// Palette & Color Harmony Formulas — pure deterministic colorimetry.
// Ported from Open-Scaffold-Labs/open-design-studio (src/lib/judge2.js,
// src/lib/judge.js, src/lib/daylight.js, src/lib/composition.js).
// Zero DOM, React, Three.js, network, Date.now, or Math.random dependencies.

export function clamp(value, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, value));
}

export function round1(value) {
  return Math.round(value * 10) / 10;
}

export function normalizeHex(hex, fallback = '#e8e2d8') {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToHsl(hex) {
  const clean = normalizeHex(hex);
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s, l };
}

// Perceptual sRGB -> CIE Lab -> LCH colorimetry (ported from judge2.js hexToLch).
export function hexToLch(hex) {
  const clean = normalizeHex(hex);
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(clean.slice(i, i + 2), 16) / 255)
    .map((v) => (v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92));
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(X), f(Y), f(Z)];
  const L = 116 * fy - 16;
  const A = 500 * (fx - fy);
  const B = 200 * (fy - fz);
  return {
    L,
    C: Math.hypot(A, B),
    H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  };
}

export function hueDist(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

export function hueFamily(hex) {
  const c = hexToLch(hex);
  return c.C < 8 ? 'neutral' : `hue-${Math.floor((((c.H % 360) + 360) % 360) / 45)}`;
}

// Perceptual color distance in CIE Lab (Delta-E 76 approximation via LCH).
export function deltaE(hexA, hexB) {
  const a = hexToLch(hexA);
  const b = hexToLch(hexB);
  const radA = (a.H * Math.PI) / 180;
  const radB = (b.H * Math.PI) / 180;
  const da = a.C * Math.cos(radA) - b.C * Math.cos(radB);
  const db = a.C * Math.sin(radA) - b.C * Math.sin(radB);
  return Math.hypot(a.L - b.L, da, db);
}

// Cold vs warm classification from daylight.js
export function isColdLch(c) {
  return c.C >= 6 && c.H >= 140 && c.H <= 320;
}

export function isWarmLch(c) {
  return c.C >= 10 && (c.H < 140 || c.H > 320);
}

/**
 * Evaluates palette harmony, value contrast, brief-swatch alignment,
 * hue restraint, and daylight-to-palette balance.
 *
 * @param {object} resolvedDesign - { wallFinish, floorFinish, items: [{ slotLabel, optionName, finishName, hex, materialType, ... }] }
 * @param {object} challenge - challenge definition with brief.paletteSwatches, brief.dominantWindowWall, brief.mood
 */
export function evaluatePalette(resolvedDesign, challenge) {
  const wallHex = normalizeHex(resolvedDesign.wallFinish?.hex, '#f2ede4');
  const floorHex = normalizeHex(resolvedDesign.floorFinish?.hex, '#c8b08e');
  const items = resolvedDesign.items || [];
  const targetSwatches = (challenge?.brief?.paletteSwatches || []).map((s) => normalizeHex(s.hex));

  // Derive accent from highest-chroma placed item (or fallback to first item)
  const itemEntries = items.map((it) => {
    const hex = normalizeHex(it.hex, '#d4c8b4');
    return { ...it, hex, hsl: hexToHsl(hex), lch: hexToLch(hex), fam: hueFamily(hex) };
  });

  const sortedByChroma = [...itemEntries].sort((a, b) => b.lch.C - a.lch.C);
  const accentEntry = sortedByChroma[0] || { hex: floorHex, hsl: hexToHsl(floorHex), lch: hexToLch(floorHex) };

  const wallHsl = hexToHsl(wallHex);
  const floorHsl = hexToHsl(floorHex);
  const accentHsl = accentEntry.hsl;
  const wallLch = hexToLch(wallHex);
  const floorLch = hexToLch(floorHex);

  const praise = [];
  const fixes = [];

  // 1. Envelope & accent hue relationship (base 38, up to +16)
  let score = 38;
  const waDist = hueDist(wallHsl.h, accentHsl.h);
  let harmonyKind = 'balanced';
  if (wallLch.C < 10 || accentEntry.lch.C < 10) {
    score += 15;
    harmonyKind = 'calm neutral-led';
  } else if (waDist <= 42) {
    score += 16;
    harmonyKind = 'analogous';
  } else if (waDist >= 145 && waDist <= 215) {
    score += 14;
    harmonyKind = 'complementary';
  } else if (waDist >= 60 && waDist <= 120) {
    score += 8;
    harmonyKind = 'triadic';
  } else {
    score += 3;
    harmonyKind = 'contrasting';
  }

  // 2. Value contrast across wall, floor, and items (up to +14)
  const allLightness = [wallHsl.l, floorHsl.l, ...itemEntries.map((i) => i.hsl.l)];
  const lightSpread = Math.max(...allLightness) - Math.min(...allLightness);
  const contrastBonus = Math.min(14, lightSpread * 28);
  score += contrastBonus;
  if (lightSpread >= 0.28) {
    praise.push(
      `Clear light-to-dark value contrast (${Math.round(lightSpread * 100)}% spread) keeps ${resolvedDesign.wallFinish?.name || 'the walls'} and ${resolvedDesign.floorFinish?.name || 'the floor'} crisp.`
    );
  } else {
    fixes.push(
      `The room's tones sit very close in brightness (${Math.round(lightSpread * 100)}% spread) — add a deeper wood or lighter textile for depth.`
    );
  }

  // 3. Target palette alignment & clashing piece detection (up to +24, penalties for clashes)
  let alignedCount = 0;
  const clashingItems = [];
  if (targetSwatches.length && itemEntries.length) {
    for (const it of itemEntries) {
      const minDe = Math.min(...targetSwatches.map((sw) => deltaE(it.hex, sw)));
      const hueAligned =
        it.lch.C < 12 ||
        targetSwatches.some((sw) => {
          const swLch = hexToLch(sw);
          return swLch.C >= 8 && hueDist(it.lch.H, swLch.H) <= 44;
        });
      if (minDe <= 24 || (hueAligned && minDe <= 34)) {
        alignedCount += 1;
      } else if (it.lch.C >= 24 && minDe > 36) {
        clashingItems.push({ item: it, minDe });
      }
    }
    const alignRatio = alignedCount / itemEntries.length;
    score += alignRatio * 24;
    score -= Math.min(20, clashingItems.length * 7);

    // Wall & floor tie-in to brief swatches
    const wallMinDe = Math.min(...targetSwatches.map((sw) => deltaE(wallHex, sw)));
    const floorMinDe = Math.min(...targetSwatches.map((sw) => deltaE(floorHex, sw)));
    if (wallMinDe <= 20) score += 5;
    else if (wallMinDe > 38) {
      score -= 8;
      fixes.push(
        `${resolvedDesign.wallFinish?.name || 'The wall paint'} pulls away from the brief's target palette — try a closer wall tone.`
      );
    }
    if (floorMinDe <= 22) score += 4;
    else if (floorMinDe > 40) {
      score -= 5;
      fixes.push(
        `${resolvedDesign.floorFinish?.name || 'The flooring'} feels disconnected from the brief's warmth — try pairing a closer wood or stone floor.`
      );
    }
  } else {
    score += 12;
  }

  // 4. Chromatic restraint & color rhythm (from composition.js & judge2.js curator metric)
  const activeHueFamilies = new Set(itemEntries.filter((i) => i.lch.C >= 12).map((i) => i.fam));
  const allFamilies = new Map();
  for (const it of itemEntries) {
    allFamilies.set(it.fam, (allFamilies.get(it.fam) || 0) + 1);
  }
  const hasEcho = [...allFamilies.values()].some((count) => count >= 3);
  if (hasEcho && activeHueFamilies.size <= 3) {
    score += 5;
    praise.push(
      `Color rhythm holds together across ${itemEntries.length} pieces (${activeHueFamilies.size || 1} accent hue ${activeHueFamilies.size === 1 ? 'family' : 'families'} with repeated grounding tones).`
    );
  } else if (activeHueFamilies.size >= 4) {
    score -= Math.min(12, (activeHueFamilies.size - 3) * 5);
    fixes.push(
      `There are ${activeHueFamilies.size} competing accent color families — repeat 2–3 finishes so the room reads as intentional.`
    );
  }

  // 5. Daylight-to-palette audit (from daylight.js)
  const domWall = challenge?.brief?.dominantWindowWall;
  const palLchs = [wallLch, floorLch, accentEntry.lch];
  const avgL = palLchs.reduce((sum, c) => sum + c.L, 0) / palLchs.length;
  if (domWall === 'N' && avgL < 50 && palLchs.filter(isColdLch).length >= 2) {
    score -= 6;
    fixes.push('Cool north daylight flattens dark cool palettes — warm up the wood or lighten the wall paint.');
  }
  if (domWall === 'S' && palLchs.filter((c) => isWarmLch(c) && c.C >= 40).length >= 2) {
    score -= 4;
    fixes.push('Strong south daylight intensifies saturated warms — balance them with a calm neutral or cool accent.');
  }

  if (clashingItems.length > 0) {
    const worst = clashingItems.sort((a, b) => b.minDe - a.minDe)[0].item;
    fixes.push(
      `${worst.finishName} on the ${worst.optionName} clashes with the brief's palette — swapping to a softer tone will lift harmony.`
    );
  } else if (itemEntries.length > 0 && alignedCount >= itemEntries.length - 1) {
    praise.push(
      `Every major finish — including ${resolvedDesign.wallFinish?.name || 'the walls'} and ${accentEntry.finishName || 'the accents'} — echoes the brief's swatches.`
    );
  }

  const finalScore = round1(clamp(score, 0, 100));
  const alignPct = itemEntries.length ? Math.round((alignedCount / itemEntries.length) * 100) : 0;
  const why = `${harmonyKind} envelope · ${Math.round(lightSpread * 100)}% light contrast · ${alignPct}% of pieces match brief swatches · ${activeHueFamilies.size} accent hue ${activeHueFamilies.size === 1 ? 'family' : 'families'}.`;

  return {
    score: finalScore,
    why,
    metrics: {
      harmonyKind,
      lightSpread: round1(lightSpread),
      alignedCount,
      totalItems: itemEntries.length,
      activeHueFamilies: activeHueFamilies.size,
      clashCount: clashingItems.length,
    },
    praise,
    fixes,
  };
}
