// Host-side RoomGeometryAdapter for @openscaffold/room-3d.
// Renders custom wall paint, flooring, baseboards, window casings, multi-part
// colored furniture/finishes, and a Three.js 0.183 lighting-intensity shim
// without ever modifying the vendored @openscaffold/room-3d package.

import { defaultRoomGeometryAdapter, METRES_PER_INCH, roomBoundsInches } from '@openscaffold/room-3d';

function materialPropsForRole(role, colorHex) {
  switch (role) {
    case 'metal':
      return { color: colorHex, roughness: 0.34, metalness: 0.68 };
    case 'stone':
      return { color: colorHex, roughness: 0.42, metalness: 0.04 };
    case 'wood':
      return { color: colorHex, roughness: 0.64, metalness: 0.03 };
    case 'ceramic':
      return { color: colorHex, roughness: 0.5, metalness: 0.05 };
    case 'upholstery':
      return { color: colorHex, roughness: 0.92, metalness: 0.0 };
    case 'rug':
      return { color: colorHex, roughness: 0.96, metalness: 0.0 };
    case 'foliage':
      return { color: colorHex, roughness: 0.78, metalness: 0.0 };
    case 'art':
      return { color: colorHex, roughness: 0.75, metalness: 0.02 };
    case 'lamp-shade':
      return {
        color: colorHex,
        roughness: 0.65,
        metalness: 0.0,
        emissive: colorHex,
        emissiveIntensity: 0.45,
      };
    case 'glass':
      return {
        color: colorHex,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.78,
      };
    default:
      return { color: colorHex, roughness: 0.74, metalness: 0.02 };
  }
}

