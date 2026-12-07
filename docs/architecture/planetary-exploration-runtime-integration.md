# Planetary Exploration Runtime — First Integration

## Reference review

### Globe.gl / three-globe

- Reviewed Globe.gl package metadata at v2.46.2. It is a Three.js/WebGL globe visualization component and depends on `three-globe` and `three-render-objects`.
- License: MIT; preserve the copyright and license notice if any substantial source is ever copied.
- Reuse only the globe presentation and camera interaction concepts. Do not add Globe.gl as a second Earth renderer, scene graph, camera controller, or tile owner. Star Frontier already owns these responsibilities through EarthCore and its runtime pipeline.

### Sebastian Lague — Solar System

- Reviewed the Development branch, Unity project version, MIT license, N-body simulation, celestial body generator, and procedural Moon shape implementation.
- The reference uses a straightforward all-pairs gravity loop and Unity ComputeShader/mesh generation paths. These are not direct drop-ins for the Three.js/WebGL runtime.
- The reference's N-body loop calculates each body's acceleration against every other body on a fixed step, then updates velocities and positions in separate passes. The current SF already has a world-level gravity system and an integration method; do not replace it with this loop without a numerical stability review.
- Reuse the concepts: stable orbital integration, local gravity, procedural shape/noise, crater distribution, atmosphere/ocean shading, and LOD. Keep Earth geographic and DEM-driven; procedural generation is for fictional planets and moons.
- Do not port Unity C#, Rigidbody/Collider assumptions, ComputeShader buffers, or eager generation of every LOD mesh.

### CesiumJS

- Reviewed CesiumJS engine architecture and its terrain/globe refinement approach.
- The current CesiumJS source uses screen-space geometric error to refine quadtree tiles, exposes a tile-cache budget, and delays imagery requests until terrain bounds are accurate. Its screen-space camera controller also applies minimum/maximum zoom distances and terrain collision correction; Camera.flyTo calculates a travel duration when one is not supplied.
- This PR adapts the screen-space error selection and keeps the existing global Earth surface as the fallback while regional terrain loads. Parent imagery refinement, terrain-aware camera collision, and a full fly-to transition remain future work.
- CesiumJS source is Apache-2.0. Cesium ion is a separate hosted service: its Community plan is free for personal/non-commercial use, while the published Commercial individual plan is US$149/month. Its terms also restrict sublicensing and third-party content use. This integration does not add CesiumJS or require Cesium ion.
- Do not run a second globe engine beside Three.js. Keep providers replaceable so a future data source can be evaluated independently.

## Star Frontier audit — main baseline

Baseline: `4d4dc51b080063ac63456961a4e8d28019860087`.

- `EarthCore` already owns the terrestrial frame, geographic conversion, physical scale, module lifecycle, and shared collision-surface access.
- The global Blue Marble texture and Jaú regional image are generated during the Android workflow. The workflow verifies both in the Vite bundle and in the Capacitor Android assets. The gray surface symptom is therefore not proven to be a missing source file; the runtime texture state/error still needs to be checked on the affected APK.
- `terrain.js` already shares one elevation sampler between visible displacement and collision. Regional Terrarium DEM and the global ETOPO grid are fallback layers.
- The regional quadtree previously used a fixed altitude-to-level table, stopped at level 12, used 24-segment tiles, requested DEM at zoom 12, and activated regional DEM at half an Earth radius. This can request detailed terrain too early and caps near-ground geometry resolution.
- The cloud runtime exists but is not registered in the EarthCore module pipeline. It remains a separate activation decision because its procedural texture and GPU cost need mobile validation.
- The external ship camera previously used a fixed `(0, 30, 150)` offset and had no wheel/pinch zoom input.
- The landing autopilot capped descent speed at 40 m/s even when the braking-distance envelope allowed a higher safe approach. The actuation gate also disengaged when current speed exceeded the stopping envelope instead of commanding counter-thrust.

## Changes in this integration

### Camera approach

- Added bounded zoom state for the external ship camera.
- Added mouse-wheel and two-finger pinch zoom on the existing aim area.
- Smoothly interpolates camera distance to avoid abrupt jumps.
- Zoom range is clamped to 0.6–4.0 times the external camera offset. Bridge and close-follow camera modes remain unchanged.

### Landing approach and braking

