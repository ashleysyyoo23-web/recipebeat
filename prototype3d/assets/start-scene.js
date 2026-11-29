// Recipe Slash · walkable recipe menu. Gameplay owns the renderer, clock, HUD and input.
import * as T from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer, RenderPass, NormalPass, SSAOEffect, BlendFunction, EffectPass, DepthOfFieldEffect, HueSaturationEffect, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, BrightnessContrastEffect,
  KernelSize, SMAAEffect, SMAAPreset } from 'postprocessing';
import { shadeStageMaterial, stageLocal } from './stage-look.js';

const UP = new T.Vector3(0, 1, 0);
const ease = x => 1 - (1-x)**3;
const TURN = Math.PI*2;
const fullscreenSize = new T.Vector2();
const at = (obj, fallback) => obj ? obj.getWorldPosition(new T.Vector3()) : fallback;
const gltfName = obj => obj.userData.name ?? obj.name;

function buildMenu(menu, held) {
  const style = document.createElement('style');
  style.textContent = `
    html.recipe-room body:has(#menu:not(.hidden)) > :is(.ui,.hud,#restart,#pads,#flash,#wflash){visibility:hidden}
    html.room-loading #menu:not(.hidden){background:#f7e1c2 !important}
    .recipe-room #menu:not(.hidden){display:block;inset:0;padding:0;background:transparent;color:#392c30;overflow:hidden;pointer-events:none;text-align:left}
    #menu .room-title{position:absolute;top:max(20px,4.1vh);left:4vw;color:#fff9e7;text-shadow:0 3px 0 #62452e,0 0 18px #33201988}
    #menu .room-title h1{font:clamp(24px,3vw,44px)/1 'Luckiest Guy',Jua,sans-serif;margin:0;text-shadow:inherit}
    #menu .room-title p{margin:4px 0 0;font-size:17px;letter-spacing:.04em}
    #menu .room-tools{position:absolute;left:4vw;bottom:max(18px,3vh);pointer-events:auto}
    #menu .room-tools summary,#menu .room-help{font:14px/1.4 Jua,sans-serif;background:#382a26e8;color:#fff6de;border-radius:16px;padding:8px 13px;box-shadow:0 2px 8px #371b161a}
    #menu .room-tools summary{cursor:pointer;width:fit-content}
    #menu .settings-body{background:#fff7e7;color:#392c30;border-radius:14px;padding:12px;margin-top:6px;width:min(255px,80vw)}
    #menu .settings-body .card{width:64px;height:58px;background-color:#eddfce}#menu .settings-body .sel{border-color:#ca8443}
    #menu .settings-body .sync input{width:100px}
    #menu .room-help{position:absolute;right:4vw;bottom:max(18px,3vh);margin:0}
    #menu .dish-card{position:absolute;right:4vw;top:max(20px,4.1vh);width:clamp(148px,16vw,232px);box-sizing:border-box;padding:12px 16px 14px;background:#fff9eaf5;border:2px solid #fffdf2;
       border-radius:20px;box-shadow:0 8px 28px #3f282941;pointer-events:auto;text-align:center;opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .19s ease,transform .19s ease,visibility .19s}
    #menu .dish-card.on{opacity:1;visibility:visible;transform:translateY(0)}
    #menu .dish-card img{display:block;width:100%;height:clamp(52px,6vw,84px);object-fit:contain}
    #menu .dish-card h2{font:clamp(20px,2.2vw,32px)/1.12 Jua,sans-serif;margin:6px 0 4px}
    #menu .dish-card small{color:#785b43;font:13px Jua,sans-serif}
    #menu .dish-card button{display:block;width:100%;margin-top:10px;font:16px Jua,sans-serif;padding:8px 8px;box-shadow:0 2px 0 #b58638}
    #menu .walkpad{display:none;pointer-events:auto;touch-action:none}
    @media(pointer:coarse){#menu .walkpad{display:grid;position:absolute;left:4vw;bottom:max(18px,3vh);grid-template-columns:repeat(3,38px);grid-template-rows:repeat(2,36px);gap:2px} #menu .walkpad button{background:#392b29d9;border:1px solid #fff6df90;color:#fff;border-radius:9px;font-size:18px;touch-action:none}#menu .walkpad button:first-child{grid-column:2}#menu .walkpad button:nth-child(2){grid-column:1}
    #menu .room-tools{bottom:calc(max(18px,3vh) + 84px)}#menu .room-help{display:none}}
    @media(max-width:600px) and (orientation:portrait){#menu .dish-card{top:auto;bottom:max(18px,3vh);right:3vw;width:155px;padding:9px 12px}#menu .room-help{top:max(75px,11vh);bottom:auto;font-size:12px;left:4vw;right:auto}#menu .room-title p{font-size:14px}}
  `;
  document.head.append(style);
  const title=document.createElement('header');
  title.className='room-title';
  title.append(menu.querySelector('h1'));
  const sub=document.createElement('p');sub.textContent='요리를 골라주세요';title.append(sub);
  const settings=document.createElement('details');settings.className='room-tools';
  settings.innerHTML='<summary>게임 설정</summary><div class="settings-body"></div>';
  settings.lastElementChild.append(menu.querySelector('.lab'),menu.querySelector('#chars'),menu.querySelector('.sync'));
  const card=document.createElement('section');card.className='dish-card';card.setAttribute('aria-live','polite');
  card.innerHTML='<img alt=""><h2></h2><small></small>';
  const start=menu.querySelector('#start');card.append(start);
  const hint=menu.querySelector('#msg');hint.className='room-help';hint.textContent='방향키 또는 WASD로 이동  ·  Enter로 요리 시작';
  const pad=document.createElement('div');pad.className='walkpad';
  for(const [key,glyph,label] of [['ArrowUp','↑','앞'],['ArrowLeft','←','왼쪽'],['ArrowDown','↓','뒤'],['ArrowRight','→','오른쪽']]){
    const button=document.createElement('button');button.type='button';button.textContent=glyph;button.setAttribute('aria-label',label+'으로 이동');
    button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);held.add(key);};
    button.onlostpointercapture=button.onpointercancel=button.onpointerup=()=>held.delete(key);pad.append(button);
  }
  menu.replaceChildren(title,settings,card,hint,pad);
  document.documentElement.classList.add('recipe-room');
  let current=null;
  return {show(stop,canPlay){
    if(stop!==current){
      current=stop;card.classList.toggle('on',!!stop);
      if(stop){card.querySelector('h2').textContent=stop.recipe.title;card.querySelector('small').textContent=stop.recipe.cookZone==='oven'?'광파오븐':'인덕션';
        const image=card.querySelector('img');image.hidden=!stop.recipe.cardImage;if(stop.recipe.cardImage)image.src=stop.recipe.cardImage;}
    }
    start.disabled=!stop||!canPlay;
    const label=canPlay?'Enter  ·  요리 시작':'재료 준비 중…';if(start.textContent!==label)start.textContent=label;
  }};
}
// One mesh per GLB primitive is common. Clone shared glow materials per item, so
// lighting this dish cannot leak into another occurrence of the same material.
function collectStops(root) {
  const items=new Map(), zones=[];
  root.updateMatrixWorld(true);
  root.traverse(obj=>{
    const name=gltfName(obj);
    if(name.startsWith('Item_'))items.set(name.slice(5),obj);
    if(name.startsWith('Zone_'))zones.push([name.slice(5),obj]);
  });
  return zones.flatMap(([key,zone])=>{
    const item=items.get(key);
    if(!item)return [];
    const scale=zone.getWorldScale(new T.Vector3()), radius=Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
    if(radius<.0001)return [];
    const center=at(zone),box=new T.Box3().setFromObject(item), extent=box.getSize(new T.Vector3());
    const aim=box.isEmpty()?at(item):box.getCenter(new T.Vector3());
    if(!box.isEmpty())aim.y+=extent.y*.24;
    const original=item.position.clone();
    const lifted=at(item).add(UP);
    const localUp=item.parent.worldToLocal(lifted).sub(original); // world +1 m in the item's parent space
    const materials=new Map();
    function isolate(mat){
      if(!mat?.emissive || !mat.name.startsWith('Glow_'))return mat;
      if(!materials.has(mat)){
        const copy=mat.clone(), base=copy.emissive.clone().multiplyScalar(copy.emissiveIntensity);
        copy.emissiveIntensity=1;materials.set(mat,{copy,base});
      }
      return materials.get(mat).copy;
    }
    item.traverse(obj=>{if(obj.isMesh)obj.material=Array.isArray(obj.material)?obj.material.map(isolate):isolate(obj.material);});
    return [{key,recipe:{title:key,...zone.userData},center,radius,item,aim,original,localUp,span:Math.max(extent.x,extent.z,.15),
      glow:[...materials.values()],value:0,from:0,target:0,age:.4,lift:0,phase:0}];
  });
}

