// Recipe Slash • local, indexed clay miniatures. Dimensions are in rail-world units.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = 2 * Math.PI;
const v = (a) => new T.Vector3(...a);
const palettes = {
  board: ['#557b70', '#fff2bc', '#e0cc92'],
  stove: ['#555179', '#a8e4ff', '#9daaca'],
  oven: ['#794051', '#ffd296', '#eda569'],
};

// Components carry a linear vertex colour, metallic finish and an incandescent accent.
function sculpt(zone, draw) {
  const parts = [],
    shadow = new T.Color(palettes[zone][0]),
    paint = new T.Color();
  function add(g, color, pos, scale, rot, metal = 0, glow = 0) {
    g.scale(...scale);
    g.rotateX(rot[0]);
    g.rotateY(rot[1]);
    g.rotateZ(rot[2]);
    g.translate(...pos);
    g.deleteAttribute('uv');
    g.computeBoundingBox();
    const p = g.attributes.position,
      n = g.attributes.normal,
      box = g.boundingBox;
    const rgb = [],
      finish = [],
      base = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      const h = (p.getY(i) - box.min.y) / Math.max(0.001, box.max.y - box.min.y);
      paint
        .copy(base)
        .lerp(shadow, 0.15 * (1 - h) * (1 - h))
        .multiplyScalar(0.83 + 0.17 * h + 0.055 * Math.max(0, n.getY(i)));
      rgb.push(paint.r, paint.g, paint.b);
      finish.push(metal, glow);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setAttribute('finish', new T.Float32BufferAttribute(finish, 2));
    parts.push(g);
    return g;
  }
  const still = [0, 0, 0],
    one = [1, 1, 1];
  const egg = (p, s, c, r = still, m = 0) => add(new T.SphereGeometry(1, 16, 11), c, p, s, r, m);
  const lathe = (p, profile, c, s = one, m = 0, r = still) =>
    add(
      new T.LatheGeometry(
        profile.map((a) => new T.Vector2(...a)),
        32,
      ),
      c,
      p,
      s,
      r,
      m,
    );
  const stroke = (points, rad, c, m = 0, glow = 0) =>
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map(v)),
        Math.max(7, (points.length - 1) * 5),
        rad,
        8,
        false,
      ),
      c,
      still,
      one,
      still,
      m,
      glow,
    );
  const ring = (p, R, r, c, m = 0, glow = 0, s = one) =>
    add(new T.TorusGeometry(R, r, 8, 48), c, p, s, [-Math.PI / 2, 0, 0], m, glow);
  // Tapered, folded blade with two sides and a raised midrib. Its azimuth rotates around the stem.
  function leaf(p, angle, length, width, rise, c) {
    const xyz = [],
      idx = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8,
        w = width * (0.035 + 0.965 * Math.pow(Math.sin(Math.PI * t), 0.76));
      for (const side of [-1, 0, 1])
        xyz.push(
          side * w,
          rise * t + 0.13 * length * Math.sin(Math.PI * t) + (side === 0 ? 0.12 * w : 0),
          length * t,
        );
    }
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 2; j++) {
        const a = i * 3 + j;
        idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, c, p, one, [0, angle, 0]);
  }
  draw({ egg, lathe, stroke, ring, leaf, add });
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function tomato(b) {
  const g = new T.SphereGeometry(1, 28, 18),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      l = 1 + 0.055 * Math.cos(6 * Math.atan2(z, x)) * Math.pow(Math.abs(y), 0.8);
    p.setXYZ(i, x * l, y * (1 - 0.12 * Math.pow(Math.abs(y), 8)), z * l);
  }
  g.computeVertexNormals();
  b.add(g, '#f34b35', [0, 0.95, 0], [1.09, 1.04, 1.04], [0, 0, 0]);
  for (let i = 0; i < 6; i++) b.leaf([0, 1.9, 0], (i * tau) / 6, 0.68, 0.125, -0.16, '#407c35');
  b.stroke(
    [
      [0, 1.86, 0],
      [0.03, 2.05, 0],
      [0.14, 2.22, -0.04],
    ],
    0.067,
    '#497a37',
  );
}
function radish(b) {
  b.lathe(
    [0, 0, 0],
    [
      [0.015, 0],
      [0.06, 0.12],
      [0.27, 0.22],
      [0.65, 0.34],
      [0.87, 0.64],
      [0.86, 0.94],
      [0.72, 1.16],
      [0.46, 1.28],
      [0.01, 1.31],
    ],
    '#cc3979',
  );
  b.stroke(
    [
      [0, 0.2, 0],
      [-0.08, 0.09, 0],
      [-0.22, 0.02, 0.05],
    ],
    0.031,
    '#f5d3af',
  );
  for (let i = 0; i < 6; i++)
    b.leaf([0, 1.24, 0], i * 1.17, 0.53 + 0.13 * (i % 2), 0.2, 0.72 + 0.25 * Math.sin(i), '#72a648');
}
function cabbage(b) {
  b.egg([0, 0.86, 0], [0.88, 0.83, 0.84], '#91b14f');
  // Cupped leaves overlap the central head like shingles. Painted veins follow the leaf surface.
  for (let i = 0; i < 9; i++) {
    const angle = (i * tau) / 9,
      high = 0.97 + (0.29 * (i % 3)) / 2;
    function surface(h, w) {
      const a = angle + w * (0.36 + 0.2 * Math.sin(Math.PI * h)),
        r = 0.42 + 0.52 * Math.sin(0.23 + 2.29 * h) + 0.07 * (1 - w * w) * Math.sin(Math.PI * h);
      return [
        r * Math.sin(a),
        0.09 + high * h + 0.18 * (1 - w * w) * h + 0.026 * Math.sin(w * 6 + i) * h,
        r * Math.cos(a),
      ];
    }
    const xyz = [],
      idx = [];
    for (let y = 0; y <= 7; y++) for (let x = 0; x <= 8; x++) xyz.push(...surface(y / 7, x / 4 - 1));
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 8; x++) {
        const a = y * 9 + x;
        idx.push(a, a + 1, a + 9, a + 1, a + 10, a + 9);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add(g, i % 2 ? '#79a542' : '#619343', [0, 0, 0], [1, 1, 1], [0, 0, 0]);
    b.stroke([surface(0.08, 0), surface(0.39, 0), surface(0.67, 0), surface(0.89, 0)], 0.014, '#b5cb76');
    for (const side of [-1, 1])
      b.stroke(
        [surface(0.36, 0), surface(0.51, 0.25 * side), surface(0.66, 0.56 * side)],
        0.009,
        '#9ebd61',
      );
  }
}
function broccoli(b) {
  b.lathe(
    [0, 0, 0],
    [
      [0.02, 0],
      [0.26, 0],
      [0.29, 0.1],
      [0.22, 0.38],
      [0.21, 0.71],
      [0.28, 0.89],
      [0.02, 0.93],
    ],
    '#9cb563',
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7,
      x = 0.53 * Math.cos(a),
      z = 0.51 * Math.sin(a),
      h = 0.99 + 0.1 * Math.sin(a * 3);
    b.stroke(
      [
        [0, 0.53, 0],
        [x * 0.52, 0.79, z * 0.52],
        [x, h, z],
      ],
      0.105,
      '#81a651',
    );
    b.egg([x, h + 0.1, z], [0.43, 0.39, 0.44], i % 3 === 0 ? '#518844' : '#589044');
    b.egg([x * 1.13, h + 0.27, z * 1.1], [0.27, 0.22, 0.27], '#699749');
  }
  b.egg([0, 1.45, 0], [0.52, 0.42, 0.52], '#669846');
}
function utensil(b, fork) {
  b.lathe(
    [0, 0, 0],
    [
      [0.02, 0],
      [0.12, 0.04],
      [0.145, 0.14],
      [0.12, 1.06],
      [0.086, 1.24],
      [0.02, 1.26],
    ],
    '#c88959',
  );
  b.lathe(
    [0, 1.13, 0],
    [
      [0.06, 0],
      [0.107, 0.04],
      [0.105, 0.2],
      [0.071, 0.24],
    ],
    '#f1c783',
    [1, 1, 1],
    0.46,
  );
  b.stroke(
    [
      [0, 1.3, 0],
      [0, 1.7, -0.03],
      [0, 2.02, 0.04],
    ],
    0.068,
    '#c1c3ca',
    0.72,
  );
  if (fork) {
    b.egg([0, 2.05, 0.04], [0.29, 0.24, 0.07], '#c6bec5', [0, 0, 0], 0.67);
    for (const x of [-0.225, -0.075, 0.075, 0.225]) {
      b.stroke(
        [
          [x * 0.78, 2.1, 0.04],
          [x, 2.31, 0.06],
          [x, 2.69, 0.09],
        ],
        0.042,
        '#c8c4cb',
        0.68,
      );
      b.egg([x, 2.69, 0.09], [0.042, 0.078, 0.042], '#ced0d0', [0, 0, 0], 0.65);
    }
  } else {
    const profile = [
      [0.005, -0.16],
      [0.35, -0.145],
      [0.72, -0.08],
      [0.94, -0.02],
      [1, 0.025],
      [0.97, 0.055],
      [0.78, 0.005],
      [0.4, -0.055],
      [0.005, -0.065],
    ];
    b.lathe([0, 2.37, 0.05], profile, '#ddd4ce', [0.37, 0.7, 0.56], 0.66, [Math.PI * 0.46, 0, 0]);
  }
}
function carrot(b) {
  b.lathe(
    [0, 0, 0],
    [
      [0.012, 0],
      [0.12, 0.24],
      [0.32, 0.8],
      [0.48, 1.48],
      [0.46, 1.72],
      [0.31, 1.83],
      [0.01, 1.88],
    ],
    '#f59538',
  );
  for (let i = 0; i < 3; i++)
    b.stroke(
      [
        [-0.14, 0.75 + i * 0.32, 0.27 + i * 0.05],
        [0.02, 0.72 + i * 0.32, 0.32 + i * 0.06],
        [0.15, 0.75 + i * 0.32, 0.28 + i * 0.06],
      ],
      0.019,
      '#ce742a',
    );
  for (let i = 0; i < 5; i++)
    b.leaf([0, 1.82, 0], i * 1.29, 0.4, 0.13, 0.75 + (i % 2) * 0.31, '#68a049');
}

