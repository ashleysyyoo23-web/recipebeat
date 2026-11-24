// Gyro axis fit: the gyro reports in a frame that differs from the accel frame by a signed permutation (any of the 48). _refit must recover it from motion.
const JC = require('../js/joycon.js');
let fails = 0; const ok = (c, m, e = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (e ? '  ' + e : '')); if (!c) fails++; };
const mats = { 'identity': [[1,0,0],[0,1,0],[0,0,1]], 'flip all': [[-1,0,0],[0,-1,0],[0,0,-1]], 'rot z 180 (flip x,y)': [[-1,0,0],[0,-1,0],[0,0,1]], 'flip x only': [[-1,0,0],[0,1,0],[0,0,1]], 'swap xy + flip': [[0,-1,0],[1,0,0],[0,0,-1]] };
const mul = (S, v) => [S[0][0]*v[0]+S[0][1]*v[1]+S[0][2]*v[2], S[1][0]*v[0]+S[1][1]*v[1]+S[1][2]*v[2], S[2][0]*v[0]+S[2][1]*v[1]+S[2][2]*v[2]];
const T = S => [[S[0][0],S[1][0],S[2][0]],[S[0][1],S[1][1],S[2][1]],[S[0][2],S[1][2],S[2][2]]];
for (const [name, Strue] of Object.entries(mats)) {
  const jc = new JC.JoyCon({ productId: 0x2006, opened: true, addEventListener() {} }); jc.cal = { T: [0,1,0], F: [0,0,1], R: [1,0,0] };
  // body rotates with angular velocity w(t) (sensor/accel frame); accel = gravity in that frame; gyro reports Strue^-1 * w  so that  S = Strue maps it back
  let a = [0.3, 0.2, 0.93], t = 0; const dt = .005; const Sinv = T(Strue);                  // signed permutations: inverse = transpose
  for (let n = 0; n < 2400; n++) {
    t += dt; const w = [Math.sin(t*3.1)*5, Math.cos(t*2.3)*4, Math.sin(t*1.7+1)*6];                // rad/s about all three axes
    // da/dt = -w x a  (body-frame vector of a fixed world direction)
    const c = JC.math.cross(w, a); a = [a[0]-c[0]*dt, a[1]-c[1]*dt, a[2]-c[2]*dt]; const l = Math.hypot(...a); a = a.map(x => x / l);
    const g = mul(Sinv, w).map(x => x * 180 / Math.PI);
    jc._imu(a, g);
  }
  jc._refit(true);
  const good = JSON.stringify(jc.S) === JSON.stringify(Strue);
  ok(good, 'recovers gyro map: ' + name, 'conf=' + jc.fitConf.toFixed(2) + (good ? '' : ' got ' + JSON.stringify(jc.S)));
}
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
