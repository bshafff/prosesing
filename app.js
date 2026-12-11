// ========== APP BOOTSTRAP ==========
const VIEW_FILES = {
  'home': 'home.html',
  'lks': 'lks.html',
  'dashboard': 'dashboard-panen.html',
  'dash-mika': 'dashboard-mika.html',
  'dash-estimasi': 'dashboard-estimasi.html',
  'panen': 'rekap-panen.html',
  'kemasan': 'stok-mika.html',
  'hyoshii': 'hyoshii.html',
  'backup': 'backup.html',
  'presentasi': 'presentasi.html'
};

async function loadAllViews() {
  const container = document.getElementById('app-container');
  if (!container) {
    console.error('[VIEW] Container #app-container tidak ditemukan!');
    return;
  }
  const entries = Object.entries(VIEW_FILES);
  console.log('[VIEW] Loading', entries.length, 'file:', entries.map(e => e[1]).join(', '));

  const results = await Promise.allSettled(entries.map(([_, f]) =>
    fetch('./' + f, { cache: 'no-store' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then(t => ({ file: f, text: t }))
      .catch(e => ({ file: f, error: e.message }))
  ));

  const texts = results.map(r => {
    if (r.status === 'fulfilled' && r.value.error) {
      console.error('[VIEW] Gagal:', r.value.file, r.value.error);
      return `<div class="card" style="color:#dc2626;padding:1rem;">Gagal load <b>${r.value.file}</b>: ${r.value.error}</div>`;
    }
    if (r.status === 'fulfilled') return r.value.text;
    console.error('[VIEW] Promise rejected:', r.reason);
    return '';
  });

  container.innerHTML = texts.join('\n');
  console.log('[VIEW] Container sekarang punya', container.innerHTML.length, 'karakter');
}

// Bersihkan query ?v=... dari URL setelah update
if (window.location.search.includes('v=')) {
  window.history.replaceState(null, '', window.location.pathname + window.location.hash);
}

// ========== UI: sapaan beranda & bottom nav ==========
function setHomeGreeting() {
  const now = new Date();
  const h = now.getHours();
  const sapa = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
  const g = document.getElementById('home-greet');
  const d = document.getElementById('home-date');
  if (g) g.textContent = sapa + '!';
  if (d) d.textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

const NAV_MAP = { 'dash-mika': 'dashboard', 'dash-estimasi': 'dashboard' };
function syncBottomNav(viewId) {
  const key = NAV_MAP[viewId] || viewId;
  const items = document.querySelectorAll('#bottom-nav .bn-item');
  let hit = false;
  items.forEach(b => { if (b.dataset.nav === key) hit = true; });
  items.forEach(b => b.classList.toggle('active', b.dataset.nav === (hit ? key : 'home')));
}
(function wrapOpenModule() {
  const orig = window.openModule;
  if (typeof orig !== 'function') return;
  window.openModule = function (id) {
    const r = orig.apply(this, arguments);
    try { syncBottomNav(id); document.body.dataset.view = id; } catch (e) {}
    return r;
  };
})();

async function initApp() {
  console.log('[BOOT] AWB Init');

  // 1. Load semua views dulu (WAJIB jalan pertama)
  await loadAllViews();

   setHomeGreeting();
  syncBottomNav('home');
  document.body.dataset.view = 'home';

  // 2. Set default tanggal
  const today = todayLocal();
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('lks-tanggal', today);
  setVal('panen-tgl', today);
  setVal('kemasan-tgl', today);
  setVal('filter-bulan-kemasan', today.substring(0, 7));
  setVal('dashboard-bulan', today.substring(0, 7));
  setVal('mika-bulan', today.substring(0, 7));
  setVal('minggu-bulan', today.substring(0, 7));
  setVal('laporan-harian-tgl', today);

   // --- TAMBAHAN UNTUK DEFAULT GRAFIK TREN REJECT ---
  // Menghitung tanggal 30 hari yang lalu
  const date30DaysAgo = new Date();
  date30DaysAgo.setDate(date30DaysAgo.getDate() - 30);
  const ymd30 = todayLocal(date30DaysAgo);
  
  // Isi otomatis filter dari & sampai untuk Grafik Tren Reject
  setVal('reject-chart-dari', ymd30);
  setVal('reject-chart-sampai', today);

  // Isi otomatis filter dari & sampai untuk Tabel Detail Reject (BARU)
  setVal('detail-reject-dari', ymd30);
  setVal('detail-reject-sampai', today);

  // 3. Init render data
  try { renderTableLks(); } catch (e) { console.warn('renderTableLks:', e); }
  try { renderTablePanen(); } catch (e) { console.warn('renderTablePanen:', e); }
  try { initEstimasi(); renderEstimasi(); } catch (e) { console.warn('initEstimasi:', e); }
  try { initBackup(); } catch (e) { console.warn('initBackup:', e); }
  try { initHyoshii(); } catch (e) { console.warn('initHyoshii:', e); }
  try { loadPanenForDate(); } catch (e) { console.warn('loadPanenForDate:', e); }
  try { recalculateStockKemasan(); } catch (e) { console.warn('recalculateStockKemasan:', e); }
  try { renderKemasanForms(); } catch (e) { console.warn('renderKemasanForms:', e); }
  
  // TAMBAHKAN INI: Agar saat pertama buka, data dari rekap panen langsung ditarik
  try { autoFillFromPanen(true); } catch (e) { console.warn('autoFillFromPanen:', e); }
  
  try { renderKemasanTables(); } catch (e) { console.warn('renderKemasanTables:', e); }
  
  // Ini akan otomatis merender Dashboard beserta Tabel Detail Reject di dalamnya
  try { updateDashboard(); } catch (e) { console.warn('updateDashboard:', e); }
  
  // 4. Sync & version
  updateSyncStatus();
  migrateExistingLocalData();
  checkVersion(false);
  startVersionCheckInterval();

  // 5. Init back button handler
  __initBackHandler();

  // 6. SELALU TAMPILKAN WELCOME SCREEN SAAT DIBUKA
  console.log('[BOOT] Menampilkan welcome screen');
  showWelcomeScreen();
  
  // Jalankan auto sync di background jika user sudah pernah connect sebelumnya
  if (isWelcomed()) {
    autoBootSync();
  }

  // 7. Register SW
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW gagal:', err));
  }
}

window.addEventListener('DOMContentLoaded', initApp);


// ========== UI v2: pengaturan, tabel kartu, chip, sub-tab ==========
function openSettings() {
  const s = document.getElementById('settings-sheet');
  if (s) { s.classList.add('show'); s.setAttribute('aria-hidden', 'false'); }
}
function closeSettings() {
  const s = document.getElementById('settings-sheet');
  if (s) { s.classList.remove('show'); s.setAttribute('aria-hidden', 'true'); }
}
function toggleDashFilter(btn) {
  const p = document.getElementById('dash-settings');
  if (!p) return;
  const open = p.classList.toggle('open');
  document.querySelectorAll('#dash-chips .chip').forEach(c => c.classList.remove('active'));
  if (open && btn) btn.classList.add('active');
}

// core.js mengisi teks status & tombol update; di sini hanya disalin/diberi tanda
function initUiV2() {
  const st = document.getElementById('sync-status');
  const mirror = () => {
    const t = document.getElementById('sheet-sync-text');
    const txt = (st && st.textContent.trim()) || '-';
    if (t) t.textContent = txt;
    if (st) st.title = txt;
  };
  if (st) new MutationObserver(mirror).observe(st, { childList: true, characterData: true, subtree: true });
  mirror();

  const ub = document.getElementById('updateBtn'), mb = document.getElementById('menuBtn');
  if (ub && mb) new MutationObserver(() => mb.classList.toggle('has-update', ub.classList.contains('available')))
    .observe(ub, { attributes: true, attributeFilter: ['class'] });

  const app = document.getElementById('app-container');
  if (app) {
    let tm;
    new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(labelAllTables, 80); })
      .observe(app, { childList: true, subtree: true });
  }
  labelAllTables();

  // hasil hitung negatif -> merah
  setInterval(() => {
    if (document.hidden) return;
    document.querySelectorAll('.view.active input[readonly]').forEach(i => {
      const v = parseFloat(String(i.value).replace(',', '.'));
      i.classList.toggle('is-neg', !isNaN(v) && v < 0);
    });
  }, 600);
}

