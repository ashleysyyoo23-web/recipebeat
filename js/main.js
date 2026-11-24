'use strict';
/* ===== boot, operator setup overlay, status chips, debug jumps ===== */
const setupEl = $('setup');
function openSetup() { setupEl.style.display = 'flex'; renderDevs(); }
function closeSetup() { setupEl.style.display = 'none'; }
function renderDevs() {
  const list = $('devlist'); list.innerHTML = '';
  if (!P.hands.length) list.innerHTML = '<div class="dev"><i style="background:#bca392"></i>연결된 조이콘이 없어요<em>먼저 블루투스에 페어링한 뒤 "조이콘 찾기"</em></div>';
  P.hands.forEach(h => {
    const d = document.createElement('div'); d.className = 'dev';
    d.innerHTML = `<i style="background:${h.connected ? '#3CC79C' : '#e0604d'}"></i>${h.kind === 'sim' ? '키보드 가상 ' : 'Joy-Con '}${h.side === 'L' ? '(L) 왼손' : '(R) 오른손'}<em>${h.kind === 'sim' ? 'simulated' : '배터리 ' + (h.battery || 0) + '/4 · ' + (h.calibrated ? '보정됨' : '보정 전')}</em>`;
    list.appendChild(d);
  });
  $('btnStart').disabled = !P.hands.length;
  $('hidwarn').hidden = P.supported;
  $('btnFind').disabled = !P.supported;
}
$('btnFind').onclick = async () => {
  initAudio();
  const why = $('hidwhy'); why.hidden = true;
  const show = msg => { why.textContent = msg; why.hidden = false; toast(msg, 6000); };
  if (!P.supported) { show('이 브라우저는 WebHID를 지원하지 않아요. Chrome이나 Edge로 열어 주세요.'); return; }
  if (window.top !== window.self) { show('임베드(iframe) 안에서는 크롬이 조이콘 창을 막아요. 주소창에 localhost:8766 을 직접 열어 주세요.'); return; }
  try { const n = await P.request(); if (!n) show('선택된 조이콘이 없어요. 창에서 Joy-Con (L) / (R)을 고르고 [연결]을 눌러야 해요.'); }
  catch (e) {
    console.warn(e);
    show(e.name === 'SecurityError' || e.name === 'NotAllowedError'
      ? '크롬이 장치 접근을 막고 있어요 (' + e.name + '). 주소창 왼쪽 자물쇠 → 사이트 설정 → "HID 장치"를 "묻기"로 바꾸고 새로고침해 주세요. 보안 연결(https)이나 localhost 주소에서만 돼요.'
      : '조이콘 창을 열지 못했어요: ' + e.name + ' ' + (e.message || ''));
  }
  renderDevs();
};
$('btnSim').onclick = () => { initAudio(); P.enableSim(stage, toStage); renderDevs(); document.querySelector('#hintkeys'); };
$('btnStart').onclick = () => { initAudio(); closeSetup(); if (!Scene.cur) go('intro'); };
P.on('hand', () => { renderDevs(); updateStatus(); });
P.on('lost', () => { renderDevs(); updateStatus(); });
P.on('back', () => { renderDevs(); updateStatus(); });
addEventListener('keydown', e => { if (e.code === 'F2') { setupEl.style.display === 'none' ? openSetup() : closeSetup(); } });

/* any uncaught error is shown on screen (so test reports can quote it) */
const errBar = document.createElement('div'); errBar.id = 'errbar'; document.body.appendChild(errBar);
function showErr(msg) { errBar.style.display = 'block'; errBar.textContent = '오류: ' + msg; clearTimeout(showErr.t); showErr.t = setTimeout(() => { errBar.style.display = 'none'; }, 12000); }
{ const ce = console.error.bind(console); console.error = (...a) => { ce(...a); try { showErr(a.map(x => (x && x.message) || String(x)).join(' ')); } catch (e) { } }; }
addEventListener('error', e => showErr((e.message || 'error') + (e.filename ? '  @' + e.filename.split('/').pop() + ':' + e.lineno : '')));
addEventListener('unhandledrejection', e => showErr(String(e.reason && e.reason.message || e.reason)));

