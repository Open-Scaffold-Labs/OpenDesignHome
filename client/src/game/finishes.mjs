// Equal-access finishes & surface catalog for Open Design Home Room Challenges.
// Every finish is unlocked and free for every player — zero currency or paywalls.

export const ITEM_FINISHES = {
  'light-oak': {
    id: 'light-oak',
    name: 'Light Oak',
    hex: '#d4b483',
    accentHex: '#bfa06e',
    kind: 'wood',
    roughness: 0.68,
    metalness: 0.02,
    styleTags: ['scandinavian', 'warm-minimal', 'coastal', 'airy'],
  },
  walnut: {
    id: 'walnut',
    name: 'American Walnut',
    hex: '#6d4c35',
    accentHex: '#523724',
    kind: 'wood',
    roughness: 0.56,
    metalness: 0.04,
    styleTags: ['warm-modern', 'modern', 'mid-century', 'inviting'],
  },
  ebony: {
    id: 'ebony',
    name: 'Ebony Ash',
    hex: '#2c2926',
    accentHex: '#1f1d1b',
    kind: 'wood',
    roughness: 0.52,
    metalness: 0.06,
    styleTags: ['modern', 'warm-modern', 'dramatic'],
  },
  'linen-white': {
    id: 'linen-white',
    name: 'Linen White',
    hex: '#f1ece1',
    accentHex: '#e2d9c8',
    kind: 'fabric',
    roughness: 0.9,
    metalness: 0.0,
    styleTags: ['scandinavian', 'coastal', 'spa', 'warm-modern', 'airy', 'calm'],
  },
  'warm-cream': {
    id: 'warm-cream',
    name: 'Warm Cream',
    hex: '#e9decb',
    accentHex: '#d6c6ac',
    kind: 'fabric',
    roughness: 0.88,
    metalness: 0.0,
    styleTags: ['scandinavian', 'warm-modern', 'inviting', 'airy'],
  },
  sage: {
    id: 'sage',
    name: 'Soft Sage',
    hex: '#8ea189',
    accentHex: '#73876e',
    kind: 'fabric',
    roughness: 0.85,
    metalness: 0.0,
    styleTags: ['scandinavian', 'spa', 'botanical', 'airy', 'calm'],
  },
  'mist-blue': {
    id: 'mist-blue',
    name: 'Mist Blue',
    hex: '#8da9bb',
    accentHex: '#7290a4',
    kind: 'fabric',
    roughness: 0.86,
    metalness: 0.0,
    styleTags: ['coastal', 'spa', 'calm', 'tranquil'],
  },
  sand: {
    id: 'sand',
    name: 'Warm Sand',
    hex: '#cbb79c',
    accentHex: '#b49e81',
    kind: 'fabric',
    roughness: 0.84,
    metalness: 0.0,
    styleTags: ['coastal', 'spa', 'scandinavian', 'calm', 'warm-minimal'],
  },
  terracotta: {
    id: 'terracotta',
    name: 'Terracotta Clay',
    hex: '#b96548',
    accentHex: '#9a4f36',
    kind: 'ceramic',
    roughness: 0.78,
    metalness: 0.02,
    styleTags: ['warm-modern', 'earthy', 'inviting'],
  },
  brass: {
    id: 'brass',
    name: 'Brushed Brass',
    hex: '#c5a059',
    accentHex: '#a8843f',
    kind: 'metal',
    roughness: 0.3,
    metalness: 0.78,
    styleTags: ['warm-modern', 'scandinavian', 'inviting'],
  },
  'matte-black': {
    id: 'matte-black',
    name: 'Matte Black',
    hex: '#26282b',
    accentHex: '#181a1c',
    kind: 'metal',
    roughness: 0.42,
    metalness: 0.45,
    styleTags: ['warm-modern', 'modern', 'industrial'],
  },
  'cobalt-pop': {
    id: 'cobalt-pop',
    name: 'Bold Cobalt',
    hex: '#264d94',
    accentHex: '#1c3a73',
    kind: 'fabric',
    roughness: 0.82,
    metalness: 0.0,
    styleTags: ['eclectic', 'bold'],
  },
  'crimson-pop': {
    id: 'crimson-pop',
    name: 'Crimson Berry',
    hex: '#9e2b3d',
    accentHex: '#7d1f2e',
    kind: 'fabric',
    roughness: 0.82,
    metalness: 0.0,
    styleTags: ['eclectic', 'bold'],
  },
};

export const WALL_FINISHES = [
  {
    id: 'wall-chalk-white',
    name: 'Warm Chalk White',
    hex: '#f5f1e8',
    styleTags: ['scandinavian', 'warm-modern', 'coastal', 'airy'],
  },
  {
    id: 'wall-oatmeal',
    name: 'Soft Oatmeal',
    hex: '#eae0d0',
    styleTags: ['scandinavian', 'warm-modern', 'inviting'],
  },
  {
    id: 'wall-sage-mist',
    name: 'Whisper Sage',
    hex: '#dce3d8',
    styleTags: ['scandinavian', 'spa', 'airy'],
  },
  {
    id: 'wall-mist-blue',
    name: 'Coastal Mist',
    hex: '#dbe6ec',
    styleTags: ['coastal', 'spa', 'calm'],
  },
  {
    id: 'wall-warm-sand',
    name: 'Dune Sand',
    hex: '#e6d9c6',
    styleTags: ['coastal', 'spa', 'calm', 'warm-minimal'],
  },
  {
    id: 'wall-charcoal',
    name: 'Deep Charcoal',
    hex: '#3b3e44',
    styleTags: ['dramatic', 'industrial'],
  },
  {
    id: 'wall-terracotta',
    name: 'Baked Clay',
    hex: '#c37b5d',
    styleTags: ['earthy', 'bold'],
  },
];

export const FLOOR_FINISHES = [
  {
    id: 'floor-light-oak',
    name: 'Pale Nordic Oak',
    hex: '#d8bf99',
    roughness: 0.72,
    styleTags: ['scandinavian', 'coastal', 'airy', 'calm'],
  },
  {
    id: 'floor-honey-oak',
    name: 'Natural Honey Oak',
    hex: '#be986b',
    roughness: 0.68,
    styleTags: ['warm-modern', 'scandinavian', 'inviting'],
  },
  {
    id: 'floor-walnut',
    name: 'Smoked Walnut',
    hex: '#6a4b34',
    roughness: 0.62,
    styleTags: ['warm-modern', 'modern', 'inviting'],
  },
  {
    id: 'floor-limestone',
    name: 'Honed Sand Limestone',
    hex: '#d2c6b2',
    roughness: 0.78,
    styleTags: ['coastal', 'spa', 'warm-modern', 'calm'],
  },
  {
    id: 'floor-slate',
    name: 'Charcoal Slate',
    hex: '#4c5056',
    roughness: 0.74,
    styleTags: ['industrial', 'dramatic'],
  },
];

export const WALL_FINISH_BY_ID = Object.fromEntries(WALL_FINISHES.map((f) => [f.id, f]));
export const FLOOR_FINISH_BY_ID = Object.fromEntries(FLOOR_FINISHES.map((f) => [f.id, f]));

export function getItemFinish(finishId) {
  return ITEM_FINISHES[finishId] || ITEM_FINISHES['linen-white'];
}

export function getWallFinish(finishId) {
  return WALL_FINISH_BY_ID[finishId] || WALL_FINISHES[0];
}

export function getFloorFinish(finishId) {
  return FLOOR_FINISH_BY_ID[finishId] || FLOOR_FINISHES[0];
}
