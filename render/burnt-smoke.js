// 탄 요리: 뚜껑이 열리는 순간 시커먼 연기가 '훅' 하고 쏟아져 나오고, 이후 가는 연기가 계속 피어오른다.
// 파티클 엔진은 오픈소스 three.quarks(MIT, github.com/Alchemist0823/three.quarks)를 쓴다.
//  · 소프트 파티클: 장면 깊이를 따로 그려 연기가 식탁·접시와 만나는 곳을 칼같이 자르지 않고 부드럽게 녹인다
//  · 연기 결 텍스처: 도메인 워핑한 fbm 노이즈로 뭉게구름 덩어리 4종을 만들고, 빛 쪽으로 밀도를 적분해 자기 그림자를 굽는다
//    (그냥 동그란 흐림 점이 아니라 덩어리마다 밝은 윗면·어두운 속이 있는 '부피감 있는' 연기)
//  · 움직임: 처음엔 가장자리로 확 밀려 나갔다가 공기 저항에 멈추고, 부력으로 올라가며 난류에 말려 퍼진다
import * as T from 'three';
import {BatchedRenderer, ParticleSystem, RenderMode} from 'three.quarks';
import {
  ConstantValue, IntervalValue, ColorRange, Vector4, Vector3 as QV3, ColorOverLife, Gradient, SizeOverLife,
  PiecewiseBezier, Bezier, RotationOverLife, ApplyForce, TurbulenceField, LimitSpeedOverLife, ConeEmitter,
} from 'quarks.core';

export const SMOKE = {
  billow: 300,        // 뚜껑 열리는 순간 초당 뿜는 덩어리 수(아래 billowDur 동안)
  billowDur: .2,      // 첫 '훅'이 이어지는 시간(초)
  plumeStart: 55,     // 열린 직후 계속 피어오르는 연기 양(초당)
  plumeRest: 30,      // 몇 초 뒤 남는 연기 양(초당) — 멈춘 화면에서도 계속 모락모락
  plumeDecay: 2.2,    // plumeStart → plumeRest로 줄어드는 시간(초)
  darkness: 1,        // 1 = 시커먼 연기, 낮추면 회색
  opacity: .72,       // 덩어리 최대 불투명도
  embers: true,       // 처음에 튀는 작은 불티
};

// ── 연기 결 텍스처(2×2 아틀라스) ─────────────────────────────
function smokeAtlas(px = 512) {
  const N = 2, tile = px / N;
  const hash = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, s, o = 5) => { let f = 0, a = .5; for (let i = 0; i < o; i++) { f += a * vnoise(x, y, s + i * 13); x = x * 2.03 + 3.1; y = y * 2.03 - 1.7; a *= .5; } return f; };
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), img = g.createImageData(px, px), D = img.data;
  const dens = new Float32Array(tile * tile);
  for (let k = 0; k < N * N; k++) {
    const seed = 3 + k * 17;
    // 밀도: 가장자리가 노이즈로 울퉁불퉁한 둥근 덩어리 × 도메인 워핑 fbm(뭉게뭉게한 속결)
    for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) {
      const u = x / tile * 2 - 1, v = y / tile * 2 - 1;
      const wx = fbm(u * 2.2, v * 2.2, seed, 4), wy = fbm(u * 2.2 + 5.2, v * 2.2 + 1.3, seed, 4);
      const n = fbm(u * 3 + wx * 2.4, v * 3 + wy * 2.4, seed + 7);
      const lobe = fbm(Math.atan2(v, u) * 1.3 + 9, k, seed + 3, 3);
      const r = Math.hypot(u, v) / (.62 + .34 * lobe);
      const edge = Math.max(0, 1 - r); const fall = edge * edge * (3 - 2 * edge);
      dens[y * tile + x] = Math.max(0, Math.min(1, fall * (.35 + 1.25 * n * n)));
    }
    // 자기 그림자: 화면 왼쪽 위(음식 키 라이트 방향)로 밀도를 몇 번 적분 → 빛을 등진 쪽·두꺼운 속은 어둡게
    const ox = (k % N) * tile, oy = Math.floor(k / N) * tile;
    for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) {
      let acc = 0;
      for (let s = 1; s <= 6; s++) {
        const sx = Math.round(x - s * tile * .035), sy = Math.round(y - s * tile * .045);
        if (sx >= 0 && sy >= 0) acc += dens[sy * tile + sx];
      }
      const d = dens[y * tile + x], light = .22 + .78 * Math.exp(-acc * 1.1);
      const i = ((oy + y) * px + ox + x) * 4, l = Math.round(255 * light);
      D[i] = D[i + 1] = D[i + 2] = l; D[i + 3] = Math.round(255 * Math.min(1, Math.pow(d, 1.5) * 1.2));
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.NoColorSpace; tex.generateMipmaps = true; tex.anisotropy = 4;
  return tex;
}
function emberTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; return t;
}

