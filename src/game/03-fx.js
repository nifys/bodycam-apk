/* ===== 03-fx: частицы, трассеры, декали, гильзы, дым, post-processing bodycam ===== */
const FX = (() => {
  let scene = null, renderer = null;
  let flashLight, expLight;
  let rt = null, postScene, postCam, postMat;
  const _size = new THREE.Vector2();
  let time = 0, particleMul = 1;

  function softTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function makePoints(cap, size, blending, opacity, tex) {
    const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3);
    const vel = new Float32Array(cap * 3), life = new Float32Array(cap), maxLife = new Float32Array(cap), base = new Float32Array(cap * 3);
    for (let i = 0; i < cap; i++) pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
    const ca = new THREE.BufferAttribute(col, 3); ca.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca);
    const mat = new THREE.PointsMaterial({ size, map: tex, transparent: true, opacity, vertexColors: true, depthWrite: false, blending });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
    return { cap, pos, col, vel, life, maxLife, base, geo, pts, idx: 0 };
  }
  let sparks, blood, tracers = [], decals = [], casings = [], smokes = [];
  const casingGeo = new THREE.BoxGeometry(.014, .014, .038);
  const casingMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: .3, metalness: .85 });
  const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
  const decalGeo = new THREE.CircleGeometry(1, 10);

  function init(sc, rnd) {
    scene = sc; renderer = rnd;
    const tex = softTex();
    sparks = makePoints(220, .06, THREE.AdditiveBlending, 1, tex);
    blood = makePoints(120, .08, THREE.NormalBlending, .95, tex);
    scene.add(sparks.pts); scene.add(blood.pts);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; scene.add(m); tracers.push({ m, life: 0 });
    }
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: 0x060606, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.visible = false; scene.add(m); decals.push({ m, life: 0 });
    }
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(casingGeo, casingMat);
      m.visible = false; scene.add(m);
      casings.push({ m, vel: new THREE.Vector3(), av: new THREE.Vector3(), life: 0, bounced: false });
    }
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x4a5058, transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false; scene.add(s); smokes.push({ s, life: 0, max: 1, vel: new THREE.Vector3() });
    }
    flashLight = new THREE.PointLight(0xffa050, 0, 16, 2); scene.add(flashLight);
    expLight = new THREE.PointLight(0xffc080, 0, 34, 1.8); scene.add(expLight);
    // post
    postScene = new THREE.Scene();
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
        uFish: { value: .16 }, uGrain: { value: .1 }, uVig: { value: .85 }, uCA: { value: .0028 },
        uDamage: { value: 0 }, uFlash: { value: 0 }, uWobble: { value: .0012 }, uScan: { value: .05 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uTime, uFish, uGrain, uVig, uCA, uDamage, uFlash, uWobble, uScan;',
        'uniform vec2 uRes; varying vec2 vUv;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }',
        'void main(){',
        '  vec2 d = vUv - 0.5;',
        '  float r2 = dot(d, d);',
        '  vec2 uv = 0.5 + d * (1.0 + uFish * r2);',
        '  uv.x += sin(uTime * 1.7 + uv.y * 9.0) * uWobble;',
        '  uv.y += cos(uTime * 1.3 + uv.x * 7.0) * uWobble;',
        '  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }',
        '  float ca = uCA * (0.4 + r2 * 2.4);',
        '  vec3 col;',
        '  col.r = texture2D(tDiffuse, uv + d * ca).r;',
        '  col.g = texture2D(tDiffuse, uv).g;',
        '  col.b = texture2D(tDiffuse, uv - d * ca).b;',
        '  float g = hash(uv * uRes + fract(uTime) * 61.7);',
        '  col += (g - 0.5) * uGrain;',
        '  col *= 1.0 - uScan * (0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159));',
        '  float vig = smoothstep(0.95, 0.32, length(d) * 1.32);',
        '  col *= mix(1.0, vig, uVig);',
        '  col = mix(col, vec3(0.5, 0.02, 0.02), uDamage * (1.0 - vig) * 0.85 + uDamage * 0.1);',
        '  col += uFlash;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  }

  function spawnP(sys, pos, vel, life, r, g, b) {
    const i = sys.idx; sys.idx = (sys.idx + 1) % sys.cap;
    sys.pos[i * 3] = pos.x; sys.pos[i * 3 + 1] = pos.y; sys.pos[i * 3 + 2] = pos.z;
    sys.vel[i * 3] = vel.x; sys.vel[i * 3 + 1] = vel.y; sys.vel[i * 3 + 2] = vel.z;
    sys.life[i] = sys.maxLife[i] = life;
    sys.base[i * 3] = r; sys.base[i * 3 + 1] = g; sys.base[i * 3 + 2] = b;
  }
  function updPoints(sys, dt, grav, bounce) {
    const { cap, pos, vel, life, maxLife, base, col } = sys;
    for (let i = 0; i < cap; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { pos[i * 3 + 1] = -999; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
      vel[i * 3 + 1] -= grav * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < .02) {
        if (bounce) { pos[i * 3 + 1] = .02; vel[i * 3 + 1] *= -.4; vel[i * 3] *= .7; vel[i * 3 + 2] *= .7; }
        else { life[i] = 0; pos[i * 3 + 1] = -999; continue; }
      }
      const f = life[i] / maxLife[i];
      col[i * 3] = base[i * 3] * f; col[i * 3 + 1] = base[i * 3 + 1] * f; col[i * 3 + 2] = base[i * 3 + 2] * f;
    }
    sys.geo.attributes.position.needsUpdate = true;
    sys.geo.attributes.color.needsUpdate = true;
  }

  const api = {
    init,
    setParticles(m) { particleMul = m; },
    setToggles(fish, grain) { postMat.uniforms.uFish.value = fish ? .16 : 0; postMat.uniforms.uGrain.value = grain ? .1 : 0; },
    setWobble(on) { postMat.uniforms.uWobble.value = on ? .0012 : 0; },
    damage(v) { postMat.uniforms.uDamage.value = Math.min(1, postMat.uniforms.uDamage.value + v); },
    get damageLevel() { return postMat.uniforms.uDamage.value; },
    sparksAt(pos, normal, n, r = 1, g = .75, b = .35) {
      n = Math.round(n * particleMul);
      for (let i = 0; i < n; i++) {
        _tv1.set(normal.x + rand(-.9, .9), normal.y + rand(-.4, 1.1), normal.z + rand(-.9, .9)).normalize().multiplyScalar(rand(1.5, 5.5));
        spawnP(sparks, pos, _tv1, rand(.2, .55), r, g, b);
      }
    },
    bloodAt(pos, dir, n) {
      n = Math.round(n * particleMul);
      for (let i = 0; i < n; i++) {
        _tv1.set(dir.x * 2 + rand(-1.6, 1.6), rand(.5, 2.6), dir.z * 2 + rand(-1.6, 1.6));
        spawnP(blood, pos, _tv1, rand(.25, .5), .4, .02, .02);
      }
    },
    tracer(from, to, enemy) {
      const t = tracers.find(t => t.life <= 0); if (!t) return;
      const len = from.distanceTo(to); if (len < .5) return;
      t.m.position.copy(from).add(to).multiplyScalar(.5);
      t.m.lookAt(to); t.m.scale.set(.022, .022, len);
      t.m.material.color.setHex(enemy ? 0xff8866 : 0xffe9b0);
      t.m.material.opacity = .85; t.m.visible = true; t.life = .07;
    },
    decal(pos, normal) {
      const d = decals.find(d => d.life <= 0) || decals[0];
      d.m.position.copy(pos).addScaledVector(normal, .013);
      _tv1.copy(pos).add(normal); d.m.lookAt(_tv1); d.m.rotateZ(rand(0, TAU));
      const s = rand(.035, .06); d.m.scale.set(s, s, 1);
      d.m.material.opacity = .8; d.m.visible = true; d.life = 18;
    },
    casing(pos, right) {
      const c = casings.find(c => c.life <= 0); if (!c) return;
      c.m.position.copy(pos); c.m.visible = true; c.life = 1.3; c.bounced = false;
      c.vel.set(right.x * rand(1.5, 2.5) + rand(-.4, .4), rand(2, 3), right.z * rand(1.5, 2.5) + rand(-.4, .4));
      c.av.set(rand(-12, 12), rand(-12, 12), rand(-12, 12));
      c.m.scale.set(1, 1, 1);
    },
    smokeAt(pos, n) {
      n = Math.round(n * particleMul);
      for (let i = 0; i < n; i++) {
        const s = smokes.find(s => s.life <= 0); if (!s) return;
        s.s.position.set(pos.x + rand(-.5, .5), pos.y + rand(0, .6), pos.z + rand(-.5, .5));
        s.s.scale.set(.8, .8, 1); s.s.material.opacity = .36; s.s.visible = true;
        s.life = s.max = rand(1.2, 1.9);
        s.vel.set(rand(-.4, .4), rand(.7, 1.4), rand(-.4, .4));
      }
    },
    muzzle(pos) { flashLight.position.copy(pos); flashLight.intensity = 3.8; },
    explosion(pos) {
      expLight.position.copy(pos); expLight.position.y += .5; expLight.intensity = 9;
      postMat.uniforms.uFlash.value = Math.min(1, .55 + postMat.uniforms.uFlash.value);
      for (let i = 0; i < Math.round(46 * particleMul); i++) {
        _tv1.set(rand(-1, 1), rand(-.2, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(4, 13));
        spawnP(sparks, pos, _tv1, rand(.3, .8), 1, .6, .22);
      }
      api.smokeAt(pos, 7);
    },
    update(dt) {
      time += dt;
      postMat.uniforms.uTime.value = time;
      postMat.uniforms.uDamage.value *= Math.exp(-2.4 * dt);
      postMat.uniforms.uFlash.value *= Math.exp(-7 * dt);
      flashLight.intensity *= Math.exp(-26 * dt); if (flashLight.intensity < .03) flashLight.intensity = 0;
      expLight.intensity *= Math.exp(-5.5 * dt); if (expLight.intensity < .03) expLight.intensity = 0;
      updPoints(sparks, dt, 9, true);
      updPoints(blood, dt, 13, false);
      for (const t of tracers) if (t.life > 0) { t.life -= dt; t.m.material.opacity = Math.max(0, t.life / .07) * .85; if (t.life <= 0) t.m.visible = false; }
      for (const d of decals) if (d.life > 0) { d.life -= dt; if (d.life < 2) d.m.material.opacity = d.life / 2 * .8; if (d.life <= 0) d.m.visible = false; }
      for (const c of casings) if (c.life > 0) {
        c.life -= dt;
        c.vel.y -= 12 * dt;
        c.m.position.addScaledVector(c.vel, dt);
        c.m.rotation.x += c.av.x * dt; c.m.rotation.y += c.av.y * dt; c.m.rotation.z += c.av.z * dt;
        if (c.m.position.y < .02) {
          c.m.position.y = .02;
          if (!c.bounced) { c.vel.y *= -.35; c.vel.x *= .6; c.vel.z *= .6; c.bounced = true; }
          else { c.vel.set(0, 0, 0); c.av.set(0, 0, 0); }
        }
        if (c.life < .25) c.m.scale.setScalar(Math.max(.01, c.life / .25));
        if (c.life <= 0) c.m.visible = false;
      }
      for (const s of smokes) if (s.life > 0) {
        s.life -= dt;
        const f = 1 - s.life / s.max;
        s.s.position.addScaledVector(s.vel, dt);
        const sc = .8 + f * 2.6; s.s.scale.set(sc, sc, 1);
        s.s.material.opacity = .36 * (1 - f);
        if (s.life <= 0) s.s.visible = false;
      }
    },
    clear() {
      for (const sys of [sparks, blood]) for (let i = 0; i < sys.cap; i++) { sys.life[i] = 0; sys.pos[i * 3 + 1] = -999; }
      tracers.forEach(t => { t.life = 0; t.m.visible = false; });
      decals.forEach(d => { d.life = 0; d.m.visible = false; });
      casings.forEach(c => { c.life = 0; c.m.visible = false; });
      smokes.forEach(s => { s.life = 0; s.s.visible = false; });
      postMat.uniforms.uDamage.value = 0; postMat.uniforms.uFlash.value = 0;
    },
    render(rnd, sc, cam, gunScene, gunCam, usePost) {
      rnd.getDrawingBufferSize(_size);
      if (usePost) {
        if (!rt || rt.width !== _size.x || rt.height !== _size.y) {
          if (rt) rt.dispose();
          rt = new THREE.WebGLRenderTarget(_size.x, _size.y, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
          rt.texture.encoding = THREE.sRGBEncoding;
          postMat.uniforms.uRes.value.set(_size.x, _size.y);
        }
        postMat.uniforms.tDiffuse.value = rt.texture;
        rnd.setRenderTarget(rt); rnd.clear(); rnd.render(sc, cam);
        rnd.clearDepth(); rnd.render(gunScene, gunCam);
        rnd.setRenderTarget(null); rnd.clear(); rnd.render(postScene, postCam);
      } else {
        rnd.setRenderTarget(null); rnd.clear(); rnd.render(sc, cam);
        rnd.clearDepth(); rnd.render(gunScene, gunCam);
      }
    }
  };
  return api;
})();
