'use strict';
/* ===== core: stage, assets, DOM helpers, input bus, scene manager ===== */
const $ = id => document.getElementById(id);
const stage = $('stage');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function fit() { const s = Math.min(innerWidth / 2000, innerHeight / 1125); stage.style.transform = `translate(-50%,-50%) scale(${s})`; stage.dataset.s = s; }
addEventListener('resize', fit); fit();
function toStage(cx, cy) { const r = stage.getBoundingClientRect(); const s = r.width / 2000; return { x: (cx - r.left) / s, y: (cy - r.top) / s }; }

/* ---------- element helper ---------- */
function el(tag, cls, parent, html, style) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
  if (style) Object.assign(e.style, style); if (parent) parent.appendChild(e); return e;
}
const px = n => n + 'px';
function place(e, x, y, w, h) { const s = e.style; if (x != null) s.left = px(x); if (y != null) s.top = px(y); if (w != null) s.width = px(w); if (h != null) s.height = px(h); return e; }

/* ---------- backgrounds (cross-fading pair) ---------- */
const BGS = ['title', 'title_bg', 'count', 'man1', 'man2', 'man3', 'man4', 'man5', 'conn_pop', 'conn_none', 'conn_L', 'conn_R', 'conn_both', 'cal_base', 'cal_L_right', 'cal_L_up', 'cal_L_aim', 'cal_L_center',
  'cal_R_right', 'cal_R_up', 'cal_R_aim', 'fr_closed', 'serve_bg', 'conn_plate', 'cal_plate', 'cs3_bg', 'ov/intro', 'ov/how', 'ov/dial', 'ov/card_bg', 'ov/ind_intro', 'ov/ind_how', 'ov/ind_play', 'ov/ind_scan_bg', 'ov/how_ind', 'ov/how_oven', 'rk/bg', 'fr_knock0', 'fr_knock1', 'fr_knock', 'fr_pull', 'fr_pick', 'fr_open', 'ins_chop', 'ins_insert', 'ins_season', 'ins_induction', 'ins_oven',
  'chop', 'insert', 'season', 'induction', 'oven', 'scan_ind', 'scan_ovn', 'serve_closed', 'serve_open', 'result', 'menu_bg', 'menu_pop'];
const SPR = ['chick_knife', 'chick_fish', 'pot', 'ing_zucchini', 'ing_tofu', 'ing_pork', 'ing_mackerel', 'ing_lettuce', 'ing_paprika', 'dish_gd', 'dish_jy', 'badge'];
const preload = [];
['board', 'noteR', 'noteL', 'rapid'].forEach(n => { const i = new Image(); i.src = `assets/ui/ch/${n}.png`; });
BGS.forEach(n => { const i = new Image(); i.src = `assets/ui/${n}.jpg?v=${window.__v}`; preload.push(i); if (i.decode) i.decode().catch(() => { }); });
SPR.forEach(n => { const i = new Image(); i.src = `assets/sprites/${n}.png`; preload.push(i); });
let bgFront = $('bg1'), bgBack = $('bg2'), curBg = 'conn_none';
function setBg(name, opt = {}) {
  if (!name) return;
  if (name === curBg && !opt.force) return;
  curBg = name;
  const nb = bgBack, ob = bgFront;
  clearTimeout(setBg.t);
  nb.style.transition = opt.instant ? 'none' : '';
  nb.style.transform = ''; nb.style.zIndex = 2; ob.style.zIndex = 1;
  nb.style.backgroundImage = `url(assets/ui/${name}.jpg?v=${window.__v})`;
  nb.classList.toggle('zoom', !!opt.zoom);
  nb.classList.add('on');                              // new frame fades in on top of the old one (no dip to black)
  const hideOld = () => { ob.classList.remove('on'); };
  if (opt.instant) { void nb.offsetWidth; hideOld(); nb.style.transition = ''; } else setBg.t = setTimeout(hideOld, 380);
  [bgFront, bgBack] = [nb, ob];
}
function bgZoomIn(s = 1.06, ms = 900) { bgFront.style.transition = `transform ${ms}ms cubic-bezier(.2,.7,.2,1)`; bgFront.style.transform = `scale(${s})`; }
function bgReset() { bgFront.style.transition = 'none'; bgFront.style.transform = ''; }
function setDim(v) { $('dim').style.opacity = v; }
function sprite(name) { return `assets/sprites/${name}.png`; }

