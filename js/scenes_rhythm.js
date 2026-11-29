'use strict';
/* ===== rhythm stages: chop (swing) · insert (hold ZL/ZR) · season (shake) ===== */
const JX = 285, SPEED = 560, LANE_Y = [925, 733];
const beatOf = m => 60 / m.bpm;

/* ---------- shared HUD helpers ---------- */
function rhythmHud(nP) {
  const out = [];
  for (let i = 0; i < nP; i++) {
    const top = i ? 650 : 842, y = LANE_Y[i];
    const tr = el('div', 'track' + (i ? ' t2' : ''), L.hud); const lane = el('div', 'lane', tr, '', { position: 'absolute', left: px(-149), top: px(-(top + 9)), width: '2000px', height: '1125px' });
    const line = el('div', 'jline', L.hud, '', { left: px(JX - 6), top: px(top - 60), height: px(168 + 120) });
    const ring = el('div', 'jring', L.hud, '', { left: px(JX - 64), top: px(y - 64) });
    const sc = hudBoard(i);
    out.push({ tr, lane, line, ring, sc, y, top, b: sc.b, c: sc.c });
  }
  return out;
}
function refreshScore(hud, p) { const s = G.P[p]; hud[p].b.textContent = fmt(s.score); hud[p].c.textContent = `×${s.combo} COMBO`; }
function popJudge(p, kind, sub) {
  const j = el('div', 'judge ' + (kind === 'g' ? 'good' : kind === 'm' ? 'miss' : ''), L.hud, kind === 'p' ? 'PERFECT' : kind === 'g' ? 'GOOD' : 'MISS'); j.style.top = px(p ? 400 : 590); if (sub) el('div', 'jsub', j, sub); if (typeof Juice !== 'undefined') { Juice.judge(j, kind); if (kind === 'm') Juice.fever(0); } setTimeout(() => j.remove(), 620); typeof Cine !== 'undefined' && Cine.judge(kind, p);   // one fixed box (see .judge): same spot for every judgement
}
function bigNum(t, cls) { const b = el('div', 'bignum ' + (cls || ''), L.hud, t); setTimeout(() => b.remove(), 950); }
function milestone(t, p) { const m = el('div', 'milestone', L.hud, t); m.style.top = px(p ? 215 : 410); setTimeout(() => m.remove(), 1200); typeof Cine !== 'undefined' && Cine.milestone(); }   // fixed spot right above the judgement text
function credit(p, kind, pts) {          // shared scoring for judged notes
  const s = G.P[p];
  if (kind === 'm') { s.combo = 0; s.miss++; s.score = Math.max(0, s.score - 200); return; }       // a miss costs points too
  s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo); if (kind === 'p') s.perfect++; else s.good++;
  s.score += Math.round((kind === 'p' ? 1000 : 500) + Math.min(s.combo, 50) * 10);
}
function hitFx(hud, p, kind, x, y) {
  sfxSafe(kind === 'p' ? 'perfect' : 'blip', 1400); hud[p].ring.classList.remove('hit'); void hud[p].ring.offsetWidth; hud[p].ring.classList.add('hit');
  if (kind !== 'm' && typeof Juice !== 'undefined') Juice.combo(hud[p].c, G.P[p].combo);
  if (kind !== 'm') Particles.burst(JX, hud[p].y, kind === 'p' ? '#FFE24A' : '#8EE7FF', kind === 'p' ? 14 : 8);
  const s = G.P[p]; if (kind !== 'm' && s.combo % 10 === 0) { milestone(s.combo + ' COMBO!', p); sfxSafe('combo', s.combo, true); const k = 'c' + s.combo; (playVO(k) || playVO('combo')); }
}

