/* =====================================================================
 * 조이콘 입력 (틀 페이지 index.html 에서만 읽고, 키보드 입력으로 바꿔 화면에 넘긴다)
 *
 *  연결: 크롬/엣지의 WebHID. 조이콘은 먼저 윈도우 블루투스에서 페어링(옆의 작은 SYNC 버튼 꾹).
 *        처음 한 번만 F2 → 목록에서 조이콘 하나 고르고 [연결] (조이콘마다 반복, 최대 4개).
 *        한 번 허락하면 다음부터는 켜기만 하면 자동으로 다시 붙는다.
 *  짝:   연결된 순서대로 왼쪽·오른쪽 첫 번째가 P1(조이콘 불 1칸), 두 번째가 P2(불 2칸).
 *
 *  조작:
 *   - 왼쪽 조이콘 스틱 → 방향키 (인원·셰프 고르기 좌우, 메뉴에서 캐릭터 이동). 게임 중에는 꺼짐
 *   - A(오른쪽 조이콘) → 선택(Enter). 결과 화면에서는 ONE MORE!(A)
 *   - 휘두르기(아무 방향, 빠르게) → 칼질. 게임 화면에서만
 *       1인: 왼쪽 조이콘 = 왼손 칼질(F), 오른쪽 조이콘 = 오른손 칼질(J)
 *       2인: P1 = A·D, P2 = ←·→
 *   - ZL·ZR → 점프. 게임 화면에서만 (1인 Space, 2인 P1 W / P2 ↑)
 *   - HOME 꾹(1초) → 맨 처음(썸네일·인트로)으로
 *   - 나머지 버튼은 아무 기능 없음
 *
 *  주소에 ?jcthr=300 처럼 붙이면 휘두르기 세기 기준(도/초)을 바꿀 수 있다. 기본 300
 * ===================================================================== */
