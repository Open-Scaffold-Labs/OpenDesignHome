// Pure state management and RoomScene builder for Open Design Home Room Challenges.
// Zero DOM, React, or Three.js dependencies — fully testable in plain Node.

import { getFloorFinish, getItemFinish, getWallFinish } from './finishes.mjs';

export const STORAGE_PREFIX = 'odh_';
export const PROGRESS_STORAGE_KEY = `${STORAGE_PREFIX}challenge_progress_v1`;

/**
 * Creates the initial clean state for a challenge using its defaults.
 */
export function createChallengeState(challenge) {
  const slots = {};
  for (const slot of challenge.slots) {
    slots[slot.id] = {
      optionId: slot.defaultOptionId || slot.options[0].id,
      finishId: slot.defaultFinishId || slot.options[0].finishOptions[0],
    };
  }
  return {
    challengeId: challenge.id,
    wallFinishId: challenge.defaultWallFinishId,
    floorFinishId: challenge.defaultFloorFinishId,
    slots,
  };
}

/**
 * Pure update: selects a furniture/fixture option for a slot.
 * Keeps the slot's current finish if compatible with the new option,
 * otherwise switches cleanly to the new option's first finish.
 */
export function selectOption(state, challenge, slotId, optionId) {
  const slot = challenge.slots.find((s) => s.id === slotId);
  if (!slot) return state;
  const option = slot.options.find((o) => o.id === optionId);
  if (!option) return state;
  const current = state.slots?.[slotId] || {};
  const nextFinishId = option.finishOptions.includes(current.finishId)
    ? current.finishId
    : option.finishOptions[0];
  return {
    ...state,
    slots: {
      ...state.slots,
      [slotId]: {
        optionId: option.id,
        finishId: nextFinishId,
      },
    },
  };
}

/**
 * Pure update: selects a finish for either 'wall', 'floor', or a specific slotId.
 */
export function selectFinish(state, challenge, targetId, finishId) {
  if (targetId === 'wall') {
    return { ...state, wallFinishId: finishId };
  }
  if (targetId === 'floor') {
    return { ...state, floorFinishId: finishId };
  }
  const slot = challenge.slots.find((s) => s.id === targetId);
  if (!slot) return state;
  const current = state.slots?.[targetId] || {
    optionId: slot.defaultOptionId || slot.options[0].id,
    finishId: slot.defaultFinishId || slot.options[0].finishOptions[0],
  };
  const option = slot.options.find((o) => o.id === current.optionId) || slot.options[0];
  if (!option.finishOptions.includes(finishId)) return state;
  return {
    ...state,
    slots: {
      ...state.slots,
      [targetId]: {
        optionId: option.id,
        finishId,
      },
    },
  };
}

/**
 * Resolves a challenge state into full item/finish metadata used by both
 * the 3D scene builder and the deterministic judge.
 */
export function resolveDesignState(challenge, state) {
  const safeState = state || createChallengeState(challenge);
  const wallFinish = getWallFinish(safeState.wallFinishId || challenge.defaultWallFinishId);
  const floorFinish = getFloorFinish(safeState.floorFinishId || challenge.defaultFloorFinishId);

  const items = challenge.slots.map((slot) => {
    const pick = safeState.slots?.[slot.id] || {};
    const option = slot.options.find((o) => o.id === pick.optionId) || slot.options[0];
    const finishId = option.finishOptions.includes(pick.finishId)
      ? pick.finishId
      : option.finishOptions[0];
    const finish = getItemFinish(finishId);
    const x = slot.x + (option.xOffset || 0);
    const y = slot.y + (option.yOffset || 0);
    const z = (slot.z || 0) + (option.zOffset || 0);
    const subFootprints = Array.isArray(option.subFootprints)
      ? option.subFootprints.map((fp) => ({
          x: x + fp.x,
          y: y + fp.y,
          w: fp.w,
          d: fp.d,
        }))
      : null;

    return {
      slotId: slot.id,
      slotLabel: slot.label,
      archetype: slot.archetype,
      category: slot.category,
      optionId: option.id,
      optionName: option.name,
      finishId: finish.id,
      finishName: finish.name,
      hex: finish.hex,
      finish,
      x,
      y,
      z,
      w: option.w,
      d: option.d,
      h: option.h,
      seatHeight: option.seatHeight || null,
      subFootprints,
      styleTags: [...new Set([...(option.styleTags || []), ...(finish.styleTags || [])])],
      optionStyleTags: option.styleTags || [],
      finishStyleTags: finish.styleTags || [],
      lightingLayer: option.lightingLayer || null,
      lightingWarmth: option.lightingWarmth || null,
      parts: option.buildParts(finish),
    };
  });

  return {
    challengeId: challenge.id,
    wallFinish,
    floorFinish,
    items,
  };
}

