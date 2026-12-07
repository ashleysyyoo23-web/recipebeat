/**
 * RECIPE BEAT 플레이 기록 → 구글 시트
 * 구글 시트 > 확장 프로그램 > Apps Script 에 이 코드를 통째로 붙여넣고 "웹 앱"으로 배포한다.
 * (설정 방법: sheet/README.md)
 *
 * - 게임이 판이 끝날 때마다 기록 한 줄(JSON)을 POST로 보낸다 → '기록' 시트에 한 줄 추가
 * - 처음 보는 항목 이름이 오면 열을 자동으로 늘린다(다른 팀 게임도 같은 시트에 보낼 수 있게)
 * - 같은 기록ID가 다시 오면(인터넷이 끊겼다 다시 보낸 경우) 두 번 쓰지 않는다
 */
const SHEET_NAME = '기록';

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    const rows = Array.isArray(data) ? data : [data];
    const sh = getSheet_();
    for (const r of rows) writeRow_(sh, r);
    return out_({ok: true, n: rows.length});
  } catch (err) {
    return out_({ok: false, error: String(err)});
  } finally {
    lock.releaseLock();
  }
}

// 브라우저로 웹 앱 주소를 열면 연결 확인용 메시지가 보인다
// 주소 뒤에 ?best=1 을 붙이면 지금까지 기록 중 최고 점수를 돌려준다(게임 결과 화면의 BEST SCORE용)
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.best) return out_({ok: true, best: bestScore_(p.game || 'RECIPE BEAT')});
  return out_({ok: true, msg: 'RECIPE BEAT 기록 서버 연결됨'});
}

// '게임' 칸이 같은 기록들의 'P1 점수'·'P2 점수'(이름이 '점수'로 끝나는 칸) 중 가장 큰 값
function bestScore_(game) {
  const sh = getSheet_();
  if (sh.getLastRow() < 2) return 0;
  const v = sh.getDataRange().getValues(), head = v[0], gi = head.indexOf('게임');
  const cols = head.map((k, i) => (/ 점수$/.test(String(k)) ? i : -1)).filter(i => i >= 0);
  let best = 0;
  for (let r = 1; r < v.length; r++) {
    if (gi >= 0 && String(v[r][gi]) !== game) continue;
    for (const c of cols) best = Math.max(best, Number(v[r][c]) || 0);
  }
  return best;
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['기록ID', '받은 시간']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 2).setFontWeight('bold');
  }
  return sh;
}

function writeRow_(sh, r) {
  const id = String(r['기록ID'] || '');
  if (id && sh.getLastRow() > 1) {
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (const v of ids) if (String(v[0]) === id) return;          // 이미 있는 기록
  }
  let head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  for (const k of Object.keys(r)) {
    if (head.indexOf(k) === -1) {                                   // 새 항목 → 열 추가
      sh.getRange(1, head.length + 1).setValue(k).setFontWeight('bold');
      head.push(k);
    }
  }
  r['받은 시간'] = new Date();
  sh.appendRow(head.map(k => (r[k] === undefined || r[k] === null ? '' : r[k])));
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
