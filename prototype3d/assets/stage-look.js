// Stage-only lighting. Colors supplied as sRGB are converted once to linear light.
import * as THREE from 'three';
import { Effect, BlendFunction, EffectAttribute } from 'postprocessing';

export const highQuality = (() => {
  const requested = new URLSearchParams(location.search).get('q');
  if (requested === 'high' || requested === 'low') return requested === 'high';
  return !matchMedia('(pointer:coarse)').matches;
})();

// 둥근 길(curved world): 판정선에서 BEND.start m 뒤부터 BEND.len m 구간에 걸쳐 길이 부드러운 S자(양 끝 기울기 0)로 아래로(bend, m) / 옆으로(bendx, m) 휘고,
// 그 뒤는 일정하게 내려앉아 끝 배경(냉장고·후드)이 통째로 같이 가라앉음. 월드 재질은 정점 셰이더에서, 노트·밀대는 같은 식(bendY/bendX)으로 위치를 옮긴다.
const _q = new URLSearchParams(location.search);
export const BEND = { v: +(_q.get('bend') ?? 1), x: +(_q.get('bendx') ?? 0), start: 3, len: 19 };
const _ss = z => { const u = Math.min(1, Math.max(0, (-z - BEND.start) / BEND.len)); return u * u * (3 - 2 * u); };
export const bendY = z => -BEND.v * _ss(z);
export const bendX = z => BEND.x * _ss(z);

/* 바닥 같은 긴 삼각형은 정점이 양 끝에만 있어 휘어도 직선으로 꺾여 보이므로, z 방향으로 maxLen m 보다 긴 삼각형만 잘게 나눈다.
   짧은 삼각형은 typed array 통째 복사(빠름), 긴 삼각형만 JS 로 재귀 분할한다. */
export function refineForBend(root, maxLen = 1.6) {
  root.updateMatrixWorld(true);
  const done = new Map(), a = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    if (done.has(o.geometry)) { o.geometry = done.get(o.geometry); return; }
    const src = o.geometry, M = o.matrixWorld;
    const ng = src.index ? src.toNonIndexed() : src;                 // 정점 3개씩 한 삼각형
    const P = ng.attributes.position, nTri = P.count / 3, wz = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) wz[i] = a.fromBufferAttribute(P, i).applyMatrix4(M).z;
    const longTri = [];
    for (let t = 0; t < nTri; t++) {
      const z0 = wz[t * 3], z1 = wz[t * 3 + 1], z2 = wz[t * 3 + 2];
      if (Math.max(z0, z1, z2) - Math.min(z0, z1, z2) > maxLen) longTri.push(t);
    }
    if (!longTri.length) { done.set(src, src); return; }
    const names = Object.keys(ng.attributes), at = names.map(k => ng.attributes[k]);
    const vert = i => at.map(A => { const r = []; for (let c = 0; c < A.itemSize; c++) r.push(A.array[i * A.itemSize + c]); return r; });
    const mid = (u, v) => u.map((r, k) => r.map((x, c) => (x + v[k][c]) / 2));
    const zOf = v => { a.set(v[0][0], v[0][1], v[0][2]).applyMatrix4(M); return a.z; };
    const gen = [];                                                  // 분할로 생긴 삼각형들(정점별 속성 배열)
    for (const t of longTri) {                                       // 변마다 중점을 잡아 1→4 로 쪼갬(z 폭이 maxLen 이하가 될 때까지, 최대 3단계 = 64개)
      const stack = [[vert(t * 3), vert(t * 3 + 1), vert(t * 3 + 2), 0]];
      while (stack.length) {
        const tri = stack.pop(), z = [zOf(tri[0]), zOf(tri[1]), zOf(tri[2])];
        if (Math.max(z[0], z[1], z[2]) - Math.min(z[0], z[1], z[2]) <= maxLen || tri[3] >= 3) { gen.push(tri); continue; }
        const [A, B, C] = tri, ab = mid(A, B), bc = mid(B, C), ca = mid(C, A), d = tri[3] + 1;
        stack.push([A, ab, ca, d], [ab, B, bc, d], [ca, bc, C, d], [ab, bc, ca, d]);
      }
    }
    const isLong = new Uint8Array(nTri); for (const t of longTri) isLong[t] = 1;
    const keep = nTri - longTri.length, total = (keep + gen.length) * 3;
    const g = new THREE.BufferGeometry();
    names.forEach((k, ai) => {
      const A = at[ai], size = A.itemSize, arr = new A.array.constructor(total * size); let w = 0, run = -1;
      for (let t = 0; t <= nTri; t++) {                              // 연속된 짧은 삼각형 구간을 통째로 복사
        if (t < nTri && !isLong[t]) { if (run < 0) run = t; continue; }
        if (run >= 0) { arr.set(A.array.subarray(run * 3 * size, t * 3 * size), w); w += (t - run) * 3 * size; run = -1; }
      }
      for (const tri of gen) for (let q = 0; q < 3; q++) for (let c = 0; c < size; c++) arr[w++] = tri[q][ai][c];
      g.setAttribute(k, new THREE.BufferAttribute(arr, size, A.normalized));
    });
    g.userData = { ...src.userData }; g.computeBoundingSphere();
    done.set(src, g); o.geometry = g;
  });
}

