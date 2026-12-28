/* ===== 08-main: игровой цикл, игрок, стрельба, волны, состояния ===== */
(() => {
  const canvas = document.getElementById('game');
  let renderer, scene, camera, gunScene, gunCam, W, dirLight, flashSpot;
  const ray = new THREE.Raycaster();
  const _losDir = new THREE.Vector3(), _eye = new THREE.Vector3(), _fwd = new THREE.Vector3(),
        _right = new THREE.Vector3(), _up = new THREE.Vector3(), _dir = new THREE.Vector3(),
        _muz = new THREE.Vector3(), _end = new THREE.Vector3(), _wish = new THREE.Vector3();
  let shootTargets = [];
  const QUALITY = {
    low:  { dprCap: 1,   shadow: false, shadowSize: 512,  post: false, particles: .5, maxBots: 6,  fog: .022 },
    med:  { dprCap: 1.5, shadow: true,  shadowSize: 1024, post: true,  particles: 1,  maxBots: 8,  fog: .018 },
    high: { dprCap: 2,   shadow: true,  shadowSize: 2048, post: true,  particles: 1.3, maxBots: 10, fog: .015 }
  };
  let Q = QUALITY.med, postOn = true;

  const G = {
    state: 'boot', time: 0, playT: 0, timeScale: 1, deathT: 0,
    wave: 0, toSpawn: 0, spawnT: 0, waveActive: false, interT: 0,
    score: 0, streak: 0, lastKillT: -9, best: storage.get('best', 0),
    nades: 3, nadeCd: 0, flashOn: false, renderScale: isTouchDevice ? .85 : 1, emaDt: 1 / 60, qT: 0,
    stats: { shots: 0, hits: 0, kills: 0, hs: 0 },
    shake: 0, hbT: 0, afT: 0, autoFire: false, settingsFrom: 'main',
    hudT: 0, mapT: 0
  };
  const P = {
    pos: new THREE.Vector3(0, 0, 44), vel: new THREE.Vector3(),
    yaw: 0, pitch: 0, hp: 100, armor: 50, stam: 100, sprintLock: false,
    crouch: false, grounded: true, eyeH: 1.62, bobT: 0, stepAcc: 0,
    landDip: 0, recoilP: 0, recoilV: 0, recoilY: 0, bloom: 0,
    ads01: 0, sprint01: 0, speed01: 0, lastDmgT: -99, dead: false
  };
  let cur = 'ak', ammo = {}, reloading = false, reloadT = 0, fireCd = 0;
  const grenades = [], pickups = [];

  /* ---------- служебные ---------- */
  function los(a, b) {
    _losDir.subVectors(b, a);
    const d = _losDir.length();
    if (d < .1) return true;
    ray.set(a, _losDir.divideScalar(d)); ray.far = d - .15; ray.near = 0;
    return ray.intersectObjects(W.meshes, false).length === 0;
  }
  function spreadDeg() {
    const d = WEAPONS.defs[cur];
    return (d.spread + P.bloom) * (1 - .65 * P.ads01) * (P.speed01 > .3 ? 1.5 : 1) * (P.crouch ? .7 : 1) * (P.grounded ? 1 : 1.8);
  }
  function applyPixelRatio() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dprCap) * G.renderScale);
  }
  function applyQuality() {
    Q = QUALITY[S.quality === 'auto' ? 'med' : S.quality] || QUALITY.med;
    postOn = Q.post;
    applyPixelRatio();
    renderer.shadowMap.enabled = Q.shadow;
    dirLight.castShadow = Q.shadow;
    if (Q.shadow) {
      dirLight.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
      if (dirLight.shadow.map) { dirLight.shadow.map.dispose(); dirLight.shadow.map = null; }
    }
    scene.fog.density = Q.fog;
    FX.setParticles(Q.particles);
    FX.setToggles(S.fisheye, S.grain);
    FX.setWobble(S.shake);
    UI.setNoPost(!postOn);
  }
  function applySetting(key) {
    if (key === 'quality') applyQuality();
    else if (key === 'volMaster' || key === 'volSfx' || key === 'volAmb') AUDIO.setVolumes();
    else if (key === 'fisheye' || key === 'grain') FX.setToggles(S.fisheye, S.grain);
    else if (key === 'shake') FX.setWobble(S.shake);
    else if (key === 'minimap') UI.minimapVisible(S.minimap);
    else if (key === 'touch') { UI.setTouch(S.touch && G.state === 'playing'); if (G.state === 'playing') INPUT.setPlaying(true); }
  }

  /* ---------- бой ---------- */
  function startReload() {
    const d = WEAPONS.defs[cur];
    if (reloading || ammo[cur].mag >= d.mag || ammo[cur].reserve <= 0) return;
    reloading = true; reloadT = 0;
    AUDIO.reload(d.reload);
  }
  function switchWeapon(id) {
    if (id === cur || !WEAPONS.defs[id]) return;
    reloading = false;
    cur = id; WEAPONS.set(id);
    fireCd = .3; P.bloom = 0;
    AUDIO.swap();
    const d = WEAPONS.defs[cur];
    UI.weapon(d.name, d.mode, d.cal);
    UI.ammo(ammo[cur].mag, ammo[cur].reserve, d.mag);
  }
  function onKill(bot, hs) {
    G.stats.kills++; if (hs) G.stats.hs++;
    G.streak = G.time - G.lastKillT < 3 ? G.streak + 1 : 1;
    G.lastKillT = G.time;
    const pts = Math.round((100 + (hs ? 50 : 0)) * (1 + G.wave * .08)) + (G.streak - 1) * 15;
    G.score += pts;
    UI.score(G.score);
    UI.killfeed('ВЫ ▸ ' + bot.T.name + (hs ? ' [В ГОЛОВУ]' : '') + ' +' + pts, hs ? 'hs' : '');
    AUDIO.hit(true, hs);
    UI.hitmarker('kill');
    if (Math.random() < .38) spawnPickup(bot.group.position, Math.random() < .68 ? 'ammo' : 'med');
  }
  function shoot() {
    const d = WEAPONS.defs[cur];
    ammo[cur].mag--; G.stats.shots++;
    fireCd = 60 / d.rpm;
    P.bloom = Math.min(4, P.bloom + d.bloom);
    P.recoilV += d.recoil * .95;
    P.recoilY += rand(-1, 1) * d.recoil * .012;
    G.shake = Math.min(1, G.shake + d.recoil * .05);
    camera.getWorldDirection(_fwd);
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _muz.copy(camera.position).addScaledVector(_fwd, .5).addScaledVector(_right, .16 * (1 - P.ads01 * .8)).addScaledVector(_up, -.12);
    WEAPONS.fireKick();
    FX.muzzle(_muz);
    FX.casing(_muz, _right);
    AUDIO.shot(d.sound, null);
    vibrate(8);
    BOTS.noise(P.pos, 38);
    const sr = spreadDeg() * Math.PI / 180;
    let hitAny = false;
    shootTargets.length = W.meshes.length;
    const bt = BOTS.getTargets();
    for (let i = 0; i < bt.length; i++) shootTargets.push(bt[i]);
    for (let p = 0; p < d.pellets; p++) {
      _dir.copy(_fwd).addScaledVector(_right, rand(-1, 1) * sr).addScaledVector(_up, rand(-1, 1) * sr).normalize();
      ray.set(camera.position, _dir); ray.far = 80; ray.near = 0;
      const hits = ray.intersectObjects(shootTargets, false);
      if (hits.length) {
        const h = hits[0];
        _end.copy(h.point);
        if (h.object.userData.bot) {
          const dmg = d.dmg * clamp(1 - (h.distance - d.range) / 30, .4, 1);
          const res = BOTS.damage(h.object, dmg, h.point, _dir, botCtx);
          if (res) {
            hitAny = true;
            FX.bloodAt(h.point, _dir, res.killed ? 16 : 9);
            if (res.killed) onKill(res.bot, res.hs);
            else { AUDIO.hit(false, res.hs); UI.hitmarker(res.hs ? 'hs' : 'hit'); }
          }
        } else if (h.face) {
          _tv3.copy(h.face.normal).transformDirection(h.object.matrixWorld);
          FX.decal(h.point, _tv3);
          FX.sparksAt(h.point, _tv3, 5);
        }
      } else {
        _end.copy(camera.position).addScaledVector(_dir, 80);
      }
      FX.tracer(_muz, _end, false);
    }
    if (hitAny) G.stats.hits++;
    UI.ammo(ammo[cur].mag, ammo[cur].reserve, d.mag);
    if (ammo[cur].mag === 0) startReload();
  }
  function applyPlayerDamage(dmg, fromPos) {
    if (P.dead || G.state !== 'playing') return;
    const absorbed = Math.min(P.armor, dmg * .6);
    P.armor -= absorbed; P.hp -= dmg - absorbed;
    P.lastDmgT = G.time;
    FX.damage(.5);
    G.shake = Math.min(1.2, G.shake + .45);
    AUDIO.hurt(); vibrate(35);
    const a = Math.atan2(fromPos.x - P.pos.x, fromPos.z - P.pos.z);
    UI.dmgRing((Math.PI + P.yaw - a) * 180 / Math.PI);
    if (P.hp <= 0) {
      P.hp = 0; P.dead = true;
      G.state = 'dying'; G.deathT = 0;
      AUDIO.death();
      INPUT.setPlaying(false);
      UI.setTouch(false);
    }
  }
  function enemyFire(bot, from) {
    const distEye = from.distanceTo(_eye);
    _losDir.subVectors(_eye, from);
    const d = _losDir.length();
    ray.set(from, _losDir.divideScalar(d)); ray.far = d; ray.near = 0;
    const hits = ray.intersectObjects(W.meshes, false);
    AUDIO.shot('enemy', from);
    FX.muzzle(from);
    BOTS.noise(P.pos, 26);
    if (hits.length && hits[0].distance < d - .2) {
      FX.tracer(from, hits[0].point, true);
      if (hits[0].face) { _tv3.copy(hits[0].face.normal).transformDirection(hits[0].object.matrixWorld); FX.sparksAt(hits[0].point, _tv3, 3); }
      return;
    }
    const T = bot.T, D = bot.D;
    let acc = T.acc * D.acc * clamp(1.15 - distEye / 40, .3, 1);
    if (P.speed01 > .5) acc *= .72;
    if (P.crouch) acc *= .88;
    if (P.sprint01 > .5) acc *= .65;
    if (Math.random() < acc) {
      _end.copy(_eye).addScaledVector(_right.set(rand(-1, 1), 0, rand(-1, 1)), .1);
      FX.tracer(from, _end, true);
      applyPlayerDamage(T.dmg * D.dmg * rand(.85, 1.15), bot.group.position);
    } else {
      _tv4.set(rand(-1, 1), rand(-.5, .8), rand(-1, 1)).normalize();
      _end.copy(_eye).addScaledVector(_tv4, rand(.5, 1.4));
      FX.tracer(from, _end, true);
    }
  }

  /* ---------- гранаты / подбор ---------- */
  function initPools() {
    const nadeGeo = new THREE.SphereGeometry(.09, 10, 8);
    const nadeMat = new THREE.MeshStandardMaterial({ color: 0x2e3b2a, roughness: .5, metalness: .4 });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(nadeGeo, nadeMat); m.visible = false; m.castShadow = true;
      scene.add(m);
      grenades.push({ m, vel: new THREE.Vector3(), fuse: 0, active: false });
    }
    const ammoMat = new THREE.MeshStandardMaterial({ color: 0x1d3324, emissive: 0x22cc66, emissiveIntensity: .55, roughness: .6 });
    const medMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: .6 });
    const crossMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff2222, emissiveIntensity: .5, roughness: .6 });
    const bg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const a = new THREE.Mesh(bg, ammoMat); a.scale.set(.3, .2, .22); g.add(a);
      const med = new THREE.Group();
      const mb = new THREE.Mesh(bg, medMat); mb.scale.set(.28, .18, .28); med.add(mb);
      const c1 = new THREE.Mesh(bg, crossMat); c1.scale.set(.2, .05, .07); c1.position.y = .1; med.add(c1);
      const c2 = new THREE.Mesh(bg, crossMat); c2.scale.set(.07, .05, .2); c2.position.y = .1; med.add(c2);
      g.add(med);
      g.visible = false; scene.add(g);
      pickups.push({ g, ammoMesh: a, medMesh: med, type: 'ammo', life: 0, active: false });
    }
  }
  function spawnPickup(pos, type) {
    const p = pickups.find(p => !p.active); if (!p) return;
    p.active = true; p.type = type; p.life = 25;
    p.g.position.set(pos.x, .3, pos.z);
    p.ammoMesh.visible = type === 'ammo'; p.medMesh.visible = type === 'med';
    p.g.visible = true;
  }
  function throwNade() {
    if (G.nades <= 0 || G.nadeCd > 0) return;
    const n = grenades.find(n => !n.active); if (!n) return;
    G.nades--; G.nadeCd = .8;
    UI.nades(G.nades);
    camera.getWorldDirection(_fwd);
    n.active = true; n.fuse = 2.3;
    n.m.position.copy(camera.position).addScaledVector(_fwd, .4);
    n.m.visible = true;
    n.vel.copy(_fwd).multiplyScalar(13); n.vel.y += 3.2;
    n.vel.addScaledVector(P.vel, .4);
    AUDIO.swap();
  }
  function explode(pos) {
    FX.explosion(pos);
    AUDIO.explosion(pos);
    const pd = pos.distanceTo(P.pos);
    G.shake = Math.min(1.4, G.shake + clamp(1.2 - pd / 18, 0, 1) * .9);
    vibrate([40, 60, 40]);
    for (const bot of BOTS.active) {
      if (bot.state === 'dead') continue;
      _tv4.copy(bot.group.position); _tv4.y += 1;
      const d = _tv4.distanceTo(pos);
      if (d < 7.5) {
        let dmg = 130 * (1 - d / 7.5);
        _tv5.copy(pos); _tv5.y += .3;
        if (!los(_tv5, _tv4)) dmg *= .35;
        const torso = bot.meshes.find(m => m.userData.part === 'torso');
        _tv6.subVectors(_tv4, pos).normalize();
        const res = BOTS.damage(torso, dmg, _tv4, _tv6, botCtx);
        if (res && res.killed) onKill(res.bot, false);
      }
    }
    if (pd < 5) applyPlayerDamage(45 * (1 - pd / 5), pos);
  }
  function updateGrenades(dt) {
    for (const n of grenades) {
      if (!n.active) continue;
      n.fuse -= dt;
      n.vel.y -= 12 * dt;
      n.m.position.addScaledVector(n.vel, dt);
      n.m.rotation.x += dt * 8; n.m.rotation.z += dt * 5;
      const p = n.m.position;
      if (p.y < .09) {
        p.y = .09;
        if (Math.abs(n.vel.y) > 1.5) AUDIO.bounce(p);
        n.vel.y *= -.5; n.vel.x *= .75; n.vel.z *= .75;
      }
      for (const o of W.obstacles) {
        const cx = clamp(p.x, o.min.x, o.max.x), cy = clamp(p.y, o.min.y, o.max.y), cz = clamp(p.z, o.min.z, o.max.z);
        const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < .0081 && d2 > 1e-9) {
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d;
          p.x = cx + nx * .09; p.y = cy + ny * .09; p.z = cz + nz * .09;
          const vn = n.vel.x * nx + n.vel.y * ny + n.vel.z * nz;
          if (vn < 0) {
            n.vel.x -= nx * vn * 1.55; n.vel.y -= ny * vn * 1.55; n.vel.z -= nz * vn * 1.55;
            if (Math.abs(vn) > 1.5) AUDIO.bounce(p);
          }
        }
      }
      if (n.fuse <= 0) { n.active = false; n.m.visible = false; explode(p); }
    }
  }
  function updatePickups(dt) {
    for (const p of pickups) {
      if (!p.active) continue;
      p.life -= dt;
      p.g.rotation.y += dt * 2;
      p.g.position.y = .3 + Math.sin(G.time * 3 + p.g.position.x) * .06;
      p.g.visible = p.life > 5 || Math.sin(p.life * 12) > -.2;
      const dx = p.g.position.x - P.pos.x, dz = p.g.position.z - P.pos.z;
      if (dx * dx + dz * dz < 1.7) {
        if (p.type === 'ammo') {
          ammo[cur].reserve = Math.min(999, ammo[cur].reserve + WEAPONS.defs[cur].mag * 2);
          UI.toast('+ БОЕПРИПАСЫ');
          UI.ammo(ammo[cur].mag, ammo[cur].reserve, WEAPONS.defs[cur].mag);
        } else { P.hp = Math.min(100, P.hp + 30); UI.toast('+ 30 HP'); }
        AUDIO.pickup(p.type);
        p.active = false; p.g.visible = false;
        continue;
      }
      if (p.life <= 0) { p.active = false; p.g.visible = false; }
    }
  }

  /* ---------- волны ---------- */
  function startWave(n) {
    G.wave = n; G.toSpawn = 3 + 2 * n; G.waveActive = true; G.spawnT = .8;
    UI.banner('ВОЛНА ' + n, 'ЦЕЛЕЙ: ' + G.toSpawn);
    AUDIO.waveStart();
    UI.wave(n, G.toSpawn);
  }
  function spawnBot() {
    let type = 'raider';
    if (G.wave >= 3 && Math.random() < .16) type = 'heavy';
    else if (G.wave >= 2 && Math.random() < .32) type = 'rusher';
    let best = null, bestD = -1;
    for (let i = 0; i < 8; i++) {
      const s = pick(W.spawns);
      const d = s.distanceTo(P.pos);
      _tv4.set(s.x, 1.6, s.z);
      const visible = los(_tv4, _eye);
      if (d > 20 && !visible) { best = s; break; }
      if (d > bestD) { bestD = d; best = s; }
    }
    const bot = BOTS.spawn(type, best, S.difficulty);
    if (bot) { G.toSpawn--; AUDIO.spawnCue(best); }
  }
  function updateWaves(dt) {
    if (G.waveActive) {
      const alive = BOTS.aliveCount();
      if (G.toSpawn > 0 && alive < Math.min(3 + G.wave, Q.maxBots)) {
        G.spawnT -= dt;
        if (G.spawnT <= 0) { G.spawnT = 1.1; spawnBot(); }
      }
      if (G.toSpawn <= 0 && alive === 0) {
        G.waveActive = false; G.interT = 6;
        const bonus = 250 + G.wave * 50;
        G.score += bonus; UI.score(G.score);
        UI.banner('ЗАЧИСТКА ЗАВЕРШЕНА', 'БОНУС +' + bonus + ' • СЛЕДУЮЩАЯ ВОЛНА ЧЕРЕЗ 6 СЕК');
        AUDIO.waveClear();
        G.nades = Math.min(3, G.nades + 1); UI.nades(G.nades);
        P.hp = Math.min(100, P.hp + 20);
      }
      UI.wave(G.wave, G.toSpawn + alive);
    } else {
      G.interT -= dt;
      if (G.interT <= 0) startWave(G.wave + 1);
    }
  }

  /* ---------- игрок ---------- */
  const botCtx = {
    playerPos: P.pos, playerEye: _eye, obstacles: null,
    los, enemyFire, playerMoving01: 0, playerSprint: false, playerCrouch: false, time: 0
  };
  function updatePlayer(dt, st) {
    // обзор
    const sensK = .0022 * S.sens * (1 - .4 * P.ads01);
    P.yaw -= st.lookDX * sensK;
    P.pitch -= st.lookDY * sensK * (S.invertY ? -1 : 1);
    P.pitch = clamp(P.pitch, -1.45, 1.45);
    // пружина отдачи
    P.recoilV += (-P.recoilP * 90 - P.recoilV * 11) * dt;
    P.recoilP += P.recoilV * dt;
    P.recoilY = damp(P.recoilY, 0, 8, dt);
    P.bloom = Math.max(0, P.bloom - dt * 3.2);
    // движение
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    _wish.set(rx * st.mx + fx * -st.mz, 0, rz * st.mx + fz * -st.mz);
    if (_wish.lengthSq() > 1) _wish.normalize();
    const moving = _wish.lengthSq() > .01;
    const wantSprint = st.sprint && moving && !P.crouch && st.mz < .3;
    if (P.stam <= 0) P.sprintLock = true;
    if (P.stam > 20) P.sprintLock = false;
    const sprinting = wantSprint && !P.sprintLock;
    P.sprint01 = damp(P.sprint01, sprinting ? 1 : 0, 8, dt);
    P.ads01 = damp(P.ads01, st.ads && !sprinting ? 1 : 0, 12, dt);
    const maxSp = (P.crouch ? 2.3 : sprinting ? 6.6 : 4.3) * (1 - .4 * P.ads01);
    const k = P.grounded ? 12 : 3;
    P.vel.x = damp(P.vel.x, _wish.x * maxSp, k, dt);
    P.vel.z = damp(P.vel.z, _wish.z * maxSp, k, dt);
    P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
    collideCircle(P.pos, .35, W.obstacles, P.pos.y, true);
    P.pos.x = clamp(P.pos.x, -W.bounds, W.bounds);
    P.pos.z = clamp(P.pos.z, -W.bounds, W.bounds);
    // вертикаль
    const gh = groundHeight(P.pos.x, P.pos.z, W.obstacles, P.pos.y);
    if (st.jumpQ && P.grounded && !P.crouch) { P.vel.y = 5.6; P.grounded = false; }
    P.vel.y -= 15 * dt;
    P.pos.y += P.vel.y * dt;
    if (P.pos.y <= gh && P.vel.y <= 0) {
      if (!P.grounded && P.vel.y < -5) { P.landDip = clamp(-P.vel.y * .05, 0, .5); G.shake = Math.min(1, G.shake + .12); }
      P.pos.y = gh; P.vel.y = 0; P.grounded = true;
    } else if (P.pos.y > gh + .03) P.grounded = false;
    if (P.grounded && gh > P.pos.y) P.pos.y = Math.min(gh, P.pos.y + 6 * dt);
    P.landDip = damp(P.landDip, 0, 7, dt);
    // выносливость
    if (sprinting) P.stam = Math.max(0, P.stam - 14 * dt);
    else P.stam = Math.min(100, P.stam + 16 * dt);
    const hSp = Math.hypot(P.vel.x, P.vel.z);
    P.speed01 = hSp / 6.6;
    // шаги
    if (P.grounded && hSp > 1) {
      P.stepAcc += hSp * dt;
      const th = P.crouch ? 2.6 : sprinting ? 2.3 : 2.0;
      if (P.stepAcc > th) { P.stepAcc = 0; AUDIO.step(sprinting, P.crouch); }
    }
    P.bobT += dt * hSp * 1.55;
    // реген / сердце
    if (G.time - P.lastDmgT > 6 && P.hp < 100) P.hp = Math.min(100, P.hp + 5 * dt);
    if (P.hp < 30) { G.hbT -= dt; if (G.hbT <= 0) { G.hbT = .95; AUDIO.heartbeat(); } }
    // оружие
    fireCd -= dt; G.nadeCd -= dt;
    if (reloading) {
      reloadT += dt;
      const d = WEAPONS.defs[cur];
      if (reloadT >= d.reload) {
        reloading = false;
        const take = Math.min(d.mag - ammo[cur].mag, ammo[cur].reserve);
        ammo[cur].mag += take; ammo[cur].reserve -= take;
        UI.ammo(ammo[cur].mag, ammo[cur].reserve, d.mag);
      }
    }
    if (st.reloadQ) startReload();
    if (st.switchIdx >= 0) switchWeapon(WEAPONS.order[st.switchIdx]);
    else if (st.switchQ) {
      const i = WEAPONS.order.indexOf(cur);
      switchWeapon(WEAPONS.order[(i + st.switchQ + 4) % 4]);
    }
    if (st.nadeQ) throwNade();
    if (st.flashQ) { G.flashOn = !G.flashOn; UI.flash(G.flashOn); AUDIO.click(); }
    if (st.mapQ) { S.minimap = !S.minimap; saveS(); UI.minimapVisible(S.minimap); document.getElementById('t-minimap').checked = S.minimap; }
    // автоогонь (сенсор)
    if (S.touch && S.autofire) {
      G.afT -= dt;
      if (G.afT <= 0) {
        G.afT = .12;
        camera.getWorldDirection(_dir);
        ray.set(camera.position, _dir); ray.far = 34; ray.near = 0;
        G.autoFire = ray.intersectObjects(BOTS.getTargets(), false).length > 0;
      }
    } else G.autoFire = false;
    const d = WEAPONS.defs[cur];
    const wantFire = d.auto ? (st.fire || G.autoFire) : (st.firePressed > 0 || G.autoFire);
    if (wantFire && fireCd <= 0 && !reloading && P.sprint01 < .5) {
      if (ammo[cur].mag > 0) shoot();
      else { AUDIO.dry(); fireCd = .25; startReload(); }
    }
  }
  function composeCamera(dt) {
    const bobY = Math.abs(Math.sin(P.bobT)) * .04 * P.speed01 * (1 + P.sprint01 * .3) * (1 - P.ads01 * .7);
    const bobX = Math.cos(P.bobT) * .025 * P.speed01 * (1 - P.ads01 * .7);
    const targetEye = P.dead ? .45 : P.crouch ? 1.05 : 1.62;
    P.eyeH = damp(P.eyeH, targetEye, 10, dt);
    G.shake *= Math.exp(-5 * dt);
    const sh = S.shake ? G.shake : 0;
    const shX = rand(-1, 1) * sh * .05, shY = rand(-1, 1) * sh * .05, shR = rand(-1, 1) * sh * .03;
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    camera.position.set(
      P.pos.x + rx * (bobX + shX),
      P.pos.y + P.eyeH + bobY - P.landDip * .35 + shY,
      P.pos.z + rz * (bobX + shX)
    );
    camera.rotation.order = 'YXZ';
    camera.rotation.set(
      P.pitch + P.recoilP + shY * .6,
      P.yaw + P.recoilY + shX * .6,
      -INPUT.st.mx * .022 + shR + (P.dead ? .5 : 0)
    );
    const d = WEAPONS.defs[cur];
    const targetFov = lerp(S.fov, d.adsFov, P.ads01) + P.sprint01 * 5;
    if (Math.abs(camera.fov - targetFov) > .01) {
      camera.fov = damp(camera.fov, targetFov, 10, dt);
      camera.updateProjectionMatrix();
    }
    camera.getWorldDirection(_fwd);
    _eye.copy(camera.position);
    // фонарик
    flashSpot.position.copy(camera.position);
    flashSpot.target.position.copy(camera.position).addScaledVector(_fwd, 12);
    flashSpot.intensity = damp(flashSpot.intensity, G.flashOn ? 2.8 : 0, 14, dt);
  }

  /* ---------- состояния ---------- */
  function startGame() {
    P.pos.set(0, 0, 44); P.vel.set(0, 0, 0);
    P.yaw = 0; P.pitch = 0; P.hp = 100; P.armor = 50; P.stam = 100;
    P.crouch = false; P.dead = false; P.grounded = true;
    P.recoilP = P.recoilV = P.recoilY = P.bloom = 0; P.ads01 = P.sprint01 = 0;
    P.lastDmgT = -99; P.eyeH = 1.62;
    INPUT.st.crouch = false; INPUT.st.ads = false; INPUT.syncButtons();
    ammo = {};
    for (const id of WEAPONS.order) ammo[id] = { mag: WEAPONS.defs[id].mag, reserve: WEAPONS.defs[id].reserve };
    cur = S.weapon; WEAPONS.set(cur);
    reloading = false; fireCd = .3;
    G.score = 0; G.streak = 0; G.wave = 0; G.waveActive = false; G.interT = 2.2;
    G.nades = 3; G.nadeCd = 0; G.flashOn = false; G.timeScale = 1;
    G.stats = { shots: 0, hits: 0, kills: 0, hs: 0 };
    G.playT = 0; G.shake = 0;
    BOTS.clear(); FX.clear();
    grenades.forEach(n => { n.active = false; n.m.visible = false; });
    pickups.forEach(p => { p.active = false; p.g.visible = false; });
    G.state = 'playing';
    UI.show(null); UI.setHud(true); UI.setTouch(S.touch); UI.setPlayingBody(true);
    UI.minimapVisible(S.minimap);
    const d = WEAPONS.defs[cur];
    UI.weapon(d.name, d.mode, d.cal);
    UI.ammo(ammo[cur].mag, ammo[cur].reserve, d.mag);
    UI.nades(3); UI.flash(false); UI.score(0); UI.wave(1, 0); UI.hp(100, 50, 100);
    UI.banner('ОПЕРАЦИЯ НАЧАТА', 'СЕКТОР 12 // ПРОМЗОНА');
    if (!S.touch) UI.hint('ЛКМ — огонь • ПКМ — прицел • R — перезарядка • G — граната • F — фонарь • SHIFT — бег');
    INPUT.setPlaying(true);
    AUDIO.menuMode(false);
    AUDIO.waveStart();
    gunScene.visible = true;
  }
  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    UI.show('pause');
    UI.setTouch(false);
    INPUT.setPlaying(false);
  }
  function toMenu() {
    G.state = 'menu';
    BOTS.clear(); FX.clear();
    grenades.forEach(n => { n.active = false; n.m.visible = false; });
    pickups.forEach(p => { p.active = false; p.g.visible = false; });
    UI.setHud(false); UI.setTouch(false); UI.setPlayingBody(false);
    UI.show('main'); UI.bestChip(G.best);
    INPUT.setPlaying(false);
    AUDIO.menuMode(true);
    gunScene.visible = false;
  }
  function finishDeath() {
    G.state = 'dead';
    const st = { score: G.score, wave: G.wave, kills: G.stats.kills, hs: G.stats.hs, shots: G.stats.shots, hits: G.stats.hits, time: G.playT };
    const isRecord = G.score > G.best;
    if (isRecord) { G.best = G.score; storage.set('best', G.best); }
    UI.stats(st, G.best, isRecord);
    UI.setHud(false); UI.setPlayingBody(false);
    UI.show('dead');
  }

  /* ---------- цикл ---------- */
  let last = performance.now(), menuT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const rawDt = clamp((now - last) / 1000, 0, .05);
    last = now;
    G.emaDt = lerp(G.emaDt, rawDt, .05);
    AUDIO.update(rawDt);
    const st = INPUT.frame();
    if (st.pauseQ) {
      if (G.state === 'playing') pauseGame();
      else if (G.state === 'paused') { G.state = 'playing'; UI.show(null); UI.setTouch(S.touch); INPUT.setPlaying(true); }
    }
    let dt = 0;
    if (G.state === 'playing') {
      dt = rawDt * G.timeScale;
      G.time += dt; G.playT += dt;
      updatePlayer(dt, st);
      composeCamera(dt);
      botCtx.obstacles = W.obstacles;
      botCtx.playerMoving01 = P.speed01; botCtx.playerSprint = P.sprint01 > .5; botCtx.playerCrouch = P.crouch; botCtx.time = G.time;
      BOTS.update(dt, botCtx);
      updateWaves(dt);
      updateGrenades(dt);
      updatePickups(dt);
      AUDIO.listener(camera.position, _fwd);
      // HUD
      G.hudT -= rawDt;
      if (G.hudT <= 0) {
        G.hudT = 1 / 15;
        UI.hp(P.hp, P.armor, P.stam);
        UI.crosshair(6 + spreadDeg() * 7, P.ads01 > .6);
        UI.damageCss(FX.damageLevel);
      }
      G.mapT -= rawDt;
      if (G.mapT <= 0) {
        G.mapT = .1;
        UI.drawMinimap(P.pos.x, P.pos.z, P.yaw, BOTS.active.filter(b => b.state !== 'dead'), pickups.filter(p => p.active).map(p => p.g.position));
      }
    } else if (G.state === 'dying') {
      dt = rawDt * .3;
      G.time += dt;
      G.deathT += rawDt;
      composeCamera(dt);
      BOTS.update(dt, botCtx);
      AUDIO.listener(camera.position, _fwd);
      UI.damageCss(FX.damageLevel);
      if (G.deathT > 1.5) finishDeath();
    } else if (G.state === 'menu' || G.state === 'dead' || G.state === 'paused') {
      if (G.state !== 'paused') {
        menuT += rawDt;
        const r = 34;
        camera.position.set(Math.sin(menuT * .07) * r, 9 + Math.sin(menuT * .043) * 2.5, Math.cos(menuT * .07) * r);
        camera.lookAt(0, 2, 0);
        camera.fov = damp(camera.fov, 80, 4, rawDt);
        camera.updateProjectionMatrix();
      }
    }
    FX.update(G.state === 'playing' || G.state === 'dying' ? Math.max(dt, rawDt * .2) : rawDt);
    W.dust.rotation.y += rawDt * .006;
    // вьюмодель
    if (G.state === 'playing' || G.state === 'dying') {
      WEAPONS.update(rawDt, {
        moving01: P.speed01, sprint01: P.sprint01, ads01: P.ads01,
        walkT: P.bobT, lookDX: st.lookDX, lookDY: st.lookDY,
        landDip: P.landDip, t: G.time,
        reloadP: reloading ? clamp(reloadT / WEAPONS.defs[cur].reload, 0, 1) : -1
      });
    }
    INPUT.endFrame();
    // авто-качество
    if (S.quality === 'auto') {
      G.qT += rawDt;
      if (G.qT > 2) {
        G.qT = 0;
        let changed = false;
        if (G.emaDt > .027 && G.renderScale > .55) { G.renderScale = Math.max(.55, G.renderScale - .12); changed = true; }
        else if (G.emaDt < .0175 && G.renderScale < 1) { G.renderScale = Math.min(1, G.renderScale + .08); changed = true; }
        if (changed) applyPixelRatio();
      }
    }
    FX.render(renderer, scene, camera, gunScene, gunCam, postOn);
  }

  /* ---------- инициализация ---------- */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    gunCam.aspect = w / h; gunCam.updateProjectionMatrix();
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function boot() {
    try {
      UI.loading(8, 'РЕНДЕРЕР…');
      await sleep(60);
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.autoClear = false;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070b12);
      scene.fog = new THREE.FogExp2(0x070b12, .018);
      camera = new THREE.PerspectiveCamera(S.fov, innerWidth / innerHeight, .05, 400);
      camera.rotation.order = 'YXZ';
      gunScene = new THREE.Scene();
      gunCam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .01, 10);
      gunScene.visible = false;
      resize();
      UI.loading(24, 'ГЕНЕРАЦИЯ ПРОМЗОНЫ…');
      await sleep(80);
      scene.add(new THREE.HemisphereLight(0x2a3550, 0x0b0d10, .6));
      dirLight = new THREE.DirectionalLight(0x8fa8ff, .4);
      dirLight.position.set(30, 50, 20);
      dirLight.shadow.camera.left = -48; dirLight.shadow.camera.right = 48;
      dirLight.shadow.camera.top = 48; dirLight.shadow.camera.bottom = -48;
      dirLight.shadow.camera.near = 5; dirLight.shadow.camera.far = 130;
      dirLight.shadow.bias = -.0006;
      scene.add(dirLight); scene.add(dirLight.target);
      flashSpot = new THREE.SpotLight(0xfff4d6, 0, 45, .48, .5, 1.4);
      scene.add(flashSpot); scene.add(flashSpot.target);
      W = WORLD.build(scene);
      shootTargets = W.meshes.slice();
      UI.loading(48, 'ЭФФЕКТЫ BODYCAM…');
      await sleep(80);
      FX.init(scene, renderer);
      UI.loading(66, 'ОРУЖИЕ…');
      await sleep(80);
      WEAPONS.init(gunScene);
      BOTS.init(scene, W);
      initPools();
      UI.loading(84, 'ИНТЕРФЕЙС…');
      await sleep(80);
      UI.init({
        play: () => UI.show('loadout'),
        start: startGame,
        openSettings: from => { G.settingsFrom = from; UI.show('settings'); },
        settingsBack: () => UI.show(G.settingsFrom === 'pause' ? 'pause' : 'main'),
        pauseResume: () => { G.state = 'playing'; UI.show(null); UI.setTouch(S.touch); INPUT.setPlaying(true); },
        pauseRestart: startGame,
        pauseMenu: toMenu,
        deadRestart: startGame,
        deadMenu: toMenu,
        applySetting
      });
      UI.initMinimap(W);
      INPUT.attach(canvas, () => AUDIO.init());
      applyQuality();
      UI.bestChip(G.best);
      window.addEventListener('resize', resize);
      window.addEventListener('orientationchange', () => setTimeout(resize, 250));
      document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'playing') pauseGame(); });
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('Контекст WebGL потерян.'); });
      UI.loading(100, 'ГОТОВО');
      await sleep(220);
      toMenu();
      last = performance.now();
      requestAnimationFrame(loop);
    } catch (e) {
      console.error(e);
      fatal((e && e.message ? e.message : String(e)) + '\n\nВозможно, WebGL недоступен в этом браузере.');
    }
  }
  boot();
})();