(function () {
  'use strict';
  if (!('hid' in navigator)) return;                      // 크롬·엣지가 아니면(사파리 등) 조이콘 없음

  const VID = 0x057e, PID_L = 0x2006, PID_R = 0x2007;
  const GYRO_DPS = 2000 / 32768;
  const Q = new URLSearchParams(location.search);
  const SWING_ON = +(Q.get('jcthr') || 300);              // 이 속도(도/초)를 넘게 돌면 한 번 휘두른 것
  const SWING_REARM = SWING_ON * 0.4;                      // 이 아래로 떨어져야 다음 휘두르기를 받는다
  const HOME_HOLD_MS = 1000;
  const STICK_ON = 0.55, STICK_OFF = 0.35;                 // 스틱 방향키: 누름/뗌 기준(흔들림 방지)

  const frame = () => document.getElementById('f');
  const innerPath = () => { try { return frame().contentWindow.location.pathname; } catch (e) { return ''; } };
  const innerQuery = () => { try { return new URLSearchParams(frame().contentWindow.location.search); } catch (e) { return new URLSearchParams(); } };
  const onPage = name => innerPath().endsWith('/' + name);

  /* 틀 페이지에 키를 보낸다. 틀의 keydown 처리(index.html)가 첫 화면·인트로에서는 시작/건너뛰기로 쓰고,
     그 밖에는 안쪽 화면으로 넘겨준다(전환 중 잠금도 그대로 적용). */
  function key(type, code, k) {
    const top = typeof phase !== 'undefined' && (phase === 'thumb' || phase === 'press' || (typeof introOn !== 'undefined' && introOn));
    if (!top) {
      // 안쪽 화면에서 키보드로 누른 것과 똑같이: 지금 포커스가 있는 요소(없으면 body)에서 시작 (전환 중 잠금은 틀이 안쪽 창에 건 것이 그대로 막는다)
      try {
        const w = frame().contentWindow, d = w.document, t = d.activeElement || d.body;
        if (t) { t.dispatchEvent(new w.KeyboardEvent(type, {key: k, code, bubbles: true, cancelable: true})); return; }
      } catch (e) {}
    }
    document.dispatchEvent(new KeyboardEvent(type, {key: k, code, bubbles: true, cancelable: true}));
  }
  const tap = (code, k) => { key('keydown', code, k); setTimeout(() => key('keyup', code, k), 60); };
  const K = {
    KeyF: 'f', KeyJ: 'j', KeyA: 'a', KeyD: 'd', KeyW: 'w', Space: ' ', Enter: 'Enter',
    ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
  };

  // ── 짝 정하기: 연결된 순서대로 왼쪽 0·1, 오른쪽 0·1 → P1 / P2 ──
  const pads = [];                                          // JoyCon 들
  function playerOf(jc) {
    const same = pads.filter(p => p.side === jc.side && p.ok);
    const i = same.indexOf(jc); return i < 0 ? 0 : Math.min(i, 1);
  }
  function relight() { for (const p of pads) if (p.ok) p.setLED(playerOf(p) + 1); }

  // ── 게임 화면용 키 ──
  function gameKeys(player) {
    const duo = (innerQuery().get('mode') || '1p') === '2p';
    if (!duo) return {L: 'KeyF', R: 'KeyJ', J: 'Space'};
    return player === 0 ? {L: 'KeyA', R: 'KeyD', J: 'KeyW'} : {L: 'ArrowLeft', R: 'ArrowRight', J: 'ArrowUp'};
  }

  // ── 스틱 → 방향키 (게임 화면 밖에서만). 왼쪽 조이콘 여러 개면 가장 크게 민 것 ──
  const stickHeld = {ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false};
  function setDir(code, on) {
    if (stickHeld[code] === on) return; stickHeld[code] = on;
    key(on ? 'keydown' : 'keyup', code, K[code]);
  }
  function stickTick() {
    let x = 0, y = 0;
    if (!onPage('game.html')) for (const p of pads) if (p.ok && p.side === 'L') {
      if (Math.abs(p.sx) > Math.abs(x)) x = p.sx;
      if (Math.abs(p.sy) > Math.abs(y)) y = p.sy;
    }
    const upd = (neg, pos, v) => {
      setDir(neg, stickHeld[neg] ? v < -STICK_OFF : v < -STICK_ON);
      setDir(pos, stickHeld[pos] ? v > STICK_OFF : v > STICK_ON);
    };
    upd('ArrowLeft', 'ArrowRight', x); upd('ArrowDown', 'ArrowUp', y);
  }
  setInterval(stickTick, 16);

  // ── 버튼 ──
  let homeTimer = 0;
  function onButton(jc, name, down) {
    if (name === 'home') {
      clearTimeout(homeTimer);
      // 맨 처음(썸네일·인트로)부터: '인트로 봤음' 기억을 지워야 새로고침 뒤 썸네일·인트로가 다시 나온다
      if (down) homeTimer = setTimeout(() => { try { sessionStorage.removeItem('rb-state'); } catch (e) {} location.href = location.pathname; }, HOME_HOLD_MS);
      return;
    }
    if (name === 'A' && down) {
      if (onPage('result.html')) tap('KeyA', 'a');          // 결과 화면: ONE MORE! (A)
      else tap('Enter', 'Enter');                          // 그 밖: 선택
      return;
    }
    if (name === 'ZL' || name === 'ZR') {
      if (!onPage('game.html')) return;
      const code = gameKeys(playerOf(jc)).J;
      if (down) { jc.jumpCode = code; key('keydown', code, K[code]); }
      else if (jc.jumpCode) { key('keyup', jc.jumpCode, K[jc.jumpCode]); jc.jumpCode = null; }
    }
  }
  function onSwing(jc) {
    if (!onPage('game.html')) return;
    const code = gameKeys(playerOf(jc))[jc.side];
    tap(code, K[code]);
  }

  // ── 조이콘 하나 ──
  const RUMBLE_OFF = [0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40];
  class JoyCon {
    constructor(dev) {
      this.dev = dev; this.side = dev.productId === PID_L ? 'L' : 'R';
      this.pkt = 0; this.ok = false; this.btn = {};
      this.sc = {x: 2048, y: 2048, n: 0}; this.sx = 0; this.sy = 0;
      this.bias = [0, 0, 0]; this.win = []; this.armed = true; this.last = -1e9; this.lastDir = null;
      this.onRep = e => this.report(e);
    }
    sub(cmd, args) {
      const p = new Uint8Array(48); p[0] = (this.pkt++) & 0x0f;
      RUMBLE_OFF.forEach((b, i) => p[1 + i] = b); p[9] = cmd; (args || []).forEach((b, i) => p[10 + i] = b);
      return this.dev.sendReport(0x01, p).catch(() => {});
    }
    setLED(n) { return this.sub(0x30, [[0, 1, 3, 7, 15][n] || 1]); }
    async open() {
      if (!this.dev.opened) await this.dev.open();
      this.dev.removeEventListener('inputreport', this.onRep); this.dev.addEventListener('inputreport', this.onRep);
      const wait = ms => new Promise(r => setTimeout(r, ms));
      await this.sub(0x03, [0x30]); await wait(60);         // 전체 보고(버튼·스틱·자이로)
      await this.sub(0x40, [0x01]); await wait(60);         // 자이로 켜기
      this.ok = true; this.lastRep = performance.now();
    }
    report(e) {
      this.lastRep = performance.now();
      if (e.reportId !== 0x30) return;
      const d = e.data;
      // 버튼: 오른쪽 A=0x08 ZR=0x80 / 왼쪽 ZL=0x80 / 공통 HOME=0x10(가운데 바이트)
      const rb = d.getUint8(2), sb = d.getUint8(3), lb = d.getUint8(4);
      const nb = this.side === 'R' ? {A: !!(rb & 0x08), ZR: !!(rb & 0x80), home: !!(sb & 0x10)} : {ZL: !!(lb & 0x80)};
      for (const k in nb) if (nb[k] !== !!this.btn[k]) onButton(this, k, nb[k]);
      this.btn = nb;
      // 스틱(왼쪽만). 처음 20번 받은 값을 가운데로
      if (this.side === 'L') {
        const b0 = d.getUint8(5), b1 = d.getUint8(6), b2 = d.getUint8(7);
        const rx = b0 | ((b1 & 0x0f) << 8), ry = (b1 >> 4) | (b2 << 4);
        if (this.sc.n < 20) { this.sc.x += (rx - this.sc.x) / (this.sc.n + 1); this.sc.y += (ry - this.sc.y) / (this.sc.n + 1); this.sc.n++; }
        const cl = v => Math.max(-1, Math.min(1, v));
        this.sx = cl((rx - this.sc.x) / 1300); this.sy = cl((ry - this.sc.y) / 1300);   // 위로 밀면 +
      }
      // 자이로 3개(5ms 간격) → 휘두르기
      for (let i = 0; i < 3; i++) {
        const o = 12 + i * 12 + 6; if (o + 6 > d.byteLength) break;
        this.gyro([d.getInt16(o, true) * GYRO_DPS, d.getInt16(o + 2, true) * GYRO_DPS, d.getInt16(o + 4, true) * GYRO_DPS]);
      }
    }
    gyro(g) {
      // 가만히 있을 때의 영점(자이로 치우침)을 따라간다
      this.win.push(g); if (this.win.length > 60) this.win.shift();
      if (this.win.length === 60) {
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], m = [0, 0, 0];
        for (const v of this.win) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); m[k] += v[k] / 60; }
        if (Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) < 6) for (let k = 0; k < 3; k++) this.bias[k] += (m[k] - this.bias[k]) * 0.2;
      }
      const w = [g[0] - this.bias[0], g[1] - this.bias[1], g[2] - this.bias[2]], sp = Math.hypot(w[0], w[1], w[2]);
      const now = performance.now();
      if (this.armed && sp > SWING_ON) {
        // 내려친 뒤 되돌아오는 동작(반대 방향 회전)은 0.26초 안이면 칼질로 치지 않는다
        const back = this.lastDir && (w[0] * this.lastDir[0] + w[1] * this.lastDir[1] + w[2] * this.lastDir[2]) < 0;
        if (now - this.last > (back ? 260 : 110)) { this.last = now; this.lastDir = w; this.armed = false; onSwing(this); }
      } else if (!this.armed && sp < SWING_REARM) this.armed = true;
    }
  }

  // ── 연결 관리 ──
  async function add(dev) {
    if (dev.vendorId !== VID || (dev.productId !== PID_L && dev.productId !== PID_R)) return;
    if (pads.some(p => p.dev === dev)) return;
    const jc = new JoyCon(dev); pads.push(jc);
    try { await jc.open(); } catch (e) { pads.splice(pads.indexOf(jc), 1); return; }
    relight(); status();
  }
  function remove(dev) {
    const i = pads.findIndex(p => p.dev === dev); if (i < 0) return;
    const jc = pads[i]; pads.splice(i, 1);
    if (jc.jumpCode) key('keyup', jc.jumpCode, K[jc.jumpCode]);
    relight(); status();
  }
  navigator.hid.addEventListener('connect', e => add(e.device));
  navigator.hid.addEventListener('disconnect', e => remove(e.device));
  navigator.hid.getDevices().then(ds => ds.forEach(add));
  // 조이콘이 잠들었다 깨면 보고가 끊긴다 → 1.5초 동안 아무것도 안 오면 다시 켜기
  setInterval(() => { const t = performance.now(); for (const p of pads) if (p.ok && t - p.lastRep > 1500) { p.lastRep = t; p.open().then(relight).catch(() => {}); } }, 1000);

  // ── F2: 조이콘 연결 창(처음 한 번, 조이콘마다) ──
  async function request() {
    try {
      const ds = await navigator.hid.requestDevice({filters: [{vendorId: VID, productId: PID_L}, {vendorId: VID, productId: PID_R}]});
      ds.forEach(add);
    } catch (e) {}
  }
  const onF2 = e => { if (e.code === 'F2' && e.isTrusted && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); request(); } };
  addEventListener('keydown', onF2, true);
  frame().addEventListener('load', () => { try { frame().contentWindow.addEventListener('keydown', onF2, true); } catch (e) {} });

  // ── 연결 상태 표시: 붙거나 떨어질 때 3초만 오른쪽 위에 ──
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:14px;right:14px;z-index:99999;padding:8px 12px;border-radius:10px;background:rgba(20,24,60,.82);color:#fff;font:600 13px/1.45 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .3s';
  document.body.appendChild(box);
  let boxTimer = 0;
  function status() {
    const row = n => {
      const has = s => pads.some(p => p.ok && p.side === s && playerOf(p) === n);
      return `P${n + 1} 왼쪽 ${has('L') ? '●' : '○'} 오른쪽 ${has('R') ? '●' : '○'}`;
    };
    box.innerHTML = '조이콘<br>' + row(0) + '<br>' + row(1);
    box.style.opacity = 1; clearTimeout(boxTimer); boxTimer = setTimeout(() => { box.style.opacity = 0; }, 3000);
  }
  window.rbJoyCon = {pads, status};                        // 진단용
})();