/* ---------- common stage runner ---------- */
function makeRhythm(cfg) {
  return {
    enter() {
      const m = G.menu; this.m = m; this.tok = Scene.token; this.beat = beatOf(m); this.phase = 'intro'; this.nP = G.mode === 2 ? 2 : 1;
      setBg(cfg.bg, { instant: true }); musicStopQuiet(); stage.classList.add('chopui');
      this.intro = fullImg(cfg.intro); this.ok = guard(.7);
      if (cfg.introArt) { const g = el('img', 'introart' + (cfg.introArtCls ? ' ' + cfg.introArtCls : ''), this.intro); g.src = cfg.introArt + '?v=' + window.__v; }              // animated how-to picture on the instruction card
      this.introHud = G.players().map(q => { const h = hudBoard(q, L.popup); h.style.zIndex = 47; hudSync(h, q); return h; });          // the running score stays on top of the instruction
      const tokI = Scene.token; setTimeout(() => { if (sceneAlive(tokI) && this.phase === 'intro') this.begin(); }, 3000);   // the instruction leaves by itself after 3 s
      this.off = busOn(e => {
        if (this.phase === 'intro') { if (this.ok() && (e.type === 'down' || e.type === 'swing')) this.begin(); return; }
        if (this.phase === 'play') this.input(e);
      });
      setKeys(cfg.keys);
    },
    async begin() {
      const tok = Scene.token; this.phase = 'count'; clearLayer('popup'); this.introHud = null;
      this.hud = rhythmHud(this.nP); for (let i = 0; i < this.nP; i++) refreshScore(this.hud, i);      // score and combo carry over from the previous stage
      cfg.decorate && cfg.decorate(this); typeof Cine !== 'undefined' && Cine.start(this);
      this.hud.forEach(h => { const w = h.tr.offsetWidth; h.lane.style.clipPath = `inset(0 ${Math.max(0, 2000 - (140 + w - 72))}px 0 0)`; });          // notes stop at the board's handle
      const t0 = now() + .45, beat = this.beat; this.cs = t0 + 4 * beat;       // chart time zero = bar 1
      this.notes = [0, 1].slice(0, this.nP).map(p => cfg.chart(this, p));
      this.end = Math.max(...this.notes.map(a => Math.max(...a.map(n => n.t + (n.dur || 0))))) + 1.3;
      musicPlay('play', this.m.bpm, this.cs, this.notes[0].filter(n => n.type !== 'shake' && n.type !== 'hold').map(n => this.cs + n.t), this.m.id);
      [['3', 0], ['2', 1], ['1', 2], ['Play!', 3]].forEach(([t, i]) => setTimeout(() => { if (!sceneAlive(tok)) return; bigNum(t, t === 'Play!' ? 'play' : ''); const k = { '3': 'three', '2': 'two', '1': 'one' }[t]; if (k) playVO(k); else { sfxSafe('go'); playVO('go'); } }, Math.max(0, (t0 + i * beat - now()) * 1000)));
      this.phase = 'play';
    },
    input(e) { cfg.input && cfg.input(this, e); },
    update(dt) {
      cfg.frame && cfg.frame(this, dt);
      if (this.cs && (this.phase === 'count' || this.phase === 'play') && typeof Cine !== 'undefined') Cine.frame(this, now() - this.cs, dt);
      if (this.phase !== 'play') return;
      const tn = now() - this.cs;
      if (typeof Juice !== 'undefined') Juice.beat(this, tn);
      cfg.update(this, tn, dt);
      if (tn > this.end) this.finish();
    },
    finish() {
      if (this.phase === 'end') return; this.phase = 'end'; this.off && this.off(); try { musicPlay('menu', 108, now() + .1); } catch (e) { }   // no silence after the song
      cfg.after && cfg.after(this); typeof Cine !== 'undefined' && Cine.finale();
      sfxSafe('fanfare'); const tok = Scene.token; setTimeout(() => { if (sceneAlive(tok)) go(cfg.next); }, 900);
    },
    exit() { this.off && this.off(); typeof Cine !== 'undefined' && Cine.stop(); stage.classList.remove('chopui'); cfg.leave && cfg.leave(this); },
  };
}

