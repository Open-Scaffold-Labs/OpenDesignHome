import test from 'node:test';
import assert from 'node:assert/strict';

import { deriveSceneDoors, validateRoomScene } from '@openscaffold/room-3d';
import { CHALLENGES, getChallenge } from './challenges.mjs';
import { AI_DESIGNERS } from './judge/designers.mjs';
import { buildSceneForState, createChallengeState, selectFinish, selectOption } from './state.mjs';

test('all 3 handcrafted challenge scenes pass @openscaffold/room-3d validateRoomScene', () => {
  assert.equal(CHALLENGES.length, 3);

  for (const challenge of CHALLENGES) {
    const state = createChallengeState(challenge);
    const scene = buildSceneForState(challenge, state);
    const validation = validateRoomScene(scene);

    assert.equal(
      validation.valid,
      true,
      `${challenge.id} failed validateRoomScene: ${validation.errors.join('; ')}`
    );
    assert.equal(validation.units, 'in');
    assert.ok(validation.bounds.width >= 120 && validation.bounds.depth >= 120);
    assert.ok(validation.bounds.height >= 96);

    // Every challenge must have at least 1 animated door and 1 window
    const doors = deriveSceneDoors(scene);
    assert.ok(doors.length >= 1, `${challenge.id} should have at least one door`);
    const windows = (scene.openings || []).filter((o) => /window/.test(o.kind || ''));
    assert.ok(windows.length >= 1, `${challenge.id} should have at least one window`);

    // 5-8 named slots, each with 3-5 equal-access options
    assert.ok(
      challenge.slots.length >= 5 && challenge.slots.length <= 8,
      `${challenge.id} slot count ${challenge.slots.length} outside 5..8`
    );
    for (const slot of challenge.slots) {
      assert.ok(
        slot.options.length >= 3 && slot.options.length <= 5,
        `${challenge.id}.${slot.id} option count ${slot.options.length} outside 3..5`
      );
    }
  }
});

test('all AI Designer published designs produce valid @openscaffold/room-3d scenes', () => {
  for (const challenge of CHALLENGES) {
    for (const designer of AI_DESIGNERS) {
      const design = designer.designs[challenge.id];
      assert.ok(design, `Missing ${designer.id} design for ${challenge.id}`);
      const scene = buildSceneForState(challenge, design);
      const validation = validateRoomScene(scene);
      assert.equal(
        validation.valid,
        true,
        `${designer.id} on ${challenge.id} failed validation: ${validation.errors.join('; ')}`
      );
    }
  }
});

test('buildSceneForState updates surfaces and item parts immediately when player swaps selections', () => {
  const living = getChallenge('sunlit-living');
  const initial = createChallengeState(living);
  const initialScene = buildSceneForState(living, initial);

  let updated = selectFinish(initial, living, 'wall', 'wall-sage-mist');
  updated = selectFinish(updated, living, 'floor', 'floor-light-oak');
  updated = selectOption(updated, living, 'sofa', 'sofa-nordic-low');
  updated = selectFinish(updated, living, 'sofa', 'sage');

  const updatedScene = buildSceneForState(living, updated);
  assert.equal(validateRoomScene(updatedScene).valid, true);
  assert.notEqual(updatedScene.surfaces.wall.hex, initialScene.surfaces.wall.hex);
  assert.equal(updatedScene.surfaces.wall.id, 'wall-sage-mist');
  assert.equal(updatedScene.surfaces.floor.id, 'floor-light-oak');

  const sofaItem = updatedScene.items.find((i) => i.id === 'sofa');
  assert.ok(sofaItem);
  assert.equal(sofaItem.finishId, 'sage');
  assert.ok(sofaItem.name.includes('Oslo Low-Profile Sofa'));
  assert.ok(sofaItem.parts.some((p) => p.color === '#8ea189'));
});
