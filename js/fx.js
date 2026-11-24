/* ===== Juice: hit / judgement / combo effects for the rhythm stages =====
   Open-source parts: anime.js (MIT: springs, timelines, stagger) and canvas-confetti (ISC: star / circle bursts).
   Patterns borrowed from open rhythm games (osu!, OpenTaiko, Friday Night Funkin' "note splash", Rhythm Doctor): starburst + shock rings + radial rays on every hit,
   judgement text that springs in, a combo counter that bumps, milestone confetti cannons, a speed-line "fever" overlay while the combo lasts and a gentle beat pulse. ===== */
const Juice = {
  ok: typeof anime !== 'undefined' && !/[?&]fx=0/.test(location.search),
  col: { p: { a: '#FFF7A8', b: '#FFC933', edge: '#FF4F99', rays: '#FFFFFF', cf: ['#FFE24A', '#FF4F99', '#FFFFFF', '#FFB02E'] },
         g: { a: '#F2FDFF', b: '#7FDDFF', edge: '#3B7BE6', rays: '#EAFBFF', cf: ['#8EE7FF', '#3B7BE6', '#FFFFFF', '#B7F0FF'] } },
  init() {
    if (this.cv) return;
    const cv = this.cv = document.createElement('canvas'); cv.id = 'cf'; cv.width = 2000; cv.height = 1125; stage.appendChild(cv);
    try { this.cf = confetti.create(cv, { resize: false, useWorker: false }); } catch (e) { this.cf = null; }
  },
  burstCF(x, y, o) { this.init(); if (!this.cf) return; try { this.cf(Object.assign({ origin: { x: x / 2000, y: y / 1125 }, disableForReducedMotion: false, zIndex: 20 }, o)); } catch (e) { } },
  starPts(n, ro, ri, jit) { let d = ''; for (let i = 0; i < n * 2; i++) { const r = (i % 2 ? ri : ro) * (1 + (Math.random() - .5) * jit), a = Math.PI * i / n - Math.PI / 2; d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); } return d + 'Z'; },
  /* one note hit: crescent slash + starburst + radial rays + two shock rings + confetti.  (x, y) = where the knife lands, perfect = yellow/pink, otherwise cyan/blue */
  hit(x, y, perfect, left) {
    if (!this.ok) return; try {
      const c = this.col[perfect ? 'p' : 'g'], id = 'jf' + (Math.random() * 1e6 | 0);
      const w = el('div', 'jfx', L.hud, '', { left: px(x - 260), top: px(y - 260) });
      w.innerHTML = `<svg viewBox="-260 -260 520 520" width="520" height="520"><defs><radialGradient id="${id}" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="${c.a}"/><stop offset="1" stop-color="${c.b}"/></radialGradient></defs>`
        + `<g class="jrays">${Array.from({ length: perfect ? 14 : 10 }, (_, i) => `<g transform="rotate(${(i * (360 / (perfect ? 14 : 10)) + Math.random() * 14).toFixed(1)})"><line class="jray" x1="105" y1="0" x2="${perfect ? 205 : 175}" y2="0" stroke="${c.rays}" stroke-width="${perfect ? 11 : 8}" stroke-linecap="round"/></g>`).join('')}</g>`
        + `<g class="jstar"><path d="${this.starPts(perfect ? 11 : 9, perfect ? 150 : 120, perfect ? 78 : 66, .22)}" fill="url(#${id})" stroke="${c.edge}" stroke-width="9" stroke-linejoin="round"/></g>`
        + `<circle class="jring r1" r="60" fill="none" stroke="#fff" stroke-width="12"/><circle class="jring r2" r="60" fill="none" stroke="${c.edge}" stroke-width="7"/></svg>`;
      const q = s => w.querySelectorAll(s), dir = left ? -1 : 1;
      anime.timeline({ easing: 'easeOutCubic' })
        .add({ targets: q('.jstar'), scale: [.15, 1.12], rotate: [(Math.random() * 40 - 20) * dir, 6 * dir], opacity: [1, 1], duration: 190, easing: 'easeOutBack(2.2)' }, 0)
        .add({ targets: q('.jstar'), scale: [1.12, .9], opacity: [1, 0], duration: 240, easing: 'easeInQuad' }, 190)
        .add({ targets: q('.jray'), translateX: [{ value: 0, duration: 0 }, { value: 70, duration: 300 }], scaleX: [1, .25], opacity: [1, 0], duration: 320, delay: anime.stagger(8), easing: 'easeOutQuad' }, 0)
        .add({ targets: q('.r1'), r: [40, 190], opacity: [.95, 0], strokeWidth: [16, 2], duration: 420, easing: 'easeOutCubic' }, 0)
        .add({ targets: q('.r2'), r: [30, 150], opacity: [.9, 0], strokeWidth: [10, 1], duration: 360, delay: 70, easing: 'easeOutCubic' }, 0)
        .finished.then(() => w.remove());
      setTimeout(() => w.remove(), 900);
      this.slash(x, y, left, perfect);
      this.burstCF(x, y, { particleCount: perfect ? 26 : 14, spread: perfect ? 95 : 70, startVelocity: perfect ? 46 : 34, gravity: 1.25, ticks: 70, scalar: perfect ? 1.0 : .8, shapes: ['star', 'circle'], colors: c.cf });
      if (perfect) this.punch(.018);
    } catch (e) { console.warn('Juice.hit', e); }
  },
  /* small feedback for presses / shakes: one ring + a few sparks */
  tap(x, y, col = '#FFE24A') {
    if (!this.ok) return; try {
      const w = el('div', 'jfx', L.hud, '', { left: px(x - 260), top: px(y - 260) });
      w.innerHTML = `<svg viewBox="-260 -260 520 520" width="520" height="520"><circle class="jring r1" r="40" fill="none" stroke="#fff" stroke-width="10"/><circle class="jring r2" r="30" fill="none" stroke="${col}" stroke-width="7"/></svg>`;
      anime.timeline({ easing: 'easeOutCubic' }).add({ targets: w.querySelectorAll('.r1'), r: [22, 110], opacity: [.95, 0], strokeWidth: [12, 2], duration: 360 }, 0)
        .add({ targets: w.querySelectorAll('.r2'), r: [16, 85], opacity: [.9, 0], strokeWidth: [8, 1], duration: 320, delay: 50 }, 0).finished.then(() => w.remove());
      setTimeout(() => w.remove(), 700);
      this.burstCF(x, y, { particleCount: 8, spread: 360, startVelocity: 18, gravity: .9, ticks: 40, scalar: .6, shapes: ['star', 'circle'], colors: [col, '#fff'] });
    } catch (e) { }
  },
  /* crescent blade streak across the board; direction mirrors with the hand */
  slash(x, y, left, perfect) {
    const dir = left ? -1 : 1, ang = (perfect ? 34 : 26) * dir + (Math.random() * 10 - 5), id = 'js' + (Math.random() * 1e6 | 0);
    const w = el('div', 'jslash', L.hud, '', { left: px(x - 300), top: px(y - 130) });
    w.innerHTML = `<svg viewBox="-300 -130 600 260" width="600" height="260"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff"/><stop offset=".7" stop-color="${perfect ? '#FFF2A0' : '#DDF6FF'}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`
      + `<g class="jcres"><path d="M-280 14 Q0 -108 280 14 Q10 -52 -280 14Z" fill="url(#${id})"/><path d="M-210 12 Q0 -70 210 12 Q8 -38 -210 12Z" fill="#fff" opacity=".9"/></g></svg>`;
    const g = w.querySelector('.jcres'); w.style.transform = `rotate(${ang}deg)`; g.style.transformOrigin = dir > 0 ? '0% 50%' : '100% 50%';
    anime.timeline({ easing: 'easeOutExpo' })
      .add({ targets: g, scaleX: [{ value: [0, 1.04], duration: 130 }], translateX: [dir * -120, 0], duration: 130 }, 0)
      .add({ targets: g, opacity: [1, 0], scaleY: [1, .6], duration: 210, easing: 'easeInQuad' }, 120)
      .finished.then(() => w.remove());
    setTimeout(() => w.remove(), 600);
  },
  /* the judgement word: springs in, wiggles, then flies up */
  judge(j, kind) {
    if (!this.ok || !j) return; try {
      j.style.animation = 'none'; j.style.opacity = 1;
      const rot0 = kind === 'm' ? 0 : -4;
      if (kind === 'm') anime.timeline().add({ targets: j, translateX: [{ value: -16, duration: 50 }, { value: 14, duration: 70 }, { value: -8, duration: 70 }, { value: 0, duration: 80 }], translateY: [0, 18], rotate: [rot0, 5], duration: 280, easing: 'easeOutQuad' }).add({ targets: j, translateY: 70, opacity: 0, duration: 260, easing: 'easeInQuad' }, 300);
      else anime.timeline()
        .add({ targets: j, scale: [0, 1.16, 1.0], rotate: [rot0 - 14, rot0 + 3, rot0], opacity: [0, 1], duration: 380, easing: 'easeOutElastic(1, .5)' })
        .add({ targets: j, translateY: -38, opacity: 0, scale: 1.05, duration: 220, easing: 'easeInCubic' }, 400);
      if (kind === 'p') { const r = j.getBoundingClientRect(); }
    } catch (e) { }
  },
  /* the combo number bumps with every hit; milestones fire confetti cannons from both sides */
  combo(elc, n) {
    if (!this.ok) return; try {
      if (elc) anime({ targets: elc, scale: [1.38, 1], rotate: [-3, 0], duration: 320, easing: 'easeOutElastic(1, .55)' });
      this.fever(n);
      if (n > 0 && n % 10 === 0) this.milestone(n);
    } catch (e) { }
  },
  milestone(n) {
    this.flash(.38);
    const big = n >= 30, o = { particleCount: big ? 90 : 60, spread: 62, startVelocity: 62, gravity: .95, ticks: 130, scalar: 1.15, shapes: ['star', 'circle', 'square'], colors: ['#FFE24A', '#FF4F99', '#4E8EF7', '#3FD16B', '#FFFFFF'] };
    this.burstCF(40, 760, Object.assign({}, o, { angle: 58 })); this.burstCF(1960, 760, Object.assign({}, o, { angle: 122 }));
    this.punch(.03);
  },
  flash(a) { const f = el('div', 'jflash', L.hud); f.style.opacity = a; anime({ targets: f, opacity: [a, 0], duration: 420, easing: 'easeOutQuad', complete: () => f.remove() }); },
  punch(k) { try { anime.remove('.bg'); anime({ targets: '.bg', scale: [1 + k, 1], duration: 260, easing: 'easeOutElastic(1, .6)' }); } catch (e) { } },   // the backdrop jumps; never transform #scene itself: a transform there makes it a stacking context and the 3D characters drop behind the background
  /* fever: speed lines + warm vignette fade in while the combo is 10+, out when it breaks */
  fever(n) {
    let f = this.fv && this.fv.isConnected ? this.fv : null;
    if (!f) { if (n < 10) return; f = this.fv = el('div', 'jfever', L.scene); }
    const t = n < 10 ? 0 : Math.min(1, .55 + (n - 10) / 60); f.style.opacity = t; f.style.setProperty('--sp', Math.max(2.2, 7 - n / 12) + 's');
  },
  /* a slow pulse on the hit ring every beat */
  beat(self, tn) {
    if (!this.ok) return; const b = Math.floor(tn / self.beat); if (b === self.lastBeat) return; self.lastBeat = b;
    if (self.hud) self.hud.forEach(h => { try { anime.remove(h.line); anime({ targets: h.line, scaleY: [1.06, 1], duration: 260, easing: 'easeOutQuad' }); } catch (e) { } });
  },
  missNote(e) { if (!this.ok || !e) return; try { anime({ targets: e, translateY: [0, 90], rotate: [0, 32], opacity: [.9, 0], duration: 520, easing: 'easeInCubic' }); } catch (x) { } },
  hitNote(e) { if (!this.ok || !e) return; try { anime({ targets: e, scale: [1, 1.9], opacity: [1, 0], duration: 220, easing: 'easeOutQuad' }); } catch (x) { } },
};
