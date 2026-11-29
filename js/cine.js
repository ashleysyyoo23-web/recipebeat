// Cine: 카메라·조명 연출 레이어 (스텁). 호출부는 scenes_rhythm.js / scenes_device.js 에 이미 연결돼 있음.
// 실제 연출을 구현할 때까지는 아무 것도 하지 않는다.
const Cine = {
  start(scene) {},
  frame(scene, t, dt) {},
  judge(kind, portrait) {},
  milestone() {},
  tap() {},
  finale() {},
  stop() {},
};
