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
  // Tried as the tan army's den: the kite thrown over the roof, its spine snapped
  // at the front of the ridge, one half hanging to the ground beside the door as
  // a tent flap and torn strips over the doorway. About the dog house's middle.
  const paint = (color, k) => (k > 0.6 ? color[0] : color[1]);
  // A sheet of paper between three points [x, y, z], sagging by `sag` in the
  // middle and crinkled, seen from either side.
  function sheet(a, b, c, color, sag = 0, seed = 1) {
    const { noise } = window.Study, N = 18, groups = new Map();
    const at = (i, j) => {
      const u = i / N, v = j / N, w = 1 - u - v;
      const p = a.map((k, n) => k * w + b[n] * u + c[n] * v);
      const crinkle = noise(p[0] * 0.9 + seed, p[2] * 0.9 + p[1] * 0.6) * 0.35;
      p[1] += crinkle - sag * 3 * (u * v + v * w + w * u);
      p[2] += crinkle * 0.5;
      return p;
    };
    for (let i = 0; i < N; i++) {
      for (let j = 0; i + j < N; j++) {
        const tris = [[at(i, j), at(i + 1, j), at(i, j + 1)]];
        if (i + j < N - 1) tris.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
        for (const t of tris) {
          const shade = paint(color, noise(t[0][0] * 0.25 + seed * 3, t[0][1] * 0.25 + t[0][2] * 0.15));
          if (!groups.has(shade)) groups.set(shade, []);
          groups.get(shade).push(...t.flat(), ...t[0], ...t[2], ...t[1]);
        }
      }
    }
    return [...groups].map(([shade, points]) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geo.computeVertexNormals();
      return shape(geo, [0, 0, 0], [0, 0, 0], [1, 1, 1], shade);
    });
  }
  function kiteDen(rnd) {
    const red = [0x8a2a1c, 0x7e2418], ochre = [0x84681a, 0x7a5e16];
    const nose = [0, 20.6, -5], ridge = [0, 20.6, 5.6], left = [-11, 13.3, 6], right = [11, 13.3, 6], foot = [-7.5, 0.4, 13];
    const rodded = (a, b, r = 0.3) => rod(a, b, r, r, STICK, true);
    const up = (p, by = 0.45) => [p[0], p[1] + by, p[2]];
    const parts = [
      ...sheet(nose, ridge, left, red, 0, 2), ...sheet(nose, right, ridge, ochre, 0, 5),
      // The flap, from the crossbar down to the ground.
      ...sheet(left, ridge, foot, ochre, 1.6, 9),
      // The crossbar, and the spine, snapped where it bends over the edge.
      ...rodded(up(left), up(ridge)), ...rodded(up(ridge), up(right)), ...rodded(up(nose), up(ridge, 0.6)),
      ...rodded([0.3, 20.4, 6.4], [-2.6, 13.6, 9.6], 0.34), ...rodded([-3.4, 11.6, 10], [-7.5, 0.8, 13.2], 0.34),
    ];
    // Splinters where it broke.
    for (let k = 0; k < 5; k++) {
      parts.push(...rod([-2.6, 13.6, 9.6], [-2.9 + rnd() * 0.7 - 0.4, 12.4 + rnd() * 0.8, 9.9 + rnd() * 0.3], 0.14, 0.02, 0x9a7a4a),
        ...rod([-3.4, 11.6, 10], [-3.1 + rnd() * 0.5, 12.5 + rnd() * 0.6, 9.8], 0.14, 0.02, 0x9a7a4a));
    }
    // Torn strips over the doorway, and one down the right wall.
    for (const [x, y, long, color] of [[0.6, 19.3, 9.5, red], [2.4, 18.1, 7, red], [4.6, 16.6, 8.5, ochre], [6.6, 15.4, 5, ochre], [9.8, 13.4, 9, ochre]]) {
      const lean = (rnd() - 0.5) * 2.4;
      parts.push(...sheet([x - 0.9, y, 6.1], [x + 1, y - 0.6, 6.1], [x + lean, y - long, 6.4 + rnd()], color, 0.3, x));
    }
    // The tail's string from the flap's foot, with a rag or two.
    const tail = new THREE.CatmullRomCurve3([[-7.5, 0.4, 13], [-4, 0.2, 16], [-7, 0.2, 19], [-2, 0.2, 21]].map((p) => new THREE.Vector3(...p)));
    parts.push(shape(new THREE.TubeGeometry(tail, 60, 0.08, 6), [0, 0, 0], undefined, undefined, STRING));
    for (const s of [0.35, 0.8]) {
      const p = tail.getPointAt(s), colours = CLOTH[Math.floor(rnd() * CLOTH.length)];
      parts.push(...placed([...rag(rnd, colours, 0.4, 1.6), ...rag(rnd, colours, 3.2, 1.4), ...knot(rnd, colours)], [p.x, 0, p.z]));
    }
    // A wall of burlap bags before the open side of the door.
    for (const [x, y, z, turn] of [[1.6, 0.55, 12.2, -0.1], [4.6, 0.55, 12, 0.15], [7.4, 0.55, 11.2, 0.4], [10, 0.55, 9.6, 0.8], [3.1, 1.5, 12.1, 0.05], [8.7, 1.5, 10.4, 0.6]]) {
      parts.push(shape(window.Models.kit.roundBox(2.8, 1.05, 1.5, 0.45, 3), [x, y, z], [0, turn, 0], undefined, rnd() > 0.5 ? 0x5a4a2e : 0x665434));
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
