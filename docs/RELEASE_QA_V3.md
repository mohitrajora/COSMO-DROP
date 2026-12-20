# COSMO DROP v3 — Release QA checklist

This checklist separates browser automation from checks that require a physical device or the CrazyGames Developer Portal. Do not mark the latter complete based only on Playwright emulation.

## Automated checks

Run locally:

```bash
npm install
npm run build
node scripts/qa-build.mjs
npx playwright install chromium
npm run test:e2e
```

The v3 GitHub Actions workflow runs the same build, release-bundle audit and Chromium suite on every push to `feature/cosmic-events-v3`.

## Physical device matrix

| Device | Suggested test size | What to verify |
|---|---:|---|
| Android, lower/mid-range, 4 GB RAM | 360 × 800 or device native | First load, touch aiming, drops, stacking, Cosmic Events, audio and sustained play |
| Recent Android phone | 393 × 873 or device native | High-DPI rendering, touch accuracy, portrait layout, pause/resume and event timing |
| iPhone Safari | 390 × 844 or device native | Safe viewport fit, touch controls, sound unlock, background/foreground behavior |
| Desktop Chrome | 1366 × 768 | Mouse aiming, keyboard controls, fullscreen, audio, ad lifecycle |
| Chromebook / lower-power laptop | 1365 × 768 | Longer session, 30+ planet pile, frame pacing and browser console |

Use actual device native resolutions where possible. The listed sizes are test targets, not device requirements.

## Gameplay acceptance

- [ ] New player can start with one obvious action and understand drag/aim/release.
- [ ] A normal run remains responsive as the planet stack grows.
- [ ] Low Gravity visibly slows falling while active, then restores normal gravity.
- [ ] Gravity Surge visibly increases falling speed while active, then restores normal gravity.
- [ ] Solar Wind visibly nudges moving planets horizontally; the next Solar Wind uses the opposite direction.
- [ ] Cosmic Events stop counting down while the game is paused and do not continue after Game Over.
- [ ] Event status chip stays readable and does not cover the drop preview or controls.
- [ ] No planets pass through the physical floor or chamber walls.
- [ ] No sustained frame-rate collapse, severe input delay, or audio crackle during a 5-minute session.
- [ ] No browser console errors or unhandled promise rejections.

Record device model, OS/browser version, screen size, approximate frame rate during normal play and with a crowded stack, and any reproducible issue.

## Browser / portal controls

- [ ] Escape exits CrazyGames fullscreen and does not pause or navigate the game.
- [ ] P pauses/resumes; R restarts; M returns to menu.
- [ ] Tab switching / window blur pauses safely and resumes without a stuck physics world.
- [ ] The portal's own fullscreen control works; the game does not draw a competing fullscreen button.
- [ ] Touch controls still work after rotating the device and returning to portrait.

## CrazyGames Preview tool — requires developer portal access

1. Upload the v3 game ZIP with `index.html` at the archive root.
2. Set the orientation to Portrait and confirm the title, description, instructions, cover and trailer match the actual game.
3. Enable Progress Save / Data Module when the submission flow requires the full SDK integration.
4. In Preview, verify SDK initialization, loadingStart/loadingStop, gameplayStart/gameplayStop, portal mute, and persistence of best score / best planet after reload.
5. Test a filled and an unfilled midgame ad. The game must stay paused while an ad is requested or shown and resume safely on adError.
6. Test a successful rewarded revive and a failed/unfilled rewarded ad. Only adFinished may grant the revive.
7. Check the Preview QA output and resolve every blocking item before resubmission.

## Submission gate

Do not resubmit until:
- the v3 CI workflow is green;
- the physical device matrix has been run and results recorded;
- the CrazyGames Preview tool has been run with the actual submission build;
- ad, mute and Data Module behavior have been confirmed in that environment.

A Playwright mobile context is a browser emulation, not proof that a physical Android or iOS device passed.
