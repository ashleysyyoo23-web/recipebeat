// 뚜껑이 열리는 순간의 화면 연출: 빛 터짐(플래시·빛줄기·충격파·반짝임) + 컨페티(종이·리본·스팽글·별)
// 캔버스 두 장: 빛과 컨페티 모두 결과 카드 '뒤'(글씨를 가리지 않게), 3D 장면 '앞'에서 그린다. 외부 라이브러리 없이 2D 캔버스로 그린다.
//
// celebrate({origins}) — origins: [{x, y, area: [x0, x1], power}] (CSS px)
//   power 1 = 알맞게(풀 컨페티), .4 = 덜 익음(조금), 0 = 탐(빛만 약하게, 컨페티 없음)

const PALETTE = ['#ff0f63', '#fde815', '#2fd3c6', '#ff8a1f', '#7b5cff', '#ffffff', '#4fb8ff', '#ff5fa8'];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function layer(z) {
  const c = document.createElement('canvas');
  Object.assign(c.style, {position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: z});
  document.body.appendChild(c); return c;
}
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function shade(hex, k) {   // 종이 뒷면은 조금 어둡게
  const n = parseInt(hex.slice(1), 16), f = v => Math.round(Math.min(255, Math.max(0, v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function makeCelebration() {
  const lightC = layer(4), paperC = layer(5);
  const lg = lightC.getContext('2d'), pg = paperC.getContext('2d');
  let W = 0, H = 0, S = 1, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; S = Math.min(W, H * 1.6) / 1600;   // 화면 크기에 비례
    for (const c of [lightC, paperC]) { c.width = W * dpr; c.height = H * dpr; }
  }
  resize(); addEventListener('resize', resize);

  let lights = [], bits = [], rain = [], running = false, last = 0, getOrigins = null;

  // ── 컨페티 조각 ─────────────────────────────────────────────
  function piece(x, y, ang, speed, power) {
    const r = Math.random(), color = pick(PALETTE);
    const kind = r < .66 ? 'paper' : r < .78 ? 'ribbon' : r < .92 ? 'sequin' : 'star';
    const v = speed * S;
    return {
      kind, color, back: shade(color, .62), x, y,
      vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
      w: (kind === 'paper' ? rand(10, 17) : kind === 'ribbon' ? rand(5, 7) : kind === 'sequin' ? rand(6, 9) : rand(10, 15)) * S * 1.6,
      h: (kind === 'paper' ? rand(6, 10) : kind === 'ribbon' ? rand(28, 44) : 0) * S * 1.6,
      rot: rand(0, Math.PI * 2), vrot: rand(-9, 9),
      flip: rand(0, Math.PI * 2), vflip: rand(8, 18),
      sway: rand(0, Math.PI * 2), swayRate: rand(2.5, 5), swayAmp: rand(20, 60) * S,
      drag: kind === 'ribbon' ? 2.4 : kind === 'sequin' ? 1.2 : 1.9,
      fall: kind === 'ribbon' ? 150 : kind === 'sequin' ? 420 : 240,   // 다 퍼진 뒤 떨어지는 속도(px/s, 1600px 기준)
      age: 0, life: rand(3.6, 5.4), power,
    };
  }
  function cannon(x, y, n, ang, spread, sMin, sMax, delay = 0, power = 1) {
    for (let i = 0; i < n; i++) {
      const p = piece(x, y, ang + rand(-spread, spread), rand(sMin, sMax), power);
      p.age = -delay - rand(0, .12); bits.push(p);
    }
  }
  function drawPiece(g, p, alpha) {
    g.save(); g.globalAlpha = alpha; g.translate(p.x, p.y); g.rotate(p.rot);
    const flip = Math.cos(p.flip);
    if (p.kind === 'paper') {   // 공중에서 뒤집히는 종이: 세로로 눌렸다 펴지며 앞뒷면 색이 바뀐다
      g.scale(1, Math.max(.08, Math.abs(flip)));
      g.fillStyle = flip > 0 ? p.color : p.back; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * .3);   // 윗면 광택
    } else if (p.kind === 'ribbon') {   // 꼬불거리는 리본(물결 띠)
      g.scale(Math.max(.25, Math.abs(flip)), 1);
      g.strokeStyle = flip > 0 ? p.color : p.back; g.lineWidth = p.w; g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i <= 10; i++) { const s = i / 10, yy = (s - .5) * p.h, xx = Math.sin(s * 4.5 + p.age * 7 + p.sway) * p.w * .9; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
      g.stroke();
    } else if (p.kind === 'sequin') {   // 반짝이는 동그란 스팽글
      const sx = Math.max(.15, Math.abs(flip));
      g.scale(sx, 1); g.fillStyle = p.color; g.beginPath(); g.arc(0, 0, p.w / 2, 0, Math.PI * 2); g.fill();
      if (flip > .7) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(-p.w * .14, -p.w * .14, p.w * .16, 0, Math.PI * 2); g.fill(); }
    } else {   // 별: 노란 별 + 은은한 빛
      const R = p.w / 2;
      g.shadowColor = '#fff3a0'; g.shadowBlur = 12 * S * 1.6;
      g.fillStyle = '#ffe14a'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * .45 : R; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function stepPiece(p, dt) {
    p.age += dt; if (p.age < 0) return;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k + 1500 * S * dt;                       // 중력 + 공기 저항
    const term = p.fall * S; if (p.vy > term) p.vy += (term - p.vy) * Math.min(1, dt * 6);   // 종이는 천천히 팔랑이며 떨어진다
    p.sway += p.swayRate * dt;
    const swayV = p.vy > 0 ? Math.cos(p.sway) * p.swayAmp * p.swayRate * .5 : 0;
    p.x += (p.vx + swayV) * dt; p.y += p.vy * dt;
    p.rot += p.vrot * dt * (p.vy > 0 ? .45 : 1); p.flip += p.vflip * dt;
  }

  // ── 빛 ─────────────────────────────────────────────────────
  function drawLights(dt) {
    lg.setTransform(dpr, 0, 0, dpr, 0, 0); lg.clearRect(0, 0, W, H);
    const origins = getOrigins ? getOrigins() : [];
    lights = lights.filter(L => (L.age += dt) < L.life);
    for (const L of lights) {
      const o = origins[L.side] || L, k = L.age / L.life, x = o.x, y = o.y;
      const [x0, x1] = o.area || [0, W];
      lg.save(); lg.beginPath(); lg.rect(x0, 0, x1 - x0, H); lg.clip();
      lg.globalCompositeOperation = 'lighter';
      if (L.type === 'flash') {   // 화면을 하얗게 덮었다가 빠지는 섬광
        const a = (1 - k) ** 2.6 * .55 * L.power;
        const R = Math.max(W, H) * (.35 + .9 * (1 - (1 - k) ** 3));
        const gr = lg.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, `rgba(255,252,235,${a})`); gr.addColorStop(.35, `rgba(255,226,160,${a * .55})`); gr.addColorStop(1, 'rgba(255,200,120,0)');
        lg.fillStyle = gr; lg.fillRect(x0, 0, x1 - x0, H);
      } else if (L.type === 'rays') {   // 뒤에서 돌며 퍼지는 빛줄기
        const inn = Math.min(1, L.age / .12), a = inn * (1 - k) ** 1.8 * .28 * L.power;
        const R = Math.max(W, H) * (.5 + .5 * k), n = 14, rot = L.age * .45 + L.seed;
        const gr = lg.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, `rgba(255,244,200,${a})`); gr.addColorStop(.5, `rgba(255,214,120,${a * .45})`); gr.addColorStop(1, 'rgba(255,200,100,0)');
        lg.fillStyle = gr; lg.beginPath();
        for (let i = 0; i < n; i++) {
          const a0 = rot + i * Math.PI * 2 / n, wdt = (i % 2 ? .07 : .12);
          lg.moveTo(x, y); lg.lineTo(x + Math.cos(a0 - wdt) * R, y + Math.sin(a0 - wdt) * R); lg.lineTo(x + Math.cos(a0 + wdt) * R, y + Math.sin(a0 + wdt) * R); lg.closePath();
        }
        lg.fill();
      } else if (L.type === 'ring') {   // 충격파 고리
        const R = Math.max(0, Math.max(W, H) * .55 * (1 - (1 - k) ** 3)), a = (1 - k) ** 1.8 * .55 * L.power;
        lg.strokeStyle = `rgba(255,248,220,${a})`; lg.lineWidth = (26 * (1 - k) + 2) * S * 1.6;
        lg.beginPath(); lg.ellipse(x, y, R, R * .62, 0, 0, Math.PI * 2); lg.stroke();
      } else if (L.type === 'glint') {   // 접시 둘레에서 반짝 빛나는 십자 별빛
        const a = Math.sin(Math.PI * Math.min(1, k * 1.0)) * L.power, s = L.size * S * (0.6 + .6 * Math.sin(Math.PI * k));
        const gx = x + L.dx * S, gy = y + L.dy * S;
        const gr = lg.createRadialGradient(gx, gy, 0, gx, gy, s * .5);
        gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,240,190,0)');
        lg.fillStyle = gr; lg.beginPath(); lg.arc(gx, gy, s * .5, 0, Math.PI * 2); lg.fill();
        lg.fillStyle = `rgba(255,255,240,${a})`;
        lg.beginPath(); lg.moveTo(gx - s, gy); lg.quadraticCurveTo(gx, gy, gx, gy - s); lg.quadraticCurveTo(gx, gy, gx + s, gy); lg.quadraticCurveTo(gx, gy, gx, gy + s); lg.quadraticCurveTo(gx, gy, gx - s, gy); lg.fill();
      }
      lg.restore();
    }
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    drawLights(dt);
    pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.clearRect(0, 0, W, H);
    for (const r of rain) { r.t -= dt; while (r.t <= 0 && r.n > 0) { r.t += r.every; r.n--; const p = piece(rand(r.x0, r.x1), -30 * S, Math.PI / 2 + rand(-.3, .3), rand(80, 220), r.power); bits.push(p); } }
    rain = rain.filter(r => r.n > 0);
    bits = bits.filter(p => p.age < p.life && p.y < H + 120);
    for (const p of bits) {
      stepPiece(p, dt); if (p.age < 0) continue;
      const fade = Math.min(1, (p.life - p.age) / .8);
      drawPiece(pg, p, fade);
    }
    if (lights.length || bits.length || rain.length) requestAnimationFrame(frame); else { running = false; lg.clearRect(0, 0, W, H); pg.clearRect(0, 0, W, H); }
  }
  function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  return {
    // origins(): 매 프레임 접시의 화면 위치를 돌려준다(카메라가 계속 다가가도 빛이 접시를 따라간다)
    fire(originsFn) {
      getOrigins = originsFn;
      const origins = originsFn();
      origins.forEach((o, side) => {
        const pw = o.power, [x0, x1] = o.area || [0, W], cx = (x0 + x1) / 2, span = x1 - x0;
        const lightPow = pw > 0 ? 1 : .35;
        lights.push({type: 'flash', side, age: 0, life: .4, power: lightPow * (reduce ? .5 : 1)});
        if (reduce) return;
        lights.push({type: 'rays', side, age: 0, life: 1.9, power: lightPow, seed: Math.random() * 6});
        lights.push({type: 'ring', side, age: 0, life: .7, power: lightPow});
        if (pw > 0) for (let i = 0; i < 9; i++) lights.push({type: 'glint', side, age: -rand(.05, .9), life: rand(.45, .7), power: .9, size: rand(40, 80), dx: rand(-320, 320), dy: rand(-200, 120)});
        if (pw <= 0) return;
        const n = Math.round(pw * (span < W ? .6 : 1) * 130);
        cannon(o.x, o.y - 30 * S, n, -Math.PI / 2, .85, 900, 1750, 0, pw);                          // 접시에서 위로 펑
        cannon(x0 + span * .02, H + 10, Math.round(n * .75), -Math.PI / 2 + .42, .26, 1500, 2300, .12, pw);   // 왼쪽 아래 대포
        cannon(x1 - span * .02, H + 10, Math.round(n * .75), -Math.PI / 2 - .42, .26, 1500, 2300, .12, pw);   // 오른쪽 아래 대포
        rain.push({x0, x1, n: Math.round(70 * pw * (span < W ? .6 : 1)), every: .035, t: .7, power: pw});   // 이어서 위에서 살랑살랑
        void cx;
      });
      kick();
    },
  };
}
