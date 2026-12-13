// Three handcrafted 3D Room Challenges for Open Design Home.
// All dimensions and coordinates are in inches (RoomScene contract for @openscaffold/room-3d).
// Every furniture option and finish is free and equally available to all players.

function buildRectWalls(w, d) {
  return {
    outline: [
      [0, 0],
      [w, 0],
      [w, d],
      [0, d],
    ],
    walls: [
      [
        [0, 0],
        [w, 0],
      ],
      [
        [w, 0],
        [w, d],
      ],
      [
        [0, d],
        [w, d],
      ],
      [
        [0, 0],
        [0, d],
      ],
    ],
    wallIds: ['north', 'east', 'south', 'west'],
    wallMeta: {
      north: { thickness: 6, cutaway: true, materialRole: 'wall' },
      east: { thickness: 6, cutaway: true, materialRole: 'wall' },
      south: { thickness: 6, cutaway: true, materialRole: 'wall' },
      west: { thickness: 6, cutaway: true, materialRole: 'wall' },
    },
  };
}

// ---------- Reusable 3D part builders (local inches inside each RoomItem) ----------

function sofaParts(w, d, h, seatH, finish, { tufted = false, sectional = false, woodLegs = '#c7a471' } = {}) {
  const parts = [
    // Tapered legs
    { kind: 'leg', x: 3, y: 3, z: 0, w: 2.5, d: 2.5, h: 5, color: woodLegs, materialRole: 'wood' },
    { kind: 'leg', x: w - 5.5, y: 3, z: 0, w: 2.5, d: 2.5, h: 5, color: woodLegs, materialRole: 'wood' },
    { kind: 'leg', x: 3, y: d - 5.5, z: 0, w: 2.5, d: 2.5, h: 5, color: woodLegs, materialRole: 'wood' },
    { kind: 'leg', x: w - 5.5, y: d - 5.5, z: 0, w: 2.5, d: 2.5, h: 5, color: woodLegs, materialRole: 'wood' },
    // Base deck
    { kind: 'base', x: 1, y: 1, z: 5, w: w - 2, d: sectional ? 36 : d - 2, h: seatH - 10, color: finish.accentHex, materialRole: 'upholstery' },
    // Backrest
    { kind: 'back', x: 1, y: 1, z: seatH - 5, w: w - 2, d: 8, h: h - (seatH - 5), color: finish.hex, materialRole: 'upholstery' },
    // Left & right arms
    { kind: 'arm', x: 0, y: 1, z: 5, w: 7, d: sectional ? 36 : d - 2, h: seatH + 5, color: finish.hex, materialRole: 'upholstery' },
    { kind: 'arm', x: w - 7, y: 1, z: 5, w: 7, d: sectional ? d - 2 : d - 2, h: seatH + 5, color: finish.hex, materialRole: 'upholstery' },
  ];

  // Seat cushions (3 crisp cushions)
  const innerW = w - 16;
  const count = tufted ? 2 : 3;
  const cw = innerW / count;
  for (let i = 0; i < count; i++) {
    parts.push({
      kind: 'cushion',
      x: 8 + i * cw + 0.5,
      y: 9,
      z: seatH - 5,
      w: cw - 1,
      d: (sectional ? 36 : d) - 10,
      h: 6,
      color: finish.hex,
      materialRole: 'upholstery',
    });
    // Back pillow
    parts.push({
      kind: 'pillow',
      x: 9 + i * cw + 1,
      y: 8.5,
      z: seatH + 1,
      w: cw - 2,
      d: 5.5,
      h: Math.max(8, h - seatH - 2),
      color: i === 1 ? '#f3eee4' : finish.hex,
      materialRole: 'upholstery',
    });
  }

  if (sectional) {
    // Deep chaise return on the right side
    parts.push({
      kind: 'chaise',
      x: w - 42,
      y: 35,
      z: 5,
      w: 40,
      d: d - 36,
      h: seatH - 4,
      color: finish.hex,
      materialRole: 'upholstery',
    });
  }
  return parts;
}

function tableParts(w, d, h, finish, { slatted = false, plinth = false, trunk = false } = {}) {
  if (plinth) {
    return [
      { kind: 'plinth', x: 4, y: 4, z: 0, w: w - 8, d: d - 8, h: h - 2, color: finish.accentHex, materialRole: 'stone' },
      { kind: 'top', x: 0, y: 0, z: h - 2, w, d, h: 2, color: finish.hex, materialRole: 'stone' },
    ];
  }
  if (trunk) {
    return [
      { kind: 'body', x: 0, y: 0, z: 1, w, d, h: h - 1, color: finish.hex, materialRole: 'wood' },
      { kind: 'strap', x: 8, y: 0, z: 1, w: 3, d: d + 0.4, h: h - 1, color: '#3b332c', materialRole: 'metal' },
      { kind: 'strap', x: w - 11, y: 0, z: 1, w: 3, d: d + 0.4, h: h - 1, color: '#3b332c', materialRole: 'metal' },
    ];
  }
  const parts = [
    { kind: 'leg', x: 4, y: 4, z: 0, w: 2.5, d: 2.5, h: h - 2, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: w - 6.5, y: 4, z: 0, w: 2.5, d: 2.5, h: h - 2, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: 4, y: d - 6.5, z: 0, w: 2.5, d: 2.5, h: h - 2, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: w - 6.5, y: d - 6.5, z: 0, w: 2.5, d: 2.5, h: h - 2, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'top', x: 0, y: 0, z: h - 2, w, d, h: 2, color: finish.hex, materialRole: 'wood' },
  ];
  if (slatted) {
    parts.push({ kind: 'shelf', x: 5, y: 5, z: 5, w: w - 10, d: d - 10, h: 1.5, color: finish.accentHex, materialRole: 'wood' });
  }
  // Small styled tray & ceramic book accent
  parts.push({ kind: 'decor', x: w * 0.25, y: d * 0.3, z: h, w: 12, d: 8, h: 1.4, color: '#f2ece1', materialRole: 'ceramic' });
  parts.push({ kind: 'decor', x: w * 0.58, y: d * 0.36, z: h, w: 6, d: 6, h: 4.5, color: '#8da088', materialRole: 'ceramic' });
  return parts;
}

function chairParts(w, d, h, finish, { barrel = false, bulky = false } = {}) {
  if (barrel) {
    return [
      { kind: 'base', x: 4, y: 4, z: 0, w: w - 8, d: d - 8, h: 4, color: '#b7976b', materialRole: 'wood' },
      { kind: 'seat', x: 2, y: 3, z: 4, w: w - 4, d: d - 5, h: 13, color: finish.hex, materialRole: 'upholstery' },
      { kind: 'back', x: 1, y: 1, z: 14, w: w - 2, d: 7, h: h - 14, color: finish.hex, materialRole: 'upholstery' },
      { kind: 'arm', x: 1, y: 3, z: 14, w: 5.5, d: d - 10, h: 10, color: finish.accentHex, materialRole: 'upholstery' },
      { kind: 'arm', x: w - 6.5, y: 3, z: 14, w: 5.5, d: d - 10, h: 10, color: finish.accentHex, materialRole: 'upholstery' },
    ];
  }
  const legColor = bulky ? finish.accentHex : '#bfa074';
  return [
    { kind: 'leg', x: 2, y: 2, z: 0, w: 2.2, d: 2.2, h: 13, color: legColor, materialRole: 'wood' },
    { kind: 'leg', x: w - 4.2, y: 2, z: 0, w: 2.2, d: 2.2, h: 13, color: legColor, materialRole: 'wood' },
    { kind: 'leg', x: 2, y: d - 4.2, z: 0, w: 2.2, d: 2.2, h: 13, color: legColor, materialRole: 'wood' },
    { kind: 'leg', x: w - 4.2, y: d - 4.2, z: 0, w: 2.2, d: 2.2, h: 13, color: legColor, materialRole: 'wood' },
    { kind: 'seat', x: 2, y: 3, z: 12, w: w - 4, d: d - 5, h: bulky ? 9 : 4.5, color: finish.hex, materialRole: 'upholstery' },
    { kind: 'back', x: 2, y: 1, z: 16, w: w - 4, d: bulky ? 8 : 4.5, h: h - 16, color: finish.hex, materialRole: 'upholstery' },
    { kind: 'arm', x: 1, y: 2, z: 16, w: bulky ? 6 : 3, d: d - 6, h: 7, color: legColor, materialRole: 'wood' },
    { kind: 'arm', x: w - (bulky ? 7 : 4), y: 2, z: 16, w: bulky ? 6 : 3, d: d - 6, h: 7, color: legColor, materialRole: 'wood' },
  ];
}

function rugParts(w, d, h, finish, { banded = false } = {}) {
  const parts = [
    { kind: 'rug', x: 0, y: 0, z: 0, w, d, h, color: finish.hex, materialRole: 'rug' },
    { kind: 'rug-border', x: 4, y: 4, z: h * 0.55, w: w - 8, d: d - 8, h: h * 0.55, color: finish.accentHex, materialRole: 'rug' },
  ];
  if (banded) {
    parts.push({ kind: 'rug-band', x: 8, y: d * 0.42, z: h * 0.7, w: w - 16, d: d * 0.16, h: h * 0.45, color: '#f4efe6', materialRole: 'rug' });
  }
  return parts;
}

