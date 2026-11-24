// Offline checks for js/joycon.js : report parsing, axis calibration, gyro handedness, pointer, gestures.
// run: node tools/test_joycon.js
const JC = require('../js/joycon.js');
const { dot, cross, norm, scale, add } = JC.math;
let fails = 0;
const ok = (c, m, extra = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (extra ? '  ' + extra : '')); if (!c) fails++; };

// ---------- 1. report parsing ----------
{
  const b = new Uint8Array(48 - 1 + 1); // payload without report id
  b[0] = 5; b[1] = 0x80 | 0x10;
  b[2] = 0x08 | 0x80;            // A + ZR
  b[3] = 0x02;                   // plus
  b[4] = 0x80 | 0x08;            // ZL + left
  // left stick x=0x7ff0&0xfff etc: write 12-bit values 1000 / 3000
  const enc = (x, y) => [x & 0xff, ((x >> 8) & 0x0f) | ((y & 0x0f) << 4), (y >> 4) & 0xff];
  enc(1000, 3000).forEach((v, i) => b[5 + i] = v);
  const dv = new DataView(b.buffer);
  // sample 0: accel (0,0,1g) gyro (10,20,30 dps) in raw units
  dv.setInt16(12, 0, true); dv.setInt16(14, 0, true); dv.setInt16(16, Math.round(1 / JC.ACC_G), true);
  dv.setInt16(18, Math.round(10 / JC.GYRO_DPS), true); dv.setInt16(20, Math.round(20 / JC.GYRO_DPS), true); dv.setInt16(22, Math.round(30 / JC.GYRO_DPS), true);
  const r = JC.parse30(dv);
  ok(r.stickL[0] === 1000 && r.stickL[1] === 3000, 'stick 12-bit decode', JSON.stringify(r.stickL));
  ok(Math.abs(r.imu[0].a[2] - 1) < 0.01 && Math.abs(r.imu[0].g[1] - 20) < 0.1, 'imu scale', JSON.stringify(r.imu[0]));
  const bl = JC.decodeButtons('L', r), br = JC.decodeButtons('R', r);
  ok(bl.ZL && bl.left && !bl.up, 'left buttons (ZL,left)');
  ok(br.A && br.ZR && br.plus, 'right buttons (A,ZR,plus)');
}

// ---------- synthetic Joy-Con ----------
const D2R = Math.PI / 180;
const qMul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qAxis = (ax, deg) => { const h = deg * D2R / 2, s = Math.sin(h), n = norm(ax); return [Math.cos(h), n[0] * s, n[1] * s, n[2] * s]; };
const qN = q => { const l = Math.hypot(...q); return q.map(v => v / l); };

