// Procedural art: soldiers, scenery and terrain, all built in code.
(function () {
  const { W, H, GRASS, DIRT, WATER, BRIDGE } = window.Sim;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  function seeded(seed) {
    seed = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }

  // ---------- geometry helpers ----------
  const tint = (v) => (typeof v === 'number' && v <= 2 ? new THREE.Color(v, v, v) : new THREE.Color(v));

  function part(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = 1) {
    const matrix = new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale));
    return { geo, matrix, color: tint(color) };
  }

  // Bakes many shapes into one mesh so detail stays cheap to draw.
  function merge(parts) {
    const geos = parts.map((p) => {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      return g.applyMatrix4(p.matrix);
    });
    const total = geos.reduce((n, g) => n + g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let at = 0;
    geos.forEach((g, i) => {
      pos.set(g.attributes.position.array, at);
      nor.set(g.attributes.normal.array, at);
      const own = g.attributes.color, c = parts[i].color;
      for (let k = 0; k < g.attributes.position.count; k++) {
        col[at + k * 3] = c.r * (own ? own.getX(k) : 1);
        col[at + k * 3 + 1] = c.g * (own ? own.getY(k) : 1);
        col[at + k * 3 + 2] = c.b * (own ? own.getZ(k) : 1);
      }
      at += g.attributes.position.count * 3;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }

  // A box with rounded edges. `segments` of 3 gives flat faces and one bevel, all
  // that a small sprite can show.
  function roundBox(w, h, d, r, segments = 6) {
    const g = new THREE.BoxGeometry(w, h, d, segments, segments, segments);
    const p = g.attributes.position, n = g.attributes.normal;
    const inner = V(w / 2 - r, h / 2 - r, d / 2 - r), v = V(), c = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (segments === 3) { // move the inner rows out to where the bevel starts
        for (const [axis, size] of [['x', w], ['y', h], ['z', d]]) {
          if (Math.abs(v[axis]) < size / 2 - 1e-6) v[axis] = Math.sign(v[axis]) * (size / 2 - r);
        }
      }
      c.copy(v).clamp(inner.clone().negate(), inner);
      v.sub(c).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(r).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }

  const ball = (r, pos, color, scale) => part(new THREE.SphereGeometry(r, 14, 10), pos, [0, 0, 0], scale, color);
  const box = (size, r, pos, rot, color) => part(roundBox(...size, r), pos, rot, undefined, color);
  const lathe = (profile, pos, rot, scale, color) =>
    part(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 22), pos, rot, scale, color);

  function rod(a, b, ra, rb, color = 1, caps = false) {
    const from = V(...a), dir = V(...b).sub(from), length = dir.length();
    const geo = new THREE.CylinderGeometry(rb, ra, length, 12, 1, false);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
    const mid = V(...a).add(V(...b)).multiplyScalar(0.5);
    const parts = [part(geo, mid.toArray(), [0, 0, 0], [1, 1, 1], color)];
    if (caps) parts.push(ball(ra, a, color), ball(rb, b, color));
    return parts;
  }

  // ---------- soldiers ----------
  const HIP = 0.645;
  const DARK = 0.55, MID = 0.76, LIGHT = 1.3;

  function upperBody(team, kind) {
    const p = [];
    p.push(lathe([[0, -0.04], [0.115, -0.01], [0.122, 0.05], [0.108, 0.12], [0.135, 0.22], [0.162, 0.32], [0.15, 0.39], [0.09, 0.45], [0, 0.47]], [0, 0, 0], [0, 0, 0], [1.14, 1, 0.74]));
    p.push(lathe([[0.128, 0], [0.132, 0.008], [0.132, 0.04], [0.122, 0.048]], [0, 0.05, 0], [0, 0, 0], [1.13, 1, 0.77], DARK));
    for (const x of [-0.072, 0.072]) {
      p.push(box([0.058, 0.075, 0.05], 0.016, [x, 0.065, 0.095], [0, x * 2, 0], MID));
      p.push(box([0.03, 0.27, 0.018], 0.008, [x, 0.25, 0.107], [-0.12, 0, -x * 1.6], DARK));
      p.push(box([0.062, 0.05, 0.02], 0.008, [x, 0.29, 0.106], [-0.15, 0, 0], MID));
    }
    p.push(box([0.09, 0.095, 0.06], 0.028, [0.125, 0.025, -0.07], [0, 0.6, 0], MID)); // canteen
    p.push(...rod([0.14, 0.07, -0.08], [0.14, 0.095, -0.08], 0.02, 0.02, DARK));

    if (kind === 'leader') {
      p.push(box([0.22, 0.27, 0.11], 0.03, [0, 0.26, -0.145], [0, 0, 0], MID));
      p.push(box([0.16, 0.05, 0.02], 0.008, [0, 0.33, -0.205], [0, 0, 0], DARK));
      p.push(...rod([-0.075, 0.38, -0.17], [-0.11, 1.02, -0.22], 0.019, 0.015, DARK));
      p.push(ball(0.03, [-0.11, 1.02, -0.22], DARK));
      for (const x of [-0.032, 0.032]) p.push(...rod([x, 0.2, 0.115], [x, 0.2, 0.175], 0.028, 0.024, DARK));
    } else {
      p.push(box([0.2, 0.22, 0.11], 0.045, [0, 0.24, -0.14], [0.05, 0, 0]));
      p.push(box([0.18, 0.08, 0.035], 0.014, [0, 0.2, -0.2], [0.05, 0, 0], MID));
      p.push(...rod([-0.13, 0.38, -0.14], [0.13, 0.38, -0.14], 0.048, 0.048, MID, true));
      for (const x of [-0.06, 0.06]) p.push(box([0.022, 0.11, 0.105], 0.008, [x, 0.38, -0.14], [0, 0, 0], DARK));
    }

    // Head: smooth and featureless, as on a moulded toy.
    p.push(...rod([0, 0.43, 0.005], [0, 0.5, 0.012], 0.05, 0.046));
    p.push(lathe([[0.066, 0], [0.074, 0.028], [0.06, 0.035]], [0, 0.43, 0], [0, 0, 0], [1, 1, 0.9], MID));
    p.push(ball(0.082, [0, 0.545, 0.012], LIGHT, [0.93, 1.06, 0.97]));
    p.push(box([0.024, 0.038, 0.03], 0.01, [0, 0.54, 0.09], [-0.2, 0, 0], LIGHT));
    for (const x of [-0.03, 0.03]) p.push(box([0.026, 0.01, 0.014], 0.004, [x, 0.566, 0.084], [0, 0, 0], DARK));
    p.push(part(new THREE.TorusGeometry(0.076, 0.007, 6, 20, Math.PI), [0, 0.57, 0.022], [0, 0, Math.PI], [1, 1.25, 1], DARK));

    if (team === 'green') {
      // Deep rounded helmet with a flared lip.
      p.push(lathe([[0.152, -0.03], [0.149, -0.012], [0.128, 0.005], [0.122, 0.048], [0.102, 0.092], [0.062, 0.12], [0, 0.132]], [0, 0.578, 0.004], [-0.1, 0, 0], [1, 1, 1.1]));
      p.push(part(new THREE.TorusGeometry(0.126, 0.009, 6, 28), [0, 0.59, 0.004], [Math.PI / 2 - 0.1, 0, 0], [1, 1.1, 1], DARK));
    } else {
      // Flat crown, centre ridge and neck guard.
      p.push(lathe([[0.14, -0.025], [0.138, -0.01], [0.114, 0.002], [0.11, 0.075], [0.096, 0.1], [0, 0.104]], [0, 0.585, 0.004], [0, 0, 0], [1, 1, 1.06]));
      p.push(box([0.03, 0.035, 0.21], 0.012, [0, 0.69, 0], [0, 0, 0], MID));
      p.push(box([0.17, 0.07, 0.025], 0.01, [0, 0.55, -0.105], [0.35, 0, 0], MID));
    }

    // Arms and weapon.
    const rocket = kind === 'rocket';
    const rightElbow = rocket ? [0.26, 0.27, 0.03] : [0.245, 0.245, -0.035];
    const rightHand = rocket ? [0.145, 0.42, 0.13] : [0.1, 0.315, 0.15];
    const leftElbow = rocket ? [-0.06, 0.26, 0.19] : [-0.13, 0.235, 0.17];
    const leftHand = rocket ? [0.12, 0.42, 0.31] : [0.045, 0.335, 0.37];
    for (const [shoulder, elbow, hand] of [[[0.172, 0.37, 0], rightElbow, rightHand], [[-0.172, 0.37, 0], leftElbow, leftHand]]) {
      p.push(ball(0.077, shoulder, 1));
      p.push(...rod(shoulder, elbow, 0.072, 0.058, 1, true));
      const wrist = V(...elbow).lerp(V(...hand), 0.82).toArray();
      p.push(...rod(elbow, wrist, 0.059, 0.043, 1));
      p.push(...rod(V(...elbow).lerp(V(...hand), 0.72).toArray(), wrist, 0.052, 0.049, MID));
      p.push(ball(0.042, hand, LIGHT, [1, 0.9, 1.15]));
    }

    if (rocket) {
      p.push(...rod([0.155, 0.5, -0.34], [0.14, 0.5, 0.5], 0.058, 0.058, MID));
      p.push(...rod([0.158, 0.5, -0.43], [0.155, 0.5, -0.33], 0.098, 0.06, MID));
      p.push(...rod([0.14, 0.5, 0.48], [0.139, 0.5, 0.56], 0.06, 0.082, MID));
      for (const z of [-0.2, 0.02, 0.38]) p.push(...rod([0.148, 0.5, z], [0.147, 0.5, z + 0.03], 0.068, 0.068, DARK));
      p.push(box([0.028, 0.09, 0.04], 0.01, [0.145, 0.42, 0.13], [-0.2, 0, 0], DARK));
      p.push(box([0.028, 0.08, 0.04], 0.01, [0.12, 0.43, 0.31], [0, 0, 0], DARK));
      p.push(box([0.02, 0.07, 0.08], 0.008, [0.08, 0.55, 0.2], [0, 0, 0], DARK));
    } else {
      p.push(box([0.042, 0.095, 0.17], 0.017, [0.105, 0.358, 0.045], [0.16, -0.08, 0], DARK));
      p.push(box([0.048, 0.072, 0.19], 0.012, [0.09, 0.372, 0.21], [0, -0.08, 0], DARK));
      p.push(box([0.032, 0.085, 0.044], 0.012, [0.097, 0.312, 0.155], [-0.4, 0, 0], DARK));
      p.push(box([0.032, 0.12, 0.058], 0.011, [0.082, 0.29, 0.255], [-0.25, 0, 0], DARK));
      p.push(box([0.052, 0.054, 0.19], 0.02, [0.07, 0.374, 0.39], [0, -0.08, 0], MID));
      p.push(...rod([0.063, 0.38, 0.47], [0.04, 0.382, 0.71], 0.027, 0.025, DARK));
      p.push(...rod([0.042, 0.382, 0.69], [0.038, 0.382, 0.75], 0.036, 0.036, DARK));
      p.push(box([0.012, 0.05, 0.016], 0.004, [0.046, 0.41, 0.64], [0, 0, 0], DARK));
      p.push(box([0.02, 0.03, 0.05], 0.007, [0.085, 0.422, 0.2], [0, 0, 0], DARK));
    }
    return merge(p);
  }

  const cache = new Map();
  const cached = (key, make) => cache.get(key) || cache.set(key, make()).get(key);
  // Meshes are only needed until their pictures are drawn, and are quick to build
  // again when a blast wants them.
  const forget = () => cache.clear();

  const thighGeo = () => cached('thigh', () => merge([
    ...rod([0, 0, 0], [0, -0.27, 0], 0.098, 0.074, 1, true),
    box([0.042, 0.1, 0.09], 0.016, [0.08, -0.13, 0.005], [0, 0, 0.1], MID),
  ]));
  const shinGeo = () => cached('shin', () => merge([
    ...rod([0, 0, 0], [0, -0.17, 0], 0.074, 0.069, 1, true),
    ...rod([0, -0.155, 0], [0, -0.2, 0], 0.082, 0.077, MID),
    ...rod([0, -0.19, 0], [0, -0.27, 0], 0.062, 0.066, DARK),
    box([0.132, 0.083, 0.21], 0.04, [0, -0.272, 0.042], [0, 0, 0], DARK),
    box([0.14, 0.027, 0.22], 0.01, [0, -0.304, 0.042], [0, 0, 0], DARK),
  ]));
  function soldier(team, kind, material) {
    const group = new THREE.Group();
    const mesh = (geo, parent, x = 0, y = 0) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, 0);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const joint = (parent, x, y) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      parent.add(g);
      return g;
    };
    const body = joint(group, 0, 0);
    const hips = joint(body, 0, HIP);
    const rig = { body, hips, legs: [] };
    for (const side of [-1, 1]) {
      const thigh = joint(hips, side * 0.078, 0);
      mesh(thighGeo(), thigh);
      const knee = joint(thigh, 0, -0.27);
      mesh(shinGeo(), knee);
      rig.legs.push({ thigh, knee, side });
    }
    rig.upper = joint(hips, 0, 0);
    mesh(cached(`upper-${team}-${kind}`, () => upperBody(team, kind)), rig.upper);
    group.scale.setScalar(kind === 'leader' ? 1.14 : 1.02);
    return { group, rig };
  }

  // Legs: left is index 0. Negative thigh angle swings the leg forward.
  function pose(rig, moving, phase, kneel) {
    const [left, right] = rig.legs;
    const s = Math.sin(phase), c = Math.cos(phase);
    const set = (leg, thigh, knee) => {
      leg.thigh.rotation.set(thigh, 0, leg.side * (moving ? 0.02 : 0.09 * (1 - kneel)));
      leg.knee.rotation.x = knee;
    };
    if (moving) {
      set(left, s * 0.65 - 0.1, Math.max(0, -c) * 1.1 + 0.08);
      set(right, -s * 0.65 - 0.1, Math.max(0, c) * 1.1 + 0.08);
      rig.hips.position.y = HIP - 0.02 + Math.abs(c) * 0.035;
      rig.upper.rotation.set(0.12, s * 0.09, 0);
    } else {
      set(left, -0.36 * (1 - kneel) - 1.52 * kneel, 0.32 * (1 - kneel) + 1.52 * kneel);
      set(right, 0.3 * (1 - kneel) + 0.06 * kneel, 0.08 * (1 - kneel) + 1.56 * kneel);
      rig.hips.position.y = HIP - 0.012 - kneel * 0.245;
      rig.upper.rotation.set(0.07 - kneel * 0.03, 0, 0);
    }
  }

  // ---------- scenery ----------
  const smooth = (t) => t * t * (3 - 2 * t);
  const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  // Neighbouring pixels share the corners of the noise, so recent ones are kept.
  const recent = new Float64Array(4096).fill(NaN), values = new Float64Array(4096);
  function corner(x, y) {
    const slot = (x * 73 + y * 179) & 4095, key = x * 1e6 + y;
    if (recent[slot] !== key) {
      recent[slot] = key;
      values[slot] = hash(x, y);
    }
    return values[slot];
  }
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const nw = corner(ix, iy), sw = corner(ix, iy + 1);
    const a = nw + (corner(ix + 1, iy) - nw) * fx;
    const b = sw + (corner(ix + 1, iy + 1) - sw) * fx;
    return a + (b - a) * fy;
  }
  const fbm = (x, y) => noise(x, y) * 0.57 + noise(x * 2.1, y * 2.1) * 0.29 + noise(x * 4.3, y * 4.3) * 0.14;

  function triangles(points, colors) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }

  // Adds the reverse face of every triangle but keeps its normal, so thin
  // leaves and blades are lit the same from both sides.
  function bothSides(geo) {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const a = Array.from(geo.attributes[name].array), back = [];
      for (let i = 0; i < a.length; i += 9) back.push(...a.slice(i, i + 3), ...a.slice(i + 6, i + 9), ...a.slice(i + 3, i + 6));
      out.setAttribute(name, new THREE.Float32BufferAttribute(a.concat(back), 3));
    }
    return out;
  }

  // Small leaves scattered over a lumpy ball, lit as one rounded mass.
  function foliage(rnd, centre, radius, count, shades) {
    const pos = [], nor = [], col = [];
    for (let i = 0; i < count; i++) {
      const dir = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      const at = dir.clone().multiplyScalar(radius * (0.82 + rnd() * 0.3)).add(centre);
      const side = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(dir).normalize();
      const up = dir.clone().cross(side);
      const size = 0.055 + rnd() * 0.045;
      const tips = [
        at.clone().addScaledVector(up, size * 1.5), at.clone().addScaledVector(side, -size),
        at.clone().addScaledVector(up, -size), at.clone().addScaledVector(side, size),
      ];
      const shade = new THREE.Color(shades[Math.floor(rnd() * shades.length)]).multiplyScalar(0.75 + Math.max(0, dir.y) * 0.5);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(tips[k].x, tips[k].y, tips[k].z);
        nor.push(dir.x, dir.y, dir.z);
        col.push(shade.r, shade.g, shade.b);
      }
    }
    const g = triangles(pos, col);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return bothSides(g);
  }

  function broadleaf(seed) {
    const rnd = seeded(seed);
    const shades = [[0x274020, 0x334c25, 0x1d3319], [0x344220, 0x435027, 0x26331a], [0x1b3524, 0x25442c, 0x152b1d]][seed % 3];
    const trunk = merge([
      ...rod([0, 0, 0], [0.02, 0.62, 0], 0.12, 0.07, 0x4d3522),
      ...rod([0.01, 0.4, 0], [0.26, 0.82, 0.05], 0.05, 0.025, 0x4d3522),
      ...rod([0.01, 0.45, 0], [-0.22, 0.85, -0.1], 0.05, 0.025, 0x4d3522),
      ...[0, 2.1, 4.2].flatMap((a) => rod([Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [0, 0.16, 0], 0.025, 0.07, 0x4d3522)),
    ]);
    const parts = [];
    for (const [x, y, z, r] of [[0, 1.14, 0, 0.42], [0.34, 0.91, 0.08, 0.29], [-0.3, 0.95, -0.14, 0.3], [0.02, 0.92, 0.32, 0.27], [0.05, 1.45, -0.05, 0.26]]) {
      parts.push(part(new THREE.IcosahedronGeometry(r * 0.72, 1), [x, y, z], [0, 0, 0], [1, 1, 1], shades[2]));
      parts.push(part(foliage(rnd, V(x, y, z), r, Math.round(r * 330), shades)));
    }
    return { trunk, crown: merge(parts) };
  }

  function pine(seed) {
    const rnd = seeded(seed);
    const pos = [], col = [];
    const deep = new THREE.Color(0x0e1f15), tip = new THREE.Color([0x29452a, 0x324a26, 0x213d31][seed % 3]);
    const push = (p, c) => { pos.push(...p); col.push(c.r, c.g, c.b); };
    for (let tier = 0; tier < 7; tier++) {
      const y = 0.45 + tier * 0.2, r = 0.62 - tier * 0.072, fronds = 13 - tier;
      for (let i = 0; i < fronds; i++) {
        const a = ((i + rnd() * 0.5) / fronds) * Math.PI * 2 + tier * 0.7, w = 2.6 / fronds;
        const len = r * (0.85 + rnd() * 0.35);
        const at = (angle, radius, h) => [Math.cos(angle) * radius, h, Math.sin(angle) * radius];
        const top = [0, y + 0.27, 0], l = at(a - w, len * 0.72, y - 0.01), end = at(a, len, y - 0.1), rt = at(a + w, len * 0.72, y - 0.01);
        push(top, deep); push(end, tip); push(l, deep);
        push(top, deep); push(rt, deep); push(end, tip);
      }
    }
    const cone = part(new THREE.ConeGeometry(0.11, 0.34, 8), [0, 1.93, 0], [0, 0, 0], [1, 1, 1], tip.getHex());
    return {
      trunk: merge(rod([0, 0, 0], [0, 0.8, 0], 0.09, 0.05, 0x49301f)),
      crown: merge([part(triangles(pos, col)), cone]),
    };
  }

  // Dark slate: well below a tan man in brightness, and no moss to pass for a
  // green one.
  const SLATE = 0x4a505c;

  function rock(seed) {
    const rnd = seeded(seed * 97);
    const lump = (r, x, y, z) => {
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.attributes.position, v = V(), colors = [];
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const k = 0.72 + fbm(v.x * 4 + seed, v.y * 4 + v.z * 5) * 0.6;
        v.multiplyScalar(k);
        p.setXYZ(i, v.x, v.y, v.z);
        const c = new THREE.Color(SLATE).multiplyScalar(0.8 + noise(v.x * 14, v.z * 14 + v.y * 9) * 0.35);
        colors.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      return part(g, [x, y, z], [rnd() * 0.5, rnd() * 6, rnd() * 0.5], [1, 0.75, 1]);
    };
    return merge([lump(0.43, 0, 0.2, 0), lump(0.22, 0.3, 0.08, 0.25), lump(0.16, -0.33, 0.05, -0.22)]);
  }

  // Brown burlap, so that a tan man shows against it.
  const BURLAP = [0x6a4c30, 0x5e442c, 0x745636], TIE = 0x32261a;
  // Where the bags of one tile lie, each running along x: three courses of a
  // wall that runs across, and laid crosswise down one that runs north-south, so
  // that each bag shows.
  const BAGS = {
    across: [[-0.25, 0.08, 0], [0.25, 0.08, 0], [-0.19, 0.23, 0], [0.27, 0.23, 0], [0.02, 0.375, 0]],
    down: [[-0.07, 0.08, -0.34], [0.07, 0.08, 0], [-0.07, 0.08, 0.34], [0.04, 0.23, -0.17], [-0.04, 0.23, 0.17]],
  };

  // One tile of pinched burlap bags.
  function sandbags(seed, down) {
    const rnd = seeded(seed * 31);
    const bag = ([x, y, z]) => {
      const g = roundBox(0.43, 0.17, 0.31, 0.08);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const end = Math.pow(Math.abs(p.getX(i)) / 0.215, 4);
        p.setY(i, p.getY(i) * (1 - end * 0.45) - (p.getY(i) > 0 ? Math.cos(p.getX(i) * 9) * 0.008 : 0));
        p.setZ(i, p.getZ(i) * (1 - end * 0.3));
      }
      g.computeVertexNormals();
      const c = BURLAP[Math.floor(rnd() * BURLAP.length)];
      return [
        part(g, [x + (rnd() - 0.5) * 0.03, y, z + (rnd() - 0.5) * 0.04], [0, (rnd() - 0.5) * 0.14, 0], [1, 1, 1], c),
        box([0.018, 0.075, 0.2], 0.006, [x + 0.205, y, z], [0, 0, 0], TIE),
      ];
    };
    return merge(BAGS[down ? 'down' : 'across'].flatMap(bag));
  }

  // ---------- toy log buildings ----------
  const LOG = 0.105, COURSE = LOG * 1.8; // log radius, and height gained per course
  const BARK = [0x763c19, 0x83451e, 0x693515];

  // A cylinder shaded light on top and dark underneath, so it still reads as
  // round when it is only a few pixels thick.
  function roundLog(a, b, radius, color) {
    const [shape] = rod(a, b, radius, radius, color);
    const geo = shape.geo, normal = geo.attributes.normal, shade = [];
    for (let i = 0; i < normal.count; i++) {
      const k = 0.58 + 0.5 * Math.max(0, normal.getY(i)) + 0.12 * normal.getY(i);
      shade.push(k, k, k);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    return shape;
  }

  // One round toy log. Only its real ends show end grain, not the joins where it
  // is cut into pieces.
  function log(a, b, rnd, radius = LOG, ends = [true, true], bark = BARK[Math.floor(rnd() * BARK.length)]) {
    const dir = V(...b).sub(V(...a)).normalize();
    const cap = (at, sign, r, depth, color) =>
      rod(at, V(...at).addScaledVector(dir, sign * depth).toArray(), r, r, color);
    const grain = (at, sign) => [...cap(at, sign, radius * 0.8, 0.012, 0x945a2e), ...cap(at, sign, radius * 0.3, 0.018, 0x552c14)];
    return [roundLog(a, b, radius, bark), ...(ends[0] ? grain(a, -1) : []), ...(ends[1] ? grain(b, 1) : [])];
  }

  // A wall tile, stacked from the same logs as the buildings. Logs running
  // east-west sit half a course below those running north-south, so where they
  // cross, at corners and at the loose ends of a wall, they notch together.
  const WALL_COURSES = 4;

  function logWall(seed, west, east, north, south) {
    const rnd = seeded(seed * 53 + 3), parts = [];
    const alongZ = north || south, alongX = west || east || !alongZ;
    const poke = 0.15; // how far an end sticks out past the log it crosses
    const end = (joined, crossing) => (joined ? 0.54 : crossing ? poke : 0.48); // joined ones overlap the next tile
    // No end grain where a log carries on into the next tile.
    const lay = (a, b, open) => parts.push(...log(a, b, rnd, LOG, open));
    for (let k = 0; k < WALL_COURSES; k++) {
      const y = LOG + k * COURSE, high = y + COURSE / 2;
      if (alongX) lay([-end(west, alongZ), y, 0], [end(east, alongZ), y, 0], [!west, !east]);
      if (alongZ) lay([0, high, -end(north, alongX)], [0, high, end(south, alongX)], [!north, !south]);
      // A loose end is held by short logs notched across it.
      if (alongX && !alongZ) {
        for (const [joined, x] of [[west, -0.48 + poke], [east, 0.48 - poke]]) {
          if (!joined) lay([x, high, -0.2], [x, high, 0.2], [true, true]);
        }
      }
      if (alongZ && !alongX) {
        for (const [joined, z] of [[north, -0.48 + poke], [south, 0.48 - poke]]) {
          if (!joined) lay([-0.2, y, z], [0.2, y, z], [true, true]);
        }
      }
    }
    // Short logs notched across a straight run show it is stacked, even end on.
    if (alongX !== alongZ) {
      for (const at of [-0.25, 0.25]) {
        for (const k of [1, 3]) {
          const y = LOG + k * COURSE, high = y + COURSE / 2;
          if (alongZ) lay([-0.24, y, at], [0.24, y, at], [true, true]);
          else lay([at, high, -0.24], [at, high, 0.24], [true, true]);
        }
      }
    }
    // Half logs fill the gap under the courses that sit higher.
    if (alongZ) parts.push(...log([0, LOG / 2, -end(north, alongX)], [0, LOG / 2, end(south, alongX)], rnd, LOG / 2, [!north, !south]));
    return merge(parts);
  }

  // Toy log buildings, door to the south, centred on their footprint. Large and
  // small spans have their angled pieces in one solid colour each. `deep` is the
  // length in tiles, which the roof slats have to cover.
  const SMALL = {
    wall: 0.95, side: 0.8, eaveX: 1.12, rise: 0.66, steps: 6,
    door: -0.3, window: 0.42, glass: 0.38, angled: 0xd8321e, lit: 0xf05038, groove: 0x6a0e08,
  };
  const BUILDINGS = {
    cabin: { // 3x2 tiles, orange gables
      wall: 1.45, side: 1.3, eaveX: 1.62, rise: 0.94, steps: 8, deep: 2, slats: ['green', 'yellow'],
      door: -0.37, window: 0.7, glass: 0.56, angled: 0xf07c1c, lit: 0xffa040, groove: 0x8a3606,
    },
    hut: { ...SMALL, deep: 2, slats: ['green', 'yellow'] }, // 2x2 tiles, red gables
    barracks: { ...SMALL, deep: 4, slats: ['orange'] }, // 2x4 tiles
    // The backyard's doghouse, 3x3: boards instead of logs (`yardmodels.js`).
    doghouse: { boards: true, side: 1.2, deep: 3, slats: ['dog'], angled: 0x466a96 },
  };

  // Roof slats: two shades that alternate step by step, the lit lip and the shade
  // under the slat above. One colour to a roof. Orange slats are the longest, so
  // only a barracks takes them.
  const SLATS = {
    green: [0x2f9a45, 0x23853a, 0x6fd07a, 0x0c2812],
    yellow: [0xf6cc1c, 0xe4b60e, 0xfff07a, 0x6a5004],
    orange: [0xee7a18, 0xd9680a, 0xffac58, 0x4a2002],
    dog: [0x8a2c1c, 0x74241a, 0xa8442e, 0x4a120c],
  };
  // Which of its colours a building has depends on where it stands.
  const slatsAt = (i, colours) => colours[Math.floor(i / 11) % colours.length];

  // Logs to a wall: high enough that a soldier fits the doorway.
  const COURSES = 9;
  const TRIM = 0xc08c50, DOOR = 0x9a6a36, GLASS = 0x24343f;

  // Lays one course from `from` to `to`, leaving out the openings in it, each a
  // [centre, width] pair in order along the course.
  function course(from, to, openings, lay) {
    for (const [at, width] of openings) {
      lay(from, at - width / 2);
      from = at + width / 2;
    }
    lay(from, to);
  }

  // The ridge runs north-south, so the stepped gable pieces face the camera. A
  // building turned side on has `far` -1 or 1: the slope that then faces away.
  //
  // It is made of separate chunks, listed with where each one is, so that a blast
  // can take some out and throw them about.
  function chunksOf(spec, colour, far = 0) {
    if (spec.boards) return window.YardModels.doghouse();
    const rnd = seeded(977), chunks = [];
    const chunk = (kind, wallName, at, parts, more) => chunks.push({ kind, wall: wallName, at, parts, along: 'x', ...more });
    const { wall, side: sideX, door, window: pane, glass, angled, lit } = spec;
    const end = spec.deep / 2 - 0.2; // the front and back walls stand at -end and end
    const reach = end + 0.17; // side logs poke out far enough to seat in the gables
    const sidePanes = spec.deep > 2 ? [[-0.85, 0.5], [0.85, 0.5]] : [[0, 0.5]];
    // Lays a log along a wall, cut at each half tile so a blast can take part of it.
    const stretch = (wallName, from, to, y, line, level, radius = LOG) => {
      const alongX = wallName === 'front' || wallName === 'back';
      const half = alongX ? wall + 0.05 : spec.deep / 2;
      const cuts = [from];
      for (let c = 0.5 - half; c < to - 0.05; c += 0.5) if (c > from + 0.05) cuts.push(c);
      cuts.push(to);
      const bark = BARK[Math.floor(rnd() * BARK.length)];
      const point = (v) => (alongX ? [v, y, line] : [line, y, v]);
      for (let n = 1; n < cuts.length; n++) {
        const a = point(cuts[n - 1]), b = point(cuts[n]);
        chunk('log', wallName, point((cuts[n - 1] + cuts[n]) / 2),
          log(a, b, rnd, radius, [n === 1, n === cuts.length - 1], bark), { course: level, along: alongX ? 'x' : 'z' });
      }
    };
    for (let k = 0; k < COURSES; k++) {
      const y = LOG + k * COURSE, glazed = k >= 3 && k <= 5;
      const front = [];
      if (k < 7) front.push([door, 0.54]);
      if (glazed) front.push([pane, glass]);
      course(-wall, wall, front, (a, b) => stretch('front', a, b, y, end, k));
      stretch('back', -wall, wall, y, -end, k);
      for (const [name, x] of [['left', -sideX], ['right', sideX]]) {
        course(-reach, reach, glazed ? sidePanes : [], (a, b) => stretch(name, a, b, y + COURSE / 2, x, k));
      }
    }
    // Half logs under the side walls, which sit half a course up.
    for (const [name, x] of [['left', -sideX], ['right', sideX]]) stretch(name, -reach, reach, LOG / 2, x, 0, LOG / 2);

    const doorTall = 6 * COURSE + 2 * LOG;
    const parts = [];
    parts.push(box([0.52, doorTall, 0.05], 0.015, [door, doorTall / 2, end - 0.02], [0, 0, 0], DOOR));
    for (const x of [-0.087, 0.087]) {
      parts.push(box([0.018, doorTall - 0.04, 0.012], 0.004, [door + x, doorTall / 2, end + 0.008], [0, 0, 0], 0x4a2c12));
    }
    for (const x of [-0.29, 0.29]) {
      parts.push(box([0.06, doorTall, 0.16], 0.008, [door + x, doorTall / 2, end + 0.055], [0, 0, 0], TRIM));
    }
    parts.push(box([0.64, 0.06, 0.16], 0.008, [door, doorTall + 0.02, end + 0.055], [0, 0, 0], TRIM));
    parts.push(ball(0.04, [door + 0.17, doorTall * 0.46, end + 0.02], 0xd8b45a));
    chunk('door', 'front', [door, doorTall / 2, end], parts);

    // A window piece: pane, cross and frame. `set` places a box by how far it is
    // along the wall, up from the window's middle and out from the wall.
    const tall = 2 * COURSE + 2 * LOG, middle = 3 * COURSE + tall / 2;
    const glazing = (width, set) => {
      set(0, 0, -0.04, width, tall, 0.03, GLASS);
      set(0, 0, -0.01, 0.035, tall, 0.03, TRIM);
      set(0, 0, -0.01, width, 0.035, 0.03, TRIM);
      for (const s of [-1, 1]) {
        set(s * width / 2, 0, 0.055, 0.06, tall + 0.06, 0.16, TRIM);
        set(0, s * tall / 2, 0.055, width + 0.06, 0.06, 0.16, TRIM);
      }
    };
    const front = [];
    glazing(glass, (along, up, out, w, h, d, c) =>
      front.push(box([w, h, d], 0.008, [pane + along, middle + up, end + out], [0, 0, 0], c)));
    chunk('window', 'front', [pane, middle, end], front);
    for (const [z, width] of sidePanes) {
      for (const [name, side] of [['left', -1], ['right', 1]]) {
        const sidelight = [];
        glazing(width, (along, up, out, w, h, d, c) =>
          sidelight.push(box([d, h, w], 0.008, [side * (sideX + out), middle + up, z + along], [0, 0, 0], c)));
        chunk('window', name, [side * sideX, middle, z], sidelight, { along: 'z' });
      }
    }

    const eaveX = spec.eaveX, eaveY = COURSES * COURSE, ridgeY = eaveY + spec.rise;
    const steps = spec.steps, run = eaveX / steps, fall = spec.rise / steps;
    const [first, second, lip, shade] = SLATS[colour], shades = [first, second];

    // The roof steps down from the middle to the eaves on both sides. Each angled
    // piece is one triangle whose edges are a row of sloping steps, with upright
    // grooves and a nub at each end. A slat lies flat on each step, its upper end
    // tucked one thickness under the slat above: a shallower angle than the whole
    // roof, so every edge still shows as a stair. The slats reach out past the
    // angled pieces, front and back.
    const long = spec.deep + 0.1;
    const thick = 0.05, lap = 0.035, tilt = Math.atan2(fall - thick, run), length = run / Math.cos(tilt) + lap;
    // Each step runs from high[k], at its inner end, down to tops[k].
    const tops = Array.from({ length: steps }, (_, k) => ridgeY - fall * k), eave = tops[steps - 1];
    const high = tops.map((top) => top + fall - thick);
    const edge = tops.flatMap((top, k) => [[run * k, high[k]], [run * (k + 1), top]]);
    const profile = [
      [-eaveX, eaveY], ...edge.slice(1).reverse().map(([x, y]) => [-x, y]), ...edge, [eaveX, eaveY],
    ];
    const triangle = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [name, z] of [['back', -end - 0.06], ['front', end + 0.06]]) {
      const gable = [];
      gable.push(part(new THREE.ExtrudeGeometry(triangle, { depth: 0.2, bevelEnabled: false }),
        [0, 0, z - 0.1], [0, 0, 0], [1, 1, 1], angled));
      const trim = (w, h, x, y, color, turn = 0) => gable.push(box([w, h, 0.212], 0.004, [x, y, z], [0, 0, turn], color));
      for (let k = 0; k < steps; k++) {
        for (const side of k ? [-1, 1] : [1]) {
          trim(0.02, high[k] - eaveY - 0.02, side * run * k, (high[k] + eaveY) / 2, spec.groove);
        }
        for (const side of [-1, 1]) {
          trim(run / Math.cos(tilt) - 0.02, 0.025, side * (run * (k + 0.5) - 0.013 * Math.sin(tilt)),
            (high[k] + tops[k]) / 2 - 0.013 * Math.cos(tilt), lit, -side * tilt);
        }
      }
      for (const side of [-1, 1]) {
        trim(0.04, 0.05, side * (eaveX + 0.045), eave + 0.01, angled); // end nub that holds the last slat
      }
      chunk(angled === SMALL.angled ? 'gable-red' : 'gable-orange', 'gable', [0, eaveY + spec.rise / 3, z], gable, { side: name });
    }
    // Slats are drawn in sections, a tile long, so that part of a roof can go.
    // They overlap a hair, or the joins would show.
    const sections = spec.deep, piece = long / sections, overlap = 0.014;
    const middles = Array.from({ length: sections }, (_, s) => -long / 2 + piece * (s + 0.5));
    // Trims are a touch shorter than the slats, but still meet each other.
    const inset = piece + 0.004;
    for (const side of [-1, 1]) {
      for (let k = 0; k < steps; k++) {
        for (const z of middles) {
          const slat = [];
          // A point `along` the slat from its upper end and `up` from its underside.
          const at = (along, up) => [
            side * (run * k + along * Math.cos(tilt) + up * Math.sin(tilt)),
            high[k] - along * Math.sin(tilt) + up * Math.cos(tilt), z,
          ];
          // The far slope is in shade, so the ridge reads from the side.
          const tone = (color) => (side === far ? new THREE.Color(color).multiplyScalar(0.5).getHex() : color);
          // Flat-faced boxes: rounded ones shade their ends, which shows at every join.
          const strip = (w, h, deep, along, up, color) =>
            slat.push(part(new THREE.BoxGeometry(w, h, deep), at(along, up), [0, 0, -side * tilt], [1, 1, 1], tone(color)));
          strip(length, thick, piece + overlap, length / 2, thick / 2, shades[k % 2]);
          // A lit lip on the lower edge, and shade where the slat above laps over.
          strip(0.03, 0.014, inset, length - 0.018, thick + 0.002, lip);
          if (k) strip(0.035, 0.014, inset, lap + 0.018, thick + 0.002, shade);
          chunk(`slat-${colour}`, 'roof', at(length / 2, 0), slat, { along: 'z' });
        }
      }
    }
    for (const z of middles) { // where the top two meet
      chunk(`slat-${colour}`, 'roof', [0, ridgeY + fall, z],
        [part(new THREE.BoxGeometry(0.05, 0.03, inset), [0, ridgeY + fall + 0.008, z], [0, 0, 0], [1, 1, 1], far ? lip : shade)], { along: 'z' });
    }
    return chunks;
  }

  const noise3 = (x, y, z) => hash(Math.round(x * 97 + z * 13), Math.round(y * 89 + z * 41));

  // Whether a chunk has been destroyed. `blown` lists the wall sections blasted
  // away, as [x, z] points in the model's own frame.
  function isGone(chunk, blown) {
    if (!blown.length) return false;
    const [x, y, z] = chunk.at;
    if (chunk.wall === 'roof') return blown.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 0.75);
    const alongX = chunk.along === 'x';
    // Blown sections of the same wall, and how far along it they are.
    const offsets = blown.filter(([bx, bz]) => Math.abs(alongX ? bz - z : bx - x) < 0.36)
      .map(([bx, bz]) => Math.abs(alongX ? bx - x : bz - z));
    if (chunk.wall === 'gable') return offsets.length >= 3; // half the wall under it
    const d = Math.min(...offsets);
    if (chunk.course === undefined) return d <= 0.45; // doors and windows
    // A wide hole brings down the top logs too; its edges are left ragged.
    if (d <= 0.3) return chunk.course <= 6 || offsets.filter((o) => o <= 0.8).length >= 3;
    return d <= 0.8 && chunk.course <= 3 && noise3(x, y, z) < 0.5;
  }

  // The floor, and logs that have tumbled in, seen through any holes.
  function insides(spec, blown) {
    const end = spec.deep / 2 - 0.2, parts = [];
    parts.push(box([spec.side * 2 - 0.1, 0.03, end * 2 - 0.1], 0.01, [0, 0.016, 0], [0, 0, 0], 0x3a2616));
    if (spec.boards) return blown.length ? [...parts, ...window.YardModels.kennel()] : parts;
    for (const [bx, bz] of blown) {
      const rnd = seeded(Math.round(bx * 100 + bz * 977 + 5000));
      for (let n = 0; n < 2; n++) {
        // Somewhere between the hole and the middle of the floor.
        const inward = 0.25 + rnd() * 0.5, turn = rnd() * Math.PI;
        const onFront = Math.abs(Math.abs(bz) - end) < 0.1;
        const x = onFront ? bx + (rnd() - 0.5) * 0.4 : bx - Math.sign(bx) * inward;
        const z = onFront ? bz - Math.sign(bz) * inward : bz + (rnd() - 0.5) * 0.4;
        const dx = Math.cos(turn) * 0.22, dz = Math.sin(turn) * 0.22, y = LOG + rnd() * 0.1;
        parts.push(...log([x - dx, y, z - dz], [x + dx, y, z + dz], rnd));
      }
    }
    return parts;
  }

  // What stands at cell i, and how its own frame maps onto the ground. Side on,
  // the long wall faces south and the door east or west.
  function describe(type, i, slats) {
    const base = type.replace('_side', ''), spec = BUILDINGS[base];
    const colour = spec.slats.includes(slats) ? slats : slatsAt(i, spec.slats);
    const turn = base === type ? 0 : i % 2 ? 1 : -1;
    const [w, d] = window.Sim.FOOTPRINT[type];
    const cx = (i % W) + w / 2, cz = Math.floor(i / W) + d / 2, cos = turn ? 0 : 1, sin = turn;
    return {
      spec, colour, turn, key: `${base}/${colour}/${turn}`,
      local: ([x, z]) => [(x - cx) * cos - (z - cz) * sin, (x - cx) * sin + (z - cz) * cos],
      world: (x, z) => [cx + x * cos + z * sin, cz - x * sin + z * cos],
    };
  }

  const chunksFor = (house) => cached(`chunks/${house.key}`, () => chunksOf(house.spec, house.colour, house.turn));

  // The pieces of a building still standing after the sections in `blown`, given
  // as [x, z] on the map.
  function wreck(type, i, blown = []) {
    const house = describe(type, i), local = blown.map(house.local);
    return chunksFor(house).flatMap((chunk, id) => {
      if (isGone(chunk, local)) return [];
      const [x, z] = house.world(chunk.at[0], chunk.at[2]);
      const yaw = (house.turn * Math.PI) / 2 + (chunk.along === 'z' ? Math.PI / 2 : 0);
      return [{ id, kind: chunk.kind, x, y: chunk.at[1], z, yaw }];
    });
  }

  // The pieces that a smaller bit of scenery flies apart into.
  function shards(type, i, props) {
    const x = (i % W) + 0.5, z = Math.floor(i / W) + 0.5, rnd = seeded(i * 13 + 5);
    const piece = (kind, dx, y, dz, yaw = rnd() * Math.PI) => ({ kind, x: x + dx, y, z: z + dz, yaw });
    const scatter = (kind, count, reach, low, high) => Array.from({ length: count }, () =>
      piece(kind, (rnd() - 0.5) * reach, low + rnd() * (high - low), (rnd() - 0.5) * reach));
    if (window.YardModels && window.YardModels.PROPS[type]) return window.YardModels.shards(type, i, rnd);
    if (type === 'tree') {
      const pine = modelOf('tree', i) % 2;
      return [...[0.2, 0.45, 0.7].map((y) => piece('trunk', 0, y, 0)),
        ...scatter(pine ? 'needles' : 'leaves', 14, 0.8, 0.7, 1.8)];
    }
    if (type === 'rock') return scatter('rock', 7, 0.6, 0.1, 0.45);
    if (type === 'bridge') {
      return [-0.375, -0.125, 0.125, 0.375].flatMap((dx) => [-0.25, 0.25].map((dz) => piece('log', dx, 0.1, dz, Math.PI / 2)));
    }
    const west = i % W > 0 && props[i - 1] === type, east = i % W < W - 1 && props[i + 1] === type;
    const north = props[i - W] === type, south = props[i + W] === type;
    if (type === 'bag') {
      const down = (north || south) && !(west || east);
      return BAGS[down ? 'down' : 'across'].map(([x, y, z]) => piece('bag', x, y, z, 0));
    }
    const alongZ = north || south, alongX = west || east || !alongZ, parts = [];
    for (let k = 0; k < WALL_COURSES; k += 1) {
      for (const half of [-0.25, 0.25]) {
        if (alongX) parts.push(piece('log', half, LOG + k * COURSE, 0, 0));
        if (alongZ) parts.push(piece('log', 0, LOG + (k + 0.5) * COURSE, half, Math.PI / 2));
      }
    }
    return parts;
  }

  // A single loose piece, centred, with any length running east-west.
  function debrisParts(kind) {
    const rnd = seeded(kind.length * 71 + 3);
    if (window.YardModels && window.YardModels.DEBRIS[kind]) return window.YardModels.DEBRIS[kind]();
    if (kind === 'log') return log([-0.24, 0, 0], [0.24, 0, 0], rnd);
    if (kind.startsWith('slat-')) {
      const [first, , lip] = SLATS[kind.slice(5)];
      return [box([0.9, 0.06, 0.26], 0.012, [0, 0, 0], [0, 0, 0], first),
        box([0.9, 0.018, 0.05], 0.004, [0, 0.034, 0.1], [0, 0, 0], lip)];
    }
    if (kind.startsWith('gable-')) {
      const colour = { 'gable-red': SMALL, 'gable-dog': BUILDINGS.doghouse }[kind]?.angled || BUILDINGS.cabin.angled;
      const shape = new THREE.Shape([[-0.65, 0], [0.65, 0], [0.1, 0.45], [-0.1, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)));
      return [part(new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false }), [0, -0.09, 0.22], [-Math.PI / 2, 0, 0], [1, 1, 1], colour),
        ...[-0.3, 0, 0.3].map((x) => box([0.025, 0.012, 0.22], 0.004, [x, 0.092, 0.11], [0, 0, 0], 0x5a1c06))];
    }
    if (kind === 'door') {
      return [box([0.95, 0.07, 0.5], 0.015, [0, 0, 0], [0, 0, 0], DOOR),
        ...[-0.085, 0.085].map((z) => box([0.9, 0.012, 0.02], 0.004, [0, 0.04, z], [0, 0, 0], 0x4a2c12)),
        ball(0.045, [0.05, 0.05, 0.17], 0xd8b45a)];
    }
    if (kind === 'window') {
      return [box([0.5, 0.03, 0.42], 0.008, [0, 0, 0], [0, 0, 0], GLASS),
        ...[-0.25, 0, 0.25].map((x) => box([0.06, 0.07, 0.46], 0.008, [x, 0, 0], [0, 0, 0], TRIM)),
        ...[-0.21, 0.21].map((z) => box([0.56, 0.07, 0.06], 0.008, [0, 0, z], [0, 0, 0], TRIM))];
    }
    if (kind === 'bag') return [box([0.42, 0.18, 0.31], 0.085, [0, 0, 0], [0, 0, 0], BURLAP[0]), box([0.02, 0.08, 0.2], 0.006, [0.2, 0, 0], [0, 0, 0], TIE)];
    if (kind === 'trunk') return [...rod([-0.2, 0, 0], [0.2, 0, 0], 0.08, 0.065, 0x49301f), ...rod([-0.21, 0, 0], [-0.2, 0, 0], 0.06, 0.06, 0xa87c4c)];
    const lumps = kind === 'rock' ? 1 : 7, parts = [];
    for (let n = 0; n < lumps; n++) {
      const colour = kind === 'rock' ? SLATE : (kind === 'needles' ? [0x1c3624, 0x29452a] : [0x3a5a2a, 0x4d6c32])[n % 2];
      const geo = new THREE.IcosahedronGeometry(kind === 'rock' ? 0.17 : 0.085, 0);
      const spot = kind === 'rock' ? [0, 0, 0] : [(rnd() - 0.5) * 0.32, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.3];
      parts.push(part(geo, spot, [rnd() * 3, rnd() * 3, rnd() * 3], [1.2, 0.8, 1], colour));
    }
    return parts;
  }

  function debris(kind) {
    const mesh = new THREE.Mesh(cached(`debris/${kind}`, () => merge(debrisParts(kind))), kind === 'rock' ? rocky : solid);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const leafy = new THREE.MeshLambertMaterial({ vertexColors: true });
  const needles = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const rocky = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  // Which of `count` models stands on tile i. Spaced by the golden ratio, so that
  // neighbours never match: a die seeded from the tile begins nearly alike on
  // the next one.
  const spaced = (i, count) => Math.floor(((i * 0.6180339887) % 1) * count);

  // The model that stands on tile i.
  function modelOf(type, i) {
    // A wood keeps to one kind, broadleaf or pine, as this throw has it (and
    // `shards`), with three of that kind taking turns.
    if (type === 'tree') return (Math.floor(seeded(i * 31 + 7)() * 6) % 2) + 2 * spaced(i, 3);
    if (type === 'rock') return spaced(i, 4);
    if (type === 'log') return i % 5;
    return spaced(i, window.YardModels?.PROPS[type] ? 6 : 3);
  }

  // A tree or rock is also turned and sized, in one of a few ways: [turn, size].
  const POSES = [[0.4, 1], [2.1, 0.86], [3.7, 1.14], [5.3, 0.93]];
  const poseOf = (i) => Math.floor(((i * 0.7548776662) % 1) * POSES.length);

  // Names how tile i's piece looks, its neighbours aside: tiles with the same
  // name share one picture. Every building is its own.
  function look(type, i) {
    if (BUILDINGS[type.replace('_side', '')]) return `${type}/${i}`;
    return `${type}/${modelOf(type, i)}/${type === 'tree' || type === 'rock' ? poseOf(i) : ''}`;
  }

  function prop(type, i, props, slats, blown = []) {
    const group = new THREE.Group();
    const add = (geo, material) => {
      const m = new THREE.Mesh(geo, material);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    };
    const x = i % W, z = Math.floor(i / W);
    const joined = (kind) => [
      x > 0 && props[i - 1] === kind, x < W - 1 && props[i + 1] === kind,
      props[i - W] === kind, props[i + W] === kind,
    ];
    if (type === 'tree') {
      const variant = modelOf(type, i), [turn, size] = POSES[poseOf(i)];
      const tree = cached(`tree${variant}`, () => (variant % 2 ? pine(variant + 11) : broadleaf(variant + 3)));
      add(tree.trunk, solid);
      add(tree.crown, variant % 2 ? needles : leafy);
      group.rotation.y = turn;
      group.scale.setScalar(size);
    } else if (type === 'rock') {
      const variant = modelOf(type, i);
      add(cached(`rock${variant}`, () => rock(variant + 1)), rocky);
      group.rotation.y = POSES[poseOf(i)][0];
    } else if (type === 'log') {
      const [west, east, north, south] = joined('log'), variant = modelOf(type, i);
      add(cached(`log${variant}${west}${east}${north}${south}`, () => logWall(variant, west, east, north, south)), solid);
    } else if (BUILDINGS[type.replace('_side', '')]) {
      const house = describe(type, i, slats), local = blown.map(house.local);
      add(cached(`${house.key}/${local.map((p) => p.map((v) => v.toFixed(2))).join(';')}`, () => {
        const standing = chunksFor(house).filter((chunk) => !isGone(chunk, local)).flatMap((chunk) => chunk.parts);
        return merge([...standing, ...insides(house.spec, local)]);
      }), solid);
      group.rotation.y = (house.turn * Math.PI) / 2;
    } else if (window.YardModels && window.YardModels.PROPS[type]) {
      // The variants' own seeds are far apart, since small ones begin alike.
      const variant = modelOf(type, i), sides = type === 'fence' ? joined('fence') : [];
      add(cached(`${type}${variant}${sides}`, () => merge(window.YardModels.PROPS[type](seeded((variant + 1) * 2654435761), sides))), solid);
      const [w, d] = window.Sim.FOOTPRINT[type] || [1, 1];
      if (type === 'brick') {
        const [west, east, north, south] = joined('brick');
        if ((north || south) && !(west || east)) group.rotation.y = Math.PI / 2;
      }
      group.position.set(x + w / 2, 0, z + d / 2);
      return group;
    } else {
      const variant = modelOf('bag', i);
      const [west, east, north, south] = joined('bag');
      const down = (north || south) && !(west || east);
      add(cached(`bag${variant}${down}`, () => sandbags(variant + 1, down)), solid);
    }
    group.position.set(x + 0.5, 0, z + 0.5);
    return group;
  }

  // ---------- terrain ----------
  // `yard` is the backyard's layout (`Yard.layout`), or nothing for the open field.
  // Returns the scenery to draw and `paint`, which colours the soil under a
  // stretch of it, given in tiles, ahead of that stretch being drawn.
  function ground(terrain, yard) {
    const S = 16, width = W * S, height = H * S; // Coarse texels keep the ground gritty.
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const type = (x, z) => {
      x = Math.min(W - 1, Math.max(0, x));
      z = Math.min(H - 1, Math.max(0, z));
      return terrain[z * W + x] === BRIDGE ? WATER : terrain[z * W + x];
    };
    const weight = (wx, wz, kind) => {
      const x = Math.floor(wx - 0.5), z = Math.floor(wz - 0.5), fx = wx - 0.5 - x, fz = wz - 0.5 - z;
      const at = (dx, dz) => (type(x + dx, z + dz) === kind ? 1 : 0);
      return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz;
    };
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const step = (a, b, v) => smooth(Math.min(1, Math.max(0, (v - a) / (b - a))));

    const group = new THREE.Group();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;

    function paint(west, north, east, south) {
      paved.yard = yard;
      // A couple of texels over, so that none at the edge is left bare.
      const left = Math.max(0, Math.floor(west * S) - 2), right = Math.min(width, Math.ceil(east * S) + 2);
      const top = Math.max(0, Math.floor(north * S) - 2), bottom = Math.min(height, Math.ceil(south * S) + 2);
      const image = ctx.createImageData(right - left, bottom - top);
      for (let py = top; py < bottom; py++) {
        for (let px = left; px < right; px++) {
          const x = px / S, z = py / S;
          const wx = x + (fbm(x * 1.3 + 9, z * 1.3) - 0.5) * 1.0, wz = z + (fbm(x * 1.3, z * 1.3 + 17) - 0.5) * 1.0;
          const patch = fbm(x * 0.33, z * 0.33), grain = noise(px * 0.45, py * 0.45), fine = hash(px, py);
          let c;
          if (yard) {
            // A mown lawn, striped where the mower went up and down. Kept dark and
            // cool, so that the bright green plastic stands off it.
            c = mix([40, 60, 38], [52, 68, 40], step(0.35, 0.68, patch));
            if (Math.floor((x + (fbm(x * 0.5, z * 0.5) - 0.5) * 0.3) / 2) % 2) c = mix(c, [64, 80, 48], 0.4);
            c = mix(c, [34, 56, 36], step(0.6, 0.72, fbm(x * 0.9 + 31, z * 0.9)));
          } else {
            c = mix([50, 66, 38], [70, 74, 45], step(0.3, 0.72, patch));
            c = mix(c, [36, 54, 32], step(0.52, 0.72, fbm(x * 0.8 + 31, z * 0.8)));
            const mud = step(0.6, 0.72, fbm(x * 0.45 + 57, z * 0.45 + 11));
            c = mix(c, [72, 60, 44], mud * 0.85);
          }
          const bare = step(0.3, 0.62, weight(wx, wz, DIRT) + (grain - 0.5) * 0.35);
          if (bare) {
            let dirt = mix([72, 58, 43], [98, 82, 60], patch);
            if (noise(px * 0.19, py * 0.19) > 0.72) dirt = mix(dirt, [50, 42, 32], 0.7);
            // Pale gravel washes.
            const gravel = step(0.56, 0.7, fbm(x * 0.6 + 3, z * 0.6 + 41)) * step(0.42, 0.6, noise(px * 0.3, py * 0.3));
            dirt = mix(dirt, [118, 110, 94], gravel * (yard ? 0.25 : 0.45));
            c = mix(c, dirt, bare);
          }
          const water = yard ? 0 : weight(x + (wx - x) * 0.6, z + (wz - z) * 0.6, WATER);
          c = mix(c, [50, 41, 29], step(0.24, 0.45, water));
          const depth = step(0.47, 0.54, water);
          c = mix(c, mix([40, 68, 76], [18, 36, 58], step(0.55, 0.95, water)), depth);
          if (water > 0.49 && water < 0.56 && noise(px * 0.16, py * 0.16) > 0.6) c = mix(c, [92, 104, 98], 0.5);
          let shade = 0.76 + grain * 0.34 + (fine - 0.5) * (depth ? 0.14 : 0.5);
          if (yard) [c, shade] = paved(x, z, px, py, c, shade);
          const i = ((py - top) * (right - left) + px - left) * 4;
          for (let k = 0; k < 3; k++) image.data[i + k] = c[k] * shade;
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, left, top);
      map.needsUpdate = true;
    }

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    floor.receiveShadow = true;
    group.add(floor, ...clutter(terrain, yard));
    if (yard?.hose) group.add(window.YardModels.lying(yard));
    return { group, paint };
  }

  // The parts of a yard with hard edges: the sandbox, the patio and the pool.
  // Returns the colour and how much it is shaded.
  function paved(x, z, px, py, colour, shade) {
    const { yard } = paved;
    const inRect = (r) => r && x >= r.x && z >= r.z && x < r.x + r.w && z < r.z + r.d;
    if (inRect(yard.sandbox)) {
      // Damp, raked sand, kept darker than a tan man so that he shows on it.
      const ripple = Math.sin((x * 3 + fbm(x, z) * 5) * 2.2);
      return [ripple > 0.5 ? [120, 102, 70] : [106, 90, 62], 0.84 + noise(px * 0.6, py * 0.6) * 0.3];
    }
    if (inRect(yard.patio)) {
      // Square flags, each a shade of its own, laid with offset joints.
      const row = Math.floor((z - yard.patio.z) / 1.5), at = x - yard.patio.x + (row % 2) * 0.75;
      const grout = at % 1.5 < 0.07 || (z - yard.patio.z) % 1.5 < 0.09;
      const tone = hash(Math.floor(at / 1.5) + 3, row + 7);
      return [grout ? [52, 48, 40] : [94 + tone * 16, 92 + tone * 13, 82 + tone * 8], 0.86 + noise(px * 0.35, py * 0.35) * 0.26];
    }
    const { pool } = yard;
    const out = pool ? Math.hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz) : 2;
    if (out < 1) {
      // A plastic pool: flat blue floor, deeper toward the middle, with glints.
      const glint = Math.abs(noise(x * 2.4, z * 2.4) - 0.5) < 0.04;
      const water = out > 0.78 ? [74, 118, 142] : [52, 96, 128];
      return [glint ? [128, 166, 176] : water, 0.96 + noise(px * 0.2, py * 0.2) * 0.08];
    }
    return [colour, shade];
  }

  // One section of bridge, built of the same toy logs: a deck of them laid across
  // the way, and rails notched into short posts along the open sides. Each flag
  // says whether another section joins on that side. Centred on its cell.
  function bridge(north, south, west, east) {
    const rnd = seeded(555), parts = [];
    const RAIL = 0.068, DECK = 0.05;
    const reach = (joined) => (joined ? 0.54 : 0.5); // joined logs overlap the next tile
    for (let k = 0; k < 4; k++) {
      const x = -0.375 + k * 0.25;
      parts.push(...log([x, DECK, -reach(north)], [x, DECK, reach(south)], rnd, LOG, [!north, !south], BARK[k % BARK.length]));
    }
    for (const [joined, line] of [[north, -0.41], [south, 0.41]]) {
      if (joined) continue;
      for (const y of [0.18, 0.3, 0.42]) parts.push(...log([-0.32, y, line - 0.13], [-0.32, y, line + 0.13], rnd, RAIL));
      parts.push(...log([-reach(west), 0.36, line], [reach(east), 0.36, line], rnd, RAIL, [!west, !east]));
    }
    const mesh = new THREE.Mesh(merge(parts), solid);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // Grass tufts, pebbles and wildflowers. A yard's lawn is mown short, with daisies.
  function clutter(terrain, yard) {
    const rnd = seeded(4242);
    const pos = [], col = [];
    for (let b = 0; b < 7; b++) {
      const a = (b / 7) * Math.PI * 2, r = 0.02 + rnd() * 0.05, h = 0.07 + rnd() * 0.08, lean = 0.07;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x - 0.016, 0, z, x + 0.016, 0, z, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
      col.push(0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 1.35, 1.35, 1.35);
    }
    const blades = triangles(pos, col);
    for (let i = 0; i < blades.attributes.normal.count; i++) blades.attributes.normal.setXYZ(i, 0, 1, 0);
    const tuft = bothSides(blades);

    // The counts below are for a 44×32 map, which had about 120 tiles of dirt; a
    // bigger one is strewn to match. A road grows less than its map does, so
    // what lies on dirt goes by the tiles of it.
    const spread = (W * H) / (44 * 32);
    const scatter = (geo, material, count, kind, colors, y, size) => {
      // With none of that ground there is nowhere to put any.
      const tiles = terrain.filter((t) => t === kind).length;
      count = tiles && Math.round(count * (kind === DIRT ? tiles / 120 : spread));
      const mesh = new THREE.InstancedMesh(geo, material, count);
      const dummy = new THREE.Object3D(), color = new THREE.Color();
      for (let i = 0; i < count; ) {
        const x = rnd() * W, z = rnd() * H;
        if (terrain[Math.floor(z) * W + Math.floor(x)] !== kind) continue;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rnd() * 6.3, 0);
        dummy.scale.setScalar(size * (0.6 + rnd() * 0.8));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, color.set(colors[Math.floor(rnd() * colors.length)]));
        i++;
      }
      mesh.receiveShadow = true;
      return mesh;
    };
    const grassy = new THREE.MeshLambertMaterial({ vertexColors: true });
    const stony = new THREE.MeshLambertMaterial({ flatShading: true });
    const pebble = new THREE.IcosahedronGeometry(0.045, 0);
    if (yard) {
      return [
        scatter(tuft, grassy, 4200, GRASS, [0x3c5628, 0x485e2e, 0x324a24, 0x4e5a30], 0, 0.7),
        scatter(pebble, stony, 110, GRASS, [0x8c8a78, 0x8c8a78, 0x94742c], 0.05, 1), // daisies
        scatter(pebble, stony, 500, DIRT, [0x6e6558, 0x4d463c, 0x7a6a52], 0.012, 1),
      ];
    }
    return [
      scatter(tuft, grassy, 3200, GRASS, [0x42562a, 0x54602f, 0x334522, 0x626238], 0, 1),
      scatter(pebble, stony, 800, DIRT, [0x6e6558, 0x4d463c, 0x8a8272], 0.012, 1),
    ];
  }

  window.Models = { soldier, pose, prop, look, ground, bridge, wreck, shards, debris, forget, kit: { part, merge, box, ball, rod, lathe, roundBox, foliage, solid } };
})();
