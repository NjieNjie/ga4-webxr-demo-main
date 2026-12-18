/*
 * Grafik 2D, Implisit, & 3D Interaktif untuk WebXR (A-Frame + Three.js)
 * - Explicit 2D: y = f(x)               (contoh: x^2, sin(x), 2x + 1)
 * - Implicit 2D: lhs(x,y) = rhs(x,y)    (contoh: 2y = 4x, y^2 = x, x^2 + y^2 = 4, y = x/y)
 * - Explicit 3D: y = f(x, z) / z = f(x, y)
 * - Permanent "=" di tengah formula dengan toggle Edit Sisi Kiri (LHS) / Kanan (RHS).
 * - API publik: window.Grafik3D
 */
(function () {
  'use strict';

  const RANGE_X = 8;        // Domain X diperpanjang menjadi [-8, 8] (tanpa distorsi skala)
  const RANGE_Y = 4;        // Domain Y tetap [-4, 4]
  const RANGE_Z = 4;        // Domain Z normal [-4, 4]
  const SCALE = 1.38 / RANGE_Y; // Rasio 1:1:1 seragam di semua sumbu (0.345 m per satuan)
  const HALF_X = RANGE_X * SCALE; // 2.76m -> total lebar 5.52m
  const HALF_Y = RANGE_Y * SCALE; // 1.38m -> total tinggi 2.76m
  const HALF_Z = RANGE_Z * SCALE; // 1.38m -> total dalam 2.76m

  const PRESETS = [
    { label: 'x^2', lhs: 'y', rhs: 'x^2' },
    { label: 'sin(x)', lhs: 'y', rhs: 'sin(x)' },
    { label: 'y^2=x', lhs: 'y^2', rhs: 'x' },
    { label: 'Lingkaran', lhs: 'x^2 + y^2', rhs: '4' },
    { label: 'Wave 3D', lhs: 'y', rhs: 'sin(x) * cos(z)' }
  ];

  const KEYPAD_ROWS = [
    [
      { label: '7', val: '7' }, { label: '8', val: '8' }, { label: '9', val: '9' },
      { label: '(', val: '(' }, { label: ')', val: ')' }, { label: 'DEL', act: 'del', color: '#8f5b34' }
    ],
    [
      { label: '4', val: '4' }, { label: '5', val: '5' }, { label: '6', val: '6' },
      { label: '+', val: '+' }, { label: '-', val: '-' }, { label: 'AC', act: 'ac', color: '#a63a33' }
    ],
    [
      { label: '1', val: '1' }, { label: '2', val: '2' }, { label: '3', val: '3' },
      { label: '*', val: '*' }, { label: '/', val: '/' }, { label: '^', val: '^' }
    ],
    [
      { label: '0', val: '0' }, { label: '.', val: '.' }, { label: 'x', val: 'x', color: '#1f6353' },
      { label: 'y', val: 'y', color: '#c65d3b' }, { label: 'z', val: 'z', color: '#265c69' }, { label: 'pi', val: 'pi' }
    ],
    [
      { label: 'sin(', val: 'sin(' }, { label: 'cos(', val: 'cos(' }, { label: 'tan(', val: 'tan(' },
      { label: 'sqrt(', val: 'sqrt(' }, { label: 'abs(', val: 'abs(' }, { label: 'CLR', act: 'clear', color: '#324841' }
    ]
  ];

  // ------------------------------------------------------------------
  // Parser ekspresi matematika aman (tanpa eval)
  // ------------------------------------------------------------------
  const FUNCS = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    abs: Math.abs,
    sqrt: Math.sqrt,
    root: Math.sqrt,
    cbrt: Math.cbrt,
    ln: Math.log,
    log: Math.log,
    log10: Math.log10,
    exp: Math.exp,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    min: Math.min,
    max: Math.max
  };
  const CONSTS = { pi: Math.PI, e: Math.E };

  function tokenize(str) {
    const raw = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let num = '';
        let dots = 0;
        while (i < str.length && /[0-9.]/.test(str[i])) {
          if (str[i] === '.') dots++;
          if (dots > 1) throw new Error('Angka desimal tidak valid');
          num += str[i++];
        }
        if (num === '.') throw new Error('Titik tanpa angka');
        raw.push({ t: 'num', v: parseFloat(num) });
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let id = '';
        while (i < str.length && /[a-zA-Z0-9_]/.test(str[i])) id += str[i++];
        raw.push({ t: 'id', v: id.toLowerCase() });
        continue;
      }
      if ('+-*/^(),'.includes(ch)) {
        raw.push({ t: 'op', v: ch });
        i++;
        continue;
      }
      throw new Error('Karakter tidak dikenal: ' + ch);
    }

    // Sisipkan perkalian implisit: 2x, 2y, 2(x+1), (x+1)(x-1), x sin(x)
    const out = [];
    for (let k = 0; k < raw.length; k++) {
      const cur = raw[k];
      if (k > 0) {
        const prev = raw[k - 1];
        const prevIsVal =
          prev.t === 'num' ||
          (prev.t === 'op' && prev.v === ')') ||
          (prev.t === 'id' && !(prev.v in FUNCS));
        const curStartsVal =
          cur.t === 'num' ||
          cur.t === 'id' ||
          (cur.t === 'op' && cur.v === '(');
        const isFuncCall = prev.t === 'id' && (prev.v in FUNCS) && cur.t === 'op' && cur.v === '(';
        if (prevIsVal && curStartsVal && !isFuncCall) {
          out.push({ t: 'op', v: '*' });
        }
      }
      out.push(cur);
    }
    return out;
  }

  function parseSide(exprText) {
    const tokens = tokenize(exprText);
    if (!tokens.length) throw new Error('Sisi persamaan kosong');

    const vars = { x: false, y: false, z: false };
    tokens.forEach((tk) => {
      if (tk.t === 'id' && (tk.v === 'x' || tk.v === 'y' || tk.v === 'z')) vars[tk.v] = true;
    });

    let pos = 0;
    const peek = () => tokens[pos] || null;
    const next = () => tokens[pos++];

    function parseExpr() {
      let node = parseTerm();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = next().v;
        const right = parseTerm();
        const left = node;
        node = op === '+' ? (x, y, z) => left(x, y, z) + right(x, y, z) : (x, y, z) => left(x, y, z) - right(x, y, z);
      }
      return node;
    }

    function parseTerm() {
      let node = parseUnary();
      while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
        const op = next().v;
        const right = parseUnary();
        const left = node;
        node = op === '*' ? (x, y, z) => left(x, y, z) * right(x, y, z) : (x, y, z) => left(x, y, z) / right(x, y, z);
      }
      return node;
    }

    function parseUnary() {
      if (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = next().v;
        const inner = parseUnary();
        return op === '-' ? (x, y, z) => -inner(x, y, z) : inner;
      }
      return parsePower();
    }

    function parsePower() {
      const left = parsePrimary();
      if (peek() && peek().t === 'op' && peek().v === '^') {
        next();
        const right = parseUnary();
        return (x, y, z) => Math.pow(left(x, y, z), right(x, y, z));
      }
      return left;
    }

    function parsePrimary() {
      const tk = peek();
      if (!tk) throw new Error('Ekspresi belum lengkap');
      if (tk.t === 'num') {
        next();
        const val = tk.v;
        return () => val;
      }
      if (tk.t === 'op' && tk.v === '(') {
        next();
        const inner = parseExpr();
        if (!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Kurung ) kurang');
        next();
        return inner;
      }
      if (tk.t === 'id') {
        next();
        const name = tk.v;
        if (name in FUNCS) {
          if (!peek() || peek().t !== 'op' || peek().v !== '(') throw new Error('Fungsi ' + name + ' perlu ()');
          next();
          const args = [parseExpr()];
          while (peek() && peek().t === 'op' && peek().v === ',') {
            next();
            args.push(parseExpr());
          }
          if (!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Kurung ) fungsi kurang');
          next();
          const fn = FUNCS[name];
          return (x, y, z) => fn(...args.map((a) => a(x, y, z)));
        }
        if (name in CONSTS) {
          const c = CONSTS[name];
          return () => c;
        }
        if (name === 'x') return (x) => x;
        if (name === 'y') return (_, y) => y;
        if (name === 'z') return (_x, _y, z) => z;
        throw new Error('Variabel tidak dikenal: ' + name);
      }
      throw new Error('Token tidak valid: ' + tk.v);
    }

    const fn = parseExpr();
    if (pos < tokens.length) throw new Error('Sisa sintaks: ' + tokens[pos].v);
    return { fn, vars };
  }

  function compileEquation(lhsRaw, rhsRaw) {
    const lText = String(lhsRaw || '').trim();
    const rText = String(rhsRaw || '').trim();
    if (!lText || !rText) return { error: 'Sisi kiri dan kanan tidak boleh kosong' };

    const lNorm = lText.toLowerCase().replace(/\s+/g, '');

    try {
      const rParsed = parseSide(rText);

      // 1. Bentuk eksplisit standar: y = f(x) atau y = f(x, z)
      if ((lNorm === 'y' || lNorm === 'f(x)' || lNorm === 'f(x,z)') && !rParsed.vars.y) {
        return {
          mode: rParsed.vars.z ? '3d' : '2d',
          fn: (x, z) => rParsed.fn(x, 0, z),
          lhs: lText,
          rhs: rText
        };
      }

      // 2. Bentuk eksplisit 3D buku teks: z = f(x, y) (selama z tidak di kanan)
      if ((lNorm === 'z' || lNorm === 'f(x,y)') && !rParsed.vars.z) {
        return {
          mode: '3d',
          fn: (x, z) => rParsed.fn(x, z, 0),
          lhs: lText,
          rhs: rText
        };
      }

      // 3. Bentuk implisit 2D: lhs(x, y) = rhs(x, y) -> lhs - rhs = 0
      const lParsed = parseSide(lText);
      if (lParsed.vars.z || rParsed.vars.z) {
        return { error: 'Untuk 3D, gunakan y = f(x,z) atau z = f(x,y)' };
      }
      return {
        mode: 'implicit2d',
        fn: (x, y) => lParsed.fn(x, y, 0) - rParsed.fn(x, y, 0),
        lhs: lText,
        rhs: rText
      };
    } catch (e) {
      return { error: e.message };
    }
  }

  // Wrapper praktis jika caller mengirim string tunggal seperti "2y = 4x" atau "x^2"
  function compileFormula(raw) {
    const s = String(raw || '').trim();
    const eq = s.indexOf('=');
    if (eq === -1) return compileEquation('y', s);
    return compileEquation(s.slice(0, eq), s.slice(eq + 1));
  }

  // ------------------------------------------------------------------
  // State & Elemen VR
  // ------------------------------------------------------------------
  let lhsExpr = 'y';
  let rhsExpr = 'sin(x) * cos(z)';
  let editSide = 'rhs'; // 'rhs' | 'lhs'
  let statusText = '3D Surface: y = sin(x) * cos(z)';
  let isError = false;
  let plotGroup = null;
  let plotLine = null;
  let vrDisplay = null;
  let vrStatus = null;
  let vrSideBtn = null;
  let vrSideBtnText = null;
  let vrAktif = false;
  const vrButtons = [];

  function el(tag, attrs, parent) {
    const e = document.createElement(tag);
    Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    parent.appendChild(e);
    return e;
  }

  function teks(parent, o) {
    return el('a-text', {
      value: o.value || '',
      position: o.x + ' ' + o.y + ' ' + (o.z || 0.06),
      width: o.w,
      'wrap-count': Math.round(o.w / (o.size || 0.045)),
      color: o.color || '#e2e8f0',
      anchor: o.anchor || 'left',
      align: o.align || o.anchor || 'left',
      baseline: o.baseline || 'center'
    }, parent);
  }

  function tombol(parent, x, y, w, h, label, color, onClick, textSize) {
    const plane = el('a-plane', {
      position: x + ' ' + y + ' 0.05',
      width: w,
      height: h,
      color: color || '#334155'
    }, parent);
    if (vrAktif) plane.classList.add('clickable');
    vrButtons.push(plane);
    const lbl = el('a-text', {
      value: label,
      position: '0 0 0.02',
      width: w * 0.92,
      'wrap-count': Math.round((w * 0.92) / (textSize || 0.04)),
      align: 'center',
      anchor: 'center',
      color: '#ffffff'
    }, plane);
    plane._label = lbl;
    plane.addEventListener('click', onClick);
    plane.addEventListener('mouseenter', () => plane.object3D.scale.set(1.05, 1.08, 1));
    plane.addEventListener('mouseleave', () => plane.object3D.scale.set(1, 1, 1));
    return plane;
  }

  function heightColor(yNorm, out) {
    const t = Math.max(0, Math.min(1, (yNorm + 1) * 0.5));
    if (t < 0.5) {
      const k = t * 2;
      out.setRGB(0.15 * (1 - k) + 0.2 * k, 0.55 * (1 - k) + 0.85 * k, 0.95 * (1 - k) + 0.65 * k);
    } else {
      const k = (t - 0.5) * 2;
      out.setRGB(0.2 * (1 - k) + 0.98 * k, 0.85 * (1 - k) + 0.78 * k, 0.65 * (1 - k) + 0.2 * k);
    }
  }

  const PLOT_OFFSETS = [[0, 0, 0], [0.006, 0, 0], [-0.006, 0, 0], [0, 0.006, 0], [0, 0, 0.006]];
  function pushPlotSegment(pts, cols, x1, y1, z1, x2, y2, z2, r1, g1, b1, r2, g2, b2) {
    for (let o = 0; o < PLOT_OFFSETS.length; o++) {
      const [dx, dy, dz] = PLOT_OFFSETS[o];
      pts.push(x1 + dx, y1 + dy, z1 + dz, x2 + dx, y2 + dy, z2 + dz);
      cols.push(r1, g1, b1, r2, g2, b2);
    }
  }

  function buildAxesAndGrid(parentObj) {
    const pts = [];
    const cols = [];
    const pushSeg = (x1, y1, z1, x2, y2, z2, r, g, b) => {
      pts.push(x1, y1, z1, x2, y2, z2);
      cols.push(r, g, b, r, g, b);
    };

    const hx = HALF_X;
    const hy = HALF_Y;
    const hz = HALF_Z;

    // Grid lantai XZ (y = 0) tegas dengan garis mayor setiap 2 satuan
    for (let vx = -RANGE_X; vx <= RANGE_X; vx++) {
      const px = vx * SCALE;
      const major = vx % 2 === 0;
      const r = major ? 0.48 : 0.34, g = major ? 0.68 : 0.50, b = major ? 0.92 : 0.72;
      pushSeg(px, 0, -hz, px, 0, hz, r, g, b);
      if (major) pushSeg(px, 0.004, -hz, px, 0.004, hz, r, g, b);
    }
    for (let vz = -RANGE_Z; vz <= RANGE_Z; vz++) {
      const pz = vz * SCALE;
      const major = vz % 2 === 0;
      const r = major ? 0.48 : 0.34, g = major ? 0.68 : 0.50, b = major ? 0.92 : 0.72;
      pushSeg(-hx, 0, pz, hx, 0, pz, r, g, b);
      if (major) pushSeg(-hx, 0.004, pz, hx, 0.004, pz, r, g, b);
    }

    // Rangka sudut kotak akuarium plotter
    const fr = 0.45, fg = 0.65, fb = 0.88;
    [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].forEach(([x, z]) => pushSeg(x, -hy, z, x, hy, z, fr, fg, fb));
    [-hy, hy].forEach((y) => {
      pushSeg(-hx, y, -hz, hx, y, -hz, fr, fg, fb);
      pushSeg(hx, y, -hz, hx, y, hz, fr, fg, fb);
      pushSeg(hx, y, hz, -hx, y, hz, fr, fg, fb);
      pushSeg(-hx, y, hz, -hx, y, -hz, fr, fg, fb);
    });

    // Sumbu utama X (merah), Y (hijau), Z (biru) tebal + garis skala satuan
    pushPlotSegment(pts, cols, -hx, 0, 0, hx, 0, 0, 1.0, 0.32, 0.32, 1.0, 0.32, 0.32);
    pushPlotSegment(pts, cols, 0, -hy, 0, 0, hy, 0, 0.25, 1.0, 0.55, 0.25, 1.0, 0.55);
    pushPlotSegment(pts, cols, 0, 0, -hz, 0, 0, hz, 0.35, 0.72, 1.0, 0.35, 0.72, 1.0);

    const tick = 0.055;
    for (let vx = -RANGE_X; vx <= RANGE_X; vx++) {
      if (vx !== 0) pushSeg(vx * SCALE, -tick, 0, vx * SCALE, tick, 0, 1.0, 0.45, 0.45);
    }
    for (let vy = -RANGE_Y; vy <= RANGE_Y; vy++) {
      if (vy !== 0) pushSeg(-tick, vy * SCALE, 0, tick, vy * SCALE, 0, 0.35, 1.0, 0.65);
    }
    for (let vz = -RANGE_Z; vz <= RANGE_Z; vz++) {
      if (vz !== 0) pushSeg(0, -tick, vz * SCALE, 0, tick, vz * SCALE, 0.45, 0.78, 1.0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true });
    parentObj.add(new THREE.LineSegments(geo, mat));
  }

  // Marching Squares untuk persamaan implisit 2D: f(x, y) = 0
  function sampleImplicit2D(fn, pts, cols) {
    const NX = 143; // ganjil proporsional dengan RANGE_X [-8..8]
    const NY = 71;  // ganjil proporsional dengan RANGE_Y [-4..4]
    const stepX = (2 * RANGE_X) / NX;
    const stepY = (2 * RANGE_Y) / NY;
    const vals = [];
    for (let ix = 0; ix <= NX; ix++) {
      vals[ix] = [];
      const x = -RANGE_X + ix * stepX;
      for (let iy = 0; iy <= NY; iy++) {
        const y = -RANGE_Y + iy * stepY;
        const v = fn(x, y);
        vals[ix][iy] = Number.isFinite(v) ? v : NaN;
      }
    }

    const edgePt = (ax, ay, av, bx, by, bv) => {
      if ((av >= 0) === (bv >= 0)) return null;
      if (Math.abs(av - bv) > 25) return null; // hindari garis palsu melintasi asimtot (seperti x/y di y=0)
      const t = av / (av - bv);
      return [ax + t * (bx - ax), ay + t * (by - ay)];
    };

    const pushSeg = (p1, p2) => {
      pushPlotSegment(pts, cols, p1[0] * SCALE, p1[1] * SCALE, 0, p2[0] * SCALE, p2[1] * SCALE, 0, 0.78, 0.56, 1.0, 0.78, 0.56, 1.0);
    };

    for (let ix = 0; ix < NX; ix++) {
      const x0 = -RANGE_X + ix * stepX;
      const x1 = x0 + stepX;
      for (let iy = 0; iy < NY; iy++) {
        const y0 = -RANGE_Y + iy * stepY;
        const y1 = y0 + stepY;
        const v0 = vals[ix][iy];
        const v1 = vals[ix + 1][iy];
        const v2 = vals[ix + 1][iy + 1];
        const v3 = vals[ix][iy + 1];
        if (Number.isNaN(v0) || Number.isNaN(v1) || Number.isNaN(v2) || Number.isNaN(v3)) continue;

        const e0 = edgePt(x0, y0, v0, x1, y0, v1); // bawah
        const e1 = edgePt(x1, y0, v1, x1, y1, v2); // kanan
        const e2 = edgePt(x1, y1, v2, x0, y1, v3); // atas
        const e3 = edgePt(x0, y1, v3, x0, y0, v0); // kiri
        const hits = [e0, e1, e2, e3].filter(Boolean);

        if (hits.length === 2) {
          pushSeg(hits[0], hits[1]);
        } else if (hits.length === 4 && e0 && e1 && e2 && e3) {
          const vc = fn((x0 + x1) * 0.5, (y0 + y1) * 0.5);
          const sameAs0 = Number.isFinite(vc) && ((vc >= 0) === (v0 >= 0));
          if (sameAs0) {
            pushSeg(e0, e1);
            pushSeg(e2, e3);
          } else {
            pushSeg(e0, e3);
            pushSeg(e1, e2);
          }
        }
      }
    }
  }

  function updatePlotGeometry(compiled) {
    if (!plotGroup) return;
    if (plotLine) {
      plotGroup.remove(plotLine);
      plotLine.geometry.dispose();
      plotLine.material.dispose();
      plotLine = null;
    }
    if (!compiled || compiled.error) return;

    const pts = [];
    const cols = [];
    const c = new THREE.Color();

    if (compiled.mode === '2d') {
      const N = 360;
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const x = -RANGE_X + (2 * RANGE_X * i) / N;
        const y = compiled.fn(x, 0);
        if (!Number.isFinite(y) || Math.abs(y) > RANGE_Y) {
          prev = null;
          continue;
        }
        if (prev && Math.abs(y - prev.y) < RANGE_Y * 1.4) {
          pushPlotSegment(pts, cols, prev.x * SCALE, prev.y * SCALE, 0, x * SCALE, y * SCALE, 0, 0.14, 0.90, 1.0, 0.14, 0.90, 1.0);
        }
        prev = { x, y };
      }
    } else if (compiled.mode === 'implicit2d') {
      sampleImplicit2D(compiled.fn, pts, cols);
    } else {
      const GX = 48;
      const GZ = 24;
      const grid = [];
      for (let ix = 0; ix <= GX; ix++) {
        grid[ix] = [];
        const x = -RANGE_X + (2 * RANGE_X * ix) / GX;
        for (let iz = 0; iz <= GZ; iz++) {
          const z = -RANGE_Z + (2 * RANGE_Z * iz) / GZ;
          const y = compiled.fn(x, z);
          grid[ix][iz] = Number.isFinite(y) && Math.abs(y) <= RANGE_Y * 1.25 ? y : null;
        }
      }
      const addEdge = (x1, y1, z1, x2, y2, z2) => {
        if (y1 === null || y2 === null || Math.abs(y1 - y2) > RANGE_Y * 1.4) return;
        const cy1 = Math.max(-RANGE_Y, Math.min(RANGE_Y, y1));
        const cy2 = Math.max(-RANGE_Y, Math.min(RANGE_Y, y2));
        heightColor(cy1 / RANGE_Y, c);
        const r1 = c.r, g1 = c.g, b1 = c.b;
        heightColor(cy2 / RANGE_Y, c);
        pushPlotSegment(pts, cols, x1 * SCALE, cy1 * SCALE, z1 * SCALE, x2 * SCALE, cy2 * SCALE, z2 * SCALE, r1, g1, b1, c.r, c.g, c.b);
      };
      for (let ix = 0; ix <= GX; ix++) {
        const x = -RANGE_X + (2 * RANGE_X * ix) / GX;
        const xNext = -RANGE_X + (2 * RANGE_X * (ix + 1)) / GX;
        for (let iz = 0; iz <= GZ; iz++) {
          const z = -RANGE_Z + (2 * RANGE_Z * iz) / GZ;
          const zNext = -RANGE_Z + (2 * RANGE_Z * (iz + 1)) / GZ;
          if (ix < GX) addEdge(x, grid[ix][iz], z, xNext, grid[ix + 1][iz], z);
          if (iz < GZ) addEdge(x, grid[ix][iz], z, x, grid[ix][iz + 1], zNext);
        }
      }
    }

    if (!pts.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true });
    plotLine = new THREE.LineSegments(geo, mat);
    plotLine.frustumCulled = false;
    plotGroup.add(plotLine);
  }

  function formattedEquation() {
    const l = editSide === 'lhs' ? '[' + (lhsExpr || '_') + ']' : (lhsExpr || '_');
    const r = editSide === 'rhs' ? '[' + (rhsExpr || '_') + ']' : (rhsExpr || '_');
    return l + '  =  ' + r;
  }

  function syncUI() {
    if (vrDisplay) vrDisplay.setAttribute('value', formattedEquation());
    if (vrStatus) {
      vrStatus.setAttribute('value', statusText);
      vrStatus.setAttribute('color', isError ? '#fca5a5' : '#34d399');
    }
    if (vrSideBtn && vrSideBtnText) {
      const isLhs = editSide === 'lhs';
      vrSideBtn.setAttribute('color', isLhs ? '#c65d3b' : '#1f6353');
      vrSideBtnText.setAttribute('value', isLhs ? 'Kiri (y =)' : 'Kanan (= rhs)');
    }

    const inpL = document.getElementById('graph-lhs');
    const inpR = document.getElementById('graph-rhs');
    if (inpL && document.activeElement !== inpL) inpL.value = lhsExpr;
    if (inpR && document.activeElement !== inpR) inpR.value = rhsExpr;

    const hudToggle = document.getElementById('graph-edit-lhs-btn');
    if (hudToggle && inpL) {
      const locked = editSide === 'rhs';
      inpL.disabled = locked;
      hudToggle.textContent = locked ? 'Edit Sisi y' : 'Kunci y =';
      hudToggle.style.background = locked ? '#efe9dd' : '#c65d3b';
      hudToggle.style.color = locked ? '#2a332f' : '#faf7f0';
    }

    const st = document.getElementById('graph-status');
    if (st) {
      st.textContent = statusText;
      st.style.color = isError ? '#a63a33' : '#1c5245';
    }
  }

  function playClick(ok) {
    if (typeof window.playTone === 'function') window.playTone(ok === false ? 260 : 540, 0.08);
  }

  function plot(customLhs, customRhs, silent) {
    if (typeof customLhs === 'string' && typeof customRhs === 'string') {
      lhsExpr = customLhs.trim();
      rhsExpr = customRhs.trim();
    } else if (typeof customLhs === 'string') {
      const eq = customLhs.indexOf('=');
      if (eq !== -1) {
        lhsExpr = customLhs.slice(0, eq).trim();
        rhsExpr = customLhs.slice(eq + 1).trim();
      } else {
        rhsExpr = customLhs.trim();
      }
    }

    const res = compileEquation(lhsExpr, rhsExpr);
    if (res.error) {
      isError = true;
      statusText = 'Error: ' + res.error;
      if (!silent) playClick(false);
    } else {
      isError = false;
      const tag = res.mode === '3d' ? '3D Surface: ' : (res.mode === 'implicit2d' ? '2D Implicit: ' : '2D Curve: ');
      statusText = tag + res.lhs + ' = ' + res.rhs;
      updatePlotGeometry(res);
      if (!silent) playClick(true);
    }
    syncUI();
  }

  function clearPlot() {
    updatePlotGeometry(null);
    isError = false;
    statusText = 'Grafik dihapus';
    playClick(true);
    syncUI();
  }

  function toggleEditSide(forceSide) {
    editSide = forceSide || (editSide === 'rhs' ? 'lhs' : 'rhs');
    playClick(true);
    syncUI();
  }

  function resetLhs() {
    lhsExpr = 'y';
    editSide = 'rhs';
    playClick(true);
    syncUI();
  }

  function pressKey(item) {
    if (item.act === 'clear') { clearPlot(); return; }
    if (item.act === 'plot') { plot(); return; }

    let target = editSide === 'lhs' ? lhsExpr : rhsExpr;
    if (item.act === 'del') {
      target = target.slice(0, -1);
    } else if (item.act === 'ac') {
      target = '';
      isError = false;
      statusText = 'Ketik formula lalu tekan PLOT';
    } else {
      target += item.val;
    }

    if (editSide === 'lhs') lhsExpr = target;
    else rhsExpr = target;

    playClick(true);
    syncUI();
  }

  function toggleHudBox() {
    const box = document.getElementById('graph-box');
    if (!box) return;
    box.style.display = box.style.display === 'block' ? 'none' : 'block';
    syncUI();
  }

  function buildVRStation() {
    const station = document.getElementById('vr-graph-station');
    if (!station) return;

    // 1. Panel Kalkulator 3D (Kiri, diseimbangkan di tengah bersama hologram lebar)
    const panel = el('a-entity', { position: '-2.92 0.06 0', rotation: '0 20 0' }, station);
    el('a-box', {
      width: 1.68, height: 2.24, depth: 0.08, color: '#162722',
      'smartboard-surface': 'accentColor: #c89b52'
    }, panel);
    if (window.SmartboardUI && typeof window.SmartboardUI.decorateBoard === 'function') {
      window.SmartboardUI.decorateBoard(panel, {
        width: 1.68, height: 2.24, depth: 0.08,
        accentColor: '#c89b52', frameColor: '#b58759', trimColor: '#2b241d',
        stand: true, boardCenterY: 1.60, tray: false
      });
    }
    teks(panel, { x: -0.76, y: 0.99, w: 1.5, size: 0.050, color: '#e4c37a', value: 'GRAFIK 2D & 3D (KALKULATOR)' });
    vrStatus = teks(panel, { x: -0.76, y: 0.88, w: 1.52, size: 0.035, color: '#86ccb0', value: statusText });

    // Layar formula dengan "=" permanen
    el('a-plane', { position: '0 0.70 0.048', width: 1.56, height: 0.18, color: '#c89b52' }, panel);
    el('a-plane', { position: '0 0.70 0.051', width: 1.53, height: 0.16, color: '#111f1b' }, panel);
    vrDisplay = teks(panel, { x: -0.72, y: 0.70, w: 1.44, size: 0.042, color: '#f6f1e7', value: formattedEquation() });

    // Baris kontrol sisi: [Kanan (= rhs)] [Reset y =]
    vrSideBtn = tombol(panel, -0.27, 0.52, 0.98, 0.13, 'Kanan (= rhs)', '#1f6353', () => toggleEditSide(), 0.035);
    vrSideBtnText = vrSideBtn._label;
    tombol(panel, 0.50, 0.52, 0.52, 0.13, 'Reset y =', '#324841', resetLhs, 0.035);

    // Baris preset (5 tombol cepat)
    PRESETS.forEach((p, i) => {
      const x = -0.61 + i * 0.305;
      tombol(panel, x, 0.36, 0.285, 0.13, p.label, '#2a453d', () => {
        plot(p.lhs, p.rhs);
      }, 0.032);
    });

    // Grid Keypad 6x5
    KEYPAD_ROWS.forEach((row, r) => {
      const y = 0.18 - r * 0.175;
      row.forEach((item, c) => {
        const x = -0.635 + c * 0.254;
        tombol(panel, x, y, 0.235, 0.155, item.label, item.color || '#213630', () => pressKey(item), 0.035);
      });
    });

    // Tombol besar PLOT
    tombol(panel, 0, -0.73, 1.54, 0.17, 'PLOT', '#1f6353', () => plot(), 0.05);

    teks(panel, {
      x: 0, y: -0.96, w: 1.54, size: 0.030, color: '#b9c6c0', anchor: 'center', align: 'center',
      value: 'X [-8,8] Y,Z [-4,4] | x=2D | x,y=Implisit | x,z=3D'
    });

    // 2. Hologram Kotak Koordinat 3D (Rasio 1:1:1 murni, domain X [-8,8], Y [-4,4], Z [-4,4])
    const stage = el('a-entity', { position: '0.97 0 -0.55' }, station);
    const baseW = HALF_X * 2 + 0.14;
    const baseD = HALF_Z * 2 + 0.14;
    const baseY = -(HALF_Y + 0.06);
    el('a-box', { position: '0 ' + baseY + ' 0', width: baseW, height: 0.08, depth: baseD, color: '#162521' }, stage);
    // Lis aksen kuningan hangat tipis pada tepi atas alas akuarium plotter
    el('a-box', {
      position: '0 ' + (baseY + 0.042) + ' 0', width: baseW + 0.02, height: 0.012, depth: baseD + 0.02,
      material: 'color: #c89b52; metalness: 0.4; roughness: 0.4'
    }, stage);
    // Kaca gelap transparan menyelubungi seluruh kotak plotter (efek akuarium kaca gelap)
    el('a-box', {
      position: '0 0 0',
      width: HALF_X * 2,
      height: HALF_Y * 2,
      depth: HALF_Z * 2,
      material: 'color: #0e1a17; opacity: 0.28; transparent: true; side: double; depthWrite: false'
    }, stage);
    teks(stage, { x: HALF_X + 0.14, y: 0.04, z: 0, w: 0.75, size: 0.075, color: '#f87171', anchor: 'center', align: 'center', value: '+X' });
    teks(stage, { x: 0, y: HALF_Y + 0.09, z: 0, w: 0.75, size: 0.075, color: '#4ade80', anchor: 'center', align: 'center', value: '+Y' });
    teks(stage, { x: 0, y: 0.04, z: HALF_Z + 0.12, w: 0.75, size: 0.075, color: '#60a5fa', anchor: 'center', align: 'center', value: '+Z' });

    const plotRoot = el('a-entity', { id: 'vr-graph-plot' }, stage);
    plotGroup = plotRoot.object3D;
    buildAxesAndGrid(plotGroup);
    plot(lhsExpr, rhsExpr, true);

    if (window.XRCollider && typeof window.XRCollider.setTabBoxes === 'function') {
      window.XRCollider.setTabBoxes('grafik', [
        { id: 'grafik-panel', cx: -2.92, cz: -2.95, hx: 0.92, hz: 0.16, rotDeg: 20, blockPen: true, minY: 0.40, maxY: 2.80 },
        { id: 'grafik-aquarium', cx: 0.97, cz: -3.50, hx: 2.84, hz: 1.46, rotDeg: 0, blockPen: false }
      ]);
    }
  }

  function setVRActive(aktif) {
    vrAktif = !!aktif;
    vrButtons.forEach((btn) => btn.classList.toggle('clickable', vrAktif));
    refreshRaycasters();
  }

  function refreshRaycasters() {
    ['a-scene', '#left-hand', '#right-hand'].forEach((sel) => {
      const e = document.querySelector(sel);
      if (e && e.components && e.components.raycaster) e.components.raycaster.refreshObjects();
    });
  }

  function init() {
    buildVRStation();
    const scene = document.querySelector('a-scene');
    if (scene) {
      if (scene.hasLoaded) setTimeout(refreshRaycasters, 60);
      else scene.addEventListener('loaded', () => setTimeout(refreshRaycasters, 60));
    }
    ['graph-lhs', 'graph-rhs'].forEach((id) => {
      const inp = document.getElementById(id);
      if (!inp) return;
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const l = document.getElementById('graph-lhs');
          const r = document.getElementById('graph-rhs');
          plot(l ? l.value : lhsExpr, r ? r.value : rhsExpr);
        }
      });
    });
  }

  window.Grafik3D = { plot, clearPlot, toggleHudBox, toggleEditSide, resetLhs, compileFormula, compileEquation, setVRActive };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