const palettes = {
  board: { air: 0xcfdcc0, rim: 0xffde9c, shadow: 0x8b80a8, density: .012, falloff: .15, edge: .16, mistStart: 8, sun: [-8, 12, 2], fill: [7, 5, -10] },
  stove: { air: 0x8198c7, rim: 0x6be1ff, shadow: 0x57778e, density: .038, falloff: .16, edge: .27, mistStart: 5, sun: [-7, 10, 4], fill: [8, 6, -12] },
  oven: { air: 0xffc291, rim: 0xffa257, shadow: 0x956575, density: .032, falloff: .09, edge: .24, mistStart: 5, sun: [-5, 12, -1], fill: [7, 7, -12] }
};
const state = {
  stageAir: new THREE.Uniform(new THREE.Color()), stageRim: new THREE.Uniform(new THREE.Color()),
  stageShadow: new THREE.Uniform(new THREE.Color()), stageAirParams: new THREE.Uniform(new THREE.Vector4())
};
state.stageWeights = new THREE.Uniform(new THREE.Vector3(1,0,0));
window.__stage = state;   // 디버그: 콘솔에서 __stage.stageBend.value.set(v, x, start, max) 로 휘어짐을 실시간 조절
state.stageBend = new THREE.Uniform(new THREE.Vector4(BEND.v, BEND.x, BEND.start, BEND.len));
state.stageArches = new THREE.Uniform(new THREE.Vector4(1e3,1e3,1e3,1e3));
const weights = {board:new THREE.Vector3(1,0,0), stove:new THREE.Vector3(0,1,0), oven:new THREE.Vector3(0,0,1)};
// The filaments follow the existing world animation. Sample their transforms after the world update.
export function updateHeatSources(world) {
  const centers = state.stageArches.value;
  let i=0;
  for(const arch of world.arches){
    if(!arch.node.name.startsWith('Filament') || i===4)continue;
    centers.setComponent(i++,arch.node.visible ? arch.node.position.z+world.group.position.z : 1e3);
  }
}
const color = new THREE.Color(), point = new THREE.Vector3(), params = new THREE.Vector4();
function updatePalette(p, k) {
  state.stageAir.value.lerp(color.setHex(p.air), k);
  state.stageRim.value.lerp(color.setHex(p.rim), k);
  state.stageShadow.value.lerp(color.setHex(p.shadow), k);
  state.stageAirParams.value.lerp(params.set(p.density, p.falloff, p.edge, p.mistStart), k);
}
updatePalette(palettes.board, 1);
export function updateStageLook(zone, k, sun, fill) {
  const p = palettes[zone];
  updatePalette(p, k);
  state.stageWeights.value.lerp(weights[zone],k);
  sun.position.lerp(point.fromArray(p.sun), k);
  fill.position.lerp(point.fromArray(p.fill), k);
}