function hob(b) {
  b.lathe(
    [0, 0, 0],
    [
      [0.01, 0.015],
      [1.25, 0.015],
      [1.31, 0.055],
      [1.3, 0.09],
      [1.23, 0.12],
      [0.01, 0.12],
    ],
    '#263344',
    [1, 1, 1],
    0.42,
  );
  b.ring([0, 0.127, 0], 1.12, 0.028, '#1666ff', 0.12, 2.9);
  b.ring([0, 0.128, 0], 0.92, 0.012, '#3f60ff', 0, 1.5);
}
function stockpot(b) {
  hob(b);
  b.lathe(
    [0, 0.13, 0],
    [
      [0.01, 0],
      [0.65, 0],
      [0.78, 0.09],
      [0.81, 0.25],
      [0.82, 0.85],
      [0.77, 0.9],
      [0.04, 0.91],
    ],
    '#92cfc4',
    [1, 1, 1],
    0.22,
  );
  b.lathe(
    [0, 1.01, 0],
    [
      [0.01, 0],
      [0.84, 0],
      [0.86, 0.055],
      [0.79, 0.105],
      [0.5, 0.16],
      [0.02, 0.17],
    ],
    '#bce0ce',
    [1, 1, 1],
    0.3,
  );
  b.stroke(
    [
      [-0.22, 1.17, 0],
      [-0.15, 1.37, 0],
      [0.14, 1.37, 0],
      [0.22, 1.17, 0],
    ],
    0.058,
    '#53687a',
    0.48,
  );
  for (const k of [-1, 1])
    b.stroke(
      [
        [k * 0.77, 0.77, -0.2],
        [k * 1.04, 0.8, -0.18],
        [k * 1.07, 0.8, 0.16],
        [k * 0.77, 0.77, 0.21],
      ],
      0.064,
      '#586579',
      0.4,
    );
}
function kettle(b) {
  hob(b);
  b.lathe(
    [0, 0.13, 0],
    [
      [0.01, 0],
      [0.51, 0],
      [0.71, 0.17],
      [0.8, 0.52],
      [0.75, 0.82],
      [0.55, 1.04],
      [0.31, 1.13],
      [0.01, 1.14],
    ],
    '#f5d8c5',
  );
  b.lathe(
    [0, 1.23, 0],
    [
      [0.01, 0],
      [0.46, 0],
      [0.52, 0.06],
      [0.41, 0.14],
      [0.01, 0.2],
    ],
    '#ffe5cb',
  );
  b.egg([0, 1.49, 0], [0.13, 0.14, 0.13], '#bf988c');
  b.stroke(
    [
      [0.61, 0.42, -0.04],
      [0.99, 0.49, -0.05],
      [1.08, 0.98, -0.04],
      [0.9, 1.13, -0.03],
      [0.6, 0.97, 0],
    ],
    0.096,
    '#e6c2ac',
  );
  b.lathe(
    [-0.57, 0.53, 0],
    [
      [0.22, 0],
      [0.24, 0.19],
      [0.16, 0.44],
      [0.13, 0.69],
      [0.17, 0.76],
      [0.12, 0.78],
      [0.105, 0.65],
    ],
    '#efcfb6',
    [1, 1, 1],
    0,
    [0, 0, 0.68],
  );
}
function bottles(b, kind) {
  const soy = kind === 'soy',
    oil = kind === 'oil',
    rice = kind === 'rice';
  const r = soy ? 0.36 : oil ? 0.46 : rice ? 0.69 : 0.44,
    y = soy ? 2.5 : oil ? 1.96 : rice ? 2.14 : 1.48;
  const fill = soy ? '#382d3d' : oil ? '#db9b39' : rice ? '#e8c28d' : '#ac5340';
  // The inner fill leaves a genuinely clear air gap under the neck. Glass is drawn separately.
  const profile =
    soy || oil
      ? [
          [0.02, 0.04],
          [0.88, 0.04],
          [1, 0.11],
          [1, 0.55],
          [0.92, 0.66],
          [0.63, 0.72],
          [0.02, 0.72],
        ]
      : [
          [0.02, 0.04],
          [0.87, 0.04],
          [1, 0.11],
          [1, 0.68],
          [0.96, 0.72],
          [0.6, 0.75],
          [0.03, 0.72],
        ];
  b.lathe([0, 0, 0], profile, fill, [r * 0.94, y, r * 0.94], oil ? 0.13 : 0.015);
  if (oil)
    for (let i = 0; i < 5; i++) b.ring([0, y * (0.18 + i * 0.075), 0], r * 0.94, 0.02, '#ecc370', 0.17);
  const neck = soy || oil ? 0.43 : 0.91,
    cap = soy ? '#d9483e' : oil ? '#edbd54' : rice ? '#bb875b' : '#54846d';
  b.lathe(
    [0, y, 0],
    [
      [0.01, 0],
      [neck * 0.94, 0],
      [neck * 1.04, 0.05],
      [neck * (soy ? 1.25 : 1.03), 0.2],
      [neck, 0.23],
      [0.01, 0.23],
    ],
    cap,
    [r, soy ? 1.35 : 0.88, r],
    0.17,
  );
  for (const dy of [0.04, 0.085]) b.ring([0, y + dy, 0], r * neck, 0.013, cap, 0.25);
  if (rice) {
    // Only a few broad kernels at the surface; the body reads as one soft mass.
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        d = 0.39 * Math.sqrt(i / 13);
      b.egg([Math.cos(a) * d, y * 0.733, Math.sin(a) * d], [0.087, 0.039, 0.048], '#f3d6a5', [0, a, 0]);
    }
  }
  if (!rice && !oil)
    b.lathe(
      [0, y * 0.24, 0],
      [
        [1, 0],
        [1, 0.31],
      ],
      soy ? '#d6a969' : '#e2c99d',
      [r * 0.96, y, r * 0.96],
    );
}
function glassShell(b, kind) {
  const amp = { soy: [0.36, 2.5], oil: [0.46, 1.96], rice: [0.69, 2.14], spice: [0.44, 1.48] }[kind];
  const profile =
    kind === 'soy' || kind === 'oil'
      ? [
          [0.02, 0],
          [0.89, 0],
          [1, 0.06],
          [1.01, 0.54],
          [0.95, 0.66],
          [0.52, 0.79],
          [0.4, 0.87],
          [0.4, 1.02],
        ]
      : [
          [0.02, 0],
          [0.9, 0],
          [1, 0.05],
          [1, 0.83],
          [0.96, 0.91],
          [0.87, 0.95],
          [0.87, 1.01],
        ];
  b.lathe([0, 0, 0], profile, '#e8f3ff', [amp[0], amp[1], amp[0]], 0.2);
}

