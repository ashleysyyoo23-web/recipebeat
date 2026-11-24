'use strict';
/* ===== serve: a metal cloche flies in from far away like a UFO (hoo-ro-ro-ro), lands in front of the camera, a white-gloved hand pops it open
   and the finished dish is revealed.  Room = assets/ui/serve_bg.jpg (clean counter + empty plate); cloche and glove are drawn with three.js. ===== */

const SERVE = {
  PLATE: { x: 1000, y: 905 },                 // screen position of the plate centre
  DISH: { jy: { w: 900, bottom: 1000 }, dj: { w: 760, bottom: 975 }, gd: { w: 900, bottom: 1000 } },   // dish picture: width / bottom edge on the plate (px)
  CAM_Z: 21,                                  // 100 px per world unit at z = 0 (fov 30)
};

function srvMatcap(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const grad = (stops, cx = 98, cy = 86, r = 190) => { const rg = g.createRadialGradient(cx, cy, 6, 128, 128, r); stops.forEach(([p, col]) => rg.addColorStop(p, col)); g.fillStyle = rg; g.fillRect(0, 0, 256, 256); };
  if (kind === 'steel') {
    grad([[0, '#ffffff'], [.18, '#eef2f6'], [.45, '#a9b3be'], [.75, '#5c6672'], [1, '#2b323a']]);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 70, 256, 10); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, 150, 256, 6);   // studio strip lights
    g.globalAlpha = .06; for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * 256, 0, 1, 256); } g.globalAlpha = 1;     // brushed streaks
  } else if (kind === 'glove') grad([[0, '#ffffff'], [.55, '#f4f4f8'], [.85, '#cfd2de'], [1, '#aeb3c6']], 110, 96, 175);
  else if (kind === 'skin') grad([[0, '#ffe2cc'], [.6, '#f6b999'], [1, '#d98966']], 110, 96, 175);
  else grad([[0, '#fff'], [1, '#999']]);
  const t = new THREE.CanvasTexture(c); return t;
}
function srvGlow() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }

/* a limb piece (capsule) between two points */
function srvCapsule(T, r, len, mat) {
  const g = new T.Group(), cyl = new T.Mesh(new T.CylinderGeometry(r, r, len, 14), mat); g.add(cyl);
  const a = new T.Mesh(new T.SphereGeometry(r, 14, 10), mat), b = a.clone(); a.position.y = len / 2; b.position.y = -len / 2; g.add(a, b); return g;
}

function srvBuild(T) {
  const steel = new T.MeshMatcapMaterial({ matcap: srvMatcap('steel') }), glove = new T.MeshMatcapMaterial({ matcap: srvMatcap('glove') }), skin = new T.MeshMatcapMaterial({ matcap: srvMatcap('skin') });
  // ---- cloche (origin = centre of its base)
  const dome = new T.Group(), body = new T.Mesh(new T.SphereGeometry(3.7, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2), steel); body.scale.y = .92; dome.add(body);
  const lip = new T.Mesh(new T.TorusGeometry(3.74, .1, 12, 72), steel); lip.rotation.x = Math.PI / 2; dome.add(lip);
  const stem = new T.Mesh(new T.CylinderGeometry(.2, .3, .5, 20), steel); stem.position.y = 3.4 + .18; dome.add(stem);
  const knob = new T.Mesh(new T.SphereGeometry(.56, 24, 16), steel); knob.scale.y = .85; knob.position.y = 3.4 + .62; dome.add(knob);
  dome.userData.knobY = 3.4 + .62;
  // ---- glove + forearm (origin = grip point on the knob; the arm leaves to the +x side)
  const hand = new T.Group(), arm = new T.Group(); hand.add(arm);
  const palm = new T.Mesh(new T.SphereGeometry(.95, 24, 16), glove); palm.scale.set(1.05, .85, .95); palm.position.set(.25, .55, 0); arm.add(palm);
  const fingers = [];
  [-.55, -.18, .2, .55].forEach((fz, i) => {                  // 4 fingers wrapped around the knob, finger roots on the palm's front
    const f = new T.Group(); f.position.set(-.55, .5, fz * .9); const up = srvCapsule(T, .27, .45, glove), lo = srvCapsule(T, .25, .4, glove); lo.position.y = -.62; f.add(up); up.add(lo); f.userData = { up, lo, i }; arm.add(f); fingers.push(f);
  });
  const thumb = srvCapsule(T, .3, .6, glove); thumb.position.set(.15, .2, .7); thumb.rotation.set(.5, 0, .3); arm.add(thumb);
  const cuff = new T.Mesh(new T.CylinderGeometry(.82, .88, .75, 28), glove); cuff.rotation.z = Math.PI / 2; cuff.position.set(1.65, .5, 0); arm.add(cuff);
  const cuffRim = new T.Mesh(new T.TorusGeometry(.86, .12, 12, 32), glove); cuffRim.rotation.y = Math.PI / 2; cuffRim.position.set(2.05, .5, 0); arm.add(cuffRim);
  const fore = new T.Mesh(new T.CylinderGeometry(.62, .78, 14, 24), skin); fore.rotation.z = Math.PI / 2; fore.position.set(9.2, .5, 0); arm.add(fore);
  return { dome, hand, arm, fingers, thumb, mats: [steel, glove, skin] };
}

