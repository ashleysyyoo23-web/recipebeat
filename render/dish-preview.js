import * as T from 'three';
import { EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset } from 'postprocessing';
import { makeLoader } from './world.js';
import { highQuality, shadeStageMaterial, stageLocal } from './stage-look.js';

export const dishes = {
  stew: ['된장찌개', 'Doenjang_Jjigae'],
  pork: ['제육볶음', 'Jeyuk_Bokkeum'],
  fish: ['고등어구이', 'Grilled_Mackerel']
};

export async function dishPreview(key, renderer, scene, camera) {
  const {scene: model} = await makeLoader().loadAsync('./models/' + dishes[key][1] + '.glb');
  const bounds = new T.Box3().setFromObject(model);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const span = Math.max(size.x, size.z);
  const group = new T.Group();
  model.position.set(-center.x,-bounds.min.y,-center.z);
  group.add(model);
  scene.add(group);
  const pal = stageLocal({air:0xffeed7, rim:0xffdeba, shadow:0xc0a5a2, density:0, falloff:0, edge:.09, mistStart:4});
  const seen = new Set();
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    for (const material of [].concat(mesh.material)) {
      if (!seen.has(material)) { shadeStageMaterial(material, pal); seen.add(material); }
    }
  });
  // A soft contact footprint keeps the presentation consistent at each dish's native scale.
  const floorMaterial = new T.ShaderMaterial({
    uniforms: { footprint: {value:new T.Vector2(size.x,size.z)}, span:{value:span} },
    vertexShader: `varying vec2 ground;
      void main(){vec4 world=modelMatrix*vec4(position,1.);ground=world.xz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader: `varying vec2 ground; uniform vec2 footprint; uniform float span;
      void main(){
        vec2 p=ground/footprint;
        float contact=exp(-dot(p*3.5,p*3.5));
        vec2 spread=(p-vec2(.08,.07))*vec2(2.55,3.0);
        float penumbra=exp(-dot(spread,spread)*1.4);
        float spotlight=exp(-dot(ground/span-vec2(-.35,-.2),ground/span-vec2(-.35,-.2))*.65);
        vec3 base=mix(vec3(.41,.34,.31),vec3(.80,.72,.60),spotlight);
        gl_FragColor=vec4(base*(1.-.31*contact-.23*penumbra),1.);
        #include <colorspace_fragment>
      }`
  });
  const floor = new T.Mesh(new T.PlaneGeometry(span*100,span*100),floorMaterial);
  floor.rotation.x = -Math.PI/2; floor.position.y = -span*.002; floor.receiveShadow = false; scene.add(floor);
  scene.background = new T.Color(0xe2d4c4);
  scene.environmentIntensity = .67;
  scene.add(new T.HemisphereLight(0xffedd8,0xb79e92,.63));
  const keyLight = new T.DirectionalLight(0xffe1bc,2.35);
  keyLight.position.set(-1.1,2.4,-1.25).multiplyScalar(span);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.setScalar(highQuality ? 2048 : 1024);
  Object.assign(keyLight.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:span*.1,far:span*6});
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.normalBias=span*.0014;keyLight.shadow.bias=-.00013;
  scene.add(keyLight);
  const fill = new T.DirectionalLight(0xd9e8ff,.83);
  fill.position.set(span,span,span); scene.add(fill);
  camera.fov=33;camera.near=span*.015;camera.far=span*80;
  const target=new T.Vector3(0,size.y*.39,0);
  let yaw=.26, pitch=.75, last=null;
  const canvas=renderer.domElement;
  canvas.style.touchAction='none';
  canvas.style.cursor='grab';
  canvas.addEventListener('pointerdown',e=>{last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';});
  canvas.addEventListener('pointermove',e=>{
    if(!last)return;
    yaw-=(e.clientX-last[0])*.008;
    pitch=T.MathUtils.clamp(pitch+(e.clientY-last[1])*.006,.18,1.45);
    last=[e.clientX,e.clientY];
  });
  const end=()=>{last=null;canvas.style.cursor='grab';};
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
  function advance(){
    const radius=span*1.67/Math.min(1,camera.aspect);
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(radius).add(target);
    camera.lookAt(target);
  }
  const composer=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType});
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new EffectPass(camera,new ToneMappingEffect({mode:ToneMappingMode.NEUTRAL})));
  if(highQuality)composer.addPass(new EffectPass(camera,new SMAAEffect({preset:SMAAPreset.HIGH})));
  return {composer,advance};
}
