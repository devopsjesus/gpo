// Study only, for docs/campaign-plan.md: the things in mission 1's yard, at their
// size in life beside a 5 cm soldier. A man is about 1.5 tiles tall, so a tile
// is about 3.3 cm and a metre about 30 tiles. Load after kit.js and kite.js.
(function () {
  const { slab, shape, rod, ball: knob, placed, hash, fbm, lump } = window.Study;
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
    // Rain-splashed mud along the foot.
    for (let y = TALL - 38; y < TALL; y++) {
      for (let x = 0; x < w; x++) {
        if (!image.data[(y * w + x) * 4 + 3]) continue;
        const thick = (y - (TALL - 38)) / 38;
        if (noise(x / 4, y / 4) < thick * 0.75) set(x, y, hash(x, y) > 0.5 ? 0x5a4a34 : 0x463a2a);
      }
    }
    // The lawn in front of it: tufts cut out of the boards' feet, so that what
    // grows there is the very ground, whatever the time of day. Ragged at the
    // bottom, or it ends in a ruled line.
    const cut = (x, y) => {
      if (x >= 0 && x < w && y >= 0 && y < TALL) image.data[(y * w + x) * 4 + 3] = 0;
    };
    for (let x = 0; x < w; x++) {
      for (let y = TALL - 4 - Math.floor(noise(x / 5, 9) * 9 * hash(x, 4)); y < TALL; y++) cut(x, y);
    }
    for (let x = 0; x < w; x += 4) {
      const high = 9 + Math.floor(noise(x / 17, 2) * 34 * hash(x, 5));
      const lean = (hash(x, 7) - 0.5) * 16, wide = 2 + hash(x, 11) * 3;
      for (let j = 0; j < high; j++) {
        const t = j / high, bend = Math.round(lean * t * t);
        for (let k = 0; k < Math.ceil(wide * (1 - t)); k++) cut(x + bend + k, TALL - 1 - j);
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
  // A hand fork from the end of its grip at `a` to the heel of its tines at
  // `b`, where they turn a right angle toward `way` and run TINE further to their
  // points, so that it can hook over a rim.
  const TINE = 3;
  function fork(a, b, way) {
    const WOOD = 0x6e4a26, GRAIN = 0x8a6236, STEEL = 0x646c68, SHINE = 0x98a29c, BRASS = 0x8a7430, GRIP = 0x7a2418, STITCH = 0x9a4030;
    const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), long = dir.length();
    dir.normalize();
    const across = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    // The way the points turn, square to the handle.
    const turn = new THREE.Vector3(...way).addScaledVector(dir, -new THREE.Vector3(...way).dot(dir)).normalize();
    const up = new THREE.Vector3().crossVectors(across, dir).normalize();
    if (up.y < 0) up.negate();
    // `d` tiles along the handle, `side` across it, `lift` off its top.
    const at = (d, side = 0, lift = 0) => from.clone().addScaledVector(dir, d).addScaledVector(across, side).addScaledVector(up, lift).toArray();
    const run = (points, radius, color) => points.slice(1).flatMap((p, k) => rod(points[k], p, radius, radius, color, true));
    const t = (share) => share * (long - 1.9);
    const parts = [
      // A leather grip with its stitching, a turned ash handle and a brass ferrule.
      ...rod(at(0), at(t(0.2)), 0.38, 0.34, GRIP, true), ...run([at(0.1, 0, 0.36), at(t(0.19), 0, 0.34)], 0.05, STITCH),
      ...rod(at(t(0.2)), at(t(0.48)), 0.24, 0.27, WOOD), ...rod(at(t(0.48)), at(t(0.8)), 0.27, 0.33, WOOD),
      ...run([at(t(0.23), 0.06, 0.23), at(t(0.48), 0.02, 0.26), at(t(0.76), 0.08, 0.3)], 0.045, GRAIN),
      ...rod(at(t(0.8)), at(t(0.88)), 0.38, 0.36, BRASS, true),
      // The steel neck and a rounded shoulder to carry the tines.
      ...rod(at(t(0.88)), at(long - 1.5), 0.24, 0.2, STEEL, true), ...run([at(t(0.89), 0, 0.21), at(long - 1.55, 0, 0.19)], 0.04, SHINE),
    ];
    for (const side of [-1, 1]) {
      const bow = [at(long - 1.5), at(long - 1.42, side * 0.45), at(long - 1.22, side * 0.75), at(long - 0.95, side * 0.9)];
      parts.push(...run(bow, 0.18, STEEL), ...run(bow.map((p) => [p[0], p[1] + 0.16, p[2]]), 0.035, SHINE));
    }
    const BEND = 0.35;
    for (const side of [-0.9, 0, 0.9]) {
      // Straight on to the heel, round it, and out to the point.
      const points = [at(side ? long - 0.95 : long - 1.5, side)];
      for (let k = 0; k <= 4; k++) {
        const q = (k / 4) * (PI / 2);
        points.push(new THREE.Vector3(...at(long - BEND + BEND * Math.sin(q), side)).addScaledVector(turn, BEND * (1 - Math.cos(q))).toArray());
      }
      const heel = new THREE.Vector3(...at(long, side)), tip = (s) => heel.clone().addScaledVector(turn, s).toArray();
      for (let k = 1; k <= 6; k++) points.push(tip(BEND + ((TINE - BEND) * k) / 6));
      const last = points.length - 1, thick = (k) => (k < last - 6 ? 0.18 : 0.18 * (1 - 0.82 * ((k - last + 6) / 6) ** 1.8));
      for (let k = 0; k < last; k++) {
        parts.push(...rod(points[k], points[k + 1], thick(k), thick(k + 1), STEEL, true));
        if (k < last - 2) parts.push(...rod([points[k][0], points[k][1] + thick(k) * 0.9, points[k][2]],
          [points[k + 1][0], points[k + 1][1] + thick(k + 1) * 0.9, points[k + 1][2]], 0.035, 0.03, SHINE));
      }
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
  // A wooden alphabet block, 4.5 cm, a little over waist high on the men: on
  // each face we see, a raised border, and well inside it a letter or a number.
  // Strokes are [x0, y0, x1, y1] on a face one across.
  const O = [[-0.14, 0.34, 0.14, 0.34], [0.14, 0.34, 0.27, 0.18], [0.27, 0.18, 0.27, -0.18], [0.27, -0.18, 0.14, -0.34],
    [0.14, -0.34, -0.14, -0.34], [-0.14, -0.34, -0.27, -0.18], [-0.27, -0.18, -0.27, 0.18], [-0.27, 0.18, -0.14, 0.34]];
  const C = [[0.26, 0.22, 0.12, 0.34], [0.12, 0.34, -0.12, 0.34], [-0.12, 0.34, -0.27, 0.16], [-0.27, 0.16, -0.27, -0.16],
    [-0.27, -0.16, -0.12, -0.34], [-0.12, -0.34, 0.12, -0.34], [0.12, -0.34, 0.26, -0.22]];
  const GLYPHS = {
    R: [[-0.22, -0.34, -0.22, 0.34], [-0.22, 0.34, 0.12, 0.34], [0.12, 0.34, 0.25, 0.18], [0.25, 0.18, 0.12, 0], [-0.22, 0, 0.12, 0], [0, 0, 0.26, -0.34]],
    1: [[-0.14, 0.18, 0.04, 0.34], [0.04, 0.34, 0.04, -0.34], [-0.16, -0.34, 0.22, -0.34]],
    Y: [[-0.27, 0.34, 0, 0], [0.27, 0.34, 0, 0], [0, 0, 0, -0.34]],
    A: [[-0.28, -0.34, 0, 0.34], [0, 0.34, 0.28, -0.34], [-0.16, -0.08, 0.16, -0.08]],
    B: [[-0.22, -0.34, -0.22, 0.34], [-0.22, 0.34, 0.12, 0.34], [0.12, 0.34, 0.24, 0.17], [0.24, 0.17, 0.12, 0.01], [-0.22, 0.01, 0.12, 0.01],
      [0.12, 0.01, 0.26, -0.17], [0.26, -0.17, 0.12, -0.34], [0.12, -0.34, -0.22, -0.34]],
    2: [[-0.24, 0.2, -0.1, 0.34], [-0.1, 0.34, 0.14, 0.34], [0.14, 0.34, 0.25, 0.2], [0.25, 0.2, 0.2, 0.06], [0.2, 0.06, -0.25, -0.34], [-0.25, -0.34, 0.27, -0.34]],
    E: [[-0.2, -0.34, -0.2, 0.34], [-0.2, 0.34, 0.24, 0.34], [-0.2, 0, 0.14, 0], [-0.2, -0.34, 0.24, -0.34]],
    3: [[-0.23, 0.34, 0.2, 0.34], [0.2, 0.34, -0.02, 0.05], [-0.02, 0.05, 0.18, 0.02], [0.18, 0.02, 0.26, -0.14], [0.26, -0.14, 0.14, -0.33], [0.14, -0.33, -0.22, -0.3]],
    G: [...C.slice(0, -1), [0.12, -0.34, 0.27, -0.2], [0.27, -0.2, 0.27, -0.02], [0.27, -0.02, 0.06, -0.02]],
    C,
    4: [[0.12, -0.34, 0.12, 0.34], [0.12, 0.34, -0.27, -0.12], [-0.27, -0.12, 0.27, -0.12]],
    7: [[-0.25, 0.34, 0.26, 0.34], [0.26, 0.34, -0.06, -0.34]],
    8: [[-0.1, 0.34, 0.1, 0.34], [0.1, 0.34, 0.2, 0.18], [0.2, 0.18, 0.1, 0.02], [0.1, 0.02, -0.1, 0.02], [-0.1, 0.02, -0.2, 0.18], [-0.2, 0.18, -0.1, 0.34],
      [0.1, 0.02, 0.24, -0.15], [0.24, -0.15, 0.1, -0.34], [0.1, -0.34, -0.1, -0.34], [-0.1, -0.34, -0.24, -0.15], [-0.24, -0.15, -0.1, 0.02]],
    K: [[-0.22, -0.34, -0.22, 0.34], [-0.22, -0.04, 0.24, 0.34], [-0.06, 0.08, 0.26, -0.34]],
    T: [[-0.27, 0.34, 0.27, 0.34], [0, 0.34, 0, -0.34]],
    O,
  };
  const INKS = [0x9c2e1c, 0x2e548a, 0x2e6a3a, 0xa86410];

  // `geo` broken into pieces by the colour `paint` gives the middle of each
  // triangle, for grain, chips and blotches.
  function mottled(geo, paint, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    const at = flat.attributes.position, up = flat.attributes.normal, groups = new Map();
    for (let i = 0; i < at.count; i += 3) {
      const mid = (get) => (at[get](i) + at[get](i + 1) + at[get](i + 2)) / 3;
      const color = paint(mid('getX'), mid('getY'), mid('getZ'));
      if (!groups.has(color)) groups.set(color, [[], []]);
      const [p, n] = groups.get(color);
      for (let k = i; k < i + 3; k++) {
        p.push(at.getX(k), at.getY(k), at.getZ(k));
        n.push(up.getX(k), up.getY(k), up.getZ(k));
      }
    }
    return [...groups].map(([color, [p, n]]) => {
      const piece = new THREE.BufferGeometry();
      piece.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      piece.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      return shape(piece, pos, rot, undefined, color);
    });
  }

  // A thin dark patch under something resting on the ground, where no light
  // gets. The ground is darkened by it, as by a shadow.
  const under = (w, d, pos = [0, 0, 0]) => ({ ...slab(w, 0.008, d, [pos[0], 0.006, pos[2]], [0, 0, 0], 0x000000), soft: true });

  // `letters`, for the front, top and two sides.
  let blocksMade = 0;
  function cube(size, at, yaw, letters) {
    const half = size / 2, names = Object.keys(GLYPHS), n = blocksMade++;
    const grain = (x, y, z) => (noise(x * 9 + y * 2, (z + y * 0.4) * 1.6 + n * 7) > 0.56 ? 0xa8864c : 0xb8985e);
    const box = kit().roundBox(size, size, size, size * 0.09, 3);
    const parts = mottled(box, grain);
    // Front, top and both sides, each with its own sign and paint.
    [[0, 0, 0], [-PI / 2, 0, 0], [0, PI / 2, 0], [0, -PI / 2, 0]].forEach((turn, k) => {
      const paint = INKS[(n + k) % INKS.length];
      const stroke = (x0, y0, x1, y1, wide, lift = 0.02, color = paint) => slab((Math.hypot(x1 - x0, y1 - y0) + wide) * size, wide * size, 0.03,
        [((x0 + x1) / 2) * size, ((y0 + y1) / 2) * size, half + lift], [0, 0, Math.atan2(y1 - y0, x1 - x0)], color);
      const face = [slab(size * 0.72, size * 0.72, 0.01, [0, 0, half + 0.004], [0, 0, 0], 0xc8aa72)];
      for (const s of [-0.39, 0.39]) face.push(stroke(-0.39, s, 0.39, s, 0.06), stroke(s, -0.39, s, 0.39, 0.06));
      const letter = letters?.[k] || names[(n * 5 + k * 3) % names.length];
      // Small in the middle, clear of the border all round.
      for (const [x0, y0, x1, y1] of GLYPHS[letter]) face.push(stroke(x0 * 0.64, y0 * 0.64, x1 * 0.64, y1 * 0.64, 0.085));
      const spin = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
      parts.push(...face.map((p) => ({ ...p, matrix: spin.clone().multiply(p.matrix) })));
    });
    const whole = placed(parts, at, [0, yaw, 0]);
    // On the ground, not on another block.
    if (at[1] < size) whole.push(...placed([under(size + 0.22, size + 0.22)], [at[0], 0, at[2]], [0, yaw, 0]));
    return whole;
  }
  // `sign` is the letter or number to the front and on top.
  function block(rnd, sign) {
    const parts = cube(1.5, [0, 0.75, 0], (rnd() - 0.5) * 0.9, sign && [sign, sign]);
    if (rnd() < 0.3) parts.push(...cube(1.15, [0.1, 2.07, 0], (rnd() - 0.5) * 0.9));
    return parts;
  }
  const sprinkler = () => placed(window.YardModels.PROPS.sprinkler(), [0, 0, 0], [0, 0.6, 0], 6);
  // A house brick, 21 by 10 by 6.5 cm, long out in the weather: chipped edges,
  // blotches from the kiln, three holes, old mortar, a crack and moss.
  function brick(rnd) {
    const salt = rnd() * 50, body = new THREE.BoxGeometry(6.4, 2, 3.1, 32, 10, 16);
    // Edges knocked about. The shift depends only on the place, so that faces
    // stay joined.
    const at = body.attributes.position, half = [3.2, 1, 1.55];
    for (let i = 0; i < at.count; i++) {
      const p = [at.getX(i), at.getY(i), at.getZ(i)];
      const edges = p.map((v, k) => half[k] - Math.abs(v) < 0.21);
      if (edges.filter(Boolean).length < 2) continue;
      const bite = 0.05 + Math.max(0, fbm(p[0] * 2.1 + salt, (p[2] + p[1] * 1.7) * 2.1) - 0.52) * 1.1;
      p.forEach((v, k) => { if (edges[k] && !(k === 1 && v < 0)) p[k] = v - Math.sign(v) * bite * (k ? 0.8 : 1); });
      at.setXYZ(i, ...p);
    }
    body.computeVertexNormals();
    const chipped = (x, y, z) => [x, y, z].filter((v, k) => half[k] - Math.abs(v) < 0.14).length > 1;
    const parts = mottled(body, (x, y, z) => {
      if (chipped(x, y, z) && noise(x * 3 + salt, z * 3 + y) > 0.5) return 0x9e563a;
      const burnt = fbm(x * 0.8 + salt, (z + y * 1.3) * 0.9);
      return burnt > 0.62 ? 0x6a2a1c : burnt > 0.52 ? 0x7e321e : noise(x * 4, z * 4 + y * 4 + salt) > 0.7 ? 0x9c4c32 : 0x8c3a24;
    }, [0, 1, 0]);
    for (const x of [-1.8, 0, 1.8]) {
      // The far wall of each hole catches the light; the rest is dark.
      parts.push(shape(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 20), [x, 2.015, 0], [0, 0, 0], undefined, 0x160804),
        shape(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 20, 1, false, PI / 2, PI), [x, 2.03, 0], [0, 0, 0], undefined, 0x5a2416),
        shape(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 20), [x, 2.045, 0.12], [0, 0, 0], undefined, 0x160804),
        shape(new THREE.TorusGeometry(0.64, 0.07, 6, 20), [x, 2.01, 0], [PI / 2, 0, 0], undefined, 0xa4583a));
    }
    // Mortar still stuck to one end, and pale pits.
    for (let k = 0; k < 26; k++) {
      parts.push(lump(rnd, 0.08 + rnd() * 0.22, [2.3 + rnd() * 0.85, 1.99, (rnd() - 0.5) * 2.7], k % 3 ? 0x827a6e : 0x6e685e, [1, 0.18, 1]));
    }
    for (let k = 0; k < 40; k++) {
      parts.push(knob(0.04 + rnd() * 0.06, [(rnd() - 0.5) * 6, 0.2 + rnd() * 1.6, 1.55], rnd() < 0.5 ? 0x4a1c10 : 0xb47254, [1, 0.8, 0.4]));
    }
    // A crack over the top and down the face.
    const crack = [[-1.1, 2.02, -1.45], [-0.85, 2.03, -0.9], [-1.05, 2.03, -0.35], [-0.8, 2.03, 0.3], [-1, 2.03, 0.95], [-0.85, 2.02, 1.5],
      [-0.95, 1.4, 1.58], [-0.75, 0.9, 1.58], [-0.85, 0.35, 1.58]];
    for (let k = 1; k < crack.length; k++) parts.push(...rod(crack[k - 1], crack[k], 0.05, 0.035, 0x1e0c06));
    // Moss at the foot, where the damp stays.
    for (let k = 0; k < 70; k++) {
      const x = -3.4 + rnd() * 3.6 + (k > 50 ? 4 : 0);
      parts.push(lump(rnd, 0.08 + rnd() * 0.18, [x, 0.08 + rnd() * rnd() * 0.5, 1.56 + rnd() * 0.16], [0x34461c, 0x465a22, 0x283814][k % 3], [1, 0.7, 0.8]));
    }
    parts.push(under(6.7, 3.45));
    return parts;
  }
  // Wax crayons, 9 cm, in their paper, each the next colour out of the box: the
  // paper a darker shade with a black band at each end of it, the wax bare at
  // the point.
  const CRAYONS = [[0x9c2e1c, 0x6c1e12], [0x2e548a, 0x1e3a62], [0xbc9418, 0x84680e], [0x2e6a4a, 0x1e4832], [0xb45c14, 0x7e400c]];
  let crayonsMade = 0;
  function crayon(rnd) {
    const [wax, wrap] = CRAYONS[crayonsMade++ % CRAYONS.length];
    const band = (a, b, r, paint) => rod([a, 0.26, 0], [b, 0.26, 0], r, r, paint);
    return placed([...band(-1.5, 0.9, 0.24, wax), ...band(-1.15, 0.6, 0.265, wrap), ...band(-0.98, -0.86, 0.275, 0x22201a),
      ...band(0.3, 0.42, 0.275, 0x22201a), ...rod([0.9, 0.26, 0], [1.45, 0.26, 0], 0.22, 0.05, wax)], [0, 0, 0], [0, rnd() * 6.3, 0]);
  }
  // A dandelion, a weed far taller than the men: a ground-hugging crown of long
  // leaves, hooked teeth down each side, leggy stems, domed heads of yellow
  // straps, a closed bud and a clock of seeds, some blown away.
  function leaf(rnd, heading, long, lift, green) {
    const teeth = 4 + Math.floor(rnd() * 2), STEPS = teeth * 8, wide = 0.5 + rnd() * 0.22;
    const spine = (t) => [long * t, 0.08 + Math.sin(t * PI * 0.9) * lift * long, 0];
    const halves = [[[], []], [[], []]]; // [points, index] for each side of the rib
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS, [x, y] = spine(t);
      const frac = (t * teeth) % 1, broad = wide * (0.2 + 0.8 * Math.sin(PI * Math.min(1, t * 0.82 + 0.1)));
      // Each lobe broad at its hooked tip and narrowing to the next; the last a
      // spear head.
      const half = t > 0.8 ? wide * 1.05 * Math.max(0, (1 - t) / 0.2) : broad * (1 - 0.68 * frac);
      const back = t > 0.8 || frac > 0.2 ? 0 : half * 0.45;
      halves.forEach(([points], k) => {
        const side = k ? 1 : -1;
        points.push(x, y, 0, x - back, y + half * 0.28, side * half);
      });
    }
    const parts = [];
    halves.forEach(([points, index], k) => {
      for (let i = 0; i < STEPS; i++) {
        const a = i * 2, quad = k ? [a, a + 1, a + 2, a + 2, a + 1, a + 3] : [a, a + 2, a + 1, a + 2, a + 3, a + 1];
        index.push(...quad, ...[...quad].reverse().map((v) => v + points.length / 3));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...points, ...points], 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      parts.push(shape(geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], green[k]));
    });
    for (let i = 0; i < 6; i++) parts.push(...rod(spine(i / 7), spine((i + 1) / 7), 0.06 - i * 0.007, 0.053 - i * 0.007, green[2]));
    return placed(parts, [0, 0, 0], [0, -heading, 0]);
  }
  function stem(from, to, lean) {
    const bend = [(from[0] + to[0]) / 2 + lean, (from[1] + to[1]) * 0.55, (from[2] + to[2]) / 2 - lean * 0.5];
    const curve = new THREE.CatmullRomCurve3([from, bend, to].map((p) => new THREE.Vector3(...p)));
    // Ruddy at the foot, as they are.
    return mottled(new THREE.TubeGeometry(curve, 20, 0.11, 8), (x, y) => (y < 0.9 ? 0x6e4a2e : y < 1.6 ? 0x6a6234 : 0x66743a));
  }
  // Many thin straps in rings, the outer ones flat, the inner ones standing.
  function head(rnd, [x, y, z], r) {
    const parts = [knob(r * 0.42, [x, y, z], 0xb0820c, [1, 0.8, 1])];
    // Green scales under it, curling down.
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * PI * 2;
      parts.push(...rod([x, y - 0.12, z], [x + Math.cos(a) * r * 0.55, y - 0.3 - rnd() * 0.12, z + Math.sin(a) * r * 0.55], 0.09, 0.02, 0x3e5a24));
    }
    [[30, 1, -0.02, 0xd8b81c], [26, 0.9, 0.3, 0xe2c224], [22, 0.76, 0.6, 0xd8aa16], [16, 0.62, 0.9, 0xcc960e], [9, 0.5, 1.25, 0xb4800a]]
      .forEach(([rays, long, up, color], ring) => {
        for (let k = 0; k < rays; k++) {
          const a = (k / rays) * PI * 2 + ring * 0.4 + rnd() * 0.22, far = r * long * (0.82 + rnd() * 0.3);
          const flat = Math.cos(up + rnd() * 0.12) * far;
          parts.push(...rod([x, y, z], [x + Math.cos(a) * flat, y + Math.sin(up) * far, z + Math.sin(a) * flat], 0.025, 0.048, color));
        }
      });
    return parts;
  }
  // A ball of fluff: each seed a hair with three fine arms of white at its end.
  function fluff([x, y, z], [vx, vy, vz], paint, spin = 0, size = 0.11) {
    const n = new THREE.Vector3(vx, vy, vz).normalize();
    const u = new THREE.Vector3(n.y, -n.x, 0.3).cross(n).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    return [0, 1, 2].flatMap((k) => {
      const a = spin + (k / 3) * PI * 2;
      const tip = [x, y, z].map((c, i) => c + (u.getComponent(i) * Math.cos(a) + v.getComponent(i) * Math.sin(a) + n.getComponent(i) * 0.5) * size);
      return rod([x, y, z], tip, 0.022, 0.016, paint);
    });
  }
  function clock(rnd, [x, y, z], r) {
    const parts = [knob(r * 0.24, [x, y, z], 0x5c4a2c)];
    const COUNT = 150;
    for (let k = 0; k < COUNT; k++) {
      const up = 1 - (k / (COUNT - 1)) * 1.75, flat = Math.sqrt(1 - up * up), a = k * 2.4 + (rnd() - 0.5) * 0.7;
      if (rnd() < 0.08 || (up > 0.3 && Math.cos(a - 0.5) > 0.86)) continue; // a puff has taken some
      // Uneven in length, so that it is soft and not a lattice.
      const out = r * (0.66 + rnd() * 0.45);
      const v = [Math.cos(a) * flat * out, up * out, Math.sin(a) * flat * out], end = [x + v[0], y + v[1], z + v[2]];
      parts.push(...rod([x, y, z], end, 0.012, 0.008, 0x8a8874), ...fluff(end, v, [0xd4d6ca, 0xb4b8ae, 0x949a90][k % 3], rnd() * 6, 0.09 + rnd() * 0.08));
      if (k % 4 === 0) parts.push(knob(0.05, [x + v[0] * 0.45, y + v[1] * 0.45, z + v[2] * 0.45], 0x4a3a22));
    }
    return parts;
  }
  function dandelion(rnd) {
    const parts = [], start = rnd() * 6;
    for (let k = 0; k < 10; k++) {
      parts.push(...leaf(rnd, start + (k / 10) * PI * 2 + rnd() * 0.4, 2.5 + rnd() * 1.4, 0.04 + rnd() * 0.08,
        k % 2 ? [0x3a5622, 0x2e461c, 0x647a3c] : [0x456226, 0x36501e, 0x6e8442]));
    }
    for (let k = 0; k < 6; k++) {
      parts.push(...leaf(rnd, start + 0.3 + (k / 6) * PI * 2 + rnd() * 0.6, 1.4 + rnd() * 0.9, 0.22 + rnd() * 0.18, [0x567430, 0x445e26, 0x7a8e48]));
    }
    const tall = [-1.2 - rnd() * 0.5, 4.3 + rnd() * 0.8, 0.3], mid = [1.3 + rnd() * 0.4, 3.1 + rnd() * 0.7, -0.4], low = [0.3, 2.1 + rnd() * 0.5, 1.2];
    const bud = [1.1, 1.8, -1.1];
    parts.push(...stem([-0.15, 0.1, 0], tall, 0.35), ...clock(rnd, tall, 0.9),
      ...stem([0.15, 0.1, 0], mid, -0.4), ...head(rnd, mid, 0.8), ...stem([0, 0.1, 0.15], low, 0.25), ...head(rnd, low, 0.66),
      ...stem([0, 0.1, -0.15], bud, 0.15), shape(new THREE.ConeGeometry(0.2, 0.7, 8), [bud[0], bud[1] + 0.3, bud[2]], [0, 0, -0.15], undefined, 0x4a6a28),
      ...rod([bud[0] + 0.04, bud[1] + 0.55, bud[2]], [bud[0] + 0.08, bud[1] + 0.82, bud[2]], 0.09, 0.02, 0xc49c14));
    // Seeds gone adrift.
    for (let k = 0; k < 4; k++) {
      const at = [tall[0] + (rnd() - 0.8) * 3.5, 0.3 + rnd() * rnd() * 4, tall[2] + (rnd() - 0.3) * 3];
      parts.push(...fluff(at, [0.2, 1, 0.3], 0xb0b4a8, rnd() * 6, 0.12), ...rod(at, [at[0] + 0.05, at[1] - 0.22, at[2]], 0.012, 0.012, 0x4a3a22));
    }
    return parts;
  }
  // A dished sheet, from 0 to `long` east: `outline` gives its half width along
  // the way, its sides `deep` above its middle. `paint(u, v)` colours it, v from
  // -1 at the far side to 1 at the near.
  function scoop(long, wide, deep, outline, paint) {
    const U = 48, V = 24, point = (u, v, drop = 0) => [u * long, deep * v * v - drop, v * (wide / 2) * outline(u)];
    const groups = new Map();
    for (let i = 0; i < U; i++) {
      for (let j = 0; j < V; j++) {
        const u = [i / U, (i + 1) / U], v = [(j / V) * 2 - 1, ((j + 1) / V) * 2 - 1];
        const [a, b, c, d] = [point(u[0], v[0]), point(u[0], v[1]), point(u[1], v[0]), point(u[1], v[1])];
        const inside = paint((u[0] + u[1]) / 2, (v[0] + v[1]) / 2);
        if (!groups.has(inside)) groups.set(inside, []);
        groups.get(inside).push(...a, ...b, ...c, ...c, ...b, ...d);
        // The underside, which shows on the near wall.
        const outside = paint(-1, 0);
        if (!groups.has(outside)) groups.set(outside, []);
        const [e, f, g, h] = [point(u[0], v[0], 0.06), point(u[0], v[1], 0.06), point(u[1], v[0], 0.06), point(u[1], v[1], 0.06)];
        groups.get(outside).push(...e, ...g, ...f, ...f, ...g, ...h);
      }
    }
    return [...groups].map(([color, points]) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geo.computeVertexNormals();
      return shape(geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], color);
    });
  }
  // The turned edge round a scoop.
  function lip(long, wide, deep, outline, r, color) {
    const at = (u, side) => [u * long, deep, side * (wide / 2) * outline(u)];
    const parts = [...rod(at(0, -1), at(0, 1), r, r, color, true), ...rod(at(1, -1), at(1, 1), r, r, color, true)];
    for (const side of [-1, 1]) for (let k = 0; k < 16; k++) parts.push(...rod(at(k / 16, side), at((k + 1) / 16, side), r, r, color, true));
    return parts;
  }
  // Whatever of `parts` is above the ground, cut off cleanly where it goes in.
  function bury(parts) {
    return parts.map((p) => {
      const geo = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(p.matrix);
      const at = geo.attributes.position, up = geo.attributes.normal, points = [], normals = [];
      for (let i = 0; i < at.count; i += 3) {
        const corners = [i, i + 1, i + 2].map((k) => [at.getX(k), at.getY(k), at.getZ(k), up.getX(k), up.getY(k), up.getZ(k)]);
        const kept = [];
        corners.forEach((a, k) => {
          const b = corners[(k + 1) % 3];
          if (a[1] >= 0) kept.push(a);
          if (a[1] >= 0 !== b[1] >= 0) kept.push(a.map((v, n) => v + (b[n] - v) * (a[1] / (a[1] - b[1]))));
        });
        for (let k = 1; k + 1 < kept.length; k++) {
          for (const c of [kept[0], kept[k], kept[k + 1]]) {
            points.push(c[0], c[1], c[2]);
            normals.push(c[3], c[4], c[5]);
          }
        }
      }
      const cut = new THREE.BufferGeometry();
      cut.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      cut.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      return { geo: cut, matrix: new THREE.Matrix4(), color: p.color };
    }).filter((p) => p.geo.attributes.position.count);
  }
  // A child's sand spade (25 cm) of red plastic, stuck in the sand at a slant: a
  // D grip, a straight ribbed shaft and a square scoop, half of it buried. It
  // goes in two tiles east of the middle it is given.
  function spade(rnd) {
    const red = 0xa42a1a, dark = 0x7e1c10, shine = 0xd0644c;
    const tube = (a, b, r = 0.24) => [...rod(a, b, r, r, red, true), ...rod([a[0], a[1] + r * 0.82, a[2]], [b[0], b[1] + r * 0.82, b[2]], 0.06, 0.06, shine)];
    const outline = (u) => (u > 0.78 ? Math.sqrt(Math.max(0.1, 1 - ((u - 0.78) / 0.26) ** 2)) : Math.min(1, 0.62 + u * 1.6));
    const blade = [
      ...scoop(3.6, 3.4, 0.3, outline, (u, v) => (u < 0 ? dark : Math.abs(v) > 0.78 ? 0xb8402c : v > 0.2 ? red : 0x922214)),
      ...lip(3.6, 3.4, 0.3, outline, 0.12, 0xc4503a),
      ...rod([0, 0.2, 0], [2.4, 0.08, 0], 0.2, 0.05, red), ...rod([0, 0.42, 0], [2.3, 0.13, 0], 0.06, 0.02, shine),
    ];
    // Built lying flat along the east, its face up.
    const flat = [
      ...tube([-1.3, 0, -0.95], [-1.3, 0, 0.95], 0.3), ...tube([-1.3, 0, -0.95], [0.1, 0, -0.28]), ...tube([-1.3, 0, 0.95], [0.1, 0, 0.28]),
      ...tube([0.1, 0, -0.28], [0.1, 0, 0.28]),
      ...tube([0.1, 0, 0], [3.8, 0, 0], 0.38),
      ...rod([3.3, 0, 0], [3.7, 0, 0], 0.55, 0.55, dark), ...rod([3.7, 0, 0], [4.55, 0, 0], 0.45, 0.72, red),
      ...placed(blade, [4.45, -0.1, 0]),
    ];
    // Its face tipped a little toward us, then the whole thing stood point down
    // and pushed in as far as the middle of the scoop. The scoop stays level
    // across, so that the sand cuts straight over it.
    const SLANT = 0.85, SIZE = 0.85, IN = 6.6;
    const stood = placed(placed(flat, [0, 0, 0], [0.3, 0, 0]), [0, 0, 0], [0, 0, -SLANT]);
    const parts = bury(placed(stood, [2 - SIZE * IN * Math.cos(SLANT), SIZE * IN * Math.sin(SLANT), 0], [0, 0, 0], SIZE));
    // Sand pushed up round it where it went in.
    for (let k = 0; k < 70; k++) {
      const a = rnd() * PI * 2, far = rnd() ** 1.5 * 1.7;
      parts.push(lump(rnd, 0.08 + (1.7 - far) * rnd() * 0.2, [2.25 + Math.cos(a) * far * 0.7, 0.04, Math.sin(a) * far * 1.15],
        [0x80704a, 0x74643e, 0x8c7a54][k % 3], [1, 0.5, 1]));
    }
    return parts;
  }
  // A gardener's hand trowel (30 cm): a turned ash grip on a leather loop, a
  // brass ferrule, a cranked neck and a deep pointed blade, rusty at the edges,
  // with soil in it and spilled beyond.
  function trowel(rnd) {
    const ash = 0xa4763c, grain = 0x84582a, steel = 0x88928e, brass = 0x9a8234, rust = 0x7e4a26;
    const grip = [[-0.1, 0.34], [0.2, 0.52], [0.7, 0.46], [1.3, 0.36], [2.1, 0.46], [2.7, 0.54], [3.05, 0.5]];
    const parts = [];
    for (let k = 1; k < grip.length; k++) parts.push(...rod([grip[k - 1][0], 0.6, 0], [grip[k][0], 0.6, 0], grip[k - 1][1], grip[k][1], ash, true));
    for (const z of [-0.24, 0.05, 0.27]) parts.push(...rod([0.3, 1.04 - Math.abs(z) * 0.3, z], [2.9, 1.08 - Math.abs(z) * 0.3, z * 0.8], 0.035, 0.035, grain));
    parts.push(knob(0.14, [0.22, 1.05, 0], 0x1c1208, [1, 0.5, 1]),
      // The thong, fallen in a loop.
      ...[[[0.22, 1.1, 0], [-0.5, 0.2, -0.45]], [[-0.5, 0.2, -0.45], [-1.5, 0.12, -0.2]], [[-1.5, 0.12, -0.2], [-1.4, 0.12, 0.5]],
        [[-1.4, 0.12, 0.5], [-0.6, 0.12, 0.45]], [[-0.6, 0.12, 0.45], [0.22, 1.1, 0]]].flatMap(([a, b]) => rod(a, b, 0.08, 0.08, 0x3a2412, true)),
      ...rod([3.05, 0.6, 0], [3.55, 0.6, 0], 0.54, 0.5, brass), ...rod([3.05, 0.6, 0], [3.15, 0.6, 0], 0.58, 0.58, 0xc0a84c),
      ...rod([3.55, 0.6, 0], [4.2, 0.62, 0], 0.38, 0.2, steel), ...rod([4.2, 0.62, 0], [4.7, 1, 0], 0.2, 0.18, steel, true),
      ...rod([4.7, 1, 0], [5.5, 0.36, 0], 0.18, 0.24, steel, true));
    const outline = (u) => (u < 0.5 ? 0.66 + Math.sin((u / 0.5) * PI * 0.5) * 0.34 : Math.max(0.03, Math.cos(((u - 0.5) / 0.5) * PI * 0.5) ** 0.75));
    const paint = (u, v) => {
      if (u < 0) return 0x4c544e;
      // Rust in ragged patches, thickest toward the edges and the point.
      if (fbm(u * 11, v * 4.5) * 0.75 + Math.abs(v) * 0.16 + u * 0.1 > 0.66) return fbm(u * 30, v * 12) > 0.5 ? rust : 0x6a3c20;
      return v < -0.72 ? 0x929c96 : v < -0.25 ? 0x7e8882 : v < 0.45 ? 0x5e6862 : 0x78827c;
    };
    parts.push(...placed([...scoop(5, 2.9, 1.15, outline, paint), ...lip(5, 2.9, 1.15, outline, 0.08, 0x969e98),
      ...rod([0, 0.04, 0], [2.6, 0.06, 0], 0.17, 0.03, 0x848e88)], [5.2, 0.14, 0]));
    const soil = [0x4a3422, 0x382818, 0x5a4028];
    for (let k = 0; k < 50; k++) {
      const x = 7 + rnd() ** 0.7 * 2.7, spread = 1.2 * outline((x - 5.2) / 5);
      parts.push(lump(rnd, 0.1 + rnd() * 0.24, [x, 0.3 + rnd() * 0.3, (rnd() - 0.5) * spread], soil[k % 3], [1, 0.65, 1]));
    }
    for (let k = 0; k < 45; k++) {
      const far = rnd() * rnd();
      parts.push(lump(rnd, 0.05 + (1 - far) * rnd() * 0.22, [10 + far * 3, 0.08, (rnd() - 0.5) * (1 + far * 3)], soil[k % 3], [1, 0.6, 1]));
    }
    return placed(parts, [0, 0, 0], [0, 0, 0], 0.88);
  }

  // The sandbox: cedar boards with their long grain, a little bleached here and
  // there, and a solid seat across each corner.
  const CEDAR = [0x8e623a, 0x9c6e44, 0x704a2a, 0x857562]; // wood, lighter, grain, bleached
  // The colour at `along` a board and `across` it.
  function grain(salt, along, across) {
    if (noise(along * 0.22 + salt, across * 0.9) > 0.87) return CEDAR[3];
    const line = (across + noise(along * 0.35 + salt, 3) * 0.55) * 2.6;
    if (line - Math.floor(line) < 0.17) return CEDAR[2];
    return noise(along * 0.5 + salt, across * 2.2) > 0.6 ? CEDAR[1] : CEDAR[0];
  }
  function plank(rnd, long, high, deep, pos, rot = [0, 0, 0]) {
    const salt = rnd() * 90;
    const geo = new THREE.BoxGeometry(long, high, deep, Math.ceil(long * 9), 3, Math.ceil(deep * 18));
    return mottled(geo, (x, y, z) => grain(salt, x, z + y * 1.3), pos, rot);
  }
  const nail = (x, y, z) => [knob(0.15, [x, y, z], 0x4a3624, [1, 0.12, 1]), knob(0.07, [x - 0.04, y + 0.03, z - 0.02], 0x9a9a90, [1, 0.4, 1])];
  // A triangle of board across the corner at (cx, cz), `side` along each edge,
  // inward by (sx, sz). Its grain runs across the corner, in three boards.
  function seat(rnd, cx, cz, sx, sz, side, y) {
    const salt = rnd() * 90, N = 56, groups = new Map();
    const at = (i, j) => [cx + sx * side * (i / N), cz + sz * side * (j / N)];
    for (let i = 0; i < N; i++) {
      for (let j = 0; i + j < N; j++) {
        for (const corners of [[at(i, j), at(i + 1, j), at(i, j + 1)], i + j < N - 1 && [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]) {
          if (!corners) continue;
          const [dx, dz] = [0, 1].map((k) => corners.reduce((n, c) => n + c[k], 0) / 3);
          const across = (Math.abs(dx - cx) + Math.abs(dz - cz)) * 0.707, along = (Math.abs(dx - cx) - Math.abs(dz - cz)) * 0.707;
          const color = across % 0.98 < 0.09 ? 0x4a2e18 : grain(salt + Math.floor(across / 0.98) * 7, along, across);
          if (!groups.has(color)) groups.set(color, []);
          // Wound so that it faces up, whichever corner this is.
          const wound = sx * sz > 0 ? [corners[0], corners[2], corners[1]] : corners;
          groups.get(color).push(...wound.flatMap(([px, pz]) => [px, y, pz]));
        }
      }
    }
    const parts = [...groups].map(([color, points]) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geo.computeVertexNormals();
      return shape(geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], color);
    });
    // The sawn edge across the corner, down to the boards.
    const a = [cx + sx * side, cz], b = [cx, cz + sz * side];
    parts.push(slab(side * 1.414, 0.22, 0.08, [(a[0] + b[0]) / 2, y - 0.11, (a[1] + b[1]) / 2], [0, (sx * sz * PI) / 4, 0], 0x5a3a20));
    return parts;
  }
  function frame({ x, z, w, d }) {
    const rnd = window.Sim.seeded(57), HIGH = 0.8, parts = [];
    for (const [cx, cz, across] of [[x + w / 2, z, true], [x + w / 2, z + d, true], [x, z + d / 2, false], [x + w, z + d / 2, false]]) {
      parts.push(...plank(rnd, across ? w + 1.3 : d - 1.3, HIGH, 1.3, [cx, HIGH / 2, cz], [0, across ? 0 : PI / 2, 0]));
      // A knot or two.
      const t = (rnd() - 0.5) * 0.6, off = (rnd() - 0.5) * 0.5;
      parts.push(knob(0.13, [cx + (across ? t * w : off), HIGH + 0.005, cz + (across ? off : t * d)], 0x4a2e18, across ? [1.7, 0.08, 0.9] : [0.9, 0.08, 1.7]));
    }
    for (const [cx, sx] of [[x, 1], [x + w, -1]]) {
      for (const [cz, sz] of [[z, 1], [z + d, -1]]) {
        const ox = cx - sx * 0.65, oz = cz - sz * 0.65, y = HIGH + 0.24;
        parts.push(...seat(rnd, ox, oz, sx, sz, 4.2, y), ...nail(ox + sx * 0.55, y, oz + sz * 0.55),
          ...nail(ox + sx * 3.3, y, oz + sz * 0.45), ...nail(ox + sx * 0.45, y, oz + sz * 3.3));
      }
    }
    return parts;
  }
  // A sandcastle from the bucket: turrets with notched tops, walls between, a
  // paper flag on a twig. Its damp walls darker than the dried tops.
  function castle(rnd) {
    const damp = 0x6e5a34, dry = 0x9c8858, shade = 0x3a2e1a;
    const sand = (geo, pos) => mottled(geo, (x, y, z) => (noise(x * 5 + pos[0], (y + z) * 5) > 0.72 ? 0x7e6a40 : damp), pos);
    const parts = [...sand(new THREE.CylinderGeometry(2.7, 3.2, 0.35, 28, 2), [0, 0.17, 0])];
    const turret = (cx, cz, r, high) => {
      parts.push(...sand(new THREE.CylinderGeometry(r * 0.82, r, high, 20, 8), [cx, 0.3 + high / 2, cz]));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * PI * 2;
        parts.push(slab(r * 0.34, 0.32, r * 0.34, [cx + Math.cos(a) * r * 0.62, 0.3 + high + 0.14, cz + Math.sin(a) * r * 0.62], [0, -a, 0], dry));
      }
      parts.push(slab(0.2, 0.55, 0.05, [cx, 0.3 + high * 0.62, cz + r * 0.93], [0, 0, 0], shade));
    };
    for (const [cx, cz] of [[-1.8, -1], [1.8, -1], [-1.8, 1.2], [1.8, 1.2]]) turret(cx, cz, 0.62, 1.5);
    for (const [cx, cz, along] of [[0, -1, true], [0, 1.2, true], [-1.8, 0.1, false], [1.8, 0.1, false]]) {
      parts.push(...sand(new THREE.BoxGeometry(along ? 2.8 : 0.45, 0.9, along ? 0.45 : 1.8, 12, 4, 8), [cx, 0.7, cz]));
    }
    turret(0, 0, 1.05, 2.3);
    parts.push(shape(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16, 1, false, PI / 2, PI), [0, 0.95, 1.44], [PI / 2, 0, 0], undefined, shade),
      slab(0.84, 0.6, 0.1, [0, 0.65, 1.44], [0, 0, 0], shade),
      ...rod([0, 2.7, 0], [0.12, 4.6, 0], 0.07, 0.04, 0x4a3420),
      shape(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.3, -0.36], [0, -0.8]].map(([a, b]) => new THREE.Vector2(a, b))),
        { depth: 0.05, bevelEnabled: false }), [0.14, 4.55, 0], [0, 0, 0], undefined, 0xa02c1c));
    for (let k = 0; k < 50; k++) {
      const a = rnd() * PI * 2, far = 3 + rnd() * rnd() * 1.6;
      parts.push(lump(rnd, 0.06 + rnd() * 0.14, [Math.cos(a) * far, 0.08, Math.sin(a) * far * 0.8], k % 2 ? damp : dry, [1, 0.6, 1]));
    }
    return parts;
  }
  // The castle's pail, tipped on its side with its mouth to the south east.
  function pail(rnd) {
    const blue = 0x2c5a86, edge = 0x4c7ea8, wet = 0x7a6640;
    const R = 1.5, r = 1.1, L = 3.1;
    const parts = [
      shape(new THREE.CylinderGeometry(R, r, L, 28, 1, true), [0, R, 0], [0, 0, -PI / 2], undefined, blue),
      shape(new THREE.CircleGeometry(r, 28), [-L / 2, R, 0], [0, -PI / 2, 0], undefined, 0x1e3e60),
      shape(new THREE.TorusGeometry(R, 0.14, 8, 32), [L / 2, R, 0], [0, PI / 2, 0], undefined, edge),
      shape(new THREE.TorusGeometry(r + 0.06, 0.1, 8, 28), [-L / 2 + 0.1, R, 0], [0, PI / 2, 0], undefined, edge),
      // The dark inside, seen through the mouth.
      shape(new THREE.CircleGeometry(R - 0.1, 28), [L / 2 - 0.12, R, 0], [0, PI / 2, 0], undefined, 0x122638),
    ];
    for (const u of [-0.7, 0.5]) {
      const at = r + ((R - r) * (u + L / 2)) / L;
      parts.push(shape(new THREE.TorusGeometry(at + 0.02, 0.06, 6, 28), [u, R, 0], [0, PI / 2, 0], undefined, edge));
    }
    // The handle, white, lying over.
    const bail = new THREE.CatmullRomCurve3([[L / 2 - 0.2, R, -R], [L / 2 + 1, 0.9, -R * 0.9], [L / 2 + 2.1, 0.2, 0], [L / 2 + 1, 0.9, R * 0.9], [L / 2 - 0.2, R, R]]
      .map((p) => new THREE.Vector3(...p)));
    parts.push(shape(new THREE.TubeGeometry(bail, 40, 0.13, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], 0xc8c4b4));
    for (let k = 0; k < 70; k++) {
      const far = rnd() * rnd();
      parts.push(lump(rnd, 0.09 + (1 - far) * rnd() * 0.45, [L / 2 + far * 3, 0.12, (rnd() - 0.5) * (2 + far * 2.5)], k % 3 ? wet : 0x8c784e, [1, 0.55, 1]));
    }
    parts.push(under(L + 0.2, 2.2, [0.1, 0, 0]));
    return placed(parts, [0, 0, 0], [0, -0.55, 0]);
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

  // The fork lying in the yard, as a scenery picture for the stills. In the
  // experiment exp.js draws it, lying, carried or leaning.
  Object.assign(window.Study.footprints, { forkdown: [9, 2] });
  Object.assign(window.Study.props, {
    forkdown: { make: () => fork([-4.75, 0.36, 0], [4.75, 0.36, 0], [0, 1, 0]), variants: 1 },
  });

  window.Study.yardFence = fence;
  window.Study.fork = fork;
  window.Study.things = { dogHouse, wateringCan, ball, pot, block, sprinkler, brick, crayon, dandelion, spade, trowel, castle, pail, frame, rim, slabs, hose };
  window.Study.MUCK = MUCK;
})();
