/* 화면 전환 도우미: 모든 화면이 이 파일을 불러 쓴다.
   - rbGo(url, style, opts): 바깥 틀(index.html)의 전환 관리자에게 다음 화면으로 넘겨 달라고 한다(틀이 없으면 그냥 이동)
   - rbReady(onShown): 이 화면의 모델·텍스처·소리가 준비되고 첫 장면을 그렸다고 알린다(SCENE_READY).
     전환 막이 완전히 걷히면 onShown이 불린다(SCENE_SHOWN). 틀이 없으면 바로 불린다.
   - rbBusy(): 전환 중이면 true(입력 잠금용) */
(() => {
  const P = (() => { try { return parent !== window && parent.RB ? parent.RB : null; } catch (e) { return null; } })();
  let shownCb = null, sent = false;
  addEventListener('message', e => {
    if (e.source !== parent || !e.data || e.data.type !== 'SCENE_SHOWN') return;
    const cb = shownCb; shownCb = null; if (cb) cb();
  });
  window.rbInFrame = !!P;
  window.rbGo = (url, style, opts) => {
    if (P) { try { if (P.go(String(url), style || 'fade', opts || {})) return true; } catch (e) {} }
    location.assign(url); return true;
  };
  window.rbReady = onShown => {
    shownCb = onShown || null;
    if (sent) return; sent = true;
    // 첫 프레임이 실제로 화면에 나간 뒤에 알린다(두 번의 그리기 차례)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (P) parent.postMessage({type: 'SCENE_READY', page: location.pathname.split('/').pop()}, '*');
      else { const cb = shownCb; shownCb = null; if (cb) cb(); }
    }));
  };
  // 소리: 틀(index.html)이 BGM과 공용 효과음(sfx/z)을 맡는다. 틀 없이 이 화면만 열었을 때는 효과음만 간단히 낸다
  window.rbBgm = (name, vol) => { try { if (P && P.bgm) P.bgm(name, vol); } catch (e) {} };
  const solo = {};
  window.rbSfx = (n, vol = .6, rate = 1, at = 0, o = {}) => {
    try { if (P && P.sfx) return P.sfx(n, vol, rate, at, o); } catch (e) {}
    try {
      if (o.solo && solo[o.solo]) solo[o.solo].pause();
      const a = new Audio('sfx/z/' + n + '.mp3'); a.volume = Math.min(1, vol); a.playbackRate = rate;
      setTimeout(() => a.play().catch(() => {}), at * 1000); if (o.solo) solo[o.solo] = a;
    } catch (e) {}
  };
  window.rbSfxLoad = names => { try { if (P && P.sfxLoad) P.sfxLoad(names); } catch (e) {} };
  window.rbBusy = () => { try { return !!(P && P.busy); } catch (e) { return false; } };
  // 틀이 기억하는 선택 상태(인원·셰프·메뉴·영상 본 적 있는지). 값을 주면 저장, 안 주면 읽기
  window.rbState = function (k, v) {
    try { if (!P) return v; if (arguments.length > 1) P.state[k] = v; return P.state[k]; } catch (e) { return v; }
  };
})();