/* ---------- layer helpers ---------- */
const L = { scene: $('scene'), hud: $('hud'), popup: $('popup'), cur: $('cursors') };
function clearLayer(...names) { names.forEach(n => { L[n].innerHTML = ''; }); }
function toast(msg, ms = 2200) {
  const t = el('div', 'toast', stage, msg); setTimeout(() => t.remove(), ms);
}
function banner(text, w) {
  const b = el('div', 'banner', L.hud); const d = el('div', '', b, text); if (w) b.style.width = px(w); return b;
}
/* pink score board (character head · player name · score · combo). hud.b = score element, hud.c = combo element */
function hudBoard(p = 0, parent = L.hud) {
  const ch = G.char(p), d = el('div', 'hudb' + (p ? ' p2' : ''), parent);
  d.innerHTML = `<svg viewBox="0 0 460 150" width="460" height="150"><polygon points="80,23 450,23 430,105 80,105" fill="${p ? '#2F7BFF' : '#E80062'}" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><polygon points="296,101 432,99 420,137 285,137" fill="#FFE820" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></svg><img class="hd" src="assets/ui/heads/${ch.id}.png?v=${window.__v}"><span class="nm">P${p + 1} ${ch.name}</span><b>0</b><i>×0 COMBO</i>`;
  d.b = d.querySelector('b'); d.c = d.querySelector('i'); return d;
}
function hudSync(h, p) { const s = G.P[p]; h.b.textContent = fmt(s.score); h.c.textContent = `×${s.combo} COMBO`; }
function ribbon(text) { const r = el('div', 'ribbon', L.hud); el('div', '', r, `<span>${text}</span>`); return r; }
function josa(word, withBatchim, without) { const ch = word.charCodeAt(word.length - 1) - 0xAC00; if (ch < 0 || ch > 11171) return without; return ch % 28 ? withBatchim : without; }
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

/* ---------- instruction popup (CSS version) ---------- */
function popup({ text, pill, art, sprite: spr, a = true }) {
  const p = el('div', 'pop' + (pill ? ' pill' : ''), L.popup);
  el('div', 'tab', p, 'Instruction');
  el('div', 'txt', p, text);
  if (spr) { const i = el('img', 'sprite', p); i.src = sprite(spr); }
  return p;
}
function fullImg(name) { const d = el('div', 'fullimg', L.popup); d.style.backgroundImage = `url(assets/ui/${name}.jpg?v=${window.__v})`; return d; }

/* ---------- footer hints for keyboard users ---------- */
function setKeys(html) { const h = $('hintkeys'); if (!html) { h.hidden = true; return; } h.hidden = false; h.innerHTML = html; }

/* ===================== input bus ===================== */
const P = new JC.Pads();
const Bus = { subs: [], idle: 0, last: performance.now() };
function busOn(fn) { Bus.subs.push(fn); return () => { const i = Bus.subs.indexOf(fn); if (i >= 0) Bus.subs.splice(i, 1); }; }
function busEmit(e) { Bus.last = performance.now(); Bus.subs.slice().forEach(f => { try { f(e); } catch (err) { console.error(err); } }); }
const hooked = new WeakSet();
function hook(h) {
  if (hooked.has(h)) return; hooked.add(h);
  h.on('down', b => busEmit({ type: 'down', hand: h, btn: b }));
  h.on('up', b => busEmit({ type: 'up', hand: h, btn: b }));
  ['swing', 'tap', 'stroke'].forEach(t => h.on(t, d => busEmit({ type: t, hand: h, data: d })));
  h.on('recenter', () => busEmit({ type: 'recenter', hand: h }));
}
P.on('hand', hook);
P.on('lost', h => { busEmit({ type: 'lost', hand: h }); });
P.on('back', h => { busEmit({ type: 'back', hand: h }); });

// "navigation" events (menus): stick / d-pad / arrow keys -> {dir:-1|1}
const Nav = { cool: 0, held: 0 };
function pollNav(dt, cb) {
  let sx = 0;
  P.hands.forEach(h => { if (!h.connected) return; if (Math.abs(h.stick.x) > .55) sx = Math.sign(h.stick.x); if (h.btn.left) sx = -1; if (h.btn.right) sx = 1; });
  Nav.cool -= dt;
  if (sx !== 0) { if (Nav.held !== sx || Nav.cool <= 0) { cb(sx); Nav.cool = Nav.held === sx ? .22 : .38; Nav.held = sx; } } else { Nav.held = 0; Nav.cool = 0; }
}
const CONFIRM = ['A', 'plus'], BACK = ['B', 'minus'];
function isConfirm(e) { return e.type === 'down' && (e.btn === 'A' || e.btn === 'X' && false); }
function isBack(e) { return e.type === 'down' && e.btn === 'B'; }
function isAnyBtn(e) { return e.type === 'down'; }
function isBackBtn(e) { return e.type === 'down' && (e.btn === 'ZL' || e.btn === 'ZR' || e.btn === 'L' || e.btn === 'R'); }

