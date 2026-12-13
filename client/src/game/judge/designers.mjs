// Transparent AI Designers & Studio League Ranking — pure deterministic tier system.
// Ported from Open-Scaffold-Labs/open-design-studio (src/lib/rivals.js,
// src/lib/exemplars.js, src/lib/judge.js personas).
//
// Every AI Designer submits a published fixed design built from the exact same
// equal-access catalog and scored by the exact same deterministic judge — zero
// invented scores, zero fake human voters, zero hidden modifiers.

export const LEAGUE_METHODOLOGY_NOTE =
  'Same catalog, same judge, scores computed in your browser.';

export const AI_DESIGNERS = [
  {
    id: 'apprentice',
    tier: 'Apprentice',
    tierOrder: 1,
    name: 'Milo',
    title: 'Apprentice Designer',
    tagline: 'Still learning palette restraint and furniture clearances.',
    badgeColor: '#9c7d5c',
    designs: {
      'sunlit-living': {
        challengeId: 'sunlit-living',
        wallFinishId: 'wall-charcoal',
        floorFinishId: 'floor-slate',
        slots: {
          rug: { optionId: 'rug-small-runner', finishId: 'crimson-pop' },
          sofa: { optionId: 'sofa-tufted-modern', finishId: 'crimson-pop' },
          'coffee-table': { optionId: 'table-tall-trunk', finishId: 'ebony' },
          chair: { optionId: 'chair-club-bulky', finishId: 'cobalt-pop' },
          lamp: { optionId: 'lamp-cool-spot', finishId: 'matte-black' },
          art: { optionId: 'art-bold-pop', finishId: 'cobalt-pop' },
          plant: { optionId: 'plant-meadow-grass', finishId: 'terracotta' },
        },
      },
      'warm-modern-kitchen': {
        challengeId: 'warm-modern-kitchen',
        wallFinishId: 'wall-mist-blue',
        floorFinishId: 'floor-slate',
        slots: {
          perimeter: { optionId: 'cab-bold-lacquer', finishId: 'cobalt-pop' },
          island: { optionId: 'island-mega-double', finishId: 'cobalt-pop' },
          stools: { optionId: 'stools-bold-cafe', finishId: 'crimson-pop' },
          pendants: { optionId: 'pendant-cool-cage', finishId: 'ebony' },
          runner: { optionId: 'runner-bold-band', finishId: 'cobalt-pop' },
          'coffee-bar': { optionId: 'station-rolling-cart', finishId: 'matte-black' },
        },
      },
      'tranquil-bedroom': {
        challengeId: 'tranquil-bedroom',
        wallFinishId: 'wall-terracotta',
        floorFinishId: 'floor-slate',
        slots: {
          rug: { optionId: 'bedrug-bold-statement', finishId: 'crimson-pop' },
          bed: { optionId: 'bed-heavy-sleigh', finishId: 'crimson-pop' },
          nightstands: { optionId: 'ns-tall-chests', finishId: 'ebony' },
          'bedside-lamps': { optionId: 'bedlamp-cool-clamp', finishId: 'matte-black' },
          pendant: { optionId: 'bedpend-cool-track', finishId: 'matte-black' },
          dresser: { optionId: 'dresser-bold-lacquer', finishId: 'cobalt-pop' },
          art: { optionId: 'bedart-bold-graphic', finishId: 'crimson-pop' },
        },
      },
    },
  },
  {
    id: 'stylist',
    tier: 'Stylist',
    tierOrder: 2,
    name: 'Clara',
    title: 'Studio Stylist',
    tagline: 'Cohesive eye for palette and comfort with occasional bold experiments.',
    badgeColor: '#5c7c69',
    designs: {
      'sunlit-living': {
        challengeId: 'sunlit-living',
        wallFinishId: 'wall-warm-sand',
        floorFinishId: 'floor-walnut',
        slots: {
          rug: { optionId: 'rug-plush-cloud', finishId: 'sand' },
          sofa: { optionId: 'sofa-tufted-modern', finishId: 'walnut' },
          'coffee-table': { optionId: 'table-stone-plinth', finishId: 'ebony' },
          chair: { optionId: 'chair-boucle-barrel', finishId: 'mist-blue' },
          lamp: { optionId: 'lamp-tripod-wood', finishId: 'walnut' },
          art: { optionId: 'art-linen-relief', finishId: 'walnut' },
          plant: { optionId: 'plant-fiddle-fig', finishId: 'terracotta' },
        },
      },
      'warm-modern-kitchen': {
        challengeId: 'warm-modern-kitchen',
        wallFinishId: 'wall-sage-mist',
        floorFinishId: 'floor-light-oak',
        slots: {
          perimeter: { optionId: 'cab-shaker-classic', finishId: 'sage' },
          island: { optionId: 'island-open-chef', finishId: 'light-oak' },
          stools: { optionId: 'stools-saddle-wood', finishId: 'light-oak' },
          pendants: { optionId: 'pendant-linear-brass', finishId: 'brass' },
          runner: { optionId: 'runner-vintage-warm', finishId: 'terracotta' },
          'coffee-bar': { optionId: 'station-rolling-cart', finishId: 'brass' },
        },
      },
      'tranquil-bedroom': {
        challengeId: 'tranquil-bedroom',
        wallFinishId: 'wall-oatmeal',
        floorFinishId: 'floor-walnut',
        slots: {
          rug: { optionId: 'bedrug-braided-jute', finishId: 'warm-cream' },
          bed: { optionId: 'bed-canopy-airy', finishId: 'warm-cream' },
          nightstands: { optionId: 'ns-coastal-fluted', finishId: 'walnut' },
          'bedside-lamps': { optionId: 'bedlamp-brass-sconce', finishId: 'brass' },
          pendant: { optionId: 'bedpend-woven-dome', finishId: 'warm-cream' },
          dresser: { optionId: 'dresser-coastal-6', finishId: 'walnut' },
          art: { optionId: 'bedart-arched-mirror', finishId: 'walnut' },
        },
      },
    },
  },
  {
    id: 'principal',
    tier: 'Principal',
    tierOrder: 3,
    name: 'Soren',
    title: 'Principal Designer',
    tagline: 'Editorial precision across proportion, daylight, and material harmony.',
    badgeColor: '#a67b44',
    designs: {
      'sunlit-living': {
        challengeId: 'sunlit-living',
        wallFinishId: 'wall-oatmeal',
        floorFinishId: 'floor-light-oak',
        slots: {
          rug: { optionId: 'rug-8x10-weave', finishId: 'warm-cream' },
          sofa: { optionId: 'sofa-linen-deep', finishId: 'linen-white' },
          'coffee-table': { optionId: 'table-stone-plinth', finishId: 'sand' },
          chair: { optionId: 'chair-wish-oak', finishId: 'terracotta' },
          lamp: { optionId: 'lamp-linen-arc', finishId: 'brass' },
          art: { optionId: 'art-linen-relief', finishId: 'walnut' },
          plant: { optionId: 'plant-olive-tree', finishId: 'linen-white' },
        },
      },
      'warm-modern-kitchen': {
        challengeId: 'warm-modern-kitchen',
        wallFinishId: 'wall-oatmeal',
        floorFinishId: 'floor-honey-oak',
        slots: {
          perimeter: { optionId: 'cab-flat-walnut', finishId: 'walnut' },
          island: { optionId: 'island-open-chef', finishId: 'walnut' },
          stools: { optionId: 'stools-saddle-wood', finishId: 'light-oak' },
          pendants: { optionId: 'pendant-dome-trio', finishId: 'matte-black' },
          runner: { optionId: 'runner-vintage-warm', finishId: 'terracotta' },
          'coffee-bar': { optionId: 'station-rolling-cart', finishId: 'brass' },
        },
      },
      'tranquil-bedroom': {
        challengeId: 'tranquil-bedroom',
        wallFinishId: 'wall-warm-sand',
        floorFinishId: 'floor-light-oak',
        slots: {
          rug: { optionId: 'bedrug-woven-wool', finishId: 'sand' },
          bed: { optionId: 'bed-slatted-spa', finishId: 'mist-blue' },
          nightstands: { optionId: 'ns-coastal-fluted', finishId: 'walnut' },
          'bedside-lamps': { optionId: 'bedlamp-brass-sconce', finishId: 'brass' },
          pendant: { optionId: 'bedpend-woven-dome', finishId: 'sand' },
          dresser: { optionId: 'dresser-coastal-6', finishId: 'walnut' },
          art: { optionId: 'bedart-arched-mirror', finishId: 'light-oak' },
        },
      },
    },
  },
];