function makeMotes(high) {
  // A tiny stem and elliptical head in the alpha atlas stay legible even without a symbol font.
  const c=document.createElement('canvas');c.width=128;c.height=64;const ctx=c.getContext('2d');
  const halo=ctx.createRadialGradient(32,32,0,32,32,25);halo.addColorStop(0,'white');halo.addColorStop(.23,'#fffffff0');halo.addColorStop(.6,'#ffffff40');halo.addColorStop(1,'#ffffff00');
  ctx.fillStyle=halo;ctx.fillRect(0,0,64,64);ctx.fillStyle='white';ctx.strokeStyle='white';ctx.lineCap='round';ctx.lineWidth=4;
  ctx.beginPath();ctx.ellipse(90,42,7,5,-.44,0,TURN);ctx.fill();ctx.beginPath();ctx.moveTo(96,40);ctx.lineTo(96,19);ctx.bezierCurveTo(98,24,107,23,104,31);ctx.stroke();
  const atlas=new T.CanvasTexture(c);atlas.generateMipmaps=true;
  const count=high?12:7,g=new T.BufferGeometry(),pos=new Float32Array(3*count),seed=new Float32Array(count);
  for(let i=0;i<count;i++)seed[i]=i;
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
    atlas:{value:atlas},time:{value:0},strength:{value:0},span:{value:.5},pixelHeight:{value:720}},
    vertexShader:`attribute float seed;uniform float time,strength,span,pixelHeight;varying float alpha,kind,tilt;
    float rand(float n){return fract(sin(n*12.9898+7.8)*4375.5453);}
    void main(){
      float age=fract(time*(.13+.055*rand(seed+8.))+rand(seed+29.));float a=6.283*(rand(seed+3.)+.035*sin(time*.65+seed));
      kind=1.-step(1.,mod(seed+1.,5.));
      float radius=span*(.23+.29*rand(seed+11.));vec3 p=vec3(cos(a)*radius,span*(.1+age*.72),sin(a)*radius);
      vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(pixelHeight*span*mix(.014,.052,kind)/max(.12,-eye.z),1.,22.);
      alpha=strength*smoothstep(.0,.24,age)*(1.-smoothstep(.53,1.,age))*mix(.43,.70,kind);
      tilt=.27*sin(time*.75+seed);
    }`,
    fragmentShader:`uniform sampler2D atlas;varying float alpha,kind,tilt;
    void main(){vec2 p=gl_PointCoord-.5;float c=cos(tilt),s=sin(tilt);p=mat2(c,-s,s,c)*p+.5;
      if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))discard;
      float a=texture2D(atlas,vec2((p.x+kind)*.5,1.-p.y)).a*alpha;if(a<.01)discard;
      gl_FragColor=vec4(vec3(1.28,.87,.46),a);
      #include <colorspace_fragment>
    }`});
  const points=new T.Points(g,mat);points.frustumCulled=false;points.renderOrder=5;points.visible=false;
  return points;
}

