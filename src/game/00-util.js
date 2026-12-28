/* ===== 00-util: математика, настройки, хранилище, коллизии ===== */
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches);

const storage = {
  get(k, d) { try { const v = localStorage.getItem('bc_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bc_' + k, JSON.stringify(v)); } catch (e) {} }
};

const S = Object.assign({
  sens: 1, fov: 95, volMaster: .8, volSfx: .9, volAmb: .6,
  quality: 'auto', fisheye: true, grain: true, shake: true, vibrate: true,
  minimap: true, autofire: false, invertY: false, touch: isTouchDevice,
  difficulty: 'norm', weapon: 'ak'
}, storage.get('settings', {}));
if (!('ontouchstart' in window) && navigator.maxTouchPoints === 0) S.touch = false;
const saveS = () => storage.set('settings', S);

function vibrate(p) { if (S.vibrate) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} } }

const _tv1 = new THREE.Vector3(), _tv2 = new THREE.Vector3(), _tv3 = new THREE.Vector3(),
      _tv4 = new THREE.Vector3(), _tv5 = new THREE.Vector3(), _tv6 = new THREE.Vector3();

/* Круг (позиция feet) против AABB-препятствий. Мутирует p.x/p.z. */
function collideCircle(p, r, obs, feetY, allowStep) {
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (allowStep && o.step && o.max.y <= feetY + .5) continue;
    if (o.min.y > feetY + 1.7 || o.max.y < feetY + .06) continue;
    const cx = clamp(p.x, o.min.x, o.max.x), cz = clamp(p.z, o.min.z, o.max.z);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else {
        const pl = p.x - o.min.x, pr = o.max.x - p.x, pt = p.z - o.min.z, pb = o.max.z - p.z;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pl) p.x = o.min.x - r; else if (m === pr) p.x = o.max.x + r;
        else if (m === pt) p.z = o.min.z - r; else p.z = o.max.z + r;
      }
    }
  }
}
function groundHeight(x, z, obs, feetY) {
  let g = 0;
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (!o.step || o.max.y > feetY + .55) continue;
    if (x > o.min.x - .18 && x < o.max.x + .18 && z > o.min.z - .18 && z < o.max.z + .18) g = Math.max(g, o.max.y);
  }
  return g;
}
function pointFree(x, z, obs, r) {
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (o.max.y < .4) continue;
    const cx = clamp(x, o.min.x, o.max.x), cz = clamp(z, o.min.z, o.max.z);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return false;
  }
  return true;
}
function fatal(msg) {
  const el = document.getElementById('fatal');
  el.textContent = '⚠ ОШИБКА\n\n' + msg + '\n\nПерезагрузите страницу.';
  el.classList.remove('hidden');
}