/* ---------- chart generation (half-beat slots, 8 per bar) ---------- */
const PATS = { a: 'R---R---', b: 'R-R-R-R-', c: 'R-L-R-L-', d: 'RLR-L-R-', e: 'R-RLR-L-', f: 'L-R-L-R-', g: 'R--RL-R-' };
const TEMPLATE = ['a', 'b', 'c', 'd', 'RAP', 'b', 'c', 'e', 'd', 'BAL', 'c', 'f', 'e', 'RAP', 'd', 'e', 'f', 'g', 'b', 'RAP'];
function chopChart(self, p) {
  const m = self.m, beat = self.beat, bar = beat * 4, n = Math.round((new URLSearchParams(location.search).get('fast') ? 16 : 45) / bar), notes = [];
  let i = 0, b = 0; let flip = 0;
  while (b < n) {
    const tok = TEMPLATE[i++ % TEMPLATE.length], t = b * bar;
    if (tok === 'RAP') { if (b + 2 > n) break; notes.push({ type: 'rapid', t: t, dur: bar * .9 + .1, hits: 0, last: '', st: 0 }); b += 2; }   // rapid burst is shorter now (was 1.5 bars + .2 s)
    else if (tok === 'BAL') { if (b + 2 > n) break; notes.push({ type: 'balloon', t: t, dur: bar * 1.6, need: 8, hits: 0, st: 0 }); b += 2; }
    else { PATS[tok].split('').forEach((c, s) => { if (c !== '-') notes.push({ type: c, t: t + s * beat / 2, st: 0 }); }); b += 1; }
  }
  const units = notes.reduce((a, x) => a + (x.type === 'rapid' || x.type === 'balloon' ? 3 : 1), 0);
  G.P[p].chopMax = units; G.P[p].chopPts = 0;
  return notes;
}
function insertChart(self, p) {
  const m = self.m, beat = self.beat, items = m.ins, notes = [];
  const GAPS = [2.8, 3.6, 3.2, 4.0, 3.0, 3.4], DURS = [1.2, 2.0, 1.0, 2.4, 1.6, 1.3];   // beats: every note has its own spacing and length
  let tb = 1.2;
  items.forEach(([label, side], i) => { notes.push({ type: 'hold', side, label, t: tb * beat, dur: beat * DURS[i % DURS.length], st: 0, pt: 0 }); tb += GAPS[i % GAPS.length]; });
  G.P[p].insMax = items.length; G.P[p].insPts = 0;
  return notes;
}
function seasonChart(self, p) {
  const m = self.m, beat = self.beat, notes = [], base = m.season.k;
  // every sprinkle differs in start, length and number of shakes (rate stays about 1.9 shakes per beat)
  [[1, 2.6, -1], [5, 4.0, 2], [11, 3.2, 0]].forEach(([st, dur, dk]) => notes.push({ type: 'shake', t: st * beat, dur: beat * dur, k: Math.max(3, base + dk), name: m.season.n, strokes: 0, over: 0, shown: false, st: 0 }));
  G.P[p].insMax += 3;
  return notes;
}

/* ---------- chopping fx: knife slash streak + impact ring + cut pieces flying off the board ---------- */
function chopFx(x, y, big) {
  if (typeof Juice !== 'undefined' && Juice.ok) {                  // new look: crescent slash + starburst + rays + rings + confetti (js/fx.js)
    Juice.hit(x, y, big, x < 1080);
    const cols = ['#F6F2E4', '#EDE3C8', '#7DBE5A', '#C94B3A', '#F2C94C'];
    for (let i = 0; i < (big ? 12 : 8); i++) Particles.list.push({ x: x + (Math.random() - .5) * 90, y, vx: (Math.random() - .5) * 560, vy: -300 - Math.random() * 520, g: 1900, r: 7 + Math.random() * 8, c: cols[(Math.random() * cols.length) | 0], life: .75, t: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 14 });
    return;
  }
  const a = (Math.random() < .5 ? -1 : 1) * (28 + Math.random() * 18);
  const s = el('div', 'slashfx', L.hud, '', { left: px(x - 230), top: px(y - 5) }); s.style.setProperty('--a', a + 'deg'); setTimeout(() => s.remove(), 360);
  const s2 = el('div', 'slashfx thin', L.hud, '', { left: px(x - 160), top: px(y + 16) }); s2.style.setProperty('--a', (a * -.6) + 'deg'); setTimeout(() => s2.remove(), 320);
  const r = el('div', 'impactring' + (big ? ' big' : ''), L.hud, '', { left: px(x - 70), top: px(y - 70) }); setTimeout(() => r.remove(), 420);
  for (let i = 0; i < 4; i++) { const t = el('div', 'tick', L.hud, '', { left: px(x), top: px(y) }); t.style.setProperty('--r', (i * 90 + 45 + Math.random() * 20) + 'deg'); setTimeout(() => t.remove(), 360); }
  const cols = ['#F6F2E4', '#EDE3C8', '#7DBE5A', '#C94B3A', '#F2C94C'];
  for (let i = 0; i < (big ? 12 : 8); i++) Particles.list.push({ x: x + (Math.random() - .5) * 90, y, vx: (Math.random() - .5) * 560, vy: -300 - Math.random() * 520, g: 1900, r: 7 + Math.random() * 8, c: cols[(Math.random() * cols.length) | 0], life: .75, t: 0, rot: Math.random() * 6, vr: (Math.random() - .5) * 14 });
}


