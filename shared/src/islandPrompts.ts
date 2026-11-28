/**
 * One coding task, a procedurally generated Three.js floating island in a single HTML file. The
 * medium and the large text ask for the same program at two lengths, so the same request measures
 * prompt processing on a medium and on a large prompt; the large one pins down far more of it. The
 * day and night text is the coding test: the medium brief plus two named modes, described closely
 * enough to judge two answers side by side, with buttons the Text tab's preview can press. Every
 * machine gets these exact texts, so change them only with a new preset id: results recorded under
 * an id compare only with results for the same text.
 */

export const ISLAND_MEDIUM_PROMPT = `Create a single self-contained HTML file that renders a detailed, procedurally generated 3D floating island in the browser.

Constraints
- One file with inline CSS and JavaScript. Load Three.js 0.160.0 as an ES module from a CDN through an import map ("three" and "three/addons/" for OrbitControls and BufferGeometryUtils). No build tools, no other libraries, and no external models, images, textures or fonts: generate everything in code, and draw any sprite you need on a canvas.
- Use a seeded pseudo-random generator (for example mulberry32) for every random choice, and a seeded simplex noise implemented in the file, so the same seed always produces exactly the same island.

Terrain
- Build the top surface from a finely subdivided mesh (about 200 by 200 segments) displaced by fractal noise of 4 to 6 octaves and multiplied by a radial falloff, so the island is roughly round with an irregular, domain-warped outline. Keep heights in an array and write heightAt(x, z) and slopeAt(x, z) helpers that every other system uses.
- Raise a central mountain from a smooth radial bump plus ridged noise, about three times as high as the surrounding hills, with ridges and gullies.
- Carve a small lake basin on a gentle slope beside the mountain, and a river channel from the lake to the island edge whose bed always runs downhill.
- Build the underside as a separate mesh: a noisy, inverted cone of rock that starts exactly at the island outline with no visible seam and tapers to a point far below, with 8 to 15 stalactites of varying length hanging from it. Darken the rock with depth.
- Colour vertices by elevation and slope: sand along the lake shore and the low rim, grass on gentle low ground, darker forest green on mid slopes, grey bare rock wherever the slope is steep, and snow above a height threshold. Break up the band edges with noise so no boundary is a straight line.

Water
- The lake uses a custom ShaderMaterial: ripples from several summed waves, a colour that goes from shallow turquoise to deep blue with depth, a sun specular highlight, a Fresnel term, and a white foam band where the water meets the shore, computed from the terrain height under each point. It must respect the scene fog.
- The river is a ribbon mesh that follows the channel, with flowing, UV-scrolling streaks.
- Where the river reaches the edge it becomes a waterfall: a ribbon that falls off the rim with fast downward-scrolling streaks and fades out at the bottom, ending in a mist particle system (Points with additive blending and soft round sprites) that drifts and fades.

Vegetation and scatter
- Use InstancedMesh for everything repeated. Place items by sampling candidate positions with the seeded generator and rejecting any that are in water, on the river, too steep (cliffs), inside the village or outside the island.
- At least two tree species: conifers (trunk and stacked cones) at higher elevations and broadleaf trees (trunk and lumpy canopy) on lower ground, several hundred in total, with per-instance variation in scale, rotation and colour.
- Bushes, low-poly rocks, a few thousand grass tufts and flowers in at least three colours, clustered in meadows.

Village
- On a flat area near the lake: four to six small houses with pitched roofs, chimneys and windows that glow warmly after dusk; a wooden dock reaching into the lake; a windmill whose blades turn continuously; and a red-and-white lighthouse on a headland at the rim with a rotating spot light and a visible, sweeping beam (a transparent, additive cone) at night.
- Lanterns along a path between the houses. Use only a few real lights and fake the rest with emissive materials.

Sky and life
- Drifting low-poly clouds made of clustered spheres that move slowly and wrap around.
- A flock of 15 to 30 birds with flapping wings circling the mountain on varied paths, banking into their turns.
- Five or six smaller floating rocks around the island that bob and turn slowly, some with a tree on top.

Lighting and atmosphere
- A day/night cycle driven by a time of day from 0 to 24 hours. A directional sun moves across the sky and casts soft shadows (PCFSoftShadowMap, a 2048 shadow map, a shadow camera fitted to the island). A dimmer bluish moon light rises opposite the sun.
- A sky dome with a shader gradient from zenith to horizon whose colours change through night, dawn, day and dusk, visible sun and moon discs, and a star field that fades in at night.
- Distance fog whose colour follows the horizon colour, and a hemisphere light that dims at night. Windows, lanterns and the lighthouse beam fade in after dusk and out after dawn.

Interaction and HUD
- OrbitControls with damping, minimum and maximum zoom distances and a polar angle limit. Rotate slowly by itself after a few seconds without input, and stop as soon as the user interacts.
- A small, semi-transparent HUD panel with a time-of-day slider showing the time as HH:MM, a play/pause button for the cycle, a "New seed" button that rebuilds the whole island with a new seed and shows the seed, and an auto-rotate checkbox.
- Rebuilding disposes every old geometry, material and texture, so memory does not grow.

Performance and quality
- 60 fps on a mid-range laptop: InstancedMesh for repeated objects, merged geometry for the static village parts, a pixel ratio capped at 2, few shadow-casting lights, and no allocations inside the animation loop.
- Handle window resize, and use a clock so animation speed does not depend on frame rate.
- The code runs as is, with no console errors or warnings, no deprecated Three.js APIs, no placeholders and no TODOs. Comment the main sections.

Output only the complete HTML in one code block.`;

