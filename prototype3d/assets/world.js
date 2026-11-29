import * as THREE from 'three';
import { highQuality, shadeStageMaterial, refineForBend } from './stage-look.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/* =====================================================================
 *  배경: 사용자가 모델링한 메인게임_{도마,인덕션,오븐}_배경.blend 를 GLB 로 구운 것 (RecipeBeat_deploy/game/bg.js 기반).
 *   - Fixed        : 끝에 고정된 배경(냉장고/후드/벽/먼 활주로)
 *   - Seg_0..7     : 6m 짜리 길 조각(길 + 양옆 소품). 8개가 고리처럼 돌며 끝없이 이어짐
 *   - (오븐) Filament·Vermilion 열선 아치 8개: 원본 게임에서는 장면에 붙지 않던 노드. 여기서는 길과 같은 속도로 고리를 돌림
 *  Blender 좌표(x, y, z-up) → three(x, z, -y), 타격선(Beat_Hit)이 z=0.
 * ===================================================================== */
export const TL = 6, NSEG = 8, RING = TL * NSEG;
const HIT_Y = -0.35;                       // Beat_Hit 의 Blender y
const Z_LO = -38.35;                       // 고리에서 가장 먼 쪽 경계(중심 기준)
export const bz = (y) => -(y - HIT_Y);     // Blender y → 게임 z
const ARCH_PERIOD = 9.72 * 4;              // 아치 4개가 9.72m 간격으로 한 바퀴

export const hooks = { load: (loader, url) => loader.loadAsync(url) };   // 호스팅(아티팩트)에서는 .glb 대신 base64 모듈로 읽도록 교체

export function makeLoader() {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l;
}

function lin(c) { return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace); }

/* Blender Principled 값 표(meta.mats) → three 재질 */
function convertMaterial(old, info, style) {
  const name = old.name || '';
  const vertex = name.endsWith('#v');
  info = info || {};
  const glass = (info.trans || 0) > 0.2;
  const coat = info.coat || 0;
  const Ctor = ((coat > 0.05 || (highQuality && /Oat linen|Quilt seam/.test(name))) && !glass) ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Ctor({
    name,
    color: vertex ? new THREE.Color(1, 1, 1) : lin(info.color || [0.8, 0.8, 0.8]),
    roughness: THREE.MathUtils.clamp(info.rough ?? 0.6, 0.26, 1),   // 너무 매끈하면 하이라이트가 HalfFloat 범위를 넘어 화면에 흰 블록이 생김
    metalness: info.metal || 0,
    vertexColors: vertex,
  });
  if (Ctor === THREE.MeshPhysicalMaterial) { m.clearcoat = Math.min(1, coat * 1.4); m.clearcoatRoughness = 0.22; }
  if (!vertex && old.map) { m.map = old.map; m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8; }
  if (glass) {                                    // 투과(transmission)는 비싸서 반투명 유리로 대체
    m.transparent = true; m.opacity = THREE.MathUtils.clamp(0.52 - (info.trans || 0) * 0.34, 0.16, 0.5);
    m.depthWrite = false; m.roughness = Math.max(0.16, m.roughness * 0.8); m.envMapIntensity = 1.6; m.side = THREE.FrontSide;
  }
  const es = info.emS || 0;
  if (es > 0.05) {
    m.emissive = lin(info.em || [1, 1, 1]);
    m.emissiveIntensity = es * (style.emissiveBoost ?? 1);
    if (vertex) m.vertexColors = false;           // 발광체는 단색으로
    m.color = lin(info.color || [1, 1, 1]);
    m.userData.glow = true;
  }
  m.userData.zoneMat = true;
  return shadeStageMaterial(m);
}