// Isi data-label tiap sel dari header tabel (mendukung colspan/rowspan) untuk tampilan kartu di HP
function labelTable(t) {
  const rows = t.tHead ? [...t.tHead.rows] : [];
  if (!rows.length) return;
  const lab = [], occ = [];
  rows.forEach((r, ri) => {
    let c = 0; occ[ri] = occ[ri] || [];
    [...r.cells].forEach(th => {
      while (occ[ri][c]) c++;
      const cs = th.colSpan || 1, rs = th.rowSpan || 1, txt = th.textContent.trim();
      for (let i = 0; i < cs; i++) {
        lab[c + i] = lab[c + i] || [];
        if (txt && !lab[c + i].includes(txt)) lab[c + i].push(txt);
        for (let j = 0; j < rs; j++) { occ[ri + j] = occ[ri + j] || []; occ[ri + j][c + i] = 1; }
      }
      c += cs;
    });
  });
  const names = lab.map(x => (x || []).join(' · '));
  [...t.tBodies, t.tFoot].filter(Boolean).forEach(sec => [...sec.rows].forEach(tr => {
    let c = 0;
    [...tr.cells].forEach(td => {
      const cs = td.colSpan || 1;
      if (cs > 1 && tr.cells.length === 1) td.removeAttribute('data-label');
      else td.setAttribute('data-label', names[c] || '');
      c += cs;
    });
  }));
}
const EMO_TEST = /[\u{1F300}-\u{1FAFF}\u2699\u2601\u270F\u23F3\u2B06\u2B07\u2B50\u2705\u274C\u2764\uFE0F\u200D]/u;
const EMO_ALL = /[\u{1F300}-\u{1FAFF}\u2699\u2601\u270F\u23F3\u2B06\u2B07\u2B50\u2705\u274C\u2764\uFE0F\u200D]+[ \t]?/gu;
// Hapus emoji dari teks yang dirender JS (judul, label, tombol); teks yang hanya berisi emoji dibiarkan
function stripEmoji(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (w.nextNode()) {
    const n = w.currentNode, p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest('#mgmt-report-wrap,#ps-deck,.ps-sl')) continue;
    if (EMO_TEST.test(n.nodeValue) && n.nodeValue.replace(EMO_ALL, '').trim()) hits.push(n);
  }
  hits.forEach(n => { n.nodeValue = n.nodeValue.replace(EMO_ALL, ''); });
}
function labelAllTables() {
  const app = document.getElementById('app-container');
  if (app) try { stripEmoji(app); } catch (e) {}
  document.querySelectorAll('table.recap-table').forEach(t => { try { labelTable(t); } catch (e) {} });
}

