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
 *   - HOME 꾹(1초) → 오프닝(게임 고르기) 화면으로
 *   - 나머지 버튼은 아무 기능 없음
 *
 *  주소에 ?jcthr=300 처럼 붙이면 휘두르기 세기 기준(도/초)을 바꿀 수 있다. 기본 300
 *  ?jcrearm=250 : 다음 휘두르기를 받기 위해 떨어져야 하는 속도(도/초). 기본 250
 *
 *  설정: rb-config.js (휘두르기 세기·데드존·버튼 매핑·A 잠금 시간 등). 이 파일보다 먼저 불러야 한다
 *
 *  구조(2026-12-11): 조이콘 보고(inputreport)가 오면 값만 적어 두고(버튼 눌림·뗌, 스틱, 휘두르기 감지),
 *    실제로 화면에 키를 보내는 일은 requestAnimationFrame 루프(tick) 한 곳에서 한 프레임에 한 번 몰아서 한다.
 *    창이 가려져 rAF가 멈추면 0.1초 간격 타이머가 대신 돌린다.
 *  A 잠금: 새 화면이 뜬 뒤 aLockMs(기본 0.8초) 동안 A(선택)를 무시한다.
 *    '새 화면' = 안쪽 화면 주소가 바뀜 · 안쪽 화면 로드 끝 · 틀의 첫 화면/인트로 단계가 바뀜 · 화면이 parent.rbScreen()을 부름(튜토리얼 한 장 등)
 *  디버그 화면: debugKey(기본 F9)로 켜고 끔 — FPS, 눌린 버튼(번호), 입력 시각, A 잠금, 조이콘 상태
 *
 *  쉬는 조이콘(블루투스 아끼기): 1인 게임 화면에 들어설 때, 3초 넘게 가만히 놓여 있던 한 쌍은
 *    연결은 그대로 둔 채 '버튼 누를 때만 신호 보내기'로 바꾼다(조이콘 4개가 수신기 하나를 나눠 쓰므로).
 *    쉬는 조이콘의 버튼을 누르면 바로 깨어나고, 게임 화면을 나가거나 2인 대결이면 모두 원래대로.
 *    두 쌍 다 움직이고 있었으면(둘 다 손에 들고 있으면) 아무것도 쉬게 하지 않는다. ?jcquiet=0 이면 끔
 * ===================================================================== */
