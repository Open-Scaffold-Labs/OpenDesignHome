import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CHALLENGES, getChallenge } from './challenges.mjs';
import {
  createChallengeState,
  restoreState,
  selectFinish,
  selectOption,
  serializeState,
} from './state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_SRC = path.resolve(__dirname, '..');

test('state placement, option swap, finish swap, and serialize/restore roundtrip', () => {
  const kitchen = getChallenge('warm-modern-kitchen');
  const s0 = createChallengeState(kitchen);

  const s1 = selectOption(s0, kitchen, 'island', 'island-waterfall');
  assert.notEqual(s1, s0);
  assert.equal(s1.slots.island.optionId, 'island-waterfall');
  assert.equal(s0.slots.island.optionId, kitchen.slots.find((s) => s.id === 'island').defaultOptionId);

  const s2 = selectFinish(s1, kitchen, 'island', 'matte-black');
  assert.equal(s2.slots.island.finishId, 'matte-black');

  const s3 = selectFinish(s2, kitchen, 'wall', 'wall-chalk-white');
  const s4 = selectFinish(s3, kitchen, 'floor', 'floor-honey-oak');
  assert.equal(s4.wallFinishId, 'wall-chalk-white');
  assert.equal(s4.floorFinishId, 'floor-honey-oak');

  const json = serializeState(s4);
  const restored = restoreState(json, kitchen);
  assert.deepEqual(restored, s4);

  // Resilient against malformed or unknown saved values
  const recovered = restoreState('{bad json', kitchen);
  assert.deepEqual(recovered, createChallengeState(kitchen));
});

test('selectOption preserves compatible finish and falls back cleanly when incompatible', () => {
  const living = getChallenge('sunlit-living');
  let st = createChallengeState(living);
  st = selectOption(st, living, 'sofa', 'sofa-nordic-low');
  st = selectFinish(st, living, 'sofa', 'sage');

  // sofa-linen-deep also supports 'sage'
  const stCompatible = selectOption(st, living, 'sofa', 'sofa-linen-deep');
  assert.equal(stCompatible.slots.sofa.finishId, 'sage');

  // sofa-jumbo-sectional does not include 'sage' -> falls back to its first finish
  const stFallback = selectOption(st, living, 'sofa', 'sofa-jumbo-sectional');
  assert.equal(stFallback.slots.sofa.finishId, 'ebony');
});

test('game copy and modules contain zero forbidden monetization or competitor terms', () => {
  const filesToScan = [
    path.join(CLIENT_SRC, 'game/finishes.mjs'),
    path.join(CLIENT_SRC, 'game/challenges.mjs'),
    path.join(CLIENT_SRC, 'game/state.mjs'),
    path.join(CLIENT_SRC, 'game/room3dAdapter.mjs'),
    path.join(CLIENT_SRC, 'game/judge/palette.mjs'),
    path.join(CLIENT_SRC, 'game/judge/layout.mjs'),
    path.join(CLIENT_SRC, 'game/judge/lighting.mjs'),
    path.join(CLIENT_SRC, 'game/judge/designers.mjs'),
    path.join(CLIENT_SRC, 'game/judge/judge.mjs'),
    path.join(CLIENT_SRC, 'pages/RoomChallengeGame.jsx'),
    path.join(CLIENT_SRC, 'components/ChallengeRoomViewer.jsx'),
    path.join(CLIENT_SRC, 'components/ResultsPanel.jsx'),
    path.join(CLIENT_SRC, 'App.jsx'),
  ];

  const forbiddenPatterns = [
    /\bgems?\b/i,
    /\bdiamonds?\b/i,
    /\bcoins?\b/i,
    /\bwagers?\b/i,
    /\bstakes?\b/i,
    /\bpots?\b/i,
    /\bstripe\b/i,
  ];

  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden term ${pattern} found in ${path.relative(CLIENT_SRC, filePath)}`
      );
    }
  }

  // Also ensure every challenge's player-facing text has zero 'pot' word at all
  for (const ch of CHALLENGES) {
    const copy = [
      ch.title,
      ch.subtitle,
      ch.brief.summary,
      ...ch.brief.tips,
      ...ch.slots.flatMap((s) => [s.label, ...s.options.flatMap((o) => [o.name, o.tagline])]),
    ].join(' ');
    assert.equal(/\b(gems|diamonds|coins|wager|stake|pot|stripe)\b/i.test(copy), false);
  }
});
