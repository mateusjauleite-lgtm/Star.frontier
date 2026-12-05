# Planetary Systems Integration Plan

## Purpose

Prepare Star Frontier to receive selected concepts from:
- `vasturiano/globe.gl` / `three-globe`: globe presentation and geospatial visualization patterns.
- `SebLague/Solar-System`: orbital mechanics, local gravity, procedural celestial-body generation, atmosphere/ocean shading, and screen-space LOD concepts.

This document is an integration plan, not an implementation. No external engine, renderer, controller, asset, or runtime is to be imported wholesale.

## Baseline and safety

- Baseline: `main` at `4d4dc51b080063ac63456961a4e8d28019860087` (2026-12-03).
- Keep the existing Three.js + Vite + Capacitor architecture.
- Preserve the current Earth geographic data, physical scale, terrain sampler, collision contract, and Jaú landing/transport coordinates.
- Preserve the scene-level solar-light ownership; do not add a second Sun/directional light.
- Do not alter the current startup/welcome flow or fold unrelated character, ship, energy, or Max/Alexia PRs into this work.
- All new systems must be mobile-first, incremental, measurable, and independently disposable.

## Existing Star Frontier systems to preserve and extend

### Earth and geographic surface

- `src/world/earth/earthCore.js` owns the Earth scene group, terrestrial frame, module lifecycle, physical scale, geographic conversion, rotation, terrain preparation, and collision-surface access.
- `src/world/earth/modules/index.js` declares the dependency-safe Earth module order.
- `src/world/earth/modules/runtime/terrain.js` owns the elevation sampler. The same sampler feeds visible terrain and physical collision; regional cached DEM is preferred, with the configured global elevation source/fallback.
- `src/world/earth/modules/runtime/blueMarbleAtmosphere.js` provides the visual atmospheric limb. The physical atmospheric model remains separate.
- `src/world/earth/modules/runtime/blueMarbleLighting.js` explicitly delegates solar illumination to the scene-level lighting owner.
- `src/world/earth/modules/runtime/clouds.js` exists as a deterministic procedural cloud layer, but at this baseline it is not imported or registered by `earthCore.js` / `modules/index.js`. Treat activation as a separate change requiring visual, lifecycle, and mobile performance validation.
- Regional surface/DEM streaming and Earth visual LOD already exist; improve these rather than introducing a competing globe or terrain renderer.

### Gravity and physical scale

- `src/physics/planetaryGravitySystem.js` already exposes Earth gravity, additional gravity-body inputs, acceleration sampling, circular-orbit velocity, surface rotational velocity, and a velocity-Verlet-style integration step.
- Earth uses SI quantities in the gravity system; render conversion belongs to the authoritative planetary physical-scale profile. Do not mix render units and SI values.
- Before adding general N-body simulation, audit how the existing gravity system is instantiated, updated, and connected to ships/characters. The Solar-System reference's simple O(n²) force loop is a concept reference, not a replacement implementation.

## Target architecture

1. **AstronomicalCore** — authoritative celestial-body registry, orbital state, rotation, gravitational parameters, and time-step policy. Reuse the existing gravity system where possible; avoid duplicate Earth gravity.
2. **CelestialBodyCore** — shared contracts for real and procedural bodies: physical profile, render scale, terrain/elevation provider, collision provider, atmosphere, ocean, rotation, and LOD lifecycle.
3. **EarthCore adapter** — keep Earth's real geographic imagery/DEM and current collision sampler. Earth must not be regenerated as a fictional procedural planet.
4. **ProceduralWorld adapter** — procedural noise, crater distributions, terrain profiles, and generated moons/fictional planets, isolated from the real-Earth pipeline.
5. **ExplorationCore** — character grounding, local gravity alignment, walking/vehicle movement, and transitions between orbital, atmospheric, and surface frames. It must consume the same physical/collision contracts as rendering.
6. **VisualEnvironmentCore** — cloud layers, atmospheric scattering, oceans, and lighting adapters. Keep one owner for the Sun and avoid duplicate visual/physical atmosphere responsibilities.
7. **LOD and streaming policy** — screen-space error / projected-size selection, bounded tile and mesh budgets, progressive refinement, cancellation, and disposal. Preserve current Earth quadtree/DEM streaming.

## What to adapt from the references

### Globe.gl / three-globe

Adapt only:
- globe-level geospatial presentation patterns;
- coordinate-to-visual mapping concepts;
- atmospheric/cloud layer composition ideas;
- high-level visualization of geographic data.

Do not import its globe renderer, camera controls, pointer system, or Three.js scene as a second Earth engine. Star Frontier already owns the Earth scene and its camera/runtime.

### Sebastian Lague Solar-System

Adapt only after validating against current contracts:
- orbital/gravity algorithms and simulation time-step concepts;
- procedural shape/noise and crater-generation methods for fictional bodies;
- atmosphere/ocean shading concepts;
- projected-size LOD concepts.

Do not port Unity/C# components, Rigidbody/Collider assumptions, ComputeShader code, or eager full-resolution mesh generation directly. Reimplement compatible algorithms in the current Three.js/WebGL stack, using workers/WASM or bounded GPU work only where profiling justifies it.

## Integration sequence and gates

1. **Inventory and contract audit** — map current gravity, body registry, Earth physical scale, camera, character grounding, ship movement, terrain collision, and LOD/streaming. Identify duplicate owners and missing links.
2. **AstronomicalCore design** — define units, time source, body IDs, gravitational parameters, update ownership, and deterministic test fixtures. Do not change gameplay physics in this stage.
3. **Exploration/grounding bridge** — connect character movement to the existing planetary gravity and shared terrain collision. Verify no floating, shaking, tunneling, or coordinate drift.
4. **Procedural celestial bodies** — introduce one isolated test moon/body before expanding to a catalog. Keep Earth untouched.
5. **Visual environment** — validate clouds and atmospheric improvements as separately switchable modules.
6. **LOD/performance** — profile A34-class mobile hardware; enforce memory, geometry, draw-call, and frame-time budgets before raising detail.

Each stage must include unit tests, runtime lifecycle/disposal tests, build validation, and Android APK validation where the stage affects gameplay or rendering. Do not merge a stage solely because the web build passes.

## Explicit non-goals

- No migration to Unity, Unreal Engine, or another engine.
- No wholesale import of either reference repository.
- No replacement of Earth DEM with procedural noise or globe imagery.
- No duplicate Earth, Sun, atmosphere, gravity, camera, or collision systems.
- No changes to Jaú BT-01 coordinates, ship geometry, warp, energy, character identity, or startup flow as part of this preparation.

## Open audit items before implementation

- Trace all creation and update call sites for `createPlanetaryGravitySystem`; establish whether additional gravity bodies are already supplied and how time scaling is applied.
- Trace the active camera transition and character-grounding paths; verify whether surface gravity and terrain collision are already coupled.
- Confirm which Earth regional LOD/DEM modules are actually attached at runtime and their current memory/streaming budgets.
- Evaluate the unregistered `clouds.js` module for mobile cost, texture lifecycle, and visual ordering before enabling it.
- Identify existing celestial-body registries and procedural generation code to avoid duplicate abstractions.
- Reconcile this work against open PRs #111, #116, #117, and #118 separately; do not absorb them into this architecture branch.

## Completion criteria for this preparation

- This plan is reviewed against the live main branch before implementation.
- The baseline remains unchanged.
- Follow-up implementation branches are cut from an agreed, validated base.
- No external source code or assets are copied without individual license and compatibility review.