/**
 * Evaluates all three AI Designers on a challenge using the exact same `scoreFn`.
 */
export function evaluateAiDesigners(challenge, scoreFn) {
  return AI_DESIGNERS.map((designer) => {
    const publishedDesign = designer.designs[challenge.id];
    const result = scoreFn(publishedDesign, challenge);
    return {
      id: designer.id,
      name: designer.name,
      tier: designer.tier,
      tierOrder: designer.tierOrder,
      title: designer.title,
      tagline: designer.tagline,
      badgeColor: designer.badgeColor,
      isPlayer: false,
      total: result.total,
      subScores: result.subScores,
      design: publishedDesign,
    };
  });
}

/**
 * Determines the player's earned tier badge based on beating the real judged
 * scores of Apprentice, Stylist, and Principal.
 */
export function determineTierRanking(playerTotal, aiRows) {
  const byTier = Object.fromEntries(aiRows.map((row) => [row.id, row]));
  const apprentice = byTier.apprentice;
  const stylist = byTier.stylist;
  const principal = byTier.principal;

  if (principal && playerTotal >= principal.total) {
    return {
      key: 'principal',
      label: 'Principal Tier',
      headline:
        playerTotal > principal.total
          ? `You out-designed ${principal.name} the Principal!`
          : `You matched ${principal.name} the Principal!`,
      beatenTiers: ['Apprentice', 'Stylist', 'Principal'],
      nextTarget: null,
    };
  }
  if (stylist && playerTotal >= stylist.total) {
    return {
      key: 'stylist',
      label: 'Stylist Tier',
      headline: `You out-designed ${stylist.name} the Stylist!`,
      beatenTiers: ['Apprentice', 'Stylist'],
      nextTarget: principal ? { name: principal.name, tier: principal.tier, score: principal.total } : null,
    };
  }
  if (apprentice && playerTotal >= apprentice.total) {
    return {
      key: 'apprentice',
      label: 'Apprentice Tier',
      headline: `You out-designed ${apprentice.name} the Apprentice!`,
      beatenTiers: ['Apprentice'],
      nextTarget: stylist ? { name: stylist.name, tier: stylist.tier, score: stylist.total } : null,
    };
  }
  return {
    key: 'rising',
    label: 'Rising Designer',
    headline: `Great first pass — ${apprentice?.name || 'Apprentice'} (${apprentice?.total ?? 60}) is right ahead!`,
    beatenTiers: [],
    nextTarget: apprentice ? { name: apprentice.name, tier: apprentice.tier, score: apprentice.total } : null,
  };
}