/* ===================== cursors (pointer hands) ===================== */
const Cur = { els: new Map() };
function showCursors(hands, opts = {}) {
  hideCursors();
  hands.forEach(h => {
    if (!h) return;
    const c = mkImg(h.player < 0 ? 0 : h.player, h.side, L.cur, .42); c.style.zIndex = 60;       // the player's own character-shaped marker
    Cur.els.set(h, c);
  });
}
function hideCursors() { Cur.els.forEach(c => c.remove()); Cur.els.clear(); }
function updateCursors() { Cur.els.forEach((c, h) => { c.style.left = px(h.pointer.x); c.style.top = px(h.pointer.y); }); }

/* ===================== scene manager ===================== */
const Scene = { cur: null, name: '', token: 0 };
function go(name, params) { if (typeof Wipe !== "undefined" && Wipe.maybe(name, params, goNow)) return; goNow(name, params); }
function goNow(name, params) {
  const next = SCENES[name]; if (!next) throw new Error('no scene ' + name);
  if (Scene.cur && Scene.cur.exit) { try { Scene.cur.exit(); } catch (e) { console.error(e); } }
  Scene.token++;
  musicStopIfNeeded(name);
  clearLayer('scene', 'hud', 'popup'); hideCursors(); setKeys(''); setDim(0); bgReset();
  stage.querySelectorAll('.toast').forEach(t => t.remove());
  Scene.name = name; Scene.cur = next; Scene.t = 0;
  next.enter && next.enter(params || {});
}
function musicStopIfNeeded(name) { /* BGM is continuous: make sure something is always playing */ try { if (ac && !M.timer) musicPlay('menu', 108, now() + .1); } catch (e) { } }
const SCENES = {};
function sceneAlive(tok) { return tok === Scene.token; }

let lastT = performance.now();
function frame() {
  const t = performance.now(), dt = Math.min(.1, (t - lastT) / 1000); lastT = t;
  Scene.t += dt;
  if (Scene.cur && Scene.cur.update) { try { Scene.cur.update(dt); } catch (e) { console.error(e); } }
  updateCursors(); Particles.update(dt);
  requestAnimationFrame(frame);
}

/* ===================== particles / confetti on the fx canvas ===================== */
const Particles = {
  cv: $('fx'), list: [],
  confetti(x, y, n = 60, spread = 1) {
    const cols = ['#FF4F99', '#FFD34A', '#4E8EF7', '#3FD16B', '#FF7A3D', '#fff'];
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 300 + Math.random() * 900 * spread; this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 500, g: 1400, r: 8 + Math.random() * 12, c: cols[i % cols.length], life: 1.8 + Math.random() * 1.2, t: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 14 }); }
  },
  burst(x, y, color = '#FFE24A', n = 14) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 200 + Math.random() * 500; this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 400, r: 6 + Math.random() * 8, c: color, life: .5 + Math.random() * .4, t: 0, rot: 0, vr: 0, round: true }); }
  },
  chips(x, y, color, n = 10) { for (let i = 0; i < n; i++) { const a = -Math.PI * (.15 + Math.random() * .7), s = 400 + Math.random() * 700; this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 2200, r: 7 + Math.random() * 9, c: color, life: .7, t: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 20 }); } },
  update(dt) {
    const c = this.cv.getContext('2d'); c.clearRect(0, 0, 2000, 1125);
    this.list = this.list.filter(p => (p.t += dt) < p.life);
    for (const p of this.list) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      c.globalAlpha = clamp(1 - p.t / p.life + .2, 0, 1); c.fillStyle = p.c;
      if (p.round) { c.beginPath(); c.arc(p.x, p.y, p.r * (1 - p.t / p.life), 0, 6.3); c.fill(); }
      else { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r, -p.r * .5, p.r * 2, p.r); c.restore(); }
    }
    c.globalAlpha = 1;
  },
};