/* ---------- full reset ("초기화"): saved ranking, player/Joy-Con assignments, calibration, tutorial flag -> back to the title ---------- */
function fullReset() {
  try { Object.keys(localStorage).filter(k => k.startsWith('recipebeat')).forEach(k => localStorage.removeItem(k)); } catch (e) { }
  P.reset(); P.hands.forEach(h => { if (h.kind !== 'sim') h.calibrated = false; });
  SEEN.manual = false; G.chars = [0, 0]; G.mode = 1; G.sel = 2; G.menu = MENUS[2]; G.picked = new Set(); G.resetStats();
  try { musicStopQuiet(); } catch (e) { }
  closeSetup(); setDim(0); go('intro'); toast('초기화했어요. 처음부터 시작해요', 2600);
}
$('btnReset').onclick = () => { initAudio(); fullReset(); };
addEventListener('keydown', e => { if (e.code === 'F9') { e.preventDefault(); fullReset(); } });
/* Joy-Con shortcut: hold  − (left)  and  + (right)  together for 2 s */
(function () { let t0 = 0; setInterval(() => {
  const L = P.hands.find(h => h.kind !== 'sim' && h.side === 'L' && h.btn.minus), R = P.hands.find(h => h.kind !== 'sim' && h.side === 'R' && h.btn.plus);
  if (L && R) { if (!t0) t0 = performance.now(); else if (performance.now() - t0 > 2000) { t0 = 0; fullReset(); } } else t0 = 0;
}, 100); })();

/* ---------- live input monitor (F3): sticks, buttons, battery, calibration per hand — for Joy-Con testing ---------- */
const monEl = document.createElement('div'); monEl.id = 'mon'; monEl.hidden = true; document.body.appendChild(monEl);
addEventListener('keydown', e => { if (e.code === 'F4') { e.preventDefault(); document.body.classList.toggle('showkeys'); } });
/* manual override: F6 flips the gyro direction of the left Joy-Con, F7 of the right one (remembered) — for when the automatic axis fit cannot tell */
const flipKey = s => 'recipebeat-flip' + s;
function applyFlips() { P.hands.forEach(h => { if (h.kind === 'sim') return; let f = 1; try { f = localStorage.getItem(flipKey(h.side)) === '-1' ? -1 : 1; } catch (e) { } h.manualFlip = f; }); }
setInterval(applyFlips, 1500);
addEventListener('keydown', e => { const s = e.code === 'F6' ? 'L' : e.code === 'F7' ? 'R' : null; if (!s) return; e.preventDefault();
  let f = 1; try { f = localStorage.getItem(flipKey(s)) === '-1' ? 1 : -1; localStorage.setItem(flipKey(s), String(f)); } catch (er) { } applyFlips(); toast((s === 'L' ? '왼손' : '오른손') + ' 조이콘 방향 ' + (f === -1 ? '반대로 바꿈' : '원래대로'), 2000); });