/* the selected character swings the big knife; the cut piece flies to the pile on the right of the board */
const CUT_LOOK = { pork: ['sq', '#E39A9A'], paprika: ['sq', '#DB3E2E'], lettuce: ['sq', '#93CF5E'], tofu: ['sq', '#F6F0DE'], zucchini: ['disc', '#86C65B'], mackerel: ['sq', '#A9BDCB'], lemon: ['disc', '#F4D03F'] };
/* chopped pieces pile up as a big heap on the far right of the screen (pyramid rows, a bit of jitter) */
function pileSlot(n, p, nP) {
  const B = nP === 2 ? 4 : 7, sz = nP === 2 ? 62 : 80, cx = nP === 2 ? (p ? 1850 : 1600) : 1730, baseY = 812;
  let row = 0, left = n, cnt = B; while (left >= cnt && cnt > 1) { left -= cnt; cnt--; row++; }
  if (cnt <= 1 && left >= 1) { row += left; left = 0; cnt = 1; }                     // beyond the pyramid: keep stacking on top
  const jx = (Math.random() - .5) * 8, jy = (Math.random() - .5) * 6;
  return { x: cx + (left - (cnt - 1) / 2) * sz * .88 + jx, y: baseY - row * sz * .6 + jy, sz };
}
function chopRigHit(self, p) {
  const rig = self.rig && self.rig[p]; if (!rig || !rig.c) { if (rig) rig.pending = true; } else rig.c.chop();
  const m = self.m, k = m.need[(self.pile[p]) % m.need.length], look = CUT_LOOK[k] || CUT_LOOK.tofu, n = self.pile[p]++;
  const slot = pileSlot(n, p, self.nP), disc = look[0] === 'disc', w = Math.round(slot.sz * (disc ? 1.15 : 1)), h = Math.round(slot.sz * (disc ? .84 : .86));
  setTimeout(() => {
    const d = el('div', 'cpiece ' + look[0], L.hud, '', { left: px(930 + p * 70), top: px(640), background: look[1], width: px(w), height: px(h), margin: `${-h / 2}px 0 0 ${-w / 2}px`, zIndex: 25 + n }); d.style.setProperty('--r', ((Math.random() - .5) * 50) + 'deg');
    requestAnimationFrame(() => requestAnimationFrame(() => { d.style.left = px(slot.x); d.style.top = px(slot.y); d.style.transform = 'rotate(var(--r))'; }));
    setTimeout(() => { try { d.classList.add('land'); Particles.chips(slot.x, slot.y - 10, look[1], 3); } catch (e) { } }, 430);   // lands with a little bounce and puff
    self.els.push(d);
  }, 190);
}

