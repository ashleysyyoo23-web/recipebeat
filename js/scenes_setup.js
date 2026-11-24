'use strict';
/* ===== title · player count · manual · Joy-Con connect · orientation calibration ===== */

function jcSvg(side, color = '#D9D2CD', w = 140, h = 328, pressed = false) {
  const btn = '#fff';
  if (side === 'L') return `<svg class="jc" viewBox="0 0 140 328" width="${w}" height="${h}"><path d="M10 0H135Q140 0 140 5V323Q140 328 135 328H72Q0 328 0 256V10Q0 0 10 0Z" fill="${color}"/>
    <circle cx="71" cy="73" r="27" fill="${btn}"/><circle cx="71" cy="149" r="11" fill="${btn}"/><circle cx="39" cy="180" r="11" fill="${btn}"/><circle cx="102" cy="180" r="11" fill="${btn}"/><circle cx="71" cy="211" r="11" fill="${btn}"/></svg>`;
  return `<svg class="jc" viewBox="0 0 140 328" width="${w}" height="${h}"><path d="M5 0H130Q140 0 140 10V256Q140 328 68 328H5Q0 328 0 323V5Q0 0 5 0Z" fill="${color}"/>
    <circle cx="70" cy="48" r="11" fill="${btn}"/><circle cx="37" cy="80" r="11" fill="${btn}"/><circle cx="104" cy="80" r="11" fill="${btn}"/><circle cx="70" cy="113" r="11" fill="${btn}"/><circle cx="70" cy="196" r="27" fill="${btn}"/></svg>`;
}
const PINK = '#F7619A';
function guard(sec = .45) { const t0 = performance.now(); return () => performance.now() - t0 > sec * 1000; }
function playerLabel(p) { return (p + 1) + '번 사용자'; }

/* ---------- title ---------- */
SCENES.title = {
  enter() {
    setBg('title_bg', { instant: true }); G.resetStats(); P.hands.forEach(h => { });
    const ok = guard(.6);
    try { CHARS.forEach((c, i) => setTimeout(() => CHAR3D.prefetch(c), 600 + i * 900)); } catch (e) { }   // models download quietly in the background
    if (typeof ac !== 'undefined' && ac) { try { musicPlay('menu', 108, now() + .1); } catch (e) { } }
    // checker-cloth background as it is; logo floats in the middle, the Start button floats below it and twinkles to ask for a press
    this.logo = el('img', 'tlogo', L.hud); this.logo.src = 'assets/ui/title_logo.png';
    this.btn = el('div', 'tstart', L.hud, '<img src="assets/ui/title_start.png" alt="Start"><div class="shine"></div>');
    for (let i = 0; i < 7; i++) { const sp = el('i', 'tspark', this.btn); sp.style.cssText = `left:${[6, 24, 47, 71, 93, 12, 82][i]}%;top:${[-18, 96, -26, 100, -10, 40, 52][i]}%;--d:${(i * .37).toFixed(2)}s;--s:${[1, .7, 1.25, .85, 1.1, .6, .8][i]}`; }
    this.idleAt = performance.now(); this.hint = null; this.hintAt = 0;
    this.off = busOn(e => {
      if (!ok()) return;
      this.poke();
      if (e.type === 'down' || e.type === 'swing' || e.type === 'tap') { sfxSafe('ok'); this.off && this.off(); go('intro'); }
    });
    setKeys('아무 버튼 · Enter / 스페이스');
  },
  poke() { this.idleAt = performance.now(); this.hideHint(); },
  hideHint() { if (this.hint) { setDim(0); const h = this.hint; this.hint = null; h.classList.add('out'); setTimeout(() => h.remove(), 450); } },
  /* no input for 5 s -> instruction fades in for 3 s, then leaves; the 5 s timer starts again */
  update(dt) {
    const t = performance.now();
    if (this.hint) { if (t - this.hintAt >= 3000) { this.hideHint(); this.idleAt = t; } return; }
    if (t - this.idleAt >= 5000) { this.hint = popup({ text: '조이콘의 아무 버튼이나 눌러서 게임을 시작해주세요!', pill: true }); this.hint.classList.add('low'); setDim(.55); this.hintAt = t; sfxSafe('blip'); }   // Start stays visible, no background dimming
  },
  exit() { this.off && this.off(); },
};

