'use strict';
/* ===== DIOS device stage (oven dial / induction pot) · AI scan · wait · serve · result ===== */
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function scoreBoxTotal(p) {                                  // no argument: every player's board (scan / wait / serve); with p: just that player's
  const mk = q => { const h = hudBoard(q); hudSync(h, q); return h; };
  return p === undefined ? G.players().map(mk)[0] : mk(p);
}

/* HOW TO PLAY layer: everything already on screen (score board, banner, plate) is darkened, the card + its tag / A button / animation sit on the very top */
/* seconds counter (stopwatch + big number + 초 on ONE line), built from the supplied sticker; .tb = the number */
function timerChip() { const c = el('div', 'ovchip tchip', L.hud); c.innerHTML = `<img src="assets/ui/ov/timer.png?v=${window.__v}"><b>10</b><u>초</u>`; return c; }
/* top-left "LG ... 조리하기" sticker, placed to match the supplied screens (oven and induction are cut slightly differently) */
function addBanner(oven) { const b = el('img', 'ovbanner ' + (oven ? 'oven' : 'ind'), L.hud); b.src = `assets/ui/ov/banner_${oven ? 'oven' : 'ind'}.png?v=${window.__v}`; return b; }
function howLayer(text, gifSrc, gifCls) {
  L.hud.querySelectorAll('.ovbanner').forEach(b => b.remove());
  el('div', 'howtxt', L.popup, text); const g = el('img', gifCls, L.popup); g.src = gifSrc + '?v=' + window.__v;          // the plate (dimmed scene + card + tag + A button) is the background itself
}

