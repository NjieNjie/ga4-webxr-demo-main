/*
 * Zero-Dependency 3D Collider System untuk Da Edukesion XR
 * - Circle-vs-OBB (Oriented Bounding Box) pushout di bidang XZ dengan sub-stepping
 *   agar pemain (Desktop WASD & VR Thumbstick/Roomscale) tidak bisa menembus
 *   dinding kelas, papan tulis, etalase, meja/kursi, akuarium grafik, maupun blok bangunan.
 * - Clamp ujung pena 3D (stroke-drawer) agar coretan tidak menembus dinding atau bagian belakang papan.
 * - Menggunakan hook tock() di A-Frame agar koreksi terjadi setelah kontrol gerak dan sebelum render.
 */
(function () {
  'use strict';

  const PLAYER_RADIUS = 0.32;
  const MAX_STEP = 0.14;
  const ROOM_BOUNDS = {
    minX: -6.77,
    maxX: 6.77,
    minZ: -6.55,
    maxZ: 6.95
  };

  let staticBoxes = [];
  const tabBoxes = {
    beranda: [],
    modul: [],
    grafik: [],
    bangun: []
  };
  const dynamicBoxes = {
    beranda: [],
    modul: [],
    grafik: [],
    bangun: []
  };
  let activeTab = 'beranda';
  let activeColliderComp = null;

  function normalizeBoxes(list) {
    if (!Array.isArray(list)) return [];
    return list.map((b) => {
      const deg = Number(b.rotDeg || 0);
      const rad = (deg * Math.PI) / 180;
      return {
        id: b.id || '',
        cx: Number(b.cx || 0),
        cz: Number(b.cz || 0),
        hx: Math.max(0.02, Number(b.hx || 0.1)),
        hz: Math.max(0.02, Number(b.hz || 0.1)),
        rotDeg: deg,
        cos: Math.cos(rad),
        sin: Math.sin(rad),
        blockPen: !!b.blockPen,
        minY: b.minY !== undefined ? Number(b.minY) : -Infinity,
        maxY: b.maxY !== undefined ? Number(b.maxY) : Infinity
      };
    });
  }

  function getActiveBoxes() {
    const tList = tabBoxes[activeTab] || [];
    const dList = dynamicBoxes[activeTab] || [];
    return staticBoxes.concat(tList, dList);
  }

  function pushOutOfBox(px, pz, box, radius) {
    const dx = px - box.cx;
    const dz = pz - box.cz;
    const cos = box.cos;
    const sin = box.sin;

    // World -> Box local (matching Three.js Y-rotation)
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const clx = Math.max(-box.hx, Math.min(box.hx, lx));
    const clz = Math.max(-box.hz, Math.min(box.hz, lz));

    const vx = lx - clx;
    const vz = lz - clz;
    const distSq = vx * vx + vz * vz;

    if (distSq >= radius * radius) {
      return null;
    }

    let pushX = 0;
    let pushZ = 0;
    if (distSq > 1e-10) {
      const dist = Math.sqrt(distSq);
      const pen = radius - dist;
      pushX = (vx / dist) * pen;
      pushZ = (vz / dist) * pen;
    } else {
      const ox = box.hx - Math.abs(lx);
      const oz = box.hz - Math.abs(lz);
      if (ox < oz) {
        pushX = (lx >= 0 ? 1 : -1) * (ox + radius);
      } else {
        pushZ = (lz >= 0 ? 1 : -1) * (oz + radius);
      }
    }

    // Box local -> World
    const wxPush = pushX * cos + pushZ * sin;
    const wzPush = -pushX * sin + pushZ * cos;
    return { x: px + wxPush, z: pz + wzPush };
  }

  function clampToRoom(x, z, radius) {
    const minX = ROOM_BOUNDS.minX + radius;
    const maxX = ROOM_BOUNDS.maxX - radius;
    const minZ = ROOM_BOUNDS.minZ + radius;
    const maxZ = ROOM_BOUNDS.maxZ - radius;
    const cx = Math.max(minX, Math.min(maxX, x));
    const cz = Math.max(minZ, Math.min(maxZ, z));
    return { x: cx, z: cz, clamped: cx !== x || cz !== z };
  }

  function resolveXZ(prevX, prevZ, targetX, targetZ, radius) {
    const r = radius !== undefined ? radius : PLAYER_RADIUS;
    const boxes = getActiveBoxes();
    const dx = targetX - prevX;
    const dz = targetZ - prevZ;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / MAX_STEP));
    const stepDx = dx / steps;
    const stepDz = dz / steps;

    let curX = prevX;
    let curZ = prevZ;
    let collided = false;

    for (let s = 1; s <= steps; s++) {
      curX += stepDx;
      curZ += stepDz;

      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < boxes.length; i++) {
          const pushed = pushOutOfBox(curX, curZ, boxes[i], r);
          if (pushed) {
            curX = pushed.x;
            curZ = pushed.z;
            collided = true;
          }
        }
        const roomRes = clampToRoom(curX, curZ, r);
        if (roomRes.clamped) {
          curX = roomRes.x;
          curZ = roomRes.z;
          collided = true;
        }
      }
    }

    if (Math.abs(curX - targetX) > 1e-5 || Math.abs(curZ - targetZ) > 1e-5) {
      collided = true;
    }

    return { x: curX, z: curZ, collided };
  }

  function clampPenPoint(vec3) {
    if (!vec3) return vec3;
    const penPad = 0.04;
    vec3.x = Math.max(ROOM_BOUNDS.minX + penPad, Math.min(ROOM_BOUNDS.maxX - penPad, vec3.x));
    vec3.z = Math.max(ROOM_BOUNDS.minZ + penPad, Math.min(ROOM_BOUNDS.maxZ - penPad, vec3.z));
    vec3.y = Math.max(0.03, Math.min(4.50, vec3.y));

    const boxes = getActiveBoxes();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.blockPen) continue;
      if (vec3.y < b.minY || vec3.y > b.maxY) continue;
      const pushed = pushOutOfBox(vec3.x, vec3.z, b, 0.015);
      if (pushed) {
        vec3.x = pushed.x;
        vec3.z = pushed.z;
      }
    }
    return vec3;
  }

  function setStaticBoxes(list) {
    staticBoxes = normalizeBoxes(list);
  }

  function setTabBoxes(tab, list) {
    if (!Object.prototype.hasOwnProperty.call(tabBoxes, tab)) return;
    tabBoxes[tab] = normalizeBoxes(list);
  }

  function setDynamicBoxes(tab, list) {
    if (!Object.prototype.hasOwnProperty.call(dynamicBoxes, tab)) return;
    dynamicBoxes[tab] = normalizeBoxes(list);
  }

  function isPositionClear(x, z, radius) {
    const r = radius !== undefined ? radius : PLAYER_RADIUS;
    const roomRes = clampToRoom(x, z, r);
    if (roomRes.clamped) return false;
    const boxes = getActiveBoxes();
    for (let i = 0; i < boxes.length; i++) {
      if (pushOutOfBox(x, z, boxes[i], r)) return false;
    }
    return true;
  }

  function setActiveTab(tab) {
    if (!Object.prototype.hasOwnProperty.call(tabBoxes, tab)) return;
    activeTab = tab;
    if (activeColliderComp && typeof activeColliderComp.ensureClearPosition === 'function') {
      activeColliderComp.ensureClearPosition();
    }
  }

  if (typeof AFRAME !== 'undefined' && !AFRAME.components['player-collider']) {
    AFRAME.registerComponent('player-collider', {
      schema: {
        radius: { type: 'number', default: PLAYER_RADIUS }
      },
      init: function () {
        this.camEl = document.getElementById('cam');
        this.initialized = false;
        this.lastValidX = 0;
        this.lastValidZ = 0.9;
        activeColliderComp = this;
      },
      remove: function () {
        if (activeColliderComp === this) activeColliderComp = null;
      },
      getWorldXZ: function () {
        if (!this.camEl) this.camEl = document.getElementById('cam');
        const rigPos = this.el.object3D.position;
        const camPos = this.camEl ? this.camEl.object3D.position : { x: 0, z: 0 };
        return { x: rigPos.x + camPos.x, z: rigPos.z + camPos.z };
      },
      applyCorrection: function (corrX, corrZ) {
        const scene = this.el.sceneEl;
        const inXr = !!(scene && (scene.is('vr-mode') || scene.is('ar-mode')));
        if (inXr || !this.camEl) {
          this.el.object3D.position.x += corrX;
          this.el.object3D.position.z += corrZ;
        } else {
          this.camEl.object3D.position.x += corrX;
          this.camEl.object3D.position.z += corrZ;
          const wasd = this.camEl.components && this.camEl.components['wasd-controls'];
          if (wasd && wasd.velocity) {
            if (Math.abs(corrX) > 1e-4 && wasd.velocity.x * corrX < 0) wasd.velocity.x = 0;
            if (Math.abs(corrZ) > 1e-4 && wasd.velocity.z * corrZ < 0) wasd.velocity.z = 0;
          }
        }
      },
      ensureClearPosition: function () {
        const pos = this.getWorldXZ();
        const r = this.data.radius;
        let res = resolveXZ(pos.x, pos.z, pos.x, pos.z, r);
        if (!isPositionClear(res.x, res.z, r - 0.02)) {
          // Fallback ke titik spawn aman di tengah kelas jika terjebak di tengah objek tab baru
          res = resolveXZ(0, 0.9, 0, 0.9, r);
        }
        const corrX = res.x - pos.x;
        const corrZ = res.z - pos.z;
        if (Math.abs(corrX) > 1e-5 || Math.abs(corrZ) > 1e-5) {
          this.applyCorrection(corrX, corrZ);
        }
        this.lastValidX = res.x;
        this.lastValidZ = res.z;
      },
      tock: function () {
        const pos = this.getWorldXZ();
        if (!this.initialized) {
          this.lastValidX = pos.x;
          this.lastValidZ = pos.z;
          this.initialized = true;
          return;
        }

        const res = resolveXZ(this.lastValidX, this.lastValidZ, pos.x, pos.z, this.data.radius);
        const corrX = res.x - pos.x;
        const corrZ = res.z - pos.z;

        if (res.collided && (Math.abs(corrX) > 1e-5 || Math.abs(corrZ) > 1e-5)) {
          this.applyCorrection(corrX, corrZ);
        }

        this.lastValidX = res.x;
        this.lastValidZ = res.z;
      }
    });
  }

  window.XRCollider = {
    PLAYER_RADIUS,
    ROOM_BOUNDS,
    setStaticBoxes,
    setTabBoxes,
    setDynamicBoxes,
    setActiveTab,
    resolveXZ,
    clampPenPoint,
    getActiveBoxes
  };
})();