addEventListener('keydown', e => { if (e.code === 'F3') { e.preventDefault(); monEl.hidden = !monEl.hidden; } });
setInterval(() => {
  if (monEl.hidden) return;
  const rows = P.hands.map(h => {
    const on = Object.keys(h.btn).filter(k => h.btn[k]).join(' ') || '-';
    return `<div class="mrow ${h.connected ? '' : 'bad'}"><b>${h.kind === 'sim' ? 'SIM ' : ''}${h.side}${h.player >= 0 ? ' P' + (h.player + 1) : ''}</b>`
      + `<span>stick ${h.stick.x.toFixed(2)}, ${h.stick.y.toFixed(2)}</span><span>btn ${on}</span>`
      + `<span>보고서 ${h.kind === 'sim' ? '-' : (h.reportCount || 0)} · 기타 ${h.otherReports || 0}${h.kind !== 'sim' && h.connected && performance.now() - (h.lastReport || 0) > 1500 ? ' · ⚠ 신호 끊김' : ''}</span><span>자이로 ${h.kind === 'sim' ? '-' : (h.gyroMapped ? '맵 ' + JSON.stringify(h.S.map(r => r.indexOf(1) >= 0 ? '+' + 'xyz'[r.indexOf(1)] : '-' + 'xyz'[r.indexOf(-1)]).join('')).replace(/"/g, '') + ' 신뢰 ' + Math.round((h.fitConf || 0) * 100) + '%' : '미확정(' + Math.round((h.fitConf || 0) * 100) + '%)') + (h.manualFlip === -1 ? ' · 수동반전' : '')}</span><span>칼질 기준 ${Math.round(h.swingThr || 250)}${h.swingTested ? ' (측정됨)' : ''} · 휘두름 ${h.swingCount || 0} · 아래 ${Math.round(-(h.peakPitch || 0))} / 위 ${Math.round(h.peakUp || 0)} dps</span><span>roll ${Math.round(h.roll || 0)}° · shake ${(h.shake || 0).toFixed(1)}</span><span>bat ${h.battery}/4 · ${h.calibrated ? '보정됨' : '보정 전'}</span></div>`;
  }).join('') || '<div class="mrow bad">연결된 조이콘 없음</div>';
  monEl.innerHTML = '<div class="mt">입력 모니터 (F3 닫기 · F9 초기화 · F2 설정 · F6/F7 왼/오 자이로 반전)</div>' + rows;
}, 100);

function updateStatus() {
  const s = $('status'); s.innerHTML = '';
  P.hands.forEach(h => {
    const c = document.createElement('span'); c.className = h.connected ? 'on' : 'off';
    c.textContent = `${h.kind === 'sim' ? 'SIM ' : ''}${h.side}${h.player >= 0 ? ' · P' + (h.player + 1) : ''}${h.connected ? '' : ' ✕'}`; s.appendChild(c);
  });
}
setInterval(updateStatus, 1000);
/* watchdog: a connected Joy-Con that stopped sending reports gets its init sequence re-sent */
setInterval(() => { P.hands.forEach(h => { if (h.kind !== 'sim' && h.connected && h.reinit && performance.now() - (h.lastReport || 0) > 2500) { h.lastReport = performance.now(); h.reinit(); } }); }, 2000);

// debug / kiosk helpers:  ?sim=1  ?go=chop&menu=0&mode=2
const q = new URLSearchParams(location.search);
(async function boot() {
  P.watch();
  const n = await P.openAuthorized().catch(() => 0);
  if (q.get('sim') === '1' || q.get('sim') === 'auto') { initAudio(); const sim = P.enableSim(stage, toStage); }
  renderDevs();
  requestAnimationFrame(frame);
  if (q.get('go')) {
    initAudio(); const sim = P.sim || P.enableSim(stage, toStage);
    const mode = +q.get('mode') || 1; G.mode = mode; G.sel = q.get('menu') != null ? +q.get('menu') : 2; G.menu = MENUS[G.sel];
    P.assign(sim.L, 0); P.assign(sim.R, 0); closeSetup();
    G.resetStats(); G.P.forEach(s => { s.chopMax = 20; s.chopPts = 17; s.insMax = 9; s.insPts = 7; s.devPts = 18; s.devLabel = 'PERFECT'; s.score = 52300; s.combo = 6; s.perfect = 61; s.maxCombo = 38; });
    go(q.get('go'));
  } else if (n > 0) { /* authorised Joy-Cons found: still need one click for audio */ }
  if (q.get('sim') === '1' && !q.get('go')) { closeSetup(); go('intro'); }
})();
