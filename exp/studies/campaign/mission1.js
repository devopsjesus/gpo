// Study only, for docs/campaign-plan.md: mission 1's yard, shared by the still
// pictures (scene.js) and the /exp/ copy of the game (exp.js). Load it after
// kit.js and kite.js.
(function () {
  const { W, H, seeded } = window.Sim;
  const FENCE = 14; // the row the fence stands on; men and scenery stay south of 17
  const box = { x: 6, z: 44, w: 16, d: 11 }, patio = { x: 6, z: 19, w: 15, d: 10 }, pool = { x: 37, z: 27, rx: 5, rz: 3.6 };
  // The worn way from the sandbox to the kite.
  const WAY = [[0, 50], [21, 50], [31, 47], [40, 42], [50, 37], [57, 31], [64, 24], [69, 20.5], [88, 20.5]];
  const fromWay = (px, pz) => Math.min(...WAY.slice(1).map((b, k) => {
    const a = WAY[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  // What lies flat, in the form the game's backyard takes (`Yard.layout`).
  const YARD = {
    sandbox: box, patio, pool,
    path: (px, pz) => px > 22 && px < 68 && fromWay(px, pz) < 0.95,
    sprinkler: { x: 57.5, z: 27.5 }, tools: [{ kind: 'rake', x: 25, z: 40, yaw: 0.5 }, { kind: 'trowel', x: 54, z: 55, yaw: 2 }],
    hose: [{ x: 60, y: 0.13, z: 15 }, { x: 62, y: 0.13, z: 20 }, { x: 54, y: 0.13, z: 23 }, { x: 57.5, y: 0.13, z: 27 }],
  };

  const within = (r, px, pz) => px > r.x && px < r.x + r.w && pz > r.z && pz < r.z + r.d;
  const inPool = (px, pz, spare = 0) => ((px - pool.x) / (pool.rx + spare)) ** 2 + ((pz - pool.z) / (pool.rz + spare)) ** 2 < 1;
  const ground = (px, pz) => (inPool(px, pz) ? '~' : within(patio, px, pz) ? '#' : within(box, px, pz) ? '_' : YARD.path(px, pz) ? ':' : '.');

  // The map as a level for `Sim.createState`, with the patrol in the sandbox.
  function level() {
    const Sim = window.Sim;
    const rows = Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => ground(x + 0.5, z + 0.5)).join(''));
    const state = Sim.createState({ seed: 7, mapVersion: 2, theme: 'yard', props: [], units: [], ground: { rows }, bounds: [0, FENCE + 3, W, H - FENCE - 3] });
    const cells = (x, z, type) => {
      const [w, d] = Sim.FOOTPRINT[type] || [1, 1];
      return Array.from({ length: w * d }, (_, k) => (z + Math.floor(k / w)) * W + x + (k % w));
    };
    const put = (x, z, type) => cells(x, z, type).forEach((c, k) => { state.props[c] = k ? 'part' : type; });
    const free = (x, z, type) => x >= 0 && z >= 0 && x < W && z < H && state.terrain[z * W + x] !== Sim.WATER
      && cells(x, z, type).every((c) => !state.props[c]);

    put(60, 46, 'doghouse');
    put(46, 18, 'cabin');
    put(27, 36, 'hut');
    put(66, 35, 'cabin_side');
    put(40, 39, 'ball');
    put(57, 27, 'sprinkler');
    put(12, 23, 'can');
    for (const [x, z] of [[28, 53], [49, 31], [74, 50]]) put(x, z, 'pot');
    for (let z = 31; z < 37; z++) put(52, z, 'brick');
    for (let x = 17; x < 23; x++) put(x, 33, 'brick');
    for (const [x, z] of [[14, 47], [15, 51], [16, 51], [36, 43], [36, 44], [46, 40], [30, 42], [59, 33], [28, 20], [76, 38], [68, 55], [69, 55]]) put(x, z, 'block');
    for (const [x, z] of [[9, 21], [17, 20], [15, 25]]) put(x, z, 'marble');
    put(70, 17, 'kiteup');
    put(70, 21, 'kitedown');

    // Flower beds: south of the ball, north of it, and along the way.
    const bed = seeded(11);
    for (const [x0, z0, w, d, n] of [[35, 49, 12, 5, 26], [41, 33, 7, 4, 10], [62, 18, 4, 3, 5], [76, 28, 6, 5, 9], [24, 56, 5, 3, 6]]) {
      for (let k = 0; k < n; k++) {
        const x = x0 + Math.floor(bed() * w), z = z0 + Math.floor(bed() * d);
        if (free(x, z, 'flower')) put(x, z, 'flower');
      }
    }
    // The rest of the lawn, thinly, keeping the way and the fights clear.
    const rnd = seeded(5);
    const clear = (x, z) => x > 1 && x < W - 2 && z > FENCE + 3 && z < H - 3 && !within(patio, x, z) && !within(box, x, z)
      && !inPool(x, z, 1.5) && fromWay(x + 0.5, z + 0.5) > 3 && Math.hypot(x - 40, z - 42) > 8 && Math.hypot(x - 72, z - 21) > 7;
    for (const [type, count, clump] of [['flower', 80, 4], ['block', 14, 2], ['marble', 8, 1]]) {
      for (let n = 0, placed = 0; placed < count && n < count * 30; n++) {
        const x = Math.floor(rnd() * W), z = Math.floor(rnd() * H);
        for (let k = 0; k < clump && placed < count; k++) {
          const cx = x + Math.floor(rnd() * 3) - 1, cz = z + Math.floor(rnd() * 3) - 1;
          if (clear(cx, cz) && free(cx, cz, type)) { put(cx, cz, type); placed++; }
        }
      }
    }

    for (const [kind, x, z] of [['leader', 9.6, 49.5], ['rifle', 10.6, 47.2], ['rifle', 10.8, 51.8], ['rifle', 12.2, 48.4], ['rifle', 12.4, 50.6]]) {
      Sim.addUnit(state, 'green', kind, x, z).facing = Math.PI / 2;
    }
    return Sim.serialize(state);
  }

  // One life-size white picket fence right across the back, as in the intro and
  // the title: identical pointed pickets, lit on the left and shaded on the
  // right, on two rails. It towers over the men, and is painted flat so that it
  // stays white.
  function fence() {
    const { part, merge } = window.Models.kit;
    const FACE = 0xd0cec4, LIT = 0xdcdcd8, SHADE = 0xa29e90, RAIL = 0xaca89a;
    const box3 = (w, h, d, x, y, z, color) => part(new THREE.BoxGeometry(w, h, d), [x, y, z], [0, 0, 0], undefined, color);
    const tip = () => {
      const outline = new THREE.Shape([new THREE.Vector2(-0.75, 0), new THREE.Vector2(0.75, 0), new THREE.Vector2(0, 1.5)]);
      return new THREE.ExtrudeGeometry(outline, { depth: 0.3, bevelEnabled: false });
    };
    const parts = [];
    for (let x = 0.6; x < W; x += 2.2) {
      parts.push(box3(1.5, 13.4, 0.3, x, 6.7, FENCE, FACE), part(tip(), [x, 13.4, FENCE - 0.15], [0, 0, 0], undefined, FACE),
        box3(0.22, 13.4, 0.06, x - 0.64, 6.7, FENCE + 0.18, LIT), box3(0.34, 13.4, 0.06, x + 0.58, 6.7, FENCE + 0.18, SHADE));
    }
    for (const y of [2.6, 10.6]) parts.push(box3(W, 1.1, 0.4, W / 2, y, FENCE - 0.4, RAIL));
    return new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
  }

  // Offers the new pieces, the ground and the fence to the game's renderer. The
  // string and fence are drawn with the ground, as nothing goes behind them.
  function install() {
    const Models = window.Models, Study = window.Study, base = { prop: Models.prop, ground: Models.ground };
    Object.assign(window.Sim.FOOTPRINT, Study.footprints);
    Models.prop = (type, i, ...rest) => {
      const made = Study.props[type];
      if (!made) return base.prop(type, i, ...rest);
      const [w, d] = window.Sim.FOOTPRINT[type];
      const mesh = new THREE.Mesh(Models.kit.merge(made.make(Study.variantRnd(0), [])), Models.kit.solid);
      mesh.castShadow = mesh.receiveShadow = true;
      const group = new THREE.Group();
      group.add(mesh);
      group.position.set((i % W) + w / 2, 0, Math.floor(i / W) + d / 2);
      return group;
    };
    Models.ground = (terrain) => {
      const made = base.ground(terrain, YARD);
      made.group.add(fence(), Study.stringLine([[21.5, 50.8], [26, 49.4], [31, 48], [36, 44], [41, 43], [45, 39.6], [50, 38.2], [54, 34], [58, 31], [62, 27], [65.5, 23.4], [69.8, 21.6]]));
      return made;
    };
    window.Yard.layout = () => YARD;
  }

  window.Mission1 = { level, install };
})();
