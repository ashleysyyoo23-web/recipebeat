/* 캐릭터 선택 화면을 전체 흐름에 잇는다. 받은 화면 코드(viewer/select.min.js)는 그대로 두고,
   그 화면이 보내는 이벤트(chef:change · chef:selected)만 듣는다.
   ?mode=1p → 고르면 메뉴로. ?mode=2p → 1P가 고르면 같은 화면에서 2P가 다시 고르고 메뉴로. */
(() => {
  const q = new URLSearchParams(location.search);
  const MODE = q.get('mode') === '2p' ? '2p' : '1p';
  const ORDER = ['dino', 'chick', 'frog'];               // 화면 코드 안의 셰프 순서
  const TO_GAME = {dino: 'croc', frog: 'frog', chick: 'chick'};   // 게임 쪽 캐릭터 이름
  const HOLD = 1700;                                     // 폴짝 뛰고 선택완료 동작을 보여 주는 시간
  const picks = [];
  let step = 0, curKey = 'dino', timer = 0, busy = false;

  const css = document.createElement('style');
  css.textContent = `
  #flowTag{position:fixed;left:50%;top:max(14px,calc(50vh - 50vw*1080/1920 + 14px));z-index:7;transform:translateX(-50%);pointer-events:none;
    display:flex;align-items:center;gap:12px;padding:8px 26px 8px 10px;background:#1c2152;border:4px solid #030405;border-radius:999px;box-shadow:0 6px 0 #030405;
    font:400 clamp(16px,1.6vw,30px)/1 'Black Han Sans',sans-serif;color:#fff;white-space:nowrap;transition:transform .3s cubic-bezier(.2,1.5,.4,1)}
  #flowTag b{font:400 1.15em/1 'Luckiest Guy',sans-serif;padding:.25em .55em .12em;border-radius:999px;background:#ff0f63;letter-spacing:.04em}
  #flowTag.p2 b{background:#2f8cff}
  #flowTag.bump{animation:flowBump .45s cubic-bezier(.2,1.6,.4,1)}
  @keyframes flowBump{from{transform:translateX(-50%) scale(1.35)}}
  #flowFade{position:fixed;inset:0;z-index:9;background:#fff6e5;opacity:0;pointer-events:none;transition:opacity .4s}#flowFade.on{opacity:1}`;
  document.head.append(css);
  const tag = document.createElement('div'); tag.id = 'flowTag'; tag.setAttribute('role', 'status'); tag.setAttribute('aria-live', 'polite');
  const fade = document.createElement('div'); fade.id = 'flowFade';
  const label = () => {
    tag.className = step ? 'p2 bump' : 'bump';
    tag.innerHTML = MODE === '2p' ? `<b>${step ? '2P' : '1P'}</b>${step ? '2P 셰프를 골라 주세요' : '1P 셰프를 골라 주세요'}` : '<b>1P</b>셰프를 골라 주세요';
  };
  addEventListener('DOMContentLoaded', () => { document.body.append(tag, fade); label(); });
  // 셰프 3D가 다 준비되면(화면 코드가 <html data-ready>를 붙임) 틀에 SCENE_READY
  const root = document.documentElement, sig = () => { if (window.rbReady) rbReady(); };
  if (root.hasAttribute('data-ready')) sig();
  else new MutationObserver((m, o) => { if (root.hasAttribute('data-ready')) { o.disconnect(); setTimeout(sig, 120); } }).observe(root, {attributes: true});

  addEventListener('chef:change', e => { curKey = e.detail.key || ORDER[e.detail.index] || curKey; });
  addEventListener('chef:selected', e => {
    clearTimeout(timer); timer = 0;
    if (busy || e.detail.index < 0) return;               // 선택 취소 → 기다리던 것도 취소
    const key = curKey || ORDER[e.detail.index];
    timer = setTimeout(() => done(key), HOLD);
  });

  function done(key) {
    picks[step] = TO_GAME[key] || 'croc';
    if (MODE === '2p' && step === 0) {
      step = 1; busy = true;
      dispatchEvent(new CustomEvent('chef:toggle'));     // 1P 선택 표시를 풀고 2P 차례로
      busy = false; label();
      return;
    }
    busy = true;
    const u = new URL('../menu.html', location.href);
    u.searchParams.set('mode', MODE); u.searchParams.set('c1', picks[0]);
    if (MODE === '2p') u.searchParams.set('c2', picks[1]);
    // 바깥 틀(index.html) 안이면: 칼질 전환(고른 셰프 얼굴) → 처음 한 번만 인트로 영상 → 메뉴. 틀이 없으면 바로 메뉴로
    if (window.rbInFrame) { rbGo(u.href, 'slash', {intro: true, mode: MODE, c1: picks[0], c2: picks[1] || null, heads: picks.slice(0, MODE === '2p' ? 2 : 1)}); return; }
    fade.classList.add('on'); setTimeout(() => location.assign(u.href), 420);
  }
  addEventListener('pageshow', e => { if (e.persisted) { fade.classList.remove('on'); busy = false; } });
})();
