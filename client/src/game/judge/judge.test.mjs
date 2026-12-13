import test from 'node:test';
import assert from 'node:assert/strict';

import { CHALLENGES, getChallenge } from '../challenges.mjs';
import { createChallengeState, selectFinish, selectOption, resolveDesignState } from '../state.mjs';
import {
  AI_DESIGNERS,
  LEAGUE_METHODOLOGY_NOTE,
  RUBRIC,
  buildStudioLeague,
  determineTierRanking,
  evaluateAiDesigners,
  judge,
  scoreRoom,
} from './judge.mjs';
import { deltaE, evaluatePalette, hexToHsl, hexToLch, hueDist } from './palette.mjs';
import { doorSwingRect, edgeGap, evaluateLayout, rectOverlapArea } from './layout.mjs';
import { evaluateLighting } from './lighting.mjs';

test('judge is strictly deterministic: identical input yields deep-equal output', () => {
  for (const challenge of CHALLENGES) {
    const state = createChallengeState(challenge);
    const runA = judge(state, challenge);
    const runB = judge(state, challenge);
    assert.deepEqual(runA, runB);
  }
});

test('judge returns valid 0..100 total, 4 weighted sub-scores with explanations, and critique notes', () => {
  const expectedKeys = ['layout', 'palette', 'lighting', 'brief'];
  const weightSum = RUBRIC.reduce((sum, r) => sum + r.weight, 0);
  assert.equal(weightSum, 100);

  for (const challenge of CHALLENGES) {
    const res = judge(createChallengeState(challenge), challenge);
    assert.ok(res.total >= 0 && res.total <= 100, `total out of range: ${res.total}`);
    assert.deepEqual(
      res.subScores.map((s) => s.key),
      expectedKeys
    );
    for (const sub of res.subScores) {
      assert.ok(sub.score >= 0 && sub.score <= 100, `${sub.key} out of range: ${sub.score}`);
      assert.ok(typeof sub.label === 'string' && sub.label.length > 0);
      assert.ok(typeof sub.why === 'string' && sub.why.length > 8);
      assert.ok(typeof sub.weight === 'number' && sub.weight > 0);
    }
    assert.ok(Array.isArray(res.notes) && res.notes.length >= 2);
  }
});

test('brief-matching cohesive design clearly beats a clashing off-brief design on every challenge', () => {
  const living = getChallenge('sunlit-living');
  const cohesiveLiving = {
    challengeId: 'sunlit-living',
    wallFinishId: 'wall-chalk-white',
    floorFinishId: 'floor-light-oak',
    slots: {
      rug: { optionId: 'rug-8x10-weave', finishId: 'warm-cream' },
      sofa: { optionId: 'sofa-nordic-low', finishId: 'linen-white' },
      'coffee-table': { optionId: 'table-oval-oak', finishId: 'light-oak' },
      chair: { optionId: 'chair-wish-oak', finishId: 'sage' },
      lamp: { optionId: 'lamp-linen-arc', finishId: 'light-oak' },
      art: { optionId: 'art-botanical-triptych', finishId: 'light-oak' },
      plant: { optionId: 'plant-olive-tree', finishId: 'linen-white' },
    },
  };
  const clashingLiving = {
    challengeId: 'sunlit-living',
    wallFinishId: 'wall-charcoal',
    floorFinishId: 'floor-slate',
    slots: {
      rug: { optionId: 'rug-small-runner', finishId: 'crimson-pop' },
      sofa: { optionId: 'sofa-jumbo-sectional', finishId: 'crimson-pop' },
      'coffee-table': { optionId: 'table-tall-trunk', finishId: 'ebony' },
      chair: { optionId: 'chair-club-bulky', finishId: 'cobalt-pop' },
      lamp: { optionId: 'lamp-cool-spot', finishId: 'matte-black' },
      art: { optionId: 'art-bold-pop', finishId: 'cobalt-pop' },
      plant: { optionId: 'plant-meadow-grass', finishId: 'terracotta' },
    },
  };

  const goodRes = judge(cohesiveLiving, living);
  const badRes = judge(clashingLiving, living);
  assert.ok(goodRes.total > badRes.total + 25, `expected good (${goodRes.total}) >> bad (${badRes.total})`);
  for (const key of ['layout', 'palette', 'lighting', 'brief']) {
    const g = goodRes.subScores.find((s) => s.key === key).score;
    const b = badRes.subScores.find((s) => s.key === key).score;
    assert.ok(g > b, `expected ${key} good (${g}) > bad (${b})`);
  }
});

