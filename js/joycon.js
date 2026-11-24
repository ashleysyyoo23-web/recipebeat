/* =====================================================================
 * Joy-Con layer: WebHID + IMU (gyro/accel) + pointer + gesture detection
 *
 *  - Connect:   navigator.hid  (Chrome/Edge). Joy-Cons must be paired in the OS Bluetooth
 *               settings first (hold the small SYNC button).  Vendor 0x057E, L=0x2006, R=0x2007.
 *  - Init:      subcommand 0x03 -> standard full report (0x30), 0x40 -> IMU on, 0x48 -> rumble on.
 *  - Reports:   0x30 = timer, battery, 3 button bytes, 2 sticks, 3 IMU samples (200 Hz).
 *  - Calibrate: the "방향 맞추기" screens.  Three captures per hand give the sensor->body axis map:
 *                 (1) pointing right (buttons up)  (2) pointing up  (3) pointing at the screen centre.
 *               Body frame: x = right, y = forward (tip of the Joy-Con), z = up (button face).
 *               Gyro handedness is auto-detected from the accel/gyro consistency during the capture.
 *  - Orientation: Madgwick 6-axis filter running in the body frame; pointer = yaw/pitch of the tip.
 *  - Gestures:  swing (tip dips fast), tap/knock (accel spike), shake (lateral energy), roll (wrist).
 *
 * The same Hand interface is implemented by KeyboardSim so the game runs without hardware.
 * ===================================================================== */
