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
  const today = new Date().toISOString().split('T')[0];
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
  const ymd30 = date30DaysAgo.toISOString().split('T')[0];
  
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
