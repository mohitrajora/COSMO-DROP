# COSMO DROP

COSMO DROP is a portrait 720×1280 drop-and-merge space puzzle built with Phaser 3.90.0, Matter.js and Vite. Planet artwork and sound effects are generated in code; no external game art assets are required.

## Milestones completed

### Milestone 1 — Project foundation
- Vite + Phaser 3.90.0 setup.
- Responsive portrait canvas, centered FIT scaling and space-gradient page background.
- Animated starfield, drifting planets and menu screen.

### Milestone 2 — Physics and dropping
- Matter.js chamber, gravity and dropper.
- Mouse, touch and keyboard controls.
- Current/NEXT planet queue, cooldown and bounded rapid-click queue.

### Milestone 3 — Planet tiers and merge system
- Eleven procedurally generated tiers: Stardust, Asteroid, Moon, Mars, Earth, Neptune, Saturn, Jupiter, Sun, Neutron Star and Black Hole.
- Weighted selection for the five spawnable tiers.
- Matter collision pairs are queued and consumed after the physics step; bodies are reserved immediately to prevent double merges.
- Chain reactions are supported across subsequent physics steps.
- Two Black Holes are consumed together and trigger a Supernova for +500 points.
- Tier-specific collision values and velocity limits are centralized in `src/config.js`.

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

Vite outputs a relative-base `dist/` directory suitable for static hosting.

## Browser tests

```bash
npx playwright install chromium
npm run test:e2e
```

The Playwright suite covers the existing input/gameplay controls plus all 11 tier textures, simultaneous merges, chain reactions, Black Hole Supernova, rapid clicks and mobile touch.

## Deployment

GitHub Actions builds the game, runs the Chromium browser suite, then deploys the `dist/` artifact to GitHub Pages on pushes to `main`.

Live build: https://mohitrajora.github.io/COSMO-DROP/