export async function loadZone(name, url, metaUrl, style = {}) {
  const loader = makeLoader();
  const [gltf, meta] = await Promise.all([hooks.load(loader, url), fetch(metaUrl).then(r => r.json())]);
  const root = gltf.scene; root.name = 'Zone_' + name;
  const cache = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    const old = o.material, key = old.name;
    if (!cache.has(key)) cache.set(key, convertMaterial(old, meta.mats[key], style));
    o.material = cache.get(key);
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;   // 고리 이동 중 컬링 오류 방지
    o.geometry.computeBoundingSphere();
  });
  const byName = {}; root.children.forEach(c => { byName[c.name] = c; });
  const fixed = byName['Fixed'] || null;
  const segs = []; for (let i = 0; i < NSEG; i++) segs.push(byName['Seg_' + i]);
  if (new URLSearchParams(location.search).get('refine') !== '0') [...segs, fixed].forEach(s => s && refineForBend(s, s === fixed ? 2.4 : 1.6));          // 둥근 길에서 바닥이 직선으로 꺾여 보이지 않게 긴 삼각형만 잘게 나눔
  const arches = root.children.filter(c => /^(Filament|Vermilion)/.test(c.name));   // 오븐의 열선 아치
  // 카메라 / 앵커
  const c = meta.camera, f = c.fwd;
  const cam = {
    pos: new THREE.Vector3(c.pos[0], c.pos[2], bz(c.pos[1])),
    dir: new THREE.Vector3(f[0], f[2], -f[1]).normalize(),
    fov: c.fov,
  };
  const spawnZ = bz(meta.anchors.Ingredient_Spawn[1]);
  return { name, root, fixed, segs, arches, meta, cam, spawnZ, mats: [...cache.values()], dispose() { root.removeFromParent(); } };
}

/* 끝없이 돌아가는 길. zoneOf(arrivalSeconds) 가 곡 시간에 따른 구간 이름을 돌려준다. */
export class World {
  constructor(zones, zoneOf, speed) {
    this.zones = zones; this.zoneOf = zoneOf; this.speed = speed;
    this.group = new THREE.Group(); this.group.name = 'World'; this.group.position.z = HIT_Y;  // Blender 원본 좌표 → 타격선 기준
    this.slots = [];
    for (let r = 0; r < NSEG; r++) {
      const s = { r, z0: bz(zones[Object.keys(zones)[0]].meta.segCenters[r][1]), zone: null, z: 0, shown: null };
      this.slots.push(s);
    }
    this.fixedZone = null;
    this.arches = [];
    // 모든 구간을 한 번 붙여둔다(보이기만 토글)
    for (const zn in zones) {
      const Z = zones[zn];
      Z.fixed && (Z.fixed.visible = false, this.group.add(Z.fixed));
      Z.segs.forEach(g => { g.visible = false; this.group.add(g); });
      (Z.arches || []).forEach(a => { a.visible = false; this.group.add(a); this.arches.push({ node: a, zone: zn, z0: a.position.z + HIT_Y }); });
      Z.root.visible = true;
    }
  }
  /** off: 지나간 거리(m), t: 곡 시간 */
  update(off, t) {
    for (const s of this.slots) {
      const z = THREE.MathUtils.euclideanModulo(s.z0 + off - Z_LO, RING) + Z_LO;
      const wrap = z < s.z - 1;                  // 먼 쪽으로 되돌아감 → 새 구간 결정
      s.z = z;
      if (wrap || s.zone === null) s.zone = this.zoneOf(t + Math.max(0, -z) / this.speed);
      if (s.shown !== s.zone) {
        if (s.shown) this.zones[s.shown].segs[s.r].visible = false;
        this.zones[s.zone].segs[s.r].visible = true; s.shown = s.zone;
      }
      this.zones[s.zone].segs[s.r].position.z = z - HIT_Y;     // 그룹이 HIT_Y 만큼 밀려 있으므로 보정
    }
    for (const a of this.arches) {                            // 아치도 같은 속도로 한 바퀴씩 돌며, 도착 시점이 그 구간일 때만 보임
      const z = THREE.MathUtils.euclideanModulo(a.z0 + off - Z_LO, ARCH_PERIOD) + Z_LO;
      a.node.position.z = z - HIT_Y;
      a.node.visible = this.zoneOf(t + Math.max(0, -z) / this.speed) === a.zone;
    }
  }
  setFixed(zn) {
    if (this.fixedZone === zn) return; this.fixedZone = zn;
    for (const k in this.zones) if (this.zones[k].fixed) this.zones[k].fixed.visible = (k === zn);
  }
  /** 가까운 조각만 그림자를 만든다(그림자 맵 비용 절감) */
  updateShadows() {
    for (const s of this.slots) {
      const g = this.zones[s.zone].segs[s.r], on = s.z > -17 && s.z < 12;
      if (g.userData.cast !== on) { g.userData.cast = on; g.traverse(o => { if (o.isMesh) o.castShadow = on; }); }
    }
  }
}
