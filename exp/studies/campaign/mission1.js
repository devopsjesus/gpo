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
  // The tan army: by group. `den` guard the kite, and the men who run out of the
  // dog house join them once one of ours comes within `near` of its door.
  const TAN = {
    sandbox: [[24.8, 47], [24.8, 52]],
    harass: [[7.5, 20.5], [13, 21.5]],
    ball: [[40.5, 39.4], [47, 39.6], [41.5, 45.6], [48, 46]],
    den: [[72, 23.5], [62.5, 23.5], [82.5, 30.5], [70, 30.5]],
  };
  // The dog house, thrown over with the broken kite: its doorway is the goal.
  // It and the kite are mirrored from how they are modelled, at the owner's
  // asking, so that the flap hangs on the far side from the way in.
  const DEN = { x: 74, z: 14 }, DOOR = { x: 74, z: 19.5 };
  const AMBUSH = { door: DOOR, near: 12, men: [[72.5, 19], [75.5, 19], [74, 19]] };
  // The worn way from the sandbox to the den.
  const WAY = [[0, 50], [21, 50], [31, 47], [40, 42], [50, 37], [58, 32], [66, 29.5], [73.5, 27.5], [74, 20]];
  const fromWay = (px, pz) => Math.min(...WAY.slice(1).map((b, k) => {
    const a = WAY[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  // What is painted into the ground, in the form the game's backyard takes.
  const YARD = { sandbox: box, patio, pool, path: (px, pz) => px > 26 && pz > 19 && fromWay(px, pz) < 0.95 };

  // Where everything stands, by its middle. SOLID is how wide, deep and high the
  // ones in the way are: their cells are shut, and those behind that they hide.
  const SOLID = {
    dogHouse: [20, 8, 12], wateringCan: [9, 6, 7.5], ball: [7, 5, 7], pot: [6, 5, 4.5], brickX: [6, 3, 2], brickZ: [3, 6, 2],
    block: [2, 2, 2], sprinkler: [4, 3, 2], spade: [6, 2, 5], castle: [5.5, 4, 2.5], pail: [5, 3.2, 2.4],
    cabin: [5.4, 3.6, 5], hut: [3.6, 3.6, 5], cabin_side: [3.6, 5.4, 5],
  };
  // The toy log buildings are the game's own, made bigger than it makes them, so
  // that a man fits through the door.
  const HOUSES = { cabin: 1, hut: 1, cabin_side: 1 }, BIGGER = 1.8;
  const THINGS = [
    ['dogHouse', DEN.x, DEN.z], ['den', DEN.x, DEN.z], ['wateringCan', CAN.x, CAN.z], ['ball', 47, 34], ['sprinkler', 58, 24],
    ['cabin', 28.5, 10], ['hut', 28, 38], ['cabin_side', 67, 36.5],
    ['pot', 31, 55], ['pot', 57, 40], ['pot', 76, 50], ['pot', 50, 14],
    ['brickX', 20, 34], ['brickZ', 52, 34],
    // The letters R, Y, B, E, R and G among them, scattered about the yard.
    ...[[17.5, 46.6, 'R'], [20.5, 50, '1'], [30, 43, 'Y'], [35, 39, '4'], [38, 48, 'B'], [47, 43, '2'], [59, 33, 'E'], [46, 23, '8'],
      [76, 38, 'R'], [68, 55, '3'], [71, 56, 'G'], [55, 19, '7']].map(([x, z, sign]) => ['block', x, z, sign]),
    ...[[9, 29], [7, 24], [33, 53], [64, 53], [79, 42], [46, 12]].map(([x, z]) => ['crayon', x, z]),
    ...[[45, 52], [49, 54], [23, 60], [70, 44], [10, 33], [81, 36]].map(([x, z]) => ['dandelion', x, z]),
    ['spade', 10.5, 45.5], ['trowel', 52, 58.2], ['castle', 18, 54], ['pail', 9.8, 55.3],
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
    shut(...BOWL);
    for (const cell of underFlap()) state.props[cell] = 'part';
    for (const [x, z] of BAGS) shut(x - 1, z - 0.5, x + 1, z + 0.5);
    for (const [kind, x, z] of [['leader', 9.6, 49.5], ['rifle', 10.6, 47.2], ['rifle', 10.8, 51.8], ['rifle', 12.2, 48.4], ['rifle', 12.4, 50.6]]) {
      Sim.addUnit(state, 'green', kind, x, z).facing = Math.PI / 2;
    }
    for (const [x, z] of Object.values(TAN).flat()) Sim.addUnit(state, 'tan', 'rifle', x, z);
    return Sim.serialize(state);
  }

  // The dog house's cells that the kite's flap hides, as it shows on the screen:
  // nobody walks there to be drawn over it.
  function underFlap() {
    const COT = Math.cos(0.9) / Math.sin(0.9), W = window.Sim.W, cells = [];
    const corners = [[-11, 13.4, 6], [0, 20.7, 5.6], [-7.5, 0.4, 13]].map(([x, y, z]) => [DEN.x - x, DEN.z + z - y * COT]);
    const side = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let z = TOP; z < DEN.z + 13; z++) {
      for (let x = DEN.x - 1; x < DEN.x + 12; x++) {
        const s = corners.map((a, k) => side([x + 0.5, z + 0.5], a, corners[(k + 1) % 3]));
        if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) cells.push(z * W + x);
      }
    }
    return cells;
  }

  // The cells shut only so that nobody walks behind a big thing and is drawn
  // over it, which men see and shoot across, as they do over what is low: the
  // bricks, the sprinkler, the dog's bowl, the den's flap and bags; and all
  // round a spade, which is thin.
  const LOW = ['spade', 'brickX', 'brickZ', 'sprinkler'], BOWL = [64, 18, 71, 24];
  // The burlap bags before the den's doorway, where `kite.js` lays them.
  const BAGS = [[1.6, 12.2], [4.6, 12], [7.4, 11.2], [10, 9.6]].map(([x, z]) => [DEN.x - x, DEN.z + z]);
  function seeOver() {
    const W = window.Sim.W, stands = new Set(), hides = new Set(underFlap());
    for (const [x0, z0, x1, z1] of [BOWL, ...BAGS.map(([x, z]) => [x - 1, z - 0.5, x + 1, z + 0.5])]) {
      for (let z = Math.round(z0); z < Math.round(z1); z++) for (let x = Math.round(x0); x < Math.round(x1); x++) hides.add(z * W + x);
    }
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep, high] = SOLID[kind];
      for (let cz = Math.max(TOP, Math.round(z - deep / 2 - high * 0.6)); cz < Math.round(z + deep / 2); cz++) {
        const cells = cz < Math.round(z - deep / 2) || LOW.includes(kind) ? hides : stands;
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

  // Parts turned left for right about their own middle, their triangles wound
  // back so that they still face out.
  function mirrored(parts) {
    const flip = new THREE.Matrix4().makeScale(-1, 1, 1);
    return parts.map((p) => {
      const geo = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(flip.clone().multiply(p.matrix));
      for (const { array, itemSize: n } of Object.values(geo.attributes)) {
        for (let i = 0; i < array.length; i += 3 * n) {
          for (let k = i + n; k < i + 2 * n; k++) [array[k], array[k + n]] = [array[k + n], array[k]];
        }
      }
      return { ...p, geo, matrix: new THREE.Matrix4() };
    });
  }

  // All that stands or lies about, as one mesh drawn into the ground: these are
  // far too big for the game's scenery pictures.
  function furniture() {
    const { things, placed } = window.Study, parts = [], houses = [];
    const rnd = seeded(12);
    for (const [kind, x, z, sign] of THINGS) {
      if (HOUSES[kind]) {
        const [w, d] = window.Sim.FOOTPRINT[kind];
        const house = window.Models.prop(kind, Math.floor(z - d / 2) * W + Math.floor(x - w / 2), []);
        house.position.set(x, 0, z);
        house.scale.setScalar(BIGGER);
        houses.push(house);
        continue;
      }
      const made = kind === 'den' ? window.Study.kiteDen(rnd)
        : kind === 'brickX' ? things.brick(rnd)
          : kind === 'brickZ' ? placed(things.brick(rnd), [0, 0, 0], [0, Math.PI / 2, 0])
            : things[kind](rnd, sign);
      parts.push(...placed(kind === 'den' || kind === 'dogHouse' ? mirrored(made) : made, [x, 0, z]));
    }
    parts.push(...things.frame(box), ...things.rim(pool), ...things.slabs(patio),
      ...things.hose([[52, 3], [55, 11], [50, 17], [55, 22], [58, 24]]));
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => !p.soft)), gritty());
    mesh.castShadow = mesh.receiveShadow = true;
    // The dark under what rests on the ground: faint enough to darken it as a
    // shadow does, and drawn first, so that no shadow is laid on top of it.
    const contact = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => p.soft)),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4 }));
    contact.renderOrder = -1;
    return new THREE.Group().add(mesh, contact, ...houses);
  }

  // Brings the sun over (x, z) before that part of the ground is painted. The
  // game leaves it over the map's corner, so that nothing beyond about 30 tiles
  // from there casts a shadow, and everything looks sunk into the ground.
  function sunlight(scene, x, z) {
    const sun = scene.children.find((child) => child.isDirectionalLight);
    sun.userData.from = sun.userData.from || sun.position.clone();
    sun.target.position.set(x, 0, z);
    sun.target.updateMatrixWorld();
    sun.position.copy(sun.userData.from).add(sun.target.position);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(1024, 1024);
  }

  // The sandbox's sand, over the game's plain ripples: humps and hollows, holes
  // dug and heaps beside them, a rake's curves, a boy's sneaker prints (huge
  // beside the men), pebbles, and sand spilled over the planks onto the lawn.
  const PPT = 32, SIN = Math.sin(0.9);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const HOLES = [[21.8, 44.8, 1.3, 0.75]]; // [x, z, across, deep]
  const HEAPS = [[19.3, 43.8, 1.2, 0.7], [6.6, 50.4, 0.9, 0.35]];
  const RAKES = [[5, 59, 7, -1.45, -0.4]]; // [x, z, out, from, to]
  const STEPS = [[15.6, 49.2, 0.6], [22.8, 54, 0.6]]; // [x, z, heading]
  function height(x, z) {
    const { noise, fbm } = window.Study;
    let h = (fbm(x * 0.3 + 3, z * 0.3) - 0.5) * 0.9 + (noise(x * 2.4, z * 2.4) - 0.5) * 0.05;
    for (const [cx, cz, r, deep] of HOLES) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d < 2) h += deep * (0.75 * Math.exp(-((d - 1.1) ** 2) * 16) - Math.exp(-d * d * 2.4));
    }
    for (const [cx, cz, r, high] of HEAPS) h += high * Math.exp(-(((x - cx) ** 2 + (z - cz) ** 2) / (r * r)) * 1.6);
    for (const [cx, cz, out, from, to] of RAKES) {
      const d = Math.hypot(x - cx, z - cz) - out, a = Math.atan2(z - cz, x - cx);
      if (Math.abs(d) < 1.15 && a > from && a < to) h -= 0.11 * (0.5 + 0.5 * Math.cos((d / 0.45) * Math.PI * 2));
    }
    for (const [cx, cz, heading] of STEPS) {
      const along = (x - cx) * Math.cos(heading) + (z - cz) * Math.sin(heading);
      const across = (z - cz) * Math.cos(heading) - (x - cx) * Math.sin(heading);
      // A sole: heel, waist and ball.
      const sole = Math.min(Math.hypot((along + 1.9) / 1.15, across / 1), Math.hypot((along - 1.1) / 2.1, across / 1.3),
        Math.max(Math.abs(along + 0.4) / 1.5, Math.abs(across) / 0.75));
      if (sole < 1) h -= 0.22 - (Math.sin((along + Math.abs(across) * 0.7) * 11) > 0.35 ? 0.08 : 0);
      else if (sole < 1.25) h += 0.07;
    }
    return h;
  }
  function sand(picture, area, ink) {
    const { noise, hash, step } = window.Study;
    const L = [-0.62, 0.74, 0.26], e = 0.07;
    const left = Math.max(area.x, Math.floor((box.x - 2.5) * PPT)), right = Math.min(area.x + area.w, Math.ceil((box.x + box.w + 2.5) * PPT));
    const top = Math.max(area.y, Math.floor((box.z - 2.5) * PPT * SIN)), bottom = Math.min(area.y + area.h, Math.ceil((box.z + box.d + 2.5) * PPT * SIN));
    for (let py = top; py < bottom; py++) {
      for (let px = left; px < right; px++) {
        const x = (px + 0.5) / PPT, z = (py + 0.5) / (PPT * SIN);
        const over = Math.max(box.x - x, x - box.x - box.w, box.z - z, z - box.z - box.d);
        // Spilled in thin drifts by the planks.
        if (over > 0 && !(over < 1.4 && noise(x * 2.1, z * 2.1) > 0.48 + over * 0.28 && hash(px >> 1, py >> 1) > 0.25 + over * 0.3)) continue;
        const h = height(x, z), dx = (height(x + e, z) - height(x - e, z)) / (2 * e), dz = (height(x, z + e) - height(x, z - e)) / (2 * e);
        const lit = (-dx * L[0] + L[1] - dz * L[2]) / Math.hypot(dx, 1, dz);
        let shade = Math.max(0.72, Math.min(1.26, 1 + (lit - L[1]) * 0.72));
        const damp = step(-0.15, -0.55, h), speck = hash(px, py);
        let colour = [128 - damp * 20, 110 - damp * 17, 76 - damp * 12];
        if (speck < 0.022) colour = [88, 72, 50];
        else if (speck > 0.98) colour = [152, 136, 100];
        else shade *= 0.95 + noise(x * 9, z * 9) * 0.1;
        // A pebble here and there, lit from the west.
        const gx = Math.floor(x / 1.3), gz = Math.floor(z / 1.3);
        if (hash(gx + 71, gz + 13) < 0.06) {
          const u = x - (gx + 0.2 + hash(gx, gz + 5) * 0.6) * 1.3, v = z - (gz + 0.2 + hash(gx + 5, gz) * 0.6) * 1.3;
          const r = 0.09 + hash(gx + 9, gz + 9) * 0.13;
          if (Math.hypot(u, v) < r) {
            colour = hash(gx, gz) > 0.5 ? [104, 96, 84] : [96, 70, 50];
            shade = 1 - (u / r) * 0.35 - (v / r) * 0.15;
          } else if (Math.hypot(u - r * 0.8, v - r * 0.3) < r) shade *= 0.7;
        }
        const t = (BAYER[(py & 3) * 4 + (px & 3)] / 16 - 0.47) * 12;
        const [r, g, b] = colour.map((c) => Math.max(0, Math.min(255, Math.round(c * shade * 0.91 + t))));
        picture[(py - area.y) * area.w + px - area.x] = ink(r, g, b);
      }
    }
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
    window.Sunlight = sunlight;
    if (window.Ground) {
      const paint = window.Ground.paint;
      window.Ground.paint = (terrain, options) => {
        painted = { picture: paint(terrain, options), area: options.area };
        sand(painted.picture, options.area, options.ink);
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
    const string = () => Study.stringLine([[25.5, 50.6], [31, 48], [36, 44], [41, 43], [45, 39.6], [50, 38.2], [54, 34], [59, 31.5],
      [62, 30.5], [68, 29.2], [73, 27.5], [74, 23], [73.5, 19.5]]);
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

  window.Mission1 = { level, install, stuck, seeOver, canFront, CAN, FORK, TAN, AMBUSH, DOOR };
})();
