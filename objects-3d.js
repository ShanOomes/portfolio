/* ============================================================
   OBJECTS-3D.JS — objects that fly and can be played with, on every page
   Vanilla JS on a 2D canvas, no dependencies.

   Small drawings of things from the projects (documents, a
   container, a house, a plant, a television ...) sit on a long
   spiral in the distance. Travelling along it makes them turn,
   grow large and shoot past the viewer, off the edges of the screen.
   They fade where they pass behind the text and the menu.

   The page first shows assets/hero-*.svg, a still of this scene.
   Once everything else has loaded the canvas takes over from the
   same position:
   - one opening flight that slows down and comes to rest
   - scrolling flies on, and so does a sideways swipe
   - the mouse shifts the viewpoint a little
   - objects can be tapped, dragged and thrown; they tumble, bounce
     off the sides, bump into each other and float back (PLAY)

   On the rest of the site objects fly in while scrolling and land on
   a picture or on the line under a heading (SHELVES). They can be
   tapped, thrown and dragged too, and hop back to their place.

   Visitors with reduced motion or data saving keep the still and
   get no objects.
   After changing the scene, make new stills (see HOUSE_STYLE.md).
============================================================ */

(function () {
  'use strict';

  const hero = document.querySelector('.hero');
  const holder = document.querySelector('.hero__drawing');
  const still = document.querySelector('.hero__still');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const page = document.querySelector('main');
  if (!page || calm.matches) return;
  if (navigator.connection && navigator.connection.saveData) return;

  const FULL = Math.PI * 2;
  const FRAME_W = 1200, FRAME_H = 1000;   // the still's viewBox; the canvas crops it the same way
  const CENTRE_X = 640, CENTRE_Y = 480;   // where the spiral comes from
  const LENS = 760;
  const LENGTH = 2800;       // depth of the spiral; objects start again at the far end
  const NEAR = 225;          // closest an object gets; by then it has left the screen
  const LEAVE = 640;         // from this depth on it also swings outwards
  const SWING = 1300;        // how far, in frame units, by the time it is nearest
  const TWIST = 2.6;         // radians the spiral turns over its length

  const OPENING = LENGTH * 2;   // the opening flight goes round twice and ends where it began
  const OPENING_TIME = 12000;   // ms
  const SCROLL_TRIP = 3000;  // distance flown while the hero scrolls away
  const SWIPE_TRIP = 4;      // distance per pixel swiped
  const SHIFT = 46;          // how far the mouse moves the viewpoint

  /* ----------------------------------------------------------
     SHAPES
     An object is a list of convex parts. A part has faces with an
     outward normal, and a face can carry flat marks (text lines,
     windows). x is right, y is up, z is towards the viewer.
  ---------------------------------------------------------- */

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

  function normal(p) {
    const a = sub(p[1], p[0]), b = sub(p[2], p[0]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }

  function part(faces, tone) {
    const all = faces.flatMap(function (f) { return f.points; });
    const mid = [0, 1, 2].map(function (i) {
      return all.reduce(function (s, p) { return s + p[i]; }, 0) / all.length;
    });
    faces.forEach(function (f) { f.normal = normal(f.points); f.marks = f.marks || []; });
    return { faces: faces, tone: tone, mid: mid };
  }

  // A round part sets smooth to its axis (1 = y, 2 = z), so its curved side gets no lines.
  // Outline in x and y (counter-clockwise), pushed from z0 to z1. Faces: front, back, then the edges
  function slab(outline, z0, z1, tone) {
    const faces = [
      { points: outline.map(function (p) { return [p[0], p[1], z1]; }) },
      { points: outline.map(function (p) { return [p[0], p[1], z0]; }).reverse() }
    ];
    outline.forEach(function (p, i) {
      const q = outline[(i + 1) % outline.length];
      faces.push({ points: [[p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1]] });
    });
    return part(faces, tone);
  }

  // Faces of a box: 0 front, 1 back, 2 bottom, 3 right, 4 top, 5 left
  function box(x, y, z, w, h, d, tone) {
    return slab([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], z, z + d, tone);
  }

  function circle(cx, cy, r, n) {
    return Array.from({ length: n }, function (_, i) {
      return [cx + r * Math.cos(i / n * FULL), cy + r * Math.sin(i / n * FULL)];
    });
  }

  // Turns a part a quarter, so that what faced the viewer faces up
  function lay(p) {
    const turn = function (q) { return [q[0], q[2], -q[1]]; };
    p.faces.forEach(function (f) { f.points = f.points.map(turn); f.normal = turn(f.normal); });
    p.mid = turn(p.mid);
    return p;
  }

  // Marks as rectangles on a box face, in fractions of its width and height from the lower left
  function mark(p, face, rects, ink) {
    const f = p.faces[face], q = f.points;
    // corner that is lower left when looking at the face, and the directions along it
    const at = { 0: [0, 1, 3], 1: [3, 2, 0], 3: [0, 1, 3], 5: [1, 0, 2], 4: [3, 0, 2] }[face];
    const o = q[at[0]], u = sub(q[at[1]], o), v = sub(q[at[2]], o);
    rects.forEach(function (r) {
      const spot = function (a, b) { return [0, 1, 2].map(function (i) { return o[i] + u[i] * a + v[i] * b; }); };
      f.marks.push({ ink: ink, points: r.length > 4 || Array.isArray(r[0])
        ? r.map(function (c) { return spot(c[0], c[1]); })
        : [spot(r[0], r[1]), spot(r[0] + r[2], r[1]), spot(r[0] + r[2], r[1] + r[3]), spot(r[0], r[1] + r[3])] });
    });
    return p;
  }

  const LINES = [[0.14, 0.76, 0.42, 0.06], [0.14, 0.6, 0.72, 0.045], [0.14, 0.48, 0.72, 0.045], [0.14, 0.36, 0.72, 0.045], [0.14, 0.24, 0.4, 0.045]];

  // GitHub's cat, on a disc with a radius of 44
  const CAT = [
      [-13.9, -41.7], [-12, -41.6], [-10.9, -40], [-11, -31.5], [-17.5, -31.9], [-22.5, -30.4], [-24.8, -28.1], [-28.4, -21.8], [-32.2, -18.3],
      [-32.2, -17.7], [-31, -17.2], [-27.8, -17.7], [-25.2, -19.6], [-21, -24.7], [-18.7, -25.9], [-16.1, -26.4], [-11, -25.4], [-9.7, -21.8],
      [-8.2, -19.7], [-15.9, -17.7], [-20.5, -15.3], [-24.2, -11.6], [-26.6, -6.9], [-27.7, -1.8], [-27.9, 4.1], [-26.6, 9.2], [-23.5, 14.2],
      [-24.3, 20], [-23, 25.8], [-17.9, 25], [-10.9, 21.3], [-5.1, 22.4], [0.1, 22.8], [5.4, 22.4], [11.1, 21.3], [16.9, 24.5],
      [21.9, 25.9], [23.2, 25.8], [24.4, 21.3], [24.4, 17.4], [23.7, 14.2], [26.2, 10.4], [27.8, 6.1], [27.9, -1.8], [26.1, -8.7],
      [22.3, -14], [16.7, -17.4], [8.4, -19.4], [10.1, -22.4], [10.9, -25.5], [11, -40], [12.1, -41.6], [14, -41.7]
  ];

  // The same drawing on the front and the back of a flat object; the back one is mirrored
  function print(p, ink, points, z0, z1) {
    p.faces[0].marks.push({ ink: ink, points: points.map(function (q) { return [q[0], q[1], z1]; }) });
    p.faces[1].marks.push({ ink: ink, points: points.map(function (q) { return [-q[0], q[1], z0]; }) });
  }

  const make = {
    documents: function (tone) {
      const page = function (y, turn, h) {
        const p = box(-40, y, -52, 80, h, 104, tone);
        const c = Math.cos(turn), s = Math.sin(turn);
        const spin = function (q) { return [q[0] * c - q[2] * s, q[1], q[0] * s + q[2] * c]; };
        p.faces.forEach(function (f) { f.points = f.points.map(spin); f.normal = spin(f.normal); });
        return p;
      };
      const top = page(12, -0.1, 14);
      mark(top, 4, LINES, 'soft');
      mark(top, 4, [[0.12, 0.465, 0.76, 0.075]], 'red');
      return [page(-26, 0.06, 18), page(-8, 0.3, 20), top];
    },
    bubble: function (tone) {
      const b = box(-66, -30, -11, 132, 78, 22, tone);
      const text = [[0.12, 0.68, 0.72, 0.09], [0.12, 0.45, 0.6, 0.09], [0.12, 0.22, 0.38, 0.09]];
      mark(b, 0, text, 'pale');
      mark(b, 1, text, 'pale');
      return [slab([[-42, -58], [-12, -30], [-42, -30]], -10, 10, tone), b];
    },
    container: function (tone) {
      const b = box(-88, -33, -33, 176, 66, 66, tone);
      const ribs = Array.from({ length: 15 }, function (_, i) { return [0.045 + i * 0.062, 0.12, 0.022, 0.76]; });
      mark(b, 0, ribs, 'soft');
      mark(b, 1, ribs, 'soft');
      mark(b, 3, [[0.1, 0.1, 0.36, 0.8], [0.54, 0.1, 0.36, 0.8]], 'soft');
      mark(b, 5, [[0.1, 0.1, 0.36, 0.8], [0.54, 0.1, 0.36, 0.8]], 'soft');
      return [b];
    },
    house: function (tone) {
      // the outline is the gable; the long walls and the roof are its edges
      const body = slab([[-42, -46], [42, -46], [42, 6], [0, 48], [-42, 6]], -56, 56, tone);
      mark(body, 3, [[0.1, 0.3, 0.2, 0.42], [0.42, 0, 0.17, 0.68], [0.7, 0.3, 0.2, 0.42]], 'soft');
      body.faces[0].marks.push({ ink: 'soft', points: [[-13, -20, 56], [13, -20, 56], [13, 6, 56], [-13, 6, 56]] });
      body.faces[1].marks.push({ ink: 'soft', points: [[13, -20, -56], [-13, -20, -56], [-13, 6, -56], [13, 6, -56]] });
      const dormer = box(8, 8, -24, 30, 28, 48, 'red');
      mark(dormer, 3, [[0.12, 0.2, 0.34, 0.6], [0.54, 0.2, 0.34, 0.6]], 'pale');
      dormer.lift = 26;
      return [body, dormer];
    },
    plant: function (tone) {
      const a = 25, b = 33, y0 = -54, y1 = -14;
      const low = [[-a, y0, a], [a, y0, a], [a, y0, -a], [-a, y0, -a]], high = [[-b, y1, b], [b, y1, b], [b, y1, -b], [-b, y1, -b]];
      const faces = [{ points: high.slice() }, { points: low.slice().reverse() }];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; faces.push({ points: [low[i], low[j], high[j], high[i]] }); }
      faces[0].marks = [{ ink: 'soft', points: high.map(function (p) { return [p[0] * 0.8, y1, p[2] * 0.8]; }) }];
      const parts = [part(faces, tone)];
      for (let i = 0; i < 8; i++) {
        const t = i * FULL / 8 + 0.2, L = 62 + (i * 37 % 5) * 4, c = Math.cos(t), s = Math.sin(t);
        const points = circle(0, 0, 1, 14).map(function (p) {
          const along = L * (0.55 + 0.45 * p[0]), wide = L * 0.25 * p[1];
          return [along * c - wide * s, y1 + along * 0.62, along * s + wide * c];
        });
        const leaf = part([{ points: points }], tone);
        leaf.flat = true;
        leaf.vein = [[0, y1, 0], [0.8 * L * c, y1 + 0.5 * L, 0.8 * L * s]];
        leaf.lift = 12;
        parts.push(leaf);
      }
      return parts;
    },
    television: function (tone) {
      const set = box(-74, -32, -7, 148, 88, 14, tone);
      mark(set, 0, [[0.04, 0.07, 0.92, 0.86]], 'soft');
      mark(set, 0, [[[0.43, 0.33], [0.6, 0.5], [0.43, 0.67]]], 'red');
      return [box(-32, -52, -16, 64, 6, 32, tone), box(-5, -46, -4, 10, 14, 8, tone), set];
    },
    camera: function (tone) {
      const body = box(-46, -28, -26, 92, 56, 44, tone);
      const lens = slab(circle(4, 0, 23, 18), 18, 44, tone);
      lens.faces[0].marks = [{ ink: 'soft', points: circle(4, 0, 16, 18).map(function (p) { return [p[0], p[1], 44]; }) },
        { ink: 'red', points: circle(4, 0, 6, 12).map(function (p) { return [p[0], p[1], 44]; }) }];
      lens.smooth = 2;
      return [body, lens, box(-32, 28, -14, 26, 10, 22, tone)];
    },
    chart: function (tone) {
      const bars = [34, 58, 46, 92].map(function (h, i) { return box(-55 + i * 29, -40, -11, 22, h, 22, i === 3 ? 'red' : tone); });
      return [box(-66, -48, -24, 132, 8, 48, tone)].concat(bars);
    },
    database: function (tone) {
      return [-46, -14, 18].map(function (y) {
        const disc = lay(slab(circle(0, 0, 44, 24), y, y + 26, tone));
        disc.smooth = 1;
        return disc;
      });
    },
    browser: function (tone) {
      const w = box(-72, -48, -6, 144, 96, 12, tone);
      mark(w, 0, [[0, 0.86, 1, 0.14], [0.07, 0.42, 0.4, 0.32], [0.55, 0.66, 0.36, 0.06], [0.55, 0.54, 0.36, 0.06], [0.55, 0.42, 0.22, 0.06], [0.07, 0.12, 0.4, 0.2], [0.55, 0.12, 0.36, 0.2]], 'soft');
      return [w];
    },
    envelope: function (tone) {
      const e = box(-64, -42, -7, 128, 84, 14, tone);
      print(e, 'soft', [[-62, 40], [0, -8], [62, 40]], -7, 7);                                     // the flap
      print(e, 'edge', [[-62, 41], [-58, 41], [0, -4], [58, 41], [62, 41], [0, -8]], -7, 7);
      print(e, 'red', circle(0, -6, 12, 18), -7, 7);                                               // and its seal
      return [e];
    },
    linkedin: function (tone) {
      const outline = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(function (c, i) {
        return [0, 1, 2, 3].map(function (k) {
          const a = (i + k / 3) * FULL / 4;
          return [c[0] * 34 + 12 * Math.cos(a), c[1] * 34 + 12 * Math.sin(a)];
        });
      });
      const tile = slab(outline, -10, 10, tone);
      print(tile, 'pale', circle(-23, 23, 7, 14), -10, 10);
      print(tile, 'pale', [[-29, -28], [-17, -28], [-17, 11], [-29, 11]], -10, 10);
      print(tile, 'pale', [[-8, -28], [4, -28], [4, -6], [6, 0], [11, 2], [16, 0], [18, -6], [18, -28], [30, -28], [30, -3],
        [28, 6], [22, 11], [14, 12], [8, 10], [4, 6], [4, 11], [-8, 11]], -10, 10);
      return [tile];
    },
    github: function (tone) {
      const disc = slab(circle(0, 0, 46, 32), -10, 10, tone);
      disc.smooth = 2;
      print(disc, 'sign', CAT, -10, 10);
      return [disc];
    },
    cap: function (tone) {
      const head = lay(slab(circle(0, 0, 33, 24), -24, 14, tone));
      head.smooth = 1;
      const board = box(-56, 14, -56, 112, 8, 112, tone);
      mark(board, 4, [[0.49, 0.47, 0.51, 0.05]], 'red');            // the cord, from the middle to the edge
      board.lift = 10;
      const tassel = box(56, -22, -4, 7, 44, 8, 'red');
      return [head, board, tassel];
    },
    die: function (tone) {
      const d = box(-38, -38, -38, 76, 76, 76, tone);
      const pips = [[[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]],
        [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
      [[0, 0], [1, 5], [3, 2], [5, 3], [4, 4]].forEach(function (side) {
        mark(d, side[0], pips[side[1]].map(function (p) {
          return circle(0.5 + p[0] * 0.26, 0.5 + p[1] * 0.26, 0.085, 10);
        }), tone === 'red' ? 'pale' : 'red');
      });
      return [d];
    },
    cube: function (tone) { return [box(-10, -10, -10, 20, 20, 20, tone)]; }
  };

  /* ----------------------------------------------------------
     WHERE EVERYTHING STARTS
     name, tone, depth, angle on the spiral, distance from its axis,
     then the object's own tilt, turn and turning over one trip
  ---------------------------------------------------------- */

  const CAST = [
    ['documents',  'light', 470,  5.55, 215, 0.62, -0.5, 1.5],
    ['container',  'red',   690,  0.62, 215, 0.42, -0.62, 1.7],
    ['plant',      'dark',  880,  2.62, 235, 0.45, 0.3, 1.9],
    ['television', 'light', 1010, 4.2,  240, 0.2,  0.55, -1.4],
    ['house',      'light', 1210, 1.3,  250, 0.42, -0.85, 1.6],
    ['camera',     'dark',  1370, 5.7,  235, 0.22, -0.6, -1.6],
    ['chart',      'light', 1560, 3.2,  235, 0.35, 0.5, 1.7],
    ['database',   'dark',  1740, 0.4,  240, 0.45, 0.2, 1.3],
    ['bubble',     'red',   1930, 2.1,  215, 0.12, 0.45, -1.2],
    ['browser',    'light', 2110, 4.7,  235, 0.18, -0.5, 1.5],
    ['container',  'light', 2290, 1.0,  240, 0.4,  0.7, -1.7],
    ['plant',      'light', 2460, 3.6,  235, 0.45, 0.1, 1.9],
    ['documents',  'dark',  2630, 5.9,  235, 0.6,  0.6, -1.5]
  ].map(function (c, i) {
    return { loop: i % 2 ? 55 : -55, parts: make[c[0]](c[1]), depth: c[2], angle: c[3], radius: c[4], size: 1.5, tilt: c[5], turn: c[6], spin: c[7] };
  });

  // Small cubes in between, like loose data points
  for (let i = 0; i < 46; i++) {
    const r = (i * 0.618034) % 1, q = (i * 0.754878) % 1, w = (i * 0.569841) % 1;
    CAST.push({
      parts: make.cube(i % 9 === 4 ? 'red' : i % 3 === 0 ? 'dark' : 'light'),
      depth: r * LENGTH, angle: q * FULL, radius: 170 + w * 420, size: 0.35 + w * 0.55,
      tilt: q * 3, turn: w * 3, spin: 3 + r * 3
    });
  }

  /* ----------------------------------------------------------
     COLOURS, read from the .street-view tokens in main.css
  ---------------------------------------------------------- */

  let tones, paper;

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function readTones() {
    const css = getComputedStyle(layer);
    const v = function (name) { return rgb(css.getPropertyValue(name).trim()); };
    const red = v('--color-accent-red'), pale = rgb('#FFD9D2');
    paper = v('--color-bg');
    tones = {
      light: { lit: v('--sv-n-r'), mid: v('--sv-n-w'), dim: v('--sv-n-s'), soft: v('--sv-n-g'), edge: v('--sv-edge'), line: 1, red: red, pale: pale },
      dark: { lit: v('--sv-s-r'), mid: v('--sv-s-w'), dim: v('--sv-s-s'), soft: v('--sv-s-g'), sign: v('--sv-n-r'), edge: v('--sv-str-edge'), line: 1, red: red, pale: pale },
      own: { lit: v('--sv-n-r'), mid: v('--sv-n-w'), dim: v('--sv-n-s'), soft: v('--sv-n-g'), edge: v('--sv-own-edge'), line: 1.7, red: red, pale: pale },   // a light object that has to stand out
      red: { lit: red, mid: rgb('#D91B00'), dim: rgb('#A81500'), soft: rgb('#A81500'), edge: v('--sv-own-edge'), line: 1.7, red: red, pale: pale }
    };
  }

  /* ----------------------------------------------------------
     DRAWING
  ---------------------------------------------------------- */

  const canvas = document.createElement('canvas');
  const main = canvas.getContext('2d');
  let ctx = main;            // where drawObject draws: the hero, or a landing object's own canvas
  let scale = 1, offX = 0, offY = 0, pixel = 1;
  let travel = 0, eyeX = 0, eyeY = 0;
  const LIGHT = [-0.42, 0.76, 0.5];

  function paint(colour, haze) {
    const c = haze ? mix(colour, paper, haze) : colour;
    return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
  }

  function shade(tone, n) {
    const b = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
    return b > 0.3 ? mix(tone.mid, tone.lit, Math.min(1, (b - 0.3) / 0.4)) : mix(tone.dim, tone.mid, Math.max(0, (b + 0.4) / 0.7));
  }

  function drawObject(o, z) {
    const m = o.move;
    o.seen = 0;
    const angle = o.angle + (o.depth - z) / LENGTH * TWIST;
    const born = Math.min(1, (LENGTH - z) / 500);
    const size = o.size * born * (2 - born);     // grows out of the distance
    if (size < 0.02) return;
    const swing = Math.pow(Math.max(0, (LEAVE - z) / (LEAVE - NEAR)), 3) * SWING * z / LENS;
    // two loops on the way, back at its own place where the trip starts, so the still stays right
    const round = (o.depth - z) / LENGTH * 2 * FULL, loop = o.loop || 0;
    const turn = o.turn + (o.depth - z) / LENGTH * o.spin * 2 + (m ? m.turn : 0), tilt = o.tilt + (m ? m.tilt : 0);
    const X = Math.cos(angle) * (o.radius + swing) + loop * Math.sin(round) - eyeX + (m ? m.x : 0);
    const Y = Math.sin(angle) * (o.radius + swing) + Math.abs(loop) * (1 - Math.cos(round)) - eyeY + (m ? m.y : 0);
    if (m) z = Math.max(NEAR, z - m.near);
    const reach = 125 * size * LENS / Math.max(60, z - 90 * size) * scale;
    const cx = offX + X * LENS / z * scale, cy = offY - Y * LENS / z * scale;
    if (cx < -reach || cy < -reach || cx > ctx.canvas.width + reach || cy > ctx.canvas.height + reach) return;

    // where it is on the canvas, for touching it
    o.zoom = LENS / z * scale;
    o.seen = 78 * size * o.zoom;
    o.atX = cx;
    o.atY = cy;

    const ct = Math.cos(turn), st = Math.sin(turn), cp = Math.cos(tilt), sp = Math.sin(tilt);
    const rotate = function (p) {
      const x = p[0] * ct + p[2] * st, w = -p[0] * st + p[2] * ct;
      return [x, p[1] * cp - w * sp, p[1] * sp + w * cp];
    };
    const place = function (p) {
      const r = rotate(p), k = LENS / Math.max(20, z - r[2] * size) * scale;
      return [offX + (X + r[0] * size) * k, offY - (Y + r[1] * size) * k];
    };
    const trace = function (points) {
      ctx.beginPath();
      points.forEach(function (p, i) {
        const s = place(p);
        if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]);
      });
      ctx.closePath();
    };

    const haze = Math.max(0, Math.min(0.6, (z - 900) / (LENGTH - 900) * 0.7));
    const line = Math.max(0.6 * pixel, Math.min(2.8, 640 / z) * scale);
    const eye = [-X, -Y, z];
    const order = o.parts.map(function (p) {
      const mid = rotate(p.mid);
      // nearest part last; "lift" settles parts that rest on another one
      return { part: p, near: mid[2] + (p.lift ? rotate([0, p.lift, 0])[2] : 0) };
    }).sort(function (a, b) { return a.near - b.near; });

    for (const item of order) {
      const p = item.part, tone = tones[p.tone];
      const edge = paint(tone.edge, haze);
      for (const f of p.faces) {
        let n = rotate(f.normal);
        const c = rotate(f.points[0]);
        const facing = n[0] * (eye[0] - c[0] * size) + n[1] * (eye[1] - c[1] * size) + n[2] * (eye[2] - c[2] * size);
        if (facing <= 0) {
          if (!p.flat) continue;
          n = [-n[0], -n[1], -n[2]];
        }
        const fill = paint(shade(tone, n), haze);
        trace(f.points);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = p.smooth && Math.abs(f.normal[p.smooth]) < 0.5 ? fill : edge;
        ctx.lineWidth = line * tone.line;
        ctx.stroke();
        if (z < 1900) for (const mark of f.marks) {
          trace(mark.points);
          ctx.fillStyle = paint(tone[mark.ink], haze);
          ctx.fill();
        }
      }
      if (p.vein) {
        const a = place(p.vein[0]), b = place(p.vein[1]);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = edge;
        ctx.lineWidth = line * 0.7;
        ctx.stroke();
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const seen = [];
    for (const o of CAST) {
      o.seen = 0;
      const z = (((o.depth - travel) % LENGTH) + LENGTH) % LENGTH;
      if (z > NEAR) seen.push([z, o]);
    }
    seen.sort(function (a, b) { return b[0] - a[0]; });
    for (const s of seen) drawObject(s[1], s[0]);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(veil, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  // A soft-edged stencil of the text and the menu bar, a quarter of the canvas size.
  // What lies under it is almost wiped out, so passing objects never fight the words.
  const veil = document.createElement('canvas');
  let areas = [];            // the same places in css pixels: x, y, width, height

  function cutVeil() {
    const box = holder.getBoundingClientRect();
    const small = 0.25;
    veil.width = Math.ceil(box.width * small);
    veil.height = Math.ceil(box.height * small);
    const v = veil.getContext('2d');
    areas = [];
    hero.querySelectorAll('.hero__label, .hero__title, .hero__sub').forEach(function (el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      // where the text comes to rest, also while it is still sliding into place
      const slide = new DOMMatrix(getComputedStyle(el).transform).m42;
      areas.push([r.left - box.left - 24, r.top - box.top - slide - 20, r.width + 48, r.height + 40]);
    });
    const nav = document.querySelector('.navbar');
    if (nav) areas.push([-60, -60, box.width + 120, 64 + nav.offsetHeight]);
    v.fillStyle = '#000';
    v.shadowColor = 'rgba(0,0,0,0.94)';
    v.shadowBlur = 22 * small;
    v.shadowOffsetX = 5000;          // draw only the blurred shadow, not the shape itself
    areas.forEach(function (a) { v.fillRect(a[0] * small - 5000, a[1] * small, a[2] * small, a[3] * small); });
  }

  /* ----------------------------------------------------------
     PLAY
     An object that was touched gets a "move": how far it is from its
     place in the flight and how fast it goes. Springs bring it back,
     then the move is dropped again.
  ---------------------------------------------------------- */

  const PULL = 13, DRAG = 1.9;            // of the spring to its place
  const RIGHTING = 10, FRICTION = 1.3;    // of the tumbling, which ends upright
  const TOP_SPEED = 2600;
  let held = null;

  function moveOf(o) {
    return o.move || (o.move = { x: 0, y: 0, near: 0, tilt: 0, turn: 0, vx: 0, vy: 0, vnear: 0, vtilt: 0, vturn: 0, thrown: false });
  }

  // Returns false once the object is back in its place
  function float(o, s) {
    const m = o.move, grip = held === o;
    m.vnear += ((grip ? 70 : 0) - m.near) * PULL * s - m.vnear * DRAG * s;
    m.near += m.vnear * s;
    if (grip) return true;
    m.vx -= (m.x * PULL + m.vx * DRAG) * s;
    m.vy -= (m.y * PULL + m.vy * DRAG) * s;
    m.vtilt -= (Math.sin(m.tilt) * RIGHTING + m.vtilt * FRICTION) * s;
    m.vturn -= (Math.sin(m.turn) * RIGHTING + m.vturn * FRICTION) * s;
    m.x += m.vx * s;
    m.y += m.vy * s;
    m.tilt += m.vtilt * s;
    m.turn += m.vturn * s;
    const slow = Math.abs(m.vx) + Math.abs(m.vy) + Math.abs(m.vnear) < 3 && Math.abs(m.vtilt) + Math.abs(m.vturn) < 0.03;
    if (slow && Math.abs(m.x) + Math.abs(m.y) + Math.abs(m.near) < 1.5 && Math.abs(Math.sin(m.tilt)) + Math.abs(Math.sin(m.turn)) < 0.01) {
      o.move = null;
      return false;
    }
    return true;
  }

  function play(s) {
    let busy = false;
    for (const o of CAST) {
      if (!o.move) continue;
      if (float(o, s)) busy = busy || held !== o || Math.abs(o.move.vnear) > 3;
      const m = o.move;
      if (!m || !m.thrown || !o.seen) continue;
      // off the sides of the screen, unless its own place is out there
      const homeX = o.atX - m.x * o.zoom, homeY = o.atY + m.y * o.zoom, r = o.seen * 0.7;
      if (homeX > 0 && homeX < canvas.width && ((o.atX < r && m.vx < 0) || (o.atX > canvas.width - r && m.vx > 0))) {
        m.vx *= -0.75;
        m.vturn = -m.vturn;
      }
      if (homeY > 0 && homeY < canvas.height && ((o.atY < r && m.vy > 0) || (o.atY > canvas.height - r && m.vy < 0))) {
        m.vy *= -0.75;
        m.vtilt = -m.vtilt;
      }
      const speed = Math.hypot(m.vx, m.vy);
      if (speed < 160) { m.thrown = false; continue; }
      // and into the others
      for (const other of CAST) {
        if (other === o || other === held || !other.seen || (other.move && other.move.thrown)) continue;
        const dx = other.atX - o.atX, dy = other.atY - o.atY, far = Math.hypot(dx, dy) || 1;
        if (far > (o.seen + other.seen) * 0.75) continue;
        const hit = moveOf(other), force = speed * 0.6;
        hit.vx += dx / far * force;
        hit.vy -= dy / far * force;
        hit.vturn += dx / far * force * 0.012;
        hit.vtilt += dy / far * force * 0.012;
        hit.thrown = true;
        m.vx *= 0.8;
        m.vy *= 0.8;
      }
    }
    return busy;
  }

  // Position of the pointer on the canvas
  function spotOf(e) {
    const b = holder.getBoundingClientRect();
    return [(e.clientX - b.left) * pixel, (e.clientY - b.top) * pixel];
  }

  // The front object under the pointer. The text, the menu and the button keep their own clicks.
  function objectAt(e) {
    if (e.target.closest && e.target.closest('a, button')) return null;
    const p = spotOf(e), x = p[0] / pixel, y = p[1] / pixel;
    if (areas.some(function (a) { return x > a[0] && x < a[0] + a[2] && y > a[1] && y < a[1] + a[3]; })) return null;
    let found = null;
    for (const o of CAST) {
      if (o.seen && Math.hypot(o.atX - p[0], o.atY - p[1]) < Math.max(o.seen, 20 * pixel) && (!found || o.zoom > found.zoom)) found = o;
    }
    return found;
  }

  // A tap: it jumps towards you and away from the finger, once around
  function kick(o, x, y) {
    const m = moveOf(o), r = Math.max(o.seen, 1);
    const sideways = clamp((o.atX - x) / r, -1, 1), upward = clamp((y - o.atY) / r, -1, 1);
    m.vx += sideways * 420;
    m.vy += 300 + upward * 260;
    m.vnear += 420;
    m.vturn += (sideways < 0 ? -1 : 1) * 10.5;
    m.vtilt += upward * -4;
    m.thrown = true;
  }

  // The pointer brushes past and takes them along a little
  function brush(x, y, dx, dy) {
    for (const o of CAST) {
      if (!o.seen || o === held) continue;
      const reach = o.seen + 26 * pixel, far = Math.hypot(o.atX - x, o.atY - y);
      if (far > reach) continue;
      const m = moveOf(o), force = 1 - far / reach;
      m.vx = clamp(m.vx + dx / o.zoom * 2.2 * force, -900, 900);
      m.vy = clamp(m.vy - dy / o.zoom * 2.2 * force, -900, 900);
      m.vturn = clamp(m.vturn + dx / o.zoom * 0.035 * force, -9, 9);
      m.vtilt = clamp(m.vtilt + dy / o.zoom * 0.035 * force, -9, 9);
    }
  }

  // Held: it follows the pointer and rolls along under it
  function drag(dx, dy, ms) {
    const m = held.move, x = dx / held.zoom, y = -dy / held.zoom, roll = 1 / (90 * held.size), s = Math.max(8, ms) / 1000;
    m.x += x;
    m.y += y;
    m.turn += x * roll;
    m.tilt -= y * roll;
    m.vx = clamp(m.vx * 0.4 + x / s * 0.6, -TOP_SPEED, TOP_SPEED);
    m.vy = clamp(m.vy * 0.4 + y / s * 0.6, -TOP_SPEED, TOP_SPEED);
    m.vturn = clamp(m.vx * roll, -14, 14);
    m.vtilt = clamp(-m.vy * roll, -14, 14);
  }

  /* ----------------------------------------------------------
     SHELVES
     Objects that stand in the page. When their shelf scrolls into
     view they fly in from beside the screen, land, bounce and stay. Each has a
     small canvas of its own, so it scrolls along like any picture.
     Standing still costs nothing: they are only drawn while they move.
  ---------------------------------------------------------- */

  // What stands where. The key is a file name; "" is the home page.
  // Per object: name, tone, size. The first one stands at the right end of the shelf.
  // A fourth value names the link in that section that the object belongs to.
  const TITLE = '.street-section', NEXT = '.related h2';
  const SHELVES = {
    '': [
      ['.project-card[href="aida.html"] .project-card__img-wrap', 'top', [['bubble', 'red', 0.85], ['documents', 'own', 0.62]]],
      ['.project-card[href="move.html"] .project-card__img-wrap', 'top', [['container', 'red', 0.75], ['cube', 'dark', 1.6]]],
      ['.project-card[href="dormer-risk.html"] .project-card__img-wrap', 'top', [['house', 'own', 0.83], ['cube', 'red', 1.6]]],
      ['.work__more', 'top', [['plant', 'dark', 0.7], ['television', 'own', 0.62], ['house', 'own', 0.6]]],
      ['.about h2', 'bottom', [['cap', 'dark', 0.85]]],
      ['.skills h2', 'bottom', [['chart', 'own', 0.78], ['database', 'dark', 0.69]]],
      ['.article-card[href="post-expansions.html"]', 'top', [['die', 'red', 0.62], ['die', 'own', 0.47]]],
      ['.article-card[href="post-pdf.html"]', 'top', [['documents', 'own', 0.78]]],
      ['.contact h2', 'bottom', [['github', 'dark', 0.8, '[href*="github.com"]'], ['linkedin', 'red', 0.78, '[href*="linkedin.com"]'], ['envelope', 'own', 0.8, '[href^="mailto:"]']]]
    ],
    'aida.html': [
      [TITLE, 'top', [['bubble', 'red', 1.15], ['documents', 'own', 0.95], ['documents', 'dark', 0.6]]],
      ['h2:Key results', 'bottom', [['chart', 'own', 0.6]]]
    ],
    'move.html': [
      [TITLE, 'top', [['container', 'red', 1.05], ['container', 'own', 0.8], ['cube', 'dark', 2]]],
      ['h2:Key results', 'bottom', [['chart', 'own', 0.6]]]
    ],
    'dormer-risk.html': [
      [TITLE, 'top', [['house', 'own', 1.15], ['house', 'dark', 0.85]]],
      ['h2:What I built', 'bottom', [['browser', 'own', 0.6]]]
    ],
    'npec.html': [
      [TITLE, 'top', [['plant', 'dark', 1.15], ['camera', 'red', 0.8], ['plant', 'own', 0.7]]],
      ['h2:Key results', 'bottom', [['chart', 'own', 0.6]]]
    ],
    'banijay.html': [
      [TITLE, 'top', [['television', 'own', 1.1], ['bubble', 'red', 0.8], ['database', 'dark', 0.65]]],
      ['h2:Key results', 'bottom', [['chart', 'own', 0.6]]]
    ],
    'hirondelle.html': [
      [TITLE, 'top', [['house', 'own', 1.15], ['browser', 'dark', 0.85]]],
      ['h2:Key decisions', 'bottom', [['browser', 'own', 0.6]]]
    ],
    'post-pdf.html': [['.post-header .container', 'bottom', [['documents', 'own', 0.8], ['documents', 'dark', 0.55]]]],
    'post-expansions.html': [['.post-header .container', 'bottom', [['die', 'red', 0.72], ['die', 'own', 0.55], ['die', 'dark', 0.42]]]],
    'cv.html': [
      ['.cv-page h2', 'bottom', [['browser', 'own', 0.72], ['documents', 'dark', 0.6]]],
      ['.cv-content__next', 'bottom', [['cap', 'dark', 0.7]]]
    ],
    '404.html': [['.post-header .container', 'bottom', [['house', 'own', 0.75], ['cube', 'red', 1.6]]]]
  };
  // The objects of the pages that "Read next" links to
  const BELONGS = {
    'aida.html': ['bubble', 'red'], 'move.html': ['container', 'red'], 'dormer-risk.html': ['house', 'own'], 'npec.html': ['plant', 'dark'],
    'banijay.html': ['television', 'own'], 'hirondelle.html': ['house', 'own'], 'post-pdf.html': ['documents', 'own'], 'post-expansions.html': ['die', 'red']
  };
  // How each one stands: height of its foot, half its width, tilt, turn
  const STANCE = {
    bubble: [-50, 72, 0.12, -0.42], documents: [-34, 66, 0.4, -0.5], container: [-33, 96, 0.3, 0.55], house: [-46, 68, 0.3, -0.7],
    plant: [-54, 66, 0.3, 0.3], television: [-52, 78, 0.16, -0.4], camera: [-28, 56, 0.24, -0.55], chart: [-48, 72, 0.26, -0.45],
    database: [-46, 46, 0.3, 0], browser: [-48, 74, 0.1, -0.45], die: [-38, 54, 0.4, -0.6],
    envelope: [-42, 70, 0.12, -0.35], linkedin: [-46, 52, 0.12, -0.4], github: [-46, 52, 0.12, -0.35], cap: [-24, 78, 0.42, -0.6], cube: [-10, 14, 0.4, -0.6]
  };

  const layer = document.createElement('div');
  const shelved = [];
  const GRAVITY = 1700, THROW = 1250;     // css pixels per second
  let shelfFrame = 0, shelfLast = 0, idleHops = 0, scrollWas = 0;

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function findShelf(name) {
    if (name.indexOf('h2:') !== 0) return page.querySelector(name);
    return Array.from(page.querySelectorAll('h2')).find(function (h) { return h.textContent.trim() === name.slice(3); });
  }

  function startShelves() {
    let file = location.pathname.split('/').pop();
    if (page.querySelector('.hero')) file = '';
    else if (file && file.indexOf('.') < 0) file += '.html';
    const list = (SHELVES[file] || SHELVES['404.html']).slice();
    const next = [];
    page.querySelectorAll('.related a').forEach(function (a) {
      const own = BELONGS[a.getAttribute('href')];
      if (own) next.unshift([own[0], own[1], 0.6]);
    });
    if (next.length) list.push([NEXT, 'bottom', next]);

    list.forEach(function (s) {
      const shelf = findShelf(s[0]);
      if (!shelf) return;
      s[2].forEach(function (o, i) {
        const stance = STANCE[o[0]], canvas = document.createElement('canvas'), grip = document.createElement('div');
        grip.className = 'objects__grip';
        layer.append(canvas, grip);
        const p = {
          shelf: shelf, edge: s[1], order: i, side: shelved.length % 2 ? -1 : 1, canvas: canvas, grip: grip,
          object: { parts: make[o[0]](o[1]), angle: 0, radius: 0, spin: 0, size: 1, depth: 800, tilt: 0, turn: 0 },
          full: o[2], foot: stance[0], half: stance[1], tilt: stance[2], turn: stance[3],
          big: 0, homeX: 0, homeY: 0,       // size and place in the page
          at: 0, landed: false, drawn: '',
          x: 0, up: 0, vx: 0, vup: 0,       // away from its place, after it landed
          homing: false, wait: 0, held: false
        };
        shelved.push(p);
        const own = o[3] && shelf.parentNode.querySelector(o[3]);
        if (own) own.addEventListener('pointerenter', function (e) {
          if (e.pointerType === 'mouse') jump(p, 380, p.side * 6.6);
        });
        listenTo(p);
      });
      // pointing at a project or article wakes up its own objects
      const link = shelf.closest('a');
      if (link) link.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'mouse') shelved.forEach(function (p) { if (p.shelf === shelf) jump(p, 260 + p.order * 60, p.side * 6.6); });
      });
    });
    if (!shelved.length) return;
    placeShelves();
    new ResizeObserver(placeShelves).observe(page);
    scrollWas = window.scrollY;
    window.addEventListener('scroll', function () {
      const moved = window.scrollY - scrollWas;
      scrollWas = window.scrollY;
      idleHops = 0;
      // a good shove of the page makes them hop and lean
      shelved.forEach(function (p) {
        if (!p.landed || p.held || !visible(p)) return;
        const m = moveOf(p.object);
        m.vtilt = clamp(m.vtilt + moved * 0.012, -5, 5);
        if (Math.abs(moved) > 45 && !p.up) p.vup = Math.min(300, Math.abs(moved) * 2.4 + p.order * 40);
      });
      wakeShelves();
    }, { passive: true });
    calm.addEventListener('change', wakeShelves);
    wakeShelves();
    setTimeout(fidget, 3500);
  }

  function placeShelves() {
    const wide = page.clientWidth;
    let taken = 0;           // width used by the ones to the right on the same shelf
    shelved.forEach(function (p) {
      // offsets, not rectangles: cards slide while they fade in
      let x = 0, y = 0;
      for (let el = p.shelf; el && el !== page; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
      let right = x + p.shelf.offsetWidth;
      if (p.shelf.offsetWidth >= wide - 2) right = wide - Math.max(24, (wide - 1200) / 2);     // a full-width band
      // big ones shrink most on a phone
      const big = Math.min(p.full, 0.36 + p.full * 0.25 + Math.max(0, wide - 390) / 890 * p.full * 0.55);
      if (big !== p.big) {
        p.big = big;
        p.box = Math.ceil(236 * big * (p.half < 20 ? 0.25 : 1));
        p.canvas.width = p.canvas.height = Math.round(p.box * pixel);
        p.canvas.style.width = p.canvas.style.height = p.box + 'px';
        p.canvas.getContext('2d').lineJoin = 'round';
        p.gripWide = Math.max(44, p.half * 1.7 * big);
        p.gripHigh = Math.max(44, 84 * big);
        p.grip.style.width = p.gripWide + 'px';
        p.grip.style.height = p.gripHigh + 'px';
      }
      if (!p.order) taken = 12;
      p.homeX = right - taken - p.half * big;
      taken += 2 * p.half * big + 8;
      p.homeY = y + (p.edge === 'bottom' ? p.shelf.offsetHeight : 0) + p.foot * big * Math.cos(p.tilt) - 5 * big;
      p.drawn = '';
    });
    wakeShelves();
  }

  function visible(p) {
    const y = page.getBoundingClientRect().top + p.homeY;
    return y > -60 && y < window.innerHeight + 60;
  }

  function jump(p, speed, spin) {
    if (!p.landed || p.held) return;
    p.vup = clamp(Math.max(0, p.vup) + speed, 0, THROW);
    if (p.up <= 0) p.up = 0.01;
    if (spin) {
      const m = moveOf(p.object);
      m.vturn = clamp(m.vturn + spin, -16, 16);
    }
    wakeShelves();
  }

  // Throws it so that it comes down in its place
  function comeHome(p) {
    p.homing = true;
    if (p.up < 0) {
      // it was let go below its shelf: over the edge in one jump
      p.vup = Math.sqrt(2 * GRAVITY * (60 - p.up));
      p.vx = -p.x * GRAVITY / (p.vup + Math.sqrt(2 * GRAVITY * 60));
    } else {
      const hop = clamp(-p.x, -150, 150);
      p.vup = 300;
      p.up = 0.01;
      p.vx = hop * GRAVITY / 600;
    }
    moveOf(p.object).vturn += (p.x > 0 ? -1 : 1) * 6.6;
  }

  // One moment of falling, bouncing and hopping back. Returns false when it stands in its place.
  function tumble(p, s, left, wide) {
    if (p.held) return false;
    if (!p.up && !p.vup && !p.vx) {
      if (Math.abs(p.x) < 1) { p.x = 0; return false; }
      p.wait -= s;
      if (p.wait < 0) comeHome(p);
      return true;
    }
    if (p.up < 0 && !p.homing) comeHome(p);
    const before = p.up;
    p.vup -= GRAVITY * s;
    p.up += p.vup * s;
    p.x += p.vx * s;
    const on = left + p.homeX + p.x, half = p.half * p.big, m = moveOf(p.object);
    if ((on < half && p.vx < 0) || (on > wide - half && p.vx > 0)) {
      p.vx *= -0.7;
      m.vturn *= -1;
    }
    if (p.vup < 0 && before >= 0 && p.up <= 0) {
      p.up = 0;
      m.vtilt += clamp(p.vup * 0.004, -2.5, 2.5);
      if (p.homing) { p.vx = 0; p.vup = Math.abs(p.x) < 1.5 ? 110 : 0; p.homing = false; p.wait = 0.02; if (Math.abs(p.x) < 1.5) p.x = 0; }
      else if (p.vup < -120) { p.vup *= -0.52; p.vx *= 0.72; }
      else { p.vup = p.vx = 0; p.wait = 0.35; }
    }
    return true;
  }

  // Thrown objects push the ones standing next to them
  function bump(p) {
    if (p.homing || Math.abs(p.vx) + Math.abs(p.vup) < 260) return;
    shelved.forEach(function (o) {
      if (o === p || !o.landed || o.held || o.up || o.vx) return;
      const dx = o.homeX + o.x - p.homeX - p.x, dy = o.homeY - p.homeY + p.up;
      if (Math.abs(dx) > (o.half * o.big + p.half * p.big) * 0.8 || Math.abs(dy) > 70 * Math.max(o.big, p.big)) return;
      o.vx = p.vx * 0.6 + (dx < 0 ? -60 : 60);
      jump(o, 260 + Math.abs(p.vx) * 0.2, (dx < 0 ? -1 : 1) * 8);
      p.vx *= 0.6;
    });
  }

  function stepShelves(now) {
    shelfFrame = 0;
    const s = Math.min(0.04, (now - shelfLast) / 1000 || 0.016);
    shelfLast = now;
    const base = page.getBoundingClientRect(), high = window.innerHeight, wide = page.clientWidth;
    const end = window.scrollY + high > document.documentElement.scrollHeight - 60;
    let busy = false;
    for (const p of shelved) {
      const spot = base.top + p.homeY;
      if (spot > high + 160 && !p.held) {
        // back below the screen: ready to fly in again
        p.at = p.x = p.up = p.vx = p.vup = 0;
        p.landed = p.homing = false;
      } else if (!p.at && spot < -60) {
        p.at = 1;                          // passed by a jump down the page
        p.landed = true;
      } else if (p.at < 1 && (p.at || spot < high - 30 || end)) {
        // always the whole flight, so nothing keeps hanging in front of the text
        p.at = Math.min(1, p.at + s / (1.15 + p.order * 0.3));
        if (p.at === 1) { p.landed = true; jump(p, 270, 0); }
        busy = true;
      }
      if (p.landed && tumble(p, s, base.left, wide)) { busy = true; bump(p); }
      if (p.object.move && !p.held && float(p.object, s)) busy = true;
      show(p, base, high, wide);
    }
    if (busy) wakeShelves();
  }

  function show(p, base, high, wide) {
    const flying = p.at < 1;
    p.canvas.style.visibility = p.at > 0 ? 'visible' : 'hidden';
    p.grip.classList.toggle('is-ready', p.landed);
    if (p.at <= 0) return;
    const left = flying ? Math.pow(1 - p.at, 1.7) : 0;
    let dx = p.x, dy = -p.up;
    if (flying) {
      const from = p.side > 0 ? wide - p.homeX + p.box * 1.5 : -p.homeX - p.box * 1.5;
      // in from the side, once around, down onto the shelf
      const round = clamp((left - 0.06) / 0.5, 0, 1) * FULL, loop = Math.min(80, wide * 0.1);
      dx = from * left + p.side * loop * Math.sin(round);
      dy = -0.16 * high * Math.sin(Math.PI * Math.min(1, left * 1.4)) - loop * (1 - Math.cos(round));
    }
    const m = p.object.move;
    p.object.tilt = p.tilt + 1.6 * left;
    p.object.turn = p.turn + p.side * 7 * left;
    const pose = (p.object.tilt + (m ? m.tilt : 0)).toFixed(3) + ' ' + (p.object.turn + (m ? m.turn : 0)).toFixed(3) + (m ? m.near.toFixed(0) : '');
    if (pose !== p.drawn) {
      p.drawn = pose;
      const home = [ctx, scale, offX, offY, eyeX, eyeY];
      ctx = p.canvas.getContext('2d');
      ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
      scale = p.big * pixel * 800 / LENS;
      offX = offY = p.canvas.width / 2;
      eyeX = eyeY = 0;
      drawObject(p.object, 800);
      ctx = home[0]; scale = home[1]; offX = home[2]; offY = home[3]; eyeX = home[4]; eyeY = home[5];
    }
    const x = p.homeX + dx, y = p.homeY + dy;
    p.canvas.style.transform = 'translate(' + (x - p.box / 2).toFixed(1) + 'px,' + (y - p.box / 2).toFixed(1) + 'px) scale(' + (1 + 1.5 * left).toFixed(3) + ')';
    if (p.landed) p.grip.style.transform = 'translate(' + (x - p.gripWide / 2).toFixed(1) + 'px,' + (y - p.gripHigh / 2).toFixed(1) + 'px)';
  }

  function wakeShelves() {
    if (!shelfFrame && !calm.matches) shelfFrame = requestAnimationFrame(stepShelves);
  }

  // Now and then one of them moves by itself, a few times after the last scroll or touch
  function fidget() {
    setTimeout(fidget, 2600 + Math.random() * 2600);
    if (document.hidden || calm.matches || idleHops > 5) return;
    const there = shelved.filter(function (p) { return p.landed && !p.held && !p.up && !p.x && visible(p); });
    if (!there.length) return;
    idleHops++;
    const p = there[Math.floor(Math.random() * there.length)], way = Math.random() < 0.5 ? -1 : 1;
    if (Math.random() < 0.5) jump(p, 300, way * 8.5);      // a jump, once around
    else { moveOf(p.object).vturn = way * 3; jump(p, 130, 0); }   // a look aside
  }

  function listenTo(p) {
    const grip = p.grip;
    let from = null, was = null, firm = false, timer = 0;
    grip.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button) return;
      from = was = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      p.held = true;
      p.homing = false;
      p.vx = p.vup = 0;
      const m = moveOf(p.object);
      m.vturn = m.vtilt = 0;
      idleHops = 0;
      firm = e.pointerType === 'mouse';
      // held for a moment, a finger can also take it up and down
      if (!firm) timer = setTimeout(function () { firm = p.held; if (firm) { p.up += 8; wakeShelves(); } }, 160);
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('touchmove', function (e) { if (firm && e.cancelable) e.preventDefault(); }, { passive: false });
    grip.addEventListener('contextmenu', function (e) { if (p.held) e.preventDefault(); });
    grip.addEventListener('pointermove', function (e) {
      if (!p.held || !was) return;
      const dx = e.clientX - was.x, dy = e.clientY - was.y, s = Math.max(8, e.timeStamp - was.time) / 1000;
      const m = moveOf(p.object), roll = 1 / (90 * p.big);
      was = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      p.x += dx;
      p.up -= dy;
      p.vx = clamp(p.vx * 0.4 + dx / s * 0.6, -THROW, THROW);
      p.vup = clamp(p.vup * 0.4 - dy / s * 0.6, -THROW, THROW);
      m.turn += dx * roll;
      m.tilt += dy * roll;
      m.vturn = clamp(p.vx * roll, -13, 13);
      m.vtilt = clamp(-p.vup * roll, -13, 13);
      wakeShelves();
    });
    const letGo = function (e) {
      if (!p.held) return;
      clearTimeout(timer);
      p.held = firm = false;
      const still = Math.hypot(was.x - from.x, was.y - from.y) < 8;
      if (e.type === 'pointercancel') p.vx = p.vup = 0;                 // the page took over to scroll
      else if (still) {
        if (e.timeStamp - from.time < 400) poke(p, e);
        else p.vup = 0;
      } else if (e.timeStamp - was.time > 90) p.vx = p.vup = 0;         // held still, then let go
      if (!p.up && !p.vup && p.x) p.wait = 0.2;
      wakeShelves();
    };
    grip.addEventListener('pointerup', letGo);
    grip.addEventListener('pointercancel', letGo);
  }

  // A tap: a high jump away from the finger, and the others nearby hop along
  function poke(p, e) {
    const x = page.getBoundingClientRect().left + p.homeX + p.x, away = clamp((x - e.clientX) / (p.half * p.big), -1, 1) || 0.2;
    p.vx = away * 130;
    jump(p, 620, (away < 0 ? -1 : 1) * 12);
    moveOf(p.object).vnear += 200;
    shelved.forEach(function (o) {
      const far = Math.hypot(o.homeX - p.homeX, o.homeY - p.homeY);
      if (o !== p && far < 520) setTimeout(function () { jump(o, 230, away < 0 ? -6.6 : 6.6); }, 60 + far * 0.7);
    });
  }

  function resize() {
    canvas.width = Math.round(holder.clientWidth * pixel);
    canvas.height = Math.round(holder.clientHeight * pixel);
    ctx.lineJoin = 'round';
    // same place and crop as the still: background-size cover, or larger on phones
    const zoom = parseFloat(getComputedStyle(still).getPropertyValue('--hero-zoom')) || 1;
    scale = Math.max(still.offsetWidth / FRAME_W, still.offsetHeight / FRAME_H) * zoom * pixel;
    offX = (still.offsetLeft + still.offsetWidth / 2) * pixel + (CENTRE_X - FRAME_W / 2) * scale;
    offY = (still.offsetTop + still.offsetHeight / 2) * pixel + (CENTRE_Y - FRAME_H / 2) * scale;
    cutVeil();
  }

  /* ----------------------------------------------------------
     MOVEMENT
  ---------------------------------------------------------- */

  let mouseX = 0, mouseY = 0, swipe = 0, swipeSpeed = 0;
  let openingTime = -300, last = 0, frame = 0, onScreen = false, touched = false;

  function step(now) {
    frame = 0;
    const dt = Math.min(50, now - last || 16);
    last = now;
    openingTime = Math.min(OPENING_TIME, openingTime + dt);
    if (swipeSpeed) {
      swipe += swipeSpeed * dt;
      swipeSpeed *= Math.exp(-dt / 600);
      if (Math.abs(swipeSpeed) < 0.01) swipeSpeed = 0;
    }
    const o = Math.max(0, openingTime) / OPENING_TIME;
    // shows once that they can be touched
    if (!touched && openingTime > OPENING_TIME * 0.6 && onScreen) {
      touched = true;
      const o = CAST.filter(function (c) { return c.loop && c.seen && c.atX > c.seen && c.atX < canvas.width - c.seen && c.atY > c.seen && c.atY < canvas.height - c.seen; })
        .sort(function (a, b) { return b.zoom - a.zoom; })[0];
      if (o) kick(o, o.atX - 1, o.atY);
    }
    // starts gently, then a long glide to rest
    const opening = (1 - Math.pow(1 - o, 2.4)) * Math.min(1, o * 12);
    const scrolled = Math.min(1, Math.max(0, window.scrollY / hero.offsetHeight));
    const aim = opening * OPENING + scrolled * SCROLL_TRIP + swipe;
    const k = 1 - Math.exp(-dt / 170);
    travel += (aim - travel) * k;
    eyeX += (mouseX * SHIFT - eyeX) * k * 0.5;
    eyeY += (mouseY * SHIFT - eyeY) * k * 0.5;
    const playing = play(dt / 1000);
    if (onScreen) render();
    if (!onScreen) return;
    const rest = openingTime === OPENING_TIME && !swipeSpeed && Math.abs(aim - travel) < 0.3 &&
      Math.abs(mouseX * SHIFT - eyeX) + Math.abs(mouseY * SHIFT - eyeY) < 0.2;
    if (!rest || playing) wake();
  }

  function wake() {
    if (!frame && onScreen && !calm.matches) frame = requestAnimationFrame(step);
  }

  function start() {
    pixel = Math.min(window.devicePixelRatio || 1, 2);
    layer.className = 'objects street-view';
    layer.setAttribute('aria-hidden', 'true');
    page.appendChild(layer);
    readTones();
    startShelves();
    if (hero && holder && still) startHero();

    new MutationObserver(function () {
      readTones();
      if (canvas.isConnected) render();
      shelved.forEach(function (p) { p.drawn = ''; });
      wakeShelves();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  function startHero() {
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

    window.addEventListener('scroll', wake, { passive: true });

    let down = null, before = null;       // the press, and the last position of the pointer
    hero.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button) return;
      const p = spotOf(e);
      down = before = { x: p[0], y: p[1], time: e.timeStamp };
      swipeSpeed = 0;
      held = objectAt(e);
      if (!held) return;
      touched = true;
      const m = moveOf(held);
      m.vx = m.vy = m.vturn = m.vtilt = 0;
      hero.classList.add('is-holding');
      if (e.pointerType === 'mouse') hero.setPointerCapture(e.pointerId);
      wake();
    });
    // dragging an object with the mouse must not select the text
    hero.addEventListener('mousedown', function (e) { if (held) e.preventDefault(); });
    hero.addEventListener('pointermove', function (e) {
      if (!e.isPrimary) return;
      const mouse = e.pointerType === 'mouse', p = spotOf(e);
      const now = { x: p[0], y: p[1], time: e.timeStamp }, was = before || now;
      const dx = now.x - was.x, dy = now.y - was.y;
      before = now;
      if (mouse) {
        const r = hero.getBoundingClientRect();
        mouseX = clamp(2 * (e.clientX - r.left) / r.width - 1, -1, 1);
        mouseY = clamp(1 - 2 * (e.clientY - r.top) / r.height, -1, 1);
        if (!held) hero.classList.toggle('is-over-object', !!objectAt(e));
      }
      if (held && held.move && held.seen) drag(dx, dy, now.time - was.time);
      else {
        brush(now.x, now.y, dx, dy);
        if (!mouse && down) {
          const moved = -dx / pixel * SWIPE_TRIP;   // swipe left to fly on, right to fly back
          swipe += moved;
          swipeSpeed = moved / Math.max(8, now.time - was.time);
        }
      }
      wake();
    });
    hero.addEventListener('pointerleave', function (e) {
      mouseX = mouseY = 0;
      if (!held) before = null;
      hero.classList.remove('is-over-object');
      wake();
    });
    const release = function (e) {
      if (held && held.move && down) {
        const m = held.move, still = Math.hypot(before.x - down.x, before.y - down.y) < 8 * pixel;
        if (e.type === 'pointercancel') m.vx = m.vy = 0;            // the page took over to scroll
        else if (still) { if (e.timeStamp - down.time < 400) kick(held, down.x, down.y); }
        else if (e.timeStamp - before.time > 90) m.vx = m.vy = m.vturn = m.vtilt = 0;   // held still, then let go
        else m.thrown = true;
      }
      held = down = null;
      if (e.pointerType !== 'mouse') before = null;
      hero.classList.remove('is-holding');
      wake();
    };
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
