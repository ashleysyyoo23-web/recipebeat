import { dishes, dishPreview } from './dish-preview.js';
import * as T from 'three';
import {EffectComposer, EffectPass, RenderPass, BloomEffect, DepthOfFieldEffect, HueSaturationEffect, VignetteEffect, BrightnessContrastEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset, KernelSize} from 'postprocessing';
import {makeLoader} from './world.js';
import {highQuality, stageLocal, shadeStageMaterial} from './stage-look.js';
import {makeDust} from './dust.js';
import {makeWorldEnv} from './environment.js';

const query=new URLSearchParams(location.search);
const names={start:'메뉴 주방',...Object.fromEntries(Object.entries(dishes).map(([k,d])=>[k,d[0]]))};
const key=Object.hasOwn(names,query.get('scene'))?query.get('scene'):'start';
const status=document.querySelector('output');
for(const [k,label] of Object.entries(names)){
  const a=document.createElement('a');const url=new URL(location.href);url.searchParams.set('scene',k);
  a.href=url.href;a.textContent=label;
  if(k===key)a.setAttribute('aria-current','page');
  document.querySelector('nav').append(a);
}

async function preview(){
  const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:false,powerPreference:'high-performance',stencil:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,highQuality?1.5:1));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
  const scene=new T.Scene();scene.environment=makeWorldEnv(renderer);
  const camera=new T.PerspectiveCamera(51,1,.05,160);scene.add(camera);
  let composer,advance;
  if(Object.hasOwn(dishes,key)){
    ({composer,advance}=await dishPreview(key,renderer,scene,camera));
  }else if(key==='start'){
    const {scene:room}=await makeLoader().loadAsync('./models/Menu_Kitchen.glb');scene.add(room);
    const marker=n=>room.getObjectByName(n).getWorldPosition(new T.Vector3());
    const eye=marker('MenuCamera'),focus=marker('MenuFocus');
    camera.position.copy(eye);camera.lookAt(focus);camera.fov=40;
    scene.background=new T.Color(0xf7e1c2);scene.fog=new T.FogExp2(0xf2dabe,.024);
    scene.environmentIntensity=.36;scene.add(new T.HemisphereLight(0xfff0dc,0xa88f9c,.62));
    const sun=new T.DirectionalLight(0xffd6a0,2.9),fill=new T.DirectionalLight(0xcfe0ff,.55);
    const reach=marker('WalkMax').distanceTo(marker('WalkMin'));
    sun.target.position.copy(focus);sun.position.copy(focus).addScaledVector(new T.Vector3(-.7,1.25,.76),reach*1.4);
    fill.target.position.copy(focus);fill.position.copy(focus).addScaledVector(new T.Vector3(.85,.65,-.65),reach);
    sun.castShadow=true;sun.shadow.mapSize.setScalar(highQuality?2048:1024);sun.shadow.normalBias=.012;sun.shadow.bias=-.00035;
    Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:.1,far:reach*5});sun.shadow.camera.updateProjectionMatrix();scene.add(sun,fill,sun.target,fill.target);
    const palette=stageLocal({air:0xf6e3c6,rim:0xffd9a0,shadow:0xa58d9c,density:.018,falloff:.15,edge:.2,mistStart:10});
    const seen=new Set();room.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;for(const m of [].concat(o.material)){if(!seen.has(m)){shadeStageMaterial(m,palette);seen.add(m)}}});
    const dust=makeDust(highQuality);dust.position.copy(focus);dust.scale.set(5.5,2.6,4.5);scene.add(dust);
    composer=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType,multisampling:0});composer.addPass(new RenderPass(scene,camera));
    const dist=eye.distanceTo(focus);
    if(highQuality)composer.addPass(new EffectPass(camera,new DepthOfFieldEffect(camera,{worldFocusDistance:dist,worldFocusRange:dist*.9,bokehScale:1.4,resolutionScale:.5})));
    const effects=[new HueSaturationEffect({saturation:.16}),new BrightnessContrastEffect({brightness:0,contrast:.09}),new ToneMappingEffect({mode:ToneMappingMode.NEUTRAL})];
    if(highQuality)effects.unshift(new BloomEffect({mipmapBlur:false,intensity:.32,luminanceThreshold:1,luminanceSmoothing:.3,kernelSize:KernelSize.LARGE,resolutionScale:.5}));
    composer.addPass(new EffectPass(camera,...effects));composer.addPass(new EffectPass(camera,new VignetteEffect({darkness:.34,offset:.3}),...(highQuality?[new SMAAEffect({preset:SMAAPreset.HIGH})]:[])));
    advance=t=>{dust.material.uniforms.time.value=t;dust.material.uniforms.pixelHeight.value=renderer.domElement.height};
  }
  function resize(){const {width,height}=renderer.domElement.getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();composer.setSize(width,height)}
  const save = document.querySelector('#save');
  save.disabled = false;
  save.addEventListener('click', () => {
    const ratio = renderer.getPixelRatio();
    const previousAspect = camera.aspect;
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(3840, 2160, false);
      composer.setSize(3840, 2160);
      camera.aspect = 16 / 9;
      camera.updateProjectionMatrix();
      advance(t);
      composer.render(0);
      renderer.domElement.toBlob(blob => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = names[key] + '_4K.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, 'image/png');
    } finally {
      camera.aspect = previousAspect;
      renderer.setPixelRatio(ratio);
      resize();
    }
  });
  resize();addEventListener('resize',resize);let last=performance.now(),t=0;
  renderer.setAnimationLoop(now=>{
    const dt=Math.min(.07,Math.max(0,(now-last)/1000));last=now;t+=dt;advance(t);composer.render(dt);
    if(!status.hidden){status.hidden=true;document.documentElement.dataset.rendered=key;}
  });
}
preview().catch(e=>{console.error(e);status.textContent='공간을 열지 못했습니다. 로컬 서버에서 열었는지 확인해 주세요. '+e.message});
