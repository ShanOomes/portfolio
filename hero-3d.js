/* ============================================================
   HERO-3D.JS — the flight through the glass bubbles on the home page
   Plain WebGL 2, no dependencies.

   A sculpture of glossy tubes and balls holds three glass bubbles,
   each with the drawing of a project inside. Scrolling flies the
   camera along it: up to a bubble, past it, on to the next. The
   last bubble grows until it fills the screen, and the page goes
   on from there.

   The still in assets/hero-*.webp shows first and is all that
   visitors get with reduced motion, data saving or no WebGL 2.
   The script in the head of index.html decides that before the
   first paint and sets the class "tour" on <html>.
   After changing the scene, make new stills (see HOUSE_STYLE.md).
============================================================ */

(function () {
  'use strict';

  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const stage = document.querySelector('.hero__stage');
  const holder = document.querySelector('.hero__drawing');
  const still = document.querySelector('.hero__still');
  const stops = Array.from(document.querySelectorAll('.hero__stop'));
  if (!root.classList.contains('tour') || !stage || !holder || !still) return;

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: true, premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: !window.testHero, preserveDrawingBuffer: !!window.testHero
  });

  // Without a graphics chip the flight would stutter, so those visitors keep the still.
  // window.testHero lets the stills script and automated tests run it anyway.
  function drawnInSoftware() {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return /swiftshader|llvmpipe|software|basic render/i.test(name);
  }
  if (!gl || (!window.testHero && drawnInSoftware())) { root.classList.remove('tour'); return; }

  /* ----------------------------------------------------------
     SMALL VECTOR HELPERS
  ---------------------------------------------------------- */

  const add = function (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; };
  const sub = function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
  const mul = function (a, k) { return [a[0] * k, a[1] * k, a[2] * k]; };
  const dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  const cross = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
  const size = function (a) { return Math.hypot(a[0], a[1], a[2]); };
  const unit = function (a) { return mul(a, 1 / (size(a) || 1)); };
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const lerp3 = function (a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  const clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  const smooth = function (a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ----------------------------------------------------------
     THE ROUTE
     Position s runs from 0 (the whole sculpture) past the
     bubbles 1, 2 and 3 to 4 (inside the last bubble).
  ---------------------------------------------------------- */

  const BUBBLES = [
    { at: [0.95, 0.62, 0], r: 0.62 },
    { at: [-1.3, -0.5, -2.3], r: 0.62 },
    { at: [1.25, -0.95, -4.7], r: 0.62 },
    { at: [0, 0.45, -7.7], r: 0.85 }
  ];
  const VIEW = 2.5;    // distance to a bubble when stopping at it

  const EYES = [[0.05, 0.35, 8.4], [0.7, 0.72, VIEW], [-1.05, -0.36, -2.3 + VIEW], [1.0, -0.8, -4.7 + VIEW], [0, 0.45, 0]];
  const AIMS = [[-0.25, -0.1, -1.6], BUBBLES[0].at, BUBBLES[1].at, BUBBLES[2].at, BUBBLES[3].at];

  // How far along the scroll (0 to 1) each position is reached, with slow stretches at the bubbles
  const PACE = [[0, 0], [0.24, 0.93], [0.34, 1.07], [0.47, 1.94], [0.56, 2.06], [0.69, 2.94], [0.78, 3.06], [0.9, 3.66], [0.98, 4], [1, 4]];

  function pace(u) {
    let i = 0;
    while (i < PACE.length - 2 && u > PACE[i + 1][0]) i++;
    const slope = function (k) {      // keeps the curve from overshooting
      if (k <= 0 || k >= PACE.length - 1) return k <= 0 ? 1.5 : 0;
      const a = (PACE[k][1] - PACE[k - 1][1]) / (PACE[k][0] - PACE[k - 1][0]);
      const b = (PACE[k + 1][1] - PACE[k][1]) / (PACE[k + 1][0] - PACE[k][0]);
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    };
    const p = PACE[i], q = PACE[i + 1], h = q[0] - p[0], t = clamp((u - p[0]) / h, 0, 1);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[1] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * q[1] + (t3 - t2) * h * slope(i + 1);
  }

  function along(points, s) {
    const i = Math.min(points.length - 2, Math.floor(s)), t = s - i;
    const p = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    return [0, 1, 2].map(function (k) {
      const m1 = (p[2][k] - p[0][k]) * 0.35, m2 = (p[3][k] - p[1][k]) * 0.35;
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p[1][k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p[2][k] + (t3 - t2) * m2;
    });
  }

  /* ----------------------------------------------------------
     THE SCULPTURE: tubes and balls in one mesh
  ---------------------------------------------------------- */

  // Places that must stay open: around the camera's route, and between the camera and each bubble
  const CLEAR = [];
  EYES[4] = [0, 0.45, -6.4];
  for (let i = 0; i <= 80; i++) if (i > 6) CLEAR.push([along(EYES, i / 20), 0.6]);
  for (let b = 0; b < 4; b++) for (let i = 0; i <= 10; i++) {
    CLEAR.push([lerp3(EYES[b + 1], BUBBLES[b].at, i / 13), 0.46 + 0.38 * i / 10]);
  }

  function keepClear(p) {
    let x = p[0], y = p[1];
    const z = p[2];
    for (let n = 0; n < 2; n++) for (let i = 0; i < CLEAR.length; i++) {
      const c = CLEAR[i][0], r = CLEAR[i][1];
      const dz = (z - c[2]) * 0.8;
      if (dz > r || dz < -r) continue;
      const dx = x - c[0], dy = y - c[1], flat = dx * dx + dy * dy, far = flat + dz * dz;
      if (far >= r * r) continue;
      const push = ((r - Math.sqrt(far)) * 0.6 + 0.01) / (Math.sqrt(flat) || 1);
      x += dx * push;
      y += dy * push;
    }
    return [x, y, z];
  }

  const mesh = { data: [], index: [], count: 0 };

  function vertex(p, n, red) {
    mesh.data.push(p[0], p[1], p[2], n[0], n[1], n[2], red);
    return mesh.count++;
  }

  function tube(path, radius, red) {
    const RING = 20;
    let up = [0.3, 1, 0.2], before = -1;
    path.forEach(function (p, i) {
      const dir = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
      up = unit(sub(up, mul(dir, dot(up, dir))));
      const side = cross(dir, up);
      const first = mesh.count;
      for (let k = 0; k <= RING; k++) {
        const a = k / RING * Math.PI * 2;
        const n = add(mul(up, Math.cos(a)), mul(side, Math.sin(a)));
        vertex(add(p, mul(n, radius)), n, red);
      }
      if (before >= 0) for (let k = 0; k < RING; k++) {
        const a = before + k, b = first + k;
        mesh.index.push(a, a + 1, b, b, a + 1, b + 1);
      }
      before = first;
    });
  }

  function ball(at, r, red, rows) {
    const first = mesh.count, cols = rows * 2;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const a = i / rows * Math.PI, b = j / cols * Math.PI * 2;
      const n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      vertex(add(at, mul(n, r)), n, red);
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = first + i * (cols + 1) + j, b = a + cols + 1;
      mesh.index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  // A tube from one place to another that loops around on the way
  function wander(from, to, loops, reach, phase, radius, red) {
    const dir = unit(sub(to, from)), e1 = unit(cross(dir, [0.2, 1, 0.3])), e2 = cross(dir, e1);
    let path = [];
    for (let i = 0; i <= 200; i++) {
      const t = i / 200, a = phase + t * loops * Math.PI * 2;
      const swell = Math.pow(Math.sin(Math.PI * t), 0.8) * reach * (0.75 + 0.25 * Math.sin(a * 0.37 + phase));
      let p = lerp3(from, to, t);
      p = add(p, mul(e1, Math.cos(a) * swell));
      p = add(p, mul(e2, Math.sin(a) * swell));
      p = add(p, mul(dir, Math.sin(a * 1.3) * swell * 0.35));
      path.push(p);
    }
    for (let n = 0; n < 60; n++) {    // push it out of the way bit by bit, and smooth out the bends that gives
      if (n < 45 && n % 3 === 0) path = path.map(function (p, i) { return i > 8 && i < path.length - 9 ? keepClear(p) : p; });
      path = path.map(function (p, i) {
        return i && i < path.length - 1 ? add(mul(p, 0.5), mul(add(path[i - 1], path[i + 1]), 0.25)) : p;
      });
    }
    // twice the points, on a curve through the ones there are, so close-ups stay round
    const fine = [];
    path.forEach(function (p, i) {
      fine.push(p);
      if (i === path.length - 1) return;
      const a = path[Math.max(0, i - 1)], q = path[i + 1], b = path[Math.min(path.length - 1, i + 2)];
      fine.push(sub(mul(add(p, q), 0.5625), mul(add(a, b), 0.0625)));
    });
    tube(fine, radius, red);
    return path;
  }

  function buildSculpture() {
    const b = BUBBLES.map(function (q) { return q.at; });
    const behind = function (i, x, y) { return add(b[i], [x, y, -0.45]); };
    const paths = [
      wander(behind(0, 0, -0.2), behind(1, 0.1, 0.2), 2.2, 1.15, 0.4, 0.085, 0),
      wander(behind(1, 0, 0), behind(2, -0.1, 0.2), 2.4, 1.2, 2.2, 0.085, 0),
      wander(behind(2, 0, 0.1), behind(3, 0.2, 0), 1.8, 1.25, 4.1, 0.09, 0),
      wander(behind(0, -0.2, 0.1), [-2.5, 1.4, -0.9], 2.6, 0.95, 1.2, 0.07, 0),
      wander([-2.5, 1.4, -0.9], behind(1, -0.2, -0.1), 1.6, 0.8, 5.2, 0.07, 0),
      wander(behind(0, 0.2, 0), [2.3, -1.5, -1.5], 1.7, 0.85, 3.4, 0.075, 1),
      wander([2.3, -1.5, -1.5], [-0.6, -2.1, -2.9], 2.3, 0.7, 0.9, 0.07, 0),
      wander([-0.6, -2.1, -2.9], behind(2, 0, -0.2), 1.5, 0.75, 2.7, 0.07, 0),
      wander([1.7, 1.9, -2.6], behind(3, 0.1, 0.3), 2.7, 1.05, 1.9, 0.08, 0),
      wander([-2.3, -1.4, -4.8], behind(3, -0.3, 0), 1.9, 0.9, 0.3, 0.08, 1)
    ];
    // balls threaded on the tubes, and at the loose ends
    [[0, 0.3, 0.2, 0], [0, 0.66, 0.15, 1], [1, 0.36, 0.23, 0], [1, 0.72, 0.16, 0], [2, 0.3, 0.2, 1], [2, 0.62, 0.26, 0],
      [3, 0.42, 0.17, 0], [3, 1, 0.34, 0], [4, 0.5, 0.14, 1], [5, 0.5, 0.16, 0], [5, 1, 0.36, 0], [6, 0.45, 0.2, 0],
      [6, 1, 0.3, 1], [7, 0.5, 0.15, 0], [8, 0, 0.36, 0], [8, 0.45, 0.2, 0], [9, 0, 0.32, 0], [9, 0.5, 0.18, 0]
    ].forEach(function (q) {
      ball(paths[q[0]][Math.round(q[1] * 200)], q[2], q[3], 20);
    });
    // loose drops
    for (let i = 0; i < 26; i++) {
      const p = [((i * 0.618) % 1 - 0.5) * 6.4, ((i * 0.755 + 0.3) % 1 - 0.5) * 5, 1.2 - (i * 0.57 % 1) * 9];
      ball(keepClear(p), 0.035 + (i * 0.37 % 1) * 0.06, i % 6 === 2 ? 1 : 0, 10);
    }
  }

  /* ----------------------------------------------------------
     SHADERS
  ---------------------------------------------------------- */

  const VERTEX = `#version 300 es
    layout(location=0) in vec3 aAt; layout(location=1) in vec3 aNormal; layout(location=2) in float aRed;
    uniform mat4 uCamera; uniform vec3 uPlace; uniform float uSize;
    out vec3 vAt; out vec3 vNormal; out float vRed;
    void main() {
      vAt = aAt * uSize + uPlace; vNormal = aNormal; vRed = aRed;
      gl_Position = uCamera * vec4(vAt, 1.0);
    }`;

  // The room that the glossy surfaces reflect: a few bright windows and lamps
  const ROOM = `#version 300 es
    precision highp float;
    in vec3 vAt; in vec3 vNormal; in float vRed;
    uniform vec3 uEye, uPaper; uniform float uDark;
    out vec4 colour;
    float lamp(vec3 d, vec3 c, vec2 s, float soft) {
      c = normalize(c); float t = dot(d, c); if (t <= 0.02) return 0.0;
      vec3 u = normalize(cross(vec3(0.0, 1.0, 0.1), c)), w = cross(c, u), p = d / t - c;
      vec2 q = abs(vec2(dot(p, u), dot(p, w))) - s;
      return smoothstep(soft, -soft, max(q.x, q.y));
    }
    float room(vec3 d) {
      float l = 0.03 + 0.17 * smoothstep(-0.3, 1.0, d.y) + 0.10 * smoothstep(0.1, -0.9, d.y);
      l += 1.0 * lamp(d, vec3(-0.6, 0.9, 0.7), vec2(0.34, 0.24), 0.05);
      l += 0.9 * lamp(d, vec3(1.0, 0.35, 0.5), vec2(0.09, 0.7), 0.06);
      l += 0.5 * lamp(d, vec3(-1.0, -0.1, 0.25), vec2(0.06, 0.6), 0.1);
      l += 0.6 * lamp(d, vec3(0.2, 0.6, -1.0), vec2(0.8, 0.1), 0.12);
      l += 0.4 * lamp(d, vec3(0.1, -1.0, 0.5), vec2(0.5, 0.08), 0.2);
      return l;
    }
    float haze() { return 0.62 * smoothstep(5.0, 17.0, distance(vAt, uEye)); }
  `;

  const GLOSS = ROOM + `
    void main() {
      vec3 n = normalize(vNormal), v = normalize(uEye - vAt);
      float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      float l = room(reflect(-v, n));
      vec3 metal = vec3(l * (0.85 + 0.6 * uDark) + 0.16 * uDark) + mix(vec3(0.30), vec3(0.5), uDark) * edge;
      float lit = 0.55 + 0.45 * dot(n, normalize(vec3(-0.4, 0.8, 0.5)));
      vec3 red = vec3(1.0, 0.075, 0.0) * (0.28 + 0.72 * lit) + vec3(0.62) * smoothstep(0.25, 1.1, l) + 0.18 * edge;
      vec3 c = mix(metal, red, vRed);
      colour = vec4(mix(min(c, 1.0), uPaper, haze()), 1.0);
    }`;

  const GLASS = ROOM + `
    uniform sampler2D uPicture; uniform float uShown, uSwallow; uniform vec3 uPlace; uniform float uSize;
    uniform vec4 uDisc;     // the last bubble on screen: centre and radius in pixels, and its radius at the end
    uniform vec2 uScreen;
    void main() {
      vec3 n = normalize(vNormal), v = normalize(uEye - vAt);
      vec3 to = uPlace - uEye; float far = length(to); to /= far;
      vec3 side = normalize(cross(to, vec3(0.0, 1.0, 0.0))), up = cross(side, to);
      vec2 p = vec2(dot(n, side), dot(n, up)) / sqrt(max(0.05, 1.0 - uSize * uSize / (far * far)));
      float r = min(1.0, length(p));
      vec3 inside;
      if (uDisc.z > 0.0) {
        // the way through: what is inside bends like in a lens and straightens out as it fills the screen
        vec2 q = (gl_FragCoord.xy - uDisc.xy) / uDisc.z;
        float k = length(q), calm = 1.0 - uSwallow;
        q *= 1.0 + calm * (0.55 * pow(k, 4.0) - 0.18);
        q += calm * 0.035 * vec2(sin(q.y * 19.0 + k * 9.0), sin(q.x * 15.0 - k * 7.0)) * smoothstep(0.0, 0.8, k);
        vec2 at = 0.5 + q * uDisc.w / uScreen;
        inside = texture(uPicture, vec2(at.x, 1.0 - at.y)).rgb;
      } else {
        // the picture hangs in the ball, larger in the middle and bent at the rim
        vec2 at = p * (0.70 + 0.30 * r * r * r);
        inside = texture(uPicture, vec2(0.5 + at.x * 0.40, 0.5 - at.y * 0.533)).rgb;
      }
      inside = mix(vec3(0.05), inside, uShown);
      float edge = 1.0 - max(dot(n, v), 0.0);
      float open = 1.0 - uSwallow;
      vec3 c = inside * mix(1.0, 0.16, open * smoothstep(0.62, 1.0, edge));
      float l = room(reflect(-v, n));
      c += open * vec3(smoothstep(0.2, 1.1, l) * (0.35 + 0.6 * edge));
      c = mix(c, vec3(0.75), open * 0.55 * smoothstep(0.86, 1.0, edge));
      colour = vec4(mix(min(c, 1.0), uPaper, uDisc.z > 0.0 ? 0.0 : haze()), 1.0);
    }`;

  function program(fragment) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]].forEach(function (s) {
      const sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    });
    gl.linkProgram(p);
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      at[name] = gl.getUniformLocation(p, name);
    }
    return { id: p, at: at };
  }

  function upload(data, index) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [1, 24]].forEach(function (a, i) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 28, a[1]);
    });
    return { vao: vao, count: index.length };
  }

  /* ----------------------------------------------------------
     PICTURES IN THE BUBBLES
  ---------------------------------------------------------- */

  const pictures = [0, 1, 2, 3].map(function () { return { id: null, shown: 0, ready: false }; });

  function setPicture(i, source) {
    const p = pictures[i];
    if (!p.id) p.id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.id);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    p.ready = true;
  }

  function loadPictures() {
    return Promise.all(stops.map(function (a, i) {
      const img = new Image();
      img.src = a.dataset.picture;
      return img.decode().then(function () {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 768;
        c.getContext('2d').drawImage(img, 0, 0, 1024, 768);
        setPicture(i, c);
        wake();
      }).catch(function () { /* the bubble stays dark glass */ });
    }));
  }

  // Inside the last bubble: the opposite of the page colour, loose points and the next title
  function drawInside() {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const x = c.getContext('2d'), w = c.width, h = c.height;
    x.fillStyle = dark ? '#F2F2F2' : '#0B0B0B';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      x.fillStyle = i % 11 === 3 ? '#FF2000' : dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.4)';
      const s = (0.7 + (i * 0.37 % 1) * 1.6) * pixel;
      x.fillRect((0.03 + 0.94 * (i * 0.618034 % 1)) * w, (0.03 + 0.94 * (i * 0.754878 % 1)) * h, s, s);
    }
    const type = clamp(w / pixel * 0.1, 42, 104) * pixel;
    x.fillStyle = dark ? '#000' : '#FFF';
    x.font = '400 ' + type + 'px ' + getComputedStyle(root).getPropertyValue('--font-serif');
    if ('letterSpacing' in x) x.letterSpacing = -0.03 * type + 'px';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(stage.dataset.next, w / 2, h / 2);
    setPicture(3, c);
    pictures[3].shown = 1;
  }

  /* ----------------------------------------------------------
     VIEW
  ---------------------------------------------------------- */

  let W = 1, H = 1, pixel = 1, dark = false, paper = [1, 1, 1];
  let rest = {}, near = {};

  function readTheme() {
    dark = root.getAttribute('data-theme') === 'dark';
    paper = dark ? [15 / 255, 15 / 255, 15 / 255] : [1, 1, 1];
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    pixel = Math.min(window.devicePixelRatio || 1, w < 800 ? 2 : 1.5);
    W = canvas.width = Math.round(w * pixel);
    H = canvas.height = Math.round(h * pixel);
    gl.viewport(0, 0, W, H);
    // at rest the sculpture sits where the still is (1200 x 1000, background-size cover)
    const zoom = parseFloat(getComputedStyle(still).getPropertyValue('--hero-zoom')) || 1;
    const k = Math.max(still.offsetWidth / 1200, still.offsetHeight / 1000) * zoom * pixel;
    rest = { x: (still.offsetLeft + still.offsetWidth / 2) * pixel, y: (still.offsetTop + still.offsetHeight / 2) * pixel, scale: 1330 * k };
    // at a bubble it is centred, a little high on phones to leave room for the caption
    const r = Math.min(W * 0.41, H * 0.3);
    near = { x: W / 2, y: H * (w < 800 ? 0.43 : 0.48), scale: r * VIEW / 0.62 };
    drawInside();
  }

  let s = 0, turn = 0, tip = 0;

  function render() {
    const last = BUBBLES[3], end = smooth(3.15, 4, s);
    const m = smooth(0, 0.9, s);
    const scale = lerp(rest.scale, near.scale, m);
    const cx = lerp(rest.x, near.x, m), cy = lerp(lerp(rest.y, near.y, m), H / 2, end);

    // where the camera has to be for the last bubble to cover every corner
    const cover = Math.hypot(W, H) / 2 * 1.1;
    const stopAt = last.r / Math.sin(Math.atan(cover / scale));
    EYES[4] = add(last.at, [0, 0, stopAt]);

    const aim = along(AIMS, s);
    let eye = sub(along(EYES, s), aim);
    const loose = lerp(1, 0.3, m) * (1 - end);
    const a = turn * loose, b = tip * loose;
    eye = [eye[0] * Math.cos(a) + eye[2] * Math.sin(a), eye[1], eye[2] * Math.cos(a) - eye[0] * Math.sin(a)];
    eye = add(aim, [eye[0], eye[1] + eye[2] * Math.sin(b), eye[2] * Math.cos(b)]);

    const z = unit(sub(eye, aim)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
    const N = 0.06, F = 40, px = 2 * scale / W, py = 2 * scale / H, ox = 1 - 2 * cx / W, oy = 2 * cy / H - 1;
    const row = function (v, k) { return [v[0], v[1], v[2], k]; };
    const vx = row(x, -dot(x, eye)), vy = row(y, -dot(y, eye)), vz = row(z, -dot(z, eye));
    const matrix = new Float32Array(16);
    for (let i = 0; i < 4; i++) {
      matrix[i * 4] = px * vx[i] + ox * vz[i];
      matrix[i * 4 + 1] = py * vy[i] + oy * vz[i];
      matrix[i * 4 + 2] = (F + N) / (N - F) * vz[i] + (i === 3 ? 2 * F * N / (N - F) : 0);
      matrix[i * 4 + 3] = -vz[i];
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [gloss, glass].forEach(function (p) {
      gl.useProgram(p.id);
      gl.uniformMatrix4fv(p.at.uCamera, false, matrix);
      gl.uniform3fv(p.at.uEye, eye);
      gl.uniform3fv(p.at.uPaper, paper);
      gl.uniform1f(p.at.uDark, dark ? 1 : 0);
    });

    gl.bindVertexArray(sphere.vao);
    BUBBLES.forEach(function (q, i) {
      gl.uniform3fv(glass.at.uPlace, q.at);
      gl.uniform1f(glass.at.uSize, q.r);
      gl.uniform1f(glass.at.uShown, pictures[i].shown);
      gl.uniform2f(glass.at.uScreen, W, H);
      if (i === 3) {
        const to = sub(q.at, eye), depth = -dot(to, z), d = size(to);
        const mid = [cx + dot(to, x) / depth * scale, H - cy + dot(to, y) / depth * scale];
        const radius = Math.tan(Math.asin(Math.min(0.999, q.r / d))) * scale;
        gl.uniform4f(glass.at.uDisc, mid[0], mid[1], radius, cover);
        gl.uniform1f(glass.at.uSwallow, smooth(0.45, 0.93, radius / cover));
      } else {
        gl.uniform4f(glass.at.uDisc, 0, 0, 0, 0);
        gl.uniform1f(glass.at.uSwallow, 0);
      }
      if (pictures[i].id) gl.bindTexture(gl.TEXTURE_2D, pictures[i].id);
      gl.drawElements(gl.TRIANGLES, sphere.count, gl.UNSIGNED_INT, 0);
    });

    gl.useProgram(gloss.id);
    gl.uniform3f(gloss.at.uPlace, 0, 0, 0);
    gl.uniform1f(gloss.at.uSize, 1);
    gl.bindVertexArray(sculpture.vao);
    gl.drawElements(gl.TRIANGLES, sculpture.count, gl.UNSIGNED_INT, 0);
  }

  /* ----------------------------------------------------------
     MOVEMENT
  ---------------------------------------------------------- */

  const OPENING = 6500;    // ms: the sculpture sways once and comes to rest
  let opening = 0, last = 0, frame = 0, onScreen = false, active = -1;
  let mouseX = 0, mouseY = 0, drag = 0, dragging = false;

  function progress() {
    const box = hero.getBoundingClientRect();
    return clamp(-box.top / Math.max(1, box.height - stage.offsetHeight), 0, 1);
  }

  function step(now) {
    frame = 0;
    const dt = Math.min(50, now - last || 16);
    last = now;
    opening = Math.min(OPENING, opening + dt);
    const o = opening / OPENING;
    const sway = Math.sin(o * Math.PI * 2) * 0.55 * (1 - o);
    if (!dragging) drag *= Math.exp(-dt / 700);
    const want = [pace(progress()), sway + mouseX * 0.22 + drag, mouseY * 0.14];
    const k = 1 - Math.exp(-dt / 110);
    let moving = Math.abs(want[0] - s) + Math.abs(want[1] - turn) + Math.abs(want[2] - tip) > 0.0006;
    s += (want[0] - s) * k;
    turn += (want[1] - turn) * k;
    tip += (want[2] - tip) * k;
    pictures.forEach(function (p) {
      if (p.ready && p.shown < 1) { p.shown = Math.min(1, p.shown + dt / 500); moving = true; }
    });
    render();
    const at = Math.round(s), on = at >= 1 && at <= 3 && Math.abs(s - at) < 0.2 ? at - 1 : -1;
    if (on !== active) {
      active = on;
      stops.forEach(function (a, i) { a.classList.toggle('is-on', i === on); });
    }
    if (moving || opening < OPENING || Math.abs(drag) > 0.001) wake();
  }

  function wake() {
    if (!frame && onScreen) frame = requestAnimationFrame(step);
  }

  let gloss, glass, sculpture, sphere;

  function start() {
    try {
      gloss = program(GLOSS);
      glass = program(GLASS);
    } catch (e) {
      root.classList.remove('tour');
      return;
    }
    buildSculpture();
    sculpture = upload(mesh.data, mesh.index);
    mesh.data = []; mesh.index = []; mesh.count = 0;
    ball([0, 0, 0], 1, 0, 48);
    sphere = upload(mesh.data, mesh.index);
    gl.enable(gl.DEPTH_TEST);

    readTheme();
    resize();
    s = pace(progress());
    canvas.className = 'hero__canvas';
    holder.appendChild(canvas);
    loadPictures().then(function () {
      pictures.forEach(function (p) { if (p.ready) p.shown = 1; });
      render();
      holder.classList.add('is-3d');
      new IntersectionObserver(function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        last = 0;
        wake();
      }).observe(hero);
    });

    new ResizeObserver(function () { resize(); render(); }).observe(stage);
    new MutationObserver(function () { readTheme(); drawInside(); render(); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('scroll', wake, { passive: true });

    let fromX = null;
    hero.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' && e.isPrimary) fromX = e.clientX;
    });
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse') {
        mouseX = 1 - 2 * e.clientX / window.innerWidth;
        mouseY = 2 * e.clientY / window.innerHeight - 1;
      } else {
        if (fromX === null || !e.isPrimary) return;
        dragging = true;
        drag = clamp(drag - (e.clientX - fromX) * 0.006, -1.4, 1.4);
        fromX = e.clientX;
      }
      wake();
    });
    const release = function () { fromX = null; dragging = false; wake(); };
    hero.addEventListener('pointerup', release);
    hero.addEventListener('pointercancel', release);
    hero.addEventListener('pointerleave', function () { mouseX = mouseY = 0; wake(); });

    // a click on the bubble opens the same page as its caption
    stage.addEventListener('click', function (e) {
      if (active < 0 || e.target.closest('a')) return;
      const box = canvas.getBoundingClientRect();
      const far = Math.hypot(e.clientX - box.left - near.x / pixel, e.clientY - box.top - near.y / pixel);
      if (far < near.scale * 0.62 / VIEW / pixel) stops[active].click();
    });

    canvas.addEventListener('webglcontextlost', function () {
      onScreen = false;
      holder.classList.remove('is-3d');
    });

    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function (e) {
      if (!e.matches) return;
      onScreen = false;
      holder.classList.remove('is-3d');
      root.classList.remove('tour');
    });
  }

  function whenIdle() {
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
    else setTimeout(start, 200);
  }

  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle);
})();
