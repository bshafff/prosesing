// ========== REKAP PANEN MODULE ==========
let panenCurrentPage = 1;
const PANEN_PER_PAGE = 10;
let panenActiveTab = 'panen';

function getValP(id) { 
  const el = document.getElementById(id);
  return el ? (parseFloat(el.value) || 0) : 0;
}

// ========== DEFINISI FIELD PER TAB ==========
// Tiap tab hanya menulis field miliknya ke record (tgl + GH) yang sama.
const PN_FIELDS = {
  panen: ['p_hatsu', 'p_gradea', 'p_gradeb', 'rk_crack', 'rk_poli', 'rk_hpt'],
  proc:  ['rp_crack', 'rp_poli', 'rp_hpt', 'rp_bruise', 'rp_overripe', 'rp_kuning', 'rp_frozen', 'rp_albino',
          'k_hatsu', 'k_a11', 'k_a15', 'm_hatsu', 'm_a11', 'm_a15'],
  procGlobal: ['k_frozen', 'k_rfresh'],
  tamu:  ['t_curah', 't_hatsu', 't_a11', 't_a15'],
  stok:  ['s_chiller', 's_freezer', 's_buang'] // sengaja TIDAK masuk PN_ALL_NUM: kosong (belum dihitung) beda dengan 0 (stok kosong)
};
const PN_ALL_NUM = [].concat(PN_FIELDS.panen, PN_FIELDS.proc, PN_FIELDS.procGlobal, PN_FIELDS.tamu);

// 'p_hatsu' + 'gh1' -> 'p-hatsu-gh1' ; global: 'k_frozen' -> 'k-frozen'
function pnId(key, ghStr) { return key.replace('_', '-') + (ghStr ? '-' + ghStr : ''); }

function pnBlankRecord(tgl, gh) {
  const rec = { id: generateId(), tgl: tgl, gh: gh, t_ket: '' };
  PN_ALL_NUM.forEach(k => rec[k] = 0);
  return rec;
}

// Cari record (tgl + gh). Kalau belum ada, buat baru. Hanya field yang dikirim yang ditimpa.
function pnUpsert(db, tgl, gh, fields, createIfAllZero) {
  let idx = db.findIndex(x => x.tgl === tgl && ghOf(x) === gh);
  const hasValue = Object.keys(fields).some(k => k === 't_ket' ? String(fields[k]).trim() !== '' : fields[k] > 0);
  if (idx === -1) {
    if (!hasValue && !createIfAllZero) return false;
    db.push(pnBlankRecord(tgl, gh));
    idx = db.length - 1;
  }
  db[idx] = { ...db[idx], ...fields };
  return true;
}

function pnReadFields(keys, ghStr) {
  const out = {};
  // Lewati field yang tidak ada di layar supaya tidak menimpa data tersimpan dengan 0
  keys.forEach(k => { if (document.getElementById(pnId(k, ghStr))) out[k] = getValP(pnId(k, ghStr)); });
  return out;
}