- Replaced the arbitrary 40 m/s descent ceiling with a 300 m/s high-altitude cap.
- The speed ceiling remains calculated from the 18 m/s² braking envelope and a 5 m flare threshold: `v = min(300, sqrt(2 * 18 * max(altitude - 5, 0)))`.
- When current speed is outside the stopping envelope, the autopilot now commands counter-thrust toward zero downward velocity instead of disengaging. Final flare and touchdown limits remain conservative.
- The braking acceleration constant is shared between guidance and the runtime safety calculation.

### Terrain LOD and DEM streaming

- Replaced the fixed altitude-only subdivision score with a Cesium-inspired projected screen-space error calculation.
- Tile refinement prioritizes the largest projected geometric error, while preserving the existing horizon/frustum culling, tile budget, ground-anchor tile, atomic generation swap, and global surface fallback.
- Source DEM resolution is converted through the authoritative physical scale before comparing with render-space tile error.
- Increased the regional DEM zoom ceiling to 15 and made the activation threshold 2.5 km above the surface. This delays high-resolution network requests until the descent is close enough to benefit from them.
- Added quality profiles: Low uses a smaller tile/geometry budget; Medium and High allow progressively finer quadtree refinement. The A34 default Medium profile uses 36 active tiles and 28 segments per tile.
- The global Blue Marble and ETOPO paths remain available during regional DEM loading.

## High-resolution imagery candidate — not enabled yet

- EOxCloudless publishes global Sentinel-2 cloudless mosaics at approximately 10 m resolution and exposes WMTS/WMS tile services.
- The 2016 vintage is documented as CC BY 4.0 and permits commercial embedding with the required attribution. The public 2016 endpoint has no uptime SLA and is subject to fair use.
- The 2018–2025 vintages are CC BY-NC-SA 4.0 or proprietary commercial products; they must not be enabled in a commercial Star Frontier build without a separate commercial license.
- The 2016 layer is the only EOx public layer considered for a future broadly usable build. Before integration, verify its exact WMTS layer identifier, tile matrix order, CORS behavior in Capacitor, attribution placement, cache policy, and offline fallback. The official capabilities endpoint was not successfully retrieved in this audit, so no URL template has been hard-coded.
- NASA GIBS offers public WMTS imagery with documented resolutions including 15.625 m, 31.25 m, 250 m, and 500 m depending on layer and tile matrix. It is a useful fallback/overlay candidate, but its exact true-color layer coverage and time policy must be selected before implementation.
- The current Blue Marble/Jaú 500 m textures remain the fallback until an imagery provider is verified. A 10 m imagery layer would materially improve ground-level appearance; it is not yet part of this PR.

## Pending PR overlap review

- PRs #111, #116, #117, and #118 also touch `src/main.js` and/or `src/world/gameWorld.js`.
- Their current patch hunks are in character persistence/transport and energy/runtime registration areas; this branch changes camera update/landing guidance and Earth creation/terrain profile areas. No direct same-hunk overlap was found in the current patches.
- PR #120 is still based on the current main baseline. After the character/energy PR sequence is merged, rebase or merge the updated main into this branch and rerun the full tests/APK workflow before merging. Do not discard or overwrite those PR updates.

## Validation still required

- Run the full Node test suite and Android build through the PR workflow.
- On the Galaxy A34, verify pinch/wheel zoom, smooth camera motion, and camera mode switching.
- Measure descent time from a known altitude and verify counter-thrust when the ship is outside its stopping envelope.
- Confirm regional DEM requests begin only inside the configured 2.5 km threshold.
- Inspect runtime `surfaceVisual.textureState`, `surfaceVisual.textureError`, `regionalSurface.colorSource`, and `regionalDem` status on the affected APK. This is required to identify the gray-surface root cause rather than assume it.
- Verify Jaú BT-01 coordinates, landing contact, character ground contact, and no gaps between regional tiles and the global surface.
- Profile frame time, memory, draw calls, and network tile count on A34 before raising defaults.

## Deferred work

- Procedural celestial body generation and crater/noise profiles for fictional planets and moons.
- Full orbital camera-to-atmosphere-to-surface flight transition, beyond external ship camera zoom.
- Activate and tune the existing cloud module only after mobile performance validation.
- Higher-resolution regional albedo/land-cover imagery. The current NASA Blue Marble regional layer is a broad 500 m color reference, not ground-level photorealistic satellite imagery.
