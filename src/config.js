// Central settings. Keep game-wide tuning values here rather than scattering them
// through scenes. Gameplay and tier-specific values are added in later milestones.
export const GAME = {
  width: 720,
  height: 1280,
  background: 0x090d25,
  physics: {
    gravityY: 1,
    positionIterations: 8,
    velocityIterations: 6,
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
