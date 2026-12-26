/* ============================================================
   HERO-3D.JS — the plant drawing on the home page, in real 3D
   Vanilla JS on a 2D canvas, no dependencies.

   The page first shows assets/hero-*.svg. Once everything else has
   loaded, this draws the same scene from the same angle on top, and
   then it can move:
   - the red plant makes one slow turn under the cameras, then rests
   - scrolling walks around it; the mouse leans the view a little
   - on a touch screen, a sideways swipe turns the plant
   Visitors with reduced motion or data saving keep the SVG.
============================================================ */

(function () {
  'use strict';

  const hero = document.querySelector('.hero');
  const holder = document.querySelector('.hero__drawing');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || !holder || calm.matches) return;
  if (navigator.connection && navigator.connection.saveData) return;

  /* plants:start */
  const RED = [0.2, 46.3, 57.2, 43.7, 45.9, 45.5, 43.7, 50.4, 53.6];
  const PLANTS = [
    [-624,495,1,1.96,35.4,30.7,33.0,36.8,37.9,37.6],
    [-520,495,1,5.52,29.6,28.9,31.0,36.3,28.0,28.2,37.1,35.6],
    [-416,495,1,1.65,24.2,25.8,27.5,26.4,25.0,29.2,30.3],
    [-312,495,1,4.97,31.7,35.1,35.8,31.7,32.5,35.5],
    [0,495,1,1.63,23.6,26.3,24.9,25.6,26.7,24.0],
    [104,495,1,0.52,46.8,44.2,36.8,40.8,43.0,46.5],
    [208,495,1,3.92,32.3,35.4,30.8,30.6,37.0,28.4,35.8,35.2],
    [312,495,1,1.28,49.7,50.7,50.7,44.8,48.2,41.9],
    [416,495,1,2.09,38.5,43.2,44.7,47.6,43.9,37.8],
    [-728,330,1,0.26,27.5,27.9,23.7,26.1,28.6,24.6,27.6,24.9],
    [-624,330,1,2.67,45.2,44.6,35.2,35.6,36.6,45.6,39.3,41.5],
    [-520,330,1,5.0,31.3,30.9,29.8,28.2,29.1,34.4,26.3,28.6],
    [-416,330,1,0.98,41.4,42.5,41.9,38.1,39.7,34.1,41.0,38.2],
    [-312,330,1,2.89,31.5,30.1,28.9,26.3,33.9,25.9],
    [-208,330,1,5.24,28.8,34.5,28.8,35.6,31.7,37.2,38.2],
    [-104,330,1,1.86,30.7,36.2,30.2,31.9,34.1,36.3],
    [0,330,1,5.88,26.1,26.3,24.5,30.4,26.4,30.5],
    [104,330,1,4.09,28.6,37.1,35.5,30.3,33.8,34.6,36.8,31.9],
    [208,330,1,3.29,25.3,28.9,30.4,25.4,30.7,30.9,25.8],
    [312,330,1,2.12,42.5,39.0,35.3,37.7,38.8,43.0,32.4],
    [416,330,1,2.74,33.0,30.4,30.8,30.3,30.9,33.0,30.2,30.9],
    [520,330,1,5.83,43.2,36.5,41.0,42.9,38.2,38.9],
    [-728,165,1,4.47,22.6,23.6,26.3,25.3,24.4,28.4,25.9],
    [-624,165,1,5.83,31.9,34.5,27.4,28.9,27.9,35.2,27.9],
    [-520,165,1,5.53,32.0,32.1,24.9,30.4,32.5,25.3,27.3],
    [-416,165,1,3.12,25.9,28.3,32.8,33.1,32.4,25.8,25.9,29.8],
    [-312,165,1,0.52,24.7,23.4,23.4,23.6,25.8,25.4,23.7,22.4],
    [-208,165,1,0.77,26.6,33.3,34.0,31.9,27.0,30.9],
    [-104,165,1,2.28,41.8,39.7,37.5,36.8,38.3,40.6,37.4,40.5],
    [0,165,1,1.31,31.8,35.1,37.2,31.3,30.4,29.3],
    [104,165,1,4.75,28.9,30.8,27.6,34.1,32.7,34.8,33.9,32.7],
    [208,165,1,3.19,43.9,42.8,39.8,37.0,38.8,40.5,40.9,42.1],
    [312,165,1,2.05,35.7,27.7,28.5,32.1,34.2,30.2],
    [416,165,1,0.22,33.0,30.7,32.6,27.0,32.9,34.6],
    [520,165,1,5.22,22.9,22.1,29.1,26.5,25.0,26.9,28.7],
    [624,165,1,2.38,28.2,28.8,25.9,29.6,33.8,28.8,31.8,26.6],
    [728,165,1,4.04,39.4,39.0,40.9,43.9,35.1,34.4,42.1,44.1],
    [-728,0,0,2.8,39.9,39.9,46.2,45.7,49.4,48.0],
    [-624,0,0,4.65,26.1,30.4,30.9,25.3,33.1,26.4],
    [-520,0,0,2.54,26.7,21.9,21.9,27.5,23.4,23.9],
    [-416,0,0,2.02,31.6,34.9,35.4,32.1,38.4,39.4,36.7,32.6],
    [-312,0,0,0.46,30.4,30.4,31.3,28.7,31.3,32.9,32.7],
    [-208,0,0,1.77,33.8,33.6,35.1,29.8,34.6,36.5,33.8],
    [-104,0,0,4.0,35.9,31.1,33.6,38.2,38.4,37.4],
    [104,0,1,1.07,44.8,41.9,35.5,45.3,35.8,38.0],
    [208,0,1,2.52,37.5,36.1,39.6,43.2,42.3,35.2,36.0,40.5],
    [312,0,1,2.16,34.1,35.4,40.8,31.6,36.7,33.9,39.6],
    [416,0,1,5.67,31.3,34.7,27.7,31.8,36.5,28.5,32.6],
    [520,0,1,4.67,41.7,35.3,35.4,38.0,41.8,42.7,41.9,40.1],
    [624,0,1,4.79,27.6,24.5,24.6,30.2,26.2,25.5,30.0],
    [728,0,1,5.7,32.6,34.3,34.6,35.1,38.6,35.7,31.8],
    [832,0,1,0.18,38.9,44.6,37.9,46.2,39.5,38.7,44.5],
    [-728,-165,0,4.19,39.4,40.6,46.6,41.8,47.4,45.6,41.6],
    [-624,-165,0,3.22,33.6,36.0,32.4,34.0,37.1,33.4],
    [-520,-165,0,4.32,26.9,26.9,28.2,28.8,25.7,23.8],
    [-416,-165,0,0.86,28.3,26.0,26.1,25.8,27.8,25.8,24.5],
    [-312,-165,0,2.66,23.9,29.1,25.7,25.0,22.7,28.1],
    [-208,-165,0,2.38,25.1,33.4,26.8,25.7,29.0,26.3],
    [-104,-165,0,5.48,38.8,41.2,35.3,43.1,42.7,41.0,42.9],
    [0,-165,0,1.59,38.0,36.1,33.1,30.5,36.6,39.6,35.7,29.6],
    [104,-165,0,0.11,24.7,24.5,22.4,24.7,23.4,27.6],
    [208,-165,0,4.82,45.8,46.0,35.0,38.3,42.0,46.1,35.6],
    [312,-165,0,0.69,29.4,28.9,32.1,34.4,27.5,32.6,32.6],
    [416,-165,0,2.16,38.4,46.2,41.6,41.7,45.0,40.4,46.5,42.5],
    [520,-165,0,4.18,46.0,35.0,36.6,43.6,44.5,35.6,42.9,42.5],
    [624,-165,0,5.06,32.4,34.6,34.5,30.6,34.7,33.2,29.5,29.8],
    [728,-165,0,4.72,28.8,24.3,24.1,25.2,28.1,23.4,27.0],
    [832,-165,0,0.86,52.1,40.2,42.6,41.5,50.3,45.7,45.6,51.1],
    [-624,-330,0,5.03,24.9,26.4,28.2,26.6,27.2,30.9,26.2],
    [-520,-330,0,3.67,32.5,29.1,28.1,32.7,32.3,32.7,28.7,31.2],
    [-416,-330,0,5.52,30.9,37.2,29.8,29.0,35.2,30.9,33.1,34.3],
    [-312,-330,0,1.24,24.8,21.4,24.7,22.6,27.0,22.2,24.5,27.9],
    [-208,-330,0,0.92,36.4,35.8,38.6,38.6,37.6,32.5],
    [-104,-330,0,5.64,27.3,31.7,25.3,31.3,25.8,23.7,26.5],
    [0,-330,0,4.49,36.0,32.1,27.3,33.1,28.5,27.3,36.2],
    [104,-330,0,2.13,27.4,23.1,24.4,24.0,22.2,22.4,27.0],
    [208,-330,0,3.28,37.2,40.0,39.2,46.2,41.3,39.3,36.6,41.5],
    [312,-330,0,0.99,40.8,38.5,42.9,40.6,41.7,36.8,40.6,36.0],
    [416,-330,0,1.01,23.0,28.1,30.2,30.2,26.7,28.3],
    [520,-330,0,3.09,42.7,46.2,41.7,38.7,39.6,48.9,39.1,48.1],
    [624,-330,0,4.82,33.3,38.4,30.3,31.9,34.0,32.9,37.3],
    [728,-330,0,3.67,36.3,43.2,42.8,42.1,39.4,44.9,47.4,37.2],
    [-416,-495,0,0.53,28.3,28.7,33.1,29.6,31.1,26.6,30.4,31.9],
    [-312,-495,0,4.09,29.3,29.8,23.1,26.2,28.1,26.1,27.6,23.7],
    [-208,-495,0,0.15,27.6,26.4,28.7,25.4,23.2,22.6],
    [-104,-495,0,5.94,31.4,24.4,24.1,31.6,27.5,30.0],
    [0,-495,0,2.56,29.8,28.5,30.0,32.4,26.9,28.4,30.3],
    [104,-495,0,2.43,29.0,28.7,32.0,27.3,35.7,34.8,33.9],
    [208,-495,0,5.64,43.8,39.0,44.0,40.9,46.3,40.1,38.0,46.1],
    [312,-495,0,0.8,26.1,27.8,26.4,27.0,24.9,25.1,24.9],
    [416,-495,0,2.81,35.4,39.7,43.3,43.1,38.2,47.1,43.6],
    [520,-495,0,2.44,28.4,27.4,31.6,31.4,28.7,27.8,30.4,32.1],
    [624,-495,0,4.43,24.6,25.7,22.9,24.1,25.5,23.3],
    [-208,-660,0,0.97,37.4,46.5,40.4,38.8,38.7,40.6,36.2,45.1],
    [-104,-660,0,4.86,43.2,45.0,38.1,40.7,38.6,45.5,40.0]
  ];
  /* plants:end */

  /* ----------------------------------------------------------
     SCENE (same measurements as the drawing on npec.html)
     x runs along the belts, y away from the viewer, z up
  ---------------------------------------------------------- */

  const RAD = Math.PI / 180;
  const FULL = Math.PI * 2;
  const FRAME_W = 1200, FRAME_H = 560;
  const BELTS = [660, 495, 330, 165, 0, -165, -330, -495, -660];
  const BELT_HALF = 48, BELT_TOP = 20, POT_H = 26, CAM_Z = 252;

  const LEAN = 6;            // degrees the mouse can turn the view, each way
  const TILT = 4;            // degrees the mouse can tip the view, each way
  const WALK = 24;           // degrees around the plant while the hero scrolls away
  const SCROLL_SPIN = 120;   // degrees the red plant turns over the same scroll
  const FIRST_TURN = 14000;  // ms for the opening turn
  const FIRST_WAIT = 900;

  let yaw = 0, tilt = 0, spin = 0;
  let ctx, scale = 1, offX = 0, offY = 0;
  let ax, ay, bx, by, cz;    // where one step along x, y and z lands on the canvas

  function setView() {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // tipping the view: the floor gets deeper as heights get shorter
    const floor = Math.sin(45 * RAD + tilt) / Math.sin(45 * RAD);
    cz = -Math.cos(45 * RAD + tilt) / Math.cos(45 * RAD) * scale;
    ax = (c * 0.9615 + s * 0.5694) * scale;
    ay = (c * 0.2753 - s * 0.8223) * scale * floor;
    bx = (c * 0.5694 - s * 0.9615) * scale;
    by = (-c * 0.8223 - s * 0.2753) * scale * floor;
  }

  function px(x, y) { return offX + x * ax + y * bx; }
  function py(x, y, z) { return offY + x * ay + y * by + z * cz; }

  /* ----------------------------------------------------------
     COLOURS, read from the .street-view tokens in main.css
  ---------------------------------------------------------- */

  let tones;

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function readTones() {
    const css = getComputedStyle(holder);
    const v = function (name) { return css.getPropertyValue(name).trim(); };
    const light = { top: v('--sv-n-r'), front: v('--sv-n-w'), side: v('--sv-n-s'), soil: v('--sv-n-g'), edge: v('--sv-edge'), width: 0.7, vein: v('--sv-edge'), veinWidth: 0.5 };
    light.leafFar = light.top;
    light.leafNear = light.front;
    const dark = { top: v('--sv-s-r'), front: v('--sv-s-w'), side: v('--sv-s-s'), soil: v('--sv-s-g'), edge: v('--sv-str-edge'), width: 0.7, vein: v('--sv-str-edge'), veinWidth: 0.5 };
    dark.leafFar = dark.top;
    dark.leafNear = dark.front;
    const red = Object.assign({}, light, { edge: v('--sv-own-edge'), width: 1.6, leafFar: v('--color-accent-red'), leafNear: '#D91B00', vein: '#FFD9D2', veinWidth: 0.8 });
    tones = { light: light, dark: dark, red: red, frontRgb: rgb(light.front), sideRgb: rgb(light.side) };
  }

  /* ----------------------------------------------------------
     DRAWING
  ---------------------------------------------------------- */

  function face(points, fill, tone) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      ctx.lineTo(px(p[0], p[1]), py(p[0], p[1], p[2]));
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (tone) {
      ctx.strokeStyle = tone.edge;
      ctx.lineWidth = tone.width * scale;
      ctx.stroke();
    }
  }

  function box(x, y, z, w, d, h, tone) {
    const X = x + w, Y = y + d, Z = z + h;
    face([[x, y, z], [X, y, z], [X, y, Z], [x, y, Z]], tone.front, tone);
    face([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], tone.side, tone);
    face([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], tone.top, tone);
  }

  function belt(y) {
    const near = y - BELT_HALF, far = y + BELT_HALF;
    box(-1200, near, 0, 2400, BELT_HALF * 2, BELT_TOP, tones.light);
    ctx.fillStyle = tones.light.soil;
    ctx.beginPath();
    for (let x = -1200; x < 1200; x += 46) {
      ctx.moveTo(px(x, near), py(x, near, 7));
      ctx.lineTo(px(x + 5, near), py(x + 5, near, 7));
      ctx.lineTo(px(x + 5, near), py(x + 5, near, 12));
      ctx.lineTo(px(x, near), py(x, near, 12));
    }
    ctx.fill();
    ctx.beginPath();
    for (let x = -1200; x < 1200; x += 16) {
      ctx.moveTo(px(x, near + 6), py(x, near + 6, BELT_TOP));
      ctx.lineTo(px(x, far - 6), py(x, far - 6, BELT_TOP));
    }
    ctx.strokeStyle = tones.light.edge;
    ctx.lineWidth = 0.5 * scale;
    ctx.stroke();
  }

  function mix(a, b, t) {
    return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')';
  }

  function pot(x, y, tone, turn) {
    const c = Math.cos(turn), s = Math.sin(turn);
    const corner = function (r, i, z) {
      const u = (i === 0 || i === 3) ? -r : r, v = i < 2 ? -r : r;
      return [x + u * c - v * s, y + u * s + v * c, z];
    };
    const low = BELT_TOP, high = BELT_TOP + POT_H;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const side = [corner(22.8, i, low), corner(22.8, j, low), corner(30, j, high), corner(30, i, high)];
      const x0 = px(side[0][0], side[0][1]), y0 = py(side[0][0], side[0][1], low);
      const x1 = px(side[1][0], side[1][1]), y1 = py(side[1][0], side[1][1], low);
      const x2 = px(side[2][0], side[2][1]), y2 = py(side[2][0], side[2][1], high);
      if ((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0) >= 0) continue;   // facing away
      // a side darkens as it turns from the front to the right
      const right = Math.max(0, Math.sin(turn + i * Math.PI / 2));
      const shade = tone === tones.red ? mix(tones.frontRgb, tones.sideRgb, right) : (i === 1 ? tone.side : tone.front);
      face(side, shade, tone);
    }
    face([0, 1, 2, 3].map(function (i) { return corner(30, i, high); }), tone.top, tone);
    face([0, 1, 2, 3].map(function (i) { return corner(25, i, high); }), tone.soil);
  }

  // One leaf, lying along +x: an oval that rises towards its tip
  const OVAL = [];
  for (let t = 0; t < 16; t++) {
    const u = t / 16 * FULL;
    OVAL.push([0.55 + 0.45 * Math.cos(u), 0.27 * Math.sin(u) * (1 - 0.15 * Math.cos(u))]);
  }

  function rosette(x, y, tone, start, sizes, from) {
    const z = BELT_TOP + POT_H;
    const n = sizes.length - from;
    const order = [];
    for (let i = 0; i < n; i++) {
      const a = start + i * FULL / n;
      order.push([Math.sin(a + yaw), a, sizes[from + i]]);
    }
    order.sort(function (p, q) { return q[0] - p[0]; });   // far leaves first
    for (const [depth, a, L] of order) {
      const c = Math.cos(a) * L, s = Math.sin(a) * L;
      ctx.beginPath();
      for (const [lx, ly] of OVAL) {
        const X = x + lx * c - ly * s, Y = y + lx * s + ly * c;
        ctx.lineTo(px(X, Y), py(X, Y, z + lx * L * 0.42));
      }
      ctx.closePath();
      ctx.fillStyle = -depth < 0.3 ? tone.leafFar : tone.leafNear;
      ctx.fill();
      ctx.strokeStyle = tone.edge;
      ctx.lineWidth = tone.width * scale;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px(x, y), py(x, y, z));
      ctx.lineTo(px(x + 0.8 * c, y + 0.8 * s), py(x + 0.8 * c, y + 0.8 * s, z + 0.34 * L));
      ctx.strokeStyle = tone.vein;
      ctx.lineWidth = tone.veinWidth * scale;
      ctx.stroke();
    }
  }

  function row(y, fromX, toX) {
    for (const p of PLANTS) {
      if (p[1] !== y || p[0] < fromX || p[0] > toX) continue;
      const X = px(p[0], y), Y = py(p[0], y, 40), r = 75 * scale;
      if (X < -r || Y < -r || X > canvas.width + r || Y > canvas.height + r) continue;
      const tone = p[2] ? tones.dark : tones.light;
      pot(p[0], y, tone, 0);
      rosette(p[0], y, tone, p[3], p, 4);
    }
  }

  function ray(from, to) {
    ctx.beginPath();
    ctx.moveTo(px(from[0], from[1]), py(from[0], from[1], from[2]));
    ctx.lineTo(px(to[0], to[1]), py(to[0], to[1], to[2]));
    ctx.setLineDash([4 * scale, 5 * scale]);
    ctx.strokeStyle = tones.red.leafFar;
    ctx.lineWidth = scale;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawBehind() {
    for (const y of BELTS) {
      if (y < 0) break;
      if (y === 0) {
        // side camera on its stand, in the aisle behind the belt
        box(12, 92, 0, 8, 8, 62, tones.dark);
        box(-6, 78, 62, 44, 34, 30, tones.dark);
        face([[4, 78, 69], [26, 78, 69], [26, 78, 84], [4, 78, 84]], tones.dark.soil);
        box(-79, 61, 0, 10, 10, CAM_Z, tones.light);
        box(69, 61, 0, 10, 10, CAM_Z, tones.light);
        box(-79, 61, CAM_Z, 158, 10, 10, tones.light);
      }
      belt(y);
      row(y, -2000, y === 0 ? -1 : 2000);
    }
  }

  function drawRed() {
    pot(0, 0, tones.red, spin);
    rosette(0, 0, tones.red, RED[0] + spin, RED, 1);
  }

  function drawFront() {
    row(0, 1, 2000);
    box(-5, -20, CAM_Z, 10, 81, 10, tones.light);
    box(-26, -24, CAM_Z - 34, 52, 48, 34, tones.dark);
    face([[-16, -24, CAM_Z - 24], [4, -24, CAM_Z - 24], [4, -24, CAM_Z - 10], [-16, -24, CAM_Z - 10]], tones.dark.soil);
    for (const y of BELTS) {
      if (y >= 0) continue;
      belt(y);
      row(y, -2000, 2000);
    }
    const ends = [[-48, -48, 24], [48, -48, 24], [48, 48, 24], [-48, 48, 24]];
    ends.forEach(function (e) { ray([0, 0, CAM_Z - 34], e); });
    ends.push([-46, 0, 64], [46, 0, 64]);
    ray([15, 78, 76], ends[4]);
    ray([15, 78, 76], ends[5]);
    ctx.fillStyle = tones.red.leafFar;
    ends.forEach(function (e) {
      ctx.beginPath();
      ctx.arc(px(e[0], e[1]), py(e[0], e[1], e[2]), 2.5 * scale, 0, FULL);
      ctx.fill();
    });
  }

  /* ----------------------------------------------------------
     CANVAS
     While only the red plant turns, everything behind and in front
     of it is reused from two stored layers.
  ---------------------------------------------------------- */

  const canvas = document.createElement('canvas');
  const behind = document.createElement('canvas');
  const front = document.createElement('canvas');
  const main = canvas.getContext('2d');
  let layersFor = '';

  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [canvas, behind, front]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.getContext('2d').lineJoin = 'round';
    }
    // same crop as the SVG background: cover, with its background-position
    const at = parseFloat(getComputedStyle(holder).backgroundPositionX) / 100;
    scale = Math.max(canvas.width / FRAME_W, canvas.height / FRAME_H);
    offX = (canvas.width - FRAME_W * scale) * at + FRAME_W / 2 * scale;
    offY = canvas.height / 2;
    layersFor = '';
  }

  function render() {
    setView();
    const key = yaw.toFixed(4) + ' ' + tilt.toFixed(4);
    if (key !== layersFor) {
      ctx = behind.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawBehind();
      ctx = front.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawFront();
      layersFor = key;
    }
    ctx = main;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(behind, 0, 0);
    drawRed();
    ctx.drawImage(front, 0, 0);
  }

  /* ----------------------------------------------------------
     MOVEMENT
  ---------------------------------------------------------- */

  let aimYaw = 0, aimTilt = 0, aimSpin = 0;
  let mouseX = 0, mouseY = 0, swipe = 0, swipeSpeed = 0;
  let turnTime = -FIRST_WAIT, last = 0, frame = 0, onScreen = false;

  function ease(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  function aim() {
    const walked = Math.min(1, Math.max(0, window.scrollY / hero.offsetHeight));
    aimYaw = (walked * WALK + mouseX * LEAN) * RAD;
    aimTilt = mouseY * TILT * RAD;
    aimSpin = (walked * SCROLL_SPIN + swipe) * RAD;
  }

  function step(now) {
    frame = 0;
    const dt = Math.min(50, now - last || 16);
    last = now;
    turnTime = Math.min(FIRST_TURN, turnTime + dt);
    if (swipeSpeed) {
      swipe += swipeSpeed * dt;
      swipeSpeed *= Math.exp(-dt / 450);
      if (Math.abs(swipeSpeed) < 0.004) swipeSpeed = 0;
    }
    aim();
    const k = 1 - Math.exp(-dt / 180);
    const opening = ease(Math.max(0, turnTime) / FIRST_TURN) * FULL;
    const wantSpin = aimSpin + opening;
    yaw += (aimYaw - yaw) * k;
    tilt += (aimTilt - tilt) * k;
    spin += (wantSpin - spin) * k;
    const rest = turnTime === FIRST_TURN && !swipeSpeed &&
      Math.abs(aimYaw - yaw) + Math.abs(aimTilt - tilt) + Math.abs(wantSpin - spin) < 0.0008;
    render();
    if (!rest) wake();
  }

  function wake() {
    if (!frame && onScreen && !calm.matches) frame = requestAnimationFrame(step);
  }

  function start() {
    readTones();
    resize();
    render();
    canvas.className = 'hero__canvas';
    holder.appendChild(canvas);
    holder.classList.add('is-3d');

    new IntersectionObserver(function (entries) {
      onScreen = entries[entries.length - 1].isIntersecting;
      last = 0;
      wake();
    }).observe(hero);

    new ResizeObserver(function () { resize(); render(); }).observe(holder);

    new MutationObserver(function () { readTones(); layersFor = ''; render(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    window.addEventListener('scroll', wake, { passive: true });

    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      const r = hero.getBoundingClientRect();
      mouseX = 1 - 2 * (e.clientX - r.left) / r.width;
      mouseY = 1 - 2 * (e.clientY - r.top) / r.height;
      wake();
    });
    hero.addEventListener('pointerleave', function () { mouseX = mouseY = 0; wake(); });

    let touchX = null, touchTime = 0;
    hero.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      touchX = e.clientX;
      touchTime = e.timeStamp;
      swipeSpeed = 0;
    });
    hero.addEventListener('pointermove', function (e) {
      if (touchX === null || !e.isPrimary) return;
      const moved = (e.clientX - touchX) * 0.7;
      swipe += moved;
      swipeSpeed = moved / Math.max(8, e.timeStamp - touchTime);
      touchX = e.clientX;
      touchTime = e.timeStamp;
      wake();
    });
    const release = function () { touchX = null; };
    hero.addEventListener('pointerup', release);
    hero.addEventListener('pointercancel', release);

    calm.addEventListener('change', function () {
      holder.classList.toggle('is-3d', !calm.matches);
      wake();
    });
  }

  function whenIdle() {
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 200);
  }

  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle);
})();
