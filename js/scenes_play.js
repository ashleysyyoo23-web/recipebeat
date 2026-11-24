'use strict';
/* ===== menu (walk to a ring) · fridge (knock → pull → point & pick) ===== */

/* picture shown above the "all ingredients collected" notice, per menu id (add the others here when the art arrives) */
const DONE_ART = { dj: 'anim_dj.webp', gd: 'anim_gd.webp', jy: 'anim_jy.webp' };   // animated (transparent) clips per menu, in assets/sprites

/* "point the Joy-Cons at the screen centre": translucent band for 2 s, then a 3-2-1 countdown during which the pointer zero is taken (centre ring on screen) */
async function centerSequence(hands, tok) {
  const real = hands.filter(h => h.kind !== 'sim');
  const band = el('div', 'cband cbc', L.popup); el('img', 'cbmsg', band).src = `assets/ui/center_msg.webp?v=${window.__v}`; sfxSafe('slash');           // translucent bar, opaque sky-blue (#60B0EC) text
  await sleep(2000); if (!sceneAlive(tok)) return false; band.classList.add('out'); setTimeout(() => band.remove(), 350);
  const ring = el('div', 'cring', L.hud, '<i></i><i></i><b></b>'); showCursors(hands);
  const pend = real.length ? sleep(2300).then(() => P.centerHeading(real, 1400)) : Promise.resolve();   // zero is taken near the end of the countdown (held still)
  for (const [t, k] of [['3', 'three'], ['2', 'two'], ['1', 'one']]) { bigNum(t, ''); playVO(k); sfxSafe('blip', 1200); P.hands.forEach(h => h.rumble && h.rumble(.3, .2, 40)); await sleep(1000); if (!sceneAlive(tok)) { ring.remove(); return false; } }
  await pend; if (!sceneAlive(tok)) { ring.remove(); return false; }
  ring.classList.add('ok'); sfxSafe('check'); P.hands.forEach(h => h.rumble && h.rumble(.6, .3, 80)); await sleep(350); ring.remove(); hideCursors(); return true;
}