function tray(b) {
  // A rounded rectangular pan with an inset bottom, flared rim and two loop handles.
  const p = [],
    idx = [],
    prof = [
      [0.96, 0.48, 0.06],
      [1.04, 0.55, 0.09],
      [1.13, 0.64, 0.36],
      [1.13, 0.64, 0.4],
      [1.08, 0.59, 0.4],
      [1.01, 0.52, 0.16],
      [0.015, 0.012, 0.16],
    ];
  for (const [w, d, h] of prof)
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48,
        c = Math.cos(a),
        s = Math.sin(a);
      p.push(w * Math.sign(c) * Math.abs(c) ** 0.41, h, d * Math.sign(s) * Math.abs(s) ** 0.41);
    }
  for (let j = 1; j < prof.length; j++)
    for (let i = 0; i < 48; i++) {
      const a = (j - 1) * 48 + i,
        n = (j - 1) * 48 + ((i + 1) % 48);
      idx.push(a, a + 48, n, n, a + 48, n + 48);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, '#c17a4c', [0, 0, 0], [1, 1, 1], [0, 0, 0], 0.5);
  for (const k of [-1, 1])
    b.stroke(
      [
        [k * 0.96, 0.33, -0.26],
        [k * 1.23, 0.5, -0.22],
        [k * 1.24, 0.5, 0.23],
        [k * 0.97, 0.33, 0.27],
      ],
      0.048,
      '#ca8e5d',
      0.58,
    );
  for (const [x, z, s] of [
    [-0.54, 0.13, 0.33],
    [0.49, 0.2, 0.29],
    [-0.13, -0.23, 0.26],
  ]) {
    b.egg([x, 0.33, z], [s, 0.85 * s, 0.91 * s], '#e2b86f', [0.08, 0.28, -0.1]);
    for (let i = 0; i < 3; i++)
      b.egg(
        [x + (i - 1) * 0.09, 0.33 + s * 0.68, z + s * 0.43 - 0.025 * i],
        [0.022, 0.016, 0.02],
        '#b58853',
      );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    b.egg(
      [-0.13 + 0.095 * Math.cos(a), 0.32, 0.31 + 0.094 * Math.sin(a)],
      [0.1, 0.13, 0.1],
      i % 2 ? '#f2e2c4' : '#f5e9d8',
    );
  }
  b.lathe(
    [-0.13, 0.39, 0.31],
    [
      [0.09, 0],
      [0.05, 0.085],
      [0.025, 0.18],
      [0.006, 0.19],
    ],
    '#edd6bd',
  );
  // The cut face sits above the rind with its own seed cavity.
  const x = 0.19,
    z = -0.12;
  b.egg([x, 0.49, z], [0.48, 0.43, 0.32], '#66784c');
  b.egg([x, 0.5, z + 0.17], [0.43, 0.375, 0.21], '#f4ad44');
  b.egg([x, 0.5, z + 0.33], [0.2, 0.16, 0.068], '#c87634');
  for (let i = 0; i < 4; i++)
    b.egg(
      [x + Math.cos(i * 1.7) * 0.12, 0.5 + Math.sin(i * 1.7) * 0.08, z + 0.38],
      [0.052, 0.025, 0.021],
      '#f6d390',
      [0, 0, i],
    );
}
function glove(b) {
  b.egg([0, 0.88, 0], [0.49, 0.82, 0.225], '#c48150', [0, 0, -0.13]);
  b.egg([-0.42, 0.8, 0.012], [0.19, 0.38, 0.17], '#cb8959', [0, 0, 0.52]);
  b.lathe(
    [0, 0, 0],
    [
      [0.01, 0],
      [0.9, 0],
      [1, 0.065],
      [0.96, 0.23],
      [0.82, 0.26],
      [0.01, 0.25],
    ],
    '#aa674b',
    [0.42, 1, 0.23],
  );
  // Convex front follows the silhouette so the quilting sits on the fabric.
  for (const slope of [-0.72, 0.72])
    for (let i = -2; i <= 2; i++) {
      const points = [];
      for (let j = 0; j <= 24; j++) {
        const x = (j - 12) * 0.041,
          y = 0.89 + i * 0.27 + slope * x,
          f = 1 - (x / 0.49) ** 2 - ((y - 0.88) / 0.82) ** 2;
        if (f > 0.11) points.push([x, y, 0.225 * Math.sqrt(f) + 0.013]);
      }
      if (points.length > 2)
        b.stroke([points[0], points[Math.floor(points.length / 2)], points.at(-1)], 0.01, '#dfaa78');
    }
}
function tongs(b) {
  for (const k of [-1, 1]) {
    b.stroke(
      [
        [0, 0.1, -0.92],
        [k * 0.12, 0.12, -0.79],
        [k * 0.18, 0.105, 0.12],
        [k * 0.27, 0.16, 0.86],
      ],
      0.044,
      '#c8aaa1',
      0.74,
    );
    b.egg([k * 0.27, 0.17, 0.85], [0.12, 0.063, 0.23], '#d6b8a9', [0, k * 0.12, 0], 0.7);
  }
  b.ring([0, 0.105, -0.86], 0.12, 0.03, '#b78b6c', 0.65);
}
function leek(b) {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.22,
      z = (i % 2) * 0.16;
    b.lathe(
      [x, 0.16, z],
      [
        [0.02, -0.79],
        [0.12, -0.77],
        [0.14, -0.55],
        [0.145, 0.4],
        [0.13, 0.65],
        [0.02, 0.68],
      ],
      '#eae0af',
      [1, 1, 1],
      0,
      [Math.PI / 2, 0, 0],
    );
    for (let j = 0; j < 3; j++)
      b.leaf(
        [x, 0.15, z + 0.39],
        (j - 1) * 0.28,
        0.82 + 0.16 * (i % 2),
        0.095,
        0.22 + 0.15 * j,
        j % 2 ? '#96ae69' : '#7b995c',
      );
    b.lathe(
      [x, 0.16, z - 0.775],
      [
        [0.082, -0.012],
        [0.085, 0],
        [0.071, 0.003],
      ],
      '#c7bc87',
      [1, 1, 1],
      0,
      [Math.PI / 2, 0, 0],
    );
  }
}
function mushrooms(b) {
  for (const [x, z, s] of [
    [-0.38, 0.15, 0.71],
    [0.28, 0.23, 0.52],
    [0.05, -0.16, 1],
    [-0.55, -0.25, 0.47],
    [0.55, -0.12, 0.79],
  ]) {
    b.lathe(
      [x, 0, z],
      [
        [0.01, 0],
        [0.17, 0],
        [0.2, 0.11],
        [0.16, 0.44],
        [0.13, 0.72],
        [0.16, 0.76],
      ],
      '#f5ddc3',
      [s, s, s],
    );
    b.lathe(
      [x, s * 0.59, z],
      [
        [0.01, 0],
        [0.25, 0],
        [0.43, 0.04],
        [0.46, 0.105],
        [0.4, 0.23],
        [0.26, 0.34],
        [0.02, 0.39],
      ],
      '#c6977c',
      [s, s, s],
    );
  }
}
function gratin(b) {
  b.lathe(
    [0, 0.015, 0],
    [
      [0.01, 0.02],
      [0.68, 0.02],
      [0.83, 0.09],
      [0.95, 0.42],
      [1.02, 0.46],
      [1.02, 0.51],
      [0.93, 0.53],
      [0.86, 0.45],
      [0.78, 0.18],
      [0.01, 0.17],
    ],
    '#f4daaa',
    [1.08, 1, 0.78],
  );
  for (const k of [-1, 1])
    b.stroke(
      [
        [k * 0.9, 0.38, -0.15],
        [k * 1.22, 0.43, -0.14],
        [k * 1.22, 0.43, 0.14],
        [k * 0.9, 0.38, 0.15],
      ],
      0.052,
      '#e7c390',
    );
}
function arch(b) {
  const arc = (r, depth) =>
    Array.from({ length: 21 }, (_, i) => {
      const a = (i * Math.PI) / 20;
      return [r * Math.cos(a), 0.08 + r * Math.sin(a), depth];
    });
  b.stroke(arc(11.22, 0), 0.16, '#a25a40', 0.55);
  b.stroke(arc(11.03, 0.13), 0.063, '#ff611b', 0.05, 3.8);
  b.stroke(arc(11.02, 0.17), 0.025, '#ffa24f', 0, 3.2);
}

