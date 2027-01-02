// Campaign mission 2's vegetable garden, drawn (mission2.js says where): tilled
// soil painted over the lawn, the plank edges, the rows of vegetables, the
// magazine and the rain barrel, the broken kite at the west edge, and the
// brother's GameToy, lying or carried. The tall things hide men behind them.
// view.js calls it through window.Scenes. Load after yardbits.js, kitemodels.js
// and yardart.js.
(function () {
  const M = window.Mission2, { W, H } = M;
  const PPT = 32, SIN = Math.sin(0.9), PI = Math.PI;
  const { shape, slab, soft, ball, rod, lump, placed, hash, noise, fbm, mix, step, gritty } = window.ArtKit;
  const { fence, things } = window.YardBits;
  // Deep colours, well below the brightness of either army's plastic.
  const STEM = 0x35502a, LEAF = 0x2c4a2a, LEAF_LIT = 0x3c5c32, IRON = 0x24201e, RUST = 0x4a2a18;
  const WOOD = 0x4a3a28, WOOD_DARK = 0x2e2418, WOOD_LIT = 0x5a4830;

  // A smooth leaf rising from the ground toward `heading`, folded along its
  // middle, its tip drooping. `rib` is the colour of its midrib. A `round` one
  // ends broad, with wavy edges; others come to a point.
  function blade(heading, long, wide, lift, color, rib, round = false) {
    const N = 12, rows = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N, x = t * long, y = Math.sin(t * PI * 0.75) * lift + 0.08;
      const half = (wide / 2) * (round ? Math.sqrt(Math.max(0.03, 1 - ((t - 0.55) / 0.47) ** 2))
        : Math.max(0, Math.sin(PI * (0.12 + t * 0.88))) ** 0.8);
      const fold = half * 0.3, wave = round ? half * 0.16 * Math.sin(k * 2.1) : 0;
      rows.push([[x, y + fold + wave, -half], [x, y, 0], [x, y + fold - wave, half]]);
    }
    const points = [], faces = [];
    // Both faces, each with its own corners, so that it is seen from above and
    // from below, and shaded smoothly.
    for (const front of [true, false]) {
      const first = points.length / 3;
      points.push(...rows.flat(2));
      for (let k = 0; k < N; k++) {
        for (const side of [0, 1]) {
          const a = first + k * 3 + side, b = a + 3, c = b + 1, d = a + 1;
          faces.push(...(front ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const parts = [shape(geo.toNonIndexed(), [0, 0, 0], [0, 0, 0], [1, 1, 1], color)];
    if (rib) for (let k = 0; k < N - 1; k++) parts.push(...rod(rows[k][1], rows[k + 1][1], 0.06, 0.04, rib));
    return placed(parts, [0, 0, 0], [0, -heading, 0]);
  }

  // Orange shoulders out of the soil, under a great bush of fine feathery tops.
  function carrot(rnd) {
    const parts = [];
    for (const [x, z] of [[-0.5, -0.2], [0.5, 0.35]]) {
      parts.push(ball(0.46, [x, 0.12, z], 0xa85010, [1, 0.75, 1]));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * PI * 2 + rnd(), out = 0.4 + rnd() * 0.75, high = 2 + rnd() * 1.1;
        const tip = [x + Math.cos(a) * out, high, z + Math.sin(a) * out * 0.8];
        parts.push(...rod([x, 0.4, z], tip, 0.05, 0.02, STEM));
        for (let n = 2; n <= 7; n++) {
          const t = n / 7.2, p = [x + (tip[0] - x) * t, 0.4 + (high - 0.4) * t, z + (tip[2] - z) * t];
          for (const s of [-1, 1]) {
            parts.push(ball(1, [p[0] - Math.sin(a) * s * 0.2, p[1], p[2] + Math.cos(a) * s * 0.2], n & 1 ? 0x3e6226 : 0x52742e,
              [0.05, 0.04, 0.27], [0, -a + s * 0.8, 0]));
          }
        }
      }
    }
    return parts;
  }

  // One pulled up and dropped: the long tapering root that says what they are.
  function pulled() {
    const parts = [
      shape(new THREE.ConeGeometry(0.66, 4, 18), [1.2, 0.6, 0], [0, 0, -PI / 2], undefined, 0xa85010),
      ball(0.66, [-0.8, 0.6, 0], 0xa85010, [0.5, 1, 1]),
      ...[0.3, 1.1, 1.9].flatMap((x) => rod([x, 1.22 - x * 0.17, -0.3], [x, 1.22 - x * 0.17, 0.3], 0.04, 0.04, 0x6a3008)),
    ];
    for (const z of [-1, -0.35, 0.35, 1]) {
      parts.push(...rod([-1, 0.6, 0], [-3.2, 0.2, z], 0.08, 0.04, STEM));
      for (let n = 1; n <= 6; n++) {
        for (const s of [-1, 1]) {
          parts.push(...placed(blade(PI + s * 0.7 - z * 0.3, 0.75, 0.2, 0.1, n & 1 ? 0x47682c : 0x3e6226), [-1 - n * 0.34, 0.55 - n * 0.055, z * (n / 6)]));
        }
      }
    }
    return placed(parts, [0, 0, 0], [0, 0.4, 0]);
  }

  // A great round head cupped in broad blue-green leaves with pale ribs.
  function cabbage(rnd) {
    const parts = [], turn = rnd() * 6;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2 + turn, c = Math.cos(a), s = Math.sin(a), tone = k & 1 ? 0x213830 : 0x29443a;
      parts.push(ball(1, [c * 1.45, 0.75, s * 1.05], tone, [1.05, 0.16, 0.95], [0, -a, 0.5]));
      parts.push(...rod([c * 0.5, 0.4, s * 0.4], [c * 2.15, 1.3, s * 1.55], 0.08, 0.02, 0x3a5244));
      for (const side of [-1, 1]) {
        parts.push(...rod([c * 1.25, 0.86, s * 0.95], [c * 1.75 - s * side * 0.5, 1.12, s * 1.3 + c * side * 0.4], 0.035, 0.015, 0x344c3e));
      }
    }
    parts.push(ball(1.2, [0, 1.5, 0], 0x385240, [1, 0.92, 0.95]));
    // Pale veins over the head, and the edges where its leaves overlap.
    const on = (a, t) => [Math.cos(a) * 1.22 * Math.cos(t), 1.5 + Math.sin(t) * 1.13, Math.sin(a) * 1.17 * Math.cos(t)];
    const line = (from, to, thick, color) => {
      for (let n = 0; n < 6; n++) {
        const mix = (k) => from.map((v, i) => v + ((to[i] - v) * k) / 6);
        parts.push(...rod(on(...mix(n)), on(...mix(n + 1)), thick, thick, color));
      }
    };
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * PI * 2 + turn;
      line([a, 0.15], [a + 0.5, 1.3], 0.045, 0x547060);
      line([a + 0.15, 0.6], [a - 0.35, 1.05], 0.03, 0x4e685a);
    }
    for (const a of [turn + 1, turn + 3.6]) line([a, 0.25], [a + 2, 1.45], 0.04, 0x243a30);
    // Leaves wrapped part way round the head.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * PI * 2 + turn + 0.3, c = Math.cos(a), s = Math.sin(a);
      parts.push(ball(1, [c * 0.88, 1.35, s * 0.75], k & 1 ? 0x425a4a : 0x324a3c, [0.28, 1, 0.9], [0, -a, 0.28]));
      parts.push(...rod([c * 1.1, 0.6, s * 0.95], [c * 1.05, 2.1, s * 0.85], 0.06, 0.03, 0x556e5c));
    }
    return parts;
  }

  // A stalk many times a man's height, with long drooping leaves, cobs in their
  // husks and a tassel.
  function corn(rnd) {
    const parts = [], high = 9.5 + rnd(), x = (rnd() - 0.5) * 0.25, z = (rnd() - 0.5) * 0.25;
    parts.push(...rod([x, 0, z], [x, high, z], 0.3, 0.14, 0x47562a));
    for (let k = 0; k < 9; k++) {
      const leaf = blade(k * 2.4 + rnd(), 3 + rnd(), 0.9, 1.6 - k * 0.09, k & 1 ? LEAF_LIT : 0x4a622c, 0x6a7a3a);
      parts.push(...placed(leaf, [x, 0.8 + (k * high) / 10.5, z]));
    }
    for (const y of [1.6, 3.6, 5.6, 7.4]) parts.push(shape(new THREE.TorusGeometry(0.28, 0.06, 6, 16), [x, y, z], [PI / 2, 0, 0], undefined, 0x5a6a34));
    for (const [side, y] of [[1, high * 0.45], [-1, high * 0.62]]) {
      parts.push(ball(1, [x + side * 0.46, y, z + 0.3], 0x86701e, [0.32, 1, 0.32], [0, 0, -side * 0.35]));
      for (const [off, lean] of [[0.24, 0.5], [0.52, 0.22]]) {
        parts.push(ball(1, [x + side * off, y - 0.4, z + 0.24], 0x52622a, [0.26, 0.9, 0.3], [0, 0, -side * lean]));
      }
      for (let k = 0; k < 4; k++) parts.push(...rod([x + side * 0.8, y + 0.85, z + 0.3], [x + side * (1 + rnd() * 0.3), y + 0.4 + rnd() * 0.5, z + 0.5], 0.03, 0.01, 0x6a3a1c));
    }
    // The tassel: fine strands standing up and bending over.
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * PI * 2 + rnd() * 0.3, out = 0.35 + rnd() * 0.65, up = 0.8 + rnd() * 1.1;
      const mid = [x + Math.cos(a) * out * 0.6, high + up, z + Math.sin(a) * out * 0.6];
      parts.push(...rod([x, high - 0.1, z], mid, 0.06, 0.045, 0x86702c),
        ...rod(mid, [x + Math.cos(a) * out * 1.3, high + up - 0.35, z + Math.sin(a) * out * 1.3], 0.045, 0.03, 0x9a8034));
    }
    return parts;
  }

  // An open head of broad, round, wavy leaves, paler than the cabbages.
  function lettuce(rnd) {
    const parts = [], turn = rnd() * 6;
    for (const [count, long, wide, lift, y, tone] of [
      [7, 2.3, 2.1, 0.8, 0.1, 0x35501e], [5, 1.6, 1.9, 1.3, 0.35, 0x456024], [4, 0.9, 1.3, 1.6, 0.6, 0x597432],
    ]) {
      for (let k = 0; k < count; k++) {
        const heading = (k / count) * PI * 2 + turn + y * 3 + (rnd() - 0.5) * 0.3;
        parts.push(...placed(blade(heading, long + rnd() * 0.2, wide, lift, tone, 0x668044, true), [0, y, 0]));
      }
    }
    return parts;
  }

  // A huge ribbed pumpkin on its vine, with its broad leaves.
  function pumpkin(rnd) {
    const parts = [], turn = rnd() * 6, size = 0.9 + rnd() * 0.15;
    const body = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * PI * 2 + turn;
      body.push(ball(1, [Math.cos(a) * 1.35, 1.75, Math.sin(a) * 0.85], k & 1 ? 0x8a420e : 0x9a4c10, [1.35, 1.75, 0.72], [0, -a, 0]));
    }
    body.push(...rod([0, 3.2, 0], [0.15, 4, 0], 0.4, 0.28, 0x3a3e1a), ...rod([0.15, 4, 0], [0.75, 4.5, 0.1], 0.28, 0.22, 0x4a4e22));
    parts.push(...placed(body, [0, 0, 0], [0, 0, 0], size));
    // The vine, curling out to its leaves.
    for (const [x, z] of [[-2.7, 0.9], [2.6, -1], [2.4, 1.3]]) {
      parts.push(...rod([0, 0.15, 0], [x * 0.6, 0.35, z * 1.3], 0.12, 0.1, STEM), ...rod([x * 0.6, 0.35, z * 1.3], [x, 0.75, z], 0.1, 0.08, STEM));
      const a = rnd() * 6;
      for (let k = 0; k < 3; k++) {
        const leaf = blade(a + k * 2.1, 1.7 + rnd() * 0.5, 1.6, 0.4, k & 1 ? LEAF : 0x35522c, 0x5a7440);
        parts.push(...placed(leaf, [x, 0.75, z]));
      }
    }
    return parts;
  }

  // A red onion sitting in a ring of heaped soil, its papery skin peeling, and
  // long hollow blue-green leaves, the older ones bent over to the ground.
  function onion(rnd) {
    const SKIN = 0x742c48, parts = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * PI * 2 + rnd() * 0.4;
      parts.push(lump(rnd, 0.3, [Math.cos(a) * 1.05, 0.06, Math.sin(a) * 0.95], k & 1 ? 0x3a2412 : 0x2a1a0c, [1.2, 0.5, 1.2], 0.9, 0));
    }
    parts.push(ball(1.1, [0, 0.55, 0], SKIN, [1, 0.68, 1]),
      shape(new THREE.CylinderGeometry(0.28, 0.62, 0.55, 14), [0, 1.38, 0], [0, 0, 0], undefined, 0x864454),
      shape(new THREE.CylinderGeometry(0.23, 0.3, 0.5, 12), [0, 1.85, 0], [0, 0, 0], undefined, 0x54603a));
    // The lines of the skin, running from neck to root, and a loose flake of it.
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2 + rnd() * 0.25;
      const at = (t) => [Math.cos(a) * 1.11 * Math.cos(t), 0.55 + Math.sin(t) * 0.755, Math.sin(a) * 1.11 * Math.cos(t)];
      for (let n = 0; n < 7; n++) parts.push(...rod(at(-0.35 + n * 0.22), at(-0.13 + n * 0.22), 0.03, 0.03, k & 1 ? 0x44182a : 0x984a62));
    }
    const peel = rnd() * 6;
    parts.push(ball(0.55, [Math.cos(peel) * 1.08, 0.5, Math.sin(peel) * 1.08], 0x8a5058, [0.18, 0.9, 0.7], [0, -peel, -0.5]));
    const TONES = [0x36604a, 0x467056, 0x2e5440];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * PI * 2 + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), tone = TONES[k % 3];
      const bent = k % 3 === 0, high = bent ? 2.9 + rnd() * 0.6 : 3.6 + rnd() * 1.5, out = 0.5 + rnd() * 0.8;
      const path = bent
        ? [[0, 2, 0], [0.5, high, 0.5], [1.2, high + 0.15, 1.2], [1.9, high - 0.7, 1.9], [2.5, high - 2, 2.5], [2.9, 0.15, 2.9]]
        : [[0, 2, 0], [out * 0.25, 2 + (high - 2) * 0.4, 0], [out * 0.55, 2 + (high - 2) * 0.72, 0], [out, high, 0], [out * 1.5, high + 0.3, 0]];
      // Bent ones run out along the leaf's heading; upright ones lean that way.
      const pts = path.map(([d, y, w]) => (bent ? [c * d * 0.75, y, s * w * 0.65] : [c * d, y, s * d * 0.8]));
      for (let n = 1; n < pts.length; n++) {
        const thick = (m) => 0.23 * (1 - 0.86 * (m / (pts.length - 1)) ** 2.2);
        parts.push(...rod(pts[n - 1], pts[n], thick(n - 1), thick(n), tone, true));
      }
    }
    // Fine roots showing on the soil.
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * PI * 2 + rnd();
      parts.push(...rod([Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7], [Math.cos(a + 0.25) * 1.55, 0.03, Math.sin(a + 0.25) * 1.45], 0.035, 0.012, 0x8a8064));
    }
    return parts;
  }

  // A leaf of a tomato plant: three small blades fanned from a short stalk.
  function sprig(rnd, at, heading, color) {
    const parts = [];
    for (const [turn, long, wide] of [[0, 1, 0.56], [1, 0.75, 0.44], [-1, 0.75, 0.44]]) {
      parts.push(...blade(heading + turn, long + rnd() * 0.2, wide, 0.28, color));
    }
    return placed(parts, at);
  }

  // Tomato plants climbing a frame of poles and lattice, from x 0 to `long`, so
  // tall that their tops run off the map.
  function trellis(rnd, long) {
    const parts = [], high = 18, gaps = Math.ceil((long - 0.8) / 3.2), POLE = 0x52391f, TWINE = 0x7a7058;
    const posts = Array.from({ length: gaps + 1 }, (_, k) => 0.4 + ((long - 0.8) * k) / gaps);
    for (const x of posts) parts.push(...rod([x, 0, -0.2], [x, high + 1, -0.2], 0.3, 0.22, POLE));
    for (let y = 3; y <= high; y += 2.8) parts.push(...rod([0.4, y, -0.05], [long - 0.4, y, -0.05], 0.11, 0.11, TWINE));
    // Crossed twine between the posts.
    for (let k = 0; k < gaps; k++) {
      for (let y = 3; y + 2.8 <= high; y += 2.8) {
        parts.push(...rod([posts[k], y, -0.1], [posts[k + 1], y + 2.8, -0.1], 0.05, 0.05, TWINE),
          ...rod([posts[k + 1], y, -0.1], [posts[k], y + 2.8, -0.1], 0.05, 0.05, TWINE));
      }
    }
    const TONES = [LEAF, LEAF_LIT, 0x41663a];
    for (let x = 1.2; x < long - 0.6; x += 2.3) {
      const top = high + rnd() * 0.6;
      // The vine winds up its place.
      let from = [x, 0, 0.15];
      for (let y = 2; y <= top; y += 2) {
        const to = [x + (rnd() - 0.5) * 0.9, y, 0.15];
        parts.push(...rod(from, to, 0.2 - (y / top) * 0.1, 0.19 - (y / top) * 0.1, STEM, true));
        from = to;
      }
      for (let y = 0.8, k = 0; y < top; y += 0.72, k++) {
        const side = k & 1 ? 1 : -1, out = 0.3 + rnd() * 0.7;
        parts.push(...rod([x, y - 0.25, 0.15], [x + side * out, y, 0.3], 0.06, 0.04, STEM));
        parts.push(...sprig(rnd, [x + side * out, y, 0.3], side > 0 ? 0.4 : PI - 0.4, TONES[Math.floor(rnd() * 3)]));
        if (k % 2 === 0) parts.push(...sprig(rnd, [x - side * out * 0.5, y + 0.35, 0.1], PI / 2 + (rnd() - 0.5) * 2, TONES[Math.floor(rnd() * 3)]));
      }
      // Trusses of fruit, no two alike, ripening from the bottom up.
      for (let y = 1.4 + rnd() * 2, k = Math.floor(rnd() * 2); y < top - 1; y += 1.7 + rnd() * 2, k++) {
        const dx = (k & 1 ? 0.5 : -0.5) + (rnd() - 0.5) * 1.1, green = rnd() < (y > high * 0.7 ? 0.5 : 0.08);
        const size = 0.3 + rnd() * 0.16, count = 2 + Math.floor(rnd() * 3), flip = rnd() < 0.5 ? -1 : 1;
        parts.push(...rod([x, y + 0.5, 0.2], [x + dx, y, 0.85], 0.06, 0.05, STEM));
        for (const [ox, oy] of [[0, 0], [1.5, -0.7], [0.4, -1.75], [-1, -1.1]].slice(0, count)) {
          const at = [x + dx + ox * size * flip, y + oy * size + (rnd() - 0.5) * 0.2, 0.9 + rnd() * 0.2];
          const ripe = green ? 0x4a6420 : rnd() < 0.2 ? 0x94400e : 0x86200f;
          parts.push(ball(size, at, ripe, [1, 0.92, 1]), ball(0.11, [at[0], at[1] + size * 0.9, at[2] + 0.12], 0x47682c, [1.6, 0.6, 1.6]));
        }
      }
    }
    return parts;
  }

  // Small pictures and letters, in tiny blocks. Rows are bits from the left; an M
  // and an N are wider than the rest, to have room for their strokes.
  const FONT = {
    A: [7, 5, 7, 5, 5], C: [7, 4, 4, 4, 7], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], G: [7, 4, 5, 5, 7], M: [17, 27, 21, 17, 17],
    N: [17, 25, 21, 19, 17], O: [7, 5, 5, 5, 7], P: [7, 5, 7, 4, 4], R: [6, 5, 6, 5, 5], S: [7, 4, 7, 1, 7], T: [7, 2, 2, 2, 2],
    Y: [5, 5, 2, 2, 2],
  };
  // The lit blocks of `word`, as [column, row] about its middle.
  function lettering(word) {
    const letters = [...word].map((letter) => [FONT[letter], Math.max(...FONT[letter]).toString(2).length]);
    const blocks = [];
    let left = -(letters.reduce((sum, [, wide]) => sum + wide + 1, -1) - 1) / 2;
    for (const [rows, wide] of letters) {
      rows.forEach((bits, row) => {
        for (let c = 0; c < wide; c++) if (bits & (1 << (wide - 1 - c))) blocks.push([left + c, row - 2]);
      });
      left += wide + 1;
    }
    // Where two blocks meet only at a corner, one between joins them, so that a
    // slanting stroke holds together on the tilted cover.
    const has = new Set(blocks.map(String));
    for (const [c, r] of blocks.slice()) {
      for (const side of [-1, 1]) {
        if (has.has(String([c + side, r + 1])) && !has.has(String([c + side, r])) && !has.has(String([c, r + 1]))) {
          blocks.push([c + side / 2, r + 0.5]);
        }
      }
    }
    return blocks;
  }

  // An empty seed packet on a stick at the head of a row, showing what grows
  // there.
  function stake(kind) {
    const card = [
      slab(1.4, 1.7, 0.1, [0, 0, 0], [0, 0, 0], 0x58543e),
      slab(1.4, 0.34, 0.14, [0, 0.68, 0], [0, 0, 0], kind === 'cabbage' || kind === 'lettuce' ? 0x621c12 : 0x244848),
    ];
    const dot = (x, y, r, color, sx = 1, sy = 1) => card.push(ball(r, [x, y, 0.08], color, [sx, sy, 0.16]));
    const leaves = (y) => [-0.18, 0, 0.18].forEach((x) => dot(x, y + (x ? 0 : 0.08), 0.13, 0x2e4a1c, 0.8, 1.5));
    if (kind === 'carrot') {
      card.push(shape(new THREE.ConeGeometry(0.22, 0.85, 10), [0, -0.16, 0.08], [0, 0, PI], [1, 1, 0.3], 0xa04a0c));
      leaves(0.42);
    } else if (kind === 'cabbage') {
      dot(0, -0.05, 0.55, 0x3a5a4a);
      dot(0, 0.02, 0.34, 0x52765a);
    } else if (kind === 'corn') {
      dot(0, 0.02, 0.28, 0x8a721a, 1, 2);
      for (const x of [-0.28, 0.28]) dot(x, -0.24, 0.16, 0x3e5a24, 0.8, 2.2);
    } else if (kind === 'lettuce') {
      for (const [x, y] of [[-0.3, 0], [0.3, 0], [0, 0.25], [0, -0.2], [0, 0.02]]) dot(x, y, 0.3, 0x4e6e28);
    } else if (kind === 'pumpkin') {
      for (const x of [-0.25, 0.25, 0]) dot(x, -0.1, 0.36, x ? 0x8a420e : 0x9a4c10, 0.9, 1.2);
      dot(0, 0.44, 0.1, 0x3a3e1a, 1, 1.6);
    } else if (kind === 'onion') {
      dot(0, -0.2, 0.38, 0x742c48);
      leaves(0.3);
    } else {
      dot(0, -0.08, 0.46, 0x8c2012);
      leaves(0.36);
    }
    return [...rod([0, 0, -0.1], [0, 1.3, -0.1], 0.15, 0.15, WOOD), ...placed(card, [0, 1.8, 0], [-0.55, 0, 0])];
  }

  // A big dog's bone, chewed and grubby, half in a scrape it has dug. About its
  // middle, lying along x.
  function bone(rnd) {
    const IVORY = 0x66685e, END = 0x5a5c52, parts = [
      ...rod([-2.3, 0.62, 0], [-0.4, 0.55, 0], 0.6, 0.46, IVORY), ...rod([-0.4, 0.55, 0], [2.3, 0.62, 0], 0.46, 0.6, IVORY),
    ];
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) {
        parts.push(ball(0.9, [end * 2.75, 0.68, side * 0.6], IVORY, [1, 0.82, 0.95]),
          ball(0.55, [end * 3.05, 0.98, side * 0.68], END, [1, 0.5, 1]));
      }
      parts.push(ball(0.75, [end * 2.35, 0.65, 0], IVORY, [1, 0.85, 1]));
    }
    // Tooth marks and grime.
    for (let k = 0; k < 16; k++) {
      const x = (rnd() - 0.5) * 3.8, z = (rnd() - 0.3) * 0.5;
      parts.push(ball(0.08 + rnd() * 0.07, [x, 1.04 + Math.abs(x) * 0.04 - Math.abs(z) * 0.25, z], 0x4a3a26, [1.6, 0.35, 0.7], [0, rnd() * 3, 0]));
    }
    // The earth it scraped up.
    for (let k = 0; k < 70; k++) {
      const a = rnd() * PI * 2, out = 0.4 + rnd() * rnd() * 2.6;
      parts.push(lump(rnd, 0.1 + rnd() * 0.24, [-2.7 + Math.cos(a) * out, 0.03, Math.sin(a) * out * 0.8],
        [0x3a2614, 0x2a1a0e, 0x4a321a][k % 3], [1.3, 0.5, 1.2], 0.9, 0));
    }
    return parts;
  }

  // A gardening magazine open and face down, its two halves making a tunnel:
  // walked through from end to end.
  function magazine() {
    const { x, walls, from, to } = M.MAGAZINE, parts = [], high = 4.8, half = (walls[1] + 1 - walls[0]) / 2 + 0.2;
    const slope = Math.atan2(high, half), long = Math.hypot(high, half), deep = to - from, mid = (from + to) / 2;
    const GREEN = 0x244a36, CREAM = 0x76705e, SMALL = 0x1c1a18;
    for (const s of [-1, 1]) {
      // A point on the cover: `u` down from the fold, `v` toward the south,
      // `up` off the paper.
      const on = (u, v, up = 0) => [x + s * (u * Math.cos(slope) + up * Math.sin(slope)), high - u * Math.sin(slope) + up * Math.cos(slope), mid + v];
      const lie = [0, 0, -s * slope];
      const panel = (u, v, across, down, up, color) => parts.push(slab(across, 0.05, down, on(u, v, up), lie, color));
      panel(long / 2, 0, long, deep, 0, s > 0 ? GREEN : 0x3a2c48);
      // The pages under the cover, their edges showing at each end.
      parts.push(slab(long, 0.26, deep - 0.25, on(long / 2, 0, -0.17), lie, 0x8a8678));
      panel(long / 2, deep / 2 - 0.12, long, 0.22, 0.04, CREAM);
      if (s > 0) {
        // The front cover, on the right as it lies: its name, and a great big tomato.
        for (const [c, r] of lettering('GARDEN')) panel(long / 2 + c * 0.26, -deep / 2 + 1.8 + r * 0.32, 0.26, 0.32, 0.07, CREAM);
        parts.push(ball(1.3, on(long * 0.52, 1.4, 0.03), 0x8a1e12, [1, 0.07, 1], lie));
        parts.push(ball(0.5, on(long * 0.52 - 0.45, 0.35, 0.06), LEAF_LIT, [0.6, 0.12, 1], lie));
        panel(long * 0.5, deep / 2 - 0.9, long * 0.7, 0.28, 0.05, 0x8a6a14);
      } else {
        // The back: an advertisement and its small print.
        panel(long * 0.45, -deep / 2 + 2.1, long * 0.6, 3, 0.05, CREAM);
        parts.push(ball(0.9, on(long * 0.45, -deep / 2 + 2.1, 0.09), 0x8c640a, [1, 0.07, 1], lie));
        parts.push(ball(0.42, on(long * 0.45, -deep / 2 + 2.1, 0.14), 0x2c1a0e, [1, 0.12, 1], lie));
        for (let k = 0; k < 7; k++) panel(long * 0.5 - (k % 3) * 0.12, 0.2 + k * 0.5, long * (0.75 - (k % 3) * 0.08), 0.12, 0.05, SMALL);
      }
    }
    parts.push(...rod([x, high + 0.06, from], [x, high + 0.06, to], 0.14, 0.14, CREAM));
    return parts;
  }

  // The plank edges: boards on edge with their grain and joins, held by straight
  // iron stakes driven in outside them, level with the top of the wood.
  const THICK = 1.1, BOARD = 1.05;
  function planks(rnd) {
    const { BED, ROT, FORK } = M, parts = [];
    // Each straight run of edge: along x or z, at the middle of its row of cells,
    // from one end to the other, with which side is outside.
    const runs = [
      ['x', BED.z0 + 0.5, BED.x0, BED.x1 + 1, -1],
      ['x', BED.z1 + 0.5, BED.x0, ROT[0] - 1.5, 1], ['x', BED.z1 + 0.5, ROT[1] + 1.5, BED.x1 + 1, 1],
      ['z', BED.x0 + 0.5, BED.z0, BED.z1 + 1, -1],
      ['z', BED.x1 + 0.5, BED.z0, BED.z1 + 1, 1],
    ];
    for (const [way, at, from, to, outside] of runs) {
      const point = (along, across, y) => (way === 'x' ? [along, y, at + across] : [at + across, y, along]);
      const box = (along, across, y, long, high, wide, color) => {
        parts.push(slab(way === 'x' ? long : wide, high, way === 'x' ? wide : long, point(along, across, y), [0, 0, 0], color));
      };
      const boards = Math.max(1, Math.round((to - from) / 11)), each = (to - from) / boards;
      for (let b = 0; b < boards; b++) {
        const mid = from + each * (b + 0.5), tone = [WOOD, 0x443422, 0x52402c][Math.floor(rnd() * 3)];
        box(mid, 0, BOARD / 2, each - 0.08, BOARD, THICK, tone);
        box(mid, 0, BOARD + 0.02, each - 0.2, 0.04, THICK - 0.14, WOOD_LIT);
        // Grain on top and on the faces.
        for (let g = 0; g < 5; g++) {
          const long = 1 + rnd() * 2.5, along = mid + (rnd() - 0.5) * Math.max(0, each - long - 0.4);
          box(along, (rnd() - 0.5) * 0.4, BOARD + 0.05, long, 0.02, 0.05, WOOD_DARK);
          box(along, 0, 0.2 + rnd() * 0.7, long, 0.06, THICK + 0.02, WOOD_DARK);
        }
        for (const end of [-1, 1]) for (const y of [0.3, 0.75]) box(mid + end * (each / 2 - 0.4), 0, y, 0.14, 0.14, THICK + 0.08, IRON);
      }
      const braces = Math.max(2, Math.round((to - from) / 6) + 1);
      for (let k = 0; k < braces; k++) {
        const along = from + 0.35 + ((to - from - 0.7) * k) / (braces - 1), out = outside * (THICK / 2 + 0.17);
        // None where the fork leans.
        if (way === 'z' && outside < 0 && Math.abs(along - FORK.z - 0.5) < 2) continue;
        parts.push(...rod(point(along, out, 0), point(along, out, BOARD + 0.08), 0.18, 0.18, IRON),
          ...rod(point(along, out, 0.25), point(along, out, 0.65), 0.22, 0.22, RUST));
      }
    }
    return parts;
  }

  // A length of the south edge that has rotted clean away: ragged stumps of the
  // boards either side, soft black wood and moss, and crumbs of it all about.
  // Nothing is left overhead.
  function rot(rnd) {
    const { BED, ROT } = M, parts = [], z = BED.z1 + 0.5;
    const left = ROT[0] - 1.5, right = ROT[1] + 1.5;
    // Each stump from its whole end toward the gap, stepping down in splinters.
    for (const [end, edge, into] of [[left, ROT[0], 1], [right, ROT[1], -1]]) {
      const outline = [[end, 0], [edge + into * 0.5, 0], [edge + into * 0.15, 0.2], [edge + into * 0.4, 0.3], [edge - into * 0.15, 0.44],
        [edge - into * 0.05, 0.7], [edge - into * 0.55, 0.62], [edge - into * 0.7, BOARD], [end, BOARD]];
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: THICK, bevelEnabled: false });
      parts.push(shape(geo, [0, 0, z - THICK / 2], [0, 0, 0], undefined, WOOD));
      // Punky wood on the broken end, and moss on what is left of the top.
      for (let k = 0; k < 16; k++) {
        const y = 0.05 + rnd() * 0.75, x = edge + into * (0.35 - y * 0.9 + rnd() * 0.25);
        parts.push(lump(rnd, 0.11 + rnd() * 0.12, [x, y, z + (rnd() - 0.5) * THICK], [0x2a180c, 0x1c1008, 0x5a3c1c][k % 3], [1.2, 0.8, 1], 0.9, 0));
        if (k < 7) parts.push(...rod([x, y, z + (rnd() - 0.5) * THICK], [x + into * (0.25 + rnd() * 0.4), y + rnd() * 0.15, z + (rnd() - 0.5) * THICK], 0.07, 0.01, 0x7a5a30));
        if (k < 6) {
          parts.push(lump(rnd, 0.14 + rnd() * 0.1, [edge - into * (0.8 + rnd() * 1.2), BOARD + 0.02, z + (rnd() - 0.5) * 0.8],
            rnd() > 0.5 ? 0x33461c : 0x435628, [1.3, 0.35, 1.3], 0.9, 0));
        }
      }
    }
    // The dark, crumbled foot of the board, no higher than a man's boot.
    for (let k = 0; k < 40; k++) {
      const x = ROT[0] + 0.2 + rnd() * (ROT[1] - ROT[0] - 0.4), dz = (rnd() - 0.5) * (THICK + 0.3);
      parts.push(lump(rnd, 0.1 + rnd() * 0.14, [x, 0.02, z + dz], [0x1c1008, 0x2a180c, 0x24301a][k % 3], [1.8, 0.3, 1.2], 0.9, 0));
    }
    // Flakes and long splinters of it, lying flat, thickest in the gap.
    for (let k = 0; k < 60; k++) {
      const x = ROT[0] - 0.4 + rnd() * 4.8, out = (rnd() > 0.35 ? 1 : -1) * rnd() * rnd() * 2.4;
      parts.push(slab(0.25 + rnd() * 0.75, 0.05 + rnd() * 0.07, 0.07 + rnd() * 0.1, [x, 0.05 + rnd() * 0.08, z + out],
        [0, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 0.3], [0x4a3218, 0x6a4a24, 0x2c1c0c][k % 3]));
    }
    return parts;
  }

  // The garden fork leaning on the west planks: its grip on the lawn, its tines
  // down in the soil inside.
  function gardenFork() {
    const { FORK } = M, ASH = 0x7a542a, STEEL = 0x646c68, SHINE = 0x98a29c, GRIP = 0x7a2418, z = FORK.z + 0.5;
    const grip = [FORK.grip[0], FORK.grip[1], z], head = [FORK.heel[0], FORK.heel[1], z];
    const along = (t) => grip.map((v, k) => v + (head[k] - v) * t);
    const parts = [
      // A D-shaped grip flat on the lawn.
      ...rod([grip[0] - 1.1, 0.3, z - 0.8], [grip[0] - 1.1, 0.3, z + 0.8], 0.28, 0.28, GRIP, true),
      ...[-0.8, 0.8].flatMap((side) => rod([grip[0] - 1.1, 0.3, z + side], [grip[0], 0.35, z + side * 0.15], 0.2, 0.2, STEEL, true)),
      ...rod(grip, along(0.86), 0.38, 0.42, ASH, true),
      ...rod(along(0.06), along(0.2), 0.42, 0.42, GRIP, true),
      ...rod([grip[0] + 0.4, grip[1] + 0.42, z + 0.1], [head[0] - 1.4, head[1] + 0.22, z + 0.1], 0.05, 0.05, 0x9a7440),
      ...rod(along(0.86), head, 0.36, 0.3, STEEL, true),
      // The crossbar, and four tines going down into the bed.
      ...rod([head[0], head[1], z - 1.25], [head[0], head[1], z + 1.25], 0.3, 0.3, STEEL, true),
    ];
    for (const side of [-1.2, -0.4, 0.4, 1.2]) {
      const bend = [head[0] + 1.6, head[1] - 0.45, z + side], tip = [head[0] + 2.9, 0, z + side];
      parts.push(...rod([head[0], head[1], z + side], bend, 0.2, 0.17, STEEL, true), ...rod(bend, tip, 0.17, 0.04, STEEL, true),
        ...rod([head[0], head[1] + 0.18, z + side], [bend[0], bend[1] + 0.16, bend[2]], 0.04, 0.04, SHINE));
    }
    return parts;
  }

  // An empty terracotta pot about its foot.
  function emptyPot() {
    const CLAY = 0x7e4a30;
    return [
      shape(new THREE.CylinderGeometry(1.5, 1.05, 2.4, 24, 1, true), [0, 1.2, 0], [0, 0, 0], undefined, CLAY),
      shape(new THREE.TorusGeometry(1.52, 0.2, 8, 32), [0, 2.4, 0], [PI / 2, 0, 0], undefined, 0x8a5438),
      shape(new THREE.CylinderGeometry(1.3, 1.3, 0.05, 24), [0, 1.9, 0], [0, 0, 0], undefined, 0x24140a),
    ];
  }

  // A gardening glove lying flat, fingers to the north.
  function glove() {
    const CANVAS = 0x44566a, HIDE = 0x5a3a20, parts = [
      soft(1.7, 0.5, 1.9, 0.22, [0, 0.25, 0], [0, 0, 0], CANVAS),
      slab(1.2, 0.06, 1.1, [0, 0.52, -0.1], [0, 0, 0], HIDE),
      soft(1.9, 0.6, 0.7, 0.18, [0, 0.3, 1.25], [0, 0, 0], HIDE),
      ...rod([0.7, 0.25, 0.1], [1.6, 0.22, -0.7], 0.3, 0.24, CANVAS, true),
    ];
    for (const [x, long] of [[-0.62, 1.2], [-0.2, 1.5], [0.22, 1.45], [0.64, 1.1]]) {
      parts.push(...rod([x, 0.25, -0.8], [x * 1.15, 0.22, -0.8 - long], 0.23, 0.2, CANVAS, true));
    }
    return parts;
  }

  // A hand rake, its prongs down.
  function handRake() {
    const parts = [...rod([-2.4, 0.4, 0], [0.2, 0.55, 0], 0.4, 0.34, 0x2e5a4a, true), ...rod([0.2, 0.55, 0], [1.5, 0.7, 0], 0.17, 0.17, 0x646c68)];
    for (const z of [-0.65, 0, 0.65]) {
      parts.push(...rod([1.5, 0.7, 0], [2, 0.75, z], 0.14, 0.12, 0x646c68), ...rod([2, 0.75, z], [2.7, 0.55, z], 0.12, 0.1, 0x646c68),
        ...rod([2.7, 0.55, z], [2.85, 0.02, z], 0.1, 0.03, 0x646c68));
    }
    return parts;
  }

  // A packet of seeds dropped flat, with a picture of what is in it.
  function packet(kind) {
    const parts = [slab(2.4, 0.1, 3.2, [0, 0.07, 0], [0, 0, 0], 0x6a6450), slab(2.4, 0.02, 0.7, [0, 0.13, -1.25], [0, 0, 0], 0x2e5a5a)];
    if (kind === 'tomato') {
      parts.push(ball(0.75, [0, 0.14, 0.25], 0x8a2012, [1, 0.12, 1]), ball(0.3, [0.1, 0.22, -0.4], 0x36561e, [1.4, 0.15, 0.8]));
    } else {
      parts.push(shape(new THREE.ConeGeometry(0.38, 1.6, 10), [0, 0.16, 0.45], [PI / 2, 0, 0], [1, 1, 0.2], 0xa04a0c),
        ball(0.42, [0, 0.16, -0.5], 0x36561e, [1.2, 0.15, 0.9]));
    }
    return parts;
  }

  // The bag of compost, slumped on the lawn and spilling, with what was left
  // round it. About its own middle.
  function compost(rnd) {
    const SACK = 0x232a24, SACK_LIT = 0x313a30, SOIL = [0x2a1a0e, 0x3a2614, 0x1e120a];
    const bag = [soft(7.4, 2.6, 10, 1.25, [0, 1.35, 0], [0, 0, 0], SACK)];
    // Slumped and creased.
    for (let k = 0; k < 16; k++) {
      const x = (rnd() - 0.5) * 5, z = (rnd() - 0.5) * 7.4;
      bag.push(ball(1.2 + rnd() * 0.5, [x, 1.5 + rnd() * 0.35, z], SACK, [1.2, 0.65, 1.2]));
    }
    for (let k = 0; k < 18; k++) {
      const x = (rnd() - 0.5) * 6, z = (rnd() - 0.5) * 8.6;
      bag.push(...rod([x, 2.75 + rnd() * 0.2, z], [x + (rnd() - 0.5) * 2, 2.6 + rnd() * 0.25, z + (rnd() - 0.5) * 2], 0.07, 0.03, SACK_LIT));
    }
    // The sealed end, crimped, and the torn one.
    for (let x = -3.3; x <= 3.3; x += 0.55) {
      bag.push(slab(0.3, 0.5, 0.8, [x, 0.9, -5.1], [0, (rnd() - 0.5) * 0.4, 0], SACK_LIT));
      bag.push(slab(0.35, 0.2, 0.6 + rnd() * 0.9, [x, 1 + rnd() * 0.9, 5 + rnd() * 0.25], [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.6, 0], SACK_LIT));
    }
    // Its label: a sprout and the word.
    bag.push(slab(6.4, 0.16, 5, [0, 3.05, -0.4], [0, 0, 0], 0x6e6650), slab(6.4, 0.04, 0.55, [0, 3.16, -2.6], [0, 0, 0], 0x7a3018));
    for (const [c, r] of lettering('COMPOST')) bag.push(slab(0.21, 0.04, 0.34, [c * 0.21, 3.16, 0.9 + r * 0.34], [0, 0, 0], 0x14100c));
    bag.push(...rod([0, 3.18, -0.5], [0, 3.18, -1.7], 0.12, 0.12, 0x36561e),
      ball(0.75, [-0.65, 3.14, -1.6], 0x42662a, [1, 0.08, 0.55], [0, 0.5, 0]), ball(0.75, [0.65, 3.14, -1.75], 0x36561e, [1, 0.08, 0.55], [0, -0.5, 0]));
    const parts = placed(bag, [0, 0, -0.9], [0, 0.14, 0]);
    // Compost spilled from the torn end.
    for (let k = 0; k < 150; k++) {
      const out = rnd() * rnd() * 3.4, x = (rnd() - 0.5) * (6 - out);
      parts.push(lump(rnd, 0.16 + rnd() * 0.34, [x - 0.6, Math.max(0.05, 0.9 - out * 0.45) * rnd(), 4.2 + out], SOIL[k % 3], [1, 0.7, 1], 0.8, 0));
    }
    const put = (made, x, z, turn = 0) => parts.push(...placed(made, [x, 0, z], [0, turn, 0]));
    put(emptyPot(), -4.4, 4.2);
    put(placed(emptyPot(), [0, 0.8, 0]), -4.4, 4.2);
    put(placed(emptyPot(), [0, 1.05, 0], [0, 0, PI / 2 - 0.2]), 3.8, 5.4, 0.7);
    put(things.spade(rnd), 5, 2.4, 1.2);
    put(glove(), 4.4, -4.6, -0.5);
    put(placed(glove(), [0, 0.25, 0], [0.06, 0, 0]), 5, -3.4, 0.4);
    put(handRake(), -4.2, -4.4, 0.9);
    put(packet('tomato'), -4.5, -0.6, 0.35);
    put(packet('carrot'), -4.8, 1.4, -0.5);
    // A ball of twine.
    put([ball(0.85, [0, 0.8, 0], 0x6a5a36), ...[[0, 0], [0.9, 0.4], [1.9, -0.5], [0.4, 1.3]].map(([a, b]) => shape(
      new THREE.TorusGeometry(0.84, 0.06, 6, 24), [0, 0.8, 0], [a, b, 0], undefined, 0x8a7848)),
    ...rod([0.6, 0.3, 0.6], [2.2, 0.08, 0.2], 0.05, 0.05, 0x8a7848)], -2.6, 5.6);
    return parts;
  }

  // The sunflower in the back corner, far the tallest plant in the garden.
  function sunflower() {
    const GOLD = 0xa0780e, SEED = 0x2c1a0e, high = 13.5;
    const parts = [...rod([0, 0, 0], [0.4, high, 0], 0.55, 0.4, STEM)];
    for (const [y, heading] of [[2.5, 0.3], [4.6, 3.4], [6.8, 1.6], [8.8, 4.9], [10.6, 2.4]]) {
      parts.push(...placed(blade(heading, 4, 2.8, 1.4, LEAF_LIT, 0x5a7a40), [0.15, y, 0]));
    }
    const head = [];
    for (let p = 0; p < 22; p++) {
      const b = (p / 22) * PI * 2;
      head.push(ball(1, [Math.cos(b) * 2.6, 0, Math.sin(b) * 2.6], p & 1 ? GOLD : 0x8c640a, [1.15, 0.12, 0.4], [0, -b, 0]));
    }
    head.push(ball(1.85, [0, 0.15, 0], SEED, [1, 0.35, 1]));
    for (let k = 0; k < 90; k++) {
      const a = k * 2.4, r = Math.sqrt(k / 90) * 1.65;
      head.push(ball(0.12, [Math.cos(a) * r, 0.78, Math.sin(a) * r], 0x4a2e14));
    }
    return [...parts, ...placed(head, [0.4, high, 0.4], [0.9, 0, 0])];
  }

  // Mom's garden gnome.
  function gnome() {
    const COAT = 0x24406a, HAT = 0x7e2018, SKIN = 0x8a5a4a, BEARD = 0x80848a, BOOT = 0x2a1a12, GOLD = 0xa0780e;
    const face = 4.1, trunk = (top, bottom, h, y, color) => shape(new THREE.CylinderGeometry(top, bottom, h, 20), [0, y, 0], [0, 0, 0], undefined, color);
    return [
      ...[-0.6, 0.6].map((x) => ball(0.55, [x, 0.35, 0.35], BOOT, [1, 0.65, 1.5])),
      trunk(0.75, 1.35, 2.6, 1.9, COAT),
      trunk(1.16, 1.2, 0.3, 1.55, 0x1c1410),
      slab(0.4, 0.36, 0.12, [0, 1.55, 1.2], [0, 0, 0], GOLD),
      ...[-1, 1].flatMap((s) => rod([s * 0.7, 3, 0], [s * 1.5, 1.8, 0.5], 0.36, 0.28, COAT)),
      ...[-1, 1].map((s) => ball(0.3, [s * 1.55, 1.68, 0.55], SKIN)),
      ball(0.85, [0, face, 0], SKIN),
      ball(0.26, [0, face, 0.85], 0x7a3a30),
      ...[-0.34, 0.34].map((x) => ball(0.11, [x, face + 0.3, 0.76], 0x101010)),
      ball(0.8, [0, face - 0.75, 0.45], BEARD, [1.05, 1.15, 0.7]),
      ball(0.45, [0, face - 1.45, 0.55], BEARD, [1, 1.2, 0.6]),
      shape(new THREE.ConeGeometry(1, 2.5, 20), [0, face + 1.7, -0.1], [-0.12, 0, 0], undefined, HAT),
      shape(new THREE.CylinderGeometry(1.02, 1.02, 0.2, 20), [0, face + 0.48, 0], [-0.12, 0, 0], undefined, HAT),
    ];
  }

  // A wooden barrel sawn in half and stood on its bottom, wider at the cut,
  // hooped with iron and full of rain.
  function barrel() {
    const { r, high } = M.BARREL, parts = [], staves = 44, foot = r * 0.86;
    const lean = Math.atan2(r - foot, high), long = Math.hypot(r - foot, high), wide = (2 * PI * r) / staves + 0.06;
    for (let k = 0; k < staves; k++) {
      const stave = slab(wide, long, 0.5, [0, high / 2, (r + foot) / 2 - 0.25], [lean, 0, 0], [0x3e2a18, 0x342214, 0x46301c][k % 3]);
      parts.push(...placed([stave], [0, 0, 0], [0, (k / staves) * PI * 2, 0]));
    }
    const hoop = (y, out, thick, color) => shape(new THREE.TorusGeometry(out, thick, 8, 72), [0, y, 0], [PI / 2, 0, 0], undefined, color);
    for (const y of [1, high - 1]) parts.push(hoop(y, foot + ((r - foot) * y) / high, 0.26, IRON));
    // The sawn rim, pale where it was cut.
    parts.push(hoop(high, r - 0.25, 0.32, 0x5a4226));
    parts.push(shape(new THREE.CylinderGeometry(r - 0.5, r - 0.5, 0.1, 56), [0, high - 0.7, 0], [0, 0, 0], undefined, 0x142a36));
    for (const [x, z, out] of [[-1.6, 0.8, 1.5], [1.9, -1.2, 1], [0.5, 2.3, 0.7]]) {
      parts.push(shape(new THREE.TorusGeometry(out, 0.06, 6, 32), [x, high - 0.62, z], [PI / 2, 0, 0], undefined, 0x385664));
    }
    return parts;
  }

  // The plank leaned on the barrel's rim, with strips across it to climb by.
  function ramp() {
    const { foot, top, high, wide } = M.RAMP, dx = top[0] - foot[0], long = Math.hypot(dx, high), slope = Math.atan2(high, dx);
    const parts = [slab(long, 0.3, wide, [(foot[0] + top[0]) / 2, high / 2 - 0.16, foot[1]], [0, 0, slope], WOOD_LIT)];
    for (let t = 0.08; t < 1; t += 0.1) parts.push(slab(0.24, 0.16, wide, [foot[0] + dx * t, high * t + 0.06, foot[1]], [0, 0, slope], WOOD_DARK));
    // A brick under its middle.
    parts.push(slab(1.6, high * 0.42, 1.4, [foot[0] + dx * 0.55, high * 0.21, foot[1] - 0.4], [0, 0, 0], 0x5a2a1c));
    return parts;
  }

  const PLANTS = { carrot, cabbage, corn, lettuce, pumpkin, onion };
  const MAKE = { gnome, sunflower, compost, pot: things.pot, trowel: things.trowel, dandelion: things.dandelion };
  // A real garden gnome, lettuce, pumpkin and plant marker stand far over the men.
  const SCALE = { gnome: 1.55, lettuce: 1.5, pumpkin: 1.5, cabbage: 1.1, compost: 0.8 }, LABEL = 1.5;
  // The things that hide men, as `lying` built them.
  const hiding = [];

  function lying() {
    const rnd = window.Sim.seeded(21), parts = [];
    // Adds parts, and with `hides` notes them as one thing to hide behind.
    const add = (made, hides) => {
      if (hides) hiding.push(new THREE.Mesh(window.Models.kit.merge(made.filter((p) => !p.soft))));
      parts.push(...made);
    };
    for (const [kind, x, z, wide, deep] of M.PLANTS) {
      add(placed(PLANTS[kind](rnd), [x + wide / 2, 0, z + deep / 2], [0, 0, 0], SCALE[kind] || 1), M.HIDERS.includes(kind));
    }
    for (const [from, upTo] of M.TRELLIS.runs) add(placed(trellis(rnd, upTo - from), [from, 0, M.TRELLIS.z + 0.5]), true);
    for (const [kind, x, z] of M.THINGS) add(placed(MAKE[kind](rnd), [x, 0, z], [0, 0, 0], SCALE[kind] || 1), M.HIDERS.includes(kind));
    for (const [kind, x, z] of M.STAKES) add(placed(stake(kind), [x + 0.5, 0, z + 0.5], [0, 0, 0], LABEL), true);
    // One carrot lies pulled up where it grew.
    M.PULLED.forEach(([x, z], k) => add(placed(pulled(), [x + 1.6, 0, z + 1.4], [0, k ? 2.6 : 0, 0], k ? 0.65 : 0.75)));
    add(placed(bone(rnd), [M.BONE.x, 0, M.BONE.z], [0, M.BONE.turn, 0]));
    add(planks(rnd));
    add(rot(rnd));
    add(gardenFork());
    add(magazine(), true);
    const { BARREL, DEN } = M;
    add(placed(barrel(), [BARREL.x, 0, BARREL.z]), true);
    add(ramp());
    const den = [...window.YardArt.mirrored(things.dogHouse(rnd)), ...window.YardArt.mirrored(window.KiteModels.kiteDen(rnd))];
    add(placed(den, [DEN.x, 0, DEN.z]), true);
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => !p.soft)), gritty());
    mesh.castShadow = mesh.receiveShadow = true;
    // The dark under what rests on the ground, as yardart.js lays it.
    const contact = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => p.soft)),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4 }));
    contact.renderOrder = -1;
    return new THREE.Group().add(mesh, contact, fence(W, M.FENCE));
  }

  // Tilled soil in the bed, ridged along each row from edge to edge; outside it
  // the lawn and its ways are the game's own.
  function paint(picture, area, ink) {
    for (let py = area.y; py < area.y + area.h; py++) {
      for (let px = area.x; px < area.x + area.w; px++) {
        const x = (px + 0.5) / PPT, z = (py + 0.5) / (PPT * SIN);
        if (!M.inBed(x, z)) continue;
        const grain = noise(px * 0.28, py * 0.28), fine = hash(px, py), patch = fbm(x * 0.3, z * 0.3);
        let c = mix([42, 27, 18], [54, 35, 22], patch);
        for (const [, row, , , , deep] of M.ROWS) {
          // The ridge under the row, lit on its north side, dark below.
          const off = z - (row + deep / 2) + (noise(x * 0.9, row) - 0.5) * 0.18, half = deep / 2 + 0.35;
          if (Math.abs(off) < half) c = off < -0.1 ? mix(c, [76, 52, 32], 0.6) : off > half - 0.3 ? [24, 15, 10] : mix(c, [60, 40, 25], 0.5);
        }
        // Rake lines between the rows.
        if (Math.sin(z * 11 + noise(x * 0.6, z) * 2) > 0.86) c = mix(c, [24, 16, 10], 0.5);
        if (fbm(x * 2.4, z * 2.4) > 0.66) c = mix(c, [28, 18, 12], 0.7);
        const shade = 0.86 + grain * 0.24 + (fine - 0.5) * 0.22;
        picture[(py - area.y) * area.w + px - area.x] = ink(...c.map((v) => Math.min(255, Math.round(v * shade))));
      }
    }
  }

  // ---------- the GameToy ----------
  // A handheld of our own: broad and blue, a dial on the left, three amber
  // buttons on the right, and its name under the screen.
  function gameToy() {
    const BODY = 0x2a4a80, TRIM = 0x15141a, parts = [
      soft(5.2, 0.8, 3, 0.35, [0, 0.4, 0], [0, 0, 0], BODY),
      slab(2.6, 0.06, 1.8, [0, 0.82, -0.3], [0, 0, 0], TRIM),
      slab(2.2, 0.06, 1.45, [0, 0.85, -0.3], [0, 0, 0], 0x4a5e4a),
      // A little figure frozen on the screen.
      ...[[-0.3, 0.1], [-0.3, -0.1], [-0.1, 0.1], [0.4, 0.35], [0.6, 0.35], [0.8, 0.35]]
        .map(([x, z]) => slab(0.18, 0.04, 0.18, [x, 0.89, z - 0.4], [0, 0, 0], 0x1e2c1e)),
      shape(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 24), [-1.9, 0.86, -0.15], [0, 0, 0], undefined, TRIM),
      ball(0.2, [-1.9, 0.98, -0.4], 0x6a6478, [1, 0.5, 1]),
      ...[[1.65, 0.2], [1.95, -0.2], [2.25, -0.6]].map(([x, z]) => ball(0.22, [x, 0.84, z], 0x9a6a14, [1, 0.55, 1])),
      ...[0, 1, 2].map((k) => slab(0.5, 0.04, 0.1, [2, 0.82, 0.6 + k * 0.22], [0, -0.4, 0], TRIM)),
    ];
    for (const [c, r] of lettering('GAMETOY')) parts.push(slab(0.11, 0.04, 0.13, [c * 0.11, 0.83, 1 + r * 0.13], [0, 0, 0], 0x8a8a96));
    return parts;
  }

  // Carried over their heads on its long edge, its face toward us: laid flat, it
  // hides one of the two under it, and it seems to float or to be stood on.
  const HEADINGS = 32, HEIGHT = 3.2, EDGE = 1.2, art = new Map();
  // The GameToy as a sprite, lying along `heading` at height `y`, or `upright` on
  // its edge about that height, tipped end down by `tip`; made the first time it
  // is asked for.
  function sprite(baker, heading, y, tip, upright) {
    let k = ((Math.round((heading / (PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
    // Heading west, it is turned end for end, or its face would be upside down.
    if (upright && k > HEADINGS / 2) k -= HEADINGS / 2;
    const key = `${k}/${y}/${tip}/${upright}`;
    if (!art.has(key)) {
      const flat = upright ? placed(placed(gameToy(), [0, -0.4, 0]), [0, 0, 0], [EDGE, 0, 0]) : gameToy();
      const tipped = placed(flat, [0, 0, 0], [0, 0, -tip * 1.3]);
      const parts = placed(tipped, [0, y, 0], [0, (k / HEADINGS) * PI * 2 - PI / 2, 0]);
      const mesh = new THREE.Mesh(window.Models.kit.merge(parts), window.Models.kit.solid);
      mesh.castShadow = mesh.receiveShadow = true;
      art.set(key, baker.sprite(mesh, 240, 460, 120, 400, 0));
    }
    return art.get(key);
  }

  const dunk = (state) => state.mission?.steps?.[0]?.find((g) => g.type === 'dunk');
  const UP = ['climbing', 'dropping'];

  // The GameToy and its shadow, to be drawn among the men: lying, under them all;
  // carried, just behind those carrying it.
  function covers(state, baker) {
    const goal = dunk(state);
    if (!goal || goal.step === 'sunk') return [];
    const { toy } = goal, x = Math.round(toy.x * PPT), y = Math.round(toy.z * PPT * SIN);
    const up = UP.includes(goal.step), carried = goal.step === 'carried';
    // Half tiles of height, so that few sprites are made on the way up. Dropping,
    // it comes down from over their heads into the water.
    const height = up ? Math.round((toy.lift + HEIGHT * (1 - (toy.sink || 0))) * 2) / 2 : carried ? HEIGHT : 0;
    // Tilted up the plank, then end down into the water.
    const tip = up ? Math.round(((toy.tipped || 0) - (toy.tilt || 0) / 1.3) * 5) / 5 : 0;
    const made = sprite(baker, toy.heading, height, tip, up || carried);
    let order = 0;
    // Behind those carrying it, so that their helmets and raised hands are over
    // its lower edge, on the ground or up the plank.
    if (carried) order = Math.min(...goal.bearers.map((id) => Math.round(state.units.find((u) => u.id === id).z * PPT * SIN))) - 1;
    else if (up) order = Math.round((M.BARREL.z + M.BARREL.r) * PPT * SIN) - 1;
    const row = up ? Infinity : y;
    return [{ x, y, row, shadow: made.shadow, layers: [] }, { x, y: order, row, layers: [[made.body, 0, y - order]] }];
  }

  window.Scenes.bed = {
    dressing: () => ({}),
    daisies: false,
    paint,
    lying,
    boxes: () => [[0, 0, W, H]],
    occluders: () => hiding.splice(0),
    covers,
    // How high up the leaning fork a man crossing it is, in screen pixels.
    lift: (state, u) => {
      const { FORK } = M, { grip, top, heel } = FORK;
      if (Math.abs(u.z - FORK.z - 0.5) > 0.8 || u.x <= grip[0] || u.x >= heel[0] + 1) return 0;
      const h = u.x < top[0] ? (top[1] * (u.x - grip[0])) / (top[0] - grip[0]) : (top[1] * (heel[0] + 1 - u.x)) / (heel[0] + 1 - top[0]);
      return Math.round(h * PPT * Math.cos(0.9));
    },
    // Up the plank, a man is drawn where one further north would be, but is in
    // front of the barrel.
    inside: (state, u) => {
      const goal = dunk(state);
      const up = goal && (UP.includes(goal.step) || goal.step === 'sunk') && goal.bearers.includes(u.id);
      return up ? M.BARREL.z + M.BARREL.r : undefined;
    },
  };
})();
