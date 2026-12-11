// Central game settings. Keep gameplay tuning values here.
export const GAME = {
  width: 720,
  height: 1280,
  background: 0x090d25,
  physics: {
    gravityY: 1,
    positionIterations: 8,
    velocityIterations: 6,
    restitution: 0.12,
    friction: 0.35,
    frictionAir: 0.002,
    densityPerRadius: 0.000045,
    maxVelocity: 22,
    maxMergesPerStep: 24,
    spawnedTierWeights: [34, 28, 20, 12, 6],
  },
  scoring: {
    comboWindowMs: 1200,
    maxComboMultiplier: 5,
    supernovaBonus: 500,
    countUpDurationMs: 420,
    floatingTextDurationMs: 850,
    floatingTextRisePx: 55,
  },
  danger: {
    lineY: 440,
    freshDropGraceMs: 1500,
    overflowDurationMs: 2500,
  },
  backgroundStars: {
    farCount: 105,
    midCount: 58,
    nearCount: 26,
    farSpeed: 0.07,
    midSpeed: 0.15,
    nearSpeed: 0.26,
  },
  menu: {
    titleY: 350,
    playY: 810,
    bestY: 955,
    instructionsY: 1080,
    buttonWidth: 400,
    buttonHeight: 112,
  },
};

export const PLANET_TIERS = [
  { name: 'Stardust', r: 14, color: '#FFE9A8', accent: '#FFC94D', points: 1, style: 'stardust' },
  { name: 'Asteroid', r: 20, color: '#B9A58F', accent: '#7B6A58', points: 3, style: 'asteroid' },
  { name: 'Moon', r: 28, color: '#E6E6EE', accent: '#9A9AAE', points: 6, style: 'moon' },
  { name: 'Mars', r: 36, color: '#FF8A5B', accent: '#C2412D', points: 10, style: 'mars' },
  { name: 'Earth', r: 45, color: '#4DA3FF', accent: '#2E8B57', points: 15, style: 'earth' },
  { name: 'Neptune', r: 56, color: '#5B7CFF', accent: '#2A3FA8', points: 21, style: 'neptune' },
  { name: 'Saturn', r: 68, color: '#F2D08A', accent: '#C99A4A', points: 28, style: 'saturn' },
  { name: 'Jupiter', r: 82, color: '#E8B88A', accent: '#B5683F', points: 36, style: 'jupiter' },
  { name: 'Sun', r: 96, color: '#FFD34D', accent: '#FF7A00', points: 45, style: 'sun' },
  { name: 'Neutron Star', r: 110, color: '#9FFFFF', accent: '#3A7BFF', points: 55, style: 'neutron' },
  { name: 'Black Hole', r: 125, color: '#080812', accent: '#8A2BE2', points: 66, style: 'blackhole' },
];

export const COLORS = {
  ink: 0x090d25,
  panel: 0x171d49,
  panelEdge: 0x6978dc,
  white: 0xf7f8ff,
  muted: 0xaeb9e5,
  cyan: 0x8feaff,
  violet: 0x927cff,
  pink: 0xff83c8,
  gold: 0xffd978,
};
