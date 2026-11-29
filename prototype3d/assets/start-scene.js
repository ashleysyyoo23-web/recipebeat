// Recipe Slash · kitchen tour. Gameplay owns the renderer, clock, HUD and input.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode,
  KernelSize, SMAAEffect, SMAAPreset } from 'postprocessing';

const UP = new T.Vector3(0, 1, 0);
const smooth = x => x*x*(3-2*x);
const ease = x => 1 - (1-x)**3;
const clamp = T.MathUtils.clamp;
const TURN = Math.PI*2;
const LEG = 9.6;
const fullscreenSize = new T.Vector2();
const at = (obj, fallback) => obj ? obj.getWorldPosition(new T.Vector3()) : fallback;
const gltfName = obj => obj.userData.name ?? obj.name;

function styleMenu() {
  const style=document.createElement('style');
  style.textContent=`
  html.kitchen-loaded body:has(#menu:not(.hidden)) > :is(.ui,.hud,#restart,#pads,#flash,#wflash){visibility:hidden}
  html.kitchen-loaded #menu:not(.hidden){inset:auto auto max(24px,5vh) max(20px,3vw);box-sizing:border-box;width:min(290px,32vw);
    padding:20px 18px 15px;background:linear-gradient(135deg,#fff9eaf5,#fff4dfe8);color:#49362c;
    border:1px solid #fff5de;border-radius:20px;text-align:left;align-items:stretch;box-shadow:0 8px 32px #422b222b}
  html.kitchen-loaded #menu h1{font:normal clamp(23px,3vw,36px)/1 'Luckiest Guy',Jua,sans-serif;color:#56392f;text-shadow:none;margin-bottom:5px}
  html.kitchen-loaded #menu .lab{margin:6px 0;letter-spacing:0}
  html.kitchen-loaded #chars{justify-content:flex-start;gap:5px;flex-wrap:nowrap}
  html.kitchen-loaded #menu .card{height:57px;min-width:0;width:31%;background:#e8d8bf80;border:2px solid transparent;border-radius:10px}
  html.kitchen-loaded #menu .card.sel{border-color:#a56328;background:#ffe69d}
  html.kitchen-loaded #menu .card span{background:transparent;color:#49362c;font-size:10px;white-space:nowrap;text-align:center}
  html.kitchen-loaded #menu .sync{gap:5px;white-space:nowrap} html.kitchen-loaded #menu .sync input{min-width:0;width:45%;flex:1;accent-color:#b27039}
  html.kitchen-loaded #menu #start{margin-top:10px;padding:8px 16px;font-size:18px;box-shadow:0 2px 0 #b98236}
  html.kitchen-loaded #menu .note{margin-top:8px;font-size:10px;line-height:1.35}
  @media(max-width:640px) and (orientation:portrait){html.kitchen-loaded #menu:not(.hidden){left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));width:auto;max-height:43vh;padding:12px 15px;overflow:auto}html.kitchen-loaded #menu .card{height:46px;width:66px} html.kitchen-loaded #menu h1{font-size:24px} html.kitchen-loaded #menu .lab{margin:3px 0}}
  @media(max-height:460px) and (orientation:landscape){html.kitchen-loaded #menu:not(.hidden){bottom:8px;left:10px;padding:10px 12px;width:min(230px,31vw);max-height:95vh}html.kitchen-loaded #menu .card{height:40px}html.kitchen-loaded #menu .note{font-size:9px}}
  `;
  document.head.append(style);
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
    const direction=new T.Vector3(0,.56,1).applyQuaternion(zone.getWorldQuaternion(new T.Quaternion())).normalize();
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
    return [{key,center,radius,item,aim,direction,original,localUp,span:Math.max(extent.x,extent.z,.15),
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

export function createStartScene(renderer,environment,high) {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.025,120);
  scene.background=new T.Color(0xf6dcb8);scene.fog=new T.FogExp2(0xf3dbb9,.026);
  scene.environment=environment;scene.environmentIntensity=.39;
  scene.add(new T.HemisphereLight(0xfff2d8,0xb996a2,1.0));
  const sun=new T.DirectionalLight(0xffdfad,2.05),fill=new T.DirectionalLight(0xffecde,.65);
  scene.add(sun,sun.target,fill,fill.target);sun.castShadow=true;sun.shadow.mapSize.setScalar(high?2048:1024);
  sun.shadow.bias=-.00035;sun.shadow.normalBias=.012;sun.shadow.autoUpdate=false;
  const motes=makeMotes(high);scene.add(motes);
  let pipeline,stops=[],overview,homeAim,elapsed=0,owner=null,ready=false,viewportX=0,viewportY=0;
  let root;
  const desired=new T.Vector3(),look=new T.Vector3(),eye=new T.Vector3(),oldEye=new T.Vector3(),oldAim=new T.Vector3();
  const warm=new T.Color().setRGB(.68,.31,.075);
  const bounds=new T.Box3(),size=new T.Vector3();
  const menu=document.getElementById('menu');
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.load(new URL('./world/start.glb',import.meta.url).href, gltf=>{
    root=gltf.scene;scene.add(root);stops=collectStops(root);
    bounds.setFromObject(root);bounds.getSize(size);
    let middle=bounds.getCenter(new T.Vector3());
    if(stops.length)middle=stops.reduce((v,s)=>v.add(s.center),new T.Vector3()).multiplyScalar(1/stops.length);
    const reach=Math.max(2,...stops.map(s=>s.center.distanceTo(middle)+s.radius));
    homeAim=at(root.getObjectByName('Tour_LookAt'),middle.clone());
    overview=at(root.getObjectByName('Tour_Overview'),middle.clone().addScaledVector(new T.Vector3(.65,.56,1.12),reach));
    sun.target.position.copy(middle);sun.position.copy(middle).addScaledVector(new T.Vector3(-.7,1.25,.76),reach*1.6);
    fill.target.position.copy(middle);fill.position.copy(middle).addScaledVector(new T.Vector3(.85,.65,-.65),reach);
    Object.assign(sun.shadow.camera,{left:-reach*1.33,right:reach*1.33,top:reach*1.33,bottom:-reach*1.33,near:.1,far:reach*6});
    sun.shadow.camera.updateProjectionMatrix();
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    stops.forEach(s=>{s.item.traverse(o=>{if(o.isMesh)o.castShadow=false;});s.shadow=contactShadow(scene,s);});
    sun.shadow.needsUpdate=true;
    pipeline=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType,multisampling:0});
    pipeline.addPass(new RenderPass(scene,camera));
    const effects=[new ToneMappingEffect({mode:ToneMappingMode.NEUTRAL})];
    if(high)effects.unshift(new BloomEffect({intensity:.22,luminanceThreshold:1.05,luminanceSmoothing:.24,kernelSize:KernelSize.SMALL,resolutionScale:.35}));
    pipeline.addPass(new EffectPass(camera,...effects));
    if(high)pipeline.addPass(new EffectPass(camera,new SMAAEffect({preset:SMAAPreset.LOW})));
    styleMenu();document.documentElement.classList.add('kitchen-loaded');ready=true;
  },undefined,error=>console.warn('Starting kitchen could not be loaded.',error));

  function setView(stop,factor,side,outEye,outAim){
    const radial=stop.radius*factor;
    outEye.copy(stop.center).addScaledVector(stop.direction,radial);
    desired.crossVectors(UP,stop.direction).normalize();
    outEye.addScaledVector(desired,side*stop.radius);
    outAim.copy(stop.aim);outAim.y+=stop.lift*.68;
  }
  function tour(t){
    if(!stops.length){camera.position.copy(overview);camera.lookAt(homeAim);return;}
    const intro=2.4;
    if(t<intro){
      setView(stops[0],1.42,-.10,eye,look);
      const w=smooth(t/intro);camera.position.lerpVectors(overview,eye,w);look.lerpVectors(homeAim,look,w);
    }else{
      const leg=(t-intro)/LEG,index=Math.floor(leg)%stops.length,u=(leg%1)*LEG;
      const s=stops[index],next=stops[(index+1)%stops.length];
      if(u<2.3){const k=smooth(u/2.3);setView(s,1.42-.62*k,-.10+.04*k,eye,look);}
      else if(u<4.8){const k=smooth((u-2.3)/2.5);setView(s,.80,-.06+.12*k,eye,look);}
      else if(u<6.8){const k=smooth((u-4.8)/2);setView(s,.80+.65*k,.06+.06*k,eye,look);}
      else{
        const k=smooth((u-6.8)/2.8);
        setView(s,1.45,.12,oldEye,oldAim);setView(next,1.42,-.10,eye,look);
        const dist=oldEye.distanceTo(eye);
        eye.lerpVectors(oldEye,eye,k);eye.y+=Math.sin(Math.PI*k)*dist*.28;
        eye.z+=Math.sin(Math.PI*k)*dist*.25;look.lerpVectors(oldAim,look,k);
      }
      camera.position.copy(eye);
    }
    camera.lookAt(look);
  }
  function target(s,value){
    if(s.target===value)return;s.from=s.value;s.target=value;s.age=0;
  }
  function animateItems(dt){
    let near=null,distance=Infinity;
    for(const s of stops){
      const d=camera.position.distanceToSquared(s.center);
      if(d<=s.radius*s.radius && d<distance){near=s;distance=d;}
    }
    if(!owner)owner=near;
    if(!owner){motes.visible=false;return;}
    const s=owner;
    target(s,near===s?1:0);s.age=Math.min(.4,s.age+dt);s.phase+=dt;
    s.value=T.MathUtils.lerp(s.from,s.target,ease(s.age/.4));
    s.lift=s.value*(.213+.017*Math.sin(s.phase*1.65));
    s.item.position.copy(s.original).addScaledVector(s.localUp,s.lift);
    for(const {copy,base} of s.glow)copy.emissive.copy(warm).multiplyScalar(s.value*(.55+.04*Math.sin(s.phase*1.65))).add(base);
    s.shadow.material.uniforms.lift.value=s.value;
    motes.position.copy(s.aim);motes.position.y+=s.lift;
    motes.material.uniforms.time.value=elapsed;motes.material.uniforms.span.value=s.span;
    motes.material.uniforms.strength.value=s.value;motes.visible=s.value>.003;
    if(s.target===0&&s.age===.4){owner=null;s.phase=0;}
  }
  return {render(dt){
    if(!ready||menu.classList.contains('hidden'))return false;
    if(document.hidden)return true;
    renderer.getDrawingBufferSize(fullscreenSize);
    if(viewportX!==fullscreenSize.x||viewportY!==fullscreenSize.y){
      viewportX=fullscreenSize.x;viewportY=fullscreenSize.y;
      const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight;
      camera.aspect=w/h;
      // Preserve the dish's horizontal framing on a narrow phone above the menu dock.
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(21))/Math.min(1,camera.aspect)));
      camera.setViewOffset(w,h,w>h?-w*.105:0,w>h?0:h*.16,w,h);
      pipeline.setSize(w,h);motes.material.uniforms.pixelHeight.value=viewportY;
    }
    elapsed+=dt;tour(elapsed);animateItems(dt);pipeline.render(dt);
    return true;
  }};
}
