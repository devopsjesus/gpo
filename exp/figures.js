// What goes with a figure on screen: the way it is turned, the base it stands
// on, where its barrel ends, and the flash from it.
(function () {
  const { PPT, SIN, COS, ink } = window.Pixels;

  // Model rotation for each of 8 facings. The tilted camera flattens ground
  // angles, so diagonals are turned to land on a true 45 degrees on screen,
  // where straight parts such as rifles step evenly.
  const DIAGONAL = Math.atan(SIN);
  const facing = (dir) => [0, DIAGONAL, Math.PI / 2, Math.PI - DIAGONAL,
    Math.PI, Math.PI + DIAGONAL, Math.PI * 1.5, Math.PI * 2 - DIAGONAL][dir];

  // The moulded octagon a soldier stands on. It is measured in screen pixels so
  // its sides land on flat, upright and 45 degree pixel lines. It never turns
  // with him, so it looks the same in every facing and simply slides along.
  function plate(half, material, top = 0.62) {
    const deep = Math.round(half * SIN), cut = Math.round(half * 0.5), RISE = 2;
    const ring = (inset, rise) => {
      // The extra fifth of a pixel keeps edge pixels from falling either way.
      const a = half + 0.2 - inset, b = deep + 0.2 - inset, c = cut - inset * 0.6;
      return [[a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b], [a, c - b]]
        .map(([x, z]) => [x / PPT, rise / (PPT * COS), z / (PPT * SIN)]);
    };
    const rings = [ring(0, 0), ring(0, RISE / 2), ring(1, RISE)];
    const position = [], color = [];
    // Vertex shades: the flat top is darkest, so boots stand out against it.
    const face = (points, shade) => {
      for (let i = 1; i < points.length - 1; i++) {
        for (const p of [points[0], points[i + 1], points[i]]) {
          position.push(...p);
          color.push(shade, shade, shade);
        }
      }
    };
    for (let level = 0; level < 2; level++) {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        face([rings[level][i], rings[level][j], rings[level + 1][j], rings[level + 1][i]], level ? 1 : 0.8);
      }
    }
    face(rings[2], top);
    face([...rings[0]].reverse(), 0.8); // underside, seen once he is knocked over
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // Muzzle flash, drawn pixel by pixel: a burst, a breaking flame, then smoke.
  // The flame is drawn pointing east and south-east; quarter turns give the other
  // six facings. It is a ragged, forked tongue: pinched at the muzzle and uneven.
  const FLASH_INK = {
    W: 0xfff6c8, Y: 0xffd030, O: 0xff8a1e, R: 0xc4401a, s: 0x9c9684, d: 0x726c5e,
  };
  const FLASH = [
    {
      east: { left: 0, top: -3, rows: [
        '......R.......',
        '...OO..OOR....',
        '.OYYYOOO......',
        'WWWWYYYYOOOOOR',
        '.OYWYYOO......',
        '..ROO.OOOR....',
        '...R..........',
      ] },
      diagonal: { left: 0, top: 0, rows: [
        'W..........',
        '.WO........',
        '.OWYO.O....',
        '..YWYO.O...',
        '..OYYYO.R..',
        '..O.YYOO...',
        '...O.OOOO..',
        '....O..OOO.',
        '.....R..OO.',
        '.........O.',
        '..........R',
      ] },
    },
    {
      east: { left: 1, top: -1, rows: [
        '......OOR..',
        'O...YYOOOOR',
        '.....ROO...',
      ] },
      diagonal: { left: 1, top: 1, rows: [
        'O........',
        '.........',
        '..YO.O...',
        '..OYO....',
        '...OYO...',
        '..R.OOO..',
        '.....OOR.',
        '......O..',
        '........R',
      ] },
    },
  ];
  // Smoke hangs ahead of the muzzle and does not turn with the barrel.
  const SMOKE = { left: -2, top: -2, rows: ['.ss..', '.ds.s', 'sdd..', '..d..'] };
  const RANK = { d: 1, s: 2, R: 3, O: 4, Y: 5, W: 6 };

  // Screen step along a levelled barrel for each facing, from south (0)
  // anticlockwise on screen: SE, E, NE, N and so on.
  const STEP = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];

  // Screen offset, in game pixels, of a model point from a sprite's anchor.
  const project = (p) => [p.x * PPT, p.z * PPT * SIN - p.y * PPT * COS];

  // Finds the end of a barrel on the finished sprite, so the flash sits on it
  // however the pixels fell. `near` is roughly where the muzzle projects to.
  // Returns the first pixel past each pixel-wide line of the barrel.
  function bore(sprite, near, dir) {
    const [dx, dy] = STEP[dir], diagonal = dx !== 0 && dy !== 0, turn = dx * dy;
    const lane = (x, y) => (diagonal ? x - turn * y : dx ? y : x);
    const along = (x, y) => x * dx + y * dy;
    const unit = diagonal ? 2 : 1; // how much `along` grows per pixel of a line
    const nx = near[0] - 0.5, ny = near[1] - 0.5, end = along(nx, ny), middle = lane(nx, ny);
    const lines = new Map();
    for (let j = 0; j < sprite.h; j++) {
      for (let i = 0; i < sprite.w; i++) {
        if (!sprite.pix[j * sprite.w + i]) continue;
        const x = sprite.x + i, y = sprite.y + j, l = lane(x, y), a = along(x, y), past = a - end;
        if (Math.abs(l - middle) > 3.5 || past < -7 * unit || past > 1.5 * unit) continue;
        const line = lines.get(l) || lines.set(l, { behind: 0, tip: a }).get(l);
        if (past < -2 * unit) line.behind++;
        line.tip = Math.max(line.tip, a);
      }
    }
    // A barrel line runs on behind the muzzle; stray pixels do not.
    const found = [...lines].filter(([, line]) => line.behind >= 3).sort((a, b) => a[0] - b[0]);
    if (!found.length) return [[Math.floor(near[0]), Math.floor(near[1])]];
    const tip = Math.max(...found.map(([, line]) => line.tip));
    return found.map(([l]) => {
      let a = tip + 1;
      if (!diagonal) return dx ? [a * dx, l] : [l, a * dy];
      if ((a + l) % 2 !== 0) a++;
      return [(dx * a + l) / 2, (turn * (dx * a - l)) / 2];
    });
  }

  // `mouth` is what `bore` returned, moved to where the sprite is drawn.
  function muzzleFlash(plot, mouth, dir, age) {
    const smoke = age === 2;
    const art = smoke ? SMOKE : FLASH[age] && FLASH[age][dir % 2 ? 'diagonal' : 'east'];
    if (!art) return;
    const turns = smoke ? 0 : dir % 2 ? ((9 - dir) / 2) % 4 : ((10 - dir) / 2) % 4;
    const [dx, dy] = STEP[dir], reach = smoke ? (dir % 2 ? 5 : 7) : 0;
    const pixels = new Map();
    const put = (x, y, c) => {
      const key = `${x},${y}`, old = pixels.get(key);
      if (!old || RANK[c] > RANK[old[2]]) pixels.set(key, [x, y, c]);
    };
    // Centred on the barrel's middle line, or both middle lines when it is an
    // even number of pixels wide.
    const centre = mouth.slice((mouth.length - 1) >> 1, (mouth.length >> 1) + 1);
    for (const [x, y] of centre) {
      art.rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === '.') continue;
          let px = art.left + i, py = art.top + j;
          for (let t = 0; t < turns; t++) [px, py] = [-py, px];
          put(x + dx * reach + px, y + dy * reach + py, row[i]);
        }
      });
    }
    // The root of the flame is exactly as wide as the barrel.
    if (age === 0) {
      for (const [x, y] of mouth) {
        put(x, y, 'Y');
        put(x + dx, y + dy, 'O');
      }
    }
    for (const [x, y, c] of pixels.values()) plot(x, y, ink(FLASH_INK[c]));
  }

  window.Figures = { facing, plate, project, bore, muzzleFlash };
})();
