// 메뉴 고르기 — 새 주방(Menu_Select_PBR.glb)을 아이레벨에서 38° 올라간 고정 시점으로 내려다보고, 악어 셰프를 방향키/WASD로 걸어 다니게 한다.
// 패드 세 개(Pad 1·7·9)에 요리가 하나씩 놓여 있고, 악어가 그 앞에 서면 패드가 빛나고 반짝이가 피어오르며
// 이름표가 뜬다. Enter를 누르면 게임(game.html)으로 그 요리를 들고 들어간다.
//
// 룩: 재질은 받은 셰이더 값 그대로, 바닥 타일만 폭신한 무광 플라스틱. 조명·환경은 여기서 만든다
//  - 고른 스튜디오 반사 환경 + 창 쪽 햇빛(그림자) + 하늘빛, 화면 공간 AO, 약한 블룸, 뉴트럴 톤(색이 바래지 않게)
//  - 정적 메시는 재질별로 합쳐 드로우콜을 줄인다(바닥 확장 타일만 2천 개 넘음)
//
// 좌표(미터, GLB 기준): 방 x ±3.28, z ±2.74. 패드 윗면 y≈0.18, 바닥 윗면 y≈0.03
//   Pad 7 뒤 왼쪽 → 된장찌개 · Pad 9 뒤 오른쪽 → 제육볶음 · Pad 1 앞 왼쪽 → 고등어구이
// URL: ?ui=0 (도움말 숨김)  ?pitch=30 (아이레벨에서 올라간 각도)  ?dist=9.2  ?tz=-.1  ?q=low (AO·블룸 끔)  ?debug=nocroc,nodish,nomerge
import * as THREE from 'three';
import './hdr-clamp.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer, RenderPass, NormalPass, EffectPass, SSAOEffect, BloomEffect, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, HueSaturationEffect, BrightnessContrastEffect, BlendFunction, KernelSize } from 'postprocessing';
import { applyMenuShaders } from './menu-shaders.mjs';
import { buildOutdoor, OUTDOOR_LAYER } from './menu-outdoor.js';

const query = new URLSearchParams(location.search);
const DEBUG = new Set((query.get('debug') || '').split(','));
const HIGH = query.get('q') !== 'low';
const status = document.getElementById('status'), help = document.getElementById('help');
const tag = document.getElementById('tag'), fade = document.getElementById('fade');

// ── 고정 탑뷰 ─────────────────────────────────────────────────
// 아이레벨(수평)에서 38° 올라간 곳에서 방 가운데를 내려다본다(앞쪽 +z에서)
const VIEW = {target: [0, .6, +(query.get('tz') || -.1)], pitch: query.has('pitch') ? +query.get('pitch') : 30, dist: +(query.get('dist') || 9.2), fov: 30};
// ── 요리 ↔ 패드 ───────────────────────────────────────────────
const GEN_DIR = 'models/gen/';
// theme: 요리별 테마송 파일 경로(이 폴더 기준). 넣으면 그 블록 앞에 섰을 때 흘러나오고, 떠나면 서서히 줄어든다
const DISHES = {
  stew: {title: '된장찌개', no: '03', level: 3, preview: 'ui/figma/preview_stew.jpg', recipe: 'dj', file: 'Doenjang_Jjigae', pad: 'Pad 7', card: [873, 263], padShift: .3, size: .88, span: .48, look: {gain: 1.12, saturation: 1.4}, roughness: .35, theme: ''},
  pork: {title: '제육볶음', no: '01', level: 2, preview: 'ui/figma/preview_pork.jpg', recipe: 'jy', file: 'Jeyuk_Bokkeum', pad: 'Pad 9', card: [480, 323], span: .62, look: {}, roughness: .32, theme: ''},
  fish: {title: '고등어구이', no: '02', level: 1, preview: 'ui/figma/preview_fish.jpg', recipe: 'gd', file: 'Grilled_Mackerel', pad: 'Pad 1', card: [784, 402], span: .62, look: {gain: 1.22}, roughness: .5, theme: ''},
};
// card: 이 요리를 골랐을 때 메뉴 카드 왼쪽 위 자리(Figma '좌하단/좌상단/우상단 선택 시', 1920×1080 기준)
// padShift: 받침(패드)째 앞쪽(화면 아래)으로 옮기는 거리 · size: 화면 크기 맞춘 뒤 곱하는 배율
// no·level: 오른쪽 메뉴 카드의 MENU 번호와 난이도(불꽃 3개 중: 1 Easy · 2 normal · 3 Hard). preview: 카드 속 스테이지 그림
const PREVIEW = 'ui/figma/stage_preview.jpg';
const THEME = {volume: .7, fadeIn: 1.2, fadeOut: .8};   // 초
const DISH_YAW = .15;
const PAD_HALF = .34;
const FOOD_LOOK_BASE = {gain: 1.15, gamma: .9, saturation: 1.15, glow: .05};
// ── 악어 ──────────────────────────────────────────────────────
const CROC = {height: 1.0, speed: 3.4, radius: .24, spawn: [0, 1.6], reach: .92};
// 셰프 고르기 결과(c1·c2)대로 메뉴에 나오는 셰프. 악어는 뼈를 코드로 움직이고, 병아리·개구리는 모델에 든 동작(대기·걷기·고를 때)을 섞어 튼다
// height: 화면 속 키(악어 1m 기준, 결과 화면 셰프 크기 비율과 같게)
const CHEFS = {
  croc: {url: 'models/croc_menu.json', height: 1.0},
  chick: {url: 'models/chick_menu.json', height: .8, clips: {idle: 'Idle', walk: 'Waddle', pick: 'Wave'}, walkRate: 1.7},
  frog: {url: 'models/frog_menu.json', height: .95, clips: {idle: 'Idle', walk: 'Hop', pick: 'Squeeze'}, walkRate: 1.5},
};
const DUO = (query.get('mode') || '1p') === '2p';
const CHEF_KEYS = (DUO ? [query.get('c1') || 'croc', query.get('c2') || 'chick'] : [query.get('c1') || 'croc']).map(k => (CHEFS[k] ? k : 'croc'));
// 조작: 혼자면 WASD·방향키 둘 다 P1. 둘이면 P1 WASD, P2 방향키(조이콘은 joycon-input.js가 P1 왼쪽 스틱 → WASD, P2 → 방향키로 보낸다)
const CHEF_PADS = DUO ? [[['KeyA'], ['KeyD'], ['KeyW'], ['KeyS']], [['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown']]]
  : [[['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']]];
const CHEF_SPAWN = DUO ? [[-.6, 1.6], [.6, 1.6]] : [CROC.spawn];
const CHEF_GAP = .55;   // 두 셰프가 서로 이보다 가까이 붙지 않게(몸통 중심 사이 거리)
// 벽 충돌용 악어 몸 윤곽(키 1m 기준, 바라보는 방향 기준): 주둥이 끝·꼬리 끝·양팔(밀대). radius는 받침대(Pad) 충돌용 몸통
const BODY = [[0, .46], [0, -.44], [.3, .05], [-.3, .05], [.2, .32], [-.2, .32]];
// 실제 벽 면: 양옆 찬장 문(x ±2.34)·위 상판 끝을 조금 안쪽으로, 뒤는 냉장고 문(z -1.68)
const WALL = {minX: -2.3, maxX: 2.3, minZ: -1.66, maxZ: 2.62};
const WALK = {minX: -2.37, maxX: 2.37, minZ: -1.6, maxZ: 2.62};   // 뒤쪽은 냉장고 문(z -1.68) 앞에서 주둥이가 안 박히게
const FLOOR_Y = .05;   // 타일(볼록한 유약 타일) 윗면
// ── 골랐을 때 연출 ─────────────────────────────────────────────
const PICK = {lift: .07, halo: 1.0, rim: 3.2, face: 4, sparks: 48, sparkSize: .07, notes: 30, noteSize: .17, light: 3.4, lightReach: 3.6, spill: 2.6};
const GAME_URL = 'game.html';
const ENV = {panel: +(query.get('panel') || 4), wall: +(query.get('wall') || .42), window: 3, intensity: +(query.get('env') || .7)};

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => x * x * (3 - 2 * x);

// ── 반사 환경: 위에서 보면 바닥·조리대에 비치는 건 '천장'이다 → 천장에 소프트박스를 줄지어 단 스튜디오 ──
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({side: THREE.BackSide, vertexColors: true}));
  // 벽은 따뜻한 크림, 바닥은 어둡게(아래 반구 반사가 탁해지지 않게)
  {
    const g = box.geometry, n = g.attributes.normal, col = [];
    const W = ENV.wall;   // 벽·천장은 어둡게 → 반사엔 소프트박스만 또렷하게 맺힌다(확산광은 해·하늘빛이 맡음)
    for (let i = 0; i < n.count; i++) { const y = n.getY(i); const c = y > .5 ? [.04, .035, .03] : y < -.5 ? [W * 1.3, W * 1.2, W * 1.05] : [W, W * .9, W * .76]; col.push(...c); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  box.scale.set(16, 8, 16); box.position.y = 3; env.add(box);
  const panel = (w, h, color, k, pos, rotX = Math.PI / 2, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide}));
    m.position.set(...pos); m.rotation.set(rotX, rotY, 0); env.add(m); return m;
  };
  // 고정 탑뷰에서 바닥이 비추는 건 거의 수직 위(±15°) → 그 원뿔 안에 소프트박스 3×2(바닥 유약에 맺히는 사각 하이라이트)
  for (const x of [-1.35, 0, 1.35]) for (const z of [-.95, .95]) panel(.8, .5, 0xfff6e8, ENV.panel, [x, 6.9, z]);
  // 바깥쪽 큰 소프트박스·띠 조명 → 캐비닛 옆면·접시 가장자리·패드 테두리 하이라이트
  for (const x of [-4, 4]) for (const z of [-2.6, 2.6]) panel(1.8, 1.0, 0xfff4e2, ENV.panel * .7, [x, 6.9, z]);
  for (const x of [-2.8, 2.8]) panel(.22, 9, 0xffffff, ENV.panel * .8, [x, 6.9, 0]);
  // 창(왼쪽 -x) 쪽 큰 면광 — 낮 하늘빛
  panel(7, 4, 0xdff2ff, ENV.window, [-7.9, 3, 0], 0, Math.PI / 2);
  // 오른쪽·뒤쪽 따뜻한 반사판
  panel(6, 3, 0xffd9a8, 1.8, [7.9, 2.5, 0], 0, -Math.PI / 2);
  panel(8, 2.4, 0xffe7c8, 2.2, [0, 2.8, -7.9], 0, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, .015).texture; pmrem.dispose();
  return tex;
}