/* ---------- 칼질·다지기 ---------- */
SCENES.chop = makeRhythm({
  bg: 'chop', intro: 'ins_chop', introArt: 'assets/sprites/chop_swing.webp', introArtCls: 'introart3', next: 'insert', keys: 'J = 오른손 칼질 · F = 왼손 칼질 (조이콘: 내려치기)',
  chart: chopChart,
  decorate(self) {
    self.els = []; self.rig = []; self.pile = [0, 0]; 
    const pos = self.nP === 2 ? [{ x: 850, y: 780, h: 460 }, { x: 1030, y: 780, h: 460 }] : [{ x: 940, y: 780, h: 500 }];
    for (let p = 0; p < self.nP; p++) { try { self.rig[p] = mountChar3d(G.char(p), { ...pos[p], yaw: Math.PI, knife: true }); } catch (e) { console.warn('3D unavailable', e); } }
  },
  frame(self, dt) { (self.rig || []).forEach(r => r && r.update(dt, false)); },
  leave(self) { (self.rig || []).forEach(r => r && r.dispose()); self.rig = []; },
  input(self, e) {
    if (e.type !== 'swing') return; const h = e.hand, p = h.player < 0 ? 0 : h.player; if (!self.notes[p]) return;
    const tn = now() - self.cs, notes = self.notes[p], side = h.side, s = G.P[p]; (self.lastSw = self.lastSw || {})[p + side] = tn;
    // rapid / balloon windows first
    const act = notes.find(n => (n.type === 'rapid' || n.type === 'balloon') && n.st < 2 && tn >= n.t - .06 && tn <= n.t + n.dur);
    if (act) {
      if (act.type === 'rapid') { if (act.last !== side) { act.last = side; act.hits++; chopFx(1080 + (side === 'L' ? -60 : 60), 650, false); chopRigHit(self, p); s.score += 120 + s.combo * 2; s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo); sfxSafe('rollhit'); sfxSafe('knife'); Particles.chips(1100, 640, '#9ad06a', 6); refreshScore(self.hud, p); self.shake(); } }
      else { act.hits++; sfxSafe('rollhit'); chopFx(1040 + Math.random() * 120, 650, false); chopRigHit(self, p); self.shake(); if (act.hits >= act.need) { act.st = 2; s.score += 1500; sfxSafe('pop'); Particles.confetti(1000, 700, 50); milestone('펑! +1500', p); s.combo++; refreshScore(self.hud, p); } }
      return;
    }
    /* hit window is lopsided on purpose: a swing is detected when the rotation STARTS, which is earlier than the strike the player aims at the beat,
       so early swings get more room (-.24 s) than late ones (+.17 s); that removed the "I played well but got MISS" cases */
    let best = null, bd = 1;
    notes.forEach(n => { if (n.st === 0 && n.type === side) { const d = tn - n.t; if (d >= -.30 && d <= .22 && Math.abs(d) < bd) { bd = Math.abs(d); best = n; } } });
    if (best) {
      const dd = tn - best.t; best.st = 1; const kind = (dd >= -.15 && dd <= .10) ? 'p' : 'g'; credit(p, kind); s.chopPts += kind === 'p' ? 1 : .6;
      sfxSafe('knife'); chopFx(1080 + (side === 'L' ? -60 : 60), 650, kind === 'p'); chopRigHit(self, p); popJudge(p, kind); hitFx(self.hud, p, kind); typeof Juice !== 'undefined' && Juice.hitNote(best.el); Particles.chips(1100, 640, ['#F2F2EA', '#3FA06A'][Math.random() < .5 ? 0 : 1], 10); self.shake(); refreshScore(self.hud, p);
      h.rumble && h.rumble(kind === 'p' ? .7 : .4, .3, 55);
    } else sfxSafe('swing');
  },
  update(self, tn, dt) {
    self.notes.forEach((notes, p) => {
      const hud = self.hud[p], s = G.P[p];
      notes.forEach(n => {
        const x = JX + (n.t - (tn)) * SPEED, w = (n.dur || 0) * SPEED;
        if (!n.el) {
          if (x > 1900) return;
          if (n.type === 'rapid') { n.el = el('div', 'rapid', hud.lane, '다다다! L+R 번갈아'); n.el.style.width = px(w); }
          else if (n.type === 'balloon') n.el = el('div', 'note B', hud.lane, String(n.need));
          else n.el = el('div', 'note ' + n.type, hud.lane, n.type);
          n.el.style.top = px(hud.y);
        }
        if (!n.el) return;
        if (n.type === 'rapid') { n.el.style.left = px(Math.max(x, JX)); n.el.style.width = px(Math.max(0, w - Math.max(0, JX - x))); n.el.classList.toggle('active', tn >= n.t && tn <= n.t + n.dur); if (tn > n.t + n.dur) { n.el.remove(); n.st = 2; } }
        else if (n.type === 'balloon') { n.el.style.left = px(Math.max(x, JX)); n.el.textContent = Math.max(0, n.need - n.hits); n.el.style.transform = 'scale(' + (1 - .58 * clamp(n.hits / n.need, 0, 1)).toFixed(3) + ')'; /* smaller with every chop */  if (tn > n.t + n.dur) { if (n.st !== 2) { s.combo = 0; refreshScore(self.hud, p); } n.el.remove(); n.st = 2; } else if (n.st === 2) n.el.classList.add('gone'); }
        else {
          n.el.style.left = px(x);
          if (n.st === 1) n.el.classList.add('gone');
          else if (n.st === 0 && tn - n.t > .22) { n.st = 3; console.info('[MISS chop]', n.type, 'thr', Math.round(((P.hands.find(x => x.side === n.type) || {}).swingThr || 0)), 'recentPeak', Math.round(((P.hands.find(x => x.side === n.type) || {}).recentPeak || 0)), 'last swing', (self.lastSw && self.lastSw[p + n.type] !== undefined) ? ((self.lastSw[p + n.type] - n.t).toFixed(3) + ' s from note') : 'none',);
            const lw = self.lastSw && self.lastSw[p + n.type], tried = lw !== undefined && Math.abs(lw - n.t) <= .5, off = tried ? lw - n.t : 0;          // did this hand swing anywhere near the note?
            credit(p, 'm'); if (tried) { popJudge(p, 'm', off < 0 ? `너무 빨라요 ${off.toFixed(2)}s` : `너무 늦어요 +${off.toFixed(2)}s`); sfxSafe('miss'); } refreshScore(self.hud, p); if (typeof Juice !== 'undefined' && tried) Juice.missNote(n.el); else n.el.style.opacity = .35; }          // notes nobody swung at expire quietly: no MISS text / sound, only the score and combo are affected
          if (x < 100) n.el.remove();
        }
      });
      if (!self.finalized) { /* chop stats are summarised after the stage */ }
    });
  },
  after(self) {
    self.notes.forEach((notes, p) => { const s = G.P[p]; notes.forEach(n => { if (n.type === 'rapid') s.chopPts += Math.min(3, n.hits * .4); if (n.type === 'balloon') s.chopPts += n.st === 2 && n.hits >= n.need ? 3 : 3 * (n.hits / n.need) * .6; }); });
  },
});
SCENES.chop.shake = function () { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); typeof Cine !== 'undefined' && Cine.tap(); };
// bind shake to the scene object itself (makeRhythm returns a fresh object per scene)
SCENES.chop.shake = SCENES.chop.shake.bind(SCENES.chop);

