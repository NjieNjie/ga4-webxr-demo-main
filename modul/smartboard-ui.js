/*
 * Smartboard UI Builder — Atelier Edukesion (A-Frame + Three.js)
 * - Permukaan papan tulis Botanical Pine Slate dengan tekstur debu kapur & grid arsitektural.
 * - Bingkai kayu Oak alami + siku kuningan hangat (Brushed Brass), tray kapur/spidol,
 *   penghapus papan kayu, dan kaki stand lantai matte bronze-charcoal.
 * - Komponen `beranda-board-canvas` (1600x1050) & `panel-header-canvas` (1024x180)
 *   untuk tipografi editorial tajam (Fraunces, Plus Jakarta Sans, JetBrains Mono).
 */
(function () {
  'use strict';

  const textureCache = {};
  let woodTexture = null;

  function el(tag, attrs, parent) {
    const node = document.createElement(tag);
    Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(node);
    return node;
  }

  function createWoodFrameTexture() {
    if (woodTexture) return woodTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#b88b5b';
    ctx.fillRect(0, 0, 256, 256);

    // Deterministic organic oak grain streaks
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 180; i++) {
      const y = rand() * 256;
      const h = 1 + rand() * 2.5;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 86, 46, 0.16)' : 'rgba(218, 178, 128, 0.14)';
      ctx.fillRect(0, y, 256, h);
    }
    for (let i = 0; i < 36; i++) {
      const y = rand() * 256;
      ctx.strokeStyle = 'rgba(110, 72, 36, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (rand() - 0.5) * 6, 170, y + (rand() - 0.5) * 6, 256, y);
      ctx.stroke();
    }

    woodTexture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) woodTexture.colorSpace = THREE.SRGBColorSpace;
    woodTexture.wrapS = THREE.RepeatWrapping;
    woodTexture.wrapT = THREE.RepeatWrapping;
    return woodTexture;
  }

  function applyWoodMaterial(entity) {
    const apply = () => {
      const mesh = entity.getObject3D('mesh');
      if (!mesh) return;
      mesh.material = new THREE.MeshStandardMaterial({
        map: createWoodFrameTexture(),
        roughness: 0.72,
        metalness: 0.05
      });
      mesh.material.needsUpdate = true;
    };
    if (entity.getObject3D('mesh')) apply();
    entity.addEventListener('object3dset', apply);
  }

  function createBoardSurfaceTexture(opts) {
    const o = opts || {};
    const accent = o.accentColor || '#c89b52';
    const topCol = o.topColor || '#192c27';
    const botCol = o.bottomColor || '#13221e';
    const key = topCol + '|' + botCol + '|' + accent;
    if (textureCache[key]) return textureCache[key];

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Warm overhead studio sheen
    const rad = ctx.createRadialGradient(256, 86, 14, 256, 140, 340);
    rad.addColorStop(0, 'rgba(246, 241, 231, 0.05)');
    rad.addColorStop(1, 'rgba(19, 34, 30, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 512);

    // Deterministic chalk-dust micro-speckle
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const s = rand() > 0.7 ? 2 : 1;
      ctx.fillStyle = 'rgba(246, 241, 231, ' + (0.015 + rand() * 0.025).toFixed(3) + ')';
      ctx.fillRect(x, y, s, s);
    }

    // Subtle architectural dot & hairline grid
    ctx.strokeStyle = 'rgba(246, 241, 231, 0.045)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = step; x < 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = step; y < 512; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(221, 178, 92, 0.12)';
    for (let x = step; x < 512; x += step * 2) {
      for (let y = step; y < 512; y += step * 2) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Thin inner drafting border
    ctx.strokeStyle = 'rgba(221, 178, 92, 0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 500, 500);

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    textureCache[key] = tex;
    return tex;
  }

  function decorateBoard(parentEl, opts) {
    if (!parentEl) return null;
    const existing = parentEl.querySelector(':scope > .sb-chrome');
    if (existing) return existing;

    const o = opts || {};
    const w = Number(o.width || 2.6);
    const h = Number(o.height || 2.2);
    const d = Number(o.depth || 0.08);
    const accent = o.accentColor || '#c89b52';
    const frameCol = o.frameColor || '#b58759';
    const trimCol = o.trimColor || '#2b241d';
    const bezel = Number(o.bezel || 0.068);
    const bezelDepth = d + 0.032;

    const root = el('a-entity', { class: 'sb-chrome' }, parentEl);
    const oakMatFallback = 'color: ' + frameCol + '; roughness: 0.72; metalness: 0.05';
    const brassMat = 'color: ' + accent + '; metalness: 0.45; roughness: 0.36';

    // Outer oak bezel bars (4 sides)
    const outerW = w + bezel * 2;
    const topBar = el('a-box', {
      position: '0 ' + (h / 2 + bezel / 2) + ' 0.005',
      width: outerW, height: bezel, depth: bezelDepth, material: oakMatFallback
    }, root);
    const botBar = el('a-box', {
      position: '0 ' + (-h / 2 - bezel / 2) + ' 0.005',
      width: outerW, height: bezel, depth: bezelDepth, material: oakMatFallback
    }, root);
    const leftBar = el('a-box', {
      position: (-w / 2 - bezel / 2) + ' 0 0.005',
      width: bezel, height: h, depth: bezelDepth, material: oakMatFallback
    }, root);
    const rightBar = el('a-box', {
      position: (w / 2 + bezel / 2) + ' 0 0.005',
      width: bezel, height: h, depth: bezelDepth, material: oakMatFallback
    }, root);
    [topBar, botBar, leftBar, rightBar].forEach(applyWoodMaterial);

    // 4 Warm brushed-brass corner brackets
    const cx = w / 2 + bezel / 2;
    const cy = h / 2 + bezel / 2;
    [[-cx, cy], [cx, cy], [-cx, -cy], [cx, -cy]].forEach(([px, py]) => {
      el('a-box', {
        position: px + ' ' + py + ' 0.009',
        width: bezel + 0.014, height: bezel + 0.014, depth: bezelDepth + 0.008,
        material: brassMat
      }, root);
    });

    // Dark walnut inner bevel lip
    const lipThick = 0.016;
    const lipZ = d / 2 + 0.004;
    el('a-box', { position: '0 ' + (h / 2 - lipThick / 2) + ' ' + lipZ, width: w, height: lipThick, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: '0 ' + (-h / 2 + lipThick / 2) + ' ' + lipZ, width: w, height: lipThick, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: (-w / 2 + lipThick / 2) + ' 0 ' + lipZ, width: lipThick, height: h, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: (w / 2 - lipThick / 2) + ' 0 ' + lipZ, width: lipThick, height: h, depth: 0.012, color: trimCol }, root);

    // Subtle warm-brass top inlay strip (matte metallic, zero neon glow)
    el('a-box', {
      position: '0 ' + (h / 2 + bezel * 0.14) + ' ' + (bezelDepth / 2 + 0.006),
      width: Math.max(0.4, w - 0.14),
      height: 0.012,
      depth: 0.006,
      material: brassMat
    }, root);

    // Matte walnut-charcoal solid backplate
    el('a-box', {
      position: '0 0 ' + (-d / 2 - 0.008),
      width: w + 0.02, height: h + 0.02, depth: 0.016,
      color: '#232a27'
    }, root);

    // Optional Oak Chalk/Marker Tray + chalks & wooden eraser
    if (o.tray) {
      const trayW = Math.min(w * 0.86, Math.max(1.1, w - 0.24));
      const trayY = -h / 2 - bezel * 0.55;
      const trayZ = d / 2 + 0.075;
      const trayEl = el('a-box', {
        position: '0 ' + trayY + ' ' + trayZ,
        width: trayW, height: 0.036, depth: 0.13,
        material: oakMatFallback
      }, root);
      applyWoodMaterial(trayEl);

      // Thin brass front trim on tray
      el('a-box', {
        position: '0 ' + trayY + ' ' + (trayZ + 0.066),
        width: trayW + 0.004, height: 0.012, depth: 0.006,
        material: brassMat
      }, root);

      // Dark felt liner inset on tray
      el('a-box', {
        position: '0 ' + (trayY + 0.019) + ' ' + (trayZ + 0.005),
        width: trayW - 0.04, height: 0.005, depth: 0.10,
        color: '#1b2220'
      }, root);

      if (o.markers) {
        const markerY = trayY + 0.032;
        const markerZ = trayZ + 0.01;
        const mColors = ['#f5efe6', '#df7356', '#7cc2a3'];
        mColors.forEach((col, idx) => {
          const mx = -trayW * 0.24 + idx * 0.20;
          const mGroup = el('a-entity', { position: mx + ' ' + markerY + ' ' + markerZ }, root);
          el('a-cylinder', {
            rotation: '0 0 90', radius: 0.011, height: 0.13, color: '#f6f1e7'
          }, mGroup);
          el('a-cylinder', {
            position: '0.055 0 0', rotation: '0 0 90', radius: 0.012, height: 0.032, color: col
          }, mGroup);
          el('a-cylinder', {
            position: '-0.068 0 0', rotation: '0 0 90', radius: 0.008, height: 0.018, color: '#2b241d'
          }, mGroup);
        });

        // Oak-backed felt chalkboard eraser on right side of tray
        const ex = trayW * 0.26;
        const eraserTop = el('a-box', {
          position: ex + ' ' + (trayY + 0.038) + ' ' + markerZ,
          width: 0.15, height: 0.024, depth: 0.054, material: oakMatFallback
        }, root);
        applyWoodMaterial(eraserTop);
        el('a-box', {
          position: ex + ' ' + (trayY + 0.024) + ' ' + markerZ,
          width: 0.15, height: 0.012, depth: 0.054, color: '#222826'
        }, root);
      }
    }

    // Optional Matte Bronze-Charcoal Floor Stand
    if (o.stand) {
      const boardCenterY = Number(o.boardCenterY || 1.82);
      const floorY = 0.02 - boardCenterY;
      const boardBottomY = -h / 2 - bezel;
      const footH = 0.04;
      const colTopY = boardBottomY + 0.02;
      const colBotY = floorY + footH;
      const colH = Math.max(0.08, colTopY - colBotY);
      const colCenterY = (colTopY + colBotY) / 2;
      const standMat = 'color: #2c3532; metalness: 0.25; roughness: 0.6';
      const footMat = 'color: #1f2624; metalness: 0.20; roughness: 0.65';

      if (w >= 2.3) {
        const legX = w * 0.41;
        [-legX, legX].forEach((lx) => {
          el('a-box', {
            position: lx + ' ' + colCenterY + ' 0',
            width: 0.082, height: colH, depth: 0.082, material: standMat
          }, root);
          el('a-box', {
            position: lx + ' ' + (colTopY - 0.025) + ' 0',
            width: 0.096, height: 0.032, depth: 0.096, material: brassMat
          }, root);
          el('a-box', {
            position: lx + ' ' + (floorY + footH / 2) + ' 0.02',
            width: 0.15, height: footH, depth: 0.48, material: footMat
          }, root);
        });
        el('a-box', {
          position: '0 ' + (floorY + footH + Math.min(0.16, colH * 0.38)) + ' 0',
          width: legX * 2, height: 0.042, depth: 0.042, material: standMat
        }, root);
      } else {
        el('a-box', {
          position: '0 ' + colCenterY + ' 0',
          width: 0.105, height: colH, depth: 0.088, material: standMat
        }, root);
        el('a-box', {
          position: '0 ' + (colTopY - 0.025) + ' 0',
          width: 0.12, height: 0.032, depth: 0.104, material: brassMat
        }, root);
        el('a-box', {
          position: '0 ' + (floorY + footH / 2) + ' 0.02',
          width: Math.min(0.72, w * 0.52), height: footH, depth: 0.42, material: footMat
        }, root);
      }
    }

    return root;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    const words = String(text).split(' ');
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawCardIllustration(ctx, type, cx, cy, accent) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'wasd') {
      const drawKey = (x, y, label, active) => {
        roundRect(ctx, x - 28, y - 24, 56, 48, 10);
        ctx.fillStyle = active ? 'rgba(124, 194, 163, 0.22)' : 'rgba(246, 241, 231, 0.08)';
        ctx.fill();
        ctx.strokeStyle = active ? accent : 'rgba(246, 241, 231, 0.34)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#f6f1e7';
        ctx.font = '700 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y + 1);
      };
      drawKey(0, -30, 'W', true);
      drawKey(-66, 28, 'A', false);
      drawKey(0, 28, 'S', false);
      drawKey(66, 28, 'D', false);
    } else if (type === 'space') {
      // Flowing 3D chalk curve + stylus nib above SPACE bar
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-98, -26);
      ctx.bezierCurveTo(-50, -68, -10, 6, 46, -42);
      ctx.stroke();

      // Stylus nib
      ctx.save();
      ctx.translate(58, -48);
      ctx.rotate(-0.58);
      roundRect(ctx, -6, -34, 14, 34, 4);
      ctx.fillStyle = '#f6f1e7';
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(7, 0);
      ctx.lineTo(1, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // SPACE keycap
      roundRect(ctx, -96, 12, 192, 46, 10);
      ctx.fillStyle = 'rgba(221, 178, 92, 0.16)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#f6f1e7';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SPACE', 0, 35);
    } else if (type === 'vr-trigger') {
      // Minimalist VR controller outline + trigger highlight + 3D stroke
      ctx.strokeStyle = 'rgba(246, 241, 231, 0.45)';
      ctx.lineWidth = 3;
      // Ring
      ctx.beginPath();
      ctx.ellipse(-28, -24, 32, 24, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      // Grip body
      ctx.beginPath();
      ctx.moveTo(-36, -4);
      ctx.quadraticCurveTo(-50, 32, -32, 54);
      ctx.lineTo(-10, 48);
      ctx.quadraticCurveTo(-18, 22, -12, -2);
      ctx.stroke();
      // Trigger highlight
      roundRect(ctx, -56, -2, 20, 24, 6);
      ctx.fillStyle = accent;
      ctx.fill();

      // 3D arc emitted from controller
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16, -26);
      ctx.bezierCurveTo(44, -56, 72, 12, 102, -22);
      ctx.stroke();
      ctx.fillStyle = '#f6f1e7';
      ctx.beginPath();
      ctx.arc(102, -22, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'vr-joystick') {
      // Thumbstick circle + 4 directional compass chevrons
      ctx.strokeStyle = 'rgba(246, 241, 231, 0.32)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 2, 46, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(147, 183, 190, 0.24)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 2, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f6f1e7';
      const chevrons = [
        [0, -58, 0],
        [0, 62, Math.PI],
        [-60, 2, -Math.PI / 2],
        [60, 2, Math.PI / 2]
      ];
      chevrons.forEach(([x, y, rot]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(-7, 5);
        ctx.lineTo(0, -4);
        ctx.lineTo(7, 5);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.restore();
      });
    }

    ctx.restore();
  }

  function renderBerandaBoardCanvas(canvas) {
    const W = 1600;
    const H = 1050;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background Botanical Pine Slate gradient
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#192d27');
    bg.addColorStop(1, '#12211d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle overhead warm wash
    const sheen = ctx.createRadialGradient(W * 0.5, 110, 40, W * 0.5, 220, 860);
    sheen.addColorStop(0, 'rgba(246, 241, 231, 0.055)');
    sheen.addColorStop(1, 'rgba(18, 33, 29, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);

    // Faint architectural dot grid
    ctx.fillStyle = 'rgba(246, 241, 231, 0.05)';
    for (let gx = 48; gx < W; gx += 48) {
      for (let gy = 48; gy < H; gy += 48) {
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }
    }

    // Subtle seeded chalk grain
    let seed = 9021;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(246, 241, 231, ' + (0.012 + rand() * 0.022).toFixed(3) + ')';
      ctx.fillRect(rand() * W, rand() * H, 2, 2);
    }

    // Corner '+' drafting marks
    ctx.strokeStyle = 'rgba(221, 178, 92, 0.35)';
    ctx.lineWidth = 2;
    [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]].forEach(([mx, my]) => {
      ctx.beginPath();
      ctx.moveTo(mx - 10, my); ctx.lineTo(mx + 10, my);
      ctx.moveTo(mx, my - 10); ctx.lineTo(mx, my + 10);
      ctx.stroke();
    });

    // Header Section
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ddb25c';
    ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('RUANG BELAJAR STEM INTERAKTIF  ·  WEBXR', 72, 74);

    // Right status pill badge
    const pillX = 1236;
    const pillY = 54;
    const pillW = 292;
    const pillH = 40;
    roundRect(ctx, pillX, pillY, pillW, pillH, 20);
    ctx.fillStyle = 'rgba(124, 194, 163, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(124, 194, 163, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#7cc2a3';
    ctx.beginPath();
    ctx.arc(pillX + 24, pillY + 20, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e7efe9';
    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VR & DESKTOP READY', pillX + 158, pillY + 21);

    // Main Serif Title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f6f1e7';
    ctx.font = '700 72px "Fraunces", Georgia, serif';
    ctx.fillText('Da Edukesion XR', 72, 146);

    // Subtitle explaining app purpose
    ctx.fillStyle = '#cbd6d0';
    ctx.font = '400 24px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Visualisasikan vektor 3D, pelajari modul STEM, plot grafik ruang, dan bangun struktur voxel secara langsung.', 72, 214);

    // Warm brass horizontal divider
    ctx.strokeStyle = 'rgba(200, 155, 82, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 260);
    ctx.lineTo(W - 72, 260);
    ctx.stroke();

    // 4 Editorial Control Cards
    const cards = [
      {
        tag: 'LAPTOP · NAVIGASI',
        accent: '#7cc2a3',
        icon: 'wasd',
        title: 'Berjalan (WASD)',
        desc: 'Gunakan tombol W, A, S, D untuk berkeliling ruang kelas dengan aman.'
      },
      {
        tag: 'LAPTOP · SKETSA 3D',
        accent: '#ddb25c',
        icon: 'space',
        title: 'Coret Ruang (Spasi)',
        desc: 'Tahan Spasi sambil menggerakkan kursor untuk menggambar 3D.'
      },
      {
        tag: 'VR · SKETSA 3D',
        accent: '#df7a58',
        icon: 'vr-trigger',
        title: 'Stylus VR (Trigger)',
        desc: 'Tahan Trigger / Grip di ruang kosong untuk menggambar vektor.'
      },
      {
        tag: 'VR · NAVIGASI',
        accent: '#93b7be',
        icon: 'vr-joystick',
        title: 'Gerak (Joystick)',
        desc: 'Dorong analog kiri atau kanan untuk berjalan di sekitar papan.'
      }
    ];

    const cardGap = 28;
    const cardW = (W - 144 - cardGap * 3) / 4; // 343px
    const cardY = 296;
    const cardH = 540;

    cards.forEach((card, idx) => {
      const cx = 72 + idx * (cardW + cardGap);

      // Card container
      roundRect(ctx, cx, cardY, cardW, cardH, 18);
      ctx.fillStyle = 'rgba(11, 21, 18, 0.52)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 241, 231, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Top 5px colored accent bar inside card
      ctx.save();
      roundRect(ctx, cx, cardY, cardW, cardH, 18);
      ctx.clip();
      ctx.fillStyle = card.accent;
      ctx.fillRect(cx, cardY, cardW, 6);
      ctx.restore();

      // Eyebrow tag
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = card.accent;
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText(card.tag, cx + cardW / 2, cardY + 46);

      // Soft illustration backdrop box
      roundRect(ctx, cx + 26, cardY + 82, cardW - 52, 212, 14);
      ctx.fillStyle = 'rgba(25, 44, 39, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 241, 231, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Vector illustration
      drawCardIllustration(ctx, card.icon, cx + cardW / 2, cardY + 188, card.accent);

      // Card Title
      ctx.fillStyle = '#f6f1e7';
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(card.title, cx + cardW / 2, cardY + 344);

      // Card Description wrapped
      ctx.fillStyle = '#b9c6c0';
      ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
      const lines = wrapLines(ctx, card.desc, cardW - 56);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, cx + cardW / 2, cardY + 394 + li * 30);
      });
    });

    // Editorial Footer Band (leaving right area x = 1140..1528 for 3D "Mulai Tur Panduan" button)
    roundRect(ctx, 72, 876, W - 144, 114, 16);
    ctx.fillStyle = 'rgba(11, 21, 18, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 155, 82, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e7efe9';
    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Hapus coretan: tekan A / B (VR) atau tombol Hapus Coretan di panel menu.', 102, 918);

    ctx.fillStyle = '#ddb25c';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText('Pindah tab otomatis membersihkan kanvas sketsa 3D.', 102, 954);
  }

  function renderPanelHeaderCanvas(canvas, data) {
    const W = Number(data.width || 1024);
    const H = Number(data.height || 180);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = data.bg || '#142420';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = data.accent || '#ddb25c';
    ctx.fillRect(0, H - 5, W, 5);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = data.color || '#f6f1e7';
    ctx.font = '700 ' + Number(data.fontSize || 52) + 'px "Fraunces", Georgia, serif';
    ctx.fillText(data.title || '', W / 2, data.subtitle ? H * 0.40 : H * 0.5);

    if (data.subtitle) {
      ctx.fillStyle = data.subColor || '#b9c6c0';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(data.subtitle, W / 2, H * 0.74);
    }
  }

  if (typeof AFRAME !== 'undefined') {
    if (!AFRAME.components['smartboard-surface']) {
      AFRAME.registerComponent('smartboard-surface', {
        schema: {
          accentColor: { type: 'string', default: '#c89b52' },
          topColor: { type: 'string', default: '#192c27' },
          bottomColor: { type: 'string', default: '#13221e' }
        },
        init: function () {
          const applyTex = () => {
            const mesh = this.el.getObject3D('mesh');
            if (!mesh) return;
            const tex = createBoardSurfaceTexture(this.data);
            mesh.material = new THREE.MeshBasicMaterial({ map: tex });
            mesh.material.needsUpdate = true;
          };
          if (this.el.getObject3D('mesh')) applyTex();
          this.el.addEventListener('object3dset', applyTex);
        }
      });
    }

    if (!AFRAME.components['beranda-board-canvas']) {
      AFRAME.registerComponent('beranda-board-canvas', {
        init: function () {
          const canvas = document.createElement('canvas');
          renderBerandaBoardCanvas(canvas);
          const tex = new THREE.CanvasTexture(canvas);
          if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;

          const applyTex = () => {
            const mesh = this.el.getObject3D('mesh');
            if (!mesh) return;
            mesh.material = new THREE.MeshBasicMaterial({ map: tex });
            mesh.material.needsUpdate = true;
          };
          if (this.el.getObject3D('mesh')) applyTex();
          this.el.addEventListener('object3dset', applyTex);

          if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
              renderBerandaBoardCanvas(canvas);
              tex.needsUpdate = true;
            });
          }
        }
      });
    }

    if (!AFRAME.components['panel-header-canvas']) {
      AFRAME.registerComponent('panel-header-canvas', {
        schema: {
          title: { type: 'string', default: '' },
          subtitle: { type: 'string', default: '' },
          bg: { type: 'string', default: '#142420' },
          color: { type: 'string', default: '#f6f1e7' },
          subColor: { type: 'string', default: '#b9c6c0' },
          accent: { type: 'string', default: '#ddb25c' },
          fontSize: { type: 'number', default: 52 },
          width: { type: 'number', default: 1024 },
          height: { type: 'number', default: 180 }
        },
        init: function () {
          const canvas = document.createElement('canvas');
          renderPanelHeaderCanvas(canvas, this.data);
          const tex = new THREE.CanvasTexture(canvas);
          if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;

          const applyTex = () => {
            const mesh = this.el.getObject3D('mesh');
            if (!mesh) return;
            mesh.material = new THREE.MeshBasicMaterial({ map: tex });
            mesh.material.needsUpdate = true;
          };
          if (this.el.getObject3D('mesh')) applyTex();
          this.el.addEventListener('object3dset', applyTex);

          if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
              renderPanelHeaderCanvas(canvas, this.data);
              tex.needsUpdate = true;
            });
          }
        }
      });
    }
  }

  window.SmartboardUI = {
    createBoardSurfaceTexture,
    createWoodFrameTexture,
    decorateBoard
  };
})();
