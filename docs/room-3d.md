# `@openscaffold/room-3d` Integration

Open Design Home consumes `@openscaffold/room-3d` as a pinned package — never by copy-pasting engine source files into this repository.

## Current Pin

- **Source repository:** `Open-Scaffold-Labs/RoomStudio` (private), path `packages/room-3d`
- **Pinned commit:** `872e19cfe8ee4b71ecad1c0901ac876952aa2ae7`
- **Package version:** `0.1.0`
- **Vendored tarball:** `vendor/openscaffold-room-3d-0.1.0-872e19cf.tgz`
- **SHA-256:** `f26d64d98e7f715abbbe811cf1d29ce77dd55b1566e9a34362fc17638b448563`
- **Dependency entry:** `client/package.json` → `"@openscaffold/room-3d": "file:../vendor/openscaffold-room-3d-0.1.0-872e19cf.tgz"`

Because `RoomStudio` is a private repository, Vercel builds of this public repo cannot fetch it directly via `git+https`. Packing the package at a pinned commit into `vendor/` keeps `cd client && npm install && cd ../server && npm install` and `cd client && npm run build` reproducible from a clean clone.

To update the pin when a newer `RoomStudio` commit is ready, run:

```bash
./scripts/update-room-3d.sh <full-commit-sha>
```

## Phase 2 Plan

In Phase 2, `@openscaffold/room-3d` will move out of `Open-Scaffold-Labs/RoomStudio` into its own standalone shared-module repository and registry package. At that point, `client/package.json` will switch from the vendored `file:` tarball to a standard semver range without changing any application imports (`@openscaffold/room-3d` and `@openscaffold/room-3d/viewer`).

## Three.js `0.183` Compatibility & Host Shims

`@openscaffold/room-3d@0.1.0` declares `peerDependencies.three: "0.151.x"`, while Open Design Home uses `three: "^0.183.2"`. We keep the vendored package untouched and handle the version difference strictly on the host side:

1. **Peer resolution (`client/package.json`)**:
   - Added `"overrides": { "@openscaffold/room-3d": { "three": "$three" } }` so `npm install` resolves a single `three@0.183.x` instance cleanly without `--legacy-peer-deps`.
2. **`renderer.outputEncoding = THREE.sRGBEncoding` (removed after r152)**:
   - `ImmersiveRoomViewer` assigns `renderer.outputEncoding = THREE.sRGBEncoding`. In Three.js `0.183`, `THREE.sRGBEncoding` is `undefined` and `outputColorSpace` defaults to `THREE.SRGBColorSpace`, so the assignment is a harmless no-op.
3. **Physically-based lighting intensities (changed in r155+)**:
   - Since Three.js r155, `PointLight` uses physically-based candela units (`decay = 2` style falloff) and `DirectionalLight`/`HemisphereLight` scale differently than r151. Under r183, the engine's default `0.4–0.78` hemisphere/sun intensities and `1.15–1.55` interior point light intensities render noticeably dimmer than intended, especially at dusk/evening (6 PM – 9 PM).
   - **Host-side lighting shim** (`client/src/game/room3dAdapter.mjs`): Our custom `RoomGeometryAdapter.buildDetailedRoomGeometry(...)` attaches a lightweight warm fill boost (ambient + soft bounce hemisphere + warm interior lamp boost lights tied to room fixtures) inside the room geometry group and disposes of them cleanly in `dispose()`. Because this lives in the host adapter, the vendored package is never edited.
4. **Live finish & furniture rendering (`client/src/game/room3dAdapter.mjs`)**:
   - The engine's built-in generic builder uses a single uniform wood color for all items. Our `RoomGeometryAdapter` renders custom wall paint, floor finish, baseboards, window trims, rugs, upholstered sofas/beds, tables, kitchen islands/cabinets, lamps with glowing shades, framed artwork, and plants directly from each item's `parts` and `color`/`materialRole` metadata in the `RoomScene`.
5. **Tailwind & Vite (`client/tailwind.config.js`, `client/vite.config.js`)**:
   - `tailwind.config.js` includes `./node_modules/@openscaffold/room-3d/src/**/*.{js,jsx,mjs}` so Tailwind emits all utility classes used by `ImmersiveRoomViewer`'s floating controls.
   - `vite.config.js` ensures Vite transforms JSX in `@openscaffold/room-3d/viewer` cleanly for both dev and production builds.
6. **Time-of-day quick presets**:
   - `ImmersiveRoomViewer` accepts `initialTimeMinutes` (initialized on mount) and owns its internal slider state, without exposing an imperative `setTimeMinutes` prop. Our viewer wrapper (`client/src/components/ChallengeRoomViewer.jsx`) provides quick **"Morning (10 AM)"**, **"Golden Hour (6 PM)"**, and **"Evening (9 PM)"** lighting preset buttons by updating a lightweight `timePresetVersion` key / `initialTimeMinutes` pair while preserving the user's current camera mode (`initialMode`) as closely as possible.