/**
 * Builds a valid @openscaffold/room-3d RoomScene (in inches) reflecting every
 * current furniture option, finish, wall paint, and floor finish in `state`.
 */
export function buildSceneForState(challenge, state) {
  const resolved = resolveDesignState(challenge, state);

  const sceneItems = resolved.items.map((item) => ({
    id: item.slotId,
    name: `${item.optionName} (${item.finishName})`,
    x: item.x,
    y: item.y,
    z: item.z,
    w: item.w,
    d: item.d,
    h: item.h,
    visible: true,
    finishId: item.finishId,
    finishHex: item.hex,
    archetype: item.archetype,
    parts: item.parts.map((part, idx) => ({
      id: `${item.slotId}-part-${idx}`,
      ...part,
      z: (part.z || 0) + item.z,
    })),
  }));

  return {
    id: challenge.id,
    title: challenge.title,
    outline: challenge.outline.map(([px, py]) => [px, py]),
    height: challenge.height,
    walls: challenge.walls.map(([a, b]) => [
      [a[0], a[1]],
      [b[0], b[1]],
    ]),
    wallIds: [...challenge.wallIds],
    wallMeta: { ...challenge.wallMeta },
    openings: challenge.openings.map((o) => ({ ...o })),
    sourceCameras: challenge.sourceCameras ? { ...challenge.sourceCameras } : undefined,
    lights: challenge.lights ? challenge.lights.map((l) => ({ ...l })) : undefined,
    ceiling: true,
    surfaces: {
      wall: {
        id: resolved.wallFinish.id,
        name: resolved.wallFinish.name,
        hex: resolved.wallFinish.hex,
      },
      floor: {
        id: resolved.floorFinish.id,
        name: resolved.floorFinish.name,
        hex: resolved.floorFinish.hex,
        roughness: resolved.floorFinish.roughness ?? 0.72,
      },
    },
    items: sceneItems,
  };
}

/**
 * Pure JSON serialization for localStorage persistence.
 */
export function serializeState(state) {
  return JSON.stringify({
    v: 1,
    challengeId: state.challengeId,
    wallFinishId: state.wallFinishId,
    floorFinishId: state.floorFinishId,
    slots: state.slots,
  });
}

/**
 * Restores and validates a serialized challenge state against the challenge catalog.
 */
export function restoreState(raw, challenge) {
  const base = createChallengeState(challenge);
  if (!raw) return base;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object') return base;
    let next = { ...base };
    if (typeof parsed.wallFinishId === 'string') {
      next = selectFinish(next, challenge, 'wall', parsed.wallFinishId);
    }
    if (typeof parsed.floorFinishId === 'string') {
      next = selectFinish(next, challenge, 'floor', parsed.floorFinishId);
    }
    if (parsed.slots && typeof parsed.slots === 'object') {
      for (const slot of challenge.slots) {
        const entry = parsed.slots[slot.id];
        if (!entry || typeof entry !== 'object') continue;
        if (typeof entry.optionId === 'string') {
          next = selectOption(next, challenge, slot.id, entry.optionId);
        }
        if (typeof entry.finishId === 'string') {
          next = selectFinish(next, challenge, slot.id, entry.finishId);
        }
      }
    }
    return next;
  } catch {
    return base;
  }
}