/* ---------- 재료 넣기 (hold ZL/ZR) ---------- */
SCENES.insert = makeRhythm({
  bg: 'insert', intro: 'ins_insert', introArt: 'assets/sprites/btn_press.webp', next: 'season', keys: 'K = 오른손 ZR(길게 눌렀다 떼기) · D = 왼손 ZL',
  chart: insertChart,
  input(self, e) {
    if (e.type !== 'down' && e.type !== 'up') return; if (!['ZL', 'ZR'].includes(e.btn)) return;
    const h = e.hand, p = h.player < 0 ? 0 : h.player; if (!self.notes[p]) return; const tn = now() - self.cs, side = e.btn === 'ZL' ? 'L' : 'R', s = G.P[p];
    if (e.type === 'down') {
      let best = null, bd = 1; self.notes[p].forEach(n => { if (n.st === 0 && n.side === side) { const d = Math.abs(tn - n.t); if (d < bd) { bd = d; best = n; } } });
      if (best && bd <= .22) { best.st = 1; best.pressDt = bd; best.pt = bd <= .1 ? .5 : .3; sfxSafe('grab'); h.rumble && h.rumble(.5, .3, 50); Particles.burst(JX, self.hud[p].y, '#FFE24A', 6); typeof Juice !== 'undefined' && Juice.tap(JX, self.hud[p].y, side === 'L' ? '#4E8EF7' : '#FF4F4F'); }
      else sfxSafe('swing');
    } else {
      const n = self.notes[p].find(x => x.st === 1 && x.side === side); if (!n) return; const d = tn - (n.t + n.dur);
      if (Math.abs(d) <= .3) { const kind = Math.abs(d) <= .1 && n.pt >= .5 ? 'p' : 'g'; n.pt += Math.abs(d) <= .1 ? .5 : .3; n.st = 2; s.insPts += n.pt; credit(p, kind); popJudge(p, kind); sfxSafe('plop'); hitFx(self.hud, p, kind); typeof Juice !== 'undefined' && Juice.hit(1010, 640, kind === 'p', side === 'L'); Particles.chips(1010, 640, '#F2B33A', 12); refreshScore(self.hud, p); h.rumble && h.rumble(.7, .5, 70); }
      else { n.st = 3; s.insPts += n.pt * .5; credit(p, 'm'); popJudge(p, 'm'); sfxSafe('miss'); refreshScore(self.hud, p); typeof Juice !== 'undefined' && Juice.missNote(n.el); }
    }
  },
  update(self, tn) {
    self.notes.forEach((notes, p) => {
      const hud = self.hud[p], s = G.P[p];
      notes.forEach(n => {
        const xs = JX + (n.t - tn) * SPEED, xe = JX + (n.t + n.dur - tn) * SPEED;
        if (!n.el) { if (xs > 1900) return; n.el = el('div', 'hold ' + n.side, hud.lane, `<div class="head">${n.side}</div>${n.label}<div class="end"></div>`); n.el.style.top = px(hud.y); }
        const left = n.st === 1 ? Math.max(JX, xs) : xs; n.el.style.left = px(left); n.el.style.width = px(Math.max(70, xe - left)); n.el.classList.toggle('press', n.st === 1);
        n.el.firstChild.style.left = '-50px';
        if (n.st === 0 && tn - n.t > .22) { n.st = 3; credit(p, 'm'); popJudge(p, 'm'); sfxSafe('miss'); refreshScore(self.hud, p); if (typeof Juice !== 'undefined') Juice.missNote(n.el); else n.el.style.opacity = .35; }
        if (n.st === 1 && tn > n.t + n.dur + .4) { n.st = 3; s.insPts += n.pt * .4; credit(p, 'm'); popJudge(p, 'm'); sfxSafe('miss'); refreshScore(self.hud, p); n.el.style.opacity = .35; }
        if (n.st === 2) { n.el.style.opacity = Math.max(0, 1 - (tn - n.t - n.dur) * 4); }
        if (xe < 40) n.el.remove();
      });
    });
  },
});

