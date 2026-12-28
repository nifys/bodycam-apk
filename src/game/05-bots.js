/* ===== 05-bots: ИИ противников — A*, зрение/слух, FSM, укрытия ===== */
const BOTS = (() => {
  const TYPES = {
    raider: { name: 'РЕЙДЕР', hp: 100, speed: 3.0, dmg: 9, burst: [3, 5], acc: .5, react: .6, prefer: 16, scale: 1 },
    rusher: { name: 'ШТУРМОВИК', hp: 80, speed: 4.4, dmg: 7, burst: [2, 3], acc: .42, react: .42, prefer: 5, scale: .96 },
    heavy: { name: 'ДЖАГГЕРНАУТ', hp: 230, speed: 2.0, dmg: 14, burst: [4, 6], acc: .58, react: .85, prefer: 14, scale: 1.16 }
  };
  const DIFF = {
    easy: { hp: .8, dmg: .6, acc: .72, react: .3, speed: .9, fireCd: 1.35 },
    norm: { hp: 1, dmg: 1, acc: 1, react: 0, speed: 1, fireCd: 1 },
    hard: { hp: 1.25, dmg: 1.4, acc: 1.28, react: -.18, speed: 1.1, fireCd: .72 }
  };
  let scene, W, pool = [], active = [], targets = [], targetsDirty = true, pathQueue = [];
  let grid, gen = 0;
  let gScore, fScore, fromArr, stamp, closedStamp;
  const heapI = [], heapF = [];

  const mCloth = new THREE.MeshStandardMaterial({ color: 0x33373d, roughness: .92 });
  const mVest = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: .85 });
  const mFace = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: .95 });
  const mHelmet = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: .55, metalness: .35 });
  const mPlate = new THREE.MeshStandardMaterial({ color: 0x3d434a, roughness: .5, metalness: .55 });
  const mBand = new THREE.MeshStandardMaterial({ color: 0x551111, emissive: 0xff2222, emissiveIntensity: .9, roughness: .7 });
  const mGun = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: .4, metalness: .6 });
  const bg = new THREE.BoxGeometry(1, 1, 1);

  function part(g, w, h, d, x, y, z, mat, tag, bot) {
    const m = new THREE.Mesh(bg, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z);
    m.castShadow = true;
    m.userData.bot = bot; m.userData.part = tag;
    g.add(m); return m;
  }
  function buildRig() {
    const bot = { group: new THREE.Group() };
    const g = bot.group;
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-.11, .8, 0); legR.position.set(.11, .8, 0);
    part(legL, .13, .78, .14, 0, -.39, 0, mCloth, 'limb', bot);
    part(legR, .13, .78, .14, 0, -.39, 0, mCloth, 'limb', bot);
    g.add(legL); g.add(legR);
    const torso = new THREE.Group(); torso.position.y = 1.12; g.add(torso);
    part(torso, .4, .6, .24, 0, 0, 0, mCloth, 'torso', bot);
    part(torso, .44, .38, .28, 0, .04, 0, mVest, 'torso', bot);
    const plates = new THREE.Group();
    part(plates, .5, .44, .32, 0, .02, 0, mPlate, 'torso', bot);
    part(plates, .18, .12, .3, -.3, .28, 0, mPlate, 'torso', bot);
    part(plates, .18, .12, .3, .3, .28, 0, mPlate, 'torso', bot);
    plates.traverse(o => { if (o.isMesh) o.userData.exc = 'plates'; });
    torso.add(plates);
    const head = new THREE.Group(); head.position.y = 1.52; g.add(head);
    part(head, .22, .24, .22, 0, .12, 0, mFace, 'head', bot);
    const helmet = part(head, .27, .13, .27, 0, .26, 0, mHelmet, 'head', bot);
    helmet.userData.exc = 'helmet';
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-.27, 1.4, 0); armR.position.set(.27, 1.4, 0);
    part(armL, .11, .58, .12, 0, -.29, 0, mCloth, 'limb', bot);
    part(armR, .11, .58, .12, 0, -.29, 0, mCloth, 'limb', bot);
    const band = part(armL, .13, .1, .14, 0, -.18, 0, mBand, 'limb', bot);
    band.userData.exc = 'band';
    part(armR, .05, .5, .08, 0, -.62, .07, mGun, 'limb', bot);
    g.add(armL); g.add(armR);
    g.visible = false;
    scene.add(g);
    bot.parts = { legL, legR, torso, head, armL, armR, plates, helmet, band };
    bot.meshes = [];
    g.traverse(o => { if (o.isMesh) bot.meshes.push(o); });
    return bot;
  }

  /* ---- A* ---- */
  function cellOf(x, z) {
    const i = clamp(Math.floor((x - grid.origin) / grid.cell), 0, grid.N - 1);
    const j = clamp(Math.floor((z - grid.origin) / grid.cell), 0, grid.N - 1);
    return j * grid.N + i;
  }
  function nearestFree(c) {
    const N = grid.N, i0 = c % N, j0 = Math.floor(c / N);
    if (!grid.blocked[c]) return c;
    for (let r = 1; r <= 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = i0 + di, j = j0 + dj;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const cc = j * N + i;
      if (!grid.blocked[cc]) return cc;
    }
    return -1;
  }
  function heapPush(idx, f) {
    heapI.push(idx); heapF.push(f);
    let i = heapI.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      [heapI[p], heapI[i]] = [heapI[i], heapI[p]];
      i = p;
    }
  }
  function heapPop() {
    const top = heapI[0], n = heapI.length - 1;
    heapI[0] = heapI[n]; heapF[0] = heapF[n];
    heapI.pop(); heapF.pop();
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1; let m = i;
      if (l < heapI.length && heapF[l] < heapF[m]) m = l;
      if (r < heapI.length && heapF[r] < heapF[m]) m = r;
      if (m === i) break;
      [heapF[m], heapF[i]] = [heapF[i], heapF[m]];
      [heapI[m], heapI[i]] = [heapI[i], heapI[m]];
      i = m;
    }
    return top;
  }
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function gridLOS(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz);
    const steps = Math.ceil(dist / .45);
    for (let s = 1; s < steps; s++) {
      const x = ax + dx * s / steps, z = az + dz * s / steps;
      if (grid.blocked[cellOf(x, z)]) return false;
    }
    return true;
  }
  function findPath(sx, sz, tx, tz) {
    const N = grid.N, total = N * N;
    const start = nearestFree(cellOf(sx, sz)), goal = nearestFree(cellOf(tx, tz));
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [new THREE.Vector3(tx, 0, tz)];
    gen++;
    heapI.length = heapF.length = 0;
    const gi = goal % N, gj = Math.floor(goal / N);
    const h = c => {
      const i = c % N, j = Math.floor(c / N);
      const dx = Math.abs(i - gi), dz = Math.abs(j - gj);
      return Math.max(dx, dz) + .414 * Math.min(dx, dz);
    };
    gScore[start] = 0; stamp[start] = gen; fromArr[start] = -1;
    heapPush(start, h(start));
    let iter = 0, found = false;
    while (heapI.length && iter++ < 3200) {
      const cur = heapPop();
      if (closedStamp[cur] === gen) continue;
      closedStamp[cur] = gen;
      if (cur === goal) { found = true; break; }
      const ci = cur % N, cj = Math.floor(cur / N);
      for (let d = 0; d < 8; d++) {
        const [di, dj, cost] = DIRS[d];
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const nc = nj * N + ni;
        if (grid.blocked[nc] || closedStamp[nc] === gen) continue;
        if (di !== 0 && dj !== 0 && (grid.blocked[cj * N + ni] || grid.blocked[nj * N + ci])) continue;
        const ng = gScore[cur] + cost;
        if (stamp[nc] !== gen || ng < gScore[nc]) {
          stamp[nc] = gen; gScore[nc] = ng; fromArr[nc] = cur;
          heapPush(nc, ng + h(nc));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = fromArr[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map(c => new THREE.Vector3(grid.origin + (c % N + .5) * grid.cell, 0, grid.origin + (Math.floor(c / N) + .5) * grid.cell));
    pts[pts.length - 1].set(tx, 0, tz);
    // сглаживание
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = Math.min(i + 6, pts.length - 1);
      while (j > i + 1 && !gridLOS(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }

  function requestPath(bot, target) {
    bot.pathTarget.set(target.x, 0, target.z);
    if (!bot.pathQueued) { bot.pathQueued = true; pathQueue.push(bot); }
  }
  function processPaths() {
    let n = 0;
    while (pathQueue.length && n < 2) {
      const bot = pathQueue.shift(); bot.pathQueued = false;
      if (bot.state === 'dead') continue;
      bot.path = findPath(bot.group.position.x, bot.group.position.z, bot.pathTarget.x, bot.pathTarget.z);
      bot.pathIdx = 0; n++;
    }
  }
  function dampAngle(a, b, k, dt) {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * (1 - Math.exp(-k * dt));
  }

  function init(sc, world) {
    scene = sc; W = world; grid = W.grid;
    const total = grid.N * grid.N;
    gScore = new Float32Array(total); fScore = new Float32Array(total);
    fromArr = new Int32Array(total); stamp = new Int32Array(total); closedStamp = new Int32Array(total);
    for (let i = 0; i < 12; i++) pool.push(buildRig());
  }
  function spawn(type, pos, diffId) {
    const bot = pool.find(b => !b.inUse);
    if (!bot) return null;
    const T = TYPES[type], D = DIFF[diffId];
    bot.inUse = true; bot.type = type; bot.T = T; bot.D = D;
    bot.hp = T.hp * D.hp; bot.maxHp = bot.hp;
    bot.speed = T.speed * D.speed;
    bot.state = 'patrol'; bot.stateT = 0;
    bot.yaw = rand(0, TAU); bot.alert = 0; bot.canSee = false; bot.losT = rand(0, .2);
    bot.lostT = 0; bot.strafeDir = Math.random() < .5 ? 1 : -1; bot.strafeT = rand(.6, 1.4);
    bot.burstLeft = 0; bot.burstT = 0; bot.cooldown = rand(.4, 1.2);
    bot.coverCd = 0; bot.flinchT = 0; bot.deadT = 0; bot.walkT = rand(0, 9);
    bot.move01 = 0; bot.path = null; bot.pathIdx = 0; bot.pathQueued = false;
    bot.pathTarget = bot.pathTarget || new THREE.Vector3();
    bot.lastKnown = bot.lastKnown || new THREE.Vector3();
    bot.coverPoint = bot.coverPoint || new THREE.Vector3();
    bot.lastPos = bot.lastPos || new THREE.Vector3(); bot.stuckT = 0;
    bot.group.position.copy(pos); bot.group.position.y = 0;
    bot.group.rotation.set(0, bot.yaw, 0);
    bot.group.scale.setScalar(T.scale);
    bot.group.visible = true;
    bot.parts.plates.visible = type === 'heavy';
    bot.parts.band.visible = type === 'rusher';
    bot.parts.helmet.visible = type !== 'rusher';
    bot.parts.torso.rotation.x = type === 'rusher' ? .12 : 0;
    active.push(bot); targetsDirty = true;
    requestPath(bot, pick(W.waypoints));
    return bot;
  }
  function deactivate(bot) {
    bot.inUse = false; bot.group.visible = false;
    const i = active.indexOf(bot); if (i >= 0) active.splice(i, 1);
    targetsDirty = true;
  }
  function die(bot) {
    bot.state = 'dead'; bot.deadT = 0;
    bot.fallSign = Math.random() < .5 ? 1 : -1;
    targetsDirty = true;
  }
  function damage(mesh, dmg, point, dir, ctx) {
    const bot = mesh.userData.bot;
    if (!bot || bot.state === 'dead') return null;
    const partTag = mesh.userData.part;
    const mult = partTag === 'head' ? 2.2 : partTag === 'limb' ? .75 : 1;
    bot.hp -= dmg * mult;
    bot.flinchT = .14;
    bot.alert = 1; bot.lastKnown.copy(ctx.playerPos);
    if (bot.state !== 'combat' && bot.state !== 'cover') { bot.state = 'combat'; bot.cooldown = Math.max(bot.cooldown, .3); }
    if (bot.hp <= 0) { die(bot); return { killed: true, hs: partTag === 'head', bot }; }
    return { killed: false, hs: partTag === 'head', bot };
  }
  function noise(pos, radius) {
    for (const bot of active) {
      if (bot.state === 'dead' || bot.state === 'combat' || bot.state === 'cover') continue;
      if (bot.group.position.distanceTo(pos) < radius) {
        bot.state = 'investigate'; bot.stateT = 0;
        bot.lastKnown.copy(pos);
        requestPath(bot, pos);
      }
    }
  }
  function findCover(bot, ctx) {
    let best = null, bestD = 15;
    const pp = ctx.playerPos;
    for (const o of W.obstacles) {
      if (o.step || o.max.y < 1) continue;
      const cx = (o.min.x + o.max.x) / 2, cz = (o.min.z + o.max.z) / 2;
      _tv1.set(cx - pp.x, 0, cz - pp.z);
      const l = _tv1.length(); if (l < .5) continue;
      _tv1.divideScalar(l);
      const ext = Math.max(o.max.x - o.min.x, o.max.z - o.min.z) / 2 + .8;
      const px = cx + _tv1.x * ext, pz = cz + _tv1.z * ext;
      if (Math.abs(px) > 56 || Math.abs(pz) > 56) continue;
      const d = Math.hypot(px - bot.group.position.x, pz - bot.group.position.z);
      if (d < bestD && pointFree(px, pz, W.obstacles, .45)) {
        _tv2.set(px, 1.5, pz);
        if (!ctx.los(_tv2, ctx.playerEye)) { bestD = d; best = [px, pz]; }
      }
    }
    if (best) { bot.coverPoint.set(best[0], 0, best[1]); return true; }
    return false;
  }
  function moveAlongPath(bot, dt, speedMul) {
    if (!bot.path || bot.pathIdx >= bot.path.length) return true;
    const node = bot.path[bot.pathIdx], p = bot.group.position;
    const dx = node.x - p.x, dz = node.z - p.z, d = Math.hypot(dx, dz);
    if (d < .5) { bot.pathIdx++; return bot.pathIdx >= bot.path.length; }
    const sp = bot.speed * speedMul;
    p.x += dx / d * sp * dt; p.z += dz / d * sp * dt;
    bot.moveDirX = dx / d; bot.moveDirZ = dz / d;
    bot.moving = true;
    return false;
  }

  function update(dt, ctx) {
    processPaths();
    for (let bi = active.length - 1; bi >= 0; bi--) {
      const bot = active[bi];
      const p = bot.group.position;
      bot.moving = false;
      if (bot.state === 'dead') {
        bot.deadT += dt;
        const f = Math.min(1, bot.deadT / .55);
        bot.group.rotation.z = bot.fallSign * f * f * Math.PI / 2;
        bot.parts.armL.rotation.x = lerp(bot.parts.armL.rotation.x, .4, f);
        bot.parts.armR.rotation.x = lerp(bot.parts.armR.rotation.x, .3, f);
        if (bot.deadT > 5) p.y = -(bot.deadT - 5) * .5;
        if (bot.deadT > 6.6) deactivate(bot);
        continue;
      }
      const distP = p.distanceTo(ctx.playerPos);
      // зрение (троттлинг)
      bot.losT -= dt;
      if (bot.losT <= 0) {
        bot.losT = .16 + rand(0, .1);
        _tv1.set(p.x, 1.55 * bot.T.scale, p.z);
        let see = distP < 48 && ctx.los(_tv1, ctx.playerEye);
        if (see && bot.alert < 1) {
          const fx = Math.sin(bot.yaw), fz = Math.cos(bot.yaw);
          const tx = (ctx.playerPos.x - p.x) / distP, tz = (ctx.playerPos.z - p.z) / distP;
          if (fx * tx + fz * tz < -.25) see = false; // вне поля зрения ~105°
        }
        bot.canSee = see;
      }
      bot.flinchT = Math.max(0, bot.flinchT - dt);
      bot.coverCd = Math.max(0, bot.coverCd - dt);
      bot.stateT += dt;
      let desiredYaw = bot.yaw;
      const T = bot.T, D = bot.D;

      if (bot.state === 'patrol') {
        if (bot.canSee) {
          bot.alert += dt / Math.max(.15, T.react + D.react);
          if (bot.alert >= 1) { bot.state = 'combat'; bot.stateT = 0; AUDIO.alert(); }
        } else bot.alert = Math.max(0, bot.alert - dt * .5);
        const arrived = moveAlongPath(bot, dt, .55);
        if (arrived) { bot.path = null; if (bot.stateT > 2.5) { bot.stateT = 0; requestPath(bot, pick(W.waypoints)); } }
        if (bot.moving) desiredYaw = Math.atan2(bot.moveDirX, bot.moveDirZ);
      } else if (bot.state === 'investigate' || bot.state === 'search') {
        if (bot.canSee) {
          bot.alert += dt / Math.max(.12, (T.react + D.react) * .6);
          if (bot.alert >= 1) { bot.state = 'combat'; bot.stateT = 0; AUDIO.alert(); }
        }
        const arrived = moveAlongPath(bot, dt, .85);
        if (arrived) {
          bot.path = null;
          desiredYaw = bot.yaw + dt * 1.6; // осмотр
          if (bot.stateT > 5.5) { bot.state = 'patrol'; bot.stateT = 0; bot.alert = 0; requestPath(bot, pick(W.waypoints)); }
        } else if (bot.moving) desiredYaw = Math.atan2(bot.moveDirX, bot.moveDirZ);
      } else if (bot.state === 'combat') {
        const tx = ctx.playerPos.x - p.x, tz = ctx.playerPos.z - p.z;
        desiredYaw = Math.atan2(tx, tz);
        if (bot.canSee) { bot.lastKnown.copy(ctx.playerPos); bot.lostT = 0; }
        else { bot.lostT += dt; if (bot.lostT > 2.6) { bot.state = 'search'; bot.stateT = 0; requestPath(bot, bot.lastKnown); } }
        // дистанция
        if (distP > T.prefer + 6) {
          if (!bot.path || bot.repathT <= 0) { requestPath(bot, ctx.playerPos); bot.repathT = .9; }
          moveAlongPath(bot, dt, 1);
        } else if (distP < T.prefer - 4 && distP > 2) {
          p.x -= tx / distP * bot.speed * .7 * dt; p.z -= tz / distP * bot.speed * .7 * dt;
          bot.moving = true;
        } else {
          // стрейф
          bot.strafeT -= dt;
          if (bot.strafeT <= 0) { bot.strafeT = rand(.7, 1.6); bot.strafeDir *= -1; }
          const sx = -tz / distP * bot.strafeDir, sz = tx / distP * bot.strafeDir;
          p.x += sx * bot.speed * .62 * dt; p.z += sz * bot.speed * .62 * dt;
          bot.moving = true;
        }
        bot.repathT = (bot.repathT || 0) - dt;
        // укрытие при низком HP
        if (bot.hp < bot.maxHp * .32 && bot.coverCd <= 0 && findCover(bot, ctx)) {
          bot.state = 'cover'; bot.stateT = 0; bot.coverCd = 9;
          requestPath(bot, bot.coverPoint);
        }
        // огонь очередями
        if (bot.canSee && distP < 42) {
          if (bot.burstLeft > 0) {
            bot.burstT -= dt;
            if (bot.burstT <= 0) {
              bot.burstT = rand(.09, .14); bot.burstLeft--;
              const fx = Math.sin(bot.yaw), fz = Math.cos(bot.yaw);
              _tv2.set(p.x + fx * .55 + fz * .12, 1.35 * bot.T.scale, p.z + fz * .55 - fx * .12);
              ctx.enemyFire(bot, _tv2);
              if (bot.burstLeft === 0) bot.cooldown = rand(.8, 1.7) * D.fireCd;
            }
          } else {
            bot.cooldown -= dt;
            if (bot.cooldown <= 0) { bot.burstLeft = randi(T.burst[0], T.burst[1]); bot.burstT = 0; }
          }
        }
      } else if (bot.state === 'cover') {
        const arrived = moveAlongPath(bot, dt, 1.1);
        if (arrived) {
          bot.path = null;
          if (bot.stateT > 2.2) { bot.state = 'combat'; bot.stateT = 0; bot.hp = Math.min(bot.maxHp, bot.hp + bot.maxHp * .12); }
        } else if (bot.moving) desiredYaw = Math.atan2(bot.moveDirX, bot.moveDirZ);
        if (bot.stateT > 7) { bot.state = 'combat'; bot.stateT = 0; }
      }

      // коллизии и границы
      collideCircle(p, .38, W.obstacles, 0, false);
      p.x = clamp(p.x, -W.bounds, W.bounds); p.z = clamp(p.z, -W.bounds, W.bounds);
      const pdx = p.x - ctx.playerPos.x, pdz = p.z - ctx.playerPos.z;
      const pd2 = pdx * pdx + pdz * pdz;
      if (pd2 < .64 && pd2 > 1e-6) { const pd = Math.sqrt(pd2); p.x = ctx.playerPos.x + pdx / pd * .8; p.z = ctx.playerPos.z + pdz / pd * .8; }
      // застревание
      bot.stuckT += dt;
      if (bot.stuckT > .7) {
        if (bot.moving && p.distanceTo(bot.lastPos) < .09 && bot.state !== 'dead') {
          bot.path = null;
          if (bot.state === 'patrol') requestPath(bot, pick(W.waypoints));
          else if (bot.state === 'combat') requestPath(bot, ctx.playerPos);
          else requestPath(bot, bot.lastKnown);
        }
        bot.lastPos.copy(p); bot.stuckT = 0;
      }
      // поворот и анимация
      bot.yaw = dampAngle(bot.yaw, desiredYaw, 8, dt);
      bot.group.rotation.y = bot.yaw;
      bot.move01 = damp(bot.move01, bot.moving ? 1 : 0, 10, dt);
      bot.walkT += dt * bot.speed * 2.4 * bot.move01;
      const sw = Math.sin(bot.walkT) * .55 * bot.move01;
      bot.parts.legL.rotation.x = sw; bot.parts.legR.rotation.x = -sw;
      bot.parts.armL.rotation.x = -sw * .5;
      const aiming = bot.state === 'combat' && bot.canSee;
      if (aiming) {
        const dy = ctx.playerEye.y - 1.4 * bot.T.scale;
        bot.parts.armR.rotation.x = -Math.PI / 2 + Math.atan2(dy, distP) + .06;
        bot.parts.armL.rotation.x = -Math.PI / 2 + .25;
        bot.parts.head.rotation.y = clamp(dampAngle(0, desiredYaw - bot.yaw, 10, dt), -.6, .6);
      } else {
        bot.parts.armR.rotation.x = damp(bot.parts.armR.rotation.x, sw * .5 - .25, 8, dt);
        bot.parts.head.rotation.y = damp(bot.parts.head.rotation.y, 0, 6, dt);
      }
      bot.parts.torso.rotation.z = bot.flinchT > 0 ? rand(-.09, .09) : 0;
    }
    // расталкивание ботов
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const a = active[i], b = active[j];
      if (a.state === 'dead' || b.state === 'dead') continue;
      const dx = b.group.position.x - a.group.position.x, dz = b.group.position.z - a.group.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < .72 && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = (.85 - d) * .5;
        const nx = dx / d, nz = dz / d;
        a.group.position.x -= nx * push; a.group.position.z -= nz * push;
        b.group.position.x += nx * push; b.group.position.z += nz * push;
      }
    }
  }
  function getTargets() {
    if (targetsDirty) {
      targets.length = 0;
      for (const bot of active) {
        if (bot.state === 'dead') continue;
        for (const m of bot.meshes) {
          const exc = m.userData.exc;
          if (exc && !bot.parts[exc].visible) continue;
          targets.push(m);
        }
      }
      targetsDirty = false;
    }
    return targets;
  }
  function clear() {
    for (let i = active.length - 1; i >= 0; i--) deactivate(active[i]);
    pathQueue.length = 0;
  }
  return {
    init, spawn, update, damage, noise, getTargets, clear, TYPES,
    get active() { return active; },
    aliveCount() { let n = 0; for (const b of active) if (b.state !== 'dead') n++; return n; }
  };
})();