test('palette formulas: LCH/HSL colorimetry and clash penalty work as expected', () => {
  const whiteLch = hexToLch('#f5f1e8');
  const darkLch = hexToLch('#26282b');
  assert.ok(whiteLch.L > 90);
  assert.ok(darkLch.L < 22);
  assert.equal(hueDist(10, 350), 20);
  assert.ok(deltaE('#f5f1e8', '#264d94') > deltaE('#f5f1e8', '#eae0d0'));
  assert.ok(hexToHsl('#8ea189').s > 0.05);

  const living = getChallenge('sunlit-living');
  let calm = createChallengeState(living);
  calm = selectFinish(calm, living, 'wall', 'wall-chalk-white');
  calm = selectFinish(calm, living, 'floor', 'floor-light-oak');
  calm = selectOption(calm, living, 'sofa', 'sofa-nordic-low');
  calm = selectFinish(calm, living, 'sofa', 'linen-white');

  let clash = selectFinish(calm, living, 'wall', 'wall-charcoal');
  clash = selectFinish(clash, living, 'sofa', 'crimson-pop');

  const calmEval = evaluatePalette(resolveDesignState(living, calm), living);
  const clashEval = evaluatePalette(resolveDesignState(living, clash), living);
  assert.ok(calmEval.score > clashEval.score + 10);
});

test('layout formulas penalize kitchen island work-aisle squeeze and bedroom nightstand collisions', () => {
  assert.equal(rectOverlapArea({ x: 0, y: 0, w: 20, h: 20 }, { x: 10, y: 10, w: 20, h: 20 }), 100);
  assert.equal(edgeGap({ x: 0, y: 0, w: 10, h: 10 }, { x: 24, y: 0, w: 10, h: 10 }), 14);
  const swing = doorSwingRect({ width: 192, depth: 156, door: { wall: 'S', center: 155, width: 34 } });
  assert.equal(swing.w, 34);
  assert.equal(swing.h, 34);

  const kitchen = getChallenge('warm-modern-kitchen');
  const goodKitchen = selectOption(createChallengeState(kitchen), kitchen, 'island', 'island-waterfall');
  const tightKitchen = selectOption(goodKitchen, kitchen, 'island', 'island-mega-double');
  const goodKLayout = evaluateLayout(resolveDesignState(kitchen, goodKitchen), kitchen);
  const tightKLayout = evaluateLayout(resolveDesignState(kitchen, tightKitchen), kitchen);
  assert.ok(goodKLayout.score > tightKLayout.score);

  const bedroom = getChallenge('tranquil-bedroom');
  const goodBed = selectOption(createChallengeState(bedroom), bedroom, 'bed', 'bed-linen-upholstered');
  const hugeBed = selectOption(goodBed, bedroom, 'bed', 'bed-heavy-sleigh');
  const goodBLayout = evaluateLayout(resolveDesignState(bedroom, goodBed), bedroom);
  const hugeBLayout = evaluateLayout(resolveDesignState(bedroom, hugeBed), bedroom);
  assert.ok(goodBLayout.score > hugeBLayout.score + 15);
});

test('lighting formulas reward warm layered lighting and bright morning walls', () => {
  const bedroom = getChallenge('tranquil-bedroom');
  let warmBed = createChallengeState(bedroom);
  warmBed = selectOption(warmBed, bedroom, 'bedside-lamps', 'bedlamp-ceramic-linen');
  warmBed = selectOption(warmBed, bedroom, 'pendant', 'bedpend-linen-drum');

  let coolBed = selectOption(warmBed, bedroom, 'bedside-lamps', 'bedlamp-cool-clamp');
  coolBed = selectOption(coolBed, bedroom, 'pendant', 'bedpend-cool-track');

  const warmEval = evaluateLighting(resolveDesignState(bedroom, warmBed), bedroom);
  const coolEval = evaluateLighting(resolveDesignState(bedroom, coolBed), bedroom);
  assert.ok(warmEval.score > coolEval.score + 20);
});

test('AI Designers have published designs scored by the real judge with Apprentice < Stylist < Principal', () => {
  assert.equal(AI_DESIGNERS.length, 3);
  for (const challenge of CHALLENGES) {
    const aiRows = evaluateAiDesigners(challenge, scoreRoom);
    assert.deepEqual(
      aiRows.map((r) => r.tier),
      ['Apprentice', 'Stylist', 'Principal']
    );
    const [apprentice, stylist, principal] = aiRows;
    assert.ok(
      apprentice.total < stylist.total && stylist.total < principal.total,
      `${challenge.id}: expected ${apprentice.total} < ${stylist.total} < ${principal.total}`
    );

    // Tier ranking & Studio League ordering
    const lowTier = determineTierRanking(apprentice.total - 5, aiRows);
    assert.equal(lowTier.key, 'rising');
    const midTier = determineTierRanking(stylist.total + 1, aiRows);
    assert.equal(midTier.key, 'stylist');
    const topTier = determineTierRanking(principal.total + 1, aiRows);
    assert.equal(topTier.key, 'principal');

    const league = buildStudioLeague(
      challenge,
      { total: stylist.total + 2, subScores: stylist.subScores, tier: midTier },
      scoreRoom,
      { total: apprentice.total + 1, subScores: apprentice.subScores, tierLabel: 'Apprentice Tier' }
    );
    assert.equal(league.methodology, LEAGUE_METHODOLOGY_NOTE);
    assert.equal(league.rows.length, 5);
    for (let i = 1; i < league.rows.length; i++) {
      assert.ok(league.rows[i - 1].total >= league.rows[i].total);
    }
  }
});