/* ---------- device ---------- */
SCENES.device = {
  enter() {
    const m = G.menu; this.m = m; this.tok = Scene.token; this.list = G.players().slice(); this.pi = 0; this.oven = m.dev === 'oven';
    musicStopQuiet(); this.startPlayer();
  },
  startPlayer() {
    const p = this.list[this.pi]; this.p = p; this.phase = 'intro'; this.done = false; this.t = 0; clearLayer('scene', 'hud', 'popup'); hideCursors(); clearTimeout(this.to);
    if (this.oven) { this.ovenIntro(p); return; }
    this.indIntro(p); return;
    setBg(this.oven ? 'oven' : 'induction', { instant: true }); scoreBoxTotal();
    if (G.mode === 2) toast(`${p + 1}P 차례예요!`, 1600);
    fullImg(this.oven ? 'ins_oven' : 'ins_induction');
    this.ok = guard(.7); const tokD = Scene.token, pD = p; setTimeout(() => { if (sceneAlive(tokD) && this.phase === 'intro' && this.p === pD) this.begin(); }, 3000);   // the instruction leaves by itself after 3 s
    this.off && this.off();
    this.off = busOn(e => { if (this.phase === 'intro' && this.ok() && (e.type === 'down' || e.type === 'tap' || e.type === 'swing')) this.begin(); });
    setKeys(this.oven ? 'Q / E 또는 마우스 휠 = 손목 비틀기 (조이콘: 오른손 돌리기)' : 'D + K 동시에 꾹 = 냄비 들기 · 마우스로 옮기기 · 떼면 내려놓기');
  },
  async begin() {
    clearLayer('popup'); this.phase = 'centering'; this.t = 0; this.elapsed = 0; const tok0 = Scene.token;
    const hs = [P.hand(this.p, 'L'), P.hand(this.p, 'R')].filter(Boolean);
    if (!this.oven) { if (!(await centerSequence(hs, tok0))) return; }
    this.phase = 'play';
    if (this.oven) this.beginOven(); else this.beginInduction();
  },
  /* ----- oven ----- */
  beginOven() {
    const m = this.m, T = parseInt(m.ai.temp), hand = P.hand(this.p, 'R'); this.T = T; this.hand = hand; this.roll0 = hand.roll; this.v = 50; this.hold = 0; this.lastTick = 0; this.cur = 50;
    const d = el('div', 'dial', L.scene); this.dial = d;
    const svg = svgEl('svg', { viewBox: '0 0 620 620', width: 620, height: 620 }, d); this.svg = svg;
    const ang = v => -135 + v / 250 * 270, pt = (a, r) => [310 + r * Math.sin(a * Math.PI / 180), 310 - r * Math.cos(a * Math.PI / 180)];
    for (let v = 0; v <= 250; v += 10) { const a = ang(v), [x1, y1] = pt(a, v % 50 ? 262 : 252), [x2, y2] = pt(a, 276); svgEl('line', { x1, y1, x2, y2, stroke: '#9a9a9a', 'stroke-width': v % 50 ? 3 : 6, 'stroke-linecap': 'round' }, svg); }
    [0, 100, 200, 250].forEach(v => { const [x, y] = pt(ang(v), 218); el('div', 'num', d, String(v), { left: px(x), top: px(y) }); });
    const a1 = ang(T - 6), a2 = ang(T + 6), [sx, sy] = pt(a1, 236), [ex, ey] = pt(a2, 236);
    svgEl('path', { d: `M${sx} ${sy} A236 236 0 0 1 ${ex} ${ey}`, stroke: '#3FD16B', 'stroke-width': 30, fill: 'none', 'stroke-linecap': 'butt' }, svg);
    this.needle = svgEl('line', { x1: 310, y1: 310, x2: 310, y2: 90, stroke: '#222', 'stroke-width': 8, 'stroke-linecap': 'round' }, svg);
    svgEl('circle', { cx: 310, cy: 310, r: 42, fill: '#FF5A24', stroke: '#fff', 'stroke-width': 8 }, svg);
    this.temp = el('div', 'temp', d, '50<small>°C</small>');
    this.arrow = el('div', 'garrow', L.scene); this.arrow.innerHTML = `<svg width="2000" height="1125" viewBox="0 0 2000 1125"><path id="arr" d="M 700 330 A 440 440 0 0 1 1500 560" stroke="#3FD16B" stroke-width="36" fill="none" stroke-linecap="round"/><polygon id="arh" points="1370,570 1530,570 1450,660" fill="#3FD16B"/></svg>`;
    const hb = el('div', 'hbar', L.scene, '<i></i>'); this.hb = hb.firstChild; this.msg = el('div', 'hmsg w', L.scene, '아직 목표 온도에 도달하지 못했어요!');
    const rm = el('div', 'cur R', L.scene, 'R', { left: '1743px', top: '613px', zIndex: 31 }); this.rm = rm;
    this.ang = ang; sfxSafe('blip', 1000); this.hum = sfx.ovenOn && sfx.ovenOn();
  },
  /* ----- induction ----- */
  beginInduction() {
    const L_ = P.hand(this.p, 'L'), R_ = P.hand(this.p, 'R'); this.hL = L_; this.hR = R_; this.rest = { x: 750, y: 657 }; this.pos = { x: 750, y: 657 }; this.held = false; this.attempts = 0; this.res = null;
    this.sh = el('div', 'potshadow', L.scene); this.pot = el('img', 'pot', L.scene); this.pot.src = sprite('pot');
    this.cL = el('div', 'cur L', L.scene, 'L'); this.cR = el('div', 'cur R', L.scene, 'R');
    this.ring = { x: 1290, y: 657 }; this.msgEl = el('div', 'hmsg w', L.scene, '양손 뒷쪽 버튼을 눌러 냄비를 들어 주세요', { top: '985px' });
    this.place();
  },
  place() {
    const p = this.pos, lift = this.held ? 1 : 0; this.pot.style.left = px(p.x); this.pot.style.top = px(p.y - lift * 36); this.pot.classList.toggle('lift', !!lift);
    this.pot.style.transform = `scale(${1 + lift * .07})`; this.sh.style.left = px(p.x + lift * 14); this.sh.style.top = px(p.y + 190 + lift * 40); this.sh.style.opacity = this.held ? .55 : .9;
  },
  update(dt) {
    if (this.phase !== 'play' || this.done) return; this.elapsed += dt;
    if (this.oven) this.updOven2(dt); else this.updInd2(dt);
  },
  updOven(dt) {
    const h = this.hand, T = this.T;
    const target = clamp(50 + (h.roll - this.roll0) * 1.5, 0, 250); this.cur += (target - this.cur) * Math.min(1, dt * 12); const v = this.cur;
    const tick = Math.floor(v / 5); if (tick !== this.lastTick) { this.lastTick = tick; sfxSafe('dial'); h.rumble && h.rumble(.25, .05, 25); }
    this.needle.setAttribute('transform', `rotate(${this.ang(v)} 310 310)`); this.temp.innerHTML = `${Math.round(v)}<small>°C</small>`;
    const inz = Math.abs(v - T) <= 6; this.hold = inz ? this.hold + dt : Math.max(0, this.hold - dt * 1.5);
    this.hb.style.width = clamp(this.hold / 1.0 * 100, 0, 100) + '%';
    const ccw = v > T + 6; const ah = this.arrow.querySelector('#arh'), ar = this.arrow.querySelector('#arr');
    this.arrow.style.transform = ccw ? 'scaleX(-1)' : ''; this.arrow.style.transformOrigin = '1000px 0'; this.arrow.style.opacity = inz ? .25 : .95;
    this.msg.className = 'hmsg' + (inz ? '' : ' w'); this.msg.textContent = inz ? `${Math.max(0, 1 - this.hold).toFixed(1)}초만 더 유지!` : (v > T + 6 ? '너무 높아요! 반대로 돌려 주세요' : '아직 목표 온도에 도달하지 못했어요!');
    if (this.hold >= 1) this.finishDev(this.elapsed < 5 ? 20 : this.elapsed < 9 ? 17 : 14, this.elapsed < 5 ? 'PERFECT' : this.elapsed < 9 ? 'GREAT' : 'GOOD', Math.round(v));
    else if (this.elapsed > 16) this.finishDev(8, 'MISS', Math.round(v));
  },
  updInd(dt) {
    const L_ = this.hL, R_ = this.hR, both = !!(L_.btn.ZL && R_.btn.ZR);
    if (both && !this.held) { this.held = true; sfxSafe('grab'); L_.rumble && L_.rumble(.4, .2, 50); R_.rumble && R_.rumble(.4, .2, 50); }
    if (!both && this.held) { this.held = false; this.drop(); }
    if (this.held) {
      const mx = clamp((L_.pointer.x + R_.pointer.x) / 2, 430, 1570), my = clamp((L_.pointer.y + R_.pointer.y) / 2, 450, 880);
      this.pos.x += (mx - this.pos.x) * Math.min(1, dt * 14); this.pos.y += (my - this.pos.y) * Math.min(1, dt * 14);
      const dist = Math.hypot(this.pos.x - this.ring.x, this.pos.y - this.ring.y); this.msgEl.textContent = dist < 130 ? '지금 떼서 올려요!' : '인덕션 화구 위로 옮겨 주세요'; this.msgEl.className = 'hmsg' + (dist < 130 ? '' : ' w');
    }
    this.cL.style.left = px(this.held ? this.pos.x - 250 : L_.pointer.x); this.cL.style.top = px(this.held ? this.pos.y - 30 : L_.pointer.y);
    this.cR.style.left = px(this.held ? this.pos.x + 250 : R_.pointer.x); this.cR.style.top = px(this.held ? this.pos.y - 30 : R_.pointer.y);
    this.cL.classList.toggle('hover', this.held); this.cR.classList.toggle('hover', this.held);
    this.place(); if (this.elapsed > 22 && !this.done) this.finishDev(6, 'MISS', 0);
  },
  drop() {
    this.attempts++; const d = Math.hypot(this.pos.x - this.ring.x, this.pos.y - this.ring.y);
    if (d <= 60) { this.pos = { x: this.ring.x, y: this.ring.y }; this.place(); this.finishDev(20, 'PERFECT', 0); }
    else if (d <= 130) { this.pos = { x: this.ring.x, y: this.ring.y }; this.place(); this.finishDev(15, 'GOOD', 0); }
    else if (d <= 260) { this.pos = { x: this.ring.x, y: this.ring.y }; this.place(); this.finishDev(10, 'GOOD', 0); }
    else { sfxSafe('nope'); this.msgEl.textContent = '화구 위에 올려야 해요. 다시 들어 보세요!'; this.msgEl.className = 'hmsg w'; if (this.attempts >= 3) this.finishDev(6, 'MISS', 0); }
  },
  finishDev(pts, label, val) {
    if (this.done) return; this.done = true; const s = G.P[this.p]; s.devPts = pts; s.devLabel = label; s.devVal = val; this.hum && this.hum.stop && this.hum.stop();
    if (this.oven) { this.msg.className = 'hmsg'; this.msg.textContent = '성공!'; this.hb.style.width = '100%'; this.rm && this.rm.remove(); }
    else { const t = el('div', 'perfect', L.scene, label === 'MISS' ? 'MISS' : label); if (label === 'GOOD') t.style.color = '#8EE7FF'; sfxSafe('beep2'); this.hL.rumble && this.hL.rumble(.7, .4, 90); this.hR.rumble && this.hR.rumble(.7, .4, 90); this.msgEl.textContent = ''; }
    sfxSafe(label === 'MISS' ? 'miss' : 'milestone'); Particles.confetti(1000, 600, label === 'MISS' ? 0 : 30);
    const tok = Scene.token; setTimeout(() => {
      if (!sceneAlive(tok)) return;
      if (this.pi + 1 < this.list.length) { this.pi++; this.startPlayer(); } else go('scan');
    }, 1500);
  },
  exit() { this.off && this.off(); this.hum && this.hum.stop && this.hum.stop(); hideCursors(); clearTimeout(this.to); },
  /* ===== induction (v2): intro -> HOW TO PLAY -> carry the pot to the flex burner (10 s) -> Complete / Miss / Time Over + score stamp ===== */
  async indIntro(p) {
    const tok = Scene.token; this.phase = 'intro'; this.pts0 = G.P[p].score; this.d0 = null;
    setBg('ov/ind_intro', { instant: true }); addBanner(false); this.hud = scoreBoxTotal(p);
    if (G.mode === 2) toast(`${p + 1}P 차례예요!`, 1600);
    sfxSafe('blip', 1000); await sleep(1600); if (!sceneAlive(tok) || this.p !== p) return;
    this.indHow(p);
  },
  indHow(p) {
    const tok = Scene.token; this.phase = 'how'; setBg('ov/how_ind', { instant: true }); this.hud.style.opacity = .35; howLayer('양손 조이콘 뒷버튼을 눌러 뚝배기를 인덕션에 올려요!', 'assets/sprites/btn_press.webp', 'ihowgif'); this.ok = guard(.7); sfxSafe('pickBig', 1);
    const go_ = () => { if (this.phase !== 'how') return; this.indBegin(p); };
    this.off && this.off(); this.off = busOn(e => { if (this.phase === 'how' && this.ok() && (e.type === 'down' || e.type === 'tap' || e.type === 'swing')) go_(); });
    this.to = setTimeout(() => { if (sceneAlive(tok) && this.phase === 'how' && this.p === p) go_(); }, 7000);
    setKeys('D + K 동시에 꾹 = 뚝배기 들기 · 마우스로 옮기기 · 떼면 내려놓기');
  },
  async indBegin(p) {                                      // both Joy-Cons are pointed at the screen centre (banner + 3-2-1) before the pot can be moved
    clearTimeout(this.to); this.off && this.off(); this.off = null; this.phase = 'centering'; const tok0 = Scene.token;
    clearLayer('scene', 'hud', 'popup'); setBg('ov/ind_play', { instant: true }); this.hud = scoreBoxTotal(p);
    const hs = [P.hand(p, 'L'), P.hand(p, 'R')].filter(Boolean);
    if (!(await centerSequence(hs, tok0))) return;
    this.indBegin2(p);
  },
  indBegin2(p) {
    clearTimeout(this.to); this.off && this.off(); this.off = null; this.phase = 'play'; this.done = false; this.elapsed = 0;
    clearLayer('scene', 'hud', 'popup'); setBg('ov/ind_play', { instant: true }); this.hud = scoreBoxTotal(p);
    this.hL = P.hand(p, 'L'); this.hR = P.hand(p, 'R'); this.rest = { x: 572, y: 548 }; this.pos = { x: 572, y: 548 }; this.tgt = { x: 1290, y: 485 }; this.held = false; this.hold = 0; this.TL = 10; this.NEEDI = 1.0; this.inRing = false;
    const S = L.scene, svg = svgEl('svg', { viewBox: '0 0 2000 1125', class: 'ovsvg' }, S), T = this.tgt; this.svg = svg;
    svgEl('circle', { cx: T.x, cy: T.y, r: 212, fill: 'rgba(14,60,38,.55)', stroke: '#1f7a45', 'stroke-width': 20 }, svg);
    svgEl('circle', { cx: T.x, cy: T.y, r: 165, fill: 'none', stroke: '#fff', 'stroke-width': 5, 'stroke-dasharray': '30 20', 'stroke-linecap': 'round' }, svg);
    this.prog = svgEl('path', { d: '', stroke: '#3DD16F', 'stroke-width': 24, fill: 'none', 'stroke-linecap': 'round' }, svg);
    this.guide = svgEl('path', { d: '', stroke: '#fff', 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round', 'stroke-dasharray': '0 31' }, svg); this.chev = svgEl('path', { d: 'M -26 -34 L 8 0 L -26 34', stroke: '#fff', 'stroke-width': 17, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    el('div', 'ovlbl', S, '여기에 올려요!');
    this.shadow = el('div', 'potshadow', S); this.pot = el('img', 'pot ipot', S); this.pot.src = sprite('pot');
    this.hhL = el('div', 'ovh', S); this.hhR = el('div', 'ovh', S);
    this.mL = mkImg(p, 'L', S, .5); this.mR = mkImg(p, 'R', S, .5); this.hintT = 0;
    this.bub = el('div', 'ovbub', S, '<i>✦</i><span>L · R을 손잡이에 맞추고 뒷버튼을 눌러요!</span>');
    this.indChip(); this.indPlace(); sfxSafe('blip', 1400);
  },
  indChip() { this.chip = timerChip(); this.tb = this.chip.querySelector('b'); },
  indPlace() {
    const p = this.pos, lift = this.held ? 1 : 0, pw = 420;
    this.pot.style.left = px(p.x); this.pot.style.top = px(p.y - lift * 30); this.pot.style.width = px(pw); this.pot.style.margin = `${-pw * .43}px 0 0 ${-pw / 2}px`; this.pot.style.transform = `scale(${1 + lift * .06})`;
    this.shadow.style.left = px(p.x + lift * 12); this.shadow.style.top = px(p.y + 170 + lift * 30); this.shadow.style.opacity = this.held ? .5 : .85;
    const sim = this.hL && this.hL.kind === 'sim', Lp = this.hL ? this.hL.pointer : p, Rp = this.hR ? this.hR.pointer : p, hy = p.y - lift * 30;
    this.hhL.style.cssText = `left:${p.x - 250}px;top:${hy}px;opacity:${this.held ? 0 : 1}`; this.hhR.style.cssText = `left:${p.x + 250}px;top:${hy}px;opacity:${this.held ? 0 : 1}`;
    if (this.held) { this.mL.style.left = px(p.x - 271); this.mL.style.top = px(hy); this.mR.style.left = px(p.x + 271); this.mR.style.top = px(hy); }
    else { this.mL.style.left = px(Lp.x); this.mL.style.top = px(Lp.y); this.mR.style.left = px(Rp.x); this.mR.style.top = px(Rp.y); }
    this.hovL = sim ? Math.hypot((Lp.x + Rp.x) / 2 - p.x, (Lp.y + Rp.y) / 2 - p.y) < 300 : Math.hypot(Lp.x - (p.x - 250), Lp.y - p.y) < 130;
    this.hovR = sim ? this.hovL : Math.hypot(Rp.x - (p.x + 250), Rp.y - p.y) < 130;
    this.mL.classList.toggle('on', this.held || this.hovL); this.mR.classList.toggle('on', this.held || this.hovR); this.hhL.classList.toggle('hit', this.hovL); this.hhR.classList.toggle('hit', this.hovR);
    // dotted guide from the pot's right side towards the ring + chevron
    const T = this.tgt, dx = T.x - p.x, dy = T.y - p.y, dist = Math.hypot(dx, dy), ux = dx / (dist || 1), uy = dy / (dist || 1);
    const show = !this.inRing && dist > 260, sx = p.x + ux * 290, sy = p.y + uy * 290 + 8, ex = T.x - ux * 235, ey = T.y - uy * 235;
    this.guide.setAttribute('d', show && dist > 560 ? `M${sx} ${sy} L${ex} ${ey}` : ''); this.guide.setAttribute('opacity', show ? 1 : 0);
    this.chev.setAttribute('transform', `translate(${T.x - ux * 215} ${T.y - uy * 215}) rotate(${Math.atan2(uy, ux) * 180 / Math.PI})`); this.chev.setAttribute('opacity', show ? 1 : 0);
  },
  updInd2(dt) {
    const L_ = this.hL, R_ = this.hR, both = !!(L_ && R_ && L_.btn.ZL && R_.btn.ZR);
    if (both && !this.held) {
      if (this.hovL && this.hovR) { this.held = true; sfxSafe('grab'); L_.rumble && L_.rumble(.4, .2, 50); R_.rumble && R_.rumble(.4, .2, 50); this.bub.querySelector('span').textContent = '그대로 오른쪽 플렉스 화구로 옮겨요!'; }
      else if (performance.now() - this.hintT > 1500) { this.hintT = performance.now(); sfxSafe('nope'); this.bub.querySelector('span').textContent = '먼저 L · R 포인터를 뚝배기 양쪽 손잡이에 맞춰요!'; }
    }
    if (!both && this.held) { this.held = false; this.indDrop(); if (this.done) return; }
    if (this.held) {
      const mx = clamp((L_.pointer.x + R_.pointer.x) / 2, 430, 1570), my = clamp((L_.pointer.y + R_.pointer.y) / 2, 430, 880);
      this.pos.x += (mx - this.pos.x) * Math.min(1, dt * 14); this.pos.y += (my - this.pos.y) * Math.min(1, dt * 14);
    }
    const T = this.tgt, d = Math.hypot(this.pos.x - T.x, this.pos.y - T.y); this.inRing = this.held && d <= 150;
    this.hold = this.inRing ? this.hold + dt : Math.max(0, this.hold - dt * 2); const k = clamp(this.hold / this.NEEDI, 0, 1);
    const a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * Math.min(.999, k); this.prog.setAttribute('d', k > .01 ? `M${T.x + 212 * Math.cos(a0)} ${T.y + 212 * Math.sin(a0)} A212 212 0 ${k > .5 ? 1 : 0} 1 ${T.x + 212 * Math.cos(a1)} ${T.y + 212 * Math.sin(a1)}` : '');
    if (!this.held && this.hovL && this.hovR) this.bub.querySelector('span').textContent = '지금 뒷버튼을 눌러 뚝배기를 들어요!';
    this.bub.style.opacity = this.inRing ? 0 : 1; this.indPlace();
    const left = Math.max(0, this.TL - this.elapsed); this.tb.textContent = String(Math.ceil(left)).padStart(2, '0');
    if (this.hold >= this.NEEDI) this.indFinish('ok', d); else if (left <= 0) this.indFinish('time', d);
  },
  indDrop() { const d = Math.hypot(this.pos.x - this.tgt.x, this.pos.y - this.tgt.y); if (d <= 220) this.indFinish('ok', d); else this.indFinish('miss', d); },
  indFinish(kind, d) {
    if (this.done) return; this.done = true; const p = this.p, s = G.P[p];
    let pts, lab, dev, devLabel, stampKind;
    if (kind === 'ok') { const perf = d <= 60, good = d <= 120; pts = perf ? 3000 : good ? 2000 : 1000; lab = perf ? 'PERFECT FIT' : good ? 'GOOD FIT' : 'FIT'; dev = perf ? 20 : good ? 16 : 12; devLabel = perf ? 'PERFECT' : 'GOOD'; this.pos = { x: this.tgt.x, y: this.tgt.y - 14 }; this.held = false; this.indPlace(); this.prog.setAttribute('d', ''); }
    else if (kind === 'miss') { pts = 0; lab = 'COMBO RESET'; dev = 4; devLabel = 'MISS'; s.combo = 0; this.chip.classList.add('bad'); }
    else { pts = 0; lab = 'TOO SLOW'; dev = 4; devLabel = 'MISS'; this.chip.classList.add('out'); }
    this.held = false; s.devPts = dev; s.devLabel = devLabel; s.devVal = 0; s.score += pts;
    const geo = { ok: ['b_complete', 500, 387, 980], miss: ['b_miss', 517, 382, 1020], time: ['b_time', 546, 357, 899] }[kind], stamp = { ok: 's_perfect', miss: 's_reset', time: 's_not' }[kind];
    this.mL.remove(); this.mR.remove(); this.bub.remove(); const bn = el('img', 'ovban', L.popup); bn.src = `assets/ui/ov/${geo[0]}.png?v=${window.__v}`; Object.assign(bn.style, { left: geo[1] + 'px', top: geo[2] + 'px', width: geo[3] + 'px' });
    if (kind === 'miss') bn.style.filter = 'drop-shadow(0 0 24px rgba(120,90,200,.7))';
    const st = el('div', 'ovstamp', L.popup); st.innerHTML = `<img src="assets/ui/ov/${stamp}.png?v=${window.__v}"><div class="n">+${fmt(pts)}</div><div class="l">${lab}</div>`;
    if (kind === 'ok') { sfxSafe('milestone'); sfxSafe('tang'); Particles.confetti(1290, 480, 90, 1.1); P.all().forEach(h => h.rumble && h.rumble(.9, .6, 160)); }
    else { sfxSafe('miss'); P.all().forEach(h => h.rumble && h.rumble(.6, .4, 120)); }
    const t0 = performance.now(), a = this.pts0, b = s.score; this.hud.c.textContent = `×${s.combo} COMBO`;
    const tickUp = () => { const k = Math.min(1, (performance.now() - t0) / 900); this.hud.b.textContent = fmt(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1 && this.hud.isConnected) requestAnimationFrame(tickUp); }; setTimeout(tickUp, 450);
    const tok = Scene.token; setTimeout(() => { if (!sceneAlive(tok)) return; if (this.pi + 1 < this.list.length) { this.pi++; this.startPlayer(); } else go('scan'); }, 3200);
  },
  /* ===== oven (v2): intro -> HOW TO PLAY -> dial (10 s) -> Complete / Overheat / Time Over + score stamp ===== */
  async ovenIntro(p) {
    const tok = Scene.token; this.phase = 'intro'; this.pts0 = G.P[p].score;
    setBg('ov/intro', { instant: true }); addBanner(true); this.hud = scoreBoxTotal(p);
    if (G.mode === 2) toast(`${p + 1}P 차례예요!`, 1600);
    sfxSafe('blip', 1000); await sleep(1600); if (!sceneAlive(tok) || this.p !== p) return;
    this.ovenHow(p);
  },
  ovenHow(p) {
    const tok = Scene.token; this.phase = 'how'; setBg('ov/how_oven', { instant: true }); this.hud.style.opacity = .35; howLayer('오른팔을 크게 원을 그리며 다이얼을 돌려요!', 'assets/sprites/dial_move.webp', 'ohowgif'); this.ok = guard(.7); sfxSafe('pickBig', 1);
    const go_ = () => { if (this.phase !== 'how') return; this.ovenBegin(p); };
    this.off && this.off(); this.off = busOn(e => { if (this.phase === 'how' && this.ok() && (e.type === 'down' || e.type === 'tap' || e.type === 'swing')) go_(); });
    this.to = setTimeout(() => { if (sceneAlive(tok) && this.phase === 'how' && this.p === p) go_(); }, 7000);   // leaves by itself
    setKeys('마우스로 크게 원 그리기 (시계 방향 = 온도 올리기) · Q / E 휠 = 비틀기 · A = 시작');
  },
  async ovenBegin(p) {                                      // the dial hand is pointed at the screen centre first, so the circles are drawn around the middle
    clearTimeout(this.to); this.off && this.off(); this.off = null; this.phase = 'centering'; const tok0 = Scene.token;
    clearLayer('scene', 'hud', 'popup'); setBg('ov/dial'); this.hud = scoreBoxTotal(p);
    const hs = [P.hand(p, 'L'), P.hand(p, 'R')].filter(Boolean);
    if (!(await centerSequence(hs, tok0))) return;
    this.ovenBegin2(p);
  },
  ovenBegin2(p) {
    clearTimeout(this.to); this.off && this.off(); this.off = null; this.phase = 'play'; this.done = false; this.elapsed = 0;
    clearLayer('scene', 'hud', 'popup'); setBg('ov/dial'); this.hud = scoreBoxTotal(p);
    const m = this.m, T = parseInt(m.ai.temp), hand = P.hand(p, 'R'); this.T = T; this.hand = hand; this.roll0 = hand ? hand.roll : 0; this.cur = 50; this.hold = 0; this.best = 0; this.lastTick = 0; this.over = 0; this.TL = 10; this.NEED = 1.5;
    this.cc = null; this.prevA = null; this.circ = 0; hand && showCursors([hand]);                       // the dial follows big arm circles: the pointer's angle around its own moving centre is accumulated
    this.buildDial(T); this.hum = sfx.ovenOn && sfx.ovenOn(); sfxSafe('blip', 1400);
  },
  buildDial(T) {
    const CX = 1000, CY = 600, RC = 217, SW = 54, svg = svgEl('svg', { viewBox: '0 0 2000 1125', class: 'ovsvg' }, L.scene); this.svg = svg;
    const ang = v => -135 + v / 250 * 270, pt = (a, r) => [CX + r * Math.sin(a * Math.PI / 180), CY - r * Math.cos(a * Math.PI / 180)];
    const arc = (v0, v1, r) => { const a0 = ang(v0), a1 = ang(v1), [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
    this.arc = arc; this.ang = ang; this.pt = pt;
    const defs = svgEl('defs', {}, svg); defs.innerHTML = `<radialGradient id="kg" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="#5a5860"/><stop offset="1" stop-color="#222125"/></radialGradient><radialGradient id="kg2" cx="42%" cy="34%" r="75%"><stop offset="0" stop-color="#3b3a40"/><stop offset="1" stop-color="#1c1c1f"/></radialGradient>`;
    svgEl('circle', { cx: CX, cy: CY, r: 255, fill: 'rgba(18,18,20,.92)' }, svg);
    svgEl('path', { d: arc(0, 250, RC), stroke: '#3a3436', 'stroke-width': SW, fill: 'none', 'stroke-linecap': 'round' }, svg);
    this.fill = svgEl('path', { d: arc(0, 50, RC), stroke: '#FF9F3F', 'stroke-width': SW, fill: 'none', 'stroke-linecap': 'round' }, svg);
    svgEl('path', { d: arc(T - 6, T + 6, RC), stroke: '#3DCF6B', 'stroke-width': SW, fill: 'none', 'stroke-linecap': 'butt' }, svg);
    svgEl('path', { d: arc(T - 8, T + 8, 252), stroke: '#fff', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round', opacity: .9 }, svg);
    this.hold1 = svgEl('path', { d: arc(T - 8, T - 8 + 0.01, 252), stroke: '#FFE820', 'stroke-width': 9, fill: 'none', 'stroke-linecap': 'round' }, svg);
    for (let v = 0; v <= 250; v += 10) { const major = v % 50 === 0, [x1, y1] = pt(ang(v), major ? 262 : 268), [x2, y2] = pt(ang(v), major ? 284 : 276); svgEl('line', { x1, y1, x2, y2, stroke: major ? '#fff' : '#8a8a8a', 'stroke-width': major ? 6 : 3, 'stroke-linecap': 'round', opacity: major ? 1 : .8 }, svg); }
    [0, 50, 100, 150, 200, 250].forEach(v => { const [x, y] = pt(ang(v), 312), t = svgEl('text', { x, y: y + 14, 'text-anchor': 'middle', fill: '#f2f2f2', 'font-size': 40, 'font-family': 'Baloo 2, sans-serif', 'font-weight': 800 }, svg); t.textContent = v; });
    svgEl('circle', { cx: CX, cy: CY, r: 190, fill: '#131315' }, svg); svgEl('circle', { cx: CX, cy: CY, r: 150, fill: 'url(#kg)', stroke: '#101012', 'stroke-width': 4 }, svg);
    svgEl('circle', { cx: CX, cy: CY, r: 120, fill: 'url(#kg2)', stroke: '#505058', 'stroke-width': 3, opacity: .95 }, svg);
    this.needle = svgEl('line', { x1: CX, y1: CY - 66, x2: CX, y2: CY - 134, stroke: '#3DCF6B', 'stroke-width': 13, 'stroke-linecap': 'round' }, svg);
    this.temp = el('div', 'ovtemp', L.scene, '50°C'); this.tag = el('div', 'ovtag', L.scene, `목표 ${T}°C`); this.rm = el('div', 'ovr', L.scene, 'R');
    this.chip = timerChip(); this.tb = this.chip.querySelector('b');
    this.setDial(50);
  },
  setDial(v) {
    const T = this.T; this.fill.setAttribute('d', this.arc(0, clamp(v, 0.5, 250), 217)); this.fill.setAttribute('stroke', v >= T + 32 ? '#FF3B30' : '#FF9F3F');
    const a = this.ang(clamp(v, 0, 275)); this.needle.setAttribute('transform', `rotate(${a} 1000 600)`); this.needle.setAttribute('stroke', v >= T + 32 ? '#FF3B30' : '#3DCF6B');
    const inz = Math.abs(v - T) <= 6; this.temp.textContent = Math.round(v) + '°C'; this.temp.className = 'ovtemp' + (v > T + 6 ? ' hi' : inz ? '' : ' lo');
  },
  updOven2(dt) {
    const h = this.hand, T = this.T;
    const hp = h && h.pointer;
    if (hp) {                                              // draw big circles with the arm: clockwise = hotter, counter-clockwise = cooler
      if (!this.cc) this.cc = { x: hp.x, y: hp.y };
      const k = Math.min(1, dt / .8); this.cc.x += (hp.x - this.cc.x) * k; this.cc.y += (hp.y - this.cc.y) * k;
      const dx = hp.x - this.cc.x, dy = hp.y - this.cc.y;
      if (Math.hypot(dx, dy) > 70) { const th = Math.atan2(dy, dx); if (this.prevA !== null) { let d = th - this.prevA; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.circ = clamp(this.circ + clamp(d, -1.2, 1.2) * 180 / Math.PI, -150, 700); } this.prevA = th; }
      else this.prevA = null;
    }
    const rollTerm = h && h.kind === 'sim' ? (h.roll - this.roll0) * 1.6 : 0;          // keyboard / wheel still works without a Joy-Con
    const tgt = clamp(50 + this.circ * .32 + rollTerm, 0, 270); this.cur += (tgt - this.cur) * Math.min(1, dt * 12); const v = this.cur;
    const tick = Math.floor(v / 5); if (tick !== this.lastTick) { this.lastTick = tick; sfxSafe('dial'); h && h.rumble && h.rumble(.25, .05, 25); }
    this.setDial(v);
    const inz = Math.abs(v - T) <= 6; this.hold = inz ? this.hold + dt : Math.max(0, this.hold - dt * 1.5); this.best = Math.max(this.best, this.hold);
    const k = clamp(this.hold / this.NEED, 0, 1); this.hold1.setAttribute('d', this.arc(T - 8, T - 8 + Math.max(.01, 16 * k), 252));
    const left = Math.max(0, this.TL - this.elapsed); this.tb.textContent = String(Math.ceil(left)).padStart(2, '0');
    this.over = v >= T + 32 ? this.over + dt : 0;
    if (this.hold >= this.NEED) this.ovenFinish('ok', v);
    else if (this.over > .25) this.ovenFinish('hot', v);
    else if (left <= 0) this.ovenFinish('time', v);
  },
  ovenFinish(kind, v) {
    if (this.done) return; this.done = true; const p = this.p, s = G.P[p]; this.hum && this.hum.stop && this.hum.stop(); hideCursors();
    const r = clamp(this.best / this.NEED, 0, 1); let pts, lab, dev, devLabel;
    if (kind === 'ok') { pts = 3000; lab = 'PERFECT HOLD'; dev = 20; devLabel = 'PERFECT'; }
    else if (kind === 'hot') { pts = 0; lab = 'COMBO RESET'; dev = 4; devLabel = 'MISS'; s.combo = 0; }
    else { pts = 500 + Math.round(r * 20) * 100; lab = r >= .6 ? 'ALMOST' : 'NOT ENOUGH'; dev = Math.round(8 + r * 8); devLabel = r >= .5 ? 'GOOD' : 'MISS'; this.chip.classList.add('out'); }
    s.devPts = dev; s.devLabel = devLabel; s.devVal = Math.round(v); s.score += pts;
    const geo = { ok: ['b_complete', 500, 387, 980], hot: ['b_over', 604, 341, 815], time: ['b_time', 546, 357, 899] }[kind], stamp = { ok: 's_perfect', hot: 's_reset', time: 's_not' }[kind];
    this.rm && this.rm.remove(); const bn = el('img', 'ovban', L.popup); bn.src = `assets/ui/ov/${geo[0]}.png?v=${window.__v}`; Object.assign(bn.style, { left: geo[1] + 'px', top: geo[2] + 'px', width: geo[3] + 'px' });
    const st = el('div', 'ovstamp', L.popup); st.innerHTML = `<img src="assets/ui/ov/${stamp}.png?v=${window.__v}"><div class="n">+${fmt(pts)}</div><div class="l">${lab}</div>`;
    if (kind === 'ok') { sfxSafe('milestone'); sfxSafe('tang'); Particles.confetti(1000, 560, 90, 1.1); P.all().forEach(h => h.rumble && h.rumble(.9, .6, 160)); }
    else if (kind === 'hot') { sfxSafe('miss'); sfxSafe('bang3'); stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 500); }
    else { sfxSafe('miss'); }
    // score counts up on the board
    const t0 = performance.now(), a = this.pts0, b = s.score; this.hud.c.textContent = `×${s.combo} COMBO`;
    const tickUp = () => { const k = Math.min(1, (performance.now() - t0) / 900); this.hud.b.textContent = fmt(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1 && this.hud.isConnected) requestAnimationFrame(tickUp); }; setTimeout(tickUp, 450);
    const tok = Scene.token; setTimeout(() => {
      if (!sceneAlive(tok)) return;
      if (this.pi + 1 < this.list.length) { this.pi++; this.startPlayer(); } else go('scan');
    }, 3200);
  },
};

/* the player's character-shaped L / R pointer marker (assets/ui/mk_<char>_<L|R>.png) */
const MK_SIZE = { chick: [258, 245], rabbit: [178, 308], cat: [259, 263], croc: [290, 217], frog: [196, 278] };
function mkImg(p, side, parent, k) { const id = G.char(p).id, sz = MK_SIZE[id], i = el('img', 'mk2 ' + side, parent); i.src = `assets/ui/mk_${id}_${side}.png?v=${window.__v}`; i.style.width = px(Math.round(sz[0] * k)); i.style.height = px(Math.round(sz[1] * k)); return i; }
/* one rigged 3D character standing at a stage position (feet x,y in stage px, height h px), on its own transparent canvas */
function mountChar3d(ch, o) {
  const T = THREE, cv = document.createElement('canvas'); cv.className = 'c3d ovcv'; L.scene.appendChild(cv);
  const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true }); R.setPixelRatio(2); R.setSize(2000, 1125, false); cv.style.width = '2000px'; cv.style.height = '1125px'; R.setClearColor(0, 0);
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 2000 / 1125, .1, 60); cam.position.set(0, 1.55, 9.3); cam.lookAt(0, 1.3, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const hemi = new T.HemisphereLight(0xffffff, 0xffe9dc, .6); sc.add(hemi); sc.add(new T.AmbientLight(0xffffff, .26)); const dl = new T.DirectionalLight(0xffffff, .36); dl.position.set(-3, 6, 6); sc.add(dl);
  const rim = new T.DirectionalLight(0xff4f99, 0); rim.position.set(2.5, 3.5, -5); sc.add(rim);   // coloured rim light, driven by js/cine.js (off by default)
  const camBase = cam.position.clone();
  const proj = (x, y) => { const v = new T.Vector3(x, y, 0).project(cam); return [(v.x + 1) / 2 * 2000, (1 - v.y) / 2 * 1125]; };
  const [px0, py0] = proj(0, 0), [px1] = proj(1, 0), [, py2] = proj(0, 1), ux = px1 - px0, uy = py0 - py2;
  const holder = new T.Group(); holder.position.set((o.x - px0) / ux, (py0 - o.y) / uy, 0); sc.add(holder);
  const k0 = o.h / (CHAR3D.TARGET_H * uy), obj = { dead: false, t: 0, cam, view: { x: 0, y: 0, z: 0, roll: 0 }, lights: { dl, rim, hemi, tmp: new T.Color() } };
  CHAR3D.load(ch).then(c => { if (obj.dead) return; const h = new T.Group(); h.add(c.root); holder.add(h); obj.c = c; obj.h = h; if (o.knife && c.setKnife) c.setKnife(true); if (obj.pending) { obj.pending = false; c.chop && c.chop(); } }).catch(e => console.warn('glb failed', e));
  obj.update = (dt, happy) => {
    if (obj.c) { obj.t += dt; const k = Math.min(1, obj.t / .5), back = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2); obj.h.scale.setScalar(k0 * (.4 + .6 * back)); obj.h.rotation.y = (o.yaw !== undefined ? o.yaw + .08 : -.35) + Math.sin(obj.t * .8) * (o.yaw !== undefined ? .03 : .12); obj.c.tick(dt, 0, happy); }
    const vw = obj.view; if (vw.x || vw.y || vw.z || vw.roll || obj.viewOn) { obj.viewOn = !!(vw.x || vw.y || vw.z || vw.roll); cam.position.set(camBase.x + vw.x, camBase.y + vw.y, camBase.z + vw.z); cam.lookAt(0, 1.3, 0); if (vw.roll) cam.rotateZ(vw.roll); }   // camera move from js/cine.js
    R.render(sc, cam);
  };
  obj.dispose = () => { obj.dead = true; try { R.dispose(); } catch (e) { } cv.remove(); };
  return obj;
}

/* ---------- AI scan ---------- */
SCENES.scan = {
  async ovenCard(tok) {
    const m = G.menu; musicStopQuiet(); setBg('ov/card_bg', { instant: true }); addBanner(true); this.hud = scoreBoxTotal();
    const card = el('div', 'ovcard', L.scene); card.innerHTML = `<img src="assets/ui/ov/card_analyze_gd.png?v=${window.__v}"><div class="pc">0%</div><div class="bar"><i></i></div>`;
    const pc = card.querySelector('.pc'), bar = card.querySelector('.bar i'); sfxSafe('blip', 1200);
    await sleep(700); if (!sceneAlive(tok)) return;
    const t0 = performance.now(), D = 3200; let lastTen = 0;
    await new Promise(res => { const run = () => { if (!sceneAlive(tok)) return res(); const k = Math.min(1, (performance.now() - t0) / D), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, pct = Math.round(e * 100);
      pc.textContent = pct + '%'; bar.style.width = pct + '%'; const ten = Math.floor(pct / 10); if (ten !== lastTen) { lastTen = ten; sfxSafe('blip', 900 + ten * 90); }
      if (k < 1) requestAnimationFrame(run); else res(); }; run(); });
    if (!sceneAlive(tok)) return; sfxSafe('ding'); await sleep(450); if (!sceneAlive(tok)) return;
    card.classList.add('out'); await sleep(260); if (!sceneAlive(tok)) return; card.remove();
    const done = el('div', 'ovdone', L.scene); done.innerHTML = `<img src="assets/ui/ov/card_done_gd.png?v=${window.__v}">`;
    sfxSafe('milestone'); sfxSafe('tang'); Particles.confetti(1500, 520, 70, 1); P.all().forEach(h => h.rumble && h.rumble(.8, .5, 140));
    this.mountChars();
    this.shown = true; await sleep(3300); if (sceneAlive(tok)) go('wait');
  },
  /* every player's character stands at the bottom right of the "설정 완료" card (1P: one big, 2P: two side by side) */
  mountChars() {
    const ps = G.players(), pos = ps.length === 2 ? [{ x: 1700, y: 1095, h: 420 }, { x: 1880, y: 1095, h: 420 }] : [{ x: 1795, y: 1095, h: 465 }];
    this.ch3ds = []; ps.forEach((p, i) => { try { this.ch3ds.push(mountChar3d(G.char(p), pos[i])); } catch (e) { console.warn('3D unavailable', e); } });
  },
  update(dt) { (this.ch3ds || []).forEach(c => c.update(dt, true)); },
  exit() { (this.ch3ds || []).forEach(c => c.dispose()); this.ch3ds = null; },
  /* induction: scan brackets on the pot -> analysis card (progress) -> "설정 완료" card with this dish's settings + the character */
  async indCard(tok) {
    const m = G.menu, c = m.card; musicStopQuiet(); setBg('ov/ind_scan_bg', { instant: true });
    addBanner(false); this.hud = scoreBoxTotal();
    const pot = el('img', 'ipot2', L.scene); pot.src = sprite('pot'); const bk = el('div', 'scanbk', L.scene, '<b></b><b></b><b></b><b></b><i></i>');
    const own = m.id === 'dj', card = el('div', 'ovcard icard', L.scene);
    card.innerHTML = `<img src="assets/ui/ov/${own ? 'card_analyze_dj' : 'card_analyze_blank'}.png?v=${window.__v}">` + (own ? '' : `<div class="tt">${c.title}</div><div class="ss">${c.mats}</div><div class="sl">${c.scan}</div><div class="tx">${c.tex}</div>`) + '<div class="pc">0%</div><div class="bar"><i></i></div>';
    const pc = card.querySelector('.pc'), bar = card.querySelector('.bar i'); sfxSafe('blip', 1200); sfxSafe('scanSweep', 2.4);
    await sleep(700); if (!sceneAlive(tok)) return;
    const t0 = performance.now(), D = 3200; let lastTen = 0;
    await new Promise(res => { const run = () => { if (!sceneAlive(tok)) return res(); const k = Math.min(1, (performance.now() - t0) / D), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, pct = Math.round(e * 100);
      pc.textContent = pct + '%'; bar.style.width = pct + '%'; const ten = Math.floor(pct / 10); if (ten !== lastTen) { lastTen = ten; sfxSafe('blip', 900 + ten * 90); }
      if (k < 1) requestAnimationFrame(run); else res(); }; run(); });
    if (!sceneAlive(tok)) return; sfxSafe('ding'); await sleep(450); if (!sceneAlive(tok)) return;
    card.classList.add('out'); bk.remove(); await sleep(260); if (!sceneAlive(tok)) return; card.remove();
    const done = el('div', 'ovdone icard', L.scene); done.innerHTML = `<img src="assets/ui/ov/card_done_${m.id}.png?v=${window.__v}">`;
    const hr = svgEl('svg', { viewBox: '0 0 2000 1125', class: 'ovsvg heat' }, L.scene); [[212, 14, 1], [246, 4, .55], [266, 3, .3]].forEach(([r, w, o]) => svgEl('circle', { cx: 655, cy: 680, r, fill: 'none', stroke: '#FF3B30', 'stroke-width': w, opacity: o }, hr));
    sfxSafe('milestone'); sfxSafe('tang'); Particles.confetti(1500, 520, 70, 1); P.all().forEach(h => h.rumble && h.rumble(.8, .5, 140));
    this.mountChars();
    await sleep(3300); if (sceneAlive(tok)) go('wait');
  },
  async enter() {
    const m = G.menu, tok = Scene.token, oven = m.dev === 'oven'; const s0 = G.P[0];
    if (oven) return this.ovenCard(tok);
    return this.indCard(tok);
    setBg(oven ? 'scan_ovn' : 'scan_ind', { instant: true }); musicStopQuiet();
    banner(oven ? 'LG 광파오븐으로 조리하기' : 'LG 인덕션으로 조리하기', 592); scoreBoxTotal();
    const box = oven ? [105, 366, 935, 945] : [105, 332, 935, 970];
    const sb = el('div', 'scanbox', L.scene); place(sb, box[0], box[1], box[2] - box[0], box[3] - box[1]);
    const pill = el('div', 'scanpill', L.scene, `${m.ai.recog} 인식 · 98%`); pill.style.top = px(oven ? 407 : 364);
    const line = el('div', 'scanline', L.scene); place(line, box[0], box[1], box[2] - box[0]);
    const panel = el('div', 'dpanel', L.scene, `<h3>DIOS AI 분석</h3>
      <div class="row"><span>재료</span><span>${m.ai.mats}</span></div><div class="row"><span>양</span><span>${m.ai.amount}</span></div><div class="row"><span>익힘 목표</span><span>${m.ai.goal}</span></div><hr>
      <div class="ai">AI 자동 설정</div><div class="big">${m.ai.heat} ${m.ai.temp.replace('℃', '')}${oven ? '℃' : '℃'} · ${m.ai.time}</div><div class="chip">장인 레시피 Lv${m.ai.lv}</div>`);
    sfxSafe('scanSweep', 2.4);
    const t0 = performance.now();
    const run = () => { const k = (performance.now() - t0) / 2400; if (!sceneAlive(tok)) return; if (k < 1) { line.style.top = px(box[1] + k * (box[3] - box[1])); requestAnimationFrame(run); } else line.style.opacity = 0; };
    run();
    await sleep(2400); if (!sceneAlive(tok)) return; pill.style.opacity = 1; sfxSafe('blip', 1500);
    const rows = panel.querySelectorAll('.row'); for (const r of rows) { r.classList.add('in'); sfxSafe('blip', 1200 + Math.random() * 400); await sleep(520); if (!sceneAlive(tok)) return; }
    panel.querySelector('.big').classList.add('in'); sfxSafe('ding');
    if (oven && s0.devVal) { const dlt = parseInt(m.ai.temp) - s0.devVal; if (Math.abs(dlt) >= 3) panel.querySelector('.chip').insertAdjacentHTML('afterend', ` <span class="chip" style="background:#3FD16B">${dlt > 0 ? '+' : ''}${dlt}℃ AI 보정</span>`); }
    await sleep(2000); if (sceneAlive(tok)) go('wait');
  },
};

/* ---------- wait (fast-forward cooking) ---------- */
SCENES.wait = {
  enter() {
    const m = G.menu, tok = Scene.token, oven = m.dev === 'oven'; this.tok = tok; this.t0 = performance.now(); this.dur = 5;
    setBg('scan_ind', { instant: true }); bgFront.classList.remove('on');
    const v = el('video', 'waitvid', L.scene); v.src = `assets/vid/cook_${m.id}.mp4`; v.muted = true; v.loop = true; v.playsInline = true; v.play().catch(() => { });
    addBanner(oven); scoreBoxTotal();
    this.total = (parseInt(m.ai.time) || 7) * 60; const w = el('div', 'waitbox', L.hud);
    w.innerHTML = `<div class="wchip"><svg viewBox="0 0 400 108" width="400" height="108"><polygon points="17,3 398,1 378,104 2,104" fill="#FFE820" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></svg><svg class="ic" viewBox="0 0 52 52"><circle cx="26" cy="28" r="20" fill="#fff" stroke="#222" stroke-width="5"/><path d="M26 28 L26 14 A14 14 0 0 1 38 22 Z" fill="#FF5A24"/><rect x="22" y="3" width="8" height="6" rx="2" fill="#222"/><circle cx="26" cy="28" r="2.5" fill="#222"/></svg><b id="wt">00:00</b></div><div class="wsub"><span>AI가 조리 중이에요</span><i id="wx">빨리감기</i></div><div class="wbar"><u id="wb"></u></div>`;
    this.wb = w.querySelector('#wb'); this.wt = w.querySelector('#wt'); this.wx = w.querySelector('#wx');
    this.snd = oven ? sfx.ovenOn() : sfx.boil(); this.snd2 = oven ? null : sfx.sizzle();
    sfxSafe('beep2');
  },
  update() {
    const k = clamp((performance.now() - this.t0) / 1000 / this.dur, 0, 1), left = Math.round(this.total * (1 - k));
    this.wb.style.width = (k * 100).toFixed(1) + '%'; this.wt.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    this.wx.textContent = `×${Math.round(this.total / this.dur)} 빨리감기`;
    if (k >= 1 && !this.over) { this.over = true; sfxSafe('ding'); this.snd && this.snd.stop && this.snd.stop(); this.snd2 && this.snd2.stop && this.snd2.stop(); setTimeout(() => { if (sceneAlive(this.tok)) go('serve'); }, 700); }
  },
  exit() { this.snd && this.snd.stop && this.snd.stop(); this.snd2 && this.snd2.stop && this.snd2.stop(); bgFront.classList.add('on'); },
};

/* ---------- serve (cloche reveal) ---------- */
SCENES.serve = {
  async enter() {
    const m = G.menu, tok = Scene.token, oven = m.dev === 'oven'; musicStopQuiet();
    setBg('serve_closed', { instant: true }); scoreBoxTotal(); const rb = ribbon(`LG ${oven ? '광파오븐이' : '인덕션이'} 조리를 완료했습니다!`); rb.firstChild.style.minWidth = '1400px';
    sfxSafe('drumroll', 2.2); setDim(.28); await sleep(2300); if (!sceneAlive(tok)) return;
    setDim(0); setBg('serve_open'); rb.remove(); const rb2 = ribbon(`맛있는 ${m.name} 완성!`); rb2.firstChild.style.minWidth = '1090px';
    sfxSafe('tang'); sfxSafe('bang3'); sfxSafe('pa'); P.all().forEach(h => h.rumble && h.rumble(1, .8, 280)); playVO('complete') || voice('Delicious! Complete!');
    Particles.confetti(1000, 300, 110, 1.2); setTimeout(() => Particles.confetti(600, 500, 60), 320); setTimeout(() => Particles.confetti(1400, 500, 60), 500);
    if (m.id !== 'gd') {   // only the mackerel plate exists in the mockups: lay the dish photo on the plate for the other dishes
      const wrap = el('div', 'abs', L.scene, '', { left: '690px', top: '796px', width: '620px', height: '190px', borderRadius: '50%', overflow: 'hidden', zIndex: 3, perspective: '700px' });
      const im = el('img', 'abs', wrap); im.src = sprite(m.dish); Object.assign(im.style, { left: '60px', top: '-170px', width: '500px', transform: 'rotateX(58deg) scaleY(1.05)', transformOrigin: '50% 60%' });
      wrap.style.background = 'radial-gradient(ellipse,#f6efe6 40%,#e7dcc9 70%)';
    }
    await sleep(3800); if (sceneAlive(tok)) go('result');
  },
};

/* ---------- result ---------- */
const RANKKEY = 'recipebeat-rank-v1';
function drawQR(cv, seed) {
  const n = 25, c = cv.getContext('2d'); cv.width = cv.height = n * 8; c.fillStyle = '#fff'; c.fillRect(0, 0, 200, 200); c.fillStyle = '#111';
  let s = seed >>> 0 || 1; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const f = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9); if (!f && rnd() < .5) c.fillRect(x * 8, y * 8, 8, 8); }
  [[0, 0], [n - 7, 0], [0, n - 7]].forEach(([x, y]) => { c.fillRect(x * 8, y * 8, 56, 56); c.fillStyle = '#fff'; c.fillRect((x + 1) * 8, (y + 1) * 8, 40, 40); c.fillStyle = '#111'; c.fillRect((x + 2) * 8, (y + 2) * 8, 24, 24); });
}
function summarize(p) {
  const s = G.P[p]; const chop = s.chopMax ? s.chopPts / s.chopMax * 50 : 0, ins = s.insMax ? s.insPts / s.insMax * 30 : 0, dev = s.devPts || 0;
  const sync = Math.round(clamp(chop + ins + dev, 0, 100)); const grade = sync >= 95 ? 'S' : sync >= 85 ? 'A' : sync >= 70 ? 'B' : 'C';
  return { chop: Math.round(chop), ins: Math.round(ins), dev: Math.round(dev), sync, grade, stars: sync >= 95 ? 5 : sync >= 85 ? 5 : sync >= 75 ? 4 : sync >= 60 ? 3 : 2, perfect: s.perfect, max: s.maxCombo };
}
/* ---------- ranking (replaces the old result sheet) ---------- */
const RANK2 = 'recipebeat-rank-v2';
const RK_NAME = { chick: '#F59A00', rabbit: '#E8408F', cat: '#8F5AD8', croc: '#1F7FD8', frog: '#7CA500' };
const RK_GRADE = { S: '#FF4F9A', A: '#F5A623', B: '#3D8BFF', C: '#8E9A94' };
/* [left, top] on the stage; card art is shown at 0.51; per card (native px): tile [x0,y0,x1,y1], name centre, dish [x,y,w], badge centre + size, score box [x0,y0,x1,y1] + font size */
const RK_CARD = [
  { l: 1276, t: 203, w: 1409, tile: [448, 60, 770, 385], name: [937, 100, 62], dish: [1090, 70, 165], badge: [1290, 72, 100], score: [765, 215, 1350, 420], fs: 96 },
  { l: 1349, t: 453, w: 1265, tile: [405, 60, 678, 330], name: [800, 78, 54], dish: [888, 72, 160], badge: [1078, 62, 82], score: [715, 190, 1200, 355], fs: 82 },
  { l: 1422, t: 687, w: 1124, tile: [365, 55, 610, 300], name: [745, 72, 50], dish: [855, 70, 120], badge: [1018, 66, 82], score: [625, 185, 1075, 335], fs: 72 },
  { l: 1495, t: 905, w: 982, tile: [346, 68, 578, 285], name: [665, 92, 46], dish: [790, 82, 112], badge: [930, 90, 76], score: [595, 185, 935, 325], fs: 62 },
];
const RK_DISH = { jy: 'dish_jy', dj: 'pot', gd: 'dish_gd' };
function loadRanks() { let r = []; try { r = JSON.parse(localStorage.getItem(RANK2) || '[]'); } catch (e) { } if (!Array.isArray(r) || r.length < 4) { const seed = [['rabbit', 55300, 'gd', 'S'], ['croc', 51800, 'gd', 'B'], ['frog', 47600, 'gd', 'B'], ['cat', 42100, 'gd', 'C']]; seed.forEach(([c, s, dd, g]) => { if (!r.some(x => x.seed && x.c === c)) r.push({ c, s, d: dd, g, seed: 1 }); }); } return r; }
SCENES.result = {
  async enter() {
    const m = G.menu, tok = Scene.token; this.tok = tok; musicStopQuiet(); setBg('rk/bg', { instant: true }); setDim(0);
    const ps = G.players(), rs = ps.map(summarize), two = ps.length === 2;
    const win = two ? (G.P[0].score >= G.P[1].score ? 0 : 1) : 0, main = two ? rs[win] : rs[0]; G.last = main;
    // final points: the duel winner gets x1.20
    const fin = ps.map((p, i) => Math.round(G.P[p].score * (two && i === win ? 1.2 : 1)));
    const mine = ps.map((p, i) => ({ c: G.char(p).id, s: fin[i], d: m.id, g: rs[i].grade, me: 1, p }));
    let ranks = loadRanks(); const stored = ranks.map(x => ({ ...x })); mine.forEach(e => stored.push({ c: e.c, s: e.s, d: e.d, g: e.g, t: Date.now() }));
    try { localStorage.setItem(RANK2, JSON.stringify(stored.sort((a, b) => b.s - a.s).slice(0, 60))); } catch (e) { }
    const board = ranks.map(x => ({ ...x })); mine.forEach(e => board.push(e)); board.sort((a, b) => (b.s - a.s) || ((b.me ? 1 : 0) - (a.me ? 1 : 0)));
    const top = board.slice(0, 4), myRank = e => board.indexOf(e) + 1;
    let total = 0; try { total = parseInt(localStorage.getItem('recipebeat-chef-total') || '0') || 0; total += fin.reduce((a, b) => a + b, 0); localStorage.setItem('recipebeat-chef-total', String(total)); } catch (e) { }
    this.cards = [];
    top.forEach((e, i) => {
      const g = RK_CARD[i], K = .51, c = el('div', 'rkcard' + (e.me ? ' me' : ''), L.hud, '', { left: px(g.l), top: px(g.t), width: px(g.w * K), height: px([494, 432, 396, 378][i] * K) });
      c.innerHTML = `<img class="bd" src="assets/ui/rk/c${i + 1}.png?v=${window.__v}">`;
      const at = (x, y, w, h, cls, html) => { const q = el('div', cls, c, html || '', { left: px(x * K), top: px(y * K), width: px(w * K), height: px(h * K) }); return q; };
      const t = g.tile; const tile = at(t[0], t[1], t[2] - t[0], t[3] - t[1], 'rktile'); tile.innerHTML = `<img src="assets/ui/heads/${e.c}.png?v=${window.__v}">`;
      if (e.me && two) el('b', 'rkp', tile, `${e.p + 1}P`);
      const nm = el('div', 'rkname', c, CHARS.find(x => x.id === e.c).name, { left: px((g.name[0] - 250) * K), top: px((g.name[1] - g.name[2] * .62) * K), width: px(500 * K), fontSize: px(g.name[2] * K * 1.75), color: RK_NAME[e.c] });
      const dh = el('img', 'rkdish', c, '', { left: px(g.dish[0] * K), top: px(g.dish[1] * K), width: px(g.dish[2] * K) }); dh.src = sprite(RK_DISH[e.d] || 'dish_gd');
      const bd = g.badge, bb = el('div', 'rkgrade', c, e.g, { left: px((bd[0] - bd[2] / 2) * K), top: px((bd[1] - bd[2] / 2) * K), width: px(bd[2] * K), height: px(bd[2] * K), fontSize: px(bd[2] * K * .66), background: RK_GRADE[e.g] || '#8E9A94' });
      const sc = g.score, sn = el('div', 'rkscore', c, '0', { left: px(sc[0] * K), top: px(sc[1] * K), width: px((sc[2] - sc[0]) * K), height: px((sc[3] - sc[1]) * K), fontSize: px(g.fs * 1.02), lineHeight: px((sc[3] - sc[1]) * K) });
      this.cards.push({ c, sn, v: e.s, e });
    });
    // chef score bar
    const cb = el('div', 'rkchef', L.hud); cb.innerHTML = `<img src="assets/ui/rk/chef.png?v=${window.__v}"><b>${fmt(total)}</b>`;
    // my result pill when outside the top 4
    mine.forEach((e, i) => { const r = myRank(e); if (r > 4) el('div', 'rkmine', L.hud, `${two ? (e.p + 1) + 'P ' : ''}이번 판 ${r}위 · ${fmt(e.s)}`, { top: px(148 + i * 54) }); });
    // winner banner + bonus bar
    const bestMine = mine.reduce((a, b) => (a.s >= b.s ? a : b)), bestRank = myRank(bestMine);
    if (bestRank === 1) { const w = el('img', 'rkwin', L.hud); w.src = `assets/ui/rk/win.png?v=${window.__v}`; }
    const be = two ? mine[win] : mine[0], bar = el('div', 'rkbar', L.hud), gd = m.id === 'gd';
    bar.innerHTML = `<img class="bgi" src="assets/ui/rk/bonus_blank.png?v=${window.__v}"><img class="disc" src="assets/ui/rk/${gd ? 'disc' : 'disc_blank'}.png?v=${window.__v}">${gd ? '' : `<img class="dsh" src="${sprite(RK_DISH[m.id] || 'dish_gd')}">`}<div class="num"><b class="bk">0</b><b class="fr">0</b></div><div class="chipw"><img src="assets/ui/rk/${two ? 'chip' : 'chip_blank'}.png?v=${window.__v}">${two ? '' : `<small>내 등급</small><i>${be.g}</i>`}</div>`;
    const bnA = bar.querySelectorAll('.num b'), bn = { set textContent(v) { bnA.forEach(x => { x.textContent = v; }); } };
    [...this.cards.map((x, i) => x.c), cb, bar].forEach((e2, i) => { e2.style.animationDelay = (.15 + i * .16) + 's'; });
    sfxSafe('fanfare'); Particles.confetti(600, 420, 90, 1.2); setTimeout(() => Particles.confetti(1100, 380, 70, 1), 400);
    const t0 = performance.now() + 500, run = () => { if (!sceneAlive(tok)) return; const k = Math.min(1, Math.max(0, (performance.now() - t0) / 1100)), e3 = 1 - Math.pow(1 - k, 3);
      this.cards.forEach(x => { x.sn.textContent = fmt(x.v * e3); }); bn.textContent = fmt(be.s * e3); if (k < 1) requestAnimationFrame(run); else { sfxSafe('milestone'); playVO('rank' + main.grade) || voice('Rank ' + main.grade); } }; run();
    this.idle = performance.now(); this.pill = null; this.armed = performance.now() + 1800;
    this.off = busOn(e => {
      this.idle = performance.now(); if (this.pill) { this.pill.remove(); this.pill = null; setDim(0); }
      if (e.type === 'down' && performance.now() > this.armed) { this.off(); this.off = null; setDim(0); G.resetStats(); go('intro'); }
    });
    setKeys('아무 버튼 · Enter = 처음 화면으로');
  },
  update() {
    if (!this.off) return; const idle = (performance.now() - this.idle) / 1000;
    /* no input for 10 s: dim + instruction; 10 more seconds without input -> back to the Start screen */
    if (idle > 10 && !this.pill) { setDim(.6); this.pill = popup({ text: '10초간 조작이 없으시면 처음 화면으로 넘어가요!', pill: true }); sfxSafe('blip'); }
    if (idle > 20) { this.off && this.off(); this.off = null; setDim(0); G.resetStats(); go('intro'); }
  },
  exit() { this.off && this.off(); },
};