async function main() {
  const stage = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({antialias: false, stencil: false, depth: true, powerPreference: 'high-performance'});
  const canvas = renderer.domElement; canvas.setAttribute('aria-label', '메뉴를 고르는 주방. 악어 셰프를 움직여 요리 앞에 서세요');
  Object.assign(canvas.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block'});
  stage.appendChild(canvas);
  // 그리는 해상도는 가로 1920px까지만(전시 규격 1920×1080). 레티나·4K 화면에서도 픽셀 수가 3~4배로 불어나지 않게 한다. ?res=full이면 예전처럼
  const RES_CAP = query.get('res') === 'full' ? Infinity : 1920;
  const fitPixelRatio = w => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75, Math.max(.5, RES_CAP / Math.max(1, w))));
  fitPixelRatio(stage.clientWidth);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;   // 톤은 후처리에서
  renderer.shadowMap.enabled = !DEBUG.has('noshadow'); renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const worldLoad = loader.loadAsync('Menu_Select_PBR.json');
  const dishLoads = Object.fromEntries(Object.entries(DISHES).map(([k, d]) => [k, loader.loadAsync(GEN_DIR + d.file + '_Good.json')]));
  const chefLoads = CHEF_KEYS.map(k => loader.loadAsync(CHEFS[k].url));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xefe3cf);
  scene.environment = studioEnvironment(renderer); scene.environmentIntensity = ENV.intensity;

  const world = (await worldLoad).scene; scene.add(world);
  applyMenuShaders(THREE, world);
  world.updateMatrixWorld(true);

  // ── 재질: 받은 셰이더 값 그대로. 바닥 타일만 폭신한 무광 플라스틱(반사 거의 없음) ──
  const FLOOR_MATS = /^Pistachio/, FLOOR_COLOR = new THREE.Color('#a9b894');   // 차분한 세이지 그린(예전 형광 피스타치오 대신)
  world.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    for (const m of [].concat(o.material)) if (FLOOR_MATS.test(m.name)) {
      m.roughness = .88; m.metalness = 0; m.envMapIntensity = .6;
      m.color.copy(FLOOR_COLOR);   // 체크무늬 대신 단색: 두 타일 색의 중간, 줄눈도 같은 색이라 격자가 안 보인다
      if (m.isMeshPhysicalMaterial) { m.clearcoat = 0; m.sheen = .25; m.sheenRoughness = .9; m.sheenColor?.copy(m.color); }
    }
  });

  // 식탁보 깅엄도 같은 세이지 톤으로 차분하게
  const CLOTH = {'Cotton | lime': '#a4b48a', 'Cotton | lightcheck': '#e3e6d3', 'Cotton | selvedge': '#93a37f'};
  world.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (CLOTH[m.name]) m.color.set(CLOTH[m.name]); });

  // ── 창밖: 바닥 확장 타일을 걷어내고(그 자리에 잔디밭) / 뒤 줄무늬 벽은 오른쪽으로 쭉 이어 붙인다 ──
  const WINDOW_X = -3.3;
  {
    const gone = [], p = new THREE.Vector3();
    world.traverse(o => { if (/^Floor_extension/.test(o.name) && p.setFromMatrixPosition(o.matrixWorld).x < WINDOW_X) gone.push(o); });
    for (const o of gone) o.removeFromParent();
    const byName = name => world.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    const inv = world.matrixWorld.clone().invert(), T = new THREE.Matrix4();
    const copyAt = (src, dx) => {
      const c = src.clone(); c.matrixAutoUpdate = false;
      c.matrix.copy(src.matrixWorld).premultiply(T.makeTranslation(dx, 0, 0)).premultiply(inv);
      world.add(c); return c;
    };
    const wall = byName('Rear wall'), stripe = byName('Wallpaper stripe.018');
    const WALL_W = 6.56, STRIPE_STEP = .355, WALL_END = 16;
    for (let k = 1; 3.28 + WALL_W * (k - 1) < WALL_END; k++) copyAt(wall, WALL_W * k - .002 * k);
    for (let k = 1; 3.13 + STRIPE_STEP * k < WALL_END; k++) copyAt(stripe, STRIPE_STEP * k);
    world.updateMatrixWorld(true);
  }

  // ── 재질 다듬기: 인덕션·검은 유리는 거울처럼, 금속은 또렷한 반사, 유약·에나멜은 얇은 코팅, 나무는 결 ──
  const physical = new Map();
  const toPhysical = m => {
    if (m.isMeshPhysicalMaterial) return m;
    if (physical.has(m)) return physical.get(m);
    const p = new THREE.MeshPhysicalMaterial();
    for (const k of ['name', 'color', 'map', 'roughness', 'metalness', 'normalMap', 'emissive', 'emissiveMap', 'emissiveIntensity', 'opacity', 'transparent', 'side', 'vertexColors'])
      if (m[k] !== undefined && m[k] !== null) p[k] = m[k]?.isColor ? m[k].clone() : m[k];
    physical.set(m, p); return p;
  };
  const TUNE = [
    // 인덕션 상판·배수구(검은 유리): 위 조명과 뒷벽이 비친다
    [/^Obsidian glass$/, {roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .015, env: 2.2}],
    [/^Obsidian fascia/, {roughness: .07, clearcoat: 1, clearcoatRoughness: .02, env: 1.7}],
    [/smoked .*window|Smoked viewing glass/i, {roughness: .05, env: 1.6}],
    [/^Brushed nickel$|^Satin steel$/, {roughness: .16, metalness: 1, env: 1.6}],
    [/^Saffron pulls$/, {roughness: .2, metalness: .9, env: 1.5}],
    [/^Enamel|^Warm ivory enamel|^Vermilion enamel|^Porcelain case|^Warm porcelain|^Glazed ivory|^Kitchen detail \| (Glaze|Collar|Honey|Tomato|Cap\d)$|^Kickboards$|^Chalk oven/,
      {clearcoat: .5, clearcoatRoughness: .1, env: 1.15}],
    [/^Maple \| honey$/, {roughness: .5, clearcoat: .35, clearcoatRoughness: .22, env: 1, wood: true}],
  ];
  function woodGrain(m) {
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vWoodW; varying vec3 vWoodN;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvWoodW = (modelMatrix * vec4(transformed, 1.)).xyz; vWoodN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = `varying vec3 vWoodW; varying vec3 vWoodN;
        float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }
        ` + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float woodG = 0.;
          { vec3 p = vWoodW, n = abs(vWoodN);
            bool alongZ = abs(p.x) > 2.3;                        // 양옆 조리대는 앞뒤(z)로, 뒤쪽·선반은 좌우(x)로 결
            float a = alongZ ? p.z : p.x;                        // 결 방향
            float u = n.y > .5 ? (alongZ ? p.x : p.z) : p.y;     // 결을 가로지르는 방향
            // 결이 고르게 반복되지 않게: 나이테 간격을 큰 노이즈로 휘게 하고, 판마다(넓은 띠) 색을 조금씩 달리
            float warp = wNoise(vec2(a * .45, u * 1.6)) * 5.5 + wNoise(vec2(a * .12, u * .5)) * 9. + wNoise(vec2(a * 2.2, u * 6.)) * .8;
            float w = u * 11. + warp;
            float ring = pow(smoothstep(.0, 1., abs(fract(w) - .5) * 2.), 3.);    // 가는 짙은 나이테 선
            float fiber = wNoise(vec2(a * 3., u * 180.)) * .55 + wNoise(vec2(a * 9., u * 420.)) * .45;   // 결 따라 흐르는 잔 섬유
            float plank = wNoise(vec2(floor(u * 4.3) * 3.1, 1.7));                                         // 판재마다 톤 차이
            woodG = clamp(ring * .55 + fiber * .28, 0., 1.);
            diffuseColor.rgb *= mix(1.06, .8, woodG) * mix(.94, 1.05, plank); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + woodG * .18, 0., 1.);');
    };
    m.customProgramCacheKey = () => 'wood-grain';
  }
  world.traverse(o => {
    if (!o.isMesh) return;
    o.material = [].concat(o.material).map(m => {
      const hit = TUNE.find(([re]) => re.test(m.name));
      if (!hit) return m;
      const t = hit[1], out = (t.clearcoat ? toPhysical(m) : m);
      if (out.userData.tuned) return out; out.userData.tuned = true;
      if (t.roughness !== undefined) out.roughness = t.roughness;
      if (t.metalness !== undefined) out.metalness = t.metalness;
      if (t.clearcoat) { out.clearcoat = t.clearcoat; out.clearcoatRoughness = t.clearcoatRoughness; }
      out.envMapIntensity = t.env;
      if (t.wood) woodGrain(out);
      out.needsUpdate = true;
      return out;
    })[0];
  });

  // 창 유리: 원래는 빛나는 불투명 판 → 살짝 하늘빛 도는 투명 유리(창 너머 바닥이 비쳐 보이게)
  {
    const glass = world.getObjectByName('Window_glazing');
    if (glass) {
      glass.material = new THREE.MeshPhysicalMaterial({name: 'Window glass', color: 0xdff3f6, roughness: .04, metalness: 0, transparent: true, opacity: .16,
        envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1});
      glass.castShadow = false; glass.renderOrder = 4;
    }
  }

  // ── 냉장고 투명창: 확실한 유리(맑은 바탕 + 대각선 광택 두 줄) / 안쪽 칸은 불이 켜질 수 있게 ──
  const fridge = (() => {
    const pane = world.getObjectByName('Tinted_observation_pane');
    const box = new THREE.Box3().setFromObject(pane);
    const glass = new THREE.MeshPhysicalMaterial({name: 'Fridge glass', color: 0xe6f3f5, roughness: .03, metalness: 0, transparent: true, opacity: .2,
      envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: .02, depthWrite: false, specularIntensity: 1});
    glass.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vPaneW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPaneW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = 'varying vec3 vPaneW;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 uv = (vPaneW.xy - vec2(${box.min.x.toFixed(3)}, ${box.min.y.toFixed(3)})) / vec2(${(box.max.x - box.min.x).toFixed(3)}, ${(box.max.y - box.min.y).toFixed(3)});
          float d = uv.x + uv.y * .55;                                                  // 유리임을 알리는 대각선 광택 두 줄
          float streak = smoothstep(.30, .34, d) * (1. - smoothstep(.44, .48, d)) * .8 + smoothstep(.56, .575, d) * (1. - smoothstep(.6, .615, d)) * .6;
          float rim = 1. - smoothstep(.0, .05, min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y)));   // 가장자리 두께감
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), streak);
          diffuseColor.a = max(diffuseColor.a, max(streak * .55, rim * .5)); }`);
    };
    glass.customProgramCacheKey = () => 'fridge-glass';
    pane.material = glass; pane.castShadow = false; pane.renderOrder = 4;
    // 안쪽(벽·유리 선반·채소칸·선반 앞날) 재질: 불 켜질 때 스스로 밝아진다(합친 뒤에도 같은 재질 객체)
    const inner = new Set(['Window_compartment_back', 'Glass_shelf_1', 'Lower_crisper', 'Shelf_leading_edge_1'].map(n => world.getObjectByName(n)?.material).filter(Boolean));
    for (const m of inner) { m.emissive = new THREE.Color(0xdff3ff); m.emissiveIntensity = 0; m.userData.glow = m === world.getObjectByName('Shelf_leading_edge_1')?.material ? 1.6 : .75; }
    const c = box.getCenter(new THREE.Vector3());
    return {inner: [...inner], front: new THREE.Vector3(c.x, 0, box.max.z), inside: new THREE.Vector3(c.x, c.y, box.min.z - .2)};
  })();

  // 인덕션 상판은 따로 재질을 둬서 실시간 반사(평면 거울)를 얹는다(같은 재질인 배수구는 물 밑이라 제외)
  const hobMesh = world.getObjectByName('Hob');
  const hobMat = hobMesh.material.clone(); hobMat.name = 'Obsidian glass • hob'; hobMesh.material = hobMat;
  const hobTop = new THREE.Box3().setFromObject(hobMesh).max.y;

  // 개수대 안쪽 범위·수도꼭지 끝(합치기 전에 재 둔다)
  const byName0 = name => world.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const sinkBox = new THREE.Box3();
  for (const n of ['Bowl wall', 'Bowl wall.001', 'Bowl wall.002', 'Bowl wall.003']) { const o = byName0(n); if (o) sinkBox.expandByObject(o); }
  const sinkBase = new THREE.Box3().setFromObject(byName0('Sink bowl base'));
  const spout = (() => {   // 백조목 수도꼭지: 가장 앞으로 나온 끝(최대 x) 근처의 가장 낮은 점
    const f = byName0('Chrome swan faucet'), v = new THREE.Vector3(); let maxX = -Infinity; const pts = [];
    f.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pts.push(v.clone()); maxX = Math.max(maxX, v.x); } });
    const tip = pts.filter(p => p.x > maxX - .03); const c = new THREE.Vector3(); let minY = Infinity;
    for (const p of tip) { c.add(p); minY = Math.min(minY, p.y); } c.divideScalar(tip.length); c.y = minY; return c;
  })();

  // ── 패드 ─────────────────────────────────────────────────────
  const pads = {};
  for (const n of [1, 7, 9]) {
    const byName = name => world.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));   // 로더가 공백을 _로 바꾼다
    const face = byName(`Pad ${n} face`), rim = byName(`Pad ${n} rim`);
    const box = new THREE.Box3().setFromObject(face), c = box.getCenter(new THREE.Vector3()); c.y = box.max.y;
    const own = mesh => { if (!mesh) return null; mesh.material = mesh.material.clone(); return {mat: mesh.material, base: mesh.material.emissiveIntensity, color: mesh.material.emissive.clone()}; };
    pads[`Pad ${n}`] = {center: c, face: own(face), rim: own(rim), keep: [face, rim]};
  }
  for (const spec of Object.values(DISHES)) if (spec.padShift) {   // 받침째 앞으로
    const p = pads[spec.pad]; p.center.z += spec.padShift;
    for (const mesh of p.keep) if (mesh) { mesh.position.z += spec.padShift; mesh.updateMatrixWorld(true); }
  }

  // ── 정적 메시 합치기(재질 + 속성 구성별) ─────────────────────────
  if (!DEBUG.has('nomerge')) {
    const keep = new Set(Object.values(pads).flatMap(p => p.keep));
    const groups = new Map(), victims = [];
    world.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || keep.has(o) || Array.isArray(o.material) || o.morphTargetInfluences) return;
      const g = o.geometry, key = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 'i' : 'n');
      if (!groups.has(key)) groups.set(key, {material: o.material, list: []});
      const geo = g.clone(); geo.applyMatrix4(o.matrixWorld);
      if (o.matrixWorld.determinant() < 0 && geo.index) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; }
      groups.get(key).list.push(geo); victims.push(o);
    });
    for (const o of victims) o.removeFromParent();
    const merged = new THREE.Group(); merged.name = 'Merged static';
    for (const {material, list} of groups.values()) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; merged.add(mesh);
    }
    scene.add(merged);
    console.info('[menu] merged', victims.length, 'meshes into', merged.children.length);
  }

  // ── 인덕션 상판 반사: 거울 카메라로 그린 장면(냄비·벽지·후드)을 화면 좌표로 얹는다 ──
  const HOB_REFLECT = .55;
  const mirrorRT = new THREE.WebGLRenderTarget(2, 2, {type: THREE.HalfFloatType, samples: HIGH ? 4 : 0});
  const mirrorMat = new THREE.Matrix4(), mirrorCam = new THREE.PerspectiveCamera(), MIRROR_SKY = new THREE.Color(.035, .03, .028);
  hobMat.onBeforeCompile = sh => {
    sh.uniforms.uMirror = {value: mirrorRT.texture}; sh.uniforms.uMirrorMat = {value: mirrorMat};
    sh.vertexShader = 'varying vec3 vMirrorW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMirrorW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uMirror; uniform mat4 uMirrorMat; varying vec3 vMirrorW;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `{ vec4 mp = uMirrorMat * vec4(vMirrorW, 1.); vec3 refl = texture2D(uMirror, mp.xy / mp.w).rgb;
         float up = step(${(hobTop - .004).toFixed(4)}, vMirrorW.y);   // 윗면에만
         outgoingLight += refl * ${HOB_REFLECT} * up; }
       #include <opaque_fragment>`);
  };
  hobMat.customProgramCacheKey = () => 'hob-mirror'; hobMat.needsUpdate = true;
  const hobDraw = scene.getObjectsByProperty('material', hobMat);
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4();
  const P0 = new THREE.Vector3(0, hobTop, 0), UP = new THREE.Vector3(0, 1, 0), cw = new THREE.Vector3(), rot = new THREE.Matrix4(), look = new THREE.Vector3(), view = new THREE.Vector3(), tgt = new THREE.Vector3();
  function renderMirror(camera) {
    cw.setFromMatrixPosition(camera.matrixWorld); rot.extractRotation(camera.matrixWorld);
    view.subVectors(P0, cw).reflect(UP).negate().add(P0);
    look.set(0, 0, -1).applyMatrix4(rot).add(cw); tgt.subVectors(P0, look).reflect(UP).negate().add(P0);
    mirrorCam.position.copy(view); mirrorCam.up.set(0, 1, 0).applyMatrix4(rot).reflect(UP); mirrorCam.lookAt(tgt);
    mirrorCam.far = camera.far; mirrorCam.updateMatrixWorld(); mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    mirrorMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(UP, P0).applyMatrix4(mirrorCam.matrixWorldInverse);   // 상판 아래는 잘라낸다
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = mirrorCam.projectionMatrix.elements;
    qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - .003; e[14] = clip.w;
    for (const o of hobDraw) o.visible = false;
    const bg = scene.background; scene.background = MIRROR_SKY;
    renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null);
    scene.background = bg; for (const o of hobDraw) o.visible = true;
  }

  // ── 개수대 물: 수도꼭지에서 가늘게 흐르는 물줄기 + 그 밑에서 퍼지는 동심원 + 잔물결로 찰랑찰랑 ──
  const waterTime = {value: 0};
  const WATER = {inset: .03, depth: .055};
  {
    const x0 = sinkBox.min.x + WATER.inset, x1 = sinkBox.max.x - WATER.inset, z0 = sinkBox.min.z + WATER.inset, z1 = sinkBox.max.z - WATER.inset;
    const level = sinkBase.max.y + WATER.depth;
    const drip = new THREE.Vector2(spout.x, spout.z);
    const mat = new THREE.MeshPhysicalMaterial({color: 0x8fd6d2, roughness: .03, metalness: 0, transparent: true, opacity: .46, envMapIntensity: 1.9, depthWrite: false});
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = waterTime; sh.uniforms.uDrip = {value: drip};
      sh.vertexShader = 'varying vec3 vWaterW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWaterW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = 'uniform float uTime; uniform vec2 uDrip; varying vec3 vWaterW;\n' + sh.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 q = vWaterW.xz, g = vec2(0.);
          g += vec2(.6, .8) * cos(dot(q, vec2(.6, .8)) * 40. - uTime * 2.7) * .45;       // 엇갈린 잔물결
          g += vec2(-.7, .5) * cos(dot(q, vec2(-.7, .5)) * 57. - uTime * 3.5) * .3;
          g += vec2(.2, -1.) * cos(dot(q, vec2(.2, -1.)) * 29. + uTime * 2.) * .4;
          vec2 d = q - uDrip; float r = length(d) + 1e-4;
          for (int k = 0; k < 3; k++) {                                                // 물줄기 밑에서 번갈아 퍼지는 동심원
            float t = fract(uTime * .7 + float(k) / 3.), front = t * .42;
            g += d / r * sin((r - front) * 95.) * exp(-pow((r - front) * 20., 2.)) * (1. - t) * 2.4; }
          g += d / r * cos(r * 140. - uTime * 11.) * exp(-r * 16.) * 1.6;               // 물줄기 닿는 곳의 자글자글함
          vec3 nW = normalize(vec3(-g.x * .085, 1., -g.y * .085));
          normal = normalize((viewMatrix * vec4(nW, 0.)).xyz);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { vec2 d2 = vWaterW.xz - uDrip; totalEmissiveRadiance += vec3(.9, 1., 1.) * .35 * exp(-length(d2) * 30.); }`);
    };
    mat.customProgramCacheKey = () => 'sink-water';
    const water = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    water.rotation.x = -Math.PI / 2; water.position.set((x0 + x1) / 2, level, (z0 + z1) / 2); water.renderOrder = 2; water.name = 'Sink water';
    scene.add(water);
    // 물줄기: 위에서 아래로 흐르는 밝은 줄무늬가 지나가는 가는 원기둥
    const len = spout.y - level;
    const streamMat = new THREE.MeshPhysicalMaterial({color: 0xcff3f2, roughness: .02, transparent: true, opacity: .55, envMapIntensity: 2, depthWrite: false});
    streamMat.onBeforeCompile = sh => {
      sh.uniforms.uTime = waterTime;
      sh.vertexShader = 'uniform float uTime; varying float vStreamY;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>\nvStreamY = position.y; transformed.x += sin(position.y * 35. + uTime * 18.) * .0005; transformed.z += cos(position.y * 29. + uTime * 15.) * .0005;`);
      sh.fragmentShader = 'uniform float uTime; varying float vStreamY;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.85, 1., 1.) * (.25 + .35 * smoothstep(.55, 1., sin(vStreamY * 70. + uTime * 30.)));`);
    };
    streamMat.customProgramCacheKey = () => 'sink-stream';
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0085, len, 10, 24, true), streamMat);
    stream.position.set(spout.x, level + len / 2, spout.z); stream.renderOrder = 3; stream.name = 'Faucet stream';
    scene.add(stream);
  }

  // ── 냉장고 불: 악어가 냉장고 앞에 서면 '똑, 똑' 두 번에 맞춰 두 단계로 켜지고, 떠나면 천천히 꺼진다 ──
  const FRIDGE = {reachX: .62, nearZ: -.95, light: 3.2, knockGap: .17};
  const fridgeLamp = new THREE.PointLight(0xe4f6ff, 0, 2.2, 1.6);   // 항상 장면에 둬야 켜고 끌 때 셰이더가 다시 안 만들어진다
  fridgeLamp.position.copy(fridge.inside); if (!DEBUG.has('nopoint')) scene.add(fridgeLamp);
  const fridgeState = {on: false, since: -1, value: 0};
  let audio = null;
  const ensureAudio = () => { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume().catch(() => {}); };
  function knock(at) {   // 짧은 '똑': 대역 통과 잡음(두드림) + 빨리 사라지는 낮은 톤(울림)
    const t = audio.currentTime + at, out = audio.createGain(); out.gain.value = .55; out.connect(audio.destination);
    const len = Math.floor(audio.sampleRate * .05), buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * .006));
    const noise = audio.createBufferSource(); noise.buffer = buf;
    const band = audio.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 2100; band.Q.value = 3.5;
    noise.connect(band).connect(out); noise.start(t);
    const tone = audio.createOscillator(), g = audio.createGain(); tone.type = 'sine';
    tone.frequency.setValueAtTime(820, t); tone.frequency.exponentialRampToValueAtTime(520, t + .06);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + .09);
    tone.connect(g).connect(out); tone.start(t); tone.stop(t + .1);
  }
  function fridgeUpdate(dt, time) {
    const p = chefs.reduce((a, c) => (c.player.position.z < a.z ? c.player.position : a), chefs[0].player.position);   // 냉장고(뒤쪽)에 가장 가까운 셰프
    const near = Math.abs(p.x - fridge.front.x) < FRIDGE.reachX && p.z < FRIDGE.nearZ && !leaving;
    if (near && !fridgeState.on) {
      fridgeState.on = true; fridgeState.since = time;
      if (audio && audio.state === 'running') { knock(0); knock(FRIDGE.knockGap); }
    } else if (fridgeState.on && (Math.abs(p.x - fridge.front.x) > FRIDGE.reachX + .1 || p.z > FRIDGE.nearZ + .12 || leaving)) fridgeState.on = false;   // 살짝 여유를 둬서 경계에서 깜빡이지 않게
    // 켜질 땐 '똑' 한 번에 반쯤, 두 번째 '똑'에 끝까지 — 꺼질 땐 천천히
    const target = fridgeState.on ? (time - fridgeState.since < FRIDGE.knockGap ? .5 : 1) : 0;
    fridgeState.value = THREE.MathUtils.damp(fridgeState.value, target, fridgeState.on ? 38 : 5, dt);
    const v = fridgeState.value;
    fridgeLamp.intensity = v * FRIDGE.light;
    for (const m of fridge.inner) m.emissiveIntensity = v * m.userData.glow;
  }

  // ── 빛 ───────────────────────────────────────────────────────
  // 창(왼쪽 -x) 위에서 들어오는 햇빛: 캐비닛·요리·악어 그림자가 오른쪽 아래로 짧게
  // 창(왼쪽 벽 x≈-3.3) 바깥에서 비스듬히 들어오는 따스한 오후 햇살: 창살 그림자가 바닥에 길게 드리운다
  const SUN = {elevation: 34, azimuth: 12, color: 0xffc27a, intensity: 3.3};   // 먼지·빛기둥 없이 빛과 그림자만 또렷하게   // 고도·방위(도, 방위 0 = 정확히 창 정면)
  const sunDir = new THREE.Vector3(-Math.cos(THREE.MathUtils.degToRad(SUN.elevation)) * Math.cos(THREE.MathUtils.degToRad(SUN.azimuth)),
    Math.sin(THREE.MathUtils.degToRad(SUN.elevation)), Math.cos(THREE.MathUtils.degToRad(SUN.elevation)) * Math.sin(THREE.MathUtils.degToRad(SUN.azimuth))).normalize();
  const sun = new THREE.DirectionalLight(SUN.color, SUN.intensity);
  sun.target.position.set(.3, 0, -.2); sun.position.copy(sun.target.position).addScaledVector(sunDir, 11); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(HIGH ? 4096 : 2048);
  Object.assign(sun.shadow.camera, {left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 22});
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .02; sun.shadow.radius = 1.6;   // 창살·조리대 그림자 경계를 선명하게
  scene.add(new THREE.HemisphereLight(0xfdf3e3, 0x9c8a70, .3));

  // 오른쪽 측면 보조광: 그림자를 만들지 않는 빛으로 ㄷ자 조리대 안쪽의 그림자를 채워 밝힌다
  const RIGHT_FILL = {elevation: 40, intensity: .45, color: 0xfff1e0};
  const rightFill = new THREE.DirectionalLight(RIGHT_FILL.color, RIGHT_FILL.intensity);
  rightFill.position.set(Math.cos(THREE.MathUtils.degToRad(RIGHT_FILL.elevation)) * 10, Math.sin(THREE.MathUtils.degToRad(RIGHT_FILL.elevation)) * 10, .6);
  rightFill.target.position.set(0, 0, .3); rightFill.castShadow = false; scene.add(rightFill, rightFill.target);

  // 그림자 담당 빛: 오른쪽 앞 위에서 비춰 물체 그림자가 왼쪽 뒤로 살짝 떨어지게 (그림자 농도는 옅게)
  sun.castShadow = false; sun.intensity = 1.5;   // 창 햇빛은 따뜻한 색만 살짝, 주된 밝기·그림자는 오른쪽 앞 빛이
  const SHADE = {elevation: 50, azimuth: 40, intensity: 2.4, strength: .7};   // 방위: 0 = 오른쪽 정면(+x), 90 = 화면 앞(+z)
  const shadeLight = new THREE.DirectionalLight(0xfff0dc, SHADE.intensity);
  {
    const el = THREE.MathUtils.degToRad(SHADE.elevation), az = THREE.MathUtils.degToRad(SHADE.azimuth);
    shadeLight.target.position.set(0, 0, .3);
    shadeLight.position.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(11).add(shadeLight.target.position);
  }
  scene.add(shadeLight, shadeLight.target);
  shadeLight.castShadow = true; shadeLight.shadow.mapSize.setScalar(HIGH ? 4096 : 2048);
  Object.assign(shadeLight.shadow.camera, {left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 30});   // 창밖 나무 그림자까지
  shadeLight.shadow.bias = -.0003; shadeLight.shadow.normalBias = .02; shadeLight.shadow.radius = 2.5; shadeLight.shadow.intensity = SHADE.strength;

  // ── 창밖 정원(잔디·나무·덤불·꽃) ──
  const garden = DEBUG.has('nogarden') ? null : buildOutdoor(THREE, scene, {high: HIGH, wallX: WINDOW_X});

  // 위쪽 보조광(정면 하이라이트가 패드·접시에 한 점씩 맺히도록)
  const key = new THREE.DirectionalLight(0xffffff, .7); key.position.set(1.5, 10, 4); scene.add(key);

  // ── 요리 ─────────────────────────────────────────────────────
  const menus = [];
  for (const [k, spec] of Object.entries(DISHES)) {
    const pad = pads[spec.pad];
    const food = (await dishLoads[k]).scene, look = {...FOOD_LOOK_BASE, ...spec.look}, materials = new Set();
    food.rotation.y = Math.PI / 2 + (k === 'stew' ? 0 : DISH_YAW);
    food.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(food), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    food.position.set(-center.x, -box.min.y, -center.z);
    const dish = new THREE.Group(); dish.name = 'Menu dish • ' + k; dish.add(food);
    dish.scale.setScalar(spec.span / Math.max(size.x, size.z));
    dish.position.copy(pad.center);
    food.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const m of [].concat(o.material)) materials.add(m); });
    for (const m of materials) {
      m.roughness = spec.roughness; m.envMapIntensity = 1.1;
      m.onBeforeCompile = sh => {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            { vec3 c = pow(max(diffuseColor.rgb, 0.), vec3(${look.gamma.toFixed(3)})) * ${look.gain.toFixed(3)};
              float l = dot(c, vec3(.2126, .7152, .0722)); diffuseColor.rgb = max(mix(vec3(l), c, ${look.saturation.toFixed(3)}), 0.); }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${look.glow.toFixed(3)};`);
      };
      m.customProgramCacheKey = () => 'menu-food-' + k;
    }
    if (!DEBUG.has('nodish')) scene.add(dish);
    menus.push({key: k, spec, pad, dish, value: 0, phase: Math.random() * 6});
  }

  // ── 골랐을 때: 패드 둘레 흰 광채 + 위에서 비추는 흰 빛 + 피어오르는 음표(♪♫♬) + 작은 흰 반짝이 ───────
  const ringTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const fill = g.createRadialGradient(128, 128, 20, 128, 128, 115);
    fill.addColorStop(0, 'rgba(255,255,255,.06)'); fill.addColorStop(1, 'rgba(255,255,255,.3)');
    rr(48, 48, 160, 160, 26); g.fillStyle = fill; g.fill();
    g.shadowColor = 'rgba(255,255,255,1)'; g.shadowBlur = 44;
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 16; rr(48, 48, 160, 160, 26); g.stroke(); g.stroke();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 5; rr(48, 48, 160, 160, 26); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const RING = 256 / 160;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(PAD_HALF * 2 * 1.08 * RING, PAD_HALF * 2 * 1.08 * RING),
    new THREE.MeshBasicMaterial({map: ringTex, transparent: true, opacity: 0, depthWrite: false, color: new THREE.Color(1.7, 1.7, 1.7)}));
  halo.rotation.x = -Math.PI / 2; halo.renderOrder = 5; halo.visible = false; scene.add(halo);
  // 고른 요리 위에서 비추는 흰 빛(항상 장면에 둬서 켜고 끌 때 셰이더가 다시 안 만들어지게)
  const pickLamp = new THREE.PointLight(0xffffff, 0, PICK.lightReach, 1.2); if (!DEBUG.has('nopoint')) scene.add(pickLamp);
  // 바닥에 번지는 흰 빛(가운데 밝고 가장자리로 부드럽게 사라지는 원)
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(PICK.spill, PICK.spill), new THREE.MeshBasicMaterial({transparent: true, opacity: 0, depthWrite: false,
    color: new THREE.Color(1.15, 1.15, 1.12), map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(.35, 'rgba(255,255,255,.38)'); r.addColorStop(.7, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })()}));
  spill.rotation.x = -Math.PI / 2; spill.renderOrder = 4; spill.visible = false; scene.add(spill);
  const sparkTex = (() => {   // 작은 흰 반짝이(십자 + 둥근 빛)
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 2); g.lineTo(35, 29); g.lineTo(62, 32); g.lineTo(35, 35); g.lineTo(32, 62); g.lineTo(29, 35); g.lineTo(2, 32); g.lineTo(29, 29); g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const sparkSeeds = Array.from({length: PICK.sparks}, (_, i) => ({
    a: i * 2.399963, r: .25 + .45 * ((Math.sin(i * 12.7) + 1) / 2), speed: .3 + .3 * ((Math.sin(i * 7.3) + 1) / 2), off: (i * .618) % 1}));
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PICK.sparks * 3), 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({map: sparkTex, size: PICK.sparkSize, sizeAttenuation: true,
    transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color(2, 2, 2)}));
  sparks.frustumCulled = false; sparks.renderOrder = 6; sparks.visible = false; scene.add(sparks);
  // 음표: 흰 몸 + 옅은 남색 테두리(밝은 바닥에서도 읽히게) + 부드러운 흰 빛 번짐
  const noteTex = ['♪', '♫', '♬', '♩'].map(ch => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.font = '700 96px "Apple Symbols","Segoe UI Symbol","Noto Music",serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,255,255,.95)'; g.shadowBlur = 18; g.fillStyle = '#fff'; g.fillText(ch, 64, 70);
    g.shadowBlur = 0; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(70,86,130,.85)'; g.strokeText(ch, 64, 70);
    g.fillStyle = '#ffffff'; g.fillText(ch, 64, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  const notes = Array.from({length: PICK.notes}, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: noteTex[i % noteTex.length], transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color(1.25, 1.25, 1.25)}));
    sprite.renderOrder = 7; sprite.visible = false; scene.add(sprite);
    const h = k => (Math.sin(i * k) + 1) / 2;
    return {sprite, a: i * 2.399963, r: .28 + .42 * h(12.9), drift: .35 + .45 * h(4.4), life: 2 + 1.1 * h(5.1), off: h(3.7), sway: .06 + .08 * h(9.3), spin: (h(2.3) - .5) * .9, size: .75 + .5 * h(7.7)};
  });

  // ── 셰프(1P 한 명, 2P 두 명). 악어는 뼈를 코드로 움직이고(prototype3d와 같은 방식), 병아리·개구리는 모델 동작을 섞는다 ──────
  const q = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
  const chefs = [];
  for (const [ci, gltf] of (await Promise.all(chefLoads)).entries()) {
    const kind = CHEF_KEYS[ci], spec = CHEFS[kind];
    const player = new THREE.Group(); player.name = kind + ' chef ' + (ci + 1);
    const actor = gltf.scene, bones = new Map();
    const box = new THREE.Box3().setFromObject(actor), s = spec.height / (box.max.y - box.min.y || 1);
    actor.scale.setScalar(s); actor.position.y = -box.min.y * s;
    const skins = [];
    actor.traverse(o => {
      if (o.isBone) bones.set(o.name, {bone: o, rest: o.quaternion.clone()});
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
        // 매끈한 소프트비닐 피규어처럼: 비금속(금속도 맵이 검게 뜨는 걸 막음) + 얇은 맑은 코팅 + 은은한 결 광택 + 가장자리 림 라이트
        // 세 셰프 모두 같은 스타일: 원래 재질 그대로(무광) + 림 라이트만. 비닐 코팅·외곽선은 병아리·개구리(Tripo 한 덩어리 모델)에서
        //   겹친 면 사이로 검은 줄이 비쳐서 빼고, 악어도 그에 맞춰 뺀다(2026-12-13)
        if (spec.clips || true) {
          const m = o.material.clone(); m.envMapIntensity = 1.15;
          if (!spec.clips) { m.metalness = 0; m.metalnessMap = null; }   // 악어: 금속도 맵이 검게 뜨는 걸 막음(예전 비닐 재질과 같은 처리)
          const aniso = renderer.capabilities.getMaxAnisotropy();
          for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.anisotropy = aniso; t.needsUpdate = true; }
          m.onBeforeCompile = sh => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              { float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
                totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.), .55) * rim * .28; }`);
          };
          m.customProgramCacheKey = () => 'chef-plain';
          o.material = m; return;
        }
        const src = o.material, mat = new THREE.MeshPhysicalMaterial();
        for (const k of ['name', 'map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap', 'side']) if (src[k]) mat[k] = src[k];
        if (src.normalScale) mat.normalScale.copy(src.normalScale).multiplyScalar(1.15);
        mat.color.copy(src.color); mat.emissive.copy(src.emissive);
        mat.metalness = 0; mat.roughness = .5; mat.envMapIntensity = 1.35;
        mat.clearcoat = .55; mat.clearcoatRoughness = .18;
        mat.sheen = .35; mat.sheenRoughness = .5; mat.sheenColor = new THREE.Color(0xcfe8ff);
        const aniso = renderer.capabilities.getMaxAnisotropy();
        for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) { t.anisotropy = aniso; t.needsUpdate = true; }
        mat.onBeforeCompile = sh => {   // 가장자리 림 라이트: 바닥·배경에서 몸 윤곽이 또렷하게
          sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            { float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
              totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.), .55) * rim * .32; }`);
        };
        mat.customProgramCacheKey = () => 'croc-vinyl';
        o.material = mat;
        if (o.isSkinnedMesh) skins.push(o);
      }
    });
    for (const o of skins) {   // 남색 외곽선(뒷면 확장)
      const line = new THREE.MeshBasicMaterial({color: 0x5a6890, side: THREE.BackSide});   // 옅은 남색
      line.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * 0.008; gl_Position = projectionMatrix * mvPosition;`); };
      line.customProgramCacheKey = () => 'croc-outline';
      const hull = new THREE.SkinnedMesh(o.geometry, line); hull.bindMode = o.bindMode; hull.bind(o.skeleton, o.bindMatrix);
      hull.frustumCulled = false; o.add(hull);
    }
    player.add(actor);
    player.position.set(CHEF_SPAWN[ci][0], FLOOR_Y, CHEF_SPAWN[ci][1]); player.rotation.y = spec.clips ? 0 : Math.PI;   // 병아리·개구리는 처음에 얼굴이 보이게
    if (!DEBUG.has('nocroc')) scene.add(player);
    const chef = {kind, spec, player, bones, keys: CHEF_PADS[ci], phase: 0, walk: 0, idle: ci * 1.7, stepN: 0, pickW: 0, mixer: null, acts: null};
    if (spec.clips && gltf.animations.length) {
      chef.mixer = new THREE.AnimationMixer(actor); chef.acts = {};
      for (const [role, name] of Object.entries(spec.clips)) {
        const clip = gltf.animations.find(a => a.name === name); if (!clip) continue;
        const a = chef.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(role === 'idle' ? 1 : 0); chef.acts[role] = a;
      }
      chef.mixer.update(ci * .37);   // 두 셰프 동작이 똑같이 맞물리지 않게
    }
    chefs.push(chef);
  }
  const player = chefs[0].player;   // 냉장고·디버그용 대표(P1)
  const pose = (chef, name, rx = 0, rz = 0) => { const b = chef.bones.get(name); if (!b) return; b.bone.quaternion.copy(b.rest); if (rx) b.bone.quaternion.multiply(q.setFromAxisAngle(AX, rx)); if (rz) b.bone.quaternion.multiply(q.setFromAxisAngle(AZ, rz)); };

  // ── 카메라(고정) ─────────────────────────────────────────────
  const camera = new THREE.PerspectiveCamera(VIEW.fov, 16 / 9, .5, 40);
  camera.layers.enable(OUTDOOR_LAYER);   // 창밖 잔디·잎은 레이어 1(인덕션 반사 거울엔 안 그린다)
  const pitch = THREE.MathUtils.degToRad(VIEW.pitch), target = new THREE.Vector3(...VIEW.target);
  camera.position.set(target.x, target.y + VIEW.dist * Math.sin(pitch), target.z + VIEW.dist * Math.cos(pitch));
  camera.lookAt(target);
  // 요리 셋이 화면에서 같은 크기로 보이게: 앞쪽(가까운) 요리는 줄이고 뒤쪽은 키운다(화면 너비 기준)
  {
    const DISH_PX = .078;   // 화면 너비 대비 요리 너비(1920px에서 약 150px)
    const b = new THREE.Box3(), v = new THREE.Vector3();
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    for (const m of menus) {
      m.dish.updateMatrixWorld(true); b.setFromObject(m.dish);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera); lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); }
      m.dish.scale.multiplyScalar(DISH_PX * (m.spec.size || 1) * 2 / (hi - lo));
      m.screen = m.pad.center.clone().project(camera);   // 카드 자리 정할 때 쓴다
    }
  }

  // ── 후처리 ───────────────────────────────────────────────────
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const composer = new EffectComposer(renderer, {frameBufferType: THREE.HalfFloatType, multisampling: HIGH ? 4 : 0});
  composer.addPass(new RenderPass(scene, camera));
  if (HIGH) {
    const normals = new NormalPass(scene, camera, {resolutionScale: .6}); composer.addPass(normals);   // AO가 .6 해상도라 법선도 그만큼만
    // 투명한 연출물(광채·음표·반짝이·물·유리)은 AO 계산용 법선 그림에서 빼야 둘레에 회색 네모가 안 생긴다
    const normalsRender = normals.render.bind(normals);
    let aoSkip = null;   // 뺄 후보는 처음 한 번만 훑어 둔다(매 프레임 장면 전체를 훑지 않게)
    normals.render = (...args) => {
      aoSkip ??= (() => { const list = []; scene.traverse(o => { if (o.isSprite || o.isPoints || (o.isMesh && [].concat(o.material).some(m => m?.transparent))) list.push(o); }); return list; })();
      const hidden = []; for (const o of aoSkip) if (o.visible) { o.visible = false; hidden.push(o); }
      normalsRender(...args); for (const o of hidden) o.visible = true;
    };
    composer.addPass(new EffectPass(camera, new SSAOEffect(camera, normals.texture, {blendFunction: BlendFunction.MULTIPLY, distanceScaling: true, depthAwareUpsampling: true,
      samples: 14, rings: 5, worldDistanceThreshold: 30, worldDistanceFalloff: 6, worldProximityThreshold: .55, worldProximityFalloff: .3,
      luminanceInfluence: .5, radius: .09, intensity: 2.0, bias: .025, fade: .02, resolutionScale: .6})));
  }
  const bloom = new BloomEffect({mipmapBlur: true, intensity: .35, luminanceThreshold: 1.4, luminanceSmoothing: .3, radius: .55});
  // 채도·대비는 톤 매핑 '뒤'(0~1 범위)에서 — HDR 하이라이트에 먼저 걸면 음수가 돼 까맣게 뜬다
  composer.addPass(new EffectPass(camera, ...(HIGH ? [bloom] : []), new ToneMappingEffect({mode: ToneMappingMode.NEUTRAL})));
  composer.addPass(new EffectPass(camera, new HueSaturationEffect({saturation: .14}), new BrightnessContrastEffect({brightness: 0, contrast: .08}), new VignetteEffect({darkness: .32, offset: .32})));
  composer.addPass(new EffectPass(camera, new SMAAEffect({preset: SMAAPreset.HIGH})));

  function resize() {
    const w = Math.max(2, stage.clientWidth), h = Math.max(2, stage.clientHeight), aspect = w / h;
    camera.aspect = aspect;   // 세로로 긴 화면에서도 16:9 기준 가로 폭을 지킨다
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(VIEW.fov / 2)) * Math.max(1, 16 / 9 / aspect)));
    camera.updateProjectionMatrix(); fitPixelRatio(w); renderer.setSize(w, h, false); composer.setSize(w, h, false);
    const px = renderer.getDrawingBufferSize(new THREE.Vector2()); mirrorRT.setSize(Math.round(px.x * .5), Math.round(px.y * .5));
  }
  new ResizeObserver(resize).observe(stage); resize();

  // ── 입력 ─────────────────────────────────────────────────────
  const held = new Set(), MOVE = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
  let leaving = false, selected = null, lastSel = null, selChef = null;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    ensureAudio();   // 소리는 사용자 입력이 있어야 켤 수 있다
    if (MOVE.has(e.code)) { e.preventDefault(); held.add(e.code); }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); enter(); }
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  // ── Figma 메뉴 UI: 1920×1080 기준으로 그린 판들을 화면 크기에 맞춰 줄인다 ──
  const fitUI = () => document.documentElement.style.setProperty('--k', Math.min(innerWidth / 1920, innerHeight / 1080));
  addEventListener('resize', fitUI); fitUI();
  const card = document.getElementById('card'), veil = document.getElementById('cardVeil'), flames = document.getElementById('flames');
  const FLAME_W = [40, 40, 41], LEVEL_WORD = ['Easy', 'normal', 'Hard'];   // Figma: 불꽃 3개(켜짐 flame_on · 꺼짐 flame_off_2) + 오른쪽 분홍 글자
  let shownKey = null;
  // 카드 자리: Figma에 고정한 좌표(DISHES.*.card). 화면이 16:9보다 넓거나 높으면 가운데 기준으로 옮긴다
  function placeCard(spec, left) {
    const k = Math.min(innerWidth / 1920, innerHeight / 1080), W = innerWidth / k, H = innerHeight / k;
    const [x, y] = spec.card || [1225, 166];
    card.classList.toggle('posL', left);
    Object.assign(card.style, {left: x + (W - 1920) / 2 + 'px', top: y + (H - 1080) / 2 + 'px', right: 'auto', bottom: 'auto'});
    Object.assign(veil.style, {left: x + (W - 1920) / 2 - VEIL_PAD + 'px', top: y + (H - 1080) / 2 - VEIL_PAD + 'px'});   // 카드 뒤 은은한 흐림막도 같이
  }
  const VEIL_PAD = 100;   // 카드 둘레로 번지는 폭(옆에 선 악어까지 흐려지지 않게 좁게)
  function showCard(m) {
    const key = m && !leaving ? m.key : shownKey && leaving ? shownKey : null;
    if (key === shownKey) return;
    card.classList.toggle('on', !!key); veil.classList.toggle('on', !!key);
    if (!key) { shownKey = null; return; }
    const spec = DISHES[key], at = menus.find(m => m.key === key)?.screen;
    if (!shownKey) placeCard(spec, !!at && at.x > 0);   // 오른쪽 요리면 카드가 왼쪽에서 미끄러져 들어온다
    document.getElementById('cardNo').textContent = 'MENU ' + spec.no;
    document.getElementById('cardName').textContent = spec.title;
    document.getElementById('cardPreview').src = spec.preview || PREVIEW;
    flames.innerHTML = FLAME_W.map((w, i) => `<img src="ui/figma/${i < spec.level ? 'flame_on' : 'flame_off_2'}.svg" width="${w}" height="35" alt="">`).join('');
    flames.setAttribute('aria-label', `난이도 3 중 ${spec.level}`);
    document.getElementById('diffWord').textContent = LEVEL_WORD[spec.level - 1];
    if (shownKey) { card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); }
    shownKey = key;
  }
  document.getElementById('startBtn').addEventListener('click', () => { ensureAudio(); enter(); });
  function enter() {
    if (!selected || leaving) return;
    if (window.rbBusy && rbBusy()) return;
    leaving = true; held.clear();
    // 확정 소리 + 고른 셰프 목소리('메뉴 선택 및 시작'). 2인이면 P2 셰프가 살짝 뒤에
    if (window.rbSfx) {
      rbSfx('ok5', .55); const v = () => (Math.random() < .5 ? '_start' : '_start2');
      rbSfx('vo/' + (query.get('c1') || 'croc') + v(), .9, 1, .08);
      if ((query.get('mode') || '1p') === '2p') rbSfx('vo/' + (query.get('c2') || 'chick') + v(), .9, 1, .5);
    }
    const url = new URL(GAME_URL, location.href); url.searchParams.set('dish', selected.key);   // stew | pork | fish → game.html이 메뉴(곡·채보)를 고정
    for (const k of ['mode', 'c1', 'c2']) if (query.get(k)) url.searchParams.set(k, query.get(k));   // 인원·셰프 고르기 결과를 게임으로 넘긴다
    // 틀 안이면: 메뉴 카드가 꾹 찍히는 확정 동작 → 주문서 전환으로 게임. 틀이 없으면 크림 페이드
    if (window.rbInFrame) {
      const spec = DISHES[selected.key], mode = query.get('mode') || '1p';
      card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
      setTimeout(() => rbGo(url.href, 'ticket', {dish: spec.title, no: +spec.no, level: spec.level, mode, heads: [query.get('c1') || 'croc', mode === '2p' ? query.get('c2') || 'chick' : null]}), 200);
      return;
    }
    fade.classList.add('on'); setTimeout(() => location.assign(url.href), 480);
  }

  // ── 이동·충돌 ────────────────────────────────────────────────
  const blockPads = Object.values(pads);
  // 몸 윤곽 점이 하나라도 벽 밖이면 막힘 (예전엔 몸통 원만 봐서 주둥이·꼬리가 찬장·냉장고를 뚫었다)
  const wallOver = (x, z, yaw) => {
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    let ox = 0, oz = 0;
    for (const [bx, bz] of BODY) {
      const px = x + bx * cs + bz * sn, pz = z - bx * sn + bz * cs;
      if (px < WALL.minX) ox = Math.max(ox, WALL.minX - px); else if (px > WALL.maxX) ox = Math.min(ox, WALL.maxX - px);
      if (pz < WALL.minZ) oz = Math.max(oz, WALL.minZ - pz); else if (pz > WALL.maxZ) oz = Math.min(oz, WALL.maxZ - pz);
    }
    return [ox, oz];
  };
  const padFree = (x, z) => blockPads.every(p => {
    const dx = Math.max(0, Math.abs(x - p.center.x) - PAD_HALF), dz = Math.max(0, Math.abs(z - p.center.z) - PAD_HALF);
    return dx * dx + dz * dz >= CROC.radius * CROC.radius;
  });
  // 다른 셰프와 너무 붙지 않았는지(2P)
  const chefFree = (me, x, z) => chefs.every(c => c === me || Math.hypot(x - c.player.position.x, z - c.player.position.z) >= CHEF_GAP);
  const isFree = (x, z, yaw, me) => {
    if (x < WALK.minX + CROC.radius || x > WALK.maxX - CROC.radius || z < WALK.minZ + CROC.radius || z > WALK.maxZ - CROC.radius) return false;
    const [ox, oz] = wallOver(x, z, yaw);
    return Math.abs(ox) < 1e-6 && Math.abs(oz) < 1e-6 && padFree(x, z) && chefFree(me, x, z);
  };
  const down = codes => Number(codes.some(c => held.has(c)));
  let moved = true;
  function move(dt) {
    moved = false;
    for (const c of chefs) moveChef(c, dt);
  }
  function moveChef(c, dt) {
    const [kL, kR, kU, kD] = c.keys, player = c.player;
    const kx = down(kR) - down(kL), kz = down(kD) - down(kU);
    const len = Math.hypot(kx, kz), p = player.position, x0 = p.x, z0 = p.z;
    if (len && !leaving) {
      // 먼저 돌고: 벽 앞에서 돌다가 주둥이·꼬리가 벽에 박히면 몸을 그만큼 안쪽으로 밀어낸다(밀 자리가 받침대면 돌지 않음)
      const yaw = Math.atan2(kx, kz), y0 = player.rotation.y;
      const y1 = y0 + Math.atan2(Math.sin(yaw - y0), Math.cos(yaw - y0)) * (1 - Math.exp(-16 * dt));
      const [ox, oz] = wallOver(p.x, p.z, y1);
      if (padFree(p.x + ox, p.z + oz) && chefFree(c, p.x + ox, p.z + oz)) { player.rotation.y = y1; p.x += ox; p.z += oz; }
      const step = Math.min(dt, .05) * CROC.speed / len;   // 프레임이 끊겨도 한 번에 멀리 건너뛰지 않게
      if (isFree(p.x + kx * step, p.z, player.rotation.y, c)) p.x += kx * step;
      if (isFree(p.x, p.z + kz * step, player.rotation.y, c)) p.z += kz * step;
    }
    const dist = Math.hypot(p.x - x0, p.z - z0);
    c.phase += dist * 11; c.walk = THREE.MathUtils.damp(c.walk, dist > 1e-4 ? 1 : 0, 14, dt); c.idle += dt;
    const walk = c.walk, phase = c.phase, idle = c.idle, mine = selected && selChef === c;
    // 발소리: 걸음(다리 흔들림 반 바퀴)마다 '톡'
    { const st = Math.floor(phase / Math.PI); if (st !== c.stepN) { c.stepN = st; if (walk > .5 && window.rbSfx) rbSfx(st % 2 ? 'step1' : 'step2', .16, .95 + Math.random() * .1); } }
    if (c.mixer) {
      // 병아리·개구리: 대기 ↔ 걷기(뒤뚱·폴짝) ↔ 요리 앞에서 고르는 동작을 부드럽게 섞는다
      p.y = FLOOR_Y;
      c.pickW = THREE.MathUtils.damp(c.pickW, mine ? 1 : 0, 8, dt);
      const A = c.acts, pw = c.pickW * (1 - walk);
      A.idle?.setEffectiveWeight((1 - walk) * (1 - pw)); A.walk?.setEffectiveWeight(walk); A.pick?.setEffectiveWeight(pw);
      c.mixer.update(dt * (1 + (c.spec.walkRate - 1) * walk));
    } else {
      p.y = FLOOR_Y + Math.abs(Math.sin(phase)) * .035 * walk;
      const s = Math.sin(phase) * walk, breathe = Math.sin(idle * 2.2) * (1 - walk);
      pose(c, 'LegL', s * .55); pose(c, 'LegR', -s * .55);
      pose(c, 'FootL', Math.max(0, -s) * .5); pose(c, 'FootR', Math.max(0, s) * .5);
      pose(c, 'UpperArmL', -s * .4 + breathe * .05); pose(c, 'UpperArmR', s * .4 - breathe * .05);
      for (let i = 1; i <= 5; i++) pose(c, 'Tail' + i, 0, Math.sin(phase * .5 - i * .6) * .14 * walk + Math.sin(idle * 1.3 - i * .5) * .05 * (1 - walk));
      pose(c, 'Head', 0, Math.sin(idle * .9) * .05 * (1 - walk));
      pose(c, 'Jaw', mine ? .18 + .06 * Math.sin(idle * 6) : .04);
    }
    if (dist > 1e-5 || walk > .01) moved = true;
  }

  // ── 요리 앞에 섰는지, 빛·반짝이·이름표 ─────────────────────────────
  const proj = new THREE.Vector3();
  const WHITE = new THREE.Color(1, 1, 1);
  function react(dt, time) {
    let best = null, bestD = Infinity, bestC = null;
    for (const m of menus) for (const c of chefs) {   // 2P: 두 셰프 중 누구든 요리 앞에 서면 그 요리가 골라진다(더 가까운 쪽)
      const d = Math.hypot(c.player.position.x - m.pad.center.x, c.player.position.z - m.pad.center.z);
      if (d < CROC.reach && d < bestD) { best = m; bestD = d; bestC = c; }
    }
    if (!leaving) { selected = best; selChef = bestC; }
    if (selected !== lastSel) { if (selected && !leaving && window.rbSfx) { rbSfx('ok6', .4); rbSfx('pick2', .35, 1.1); } lastSel = selected; }   // 요리 앞에 서면 '반짝'
    let lit = null;
    for (const m of menus) {
      m.value = THREE.MathUtils.damp(m.value, m === selected ? 1 : 0, 9, dt); m.phase += dt;
      const v = ease(clamp01(m.value)), pulse = .4 * Math.sin(m.phase * 5);
      m.dish.position.y = m.pad.center.y + v * (PICK.lift + .012 * Math.sin(m.phase * 3));
      m.dish.rotation.y = v * Math.sin(m.phase * 1.4) * .12;
      for (const [part, gain] of [[m.pad.rim, PICK.rim], [m.pad.face, PICK.face]]) {
        if (!part) continue;
        part.mat.emissive.copy(part.color).lerp(WHITE, v);   // 고르면 패드 테두리·면이 흰빛으로
        part.mat.emissiveIntensity = (part.base || .3) * (1 + v * (gain - 1 + pulse));
      }
      if (v > .01 && (!lit || m.value > lit.value)) lit = m;
    }
    halo.visible = sparks.visible = spill.visible = !!lit; for (const n of notes) n.sprite.visible = !!lit;
    pickLamp.intensity = lit ? ease(clamp01(lit.value)) * PICK.light * (1 + .12 * Math.sin(time * 4)) : 0;
    if (lit) {
      const v = ease(clamp01(lit.value)), c = lit.pad.center;
      halo.position.set(c.x, c.y + .006, c.z); halo.material.opacity = v * PICK.halo; halo.scale.setScalar(1 + .05 * Math.sin(time * 5) + .1 * (1 - v));
      const pos = sparkGeo.attributes.position;
      sparkSeeds.forEach((s, i) => {
        const k = (time * s.speed + s.off) % 1, a = s.a + time * .6;
        pos.setXYZ(i, c.x + Math.cos(a) * s.r * (1 - .3 * k), c.y + .03 + k * .8, c.z + Math.sin(a) * s.r * (1 - .3 * k));
      });
      pos.needsUpdate = true;
      sparks.material.opacity = v * .9;
      pickLamp.position.set(c.x, c.y + .9, c.z + .2);
      spill.position.set(c.x, FLOOR_Y + .004, c.z); spill.material.opacity = v * (.85 + .1 * Math.sin(time * 4)); spill.scale.setScalar(.85 + .15 * v);
      // 음표: 패드 둘레에서 톡 하고 생겨 좌우로 흔들리며 떠오르다 위에서 사라진다
      for (const n of notes) {
        const k = ((time / n.life) + n.off) % 1, a = n.a + Math.floor((time / n.life) + n.off) * 1.7;   // 한 바퀴 돌 때마다 나오는 자리를 바꾼다
        const pop = Math.min(1, k / .12), fadeOut = 1 - clamp01((k - .7) / .3);
        const rr = n.r + n.drift * k;   // 떠오르면서 바깥으로 퍼진다
        n.sprite.position.set(c.x + Math.cos(a) * rr + Math.sin(time * 3 + n.a) * n.sway, c.y + .12 + k * 1.3, c.z + Math.sin(a) * rr * .85);
        n.sprite.material.rotation = Math.sin(time * 2.2 + n.a) * .35 + n.spin * k;
        n.sprite.scale.setScalar(PICK.noteSize * n.size * (.4 + .6 * ease(pop)) * (1 + .08 * Math.sin(time * 8 + n.a)));
        n.sprite.material.opacity = v * ease(pop) * fadeOut;
      }
    }
    if (selected) {   // 이름표: 패드 안쪽(화면 위쪽) 가장자리
      proj.copy(selected.pad.center); proj.y += .42; proj.project(camera);   // 요리 위쪽
      const r = canvas.getBoundingClientRect();
      tag.style.left = r.left + (proj.x * .5 + .5) * r.width + 'px'; tag.style.top = r.top + (-proj.y * .5 + .5) * r.height - 8 + 'px';
      tag.querySelector('b').textContent = selected.spec.title;
    }
    tag.classList.toggle('on', !!selected);
    showCard(selected);
  }

  // ── 요리별 테마송: DISHES.*.theme에 파일을 넣으면 그 블록 앞에서 흘러나온다(지금은 비어 있음) ──
  const themes = new Map();   // key → {el, vol}
  function themeUpdate(dt) {
    for (const m of menus) {
      if (!m.spec.theme) continue;
      let t = themes.get(m.key);
      if (!t) { const el = new Audio(m.spec.theme); el.loop = true; el.preload = 'auto'; el.volume = 0; t = {el, vol: 0}; themes.set(m.key, t); }
      const want = m === selected && !leaving ? 1 : 0;
      t.vol = Math.min(1, Math.max(0, t.vol + (want ? dt / THEME.fadeIn : -dt / THEME.fadeOut)));
      t.el.volume = t.vol * THEME.volume;
      if (t.vol > 0 && t.el.paused) t.el.play().catch(() => {});   // 키를 누른 뒤라 재생이 허용된다
      if (t.vol === 0 && !t.el.paused) { t.el.pause(); t.el.currentTime = 0; }
    }
  }

  // 창밖 잔디 중 실제로 보이는 것만 남긴다: 실내(유리·물·악어 빼고)의 깊이를 한 번 그려서 읽고,
  // 잎 밑동·끝이 둘 다 벽·조리대 뒤에 가려지는 잎은 지운다. 카메라가 고정이라 시작할 때 한 번이면 된다(약 11.6만 → 2만 장)
  function cullHiddenGrass() {
    const grass = scene.getObjectByName('Garden grass'); if (!grass) return;
    const W = 480, H = 270, rt = new THREE.WebGLRenderTarget(W, H, {type: THREE.FloatType}), off = [];
    scene.traverse(o => { if (o.isMesh && o.visible && (chefs.some(c => o === c.player || c.player.getObjectById(o.id)) || [].concat(o.material).some(m => m.transparent || m.transmission > 0))) { o.visible = false; off.push(o); } });
    const mask = camera.layers.mask, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), depthMat = new THREE.MeshDepthMaterial();
    scene.overrideMaterial = depthMat; camera.layers.set(0); renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    const buf = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    renderer.setRenderTarget(null); scene.overrideMaterial = null; camera.layers.mask = mask; renderer.setClearColor(cc, ca);
    for (const o of off) o.visible = true; rt.dispose(); depthMat.dispose();
    const v = new THREE.Vector3(), seen = (x, y, z) => {
      v.set(x, y, z).project(camera); if (Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) return false;
      const px = Math.min(W - 1, Math.max(0, Math.floor((v.x * .5 + .5) * W))), py = Math.min(H - 1, Math.max(0, Math.floor((v.y * .5 + .5) * H)));
      const sceneD = buf[(py * W + px) * 4];   // MeshDepthMaterial은 1 - 깊이를 쓴다(가까울수록 큼), 0은 아무것도 없음
      return sceneD === 0 || 1 - (v.z * .5 + .5) >= sceneD - .002;
    };
    const geo = grass.geometry, A = geo.attributes.iOff, S = geo.attributes.iShape, keepOff = [], keepShape = [];
    for (let i = 0; i < geo.instanceCount; i++) {
      const x = A.getX(i), z = A.getY(i), h = S.getX(i);
      if (!seen(x, 0, z) && !seen(x, h, z) && !seen(x, h * .5, z)) continue;
      keepOff.push(A.getX(i), A.getY(i), A.getZ(i)); keepShape.push(S.getX(i), S.getY(i), S.getZ(i), S.getW(i));
    }
    geo.setAttribute('iOff', new THREE.InstancedBufferAttribute(new Float32Array(keepOff), 3));
    geo.setAttribute('iShape', new THREE.InstancedBufferAttribute(new Float32Array(keepShape), 4));
    console.info(`[menu] grass ${geo.instanceCount} → ${keepOff.length / 3} (가려진 잎 지움)`);
    geo.instanceCount = keepOff.length / 3;
  }

  status.hidden = true; /* 아래 조작 안내 바는 쓰지 않는다(?help=1로만 보기) */ if (query.get('help') === '1') help.hidden = false;
  let last = 0, time = 0, frames = 0, shadowDirty = false;
  if (garden && !DEBUG.has('nocull')) cullHiddenGrass();
  renderer.setAnimationLoop(now => {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; time += dt;
    move(dt); react(dt, time); fridgeUpdate(dt, time); themeUpdate(dt);
    // 무거운 부가 렌더는 한 프레임 걸러: 악어가 움직일 때 그림자 다시 굽기, 인덕션 반사
    if (moved) shadowDirty = true;
    if (shadowDirty && frames % 2 === 0) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    waterTime.value = time; garden?.update(time);
    if (!DEBUG.has('nomirror') && (frames % 2 === 0 || frames < 4)) renderMirror(camera);
    if (DEBUG.has('nopost')) { renderer.toneMapping = THREE.NeutralToneMapping; renderer.render(scene, camera); } else composer.render(dt);   // 진단용(?debug=…)
    if (++frames === 3 && window.rbReady) rbReady();   // 주방·셰프·요리 모델을 다 받고 실제로 그린 뒤 틀에 SCENE_READY
  });
  window.kitchenMenu = {fridgeState, fridgeLamp, knock: () => { ensureAudio(); knock(0); knock(FRIDGE.knockGap); }, THREE, renderer, scene, camera, composer, bloom, sun, player, chefs, menus, pads, held, get selected() { return selected; }, enter};
}
main().catch(error => { console.error(error); status.textContent = '주방을 열 수 없어요: ' + error.message; });
