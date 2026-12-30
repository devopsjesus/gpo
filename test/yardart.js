// Campaign mission 1's yard, drawn: the big things painted into the ground, the
// sandbox's sand, the watering can's front and the garden fork, lying, carried or
// leaned on the can. view.js calls it through window.Scenes. Load after
// yardbits.js and kitemodels.js.
(function () {
  const M = window.Mission1, { W, H } = M;
  const PPT = 32, SIN = Math.sin(0.9), COS = Math.cos(0.9);
  const { placed, hash, noise, fbm, step } = window.ArtKit;
  const { fence, fork: forkParts, things } = window.YardBits;
  // The toy log buildings are the game's own, made bigger than it makes them, so
  // that a man fits through the door.
  const HOUSES = { cabin: 1, hut: 1, cabin_side: 1 }, BIGGER = 1.8;
  const HOSE = [[52, 3], [55, 11], [50, 17], [55, 22], [58, 24]];
  const STRING = [[25.5, 50.6], [31, 48], [36, 44], [41, 43], [45, 39.6], [50, 38.2], [54, 34], [59, 31.5], [62, 30.5],
    [68, 29.2], [73, 27.5], [74, 23], [73.5, 19.5]];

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
    const parts = [], houses = [];
    const rnd = window.Sim.seeded(12);
    for (const [kind, x, z, sign] of M.THINGS) {
      if (HOUSES[kind]) {
        const [w, d] = window.Sim.FOOTPRINT[kind];
        const house = window.Models.prop(kind, Math.floor(z - d / 2) * W + Math.floor(x - w / 2), []);
        house.position.set(x, 0, z);
        house.scale.setScalar(BIGGER);
        houses.push(house);
        continue;
      }
      const made = kind === 'den' ? window.KiteModels.kiteDen(rnd)
        : kind === 'brickX' ? things.brick(rnd)
          : kind === 'brickZ' ? placed(things.brick(rnd), [0, 0, 0], [0, Math.PI / 2, 0])
            : things[kind](rnd, sign);
      parts.push(...placed(kind === 'den' || kind === 'dogHouse' ? mirrored(made) : made, [x, 0, z]));
    }
    parts.push(...things.frame(M.box), ...things.rim(M.pool), ...things.slabs(M.patio), ...things.hose(HOSE));
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => !p.soft)), gritty());
    mesh.castShadow = mesh.receiveShadow = true;
    // The dark under what rests on the ground: faint enough to darken it as a
    // shadow does, and drawn first, so that no shadow is laid on top of it.
    const contact = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => p.soft)),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4 }));
    contact.renderOrder = -1;
    return new THREE.Group().add(mesh, contact, ...houses);
  }

  // The sandbox's sand, over the game's plain ripples: humps and hollows, holes
  // dug and heaps beside them, a rake's curves, a boy's sneaker prints (huge
  // beside the men), pebbles, and sand spilled over the planks onto the lawn.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const HOLES = [[21.8, 44.8, 1.3, 0.75]]; // [x, z, across, deep]
  const HEAPS = [[19.3, 43.8, 1.2, 0.7], [6.6, 50.4, 0.9, 0.35]];
  const RAKES = [[5, 59, 7, -1.45, -0.4]]; // [x, z, out, from, to]
  const STEPS = [[15.6, 49.2, 0.6], [22.8, 54, 0.6]]; // [x, z, heading]
  function height(x, z) {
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
    const box = M.box, L = [-0.62, 0.74, 0.26], e = 0.07;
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

  // The front of the watering can, cut out of the finished ground to be drawn
  // again over whoever is inside, so that he stands behind its rim. Being the very
  // same pixels, it leaves no join.
  function canFront(picture, area) {
    const { CAN } = M, R = 3, HIGH = 7.5;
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

  // ---------- the garden fork ----------
  const HEADINGS = 32, FRAMES = 6; // seconds of raising are drawn in FRAMES steps
  const art = new Map();

  // The fork from `a` to `b` as a sprite, made the first time it is asked for.
  function sprite(baker, key, a, b, way) {
    if (!art.has(key)) {
      const mesh = new THREE.Mesh(window.Models.kit.merge(forkParts(a, b, way)), window.Models.kit.solid);
      mesh.castShadow = mesh.receiveShadow = true;
      art.set(key, baker.sprite(mesh, 400, 420, 200, 300, 0));
    }
    return art.get(key);
  }

  // From over their heads onto the rim: the tines go up first and the grip comes
  // down after.
  function raising(baker, state) {
    const { LEAN } = M, raise = state.ladder.raise;
    const n = Math.min(FRAMES, 1 + Math.floor(((state.time - raise.since) / window.Ladder.RAISE) * FRAMES)), t = n / FRAMES;
    const to = (p) => [p[0] + LEAN.at.x, p[1], p[2] + LEAN.at.z];
    const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
    const a = mix(raise.a, to(LEAN.a), t * t), b = mix(raise.b, to(LEAN.b), Math.sqrt(t));
    const way = mix([0, 1, 0], LEAN.way, t), at = { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2 };
    const about = (p) => [p[0] - at.x, p[1], p[2] - at.z];
    return { made: sprite(baker, `raise/${raise.a}/${n}`, about(a), about(b), way), at };
  }

  // The columns of a picture from `from` up to `to`, counted from its anchor.
  function columns({ pix, w, h, x, y }, from, to) {
    const left = Math.max(0, from - x), wide = Math.min(w, to - x) - left, part = new Uint8Array(wide * h);
    for (let row = 0; row < h; row++) part.set(pix.subarray(row * w + left, row * w + left + wide), row * wide);
    return { pix: part, w: wide, h, x: x + left, y };
  }

  // The fork and its shadow, to be drawn among the men. Lying, it is under them
  // all; carried, just behind those carrying it, so that their raised hands close
  // over it and it hides none of them.
  let split = null;
  function forkPictures(state, baker) {
    const { ladder } = state, { LIE, LEAN, RESTS, BEHIND, AHEAD, CAN } = M;
    let made, at, behind;
    if (ladder.step === 'stuck' || ladder.step === 'fetching') {
      made = sprite(baker, 'lie', LIE.a, LIE.b, LIE.way);
      at = LIE.at;
      behind = 0;
    } else if (ladder.step === 'carrying' && ladder.bearers.length) {
      const bearers = ladder.bearers.map((id) => state.units.find((u) => u.id === id));
      const k = ((Math.round((ladder.heading / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
      const turn = (k / HEADINGS) * Math.PI * 2, along = (d) => [Math.sin(turn) * d, RESTS, Math.cos(turn) * d];
      made = sprite(baker, `carry/${k}`, along(-BEHIND), along(AHEAD), [0, 1, 0]);
      at = bearers[0];
      behind = Math.min(...bearers.map((u) => Math.round(u.z * PPT * SIN))) - 1;
    } else if (ladder.step === 'raising') {
      ({ made, at } = raising(baker, state));
      behind = Math.round((CAN.z + 3) * PPT * SIN); // over the can
    } else if (ladder.step === 'out') {
      made = sprite(baker, 'lean', LEAN.a, LEAN.b, LEAN.way);
      at = LEAN.at;
    } else return [];
    const x = Math.round(at.x * PPT), y = Math.round(at.z * PPT * SIN), order = behind ?? y;
    const picture = (image, z) => ({ x, y: z, layers: [[image, 0, y - z]] });
    const shadow = { x, y, shadow: made.shadow, layers: [] };
    if (ladder.step !== 'out') return [shadow, picture(made.body, order)];
    // Leaned, the grip end lies out on the ground east of the can: that part is
    // sorted with the men where it lies, or it hides whoever stands at its end.
    const clear = Math.round((CAN.x + 4) * PPT) - x;
    split = split || [columns(made.body, -Infinity, clear), columns(made.body, clear, Infinity)];
    const ground = Math.round((at.z + LEAN.a[2] - 0.2) * PPT * SIN);
    return [shadow, picture(split[0], order), picture(split[1], ground)];
  }

  let front = null;
  window.Scenes = {
    // What view.js needs to draw mission 1: what the ground painter is told, what
    // is laid into the ground, and what is drawn among the men each frame.
    kite: {
      dressing: () => ({ sandbox: M.box, patio: M.patio, pool: M.pool }),
      daisies: false, // the lawn's pale pebbles, which look like litter here
      paint: sand,
      lying: () => new THREE.Group().add(furniture(), fence(W, M.FENCE), window.KiteModels.stringLine(STRING)),
      boxes: () => [[0, 0, W, H]],
      baked(picture, area) {
        front = canFront(picture, area);
      },
      covers: (state, baker) => [front, ...forkPictures(state, baker)],
      // While they climb, the whole can is in view, tall as it is.
      eyes: (state) => (state.ladder.climbers.length ? [{ x: M.CAN.x, z: M.CAN.z - 3, sight: 7 }] : []),
    },
  };
})();
