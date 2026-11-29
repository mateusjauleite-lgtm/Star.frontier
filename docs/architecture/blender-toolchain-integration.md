# Blender toolchain integration

Status: architecture and compatibility stage. Blender is an offline authoring/preprocessing tool; it is not a dependency of the Three.js web runtime or the Capacitor Android APK.

## Goals

- Reuse the existing Earth globe, Blue Marble, ETOPO, regional DEM and quadtree/LOD pipeline.
- Import selected real-world regions as georeferenced overlays that can be previewed by the Ship Computer.
- Generate optional terrain and ship assets offline, then export optimized glTF/GLB for Three.js.
- Keep planet generation extensible without introducing a second Earth, a second collision authority, or a mandatory neural inference runtime on Android.

## Current Star Frontier integration points

- `src/world/earth/earthCore.js` owns the Earth body-fixed frame, coordinate conversion, shared terrain sampler and global surface.
- `src/world/earth/modules/runtime/terrain.js` exposes the authoritative elevation sampler. Rendered terrain and collision must continue to use the same elevation source.
- `src/world/earth/earthTerrainReferenceCore.js` already accepts georeferenced regional meshes and supports GLB, glTF, OBJ and FBX. Terrain-role references can participate in regional surface queries while the global DEM remains the fallback.
- `docs/architecture/planetary-transport-and-terrain-references.md` defines the Ship Computer flow: pick a point on the rendered globe, convert it to latitude/longitude, validate against the shared Earth surface resolver, and register a named destination. Import controls remain internal and are not exposed as arbitrary player file import.

## Tool assessment

| Tool | Upstream format and dependencies | License / redistribution | Star Frontier role |
| --- | --- | --- | --- |
| Blosm (formerly Blender-OSM) | Blender add-on; imports OSM buildings, roads, paths, railways, water, vegetation and terrain. The free base version is sufficient for an initial untextured region. Pro adds baking/textured buildings, trees and projected imagery. | Upstream describes the add-on source as GPL. The GitHub default branch is primarily a README and points to the `release` branch for source; audit the exact revision and notices before vendoring any code. OSM data itself is ODbL and requires visible attribution; adapted/redistributed databases have share-alike obligations. | Offline regional authoring/import only. Export a georeferenced GLB plus a manifest; do not embed Blender or Blosm in the APK. |
| TerraForge (ameliesgit Blender add-on) | Python add-on for Blender, based on/extending A.N.T. Landscape. Includes biome/topology/detail controls and a basic planet mode. Its README says included procedural materials are Cycles-only. | GPL-3.0. Keep it as a separate offline authoring tool unless a deliberate GPL compatibility review approves code reuse. | Optional terrain/biome mesh generation. Export geometry or height data; recreate runtime materials in Three.js. Do not replace ETOPO/DEM with its output by default. |
| SpaceshipGenerator (a1studmuffin) | Blender Python script/add-on; documented for Blender 2.80+. Uses `bpy`/Blender scene APIs and a seeded procedural hull/detail generator. | MIT. Preserve its copyright and license notice if code is adapted or redistributed. | Offline concept/fleet asset generator. Export GLB, then optimize geometry/materials and create separate low-cost collision proxies before runtime use. Treat outputs as original procedural designs, not replicas of copyrighted franchise ships. |
| Neural Earth (dunkean) | Alpha planetary workflow. Python edition uses PyTorch and optional CUDA on desktop. Browser edition compiles Rust to WASM and uses WebGPU; its documented browser setup downloads about 162 MB of model weights. Rust/Cargo and pinned model/source components are part of the build chain. | No single blanket license should be assumed: the project documents multiple upstream components, model checkpoints and GPL/AGPL/MIT/Apache dependencies. Review its THIRD_PARTY_NOTICES, model terms and exact revisions before copying or redistributing any part. | Research/preprocessing source for optional DEM, climate and biome layers. Do not make its neural weights or WebGPU inference a required Android runtime dependency. |

## Shared asset contract

The offline pipeline should produce a directory per region or generated asset:

- `*.glb`: optimized mesh/material payload for the runtime.
- `*.json`: sidecar manifest with schema version, asset ID, asset role, latitude/longitude origin, elevation datum and units, bounds, source dataset, source revision/date, license and attribution.
- Optional `*.bin` or tiled height data: only when a region needs an authoritative elevation grid rather than a visual overlay.

