/* ===== 07-ui: HUD, меню, миникарта ===== */
const UI = (() => {
  const $ = id => document.getElementById(id);
  const screens = ['loading', 'main', 'loadout', 'settings', 'controls', 'about', 'pause', 'dead'];
  let cb = null, mapRects = [], mapScale = 1, toastT = 0, hmT = 0, ringT = 0, hintT = 0;
  let batt = 87, battT = 0;
  const TIPS = [
    'Совет: стрельба в приседе и с прицеливанием заметно точнее. Хедшоты наносят ×2.2 урона.',
    'Совет: граната выкуривает джаггернаутов из-за укрытий.',
    'Совет: боты слышат ваши выстрелы — меняйте позицию после боя.',
    'Совет: спринт до упора джойстика. Выносливость восстанавливается сама.',
    'Совет: с убитых выпадают боеприпасы и аптечки.',
    'Совет: фонарик (F) помогает в тёмных углах промзоны.'
  ];

  const SVG = {
    ak: '<svg viewBox="0 0 120 42" fill="none" stroke="#8fd8ff" stroke-width="2"><path d="M6 16 L20 14 L20 24 L9 27 Z"/><rect x="20" y="14" width="55" height="9"/><rect x="75" y="16" width="38" height="3"/><rect x="75" y="13" width="18" height="8"/><path d="M40 23 L52 23 L48 37 L38 35 Z"/><rect x="58" y="23" width="6" height="9"/><rect x="64" y="9" width="3" height="5"/><rect x="96" y="12" width="2" height="5"/></svg>',
    smg: '<svg viewBox="0 0 120 42" fill="none" stroke="#8fd8ff" stroke-width="2"><rect x="8" y="14" width="17" height="7"/><rect x="25" y="12" width="50" height="10"/><rect x="75" y="14" width="32" height="3"/><rect x="45" y="22" width="7" height="14" transform="rotate(-8 48 22)"/><rect x="60" y="22" width="6" height="9"/><circle cx="70" cy="9" r="3"/></svg>',
    shotgun: '<svg viewBox="0 0 120 42" fill="none" stroke="#8fd8ff" stroke-width="2"><path d="M5 13 L20 15 L20 25 L7 28 Z"/><rect x="20" y="12" width="26" height="11"/><rect x="46" y="14" width="69" height="4"/><rect x="46" y="19" width="60" height="3"/><rect x="55" y="18" width="16" height="8"/><rect x="26" y="23" width="6" height="9"/></svg>',
    pistol: '<svg viewBox="0 0 120 42" fill="none" stroke="#8fd8ff" stroke-width="2"><rect x="30" y="10" width="56" height="9"/><rect x="32" y="19" width="42" height="6"/><path d="M36 25 L54 25 L50 39 L34 39 Z"/><path d="M56 25 Q60 31 66 27"/><rect x="82" y="7" width="2" height="3"/><rect x="34" y="7" width="4" height="3"/></svg>'
  };
  function buildCards() {
    const grid = $('weapon-grid');
    grid.innerHTML = '';
    for (const id of WEAPONS.order) {
      const d = WEAPONS.defs[id];
      const el = document.createElement('button');
      el.className = 'wcard' + (S.weapon === id ? ' sel' : '');
      el.dataset.w = id;
      el.innerHTML = SVG[id] + '<div class="wname">' + d.name + '</div><div class="wtype">' + d.type + ' • ' + d.cal + '</div>' +
        [['УРОН', d.stats.dmg], ['ТЕМП', d.stats.rate], ['ТОЧНОСТЬ', d.stats.acc], ['МАГАЗИН', d.stats.mag]]
          .map(([l, v]) => '<div class="wstat"><b>' + l + '</b><div class="tr"><div class="fl" style="width:' + Math.round(v * 100) + '%"></div></div></div>').join('');
      el.addEventListener('click', () => {
        AUDIO.click(); S.weapon = id; saveS();
        grid.querySelectorAll('.wcard').forEach(c => c.classList.toggle('sel', c.dataset.w === id));
      });
      grid.appendChild(el);
    }
  }
  function segInit(id, key, apply) {
    const seg = $(id);
    seg.querySelectorAll('.seg-btn').forEach(b => {
      const val = b.dataset.q || b.dataset.d;
      b.classList.toggle('active', S[key] === val);
      b.addEventListener('click', () => {
        AUDIO.click(); S[key] = val; saveS();
        seg.querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
        apply && apply(val);
      });
    });
  }
  function slider(id, key, fmt) {
    const inp = $(id), val = $('v-' + id.slice(4));
    inp.value = S[key];
    val.textContent = fmt(S[key]);
    inp.addEventListener('input', () => {
      S[key] = parseFloat(inp.value); saveS();
      val.textContent = fmt(S[key]);
      cb.applySetting(key);
    });
  }
  function toggle(id, key) {
    const inp = $(id);
    inp.checked = S[key];
    inp.addEventListener('change', () => {
      S[key] = inp.checked; saveS();
      cb.applySetting(key);
    });
  }
  function init(callbacks) {
    cb = callbacks;
    buildCards();
    segInit('seg-diff', 'difficulty');
    segInit('seg-quality', 'quality', () => cb.applySetting('quality'));
    slider('set-sens', 'sens', v => v.toFixed(2));
    slider('set-fov', 'fov', v => Math.round(v));
    slider('set-vol-master', 'volMaster', v => Math.round(v * 100) + '%');
    slider('set-vol-sfx', 'volSfx', v => Math.round(v * 100) + '%');
    slider('set-vol-amb', 'volAmb', v => Math.round(v * 100) + '%');
    toggle('t-fisheye', 'fisheye'); toggle('t-grain', 'grain'); toggle('t-shake', 'shake');
    toggle('t-vibrate', 'vibrate'); toggle('t-minimap', 'minimap'); toggle('t-autofire', 'autofire');
    toggle('t-inverty', 'invertY'); toggle('t-touch', 'touch');
    const wire = (id, fn) => $(id).addEventListener('click', () => { AUDIO.init(); AUDIO.click(); fn(); });
    wire('m-play', () => cb.play());
    wire('m-settings', () => cb.openSettings('main'));
    wire('m-controls', () => show('controls'));
    wire('m-about', () => show('about'));
    wire('lo-back', () => show('main'));
    wire('lo-start', () => cb.start());
    wire('set-back', () => cb.settingsBack());
    wire('ctrl-back', () => show('main'));
    wire('about-back', () => show('main'));
    wire('p-resume', () => cb.pauseResume());
    wire('p-settings', () => cb.openSettings('pause'));
    wire('p-restart', () => cb.pauseRestart());
    wire('p-menu', () => cb.pauseMenu());
    wire('d-restart', () => cb.deadRestart());
    wire('d-menu', () => cb.deadMenu());
    document.querySelectorAll('.mbtn,.seg-btn,.wcard').forEach(el => el.addEventListener('mouseenter', () => AUDIO.hover()));
    $('load-tip').textContent = pick(TIPS);
    setInterval(() => {
      if ($('hud').classList.contains('hidden')) return;
      const d = new Date(), p = n => String(n).padStart(2, '0');
      $('osd-time').textContent = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
      battT++; if (battT % 90 === 0 && batt > 12) batt--;
      const bars = batt > 70 ? '▮▮▮▯' : batt > 40 ? '▮▮▯▯' : '▮▯▯▯';
      $('osd-batt').textContent = bars + ' ' + batt + '%';
    }, 1000);
  }
  function show(name) {
    for (const s of screens) $('screen-' + s).classList.toggle('hidden', s !== name);
    $('menu-root').style.display = name ? '' : 'none';
  }
  function initMinimap(W) {
    mapScale = 140 / 130;
    mapRects = W.obstacles.filter(o => o.max.y > .5).map(o => [o.min.x * mapScale, o.min.z * mapScale, (o.max.x - o.min.x) * mapScale, (o.max.z - o.min.z) * mapScale]);
  }
  function drawMinimap(px, pz, yaw, bots, pickups) {
    const c = $('minimap'); if (c.classList.contains('hidden')) return;
    const g = c.getContext('2d'), s = mapScale;
    g.clearRect(0, 0, 140, 140);
    g.save();
    g.translate(70, 70); g.rotate(yaw); g.translate(-px * s, -pz * s);
    g.fillStyle = 'rgba(143,216,255,.22)';
    for (const r of mapRects) g.fillRect(r[0], r[1], r[2], r[3]);
    g.fillStyle = '#4ade80';
    for (const p of pickups) g.fillRect(p.x * s - 2, p.z * s - 2, 4, 4);
    g.fillStyle = '#ff3b30';
    for (const b of bots) { g.beginPath(); g.arc(b.group.position.x * s, b.group.position.z * s, 3, 0, TAU); g.fill(); }
    g.restore();
    g.fillStyle = '#ffd166';
    g.beginPath(); g.moveTo(70, 63); g.lineTo(75, 75); g.lineTo(65, 75); g.closePath(); g.fill();
  }
  const api = {
    init, show, initMinimap, drawMinimap,
    loading(pct, step) { $('load-bar').style.width = pct + '%'; if (step) $('load-step').textContent = step; },
    setHud(on) { $('hud').classList.toggle('hidden', !on); },
    setTouch(on) { $('touch-ui').classList.toggle('hidden', !on); document.body.classList.toggle('touch', on); },
    setPlayingBody(on) { document.body.classList.toggle('playing', on); },
    setNoPost(on) { document.body.classList.toggle('no-post', on); },
    ammo(mag, res, cap) {
      $('ammo-mag').textContent = mag; $('ammo-res').textContent = res;
      $('ammo').classList.toggle('low', mag <= Math.ceil(cap * .2));
    },
    weapon(name, mode, cal) { $('weapon-name').textContent = name; $('fire-mode').textContent = mode + ' • ' + cal; },
    hp(hp, armor, stam) {
      $('hp-bar').style.width = clamp(hp, 0, 100) + '%';
      $('hp-num').textContent = Math.ceil(hp);
      $('hp-bar').classList.toggle('low', hp < 30);
      $('armor-bar').style.width = clamp(armor * 2, 0, 100) + '%';
      $('armor-num').textContent = Math.ceil(armor);
      $('stam-bar').style.width = clamp(stam, 0, 100) + '%';
      $('lowhp-vignette').classList.toggle('on', hp < 30 && hp > 0);
    },
    wave(n, left) { $('wave-num').textContent = n; $('wave-left').textContent = left; },
    score(v) { $('score-val').textContent = v; },
    nades(n) { $('nade-count').textContent = n; },
    flash(on) { const el = $('flash-state'); el.textContent = on ? 'ФОНАРЬ ВКЛ' : 'ФОНАРЬ ВЫКЛ'; el.classList.toggle('on', on); },
    crosshair(spreadPx, ads) { $('crosshair').style.setProperty('--sp', spreadPx.toFixed(1) + 'px'); $('crosshair').classList.toggle('ads', ads); },
    hitmarker(kind) {
      const el = $('hitmarker');
      el.className = 'show' + (kind === 'kill' ? ' kill' : kind === 'hs' ? ' hs' : '');
      clearTimeout(hmT);
      hmT = setTimeout(() => el.className = '', kind === 'hit' ? 90 : 170);
    },
    killfeed(text, cls) {
      const kf = $('killfeed'), el = document.createElement('div');
      if (cls) el.className = cls;
      el.textContent = text;
      kf.appendChild(el);
      while (kf.children.length > 5) kf.removeChild(kf.firstChild);
      setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 600); }, 3600);
    },
    banner(title, sub, red) {
      const b = $('banner');
      $('banner-title').textContent = title; $('banner-sub').textContent = sub || '';
      b.classList.toggle('red', !!red);
      b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    },
    toast(text, dur = 2.2) {
      const t = $('toast'); t.textContent = text; t.style.opacity = '1';
      clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = '0', dur * 1000);
    },
    dmgRing(rotDeg) {
      const r = $('dmg-ring');
      r.style.transform = 'rotate(' + rotDeg.toFixed(1) + 'deg)';
      r.style.opacity = '1';
      clearTimeout(ringT); ringT = setTimeout(() => r.style.opacity = '0', 450);
    },
    damageCss(v) { $('dmg-vignette').style.opacity = clamp(v, 0, 1) * .85; },
    hint(text, dur = 12) {
      const h = $('hint-bar'); h.textContent = text; h.style.opacity = '1';
      clearTimeout(hintT); hintT = setTimeout(() => h.style.opacity = '0', dur * 1000);
    },
    minimapVisible(on) { $('minimap').classList.toggle('hidden', !on); },
    bestChip(v) { $('best-chip').textContent = 'РЕКОРД: ' + v; },
    stats(st, best, isRecord) {
      $('st-score').textContent = st.score; $('st-best').textContent = best;
      $('st-wave').textContent = st.wave; $('st-kills').textContent = st.kills;
      $('st-hs').textContent = st.hs;
      $('st-acc').textContent = (st.shots ? Math.round(st.hits / st.shots * 100) : 0) + '%';
      const m = Math.floor(st.time / 60), sec = Math.floor(st.time % 60);
      $('st-time').textContent = m + ':' + String(sec).padStart(2, '0');
      $('d-record').classList.toggle('on', isRecord);
    }
  };
  return api;
})();
