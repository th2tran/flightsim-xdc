# Cinematic overhaul plan

## Goal and constraints

Use the supplied gameplay clip as a visual reference for dramatic chase views,
cloud fly-throughs, vapor, missile trails, and optional cinematic cutaways. Aim
for a recognizable cinematic improvement, not a promise of AAA or photorealistic
fidelity. Keep the simulation, targeting, cockpit view, and multiplayer fair
and playable; never copy game assets or footage.

Continue with Three.js and WebGL 2 for the first iteration. A different engine
alone does not provide artwork or effects; reconsider only if a measured
prototype demonstrates a compelling improvement while retaining offline
Webxdc packaging and target host support. VR is not required.

## Checklist

### 1. Responsive chase camera

- [x] Add bounded, smoothly damped camera translation driven by aircraft motion
  and afterburner, without changing aircraft physics.
- [x] Preserve the cockpit view and HUD boresight, acquisition circle, and
  projected target markers; reset camera state on a new sortie.
- [x] Freeze camera animation when local flight is paused; handle frame-rate
  differences and avoid placing the chase camera under terrain.
- [x] Cover camera motion, reset, bounds, and frame-rate behavior with tests.
- [x] Animate 0.9-second aircraft-relative chase/cockpit travel with smooth
  easing, preserving continuity on reversal and freezing on pause.
- [x] Blend from a 64-degree cockpit FOV to an 80-degree chase FOV for a
  steady zoom-out with more landscape on both sides; retreat without a sideways
  sweep or temporary bank. Keep the curved, briefly banked inward approach,
  compensate the HUD attitude ladder and retain projected aim.
- [x] Fade the player aircraft and exhaust before entering the model, without
  modifying shared asset materials or other aircraft.
- [ ] Playtest maneuvering, targeting, comfort, and runway operation on real
  desktop and mobile Webxdc hosts; tune or add a motion-reduction setting if
  needed.

### 2. Aircraft asset pipeline

- [x] Identify candidate models and record their stated licenses and caveats.
- [x] Replace fictional F/A-27 with F-16, preserving legacy network identifiers.
- [x] Offer seven aircraft with distinct gameplay-balanced flight profiles,
  loadouts and airborne starts: F-16, F-14, F-15E, F/A-18, F-22, F-35 and YF-23.
- [x] Import six aircraft-specific GLBs, inspect supplied contents and published
  licenses, and include source links, credits and transformation notes.
- [x] Share asynchronous model loading and template resources, normalize model
  scale/orientation, and retain procedural aircraft on loading failure.
- [x] Integrate previews with redraw after loading, player/hostile finishes,
  selected network aircraft and disposal protection against late asset loads.
- [x] Retain procedural gear/exhaust for F-16 and F-22; switch the collection
  models' supplied gear-up/down groups and align aircraft-specific exhaust.
- [x] Extract only each selected fighter's geometry from the collection to
  avoid bundling the entire collection repeatedly.
- [ ] Independently verify original-creator rights beyond published licenses.
- [ ] Replace the remaining procedural YF-23 with a suitable licensed asset.
- [ ] Add imported control-surface articulation, detailed cockpit interiors,
  compression and LODs; imported control surfaces currently remain static.
- [ ] Measure real-device memory, load time and frame time before approving
  broader deployment; software-renderer checks are not a mobile GPU budget.

