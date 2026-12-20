# COSMO DROP — CrazyGames Preview and device QA

This checklist is the manual release gate for v3. Automated CI covers the production build, bundle validation, gameplay regression suite, keyboard behavior and responsive iframe bounds. It does **not** replace live Preview testing or measurements on physical devices.

## Before uploading

- [ ] Use the cosmo-drop-v3-crazygames-package artifact from the successful v3 GitHub Actions run.
- [ ] Upload the inner cosmo-drop-crazygames.zip file. Its root must contain index.html; do not upload the outer Actions artifact ZIP.
- [ ] Set the game orientation to **Portrait**.
- [ ] Enable **Progress Save / Data Module** in the Developer Portal if cloud progress is intended.
- [ ] Confirm the submitted game title, description, controls, cover image and trailer describe the current COSMO DROP build.

## CrazyGames Preview checks

1. Open the uploaded build in the CrazyGames Preview tool.
2. Confirm the first playable screen appears promptly, with no console errors or missing assets.
3. Confirm SDK loading events, gameplayStart, gameplayStop, and the portal mute setting behave correctly.
4. Test the pause overlay, restart, return-to-menu and fullscreen behavior. **Escape must remain available to CrazyGames to exit fullscreen**; P pauses/resumes, R restarts from pause/Game Over, Q returns to the menu from pause/Game Over, and M toggles mute.
5. Play long enough to see both Cosmic Events:
   - Gravity Surge shows its warning before pulling left/right.
   - Low-Gravity Drift shows its warning before reducing fall speed.
   - Both effects end on schedule; normal gravity returns.
   - Pause the game during a warning/event and confirm the timer/effect is frozen until resume.
6. Test the Data Module by saving a best score and audio settings, reloading, and confirming persistence. Where available, sign in on another device and verify account sync.
7. Test rewarded revive and midgame ads only when the Preview environment reports that ads are available. Confirm gameplay is blocked during an ad request/playback, adFinished grants only the intended reward, and adError/unfilled ads safely return to play. Do not treat mocked CI ad tests as proof of live ad inventory.
8. Check the browser console and network panel for uncaught errors, rejected SDK calls, missing assets or unexpected external requests.

## Physical-device matrix

- [ ] Desktop Chrome at 907×510 and 1366×768, including fullscreen entry/exit.
- [ ] Desktop Edge at a 16:9 viewport.
- [ ] One lower-powered Chromebook or laptop, ideally a 4 GB RAM device; check actual frame pacing during a crowded stack.
- [ ] One real Android phone in portrait; check touch aiming, dropping, pause controls, audio unlock, and viewport/safe-area behavior.
- [ ] Rotate the phone once and confirm the game remains visible and usable.

## Record the result

For each device, record browser/version, viewport, devicePixelRatio, approximate FPS under a normal stack and a crowded stack, console errors, and any input/audio issues. Keep the raw observations with the release notes.

## Official requirements used

- Gameplay and iframe sizes: https://docs.crazygames.com/requirements/gameplay/
- Technical requirements and device/browser support: https://docs.crazygames.com/requirements/technical/
- Quality guidelines and restricted keys: https://docs.crazygames.com/requirements/quality/
- Advertisement requirements: https://docs.crazygames.com/requirements/ads/
- Data Module and Progress Save: https://docs.crazygames.com/sdk/data/
