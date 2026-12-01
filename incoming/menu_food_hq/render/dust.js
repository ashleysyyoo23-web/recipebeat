import * as T from 'three';
export function makeDust(high) {   // 공중에 천천히 떠다니는 부드러운 빛 알갱이(보케)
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
      float a=alpha*((1.-smoothstep(.55,1.,d))*.75+.25*smoothstep(.78,.92,d)*(1.-smoothstep(.92,1.,d)));
      gl_FragColor=vec4(1.,.96,.86,a);
      #include <colorspace_fragment>
    }`});
  const pts=new T.Points(g,mat);pts.frustumCulled=false;pts.renderOrder=4;return pts;
}