The F-16 and F-22 now use locally packaged models by andertan:
[F-16E/F Block 60](https://sketchfab.com/3d-models/lockheed-martin-f-16ef-fighting-falcon-d54c72e055a647ad9173e01548e50db3)
and [F-22 Raptor](https://sketchfab.com/3d-models/lockheed-martin-f-22-raptor-7e7b3c372e374dda98e70208d09cfdcf)
(CC BY 4.0); attribution is included with the assets and in the README.
Procedural landing gear and exhaust remain, but the imported models' control
surfaces are static. The procedural models remain load fallbacks.
The F-14, F-15E, F/A-18 and F-35 use recolored, individually extracted models
from [bohmerang's fighter collection](https://sketchfab.com/3d-models/free-fighter-jet-collection-low-poly-cb5966c988d9403895be89b364c2252f)
(CC BY 4.0), with switchable supplied landing gear and procedural exhaust.
Their flight profiles and audio are gameplay approximations; real-device
performance and original-creator rights beyond the published licenses remain
to be independently verified.

#### Asset decisions and remaining candidates

Published licenses and embedded attribution were inspected, but an upload's
license label alone does not establish original ownership. The separately
downloaded F-15E models below were not bundled.

| Asset | Decision |
| --- | --- |
| andertan F-16E/F Block 60 and F-22 | Incorporated under published CC BY 4.0; the F-16 is Block 60, not an exact match to every F-16 variant. |
| bohmerang fighter collection | Incorporated F-14, F-15E, F/A-18 and F-35 under published CC BY 4.0; roughly 41,000-46,000 triangles per extracted fighter. |
| Separate bohmerang F-15E | Not incorporated: CC BY-NC-SA 4.0 and personal-use wording are more restrictive than the collection. |
| Spark_Customs F-15E | Not incorporated: supplied file has 204,167 triangles and is about 11 MB; needs optimization and stronger provenance evidence. |
| [Rigged YF-23 candidate](https://sketchfab.com/3d-models/53936b1d83b74e6a8598f793fabe7119) | Pending: derivative of a bohmerang model; verify original license and attribution chain before use. |

### 3. Atmosphere and flight effects

- [x] Provide procedural terrain, patchwork farmland, woodland/instanced trees,
  rocky slopes, valley lakes, distance haze, gradient sky and sun glow.
- [x] Provide layered billboard cumulus clouds and visual cloud drift, plus a
  marked runway, airbase buildings and approach-light references.
- [ ] Improve cloud fly-through, lighting and altitude-dependent haze; current
  billboard clouds are not volumetric.
- [ ] Add bounded, transient wing condensation and vapor during suitable
  maneuvers; leave flight physics unchanged.
- [x] Render aircraft afterburner plumes above 88% throttle while fuel remains.
- [x] Render missile impact fireballs, shockwaves and smoke, with surface-local
  scorch, flash and short-lived fire/smoke on the struck aircraft.
- [x] Replace missile fireballs with finned, metre-scale missile bodies and
  tapered fiery exhaust; release player missiles from aircraft-relative weapon
  stations before ignition and acceleration, including network launch state.
- [x] Show individually mounted missiles and persistent rails, launch from the
  exact mounted position, and empty each spent station until replenishment.
- [x] Slow rail separation and ramp thrust gradually; add bounded white smoke
  trails that follow the flight path, widen and fade after the missile passes.
- [x] Inherit aircraft velocity, separate at 3 m/s forward and 1.2 m/s downward
  relative to the aircraft for 0.45 seconds, then ramp thrust/exhaust over
  1.2 seconds while retaining homing, damage and finite missile lifetime.
- [x] Use a shared station layout for mounted and flying missiles, alternate
  left/right stations and restore mounted stores on replenishment/new sorties.
- [x] Hide the imported player F-16's fixed missiles when the dynamic rack is
  present; retain rails after launch without altering the shared asset template.
- [x] Send separation state to network victims while accepting older powered
  launch messages.
- [x] Keep smoke in world space along the actual path, widen/drift/fade it over
  three seconds and let it linger after impact; freeze on pause and clear on
  sortie reset. Cap at 48 trails with 160 reusable particle slots per trail.
- [ ] Replace external gameplay rails on stealth aircraft with appropriate
  internal-bay rigs and opening doors; station placements remain approximations.
- [ ] Add broader effect pooling and refine smoke/exhaust appearance.
- [x] Cap render resolution and reduce cloud counts on narrow screens.
- [ ] Provide scalable quality presets and test mobile overdraw and memory.

### 4. Cinematic presentation

- [ ] Prototype optional launch and kill cutaways, with an immediate return to
  controllable gameplay and no advantage or simulation pause in multiplayer.
- [ ] Consider pilot/cockpit animation only with appropriate original or
  licensed assets; avoid obstructing controls, targets, or accessibility.
- [ ] Add motion-reduction controls and avoid flashes or camera motion that
  could make the game uncomfortable.

#### Enemy flight realism

- [x] Replace direction-vector pursuit with coordinated bank-driven turns,
  bounded roll/pitch rates and gradual acceleration/deceleration.
- [x] Lead moving targets and break away for seven seconds after close passes
  instead of crawling around the quarry above the runway.
- [x] Predict terrain clearance ahead and climb smoothly rather than snapping
  onto a 200 m floor; destroy enemies on actual terrain collision.
- [x] Animate enemy banking, procedural control surfaces and exhaust, and
  retract gear. Preserve straight-flying training drones.
- [x] Keep Easy enemies at fighter-like speed (140 m/s), with gentler turns
  and the existing delayed/infrequent attacks.
- [x] Synchronize AI speed/bank across network clients with legacy support.
- [ ] Extend the simplified AI controller to full aerodynamic/energy behavior,
  broader tactics and imported control-surface animation.

### 5. Aircraft audio

- [x] Add stronger layered jet roar, low-frequency rumble, throttle-responsive
  turbine tones, airspeed rush and additional afterburner roar.
- [x] Give all seven aircraft distinct synthesized engine voices; silence
  engines on fuel exhaustion and duck them for prioritized warnings.
- [x] Add synthesized missile ignition/departing whoosh on successful launches,
  cannon reports and aircraft destruction/impact/debris-rumble effects.
- [x] Respect effects volume/mute and flight lifecycle; cancel launch playback
  on pause, menus or crash and report unavailable audio explicitly.
- [x] Research openly licensed F-16/F-15 recordings and document access/license
  limitations; no engine recordings have been imported.
- [ ] Obtain clean, appropriately licensed aircraft-specific recordings, edit
  seamless loops and blend throttle/cockpit/exterior perspectives offline.
- [ ] Synchronize launch audio more closely with the revised delayed ignition
  and thrust ramp; current audio begins with the successful launch action.

Engine voices remain artistic approximations, not recordings or certified
representations of the real engines.

### 6. Acceptance and deployment

- [x] Add targeted regression coverage for aircraft loading/disposal, camera
  interpolation/reversal/pause/projection, HUD compensation, missile release,
  empty rails/replenishment, thrust ramp, smoke lifetime/bounds and networking.
- [x] Browser-check imported aircraft and camera transitions on desktop/mobile
  layouts; inspect mounted/empty rails for all seven aircraft and verify smoke
  shaders and expiry in desktop/mobile headless WebGL.
- [x] Preserve offline local assets and build version increments; latest
  packaged milestone is `dist/machstrike-0.11.0.146.xdc` (18.28 MiB).

- [ ] Define and measure frame-time, memory, and package-size budgets on
  representative desktop and mobile Webxdc hosts.
- [ ] Complete real-host acceptance for gameplay, targeting, pause, cockpit,
  resize, context loss, asset loading/disposal, multiplayer and offline behavior
  at each milestone; headless browser checks do not certify host compatibility.
- [ ] Compare recorded before/after flights with the reference and revise
  based on visual quality, readability, and performance.