// ========== TAB ==========
function showPanenTab(name, btn) {
  panenActiveTab = name;
  document.querySelectorAll('#panen .pn-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById('pn-panel-' + name);
  if (panel) panel.classList.add('active');
  document.querySelectorAll('#panen-tabs .sub-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  hitungAllPanen();
  if (name === 'stok') pnStokInfo();
}

function showPanenTop(name, btn) {
  document.querySelectorAll('#panen .pn-top').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById('pn-top-' + name);
  if (panel) panel.classList.add('active');
  document.querySelectorAll('#panen-top-tabs .sub-tab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (name === 'history') renderTablePanen();
}

function pnSetStatus(tab, saved) {
  const el = document.getElementById('pn-status-' + tab);
  if (!el) return;
  el.textContent = saved ? '✅' : '';
  el.className = 'pn-status ' + (saved ? 'ok' : 'empty');
}

// ========== HITUNG ==========
function hitungAllPanen() {
  const setTxt = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const kg = n => n.toFixed(2) + ' Kg';

  const sumKeys = (keys, gh) => keys.reduce((a, k) => a + getValP(k + '-' + gh), 0);

  // --- TAB 1: Panen & Reject Kebun (per GH + gabungan) ---
  const rkKeys = ['rk-crack', 'rk-poli', 'rk-hpt'];
  const pKeys = ['p-hatsu', 'p-gradea', 'p-gradeb'];
  const rk1 = sumKeys(rkKeys, 'gh1'), rk2 = sumKeys(rkKeys, 'gh2');
  const panen1 = sumKeys(pKeys, 'gh1') + rk1;
  const panen2 = sumKeys(pKeys, 'gh2') + rk2;
  const totRkBun = rk1 + rk2;
  const totalPanen = panen1 + panen2;

  setTxt('sum-rk-gh1', kg(rk1));
  setTxt('sum-rk-gh2', kg(rk2));
  setTxt('calc-total-rk', kg(totRkBun));
  setTxt('sum-panen-gh1', kg(panen1));
  setTxt('sum-panen-gh2', kg(panen2));
  setTxt('calc-total-panen', kg(totalPanen));

  // --- TAB 2: Reject Processing (per GH + gabungan) ---
  const rpKeys = ['rp-crack', 'rp-poli', 'rp-hpt', 'rp-bruise', 'rp-overripe', 'rp-kuning', 'rp-frozen', 'rp-albino'];
  const rp1 = sumKeys(rpKeys, 'gh1'), rp2 = sumKeys(rpKeys, 'gh2');
  const totRPros = rp1 + rp2;
  setTxt('sum-rp-gh1', kg(rp1));
  setTxt('sum-rp-gh2', kg(rp2));
  setTxt('calc-total-rp', kg(totRPros));

  const gr1 = rk1 + rp1, gr2 = rk2 + rp2;
  const grandTotalReject = gr1 + gr2;
  const pct = (x, y) => (y > 0 ? (x / y * 100) : 0).toFixed(2) + '%';
  setTxt('sum-gr-gh1', kg(gr1));
  setTxt('sum-gr-gh2', kg(gr2));
  setTxt('calc-grand-total-r', kg(grandTotalReject));
  setTxt('sum-rr-gh1', pct(gr1, panen1));
  setTxt('sum-rr-gh2', pct(gr2, panen2));
  setTxt('calc-reject-rate', pct(grandTotalReject, totalPanen));

  // --- Pengiriman grade (per GH + gabungan) ---
  const kKeys = ['k-hatsu', 'k-a11', 'k-a15'];
  const kirim1 = sumKeys(kKeys, 'gh1'), kirim2 = sumKeys(kKeys, 'gh2');
  const totalKirim = kirim1 + kirim2;
  setTxt('sum-kirim-gh1', kg(kirim1));
  setTxt('sum-kirim-gh2', kg(kirim2));
  setTxt('calc-total-kirim', kg(totalKirim));
  setTxt('calc-total-kirim-b', kg(totalKirim));

  // Reject dikirim (frozen & fresh) global -> masuk total & persentase kirim
  const kirimReject = getValP('k-frozen') + getValP('k-rfresh');
  const kirimAll = totalKirim + kirimReject;
  setTxt('calc-kirim-reject', kg(kirimReject));
  setTxt('calc-total-kirim-all', kg(kirimAll));
  setTxt('calc-rate-kirim', pct(kirimAll, totalPanen));

  // --- Mika (per GH + gabungan) ---
  const mKeys = ['m-hatsu', 'm-a11', 'm-a15'];
  const mika1 = sumKeys(mKeys, 'gh1'), mika2 = sumKeys(mKeys, 'gh2');
  setTxt('sum-mika-gh1', mika1 + ' Pcs');
  setTxt('sum-mika-gh2', mika2 + ' Pcs');
  setTxt('calc-total-mika', (mika1 + mika2) + ' Pcs');
}

// ========== ISI FORM DARI DATA TERSIMPAN (per tanggal) ==========
// ---- isian yang belum disimpan (per tab) ----
const PN_TAB_NAMA = { panen: 'Panen & Reject Kebun', proc: 'Reject & Pengiriman', tamu: 'Tamu / Sampel', stok: 'Stok Reject' };
const pnDirty = new Set();
let pnPrevTgl = '';
document.addEventListener('input', e => {
  const p = e.target && e.target.closest ? e.target.closest('#panen .pn-panel') : null;
  if (p) pnDirty.add(p.id.replace('pn-panel-', ''));
});
window.addEventListener('beforeunload', e => { if (pnDirty.size) { e.preventDefault(); e.returnValue = ''; } });

function onPanenDateChange() {
  const el = document.getElementById('panen-tgl');
  if (!el) return;
  if (pnDirty.size) {
    const nama = [...pnDirty].map(k => PN_TAB_NAMA[k] || k).join(', ');
    if (!confirm('Ada isian yang belum disimpan di: ' + nama + '.\n\nGanti tanggal dan buang isian itu?')) { el.value = pnPrevTgl; return; }
  }
  pnDirty.clear();
  loadPanenForDate();
}

function loadPanenForDate() {
  const tglEl = document.getElementById('panen-tgl');
  if (!tglEl || !tglEl.value) return;
  const tgl = tglEl.value;
  pnPrevTgl = tgl;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');

  // kosongkan semua input dulu
  document.querySelectorAll('#panen .pn-panel input').forEach(i => i.value = '');

  const setIn = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = (v && v !== 0) ? v : '';
  };

  let savedPanen = false, savedProc = false, savedTamu = false;

  ['gh1', 'gh2'].forEach(ghStr => {
    const gh = ghStr === 'gh1' ? 'GH 1' : 'GH 2';
    const rec = db.find(x => x.tgl === tgl && ghOf(x) === gh);
    if (!rec) return;
    PN_FIELDS.panen.forEach(k => setIn(pnId(k, ghStr), rec[k]));
    PN_FIELDS.proc.forEach(k => setIn(pnId(k, ghStr), rec[k]));
    if (PN_FIELDS.panen.some(k => (rec[k] || 0) > 0)) savedPanen = true;
    if (PN_FIELDS.proc.some(k => (rec[k] || 0) > 0)) savedProc = true;
  });

  const g = db.find(x => x.tgl === tgl && x.gh === 'GLOBAL');
  if (g) {
    PN_FIELDS.procGlobal.forEach(k => setIn(pnId(k), g[k]));
    PN_FIELDS.tamu.forEach(k => setIn(pnId(k), g[k]));
    const ket = document.getElementById('t-ket');
    if (ket) ket.value = g.t_ket || '';
    if (PN_FIELDS.procGlobal.some(k => (g[k] || 0) > 0)) savedProc = true;
    if (PN_FIELDS.tamu.some(k => (g[k] || 0) > 0) || String(g.t_ket || '').trim()) savedTamu = true;
  }

  let savedStok = false;
  if (g) {
    PN_FIELDS.stok.forEach(k => {
      const el = document.getElementById(pnId(k));
      if (el && g[k] !== undefined && g[k] !== null && g[k] !== '') { el.value = g[k]; savedStok = true; }
    });
  }

  pnSetStatus('panen', savedPanen);
  pnSetStatus('proc', savedProc);
  pnSetStatus('tamu', savedTamu);
  pnSetStatus('stok', savedStok);
  hitungAllPanen();
  pnStokInfo();
}

// ========== SIMPAN PER TAB ==========
function pnFinishSave(msg) {
  localStorage.setItem(PANEN_STORAGE_KEY, JSON.stringify(window.__pnDb));
  if (isAuthenticated && currentScriptUrl()) syncQueue(true);
  showToast(msg);
  renderTablePanen();
  updateDashboard();
  // refresh status ✅ + form = data tersimpan, tapi isian tab lain yang belum disimpan jangan ikut terhapus
  const keep = {};
  document.querySelectorAll('#panen .pn-panel:not(.active) input').forEach(i => { if (i.id) keep[i.id] = i.value; });
  loadPanenForDate();
  Object.keys(keep).forEach(id => { const el = document.getElementById(id); if (el) el.value = keep[id]; });
  hitungAllPanen();
  pnStokInfo();
}

function pnGetTgl() {
  const tgl = document.getElementById('panen-tgl').value;
  if (!tgl) showToast('Pilih tanggal panen!', 'error');
  return tgl;
}

function simpanTabPanen() {
  const tgl = pnGetTgl(); if (!tgl) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  let n = 0;
  ['gh1', 'gh2'].forEach(ghStr => {
    const gh = ghStr === 'gh1' ? 'GH 1' : 'GH 2';
    if (pnUpsert(db, tgl, gh, pnReadFields(PN_FIELDS.panen, ghStr), false)) n++;
  });
  if (n === 0) { showToast('Isi minimal 1 data panen / reject kebun!', 'error'); return; }
  window.__pnDb = db;
  pnDirty.delete('panen');
  pnFinishSave('✅ Panen & Reject Kebun tersimpan!');
}

function simpanTabProcessing() {
  const tgl = pnGetTgl(); if (!tgl) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  let n = 0;
  ['gh1', 'gh2'].forEach(ghStr => {
    const gh = ghStr === 'gh1' ? 'GH 1' : 'GH 2';
    if (pnUpsert(db, tgl, gh, pnReadFields(PN_FIELDS.proc, ghStr), false)) n++;
  });
  // Reject dikirim (frozen & fresh) = record GLOBAL tanggal tsb
  if (pnUpsert(db, tgl, 'GLOBAL', pnReadFields(PN_FIELDS.procGlobal), false)) n++;
  if (n === 0) { showToast('Isi minimal 1 data reject / pengiriman!', 'error'); return; }
  window.__pnDb = db;
  pnDirty.delete('proc');
  pnFinishSave('✅ Reject & Pengiriman tersimpan!');
}

function simpanTabTamu() {
  const tgl = pnGetTgl(); if (!tgl) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const fields = pnReadFields(PN_FIELDS.tamu);
  fields.t_ket = document.getElementById('t-ket').value;
  if (!pnUpsert(db, tgl, 'GLOBAL', fields, false)) { showToast('Isi minimal 1 data tamu / sampel!', 'error'); return; }
  window.__pnDb = db;
  pnDirty.delete('tamu');
  pnFinishSave('✅ Tamu / Sampel tersimpan!');
}

// ========== STOK REJECT (chiller + freezer) & REKONSILIASI REJECT ==========
// Rumus tertutup: stok awal + reject dihasilkan - HPT (dibuang) - dibuang lain - reject dikirim = stok akhir
function pnNum(v) { return Number(v) || 0; }
function pnHas(v) { return v !== undefined && v !== null && v !== ''; }
function pnPrevDay(s) { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

// Reject dihasilkan (R), HPT (H), dibuang lain (B), dikirim (W) untuk tanggal > fromExcl dan <= toIncl
function pnRejFlow(fromExcl, toIncl) {
  const all = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const o = { R: 0, H: 0, B: 0, W: 0 };
  all.forEach(x => {
    if (!x.tgl || (fromExcl && x.tgl <= fromExcl) || x.tgl > toIncl) return;
    if (x.gh !== 'GLOBAL') {
      const hpt = pnNum(x.rk_hpt) + pnNum(x.rp_hpt);
      o.R += pnNum(x.rk_crack) + pnNum(x.rk_poli) + pnNum(x.rk_hpt) + pnNum(x.rp_crack) + pnNum(x.rp_poli) + pnNum(x.rp_hpt)
        + pnNum(x.rp_bruise) + pnNum(x.rp_overripe) + pnNum(x.rp_kuning) + pnNum(x.rp_frozen) + pnNum(x.rp_albino);
      o.H += hpt;
    } else {
      o.B += pnNum(x.s_buang);
    }
    o.W += pnNum(x.k_frozen) + pnNum(x.k_rfresh);
  });
  return o;
}

// Daftar penghitungan stok (hanya tanggal yang chiller/freezer-nya diisi), urut tanggal
function pnStokOps() {
  const all = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  return all.filter(x => x.gh === 'GLOBAL' && x.tgl && (pnHas(x.s_chiller) || pnHas(x.s_freezer)))
    .map(x => ({ tgl: x.tgl, c: pnNum(x.s_chiller), f: pnNum(x.s_freezer), total: pnNum(x.s_chiller) + pnNum(x.s_freezer) }))
    .sort((a, b) => a.tgl.localeCompare(b.tgl));
}

// Cek stok: dua penghitungan terakhir (sampai tanggal 'end') -> stok seharusnya vs tercatat
function pnRejControl(end) {
  const ops = pnStokOps().filter(o => o.tgl <= end);
  if (!ops.length) return { state: 'none' };
  const akhir = ops[ops.length - 1];
  if (ops.length === 1) return { state: 'one', akhir: akhir };
  const awal = ops[ops.length - 2];
  const f = pnRejFlow(awal.tgl, akhir.tgl);
  const expected = f.R - f.H - f.B - f.W;
  const actual = akhir.total - awal.total;
  return { state: 'ok', awal: awal, akhir: akhir, expected: expected, actual: actual, diff: actual - expected };
}

function pnStokInfo() {
  const box = document.getElementById('pn-stok-info');
  if (!box) return;
  const tglEl = document.getElementById('panen-tgl');
  const tgl = tglEl ? tglEl.value : '';
  if (!tgl) { box.innerHTML = ''; return; }
  const fmt = v => (Math.round(v * 100) / 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v));
  const cEl = document.getElementById('s-chiller'), fEl = document.getElementById('s-freezer'), bEl = document.getElementById('s-buang');
  const entered = (cEl && cEl.value !== '') || (fEl && fEl.value !== '');
  const total = pnNum(cEl && cEl.value) + pnNum(fEl && fEl.value);
  const prev = pnStokOps().filter(o => o.tgl < tgl).pop();
  if (!prev) {
    box.innerHTML = 'Belum ada stok awal. Stok yang kamu isi sekarang jadi <b>stok awal</b>; pengecekan baru bisa dilakukan pada penghitungan berikutnya.';
    return;
  }
  const f = pnRejFlow(prev.tgl, tgl);
  // dibuang lain pada tanggal ini diambil dari isian form (bukan yang tersimpan)
  const saved = (JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]').find(x => x.gh === 'GLOBAL' && x.tgl === tgl) || {}).s_buang;
  const B = f.B - pnNum(saved) + pnNum(bEl && bEl.value);
  const expected = prev.total + f.R - f.H - B - f.W;
  let html = 'Stok terakhir dihitung <b>' + prev.tgl + '</b>: ' + fmt(prev.total) + ' kg. Ditambah reject baru ' + fmt(f.R) + ', dikurangi HPT ' + fmt(f.H) + ', dibuang lain ' + fmt(B) + ', dikirim ' + fmt(f.W) + ' → stok <b>seharusnya ' + fmt(expected) + ' kg</b>.';
  if (entered) {
    const diff = total - expected;
    const ok = Math.abs(diff) <= Math.max(2, Math.abs(expected) * 0.05);
    html += ' Kamu isi ' + fmt(total) + ' kg → selisih <b style="color:' + (ok ? '#166534' : '#b91c1c') + ';">' + sg(diff) + ' kg</b> ' + (ok ? '✓ cocok' : '⚠ cek lagi hitungan fisik, reject yang dibuang, atau reject dikirim');
  }
  box.innerHTML = html;
}

function simpanTabStok() {
  const tgl = pnGetTgl(); if (!tgl) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const vals = {};
  PN_FIELDS.stok.forEach(k => {
    const el = document.getElementById(pnId(k));
    if (el && String(el.value).trim() !== '') vals[k] = Math.max(0, parseFloat(el.value) || 0);
  });
  let idx = db.findIndex(x => x.tgl === tgl && ghOf(x) === 'GLOBAL');
  if (!Object.keys(vals).length && idx === -1) { showToast('Isi minimal 1 data stok reject!', 'error'); return; }
  if (idx === -1) { db.push(pnBlankRecord(tgl, 'GLOBAL')); idx = db.length - 1; }
  PN_FIELDS.stok.forEach(k => { if (k in vals) db[idx][k] = vals[k]; else delete db[idx][k]; });
  window.__pnDb = db;
  pnFinishSave('✅ Stok Reject tersimpan!');
}

// Reset hanya tab yang sedang aktif (form saja; data tersimpan tidak dihapus)
function resetFormPanen() {
  const panel = document.getElementById('pn-panel-' + panenActiveTab);
  if (panel) panel.querySelectorAll('input').forEach(i => i.value = '');
  pnDirty.delete(panenActiveTab);
  hitungAllPanen();
}

function panenResetPage() { panenCurrentPage = 1; renderTablePanen(); }
function panenGoToPage(p) { panenCurrentPage = p; renderTablePanen(); }

// ========== RENDER TABEL & PAGINASI ==========
function renderTablePanen() {
  const histEl = document.getElementById('panen-hist-gh');
  const tbody = document.getElementById('tabel-panen-body');
  const paginationEl = document.getElementById('panen-pagination');
  if (!tbody) return;

  const db = filterGh(JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]'), histEl ? histEl.value : 'all');

  if (db.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="text-center" style="color: #999;">Belum ada data</td></tr>';
    if (paginationEl) paginationEl.innerHTML = '';
    return;
  }

  db.sort((a, b) => new Date(b.tgl) - new Date(a.tgl));

  const totalPages = Math.ceil(db.length / PANEN_PER_PAGE);
  if (panenCurrentPage > totalPages) panenCurrentPage = totalPages;
  if (panenCurrentPage < 1) panenCurrentPage = 1;

  const startIdx = (panenCurrentPage - 1) * PANEN_PER_PAGE;
  const pageData = db.slice(startIdx, startIdx + PANEN_PER_PAGE);

  tbody.innerHTML = pageData.map(item => {
    const isGlobal = item.gh === 'GLOBAL';
    const totPanen = (item.p_hatsu || 0) + (item.p_gradea || 0) + (item.p_gradeb || 0) + (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0);
    const totKirim = (item.k_hatsu || 0) + (item.k_a11 || 0) + (item.k_a15 || 0) + (item.k_frozen || 0);
    const grandReject = (item.rk_crack || 0) + (item.rk_poli || 0) + (item.rk_hpt || 0)
      + (item.rp_crack || 0) + (item.rp_poli || 0) + (item.rp_hpt || 0)
      + (item.rp_bruise || 0) + (item.rp_overripe || 0) + (item.rp_kuning || 0) + (item.rp_frozen || 0) + (item.rp_albino || 0);
    const rejRate = totPanen > 0 ? (grandReject / totPanen * 100) : 0;
    const totMika = (item.m_hatsu || 0) + (item.m_a11 || 0) + (item.m_a15 || 0);

    return `
      <tr>
        <td style="white-space:nowrap;">
          <button class="btn btn-sm btn-secondary" onclick="editDataPanen('${item.id}')" title="Edit">✏</button>
          <button class="btn btn-sm btn-success" onclick="openWAModalFromHistory('${item.id}')" title="Format WA" style="margin-top:2px;">📋</button>
          <button class="btn btn-sm btn-info" onclick="openGraphicModalFromHistory('${item.id}')" title="Format Grafik" style="margin-top:2px; background:#0284c7; color:white;">📊</button>
          <button class="btn btn-sm btn-danger" onclick="hapusDataPanen('${item.id}')" title="Hapus" style="margin-top:2px;">🗑️</button>
        </td>
        <td>${item.tgl}</td>
        <td><b>${isGlobal ? '🌐 GLOBAL' : ghOf(item)}</b></td>
        <td class="text-right">${isGlobal ? '-' : (item.p_hatsu || 0).toFixed(2)}</td>
        <td class="text-right">${isGlobal ? '-' : (item.p_gradea || 0).toFixed(2)}</td>
        <td class="text-right">${isGlobal ? '-' : (item.p_gradeb || 0).toFixed(2)}</td>
        <td class="text-right"><strong>${isGlobal ? '-' : totPanen.toFixed(2)}</strong></td>
        <td class="text-right"><strong>${isGlobal ? gKirimOf(item).toFixed(2) + ' (Reject Dikirim)' : totKirim.toFixed(2)}</strong></td>
        <td class="text-right">${isGlobal ? '-' : grandReject.toFixed(2)}</td>
        <td class="text-right">${isGlobal ? '-' : rejRate.toFixed(2) + '%'}</td>
        <td class="text-right"><strong>${isGlobal ? '-' : totMika}</strong></td>
      </tr>
    `;
  }).join('');

  // Paginasi pintar
  if (paginationEl) {
    const from = startIdx + 1;
    const to = Math.min(startIdx + PANEN_PER_PAGE, db.length);
    let pageBtns = '';

    pageBtns += `<button class="btn btn-sm ${panenCurrentPage === 1 ? 'btn-secondary' : 'btn-primary'}" onclick="panenGoToPage(${panenCurrentPage - 1})" ${panenCurrentPage === 1 ? 'disabled' : ''} style="min-width:36px;">&lt;</button>`;

    let startPage = Math.max(1, panenCurrentPage - 2);
    let endPage = Math.min(totalPages, panenCurrentPage + 2);

    if (startPage > 1) {
      pageBtns += `<button class="btn btn-sm btn-secondary" onclick="panenGoToPage(1)" style="min-width:36px;">1</button>`;
      if (startPage > 2) pageBtns += `<span style="color:#666; padding:0 4px;">...</span>`;
    }

    for (let p = startPage; p <= endPage; p++) {
      pageBtns += `<button class="btn btn-sm ${p === panenCurrentPage ? 'btn-primary' : 'btn-secondary'}" onclick="panenGoToPage(${p})" style="min-width:36px;">${p}</button>`;
    }

    if (endPage < totalPages) {
      if (endPage < totalPages - 1) pageBtns += `<span style="color:#666; padding:0 4px;">...</span>`;
      pageBtns += `<button class="btn btn-sm btn-secondary" onclick="panenGoToPage(${totalPages})" style="min-width:36px;">${totalPages}</button>`;
    }

    pageBtns += `<button class="btn btn-sm ${panenCurrentPage === totalPages ? 'btn-secondary' : 'btn-primary'}" onclick="panenGoToPage(${panenCurrentPage + 1})" ${panenCurrentPage === totalPages ? 'disabled' : ''} style="min-width:36px;">&gt;</button>`;

    paginationEl.innerHTML = `
      <div style="font-size:0.85rem;color:#666;margin-bottom:0.5rem;">Menampilkan <b>${from}</b>–<b>${to}</b> dari <b>${db.length}</b> data</div>
      <div style="display:flex;gap:0.35rem;align-items:center;flex-wrap:wrap;">${pageBtns}</div>
    `;
  }
}

// ========== FORMAT WA & GRAFIK ==========
function formatTanggalPanjang(ymd) {
  if (!ymd) return '-';
  const bulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parseInt(parts[2], 10)} ${bulan[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
}

function fmtKg(n) { return (parseFloat(n) || 0).toFixed(2).replace('.', ','); }
function fmtInt(n) { return String(parseInt(n, 10) || 0); }

function generateWATextFromItem(item) {
  const tglFmt = formatTanggalPanjang(item.tgl);
  const ghLabel = item.gh === 'GLOBAL' ? ' (Global)' : ' (' + item.gh + ')';

  const p_hatsu = parseFloat(item.p_hatsu) || 0;
  const p_gradea = parseFloat(item.p_gradea) || 0;
  const p_gradeb = parseFloat(item.p_gradeb) || 0;
  const totalGradePanen = p_hatsu + p_gradea + p_gradeb;
  const rkTotal = (parseFloat(item.rk_crack) || 0) + (parseFloat(item.rk_poli) || 0) + (parseFloat(item.rk_hpt) || 0);
  const totalPanen = totalGradePanen + rkTotal;

  const k_hatsu = parseFloat(item.k_hatsu) || 0;
  const k_a11 = parseFloat(item.k_a11) || 0;
  const k_a15 = parseFloat(item.k_a15) || 0;
  const k_frozen = parseFloat(item.k_frozen) || 0;
  const totalGradeKirim = k_hatsu + k_a11 + k_a15;

  const m_hatsu = parseInt(item.m_hatsu) || 0;
  const m_a11 = parseInt(item.m_a11) || 0;
  const m_a15 = parseInt(item.m_a15) || 0;
  const totalPack = m_hatsu + m_a11 + m_a15;

  const rp_crack = parseFloat(item.rp_crack) || 0;
  const rp_poli = parseFloat(item.rp_poli) || 0;
  const rp_hpt = parseFloat(item.rp_hpt) || 0;
  const rp_bruise = parseFloat(item.rp_bruise) || 0;
  const rp_overripe = parseFloat(item.rp_overripe) || 0;
  const rp_kuning = parseFloat(item.rp_kuning) || 0;
  const rp_frozen = parseFloat(item.rp_frozen) || 0;
  const rp_albino = parseFloat(item.rp_albino) || 0;
  const rpTotal = rp_crack + rp_poli + rp_hpt + rp_bruise + rp_overripe + rp_kuning + rp_frozen + rp_albino;

  let t = '';
  
  if (item.gh === 'GLOBAL') {
    t += `*Data Global (Reject Dikirim & Tamu)*\n*${tglFmt}*\n\n`;
    t += `Reject Frozen Dikirim : ${fmtKg(k_frozen)} kg\n`;
    t += `Reject Fresh Dikirim : ${fmtKg(item.k_rfresh)} kg\n\n`;
    t += `Tamu Curah : ${fmtKg(item.t_curah)} kg\n`;
    t += `Tamu Hatsu : ${fmtInt(item.t_hatsu)} pcs\n`;
    t += `Tamu A11 : ${fmtInt(item.t_a11)} pcs\n`;
    t += `Tamu A15 : ${fmtInt(item.t_a15)} pcs\n`;
    if (item.t_ket) t += `Ket: ${item.t_ket}\n`;
    if (item.s_chiller !== undefined || item.s_freezer !== undefined || item.s_buang) {
      t += `\nStok Reject Chiller : ${fmtKg(item.s_chiller)} kg\n`;
      t += `Stok Reject Freezer : ${fmtKg(item.s_freezer)} kg\n`;
      if (item.s_buang) t += `Reject Dibuang (selain HPT) : ${fmtKg(item.s_buang)} kg\n`;
    }
    return t;
  }

  t += `*Data Panen${ghLabel}*\n*${tglFmt}*\n\n`;
  t += `Hatsuhana : ${fmtKg(p_hatsu)} kg\n`;
  t += `Grade A : ${fmtKg(p_gradea)} kg\n`;
  t += `Grade B : ${fmtKg(p_gradeb)} kg\n`;
  t += `*Total Grade* : ${fmtKg(totalGradePanen)} kg\n\n`;
  t += `Reject : ${fmtKg(rkTotal)} kg\n`;
  t += `*Total Panen* : ${fmtKg(totalPanen)} kg\n\n`;

  t += `*Data Pengiriman${ghLabel}*\n*${tglFmt}*\n\n`;
  t += `*Berat*\n`;
  t += `Hatsuhana : ${fmtKg(k_hatsu)} kg\n`;
  t += `Grade A : ${fmtKg(k_a11)} kg\n`;
  t += `Grade B : ${fmtKg(k_a15)} kg\n`;
  t += `*Total Grade* : ${fmtKg(totalGradeKirim)} kg\n\n`;

  t += `*Pack*\n`;
  t += `Hatsuhana : ${fmtInt(m_hatsu)}\n`;
  t += `Grade A : ${fmtInt(m_a11)}\n`;
  t += `Grade B : ${fmtInt(m_a15)}\n`;
  t += `*Total Pack*: ${fmtInt(totalPack)}\n\n`;

  t += `*Data Reject Harian${ghLabel}*\n*${tglFmt}*\n\n`;
  t += `Cracking : ${fmtKg(rp_crack)} kg\n`;
  t += `Polinasi : ${fmtKg(rp_poli)} kg\n`;
  t += `HPT : ${fmtKg(rp_hpt)} kg\n`;
  t += `Bruise : ${fmtKg(rp_bruise)} kg\n`;
  t += `Overripe : ${fmtKg(rp_overripe)} kg\n`;
  t += `Buah Kuning (<80%) : ${fmtKg(rp_kuning)} kg\n`;
  t += `Frozen (<11 gr) : ${fmtKg(rp_frozen)} kg\n`;
  t += `Albino : ${fmtKg(rp_albino)} kg\n\n`;
  t += `*Total Reject* : ${fmtKg(rpTotal)} kg`;

  return t;
}

function generateWAText() {
  const tgl = document.getElementById('panen-tgl').value;
  if (!tgl) return '';

  let text = '';
  ['gh1', 'gh2'].forEach(ghStr => {
    const isFilled = ['p-hatsu', 'p-gradea', 'p-gradeb', 'k-hatsu', 'k-a11', 'k-a15', 'm-hatsu', 'm-a11', 'm-a15'].some(id => getValP(`${id}-${ghStr}`) > 0) ||
                     ['rk-crack', 'rk-poli', 'rk-hpt', 'rp-crack', 'rp-poli', 'rp-hpt'].some(id => getValP(`${id}-${ghStr}`) > 0);

    if (isFilled) {
      const item = {
        tgl: tgl, gh: ghStr === 'gh1' ? 'GH 1' : 'GH 2',
        p_hatsu: getValP(`p-hatsu-${ghStr}`), p_gradea: getValP(`p-gradea-${ghStr}`), p_gradeb: getValP(`p-gradeb-${ghStr}`),
        rk_crack: getValP(`rk-crack-${ghStr}`), rk_poli: getValP(`rk-poli-${ghStr}`), rk_hpt: getValP(`rk-hpt-${ghStr}`),
        rp_crack: getValP(`rp-crack-${ghStr}`), rp_poli: getValP(`rp-poli-${ghStr}`), rp_hpt: getValP(`rp-hpt-${ghStr}`),
        rp_bruise: getValP(`rp-bruise-${ghStr}`), rp_overripe: getValP(`rp-overripe-${ghStr}`), rp_kuning: getValP(`rp-kuning-${ghStr}`), rp_frozen: getValP(`rp-frozen-${ghStr}`), rp_albino: getValP(`rp-albino-${ghStr}`),
        k_hatsu: getValP(`k-hatsu-${ghStr}`), k_a11: getValP(`k-a11-${ghStr}`), k_a15: getValP(`k-a15-${ghStr}`), k_frozen: 0,
        m_hatsu: getValP(`m-hatsu-${ghStr}`), m_a11: getValP(`m-a11-${ghStr}`), m_a15: getValP(`m-a15-${ghStr}`)
      };
      text += generateWATextFromItem(item) + '\n\n----------------------------------------\n\n';
    }
  });

  const isGlobalFilled = getValP('k-frozen') > 0 || getValP('k-rfresh') > 0 || getValP('t-curah') > 0 || getValP('t-hatsu') > 0 || getValP('t-a11') > 0 || getValP('t-a15') > 0 || document.getElementById('t-ket').value !== '';
  if (isGlobalFilled) {
    const itemGlobal = {
      tgl: tgl, gh: 'GLOBAL',
      k_frozen: getValP('k-frozen'), k_rfresh: getValP('k-rfresh'), t_curah: getValP('t-curah'), t_hatsu: getValP('t-hatsu'), t_a11: getValP('t-a11'), t_a15: getValP('t-a15'), t_ket: document.getElementById('t-ket').value
    };
    text += generateWATextFromItem(itemGlobal);
  }

  return text.trim();
}

function openWAModal() {
  const tgl = document.getElementById('panen-tgl').value;
  if (!tgl) { showToast('Isi tanggal panen dulu!', 'error'); return; }
  const text = generateWAText();
  if (!text) { showToast('Belum ada data yang diisi!', 'error'); return; }
  document.getElementById('wa-text-preview').value = text;
  document.getElementById('modal-wa').classList.add('show');
}

function openWAModalFromHistory(id) {
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const item = db.find(x => String(x.id) === String(id));
  if (!item) { showToast('Data tidak ditemukan', 'error'); return; }
  const text = generateWATextFromItem(item);
  document.getElementById('wa-text-preview').value = text;
  document.getElementById('modal-wa').classList.add('show');
}

function closeWAModal() { document.getElementById('modal-wa').classList.remove('show'); }

async function copyWAText() {
  const ta = document.getElementById('wa-text-preview');
  try {
    await navigator.clipboard.writeText(ta.value);
    showToast('✅ Tersalin! Buka WA & paste.');
  } catch (err) {
    ta.select(); document.execCommand('copy');
    showToast('✅ Tersalin!');
  }
}

// ========== GRAFIK CANVAS ==========
let generatedGraphicBlob = null;

function openGraphicModal() {
  const tgl = document.getElementById('panen-tgl').value;
  if (!tgl) { showToast('Isi tanggal panen dulu!', 'error'); return; }
  
  const isGh1Filled = getValP('p-hatsu-gh1') > 0 || getValP('p-gradea-gh1') > 0 || getValP('k-hatsu-gh1') > 0;
  const isGh2Filled = getValP('p-hatsu-gh2') > 0 || getValP('p-gradea-gh2') > 0 || getValP('k-hatsu-gh2') > 0;

  if (!isGh1Filled && !isGh2Filled) { showToast('Isi data panen GH 1 / GH 2 dulu!', 'error'); return; }
  
  // Pilih GH mana yang mau ditampilkan grafiknya
  let ghStr = 'gh1';
  if (isGh1Filled && isGh2Filled) {
    const pilihGh2 = confirm("Data GH 1 dan GH 2 sama-sama terisi.\n\nKlik [OK] untuk Grafik GH 1.\nKlik [Batal] untuk Grafik GH 2.");
    ghStr = pilihGh2 ? 'gh1' : 'gh2';
  } else if (isGh2Filled) {
    ghStr = 'gh2';
  }

  const item = {
    tgl: tgl, gh: ghStr === 'gh1' ? 'GH 1' : 'GH 2',
    p_hatsu: getValP(`p-hatsu-${ghStr}`), p_gradea: getValP(`p-gradea-${ghStr}`), p_gradeb: getValP(`p-gradeb-${ghStr}`),
    rk_crack: getValP(`rk-crack-${ghStr}`), rk_poli: getValP(`rk-poli-${ghStr}`), rk_hpt: getValP(`rk-hpt-${ghStr}`),
    rp_crack: getValP(`rp-crack-${ghStr}`), rp_poli: getValP(`rp-poli-${ghStr}`), rp_hpt: getValP(`rp-hpt-${ghStr}`),
    rp_bruise: getValP(`rp-bruise-${ghStr}`), rp_overripe: getValP(`rp-overripe-${ghStr}`), rp_kuning: getValP(`rp-kuning-${ghStr}`), rp_frozen: getValP(`rp-frozen-${ghStr}`), rp_albino: getValP(`rp-albino-${ghStr}`),
    k_hatsu: getValP(`k-hatsu-${ghStr}`), k_a11: getValP(`k-a11-${ghStr}`), k_a15: getValP(`k-a15-${ghStr}`),
    m_hatsu: getValP(`m-hatsu-${ghStr}`), m_a11: getValP(`m-a11-${ghStr}`), m_a15: getValP(`m-a15-${ghStr}`)
  };

  const dataURL = generateGraphicCanvas(item);
  document.getElementById('grafik-preview-img').src = dataURL;
  fetch(dataURL).then(res => res.blob()).then(blob => { generatedGraphicBlob = blob; });
  document.getElementById('modal-grafik').classList.add('show');
}

function openGraphicModalFromHistory(id) {
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const item = db.find(x => String(x.id) === String(id));
  if (!item) { showToast('Data tidak ditemukan', 'error'); return; }
  if (item.gh === 'GLOBAL') { showToast('Format Grafik hanya untuk GH 1 & GH 2', 'error'); return; }

  const dataURL = generateGraphicCanvas(item);
  document.getElementById('grafik-preview-img').src = dataURL;
  fetch(dataURL).then(res => res.blob()).then(blob => { generatedGraphicBlob = blob; });
  document.getElementById('modal-grafik').classList.add('show');
}

function closeGraphicModal() {
  document.getElementById('modal-grafik').classList.remove('show');
  generatedGraphicBlob = null;
}

function downloadGraphic() {
  if (!generatedGraphicBlob) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(generatedGraphicBlob);
  link.download = `Laporan_Panen_${new Date().getTime()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  showToast('📸 Gambar berhasil disimpan');
}

function generateGraphicCanvas(item) {
  const W = 800; const H = 880; const sc = 2;
  const cv = document.createElement('canvas');
  cv.width = W * sc; cv.height = H * sc;
  const ctx = cv.getContext('2d');
  ctx.scale(sc, sc);

  const fillRect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const text = (t, x, y, size, color, align, bold) => {
    ctx.font = `${bold ? '700' : '400'} ${size}px system-ui, sans-serif`;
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
      ctx.fillStyle = p.c; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      start += angle;
    });
  };

  const fmt = n => (parseFloat(n) || 0).toFixed(2).replace('.', ',');
  const tglFmt = formatTanggalPanjang(item.tgl);

  fillRect(0, 0, W, H, '#f8fafc');
  fillRect(0, 0, W, 100, '#2d5016');
  text('Laporan Harian Panen & Pengiriman', 40, 40, 24, '#ffffff', 'left', true);
  text(`${item.gh} • ${tglFmt}`, 40, 70, 16, '#bbf7d0', 'left');
  text('PT. Agri Wangi Berry', W - 40, 55, 14, '#86efac', 'right', true);

  const grX = 40, grY = 130, grW = 720, grH = 280;
  roundRect(grX, grY, grW, grH, 12, '#ffffff');
  text('Rincian Panen, Pengiriman & Pack', grX + 20, grY + 30, 16, '#2d5016', 'left', true);
  
  fillRect(grX + 20, grY + 60, grW - 40, 40, '#f1f5f9');
  text('Grade', grX + 40, grY + 80, 14, '#475569', 'left', true);
  text('Panen (Kg)', grX + 200, grY + 80, 14, '#475569', 'right', true);
  text('Kirim (Kg)', grX + 380, grY + 80, 14, '#475569', 'right', true);
  text('Pack (Pcs)', grX + 560, grY + 80, 14, '#475569', 'right', true);

  const rows = [
    { name: 'Hatsuhana', p: item.p_hatsu, k: item.k_hatsu, m: item.m_hatsu, color: '#1e40af' },
    { name: 'Grade A', p: item.p_gradea, k: item.k_a11, m: item.m_a11, color: '#15803d' },
    { name: 'Grade B', p: item.p_gradeb, k: item.k_a15, m: item.m_a15, color: '#b45309' }
  ];

  rows.forEach((row, i) => {
    const ry = grY + 100 + (i * 45);
    text(row.name, grX + 40, ry + 20, 14, row.color, 'left', true);
    text(fmt(row.p), grX + 200, ry + 20, 14, '#1e293b', 'right');
    text(fmt(row.k), grX + 380, ry + 20, 14, '#1e293b', 'right');
    text(row.m, grX + 560, ry + 20, 14, '#1e293b', 'right');
    ctx.beginPath(); ctx.moveTo(grX+20, ry+40); ctx.lineTo(grX+grW-20, ry+40); ctx.strokeStyle='#f1f5f9'; ctx.stroke();
  });

  const sumP = item.p_hatsu + item.p_gradea + item.p_gradeb;
  const sumK = item.k_hatsu + item.k_a11 + item.k_a15;
  const sumM = item.m_hatsu + item.m_a11 + item.m_a15;
  const ryTotal = grY + 100 + (3 * 45);
  text('TOTAL', grX + 40, ryTotal + 20, 14, '#0f172a', 'left', true);
  text(fmt(sumP), grX + 200, ryTotal + 20, 14, '#0f172a', 'right', true);
  text(fmt(sumK), grX + 380, ryTotal + 20, 14, '#0f172a', 'right', true);
  text(sumM, grX + 560, ryTotal + 20, 14, '#0f172a', 'right', true);

  const rjX = 40, rjY = 430, rjW = 350, rjH = 350;
  roundRect(rjX, rjY, rjW, rjH, 12, '#ffffff');
  text('Komposisi Reject', rjX + 20, rjY + 30, 16, '#2d5016', 'left', true);

  const rejects = [
    { label: 'Cracking', v: (item.rk_crack || 0) + (item.rp_crack||0), c: '#dc2626' },
    { label: 'Polinasi', v: (item.rk_poli || 0) + (item.rp_poli||0), c: '#ea580c' },
    { label: 'HPT', v: (item.rk_hpt || 0) + (item.rp_hpt||0), c: '#f59e0b' },
    { label: 'Bruise', v: item.rp_bruise||0, c: '#84cc16' },
    { label: 'Overripe', v: item.rp_overripe||0, c: '#0891b2' },
    { label: 'Buah Kuning', v: item.rp_kuning||0, c: '#eab308' },
    { label: 'Frozen', v: item.rp_frozen||0, c: '#7c3aed' },
    { label: 'Albino', v: item.rp_albino||0, c: '#db2777' }
  ].filter(r => r.v > 0);
  
  const totalReject = rejects.reduce((a, r) => a + r.v, 0);

  const pieCx = rjX + 90; const pieCy = rjY + 170; const pieR = 80;
  drawPie(pieCx, pieCy, pieR, rejects);
  
  ctx.beginPath(); ctx.arc(pieCx, pieCy, 45, 0, Math.PI*2); ctx.fillStyle = '#ffffff'; ctx.fill();
  text('TOTAL', pieCx, pieCy - 15, 11, '#64748b', 'center', true);
  text(fmt(totalReject), pieCx, pieCy + 5, 16, '#dc2626', 'center', true);
  text('Kg', pieCx, pieCy + 22, 10, '#64748b', 'center');

  let lgY = rjY + 80;
  rejects.forEach(r => {
    fillRect(rjX + 190, lgY - 5, 10, 10, r.c);
    text(r.label, rjX + 210, lgY, 11, '#1e293b', 'left');
    text(fmt(r.v) + ' kg', rjX + 330, lgY, 11, '#1e293b', 'right', true);
    lgY += 22;
  });

  const smX = 410, smY = 430, smW = 350, smH = 350;
  roundRect(smX, smY, smW, smH, 12, '#ffffff');
  text('Ringkasan Reject & Rate', smX + 20, smY + 30, 16, '#2d5016', 'left', true);

  const rkTotal = (item.rk_crack||0) + (item.rk_poli||0) + (item.rk_hpt||0);
  const rpTotal = (item.rp_crack||0) + (item.rp_poli||0) + (item.rp_hpt||0) + (item.rp_bruise||0) + (item.rp_overripe||0) + (item.rp_kuning||0) + (item.rp_frozen||0) + (item.rp_albino||0);
  const totalPanenAsli = sumP + rkTotal;
  const rateReject = totalPanenAsli > 0 ? (totalReject / totalPanenAsli * 100) : 0;

  fillRect(smX + 20, smY + 70, smW - 40, 60, '#f0fdf4');
  text('Reject Kebun', smX + 40, smY + 90, 12, '#166534');
  text(fmt(rkTotal) + ' Kg', smX + 40, smY + 110, 18, '#166534', 'left', true);

  fillRect(smX + 20, smY + 150, smW - 40, 60, '#fef2f2');
  text('Reject Prosesing', smX + 40, smY + 170, 12, '#991b1b');
  text(fmt(rpTotal) + ' Kg', smX + 40, smY + 190, 18, '#991b1b', 'left', true);

  fillRect(smX + 20, smY + 230, smW - 40, 80, '#fff7ed');
  text('Reject Rate', smX + 40, smY + 255, 12, '#9a3412');
  text(rateReject.toFixed(2) + '%', smX + 40, smY + 285, 24, '#ea580c', 'left', true);

  text(`Dibuat pada: ${new Date().toLocaleString('id-ID')}`, W / 2, H - 30, 12, '#94a3b8', 'center');

  return cv.toDataURL('image/png');
}

// ========== EDIT & HAPUS ==========
function editDataPanen(id) {
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const item = db.find(x => String(x.id) === String(id));
  if (!item) return;
  window.editingPanenId = id;
  window.editingLksId = null;
  const body = document.getElementById('modal-edit-panen-body');
  if (!body) return;
  
  const isGlobal = item.gh === 'GLOBAL';
  document.getElementById('modal-edit-panen').querySelector('.modal-header').textContent = isGlobal ? '✏️ Edit Data Global' : '✏️ Edit Data Panen';

  let html = `
    <div class="input-group"><label>Tanggal</label><input type="date" id="edit-p-tgl" value="${item.tgl}"></div>
    <div class="input-group"><label>Greenhouse</label><select id="edit-p-gh"><option value="GH 1" ${item.gh === 'GH 1' ? 'selected' : ''}>GH 1</option><option value="GH 2" ${item.gh === 'GH 2' ? 'selected' : ''}>GH 2</option><option value="GLOBAL" ${isGlobal ? 'selected' : ''}>🌐 GLOBAL (Reject Dikirim & Tamu)</option></select></div>
  `;

  if (!isGlobal) {
    html += `
      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">🌾 Panen</div>
      <div class="input-group"><label>Panen Hatsu (Kg)</label><input type="number" step="0.01" id="edit-p-hatsu" value="${item.p_hatsu || 0}"></div>
      <div class="input-group"><label>Panen Grade A (Kg)</label><input type="number" step="0.01" id="edit-p-gradea" value="${item.p_gradea || 0}"></div>
      <div class="input-group"><label>Panen Grade B (Kg)</label><input type="number" step="0.01" id="edit-p-gradeb" value="${item.p_gradeb || 0}"></div>

      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">🍃 Reject Kebun</div>
      <div class="input-group"><label>Cracking (Kg)</label><input type="number" step="0.01" id="edit-rk-crack" value="${item.rk_crack || 0}"></div>
      <div class="input-group"><label>Polinasi (Kg)</label><input type="number" step="0.01" id="edit-rk-poli" value="${item.rk_poli || 0}"></div>
      <div class="input-group"><label>HPT (Kg)</label><input type="number" step="0.01" id="edit-rk-hpt" value="${item.rk_hpt || 0}"></div>

      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">🏭 Reject Processing</div>
      <div class="input-group"><label>Cracking (Kg)</label><input type="number" step="0.01" id="edit-rp-crack" value="${item.rp_crack || 0}"></div>
      <div class="input-group"><label>Polinasi (Kg)</label><input type="number" step="0.01" id="edit-rp-poli" value="${item.rp_poli || 0}"></div>
      <div class="input-group"><label>HPT (Kg)</label><input type="number" step="0.01" id="edit-rp-hpt" value="${item.rp_hpt || 0}"></div>
      <div class="input-group"><label>Bruise (Kg)</label><input type="number" step="0.01" id="edit-rp-bruise" value="${item.rp_bruise || 0}"></div>
      <div class="input-group"><label>Overripe (Kg)</label><input type="number" step="0.01" id="edit-rp-overripe" value="${item.rp_overripe || 0}"></div>
      <div class="input-group"><label>Buah Kuning <80% (Kg)</label><input type="number" step="0.01" id="edit-rp-kuning" value="${item.rp_kuning || 0}"></div>
      <div class="input-group"><label>Frozen <11 gr (Kg)</label><input type="number" step="0.01" id="edit-rp-frozen" value="${item.rp_frozen || 0}"></div>
      <div class="input-group"><label>Albino (Kg)</label><input type="number" step="0.01" id="edit-rp-albino" value="${item.rp_albino || 0}"></div>

      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">📦 Berat Pengiriman</div>
      <div class="input-group"><label>Kirim Hatsu (Kg)</label><input type="number" step="0.01" id="edit-k-hatsu" value="${item.k_hatsu || 0}"></div>
      <div class="input-group"><label>Kirim A11 (Kg)</label><input type="number" step="0.01" id="edit-k-a11" value="${item.k_a11 || 0}"></div>
      <div class="input-group"><label>Kirim A15 (Kg)</label><input type="number" step="0.01" id="edit-k-a15" value="${item.k_a15 || 0}"></div>

      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">🍓 Jumlah Pengiriman (Mika)</div>
      <div class="input-group"><label>Mika Hatsu (Pcs)</label><input type="number" id="edit-m-hatsu" value="${item.m_hatsu || 0}"></div>
      <div class="input-group"><label>Mika A11 (Pcs)</label><input type="number" id="edit-m-a11" value="${item.m_a11 || 0}"></div>
      <div class="input-group"><label>Mika A15 (Pcs)</label><input type="number" id="edit-m-a15" value="${item.m_a15 || 0}"></div>
    `;
    // Data lama: reject dikirim (frozen/fresh) pernah tersimpan di record GH. Tampilkan supaya tidak ikut terhapus saat disimpan.
    if ((item.k_frozen || 0) > 0 || (item.k_rfresh || 0) > 0) {
      html += `
      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">❄️ Reject Dikirim (data lama di GH ini)</div>
      <div class="input-group"><label>Reject Frozen Dikirim (Kg)</label><input type="number" step="0.01" id="edit-k-frozen" value="${item.k_frozen || 0}"></div>
      <div class="input-group"><label>Reject Fresh Dikirim (Kg)</label><input type="number" step="0.01" id="edit-k-rfresh" value="${item.k_rfresh || 0}"></div>
      `;
    }
  } else {
    html += `
      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">❄️ Reject Dikirim & Tamu (Global)</div>
      <div class="input-group"><label>Reject Frozen Dikirim (Kg)</label><input type="number" step="0.01" id="edit-k-frozen" value="${item.k_frozen || 0}"></div>
      <div class="input-group"><label>Reject Fresh Dikirim (Kg)</label><input type="number" step="0.01" id="edit-k-rfresh" value="${item.k_rfresh || 0}"></div>
      
      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div class="input-group"><label>Tamu Curah (Kg)</label><input type="number" step="0.01" id="edit-t-curah" value="${item.t_curah || 0}"></div>
      <div class="input-group"><label>Tamu Hatsu (Pcs)</label><input type="number" id="edit-t-hatsu" value="${item.t_hatsu || 0}"></div>
      <div class="input-group"><label>Tamu A11 (Pcs)</label><input type="number" id="edit-t-a11" value="${item.t_a11 || 0}"></div>
      <div class="input-group"><label>Tamu A15 (Pcs)</label><input type="number" id="edit-t-a15" value="${item.t_a15 || 0}"></div>
      <div class="input-group"><label>Keterangan Tamu</label><input type="text" id="edit-t-ket" value="${(item.t_ket || '').replace(/"/g, '&quot;')}"></div>

      <hr style="border:0;border-top:2px solid #e5e7eb;margin:1rem 0;">
      <div style="font-size:0.75rem;font-weight:800;color:#2d5016;text-transform:uppercase;margin-bottom:0.75rem;">📦 Stok Reject (kosongkan = tidak dihitung)</div>
      <div class="input-group"><label>Stok Chiller (Kg)</label><input type="number" step="0.01" id="edit-s-chiller" value="${pnHas(item.s_chiller) ? item.s_chiller : ''}"></div>
      <div class="input-group"><label>Stok Freezer (Kg)</label><input type="number" step="0.01" id="edit-s-freezer" value="${pnHas(item.s_freezer) ? item.s_freezer : ''}"></div>
      <div class="input-group"><label>Reject Dibuang selain HPT (Kg)</label><input type="number" step="0.01" id="edit-s-buang" value="${pnHas(item.s_buang) ? item.s_buang : ''}"></div>
    `;
  }

  body.innerHTML = html;
  document.getElementById('modal-edit-panen').classList.add('show');
}

function closeModalEditPanen() {
  document.getElementById('modal-edit-panen').classList.remove('show');
  window.editingLksId = null;
  window.editingPanenId = null;
}

function saveEditPanen() {
  if (window.editingLksId) { saveEditLks(); return; }
  if (!window.editingPanenId) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const idx = db.findIndex(x => String(x.id) === String(window.editingPanenId));
  if (idx === -1) return;
  
  const g = id => { const el = document.getElementById(id); return el ? parseFloat(el.value || 0) : 0; };
  const gInt = id => { const el = document.getElementById(id); return el ? (parseInt(el.value || 0) || 0) : 0; };
  const gStr = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  // Kalau inputnya tidak tampil di modal (record GH), pertahankan nilai yang sudah tersimpan, jangan di-nol-kan
  const gKeep = (id, key) => { const el = document.getElementById(id); return el ? (parseFloat(el.value || 0) || 0) : (parseFloat(db[idx][key]) || 0); };
  
  const gh = gStr('edit-p-gh');
  const isGlobal = gh === 'GLOBAL';

  db[idx] = {
    ...db[idx],
    tgl: gStr('edit-p-tgl'),
    gh: gh,
    p_hatsu: isGlobal ? 0 : g('edit-p-hatsu'),
    p_gradea: isGlobal ? 0 : g('edit-p-gradea'),
    p_gradeb: isGlobal ? 0 : g('edit-p-gradeb'),
    rk_crack: isGlobal ? 0 : g('edit-rk-crack'),
    rk_poli: isGlobal ? 0 : g('edit-rk-poli'),
    rk_hpt: isGlobal ? 0 : g('edit-rk-hpt'),
    rp_crack: isGlobal ? 0 : g('edit-rp-crack'),
    rp_poli: isGlobal ? 0 : g('edit-rp-poli'),
    rp_hpt: isGlobal ? 0 : g('edit-rp-hpt'),
    rp_bruise: isGlobal ? 0 : g('edit-rp-bruise'),
    rp_overripe: isGlobal ? 0 : g('edit-rp-overripe'),
    rp_kuning: isGlobal ? 0 : g('edit-rp-kuning'),
    rp_frozen: isGlobal ? 0 : g('edit-rp-frozen'),
    rp_albino: isGlobal ? 0 : g('edit-rp-albino'),
    k_hatsu: isGlobal ? 0 : g('edit-k-hatsu'),
    k_a11: isGlobal ? 0 : g('edit-k-a11'),
    k_a15: isGlobal ? 0 : g('edit-k-a15'),
    m_hatsu: isGlobal ? 0 : gInt('edit-m-hatsu'),
    m_a11: isGlobal ? 0 : gInt('edit-m-a11'),
    m_a15: isGlobal ? 0 : gInt('edit-m-a15'),
    k_frozen: gKeep('edit-k-frozen', 'k_frozen'),
    k_rfresh: gKeep('edit-k-rfresh', 'k_rfresh'),
    t_curah: g('edit-t-curah'),
    t_hatsu: gInt('edit-t-hatsu'),
    t_a11: gInt('edit-t-a11'),
    t_a15: gInt('edit-t-a15'),
    t_ket: gStr('edit-t-ket')
  };
  // Stok reject (hanya ada di modal record GLOBAL): kosong = hapus field (artinya tidak dihitung)
  PN_FIELDS.stok.forEach(k => {
    const el = document.getElementById('edit-' + k.replace('_', '-'));
    if (!el) return;
    if (String(el.value).trim() === '') delete db[idx][k]; else db[idx][k] = Math.max(0, parseFloat(el.value) || 0);
  });
  
  localStorage.setItem(PANEN_STORAGE_KEY, JSON.stringify(db));
  showToast('✅ Data berhasil diupdate!');
  closeModalEditPanen();
  renderTablePanen();
  updateDashboard();
}

function hapusDataPanen(id) {
  if (!confirm('Yakin hapus data ini?')) return;
  const db = JSON.parse(localStorage.getItem(PANEN_STORAGE_KEY) || '[]');
  const filtered = db.filter(x => String(x.id) !== String(id));
  localStorage.setItem(PANEN_STORAGE_KEY, JSON.stringify(filtered));
  showToast('✅ Data berhasil dihapus!');
  renderTablePanen();
  updateDashboard();
}
