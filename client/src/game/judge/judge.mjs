// Deterministic Room Design Judge — pure formula-based scoring engine.
// Ported from Open-Scaffold-Labs/open-design-studio (src/lib/judge2.js,
// src/lib/judge.js, src/lib/composition.js, src/lib/daylight.js,
// src/lib/lighting.js, src/lib/dna.js, src/lib/rivals.js).
//
// Properties by construction:
//   - Pure & deterministic: same (design, challenge) always returns identical output.
//   - Zero DOM, React, Three.js, network, Date.now(), or Math.random().
//   - Transparent: every sub-score publishes its weight and plain-English formula inputs.

import { resolveDesignState } from '../state.mjs';
import { clamp, evaluatePalette, round1 } from './palette.mjs';
import { evaluateLayout } from './layout.mjs';
import { evaluateLighting } from './lighting.mjs';
import {
  AI_DESIGNERS,
  LEAGUE_METHODOLOGY_NOTE,
  buildStudioLeague,
  determineTierRanking,
  evaluateAiDesigners,
} from './designers.mjs';

export const RUBRIC = [
  { key: 'layout', label: 'Layout & flow', weight: 28 },
  { key: 'palette', label: 'Palette & harmony', weight: 26 },
  { key: 'lighting', label: 'Lighting & mood', weight: 22 },
  { key: 'brief', label: 'Brief fit', weight: 24 },
];

/**
 * Evaluates brief execution: style-tag alignment across pieces and finishes,
 * preferred wall/floor match, layering variety (rug + light + decor + anchor),
 * and material rhythm.
 */
export function evaluateBriefFit(resolvedDesign, challenge) {
  const brief = challenge?.brief || {};
  const styleTags = new Set(brief.styleTags || []);
  const items = resolvedDesign.items || [];
  const praise = [];
  const fixes = [];

  if (!items.length) {
    return {
      score: 10,
      why: 'No pieces selected yet.',
      metrics: { styleHitPct: 0, offStyleCount: 0, layerCount: 0 },
      praise,
      fixes: ['Select pieces across the room slots to answer the design brief.'],
    };
  }

  let score = 26;

  // 1. Style alignment of silhouettes and finishes (up to +44)
  let optionHits = 0;
  let finishHits = 0;
  const offStyleItems = [];
  for (const it of items) {
    const optMatch = (it.optionStyleTags || []).some((t) => styleTags.has(t));
    const finMatch = (it.finishStyleTags || []).some((t) => styleTags.has(t));
    if (optMatch) optionHits += 1;
    if (finMatch) finishHits += 1;
    if (!optMatch && !finMatch) {
      offStyleItems.push(it);
    }
  }
  const optRatio = optionHits / items.length;
  const finRatio = finishHits / items.length;
  score += optRatio * 28 + finRatio * 16;

  // 2. Wall & floor envelope fit against brief mood (up to +14)
  const wallFits = (brief.preferredWalls || []).includes(resolvedDesign.wallFinish?.id);
  const floorFits = (brief.preferredFloors || []).includes(resolvedDesign.floorFinish?.id);
  if (wallFits) score += 8;
  else {
    fixes.push(
      `For a ${brief.style || 'cohesive'} brief, ${resolvedDesign.wallFinish?.name || 'this wall color'} feels off-mood — try a lighter or warmer brief-aligned wall.`
    );
  }
  if (floorFits) score += 6;

  // 3. Layering & styling completeness (ported from judge2.js scoreStyling, up to +16)
  const categories = new Set(items.map((it) => it.category));
  const archetypes = new Set(items.map((it) => it.archetype));
  let layerScore = Math.min(10, categories.size * 2.2);
  if (archetypes.has('rug')) layerScore += 2;
  if (items.some((it) => Boolean(it.lightingLayer))) layerScore += 2;
  if (archetypes.has('wall-art') || archetypes.has('mirror') || archetypes.has('plant')) layerScore += 2;
  score += Math.min(16, layerScore);

  // Material repetition rhythm (ported from composition.js cx-rhythm)
  const finishKindCounts = new Map();
  for (const it of items) {
    const k = it.finish?.kind || 'other';
    finishKindCounts.set(k, (finishKindCounts.get(k) || 0) + 1);
  }
  const repeatedMaterial = [...finishKindCounts.entries()].find(([, count]) => count >= 3);
  if (repeatedMaterial) {
    score += 3;
  }

  if (offStyleItems.length > 0) {
    const sample = offStyleItems[0];
    fixes.push(
      `${sample.optionName} in ${sample.finishName} pulls away from the ${brief.style} brief — try a silhouette that echoes the room's calm material story.`
    );
  } else if (optRatio >= 0.85) {
    praise.push(
      `Spot-on ${brief.style} cohesion: ${optionHits} of ${items.length} silhouettes and ${finishHits} finishes reinforce the brief.`
    );
  }

  if (wallFits && floorFits) {
    praise.push(
      `${resolvedDesign.wallFinish?.name} walls paired with ${resolvedDesign.floorFinish?.name} floors nail the ${brief.mood} backdrop.`
    );
  }

  const finalScore = round1(clamp(score, 0, 100));
  const styleHitPct = Math.round(((optRatio * 0.6 + finRatio * 0.4)) * 100);
  const why = `${optionHits}/${items.length} silhouettes & ${finishHits}/${items.length} finishes match ${brief.style} · ${categories.size} styled layers · ${
    wallFits && floorFits ? 'wall & floor fit brief' : wallFits || floorFits ? 'envelope partially fits brief' : 'envelope diverges from brief'
  }.`;

  return {
    score: finalScore,
    why,
    metrics: {
      styleHitPct,
      optionHits,
      finishHits,
      offStyleCount: offStyleItems.length,
      layerCount: categories.size,
      wallFits,
      floorFits,
    },
    praise,
    fixes,
  };
}