/* ---------- player count ---------- */
/* inner = trapezoid of the card; outer = where the pink frame is drawn */
const CARD_POLY = {
  0: [[266, 347], [1085, 301], [950, 895], [298, 930]],
  1: [[1118, 318], [1740, 285], [1768, 828], [996, 872]],
};
SCENES.count = {
  enter() {
    this.sel = G.mode === 2 ? 1 : 0; setBg('count_nob', { instant: true });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 2000 1125'); svg.setAttribute('width', 2000); svg.setAttribute('height', 1125);
    svg.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5'; L.scene.appendChild(svg); this.svg = svg;
    // the empty middle of the "혼자하기" card: looping clip (white background -> multiply so it melts into the white card)
    const vid = this.vid = el('video', 'solovid', L.scene); vid.src = 'assets/vid/solo.mp4?v=' + window.__v; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.autoplay = true; vid.play().catch(() => { });
    // the empty middle of the "둘이 대결하기" card: frog vs chick clip (portrait video, cropped to the band where the two stand, edges faded into the card)
    const vid2 = this.vid2 = el('video', 'duovid', L.scene); vid2.src = 'assets/vid/duo.mp4?v=' + window.__v; vid2.muted = true; vid2.loop = true; vid2.playsInline = true; vid2.autoplay = true; vid2.play().catch(() => { });
    this.draw();
    const ok = guard(.4);
    this.off = busOn(e => {
      if (!ok()) return;
      if (isConfirm(e)) { sfxSafe('pickBig', this.sel); P.hands.forEach(h => h.rumble && h.rumble(.9, .6, 120)); G.mode = this.sel === 1 ? 2 : 1; this.off(); go(SEEN.manual ? 'charsel' : 'manual'); }
      else if (isBack(e)) { /* no title screen any more: the intro movie is the start */ }
    });
    setKeys('← → 선택 · Enter 결정');
  },
  /* selected button = pink frame only (inside stays untouched) */
  draw() {
    const s = this.sel, poly = a => a.map(p => p.join(',')).join(' ');
    this.svg.innerHTML = `<defs><clipPath id="cpSel"><polygon points="${poly(CARD_POLY[s])}"/></clipPath></defs>
      <polygon points="${poly(CARD_POLY[s])}" fill="none" stroke="#F7197A" stroke-width="40" stroke-linejoin="miter" clip-path="url(#cpSel)"/>`;
  },
  update(dt) { pollNav(dt, d => { const n = clamp(this.sel + d, 0, 1); if (n !== this.sel) { this.sel = n; sfxSafe('sel', n); P.hands.forEach(h => h.rumble && h.rumble(.4, .3, 50)); this.draw(); } }); },
  exit() { this.off && this.off(); },
};
const SEEN = { manual: false };
function allReady() { return G.players().every(p => P.hand(p, 'L') && P.hand(p, 'R') && P.hand(p, 'L').connected && P.hand(p, 'R').connected && P.hand(p, 'L').calibrated && P.hand(p, 'R').calibrated); }

/* ---------- manual: 5 pages in 2 steps (pages 0-3 = "조이콘 사용법", page 4 = "버튼 역할") ---------- */
const MAN_STEP = [0, 0, 0, 0, 1];
SCENES.manual = {
  enter() {
    this.i = 0; this.mv = null; setBg('man1', { instant: true }); this.show(0); const ok = guard(.4);
    this.off = busOn(e => {
      if (!ok()) return;
      if (isConfirm(e)) { sfxSafe('ok'); if (this.i >= 4) this.done(); else this.show(this.i + 1); }   // A: next page, the only way into the next step
      else if (isBack(e)) { sfxSafe('back'); this.done(); }                                             // B: close
    });
    setKeys('← → 같은 단계 안에서 페이지 넘기기 · Enter(A) 다음 · Esc(B) 닫기');
  },
  show(n) {
    this.i = n; setBg('man' + (n + 1));
    if (this.mv) { this.mv.remove(); this.mv = null; }
    if (n === 3) { const im = this.mv = el('img', 'manseason', L.scene); im.src = 'assets/sprites/move_season.webp?v=' + window.__v; }   // page 4 ("리듬에 맞춰 정확하게 흔들수록…"): looping shake guide
    if (n === 2) { const im = this.mv = el('img', 'manmove', L.scene); im.src = 'assets/sprites/move_chop.webp?v=' + window.__v; }   // page 3 ("동작 가이드에 맞춰 조이콘을 움직여주세요"): looping chop-motion guide
    if (n === 1) { const im = this.mv = el('img', 'manhold', L.scene); im.src = 'assets/ui/guide_hold.png?v=' + window.__v; }   // page 2 ("-와 + 모양이 앞쪽을 향하도록…"): drawing of how to hold the Joy-Cons
    if (n === 0) {                                                           // page 1 ("안전하고 즐거운 게임 진행을 위해…"): looping guide clip in the empty middle of the card
      const v = this.mv = el('video', 'manvid', L.scene); v.src = 'assets/vid/guide0.mp4?v=' + window.__v; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.play().catch(() => { });
    }
  },
  /* stick: only inside the same step */
  stick(d) { const n = clamp(this.i + d, 0, 4); if (n === this.i || MAN_STEP[n] !== MAN_STEP[this.i]) return; sfxSafe('move'); this.show(n); },
  done() { SEEN.manual = true; this.off && this.off(); go('charsel'); },
  update(dt) { pollNav(dt, d => this.stick(d)); },
  exit() { this.off && this.off(); if (this.mv) { this.mv.remove(); this.mv = null; } },
};