/* ---------- fridge ---------- */
SCENES.fridge = {
  enter() {
    const m = G.menu; this.tok = Scene.token; this.phase = 'knock'; this.knocks = 0; this.lastKnock = 0; this.pullT = [0, 0]; this.got = new Set(); this.hover = new Map(); this.busy = false;
    musicStopQuiet();
    ['ix_band', 'ix_knock', 'ix_pull', 'ix_pick'].forEach(n => { new Image().src = `assets/ui/${n}.png?v=${window.__v}`; });
    setBg('fr_knock0', { instant: true });                       // closed fridge, screen still dark
    this.off = busOn(e => this.onEv(e)); this.ok = guard(.5);
    this.busy = true; this.ix = null;
    sleep(350).then(async () => { if (!sceneAlive(this.tok) || this.phase !== 'knock') return; this.showIx('knock'); await sleep(900); if (sceneAlive(this.tok) && this.phase === 'knock') this.busy = false; });   // graphic first, then the knock is accepted
    if (new URLSearchParams(location.search).get('phase') === 'pick') { this.busy = false; setBg('fr_open', { instant: true }); this.phase = 'pickintro'; this.startPick(); }
    setKeys('N = 노크(오른손) · P = 양손 당기기 · 마우스로 가리키고 Enter / D / K 또는 가만히 · 건너뛰기: Tab');
    this.skipKey = ev => { if (ev.code === 'Tab') { ev.preventDefault(); if (this.phase === 'knock') { this.busy = false; this.toPull(); } else if (this.phase === 'pull') { this.busy = false; this.open(); } } };
    addEventListener('keydown', this.skipKey);
  },
  onEv(e) {
    if (!this.ok() || this.busy) return;
    const ph = this.phase;
    if (ph === 'knock' && e.type === 'tap' && e.hand.side === 'R') {
      const t = performance.now(); if (t - this.lastKnock > 1500) this.knocks = 0;
      this.lastKnock = t; this.knocks++; sfxSafe('knock'); e.hand.rumble && e.hand.rumble(.9, .6, 70);
      this.ripple(1170, 600); stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
      if (this.knocks >= 2) this.toPull();
    } else if (ph === 'pull' && e.type === 'tap') {
      const i = e.hand.side === 'L' ? 0 : 1; this.pullT[i] = performance.now();
      if (Math.abs(this.pullT[0] - this.pullT[1]) < 900 && this.pullT[0] && this.pullT[1]) this.open();
    } else if (ph === 'pick' && (e.type === 'down' && ['ZL', 'ZR', 'A'].includes(e.btn) || e.type === 'tap' || e.type === 'swing')) {
      this.tryPick(e.hand);
    }
  },
  ripple(x, y) { const r = el('div', 'ripple', L.scene, '', { left: px(x - 140), top: px(y - 140), width: '280px', height: '280px' }); setTimeout(() => r.remove(), 900); },
  /* game-style interaction banner: 1) the orange band is slashed across the screen (graphic first), 2) then the joy-con picture + title pops on top of it */
  /* size / offset of each title picture, fitted so that everything (joy-con, title, white sub text) stays inside the orange band */
  IXFIT: { knock: [.66, 0, 60], pull: [.7, -4, 48], pick: [.62, 0, 20] },
  /* [left, vertical CENTRE, width] in stage px, measured against the supplied composites (band is at y = 123) */
  /* [file, centre x, centre y, width] of the hand art on the band */
  IXART: { knock: ['ix_knock_art.webp', 425, 563, 414], pull: ['ix_pull_art.webp', 395, 573, 680], pick: ['ix_pick_art.png', 490, 580, 780] },
  IXPOS: { knock: [65.1, 574.7, 1860], pull: [69.9, 512.1, 1820], pick: [32.7, 565.3, 1860] },
  showIx(kind) {
    this.hideIx(true);
    const w = el('div', 'ix', L.hud); this.ix = w;
    el('img', 'ixband', w).src = `assets/ui/ix_band.png?v=${window.__v}`;
    const tx = el('img', 'ixtext', w); tx.src = `assets/ui/ix_${kind}.png?v=${window.__v}`;
    const A_ = this.IXART[kind], art = el('img', 'ixart', w); art.src = `assets/sprites/${A_[0]}?v=${window.__v}`; Object.assign(art.style, { width: px(A_[3]), left: px(A_[1] - A_[3] / 2), top: px(A_[2]) });          // animated / still joy-con art in place of the one that was baked into the title picture
    const G_ = this.IXPOS[kind]; Object.assign(tx.style, { width: px(G_[2]), left: px(G_[0]), top: px(G_[1]) });          // exact overlap with the supplied composite (title picture over the band)
    sfxSafe('slash'); stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
    setTimeout(() => { if (this.ix === w) { sfxSafe('popText'); P.hands.forEach(h => h.rumble && h.rumble(.4, .2, 50)); } }, 380);
  },
  hideIx(now) {
    const w = this.ix; if (!w) return; this.ix = null;
    if (now) { w.remove(); return; }
    w.classList.add('out'); setTimeout(() => w.remove(), 300);
  },
  async toPull() {
    if (this.phase !== 'knock') return; this.busy = true; const tok = Scene.token;
    this.phase = 'pull'; sfxSafe('nockOn'); this.hideIx();
    setBg('fr_knock1'); await sleep(1000); if (!sceneAlive(tok)) return;        // the fridge lights up
    this.showIx('pull'); await sleep(900); if (!sceneAlive(tok)) return;
    this.busy = false;
  },
  async open() {
    if (this.phase !== 'pull') return; this.busy = true; const tok = Scene.token;
    sfxSafe('gasket'); P.all().forEach(h => h.rumble && h.rumble(.7, .5, 160)); this.hideIx();
    setBg('fr_open', { zoom: true }); bgZoomIn(1.0, 10); await sleep(80);
    this.phase = 'pickintro'; await sleep(1100); if (!sceneAlive(tok)) return;     // door is open: show the inside first
    this.showIx('pick'); sfxSafe('ding'); await sleep(2600); if (!sceneAlive(tok)) return;
    this.hideIx(); await sleep(250); if (!sceneAlive(tok)) return;
    this.startPick(); this.busy = false;
  },
  async startPick() {
    const m = G.menu; const tok0 = Scene.token; this.phase = 'centering';
    const hs0 = G.players().flatMap(p => [P.hand(p, 'L'), P.hand(p, 'R')]).filter(Boolean);
    if (new URLSearchParams(location.search).get('phase') !== 'pick' || hs0.some(h => h.kind !== 'sim')) { if (!(await centerSequence(hs0, tok0))) return; }
    this.phase = 'pick';
    const all = Object.keys(ING);
    this.boxes = all.map(k => {
      const b = ING[k].box, d = el('div', 'fhit', L.scene); place(d, b[0], b[1], b[2] - b[0], b[3] - b[1]); d.dataset.k = k; el('div', 'dw', d, '<i></i>'); return { k, d, b, dwell: new Map() };
    });
    const cl = el('div', 'checklist', L.hud); el('h4', '', cl, 'RECIPE'); m.need.forEach(k => { const r = el('div', '', cl, `<b></b>${ING[k].n}`); r.dataset.k = k; });
    this.cl = cl;
    el('div', 'basket', L.hud, '🧺 ' + m.name);
    const hands = G.players().flatMap(p => [P.hand(p, 'L'), P.hand(p, 'R')]).filter(Boolean); this.hands = hands; showCursors(hands);
    sfxSafe('blip', 1200);
  },
  hit(h) { const x = h.pointer.x, y = h.pointer.y; return this.boxes.find(b => !this.got.has(b.k) && x > b.b[0] - 20 && x < b.b[2] + 20 && y > b.b[1] - 20 && y < b.b[3] + 20); },
  tryPick(h) { if (this.phase !== 'pick') return; const b = this.hit(h); if (b) this.pick(b, h); },
  pick(b, h) {
    const m = G.menu, k = b.k;
    if (!m.need.includes(k)) { sfxSafe('nope'); b.d.classList.remove('hover'); stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); toast(`${ING[k].n}${josa(ING[k].n, '은', '는')} 이번 요리에 필요 없어요`, 1600); b.dwell.set(h, -1.2); return; }
    this.got.add(k); b.d.classList.add('got'); b.d.classList.remove('hover'); sfxSafe('pick'); h.rumble && h.rumble(.6, .3, 70);
    const f = el('img', 'flyer', L.scene); f.src = sprite('ing_' + k); place(f, (b.b[0] + b.b[2]) / 2, (b.b[1] + b.b[3]) / 2);
    requestAnimationFrame(() => { f.style.left = '1000px'; f.style.top = '1040px'; f.style.transform = 'scale(.35)'; }); setTimeout(() => f.remove(), 800);
    setTimeout(() => { sfxSafe('check'); const r = this.cl.querySelector(`[data-k="${k}"]`); r && r.classList.add('ok'); }, 620);
    Particles.burst((b.b[0] + b.b[2]) / 2, (b.b[1] + b.b[3]) / 2, '#FFE24A', 18);
    if (m.need.every(n => this.got.has(n))) this.finish();
  },
  async finish() {
    this.phase = 'done'; const tok = Scene.token; this.busy = true; await sleep(1100); if (!sceneAlive(tok)) return;
    hideCursors(); setDim(.62); sfxSafe('fanfare');
    const m = G.menu;
    el('img', 'donenote', L.popup).src = 'assets/ui/done_notice.png';                 // "재료를 모두 구했어요!" instruction at the bottom
    const art = DONE_ART[m.id]; if (art) el('img', 'doneart', L.popup).src = 'assets/sprites/' + art + '?v=' + window.__v;   // per-menu picture above it (only 된장찌개 so far, the others stay empty)
    sfxSafe('check'); Particles.confetti(1000, 380, 50);
    let go_ = false; const next = () => { if (go_) return; go_ = true; this.off && this.off(); go('chop'); };
    this.off = busOn(e => { if (e.type === 'down' && e.btn === 'A') next(); });
    await sleep(3000); if (sceneAlive(tok)) next();
  },
  update(dt) {
    if (this.phase !== 'pick') return;
    this.boxes.forEach(b => {
      let hov = false, prog = 0;
      this.hands.forEach(h => {
        if (this.got.has(b.k)) return; const x = h.pointer.x, y = h.pointer.y;
        const inside = x > b.b[0] - 20 && x < b.b[2] + 20 && y > b.b[1] - 20 && y < b.b[3] + 20;
        let d = b.dwell.get(h) || 0;
        if (inside) { d += dt; hov = true; if (d >= .9 && G.menu.need.includes(b.k)) { this.pick(b, h); d = 0; } else if (d >= .9) { this.pick(b, h); d = -1.2; } } else d = Math.min(0, d);
        b.dwell.set(h, d); prog = Math.max(prog, clamp(d / .9, 0, 1));
      });
      b.d.classList.toggle('hover', hov && !this.got.has(b.k));
      b.d.firstChild.firstChild.style.width = (prog * 100) + '%';
    });
  },
  exit() { this.off && this.off(); removeEventListener('keydown', this.skipKey); stage.classList.remove('shake'); },
};
/* the background music is never cut between scenes any more: this is now a no-op (the rhythm scene switches tracks itself) */
function musicStopQuiet() { }
