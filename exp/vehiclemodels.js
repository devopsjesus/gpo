// Toy vehicles moulded like the army men: one colour of plastic, our own shapes.
// Built in code; the number given to each part is only how light or dark it is.
// The front is toward +z, as a soldier faces. A turret or gun is a second layer
// that swivels about its mount.
(function () {
  const PI = Math.PI;
  const kit = () => window.Models.kit;
  const box = (w, h, d, at, shade = 1, rot = [0, 0, 0], round = 0.03) => kit().part(
    kit().roundBox(w, h, d, Math.min(round, w / 2.2, h / 2.2, d / 2.2), 3), at, rot, undefined, shade);
  const disc = (r, deep, at, shade, rot = [0, 0, PI / 2], sides = 18) =>
    kit().part(new THREE.CylinderGeometry(r, r, deep, sides), at, rot, undefined, shade);
  const rod = (a, b, r, shade) => kit().rod(a, b, r, r, shade);
  const ball = (r, at, shade, scale) => kit().part(new THREE.SphereGeometry(r, 12, 9), at, [0, 0, 0], scale, shade);

  // A road wheel with a tread and a hub, its axle running across.
  function wheel(x, y, z, r, wide) {
    const out = Math.sign(x) || 1, parts = [disc(r, wide, [x, y, z], 0.62), disc(r * 0.62, wide + 0.03, [x, y, z], 0.95),
      disc(r * 0.24, wide + 0.09, [x, y, z], 0.75)];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2;
      parts.push(box(wide + 0.01, 0.07, 0.09, [x, y + Math.sin(a) * r, z + Math.cos(a) * r], 0.5, [-a, 0, 0], 0.01));
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * PI * 2 + 0.4;
      parts.push(ball(0.028, [x + out * (wide / 2 + 0.02), y + Math.sin(a) * r * 0.42, z + Math.cos(a) * r * 0.42], 0.6));
    }
    return parts;
  }

  // A caterpillar track: a rounded band with cross pieces, and wheels in its side.
  function track(x, z, long, high, wide, wheels) {
    const r = high / 2, parts = [box(wide - 0.04, high - 0.08, long - high, [x, r, z], 0.5)];
    for (const end of [-1, 1]) parts.push(disc(r - 0.02, wide - 0.04, [x, r, z + (end * (long - high)) / 2], 0.5));
    const run = long - high, links = Math.round(long / 0.16);
    for (let k = 0; k <= links; k++) {
      const at = z - run / 2 + (run * k) / links;
      parts.push(box(wide, 0.055, 0.09, [x, high - 0.02, at], 0.78, [0, 0, 0], 0.01),
        box(wide, 0.055, 0.09, [x, 0.04, at], 0.6, [0, 0, 0], 0.01));
    }
    for (const end of [-1, 1]) {
      for (const a of [-0.9, -0.3, 0.3, 0.9]) {
        parts.push(box(wide, 0.055, 0.09, [x, r + Math.sin(a) * (r - 0.02), z + end * (run / 2 + Math.cos(a) * (r - 0.02))],
          0.7, [-end * a + PI / 2, 0, 0], 0.01));
      }
    }
    const out = Math.sign(x);
    for (let k = 0; k < wheels; k++) {
      const at = z - run / 2 + (run * k) / (wheels - 1);
      parts.push(disc(r * 0.6, 0.08, [x + out * (wide / 2 - 0.02), r, at], 0.92), disc(r * 0.22, 0.14, [x + out * (wide / 2 - 0.02), r, at], 0.68));
    }
    return parts;
  }

  // A man moulded into his seat, from the hips up.
  function crewman(x, y, z) {
    return [
      box(0.34, 0.36, 0.24, [x, y + 0.18, z], 0.98, [0, 0, 0], 0.11),
      ...rod([x - 0.19, y + 0.3, z], [x - 0.12, y + 0.14, z + 0.22], 0.055, 0.9),
      ...rod([x + 0.19, y + 0.3, z], [x + 0.12, y + 0.14, z + 0.22], 0.055, 0.9),
      ball(0.125, [x, y + 0.47, z + 0.02], 1.05),
      ball(0.165, [x, y + 0.53, z + 0.01], 0.9, [1, 0.68, 1.05]),
      disc(0.175, 0.025, [x, y + 0.515, z + 0.01], 0.82, [0, 0, 0]),
    ];
  }

  // ---------- jeep ----------
  function jeep(crew) {
    const parts = [];
    for (const x of [-0.55, 0.55]) for (const z of [-0.66, 0.7]) parts.push(...wheel(x, 0.27, z, 0.27, 0.22));
    parts.push(box(0.8, 0.16, 2.02, [0, 0.38, 0], 0.66),
      // Bonnet, grille and lamps.
      box(0.78, 0.3, 0.7, [0, 0.62, 0.66], 1, [0.04, 0, 0], 0.08),
      box(0.7, 0.26, 0.05, [0, 0.6, 1.02], 0.8),
      box(1.14, 0.1, 0.12, [0, 0.4, 1.09], 0.72));
    for (const x of [-0.21, -0.105, 0, 0.105, 0.21]) parts.push(box(0.04, 0.2, 0.03, [x, 0.6, 1.05], 1.12));
    for (const x of [-0.31, 0.31]) parts.push(disc(0.075, 0.07, [x, 0.66, 1.04], 1.25, [PI / 2, 0, 0]));
    for (const x of [-0.54, 0.54]) {
      parts.push(box(0.3, 0.07, 0.56, [x, 0.6, 0.7], 1.05), box(0.3, 0.07, 0.24, [x, 0.53, 1.02], 1.05, [0.6, 0, 0]),
        // The open tub behind.
        box(0.09, 0.38, 1.1, [x * 0.93, 0.62, -0.46], 1), box(0.13, 0.05, 1.12, [x * 0.93, 0.82, -0.46], 1.14));
    }
    parts.push(box(1.08, 0.38, 0.09, [0, 0.62, -0.98], 0.96), box(0.92, 0.06, 1.0, [0, 0.47, -0.45], 0.72),
      box(1.02, 0.2, 0.08, [0, 0.66, 0.3], 0.9),
      // Windscreen frame, tipped back a little.
      ...rod([-0.46, 0.72, 0.31], [-0.45, 1.2, 0.2], 0.035, 1.05), ...rod([0.46, 0.72, 0.31], [0.45, 1.2, 0.2], 0.035, 1.05),
      ...rod([-0.47, 1.2, 0.2], [0.47, 1.2, 0.2], 0.045, 1.1), ...rod([0, 0.75, 0.3], [0, 1.2, 0.2], 0.025, 0.9),
      // Seats, wheel, spare and a can.
      box(0.32, 0.32, 0.09, [-0.24, 0.7, -0.24], 0.8), box(0.32, 0.32, 0.09, [0.24, 0.7, -0.24], 0.8),
      box(0.8, 0.14, 0.24, [0, 0.58, -0.8], 0.8),
      kit().part(new THREE.TorusGeometry(0.13, 0.025, 6, 20), [-0.24, 0.88, 0.14], [-0.9, 0, 0], undefined, 0.6),
      ...[disc(0.25, 0.15, [0.12, 0.68, -1.1], 0.62, [PI / 2, 0, 0]), disc(0.14, 0.18, [0.12, 0.68, -1.1], 0.95, [PI / 2, 0, 0])],
      box(0.2, 0.3, 0.12, [-0.34, 0.66, -1.08], 0.86));
    const seats = [[-0.24, 0.54, -0.06], [0.2, 0.56, -0.66], [-0.22, 0.56, -0.66]];
    for (let k = 0; k < Math.min(crew, 3); k++) parts.push(...crewman(...seats[k]));
    return parts;
  }

  // ---------- half-track ----------
  function halftrack(crew) {
    const parts = [];
    for (const x of [-0.62, 0.62]) {
      parts.push(...wheel(x, 0.31, 1.02, 0.31, 0.24), ...track(x * 1.02, -0.56, 1.62, 0.5, 0.26, 4),
        box(0.34, 0.07, 0.62, [x, 0.68, 1.02], 1.04), box(0.32, 0.07, 1.7, [x * 1.01, 0.56, -0.56], 0.92));
    }
    parts.push(box(0.86, 0.2, 2.6, [0, 0.46, -0.02], 0.64),
      box(0.8, 0.38, 0.62, [0, 0.74, 0.98], 1, [0.06, 0, 0], 0.07),
      box(0.72, 0.32, 0.05, [0, 0.72, 1.31], 0.78), box(1.24, 0.12, 0.14, [0, 0.46, 1.42], 0.72));
    for (let k = -3; k <= 3; k++) parts.push(box(0.045, 0.26, 0.03, [k * 0.09, 0.72, 1.34], 1.1));
    // Cab, with a slotted shield, and the open troop bed behind.
    parts.push(box(1.14, 0.46, 0.08, [0, 0.9, 0.6], 1.02, [-0.18, 0, 0]));
    for (const x of [-0.28, 0.28]) parts.push(box(0.34, 0.07, 0.03, [x, 1.0, 0.63], 0.45));
    for (const x of [-0.58, 0.58]) {
      parts.push(box(0.09, 0.52, 1.86, [x, 0.9, -0.4], 0.98), box(0.13, 0.05, 1.88, [x, 1.18, -0.4], 1.14),
        box(0.1, 0.4, 0.4, [x, 0.84, 0.42], 0.9));
      for (const z of [-1.0, -0.4, 0.2]) parts.push(box(0.04, 0.44, 0.07, [x * 1.09, 0.9, z], 0.82));
    }
    parts.push(box(1.24, 0.52, 0.09, [0, 0.9, -1.34], 0.94), box(1.08, 0.07, 1.8, [0, 0.66, -0.4], 0.7),
      box(0.2, 0.62, 1.3, [-0.4, 0.82, -0.55], 0.78), box(0.2, 0.62, 1.3, [0.4, 0.82, -0.55], 0.78));
    const seats = [[-0.26, 0.74, 0.34], [-0.3, 0.86, -0.3], [0.3, 0.86, -0.3], [-0.3, 0.86, -0.92], [0.3, 0.86, -0.92]];
    for (let k = 0; k < Math.min(crew, 5); k++) parts.push(...crewman(...seats[k]));
    return parts;
  }

  // Its machine gun behind a little shield, on a post; built about the mount.
  function machinegun(crew) {
    return [
      ...rod([0, -0.42, 0], [0, 0.06, 0], 0.075, 0.8),
      box(0.62, 0.34, 0.07, [0, 0.14, 0.14], 1.05, [-0.14, 0, 0]),
      box(0.14, 0.16, 0.4, [0, 0.12, 0.16], 0.72),
      ...rod([0, 0.14, 0.32], [0, 0.14, 1.0], 0.055, 0.7), disc(0.085, 0.14, [0, 0.14, 0.98], 0.6, [PI / 2, 0, 0]),
      box(0.16, 0.14, 0.2, [-0.15, 0.08, 0.06], 0.82),
      ...(crew ? crewman(0, -0.34, -0.22) : []),
    ];
  }

  // ---------- tank ----------
  function tank() {
    const parts = [...track(-0.68, 0, 2.7, 0.56, 0.4, 5), ...track(0.68, 0, 2.7, 0.56, 0.4, 5),
      box(1.0, 0.36, 2.3, [0, 0.52, 0], 0.84),
      // Deck and sloped nose.
      box(1.74, 0.14, 1.96, [0, 0.67, -0.14], 1),
      box(1.0, 0.12, 0.66, [0, 0.62, 1.08], 1.1, [0.42, 0, 0]),
      box(1.0, 0.3, 0.14, [0, 0.45, 1.24], 0.8, [-0.3, 0, 0]),
    ];
    for (let k = 0; k < 5; k++) parts.push(box(0.62, 0.035, 0.08, [0, 0.755, -0.66 - k * 0.12], 0.55));
    for (const x of [-0.62, 0.62]) {
      parts.push(box(0.34, 0.14, 0.5, [x, 0.8, -0.9], 0.9), box(0.3, 0.1, 0.34, [x, 0.77, 0.34], 0.93),
        disc(0.085, 0.09, [x, 0.76, 0.92], 1.2, [PI / 2, 0, 0]));
      parts.push(...rod([x * 0.55, 0.62, -1.18], [x * 0.55, 0.62, -1.36], 0.08, 0.66));
    }
    parts.push(...rod([-0.6, 0.79, -0.3], [-0.6, 0.79, 0.14], 0.035, 0.62), ball(0.07, [-0.6, 0.8, 0.17], 0.62));
    return parts;
  }

  // The turret and long gun, built about the mount.
  function turret(crew) {
    const { lathe } = kit();
    const parts = [
      lathe([[0.001, 0], [0.56, 0], [0.58, 0.06], [0.46, 0.34], [0.36, 0.39], [0.001, 0.4]], [0, 0, -0.04], [0, 0, 0], [1, 1, 1.12], 1.02),
      box(0.5, 0.28, 0.32, [0, 0.18, -0.6], 0.95),
      box(0.36, 0.24, 0.22, [0, 0.2, 0.56], 0.86),
      ...rod([0, 0.21, 0.6], [0, 0.21, 1.74], 0.085, 0.92),
      disc(0.13, 0.22, [0, 0.21, 1.74], 0.75, [PI / 2, 0, 0]), disc(0.075, 0.24, [0, 0.21, 1.75], 0.35, [PI / 2, 0, 0]),
      disc(0.19, 0.08, [-0.18, 0.42, -0.18], 0.82, [0, 0, 0]),
      ...rod([0.34, 0.34, -0.42], [0.38, 0.95, -0.56], 0.018, 0.7),
    ];
    if (crew) parts.push(...crewman(-0.18, 0.16, -0.18));
    else parts.push(disc(0.15, 0.06, [-0.18, 0.47, -0.18], 1.12, [0, 0, 0]));
    return parts;
  }

  const HULLS = { jeep, halftrack, tank };
  const TOPS = { halftrack: machinegun, tank: turret };
  const MOUNT = { halftrack: [0, 1.2, -0.45], tank: [0, 0.74, -0.08] }; // where a top swivels
  const MUZZLE = { halftrack: [0, 0.14, 1.06], tank: [0, 0.21, 1.86] }; // from the mount

  function group(parts, material, y = 0) {
    const mesh = new THREE.Mesh(kit().merge(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.y = y;
    return new THREE.Group().add(mesh);
  }
  const hull = (kind, crew, material) => group(HULLS[kind](crew), material);
  const top = (kind, crew, material) => group(TOPS[kind](crew), material, MOUNT[kind][1]);

  // ---------- wreckage ----------
  // What a vehicle breaks into, each with where it sat: [piece, x, y, z].
  const wheels = (x, z, y) => [-x, x].flatMap((side) => z.map((at) => ['wheel', side, y, at]));
  const panels = (n, spread, y) => Array.from({ length: n }, (_, k) => ['panel', Math.sin(k * 2.4) * spread, y, Math.cos(k * 1.7) * spread * 1.6]);
  const PIECES = {
    jeep: [...wheels(0.55, [-0.66, 0.7], 0.3), ...panels(8, 0.5, 0.7), ['wheel', 0.1, 0.7, -1.1], ['bonnet', 0, 0.7, 0.66], ['screen', 0, 1.1, 0.24]],
    halftrack: [...wheels(0.62, [1.02], 0.3), ...wheels(0.64, [-1.1, -0.6, -0.1], 0.3), ...panels(10, 0.6, 0.9),
      ['bonnet', 0, 0.8, 0.98], ['barrel', 0, 1.3, -0.2], ['tread', -0.6, 0.4, -0.5], ['tread', 0.6, 0.4, -0.5]],
    tank: [...wheels(0.72, [-0.9, -0.1, 0.8], 0.3), ...panels(10, 0.7, 0.8), ['turret', 0, 1.0, -0.1], ['barrel', 0, 1.1, 0.9],
      ['tread', -0.68, 0.5, -0.6], ['tread', -0.68, 0.5, 0.6], ['tread', 0.68, 0.5, -0.6], ['tread', 0.68, 0.5, 0.6]],
  };

  const DEBRIS = {
    wheel: () => wheel(0, 0, 0, 0.27, 0.22),
    panel: () => [box(0.42, 0.06, 0.32, [0, 0, 0], 0.98), box(0.1, 0.09, 0.3, [0.16, 0.03, 0], 0.8)],
    bonnet: () => [box(0.7, 0.12, 0.6, [0, 0, 0], 1, [0, 0, 0], 0.05)],
    screen: () => [...rod([-0.45, 0, -0.2], [0.45, 0, -0.2], 0.035, 1), ...rod([-0.45, 0, 0.2], [0.45, 0, 0.2], 0.035, 1),
      ...rod([-0.45, 0, -0.2], [-0.45, 0, 0.2], 0.035, 1), ...rod([0.45, 0, -0.2], [0.45, 0, 0.2], 0.035, 1)],
    barrel: () => [...rod([-0.55, 0, 0], [0.55, 0, 0], 0.085, 0.9), disc(0.13, 0.2, [0.55, 0, 0], 0.72)],
    tread: () => [box(0.66, 0.08, 0.34, [0, 0, 0], 0.55), ...[-0.24, -0.08, 0.08, 0.24].map((x) => box(0.09, 0.06, 0.38, [x, 0.06, 0], 0.76))],
    turret: () => [kit().lathe([[0.001, -0.18], [0.56, -0.18], [0.58, -0.12], [0.46, 0.16], [0.36, 0.21], [0.001, 0.22]], [0, 0, 0], [0, 0, 0], [1, 1, 1.1], 1.02),
      disc(0.19, 0.08, [-0.18, 0.24, -0.1], 0.8, [0, 0, 0])],
  };
  const debris = (piece, material) => group(DEBRIS[piece](), material);

  window.VehicleModels = { hull, top, MOUNT, MUZZLE, PIECES, DEBRIS, debris };
})();