/* progress bar for one sprinkle: bar = 0 .. k+4 shakes; green band = the target (k .. k+1), red = too much */
function seasonMeterIdle(M) { M.zone.style.display = 'none'; M.red.style.display = 'none'; M.zone.style.width = '0'; M.red.style.width = '0'; M.mark.style.display = 'none'; M.fill.style.width = '0'; M.cnt.textContent = 0; M.goal.textContent = '-'; M.mt.classList.remove('ok', 'over'); }
function seasonMeterSet(M, n) {
  M.mark.style.display = ''; M.zone.style.display = ''; M.red.style.display = '';
  const span = n.k + 4, u = v => (v / span * 100).toFixed(2) + '%';
  M.zone.style.left = u(n.k); M.zone.style.width = u(2); M.red.style.left = u(n.k + 2); M.red.style.width = u(2);
  M.mark.style.left = u(n.k); M.goal.textContent = n.k; M.cnt.textContent = n.strokes;
  M.fill.style.width = u(Math.min(span, n.strokes));
  M.mt.classList.toggle('ok', n.strokes >= n.k && n.strokes <= n.k + 1); M.mt.classList.toggle('over', n.strokes > n.k + 1);
}
function tooSalty() {
  const im = el('img', 'toosalty', L.hud); im.src = 'assets/ui/too_salty.png'; setTimeout(() => im.remove(), 1700);
  stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); sfxSafe('nope'); setTimeout(() => sfxSafe('miss'), 120);
}

