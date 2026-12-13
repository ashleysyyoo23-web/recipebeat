// 서빙 무빙(5초): 탑뷰 → 아이레벨로 카메라가 내려오고, 4초에 클로슈가 확 열리며 요리가 드러난다.
//
// 결과 화면 GLB(models/Result_Table.glb) 구성
// - 'Top view • baked window light' 변형: Cycles로 구운 탑뷰 이미지(Shot)를 TEXCOORD_1로 투영한 unlit 재질
//   → 위에서 볼 때만 맞는 색이라, 카메라가 기울기 시작하면 실시간(PBR) 재질로 부드럽게 넘긴다.
// - 'PBR • relightable' 변형: 실시간 조명용 재질(아이레벨 구간)
// 두 변형을 한 셰이더 안에서 bakeMix(1=구운 색, 0=실시간)로 섞어서 재질이 툭 바뀌는 순간이 없게 했다.
//
// 아이레벨 배경: backdrops/eye_level_wall.webp(분홍 줄무늬 벽 + 원목 수납장)를 식탁 뒤 벽 위치에 세운 판에 붙인다.
// 위에서 볼 때는 판이 화면과 수직이라 보이지 않는다.
//
// URL: ?dish=stew|pork|fish  ?t=2.5(그 시각에 멈춤)  ?ui=0(메뉴 숨김)  ?cloth=0(식탁보 보정 끔)
import * as T from 'three';
import '../hdr-clamp.js';
import {makeLoader} from './world.js';
import {makeWorldEnv} from './environment.js';
import {dishes} from './dish-preview.js';
import {makeBurntSmoke, SMOKE} from './burnt-smoke.js';
import {makeCelebration} from './celebrate.js';

const query = new URLSearchParams(location.search);
const dishKey = Object.hasOwn(dishes, query.get('dish')) ? query.get('dish') : 'pork';
// 익힘 단계: 요리 3가지 × 덜 익음/알맞게/탐 = 9가지. 모델은 사진 생성 → 3D 변환으로 만든 models/gen/<요리>_<단계>.glb
// (파일이 없거나 ?hq=0 이면 예전 모델)
const COOK = {raw: ['덜 익음', 'Raw'], good: ['알맞게', 'Good'], burnt: ['탐', 'Burnt']};
const cookKey = Object.hasOwn(COOK, query.get('cook')) ? query.get('cook') : 'good';
const GEN_NAME = {stew: 'Doenjang_Jjigae', pork: 'Jeyuk_Bokkeum', fish: 'Grilled_Mackerel'};
const genModel = query.get('hq') === '0' ? null : `gen/${GEN_NAME[dishKey]}_${COOK[cookKey][1]}`;
// 게임에서 넘어온 경우(?from=game): 선택 UI를 숨기고, 끝나면 점수·등급과 '처음으로' 안내를 띄운다.
// 2인 대결(?cook2=…): 화면을 좌우로 나눠 왼쪽은 1P 요리, 오른쪽은 2P 요리를 같은 무빙으로 서빙한다.
const cook2Key = Object.hasOwn(COOK, query.get('cook2')) ? query.get('cook2') : null;
const DUO = !!cook2Key;
const FROM_GAME = query.get('from') === 'game';
const genModel2 = DUO && query.get('hq') !== '0' ? `gen/${GEN_NAME[dishKey]}_${COOK[cook2Key][1]}` : null;
const freezeAt = query.has('t') ? +query.get('t') : null;
const status = document.querySelector('output');
const nav = document.querySelector('nav');
if (query.get('ui') === '0' || FROM_GAME) nav.style.display = 'none';
if (DUO) document.body.classList.add('duo');

// ── 타임라인(초) ───────────────────────────────────────────
const TL = {
  holdTop: .5,      // 탑뷰 정지
  moveEnd: 3.4,     // 아이레벨 도착
  pop: 4.0,         // 뚜껑 팝
  popDur: .32,      // 뚜껑이 화면 밖으로 빠지는 시간(짧을수록 '확')
  end: 5.0,
};
// ── 도착 구도(= 마지막 정지 구도) ─────────────────────────────
// 탑뷰에서 한 번만 내려와 이 각도에서 멈춘다(다시 올라가지 않음). 접시가 화면 아래쪽 여백을 두고 앉는다.
const EYE = {
  elevation: 20,                // 도(수평 기준). 0이면 완전히 수평, 클수록 위에서 내려다봄 — 음식 윗면·옆면이 함께 보이는 각도
  fov: 34,
  frameHalf: .21,               // 화면 세로 절반 높이(m) — 작을수록 가까이
  target: [0, .1, -.08],        // 바라보는 점(접시보다 살짝 뒤 → 접시 아래로 여백)
  pushIn: .95,                  // 도착 후 끝까지 같은 각도로 천천히 다가가는 비율
};
// ── 내려갈 때 '두구두구' 흔들림 ───────────────────────────────
const DRUM = {
  amp: .036,                    // 흔들림 크기(화면 세로 절반 대비 비율)
  rate: 13,                     // 초당 타격 수
  decay: 7,                     // 한 번 친 뒤 잦아드는 속도
};
// ── 뚜껑 열릴 때 빛 뿜기 ─────────────────────────────────────
const BURST = {
  life: .85,                    // 빛이 퍼졌다 사라지는 시간(초)
  size: 2.6,                    // 최대 크기(접시 지름 배수)
  strength: .65,                // 밝기
  sparks: 80,                   // 튀어나오는 반짝이 수
  flash: .5,                     // 접시에서 터지는 순간 조명 세기
};
// ── 덮개(클로슈) 실시간 재질: 탑뷰 구운 모습(위에서 떨어지는 하이라이트 + 어두운 테두리)에 맞춘 매끈한 금속 ──
const CLOCHE = {
  roughness: .32,               // 낮을수록 거울처럼 또렷하게 비침(원래 1 = 무광 새틴)
  envIntensity: 1.0,            // 방 반사 세기
  topLight: 2.2,                  // 천장 위 넓은 조명 밝기 → 돔 위쪽의 하이라이트
};
// ── 음식 색감(음식 재질에만) ───────────────────────────────────
const FOOD_LOOK = {gain: 1.18, gamma: .88, saturation: 1.18, glow: .1};
// 요리별 보정: 뚝배기는 입구가 높아 속이 가려지므로 조금 더 위에서 보고, 국물은 더 진하고 윤기 있게
const DISH_TUNE = {
  stew: {elevation: 27, look: {gain: 1.12, saturation: 1.5}, roughness: .5, scale: .7},   // 뚝배기는 접시 지름에 맞추면 너무 커 보인다
  fish: {look: {gain: 1.25}, roughness: .7, scale: 1.12},   // 긴 타원 접시라 둥근 자리 지름에 맞추면 작아 보인다
  pork: {roughness: .45, scale: 1.12},                      // 고추장 양념 윤기, 고등어와 같은 타원 접시
};
{ const tune = DISH_TUNE[dishKey] ?? {}; if (tune.elevation) EYE.elevation = tune.elevation; Object.assign(FOOD_LOOK, tune.look); }
// ── 음식 조명 ─────────────────────────────────────────────
const FINAL = {
  keyLight: 3.5,                // 음식 옆에서 낮게 비추는 키 라이트 세기(0이면 끔) — 음식 재질에만 더해져 식탁보는 밝아지지 않는다
  foodFill: .55,                // 음식 재질의 환경광(채움빛) 세기 — 낮을수록 그림자가 진해져 덩어리감이 산다
};
// 위를 향한 면(식탁보·바닥·식탁 윗면)은 카메라가 내려온 뒤에도 탑뷰 구운 그림 유지 → 화풍이 끝까지 이어진다
// 처음부터 끝까지 실시간으로만 그린다(구운 탑뷰 그림을 쓰려면 ?baked=1)
const USE_BAKE = query.get('baked') === '1';
const BAKE_HOLD = {on: USE_BAKE && query.get('hold') !== '0', edge: .025, up: [.82, .96]};
// 식탁보 보정(구운 색 구간에만 적용)
const CLOTH = {on: query.get('cloth') !== '0', gain: .92, gamma: 1.15, saturation: 1.1};
// 배경 그림: 분홍 줄무늬 벽 + 수납장 윗판(꽃병·항아리·접시). 그림 아래 끝(수납장 문 윗부분)을 bottom 높이에 띄우고,
// 그 아래는 그림 맨 아래 줄을 세로로 늘려 수납장 몸통(나뭇결)과 벽을 바닥까지 채운다 → 살짝 내려다봐도 바닥과 자연스럽게 만난다.
// 그림 좌우 바깥은 오른쪽 벽지 한 줄무늬 주기(1646~1776px)를 이어 붙인다.
const BACKDROP = {z: -.86, width: 1.5, aspect: 2000 / 648, bottom: .13, color: 0xf6c6b0, px: 2000, tileFrom: 1646, tilePeriod: 130};