const lighting = `
  vec3 stageUp = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz);
  float top = dot(normal,stageUp);
  float edge = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  float low = exp(-max(stageWorld.y,0.)*.85);
  vec3 shaded = outgoingLight * mix(vec3(1.), .78 + .24 * stageShadow,
                                    low * (1.-smoothstep(-.6,.6,top)));
  shaded += stageRim * edge * stageAirParams.z * (.27 + .73*smoothstep(-.6,.8,top))
            * (.32 + .68*sqrt(max(diffuseColor.rgb,vec3(0.))));
  // Midpoint height integration of an exponential density field along the view ray.
  vec3 ray = stageWorld-cameraPosition;
  float distanceInAir = max(length(ray)-stageAirParams.w,0.);
  float heightDensity = exp(-stageAirParams.y * max(0.,(stageWorld.y+cameraPosition.y)*.5));
  float fogAmount = 1.-exp(-distanceInAir * stageAirParams.x * (.4+.6*heightDensity));
  vec3 direction = normalize(ray);
  float sunScatter = pow(max(dot(direction,normalize(vec3(-.32,.32,-1.))),0.),12.);
  vec3 scattered = stageAir * (.79 + .22 * smoothstep(-.20,.45,direction.y))
                   + .24 * stageRim * sunScatter;
  // Integrate a soft fixture lobe where the eye ray crosses the fixed hood/fridge.
  // Stop at the first surface, so a prop in front of the lamp occludes the shaft.
  vec3 lampAir=vec3(0.);
  if(direction.z<-.15){
    float hoodT=(-17.7-cameraPosition.z)/direction.z;
    vec3 hood=cameraPosition+hoodT*direction;
    float drop=4.15-hood.y;
    float lateral=(abs(hood.x)-1.68)/(.28+.24*clamp(drop,0.,5.));
    float cone=exp(-lateral*lateral);
    cone*=smoothstep(-.22,.24,drop)*(1.-smoothstep(.3,4.25,drop));
    lampAir+=vec3(1.,.62,.32)*cone*.37*stageWeights.y*smoothstep(hoodT-1.,hoodT+1.,length(ray));
    float fridgeT=(-22.-cameraPosition.z)/direction.z;
    vec3 fridge=cameraPosition+direction*fridgeT;
    float opening=exp(-dot(pow(abs((fridge.xy-vec2(0.,4.1))/vec2(2.7,3.6)),vec2(4.)),vec2(1.)));
    lampAir+=vec3(1.,.61,.25)*opening*.29*stageWeights.x*smoothstep(fridgeT-2.8,fridgeT+1.,length(ray));
  }
  // Irradiance of the moving arch on nearby surfaces, in world space.
  if(stageWeights.z>.005){
    vec4 gap=abs(stageWorld.zzzz-stageArches);
    float axial=min(min(gap.x,gap.y),min(gap.z,gap.w));
    float radial=abs(length(vec2(stageWorld.x,stageWorld.y*.98))-6.0);
    float heat=exp(-.42*axial*axial-.65*radial*radial);
    shaded+=stageWeights.z*heat*vec3(1.,.245,.052)*(.1+.85*diffuseColor.rgb);
  }
  outgoingLight = mix(shaded,scattered,clamp(fogAmount,0.,.94))+lampAir;
`;

export function stageLocal(pal) {   // 시작 화면 전용: 게임 월드의 전역 uniform(휘어짐·구간 색)과 분리된 개인 uniform
  const c = hex => new THREE.Uniform(new THREE.Color(hex));
  return { stageAir: c(pal.air), stageRim: c(pal.rim), stageShadow: c(pal.shadow),
    stageAirParams: new THREE.Uniform(new THREE.Vector4(pal.density, pal.falloff, pal.edge, pal.mistStart)),
    stageWeights: new THREE.Uniform(new THREE.Vector3(0, 0, 0)), stageBend: new THREE.Uniform(new THREE.Vector4(0, 0, 3, 19)),
    stageArches: new THREE.Uniform(new THREE.Vector4(1e3, 1e3, 1e3, 1e3)) };
}

