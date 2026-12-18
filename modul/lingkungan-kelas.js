/*
 * Lingkungan Ruang Kelas & Lab STEM XR Prosedural (A-Frame + Three.js CanvasTexture)
 * - Dibangun dari primitif ringan + tekstur prosedural tanpa file model .glb eksternal.
 * - Semua furnitur ditempatkan di luar area interaksi utama (x dalam [-4.5, 4.5], z < 1.6)
 *   sehingga tidak menghalangi papan Beranda, Modul & Kuis, maupun Plotter Grafik 5.5m.
 * - Tidak memakai class .clickable agar tidak mengganggu raycaster UI atau mode gambar.
 */
(function () {
  'use strict';

  function el(tag, attrs, parent) {
    const e = document.createElement(tag);
    Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    parent.appendChild(e);
    return e;
  }

  let texCounter = 0;
  function applyCanvasTexture(entity, canvas, opts) {
    const o = opts || {};
    canvas.id = 'kelas-tex-' + (++texCounter);
    const scene = document.querySelector('a-scene');
    const assets = (scene && scene.querySelector('a-assets')) || scene || document.body;
    assets.appendChild(canvas);

    const matAttr = {
      src: '#' + canvas.id,
      shader: o.unlit ? 'flat' : 'standard',
      side: o.side === THREE.BackSide ? 'back' : (o.side === THREE.DoubleSide ? 'double' : 'front')
    };
    if (!o.unlit) {
      matAttr.roughness = o.roughness !== undefined ? o.roughness : 0.85;
      matAttr.metalness = o.metalness || 0.05;
    }
    if (o.repeatX || o.repeatY) {
      matAttr.repeat = (o.repeatX || 1) + ' ' + (o.repeatY || 1);
    }
    entity.setAttribute('material', matAttr);
  }

  function makeSkyTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.35, '#7dd3fc');
    grad.addColorStop(0.56, '#e0f2fe');
    grad.addColorStop(0.66, '#fef3c7');
    grad.addColorStop(0.78, '#cbd5e1');
    grad.addColorStop(1.0, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Siluet gedung & pepohonan halus di luar jendela
    ctx.fillStyle = '#64748b';
    const bld = [
      [10, 315, 36, 55], [52, 295, 28, 75], [88, 325, 42, 45], [140, 285, 34, 85],
      [182, 318, 48, 52], [244, 300, 32, 70], [286, 322, 44, 48], [344, 290, 36, 80],
      [390, 315, 46, 55], [448, 302, 40, 68]
    ];
    bld.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));
    return c;
  }

  function makeClockTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      const r1 = i % 3 === 0 ? 86 : 94;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(ang) * r1, 128 + Math.sin(ang) * r1);
      ctx.lineTo(128 + Math.cos(ang) * 108, 128 + Math.sin(ang) * 108);
      ctx.lineWidth = i % 3 === 0 ? 6 : 3;
      ctx.stroke();
    }
    // Jarum jam (10:10)
    ctx.strokeStyle = '#0f172a';
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(82, 92); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(186, 82); ctx.stroke();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath(); ctx.arc(128, 128, 8, 0, Math.PI * 2); ctx.fill();
    return c;
  }

  function makePosterTexture(title, lines, accent) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 640;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#182924';
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = '#b58759';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 492, 620);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, 460, 588);

    ctx.fillStyle = '#12201c';
    ctx.fillRect(34, 34, 444, 78);
    ctx.fillStyle = accent;
    ctx.fillRect(34, 108, 444, 4);
    ctx.fillStyle = '#f6f1e7';
    ctx.font = '700 30px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 84);

    ctx.fillStyle = '#e7efe9';
    ctx.textAlign = 'left';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 46, 178 + idx * 54);
    });

    // Ilustrasi geometri ringkas di bawah poster
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 485, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(156, 485); ctx.lineTo(356, 485);
    ctx.moveTo(256, 385); ctx.lineTo(256, 585);
    ctx.stroke();
    return c;
  }

  function buildDeskSet(parent, x, z) {
    const g = el('a-entity', { position: x + ' 0 ' + z }, parent);
    // Meja belajar kayu cerah menghadap -Z (ke arah papan utama)
    el('a-box', { position: '0 0.72 0', width: 1.15, height: 0.05, depth: 0.62, color: '#deb887' }, g);
    el('a-box', { position: '0 0.57 0.24', width: 1.05, height: 0.25, depth: 0.04, color: '#c4a484' }, g);
    [[-0.50, -0.24], [0.50, -0.24], [-0.50, 0.24], [0.50, 0.24]].forEach(([lx, lz]) => {
      el('a-box', { position: lx + ' 0.35 ' + lz, width: 0.05, height: 0.70, depth: 0.05, color: '#475569' }, g);
    });
    // Buku tulis kecil di atas meja
    el('a-box', { position: '-0.18 0.755 0.02', width: 0.26, height: 0.02, depth: 0.32, rotation: '0 8 0', color: '#e2e8f0' }, g);
    el('a-box', { position: '0.18 0.755 -0.04', width: 0.18, height: 0.015, depth: 0.24, rotation: '0 -12 0', color: '#38bdf8' }, g);

    // Kursi di belakang meja (+Z)
    el('a-box', { position: '0 0.44 0.56', width: 0.48, height: 0.04, depth: 0.46, color: '#1e3a8a' }, g);
    el('a-box', { position: '0 0.70 0.77', width: 0.48, height: 0.46, depth: 0.04, color: '#1e3a8a' }, g);
    [[-0.20, 0.37], [0.20, 0.37], [-0.20, 0.75], [0.20, 0.75]].forEach(([cx, cz]) => {
      el('a-box', { position: cx + ' 0.21 ' + cz, width: 0.04, height: 0.42, depth: 0.04, color: '#64748b' }, g);
    });
  }

  function buildBookshelf(parent, x, z, rotY) {
    const s = el('a-entity', { position: x + ' 0 ' + z, rotation: '0 ' + rotY + ' 0' }, parent);
    el('a-box', { position: '0 1.05 -0.18', width: 1.5, height: 2.1, depth: 0.04, color: '#b59472' }, s);
    el('a-box', { position: '-0.73 1.05 0', width: 0.05, height: 2.1, depth: 0.38, color: '#cfa982' }, s);
    el('a-box', { position: '0.73 1.05 0', width: 0.05, height: 2.1, depth: 0.38, color: '#cfa982' }, s);

    [0.12, 0.65, 1.18, 1.72, 2.08].forEach((y) => {
      el('a-box', { position: '0 ' + y + ' 0', width: 1.46, height: 0.04, depth: 0.38, color: '#dfc19f' }, s);
    });

    const colors = ['#38bdf8', '#f87171', '#34d399', '#fbbf24', '#a78bfa', '#60a5fa'];
    [0.67, 1.20].forEach((baseY, row) => {
      for (let i = 0; i < 6; i++) {
        const bh = 0.24 + ((i + row) % 3) * 0.04;
        el('a-box', {
          position: (-0.54 + i * 0.14) + ' ' + (baseY + bh / 2 + 0.02) + ' 0.02',
          width: 0.07, height: bh, depth: 0.24, color: colors[(i + row * 2) % colors.length]
        }, s);
      }
    });
    // Kotak alat peraga mini di rak atas
    el('a-box', { position: '0.35 1.84 0', width: 0.22, height: 0.20, depth: 0.22, color: '#0284c7' }, s);
    el('a-cylinder', { position: '-0.35 1.84 0', radius: 0.09, height: 0.22, color: '#10b981' }, s);
  }

  function buildPlant(parent, x, z) {
    const p = el('a-entity', { position: x + ' 0 ' + z }, parent);
    el('a-cylinder', { position: '0 0.24 0', radius: 0.22, height: 0.48, color: '#475569' }, p);
    el('a-cylinder', { position: '0 0.49 0', radius: 0.20, height: 0.04, color: '#292524' }, p);
    el('a-cylinder', { position: '0 0.72 0', radius: 0.035, height: 0.48, color: '#5c4033' }, p);
    const leaves = [
      { pos: '0 1.05 0', r: 0.24, c: '#10b981' },
      { pos: '-0.14 0.94 0.10', r: 0.18, c: '#059669' },
      { pos: '0.15 0.92 -0.08', r: 0.18, c: '#34d399' },
      { pos: '0.04 1.18 -0.06', r: 0.16, c: '#34d399' }
    ];
    leaves.forEach((l) => el('a-dodecahedron', { position: l.pos, radius: l.r, color: l.c }, p));
  }

  function buildWindowWall(parent, sideX, rotY) {
    const w = el('a-entity', { position: sideX + ' 0 0.2', rotation: '0 ' + rotY + ' 0' }, parent);
    // Dinding bawah (kayu pucat 0..0.95m), dinding atas (krem hangat 3.45..4.6m), dan pilar tepi
    el('a-box', { position: '0 0.475 0', width: 13.8, height: 0.95, depth: 0.16, color: '#d8be9e' }, w);
    el('a-box', { position: '0 0.97 0.02', width: 13.8, height: 0.05, depth: 0.22, color: '#bfa07e' }, w);
    el('a-box', { position: '0 4.025 0', width: 13.8, height: 1.15, depth: 0.16, color: '#f3e6d5' }, w);

    // Pilar di antara 2 jendela besar
    [-5.3, 0, 5.3].forEach((px) => {
      el('a-box', { position: px + ' 2.2 0', width: 3.2, height: 2.5, depth: 0.16, color: '#f3e6d5' }, w);
    });

    // 2 Jendela besar menghadap langit luar (-2.65 dan +2.65)
    [-2.65, 2.65].forEach((wx) => {
      el('a-plane', {
        position: wx + ' 2.2 0', width: 2.1, height: 2.45,
        material: 'color: #e0f2fe; opacity: 0.22; transparent: true'
      }, w);
      el('a-box', { position: wx + ' 2.2 0.02', width: 0.05, height: 2.48, depth: 0.08, color: '#c4a482' }, w);
      el('a-box', { position: wx + ' 2.2 0.02', width: 2.14, height: 0.05, depth: 0.08, color: '#c4a482' }, w);
    });
  }

  function buildClassroom() {
    const root = document.getElementById('vr-classroom');
    if (!root || root.childElementCount) return;

    // 0. Langit 360 di luar jendela
    const sky = el('a-sky', { radius: 45 }, root);
    applyCanvasTexture(sky, makeSkyTexture(), { unlit: true, side: THREE.BackSide });

    // 1. Lantai batu abu-abu sedang di bawah seluruh ruang kelas (permukaan atas y = 0.00, di bawah karpet)
    el('a-box', {
      position: '0 -0.03 0.2', width: 14.2, height: 0.06, depth: 14.2, color: '#6b7a8f'
    }, root);

    // Karpet area belajar berada di atas lantai batu (y = 0.004 .. 0.022) agar tidak bertumpukan
    el('a-box', { position: '0 0.010 -2.1', width: 8.6, height: 0.012, depth: 5.8, color: '#d5b895' }, root);
    el('a-box', { position: '0 0.019 -2.1', width: 8.4, height: 0.006, depth: 5.6, color: '#f5e7d6' }, root);

    // 2. Dinding depan (di belakang papan Beranda & plotter pada z = -6.7)
    el('a-box', { position: '0 2.3 -6.7', width: 14, height: 4.6, depth: 0.18, color: '#efe2d0' }, root);
    el('a-box', { position: '0 0.475 -6.68', width: 13.9, height: 0.95, depth: 0.20, color: '#d8be9e' }, root);
    el('a-box', { position: '0 0.97 -6.66', width: 13.9, height: 0.05, depth: 0.22, color: '#bfa07e' }, root);
    el('a-box', { position: '0 4.28 -6.58', width: 5.4, height: 0.30, depth: 0.06, color: '#182924' }, root);
    el('a-box', { position: '0 4.44 -6.56', width: 5.48, height: 0.035, depth: 0.08, color: '#b58759' }, root);
    el('a-box', { position: '0 4.12 -6.56', width: 5.48, height: 0.035, depth: 0.08, color: '#b58759' }, root);
    el('a-box', { position: '-2.72 4.28 -6.56', width: 0.035, height: 0.35, depth: 0.08, color: '#b58759' }, root);
    el('a-box', { position: '2.72 4.28 -6.56', width: 0.035, height: 0.35, depth: 0.08, color: '#b58759' }, root);
    el('a-text', {
      value: 'LABORATORIUM BELAJAR INTERAKTIF STEM XR',
      position: '0 4.28 -6.54', align: 'center', anchor: 'center', width: 4.9, color: '#e4c37a'
    }, root);
    [-4.8, 4.8].forEach((x) => {
      el('a-box', { position: x + ' 2.5 -6.60', width: 0.14, height: 3.0, depth: 0.06, color: '#cfa982' }, root);
    });

    // 3. Dinding belakang (z = +7.1)
    el('a-box', { position: '0 2.3 7.1', width: 14, height: 4.6, depth: 0.18, color: '#f3e6d5' }, root);
    el('a-box', { position: '0 0.475 7.08', width: 13.9, height: 0.95, depth: 0.20, color: '#d8be9e' }, root);
    el('a-box', { position: '0 0.97 7.06', width: 13.9, height: 0.05, depth: 0.22, color: '#bfa07e' }, root);
    el('a-box', { position: '0 2.35 6.99', width: 4.2, height: 1.5, depth: 0.05, color: '#064e3b' }, root);
    el('a-box', { position: '0 3.13 6.98', width: 4.34, height: 0.07, depth: 0.08, color: '#b59472' }, root);
    el('a-box', { position: '0 1.57 6.98', width: 4.34, height: 0.07, depth: 0.14, color: '#b59472' }, root);
    el('a-box', { position: '-2.135 2.35 6.98', width: 0.07, height: 1.5, depth: 0.08, color: '#b59472' }, root);
    el('a-box', { position: '2.135 2.35 6.98', width: 0.07, height: 1.5, depth: 0.08, color: '#b59472' }, root);
    el('a-text', {
      value: 'AREA KARYA & CATATAN KELAS',
      position: '0 2.90 6.95', align: 'center', anchor: 'center', width: 3.4, color: '#a7f3d0'
    }, root);

    // 4. Dinding kiri & kanan dengan jendela
    buildWindowWall(root, -6.9, 90);
    buildWindowWall(root, 6.9, -90);

    // 5. Langit-langit cerah (y = 4.6) dengan balok kayu pucat & panel lampu LED
    el('a-plane', { position: '0 4.6 0.2', rotation: '90 0 0', width: 14, height: 14, color: '#faf3e8' }, root);
    [-4.2, -1.4, 1.4, 4.2].forEach((bz) => {
      el('a-box', { position: '0 4.54 ' + bz, width: 13.8, height: 0.12, depth: 0.18, color: '#d5b895' }, root);
    });
    [[-3.2, -2.8], [3.2, -2.8], [-3.2, 2.8], [3.2, 2.8]].forEach(([lx, lz]) => {
      el('a-box', { position: lx + ' 4.57 ' + lz, width: 2.2, height: 0.04, depth: 0.52, color: '#c4a482' }, root);
      el('a-plane', {
        position: lx + ' 4.545 ' + lz, rotation: '90 0 0', width: 2.0, height: 0.40,
        material: 'color: #ffffff; emissive: #fffbeb; emissiveIntensity: 0.95'
      }, root);
    });

    // 6. Jam dinding & poster edukasi di pilar dinding samping
    const clock = el('a-circle', { position: '-6.80 3.05 -0.1', rotation: '0 90 0', radius: 0.36 }, root);
    applyCanvasTexture(clock, makeClockTexture(), { unlit: true });

    const poster1 = el('a-plane', { position: '-6.80 2.35 4.8', rotation: '0 90 0', width: 1.05, height: 1.3 }, root);
    applyCanvasTexture(poster1, makePosterTexture('VEKTOR & GEOMETRI', ['|v| = akar(x^2 + y^2)', 'A . B = |A||B| cos(a)', 'y = mx + c'], '#ddb25c'), { unlit: true });

    const poster2 = el('a-plane', { position: '6.80 2.35 4.8', rotation: '0 -90 0', width: 1.05, height: 1.3 }, root);
    applyCanvasTexture(poster2, makePosterTexture('FISIKA & KIMIA', ['F = m x a   |  V = I x R', 'Ek = 0.5 x m x v^2', 'n = m / Mr  |  pH 0-14'], '#7cc2a3'), { unlit: true });

    // 7. Rak buku & tanaman hias sudut (jauh dari area kerja utama)
    buildBookshelf(root, -6.35, 0.2, 90);
    buildBookshelf(root, 6.35, 0.2, -90);
    buildPlant(root, -6.1, -5.9);
    buildPlant(root, 6.1, -5.9);
    buildPlant(root, -6.1, 6.3);
    buildPlant(root, 6.1, 6.3);

    // 8. Dua baris meja & kursi siswa di area belakang (z >= +2.5, menghadap ke depan)
    [-4.3, -1.9, 1.9, 4.3].forEach((dx) => {
      buildDeskSet(root, dx, 2.7);
      buildDeskSet(root, dx, 4.9);
    });

    // 9. Pemandangan 3D luar jendela (halaman rumput, pepohonan, bangku taman, & awan)
    buildOutdoorScenery(root);

    // 10. Daftarkan collider furnitur kelas agar tidak bisa ditembus
    if (window.XRCollider && typeof window.XRCollider.setStaticBoxes === 'function') {
      const staticBoxes = [
        { id: 'shelf-left', cx: -6.35, cz: 0.2, hx: 0.22, hz: 0.78, rotDeg: 0 },
        { id: 'shelf-right', cx: 6.35, cz: 0.2, hx: 0.22, hz: 0.78, rotDeg: 0 },
        { id: 'plant-fl', cx: -6.1, cz: -5.9, hx: 0.28, hz: 0.28, rotDeg: 0 },
        { id: 'plant-fr', cx: 6.1, cz: -5.9, hx: 0.28, hz: 0.28, rotDeg: 0 },
        { id: 'plant-bl', cx: -6.1, cz: 6.3, hx: 0.28, hz: 0.28, rotDeg: 0 },
        { id: 'plant-br', cx: 6.1, cz: 6.3, hx: 0.28, hz: 0.28, rotDeg: 0 }
      ];
      [-4.3, -1.9, 1.9, 4.3].forEach((dx, ci) => {
        [2.7, 4.9].forEach((dz, ri) => {
          staticBoxes.push({ id: 'desk-' + ri + '-' + ci, cx: dx, cz: dz, hx: 0.58, hz: 0.32, rotDeg: 0 });
          staticBoxes.push({ id: 'chair-' + ri + '-' + ci, cx: dx, cz: dz + 0.56, hx: 0.26, hz: 0.25, rotDeg: 0 });
        });
      });
      window.XRCollider.setStaticBoxes(staticBoxes);
    }
  }

  function buildOutdoorTree(parent, x, z, scale) {
    const s = scale || 1;
    const t = el('a-entity', { position: x + ' 0 ' + z }, parent);
    el('a-cylinder', { position: '0 ' + (0.9 * s) + ' 0', radius: 0.16 * s, height: 1.8 * s, color: '#6b4c35' }, t);
    el('a-dodecahedron', { position: '0 ' + (2.3 * s) + ' 0', radius: 0.92 * s, color: '#15803d' }, t);
    el('a-dodecahedron', { position: (0.45 * s) + ' ' + (2.0 * s) + ' ' + (0.28 * s), radius: 0.65 * s, color: '#16a34a' }, t);
    el('a-dodecahedron', { position: (-0.42 * s) + ' ' + (2.05 * s) + ' ' + (-0.25 * s), radius: 0.68 * s, color: '#22c55e' }, t);
    el('a-dodecahedron', { position: '0 ' + (2.9 * s) + ' 0', radius: 0.58 * s, color: '#4ade80' }, t);
  }

  function buildOutdoorScenery(root) {
    // Hamparan rumput 360 derajat mengelilingi ruang kelas (di bawah lantai kelas y = -0.045)
    el('a-plane', {
      position: '0 -0.045 0.2', rotation: '-90 0 0', width: 52, height: 52, color: '#3f7d4d'
    }, root);

    // Jalan setapak batu mengelilingi 4 sisi luar ruang kelas (kiri, kanan, depan, belakang)
    el('a-box', { position: '-8.2 -0.005 0.2', width: 2.2, height: 0.03, depth: 18.8, color: '#94a3b8' }, root);
    el('a-box', { position: '8.2 -0.005 0.2', width: 2.2, height: 0.03, depth: 18.8, color: '#94a3b8' }, root);
    el('a-box', { position: '0 -0.005 -8.0', width: 18.6, height: 0.03, depth: 2.4, color: '#94a3b8' }, root);
    el('a-box', { position: '0 -0.005 8.4', width: 18.6, height: 0.03, depth: 2.4, color: '#94a3b8' }, root);

    [-1, 1].forEach((side) => {
      // Pohon-pohon 3D terlihat dari jendela kiri & kanan
      buildOutdoorTree(root, side * 10.6, -3.5, 1.15);
      buildOutdoorTree(root, side * 12.2, -1.3, 1.35);
      buildOutdoorTree(root, side * 10.4, 2.1, 1.05);
      buildOutdoorTree(root, side * 12.5, 4.2, 1.30);
      buildOutdoorTree(root, side * 15.8, 0.2, 1.45);

      // Pohon & semak di depan (z < -9) dan belakang (z > +10)
      buildOutdoorTree(root, side * 5.2, -11.4, 1.25);
      buildOutdoorTree(root, side * 9.5, -10.8, 1.15);
      buildOutdoorTree(root, side * 5.4, 11.8, 1.25);
      buildOutdoorTree(root, side * 9.6, 11.2, 1.15);

      // Semak hijau & lampu taman di sepanjang jalan setapak
      [-2.5, 2.8].forEach((bz) => {
        el('a-dodecahedron', { position: (side * 9.5) + ' 0.45 ' + (bz - 1.2), radius: 0.55, color: '#16a34a' }, root);
        el('a-dodecahedron', { position: (side * 9.6) + ' 0.38 ' + (bz + 1.1), radius: 0.46, color: '#22c55e' }, root);
        el('a-cylinder', { position: (side * 9.1) + ' 1.35 ' + bz, radius: 0.04, height: 2.7, color: '#334155' }, root);
        el('a-sphere', {
          position: (side * 9.1) + ' 2.75 ' + bz, radius: 0.14,
          material: 'color: #fef3c7; emissive: #fde68a; emissiveIntensity: 0.8'
        }, root);
      });

      // Semak di sisi depan & belakang
      el('a-dodecahedron', { position: (side * 3.2) + ' 0.42 -9.7', radius: 0.52, color: '#16a34a' }, root);
      el('a-dodecahedron', { position: (side * 3.2) + ' 0.42 10.1', radius: 0.52, color: '#22c55e' }, root);

      // Awan rendah-poli di langit luar
      const cloud = el('a-entity', { position: (side * 22) + ' 7.2 ' + (side * -1.8) }, root);
      el('a-sphere', { position: '0 0 0', radius: 1.4, scale: '1.6 0.8 1.0', material: 'color: #f8fafc; shader: flat' }, cloud);
      el('a-sphere', { position: '1.2 -0.2 0.2', radius: 1.0, scale: '1.3 0.75 0.9', material: 'color: #f1f5f9; shader: flat' }, cloud);
      el('a-sphere', { position: '-1.2 -0.2 -0.1', radius: 1.05, scale: '1.3 0.75 0.9', material: 'color: #f1f5f9; shader: flat' }, cloud);

      // Siluet gedung kampus di kejauhan luar
      el('a-box', { position: (side * 24) + ' 2.5 -4.0', width: 4.5, height: 5.0, depth: 5.5, color: '#94a3b8' }, root);
      el('a-box', { position: (side * 25) + ' 3.4 3.5', width: 4.2, height: 6.8, depth: 4.8, color: '#7b8aa0' }, root);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildClassroom);
  } else {
    buildClassroom();
  }
})();