function floorLampParts(w, d, h, finish, { lantern = false, tripod = false, cool = false } = {}) {
  const shadeColor = cool ? '#e5eef5' : '#f8f0df';
  if (lantern) {
    return [
      { kind: 'base', x: 2, y: 2, z: 0, w: w - 4, d: d - 4, h: 3, color: finish.hex, materialRole: 'wood' },
      { kind: 'light', x: 1.5, y: 1.5, z: 3, w: w - 3, d: d - 3, h: h - 5, color: shadeColor, materialRole: 'lamp-shade' },
    ];
  }
  const parts = [
    { kind: 'base', x: 2, y: 2, z: 0, w: w - 4, d: d - 4, h: 2, color: finish.hex, materialRole: 'metal' },
    { kind: 'pole', x: w / 2 - 1, y: d / 2 - 1, z: 2, w: 2, d: 2, h: h - 14, color: finish.hex, materialRole: 'metal' },
    { kind: 'light', x: 1, y: 1, z: h - 14, w: w - 2, d: d - 2, h: 13, color: shadeColor, materialRole: 'lamp-shade' },
  ];
  if (tripod) {
    parts.push({ kind: 'leg', x: 2, y: d / 2 - 1, z: 0, w: 1.8, d: 1.8, h: h - 14, color: finish.accentHex, materialRole: 'wood' });
    parts.push({ kind: 'leg', x: w - 3.8, y: d / 2 - 1, z: 0, w: 1.8, d: 1.8, h: h - 14, color: finish.accentHex, materialRole: 'wood' });
  }
  return parts;
}

function artParts(w, d, h, finish, { triptych = false, mirror = false } = {}) {
  const frameColor = finish.hex;
  if (triptych) {
    const pw = (w - 6) / 3;
    return [0, 1, 2].flatMap((i) => [
      { kind: 'frame', x: i * (pw + 3), y: 0, z: 0, w: pw, d, h, color: frameColor, materialRole: 'wood' },
      { kind: 'canvas', x: i * (pw + 3) + 1.5, y: 0.4, z: 1.5, w: pw - 3, d: d * 0.7, h: h - 3, color: '#f3efe6', materialRole: 'art' },
      { kind: 'motif', x: i * (pw + 3) + 4, y: 0.9, z: 5, w: pw - 8, d: d * 0.5, h: h - 10, color: '#8ca086', materialRole: 'art' },
    ]);
  }
  if (mirror) {
    return [
      { kind: 'frame', x: 0, y: 0, z: 0, w, d, h, color: frameColor, materialRole: 'wood' },
      { kind: 'mirror', x: 2, y: 0.5, z: 2, w: w - 4, d: d * 0.7, h: h - 4, color: '#d7e3e8', materialRole: 'glass' },
    ];
  }
  return [
    { kind: 'frame', x: 0, y: 0, z: 0, w, d, h, color: frameColor, materialRole: 'wood' },
    { kind: 'canvas', x: 2, y: 0.4, z: 2, w: w - 4, d: d * 0.7, h: h - 4, color: '#f2ece1', materialRole: 'art' },
    { kind: 'motif', x: 6, y: 0.9, z: 6, w: w - 12, d: d * 0.5, h: h - 12, color: finish.accentHex, materialRole: 'art' },
  ];
}

function plantParts(w, d, h, finish, { tallTree = true, dried = false } = {}) {
  const planterH = Math.min(16, h * 0.3);
  const foliageColor = dried ? '#d5c29d' : '#6f8b67';
  const foliageAccent = dried ? '#c3ab82' : '#55724f';
  const parts = [
    { kind: 'planter', x: w * 0.22, y: d * 0.22, z: 0, w: w * 0.56, d: d * 0.56, h: planterH, color: finish.hex, materialRole: 'ceramic' },
  ];
  if (tallTree) {
    parts.push({ kind: 'trunk', x: w * 0.45, y: d * 0.45, z: planterH, w: w * 0.1, d: d * 0.1, h: h * 0.42, color: '#7a5e44', materialRole: 'wood' });
    parts.push({ kind: 'foliage', x: w * 0.12, y: d * 0.12, z: planterH + h * 0.28, w: w * 0.76, d: d * 0.76, h: h * 0.34, color: foliageColor, materialRole: 'foliage' });
    parts.push({ kind: 'foliage', x: w * 0.22, y: d * 0.22, z: planterH + h * 0.5, w: w * 0.56, d: d * 0.56, h: h * 0.2, color: foliageAccent, materialRole: 'foliage' });
  } else {
    parts.push({ kind: 'foliage', x: w * 0.24, y: d * 0.24, z: planterH, w: w * 0.52, d: d * 0.52, h: h - planterH, color: foliageColor, materialRole: 'foliage' });
  }
  return parts;
}

function kitchenPerimeterParts(w, d, h, finish) {
  const counterHex = '#f1ede6';
  const darkApp = '#2b2e33';
  const brassFaucet = '#c5a059';
  return [
    // Main base cabinetry run
    { kind: 'cabinet', x: 0, y: 0, z: 0, w: w - 38, d: d - 1, h: h - 1.5, color: finish.hex, materialRole: 'wood' },
    // Continuous warm white stone countertop
    { kind: 'counter', x: 0, y: 0, z: h - 1.5, w: w - 38, d, h: 1.5, color: counterHex, materialRole: 'stone' },
    // Range / cooktop zone (left)
    { kind: 'range', x: 20, y: 0.5, z: 0, w: 34, d: d + 1, h: h + 0.5, color: darkApp, materialRole: 'metal' },
    // Range hood above
    { kind: 'hood', x: 20, y: 0, z: 64, w: 34, d: 18, h: 28, color: finish.accentHex, materialRole: 'metal' },
    // Sink basin + brass faucet under North window
    { kind: 'sink', x: 76, y: 4, z: h - 1, w: 32, d: 18, h: 1.5, color: '#d8d4cd', materialRole: 'metal' },
    { kind: 'faucet', x: 91, y: 2, z: h, w: 2, d: 5, h: 11, color: brassFaucet, materialRole: 'metal' },
    // Tall built-in refrigerator on right
    { kind: 'fridge', x: w - 36, y: 0, z: 0, w: 36, d: d + 2, h: 84, color: finish.hex, materialRole: 'wood' },
    // Upper wall cabinet right of window
    { kind: 'upper-cab', x: 118, y: 0, z: 56, w: 20, d: 13, h: 32, color: finish.hex, materialRole: 'wood' },
  ];
}

function kitchenIslandParts(w, d, h, finish, { waterfall = true } = {}) {
  const counterHex = '#f3efe8';
  const parts = [
    { kind: 'island-base', x: 2, y: 2, z: 0, w: w - 4, d: d - 10, h: h - 2, color: finish.hex, materialRole: 'wood' },
    { kind: 'island-top', x: 0, y: 0, z: h - 2, w, d, h: 2, color: counterHex, materialRole: 'stone' },
  ];
  if (waterfall) {
    parts.push({ kind: 'waterfall', x: 0, y: 0, z: 0, w: 2, d, h: h - 2, color: counterHex, materialRole: 'stone' });
    parts.push({ kind: 'waterfall', x: w - 2, y: 0, z: 0, w: 2, d, h: h - 2, color: counterHex, materialRole: 'stone' });
  }
  // Ceramic fruit bowl on island
  parts.push({ kind: 'decor', x: w * 0.42, y: d * 0.35, z: h, w: 12, d: 12, h: 4, color: '#c4b59f', materialRole: 'ceramic' });
  return parts;
}

function stoolsSetParts(w, d, h, finish, { hasBack = false } = {}) {
  const parts = [];
  const count = 3;
  const spacing = w / count;
  for (let i = 0; i < count; i++) {
    const sx = i * spacing + 3;
    const sw = 16;
    parts.push({ kind: 'leg', x: sx + 1, y: 2, z: 0, w: 2, d: 2, h: 25, color: '#26282b', materialRole: 'metal' });
    parts.push({ kind: 'leg', x: sx + sw - 3, y: 2, z: 0, w: 2, d: 2, h: 25, color: '#26282b', materialRole: 'metal' });
    parts.push({ kind: 'leg', x: sx + 1, y: d - 4, z: 0, w: 2, d: 2, h: 25, color: '#26282b', materialRole: 'metal' });
    parts.push({ kind: 'leg', x: sx + sw - 3, y: d - 4, z: 0, w: 2, d: 2, h: 25, color: '#26282b', materialRole: 'metal' });
    parts.push({ kind: 'seat', x: sx, y: 1, z: 25, w: sw, d: d - 2, h: 2.5, color: finish.hex, materialRole: 'upholstery' });
    if (hasBack) {
      parts.push({ kind: 'back', x: sx, y: d - 4, z: 27, w: sw, d: 3, h: Math.max(4, h - 27), color: finish.hex, materialRole: 'upholstery' });
    }
  }
  return parts;
}

