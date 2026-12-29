// 8-bit sprite renderer. Models are rendered once into palette-indexed sprites,
// and each frame is assembled in software from those, as a 256-colour 2D game
// would: copy the ground, darken shadows through a lookup table, stack sprites.
(function () {
  const { W, H, WATER, BRIDGE } = window.Sim;
  const Models = window.Models;
  const PPT = 32; // game pixels per tile
  const PITCH = 0.9, SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const DIRS = 8, WALK = 8;
  const FRAME = 1 / 12; // seconds each shooting frame is held
  const SHOT = ['kick', 'settle', 'smoke'];
  const COLORS = { green: 0x78a83a, tan: 0xccb88c };
  const GREEN_PLASTIC = 0x66862e; // what the green men are moulded in
  const TAN_LIGHT = 1.65; // how much paler a tan man is than a green one
  const TAN_SHADE = 1.35; // above 1 deepens a tan man's shadows, keeping his lights
  const SIGHT_INK = { move: 0xf4f0dc, fire: 0xff3018, far: 0xffc83c };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  const plastic = (color) =>
    new THREE.MeshPhongMaterial({ color, specular: 0x1c1c14, shininess: 16, flatShading: true, vertexColors: true });
  const MAT = { green: plastic(COLORS.green), tan: plastic(COLORS.tan) };

  // ---------- palette ----------
  // The game's own 256 colours: sixteen ramps of sixteen shades. Index 0 is clear.
  const RAMPS = [
    0xc8c8c0, 0xaaa290, 0x7a8a52, 0x94905a, 0x426c48, 0x668240, 0x9ccc50, 0x80a042,
    0xe4762e, 0xb44c28, 0xa48464, 0xa2724a, 0xccb88c, 0x4a78a8, 0xffb434, 0xfff0a4,
  ];
  const palette = [];
  for (const base of RAMPS) {
    for (let s = 0; s < 16; s++) {
      const k = (s + 0.4) / 12.5, wash = Math.max(0, k - 1) * 0.9;
      palette.push([16, 8, 0].map((shift) => {
        const v = Math.min(255, ((base >> shift) & 255) * Math.min(1, k));
        return Math.round(v + (255 - v) * wash);
      }));
    }
  }
  palette[0] = [0, 0, 0];
  // The ramps hold no true red. The darkest step of most ramps is the same
  // near-black, so four of those become reds (for toy bricks), and one near-white
  // becomes the pure red of the sight.
  [[120, 14, 10], [158, 22, 14], [196, 34, 20], [228, 62, 40]].forEach((red, i) => { palette[16 * (i + 1)] = red; });
  palette[255] = [255, 28, 20];

  // Nearest palette entry for every 5-bit colour, so lookups are instant.
  const cube = new Uint8Array(32768);
  for (let i = 0; i < 32768; i++) {
    const r = ((i >> 10) << 3) + 4, g = (((i >> 5) & 31) << 3) + 4, b = ((i & 31) << 3) + 4;
    let best = 1, low = Infinity;
    for (let p = 1; p < 256; p++) {
      const c = palette[p];
      const d = 3 * (r - c[0]) ** 2 + 4 * (g - c[1]) ** 2 + 2 * (b - c[2]) ** 2;
      if (d < low) { low = d; best = p; }
    }
    cube[i] = best;
  }
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const nearest = (r, g, b) => cube[((clamp255(r) >> 3) << 10) | ((clamp255(g) >> 3) << 5) | (clamp255(b) >> 3)];
  const ink = (hex) => nearest((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);

  const table = (change) => Uint8Array.from(palette, (c, i) => (i ? nearest(...c.map(change)) : 0));
  const DARKEN = table((v) => Math.round(v * 0.55));
  const DIM = table((v) => Math.round(v * 0.8));
  const HIGHLIGHT = table((v, k) => Math.round(v * 0.6 + [255, 240, 140][k] * 0.4));
  // Little-endian RGBA for putImageData.
  const SCREEN = Uint32Array.from(palette, ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0);

  // Tan men are the green men recoloured step for step, so they are moulded
  // alike. Pale plastic washes its own shading out, so theirs is stretched.
  const TAN_SWAP = (() => {
    const first = 16 * RAMPS.indexOf(COLORS.tan), tans = palette.slice(first, first + 16);
    const bright = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
    const PEAK = 200; // about the brightest a tan man gets
    return Uint8Array.from(palette, (c, i) => {
      if (!i) return 0;
      const want = PEAK * Math.min(1, (bright(c) * TAN_LIGHT) / PEAK) ** TAN_SHADE;
      const gap = (tan) => Math.abs(bright(tan) - want);
      return first + tans.reduce((best, tan, k) => (gap(tan) < gap(tans[best]) ? k : best), 0);
    });
  })();

  // Converts rendered RGBA to palette indices with a little ordered dithering.
  // The pattern is fixed to the image, so it moves with the picture.
  function toIndices(data, w, h, dither = 14) {
    const out = new Uint8Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const j = i * 4;
        if (!data[j + 3]) continue;
        const t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * dither;
        const l = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
        const tone = (v) => Math.round(l + (v - l) * 0.85 + t);
        out[i] = nearest(tone(data[j]), tone(data[j + 1]), tone(data[j + 2]));
      }
    }
    return out;
  }

  // Tidies a sprite as a pixel artist would: no loose specks, one-pixel whiskers,
  // pinholes or lone pixels that are far lighter or darker than their neighbours.
  function tidy(pix, w, h) {
    const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    const sides = [-1, 1, -w, w];
    const inner = (i) => i % w > 0 && i % w < w - 1 && i >= w && i < w * (h - 1);
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < pix.length; i++) {
      if (!pix[i] || seen[i]) continue;
      const group = [i];
      seen[i] = 1;
      for (let k = 0; k < group.length; k++) {
        if (!inner(group[k])) continue;
        for (const d of around) {
          const j = group[k] + d;
          if (pix[j] && !seen[j]) {
            seen[j] = 1;
            group.push(j);
          }
        }
      }
      if (group.length < 8) for (const j of group) pix[j] = 0;
    }
    for (let i = 0; i < pix.length; i++) {
      if (!pix[i] || !inner(i)) continue;
      let friends = 0;
      for (let k = 0; k < 8 && friends < 2; k++) if (pix[i + around[k]]) friends++;
      if (friends < 2) pix[i] = 0;
    }
    const near = [0, 0, 0, 0];
    for (let i = w; i < w * (h - 1); i++) {
      if (!pix[i - 1] || !pix[i + 1] || !pix[i - w] || !pix[i + w] || !inner(i)) continue;
      // The four beside it, from darkest to lightest.
      for (let k = 0; k < 4; k++) {
        const c = pix[i + sides[k]];
        let at = k;
        while (at && LUMA[near[at - 1]] > LUMA[c]) { near[at] = near[at - 1]; at--; }
        near[at] = c;
      }
      const own = pix[i] ? LUMA[pix[i]] : null;
      if (own === null || own > LUMA[near[3]] + 150 || own < LUMA[near[0]] - 150) pix[i] = near[1];
    }
    return pix;
  }
  const LUMA = Uint16Array.from(palette, ([r, g, b]) => 3 * r + 6 * g + b);

  // Cuts a layer down to its used pixels and remembers the anchor offset.
  function crop(pixels, w, h, ax, ay) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!pixels[y * w + x]) continue;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    if (x1 < 0) return null;
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, pix = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) pix.set(pixels.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
    return { pix, w: cw, h: ch, x: x0 - ax, y: y0 - ay };
  }

  // Reads pictures packed by tools/bake.py: each cache's entries as JSON, with
  // their pixels gathered in one block.
  function unpackArt({ maps, pixels }) {
    const raw = atob(pixels), block = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) block[i] = raw.charCodeAt(i);
    return JSON.parse(maps, (key, v) => (v && v.$ ? block.subarray(v.$[0], v.$[0] + v.$[1]) : v));
  }

  // The pixels of the field that `bounds` [x, z, width, depth] covers, or all.
  const areaOf = (bounds) => {
    const [x, z, w, d] = bounds || [0, 0, W, H];
    return { x: x * PPT, y: Math.round(z * PPT * SIN), w: w * PPT, h: Math.round(d * PPT * SIN) };
  };

  // ---------- baking ----------
  function createBaker() {
    const SS = 2; // supersampling before reducing to game resolution
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.setClearColor(0x000000, 0);

    function studio(span, fill = 1.7, key = 2.7, from = [-17, 26, 4]) {
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xb6c0cc, 0x463c2a, fill));
      const sun = new THREE.DirectionalLight(0xeee2c2, key);
      sun.position.set(...from);
      sun.castShadow = true;
      sun.shadow.mapSize.set(512, 512);
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 80 });
      sun.shadow.bias = -0.002;
      sun.shadow.normalBias = 0.02; // no speckled self-shadowing on figures
      scene.add(sun, sun.target);
      return scene;
    }

    // The picture is shrunk on one canvas, used again for every sprite.
    const shrunk = document.createElement('canvas');
    const shrink = shrunk.getContext('2d', { willReadFrequently: true });
    // Three.js holds every geometry it has drawn until told to let go. Only the
    // figures, drawn over and over, are worth holding.
    const release = (root) => {
      root.traverse((m) => {
        const geometry = m.geometry;
        if (geometry && !geometry.userData.kept) {
          // A cut of a figure shares its points with the whole, which is kept.
          if (geometry.userData.cut) for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name);
          geometry.dispose();
        }
        if (m.isInstancedMesh) m.dispose();
      });
      // Nor to keep the last list of what it drew, which holds that geometry too.
      renderer.renderLists.dispose();
    };

    function shoot(scene, w, h, ax, ay, target) {
      const camera = new THREE.OrthographicCamera(-ax / PPT, (w - ax) / PPT, ay / PPT, -(h - ay) / PPT, 0.1, 200);
      camera.position.set(target.x, target.y + SIN * 60, target.z + COS * 60);
      camera.lookAt(target);
      renderer.setSize(w * SS, h * SS, false);
      renderer.render(scene, camera);
      shrunk.width = w;
      shrunk.height = h;
      shrink.imageSmoothingQuality = 'high';
      shrink.drawImage(renderer.domElement, 0, 0, w, h);
      return shrink.getImageData(0, 0, w, h).data;
    }

    // Figures get a harder, lower light than the ground so their shapes read.
    const SPRITE_SUN = [-15, 20, 13];
    const stage = studio(4, 0.95, 3.7, SPRITE_SUN);
    const key = stage.children.find((child) => child.isDirectionalLight);
    // Where the light on sprites comes from; with no argument, the game's own sun.
    const light = (from = SPRITE_SUN) => key.position.set(...from);
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.45 })); // stays below the solid cut-off
    catcher.rotation.x = -Math.PI / 2;
    catcher.receiveShadow = true;
    stage.add(catcher);
    const origin = new THREE.Vector3();

    // One object at the origin becomes a hard-edged body and a shadow mask.
    function sprite(object, w, h, ax, ay, dither) {
      stage.add(object);
      const d = shoot(stage, w, h, ax, ay, origin);
      stage.remove(object);
      release(object);
      const shadow = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const a = d[i * 4 + 3];
        d[i * 4 + 3] = a >= 128 ? 255 : 0;
        if (a < 128 && a >= 45) shadow[i] = 1;
      }
      const body = tidy(toIndices(d, w, h, dither), w, h);
      // Shade only the edges away from the light, so thin parts survive.
      const rim = [];
      for (let i = 0; i < w * h; i++) {
        if (body[i] && !(body[i + 1] && body[i + w])) rim.push(i);
      }
      for (const i of rim) body[i] = DARKEN[body[i]];
      return { body: crop(body, w, h, ax, ay), shadow: crop(tidy(shadow, w, h), w, h, ax, ay) };
    }

    // The ground is one picture, drawn a square at a time as it is wanted, so that
    // a new map does not keep the player waiting for parts he cannot see yet. It
    // covers the map's `bounds` [x, z, width, depth], or else the whole field.
    const CELL = 256, EDGE = 4; // the edge keeps shrinking and dithering seamless
    function landscape(terrain, yard, bounds) {
      let scene = studio(30);
      let land = Models.ground(terrain.slice(), yard);
      scene.add(land.group);
      const middle = new THREE.Vector3(W / 2, 0, H / 2);
      // Where the picture lies among the field's pixels.
      const area = areaOf(bounds), { w, h } = area;
      const picture = new Uint8Array(w * h);
      const across = Math.ceil(w / CELL), down = Math.ceil(h / CELL);
      const drawn = new Uint8Array(across * down);
      let left = across * down;

      // Once nothing more is wanted of it, the whole scene goes.
      function dispose() {
        if (!scene) return;
        release(scene);
        scene.traverse((m) => {
          m.material?.map?.dispose();
          m.shadow?.dispose();
        });
        scene = land = null; // and the canvas its soil was painted on
      }

      function draw(col, row) {
        if (drawn[row * across + col]) return;
        drawn[row * across + col] = 1;
        const x0 = Math.max(0, col * CELL - EDGE), x1 = Math.min(w, (col + 1) * CELL + EDGE);
        const y0 = Math.max(0, row * CELL - EDGE), y1 = Math.min(h, (row + 1) * CELL + EDGE);
        land.paint((x0 + area.x) / PPT, (y0 + area.y) / (PPT * SIN), (x1 + area.x) / PPT, (y1 + area.y) / (PPT * SIN));
        const wide = x1 - x0, tall = y1 - y0, whole = areaOf();
        const square = toIndices(shoot(scene, wide, tall, whole.w / 2 - area.x - x0, whole.h / 2 - area.y - y0, middle), wide, tall);
        for (let y = row * CELL; y < Math.min(h, (row + 1) * CELL); y++) {
          const from = (y - y0) * wide + col * CELL - x0;
          picture.set(square.subarray(from, from + Math.min(CELL, w - col * CELL)), y * w + col * CELL);
        }
        if (!--left) dispose();
      }

      return {
        picture, area, dispose,
        get done() { return !left; },
        get left() { return left; },
        // Draws whatever is still blank in a rectangle of the field.
        need(x0, y0, x1, y1) {
          [x0, y0, x1, y1] = [x0 - area.x, y0 - area.y, x1 - area.x, y1 - area.y];
          for (let row = Math.max(0, Math.floor(y0 / CELL)); row < Math.min(down, Math.ceil(y1 / CELL)); row++) {
            for (let col = Math.max(0, Math.floor(x0 / CELL)); col < Math.min(across, Math.ceil(x1 / CELL)); col++) draw(col, row);
          }
        },
        // Draws one more square, the blank one nearest to (x, y).
        next(x, y) {
          let best = null, low = Infinity;
          for (let i = 0; i < drawn.length; i++) {
            const far = Math.hypot(((i % across) + 0.5) * CELL + area.x - x, (Math.floor(i / across) + 0.5) * CELL + area.y - y);
            if (!drawn[i] && far < low) { low = far; best = i; }
          }
          if (best !== null) draw(best % across, Math.floor(best / across));
        },
      };
    }

    // The whole picture at once.
    function ground(terrain, yard) {
      const land = landscape(terrain, yard);
      land.need(0, 0, Infinity, Infinity);
      return land.picture;
    }

    return { sprite, ground, landscape, light };
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const baker = createBaker();
    const cache = new Map();
    const units = new Map(), props = new Map();
    const holes = new Map(); // wall sections blown out of each damaged building
    let groundSeed = null, land = null, floor = null, layout = [];
    let terrain = null, logs = [], flying = [], sites = []; // from the game: the land, loose logs, planned bridge sections
    const splashes = [], noises = [];
    let litter = []; // helmets, weapons and bases lying about
    const bridges = new Map(); // a sprite for each way a section can join its neighbours
    let particles = [], rockets = [], flagAt = null, cursorAt = null, sight = null, marked = null, selection = [], box = null, held = null;
    let flash = null; // the sight shown for a moment on a man just tapped
    let mark = null; // where an order was just given, and what it was
    let markers = [], markerClock = 0; // mission flags, and arrows over particular men
    // The 8-bit screen: palette indices, then expanded to RGBA once per frame.
    let screen, shaded, image, rgba, cx = 0, cy = 0;
    let drawnAt = null; // where the camera was for the picture on screen

    // ---------- camera ----------
    const focus = { x: 8, z: 23 };
    const cam = { x: 0, y: 0 }; // top-left of the view, in game pixels
    let factor = 3, offset = 0;
    let wheel = 0, wheelAt = -Infinity, wheelLast = 0, steppedAt = 0, spent = false, pinching = false;

    let area = areaOf(); // the part of the field the map covers, in its pixels
    const toX = (x) => Math.round(x * PPT);
    const toY = (z, y = 0) => Math.round(z * PPT * SIN - y * PPT * COS);
    // Where a pixel of the field lies in the ground picture, or -1 off the map.
    const floorAt = (x, y) => (x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h
      ? (y - area.y) * area.w + x - area.x : -1);

    function clampCamera() {
      const within = (v, view, size) => (view >= size ? (size - view) / 2 : Math.min(size - view, Math.max(0, v)));
      cam.x = area.x + within(cam.x - area.x, canvas.width, area.w);
      cam.y = area.y + within(cam.y - area.y, canvas.height, area.h);
      focus.x = (cam.x + canvas.width / 2) / PPT;
      focus.z = (cam.y + canvas.height / 2) / (PPT * SIN);
    }

    const extent = () => ({ width: canvas.width / PPT, depth: canvas.height / (PPT * SIN) });

    function lookAt(x, z) {
      cam.x = x * PPT - canvas.width / 2;
      cam.y = z * PPT * SIN - canvas.height / 2;
      clampCamera();
    }

    // Scrolls only when the leader leaves a central box, by exactly as many
    // pixels as the leader moved, so neither one jitters.
    function follow(x, z) {
      const px = toX(x), py = toY(z);
      const bx = Math.round(canvas.width * 0.12), by = Math.round(canvas.height * 0.12);
      const within = (v, p, half, box) => Math.min(p - half + box, Math.max(p - half - box, v));
      cam.x = within(Math.round(cam.x), px, Math.round(canvas.width / 2), bx);
      cam.y = within(Math.round(cam.y), py, Math.round(canvas.height / 2), by);
      clampCamera();
    }

    function pan(right, up) {
      cam.x += right * 320;
      cam.y -= up * 320;
      clampCamera();
    }

    // Drags the ground along with fingers that moved this far across the screen.
    function scroll(dx, dy) {
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      cam.x -= dx * scale;
      cam.y -= dy * scale;
      clampCamera();
    }

    // Screen pixels to a game pixel before any zooming. A phone packs its own so
    // finely that the window's height alone would make the men too small. Held
    // sideways, the height it gains from the panel is for more ground, not
    // bigger men.
    const coarse = window.matchMedia('(pointer: coarse)');
    function usualSize(height, beside) {
      const ratio = window.devicePixelRatio || 1;
      const touch = coarse.matches ? Math.round(ratio * 0.75) : 1;
      if (beside) return Math.max(1, touch);
      // A phone held upright is sized for the room above its usual panel, so that
      // building does not change it, and no bigger when the browser's bars are away.
      if (coarse.matches && window.innerWidth < 600) {
        return Math.max(1, touch, Math.min(Math.round(ratio), Math.round(((window.innerHeight - 305) * ratio) / 420)));
      }
      return Math.max(1, touch, Math.round(height / 420));
    }

    // The room the panel leaves: above it, or beside it where it runs down the
    // side, and then above the bar along the bottom.
    function room() {
      const panel = document.getElementById('panel');
      const beside = panel.offsetWidth < window.innerWidth;
      const under = beside ? document.getElementById('kinds')?.offsetHeight || 0 : panel.offsetHeight;
      return {
        width: window.innerWidth - (beside ? panel.offsetWidth : 0),
        height: window.innerHeight - under, beside,
      };
    }

    // The canvas is sized so each game pixel covers a whole number of screen pixels.
    let fitted = ''; // the room it was last sized for
    function resize() {
      const ratio = window.devicePixelRatio || 1;
      const space = room(), width = space.width * ratio, height = space.height * ratio;
      fitted = `${space.width}x${space.height}`;
      const smallest = Math.max(1, Math.ceil(Math.max(width / area.w, height / area.h)));
      factor = Math.min(8, Math.max(smallest, usualSize(height, space.beside) + offset));
      const centre = { ...focus };
      canvas.width = Math.floor(width / factor);
      canvas.height = Math.floor(height / factor);
      canvas.style.width = `${(canvas.width * factor) / ratio}px`;
      canvas.style.height = `${(canvas.height * factor) / ratio}px`;
      screen = new Uint8Array(canvas.width * canvas.height);
      shaded = new Uint8Array(canvas.width * canvas.height);
      image = ctx.createImageData(canvas.width, canvas.height);
      rgba = new Uint32Array(image.data.buffer);
      drawnAt = null; // a resized canvas is blank
      lookAt(centre.x, centre.z);
      return factor;
    }

    // `about` is a spot on the screen whose ground is to stay put.
    function zoomStep(direction, about) {
      const before = factor, previous = offset;
      const space = room();
      const held = about && pointer(about.x, about.y);
      const x = held && held[0] + cam.x, y = held && held[1] + cam.y;
      offset = Math.min(3, Math.max(-2, before + direction - usualSize(space.height * (window.devicePixelRatio || 1), space.beside)));
      wheel = 0;
      const result = resize();
      if (result === before) offset = previous;
      else if (held) {
        const [px, py] = pointer(about.x, about.y);
        cam.x = x - px;
        cam.y = y - py;
        clampCamera();
      }
      return result;
    }

    // Zoom moves in whole pixel sizes; fractional zoom would distort pixels.
    // A trackpad swipe coasts on after the fingers lift, so it moves one size only.
    // A pinch sends small amounts and does not coast, so it can keep going.
    function zoomBy(distance, time, pinch) {
      if (!distance) return;
      const fresh = time - wheelAt > 200 || pinch !== pinching || Math.sign(distance) !== Math.sign(wheelLast)
        // Another swipe, begun while the last one is still coasting.
        || (spent && time - steppedAt > 300 && Math.abs(distance) >= 12 && Math.abs(distance) > 3 * Math.abs(wheelLast));
      if (fresh) { wheel = 0; spent = false; }
      wheelAt = time;
      wheelLast = distance;
      pinching = pinch;
      if (spent) return;
      wheel += distance;
      if (Math.abs(wheel) < (pinch ? 30 : 50)) return;
      zoomStep(-Math.sign(wheel));
      spent = !pinch;
      steppedAt = time;
    }

    function pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = (((clientX - r.left) / r.width) * canvas.width + Math.round(cam.x)) / PPT;
      const z = (((clientY - r.top) / r.height) * canvas.height + Math.round(cam.y)) / (PPT * SIN);
      const inMap = toX(x) >= area.x && toX(x) < area.x + area.w && toY(z) >= area.y && toY(z) < area.y + area.h;
      return inMap ? { x, z } : null;
    }

    // ---------- sprites ----------
    const tanBaker = {
      sprite: (...args) => {
        const image = baker.sprite(...args);
        if (image.body) image.body.pix = image.body.pix.map((i) => TAN_SWAP[i]);
        return image;
      },
    };
    const shadows = new Map(); // one set serves both teams
    const troops = Object.fromEntries(Object.keys(COLORS).map(
      (team) => [team, window.Soldiers.create(team === 'green' ? baker : tanBaker, window.Soldiers.plastic(GREEN_PLASTIC), shadows)]));

    let built = 0; // scenery sprites drawn
    function propSprite(i) {
      const type = layout[i];
      const x = i % W;
      // Walls and sandbags change shape to suit their neighbours.
      const joins = window.Kinds.SCENERY[type]?.joins
        ? [x > 0 && layout[i - 1], x < W - 1 && layout[i + 1], layout[i - W], layout[i + W]].map((n) => +(n === type)).join('')
        : '';
      const footprint = window.Sim.FOOTPRINT[type];
      const blown = holes.get(i);
      const key = `${Models.look(type, i)}/${joins}/${blown || ''}`;
      let found = cache.get(key);
      if (!found) {
        const mesh = Models.prop(type, i, layout, undefined, blown);
        mesh.position.set(0, 0, 0);
        found = footprint ? baker.sprite(mesh, 288, 240, 112, 170, 6) : baker.sprite(mesh, 176, 144, 64, 104);
        cache.set(key, found);
        // Building models are big, so they are not left to pile up.
        if (++built % 8 === 0) Models.forget();
      }
      return found;
    }

    // The scenery drawn under the pointer, as the spot on the ground that a rocket
    // aimed there should go for.
    function sceneryAt(clientX, clientY) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let found = null, front = -Infinity;
      for (const [i, p] of props) {
        // No sprite reaches this far, so there is no need to draw it to find out.
        if (Math.abs(x - p.x) > 200 || Math.abs(y - p.y) > 200) continue;
        const body = p.image.body;
        if (!body || p.y <= front) continue;
        const u = x - p.x - body.x, v = y - p.y - body.y;
        if (u >= 0 && v >= 0 && u < body.w && v < body.h && body.pix[v * body.w + u]) [found, front] = [i, p.y];
      }
      if (found === null) return null;
      const [w, d] = window.Sim.FOOTPRINT[layout[found]] || [1, 1], x0 = found % W, z0 = Math.floor(found / W);
      const within = (value, low, size) => Math.min(low + size - 0.1, Math.max(low + 0.1, value));
      // Taken to be a little way up the thing, not on the ground behind it.
      return { x: within(x / PPT, x0, w), z: within((y + 0.6 * PPT * COS) / (PPT * SIN), z0, d) };
    }

    // ---------- wreckage ----------
    // Loose pieces are sprites made for a few headings and stages of a tumble,
    // and thrown about in software.
    const YAWS = 4, SPINS = 8, LIFT = 0.6, loose = new Map();
    const yawOf = (yaw) => ((Math.round(yaw / (Math.PI / YAWS)) % YAWS) + YAWS) % YAWS;

    function looseSprite(kind, yaw, spin) {
      const key = `${kind}/${yaw}/${spin}`;
      let found = loose.get(key);
      if (found === undefined) {
        const tumble = new THREE.Group(), turn = new THREE.Group();
        tumble.add(Models.debris(kind));
        tumble.rotation.z = (spin * Math.PI * 2) / SPINS;
        turn.add(tumble);
        turn.rotation.y = (yaw * Math.PI) / YAWS;
        turn.position.y = LIFT; // clear of the shadow catcher
        found = baker.sprite(turn, 96, 96, 48, 70, 4).body;
        loose.set(key, found);
      }
      return found;
    }

    // Made a few at a time after loading, so the first explosion does not stall.
    const unmade = ['log', 'slat-green', 'slat-yellow', 'slat-orange', 'gable-orange', 'gable-red', 'door', 'window',
      'bag', 'trunk', 'leaves', 'needles', 'rock']
      .flatMap((kind) => Array.from({ length: YAWS * SPINS }, (_, n) => () => looseSprite(kind, n % YAWS, Math.floor(n / YAWS))));
    for (const set of Object.values(troops)) {
      unmade.push(...Array.from({ length: 16 }, (_, heading) => () => set.shell(heading)));
      for (const part of ['helmet', 'rifle', 'tube', 'mortar', 'plate']) {
        unmade.push(...Array.from({ length: YAWS * SPINS }, (_, n) => () => set.gear(part, n % YAWS, Math.floor(n / YAWS))));
      }
    }
    // The mortar man's firing frames too, so his first round does not stall. Some
    // pages show the game without them.
    for (const name of window.MortarFrames ? ['swing', 'setup', 'wait', 'lift', 'drop', 'duck'] : []) {
      for (const set of Object.values(troops)) unmade.push(...Array.from({ length: DIRS }, (_, dir) => () => set.compose('mortar', name, dir)));
    }
    // Lastly the figures for fallen men are unpacked, once they have arrived:
    // unpacked they take under half the room.
    let unpacking = false;
    // Sprites are drawn ahead of need in spare moments, so that nothing stalls the
    // first time it is wanted. The game calls this with the time it can spare.
    let turns = 0, undrawn = [], soilTurn = false; // scenery not yet looked at
    // Draws one more piece of the map that is out of view, nearest first, ground
    // and scenery by turns. False once there is none left.
    function drawMap() {
      const x = cam.x + canvas.width / 2, y = cam.y + canvas.height / 2;
      const soil = land && !land.done;
      if (!soil && !undrawn.length) return false;
      soilTurn = !soilTurn;
      if (soil && (soilTurn || !undrawn.length)) {
        land.next(x, y);
        return true;
      }
      const far = (i) => { const p = props.get(i); return p ? Math.hypot(p.x - x, p.y - y) : 0; };
      const next = undrawn.reduce((best, i, k) => (far(i) < far(undrawn[best]) ? k : best), 0);
      props.get(undrawn.splice(next, 1)[0])?.image;
      if (!undrawn.length) Models.forget();
      return true;
    }
    function prepare(ms) {
      const start = performance.now(), idle = ms > 10; // nothing is moving
      if (!unpacking && window.CasualtyFrames) {
        unpacking = true;
        unmade.push(...window.Soldiers.packed());
      }
      // The map takes turns with the soldiers: every other frame while idle, and
      // less often in play, so that no frame drags.
      if ((++turns % (idle ? 2 : 3) === 0 || (idle && !unmade.length)) && drawMap()) {
        while (performance.now() - start < ms && drawMap());
        return;
      }
      while (unmade.length && performance.now() - start < ms) unmade.shift()();
    }
    // How much is still to be drawn ahead: art, the map, and the figures of
    // fallen men, which may still be on their way.
    const waiting = () => unmade.length + (land ? land.left : 0) + undrawn.length + (window.CasualtyFrames ? 0 : 1);
    // Every pose of the kinds of soldier on the map comes before anything else.
    function prepareSoldiers(men) {
      const walk = Array.from({ length: WALK }, (_, n) => `walk${n}`);
      const poses = {
        rifle: [...walk, 'ready', 'aim', ...SHOT], rocket: [...walk, 'ready', 'kneel', ...SHOT],
        grenade: [...walk, 'ready', 'windup', 'throw', 'follow'], mortar: [...walk, 'ready'],
        rifle_kneel: ['aim', ...SHOT], rifle_prone: ['aim', ...SHOT],
      };
      const tasks = [];
      for (const key of new Set(men.map((u) => `${u.team}/${u.kind === 'leader' ? 'rifle' : u.kind}`))) {
        const [team, kind] = key.split('/');
        for (const figure of kind === 'rifle' ? ['rifle', 'rifle_kneel', 'rifle_prone'] : [kind]) {
          for (const pose of poses[figure]) {
            for (let dir = 0; dir < DIRS; dir++) tasks.push(() => troops[team].compose(figure, pose, dir));
          }
        }
      }
      unmade.unshift(...tasks);
    }
    // The backyard's pieces are only made once a yard is played.
    // A place's own pieces are only made once it is played.
    const readied = new Set();
    function prepareSetting(theme) {
      const { debris } = window.Kinds.SETTINGS[theme || 'field'];
      if (!debris || readied.has(theme)) return;
      readied.add(theme);
      unmade.push(...debris.flatMap((kind) => Array.from({ length: YAWS * SPINS }, (_, n) => () => looseSprite(kind, n % YAWS, Math.floor(n / YAWS)))));
    }

    // Sends a piece flying. One landing within `inside` (west, north, east, south)
    // is lost from sight in that building.
    function fling(piece, vx, vy, vz, inside) {
      add({
        type: 'shard', kind: piece.kind, sprite: piece.sprite, x: piece.x, y: piece.y, z: piece.z, vx, vy, vz, inside,
        yaw: piece.yaw + spread(2.6), spin: 0, rate: spread(26), life: 20,
      });
    }

    // Throws a piece out and up, away from a burst.
    function burst(piece, from, force) {
      const dx = piece.x - from.x, dz = piece.z - from.z, d = Math.hypot(dx, dz) || 1;
      const speed = (force * (1.5 + Math.random() * 2.5)) / (0.6 + d * 0.5);
      fling(piece, (dx / d) * speed + spread(1.4), 2 + Math.random() * 3.5, (dz / d) * speed + spread(1.4));
    }

    // What scorch marks and rubble have painted over, kept a short run of pixels at
    // a time, so that the ground can be put back without a second copy of it all.
    const RUN = 256, spoiled = new Map();
    function stain(at, color) {
      const run = Math.floor(at / RUN);
      if (!spoiled.has(run)) spoiled.set(run, floor.slice(run * RUN, (run + 1) * RUN));
      floor[at] = color;
    }

    // A landed piece becomes part of the ground, and whatever lands in the water is
    // gone with a splash. (Logs are the rules' own, as they can be collected.)
    function settle(p) {
      const box = p.inside;
      if (box && p.x > box[0] && p.z > box[1] && p.x < box[2] && p.z < box[3]) return;
      if (wetAt(p.x, p.z)) {
        splashes.push([p.x, p.z]);
        return;
      }
      if (p.sprite) { // gear stays lying where it fell, even on a bridge
        litter.push({ x: p.x, z: p.z, sprite: p.sprite, image: p.sprite(yawOf(p.yaw), 0) });
        return;
      }
      const sprite = looseSprite(p.kind, yawOf(p.yaw), 0);
      if (!sprite) return;
      const left = toX(p.x) + sprite.x, top = toY(p.z) - Math.round((0.1 - LIFT) * PPT * COS) + sprite.y;
      land.need(left, top, left + sprite.w + 2, top + sprite.h + 2);
      // Its shadow first, a little down and to the side.
      for (const [offset, shadow] of [[2, true], [0, false]]) {
        for (let j = 0; j < sprite.h; j++) {
          for (let i = 0; i < sprite.w; i++) {
            const c = sprite.pix[j * sprite.w + i], at = c ? floorAt(left + offset + i, top + offset + j) : -1;
            if (at >= 0) stain(at, shadow ? DARKEN[floor[at]] : c);
          }
        }
      }
    }

    const takeSounds = () => noises.splice(0);

    const wetAt = (x, z) => x >= 0 && z >= 0 && x < W && z < H && terrain[Math.floor(z) * W + Math.floor(x)] === WATER;
    const splash = (x, z) => puff(x, 0.15, z, 0x9ab6c0, 0.11, 0.45, 0.6, 0.9);

    const casualties = window.Casualties.create({
      troops, toX, toY, fling, splash, puff, darken: DARKEN, dim: DIM,
      wet: wetAt,
      blocked: (x, z) => x < 0.2 || z < 0.2 || x > W - 0.2 || z > H - 0.2 || !!layout[Math.floor(z) * W + Math.floor(x)],
      sound: (name) => noises.push(name),
      thud: (x, z) => shove({ x, z }, 0.75), // a man landing against another rocks him
      // A mortar stays standing until a blast throws it about like other gear.
      leave: (team, x, z, dir) => litter.push({
        x, z, stand: troops[team].planted(dir), sprite: (yaw, spin) => troops[team].gear('mortar', yaw, spin),
      }),
    });
    const facingOf = (u) => ((Math.round((u.facing / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    const away = (dir) => dir >= 3 && dir <= 5; // pointing away from the camera

    // Rocks the men still standing within `reach` of something.
    function shove(at, reach) {
      for (const v of units.values()) {
        const u = v.unit, d = Math.hypot(u.x - at.x, u.z - at.z);
        if (u.alive && !u.aboard && d < reach) v.shove = { t: 0, to: casualties.heading(u.x - at.x, u.z - at.z) };
      }
    }

    // ---------- vehicles ----------
    // A hull and, for some, a turret or gun that swivels, each drawn for eight
    // headings the first time it is wanted.
    const rides = new Map(), motors = new Map();
    const motorPlastic = window.Soldiers.plastic(GREEN_PLASTIC);
    const headingOf = (angle) => facingOf({ facing: angle });
    const about = (x, z, angle) => [x * Math.cos(angle) + z * Math.sin(angle), z * Math.cos(angle) - x * Math.sin(angle)];
    function motor(team, part, kind, dir, crew) {
      const key = `${team}/${part}/${kind}/${dir}/${crew}`;
      let found = motors.get(key);
      if (!found) {
        const object = window.VehicleModels[part](kind, crew, motorPlastic);
        object.rotation.y = facing(dir);
        found = (team === 'tan' ? tanBaker : baker).sprite(object, 192, 176, 96, 120, 0);
        if (part === 'top') {
          // Where the gun ends on the finished sprite, for its flash.
          const mount = window.VehicleModels.MOUNT[kind], tip = window.VehicleModels.MUZZLE[kind];
          const [x, z] = about(tip[0], tip[2], facing(dir));
          found.mouth = bore(found.body, project(new THREE.Vector3(x, mount[1] + tip[1], z)), dir);
        }
        motors.set(key, found);
      }
      return found;
    }

    // A piece of a wrecked vehicle, tumbling.
    function wreckage(team, piece, yaw, spin) {
      const key = `${team}/piece/${piece}/${yaw}/${spin}`;
      let found = motors.get(key);
      if (found === undefined) {
        const tumble = new THREE.Group().add(window.VehicleModels.debris(piece, motorPlastic)), turn = new THREE.Group().add(tumble);
        tumble.rotation.z = (spin * Math.PI * 2) / SPINS;
        turn.rotation.y = (yaw * Math.PI) / YAWS;
        turn.position.y = LIFT;
        found = (team === 'tan' ? tanBaker : baker).sprite(turn, 128, 128, 64, 90, 0).body;
        motors.set(key, found);
      }
      return found;
    }

    // What a vehicle looks like now: who shows aboard it and which way it points.
    function rideImage(r) {
      const v = r.vehicle, tan = v.team === 'tan', team = tan ? 'tan' : 'green';
      const men = tan ? { jeep: 1, halftrack: 3, tank: 1 }[v.kind] : v.crew.length;
      const dir = headingOf(v.facing);
      // One of a half-track's men stands at the gun.
      const seated = v.kind === 'tank' ? 0 : v.kind === 'halftrack' ? Math.max(0, men - 1) : Math.min(3, men);
      const hull = motor(team, 'hull', v.kind, dir, seated);
      const image = { x: r.x, y: r.y, ride: r, dir, shadow: hull.shadow, layers: [[hull.body, 0, 0]] };
      const mount = window.VehicleModels.MOUNT[v.kind];
      if (mount) {
        image.dir = headingOf(v.turret);
        const top = motor(team, 'top', v.kind, image.dir, +(men > 0));
        const [x, z] = about(mount[0], mount[2], facing(dir));
        const [dx, dy] = project(new THREE.Vector3(x, 0, z)).map(Math.round);
        image.layers.push([top.body, dx, dy]);
        const mouth = top.mouth.map(([mx, my]) => [mx + dx, my + dy]);
        const age = Math.floor(r.shot / FRAME);
        if (age < 3) Object.assign(image, { mouth, age });
        r.muzzle = [r.x + mouth[mouth.length >> 1][0], r.y + mouth[mouth.length >> 1][1]];
      }
      return image;
    }

    function addVehicle(vehicle) {
      rides.set(vehicle.id, { vehicle, x: toX(vehicle.x), y: toY(vehicle.z), shot: Infinity, dust: 0, image: null, muzzle: null });
    }
    const removeVehicle = (id) => { rides.delete(id); };

    // Everything a map's vehicles may need, made a little at a time.
    function prepareVehicles(vehicles) {
      const pieces = [];
      for (const v of vehicles) {
        // A green one looks different with each number of men aboard.
        const counts = v.team === 'tan' ? [0] : Array.from({ length: window.Vehicles.TYPES[v.kind].seats + 1 }, (_, n) => n);
        for (const n of counts) {
          for (let dir = 0; dir < DIRS; dir++) {
            const angle = (dir * Math.PI) / 4, vehicle = { ...v, crew: Array(n), facing: angle, turret: angle };
            unmade.push(() => rideImage({ vehicle, x: 0, y: 0, shot: Infinity }));
          }
        }
        const team = v.team === 'tan' ? 'tan' : 'green';
        for (const piece of new Set(window.VehicleModels.PIECES[v.kind].map((p) => p[0]))) {
          pieces.push(...Array.from({ length: YAWS * SPINS }, (_, n) => () => wreckage(team, piece, n % YAWS, Math.floor(n / YAWS))));
        }
      }
      unmade.push(...pieces); // wanted only once something is wrecked
    }

    // The vehicle under the pointer, if any.
    function vehicleAt(clientX, clientY) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let found = null;
      for (const r of rides.values()) {
        if (!r.image || (found && r.y <= found.y)) continue;
        const [[body]] = r.image.layers;
        const u = x - r.x - body.x, v = y - r.y - body.y;
        if (u >= 2 && v >= 2 && u < body.w - 2 && v < body.h - 2) found = r;
      }
      return found && found.vehicle;
    }

    const footprintOf = (type, i) => {
      const [w, d] = window.Sim.FOOTPRINT[type], x = i % W, z = Math.floor(i / W);
      return { w, d, cx: x + w / 2, cz: z + d / 2, box: [x, z, x + w, z + d] };
    };

    // Blows the newly destroyed pieces of a building in from where the burst was.
    // Roof pieces go up and off instead. Returns what is left standing.
    function breach(e) {
      const { cx, cz, box } = footprintOf(e.prop, e.i);
      const left = new Set(Models.wreck(e.prop, e.i, e.blown).map((p) => p.id));
      const d = Math.hypot(cx - e.x, cz - e.z) || 1, ix = (cx - e.x) / d, iz = (cz - e.z) / d;
      const standing = [];
      for (const piece of Models.wreck(e.prop, e.i, holes.get(e.i))) {
        if (piece.kind === 'log') continue; // the rules throw those
        if (left.has(piece.id)) standing.push(piece);
        else if (piece.kind.startsWith('slat') || piece.kind.startsWith('gable')) {
          fling(piece, spread(3.5) - ix, 3 + Math.random() * 3.5, spread(3.5) - iz);
        } else {
          const speed = 1 + Math.random() * 2.2;
          fling(piece, ix * speed + spread(1), 0.3 + Math.random() * 2.2, iz * speed + spread(1), box);
        }
      }
      return standing;
    }

    // A building that has lost too much of its base tips over that way, then
    // comes apart.
    function collapse(e) {
      const standing = breach(e);
      const { w, d, cx, cz } = footprintOf(e.prop, e.i), { x: tx, z: tz } = e.toward;
      const mesh = Models.prop(e.prop, e.i, layout, undefined, e.blown);
      mesh.position.set(0, 0, 0);
      const hinge = new THREE.Group(), inner = new THREE.Group();
      hinge.position.set((tx * w) / 2, 0, (tz * d) / 2);
      inner.position.set((-tx * w) / 2, 0, (-tz * d) / 2);
      inner.add(mesh);
      hinge.add(inner);
      const angles = [0.08, 0.22, 0.45], made = [];
      // Each is drawn when first shown, to spread the work.
      const frame = (k) => {
        if (!made[k]) {
          hinge.rotation.set(tz * angles[k], 0, -tx * angles[k]);
          made[k] = baker.sprite(hinge, 288, 240, 112, 170, 6);
        }
        return made[k];
      };
      for (let k = 0; k < w * d; k++) layout[e.i + (k % w) + Math.floor(k / w) * W] = null;
      props.delete(e.i);
      holes.delete(e.i);

      const lean = angles[angles.length - 1], px = cx + (tx * w) / 2, pz = cz + (tz * d) / 2;
      add({
        type: 'topple', frame, count: angles.length, x: toX(cx), y: toY(cz), life: 0.45,
        then: () => {
          for (const piece of standing) {
            // Where the tipping had carried it, `out` being its distance past the hinge.
            const out = (piece.x - px) * tx + (piece.z - pz) * tz;
            const past = out * Math.cos(lean) + piece.y * Math.sin(lean) - out;
            const height = Math.max(0.1, piece.y * Math.cos(lean) - out * Math.sin(lean));
            const speed = 0.3 + height * (0.7 + Math.random() * 0.8);
            fling({ ...piece, x: piece.x + tx * past, y: height, z: piece.z + tz * past },
              tx * speed + spread(1.6), Math.random() * 2 - 0.4, tz * speed + spread(1.6));
          }
          for (let k = 0; k < 14; k++) {
            puff(cx + spread(w + 1), 0.2, cz + spread(d + 0.5), k % 2 ? 0x8a7a5c : 0x6e6250, 0.3, 0.7 + Math.random() * 0.8, 0.5, 0.7);
          }
        },
      });
    }

    function placeProp(i) {
      // The other cells of a building are covered by its one sprite.
      if (layout[i] === 'part') return props.delete(i);
      const [w, d] = window.Sim.FOOTPRINT[layout[i]] || [1, 1];
      // Drawn when it first comes into view, or in a spare moment before that.
      let made = null;
      return props.set(i, {
        x: toX((i % W) + w / 2), y: toY(Math.floor(i / W) + d / 2),
        get image() { return made || (made = propSprite(i)); },
      });
    }

    function setProp(i, type) {
      layout[i] = type;
      if (!type) holes.delete(i);
      for (const n of [i, i - 1, i + 1, i - W, i + W]) {
        if (n < 0 || n >= W * H) continue;
        if (layout[n]) placeProp(n);
        else props.delete(n);
      }
    }

    function addUnit(unit) {
      units.set(unit.id, {
        unit, x: toX(unit.x), y: toY(unit.z), lastX: unit.x, lastZ: unit.z,
        travel: 0, shot: Infinity, engaged: 0, kneeling: false, muzzle: null, corpse: null, shove: null,
      });
    }

    function removeUnit(id) {
      units.delete(id);
    }

    function reset(state) {
      // The ground is painted once for each map, and building sprites with it. A
      // map painted by hand has no number, so it goes by its ground.
      const map = `${state.theme || 'field'}/${state.mapVersion}/${state.seed}`
        + (state.painted ? `/${state.bounds}/${state.terrain.join('')}` : '');
      if (map !== groundSeed) {
        groundSeed = map;
        land?.dispose();
        // A hand-painted map is dressed with only what its ground says is there.
        const { layout: dress } = window.Kinds.SETTINGS[state.theme || 'field'];
        const dressing = dress ? (state.painted ? {} : dress(state.seed, state.mapVersion === 1)) : null;
        land = baker.landscape(state.terrain, dressing, state.bounds);
        floor = land.picture;
        area = land.area;
        resize(); // a small map may want bigger pixels to fill the screen
        cache.clear();
        prepareSetting(state.theme);
      } else {
        for (const [run, was] of spoiled) floor.set(was, run * RUN);
      }
      spoiled.clear();
      units.clear();
      props.clear();
      particles = [];
      rockets = [];
      flagAt = null;
      flash = null;
      mark = null;
      selection = [];
      markers = [];
      terrain = state.terrain;
      logs = state.logs;
      flying = state.flying;
      sites = [];
      noises.length = 0;
      litter = [];
      holes.clear();
      layout = state.props.slice();
      layout.forEach((type, i) => type && placeProp(i));
      undrawn = [...props.keys()];
      Models.forget();
      state.units.forEach(addUnit);
      rides.clear();
      state.vehicles.forEach(addVehicle);
      prepareVehicles(state.vehicles);
      prepareSoldiers(state.units);
      drawnAt = null;
    }

    // ---------- effects ----------
    const add = (p) => particles.push({ age: 0, ...p });
    const spread = (n) => (Math.random() - 0.5) * n;

    function debris(x, z, color, count, power, random = Math.random) {
      const either = (n) => (random() - 0.5) * n;
      for (let k = 0; k < count; k++) {
        add({ type: 'chip', x, y: 0.5, z, vx: either(power), vy: 1 + random() * power * 0.7, vz: either(power), color: ink(color), life: 2.5 });
      }
    }

    function puff(x, y, z, color, radius, life, rise, alpha) {
      add({ type: 'puff', x, y, z, color: ink(color), radius, life, rise, alpha });
    }

    // A ragged burst: a flash, licks of flame, sparks, clods and some smoke.
    function bang(x, z, random = Math.random) {
      add({ type: 'flash', x, y: 0.4, z, life: 0.08, rays: Array.from({ length: 11 }, () => 8 + random() * 20) });
      for (let k = 0; k < 18; k++) {
        const a = random() * Math.PI * 2, speed = 0.8 + random() * 3.6;
        add({
          type: 'flame', x, y: 0.3, z, vx: Math.cos(a) * speed, vy: random() * 2.8, vz: Math.sin(a) * speed,
          size: 2 + random() * 4, life: 0.14 + random() * 0.28,
        });
      }
      for (let k = 0; k < 16; k++) {
        const a = random() * Math.PI * 2, speed = 4 + random() * 5;
        add({
          type: 'spark', x, y: 0.4, z, vx: Math.cos(a) * speed, vy: 1 + random() * 6, vz: Math.sin(a) * speed,
          life: 0.18 + random() * 0.35,
        });
      }
      for (let k = 0; k < 4; k++) {
        puff(x + (random() - 0.5) * 0.9, 0.3 + random() * 0.4, z + (random() - 0.5) * 0.9, k % 2 ? 0x35312c : 0x655c50,
          0.18 + random() * 0.14, 0.7 + random() * 0.7, 1.1, 0.6);
      }
      debris(x, z, 0x3b2a1a, 24, 6, random);
    }

    // One step of a loose effect: smoke rises; clods, flame and sparks fly.
    function advance(p, dt) {
      if (p.type === 'puff') p.y += p.rise * dt;
      if (p.type === 'chip' && (p.y > 0.03 || p.vy > 0)) {
        p.vy -= 12 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      if (p.type === 'flame' || p.type === 'spark') {
        const drag = (p.type === 'flame' ? 0.01 : 0.2) ** dt;
        p.vx *= drag;
        p.vz *= drag;
        if (p.type === 'spark') p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
        p.z += p.vz * dt;
      }
    }

    // World position of a point given relative to a soldier's facing.
    const ahead = (u, side, forward) => ({
      x: u.x + Math.sin(u.facing) * forward + Math.cos(u.facing) * side,
      z: u.z + Math.cos(u.facing) * forward - Math.sin(u.facing) * side,
    });

    function scorch(x, z) {
      const px = toX(x), py = toY(z);
      land.need(px - 23, py - 17, px + 23, py + 18);
      for (let dy = -17; dy <= 17; dy++) {
        const y = py + dy;
        const half = Math.floor(22 * Math.sqrt(1 - (dy / 17) ** 2) * (0.8 + Math.random() * 0.3));
        for (let x = px - half; x < px + half; x++) {
          const at = floorAt(x, y);
          if (at >= 0 && !wetAt(x / PPT, y / (PPT * SIN))) stain(at, DARKEN[floor[at]]); // water does not scorch
        }
      }
    }

    // A mortar thumps: a lick of flame and smoke straight up out of the tube, and
    // dust jumping from under its plate.
    function thump(v) {
      const u = v.unit, dir = facingOf(u), mouth = troops[u.team].mortarEnd(dir);
      const x = u.x + mouth.x, y = mouth.y, z = u.z + mouth.z;
      const behind = away(dir) ? v : null;
      add({ type: 'flash', x, y, z, behind, life: 0.07, rays: Array.from({ length: 7 }, () => 4 + Math.random() * 6) });
      for (let k = 0; k < 6; k++) {
        add({
          type: 'flame', x, y, z, behind, vx: spread(0.7), vy: 2 + Math.random() * 3, vz: spread(0.7),
          size: 1.5 + Math.random() * 2, life: 0.12 + Math.random() * 0.16,
        });
      }
      for (let k = 0; k < 4; k++) {
        puff(x + spread(0.2), y + k * 0.22, z + spread(0.2), 0xbcb8aa, 0.08 + k * 0.025, 0.7 + k * 0.2, 0.7, 0.85);
        particles[particles.length - 1].behind = behind;
      }
      // Dust jumping from round the mortar's plate. Only the near half, or the far
      // side would be drawn over it; and behind him when the mortar is.
      const foot = troops[u.team].mortarEnd(dir, 'rear'), dustBehind = foot.z < -0.05 ? v : null;
      for (let k = 0; k <= 4; k++) {
        const a = (k / 4) * Math.PI;
        puff(u.x + foot.x + Math.cos(a) * 0.27, 0.04, u.z + foot.z + Math.sin(a) * 0.2, 0x8a7a5c, 0.06,
          0.35 + Math.random() * 0.2, 0.3, 0.8);
        particles[particles.length - 1].behind = dustBehind;
      }
    }

    function onEvent(e) {
      if (e.type === 'windup' || e.type === 'load') {
        const v = units.get(e.id);
        if (v) v.engaged = 2.5;
      } else if (e.type === 'thump') {
        const v = units.get(e.id);
        if (!v) return;
        v.shot = 0;
        v.engaged = 2.5;
        thump(v);
      } else if (e.type === 'shot' || e.type === 'launch' || e.type === 'throw') {
        const ride = rides.get(e.id), rider = units.get(e.id);
        // A man in a jeep has no figure of his own to fire from: the jeep does.
        const from = ride || (rider?.unit.aboard && rides.get(rider.unit.aboard));
        if (ride) ride.shot = 0;
        if (from) {
          if (e.type !== 'shot') return;
          add({ type: 'tracer', from, x: e.x, y: 1.2, z: e.z, tx: e.tx, ty: 0.7, tz: e.tz, life: 0.06 });
          if (e.hit) puff(e.tx, 0.7, e.tz, 0x9b9276, 0.14, 0.25, 0.5, 0.9);
          else puff(e.tx, 0.1, e.tz, 0x6c573a, 0.18, 0.45, 0.6, 0.9);
          return;
        }
        const v = units.get(e.id);
        if (!v) return;
        v.shot = 0;
        v.engaged = 2.5;
        if (e.type !== 'shot') return; // no tracer for a rocket or grenade
        const muzzle = ahead(v.unit, 0.04, 0.78);
        add({ type: 'tracer', from: v, x: muzzle.x, y: 1, z: muzzle.z, tx: e.tx, ty: 0.7, tz: e.tz, life: 0.06 });
        if (e.hit) puff(e.tx, 0.7, e.tz, 0x9b9276, 0.14, 0.25, 0.5, 0.9);
        else puff(e.tx, 0.1, e.tz, 0x6c573a, 0.18, 0.45, 0.6, 0.9);
      } else if (e.type === 'boom') {
        bang(e.x, e.z);
        scorch(e.x, e.z);
        // A mortar round comes down hard: a tall gout of earth and smoke, and a
        // wider black patch.
        if (e.heavy) {
          debris(e.x, e.z, 0x6c573a, 22, 9);
          for (let k = 0; k < 7; k++) {
            puff(e.x + spread(0.5), 0.2 + k * 0.28, e.z + spread(0.5), k % 2 ? 0x4a4036 : 0x655c50, 0.34 - k * 0.025, 0.8 + k * 0.1, 0.9, 0.75);
          }
          for (let k = 0; k < 3; k++) scorch(e.x + spread(0.9), e.z + spread(0.6));
        }
        // Toys standing near rock on their bases; those already down, and what
        // they dropped, are thrown again.
        shove(e, e.heavy ? 2.8 : 2.3);
        for (const v of units.values()) {
          if (v.corpse && Math.hypot(v.corpse.x - e.x, v.corpse.z - e.z) < 1.6) casualties.toss(v.corpse, e);
        }
        litter = litter.filter((gear) => {
          if (Math.hypot(gear.x - e.x, gear.z - e.z) >= 1.6) return true;
          burst({ sprite: gear.sprite, x: gear.x, y: 0.2, z: gear.z, yaw: Math.random() * Math.PI }, e, 1);
          return false;
        });
      } else if (e.type === 'down') {
        const v = units.get(e.id);
        if (!v) return;
        v.corpse = casualties.down(v.unit, facingOf(v.unit), e.blast, e.from);
        if (e.blast) debris(v.unit.x, v.unit.z, COLORS[e.team], 6, 4);
      } else if (e.type === 'shatter') {
        for (const piece of Models.shards(e.prop, e.i, layout)) if (piece.kind !== 'log') burst(piece, e, 1.3);
        for (const i of e.cells || [e.i]) setProp(i, null); // a big thing covers several
      } else if (e.type === 'scenery') { // put down or taken away by a mission
        for (const [i, type] of e.cells) setProp(i, type);
      } else if (e.type === 'wrecked') {
        // It flies apart into its own pieces.
        const team = e.team === 'tan' ? 'tan' : 'green';
        for (const [piece, x, y, z] of window.VehicleModels.PIECES[e.kind]) {
          const [dx, dz] = about(x, z, e.facing);
          burst({ sprite: (yaw, spin) => wreckage(team, piece, yaw, spin), x: e.x + dx, y, z: e.z + dz, yaw: Math.random() * Math.PI },
            e, 1.5);
        }
        for (let k = 0; k < 3; k++) bang(e.x + spread(1.4), e.z + spread(1.4));
        for (let k = 0; k < 4; k++) scorch(e.x + spread(1.2), e.z + spread(1));
        shove(e, 2.8);
        rides.delete(e.id);
      } else if (e.type === 'sunk') {
        litter = litter.filter((g) => Math.floor(g.z) * W + Math.floor(g.x) !== e.i);
        for (let k = 0; k < 6; k++) splash((e.i % W) + Math.random(), Math.floor(e.i / W) + Math.random());
      } else if (e.type === 'splash') {
        splash(e.x, e.z);
      } else if (e.type === 'breach') {
        breach(e);
        holes.set(e.i, e.blown);
        placeProp(e.i);
      } else if (e.type === 'collapse') {
        collapse(e);
      }
    }

    function sync(state, dt) {
      for (const u of state.units) {
        const v = units.get(u.id);
        if (!v) continue;
        v.unit = u;
        if (!u.alive) {
          v.corpse = v.corpse || casualties.down(u, facingOf(u), false, null);
          casualties.update(v.corpse, dt);
          continue;
        }
        v.travel = u.moving ? v.travel + Math.hypot(u.x - v.lastX, u.z - v.lastZ) : 0;
        v.lastX = u.x;
        v.lastZ = u.z;
        // Ignore sub-pixel nudges from soldiers jostling one another.
        if (Math.abs(u.x * PPT - v.x) > 0.8) v.x = toX(u.x);
        if (Math.abs(u.z * PPT * SIN - v.y) > 0.8) v.y = toY(u.z);
        v.shot += dt;
        v.engaged = Math.max(0, v.engaged - dt);
        if (v.shove) v.shove.t += dt;
      }
      for (const v of state.vehicles) {
        if (!rides.has(v.id)) addVehicle(v);
        const r = rides.get(v.id);
        r.vehicle = v;
        if (Math.abs(v.x * PPT - r.x) > 0.8) r.x = toX(v.x);
        if (Math.abs(v.z * PPT * SIN - r.y) > 0.8) r.y = toY(v.z);
        r.shot += dt;
        r.dust -= dt;
        if (v.moving && dt && r.dust <= 0) { // dust kicked up behind
          r.dust = 0.1;
          puff(v.x - Math.sin(v.facing) * 1.2 + spread(0.6), 0.15, v.z - Math.cos(v.facing) * 1.2 + spread(0.4), 0x8a7a5c, 0.16, 0.5, 0.5, 0.6);
        }
      }
      rockets = state.rockets;
      logs = state.logs;
      flying = state.flying;
      sites = state.units.filter((u) => u.alive && u.order === 'build').flatMap((u) => u.sites);
      const after = []; // things to add once the list has been gone through
      particles = particles.filter((p) => {
        p.age += dt;
        advance(p, dt);
        if (p.type === 'shard') {
          p.vy -= 13 * dt;
          if (p.kind === 'leaves' || p.kind === 'needles' || p.kind === 'petal') { // they drift down
            const drag = 0.12 ** dt;
            p.vx *= drag;
            p.vy *= drag;
            p.vz *= drag;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.spin += p.rate * dt;
          if (p.y <= 0.1 && p.vy <= 0) {
            p.y = 0.1;
            if (p.vy > -2.2) {
              settle(p);
              return false;
            }
            p.vy *= -0.3; // one or two bounces
            p.vx *= 0.5;
            p.vz *= 0.5;
            p.rate *= 0.5;
          }
        }
        if (p.age < p.life) return true;
        if (p.then) after.push(p.then);
        if (p.type === 'shard') settle(p);
        return false;
      });
      after.forEach((then) => then());
      splashes.splice(0).forEach(([x, z]) => splash(x, z));
    }

    // ---------- drawing into the 8-bit screen (coordinates are map pixels) ----------
    function dot(x, y, color) {
      x -= cx;
      y -= cy;
      if (x >= 0 && y >= 0 && x < canvas.width && y < canvas.height) screen[y * canvas.width + x] = color;
    }

    function fill(x, y, w, h, color) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, color);
    }

    // Translucency is a checkered stipple, since indices cannot be mixed.
    function disc(x, y, radius, color, alpha = 1) {
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy + radius));
        for (let i = x - half; i <= x + half; i++) {
          if (alpha >= 1 || BAYER[((y + dy) & 3) * 4 + (i & 3)] < alpha * 16) dot(i, y + dy, color);
        }
      }
    }

    function ring(x, y, radius, color) {
      for (let a = 0; a < Math.PI * 2; a += 0.6 / radius) {
        dot(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius * SIN), color);
      }
    }

    // Calls paint(screenIndex, pixel) for each solid pixel of a layer that is on screen.
    function each(layer, x, y, paint) {
      if (!layer) return;
      const left = x + layer.x - cx, top = y + layer.y - cy;
      const x0 = Math.max(0, -left), x1 = Math.min(layer.w, canvas.width - left);
      const y1 = Math.min(layer.h, canvas.height - top);
      for (let j = Math.max(0, -top); j < y1; j++) {
        const from = j * layer.w, to = (top + j) * canvas.width + left;
        for (let i = x0; i < x1; i++) if (layer.pix[from + i]) paint(to + i, layer.pix[from + i]);
      }
    }

    // Darkens as it goes, so only the shadowed pixels are visited. The mask, cleared
    // before each lot, keeps overlapping shadows from darkening twice.
    const castShadow = (at) => {
      if (shaded[at]) return;
      shaded[at] = 1;
      screen[at] = DARKEN[screen[at]];
    };
    const drawPixel = (at, color) => { screen[at] = color; };

    function drawGround() {
      screen.fill(0);
      land.need(cx, cy, cx + canvas.width, cy + canvas.height);
      const x0 = Math.max(area.x, cx), x1 = Math.min(area.x + area.w, cx + canvas.width);
      for (let y = Math.max(area.y, cy); y < Math.min(area.y + area.h, cy + canvas.height) && x1 > x0; y++) {
        const from = floorAt(x0, y);
        screen.set(floor.subarray(from, from + x1 - x0), (y - cy) * canvas.width + x0 - cx);
      }
    }

    // Bridge sections are laid over the ground, under everything else.
    function drawBridges() {
      const bridged = (x, z) => x >= 0 && z >= 0 && x < W && z < H && terrain[z * W + x] === BRIDGE;
      const top = Math.max(0, Math.floor(cy / (PPT * SIN)) - 2);
      const bottom = Math.min(H, Math.ceil((cy + canvas.height) / (PPT * SIN)) + 2);
      const tiles = [];
      for (let z = top; z < bottom; z++) {
        for (let x = 0; x < W; x++) {
          if (!bridged(x, z) || toX(x + 1) < cx - 8 || toX(x) > cx + canvas.width + 8) continue;
          const joins = [bridged(x, z - 1), bridged(x, z + 1), bridged(x - 1, z), bridged(x + 1, z)];
          const key = joins.map(Number).join('');
          if (!bridges.has(key)) bridges.set(key, baker.sprite(Models.bridge(...joins), 128, 112, 56, 72, 6));
          tiles.push([bridges.get(key), toX(x + 0.5), toY(z + 0.5)]);
        }
      }
      if (!tiles.length) return;
      shaded.fill(0);
      for (const [sprite, x, y] of tiles) each(sprite.shadow, x, y, castShadow);
      for (const [sprite, x, y] of tiles) each(sprite.body, x, y, drawPixel);
    }

    // The ripple where a man stands in the water; `front` is the half nearer us.
    function ripple(x, y, front) {
      for (let a = front ? 0 : Math.PI; a < (front ? Math.PI : Math.PI * 2); a += 0.09) {
        dot(Math.round(x + Math.cos(a) * 10), Math.round(y + Math.sin(a) * 10 * SIN), ink(0x8fb4be));
      }
    }

    // What to draw for a soldier now: shadow, layers and any muzzle flash.
    function unitImage(v) {
      const u = v.unit, set = troops[u.team];
      const dir = facingOf(u);
      const kind = u.kind === 'leader' ? 'rifle' : u.kind;
      const shooting = SHOT[Math.floor(v.shot / FRAME)];
      const rest = u.moving ? `walk${Math.floor(v.travel * 4.5) % WALK}` : null;
      let name;
      if (kind === 'grenade') {
        // Arm back, let go, then swing through.
        name = u.windup > 0 ? 'windup' : v.shot < 2 * FRAME ? 'throw' : v.shot < 5 * FRAME ? 'follow' : rest || 'ready';
      } else if (kind === 'mortar') {
        // Round up over the muzzle, down the tube, then doubled away from the thump.
        // Part set up, he is swinging it off his back, planting it or picking it up.
        const held = u.set > 0 && u.set < window.Sim.SETUP;
        name = u.windup > 0 ? (u.windup > window.Sim.DROP * 0.45 ? 'lift' : 'drop')
          : rest || (held ? (u.set < window.Sim.SETUP / 2 ? 'swing' : 'setup')
            : v.shot < 7 * FRAME ? 'duck' : u.set > 0 ? 'wait' : 'ready');
      } else if (kind === 'rocket') {
        name = shooting || rest || (v.engaged > 0 || u.order === 'defend' ? 'kneel' : 'ready');
      } else {
        // He holds his aim for the shot, even on the move, so the flash is on his barrel.
        name = shooting || rest || (v.engaged > 0 ? 'aim' : 'ready');
      }
      v.kneeling = (kind === 'rocket' && (name === 'kneel' || !!shooting))
        || (kind === 'mortar' && name !== 'ready' && name !== rest);
      // A man who has got down is another figure altogether.
      if (kind === 'rifle' && u.posture && !u.moving) {
        v.kneeling = true;
        return { dir, ...set.compose(`rifle_${u.posture}`, name, dir) };
      }
      return { dir, ...set.compose(kind, name, dir) };
    }

    // A toy flag: a stiff moulded pennant on a pole, standing on a disc unless a
    // man is carrying it.
    function flag(x, y, team, planted) {
      const edge = ink(0x0a0805), cloth = ink(COLORS[team]);
      if (planted) {
        disc(x, y, 7, edge);
        disc(x, y - 1, 6, cloth);
      }
      fill(x - 2, y - 40, 4, 40, edge);
      fill(x - 1, y - 39, 2, 38, ink(0xcfc9a8));
      for (let i = 0; i < 20; i++) {
        const top = y - 39 + Math.round((Math.sin(i * 0.45 - markerClock * 6) * 2 * i) / 20);
        const tall = 14 - Math.floor(i / 3);
        fill(x + 2 + i, top - 1, 1, tall + 2, edge);
        if (i < 19) fill(x + 2 + i, top, 1, tall, cloth);
      }
    }

    // Points down at a man, bobbing, so he can be found in a crowd.
    function arrow(x, y) {
      const top = y - 58 + Math.round(Math.sin(markerClock * 5) * 2);
      for (let i = 0; i < 8; i++) fill(x - 8 + i, top + i, 17 - 2 * i, 2, ink(0x0a0805));
      for (let i = 0; i < 6; i++) fill(x - 6 + i, top + 1 + i, 13 - 2 * i, 1, ink(0xffe25a));
    }

    // A phone turned over may send `resize` late, before the new size is in place,
    // or not at all, so each frame looks for itself. The column that widens for
    // building is found the same way.
    function refit() {
      const space = room();
      if (space.width > 0 && space.height > 0 && fitted !== `${space.width}x${space.height}`) resize();
    }

    // With `still`, nothing on the board is stirring, so it is drawn again only if
    // the view or the board has changed.
    function render(still) {
      refit();
      if (!floor) return;
      cx = Math.round(cam.x);
      cy = Math.round(cam.y);
      const where = `${cx},${cy}`;
      if (still && where === drawnAt) return;
      drawnAt = where;
      drawGround();
      drawBridges();

      const seen = (x, y) => x > cx - 140 && x < cx + canvas.width + 140 && y > cy - 80 && y < cy + canvas.height + 140;
      const scene = [];
      for (const p of props.values()) {
        if (seen(p.x, p.y)) scene.push({ x: p.x, y: p.y, shadow: p.image.shadow, layers: [[p.image.body, 0, 0]] });
      }
      let leader = null;
      for (const v of units.values()) {
        v.muzzle = null;
        v.image = null;
        if (!v.unit.alive) {
          if (!v.corpse) continue;
          const image = casualties.image(v.corpse);
          if (!seen(image.x, image.y)) continue;
          if (image.height !== undefined) disc(image.x, image.y, 6, ink(0x0a0805), 0.45);
          else if (wetAt(v.corpse.x, v.corpse.z)) Object.assign(image, { sink: 5, shadow: null });
          scene.push(image);
          continue;
        }
        if (v.unit.aboard) continue; // he shows as part of what he rides in
        if (!seen(v.x, v.y)) continue;
        const image = unitImage(v);
        const wading = wetAt(v.unit.x, v.unit.z);
        // Rocking from a knock shows when he is doing nothing else.
        if (v.shove && !wading) {
          const u = v.unit, busy = u.moving || v.shot < 4 * FRAME || u.windup > 0 || v.kneeling;
          const rocking = !busy && casualties.shoved(u, facingOf(u), v.shove.to, v.shove.t);
          if (rocking) Object.assign(image, rocking);
          else if (!busy) v.shove = null;
        }
        if (wading) {
          image.sink = v.kneeling ? 3 : 7;
          image.shadow = null;
          image.layers = image.layers.slice(1); // no base plate under water
        }
        if (image.mouth) {
          const [mx, my] = image.mouth[image.mouth.length >> 1];
          v.muzzle = [v.x + mx, v.y + (image.sink || 0) + my];
        }
        v.image = { x: v.x, y: v.y, view: v, ...image };
        scene.push(v.image);
        if (v.unit.kind === 'leader') leader = v;
      }

      for (const r of rides.values()) {
        r.image = seen(r.x, r.y) ? rideImage(r) : null;
        if (r.image) scene.push(r.image);
      }

      // Loose logs waiting to be collected, and gear that men have lost.
      const lift = Math.round((LIFT - 0.1) * PPT * COS);
      const lying = (thing, sprite) => {
        const x = toX(thing.x), y = toY(thing.z);
        if (sprite) scene.push({ x, y, shadow: { ...sprite, x: sprite.x + 2, y: sprite.y + lift + 2 }, layers: [[sprite, 0, lift]] });
      };
      for (const log of logs) if (seen(toX(log.x), toY(log.z))) lying(log, looseSprite('log', yawOf(log.yaw), 0));
      for (const p of flying) {
        if (p.wait > 0 || !seen(toX(p.x), toY(p.z))) continue;
        const spin = ((Math.floor(p.spin) % SPINS) + SPINS) % SPINS;
        scene.push({
          x: toX(p.x), y: toY(p.z),
          layers: [[looseSprite('log', yawOf(p.yaw), spin), 0, -Math.round((p.y - LIFT) * PPT * COS)]],
        });
        if (p.y > 0.3) disc(toX(p.x), toY(p.z), 3, ink(0x0a0805), 0.45);
      }
      for (const gear of litter) {
        if (!seen(toX(gear.x), toY(gear.z))) continue;
        if (gear.stand) scene.push({ x: toX(gear.x), y: toY(gear.z), shadow: gear.stand.shadow, layers: [[gear.stand.body, 0, 0]] });
        else lying(gear, gear.image);
      }
      // What is thrown up out of a mortar pointing away from the camera is behind
      // its man.
      for (const p of particles) {
        if (p.behind) scene.push({ x: toX(p.x), y: p.behind.y - 1, layers: [], draw: () => drawParticle(p) });
      }
      const hidden = new Set();
      for (const r of rockets) {
        const v = r.kind === 'mortar' && units.get(r.id), k = r.t / r.total;
        if (!v || k > 0.1 || !away(facingOf(v.unit))) continue;
        hidden.add(r);
        scene.push({ x: v.x, y: v.y - 1, layers: [], draw: () => drawShell(r, k) });
      }

      // Loose pieces take their place among the scenery, by the ground under them.
      for (const p of particles) {
        if (p.type === 'topple') {
          const image = p.frame(Math.min(p.count - 1, Math.floor((p.age / p.life) * p.count)));
          scene.push({ x: p.x, y: p.y, shadow: image.shadow, layers: [[image.body, 0, 0]] });
        } else if (p.type === 'shard' && seen(toX(p.x), toY(p.z))) {
          const spin = ((Math.floor(p.spin) % SPINS) + SPINS) % SPINS;
          scene.push({
            x: toX(p.x), y: toY(p.z),
            layers: [[p.sprite ? p.sprite(yawOf(p.yaw), spin) : looseSprite(p.kind, yawOf(p.yaw), spin), 0,
              -Math.round((p.y - LIFT) * PPT * COS)]],
          });
          if (p.y > 0.3) disc(toX(p.x), toY(p.z), 3, ink(0x0a0805), 0.45);
        }
      }

      // Flags stand among the soldiers; a carried one rides on its man's back.
      for (const m of markers) {
        if (m.type !== 'flag') continue;
        const bearer = m.carrier && units.get(m.carrier);
        const x = bearer ? bearer.x - 4 : toX(m.x), y = bearer ? bearer.y : toY(m.z);
        if (seen(x, y)) scene.push({ x, y: y + (bearer ? 1 : 0), draw: () => flag(x, y - (bearer ? 14 : 0), m.team, !bearer) });
      }

      // Overlapping shadows darken the ground only once.
      shaded.fill(0);
      for (const s of scene) each(s.shadow, s.x, s.y, castShadow);

      // Rings go round a man's base, far enough out that it never covers them.
      const around = (v) => (v.vehicle ? Math.round(v.vehicle.radius * PPT) + 13 : troops[v.unit.team].half + 3);
      const ringed = (id) => {
        const v = units.get(id);
        return v ? (v.unit.alive && !v.unit.aboard ? v : null) : rides.get(id);
      };
      // The leader's yellow ring goes with him into a vehicle.
      for (const r of rides.values()) {
        if (r.vehicle.crew.some((id) => units.get(id)?.unit.kind === 'leader')) leader = r;
      }
      if (leader) {
        ring(leader.x, leader.y, around(leader) + 1, ink(0xe8d85a));
        ring(leader.x, leader.y, around(leader), ink(0x8a7c22));
      }
      // Soldiers picked out for their own orders are ringed in white.
      for (const id of selection) {
        const v = ringed(id);
        if (!v) continue;
        const radius = around(v) + (v === leader ? 3 : 0); // outside the leader's yellow
        ring(v.x, v.y, radius + 1, ink(0xf4f4e8));
        ring(v.x, v.y, radius, ink(0xb4b4a8));
      }
      const aimed = marked && ringed(marked);
      if (aimed) {
        ring(aimed.x, aimed.y, around(aimed) + 1, ink(SIGHT_INK.fire));
        ring(aimed.x, aimed.y, around(aimed), ink(SIGHT_INK.fire));
      }
      if (flagAt) {
        ring(toX(flagAt.x), toY(flagAt.z), 15, ink(0xffe25a));
        ring(toX(flagAt.x), toY(flagAt.z), 7, ink(0xffe25a));
      }
      // A dashed circle marks the ground to bring things home to.
      for (const m of markers) {
        if (!m.zone) continue;
        const radius = m.zone * PPT;
        for (let a = 0; a < Math.PI * 2; a += 1 / radius) {
          if (Math.floor(a * 10) % 2) continue;
          const x = Math.round(toX(m.x) + Math.cos(a) * radius), y = Math.round(toY(m.z) + Math.sin(a) * radius * SIN);
          dot(x, y, ink(COLORS[m.team]));
          dot(x, y + 1, ink(COLORS[m.team]));
        }
      }
      // Where bridge sections are about to be laid, outlined in dashes.
      for (const i of sites) {
        const x = (i % W) * PPT, y0 = toY(Math.floor(i / W)) + 1, y1 = toY(Math.floor(i / W) + 1) - 1;
        for (let k = 0; k < PPT; k++) if (k % 6 < 3) { dot(x + k, y0, ink(0xffe25a)); dot(x + k, y1, ink(0xffe25a)); }
        for (let y = y0; y < y1; y++) if ((y - y0) % 6 < 3) { dot(x + 1, y, ink(0xffe25a)); dot(x + PPT - 2, y, ink(0xffe25a)); }
      }
      if (cursorAt) {
        const x = Math.floor(cursorAt.x) * PPT - cx, z = Math.floor(cursorAt.z);
        for (let y = toY(z) - cy; y < toY(z + 1) - cy; y++) {
          for (let i = Math.max(0, x); i < Math.min(canvas.width, x + PPT); i++) {
            if (y >= 0 && y < canvas.height) screen[y * canvas.width + i] = HIGHLIGHT[screen[y * canvas.width + i]];
          }
        }
      }

      scene.sort((a, b) => a.y - b.y);
      for (const s of scene) {
        if (s.draw) {
          s.draw();
          continue;
        }
        // A man in the water sinks a little and is cut off at the surface.
        const sink = s.sink || 0, surface = s.sink ? (s.y + 1 - cy) * canvas.width : Infinity;
        const paint = s.sink ? (at, color) => { if (at < surface) screen[at] = color; } : drawPixel;
        const flash = () => {
          const at = (mouth) => mouth.map(([x, y]) => [s.x + x, s.y + sink + y]);
          if (s.mouth) muzzleFlash(dot, at(s.mouth), s.dir, s.age);
          if (s.blast) muzzleFlash(dot, at(s.blast.mouth), s.blast.dir, s.blast.age);
        };
        // Firing away from the camera, the flash is behind his head and body.
        const behind = away(s.dir);
        if (s.sink) ripple(s.x, s.y, false);
        s.layers.forEach(([layer, dx, dy], i) => {
          if (behind && i === s.layers.length - 1) flash();
          each(layer, s.x + dx, s.y + sink + dy, paint);
        });
        if (!behind) flash();
        if (s.sink) ripple(s.x, s.y, true);
      }

      for (const s of scene) {
        const u = s.ride ? s.ride.vehicle : s.view && s.view.unit;
        if (!u || !u.alive || u.hp >= u.maxHp) continue;
        const top = s.y - (s.ride ? 58 : s.view.kneeling ? 34 : 42), wide = s.ride ? 30 : 16;
        fill(s.x - (wide >> 1) - 1, top, wide + 2, 4, ink(0x0a0805));
        fill(s.x - (wide >> 1), top + 1, Math.max(1, Math.round((wide * u.hp) / u.maxHp)), 2, ink(u.team === 'tan' ? 0xf0d4a0 : 0x8fdc4a));
      }

      for (const m of markers) {
        const v = m.type === 'arrow' && units.get(m.unit);
        if (v && v.unit.alive) arrow(v.x, v.y);
      }

      drawSpray();
      for (const p of particles) if (!p.behind) drawParticle(p);
      for (const r of rockets) {
        if (hidden.has(r)) continue;
        const k = Math.min(1, r.t / r.total);
        if (r.kind === 'grenade') {
          // A high lob, with a shadow on the ground to show where it is heading.
          const height = 1.3 + Math.sin(Math.PI * k) * 1.8 - 1.3 * k * k;
          disc(toX(r.x), toY(r.z), 2, ink(0x0a0805), 0.6);
          disc(toX(r.x), toY(r.z, height), 3, ink(0x0a0805));
          disc(toX(r.x), toY(r.z, height), 2, ink(COLORS[r.team]));
        } else if (r.kind === 'mortar') drawShell(r, k);
        else drawRocket(flight(r), k);
      }
      if (box) drawBox();
      if (held) drawHold();
      if (mark) drawOrder(ringed);
      if (sight) drawSight(sight.at[0] + cx, sight.at[1] + cy, sight.kind);
      else if (flash && performance.now() < flash.until) {
        const v = ringed(flash.id);
        if (v) drawSight(v.x, v.y - 14, flash.kind);
      }

      for (let i = 0; i < screen.length; i++) rgba[i] = SCREEN[screen[i]];
      ctx.putImageData(image, 0, 0);
    }

    // The pointer in game pixels, measured from the canvas corner.
    function pointer(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return [Math.floor(((clientX - r.left) / r.width) * canvas.width),
        Math.floor(((clientY - r.top) / r.height) * canvas.height)];
    }

    // The frontmost standing soldier of a team whose figure is under the pointer:
    // one actually drawn there, or else one it is close beside.
    function unitAt(clientX, clientY, team) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let best = null, bestOn = false;
      for (const v of units.values()) {
        if (!v.unit.alive || v.unit.aboard || v.unit.team !== team) continue;
        const on = covers(v.image, x, y);
        const near = Math.abs(x - v.x) <= 13 && y >= v.y - 36 && y <= v.y + 11;
        if ((on || near) && (!best || on > bestOn || (on === bestOn && v.y > best.y))) [best, bestOn] = [v, on];
      }
      // Or a manned vehicle of that side, if it is in front of him.
      const ride = vehicleAt(clientX, clientY);
      if (ride && (ride.team === team) && (!best || toY(ride.z) > best.y)) return ride.id;
      return best && best.unit.id;
    }

    // For a finger that just misses: the nearest standing soldier, of one team if
    // given, within `reach` CSS pixels of the box round him.
    function unitNear(clientX, clientY, reach, team) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let best = null, bestD = (reach * canvas.width) / canvas.getBoundingClientRect().width;
      for (const v of units.values()) {
        if (!v.unit.alive || v.unit.aboard || (team && v.unit.team !== team)) continue;
        const d = Math.hypot(Math.max(0, Math.abs(x - v.x) - 13), Math.max(0, v.y - 36 - y, y - v.y - 11));
        if (d <= bestD) [best, bestD] = [v, d];
      }
      return best && best.unit.id;
    }

    // Whether a figure as last drawn has a pixel at this point of the map. A man
    // lying down reaches far to either side of where he is.
    const covers = (image, x, y) => !!image && image.layers.some(([layer, dx, dy]) => {
      if (!layer) return false;
      const u = x - image.x - dx - layer.x, v = y - image.y - (image.sink || 0) - dy - layer.y;
      return u >= 0 && v >= 0 && u < layer.w && v < layer.h && layer.pix[v * layer.w + u] > 0;
    });

    // Sprites for use off the battlefield: pixels as [dx, dy, colour] from the
    // spot the thing stands on, and its shadow.
    const spots = (layer) => [...layer.pix.keys()].filter((i) => layer.pix[i])
      .map((i) => [(i % layer.w) + layer.x, Math.floor(i / layer.w) + layer.y, layer.pix[i]]);
    const rgb = (index) => {
      const abgr = SCREEN[index];
      return ((abgr & 255) << 16) | (abgr & 0xff00) | ((abgr >> 16) & 255);
    };
    const coloured = (list) => list.map(([x, y, index]) => [x, y, rgb(index)]);
    const cutout = ({ body, shadow, muzzle, rear }) => ({ muzzle, rear, shadow: spots(shadow), pixels: coloured(spots(body)) });
    // Pictures off the battlefield may be lit from somewhere else.
    const under = (from, make) => {
      baker.light(from);
      const made = make();
      baker.light();
      return made;
    };
    // A man at `scale` times his size in the game. The logo's are kept.
    const portraits = new Map();
    const portrait = (team, kind, pose, facing, scale, from) => {
      const key = [team, kind, pose, facing, scale, from].join('/');
      if (!portraits.has(key)) portraits.set(key, under(from, () => cutout(troops[team].portrait(kind, pose, facing, scale))));
      return portraits.get(key);
    };
    // A flat shape moulded in the green army men's plastic, lit and coloured as
    // they are, and facing the camera. The shape is in screen pixels, y up; gives
    // [dx, dy, colour] from its origin. `round` is how far in its edges are rounded.
    function moulding(shape, round) {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: round, curveSegments: 8, bevelSegments: 6,
        bevelSize: round, bevelThickness: round, bevelOffset: -round,
      });
      geometry.scale(1 / PPT, 1 / PPT, 1 / PPT);
      // Paler at the top and deeper at the foot, or a broad face looks painted.
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox, at = geometry.attributes.position;
      const shade = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) shade.fill(0.8 + 0.95 * ((at.getY(i) - min.y) / (max.y - min.y)), i * 3, i * 3 + 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      const mesh = new THREE.Mesh(geometry, window.Soldiers.plastic(GREEN_PLASTIC));
      // Leant back to face the camera, and raised clear of the shadow catcher.
      const raised = 24; // screen pixels
      mesh.rotation.x = -PITCH;
      mesh.position.y = raised / (PPT * COS);
      const { body } = baker.sprite(mesh, 128, 128, 64, 96, 0);
      geometry.dispose();
      mesh.material.dispose();
      return coloured(spots(body)).map(([x, y, color]) => [x, y + raised, color]);
    }
    // A toy building, standing where `spot` would put it, which settles its roof
    // colour. `tip` leans it back, to show more of its front and less roof.
    function building(type, spot, scale, tip = 0, from) {
      const mesh = Models.prop(type, spot, []);
      mesh.position.set(0, 0, 0);
      mesh.scale.setScalar(scale);
      mesh.rotation.x = -tip;
      return under(from, () => cutout(baker.sprite(mesh, 288, 240, 112, 170, 0))); // flat colour reads cleaner small
    }
    // One of the pieces a building comes apart into, centred on the spot.
    const fragment = (kind, yaw, spin) => coloured(spots(looseSprite(kind, yaw, spin)))
      .map(([x, y, color]) => [x, y + Math.round(LIFT * PPT * COS), color]);
    // The burst of a hit as the game draws it, round the flash. Each part is caught
    // at the moment that shows it best.
    function explosion(random) {
      const live = particles, buffer = screen, camera = [cx, cy];
      particles = [];
      bang(0, 0, random);
      const made = particles;
      particles = live;
      const wide = canvas.width, tall = canvas.height;
      screen = new Uint8Array(wide * tall);
      cx = toX(0) - (wide >> 1);
      cy = toY(0, 0.4) - (tall >> 1);
      const when = { flash: 0.02, flame: 0.045, spark: 0.09, chip: 0.16, puff: 0.3 };
      // Stippled smoke flickers past in play, but in a still it looks like mesh:
      // here it is solid and paler. It goes behind the flame, and in front of the
      // clods, which would otherwise pock it.
      const layer = (p) => ({ chip: 0, puff: 1 }[p.type] ?? 2);
      made.sort((a, b) => layer(a) - layer(b)).forEach((p, n) => {
        for (let t = 0; t < when[p.type]; t += 1 / 60) advance(p, 1 / 60);
        p.age = when[p.type];
        if (p.type === 'puff') Object.assign(p, { alpha: 1 / (1 - p.age / p.life), color: ink(n % 2 ? 0x8c8478 : 0xb4ac9e) });
        if (p.age < p.life) drawParticle(p);
      });
      const out = [];
      screen.forEach((index, i) => index && out.push([(i % wide) - (wide >> 1), Math.floor(i / wide) - (tall >> 1), rgb(index)]));
      screen = buffer;
      [cx, cy] = camera;
      return out;
    }

    // The soldiers of a team touched by a box dragged between two points.
    function unitsIn(from, to, team) {
      const a = pointer(from.x, from.y), b = pointer(to.x, to.y);
      const x = Math.round(cam.x), y = Math.round(cam.y);
      const left = Math.min(a[0], b[0]) + x, right = Math.max(a[0], b[0]) + x;
      const top = Math.min(a[1], b[1]) + y, bottom = Math.max(a[1], b[1]) + y;
      const boxed = (v) => v.x >= left - 8 && v.x <= right + 8 && v.y >= top - 6 && v.y <= bottom + 28;
      return [
        ...[...units.values()].filter((v) => v.unit.alive && !v.unit.aboard && v.unit.team === team && boxed(v)).map((v) => v.unit.id),
        ...[...rides.values()].filter((r) => r.vehicle.team === team && boxed(r)).map((r) => r.vehicle.id),
      ];
    }

    // The box being dragged out, between two points; null hides it.
    function showBox(from, to) {
      box = from ? [pointer(from.x, from.y), pointer(to.x, to.y)] : null;
    }

    // A finger held still shows that it will draw a box, with a ring wide enough
    // to be seen round it.
    function showHold(at) {
      held = at ? pointer(at.x, at.y) : null;
    }

    function drawHold() {
      const [x, y] = [held[0] + cx, held[1] + cy];
      const out = Math.round((40 * canvas.width) / canvas.getBoundingClientRect().width);
      for (const [radius, color] of [[out + 1, ink(0x0a0805)], [out, ink(0xf4f4e8)], [out - 1, ink(0xf4f4e8)], [out - 2, ink(0x0a0805)]]) {
        for (let a = 0; a < Math.PI * 2; a += 0.6 / radius) {
          dot(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius), color);
        }
      }
    }

    function drawBox() {
      const [[ax, ay], [bx, by]] = box;
      const x = Math.min(ax, bx) + cx, y = Math.min(ay, by) + cy;
      const w = Math.abs(ax - bx) + 1, h = Math.abs(ay - by) + 1;
      // A light line with a dark one inside it, to show on any ground.
      for (const [inset, color] of [[1, ink(0x0a0805)], [0, ink(0xf4f4e8)]]) {
        fill(x + inset, y + inset, w - inset * 2, 1, color);
        fill(x + inset, y + h - 1 - inset, w - inset * 2, 1, color);
        fill(x + inset, y + inset, 1, h - inset * 2, color);
        fill(x + w - 1 - inset, y + inset, 1, h - inset * 2, color);
      }
    }

    // `kind` is 'move', 'fire' (in range: a click shoots) or 'far'; null hides it.
    // `target` is the soldier to ring as the one being aimed at.
    function showSight(at, kind, target) {
      sight = at && kind ? { at: pointer(at.x, at.y), kind } : null;
      marked = target || null;
    }

    // A finger does not hover, so it sees the sight only after it has tapped.
    function flashSight(id, kind) {
      flash = { id, kind, until: performance.now() + 900 };
    }

    // Marks where an order was just given, on the ground or on the soldier or
    // vehicle with an id.
    function showOrder(kind, at) {
      mark = { kind, at, since: performance.now() };
    }

    // Green arrows close on the ground to go to; red corners clamp on what to
    // shoot. How far out each frame stands, and the next to last is blank, so
    // that it blinks as it goes.
    const MARK = [22, 17, 13, 9, 12, 9, 0, 9];
    function drawOrder(ringed) {
      const frame = Math.floor((performance.now() - mark.since) / 80);
      const v = mark.at.x === undefined && ringed(mark.at);
      if (frame >= MARK.length || v == null) { mark = null; return; } // over, or he has fallen
      const r = MARK[frame];
      if (!r) return;
      const x = v ? v.x : toX(mark.at.x), y = v ? v.y : toY(mark.at.z), flat = Math.round(r * SIN);
      const pixels = [];
      for (const s of [-1, 1]) {
        if (mark.kind === 'move') {
          for (let k = 0; k < 6; k++) {
            for (let j = -k; j <= k; j++) pixels.push([s * (r + k), j], [j, s * (flat + k)]);
          }
        } else {
          for (const t of [-1, 1]) {
            for (let k = 0; k < 7; k++) {
              for (const w of [0, 1]) pixels.push([s * (r + 4 - k), t * (flat + 4 - w)], [s * (r + 4 - w), t * (flat + 4 - k)]);
            }
          }
        }
      }
      const color = ink(mark.kind === 'move' ? 0x9ccc50 : SIGHT_INK.fire), edge = ink(0x0a0805);
      for (const [i, j] of pixels) fill(x + i - 1, y + j - 1, 3, 3, edge);
      for (const [i, j] of pixels) dot(x + i, y + j, color);
    }

    // At a point of the map, in its own pixels.
    function drawSight(x, y, kind) {
      const color = ink(SIGHT_INK[kind]), edge = ink(0x0a0805);
      const pixels = [];
      for (let d = 3; d <= 7; d++) pixels.push([d, 0], [-d, 0], [0, d], [0, -d]);
      // In range it also closes into corner brackets round a centre dot, so the
      // change does not rest on colour alone.
      if (kind === 'fire') {
        pixels.push([0, 0]);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) pixels.push([sx * 6, sy * 6], [sx * 5, sy * 6], [sx * 4, sy * 6], [sx * 6, sy * 5], [sx * 6, sy * 4]);
        }
      }
      for (const [i, j] of pixels) fill(x + i - 1, y + j - 1, 3, 3, edge);
      for (const [i, j] of pixels) dot(x + i, y + j, color);
    }

    // A bazooka rocket flies dead straight, in screen pixels, from the mouth of
    // the tube to the target, with a smoke trail that hangs behind it.
    const flights = new WeakMap();
    function flight(r) {
      let f = flights.get(r);
      if (!f) {
        const v = units.get(r.id) || rides.get(r.id);
        const [sx, sy] = (v && v.muzzle) || [toX(r.from.x), toY(r.from.z, 1)];
        f = { sx, sy, ex: toX(r.tx), ey: toY(r.tz, 0.5), total: r.total };
        flights.set(r, f);
        add({ type: 'trail', ...f, life: r.total + 0.45 });
      }
      return f;
    }

    // A mortar round climbs far higher than a grenade and takes its time, from the
    // mouth of the tube to the ground.
    const shells = new WeakMap();
    function drawShell(r, k) {
      let s = shells.get(r);
      if (!s) {
        const v = units.get(r.id), mouth = v && troops[v.unit.team].mortarEnd(facingOf(v.unit));
        s = {
          x: r.from.x + (mouth ? mouth.x : 0), y: mouth ? mouth.y : 0.5, z: r.from.z + (mouth ? mouth.z : 0),
          peak: 3.6 + Math.hypot(r.tx - r.from.x, r.tz - r.from.z) * 0.2,
        };
        shells.set(r, s);
      }
      const at = (t) => {
        const x = s.x + (r.tx - s.x) * t, z = s.z + (r.tz - s.z) * t;
        const height = s.y * (1 - t) + 4 * s.peak * t * (1 - t);
        return [toX(x), toY(z, height), toX(x), toY(z), height];
      };
      const [px, py, gx, gy, height] = at(k);
      const dark = ink(0x0a0805);
      // Its shadow, small while it is high and spreading as it comes down. Not at
      // first, when it would fall across the man firing it.
      if (k > 0.12) disc(gx, gy, 2 + Math.round(3 * Math.max(0, 1 - height / s.peak)), dark, 0.55);
      for (let n = 9; n >= 1; n--) {
        const t = k - n * 0.014;
        if (t > 0) disc(...at(t).slice(0, 2), 1, ink(0xbcb8aa), 0.8 - n * 0.07);
      }
      // Nose first along its path, once it is clear of the flash at the mouth.
      if (k < 0.05) return;
      const [ax, ay] = at(k + 0.01);
      const heading = (Math.round(Math.atan2(py - ay, ax - px) / (Math.PI / 8)) + 16) % 16;
      const sprite = troops[r.team].shell(heading);
      // A dark line round it, to stand out from the ground.
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) each(sprite, px + dx, py + dy, (i) => { screen[i] = dark; });
      each(sprite, px, py, drawPixel);
    }

    // Calls paint(x, y) every `step` pixels along a flight, from `a` to `b` pixels out.
    function along(f, a, b, step, paint) {
      const length = Math.hypot(f.ex - f.sx, f.ey - f.sy) || 1;
      for (let d = Math.max(0, a); d <= Math.min(length, b); d += step) {
        paint(Math.round(f.sx + ((f.ex - f.sx) * d) / length), Math.round(f.sy + ((f.ey - f.sy) * d) / length), d / length);
      }
    }

    function drawRocket(f, k) {
      const head = Math.hypot(f.ex - f.sx, f.ey - f.sy) * k;
      const stroke = (a, b, radius, color) => along(f, a, b, 1, (x, y) => disc(x, y, radius, color));
      stroke(head - 20, head - 10, 2, ink(0xd8621c)); // exhaust flame
      stroke(head - 15, head - 10, 2, ink(0xffd25a));
      stroke(head - 10, head, 2, ink(0x0a0805));
      stroke(head - 9, head - 1, 1, ink(0xe8e4d0));
    }

    function drawParticle(p) {
      const x = toX(p.x), y = toY(p.z, p.y);
      if (p.type === 'shard' || p.type === 'topple') return; // drawn among the scenery
      if (p.type === 'flame') {
        const t = p.age / p.life, r = Math.max(1, Math.round(p.size * (1 - t * 0.6)));
        const color = ink(t < 0.2 ? 0xfff6c0 : t < 0.45 ? 0xffc23a : t < 0.75 ? 0xe4601a : 0x742610);
        disc(x, y, r, color, t > 0.75 ? 0.6 : 1);
        disc(x + Math.round(p.vx * 1.6), y - r + 1, Math.max(1, r >> 1), color); // a ragged lick
      } else if (p.type === 'spark') {
        const tail = [toX(p.x - p.vx * 0.035), toY(p.z - p.vz * 0.035, p.y - p.vy * 0.035)];
        const steps = Math.max(1, Math.abs(tail[0] - x), Math.abs(tail[1] - y));
        for (let n = 0; n <= steps; n++) {
          dot(Math.round(x + ((tail[0] - x) * n) / steps), Math.round(y + ((tail[1] - y) * n) / steps), ink(n < steps / 3 ? 0xfff2a0 : 0xff9a28));
        }
      } else if (p.type === 'flash') {
        // A spiky star for an instant.
        p.rays.forEach((length, k) => {
          const a = (k / p.rays.length) * Math.PI * 2;
          for (let d = 0; d < length; d++) {
            const px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d * SIN);
            fill(px, py, d < length * 0.6 ? 3 : 1, d < length * 0.6 ? 2 : 1, ink(d < length * 0.5 ? 0xfffbe0 : 0xffc23a));
          }
        });
      } else if (p.type === 'trail') {
        const length = Math.hypot(p.ex - p.sx, p.ey - p.sy);
        along(p, 0, length * Math.min(1, p.age / p.total) - 18, 3, (px, py, at) => {
          const since = p.age - at * p.total; // seconds since the rocket passed here
          disc(px, py, 1 + Math.floor(since * 7), ink(0xbcb8aa), 0.9 * (1 - since / (p.life - p.total)));
        });
      } else if (p.type === 'chip') {
        fill(x, y, 2, 2, p.color);
      } else if (p.type === 'puff') {
        const radius = Math.max(1, Math.round(p.radius * PPT * (0.5 + p.age / p.life)));
        disc(x, y, radius, p.color, p.alpha * (1 - p.age / p.life));
      } else {
        const [sx, sy] = p.from.muzzle || [x, y];
        const tx = toX(p.tx), ty = toY(p.tz, p.ty);
        const steps = Math.max(Math.abs(tx - sx), Math.abs(ty - sy));
        const color = ink(0xf1df9a);
        for (let i = Math.round(steps * 0.15); i < steps * 0.75; i++) {
          dot(Math.round(sx + ((tx - sx) * i) / steps), Math.round(sy + ((ty - sy) * i) / steps), color);
        }
      }
    }

    // Water flung from any sprinkler still standing: two jets of drops that sweep
    // round, drawn pixel by pixel.
    function drawSpray() {
      const light = ink(0xc8dce0), shade = ink(0x6e98ac);
      layout.forEach((type, i) => {
        if (type !== 'sprinkler') return;
        const x = (i % W) + 0.5, z = Math.floor(i / W) + 0.5;
        for (let jet = 0; jet < 2; jet++) {
          for (let k = 0; k < 36; k++) {
            const t = (k / 36 + markerClock * 1.4) % 1, stray = ((k * 7) % 5) - 2; // of five ways across the fan
            // Each drop keeps the heading the nozzle had when it left.
            const a = jet * Math.PI + (markerClock - t / 1.4) * 2.2 + stray * 0.11 * t;
            const reach = 0.35 + t * (2 + ((k * 3) % 4) * 0.08);
            const px = toX(x + Math.sin(a) * reach);
            const py = toY(z + Math.cos(a) * reach, 0.35 + Math.sin(t * Math.PI) * (0.8 + stray * 0.05));
            dot(px, py, light);
            dot(px + 1, py, k % 2 ? light : shade);
            // Drops swell as they fall.
            if (t > 0.4 && k % 2) {
              dot(px, py + 1, shade);
              dot(px + 1, py + 1, shade);
            }
          }
        }
      });
    }

    const showFlag = (p) => { flagAt = p || null; };
    const showCursor = (p) => { cursorAt = p || null; };
    const showSelection = (ids) => { selection = ids; };
    const showMarkers = (list, time) => { markers = list; markerClock = time; };

    // Everything drawn that does not depend on the map, by the cache it goes in.
    const caches = {
      ...Object.fromEntries(Object.entries(troops).map(([team, set]) => [team, set.cache])),
      shadows, motors, loose, bridges, portraits,
    };
    if (window.Art) {
      for (const [name, entries] of Object.entries(unpackArt(window.Art))) {
        for (const [key, picture] of entries) caches[name].set(key, picture);
      }
      window.Art = null; // unpacked, so the packed text is let go
    }
    // Draws all of it, for tools/bake.py to keep.
    function drawAll() {
      const teams = Object.keys(troops);
      prepareSoldiers(teams.flatMap((team) => ['rifle', 'rocket', 'grenade', 'mortar'].map((kind) => ({ team, kind }))));
      Object.keys(window.Kinds.SETTINGS).forEach(prepareSetting);
      prepareVehicles(teams.flatMap((team) => Object.keys(window.Vehicles.TYPES).map((kind) => ({ kind, team: team === 'tan' ? team : null }))));
      for (const set of Object.values(troops)) for (let dir = 0; dir < DIRS; dir++) set.planted(dir);
      for (let n = 0; n < 16; n++) {
        const joins = [8, 4, 2, 1].map((bit) => !!(n & bit));
        bridges.set(joins.map(Number).join(''), baker.sprite(Models.bridge(...joins), 128, 112, 56, 72, 6));
      }
      while (unmade.length) unmade.shift()();
      return caches;
    }

    window.addEventListener('resize', resize);
    resize();
    return { reset, sync, render, prepare, waiting, drawAll, onEvent, setProp, addUnit, removeUnit, addVehicle, removeVehicle, vehicleAt, pick, pan, scroll, zoomBy, zoomStep, lookAt, follow, showFlag, showCursor, showSight, flashSight, showOrder, showSelection, showMarkers, showBox, showHold, unitAt, unitNear, unitsIn, sceneryAt, takeSounds, extent, focus, portrait, building, fragment, explosion, moulding };
  }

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

  // The palette colour nearest a given one, for drawing outside the 8-bit screen.
  const css = (hex) => `rgb(${palette[ink(hex)].join()})`;

  window.View = { create, materials: MAT, createBaker, facing, ink, css, plate, project, bore, muzzleFlash, SCREEN, DARKEN };
})();