/* ---------- Joy-Con connect ----------
   1P: two cards (L, R).  2P: four cards (P1 L, P1 R, P2 L, P2 R).  A pressed Joy-Con takes the first free card of its own side (P1 before P2).
   Sprites (assets/ui/conn/*.png) are cut exactly to their on-screen size; rects below were measured on the mock screens. */
const CONN_RECT = {
  '1p0': [[472, 281], [985, 281]], '1p1': [[467, 282], [980, 282]],
  '2p0': [[100, 355], [553, 355], [1030, 355], [1482, 355]], '2p1': [[97, 353], [549, 353], [1024, 353], [1475, 353]],
};
SCENES.connect = {
  enter() {
    this.players = G.players(); this.mode = this.players.length === 2 ? '2p' : '1p'; this.done = false; this.popup = null;
    this.slots = []; this.players.forEach(p => ['L', 'R'].forEach(sd => this.slots.push({ p, side: sd })));
    ['L0', 'R0', 'L1', 'R1'].forEach(k => ['', '_p2'].forEach(sfx => { new Image().src = `assets/ui/conn/${this.mode}_${k}${sfx}.png?v=${window.__v}`; }));
    this.mirrorSim();
    if (this.allIn()) { go(allReady() ? 'menu' : 'calibrate', { p: 0 }); return; }
    this.render(); this.showPopup();
    const tok = Scene.token; this.popT = setTimeout(() => { if (sceneAlive(tok)) this.hidePopup(); }, 4000);   // the instruction leaves after 4 s
    const ok = guard(.4);
    this.off = busOn(e => {
      if (!ok()) return;
      if (e.type === 'down' && ['ZL', 'ZR', 'L', 'R'].includes(e.btn)) {
        const h = e.hand; if (h.assigned) return;
        const p = this.players.find(q => !P.hand(q, h.side)); if (p == null) return;
        P.assign(h, p); this.hidePopup(); sfxSafe('connect'); h.rumble && h.rumble(.8, .4, 140); this.mirrorSim(); this.render(h);
      } else if (isBack(e)) { sfxSafe('back'); this.off(); go('charsel'); }
      else if (e.type === 'lost') { toast('조이콘 연결이 끊겼어요'); }
    });
    if (!P.hands.length) { toast('조이콘이 보이지 않아요 — 설정 창에서 연결하거나 키보드 체험을 켜 주세요', 4200); openSetup(); }
    setKeys('조이콘 뒷면 ZL / ZR 버튼  ·  키보드: D = ZL, K = ZR');
  },
  /* keyboard-only demo in 2P: the one simulated pair also stands in for player 2 so the flow can be walked through */
  mirrorSim() {
    if (this.mode !== '2p' || !P.sim || P.hands.some(h => h.kind !== 'sim')) return;
    if (P.hand(0, 'L') === P.sim.L && P.hand(0, 'R') === P.sim.R) { P.players[1].L = P.sim.L; P.players[1].R = P.sim.R; }
  },
  allIn() { return this.players.every(p => ['L', 'R'].every(sd => { const h = P.hand(p, sd); return h && h.connected; })); },
  showPopup() {
    this.popup = el('div', 'cpwrap', L.popup, '<div class="cpdim"></div><div class="cpop"><div class="cptab">Instruction</div><div class="cptxt">조이콘 <b>뒷면의 버튼</b>을 눌러 연결해 주세요!</div><img class="cpgif" src="assets/sprites/btn_press.gif?v=' + window.__v + '"></div>');
  },
  hidePopup() { if (this.popup) { const p = this.popup; this.popup = null; p.classList.add('out'); setTimeout(() => p.remove(), 300); } },
  render(just) {
    clearLayer('scene'); setBg('conn_plate', { instant: true });
    this.slots.forEach((sl, i) => {
      const h = P.hand(sl.p, sl.side), on = !!h, key = this.mode + (on ? '1' : '0'), [x, y] = CONN_RECT[key][i];
      const im = el('img', 'ccard' + (just && h === just ? ' cjust' : ''), L.scene); im.src = `assets/ui/conn/${this.mode}_${sl.side}${on ? 1 : 0}${this.mode === '2p' && sl.p === 1 ? '_p2' : ''}.png?v=${window.__v}`;
      im.style.left = px(x); im.style.top = px(y);
    });
    if (this.allIn() && !this.done) { this.done = true; setTimeout(() => { if (Scene.name === 'connect') { this.off && this.off(); go('calibrate', { p: 0 }); } }, 1100); }
  },
  exit() { clearTimeout(this.popT); this.off && this.off(); },
};

