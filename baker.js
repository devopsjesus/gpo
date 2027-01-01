// Draws models into sprites and the ground's flat things, with three.js, on the
// canvas that stands in for the art tool. Play only copies what comes out.
(function () {
  const { W, H } = window.Sim;
  const { PPT, SIN, COS, nearest, DARKEN, toIndices, tidy, crop, areaOf } = window.Pixels;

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

    function lens(w, h, ax, ay, target) {
      const camera = new THREE.OrthographicCamera(-ax / PPT, (w - ax) / PPT, ay / PPT, -(h - ay) / PPT, 0.1, 200);
      camera.position.set(target.x, target.y + SIN * 60, target.z + COS * 60);
      camera.lookAt(target);
      return camera;
    }

    // What has just been rendered, shrunk to w by h.
    function read(w, h) {
      shrunk.width = w;
      shrunk.height = h;
      shrink.imageSmoothingQuality = 'high';
      shrink.drawImage(renderer.domElement, 0, 0, w, h);
      return shrink.getImageData(0, 0, w, h).data;
    }

    function shoot(scene, w, h, ax, ay, target) {
      renderer.setSize(w * SS, h * SS, false);
      renderer.render(scene, lens(w, h, ax, ay, target));
      return read(w, h);
    }

    // Figures get a harder, lower light than the ground so their shapes read.
    const SPRITE_SUN = window.Daylight.sun;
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

    // One pixel a game pixel, unblended: how far south, in quarter tiles plus
    // one, the surface of `object` lies; 0 where it is not.
    const southward = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: 'varying float south; void main() { vec4 at = modelMatrix * vec4(position, 1.0); south = at.z;'
        + ' gl_Position = projectionMatrix * viewMatrix * at; }',
      fragmentShader: 'varying float south; void main() { gl_FragColor = vec4((floor(south * 4.0 + 0.5) + 1.0) / 255.0, 0.0, 0.0, 1.0); }',
    });
    // The depth of each of the things that hide men, over the box it shows in, in
    // the field's pixels. They are drawn side by side on squares and read back a
    // square at a time, which is far quicker than one by one.
    const SHEET = 1024;
    function depths(objects) {
      const boxes = objects.map((object) => {
        object.updateMatrixWorld(true);
        const { min, max } = new THREE.Box3().setFromObject(object);
        const x0 = Math.floor(min.x * PPT) - 1, w = Math.ceil(max.x * PPT) + 1 - x0;
        const y0 = Math.floor((min.z * SIN - max.y * COS) * PPT) - 1, h = Math.ceil((max.z * SIN - min.y * COS) * PPT) + 1 - y0;
        return { object, x0, y0, w, h };
      });
      const wide = Math.max(SHEET, ...boxes.map((box) => box.w)), high = Math.max(SHEET, ...boxes.map((box) => box.h));
      // Set out in rows, the tallest first.
      const sheets = [];
      let left = 0, top = 0, tall = 0;
      for (const box of [...boxes].sort((a, b) => b.h - a.h)) {
        if (left + box.w > wide) { left = 0; top += tall; tall = 0; }
        if (!sheets.length || top + box.h > high) { sheets.push([]); left = top = tall = 0; }
        sheets[sheets.length - 1].push(Object.assign(box, { left, top }));
        left += box.w;
        tall = Math.max(tall, box.h);
      }
      const whole = areaOf(), middle = new THREE.Vector3(W / 2, 0, H / 2);
      const scene = new THREE.Scene();
      scene.overrideMaterial = southward;
      for (const sheet of sheets) {
        renderer.setSize(wide, high, false);
        renderer.clear();
        renderer.setScissorTest(true);
        for (const { object, x0, y0, w, h, left, top } of sheet) {
          renderer.setViewport(left, high - top - h, w, h);
          renderer.setScissor(left, high - top - h, w, h);
          scene.add(object);
          renderer.render(scene, lens(w, h, whole.w / 2 - x0, whole.h / 2 - y0, middle));
          scene.remove(object);
          release(object);
        }
        renderer.setScissorTest(false);
        const d = read(wide, high);
        for (const box of sheet) {
          box.depth = new Uint8Array(box.w * box.h);
          for (let y = 0; y < box.h; y++) {
            for (let x = 0; x < box.w; x++) {
              const i = ((box.top + y) * wide + box.left + x) * 4;
              if (d[i + 3] === 255) box.depth[y * box.w + x] = d[i];
            }
          }
        }
      }
      return boxes;
    }

    // Draws things that lie flat into the ground picture, with their shadows, a
    // square at a time, so that no phone is asked for more than it can draw.
    // `boxes` are [x0, z0, x1, z1] in tiles round each of them.
    const CELL = 256;
    function lay(picture, area, object, boxes) {
      const scene = studio(30, undefined, undefined, window.Daylight.sun), whole = areaOf();
      const middle = new THREE.Vector3(W / 2, 0, H / 2);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShadowMaterial({ opacity: 0.45 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.copy(middle);
      floor.receiveShadow = true;
      scene.add(floor, object);
      const sun = scene.children.find((child) => child.isDirectionalLight), from = sun.position.clone();
      Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(1024, 1024);
      const squares = new Set();
      for (const [x0, z0, x1, z1] of boxes) {
        // A little over to the north, for what stands proud of the ground.
        const left = Math.floor((x0 * PPT - area.x) / CELL), right = Math.floor((x1 * PPT - area.x) / CELL);
        const top = Math.floor((z0 * PPT * SIN - area.y - 24) / CELL), bottom = Math.floor((z1 * PPT * SIN - area.y) / CELL);
        for (let row = Math.max(0, top); row <= bottom && row * CELL < area.h; row++) {
          for (let col = Math.max(0, left); col <= right && col * CELL < area.w; col++) squares.add(`${col},${row}`);
        }
      }
      for (const square of squares) {
        const [col, row] = square.split(',').map(Number), x0 = col * CELL, y0 = row * CELL;
        const wide = Math.min(CELL, area.w - x0), tall = Math.min(CELL, area.h - y0);
        // The sun is brought over each square: left over the map's corner, it
        // casts no shadow far off, and things there look sunk into the ground.
        sun.target.position.set((area.x + x0 + wide / 2) / PPT, 0, (area.y + y0 + tall / 2) / (PPT * SIN));
        sun.target.updateMatrixWorld();
        sun.position.copy(from).add(sun.target.position);
        const d = shoot(scene, wide, tall, whole.w / 2 - area.x - x0, whole.h / 2 - area.y - y0, middle);
        const body = toIndices(d, wide, tall);
        for (let y = 0; y < tall; y++) {
          for (let x = 0; x < wide; x++) {
            const i = y * wide + x, at = (y0 + y) * area.w + x0 + x, a = d[i * 4 + 3];
            if (a >= 128) picture[at] = body[i];
            else if (a >= 45) picture[at] = DARKEN[picture[at]];
          }
        }
      }
      release(scene);
      scene.traverse((m) => m.shadow?.dispose());
    }

    // The ground of the whole field, for the study pages.
    function ground(terrain, yard) {
      const picture = window.Ground.paint(terrain, { theme: yard ? 'yard' : 'field', yard, area: areaOf(), ink: nearest });
      if (yard?.hose) lay(picture, areaOf(), window.YardModels.lying(yard), window.YardModels.lyingBoxes(yard));
      return picture;
    }

    return { sprite, ground, lay, light, depths };
  }

  window.Baker = createBaker;
})();
