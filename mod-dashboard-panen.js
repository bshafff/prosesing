// ========== DASHBOARD PANEN MODULE ==========
function dashIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dashFmtTgl(t) { return String(t || '').split('-').reverse().join('/'); }

function setDashboardPreset(mode) {
  const now = new Date();
  let dari, sampai = now;
  if (mode === 'bulanlalu') { dari = new Date(now.getFullYear(), now.getMonth() - 1, 1); sampai = new Date(now.getFullYear(), now.getMonth(), 0); }
  else if (mode === '7') { dari = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6); }
  else if (mode === '30') { dari = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29); }
  else if (mode === 'tahunini') { dari = new Date(now.getFullYear(), 0, 1); }
  else { dari = new Date(now.getFullYear(), now.getMonth(), 1); }
  document.getElementById('dashboard-dari').value = dashIso(dari);
  document.getElementById('dashboard-sampai').value = dashIso(sampai);
  onDashboardRangeChange();
}

function setDashboardBulanIni() { setDashboardPreset('bulanini'); }

function onDashboardRangeChange() {
  const dari = document.getElementById('dashboard-dari').value;
  const sampai = document.getElementById('dashboard-sampai').value;
  const bulan = (sampai || dari || '').substring(0, 7);
  const hid = document.getElementById('dashboard-bulan'); if (hid && bulan) hid.value = bulan;
  const mg = document.getElementById('minggu-bulan'); if (mg && bulan) mg.value = bulan;
  updateDashboard();
}

function onDashboardMonthChange() { onDashboardRangeChange(); }

function setBreakdownRange(mode) {
  const now = new Date();
  const ym = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const sampai = new Date(now.getFullYear(), now.getMonth(), 1);
  let dari;
  if (mode === 'tahun') dari = new Date(now.getFullYear(), 0, 1);
  else dari = new Date(now.getFullYear(), now.getMonth() - (parseInt(mode, 10) - 1), 1);
  document.getElementById('bd-dari').value = ym(dari);
  document.getElementById('bd-sampai').value = ym(sampai);
  renderRejectBreakdown();
}

function alokBasis() { return localStorage.getItem('awb_alok_basis') || 'reject'; }
function setAlokBasis(v) { localStorage.setItem('awb_alok_basis', v); try { updateDashboard(); } catch (e) { /* abaikan */ } }
function alokWeight(x, basis) {
  // Reject HPT tidak ikut: pasti tidak dikirim (rk_hpt & rp_hpt dikeluarkan)
  const rk = (x.rk_crack || 0) + (x.rk_poli || 0);
  const rp = (x.rp_crack || 0) + (x.rp_poli || 0) + (x.rp_bruise || 0) + (x.rp_overripe || 0) + (x.rp_kuning || 0) + (x.rp_frozen || 0) + (x.rp_albino || 0);
  if (basis === 'panen') return (x.p_hatsu || 0) + (x.p_gradea || 0) + (x.p_gradeb || 0) + rk;
  if (basis === 'kirim') return (x.k_hatsu || 0) + (x.k_a11 || 0) + (x.k_a15 || 0);
  return rk + rp; // total reject (tanpa HPT)
}
// Mengembalikan fungsi alok(item) -> {k_frozen, k_rfresh} (porsi item GH) + alok.hasGh(tgl)
function buildAlokasiGlobal(db) {
  const basis = alokBasis();
  const day = {};
  db.forEach(x => {
    if (!x.tgl) return;
    const d = day[x.tgl] || (day[x.tgl] = { fz: 0, rf: 0, items: [] });
    if (x.gh === 'GLOBAL') { d.fz += Number(x.k_frozen) || 0; d.rf += Number(x.k_rfresh) || 0; }
    else d.items.push(x);
  });
  const share = new Map();
  Object.keys(day).forEach(t => {
    const d = day[t];
    if (!d.items.length || (!d.fz && !d.rf)) return;
    let w = d.items.map(x => alokWeight(x, basis));
    if (w.reduce((a, b) => a + b, 0) <= 0) w = d.items.map(x => alokWeight(x, 'panen'));
    let tot = w.reduce((a, b) => a + b, 0);
    if (tot <= 0) { w = d.items.map(() => 1); tot = w.length; }
    d.items.forEach((x, i) => share.set(x, { k_frozen: d.fz * w[i] / tot, k_rfresh: d.rf * w[i] / tot }));
  });
  const fn = item => share.get(item) || { k_frozen: 0, k_rfresh: 0 };
  fn.hasGh = tgl => !!(day[tgl] && day[tgl].items.length && (day[tgl].fz || day[tgl].rf));
  return fn;
}

// ========== KARTU DASHBOARD BISA DILIPAT ==========
function initDashCollapse() {
  let st = {};
  try { st = JSON.parse(localStorage.getItem('awb_dash_collapse') || '{}') || {}; } catch (e) { st = {}; }
  document.querySelectorAll('#dashboard [data-collapse]').forEach(el => {
    if (el.dataset.cinit) return;
    el.dataset.cinit = '1';
    const id = el.dataset.collapse;
    const open = (id in st) ? !!st[id] : el.dataset.open === '1';
    el.classList.add('dash-collapsible');
    if (!open) el.classList.add('collapsed');
    const head = el.querySelector(':scope > .card-title, :scope > .chart-title');
    if (!head) return;
    head.addEventListener('click', () => {
      el.classList.toggle('collapsed');
      let cur = {};
      try { cur = JSON.parse(localStorage.getItem('awb_dash_collapse') || '{}') || {}; } catch (e) { cur = {}; }
      cur[id] = !el.classList.contains('collapsed');
      try { localStorage.setItem('awb_dash_collapse', JSON.stringify(cur)); } catch (e) { /* abaikan */ }
    });
  });
}

function toggleAllDashCards() {
  const els = [...document.querySelectorAll('#dashboard [data-collapse]')];
  const anyOpen = els.some(e => !e.classList.contains('collapsed'));
  const cur = {};
  els.forEach(e => { e.classList.toggle('collapsed', anyOpen); cur[e.dataset.collapse] = !anyOpen; });
  try { localStorage.setItem('awb_dash_collapse', JSON.stringify(cur)); } catch (e) { /* abaikan */ }
}

// ========== PILIH BAGIAN YANG DITAMPILKAN (centang) ==========
const DASH_SECTIONS = [
  { id: 'cekdata', label: 'Cek Data' },
  { id: 'produktivitas', label: 'Produktivitas per Tanaman' },
  { id: 'reject', label: 'Reject (Komposisi / Tren / Per Bulan)' },
  { id: 'rekap', label: 'Data Rekap' },
  { id: 'bandingbulan', label: 'Perbandingan Bulanan' },
  { id: 'mingguan', label: 'Persebaran Panen & Kirim' },
  { id: 'mgmt', label: 'Laporan Manajemen' },
  { id: 'laporan', label: 'Cetak Laporan' }
];
const DASH_SHOW_KEY = 'awb_dash_show';

