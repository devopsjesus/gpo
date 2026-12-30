// Study only, for docs/campaign-plan.md: the things in mission 1's yard, at their
// size in life beside a 5 cm soldier. A man is about 1.5 tiles tall, so a tile
// is about 3.3 cm and a metre about 30 tiles. Load after kit.js and kite.js.
(function () {
  const { slab, shape, rod, ball: knob, placed, hash } = window.Study;
  const PI = Math.PI, PPT = 32, COS = Math.cos(0.9);
  const kit = () => window.Models.kit;

  // ---------- the fence ----------
  // Only its foot shows: 9 cm pickets on the lower rail, old white paint peeling
  // to grey wood, splashed with mud, grass grown up against them. Drawn pixel for
  // pixel on one upright sheet; the pickets run off the top of the map.
  const PICKET = 86, STEP = 122, TALL = 150, RAIL = [TALL - 100, TALL - 46];

  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  // Where the paint has come away: upright strips curling off, mostly low down.
  const bare = (x, y) => noise(x / 7, y / 34) * 0.7 + noise(x / 3 + 31, y / 9) * 0.3 > 0.75 - 0.24 * Math.max(0, (y - TALL * 0.4) / TALL);

  function fence(width, row) {
    const w = width * PPT;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = TALL;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(w, TALL);
    const set = (x, y, hex) => {
      if (x >= 0 && y >= 0 && x < w && y < TALL) image.data.set([hex >> 16, (hex >> 8) & 255, hex & 255, 255], (y * w + x) * 4);
    };
    const paint = (x, y, face) => {
      const grain = noise(x / 2.5, y / 22);
      if (bare(x, y)) return set(x, y, grain > 0.62 ? 0x685a48 : grain < 0.3 ? 0x948670 : 0x7e705c);
      // The lip of a flake, lifted and catching the light.
      if (bare(x + 3, y + 3)) return set(x, y, 0xd2cec0);
      if (bare(x - 2, y - 3)) return set(x, y, 0x78746a);
      set(x, y, hash(x, y) > 0.93 ? 0xa8a496 : face);
    };
    // The rail behind, seen between the pickets.
    for (let y = RAIL[0]; y < RAIL[1]; y++) {
      for (let x = 0; x < w; x++) paint(x, y, y < RAIL[0] + 5 ? 0xaaa698 : y > RAIL[1] - 8 ? 0x66625a : 0x908c80);
    }
    for (let k = 0, left = 14; left < w; k++, left += STEP) {
      const foot = TALL - 3 - Math.floor(hash(k, 3) * 8);
      const split = 16 + Math.floor(hash(k, 9) * 52);
      for (let y = 0; y < foot; y++) {
        for (let u = 0; u < PICKET; u++) paint(left + u, y, u < 7 ? 0xcac6b6 : u > PICKET - 18 ? 0x8a867a : 0xb6b2a4);
        if (y > 30 && noise(k * 7, y / 14) > 0.45) {
          const x = left + split + Math.floor(noise(k, y / 9) * 7);
          set(x, y, 0x5a544a);
          set(x + 1, y, 0x5a544a);
        }
      }
      // Rusty nails through into the rail, weeping down the paint.
      for (const nx of [22, 58]) {
        const y = RAIL[0] + 18;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) set(left + nx + i, y + j, 0x34261c);
        for (let j = 8; j < 18 + Math.floor(hash(k, nx) * 26); j++) for (let i = 2; i < 5; i++) set(left + nx + i, y + j, 0x86583a);
      }
    }
    // Rain-splashed mud and a little moss along the foot.
    for (let y = TALL - 38; y < TALL; y++) {
      for (let x = 0; x < w; x++) {
        if (!image.data[(y * w + x) * 4 + 3]) continue;
        const thick = (y - (TALL - 38)) / 38;
        if (noise(x / 4, y / 4) < thick * 0.75) set(x, y, hash(x, y) > 0.5 ? 0x5a4a34 : 0x463a2a);
        else if (noise(x / 9 + 5, y / 7) > 0.72) set(x, y, 0x56603a);
      }
    }
    // Grass against it, mown as high as a man.
    for (let x = 0; x < w; x += 3) {
      const high = 6 + Math.floor(noise(x / 17, 2) * 30 * hash(x, 5));
      const lean = hash(x, 7) > 0.5 ? 1 : -1, hex = [0x3c5628, 0x485e2e, 0x324a24, 0x2a3e22][Math.floor(hash(x, 1) * 4)];
      for (let j = 0; j < high; j++) {
        const bend = lean * Math.floor((j / high) ** 2 * 5);
        set(x + bend, TALL - 1 - j, hex);
        set(x + 1 + bend, TALL - 1 - j, hex);
        if (j < high * 0.6) set(x + 2 + bend, TALL - 1 - j, hex);
      }
    }
    ctx.putImageData(image, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    const high = TALL / (PPT * COS);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width, high), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 }));
    sheet.position.set(width / 2, high / 2, row);
    return sheet;
  }

  // ---------- the dog house ----------
  // For a real dog: 60 cm across, its door on the south, far taller than the men.
  // Its bowl stands out in front.
  function dogHouse() {
    const WALL = 0x34506a, SEAM = 0x223646, ROOF = 0x7a2a20, EDGE = 0x561c16, DARK = 0x0c0a08, TRIM = 0x8a8270;
    const W = 18, D = 8, H = 13, RISE = 6;
    const parts = [slab(W, H, D, [0, H / 2, 0], [0, 0, 0], WALL), slab(W + 0.4, 0.8, D + 0.4, [0, 0.4, 0], [0, 0, 0], SEAM)];
    for (let y = 3; y < H; y += 2.7) parts.push(slab(W + 0.04, 0.18, D + 0.04, [0, y, 0], [0, 0, 0], SEAM));
    for (const x of [-W / 2, W / 2]) parts.push(slab(0.9, H, 0.9, [x, H / 2, D / 2], [0, 0, 0], TRIM));
    const gable = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, RISE)]);
    parts.push(shape(new THREE.ExtrudeGeometry(gable, { depth: D, bevelEnabled: false }), [0, H, -D / 2], [0, 0, 0], undefined, WALL));
    const slope = Math.atan2(RISE, W / 2), run = Math.hypot(W / 2, RISE) + 1.2;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const along = ((k + 0.5) / 6) * run;
        const x = side * along * Math.cos(slope), y = H + RISE - along * Math.sin(slope) + 0.5 + k * 0.02;
        parts.push(slab(run / 6 + 0.2, 0.55, D + 1.6, [x, y, 0], [0, 0, -side * slope], k % 2 ? ROOF : EDGE));
      }
    }
    const arch = (r, high, z, color) => [
      slab(r * 2, high, 0.1, [0, high / 2, z], [0, 0, 0], color),
      shape(new THREE.CylinderGeometry(r, r, 0.1, 40, 1, false, PI / 2, PI), [0, high, z], [PI / 2, 0, 0], undefined, color),
    ];
    parts.push(...arch(4.7, 6, D / 2 + 0.06, TRIM), ...arch(4, 6, D / 2 + 0.14, DARK));
    parts.push(...rod([-1.6, 12.6, D / 2 + 0.4], [1.6, 12.6, D / 2 + 0.4], 0.32, 0.32, TRIM));
    for (const x of [-1.8, 1.8]) for (const y of [12.2, 13]) parts.push(knob(0.5, [x, y, D / 2 + 0.4], TRIM));
    // The bowl, 18 cm of red enamel with water in it.
    parts.push(shape(new THREE.CylinderGeometry(2.3, 2.8, 1.8, 32), [6.5, 0.9, D / 2 + 3], [0, 0, 0], undefined, 0x8a2c20),
      shape(new THREE.CylinderGeometry(1.8, 1.8, 0.06, 32), [6.5, 1.82, D / 2 + 3], [0, 0, 0], undefined, 0x28404e));
    return parts;
  }

  // ---------- the watering can ----------
  // Galvanised, 20 cm across and 25 cm high, open at the top, spout to the west.
  // There is muck in it to MUCK, deep enough to hold a man by the boots.
  const R = 3, HIGH = 7.5, MUCK = 5.5;
  function wateringCan() {
    const TIN = 0x5e6c66, BAND = 0x8a988e;
    const parts = [
      kit().part(kit().lathe([[0.001, 0], [R, 0], [R, HIGH], [R - 0.25, HIGH], [R - 0.25, 0.3], [0.001, 0.3]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 1).geo,
        [0, 0, 0], [0, 0, 0], [1, 1, 1], TIN),
      shape(new THREE.CylinderGeometry(R - 0.25, R - 0.25, 0.08, 40), [0, MUCK, 0], [0, 0, 0], undefined, 0x241e16),
    ];
    for (const y of [0.4, 4.6, HIGH]) parts.push(shape(new THREE.TorusGeometry(R, 0.17, 8, 48), [0, y, 0], [PI / 2, 0, 0], undefined, BAND));
    parts.push(shape(new THREE.TorusGeometry(2.3, 0.25, 8, 32, PI), [0, HIGH, -1.9], [0, 0, 0], undefined, TIN),
      ...rod([-R + 0.3, 1.8, 0.3], [-R - 2.6, 6.6, 0.3], 0.7, 0.32, TIN),
      shape(new THREE.CylinderGeometry(1, 0.35, 0.8, 24), [-R - 2.85, 7.05, 0.3], [0, 0, 0.5], undefined, BAND));
    return parts;
  }

  // ---------- the garden fork ----------
  // A hand fork, 30 cm, from the grip at `a` to the points of its tines at `b`.
  function fork(a, b) {
    const WOOD = 0x6e4a26, STEEL = 0x66706a, GRIP = 0x7a2418;
    const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), long = dir.length();
    dir.normalize();
    const across = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const at = (t, side = 0) => from.clone().addScaledVector(dir, t * long).addScaledVector(across, side).toArray();
    const parts = [
      ...rod(at(0), at(0.14), 0.36, 0.36, GRIP, true), ...rod(at(0.14), at(0.52), 0.26, 0.3, WOOD),
      ...rod(at(0.52), at(0.58), 0.34, 0.34, STEEL, true), ...rod(at(0.58), at(0.7), 0.16, 0.16, STEEL),
      ...rod(at(0.7, -0.9), at(0.7, 0.9), 0.18, 0.18, STEEL, true),
    ];
    for (const side of [-0.88, 0, 0.88]) {
      parts.push(...rod(at(0.7, side), at(0.9, side), 0.18, 0.14, STEEL), ...rod(at(0.9, side), at(1, side), 0.14, 0.03, STEEL));
    }
    return parts;
  }

  // ---------- smaller things ----------
  // A rubber ball, 23 cm: the game's own, grown.
  const ball = () => placed(window.YardModels.PROPS.ball(), [0, 0, 0], [0, 0, 0], 4);
  // A clay flower pot, 19 cm, with a leafy plant whose leaves stay leaf-sized.
  function pot(rnd) {
    const { lathe, foliage } = kit();
    const clay = lathe([[0.001, 0], [1.85, 0], [2.05, 0.25], [2.65, 3.5], [3.05, 3.55], [3.12, 4.4], [2.72, 4.5], [2.55, 4.1]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 1);
    const parts = [shape(clay.geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0x8a5a40),
      shape(new THREE.CylinderGeometry(2.6, 2.6, 0.1, 32), [0, 4.05, 0], [0, 0, 0], undefined, 0x3a2a1c)];
    for (const [x, y, z, r] of [[0, 4.9, 0, 1.5], [-1.2, 4.5, 0.6, 1], [1.2, 4.6, -0.4, 1.1], [0.3, 4.4, 1.2, 0.9]]) {
      parts.push(shape(foliage(rnd, new THREE.Vector3(x, y, z), r, 260, [0x3c5828, 0x4a6a30, 0x32481f]), [0, 0, 0], [0, 0, 0], [1, 1, 1], 1));
    }
    return parts;
  }
  // A wooden alphabet block, 4.5 cm, a little over waist high on the men.
  const block = (rnd) => placed(window.YardModels.PROPS.block(rnd), [0, 0, 0], [0, 0, 0], 1.7);
  const sprinkler = () => placed(window.YardModels.PROPS.sprinkler(), [0, 0, 0], [0, 0.6, 0], 6);
  // A house brick, 21 by 10 by 6.5 cm, with its three holes and a chipped corner.
  function brick(rnd) {
    const parts = [shape(kit().roundBox(6.4, 2, 3.1, 0.14, 2), [0, 1, 0], [0, 0, 0], undefined, 0x8a3e28)];
    for (const x of [-1.8, 0, 1.8]) {
      parts.push(shape(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 20), [x, 2.01, 0], [0, 0, 0], undefined, 0x2a140e),
        shape(new THREE.TorusGeometry(0.66, 0.07, 6, 20), [x, 2.01, 0], [PI / 2, 0, 0], undefined, 0xa85a3c));
    }
    for (let k = 0; k < 14; k++) parts.push(knob(0.07 + rnd() * 0.12, [(rnd() - 0.5) * 6, 0.3 + rnd() * 1.4, 1.55], 0x5a2416, [1, 0.8, 0.3]));
    return parts;
  }
  // One wax crayon, 9 cm, in its paper.
  function crayon(rnd) {
    const colour = [0x8c2e22, 0x3c5a80, 0xa8781e][Math.floor(rnd() * 3)];
    const band = (a, b, r, paint) => rod([a, 0.24, 0], [b, 0.24, 0], r, r, paint);
    return placed([...band(-1.4, 0.9, 0.24, colour), ...band(-1, -0.8, 0.255, 0x22201a), ...band(0.4, 0.6, 0.255, 0x22201a),
      ...rod([0.9, 0.24, 0], [1.4, 0.24, 0], 0.22, 0.04, colour)], [0, 0, 0], [0, rnd() * 6.3, 0]);
  }
  // A dandelion: a flat rosette of toothed leaves, two ragged yellow heads and a
  // clock of seeds, a weed taller than the men.
  function dandelion(rnd) {
    const parts = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * PI * 2 + rnd() * 0.5, long = 2 + rnd() * 1.2, c = Math.cos(a), s = Math.sin(a);
      parts.push(...rod([0, 0.15, 0], [c * long, 0.1, s * long], 0.09, 0.04, 0x4a6a2c));
      for (let t = 0.25; t < 1; t += 0.2) {
        for (const side of [-1, 1]) {
          const wide = 0.55 * (0.5 + t * 0.7);
          parts.push(shape(new THREE.ConeGeometry(0.2, wide, 3), [c * long * t - s * side * wide * 0.4, 0.12, s * long * t + c * side * wide * 0.4],
            [PI / 2, 0, Math.atan2(-c * side, -s * side)], [1, 1, 0.3], 0x3c5a28));
        }
      }
    }
    for (const [x, y, z] of [[-0.8, 2.4, 0.3], [0.9, 3.2, -0.3]]) {
      parts.push(...rod([x * 0.2, 0, z * 0.2], [x, y, z], 0.13, 0.1, 0x66703a));
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * PI * 2, r = 0.42 + rnd() * 0.16;
        parts.push(...rod([x, y, z], [x + Math.cos(a) * r, y + 0.1 + rnd() * 0.12, z + Math.sin(a) * r], 0.09, 0.04, k % 3 ? 0xc49a18 : 0xa87c10));
      }
    }
    parts.push(...rod([0, 0, 0], [0.2, 4.2, 0.6], 0.13, 0.1, 0x66703a));
    for (let k = 0; k < 46; k++) {
      const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.72);
      parts.push(...rod([0.2, 4.2, 0.6], [0.2 + v.x, 4.2 + v.y, 0.6 + v.z], 0.015, 0.015, 0x8a887a), knob(0.09, [0.2 + v.x, 4.2 + v.y, 0.6 + v.z], 0xb4b0a0));
    }
    return parts;
  }
  // A child's sand spade (25 cm) and a gardener's trowel (30 cm).
  const spade = () => [...rod([0, 0.4, 0], [4.6, 0.4, 0], 0.34, 0.34, 0x9c2e1c, true), knob(0.62, [-0.1, 0.45, 0], 0x9c2e1c),
    shape(kit().roundBox(2.9, 0.34, 2.6, 0.14, 2), [6, 0.2, 0], [0, 0, 0], undefined, 0x9c2e1c)];
  const trowel = () => [...rod([0, 0.45, 0], [3.4, 0.45, 0], 0.45, 0.4, 0x7a2418, true), ...rod([3.4, 0.45, 0], [4.6, 0.3, 0], 0.18, 0.18, 0x66706a),
    shape(new THREE.ConeGeometry(1.4, 4.6, 3), [6.8, 0.22, 0], [0, 0, -PI / 2], [0.16, 1, 1], 0x78867e)];

  // The sandbox's planks and corner seats, and the rim of the kiddie pool.
  function frame({ x, z, w, d }) {
    const parts = [];
    for (const [cx, cz, across] of [[x + w / 2, z, true], [x + w / 2, z + d, true], [x, z + d / 2, false], [x + w, z + d / 2, false]]) {
      parts.push(slab(across ? w : 1.3, 0.5, across ? 1.3 : d, [cx, 0.25, cz], [0, 0, 0], 0x86603a));
    }
    for (const cx of [x, x + w]) for (const cz of [z, z + d]) parts.push(slab(2.4, 0.7, 2.4, [cx, 0.35, cz], [0, 0, 0], 0x9a7248));
    return parts;
  }
  function rim({ x, z, rx, rz }) {
    const parts = [], count = 48;
    const at = (k) => [x + Math.cos((k / count) * PI * 2) * rx, 0.9, z + Math.sin((k / count) * PI * 2) * rz];
    for (let k = 0; k < count; k++) {
      const colour = k % 8 < 4 ? 0x3a5a80 : 0xbcae8c;
      parts.push(...rod(at(k), at(k + 1), 0.9, 0.9, colour), knob(0.9, at(k), colour));
    }
    return parts;
  }
  // Paving: two concrete slabs, each a third of a metre wide.
  function slabs({ x, z, w, d }) {
    const parts = [slab(w, 0.02, d, [x + w / 2, 0.01, z + d / 2], [0, 0, 0], 0x2a281f)];
    for (const k of [0, 1]) parts.push(slab(w / 2 - 0.3, 0.1, d - 0.3, [x + (k + 0.5) * (w / 2), 0.05, z + d / 2], [0, 0, 0], k ? 0x565448 : 0x5c5a4e));
    return parts;
  }
  // The garden hose, an inch across.
  const hose = (points) => [shape(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.42, z))), 240, 0.42, 10),
    [0, 0, 0], [0, 0, 0], [1, 1, 1], 0x8a7426)];

  // The fork as scenery pictures: lying, carried over the men's heads, and
  // leaning on the can. Each is drawn about the middle of the cells it is given.
  Object.assign(window.Study.footprints, { forkdown: [9, 2], forkheld: [9, 2], forkup: [2, 2] });
  Object.assign(window.Study.props, {
    forkdown: { make: () => fork([-3.4, 0.36, 0], [5.4, 0.36, 0]), variants: 1 },
    forkheld: { make: () => fork([-3.4, 2, 0], [5.4, 2, 0]), variants: 1 },
    forkup: { make: () => fork([2, 0.3, 0], [-3.4, HIGH, -0.6]), variants: 1 },
  });

  window.Study.yardFence = fence;
  window.Study.things = { dogHouse, wateringCan, ball, pot, block, sprinkler, brick, crayon, dandelion, spade, trowel, frame, rim, slabs, hose };
  window.Study.MUCK = MUCK;
})();
