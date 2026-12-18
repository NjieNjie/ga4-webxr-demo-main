/*
 * Modul Pembelajaran: penampil materi, latihan soal, dan review.
 * - Data modul dibaca dari window.MODUL_PEMBELAJARAN (lihat modul/data/*.js).
 * - Satu state dipakai bersama oleh modal 2D (laptop/HP) dan papan 3D (VR),
 *   jadi progres di satu tampilan langsung ikut di tampilan lain.
 * - Fungsi publik tersedia di window.ModulBelajar (dipakai oleh onclick di HTML).
 */
(function () {
  'use strict';

  const MODUL = window.MODUL_PEMBELAJARAN || [];
  const STORAGE_KEY = 'modulBelajar.progress.v1';
  const HURUF = ['A', 'B', 'C', 'D', 'E', 'F'];
  if (!MODUL.length) return;

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  const S = {
    view: MODUL.length > 1 ? 'modul' : 'daftar', // 'modul' | 'daftar' | 'bab'
    m: 0,              // index modul
    b: 0,              // index bab
    aktif: null,       // kunci bab yang state soalnya sedang dipakai
    tab: 'materi',     // 'materi' | 'soal' | 'review'
    page: 0,           // bagian materi yang tampil di papan VR
    q: 0,              // index soal
    pilih: null,       // opsi yang sedang dipilih
    dicek: false,      // soal saat ini sudah dicek
    jawaban: [],       // jawaban yang sudah dicek, per soal
    petunjuk: false,
    selesai: false,
    visualAfter: {}
  };

  let progress = {};
  let vrAktif = false;
  try { progress = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (e) { progress = {}; }
  function simpanProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch (e) { /* mode privat */ }
  }

  const modul = () => MODUL[S.m];
  const bab = () => modul().bab[S.b];
  const soal = () => bab().soal[S.q];
  const kunciBab = (mi, bi) => MODUL[mi].id + '/' + MODUL[mi].bab[bi].id;
  const progBab = (mi, bi) => progress[kunciBab(mi, bi)] || null;
  const jumlahBabSelesai = (mi) => MODUL[mi].bab.filter((_, bi) => progBab(mi, bi)).length;
  const visualKunci = (i) => S.b + ':' + i;

  function skor() {
    return S.jawaban.reduce((n, a, i) => n + (a === bab().soal[i].jawaban ? 1 : 0), 0);
  }

  function pesanSkor(pct) {
    if (pct === 100) return 'Sempurna! Kamu sudah menguasai bab ini.';
    if (pct >= 80) return 'Hebat! Sedikit lagi sempurna.';
    if (pct >= 60) return 'Lumayan! Pelajari lagi pembahasan soal yang salah.';
    return 'Ayo baca ulang materinya pelan-pelan, lalu coba lagi.';
  }

  // ------------------------------------------------------------------
  // Aksi
  // ------------------------------------------------------------------
  function resetSoal() {
    S.q = 0; S.pilih = null; S.dicek = false; S.jawaban = []; S.petunjuk = false; S.selesai = false;
  }

  function buka() {
    document.getElementById('mb-backdrop').classList.add('open');
    render(true);
    const card = document.querySelector('#mb-backdrop .mb-card');
    if (card) card.focus({ preventScroll: true });
  }

  function tutup() {
    document.getElementById('mb-backdrop').classList.remove('open');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function pilihModul(i) {
    S.m = i; S.view = 'daftar';
    render(true);
  }

  function keDaftarModul() { S.view = 'modul'; render(true); }
  function keDaftarBab() { S.view = 'daftar'; render(true); }

  function bukaBab(i) {
    const kunci = kunciBab(S.m, i);
    S.b = i;
    if (S.aktif !== kunci) {
      S.aktif = kunci;
      S.page = 0;
      S.visualAfter = {};
      resetSoal();
    }
    S.view = 'bab';
    // Lanjutkan di latihan soal jika sedang setengah jalan
    S.tab = (S.jawaban.length && !S.selesai) ? 'soal' : 'materi';
    render(true);
  }

  function gantiTab(tab) { S.tab = tab; render(true); }

  function halaman(delta) {
    const n = bab().materi.length;
    const next = S.page + delta;
    if (next >= n) { gantiTab('soal'); return; }
    S.page = Math.max(0, next);
    render();
  }

  function pilihOpsi(i) {
    if (S.dicek || S.selesai) return;
    S.pilih = i;
    render();
  }

  function cekJawaban() {
    if (S.pilih === null || S.dicek || S.selesai) return;
    S.dicek = true;
    S.jawaban[S.q] = S.pilih;
    const benar = S.pilih === soal().jawaban;
    if (typeof window.playQuizSfx === 'function') window.playQuizSfx(benar);
    render();
  }

  function lanjutSoal() {
    if (!S.dicek) return;
    if (S.q < bab().soal.length - 1) {
      S.q++; S.pilih = null; S.dicek = false; S.petunjuk = false;
      render();
    } else {
      selesaiLatihan();
    }
  }

  function aksiUtamaSoal() {
    if (S.selesai) gantiTab('review');
    else if (S.dicek) lanjutSoal();
    else cekJawaban();
  }

  function selesaiLatihan() {
    S.selesai = true;
    const s = skor();
    const total = bab().soal.length;
    const lama = progBab(S.m, S.b);
    progress[kunciBab(S.m, S.b)] = { skor: s, total: total, terbaik: Math.max(s, lama ? lama.terbaik : 0) };
    simpanProgress();
    S.tab = 'review';
    render(true);
  }

  function togglePetunjuk() { S.petunjuk = !S.petunjuk; render(); }

  function ulangiSoal() { resetSoal(); S.tab = 'soal'; render(true); }

  function toggleVisual(i) {
    const k = visualKunci(i);
    const next = !S.visualAfter[k];
    S.visualAfter[k] = next;
    if (typeof window.playTone === 'function') window.playTone(next ? 523.25 : 392.0, 0.14);
    render();
  }

  function adaProgres(mi) {
    const done = mi !== undefined ? jumlahBabSelesai(mi) : Object.keys(progress).length;
    return done > 0 || S.jawaban.length > 0 || S.selesai;
  }

  function resetSemua() {
    progress = {};
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* mode privat */ }
    S.aktif = null;
    S.page = 0;
    S.tab = 'materi';
    S.visualAfter = {};
    resetSoal();
    render(true);
  }

  function babBerikutnya() {
    if (S.b < modul().bab.length - 1) bukaBab(S.b + 1);
    else keDaftarBab();
  }

  function dengarkan(teks) {
    if (typeof window.speakAI === 'function') { window.speakAI(teks); return; }
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(teks);
    u.lang = 'id-ID';
    window.speechSynthesis.speak(u);
  }

  function dengarkanBagian(i) {
    const sec = bab().materi[i];
    const bagian = [sec.judul + '.', sec.isi];
    if (sec.visualInteraktif) bagian.push('Contoh: ' + sec.visualInteraktif.sesudah.teks);
    if (sec.contoh && sec.contoh.length) {
      bagian.push((sec.visualInteraktif ? '' : 'Contoh: ') + sec.contoh.join('. '));
    }
    if (sec.tips) bagian.push('Tips: ' + sec.tips);
    dengarkan(bagian.join(' ').replace(/×/g, ' kali ').replace(/ : /g, ' dibagi ').replace(/ - /g, ' dikurangi '));
  }

  // ------------------------------------------------------------------
  // Render 2D (modal)
  // ------------------------------------------------------------------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function progressBar(label, pct) {
    return '<div class="mb-progress"><div class="mb-progress-meta"><span>' + esc(label) + '</span><span>' + pct + '%</span></div>' +
      '<div class="mb-progress-track"><div class="mb-progress-fill" style="width:' + pct + '%"></div></div></div>';
  }

  function header(badge, title, backLabel, backFn) {
    return '<div class="mb-header"><div>' +
      (backLabel ? '<button class="mb-back" onclick="ModulBelajar.' + backFn + '()">&larr; ' + esc(backLabel) + '</button><br>' : '') +
      '<span class="mb-badge">' + esc(badge) + '</span>' +
      '<h2 class="mb-title" id="mb-title">' + esc(title) + '</h2></div>' +
      '<button class="mb-close" onclick="ModulBelajar.tutup()" title="Tutup (Esc)" aria-label="Tutup">&#10005;</button></div>';
  }

  function viewModul() {
    let h = header('Modul Pembelajaran', 'Pilih Mata Pelajaran');
    h += '<div class="mb-list">';
    MODUL.forEach((m, i) => {
      const done = jumlahBabSelesai(i);
      h += '<button class="mb-item' + (done === m.bab.length ? ' done' : '') + '" onclick="ModulBelajar.pilihModul(' + i + ')">' +
        '<span class="mb-item-num">' + esc(m.singkatan.slice(0, 3)) + '</span>' +
        '<span class="mb-item-body"><span class="mb-item-title">' + esc(m.nama) + '</span>' +
        '<span class="mb-item-desc" style="display:block">' + m.bab.length + ' bab &middot; ' + esc(m.jenjang || '') + '</span></span>' +
        '<span class="mb-chip' + (done === m.bab.length ? ' done' : '') + '">' + done + '/' + m.bab.length + ' bab selesai</span></button>';
    });
    h += '</div>';
    if (adaProgres(S.m)) {
      h += '<div class="mb-actions"><button class="mb-btn-secondary" onclick="ModulBelajar.resetSemua()">Reset Progres</button></div>';
    }
    return h;
  }

  function viewDaftar() {
    const m = modul();
    const done = jumlahBabSelesai(S.m);
    let h = header('Modul ' + m.singkatan + (m.jenjang ? ' · ' + m.jenjang : ''), m.nama,
      MODUL.length > 1 ? 'Semua Modul' : '', 'keDaftarModul');
    h += progressBar(done + ' dari ' + m.bab.length + ' bab selesai', Math.round(done / m.bab.length * 100));
    h += '<div class="mb-list">';
    m.bab.forEach((b, i) => {
      const p = progBab(S.m, i);
      h += '<button class="mb-item' + (p ? ' done' : '') + '" onclick="ModulBelajar.bukaBab(' + i + ')">' +
        '<span class="mb-item-num">' + (p ? '&#10003;' : (i + 1)) + '</span>' +
        '<span class="mb-item-body"><span class="mb-item-title" style="display:block">Bab ' + (i + 1) + ': ' + esc(b.judul) + '</span>' +
        '<span class="mb-item-desc" style="display:block">' + esc(b.ringkas || '') + '</span></span>' +
        '<span class="mb-chip' + (p ? ' done' : '') + '">' + (p ? 'Skor terbaik ' + p.terbaik + '/' + p.total : 'Belum dikerjakan') + '</span></button>';
    });
    h += '</div>';
    if (adaProgres(S.m)) {
      h += '<div class="mb-actions"><button class="mb-btn-secondary" onclick="ModulBelajar.resetSemua()">Reset Progres</button></div>';
    }
    return h;
  }

  function progresBab() {
    const n = bab().soal.length;
    if (S.selesai) return ['Selesai · skor ' + skor() + '/' + n, 100];
    if (S.tab === 'materi') return ['Langkah 1 dari 3 · Materi', 10];
    if (S.tab === 'review') return ['Langkah 3 dari 3 · Review', 90];
    const dijawab = S.jawaban.length;
    return ['Langkah 2 dari 3 · Latihan soal ' + dijawab + '/' + n, 33 + Math.round(dijawab / n * 57)];
  }

  function renderVisual2D(vi, i) {
    const after = !!S.visualAfter[visualKunci(i)];
    const state = after ? vi.sesudah : vi.sebelum;
    const op = state.operator || '';
    const groupsHtml = state.kelompok.map((g, gi) => {
      const isGone = after && state.redupAkhir && gi === state.kelompok.length - 1;
      const cls = isGone ? ' gone' : (after ? ' combined' : '');
      const sep = (gi > 0 && op) ? '<span class="mb-stage-op">' + esc(op) + '</span>' : '';
      return sep + '<div class="mb-group' + cls + '">' + esc(g) + '</div>';
    }).join('');
    return '<div class="mb-stage">' +
      '<div class="mb-stage-row" aria-hidden="true">' + groupsHtml + '</div>' +
      '<div class="mb-stage-caption">' + esc(state.teks) + '</div>' +
      '<button type="button" class="mb-btn-secondary" onclick="ModulBelajar.toggleVisual(' + i + ')">' +
      (after ? '&#8617; ' : '&#10024; ') + esc(state.tombol) + '</button></div>';
  }

  function panelMateri() {
    let h = '';
    bab().materi.forEach((sec, i) => {
      h += '<div class="mb-section"><div class="mb-section-head"><h3>' + (i + 1) + '. ' + esc(sec.judul) + '</h3>' +
        '<button class="mb-listen" onclick="ModulBelajar.dengarkanBagian(' + i + ')">&#128264; Dengarkan</button></div>' +
        '<p>' + esc(sec.isi) + '</p>';
      if (sec.visualInteraktif) h += renderVisual2D(sec.visualInteraktif, i);
      else if (sec.visual) h += '<div class="mb-visual" aria-hidden="true">' + esc(sec.visual) + '</div>';
      if (sec.contoh && sec.contoh.length) {
        h += '<div class="mb-example"><div class="mb-example-label">Contoh</div>' +
          sec.contoh.map((c) => '<div class="line">' + esc(c) + '</div>').join('') + '</div>';
      }
      if (sec.tips) h += '<div class="mb-tip"><strong>Tips:</strong> ' + esc(sec.tips) + '</div>';
      h += '</div>';
    });
    return h + '<button class="mb-btn-primary" onclick="ModulBelajar.gantiTab(\'soal\')">Lanjut ke Latihan Soal &rarr;</button>';
  }

  function panelSoal() {
    const n = bab().soal.length;
    if (S.selesai) {
      return '<div class="mb-note">Latihan soal bab ini sudah selesai dengan skor <strong>' + skor() + '/' + n + '</strong>.</div>' +
        '<div class="mb-row"><button class="mb-btn-secondary" onclick="ModulBelajar.ulangiSoal()">Ulangi Latihan Soal</button>' +
        '<button class="mb-btn-primary" onclick="ModulBelajar.gantiTab(\'review\')">Lihat Review &rarr;</button></div>';
    }
    const s = soal();
    let dots = '';
    for (let i = 0; i < n; i++) {
      let c = '';
      if (i < S.jawaban.length && S.jawaban[i] !== undefined) c = S.jawaban[i] === bab().soal[i].jawaban ? 'ok' : 'bad';
      else if (i === S.q) c = 'current';
      dots += '<span class="mb-dot ' + c + '"></span>';
    }
    let h = '<div class="mb-quiz-meta"><div><div class="mb-quiz-count">SOAL ' + (S.q + 1) + ' DARI ' + n + '</div>' +
      '<div class="mb-dots">' + dots + '</div></div>' +
      (s.petunjuk ? '<button class="mb-btn-secondary" style="padding:5px 10px;font-size:12px;" onclick="ModulBelajar.togglePetunjuk()">&#128161; ' +
        (S.petunjuk ? 'Sembunyikan' : 'Petunjuk') + '</button>' : '') + '</div>';
    if (S.petunjuk && s.petunjuk) h += '<div class="mb-hint"><strong>Petunjuk:</strong> ' + esc(s.petunjuk) + '</div>';
    h += '<div class="mb-question">' + esc(s.tanya) + '</div><div class="mb-options">';
    s.opsi.forEach((o, i) => {
      let c = '';
      if (S.dicek) {
        if (i === s.jawaban) c = ' correct';
        else if (i === S.pilih) c = ' wrong';
      } else if (i === S.pilih) c = ' selected';
      h += '<button class="mb-opt' + c + '"' + (S.dicek ? ' disabled' : '') + ' onclick="ModulBelajar.pilihOpsi(' + i + ')">' +
        '<span class="mb-key">' + HURUF[i] + '</span><span>' + esc(o) + '</span></button>';
    });
    h += '</div>';
    if (S.dicek) {
      const benar = S.pilih === s.jawaban;
      h += '<div class="mb-feedback ' + (benar ? 'correct' : 'wrong') + '"><strong>' +
        (benar ? 'Benar!' : 'Belum tepat. Jawaban yang benar: ' + HURUF[s.jawaban] + ') ' + esc(s.opsi[s.jawaban])) +
        '</strong>' + esc(s.pembahasan) + '</div>';
      const last = S.q === n - 1;
      h += '<button class="mb-btn-primary" onclick="ModulBelajar.lanjutSoal()">' + (last ? 'Selesai, Lihat Review &rarr;' : 'Soal Berikutnya &rarr;') + '</button>';
    } else {
      h += '<button class="mb-btn-primary"' + (S.pilih === null ? ' disabled' : '') + ' onclick="ModulBelajar.cekJawaban()">Cek Jawaban</button>';
    }
    h += '<div style="font-size:11.5px;color:#94a3b8;text-align:center;margin-top:8px;">Pintasan: A-D atau 1-4 untuk memilih, Enter untuk cek/lanjut</div>';
    return h;
  }

  function panelReview() {
    const b = bab();
    const rangkuman = '<div class="mb-h4">Rangkuman Materi</div><ul class="mb-summary">' +
      b.rangkuman.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>';
    if (!S.selesai) {
      return '<div class="mb-note">Selesaikan latihan soal untuk melihat skor dan pembahasan setiap soal.</div>' + rangkuman +
        '<button class="mb-btn-primary" onclick="ModulBelajar.gantiTab(\'soal\')">' + (S.jawaban.length ? 'Lanjutkan Latihan Soal' : 'Mulai Latihan Soal') + ' &rarr;</button>';
    }
    const n = b.soal.length;
    const s = skor();
    const pct = Math.round(s / n * 100);
    let h = '<div class="mb-score"><div class="mb-score-num">' + s + '/' + n + '</div>' +
      '<div class="mb-score-pct">' + pct + '% benar</div><div class="mb-score-msg">' + esc(pesanSkor(pct)) + '</div></div>';
    h += rangkuman + '<div class="mb-h4">Pembahasan Soal</div>';
    b.soal.forEach((q, i) => {
      const a = S.jawaban[i];
      const ok = a === q.jawaban;
      h += '<div class="mb-review-item ' + (ok ? 'ok' : 'bad') + '"><div class="mb-review-q">' + (i + 1) + '. ' + esc(q.tanya) + '</div>' +
        '<div class="mb-review-line">Jawabanmu: <strong>' + HURUF[a] + ') ' + esc(q.opsi[a]) + '</strong> ' + (ok ? '&#9989;' : '&#10060;') + '</div>' +
        (ok ? '' : '<div class="mb-review-line">Jawaban benar: <strong>' + HURUF[q.jawaban] + ') ' + esc(q.opsi[q.jawaban]) + '</strong></div>') +
        '<div class="mb-review-expl">' + esc(q.pembahasan) + '</div></div>';
    });
    const adaLagi = S.b < modul().bab.length - 1;
    h += '<div class="mb-actions"><button class="mb-btn-secondary" onclick="ModulBelajar.ulangiSoal()">Ulangi Latihan Soal</button>' +
      '<button class="mb-btn-primary" onclick="ModulBelajar.babBerikutnya()">' +
      (adaLagi ? 'Lanjut ke Bab ' + (S.b + 2) + ' &rarr;' : 'Kembali ke Daftar Bab') + '</button></div>';
    return h;
  }

  function viewBab() {
    const m = modul();
    const b = bab();
    const [label, pct] = progresBab();
    let h = header(m.singkatan + ' · Bab ' + (S.b + 1) + ' dari ' + m.bab.length, 'Bab ' + (S.b + 1) + ': ' + b.judul, 'Daftar Bab', 'keDaftarBab');
    h += progressBar(label, pct);
    const tabs = [['materi', '1. Materi'], ['soal', '2. Latihan Soal'], ['review', '3. Review']];
    h += '<div class="mb-tabs" role="tablist">' + tabs.map(([k, t]) =>
      '<button class="mb-tab' + (S.tab === k ? ' active' : '') + '" role="tab" aria-selected="' + (S.tab === k) + '" onclick="ModulBelajar.gantiTab(\'' + k + '\')">' + t + '</button>').join('') + '</div>';
    if (S.tab === 'materi') h += panelMateri();
    else if (S.tab === 'soal') h += panelSoal();
    else h += panelReview();
    return h;
  }

  let posisiTerakhir = '';
  function render2D(scrollTop) {
    const backdrop = document.getElementById('mb-backdrop');
    if (!backdrop || !backdrop.classList.contains('open')) return;
    const card = backdrop.querySelector('.mb-card');
    const posisi = S.view + '|' + S.m + '|' + S.b + '|' + S.tab;
    const scroll = card.scrollTop;
    card.innerHTML = S.view === 'modul' ? viewModul() : S.view === 'daftar' ? viewDaftar() : viewBab();
    card.scrollTop = (scrollTop || posisi !== posisiTerakhir) ? 0 : scroll;
    posisiTerakhir = posisi;
  }

  // ------------------------------------------------------------------
  // Papan 3D (VR). Dibangun sekali, isinya diperbarui setiap render.
  // ------------------------------------------------------------------
  const W = { boardW: 2.64, boardH: 2.48 };
  const vr = { ready: false };
  const WARNA = {
    tombol: '#1e293b', aktif: '#0284c7', kembali: '#334155', utama: '#059669', mati: '#162032',
    opsi: '#162238', benar: '#059669', salah: '#dc2626'
  };

  // Font bawaan A-Frame hanya berisi karakter ASCII
  function teksVR(s) {
    return String(s)
      .replace(/×/g, 'x').replace(/÷/g, ':').replace(/[−–—]/g, '-')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
      .replace(/·/g, '-')
      .replace(/[^\x0a\x20-\x7e]/g, '')
      .replace(/ {2,}/g, ' ');
  }

  function el(tag, attrs, parent) {
    const e = document.createElement(tag);
    Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    parent.appendChild(e);
    return e;
  }

  // size = lebar satu karakter (meter); wrapCount dihitung dari lebar kotak
  function teks(parent, o) {
    return el('a-text', {
      value: '', position: o.x + ' ' + o.y + ' ' + (o.z || 0.06), width: o.w,
      'wrap-count': Math.round(o.w / o.size), color: o.color || '#e2e8f0',
      anchor: o.anchor || 'left', align: o.align || o.anchor || 'left', baseline: o.baseline || 'center'
    }, parent);
  }

  function tombol(parent, x, y, w, h, size) {
    const plane = el('a-plane', { position: x + ' ' + y + ' 0.055', width: w, height: h, color: WARNA.tombol, visible: 'false' }, parent);
    const border = el('a-plane', { position: '0 0 -0.004', width: w + 0.024, height: h + 0.024, color: '#334155' }, plane);
    const label = el('a-text', {
      value: '', position: '0 0 0.02', width: w * 0.94, 'wrap-count': Math.round(w * 0.94 / (size || 0.045)),
      align: 'center', anchor: 'center', color: '#ffffff'
    }, plane);
    const b = { plane: plane, border: border, label: label, aksi: null, tampil: false };
    plane.addEventListener('click', () => { if (b.tampil && b.aksi) b.aksi(); });
    plane.addEventListener('mouseenter', () => {
      plane.object3D.scale.set(1.025, 1.04, 1);
      border.setAttribute('color', '#38bdf8');
    });
    plane.addEventListener('mouseleave', () => {
      plane.object3D.scale.set(1, 1, 1);
      border.setAttribute('color', '#334155');
    });
    return b;
  }

  function aturTombol(b, opsi) {
    b.tampil = !!opsi;
    b.plane.setAttribute('visible', b.tampil);
    b.plane.classList.toggle('clickable', b.tampil && vrAktif);
    if (!b.tampil) { b.plane.object3D && b.plane.object3D.scale.set(1, 1, 1); return; }
    b.label.setAttribute('value', teksVR(opsi.label));
    b.label.setAttribute('color', opsi.textColor || '#ffffff');
    b.plane.setAttribute('color', opsi.color || WARNA.tombol);
    b.aksi = opsi.aksi || null;
  }

  function buildVR() {
    const board = document.getElementById('vr-modul-board');
    if (!board) return;
    const hw = W.boardW / 2;
    el('a-box', {
      width: W.boardW, height: W.boardH, depth: 0.08, color: '#0b1324',
      'smartboard-surface': 'accentColor: #10b981'
    }, board);
    if (window.SmartboardUI && typeof window.SmartboardUI.decorateBoard === 'function') {
      window.SmartboardUI.decorateBoard(board, {
        width: W.boardW, height: W.boardH, depth: 0.08,
        accentColor: '#10b981', stand: true, boardCenterY: 1.76, tray: true, markers: true
      });
    }
    el('a-plane', { position: '0 1.03 0.044', width: W.boardW - 0.08, height: 0.34, color: '#111c33' }, board);
    el('a-plane', {
      position: '0 0.858 0.048', width: W.boardW - 0.08, height: 0.01,
      material: 'color: #10b981; emissive: #10b981; emissiveIntensity: 0.45; shader: flat'
    }, board);
    if (window.XRCollider && typeof window.XRCollider.setTabBoxes === 'function') {
      window.XRCollider.setTabBoxes('modul', [
        { id: 'modul-board', cx: 0, cz: -2.55, hx: 1.42, hz: 0.16, rotDeg: 0, blockPen: true, minY: 0.45, maxY: 3.08 }
      ]);
    }

    vr.judul = teks(board, { x: -hw + 0.1, y: 1.08, w: 1.5, size: 0.06, color: '#34d399' });
    vr.status = teks(board, { x: hw - 0.1, y: 1.08, w: 1.0, size: 0.04, color: '#94a3b8', anchor: 'right' });
    vr.sub = teks(board, { x: -hw + 0.1, y: 0.95, w: 2.4, size: 0.05, color: '#f8fafc' });

    // Baris tab: [< Daftar Bab] [Materi] [Soal] [Review]
    vr.tabs = [
      tombol(board, -0.87, 0.72, 0.66, 0.18, 0.04),
      tombol(board, -0.23, 0.72, 0.54, 0.18, 0.04),
      tombol(board, 0.35, 0.72, 0.54, 0.18, 0.04),
      tombol(board, 0.93, 0.72, 0.54, 0.18, 0.04)
    ];

    // Slot daftar bab / modul
    const maxSlot = Math.min(7, Math.max(MODUL.length, ...MODUL.map((m) => m.bab.length)));
    const step = Math.min(0.27, 1.5 / maxSlot);
    vr.slots = [];
    for (let i = 0; i < maxSlot; i++) vr.slots.push(tombol(board, 0, 0.68 - i * step, 2.3, step - 0.05, 0.045));

    // Area isi materi / review
    vr.isiJudul = teks(board, { x: -hw + 0.15, y: 0.56, w: 2.3, size: 0.05, color: '#fbbf24', baseline: 'top' });
    vr.isi = teks(board, { x: -hw + 0.15, y: 0.42, w: 2.3, size: 0.044, color: '#e2e8f0', baseline: 'top' });

    // Panggung visual 3D interaktif (untuk bagian materi yang memiliki visualInteraktif)
    vr.visualStage = el('a-plane', { position: '0 -0.24 0.05', width: 2.25, height: 0.62, color: '#1e293b', visible: 'false' }, board);
    vr.visualObjs = el('a-entity', { position: '0 0.09 0.04' }, vr.visualStage);
    vr.visualCaption = teks(vr.visualStage, { x: 0, y: -0.17, z: 0.02, w: 2.1, size: 0.04, color: '#93c5fd', anchor: 'center', align: 'center', baseline: 'center' });
    vr.visualBtn = tombol(board, 0, -0.71, 1.45, 0.2, 0.042);

    // Area soal
    vr.tanya = teks(board, { x: -hw + 0.15, y: 0.56, w: 2.3, size: 0.052, color: '#ffffff', baseline: 'top' });
    vr.opsi = [
      tombol(board, -0.58, 0.04, 1.1, 0.24, 0.05),
      tombol(board, 0.58, 0.04, 1.1, 0.24, 0.05),
      tombol(board, -0.58, -0.25, 1.1, 0.24, 0.05),
      tombol(board, 0.58, -0.25, 1.1, 0.24, 0.05)
    ];
    vr.feedback = teks(board, { x: -hw + 0.15, y: -0.43, w: 2.3, size: 0.042, color: '#94a3b8', baseline: 'top' });

    // Navigasi bawah: kiri, tengah, kanan
    vr.nav = [
      tombol(board, -0.8, -1.05, 0.74, 0.22, 0.042),
      tombol(board, 0, -1.05, 0.74, 0.22, 0.042),
      tombol(board, 0.8, -1.05, 0.74, 0.22, 0.042)
    ];

    vr.ready = true;
  }

  function sembunyikanSemuaVR() {
    vr.tabs.concat(vr.slots, vr.opsi, vr.nav, [vr.visualBtn]).forEach((b) => aturTombol(b, null));
    [vr.isiJudul, vr.isi, vr.tanya, vr.feedback, vr.visualCaption].forEach((t) => t.setAttribute('value', ''));
    vr.visualStage.setAttribute('visible', 'false');
    vr.visualObjs.innerHTML = '';
  }

  function buatApelVR(p, x, y) {
    const g = el('a-entity', { position: x + ' ' + y + ' 0' }, p);
    el('a-sphere', { radius: 0.052, 'segments-width': 12, 'segments-height': 8, color: '#ef4444' }, g);
    el('a-box', { position: '0 0.058 0', width: 0.012, height: 0.03, depth: 0.012, color: '#854d0e' }, g);
    el('a-box', { position: '0.02 0.062 0', rotation: '0 0 -25', width: 0.032, height: 0.012, depth: 0.008, color: '#22c55e' }, g);
  }

  function buatBalonVR(p, x, y, color, pudar) {
    const g = el('a-entity', { position: x + ' ' + y + ' 0' }, p);
    el('a-sphere', {
      radius: 0.052, 'segments-width': 12, 'segments-height': 8, color: color,
      opacity: pudar ? 0.25 : 1, transparent: pudar ? 'true' : 'false'
    }, g);
    el('a-box', { position: '0 -0.08 0', width: 0.005, height: 0.065, depth: 0.005, color: pudar ? '#64748b' : '#e2e8f0', opacity: pudar ? 0.3 : 0.85 }, g);
  }

  function buatKueVR(p, x, y) {
    el('a-cylinder', { position: x + ' ' + y + ' 0', rotation: '90 0 0', radius: 0.034, height: 0.016, 'segments-radial': 10, color: '#d97706' }, p);
  }

  function buatPotongKueVR(p, x, y) {
    const g = el('a-entity', { position: x + ' ' + y + ' 0' }, p);
    el('a-box', { width: 0.05, height: 0.045, depth: 0.022, color: '#f472b6' }, g);
    el('a-box', { position: '0 0.024 0', width: 0.052, height: 0.012, depth: 0.024, color: '#fef3c7' }, g);
  }

  function renderVisualVR(sec, i) {
    const vi = sec.visualInteraktif;
    const after = !!S.visualAfter[visualKunci(i)];
    const state = after ? vi.sesudah : vi.sebelum;
    const p = vr.visualObjs;
    p.innerHTML = '';
    vr.visualStage.setAttribute('visible', 'true');

    if (vi.jenis === 'apel') {
      if (!after) {
        el('a-plane', { position: '-0.48 0 -0.01', width: 0.62, height: 0.22, color: '#334155' }, p);
        [-0.64, -0.48, -0.32].forEach((x) => buatApelVR(p, x, 0));
        teks(p, { x: 0, y: 0, z: 0.01, w: 1.5, size: 0.09, color: '#38bdf8', anchor: 'center', align: 'center' }).setAttribute('value', '+');
        el('a-plane', { position: '0.48 0 -0.01', width: 0.44, height: 0.22, color: '#334155' }, p);
        [0.40, 0.56].forEach((x) => buatApelVR(p, x, 0));
      } else {
        el('a-plane', { position: '0 0 -0.01', width: 1.05, height: 0.22, color: '#065f46' }, p);
        [-0.36, -0.18, 0, 0.18, 0.36].forEach((x) => buatApelVR(p, x, 0));
      }
    } else if (vi.jenis === 'balon') {
      const warnaBalon = ['#ef4444', '#f59e0b', '#38bdf8', '#a855f7', '#10b981'];
      [-0.44, -0.22, 0, 0.22, 0.44].forEach((x, idx) => {
        const terbang = after && idx >= 3;
        buatBalonVR(p, x, terbang ? 0.09 : 0.02, warnaBalon[idx], terbang);
      });
    } else if (vi.jenis === 'kue_kali') {
      if (!after) {
        [-0.66, 0, 0.66].forEach((cx) => {
          el('a-plane', { position: cx + ' 0 -0.01', width: 0.44, height: 0.22, color: '#334155' }, p);
          [cx - 0.09, cx + 0.09].forEach((x) => [0.045, -0.045].forEach((y) => buatKueVR(p, x, y)));
        });
        teks(p, { x: -0.33, y: 0, z: 0.01, w: 1.0, size: 0.08, color: '#38bdf8', anchor: 'center', align: 'center' }).setAttribute('value', '+');
        teks(p, { x: 0.33, y: 0, z: 0.01, w: 1.0, size: 0.08, color: '#38bdf8', anchor: 'center', align: 'center' }).setAttribute('value', '+');
      } else {
        el('a-plane', { position: '0 0 -0.01', width: 1.45, height: 0.22, color: '#065f46' }, p);
        for (let k = 0; k < 12; k++) buatKueVR(p, -0.55 + k * 0.10, 0);
      }
    } else if (vi.jenis === 'kue_bagi') {
      if (!after) {
        el('a-plane', { position: '0 0 -0.01', width: 1.38, height: 0.22, color: '#334155' }, p);
        for (let k = 0; k < 12; k++) buatPotongKueVR(p, -0.52 + k * 0.095, 0);
      } else {
        [-0.64, 0, 0.64].forEach((cx) => {
          el('a-plane', { position: cx + ' 0 -0.01', width: 0.48, height: 0.22, color: '#065f46' }, p);
          [-0.14, -0.045, 0.045, 0.14].forEach((dx) => buatPotongKueVR(p, cx + dx, 0));
        });
      }
    }

    const dibaca = (sec.contoh && sec.contoh.length) ? '\n(' + sec.contoh.join(' ') + ')' : '';
    vr.visualCaption.setAttribute('color', after ? '#34d399' : '#93c5fd');
    vr.visualCaption.setAttribute('value', teksVR(state.teks + dibaca));
    aturTombol(vr.visualBtn, { label: state.tombol, color: after ? '#065f46' : WARNA.aktif, aksi: () => toggleVisual(i) });
  }

  function renderVR() {
    if (!vr.ready) return;
    sembunyikanSemuaVR();
    const m = modul();
    vr.judul.setAttribute('value', teksVR('MODUL ' + (S.view === 'modul' ? 'PEMBELAJARAN' : m.singkatan)));

    if (S.view === 'modul') {
      vr.status.setAttribute('value', '');
      vr.sub.setAttribute('value', 'Pilih mata pelajaran');
      MODUL.slice(0, vr.slots.length).forEach((mm, i) => aturTombol(vr.slots[i], {
        label: mm.nama + ' (' + jumlahBabSelesai(i) + '/' + mm.bab.length + ' bab selesai)', aksi: () => pilihModul(i)
      }));
    } else if (S.view === 'daftar') {
      vr.status.setAttribute('value', teksVR(jumlahBabSelesai(S.m) + '/' + m.bab.length + ' bab selesai'));
      vr.sub.setAttribute('value', teksVR(m.nama + ' - pilih bab untuk mulai belajar'));
      m.bab.slice(0, vr.slots.length).forEach((b, i) => {
        const p = progBab(S.m, i);
        aturTombol(vr.slots[i], {
          label: 'Bab ' + (i + 1) + ': ' + b.judul + (p ? '   [skor ' + p.terbaik + '/' + p.total + ']' : ''),
          color: p ? '#065f46' : WARNA.tombol,
          aksi: () => bukaBab(i)
        });
      });
      if (MODUL.length > 1) aturTombol(vr.nav[1], { label: '< Semua Modul', color: WARNA.kembali, aksi: keDaftarModul });
      if (adaProgres(S.m)) aturTombol(vr.nav[2], { label: 'Reset Progres', color: '#7f1d1d', aksi: resetSemua });
    } else {
      renderVRBab();
    }
    segarkanRaycaster();
  }

  function renderVRBab() {
    const b = bab();
    const n = b.soal.length;
    vr.sub.setAttribute('value', teksVR('Bab ' + (S.b + 1) + ': ' + b.judul));
    aturTombol(vr.tabs[0], { label: '< Daftar Bab', color: WARNA.kembali, aksi: keDaftarBab });
    aturTombol(vr.tabs[1], { label: 'Materi', color: S.tab === 'materi' ? WARNA.aktif : WARNA.tombol, aksi: () => gantiTab('materi') });
    aturTombol(vr.tabs[2], { label: 'Soal', color: S.tab === 'soal' ? WARNA.aktif : WARNA.tombol, aksi: () => gantiTab('soal') });
    aturTombol(vr.tabs[3], { label: 'Review', color: S.tab === 'review' ? WARNA.aktif : WARNA.tombol, aksi: () => gantiTab('review') });

    if (S.tab === 'materi') {
      const sec = b.materi[S.page];
      const last = S.page === b.materi.length - 1;
      vr.status.setAttribute('value', 'Materi ' + (S.page + 1) + '/' + b.materi.length);
      vr.isiJudul.setAttribute('value', teksVR((S.page + 1) + '. ' + sec.judul));
      let isi = sec.isi;
      if (sec.visualInteraktif) {
        renderVisualVR(sec, S.page);
      } else {
        if (sec.contoh && sec.contoh.length) isi += '\n\nContoh:\n' + sec.contoh.map((c) => '- ' + c).join('\n');
        if (sec.tips) isi += '\n\nTips: ' + sec.tips;
      }
      vr.isi.setAttribute('value', teksVR(isi));
      if (S.page > 0) aturTombol(vr.nav[0], { label: '< Sebelumnya', aksi: () => halaman(-1) });
      aturTombol(vr.nav[1], { label: 'Dengarkan', color: '#0284c7', aksi: () => dengarkanBagian(S.page) });
      aturTombol(vr.nav[2], { label: last ? 'Mulai Soal >' : 'Berikutnya >', color: last ? WARNA.utama : WARNA.aktif, aksi: () => halaman(1) });
    } else if (S.tab === 'soal') {
      if (S.selesai) {
        vr.status.setAttribute('value', 'Soal selesai');
        vr.isi.setAttribute('value', teksVR('Latihan soal bab ini sudah selesai dengan skor ' + skor() + '/' + n + '.\n\nBuka Review untuk melihat pembahasan, atau ulangi latihan soal.'));
        aturTombol(vr.nav[0], { label: 'Ulangi Soal', aksi: ulangiSoal });
        aturTombol(vr.nav[2], { label: 'Lihat Review >', color: WARNA.utama, aksi: () => gantiTab('review') });
        return;
      }
      const s = soal();
      vr.status.setAttribute('value', 'Soal ' + (S.q + 1) + '/' + n + ' - benar ' + skor());
      vr.tanya.setAttribute('value', teksVR(s.tanya));
      s.opsi.slice(0, 4).forEach((o, i) => {
        let color = WARNA.opsi;
        if (S.dicek) {
          if (i === s.jawaban) color = WARNA.benar;
          else if (i === S.pilih) color = WARNA.salah;
        } else if (i === S.pilih) color = WARNA.aktif;
        aturTombol(vr.opsi[i], { label: HURUF[i] + ')  ' + o, color: color, aksi: () => pilihOpsi(i) });
      });
      if (S.dicek) {
        const benar = S.pilih === s.jawaban;
        vr.feedback.setAttribute('color', benar ? '#34d399' : '#fca5a5');
        vr.feedback.setAttribute('value', teksVR((benar ? 'Benar! ' : 'Belum tepat. Jawaban benar: ' + HURUF[s.jawaban] + ') ' + s.opsi[s.jawaban] + '.\n') + s.pembahasan));
        const last = S.q === n - 1;
        aturTombol(vr.nav[2], { label: last ? 'Lihat Review >' : 'Berikutnya >', color: WARNA.aktif, aksi: lanjutSoal });
      } else {
        if (S.petunjuk && s.petunjuk) {
          vr.feedback.setAttribute('color', '#fde68a');
          vr.feedback.setAttribute('value', teksVR('Petunjuk: ' + s.petunjuk));
        } else {
          vr.feedback.setAttribute('color', '#94a3b8');
          vr.feedback.setAttribute('value', S.pilih === null ? 'Pilih salah satu jawaban, lalu tekan Cek Jawaban.' : 'Jawaban dipilih. Tekan Cek Jawaban.');
        }
        if (s.petunjuk) aturTombol(vr.nav[0], { label: S.petunjuk ? 'Tutup Petunjuk' : 'Petunjuk', color: '#92400e', textColor: '#fef3c7', aksi: togglePetunjuk });
        aturTombol(vr.nav[2], { label: 'Cek Jawaban', color: S.pilih === null ? WARNA.mati : WARNA.utama, textColor: S.pilih === null ? '#64748b' : '#ffffff', aksi: cekJawaban });
      }
    } else {
      vr.status.setAttribute('value', 'Review');
      let isi = '';
      if (S.selesai) {
        const s = skor();
        const pct = Math.round(s / n * 100);
        const salah = b.soal.map((q, i) => (S.jawaban[i] === q.jawaban ? null : i + 1)).filter(Boolean);
        vr.isiJudul.setAttribute('value', 'Skor: ' + s + '/' + n + ' (' + pct + '%)');
        isi = pesanSkor(pct) + (salah.length ? ' Soal yang perlu dipelajari lagi: ' + salah.join(', ') + '.' : '') + '\n\n';
      } else {
        vr.isiJudul.setAttribute('value', 'Rangkuman');
        isi = 'Selesaikan latihan soal untuk melihat skor.\n\n';
      }
      isi += 'Rangkuman:\n' + b.rangkuman.map((r) => '- ' + r).join('\n');
      vr.isi.setAttribute('value', teksVR(isi));
      if (S.selesai) {
        aturTombol(vr.nav[0], { label: 'Ulangi Soal', aksi: ulangiSoal });
        const adaLagi = S.b < modul().bab.length - 1;
        aturTombol(vr.nav[2], { label: adaLagi ? 'Bab Berikutnya >' : 'Daftar Bab', color: WARNA.utama, aksi: babBerikutnya });
      } else {
        aturTombol(vr.nav[2], { label: 'Mulai Soal >', color: WARNA.utama, aksi: () => gantiTab('soal') });
      }
    }
  }

  let refreshTimer = null;
  function segarkanRaycaster() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      ['a-scene', '#left-hand', '#right-hand'].forEach((sel) => {
        const e = document.querySelector(sel);
        if (e && e.components && e.components.raycaster) e.components.raycaster.refreshObjects();
      });
    }, 0);
  }

  function render(scrollTop) {
    render2D(scrollTop);
    renderVR();
  }

  // ------------------------------------------------------------------
  // Keyboard (hanya saat modal terbuka). Capture agar tombol tidak ikut
  // menggerakkan kamera (WASD) atau menggambar (Spasi) di belakang modal.
  // ------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    const backdrop = document.getElementById('mb-backdrop');
    if (!backdrop || !backdrop.classList.contains('open')) return;
    e.stopPropagation();
    if (e.key === 'Escape') { tutup(); return; }
    if (S.view !== 'bab' || S.tab !== 'soal' || S.selesai) return;
    const map = { a: 0, '1': 0, b: 1, '2': 1, c: 2, '3': 2, d: 3, '4': 3 };
    const k = e.key.toLowerCase();
    if (k in map && map[k] < soal().opsi.length) {
      pilihOpsi(map[k]);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // cegah tombol yang sedang fokus ikut terklik
      aksiUtamaSoal();
    }
  }, true);

  // ------------------------------------------------------------------
  // Init
  // ------------------------------------------------------------------
  function setVRActive(aktif) {
    vrAktif = !!aktif;
    renderVR();
    segarkanRaycaster();
  }

  function init() {
    buildVR();
    renderVR();
  }

  window.ModulBelajar = {
    buka, tutup, pilihModul, keDaftarModul, keDaftarBab, bukaBab, gantiTab, halaman,
    pilihOpsi, cekJawaban, lanjutSoal, togglePetunjuk, ulangiSoal, resetSemua, babBerikutnya, dengarkanBagian, toggleVisual,
    setVRActive
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
