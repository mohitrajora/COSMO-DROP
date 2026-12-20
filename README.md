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

### Milestone 5 — Danger line, Game Over and pause
- Dashed danger line at Y=440.
- Freshly dropped planets are ignored for 1.5 seconds; only settled planets below the configured speed threshold count toward overflow.
- A planet must remain continuously above the danger line for 2.5 seconds; leaving the line or moving too fast resets its timer.
- The danger warning starts after 1 second, with a pulsing line and blinking overlapping planet.
- Game Over presents final score, best score, a NEW BEST badge when earned, and working Play Again / Main Menu actions.
- Pause provides separate Resume, Restart and Menu controls, with keyboard shortcuts.
- Scene shutdown safely unregisters Matter listeners even when Phaser has already torn down the Matter world.

### Milestone 6 — Juice pass
- Added bounded particle, impact-ring and floating-text pools.
- Added an elastic spawn pop and visual-only merge squash/stretch using separate images above unchanged Matter bodies.
- Added three drifting, twinkling star layers and a temporary radial star-warp effect after large merges.
- Added camera zoom punch for tier 7+ merges and increasing screen shake for tier 8+ merges.
- Added subtle idle breathing once planets have settled.
- Added one-time floor-contact dust puffs and a size-scaled synthesized thud.
- Added a 60 ms Matter hit-stop on Supernova.
- Kept all particle and floating-text counts bounded for predictable performance.

### Milestone 7 — Audio system
- Added a shared Web Audio manager with separate master, SFX and music gain stages.
- Added synthesized drop whoosh, size-scaled floor thud, pentatonic merge pop, combo chime, power-up cues, Supernova boom, descending Game Over tones and UI clicks.
- Added an optional generative ambient pad with a looping chord progression and an independent menu toggle.
- AudioContext creation/resume is tied to user input; mute and music settings persist separately.
- Audio suspends on tab hiding, window blur and ad playback; `setAdPlaying()` is ready for the CrazyGames SDK milestone.


### Milestone 8 — Power-ups
- SHAKE and VACUUM start with one charge each; each type is capped at three charges.
- Every 2,000 points awards one random charge among power-ups that are not at cap. Rewards reached while both power-ups are capped are discarded.
- SHAKE applies an impulse to all active planets and uses keyboard shortcut `1`.
- VACUUM removes every Stardust and Asteroid (Tier 1 and Tier 2) planet without awarding points, with a visual suction effect; it uses keyboard shortcut `2`.
- Power-up buttons update their charge counters and visibly grey out when empty.

### Milestone 9 — CrazyGames SDK v3
- Loads the official SDK v3 script and initializes it alongside Phaser boot; the menu is playable immediately, and lifecycle events requested before SDK readiness are replayed when it connects. Missing, disabled or failed SDK initialization never blocks local play.
- Calls loadingStart during boot and loadingStop when the menu is ready.
- Reports gameplayStart/gameplayStop at game start, manual pause/resume, game over and return to menu. Window blur and tab hiding still auto-pause locally without duplicating portal focus events.
- Calls happytime on a new best score and on Supernova.
- Requests a midgame ad only from Play Again after Game Over. The SDK controls its own three-minute cooldown; ad callbacks, errors and timeouts all return safely to a fresh run.
- Adds WATCH AD TO REVIVE on Game Over when rewarded ads are available. Only adFinished grants the revive; it removes the top two rows above the danger line and resumes the same run. Failed, unavailable or timed-out ads never grant a reward.
- Uses the CrazyGames Data Module as the primary save store when enabled, with a guarded migration of existing local progress and localStorage fallback when the SDK/data module is unavailable.
- Respects the portal muteAudio setting as an override of the game's own sound toggle and suspends/resumes audio around video ads.

**CrazyGames submission setup:** enable the Progress Save / Data Module option in the submission flow. If it remains disabled, the SDK throws and the game falls back to localStorage. Validate ads and progress saves in the CrazyGames Preview tool before publishing.

### Milestone 10 — Final QA and release package
- Added a CI build audit that requires a root `dist/index.html`, relative asset references, the official CrazyGames SDK v3 loader, no source maps/symlinks, no more than 1,500 files, and a total uncompressed `dist/` size strictly below 5 MB.
- Added release smoke coverage for CrazyGames iframe dimensions, compact portrait and rotated mobile viewports, touch dropping, blocked context-menu/wheel/gesture events, and an 80-planet scene load.
- GitHub Actions now creates a `cosmo-drop-crazygames.zip` artifact from the contents of `dist/`; `index.html` is at the ZIP root.
- Automated tests use a mocked SDK. Actual CrazyGames ad inventory, Progress Save behavior and device performance still require validation in the CrazyGames Preview tool on real target devices.