/**
 * Pure deterministic scoring core (without circular league expansion).
 */
export function scoreRoom(design, challenge) {
  const resolved = resolveDesignState(challenge, design);
  const layout = evaluateLayout(resolved, challenge);
  const palette = evaluatePalette(resolved, challenge);
  const lighting = evaluateLighting(resolved, challenge);
  const brief = evaluateBriefFit(resolved, challenge);

  const byKey = { layout, palette, lighting, brief };
  const subScores = RUBRIC.map((dim) => ({
    key: dim.key,
    label: dim.label,
    weight: dim.weight,
    score: byKey[dim.key].score,
    why: byKey[dim.key].why,
  }));

  const weightedTotal = subScores.reduce((sum, dim) => sum + (dim.score * dim.weight) / 100, 0);
  const total = round1(clamp(weightedTotal, 0, 100));

  // Build concrete critique notes: lead with top praises, then top actionable fixes
  const allPraise = [...brief.praise, ...palette.praise, ...layout.praise, ...lighting.praise];
  const allFixes = [...layout.fixes, ...palette.fixes, ...lighting.fixes, ...brief.fixes];
  const notes = [];
  for (const p of allPraise.slice(0, 3)) notes.push(p);
  for (const f of allFixes.slice(0, 3)) notes.push(f);
  if (notes.length === 0) {
    notes.push(
      `Well-balanced ${challenge.title} composition across layout, palette, lighting, and ${challenge.brief?.style} styling.`
    );
  }

  return {
    total,
    subScores,
    notes,
    metrics: {
      layout: layout.metrics,
      palette: palette.metrics,
      lighting: lighting.metrics,
      brief: brief.metrics,
    },
  };
}

/**
 * Main deterministic judge entrypoint:
 *   judge(design, challenge, { previousBest }?)
 *
 * Returns:
 *   { total, subScores, notes, tier, league, aiBenchmarks, methodology }
 */
export function judge(design, challenge, { previousBest = null } = {}) {
  const core = scoreRoom(design, challenge);
  const aiRows = evaluateAiDesigners(challenge, scoreRoom);
  const tier = determineTierRanking(core.total, aiRows);
  const resultWithTier = { ...core, tier };
  const league = buildStudioLeague(challenge, resultWithTier, scoreRoom, previousBest);

  return {
    ...core,
    tier,
    aiBenchmarks: aiRows,
    league,
    methodology: LEAGUE_METHODOLOGY_NOTE,
  };
}

export { AI_DESIGNERS, LEAGUE_METHODOLOGY_NOTE, buildStudioLeague, determineTierRanking, evaluateAiDesigners };
