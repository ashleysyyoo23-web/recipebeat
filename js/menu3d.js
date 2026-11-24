'use strict';
/* ===== menu: free-roam kitchen. The room is a pre-rendered plate (assets/ui/menu_bg.jpg); a fixed 3D camera that matches the plate's perspective
   (fitted to the pink rings / floor planks / counter edge of the reference render) draws the characters, dishes, rings, glow and shadows on top.
   Camera: pos (2.0, 12.0, 16.95) looking at (2.0, 2.38, -3.0), vertical fov 26.94. World units ~ 1 unit = 100 px at the ring depth. ===== */

const MENU3D = {
  DISH_X: [-4.6, 0, 4.6],                 // jy 제육볶음 · dj 된장찌개 · gd 고등어 구이 (same order as MENUS)
  FOOD: ['food_jy', 'food_dj', 'food_gd'],
  DISH_W: [2.9, 2.7, 3.2], DISH_SCALE: .75,     // dishes are drawn at DISH_W then the whole group is scaled (4x smaller)
  PLATE_D: 21.5, ZOOM: 1.2, PAN_Y: .85, FOLLOW_Z: .25,   // camera follow: plate depth, zoom, vertical pan
  PLATE_W: 3300, PLATE_EXT: 1300, PPU: 100.98, FOLLOW_SX: 1450,   // plate = original view + 1300 px extension on the left; the character is kept at screen x = 1450 (right half) while the plate allows
  RING_Z: -3.08, RING_R: 1.3,             // pink floor rings (same place as in the reference)
  COUNTER_H: 1.54, COUNTER_Z: -5.88,      // counter top height / depth centre (front edge z = -4.68)
  CAM: { x: 2.0, y: 12.0, z: 16.95, ly: 2.38, lz: -3.0, fov: 26.94 },
  BOUNDS: { x0: -6.2, x1: 10.2, z0: -3.7, z1: 0.2 },
  NEAR: 1.55,
  // 2D fallback (same plate, screen coordinates)
  PX: [334, 798, 1263], PY: 776,
};