function pendantTrioParts(w, d, h, finish, { linear = false, cool = false } = {}) {
  const glowColor = cool ? '#e6eff7' : '#ffdfaa';
  if (linear) {
    return [
      { kind: 'rod', x: w * 0.2, y: d / 2 - 0.5, z: 8, w: 1, d: 1, h: h - 8, color: finish.hex, materialRole: 'metal' },
      { kind: 'rod', x: w * 0.8, y: d / 2 - 0.5, z: 8, w: 1, d: 1, h: h - 8, color: finish.hex, materialRole: 'metal' },
      { kind: 'bar', x: 2, y: 1, z: 4, w: w - 4, d: d - 2, h: 4, color: finish.hex, materialRole: 'metal' },
      { kind: 'light', x: 4, y: 2, z: 2, w: w - 8, d: d - 4, h: 2.5, color: glowColor, materialRole: 'lamp-shade' },
    ];
  }
  return [0.16, 0.5, 0.84].flatMap((frac) => {
    const cx = w * frac;
    return [
      { kind: 'cord', x: cx - 0.5, y: d / 2 - 0.5, z: 10, w: 1, d: 1, h: h - 10, color: '#2b2d30', materialRole: 'metal' },
      { kind: 'shade', x: cx - 5.5, y: 0.5, z: 3, w: 11, d: d - 1, h: 7, color: finish.hex, materialRole: 'metal' },
      { kind: 'light', x: cx - 4, y: 2, z: 1, w: 8, d: d - 4, h: 3, color: glowColor, materialRole: 'lamp-shade' },
    ];
  });
}

function bedParts(w, d, h, finish, { canopy = false, slatted = false } = {}) {
  const mattressHex = '#f5f1e9';
  const duvetHex = finish.hex;
  const woodBase = '#cdb492';
  const parts = [
    // Platform frame
    { kind: 'frame', x: 0, y: 2, z: 0, w, d: d - 2, h: 12, color: slatted ? finish.hex : woodBase, materialRole: 'wood' },
    // Headboard
    { kind: 'headboard', x: 0, y: 0, z: 6, w, d: 5, h: Math.min(46, h - 6), color: finish.accentHex, materialRole: slatted ? 'wood' : 'upholstery' },
    // Mattress
    { kind: 'mattress', x: 2, y: 5, z: 12, w: w - 4, d: d - 8, h: 11, color: mattressHex, materialRole: 'upholstery' },
    // Folded duvet / throw blanket over lower 60%
    { kind: 'duvet', x: 1.5, y: d * 0.34, z: 13, w: w - 3, d: d * 0.62, h: 11.5, color: duvetHex, materialRole: 'upholstery' },
    // Pillows
    { kind: 'pillow', x: 6, y: 7, z: 23, w: (w - 16) / 2, d: 15, h: 7, color: '#f6f3ec', materialRole: 'upholstery' },
    { kind: 'pillow', x: 10 + (w - 16) / 2, y: 7, z: 23, w: (w - 16) / 2, d: 15, h: 7, color: '#f6f3ec', materialRole: 'upholstery' },
    // Accent lumbar pillow
    { kind: 'pillow', x: w * 0.25, y: 18, z: 23, w: w * 0.5, d: 8, h: 6, color: finish.accentHex, materialRole: 'upholstery' },
  ];
  if (canopy) {
    parts.push(
      { kind: 'post', x: 0, y: 0, z: 0, w: 3, d: 3, h, color: finish.accentHex, materialRole: 'wood' },
      { kind: 'post', x: w - 3, y: 0, z: 0, w: 3, d: 3, h, color: finish.accentHex, materialRole: 'wood' },
      { kind: 'post', x: 0, y: d - 3, z: 0, w: 3, d: 3, h, color: finish.accentHex, materialRole: 'wood' },
      { kind: 'post', x: w - 3, y: d - 3, z: 0, w: 3, d: 3, h, color: finish.accentHex, materialRole: 'wood' },
      { kind: 'rail', x: 0, y: 0, z: h - 2.5, w, d: 2.5, h: 2.5, color: finish.accentHex, materialRole: 'wood' },
      { kind: 'rail', x: 0, y: d - 2.5, z: h - 2.5, w, d: 2.5, h: 2.5, color: finish.accentHex, materialRole: 'wood' }
    );
  }
  return parts;
}

function nightstandPairParts(totalW, d, h, finish) {
  const nw = 22;
  const rightX = totalW - nw;
  const buildOne = (ox) => [
    { kind: 'leg', x: ox + 2, y: 2, z: 0, w: 2, d: 2, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: ox + nw - 4, y: 2, z: 0, w: 2, d: 2, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: ox + 2, y: d - 4, z: 0, w: 2, d: 2, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: ox + nw - 4, y: d - 4, z: 0, w: 2, d: 2, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'body', x: ox, y: 0, z: 5, w: nw, d, h: h - 5, color: finish.hex, materialRole: 'wood' },
    { kind: 'knob', x: ox + nw / 2 - 2, y: d - 0.5, z: h * 0.62, w: 4, d: 1.5, h: 1.5, color: '#c5a059', materialRole: 'metal' },
  ];
  return [...buildOne(0), ...buildOne(rightX)];
}

function bedsideLampPairParts(totalW, d, h, finish, { cool = false } = {}) {
  const glow = cool ? '#e5eff7' : '#ffdfaa';
  const lw = 11;
  const rightX = totalW - lw;
  const buildOne = (ox) => [
    { kind: 'base', x: ox + 2, y: 2, z: 0, w: lw - 4, d: d - 4, h: h * 0.45, color: finish.hex, materialRole: 'ceramic' },
    { kind: 'light', x: ox, y: 0.5, z: h * 0.42, w: lw, d: d - 1, h: h * 0.55, color: glow, materialRole: 'lamp-shade' },
  ];
  return [...buildOne(0), ...buildOne(rightX)];
}

function singlePendantParts(w, d, h, finish, { cool = false } = {}) {
  const glow = cool ? '#e5eff7' : '#ffdfaa';
  return [
    { kind: 'cord', x: w / 2 - 0.6, y: d / 2 - 0.6, z: h * 0.45, w: 1.2, d: 1.2, h: h * 0.55, color: '#3b3936', materialRole: 'metal' },
    { kind: 'shade', x: 0, y: 0, z: 2, w, d, h: h * 0.45, color: finish.hex, materialRole: 'lamp-shade' },
    { kind: 'light', x: 2, y: 2, z: 0, w: w - 4, d: d - 4, h: 3, color: glow, materialRole: 'lamp-shade' },
  ];
}

function dresserParts(w, d, h, finish) {
  return [
    { kind: 'leg', x: 3, y: 2, z: 0, w: 2.5, d: 2.5, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: w - 5.5, y: 2, z: 0, w: 2.5, d: 2.5, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: 3, y: d - 4.5, z: 0, w: 2.5, d: 2.5, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'leg', x: w - 5.5, y: d - 4.5, z: 0, w: 2.5, d: 2.5, h: 5, color: finish.accentHex, materialRole: 'wood' },
    { kind: 'body', x: 0, y: 0, z: 5, w, d, h: h - 5, color: finish.hex, materialRole: 'wood' },
    { kind: 'decor', x: 8, y: 5, z: h, w: 8, d: 8, h: 9, color: '#8da9bb', materialRole: 'ceramic' },
  ];
}

// ---------- THE THREE HANDCRAFTED CHALLENGES ----------

