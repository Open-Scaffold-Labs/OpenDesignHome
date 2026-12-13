// Layout, Flow, Scale & Standards Formulas — pure deterministic geometry checks.
// Ported from Open-Scaffold-Labs/open-design-studio (src/lib/judge2.js,
// src/lib/composition.js). Operates in inches over room outline, doors, and
// furniture bounding boxes. Zero DOM, React, Three.js, or randomness.

import { clamp, round1 } from './palette.mjs';

const WALL_MOUNTED_ARCHETYPES = new Set([
  'pendant',
  'chandelier',
  'sconce',
  'wall-art',
  'mirror',
  'curtains',
  'wall-cabinet',
  'range-hood',
]);

const SEATING_ARCHETYPES = new Set(['sofa', 'sectional', 'armchair', 'loveseat', 'chair']);
const GOLDEN_POINTS = [0.382, 0.618];

export function isFloorItem(item) {
  return !WALL_MOUNTED_ARCHETYPES.has(item.archetype) && item.archetype !== 'rug';
}

export function itemBox(item) {
  return {
    x: item.x,
    y: item.y,
    w: item.w,
    h: item.d,
    cx: item.x + item.w / 2,
    cy: item.y + item.d / 2,
    area: item.w * item.d,
  };
}

export function itemFootprintBoxes(item) {
  if (Array.isArray(item.subFootprints) && item.subFootprints.length > 0) {
    return item.subFootprints.map((fp) => ({
      x: fp.x,
      y: fp.y,
      w: fp.w,
      h: fp.d,
      cx: fp.x + fp.w / 2,
      cy: fp.y + fp.d / 2,
      area: fp.w * fp.d,
    }));
  }
  return [itemBox(item)];
}

export function rectOverlapArea(a, b) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

export function edgeGap(a, b) {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  if (gx < 0 && gy < 0) return Math.max(gx, gy); // negative indicates overlap
  if (gx >= 0 && gy >= 0) return Math.hypot(gx, gy);
  return Math.max(gx, gy);
}

export function doorSwingRect(room) {
  const door = room?.door;
  if (!door) return null;
  const width = door.width || 36;
  const half = width / 2;
  const depth = width;
  if (door.wall === 'S') return { x: door.center - half, y: room.depth - depth, w: width, h: depth };
  if (door.wall === 'N') return { x: door.center - half, y: 0, w: width, h: depth };
  if (door.wall === 'W') return { x: 0, y: door.center - half, w: depth, h: width };
  return { x: room.width - depth, y: door.center - half, w: depth, h: width };
}

/**
 * Evaluates spatial layout, door clearance, collisions, furniture scale density,
 * room-specific ergonomic clearances (sofa-coffee-table, island work aisle, bed clearance),
 * and golden-section / visual balance.
 */
