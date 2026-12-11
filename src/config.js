// Central tuning values. Gameplay-specific values will be added in later milestones.
export const GAME = {
  width: 720,
  height: 1280,
  background: 0x080b20,
  scaleMode: 'FIT',
  autoCenter: 'CENTER_BOTH',
  render: {
    antialias: true,
    roundPixels: false,
    pixelArt: false,
  },
  backgroundStars: {
    farCount: 90,
    midCount: 48,
    nearCount: 22,
    farSpeed: 0.08,
    midSpeed: 0.18,
    nearSpeed: 0.32,
  },
  menu: {
    titleY: 330,
    playY: 770,
    bestY: 900,
    instructionsY: 1085,
    buttonWidth: 390,
    buttonHeight: 112,
  },
};

export const COLORS = {
  ink: 0x080b20,
  panel: 0x151b3d,
  panelEdge: 0x6673c8,
  white: 0xf5f7ff,
  muted: 0xaeb7dc,
  cyan: 0x76e7ff,
  violet: 0x9a7bff,
  pink: 0xff83c8,
  gold: 0xffd978,
};
