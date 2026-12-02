import * as THREE from 'three';
export function makeWorldEnv(renderer) {                                          // 은은한 환경광: 소프트박스 몇 장이 달린 하늘 그라데이션
  const sc = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){vec3 top=vec3(.95,.97,1.),mid=vec3(.78,.76,.72),bot=vec3(.34,.28,.22);float h=p.y;vec3 c=h>0.?mix(mid,top,smoothstep(0.,.8,h)):mix(mid,bot,(1.-smoothstep(-.6,0.,h)));gl_FragColor=vec4(c,1.);}' }));
  sc.add(dome);
  for (const [pos, size, rgb] of [[[-14, 16, 12], [16, 10], [3.2, 3, 2.6]], [[16, 8, -6], [8, 14], [1.4, 1.5, 1.7]], [[0, 10, -22], [22, 6], [2.4, 2.4, 2.2]]]) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...rgb, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }));
    card.position.set(...pos); card.lookAt(0, 0, 0); sc.add(card);
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(sc, .03); g.dispose(); dome.geometry.dispose(); return t.texture;
}

