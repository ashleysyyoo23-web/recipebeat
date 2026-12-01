// 서빙 탑뷰: 결과 화면 GLB(models/Result_Table.glb)를 그대로 쓴다.
// - 카메라: GLB 안의 'Top view • orthographic' 카메라(정사영)를 그대로 사용
// - 색감: KHR_materials_variants의 'Top view • baked window light' 변형(Cycles로 구운 장면을 unlit으로 표시)을 적용
//   → 톤 매핑·후처리·추가 조명을 걸지 않아야 원본 렌더와 같은 색이 나온다.
// - 뚜껑 열기: 'Cloche • lift whole lid' 노드를 들어 올리고, 접시 자리에 요리 GLB를 보여 준다.
import * as T from 'three';
import {makeLoader} from './world.js';
import {makeWorldEnv} from './environment.js';
import {dishes} from './dish-preview.js';

const query = new URLSearchParams(location.search);
const dishKey = Object.hasOwn(dishes, query.get('dish')) ? query.get('dish') : 'pork';
// 식탁보 톤 보정 값. ?cloth=0 이면 끄고 원본과 비교할 수 있다.
const CLOTH = {on: query.get('cloth') !== '0', gain: .92, gamma: 1.15, saturation: 1.1};
const look = query.get('look') === 'pbr' ? 'pbr' : 'baked';   // baked = 원본 구운 색감(기본), pbr = 실시간 조명
const status = document.querySelector('output');
const nav = document.querySelector('nav');
if (query.get('ui') === '0') nav.style.display = 'none';   // 깨끗한 캡처용

function link(label, params, current) {
  const a = document.createElement('a');
  const url = new URL(location.href);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  a.href = url.href; a.textContent = label;
  if (current) a.setAttribute('aria-current', 'true');
  nav.append(a);
}
for (const [k, d] of Object.entries(dishes)) link(d[0], {dish: k}, k === dishKey);
nav.append(document.createElement('hr'));
link('원본 색감', {look: 'baked'}, look === 'baked');
link('실시간 조명', {look: 'pbr'}, look === 'pbr');
nav.append(document.createElement('hr'));
const serveBtn = document.createElement('button'); serveBtn.textContent = '뚜껑 열기'; nav.append(serveBtn);

// KHR_materials_variants: three의 GLTFLoader는 이 확장을 읽지 않으므로 parser.json에서 직접 매핑을 찾아 바꾼다
async function applyVariant(gltf, variantName) {
  const {parser} = gltf, json = parser.json;
  const variants = json.extensions?.KHR_materials_variants?.variants || [];
  const vi = variants.findIndex(v => v.name === variantName);
  if (vi < 0) return false;
  const jobs = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const a = parser.associations.get(o);
    if (!a || a.meshes === undefined) return;
    const prim = json.meshes[a.meshes].primitives[a.primitives ?? 0];
    const map = prim.extensions?.KHR_materials_variants?.mappings?.find(m => m.variants.includes(vi));
    if (!map) return;
    jobs.push(parser.getDependency('material', map.material).then(m => { o.material = m; }));
  });
  await Promise.all(jobs);
  return true;
}

