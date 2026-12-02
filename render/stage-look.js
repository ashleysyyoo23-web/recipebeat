// Stage-only lighting. Colors supplied as sRGB are converted once to linear light.
import * as THREE from 'three';


export const highQuality = (() => {
  const requested = new URLSearchParams(location.search).get('q');
  if (requested === 'high' || requested === 'low') return requested === 'high';
  return !matchMedia('(pointer:coarse)').matches;
})();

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
  outgoingLight = mix(shaded,scattered,clamp(fogAmount,0.,.94));
`;

export function stageLocal(pal) {   // 시작 화면 전용: 게임 월드의 전역 uniform(휘어짐·구간 색)과 분리된 개인 uniform
  const c = hex => new THREE.Uniform(new THREE.Color(hex));
  return { stageAir: c(pal.air), stageRim: c(pal.rim), stageShadow: c(pal.shadow),
    stageAirParams: new THREE.Uniform(new THREE.Vector4(pal.density, pal.falloff, pal.edge, pal.mistStart)),
    stageWeights: new THREE.Uniform(new THREE.Vector3(0, 0, 0)), stageBend: new THREE.Uniform(new THREE.Vector4(0, 0, 3, 19)),
    stageArches: new THREE.Uniform(new THREE.Vector4(1e3, 1e3, 1e3, 1e3)) };
}

export function shadeStageMaterial(m, local) {
  m.fog = false;
  const encode = !local && highQuality && !m.transparent;
  const movingBroth = highQuality && m.userData.recipeSurface === 'broth';
  const brothTime = new THREE.Uniform(0);
  if (movingBroth) m.onBeforeRender = () => { brothTime.value = performance.now() * .001; };
  m.onBeforeCompile = shader => {
    if (movingBroth) {
      shader.uniforms.brothTime = brothTime;
      shader.vertexShader = 'varying vec2 brothPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nbrothPoint=position.xz;'
      );
      shader.fragmentShader = 'uniform float brothTime; varying vec2 brothPoint;\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 wave = vec2(sin(dot(brothPoint,vec2(48.,19.))+brothTime*1.15),
                         cos(dot(brothPoint,vec2(-17.,51.))-brothTime*.83));
        normal = normalize(normal + mat3(viewMatrix)*vec3(wave.x*.020,0.,wave.y*.017));`
      );
    }
    Object.assign(shader.uniforms,local);
    shader.vertexShader = 'varying vec3 stageWorld; uniform vec4 stageBend;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 sbW=(modelMatrix*vec4(transformed,1.)).xyz; float sbU=clamp((-sbW.z-stageBend.z)/stageBend.w,0.,1.); float sbS=sbU*sbU*(3.-2.*sbU); transformed+=inverse(mat3(modelMatrix))*vec3(stageBend.y*sbS,-stageBend.x*sbS,0.); }')
      .replace('#include <project_vertex>', '#include <project_vertex>\nstageWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 stageWorld; uniform vec3 stageAir,stageRim,stageShadow,stageWeights; uniform vec4 stageAirParams,stageArches;\n'
      + shader.fragmentShader.replace('#include <opaque_fragment>', lighting+'\n#include <opaque_fragment>');
    // Encode positive view depth only for opaque scenery. Gameplay coverage stays at its native alpha.
    if (encode) shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
       '#include <dithering_fragment>\ngl_FragColor.a=.06+.35*vViewPosition.z/(16.+vViewPosition.z);');
  };
  m.customProgramCacheKey = () => [local ? 'local' : 'rail', encode, movingBroth, 'stage-air-v5'].join('-');
  return m;
}