/* ---------- orientation calibration ("조이콘의 중심점을 설정해주세요!") ----------
   Same steps as before (right / up / aim per hand, left hand first).  New look: clean plate + banner with the CHOSEN character's face + both Joy-Con cards +
   target; every step is an instruction popup with the hand drawing; after each hand the L / R marker lands on the target and "Complete!" drops in. */
const CAL_ORDER = ['L', 'R'];
const CAL_TXT = {
  L: { right: '왼손 조이콘을 <b>오른쪽</b>으로 향하게 한 뒤, 뒷쪽 버튼을 눌러주세요!', up: '왼손 조이콘을 <b>윗쪽</b>으로 향하게 한 뒤, 뒷쪽 버튼을 눌러주세요!', aim: '왼손 조이콘을 <b>정면</b>을 향해 든 뒤, <b>L 표시</b>를 과녁의 중앙에 맞춰 주세요!' },
  R: { right: '오른손 조이콘을 <b>오른쪽</b>으로 향하게 한 뒤, 뒷쪽 버튼을 눌러 주세요!', up: '오른손 조이콘을 <b>윗쪽</b>으로 향하게 한 뒤, 뒷쪽 버튼을 눌러 주세요!', aim: '오른손 조이콘을 <b>정면</b>으로 향하게 한 뒤, <b>R 표시</b>를 과녁 중앙에 맞춰 주세요!' },
};
SCENES.calibrate = {
  enter({ p = 0 }) {
    this.p = p; this.hi = 0; this.state = {}; this.stop = false; this.tok = Scene.token; this.busy = false;
    if (allReadyFor(p)) { this.finish(); return; }
    ['banner_' + G.char(p).id, 'tabs', 'target', 'complete', 'card_L1', 'card_R1', 'card_L1_p2', 'card_R1_p2', 'ill_L_right', 'ill_L_up', 'ill_L_aim', 'ill_R_right', 'ill_R_up', 'ill_R_aim'].forEach(n => { new Image().src = `assets/ui/cal2/${n}.png?v=${window.__v}`; });
    this.startHand(); const ok = guard(.4);
    this.off = busOn(e => {
      if (!ok() || this.busy) return;
      if (isBack(e)) { sfxSafe('back'); this.off(); go('connect'); return; }
      const h = this.hand; if (!h) return;
      if (e.hand === h && e.type === 'down' && (e.btn === 'ZL' || e.btn === 'ZR' || e.btn === 'L' || e.btn === 'R')) this.press();
    });
    setKeys('조이콘 뒷면 ZL / ZR 버튼  ·  키보드: D = ZL, K = ZR');
  },
  get hand() { return P.hand(this.p, CAL_ORDER[this.hi]); },
  startHand() {
    const h = this.hand; this.steps = h.kind === 'sim' ? ['aim'] : ['right', 'up', 'aim']; this.si = 0; this.busy = false;
    if (h.startCalibration && h.kind !== 'sim') h.startCalibration();
    this.show();
  },
  A(n) { return `assets/ui/cal2/${n}.png?v=${window.__v}`; },
  /* base screen: plate, banner (chosen face), tabs, the two cards, target, markers; `done` = which hands are finished */
  scene(markerOn) {
    clearLayer('scene'); setBg('cal_plate', { instant: true });
    const S = L.scene, img = (cls, src, x, y) => { const i = el('img', cls, S); i.src = src; i.style.left = px(x); i.style.top = px(y); return i; };
    img('cal-banner', this.A('banner_' + G.char(this.p).id), 63, 61); img('cal-tabs', this.A('tabs'), 1516, 31);
    const p2 = this.p === 1 ? '_p2' : '';
    img('cal-card', this.A('card_L1' + p2), 173, 378); img('cal-card', this.A('card_R1' + p2), 1374, 378);
    img('cal-target', this.A('target'), 777, 412);
    this.mk = {}; [['L', 790, 628], ['R', 1228, 628]].forEach(([sd, x, y]) => { const m = mkImg(this.p, sd, S, .55); m.classList.add('calmk2'); m.style.left = px(x); m.style.top = px(y); this.mk[sd] = m; });
    if (this.hi === 1) this.mk.L.style.display = 'none';      // the left hand is done: only the marker of the hand that is being set is on the stage
  },
  show() {
    const side = CAL_ORDER[this.hi], step = this.steps[this.si]; this.scene();
    L.popup.querySelectorAll('.cpwrap').forEach(w => w.remove());                    // never stack the earlier steps' instructions underneath (they showed up again when the last one left)
    this.mk[side].classList.add('active');
    const wrap = el('div', 'cpwrap', L.popup, `<div class="cpdim"></div><div class="cpop"><div class="cptab">Instruction</div><div class="cptxt">${CAL_TXT[side][step]}</div><img class="cpill cpL" src="${this.A('ill_' + side + '_' + step)}"><div class="cpstep">${this.si + 1} / ${this.steps.length}</div></div>`);
    this.pop = wrap; this.aimLive = false;
    if (this.live) { this.live.remove(); this.live = null; }
    const h = this.hand, key = this.hi + ':' + this.si;
    if (step === 'aim' && h) {
      ['L', 'R'].forEach(q => { if (this.mk[q]) this.mk[q].style.opacity = 0; });             // no static markers on the aim step: only the live marker of the hand being set
      // the instruction leaves after 3 s, THEN this hand's marker appears and follows the real Joy-Con (only this hand is shown)
      const tok = this.tok;
      setTimeout(() => {
        if (!sceneAlive(tok) || this.hi + ':' + this.si !== key || this.busy || this.live) return;
        if (h.kind !== 'sim' && !(h.startPreview && h.startPreview())) return;                 // the marker starts centred on the pose the player holds when it appears
        L.popup.querySelectorAll('.cpwrap').forEach(w => { w.classList.add('out'); setTimeout(() => w.remove(), 300); }); this.pop = null;
        this.live = mkImg(this.p, side, L.popup, .55); this.live.style.zIndex = 80; this.live.classList.add('livemk'); this.aimLive = true;
      }, 3000);
    }
  },
  async press() {
    const h = this.hand, step = this.steps[this.si];
    if (h.kind !== 'sim') {
      if (step !== 'aim' && h.stillness && h.stillness() < .5) { toast('조이콘을 잠깐 가만히 든 채로 눌러 주세요'); h.rumble && h.rumble(.3, .1, 60); return; }
      if (!h.snap(step)) {
        if (h.snapWhy === 'nosamples') { toast('조이콘 센서 신호가 안 들어와요. 다시 연결하는 중이에요… 잠시 후 다시 눌러 주세요', 3500); h.reinit && h.reinit(); }
        else if (h.snapWhy === 'moving') toast('조이콘이 움직이고 있어요. 가만히 든 채로 다시 눌러 주세요', 3000);
        else { toast(`조이콘 센서가 중력을 못 읽고 있어요(${(h.snapMag || 0).toFixed(2)}g, 정상은 약 1.0g). 다시 연결하는 중이에요… 잠시 후 다시 눌러 주세요`, 4000); h.reinit && h.reinit(); }
        return;
      }
    }
    sfxSafe('pickBig', this.steps.indexOf(step)); h.rumble && h.rumble(.6, .3, 90);
    if (step !== 'aim') { this.si++; this.show(); return; }
    let res = { ok: true };
    if (h.kind !== 'sim') res = h.finishCalibration();
    if (!res.ok) { toast('보정에 실패했어요. 처음부터 다시 해요'); this.startHand(); return; }
    this.busy = true; this.success(h);
    await sleep(1700);
    if (!sceneAlive(this.tok)) return;
    if (this.hi === 0) { this.hi = 1; this.startHand(); this.busy = false; }
    else { this.finish(); }
  },
  /* every real Joy-Con must prove it can chop before the game starts (3 swings, max 9 s); its threshold is then tuned to the player */
  async swingTest(h) {
    const tok = this.tok, band = el('div', 'cband txt', L.popup), label = h.side === 'L' ? '왼손' : '오른손';
    const draw = n => { band.innerHTML = `<b>${label} 조이콘을 칼질하듯 3번 휘둘러 주세요!</b><span>${'●'.repeat(n)}${'○'.repeat(3 - n)}</span>`; };
    draw(0); sfxSafe('slash'); h.startSwingTest();
    let n = 0; const off = h.on('swingtest', () => { n++; draw(Math.min(3, n)); sfxSafe('knife'); h.rumble && h.rumble(.7, .4, 60); });
    const t0 = performance.now(); while (n < 3 && performance.now() - t0 < 9000 && sceneAlive(tok)) await sleep(80);
    off && off(); const r = h.endSwingTest(); band.classList.add('out'); setTimeout(() => band.remove(), 350); if (!sceneAlive(tok)) return;
    if (n >= 3) { sfxSafe('ding'); h.rumble && h.rumble(.8, .5, 120); }
    else toast(`${label} 칼질이 ${n}번만 잡혔어요. 민감도를 높여 둘게요 (F3 모니터에서 확인)`, 3200);
    await sleep(500);
  },
  /* the hand's marker flies onto the target, "Complete!" drops in */
  success(h) {
    const side = h.side; if (this.live) { this.live.remove(); this.live = null; } this.aimLive = false; if (this.mk[side]) this.mk[side].style.opacity = ''; L.popup.querySelectorAll('.cpwrap').forEach(w => { w.classList.add('out'); setTimeout(() => w.remove(), 300); }); this.pop = null;
    const m = this.mk[side]; m.classList.remove('active'); m.classList.add('onTarget'); m.style.left = '1000px'; m.style.top = '628px';
    const rb = el('img', 'cal-complete', L.scene); rb.src = this.A('complete'); sfxSafe('milestone');
    Particles.burst(1000, 628, side === 'L' ? '#FF6BA6' : '#FFE24A', 22); h.rumble && h.rumble(.9, .6, 160);
    const ring = el('div', 'ripple', L.scene, '', { left: '776px', top: '408px', width: '448px', height: '448px', borderColor: '#FF6BA6' });
  },
  finish() { this.off && this.off(); if (G.mode === 2 && this.p === 0 && !allReadyFor(1)) go('calibrate', { p: 1 }); else go('menu'); },
  update() {
    const h = this.hand;
    if (this.aimLive && this.live && h) {
      const dx = h.pointer.x - 1000, dy = h.pointer.y - 562, x = 1005 + dx, y = 641 + dy;
      this.live.style.left = px(clamp(x, 40, 1960)); this.live.style.top = px(clamp(y, 40, 1085));
      this.live.classList.toggle('on', Math.hypot(dx, dy) < 70);                   // grows when it sits on the target
    }
  },
  exit() { this.off && this.off(); if (this.live) { this.live.remove(); this.live = null; } const h = this.hand; h && h.stopPreview && h.stopPreview(); },
};
function allReadyFor(p) { const l = P.hand(p, 'L'), r = P.hand(p, 'R'); return l && r && l.calibrated && r.calibrated && l.connected && r.connected; }