/* ---------- 양념 넣기 (shake) ---------- */
SCENES.season = makeRhythm({
  bg: 'season', intro: 'ins_season', introArt: 'assets/sprites/season_shake.webp', introArtCls: 'introart2', next: 'device', keys: '← → 번갈아 누르기 (조이콘: 오른손을 양옆으로 흔들기)',
  chart: seasonChart,
  decorate(self) {
    self.meter = [];
    self.hud.forEach((h, p) => {
      const mt = el('div', 'meter', L.hud, `<span class="l">흔든 횟수 <b class="cnt">0</b> / <b class="goal">-</b></span><span class="r">▼ 목표 구간</span><div class="bar"><div class="zone"></div><div class="red"></div><div class="fill"></div><div class="goalmark"><i>목표</i></div></div>`);
      if (p) mt.style.top = px(666); self.meter.push({ mt, fill: mt.querySelector('.fill'), cnt: mt.querySelector('.cnt'), goal: mt.querySelector('.goal'), zone: mt.querySelector('.zone'), red: mt.querySelector('.red'), mark: mt.querySelector('.goalmark') });
    });
    self.hud.forEach(h => { h.tr.style.width = '940px'; });
    self.meter.forEach(seasonMeterIdle);
    self.ing = [];
  },
  input(self, e) {
    if (e.type !== 'stroke') return; const h = e.hand, p = h.player < 0 ? 0 : h.player; const notes = self.notes[p]; if (!notes) return;
    const tn = now() - self.cs, n = notes.find(x => x.st === 1 && tn <= x.t + x.dur + .05); if (!n) return;
    n.strokes++; sfxSafe('sarak'); h.rumble && h.rumble(.3, .1, 35); typeof Juice !== 'undefined' && Juice.tap(950 + (n.strokes % 2 ? -26 : 26), 480, '#FFF3C2');
    for (let i = 0; i < 6; i++) Particles.list.push({ x: 930 + Math.random() * 40, y: 470, vx: 80 + Math.random() * 120, vy: 100 + Math.random() * 120, g: 900, r: 3 + Math.random() * 3, c: '#fff6e0', life: .7, t: 0, rot: 0, vr: 0, round: true });
    seasonMeterSet(self.meter[p], n);
    if (n.strokes > n.k + 1) {                                 // too much: points are taken away for every extra shake
      const s = G.P[p]; n.over++; s.score = Math.max(0, s.score - (n.over === 1 ? 300 : 150)); s.insPts = Math.max(0, s.insPts - .12); refreshScore(self.hud, p);
      if (!n.shown) { n.shown = true; tooSalty(); h.rumble && h.rumble(1, .6, 160); }
    }
  },
  update(self, tn) {
    self.notes.forEach((notes, p) => {
      const hud = self.hud[p], s = G.P[p];
      notes.forEach(n => {
        const xs = JX + (n.t - tn) * SPEED, w = n.dur * SPEED;
        if (!n.el) { if (xs > 1050) return; n.el = el('div', 'shakenote', hud.lane, `←  흔들기  →  &nbsp;${n.name} ${n.k}번`); n.el.style.top = px(hud.y); n.el.style.width = px(w); }
        const left = Math.max(JX, xs); n.el.style.left = px(left); n.el.style.width = px(Math.max(0, w - Math.max(0, JX - xs)));
        if (n.st === 0 && tn >= n.t) { n.st = 1; seasonMeterSet(self.meter[p], n); sfxSafe('blip', 1700); }
        if (n.st === 1 && tn > n.t + n.dur) {
          n.st = 2; const d = n.strokes, k = n.k; let kind = 'm';
          if (d >= k && d <= k + 1) kind = 'p'; else if ((d >= k - 2 && d < k) || (d > k + 1 && d <= k + 3)) kind = 'g';
          credit(p, kind); s.insPts += kind === 'p' ? 1 : kind === 'g' ? .6 : 0; popJudge(p, kind); refreshScore(self.hud, p); if (typeof Juice !== 'undefined' && kind !== 'm') { Juice.hit(1000, 650, kind === 'p', false); Juice.combo(self.hud[p].c, s.combo); }
          if (kind === 'm') { sfxSafe('miss'); if (d > k + 3 && !n.shown) { n.shown = true; tooSalty(); } } else { sfxSafe('perfect'); Particles.burst(1000, 650, '#FFE24A', 14); }
          setTimeout(() => { seasonMeterIdle(self.meter[p]); }, 900); n.el.style.opacity = .3;
        }
        if (xs + w < 0 && n.el) n.el.remove();
      });
    });
  },
});