export function shadeStageMaterial(m, local = null) {
  const name = m.name.replace(/#v$/, '');
  if (m.isMeshPhysicalMaterial) {
    if (/Oat linen|Quilt seam/.test(name)) {
      m.sheen = .46; m.sheenColor.setHex(0xe8ad82); m.sheenRoughness = .83;
      m.clearcoat = 0;
    }
    m.clearcoatRoughness = /oak|trim/i.test(name) ? .36 : .22;
    if (/Tomato|Radish|Celadon|Enamel|Porcelain/.test(name)) m.clearcoat = Math.max(m.clearcoat,.36);
  }
  if (/Olive ground|Palm wall|Sage shade/.test(name)) m.roughness=.78;
  if (/Oven floor|Terracotta/.test(name)) m.roughness=Math.max(m.roughness,.43);
  if (/Glass hob/.test(name)) { m.roughness = .19; m.envMapIntensity = .43; m.color.multiplyScalar(.67); }
  if (/Hot filament|Vermilion/.test(name)) {
    const core = name.startsWith('Hot');
    m.emissive.setHex(core ? 0xff822f : 0xec491a);
    m.emissiveIntensity = core ? 4.2 : 1.35; m.color.setHex(core ? 0xf79450 : 0xbc4c28);
    m.userData.glow = true;
  }
  if (/Blue fire|Cyan wire/.test(name)) {
    m.emissive.setHex(name==='Blue fire' ? 0x2169ff : 0x36bfff);
    m.emissiveIntensity *= 1.35;
  }
  m.fog = false;
  const encode = !local && highQuality && !m.transparent;
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,local || state);
    shader.vertexShader = 'varying vec3 stageWorld; uniform vec4 stageBend;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 sbW=(modelMatrix*vec4(transformed,1.)).xyz; float sbU=clamp((-sbW.z-stageBend.z)/stageBend.w,0.,1.); float sbS=sbU*sbU*(3.-2.*sbU); transformed+=inverse(mat3(modelMatrix))*vec3(stageBend.y*sbS,-stageBend.x*sbS,0.); }')
      .replace('#include <project_vertex>', '#include <project_vertex>\nstageWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 stageWorld; uniform vec3 stageAir,stageRim,stageShadow,stageWeights; uniform vec4 stageAirParams,stageArches;\n'
      + shader.fragmentShader.replace('#include <opaque_fragment>', lighting+'\n#include <opaque_fragment>');
    // Encode positive view depth only for opaque scenery. Gameplay coverage stays at its native alpha.
    if (encode) shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
       '#include <dithering_fragment>\ngl_FragColor.a=.06+.35*vViewPosition.z/(16.+vViewPosition.z);');
  };
  m.customProgramCacheKey = () => local ? 'stage-air-local-v1' : encode ? 'stage-air-depth-bend-v4' : 'stage-air-bend-v4';
  return m;
}

// Four symmetric neighbours reuse color and depth from the existing HDR attachment.
// The central lane, judgment marks and untagged meshes always use the exact center color.
export class StageFocus extends Effect {
  constructor() {
    super('StageFocus', `
      vec3 finiteColor(vec3 c){
        bvec3 invalid=equal(floatBitsToUint(c)&uvec3(0x7f800000u),uvec3(0x7f800000u));
        return clamp(mix(c,vec3(0.),invalid),0.,6.);
      }
      bool isStage(float a){return a>=.06 && a<.409;}
      float stageZ(float a){return 16.*(a-.06)/max(.41-a,.001);}
      void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
        vec3 base=finiteColor(inputColor.rgb);
        outputColor=vec4(base,1.);
        if(!isStage(inputColor.a))return;
        float d=stageZ(inputColor.a);
        float corridor=mix(.49,.065,smoothstep(.06,.68,uv.y));
        if(abs(uv.x-.5)<corridor)return;
        float farBlur=smoothstep(10.,39.,d);
        float nearEdge=(1.-smoothstep(2.5,8.,d))*smoothstep(.26,.47,abs(uv.x-.5));
        float blurred=max(farBlur,.32*nearEdge);
        vec2 radius=texelSize*clamp(resolution.y/720.,.70,2.)*mix(3.6,2.4,blurred);
        float w=1.;vec3 sum=base;vec4 dz=vec4(0.);
        for(int i=0;i<4;i++){
          vec2 offset=i==0?vec2(1.,.38):i==1?vec2(-1.,-.38):i==2?vec2(-.38,1.):vec2(.38,-1.);
          vec4 s=texture2D(inputBuffer,uv+radius*offset);
          if(!isStage(s.a))continue;
          float delta=d-stageZ(s.a);
          float support=1.-smoothstep(.10+d*.008,.7+d*.035,abs(delta));
          sum+=finiteColor(s.rgb)*support;w+=support;
          dz[i]=clamp(delta,-.45,.45)*(1.-smoothstep(.48,1.1,abs(delta)));
        }
        float cavity=clamp(max(dz.x+dz.y,dz.z+dz.w)*2.8,0.,1.);
        outputColor=vec4(mix(base,sum/w,.87*blurred)*(vec3(1.)-vec3(.18,.14,.09)*cavity),1.);
      }`, {attributes:EffectAttribute.CONVOLUTION, blendFunction:BlendFunction.NORMAL});
  }
}
