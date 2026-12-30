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

  // The string lying where it fell: one line wandering through `points` ([x, z]),
  // with a bow every few tiles. It lies flat, so it is drawn with the ground.
  function stringLine(points) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.05, z)));
    const parts = [shape(new THREE.TubeGeometry(curve, points.length * 40, 0.045, 6), [0, 0, 0], undefined, undefined, STRING)];
    const bows = Math.floor(curve.getLength() / 4);
    for (let k = 1; k < bows; k++) {
      const at = curve.getPointAt(k / bows), along = curve.getTangentAt(k / bows);
      const bow = [-1, 1].map((side) => paper([[0, 0], [side * 0.32, -0.22], [side * 0.32, 0.22]], side < 0 ? RED : OCHRE, 0.07));
      parts.push(...placed(bow, [at.x, 0, at.z], [0, -Math.atan2(along.z, along.x), 0]));
    }
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts), window.Models.kit.solid);
    mesh.receiveShadow = true;
    return mesh;
  }
  window.Study.stringLine = stringLine;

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