/* ===================== game data ===================== */
const ING = {
  pork: { n: '돼지고기', box: [640, 612, 985, 768] }, paprika: { n: '파프리카', box: [1052, 822, 1318, 972] }, lettuce: { n: '양상추', box: [668, 798, 940, 968] },
  tofu: { n: '두부', box: [1008, 398, 1332, 545] }, zucchini: { n: '애호박', box: [662, 382, 948, 532] }, mackerel: { n: '고등어', box: [1012, 604, 1262, 768] }, lemon: { n: '레몬', box: [1212, 646, 1350, 750] },
};
const MENUS = [
  { id: 'jy', name: '제육볶음', bpm: 116, diff: 2, dev: 'induction', devName: '인덕션', desc: 'LG 인덕션이 불맛을 대신 내드려요!', need: ['pork', 'paprika', 'lettuce'], float: 'pork', dish: 'dish_jy', chef: '시장통 불맛집 레시피',
    ai: { heat: '센 불', temp: '230℃', time: '10분', mats: '돼지고기 · 양파 · 대파 · 양념장', amount: '2인분', goal: '고기가 딱 야들야들하게 익을 때까지', lv: 2, recog: '제육볶음' },
    card: { title: '제육볶음', mats: '돼지고기 · 양파 · 대파 · 양념장', scan: '고기 익힘 확인 중', tex: '야들야들한 고기', heat: '9단', time: '7분', mode: '센 불로 빠르게 볶기', lv: 5 },
    ins: [['돼지고기', 'R'], ['양념장', 'L'], ['파프리카', 'R'], ['양상추', 'L'], ['돼지고기', 'R'], ['양념장', 'L']], season: { n: '후추', k: 6 }, chopNames: ['파프리카', '양상추'] },
  { id: 'dj', name: '된장찌개', bpm: 124, diff: 3, dev: 'induction', devName: '인덕션', desc: 'LG 인덕션이 보글보글 끓여드려요!', need: ['tofu', 'zucchini', 'paprika'], float: 'tofu', dish: 'pot', chef: '경동골목 할매집 레시피',
    ai: { heat: '중불', temp: '98℃', time: '23분', mats: '두부 · 애호박 · 파프리카 · 된장', amount: '2인분', goal: '국물이 자작하게 끓을 때까지', lv: 3, recog: '된장찌개' },
    card: { title: '된장찌개', mats: '된장 · 두부 · 애호박 · 양파 · 청양고추', scan: '두부 익힘 확인 중', tex: '말랑한 두부', heat: '7단', time: '12분', mode: '끓으면 약불 유지', lv: 7 },
    ins: [['애호박', 'R'], ['두부', 'L'], ['파프리카', 'R'], ['두부', 'L'], ['애호박', 'R'], ['된장', 'L']], season: { n: '굵은소금', k: 6 }, chopNames: ['애호박', '두부'] },
  { id: 'gd', name: '고등어 구이', bpm: 104, diff: 1, dev: 'oven', devName: '광파오븐', desc: 'LG 광파오븐이 스마트하게 조리해드려요!', need: ['mackerel', 'lemon'], float: 'mackerel', dish: 'dish_gd', chef: '골목 생선구이집 레시피',
    ai: { heat: '센 불', temp: '220℃', time: '20분', mats: '고등어 · 레몬 · 허브 · 양념', amount: '2인분', goal: '껍질이 바삭바삭하게 익을 때까지', lv: 1, recog: '고등어구이' },
    ins: [['고등어', 'R'], ['양념장', 'L'], ['레몬', 'R'], ['허브', 'L'], ['고등어', 'R']], season: { n: '굵은소금', k: 6 }, chopNames: ['고등어 칼집'] },
];

/* ===================== game state ===================== */
/* playable characters (rigged GLB in assets/models, portrait PNG in assets/sprites). The GLBs have no animation clips: see js/chars3d.js */
const CHARS = [
  { id: 'chick', name: '탭탭', kind: '병아리', desc: '작고 동글동글하지만, 프라이팬 하나로 요리계를 평정하는 병아리 셰프', sprite: 'char_chick', glb: 'assets/models/chick.glb' },
  { id: 'rabbit', name: '바운시', kind: '토끼', desc: '통통 튀는 긴 귀만큼이나 리듬감 넘치는 핑크빛 댄싱 토끼', sprite: 'char_rabbit', glb: 'assets/models/rabbit.glb' },
  { id: 'cat', name: '그루브', kind: '고양이', desc: '헤드폰과 기타는 필수! 자신만의 비트로 주방을 접수한 고양이', sprite: 'char_cat', glb: 'assets/models/cat.glb' },
  { id: 'croc', name: '붐붐', kind: '악어', desc: '커다란 덩치와 달리 섬세한 손맛을 자랑하는 파워풀 악어 셰프', sprite: 'char_croc', glb: 'assets/models/croc.glb' },
  { id: 'frog', name: '멜롬이', kind: '개구리', desc: '혀를 빼꼼 내밀고 완벽한 요리 타이밍을 노리는 장난꾸러기 개구리', sprite: 'char_frog', glb: 'assets/models/frog.glb' },
];
const G = {
  chars: [0, 0],               // chosen CHARS index per player
  mode: 1, menu: MENUS[2], sel: 2, picked: new Set(),
  P: [null, null],            // per player stats
  resetStats() {
    this.P = [0, 1].map(i => ({ score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, chopPts: 0, chopMax: 0, insPts: 0, insMax: 0, devPts: 0, devMax: 20, devLabel: '', devAcc: '', ai: null }));
  },
  players() { return this.mode === 2 ? [0, 1] : [0]; },
  char(p = 0) { return CHARS[this.chars[p]] || CHARS[0]; },
  charSprite(p = 0) { return this.char(p).sprite; },
};
G.resetStats();