function makeDust(high) {   // 공중에 천천히 떠다니는 부드러운 빛 알갱이(보케)
  const count=high?34:16,g=new T.BufferGeometry(),pos=new Float32Array(3*count),seed=new Float32Array(count);
  for(let i=0;i<count;i++)seed[i]=i+.5;
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0},pixelHeight:{value:720}},
    vertexShader:`attribute float seed;uniform float time,pixelHeight;varying float alpha;
    float rand(float n){return fract(sin(n*12.9898+4.1)*43758.5453);}
    void main(){
      float age=fract(time*(.018+.02*rand(seed+3.))+rand(seed+9.));
      vec3 p=vec3(rand(seed)-.5+.03*sin(time*.4+seed),age*.9-.1,rand(seed+5.)-.5+.03*cos(time*.33+seed));
      vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
      float size=mix(.05,.22,rand(seed+7.));
      gl_PointSize=clamp(pixelHeight*size*.55/max(.5,-eye.z),2.,34.);
      alpha=smoothstep(0.,.18,age)*(1.-smoothstep(.62,1.,age))*mix(.28,.6,rand(seed+11.));
    }`,
    fragmentShader:`varying float alpha;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;
      float a=alpha*(smoothstep(1.,.55,d)*.75+.25*smoothstep(.78,.92,d)*(1.-smoothstep(.92,1.,d)));
      gl_FragColor=vec4(1.,.96,.86,a);
      #include <colorspace_fragment>
    }`});
  const pts=new T.Points(g,mat);pts.frustumCulled=false;pts.renderOrder=4;return pts;
}