### Milestone 11 — Cosmic Events and CrazyGames v3 readiness
- Added timed Cosmic Events to make each run less predictable while keeping the core drop-and-merge loop intact.
- Every event has a 3-second visual warning before the physics changes. The first event is scheduled after 24 seconds of active gameplay.
- **Gravity Surge** applies a short, announced horizontal pull. Its direction alternates between later Gravity Surge events.
- **Low-Gravity Drift** temporarily reduces vertical gravity, changing fall speed and stack timing.
- Each event lasts 6.5 seconds, then restores normal gravity. Events pause with gameplay and reset safely on Game Over or scene shutdown.
- Escape is not captured by the game so CrazyGames can use it to exit fullscreen. P pauses/resumes, R restarts from pause/Game Over, Q returns to the menu from pause/Game Over, and M toggles mute.

### V3 platform QA
- Responsive browser tests now cover all ten iframe sizes listed in the current CrazyGames gameplay requirements, plus compact portrait and rotated-phone sizes, at device pixel ratio 1.
- CI tests Cosmic Event warning, effect, expiry and gravity restoration, as well as Escape/P/Q/M keyboard behavior.
- A dedicated v3 workflow builds the production game, audits the upload bundle, runs the complete Chromium Playwright suite, and packages both a preview build and a CrazyGames upload ZIP.
- Automated tests still cannot validate live ad inventory, real Data Module account sync, device thermals, or performance on an actual 4 GB Chromebook / Android handset. Those remain explicit Preview and device checks.

## Review follow-up improvements

- CrazyGames SDK initialization is non-blocking; the menu is created before slow SDK initialization completes.
- Spawn weights gradually shift from `[34, 28, 20, 12, 6]` to `[24, 24, 22, 18, 12]` between 500 and 5,000 score, increasing pressure by making larger planets more frequent.
- The highest planet tier reached is saved locally and through the Data Module. The menu shows the personal-best planet and the next target: Saturn, Sun, then Black Hole.
- First-time players see a short, one-time controls hint when their first run begins.
- Vite's chunk warning is set to the measured Phaser bundle size; the independent release audit still enforces the strict 5 MB total bundle limit.

Real-device Android frame-rate measurements and live CrazyGames Preview ad/save checks remain manual release checks. The new progression work has browser regression coverage, but difficulty balance should still be reviewed through actual play sessions.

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

The Playwright suite covers physics, mouse/touch/keyboard controls, rapid clicks, all 11 tier textures, simultaneous merges, chain reactions, Supernova, scoring and combo rules, power-up reward thresholds and caps, SHAKE/VACUUM shortcuts and behavior, disabled power-up states, CrazyGames SDK lifecycle and data persistence, portal mute priority, midgame-ad restart, rewarded revive success/failure, HUD count-up, and save persistence.

## CrazyGames upload checklist

1. Download the **COSMO-DROP-CrazyGames-Upload.zip** release package. Do not re-zip the outer GitHub Actions artifact wrapper; upload the game ZIP whose root contains `index.html` and the `assets/` folder.
2. In the CrazyGames developer portal, create or open the HTML5 game submission and upload the ZIP as the game build.
3. Set the game orientation to **Portrait** and enable **Progress Save / Data Module** in the submission settings.
4. Open the CrazyGames Preview tool and follow [`docs/CRAZYGAMES_PREVIEW_QA.md`](docs/CRAZYGAMES_PREVIEW_QA.md). Verify the game loads without console errors, gameplay starts/stops correctly, fullscreen Escape remains platform-controlled, and saved best score and audio preferences persist after reload.
5. Test the **Play Again** midgame ad only after Game Over, and test **WATCH AD TO REVIVE**. Confirm that a failed or unavailable rewarded ad does not grant a revive.
6. Test on at least one real Android phone and one desktop browser. Check portrait layout, touch dropping, pause/mute controls, audio behavior, and orientation changes before publishing.

The automated 80-planet test is a runtime-stability smoke test; it is not a substitute for measuring frame rate on target devices. The automated ad tests use a mocked CrazyGames SDK, so real ad inventory and Data Module behavior must be confirmed in Preview.

## Deployment

GitHub Actions builds the game, runs the Chromium browser suite, then deploys the `dist/` artifact to GitHub Pages on pushes to `main`.

Live build: https://mohitrajora.github.io/COSMO-DROP/
