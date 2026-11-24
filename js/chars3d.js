'use strict';
/* ===== rigged GLB characters. The models have a skeleton but NO animation clips, so walk / idle / happy are procedural:
   bones are swung around WORLD axes (x = forward/back swing, y = turn, z = arms down / up) whatever the bone's own axes are. ===== */
function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }
/* per-character colour grade so the in-game render matches the character sheets (the baked textures are more saturated than the sheets) */
const CHAR_GRADE = { cat: { sat: .75, gain: [.9, 1.25, 1.0] } };
const CHAR3D = {
  cache: {},
  TARGET_H: 2.55,
  ok() { return typeof THREE !== 'undefined' && THREE.GLTFLoader; },
  /* start downloading the model in the background (title screen), so the select screen is instant */
  prefetch(ch) { if (!ch.glb || !this.ok()) return; const get = url => new Promise((res, rej) => new THREE.GLTFLoader().load(url, res, undefined, rej)); if (!this.cache[ch.id]) { const p = this.cache[ch.id] = get(ch.glb.replace('assets/models/', 'assets/models_hq/')).catch(() => get(ch.glb)).catch(() => get(ch.glb + '.wasm')); p.catch(() => { if (this.cache[ch.id] === p) delete this.cache[ch.id]; }); } },
  load(ch) {
    /* the artifact host does not serve .glb files, so the shared copy ships them as <name>.glb.wasm (same bytes) -> try both */
    const get = url => new Promise((resolve, reject) => new THREE.GLTFLoader().load(url, resolve, undefined, reject));
    if (!this.cache[ch.id]) { const p = this.cache[ch.id] = get(ch.glb.replace('assets/models/', 'assets/models_hq/')).catch(() => get(ch.glb)).catch(() => get(ch.glb + '.wasm')); p.catch(() => { if (this.cache[ch.id] === p) delete this.cache[ch.id]; }); }   // a failed load is not remembered: the next try starts over
    return this.cache[ch.id].then(g => this.build(g, ch));
  },
  /* every call gets its own copy of the model (SkeletonUtils-free: re-parse is avoided by cloning via scene.clone with skinned fix) */
  build(g, ch) {
    const T = THREE, src = g.scene;
    const root = new T.Group(), model = cloneSkinned(src); root.add(model);
    model.traverse(o => { if (o.material) { const m = o.material = o.material.clone(); ['map', 'emissiveMap'].forEach(k => { if (m[k]) m[k].encoding = T.LinearEncoding; }); const gr = CHAR_GRADE[ch.id]; if (gr) { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float lum_ = dot(diffuseColor.rgb, vec3(.299,.587,.114)); float c_ = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb = mix(vec3(lum_), diffuseColor.rgb, mix(1., ' + gr.sat.toFixed(3) + ', clamp(c_ * 3., 0., 1.))) * mix(vec3(1.), vec3(' + gr.gain.map(v => v.toFixed(3)).join(',') + '), clamp(c_ * 3., 0., 1.));'); }; m.customProgramCacheKey = () => 'grade' + ch.id; }
      m.metalness = 0; m.metalnessMap = null; m.roughnessMap = null; m.roughness = .78; if (m.normalScale) m.normalScale.set(.6, .6); m.needsUpdate = true; o.frustumCulled = false; } });
    const sc = this.TARGET_H / 0.98; root.scale.setScalar(sc);
    const bones = {}; const all = [];
    model.updateMatrixWorld(true);
    model.traverse(o => { if (o.isBone) { all.push(o); o.userData.rest = o.quaternion.clone(); o.userData.restPos = o.position.clone(); } });
    const find = re => all.filter(b => re.test(b.name));
    const side = b => { const v = new T.Vector3(); b.getWorldPosition(v); return v.x >= 0 ? 1 : -1; };
    const pick = (re) => { const l = find(re); const o = { L: null, R: null }; l.forEach(b => { const s = /l$/i.test(b.name) ? 'L' : /r$/i.test(b.name) ? 'R' : null; if (s) o[s] = b; }); return o; };
    const B = {
      hips: find(/^hips$/i)[0], spine: find(/^spine$/i)[0], chest: find(/^chest$/i)[0], head: find(/^head$/i)[0],
      leg: pick(/^(leg|thigh)[._]?[lr]$/i), arm: pick(/^(upperarm|wing1)[._]?[lr]$/i), ear: pick(/^ear1?[._]?[lr]$/i),   // three.js drops the '.' from node names (Leg.L -> LegL)
      tail: find(/^tail(_1)?$/i)[0],
    };
    // The rest pose is a T-pose (arms along world x). Work out, per arm, the z-rotation that lets it hang down (and the one that raises it),
    // so that a swing about world x is a real forward/back swing instead of a twist.
    const armDown = {}, armUp = {}, armWing = {};
    ['L', 'R'].forEach(s => {
      const a = B.arm[s]; if (!a) return;
      a.updateWorldMatrix(true, false); const p = new T.Vector3(), q = new T.Vector3(); a.getWorldPosition(p);
      const kid = a.children.find(c => c.isBone);
      if (kid) kid.getWorldPosition(q); else { const wq = new T.Quaternion(); a.getWorldQuaternion(wq); q.set(0, 1, 0).applyQuaternion(wq).add(p); }
      const d = new T.Vector2(q.x - p.x, q.y - p.y).normalize(), sd = (p.x >= 0 ? 1 : -1), wing = /wing/i.test(a.name); armWing[s] = wing;
      const ang = (tx, ty) => Math.atan2(d.x * ty - d.y * tx, d.x * tx + d.y * ty);
      armDown[s] = clampN(ang(sd * Math.sin(wing ? 1.3 : 1.15), -Math.cos(wing ? 1.3 : 1.15)), -1.8, 1.8);
      armUp[s] = clampN(ang(sd * Math.sin(.5), Math.cos(.5)), -2.6, 2.6);
    });
    const qw = new T.Quaternion(), qa = new T.Quaternion(), qp = new T.Quaternion(), qpi = new T.Quaternion(), V = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) };
    const rot = (b, list) => {                         // list: [[axis, angle], ...] in world space, applied on top of the rest orientation
      if (!b) return; b.quaternion.copy(b.userData.rest); if (!list.length) return;
      if (b.parent) { b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qp); } else qp.identity(); qpi.copy(qp).invert();
      list.forEach(([ax, an]) => { qa.setFromAxisAngle(V[ax], an); b.quaternion.premultiply(qpi.clone().multiply(qa).multiply(qp)); });
    };
    const st = { phase: 0, t: Math.random() * 10, happy: 0, speed: 0, ct: 1, knife: false, kn: null };
    /* big kitchen knife held in the right hand (chop stage): built lazily, follows the hand bone, blade direction follows the arm swing */
    const armEnd = a => { let b = a; while (b) { const k = b.children.find(c => c.isBone); if (!k) break; b = k; } return b; };
    const makeKnife = () => {
      const g = new T.Group(), steel = new T.MeshPhongMaterial({ color: 0xE4EAF0, specular: 0xffffff, shininess: 70, side: T.DoubleSide }), wood = new T.MeshLambertMaterial({ color: 0x8A4521 }), gold = new T.MeshPhongMaterial({ color: 0xC9CBD2, specular: 0xffffff, shininess: 60 });
      const handle = new T.Mesh(new T.CylinderGeometry(.034, .04, .2, 14), wood); handle.position.y = .02; g.add(handle);
      const guard = new T.Mesh(new T.BoxGeometry(.1, .03, .05), gold); guard.position.y = .13; g.add(guard);
      const sh = new T.Shape(); sh.moveTo(-.055, 0); sh.lineTo(.055, 0); sh.lineTo(.055, .62); sh.lineTo(-.03, .74); sh.lineTo(-.055, .6); sh.closePath();
      const blade = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .02, bevelEnabled: false }), steel); blade.position.set(0, .145, -.01); g.add(blade);
      g.traverse(o => { o.frustumCulled = false; }); return g;
    };
    const tick = (dt, speed, happy) => {
      st.t += dt; st.speed += (speed - st.speed) * Math.min(1, dt * 10); st.phase += dt * (6 + st.speed * 5) * (st.speed > .05 ? 1 : 0);
      st.happy += ((happy ? 1 : 0) - st.happy) * Math.min(1, dt * 8);
      const s = Math.min(1, st.speed), sp = Math.sin(st.phase), t = st.t, hp = st.happy, idle = 1 - s;
      const sw = sp * .75 * s;                                                  // leg / arm swing
      model.traverse(o => { if (o.isBone) o.position.copy(o.userData.restPos); });
      if (B.hips) { B.hips.position.y += Math.abs(sp) * .035 * s + Math.sin(t * 2.2) * .006 * idle + hp * Math.abs(Math.sin(t * 9)) * .05; }
      // top-down order matters (parents first)
      rot(B.hips, [['y', sp * .16 * s], ['x', .10 * s]]);
      rot(B.spine, [['y', -sp * .12 * s], ['x', Math.sin(t * 2.2) * .02 * idle]]);
      rot(B.chest, [['y', -sp * .08 * s], ['x', Math.sin(t * 2.2 + .5) * .03 * idle]]);
      rot(B.head, [['z', Math.sin(t * 1.3) * .06 * idle + Math.sin(st.phase * 2) * .04 * s], ['x', -.08 * s]]);
      ['L', 'R'].forEach((sd, i) => {
        const dir = i ? -1 : 1;
        rot(B.leg[sd], [['x', sw * dir]]);
        const a = B.arm[sd]; if (a) {
          const base = armDown[sd] * (1 - hp) + armUp[sd] * hp + Math.sin(t * 1.6 + i) * .05 * idle;
          const flap = armWing[sd] ? Math.sin(st.phase * 2 + i) * .5 * s * (i ? -1 : 1) * -1 : 0;           // wings flap while walking, real arms swing
          rot(a, [['z', base + flap + hp * Math.sin(t * 12 + i * 3) * .35], ['x', armWing[sd] ? 0 : -sw * dir * 1.05]]);
        }
        if (a && st.knife && sd === 'R' && st.ct < 1) {                    // chop swing of the knife arm, built in the character's own frame (z = raise sideways, x = swing forward)
          const u = st.ct, ease = k => 1 - Math.pow(1 - k, 3), wind = ease(Math.min(1, u / .34)), hit = u < .34 ? 0 : Math.min(1, (u - .34) / .14), back = u < .56 ? 0 : ease(Math.min(1, (u - .56) / .44));
          let zeta = -2.7 * wind * (1 - hit) + -1.25 * hit, phi = -.7 * hit;                  // windup: arm up beside the head; strike: down and forward
          zeta *= 1 - back; phi *= 1 - back;
          st.qr = (st.qr || new T.Quaternion()).setFromAxisAngle(new T.Vector3(0, 0, 1), zeta).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), phi));
          const qR = root.getWorldQuaternion(qw).clone(), qWorld = qR.clone().multiply(st.qr).multiply(qR.clone().invert());
          if (a.parent) { a.parent.updateWorldMatrix(true, false); a.parent.getWorldQuaternion(qp); } qpi.copy(qp).invert(); a.quaternion.copy(a.userData.rest);
          a.quaternion.premultiply(qpi.clone().multiply(qWorld).multiply(qp));
        }
        if (B.ear[sd]) rot(B.ear[sd], [['x', Math.sin(t * 3 + i) * .12 * idle + sp * .25 * s], ['z', (i ? 1 : -1) * Math.sin(t * 2) * .06]]);
      });
      rot(B.tail, [['y', Math.sin(t * 2.4) * .3 * idle + Math.sin(st.phase) * .45 * s + hp * Math.sin(t * 12) * .5]]);
      root.updateMatrixWorld(true);
      if (st.kn && B.arm.R) {                                                 // the knife sits in the hand; its blade continues the arm (b = arm angle + 180 deg)
        const hand = armEnd(B.arm.R), v = new T.Vector3(); hand.getWorldPosition(v); root.worldToLocal(v);
        st.kn.position.copy(v);
        if (st.ct < 1 && st.qr) st.kn.quaternion.copy(st.qr).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI)); else st.kn.rotation.set(-.2, 0, .5);
        st.kn.visible = true; if (st.ct < 1) st.ct = Math.min(1, st.ct + dt / .5);
      }
    };
    const api = { root, tick, ch };
    api.setKnife = on => { st.knife = !!on; if (on && !st.kn) { st.kn = makeKnife(); root.add(st.kn); } if (st.kn) st.kn.visible = !!on; };
    api.chop = () => { st.ct = 0; };
    api.pose = u => { st.ct = u; };            // debug: freeze the swing at u (0..1)
    api.chopping = () => st.ct < 1;
    return api;
  },
};

/* skinned-mesh clone (r128 has no SkeletonUtils in the core build): clone the node tree and re-bind skeletons to the cloned bones */
function cloneSkinned(src) {
  const T = THREE, clone = src.clone(true), srcBones = {}, map = {};
  src.traverse(o => { if (o.isBone) srcBones[o.uuid] = o; });
  const byName = {}; clone.traverse(o => { if (o.isBone) byName[o.name] = o; });
  const srcMeshes = [], dstMeshes = []; src.traverse(o => { if (o.isSkinnedMesh) srcMeshes.push(o); }); clone.traverse(o => { if (o.isSkinnedMesh) dstMeshes.push(o); });
  srcMeshes.forEach((s, i) => {
    const d = dstMeshes[i]; const bones = s.skeleton.bones.map(b => byName[b.name]);
    d.skeleton = new T.Skeleton(bones, s.skeleton.boneInverses.map(m => m.clone())); d.bind(d.skeleton, s.bindMatrix);
  });
  return clone;
}