(function () {
  'use strict';
  if (!('hid' in navigator)) return;                      // 크롬·엣지가 아니면(사파리 등) 조이콘 없음

  const VID = 0x057e, PID_L = 0x2006, PID_R = 0x2007;
  const GYRO_DPS = 2000 / 32768;
  const Q = new URLSearchParams(location.search);
  // ── 설정(rb-config.js). 파일이 없거나 값이 빠졌으면 아래 기본값 ──
  const CFG = window.RB_CONFIG || {}, JC = CFG.joycon || {};
  const num = (q, v, d) => { const x = Q.get(q); if (x !== null && x !== '' && isFinite(+x)) return +x; return isFinite(+v) && v !== null && v !== '' ? +v : d; };
  let SWING_ON = num('jcthr', JC.swingDps, 300);           // let: 진단 화면에서 [ ] 키로 바꿔 볼 수 있게. 이 속도(도/초)를 넘게 돌면 한 번 휘두른 것
  /* 이 아래로 떨어져야 다음 휘두르기를 받는다. 예전엔 120(=기준×0.4)이었는데, 실제 플레이 기록(2026-12-09)을 보면
     칼질 사이에 손이 완전히 멈추지 않아(초당 240~480도) 다음 칼질의 약 1/4이 무시됐다 → 250으로 올림. ?jcrearm=200 처럼 바꿀 수 있음 */
  const REARM_DPS = num('jcrearm', JC.rearmDps, 250);
  let SWING_REARM = Math.min(REARM_DPS, SWING_ON - 50);
  const SWING_GAP_MS = num('jcgap', JC.swingGapMs, 110), SWING_BACK_MS = num('jcback', JC.swingBackMs, 260);
  const HOME_HOLD_MS = num('jchome', JC.homeHoldMs, 1000);
  const A_LOCK_MS = num('alock', CFG.aLockMs, 800);        // 새 화면이 뜬 뒤 A를 무시하는 시간
  const OPENING_URL = typeof CFG.openingUrl === 'string' ? CFG.openingUrl : '';
  const DEBUG_KEY = CFG.debugKey || 'F9';
  let DBG = null;   // JCDEBUG: 진단 표시(debugKey 또는 ?jcdebug=1)일 때만 채워짐
  const STICK_ON = num('jcstick', JC.stickOn, 0.55), STICK_OFF = Math.min(STICK_ON, num('jcstickoff', JC.stickOff, 0.35));   // 스틱 방향키: 누름/뗌 기준(데드존·흔들림 방지)
  const QUIET_ON = Q.get('jcquiet') !== null ? Q.get('jcquiet') !== '0' : JC.quiet !== false;   // 1인 게임 중 안 쓰는 한 쌍 쉬게 하기
  const QUIET_IDLE_MS = num('jcquietms', JC.quietIdleMs, 3000), MOVE_DPS = num('jcmove', JC.moveDps, 40);   // 이만큼 가만히 있어야 '안 쓰는 쌍' / 이 속도 넘으면 '움직임'
  // 버튼 위치: [보고 안 바이트, 비트]. 오른쪽 조이콘은 3번째 바이트, 왼쪽은 5번째, 가운데(공용)는 4번째
  const BTN = {
    R: {Y: [2, 0x01], X: [2, 0x02], B: [2, 0x04], A: [2, 0x08], SR_R: [2, 0x10], SL_R: [2, 0x20], R: [2, 0x40], ZR: [2, 0x80], PLUS: [3, 0x02], RSTICK: [3, 0x04], HOME: [3, 0x10]},
    L: {DOWN: [4, 0x01], UP: [4, 0x02], RIGHT: [4, 0x04], LEFT: [4, 0x08], SR_L: [4, 0x10], SL_L: [4, 0x20], L: [4, 0x40], ZL: [4, 0x80], MINUS: [3, 0x01], LSTICK: [3, 0x08], CAPTURE: [3, 0x20]},
  };
  const MAP = Object.assign({select: ['A'], jump: ['ZL', 'ZR'], home: ['HOME'], other: ['B']}, JC.buttons || {});
  const ACTION = {};                                        // 버튼 이름 → 기능
  for (const act in MAP) for (const b of [].concat(MAP[act] || [])) ACTION[String(b).toUpperCase()] = act;
  const wait = ms => new Promise(r => setTimeout(r, ms));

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
    KeyF: 'f', KeyJ: 'j', KeyA: 'a', KeyB: 'b', KeyD: 'd', KeyW: 'w', KeyS: 's', Space: ' ', Enter: 'Enter',
    ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
  };

  // ── 짝 정하기: 연결된 순서대로 왼쪽 0·1, 오른쪽 0·1 → P1 / P2 ──
  const pads = [];                                          // JoyCon 들
  const btnQ = [], swingQ = [];                             // 보고에서 적어 둔 버튼 눌림·뗌 / 휘두르기 → tick()이 처리
  const quietSet = new Set();                               // 이번 1인 게임 동안 쉬게 한 조이콘들
  let JC_SEQ = 0;
  function playerOf(jc) {
    const same = pads.filter(p => p.side === jc.side && p.ok);
    const i = same.indexOf(jc); return i < 0 ? 0 : Math.min(i, 1);
  }
  /* (12/15) 셰프 고르기 화면: 고를 차례인 사람(P1 먼저, 그다음 P2)의 조이콘만 스틱·A가 먹는다. -1 = 막지 않음 */
  function pickTurn() {
    if (!/\/select\//.test(innerPath())) return -1;
    try { const f = frame().contentWindow.rbPickTurn; return f ? f() : -1; } catch (e) { return -1; }
  }
  function relight() { for (const p of pads) if (p.ok) p.setLED(playerOf(p) + 1); }

  // ── 게임 화면용 키 ──
  function gameKeys(player) {
    const duo = (innerQuery().get('mode') || '1p') === '2p';
    if (!duo) return {L: 'KeyF', R: 'KeyJ', J: 'Space'};
    return player === 0 ? {L: 'KeyA', R: 'KeyD', J: 'KeyW'} : {L: 'ArrowLeft', R: 'ArrowRight', J: 'ArrowUp'};
  }

  // ── 스틱 → 방향키 (게임 화면 밖에서만). 왼쪽 조이콘 여러 개면 가장 크게 민 것 ──
  // 2인 메뉴 고르기에서는 셰프 둘이 따로 걷는다: P1 왼쪽 스틱 → WASD, P2 왼쪽 스틱 → 방향키
  const stickHeld = {ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false, KeyA: false, KeyD: false, KeyW: false, KeyS: false};
  function setDir(code, on) {
    if (stickHeld[code] === on) return; stickHeld[code] = on;
    key(on ? 'keydown' : 'keyup', code, K[code]);
  }
  const STICK_SETS = [['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'], ['KeyA', 'KeyD', 'KeyS', 'KeyW']];
  function stickTick() {
    const menuDuo = onPage('menu.html') && (innerQuery().get('mode') || '1p') === '2p';
    const v = [[0, 0], [0, 0]];   // [방향키 묶음, WASD 묶음]의 x·y
    const turn = pickTurn();
    if (!onPage('game.html')) for (const p of pads) if (p.ok && p.side === 'L') {
      if (turn >= 0 && playerOf(p) !== turn) continue;   // (12/15) 셰프 고르기: 차례 아닌 사람 스틱은 무시
      const o = v[menuDuo && playerOf(p) === 0 ? 1 : 0];
      if (Math.abs(p.sx) > Math.abs(o[0])) o[0] = p.sx;
      if (Math.abs(p.sy) > Math.abs(o[1])) o[1] = p.sy;
    }
    const upd = (neg, pos, x) => {
      setDir(neg, stickHeld[neg] ? x < -STICK_OFF : x < -STICK_ON);
      setDir(pos, stickHeld[pos] ? x > STICK_OFF : x > STICK_ON);
    };
    STICK_SETS.forEach(([l, r, d, u], i) => { upd(l, r, v[i][0]); upd(d, u, v[i][1]); });
  }
  /* 2인 대결 곰팡이 보내기: 게임 화면에서 왼쪽 조이콘 스틱을 아래로 밀면 한 번 보낸다(키보드 S / ↓ 와 같음).
     1P 왼쪽 → S, 2P 왼쪽 → ↓. 스틱을 다시 가운데로 돌려야 다음 한 번을 받는다 */
  function moldTick() {
    const duo = onPage('game.html') && (innerQuery().get('mode') || '1p') === '2p';
    for (const p of pads) if (p.ok && p.side === 'L') {
      const y = p.sy || 0;
      if (!duo) { p.moldDown = false; continue; }
      if (!p.moldDown && y < -STICK_ON) {
        p.moldDown = true; const code = playerOf(p) === 0 ? 'KeyS' : 'ArrowDown';
        inputLog(`왼${playerOf(p) + 1}`, '스틱 ↓', '→ 곰팡이 보내기'); tap(code, K[code]);
      } else if (p.moldDown && y > -STICK_OFF) p.moldDown = false;
    }
  }

  // ── 버튼 ──
  // ── A 잠금: 새 화면이 뜬 시각 ──
  let screenAt = performance.now(), screenSig = '';
  const markScreen = why => { screenAt = performance.now(); inputLog('화면', why || '새 화면', 'A 잠금 ' + A_LOCK_MS + 'ms'); };
  window.rbScreen = () => markScreen('화면 안 단계');       // 안쪽 화면이 '새 장'을 띄울 때 부른다(튜토리얼 등)
  const sigNow = () => { let h = ''; try { h = frame().contentWindow.location.href; } catch (e) {}
    return h + '|' + (typeof phase !== 'undefined' ? phase : '') + '|' + (typeof introOn !== 'undefined' ? introOn : ''); };
  const aLocked = () => performance.now() - screenAt < A_LOCK_MS;

  let homeTimer = 0;
  function onButton(jc, name, down) {
    const act = ACTION[name];
    if (DBG || down) inputLog(`${jc.side === 'L' ? '왼' : '오'}${playerOf(jc) + 1}`, `${name}(${BTN[jc.side][name] ? BTN[jc.side][name][0] + ':0x' + BTN[jc.side][name][1].toString(16).padStart(2, '0') : '?'}) ${down ? '누름' : '뗌'}`,
      act === 'select' && down && aLocked() ? 'A 잠금 → 무시' : act ? '→ ' + act : '기능 없음', !down);
    // 조이콘 연결 화면(ctrl.html): 아무 버튼이나 누르면 그 조이콘(몇 P · 왼/오른손) 카드가 '연결됨'으로 바뀐다. Enter로 넘기지 않음
    if (act !== 'home' && onPage('ctrl.html')) {
      if (down) {
        try { frame().contentWindow.postMessage({type: 'JC_PRESS', side: jc.side, player: playerOf(jc)}, '*'); } catch (e) {}
        try { if (window.__rbIdlePoke) window.__rbIdlePoke(); } catch (e) {}   // 조작 없음 감시 타이머도 다시 세기
      }
      return;
    }
    if (act === 'home') {
      clearTimeout(homeTimer);
      try { if (down && frame().contentWindow.rbNoSkip && frame().contentWindow.rbNoSkip()) return; } catch (e) {}   // (12/15) 서빙·결과 공개 중에는 HOME 꾹도 무시
      // 오프닝(게임 고르기, rb-config.js openingUrl)으로. RecipeBeat 기억(인트로 봤음 등)을 지워서 다음에 들어오면 썸네일·인트로부터 시작
      // openingUrl이 비어 있으면 RecipeBeat 첫 화면(썸네일·인트로)으로 새로고침
      if (down) homeTimer = setTimeout(() => { try { if (frame().contentWindow.rbNoSkip && frame().contentWindow.rbNoSkip()) return; } catch (e) {} try { sessionStorage.removeItem('rb-state'); } catch (e) {} location.href = OPENING_URL ? new URL(OPENING_URL, location.href).href : location.pathname; }, HOME_HOLD_MS);
      return;
    }
    if (act === 'select' && down) {
      if (aLocked()) return;                               // 새 화면이 뜬 지 얼마 안 됨 → 무시(두 화면 넘김 방지)
      { const t = pickTurn(); if (t >= 0 && playerOf(jc) !== t) return; }   // (12/15) 셰프 고르기: 차례 아닌 사람 A는 무시
      if (onPage('result.html')) tap('KeyA', 'a');          // 결과 화면: ONE MORE! (A)
      else tap('Enter', 'Enter');                          // 그 밖: 선택
      return;
    }
    if (act === 'other' && down) {                          // 결과 화면: 다른 게임(B) — rb-config.js otherGameUrl이 있을 때만 결과 화면이 받는다
      if (!aLocked() && onPage('result.html')) tap('KeyB', 'b');
      return;
    }
    if (act === 'jump') {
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
      this.dev = dev; this.side = dev.productId === PID_L ? 'L' : 'R'; this.id = ++JC_SEQ;   // id: JCDEBUG 기록에서 같은 쪽 조이콘 구분용
      this.pkt = 0; this.ok = false; this.btn = {};
      this.sc = {x: 2048, y: 2048, n: 0}; this.sx = 0; this.sy = 0;
      this.bias = [0, 0, 0]; this.win = []; this.armed = true; this.last = -1e9; this.lastDir = null;
      this.quiet = false; this.moved = performance.now();   // moved: 마지막으로 움직인 시각(처음엔 '방금'으로 쳐서 막 붙은 조이콘을 바로 쉬게 하지 않음)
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
      await this.sub(0x03, [0x30]); await wait(60);         // 전체 보고(버튼·스틱·자이로)
      await this.sub(0x40, [0x01]); await wait(60);         // 자이로 켜기
      this.quiet = false; this.ok = true; this.lastRep = performance.now();
    }
    /* 쉬기: 자이로 끄고 '버튼 누를 때만 보고(0x3F)'로 → 블루투스를 거의 안 씀. 깨우기: 원래 전체 보고로 */
    async setQuiet(on) {
      if (this.quiet === on || !this.ok) return;
      this.quiet = on;
      if (DBG && DBG.rec) DBG.rec.ev(['conn', this.side, this.id, on ? 'quiet' : 'wake']);   // JCDEBUG
      if (on) { await this.sub(0x40, [0x00]); await wait(60); await this.sub(0x03, [0x3F]); }
      else {
        await this.sub(0x03, [0x30]); await wait(60); await this.sub(0x40, [0x01]);
        this.win = []; this.armed = true; this.moved = performance.now();
      }
      this.lastRep = performance.now();
    }
    report(e) {
      this.lastRep = performance.now();
      if (e.reportId === 0x3F) {                            // 쉬는 중 버튼이 눌림 → 누가 집어 들었다: 바로 깨우기
        const d = e.data;
        if (this.quiet && d.byteLength >= 2 && (d.getUint8(0) | d.getUint8(1))) { for (const p of quietSet) p.setQuiet(false); quietSet.clear(); }   // 한 쌍 같이
        return;
      }
      if (e.reportId !== 0x30) return;
      const d = e.data;
      // 버튼: 오른쪽 A=0x08 ZR=0x80 / 왼쪽 ZL=0x80 / 공통 HOME=0x10(가운데 바이트)
      // (버튼 위치는 위 BTN 표. 눌림·뗌은 적어만 두고 tick()에서 처리 → 한 프레임 안에 눌렀다 떼도 놓치지 않음)
      const T = BTN[this.side], nb = {};
      for (const k in T) { nb[k] = !!(d.getUint8(T[k][0]) & T[k][1]); if (nb[k] !== !!this.btn[k]) btnQ.push([this, k, nb[k]]); }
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
        if (DBG && DBG.rec) DBG.rec.imu(this, i, d, o);   // JCDEBUG: 가속도·자이로 원본 기록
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
      if (sp > MOVE_DPS) this.moved = now;
      if (DBG) DBG.track(this, sp, now);   // JCDEBUG
      if (this.armed && sp > SWING_ON) {
        // 내려친 뒤 되돌아오는 동작(반대 방향 회전)은 0.26초 안이면 칼질로 치지 않는다
        const back = this.lastDir && (w[0] * this.lastDir[0] + w[1] * this.lastDir[1] + w[2] * this.lastDir[2]) < 0;
        if (now - this.last > (back ? SWING_BACK_MS : SWING_GAP_MS)) { this.last = now; this.lastDir = w; this.armed = false; if (DBG) DBG.hit(this, sp); swingQ.push(this); }
        else if (DBG) DBG.gap(this, back);   // JCDEBUG
      } else if (!this.armed && sp < SWING_REARM) this.armed = true;
      else if (DBG && !this.armed && sp > SWING_ON) DBG.rearm(this);   // JCDEBUG
    }
  }

  // ── 한 프레임에 한 번: 적어 둔 입력을 화면에 보낸다 ──
  let lastTick = 0, fps = 0, fpsN = 0, fpsT = performance.now();
  function tick(now) {
    lastTick = performance.now();
    const sig = sigNow(); if (sig !== screenSig) { const first = !screenSig; screenSig = sig; if (!first) markScreen('주소·단계 바뀜'); }
    while (btnQ.length) { const [jc, k, down] = btnQ.shift(); onButton(jc, k, down); }
    while (swingQ.length) { const jc = swingQ.shift(); if (DBG) inputLog(`${jc.side === 'L' ? '왼' : '오'}${playerOf(jc) + 1}`, '휘두르기', onPage('game.html') ? '→ 칼질' : '게임 화면 아님', true); onSwing(jc); }
    stickTick(); moldTick();
    fpsN++; if (lastTick - fpsT >= 500) { fps = fpsN * 1000 / (lastTick - fpsT); fpsN = 0; fpsT = lastTick; }
  }
  const loop = t => { tick(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  setInterval(() => { if (performance.now() - lastTick > 250) tick(performance.now()); }, 100);   // 창이 가려져 rAF가 멈췄을 때 대신
  frame().addEventListener('load', () => markScreen('화면 로드 끝'));

  // ── 입력 기록(디버그 화면용): [시각, 누가, 무엇, 결과] 최근 12개 ──
  const inLog = [];
  function inputLog(who, what, res, quietUnlessDbg) {
    if (quietUnlessDbg && !DBG) return;
    const d = new Date(), ts = d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0');
    inLog.unshift(`${ts}  ${who.padEnd(4)} ${what}  ${res || ''}`); if (inLog.length > 12) inLog.pop();
  }

  // ── 연결 관리 ──
  async function add(dev) {
    if (dev.vendorId !== VID || (dev.productId !== PID_L && dev.productId !== PID_R)) return;
    if (pads.some(p => p.dev === dev)) return;
    const jc = new JoyCon(dev); pads.push(jc);
    try { await jc.open(); } catch (e) { pads.splice(pads.indexOf(jc), 1); return; }
    relight(); status();
    if (DBG && DBG.rec) DBG.rec.ev(['conn', jc.side, jc.id, 'open']);   // JCDEBUG
  }
  function remove(dev) {
    const i = pads.findIndex(p => p.dev === dev); if (i < 0) return;
    const jc = pads[i]; pads.splice(i, 1);
    if (DBG && DBG.rec) DBG.rec.ev(['conn', jc.side, jc.id, 'disconnect']);   // JCDEBUG
    if (jc.jumpCode) key('keyup', jc.jumpCode, K[jc.jumpCode]);
    relight(); status();
  }
  navigator.hid.addEventListener('connect', e => add(e.device));
  navigator.hid.addEventListener('disconnect', e => remove(e.device));
  navigator.hid.getDevices().then(ds => ds.forEach(add));
  // 조이콘이 잠들었다 깨면 보고가 끊긴다 → 1.5초 동안 아무것도 안 오면 다시 켜기
  // (쉬는 조이콘은 버튼을 안 누르면 원래 조용하니 빼고)
  setInterval(() => { const t = performance.now(); for (const p of pads) if (p.ok && !p.quiet && t - p.lastRep > 1500) { p.lastRep = t; if (DBG && DBG.rec) DBG.rec.ev(['conn', p.side, p.id, 'silent-reopen']);   /* JCDEBUG */ p.open().then(relight).catch(() => {}); } }, 1000);

  // ── 1인 게임 중 안 쓰는 한 쌍 쉬게 하기 ──
  // 게임 화면(1인)에 들어설 때 한 번 정한다: 최근에 움직인 쪽이 플레이어, 3초 넘게 가만히 있던 다른 쪽을 쉬게 함
  let quietDecided = false;
  setInterval(() => {
    const inSolo = QUIET_ON && onPage('game.html') && (innerQuery().get('mode') || '1p') !== '2p';
    if (!inSolo) {
      quietDecided = false; quietSet.clear();
      for (const p of pads) if (p.quiet) p.setQuiet(false);
      return;
    }
    if (!quietDecided) {
      quietDecided = true;
      const now = performance.now(), live = pads.filter(p => p.ok);
      const lastMove = n => Math.max(-1e9, ...live.filter(p => playerOf(p) === n).map(p => p.moved));
      const m0 = lastMove(0), m1 = lastMove(1);
      if (m0 > -1e9 && m1 > -1e9) {                         // 두 쌍이 다 붙어 있을 때만
        const idle = m0 >= m1 ? 1 : 0;
        if (now - (idle ? m1 : m0) > QUIET_IDLE_MS) for (const p of live) if (playerOf(p) === idle) quietSet.add(p);
      }
    }
    for (const p of quietSet) if (pads.includes(p) && !p.quiet) p.setQuiet(true);
  }, 250);
  addEventListener('pagehide', () => { for (const p of pads) if (p.quiet) p.setQuiet(false); });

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
  // 진단용. sim('R','A',true) 처럼 부르면 조이콘 버튼을 누른 것과 똑같이 처리된다(테스트용: 콘솔에서 rbJoyCon.sim('R','A',true))
  const simPad = {L: {side: 'L'}, R: {side: 'R'}};
  window.rbJoyCon = {pads, status, sim: (side, name, down) => btnQ.push([simPad[side], name, !!down]), get lockLeft() { return Math.max(0, A_LOCK_MS - (performance.now() - screenAt)); }};
  if (Q.has('jcdebug')) DBG = makeDebug();   // JCDEBUG
  /* JCDEBUG: 키보드 debugKey(기본 F9) = 디버그 화면 켜기/끄기 (주소에 ?jcdebug=1 없이도) */
  const onF9 = e => { if (e.code !== DEBUG_KEY || e.repeat || !e.isTrusted) return; e.preventDefault();
    if (!DBG) DBG = makeDebug(); else DBG.el.style.display = DBG.el.style.display === 'none' ? '' : 'none'; };
  addEventListener('keydown', onF9, true);
  frame().addEventListener('load', () => { try { frame().contentWindow.addEventListener('keydown', onF9, true); } catch (e) {} });
  try { frame().contentWindow.addEventListener('keydown', onF9, true); } catch (e) {}

  /* ===== JCDEBUG 시작: 조이콘 진단 표시 — 주소에 ?jcdebug=1 을 붙였을 때만 켜진다(전시용 실행에는 안 보임) =====
     진단이 끝나면 'JCDEBUG' 표시가 붙은 줄과 이 블록을 지우면 된다 (game.html press() 안의 JCDEBUG 줄 포함) */
  function makeDebug() {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:100000;padding:10px 14px;border-radius:10px;background:rgba(0,0,0,.78);color:#fff;font:13px/1.5 Consolas,monospace;pointer-events:none;white-space:pre;min-width:460px';
    document.body.appendChild(el);
    const st = new Map(), log = [];
    const S = jc => { if (!st.has(jc)) st.set(jc, {sp: 0, pk: 0, lastPk: 0, hits: 0, weak: 0, gap: 0, rearm: 0, gapFlag: false, dipped: false, moving: false}); return st.get(jc); };
    const push = m => { log.unshift(m); if (log.length > 9) log.pop(); };
    const D = {
      track(jc, sp, now) {
        const s = S(jc); s.sp = sp;
        if (sp > SWING_REARM) { s.moving = true; s.pk = Math.max(s.pk, sp); }
        else if (s.moving) {   // 한 동작이 끝남: 기준에 못 미친 동작이면 '약함'
          s.moving = false; s.lastPk = s.pk;
          if (s.pk < SWING_ON && s.pk > 150) { s.weak++; push(`${jc.side} 약함   최고 ${s.pk.toFixed(0)}°/s (기준 ${SWING_ON})`); }
          s.pk = 0;
        }
        if (sp < SWING_ON) s.gapFlag = false;
        if (sp < SWING_ON * 0.7) s.dipped = true;
      },
      hit(jc, sp) { const s = S(jc); s.hits++; s.dipped = false; if (D.rec) D.rec.ev(['swing', jc.side, +sp.toFixed(1), onPage('game.html') ? 1 : 0, jc.id]); },
      gap(jc, back) { const s = S(jc); if (s.gapFlag) return; s.gapFlag = true; s.gap++; push(`${jc.side} 무시   너무 빨리 다시 휘두름(${back ? '되돌림 0.26초' : '0.11초'} 제한)`); },
      rearm(jc) { const s = S(jc); if (!s.dipped) return; s.dipped = false; s.rearm++; push(`${jc.side} 무시   조이콘이 덜 멈춤(${SWING_REARM.toFixed(0)}°/s 아래로 안 떨어짐)`); },
    };
    window.__jcJudge = (k, j, off) => {
      if (D.rec) D.rec.ev(['judge', k, j, off == null ? null : +off.toFixed(4)]);
      const ms = off == null ? '' : ` ${off >= 0 ? '+' : ''}${Math.round(off * 1000)}ms ${off < 0 ? '(일찍)' : off > 0 ? '(늦게)' : ''}`;
      push(`${k === 'L' ? '왼쪽' : k === 'R' ? '오른쪽' : '점프'} ${j}${ms}`);
    };
    const onBr = e => {   // [ ] : 휘두르기 기준 낮추기/올리기 (테스트용)
      if ((e.code !== 'BracketLeft' && e.code !== 'BracketRight') || !e.isTrusted) return;
      SWING_ON = Math.max(80, SWING_ON + (e.code === 'BracketLeft' ? -25 : 25)); SWING_REARM = Math.min(REARM_DPS, SWING_ON - 50);
      push(`기준 변경 → ${SWING_ON}°/s`);
    };
    addEventListener('keydown', onBr, true);
    frame().addEventListener('load', () => { try { frame().contentWindow.addEventListener('keydown', onBr, true); } catch (e) {} });
    try { frame().contentWindow.addEventListener('keydown', onBr, true); } catch (e) {}
    setInterval(() => {
      const now = performance.now(), bar = v => '█'.repeat(Math.min(20, Math.round(v / 50))).padEnd(20, '·');
      const rows = pads.length ? pads.map(p => { const s = S(p);
        return `${p.side === 'L' ? '왼쪽 ' : '오른쪽'} P${playerOf(p) + 1} ${p.ok ? '' : '(연결 중)'}${p.quiet ? '(쉬는 중)' : ''} 신호 ${Math.round(now - p.lastRep)}ms 전
  속도 ${bar(s.sp)} ${s.sp.toFixed(0).padStart(4)}  직전 최고 ${s.lastPk.toFixed(0)}
  인식 ${s.hits}  약함 ${s.weak}  너무빨리 ${s.gap}  덜멈춤 ${s.rearm}`; }).join('\n')
        : '연결된 조이콘 없음 (F2로 연결)';
      let g = ''; try { const G = frame().contentWindow.__G; if (G && G.stats) g = `\n게임 PERFECT ${G.stats.PERFECT}  GOOD ${G.stats.GOOD}  MISS ${G.stats.MISS}`; } catch (e) {}
      const lockLeft = Math.max(0, A_LOCK_MS - (now - screenAt));
      el.textContent = `디버그 (${DEBUG_KEY} 끄기)  FPS ${fps.toFixed(0)}  A 잠금 ${lockLeft > 0 ? '남은 ' + Math.round(lockLeft) + 'ms' : '풀림'} (${A_LOCK_MS}ms)  화면 ${innerPath().split('/').pop() || '-'}${typeof phase !== 'undefined' && phase ? ' / ' + phase : ''}
조이콘  기준 ${SWING_ON}°/s  ([ ] 키로 조절)\n${rows}${g}\n── 입력 (시각 · 누가 · 버튼(바이트:비트) · 결과) ──\n${inLog.join('\n') || '(아직 없음)'}\n── 판정·휘두르기 ──\n${log.join('\n')}`;
    }, 100);
    D.el = el;
    D.rec = makeRecorder();
    return D;
  }
  /* 기록기: 진단을 켠 동안 조이콘 원본 값·휘두르기·노트·판정을 모아 서버(serve.js)로 보낸다 → resources/jclog/ 폴더에 파일로 쌓임 */
  function makeRecorder() {
    const sid = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '_');
    let buf = [], lastChart = null, lastLen = 0, lastMap = 0, sent = 0;
    const t = () => +performance.now().toFixed(2);
    const R = {
      ev(a) { buf.push([t(), ...a]); },
      imu(jc, i, d, o) {   // [시각, 'imu', 왼/오, 묶음 안 순번, 가속 x,y,z(원본), 자이로 x,y,z(원본)]
        buf.push([t(), 'imu', jc.side, i, d.getInt16(o - 6, true), d.getInt16(o - 4, true), d.getInt16(o - 2, true), d.getInt16(o, true), d.getInt16(o + 2, true), d.getInt16(o + 4, true), jc.id]);
      },
    };
    R.ev(['start', SWING_ON, navigator.userAgent, SWING_REARM]);
    for (const p of pads) R.ev(['conn', p.side, p.id, 'present']);
    setInterval(() => {   // 게임 화면이면 0.5초마다 '이 순간의 게임 시각'과 노트 목록(바뀌었을 때만)
      try {
        const w = frame().contentWindow, G = w.__G; if (!G || !onPage('game.html')) return;
        const now = performance.now();
        if (G.playing && now - lastMap > 500) { lastMap = now; buf.push([+now.toFixed(2), 'map', +G.gameTime().toFixed(4), SWING_ON]); }
        const ch = G.chart; if (ch && ch.length && (ch !== lastChart || ch.length !== lastLen)) { lastChart = ch; lastLen = ch.length; R.ev(['chart', innerPath() + location.search, ch.map(n => [+n.t.toFixed(4), n.type, n.bad ? 1 : 0])]); }
      } catch (e) {}
    }, 50);
    const flush = () => { if (!buf.length) return; const body = buf.map(r => JSON.stringify(r)).join('\n') + '\n'; buf = [];
      fetch(new URL('../../__jclog?sid=' + sid, location.href), {method: 'POST', body, keepalive: body.length < 60000}).then(r => { if (r.ok) sent++; }).catch(() => {}); };
    setInterval(flush, 3000); addEventListener('pagehide', flush);
    return R;
  }
  /* ===== JCDEBUG 끝 ===== */
})();
