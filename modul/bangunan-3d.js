/*
 * Builder Bangunan 3D Interaktif untuk WebXR (A-Frame + Three.js)
 * - Mode Berpasangan: Pasang (Voxel CAD snap-to-grid) & Hapus (atau Shift+Klik)
 * - 6 Bentuk Arsitektur: Kubus, Pilar, Piramida, Papan, Kubus Kaca, Bola
 * - 8 Warna Material, Undo, Kosongkan, Simpan Otomatis (localStorage), & 3 Template (Rumah, Pendopo, Menara)
 * - Mendukung Mouse (2D Desktop) & Laser Pointer VR (#right-hand / #left-hand)
 * - API publik: window.Bangunan3D
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'daEdukesion.bangunan3d.v1';
  const GRID_N = 10;     // gx, gz in [0..9] -> 5.0m x 5.0m
  const MAX_GY = 7;      // gy in [0..6] -> max tinggi 3.5m
  const STEP = 0.5;      // 0.5 m per sel voxel

  const SHAPES = [
    { id: 'kubus', label: 'Kubus', tag: 'a-box', volFactor: 1.0 },
    { id: 'pilar', label: 'Pilar', tag: 'a-cylinder', volFactor: 0.40 },
    { id: 'atap', label: 'Piramida', tag: 'a-cone', volFactor: 0.34 },
    { id: 'pelat', label: 'Papan', tag: 'a-box', volFactor: 0.36 },
    { id: 'kaca', label: 'Kubus Kaca', tag: 'a-box', volFactor: 0.96 },
    { id: 'kubah', label: 'Bola', tag: 'a-sphere', volFactor: 0.52 }
  ];

  const COLORS = [
    { hex: '#e2e8f0', name: 'Putih Beton' },
    { hex: '#475569', name: 'Abu Batu' },
    { hex: '#92400e', name: 'Coklat Kayu' },
    { hex: '#f59e0b', name: 'Kuning Amber' },
    { hex: '#ef4444', name: 'Merah Bata' },
    { hex: '#38bdf8', name: 'Biru Kaca' },
    { hex: '#22c55e', name: 'Hijau Taman' },
    { hex: '#a855f7', name: 'Ungu Aksen' }
  ];

  const SHAPE_MAP = SHAPES.reduce((acc, s) => { acc[s.id] = s; return acc; }, {});

  let mode = 'pas';          // 'pas' | 'hapus'
  let activeShape = 'kubus';
  let activeColor = '#e2e8f0';
  let vrAktif = false;
  let shiftHeld = false;

  const blocks = new Map();  // key "gx,gy,gz" -> { gx, gy, gz, shape, color, el }
  const history = [];        // undo stack of actions
  const vrButtons = [];

  let padRootEl = null;
  let padPlaneEl = null;
  let blocksContainerEl = null;
  let ghostEl = null;
  let statsVrTextEl = null;

  const uiButtonRefs = {
    mode: {},
    shape: {},
    color: {}
  };

  function cellKey(gx, gy, gz) {
    return gx + ',' + gy + ',' + gz;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function inBounds(gx, gy, gz) {
    return gx >= 0 && gx < GRID_N && gz >= 0 && gz < GRID_N && gy >= 0 && gy < MAX_GY;
  }

  function cellToLocal(gx, gy, gz, shape) {
    const x = (gx - 4.5) * STEP;
    const yOffset = shape === 'pelat' ? -0.155 : 0;
    const y = gy * STEP + STEP * 0.5 + yOffset;
    const z = (gz - 4.5) * STEP;
    return { x, y, z };
  }

  function localFloorToCell(lx, lz) {
    const gx = clamp(Math.floor(lx / STEP + GRID_N / 2), 0, GRID_N - 1);
    const gz = clamp(Math.floor(lz / STEP + GRID_N / 2), 0, GRID_N - 1);
    return { gx, gy: 0, gz };
  }

  function computeStats(blockIterable) {
    let count = 0;
    let maxLayer = 0;
    let volume = 0;
    const cellVol = STEP * STEP * STEP; // 0.125 m^3 per sel 0.5m
    for (const b of blockIterable) {
      count += 1;
      if (b.gy + 1 > maxLayer) maxLayer = b.gy + 1;
      const spec = SHAPE_MAP[b.shape] || SHAPE_MAP.kubus;
      volume += cellVol * spec.volFactor;
    }
    return {
      count,
      heightM: Number((maxLayer * STEP).toFixed(2)),
      volumeM3: Number(volume.toFixed(2))
    };
  }

  function buildPresetBlocks(presetId) {
    const list = [];
    const push = (gx, gy, gz, shape, color) => {
      if (inBounds(gx, gy, gz)) list.push({ gx, gy, gz, shape, color });
    };

    if (presetId === 'rumah') {
      // Villa Modern 2 Lantai dengan Teras Kayu, Kaca Panoramik, Balkon, & Pohon Taman
      // Jalan setapak depan & taman samping (y = 0)
      for (let z = 6; z <= 8; z++) {
        push(4, 0, z, 'pelat', '#475569');
        push(5, 0, z, 'pelat', '#475569');
      }
      push(1, 0, 5, 'kubah', '#22c55e');
      push(1, 0, 6, 'kubah', '#22c55e');
      push(7, 0, 6, 'kubah', '#22c55e');

      // Pohon rindang di halaman kanan
      push(8, 0, 3, 'pilar', '#92400e');
      push(8, 1, 3, 'pilar', '#92400e');
      for (let x = 7; x <= 9; x++) {
        for (let z = 2; z <= 4; z++) {
          push(x, 2, z, (x === 8 && z === 3) ? 'kubus' : 'kubah', '#22c55e');
        }
      }
      push(8, 3, 3, 'kubah', '#22c55e');

      // Lantai 1 bangunan utama (x = 2..6, z = 2..5 -> simetris di tengah x=4)
      for (let y = 0; y <= 1; y++) {
        for (let x = 2; x <= 6; x++) {
          for (let z = 2; z <= 5; z++) {
            const border = x === 2 || x === 6 || z === 2 || z === 5;
            if (!border) continue;
            if (x === 4 && z === 5) continue; // Pintu masuk terbuka
            const win = (z === 5 && (x === 3 || x === 5) && y === 1) ||
                        (x === 6 && (z === 3 || z === 4) && y === 1) ||
                        (x === 2 && z === 3 && y === 1);
            push(x, y, z, win ? 'kaca' : 'kubus', win ? '#38bdf8' : '#e2e8f0');
          }
        }
      }
      // Pilar teras kayu & atap kanopi depan (z = 6)
      push(2, 0, 6, 'pilar', '#92400e');
      push(2, 1, 6, 'pilar', '#92400e');
      push(6, 0, 6, 'pilar', '#92400e');
      push(6, 1, 6, 'pilar', '#92400e');
      for (let x = 2; x <= 6; x++) push(x, 2, 6, 'pelat', '#92400e');

      // Pelat dak lantai 2 (y = 2)
      for (let x = 2; x <= 6; x++) {
        for (let z = 2; z <= 5; z++) {
          const frontTrim = z === 5;
          push(x, 2, z, 'kubus', frontTrim ? '#92400e' : '#e2e8f0');
        }
      }

      // Lantai 2 studio atas (x = 2..5, z = 2..4) + pagar kaca balkon depan (z = 5)
      for (let x = 2; x <= 5; x++) {
        for (let z = 2; z <= 4; z++) {
          const border = x === 2 || x === 5 || z === 2 || z === 4;
          if (!border) continue;
          const glass = z === 4 || x === 5;
          push(x, 3, z, glass ? 'kaca' : 'kubus', glass ? '#38bdf8' : '#e2e8f0');
        }
      }
      for (let x = 2; x <= 6; x++) {
        push(x, 3, 5, x === 6 ? 'pilar' : 'kaca', x === 6 ? '#92400e' : '#38bdf8');
      }

      // Atap datar modern menjorok (y = 4) + aksen cerobong piramida
      for (let x = 1; x <= 6; x++) {
        for (let z = 1; z <= 5; z++) {
          const core = x >= 2 && x <= 5 && z >= 2 && z <= 4;
          push(x, 4, z, core ? 'kubus' : 'pelat', '#475569');
        }
      }
      push(3, 5, 3, 'atap', '#f59e0b');
    } else if (presetId === 'pendopo') {
      // Pendopo Joglo Nusantara Simetris 7x7 (pusat tepat di x=5, z=5)
      for (let x = 1; x <= 9; x++) {
        for (let z = 1; z <= 9; z++) {
          const innerStage = x >= 2 && x <= 8 && z >= 2 && z <= 8;
          push(x, 0, z, innerStage ? 'kubus' : 'pelat', innerStage ? '#92400e' : '#475569');
        }
      }
      // 4 Lentera sudut taman
      [[1, 1], [9, 1], [1, 9], [9, 9]].forEach(([x, z]) => {
        push(x, 0, z, 'kubus', '#475569');
        push(x, 1, z, 'kubah', '#f59e0b');
      });
      // 4 Soko Guru utama + ring pilar serambi jati
      const outerCols = [
        [2, 2], [5, 2], [8, 2],
        [2, 5], [8, 5],
        [2, 8], [5, 8], [8, 8]
      ];
      const innerCols = [[4, 4], [6, 4], [4, 6], [6, 6]];
      outerCols.forEach(([x, z]) => {
        push(x, 1, z, 'pilar', '#92400e');
        push(x, 2, z, 'pilar', '#92400e');
      });
      innerCols.forEach(([x, z]) => {
        push(x, 1, z, 'pilar', '#f59e0b');
        push(x, 2, z, 'pilar', '#f59e0b');
      });
      // Atap Joglo 3 tingkat mengerucut rapi ke puncak tunggal (5, 6, 5)
      for (let x = 2; x <= 8; x++) {
        for (let z = 2; z <= 8; z++) {
          const mid = x >= 3 && x <= 7 && z >= 3 && z <= 7;
          push(x, 3, z, mid ? 'kubus' : 'pelat', mid ? '#92400e' : '#ef4444');
        }
      }
      for (let x = 3; x <= 7; x++) {
        for (let z = 3; z <= 7; z++) {
          const mid = x >= 4 && x <= 6 && z >= 4 && z <= 6;
          push(x, 4, z, mid ? 'kubus' : 'pelat', '#ef4444');
        }
      }
      for (let x = 4; x <= 6; x++) {
        for (let z = 4; z <= 6; z++) {
          const center = x === 5 && z === 5;
          push(x, 5, z, center ? 'kubus' : 'pelat', center ? '#f59e0b' : '#ef4444');
        }
      }
      push(5, 6, 5, 'atap', '#f59e0b');
    } else if (presetId === 'menara') {
      // Menara Observatorium Langit Simetris (pusat x=5, z=5)
      for (let x = 2; x <= 8; x++) {
        for (let z = 2; z <= 8; z++) {
          const inner = x >= 4 && x <= 6 && z >= 4 && z <= 6;
          push(x, 0, z, inner ? 'kubus' : 'pelat', inner ? '#e2e8f0' : '#475569');
        }
      }
      // 4 Penopang pilar sudut luar
      [[3, 3], [7, 3], [3, 7], [7, 7]].forEach(([x, z]) => {
        push(x, 0, z, 'kubus', '#475569');
        push(x, 1, z, 'pilar', '#e2e8f0');
        push(x, 2, z, 'pilar', '#e2e8f0');
      });
      // Batang menara struktural + jendela kaca (y = 1..2)
      for (let y = 1; y <= 2; y++) {
        for (let x = 4; x <= 6; x++) {
          for (let z = 4; z <= 6; z++) {
            const corner = (x === 4 || x === 6) && (z === 4 || z === 6);
            if (corner) push(x, y, z, 'pilar', '#e2e8f0');
            else if (x === 5 && z === 5) push(x, y, z, 'kubus', '#475569');
            else push(x, y, z, y === 2 ? 'kaca' : 'kubus', y === 2 ? '#38bdf8' : '#e2e8f0');
          }
        }
      }
      // Dek observasi melebar (y = 3)
      for (let x = 3; x <= 7; x++) {
        for (let z = 3; z <= 7; z++) {
          const core = x >= 4 && x <= 6 && z >= 4 && z <= 6;
          const cornerPost = (x === 3 || x === 7) && (z === 3 || z === 7);
          push(x, 3, z, (core || cornerPost) ? 'kubus' : 'pelat', core ? '#e2e8f0' : (cornerPost ? '#475569' : '#38bdf8'));
        }
      }
      // Ruang kubah kaca atas (y = 4) + Lentera 4 sudut + Puncak Observatorium Bola & Antena Piramida
      for (let x = 4; x <= 6; x++) {
        for (let z = 4; z <= 6; z++) {
          const center = x === 5 && z === 5;
          push(x, 4, z, center ? 'kubus' : 'kaca', center ? '#e2e8f0' : '#38bdf8');
        }
      }
      [[3, 3], [7, 3], [3, 7], [7, 7]].forEach(([x, z]) => push(x, 4, z, 'kubah', '#f59e0b'));
      push(5, 5, 5, 'kubah', '#a855f7');
      push(5, 6, 5, 'atap', '#f59e0b');
    }

    return list;
  }

  function el(tag, attrs, parent) {
    if (typeof document === 'undefined') return null;
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach((k) => node.setAttribute(k, String(attrs[k])));
    if (parent) parent.appendChild(node);
    return node;
  }

  function addPanelText(parent, opts) {
    return el('a-text', {
      value: opts.value,
      position: opts.x + ' ' + opts.y + ' ' + (opts.z || 0.02),
      width: opts.w || 1.6,
      color: opts.color || '#f8fafc',
      align: opts.align || 'center',
      anchor: opts.anchor || 'center',
      'wrap-count': opts.wrap || 32
    }, parent);
  }

  function createBlockEntity(entry) {
    if (!blocksContainerEl) return null;
    const pos = cellToLocal(entry.gx, entry.gy, entry.gz, entry.shape);
    const attrs = {
      position: pos.x.toFixed(3) + ' ' + pos.y.toFixed(3) + ' ' + pos.z.toFixed(3),
      color: entry.color
    };

    let tag = 'a-box';
    if (entry.shape === 'pilar') {
      tag = 'a-cylinder';
      attrs.radius = '0.16';
      attrs.height = '0.50';
      attrs['segments-radial'] = '12';
      attrs.material = 'color: ' + entry.color + '; roughness: 0.55';
    } else if (entry.shape === 'atap') {
      tag = 'a-cone';
      attrs['radius-bottom'] = '0.345';
      attrs['radius-top'] = '0.01';
      attrs.height = '0.495';
      attrs['segments-radial'] = '4';
      attrs.rotation = '0 45 0';
      attrs.material = 'color: ' + entry.color + '; roughness: 0.6';
    } else if (entry.shape === 'pelat') {
      tag = 'a-box';
      attrs.width = '0.49';
      attrs.height = '0.18';
      attrs.depth = '0.49';
      attrs.material = 'color: ' + entry.color + '; roughness: 0.65';
    } else if (entry.shape === 'kaca') {
      tag = 'a-box';
      attrs.width = '0.485';
      attrs.height = '0.485';
      attrs.depth = '0.485';
      attrs.material = 'color: ' + entry.color + '; opacity: 0.48; transparent: true; roughness: 0.15; metalness: 0.25';
    } else if (entry.shape === 'kubah') {
      tag = 'a-sphere';
      attrs.radius = '0.245';
      attrs['segments-width'] = '14';
      attrs['segments-height'] = '10';
      attrs.material = 'color: ' + entry.color + '; roughness: 0.35; metalness: 0.15';
    } else {
      tag = 'a-box';
      attrs.width = '0.49';
      attrs.height = '0.49';
      attrs.depth = '0.49';
      attrs.material = 'color: ' + entry.color + '; roughness: 0.65';
    }

    const node = el(tag, attrs, blocksContainerEl);
    if (node) {
      node.dataset.cellKey = cellKey(entry.gx, entry.gy, entry.gz);
      if (vrAktif) node.classList.add('clickable');
    }
    return node;
  }

  function saveState() {
    if (typeof localStorage === 'undefined') return;
    try {
      const data = [];
      for (const b of blocks.values()) {
        data.push({ gx: b.gx, gy: b.gy, gz: b.gz, shape: b.shape, color: b.color });
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) { /* abaikan kuota localStorage penuh */ }
  }

  function loadSavedBlocks() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;
      return parsed.filter((b) => b && inBounds(b.gx, b.gy, b.gz));
    } catch (_) {
      return null;
    }
  }

  function setBlock(gx, gy, gz, shape, color, recordHistory) {
    if (!inBounds(gx, gy, gz)) return false;
    const key = cellKey(gx, gy, gz);
    const prev = blocks.get(key);
    const prevSnapshot = prev ? { gx: prev.gx, gy: prev.gy, gz: prev.gz, shape: prev.shape, color: prev.color } : null;
    if (prev && prev.el && prev.el.parentNode) {
      prev.el.parentNode.removeChild(prev.el);
    }

    const entry = { gx, gy, gz, shape: SHAPE_MAP[shape] ? shape : 'kubus', color: color || activeColor, el: null };
    entry.el = createBlockEntity(entry);
    blocks.set(key, entry);

    if (recordHistory) {
      history.push({ key, before: prevSnapshot, after: { gx, gy, gz, shape: entry.shape, color: entry.color } });
      if (history.length > 80) history.shift();
    }
    return true;
  }

  function removeBlock(gx, gy, gz, recordHistory) {
    const key = cellKey(gx, gy, gz);
    const prev = blocks.get(key);
    if (!prev) return false;
    const prevSnapshot = { gx: prev.gx, gy: prev.gy, gz: prev.gz, shape: prev.shape, color: prev.color };
    if (prev.el && prev.el.parentNode) {
      prev.el.parentNode.removeChild(prev.el);
    }
    blocks.delete(key);

    if (recordHistory) {
      history.push({ key, before: prevSnapshot, after: null });
      if (history.length > 80) history.shift();
    }
    return true;
  }

  function applySnapshotList(list, pushUndo) {
    const prevAll = [];
    if (pushUndo) {
      for (const b of blocks.values()) {
        prevAll.push({ gx: b.gx, gy: b.gy, gz: b.gz, shape: b.shape, color: b.color });
      }
    }
    for (const b of blocks.values()) {
      if (b.el && b.el.parentNode) b.el.parentNode.removeChild(b.el);
    }
    blocks.clear();

    list.forEach((item) => setBlock(item.gx, item.gy, item.gz, item.shape, item.color, false));

    if (pushUndo) {
      history.push({ batch: true, before: prevAll, after: list.slice() });
      if (history.length > 80) history.shift();
    }
    updateUI();
    saveState();
    syncBlockColliders();
    refreshRaycasters();
  }

  function syncBlockColliders() {
    if (!window.XRCollider || typeof window.XRCollider.setDynamicBoxes !== 'function') return;
    const list = [];
    for (const b of blocks.values()) {
      if (b.gy < 0 || b.gy > 3) continue;
      if (b.shape === 'pelat' && b.gy === 0) continue;
      list.push({
        id: 'voxel-' + b.gx + '-' + b.gy + '-' + b.gz,
        cx: 0.85 + (b.gx - 4.5) * STEP,
        cz: -3.15 + (b.gz - 4.5) * STEP,
        hx: 0.25,
        hz: 0.25,
        rotDeg: 0
      });
    }
    window.XRCollider.setDynamicBoxes('bangun', list);
  }

  function loadPreset(presetId) {
    const list = buildPresetBlocks(presetId);
    applySnapshotList(list, true);
    if (typeof window.playTone === 'function') window.playTone(620, 0.08);
  }

  function undo() {
    if (history.length === 0) return;
    const action = history.pop();
    if (action.batch) {
      applySnapshotList(action.before, false);
      return;
    }
    if (action.before) {
      setBlock(action.before.gx, action.before.gy, action.before.gz, action.before.shape, action.before.color, false);
    } else {
      const parts = action.key.split(',').map(Number);
      removeBlock(parts[0], parts[1], parts[2], false);
    }
    updateUI();
    saveState();
    syncBlockColliders();
    refreshRaycasters();
    if (typeof window.playTone === 'function') window.playTone(420, 0.06);
  }

  function clear() {
    if (blocks.size === 0) return;
    applySnapshotList([], true);
    if (typeof window.playTone === 'function') window.playTone(300, 0.08);
  }

  function setMode(nextMode) {
    mode = nextMode === 'hapus' ? 'hapus' : 'pas';
    updateUI();
    if (typeof window.playTone === 'function') window.playTone(540, 0.05);
  }

  function setShape(shapeId) {
    if (!SHAPE_MAP[shapeId]) return;
    activeShape = shapeId;
    if (mode !== 'pas') mode = 'pas';
    updateUI();
    if (typeof window.playTone === 'function') window.playTone(580, 0.05);
  }

  function setColor(hex) {
    if (!hex) return;
    activeColor = hex;
    if (mode !== 'pas') mode = 'pas';
    updateUI();
    if (typeof window.playTone === 'function') window.playTone(640, 0.05);
  }

  function updateUI() {
    if (typeof document === 'undefined') return;
    const stats = computeStats(blocks.values());
    const statsText = 'Blok: ' + stats.count + ' | Tinggi: ' + stats.heightM + ' m | Vol: ' + stats.volumeM3 + ' m3';

    if (statsVrTextEl) statsVrTextEl.setAttribute('value', statsText);
    const hudStats = document.getElementById('build-hud-stats');
    if (hudStats) hudStats.textContent = statsText;

    // Sinkronkan tombol 3D VR
    Object.keys(uiButtonRefs.mode).forEach((k) => {
      const btn = uiButtonRefs.mode[k];
      if (!btn) return;
      btn.setAttribute('color', k === mode ? (k === 'hapus' ? '#b43e35' : '#1f6353') : '#213630');
    });
    Object.keys(uiButtonRefs.shape).forEach((k) => {
      const btn = uiButtonRefs.shape[k];
      if (btn) btn.setAttribute('color', k === activeShape ? '#1f6353' : '#213630');
    });
    Object.keys(uiButtonRefs.color).forEach((hex) => {
      const ref = uiButtonRefs.color[hex];
      if (!ref || !ref.ring) return;
      ref.ring.setAttribute('color', hex.toLowerCase() === activeColor.toLowerCase() ? '#f6f1e7' : '#13221e');
    });

    // Sinkronkan HUD 2D HTML
    document.querySelectorAll('.build-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    document.querySelectorAll('.build-shape-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.shape === activeShape);
    });
    document.querySelectorAll('.build-color-btn').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.color || '').toLowerCase() === activeColor.toLowerCase());
    });
  }

  function buildPadGridLines(parentObj) {
    if (typeof THREE === 'undefined' || !parentObj) return;
    const half = (GRID_N * STEP) / 2; // 2.5m
    const pts = [];
    const cols = [];
    for (let i = 0; i <= GRID_N; i++) {
      const p = -half + i * STEP;
      const edge = i === 0 || i === GRID_N || i === 5;
      const r = edge ? 0.78 : 0.38;
      const g = edge ? 0.65 : 0.48;
      const b = edge ? 0.42 : 0.44;
      pts.push(p, 0.004, -half, p, 0.004, half);
      cols.push(r, g, b, r, g, b);
      pts.push(-half, 0.004, p, half, 0.004, p);
      cols.push(r, g, b, r, g, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true });
    parentObj.add(new THREE.LineSegments(geo, mat));
  }

  function resolveTargetFromIntersection(hitEl, intersection, forceDelete) {
    if (!hitEl || !intersection || !padRootEl) return null;
    if (hitEl === padPlaneEl) {
      if (forceDelete) return null;
      const pt = intersection.point.clone();
      padRootEl.object3D.worldToLocal(pt);
      const cell = localFloorToCell(pt.x, pt.z);
      return { action: 'pas', gx: cell.gx, gy: cell.gy, gz: cell.gz };
    }
    const key = hitEl.dataset && hitEl.dataset.cellKey;
    if (!key) return null;
    const parts = key.split(',').map(Number);
    const bx = parts[0], by = parts[1], bz = parts[2];

    if (forceDelete) {
      return { action: 'hapus', gx: bx, gy: by, gz: bz };
    }

    if (!intersection.face || !intersection.object) return null;
    const worldNormal = intersection.face.normal.clone().transformDirection(intersection.object.matrixWorld);
    const invPadQuat = new THREE.Quaternion();
    padRootEl.object3D.getWorldQuaternion(invPadQuat);
    invPadQuat.invert();
    worldNormal.applyQuaternion(invPadQuat);

    const ax = Math.abs(worldNormal.x);
    const ay = Math.abs(worldNormal.y);
    const az = Math.abs(worldNormal.z);

    let dx = 0, dy = 0, dz = 0;
    if (ay >= ax && ay >= az) dy = worldNormal.y >= 0 ? 1 : -1;
    else if (ax >= ay && ax >= az) dx = worldNormal.x >= 0 ? 1 : -1;
    else dz = worldNormal.z >= 0 ? 1 : -1;

    const nx = bx + dx;
    const ny = by + dy;
    const nz = bz + dz;
    if (!inBounds(nx, ny, nz)) return null;
    return { action: 'pas', gx: nx, gy: ny, gz: nz };
  }

  function findActivePadIntersection() {
    const selectors = ['#right-hand', '#left-hand', 'a-scene'];
    for (let i = 0; i < selectors.length; i++) {
      const rayOwner = document.querySelector(selectors[i]);
      const rayComp = rayOwner && rayOwner.components && rayOwner.components.raycaster;
      if (!rayComp || !rayComp.intersectedEls || rayComp.intersectedEls.length === 0) continue;
      for (let j = 0; j < rayComp.intersectedEls.length; j++) {
        const hitEl = rayComp.intersectedEls[j];
        if (hitEl === padPlaneEl || (hitEl.dataset && hitEl.dataset.cellKey)) {
          const inter = rayComp.getIntersection(hitEl);
          if (inter) return { hitEl, inter };
        }
      }
    }
    return null;
  }

  function registerPadTrackerComponent() {
    if (typeof AFRAME === 'undefined' || AFRAME.components['build-pad-tracker']) return;
    AFRAME.registerComponent('build-pad-tracker', {
      tick: function () {
        if (!ghostEl) return;
        if (!vrAktif) {
          ghostEl.setAttribute('visible', false);
          return;
        }
        const active = findActivePadIntersection();
        if (!active) {
          ghostEl.setAttribute('visible', false);
          return;
        }
        const forceDel = mode === 'hapus' || shiftHeld;
        const target = resolveTargetFromIntersection(active.hitEl, active.inter, forceDel);
        if (!target) {
          ghostEl.setAttribute('visible', false);
          return;
        }
        const pos = cellToLocal(target.gx, target.gy, target.gz, target.action === 'pas' ? activeShape : 'kubus');
        ghostEl.setAttribute('position', pos.x.toFixed(3) + ' ' + pos.y.toFixed(3) + ' ' + pos.z.toFixed(3));
        if (target.action === 'hapus') {
          ghostEl.setAttribute('material', 'color: #ef4444; opacity: 0.42; transparent: true');
          ghostEl.setAttribute('scale', '1.04 1.04 1.04');
        } else {
          ghostEl.setAttribute('material', 'color: ' + activeColor + '; opacity: 0.42; transparent: true');
          const sy = activeShape === 'pelat' ? 0.37 : 1;
          ghostEl.setAttribute('scale', '1 ' + sy + ' 1');
        }
        ghostEl.setAttribute('visible', true);
      }
    });
  }

  function handlePadClick(evt) {
    if (!vrAktif) return;
    const hitEl = evt.target;
    if (hitEl !== padPlaneEl && !(hitEl && hitEl.dataset && hitEl.dataset.cellKey)) return;
    evt.stopPropagation();

    let inter = evt.detail && evt.detail.intersection;
    if (!inter) {
      const active = findActivePadIntersection();
      if (active && active.hitEl === hitEl) inter = active.inter;
    }
    if (!inter) return;

    const mouseEvt = evt.detail && evt.detail.mouseEvent;
    const forceDel = mode === 'hapus' || shiftHeld || !!(mouseEvt && mouseEvt.shiftKey);
    const target = resolveTargetFromIntersection(hitEl, inter, forceDel);
    if (!target) return;

    let changed = false;
    if (target.action === 'hapus') {
      changed = removeBlock(target.gx, target.gy, target.gz, true);
      if (changed && typeof window.playTone === 'function') window.playTone(340, 0.05);
    } else {
      changed = setBlock(target.gx, target.gy, target.gz, activeShape, activeColor, true);
      if (changed && typeof window.playTone === 'function') window.playTone(680, 0.05);
    }

    if (changed) {
      updateUI();
      saveState();
      syncBlockColliders();
      refreshRaycasters();
    }
  }

  function makeButton(parent, opts) {
    const btn = el('a-plane', {
      position: opts.x + ' ' + opts.y + ' 0.015',
      width: opts.w,
      height: opts.h,
      color: opts.color || '#1e293b'
    }, parent);
    addPanelText(btn, {
      x: 0,
      y: 0,
      z: 0.02,
      w: opts.textW || opts.w * 2.1,
      color: opts.textColor || '#ffffff',
      value: opts.label
    });
    btn.addEventListener('click', (e) => {
      if (!vrAktif) return;
      e.stopPropagation();
      opts.onClick();
    });
    btn.addEventListener('mouseenter', () => { if (vrAktif) btn.object3D.scale.set(1.04, 1.06, 1); });
    btn.addEventListener('mouseleave', () => btn.object3D.scale.set(1, 1, 1));
    vrButtons.push(btn);
    return btn;
  }

  function buildVRStation() {
    const station = document.getElementById('vr-build-station');
    if (!station) return;
    registerPadTrackerComponent();

    // 1. Panel Kontrol 3D di sebelah kiri meja bangunan
    const panel = el('a-entity', { id: 'vr-build-panel', position: '-2.78 1.56 -2.25', rotation: '0 28 0' }, station);
    const panelBoard = el('a-entity', { position: '0 0 -0.04' }, panel);
    el('a-box', {
      width: '1.88', height: '2.22', depth: '0.08', color: '#162722',
      'smartboard-surface': 'accentColor: #c89b52'
    }, panelBoard);
    if (window.SmartboardUI && typeof window.SmartboardUI.decorateBoard === 'function') {
      window.SmartboardUI.decorateBoard(panelBoard, {
        width: 1.88, height: 2.22, depth: 0.08,
        accentColor: '#c89b52', frameColor: '#b58759', trimColor: '#2b241d',
        stand: true, boardCenterY: 1.56, tray: false
      });
    }
    if (window.XRCollider && typeof window.XRCollider.setTabBoxes === 'function') {
      window.XRCollider.setTabBoxes('bangun', [
        { id: 'bangun-panel', cx: -2.78, cz: -2.25, hx: 1.02, hz: 0.16, rotDeg: 28, blockPen: true, minY: 0.40, maxY: 2.75 }
      ]);
    }
    addPanelText(panel, { x: 0, y: 0.96, w: 2.0, color: '#e4c37a', value: 'BANGUNAN 3D (VOXEL CAD)' });
    statsVrTextEl = addPanelText(panel, { x: 0, y: 0.81, w: 1.75, color: '#86ccb0', value: 'Blok: 0 | Tinggi: 0 m | Vol: 0 m3' });

    // Baris Aksi: Pasang / Hapus / Undo / Kosong
    uiButtonRefs.mode.pas = makeButton(panel, {
      x: -0.66, y: 0.62, w: 0.42, h: 0.16, color: '#1f6353', label: '+ Pasang',
      onClick: () => setMode('pas')
    });
    uiButtonRefs.mode.hapus = makeButton(panel, {
      x: -0.22, y: 0.62, w: 0.40, h: 0.16, color: '#213630', label: 'Hapus',
      onClick: () => setMode('hapus')
    });
    makeButton(panel, {
      x: 0.22, y: 0.62, w: 0.38, h: 0.16, color: '#324841', label: 'Undo',
      onClick: () => undo()
    });
    makeButton(panel, {
      x: 0.66, y: 0.62, w: 0.42, h: 0.16, color: '#a63a33', label: 'Kosong',
      onClick: () => clear()
    });

    // Seksi Bentuk (2 baris x 3)
    addPanelText(panel, { x: 0, y: 0.44, w: 1.7, color: '#b9c6c0', value: 'Bentuk Blok 3D:' });
    SHAPES.forEach((s, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = -0.56 + col * 0.56;
      const by = 0.28 - row * 0.20;
      uiButtonRefs.shape[s.id] = makeButton(panel, {
        x: bx, y: by, w: 0.50, h: 0.15, textW: 0.88,
        color: s.id === activeShape ? '#1f6353' : '#213630', label: s.label,
        onClick: () => setShape(s.id)
      });
    });

    // Seksi Warna Material (8 swatch)
    addPanelText(panel, { x: 0, y: -0.10, w: 1.7, color: '#b9c6c0', value: 'Warna Material:' });
    COLORS.forEach((c, idx) => {
      const cx = -0.75 + idx * 0.214;
      const cy = -0.27;
      const ring = el('a-plane', { position: cx + ' ' + cy + ' 0.01', width: '0.18', height: '0.18', color: '#13221e' }, panel);
      const btn = el('a-plane', { position: cx + ' ' + cy + ' 0.02', width: '0.135', height: '0.135', color: c.hex }, panel);
      btn.addEventListener('click', (e) => {
        if (!vrAktif) return;
        e.stopPropagation();
        setColor(c.hex);
      });
      vrButtons.push(btn);
      uiButtonRefs.color[c.hex] = { ring, btn };
    });

    // Seksi Preset Contoh Bangunan
    addPanelText(panel, { x: 0, y: -0.49, w: 1.7, color: '#b9c6c0', value: 'Template Bangunan Cepat:' });
    [
      { id: 'rumah', label: 'Rumah', x: -0.56 },
      { id: 'pendopo', label: 'Pendopo', x: 0 },
      { id: 'menara', label: 'Menara', x: 0.56 }
    ].forEach((p) => {
      makeButton(panel, {
        x: p.x, y: -0.66, w: 0.50, h: 0.16, color: '#2a453d', label: p.label,
        onClick: () => loadPreset(p.id)
      });
    });

    addPanelText(panel, {
      x: 0, y: -0.92, w: 1.65, color: '#d6dfd9',
      value: 'Klik lantai/blok: Pasang atau Hapus.\nVR: Arahkan laser lalu tekan Trigger.\nLaptop: Shift + Klik untuk hapus cepat.'
    });

    // 2. Meja Lahan Konstruksi 3D (5.0m x 5.0m, 10x10 sel)
    padRootEl = el('a-entity', {
      id: 'vr-build-pad-root',
      position: '0.85 0.04 -3.15',
      'build-pad-tracker': ''
    }, station);
    el('a-box', { position: '0 -0.025 0', width: '5.22', height: '0.05', depth: '5.22', color: '#182824' }, padRootEl);
    padPlaneEl = el('a-plane', {
      id: 'vr-build-pad',
      position: '0 0.002 0',
      rotation: '-90 0 0',
      width: '5.0',
      height: '5.0',
      material: 'color: #1f302b; roughness: 0.92'
    }, padRootEl);

    const gridHolder = el('a-entity', { id: 'vr-build-grid' }, padRootEl);
    buildPadGridLines(gridHolder.object3D);

    blocksContainerEl = el('a-entity', { id: 'vr-build-blocks' }, padRootEl);
    ghostEl = el('a-box', {
      id: 'vr-build-ghost',
      width: '0.495',
      height: '0.495',
      depth: '0.495',
      visible: 'false',
      material: 'color: #38bdf8; opacity: 0.42; transparent: true'
    }, padRootEl);

    padRootEl.addEventListener('click', handlePadClick);

    // Muat tersimpan atau tampilkan preset Rumah secara default
    const saved = loadSavedBlocks();
    if (saved && saved.length > 0) {
      applySnapshotList(saved, false);
    } else {
      applySnapshotList(buildPresetBlocks('rumah'), false);
    }
  }

  function setVRActive(aktif) {
    vrAktif = !!aktif;
    vrButtons.forEach((btn) => btn.classList.toggle('clickable', vrAktif));
    if (padPlaneEl) padPlaneEl.classList.toggle('clickable', vrAktif);
    for (const b of blocks.values()) {
      if (b.el) b.el.classList.toggle('clickable', vrAktif);
    }
    if (!vrAktif && ghostEl) ghostEl.setAttribute('visible', false);
    refreshRaycasters();
  }

  function refreshRaycasters() {
    if (typeof document === 'undefined') return;
    ['a-scene', '#left-hand', '#right-hand'].forEach((sel) => {
      const e = document.querySelector(sel);
      if (e && e.components && e.components.raycaster) e.components.raycaster.refreshObjects();
    });
  }

  function init() {
    if (typeof document === 'undefined') return;
    buildVRStation();
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') shiftHeld = true; });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') shiftHeld = false; });
    const scene = document.querySelector('a-scene');
    if (scene) {
      if (scene.hasLoaded) setTimeout(refreshRaycasters, 60);
      else scene.addEventListener('loaded', () => setTimeout(refreshRaycasters, 60));
    }
  }

  const api = {
    setMode,
    setShape,
    setColor,
    loadPreset,
    undo,
    clear,
    setVRActive,
    _buildPresetBlocks: buildPresetBlocks,
    _computeStats: computeStats,
    _cellKey: cellKey
  };
  if (typeof window !== 'undefined') window.Bangunan3D = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  } else if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
