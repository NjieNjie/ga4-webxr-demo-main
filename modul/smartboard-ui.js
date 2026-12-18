/*
 * Smartboard UI Builder (A-Frame + Three.js)
 * - Memberikan frame aluminium, strip LED aksen, backplate, tray spidol,
 *   penghapus papan, dan kaki stand lantai pada papan tulis 3D.
 * - Tidak menambahkan class .clickable pada elemen dekoratif agar raycaster VR
 *   dan mode gambar tetap bersih tanpa salah klik.
 */
(function () {
  'use strict';

  const textureCache = {};

  function el(tag, attrs, parent) {
    const node = document.createElement(tag);
    Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(node);
    return node;
  }

  function createBoardSurfaceTexture(opts) {
    const o = opts || {};
    const accent = o.accentColor || '#38bdf8';
    const topCol = o.topColor || '#0b1324';
    const botCol = o.bottomColor || '#0f1b33';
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

    // Subtle radial sheen near top center
    const rad = ctx.createRadialGradient(256, 96, 12, 256, 140, 320);
    rad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 512);

    // Engineering grid lines (lightweight subtle pattern)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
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

    // Precision dots at intersections
    ctx.fillStyle = 'rgba(148, 163, 184, 0.10)';
    for (let x = step; x < 512; x += step * 2) {
      for (let y = step; y < 512; y += step * 2) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Subtle inner bezel vignette
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 504);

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
    const accent = o.accentColor || '#38bdf8';
    const frameCol = o.frameColor || '#cbd5e1';
    const trimCol = o.trimColor || '#1e293b';
    const bezel = Number(o.bezel || 0.065);
    const bezelDepth = d + 0.03;

    const root = el('a-entity', { class: 'sb-chrome' }, parentEl);
    const frameMat = 'color: ' + frameCol + '; metalness: 0.35; roughness: 0.45';
    const cornerMat = 'color: #94a3b8; metalness: 0.45; roughness: 0.38';

    // Outer metallic bezel bars (4 sides)
    const outerW = w + bezel * 2;
    const outerH = h + bezel * 2;
    el('a-box', {
      position: '0 ' + (h / 2 + bezel / 2) + ' 0.005',
      width: outerW, height: bezel, depth: bezelDepth, material: frameMat
    }, root);
    el('a-box', {
      position: '0 ' + (-h / 2 - bezel / 2) + ' 0.005',
      width: outerW, height: bezel, depth: bezelDepth, material: frameMat
    }, root);
    el('a-box', {
      position: (-w / 2 - bezel / 2) + ' 0 0.005',
      width: bezel, height: h, depth: bezelDepth, material: frameMat
    }, root);
    el('a-box', {
      position: (w / 2 + bezel / 2) + ' 0 0.005',
      width: bezel, height: h, depth: bezelDepth, material: frameMat
    }, root);

    // 4 Corner caps
    const cx = w / 2 + bezel / 2;
    const cy = h / 2 + bezel / 2;
    [[-cx, cy], [cx, cy], [-cx, -cy], [cx, -cy]].forEach(([px, py]) => {
      el('a-box', {
        position: px + ' ' + py + ' 0.008',
        width: bezel + 0.012, height: bezel + 0.012, depth: bezelDepth + 0.008,
        material: cornerMat
      }, root);
    });

    // Sleek dark inner lip
    const lipThick = 0.016;
    const lipZ = d / 2 + 0.004;
    el('a-box', { position: '0 ' + (h / 2 - lipThick / 2) + ' ' + lipZ, width: w, height: lipThick, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: '0 ' + (-h / 2 + lipThick / 2) + ' ' + lipZ, width: w, height: lipThick, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: (-w / 2 + lipThick / 2) + ' 0 ' + lipZ, width: lipThick, height: h, depth: 0.012, color: trimCol }, root);
    el('a-box', { position: (w / 2 - lipThick / 2) + ' 0 ' + lipZ, width: lipThick, height: h, depth: 0.012, color: trimCol }, root);

    // Top LED accent strip
    el('a-plane', {
      position: '0 ' + (h / 2 + bezel * 0.12) + ' ' + (bezelDepth / 2 + 0.007),
      width: Math.max(0.4, w - 0.12),
      height: 0.016,
      material: 'color: ' + accent + '; emissive: ' + accent + '; emissiveIntensity: 0.55; shader: flat'
    }, root);

    // Clean solid backplate so viewing from behind looks finished
    el('a-box', {
      position: '0 0 ' + (-d / 2 - 0.008),
      width: w + 0.02, height: h + 0.02, depth: 0.016,
      color: trimCol
    }, root);

    // Optional Marker Tray + dry-erase markers & eraser
    if (o.tray) {
      const trayW = Math.min(w * 0.86, Math.max(1.1, w - 0.24));
      const trayY = -h / 2 - bezel * 0.55;
      const trayZ = d / 2 + 0.075;
      el('a-box', {
        position: '0 ' + trayY + ' ' + trayZ,
        width: trayW, height: 0.036, depth: 0.13,
        material: frameMat
      }, root);
      // Dark rubber mat inset on tray
      el('a-box', {
        position: '0 ' + (trayY + 0.019) + ' ' + (trayZ + 0.005),
        width: trayW - 0.04, height: 0.005, depth: 0.10,
        color: '#0f172a'
      }, root);

      if (o.markers) {
        const markerY = trayY + 0.032;
        const markerZ = trayZ + 0.01;
        const mColors = ['#38bdf8', '#34d399', '#f87171'];
        mColors.forEach((col, idx) => {
          const mx = -trayW * 0.24 + idx * 0.20;
          const mGroup = el('a-entity', { position: mx + ' ' + markerY + ' ' + markerZ }, root);
          el('a-cylinder', {
            rotation: '0 0 90', radius: 0.011, height: 0.13, color: '#f8fafc'
          }, mGroup);
          el('a-cylinder', {
            position: '0.055 0 0', rotation: '0 0 90', radius: 0.012, height: 0.032, color: col
          }, mGroup);
          el('a-cylinder', {
            position: '-0.068 0 0', rotation: '0 0 90', radius: 0.008, height: 0.018, color: '#1e293b'
          }, mGroup);
        });

        // Felt eraser on right side of tray
        const ex = trayW * 0.26;
        el('a-box', {
          position: ex + ' ' + (trayY + 0.038) + ' ' + markerZ,
          width: 0.15, height: 0.026, depth: 0.054, color: '#334155'
        }, root);
        el('a-box', {
          position: ex + ' ' + (trayY + 0.024) + ' ' + markerZ,
          width: 0.15, height: 0.010, depth: 0.054, color: '#020617'
        }, root);
      }
    }

    // Optional Floor Stand
    if (o.stand) {
      const boardCenterY = Number(o.boardCenterY || 1.82);
      const floorY = 0.02 - boardCenterY; // local Y of classroom rug top
      const boardBottomY = -h / 2 - bezel;
      const footH = 0.04;
      const colTopY = boardBottomY + 0.02;
      const colBotY = floorY + footH;
      const colH = Math.max(0.08, colTopY - colBotY);
      const colCenterY = (colTopY + colBotY) / 2;
      const standMat = 'color: #475569; metalness: 0.4; roughness: 0.45';
      const footMat = 'color: #1e293b; metalness: 0.25; roughness: 0.6';

      if (w >= 2.3) {
        const legX = w * 0.41;
        [-legX, legX].forEach((lx) => {
          el('a-box', {
            position: lx + ' ' + colCenterY + ' 0',
            width: 0.085, height: colH, depth: 0.085, material: standMat
          }, root);
          el('a-box', {
            position: lx + ' ' + (floorY + footH / 2) + ' 0.02',
            width: 0.15, height: footH, depth: 0.48, material: footMat
          }, root);
        });
        // Lower stabilizing crossbar
        el('a-box', {
          position: '0 ' + (floorY + footH + Math.min(0.16, colH * 0.38)) + ' 0',
          width: legX * 2, height: 0.045, depth: 0.045, material: standMat
        }, root);
      } else {
        // Single central pedestal column for side boards
        el('a-box', {
          position: '0 ' + colCenterY + ' 0',
          width: 0.11, height: colH, depth: 0.09, material: standMat
        }, root);
        el('a-box', {
          position: '0 ' + (floorY + footH / 2) + ' 0.02',
          width: Math.min(0.72, w * 0.52), height: footH, depth: 0.42, material: footMat
        }, root);
      }
    }

    return root;
  }

  if (typeof AFRAME !== 'undefined' && !AFRAME.components['smartboard-surface']) {
    AFRAME.registerComponent('smartboard-surface', {
      schema: {
        accentColor: { type: 'string', default: '#38bdf8' },
        topColor: { type: 'string', default: '#0b1324' },
        bottomColor: { type: 'string', default: '#0f1b33' }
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

  window.SmartboardUI = {
    createBoardSurfaceTexture,
    decorateBoard
  };
})();
