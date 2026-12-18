/*
 * Interactive Guided Tour & Editorial Welcome Card — Atelier Edukesion
 * - Menjelaskan tujuan aplikasi pada kunjungan pertama (tanpa mengulang otomatis sesudahnya).
 * - Tur interaktif 6 langkah yang otomatis berpindah tab 3D, menyorot bagian HUD terkait,
 *   mendukung navigasi keyboard, dan tersinkronisasi dengan panel 3D #vr-tour-panel di mode VR.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'da_edukesion_tour_seen_v1';

  const STEPS = [
    {
      tab: 'beranda',
      highlight: '#hud',
      title: 'Ruang Kelas & Papan Utama',
      body: 'Ini adalah ruang utama Da Edukesion XR. Gunakan WASD (laptop) atau Joystick (VR) untuk berjalan bebas—setiap dinding, papan tulis, dan meja sudah dilengkapi collider solid agar tidak bisa ditembus.',
      tip: 'Tekan tombol H kapan saja untuk menyembunyikan menu kiri agar papan terlihat penuh.'
    },
    {
      tab: 'beranda',
      highlight: '#hud-ink-section',
      title: 'Menggambar 3D di Ruang Bebas',
      body: 'Di sisi kiri terdapat etalase spidol hasil scan 3D (KIRI Engine) dan stylus generatif. Tahan Spasi + gerakkan mouse (atau Trigger/Grip di VR) untuk mencoret vektor 3D langsung di depan papan, lalu ubah warna & ketebalan tinta di panel kiri.',
      tip: 'Coretan otomatis tertahan di permukaan papan tulis agar tidak tembus ke belakang.'
    },
    {
      tab: 'beranda',
      highlight: '#hud-panel-beranda',
      title: 'Asisten Belajar AI Tutor',
      body: 'Papan kanan menampilkan log percakapan AI Tutor STEM offline untuk Matematika, Fisika, dan Kimia. Klik "Panggil AI Tutor" untuk bertanya lewat teks atau suara mikrofon lengkap dengan pembacaan suara (TTS) bahasa Indonesia.',
      tip: 'Coba tanyakan konsep seperti "apa itu vektor" atau "hukum Newton".'
    },
    {
      tab: 'modul',
      highlight: '#hud-panel-modul',
      title: 'Modul STEM & Latihan Soal',
      body: 'Tab Modul & Kuis menyediakan materi terstruktur Matematika, Fisika Dasar, dan Kimia Dasar lengkap dengan visual interaktif 3D, kuis pilihan ganda ber-feedback langsung, dan halaman review. Progres tersinkron antara papan 3D dan tampilan baca 2D.',
      tip: 'Klik mata pelajaran langsung pada papan 3D atau buka mode baca 2D di panel kiri.'
    },
    {
      tab: 'grafik',
      highlight: '#hud-panel-grafik',
      title: 'Visualisasi Grafik 2D & 3D',
      body: 'Plot persamaan eksplisit (y = x^2), kurva implisit (x^2 + y^2 = 4), hingga permukaan gelombang 3D (y = sin(x) * cos(z)) dalam kotak hologram berskala 1:1:1. Anda bisa menginput rumus lewat kalkulator 3D di kiri atau keyboard.',
      tip: 'Coba berjalan mengelilingi akuarium grafik untuk mengamati bentuk permukaan 3D dari berbagai sudut.'
    },
    {
      tab: 'bangun',
      highlight: '#hud-panel-bangun',
      title: 'Bangunan 3D Voxel & Headset VR',
      body: 'Rancang struktur 3D pada lahan 10x10 voxel dengan 6 bentuk arsitektur, 8 warna material, dan 3 template cepat (Rumah, Pendopo, Menara). Blok yang terpasang otomatis solid. Klik ikon pojok kanan bawah untuk masuk Fullscreen atau Headset VR (PICO 4 / Quest).',
      tip: 'Shift + Klik (laptop) atau mode Hapus untuk menghilangkan blok.'
    }
  ];

  let welcomeOpen = false;
  let tourOpen = false;
  let currentStep = 0;
  let highlightedEl = null;

  function toAsciiVR(s) {
    return String(s || '')
      .replace(/[—–]/g, '-')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/×/g, 'x')
      .replace(/[^\x0a\x20-\x7e]/g, '');
  }

  function hasSeenTour() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function markSeenTour() {
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch (_) {}
  }

  function isInXR() {
    const scene = document.querySelector('a-scene');
    return !!(scene && (scene.is('vr-mode') || scene.is('ar-mode')));
  }

  function clearHighlight() {
    if (highlightedEl) {
      highlightedEl.classList.remove('tour-highlight');
      highlightedEl = null;
    }
  }

  function applyHighlight(selector) {
    clearHighlight();
    if (!selector) return;
    const el = document.querySelector(selector);
    if (el) {
      el.classList.add('tour-highlight');
      highlightedEl = el;
    }
  }

  function ensureStyles() {
    if (document.getElementById('gt-styles')) return;
    const style = document.createElement('style');
    style.id = 'gt-styles';
    style.textContent = `
      .tour-highlight {
        outline: 2.5px solid #c65d3b !important;
        outline-offset: 4px;
        box-shadow: 0 0 0 5px rgba(198, 93, 59, 0.22), 0 12px 32px rgba(28, 25, 21, 0.16) !important;
        border-radius: 12px;
        transition: box-shadow 0.25s ease, outline-color 0.25s ease;
      }
      #tour-welcome-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 2200;
        background: rgba(24, 34, 30, 0.48);
        backdrop-filter: blur(7px);
        -webkit-backdrop-filter: blur(7px);
        align-items: center;
        justify-content: center;
        padding: 18px;
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      }
      #tour-welcome-backdrop.open { display: flex; }
      #tour-welcome-card {
        position: relative;
        width: 100%;
        max-width: 500px;
        background: #faf7f0;
        color: #1e2421;
        border: 1px solid rgba(42, 36, 30, 0.16);
        border-radius: 20px;
        padding: 26px 26px 22px;
        box-shadow: 0 26px 60px rgba(18, 26, 23, 0.34);
        box-sizing: border-box;
        animation: gtPopIn 0.24s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .gt-eyebrow {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #b45333;
        margin-bottom: 6px;
        text-transform: uppercase;
      }
      .gt-welcome-title {
        font-family: "Fraunces", Georgia, serif;
        font-size: 24px;
        font-weight: 700;
        line-height: 1.22;
        color: #182924;
        margin: 0 34px 10px 0;
      }
      .gt-welcome-body {
        font-size: 13.8px;
        line-height: 1.62;
        color: #3f4843;
        margin: 0 0 16px;
      }
      .gt-badges {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
        margin-bottom: 16px;
      }
      .gt-badge {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 10px;
        background: #f0eae0;
        border: 1px solid #e1d8c7;
        font-size: 12px;
        font-weight: 600;
        color: #24322d;
      }
      .gt-badge svg { color: #1c5245; flex-shrink: 0; }
      .gt-xr-note {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 9px 12px;
        border-radius: 10px;
        background: #eef4f1;
        border: 1px solid #cfe0d8;
        color: #1c5245;
        font-size: 12px;
        line-height: 1.45;
        margin-bottom: 18px;
      }
      .gt-xr-note svg { flex-shrink: 0; }
      .gt-welcome-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .gt-btn-primary {
        flex: 1 1 200px;
        padding: 11px 16px;
        border: none;
        border-radius: 11px;
        background: #1c5245;
        color: #faf7f0;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .gt-btn-primary:hover { background: #154137; }
      .gt-btn-primary:active { transform: scale(0.98); }
      .gt-btn-secondary {
        flex: 0 1 auto;
        padding: 11px 16px;
        border: 1px solid #d2c8b6;
        border-radius: 11px;
        background: #faf7f0;
        color: #2c3531;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .gt-btn-secondary:hover { background: #efe9dd; }
      .gt-close-x {
        position: absolute;
        top: 16px;
        right: 16px;
        width: 30px;
        height: 30px;
        border-radius: 9px;
        border: 1px solid #ddd3c2;
        background: #f2ece0;
        color: #3f4843;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .gt-close-x:hover { background: #e5dccb; color: #182924; }

      /* Floating Docked 6-Step Tour Card */
      #tour-step-card {
        display: none;
        position: fixed;
        bottom: 66px;
        right: 20px;
        z-index: 1200;
        width: 360px;
        max-width: calc(100vw - 32px);
        background: rgba(250, 247, 240, 0.96);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        color: #1e2421;
        border: 1px solid rgba(42, 36, 30, 0.16);
        border-radius: 16px;
        padding: 18px 18px 16px;
        box-shadow: 0 20px 48px rgba(24, 30, 27, 0.24);
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
        box-sizing: border-box;
      }
      #tour-step-card.open {
        display: block;
        animation: gtSlideUp 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .gt-step-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .gt-step-counter {
        font-family: "JetBrains Mono", ui-monospace, monospace;
        font-size: 11px;
        font-weight: 700;
        color: #1c5245;
        background: #e4efe9;
        padding: 3px 9px;
        border-radius: 999px;
        letter-spacing: 0.04em;
      }
      .gt-skip-btn {
        border: none;
        background: none;
        color: #6b736e;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .gt-skip-btn:hover { background: #ede6d8; color: #1e2421; }
      .gt-progress-track {
        height: 4px;
        width: 100%;
        background: #e5dccb;
        border-radius: 999px;
        overflow: hidden;
        margin-bottom: 12px;
      }
      .gt-progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #1c5245, #c65d3b);
        border-radius: 999px;
        transition: width 0.25s ease;
      }
      .gt-step-title {
        font-family: "Fraunces", Georgia, serif;
        font-size: 18px;
        font-weight: 700;
        color: #182924;
        margin: 0 0 6px;
      }
      .gt-step-body {
        font-size: 13px;
        line-height: 1.56;
        color: #3a433e;
        margin: 0 0 10px;
      }
      .gt-step-tip {
        font-size: 12px;
        line-height: 1.45;
        color: #7c4428;
        background: #f6ebe3;
        border: 1px solid #ead3c3;
        border-left: 3px solid #c65d3b;
        border-radius: 8px;
        padding: 8px 10px;
        margin-bottom: 14px;
      }
      .gt-step-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .gt-nav-btn {
        padding: 8px 14px;
        border-radius: 9px;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid #d2c8b6;
        background: #faf7f0;
        color: #2c3531;
      }
      .gt-nav-btn:hover:not(:disabled) { background: #efe9dd; }
      .gt-nav-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .gt-nav-btn.primary {
        background: #1c5245;
        border-color: #1c5245;
        color: #faf7f0;
        margin-left: auto;
      }
      .gt-nav-btn.primary:hover { background: #154137; }
      @keyframes gtPopIn {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      @keyframes gtSlideUp {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }
    `;
    document.head.appendChild(style);
  }

  function buildDom() {
    ensureStyles();

    if (!document.getElementById('tour-welcome-backdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'tour-welcome-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-labelledby', 'gt-welcome-heading');
      backdrop.innerHTML = `
        <div id="tour-welcome-card">
          <button type="button" class="gt-close-x" id="gt-welcome-close" aria-label="Tutup sambutan">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <div class="gt-eyebrow">Laboratorium Belajar WebXR</div>
          <h2 class="gt-welcome-title" id="gt-welcome-heading">Selamat Datang di Da Edukesion XR</h2>
          <p class="gt-welcome-body">
            Ruang kelas virtual berbasis WebXR untuk memahami konsep STEM secara spasial—Anda dapat menggambar vektor 3D di udara, membaca modul &amp; kuis interaktif, memplot grafik fungsi 2D/3D, serta merancang bangunan voxel 3D langsung dari laptop maupun headset VR.
          </p>
          <div class="gt-badges">
            <div class="gt-badge">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>
              <span>Sketsa Vektor 3D</span>
            </div>
            <div class="gt-badge">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              <span>Modul &amp; Kuis</span>
            </div>
            <div class="gt-badge">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
              <span>Plotter Grafik 3D</span>
            </div>
            <div class="gt-badge">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
              <span>Bangunan Voxel</span>
            </div>
          </div>
          <div class="gt-xr-note">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="10" rx="3"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/></svg>
            <span>Ikon pojok kanan bawah untuk Fullscreen atau Headset VR (PICO 4 / Quest).</span>
          </div>
          <div class="gt-welcome-actions">
            <button type="button" class="gt-btn-primary" id="gt-start-tour-btn">Mulai Tur Panduan (6 Langkah)</button>
            <button type="button" class="gt-btn-secondary" id="gt-explore-btn">Langsung Jelajahi</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) dismissWelcome();
      });
      document.getElementById('gt-welcome-close').addEventListener('click', dismissWelcome);
      document.getElementById('gt-explore-btn').addEventListener('click', dismissWelcome);
      document.getElementById('gt-start-tour-btn').addEventListener('click', () => start(0));
    }

    if (!document.getElementById('tour-step-card')) {
      const card = document.createElement('div');
      card.id = 'tour-step-card';
      card.setAttribute('role', 'region');
      card.setAttribute('aria-label', 'Tur Panduan Interaktif');
      card.innerHTML = `
        <div class="gt-step-top">
          <span class="gt-step-counter" id="gt-step-counter">LANGKAH 1 / 6</span>
          <button type="button" class="gt-skip-btn" id="gt-skip-btn">Lewati</button>
        </div>
        <div class="gt-progress-track"><div class="gt-progress-fill" id="gt-progress-fill" style="width: 16.6%;"></div></div>
        <h3 class="gt-step-title" id="gt-step-title"></h3>
        <p class="gt-step-body" id="gt-step-body"></p>
        <div class="gt-step-tip" id="gt-step-tip"></div>
        <div class="gt-step-nav">
          <button type="button" class="gt-nav-btn" id="gt-prev-btn">Kembali</button>
          <button type="button" class="gt-nav-btn primary" id="gt-next-btn">Lanjut</button>
        </div>
      `;
      document.body.appendChild(card);

      document.getElementById('gt-skip-btn').addEventListener('click', () => finish(false));
      document.getElementById('gt-prev-btn').addEventListener('click', prev);
      document.getElementById('gt-next-btn').addEventListener('click', next);
    }
  }

  function syncVRTourPanel() {
    const panel = document.getElementById('vr-tour-panel');
    if (!panel) return;
    const showVR = tourOpen && isInXR();
    panel.setAttribute('visible', showVR);
    document.querySelectorAll('.vr-tour-btn').forEach((btn) => {
      btn.classList.toggle('clickable', showVR);
    });

    if (showVR) {
      const step = STEPS[currentStep];
      const counter = document.getElementById('vr-tour-counter');
      const title = document.getElementById('vr-tour-title');
      const body = document.getElementById('vr-tour-body');
      const tip = document.getElementById('vr-tour-tip');
      const nextLbl = document.getElementById('vr-tour-next-label');
      if (counter) counter.setAttribute('value', 'LANGKAH ' + (currentStep + 1) + ' / ' + STEPS.length);
      if (title) title.setAttribute('value', toAsciiVR(step.title));
      if (body) body.setAttribute('value', toAsciiVR(step.body));
      if (tip) tip.setAttribute('value', 'Tips: ' + toAsciiVR(step.tip));
      if (nextLbl) nextLbl.setAttribute('value', currentStep === STEPS.length - 1 ? 'Selesai' : 'Lanjut >');
    }

    if (typeof window.refreshSceneRaycasters === 'function') {
      window.refreshSceneRaycasters();
    }
  }

  function renderStep() {
    const step = STEPS[currentStep];
    if (!step) return;

    if (typeof window.switchMainTab === 'function') {
      window.switchMainTab(step.tab);
    }

    if (step.highlight && step.highlight.indexOf('#hud') === 0 && typeof window.toggleHudCollapse === 'function') {
      window.toggleHudCollapse(false);
    }

    const counter = document.getElementById('gt-step-counter');
    const fill = document.getElementById('gt-progress-fill');
    const title = document.getElementById('gt-step-title');
    const body = document.getElementById('gt-step-body');
    const tip = document.getElementById('gt-step-tip');
    const prevBtn = document.getElementById('gt-prev-btn');
    const nextBtn = document.getElementById('gt-next-btn');

    if (counter) counter.textContent = 'LANGKAH ' + (currentStep + 1) + ' / ' + STEPS.length;
    if (fill) fill.style.width = (((currentStep + 1) / STEPS.length) * 100).toFixed(1) + '%';
    if (title) title.textContent = step.title;
    if (body) body.textContent = step.body;
    if (tip) tip.textContent = 'Tips: ' + step.tip;
    if (prevBtn) prevBtn.disabled = currentStep === 0;
    if (nextBtn) nextBtn.textContent = currentStep === STEPS.length - 1 ? 'Selesai' : 'Lanjut';

    const card = document.getElementById('tour-step-card');
    if (card) card.classList.toggle('open', tourOpen && !isInXR());

    applyHighlight(step.highlight);
    syncVRTourPanel();
  }

  function showWelcome() {
    buildDom();
    welcomeOpen = true;
    const backdrop = document.getElementById('tour-welcome-backdrop');
    if (backdrop) backdrop.classList.add('open');
  }

  function dismissWelcome() {
    welcomeOpen = false;
    markSeenTour();
    const backdrop = document.getElementById('tour-welcome-backdrop');
    if (backdrop) backdrop.classList.remove('open');
  }

  function start(stepIndex) {
    buildDom();
    dismissWelcome();
    currentStep = Math.max(0, Math.min(STEPS.length - 1, Number(stepIndex) || 0));
    tourOpen = true;
    renderStep();
  }

  function next() {
    if (!tourOpen) return;
    if (currentStep < STEPS.length - 1) {
      currentStep += 1;
      renderStep();
    } else {
      finish(true);
    }
  }

  function prev() {
    if (!tourOpen) return;
    if (currentStep > 0) {
      currentStep -= 1;
      renderStep();
    }
  }

  function finish(returnHome) {
    tourOpen = false;
    markSeenTour();
    clearHighlight();
    const card = document.getElementById('tour-step-card');
    if (card) card.classList.remove('open');
    syncVRTourPanel();
    if (returnHome && typeof window.switchMainTab === 'function') {
      window.switchMainTab('beranda');
    }
  }

  function dismissAll() {
    if (welcomeOpen) dismissWelcome();
    if (tourOpen) finish(false);
  }

  function init() {
    buildDom();
    const scene = document.querySelector('a-scene');
    if (scene) {
      scene.addEventListener('enter-vr', () => {
        if (welcomeOpen) dismissWelcome();
        if (tourOpen) {
          const card = document.getElementById('tour-step-card');
          if (card) card.classList.remove('open');
          syncVRTourPanel();
        }
      });
      scene.addEventListener('exit-vr', () => {
        if (tourOpen) renderStep();
        else syncVRTourPanel();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (!tourOpen && !welcomeOpen) return;
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT')) return;
      const mb = document.getElementById('mb-backdrop');
      if (mb && mb.classList.contains('open')) return;
      const sd = document.getElementById('settings-dialog');
      if (sd && sd.open) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        dismissAll();
      } else if (tourOpen && e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (tourOpen && e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      }
    });

    if (!hasSeenTour() && !isInXR()) {
      showWelcome();
    }
  }

  window.GuideTour = {
    STEPS,
    init,
    start,
    next,
    prev,
    finish,
    showWelcome,
    dismissWelcome,
    dismissAll
  };
})();
