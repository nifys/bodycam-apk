/* ===== 04-weapons: стволы, вьюмодели, анимации ===== */
const WEAPONS = (() => {
  const defs = {
    ak: { name: 'АК-74М', type: 'ШТУРМОВАЯ ВИНТОВКА', cal: '5.45×39', mode: 'АВТО', auto: true, rpm: 650, dmg: 26, mag: 30, reserve: 120, spread: 1.1, bloom: .34, recoil: .9, reload: 2.3, range: 32, pellets: 1, adsFov: 55, sound: 'ak', adsY: -.088, stats: { dmg: .62, rate: .72, acc: .66, mag: .6 } },
    smg: { name: 'МП-5', type: 'ПИСТОЛЕТ-ПУЛЕМЁТ', cal: '9×19', mode: 'АВТО', auto: true, rpm: 800, dmg: 18, mag: 32, reserve: 160, spread: 1.5, bloom: .27, recoil: .6, reload: 2.0, range: 22, pellets: 1, adsFov: 60, sound: 'smg', adsY: -.082, stats: { dmg: .4, rate: .95, acc: .5, mag: .64 } },
    shotgun: { name: 'САЙГА-12', type: 'ПОМПОВЫЙ ДРОБОВИК', cal: '12 КАЛИБР', mode: 'ПОМПА', auto: false, rpm: 72, dmg: 11, mag: 8, reserve: 40, spread: 4.2, bloom: 1.1, recoil: 2.6, reload: 2.9, range: 14, pellets: 8, adsFov: 62, sound: 'shotgun', adsY: -.092, stats: { dmg: .95, rate: .18, acc: .3, mag: .2 } },
    pistol: { name: 'ГЛОК-17', type: 'ПИСТОЛЕТ', cal: '9×19', mode: 'ПОЛУАВТО', auto: false, rpm: 320, dmg: 22, mag: 17, reserve: 85, spread: .9, bloom: .5, recoil: 1.1, reload: 1.6, range: 26, pellets: 1, adsFov: 58, sound: 'pistol', adsY: -.075, stats: { dmg: .5, rate: .45, acc: .72, mag: .34 } }
  };
  const order = ['ak', 'smg', 'shotgun', 'pistol'];
  const models = {};
  let current = 'ak';
  let kick = 0, kickV = 0, swayX = 0, swayY = 0, flashT = 0, pumpT = 0, slideK = 0;
  let flashSprite = null;

  const mMetal = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: .42, metalness: .72 });
  const mPoly = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: .82, metalness: .1 });
  const mWood = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: .72, metalness: 0 });
  const mGlove = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: .95, metalness: 0 });
  const mSight = new THREE.MeshStandardMaterial({ color: 0x111315, emissive: 0x66ff88, emissiveIntensity: .5, roughness: .5 });
  const bg = new THREE.BoxGeometry(1, 1, 1);

  function flashTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.translate(32, 32);
    const gr = g.createRadialGradient(0, 0, 1, 0, 0, 26);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.35, 'rgba(255,170,70,.85)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr;
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -30); g.lineTo(5, -6); g.lineTo(-5, -6); g.closePath(); g.fill(); }
    g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.fill();
    return new THREE.CanvasTexture(c);
  }
  function box(g, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(bg, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    g.add(m); return m;
  }
  function cyl(g, r, len, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    m.rotation.x = Math.PI / 2; m.position.set(x, y, z); g.add(m); return m;
  }
  function hands(g, gripX, gripY, gripZ, foreX, foreY, foreZ) {
    box(g, .075, .075, .095, gripX, gripY - .015, gripZ + .01, mGlove, .2);
    box(g, .07, .06, .1, foreX, foreY - .03, foreZ, mGlove, .15);
    box(g, .062, .062, .24, gripX + .03, gripY - .09, gripZ + .14, mGlove, .55, -.15);
    box(g, .06, .06, .22, foreX - .02, foreY - .1, foreZ + .12, mGlove, .5, .2);
  }
  function buildAK() {
    const g = new THREE.Group();
    box(g, .055, .09, .42, 0, 0, -.1, mMetal);
    cyl(g, .014, .36, 0, .02, -.49, mMetal);
    box(g, .05, .055, .2, 0, .005, -.36, mWood);
    box(g, .045, .075, .22, 0, -.012, .22, mWood);
    box(g, .04, .09, .05, 0, -.085, .05, mPoly, .3);
    const mag = box(g, .04, .17, .09, 0, -.13, -.08, mMetal, .4);
    box(g, .012, .05, .012, 0, .07, -.63, mMetal);
    box(g, .03, .03, .04, 0, .062, -.18, mMetal);
    box(g, .014, .014, .014, 0, .082, -.18, mSight);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .02, -.68); g.add(muzzle);
    hands(g, 0, -.085, .05, 0, .005, -.36);
    return { group: g, muzzle, mag, magY: mag.position.y };
  }
  function buildSMG() {
    const g = new THREE.Group();
    box(g, .05, .08, .34, 0, 0, -.08, mMetal);
    cyl(g, .013, .22, 0, .015, -.36, mMetal);
    box(g, .048, .05, .16, 0, -.005, -.3, mPoly);
    box(g, .04, .06, .18, 0, -.01, .17, mPoly);
    box(g, .038, .085, .05, 0, -.08, .04, mPoly, .25);
    const mag = box(g, .034, .16, .06, 0, -.12, -.06, mMetal, .12);
    box(g, .03, .03, .03, 0, .06, -.28, mMetal);
    box(g, .026, .026, .03, 0, .058, -.02, mMetal);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .015, -.48); g.add(muzzle);
    hands(g, 0, -.08, .04, 0, -.005, -.3);
    return { group: g, muzzle, mag, magY: mag.position.y };
  }
  function buildShotgun() {
    const g = new THREE.Group();
    box(g, .06, .09, .36, 0, 0, -.06, mMetal);
    cyl(g, .018, .5, 0, .025, -.5, mMetal);
    cyl(g, .015, .4, 0, -.02, -.44, mMetal);
    const pump = box(g, .055, .06, .15, 0, -.028, -.42, mWood);
    box(g, .048, .08, .24, 0, -.015, .24, mWood);
    box(g, .042, .085, .05, 0, -.08, .06, mPoly, .3);
    box(g, .012, .04, .012, 0, .075, -.72, mMetal);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .025, -.76); g.add(muzzle);
    hands(g, 0, -.08, .06, 0, -.028, -.42);
    return { group: g, muzzle, pump, pumpZ: pump.position.z };
  }
  function buildPistol() {
    const g = new THREE.Group();
    const slide = box(g, .05, .055, .21, 0, .03, -.05, mMetal);
    box(g, .048, .045, .17, 0, -.005, -.04, mPoly);
    box(g, .046, .11, .06, 0, -.07, .045, mPoly, .22);
    const mag = box(g, .04, .1, .055, 0, -.075, .045, mMetal, .22);
    box(g, .01, .02, .01, 0, .062, -.14, mSight);
    box(g, .026, .018, .02, 0, .06, .03, mMetal);
    cyl(g, .011, .04, 0, .03, -.16, mMetal);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, .03, -.19); g.add(muzzle);
    hands(g, 0, -.07, .045, -.01, -.04, -.06);
    g.scale.setScalar(1.12);
    return { group: g, muzzle, mag, magY: mag.position.y, slide, slideZ: slide.position.z };
  }

  function init(gunScene) {
    gunScene.add(new THREE.HemisphereLight(0x9fb4cc, 0x1a1d22, .95));
    const key = new THREE.DirectionalLight(0xfff2dd, .85); key.position.set(1.5, 2.5, 1); gunScene.add(key);
    const warm = new THREE.PointLight(0xffb066, .35, 6); warm.position.set(-1, .5, -1); gunScene.add(warm);
    models.ak = buildAK(); models.smg = buildSMG(); models.shotgun = buildShotgun(); models.pistol = buildPistol();
    const ft = flashTex();
    for (const id of order) {
      const m = models[id];
      gunScene.add(m.group); m.group.visible = id === current;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      sp.scale.set(.22, .22, 1); sp.position.copy(m.muzzle.position); sp.visible = false;
      m.group.add(sp); m.flash = sp;
    }
    flashSprite = models[current].flash;
  }
  function set(id) {
    models[current].group.visible = false;
    current = id;
    models[current].group.visible = true;
    flashSprite = models[current].flash;
    kick = kickV = swayX = swayY = 0; pumpT = 0; slideK = 0; flashT = 0;
  }
  function fireKick() {
    const d = defs[current];
    kickV += d.recoil * 3.2;
    flashT = .045;
    flashSprite.material.rotation = rand(0, TAU);
    const s = rand(.16, .26) * (current === 'shotgun' ? 1.5 : 1);
    flashSprite.scale.set(s, s, 1);
    if (current === 'shotgun') pumpT = .5;
    if (current === 'pistol') slideK = .035;
  }
  function update(dt, p) {
    const m = models[current], d = defs[current], g = m.group;
    // пружина отдачи
    kickV += (-kick * 130 - kickV * 13) * dt;
    kick += kickV * dt;
    // инерция от обзора
    swayX = damp(swayX, clamp(-p.lookDX * .00045, -.04, .04), 9, dt);
    swayY = damp(swayY, clamp(p.lookDY * .00045, -.035, .035), 9, dt);
    const a = p.ads01, mv = p.moving01 * (1 - a * .75), sp = p.sprint01 * (1 - a);
    const bx = lerp(.24, 0, a), by = lerp(-.22, d.adsY, a), bz = lerp(-.46, -.3, a);
    g.position.set(
      bx + swayX + Math.cos(p.walkT) * .013 * mv,
      by + swayY + Math.abs(Math.sin(p.walkT)) * .019 * mv + Math.sin(p.t * 1.7) * .0035 * (1 - p.moving01) * (1 - a * .6) - p.landDip * .09 - sp * .05,
      bz + kick * .055
    );
    g.rotation.set(
      kick * .11 + swayY * .5 - p.landDip * .06 + sp * .18,
      -.04 * (1 - a) + swayX * .7,
      Math.cos(p.walkT) * .012 * mv + sp * .32
    );
    // перезарядка
    if (p.reloadP >= 0) {
      const s = Math.sin(Math.PI * p.reloadP);
      g.rotation.x -= s * .55; g.position.y -= s * .11;
      if (m.mag) m.mag.position.y = m.magY - Math.sin(Math.PI * clamp(p.reloadP * 1.35, 0, 1)) * .17;
    } else if (m.mag) m.mag.position.y = m.magY;
    // помпа / затвор
    if (m.pump) { pumpT = Math.max(0, pumpT - dt); m.pump.position.z = m.pumpZ + Math.sin(Math.PI * (pumpT / .5)) * .08; }
    if (m.slide) { slideK = damp(slideK, 0, 22, dt); m.slide.position.z = m.slideZ + slideK; }
    // вспышка
    flashT -= dt;
    m.flash.visible = flashT > 0;
  }
  return { defs, order, init, set, fireKick, update, get current() { return current; } };
})();