const recipes = {
  board: {
    tomato,
    radish,
    cabbage,
    broccoli,
    carrot,
    fork: (b) => utensil(b, true),
    spoon: (b) => utensil(b, false),
  },
  stove: {
    kettle,
    stockpot,
    hob,
    soy: (b) => bottles(b, 'soy'),
    oil: (b) => bottles(b, 'oil'),
    rice: (b) => bottles(b, 'rice'),
    spice: (b) => bottles(b, 'spice'),
  },
  oven: { tray, glove, tongs, leek, mushrooms, gratin, arch },
};

// Lists are per side and depth, authored so tall bottles never form a picket fence.
const beds = {
  board: [
    [['fork','radish','cabbage','tomato'], ['spoon','broccoli','carrot','tomato']],
    [['tomato','kitEgg','carrot'], ['cabbage','radish','broccoli']],
    [['carrot','cabbage'], ['tomato','broccoli']]
  ],
  stove: [
    [['hob','stockpot','kitMush','hob'], ['kettle','hob','kitTomato','stockpot']],
    [['soy','kitEgg','stockpot'], ['kitMush','spice','kettle']],
    [['rice','kitTomato'], ['oil','kitEgg']]
  ],
  oven: [
    [['tray','tongs','kitLoaf','gratin'], ['leek','mushrooms','glove','tray']],
    [['glove','tray','leek'], ['gratin','kitLoaf','mushrooms']],
    [['gratin','mushrooms'], ['glove','tray']]
  ],
};
const kitNames = {
  kitEgg: 'Aubergine',
  kitMush: 'Button_mushrooms',
  kitTomato: 'Vine_tomatoes',
  kitLoaf: 'Scored_milk_loaf',
};
function kitGeometry(mesh) {
  const g = mesh.geometry.clone();
  for (const name of Object.keys(g.attributes))
    if (!['position', 'color', 'normal'].includes(name)) g.deleteAttribute(name);
  const c = g.attributes.color,
    shades = [],
    paint = new T.Color();
  for (let i = 0; i < c.count; i++) {
    paint.setRGB(c.getX(i), c.getY(i), c.getZ(i), T.SRGBColorSpace);
    shades.push(paint.r, paint.g, paint.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  g.setAttribute('finish', new T.Float32BufferAttribute(new Float32Array(c.count * 2), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
// Each RGB channel stores the estimated front depth of set dressing in one fixed backplate.
// The controls are shared by all scenery programs; actors and playable notes do not sample this texture.
const plate = {
  depth: { value: null }, screen: { value: new T.Vector2(1,1) },
  fit: { value: new T.Vector4(1,1,.5,1) }, mix: { value: new T.Vector3(1,0,0) }
};
const zoneChannels = { board:new T.Vector3(1,0,0), stove:new T.Vector3(0,1,0), oven:new T.Vector3(0,0,1) };
export async function loadPlateDepth() {
  const tex = await new T.TextureLoader().loadAsync(new URL('./scenery-depth.png', import.meta.url).href);
  tex.colorSpace = T.NoColorSpace; tex.generateMipmaps = false;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  plate.depth.value = tex;
}
export function matchPlate(renderer, zone, view, horizon, zoom, dt) {
  const canvas=renderer.domElement, w=canvas.clientWidth, h=canvas.clientHeight;
  if(!w || !h)return;
  const cover=Math.max(w/view.iw,h/view.ih), imageH=cover*view.ih;
  const originY=.5-(horizon-.5)*imageH/h;
  plate.screen.value.set(canvas.width,canvas.height);
  plate.fit.value.set(w/(cover*view.iw), h/imageH, originY, zoom);
  plate.mix.value.lerp(zoneChannels[zone], 1-Math.exp(-dt*5.5));
}
function applyPlateDepth(mat, worldZ) {
  const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.onBeforeCompile=(sh,renderer)=>{
    compile.call(mat,sh,renderer);
    Object.assign(sh.uniforms,{stageDepth:plate.depth, screenSize:plate.screen, plateFit:plate.fit, plateMix:plate.mix});
    sh.fragmentShader=`uniform sampler2D stageDepth; uniform vec2 screenSize; uniform vec4 plateFit;
      uniform vec3 plateMix;
      float visibleOnPlate(float z) {
        vec2 pivot=vec2(.5,plateFit.z);
        vec2 uv=(((gl_FragCoord.xy/screenSize-pivot)/plateFit.w+pivot)-.5)*plateFit.xy+.5;
        vec3 surface=texture2D(stageDepth,uv).rgb*82.-72.;
        return dot(smoothstep(surface-.5,surface+.5,vec3(z)),plateMix);
      }\n`+sh.fragmentShader.replace('#include <colorspace_fragment>',
      `gl_FragColor.a*=visibleOnPlate(${worldZ}); if(gl_FragColor.a<.006)discard;\n#include <colorspace_fragment>`);
  };
  mat.customProgramCacheKey=()=>key+'-plate-'+worldZ;
  return mat;
}

function sceneryMaterial(zone, glass = false) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.51,
    metalness: 0.12,
    transparent: true,
    depthWrite: !glass,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.bounce = { value: new T.Color({board:0xc5ab69,stove:0x429ee8,oven:0xff843b}[zone]) };
    shader.uniforms.propRim = { value: new T.Color(palettes[zone][1]) };
    shader.uniforms.propHaze = { value: new T.Color(palettes[zone][2]) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 finish; varying vec2 vFinish; varying vec3 vStage;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvStage=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vFinish=finish;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vFinish; varying vec3 vStage; uniform vec3 propRim; uniform vec3 propHaze; uniform vec3 bounce;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor=vFinish.x;',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(.55,.24,vFinish.x);',
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float depthMix=1.0-smoothstep(-60.0,-22.0,vStage.z);
        float edge=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.5);
        float keyLight=max(dot(normal,normalize(vec3(-.45,.73,.50))),0.0);
        vec3 softLight=diffuseColor.rgb*(.60+.54*keyLight);
        outgoingLight=mix(softLight,outgoingLight,.83+.13*vFinish.x);
        float groundLight=exp(-max(0.,vStage.y)*1.6)*(.35+.65*(1.-keyLight));
        outgoingLight+=diffuseColor.rgb*bounce*groundLight*.25;
        outgoingLight+=propRim*edge*.065 + diffuseColor.rgb*vFinish.y;
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        outgoingLight/=1.+.28*max(0.,peak-.68);
        outgoingLight=mix(outgoingLight,propHaze,depthMix*.70);
        diffuseColor.a*=smoothstep(-64.0,-39.0,vStage.z)*(1.0-.11*edge*smoothstep(.0,6.0,vStage.z));
        ${glass ? 'diffuseColor.a*=.057+.48*edge;' : ''}
        if(diffuseColor.a<.007)discard;
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => (glass ? 'rail-glass-1' : 'rail-clay-1');
  return applyPlateDepth(mat, 'vStage.z');
}
// A narrow translucent ribbon carries the glow outside the emitter. The scene depth
// buffer still occludes it behind pots and food; it never samples a screen texture.
function emitterRibbon(zone) {
  const oven = zone === 'oven';
  const radius = oven ? 11.03 : 1.12, halfWidth = oven ? .64 : .22;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i <= 80; i++) {
    const a = (oven ? Math.PI : Math.PI * 2) * i / 80;
    for (const w of [-1, 1]) {
      const r = radius + w * halfWidth;
      positions.push(r * Math.cos(a), oven ? .08 + r * Math.sin(a) : .152,
        oven ? .225 : r * Math.sin(a));
      uvs.push((w + 1) / 2, i / 80);
    }
    if (i < 80) { const k = i * 2; indices.push(k, k+1, k+2, k+1, k+3, k+2); }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms: { tint: {value: new T.Color(oven ? 0xff7232 : 0x427eff)} },
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `varying float across; varying float worldZ;
      void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);worldZ=w.z;
      across=2.*uv.x-1.;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform vec3 tint; varying float across; varying float worldZ;
      void main(){float d=abs(across);float halo=(.58*exp(-4.8*d)+.18*exp(-12.*d))*(1.-smoothstep(.75,1.,d));
      gl_FragColor=vec4(tint,halo*smoothstep(-64.,-36.,worldZ));
      #include <colorspace_fragment>
      }`,
  });
  return { geometry, material: applyPlateDepth(material, 'worldZ') };
}

function scatter(zone, geometry) {
  // Seeded strata repeat without rerolling x/size on a wrap. Neighbouring slots jitter
  // by less than half their spacing, including across the seam.
  let seed = { board: 764, stove: 245, oven: 916 }[zone];
  function unit() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const items = [];
  beds[zone].forEach((row, layer) =>
    row.forEach((line, side) =>
      line.forEach((key, i) => {
        const gap = 72 / line.length,
          phase = (i + (side ? 0.6 : 0.12) + layer * 0.27 + (unit() - 0.5) * 0.44) * gap;
        const size = [1.38, 1.74, 2.35][layer] * (0.85 + 0.32 * unit()),
          yaw = (unit() - 0.5) * 1.05;
        const box = geometry[key].boundingBox,
          radius =
            Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) * Math.abs(Math.cos(yaw)) +
            Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) * Math.abs(Math.sin(yaw));
        const x = Math.max(
          [5.70, 9.4, 14.6][layer] + unit() * [1.05, 2.8, 5.1][layer],
          4.16 + radius * size,
        );
        items.push({
          key,
          phase,
          x: (side ? 1 : -1) * x,
          y: 0.016 - box.min.y * size,
          size,
          yaw,
          radius: radius * size,
        });
      }),
    ),
  );
  if (zone === 'oven')
    for (const phase of [40])
      items.push({ key: 'arch', phase, x: 0, y: 0.012, size: 1, yaw: 0, radius: 0 });
  return items;
}

