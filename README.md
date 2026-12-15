# MachStrike
![MachStrike main screen](screenshots/main-screen.png)

A fighter jet flight simulator for **webxdc** chat hosts, built with **Angular 22**, **SCSS**, and **Three.js**. Desktop keyboard controls and a multi-touch cockpit drive the same simulation.

## Run and package

Requires Node.js 26+ and npm.

```sh
npm install
npm start
```

`npm start` builds the app and launches **`@webxdc/webxdc-dev`**, serving `dist/machstrike-<version>.xdc` in the chat-host simulator (default UI: `http://localhost:7000`). Restart it after source changes; this deliberately previews the actual packaged app rather than `ng serve`. `npm start` packages an unoptimized development build with source maps for debugging, and reuses the current build version without incrementing it. Use `npm start -- --open` to open the simulator automatically, or `npx webxdc-dev run --help` to inspect runner options. `npm run preview -- --port 7450` serves the current version without rebuilding or incrementing it.

```sh
npm test             # flight dynamics, landing states, and combat regression tests
npm run test:diagnostics-panel:coverage  # enforce 100% component coverage
npm run test:flight-deck:coverage       # enforce 100% component TypeScript coverage
npm run test:hud:coverage               # enforce 100% HUD component TypeScript coverage
npm run test:throttle-panel:coverage    # enforce 100% throttle panel TypeScript coverage
npm run test:radar-panel:coverage       # enforce 100% radar panel TypeScript coverage
npm run test:touch-controls:coverage     # enforce 100% touch controls TypeScript coverage
npm run test:flight-manual:coverage      # enforce 100% flight manual TypeScript coverage
npm run test:briefing:coverage           # enforce 100% briefing component TypeScript coverage
npm run test:audio-settings:coverage     # enforce 100% audio settings component TypeScript coverage
npm run test:flight-dialogs:coverage     # enforce 100% flight dialogs component TypeScript coverage
npm run test:configuration-controls:coverage # enforce 100% configuration controls TypeScript coverage
npm run test:target-panel:coverage       # enforce 100% target panel TypeScript coverage
npm run test:combat-controls:coverage    # enforce 100% combat controls TypeScript coverage
npm run typecheck
npm run build        # optimized Angular build + verified ZIP-format .xdc package
```

For browser smoke coverage, run `npm start -- --port 7450`, then `npm run test:browser` in another terminal. It exercises desktop, portrait-touch, and landscape-touch layouts against the packaged app in webxdc-dev. It uses `/usr/bin/google-chrome` by default; set `CHROME_PATH` to another Chromium executable and `APP_URL` to the first instance URL if needed.

Send **`dist/machstrike-<version>.xdc`** into a Delta Chat or compatible webxdc chat and launch it there. Archive filenames replace the version's `+` with `.`: version `0.1.0+3` produces `machstrike-0.1.0.3.xdc`. Before each `npm run build` or `npm run build:debug`, the numeric build suffix increments and is retained even if compilation fails; `npm start` does not increment it. `package.json` and root metadata in `package-lock.json` retain the semver `+` build format; `public/manifest.toml`, the generated root `version.js`, and the version label shown on the mission briefing screen use the dotted form (e.g. `0.1.0.3`). Previous versioned archives are preserved. The archive has `index.html`, `manifest.toml`, `icon.png`, local bundles, and dependency license notices at its root. No runtime network, fonts, textures, models, telemetry, service workers, or CDN are required. No webxdc API is needed: each recipient plays an independent sortie; this is **not multiplayer**. Personal best scores are stored locally where the host permits storage.

## Flying

The briefing's aircraft thumbnail renders the selected 3D model and updates immediately when an aircraft option is clicked. It is rendered only on selection or resize, with no external image downloads.

Choose an aircraft in the mission briefing before launching: the **F-16 Fighting Falcon**, **F-14 Tomcat**, **F-15E Strike Eagle**, **F/A-18 Hornet**, **F-22 Raptor**, **F-35 Lightning II**, or **Northrop YF-23 Black Widow II**. Each has a distinct silhouette, finish and gameplay-balanced mass, fuel capacity, wing area, thrust, drag and angular inertia. These are simplified representations, not certified real-world performance models; variable wing sweep, thrust vectoring and radar-stealth simulation are not modeled. Weapons and controls remain shared.

