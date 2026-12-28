/* ===== 02-world: процедурная промзона, текстуры, навигация ===== */
const WORLD = (() => {
  function canvasTex(size, fn, repX = 1, repY = 1) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    fn(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function speckle(g, s, n, a) {
    for (let i = 0; i < n; i++) {
      const v = randi(-a, a);
      g.fillStyle = 'rgba(' + (128 + v) + ',' + (128 + v) + ',' + (128 + v) + ',' + rand(.04, .12) + ')';
      g.fillRect(rand(0, s), rand(0, s), rand(1, 3), rand(1, 3));
    }
  }
  const texAsphalt = () => canvasTex(256, (g, s) => {
    g.fillStyle = '#23262b'; g.fillRect(0, 0, s, s);
    speckle(g, s, 900, 40);
    g.strokeStyle = 'rgba(10,10,12,.5)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += rand(-30, 30); y += rand(-30, 30); g.lineTo(x, y); }
      g.stroke();
    }
  }, 26, 26);
  const texConcrete = () => canvasTex(256, (g, s) => {
    g.fillStyle = '#3a3f46'; g.fillRect(0, 0, s, s);
    speckle(g, s, 700, 34);
    g.fillStyle = 'rgba(12,14,16,.35)';
    for (let y = 0; y < s; y += 64) g.fillRect(0, y, s, 2);
    g.fillStyle = 'rgba(20,22,25,.25)';
    for (let i = 0; i < 8; i++) g.fillRect(rand(0, s), rand(0, s), rand(4, 26), rand(20, 60));
  }, 2, 2);
  const texContainer = (base, rust) => canvasTex(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 32) {
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, 0, 10, s);
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 20, 0, 10, s);
    }
    speckle(g, s, 400, 30);
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(' + randi(90, 130) + ',' + randi(45, 65) + ',25,' + rand(.15, .4) + ')';
      g.beginPath(); g.ellipse(rand(0, s), rand(0, s), rand(4, 18), rand(3, 10), rand(0, 3), 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, s, 8); g.fillRect(0, s - 8, s, 8);
  });
  const texWood = () => canvasTex(256, (g, s) => {
    g.fillStyle = '#6b5636'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 42) {
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y, s, 3);
      g.fillStyle = 'rgba(255,235,190,.06)'; g.fillRect(0, y + 3, s, 5);
    }
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = 'rgba(40,28,14,' + rand(.1, .3) + ')'; g.lineWidth = 1;
      const y = rand(0, s); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * .3, y + rand(-6, 6), s * .7, y + rand(-6, 6), s, y); g.stroke();
    }
  });
  function signTex(text, w = 512, h = 128, fg = '#b8c8d8', bg = '#1a2027') {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.font = 'bold ' + Math.floor(h * .5) + 'px monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }

  function build(scene) {
    const W = { meshes: [], obstacles: [], spawns: [], waypoints: [], bounds: 57.5, lamps: [] };
    const mA = new THREE.MeshStandardMaterial({ map: texAsphalt(), roughness: .95, metalness: .05 });
    const mC = new THREE.MeshStandardMaterial({ map: texConcrete(), roughness: .9, metalness: .04 });
    const mW = new THREE.MeshStandardMaterial({ map: texWood(), roughness: .85, metalness: 0 });
    const mM = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: .5, metalness: .75 });
    const mCont = {
      rust: new THREE.MeshStandardMaterial({ map: texContainer('#7a3b2e'), roughness: .7, metalness: .35 }),
      blue: new THREE.MeshStandardMaterial({ map: texContainer('#35506b'), roughness: .7, metalness: .35 }),
      gray: new THREE.MeshStandardMaterial({ map: texContainer('#4a5560'), roughness: .7, metalness: .35 }),
      olive: new THREE.MeshStandardMaterial({ map: texContainer('#566038'), roughness: .7, metalness: .35 })
    };
    const mBarrel = [
      new THREE.MeshStandardMaterial({ color: 0x6e2f24, roughness: .55, metalness: .5 }),
      new THREE.MeshStandardMaterial({ color: 0x2f4a63, roughness: .55, metalness: .5 }),
      new THREE.MeshStandardMaterial({ color: 0x50565c, roughness: .55, metalness: .5 })
    ];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    function addBox(w, h, d, x, y, z, mat, o = {}) {
      const m = new THREE.Mesh(boxGeo, mat);
      m.scale.set(w, h, d); m.position.set(x, y, z);
      if (o.ry) m.rotation.y = o.ry;
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      if (o.raycast !== false) W.meshes.push(m);
      if (o.collide !== false) {
        const c = Math.abs(Math.cos(o.ry || 0)), s = Math.abs(Math.sin(o.ry || 0));
        const hx = (c * w + s * d) / 2, hz = (s * w + c * d) / 2;
        W.obstacles.push({
          min: new THREE.Vector3(x - hx, y - h / 2, z - hz),
          max: new THREE.Vector3(x + hx, y + h / 2, z + hz),
          mesh: m, step: !!o.step
        });
      }
      return m;
    }
    // земля
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), mA);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    scene.add(ground); W.meshes.push(ground);
    // периметр
    addBox(120, 4.2, .7, 0, 2.1, -59, mC); addBox(120, 4.2, .7, 0, 2.1, 59, mC);
    addBox(.7, 4.2, 120, -59, 2.1, 0, mC); addBox(.7, 4.2, 120, 59, 2.1, 0, mC);
    [[-59, -59], [59, -59], [-59, 59], [59, 59]].forEach(([x, z]) => addBox(1.4, 5, 1.4, x, 2.5, z, mC));
    // склады
    addBox(20, 8, 14, -32, 4, -38, mC); addBox(21, .6, 15, -32, 8.3, -38, mM, { collide: false });
    addBox(16, 7.5, 12, 34, 3.75, -32, mC); addBox(17, .6, 13, 34, 7.8, -32, mM, { collide: false });
    addBox(10, 5, 8, 40, 2.5, 36, mC);
    // вывески
    const sign1 = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: signTex('СКЛАД 03'), color: 0x9aa8b8 }));
    sign1.position.set(-32, 6.2, -30.9); scene.add(sign1);
    const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: signTex('ПРОМЗОНА-12', 512, 128, '#c8b060'), color: 0x9aa8b8 }));
    sign2.position.set(0, 3, 58.55); sign2.rotation.y = Math.PI; scene.add(sign2);
    // контейнеры
    const conts = [
      [-12, -12, .3, 'rust'], [-4.5, -16, -.15, 'blue'], [-12, -12, .3, 'gray', 3.92],
      [14, 6, 1.2, 'olive'], [20, 14, .2, 'rust'], [-24, 18, -.5, 'blue'],
      [4, 26, .9, 'gray'], [-38, -4, 1.57, 'olive'], [30, -8, 0, 'blue'], [-44, 30, .4, 'rust']
    ];
    conts.forEach(([x, z, ry, col, y]) => addBox(6.1, 2.6, 2.44, x, y || 1.3, z, mCont[col], { ry }));
    // генератор в центре + трубы
    addBox(4, 2.2, 3, 0, 1.1, 0, mM);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 3.4, 8), mM);
    pipe.position.set(1.2, 2.8, 0); pipe.castShadow = true; scene.add(pipe); W.meshes.push(pipe);
    // ящики (низкие 0.5 — можно зашагнуть)
    const crateClusters = [[-8, 8], [10, -4], [-20, -24], [24, 22], [-30, 8], [8, 16], [-14, 34], [36, 18]];
    crateClusters.forEach(([cx, cz]) => {
      const n = randi(2, 3);
      for (let i = 0; i < n; i++) addBox(1, 1, 1, cx + rand(-1.4, 1.4), .5, cz + rand(-1.4, 1.4), mW, { ry: rand(0, 1.5) });
      addBox(1.1, .5, 1.1, cx + rand(-2, 2), .25, cz + rand(-2, 2), mW, { ry: rand(0, 1.5), step: true });
    });
    // бочки
    const barrelGeo = new THREE.CylinderGeometry(.35, .35, .95, 10);
    [[-16, 2], [18, -14], [-2, 34], [36, 10], [-42, 26]].forEach(([bx, bz]) => {
      for (let i = 0; i < randi(3, 4); i++) {
        const x = bx + rand(-1, 1), z = bz + rand(-1, 1);
        const m = new THREE.Mesh(barrelGeo, pick(mBarrel));
        m.position.set(x, .475, z); m.castShadow = m.receiveShadow = true;
        scene.add(m); W.meshes.push(m);
        W.obstacles.push({ min: new THREE.Vector3(x - .35, 0, z - .35), max: new THREE.Vector3(x + .35, .95, z + .35), mesh: m, step: false });
      }
    });
    // бетонные барьеры
    [[0, 10, .2], [-10, -2, 1.1], [12, 12, -.4], [-26, -12, .8], [6, -24, 0], [28, 2, 1.3], [-6, 22, .5], [16, 30, -.7]]
      .forEach(([x, z, ry]) => addBox(2.4, 1, .6, x, .5, z, mC, { ry }));
    // фонарные столбы
    const poleGeo = new THREE.CylinderGeometry(.09, .12, 6, 8);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x22262b, emissive: 0xffb066, emissiveIntensity: 1.8, roughness: .6 });
    [[-20, -20], [22, -18], [-18, 24], [24, 26]].forEach(([x, z]) => {
      const p = new THREE.Mesh(poleGeo, mM); p.position.set(x, 3, z); p.castShadow = true;
      scene.add(p); W.meshes.push(p);
      W.obstacles.push({ min: new THREE.Vector3(x - .14, 0, z - .14), max: new THREE.Vector3(x + .14, 6, z + .14), mesh: p, step: false });
      const head = new THREE.Mesh(boxGeo, headMat); head.scale.set(.55, .2, .55); head.position.set(x, 6.05, z); scene.add(head);
      const l = new THREE.PointLight(0xffb066, 1.5, 36, 2); l.position.set(x, 5.7, z);
      scene.add(l); W.lamps.push(l);
    });
    // разметка
    const mLine = new THREE.MeshStandardMaterial({ color: 0x8a7a2a, roughness: .8 });
    [[0, -4.4, 9, .18], [0, 4.4, 9, .18], [-4.4, 0, .18, 9], [4.4, 0, .18, 9]].forEach(([x, z, w, d]) => {
      const m = new THREE.Mesh(boxGeo, mLine); m.scale.set(w, .02, d); m.position.set(x, .012, z); scene.add(m);
    });
    // лужи
    const mPuddle = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: .08, metalness: .85 });
    const pudGeo = new THREE.CircleGeometry(1, 16);
    [[-10, 14, 3, 1.8], [16, -8, 2.4, 1.5], [-28, -6, 3.4, 2], [6, 30, 2.6, 1.7], [30, 20, 2, 1.3], [-4, -18, 2.8, 1.6]].forEach(([x, z, sx, sz]) => {
      const m = new THREE.Mesh(pudGeo, mPuddle); m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz, 1); m.position.set(x, .008, z); scene.add(m);
    });
    // мусор
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(boxGeo, Math.random() < .5 ? mM : mW);
      m.scale.set(rand(.1, .4), rand(.05, .2), rand(.1, .4));
      m.position.set(rand(-52, 52), m.scale.y / 2, rand(-52, 52));
      m.rotation.y = rand(0, TAU); scene.add(m);
    }
    // небо: звёзды + луна
    const starPos = new Float32Array(350 * 3);
    for (let i = 0; i < 350; i++) {
      const a = rand(0, TAU), e = rand(.12, 1.4), r = 280;
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      starPos[i * 3 + 1] = Math.sin(e) * r;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: .75, fog: false }));
    scene.add(stars);
    // пыль в воздухе
    const dustPos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) { dustPos[i * 3] = rand(-26, 26); dustPos[i * 3 + 1] = rand(.2, 7); dustPos[i * 3 + 2] = rand(-26, 26); }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x9fb4cc, size: .04, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust); W.dust = dust;
    // точки спавна и патруля
    [[-50, -50], [50, -50], [-50, 50], [50, 50], [0, -53], [-53, 0], [53, 0], [-26, -48], [26, -48], [48, 26]]
      .forEach(([x, z]) => W.spawns.push(new THREE.Vector3(x, 0, z)));
    [[-14, -2], [16, 2], [-4, 14], [8, -14], [-22, 10], [24, -20], [-8, -24], [18, 20], [-30, -14], [34, 8], [-16, 30], [10, 32], [-38, 14], [40, -14], [0, -8], [-2, 4]]
      .forEach(([x, z]) => W.waypoints.push(new THREE.Vector3(x, 0, z)));
    // навигационная сетка
    const N = 60, cell = 2, origin = -60;
    const blocked = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = origin + (i + .5) * cell, z = origin + (j + .5) * cell;
      let b = Math.abs(x) > 57.5 || Math.abs(z) > 57.5;
      if (!b) for (let k = 0; k < W.obstacles.length; k++) {
        const o = W.obstacles[k];
        if (o.max.y < .4) continue;
        if (x > o.min.x - .55 && x < o.max.x + .55 && z > o.min.z - .55 && z < o.max.z + .55) { b = true; break; }
      }
      blocked[j * N + i] = b ? 1 : 0;
    }
    W.grid = { N, cell, origin, blocked };
    return W;
  }
  return { build };
})();