function runCase(label, mount, gyroSign, pid = JC.PID_R) {
  // mount: function body->sensor vector. body axes: x=right, y=tip, z=up
  const jc = new JC.JoyCon({ productId: pid, vendorId: JC.VID });
  jc.connected = true; jc.rumble = () => { };
  let q = [1, 0, 0, 0];                      // body->earth (earth: x right, y forward, z up)
  const bias = [3.2, -2.1, 1.4];
  const rnd = () => (Math.random() - .5) * 0.004;
  function step(omegaBody /*rad/s*/, dt = 0.005) {
    // integrate truth
    const w = [0, ...omegaBody];
    const dq = qMul(q, w).map(v => 0.5 * v * dt); q = qN(q.map((v, i) => v + dq[i]));
    // accel the sensor measures: earth-up expressed in body
    const upBody = JC.qRotate(JC.qConj(q), [0, 0, 1]);
    const a = mount(upBody).map(v => v + rnd());
    const g = mount(omegaBody).map((v, i) => v / D2R * gyroSign + bias[i] + rnd() * 20);
    jc._imu(a, g);
  }
  function hold(sec) { for (let i = 0; i < sec / 0.005; i++) step([0, 0, 0]); }
  function slerpTo(qT, sec) {          // smooth rotation to an absolute orientation (body->earth)
    const q0 = q.slice(), n = Math.round(sec / 0.005);
    let d = q0[0]*qT[0]+q0[1]*qT[1]+q0[2]*qT[2]+q0[3]*qT[3]; const tgt = d < 0 ? qT.map(v => -v) : qT; d = Math.abs(d);
    const om = Math.acos(Math.min(1, d)), so = Math.sin(om) || 1;
    let prev = q0;
    for (let i = 1; i <= n; i++) {
      const t = i / n, a = Math.sin((1 - t) * om) / so, b = Math.sin(t * om) / so;
      const qn = qN(q0.map((v, k) => v * a + tgt[k] * b));
      const dq = qMul([prev[0], -prev[1], -prev[2], -prev[3]], qn);       // body-frame increment
      const wb = [2 * dq[1] / 0.005, 2 * dq[2] / 0.005, 2 * dq[3] / 0.005];
      step(wb); prev = qn; q = qn;
    }
  }
  function rotateTo(axis, deg, sec) {   // constant angular velocity about an earth axis
    const n = Math.round(sec / 0.005), w = deg * D2R / sec;
    for (let i = 0; i < n; i++) { const wb = JC.qRotate(JC.qConj(q), scale(norm(axis), w)); step(wb); }
  }
  // starting pose = pointing right (yaw -90 about earth z), face up
  q = qAxis([0, 0, 1], -90);
  jc.startCalibration();
  hold(1.5);
  jc.snap('right');
  // to "up": rotate tip from +x up to +z : rotate about earth y by -90 deg? tip(+x) -> +z needs rotation about +y by -90
  rotateTo([0, 1, 0], -90, 0.8);
  hold(1.2); jc.snap('up');
  // to "aim": tip forward (+y), buttons up = identity orientation
  slerpTo([1, 0, 0, 0], 0.9);
  hold(1.2);
  // live preview during the "aim" step: the pointer must already follow the real motion, in the right direction, for this hand
  ok(jc.startPreview(), label + ': preview starts after right/up captures');
  hold(0.4);
  ok(Math.abs(jc.pointer.x - 1000) < 80 && Math.abs(jc.pointer.y - 562) < 80, label + ': preview pointer starts centred', `${jc.pointer.x.toFixed(0)},${jc.pointer.y.toFixed(0)}`);
  rotateTo([0, 0, 1], +20, 0.6); hold(0.3);
  ok(jc.pointer.x < 1000 - 20 * 40 * 0.6, label + ': preview - tip to the left moves the marker left', jc.pointer.x.toFixed(0));
  rotateTo([0, 0, 1], -20, 0.6); hold(0.5);
  rotateTo([1, 0, 0], +10, 0.4); hold(0.3);
  ok(jc.pointer.y < 562 - 150, label + ': preview - tip up moves the marker up', jc.pointer.y.toFixed(0));
  rotateTo([1, 0, 0], -10, 0.4); hold(1.0);
  jc.snap('aim');
  const fin = jc.finishCalibration();
  // expected T,F,R in sensor frame = mount(body axis)
  const eT = mount([0, 1, 0]), eF = mount([0, 0, 1]), eR = mount([1, 0, 0]);
  const e = (u, v) => Math.abs(dot(norm(u), norm(v)));
  ok(fin.ok, label + ': calibration finished', JSON.stringify({ g: fin.gSign, conf: +fin.conf.toFixed(2) }));
  ok(e(jc.cal.T, eT) > 0.99 && e(jc.cal.F, eF) > 0.99 && e(jc.cal.R, eR) > 0.99, label + ': axes recovered',
    `T${dot(jc.cal.T, eT).toFixed(3)} F${dot(jc.cal.F, eF).toFixed(3)} R${dot(jc.cal.R, eR).toFixed(3)}`);
  ok(jc.gSign === gyroSign, label + ': gyro handedness detected', 'sign=' + jc.gSign);
  // now at the aim pose: yaw left 20 deg (turn tip toward -x), pitch up 10 deg
  hold(0.5);
  const p0 = { x: jc.pointer.x, y: jc.pointer.y };
  ok(Math.abs(p0.x - 1000) < 60 && Math.abs(p0.y - 562) < 60, label + ': pointer centred after calibration', `${p0.x.toFixed(0)},${p0.y.toFixed(0)}`);
  rotateTo([0, 0, 1], +20, 0.6);                    // + about up = counter-clockwise from above = tip to the left
  hold(0.3);
  ok(Math.abs(jc.pointer.x - (1000 - 20 * 40)) < 120, label + ': yaw left 20deg -> pointer x', jc.pointer.x.toFixed(0) + ' (want ~200)');
  rotateTo([0, 0, 1], -20, 0.6); hold(0.3);
  // pitch up 10 (rotate about right axis +x by +10 => tip rises)
  rotateTo([1, 0, 0], +10, 0.4); hold(0.3);
  ok(jc.pointer.y < 562 - 250, label + ': tip up 10deg -> pointer y up', jc.pointer.y.toFixed(0) + ' (want ~162)');
  rotateTo([1, 0, 0], -10, 0.4); hold(0.3);
  // swing: tip dips fast
  let swings = 0; jc.on('swing', () => swings++);
  rotateTo([1, 0, 0], -50, 0.08); hold(0.4);
  ok(swings === 1, label + ': swing detected once', 'n=' + swings);
  // slow motion must not swing
  swings = 0; rotateTo([1, 0, 0], -30, 1.0); hold(0.3);
  ok(swings === 0, label + ': slow dip is not a swing', 'n=' + swings);
  rotateTo([1, 0, 0], 80, 1.2); hold(0.5);   // undo the -50 and -30 dips
  // roll: rotate about the tip axis (earth y) clockwise seen from behind = right side down = rotation about +y by +angle? right-hand about +y turns z toward +x -> right side goes down? check numerically
  const r0 = jc.roll; rotateTo([0, 1, 0], 45, 0.7); hold(0.3);
  ok(Math.abs(Math.abs(jc.roll - r0) - 45) < 8, label + ': roll magnitude 45deg', 'roll=' + jc.roll.toFixed(1));
  const signRoll = Math.sign(jc.roll - r0);
  return { jc, signRoll };
}

// mounting A: sensor = (tip, -right, up)   gyro sign as true
const mA = b => [b[1], -b[0], b[2]];
// mounting B: sensor = (up, tip, right)    (cyclic permutation, right handed) and gyro handedness inverted
const mB = b => [b[2], b[1], -b[0]];
// mounting C: yet another right-handed signed permutation with inverted gyro
const mC = b => [-b[1], b[2], -b[0]];
const A = runCase('mountA', mA, +1), B = runCase('mountB', mB, -1), C = runCase('mountC', mC, -1);
['mountA-L', 'mountB-L'].forEach((l, i) => runCase(l, i ? mB : mA, i ? -1 : +1, JC.PID_L));        // the same suite for a LEFT Joy-Con (productId 0x2006)
ok(A.signRoll === B.signRoll && B.signRoll === C.signRoll, 'roll sign is mounting independent', [A.signRoll, B.signRoll, C.signRoll].join(','));
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