SCENES.serve = {
  async enter() {
    const m = G.menu, tok = Scene.token, oven = m.dev === 'oven'; this.tok = tok; musicStopQuiet();
    setBg('serve_bg', { instant: true }); setDim(0);
    G.players().forEach(q => { const h = hudBoard(q); hudSync(h, q); h.style.zIndex = 30; h.style.top = (q ? 266 : 98) + 'px'; });          // the running score stays visible on the reveal screen
    this.rb = ribbon(`LG ${oven ? '광파오븐이' : '인덕션이'} 조리를 완료했습니다!`); this.rb.firstChild.style.minWidth = '1400px';
    if (await this.playVideo(m)) return;                                    // the supplied clip (cloche lifts, dish revealed) replaces the 3D reveal
    // dish picture (hidden until the reveal)
    const d = SERVE.DISH[m.id] || SERVE.DISH.jy; const dish = this.dish = el('img', 'sdish', L.scene); dish.src = sprite({ jy: 'food_jy', dj: 'food_dj', gd: 'food_gd' }[m.id]);
    Object.assign(dish.style, { width: px(d.w), left: px(SERVE.PLATE.x - d.w / 2), top: px(d.bottom), transform: 'translateY(-100%) scale(0)' });
    let ok = true; try { this.init3d(); } catch (e) { console.warn('serve 3D unavailable', e); ok = false; }
    if (ok) await this.play3d(); else await this.playPlain();
    if (!sceneAlive(tok)) return; await sleep(2600); if (sceneAlive(tok)) go('result');
  },

  /* supplied 16:9 clip per dish: closed cloche -> lid lifts at ~1.8 s -> dish.  Resolves true when it played (false = fall back to the 3D reveal) */
  /* the reveal moment: flash, starbursts across the dish, confetti cannons from both sides, a little punch */
  celebrate() {
    if (typeof Juice === 'undefined' || !Juice.ok) return;
    Juice.flash(.5); Juice.punch(.03); Juice.hit(1000, 600, true, false);
    setTimeout(() => Juice.hit(760, 520, true, true), 160); setTimeout(() => Juice.hit(1240, 500, true, false), 300); setTimeout(() => Juice.hit(1000, 420, false, false), 460);
    setTimeout(() => Juice.milestone(30), 120);
  },
  /* "결과지" tab (top-left) + "나만의 손맛 카드" per player over the running clip; texts are live, the art has the dynamic text erased */
  resultUI(m) {
    const K = .5207, ps = G.players(); const tab = el('img', 'restab', L.popup); tab.src = `assets/ui/res_tab.png?v=${window.__v}`;
    ps.forEach((p, i) => {
      const r = summarize(p), c = el('div', 'rescard' + (i ? ' r2' : ''), L.popup);
      el('img', 'rcimg', c).src = `assets/ui/res_card.png?v=${window.__v}`;
      el('div', 'rcname', c, m.name); el('div', 'rcpct', c, `${r.sync}%`); el('div', 'rcgrade', c, r.grade);
      el('div', 'rcstars', c, [0, 1, 2, 3, 4].map(k => `<i class="${k < r.stars ? 'on' : ''}">★</i>`).join(''));
      [r.chop, r.ins, r.dev, `${r.perfect} / ${r.max}`].forEach((v, k) => el('div', 'rcval v' + k, c, String(v)));
      if (typeof Juice !== 'undefined' && Juice.ok) {                                  // numbers count up, the stars and the grade pop in one after another
        const pct = c.querySelector('.rcpct'), vals = [...c.querySelectorAll('.rcval')], tgt = [r.chop, r.ins, r.dev], cnt = { v: 0 };
        pct.textContent = '0%'; vals.slice(0, 3).forEach(v => { v.textContent = '0'; });
        anime({ targets: cnt, v: r.sync, duration: 1100, delay: 650, easing: 'easeOutCubic', update: () => { pct.textContent = Math.round(cnt.v) + '%'; vals.slice(0, 3).forEach((v, k) => { v.textContent = String(Math.round(tgt[k] * cnt.v / Math.max(1, r.sync))); }); }, complete: () => { pct.textContent = r.sync + '%'; vals.slice(0, 3).forEach((v, k) => { v.textContent = String(tgt[k]); }); } });
        anime({ targets: c.querySelectorAll('.rcstars i'), scale: [0, 1.5, 1], rotate: [-40, 0], duration: 520, delay: anime.stagger(130, { start: 1100 }), easing: 'easeOutBack(2.5)' });
        anime({ targets: c.querySelector('.rcgrade'), scale: [0, 1.45, 1], rotate: [-25, 0], duration: 700, delay: 1700, easing: 'easeOutElastic(1, .55)', begin: () => { Juice.hit(i ? 1830 : 520, 660, true, !!i); } });
      }
    });
  },
  async playVideo(m) {
    const tok = this.tok, v = document.createElement('video'); v.className = 'servevid'; v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = `assets/video/serve_${m.id}.mp4?v=${window.__v}`;
    L.scene.appendChild(v);
    let started = false; try { await Promise.race([v.play().then(() => { started = true; }), sleep(2500)]); } catch (e) { started = false; }
    if (!started || !sceneAlive(tok)) { v.remove(); return false; }
    this.rb && this.rb.remove(); this.rb = null;                             // the supplied layout has no ribbon: tab + result card + score board over the clip
    document.querySelectorAll('#hud .hudb').forEach((h, i) => { h.style.top = (i ? 196 : 39) + 'px'; h.style.zIndex = 30; });
    this.resultUI(m);
    const t0 = performance.now(); sfxSafe('drumroll', 1.8);
    await sleep(Math.max(0, 1800 - (performance.now() - t0))); if (!sceneAlive(tok)) return true;
    sfxSafe('lift'); sfxSafe('tang'); sfxSafe('bang3'); sfxSafe('pa'); P.all().forEach(h => h.rumble && h.rumble(1, .8, 280)); playVO('complete') || voice('Delicious! Complete!');
    Particles.confetti(1000, 300, 110, 1.2); setTimeout(() => Particles.confetti(600, 500, 60), 320); setTimeout(() => Particles.confetti(1400, 500, 60), 500);
    this.celebrate();
    await Promise.race([new Promise(r => v.addEventListener('ended', r, { once: true })), sleep(6000)]); if (!sceneAlive(tok)) return true;
    await sleep(500); if (sceneAlive(tok)) go('result'); return true;
  },

  init3d() {
    const T = THREE, C = SERVE, cv = document.createElement('canvas'); cv.className = 'c3d srvcv'; L.scene.appendChild(cv);
    const R = this.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true });
    R.setPixelRatio(2); R.setSize(2000, 1125, false); cv.style.width = '2000px'; cv.style.height = '1125px'; R.setClearColor(0, 0);
    const sc = this.scene = new T.Scene(), cam = this.cam = new T.PerspectiveCamera(30, 2000 / 1125, .1, 200); cam.position.set(0, 0, C.CAM_Z);
    const S = this.parts = srvBuild(T);
    // world position of a screen pixel at z = 0 (100 px per unit, camera looking straight at the stage centre)
    this.w2 = (px_, py_) => new T.Vector3((px_ - 1000) / 100, -(py_ - 562.5) / 100, 0);
    this.land = this.w2(C.PLATE.x, 868);                                       // base centre of the cloche when it sits on the plate
    this.tilt = new T.Group(); this.tilt.rotation.x = -.34; sc.add(this.tilt);      // seen a little from above (so the plate / rim ellipses read as such)
    this.flyer = new T.Group(); sc.add(this.flyer); this.flyer.add(S.dome);
    S.hand.visible = false; sc.add(S.hand);
    // contact shadow on the counter
    const sh = this.shadow = new T.Mesh(new T.PlaneGeometry(9, 4), new T.MeshBasicMaterial({ map: srvGlow(), color: 0x2a1000, transparent: true, opacity: 0, depthWrite: false })); sc.add(sh);
    // steam puffs
    this.steam = []; const gt = srvGlow();
    for (let i = 0; i < 12; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: gt, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); s.userData = { ph: Math.random(), x: (Math.random() - .5) * 4.2 }; sc.add(s); this.steam.push(s); }
    this.t0 = performance.now(); this.state = 'fly'; this.steamOn = false;
    this.place(0);
  },

  /* ---- animation helpers ---- */
  place(u) {                                                   // fly-in: u 0..1
    const L0 = this.land, e = u * u * (3 - 2 * u), z = -70 * Math.pow(1 - u, 2.2), ang = (1 - u) * 5.2 * Math.PI;           // far -> near, spiralling in
    const r = 7 * (1 - e), x = L0.x + Math.cos(ang) * r - 11 * Math.pow(1 - u, 1.5), y = L0.y + 1.2 + Math.sin(ang) * r * .55 + 10 * Math.pow(1 - u, 1.8);
    this.flyer.position.set(x, y, z); this.flyer.rotation.set(Math.sin(ang * .9) * .35 * (1 - u) + .25 * (1 - u), (1 - u) * 14, Math.cos(ang) * .5 * (1 - u));
    this.flyer.scale.setScalar(1);
  },
  async play3d() {
    const tok = this.tok, S = this.parts, L0 = this.land, T = THREE;
    const loop = () => { if (!sceneAlive(tok) || !this.ren) return; this.frame(performance.now()); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
    // 1) the UFO flight
    sfxSafe('ufo', 1.8); sfxSafe('drumroll', 1.8);
    const FLY = 1.8; this.mode = { name: 'fly', t0: performance.now(), dur: FLY * 1000 };
    await sleep(FLY * 1000); if (!sceneAlive(tok)) return;
    // 2) landing bounce
    sfxSafe('land'); this.flyer.position.set(L0.x, L0.y, 0); this.flyer.rotation.set(0, 0, 0); this.mode = { name: 'land', t0: performance.now(), dur: 520 }; stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
    P.all().forEach(h => h.rumble && h.rumble(1, .6, 160)); Particles.burst(1000, 880, '#ffe9a0', 24);
    await sleep(900); if (!sceneAlive(tok)) return;
    // 3) the glove pops it open
    S.hand.visible = true; this.mode = { name: 'grab', t0: performance.now(), dur: 650 }; sfxSafe('whoosh') || sfxSafe('sarak', 3);
    await sleep(520); sfxSafe('grab'); await sleep(260); if (!sceneAlive(tok)) return;
    sfxSafe('lift'); this.mode = { name: 'lift', t0: performance.now(), dur: 620 };
    await sleep(330); if (!sceneAlive(tok)) return;
    this.reveal(); await sleep(300);
  },
  async playPlain() { await sleep(1200); if (sceneAlive(this.tok)) this.reveal(); },

  reveal() {
    const m = G.menu;
    this.rb && this.rb.remove(); const rb2 = ribbon(`맛있는 ${m.name} 완성!`); rb2.firstChild.style.minWidth = '1090px'; this.rb = rb2;
    this.dish.classList.add('show'); this.steamOn = true; this.steamT = performance.now();
    sfxSafe('tang'); sfxSafe('bang3'); sfxSafe('pa'); P.all().forEach(h => h.rumble && h.rumble(1, .8, 280)); playVO('complete') || voice('Delicious! Complete!');
    Particles.confetti(1000, 300, 110, 1.2); setTimeout(() => Particles.confetti(600, 500, 60), 320); setTimeout(() => Particles.confetti(1400, 500, 60), 500);
    this.celebrate();
  },

  frame(now) {
    const T = THREE, S = this.parts, L0 = this.land, md = this.mode || { name: 'fly', t0: now, dur: 1800 }, u = md.name === 'open' ? 1 : clamp((now - md.t0) / md.dur, 0, 1), cl = this.flyer, hand = S.hand;   // 'open' = the finished lift pose
    const eo = k => 1 - Math.pow(1 - k, 3), back = k => { const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
    let shadowA = 0, shadowS = 1;
    if (md.name === 'fly') {
      this.place(u); const near = Math.pow(u, 2.2); shadowA = .34 * near; shadowS = .35 + .65 * u;
    } else if (md.name === 'land') {
      const k = u, bounce = Math.abs(Math.sin(k * Math.PI * 2.2)) * Math.pow(1 - k, 1.6) * 1.1, sq = 1 + Math.max(0, Math.sin(k * Math.PI * 2.2)) * Math.pow(1 - k, 2) * -.12;
      cl.position.set(L0.x, L0.y + bounce, 0); cl.scale.set(1 + (1 - sq) * .8, sq, 1); cl.rotation.set(0, 0, 0); shadowA = .34 - bounce * .12; shadowS = 1 - bounce * .06;
    } else if (md.name === 'grab' || md.name === 'lift' || md.name === 'open') {
      cl.scale.set(1, 1, 1); shadowA = .34;
      const kn = new T.Vector3(L0.x, L0.y + S.dome.userData.knobY, 0);
      let hp, curl, ang = 0.18;                                                            // hand position / finger curl
      if (md.name === 'grab') { const k = eo(u); hp = new T.Vector3(kn.x + 15 * (1 - k) + .15, kn.y + 1.7 * (1 - k) * .6 + .12, .3); curl = Math.max(0, (u - .55) / .45); cl.position.set(L0.x, L0.y, 0); cl.rotation.set(0, 0, 0); }
      else {                                                                              // lift: dome + hand rise up-right, tilting like the mockup
        const k = back(u), up = k * 1.6, rt = k * 3.4; cl.position.set(L0.x + rt, L0.y + up, 0); cl.rotation.z = -.62 * eo(u); cl.rotation.y = .2 * eo(u);
        const kz = cl.rotation.z, kk = S.dome.userData.knobY; const hov = md.name === 'open' ? Math.sin((now - md.t0) / 1000 * 2.4) * .06 : 0; cl.position.y += hov; hp = new T.Vector3(cl.position.x - Math.sin(kz) * kk + .15, cl.position.y + Math.cos(kz) * kk + .12, .3); curl = 1; ang = .18 + kz * .5;
      }
      hand.position.copy(hp); hand.rotation.set(0, 0, ang);
      S.fingers.forEach(f => { const c = curl * 1.25; f.rotation.set(0, 0, -c * .25); f.userData.up.rotation.z = c * .1; f.userData.lo.rotation.z = c * .8; f.position.x = -.55 + c * -.04; });
      S.thumb.rotation.set(.5, 0, .3 + curl * .5);
      shadowS = md.name === 'lift' ? 1 - eo(u) * .1 : 1;
      if (md.name === 'lift' && u >= 1) { this.mode = { name: 'open', t0: now, dur: 1e9 }; }
    }
    // shadow follows the dome's footprint on the counter
    this.shadow.position.set(cl.position.x * .35 + L0.x * .65, L0.y - .1, 0); this.shadow.scale.set(shadowS * (1 + (cl.position.y - L0.y) * .05), shadowS, 1); this.shadow.material.opacity = md.name === 'open' ? .12 : Math.max(0, shadowA);
    this.shadow.rotation.x = 0;
    // steam
    if (this.steamOn) {
      const t = (now - this.steamT) / 1000, P0 = this.w2(SERVE.PLATE.x, 800);
      this.steam.forEach((s, i) => { const k = ((t * .35 + s.userData.ph) % 1); s.position.set(P0.x + s.userData.x * .6 + Math.sin(t * 2 + i) * .3, P0.y + k * 3.2, 1.2); s.scale.setScalar(1.1 + k * 2.2); s.material.opacity = Math.sin(k * Math.PI) * .32 * Math.min(1, t * 2); });
    }
    this.ren.render(this.scene, this.cam);
  },

  exit() {
    cancelAnimationFrame(this.raf); try { this.ren && this.ren.dispose(); } catch (e) { } this.ren = null;
    try { this.scene && this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } catch (e) { }
    setDim(0);
  },
};