export const ISLAND_LARGE_PROMPT = `Create a single self-contained HTML file that renders a detailed, procedurally generated 3D floating island in the browser. This is a full specification: read all of it before you start. Every numbered requirement is checked, and where it gives a number, use that number.

1. Delivery
1.1 One HTML file. All CSS in one <style> element and all JavaScript in one <script type="module">. No build tools.
1.2 Load Three.js 0.160.0 through an import map, and nothing else from the network:
    "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"
    Import OrbitControls from three/addons/controls/OrbitControls.js and mergeGeometries from three/addons/utils/BufferGeometryUtils.js.
1.3 No external models, images, textures, fonts or audio. Any texture the scene needs (mist and star sprites, cloud glow) is drawn on a canvas at startup and wrapped in a CanvasTexture.
1.4 No placeholders, no TODOs, no stub functions, and no comments such as "simplified for brevity" or "add more here". Every feature in this specification is implemented in full.
1.5 No console errors or warnings in current Chrome, Firefox and Safari. Use no deprecated APIs: mergeGeometries rather than mergeBufferGeometries, renderer.outputColorSpace rather than outputEncoding, SRGBColorSpace for colour textures.

2. Code structure
2.1 Organise the script into commented sections in this order: configuration, random and noise, terrain, underside, water, river and waterfall, vegetation, village, sky and celestial bodies, clouds, birds, floating rocks, lighting and the day cycle, HUD, camera and input, build and dispose, animation loop.
2.2 One CONFIG object holds every tunable number named in this specification (island radius, heights, counts, speeds, colours), so the scene can be tuned in one place.
2.3 A buildWorld(seed) function creates everything that depends on the seed inside one THREE.Group called world. A disposeWorld() function traverses that group and disposes every geometry, material and texture it owns, then removes it. The renderer, camera, controls, sky dome, stars, sun and moon, lights and HUD are created once and persist across seeds.
2.4 Every animated part registers an update function (dt, elapsed, sky state) in an updaters array as it is built; the animation loop only iterates that array. disposeWorld() clears the updaters the world added.

3. Random generator and noise
3.1 The seed is a 32-bit unsigned integer. Use mulberry32 as the generator. Derive an independent stream for each system (terrain, lake and river, vegetation, village, clouds, birds, floating rocks) by hashing the seed together with a fixed name per stream, so that changing, say, the tree count never changes the terrain.
3.2 Implement 2D and 3D simplex noise in the file, with its permutation table shuffled by the terrain stream (Fisher-Yates).
3.3 Helpers: fbm(x, z, octaves) with lacunarity 2.0 and gain 0.5; ridged(x, z, octaves) built from 1 - |noise|, squared; and warp(x, z), which offsets the coordinates by a low-frequency fbm with an amplitude of 8 units, for natural-looking outlines.
3.4 The first seed comes from the URL hash (#seed=12345) when present, otherwise 1337. "New seed" draws a fresh seed with crypto.getRandomValues and writes it to the hash with history.replaceState, so a copied link reproduces the same island.

4. Terrain: the top surface
4.1 Island radius R = 60 units. The outline is a closed curve r(theta) = R * (1 + 0.18 * n(theta)), where n is warped noise sampled around a circle, so the island is roughly round but irregular, with two or three headlands and bays.
4.2 Build the top surface as a disc mesh clipped to that outline: 200 concentric rings and 256 segments around, or an equivalent grid of at least 40,000 vertices with every triangle outside the outline removed. Keep each vertex's height in a Float32Array grid at 1 unit spacing as well, and write heightAt(x, z) (bilinear) and slopeAt(x, z) (0 for flat, 1 for vertical, from the height gradient). Every other system places itself with these two helpers.
4.3 Height before falloff: base = fbm(x * 0.02, z * 0.02, 5) * 6, plus hills = ridged(x * 0.035, z * 0.035, 4) * 4.
4.4 Mountain: centred within 10 units of the island centre (the offset comes from the terrain stream), a Gaussian bump with a peak of 28 units and a radius of 18 units, plus ridged noise of amplitude 6 that only applies inside the mountain's radius, so the peak has ridges and gullies rather than a smooth dome.
4.5 Falloff: the height is multiplied by smoothstep from 1 at 0.6 of the local outline radius down to 0.15 at the outline, and the rim sits at a height of about 2 units, so the island ends in low cliffs.
4.6 Recompute vertex normals after every change to the heights (the lake basin, the river and the village flattening below).

5. Terrain colours
5.1 Vertex colours on a MeshStandardMaterial (roughness 0.92, metalness 0, smooth shading). Palette: sand #d8c48a, grass #6aa84f, dry grass #9bb35a, forest #2f6b34, rock #7a7268, dark rock #4a443f, snow #f4f6f8, path dirt #8a6f4d.
5.2 Rules, applied in this order: slope above 0.6 is rock, and above 0.8 dark rock; height above 21 plus noise of amplitude 2 is snow, but only where the slope is below 0.7; within 1 unit above the lake surface, and within 2 units of the rim height near the outline, is sand; mid heights from 7 to 17 are forest; everything else is grass, mixed with dry grass by low-frequency noise.
5.3 Blend across every boundary over a band of about 1 unit using noise, so no boundary is a straight line, and jitter each vertex's brightness by up to 4 percent.
5.4 The village path (section 10.7) is painted into the vertex colours with path dirt.

6. Underside
6.1 A separate mesh. Its top ring uses exactly the same positions as the top surface's outline vertices, so there is no gap or seam between them.
6.2 Below that, 40 rings going down to a depth of 45 units. Each ring's radius shrinks with depth on a curve (fast at first, then slower) and is displaced in and out by 3D noise of amplitude 4, and the mesh closes to a point at the bottom.
6.3 Hang 8 to 15 stalactites from the lower half: long, thin noisy cones from 4 to 14 units in length, merged into the underside geometry.
6.4 Colour by depth from #5b4a3c at the rim to #3a2e26 at the tip, with dark strata bands from noise. Flat shading.

7. Lake and river
7.1 Lake: choose a site on a gentle slope 20 to 30 units from the centre, not on the mountain. Carve a smooth bowl of radius 9 that reaches 3 units below the lake surface. The lake surface level is the lowest height on the bowl's rim minus 0.3, so the water never spills over the bank.
7.2 River: start at the lake's lowest rim point and march outward towards the outline in 1 unit steps. Each step follows the downhill gradient, bent by noise and biased away from the centre, until it reaches the outline. Smooth the points with a CatmullRomCurve3.
7.3 Carve a channel 2.5 units wide and 1 unit deep along the curve, using the distance to the curve with a smooth cross-section, and force the bed to descend monotonically from the lake to the rim.
7.4 The river must not cross the village site or the lighthouse headland. If it would, take the next candidate lake site.

8. Water rendering
8.1 The lake surface is a disc mesh of 64 rings at the lake level, using a ShaderMaterial that includes Three.js's fog uniforms and fog shader chunks so the scene fog applies to it.
8.2 Uniforms: uTime, uSunDir, uSunColor, uMoonDir, uNight, uShallow #3fa3a8, uDeep #1d5a78, uFoam #f2fbff, and a DataTexture holding the terrain heights over the lake's bounds.
8.3 Vertex shader: displace the surface by the sum of three directional sine waves with amplitudes no larger than 0.08 units, and pass the analytic normal from their derivatives.
8.4 Fragment shader: water depth = lake level minus the terrain height sampled from the DataTexture; mix from shallow to deep colour over the first 2.5 units of depth; a foam band where the depth is under 0.35, broken up by animated noise; a Fresnel term (Schlick, F0 0.02) that blends towards the sky colour; a Blinn-Phong sun highlight with exponent 120, replaced by a dimmer moon highlight at night; opacity from 0.6 in the shallows to 0.9 in the deep.
8.5 River: a ribbon mesh along the river curve, 2.2 units wide and 0.15 above the bed, with the same palette and streaks scrolling along the flow at 1.5 units per second, and white water streaks wherever the bed is steeper.
8.6 Waterfall: where the river meets the outline, a ribbon that curves slightly outward and then falls 35 units, with a shader of fast downward-scrolling streaks whose alpha fades over its last third.
8.7 Mist: 400 particles in one Points object with a soft round CanvasTexture sprite, additive blending and depthWrite off. Particles spawn in the falling stream and around its lower end, drift outward and slightly up, grow, fade out and are recycled. Update their positions in a preallocated Float32Array and flag the attribute for upload; never allocate per frame. A few spray particles also leave the lip of the fall.

9. Vegetation and scatter
9.1 Every repeated object is an InstancedMesh, one per material part (for example trunks and canopies), set once with static usage and a computed bounding sphere so frustum culling works. Use instanceColor for colour variation.
9.2 Placement: sample candidates with the vegetation stream and accept a candidate only if it is above the lake surface plus 0.4, at least 1 unit from the river ribbon's edge, below the item's slope limit, outside the village and lighthouse areas, and inside 0.95 of the local outline radius. Keep a minimum spacing per kind with a spatial hash grid.
9.3 Conifer: a trunk cylinder and three stacked cones. Heights 8 to 22, slope below 0.45, 350 instances, colours from #1f4d2b to #2e6b3a, spacing 2.2 units.
9.4 Broadleaf: a trunk and a noisy icosahedron canopy (detail 1, vertices displaced). Heights 1.5 to 12, slope below 0.35, 250 instances, colours from #3d7a2f to #5c9a3a, with 10 percent in autumn colours around #b5862f, spacing 2.4 units.
9.5 Bushes: 300 squashed icosahedra, slope below 0.5, clustered near trees and along the lake shore.
9.6 Rocks: 150 dodecahedra with non-uniform scale and random rotation, slope below 0.6, more of them on steeper ground and near the mountain.
9.7 Grass tufts: 4,000 instances of three crossed blades, slope below 0.4, swaying in the wind through onBeforeCompile on their material (a vertex shader offset that grows with blade height and varies with instance position and time).
9.8 Flowers: 800 instances with colours #e84a5f, #f6d743, #ffffff and #9b6ade, clustered in meadow patches where low-frequency noise is above a threshold, never in forest.
9.9 Trees stand upright whatever the slope; rocks and grass tilt halfway towards the surface normal. Sink every base 0.1 units into the ground. Trees and rocks cast shadows; grass and flowers only receive them.

10. Village
10.1 Site: score 200 candidate points by flatness (height variation within a radius of 8), height from 2 to 6, distance to the lake under 15 units and distance from the mountain, and take the best. Flatten the terrain smoothly within a radius of 10 before the vegetation is placed, then recompute normals and colours.
10.2 Five houses of varied sizes, each turned to face a small central square. Plaster walls #e8dcc4 or #d9c3a0, pitched roofs (triangular prisms) #8b3a2e or #6b4a3a, a stone chimney, a door and two to four windows. Merge each house's static parts into one geometry per material with mergeGeometries.
10.3 Windows: small planes with a warm #ffcf7a emissive material whose intensity follows the night factor, 0 by day and 1.2 at night. A few windows stay dark, chosen by the village stream.
10.4 Dock: from the shore point of the lake nearest the village, 8 units of instanced planks on posts reaching over the water, with a small rowboat tied at the end that rocks gently.
10.5 Windmill: a tapered stone tower, a wooden cap and four lattice blades (sails built from thin boxes) on a hub that turns at 0.6 radians per second, with a slow variation like gusting wind.
10.6 Lighthouse: on the headland farthest from the village, a tower striped red and white, with a gallery rail and a glass lantern room holding an emissive lamp. A SpotLight (angle 0.25, penumbra 0.5, distance 120, no shadows) turns horizontally at 0.8 radians per second, and a beam mesh follows it: an open cone with an additive ShaderMaterial whose alpha fades along its length and towards its edges. Both appear only at night, fading in with the night factor.
10.7 A path of dirt runs from the square to the dock and to the windmill. Eight lanterns stand along it: a post and an emissive glowing box each.
10.8 Real lights: the sun, the moon, a hemisphere light, the lighthouse spot light and at most two point lights for the village glow at night. Every other light source is emissive only.

11. Sky, sun, moon and stars
11.1 A sky dome: a sphere of radius 500, BackSide, depthWrite off, not affected by fog, with a ShaderMaterial that grades from a top colour to a horizon colour to a bottom colour by view direction, plus a sun disc with a soft glow (a pow falloff) and a moon disc.
11.2 Colours by sun elevation, interpolated smoothly between these keys: night top #0b1026, horizon #1b2140; dawn top #4a6fa5, horizon #f4a261; day top #3b82d6, horizon #a9d3f5; dusk top #3a3f7a, horizon #f28e5c.
11.3 Stars: 2,000 points on a sphere of radius 450 with random sizes, twinkling in a shader driven by time and a per-star phase attribute. Their opacity is the night factor, and they turn slowly with the sky.
11.4 Fog: THREE.Fog from 120 to 450 units, its colour set to the current horizon colour every frame.

12. Day and night cycle
12.1 The time of day runs from 0 to 24 hours. When playing, a full day takes 4 minutes. Sunrise is at 06:00 and sunset at 18:00, the sun reaches an elevation of 65 degrees at noon, and its azimuth sweeps from east to west. The moon is opposite the sun.
12.2 Sun: a DirectionalLight whose intensity goes from 0 below the horizon to 2.8 at noon, coloured warm orange near the horizon and white high up. Moon: a DirectionalLight of intensity 0.35, colour #9fb4ff. Hemisphere light: from 0.6 by day to 0.12 at night, its sky colour following the sky.
12.3 Shadows: PCFSoftShadowMap, map size 2048, an orthographic shadow camera of plus and minus 75 units fitted to the island, bias -0.0005, normalBias 0.02. Only one light casts shadows at a time: the sun by day, the moon at night, switched as the sun crosses the horizon.
12.4 The night factor goes smoothly from 0 at a sun elevation of 6 degrees to 1 at -6 degrees. It drives the windows, lanterns, village point lights, lighthouse beam, stars and tone-mapping exposure, and every one of them fades rather than switches.
12.5 Renderer: antialias on, ACESFilmicToneMapping, exposure 1.0 by day falling to 0.8 at night, outputColorSpace SRGBColorSpace, shadows enabled.

13. Clouds
13.1 12 to 18 clouds. Each is 6 to 12 spheres of varied size merged into one geometry, with a flat-shaded white MeshStandardMaterial at opacity 0.92.
13.2 They drift along one wind direction at 1.5 units per second at heights from 30 to 55, each at a slightly different speed, and wrap around once more than 160 units from the centre. Their colour is tinted towards the horizon colour at dawn and dusk and darkened at night.

14. Birds
14.1 24 birds. Each is a small body and two triangular wings, drawn with three InstancedMeshes (bodies, left wings, right wings) so the whole flock costs three draw calls.
14.2 Flight: each bird follows its own ellipse of radius 30 to 55 around the mountain at a height of 30 to 45, with a slow vertical wave, plus a small offset from a shared flock path so they fly loosely together. A bird faces its direction of travel and banks into its turns.
14.3 Wings flap at 4 to 6 beats per second, with every bird gliding with its wings held still now and then. Rebuild the bird instance matrices every frame from reused temporary objects.

15. Floating rocks
15.1 Six rocks at 75 to 100 units from the centre: a small grassy top over an inverted noisy cone, coloured with the same rules as the island, with radii from 2 to 5.
15.2 Each bobs up and down by 0.8 units with a period of 6 to 10 seconds and turns slowly. Two of them carry a small tree.

16. Camera and controls
16.1 PerspectiveCamera with a field of view of 50, near 0.5 and far 1200, starting at (110, 70, 110) and looking at (0, 5, 0).
16.2 OrbitControls: enableDamping with dampingFactor 0.06, minDistance 40, maxDistance 260, maxPolarAngle 0.85 * PI so the underside can be seen without flipping over, panning on, and the target clamped to a box around the island.
16.3 Auto-rotate at speed 0.4 after 6 seconds without input (using the controls' start and end events), stopping at once on any pointer or wheel input. The HUD checkbox switches the behaviour on and off.

17. HUD
17.1 A fixed panel at the top left, at most 260 px wide, background rgba(10, 14, 24, 0.6), backdrop-filter blur(6px), a 10 px border radius and the system font at 13 px.
17.2 It shows a title, "Floating Island", and the current seed in a monospace font.
17.3 A time-of-day slider from 0 to 24 in steps of 0.05, with the time as HH:MM next to it. Dragging the slider pauses the cycle. A play/pause button resumes or pauses it.
17.4 A "New seed" button, and an auto-rotate checkbox, checked by default.
17.5 A frames-per-second readout, updated twice a second from the frames counted in the last half second.
17.6 Keyboard shortcuts: Space plays or pauses, N makes a new seed, R toggles auto-rotate. Ignore them while a text field has focus.
17.7 Use real <input>, <button> and <label> elements. Pointer events on the panel must not reach OrbitControls.

18. Regeneration
18.1 On a new seed, show a "Generating…" overlay, wait one animation frame so it paints, dispose the old world, build the new one, and hide the overlay.
18.2 A rebuild takes about one second or less on a mid-range laptop, and memory stays flat over repeated rebuilds (check renderer.info.memory).

19. Performance
19.1 60 fps on a mid-range laptop with integrated graphics, at most 150 draw calls (renderer.info.render.calls) and at most 600,000 triangles in a daytime view.
19.2 Renderer pixel ratio min(devicePixelRatio, 2).
19.3 No allocations in the animation loop: declare temporary Vector3, Quaternion, Matrix4 and Color objects once and reuse them.
19.4 Only the birds' and the dock boat's matrices change per frame; every static InstancedMesh is set once.
19.5 Only the terrain, underside, trees, rocks, houses, windmill and lighthouse cast shadows.
19.6 Clamp the frame delta to 0.1 seconds, so returning to the tab does not make things jump.
19.7 Use renderer.setAnimationLoop. Handle window resize: camera aspect, renderer size and any resolution uniforms.

20. Acceptance checklist. Before you answer, check that the finished page:
- shows the whole island, its underside and stalactites, the lake, the river and the waterfall with mist at load, with no console errors or warnings;
- shows the same island again for the same seed after a reload, and a different one for a new seed;
- never places a tree, bush, rock, grass tuft or flower in water, on the river, on a cliff or floating above the ground;
- shows windows, lanterns, the lighthouse beam and stars only at night, fading in and out;
- moves the sun and moon, the sky colours and the shadows smoothly as the time slider moves;
- turns the windmill, flaps and circles the birds, drifts the clouds, bobs the floating rocks and moves the water continuously;
- keeps the HUD working and the frame rate steady through many rebuilds.

Output only the complete HTML in one code block, with no explanation before or after it.`;