For Earth regional assets, the manifest must provide finite `latitudeDeg`, `longitudeDeg` and `elevationMeters` values expected by `EarthTerrainReferenceCore`. Keep coordinates in WGS84 degrees and elevations in meters with an explicit vertical datum. Do not bake a guessed offset into mesh vertices.

For OSM-derived public content, include a visible `© OpenStreetMap contributors` credit and a link to the ODbL/copyright notice in the relevant in-game information panel and asset metadata. Record the extract date and region bounds.

## Ordered implementation plan

### 1. Blosm / OpenStreetMap regional pipeline

1. Start with a small Jaú-area test region around the existing BT-01 coordinates (-22.2964, -48.5570); preserve the current BT-01 position.
2. Import only the required OSM layers: buildings, roads/paths, water and vegetation. Keep terrain elevation sourced from the existing ETOPO/regional DEM unless a separately licensed, measured DEM is explicitly selected.
3. Export a georeferenced GLB and manifest. Split very large regions into bounded chunks; do not create one city-sized high-poly mesh.
4. Validate alignment against the existing Earth body-fixed coordinate frame and DEM. Regional meshes are overlays; they must not silently replace the global terrain sampler.
5. Connect approved region metadata to the Ship Computer's existing coordinate preview/registration flow. The Ship Computer remains the authority for selecting and registering destinations.

### 2. TerraForge terrain authoring

1. Run TerraForge only in Blender on a desktop authoring machine.
2. Use it to create optional local detail/biome geometry, not to invent real-world elevations.
3. For real Earth regions, constrain procedural detail to the existing DEM and keep collision aligned with the authoritative terrain sampler.
4. Export GLB for visual overlays or a documented height grid for a future explicit DEM-provider adapter.
5. Rebuild materials as lightweight Three.js materials; do not ship Cycles node graphs.

### 3. SpaceshipGenerator asset production

1. Use deterministic seeds so a fleet member can be regenerated exactly.
2. Add Star Frontier-specific constraints after generation: silhouette families, deck clearance, nacelle mounts, hardpoints, scale classes and original visual identity.
3. Export GLB offline. Generate LOD variants and simple collision hulls separately.
4. Keep the player Aurora-7 on its current authored geometry; procedural generation is initially for NPC/fleet variants and prototypes, not an automatic replacement of the player ship.

### 4. Neural Earth research adapter

1. Evaluate output quality and provenance offline before selecting any model or checkpoint.
2. Export only bounded, versioned elevation/biome/climate tiles in documented units and coordinate conventions.
3. Prototype an adapter that feeds the existing terrain-grid contract; keep ETOPO and regional DEM as the fallback and preserve one collision/elevation authority.
4. Consider browser WebGPU inference only as an optional capability after measured memory, startup, thermal and frame-time tests on target Android devices. The current documented model package is too large to make mandatory.

## Runtime and performance rules

- No Blender, Python, PyTorch, CUDA or Cycles dependency in the web/Android runtime.
- Runtime asset format preference: GLB/glTF; load on demand by region/destination, not all at startup.
- Apply mesh simplification, texture resizing/compression, material consolidation, LODs and collision proxies offline.
- Keep visual overlays and physical collision roles explicit. A visual building mesh must not become a collision surface by accident.
- Preserve Earth radius/scale, rotation frame, Blue Marble UV convention, ETOPO, regional DEM, quadtree/LOD, BT-01 coordinates and current transport behavior.
- Do not modify PR #84, #86 or #87 as part of this toolchain foundation. This work is isolated on its own branch.

## Acceptance checks for the first OSM milestone

- A small Jaú region exports to GLB plus manifest with OSM attribution and ODbL notice.
- Import aligns to the existing Earth frame without moving BT-01.
- Existing ETOPO/regional DEM remains the elevation/collision authority.
- Ship Computer can preview a coordinate and register a destination using the existing flow.
- Region assets are loaded on demand and have bounded triangle/texture budgets.
- Tests cover coordinate conversion, manifest validation, asset-role separation and no-regression of the existing global DEM fallback.

## Upstream references

- Blosm: https://github.com/vvoovv/blosm
- TerraForge: https://github.com/ameliesgit/TerraForge---Procedural-Terrain-Generation
- SpaceshipGenerator: https://github.com/a1studmuffin/SpaceshipGenerator
- Neural Earth: https://github.com/dunkean/neural-earth
- OpenStreetMap copyright and license: https://www.openstreetmap.org/copyright
