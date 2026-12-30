// Study only, for docs/campaign-plan.md: mission 1's yard, shared by the still
// pictures (scene.js) and the /exp/ copy of the game (exp.js). Load it after
// kit.js, kite.js and yardbits.js.
(function () {
  const { W, H, seeded } = window.Sim;
  const FENCE = 6; // the row the fence stands on; nothing goes north of TOP
  const TOP = 8;
  const box = { x: 4, z: 42, w: 22, d: 15 }, patio = { x: 4, z: 9, w: 20, d: 12 }, pool = { x: 33, z: 25, rx: 10, rz: 7 };
  // The watering can's middle, and the first of the cells the lying fork is drawn
  // over: beyond the can from where the patrol sets out, so it is found after.
  const CAN = { x: 13, z: 16 }, FORK = { x: 28, z: 13 };
  // The tan army: by group, and the men who run out of the dog house once one of
  // ours comes within `near` of its door.
  const TAN = {
    sandbox: [[24.8, 47], [24.8, 52]],
    harass: [[7.5, 20.5], [13, 21.5]],
    ball: [[40.5, 39.4], [47, 39.6], [41.5, 45.6], [48, 46]],
    kite: [[68, 10.5], [68, 20], [67, 24], [81, 15]],
  };
  const AMBUSH = { door: { x: 52, z: 21 }, near: 10.5, men: [[51, 19.5], [53, 19.5]] };
  // The worn way from the sandbox to the kite.
  const WAY = [[0, 50], [21, 50], [31, 47], [40, 42], [50, 37], [57, 29], [64, 21], [69, 18], [88, 18]];
  const fromWay = (px, pz) => Math.min(...WAY.slice(1).map((b, k) => {
    const a = WAY[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  // What is painted into the ground, in the form the game's backyard takes.
  const YARD = { sandbox: box, patio, pool, path: (px, pz) => px > 26 && px < 68 && fromWay(px, pz) < 0.95 };

  // Where everything stands, by its middle. SOLID is how wide, deep and high the
  // ones in the way are: their cells are shut, and those behind that they hide.
  const SOLID = {
    dogHouse: [20, 8, 12], wateringCan: [9, 6, 7.5], ball: [7, 5, 7], pot: [6, 5, 4.5], brickX: [6, 3, 2], brickZ: [3, 6, 2],
    block: [2, 2, 2], sprinkler: [4, 3, 2], kiteup: [12, 6, 3],
  };
  const THINGS = [
    ['dogHouse', 52, 13], ['wateringCan', CAN.x, CAN.z], ['ball', 47, 34], ['sprinkler', 65, 26],
    ['pot', 31, 55], ['pot', 57, 40], ['pot', 76, 50],
    ['brickX', 20, 34], ['brickZ', 52, 34],
    ...[[14, 46], [17, 52], [30, 43], [35, 39], [38, 48], [47, 43], [59, 33], [46, 23], [76, 38], [68, 55], [71, 56]].map(([x, z]) => ['block', x, z]),
    ...[[9, 29], [7, 24], [33, 53], [60, 56], [79, 42]].map(([x, z]) => ['crayon', x, z]),
    ...[[45, 52], [49, 54], [23, 60], [70, 44], [10, 33], [81, 31]].map(([x, z]) => ['dandelion', x, z]),
    ['kiteup', 74, 14], ['kitedown', 74.5, 23], ['spade', 6, 44.5], ['trowel', 50, 57],
  ];

  const within = (r, px, pz) => px > r.x && px < r.x + r.w && pz > r.z && pz < r.z + r.d;
  // The pool and its fat rim: deep to the rules, so that nobody walks in.
  const inPool = (px, pz) => ((px - pool.x) / (pool.rx + 1)) ** 2 + ((pz - pool.z) / (pool.rz + 1)) ** 2 < 1;
  const ground = (px, pz) => (inPool(px, pz) ? 'D' : within(patio, px, pz) ? '#' : within(box, px, pz) ? '_' : YARD.path(px, pz) ? ':' : '.');

  // The map as a level for `Sim.createState`, with the patrol in the sandbox.
  function level() {
    const Sim = window.Sim;
    const rows = Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => ground(x + 0.5, z + 0.5)).join(''));
    const state = Sim.createState({ seed: 7, mapVersion: 2, theme: 'yard', props: [], units: [], ground: { rows } });
    // The fence, and nothing beyond it.
    for (let i = 0; i < TOP * W; i++) state.props[i] = 'part';
    const shut = (x0, z0, x1, z1) => {
      for (let z = Math.max(TOP, Math.round(z0)); z < Math.round(z1); z++) {
        for (let x = Math.round(x0); x < Math.round(x1); x++) state.props[z * W + x] = 'part';
      }
    };
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep, high] = SOLID[kind];
      shut(x - wide / 2, z - deep / 2 - high * 0.6, x + wide / 2, z + deep / 2);
    }
    shut(55, 17, 62, 23); // the dog's bowl
    // The toy log buildings are the game's own, made for the men.
    for (const [type, x, z] of [['cabin', 27, 9], ['hut', 27, 37], ['cabin_side', 66, 35]]) {
      const [w, d] = Sim.FOOTPRINT[type];
      for (let k = 0; k < w * d; k++) state.props[(z + Math.floor(k / w)) * W + x + (k % w)] = k ? 'part' : type;
    }
    for (const [kind, x, z] of [['leader', 9.6, 49.5], ['rifle', 10.6, 47.2], ['rifle', 10.8, 51.8], ['rifle', 12.2, 48.4], ['rifle', 12.4, 50.6]]) {
      Sim.addUnit(state, 'green', kind, x, z).facing = Math.PI / 2;
    }
    for (const [x, z] of Object.values(TAN).flat()) Sim.addUnit(state, 'tan', 'rifle', x, z);
    return Sim.serialize(state);
  }

  // The cells shut only so that nobody walks behind a big thing and is drawn
  // over it. Nothing stands there, so men see and shoot across them.
  function seeOver() {
    const W = window.Sim.W, stands = new Set(), hides = new Set();
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep, high] = SOLID[kind];
      for (let cz = Math.max(TOP, Math.round(z - deep / 2 - high * 0.6)); cz < Math.round(z + deep / 2); cz++) {
        const cells = cz < Math.round(z - deep / 2) ? hides : stands;
        for (let cx = Math.round(x - wide / 2); cx < Math.round(x + wide / 2); cx++) cells.add(cz * W + cx);
      }
    }
    return new Set([...hides].filter((i) => !stands.has(i)));
  }

  // Three of ours up to their boots in the muck inside the can, placed on the
  // ground where their figures show at that height.
  function stuck() {
    const back = window.Study.MUCK * Math.cos(0.9) / Math.sin(0.9);
    return [[-1.2, -0.4], [1.2, -0.5], [0.1, 0.9]].map(([x, z]) => ({ x: CAN.x + x, z: CAN.z + z - back }));
  }

  // The scenery's own paint, speckled, so that big smooth things sit with the
  // gritty lawn.
  function gritty() {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrit;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrit = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrit;\n'
          + 'float grit(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n'
          + 'diffuseColor.rgb *= 0.74 + 0.34 * grit(floor(vGrit * 11.0)) + 0.18 * grit(floor(vGrit * 2.3));');
    };
    return material;
  }

  // All that stands or lies about, as one mesh drawn into the ground: these are
  // far too big for the game's scenery pictures.
  function furniture() {
    const { things, placed, props } = window.Study, parts = [];
    const rnd = seeded(12);
    for (const [kind, x, z] of THINGS) {
      const made = kind === 'kiteup' || kind === 'kitedown' ? placed(props[kind].make(), [0, 0, 0], [0, 0, 0], 3.3)
        : kind === 'brickX' ? things.brick(rnd)
          : kind === 'brickZ' ? placed(things.brick(rnd), [0, 0, 0], [0, Math.PI / 2, 0])
            : things[kind](rnd);
      parts.push(...placed(made, [x, 0, z]));
    }
    parts.push(...things.frame(box), ...things.rim(pool), ...things.slabs(patio),
      ...things.hose([[63, 3], [66, 11], [61, 17], [63, 24], [65, 26]]));
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts), gritty());
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // The lawn's daisies are tiny pale pebbles sown a little above the grass.
  const daisies = (child) => {
    if (!child.isInstancedMesh || child.geometry.type !== 'IcosahedronGeometry') return false;
    const first = new THREE.Matrix4();
    child.getMatrixAt(0, first);
    return Math.abs(first.elements[13] - 0.05) < 0.001;
  };

  // The ground as the game painted it, big things and all.
  let painted = null;

  // The front of the watering can, cut out of that picture to be drawn again
  // over whoever is inside, so that he stands behind its rim. Being the very
  // same pixels, it leaves no join.
  function canFront() {
    const PPT = 32, SIN = Math.sin(0.9), COS = Math.cos(0.9), R = 3, HIGH = 7.5;
    const { picture, area } = painted;
    const cx = CAN.x * PPT, cy = Math.round(CAN.z * PPT * SIN);
    // The rim's outer and inner edges, and its height, in pixels.
    const outer = (R + 0.17) * PPT, inner = (R - 0.25) * PPT, rim = -HIGH * PPT * COS;
    const left = -Math.ceil(outer), top = Math.floor(rim - 0.17 * PPT * COS);
    const w = -2 * left, h = Math.ceil(outer * SIN) - top, pix = new Uint8Array(w * h);
    for (let u = 0; u < w; u++) {
      const x = left + u + 0.5;
      if (Math.abs(x) > outer) continue;
      const from = rim + Math.sqrt(Math.max(0, inner * inner - x * x)) * SIN;
      for (let y = Math.ceil(from); y <= Math.sqrt(outer * outer - x * x) * SIN; y++) {
        pix[(y - top) * w + u] = picture[(cy + y - area.y) * area.w + cx + left + u - area.x];
      }
    }
    // Sorted with the men as if it stood just south of the can's middle.
    const y = Math.round((CAN.z + 0.5) * PPT * SIN);
    return { x: cx, y, layers: [[{ pix, w, h, x: left, y: cy + top - y }, 0, 0]] };
  }

  // Offers the fork and this ground to the game's renderer. Everything else big
  // is drawn with the ground, as nothing goes behind it.
  function install() {
    const Models = window.Models, Study = window.Study, base = { prop: Models.prop, ground: Models.ground };
    Object.assign(window.Sim.FOOTPRINT, Study.footprints);
    if (window.Ground) {
      const paint = window.Ground.paint;
      window.Ground.paint = (terrain, options) => {
        painted = { picture: paint(terrain, options), area: options.area };
        return painted.picture;
      };
    }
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
    const fence = () => Study.yardFence(W, FENCE);
    const string = () => Study.stringLine([[25.5, 50.6], [31, 48], [36, 44], [41, 43], [45, 39.6], [50, 38.2], [54, 34], [58, 28.5], [62, 22], [66, 18.6], [71, 18.5]]);
    if (window.Ground) {
      // The latest ground is flat tiles. Big things are laid over it with the
      // game's other flat things, the whole map over.
      const yard = window.Kinds.SETTINGS.yard;
      yard.ground.daisies = false;
      yard.layout = () => ({ ...YARD, hose: [], tools: [] });
      window.YardModels.lying = () => new THREE.Group().add(furniture(), fence(), string());
      window.YardModels.lyingBoxes = () => [[0, 0, W, H]];
      return;
    }
    window.YardModels.lying = furniture;
    Models.ground = (terrain) => {
      const made = base.ground(terrain, YARD);
      made.group.remove(...made.group.children.filter(daisies));
      made.group.add(fence(), string());
      return made;
    };
    window.Yard.layout = () => YARD;
  }

  window.Mission1 = { level, install, stuck, seeOver, canFront, CAN, FORK, TAN, AMBUSH };
})();