/** What the coding test adds to the medium brief: day mode and night mode, and how each must look. */
export const ISLAND_DAY_NIGHT_SECTION = `Day mode and night mode
- Two buttons in the HUD: "Day" with the id "mode-day" and "Night" with the id "mode-night". Each pauses the cycle and moves the time of day smoothly, over about two seconds, to 12:00 or to 00:00, so the sky, the lights and the shadows travel there instead of jumping. The page opens in day mode at 12:00 with the cycle paused. The button of the mode in view is marked with aria-pressed and a highlight, and neither is marked at dawn or dusk.
- Day mode is bright and clear: a saturated blue sky paling to the horizon, white clouds with soft grey undersides, a warm sun with crisp soft shadows, a turquoise lake with a moving sun glint, thin smoke rising from the chimneys, butterflies over the flower meadows, and no lamp lit anywhere.
- Night mode is dark but readable, never black: a deep navy sky, twinkling stars, a moon disc with a soft halo, cool blue moonlight that casts faint shadows and rims the mountain, the moon's reflection broken up by the lake's ripples, warm windows, lit lanterns that put pools of light on the path, the lighthouse beam sweeping through thin haze, fireflies drifting over the meadows as small additive points, and clouds that are dark with a faint silver edge.
- One night factor from 0 to 1, taken from the sun's elevation, drives every one of these, so each fades in and out and nothing pops. The HUD panel follows it too: light translucent glass with dark text by day, dark glass with light text by night.`;

const HUD_HEADING = '\n\nInteraction and HUD\n';

/** The coding test: the medium brief with the day and night modes described before its HUD. */
export const ISLAND_DAY_NIGHT_PROMPT = ISLAND_MEDIUM_PROMPT.replace(
  HUD_HEADING,
  `\n\n${ISLAND_DAY_NIGHT_SECTION}${HUD_HEADING}`,
);
