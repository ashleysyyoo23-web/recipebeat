// A chop must register once whichever way the right-axis points (left Joy-Con after calibration), and the return stroke must not count.
const JC = require('../js/joycon.js'); let fails = 0; const ok = (c, m, e = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (e ? '  ' + e : '')); if (!c) fails++; };
function run(sign, pattern) {
  const jc = new JC.JoyCon({ productId: 0x2006, opened: true, addEventListener() {} }); jc.cal = { T: [0, 1, 0], F: [0, 0, 1], R: [1, 0, 0] }; jc.S = [[1,0,0],[0,1,0],[0,0,1]];
  let n = 0; jc.on('swing', () => n++);
  for (let i = 0; i < 400; i++) jc._imu([0, 0, 1], [0, 0, 0]);                            // settle
  for (const [ms, dps] of pattern) for (let i = 0; i < ms / 5; i++) jc._imu([0, 0, 1], [sign * dps, 0, 0]);
  return n;
}
const chopReturn = [[40, -700], [20, 0], [60, 450], [200, 0]], fast2 = [[40, -700], [30, 0], [50, 400], [60, 0], [40, -700], [30, 0], [50, 400], [200, 0]];
for (const sign of [1, -1]) {
  ok(run(sign, chopReturn) === 1, 'sign ' + sign + ': chop + return counts once', 'n=' + run(sign, chopReturn));
  ok(run(sign, [[300, 0], [200, 60], [200, 0]]) === 0, 'sign ' + sign + ': slow motion is not a swing');
}
// swing test tunes the threshold to the player (weak chopper -> low threshold, strong -> capped) and both Joy-Con sides behave the same
function tuned(pid, peakDps) {
  const jc = new JC.JoyCon({ productId: pid, opened: true, addEventListener() {} }); jc.cal = { T: [0, 1, 0], F: [0, 0, 1], R: [1, 0, 0] }; jc.S = [[1,0,0],[0,1,0],[0,0,1]];
  for (let i = 0; i < 400; i++) jc._imu([0, 0, 1], [0, 0, 0]); jc.startSwingTest();
  for (let k = 0; k < 3; k++) { for (let i = 0; i < 12; i++) jc._imu([0, 0, 1], [-peakDps, 0, 0]); for (let i = 0; i < 100; i++) jc._imu([0, 0, 1], [0, 0, 0]); }
  const r = jc.endSwingTest(); let n = 0; jc.on('swing', () => n++);
  for (let i = 0; i < 12; i++) jc._imu([0, 0, 1], [-peakDps, 0, 0]); for (let i = 0; i < 100; i++) jc._imu([0, 0, 1], [0, 0, 0]);
  return { r, n };
}
for (const [name, pid] of [['L', 0x2006], ['R', 0x2007]]) {
  const weak = tuned(pid, 230), strong = tuned(pid, 900);
  ok(weak.r.n === 3 && weak.r.thr < 130 && weak.n === 1, name + ': gentle chops (230 dps) are learned and then detected', JSON.stringify(weak.r) + ' n=' + weak.n);
  ok(strong.r.n === 3 && strong.r.thr <= 260 && strong.n === 1, name + ': hard chops (900 dps) keep the threshold capped', JSON.stringify(strong.r));
}
console.log('two quick chops (258 ms apart):', run(1, fast2), run(-1, fast2));
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
