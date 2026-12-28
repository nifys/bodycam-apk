/* ===== 06-input: клавиатура, мышь, pointer lock, сенсор ===== */
const INPUT = (() => {
  const st = {
    mx: 0, mz: 0, sprint: false, fire: false, firePressed: 0, ads: false, crouch: false,
    lookDX: 0, lookDY: 0,
    jumpQ: 0, reloadQ: 0, nadeQ: 0, flashQ: 0, pauseQ: 0, mapQ: 0, switchQ: 0, switchIdx: -1
  };
  const keys = {};
  let canvas, playing = false, locked = false, fallback = false, hadLock = false;
  let gestureCb = null, gestured = false;
  let joyId = -1, lookId = -1, joyCX = 0, joyCY = 0, lookLX = 0, lookLY = 0;
  let lockTimer = 0;

  function gesture() { if (!gestured) { gestured = true; gestureCb && gestureCb(); } else gestureCb && gestureCb(); }

  function tryLock() {
    if (S.touch || locked || fallback) return;
    try {
      const p = canvas.requestPointerLock && canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { fallback = true; });
      clearTimeout(lockTimer);
      lockTimer = setTimeout(() => { if (!locked && playing) fallback = true; }, 600);
    } catch (e) { fallback = true; }
  }
  function attach(cv, onGesture) {
    canvas = cv; gestureCb = onGesture;
    window.addEventListener('keydown', e => {
      if (e.repeat) { if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); return; }
      gesture();
      keys[e.code] = true;
      if (!playing) return;
      switch (e.code) {
        case 'Space': st.jumpQ++; e.preventDefault(); break;
        case 'KeyR': st.reloadQ++; break;
        case 'KeyC': st.crouch = !st.crouch; e.preventDefault(); break;
        case 'KeyG': st.nadeQ++; break;
        case 'KeyF': st.flashQ++; break;
        case 'KeyM': st.mapQ++; break;
        case 'Escape': st.pauseQ++; break;
        case 'Digit1': st.switchIdx = 0; break;
        case 'Digit2': st.switchIdx = 1; break;
        case 'Digit3': st.switchIdx = 2; break;
        case 'Digit4': st.switchIdx = 3; break;
      }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; st.fire = false; });
    document.addEventListener('pointerlockchange', () => {
      locked = document.pointerLockElement === canvas;
      document.body.classList.toggle('locked', locked);
      if (locked) { hadLock = true; fallback = false; }
      else if (playing && hadLock && !S.touch) st.pauseQ++;
    });
    document.addEventListener('pointerlockerror', () => { fallback = true; });
    window.addEventListener('mousemove', e => {
      if (!playing || S.touch) return;
      if (locked || fallback) {
        st.lookDX += e.movementX || 0;
        st.lookDY += e.movementY || 0;
      }
    });
    canvas.addEventListener('mousedown', e => {
      gesture();
      if (!playing) return;
      if (!locked && !fallback) tryLock();
      if (e.button === 0) { st.fire = true; st.firePressed++; }
      if (e.button === 2) st.ads = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) st.fire = false;
      if (e.button === 2) st.ads = false;
    });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('wheel', e => { if (playing) st.switchQ += e.deltaY > 0 ? 1 : -1; }, { passive: true });
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', e => e.preventDefault());

    /* --- сенсор --- */
    const joyZone = document.getElementById('joy-zone');
    const joyBase = document.getElementById('joy-base');
    const joyKnob = document.getElementById('joy-knob');
    const lookZone = document.getElementById('look-zone');
    joyZone.addEventListener('pointerdown', e => {
      gesture(); e.preventDefault();
      if (joyId !== -1) return;
      joyId = e.pointerId;
      joyZone.setPointerCapture(e.pointerId);
      const r = joyZone.getBoundingClientRect();
      joyCX = e.clientX; joyCY = e.clientY;
      joyBase.style.display = 'block';
      joyBase.style.left = (e.clientX - r.left - 58) + 'px';
      joyBase.style.top = (e.clientY - r.top - 58) + 'px';
      joyKnob.style.left = '32px'; joyKnob.style.top = '32px';
    });
    joyZone.addEventListener('pointermove', e => {
      if (e.pointerId !== joyId) return;
      let dx = e.clientX - joyCX, dy = e.clientY - joyCY;
      const d = Math.hypot(dx, dy), max = 56;
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      joyKnob.style.left = (32 + dx) + 'px'; joyKnob.style.top = (32 + dy) + 'px';
      st.mx = dx / max; st.mz = dy / max;
    });
    const joyEnd = e => {
      if (e.pointerId !== joyId) return;
      joyId = -1; st.mx = st.mz = 0; joyBase.style.display = 'none';
    };
    joyZone.addEventListener('pointerup', joyEnd); joyZone.addEventListener('pointercancel', joyEnd);
    lookZone.addEventListener('pointerdown', e => {
      gesture(); e.preventDefault();
      if (lookId !== -1) return;
      lookId = e.pointerId; lookLX = e.clientX; lookLY = e.clientY;
      lookZone.setPointerCapture(e.pointerId);
    });
    lookZone.addEventListener('pointermove', e => {
      if (e.pointerId !== lookId) return;
      st.lookDX += (e.clientX - lookLX) * 1.7;
      st.lookDY += (e.clientY - lookLY) * 1.7;
      lookLX = e.clientX; lookLY = e.clientY;
    });
    const lookEnd = e => { if (e.pointerId === lookId) lookId = -1; };
    lookZone.addEventListener('pointerup', lookEnd); lookZone.addEventListener('pointercancel', lookEnd);

    function btn(id, down, up) {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', e => { gesture(); e.preventDefault(); e.stopPropagation(); down(el); });
      const u = e => { e.preventDefault(); up && up(el); };
      el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
      el.addEventListener('pointerleave', u);
    }
    btn('btn-fire', () => { st.fire = true; st.firePressed++; }, () => { st.fire = false; });
    btn('btn-ads', el => { st.ads = !st.ads; el.classList.toggle('active', st.ads); });
    btn('btn-crouch', el => { st.crouch = !st.crouch; el.classList.toggle('active', st.crouch); });
    btn('btn-reload', () => st.reloadQ++);
    btn('btn-jump', () => st.jumpQ++);
    btn('btn-nade', () => st.nadeQ++);
    btn('btn-weap', () => st.switchQ++);
    btn('btn-flash', () => st.flashQ++);
    btn('btn-pause', () => st.pauseQ++);
  }
  function frame() {
    if (!S.touch) {
      st.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      st.mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      st.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
    } else {
      st.sprint = Math.hypot(st.mx, st.mz) > .93;
    }
    return st;
  }
  function endFrame() {
    st.lookDX = st.lookDY = 0; st.firePressed = 0;
    st.jumpQ = st.reloadQ = st.nadeQ = st.flashQ = st.pauseQ = st.mapQ = st.switchQ = 0;
    st.switchIdx = -1;
  }
  function setPlaying(on) {
    playing = on;
    if (on && !S.touch) tryLock();
    if (!on && locked) { try { document.exitPointerLock(); } catch (e) {} }
    if (!on) { st.fire = false; st.ads = false; st.mx = st.mz = 0; joyId = lookId = -1; }
  }
  function syncButtons() {
    document.getElementById('btn-ads').classList.toggle('active', st.ads);
    document.getElementById('btn-crouch').classList.toggle('active', st.crouch);
  }
  return { attach, frame, endFrame, setPlaying, syncButtons, st, get fallback() { return fallback; } };
})();
