/* ============================================================
   HERO-3D.JS — objects flying past at the top of the home page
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
   Further down, three of the objects come back and land on the
   picture of the project they belong to (LANDINGS).
   Visitors with reduced motion or data saving keep the still.
   After changing the scene, make new stills (see HOUSE_STYLE.md).
============================================================ */

(function () {
  'use strict';

  const hero = document.querySelector('.hero');
  const holder = document.querySelector('.hero__drawing');
  const still = document.querySelector('.hero__still');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || !holder || !still || calm.matches) return;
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
    const css = getComputedStyle(holder);
    const v = function (name) { return rgb(css.getPropertyValue(name).trim()); };
    const red = v('--color-accent-red'), pale = rgb('#FFD9D2');
    paper = v('--color-bg');
    tones = {
      light: { lit: v('--sv-n-r'), mid: v('--sv-n-w'), dim: v('--sv-n-s'), soft: v('--sv-n-g'), edge: v('--sv-edge'), line: 1, red: red, pale: pale },
      dark: { lit: v('--sv-s-r'), mid: v('--sv-s-w'), dim: v('--sv-s-s'), soft: v('--sv-s-g'), edge: v('--sv-str-edge'), line: 1, red: red, pale: pale },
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
     LANDINGS
     An object flies in from beside the screen and settles on the
     top edge of a project picture. The scroll position drives it.
     Each has a small canvas of its own that lies in the page, so
     once it has landed it scrolls along like any picture.
  ---------------------------------------------------------- */

  // project page, object, tone, height of its foot, then where it comes from (-1 left, 1 right) and how it stands
  const LANDINGS = [
    ['aida.html', 'bubble', 'red', -36, 1, 0.16, -0.42],
    ['move.html', 'container', 'red', -33, -1, 0.3, 0.55],
    ['dormer-risk.html', 'house', 'own', -46, 1, 0.3, -0.7]
  ].map(function (l) {
    const card = document.querySelector('.work .project-card[href="' + l[0] + '"] .project-card__img-wrap');
    return card && { card: card, object: { parts: make[l[1]](l[2]), angle: 0, radius: 0, spin: 0 }, foot: l[3], side: l[4], tilt: l[5], turn: l[6], at: 0, drawn: -1, up: 0, vup: 0, landed: false };
  }).filter(Boolean);
  const work = document.querySelector('.work');
  const LAND_BOX = 300;      // css pixels of the square canvas around a landing object

  function landingSpots() {
    LANDINGS.forEach(function (l) {
      // offsets, not rectangles: the cards slide while they fade in
      let x = 0, y = 0;
      for (let el = l.card; el && el !== work; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
      l.big = clamp(l.card.offsetWidth / 760, 0.42, 0.62);
      l.x = x + l.card.offsetWidth - 92 * l.big - 14;
      l.y = y;
      l.canvas.width = l.canvas.height = LAND_BOX * pixel;
      l.canvas.getContext('2d').lineJoin = 'round';
      l.drawn = -1;
    });
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // Returns true while one of them is still on its way
  function land(k, s) {
    const base = work.getBoundingClientRect(), high = window.innerHeight, wide = window.innerWidth;
    let busy = false;
    LANDINGS.forEach(function (l) {
      const spot = base.top + l.y;                       // of the picture's top edge on the screen
      const aim = clamp((1.12 * high - spot) / (0.62 * high), 0, 1);
      l.at += (aim - l.at) * k;
      if (Math.abs(aim - l.at) < 0.001) l.at = aim; else busy = true;
      // touches down with a few small bounces
      if (!l.landed && l.at > 0.97) { l.landed = true; hop(l, 230, 0); }
      if (l.at < 0.9) l.landed = false;
      const hops = l.up > 0 || l.vup > 0, turns = !!l.object.move;
      if (hops) {
        l.vup -= 1500 * s;
        l.up += l.vup * s;
        if (l.up <= 0) { l.up = 0; l.vup = l.vup < -90 ? l.vup * -0.5 : 0; }
      }
      if (turns) float(l.object, s);
      if (hops || turns) busy = true;
      if (l.at === l.drawn && !hops && !turns) return;
      l.drawn = l.at;
      l.canvas.style.visibility = l.at > 0 ? 'visible' : 'hidden';
      if (l.at <= 0) return;

      const t = 1 - Math.pow(1 - l.at, 2.2), left = 1 - t;
      const zoom = l.big * (1 + 0.75 * left);
      const from = l.side > 0 ? wide - base.left - l.x + 130 : -(l.x + base.left) - 130;
      const dx = from * left, dy = -(0.34 * high) * Math.sin(Math.PI * Math.min(1, left * 1.05)) * 0.55 + 0.1 * high * left;

      const home = [ctx, scale, offX, offY, eyeX, eyeY];
      ctx = l.canvas.getContext('2d');
      ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
      const z = 800;
      scale = zoom * pixel * z / LENS;
      offX = offY = LAND_BOX / 2 * pixel;
      eyeX = eyeY = 0;
      l.object.size = 1;
      l.object.depth = z;
      l.object.tilt = l.tilt + 0.5 * left;
      l.object.turn = l.turn + l.side * 4.2 * left;
      drawObject(l.object, z);
      ctx = home[0]; scale = home[1]; offX = home[2]; offY = home[3]; eyeX = home[4]; eyeY = home[5];

      // stands with its foot just over the edge
      const rise = l.foot * l.big * Math.cos(l.tilt) - 9 * l.big;
      l.canvas.style.transform = 'translate(' + (l.x - LAND_BOX / 2 + dx).toFixed(1) + 'px,' + (l.y - LAND_BOX / 2 + rise + dy - l.up).toFixed(1) + 'px)';
    });
    return busy;
  }

  function hop(l, speed, spin) {
    l.vup = Math.min(620, Math.max(0, l.vup) + speed);
    if (spin) moveOf(l.object).vturn += spin;
  }

  // The landed object at this point of the screen
  function landedAt(e) {
    const base = work.getBoundingClientRect();
    return LANDINGS.find(function (l) {
      const middle = base.top + l.y + (l.foot - 9) * l.big - l.up;
      return l.landed && Math.abs(e.clientX - base.left - l.x) < 86 * l.big && Math.abs(e.clientY - middle) < 62 * l.big;
    });
  }

  function resize() {
    pixel = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(holder.clientWidth * pixel);
    canvas.height = Math.round(holder.clientHeight * pixel);
    ctx.lineJoin = 'round';
    // same place and crop as the still: background-size cover, or larger on phones
    const zoom = parseFloat(getComputedStyle(still).getPropertyValue('--hero-zoom')) || 1;
    scale = Math.max(still.offsetWidth / FRAME_W, still.offsetHeight / FRAME_H) * zoom * pixel;
    offX = (still.offsetLeft + still.offsetWidth / 2) * pixel + (CENTRE_X - FRAME_W / 2) * scale;
    offY = (still.offsetTop + still.offsetHeight / 2) * pixel + (CENTRE_Y - FRAME_H / 2) * scale;
    cutVeil();
    if (work) landingSpots();
  }

  /* ----------------------------------------------------------
     MOVEMENT
  ---------------------------------------------------------- */

  let mouseX = 0, mouseY = 0, swipe = 0, swipeSpeed = 0;
  let openingTime = -300, last = 0, frame = 0, onScreen = false, nearWork = false, touched = false;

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
    const landing = work && land(k, dt / 1000);
    if (!onScreen) { if (landing) wake(); return; }
    const rest = openingTime === OPENING_TIME && !swipeSpeed && Math.abs(aim - travel) < 0.3 &&
      Math.abs(mouseX * SHIFT - eyeX) + Math.abs(mouseY * SHIFT - eyeY) < 0.2;
    if (!rest || landing || playing) wake();
  }

  function wake() {
    if (!frame && (onScreen || nearWork) && !calm.matches) frame = requestAnimationFrame(step);
  }

  function start() {
    if (work) LANDINGS.forEach(function (l) {
      l.canvas = document.createElement('canvas');
      l.canvas.className = 'work__object';
      l.canvas.setAttribute('aria-hidden', 'true');
      work.appendChild(l.canvas);
    });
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
    if (work) new IntersectionObserver(function (entries) {
      nearWork = entries[entries.length - 1].isIntersecting;
      wake();
    }, { rootMargin: '40% 0px' }).observe(work);

    new ResizeObserver(function () { resize(); render(); }).observe(holder);

    new MutationObserver(function () { readTones(); render(); LANDINGS.forEach(function (l) { l.drawn = -1; }); wake(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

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

    if (work) {
      // a tap on a landed object makes it jump; anywhere else on the project still opens it
      work.addEventListener('click', function (e) {
        const l = e.detail && landedAt(e);
        if (!l) return;
        e.preventDefault();
        hop(l, 460, l.side * -10.5);
        wake();
      });
      let over = null;
      work.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        const l = landedAt(e) || null;
        if (l && l !== over && !l.up) { hop(l, 190, 0); wake(); }
        over = l;
      });
    }

    calm.addEventListener('change', function () {
      holder.classList.toggle('is-3d', !calm.matches);
      LANDINGS.forEach(function (l) { l.canvas.hidden = calm.matches; });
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