/* ---------- character select (before the menu): big rigged character on a podium, tabs on the left, info panel on the right.
   2P: player 1 picks, then player 2 (not the same one) ---------- */
SCENES.charsel = {
  enter() {
    this.p = 0; this.sel = 0; this.locked = false; this.taken = null; this.t = 0; this.ver = 0; this.cur = null; this.leaving = []; this.happy = 0; this.mode3d = false;
    setBg('cs3_bg', { instant: true });
    el('div', 'cs3shadow', L.scene);
    el('img', 'cs3head', L.hud).src = 'assets/ui/cs3/head.png?v=' + window.__v;
    this.tabs = CHARS.map((ch, i) => { const d = el('img', 'cs3tab', L.hud); d.style.top = px(290 + i * 125); return d; });
    this.band = el('div', 'cs3band', L.hud); el('img', '', this.band).src = 'assets/ui/cs3/name_band.png'; this.hname = el('div', 'n', this.band);
    this.dots = el('div', 'cs3dots', L.hud); CHARS.forEach(() => el('i', '', this.dots));
    this.deskbox = el('div', 'cs3desc', L.hud); el('img', '', this.deskbox).src = 'assets/ui/cs3/desc.png'; this.desc = el('div', 't', this.deskbox);
    this.chip = el('div', 'cschip', L.hud, '');
    el('img', 'cs3foot', L.hud).src = 'assets/ui/cs3/footer.png';
    try { this.init3d(); } catch (err) { console.warn('3D unavailable, using the portrait', err); this.fallback(); }
    this.show(0, 0);
    const ok = guard(.4);
    this.off = busOn(e => {
      if (!ok() || this.locked) return;
      if (isConfirm(e)) this.pick();
      else if (isBack(e)) { sfxSafe('back'); if (this.p > 0) { this.p = 0; this.taken = null; this.show(G.chars[0], -1); } else { this.off(); go('count'); } }
    });
    setKeys('← → 고르기 · Enter(A) 결정 · Esc 뒤로');
  },
  init3d() {
    const T = THREE, cv = document.createElement('canvas'); cv.className = 'c3d cs2cv'; L.scene.appendChild(cv); this.cv = cv;
    const R = this.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true });
    R.setPixelRatio(2) /* 2x supersampling: the stage is scaled down on screen, so MSAA alone leaves stair-steps on the edges */; R.setSize(2000, 1125, false); cv.style.width = '2000px'; cv.style.height = '1125px'; R.setClearColor(0, 0);
    const sc = this.scene = new T.Scene(), cam = this.cam = new T.PerspectiveCamera(30, 2000 / 1125, .1, 60); cam.position.set(0, 1.55, 9.3); cam.lookAt(0, 1.3, 0);
    sc.add(new T.HemisphereLight(0xffffff, 0xffe9dc, .6)); sc.add(new T.AmbientLight(0xffffff, .26)); const dl = new T.DirectionalLight(0xffffff, .36); dl.position.set(-3, 6, 6); sc.add(dl);
    this.holder = new T.Group(); this.holder.position.set(-.9, 0, 0); sc.add(this.holder);
    this.ph = el('img', 'cs2img', L.scene); this.ph.style.display = 'none'; this.ld = el('div', 'cs2ld', L.hud, ''); this.ld.style.display = 'none';
    this.mode3d = true;
  },
  fallback() {
    this.mode3d = false; this.img = el('img', 'cs2img', L.scene);
  },
  show(n, dir) {
    this.sel = n; const ch = CHARS[n];
    this.tabs.forEach((d, i) => {
      const on = i === n, id = CHARS[i].id; d.src = 'assets/ui/cs3/' + (on ? 'sel_' : 'un_') + id + '.png?v=' + window.__v;
      d.style.width = px(Math.round((on ? 927 : 831) * .52)); d.style.top = px(290 + i * 125 - (on ? 25 : 0)); d.style.left = px(on ? -20 : 0);
      d.classList.toggle('on', on); d.classList.toggle('taken', i === this.taken);
      if (on) { d.classList.remove('cspop'); void d.offsetWidth; d.classList.add('cspop'); }
    });
    this.hname.textContent = ch.name; this.desc.textContent = ch.desc;
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i === n));
    this.chip.textContent = G.mode === 2 ? playerLabel(this.p) : ''; this.chip.style.display = G.mode === 2 ? 'block' : 'none';
    this.band.classList.remove('flash'); void this.band.offsetWidth; this.band.classList.add('flash');
    if (!this.mode3d) { this.img.src = sprite(ch.sprite); this.img.classList.remove('pop'); void this.img.offsetWidth; this.img.classList.add('pop'); return; }
    const v = ++this.ver; if (this.cur) { this.leaving.push({ c: this.cur, t: 0, dir: dir || 1 }); this.cur = null; }
    // the portrait is shown at once and replaced by the 3D model when it has loaded (never an empty stage)
    this.ph.src = sprite(ch.sprite); this.ph.style.display = 'block'; this.ph.classList.remove('pop'); void this.ph.offsetWidth; this.ph.classList.add('pop'); this.ld.textContent = '3D 불러오는 중…'; this.ld.style.display = 'block';
    CHAR3D.load(ch).then(c => {
      if (v !== this.ver || !this.ren) return;
      const h = new THREE.Group(); h.add(c.root); this.holder.add(h); this.cur = { c, h, t: 0, dir: dir || 0, yaw: 0 }; this.ph.style.display = 'none'; this.ld.style.display = 'none';
    }).catch(e => { console.warn('glb failed', e); if (v === this.ver) { this.ld.textContent = '3D를 불러오지 못해 그림으로 보여드려요'; setTimeout(() => { this.ld.style.display = 'none'; }, 2500); } });
  },
  move(d) {
    let n = this.sel + d; if (n < 0) n = CHARS.length - 1; if (n >= CHARS.length) n = 0;
    if (n === this.taken) n = (n + d + CHARS.length) % CHARS.length;
    if (n === this.sel) return; sfxSafe('charSel', n); P.hands.forEach(h => h.rumble && h.rumble(.4, .3, 50));
    this.show(n, d);
  },
  pick() {
    if (this.sel === this.taken) { sfxSafe('nope'); return; }
    G.chars[this.p] = this.sel; sfxSafe('charPick', this.sel); P.hands.forEach(h => h.rumble && h.rumble(1, .7, 140)); this.happy = 1.1;
    if (G.mode === 2 && this.p === 0) { this.locked = true; setTimeout(() => { this.taken = this.sel; this.p = 1; this.locked = false; this.show((this.sel + 1) % CHARS.length, 1); }, 650); return; }
    if (G.mode !== 2) G.chars[1] = G.chars[0];
    this.locked = true; this.off(); setTimeout(() => { go(allReady() ? 'menu' : 'connect'); }, 900);
  },
  update(dt) {
    this.t += dt; if (!this.locked) pollNav(dt, d => this.move(d));
    if (this.happy > 0) this.happy -= dt;
    if (!this.mode3d || !this.ren) return;
    const ease = k => 1 - Math.pow(1 - k, 3), back = k => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
    if (this.cur) {
      const u = this.cur; u.t = Math.min(1, u.t + dt / .45); const k = back(u.t);
      u.h.position.x = (1 - ease(u.t)) * u.dir * 2.2; u.h.scale.setScalar(.55 + .45 * k); u.yaw += (Math.sin(this.t * .7) * .4 - u.yaw) * Math.min(1, dt * 4);
      u.h.rotation.y = u.yaw; u.h.position.y = this.happy > 0 ? Math.abs(Math.sin(this.t * 12)) * .3 : 0;
      u.c.tick(dt, 0, this.happy > 0);
    }
    this.leaving = this.leaving.filter(l => {
      l.t += dt / .22; const k = Math.min(1, l.t); l.c.h.position.x = -l.dir * 2.2 * k; l.c.h.scale.setScalar(1 - .6 * k);
      if (l.t >= 1) { this.holder.remove(l.c.h); return false; } return true;
    });
    this.ren.render(this.scene, this.cam);
  },
  exit() {
    this.off && this.off();
    try { if (this.scene) { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.ren.dispose(); } } catch (e) { }
    this.ren = null; this.cur = null; this.leaving = [];
  },
};


