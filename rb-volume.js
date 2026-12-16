/* RecipeBeat 전체 소리 크기 (2026-12-15)
 * KEEP LIFE GOOD와 소리 크기를 맞추려고 RecipeBeat의 모든 소리(효과음·곡·목소리·영상)를 한 번에 줄인다.
 * 각 화면의 <head> 맨 앞에서 불러, 화면 코드는 그대로 두고 최종 출력에서만 줄인다.
 *   all: 모든 소리 크기(1 = 원래대로). 0.6 ≈ 4.4 작게 (12/16 0.68 → 0.6: 게임 소리가 크다고 해서 살짝 더 줄임)
 *   bgm: 메뉴 배경음악(bgm/select.mp3·menu.mp3)만 여기에 한 번 더 곱함. 0.69 → 전체로 0.47 ≈ 6.5 작게
 * 숫자만 바꾸고 저장 → 새로고침(F5) */
window.RB_VOL = { all: 0.6, bgm: 0.69 };
(() => {
  const K = window.RB_VOL.all;
  if (!(K > 0) || K === 1) return;
  // Web Audio: 스피커(destination)로 가는 연결 사이에 크기 K인 마디를 하나 끼운다(소리 장치마다 하나)
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...rest) {
    if (d && d.context && d === d.context.destination) {
      const c = d.context;
      if (!c.__rbVol) { const g = c.createGain(); g.gain.value = K; connect.call(g, d); c.__rbVol = g; }
      if (this !== c.__rbVol) return connect.call(this, c.__rbVol, ...rest);
    }
    return connect.call(this, d, ...rest);
  };
  // <audio>·<video>·new Audio(): volume에 K를 곱해서 넣는다(읽을 때는 원래 값)
  const p = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
    configurable: true, enumerable: p.enumerable,
    get() { return Math.min(1, p.get.call(this) / K); },
    set(v) { p.set.call(this, Math.max(0, Math.min(1, v * K))); }
  });
  // 처음부터 volume을 안 건드리는 영상·소리(기본 1)도 K로: 틀기 직전에 확인
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { if (!this.__rbVol) { this.__rbVol = 1; if (p.get.call(this) === 1) p.set.call(this, K); } return play.apply(this, a); };
})();
