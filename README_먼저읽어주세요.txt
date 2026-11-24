Recipe Beat · 손맛을 잇다 (Joy-Con 버전)
=========================================
실행: 게임실행_Mac.command (Windows: 게임실행_Windows.bat) 더블클릭 → Chrome/Edge에서 http://localhost:8765
  (WebHID는 localhost 또는 https 에서만 동작해요. file:// 로 열면 조이콘이 안 잡혀요)

조이콘 연결
 1) 블루투스 설정에서 Joy-Con (L)/(R) 페어링 (레일의 SYNC 버튼 길게)
 2) 첫 화면의 [조이콘 찾기] → 두 개 선택 → [게임 시작]  (권한은 한 번만, 이후 자동 연결)
 3) 게임 안에서: 연결 화면(ZL/ZR) → 방향 맞추기(오른쪽·위쪽·정면 3번 ZL/ZR) → 자이로 보정 완료
 - 키보드 체험: [키보드로 체험]  방향키/Enter/Esc, F·J 칼질, D·K = ZL·ZR, N 노크, P 양손 당기기, 마우스 포인터, Q/E 손목
 - F2 = 설정 창 다시 열기

구성
 js/joycon.js   WebHID + 자이로(Madgwick) + 포인터 + 제스처 (tools/test_joycon.js 로 오프라인 검증: node tools/test_joycon.js)
 js/audio.js    이전 게임의 합성 사운드 엔진 + 새 효과음
 js/scenes_*.js 화면별 로직     css/game.css  UI
 tools/prep_assets.py  tools/mock/ 의 UI 목업 56장에서 배경·스프라이트 추출 (assets/ 에 결과물)
 디버그: ?sim=1&go=chop&menu=2&fast=1  (장면 바로가기)
