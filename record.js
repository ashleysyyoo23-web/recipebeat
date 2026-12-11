/* 플레이 기록을 구글 시트로 보낸다 (설정 방법: sheet/README.md)
   - 아래 SHEET_URL에 구글 Apps Script 웹 앱 주소를 붙여넣으면 켜진다. 비어 있으면 아무것도 보내지 않는다.
   - 보내기 전에 이 브라우저에 먼저 쌓아 두고(대기열), 보내기가 끝나면 지운다
     → 인터넷이 끊겨도 기록이 사라지지 않고, 다시 연결되면(1분마다·온라인 복귀 시) 자동으로 보낸다
   - rbRecord({항목: 값, …}) 로 한 줄을 보낸다. 기록ID·시간은 자동으로 붙는다. */
(() => {
  const SHEET_URL = 'https://script.google.com/macros/s/AKfycbwZYXBkt2V7pwcLShBvROvuf1ZNk8-6zOvT0i3YNpvJZCfx395dPRKlgFXnKPPjuAFK/exec';   // ← 여기에 웹 앱 주소(https://script.google.com/macros/s/…/exec)

  const KEY = 'rbRecQ';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const save = q => { try { localStorage.setItem(KEY, JSON.stringify(q.slice(-2000))); } catch (e) {} };
  const pad = n => String(n).padStart(2, '0');
  const now = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  let sending = false;

  async function flush() {
    if (!SHEET_URL || sending || !navigator.onLine) return;
    const q = load(); if (!q.length) return;
    sending = true;
    const batch = q.slice(0, 50);
    try {
      // 구글 Apps Script는 다른 사이트에서 보낸 요청의 답을 못 읽게 막혀 있어서(no-cors) 보내기만 한다.
      // 네트워크 오류가 나면 catch로 가고 대기열에 그대로 남는다. 같은 기록ID는 시트 쪽에서 두 번 쓰지 않는다.
      await fetch(SHEET_URL, {method: 'POST', mode: 'no-cors', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(batch)});
      const ids = new Set(batch.map(r => r['기록ID']));
      save(load().filter(r => !ids.has(r['기록ID'])));
    } catch (e) {}
    sending = false;
    if (load().length && batch.length === 50) setTimeout(flush, 500);
  }

  window.rbRecord = row => {
    const r = Object.assign({'기록ID': Date.now().toString(36) + Math.random().toString(36).slice(2, 7), '시간': now()}, row);
    const q = load(); q.push(r); save(q);
    flush();
    return r;
  };
  window.rbRecordFlush = flush;
  window.rbSheetUrl = SHEET_URL;      // 관리자 페이지(admin.html)가 같은 주소를 쓴다
  // 시트에 쌓인 기록 중 최고 점수(전시 전체 BEST). 받은 값은 이 브라우저에 기억해 두고, 인터넷이 안 되면 기억한 값을 쓴다
  const BEST_KEY = 'rbSheetBest';
  // 점수 만점이 9999로 바뀌기 전(옛 점수 방식) 기록은 BEST 비교에서 뺀다. 시트 쪽이 아직 예전 코드라 9999보다 큰 값을 주면 이 PC의 새 방식 최고점(rbBestNew)을 쓴다
  const MAX_SCORE = 9999, newBest = () => { try { return +localStorage.getItem('rbBestNew') || 0; } catch (e) { return 0; } };
  window.rbSheetBestCached = () => { let v = 0; try { v = +localStorage.getItem(BEST_KEY) || 0; } catch (e) {} return v > MAX_SCORE ? newBest() : v; };
  window.rbSheetBest = () => {
    if (!SHEET_URL) return Promise.resolve(null);
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 6000);
    return fetch(SHEET_URL + '?best=1&max=' + MAX_SCORE + '&game=' + encodeURIComponent('RECIPE BEAT'), {signal: ctl.signal})
      .then(r => r.json()).then(j => {
        clearTimeout(to);
        if (!j || typeof j.best !== 'number') return null;          // 시트 쪽 코드가 아직 예전 버전이면 null
        if (j.best > MAX_SCORE) j.best = newBest();
        // 관리자 페이지에서 BEST를 초기화했으면 이 PC에 기억한 최고점수도 지운다
        try { if (j.resetAt && j.resetAt !== localStorage.getItem('rbBestResetAt')) { localStorage.removeItem('rbBest'); localStorage.removeItem('rbBestNew'); localStorage.removeItem(BEST_KEY); localStorage.setItem('rbBestResetAt', j.resetAt); } } catch (e) {}
        try { localStorage.setItem(BEST_KEY, String(j.best)); } catch (e) {}   // DB 값 그대로(기록이 지워져 낮아져도 따라간다)
        return j.best;
      }).catch(() => { clearTimeout(to); return null; });
  };
  addEventListener('online', flush);
  setInterval(flush, 60000);
  setTimeout(flush, 1500);
})();
