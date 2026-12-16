/* 캐릭터 선택 화면을 전체 흐름에 잇는다. 받은 화면 코드(viewer/select.min.js)는 그대로 두고,
   그 화면이 보내는 이벤트만 듣는다.
   - chef:picks {picks:[번호…]}  고른 셰프 목록이 바뀔 때(고르기·취소)
   - chef:landed {index}          고른 셰프가 폴짝 뛰고 착지했을 때
   - chef:start {picks}           두 명 다 고른 뒤 START!를 눌렀을 때
   ?mode=1p → 1P가 고르고 착지 동작을 보여 준 뒤 메뉴로. ?mode=2p → P1·P2를 다 고르고 P2 착지 동작을 보여 준 뒤 바로 메뉴로(START!를 눌러도 됨). */
(() => {
  const q = new URLSearchParams(location.search);
  const MODE = q.get('mode') === '2p' ? '2p' : '1p';
  const ORDER = ['dino', 'chick', 'frog'];                         // 화면 코드 안의 셰프 순서
  const TO_GAME = {dino: 'croc', frog: 'frog', chick: 'chick'};    // 게임 쪽 캐릭터 이름
  const HOLD = 1200;                                               // 1인용: 착지 뒤 선택완료 동작을 보여 주는 시간
  const NEED = MODE === '2p' ? 2 : 1;                              // 다 골라야 하는 셰프 수
  let picks = [], timer = 0, busy = false;
  // (12/15) 조이콘으로 고를 차례: 0 = P1, 1 = P2, -1 = 막지 않음(누구나). 틀(joycon-input.js)이 이걸 보고 다른 사람 조이콘을 막는다
  // (12/16) 혼자 하기는 막지 않음: 혼자 하는 사람이 P2 조이콘을 들고 있으면 A가 안 먹던 문제. 둘이 대결하기만 P1 → P2 차례로
  window.rbPickTurn = () => MODE !== '2p' || picks.length >= NEED ? -1 : picks.length;

  const css = document.createElement('style');
  css.textContent = '#flowFade{position:fixed;inset:0;z-index:9;background:#fff6e5;opacity:0;pointer-events:none;transition:opacity .4s}#flowFade.on{opacity:1}';
  document.head.append(css);
  const fade = document.createElement('div'); fade.id = 'flowFade';
  addEventListener('DOMContentLoaded', () => document.body.append(fade));

  // 셰프 3D가 다 준비되면(화면 코드가 <html data-ready>를 붙임) 틀에 SCENE_READY
  if (window.rbBgm) rbBgm('select');                              // BGM: 인원 고르기에서 이어서(틀이 틀어 줌)
  const root = document.documentElement, sig = () => { if (window.rbReady) rbReady(); };
  if (root.hasAttribute('data-ready')) sig();
  else new MutationObserver((m, o) => { if (root.hasAttribute('data-ready')) { o.disconnect(); sig(); } }).observe(root, {attributes: true});

  addEventListener('chef:picks', e => {
    const before = picks.length;
    picks = (e.detail && e.detail.picks) || [];
    // 셰프를 고른 직후 잠깐 A 잠금(rb-config.js aLockMs): A를 두 번 눌러 '고르기→바로 취소'가 되거나 2P 칸까지 한 번에 넘어가지 않게
    if (picks.length > before) try { if (parent !== window && parent.rbScreen) parent.rbScreen(); } catch (err) {}
    if (picks.length !== NEED) { clearTimeout(timer); timer = 0; }   // 취소하면 기다리던 이동도 취소
  });
  // 1인용은 1명, 2인용은 P2까지 고르고 착지하면 START! 없이 바로 메뉴로
  addEventListener('chef:landed', e => {
    if (busy || picks.length !== NEED || e.detail.index !== picks[NEED - 1]) return;
    clearTimeout(timer); timer = setTimeout(() => { if (picks.length === NEED) done(picks); }, HOLD);
  });
  addEventListener('chef:start', e => { if (!busy) done((e.detail && e.detail.picks) || picks); });
  // 2인용: 둘 다 고른 뒤 Enter·Space·A → 바로 메뉴로. 화면 코드는 P2 셰프에 커서가 있을 때 이 키를 'P2 취소'로 받기 때문에
  // 화면 코드보다 먼저 키를 받아서(capture) 넘기고, 화면 코드에는 전달하지 않는다
  addEventListener('keydown', e => {
    if (MODE !== '2p' || picks.length !== 2 || e.repeat || !['Enter', ' ', 'a', 'A'].includes(e.key)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!busy) { clearTimeout(timer); done(picks); }
  }, true);

  // 2인용: P2는 P1이 고른 셰프를 고를 수 없다. P1이 고르면 커서가 남은 셰프로 옮겨 가고,
  // 좌우로 움직일 때 P1 셰프는 건너뛰며, 그 셰프에서 A를 눌러도 흔들리기만 한다(P1 취소 안 됨)
  if (MODE === '2p') {
    let cur = 0, moveT = 0;
    const taken = () => picks.length === 1 ? picks[0] : -1;
    const free = (from, dir) => { for (let i = from + dir; i >= 0 && i < ORDER.length; i += dir) if (i !== taken()) return i; return -1; };
    const go = i => dispatchEvent(new CustomEvent('chef:go', {detail: {index: i}}));
    addEventListener('chef:change', e => { cur = e.detail.index; });
    addEventListener('chef:picks', () => {
      clearTimeout(moveT);
      if (taken() >= 0 && cur === taken()) moveT = setTimeout(() => {   // P1 점프를 보여 준 뒤(화면 코드가 P2 칸으로 넘어가는 때와 맞춤)
        if (taken() < 0 || cur !== taken()) return;
        const i = free(cur, 1) >= 0 ? free(cur, 1) : free(cur, -1); if (i >= 0) go(i);
      }, 1100);
    });
    const blockPick = e => { if (taken() >= 0 && cur === taken()) { e.stopImmediatePropagation(); e.preventDefault && e.preventDefault(); dispatchEvent(new CustomEvent('chef:taken', {detail: {index: cur}})); return true; } };
    addEventListener('chef:toggle', blockPick);                    // 화면의 '선택' 버튼
    addEventListener('keydown', e => {
      if (taken() < 0 || e.repeat) return;
      if (['Enter', ' ', 'a', 'A'].includes(e.key)) { blockPick(e); return; }
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!dir) return;
      const i = free(cur, dir); e.stopImmediatePropagation(); e.preventDefault();
      if (i >= 0) go(i);
    }, true);
  }

  function done(list) {
    busy = true;
    const c = list.map(i => TO_GAME[ORDER[i]] || 'croc');
    const u = new URL('../menu.html', location.href);
    u.searchParams.set('mode', MODE); u.searchParams.set('c1', c[0]);
    if (MODE === '2p' && c[1]) u.searchParams.set('c2', c[1]);
    // 바깥 틀(index.html) 안이면: 칼질 전환(고른 셰프 얼굴) → 처음 한 번만 인트로 영상 → 메뉴. 틀이 없으면 바로 메뉴로
    if (window.rbInFrame) { rbGo(u.href, 'slash', {mode: MODE, c1: c[0], c2: MODE === '2p' ? c[1] || null : null, heads: c.slice(0, MODE === '2p' ? 2 : 1)}); return; }
    fade.classList.add('on'); setTimeout(() => location.assign(u.href), 420);
  }
  addEventListener('pageshow', e => { if (e.persisted) { fade.classList.remove('on'); busy = false; } });
})();