function m3dCanvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
function m3dGlowTex(inner, outer) { return m3dCanvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, inner); r.addColorStop(.4, outer); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }); }
function m3dStarTex() { return m3dCanvasTex(64, 64, (g) => { g.translate(32, 32); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 28, a = i * Math.PI / 4; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); }); }
function m3dRaysTex() {               // fan of light rays rising from the bottom centre (like the reference's golden burst)
  return m3dCanvasTex(512, 384, (g, w, h) => {
    g.translate(w / 2, h);
    for (let i = 0; i < 9; i++) {
      const a = (-62 + i * 15.5) * Math.PI / 180, wd = (i % 2 ? .075 : .045), len = h * (i % 3 === 0 ? .98 : .72);
      const gr = g.createLinearGradient(0, 0, Math.sin(a) * len, -Math.cos(a) * len); gr.addColorStop(0, 'rgba(255,238,140,.85)'); gr.addColorStop(1, 'rgba(255,238,140,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a - wd) * len, -Math.cos(a - wd) * len); g.lineTo(Math.sin(a + wd) * len, -Math.cos(a + wd) * len); g.closePath(); g.fill();
    }
  });
}

SCENES.menu = {
  enter() {
    this.mode2d = false; this.sel = -1; this.locked = false; this.tok = Scene.token; this.t = 0;
    try { this.init3d(); } catch (err) { console.error(err); this.fallback(err); }
  },

  /* ---------------------------------------------------------------- 3D ---------------------------------------------------------------- */
  init3d() {
    const T = THREE, M = MENU3D, C = M.CAM, loader0 = new T.TextureLoader();
    setBg('menu_bg', { instant: true }); G.resetStats(); G.picked = new Set();
    this.pos = new T.Vector3(M.DISH_X[Math.max(0, G.sel)], 0, -1.0); this.vel = new T.Vector3(); this.yaw = 0; this.walk = 0;

    const cv = document.createElement('canvas'); cv.className = 'c3d'; L.scene.appendChild(cv); this.cv = cv;
    const R = this.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true });
    R.setPixelRatio(2) /* 2x supersampling: the stage is scaled down on screen, so MSAA alone leaves stair-steps on the edges */; R.setSize(2000, 1125, false); cv.style.width = '2000px'; cv.style.height = '1125px'; R.setClearColor(0x000000, 0);
    const sc = this.scene = new T.Scene();
    const cam = this.cam = new T.PerspectiveCamera(C.fov, 2000 / 1125, .1, 100); cam.position.set(C.x, C.y, C.z); cam.lookAt(C.x, C.ly, C.lz);

    // ---- the room plate: a textured plane fixed in the world, perpendicular to the reference camera and sized so that the reference view fills it exactly
    { const ref = new T.PerspectiveCamera(C.fov, 2000 / 1125); ref.position.set(C.x, C.y, C.z); ref.lookAt(C.x, C.ly, C.lz); ref.updateMatrixWorld(true);
      const fwd = new T.Vector3(); ref.getWorldDirection(fwd); const hh = 2 * M.PLATE_D * Math.tan(C.fov * Math.PI / 360);
      const tex = loader0.load('assets/ui/menu_plate.jpg?v=' + window.__v); tex.anisotropy = 8;
      const upp = hh / 1125; this.upp = upp;                                                         // world units per plate pixel at the plate depth
      const plate = new T.Mesh(new T.PlaneGeometry(upp * M.PLATE_W, hh), new T.MeshBasicMaterial({ map: tex, depthWrite: false, depthTest: false }));
      const right = new T.Vector3(1, 0, 0).applyQuaternion(ref.quaternion);
      plate.position.copy(ref.position).addScaledVector(fwd, M.PLATE_D).addScaledVector(right, upp * ((M.PLATE_W - 2 * M.PLATE_EXT - 2000) / 2 - 0) * 0 - upp * (M.PLATE_EXT) / 1 * 0 + upp * ((M.PLATE_W / 2) - (M.PLATE_EXT + 1000)));
      plate.quaternion.copy(ref.quaternion); plate.renderOrder = -10; sc.add(plate); this.plate = plate; }
    this.camT = new T.Vector3(C.x, C.ly, C.lz); this.pan = new T.Vector2(0, 0);
    // Everything that must look 'stuck to the room' is moved onto the plate's depth: scaling about the reference camera leaves the reference view unchanged,
    // and an object at the plate depth slides exactly like the plate when the camera follows (no parallax drift).
    const cam0 = this.cam0 = new T.Vector3(C.x, C.y, C.z), f0 = new T.Vector3(C.x - C.x, C.ly - C.y, C.lz - C.z).normalize();
    const depthOf = p => p.clone().sub(cam0).dot(f0);
    const K = this.K = M.PLATE_D / depthOf(new T.Vector3(0, 0, M.RING_Z));
    const root = this.rootG = new T.Group(); root.scale.setScalar(K); root.position.copy(cam0).multiplyScalar(1 - K); sc.add(root);   // chick, shadow, rings live here
    const lock = (obj, p, s) => { const kd = M.PLATE_D / depthOf(p); obj.position.copy(cam0).addScaledVector(p.clone().sub(cam0), kd); obj.scale.setScalar(s * kd); };
    cam.fov = 2 * Math.atan(Math.tan(C.fov * Math.PI / 360) / M.ZOOM) * 180 / Math.PI; cam.updateProjectionMatrix();
    sc.add(new T.HemisphereLight(0xffffff, 0xffe9dc, .6)); sc.add(new T.AmbientLight(0xffffff, .26)); const dl = new T.DirectionalLight(0xffffff, .34); dl.position.set(-5, 9, 5); sc.add(dl);
    const loader = new T.TextureLoader(), starTex = m3dStarTex(), glowTex = m3dGlowTex('rgba(255,244,170,.95)', 'rgba(255,190,70,.45)'), raysTex = m3dRaysTex();
    const camElev = Math.atan2(C.y - M.COUNTER_H, C.z - M.COUNTER_Z);          // plates are tilted to face the camera so the photo keeps its perspective

    // ---- pink rings on the floor (real 3D, same size/place as the reference)
    this.rings = M.DISH_X.map(x => {
      const m = new T.Mesh(new T.RingGeometry(M.RING_R * .79, M.RING_R, 64), new T.MeshBasicMaterial({ color: 0xF59DC4, transparent: true, opacity: .96, side: T.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, .02, M.RING_Z); root.add(m); return m;
    });

    // ---- dishes on the counter
    this.dishes = [];
    M.DISH_X.forEach((x, i) => {
      const g = new T.Group(); lock(g, new T.Vector3(x, M.COUNTER_H, M.COUNTER_Z), M.DISH_SCALE); sc.add(g);   // locked to the plate
      const ringM = new T.Mesh(new T.RingGeometry(1.32, 1.62, 64), new T.MeshBasicMaterial({ color: 0xFFD84A, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); ringM.rotation.x = -Math.PI / 2; ringM.position.y = .03; g.add(ringM);
      const disc = new T.Mesh(new T.CircleGeometry(1.5, 48), new T.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = .025; g.add(disc);
      const rays = new T.Mesh(new T.PlaneGeometry(6.4, 4.8).translate(0, 2.4, 0), new T.MeshBasicMaterial({ map: raysTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); rays.position.set(0, .2, -.9); rays.rotation.x = -camElev; g.add(rays);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); halo.scale.set(5.2, 3.6, 1); halo.position.set(0, 1.4, -.3); g.add(halo);
      const cs = new T.Mesh(new T.PlaneGeometry(M.DISH_W[i] * .95, M.DISH_W[i] * .5), new T.MeshBasicMaterial({ map: m3dGlowTex('rgba(60,30,10,.34)', 'rgba(60,30,10,.15)'), transparent: true, depthWrite: false })); cs.rotation.x = -Math.PI / 2; cs.position.set(.12, .02, .15); g.add(cs);   // contact shadow
      const w = M.DISH_W[i], dm = new T.MeshBasicMaterial({ transparent: true, alphaTest: .04 });
      const plane = new T.Mesh(new T.PlaneGeometry(w, w * .6).translate(0, w * .3, 0), dm); plane.position.set(0, .04, .05); plane.rotation.x = -(camElev + .1); g.add(plane);   // pivot = bottom edge, leans back to face the camera
      loader.load(sprite(M.FOOD[i]), tex => { tex.anisotropy = 8; dm.map = tex; dm.needsUpdate = true; const a = tex.image.height / tex.image.width; plane.geometry.dispose(); plane.geometry = new T.PlaneGeometry(w, w * a).translate(0, w * a / 2, 0); });
      const sparks = []; for (let k = 0; k < 10; k++) { const s = new T.Sprite(new T.SpriteMaterial({ map: starTex, color: 0xfff0a0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); s.userData = { ph: Math.random() * 6.28, sp: .5 + Math.random() * .7, ox: (Math.random() - .5) * 3.4 }; g.add(s); sparks.push(s); }
      this.dishes.push({ g, ringM, disc, rays, halo, plane, sparks, glow: 0 });
    });

    // ---- the chosen character: sprite first, rigged GLB as soon as it is loaded
    const ch = G.char(0), chickMat = new T.MeshBasicMaterial({ transparent: true, alphaTest: .05 });
    const CH = 2.55, chick = this.chick = new T.Mesh(new T.PlaneGeometry(CH * .8, CH).translate(0, CH / 2, 0), chickMat); root.add(chick);
    loader.load(sprite(ch.sprite), tex => { tex.anisotropy = 4; chickMat.map = tex; chickMat.needsUpdate = true; const a = tex.image.height / tex.image.width; chick.geometry.dispose(); chick.geometry = new T.PlaneGeometry(CH / a, CH).translate(0, CH / 2, 0); });
    const shMat = new T.MeshBasicMaterial({ map: m3dGlowTex('rgba(70,30,5,.34)', 'rgba(70,30,5,.17)'), transparent: true, depthWrite: false });
    this.shadow = new T.Mesh(new T.PlaneGeometry(2.9, 1.5), shMat); this.shadow.rotation.x = -Math.PI / 2; root.add(this.shadow);
    this.c3 = null; if (ch.glb && CHAR3D.ok()) CHAR3D.load(ch).then(c => { if (!this.ren) return; root.add(c.root); this.c3 = c; chick.visible = false; }).catch(e => console.warn('glb failed, keeping the sprite', e));

    // ---- UI frame (banner + translucent footer) on top, "A" bubble
    this.hud = el('img', 'hud3d', L.scene); this.hud.src = 'assets/ui/menu_hud.png'; el('img', 'mbanner', L.scene).src = 'assets/ui/menu_banner.png';
    this.bub = el('div', 'abub', L.scene, 'A'); this.bub.style.opacity = 0;
    this.bindInput(); this.chick.position.set(this.pos.x, 0, this.pos.z); this.follow(0, true);
  },

  bindInput() {
    const ok = guard(.45);
    this.off = busOn(e => {
      if (!ok() || this.locked) return;
      if (isConfirm(e)) { if (this.sel >= 0) this.choose(); else sfxSafe('nope'); }
      else if (isBack(e)) { sfxSafe('back'); this.off(); go('charsel'); }   // B = back to character select
    });
    if (typeof ac !== 'undefined' && ac) { try { musicPlay('victory', 116, now() + .1, null, 'jy'); } catch (e) { } }
    setKeys('방향키 이동 · 요리 앞에서 Enter(A) 선택 · Esc 뒤로');
  },

  /* camera follow: slide the camera sideways until the character's screen x equals FOLLOW_SX (clamped so the plate edge never shows) */
  follow(dt, snap) {
    const M = MENU3D, C = M.CAM, Z = M.ZOOM, T = THREE, upp = this.upp, view = 1000 / Z, k = snap ? 1 : Math.min(1, dt * 6);
    const lo = (-(M.PLATE_EXT + 1000) + view) * upp * .985, hi = (1000 - view) * upp * .985;
    const ty = clamp((this.pos.z + 1.7) * M.FOLLOW_Z, -M.PAN_Y, M.PAN_Y); this.pan.y += (ty - this.pan.y) * k;
    const place = () => { this.cam.position.set(C.x + this.pan.x, C.y + this.pan.y, C.z); this.cam.lookAt(C.x + this.pan.x, C.ly + this.pan.y, C.lz); this.cam.updateMatrixWorld(true); };
    for (let it = 0; it < (snap ? 4 : 1); it++) {
      place();
      const wp = new T.Vector3(this.pos.x, 1.2, this.pos.z); this.rootG.localToWorld(wp);
      const v = wp.clone().project(this.cam), sx = (v.x * .5 + .5) * 2000;
      const fwd = new T.Vector3(); this.cam.getWorldDirection(fwd); const depth = wp.clone().sub(this.cam.position).dot(fwd);
      const ppu = 1125 / (2 * Math.tan(this.cam.fov * Math.PI / 360)) / depth;                    // screen px per world unit at the character's depth
      const want = clamp(this.pan.x + (sx - M.FOLLOW_SX) / ppu, lo, hi);
      this.pan.x += (want - this.pan.x) * k;
    }
    place();
  },

  stickVec() {
    let x = 0, y = 0, m = 0;
    P.hands.forEach(h => { if (!h.connected) return; const q = Math.hypot(h.stick.x, h.stick.y); if (q > m) { m = q; x = h.stick.x; y = h.stick.y; } });
    if (m > 1) { x /= m; y /= m; }
    return [x, y];
  },

  /* the dish card (left side) of the dish the character is standing in front of */
  showCard(i) {
    if (!this.cards) { this.cards = MENUS.map(m => { const c = el('img', 'mcard', L.scene); c.src = `assets/ui/mc/${m.id}.png?v=${window.__v}`; c.style.width = px(Math.round(({ gd: 922, jy: 830, dj: 853 }[m.id] || 900) * 1.126)); return c; }); }
    this.cards.forEach((c, k) => c.classList.toggle('on', k === i));
  },
  near(i) { this.showCard(i); this.sel = i; if (i >= 0) { sfxSafe('ding'); G.sel = i; G.menu = MENUS[i]; P.hands.forEach(h => h.rumble && h.rumble(.5, .3, 60)); try { musicPlay('victory', MENUS[i].bpm, now() + .08, null, MENUS[i].id); } catch (e) { } } },

  update(dt) {
    if (this.mode2d) { this.update2d(dt); return; }
    if (!this.ren) return;
    const T = THREE, M = MENU3D; this.t += dt; const t = this.t;
    if (!this.locked) { const [sx, sy] = this.stickVec(), SPEED = 6.2, k = Math.min(1, dt * 10); this.vel.x += (sx * SPEED - this.vel.x) * k; this.vel.z += (sy * SPEED - this.vel.z) * k; }
    else this.vel.multiplyScalar(.8);
    const B = M.BOUNDS; this.pos.x = clamp(this.pos.x + this.vel.x * dt, B.x0, B.x1); this.pos.z = clamp(this.pos.z + this.vel.z * dt, B.z0, B.z1);
    const spd = Math.hypot(this.vel.x, this.vel.z); this.walk += dt * (spd > .3 ? 13 : 0);
    const hop = spd > .3 ? Math.abs(Math.sin(this.walk)) * .2 : Math.sin(t * 3) * .03;
    if (this.c3) {
      const want = spd > .6 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw; let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * 10);   // keeps its heading when it stops
      this.c3.root.position.set(this.pos.x, 0, this.pos.z); this.c3.root.rotation.y = this.yaw; this.c3.tick(dt, spd / 6.2, this.locked);
    } else {
      this.chick.position.set(this.pos.x, hop, this.pos.z); if (Math.abs(this.vel.x) > .4) this.chick.scale.x = Math.sign(this.vel.x) >= 0 ? 1 : -1;
    }
    this.shadow.position.set(this.pos.x + .35, .03, this.pos.z + .1); this.shadow.scale.setScalar(1 - Math.min(hop, .2) * .5);

    let near = -1; M.DISH_X.forEach((x, i) => { if (Math.hypot(this.pos.x - x, this.pos.z - M.RING_Z) < M.NEAR) near = i; });
    if (near !== this.sel) this.near(near);
    this.rings.forEach((r, i) => { const on = i === near; r.material.color.setHex(on ? 0xFFB6D6 : 0xF59DC4); r.scale.setScalar(on ? 1 + Math.sin(t * 7) * .04 : 1); });
    this.dishes.forEach((d, i) => {
      const on = i === near; d.glow += ((on ? 1 : 0) - d.glow) * Math.min(1, dt * 9); const gl = d.glow, pul = .75 + Math.sin(t * 6) * .25;
      d.ringM.material.opacity = gl * (.55 + pul * .45); d.disc.material.opacity = gl * .8; d.halo.material.opacity = gl * (.5 + pul * .35); d.rays.material.opacity = gl * (.55 + pul * .3);
      d.plane.position.y += ((.04 + gl * (.16 + Math.sin(t * 5) * .06)) - d.plane.position.y) * Math.min(1, dt * 12);
      d.sparks.forEach(s => { const u = s.userData, p = ((t * u.sp + u.ph) % 1); s.position.set(u.ox * .8, .6 + p * 3.2, .3); s.scale.setScalar((.18 + .2 * Math.sin(p * 3.14)) * (.6 + gl)); s.material.opacity = gl * Math.sin(p * 3.14) * .95; s.material.rotation = t * 2 + u.ph; });
    });
    if (near >= 0) { const v = this.dishes[near].g.localToWorld(new T.Vector3(2.75, 2.25, 1.0)).project(this.cam); this.bub.style.left = px((v.x * .5 + .5) * 2000); this.bub.style.top = px((-v.y * .5 + .5) * 1125); this.bub.style.opacity = 1; this.bub.style.transform = `translate(-50%,-50%) scale(${1 + Math.sin(t * 7) * .08})`; }
    else this.bub.style.opacity = 0;
    this.follow(dt, false);
    this.ren.render(this.scene, this.cam);
  },

  /* ------------------------------------------------- 2D fallback (no WebGL): same plate, sprites placed by screen position ------------------------------------------------- */
  fallback(err) {
    const M = MENU3D;
    try { this.ren && this.ren.dispose(); } catch (e) { } this.ren = null; clearLayer('scene'); this.locked = false; this.sel = -1; this.t = 0; this.mode2d = true; G.picked = new Set();
    { const eb = document.getElementById('errbar'); if (eb) eb.style.display = 'none'; }
    setBg('menu_bg', { instant: true });
    this.px = M.PX[Math.max(0, G.sel)]; this.py = 930; this.vx = 0; this.vy = 0; this.face = 1; this.walk = 0;
    this.dEls = M.FOOD.map((f, i) => { const w = el('div', 'fdish', L.scene); w.style.left = px(M.PX[i]); el('div', 'fglow', w); el('img', '', w).src = sprite(f); return w; });
    this.rEls = M.PX.map(x => el('div', 'fpink', L.scene, '', { left: px(x), top: px(M.PY) }));
    this.chickEl = el('img', 'fchick', L.scene); this.chickEl.src = sprite(G.charSprite(0));
    el('img', 'hud3d', L.scene).src = 'assets/ui/menu_hud.png'; el('img', 'mbanner', L.scene).src = 'assets/ui/menu_banner.png';
    this.bub = el('div', 'abub', L.scene, 'A'); this.bub.style.opacity = 0;
    this.bindInput();
  },
  update2d(dt) {
    const M = MENU3D, t = this.t += dt, [sx, sy] = this.locked ? [0, 0] : this.stickVec(), k = Math.min(1, dt * 10);
    this.vx += (sx * 700 - this.vx) * k; this.vy += (sy * 360 - this.vy) * k;
    this.px = clamp(this.px + this.vx * dt, 100, 1900); this.py = clamp(this.py + this.vy * dt, 760, 985);
    const spd = Math.hypot(this.vx, this.vy); this.walk += dt * (spd > 40 ? 13 : 0); if (Math.abs(this.vx) > 40) this.face = Math.sign(this.vx);
    const sc = 1 + (this.py - 776) * .001, hop = spd > 40 ? Math.abs(Math.sin(this.walk)) * 20 : Math.sin(t * 3) * 3;
    this.chickEl.style.left = px(this.px); this.chickEl.style.top = px(this.py - hop); this.chickEl.style.transform = `translate(-50%,-100%) scale(${this.face * sc},${sc})`;
    let near = -1; M.PX.forEach((x, i) => { if (Math.hypot((this.px - x) / 1.4, this.py - M.PY) < 130) near = i; });
    if (near !== this.sel) this.near(near);
    this.dEls.forEach((d, i) => d.classList.toggle('on', i === near)); this.rEls.forEach((r, i) => r.classList.toggle('on', i === near));
    if (near >= 0) { this.bub.style.left = px(M.PX[near] + 200); this.bub.style.top = px(470); this.bub.style.opacity = 1; this.bub.style.transform = `translate(-50%,-50%) scale(${1 + Math.sin(t * 7) * .08})`; } else this.bub.style.opacity = 0;
  },

  async choose() {
    this.locked = true; const tok = Scene.token; sfxSafe('ok'); P.hands.forEach(h => h.rumble && h.rumble(1, .7, 160));
    G.sel = this.sel; G.menu = MENUS[this.sel];
    setDim(.62);
    popup({ text: `${G.menu.name}${josa(G.menu.name, '을', '를')} 선택했어요!<br>냉장고로 이동할게요.`, pill: true, sprite: null });
    this.chickEl && (this.chickEl.style.visibility = 'hidden'); this.cv && (this.cv.style.visibility = 'hidden');          // the walking model gives way to the run clips
    G.players().forEach((q, i) => {                                       // the chosen characters run off to the fridge (supplied run-cycle clips, one per character)
      const w = el('div', 'runner', L.popup); w.style.top = px(i ? 290 : 220); w.style.animationDelay = (i * .22) + 's';
      el('div', 'rshadow', w); const im = el('img', '', w); im.src = `assets/sprites/run/${G.char(q).id}.webp?v=${window.__v}`;
    });
    this.off && this.off();
    await sleep(2400); if (!sceneAlive(tok)) return; go('fridge');
  },
  exit() {
    this.off && this.off();
    try { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); } }); this.ren.dispose(); } catch (e) { }
    this.ren = null; this.mode2d = false;
  },
};