/**
 * Builds the transparent Studio League standings table for a challenge,
 * ranking the player's submitted score, optional previous personal best, and
 * all three AI Designers by deterministic score descending.
 */
export function buildStudioLeague(challenge, playerResult, scoreFn, previousBest = null) {
  const aiRows = evaluateAiDesigners(challenge, scoreFn);
  const rows = [
    ...aiRows,
    {
      id: 'player-current',
      name: 'You (This Room)',
      tier: playerResult.tier?.label || 'Your Entry',
      tierOrder: 4,
      title: 'Your current submission',
      isPlayer: true,
      isCurrent: true,
      total: playerResult.total,
      subScores: playerResult.subScores,
    },
  ];

  if (
    previousBest &&
    typeof previousBest.total === 'number' &&
    Array.isArray(previousBest.subScores) &&
    Math.abs(previousBest.total - playerResult.total) > 0.05
  ) {
    rows.push({
      id: 'player-best',
      name: 'Your Previous Best',
      tier: previousBest.tierLabel || 'Personal Best',
      tierOrder: 0,
      title: 'Saved in this browser',
      isPlayer: true,
      isPreviousBest: true,
      total: previousBest.total,
      subScores: previousBest.subScores,
    });
  }

  rows.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  return {
    methodology: LEAGUE_METHODOLOGY_NOTE,
    rows: rows.map((row, idx) => ({ ...row, rank: idx + 1 })),
  };
}