// A narrow continuous side surface gives every movable prop the same contact plane.
// Its outer edge dissolves into the painted set. The material repeats once per 72-unit loop.
function buildShoulders(scene) {
  const pos = [],
    idx = [],
    depths = [];
  for (let z = -67; z <= 11; z++) {
    depths.push(z);
    for (const x of [-13.7, -3.99, 3.99, 13.7]) pos.push(x, -0.028, z);
    if (z === 11) continue;
    const i = (z + 67) * 4;
    for (const j of [i, i + 2]) idx.push(j, j + 4, j + 1, j + 1, j + 4, j + 5);
  }
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const weights = new T.Float32BufferAttribute(new Float32Array(pos.length), 3).setUsage(
    T.DynamicDrawUsage,
  );
  g.setAttribute('weights', weights);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      travel: { value: 0 },
      low: { value: ['#76844b', '#202d43', '#a96743'].map((c) => new T.Color(c)) },
      high: { value: ['#a7a65d', '#40495b', '#c88758'].map((c) => new T.Color(c)) },
    },
    vertexShader: `attribute vec3 weights; varying vec3 stageMix; varying vec3 point;
    void main(){stageMix=weights;vec4 w=modelMatrix*vec4(position,1.);point=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 point;varying vec3 stageMix;uniform vec3 low[3];uniform vec3 high[3];uniform float travel;
    void main(){
      float x=abs(point.x),z=point.z-travel;
      float grain=.5+.5*sin(x*7.3+.7*sin(z*.52359878))*sin(x*2.4+.45*sin(z*1.04719755));
      float seam=1.-smoothstep(.002,.014,abs(fract(z/6.+.5)-.5));
      vec3 col=mix(low[0],high[0],.53+.27*grain)*stageMix.x
        +mix(low[1],high[1],.58+.23*cos(x*1.6)-.30*seam)*stageMix.y
        +mix(low[2],high[2],.59+.09*grain-.12*seam)*stageMix.z;
      float alpha=smoothstep(3.99,4.48,x)*(1.-smoothstep(7.8,13.7,x))*smoothstep(-50.,-18.,point.z);
      gl_FragColor=vec4(col,alpha*dot(stageMix,vec3(.22,.35,.25)));
      #include <colorspace_fragment>
    }`,
  });
  const deck = new T.Mesh(g, applyPlateDepth(mat, 'point.z'));
  deck.renderOrder = -2.5;
  scene.add(deck);
  return function updateShoulders(t, off, zoneAt, speed, loop) {
    mat.uniforms.travel.value = off % loop;
    let dirty = false;
    for (let i = 0; i < depths.length; i++) {
      const arrival = t - depths[i] / speed;
      let board = 0,
        stove = 0;
      for (const dt of [-0.2, 0, 0.2]) {
        const z = zoneAt(arrival + dt);
        if (z === 'board') board++;
        else if (z === 'stove') stove++;
      }
      const j = i * 4;
      if (
        Math.round(weights.getX(j) * 3) === board &&
        Math.round(weights.getY(j) * 3) === stove &&
        Math.round(weights.getZ(j) * 3) === 3 - board - stove
      )
        continue;
      for (let k = 0; k < 4; k++) weights.setXYZ(j + k, board / 3, stove / 3, (3 - board - stove) / 3);
      dirty = true;
    }
    if (dirty) weights.needsUpdate = true;
  };
}

