// Layered Lighting, Daylight Aspect & Time-of-Day Mood Formulas.
// Ported from Open-Scaffold-Labs/open-design-studio (src/lib/lighting.js,
// src/lib/daylight.js). Zero DOM, React, Three.js, or randomness.

import { clamp, hexToLch, round1 } from './palette.mjs';

const COOL_METAL_IDS = new Set(['matte-black', 'ebony']);
const WARM_METAL_IDS = new Set(['brass', 'light-oak', 'walnut', 'terracotta', 'sand']);

function lightPhaseForMinutes(minutes) {
  if (minutes < 660) return 'morning'; // 6:00 AM - 11:00 AM
  if (minutes < 990) return 'daytime'; // 11:00 AM - 4:30 PM
  if (minutes < 1140) return 'golden'; // 4:30 PM - 7:00 PM
  return 'evening'; // 7:00 PM - 10:00 PM
}

/**
 * Evaluates lighting layers (ambient / task / accent), daylight reflectance
 * against wall lightness, fixture warmth vs target time-of-day mood, and
 * lamp reach near seating or bedside.
 */
export function evaluateLighting(resolvedDesign, challenge) {
  const items = resolvedDesign.items || [];
  const brief = challenge?.brief || {};
  const targetMinutes = brief.targetTimeMinutes ?? 720;
  const targetPhase = lightPhaseForMinutes(targetMinutes);
  const domWall = brief.dominantWindowWall || 'S';

  const praise = [];
  const fixes = [];

  const lightItems = items.filter((it) => Boolean(it.lightingLayer));
  const layers = new Set(lightItems.map((it) => it.lightingLayer));
  // Architectural recessed/window ambient light is present if the room has windows or ceiling lights
  const hasWindows = (challenge?.openings || []).some((o) => /window/.test(o.kind || ''));

  // 1. Base score + Lighting layers (IES ambient / task / accent doctrine from lighting.js)
  let score = 46;
  if (layers.has('ambient')) {
    score += 14;
  } else if (targetPhase === 'evening' || targetPhase === 'golden') {
    score -= 8;
    fixes.push('Add an overhead pendant or ambient fixture so the room glows comfortably after sunset.');
  }

  if (layers.has('task')) {
    score += 14;
  } else {
    fixes.push('Include a reading or task lamp so seating and surfaces have dedicated pools of light.');
  }

  if (layers.has('accent')) {
    score += 8;
  }

  if (layers.size >= 2) {
    praise.push(
      `Layered illumination (${[...layers].join(' + ')}) gives the room warm depth rather than flat overhead glare.`
    );
  }

  // 2. Fixture warmth vs target time-of-day mood (morning airy vs golden inviting vs 9 PM tranquil)
  const warmLights = lightItems.filter((it) => it.lightingWarmth === 'warm').length;
  const coolLights = lightItems.filter((it) => it.lightingWarmth === 'cool').length;
  const wallLch = hexToLch(resolvedDesign.wallFinish?.hex || '#f0ebe2');

  if (targetPhase === 'morning') {
    // Airy morning brief wants high-LRV walls that bounce daylight cleanly
    if (wallLch.L >= 82) {
      score += 14;
      praise.push(
        `${resolvedDesign.wallFinish?.name || 'Light walls'} (LRV ${Math.round(wallLch.L)}%) bounce ${brief.targetTimeLabel || '10:00 AM'} morning sun softly across the room.`
      );
    } else if (wallLch.L >= 68) {
      score += 7;
    } else {
      score -= 10;
      fixes.push(
        `${resolvedDesign.wallFinish?.name || 'Dark wall paint'} absorbs the ${brief.targetTimeLabel || 'morning'} sunlight — a lighter wall finish restores the airy mood.`
      );
    }
    if (coolLights > warmLights && domWall === 'N') {
      score -= 4;
      fixes.push('Cool lighting fixtures under north daylight feel stark — warm brass or linen shades soften the light.');
    }
  } else if (targetPhase === 'golden') {
    // 6:00 PM golden hour / inviting kitchen wants warm fixtures + crisp contrast
    if (warmLights >= 1) {
      score += 12;
      const sampleLight = lightItems.find((i) => i.lightingWarmth === 'warm');
      praise.push(
        `${sampleLight.optionName} in ${sampleLight.finishName} brings inviting warmth for ${brief.targetTimeLabel || '6:00 PM'} dinner prep.`
      );
    } else if (coolLights > 0) {
      score -= 8;
      fixes.push(
        `Cool-toned task lighting feels clinical at ${brief.targetTimeLabel || '6:00 PM'} — switch to a warmer fixture or brass finish.`
      );
    }
    if (wallLch.L >= 75) score += 4;
  } else if (targetPhase === 'evening') {
    // 9:00 PM tranquil bedroom wants soft warm bedside/ambient glow, not harsh cool overhead
    if (warmLights >= 1 && coolLights === 0) {
      score += 14;
      const sampleLight = lightItems.find((i) => i.lightingWarmth === 'warm');
      praise.push(
        `${sampleLight.optionName} casts a soft, restful evening glow tailored for ${brief.targetTimeLabel || '9:00 PM'}.`
      );
    } else if (coolLights > 0) {
      score -= 10;
      fixes.push(
        `Harsh cool lighting disrupts a ${brief.targetTimeLabel || '9:00 PM'} wind-down — swap to warm shaded lamps.`
      );
    }
    if (wallLch.L >= 62 && wallLch.L <= 92) score += 5;
  } else {
    if (hasWindows) score += 10;
  }

  // 3. Cool-on-cool metal check under north daylight (ported from lighting.js lt-cool-north)
  if (domWall === 'N' && lightItems.length > 0) {
    const allCoolFinishes = lightItems.every(
      (it) => COOL_METAL_IDS.has(it.finishId) || (!WARM_METAL_IDS.has(it.finishId) && it.lightingWarmth === 'cool')
    );
    if (allCoolFinishes) {
      score -= 5;
      fixes.push('Every lighting finish reads cool under north light — warm one fixture in brass or linen.');
    }
  }

  // 4. Bonus for window daylight utilization + plant near light
  if (hasWindows && items.some((it) => it.archetype === 'plant')) {
    score += 4;
  }

  const finalScore = round1(clamp(score, 0, 100));
  const layerList = layers.size ? [...layers].join(', ') : 'daylight only';
  const why = `${layerList} lighting · wall bounce ${Math.round(wallLch.L)}% LRV · tuned for ${
    brief.targetTimeLabel || 'daytime'
  } (${targetPhase}) mood.`;

  return {
    score: finalScore,
    why,
    metrics: {
      layers: [...layers],
      warmLights,
      coolLights,
      wallLightness: Math.round(wallLch.L),
      targetPhase,
    },
    praise,
    fixes,
  };
}