(function (root) {
  'use strict';
  const VID = 0x057e, PID_L = 0x2006, PID_R = 0x2007;
  const GYRO_DPS = 2000 / 32768;   // dps per LSB (default 2000 dps range)
  const ACC_G = 8 / 32768;         // g per LSB (default +-8 g range)
  const D2R = Math.PI / 180;
  const IMU_DT = 0.005;            // 3 samples per 15 ms report

  // ---------- small vector / quaternion helpers ----------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // q = [w,x,y,z]: orientation of the body in the earth frame (v_earth = q v_body q*)
  function qRotate(q, v) {          // rotate v by q
    const [w, x, y, z] = q, [vx, vy, vz] = v;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
  }
  const qConj = q => [q[0], -q[1], -q[2], -q[3]];
  function qFromTo(a, b) {          // shortest rotation taking unit a to unit b
    const c = cross(a, b), d = dot(a, b);
    if (d < -0.9999) return [0, 1, 0, 0];
    const q = [1 + d, c[0], c[1], c[2]], l = Math.hypot(q[0], q[1], q[2], q[3]);
    return q.map(v => v / l);
  }

  function madgwick(q, gyro, acc, dt, beta) {
    let [q0, q1, q2, q3] = q;
    const [gx, gy, gz] = gyro;
    let qd0 = 0.5 * (-q1 * gx - q2 * gy - q3 * gz);
    let qd1 = 0.5 * (q0 * gx + q2 * gz - q3 * gy);
    let qd2 = 0.5 * (q0 * gy - q1 * gz + q3 * gx);
    let qd3 = 0.5 * (q0 * gz + q1 * gy - q2 * gx);
    const an = len(acc);
    if (an > 0.3 && an < 3) {
      const ax = acc[0] / an, ay = acc[1] / an, az = acc[2] / an;
      const _2q0 = 2 * q0, _2q1 = 2 * q1, _2q2 = 2 * q2, _2q3 = 2 * q3, _4q0 = 4 * q0, _4q1 = 4 * q1, _4q2 = 4 * q2;
      const _8q1 = 8 * q1, _8q2 = 8 * q2, q0q0 = q0 * q0, q1q1 = q1 * q1, q2q2 = q2 * q2, q3q3 = q3 * q3;
      let s0 = _4q0 * q2q2 + _2q2 * ax + _4q0 * q1q1 - _2q1 * ay;
      let s1 = _4q1 * q3q3 - _2q3 * ax + 4 * q0q0 * q1 - _2q0 * ay - _4q1 + _8q1 * q1q1 + _8q1 * q2q2 + _4q1 * az;
      let s2 = 4 * q0q0 * q2 + _2q0 * ax + _4q2 * q3q3 - _2q3 * ay - _4q2 + _8q2 * q1q1 + _8q2 * q2q2 + _4q2 * az;
      let s3 = 4 * q1q1 * q3 - _2q1 * ax + 4 * q2q2 * q3 - _2q2 * ay;
      const sn = Math.hypot(s0, s1, s2, s3) || 1;
      qd0 -= beta * s0 / sn; qd1 -= beta * s1 / sn; qd2 -= beta * s2 / sn; qd3 -= beta * s3 / sn;
    }
    q0 += qd0 * dt; q1 += qd1 * dt; q2 += qd2 * dt; q3 += qd3 * dt;
    const n = Math.hypot(q0, q1, q2, q3) || 1;
    return [q0 / n, q1 / n, q2 / n, q3 / n];
  }

  // ---------- report parsing ----------
  function stick12(b0, b1, b2) { return [b0 | ((b1 & 0x0f) << 8), (b1 >> 4) | (b2 << 4)]; }
  function parse30(dv) {
    // dv = payload WITHOUT the report id byte (what WebHID's inputreport event gives)
    const rb = dv.getUint8(2), sb = dv.getUint8(3), lb = dv.getUint8(4);
    const out = {
      timer: dv.getUint8(0), battery: dv.getUint8(1) >> 5,    // 0..4 (2 bits of level + charging flag)
      charging: !!(dv.getUint8(1) & 0x10),
      btnR: rb, btnS: sb, btnL: lb,
      stickL: stick12(dv.getUint8(5), dv.getUint8(6), dv.getUint8(7)),
      stickR: stick12(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10)),
      imu: [],
    };
    for (let i = 0; i < 3; i++) {
      const o = 12 + i * 12;
      if (o + 12 > dv.byteLength) break;
      const r = k => dv.getInt16(o + k * 2, true);
      out.imu.push({ a: [r(0) * ACC_G, r(1) * ACC_G, r(2) * ACC_G], g: [r(3) * GYRO_DPS, r(4) * GYRO_DPS, r(5) * GYRO_DPS] });
    }
    return out;
  }
  // button bit tables
  const BTN_R = { Y: 0x01, X: 0x02, B: 0x04, A: 0x08, SR: 0x10, SL: 0x20, R: 0x40, ZR: 0x80 };
  const BTN_S = { minus: 0x01, plus: 0x02, rstick: 0x04, lstick: 0x08, home: 0x10, capture: 0x20 };
  const BTN_L = { down: 0x01, up: 0x02, right: 0x04, left: 0x08, SR: 0x10, SL: 0x20, L: 0x40, ZL: 0x80 };
  function decodeButtons(side, rep) {
    const o = {};
    if (side === 'R') {
      for (const k in BTN_R) o[k] = !!(rep.btnR & BTN_R[k]);
      o.plus = !!(rep.btnS & BTN_S.plus); o.home = !!(rep.btnS & BTN_S.home); o.stick = !!(rep.btnS & BTN_S.rstick);
    } else {
      for (const k in BTN_L) o[k] = !!(rep.btnL & BTN_L[k]);
      o.minus = !!(rep.btnS & BTN_S.minus); o.capture = !!(rep.btnS & BTN_S.capture); o.stick = !!(rep.btnS & BTN_S.lstick);
    }
    return o;
  }

  // ---------- rumble (best-effort: bytes follow the community HD-rumble format) ----------
  function rumbleBytes(hf, lf) {        // hf 0..1, lf 0..1  (160 Hz / 320 Hz carrier)
    const hfa = (Math.round(clamp(hf, 0, 1) * 100) * 2) & 0xfe;     // even, 0..200
    const lfa = Math.round(clamp(lf, 0, 1) * 0x32);
    const one = [0x00, (0x01 | hfa) & 0xff, 0x40, (0x40 + lfa) & 0xff];
    return one.concat(one);
  }
  const RUMBLE_OFF = [0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40];

  // =====================================================================
  //  Hand: what the game talks to (same API for hardware and keyboard sim)
  // =====================================================================
  class Hand {
    constructor(side) {
      this.side = side; this.connected = false; this.assigned = false; this.player = -1;
      this.btn = {}; this.prev = {}; this.stick = { x: 0, y: 0 };
      this.pointer = { x: 1000, y: 562, valid: false };   // stage px (2000x1125)
      this.roll = 0;            // wrist roll in degrees, + = clockwise (right side down)
      this.shake = 0;           // smoothed lateral shake energy 0..~3
      this.battery = 4; this.name = side + ' Joy-Con'; this.kind = 'hid';
      this.calibrated = false; this.listeners = {};
      this.lastSwing = -1e9; this.lastTap = -1e9; this.lastStrokeSign = 0; this.lastStrokeT = -1e9;
      this.pitchRate = 0; this.accDyn = 0;
    }
    on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); return () => this.off(ev, fn); }
    off(ev, fn) { const l = this.listeners[ev]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
    emit(ev, d) { const l = this.listeners[ev]; if (l) l.slice().forEach(f => { try { f(d); } catch (e) { console.error(e); } }); }
    held(n) { return !!this.btn[n]; }
    // names the game uses: A B X Y ZL ZR L R minus plus home
    setButtons(nb) {
      for (const k in nb) {
        const was = !!this.btn[k], now = !!nb[k];
        if (now && !was) this.emit('down', k); else if (!now && was) this.emit('up', k);
      }
      this.btn = nb;
    }
    rumble(/*hf,lf,ms*/) { }
  }

  // =====================================================================
  //  Real Joy-Con over WebHID
  // =====================================================================
  class JoyCon extends Hand {
    constructor(device) {
      super(device.productId === PID_L ? 'L' : 'R');
      this.device = device; this.kind = 'hid';
      this.pkt = 0; this.sc = { x: 2048, y: 2048, n: 0 };
      this.bias = [0, 0, 0]; this.win = []; this.biasReady = false;
      this.cal = null; this.q = [1, 0, 0, 0]; this.beta = 0.04; this.pitch0 = 0; this.yaw0 = 0; this.swingCount = 0; this.peakPitch = 0; this.peakUp = 0; this.lastSwingSign = 0;
      this.capture = null;      // {samples:[], cb}
      this.gSign = 1; this.corr = 0; this.prevA = null; this.S = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; this.C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; this.Cn = 0; this.fitConf = 0; this.manualFlip = 1;
      this.accBody = [0, 0, 1]; this.gravLP = [0, 0, 1];
      this.swingArmed = true; this.sens = 1; this.tapG = 1.5;
      this.t = 0; this.clock = 0; this.lastSampleCount = 0; this.heldHome = 0; this.rumbleTimer = null;
    }
    async open() {
      const d = this.device;
      if (!d.opened) await d.open();
      if (!this._lis) { this._lis = e => this._onReport(e); d.addEventListener('inputreport', this._lis); }   // never attach twice (reconnects call open() again)
      this.connected = true; this.lastReport = performance.now(); this.reportCount = 0;
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      await this._sub(0x03, [0x30]); await sleep(80);
      await this._sub(0x40, [0x01]); await sleep(80);
      await this._sub(0x48, [0x01]); await sleep(80);
      await this._sub(0x30, [0x01]);                 // player LED 1 (cosmetic; re-set when assigned)
    }
    /* re-send the init sequence (full report mode + IMU on) — used when no IMU data arrives, e.g. after the Joy-Con slept or reconnected */
    async reinit() {
      if (this._reiniting || !this.device.opened) return; this._reiniting = true;
      try { await this._sub(0x03, [0x30]); await new Promise(r => setTimeout(r, 80)); await this._sub(0x40, [0x01]); await new Promise(r => setTimeout(r, 80)); await this._sub(0x48, [0x01]); } finally { this._reiniting = false; }
    }
    async close() { try { await this.device.close(); } catch (e) { } this.connected = false; }
    _sub(cmd, args) {
      const p = new Uint8Array(48); p[0] = (this.pkt++) & 0x0f;
      RUMBLE_OFF.forEach((b, i) => p[1 + i] = b); p[9] = cmd; (args || []).forEach((b, i) => p[10 + i] = b);
      return this.device.sendReport(0x01, p).catch(e => console.warn('sendReport', e));
    }
    setLED(n) { const bits = [0, 1, 3, 7, 15][clamp(n, 0, 4)]; return this._sub(0x30, [bits]); }
    rumble(hf = 0.6, lf = 0.3, ms = 60) {
      if (!this.connected) return;
      const send = bytes => { const p = new Uint8Array(10); p[0] = (this.pkt++) & 0x0f; bytes.forEach((b, i) => p[1 + i] = b); return this.device.sendReport(0x10, p).catch(() => { }); };
      send(rumbleBytes(hf, lf)); clearTimeout(this.rumbleTimer);
      this.rumbleTimer = setTimeout(() => send(RUMBLE_OFF), ms);
    }
    _onReport(e) {
      this.lastReport = performance.now();
      if (e.reportId !== 0x30) { this.otherReports = (this.otherReports || 0) + 1; return; }          // 0x3f = simple report: the Joy-Con fell back and sends no IMU
      this.reportCount = (this.reportCount || 0) + 1;
      this.processReport(parse30(e.data));
    }
    // split out so tests can feed synthetic reports
    processReport(rep) {
      this.battery = rep.battery;
      const b = decodeButtons(this.side, rep);
      // map to the names the game uses
      const nb = Object.assign({}, b);
      this.setButtons(nb);
      const st = this.side === 'L' ? rep.stickL : rep.stickR;
      if (this.sc.n < 20) { this.sc.x = (this.sc.x * this.sc.n + st[0]) / (this.sc.n + 1); this.sc.y = (this.sc.y * this.sc.n + st[1]) / (this.sc.n + 1); this.sc.n++; }
      const sx = clamp((st[0] - this.sc.x) / 1400, -1, 1), sy = clamp((st[1] - this.sc.y) / 1400, -1, 1);
      this.stick = { x: Math.abs(sx) < 0.15 ? 0 : sx, y: Math.abs(sy) < 0.15 ? 0 : -sy };   // y: down = +1 (same as the keyboard sim)
      for (const s of rep.imu) this._imu(s.a, s.g);
      this.emit('report', rep);
      if (nb.home) { this.heldHome += 0.015; if (this.heldHome > 1.2) { this.heldHome = -99; this.recenter(); this.emit('recenter'); } } else this.heldHome = 0;
    }

    // ----- IMU pipeline (one sample, 5 ms) -----
    _imu(a, gDps) {
      // gyro bias tracking (stationary detector)
      this.win.push(gDps); if (this.win.length > 100) this.win.shift();
      if (this.win.length === 100) {
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], mean = [0, 0, 0];
        for (const g of this.win) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], g[k]); mx[k] = Math.max(mx[k], g[k]); mean[k] += g[k] / 100; }
        // stationary = tiny spread AND a mean close to the current bias (a steady slow rotation has no spread!)
        const dm = Math.max(Math.abs(mean[0] - this.bias[0]), Math.abs(mean[1] - this.bias[1]), Math.abs(mean[2] - this.bias[2]));
        if (Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) < 5 && Math.abs(len(a) - 1) < 0.08 && dm < (this.biasReady ? 4 : 18)) {
          const k = this.biasReady ? 0.02 : 1; this.biasReady = true;
          for (let i = 0; i < 3; i++) this.bias[i] += (mean[i] - this.bias[i]) * k;
        }
      }
      const g = [gDps[0] - this.bias[0], gDps[1] - this.bias[1], gDps[2] - this.bias[2]];
      // capture window (accel average while the user holds still)
      if (this.capture) { this.capture.buf.push(a); if (this.capture.buf.length > 60) this.capture.buf.shift(); }
      // handedness estimate: d(accel)/dt should equal -omega x accel for the right sign
      if (this.prevA) {
        const da = scale(sub(a, this.prevA), 1 / IMU_DT), w = scale(g, D2R), c = cross(w, a);
        this.corr += -dot(da, c) * 1e-3;
        if (this.corr > 1e5) this.corr = 1e5; if (this.corr < -1e5) this.corr = -1e5;
        // full gyro-axis fit: accumulate C[j][i] = sum w_j * (a x da)_i  (score of a signed-permutation map S is  -sum S_ij C[j][i])
        if (len(w) > .45) { const v = cross(a, da), C = this.C; for (let jj = 0; jj < 3; jj++) for (let ii = 0; ii < 3; ii++) C[jj][ii] = C[jj][ii] * 0.99985 + w[jj] * v[ii] * 1e-3; this.Cn++; if ((this.Cn & 255) === 0 && this.cal) this._refit(false); }
      }
      this.prevA = a;
      this.rawA = a; this.rawG = g;
      if (!this.cal) return;
      // sensor -> body
      const c = this.cal, gm = this._mapG(g), gb = this._body(scale(gm, D2R * this.manualFlip)), ab = this._body(a);
      this.accBody = ab;
      this.q = madgwick(this.q, gb, ab, IMU_DT, this.beta);
      this._gestures(gb, ab, g);
      this._pointer();
    }
    /* gyro sensor axes -> accel sensor axes (signed permutation S, fitted from the motion itself) */
    _mapG(g) { const S = this.S; return [S[0][0] * g[0] + S[0][1] * g[1] + S[0][2] * g[2], S[1][0] * g[0] + S[1][1] * g[1] + S[1][2] * g[2], S[2][0] * g[0] + S[2][1] * g[1] + S[2][2] * g[2]]; }
    _score(S) { const C = this.C; let s = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s -= S[i][j] * C[j][i]; return s; }
    _refit(force) {                                    // pick the best of the 48 signed permutations; switch only on a clear win
      const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; let best = null, second = -1e18;
      for (const p of perms) for (let sg = 0; sg < 8; sg++) { const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < 3; i++) S[i][p[i]] = (sg >> i & 1) ? -1 : 1; const sc = this._score(S); if (!best || sc > best.sc) { if (best) second = best.sc; best = { S, sc }; } else if (sc > second) second = sc; }
      const cur = this._score(this.S), scale_ = Math.abs(best.sc) + 1e-9; this.fitConf = clamp((best.sc - second) / scale_, 0, 1);
      if (best.sc > 0 && this.fitConf > .25 && (force || best.sc > cur * 1.3 + 1e-6)) { this.S = best.S; const tr = best.S[0][0] + best.S[1][1] + best.S[2][2]; this.gSign = Math.abs(tr) === 3 ? Math.sign(tr) : 0; this.gyroMapped = true; }
    }
    _body(v) { const c = this.cal; return [dot(v, c.R), dot(v, c.T), dot(v, c.F)]; }

    _pointer() {
      const p = qRotate(this.q, [0, 1, 0]);                // tip direction in earth frame (q: body->earth)
      const yaw = Math.atan2(p[0], p[1]) / D2R;
      const pit = Math.atan2(p[2], Math.hypot(p[0], p[1])) / D2R;
      const K = this.pointK || 40;
      let dyaw = yaw - this.yaw0; dyaw = ((dyaw + 180) % 360 + 360) % 360 - 180;             // wrap to -180..180
      const x = 1000 + dyaw * K, y = 562 - (pit - this.pitch0) * K;
      this.pointer.x += (x - this.pointer.x) * 0.5; this.pointer.y += (y - this.pointer.y) * 0.5;
      this.pointer.x = clamp(this.pointer.x, -40, 2040); this.pointer.y = clamp(this.pointer.y, -40, 1165);
      this.pointer.valid = true;
      // wrist roll from the gravity direction in the body frame
      const gv = qRotate(qConj(this.q), [0, 0, 1]);        // earth-up expressed in the body frame
      this.roll = Math.atan2(-gv[0], gv[2]) / D2R;
    }

    _gestures(gb, ab, gDps) {
      this.clock += IMU_DT * 1000;                    // sample clock (ms): deterministic refractory periods
      const now = this.clock;
      // gravity-free acceleration magnitude (g)
      const gv = qRotate(qConj(this.q), [0, 0, 1]);
      const dyn = sub(ab, gv); const dm = len(dyn);
      this.accDyn = this.accDyn * 0.7 + dm * 0.3;
      // swing: tip dips fast (rotation about the right axis, negative)
      const pr = gb[0] / D2R;                // dps about right axis
      this.pitchRate = pr;
      const thr = (this.swingThr || 250) / this.sens, wdps = Math.hypot(gb[0], gb[1], gb[2]) / D2R;          // wdps = overall rotation speed in deg/s
      if (pr < this.peakPitch) this.peakPitch = pr; else this.peakPitch *= 0.999;           // diagnostics for the F3 monitor: strongest dip / strongest up-swing
      if (pr > this.peakUp) this.peakUp = pr; else this.peakUp *= 0.999;
      /* Direction-agnostic: whichever way the (left or right) Joy-Con's right-axis ends up pointing after calibration, a fast rotation about it is a chop.
         The return stroke (opposite sign right after) is ignored for 240 ms; the same sign may repeat after 110 ms. */
      const sgn = pr < 0 ? -1 : 1, apr = Math.abs(pr);
      if (this.swingTest) {                                  // calibration swing test: measure this hand's real chop speed (any direction)
        const T_ = this.swingTest; if (apr > 100) { T_.active = true; T_.peak = Math.max(T_.peak, apr); T_.last = now; }
        else if (T_.active && apr < 60 && now - T_.last > 60) { T_.active = false; if (now - T_.lastEnd > 350 && T_.peak > 100) { T_.peaks.push(T_.peak); T_.lastEnd = now; this.emit('swingtest', { n: T_.peaks.length, peak: T_.peak }); } T_.peak = 0; }
      }
      this.recentPeak = Math.max(apr, (this.recentPeak || 0) * 0.985);          // strongest recent rotation speed, for the MISS log (shows swings that stayed below the threshold)
      const chop = apr > thr || (wdps > 450 / this.sens && apr > 120 / this.sens);
      const gap = sgn === this.lastSwingSign ? 110 : 240;
      if (this.swingArmed && chop && now - this.lastSwing > gap) {
        this.swingArmed = false; this.lastSwing = now; this.lastSwingSign = sgn; this.swingCount++;
        this.emit('swing', { power: clamp(apr / 900, 0.2, 1.5), t: (typeof performance !== 'undefined' ? performance.now() : now) });
      } else if (!this.swingArmed && apr < 90) this.swingArmed = true;
      // tap / knock / pull : short strong linear acceleration
      if (dm > this.tapG / this.sens && now - this.lastTap > 180) {
        this.lastTap = now; this.emit('tap', { power: dm, t: (typeof performance !== 'undefined' ? performance.now() : now), dir: dyn });
      }
      // shake: lateral (right-axis) oscillation energy
      const lat = Math.abs(dyn[0]) + Math.abs(gb[2]) / 400;
      this.shake += (Math.max(0, lat - 0.18) - this.shake) * 0.06;
      // stroke: one left<->right reversal of the hand (used by the seasoning shake)
      const lx = dyn[0];
      if (Math.abs(lx) > 0.5 / this.sens && Math.sign(lx) !== this.lastStrokeSign && now - this.lastStrokeT > 90) {
        this.lastStrokeSign = Math.sign(lx); this.lastStrokeT = now; this.emit('stroke', { power: Math.abs(lx) });
      }
    }

    // ----- calibration API (used by the 방향 맞추기 screens) -----
    startSwingTest() { this.swingTest = { peaks: [], peak: 0, active: false, last: 0, lastEnd: -1e9 }; }
    /* sets this hand's own chop threshold from what the player really does: half of the median peak, kept inside 110..260 dps */
    endSwingTest() {
      const T_ = this.swingTest; this.swingTest = null; if (!T_) return { n: 0 };
      const p = T_.peaks.slice().sort((a, b) => a - b), n = p.length; if (!n) { this.swingThr = 120; return { n: 0, thr: 120 }; }
      const med = p[n >> 1]; this.swingThr = clamp(med * 0.45, 100, 230); this.swingTested = true; return { n, med, thr: this.swingThr };
    }
    startCalibration() { this.cal = null; this.corr = 0; this.prevA = null; this.C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; this.Cn = 0; this.S = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; this.capture = { buf: [] }; this.caps = {}; this.calibrated = false; }
    /* live preview for the "face the screen" step: builds a provisional body frame from the up / right captures plus the current pose, so the pointer already follows the real Joy-Con.
       The real calibration (finishCalibration) replaces it when the player presses. */
    startPreview() {
      const c = this.caps || {}; if (!c.up || !this.capture) return false;
      const b = this.capture.buf.slice(-30); if (b.length < 10) return false;
      const m = [0, 0, 0]; b.forEach(v => { for (let k = 0; k < 3; k++) m[k] += v[k] / b.length; });
      if (len(m) < .6) return false;
      const T = norm(c.up); let Fs = norm(m); if (c.right) Fs = add(Fs, c.right);
      let F = sub(Fs, scale(T, dot(Fs, T))); if (len(F) < .2) return false;
      F = norm(F); const R = norm(cross(T, F)); F = norm(cross(R, T));
      this.cal = { T, F, R }; this.preview = true;
      if (this.corr < 0) this.S = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]; else this.S = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      this.recenter(norm(m)); return true;
    }
    stopPreview() { if (this.preview) { this.preview = false; if (!this.calibrated) this.cal = null; } }
    stillness() {            // 0..1 how still the last 0.3 s were
      const b = this.capture ? this.capture.buf.slice(-40) : [];
      if (b.length < 20) return 0;
      const m = [0, 0, 0]; b.forEach(v => { for (let k = 0; k < 3; k++) m[k] += v[k] / b.length; });
      let dv = 0; b.forEach(v => dv += len(sub(v, m)) / b.length);
      return clamp(1 - dv * 6, 0, 1);
    }
    snap(name) {             // grab the averaged accel for step name: 'right' | 'up' | 'aim'
      const b = this.capture ? this.capture.buf.slice(-40) : [];
      this.snapWhy = '';
      if (b.length < 10) { this.snapWhy = 'nosamples'; return false; }                 // no IMU data arrived at all
      const m = [0, 0, 0]; b.forEach(v => { for (let k = 0; k < 3; k++) m[k] += v[k] / b.length; });
      const mag = b.reduce((a, v) => a + len(v), 0) / b.length; this.snapMag = mag;
      if (mag < 0.6) { this.snapWhy = 'weak'; return false; }                          // data arrived but the accel looks wrong (~0 g): the sensor is not reporting gravity
      if (len(m) < 0.6) { this.snapWhy = 'moving'; return false; }                     // gravity is there but the controller was moving, so the average cancels out
      this.caps[name] = norm(m);
      return true;
    }
    finishCalibration() {
      const c = this.caps;
      if (!(c.up && c.aim)) return { ok: false, why: 'missing' };
      const T = norm(c.up);
      let Fs = c.aim; if (c.right) Fs = add(Fs, c.right);
      let F = sub(Fs, scale(T, dot(Fs, T)));
      if (len(F) < 0.2) return { ok: false, why: 'degenerate' };
      F = norm(F);
      const R = norm(cross(T, F)); F = norm(cross(R, T));
      this.cal = { T, F, R };
      this.gSign = this.corr >= 0 ? 1 : -1; if (this.corr < 0) this.S = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]; else if (this.preview) this.S = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; this.preview = false;
      if (this.Cn > 150) this._refit(true);                                  // use the full axis fit when there was enough motion
      this.calConf = Math.min(1, Math.abs(this.corr) / 50);
      this.calibrated = true;
      this.recenter(c.aim);
      return { ok: true, gSign: this.gSign, conf: this.calConf, perp: Math.abs(dot(c.up, c.aim)) };
    }
    recenter(aimAccel) {
      if (!this.cal) return;
      const ab = this._body(aimAccel || this.rawA || [0, 0, 1]);
      this.q = qFromTo(norm(ab), [0, 0, 1]);              // q: body->earth, takes measured up onto earth-up
      const p = qRotate(this.q, [0, 1, 0]);
      this.pitch0 = Math.atan2(p[2], Math.hypot(p[0], p[1])) / D2R; this.yaw0 = Math.atan2(p[0], p[1]) / D2R;
      this.pointer.x = 1000; this.pointer.y = 562;
    }
    /* the gyro-only heading drifts and is different every time the Joy-Con is put down and picked up: call this while the user points at the screen centre.
       Keeps the (good) tilt estimate and only moves the zero of yaw / pitch. */
    recenterHeading() {
      if (!this.cal) return; const p = qRotate(this.q, [0, 1, 0]);
      this.yaw0 = Math.atan2(p[0], p[1]) / D2R; this.pitch0 = Math.atan2(p[2], Math.hypot(p[0], p[1])) / D2R; this.pointer.x = 1000; this.pointer.y = 562;
    }
  }

  // =====================================================================
  //  Keyboard / mouse simulator (same Hand API) – for development and no-hardware demos
  // =====================================================================
  class KeyboardSim {
    constructor() {
      this.L = new Hand('L'); this.R = new Hand('R');
      [this.L, this.R].forEach(h => { h.kind = 'sim'; h.connected = true; h.calibrated = true; h.name = 'Sim ' + h.side; h.pointer.valid = true; });
      this.on = false; this.mouse = { x: 1000, y: 562 }; this.keys = {};
      this.shakeBoost = 0;
    }
    attach(stageEl, toStage) {
      this.stageEl = stageEl; this.toStage = toStage;
      window.addEventListener('keydown', e => this._key(e, true));
      window.addEventListener('keyup', e => this._key(e, false));
      window.addEventListener('mousemove', e => { const p = toStage(e.clientX, e.clientY); this.mouse = p; });
      window.addEventListener('wheel', e => { this.R.roll = clamp(this.R.roll + Math.sign(e.deltaY) * 8, -135, 135); this.L.roll = this.R.roll; }, { passive: true });
      setInterval(() => this._tick(), 16);
    }
    _key(e, down) {
      if (e.repeat) return;
      const k = e.code; this.keys[k] = down;
      if (down) { this.latch = this.latch || {}; this.latch[k] = performance.now() + 140; }   // very short taps still register on the 16 ms poll
      const R = this.R, L = this.L;
      const MAP = { // key -> [hand, button]
        Enter: [R, 'A'], Space: [R, 'A'], Backspace: [R, 'B'], Escape: [R, 'B'],
        KeyK: [R, 'ZR'], KeyD: [L, 'ZL'], KeyS: [L, 'ZL'], KeyL: [R, 'ZR'],
        KeyM: [L, 'minus'], KeyH: [R, 'home'],
      };
      if (MAP[k]) { const [h, b] = MAP[k]; const nb = Object.assign({}, h.btn); nb[b] = down; h.setButtons(nb); }
      if (down) {
        if (k === 'KeyJ') R.emit('swing', { power: 1, t: performance.now() });
        if (k === 'KeyF') L.emit('swing', { power: 1, t: performance.now() });
        if (k === 'KeyN') R.emit('tap', { power: 2, t: performance.now() });
        if (k === 'KeyP') { L.emit('tap', { power: 2, t: performance.now() }); R.emit('tap', { power: 2, t: performance.now() }); }
        if (k === 'ArrowLeft' || k === 'ArrowRight') { this.shakeBoost = Math.min(3, this.shakeBoost + 0.55); R.emit('stroke', { power: 1 }); L.emit('stroke', { power: 1 }); }
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Backspace'].includes(k)) e.preventDefault();
    }
    _tick() {
      const R = this.R, L = this.L, K = this.keys;
      // stick from arrows
      const nowT = performance.now(), lt = this.latch || {}, dn = k => K[k] || (lt[k] && lt[k] > nowT);
      const sx = (dn('ArrowRight') ? 1 : 0) - (dn('ArrowLeft') ? 1 : 0), sy = (dn('ArrowDown') ? 1 : 0) - (dn('ArrowUp') ? 1 : 0);
      L.stick = { x: sx, y: sy }; R.stick = { x: sx, y: sy };
      // pointers: right = mouse, left = mouse shifted left (two hands on screen)
      R.pointer.x = this.mouse.x; R.pointer.y = this.mouse.y;
      L.pointer.x = clamp(this.mouse.x - 150, 0, 2000); L.pointer.y = this.mouse.y;
      this.shakeBoost *= 0.93; R.shake = this.shakeBoost; L.shake = this.shakeBoost;
      if (K.KeyQ) { R.roll = clamp(R.roll - 2.2, -135, 135); L.roll = R.roll; }
      if (K.KeyE) { R.roll = clamp(R.roll + 2.2, -135, 135); L.roll = R.roll; }
    }
  }

  // =====================================================================
  //  Device manager
  // =====================================================================
  class Pads {
    constructor() {
      this.hands = [];             // every physical/sim Hand
      this.players = [{ L: null, R: null }, { L: null, R: null }];
      this.sim = null; this.listeners = {};
      this.supported = !!(navigator && navigator.hid);
    }
    on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    emit(ev, d) { (this.listeners[ev] || []).forEach(f => f(d)); }
    async adopt(device) {
      if (this.hands.find(h => h.device === device)) return;
      const jc = new JoyCon(device);
      try { await jc.open(); } catch (e) { console.warn('open failed', e); this.emit('error', e); return; }
      this.hands.push(jc); this.emit('hand', jc);
      return jc;
    }
    async openAuthorized() {
      if (!this.supported) return 0;
      const devs = await navigator.hid.getDevices();
      let n = 0;
      for (const d of devs) if (d.vendorId === VID && (d.productId === PID_L || d.productId === PID_R)) { await this.adopt(d); n++; }
      return n;
    }
    async request() {                 // must be called from a user gesture
      if (!this.supported) throw new Error('WebHID unsupported');
      const devs = await navigator.hid.requestDevice({ filters: [{ vendorId: VID, productId: PID_L }, { vendorId: VID, productId: PID_R }] });
      for (const d of devs) await this.adopt(d);
      return devs.length;
    }
    watch() {
      if (!this.supported) return;
      navigator.hid.addEventListener('disconnect', e => {
        const h = this.hands.find(x => x.device === e.device);
        if (h) { h.connected = false; this.emit('lost', h); }
      });
      navigator.hid.addEventListener('connect', async e => {
        if (e.device.vendorId === VID && (e.device.productId === PID_L || e.device.productId === PID_R)) {
          const old = this.hands.find(x => x.device === e.device);
          if (old) { try { await old.open(); } catch (_) { } old.connected = true; this.emit('back', old); } else this.adopt(e.device);
        }
      });
    }
    enableSim(stageEl, toStage) {
      if (this.sim) return this.sim;
      this.sim = new KeyboardSim(); this.sim.attach(stageEl, toStage);
      this.hands.push(this.sim.L, this.sim.R); this.emit('hand', this.sim.L); this.emit('hand', this.sim.R);
      return this.sim;
    }
    /* put the pointer zero on the current heading for every real Joy-Con in `hands`: waits (max maxMs) until each one is held still, then recentres */
    centerHeading(hands, maxMs = 3500) {
      const real = (hands || this.hands).filter(h => h.kind !== 'sim' && h.connected && h.recenterHeading);
      if (!real.length) return Promise.resolve(0);
      return new Promise(res => { const t0 = performance.now(), done = new Set(); const iv = setInterval(() => {
        const waited = performance.now() - t0;
        real.forEach(h => { if (!done.has(h) && (waited > 700 && (!h.stillness || h.stillness() > .6) || waited > maxMs)) { h.recenterHeading(); done.add(h); } });
        if (done.size >= real.length) { clearInterval(iv); res(done.size); }
      }, 80); });
    }
    // handy accessors
    hand(p, side) { return this.players[p] && this.players[p][side]; }
    assign(h, p) { this.players[p][h.side] = h; h.assigned = true; h.player = p; if (h.setLED) h.setLED(p + 1); }
    reset() { this.players = [{ L: null, R: null }, { L: null, R: null }]; this.hands.forEach(h => { h.assigned = false; h.player = -1; }); }
    all() { const r = []; this.players.forEach(p => { if (p.L) r.push(p.L); if (p.R) r.push(p.R); }); return r; }
  }

  const API = { Hand, JoyCon, KeyboardSim, Pads, parse30, decodeButtons, madgwick, qRotate, qConj, qFromTo, rumbleBytes,
    math: { dot, cross, norm, len, sub, add, scale, clamp }, VID, PID_L, PID_R, GYRO_DPS, ACC_G, IMU_DT };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.JC = API;
})(typeof window !== 'undefined' ? window : globalThis);