function contactShadow(scene,stop) {
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{lift:{value:0}},
    vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;uniform float lift;void main(){float d=dot(p,p);
      float a=.33*exp(-d*4.)*(1.-smoothstep(.65,1.,d))*(1.-lift*.55);
      gl_FragColor=vec4(.12,.062,.035,a);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material);
  const box=new T.Box3().setFromObject(stop.item);mesh.position.copy(stop.aim);mesh.position.y=box.min.y+.0018;
  mesh.rotation.x=-Math.PI/2;mesh.scale.set(stop.span*1.32,stop.span*1.18,1);scene.add(mesh);return mesh;
}

export function createStartScene(renderer,environment,high,launch) {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,140);
  const sq=new URLSearchParams(location.search), PITCH=T.MathUtils.degToRad(+(sq.get('spitch')||36)), YAW=T.MathUtils.degToRad(+(sq.get('syaw')||0)), BASEFOV=+(sq.get('sfov')||44), ZOOM=+(sq.get('szoom')||.74);   // ZOOM: 전체가 들어오는 거리에 곱해 더 가까이(1=전부 보임)
  const camRight=new T.Vector3(Math.cos(YAW),0,-Math.sin(YAW)), camFwd=new T.Vector3(-Math.sin(YAW),0,-Math.cos(YAW));   // 카메라 기준 오른쪽·앞(수평) — 이동 입력에 사용
  const focus=new T.Vector3(),span=new T.Box3(),corner=new T.Vector3(),look=new T.Vector3();
  const stageUniforms=stageLocal({air:0xf6e3c6,rim:0xffd9a0,shadow:0xa58d9c,density:.018,falloff:.15,edge:.2,mistStart:10});
  function fitCamera(){   // 걸을 수 있는 바닥·조리대 전체가 화면에 들어오는 가장 가까운 거리
    const dirv=new T.Vector3(Math.sin(YAW)*Math.cos(PITCH),Math.sin(PITCH),Math.cos(YAW)*Math.cos(PITCH));
    for(let d=5;d<80;d+=.25){
      camera.position.copy(focus).addScaledVector(dirv,d);camera.lookAt(focus);camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
      let ok=true;
      for(let i=0;i<8&&ok;i++){
        corner.set(i&1?span.max.x:span.min.x,i&2?span.max.y:span.min.y,i&4?span.max.z:span.min.z).project(camera);
        if(Math.abs(corner.x)>.9||Math.abs(corner.y)>.84)ok=false;
      }
      if(ok){camera.position.copy(focus).addScaledVector(dirv,d*ZOOM);camera.lookAt(focus);camera.updateMatrixWorld(true);return;}
    }
  }
  scene.background=new T.Color(0xf7e1c2);scene.fog=new T.FogExp2(0xf2dabe,.024);
  scene.environment=environment;scene.environmentIntensity=.36;
  scene.add(new T.HemisphereLight(0xfff0dc,0xa88f9c,.62));
  const sun=new T.DirectionalLight(0xffd6a0,2.9),fill=new T.DirectionalLight(0xcfe0ff,.55);
  scene.add(sun,sun.target,fill,fill.target);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(high?2048:1024);sun.shadow.normalBias=.012;
  sun.shadow.bias=-.00035;sun.shadow.autoUpdate=false;
  const motes=makeMotes(high);scene.add(motes);
  const dust=makeDust(high);scene.add(dust);
  const player=new T.Group();scene.add(player);
  const held=new Set(),dir=new T.Vector2(),bounds=new T.Box2(),spawn=new T.Vector3();
  const bodyRadius=.255, warm=new T.Color(.68,.31,.075);
  const menu=document.getElementById('menu');
  let ui,stops=[],pipeline,dof,actor,selected=null,owner=null,elapsed=0,phase=0,walk=0,side=0,depth=0,open=false;
  const bones=new Map(),axis=new T.Vector3(1,0,0),q=new T.Quaternion();
  const visible=()=>!menu.classList.contains('hidden');
  const canPlay=()=>!!pipeline&&!!actor&&window.__ready===1;
  const moveKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD']);
  function confirm(){
    if(visible()&&canPlay()&&selected){held.clear();launch(selected.recipe);}
  }
  ui=buildMenu(menu,held);
  const helpText=menu.querySelector('.room-help'),helpDone=helpText.textContent;
  document.documentElement.classList.add('room-loading');helpText.textContent='주방을 불러오는 중… (처음 한 번은 조금 걸려요)';helpText.style.display='block';
  addEventListener('keydown',e=>{
    if(!visible()||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('.room-tools'))return;
    const enter=e.code==='Enter'||e.code==='NumpadEnter';
    if(!moveKeys.has(e.code)&&!enter&&e.code!=='Space')return;
    e.preventDefault();e.stopImmediatePropagation();
    if(moveKeys.has(e.code))held.add(e.code);
    if(enter&&!e.repeat)confirm();
  },true);
  addEventListener('keyup',e=>held.delete(e.code));
  addEventListener('blur',()=>held.clear());
  document.addEventListener('visibilitychange',()=>held.clear());
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(new URL('./world/start.glb',import.meta.url).href,gltf=>{
    const root=gltf.scene;scene.add(root);stops=collectStops(root);
    const marker=n=>root.getObjectByName(n).getWorldPosition(new T.Vector3());
    const lo=marker('WalkMin'),hi=marker('WalkMax');
    bounds.min.set(lo.x+bodyRadius,lo.z+bodyRadius);bounds.max.set(hi.x-bodyRadius,hi.z-bodyRadius);
    spawn.copy(marker('PlayerSpawn'));player.position.copy(spawn);
    const aim=marker('MenuFocus');
    span.makeEmpty();   // 세 패드와 악어 시작점이 화면을 가득 채우도록 가깝게 잡는다(조리대·벽은 화면 가장자리에서 잘려도 됨)
    for(const st of stops)span.expandByPoint(new T.Vector3(st.center.x-1.25,0,st.center.z-1.05)).expandByPoint(new T.Vector3(st.center.x+1.25,1.15,st.center.z+1.05));
    span.expandByPoint(new T.Vector3(spawn.x-.7,0,spawn.z-.7)).expandByPoint(new T.Vector3(spawn.x+.7,1.0,spawn.z+.7));
    span.getCenter(focus);focus.y=.3;focus.z+=.2;
    fitCamera();
    dust.position.copy(focus);dust.scale.set(span.max.x-span.min.x,2.6,span.max.z-span.min.z);dust.material.uniforms.pixelHeight.value=720;
    const reach=hi.distanceTo(lo);
    sun.target.position.copy(aim);sun.position.copy(aim).addScaledVector(new T.Vector3(-.7,1.25,.76),reach*1.4);
    fill.target.position.copy(aim);fill.position.copy(aim).addScaledVector(new T.Vector3(.85,.65,-.65),reach);
    Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:.1,far:reach*5});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.needsUpdate=true;
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    // GLB 안의 창가 햇빛(스포트라이트)이 창틀 그림자 모양으로 바닥에 떨어지도록 그림자를 켠다(장면은 정적이라 한 번만 그림)
    root.traverse(o=>{if(o.isSpotLight){o.castShadow=true;o.shadow.mapSize.setScalar(high?2048:1024);o.shadow.bias=-.0004;o.shadow.normalBias=.03;o.shadow.radius=3;o.shadow.autoUpdate=false;o.shadow.needsUpdate=true;}});
    // 바닥 체크무늬는 정점 색에 구워져 있어 대비가 세다 → 바닥 정점 색을 평균 쪽으로 섞어 은은한 타일로(?floor=1 이면 원본 무늬)
    const FLOORMIX=+(sq.get('floor')??.28);   // 원본 무늬를 남기는 비율
    if(FLOORMIX<1)root.traverse(o=>{
      if(!o.isMesh||!o.geometry.attributes.color)return;
      const P=o.geometry.attributes.position,N=o.geometry.attributes.normal,C=o.geometry.attributes.color,w=new T.Vector3(),idx=[];
      for(let i=0;i<P.count;i++){w.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);if(w.y<.075&&w.y>.03&&N.getY(i)>.9)idx.push(i);}
      if(idx.length<50)return;
      const avg=[0,0,0];for(const i of idx){avg[0]+=C.getX(i);avg[1]+=C.getY(i);avg[2]+=C.getZ(i);}avg.forEach((v,k)=>avg[k]=v/idx.length);
      for(const i of idx)C.setXYZ(i,avg[0]+(C.getX(i)-avg[0])*FLOORMIX,avg[1]+(C.getY(i)-avg[1])*FLOORMIX,avg[2]+(C.getZ(i)-avg[2])*FLOORMIX);
      C.needsUpdate=true;
    });
    const shaded=new Set();root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material))if(!shaded.has(m)){shaded.add(m);shadeStageMaterial(m,stageUniforms);}});
    stops.forEach(s=>{
      s.item.traverse(o=>{if(o.isMesh)o.castShadow=false;});s.shadow=contactShadow(scene,s);
      s.halo=new T.Mesh(new T.PlaneGeometry(s.recipe.padWidth||.65,s.recipe.padDepth||.65),new T.MeshBasicMaterial({color:0xffc46b,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
      s.halo.rotation.x=-Math.PI/2;s.halo.position.copy(s.center);s.halo.position.y-=.001;scene.add(s.halo);
    });
    pipeline=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType,multisampling:0});
    pipeline.addPass(new RenderPass(scene,camera));
    if(high){   // 화면 공간 AO: 캐비닛·벽 모서리, 소품 아래, 패드 둘레에 어두운 접촉 그림자
      const normals=new NormalPass(scene,camera);pipeline.addPass(normals);
      pipeline.addPass(new EffectPass(camera,new SSAOEffect(camera,normals.texture,{blendFunction:BlendFunction.MULTIPLY,distanceScaling:true,depthAwareUpsampling:true,
        samples:12,rings:5,worldDistanceThreshold:26,worldDistanceFalloff:6,worldProximityThreshold:.7,worldProximityFalloff:.35,luminanceInfluence:.45,radius:.1,intensity:+(sq.get('ao')||1.8),bias:.03,fade:.02,resolutionScale:.6})));
    }
    if(high){dof=new DepthOfFieldEffect(camera,{worldFocusDistance:camera.position.distanceTo(focus),worldFocusRange:camera.position.distanceTo(focus)*.9,bokehScale:1.4,resolutionScale:.5});pipeline.addPass(new EffectPass(camera,dof));}   // 화면 가장자리 앞쪽(왼쪽 화분 등)을 살짝 흐리게
    const effects=[new HueSaturationEffect({saturation:.16}),new BrightnessContrastEffect({brightness:0,contrast:.09}),new ToneMappingEffect({mode:ToneMappingMode.NEUTRAL})];
    if(high)effects.unshift(new BloomEffect({mipmapBlur:false,intensity:.32,luminanceThreshold:1,luminanceSmoothing:.3,kernelSize:KernelSize.LARGE,resolutionScale:.5}));
    pipeline.addPass(new EffectPass(camera,...effects));
    pipeline.addPass(new EffectPass(camera,new VignetteEffect({darkness:.34,offset:.3}),...(high?[new SMAAEffect({preset:SMAAPreset.HIGH})]:[])));
    document.documentElement.classList.remove('room-loading');helpText.textContent=helpDone;helpText.style.display='';
  },undefined,err=>{menu.querySelector('#msg').textContent='주방을 불러오지 못했습니다. 새로고침해 주세요.';console.error(err);});
  function setCroc(source){
    actor=cloneSkeleton(source);const box=new T.Box3().setFromObject(actor);
    const scale=.84/(box.max.y-box.min.y||1);actor.scale.multiplyScalar(scale);actor.position.y=-box.min.y*scale;
    actor.traverse(o=>{if(o.isBone)bones.set(o.name,{bone:o,rest:o.quaternion.clone()});});
    player.add(actor);
    const shade=new T.Mesh(new T.PlaneGeometry(.76,.58),new T.MeshBasicMaterial({map:shadowDisc(),transparent:true,depthWrite:false,color:0x594335}));
    shade.rotation.x=-Math.PI/2;shade.position.y=.002;player.add(shade);
  }
  function shadowDisc(){
    const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,31);
    g.addColorStop(0,'#ffffffb4');g.addColorStop(.52,'#ffffff64');g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(c);
  }
  function isFree(x,z){
    if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.y||z>bounds.max.y)return false;
    return stops.every(s=>{
      const dx=Math.max(0,Math.abs(x-s.center.x)-(s.recipe.padWidth||.65)/2);
      const dz=Math.max(0,Math.abs(z-s.center.z)-(s.recipe.padDepth||.65)/2);
      return dx*dx+dz*dz>=bodyRadius*bodyRadius;
    });
  }
  const down=(a,b)=>Number(held.has(a)||held.has(b));
  function move(dt){
    const kx=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),ky=down('KeyS','ArrowDown')-down('KeyW','ArrowUp');   // 화면 기준 입력을 카메라 방향으로 돌려 월드 방향으로
    dir.set(camRight.x*kx-camFwd.x*ky,camRight.z*kx-camFwd.z*ky).normalize();
    const p=player.position,x=p.x,z=p.z,step=dt*1.88;
    if(isFree(p.x+dir.x*step,p.z))p.x+=dir.x*step;
    if(isFree(p.x,p.z+dir.y*step))p.z+=dir.y*step;
    const dist=Math.hypot(p.x-x,p.z-z);phase+=dist*11;walk=T.MathUtils.damp(walk,dist>.0001?1:0,14,dt);
    if(dir.lengthSq()){const yaw=Math.atan2(dir.x,dir.y);player.rotation.y+=Math.atan2(Math.sin(yaw-player.rotation.y),Math.cos(yaw-player.rotation.y))*(1-Math.exp(-16*dt));}
    for(const [name,sign] of [['LegL',1],['LegR',-1],['UpperArmL',-.65],['UpperArmR',.65]]){
      const b=bones.get(name);if(b)b.bone.quaternion.copy(b.rest).multiply(q.setFromAxisAngle(axis,Math.sin(phase)*walk*.48*sign));
    }
  }
  function react(dt){
    let nearest=null,best=Infinity;
    for(const s of stops){const d=Math.hypot(player.position.x-s.center.x,player.position.z-s.center.z);if(d<=s.radius&&d<best){nearest=s;best=d;}}
    if(!owner)owner=nearest;
    selected=nearest===owner?nearest:null;ui.show(selected,canPlay());
    if(!owner){motes.visible=false;return;}
    const s=owner,goal=nearest===s?1:0;
    if(s.target!==goal){s.from=s.value;s.target=goal;s.age=0;}
    s.age=Math.min(.4,s.age+dt);s.phase+=dt;s.value=T.MathUtils.lerp(s.from,goal,ease(s.age/.4));
    s.lift=s.value*(.18+.012*Math.sin(s.phase*1.65));
    s.item.position.copy(s.original).addScaledVector(s.localUp,s.lift);
    for(const {copy,base} of s.glow)copy.emissive.copy(warm).multiplyScalar(s.value*.8).add(base);
    s.halo.material.opacity=s.value*(.50+.06*Math.sin(s.phase*2));s.shadow.material.uniforms.lift.value=s.value;
    motes.position.copy(s.aim);motes.position.y+=s.lift;motes.material.uniforms.time.value=elapsed;
    motes.material.uniforms.span.value=s.span;motes.material.uniforms.strength.value=s.value;motes.visible=s.value>.003;
    if(s.age===.4&&!goal){owner=null;s.phase=0;}
  }
  const clean=()=>{held.clear();selected=null;owner=null;open=false;ui.show(null,false);
    for(const s of stops){s.item.position.copy(s.original);s.value=s.lift=s.target=s.from=s.phase=0;s.age=.4;s.halo.material.opacity=0;s.shadow.material.uniforms.lift.value=0;for(const {copy,base} of s.glow)copy.emissive.copy(base);}
    motes.visible=false;player.position.copy(spawn);player.rotation.y=0;};
  return {setCroc,confirm,render(dt){
    if(!visible()){if(open)clean();return false;}
    if(!pipeline||!actor){ui.show(null,false);return false;}
    if(!open){clean();open=true;}
    renderer.getDrawingBufferSize(fullscreenSize);
    if(side!==fullscreenSize.x||depth!==fullscreenSize.y){
      side=fullscreenSize.x;depth=fullscreenSize.y;
      const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight,aspect=w/h;
      camera.aspect=aspect;camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(BASEFOV)/2)/Math.min(1,aspect/1.2)));   // 세로 화면에서는 가로 폭을 확보
      camera.updateProjectionMatrix();fitCamera();
      if(dof){const cd=camera.position.distanceTo(focus),m=dof.circleOfConfusionMaterial;m.worldFocusDistance=cd;m.worldFocusRange=cd*.9;}
      pipeline.setSize(w,h);motes.material.uniforms.pixelHeight.value=depth;dust.material.uniforms.pixelHeight.value=depth;
    }
    if(document.hidden)return true;
    elapsed+=dt;dust.material.uniforms.time.value=elapsed;move(dt);react(dt);pipeline.render(dt);return true;
  },leave:clean};
}