/* ---------- intro movie: plays after Start (the first second of the clip is skipped), then the hat transition leads on to the count-in ---------- */
SCENES.intro = {
  SKIP: 1.0,
  enter() {
    const tok = Scene.token; this.tok = tok; this.done = false; musicStopQuiet(); setBg('title_bg', { instant: true });
    G.resetStats(); try { CHARS.forEach((c, i) => setTimeout(() => CHAR3D.prefetch(c), 1500 + i * 900)); } catch (e) { }          // models download quietly while the movie plays
    const v = this.v = document.createElement('video'); v.className = 'introvid'; v.playsInline = true; v.preload = 'auto'; v.src = `assets/video/intro.mp4?v=${window.__v}`; L.scene.appendChild(v);
    const play = () => { try { v.currentTime = this.SKIP; } catch (e) { } const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => this.finish()); }); };
    if (v.readyState >= 1) play(); else v.addEventListener('loadedmetadata', play, { once: true });
    v.addEventListener('ended', () => setTimeout(() => this.finish(), 350), { once: true });
    v.addEventListener('error', () => this.finish(), { once: true });
    setTimeout(() => { if (sceneAlive(tok)) this.finish(); }, 12000);                                   // never get stuck
    const t0 = performance.now(), hint = el('div', 'introskip', L.hud, '아무 버튼 · 건너뛰기'); hint.style.opacity = 0; setTimeout(() => { if (sceneAlive(tok)) hint.style.opacity = 1; }, 1800);
    this.off = busOn(e => { if (performance.now() - t0 > 900 && (e.type === 'down' || e.type === 'tap')) { sfxSafe('ok'); this.finish(); } });
    setKeys('아무 버튼 = 건너뛰기');
  },
  finish() { if (this.done) return; this.done = true; this.off && this.off(); this.off = null; go('count'); },
  exit() { this.off && this.off(); try { this.v.pause(); this.v.removeAttribute('src'); this.v.load(); this.v.remove(); } catch (e) { } },
};