const curve = (a, b, c, d) => new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]);
const grey = (v, a = 1) => new Vector4(v, v * .93, v * .88, a);   // 그을음 연기는 아주 살짝 갈색 기운

/**
 * @param scene    장면
 * @param origin   연기가 나오는 곳(음식 윗면 가운데, 월드 좌표)
 * @param radius   음식 반지름(m)
 * @param renderer 깊이 프리패스용
 */
export function makeBurntSmoke({scene, origin, radius, renderer}) {
  const mainRenderer = renderer;
  const batch = new BatchedRenderer(); batch.renderOrder = 12; scene.add(batch);
  const smokeMat = new T.MeshBasicMaterial({map: smokeAtlas(), transparent: true, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide});
  const base = .34 + .3 * (1 - SMOKE.darkness);   // 결 텍스처 명암(.22~1)과 곱해져 .05~.3 → 그을음 덩어리의 밝은 윗면·어두운 속이 보인다
  const up = new T.Group(); up.position.copy(origin); up.rotation.x = -Math.PI / 2; scene.add(up);   // 이미터 +z → 월드 +y

  const common = (o) => ({
    duration: 1, looping: true, worldSpace: true, material: smokeMat, renderMode: RenderMode.BillBoard,
    uTileCount: 2, vTileCount: 2, startTileIndex: new IntervalValue(0, 3.99),
    startRotation: new IntervalValue(-Math.PI, Math.PI), emissionOverTime: new ConstantValue(0),
    softParticles: true, softNearFade: 0, softFarFade: radius * .45, ...o,
  });
  // ① 첫 '훅': 음식 위 전체에서 옆·위로 확 밀려 나와 공기 저항에 멈칫, 그 뒤 부력으로 뭉게뭉게 솟는다(버섯구름처럼)
  const billow = new ParticleSystem(common({
    shape: new ConeEmitter({radius: radius, thickness: 1, angle: T.MathUtils.degToRad(62)}),
    startLife: new IntervalValue(2.2, 3.4),
    startSpeed: new IntervalValue(.22, .42),
    startSize: new IntervalValue(.06, .1),
    startColor: new ColorRange(grey(base, 1), grey(base * 1.45, 1)),
    behaviors: [
      new LimitSpeedOverLife(new ConstantValue(.055), .3),
      new ApplyForce(new QV3(0, 1, 0), new ConstantValue(.11)),
      new TurbulenceField(new QV3(.06, .06, .06), 2, new QV3(.28, .16, .28), new QV3(.4, .4, .4)),
      new SizeOverLife(curve(.85, 2.1, 2.7, 3)),
      new RotationOverLife(new IntervalValue(-.6, .6)),
      new ColorOverLife(new Gradient(
        [[new QV3(.55, .55, .55), 0], [new QV3(1, 1, 1), .4], [new QV3(1.6, 1.58, 1.55), 1]],
        [[0, 0], [SMOKE.opacity, .02], [SMOKE.opacity * .8, .35], [SMOKE.opacity * .3, .72], [0, 1]])),
    ],
  }));
  // ② 계속 피어오르는 연기 기둥: 음식 위에서 천천히 올라가며 말리고 옅어진다
  const plume = new ParticleSystem(common({
    shape: new ConeEmitter({radius: radius * .75, thickness: 1, angle: T.MathUtils.degToRad(12)}),
    startLife: new IntervalValue(3, 4.5),
    startSpeed: new IntervalValue(.04, .08),
    startSize: new IntervalValue(.05, .085),
    startColor: new ColorRange(grey(base * 1.05, 1), grey(base * 1.5, 1)),
    behaviors: [
      new LimitSpeedOverLife(new ConstantValue(.1), .1),
      new ApplyForce(new QV3(0, 1, 0), new ConstantValue(.09)),
      new TurbulenceField(new QV3(.05, .05, .05), 3, new QV3(.2, .08, .2), new QV3(.5, .5, .5)),
      new SizeOverLife(curve(.4, 1.5, 2.8, 4)),
      new RotationOverLife(new IntervalValue(-.45, .45)),
      new ColorOverLife(new Gradient(
        [[new QV3(.6, .6, .6), 0], [new QV3(1.1, 1.1, 1.1), .5], [new QV3(1.7, 1.67, 1.63), 1]],
        [[0, 0], [SMOKE.opacity * .8, .035], [SMOKE.opacity * .55, .4], [SMOKE.opacity * .18, .8], [0, 1]])),
    ],
  }));
  // ③ 불티: 처음 '훅'과 함께 주황 불씨 몇 점이 튀어 올라 금방 꺼진다
  const ember = new ParticleSystem({
    duration: 1, looping: true, worldSpace: true, renderMode: RenderMode.BillBoard,
    material: new T.MeshBasicMaterial({map: emberTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending}),
    shape: new ConeEmitter({radius: radius * .6, thickness: 1, angle: T.MathUtils.degToRad(35)}),
    startLife: new IntervalValue(.5, 1.3),
    startSpeed: new IntervalValue(radius * 1.5, radius * 3.5),
    startSize: new IntervalValue(radius * .025, radius * .05),
    startColor: new ColorRange(new Vector4(1, .42, .1, 1), new Vector4(1, .62, .22, 1)),
    emissionOverTime: new ConstantValue(0),
    behaviors: [
      new ApplyForce(new QV3(0, 1, 0), new ConstantValue(radius * .6)),
      new TurbulenceField(new QV3(radius, radius, radius), 1, new QV3(radius * 6, radius * 3, radius * 6), new QV3(1, 1, 1)),
      new ColorOverLife(new Gradient([[new QV3(2.2, 2.2, 2.2), 0], [new QV3(1, .6, .4), 1]], [[1, 0], [.8, .5], [0, 1]])),
      new SizeOverLife(curve(1, .9, .6, .2)),
    ],
  });
  const systems = [billow, plume, ...(SMOKE.embers ? [ember] : [])];
  for (const s of systems) { up.add(s.emitter); batch.addSystem(s); }

  // 소프트 파티클용 깊이 프리패스(절반 해상도, 깊이만 → 가볍다)
  // 렌더러마다 깊이 버퍼를 따로 둔다(서빙 화면은 음식·연기만 위층 캔버스에 한 번 더 그림)
  const depthRTs = new Map();
  const depthFor = r => {
    if (!depthRTs.has(r)) { const size = r.getDrawingBufferSize(new T.Vector2());
      depthRTs.set(r, new T.WebGLRenderTarget(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1), {depthTexture: new T.DepthTexture(1, 1), depthBuffer: true})); }
    return depthRTs.get(r);
  };
  batch.setDepthTexture(depthFor(renderer).depthTexture);
  const depthMat = new T.MeshDepthMaterial();

  let simT = -1;   // 뚜껑 열린 뒤 흐른 시뮬레이션 시간(-1 = 아직 안 열림)
  const setRates = a => {
    // 첫 '훅' 뒤에도 0.9초 동안 점점 줄며 이어 뿜어 → 솟아오른 구름과 냄비 사이가 끊기지 않는다
    billow.emissionOverTime = new ConstantValue(a < SMOKE.billowDur ? SMOKE.billow : a < .9 ? SMOKE.billow * .22 * (1 - (a - SMOKE.billowDur) / (.9 - SMOKE.billowDur)) : 0);
    ember.emissionOverTime = new ConstantValue(a < .25 ? 70 : a < 1.5 ? 4 : 0);
    const k = Math.min(1, a / SMOKE.plumeDecay);
    plume.emissionOverTime = new ConstantValue(SMOKE.plumeStart + (SMOKE.plumeRest - SMOKE.plumeStart) * k * k * (3 - 2 * k));
  };
  const step = d => { setRates(simT); batch.update(d); simT += d; };

  return {
    batch, billow, plume, ember,
    /** @param since 뚜껑 열린 뒤 타임라인 시간(음수면 아직), @param dt 실제 흐른 시간 — 타임라인이 멈춰도 연기는 계속 움직인다 */
    update(since, dt) {
      if (since < 0) {
        if (simT >= 0) { systems.forEach(s => s.restart()); batch.update(0); simT = -1; }
        batch.visible = false; return;
      }
      batch.visible = true;
      if (simT < 0) simT = 0;
      if (simT < since - .05) while (simT < since) step(1 / 60);   // 특정 시각으로 건너뛰면 그만큼 미리 흘린다
      else if (dt > 0) step(dt);
    },
    /** 본 렌더 직전에 호출: 장면 깊이를 그려 연기가 표면과 부드럽게 만나게 한다 */
    /** @param vp [x, y, w, h] 화면(CSS px) 일부만 그릴 때(2인 분할) — 깊이도 같은 칸에 그려 화면 좌표가 맞게 한다 */
    prepass(camera, vp, renderer = mainRenderer) {
      if (!batch.visible) return;
      const depthRT = depthFor(renderer); batch.setDepthTexture(depthRT.depthTexture);
      const s = renderer.getDrawingBufferSize(new T.Vector2());
      const w = Math.max(1, s.x >> 1), h = Math.max(1, s.y >> 1);
      if (depthRT.width !== w || depthRT.height !== h) depthRT.setSize(w, h);
      const k = renderer.getPixelRatio() / 2;
      if (vp) { depthRT.viewport.set(vp[0] * k, vp[1] * k, vp[2] * k, vp[3] * k); depthRT.scissor.copy(depthRT.viewport); depthRT.scissorTest = true; }
      else { depthRT.viewport.set(0, 0, w, h); depthRT.scissorTest = false; }
      const prevOverride = scene.overrideMaterial, prevShadow = renderer.shadowMap.autoUpdate;
      batch.visible = false; scene.overrideMaterial = depthMat; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(depthRT); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
      scene.overrideMaterial = prevOverride; renderer.shadowMap.autoUpdate = prevShadow; batch.visible = true;
    },
  };
}