export const CHALLENGES = [
  // =========================================================================
  // 1. SUNLIT LIVING ROOM
  // =========================================================================
  {
    id: 'sunlit-living',
    title: 'Sunlit Living Room',
    subtitle: 'Scandinavian Warmth · Airy 10:00 AM Light',
    roomWidth: 192,
    roomDepth: 156,
    height: 108,
    ...buildRectWalls(192, 156),
    openings: [
      { id: 'living-door', label: 'Entry door', kind: 'door', wallId: 'south', alongOffset: 138, width: 34, h: 82, sill: 0 },
      { id: 'living-win-e1', label: 'East window 1', kind: 'window', wallId: 'east', alongOffset: 24, width: 44, h: 64, sill: 24 },
      { id: 'living-win-e2', label: 'East window 2', kind: 'window', wallId: 'east', alongOffset: 84, width: 44, h: 64, sill: 24 },
      { id: 'living-win-n', label: 'North window', kind: 'window', wallId: 'north', alongOffset: 130, width: 42, h: 60, sill: 26 },
    ],
    sourceCameras: {
      entry: { label: 'Entry view', position: [148, 60, 134], target: [78, 36, 46], fov: 56 },
      window: { label: 'Window side', position: [164, 58, 72], target: [64, 34, 62], fov: 56 },
      sofa: { label: 'Sofa perspective', position: [78, 56, 44], target: [132, 34, 108], fov: 58 },
    },
    lights: [
      { id: 'living-ceil-1', x: 68, y: 74, z: 96, label: 'Living ambient' },
      { id: 'living-ceil-2', x: 134, y: 74, z: 96, label: 'Window fill' },
    ],
    brief: {
      roomType: 'living',
      style: 'Scandinavian Warm',
      styleTags: ['scandinavian', 'warm-minimal', 'airy', 'botanical'],
      mood: 'airy',
      targetTimeMinutes: 600, // 10:00 AM
      targetTimeLabel: '10:00 AM',
      dominantWindowWall: 'E',
      door: { wall: 'S', center: 155, width: 34 },
      windows: [
        { wall: 'E', center: 46, width: 44 },
        { wall: 'E', center: 106, width: 44 },
        { wall: 'N', center: 151, width: 42 },
      ],
      paletteSwatches: [
        { name: 'Warm Chalk', hex: '#f5f1e8' },
        { name: 'Light Oak', hex: '#d4b483' },
        { name: 'Soft Sage', hex: '#8ea189' },
        { name: 'Warm Cream', hex: '#e9decb' },
      ],
      preferredWalls: ['wall-chalk-white', 'wall-oatmeal', 'wall-sage-mist'],
      preferredFloors: ['floor-light-oak', 'floor-honey-oak'],
      summary:
        'Design an airy, sunlit Scandinavian living room that welcomes 10:00 AM morning sun with light oak, soft sage, and creamy textiles.',
      tips: [
        'Anchor the sofa front legs on a generous rug and keep 14–18" to the coffee table.',
        'Light walls bounce morning daylight; add a warm floor lamp for evening flexibility.',
      ],
    },
    defaultWallFinishId: 'wall-warm-sand',
    defaultFloorFinishId: 'floor-walnut',
    slots: [
      {
        id: 'rug',
        label: 'Area Rug',
        archetype: 'rug',
        category: 'rug',
        x: 24,
        y: 36,
        z: 0,
        defaultOptionId: 'rug-small-runner',
        defaultFinishId: 'sand',
        options: [
          {
            id: 'rug-8x10-weave',
            name: 'Nordic Flatweave Rug',
            tagline: '8×10 woven wool anchors the whole seating group',
            w: 112,
            d: 88,
            h: 0.8,
            styleTags: ['scandinavian', 'warm-minimal', 'airy'],
            finishOptions: ['warm-cream', 'sand', 'sage', 'linen-white', 'cobalt-pop'],
            buildParts: (f) => rugParts(112, 88, 0.8, f, { banded: true }),
          },
          {
            id: 'rug-plush-cloud',
            name: 'Bouclé Cloud Rug',
            tagline: 'Soft high-pile texture for cozy warmth',
            w: 108,
            d: 84,
            h: 1.0,
            styleTags: ['scandinavian', 'cozy', 'airy'],
            finishOptions: ['linen-white', 'warm-cream', 'sand', 'sage'],
            buildParts: (f) => rugParts(108, 84, 1.0, f),
          },
          {
            id: 'rug-small-runner',
            name: 'Petite Accent Rug',
            tagline: 'Compact 5×6 footprint — sits forward of the sofa',
            w: 66,
            d: 50,
            h: 0.8,
            xOffset: 20,
            yOffset: 24,
            styleTags: ['modern', 'eclectic'],
            finishOptions: ['sand', 'terracotta', 'cobalt-pop', 'crimson-pop'],
            buildParts: (f) => rugParts(66, 50, 0.8, f),
          },
        ],
      },
      {
        id: 'sofa',
        label: 'Main Sofa',
        archetype: 'sofa',
        category: 'seating',
        x: 34,
        y: 20,
        z: 0,
        defaultOptionId: 'sofa-tufted-modern',
        defaultFinishId: 'sand',
        options: [
          {
            id: 'sofa-nordic-low',
            name: 'Oslo Low-Profile Sofa',
            tagline: 'Clean oak legs and tailored Scandinavian cushions',
            w: 88,
            d: 34,
            h: 30,
            seatHeight: 17,
            styleTags: ['scandinavian', 'warm-minimal', 'airy'],
            finishOptions: ['linen-white', 'sage', 'warm-cream', 'sand', 'terracotta', 'crimson-pop'],
            buildParts: (f) => sofaParts(88, 34, 30, 17, f),
          },
          {
            id: 'sofa-linen-deep',
            name: 'Fjord Deep Linen Sofa',
            tagline: 'Relaxed lounge depth with generous soft pillows',
            w: 92,
            d: 38,
            h: 32,
            seatHeight: 18,
            styleTags: ['scandinavian', 'coastal', 'airy'],
            finishOptions: ['warm-cream', 'linen-white', 'sage', 'mist-blue', 'cobalt-pop'],
            buildParts: (f) => sofaParts(92, 38, 32, 18, f),
          },
          {
            id: 'sofa-tufted-modern',
            name: 'Tuxedo Tailored Sofa',
            tagline: 'Structured architectural arms with crisp bench seat',
            w: 84,
            d: 34,
            h: 32,
            seatHeight: 18,
            styleTags: ['warm-modern', 'modern'],
            finishOptions: ['sage', 'sand', 'walnut', 'ebony', 'crimson-pop'],
            buildParts: (f) => sofaParts(84, 34, 32, 18, f, { tufted: true, woodLegs: '#5b402c' }),
          },
          {
            id: 'sofa-jumbo-sectional',
            name: 'Grand Lounger Sectional',
            tagline: 'Extra-deep pit silhouette with right chaise return',
            w: 118,
            d: 64,
            h: 34,
            seatHeight: 18,
            styleTags: ['dramatic', 'eclectic'],
            finishOptions: ['ebony', 'cobalt-pop', 'crimson-pop', 'warm-cream'],
            buildParts: (f) => sofaParts(118, 64, 34, 18, f, { sectional: true }),
          },
        ],
      },
      {
        id: 'coffee-table',
        label: 'Coffee Table',
        archetype: 'coffee-table',
        category: 'table',
        x: 52,
        y: 72,
        z: 0,
        defaultOptionId: 'table-stone-plinth',
        defaultFinishId: 'ebony',
        options: [
          {
            id: 'table-oval-oak',
            name: 'Pebble Soft-Edge Table',
            tagline: 'Light sculptural wood proportioned to sofa seat height',
            w: 50,
            d: 28,
            h: 16,
            styleTags: ['scandinavian', 'warm-minimal', 'airy'],
            finishOptions: ['light-oak', 'walnut', 'linen-white', 'ebony'],
            buildParts: (f) => tableParts(50, 28, 16, f),
          },
          {
            id: 'table-slat-bench',
            name: 'Aarhus Slatted Table',
            tagline: 'Airy lower magazine shelf with Nordic craftsmanship',
            w: 52,
            d: 26,
            h: 17,
            styleTags: ['scandinavian', 'airy'],
            finishOptions: ['light-oak', 'walnut', 'sand'],
            buildParts: (f) => tableParts(52, 26, 17, f, { slatted: true }),
          },
          {
            id: 'table-stone-plinth',
            name: 'Monolith Stone Plinth',
            tagline: 'Low gallery block with quiet sculptural weight',
            w: 44,
            d: 30,
            h: 15,
            styleTags: ['warm-modern', 'modern'],
            finishOptions: ['sand', 'linen-white', 'ebony'],
            buildParts: (f) => tableParts(44, 30, 15, f, { plinth: true }),
          },
          {
            id: 'table-tall-trunk',
            name: 'Vintage Steamer Trunk',
            tagline: 'Heavy chest silhouette sitting higher than sofa seat',
            w: 48,
            d: 30,
            h: 24,
            styleTags: ['eclectic', 'industrial'],
            finishOptions: ['ebony', 'walnut', 'crimson-pop'],
            buildParts: (f) => tableParts(48, 30, 24, f, { trunk: true }),
          },
        ],
      },
      {
        id: 'chair',
        label: 'Accent Chair',
        archetype: 'armchair',
        category: 'seating',
        x: 126,
        y: 66,
        z: 0,
        defaultOptionId: 'chair-wish-oak',
        defaultFinishId: 'sage',
        options: [
          {
            id: 'chair-wish-oak',
            name: 'Bentwood Lounge Chair',
            tagline: 'Airy Nordic frame with cushioned seat',
            w: 28,
            d: 28,
            h: 31,
            styleTags: ['scandinavian', 'warm-minimal', 'airy'],
            finishOptions: ['sage', 'warm-cream', 'light-oak', 'sand', 'terracotta'],
            buildParts: (f) => chairParts(28, 28, 31, f),
          },
          {
            id: 'chair-boucle-barrel',
            name: 'Cove Swivel Barrel Chair',
            tagline: 'Soft curved silhouette inviting easy conversation',
            w: 31,
            d: 30,
            h: 30,
            styleTags: ['scandinavian', 'warm-modern', 'airy'],
            finishOptions: ['linen-white', 'sage', 'warm-cream', 'mist-blue', 'cobalt-pop'],
            buildParts: (f) => chairParts(31, 30, 30, f, { barrel: true }),
          },
          {
            id: 'chair-club-bulky',
            name: 'Oversized Club Chair',
            tagline: 'Heavy wide-armed theater chair',
            w: 40,
            d: 40,
            h: 38,
            styleTags: ['dramatic', 'industrial'],
            finishOptions: ['ebony', 'walnut', 'crimson-pop', 'cobalt-pop'],
            buildParts: (f) => chairParts(40, 40, 38, f, { bulky: true }),
          },
        ],
      },
      {
        id: 'lamp',
        label: 'Floor Lamp',
        archetype: 'floor-lamp',
        category: 'lighting',
        x: 14,
        y: 24,
        z: 0,
        defaultOptionId: 'lamp-cool-spot',
        defaultFinishId: 'matte-black',
        options: [
          {
            id: 'lamp-linen-arc',
            name: 'Linen Shade Reading Lamp',
            tagline: 'Warm task pool right beside the sofa',
            w: 16,
            d: 16,
            h: 64,
            lightingLayer: 'task',
            lightingWarmth: 'warm',
            styleTags: ['scandinavian', 'warm-minimal', 'airy'],
            finishOptions: ['brass', 'light-oak', 'matte-black', 'linen-white'],
            buildParts: (f) => floorLampParts(16, 16, 64, f),
          },
          {
            id: 'lamp-paper-lantern',
            name: 'Rice-Paper Lantern Column',
            tagline: 'Diffused warm ambient glow with airy sculpture',
            w: 14,
            d: 14,
            h: 58,
            lightingLayer: 'ambient',
            lightingWarmth: 'warm',
            styleTags: ['scandinavian', 'spa', 'airy'],
            finishOptions: ['light-oak', 'linen-white', 'walnut'],
            buildParts: (f) => floorLampParts(14, 14, 58, f, { lantern: true }),
          },
          {
            id: 'lamp-tripod-wood',
            name: 'Nordic Tripod Floor Lamp',
            tagline: 'Light oak legs topped with a soft fabric drum',
            w: 18,
            d: 18,
            h: 62,
            lightingLayer: 'task',
            lightingWarmth: 'warm',
            styleTags: ['scandinavian', 'warm-modern'],
            finishOptions: ['light-oak', 'walnut', 'brass'],
            buildParts: (f) => floorLampParts(18, 18, 62, f, { tripod: true }),
          },
          {
            id: 'lamp-cool-spot',
            name: 'Industrial Studio Spotlight',
            tagline: 'Crisp cool-white directional fixture',
            w: 14,
            d: 14,
            h: 66,
            lightingLayer: 'task',
            lightingWarmth: 'cool',
            styleTags: ['industrial', 'dramatic'],
            finishOptions: ['matte-black', 'ebony'],
            buildParts: (f) => floorLampParts(14, 14, 66, f, { cool: true }),
          },
        ],
      },
      {
        id: 'art',
        label: 'Wall Artwork',
        archetype: 'wall-art',
        category: 'decor',
        x: 50,
        y: 3,
        z: 46,
        defaultOptionId: 'art-botanical-triptych',
        defaultFinishId: 'light-oak',
        options: [
          {
            id: 'art-botanical-triptych',
            name: 'Pressed Sage Botanical Triptych',
            tagline: 'Three airy oak-framed studies echoing nature',
            w: 58,
            d: 2,
            h: 28,
            styleTags: ['scandinavian', 'botanical', 'airy'],
            finishOptions: ['light-oak', 'walnut', 'linen-white', 'brass'],
            buildParts: (f) => artParts(58, 2, 28, f, { triptych: true }),
          },
          {
            id: 'art-linen-relief',
            name: 'Textured Plaster & Linen Canvas',
            tagline: 'Quiet tactile minimalism in a slender wood frame',
            w: 48,
            d: 2,
            h: 32,
            styleTags: ['scandinavian', 'warm-minimal', 'spa'],
            finishOptions: ['light-oak', 'sand', 'warm-cream', 'walnut'],
            buildParts: (f) => artParts(48, 2, 32, f),
          },
          {
            id: 'art-bold-pop',
            name: 'Graphic Color-Block Print',
            tagline: 'High-contrast modern gallery statement',
            w: 44,
            d: 2,
            h: 30,
            styleTags: ['eclectic', 'bold'],
            finishOptions: ['cobalt-pop', 'crimson-pop', 'matte-black', 'terracotta'],
            buildParts: (f) => artParts(44, 2, 30, f),
          },
        ],
      },
      {
        id: 'plant',
        label: 'Botanical Accent',
        archetype: 'plant',
        category: 'decor',
        x: 158,
        y: 18,
        z: 0,
        defaultOptionId: 'plant-olive-tree',
        defaultFinishId: 'linen-white',
        options: [
          {
            id: 'plant-olive-tree',
            name: 'Potted Olive Tree',
            tagline: 'Airy silvery-green canopy in matte stoneware',
            w: 22,
            d: 22,
            h: 62,
            styleTags: ['scandinavian', 'botanical', 'airy'],
            finishOptions: ['linen-white', 'sand', 'terracotta', 'sage'],
            buildParts: (f) => plantParts(22, 22, 62, f, { tallTree: true }),
          },
          {
            id: 'plant-fiddle-fig',
            name: 'Fiddle-Leaf Fig Tree',
            tagline: 'Lush sculptural height brightening the corner',
            w: 24,
            d: 24,
            h: 66,
            styleTags: ['scandinavian', 'warm-modern', 'botanical'],
            finishOptions: ['warm-cream', 'sand', 'terracotta', 'matte-black'],
            buildParts: (f) => plantParts(24, 24, 66, f, { tallTree: true }),
          },
          {
            id: 'plant-meadow-grass',
            name: 'Dried Meadow Grass Vase',
            tagline: 'Soft neutral texture with zero visual weight',
            w: 16,
            d: 16,
            h: 48,
            styleTags: ['warm-minimal', 'coastal', 'airy'],
            finishOptions: ['sand', 'linen-white', 'terracotta'],
            buildParts: (f) => plantParts(16, 16, 48, f, { tallTree: false, dried: true }),
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 2. WARM MODERN KITCHEN
  // =========================================================================
  {
    id: 'warm-modern-kitchen',
    title: 'Warm Modern Kitchen',
    subtitle: 'Walnut & Matte Black · 6:00 PM Golden Hour',
    roomWidth: 196,
    roomDepth: 152,
    height: 108,
    ...buildRectWalls(196, 152),
    openings: [
      { id: 'kitchen-door', label: 'Kitchen entry', kind: 'door', wallId: 'west', alongOffset: 106, width: 34, h: 82, sill: 0 },
      { id: 'kitchen-win-n', label: 'Garden sink window', kind: 'window', wallId: 'north', alongOffset: 64, width: 62, h: 44, sill: 42 },
      { id: 'kitchen-win-e', label: 'East patio window', kind: 'window', wallId: 'east', alongOffset: 42, width: 54, h: 58, sill: 26 },
    ],
    sourceCameras: {
      entry: { label: 'Entry view', position: [34, 62, 122], target: [110, 40, 62], fov: 58 },
      island: { label: 'Island counter', position: [148, 60, 124], target: [86, 40, 56], fov: 56 },
      cook: { label: 'Chef lane', position: [42, 60, 52], target: [142, 42, 52], fov: 58 },
    },
    lights: [
      { id: 'kitchen-pend-1', x: 76, y: 88, z: 74, label: 'Island pendant west' },
      { id: 'kitchen-pend-2', x: 120, y: 88, z: 74, label: 'Island pendant east' },
      { id: 'kitchen-prep', x: 96, y: 24, z: 94, label: 'Perimeter prep glow' },
    ],
    brief: {
      roomType: 'kitchen',
      style: 'Warm Modern',
      styleTags: ['warm-modern', 'modern', 'inviting', 'mid-century'],
      mood: 'inviting',
      targetTimeMinutes: 1080, // 6:00 PM
      targetTimeLabel: '6:00 PM',
      dominantWindowWall: 'E',
      door: { wall: 'W', center: 123, width: 34 },
      windows: [
        { wall: 'N', center: 95, width: 62 },
        { wall: 'E', center: 69, width: 54 },
      ],
      paletteSwatches: [
        { name: 'American Walnut', hex: '#6d4c35' },
        { name: 'Matte Black', hex: '#26282b' },
        { name: 'Warm Chalk White', hex: '#f5f1e8' },
        { name: 'Brushed Brass', hex: '#c5a059' },
      ],
      preferredWalls: ['wall-chalk-white', 'wall-oatmeal'],
      preferredFloors: ['floor-honey-oak', 'floor-limestone', 'floor-light-oak'],
      summary:
        'Craft an inviting warm-modern kitchen in walnut, matte black, and warm white — ready for 6:00 PM cooking and conversation around the island.',
      tips: [
        'Keep at least a 42" chef aisle between the island and perimeter counters.',
        'Pair warm island pendants with an espresso-bar task light for cozy 6:00 PM layering.',
      ],
    },
    defaultWallFinishId: 'wall-warm-sand',
    defaultFloorFinishId: 'floor-slate',
    slots: [
      {
        id: 'perimeter',
        label: 'Perimeter Cabinetry',
        archetype: 'base-cabinet',
        category: 'storage',
        x: 10,
        y: 3,
        z: 0,
        defaultOptionId: 'cab-shaker-classic',
        defaultFinishId: 'mist-blue',
        options: [
          {
            id: 'cab-flat-walnut',
            name: 'Flat-Panel Architectural Run',
            tagline: 'Sleek frameless millwork with warm stone counters & built-in range',
            w: 176,
            d: 26,
            h: 36,
            styleTags: ['warm-modern', 'modern', 'inviting'],
            finishOptions: ['walnut', 'light-oak', 'linen-white', 'matte-black', 'sage'],
            buildParts: (f) => kitchenPerimeterParts(176, 26, 36, f),
          },
          {
            id: 'cab-shaker-classic',
            name: 'Inset Shaker Counter Run',
            tagline: 'Warm crafted cabinetry with generous prep surface',
            w: 176,
            d: 26,
            h: 36,
            styleTags: ['warm-modern', 'scandinavian', 'inviting'],
            finishOptions: ['linen-white', 'walnut', 'sage', 'warm-cream', 'mist-blue'],
            buildParts: (f) => kitchenPerimeterParts(176, 26, 36, f),
          },
          {
            id: 'cab-bold-lacquer',
            name: 'High-Gloss Studio Run',
            tagline: 'Bold colored lacquer cabinets for eclectic contrast',
            w: 176,
            d: 26,
            h: 36,
            styleTags: ['eclectic', 'bold'],
            finishOptions: ['cobalt-pop', 'crimson-pop', 'matte-black', 'terracotta'],
            buildParts: (f) => kitchenPerimeterParts(176, 26, 36, f),
          },
        ],
      },
      {
        id: 'island',
        label: 'Center Island',
        archetype: 'island',
        category: 'island',
        x: 56,
        y: 72,
        z: 0,
        defaultOptionId: 'island-open-chef',
        defaultFinishId: 'warm-cream',
        options: [
          {
            id: 'island-waterfall',
            name: 'Waterfall Stone Prep Island',
            tagline: 'Warm wood base wrapped in a crisp white stone slab (43" chef aisle)',
            w: 84,
            d: 36,
            h: 36,
            styleTags: ['warm-modern', 'modern', 'inviting'],
            finishOptions: ['walnut', 'matte-black', 'linen-white', 'light-oak', 'ebony'],
            buildParts: (f) => kitchenIslandParts(84, 36, 36, f, { waterfall: true }),
          },
          {
            id: 'island-open-chef',
            name: 'Open-Shelf Gathering Island',
            tagline: 'Slightly trimmer island with inviting overhang seating',
            w: 80,
            d: 34,
            h: 36,
            styleTags: ['warm-modern', 'scandinavian', 'inviting'],
            finishOptions: ['walnut', 'light-oak', 'warm-cream', 'sage'],
            buildParts: (f) => kitchenIslandParts(80, 34, 36, f, { waterfall: false }),
          },
          {
            id: 'island-mega-double',
            name: 'Oversized Double-Depth Island',
            tagline: 'Extra-wide 52" slab that narrows the cooking aisle to 27"',
            w: 102,
            d: 52,
            h: 36,
            xOffset: -8,
            yOffset: -16,
            styleTags: ['dramatic', 'eclectic'],
            finishOptions: ['ebony', 'walnut', 'cobalt-pop'],
            buildParts: (f) => kitchenIslandParts(102, 52, 36, f, { waterfall: true }),
          },
        ],
      },
      {
        id: 'stools',
        label: 'Island Stools (Set of 3)',
        archetype: 'stool',
        category: 'seating',
        x: 64,
        y: 112,
        z: 0,
        defaultOptionId: 'stools-low-back',
        defaultFinishId: 'matte-black',
        options: [
          {
            id: 'stools-low-back',
            name: 'Low-Back Bistro Stools',
            tagline: 'Sculpted comfort tucked neatly beneath the island overhang',
            w: 68,
            d: 18,
            h: 32,
            styleTags: ['warm-modern', 'modern', 'inviting'],
            finishOptions: ['matte-black', 'walnut', 'warm-cream', 'terracotta', 'sand'],
            buildParts: (f) => stoolsSetParts(68, 18, 32, f, { hasBack: true }),
          },
          {
            id: 'stools-saddle-wood',
            name: 'Sculpted Saddle Stools',
            tagline: 'Backless architectural stools that keep sightlines wide open',
            w: 68,
            d: 16,
            h: 27,
            styleTags: ['warm-modern', 'scandinavian'],
            finishOptions: ['walnut', 'light-oak', 'ebony', 'linen-white'],
            buildParts: (f) => stoolsSetParts(68, 16, 27, f, { hasBack: false }),
          },
          {
            id: 'stools-bold-cafe',
            name: 'Color-Pop Diner Stools',
            tagline: 'Playful upholstered café stools',
            w: 68,
            d: 18,
            h: 32,
            styleTags: ['eclectic', 'bold'],
            finishOptions: ['cobalt-pop', 'crimson-pop', 'terracotta', 'sage'],
            buildParts: (f) => stoolsSetParts(68, 18, 32, f, { hasBack: true }),
          },
        ],
      },
      {
        id: 'pendants',
        label: 'Island Pendants',
        archetype: 'pendant',
        category: 'lighting',
        x: 64,
        y: 84,
        z: 68,
        defaultOptionId: 'pendant-cool-cage',
        defaultFinishId: 'matte-black',
        options: [
          {
            id: 'pendant-dome-trio',
            name: 'Matte Dome Pendant Trio',
            tagline: 'Three sculptural domes casting warm golden pools on the slab',
            w: 68,
            d: 12,
            h: 36,
            lightingLayer: 'ambient',
            lightingWarmth: 'warm',
            styleTags: ['warm-modern', 'modern', 'inviting'],
            finishOptions: ['matte-black', 'brass', 'linen-white', 'terracotta'],
            buildParts: (f) => pendantTrioParts(68, 12, 36, f),
          },
          {
            id: 'pendant-linear-brass',
            name: 'Linear Glow Bar Pendant',
            tagline: 'Minimal horizontal light bar for sleek modern warmth',
            w: 64,
            d: 8,
            h: 34,
            lightingLayer: 'ambient',
            lightingWarmth: 'warm',
            styleTags: ['warm-modern', 'modern'],
            finishOptions: ['brass', 'matte-black', 'walnut'],
            buildParts: (f) => pendantTrioParts(64, 8, 34, f, { linear: true }),
          },
          {
            id: 'pendant-cool-cage',
            name: 'Cool Factory Wire Cages',
            tagline: 'Bright cool-daylight workshop fixtures',
            w: 66,
            d: 12,
            h: 34,
            lightingLayer: 'ambient',
            lightingWarmth: 'cool',
            styleTags: ['industrial', 'dramatic'],
            finishOptions: ['matte-black', 'ebony'],
            buildParts: (f) => pendantTrioParts(66, 12, 34, f, { cool: true }),
          },
        ],
      },
      {
        id: 'runner',
        label: 'Chef Lane Runner',
        archetype: 'rug',
        category: 'rug',
        x: 54,
        y: 38,
        z: 0,
        defaultOptionId: 'runner-flat-weave',
        defaultFinishId: 'warm-cream',
        options: [
          {
            id: 'runner-flat-weave',
            name: 'Flatweave Kitchen Runner',
            tagline: 'Softens the 43" chef lane with understated woven texture',
            w: 88,
            d: 26,
            h: 0.6,
            styleTags: ['warm-modern', 'scandinavian', 'inviting'],
            finishOptions: ['warm-cream', 'sand', 'terracotta', 'linen-white', 'matte-black'],
            buildParts: (f) => rugParts(88, 26, 0.6, f, { banded: true }),
          },
          {
            id: 'runner-vintage-warm',
            name: 'Kilim Accent Runner',
            tagline: 'Earthy hand-loomed pattern adding cozy character',
            w: 86,
            d: 26,
            h: 0.6,
            styleTags: ['warm-modern', 'earthy', 'inviting'],
            finishOptions: ['terracotta', 'sand', 'walnut', 'crimson-pop'],
            buildParts: (f) => rugParts(86, 26, 0.6, f),
          },
          {
            id: 'runner-bold-band',
            name: 'Graphic Contrast Runner',
            tagline: 'Crisp high-contrast woven floor mat',
            w: 84,
            d: 24,
            h: 0.6,
            styleTags: ['modern', 'eclectic'],
            finishOptions: ['matte-black', 'cobalt-pop', 'linen-white'],
            buildParts: (f) => rugParts(84, 24, 0.6, f, { banded: true }),
          },
        ],
      },
      {
        id: 'coffee-bar',
        label: 'Coffee & Glow Station',
        archetype: 'table-lamp',
        category: 'lighting',
        x: 164,
        y: 66,
        z: 0,
        defaultOptionId: 'station-rolling-cart',
        defaultFinishId: 'light-oak',
        options: [
          {
            id: 'station-espresso-lamp',
            name: 'Walnut Espresso Bar & Lamp',
            tagline: 'Dedicated coffee console with warm counter lamp & potted herbs',
            w: 24,
            d: 46,
            h: 48,
            lightingLayer: 'task',
            lightingWarmth: 'warm',
            styleTags: ['warm-modern', 'inviting', 'modern'],
            finishOptions: ['walnut', 'matte-black', 'light-oak', 'linen-white'],
            buildParts: (f) => [
              { kind: 'body', x: 0, y: 0, z: 0, w: 22, d: 46, h: 34, color: f.hex, materialRole: 'wood' },
              { kind: 'top', x: 0, y: 0, z: 34, w: 24, d: 46, h: 1.5, color: '#f2ede6', materialRole: 'stone' },
              { kind: 'espresso', x: 4, y: 6, z: 35.5, w: 12, d: 14, h: 13, color: '#26282b', materialRole: 'metal' },
              { kind: 'light', x: 6, y: 28, z: 35.5, w: 10, d: 10, h: 12, color: '#ffdfaa', materialRole: 'lamp-shade' },
            ],
          },
          {
            id: 'station-wine-sconce',
            name: 'Glassware Credenza & Sconce',
            tagline: 'Warm accent-lit serving station for evening hosting',
            w: 24,
            d: 44,
            h: 52,
            lightingLayer: 'accent',
            lightingWarmth: 'warm',
            styleTags: ['warm-modern', 'inviting'],
            finishOptions: ['walnut', 'brass', 'ebony', 'warm-cream'],
            buildParts: (f) => [
              { kind: 'body', x: 0, y: 0, z: 0, w: 22, d: 44, h: 34, color: f.hex, materialRole: 'wood' },
              { kind: 'top', x: 0, y: 0, z: 34, w: 24, d: 44, h: 1.5, color: '#f2ede6', materialRole: 'stone' },
              { kind: 'light', x: 16, y: 18, z: 42, w: 7, d: 8, h: 10, color: '#ffdfaa', materialRole: 'lamp-shade' },
            ],
          },
          {
            id: 'station-rolling-cart',
            name: 'Minimal Serving Cart',
            tagline: 'Slim open cart without extra task lighting',
            w: 20,
            d: 36,
            h: 32,
            lightingLayer: null,
            lightingWarmth: 'neutral',
            styleTags: ['industrial', 'scandinavian'],
            finishOptions: ['matte-black', 'brass', 'light-oak'],
            buildParts: (f) => [
              { kind: 'shelf', x: 0, y: 0, z: 6, w: 20, d: 36, h: 2, color: f.hex, materialRole: 'wood' },
              { kind: 'shelf', x: 0, y: 0, z: 30, w: 20, d: 36, h: 2, color: f.hex, materialRole: 'wood' },
              { kind: 'leg', x: 1, y: 1, z: 0, w: 1.5, d: 1.5, h: 32, color: '#26282b', materialRole: 'metal' },
              { kind: 'leg', x: 17.5, y: 1, z: 0, w: 1.5, d: 1.5, h: 32, color: '#26282b', materialRole: 'metal' },
              { kind: 'leg', x: 1, y: 33.5, z: 0, w: 1.5, d: 1.5, h: 32, color: '#26282b', materialRole: 'metal' },
              { kind: 'leg', x: 17.5, y: 33.5, z: 0, w: 1.5, d: 1.5, h: 32, color: '#26282b', materialRole: 'metal' },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 3. TRANQUIL BEDROOM
  // =========================================================================
  {
    id: 'tranquil-bedroom',
    title: 'Tranquil Bedroom',
    subtitle: 'Coastal Spa Retreat · 9:00 PM Evening Calm',
    roomWidth: 168,
    roomDepth: 156,
    height: 102,
    ...buildRectWalls(168, 156),
    openings: [
      { id: 'bed-door', label: 'Bedroom door', kind: 'door', wallId: 'south', alongOffset: 120, width: 32, h: 80, sill: 0 },
      { id: 'bed-win-e', label: 'East window', kind: 'window', wallId: 'east', alongOffset: 38, width: 56, h: 58, sill: 26 },
      { id: 'bed-win-w', label: 'West window', kind: 'window', wallId: 'west', alongOffset: 44, width: 42, h: 56, sill: 26 },
    ],
    sourceCameras: {
      entry: { label: 'Entry view', position: [130, 58, 132], target: [82, 34, 48], fov: 56 },
      bedside: { label: 'Window side', position: [142, 54, 68], target: [64, 34, 54], fov: 56 },
      foot: { label: 'Foot of bed', position: [84, 56, 128], target: [84, 34, 26], fov: 58 },
    },
    lights: [
      { id: 'bed-pend', x: 84, y: 78, z: 86, label: 'Overhead linen glow' },
      { id: 'bed-lamp-l', x: 32, y: 20, z: 42, label: 'Left bedside lamp' },
      { id: 'bed-lamp-r', x: 136, y: 20, z: 42, label: 'Right bedside lamp' },
    ],
    brief: {
      roomType: 'bedroom',
      style: 'Coastal Spa',
      styleTags: ['coastal', 'spa', 'calm', 'tranquil', 'scandinavian'],
      mood: 'calm',
      targetTimeMinutes: 1260, // 9:00 PM
      targetTimeLabel: '9:00 PM',
      dominantWindowWall: 'E',
      door: { wall: 'S', center: 136, width: 32 },
      windows: [
        { wall: 'E', center: 66, width: 56 },
        { wall: 'W', center: 65, width: 42 },
      ],
      paletteSwatches: [
        { name: 'Coastal Mist', hex: '#dbe6ec' },
        { name: 'Mist Blue', hex: '#8da9bb' },
        { name: 'Warm Sand', hex: '#cbb79c' },
        { name: 'Linen White', hex: '#f1ece1' },
      ],
      preferredWalls: ['wall-mist-blue', 'wall-warm-sand', 'wall-chalk-white'],
      preferredFloors: ['floor-light-oak', 'floor-limestone'],
      summary:
        'Create a calm coastal-spa sanctuary in mist blue, warm sand, and crisp linen — layered with soft warm lighting for a restful 9:00 PM wind-down.',
      tips: [
        'Keep nightstands close to mattress height (~24") with generous walking clearance around the bed.',
        'Pair warm shaded bedside lamps with a soft overhead pendant for serene evening light.',
      ],
    },
    defaultWallFinishId: 'wall-oatmeal',
    defaultFloorFinishId: 'floor-walnut',
    slots: [
      {
        id: 'rug',
        label: 'Bedroom Rug',
        archetype: 'rug',
        category: 'rug',
        x: 24,
        y: 40,
        z: 0,
        defaultOptionId: 'bedrug-braided-jute',
        defaultFinishId: 'warm-cream',
        options: [
          {
            id: 'bedrug-woven-wool',
            name: 'Hand-Loomed Spa Wool Rug',
            tagline: 'Plush underfoot landing extending around both sides of the bed',
            w: 120,
            d: 90,
            h: 0.8,
            styleTags: ['coastal', 'spa', 'calm'],
            finishOptions: ['sand', 'linen-white', 'mist-blue', 'warm-cream'],
            buildParts: (f) => rugParts(120, 90, 0.8, f, { banded: true }),
          },
          {
            id: 'bedrug-braided-jute',
            name: 'Coastal Braided Jute Rug',
            tagline: 'Organic woven warmth straight from the shoreline',
            w: 118,
            d: 88,
            h: 0.8,
            styleTags: ['coastal', 'scandinavian', 'calm'],
            finishOptions: ['sand', 'warm-cream', 'light-oak'],
            buildParts: (f) => rugParts(118, 88, 0.8, f),
          },
          {
            id: 'bedrug-bold-statement',
            name: 'High-Contrast Studio Rug',
            tagline: 'Deep dramatic floor statement',
            w: 112,
            d: 84,
            h: 0.8,
            styleTags: ['dramatic', 'eclectic'],
            finishOptions: ['ebony', 'crimson-pop', 'cobalt-pop'],
            buildParts: (f) => rugParts(112, 84, 0.8, f),
          },
        ],
      },
      {
        id: 'bed',
        label: 'Bed & Bedding',
        archetype: 'bed',
        category: 'bed',
        x: 51,
        y: 10,
        z: 0,
        defaultOptionId: 'bed-linen-upholstered',
        defaultFinishId: 'mist-blue',
        options: [
          {
            id: 'bed-linen-upholstered',
            name: 'Dune Upholstered Linen Queen',
            tagline: 'Soft cushioned headboard with relaxed layered bedding',
            w: 66,
            d: 84,
            h: 46,
            styleTags: ['coastal', 'spa', 'calm', 'tranquil'],
            finishOptions: ['mist-blue', 'linen-white', 'sand', 'warm-cream', 'sage', 'crimson-pop'],
            buildParts: (f) => bedParts(66, 84, 46, f),
          },
          {
            id: 'bed-slatted-spa',
            name: 'Slatted Oak Platform Queen',
            tagline: 'Architectural serene wood lines with airy coastal bedding',
            w: 66,
            d: 84,
            h: 44,
            styleTags: ['spa', 'scandinavian', 'coastal', 'calm'],
            finishOptions: ['light-oak', 'sand', 'mist-blue', 'linen-white'],
            buildParts: (f) => bedParts(66, 84, 44, f, { slatted: true }),
          },
          {
            id: 'bed-canopy-airy',
            name: 'Airy Four-Poster Canopy Queen',
            tagline: 'Slender Resort-style posts framing a calm sleep zone',
            w: 68,
            d: 86,
            h: 78,
            xOffset: -1,
            styleTags: ['coastal', 'spa', 'warm-modern'],
            finishOptions: ['linen-white', 'mist-blue', 'sand', 'light-oak'],
            buildParts: (f) => bedParts(68, 86, 78, f, { canopy: true }),
          },
          {
            id: 'bed-heavy-sleigh',
            name: 'Oversized Carved Sleigh King',
            tagline: 'Massive 98" frame that crowds both nightstands',
            w: 98,
            d: 94,
            h: 52,
            xOffset: -16,
            styleTags: ['dramatic', 'eclectic'],
            finishOptions: ['ebony', 'walnut', 'crimson-pop'],
            buildParts: (f) => bedParts(98, 94, 52, f),
          },
        ],
      },
      {
        id: 'nightstands',
        label: 'Nightstands (Pair)',
        archetype: 'nightstand',
        category: 'storage',
        x: 22,
        y: 12,
        z: 0,
        defaultOptionId: 'ns-tall-chests',
        defaultFinishId: 'walnut',
        options: [
          {
            id: 'ns-coastal-fluted',
            name: 'Fluted Coastal Nightstand Pair',
            tagline: '24" mattress-height drawers flanking the bed cleanly',
            w: 124,
            d: 20,
            h: 24,
            subFootprints: [
              { x: 0, y: 0, w: 22, d: 20 },
              { x: 102, y: 0, w: 22, d: 20 },
            ],
            styleTags: ['coastal', 'spa', 'calm', 'scandinavian'],
            finishOptions: ['light-oak', 'linen-white', 'sand', 'walnut'],
            buildParts: (f) => nightstandPairParts(124, 20, 24, f),
          },
          {
            id: 'ns-breezy-shelf',
            name: 'Airy Linen-Wrapped Pair',
            tagline: 'Soft light-toned tables at ideal 24" bedside reach',
            w: 124,
            d: 18,
            h: 24,
            subFootprints: [
              { x: 0, y: 0, w: 22, d: 18 },
              { x: 102, y: 0, w: 22, d: 18 },
            ],
            styleTags: ['coastal', 'spa', 'calm'],
            finishOptions: ['linen-white', 'sand', 'mist-blue', 'warm-cream'],
            buildParts: (f) => nightstandPairParts(124, 18, 24, f),
          },
          {
            id: 'ns-tall-chests',
            name: 'Tall Narrow Chest Pair',
            tagline: '34" tall chests sitting well above mattress height',
            w: 124,
            d: 20,
            h: 34,
            subFootprints: [
              { x: 0, y: 0, w: 22, d: 20 },
              { x: 102, y: 0, w: 22, d: 20 },
            ],
            styleTags: ['dramatic', 'industrial'],
            finishOptions: ['ebony', 'walnut', 'matte-black'],
            buildParts: (f) => nightstandPairParts(124, 20, 34, f),
          },
        ],
      },
      {
        id: 'bedside-lamps',
        label: 'Bedside Lamps (Pair)',
        archetype: 'table-lamp',
        category: 'lighting',
        x: 27,
        y: 16,
        z: 24,
        defaultOptionId: 'bedlamp-cool-clamp',
        defaultFinishId: 'matte-black',
        options: [
          {
            id: 'bedlamp-ceramic-linen',
            name: 'Ceramic & Linen Shade Lamps',
            tagline: 'Soft warm reading glow tailored for 9:00 PM calm',
            w: 114,
            d: 12,
            h: 20,
            subFootprints: [
              { x: 0, y: 0, w: 11, d: 12 },
              { x: 103, y: 0, w: 11, d: 12 },
            ],
            lightingLayer: 'task',
            lightingWarmth: 'warm',
            styleTags: ['coastal', 'spa', 'calm', 'tranquil'],
            finishOptions: ['linen-white', 'mist-blue', 'sand', 'brass'],
            buildParts: (f) => bedsideLampPairParts(114, 12, 20, f),
          },
          {
            id: 'bedlamp-brass-sconce',
            name: 'Warm Brass Bedside Sconces',
            tagline: 'Soft wall-wash accent glow freeing nightstand surface',
            w: 114,
            d: 10,
            h: 18,
            subFootprints: [
              { x: 0, y: 0, w: 11, d: 10 },
              { x: 103, y: 0, w: 11, d: 10 },
            ],
            lightingLayer: 'accent',
            lightingWarmth: 'warm',
            styleTags: ['spa', 'warm-modern', 'calm'],
            finishOptions: ['brass', 'linen-white', 'sand'],
            buildParts: (f) => bedsideLampPairParts(114, 10, 18, f),
          },
          {
            id: 'bedlamp-cool-clamp',
            name: 'Cool Studio Reading Clips',
            tagline: 'Crisp blue-white task lighting',
            w: 114,
            d: 10,
            h: 18,
            subFootprints: [
              { x: 0, y: 0, w: 11, d: 10 },
              { x: 103, y: 0, w: 11, d: 10 },
            ],
            lightingLayer: 'task',
            lightingWarmth: 'cool',
            styleTags: ['industrial', 'dramatic'],
            finishOptions: ['matte-black', 'ebony'],
            buildParts: (f) => bedsideLampPairParts(114, 10, 18, f, { cool: true }),
          },
        ],
      },
      {
        id: 'pendant',
        label: 'Ceiling Pendant',
        archetype: 'pendant',
        category: 'lighting',
        x: 72,
        y: 66,
        z: 76,
        defaultOptionId: 'bedpend-woven-dome',
        defaultFinishId: 'light-oak',
        options: [
          {
            id: 'bedpend-linen-drum',
            name: 'Soft Linen Drum Pendant',
            tagline: 'Diffused warm overhead ambient light without harsh glare',
            w: 24,
            d: 24,
            h: 24,
            lightingLayer: 'ambient',
            lightingWarmth: 'warm',
            styleTags: ['coastal', 'spa', 'calm', 'tranquil'],
            finishOptions: ['linen-white', 'warm-cream', 'sand'],
            buildParts: (f) => singlePendantParts(24, 24, 24, f),
          },
          {
            id: 'bedpend-woven-dome',
            name: 'Woven Coastal Dome',
            tagline: 'Textured natural shade casting gentle evening shadows',
            w: 26,
            d: 26,
            h: 24,
            lightingLayer: 'ambient',
            lightingWarmth: 'warm',
            styleTags: ['coastal', 'scandinavian', 'calm'],
            finishOptions: ['sand', 'light-oak', 'warm-cream'],
            buildParts: (f) => singlePendantParts(26, 26, 24, f),
          },
          {
            id: 'bedpend-cool-track',
            name: 'Cool Industrial Track Light',
            tagline: 'Stark directional spotlights',
            w: 32,
            d: 10,
            h: 18,
            lightingLayer: 'ambient',
            lightingWarmth: 'cool',
            styleTags: ['industrial', 'dramatic'],
            finishOptions: ['matte-black', 'ebony'],
            buildParts: (f) => singlePendantParts(32, 10, 18, f, { cool: true }),
          },
        ],
      },
      {
        id: 'dresser',
        label: 'Low Dresser',
        archetype: 'dresser',
        category: 'storage',
        x: 18,
        y: 120,
        z: 0,
        defaultOptionId: 'dresser-coastal-6',
        defaultFinishId: 'light-oak',
        options: [
          {
            id: 'dresser-coastal-6',
            name: 'Six-Drawer Coastal Credenza',
            tagline: 'Low-slung warm wood storage keeping sightlines serene',
            w: 58,
            d: 20,
            h: 32,
            styleTags: ['coastal', 'spa', 'calm', 'scandinavian'],
            finishOptions: ['light-oak', 'linen-white', 'sand', 'walnut'],
            buildParts: (f) => dresserParts(58, 20, 32, f),
          },
          {
            id: 'dresser-spa-linen',
            name: 'Calm Mist-Trimmed Console',
            tagline: 'Soft silhouette topped with ceramic coastal vessel',
            w: 54,
            d: 18,
            h: 31,
            styleTags: ['coastal', 'spa', 'tranquil'],
            finishOptions: ['linen-white', 'sand', 'mist-blue', 'warm-cream'],
            buildParts: (f) => dresserParts(54, 18, 31, f),
          },
          {
            id: 'dresser-bold-lacquer',
            name: 'High-Gloss Accent Chest',
            tagline: 'Dramatic saturated statement dresser',
            w: 56,
            d: 20,
            h: 34,
            styleTags: ['eclectic', 'bold', 'dramatic'],
            finishOptions: ['ebony', 'cobalt-pop', 'crimson-pop'],
            buildParts: (f) => dresserParts(56, 20, 34, f),
          },
        ],
      },
      {
        id: 'art',
        label: 'Over-Bed Art',
        archetype: 'wall-art',
        category: 'decor',
        x: 58,
        y: 3,
        z: 52,
        defaultOptionId: 'bedart-horizon-mist',
        defaultFinishId: 'light-oak',
        options: [
          {
            id: 'bedart-horizon-mist',
            name: 'Mist Horizon Seascape Triptych',
            tagline: 'Soft watercolors echoing coastal mist and warm sand',
            w: 52,
            d: 2,
            h: 26,
            styleTags: ['coastal', 'spa', 'calm', 'tranquil'],
            finishOptions: ['light-oak', 'linen-white', 'sand', 'mist-blue'],
            buildParts: (f) => artParts(52, 2, 26, f, { triptych: true }),
          },
          {
            id: 'bedart-arched-mirror',
            name: 'Warm Wood Arched Mirror',
            tagline: 'Bounces candlelight and soft lamp glow across the room',
            w: 38,
            d: 2,
            h: 32,
            xOffset: 7,
            styleTags: ['coastal', 'spa', 'warm-modern', 'calm'],
            finishOptions: ['light-oak', 'brass', 'linen-white', 'walnut'],
            buildParts: (f) => artParts(38, 2, 32, f, { mirror: true }),
          },
          {
            id: 'bedart-bold-graphic',
            name: 'Electric Geometric Print',
            tagline: 'High-energy abstract graphic print',
            w: 44,
            d: 2,
            h: 28,
            xOffset: 4,
            styleTags: ['eclectic', 'bold'],
            finishOptions: ['crimson-pop', 'cobalt-pop', 'matte-black'],
            buildParts: (f) => artParts(44, 2, 28, f),
          },
        ],
      },
    ],
  },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));

export function getChallenge(challengeId) {
  return CHALLENGE_BY_ID[challengeId] || CHALLENGES[0];
}