function dashShowGet() {
  try { const v = JSON.parse(localStorage.getItem(DASH_SHOW_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function dashShowSet(arr) {
  try { localStorage.setItem(DASH_SHOW_KEY, JSON.stringify(arr)); } catch (e) { /* abaikan */ }
}
function dashApplyShow() {
  const show = new Set(dashShowGet());
  DASH_SECTIONS.forEach(sec => {
    const el = document.querySelector('#dashboard [data-collapse="' + sec.id + '"]');
    if (el) el.classList.toggle('dash-hidden', !show.has(sec.id));
  });
}
function initDashPicker() {
  const box = document.getElementById('dash-picker-list');
  if (!box) return;
  if (!box.dataset.pinit) {
    box.dataset.pinit = '1';
    box.innerHTML = DASH_SECTIONS.map(sec =>
      '<label class="dash-pick"><input type="checkbox" value="' + sec.id + '" onchange="dashPickerChange(this)"> <span>' + sec.label + '</span></label>'
    ).join('');
  }
  const show = new Set(dashShowGet());
  box.querySelectorAll('input[type=checkbox]').forEach(cb => { cb.checked = show.has(cb.value); });
  dashApplyShow();
}
function dashPickerChange(cb) {
  const show = new Set(dashShowGet());
  if (cb.checked) show.add(cb.value); else show.delete(cb.value);
  dashShowSet([...show]);
  dashApplyShow();
  if (cb.checked) {
    // kartu yang baru dicentang langsung dibuka (jangan tampil terlipat)
    const el = document.querySelector('#dashboard [data-collapse="' + cb.value + '"]');
    if (el && el.classList.contains('collapsed')) {
      el.classList.remove('collapsed');
      let cur = {};
      try { cur = JSON.parse(localStorage.getItem('awb_dash_collapse') || '{}') || {}; } catch (e) { cur = {}; }
      cur[cb.value] = true;
      try { localStorage.setItem('awb_dash_collapse', JSON.stringify(cur)); } catch (e) { /* abaikan */ }
    }
  }
}
function dashPickerAll(on) {
  dashShowSet(on ? DASH_SECTIONS.map(s => s.id) : []);
  initDashPicker();
  if (on) {
    let cur = {};
    try { cur = JSON.parse(localStorage.getItem('awb_dash_collapse') || '{}') || {}; } catch (e) { cur = {}; }
    DASH_SECTIONS.forEach(sec => {
      const el = document.querySelector('#dashboard [data-collapse="' + sec.id + '"]');
      if (el) { el.classList.remove('collapsed'); cur[sec.id] = true; }
    });
    try { localStorage.setItem('awb_dash_collapse', JSON.stringify(cur)); } catch (e) { /* abaikan */ }
  }
}

function updateDashboard() {
  try { initDashCollapse(); } catch (e) { console.warn('collapse:', e); }
  try { initDashPicker(); } catch (e) { console.warn('picker:', e); }
  const alokSel = document.getElementById('alok-basis'); if (alokSel) alokSel.value = alokBasis();
  const dariEl = document.getElementById('dashboard-dari');
  const sampaiEl = document.getElementById('dashboard-sampai');
  if (!dariEl || !sampaiEl) return;
  if (!dariEl.value || !sampaiEl.value) {
    const n = new Date();
    if (!dariEl.value) dariEl.value = dashIso(new Date(n.getFullYear(), n.getMonth(), 1));
    if (!sampaiEl.value) sampaiEl.value = dashIso(n);
  }
  let dashDari = dariEl.value, dashSampai = sampaiEl.value;
  if (dashDari > dashSampai) { const t = dashDari; dashDari = dashSampai; dashSampai = t; dariEl.value = dashDari; sampaiEl.value = dashSampai; }
  const inRange = x => x.tgl && x.tgl >= dashDari && x.tgl <= dashSampai;
  const selectedMonth = dashSampai.substring(0, 7);
  const hidMonth = document.getElementById('dashboard-bulan'); if (hidMonth) hidMonth.value = selectedMonth;
  const infoEl = document.getElementById('dashboard-period-info');
  if (infoEl) infoEl.innerHTML = `Menampilkan data: <b>${dashFmtTgl(dashDari)}</b> s/d <b>${dashFmtTgl(dashSampai)}</b> · <b>${ghLabelOf(dashGh())}</b>`;
  
  const allPanenDb = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  
  // 1. Ambil semua data GLOBAL (Frozen) untuk bulan ini
  const frozenDb = allPanenDb.filter(x => inRange(x) && x.gh === 'GLOBAL');
  const frozenPerTgl = {};
  frozenDb.forEach(x => {
    frozenPerTgl[x.tgl] = (frozenPerTgl[x.tgl] || 0) + (gKirimOf(x) || 0);
  });

  // 2. Hitung Total Kirim Grade (Hatsu+A11+A15) per tanggal untuk alokasi proporsional
  const allGradeKirimPerTgl = {};
  allPanenDb.filter(x => inRange(x) && x.gh !== 'GLOBAL').forEach(x => {
    const totalG = (x.k_hatsu || 0) + (x.k_a11 || 0) + (x.k_a15 || 0);
    allGradeKirimPerTgl[x.tgl] = (allGradeKirimPerTgl[x.tgl] || 0) + totalG;
  });

  // 3. Ambil data sesuai filter GH (GH 1 / GH 2 / GLOBAL / All)
  const filtered = filterGh(allPanenDb, dashGh())
    .filter(inRange)
    .sort((a, b) => new Date(a.tgl) - new Date(b.tgl));

  // Alokasi reject Fresh/Frozen global ke GH (dasar pembagian bisa dipilih)
  const alokFn = buildAlokasiGlobal(allPanenDb);
  const getFrozenAlokasi = (item) => {
    if (item.gh === 'GLOBAL' || dashGh() === 'all') return 0; // tampilan 'Semua GH' pakai nilai global langsung (hindari hitung dobel)
    const a = alokFn(item);
    return a.k_frozen + a.k_rfresh;
  };

  const accumulate = (list) => {
  const T = {
    p_hatsu: 0, p_gradea: 0, p_gradeb: 0, rk_total: 0, panen_total: 0,
    rk_crack: 0, rk_poli: 0, rk_hpt: 0,
    rp_crack: 0, rp_poli: 0, rp_hpt: 0, rp_bruise: 0, rp_overripe: 0, rp_kuning: 0, rp_frozen: 0, rp_albino: 0, rej_total: 0,
    k_hatsu: 0, k_a11: 0, k_a15: 0, k_frozen: 0, kirim_total: 0,
    m_hatsu: 0, m_a11: 0, m_a15: 0, mika_total: 0,
    // Khusus GLOBAL
    t_curah: 0, t_hatsu: 0, t_a11: 0, t_a15: 0
  };

  list.forEach(item => {
    const rk = (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
    const rp = (item.rp_crack || 0) + (item.rp_poli || 0) + (item.rp_hpt || 0) + (item.rp_bruise || 0) + (item.rp_overripe || 0) + (item.rp_kuning || 0) + (item.rp_frozen || 0) + (item.rp_albino || 0);
    
    // Alokasi Frozen
    const alokasiFrozen = getFrozenAlokasi(item);

    T.p_hatsu += item.p_hatsu || 0;
    T.p_gradea += item.p_gradea || 0;
    T.p_gradeb += item.p_gradeb || 0;
    T.rk_total += rk;
    T.rk_crack += item.rk_crack || 0;
    T.rk_poli += item.rk_poli || 0;
    T.rk_hpt += item.rk_hpt || 0;
    T.panen_total += (item.p_hatsu || 0) + (item.p_gradea || 0) + (item.p_gradeb || 0) + rk;
    T.rp_crack += item.rp_crack || 0;
    T.rp_poli += item.rp_poli || 0;
    T.rp_hpt += item.rp_hpt || 0;
    T.rp_bruise += item.rp_bruise || 0;
    T.rp_overripe += item.rp_overripe || 0;
    T.rp_kuning += item.rp_kuning || 0;
    T.rp_frozen += item.rp_frozen || 0;
    T.rp_albino += item.rp_albino || 0;
    T.rej_total += rk + rp;
    
    T.k_hatsu += item.k_hatsu || 0;
    T.k_a11 += item.k_a11 || 0;
    T.k_a15 += item.k_a15 || 0;
    T.k_frozen += alokasiFrozen; // Pakai alokasi
    T.kirim_total += (item.k_hatsu || 0) + (item.k_a11 || 0) + (item.k_a15 || 0) + alokasiFrozen;
    
    T.m_hatsu += item.m_hatsu || 0;
    T.m_a11 += item.m_a11 || 0;
    T.m_a15 += item.m_a15 || 0;
    T.mika_total += (item.m_hatsu || 0) + (item.m_a11 || 0) + (item.m_a15 || 0);

    // Data Global
    if (item.gh === 'GLOBAL') {
      T.k_frozen += gKirimOf(item) || 0; // Untuk filter GLOBAL, langsung ambil aslinya
      T.kirim_total += gKirimOf(item) || 0;
      T.t_curah += item.t_curah || 0;
      T.t_hatsu += item.t_hatsu || 0;
      T.t_a11 += item.t_a11 || 0;
      T.t_a15 += item.t_a15 || 0;
    }
  });
  return T;
  };
  const T = accumulate(filtered); // kartu & grafik tetap per bulan (+filter GH)

  const rejectRate = T.panen_total > 0 ? (T.rej_total / T.panen_total * 100) : 0;
  const rateKirim = T.panen_total > 0 ? (T.kirim_total / T.panen_total * 100) : 0;
  
  // Update Cards
  document.getElementById('stat-panen').textContent = T.panen_total.toFixed(2);
  document.getElementById('stat-dikirim').textContent = T.kirim_total.toFixed(2);
  document.getElementById('stat-kirim').textContent = T.mika_total;
  document.getElementById('stat-rate-kirim').textContent = rateKirim.toFixed(2) + '%';
  const dikMeta = document.getElementById('stat-dikirim-meta');
  if (dikMeta) dikMeta.textContent = `Kg · Grade ${(T.kirim_total - T.k_frozen).toFixed(2)} + Reject dikirim ${T.k_frozen.toFixed(2)}`;
  
  const rejPacking = T.rej_total - T.rk_total;
  document.getElementById('stat-rej-total').textContent = T.rej_total.toFixed(2);
  document.getElementById('stat-rej-meta').textContent = `Kg · Kebun ${T.rk_total.toFixed(2)} | Packing ${rejPacking.toFixed(2)} | HPT ${(T.rk_hpt + T.rp_hpt).toFixed(2)} (tidak dikirim)`;
  let badgeClass = 'good', badgeMsg = '✓ Aman';
  if (rejectRate > 20) { badgeClass = 'bad'; badgeMsg = '⚠️ Tinggi'; }
  else if (rejectRate > 10) { badgeClass = 'warn'; badgeMsg = '⚠️ Perhatian'; }
  document.getElementById('stat-rej-rate').textContent = rejectRate.toFixed(2) + '%';
  document.getElementById('stat-rej-badge').innerHTML = T.panen_total > 0 ? `<span class="notif-badge ${badgeClass}">${badgeMsg}</span>` : '';

  // Delta vs periode sebelumnya (panjang hari sama, tepat sebelum 'Dari Tanggal')
  const msDay = 86400000;
  const dDari = new Date(dashDari + 'T00:00:00'), dSampai = new Date(dashSampai + 'T00:00:00');
  const lenDays = Math.round((dSampai - dDari) / msDay) + 1;
  const prevSampaiD = new Date(dDari.getTime() - msDay);
  const prevDariD = new Date(prevSampaiD.getTime() - (lenDays - 1) * msDay);
  const prevDari = dashIso(prevDariD), prevSampai = dashIso(prevSampaiD);
  const cutoffLabel = ` (${dashFmtTgl(prevDari)}–${dashFmtTgl(prevSampai)})`;

  let pPanen = 0, pRej = 0, pCount = 0;
  allPanenDb.filter(x => dashGh() === 'all' || ghOf(x) === dashGh() || (dashGh() !== 'GLOBAL' && x.gh === 'GLOBAL')).forEach(item => {
    if (!item.tgl || item.tgl < prevDari || item.tgl > prevSampai || item.gh === 'GLOBAL') return; // Skip global for base panen
    const rk = (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
    const rp = (item.rp_crack || 0) + (item.rp_poli || 0) + (item.rp_hpt || 0) + (item.rp_bruise || 0) + (item.rp_overripe || 0) + (item.rp_kuning || 0) + (item.rp_frozen || 0) + (item.rp_albino || 0);
    pPanen += (item.p_hatsu || 0) + (item.p_gradea || 0) + (item.p_gradeb || 0) + rk;
    pRej += rk + rp;
    pCount++;
  });

  const dPanenEl = document.getElementById('stat-panen-delta');
  if (pCount === 0 || pPanen <= 0) {
    dPanenEl.className = 'stat-delta';
    dPanenEl.textContent = '– belum ada data periode lalu';
  } else {
    const pct = (T.panen_total - pPanen) / pPanen * 100;
    dPanenEl.className = 'stat-delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : '');
    dPanenEl.textContent = `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${Math.abs(pct).toFixed(1)}% vs periode lalu`;
    dPanenEl.title = 'Dibanding periode sebelumnya' + cutoffLabel;
  }

  const dRejEl = document.getElementById('stat-rej-rate-delta');
  if (pCount === 0 || pPanen <= 0) {
    dRejEl.className = 'stat-delta';
    dRejEl.textContent = '– belum ada data periode lalu';
  } else {
    const pRate = pRej / pPanen * 100;
    const diff = rejectRate - pRate;
    dRejEl.className = 'stat-delta ' + (diff > 0 ? 'down' : diff < 0 ? 'up' : '');
    dRejEl.textContent = `${diff > 0 ? '▲' : diff < 0 ? '▼' : '='} ${Math.abs(diff).toFixed(2)} poin vs periode lalu (${pRate.toFixed(2)}%)`;
    dRejEl.title = 'Dibanding periode sebelumnya' + cutoffLabel;
  }

  renderChartRejectPie(T);
  renderMikaDashboard();
   const mgEl = document.getElementById('minggu-bulan');
  if (mgEl && !mgEl.value) mgEl.value = selectedMonth;
  renderMonthlyComparison();
  renderWeeklyPanen();
  renderRejectBreakdown(); 
  renderRejectTrendChart();
 renderDetailReject(); // <--- TAMBAHKAN INI
  try { if (typeof renderPopulasi === 'function') renderPopulasi(); } catch (e) { console.warn('populasi:', e); }
  try { initRejectTab(); } catch (e) { console.warn('reject tab:', e); }
  try { if (typeof renderCekData === 'function') renderCekData(); } catch (e) { console.warn('cek data:', e); }
  try { if (typeof renderLaporanMgmt === 'function') renderLaporanMgmt(); } catch (e) { console.warn('laporan mgmt:', e); }
}

// ========== REKAP PERBANDINGAN BULANAN ==========
function onBulanCompareModeChange() {
  const mode = document.getElementById('bulan-compare-mode').value;
  const elDari = document.getElementById('bulan-compare-dari-wrap');
  const elSampai = document.getElementById('bulan-compare-sampai-wrap');
  if (elDari) elDari.style.display = mode === 'range' ? '' : 'none';
  if (elSampai) elSampai.style.display = mode === 'range' ? '' : 'none';
  renderMonthlyComparison();
}

function getBulanComparePeriod() {
  const modeEl = document.getElementById('bulan-compare-mode');
  const mode = modeEl ? modeEl.value : 'all';
  const todayYM = todayLocal().substring(0, 7);
  if (mode === 'range') {
    const dariEl = document.getElementById('bulan-compare-dari');
    const sampaiEl = document.getElementById('bulan-compare-sampai');
    if (dariEl && !dariEl.value) dariEl.value = todayYM;
    if (sampaiEl && !sampaiEl.value) sampaiEl.value = todayYM;
    return {
      mode: 'range',
      from: dariEl ? dariEl.value : todayYM,
      to: sampaiEl ? sampaiEl.value : todayYM
    };
  }
  return { mode: 'all', from: null, to: null };
}

// ========== TAB REJECT & TABEL PERBANDINGAN BULANAN ==========
function setRejectTab(name) {
  ['komposisi', 'tren', 'bulanan'].forEach(t => {
    const pane = document.getElementById('rjpane-' + t), btn = document.getElementById('rjtab-' + t);
    if (pane) pane.style.display = t === name ? '' : 'none';
    if (btn) { btn.classList.toggle('btn-primary', t === name); btn.classList.toggle('btn-secondary', t !== name); }
  });
  try { localStorage.setItem('awb_reject_tab', name); } catch (e) { /* abaikan */ }
}
function initRejectTab() {
  const el = document.getElementById('reject-tabs');
  if (!el || el.dataset.tinit) return;
  el.dataset.tinit = '1';
  let t = 'komposisi';
  try { t = localStorage.getItem('awb_reject_tab') || 'komposisi'; } catch (e) { /* abaikan */ }
  setRejectTab(t);
}
function toggleBulanCompareTable(forceOpen) {
  const w = document.getElementById('bulan-compare-table-wrap'), b = document.getElementById('bulan-compare-toggle');
  if (!w) return;
  const open = forceOpen === true ? true : w.style.display === 'none';
  w.style.display = open ? 'block' : 'none';
  if (b) b.textContent = open ? '▴ Sembunyikan tabel detail' : '▾ Tampilkan tabel detail';
}

function renderBulanCompareChart(rows) {
  const el = document.getElementById('bulan-compare-chart');
  if (!el) return;
  if (!rows || !rows.length) { el.innerHTML = ''; return; }
  const n = rows.length, W = 760, H = 270, L = 52, R = 46, T = 20, B = 40;
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : m <= 7.5 ? 7.5 : 10) * p; };
  const maxKg = nice(Math.max(...rows.map(r => Math.max(r.panen_total, r.kirim_total)), 1) * 1.08);
  const rates = rows.map(r => r.panen_total > 0 ? r.rej_total / r.panen_total * 100 : 0);
  const maxRate = nice(Math.max(...rates, 1) * 1.2);
  const slot = (W - L - R) / n, bw = Math.min(26, slot / 3.2);
  const yk = v => T + (H - T - B) * (1 - v / maxKg), yr = v => T + (H - T - B) * (1 - v / maxRate);
  const fmt = (v, d) => Number(v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:900px;">`;
  for (let g = 0; g <= 4; g++) {
    const yy = yk(maxKg * g / 4);
    svg += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" stroke="#e2e8f0"/>`;
    svg += `<text x="${L - 6}" y="${yy + 3}" font-size="10" fill="#64748b" text-anchor="end">${fmt(maxKg * g / 4, 0)}</text>`;
    svg += `<text x="${W - R + 6}" y="${yy + 3}" font-size="10" fill="#dc2626">${fmt(maxRate * g / 4, 0)}%</text>`;
  }
  const g2s = (typeof mgGh2Start === 'function' && dashGh() === 'all') ? mgGh2Start() : '';
  rows.forEach((r, i) => {
    const cx = L + slot * (i + 0.5);
    const [yy, mm] = r.ym.split('-');
    svg += `<rect x="${cx - bw - 1}" y="${yk(r.panen_total)}" width="${bw}" height="${yk(0) - yk(r.panen_total)}" fill="#2d5016" rx="2"/>`;
    svg += `<rect x="${cx + 1}" y="${yk(r.kirim_total)}" width="${bw}" height="${yk(0) - yk(r.kirim_total)}" fill="#94a3b8" rx="2"/>`;
    svg += `<text x="${cx}" y="${H - 22}" font-size="10.5" fill="#0f172a" text-anchor="middle" font-weight="700">${mon[Number(mm) - 1]}</text>`;
    svg += `<text x="${cx}" y="${H - 10}" font-size="9.5" fill="#64748b" text-anchor="middle">${yy}</text>`;
    if (n <= 9) svg += `<text x="${cx - bw / 2 - 1}" y="${yk(r.panen_total) - 4}" font-size="9" fill="#2d5016" text-anchor="middle">${fmt(r.panen_total, 0)}</text>`;
    if (g2s && g2s.substring(0, 7) === r.ym) {
      svg += `<line x1="${cx - slot / 2}" y1="${T - 4}" x2="${cx - slot / 2}" y2="${H - B}" stroke="#d97706" stroke-dasharray="4 3"/>`;
      svg += `<text x="${cx - slot / 2 + 3}" y="${T + 6}" font-size="9.5" fill="#d97706" font-weight="700">GH 2 mulai ${g2s.substring(8, 10)}/${g2s.substring(5, 7)}</text>`;
    }
  });
  const pts = rates.map((v, i) => `${L + slot * (i + 0.5)},${yr(v)}`).join(' ');
  svg += `<polyline points="${pts}" fill="none" stroke="#dc2626" stroke-width="2.4" stroke-linejoin="round"/>`;
  rates.forEach((v, i) => {
    const x = L + slot * (i + 0.5);
    svg += `<circle cx="${x}" cy="${yr(v)}" r="3.2" fill="#dc2626"/>`;
    if (n <= 12) svg += `<text x="${x}" y="${yr(v) - 7}" font-size="9.5" fill="#dc2626" text-anchor="middle" font-weight="700">${fmt(v, 1)}%</text>`;
  });
  svg += '</svg>';
  const leg = '<div style="font-size:11.5px;color:#64748b;margin-top:4px;"><span style="display:inline-block;width:10px;height:10px;background:#2d5016;border-radius:2px;margin-right:4px;"></span>Panen (kg) &nbsp;&nbsp;<span style="display:inline-block;width:10px;height:10px;background:#94a3b8;border-radius:2px;margin-right:4px;"></span>Terkirim (kg) &nbsp;&nbsp;<span style="display:inline-block;width:14px;height:3px;background:#dc2626;margin-right:4px;vertical-align:middle;"></span>Reject rate (%, sumbu kanan)</div>';
  el.innerHTML = svg + leg;
}

function renderMonthlyComparison() {
  const tbody = document.getElementById('bulan-compare-body');
  if (!tbody) return;
  const period = getBulanComparePeriod();
  const panenDb = filterGh(JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]'), dashGh());

  const byMonth = new Map();
  panenDb.forEach(item => {
    if (!item.tgl) return;
    const ym = item.tgl.substring(0, 7);
    if (period.mode === 'range') {
      if (ym < period.from || ym > period.to) return;
    }
    if (!byMonth.has(ym)) {
      byMonth.set(ym, {
        ym,
        p_hatsu: 0, p_gradea: 0, p_gradeb: 0, rk_total: 0, panen_total: 0,
        k_hatsu: 0, k_a11: 0, k_a15: 0, k_frozen: 0, kirim_total: 0,
        rej_total: 0,
        m_hatsu: 0, m_a11: 0, m_a15: 0, mika_total: 0
      });
    }
    const m = byMonth.get(ym);
    const rk = (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
    const rp = (item.rp_crack || 0) + (item.rp_poli || 0) + (item.rp_hpt || 0) + (item.rp_bruise || 0) + (item.rp_overripe || 0) + (item.rp_kuning || 0) + (item.rp_frozen || 0) + (item.rp_albino || 0);
    m.p_hatsu += item.p_hatsu || 0;
    m.p_gradea += item.p_gradea || 0;
    m.p_gradeb += item.p_gradeb || 0;
    m.rk_total += rk;
    m.panen_total += (item.p_hatsu || 0) + (item.p_gradea || 0) + (item.p_gradeb || 0) + rk;
    m.k_hatsu += item.k_hatsu || 0;
    m.k_a11 += item.k_a11 || 0;
    m.k_a15 += item.k_a15 || 0;
    m.k_frozen += gKirimOf(item) || 0;
    m.kirim_total += (item.k_hatsu || 0) + (item.k_a11 || 0) + (item.k_a15 || 0) + (gKirimOf(item) || 0);
    m.rej_total += rk + rp;
    m.m_hatsu += item.m_hatsu || 0;
    m.m_a11 += item.m_a11 || 0;
    m.m_a15 += item.m_a15 || 0;
    m.mika_total += (item.m_hatsu || 0) + (item.m_a11 || 0) + (item.m_a15 || 0);
  });

  const rows = [...byMonth.values()].sort((a, b) => a.ym.localeCompare(b.ym));

  const infoEl = document.getElementById('bulan-compare-info');

  renderBulanCompareChart(rows);
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="18" style="text-align:center;color:#999;padding:1rem;">Belum ada data</td></tr>';
    const footEl = document.getElementById('bulan-compare-foot');
    if (footEl) footEl.innerHTML = '';
    if (infoEl) infoEl.textContent = 'Tidak ada data pada periode ini.';
    return;
  }

  if (infoEl) {
    const periodLabel = period.mode === 'all'
      ? `Semua bulan · ${rows.length} bulan`
      : `${formatBulanIndo(period.from)} – ${formatBulanIndo(period.to)} · ${rows.length} bulan`;
    infoEl.innerHTML = `<b>${ghLabelOf(dashGh())}</b> · ${periodLabel}`;
  }

  tbody.innerHTML = rows.map((m, i) => {
    const rejRate = m.panen_total > 0 ? (m.rej_total / m.panen_total * 100) : 0;
    const rateKirim = m.panen_total > 0 ? (m.kirim_total / m.panen_total * 100) : 0;
    return `<tr>
      <td class="tgl-col">${i + 1}</td>
      <td class="tgl-col" style="text-align:left;white-space:nowrap;">${formatBulanIndo(m.ym)}</td>
      <td>${m.p_hatsu.toFixed(2)}</td>
      <td>${m.p_gradea.toFixed(2)}</td>
      <td>${m.p_gradeb.toFixed(2)}</td>
      <td>${m.rk_total.toFixed(2)}</td>
      <td class="col-total">${m.panen_total.toFixed(2)}</td>
      <td>${m.k_hatsu.toFixed(2)}</td>
      <td>${m.k_a11.toFixed(2)}</td>
      <td>${m.k_a15.toFixed(2)}</td>
      <td>${m.k_frozen.toFixed(2)}</td>
      <td><strong>${m.kirim_total.toFixed(2)}</strong></td>
      <td class="rate-kirim">${rateKirim.toFixed(2)}%</td>
      <td>${m.rej_total.toFixed(2)}</td>
      <td class="reject-rate">${rejRate.toFixed(2)}%</td>
      <td>${m.m_hatsu}</td>
      <td>${m.m_a11}</td>
      <td>${m.m_a15}</td>
      <td><strong>${m.mika_total}</strong></td>
    </tr>`;
  }).join('');

  const T = rows.reduce((acc, m) => {
    ['p_hatsu','p_gradea','p_gradeb','rk_total','panen_total','k_hatsu','k_a11','k_a15','k_frozen','kirim_total','rej_total','m_hatsu','m_a11','m_a15','mika_total'].forEach(k => {
      acc[k] = (acc[k] || 0) + m[k];
    });
    return acc;
  }, {});

  const totalRejRate = T.panen_total > 0 ? (T.rej_total / T.panen_total * 100) : 0;
  const totalRateKirim = T.panen_total > 0 ? (T.kirim_total / T.panen_total * 100) : 0;
  const footEl = document.getElementById('bulan-compare-foot');
  if (footEl) {
    footEl.innerHTML = `
      <tr>
        <td style="text-align:center;font-weight:800;">-</td>
        <td style="text-align:left;font-weight:800;">Jumlah</td>
        <td>${T.p_hatsu.toFixed(2)}</td>
        <td>${T.p_gradea.toFixed(2)}</td>
        <td>${T.p_gradeb.toFixed(2)}</td>
        <td>${T.rk_total.toFixed(2)}</td>
        <td>${T.panen_total.toFixed(2)}</td>
        <td>${T.k_hatsu.toFixed(2)}</td>
        <td>${T.k_a11.toFixed(2)}</td>
        <td>${T.k_a15.toFixed(2)}</td>
        <td>${T.k_frozen.toFixed(2)}</td>
        <td>${T.kirim_total.toFixed(2)}</td>
        <td style="color:#86efac;">${totalRateKirim.toFixed(2)}%</td>
        <td>${T.rej_total.toFixed(2)}</td>
        <td style="color:#fca5a5;">${totalRejRate.toFixed(2)}%</td>
        <td>${T.m_hatsu}</td>
        <td>${T.m_a11}</td>
        <td>${T.m_a15}</td>
        <td>${T.mika_total}</td>
      </tr>
    `;
  }
}

function renderChartRejectPie(T) {
  const el = document.getElementById('chart-reject');
  if (!el) return;
  const total = T.rej_total;
  if (total <= 0) {
    el.innerHTML = '<div style="text-align:center;color:#16a34a;padding:2rem;font-weight:600;">✓ Tidak ada reject bulan ini</div>';
    return;
  }
  const segments = [
    { label: 'Cracking', value: (T.rk_crack || 0) + T.rp_crack, color: '#dc2626' },
    { label: 'Polinasi', value: (T.rk_poli || 0) + T.rp_poli, color: '#ea580c' },
    { label: 'HPT', value: (T.rk_hpt || 0) + T.rp_hpt, color: '#f59e0b' },
    { label: 'Bruise', value: T.rp_bruise, color: '#84cc16' },
    { label: 'Overripe', value: T.rp_overripe, color: '#0891b2' },
    { label: 'Buah Kuning <80%', value: T.rp_kuning, color: '#eab308' },
    { label: 'Frozen', value: T.rp_frozen, color: '#7c3aed' },
    { label: 'Albino', value: T.rp_albino, color: '#db2777' }
  ].filter(s => s.value > 0)
    .sort((a, b) => b.value - a.value);

  if (!segments.length) {
    el.innerHTML = '<div style="text-align:center;color:#999;padding:2rem;">Tidak ada rincian reject</div>';
    return;
  }
  const W = 240, H = 240, cx = W / 2, cy = H / 2, R = 90;
  let startAngle = -Math.PI / 2;
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:240px;height:240px;flex:none;">`;
  segments.forEach(s => {
    const angle = (s.value / total) * Math.PI * 2;
    const endAngle = startAngle + angle;
    if (angle >= Math.PI * 1.999) {
      svg += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${s.color}"/>`;
    } else {
      const x1 = cx + R * Math.cos(startAngle);
      const y1 = cy + R * Math.sin(startAngle);
      const x2 = cx + R * Math.cos(endAngle);
      const y2 = cy + R * Math.sin(endAngle);
      const largeArc = angle > Math.PI ? 1 : 0;
      svg += `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${R} ${R} 0 ${largeArc} 1 ${x2} ${y2} Z" fill="${s.color}" stroke="white" stroke-width="2"><title>${s.label}: ${s.value.toFixed(2)} Kg (${(s.value / total * 100).toFixed(1)}%)</title></path>`;
    }
    startAngle = endAngle;
  });
  svg += `<circle cx="${cx}" cy="${cy}" r="50" fill="white"/>`;
  svg += `<text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="11" fill="#888" font-weight="600">TOTAL</text>`;
  svg += `<text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="16" fill="#dc2626" font-weight="800">${total.toFixed(1)}</text>`;
  svg += `<text x="${cx}" y="${cy + 27}" text-anchor="middle" font-size="10" fill="#999">Kg</text>`;
  svg += `</svg>`;
  const legend = segments.map(s =>
    `<span><span class="dot" style="background:${s.color};"></span> ${s.label}: <b>${s.value.toFixed(2)}</b> Kg (${(s.value / total * 100).toFixed(1)}%)</span>`
  ).join('');
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:1.5rem;flex-wrap:wrap;justify-content:center;">
      ${svg}
      <div class="chart-legend" style="flex-direction:column;gap:0.5rem;flex:1;min-width:200px;">${legend}</div>
    </div>`;
}

// ========== PERSEBARAN MINGGUAN ==========
const BULAN_SINGKAT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const WEEK_GRADES = [
  { key: 'hatsu',  label: 'Hatsuhana', color: '#dc2626' },
  { key: 'gradeA', label: 'Grade A',   color: '#16a34a' },
  { key: 'gradeB', label: 'Grade B',   color: '#ea580c' },
  { key: 'reject', label: 'Reject',    color: '#64748b' }
];
const WEEK_LEN = 6;

let weeklyExportData = null;

function formatYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function mondayOf(d) {
  const copy = new Date(d);
  const dow = copy.getDay();
  const back = (dow === 0) ? 6 : (dow - 1);
  copy.setDate(copy.getDate() - back);
  return copy;
}

function getWeekRanges(ym) {
  const [y, m] = ym.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1);
  const monthEnd = new Date(y, m, 0);
  const firstMonday = mondayOf(monthStart);
  const out = [];
  let cursor = new Date(firstMonday);
  let idx = 1;
  while (cursor <= monthEnd) {
    const ws = new Date(cursor);
    const we = new Date(cursor);
    we.setDate(we.getDate() + (WEEK_LEN - 1));
    // Lewati minggu (Senin–Sabtu) yang seluruhnya jatuh sebelum tanggal 1 bulan ini
    // (contoh: 1 Nov = Minggu -> 26–31 Okt tidak ikut bulan November)
    if (we < monthStart) { cursor.setDate(cursor.getDate() + 7); continue; }
    out.push({
      idx: idx++,
      startStr: formatYMD(ws),
      endStr: formatYMD(we),
      startDate: ws, endDate: we,
      sd: ws.getDate(), sm: ws.getMonth() + 1, sy: ws.getFullYear(),
      ed: we.getDate(), em: we.getMonth() + 1, ey: we.getFullYear(),
      days: WEEK_LEN
    });
    cursor.setDate(cursor.getDate() + 7);
  }
  return out;
}

function weekLabel(w) {
  const sm = BULAN_SINGKAT[w.sm - 1];
  const em = BULAN_SINGKAT[w.em - 1];
  if (w.sm === w.em && w.sy === w.ey) return w.sd === w.ed ? `${w.sd} ${sm} ${w.sy}` : `${w.sd}–${w.ed} ${sm} ${w.sy}`;
  if (w.sy === w.ey) return `${w.sd} ${sm} – ${w.ed} ${em} ${w.sy}`;
  return `${w.sd} ${sm} ${w.sy} – ${w.ed} ${em} ${w.ey}`;
}

function makeWeekPeriod(w, tag) {
  const mS = BULAN_SINGKAT;
  w.tag = tag;
  w.periodeText = weekLabel(w);
  w.short = (w.sm === w.em) ? (w.sd === w.ed ? `${w.sd} ${mS[w.sm - 1]}` : `${w.sd}–${w.ed} ${mS[w.sm - 1]}`) : `${w.sd} ${mS[w.sm - 1]}–${w.ed} ${mS[w.em - 1]}`;
  w.axisTag = tag.indexOf('Minggu ') === 0 ? 'M' + w.idx : `${w.sd} ${mS[w.sm - 1]}`;
  return w;
}

function prevWeekRangeOf(first) {
  const prevStart = new Date(first.startDate);
  prevStart.setDate(prevStart.getDate() - 7);
  const prevEnd = new Date(prevStart);
  prevEnd.setDate(prevEnd.getDate() + (WEEK_LEN - 1));
  return {
    idx: 0,
    startStr: formatYMD(prevStart),
    endStr: formatYMD(prevEnd),
    startDate: prevStart, endDate: prevEnd,
    sd: prevStart.getDate(), sm: prevStart.getMonth() + 1, sy: prevStart.getFullYear(),
    ed: prevEnd.getDate(), em: prevEnd.getMonth() + 1, ey: prevEnd.getFullYear(),
    days: WEEK_LEN
  };
}

function ymAdd(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthPeriod(ym, withYear, crossYear) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const mS = BULAN_SINGKAT[m - 1];
  const namaBulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return {
    idx: 0, ym,
    startStr: `${ym}-01`, endStr: `${ym}-${String(last).padStart(2, '0')}`,
    days: last,
    tag: withYear ? `${namaBulan[m - 1]} ${y}` : namaBulan[m - 1],
    periodeText: `1–${last} ${mS} ${y}`,
    short: crossYear ? `${mS} ${String(y).slice(2)}` : mS,
    axisTag: mS
  };
}

function monthRangesFor(from, to) {
  const out = [];
  let cur = from;
  const cross = from.slice(0, 4) !== to.slice(0, 4);
  let i = 1;
  while (cur <= to && out.length < 60) {
    const mp = monthPeriod(cur, cross || from !== to, cross);
    mp.idx = i++;
    out.push(mp);
    cur = ymAdd(cur, 1);
  }
  return out;
}

function weekRangesForSpan(from, to) {
  const seen = new Map();
  const clip = weeklyBatas() === 'bulan';
  let cur = from, guard = 0;
  while (cur <= to && guard++ < 60) {
    (clip ? clippedWeeksForMonth(cur) : getWeekRanges(cur)).forEach(w => { if (!seen.has(w.startStr)) seen.set(w.startStr, w); });
    cur = ymAdd(cur, 1);
  }
  const list = [...seen.values()].sort((a, b) => a.startStr < b.startStr ? -1 : 1);
  list.forEach((w, i) => { w.idx = i + 1; makeWeekPeriod(w, `${w.sd} ${BULAN_SINGKAT[w.sm - 1]}`); });
  return list;
}

function weeklyBatas() { const el = document.getElementById('minggu-batas'); return el ? el.value : 'bulan'; }

// Minggu dipotong per bulan: tiap tanggal 1..akhir bulan masuk tepat satu periode (Senin–Minggu, potong di tgl 1 & akhir bulan)
function clippedWeeksForMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const blocks = [];
  let d = 1;
  while (d <= last) {
    const dow = new Date(y, m - 1, d).getDay();
    const toSun = dow === 0 ? 0 : 7 - dow;
    const end = Math.min(last, d + toSun);
    blocks.push({ s: d, e: end });
    d = end + 1;
  }
  // tgl 1 jatuh di hari Minggu: gabung ke minggu berikutnya supaya tidak ada "minggu" 1 hari
  if (blocks.length > 1 && new Date(y, m - 1, 1).getDay() === 0) { blocks[1].s = blocks[0].s; blocks.shift(); }
  return blocks.map((b, i) => {
    const ws = new Date(y, m - 1, b.s), we = new Date(y, m - 1, b.e);
    return { idx: i + 1, startStr: formatYMD(ws), endStr: formatYMD(we), startDate: ws, endDate: we,
      sd: b.s, sm: m, sy: y, ed: b.e, em: m, ey: y, days: b.e - b.s + 1 };
  });
}

function prevClippedRangeOf(first) {
  const e = new Date(first.startDate); e.setDate(e.getDate() - 1);
  const st = new Date(e); st.setDate(st.getDate() - 6);
  return { idx: 0, startStr: formatYMD(st), endStr: formatYMD(e), startDate: st, endDate: e,
    sd: st.getDate(), sm: st.getMonth() + 1, sy: st.getFullYear(), ed: e.getDate(), em: e.getMonth() + 1, ey: e.getFullYear(), days: 7 };
}

function computeWeeklyPanenForMonth(ym) {
  const clip = weeklyBatas() === 'bulan';
  const monthRanges = (clip ? clippedWeeksForMonth(ym) : getWeekRanges(ym)).map(w => makeWeekPeriod(w, 'Minggu ' + w.idx));
  if (!monthRanges.length) return [];
  return aggregatePeriods(monthRanges, clip ? prevClippedRangeOf(monthRanges[0]) : prevWeekRangeOf(monthRanges[0]));
}

function weeklyMode() { const el = document.getElementById('minggu-mode'); return el ? el.value : 'bulan'; }
function weeklyUnit() {
  const m = weeklyMode();
  if (m === 'bulan') return 'minggu';
  if (m === 'tahun') return 'bulan';
  const r = document.getElementById('minggu-rinci');
  return (r && r.value === 'minggu') ? 'minggu' : 'bulan';
}
function weeklyUnitName() { return weeklyUnit() === 'minggu' ? 'minggu' : 'bulan'; }

function weeklySpan() {
  const mode = weeklyMode();
  const cur = todayLocal().substring(0, 7);
  const v = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  if (mode === 'tahun') {
    const y = v('minggu-tahun') || cur.slice(0, 4);
    return { mode, from: `${y}-01`, to: `${y}-12`, label: `Tahun ${y}`, fileKey: y };
  }
  if (mode === 'rentang') {
    let from = v('minggu-bulan') || cur, to = v('minggu-bulan-sampai') || from;
    if (from > to) { const t = from; from = to; to = t; }
    return { mode, from, to, label: from === to ? formatBulanIndo(from) : `${formatBulanIndo(from)} – ${formatBulanIndo(to)}`, fileKey: `${from}_${to}` };
  }
  const ym = v('minggu-bulan') || cur;
  return { mode, from: ym, to: ym, label: formatBulanIndo(ym), fileKey: ym };
}

function computeWeeklyPeriods(span, unit) {
  if (unit === 'minggu') {
    if (span.mode === 'bulan') return computeWeeklyPanenForMonth(span.from);
    const ranges = weekRangesForSpan(span.from, span.to);
    if (!ranges.length) return [];
    return aggregatePeriods(ranges, weeklyBatas() === 'bulan' ? prevClippedRangeOf(ranges[0]) : prevWeekRangeOf(ranges[0]));
  }
  const ranges = monthRangesFor(span.from, span.to);
  if (!ranges.length) return [];
  const cross = span.from.slice(0, 4) !== span.to.slice(0, 4);
  const prev = monthPeriod(ymAdd(span.from, -1), true, cross);
  return aggregatePeriods(ranges, prev).filter(w => w.daysWithData > 0);
}

function syncWeeklyControls() {
  const mode = weeklyMode();
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? '' : 'none'; };
  show('wk-w-sampai', mode === 'rentang');
  show('wk-w-bulan', mode !== 'tahun');
  show('wk-w-tahun', mode === 'tahun');
  show('wk-w-rinci', mode === 'rentang');
  show('wk-w-batas', weeklyUnit() === 'minggu');
  const lb = document.getElementById('wk-l-bulan'); if (lb) lb.textContent = mode === 'rentang' ? 'Dari bulan' : 'Bulan';
  const sm = document.getElementById('minggu-bulan-sampai');
  const bm = document.getElementById('minggu-bulan');
  if (sm && !sm.value && bm) sm.value = bm.value;
  const ys = document.getElementById('minggu-tahun');
  if (ys) {
    const years = new Set([String(new Date().getFullYear())]);
    try { JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]').forEach(x => { if (x.tgl) years.add(x.tgl.substring(0, 4)); }); } catch (e) { /* abaikan */ }
    const list = [...years].sort().reverse();
    if (ys.options.length !== list.length || [...ys.options].some((o, i) => o.value !== list[i])) {
      const keep = ys.value;
      ys.innerHTML = list.map(y => `<option value="${y}">${y}</option>`).join('');
      ys.value = list.includes(keep) ? keep : list[0];
    }
  }
}

function aggregatePeriods(monthRanges, prevRange) {
  const allRanges = [prevRange, ...monthRanges];
  const result = allRanges.map(w => ({
    ...w, hatsu: 0, gradeA: 0, gradeB: 0, reject: 0, total: 0,
    k_hatsu: 0, k_gradeA: 0, k_gradeB: 0, k_reject: 0, k_total: 0, daysSet: new Set()
  }));
  const allDb = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const ghSel = weekGh();
  const db = filterGh(allDb, ghSel);
  // Reject kirim (Fresh/Frozen) tercampur GH 1 & 2 -> dibagi ke GH sesuai dasar alokasi dashboard
  const alokFn = buildAlokasiGlobal(allDb);
  db.forEach(item => {
    if (!item.tgl) return;
    const w = result.find(x => item.tgl >= x.startStr && item.tgl <= x.endStr);
    if (!w) return;
    w.k_hatsu  += item.k_hatsu || 0;
    w.k_gradeA += item.k_a11 || 0;
    w.k_gradeB += item.k_a15 || 0;
    if (item.gh === 'GLOBAL') w.k_reject += gKirimOf(item) || 0;
    else if (ghSel !== 'all') { const a = alokFn(item); w.k_reject += (a.k_frozen || 0) + (a.k_rfresh || 0); }
    w.hatsu  += item.p_hatsu  || 0;
    w.gradeA += item.p_gradea || 0;
    w.gradeB += item.p_gradeb || 0;
    w.reject += (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
    w.daysSet.add(item.tgl);
  });
  result.forEach(w => {
    w.total = w.hatsu + w.gradeA + w.gradeB + w.reject;
    w.k_total = w.k_hatsu + w.k_gradeA + w.k_gradeB + w.k_reject;
    w.daysWithData = w.daysSet.size;
  });
  for (let i = 1; i < result.length; i++) {
    const w = result[i], p = result[i - 1];
    WEEK_GRADES.forEach(g => {
      const cv = w[g.key], pv = p[g.key];
      if (pv > 0) { w['d_' + g.key] = (cv - pv) / pv * 100; w['dnew_' + g.key] = false; }
      else if (cv > 0) { w['d_' + g.key] = null; w['dnew_' + g.key] = true; }
      else { w['d_' + g.key] = null; w['dnew_' + g.key] = false; }
    });
    WEEK_GRADES.forEach(g => {
      const cv = w['k_' + g.key], pv = p['k_' + g.key];
      if (pv > 0) { w['dk_' + g.key] = (cv - pv) / pv * 100; w['dknew_' + g.key] = false; }
      else { w['dk_' + g.key] = null; w['dknew_' + g.key] = cv > 0; }
    });
    if (p.k_total > 0) { w.dk_total = (w.k_total - p.k_total) / p.k_total * 100; w.dknew_total = false; }
    else { w.dk_total = null; w.dknew_total = w.k_total > 0; }
    if (p.total > 0) { w.d_total = (w.total - p.total) / p.total * 100; w.dnew_total = false; }
    else if (w.total > 0) { w.d_total = null; w.dnew_total = true; }
    else { w.d_total = null; w.dnew_total = false; }
  }
  return result.slice(1);
}

function renderWeeklyPanen() {
  const bulanEl = document.getElementById('minggu-bulan');
  if (!bulanEl) return;
  if (!bulanEl.value) bulanEl.value = todayLocal().substring(0, 7);
  syncWeeklyControls();
  const ym = bulanEl.value;
  const span = weeklySpan();
  const unit = weeklyUnit();
  const uName = weeklyUnitName();
  const weeks = computeWeeklyPeriods(span, unit);

  const thTag = document.getElementById('wk-th-tag'), thPer = document.getElementById('wk-th-periode');
  if (thTag) thTag.textContent = unit === 'bulan' ? 'Bulan' : (span.mode === 'bulan' ? 'Minggu' : 'Minggu mulai');
  if (thPer) thPer.textContent = (unit === 'bulan' || weeklyBatas() === 'bulan') ? 'Periode (tanggal)' : 'Periode (Senin–Sabtu)';

  const howTo = weeklyDataMode() === 'both' ? '<div style="margin-top:.5rem;font-size:.8rem;"><b>Cara baca:</b> <b>Panen</b> = hasil panen (Kg) · <b>Kirim</b> = yang dikirim ke Hyoshii (Kg) · <b>Terkirim</b> = Kirim ÷ Panen (<span style="color:#15803d;font-weight:700;">hijau ≥90%</span>, <span style="color:#c2410c;font-weight:700;">oranye ≥75%</span>, <span style="color:#b91c1c;font-weight:700;">merah &lt;75%</span>). Kolom Reject tidak ada %, karena reject kirim sudah termasuk reject packing.</div>' : '';
  if (weeks.length) {
    const clip = weeklyBatas() === 'bulan';
    document.getElementById('minggu-period-info').innerHTML = (unit === 'minggu' && span.mode === 'bulan')
      ? (clip
        ? `<b>${ghLabelOf(weekGh())}</b> · <b>${formatBulanIndo(ym)}</b> per minggu, dipotong tanggal <b>1–${new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate()}</b> (Senin–Minggu) — `
        : `<b>${ghLabelOf(weekGh())}</b> · Menampilkan minggu <b>(Senin–Sabtu)</b> yang beririsan dengan <b>${formatBulanIndo(ym)}</b> — `) +
        weeks.map(w => `Minggu ${w.idx}: <b>${weekLabel(w)}</b>`).join(' &nbsp;·&nbsp; ') + howTo
      : `<b>${ghLabelOf(weekGh())}</b> · <b>${span.label}</b> · per <b>${uName}</b>${unit === 'minggu' ? (clip ? ' (Senin–Minggu, dipotong per bulan)' : ' (Senin–Sabtu)') : ' (hanya bulan yang ada datanya)'} — ${weeks.length} ${uName}` + howTo;
  } else {
    document.getElementById('minggu-period-info').textContent = unit === 'minggu' ? 'Tidak ada minggu untuk periode ini.' : 'Belum ada data panen pada periode ini.';
  }

  renderWeeklyChart(weeks);

  const tbody = document.getElementById('weekly-body');
  const footEl = document.getElementById('weekly-foot');

  if (!weeks.some(w => w.daysWithData > 0)) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;padding:1rem;">Belum ada data panen untuk periode ini</td></tr>';
    footEl.innerHTML = '';
    weeklyExportData = null;
    return;
  }

  const totals = { hatsu: 0, gradeA: 0, gradeB: 0, reject: 0, total: 0, k_hatsu: 0, k_gradeA: 0, k_gradeB: 0, k_reject: 0, k_total: 0 };
  weeks.forEach(w => {
    ['k_hatsu','k_gradeA','k_gradeB','k_reject','k_total'].forEach(k => totals[k] += w[k]);
    totals.hatsu += w.hatsu;
    totals.gradeA += w.gradeA;
    totals.gradeB += w.gradeB;
    totals.reject += w.reject;
    totals.total += w.total;
  });

  const list = weeks;

  const deltaHtml = (d, isNew) => {
    if (isNew) return '<div class="wk-delta up">▲ baru</div>';
    if (d === null || d === undefined) return '<div class="wk-delta flat">–</div>';
    if (Math.abs(d) < 0.05) return '<div class="wk-delta flat">= 0.0%</div>';
    return `<div class="wk-delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% vs ${uName} lalu</div>`;
  };

  const pctHtml = (v, total, label) => {
    if (total <= 0) return '<div class="wk-pct">0%</div>';
    return `<div class="wk-pct">${(v / total * 100).toFixed(1)}% ${label || ('dari total ' + uName)}</div>`;
  };

  const mode = weeklyDataMode();
  const rateOf = (k, p) => p > 0 ? (k / p * 100) : null;
  const ratePill = (pv, kv) => {
    const r = rateOf(kv, pv);
    if (r === null) return '<span class="wk-pill" style="background:#f1f5f9;color:#94a3b8;">–</span>';
    const col = r >= 90 ? ['#dcfce7', '#15803d'] : r >= 75 ? ['#ffedd5', '#c2410c'] : ['#fee2e2', '#b91c1c'];
    return `<span class="wk-pill" style="background:${col[0]};color:${col[1]};">${r.toFixed(1)}%</span>`;
  };
  const cellHtml = (pv, kv, dP, nP, dK, nK, totalRef, refLabel, noRate) => {
    if (mode === 'panen') return `<div class="wk-val">${pv.toFixed(2)}</div>${pctHtml(pv, totalRef.p, refLabel)}${deltaHtml(dP, nP)}`;
    if (mode === 'kirim') return `<div class="wk-val">${kv.toFixed(2)}</div>${pctHtml(kv, totalRef.k, refLabel)}${deltaHtml(dK, nK)}`;
    return `<div class="wk-line"><span class="wk-lbl">Panen</span><span class="wk-val" style="color:#2d5016;">${pv.toFixed(2)}</span></div>` +
      `<div class="wk-line"><span class="wk-lbl">Kirim</span><span class="wk-val" style="color:#2563eb;">${kv.toFixed(2)}</span></div>` +
      (noRate ? '' : `<div class="wk-line" style="margin-top:2px;"><span class="wk-lbl">Terkirim</span>${ratePill(pv, kv)}</div>`);
  };
  tbody.innerHTML = list.map(w => `
    <tr>
      <td class="tgl-col">${w.tag}</td>
      <td class="wk-periode">
        ${w.periodeText}<br>
        <small style="color:#94a3b8;">${w.days} hari · ${w.daysWithData} hari terisi data</small>
      </td>
      ${WEEK_GRADES.map(g => `<td>${cellHtml(w[g.key], w['k_' + g.key], w['d_' + g.key], w['dnew_' + g.key], w['dk_' + g.key], w['dknew_' + g.key], { p: w.total, k: w.k_total }, 'dari total ' + uName, g.key === 'reject')}</td>`).join('')}
      <td class="col-total">${cellHtml(w.total, w.k_total, w.d_total, w.dnew_total, w.dk_total, w.dknew_total, { p: totals.total, k: totals.k_total }, 'dari total periode')}</td>
    </tr>`).join('');

  // --- HITUNG TOTAL BAWAH TABEL ---
  const totalShown = { hatsu: 0, gradeA: 0, gradeB: 0, reject: 0, total: 0, k_hatsu: 0, k_gradeA: 0, k_gradeB: 0, k_reject: 0, k_total: 0 };
  list.forEach(w => {
    ['k_hatsu','k_gradeA','k_gradeB','k_reject','k_total'].forEach(k => totalShown[k] += w[k]);
    totalShown.hatsu += w.hatsu;
    totalShown.gradeA += w.gradeA;
    totalShown.gradeB += w.gradeB;
    totalShown.reject += w.reject;
    totalShown.total += w.total;
  });

  weeklyExportData = { ym, span, unit, batas: weeklyBatas(), list, totals: totalShown, monthTotal: totals.total, monthKTotal: totals.k_total, mode };

  // --- RENDER BARIS TOTAL ---
  const fv = key => {
    const pk = totalShown[key], kk = totalShown['k_' + key];
    if (mode === 'panen') return pk.toFixed(2);
    if (mode === 'kirim') return kk.toFixed(2);
    const ln = (l, v) => `<div class="wk-line"><span style="font-size:.64rem;font-weight:700;color:#d9ead0;">${l}</span><span>${v}</span></div>`;
    return ln('Panen', pk.toFixed(2)) + ln('Kirim', `<span style="color:#bfdbfe;">${kk.toFixed(2)}</span>`) +
      ((pk > 0 && key !== 'reject') ? ln('Terkirim', (kk / pk * 100).toFixed(1) + '%') : '');
  };
  const fcell = key => `<td style="background:#2d5016;color:#fff;font-weight:bold;font-size:0.9rem;text-align:right;">${fv(key)}</td>`;
  footEl.innerHTML = `<tr>
    <td class="tgl-col" style="background:#2d5016;color:#fff;">TOTAL</td>
    <td class="wk-periode" style="background:#2d5016;color:#fff;">Total Keseluruhan</td>
    ${fcell('hatsu')}${fcell('gradeA')}${fcell('gradeB')}${fcell('reject')}${fcell('total')}
  </tr>`;
}

function weeklyDataMode() { const el = document.getElementById('minggu-data'); return el ? el.value : 'both'; }

function weeklyDeltaText(d, isNew) {
  if (isNew) return '▲ baru';
  if (d === null || d === undefined) return '–';
  if (Math.abs(d) < 0.05) return '= 0.0%';
  return `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% vs ${weeklyUnitName()} lalu`;
}

function weeklyPctText(v, total, label) {
  if (total <= 0) return '0%';
  return `${(v / total * 100).toFixed(1)}% ${label}`;
}

async function downloadWeeklyImage() {
  renderWeeklyPanen();
  const d = weeklyExportData;
  if (!d) { showToast('Belum ada data panen untuk bulan ini', 'error'); return; }
  const ghLabel = ghLabelOf(weekGh());

  const cols = [{ k: null, w: 96 }, { k: null, w: 158 }]
    .concat(WEEK_GRADES.map(g => ({ k: g.key, w: 172, label: g.label + ' (Kg)' })))
    .concat([{ k: 'total', w: 172, label: 'Total (Kg)' }]);
  const W = cols.reduce((a, c) => a + c.w, 0);
  const rowH = 64, headH = 34, topH = 86;
  const rows = d.list;

  // --- Grafik (SVG di halaman) ikut masuk gambar, diletakkan di atas tabel ---
  const loadSvg = svgEl => new Promise(res => {
    try {
      const vb = (svgEl.getAttribute('viewBox') || '').split(/\s+/).map(Number);
      if (vb.length !== 4 || !vb[2] || !vb[3]) return res(null);
      const cl = svgEl.cloneNode(true);
      cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      cl.setAttribute('width', vb[2]); cl.setAttribute('height', vb[3]);
      cl.removeAttribute('style'); cl.removeAttribute('class');
      cl.setAttribute('font-family', 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif');
      const img = new Image();
      img.onload = () => res({ img, w: vb[2], h: vb[3] });
      img.onerror = () => res(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl));
    } catch (e) { res(null); }
  });
  const chartImgs = (await Promise.all([...document.querySelectorAll('#chart-weekly svg')].map(loadSvg))).filter(Boolean);
  const cPad = 12, legendH = 28;
  const cCols = d.mode === 'both' ? (d.list.length > 6 ? 1 : 3) : 1;
  const cellW = (W - cPad * (cCols + 1)) / cCols;
  const chartLayout = [];
  let chartBlockH = 0;
  if (chartImgs.length) {
    let cy = cPad;
    for (let i = 0; i < chartImgs.length; i += cCols) {
      const rowItems = chartImgs.slice(i, i + cCols).map(o => {
        const sc1 = Math.min(cellW / o.w, d.mode === 'both' ? 9 : 1.3);
        return { o, dw: o.w * sc1, dh: o.h * sc1 };
      });
      const rh = Math.max(...rowItems.map(r => r.dh));
      rowItems.forEach((r, k) => {
        const slotX = cPad + k * (cellW + cPad);
        chartLayout.push({ o: r.o, x: slotX + (cellW - r.dw) / 2, y: cy, w: r.dw, h: r.dh });
      });
      cy += rh + cPad;
    }
    chartBlockH = cy + legendH;
  }
  const H = topH + chartBlockH + headH + rows.length * rowH + rowH;
  const sc = 2;
  const cv = document.createElement('canvas');
  cv.width = W * sc; cv.height = H * sc;
  const c = cv.getContext('2d');
  c.scale(sc, sc);
  const F = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const txt = (t, x, y, o) => {
    o = o || {};
    c.font = `${o.b ? '700' : '400'} ${o.s || 12}px ${F}`;
    c.fillStyle = o.c || '#1a1a18';
    c.textAlign = o.a || 'left';
    c.textBaseline = 'middle';
    c.fillText(String(t), x, y);
  };
  const dcol = t => t.startsWith('▲') ? '#16a34a' : t.startsWith('▼') ? '#dc2626' : '#94a3b8';

  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2d5016'; c.fillRect(0, 0, W, topH);
  txt(d.unit === 'minggu' ? (d.batas === 'bulan' ? 'Persebaran Panen & Kirim per Minggu (dipotong tanggal bulan)' : 'Persebaran Panen & Kirim per Minggu (Senin–Sabtu)') : 'Persebaran Panen & Kirim per Bulan', 16, 28, { b: 1, s: 18, c: '#fff' });
  txt(`${ghLabel} · ${d.span.label} · ${({ both: 'Panen vs Kirim (Kg)', panen: 'Panen', kirim: 'Pengiriman' })[d.mode]} · Hatsuhana · Grade A · Grade B · Reject`, 16, 54, { s: 13, c: '#e2f0d9' });
  txt('PT. Agri Wangi Berry — Processing', 16, 72, { s: 11, c: '#bbd8a5' });

  if (chartBlockH) {
    chartLayout.forEach(it => c.drawImage(it.o.img, it.x, topH + it.y, it.w, it.h));
    const ly = topH + chartBlockH - legendH / 2;
    if (d.mode === 'both') {
      txt('Batang warna = Panen · abu = Terkirim · % di bawah label = rate kirim (hijau ≥90%, oranye ≥75%, merah <75%) · Tabel: Panen, Kirim (Kg) dan % Terkirim = Kirim ÷ Panen', 16, ly, { s: 11, c: '#64748b' });
    } else {
      let lx = 16;
      WEEK_GRADES.forEach(g => {
        c.fillStyle = g.color; c.fillRect(lx, ly - 5, 10, 10);
        txt(g.label, lx + 15, ly, { s: 11, c: '#475569' });
        lx += 30 + g.label.length * 7;
      });
    }
    c.strokeStyle = '#e5e7eb'; c.beginPath(); c.moveTo(0, topH + chartBlockH); c.lineTo(W, topH + chartBlockH); c.stroke();
    c.translate(0, chartBlockH);
  }

  let x = 0;
  c.fillStyle = '#e8f0e2'; c.fillRect(0, topH, W, headH);
  const heads = [d.unit === 'bulan' ? 'Bulan' : (d.span.mode === 'bulan' ? 'Minggu' : 'Mulai'), 'Periode'].concat(cols.slice(2).map(z => z.label));
  cols.forEach((col, i) => {
    txt(heads[i], x + (i < 2 ? 10 : col.w / 2), topH + headH / 2, { b: 1, s: 12, c: '#2d5016', a: i < 2 ? 'left' : 'center' });
    x += col.w;
  });

  const drawRow = (y, label, periode, cells, bg, fg, sub) => {
    c.fillStyle = bg; c.fillRect(0, y, W, rowH);
    c.strokeStyle = '#e5e7eb'; c.beginPath(); c.moveTo(0, y + rowH); c.lineTo(W, y + rowH); c.stroke();
    let cx = 0;
    txt(label, 10, y + rowH / 2, { b: 1, s: 12, c: fg });
    cx += cols[0].w;
    periode.forEach((ln, i) => txt(ln, cx + 8, y + rowH / 2 + (i - (periode.length - 1) / 2) * 15, { s: 11, c: i ? sub : fg }));
    cx += cols[1].w;
    cells.forEach((cell, i) => {
      const col = cols[2 + i];
      const mid = cx + col.w / 2;
      if (cell.kg2 !== undefined) {
        const dark = bg === '#2d5016';
        const lx = cx + 14, rx = cx + col.w - 14, lc = dark ? '#d9ead0' : '#64748b';
        txt('Panen', lx, y + 16, { s: 10.5, c: lc });
        txt(cell.kg, rx, y + 16, { b: 1, s: 14, c: dark ? '#ffffff' : '#2d5016', a: 'right' });
        txt('Kirim', lx, y + 34, { s: 10.5, c: lc });
        txt(cell.kg2, rx, y + 34, { b: 1, s: 14, c: dark ? '#bfdbfe' : '#2563eb', a: 'right' });
        if (cell.pct) {
          const rc = cell.rate === null ? sub : (cell.rate >= 90 ? '#15803d' : cell.rate >= 75 ? '#c2410c' : '#b91c1c');
          txt('Terkirim', lx, y + 51, { s: 10.5, c: lc });
          txt(cell.pct.replace('rate ', ''), rx, y + 51, { b: 1, s: 12, c: dark ? '#ffffff' : rc, a: 'right' });
        }
        cx += col.w; return;
      }
      txt(cell.kg, mid, y + 16, { b: 1, s: 14, c: fg, a: 'center' });
      txt(cell.pct, mid, y + 34, { s: 10.5, c: sub, a: 'center' });
      if (cell.delta) txt(cell.delta, mid, y + 50, { b: 1, s: 10.5, c: bg === '#0d9488' ? '#ccfbf1' : dcol(cell.delta), a: 'center' });
      cx += col.w;
    });
  };

  let y = topH + headH;
  rows.forEach((w, idx) => {
    const mk = (pv, kv, dP, nP, dK, nK, refP, refK, lbl, noRate) => {
      if (d.mode === 'kirim') return { kg: kv.toFixed(2), pct: weeklyPctText(kv, refK, lbl), delta: weeklyDeltaText(dK, nK) };
      if (d.mode === 'panen') return { kg: pv.toFixed(2), pct: weeklyPctText(pv, refP, lbl), delta: weeklyDeltaText(dP, nP) };
      return { kg: pv.toFixed(2), kg2: kv.toFixed(2), pct: noRate ? '' : 'rate ' + (pv > 0 ? (kv / pv * 100).toFixed(1) + '%' : '–'), rate: noRate ? null : (pv > 0 ? kv / pv * 100 : null) };
    };
    const cells = WEEK_GRADES.map(g => mk(w[g.key], w['k_' + g.key], w['d_' + g.key], w['dnew_' + g.key], w['dk_' + g.key], w['dknew_' + g.key], w.total, w.k_total, 'dari total ' + weeklyUnitName(), g.key === 'reject'));
    cells.push(mk(w.total, w.k_total, w.d_total, w.dnew_total, w.dk_total, w.dknew_total, d.monthTotal, d.monthKTotal, 'dari total periode'));
    drawRow(y, w.tag, [w.periodeText, `${w.days} hari · ${w.daysWithData} terisi`], cells, idx % 2 ? '#f8faf7' : '#ffffff', '#1a1a18', '#64748b');
    y += rowH;
  });

  const tt = key => {
    const pv = d.totals[key], kv = d.totals['k_' + key];
    if (d.mode === 'kirim') return { kg: kv.toFixed(2), pct: key === 'total' ? '' : weeklyPctText(kv, d.totals.k_total, 'dari total'), delta: '' };
    if (d.mode === 'panen') return { kg: pv.toFixed(2), pct: key === 'total' ? '' : weeklyPctText(pv, d.totals.total, 'dari total'), delta: '' };
    return { kg: pv.toFixed(2), kg2: kv.toFixed(2), pct: key === 'reject' ? '' : 'rate ' + (pv > 0 ? (kv / pv * 100).toFixed(1) + '%' : '–'), rate: key === 'reject' ? null : (pv > 0 ? kv / pv * 100 : null) };
  };
  const tot = WEEK_GRADES.map(g => tt(g.key)); tot.push(tt('total'));
  drawRow(y, 'TOTAL', ['Total keseluruhan'], tot, '#2d5016', '#ffffff', '#d9ead0');
  y += rowH;

  cv.toBlob(blob => {
    if (!blob) { showToast('Gagal membuat gambar', 'error'); return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `persebaran_panen_${d.unit === 'minggu' ? 'mingguan' : 'bulanan'}_${d.span.fileKey}_${ghLabel.replace(/\s/g, '').toLowerCase()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    showToast('📸 Screenshot tersimpan');
  }, 'image/png');
}

function renderWeeklyChart(weeks) {
  const el = document.getElementById('chart-weekly');
  if (!el) return;
  if (!weeks.length || !weeks.some(w => w.daysWithData > 0)) {
    el.innerHTML = '<div style="text-align:center;color:#999;padding:2rem;">Belum ada data panen untuk grafik mingguan</div>';
    return;
  }
  const mode = weeklyDataMode();
  if (mode === 'both') { renderWeeklyCompare(el, weeks); return; }
  const pref = mode === 'kirim' ? 'k_' : '';
  const W = Math.max(560, weeks.length * 150);
  const H = 320;
  const padL = 58, padR = 20, padT = 24, padB = 92;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  let maxVal = 0;
  weeks.forEach(w => { WEEK_GRADES.forEach(g => { maxVal = Math.max(maxVal, w[pref + g.key]); }); });
  maxVal = Math.ceil((maxVal || 1) * 1.18);
  const slotW = chartW / weeks.length;
  const barW = Math.min(22, slotW / 5.6);
  const groupW = barW * WEEK_GRADES.length + 4 * (WEEK_GRADES.length - 1);
  const mS = BULAN_SINGKAT;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" preserveAspectRatio="xMidYMid meet" style="min-width:${W}px;">`;
  for (let i = 0; i <= 4; i++) {
    const y = padT + chartH * i / 4;
    const val = maxVal * (1 - i / 4);
    svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e7eb"/>`;
    svg += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#888">${val.toFixed(0)}</text>`;
  }
  weeks.forEach((w, i) => {
    const slotX = padL + chartW * i / weeks.length;
    const cx = slotX + slotW / 2;
    const x0 = cx - groupW / 2;
    WEEK_GRADES.forEach((g, gi) => {
      const val = w[pref + g.key];
      const h = (val / maxVal) * chartH;
      const x = x0 + gi * (barW + 4);
      const y = padT + chartH - h;
      svg += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(0, h)}" fill="${g.color}" rx="2"><title>${w.tag} (${w.periodeText}) · ${g.label}: ${val.toFixed(2)} Kg</title></rect>`;
      if (val > 0) svg += `<text x="${x + barW / 2}" y="${y - 3}" text-anchor="middle" font-size="8.5" fill="#555">${val.toFixed(0)}</text>`;
    });
    svg += `<text x="${cx}" y="${H - padB + 18}" text-anchor="middle" font-size="11" font-weight="700" fill="#444">${w.tag}</text>`;
    svg += `<text x="${cx}" y="${H - padB + 32}" text-anchor="middle" font-size="9.5" fill="#888">${w.short}</text>`;
    svg += `<text x="${cx}" y="${H - padB + 46}" text-anchor="middle" font-size="9" fill="#aaa">${w.daysWithData}/${w.days} hari</text>`;
  });
  svg += `<line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#999"/>`;
  svg += `</svg>`;
  el.innerHTML = svg + `<div class="chart-legend">` +
    WEEK_GRADES.map(g => `<span><span class="dot" style="background:${g.color};"></span> ${g.label}</span>`).join('') +
    `</div>`;
}

// Mode "Panen vs Kirim": satu panel kecil per grade (+ Total), batang panen vs kirim per minggu, garis rate kirim
function renderWeeklyCompare(el, weeks) {
  const panels = [{ key: 'total', label: 'Total', color: '#0f172a' }].concat(WEEK_GRADES);
  const mS = BULAN_SINGKAT;
  const W = Math.max(300, weeks.length * 72 + 70), H = 230;
  const padL = 44, padR = 12, padT = 34, padB = 42;
  const cw = W - padL - padR, ch = H - padT - padB;
  const slotW = cw / weeks.length;
  const bw = Math.min(16, slotW / 3);
  const html = panels.map(g => {
    const pk = w => w[g.key], kk = w => w['k_' + g.key];
    let mx = 0; weeks.forEach(w => { mx = Math.max(mx, pk(w), kk(w)); });
    mx = Math.ceil((mx || 1) * 1.2);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" preserveAspectRatio="xMidYMid meet">`;
    svg += `<text x="${padL}" y="16" font-size="13" font-weight="800" fill="${g.color}">${g.label}</text>`;
    for (let i = 0; i <= 3; i++) {
      const y = padT + ch * i / 3;
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e7eb"/>`;
      svg += `<text x="${padL - 5}" y="${y + 3.5}" text-anchor="end" font-size="9" fill="#888">${(mx * (1 - i / 3)).toFixed(0)}</text>`;
    }
    weeks.forEach((w, i) => {
      const cx = padL + slotW * i + slotW / 2;
      [[pk(w), g.color === '#0f172a' ? '#2d5016' : g.color, 'Panen'], [kk(w), '#94a3b8', 'Kirim']].forEach(([v, col, nm], bi) => {
        const h = v / mx * ch, x = cx - bw - 1 + bi * (bw + 2), y = padT + ch - h;
        svg += `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(0, h)}" fill="${col}" rx="2"><title>${w.tag} · ${g.label} ${nm}: ${v.toFixed(2)} Kg</title></rect>`;
        if (v > 0) svg += `<text x="${x + bw / 2}" y="${y - 3}" text-anchor="middle" font-size="8" fill="#555">${v.toFixed(0)}</text>`;
      });
      const r = pk(w) > 0 ? kk(w) / pk(w) * 100 : null;
      svg += `<text x="${cx}" y="${H - padB + 14}" text-anchor="middle" font-size="10" font-weight="700" fill="#444">${w.axisTag}</text>`;
      svg += `<text x="${cx}" y="${H - padB + 27}" text-anchor="middle" font-size="9" font-weight="700" fill="${r === null ? '#aaa' : (r >= 90 ? '#16a34a' : r >= 75 ? '#ea580c' : '#dc2626')}">${r === null ? '–' : r.toFixed(0) + '%'}</text>`;
    });
    svg += `<line x1="${padL}" y1="${padT + ch}" x2="${W - padR}" y2="${padT + ch}" stroke="#999"/></svg>`;
    return `<div style="min-width:0;">${svg}</div>`;
  }).join('');
  el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(${weeks.length > 6 ? 520 : 300}px,1fr));gap:.75rem;">${html}</div>` +
    `<div class="chart-legend"><span><span class="dot" style="background:#2d5016;"></span> Panen (warna grade)</span>` +
    `<span><span class="dot" style="background:#94a3b8;"></span> Terkirim</span>` +
    `<span>% di bawah label = rate kirim (hijau ≥90%, oranye ≥75%, merah &lt;75%)</span></div>`;
}

// ========== SCREENSHOT: PERBANDINGAN BULANAN ==========
async function downloadBulanCompareImage() {
  const period = getBulanComparePeriod();
  const gh = ghLabelOf(dashGh()).replace(/\s/g, '');
  const periodLabel = period.mode === 'all' ? 'SemuaBulan' : `${period.from}_to_${period.to}`;
  const filename = `Rekap_Perbandingan_Bulanan_${periodLabel}_${gh}.png`;
  toggleBulanCompareTable(true); // tabel detail ikut masuk gambar
  await new Promise(r => setTimeout(r, 150));
  captureCardAsImage('panen-bulan-compare-card', filename, true);
}

// ========== LAPORAN HARIAN GABUNGAN (ALL FARM) ==========
// ========== LOGIKA TAMPILAN FORM ==========
function toggleLaporanInput() {
  const jenis = document.getElementById('lap-jenis').value;
  document.getElementById('lap-input-harian').style.display = jenis === 'harian' ? 'block' : 'none';
  document.getElementById('lap-input-mingguan').style.display = jenis === 'mingguan' ? 'block' : 'none';
  document.getElementById('lap-input-bulanan').style.display = jenis === 'bulanan' ? 'block' : 'none';
}

// ========== GENERATE LAPORAN (HARIAN/MINGGUAN/BULANAN) ==========
function generateLaporanGabungan() {
  const jenis = document.getElementById('lap-jenis').value;
  const ghFilter = document.getElementById('lap-gh').value;
  
  let start = '', end = '', labelPeriode = '';

  // 1. Tentukan Rentang Tanggal
  if (jenis === 'harian') {
    const tgl = document.getElementById('lap-tgl-harian').value;
    if (!tgl) { showToast('Pilih tanggal laporan!', 'error'); return; }
    start = tgl; end = tgl;
    labelPeriode = formatTanggalPanjang(tgl);
  } 
  else if (jenis === 'mingguan') {
    const tgl = document.getElementById('lap-tgl-mingguan').value;
    if (!tgl) { showToast('Pilih tanggal di minggu tersebut!', 'error'); return; }
    const d = new Date(tgl);
    const startW = mondayOf(d);
    const endW = new Date(startW);
    endW.setDate(endW.getDate() + 5); // Senin + 5 = Sabtu
    start = formatYMD(startW); 
    end = formatYMD(endW);
    labelPeriode = `Mingguan: ${formatTanggalPanjang(start)} – ${formatTanggalPanjang(end)}`;
  } 
  else if (jenis === 'bulanan') {
    const bln = document.getElementById('lap-tgl-bulanan').value;
    if (!bln) { showToast('Pilih bulan laporan!', 'error'); return; }
    start = `${bln}-01`;
    const [y, m] = bln.split('-');
    const lastDay = new Date(y, m, 0).getDate();
    end = `${bln}-${String(lastDay).padStart(2, '0')}`;
    labelPeriode = `Bulanan: ${formatBulanIndo(bln)}`;
  }

  // 2. Ambil & Filter Data
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  let dailyData = db.filter(x => x.tgl >= start && x.tgl <= end);
  
  if (ghFilter !== 'all') {
    dailyData = dailyData.filter(x => ghOf(x) === ghFilter);
  }

  if (dailyData.length === 0) {
    showToast('Tidak ada data pada periode & GH tersebut.', 'error');
    return;
  }

  // 3. Gabungkan Data (Agregasi)
  let merged = {
    tgl: start === end ? start : `${start}_sd_${end}`, // Penanda
    p_hatsu: 0, p_gradea: 0, p_gradeb: 0,
    rk_crack: 0, rk_poli: 0, rk_hpt: 0,
    rp_crack: 0, rp_poli: 0, rp_hpt: 0, rp_bruise: 0, rp_overripe: 0, rp_kuning: 0, rp_frozen: 0, rp_albino: 0,
    k_hatsu: 0, k_a11: 0, k_a15: 0, 
    k_frozen: 0, k_rfresh: 0,
    m_hatsu: 0, m_a11: 0, m_a15: 0
  };

  const alokLap = buildAlokasiGlobal(db);
  merged._alok = ghFilter !== 'all';
  dailyData.forEach(item => {
    merged.p_hatsu += (item.p_hatsu || 0);
    merged.p_gradea += (item.p_gradea || 0);
    merged.p_gradeb += (item.p_gradeb || 0);
    merged.rk_crack += (item.rk_crack || 0);
    merged.rk_poli += (item.rk_poli || 0);
    merged.rk_hpt += (item.rk_hpt || 0);
    merged.rp_crack += (item.rp_crack || 0);
    merged.rp_poli += (item.rp_poli || 0);
    merged.rp_hpt += (item.rp_hpt || 0);
    merged.rp_bruise += (item.rp_bruise || 0);
    merged.rp_overripe += (item.rp_overripe || 0);
    merged.rp_kuning += (item.rp_kuning || 0);
    merged.rp_frozen += (item.rp_frozen || 0);
    merged.rp_albino += (item.rp_albino || 0);
    merged.k_hatsu += (item.k_hatsu || 0);
    merged.k_a11 += (item.k_a11 || 0);
    merged.k_a15 += (item.k_a15 || 0);
    merged.k_frozen += (item.k_frozen || 0) + (ghFilter !== 'all' ? alokLap(item).k_frozen : 0);
    merged.k_rfresh += (item.k_rfresh || 0) + (ghFilter !== 'all' ? alokLap(item).k_rfresh : 0);
    merged.m_hatsu += (item.m_hatsu || 0);
    merged.m_a11 += (item.m_a11 || 0);
    merged.m_a15 += (item.m_a15 || 0);
  });

  // 4. Render ke Canvas (Kirim label periode & filter GH)
  const ghLabel = ghFilter === 'all' ? 'Semua Farm (Gabungan)' : ghFilter;
  const dataURL = renderCanvasLaporanGabungan(merged, `${ghLabel} • ${labelPeriode}`);
  
  // 5. Buka di Tab Baru
  const w = window.open('');
  w.document.write(`
    <html>
      <head>
        <title>Laporan ${jenis} - ${labelPeriode}</title>
        <style>
          body { margin: 0; display: flex; justify-content: center; align-items: flex-start; background: #e5e7eb; padding: 20px; font-family: system-ui, sans-serif; }
          img { max-width: 100%; height: auto; box-shadow: 0 10px 25px rgba(0,0,0,0.2); border-radius: 8px; }
        </style>
      </head>
      <body>
        <img src="${dataURL}" alt="Laporan Panen">
      </body>
    </html>
  `);
}

// ========== CANVAS LAPORAN ==========
function renderCanvasLaporanGabungan(item, titleText) {
  const W = 1000;
  const H = 1150;
  const sc = 2;
  const cv = document.createElement('canvas');
  cv.width = W * sc; cv.height = H * sc;
  const ctx = cv.getContext('2d');
  ctx.scale(sc, sc);

  const fillRect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const text = (t, x, y, size, color, align, bold) => {
    ctx.font = `${bold ? '700' : '400'} ${size}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.fillText(String(t), x, y);
  };
  const roundRect = (x, y, w, h, r, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.fill();
  };
  const drawPie = (cx, cy, r, parts) => {
    let start = -Math.PI / 2;
    const total = parts.reduce((a, p) => a + p.v, 0);
    if (total <= 0) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fillStyle = '#e5e7eb'; ctx.fill(); return; }
    parts.forEach(p => {
      if (p.v <= 0) return;
      const angle = (p.v / total) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, start + angle);
      ctx.fillStyle = p.c; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      start += angle;
    });
  };

  const fmt = n => (parseFloat(n) || 0).toFixed(2).replace('.', ',');

  fillRect(0, 0, W, H, '#f1f5f9');

  // Header Banner
  fillRect(0, 0, W, 120, '#2d5016');
  text('Laporan Panen & Pengiriman', 40, 50, 26, '#ffffff', 'left', true);
  text(titleText, 40, 85, 18, '#bbf7d0', 'left'); // <-- Menggunakan label periode dinamis
  text('PT. Agri Wangi Berry', W - 40, 60, 16, '#86efac', 'right', true);

  // Tabel Rincian
  const grX = 40, grY = 160, grW = 920, grH = 430;
  roundRect(grX, grY, grW, grH, 12, '#ffffff');
  text('Rincian Panen, Pengiriman & Pack', grX + 30, grY + 35, 18, '#2d5016', 'left', true);
  
  fillRect(grX + 30, grY + 70, grW - 60, 40, '#f1f5f9');
  text('Grade', grX + 60, grY + 90, 15, '#475569', 'left', true);
  text('Panen (Kg)', grX + 320, grY + 90, 15, '#475569', 'right', true);
  text('Kirim (Kg)', grX + 530, grY + 90, 15, '#475569', 'right', true);
  text('% Kirim', grX + 670, grY + 90, 15, '#475569', 'right', true);
  text('Pack (Pcs)', grX + 850, grY + 90, 15, '#475569', 'right', true);

  const rkTotal = (item.rk_crack||0) + (item.rk_poli||0) + (item.rk_hpt||0);
  const totalKirimSemua = item.k_hatsu + item.k_a11 + item.k_a15 + item.k_frozen + item.k_rfresh;

  const rows = [
    { name: 'Hatsuhana', p: item.p_hatsu, k: item.k_hatsu, m: item.m_hatsu, color: '#1e40af' },
    { name: 'Grade A', p: item.p_gradea, k: item.k_a11, m: item.m_a11, color: '#15803d' },
    { name: 'Grade B', p: item.p_gradeb, k: item.k_a15, m: item.m_a15, color: '#b45309' },
    { name: 'Reject Kebun', p: rkTotal, k: 0, m: 0, color: '#dc2626' },
    { name: item._alok ? 'Reject Frozen (porsi GH)' : 'Reject Frozen (Global)', p: 0, k: item.k_frozen, m: 0, color: '#7c3aed' },
    { name: item._alok ? 'Reject Fresh (porsi GH)' : 'Reject Fresh (Global)', p: 0, k: item.k_rfresh, m: 0, color: '#0891b2' }
  ];

  rows.forEach((row, i) => {
    const ry = grY + 120 + (i * 45);
    text(row.name, grX + 60, ry + 20, 16, row.color, 'left', true);
    
    if (row.p > 0) text(fmt(row.p), grX + 320, ry + 20, 16, row.color, 'right', row.name === 'Reject Kebun');
    else text('-', grX + 320, ry + 20, 16, '#94a3b8', 'right');

    if (row.k > 0) {
      const totalP = row.name.startsWith('Reject F') ? 0 : row.p + (row.name !== 'Reject Kebun' ? rkTotal : 0);
      const pctK = totalP > 0 ? (row.k / totalP * 100) : 0;
      
      text(fmt(row.k), grX + 530, ry + 20, 16, '#1e293b', 'right');
      if (totalP > 0) text(pctK.toFixed(1) + '%', grX + 670, ry + 20, 16, '#16a34a', 'right');
      else text('-', grX + 670, ry + 20, 16, '#94a3b8', 'right');
    } else {
      text('-', grX + 530, ry + 20, 16, '#94a3b8', 'right');
      text('-', grX + 670, ry + 20, 16, '#94a3b8', 'right');
    }

    text(row.m > 0 ? row.m : '-', grX + 850, ry + 20, 16, '#1e293b', 'right');
    
    ctx.beginPath(); ctx.moveTo(grX+30, ry+45); ctx.lineTo(grX+grW-30, ry+45); ctx.strokeStyle='#f1f5f9'; ctx.lineWidth=1; ctx.stroke();
  });

  const ryLine = grY + 120 + (6 * 45);
  ctx.beginPath(); ctx.moveTo(grX+30, ryLine); ctx.lineTo(grX+grW-30, ryLine); ctx.strokeStyle='#cbd5e1'; ctx.lineWidth=2; ctx.stroke();

  const sumP = item.p_hatsu + item.p_gradea + item.p_gradeb + rkTotal;
  const sumM = item.m_hatsu + item.m_a11 + item.m_a15;
  const pctTotalK = sumP > 0 ? (totalKirimSemua / sumP * 100) : 0;

  const ryTotal = ryLine + 25;
  text('TOTAL', grX + 60, ryTotal, 18, '#0f172a', 'left', true);
  text(fmt(sumP), grX + 320, ryTotal, 18, '#0f172a', 'right', true);
  text(fmt(totalKirimSemua), grX + 530, ryTotal, 18, '#0f172a', 'right', true);
  text(pctTotalK.toFixed(1) + '%', grX + 670, ryTotal, 18, '#16a34a', 'right', true);
  text(sumM, grX + 850, ryTotal, 18, '#0f172a', 'right', true);

  // Komposisi Reject
  const rjX = 40, rjY = 620, rjW = 450, rjH = 460;
  roundRect(rjX, rjY, rjW, rjH, 12, '#ffffff');
  text('Komposisi Reject', rjX + 30, rjY + 35, 18, '#2d5016', 'left', true);

  const rejects = [
    { label: 'Cracking', v: (item.rk_crack || 0) + (item.rp_crack||0), c: '#dc2626' },
    { label: 'Polinasi', v: (item.rk_poli || 0) + (item.rp_poli||0), c: '#ea580c' },
    { label: 'HPT', v: (item.rk_hpt || 0) + (item.rp_hpt||0), c: '#f59e0b' },
    { label: 'Bruise', v: item.rp_bruise||0, c: '#84cc16' },
    { label: 'Overripe', v: item.rp_overripe||0, c: '#0891b2' },
    { label: 'Buah Kuning', v: item.rp_kuning||0, c: '#eab308' },
    { label: 'Frozen (Reject)', v: item.rp_frozen||0, c: '#7c3aed' },
    { label: 'Albino', v: item.rp_albino||0, c: '#db2777' }
  ].filter(r => r.v > 0);
  
  const totalReject = rejects.reduce((a, r) => a + r.v, 0);

  const pieCx = rjX + 110; const pieCy = rjY + 220; const pieR = 95;
  drawPie(pieCx, pieCy, pieR, rejects);
  
  ctx.beginPath(); ctx.arc(pieCx, pieCy, 55, 0, Math.PI*2); ctx.fillStyle = '#ffffff'; ctx.fill();
  text('TOTAL REJECT', pieCx, pieCy - 15, 11, '#64748b', 'center', true);
  text(fmt(totalReject), pieCx, pieCy + 10, 22, '#dc2626', 'center', true);
  text('Kg', pieCx, pieCy + 30, 12, '#64748b', 'center');

  let lgY = rjY + 80;
  rejects.forEach(r => {
    fillRect(rjX + 230, lgY - 8, 14, 14, r.c);
    text(r.label, rjX + 255, lgY, 14, '#1e293b', 'left');
    text(fmt(r.v) + ' kg', rjX + 420, lgY, 14, '#1e293b', 'right', true);
    lgY += 35;
  });

  // Ringkasan
  const smX = 510, smY = 620, smW = 450, smH = 460;
  roundRect(smX, smY, smW, smH, 12, '#ffffff');
  text('Ringkasan Reject & Rate', smX + 30, smY + 35, 18, '#2d5016', 'left', true);

  const rpTotal = (item.rp_crack||0) + (item.rp_poli||0) + (item.rp_hpt||0) + (item.rp_bruise||0) + (item.rp_overripe||0) + (item.rp_kuning||0) + (item.rp_frozen||0) + (item.rp_albino||0);
  const totalPanenAsli = item.p_hatsu + item.p_gradea + item.p_gradeb + rkTotal;
  const rateReject = totalPanenAsli > 0 ? (totalReject / totalPanenAsli * 100) : 0;

  roundRect(smX + 30, smY + 80, smW - 60, 80, 8, '#f0fdf4');
  text('Reject Kebun', smX + 50, smY + 105, 14, '#166534');
  text(fmt(rkTotal) + ' Kg', smX + 50, smY + 135, 24, '#166534', 'left', true);

  roundRect(smX + 30, smY + 175, smW - 60, 80, 8, '#fef2f2');
  text('Reject Processing', smX + 50, smY + 200, 14, '#991b1b');
  text(fmt(rpTotal) + ' Kg', smX + 50, smY + 230, 24, '#991b1b', 'left', true);

  roundRect(smX + 30, smY + 270, smW - 60, 95, 8, '#fff7ed');
  text('Reject Rate', smX + 50, smY + 295, 14, '#9a3412');
  text(rateReject.toFixed(2) + '%', smX + 50, smY + 335, 28, '#ea580c', 'left', true);

  text(`Dibuat pada: ${new Date().toLocaleString('id-ID')}`, W / 2, H - 30, 12, '#94a3b8', 'center');

  return cv.toDataURL('image/png');
}

// ========== ANALISIS BREAKDOWN REJECT BULANAN (PER GH) ==========
function renderRejectBreakdown() {
  const tbody = document.getElementById('reject-breakdown-body');
  if (!tbody) return;

  // Ambil data mentah, abaikan filter GH global agar GH 1 & GH 2 selalu muncul
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const byMonthGh = new Map();

  // Rentang bulan (default 3 bulan terakhir)
  const bdDariEl = document.getElementById('bd-dari'), bdSampaiEl = document.getElementById('bd-sampai');
  if (bdDariEl && bdSampaiEl && (!bdDariEl.value || !bdSampaiEl.value)) {
    const n = new Date(), ym = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    if (!bdSampaiEl.value) bdSampaiEl.value = ym(new Date(n.getFullYear(), n.getMonth(), 1));
    if (!bdDariEl.value) bdDariEl.value = ym(new Date(n.getFullYear(), n.getMonth() - 2, 1));
  }
  let bdDari = bdDariEl ? bdDariEl.value : '', bdSampai = bdSampaiEl ? bdSampaiEl.value : '';
  if (bdDari && bdSampai && bdDari > bdSampai) { const t = bdDari; bdDari = bdSampai; bdSampai = t; bdDariEl.value = bdDari; bdSampaiEl.value = bdSampai; }
  const bdInfo = document.getElementById('bd-info');
  if (bdInfo && bdDari && bdSampai) bdInfo.innerHTML = `Periode: <b>${formatBulanIndo(bdDari)}</b> s/d <b>${formatBulanIndo(bdSampai)}</b> · 2 masalah utama (reject tertinggi) pada setiap GH di tiap bulan.`;

  // 1. Akumulasi data reject per bulan & per GH
  db.forEach(item => {
    if (!item.tgl) return;
    const gh = ghOf(item);
    if (gh === 'GLOBAL') return; // Global tidak punya data panen/reject kebun

    const ym = item.tgl.substring(0, 7); // Format YYYY-MM
    if ((bdDari && ym < bdDari) || (bdSampai && ym > bdSampai)) return;
    const key = `${ym}_${gh}`;

    if (!byMonthGh.has(key)) {
      byMonthGh.set(key, {
        ym: ym, gh: gh,
        crack: 0, poli: 0, hpt: 0, bruise: 0, overripe: 0, kuning: 0, frozen: 0, albino: 0,
        total: 0
      });
    }

    const m = byMonthGh.get(key);
    const crack = (item.rk_crack || 0) + (item.rp_crack || 0);
    const poli = (item.rk_poli || 0) + (item.rp_poli || 0);
    const hpt = (item.rk_hpt || 0) + (item.rp_hpt || 0);
    const bruise = item.rp_bruise || 0;
    const overripe = item.rp_overripe || 0;
    const kuning = item.rp_kuning || 0;
    const frozen = item.rp_frozen || 0;
    const albino = item.rp_albino || 0;

    m.crack += crack; m.poli += poli; m.hpt += hpt; m.bruise += bruise;
    m.overripe += overripe; m.kuning += kuning; m.frozen += frozen; m.albino += albino;
    m.total += (crack + poli + hpt + bruise + overripe + kuning + frozen + albino);
  });

  // 2. Urutkan: Bulan terbaru di atas, lalu urutkan GH 1 lalu GH 2
  const sorted = [...byMonthGh.values()]
    .filter(m => m.total > 0)
    .sort((a, b) => {
      if (a.ym !== b.ym) return b.ym.localeCompare(a.ym);
      return a.gh.localeCompare(b.gh);
    });

  if (!sorted.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;">Belum ada data reject pada rentang bulan ini</td></tr>';
    return;
  }

  const fmt = n => Number(n || 0).toFixed(2);
  const monthCounts = {};
  sorted.forEach(m => { monthCounts[m.ym] = (monthCounts[m.ym] || 0) + 1; });

  let currentMonth = '';
  const nowYM = todayLocal().substring(0, 7);

  // 3. Render tabel
  tbody.innerHTML = sorted.map(m => {
    const categories = [
      { name: 'Cracking', val: m.crack },
      { name: 'Polinasi', val: m.poli },
      { name: 'HPT', val: m.hpt },
      { name: 'Bruise', val: m.bruise },
      { name: 'Overripe', val: m.overripe },
      { name: 'Buah Kuning <80%', val: m.kuning },
      { name: 'Frozen <11 gr', val: m.frozen },
      { name: 'Albino', val: m.albino }
    ].sort((a, b) => b.val - a.val);

    const top1 = categories[0];
    const top2 = categories[1];
    const pct1 = m.total > 0 ? (top1.val / m.total * 100).toFixed(1) : 0;
    const pct2 = (top2 && m.total > 0) ? (top2.val / m.total * 100).toFixed(1) : 0;

    // Logika Rowspan untuk kolom Bulan (biar tidak dobel ketik)
    let monthCell = '';
    if (m.ym !== currentMonth) {
      currentMonth = m.ym;
      const isCurrentMonth = (m.ym === nowYM);
      const badge = isCurrentMonth ? ' <br><span class="notif-badge good">Bulan Ini</span>' : '';
      monthCell = `<td rowspan="${monthCounts[m.ym]}" style="text-align:left; font-weight:700; vertical-align:top; background-color: #f8fafc;">
        ${formatBulanIndo(m.ym)} ${badge}
      </td>`;
    }

    // Warna baris selang-seling untuk bedakan GH
    const trStyle = m.gh === 'GH 1' ? 'background-color: #ffffff;' : 'background-color: #f8fafc;';

    return `
      <tr style="${trStyle}">
        ${monthCell}
        <td style="font-weight:700; color:${m.gh === 'GH 1' ? '#1e40af' : '#b45309'};">${m.gh}</td>
        <td style="font-weight:800; color:#dc2626;">${fmt(m.total)} Kg</td>
        <td style="text-align:left; font-weight:700; color:#ea580c;">
          1. ${top1.name}<br>
          2. ${top2.name}
        </td>
        <td>
          <span class="notif-badge warn" style="font-size:0.8rem; display:inline-block; margin-bottom:4px;">${pct1}%</span><br>
          <span class="notif-badge warn" style="font-size:0.8rem; opacity:0.85;">${pct2}%</span>
        </td>
      </tr>
    `;
  }).join('');
}

// ========== TREN REJECT STAND-ALONE (LINE CHART) ==========
// Fungsi Validasi Maksimal 4 Centang
function handleRejectCheck(el) {
  const checked = document.querySelectorAll('.rej-chk:checked');
  
  // Jika user centang "Total Keseluruhan", hapus centang yang lain
  if (el.value === 'all' && el.checked) {
    document.querySelectorAll('.rej-chk').forEach(chk => { if(chk.value !== 'all') chk.checked = false; });
  } 
  // Jika user centang yang lain, hapus centang "Total Keseluruhan"
  else if (el.value !== 'all' && el.checked) {
    document.querySelector('input[value="all"]').checked = false;
  }

  // Batasi maksimal 4 centang
  const currentChecked = document.querySelectorAll('.rej-chk:checked');
  if (currentChecked.length > 4) { // <--- UBAH JADI 4
    el.checked = false; // Batalkan centang terakhir
    showToast('Maksimal pilih 4 jenis reject agar grafik mudah dibaca!', 'error'); // <--- UBAH TEKSNYA
  }
  
  renderRejectTrendChart();
}

// ========== TREN REJECT STAND-ALONE (SMALL MULTIPLES / TERPISAH) ==========
function renderRejectTrendChart() {
  const el = document.getElementById('chart-reject-trend');
  if (!el) return;

  const dari = document.getElementById('reject-chart-dari').value;
  const sampai = document.getElementById('reject-chart-sampai').value;
  const filterGh = document.getElementById('reject-chart-gh').value;
  
  let jenisArr = Array.from(document.querySelectorAll('.rej-chk:checked')).map(cb => cb.value);
  if (jenisArr.length === 0) jenisArr = ['all'];

  // Tampilan: 'both' (garis % + angka % & Kg), 'pct' (%), 'kg' (berat)
  const modeEl = document.getElementById('reject-chart-mode');
  const lblEl = document.getElementById('reject-chart-label');
  const vMode = modeEl ? modeEl.value : 'both';
  const showLbl = lblEl ? lblEl.checked : true;
  const fmtKg = v => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + ' kg';

  if (!dari || !sampai) return;

  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  let filtered = db.filter(x => x.tgl >= dari && x.tgl <= sampai);
  if (filterGh !== 'all') filtered = filtered.filter(x => ghOf(x) === filterGh);

  if (!filtered.length) {
    el.innerHTML = '<div style="text-align:center;color:#999;padding:2rem;">Tidak ada data pada periode ini</div>';
    return;
  }

  const dates = [...new Set(filtered.map(x => x.tgl))].sort();
  const ghList = filterGh === 'all' ? ['GH 1', 'GH 2'] : [filterGh];
  
  // Warna sekarang konsisten untuk GH (Biru & Oranye)
  const colorMapGh = { 'GH 1': '#2563eb', 'GH 2': '#ea580c' };
  const dashMapGh = { 'GH 1': '0', 'GH 2': '6,4' }; // GH1 solid, GH2 putus-putus
  const labelMap = { 
    all: 'Total Reject (Keseluruhan)', poli: 'Polinasi', crack: 'Cracking', hpt: 'HPT', 
    overripe: 'Overripe', bruise: 'Bruise', kuning: 'Buah Kuning', frozen: 'Frozen', albino: 'Albino' 
  };

  // Siapkan wadah grid untuk grafik-grafik kecil
  let htmlOutput = `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(450px, 1fr)); gap: 1.5rem; width: 100%;">`;

  // Looping untuk setiap JENIS REJECT yang dicentang
  jenisArr.forEach(jenis => {
    
    // 1. Siapkan data untuk jenis reject ini
    const datasets = [];
    ghList.forEach(gh => {
      datasets.push({
        gh: gh,
        label: gh,
        color: colorMapGh[gh],
        dash: dashMapGh[gh],
        data: {}
      });
    });

    datasets.forEach(ds => {
      dates.forEach(d => ds.data[d] = { rej: 0, panen: 0 });
    });

    // Akumulasi data per GH
    filtered.forEach(item => {
      const d = item.tgl;
      const gh = ghOf(item);
      const rkTotal = (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
      const panenTotal = (item.p_hatsu || 0) + (item.p_gradea || 0) + (item.p_gradeb || 0) + rkTotal;

      datasets.forEach(ds => {
        if (ds.gh !== gh) return;
        let rejVal = 0;
        
        if (jenis === 'all') rejVal = rkTotal + (item.rp_crack||0) + (item.rp_poli||0) + (item.rp_hpt||0) + (item.rp_bruise||0) + (item.rp_overripe||0) + (item.rp_kuning||0) + (item.rp_frozen||0) + (item.rp_albino||0);
        else if (jenis === 'crack') rejVal = (item.rk_crack || 0) + (item.rp_crack || 0);
        else if (jenis === 'poli') rejVal = (item.rk_poli || 0) + (item.rp_poli || 0);
        else if (jenis === 'hpt') rejVal = (item.rk_hpt || 0) + (item.rp_hpt || 0);
        else if (jenis === 'bruise') rejVal = item.rp_bruise || 0;
        else if (jenis === 'overripe') rejVal = item.rp_overripe || 0;
        else if (jenis === 'kuning') rejVal = item.rp_kuning || 0;
        else if (jenis === 'frozen') rejVal = item.rp_frozen || 0;
        else if (jenis === 'albino') rejVal = item.rp_albino || 0;

        ds.data[d].rej += rejVal;
        ds.data[d].panen += panenTotal;
      });
    });

    // 2. Cari nilai max Y-axis untuk grafik spesifik ini
    const isKg = vMode === 'kg';
    let maxPct = isKg ? 5 : 2; // Minimal 2% (atau 5 kg) agar grafik tidak terlalu melebar ke atas jika datanya kecil
    datasets.forEach(ds => {
      dates.forEach(d => {
        const dt = ds.data[d];
        dt.pct = dt.panen > 0 ? (dt.rej / dt.panen) * 100 : 0;
        dt.val = isKg ? dt.rej : dt.pct;
        if (dt.val > maxPct) maxPct = dt.val;
      });
    });
    maxPct = Math.ceil(maxPct * 1.25);

    // 3. Setup Dimensi SVG
    const W = Math.max(400, dates.length * 40);
    const H = showLbl ? 270 : 240; // Sedikit lebih pendek karena ada beberapa grafik
    const padL = 50, padR = 20, padT = 30, padB = 48;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const stepX = chartW / Math.max(1, dates.length - 1);

    const getX = idx => padL + (idx * stepX);
    const getY = val => padT + chartH - ((val / maxPct) * chartH);

    let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%; height:auto;">`;

    // Grid & Y-Axis
    for (let i = 0; i <= 4; i++) {
      const val = (maxPct / 4) * i;
      const y = getY(val);
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e5e7eb" stroke-dasharray="${i === 0 ? '0' : '3'}"/>`;
      svg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="9" fill="#64748b">${isKg ? (maxPct < 10 ? val.toFixed(1) : Math.round(val)) + ' kg' : val.toFixed(1) + '%'}</text>`;
    }

    // X-Axis
    dates.forEach((d, i) => {
      // Tampilkan maksimal 8 label tanggal agar tidak tumpang tindih
      if (dates.length > 8 && i % Math.ceil(dates.length / 8) !== 0 && i !== dates.length - 1) return;
      const x = getX(i);
      const [y, m, day] = d.split('-');
      svg += `<text x="${x}" y="${padT + chartH + (showLbl ? 32 : 15)}" text-anchor="middle" font-size="9" fill="#64748b">${day}/${m}</text>`;
    });

    // Gambar Garis
    datasets.forEach((ds, dsIdx) => {
      let pathD = '';
      let points = [];
      dates.forEach((d, i) => {
        const val = ds.data[d].val;
        const x = getX(i);
        const y = getY(val);
        if (i === 0) pathD = `M ${x} ${y}`;
        else pathD += ` L ${x} ${y}`;
        points.push({ x, y, val, pct: ds.data[d].pct, kg: ds.data[d].rej, date: d });
      });

      if (dates.length > 1) {
        svg += `<path d="${pathD}" fill="none" stroke="${ds.color}" stroke-width="2.5" stroke-dasharray="${ds.dash}" stroke-linejoin="round" stroke-linecap="round"/>`;
      }

      points.forEach(p => {
        const tip = `${ds.label} • ${p.date}\n${p.pct.toFixed(2)}%  •  ${fmtKg(p.kg)}`;
        svg += `<circle cx="${p.x}" cy="${p.y}" r="3" fill="#ffffff" stroke="${ds.color}" stroke-width="2">
          <title>${tip}</title>
        </circle>`;
        svg += `<circle cx="${p.x}" cy="${p.y}" r="8" fill="transparent">
          <title>${tip}</title>
        </circle>`;
        // Angka di titik: GH pertama di atas titik, GH kedua di bawah titik
        if (showLbl) {
          const lines = vMode === 'kg' ? [fmtKg(p.kg)] : vMode === 'pct' ? [p.pct.toFixed(1) + '%'] : [p.pct.toFixed(1) + '%', fmtKg(p.kg)];
          const above = dsIdx === 0 || datasets.length === 1;
          const base = above ? p.y - 7 - (lines.length - 1) * 9 : p.y + 14;
          lines.forEach((ln, li) => {
            svg += `<text x="${p.x}" y="${base + li * 9}" text-anchor="middle" font-size="8" font-weight="700" fill="${ds.color}" stroke="#ffffff" stroke-width="2.5" paint-order="stroke">${ln}</text>`;
          });
        }
      });
    });

    svg += `</svg>`;

    // Legend khusus untuk grafik ini
    let legend = '<div class="chart-legend" style="justify-content:center; margin-top:0.5rem; gap:1rem;">';
    datasets.forEach(ds => {
      const lineSvg = `<svg width="16" height="8" style="vertical-align:middle; margin-right:4px;"><line x1="0" y1="4" x2="16" y2="4" stroke="${ds.color}" stroke-width="3" stroke-dasharray="${ds.dash}"/></svg>`;
      legend += `<span style="display:inline-flex; align-items:center; font-size:0.75rem; color:#1a1a18;">${lineSvg} ${ds.label}</span>`;
    });
    legend += '</div>';

    // Bungkus dalam Card kecil
    htmlOutput += `
      <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; background: #ffffff;">
        <div style="font-weight: 800; font-size: 0.85rem; color: #2d5016; margin-bottom: 0.5rem; text-align:center;">
          Tren Reject: ${labelMap[jenis]}
        </div>
        <div style="overflow-x: auto;">
          ${svg}
        </div>
        ${legend}
      </div>
    `;
  });

  htmlOutput += `</div>`;
  el.innerHTML = htmlOutput;
}

// ========== DATA REKAP FLEKSIBEL (pilih data & GH) ==========
// Kolom dikelompokkan per jenis data. Tiap kolom punya fungsi get(row) dari baris hasil agregasi.
const DR_GROUPS = [
  { id: 'panen',   label: '🍓 Panen',            cls: 'th-panen', argb: 'FFDC2626' },
  { id: 'reject',  label: '🗑️ Reject',           cls: 'th-reject', argb: 'FFEA580C' },
  { id: 'kirim',   label: '📦 Kirim (Berat)',    cls: 'th-kirim', argb: 'FF2563EB' },
  { id: 'pack',    label: '🧰 Pack (Pcs)',       cls: 'th-mika',  argb: 'FF9333EA' },
  { id: 'tamu',    label: '👥 Tamu (Global)',    cls: 'th-gdg',   argb: 'FF475569' },
  { id: 'susut',   label: '📉 Susut (Layak − Dikemas)', cls: 'th-reject', argb: 'FFB45309' },
  { id: 'hykg',    label: '🏭 Terima Hyoshii (Berat)',        cls: 'th-hy',    argb: 'FF4F46E5' },
  { id: 'hypk',    label: '🏭 Terima Hyoshii (Pack)',         cls: 'th-hy',    argb: 'FF4F46E5' },
  { id: 'hysel',   label: '⚖️ Selisih Berat (Terima − Kirim)', cls: 'th-hysel', argb: 'FFE11D48' },
  { id: 'hysp',    label: '⚖️ Selisih Pack (Terima − Kirim)', cls: 'th-hysel', argb: 'FFE11D48' },
  { id: 'hyrej',   label: '🚫 Reject Hyoshii (Pack)',         cls: 'th-hyrej', argb: 'FFB45309' }
];

const DR_COLS = [
  { id: 'p_hatsu',     grp: 'panen',  label: 'Hatsuhana',   t: 'kg' },
  { id: 'p_gradea',    grp: 'panen',  label: 'Grade A',     t: 'kg' },
  { id: 'p_gradeb',    grp: 'panen',  label: 'Grade B',     t: 'kg' },
  { id: 'rk_total',    grp: 'panen',  label: 'Reject Kebun',t: 'kg' },
  { id: 'panen_total', grp: 'panen',  label: 'Total Panen', t: 'kg', bold: true },

  { id: 'crack',       grp: 'reject', label: 'Crack',       t: 'kg' },
  { id: 'poli',        grp: 'reject', label: 'Polinasi',    t: 'kg' },
  { id: 'hpt',         grp: 'reject', label: 'HPT',         t: 'kg' },
  { id: 'bruise',      grp: 'reject', label: 'Bruise',      t: 'kg', prosOnly: true },
  { id: 'overripe',    grp: 'reject', label: 'Overripe',    t: 'kg', prosOnly: true },
  { id: 'kuning',      grp: 'reject', label: 'Kuning',      t: 'kg', prosOnly: true },
  { id: 'frozen',      grp: 'reject', label: 'Frozen',      t: 'kg', prosOnly: true },
  { id: 'albino',      grp: 'reject', label: 'Albino',      t: 'kg', prosOnly: true },
  { id: 'rej_total',   grp: 'reject', label: 'Total Reject',t: 'kg', bold: true },
  { id: 'rate',        grp: 'reject', label: 'Reject Rate', t: 'pct', bold: true },

  { id: 'k_hatsu',     grp: 'kirim',  label: 'Hatsuhana',   t: 'kg' },
  { id: 'k_a11',       grp: 'kirim',  label: 'Grade A',     t: 'kg' },
  { id: 'k_a15',       grp: 'kirim',  label: 'Grade B',     t: 'kg' },
  { id: 'k_rfresh',    grp: 'kirim',  label: 'Reject Fresh', t: 'kg', global: true },
  { id: 'k_frozen',    grp: 'kirim',  label: 'Reject Frozen', t: 'kg', global: true },
  { id: 'kirim_total', grp: 'kirim',  label: 'Total Kirim', t: 'kg', bold: true, global: true },

  { id: 'm_hatsu',     grp: 'pack',   label: 'Hatsuhana',   t: 'int' },
  { id: 'm_a11',       grp: 'pack',   label: 'Grade A',     t: 'int' },
  { id: 'm_a15',       grp: 'pack',   label: 'Grade B',     t: 'int' },
  { id: 'm_total',     grp: 'pack',   label: 'Total Pack',  t: 'int', bold: true },

  { id: 't_curah',     grp: 'tamu',   label: 'Curah (Kg)',  t: 'kg' },
  { id: 't_hatsu',     grp: 'tamu',   label: 'Hatsu (Pcs)', t: 'int' },
  { id: 't_a11',       grp: 'tamu',   label: 'A11 (Pcs)',   t: 'int' },
  { id: 't_a15',       grp: 'tamu',   label: 'A15 (Pcs)',   t: 'int' },
  { id: 't_ket',       grp: 'tamu',   label: 'Keterangan',  t: 'txt' },

  { id: 'sl_layak',    grp: 'susut',  label: 'Layak Jual',      t: 'kg' },
  { id: 'sl_kemas',    grp: 'susut',  label: 'Dikemas',         t: 'kg' },
  { id: 'sl_kg',       grp: 'susut',  label: 'Susut (Kg)',      t: 'kg',  bold: true },
  { id: 'sl_pct',      grp: 'susut',  label: 'Susut (% Layak)', t: 'pct', bold: true },

  { id: 'hk_hatsu', grp: 'hykg', label: 'Hatsuhana', t: 'kg' },
  { id: 'hk_a11', grp: 'hykg', label: 'Grade A', t: 'kg' },
  { id: 'hk_a15', grp: 'hykg', label: 'Grade B', t: 'kg' },
  { id: 'hk_reject', grp: 'hykg', label: 'Reject', t: 'kg' },
  { id: 'hk_total', grp: 'hykg', label: 'Total Terima', t: 'kg', bold: true },


  { id: 'hp_hatsu', grp: 'hypk', label: 'Hatsuhana', t: 'int' },
  { id: 'hp_a11', grp: 'hypk', label: 'Grade A', t: 'int' },
  { id: 'hp_a15', grp: 'hypk', label: 'Grade B', t: 'int' },
  { id: 'hp_total', grp: 'hypk', label: 'Total Pack Terima', t: 'int', bold: true },



  { id: 'sel_hatsu', grp: 'hysel', label: 'Hatsuhana', t: 'kg', signed: true },
  { id: 'sel_a11', grp: 'hysel', label: 'Grade A', t: 'kg', signed: true },
  { id: 'sel_a15', grp: 'hysel', label: 'Grade B', t: 'kg', signed: true },
  { id: 'sel_reject', grp: 'hysel', label: 'Reject', t: 'kg', signed: true },
  { id: 'sel_total', grp: 'hysel', label: 'Total Selisih', t: 'kg', signed: true, bold: true },

  { id: 'sp_hatsu', grp: 'hysp', label: 'Hatsuhana', t: 'int', signed: true },
  { id: 'sp_a11', grp: 'hysp', label: 'Grade A', t: 'int', signed: true },
  { id: 'sp_a15', grp: 'hysp', label: 'Grade B', t: 'int', signed: true },
  { id: 'sp_total', grp: 'hysp', label: 'Total Selisih Pack', t: 'int', signed: true, bold: true },

  { id: 'hr_hatsu', grp: 'hyrej', label: 'Hatsuhana', t: 'int' },
  { id: 'hr_a11', grp: 'hyrej', label: 'Grade A', t: 'int' },
  { id: 'hr_a15', grp: 'hyrej', label: 'Grade B', t: 'int' },
  { id: 'hr_total', grp: 'hyrej', label: 'Total Reject Pack', t: 'int', bold: true },
  { id: 'h_ket', grp: 'hyrej', label: 'Keterangan Hyoshii', t: 'txt' }
];

const DR_GLOBAL_GROUPS = ['tamu', 'susut'];
const DR_PREF_KEY = 'awb_dash_rekap_pref_v1';
const DR_DEFAULT_COLS = ['panen_total', 'crack', 'poli', 'hpt', 'bruise', 'overripe', 'kuning', 'frozen', 'albino', 'rej_total', 'rate'];

let drSelected = null;      // Set id kolom terpilih
let drRejMode = 'gabungan'; // 'gabungan' | 'kebun' | 'prosesing'
const DR_REJ_MODES = [
  { id: 'gabungan',  label: 'Reject Gabungan (Kebun + Prosesing)' },
  { id: 'kebun',     label: 'Reject Kebun (Crack, Polinasi, HPT)' },
  { id: 'prosesing', label: 'Reject Prosesing' }
];
function drColVisible(c) { return !(drRejMode === 'kebun' && c.prosOnly); }
function drColLabel(c) {
  if (c.id === 'rej_total') return drRejMode === 'kebun' ? 'Total Reject Kebun' : drRejMode === 'prosesing' ? 'Total Reject Prosesing' : 'Total Reject';
  if (c.id === 'rate') return drRejMode === 'kebun' ? 'Rate Reject Kebun' : drRejMode === 'prosesing' ? 'Rate Reject Prosesing' : 'Reject Rate';
  return c.label;
}
function setDetailRejMode(m) {
  if (!DR_REJ_MODES.some(x => x.id === m)) return;
  drRejMode = m;
  drSavePref();
  buildDetailColsPanel();
  renderDetailReject();
}
let detailRejectExport = null;

function drEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function drLoadPref() {
  let pref = null;
  try { pref = JSON.parse(localStorage.getItem(DR_PREF_KEY) || 'null'); } catch (e) { pref = null; }
  const valid = new Set(DR_COLS.map(c => c.id));
  const cols = pref && Array.isArray(pref.cols) ? pref.cols.filter(id => valid.has(id)) : null;
  drSelected = new Set(cols && cols.length ? cols : DR_DEFAULT_COLS);
  drRejMode = pref && DR_REJ_MODES.some(x => x.id === pref.rej) ? pref.rej : 'gabungan';
  const ghEl = document.getElementById('detail-gh');
  if (ghEl && pref && pref.gh && ghEl.querySelector(`option[value="${pref.gh}"]`)) ghEl.value = pref.gh;
}

function drSavePref() {
  try {
    const ghEl = document.getElementById('detail-gh');
    localStorage.setItem(DR_PREF_KEY, JSON.stringify({ cols: [...drSelected], gh: ghEl ? ghEl.value : 'pisah', rej: drRejMode }));
  } catch (e) { /* abaikan */ }
}

function buildDetailColsPanel() {
  const panel = document.getElementById('detail-cols-panel');
  if (!panel) return;
  if (!drSelected) drLoadPref();
  panel.innerHTML = DR_GROUPS.map(g => {
    const cols = DR_COLS.filter(c => c.grp === g.id && drColVisible(c));
    const allOn = cols.every(c => drSelected.has(c.id));
    const items = cols.map(c => `
      <label style="display:flex;align-items:center;gap:0.3rem;font-weight:normal;cursor:pointer;font-size:0.8rem;">
        <input type="checkbox" class="dr-col-chk" data-grp="${g.id}" value="${c.id}" ${drSelected.has(c.id) ? 'checked' : ''} onchange="onDetailColToggle(this)"> ${drEsc(drColLabel(c))}
      </label>`).join('');
    const modeBar = g.id !== 'reject' ? '' : `
        <div style="display:flex;flex-wrap:wrap;gap:0.3rem 1rem;margin:0 0 0.45rem;padding:0.35rem 0.5rem;background:#fff7ed;border-radius:6px;">
          ${DR_REJ_MODES.map(m => `<label style="display:flex;align-items:center;gap:0.3rem;font-weight:600;cursor:pointer;font-size:0.8rem;">
            <input type="radio" name="dr-rej-mode" value="${m.id}" ${drRejMode === m.id ? 'checked' : ''} onchange="setDetailRejMode(this.value)"> ${m.label}
          </label>`).join('')}
        </div>`;
    return `
      <div style="border:1px solid #e5e7eb;border-radius:8px;padding:0.5rem 0.75rem;margin-bottom:0.5rem;">
        <label style="display:flex;align-items:center;gap:0.4rem;font-weight:700;cursor:pointer;margin-bottom:0.35rem;">
          <input type="checkbox" id="dr-grp-${g.id}" ${allOn ? 'checked' : ''} onchange="onDetailGroupToggle('${g.id}', this.checked)"> ${g.label}
        </label>${modeBar}
        <div style="display:flex;flex-wrap:wrap;gap:0.4rem 1rem;">${items}</div>
      </div>`;
  }).join('');
  panel.dataset.ready = '1';
}

function drSyncGroupBoxes() {
  DR_GROUPS.forEach(g => {
    const box = document.getElementById('dr-grp-' + g.id);
    if (!box) return;
    box.checked = DR_COLS.filter(c => c.grp === g.id && drColVisible(c)).every(c => drSelected.has(c.id));
  });
}

function onDetailColToggle(el) {
  if (el.checked) drSelected.add(el.value); else drSelected.delete(el.value);
  drSyncGroupBoxes();
  drSavePref();
  renderDetailReject();
}

function onDetailGroupToggle(grpId, on) {
  DR_COLS.filter(c => c.grp === grpId && drColVisible(c)).forEach(c => { if (on) drSelected.add(c.id); else drSelected.delete(c.id); });
  document.querySelectorAll(`.dr-col-chk[data-grp="${grpId}"]`).forEach(chk => { chk.checked = on; });
  drSavePref();
  renderDetailReject();
}

function setDetailColsPreset(mode) {
  if (mode === 'semua') drSelected = new Set(DR_COLS.map(c => c.id));
  else if (mode === 'kosong') drSelected = new Set();
  else if (mode === 'ringkas') drSelected = new Set(['panen_total', 'rej_total', 'rate', 'kirim_total', 'm_total']);
  else if (mode === 'reject') drSelected = new Set(DR_DEFAULT_COLS);
  else if (mode === 'hyoshii') drSelected = new Set(['kirim_total', 'hk_total', 'sel_total', 'm_total', 'hp_total', 'sp_total', 'hr_hatsu', 'hr_a11', 'hr_a15', 'hr_total']);
  buildDetailColsPanel();
  drSavePref();
  renderDetailReject();
}

function toggleDetailColsPanel() {
  const wrap = document.getElementById('detail-cols-wrap');
  const btn = document.getElementById('detail-cols-toggle');
  if (!wrap) return;
  const show = wrap.style.display === 'none';
  wrap.style.display = show ? 'block' : 'none';
  if (btn) btn.textContent = show ? '▲ Sembunyikan pilihan data' : '▼ Pilih data yang ditampilkan';
}

function setDetailRejectPreset(mode) {
  const dariEl = document.getElementById('detail-reject-dari');
  const sampaiEl = document.getElementById('detail-reject-sampai');
  if (!dariEl || !sampaiEl) return;
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  if (mode === 'bulan-ini') {
    dariEl.value = formatYMD(new Date(y, m, 1));
    sampaiEl.value = formatYMD(new Date(y, m + 1, 0));
  } else if (mode === 'bulan-lalu') {
    dariEl.value = formatYMD(new Date(y, m - 1, 1));
    sampaiEl.value = formatYMD(new Date(y, m, 0));
  } else if (mode === '30') {
    const d = new Date(now); d.setDate(d.getDate() - 30);
    dariEl.value = formatYMD(d);
    sampaiEl.value = formatYMD(now);
  } else if (mode === 'semua') {
    const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
    const tgls = db.map(x => x.tgl).filter(Boolean).sort();
    dariEl.value = tgls.length ? tgls[0] : formatYMD(now);
    sampaiEl.value = tgls.length ? tgls[tgls.length - 1] : formatYMD(now);
  }
  renderDetailReject();
}

// Field mentah yang dijumlahkan saat agregasi
const DR_RAW = ['p_hatsu', 'p_gradea', 'p_gradeb', 'rk_crack', 'rk_poli', 'rk_hpt',
  'rp_crack', 'rp_poli', 'rp_hpt', 'rp_bruise', 'rp_overripe', 'rp_kuning', 'rp_frozen', 'rp_albino',
  'k_hatsu', 'k_a11', 'k_a15', 'k_frozen', 'k_rfresh', 'm_hatsu', 'm_a11', 'm_a15',
  't_curah', 't_hatsu', 't_a11', 't_a15',
  'hk_hatsu', 'hk_a11', 'hk_a15', 'hk_reject', 'hp_hatsu', 'hp_a11', 'hp_a15', 'hr_hatsu', 'hr_a11', 'hr_a15'];

function drNewRow(tgl, gh) {
  const r = { tgl, gh, t_ket: '', h_ket: '', _hy: false, ds: null };
  DR_RAW.forEach(k => r[k] = 0);
  return r;
}

function drDerive(r) {
  r.rk_total = r.rk_crack + r.rk_poli + r.rk_hpt;
  r.panen_total = r.p_hatsu + r.p_gradea + r.p_gradeb + r.rk_total;
  // Mode reject: gabungan (kebun+prosesing) / kebun saja / prosesing saja
  const wk = drRejMode !== 'prosesing' ? 1 : 0;  // ikutkan reject kebun
  const wp = drRejMode !== 'kebun' ? 1 : 0;      // ikutkan reject prosesing
  r.crack = wk * r.rk_crack + wp * r.rp_crack;
  r.poli = wk * r.rk_poli + wp * r.rp_poli;
  r.hpt = wk * r.rk_hpt + wp * r.rp_hpt;
  r.bruise = wp * r.rp_bruise;
  r.overripe = wp * r.rp_overripe;
  r.kuning = wp * r.rp_kuning;
  r.frozen = wp * r.rp_frozen;
  r.albino = wp * r.rp_albino;
  r.rej_total = r.crack + r.poli + r.hpt + r.bruise + r.overripe + r.kuning + r.frozen + r.albino;
  r.rate = r.panen_total > 0 ? (r.rej_total / r.panen_total * 100) : null;
  r.kirim_total = r.k_hatsu + r.k_a11 + r.k_a15 + r.k_rfresh + r.k_frozen;
  r.m_total = r.m_hatsu + r.m_a11 + r.m_a15;
  // Hyoshii: satu kesatuan per tanggal; selisih = diterima - TOTAL kirim hari itu (semua GH + reject)
  r.hk_total = r.hk_hatsu + r.hk_a11 + r.hk_a15 + r.hk_reject;
  r.hp_total = r.hp_hatsu + r.hp_a11 + r.hp_a15;
  r.hr_total = r.hr_hatsu + r.hr_a11 + r.hr_a15;
  const d = r._hy ? r.ds : null;
  const z = k => (d ? r['hk_' + k] - d['k_' + k] : 0);
  r.sel_hatsu = z('hatsu'); r.sel_a11 = z('a11'); r.sel_a15 = z('a15');
  r.sel_reject = d ? r.hk_reject - (d.k_rfresh + d.k_frozen) : 0;
  r.sel_total = d ? r.hk_total - (d.k_hatsu + d.k_a11 + d.k_a15 + d.k_rfresh + d.k_frozen) : 0;
  r.sp_hatsu = d ? r.hp_hatsu - d.m_hatsu : 0;
  r.sp_a11 = d ? r.hp_a11 - d.m_a11 : 0;
  r.sp_a15 = d ? r.hp_a15 - d.m_a15 : 0;
  r.sp_total = d ? r.hp_total - (d.m_hatsu + d.m_a11 + d.m_a15) : 0;
  return r;
}

function drFmt(col, v) {
  if (col.t === 'txt') return drEsc(v || '');
  if (col.t === 'pct') return v === null || v === undefined ? '-' : v.toFixed(2) + '%';
  if (!v) return '-';
  const txt = col.t === 'int' ? String(Math.round(v)) : v.toFixed(2);
  if (col.signed) {
    const color = v < 0 ? '#dc2626' : '#16a34a';
    return `<span style="color:${color};">${v > 0 ? '+' : ''}${txt}</span>`;
  }
  return txt;
}

// Tamu/sampel -> kg (curah kg + mika pcs x berat standar per mika)
function drTamuKg(x) {
  const m = (typeof masterJenisKemasan !== 'undefined' && masterJenisKemasan.length >= 3) ? masterJenisKemasan : [{ std: 200 }, { std: 200 }, { std: 300 }];
  const n = k => Number(x[k]) || 0;
  return n('t_curah') + n('t_hatsu') * m[0].std / 1000 + n('t_a11') * m[1].std / 1000 + n('t_a15') * m[2].std / 1000;
}
// Layak jual = panen grade - reject prosesing
function drLayakOf(x) {
  const n = k => Number(x[k]) || 0;
  return n('p_hatsu') + n('p_gradea') + n('p_gradeb')
    - (n('rp_crack') + n('rp_poli') + n('rp_hpt') + n('rp_bruise') + n('rp_overripe') + n('rp_kuning') + n('rp_frozen') + n('rp_albino'));
}
// Susut = layak jual - dikemas. Tamu/sampel TIDAK ikut dihitung: diambil dari buah reject, bukan dari layak jual.
function drSusutRow(r) {
  const isGlobal = r.gh === 'GLOBAL';
  r.sl_layak = isGlobal ? 0 : drLayakOf(r);
  r.sl_kemas = r.k_hatsu + r.k_a11 + r.k_a15;
  r.sl_kg = r.sl_layak - r.sl_kemas;
  r.sl_pct = r.sl_layak > 0 ? r.sl_kg / r.sl_layak * 100 : null;
  return r;
}

function drBuildRows(dari, sampai, ghMode, cols) {
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const needGlobal = cols.some(c => c.global || DR_GLOBAL_GROUPS.includes(c.grp));
  const map = new Map();
  const needHy = cols.some(c => c.grp.startsWith('hy'));
  const alokRekap = buildAlokasiGlobal(db);

  // Hyoshii = satu kesatuan per tanggal (tidak per GH): tampil di baris 'GH 1+2'
  if (needHy && ghMode !== 'gh1' && ghMode !== 'gh2') {
    const daily = {};
    db.forEach(item => {
      if (!item.tgl) return;
      const d = daily[item.tgl] || (daily[item.tgl] = { k_hatsu: 0, k_a11: 0, k_a15: 0, k_rfresh: 0, k_frozen: 0, m_hatsu: 0, m_a11: 0, m_a15: 0 });
      Object.keys(d).forEach(k => { d[k] += Number(item[k]) || 0; });
    });
    readArrayRaw(nativeStorage.getItem(HYOSHII_STORAGE_KEY)).forEach(item => {
      if (!item.tgl || item.tgl < dari || item.tgl > sampai) return;
      const key = item.tgl + '|GH 1+2';
      if (!map.has(key)) map.set(key, drNewRow(item.tgl, 'GH 1+2'));
      const r = map.get(key);
      ['hk_hatsu', 'hk_a11', 'hk_a15', 'hk_reject', 'hp_hatsu', 'hp_a11', 'hp_a15', 'hr_hatsu', 'hr_a11', 'hr_a15'].forEach(k => { r[k] += Number(item[k]) || 0; });
      r.hk_reject += (Number(item.hk_rfresh) || 0) + (Number(item.hk_frozen) || 0); // data lama (fresh/frozen terpisah)
      if (item.h_ket) r.h_ket = r.h_ket ? (r.h_ket + '; ' + item.h_ket) : String(item.h_ket);
      r._hy = true;
      r.ds = daily[item.tgl] || { k_hatsu: 0, k_a11: 0, k_a15: 0, k_rfresh: 0, k_frozen: 0, m_hatsu: 0, m_a11: 0, m_a15: 0 };
    });
  }

  // Mode "GH 1 saja" / "GH 2 saja": Hyoshii menerima gabungan, jadi data diterima dibagi proporsional
  // sesuai porsi kirim GH tsb pada tanggal itu (per grade, reject, dan pack).
  if (needHy && (ghMode === 'gh1' || ghMode === 'gh2')) {
    const target = ghMode === 'gh1' ? 'GH 1' : 'GH 2';
    const zero = () => ({ k_hatsu: 0, k_a11: 0, k_a15: 0, k_rfresh: 0, k_frozen: 0, m_hatsu: 0, m_a11: 0, m_a15: 0 });
    const daily = {}, mine = {};
    db.forEach(item => {
      if (!item.tgl) return;
      const d = daily[item.tgl] || (daily[item.tgl] = zero());
      Object.keys(d).forEach(k => { d[k] += Number(item[k]) || 0; });
      if (item.gh !== 'GLOBAL' && ghOf(item) === target) {
        const m = mine[item.tgl] || (mine[item.tgl] = zero());
        ['k_hatsu', 'k_a11', 'k_a15', 'm_hatsu', 'm_a11', 'm_a15'].forEach(k => { m[k] += Number(item[k]) || 0; });
        const a = alokRekap(item);
        m.k_rfresh += (Number(item.k_rfresh) || 0) + a.k_rfresh;
        m.k_frozen += (Number(item.k_frozen) || 0) + a.k_frozen;
      }
    });
    const sh = (mv, dv) => (dv > 0 ? mv / dv : 0);
    readArrayRaw(nativeStorage.getItem(HYOSHII_STORAGE_KEY)).forEach(item => {
      if (!item.tgl || item.tgl < dari || item.tgl > sampai) return;
      const m = mine[item.tgl], d = daily[item.tgl];
      if (!m || !d) return; // GH ini tidak kirim pada tanggal tsb
      const key = item.tgl + '|' + target;
      if (!map.has(key)) map.set(key, drNewRow(item.tgl, target));
      const r = map.get(key);
      const n = k => Number(item[k]) || 0;
      const sHatsu = sh(m.k_hatsu, d.k_hatsu), sA = sh(m.k_a11, d.k_a11), sB = sh(m.k_a15, d.k_a15);
      const sRej = sh(m.k_rfresh + m.k_frozen, d.k_rfresh + d.k_frozen);
      const pHatsu = sh(m.m_hatsu, d.m_hatsu), pA = sh(m.m_a11, d.m_a11), pB = sh(m.m_a15, d.m_a15);
      r.hk_hatsu += n('hk_hatsu') * sHatsu; r.hk_a11 += n('hk_a11') * sA; r.hk_a15 += n('hk_a15') * sB;
      r.hk_reject += (n('hk_reject') + n('hk_rfresh') + n('hk_frozen')) * sRej;
      r.hp_hatsu += n('hp_hatsu') * pHatsu; r.hp_a11 += n('hp_a11') * pA; r.hp_a15 += n('hp_a15') * pB;
      r.hr_hatsu += n('hr_hatsu') * pHatsu; r.hr_a11 += n('hr_a11') * pA; r.hr_a15 += n('hr_a15') * pB;
      if (item.h_ket) r.h_ket = r.h_ket ? (r.h_ket + '; ' + item.h_ket) : String(item.h_ket);
      r._hy = true;
      r.ds = m;
    });
  }

  db.forEach(item => {
    if (!item.tgl || item.tgl < dari || item.tgl > sampai) return;
    const isGlobal = item.gh === 'GLOBAL';
    if (isGlobal && !needGlobal) return;
    if (!isGlobal) {
      if (ghMode === 'gh1' && ghOf(item) !== 'GH 1') return;
      if (ghMode === 'gh2' && ghOf(item) !== 'GH 2') return;
    }
    let ghLabel = isGlobal ? 'GLOBAL' : ghOf(item);
    if (ghMode === 'gabung') ghLabel = 'GH 1+2';
    const key = item.tgl + '|' + ghLabel;
    if (!map.has(key)) map.set(key, drNewRow(item.tgl, ghLabel));
    const r = map.get(key);
    DR_RAW.forEach(k => { r[k] += Number(item[k]) || 0; });
    if (ghMode !== 'gabung') {
      // reject fresh/frozen global dibagi ke GH 1 & GH 2 (kalau hari itu ada data GH)
      if (isGlobal && alokRekap.hasGh(item.tgl)) { r.k_frozen -= Number(item.k_frozen) || 0; r.k_rfresh -= Number(item.k_rfresh) || 0; }
      else if (!isGlobal) { const a = alokRekap(item); r.k_frozen += a.k_frozen; r.k_rfresh += a.k_rfresh; }
    }
    if (item.t_ket) r.t_ket = r.t_ket ? (r.t_ket + '; ' + item.t_ket) : String(item.t_ket);
  });

  const numCols = cols.filter(c => c.t !== 'pct');
  return [...map.values()].map(drDerive).map(drSusutRow)
    .filter(r => numCols.some(c => c.t === 'txt' ? !!r[c.id] : Math.abs(r[c.id] || 0) > 0))
    .sort((a, b) => a.tgl.localeCompare(b.tgl) || String(a.gh).localeCompare(String(b.gh))); // tanggal 1 di atas
}

function drTotals(rows) {
  const T = {};
  DR_COLS.forEach(c => { if (c.t === 'kg' || c.t === 'int') T[c.id] = rows.reduce((a, r) => a + (r[c.id] || 0), 0); });
  const panen = rows.reduce((a, r) => a + (r.panen_total || 0), 0);
  const rej = rows.reduce((a, r) => a + (r.rej_total || 0), 0);
  T.rate = panen > 0 ? rej / panen * 100 : null;
  T.sl_pct = (T.sl_layak || 0) > 0 ? T.sl_kg / T.sl_layak * 100 : null;
  return T;
}

const DR_GH_LABEL = { pisah: 'GH 1 & GH 2 (terpisah)', gabung: 'Gabungan GH 1 + GH 2', gh1: 'GH 1 saja', gh2: 'GH 2 saja' };

function renderDetailReject() {
  const head = document.getElementById('detail-reject-head');
  const tbody = document.getElementById('detail-reject-body');
  const tfoot = document.getElementById('detail-reject-foot');
  const infoEl = document.getElementById('detail-reject-info');
  if (!tbody || !head) return;

  const panel = document.getElementById('detail-cols-panel');
  if (!drSelected) drLoadPref();
  if (panel && !panel.dataset.ready) buildDetailColsPanel();

  const dari = document.getElementById('detail-reject-dari').value;
  const sampai = document.getElementById('detail-reject-sampai').value;
  const ghEl = document.getElementById('detail-gh');
  const ghMode = ghEl ? ghEl.value : 'pisah';
  const cols = DR_COLS.filter(c => drSelected.has(c.id) && drColVisible(c)).map(c => ({ ...c, label: drColLabel(c) }));

  if (tfoot) tfoot.innerHTML = '';
  head.innerHTML = '';
  detailRejectExport = null;

  const msg = (txt, color) => {
    tbody.innerHTML = `<tr><td style="text-align:center;color:${color || '#999'};">${txt}</td></tr>`;
    if (infoEl) infoEl.textContent = '-';
  };
  if (!dari || !sampai) return msg('Pilih tanggal dulu');
  if (dari > sampai) return msg('Tanggal "Dari" harus sebelum "Sampai"', '#dc2626');
  if (!cols.length) return msg('Pilih minimal satu data yang mau ditampilkan', '#dc2626');

  const fmtTgl = t => t.split('-').reverse().join('/');
  const rows = drBuildRows(dari, sampai, ghMode, cols);
  const T = drTotals(rows);

  if (infoEl) {
    const needGlobal = cols.some(c => c.global || DR_GLOBAL_GROUPS.includes(c.grp));
    infoEl.innerHTML = `Periode: <b>${fmtTgl(dari)}</b> s/d <b>${fmtTgl(sampai)}</b> · ${DR_GH_LABEL[ghMode] || ''} · <b>${cols.length}</b> kolom data`
      + (cols.some(c => c.grp.startsWith('hy')) ? ((ghMode === 'gh1' || ghMode === 'gh2') ? '<br><small>Hyoshii menerima gabungan GH 1 & 2, jadi angka “Terima Hyoshii” di sini <b>dibagi proporsional</b> sesuai porsi kirim GH ini per tanggal (per grade, reject, dan pack). Untuk angka asli pakai mode Gabungan.</small>' : '<br><small>Data Hyoshii satu kesatuan per tanggal (tampil di baris GH 1+2; selisih = diterima − total kirim hari itu). Paling mudah dibaca di mode Gabungan.</small>') : '')
      + (needGlobal ? '<br><small>Reject Fresh/Frozen tercampur GH 1 & 2: dibagi otomatis ke tiap GH (dasar: ' + ({ reject: 'total reject', panen: 'panen', kirim: 'kirim grade' }[alokBasis()]) + '). Tamu tetap di baris 🌐 Global; mode Gabungan menampilkan totalnya.</small>' : '')
      + (cols.some(c => c.grp === 'susut') ? '<br><small>Susut = layak jual (panen − reject kebun − reject prosesing) − dikemas. Tamu/sampel tidak ikut dihitung karena diambil dari buah reject.</small>' : '');
  }

  // Header 2 baris: kelompok + kolom
  const grpsUsed = DR_GROUPS.filter(g => cols.some(c => c.grp === g.id));
  let h1 = '<tr><th class="th-base" rowspan="2">Tanggal</th><th class="th-base" rowspan="2">GH</th>';
  grpsUsed.forEach(g => {
    h1 += `<th class="${g.cls}" colspan="${cols.filter(c => c.grp === g.id).length}">${g.label}</th>`;
  });
  h1 += '</tr><tr>' + cols.map(c => `<th class="${DR_GROUPS.find(g => g.id === c.grp).cls}">${drEsc(c.label)}</th>`).join('') + '</tr>';
  head.innerHTML = h1;

  const nCol = cols.length + 2;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${nCol}" style="text-align:center;color:#999;">Tidak ada data pada periode ini</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const isGlobal = r.gh === 'GLOBAL';
    const tds = cols.map(c => {
      const style = c.bold ? 'font-weight:bold;' : '';
      const left = c.t === 'txt' ? 'text-align:left;white-space:normal;min-width:140px;' : '';
      return `<td class="text-right" style="${style}${left}">${drFmt(c, r[c.id])}</td>`;
    }).join('');
    return `<tr>
      <td style="text-align:center;">${fmtTgl(r.tgl)}</td>
      <td style="text-align:center; font-weight:bold; color:${isGlobal ? '#9333ea' : '#2d5016'};">${isGlobal ? '🌐 Global' : r.gh}</td>
      ${tds}
    </tr>`;
  }).join('');

  if (tfoot) {
    const cell = 'background:#2d5016;color:#fff;font-weight:bold;text-align:right;';
    tfoot.innerHTML = `<tr><td colspan="2" style="${cell}text-align:center;">TOTAL</td>`
      + cols.map(c => {
        let v = '';
        if (c.t === 'pct') { const pv = c.id === 'rate' ? T.rate : T[c.id]; v = (pv === null || pv === undefined) ? '-' : pv.toFixed(2) + '%'; }
        else if (c.t === 'int') v = String(Math.round(T[c.id] || 0));
        else if (c.t === 'kg') v = (T[c.id] || 0).toFixed(2);
        return `<td style="${cell}">${v}</td>`;
      }).join('')
      + '</tr>';
  }

  detailRejectExport = { dari, sampai, ghMode, cols, rows, totals: T };
}

// ========== EXPORT DATA REKAP KE EXCEL (.xlsx) ==========
async function exportDetailRejectExcel() {
  const d = detailRejectExport;
  if (!d || !d.rows.length) { showToast('Tidak ada data untuk di-export', 'error'); return; }
  try { await loadExcelJS(); } catch (e) { showToast(e.message, 'error'); return; }

  const fmtTgl = t => t.split('-').reverse().join('/');
  const thin = { style: 'thin', color: { argb: 'FFCBD5E1' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const rd = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const cols = d.cols;
  const NCOL = cols.length + 2;
  const grpOf = c => DR_GROUPS.find(g => g.id === c.grp);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data Rekap');

  ws.mergeCells(1, 1, 1, NCOL);
  ws.getCell(1, 1).value = 'Data Rekap Panen — PT. Agri Wangi Berry';
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF2D5016' } };
  ws.mergeCells(2, 1, 2, NCOL);
  ws.getCell(2, 1).value = `Periode: ${fmtTgl(d.dari)} s/d ${fmtTgl(d.sampai)} · ${DR_GH_LABEL[d.ghMode] || ''}`;
  ws.getCell(2, 1).font = { size: 11, color: { argb: 'FF475569' } };

  // Header kelompok (baris 4) + kolom (baris 5)
  const hdr = (cell, text, argb) => {
    cell.value = text;
    cell.fill = fill(argb);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = border;
  };
  ['Tanggal', 'GH'].forEach((t, i) => {
    ws.mergeCells(4, i + 1, 5, i + 1);
    hdr(ws.getCell(4, i + 1), t, 'FF2D5016');
    ws.getCell(5, i + 1).border = border;
  });
  let start = 3;
  DR_GROUPS.forEach(g => {
    const gc = cols.filter(c => c.grp === g.id);
    if (!gc.length) return;
    if (gc.length > 1) ws.mergeCells(4, start, 4, start + gc.length - 1);
    hdr(ws.getCell(4, start), g.label.replace(/^[^\p{L}]+/u, ''), g.argb);
    gc.forEach((c, j) => hdr(ws.getCell(5, start + j), c.label, g.argb));
    start += gc.length;
  });
  ws.getRow(5).height = 28;

  const putVal = (c, ci, cell, v) => {
    if (c.t === 'txt') { cell.value = v || ''; cell.alignment = { horizontal: 'left', wrapText: true }; }
    else if (c.t === 'pct') { cell.value = v === null || v === undefined ? null : v / 100; cell.numFmt = '0.00%'; cell.alignment = { horizontal: 'right' }; }
    else { cell.value = rd(v || 0); cell.numFmt = c.signed ? (c.t === 'int' ? '+#,##0;-#,##0;-' : '+0.00;-0.00;-') : (c.t === 'int' ? '#,##0;;-' : '0.00;;-'); cell.alignment = { horizontal: 'right' }; }
  };

  let r = 6;
  d.rows.forEach(x => {
    const c1 = ws.getCell(r, 1), c2 = ws.getCell(r, 2);
    c1.value = fmtTgl(x.tgl); c2.value = x.gh === 'GLOBAL' ? 'Global' : x.gh;
    [c1, c2].forEach(c => { c.border = border; c.alignment = { horizontal: 'center' }; });
    cols.forEach((c, i) => {
      const cell = ws.getCell(r, i + 3);
      putVal(c, i, cell, x[c.id]);
      cell.border = border;
      if (c.bold) cell.font = { bold: true };
    });
    r++;
  });

  const T = d.totals;
  ws.mergeCells(r, 1, r, 2);
  [1, 2].forEach(i => { const c = ws.getCell(r, i); c.fill = fill('FF2D5016'); c.border = border; });
  ws.getCell(r, 1).value = 'TOTAL';
  ws.getCell(r, 1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell(r, 1).alignment = { horizontal: 'center' };
  cols.forEach((c, i) => {
    const cell = ws.getCell(r, i + 3);
    if (c.t !== 'txt') putVal(c, i, cell, T[c.id]);
    cell.fill = fill('FF2D5016');
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.border = border;
  });

  ws.getColumn(1).width = 13;
  ws.getColumn(2).width = 10;
  cols.forEach((c, i) => { ws.getColumn(i + 3).width = c.t === 'txt' ? 28 : 14; });
  ws.views = [{ state: 'frozen', ySplit: 5, xSplit: 2 }];

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Data_Rekap_${d.dari}_sd_${d.sampai}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  showToast('✅ File Excel berhasil diunduh!');
}