// One instanced draw per visible design, irrespective of the number of placements.
// Secondary shells use the identical instance transform. Contents and caps remain opaque.
export function createScenery(scene, kit, makeShadow) {
  const sources = {},
    library = {},
    batches = [],
    surfaces = [],
    pose = new T.Object3D();
  kit.traverse((o) => {
    if (o.isMesh) sources[o.name] = o;
  });
  for (const [key, name] of Object.entries(kitNames)) library[key] = kitGeometry(sources[name]);
  for (const zone of Object.keys(recipes)) {
    const geo = { ...library },
      solid = sceneryMaterial(zone),
      glass = sceneryMaterial(zone, true);
    for (const [key, draw] of Object.entries(recipes[zone])) geo[key] = sculpt(zone, draw);
    const entries = scatter(zone, geo);
    function batch(g, mat, entries, order, shadow = false) {
      const m = new T.InstancedMesh(g, mat, entries.length);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(m);
      batches.push({ zone, m, entries, shadow });
    }
    for (const key of new Set(entries.map((e) => e.key))) {
      const group = entries.filter((e) => e.key === key);
      batch(geo[key], solid, group, -1.4);
      if (zone === 'stove' && ['soy', 'oil', 'rice', 'spice'].includes(key)) {
        batch(
          sculpt(zone, (b) => glassShell(b, key)),
          glass,
          group,
          -1.2,
        );
      }
    }
    if (zone !== 'board') {
      const lit = entries.filter(e => zone === 'oven' ? e.key === 'arch' : ['hob','stockpot','kettle'].includes(e.key));
      const halo = emitterRibbon(zone);
      batch(halo.geometry, halo.material, lit, -.95);
    }
    const blob = makeShadow(1, 1),
      mat = blob.material.clone();
    mat.color.set(palettes[zone][0]);
    mat.opacity = 0.48;
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFoot; varying float vFootZ;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvFoot=position.xz; vFootZ=(instanceMatrix*vec4(transformed,1.)).z;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFoot; varying float vFootZ;')
        .replace(
          '#include <opaque_fragment>',
          'diffuseColor.a*=(1.-smoothstep(.05,1.,length(vFoot)))*smoothstep(-64.,-36.,vFootZ);\n#include <opaque_fragment>',
        );
    };
    mat.customProgramCacheKey = () => 'rail-contact-1';
    applyPlateDepth(mat, 'vFootZ');
    batch(
      blob.geometry,
      mat,
      entries.filter((e) => e.radius > 0),
      -2.2,
      true,
    );
    surfaces.push({ zone, entries });
  }
  const updateShoulders = buildShoulders(scene);
  return function scrollScenery(t, off, zoneAt, speed, loop) {
    updateShoulders(t, off, zoneAt, speed, loop);
    for (const { zone, entries } of surfaces)
      for (const p of entries) {
        p.z = ((((p.phase + off) % loop) + loop) % loop) - (loop - 8);
        // The prop retains the zone of its crossing even after it passes the hit line.
        p.visible = zoneAt(t - p.z / speed) === zone;
      }
    for (const { m, entries, shadow } of batches) {
      let n = 0;
      for (const p of entries) {
        if (!p.visible) continue;
        pose.position.set(p.x, shadow ? 0.018 : p.y, p.z);
        pose.rotation.set(0, p.yaw, 0);
        if (shadow) pose.scale.set(Math.min(Math.abs(p.x) - 3.98, p.radius * 0.92), 1, p.radius * 0.65);
        else pose.scale.setScalar(p.size);
        pose.updateMatrix();
        m.setMatrixAt(n++, pose.matrix);
      }
      m.count = n;
      m.visible = n > 0;
      if (n) m.instanceMatrix.needsUpdate = true;
    }
  };
}
