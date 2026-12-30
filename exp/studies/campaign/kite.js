// Study only, for docs/campaign-plan.md: not shipped and not loaded by the game.
// Mission 1's new pieces: the broken kite, its string, and a fence post at life
// size, which stands among the men as a giant tree does.
(function () {
  const { slab, shape, rod, placed, PI } = window.Study;
  // Deep colours, well below the brightness of either army's plastic.
  const RED = 0x7a2418, OCHRE = 0x6e5414, STICK = 0x6a4624, STRING = 0x9a9484, WOOD = 0x4e4032, END = 0x625240, GRAIN = 0x34291f;

  // A flat piece of kite paper, its corners given on the ground plane.
  function paper(corners, color, lift = 0.05) {
    const outline = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, z)));
    const geo = new THREE.ExtrudeGeometry(outline, { depth: 0.04, bevelEnabled: false });
    return shape(geo, [0, lift, 0], [PI / 2, 0, 0], undefined, color);
  }
  const stick = (a, b) => rod(a, b, 0.07, 0.07, STICK);

  // The top half, snapped off and leaning on a splinter of its own spar: cover to
  // shoot over. Its quarters are coloured as the kite in the intro.
  function kiteUp() {
    const half = [
      paper([[0, -2.5], [-2, 0], [-1.1, -0.25], [-0.5, 0.15], [0, -0.1]], RED),
      paper([[0, -2.5], [2, 0], [1.3, 0.1], [0.6, -0.3], [0, -0.1]], OCHRE),
      ...stick([0, 0.08, -2.5], [0, 0.08, 0.6]), ...stick([-2, 0.08, -0.05], [2, 0.08, -0.05]),
    ];
    return [...placed(half, [0, 0.05, 0.9], [0.5, 0.18, 0]), ...stick([-0.7, 0, -1], [-0.3, 0.95, -0.4])];
  }

  // The torn bottom half, flat on the grass just below, knocked askew.
  function kiteDown() {
    const half = [
      paper([[-1.8, -1.1], [-0.9, -0.85], [-0.4, -1.25], [0, -0.9], [0, 1.6]], OCHRE),
      paper([[0, -0.9], [0.7, -0.75], [1.1, -1.2], [1.8, -1.05], [0, 1.6]], RED),
      ...stick([0, 0.09, -1.3], [0, 0.09, 1.6]), ...stick([-1.8, 0.09, -1.1], [-0.4, 0.3, -1.3]),
    ];
    return placed(half, [0, 0, -0.2], [0, 0.3, 0]);
  }

  // Rags for the tail's ties, each a face and an underside, none near either
  // army's plastic.
  const CLOTH = [[0x7a2418, 0x4c160e], [0x6e5414, 0x46340c], [0x2e4a66, 0x1c2e40], [0x5a2a36, 0x38181f]];

  // One end of a tie: a strip running out from the knot toward `heading`,
  // wandering and twisting as it fell, with a swallowtail snipped in its end.
  function rag(rnd, [face, back], heading, long) {
    const parts = [], steps = 7, wide = 0.24 + rnd() * 0.12;
    const bend = (rnd() - 0.5) * 0.6, phase = rnd() * 6, twist = 0.5 + rnd() * 1.3;
    let x = 0, z = 0, a = heading, last = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, turn = Math.cos(phase + t * twist * PI);
      // It shows thin where it is turning over.
      const half = wide * (0.55 + 0.6 * t) * (0.3 + 0.7 * Math.abs(turn));
      const edge = [[x - Math.sin(a) * half, z + Math.cos(a) * half], [x + Math.sin(a) * half, z - Math.cos(a) * half]];
      if (last) {
        const notch = k < steps ? [] : [[x - Math.cos(a) * long / steps, z - Math.sin(a) * long / steps]];
        parts.push(paper([last[0], edge[0], ...notch, edge[1], last[1]], turn > 0 ? face : back, 0.07 + t * 0.03));
      }
      last = edge;
      a += bend * (0.2 + rnd());
      x += (Math.cos(a) * long) / steps;
      z += (Math.sin(a) * long) / steps;
    }
    return parts;
  }

  // The knot: cloth wound round the string, a loop pulled out of it and a lump
  // on top.
  function knot(rnd, [face, back]) {
    const a = rnd() * PI * 2;
    return [
      shape(new THREE.SphereGeometry(0.25, 10, 8), [0, 0.15, 0], [0, a, 0], [1.3, 0.7, 0.85], face),
      shape(new THREE.TorusGeometry(0.19, 0.07, 8, 16), [Math.cos(a) * 0.24, 0.12, Math.sin(a) * 0.24], [PI / 2 - 0.3, 0, a], [1.25, 0.75, 1], back),
      shape(new THREE.SphereGeometry(0.12, 8, 6), [-Math.cos(a) * 0.07, 0.3, -Math.sin(a) * 0.07], [0, 0, 0], [1, 0.8, 1], face),
    ];
  }

  // The string lying where it fell: a line wandering through `points` ([x, z]),
  // looped on itself here and there, with a rag knotted on every so often, its
  // ends each lying their own way. It lies flat, so it is drawn with the ground.
  function stringLine(points) {
    const rnd = window.Sim.seeded(31);
    const path = [];
    points.forEach(([x, z], k) => {
      path.push([x, z]);
      if (k === points.length - 1) return;
      const dx = points[k + 1][0] - x, dz = points[k + 1][1] - z, long = Math.hypot(dx, dz) || 1;
      const ux = dx / long, uz = dz / long;
      const at = (t, off) => [x + dx * t - uz * off, z + dz * t + ux * off];
      path.push(at(0.3, (rnd() - 0.5) * 1.5));
      if (k === 2 || k === 6) { // a loop
        const [px, pz] = at(0.5, 0);
        for (let n = 1; n < 6; n++) {
          const a = (n / 6) * PI * 2, out = 1 - Math.cos(a), on = Math.sin(a);
          path.push([px + ux * on - uz * out, pz + uz * on + ux * out]);
        }
      }
      path.push(at(0.7, (rnd() - 0.5) * 1.5));
    });
    const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0.05, z)));
    const parts = [shape(new THREE.TubeGeometry(curve, path.length * 24, 0.045, 6), [0, 0, 0], undefined, undefined, STRING)];
    const length = curve.getLength();
    for (let s = 2 + rnd() * 3; s < length - 1; s += 4.5 + rnd() * 5) {
      const at = curve.getPointAt(s / length), colours = CLOTH[Math.floor(rnd() * CLOTH.length)];
      const first = rnd() * PI * 2;
      const tie = [...rag(rnd, colours, first, 0.9 + rnd() * 1.1), ...rag(rnd, colours, first + 1.5 + rnd() * 3.3, 0.7 + rnd() * 1.2),
        ...knot(rnd, colours)];
      parts.push(...placed(tie, [at.x, 0, at.z]));
    }
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts), window.Models.kit.solid);
    mesh.receiveShadow = true;
    return mesh;
  }
  window.Study.stringLine = stringLine;

  // ---------- the kite over the dog house ----------
  // The tan army's den: the kite thrown over the roof, its spine snapped at the
  // front of the ridge, one half hanging to the ground beside the door as a tent
  // flap and torn paper over the doorway. About the dog house's middle.
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
  const unit = (a) => a.map((v) => v / Math.hypot(...a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const toward = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // Triangles gathered by colour and seen from either side, made into parts.
  // `normals` smooths the shading across a curved sheet.
  function paint() {
    const groups = new Map();
    return {
      tri(color, a, b, c, normals) {
        if (!groups.has(color)) groups.set(color, { points: [], normals: [] });
        const g = groups.get(color), flat = normals ? null : unit(cross(sub(b, a), sub(c, a)));
        const [na, nb, nc] = normals || [flat, flat, flat], back = (n) => n.map((v) => -v);
        g.points.push(...a, ...b, ...c, ...a, ...c, ...b);
        g.normals.push(...na, ...nb, ...nc, ...back(na), ...back(nc), ...back(nb));
      },
      parts: () => [...groups].map(([color, g]) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(g.points, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.normals, 3));
        return shape(geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], color);
      }),
    };
  }

  // Kite paper between three points [x, y, z]: sagging by `sag` in the middle,
  // with a few soft folds running down from the first point, hemmed round the
  // `hems` sides (0 opposite a, 1 opposite b, 2 opposite c) and coloured by
  // `colour(point, fallback)`, which gives null where it is torn away.
  function sheet(into, a, b, c, [face, shade, hem], { sag = 0, seed = 1, hems = [], colour = (p, was) => was } = {}) {
    const { noise } = window.Study, N = 80;
    const edge = [sub(c, b), sub(a, c), sub(b, a)].map((v) => Math.hypot(...v));
    const area = Math.hypot(...cross(sub(b, a), sub(c, a)));
    const high = edge.map((long) => area / long); // each corner's height above its side
    const grid = [];
    for (let i = 0; i <= N; i++) {
      grid.push([]);
      for (let j = 0; i + j <= N; j++) {
        const u = i / N, v = j / N, w = 1 - u - v, p = a.map((k, n) => k * w + b[n] * u + c[n] * v);
        const fold = Math.cos((Math.atan2(v, u + 1e-6) * 2 + seed) * PI * 2);
        const lift = (noise(p[0] * 0.3 + seed, p[2] * 0.3 + p[1] * 0.25) - 0.5) * 0.5 + fold * 0.09 * Math.min(1, (u + v) * 3);
        p[1] += lift * 0.6 - sag * 3 * (u * v + v * w + w * u);
        p[2] += lift;
        grid[i].push({ p, bary: [w, u, v], fold, n: [0, 0, 0] });
      }
    }
    const faces = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; i + j < N; j++) {
        faces.push([grid[i][j], grid[i + 1][j], grid[i][j + 1]]);
        if (i + j < N - 1) faces.push([grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]);
      }
    }
    for (const [q, r, s] of faces) {
      const n = cross(sub(r.p, q.p), sub(s.p, q.p));
      for (const at of [q, r, s]) n.forEach((v, k) => { at.n[k] += v; });
    }
    for (const corners of faces) {
      const mean = (key) => [0, 1, 2].map((n) => corners.reduce((s, q) => s + q[key][n], 0) / 3);
      const mid = mean('p'), bary = mean('bary');
      let was = noise(mid[0] * 0.16 + seed * 3, mid[1] * 0.16 + mid[2] * 0.09) > 0.55 ? face : shade;
      if (corners.reduce((s, q) => s + q.fold, 0) / 3 > 0.985) was = shade;
      if (hems.some((k) => bary[k] * high[k] < 0.55)) was = hem;
      const color = colour(mid, was);
      if (color !== null) into.tri(color, ...corners.map((q) => q.p), corners.map((q) => unit(q.n)));
    }
    // The paper under a point of the flat triangle, for what is stuck on it.
    const ab = sub(b, a), ac = sub(c, a);
    return (p) => {
      const ap = sub(p, a), d = dot(ab, ab) * dot(ac, ac) - dot(ab, ac) ** 2;
      const u = (dot(ac, ac) * dot(ap, ab) - dot(ab, ac) * dot(ap, ac)) / d;
      const v = (dot(ab, ab) * dot(ap, ac) - dot(ab, ac) * dot(ap, ab)) / d;
      const i = Math.max(0, Math.min(N - 1, Math.round(u * N)));
      return grid[i][Math.max(0, Math.min(N - i, Math.round(v * N)))].p;
    };
  }

  // A strip of torn paper hanging from [x, y, z]: ragged sides, narrowing to a
  // point, curling out from the wall as it falls.
  function shred(into, rnd, [x, y, z], wide, long, [face, shade]) {
    const steps = 9, lean = (rnd() - 0.5) * 2.2, curl = 0.6 + rnd() * 1.4, phase = rnd() * 6;
    let last = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, half = wide * (1 - t * 0.82) * (0.75 + rnd() * 0.5);
      const cx = x + lean * t + Math.sin(phase + t * 4) * 0.25, cy = y - long * t, cz = z + curl * t * t;
      const sides = [[cx - half, cy + (rnd() - 0.5) * 0.5, cz], [cx + half * (0.6 + rnd() * 0.7), cy + (rnd() - 0.5) * 0.5, cz + 0.15]];
      if (last) {
        const color = k % 3 ? face : shade;
        into.tri(color, last[0], last[1], sides[1]);
        into.tri(color, last[0], sides[1], sides[0]);
      }
      last = sides;
    }
  }

  // A dowel from a to b: round, with a line of grain along it.
  const dowel = (a, b, r = 0.3) => [...rod(a, b, r, r, STICK, true),
    ...rod([a[0], a[1] + r * 0.86, a[2] + r * 0.45], [b[0], b[1] + r * 0.86, b[2] + r * 0.45], 0.06, 0.06, 0x8a6236)];
  const twine = (a, b, r = 0.07) => rod(a, b, r, r, STRING, true);

  function kiteDen(rnd) {
    const red = [0x8a2a1c, 0x7a2216, 0x561810], ochre = [0x8a6c1a, 0x7a5c14, 0x54400e];
    const nose = [0, 20.7, -5], ridge = [0, 20.7, 5.6], left = [-11, 13.4, 6], right = [11, 13.4, 6], foot = [-7.5, 0.4, 13];
    const paper = paint(), up = (p, by = 0.55) => [p[0], p[1] + by, p[2] + by * 0.3];
    const parts = [];
    // The back half, on the roof, with a hole punched through one side.
    sheet(paper, ridge, nose, left, red, { seed: 2, hems: [1, 0] });
    sheet(paper, ridge, right, nose, ochre, {
      seed: 5, hems: [2, 0],
      colour: (p, was) => (Math.hypot(p[0] - 5.2, p[2] - 0.8) < 0.9 + window.Study.noise(p[0] * 2.3, p[2] * 2.3) * 0.7 ? null : was),
    });
    // The flap, to the ground: a star the boy stuck on it, and a rip.
    const middle = [0, 1, 2].map((n) => (left[n] + ridge[n] + foot[n]) / 3);
    const e1 = unit(sub(ridge, left));
    let face = unit(cross(sub(foot, left), sub(ridge, left)));
    if (face[2] < 0) face = face.map((v) => -v);
    const e2 = cross(face, e1), flat = (p) => [dot(sub(p, middle), e1), dot(sub(p, middle), e2)];
    const rip = toward(middle, foot, 0.42);
    const [ru, rv] = flat(rip);
    const surface = sheet(paper, ridge, left, foot, ochre, {
      sag: 1.5, seed: 9, hems: [2, 1, 0],
      colour: (p, was) => {
        const [u, v] = flat(p);
        // Longer than it is wide, running down the paper, with ragged edges.
        const torn = Math.hypot((u - ru) * 0.55, v - rv) - window.Study.noise(u * 2.6, v * 2.6) * 0.7;
        if (torn < 0.55) return null;
        if (torn < 0.8) return 0xa89468; // the fibres showing where it tore
        // A five-pointed star.
        const r = Math.hypot(u, v), a = ((Math.atan2(v, u) + PI * 0.1) % (PI * 0.4) + PI * 0.4) % (PI * 0.4);
        const bend = Math.abs(a - PI * 0.2), edge = (2.9 * Math.sin(PI * 0.1)) / Math.sin(PI * 0.1 + PI * 0.2 - bend);
        if (r < edge) return r < edge - 0.35 ? 0x1e3452 : 0x8a8a7c;
        return was;
      },
    });
    // Two short strips of grey tape across the top of the rip, pressed to the paper.
    const stuck = (u, v) => surface(middle.map((m, n) => m + e1[n] * u + e2[n] * v)).map((p, n) => p + face[n] * 0.18);
    for (const [along, turn] of [[-1.2, 0.14], [-0.25, -0.06]]) {
      const [cu, cv] = [ru + along, rv + 1], c = Math.cos(turn), s = Math.sin(turn);
      const end = (x, y) => stuck(cu + x * c - y * s, cv + x * s + y * c);
      for (let k = 0; k < 6; k++) {
        const y0 = -1.25 + (k * 2.5) / 6, y1 = y0 + 2.5 / 6;
        const q = [end(-0.28, y0), end(0.28, y0), end(0.28, y1), end(-0.28, y1)];
        paper.tri(0x76746a, q[0], q[1], q[2]);
        paper.tri(0x76746a, q[0], q[2], q[3]);
      }
    }
    // Torn paper over the doorway, and down the right wall.
    for (const [x, y, wide, long, color] of [[0.7, 19.6, 1.1, 10, red], [2.3, 18.4, 0.8, 6.5, red], [4.3, 17, 1.1, 8.8, ochre],
      [5.8, 16, 0.6, 4.5, ochre], [9.6, 13.6, 1, 10, ochre], [10.6, 12.9, 0.7, 6, red]]) shred(paper, rnd, [x, y, 6.2], wide, long, color);
    parts.push(...paper.parts());
    // The crossbar, the spine, snapped where it bends over the edge, and the
    // twine strung round the frame.
    parts.push(...dowel(up(left), up(ridge)), ...dowel(up(ridge), up(right)), ...dowel(up(nose), up(ridge, 0.7)),
      ...dowel([0.3, 20.5, 6.6], [-2.6, 13.8, 9.8], 0.34), ...dowel([-3.5, 11.6, 10.2], [-7.5, 0.8, 13.4], 0.34),
      ...twine(up(nose, 0.3), up(left, 0.3)), ...twine(up(nose, 0.3), up(right, 0.3)), ...twine(up(left, 0.2), [-7.5, 0.7, 13.3]));
    // Lashed where the sticks cross.
    for (let k = 0; k < 4; k++) {
      parts.push(shape(new THREE.TorusGeometry(0.42, 0.07, 6, 18), [(k - 1.5) * 0.14, 21.15, 6], [0.3, PI / 2 + (k - 1.5) * 0.2, 0], undefined, 0x9a9684));
    }
    // Splinters where it broke.
    for (let k = 0; k < 6; k++) {
      parts.push(...rod([-2.6, 13.8, 9.8], [-3.3 + rnd() * 0.8, 12.4 + rnd() * 0.9, 10 + rnd() * 0.4], 0.15, 0.02, 0xa8865a),
        ...rod([-3.5, 11.6, 10.2], [-3.4 + rnd() * 0.7, 12.5 + rnd() * 0.8, 10 + rnd() * 0.3], 0.15, 0.02, 0xa8865a));
    }
    // Rag ties fallen at the flap's foot.
    for (const [x, z, a] of [[-6.4, 14.6, 0.3], [-4.2, 16, 2.1]]) {
      const colours = CLOTH[Math.floor(rnd() * CLOTH.length)];
      parts.push(...placed([...rag(rnd, colours, a, 1.8), ...rag(rnd, colours, a + 2.7, 1.4), ...knot(rnd, colours)], [x, 0, z]));
    }
    // A wall of burlap bags before the open side of the door.
    for (const [x, y, z, turn] of [[1.6, 0.55, 12.2, -0.1], [4.6, 0.55, 12, 0.15], [7.4, 0.55, 11.2, 0.4], [10, 0.55, 9.6, 0.8], [3.1, 1.5, 12.1, 0.05], [8.7, 1.5, 10.4, 0.6]]) {
      const burlap = rnd() > 0.5 ? 0x5a4a2e : 0x665434, bag = [
        shape(window.Models.kit.roundBox(2.8, 1.05, 1.5, 0.45, 3), [0, 0, 0], [0, 0, 0], undefined, burlap),
        // Its stitched seam.
        ...rod([-1.35, 0.53, 0], [1.35, 0.53, 0], 0.04, 0.04, 0x3a2e1c),
      ];
      parts.push(...placed(bag, [x, y, z], [0, turn, 0]));
    }
    return parts;
  }
  window.Study.kiteDen = kiteDen;

  Object.assign(window.Study.footprints, { kiteup: [4, 3], kitedown: [3, 3] });
  Object.assign(window.Study.props, {
    kiteup: { make: kiteUp, variants: 1, sight: false },
    kitedown: { make: kiteDown, variants: 1, sight: false },
  });

  // The post: square, weathered, far taller than the screen shows, on a dark
  // foot. Returned as the study's giants are: what casts no shadow first, then
  // the rest.
  const giant = window.Study.giant;
  window.Study.giant = (rnd, r, kind) => {
    if (kind !== 'post') return giant(rnd, r, kind);
    const side = r * 1.7, post = [slab(side, 28, side, [0, 14, 0], [0, 0, 0], WOOD)];
    for (let k = 0; k < 11; k++) {
      post.push(slab(0.05 + rnd() * 0.05, 1 + rnd() * 3, 0.03, [(rnd() - 0.5) * side * 0.85, 0.5 + rnd() * 9, side / 2 + 0.01], [0, 0, 0], GRAIN));
    }
    for (const x of [-0.3, 0.25]) post.push(shape(new THREE.SphereGeometry(0.11, 10, 8), [x * side, 1.5 + rnd() * 2, side / 2], [0, 0, 0], [1, 1, 0.3], 0x20201c));
    // Turned a little, so that two sides catch the light differently.
    const turned = placed(post, [0, 0, 0], [0, 0.5, 0]);
    const merged = { geo: window.Models.kit.merge(turned), matrix: new THREE.Matrix4(), color: new THREE.Color(1, 1, 1) };
    const foot = placed([slab(side + 0.25, 0.18, side + 0.25, [0, 0.09, 0], [0, 0, 0], END)], [0, 0, 0], [0, 0.5, 0]);
    return [merged, ...foot];
  };
})();
