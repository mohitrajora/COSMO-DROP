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

### Milestone 4 — Scoring, HUD and save data
- Merge score is based on the resulting tier's configured point value.
- Combos start at x1, increase for merges within 1.2 seconds, and cap at x5.
- Combo state resets after 1.2 seconds without a merge.
- Score counts up smoothly; merge points and combo feedback float above the planets.
- The evolution strip highlights the highest tier reached.
- Structured local save stores best score, mute preference, music preference and tutorial-seen flag.
- Existing `cosmo-best` records are migrated into the structured save without losing the high score.
- Storage is guarded so restricted browser/iframe storage cannot crash gameplay.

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

The Playwright suite covers physics, mouse/touch/keyboard controls, rapid clicks, all 11 tier textures, simultaneous merges, chain reactions, Supernova, scoring and combo rules, HUD count-up, and save persistence.

## Deployment

GitHub Actions builds the game, runs the Chromium browser suite, then deploys the `dist/` artifact to GitHub Pages on pushes to `main`.

Live build: https://mohitrajora.github.io/COSMO-DROP/
