// 메뉴 주방 창밖 야외: 바람에 흔들리는 잔디 + 몽글몽글한 나무·덤불 + 잔디 속 작은 꽃
//
// 참고한 공개 기법들(코드를 가져오지 않고 방식만 따름):
//  - 잔디: 인스턴싱한 가는 잎 한 장에 높이별 색 그라데이션 + 위로 갈수록 휘는 바람(사인 겹침 + 천천히 지나가는 돌풍 띠).
//    법선을 위쪽으로 눕혀 잔디밭이 한 덩어리처럼 부드럽게 빛을 받게 한다 (Ghost of Tsushima GDC 2021 잔디 발표, al-ro "Grass" 데모, three.js 커뮤니티 잔디 셰이더들)
//  - 나무: 잎 무더기 그림을 붙인 카드를 늘 카메라를 보게 세우고, 법선을 '무더기 중심에서 바깥' 방향으로 줘서
//    둥글고 폭신한 지브리풍 수관을 만든다 (Unity/Godot "fluffy stylized tree" 기법, Bruno Simon·Dave Miller 등의 three.js 재현)
//  - 그림자: 잎 카드는 그림자를 안 만들고, 수관 안쪽 울퉁불퉁한 구체가 대신 그림자를 드리운다
//
// 화면에 안 보이는 곳(인덕션 반사 거울 카메라)에선 안 그리도록 잔디·잎은 레이어 1에 둔다.
export const OUTDOOR_LAYER = 1;