function link(label, params, current, row) {
  const a = document.createElement('a');
  const url = new URL(location.href);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.delete('t');
  a.href = url.href; a.textContent = label;
  if (current) a.setAttribute('aria-current', 'true');
  row.append(a);
}
// 선택 UI: 윗줄은 메뉴, 그 밑 줄은 익힘 정도
const row = name => { const r = document.createElement('div'); r.className = 'row'; r.setAttribute('aria-label', name); nav.append(r); return r; };
const menuRow = row('메뉴'), cookRow = row('익힘 정도');
for (const [k, d] of Object.entries(dishes)) link(d[0], {dish: k}, k === dishKey, menuRow);
for (const [k, [label]] of Object.entries(COOK)) link(label, {cook: k}, k === cookKey, cookRow);
menuRow.append(document.createElement('hr'));
const playBtn = document.createElement('button'); playBtn.textContent = '무빙 재생'; menuRow.append(playBtn);

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = x => x * x * (3 - 2 * x);
const easeInOut = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const easeOutExpo = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
const range = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;

function variantMaterialIndex(json, prim, vi) {
  return prim.extensions?.KHR_materials_variants?.mappings?.find(m => m.variants.includes(vi))?.material;
}

// ── 게임에서 왔을 때: 끝나면 Figma 결과 화면(등급 배지 → 완성 배너)을 띄운다 ──
const josa = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '이' : '가'; };
const COOK_LINE = {
  good: n => `맛있는 ${n}${josa(n)} 완성됐어요!`,
  raw: n => `${n}${josa(n)} 덜 익었어요…`,
  burnt: n => `${n}${josa(n)} 까맣게 탔어요!`,
};
let resultShown = false;
// 셰프: 게임 이름(croc·frog·chick) → 셰프 선택 화면의 그림·이름
const CHEF = {
  croc: {sp: 'dino', name: '붐붐', size: 1, a: 484 / 430}, frog: {sp: 'frog', name: '멜롬이', size: .95, a: 268 / 416}, chick: {sp: 'chick', name: '탭탭', size: .78, a: 431 / 340},
};
let spriteMeta = null;
const spriteJson = () => spriteMeta || (spriteMeta = fetch('select/sprites/sprites.json').then(r => r.json()).catch(() => null));
// 셰프 기뻐하는 동작(선택 화면의 pick 시트)을 한 번 재생하고 마지막 장면에서 멈춘다
async function playPick(el, sp) {
  const meta = await spriteJson(); const m = meta && meta[sp] && meta[sp].pick; if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const per = m.cols * m.rowsUsed[0];
  const pages = await Promise.all(m.pages.map(src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = 'select/sprites/' + src; })));
  if (pages.some(p => !p)) return;
  const box = el.getBoundingClientRect(), H = el.offsetHeight, k = H / m.pxHeight;   // 발 기준 같은 키로 맞춘다
  const fr = document.createElement('div'); fr.className = 'pick';
  Object.assign(fr.style, {width: m.cellW * k + 'px', height: m.cellH * k + 'px', left: (el.offsetWidth / 2 - m.footX * k) + 'px', top: (H - m.footY * k) + 'px'});
  el.append(fr); el.classList.add('picking');
  const t0 = performance.now();
  const step = now => {
    const f = Math.min(m.frames - 1, Math.max(0, Math.floor((now - t0) / 1000 * m.fps))), pg = Math.floor(f / per), i = f % per;
    fr.style.backgroundImage = `url(${pages[pg].src})`;
    fr.style.backgroundSize = `${m.cols * m.cellW * k}px auto`;
    fr.style.backgroundPosition = `${-(i % m.cols) * m.cellW * k}px ${-Math.floor(i / m.cols) * m.cellH * k}px`;
    if (f < m.frames - 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// 숫자가 0부터 차오르게
function countUp(el, to, delay, dur, fmt) {
  const t0 = performance.now() + delay * 1000;
  const tick = now => { const k = Math.min(1, Math.max(0, (now - t0) / (dur * 1000))), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
/* ── 소리(받은 효과음): 다가가는 동안 두구두구 → 뚜껑 '팡!' + 환호(탄 요리는 아쉬운 소리) → 셰프 목소리(성공·실패)
      → 등급 카드: 점수 차오르는 소리, 판정 수 '틱' 소리. 배경은 메뉴 곡을 작게(틀이 틀어 줌) ── */
const SND = (...a) => { if (window.rbSfx) rbSfx(...a); };
if (window.rbBgm) rbBgm('menu', .16);
if (window.rbSfxLoad) rbSfxLoad(['drumroll', 'cheer', 'ok4', 'ok5', 'ok6', 'pick', 'pick2', 'score1', 'score2', 'tick1', 'tick2', 'tick3', 'tick4', 'miss']);
const chefOf = n => query.get('ch' + n) || query.get(n ? 'c2' : 'c1') || null;
const cookOf = n => n ? cook2Key : cookKey;
const SERVE_CUES = [
  {t: TL.pop - 3, f: () => SND('drumroll', .42)},
  {t: TL.pop - .05, f: () => {
    SND('pick', .7); SND('ok6', .55, 1, .05);
    const anyGood = [cookKey, cook2Key].includes('good'), allBurnt = [cookKey].concat(DUO ? [cook2Key] : []).every(c => c === 'burnt');
    if (anyGood) SND('cheer', .55, 1, .1); else if (allBurnt) SND('miss', .55, .8, .1);
    // 셰프 목소리: 알맞게 익었으면 '클리어', 덜 익거나 탔으면 '실패'. 2인이면 2P가 조금 뒤에
    [0].concat(DUO ? [1] : []).forEach((n, i) => {
      const ch = chefOf(n ? '2' : ''); if (!ch || !FROM_GAME) return;
      const ok = cookOf(n) === 'good', v = (ok ? '_clear' : '_fail') + (Math.random() < .5 ? '' : '2');
      SND('vo/' + ch + v, .95, 1, .55 + i * .7);
    });
  }},
];
const serveCues = t => { for (const c of SERVE_CUES) { if (t < c.t) c.done = false; else if (!c.done) { c.done = true; if (t - c.t < .25) c.f(); } } };
let resultAt = 0;   // 결과 화면이 뜬 시각(1인: 이때부터 카메라 구도를 옮긴다)
function showResult() {
  resultAt = performance.now();
  if (resultShown) return; resultShown = true;
  const box = document.getElementById('result');
  const name = dishes[dishKey][0];
  const tn = +query.get('tn') || 0;
  const num = (k, n) => query.has(k + n) ? +query.get(k + n) : null;
  const scores = [+query.get('score') || 0, +query.get('score2') || 0];
  const win = !DUO ? 0 : scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 1 : 2;
  const side = (cook, n, who) => {
    const sc = +query.get('score' + n) || 0, rank = (query.get('rank' + n) || 'C').toUpperCase();
    // 등급별 카드·띠지 색 (Figma: S 노랑 · A 분홍 · B 하늘 · C 보라)
    const g = {S: 's', A: 'a', B: 'b', C: 'c'}[rank], suf = g && g !== 's' ? '_' + g : '';
    const badge = g ? `<img src="ui/figma/rank_badge_${g}.svg" alt="">`
      : `<img src="ui/figma/rank_badge_frame.svg" alt=""><b>${rank.replace(/[^A-Z]/g, '')}</b>`;
    const chef = CHEF[query.get('ch' + n) || (n ? query.get('c2') : query.get('c1'))] || null;
    const acc = num('acc', n), pf = num('pf', n), gd = num('gd', n), ms = num('ms', n), mc = num('mc', n);
    // 기록 카드 (Figma '이걸로' 205:70 · 220:4346): 정확도 · 판정 수 · (1인만) MAX COMBO
    const judge = pf == null ? '' : `<ul class="jg">
        <li class="pf"><i class="lg">PERFECT</i><b class="lg" data-n="${pf}">0</b></li><li class="gd"><i class="lg">GOOD</i><b class="lg" data-n="${gd}">0</b></li><li class="ms"><i class="lg">MISS</i><b class="lg" data-n="${ms}">0</b></li></ul>`;
    const accRow = acc == null ? '' : `<p class="al bhs">정확도</p><b class="av lg" data-acc="${acc}">0%</b><div class="bar"><i style="--acc:${Math.min(100, acc)}%"></i></div>`;
    const comboRow = mc == null || DUO ? '' : `<i class="ln"></i><p class="cl lg">MAX COMBO</p><p class="cv lg"><b data-n="${mc}">0</b>${tn ? `<small>/ ${tn}</small>` : ''}</p>`;
    // 고른 셰프가 카드 옆에 선다(발 기준, 선택 화면과 같은 키 비율)
    const mate = chef ? `<div class="mate" style="--s:${chef.size};--a:${chef.a.toFixed(4)}"><div class="body"><img src="select/sprites/${chef.sp}_idle.webp" alt="${chef.name}"></div></div>` : '';
    const stats = `<div class="rc"><i class="pl"></i>${accRow}${judge}${comboRow}</div>${mate}`;
    const tag = DUO ? `<div class="score"><img class="bg" src="ui/figma/score_tag.svg" alt=""><p class="lg">${who}<b class="bhs">${chef ? chef.name : ''}</b></p><img class="note" src="ui/figma/score_note.svg" alt=""></div>` : '';
    const winTag = !DUO ? '' : win === -1 ? '<p class="win draw lg">DRAW</p>' : win === (n ? 2 : 1) ? '<p class="win lg">WIN!</p>' : '';
    const wl = !DUO || win === -1 ? '' : win === (n ? 2 : 1) ? ' winner' : ' loser';
    return `<div class="side g-${g || 'x'} r-${cook}${wl}" data-sp="${chef ? chef.sp : ''}"><div class="vig"></div><div class="r1080">${tag}
      <div class="hero"><div class="banner"><img class="bg" src="ui/figma/result_banner${suf}.svg" alt=""><img class="note" src="ui/figma/result_banner_note${suf}.svg" alt=""><p class="bhs">${[...COOK_LINE[cook](name)].map((ch, i) => `<span style="animation-delay:${(.5 + i * .035).toFixed(3)}s">${ch}</span>`).join('')}</p></div>
      <div class="badge" role="img" aria-label="등급 ${rank}">${badge}</div>${winTag}</div>${stats}</div></div>`;
  };
  box.innerHTML = DUO ? side(cookKey, '', '1P') + side(cook2Key, '2', '2P') : side(cookKey, '', '');
  // 서빙 화면은 요리와 등급만 보여 주고 자동으로 넘어간다(R 다시 하기 없음)
  box.insertAdjacentHTML('beforeend', '<div class="cta bhs"></div>');
  box.hidden = false; document.body.classList.add('result');
  const fit = () => {
    for (const el of box.querySelectorAll('.side')) {
      el.style.setProperty('--k', Math.min(el.clientWidth / (DUO ? 960 : 1920), el.clientHeight / 1080));
      const p = el.querySelector('.banner p'); p.style.fontSize = '';
      const fs = DUO ? 36 : 51.546, max = DUO ? 470 : 700;   // 2인은 띠지가 작다
      const w = p.offsetWidth; if (w > max) p.style.fontSize = fs * max / w + 'px';   // 긴 문장은 배너 안에 들어가게 줄인다
    }
  };
  addEventListener('resize', fit); document.fonts.ready.then(fit); fit();
  // 숫자 차오르기: 점수 → 정확도 → 판정 수 → 콤보
  SND('ok5', .5, 1, .5);   // 등급 도장
  if (box.querySelector('[data-score]')) SND('score1', .4, 1, 1.15);
  if (box.querySelector('.jg b')) [0, 1, 2].forEach(i => SND('tick' + (i + 1), .5, 1, 1.6 + i * .12));
  if (box.querySelector('.cv b')) SND('tick4', .55, 1, 1.95);
  box.querySelectorAll('[data-score]').forEach(el => countUp(el, +el.dataset.score, 1.15, 1.1, v => Math.round(v).toLocaleString()));
  box.querySelectorAll('[data-acc]').forEach(el => countUp(el, +el.dataset.acc, 1.45, .9, v => v.toFixed(1) + '%'));
  box.querySelectorAll('.jg b').forEach((el, i) => countUp(el, +el.dataset.n, 1.6 + (i % 3) * .12, .6, v => Math.round(v)));
  box.querySelectorAll('.cv b').forEach(el => countUp(el, +el.dataset.n, 1.95, .6, v => Math.round(v)));
  // 성공(S·A)이면 셰프가 폴짝 뛰며 기뻐한다
  box.querySelectorAll('.side.r-good').forEach(el => { const b = el.querySelector('.mate .body'); if (b && el.dataset.sp) setTimeout(() => playPick(b, el.dataset.sp), 900); });
  // 다음 화면(전광판 결과)으로 넘어가기
  let leaving = false;
  const go = (u, style) => { if (leaving || (window.rbBusy && rbBusy())) return; leaving = true; if (window.rbGo) rbGo(u, style, {}); else location.assign(u); };
  // 다음 → 전광판 결과 화면(result.html)에 같은 결과를 넘긴다
  const back = () => { const u = new URL('result.html', location.href); u.search = location.search; go(u.href, 'cut'); };
  // 결과 연출(숫자 차오르기·버튼 등장 ≈2.7초)이 다 끝나고 2초 뒤 자동으로 전광판 결과 화면으로
  setTimeout(back, 4700);
}

/* ── 결과 화면 v2 (Figma '결과화면 UI' 275:453) ─────────────────────────────
   별 3개(회색) → 성적만큼 하나씩 '띵' 채워짐 → 별이 빙글 돌며 가운데로 모여 알파벳 등급(S·A·B·C)으로 바뀜.
   별이 뜨는 순간 접시 둘레로 푸른 빛줄기가 확 퍼지고, 왼쪽에는 고른 셰프가 기뻐하거나(S·A) 시무룩해한다(B·C).
   별 개수: S 3개 · A 2개 · B 1개 · C 0개 */
const V2 = query.get('ui2p') !== 'old';   // 1인·2인 모두 새 화면 (?ui2p=old 로 예전 2인 화면)
const STARS_OF = {S: 3, A: 2, B: 1, C: 0};
/* 셰프 반응 영상(누끼 딴 투명 webm, 1440 정사각 원본 기준): 등급 카드가 뜰 때 왼쪽 아래에서 재생(소리 포함).
   h = 캐릭터 키(원본 px), fy = 발바닥 y, cx = 몸 가운데 x. 화면에서 키 H(px)로 맞추고 발을 바닥선에, 몸 가운데를 X에 둔다 */
const CLIP = {croc: 'boomboom', frog: 'melom', chick: 'taptap'};
const CLIP_H = {boomboom: 520, melom: 560, taptap: 480}, CLIP_X = 300;
const CLIP_M = {
  boomboom_happy: {h: 1192, fy: 1357, cx: 740}, boomboom_sad: {h: 1087, fy: 1328, cx: 717},
  melom_happy: {h: 1141, fy: 1315, cx: 721}, melom_sad: {h: 1320, fy: 1368, cx: 720},
  taptap_happy: {h: 1222, fy: 1382, cx: 760}, taptap_sad: {h: 1238, fy: 1350, cx: 708},
};
function clipHtml(clip, happy, name) {
  const key = clip + (happy ? '_happy' : '_sad'), m = CLIP_M[key], k = CLIP_H[clip] / m.h, W = 1440 * k;
  // .mate2 는 (24, 1066) 에 붙어 있다 → 영상 왼쪽 위 = (몸 가운데 X - cx·k - 24, -발 y·k)
  return `<div class="mate2 vid ${happy ? 'happy' : 'sad'}"><video class="mv" src="ui/result_chef/${key}.webm" preload="auto" playsinline aria-label="${name}"
    style="width:${W.toFixed(1)}px;height:${W.toFixed(1)}px;left:${(CLIP_X - m.cx * k - 24).toFixed(1)}px;top:${(-m.fy * k).toFixed(1)}px"></video></div>`;
}
function showResultV2() {
  resultAt = performance.now();
  if (resultShown) return; resultShown = true;
  const box = document.getElementById('result');
  document.body.classList.add('nr');
  const scores = [+query.get('score') || 0, +query.get('score2') || 0];
  const win = !DUO ? 0 : scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 1 : 2;
  const R = 'ui/figma/res2/';
  const side = (cook, n, who) => {
    const rank = ((query.get('rank' + n) || 'C').toUpperCase().replace(/[^SABC]/g, '') || 'C')[0];
    const stars = STARS_OF[rank];
    const chef = CHEF[chefOf(n)] || null;
    // 기뻐함/슬퍼함: 1인은 등급(S·A 기쁨, B·C 슬픔), 2인은 이긴 쪽 기쁨·진 쪽 슬픔(비기면 등급대로)
    const me = n ? 2 : 1, happy = DUO && win !== -1 ? win === me : rank === 'S' || rank === 'A';
    const clip = chef && CLIP[chefOf(n)];
    const star = (k, on, off, flip) => `<div class="st st${k}${flip ? ' fl' : ''}" data-on="${k < stars ? 1 : 0}"><img class="off" src="${R + off}" alt=""><img class="on" src="${R + on}" alt=""><i class="pop"></i></div>`;
    const mate = clip ? clipHtml(clip, happy, chef.name)
      : chef ? `<div class="mate2 ${happy ? 'happy' : 'sad'}" style="--s:${chef.size};--a:${chef.a.toFixed(4)}"><div class="body"><img src="select/sprites/${chef.sp}_idle.webp" alt="${chef.name}"></div>${happy ? '' : '<div class="gloom"><i></i><i></i><i></i></div>'}</div>` : '';
    const label = DUO ? `${who}<b class="bhs">${chef ? chef.name : ''}</b>` : 'Score';
    const winTag = !DUO ? '' : win === -1 ? '<p class="win2 draw lg">DRAW</p>' : win === (n ? 2 : 1) ? '<p class="win2 lg">WIN!</p>' : '';
    const wl = !DUO || win === -1 ? '' : win === (n ? 2 : 1) ? ' winner' : ' loser';
    return `<div class="side r-${cook}${wl} rk${rank}" data-sp="${chef ? chef.sp : ''}" data-stars="${stars}"><div class="r1080">
      <div class="rays"><div class="glow"></div><img class="fan" src="${R}rays_${rank.toLowerCase()}.svg" alt=""><div class="cr"><img src="${R}ray_center_${rank.toLowerCase()}.svg" alt=""></div></div>
      ${mate}
      <div class="score"><img class="bg" src="ui/figma/score_tag.svg" alt=""><p class="lg">${label}<b class="lg sc" data-score="${+query.get('score' + n) || 0}">0</b></p><img class="note" src="ui/figma/score_note.svg" alt=""></div>
      <div class="stars">${star(0, 'star_side.webp', 'star_side_off.webp')}${star(1, 'star_c.webp', 'star_c_off.webp')}${star(2, 'star_side.webp', 'star_side_off.webp', 1)}
        <i class="whirl"></i><div class="rank rk-${rank.toLowerCase()}" role="img" aria-label="등급 ${rank}"><img src="${R}rank_${rank.toLowerCase()}.svg" alt=""></div></div>
      ${winTag}</div></div>`;
  };
  box.innerHTML = DUO ? side(cookKey, '', '1P') + side(cook2Key, '2', '2P') : side(cookKey, '', '');
  // 서빙 화면은 요리와 등급만 보여 주고 자동으로 넘어간다(R 다시 하기 없음)
  box.insertAdjacentHTML('beforeend', '<div class="cta bhs"></div>');
  // 빛줄기만 음식 아래층으로: 화면 순서 = 공간(캔버스) → 빛줄기(#rayLayer) → 음식만 다시 그린 캔버스 → 별·점수·셰프(#result)
  const rl = document.getElementById('rayLayer') || document.body.appendChild(Object.assign(document.createElement('div'), {id: 'rayLayer'}));
  rl.innerHTML = '';
  for (const s of box.querySelectorAll('.side')) {
    const sh = document.createElement('div'), r = document.createElement('div');
    sh.className = s.className; r.className = 'r1080'; r.appendChild(s.querySelector('.rays')); sh.appendChild(r); rl.appendChild(sh);
  }
  document.body.classList.add('foodtop');
  box.hidden = false; document.body.classList.add('result');
  const fit = () => { for (const el of [...box.querySelectorAll('.side'), ...rl.querySelectorAll('.side')]) el.style.setProperty('--k', Math.min(el.clientWidth / (DUO ? 960 : 1920), el.clientHeight / 1080)); };
  addEventListener('resize', fit); fit();

  // ── 타임라인(초, 뚜껑이 열린 순간부터) ──
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T0 = .35, FILL = 1.0, STEP = .42;          // 별 등장 · 첫 별 채움 · 별 사이 간격
  const most = Math.max(...[...box.querySelectorAll('.side')].map(s => +s.dataset.stars));
  const SPIN = FILL + most * STEP + .6;               // 별이 돌기 시작
  const RANK = SPIN + .62;                          // 등급 등장
  const at = (sec, f) => setTimeout(f, (reduce ? 0 : sec) * 1000);
  const sides = [...box.querySelectorAll('.side')];
  at(T0, () => { [...sides, ...rl.querySelectorAll('.side')].forEach(s => s.classList.add('go')); });
  at(T0, () => sides.forEach(s => s.querySelectorAll('.sc').forEach(el => countUp(el, +el.dataset.score, 0, 1.1, v => Math.round(v).toLocaleString()))));
  for (let k = 0; k < 3; k++) at(FILL + k * STEP, () => {
    let any = false;
    sides.forEach(s => { const st = s.querySelector('.st' + k); if (st && st.dataset.on === '1') { st.classList.add('lit'); any = true; } });
    if (any) SND('ok4', .55, 1 + k * .12);          // 띵 · 띵 · 띵 (점점 높게)
  });
  at(SPIN, () => { sides.forEach(s => s.classList.add('spin')); SND('pick2', .5); });
  at(RANK, () => {
    sides.forEach(s => s.classList.add('ranked'));
    SND('ok6', .6); SND('score2', .35, 1, .05);
    const anyHappy = sides.some(s => s.querySelector('.mate2.happy'));
    sides.forEach(s => { const b = s.querySelector('.mate2.happy .body'); if (b && s.dataset.sp) playPick(b, s.dataset.sp); });
    // 셰프 반응 영상 재생(소리 포함). 소리 자동재생이 막히면 소리 없이라도 재생
    sides.forEach(s => { const v = s.querySelector('.mate2.vid .mv'); if (!v) return; v.currentTime = 0; v.volume = 1; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); });
    if (!anyHappy && sides.some(s => s.querySelector('.mate2.sad'))) SND('miss', .35, .85, .1);
  });
  // 다음 화면(전광판 결과)으로 넘어가기
  let leaving = false;
  const go = (u, style) => { if (leaving || (window.rbBusy && rbBusy())) return; leaving = true; if (window.rbGo) rbGo(u, style, {}); else location.assign(u); };
  const back = () => { const u = new URL('result.html', location.href); u.search = location.search; go(u.href, 'cut'); };
  box.querySelector('.cta').style.animationDelay = (reduce ? 0 : RANK + .5) + 's';
  // 등급이 뜨고 셰프가 반응한 뒤 3초 있다가 전광판 결과 화면으로
  if (query.get('stay') !== '1') at(RANK + 3.2, back);
}

async function run() {
  const renderer = new T.WebGLRenderer({canvas: document.querySelector('canvas'), antialias: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  // 실시간 조명 쪽만 톤 매핑을 받는다(구운 색은 톤 매핑 뒤에 섞어서 원본 그대로 유지)
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = .72;   // 실시간 구간 밝기를 구운 색에 맞춤
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(BACKDROP.color);
  scene.environment = makeWorldEnv(renderer);
  scene.environmentIntensity = .4;

  const loader = makeLoader();
  const loadFood = g => (g ? loader.loadAsync('./models/' + g + '.json') : Promise.reject()).catch(() => loader.loadAsync('./models/' + dishes[dishKey][1] + '.glb'));
  const [gltf, {scene: food}, wallTex, food2] = await Promise.all([
    loader.loadAsync('./models/Result_Table.json'),
    loadFood(genModel),
    new T.TextureLoader().loadAsync('./backdrops/eye_level_wall.webp'),
    DUO ? loadFood(genModel2).then(g => g.scene) : null
  ]);
  const room = gltf.scene; scene.add(room);
  const {parser} = gltf, json = parser.json;
  const variants = json.extensions.KHR_materials_variants.variants;
  const viBaked = variants.findIndex(v => v.name === 'Top view • baked window light');
  const viPbr = variants.findIndex(v => v.name === 'PBR • relightable');

  const key = n => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = n => { let hit; room.traverse(o => { if (!hit && key(o.name) === key(n)) hit = o; }); if (!hit) throw new Error('노드 없음: ' + n); return hit; };
  const cloth = byName('Fitted round cloth • softened folded hem');
  const clothMeshes = new Set(); cloth.traverse(o => o.isMesh && clothMeshes.add(o));

  // ── 구운 색 ↔ 실시간 재질 섞기 ────────────────────────────────
  const bakeMix = {value: 1};
  let bakeMap = null;
  const blended = new Map();   // key: pbr 재질 index + cloth 여부
  const jobs = [];
  room.traverse(o => {
    if (!o.isMesh) return;
    const a = parser.associations.get(o); if (!a || a.meshes === undefined) return;
    const prim = json.meshes[a.meshes].primitives[a.primitives ?? 0];
    const pi = variantMaterialIndex(json, prim, viPbr), bi = variantMaterialIndex(json, prim, viBaked);
    if (pi === undefined) return;
    if (!bakeMap && bi !== undefined) jobs.push(parser.getDependency('material', bi).then(m => { bakeMap = m.map; }));
    o.geometry.setAttribute('bakeUv', o.geometry.getAttribute('uv1'));
    const isCloth = clothMeshes.has(o), k = pi + (isCloth ? ':cloth' : '');
    if (!blended.has(k)) blended.set(k, parser.getDependency('material', pi).then(src => {
      const m = src.clone();
      // 실시간 바닥 타일이 구운 색보다 밝은 라임색으로 떠서(측정: 188,214,108 vs 157,176,94) 선형 배율로 맞춘다
      if (/^(Olive|Grout)/.test(src.name)) m.color.multiply(new T.Color(.67, .65, .74));
      // 위를 향한 무광 면(식탁보·타일·줄눈·식탁): 구운 빛은 보는 방향과 무관하므로 탑뷰 그림을 카메라가 내려온 뒤에도 그대로 쓴다
      const hold = BAKE_HOLD.on && /^(Gingham|Olive|Grout|Table)/.test(src.name);
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, {bakeMap: {value: bakeMap}, bakeMix, clothGain: {value: CLOTH.gain}, clothGamma: {value: CLOTH.gamma}, clothSat: {value: CLOTH.saturation}});
        sh.vertexShader = 'attribute vec2 bakeUv;\nvarying vec2 vBakeUv;\nvarying vec3 vBakeN;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakeUv = bakeUv;')
          .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvBakeN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = 'uniform sampler2D bakeMap; uniform float bakeMix, clothGain, clothGamma, clothSat;\nvarying vec2 vBakeUv;\nvarying vec3 vBakeN;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>
          float bakeK = bakeMix;
          ${hold ? `{ vec2 e = min(vBakeUv, 1. - vBakeUv);                                   // 탑뷰 화면 밖이면 실시간으로
            bakeK = max(bakeK, smoothstep(0., ${BAKE_HOLD.edge.toFixed(3)}, min(e.x, e.y)) * smoothstep(${BAKE_HOLD.up[0].toFixed(3)}, ${BAKE_HOLD.up[1].toFixed(3)}, normalize(vBakeN).y)); }` : ''}
          if (bakeK > 0.) {
            vec3 baked = texture2D(bakeMap, vBakeUv).rgb;   // sRGB 텍스처 → 선형으로 읽힘
            ${isCloth && CLOTH.on ? `baked = pow(max(baked, 0.), vec3(clothGamma)) * clothGain;
            float bl = dot(baked, vec3(.2126, .7152, .0722)); baked = max(mix(vec3(bl), baked, clothSat), 0.);` : ''}
            gl_FragColor.rgb = mix(gl_FragColor.rgb, baked, bakeK);
          }`);
      };
      m.customProgramCacheKey = () => 'bake-blend-' + (isCloth && CLOTH.on ? 'cloth' : 'base') + (hold ? '-hold' : '');
      return m;
    }));
    jobs.push(blended.get(k).then(m => { o.material = m; }));
    o.castShadow = o.receiveShadow = true;
  });
  await Promise.all(jobs);
  room.updateMatrixWorld(true);

  // ── 덮개 반사용 '방' 환경맵: 사방이 분홍 줄무늬 벽, 앞쪽엔 수납장, 위엔 넓고 밝은 조명, 아래는 식탁보·바닥색 ──
  // 내려오는 동안 돔에 방이 서서히 비쳐 들어오고, 탑뷰에선 위 조명이 돔 가운데 하이라이트가 돼 구운 모습과 이어진다.
  {
    const envScene = new T.Scene();
    const sky = new T.Mesh(new T.SphereGeometry(6, 48, 24), new T.ShaderMaterial({side: T.BackSide, toneMapped: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; void main(){
        vec3 floorC = vec3(.55, .55, .36), wallC = vec3(.95, .62, .55), ceilC = vec3(1., .93, .86);
        vec3 c = d.y < 0. ? mix(wallC * .8, floorC, smoothstep(0., .45, -d.y)) : mix(wallC, ceilC, smoothstep(.25, .8, d.y));
        gl_FragColor = vec4(c, 1.); }`}));
    envScene.add(sky);
    wallTex.colorSpace = T.SRGBColorSpace;
    const wallH = 2.4, wallW = wallH * BACKDROP.aspect;
    for (const [rotY, z] of [[0, -3], [Math.PI, 3]]) {   // 앞(수납장)과 뒤(카메라 쪽)에 같은 벽 그림
      const w = new T.Mesh(new T.PlaneGeometry(wallW, wallH), new T.MeshBasicMaterial({map: wallTex, toneMapped: false}));
      w.rotation.y = rotY; w.position.set(0, .2, z); envScene.add(w);
    }
    const top = new T.Mesh(new T.PlaneGeometry(3.2, 2.2), new T.MeshBasicMaterial({color: new T.Color(1, .96, .9).multiplyScalar(CLOCHE.topLight), side: T.DoubleSide, toneMapped: false}));
    top.rotation.x = Math.PI / 2; top.position.set(-.4, 3.6, -.3); envScene.add(top);
    const pmrem = new T.PMREMGenerator(renderer);
    const roomEnv = pmrem.fromScene(envScene, .015).texture; pmrem.dispose();
    const lidRoot = byName('Cloche • lift whole lid'), done = new Set();
    lidRoot.traverse(o => {
      if (!o.isMesh || done.has(o.material)) return; done.add(o.material);
      const m = o.material;
      m.envMap = roomEnv; m.envMapIntensity = CLOCHE.envIntensity;
      m.roughnessMap = null; m.roughness = Math.min(m.roughness, CLOCHE.roughness);
      m.needsUpdate = true;
    });
  }

  // GLB 조명: 그림자 카메라를 장면 전체(약 2.4m)에 맞춘다. 광원이 원점에 있으니 near를 음수로.
  room.traverse(o => {
    if (o.isDirectionalLight) {
      o.castShadow = true; o.shadow.mapSize.setScalar(2048); o.shadow.bias = -.0004; o.shadow.normalBias = .0015; o.shadow.radius = 3;
      Object.assign(o.shadow.camera, {left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: -4, far: 4}); o.shadow.camera.updateProjectionMatrix();
    }
  });

  // ── 아이레벨 배경 판 ───────────────────────────────────────
  wallTex.colorSpace = T.SRGBColorSpace; wallTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bw = BACKDROP.width, bh = bw / BACKDROP.aspect;
  const wall = new T.Mesh(new T.PlaneGeometry(bw, bh), new T.MeshBasicMaterial({map: wallTex, toneMapped: false}));
  wall.position.set(0, BACKDROP.bottom + bh / 2, BACKDROP.z);
  scene.add(wall);
  // 그림 좌우·위로 벽지를 연장: 줄무늬 위상을 그림과 맞춰 한 주기를 반복하고, 세로는 그림 위끝 색을 그대로 늘린다(세로 줄무늬라 자연스럽다)
  const wallBottom = wall.position.y - bh / 2;
  const wallBack = new T.Mesh(new T.PlaneGeometry(8, 4), new T.ShaderMaterial({
    toneMapped: false,
    uniforms: {map: {value: wallTex}, left: {value: -bw / 2}, width: {value: bw}, bottom: {value: wallBottom}, height: {value: bh},
      px: {value: BACKDROP.px}, from: {value: BACKDROP.tileFrom}, period: {value: BACKDROP.tilePeriod}},
    vertexShader: 'varying vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position, 1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform float left, width, bottom, height, px, from, period; varying vec3 wp;
      void main(){
        float x = (wp.x - left) / width * px;                 // 그림 픽셀 좌표(바깥이면 음수 또는 px 초과)
        // 그림 가로 범위 안(그림 아래쪽)은 같은 세로줄을 늘리고, 바깥은 벽지 한 주기를 반복
        float u = (x >= 0. && x <= px) ? x / px : (from + mod(x - from, period)) / px;
        float v = clamp((wp.y - bottom) / height, .012, .995);   // 맨 아래 몇 줄(문 틈 그림자)은 피해서 늘린다
        gl_FragColor = vec4(texture2D(map, vec2(u, v)).rgb, 1.);
        #include <colorspace_fragment>
      }`
  }));
  wallBack.position.set(0, 1.5, BACKDROP.z - .005); scene.add(wallBack);
  // 왼쪽 창가 수납장·창틀: 탑뷰에선 화면 왼쪽 끝에 걸리지만 아이레벨에선 배경을 가린다 → 화면 밖으로 나가는 순간 숨긴다
  const leftWall = [];
  room.traverse(o => { if (o.isMesh && !/tile|grout/i.test(o.name)) { const b = new T.Box3().setFromObject(o); if (b.max.x < -.45) leftWall.push({o, b}); } });
  // 화면에서 거의 빠지는 구간(카메라가 기울며 왼쪽으로 밀려나는 때)에 서서히 투명해진다.
  // 투명해져도 그림자는 계속 드리우므로 바닥의 창틀 그림자는 끝까지 자연스럽게 남는다.
  const LEFT_FADE = [1.55, 2.3];
  leftWall.forEach(w => { const m = w.o.material.clone(); m.transparent = true; w.o.material = m; });
  let leftWallAlpha = -1;
  const fadeLeftWall = t => {
    const a = 1 - smooth(range(t, ...LEFT_FADE));
    if (a === leftWallAlpha) return; leftWallAlpha = a;
    leftWall.forEach(({o}) => { o.material.opacity = a; o.material.depthWrite = a > .99; o.material.colorWrite = a > 0; });
  };

  // ── 접시·뚜껑·요리 ─────────────────────────────────────────
  const lid = byName('Cloche • lift whole lid');
  const platter = byName('Serving platter • porcelain underside');
  const platterBox = new T.Box3().setFromObject(platter), platterC = platterBox.getCenter(new T.Vector3());
  const platterSpan = Math.max(platterBox.max.x - platterBox.min.x, platterBox.max.z - platterBox.min.z);
  // 음식 키 라이트: 왼쪽 옆에서 낮게 비춘다 → 건더기마다 왼쪽은 밝고 오른쪽엔 그림자가 진다
  // (실제 조명을 쓰면 식탁보까지 밝아져 음식 주변이 날아간다 → 음식 재질 셰이더에만 방향광 한 줄을 더한다)
  const foodKeyWorld = new T.Vector3(-.42, .26, -.08).normalize();
  const foodKey = {dir: {value: new T.Vector3()}, col: {value: new T.Color()}};
  const foodKeyBase = new T.Color(0xfff0dc);
  // 요리 한 접시 만들기(2인 대결이면 두 번): 접시 자리에 맞춰 크기·방향을 잡고, 탄 요리면 검은 연기를 붙인다
  function buildDish(food, cook) {
    // 생성 모델마다 접시 방향이 달라서, 긴 접시(고등어·제육)는 긴 쪽이 화면 가로로 오게 눕힌다(사진처럼 등껍질이 보이고 곁들임이 뒤로 살짝 보이게 비스듬히)
    if (dishKey !== 'stew') { const s = new T.Box3().setFromObject(food).getSize(new T.Vector3());
      if (s.z > s.x * 1.15) { food.rotation.y = -Math.PI / 2 - .45; food.updateMatrixWorld(true); } }
    const fb = new T.Box3().setFromObject(food), fc = fb.getCenter(new T.Vector3()), fs = fb.getSize(new T.Vector3());
    food.position.set(-fc.x, -fb.min.y, -fc.z);
    food.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (!/porcelain/i.test(o.material.name)) o.material.envMapIntensity = FINAL.foodFill; } });
    const dish = new T.Group(); dish.add(food);
    const dishScale = platterSpan * 1.02 / Math.max(fs.x, fs.z) * (DISH_TUNE[dishKey]?.scale ?? 1);
    dish.scale.setScalar(dishScale);
    dish.position.set(platterC.x, platterBox.min.y, platterC.z);
    dish.visible = false; scene.add(dish);
    // 탄 요리: 뚜껑이 열리면 시커먼 연기(빛 뿜기는 거의 끈다 — 축하가 아니라 '망했다'의 순간)
    let smoke = null, glowMul = {strength: 1, flash: 1, sparks: 1};
    if (cook === 'burnt') {
      const db = new T.Box3().setFromObject(dish), ds = db.getSize(new T.Vector3()), dc = db.getCenter(new T.Vector3());
      smoke = makeBurntSmoke({scene, renderer, origin: new T.Vector3(dc.x, db.max.y - ds.y * .04, dc.z), radius: Math.max(ds.x, ds.z) * .5 * .7});
      glowMul = {strength: .18, flash: 0, sparks: 0};
    }
    food.traverse(o => {
      if (!o.isMesh || /porcelain/i.test(o.material.name)) return;
      const m = o.material;
      if (DISH_TUNE[dishKey]?.roughness !== undefined) m.roughness = DISH_TUNE[dishKey].roughness;   // 거칠기 맵에 곱해짐 → 낮을수록 윤기
      m.onBeforeCompile = sh => {
        sh.uniforms.foodKeyDir = foodKey.dir; sh.uniforms.foodKeyCol = foodKey.col;
        sh.fragmentShader = 'uniform vec3 foodKeyDir, foodKeyCol;\n' + sh.fragmentShader
          // 생성 모델 텍스처는 사진보다 어둡고 탁하게 구워져 나온다 → 음식 색만 살짝 밝고 선명하게, 약한 자체광으로 사진 같은 색을 유지
          .replace('#include <map_fragment>', `#include <map_fragment>
            { vec3 c = pow(max(diffuseColor.rgb, 0.), vec3(${FOOD_LOOK.gamma.toFixed(3)})) * ${FOOD_LOOK.gain.toFixed(3)};
              float l = dot(c, vec3(.2126, .7152, .0722)); diffuseColor.rgb = max(mix(vec3(l), c, ${FOOD_LOOK.saturation.toFixed(3)}), 0.); }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${FOOD_LOOK.glow.toFixed(3)};`)
          .replace('#include <lights_fragment_end>',
          '#include <lights_fragment_end>\nreflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * foodKeyCol * max(dot(normal, foodKeyDir), 0.);');
      };
      m.customProgramCacheKey = () => 'food-key';
      m.needsUpdate = true;
    });
    return {dish, dishScale, smoke, glowMul, cook};
  }
  const sides = [buildDish(food, cookKey)];
  if (DUO) sides.push(buildDish(food2, cook2Key));
  let glowMul = sides[0].glowMul;   // 지금 그리는 쪽의 빛 뿜기 세기

  // ── 빛 뿜기: 방사형 광선 + 중심 광채 + 반짝이 + 순간 조명 ──────────
  const glowTex = (() => {   // 부드러운 원형 광채
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,255,245,1)'); r.addColorStop(.18, 'rgba(255,240,200,.85)'); r.addColorStop(.45, 'rgba(255,205,140,.3)'); r.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  })();
  const rayTex = (() => {    // 굵기가 제각각인 광선 다발
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.translate(256, 256); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2 + Math.sin(i * 7.1) * .08, w = .025 + .045 * (.5 + .5 * Math.sin(i * 3.7)), len = 170 + 80 * (.5 + .5 * Math.sin(i * 5.3));
      const gr = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      gr.addColorStop(0, 'rgba(255,246,215,0)'); gr.addColorStop(.32, 'rgba(255,246,215,.9)'); gr.addColorStop(.6, 'rgba(255,215,150,.35)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, len, a - w, a + w); g.closePath(); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; return tex;
  })();
  const fxMat = map => new T.SpriteMaterial({map, blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0});
  const burstC = new T.Vector3(platterC.x, platterBox.min.y + .05, platterC.z);
  const rays = new T.Sprite(fxMat(rayTex)), glow = new T.Sprite(fxMat(glowTex));
  rays.position.copy(burstC); glow.position.copy(burstC); rays.renderOrder = glow.renderOrder = 10;
  const sparkSeeds = Array.from({length: BURST.sparks}, (_, i) => {
    const a = i * 2.399963, up = .35 + .65 * ((Math.sin(i * 91.7) + 1) / 2);   // 위쪽 반구로 고르게
    return {dir: new T.Vector3(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)), speed: .35 + .45 * ((Math.sin(i * 43.3) + 1) / 2), delay: .04 * ((Math.sin(i * 17.9) + 1) / 2)};
  });
  const sparkGeo = new T.BufferGeometry(); sparkGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(BURST.sparks * 3), 3));
  const sparks = new T.Points(sparkGeo, new T.PointsMaterial({map: glowTex, size: .022, sizeAttenuation: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, color: 0xfff1cc, opacity: 0}));
  sparks.frustumCulled = false; sparks.renderOrder = 11;
  const flash = new T.PointLight(0xffd9a0, 0, .45, 2); flash.position.copy(burstC).y += .06;
  const fx = new T.Group(); fx.add(rays, glow, sparks, flash); fx.visible = false; scene.add(fx);
  function burst(t) {
    const age = t - TL.pop, k = age / BURST.life;
    fx.visible = age >= 0 && k < 1;
    if (!fx.visible) { flash.intensity = 0; return; }
    const inn = Math.min(1, age / .06), out = (1 - k) * (1 - k);         // 순식간에 켜지고 천천히 사라짐
    const grow = 1 - Math.pow(1 - k, 3);                                  // 처음에 확 퍼지고 점점 느리게
    rays.scale.setScalar(platterSpan * (.5 + BURST.size * grow));
    rays.material.rotation = .15 + age * .5;
    rays.material.opacity = BURST.strength * glowMul.strength * inn * out;
    glow.scale.setScalar(platterSpan * (.6 + 1.0 * grow));
    glow.material.opacity = .3 * BURST.strength * glowMul.strength * inn * Math.pow(1 - k, 2.2);
    const pos = sparkGeo.attributes.position;
    sparkSeeds.forEach(({dir, speed, delay}, i) => {
      const a = Math.max(0, age - delay), dist = speed * (1 - Math.exp(-a * 4)) * .5;
      pos.setXYZ(i, burstC.x + dir.x * dist, burstC.y + dir.y * dist - .35 * a * a, burstC.z + dir.z * dist);
    });
    pos.needsUpdate = true;
    sparks.material.opacity = glowMul.sparks * inn * out;
    flash.intensity = BURST.flash * glowMul.flash * inn * Math.pow(1 - k, 2);
  }
  // ── 음식만 맨 위에: 같은 카메라로 음식(레이어 1)만 투명 캔버스에 한 번 더 그린다 → 빛줄기(HTML)가 음식 아래로 ──
  const FOOD_LAYER = 1;
  const topCv = document.createElement('canvas'); topCv.className = 'foodtop'; document.body.appendChild(topCv);
  const top = new T.WebGLRenderer({canvas: topCv, alpha: true, antialias: true, powerPreference: 'high-performance'});
  top.setPixelRatio(renderer.getPixelRatio()); top.outputColorSpace = renderer.outputColorSpace;
  top.toneMapping = renderer.toneMapping; top.toneMappingExposure = renderer.toneMappingExposure;
  top.shadowMap.enabled = true; top.shadowMap.type = T.PCFSoftShadowMap; top.setClearColor(0, 0);
  const topEnv = makeWorldEnv(top);   // 환경광 텍스처는 렌더러마다 따로 만들어야 한다
  for (const sd of sides) sd.dish.traverse(o => o.layers.enable(FOOD_LAYER));
  for (const sd of sides) if (sd.smoke) sd.smoke.batch.traverse(o => o.layers.enable(FOOD_LAYER));   // 탄 요리 연기도 음식과 같이 위층에
  const topReady = () => { scene.traverse(o => { if (o.isLight) { o.layers.enable(FOOD_LAYER); if (o.shadow) o.shadow.camera.layers.enableAll(); } }); };
  let topLit = false;
  const topOn = t => t >= TL.pop && document.body.classList.contains('foodtop');
  function drawTop(t, W, H, smokeOn) {
    const on = topOn(t);
    topCv.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    if (!topLit) { topLit = true; topReady(); }
    const bg = scene.background, env = scene.environment, fxOn = fx.visible;
    const smokeSet = f => sides.forEach((o, j) => { if (o.smoke) o.smoke.batch.visible = smokeOn[j] && f(j); });
    if (!DUO) { smokeSet(() => true); if (sides[0].smoke) sides[0].smoke.prepass(camera, null, top); }
    scene.background = null; scene.environment = topEnv; fx.visible = false; camera.layers.set(FOOD_LAYER);
    if (!DUO) top.render(scene, camera);
    else {
      top.setScissorTest(true);
      const vis = sides.map(o => o.dish.visible);
      sides.forEach((sd, i) => {
        sides.forEach((o, j) => { o.dish.visible = vis[j] && i === j; });
        smokeSet(j => i === j);
        if (sd.smoke) { camera.layers.set(0); scene.background = bg; sd.smoke.prepass(camera, [i * W / 2, 0, W / 2, H], top); scene.background = null; camera.layers.set(FOOD_LAYER); }
        top.setViewport(i * W / 2, 0, W / 2, H); top.setScissor(i * W / 2, 0, W / 2, H);
        top.clear(); top.render(scene, camera);
      });
      top.setScissorTest(false); top.setViewport(0, 0, W, H);
      sides.forEach((o, j) => { o.dish.visible = vis[j]; });
    }
    camera.layers.set(0); scene.background = bg; scene.environment = env; fx.visible = fxOn; smokeSet(() => true);
  }

  const lidRest = lid.position.clone(), lidRestRot = lid.rotation.clone();
  const lidWorld = lid.getWorldPosition(new T.Vector3());
  const toLocal = v => lid.parent.worldToLocal(v.clone());
  const lidUp = toLocal(lidWorld.clone().add(new T.Vector3(.04, .42, -.12)));   // 위·뒤로 튀어 화면 밖으로

  // ── 카메라: 원근 카메라 하나로 '정사영 탑뷰 → 아이레벨'을 잇는다 ───────────
  // 시작은 화각 1.5°에 아주 멀리서(사실상 정사영), 끝은 화각 34°. 화면 속 피사체 크기는 frameHalf로 유지(돌리 줌).
  const glbCam = gltf.cameras[0];
  const baseX = glbCam.right, baseY = glbCam.top;
  const camera = new T.PerspectiveCamera(1.5, 1, .1, 100);
  const topTarget = new T.Vector3(glbCam.getWorldPosition(new T.Vector3()).x, platterBox.min.y, 0);
  const eyeTarget = new T.Vector3(...EYE.target);
  let aspect = 16 / 9;
  const topHalf = () => aspect >= baseX / baseY ? baseY : baseX / aspect;   // 탑뷰 원본 프레이밍(화면 비율 보정)
  const frustum = new T.Frustum(), pm = new T.Matrix4();

  function pose(t) {
    const p = easeInOut(range(t, TL.holdTop, TL.moveEnd));
    const elev = T.MathUtils.degToRad(lerp(90, EYE.elevation, p));
    // 화각: tan 공간에서 로그 보간 → 망원에서 광각으로 고르게 넓어진다
    const fov = 2 * Math.atan(Math.exp(lerp(Math.log(Math.tan(T.MathUtils.degToRad(.75))), Math.log(Math.tan(T.MathUtils.degToRad(EYE.fov / 2))), p)));
    const push = lerp(1, EYE.pushIn, smooth(range(t, TL.moveEnd, TL.end)));
    const half = lerp(topHalf(), EYE.frameHalf, smooth(p)) * push;
    const target = topTarget.clone().lerp(eyeTarget, smooth(p));
    const d = half / Math.tan(fov / 2);
    camera.fov = T.MathUtils.radToDeg(fov);
    camera.position.set(target.x, target.y + d * Math.sin(elev), target.z + d * Math.cos(elev));
    camera.up.set(0, Math.cos(elev), -Math.sin(elev));   // 탑뷰의 '화면 위 = -z'에서 아이레벨의 '+y'로 자연스럽게
    camera.near = Math.max(.01, d - 2.5); camera.far = d + 4;
    // 화면 흔들림: 카메라와 바라보는 점을 함께 화면 가로·세로로 밀어 '화면'이 흔들리게(크기는 frameHalf 비율 → 탑뷰든 아이레벨이든 같은 체감)
    // ① 두구두구: 내려가는 동안 짧은 타격이 연달아 오고, 뚜껑이 열리기 직전으로 갈수록 세진다
    let sx = 0, sy = 0;
    if (t > TL.holdTop && t < TL.pop) {
      const ph = (t - TL.holdTop) * DRUM.rate, n = Math.floor(ph);
      const hit = Math.exp(-(ph - n) * DRUM.decay);
      const build = range(t, TL.holdTop, TL.pop), env = smooth(range(t, TL.holdTop, TL.holdTop + .25)) * (.35 + .65 * build * build);
      sx += hit * env * Math.sin(n * 12.9898 + 1.3) * DRUM.amp;
      sy += hit * env * (n % 2 ? 1 : -1) * DRUM.amp * .8;
    }
    // ② 뚜껑 팝 순간 '쿵'
    const shake = range(t, TL.pop, TL.pop + .3);
    if (shake > 0 && shake < 1) { const a = (1 - shake) * (1 - shake) * .02; sx += Math.sin(t * 90) * a; sy += Math.cos(t * 70) * a; }
    if (sx || sy) {
      const off = new T.Vector3(sx * half, 0, 0).addScaledVector(camera.up, sy * half);
      camera.position.add(off); target.add(off);
    }
    camera.lookAt(target);
    // 1인 결과: Figma '이걸로' 구도 — 장면을 왼쪽으로 286.6px(1920 기준) 옮겨 오른쪽에 기록 카드 자리를 낸다
    const rk = !DUO && !V2 && resultAt ? smooth(Math.min(1, (performance.now() - resultAt) / 1000)) : 0;
    if (rk > 0) camera.setViewOffset(1920, 1080, 286.6 * rk, 0, 1920, 1080);
    else camera.clearViewOffset();
    // 구운 색 → 실시간: 카메라가 막 기울기 시작할 때(탑뷰에서 크게 벗어나기 전)에 넘긴다
    bakeMix.value = USE_BAKE ? 1 - smooth(range(p, .03, .3)) : 0;
    if (query.has('bake')) bakeMix.value = +query.get('bake');   // 디버그: 구운 색 비율 고정
    return p;
  }

  function stage(t) {
    // 뚜껑: 4초에 '확' — 처음 몇 프레임에 대부분 움직이는 easeOutExpo로 위·뒤로 튀며 뒤집힌다
    const k = easeOutExpo(range(t, TL.pop, TL.pop + TL.popDur));
    lid.position.lerpVectors(lidRest, lidUp, k);
    lid.rotation.set(lidRestRot.x - 1.1 * k, lidRestRot.y, lidRestRot.z + .35 * k);
    lid.visible = k < 1;
    // 요리: 뚜껑이 들리는 즉시 보이고, 살짝 튀었다 자리 잡는다
    const opened = t >= TL.pop;
    for (const sd of sides) sd.dish.visible = opened;
    platter.visible = !opened;
    foodKey.col.value.copy(foodKeyBase).multiplyScalar(FINAL.keyLight * smooth(range(t, TL.pop, TL.pop + .5)));
    camera.updateMatrixWorld(); foodKey.dir.value.copy(foodKeyWorld).transformDirection(camera.matrixWorldInverse);
    const r = range(t, TL.pop, TL.pop + .45);
    for (const sd of sides) sd.dish.scale.setScalar(sd.dishScale * (opened ? 1 + .07 * Math.sin(r * Math.PI) * (1 - r) : 1));
  }

  function resize() {
    const {width, height} = renderer.domElement.getBoundingClientRect();
    renderer.setSize(width, height, false); top.setSize(width, height, false); aspect = (DUO ? width / 2 : width) / height; camera.aspect = aspect;
  }
  resize(); addEventListener('resize', resize);

  const celebration = makeCelebration(), CHEER = {good: 1, raw: .4, burnt: 0}, dishPt = new T.Vector3();
  let celebrated = false;
  function dishScreens() {   // 접시(빛 뿜는 점)의 화면 위치 — 2인은 반쪽씩
    const r = renderer.domElement.getBoundingClientRect(), vw = DUO ? r.width / 2 : r.width;
    dishPt.copy(burstC); dishPt.y += .04; dishPt.project(camera);
    const sx = (dishPt.x * .5 + .5) * vw, sy = r.top + (-dishPt.y * .5 + .5) * r.height;
    return sides.map((sd, i) => ({x: r.left + i * vw + sx, y: sy, area: [r.left + i * vw, r.left + (i + 1) * vw], power: CHEER[sd.cook] ?? 1}));
  }
  let t = freezeAt ?? 0, playing = freezeAt === null;
  // 틀 안에서는 전환 막이 다 걷힌 뒤(SCENE_SHOWN)에 접시 연출을 시작한다 → 접시 등장·뚜껑 팝을 놓치지 않게
  let hold = !!window.rbInFrame && playing, readySent = false;
  playBtn.addEventListener('click', () => { t = 0; playing = true; });
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (playing && !hold) { t += dt; if (t >= TL.end) { t = TL.end; playing = false; } }
    if (!hold) serveCues(t);
    pose(t); stage(t); fadeLeftWall(t);
    for (const sd of sides) if (sd.smoke) sd.smoke.update(t - TL.pop, dt);
    const smokeLive = sides.map(sd => !!(sd.smoke && sd.smoke.batch.visible));
    if (topOn(t)) for (const sd of sides) if (sd.smoke) sd.smoke.batch.visible = false;   // 연기는 위층 캔버스에서만
    if (!DUO) {
      burst(t);
      if (sides[0].smoke) sides[0].smoke.prepass(camera);
      renderer.render(scene, camera);
    } else {
      // 2인: 같은 카메라로 왼쪽 반은 1P 요리만, 오른쪽 반은 2P 요리만 그린다
      const {width: W, height: H} = renderer.domElement.getBoundingClientRect();
      const opened = t >= TL.pop, smokeOn = sides.map(sd => sd.smoke && sd.smoke.batch.visible);
      renderer.setScissorTest(true);
      sides.forEach((sd, i) => {
        sides.forEach((o, j) => { o.dish.visible = opened && i === j; if (o.smoke) o.smoke.batch.visible = smokeOn[j] && i === j; });
        glowMul = sd.glowMul; burst(t);
        if (sd.smoke) sd.smoke.prepass(camera, [i * W / 2, 0, W / 2, H]);
        renderer.setViewport(i * W / 2, 0, W / 2, H); renderer.setScissor(i * W / 2, 0, W / 2, H);
        renderer.render(scene, camera);
      });
      renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
      sides.forEach((o, j) => { if (o.smoke) o.smoke.batch.visible = smokeOn[j]; });
    }
    { const {width: W, height: H} = renderer.domElement.getBoundingClientRect(); sides.forEach(o => { o.dish.visible = t >= TL.pop; }); drawTop(t, W, H, smokeLive);
      sides.forEach((o, j) => { if (o.smoke) o.smoke.batch.visible = smokeLive[j]; }); }
    // 뚜껑이 열리는 그 순간: 화면 빛 터짐 + 컨페티, 게임에서 왔으면 등급 카드도 같이
    if (t < TL.pop) celebrated = false;
    else if (!celebrated) { celebrated = true; celebration.fire(dishScreens); if (FROM_GAME) (V2 ? showResultV2 : showResult)(); }
    if (!status.hidden) { status.hidden = true; document.documentElement.dataset.rendered = 'move'; }
    if (!readySent && window.rbReady) { readySent = true; rbReady(() => { hold = false; last = performance.now(); }); }
  });
  // 디버그: 특정 시각으로 이동
  Object.assign(window, {POV: {CLOCHE, FINAL, BURST, DRUM, SMOKE, sides, get smoke() { return sides[0].smoke; }, renderer, scene, bakeMix, pose, stage, camera, gltf, lid, dish: sides[0].dish, wall, seek: s => { t = s; playing = false; }, play: () => playBtn.click()}});
}
run().catch(e => { console.error(e); status.textContent = '장면을 열지 못했습니다. ' + e.message; });