export function evaluateLayout(resolvedDesign, challenge) {
  const room = {
    width: challenge.roomWidth,
    depth: challenge.roomDepth,
    type: challenge.brief?.roomType || 'living',
    door: challenge.brief?.door || null,
  };
  const floorArea = Math.max(1, room.width * room.depth);

  const allItems = (resolvedDesign.items || []).map((it) => {
    const boxes = itemFootprintBoxes(it);
    const totalArea = boxes.reduce((sum, b) => sum + b.area, 0);
    return { ...it, box: itemBox(it), boxes, footprintArea: totalArea };
  });
  const floorItems = allItems.filter(isFloorItem);

  if (!floorItems.length) {
    return {
      score: 12,
      why: 'No floor furniture placed yet.',
      metrics: { density: 0, collisionSqFt: 0, doorBlockedSqFt: 0, violations: 0 },
      praise: [],
      fixes: ['Add anchor furniture pieces to establish room flow and proportion.'],
    };
  }

  const praise = [];
  const fixes = [];

  // 1. Base flow & collision audit (ported from judge2.js scoreFlow)
  let score = 84;
  let collisionSqIn = 0;
  let worstCollision = null;
  for (let i = 0; i < floorItems.length; i++) {
    for (let j = i + 1; j < floorItems.length; j++) {
      // Allow stools tucked slightly under an island overhang, or table lamps sitting on nightstands
      const a = floorItems[i];
      const b = floorItems[j];
      const pair = new Set([a.archetype, b.archetype]);
      if (pair.has('table-lamp') && pair.has('nightstand')) continue;
      if (pair.has('stool') && pair.has('island')) continue;
      if (pair.has('decor') && (pair.has('coffee-table') || pair.has('island') || pair.has('dresser'))) continue;

      let area = 0;
      for (const ba of a.boxes) {
        for (const bb of b.boxes) {
          area += rectOverlapArea(ba, bb);
        }
      }
      if (area > 16) {
        collisionSqIn += area;
        if (!worstCollision || area > worstCollision.area) {
          worstCollision = { a, b, area };
        }
      }
    }
  }
  const collisionSqFt = collisionSqIn / 144;
  if (collisionSqFt > 0) {
    score -= Math.min(34, collisionSqFt * 6);
    fixes.push(
      `${worstCollision.a.optionName} crowds ${worstCollision.b.optionName} — try a slimmer silhouette so circulation stays open.`
    );
  }

  // 2. Door swing clearance (ported from judge2.js doorClearRect)
  const doorRect = doorSwingRect(room);
  let doorBlockedSqIn = 0;
  let doorBlocker = null;
  if (doorRect) {
    for (const it of floorItems) {
      const blocked = it.boxes.reduce((sum, b) => sum + rectOverlapArea(b, doorRect), 0);
      if (blocked > 16) {
        doorBlockedSqIn += blocked;
        if (!doorBlocker || blocked > doorBlocker.blocked) {
          doorBlocker = { item: it, blocked };
        }
      }
    }
  }
  const doorBlockedSqFt = doorBlockedSqIn / 144;
  if (doorBlockedSqFt > 0) {
    score -= Math.min(24, doorBlockedSqFt * 9);
    fixes.push(
      `${doorBlocker.item.optionName} intrudes into the entry door swing — choose a more compact piece to keep the entrance clear.`
    );
  } else if (doorRect) {
    praise.push('Entry door swing stays completely unobstructed for an easy arrival.');
  }

  // 3. Scale & floor coverage density (ported from judge2.js scoreScale + composition.js figure/ground)
  const occupiedSqIn = floorItems.reduce((sum, it) => sum + it.footprintArea, 0);
  const density = occupiedSqIn / floorArea;
  const idealDensity = room.type === 'kitchen' ? 0.34 : room.type === 'bedroom' ? 0.28 : 0.25;
  const densityDiff = Math.abs(density - idealDensity);
  if (densityDiff <= 0.06) {
    score += 7;
    praise.push(
      `Balanced floor coverage (${Math.round(density * 100)}% occupied) leaves comfortable negative space to breathe.`
    );
  } else if (density > idealDensity + 0.1) {
    const pen = Math.min(18, (density - idealDensity - 0.06) * 110);
    score -= pen;
    fixes.push(
      `Floor coverage runs heavy (${Math.round(density * 100)}%) — swap an oversized piece for a lighter footprint so the room can breathe.`
    );
  } else if (density < idealDensity - 0.09) {
    const pen = Math.min(12, (idealDensity - 0.06 - density) * 90);
    score -= pen;
    fixes.push(
      `The room feels slightly sparse (${Math.round(density * 100)}% coverage) — a more substantial anchor piece will ground the layout.`
    );
  }

  // 4. Professional ergonomic standards (ported from judge2.js STANDARDS)
  let standardViolations = 0;

  // Living room: sofa-to-coffee-table reach (14-22") & height match & rug anchor
  const sofa = allItems.find((i) => i.archetype === 'sofa' || i.archetype === 'sectional');
  const coffee = allItems.find((i) => i.archetype === 'coffee-table');
  const rug = allItems.find((i) => i.archetype === 'rug');
  if (sofa && coffee) {
    const gap = edgeGap(sofa.box, coffee.box);
    if (gap < 10) {
      standardViolations += 1;
      score -= 8;
      fixes.push(
        `Only ${Math.max(0, Math.round(gap))}" between ${sofa.optionName} and ${coffee.optionName} — pros keep 14–18" of legroom.`
      );
    } else if (gap > 28) {
      standardViolations += 1;
      score -= 5;
      fixes.push(
        `${coffee.optionName} sits ${Math.round(gap)}" from ${sofa.optionName} — a wider coffee table brings drinks within reach.`
      );
    } else {
      score += 4;
    }

    const seatH = sofa.seatHeight || 17;
    const heightDiff = Math.abs((coffee.h || 16) - seatH);
    if (heightDiff > 4) {
      standardViolations += 1;
      score -= 4;
      fixes.push(
        `${coffee.optionName} (${coffee.h}" high) sits off the ${sofa.optionName} seat line (${seatH}") — keep within 2–3".`
      );
    }
  }

  if (rug && sofa) {
    const rugOverlap = rectOverlapArea(rug.box, sofa.box);
    if (rugOverlap >= sofa.w * 4) {
      score += 4;
      praise.push(`${rug.optionName} properly anchors the front of ${sofa.optionName}.`);
    } else {
      standardViolations += 1;
      score -= 6;
      fixes.push(
        `${rug.optionName} is too small to tuck under the front legs of ${sofa.optionName} — size up the rug to unify the seating zone.`
      );
    }
  }

  // Kitchen: NKBA 42" work aisle around island (36" minimum before penalty)
  const island = allItems.find((i) => i.archetype === 'island');
  const counters = allItems.filter((i) =>
    ['base-cabinet', 'kitchen-sink', 'range', 'fridge'].includes(i.archetype)
  );
  if (island && counters.length) {
    let minAisle = Infinity;
    for (const c of counters) {
      const gap = edgeGap(island.box, c.box);
      if (gap < minAisle) minAisle = gap;
    }
    if (minAisle < 36) {
      standardViolations += 1;
      score -= 10;
      fixes.push(
        `${Math.max(0, Math.round(minAisle))}" work aisle around ${island.optionName} is tighter than the 42" kitchen standard — try a narrower island.`
      );
    } else if (minAisle >= 40) {
      score += 6;
      praise.push(
        `Generous ${Math.round(minAisle)}" kitchen work aisle around ${island.optionName} meets NKBA circulation standards.`
      );
    }
  }

  // Bedroom: bed side clearance >= 24" & nightstand near mattress height (~24")
  const bed = allItems.find((i) => i.archetype === 'bed');
  const nightstands = allItems.filter((i) => i.archetype === 'nightstand');
  if (bed) {
    const leftClear = bed.box.x;
    const rightClear = room.width - (bed.box.x + bed.box.w);
    if (Math.min(leftClear, rightClear) >= 24) {
      score += 5;
      praise.push(
        `${bed.optionName} keeps generous walking clearance (${Math.round(Math.min(leftClear, rightClear))}"+) on both sides.`
      );
    } else if (leftClear < 20 && rightClear < 20) {
      standardViolations += 1;
      score -= 8;
      fixes.push(`${bed.optionName} leaves under 24" along the sides — a trimmer bed frame opens circulation.`);
    }
    if (nightstands.length) {
      const diff = Math.abs((nightstands[0].h || 24) - 24);
      if (diff > 5) {
        standardViolations += 1;
        score -= 4;
        fixes.push(
          `${nightstands[0].optionName} (${nightstands[0].h}" tall) sits noticeably off mattress height (~24").`
        );
      } else {
        score += 3;
      }
    }
  }

  // 5. Visual weight balance & golden-section focal placement (composition.js)
  let totalWeight = 0;
  let wx = 0;
  let wy = 0;
  for (const it of floorItems) {
    const w = it.box.area;
    wx += it.box.cx * w;
    wy += it.box.cy * w;
    totalWeight += w;
  }
  const centroidX = wx / totalWeight;
  const centroidY = wy / totalWeight;
  const normOff = Math.hypot((centroidX - room.width / 2) / room.width, (centroidY - room.depth / 2) / room.depth);
  if (normOff <= 0.16) {
    score += 4;
  } else if (normOff > 0.28) {
    score -= 6;
    fixes.push('Visual weight pulls heavily to one side of the room — balance with an opposite accent piece.');
  }

  const anchor =
    bed ||
    island ||
    floorItems.find((i) => SEATING_ARCHETYPES.has(i.archetype));
  if (anchor) {
    const fx = anchor.box.cx / room.width;
    const fy = anchor.box.cy / room.depth;
    if (GOLDEN_POINTS.some((g) => Math.abs(fx - g) <= 0.09 || Math.abs(fy - g) <= 0.09)) {
      score += 3;
    }
  }

  const finalScore = round1(clamp(score, 0, 100));
  const why = `${Math.round(density * 100)}% floor coverage (ideal ~${Math.round(idealDensity * 100)}%) · ${
    collisionSqFt > 0 ? `${round1(collisionSqFt)} sq ft overlap` : 'zero collisions'
  } · ${doorBlockedSqFt > 0 ? 'door swing clipped' : 'clear door swing'} · ${
    standardViolations === 0 ? 'all clearance checks pass' : `${standardViolations} clearance flag${standardViolations > 1 ? 's' : ''}`
  }.`;

  return {
    score: finalScore,
    why,
    metrics: {
      density: round1(density * 100),
      idealDensity: Math.round(idealDensity * 100),
      collisionSqFt: round1(collisionSqFt),
      doorBlockedSqFt: round1(doorBlockedSqFt),
      violations: standardViolations,
    },
    praise,
    fixes,
  };
}