Selection takes effect on the next launch; resuming an existing sortie keeps its current aircraft. Autopilot trim and thrust calculations use the active profile, and the fuel gauge scales to its capacity. The F-16 and F-22 use offline models by andertan: [F-16E/F Block 60](https://sketchfab.com/3d-models/lockheed-martin-f-16ef-fighting-falcon-d54c72e055a647ad9173e01548e50db3) and [F-22 Raptor](https://sketchfab.com/3d-models/lockheed-martin-f-22-raptor-7e7b3c372e374dda98e70208d09cfdcf). The F-14, F-15E, F/A-18 and F-35 use extracted and recolored models from [bohmerang's fighter collection](https://sketchfab.com/3d-models/free-fighter-jet-collection-low-poly-cb5966c988d9403895be89b364c2252f). All are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and scaled and oriented for the game. Control surfaces on imported models are static; gear and afterburners remain visible. Procedural versions are used if assets cannot load. The YF-23 remains a procedural approximation.

| Action | Desktop | Touch |
|---|---|---|
| Pitch | Down / S pulls up; Up / W pushes down | Drag stick down to pull up |
| Roll | Left / A; Right / D | Drag stick sideways |
| Rudder / nosewheel | Q / E | Yaw pedals |
| Flight-path trim | [ / ] lower / raise the held flight path 1° (hold to repeat); \ levels it | — |
| Throttle | Hold Shift / Ctrl, or use slider | Throttle slider |
| Gear / flaps | G / L | Gear / flaps buttons |
| Wheel brakes | Hold B | Hold BRAKE |
| Select target | Tab or click a target box | NEXT or tap a target box |
| Radar range | Z cycles 3 / 6 / 12 / 25 km (Shift+Z reverses), or click the radar | Tap the radar |
| Missile | M | FOX TWO |
| Cannon | Hold Space | Hold GUN |
| Flares | F | FLARES |
| Camera / pause | V / P or Escape | Header buttons |
| Autopilot hold / disconnect | H | AP settings, Capture & Hold / Disconnect |
| Wings-level recovery | R | AP settings, Wings Level |
| Stall recovery | T | AP settings, Stall Recovery |
| Time compression (AP only) | . faster / , slower (1× · 2× · 4× · 8× · 16×), or click ▶▶ | Tap ▶▶ beside AP, or AP settings −/+ |

The tactical radar shows home base, at the runway centre, as a blue square. When the base is outside the selected range, the square sits on the radar edge and is drawn dashed, pointing toward it. The HOME line below the radar gives the bearing and distance to base.

Use the in-game **flight manual** for instrumentation, combat, and recovery instructions. Mobile landscape gives the widest view, but portrait layouts also include all flight controls. Losing focus or hiding the app releases held inputs without pausing the simulation or disconnecting autopilot. Use **P / Esc** or the pause button to pause explicitly. Browsers and webxdc hosts may throttle or suspend background animation and audio.

Keyboard pitch and roll (arrows/WASD) use 50% steering authority for shorter steering holds; Q/E rudder remains at 25%. Holding both arrow/WASD aliases does not double the response. Touch controls retain full authority. The on-screen stick shows which directions are held, not the reduced keyboard command. A fresh opposite-direction press takes over from the previous direction (including arrow/WASD aliases). This prevents a missed key-release event in an embedded host from blocking a reversal. The overridden key must be released and pressed again to regain control; holding it does not reactivate it through key repeat. If a control remains stuck after a missed release, press and release that key, or pause/resume to clear all held inputs.

The **LOG** button opens local console diagnostics (the last 300 messages). Keyboard events, rejection reasons, control resets and one-second flight snapshots are captured even while the panel is closed. Keyboard events and outcomes, flight snapshots and host `send realtime` messages are classified as verbose. **AUTOSCROLL** follows new messages by default; turn it off to inspect earlier entries. Snapshots include held keys, running-state flags, control outputs and frame/physics-step counts. After a lockup, try arrows and WASD before pausing, then open LOG, FREEZE LOG and download the text or use SELECT ALL to copy it. Downloads may be blocked by embedded hosts. Logs are kept in memory only, cleared on reopening the app, and are not transmitted automatically.

Fresh keyboard `[keydown]` and `[keyup received]` messages include `eventTimestampMs`, `handledAtMs` (the performance clock at handler entry), `timestampClock`, `eventAgeMs`, and `trusted`. Increasing event ages of hundreds or thousands of milliseconds indicate delayed delivery after the host assigned the timestamp. `null` means the timestamp is unusable, not zero delay. Low event ages do not exclude a native host backlog before the event timestamp was assigned. Repeated keydowns are summarized in each snapshot's `repeatedKeys` (count, first and last timestamps), rather than logged individually. WebKit may reuse a press's timestamp for repeats; repeat timestamp age is **not** a reliable delivery-latency measurement.

Dock the log panel to **TOP**, **RIGHT**, **BOTTOM**, or **LEFT** using its docking buttons. Its translucent backgrounds keep the HUD visible behind the panel without fading log text or controls. The **SIZE** slider changes its height for top/bottom docks or width for left/right docks (20–85% of the game window). Dock and size selections are retained while closing and reopening the panel, until the app restarts.

For a stuck reversal in Vector, freeze and download LOG immediately after trying the opposite arrow, before reopening the app. `[keyboard outcome]` records how each fresh press was handled. Each snapshot's `repeatedKeys` also includes per-key `outcomes` and `lastEvent`, exposing repeats rejected as `repeat without held key`, focused-input events, or events received while flight was stopped, without flooding the log. Compare `keys` and `rollInput` with `appliedRoll` and the snapshot's controls and angular rates; an accepted right-arrow press should replace the held left arrow, with a positive roll command on the next physics step. `snapshotIntervalMs` shows how late the one-second callback actually ran. Include the approximate time of the reversal and whether you released left before pressing right.

Snapshots also include `frameCosts`: average simulation/audio/network, 3D draw, HUD-update and total callback times, maximum callback time and maximum frame interval, in milliseconds. These are JavaScript elapsed times, not GPU execution measurements. **LOG > DISABLE 3D > CLOSE** hides the world and skips drawing while flight, HUD, audio and weapons continue; repeat the input test, then **ENABLE 3D** to restore it. Compare separate snapshots after each mode settles. To isolate native repeat delivery on GNOME/Wayland, temporarily turn off **Repeat Keys** in desktop keyboard/accessibility settings, test held arrows and Space, then restore the original setting. Normal holds still work because the game tracks press/release, not repeats.

For a browser comparison, serve the same packaged version with `npm run preview -- --port 7450`, then run `node scripts/keyboard-latency.mjs` (optional `APP_URL` and `CHROME_PATH`). It reports fresh-event ages during repeated arrow input, frame costs with/without 3D, and checks that the cannon responds within one second in both modes. These are Playwright-generated repeats in headless Chromium, not a reproduction of native Linux/Vector keyboard delivery.

Manual pitch uses a fighter-style fly-by-wire law (`src/app/sim/fly-by-wire.ts`) once airborne. Releasing the stick holds the current flight-path angle at any speed, with bank compensation up to 60°. Pitch input commands a flight-path rate of up to 0.20 rad/s nose up or 0.15 rad/s nose down, limited to +7.5/−3 g. Hands-off flight is held below the stall angle of attack. Sustained hard pulls at low speed or low thrust can still stall. On the ground, pitch input drives the elevator directly for rotation. The HUD shows the held flight-path angle (FPA HOLD).

The touch stick has an 8% dead zone and a progressive response for fine pitch/roll adjustments near center, while retaining full authority at its edge. Sideways input commands roll, not a held bank angle: release to stop rolling and apply opposite input to level the wings. Passive directional stability opposes sideslip during manual flight as well as autopilot flight.

**Flight School** displays step-by-step instructor guidance in the existing notification area. Keyboard/touch lessons advance as you pitch up, level off, bank, roll out and adjust thrust, followed by a 12-second instrument scan, a return-and-land lesson (AP > Return & Land demonstrates it) and a second departure. Five combat drills follow against unarmed training drones: radar lock, a guns kill, a missile kill and defeating a reduced-damage training missile with flares. Ammunition, missiles and flares are replenished during drills, and using the wrong weapon relaunches the drone. Completing all 12 steps graduates the cadet. Instructions stay visible until the maneuver is performed, with contextual guidance for takeoff, configuration cleanup, stalls, low approaches, automatic flight and landing. Aircraft/action notifications temporarily take priority; guidance returns when they expire. Pausing freezes lesson progress, and a new sortie resets it. Other scenarios retain their normal communications.

Corrective instructions interrupt lessons for stalls, low descending flight, steep bank, excessive pitch/sink/speed, low airspeed, gear-down overspeed and accelerating against brakes. They explain how to recover using the current input device; lesson progress waits until the unsafe condition is corrected. Bank, pitch and sink-rate corrections are relaxed during combat drills so you can manoeuvre aggressively.

### Sorties

- **Flight school:** no hostile fighters; 12 guided steps covering flight, landing, departure and combat drills against training drones.
  ![Flight school](screenshots/flight-school.png)

- **Coastal intercept:** three armed bogeys. Choose **Easy** for gentle turns and delayed, infrequent attacks at 140 m/s (~272 kt), **Medium** for the standard speed and missile cadence, or **Hard** for faster turns and more frequent attacks. Medium is the default.

  Pilot, command, and a simulated radio-only wingman exchange text and voice chatter using prerecorded English clips generated with [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). The same radio system is available in Overwhelming Odds and Network Campaign; each network pilot hears locally simulated chatter based on their own events, not live voice from other players. The three voices work offline without browser speech voices, a speech model, or remote services. The wingman warns when a hostile missile is tracking you, interrupting other speech, and reports when tracking stops; the pilot calls out a missile hit. Command also welcomes the pilot back after a completed sortie. Voice playback uses the effects mute and volume controls; pause, menus, a crash, or changing effects volume stops the current transmission (a fatal missile hit plays its callout alongside the crash). If a clip or audio playback fails, the audio panel reports it and text remains available.

  For voice troubleshooting, open **LOG** and include **verbose**, **warning**, and **error** levels. Verbose entries describe loading and playback; errors report clip or playback failures. Level filters change the displayed, copied, and downloaded log without discarding captured entries; clearing the log removes all levels. The Kokoro license is included as `radio/LICENSE-KOKORO`.

  The available lines, voice assignments, and optional synthesis text, speed and repeated-phrase pitch are defined in `src/app/sim/radio-clips.ts`; new or changed text requires a corresponding generated clip. To regenerate clips, use Node 22.18 or later and install `kokoro-js@1.2.1` and `@huggingface/transformers@3.8.1` in a separate tools directory. Download the `config.json`, `tokenizer.json`, `tokenizer_config.json`, and `onnx/model_quantized.onnx` files from [model revision 1939ad2](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231), preserving their paths in a model directory, then run `node scripts/generate-radio-clips.mjs <tools-directory> <model-directory>` from the repository root. Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`. The repeated distress call also requires FFmpeg with the `rubberband` filter for pitch adjustment. The script verifies the model's SHA-256, uses local assets, and writes WAV files into `public/radio`. Optional filenames after the directories regenerate individual clips. Generating clips uses Kokoro's eSpeak-based phonemizer as a separate development tool; it is not shipped in the app.
- **Overwhelming odds:** five faster bogeys with more frequent missile attacks.
  ![Combat mode - overwhelming odds](screenshots/overwhelming-odds.png)

- **Network campaign:** multiplayer combat with every pilot in the chat, over the webxdc realtime channel. The briefing shows a read-only list of connected pilots and their status. Whoever presses **Launch campaign** hosts: their mode and bogey count (1, 3, 6 or 10 computer bogeys; competitive also offers 0 for pure player-versus-player) apply, and every pilot waiting in the briefing launches with them in an airborne formation, each in the aircraft they selected. A name bubble trails above every aircraft in view: the pilot's name for players, "Computer" for AI bogeys.
  - **Co-operative:** everyone fights the computer bogeys together. Wingmen show in blue, cannot be locked, and friendly cannon fire does no damage. The campaign is won when the bogeys are gone.
  - **Competitive:** every pilot for themselves. Any aircraft, player or computer, can be locked and shot; the last pilot standing wins.

  Each client is authoritative for its own jet: player missiles are flown on the victim's client (so flares work) and cannon hits are reported by the shooter. The alive pilot with the lowest address simulates the computer bogeys and hands them over if they leave or are shot down. Network campaigns run in real time: pausing does not stop the shared world, and autopilot time compression is disabled (the control shows "REAL TIME · NETWORK CAMPAIGN"). Pilots who are shot down return to mission select and can join the next launch.

Every single-player sortie can begin airborne or on runway 36. Loadout and airborne start vary by aircraft and are shown in the briefing: F-16 6 IR missiles · 640 rounds · 24 flares (3,600 ft · 320 kt); F-14 6 · 675 · 30 (4,900 ft · 350 kt); F-15E 8 · 510 · 30 (3,900 ft · 340 kt); F/A-18 6 · 578 · 28 (3,900 ft · 330 kt); F-22 8 · 480 · 24 (4,900 ft · 360 kt); F-35 6 · 400 · 24 (4,300 ft · 340 kt); YF-23 6 · 480 · 24 (4,600 ft · 360 kt). Acquisition requires the target within 9 degrees and 6.5 km for 1.8 seconds. Missiles have finite turn rate and fuel/time limits; cannon rounds use swept collision tests. Enemy missiles can be decoyed by flares within 1.6 km; separation and evasive maneuvering still matter. Neutralize every bogey, then return to the airbase. Kills score 1,000 points; a runway landing scores 500.

Landing after completing a mission (or graduating Flight School) ends the local sortie: a welcome message appears for five seconds before returning to mission select. In a network campaign, the pilot leaves the shared campaign at touchdown.

The mission briefing shows a local pilot record, saved in the host's local storage and restored on return. It counts every completed Flight School step and graduation, successful combat missions (including network victories), credited kills (including training drones), and combat shoot-downs. Personal best is the highest recorded sortie score: 1,000 points per kill, plus 500 for landing. Steps and kills are recorded immediately, and mission completion is recorded when the objective is achieved; a landing is not required. Repeated lessons and sorties count again. Accidental crashes are not shoot-downs. Use **Clear pilot record** in the briefing to reset all totals and the personal best after confirmation; if a sortie is in progress, only subsequent progress counts toward the new record. Clearing local storage also removes the record, and records are not shared across devices or hosts.

## Simulation and rendering

Computer fighters use coordinated bank-driven turns with bounded roll/pitch rates, gradual acceleration/deceleration, target-motion lead and seven-second break-away passes after close approaches. Predictive terrain clearance commands a climb instead of snapping enemies onto a fixed altitude above the runway; an actual terrain collision destroys the aircraft. Enemy meshes bank with the flight path, retract their gear, and animate procedural control surfaces and engine exhaust. Network authority updates include AI speed and bank, with legacy-message compatibility. This is a simplified flight controller, not the player's full rigid-body simulation; imported control surfaces remain static and training drones retain straight flight.

The fixed **120 Hz six-degree-of-freedom rigid body** integrates three translational and three rotational degrees of freedom, with quaternion attitude and Euler gyroscopic coupling. Body axes: +X right, +Y up, -Z forward. Forces include altitude-dependent density, angle-of-attack lift and stall loss, induced/parasitic/configuration drag, sideslip, gravity, throttle/afterburner thrust, fuel consumption, and ground friction/brakes. Elevator, aileron, and rudder have response lag and drive aerodynamic moments; procedural models map visible surfaces to the same deflections. These are simplified, gameplay-balanced aircraft models, **not certified performance models, trainers, or CFD simulations**.

The primary display includes true airspeed (not calibrated/indicated airspeed), MSL and terrain-relative altitude, heading, pitch ladder, bank arc, vertical speed, G, angle of attack, and velocity vector. Cockpit-to-chase travel steadily widens the field of view from 64 to 80 degrees, shrinking scenery and revealing more landscape on both sides without a sideways sweep or temporary bank. The inward approach follows a curved path with subtle temporary banking while narrowing the lens. The HUD accounts for the camera bank and lens changes; the aircraft fades out before the camera enters its geometry. The chase camera also shifts with maneuver rates and moves slightly back in afterburner. Procedurally shaded terrain (patchwork farmland with hedgerows around the airfield, woodland with instanced trees, rocky slopes, valley lakes, distance haze), a gradient sky with sun glow, layered billboard cumulus clouds, a marked 3.2 km runway, airbase buildings, radar, and RTB distance/bearing provide spatial references. The aircraft has procedural panel and nozzle details and animated afterburner plumes above 88% throttle when fuel is available. Calm conditions mean ground speed equals true airspeed; cloud drift is visual only.

Takeoff/landing states are `parked → takeoff → airborne → landed`, with repeat departures supported. Safe touchdown requires gear down, a position inside the runway, sink rate below 5.5 m/s, bank below 0.18 rad, and pitch between -0.07 and 0.30 rad. Gear-up impacts, off-runway contact, or an exceeded landing envelope destroy the aircraft. Takeoff and landing can be flown manually or by the optional autopilot; stalls, excessive speed, fuel exhaustion, and enemy damage have consequences.

**Three.js** is used instead of a heavier game engine: it bundles locally, requires no model pipeline, and offers explicit control over WebGL resource use. This renderer requires **WebGL 2**; older or GPU-disabled embedded webviews show an explicit error. Geometry, cloud and runway textures, and the app icon are generated locally. Resolution is capped, lighting avoids shadow maps, and the view uses low-poly geometry and fewer cloud puffs on narrow screens for mobile GPUs.

## Project layout

- `src/app/flight-deck.component.ts` and `.html`: standalone flight deck view backed by the application controller.
- `src/app/hud.component.ts` and `.html`: standalone primary flight display and target markers.
- `src/app/throttle-panel.component.ts` and `.html`: engine throttle and fuel display.
- `src/app/radar-panel.component.ts` and `.html`: tactical radar, range controls, and contact indicators.
- `src/app/touch-flight-controls.component.ts` and `.html`: touch stick, rudder and target controls.
- `src/app/flight-manual.component.ts` and `.html`: in-game flight manual dialog.
- `src/app/briefing.component.ts` and `.html`: aircraft and mission selection briefing.
- `src/app/audio-settings.component.ts` and `.html`: music and sound effect settings panel.
- `src/app/flight-dialogs.component.ts` and `.html`: modal backdrop and flight dialog selection.
- `src/app/configuration-controls.component.ts` and `.html`: gear, flaps, and brake controls.
- `src/app/target-panel.component.ts` and `.html`: target tracking and lock status.
- `src/app/combat-controls.component.ts` and `.html`: airframe status, weapons, and kill counter.
- `src/app/sim/flight.ts`: aircraft physics, control mapping, terrain and runway logic.
- `src/app/sim/scenery.ts`: procedural terrain shading, trees, sky dome and clouds (visual only).
- `src/app/sim/autopilot.ts`: physics-driven hold, wings-level/stall recovery, automatic departure, return navigation, approach, flare, rollout and go-around.
- `src/app/sim/combat.ts`: bogey AI, target lock, weapons, countermeasures, damage.
- `src/app/sim/network.ts`: network campaign lobby, launch, state sync and bogey authority over webxdc realtime.
- `src/app/sim/renderer.ts`: Three.js world, aircraft, camera, effects and projections.
- `src/app/sim/sound.ts`: throttle-responsive turbine/roar synthesis and prioritized warning alarms.
- `src/app/sim/warnings.ts`: shared warning thresholds and priority for the HUD and audio.
- `src/app/sim/music.ts`: original offline-rendered score and music playback lifecycle.
- `src/app/app.component.*`: Angular cockpit, input handling, pause, briefing and manual.
- `src/styles.scss`: responsive cockpit and briefing styles, compiled by Angular's Sass pipeline. New Angular components default to SCSS.
- `scripts/package.mjs`: deterministic icon generation, release metadata and `.xdc` packaging.

Browser-based development checks cannot guarantee compatibility with every embedded GPU driver or host-specific policy. Test the final archive in the intended desktop and mobile chat hosts before distribution.

## Background music

Choose between four original cues in **Music settings**: **Northstar** (cinematic brass and field drums), **Afterburner** (80s action synth-rock with a driving backbeat), **Blue Hour** (spacious, drum-free pads), and **Redline** (fast electronic pulse). Their melodies are original and synthesized locally; no film recordings, samples, or existing theme melodies are used. Web Audio renders each cue as a stereo loop after the first launch gesture; no audio downloads or additional dependencies are needed. Your selected cue and music/effects volume are saved locally and restored on the next launch.

Open **Music settings** (the musical-note button in the header) to select a cue, mute, or adjust volume, initially 35%; mute toggles remain specific to the current app instance. Storage failures are reported in the settings panel without blocking playback or flight. Playback follows flight: menus, the manual, pause, and the end of a sortie suspend audio. Losing focus does not stop playback, though the host may suspend background audio. Resume or relaunch after a pause to continue. Hosts without usable Web Audio display an explicit message in music settings; the simulator remains playable.

### Engine and warning effects

For host audio troubleshooting, launch a sortie, wait for the sound to stop,
then open **LOG** and copy the output with **INFO**, **VERBOSE**, **WARNING** and
**ERROR** enabled. `[audio music]` and `[audio effects]` report context creation,
resume/suspend requests and results, playback intent, unexpected state changes
and failures. The periodic `[flight snapshot]` includes both audio contexts'
clock, gain and state alongside flight/menu/pause, visibility and focus.
Compare snapshots before and after silence: an app suspension has a logged
request/intent change; a non-running context with playback still desired points
to host interruption. Running contexts with advancing clocks and nonzero gains
do not by themselves prove audible output from the host or operating system.

Enable **VERBOSE** to capture the separate one-second `[audio output snapshot]`.
Its `signal` measures RMS/peak after music gain and the effects compressor,
invalid samples, audio-clock advance, wall-clock interval, sample rate, output
timing/latency and destination channels. Music also reports buffer readiness;
effects report compressor reduction and engine-layer gains/frequencies.
Nonzero RMS/peak while silent narrows the issue to downstream host/OS output;
zero signal with ready sources and advancing clocks points to the audio graph.
These probes do not record audio or alter speaker routing. Copy several
consecutive snapshots during audible playback and during silence.

LOG level toggles and panel size are saved in local storage and restored on the next app
launch, including selecting no levels. Filtering does not discard captured
messages. Storage failures are reported in the panel and console; filtering
remains usable for the current session.

The cannon plays a short synthesized report for each round actually fired, matching the 20-round-per-second firing cadence. Gun audio shares effects volume/mute, stops producing reports when firing stops or ammunition runs out, and cancels active reports on pause, menus, or a crash. It uses no downloaded recordings.

Missiles have a slender painted body, pointed seeker, swept fins and rear nozzle with a flickering, tapered orange/white exhaust. Each player missile is visibly mounted on its own rail and pylon. Launch removes it from that exact station, leaving the rail empty. The missile inherits aircraft velocity, initially separating at 3 m/s forward and 1.2 m/s downward relative to the aircraft for 0.45 seconds; thrust and exhaust then build smoothly over 1.2 seconds before reaching sustained acceleration. Stations fire in alternating left/right order without reusing spent rails; replenishing ammunition or starting a sortie restores them. The imported F-16's fixed missiles are hidden in favor of these ammunition-linked models. Network victims receive the same separation state; older launch messages remain compatible. All aircraft use visible external gameplay rails, including stealth aircraft; the shape and placements are approximations, not aircraft-specific missile or weapon-bay rigs.

Successful missile launches play a synthesized rocket ignition and 1.1-second departing whoosh. Failed launch attempts (no lock, cooldown, or depleted missiles) remain silent apart from communications. Launch audio shares effects volume/mute and is canceled on pause, menus, or a crash.

After ignition, player and hostile missiles leave soft white smoke along their actual flight paths. The trail widens, drifts slightly upward and fades over three seconds, lingering after impact; pause freezes it and a new sortie clears it. Particle counts and simultaneous trails are bounded for offline/mobile rendering.

The same panel has independent **effects mute and volume** controls (55% initially). Aircraft-specific synthesized turbine voices, layered jet roar and low-frequency rumble track throttle, with an airspeed-dependent rush and extra roar above 88% afterburner power. The voices are artistic approximations, not recordings of the aircraft engines. Fuel exhaustion silences these engine effects. Warnings substantially duck the engine and play distinct looping tones: rapid alternating missile alert, pulsed terrain alarm, sustained stall horn, and separate over-G, overspeed, low-fuel, and gear-speed alerts. The audible priority matches the HUD: missile, terrain, stall, G, speed, fuel, gear. Only the highest-priority warning sounds at a time; it stops when the condition clears.

All effects are generated locally with Web Audio, unlocked by launch/resume gestures and suspended with the simulation. Music and effects mute independently; **muting effects also mutes warning tones**, but never the HUD. Unsupported audio is reported in the panel without blocking flight. These are game cues, not recordings or certified aircraft warning signals.

Aircraft destruction triggers a single synthesized impact, explosion, and debris-rumble tail (2.4 seconds), including terrain impacts, failed landings, and shoot-downs. Engine and alarm audio stop while the crash sound finishes over the results screen. Effects mute/volume also govern crashes; opening a menu/manual or starting another sortie cancels the tail.

## Autopilot

Open **AP** beside the aircraft callsign, or press **H**, to capture heading, MSL altitude, and true airspeed. Edit the three targets in AP settings: heading 000–359°, altitude 1,000–30,000 ft, speed 220–550 kt. Captured targets are clamped to these limits. Heading turns use the shortest direction with a 25° bank limit. The controller applies elevator, aileron, rudder, and throttle through the same 120 Hz physics and actuator lag as manual flight; it never teleports or overrides aircraft attitude/velocity.

**R / Wings Level** rolls level, commands zero vertical speed, and holds captured airspeed instead of heading or altitude. This arrests moderate departures, not inverted/extreme-attitude flight. It remains engaged until disconnected or another mode is selected. **H** disconnects any active mode. Keyboard flight inputs, touch stick/yaw/brake inputs, or manual throttle changes immediately return all axes to manual control. Weapons and camera controls do not disconnect AP. Pause/menu freezes the controller and preserves its mode; a new sortie resets it.

Hold / wings-level engagement requires airborne, non-stalled flight at 175–642 kt, pitch within ±57°, bank within ±149°, fuel available, and at least 150 m (approximately 500 ft) terrain clearance. These modes disconnect below 120 m clearance, on fuel exhaustion, crash/ground contact, or an exceeded flight envelope. A detected stall automatically enters stall recovery instead of disconnecting. Monitor the green AP annunciation and communications messages. Ordinary hold/recovery has no terrain avoidance or combat AI; selected targets may be unattainable in some configurations. The pilot remains responsible for safety.

### Stall recovery

Press **T**, or select **Stall Recovery** in AP settings, to engage directly even while stalled. An already-engaged AP enters this mode automatically when the flight model detects a stall. Recovery prioritizes lowering the magnitude of angle of attack toward a small positive value, leveling the wings, damping sideslip, and commanding full thrust, rather than trying to preserve altitude or the previous heading. This works through the normal aerodynamic controls; altitude loss is expected.

After **three uninterrupted seconds** with no stall, angle of attack below 0.12 rad (~7°), speed above 115 m/s (~224 kt), bank below 0.15 rad (~9°), and sideslip below 0.12 rad, it switches to **wings-level / speed hold**, with a minimum 280 kt speed target. It does not resume a potentially unsafe previous climb/turn. Manual inputs and H always disconnect.

Direct engagement needs at least 30 m (~100 ft) terrain clearance, 45–330 m/s speed, fuel, pitch within ±83°, and bank within ±149°. Once engaged, recovery continues unloading and leveling even if speed falls below 40 m/s or attitude crosses the ordinary autopilot limits; these upset conditions no longer cause it to abandon recovery. It still disconnects below 20 m terrain clearance, above 350 m/s, on ground contact or engine/airframe failure, and for manual overrides. Disconnect messages identify the specific condition. Transition to wings-level hold also requires at least 150 m clearance and pitch within ±57° to avoid immediately tripping that mode's stricter limits. It is not a spin-recovery system or a guarantee against terrain impact; insufficient altitude, extreme attitude, or lost control authority can prevent recovery. Gear and flaps remain pilot-controlled.

For debugger investigations, `npm start -- --port 7450` packages and serves an unoptimized archive with source maps using the current version; attach the JavaScript debugger to the app at port 7451. `npm run build:debug` produces the same kind of archive but increments the build number. Run `npm run build` to create the next production package afterward.

### Automatic takeoff and return-to-base landing

Select **Start on runway**, launch, open **AP**, and choose **Auto Takeoff**. This mode requires a position within 15 m of centerline, heading 000° or 180° within 15°, speed below 45 m/s (~87 kt), at least 1,600 m of runway ahead, and at least 100 kg fuel. It sets gear/flaps down, releases brakes, applies takeoff thrust, steers along centerline, rotates above 78 m/s (~152 kt), climbs, and retracts gear/flaps after positive clearance and sufficient speed. Beyond 300 m terrain clearance and 120 m/s, it captures heading, altitude, and speed into ordinary hold. A lost centerline or inadequate acceleration triggers an abort with idle thrust and brakes. Takeoff is not a taxi/navigation mode: reposition manually or restart if the runway-start checks fail.

While airborne, choose **Return & Land**. It uses the same safe initial engagement envelope as hold, chooses **runway 36** from the north side of the base (`z ≥ 0`) or **18** from the south, and flies offset return/entry fixes before intercepting the extended centerline. Allow several minutes for the circuit; it is not an instant final-approach shortcut. Navigation normally targets about 900 m MSL and 270 kt, reducing to 230 kt during alignment. The final path is a **4.5° descent** over this procedural airbase's hills, slowing to **175 kt**, with automatic gear/flaps, a flare below 30 m over the runway approach, and wheel braking after touchdown. The heading/altitude/speed fields are read-only during automatic departure/landing.

An unaligned final fix, low terrain margin outside the runway, unstable close-in lateral/heading/bank/speed/sink conditions, or an overshot runway triggers a **go-around**. **Go Around** in the AP panel also commands one manually. The controller climbs on runway course, retracts configuration with safe speed/clearance, and rejoins the approach after at least 30 seconds and 450 m terrain clearance. Approach/departure stalls cancel that sequence in favor of stall recovery. Engine loss, aircraft destruction, or an exceeded flight envelope disconnects AP explicitly.

**Time compression** speeds up the simulation while autopilot is flying, which is useful for long Return & Land transits. Press `.` (or tap the ▶▶ button beside the AP status) to step through 2×, 4×, 8× and 16×; `,` steps back down. The physics still runs at its normal fixed step, so the flight path is identical, just faster. Compression drops automatically to real time when the autopilot disconnects (including any manual input), a hostile missile is inbound, a hostile fighter is within 8 km, stall recovery engages, or autoland reaches the flare and rollout.

Keyboard/touch flight controls, manual throttle, or gear/flap overrides disconnect automatic flight immediately; weapons do not. H disconnects every mode. Autoland is specific to the existing runway and calm procedural environment, not a general terrain planner or certified landing system. It cannot guarantee a landing after fuel exhaustion, hostile damage, extreme initial states, or insufficient clearance; supervise and override when needed.