export function buildOutdoor(THREE, scene, {high = true, wallX = -3.3} = {}) {
  const time = {value: 0};
  const root = new THREE.Group(); root.name = 'Outdoor garden'; scene.add(root);
  const rand = mulberry32(20261204);
  const R = (a, b) => a + (b - a) * rand();

  // ── 땅: 잔디 사이로 보이는 짙은 흙·풀빛(넓은 얼룩으로 단조롭지 않게) ─────────────
  const AREA = {x0: -22, x1: wallX, z0: -22, z1: 16};
  const groundMat = new THREE.MeshStandardMaterial({color: 0x4c6a33, roughness: 1, metalness: 0});
  groundMat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vGW;\n' + NOISE_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float n = fbm(vGW.xz * .45), m = fbm(vGW.xz * 2.3 + 7.);
        diffuseColor.rgb *= mix(.72, 1.12, n) * mix(.9, 1.06, m);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .25, .14), smoothstep(.62, .8, fbm(vGW.xz * .8 + 3.)) * .45);   // 흙이 살짝 드러난 곳
        diffuseColor.rgb *= mix(.62, 1., smoothstep(0., .45, vGW.x < ${wallX.toFixed(2)} ? ${wallX.toFixed(2)} - vGW.x : 1.)); }`);   // 벽 바로 밑은 그늘져 어둡게
  };
  groundMat.customProgramCacheKey = () => 'garden-ground';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(AREA.x1 - AREA.x0, AREA.z1 - AREA.z0), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set((AREA.x0 + AREA.x1) / 2, .006, (AREA.z0 + AREA.z1) / 2);
  ground.receiveShadow = true; ground.name = 'Garden ground'; root.add(ground);

  // ── 잔디 ─────────────────────────────────────────────────────
  const trees = [   // x, z, 크기, 색조(0 기본 · +노란빛 · -푸른빛). 화면에 보이는 창밖은 벽 가까운 좁은 띠라, 수관이 왼쪽 위 모서리에 걸치게 벽 가까이 둔다
    {x: -4.95, z: -3.5, s: .85, hue: .15}, {x: -5.4, z: -7.0, s: .95, hue: -.4}, {x: -4.7, z: -.5, s: .7, hue: .55},
    {x: -6.2, z: 2.2, s: .9, hue: -.2}, {x: -7.6, z: -4.8, s: 1.25, hue: .3}, {x: -8.4, z: -.8, s: 1.15, hue: -.5},
    {x: -4.9, z: -10.6, s: 1.1, hue: .4}, {x: -9.5, z: -9.5, s: 1.4, hue: 0},
  ];
  const bushes = [];
  for (let z = -10.5; z < 4.5; z += R(.9, 1.5)) bushes.push({x: wallX - R(.45, .75), z, s: R(.32, .5), hue: R(-.6, .7)});   // 창 아래 벽을 따라 줄지은 덤불
  for (let i = 0; i < 9; i++) bushes.push({x: R(-12, -4.4), z: R(-12, 5), s: R(.4, .75), hue: R(-.6, .6)});

  {
    const bladeSeg = 4, verts = [], uvs = [], idx = [];
    for (let i = 0; i <= bladeSeg; i++) {
      const t = i / bladeSeg, w = i === bladeSeg ? 0 : .5 * (1 - Math.pow(t, 1.6));
      if (i === bladeSeg) { verts.push(0, t, 0); uvs.push(.5, t); }
      else { verts.push(-w, t, 0, w, t, 0); uvs.push(0, t, 1, t); }
    }
    for (let i = 0; i < bladeSeg - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const last = (bladeSeg - 1) * 2; idx.push(last, last + 1, last + 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(verts.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    geo.setIndex(idx);
    // 촘촘함: 화면에 크게 보이는 창 가까이를 가장 빽빽하게, 멀수록 듬성듬성(어차피 작게 보인다)
    // 화면 왼쪽 끝이 땅에 닿는 선(앞 (-4.14, 2.67) ~ 뒤 (-8.46, -8.85)) 바깥과 화면 위쪽(z < -8.9) 너머는 안 심는다
    const DENS = high ? 2600 : 900, leftEdge = z => -4.14 + (z - 2.67) * .375 - .5;
    const off = [], shape = [];
    const zone = {x0: -9, x1: wallX - .02, z0: -9.6, z1: 3.3};
    const n = Math.round((zone.x1 - zone.x0) * (zone.z1 - zone.z0) * DENS);
    for (let i = 0; i < n; i++) {
      const x = R(zone.x0, zone.x1), z = R(zone.z0, zone.z1);
      if (x < leftEdge(z)) continue;
      if (trees.some(t => (x - t.x) ** 2 + (z - t.z) ** 2 < (.16 * t.s) ** 2)) continue;   // 줄기 자리는 비운다
      const tall = Math.pow(rand(), 1.6);
      off.push(x, z, rand());
      shape.push(.1 + tall * .2, R(.03, .055), R(0, Math.PI * 2), R(.08, .42));
    }
    geo.setAttribute('iOff', new THREE.InstancedBufferAttribute(new Float32Array(off), 3));
    geo.setAttribute('iShape', new THREE.InstancedBufferAttribute(new Float32Array(shape), 4));
    geo.instanceCount = off.length / 3;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(-6, 0, -3), 9);
    const mat = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .78, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .55});
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = time;
      sh.vertexShader = `uniform float uTime; attribute vec3 iOff; attribute vec4 iShape; varying float vGH; varying float vGR; varying vec2 vGW;\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3(sin(iShape.z) * .35, 1., cos(iShape.z) * .35));`)
        .replace('#include <begin_vertex>', `
          float h = position.y, H = iShape.x;
          vec3 p = vec3(position.x * iShape.y, h * H, 0.);
          p.z += iShape.w * h * h * H;                                    // 잎이 끝으로 갈수록 앞으로 휜다
          float c = cos(iShape.z), s = sin(iShape.z);
          p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
          vec2 q = iOff.xy;
          float gust = smoothstep(-.2, 1., sin(dot(q, vec2(.32, .18)) - uTime * 1.15)) * .9;   // 비스듬히 지나가는 돌풍 띠
          float w = sin(uTime * 1.9 + q.x * 1.3 + q.y * .7 + iOff.z * 6.28) * .35 + sin(uTime * 3.3 + q.x * 3.1 - q.y * 2.3) * .15 + gust;
          float bend = h * h * H;
          p.x -= w * bend * .55; p.z += w * bend * .22; p.y -= abs(w) * bend * .12;
          vec3 transformed = p + vec3(q.x, 0., q.y);
          vGH = h; vGR = iOff.z; vGW = q;`);
      sh.fragmentShader = `varying float vGH; varying float vGR; varying vec2 vGW;\n` + NOISE_GLSL + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float patchy = fbm(vGW * .38), dry = smoothstep(.55, .85, fbm(vGW * .9 + 11.));
            vec3 base = vec3(.10, .17, .055), mid = vec3(.26, .42, .12), tip = mix(vec3(.55, .70, .25), vec3(.42, .62, .22), patchy);
            tip = mix(tip, vec3(.70, .70, .36), dry * .55);                                       // 군데군데 볕에 바랜 끝
            vec3 col = mix(base, mid, smoothstep(0., .45, vGH));
            col = mix(col, tip, smoothstep(.35, 1., vGH));
            diffuseColor.rgb = col * (.82 + .36 * vGR) * mix(.82, 1.08, patchy); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * .14 * smoothstep(.55, 1., vGH);`);   // 잎 끝이 햇빛에 비쳐 살짝 밝게(투과광 흉내)
    };
    mat.customProgramCacheKey = () => 'garden-grass';
    const grass = new THREE.Mesh(geo, mat);
    grass.frustumCulled = false; grass.receiveShadow = true; grass.castShadow = false; grass.name = 'Garden grass';
    grass.layers.set(OUTDOOR_LAYER); root.add(grass);
  }

  // ── 잎 무더기 텍스처(카드에 붙일 그림): 끝이 뾰족한 잎 스무 장 남짓을 둥글게 겹친다 ──
  const leafTex = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const r2 = mulberry32(7);
    const leaf = (x, y, len, wid, ang, shade) => {
      g.save(); g.translate(x, y); g.rotate(ang);
      g.beginPath(); g.moveTo(0, -len / 2); g.quadraticCurveTo(wid, 0, 0, len / 2); g.quadraticCurveTo(-wid, 0, 0, -len / 2); g.closePath();
      const v = Math.round(255 * shade); g.fillStyle = `rgb(${v},${v},${v})`; g.fill();
      g.strokeStyle = `rgba(0,0,0,.18)`; g.lineWidth = 1.5; g.stroke();
      g.beginPath(); g.moveTo(0, -len * .4); g.lineTo(0, len * .4); g.strokeStyle = `rgba(255,255,255,.18)`; g.lineWidth = 1.2; g.stroke();
      g.restore();
    };
    for (let i = 0; i < 26; i++) {
      const a = r2() * Math.PI * 2, d = Math.sqrt(r2()) * S * .3;
      leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * (.2 + r2() * .1), S * (.07 + r2() * .035), a + Math.PI / 2 + (r2() - .5) * .9, .62 + r2() * .38);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();

  // ── 수관(잎 카드 + 그림자용 안쪽 구체) ─────────────────────────────
  const leafMat = new THREE.MeshStandardMaterial({map: leafTex, vertexColors: true, alphaTest: .45, side: THREE.DoubleSide, roughness: .72, metalness: 0, envMapIntensity: .7});
  leafMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime; attribute vec2 aCorner; attribute vec3 aCard; varying float vLeafRim;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = aCard.z;                                                 // 카드마다 다른 위상으로 살랑
        transformed.x += sin(uTime * 1.3 + ph) * .025 * aCard.y + sin(uTime * .55 + position.z * .4) * .04 * aCard.y;
        transformed.z += cos(uTime * 1.1 + ph * 1.7) * .02 * aCard.y;`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
        float cr = cos(aCard.x), sr = sin(aCard.x);
        mvPosition.xy += mat2(cr, sr, -sr, cr) * aCorner * aCard.y;          // 늘 카메라를 보는 카드
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLeafRim = 1. - abs(dot(normalize(transformedNormal), normalize(-mvPosition.xyz)));');
    sh.fragmentShader = 'varying float vLeafRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * (.1 + .35 * pow(vLeafRim, 3.));`);   // 가장자리가 햇빛에 비치는 느낌
  };
  leafMat.customProgramCacheKey = () => 'garden-leaf-card';
  const coreMat = new THREE.MeshStandardMaterial({color: 0x2c4a22, roughness: .9, metalness: 0});
  const barkMat = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .92, metalness: 0});

  const PAL = {   // 잎 색(밝은 겉 · 가운데 · 그늘 속)
    light: new THREE.Color('#9cc95f'), mid: new THREE.Color('#5f9a3e'), deep: new THREE.Color('#2f5a2a'),
    warm: new THREE.Color('#c4cf5a'), cool: new THREE.Color('#4f9a6a'),
  };
  const cards = {pos: [], corner: [], card: [], normal: [], uv: [], color: [], index: []};
  const cores = [], barks = [];
  const tmpC = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);

  function canopy(center, blobs, scale, hue, density = 1) {
    // blobs: [dx, dy, dz, r] (scale 1 기준)
    const top = Math.max(...blobs.map(b => b[1] + b[3])), bot = Math.min(...blobs.map(b => b[1] - b[3]));
    for (const [dx, dy, dz, r0] of blobs) {
      const r = r0 * scale, c = new THREE.Vector3(center.x + dx * scale, center.y + dy * scale, center.z + dz * scale);
      // 그림자용 울퉁불퉁 구체
      const core = new THREE.IcosahedronGeometry(r * .8, 3), P = core.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 + .14 * Math.sin(v.x * 9 / r + c.x) * Math.sin(v.y * 8 / r + c.z) * Math.sin(v.z * 7 / r); v.multiplyScalar(k); P.setXYZ(i, v.x, v.y, v.z); }
      core.translate(c.x, c.y, c.z); core.computeVertexNormals(); cores.push(core);
      const n = Math.round(150 * r0 * r0 * density / .5 + 30);
      for (let i = 0; i < n; i++) {
        // 위쪽에 더 많이(빛 받는 쪽이 풍성하게)
        const d = new THREE.Vector3(R(-1, 1), R(-.6, 1.2), R(-1, 1)).normalize();
        const depth = Math.pow(rand(), .45);                                 // 1 = 겉, 0 = 속
        const p = c.clone().addScaledVector(d, r * (.45 + .55 * depth));
        const nrm = d.clone().multiplyScalar(.75).add(p.clone().sub(center).normalize().multiplyScalar(.25)).normalize();   // 무더기 + 나무 전체의 둥근 법선
        const hY = (p.y - (center.y + bot * scale)) / ((top - bot) * scale);  // 수관 안 높이 0..1
        const lit = THREE.MathUtils.clamp(.35 + .45 * d.y + .25 * hY, 0, 1) * (.55 + .45 * depth);
        tmpC.copy(PAL.deep).lerp(PAL.mid, Math.min(1, lit * 1.4)).lerp(PAL.light, Math.max(0, lit - .55) * 1.6);
        tmpC.lerp(hue > 0 ? PAL.warm : PAL.cool, Math.abs(hue) * .35 * lit);
        tmpC.offsetHSL(R(-.012, .012), R(-.05, .05), R(-.035, .035));
        const size = r * R(.42, .62), rot = R(0, Math.PI * 2), ph = R(0, 6.28), base = cards.pos.length / 3;
        for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          cards.pos.push(p.x, p.y, p.z); cards.corner.push(cx, cy); cards.card.push(rot, size, ph);
          cards.normal.push(nrm.x, nrm.y, nrm.z); cards.uv.push((cx + 1) / 2, (cy + 1) / 2); cards.color.push(tmpC.r, tmpC.g, tmpC.b);
        }
        cards.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  function trunk(x, z, s, height, lean) {
    // 굽은 줄기 + 가지 두 개. 아래는 짙은 갈색, 위로 갈수록 살짝 밝게
    const parts = [];
    const seg = (a, b, r0, r1) => {
      const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
      const g = new THREE.CylinderGeometry(r1, r0, len, 12, 6, false);
      const P = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 + .08 * Math.sin(Math.atan2(v.z, v.x) * 5 + v.y * 6); P.setX(i, v.x * k); P.setZ(i, v.z * k); }
      g.translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())); g.translate(a.x, a.y, a.z);
      parts.push(g);
    };
    const b0 = new THREE.Vector3(x, -.05, z), b1 = new THREE.Vector3(x + lean * .35, height * .55, z + lean * .1), b2 = new THREE.Vector3(x + lean * .6, height, z - lean * .15);
    seg(b0, b1, .17 * s, .12 * s); seg(b1, b2, .12 * s, .07 * s);
    seg(b1, b1.clone().add(new THREE.Vector3(-.55, .62, .35).multiplyScalar(s)), .07 * s, .035 * s);
    seg(b1.clone().lerp(b2, .4), b1.clone().lerp(b2, .4).add(new THREE.Vector3(.5, .55, -.3).multiplyScalar(s)), .06 * s, .03 * s);
    // 뿌리 퍼짐
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .4; seg(new THREE.Vector3(x + Math.cos(a) * .2 * s, -.04, z + Math.sin(a) * .2 * s), new THREE.Vector3(x, .32 * s, z), .06 * s, .1 * s); }
    for (const g of parts) {
      const P = g.attributes.position, col = [];
      for (let i = 0; i < P.count; i++) { const t = THREE.MathUtils.clamp(P.getY(i) / height, 0, 1); col.push(.22 + .1 * t, .14 + .06 * t, .08 + .04 * t); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      barks.push(g);
    }
  }

  for (const t of trees) {
    const height = 1.9 * t.s, lean = R(-.25, .25);
    trunk(t.x, t.z, t.s, height, lean);
    const c = new THREE.Vector3(t.x + lean * .6, height + .55 * t.s, t.z - lean * .15);
    const blobs = [[0, .15, 0, 1.0], [.75, -.2, .25, .7], [-.7, -.15, -.2, .72], [.15, .75, -.1, .7], [-.25, -.3, .7, .6], [.3, -.25, -.7, .62], [-.45, .55, .45, .55]];
    canopy(c, blobs, t.s, t.hue);
  }
  for (const b of bushes) {
    const c = new THREE.Vector3(b.x, b.s * .55, b.z);
    canopy(c, [[0, 0, 0, 1], [.7, -.2, .3, .7], [-.65, -.25, -.25, .72], [.1, .35, -.5, .6]], b.s, b.hue, 1.4);
  }

  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cards.pos, 3));
    geo.setAttribute('aCorner', new THREE.Float32BufferAttribute(cards.corner, 2));
    geo.setAttribute('aCard', new THREE.Float32BufferAttribute(cards.card, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(cards.normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cards.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cards.color, 3));
    geo.setIndex(cards.index);
    geo.computeBoundingSphere(); geo.boundingSphere.radius += 2;
    const leaves = new THREE.Mesh(geo, leafMat);
    leaves.name = 'Garden leaves'; leaves.castShadow = false; leaves.receiveShadow = true; leaves.layers.set(OUTDOOR_LAYER); root.add(leaves);
  }
  const merge = (list, mat, name) => {
    const geos = list.map(g => g.index ? g.toNonIndexed() : g);
    for (const g of geos) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    const out = mergeBuffers(THREE, geos); const m = new THREE.Mesh(out, mat); m.name = name; m.castShadow = m.receiveShadow = true; root.add(m); return m;
  };
  merge(cores, coreMat, 'Garden canopy cores');
  for (const g of barks) g.computeVertexNormals();
  merge(barks, barkMat, 'Garden trunks');

  // ── 잔디 속 작은 꽃(흰·노랑·연분홍) ───────────────────────────────
  {
    const petal = new THREE.CylinderGeometry(.028, .02, .012, 6);
    const n = high ? 700 : 250, flowers = new THREE.InstancedMesh(petal, new THREE.MeshStandardMaterial({roughness: .6, metalness: 0, emissive: 0xffffff, emissiveIntensity: .08}), n);
    const cols = ['#fffaf0', '#fff3c4', '#ffd6e0', '#fffaf0', '#f6e27a'].map(c => new THREE.Color(c));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      // 무리 지어 핀다
      const cl = Math.floor(rand() * 26), cx = -3.8 - ((cl * 7.31) % 1) * 7, cz = -11 + ((cl * 3.77) % 1) * 15.5;
      const x = Math.min(wallX - .1, cx + R(-.7, .7)), z = cz + R(-.7, .7), sc = R(.7, 1.3);
      e.set(R(-.3, .3), 0, R(-.3, .3)); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, R(.12, .24), z), q, new THREE.Vector3(sc, sc, sc)); flowers.setMatrixAt(i, m);
      flowers.setColorAt(i, cols[cl % cols.length]);
    }
    flowers.castShadow = false; flowers.receiveShadow = true; flowers.name = 'Garden flowers'; flowers.layers.set(OUTDOOR_LAYER); root.add(flowers);
  }

  return {root, update: t => { time.value = t; }};
}

// ── 도우미 ─────────────────────────────────────────────────────
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mergeBuffers(THREE, geos) {
  let total = 0; for (const g of geos) total += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    if (!geos.every(g => g.attributes[k])) continue;
    const arr = new Float32Array(total * 3); let o = 0;
    for (const g of geos) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, 3));
  }
  out.computeBoundingSphere(); return out;
}
const NOISE_GLSL = `
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += gNoise(p) * a; p = p * 2.03 + 1.7; a *= .5; } return s / .9375; }
`;