export const challengeRoom3dAdapter = {
  ...defaultRoomGeometryAdapter,

  buildDetailedRoomGeometry(THREE, world, scene) {
    const bounds = roomBoundsInches(scene);
    if (!bounds) return null;

    const unit = METRES_PER_INCH;
    const walls = defaultRoomGeometryAdapter.roomWalls(scene);
    const openings = defaultRoomGeometryAdapter.roomOpenings(scene, walls);

    const geometries = [];
    const materials = [];
    const materialCache = new Map();
    const wallGroups = [];
    const pickables = [];
    const furnitureMeshes = [];
    const addedNodes = [];

    const getPartMaterial = (role, hex) => {
      const key = `${role || 'default'}|${hex || '#d8cfc0'}`;
      if (materialCache.has(key)) return materialCache.get(key);
      const mat = new THREE.MeshStandardMaterial(materialPropsForRole(role, hex || '#d8cfc0'));
      materialCache.set(key, mat);
      materials.push(mat);
      return mat;
    };

    const wallHex = scene?.surfaces?.wall?.hex || '#f4efe6';
    const floorHex = scene?.surfaces?.floor?.hex || '#d2ba95';
    const floorRoughness = scene?.surfaces?.floor?.roughness ?? 0.72;

    const floorMat = new THREE.MeshStandardMaterial({
      color: floorHex,
      roughness: floorRoughness,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: wallHex,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#f8f5ef',
      roughness: 0.68,
      metalness: 0.02,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#f7f4ee',
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d4e8ef',
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const doorWoodMat = new THREE.MeshStandardMaterial({
      color: '#b79670',
      roughness: 0.62,
      metalness: 0.04,
    });
    materials.push(floorMat, wallMat, trimMat, ceilingMat, glassMat, doorWoodMat);

    // Three.js r155+ lighting shim: physically-based light units make r151 intensities
    // appear dim. Add gentle balanced bounce fill + soft shadowless fill so rooms stay
    // bright, inviting, and color-accurate while preserving the time-of-day slider mood.
    const shimLightsGroup = new THREE.Group();
    shimLightsGroup.name = 'Three 0.183 lighting shim';
    const bounceHemi = new THREE.HemisphereLight('#fffbf3', '#b8a894', 0.88);
    const softFill = new THREE.DirectionalLight('#fff6e8', 0.52);
    softFill.position.set(
      (bounds.center[0] + bounds.width * 0.45) * unit,
      (bounds.height * 1.65) * unit,
      (bounds.center[1] + bounds.depth * 0.55) * unit
    );
    shimLightsGroup.add(bounceHemi, softFill);

    // Subtle warm fixture boost near declared scene lights
    for (const lightDef of (scene.lights || []).slice(0, 3)) {
      const warmGlow = new THREE.PointLight('#ffe2ba', 1.4, Math.max(5, bounds.span * unit * 1.4), 1.35);
      warmGlow.position.set(lightDef.x * unit, lightDef.z * unit, lightDef.y * unit);
      shimLightsGroup.add(warmGlow);
    }
    world.add(shimLightsGroup);
    addedNodes.push(shimLightsGroup);

    // Floor & ceiling polygon
    const shape = new THREE.Shape();
    scene.outline.forEach(([x, y], i) =>
      i ? shape.lineTo(x * unit, -y * unit) : shape.moveTo(x * unit, -y * unit)
    );
    shape.closePath();
    const floorGeo = new THREE.ShapeGeometry(shape);
    geometries.push(floorGeo);

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    world.add(floor);
    addedNodes.push(floor);

    const ceiling = new THREE.Mesh(floorGeo, ceilingMat);
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.y = bounds.height * unit;
    ceiling.receiveShadow = true;
    ceiling.visible = false;
    world.add(ceiling);
    addedNodes.push(ceiling);

    // Architectural walls with baseboards and window casings
    for (const wall of walls) {
      const group = new THREE.Group();
      group.position.set(wall.a[0] * unit, 0, wall.a[1] * unit);
      group.rotation.y = -Math.atan2(wall.tangent[1], wall.tangent[0]);
      const thickness = Math.max(4, wall.thickness);

      for (const panel of defaultRoomGeometryAdapter.wallPanels(wall, openings)) {
        const pw = (panel.to - panel.from) * unit;
        const ph = (panel.top - panel.bottom) * unit;
        const pd = thickness * unit;
        if (pw <= 0.001 || ph <= 0.001) continue;

        const geo = new THREE.BoxGeometry(pw, ph, pd);
        geometries.push(geo);
        const mesh = new THREE.Mesh(geo, wallMat);
        mesh.position.set(
          ((panel.from + panel.to) / 2) * unit,
          ((panel.bottom + panel.top) / 2) * unit,
          0
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Crisp baseboard trim on floor-touching wall panels
        if (panel.bottom <= 0.5) {
          const baseH = 4.2 * unit;
          const baseGeo = new THREE.BoxGeometry(pw, baseH, (thickness + 0.9) * unit);
          geometries.push(baseGeo);
          const baseMesh = new THREE.Mesh(baseGeo, trimMat);
          baseMesh.position.set(((panel.from + panel.to) / 2) * unit, baseH / 2, 0);
          baseMesh.receiveShadow = true;
          group.add(baseMesh);
        }
      }

      // Window glazing, frames, and center mullion
      for (const opening of openings.filter((o) => o.wallId === wall.id && /window/.test(o.kind))) {
        const ow = (opening.to - opening.from) * unit;
        const oh = (opening.top - opening.bottom) * unit;
        const midX = ((opening.from + opening.to) / 2) * unit;
        const midY = ((opening.bottom + opening.top) / 2) * unit;
        if (ow <= 0.001 || oh <= 0.001) continue;

        const paneGeo = new THREE.BoxGeometry(ow, oh, 0.018);
        geometries.push(paneGeo);
        const pane = new THREE.Mesh(paneGeo, glassMat);
        pane.position.set(midX, midY, 0);
        group.add(pane);

        const frameD = (thickness + 0.7) * unit;
        const bar = 2.2 * unit;
        const sillGeo = new THREE.BoxGeometry(ow + bar * 2, bar, frameD * 1.15);
        const headGeo = new THREE.BoxGeometry(ow + bar * 2, bar, frameD);
        const jambGeo = new THREE.BoxGeometry(bar, oh, frameD);
        const mullionGeo = new THREE.BoxGeometry(1.1 * unit, oh, 0.05);
        geometries.push(sillGeo, headGeo, jambGeo, mullionGeo);

        const sill = new THREE.Mesh(sillGeo, trimMat);
        sill.position.set(midX, opening.bottom * unit + bar / 2, 0);
        const head = new THREE.Mesh(headGeo, trimMat);
        head.position.set(midX, opening.top * unit - bar / 2, 0);
        const leftJamb = new THREE.Mesh(jambGeo, trimMat);
        leftJamb.position.set(opening.from * unit + bar / 2, midY, 0);
        const rightJamb = new THREE.Mesh(jambGeo, trimMat);
        rightJamb.position.set(opening.to * unit - bar / 2, midY, 0);
        const mullion = new THREE.Mesh(mullionGeo, trimMat);
        mullion.position.set(midX, midY, 0);
        group.add(sill, head, leftJamb, rightJamb, mullion);
      }

      world.add(group);
      addedNodes.push(group);
      wallGroups.push({ group, wall });
    }

    // Multi-part colored furniture & decor assemblies
    const furnitureGroup = new THREE.Group();
    furnitureGroup.name = 'Challenge furniture';
    world.add(furnitureGroup);
    addedNodes.push(furnitureGroup);

    for (const item of scene.items || []) {
      if (item.visible === false) continue;
      for (const part of item.parts || []) {
        const pw = Math.max(0.25, part.w) * unit;
        const pd = Math.max(0.25, part.d) * unit;
        const ph = Math.max(0.25, part.h || item.h || 1) * unit;
        const px = (item.x + part.x + part.w / 2) * unit;
        const py = ((part.z || 0) + (part.h || item.h || 1) / 2) * unit;
        const pz = (item.y + part.y + part.d / 2) * unit;

        const geo = new THREE.BoxGeometry(pw, ph, pd);
        geometries.push(geo);
        const mat = getPartMaterial(part.materialRole, part.color || item.finishHex);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(px, py, pz);
        mesh.castShadow = part.materialRole !== 'rug';
        mesh.receiveShadow = true;
        mesh.userData.sourceItemId = item.id;
        mesh.userData.partKind = part.kind;

        furnitureGroup.add(mesh);
        pickables.push(mesh);
        furnitureMeshes.push(mesh);
      }
    }

    return {
      pickables,
      walls: wallGroups,
      ceiling,
      materials: { cabinetry: doorWoodMat, glass: glassMat },
      furnitureMeshes,
      updateCutaway(camera) {
        for (const { group, wall } of wallGroups) {
          const midX = ((wall.a[0] + wall.b[0]) / 2) * unit;
          const midZ = ((wall.a[1] + wall.b[1]) / 2) * unit;
          group.visible =
            !wall.cutaway ||
            (camera.position.x - midX) * wall.inward[0] +
              (camera.position.z - midZ) * wall.inward[1] >=
              -0.04;
        }
      },
      dispose() {
        for (const node of addedNodes) world.remove(node);
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
      },
    };
  },
};