document.addEventListener('DOMContentLoaded', initUiV2);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); });
document.addEventListener('click', e => {
  const chip = e.target.closest('#dash-chips .chip[data-preset]');
  if (chip) {
    document.querySelectorAll('#dash-chips .chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    const p = document.getElementById('dash-settings'); if (p) p.classList.remove('open');
  }
  const tab = e.target.closest('.sub-tab');
  if (tab && tab.scrollIntoView) tab.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
});


// ========== KENYAMANAN INPUT (laptop & HP) ==========
// - keypad angka di HP (desimal untuk Kg, bulat untuk Pcs) + tombol "Next"
// - klik kolom angka: isi lama terpilih semua, ketik langsung mengganti
// - scroll mouse / panah atas-bawah tidak mengubah angka tanpa sengaja
// - Enter (atau panah bawah) pindah ke kolom berikutnya, panah atas kembali
function applyInputHints(root) {
  (root || document).querySelectorAll('input[type=number], input[type=text]:not([readonly])').forEach(i => {
    if (i.readOnly || i.disabled || i.dataset.hint) return;
    i.dataset.hint = '1';
    if (i.type === 'number') {
      if (!i.hasAttribute('inputmode')) {
        const st = i.getAttribute('step') || '1';
        i.setAttribute('inputmode', (st === 'any' || st.indexOf('.') > -1) ? 'decimal' : 'numeric');
      }
      if (!i.hasAttribute('autocomplete')) i.setAttribute('autocomplete', 'off');
    }
    if (!i.hasAttribute('enterkeyhint')) i.setAttribute('enterkeyhint', 'next');
  });
}
function focusableFields(scope) {
  return [...scope.querySelectorAll('input, select, textarea')].filter(el =>
    !el.disabled && !el.readOnly && el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'radio' &&
    el.type !== 'file' && el.type !== 'button' && el.offsetParent !== null);
}
function moveField(from, dir) {
  const scope = from.closest('.modal, .view') || document;
  const list = focusableFields(scope);
  const i = list.indexOf(from);
  if (i === -1) return false;
  const nxt = list[i + dir];
  if (!nxt) { if (dir > 0) from.blur(); return true; }
  nxt.focus();
  if (nxt.select && nxt.type !== 'date' && nxt.type !== 'month') { try { nxt.select(); } catch (e) { /* abaikan */ } }
  return true;
}
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t && t.tagName === 'INPUT' && t.type === 'number' && !t.readOnly && t.value !== '') setTimeout(() => { try { t.select(); } catch (err) { /* abaikan */ } }, 0);
});
document.addEventListener('wheel', e => {
  const t = document.activeElement;
  if (t && t.tagName === 'INPUT' && t.type === 'number' && e.target === t) t.blur();
}, { passive: true });
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!t || t.tagName !== 'INPUT' || e.isComposing) return;
  const isNum = t.type === 'number', isTxt = t.type === 'text';
  if (!isNum && !isTxt) return;
  if (e.key === 'Enter' && !e.shiftKey) { if (moveField(t, 1)) e.preventDefault(); }
  else if (isNum && e.key === 'ArrowDown') { if (moveField(t, 1)) e.preventDefault(); }
  else if (isNum && e.key === 'ArrowUp') { if (moveField(t, -1)) e.preventDefault(); }
});
document.addEventListener('DOMContentLoaded', () => {
  applyInputHints(document);
  const app = document.getElementById('app-container');
  let tm;
  new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(() => applyInputHints(document), 60); })
    .observe(app || document.body, { childList: true, subtree: true });
});