async function run() {
  const renderer = new T.WebGLRenderer({canvas: document.querySelector('canvas'), antialias: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;          // 구운 색을 그대로 내보낸다
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  scene.environment = makeWorldEnv(renderer);       // 요리·PBR 모드용 반사(구운 unlit 재질에는 영향 없음)
  scene.environmentIntensity = .5;

  const loader = makeLoader();
  const [gltf, {scene: food}] = await Promise.all([
    loader.loadAsync('./models/Result_Table.glb'),
    loader.loadAsync('./models/' + dishes[dishKey][1] + '.glb')
  ]);
  const room = gltf.scene;
  scene.add(room);
  await applyVariant(gltf, look === 'baked' ? 'Top view • baked window light' : 'PBR • relightable');
  room.updateMatrixWorld(true);

  const key = n => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = n => { let hit; room.traverse(o => { if (!hit && key(o.name) === key(n)) hit = o; }); if (!hit) throw new Error('노드 없음: ' + n); return hit; };

  // ── 식탁보만 톤 보정(원본 모드) ─────────────────────────────
  // 구운 이미지에서 식탁보는 흰색 직전(RGB 240대)까지 올라가 채도·대비가 빠져 있다.
  // 식탁보 메시에만 재질 사본을 주고, 텍스처를 읽은 직후 밝기를 낮추고 대비·채도를 살린다. 다른 물체는 원본 그대로.
  if (look === 'baked' && CLOTH.on) {
    const cloth = byName('Fitted round cloth • softened folded hem');
    cloth.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material.clone();
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, {clothGain: {value: CLOTH.gain}, clothGamma: {value: CLOTH.gamma}, clothSat: {value: CLOTH.saturation}});
        sh.fragmentShader = 'uniform float clothGain, clothGamma, clothSat;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec3 cc = pow(max(diffuseColor.rgb, 0.), vec3(clothGamma)) * clothGain;   // 선형 공간: 감마로 밝은 쪽 대비를 살리고 전체를 살짝 낮춤
          float cl = dot(cc, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = max(mix(vec3(cl), cc, clothSat), 0.);`);
      };
      m.customProgramCacheKey = () => 'cloth-tone';
      o.material = m;
    });
  }

  // GLB 조명(KHR_lights_punctual): 원본 모드에서는 unlit 재질이라 장면엔 영향이 없고 요리만 비춘다
  room.traverse(o => {
    if (o.isDirectionalLight) {
      o.castShadow = true; o.shadow.mapSize.setScalar(2048); o.shadow.bias = -.0003; o.shadow.normalBias = .002;
      Object.assign(o.shadow.camera, {left: -1, right: 1, top: 1, bottom: -1, near: .01, far: 30}); o.shadow.camera.updateProjectionMatrix();
    }
    if (o.isMesh) o.castShadow = o.receiveShadow = look === 'pbr';
  });

  // ── 카메라: GLB의 정사영 탑뷰 카메라 ─────────────────────────
  const camera = gltf.cameras[0];
  const baseX = camera.right, baseY = camera.top;   // xmag, ymag
  function frame(aspect) {
    // 원본 비율(xmag:ymag)을 유지하고, 화면 비율이 다르면 넘치는 쪽만 넓힌다
    if (aspect >= baseX / baseY) { camera.top = baseY; camera.right = baseY * aspect; }
    else { camera.right = baseX; camera.top = baseX / aspect; }
    camera.left = -camera.right; camera.bottom = -camera.top; camera.updateProjectionMatrix();
  }

  // ── 접시·뚜껑 ───────────────────────────────────────────
  const lid = byName('Cloche • lift whole lid');
  const platter = byName('Serving platter • porcelain underside');
  const platterBox = new T.Box3().setFromObject(platter);
  const platterC = platterBox.getCenter(new T.Vector3());
  const platterSpan = Math.max(platterBox.max.x - platterBox.min.x, platterBox.max.z - platterBox.min.z);

  // 요리: 접시 자리에 같은 지름으로(요리 GLB에 자체 그릇이 있어 원본 접시는 뚜껑이 열릴 때 숨긴다)
  const fb = new T.Box3().setFromObject(food), fc = fb.getCenter(new T.Vector3()), fs = fb.getSize(new T.Vector3());
  food.position.set(-fc.x, -fb.min.y, -fc.z);
  const dish = new T.Group(); dish.add(food);
  dish.scale.setScalar(platterSpan * .98 / Math.max(fs.x, fs.z));
  dish.position.set(platterC.x, platterBox.min.y, platterC.z);
  dish.visible = false;
  food.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(dish);

  // 뚜껑은 화면 오른쪽 위로 들려 빠진다(부모 노드의 0.1 스케일을 거쳐 로컬 좌표로 변환)
  const lidRest = lid.position.clone();
  const lidAway = lid.parent.worldToLocal(lid.getWorldPosition(new T.Vector3()).add(new T.Vector3(.42, .5, -.3)));
  let open = false, k = 0;
  serveBtn.addEventListener('click', () => { open = !open; serveBtn.textContent = open ? '뚜껑 덮기' : '뚜껑 열기'; });
  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

  function resize() {
    const {width, height} = renderer.domElement.getBoundingClientRect();
    renderer.setSize(width, height, false); frame(width / height);
  }
  resize(); addEventListener('resize', resize);
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.07, Math.max(0, (now - last) / 1000)); last = now;
    k = T.MathUtils.clamp(k + (open ? dt : -dt) / .8, 0, 1);
    lid.position.lerpVectors(lidRest, lidAway, ease(k));
    dish.visible = k > 0; platter.visible = k === 0;
    renderer.render(scene, camera);
    if (!status.hidden) { status.hidden = true; document.documentElement.dataset.rendered = 'top'; }
  });
  Object.assign(window, {POV: {camera, gltf, lid, platter, dish}});
}
run().catch(e => { console.error(e); status.textContent = '장면을 열지 못했습니다. ' + e.message; });
