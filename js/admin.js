import { initDB } from './db.js';

let DB_BOOKINGS, DB_SETTINGS, DB_AUTH, DB_SLIDES;

// --- App State ---
const state = {
  activePage: 'dashboard',
  bookings: [],
  settings: {},
  slides: [],
  services: [],
  queueFilter: 'today',
  reportPeriod: 'daily',
  txFilter: { from: '', to: '' }
};

// --- Utils ---
function padZero(num) { return num.toString().padStart(2, '0'); }
function formatDate(isoDate) { return new Date(isoDate).toISOString().slice(0, 10); }
function formatCurrency(amount) { return 'Rp ' + Number(amount).toLocaleString('id-ID'); }

// --- Auth Check ---
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const dbs = await initDB();
    DB_BOOKINGS = dbs.bookings;
    DB_SETTINGS = dbs.settings;
    DB_AUTH = dbs.auth;
    DB_SLIDES = dbs.slides;

    if (!DB_AUTH.isLoggedIn()) {
      window.location.href = 'login.html';
      return;
    }
    
    // User info
    const currentUser = DB_AUTH.getCurrentUser() || {};
    document.getElementById('userName').textContent = currentUser.fullname || currentUser.username || 'Admin';
    if(currentUser.fullname || currentUser.username) {
      document.getElementById('userAvatar').textContent = (currentUser.fullname || currentUser.username).charAt(0).toUpperCase();
    }
    
    document.getElementById('logoutBtn').addEventListener('click', () => {
      DB_AUTH.logout();
      window.location.href = 'login.html';
    });

    initAdminApp();
  } catch (error) {
    console.error('Error checking auth:', error);
    window.location.href = 'login.html';
  }
});

// --- State removed from here ---

// --- Initialization ---
async function initAdminApp() {
  await loadData();
  setupEventListeners();
  updateUI();
  
  // Start clock
  setInterval(updateClock, 1000);
  updateClock();

  // Hide loader, show layout
  document.getElementById('pageLoader').style.display = 'none';
  document.getElementById('adminLayout').style.display = 'flex';
}

async function loadData() {
  state.bookings = await DB_BOOKINGS.getAll();
  state.settings = await DB_SETTINGS.getAll();
  state.slides = await DB_SLIDES.getAll();
  const svcRaw = state.settings.services;
  state.services = typeof svcRaw === 'string' ? JSON.parse(svcRaw) : (svcRaw || []);
  
  if (state.settings.siteName) {
    document.getElementById('sidebarSiteName').textContent = state.settings.siteName;
    document.title = `Dashboard — ${state.settings.siteName}`;
  }
}

// --- Navigation ---
function switchPage(pageId) {
  state.activePage = pageId;
  
  // Update sidebar active state
  document.querySelectorAll('.sidebar-nav-item').forEach(btn => {
    if (btn.dataset.page === pageId) btn.classList.add('active');
    else btn.classList.remove('active');
  });

  // Update page visibility
  document.querySelectorAll('.page-section').forEach(page => {
    if (page.id === `page-${pageId}`) page.classList.add('active');
    else page.classList.remove('active');
  });

  // Update Topbar Title
  const titles = {
    'dashboard': 'Dashboard',
    'queue': 'Kelola Antrian',
    'transactions': 'Riwayat Transaksi',
    'reports': 'Laporan Keuangan',
    'settings': 'Pengaturan Sistem'
  };
  document.getElementById('topbarTitle').textContent = titles[pageId] || 'Dashboard';
  
  // Sidebar close on mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('show');
  }

  updateUI();
}

// --- Render Updates ---
function updateUI() {
  updateQueueBadge();
  if (state.activePage === 'dashboard') renderDashboard();
  if (state.activePage === 'queue') renderQueue();
  if (state.activePage === 'transactions') renderTransactions();
  if (state.activePage === 'reports') renderReports();
  if (state.activePage === 'settings') renderSettings();
}

// --- Helpers ---
function updateClock() {
  const now = new Date();
  const timeStr = `${padZero(now.getHours())}:${padZero(now.getMinutes())}:${padZero(now.getSeconds())}`;
  document.getElementById('topbarTime').textContent = timeStr;
  
  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  document.getElementById('topbarDate').textContent = now.toLocaleDateString('id-ID', options);
}

function updateQueueBadge() {
  const today = formatDate(new Date());
  const todayWaiting = state.bookings.filter(b => b.date === today && b.status === 'waiting').length;
  const badge = document.getElementById('queueBadge');
  badge.textContent = todayWaiting;
  badge.style.display = todayWaiting > 0 ? 'flex' : 'none';
}

function getStatusBadge(status) {
  const map = {
    'waiting': '<span class="badge warning">Menunggu</span>',
    'processing': '<span class="badge info">Dikerjakan</span>',
    'done': '<span class="badge success">Selesai</span>',
    'cancelled': '<span class="badge danger">Batal</span>'
  };
  return map[status] || status;
}

function getStatusActionButtons(booking) {
  if (booking.status === 'waiting') {
    return `
      <button class="btn btn-sm btn-primary action-btn" data-id="${booking.id}" data-action="processing">Kerjakan</button>
      <button class="btn btn-sm btn-secondary action-btn" data-id="${booking.id}" data-action="cancel">Batal</button>
    `;
  }
  if (booking.status === 'processing') {
    return `
      <button class="btn btn-sm btn-success action-btn" data-id="${booking.id}" data-action="done">Selesai</button>
    `;
  }
  
  // ▼ INI ADALAH KODE YANG SAYA TAMBAHKAN ▼
  if (booking.status === 'done') {
    const waText = encodeURIComponent(`Halo ${booking.name}, cucian motor Anda dengan plat ${booking.plate} sudah selesai dan siap diambil. Terima kasih!`);
    return `
      <a href="https://wa.me/${booking.phone}?text=${waText}" target="_blank" class="btn btn-sm btn-success" style="background:#25D366;border-color:#25D366;text-decoration:none;display:inline-flex;align-items:center;gap:4px" title="Hubungi Pelanggan via WhatsApp">💬 Kirim WA</a>
    `;
  }
  return '';
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==========================================
// DASHBOARD
// ==========================================
function renderDashboard() {
  const today = formatDate(new Date());
  const todayBookings = state.bookings.filter(b => b.date === today);
  
  const total = todayBookings.length;
  const waiting = todayBookings.filter(b => b.status === 'waiting').length;
  const processing = todayBookings.filter(b => b.status === 'processing').length;
  const done = todayBookings.filter(b => b.status === 'done').length;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statWaiting').textContent = waiting;
  document.getElementById('statProcessing').textContent = processing;
  document.getElementById('statDone').textContent = done;

  // Queue Board
  const activeQueue = todayBookings.filter(b => b.status === 'waiting' || b.status === 'processing');
  activeQueue.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); // Sort by time

  const board = document.getElementById('dashQueueBoard');
  board.innerHTML = '';
  
  if (activeQueue.length === 0) {
    board.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-muted);width:100%">Tidak ada antrian aktif.</div>';
  } else {
    activeQueue.forEach(b => {
      const card = document.createElement('div');
      card.className = 'queue-card';
      const timeStr = new Date(b.createdAt).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'});
      card.innerHTML = `
        <div class="q-header">
          <div class="q-number">${b.queueNumber}</div>
          ${getStatusBadge(b.status)}
        </div>
        <div class="q-body">
          <div style="font-weight:600;margin-bottom:4px">${b.name}</div>
          <div style="font-size:0.85rem;color:var(--text-muted)">${b.motorType} (${b.plate})</div>
          <div style="font-size:0.85rem;color:var(--text-muted);margin-top:4px">Layanan: ${b.serviceName}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">Waktu: ${timeStr}</div>
        </div>
        <div class="q-footer" style="margin-top:12px;display:flex;gap:8px">
          ${getStatusActionButtons(b)}
        </div>
      `;
      board.appendChild(card);
    });
  }

  // Recent Tx
  const tbody = document.getElementById('dashTxBody');
  tbody.innerHTML = '';
  
  const recentTx = [...todayBookings].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)).slice(0, 5);
  
  if (recentTx.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text-muted)">Belum ada transaksi hari ini.</td></tr>';
  } else {
    recentTx.forEach(tx => {
      const timeStr = new Date(tx.createdAt).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'});
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span style="font-weight:700;color:var(--primary)">${tx.queueNumber}</span></td>
        <td>${tx.name}</td>
        <td>${tx.motorType} (${tx.plate})</td>
        <td>${tx.serviceName}</td>
        <td>${getStatusBadge(tx.status)}</td>
        <td>${timeStr}</td>
      `;
      tbody.appendChild(tr);
    });
  }
}

// ==========================================
// QUEUE
// ==========================================
let queueCurrentPage = 1;
const queueItemsPerPage = 10;

function renderQueue() {
  const today = formatDate(new Date());
  const searchQ = document.getElementById('queueSearch').value.toLowerCase();
  const statusQ = document.getElementById('qStatusFilter').value;

  let filtered = state.bookings;
  
  // Filter Date
  if (state.queueFilter === 'today') {
    filtered = filtered.filter(b => b.date === today);
  }
  
  // Filter Status
  if (statusQ) {
    filtered = filtered.filter(b => b.status === statusQ);
  }
  
  // Search
  if (searchQ) {
    filtered = filtered.filter(b => 
      b.name.toLowerCase().includes(searchQ) || 
      b.plate.toLowerCase().includes(searchQ) ||
      b.queueNumber.toLowerCase().includes(searchQ)
    );
  }
  
  // Sort descending by date/time
  filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Pagination
  const totalItems = filtered.length;
  const totalPages = Math.ceil(totalItems / queueItemsPerPage) || 1;
  if (queueCurrentPage > totalPages) queueCurrentPage = totalPages;
  
  const start = (queueCurrentPage - 1) * queueItemsPerPage;
  const end = start + queueItemsPerPage;
  const paged = filtered.slice(start, end);

  // Render Kanban Board for today only (if active filter is today)
  const board = document.getElementById('queueBoard');
  if (state.queueFilter === 'today' && !searchQ && !statusQ) {
    board.style.display = 'grid';
    board.innerHTML = '';
    const waiting = filtered.filter(b => b.status === 'waiting').reverse();
    const processing = filtered.filter(b => b.status === 'processing').reverse();
    
    // Waiting Column
    const colW = document.createElement('div');
    colW.innerHTML = `<h4 style="margin-bottom:12px;color:var(--warning)">Menunggu (${waiting.length})</h4>`;
    waiting.forEach(b => colW.appendChild(createQueueCard(b)));
    board.appendChild(colW);
    
    // Processing Column
    const colP = document.createElement('div');
    colP.innerHTML = `<h4 style="margin-bottom:12px;color:var(--info)">Dikerjakan (${processing.length})</h4>`;
    processing.forEach(b => colP.appendChild(createQueueCard(b)));
    board.appendChild(colP);
  } else {
    board.style.display = 'none';
  }

  // Render Table
  const tbody = document.getElementById('queueTableBody');
  tbody.innerHTML = '';
  
  if (paged.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:2rem;color:var(--text-muted)">Tidak ada data ditemukan.</td></tr>';
  } else {
    paged.forEach(b => {
      const dt = new Date(b.createdAt);
      const timeStr = `${dt.toLocaleDateString('id-ID')} ${dt.toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'})}`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span style="font-weight:700;color:var(--primary)">${b.queueNumber}</span></td>
        <td>${b.name}</td>
        <td>${b.phone}</td>
        <td><span style="font-family:monospace;background:var(--bg-3);padding:2px 6px;border-radius:4px">${b.plate}</span></td>
        <td>${b.motorType}</td>
        <td>${b.serviceName}</td>
        <td>${getStatusBadge(b.status)}</td>
        <td>${timeStr}</td>
        <td>
          <div style="display:flex;gap:4px">
            ${getStatusActionButtons(b)}
            <button class="btn btn-sm btn-danger action-btn" data-id="${b.id}" data-action="delete" title="Hapus">🗑️</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Render Pagination
  document.getElementById('queuePaginInfo').textContent = `Menampilkan ${start + 1}-${Math.min(end, totalItems)} dari ${totalItems} data`;
  renderPagination('queuePagin', totalPages, queueCurrentPage, (p) => {
    queueCurrentPage = p;
    renderQueue();
  });
}

function createQueueCard(b) {
  const card = document.createElement('div');
  card.className = 'queue-card';
  card.style.marginBottom = '12px';
  const timeStr = new Date(b.createdAt).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'});
  card.innerHTML = `
    <div class="q-header">
      <div class="q-number">${b.queueNumber}</div>
      ${getStatusBadge(b.status)}
    </div>
    <div class="q-body">
      <div style="font-weight:600;margin-bottom:4px">${b.name}</div>
      <div style="font-size:0.85rem;color:var(--text-muted)">${b.motorType} (${b.plate})</div>
      <div style="font-size:0.85rem;color:var(--text-muted);margin-top:4px">Layanan: ${b.serviceName}</div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">Waktu: ${timeStr}</div>
    </div>
    <div class="q-footer" style="margin-top:12px;display:flex;gap:8px">
      ${getStatusActionButtons(b)}
    </div>
  `;
  return card;
}

// ==========================================
// TRANSACTIONS
// ==========================================
let txCurrentPage = 1;
const txItemsPerPage = 15;

function renderTransactions() {
  let txs = state.bookings.filter(b => b.status === 'done' || b.status === 'cancelled');
  
  const from = state.txFilter.from;
  const to = state.txFilter.to;
  
  if (from) {
    txs = txs.filter(b => b.date >= from);
  }
  if (to) {
    txs = txs.filter(b => b.date <= to);
  }
  
  txs.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

  const totalItems = txs.length;
  const totalPages = Math.ceil(totalItems / txItemsPerPage) || 1;
  if (txCurrentPage > totalPages) txCurrentPage = totalPages;
  
  const start = (txCurrentPage - 1) * txItemsPerPage;
  const end = start + txItemsPerPage;
  const paged = txs.slice(start, end);

  const tbody = document.getElementById('txTableBody');
  tbody.innerHTML = '';
  
  if (paged.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:2rem;color:var(--text-muted)">Tidak ada data transaksi.</td></tr>';
  } else {
    paged.forEach(tx => {
      const dt = new Date(tx.createdAt);
      const timeStr = dt.toLocaleDateString('id-ID');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span style="font-weight:700;color:var(--primary)">${tx.queueNumber}</span></td>
        <td>${timeStr}</td>
        <td>${tx.name}</td>
        <td>${tx.phone}</td>
        <td>${tx.plate}</td>
        <td>${tx.motorType}</td>
        <td>${tx.serviceName}</td>
        <td>${tx.status === 'done' ? formatCurrency(tx.price) : '-'}</td>
        <td>${getStatusBadge(tx.status)}</td>
        <td>
          <button class="btn btn-sm btn-danger action-btn" data-id="${tx.id}" data-action="delete" title="Hapus">🗑️</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  document.getElementById('txPaginInfo').textContent = `Menampilkan ${start + 1}-${Math.min(end, totalItems)} dari ${totalItems} data`;
  renderPagination('txPagin', totalPages, txCurrentPage, (p) => {
    txCurrentPage = p;
    renderTransactions();
  });
}

// ==========================================
// REPORTS
// ==========================================
function renderReports() {
  // Just UI prep if needed. Actual render on Generate button click.
  const fromInput = document.getElementById('reportDateFrom');
  const toInput = document.getElementById('reportDateTo');
  
  if (state.reportPeriod === 'custom') {
    fromInput.style.display = 'block';
    toInput.style.display = 'block';
  } else {
    fromInput.style.display = 'none';
    toInput.style.display = 'none';
  }
}

function generateReportData() {
  const period = state.reportPeriod;
  let fromDate, toDate;
  const now = new Date();
  
  if (period === 'daily') {
    fromDate = formatDate(now);
    toDate = formatDate(now);
  } else if (period === 'weekly') {
    const lastWeek = new Date(now);
    lastWeek.setDate(now.getDate() - 7);
    fromDate = formatDate(lastWeek);
    toDate = formatDate(now);
  } else if (period === 'monthly') {
    const lastMonth = new Date(now);
    lastMonth.setMonth(now.getMonth() - 1);
    fromDate = formatDate(lastMonth);
    toDate = formatDate(now);
  } else if (period === 'custom') {
    fromDate = document.getElementById('reportDateFrom').value;
    toDate = document.getElementById('reportDateTo').value;
    if (!fromDate || !toDate) {
      showToast('Pilih rentang tanggal!', 'danger');
      return null;
    }
  }

  const reportData = state.bookings.filter(b => b.date >= fromDate && b.date <= toDate);
  const doneData = reportData.filter(b => b.status === 'done');
  
  const totalRevenue = doneData.reduce((sum, b) => sum + (b.price || 0), 0);
  
  // Render Summary
  document.getElementById('rTotal').textContent = reportData.length;
  document.getElementById('rDone').textContent = doneData.length;
  document.getElementById('rRevenue').textContent = formatCurrency(totalRevenue);
  
  // Render Table
  const tbody = document.getElementById('reportTableBody');
  tbody.innerHTML = '';
  
  if (reportData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text-muted)">Tidak ada data pada periode ini.</td></tr>';
  } else {
    // Sort asc by date
    reportData.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    reportData.forEach(tx => {
      const dt = new Date(tx.createdAt);
      const timeStr = dt.toLocaleDateString('id-ID');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span style="font-weight:700;color:var(--primary)">${tx.queueNumber}</span></td>
        <td>${timeStr}</td>
        <td>${tx.name}</td>
        <td>${tx.motorType}</td>
        <td>${tx.serviceName}</td>
        <td>${tx.status === 'done' ? formatCurrency(tx.price) : '-'}</td>
        <td>${getStatusBadge(tx.status)}</td>
      `;
      tbody.appendChild(tr);
    });
  }
  
  return { fromDate, toDate, reportData, doneData, totalRevenue };
}

// ==========================================
// SETTINGS
// ==========================================
function renderSettings() {
  // General
  document.getElementById('setsiteName').value = state.settings.siteName || '';
  document.getElementById('setWhatsapp').value = state.settings.whatsapp || '';
  document.getElementById('setTagline').value = state.settings.tagline || '';
  document.getElementById('setAddress').value = state.settings.address || '';
  
  if (state.settings.logoData) {
    const preview = document.getElementById('logoPreview');
    const ph = document.getElementById('logoPlaceholder');
    preview.src = state.settings.logoData;
    preview.classList.remove('hidden');
    ph.classList.add('hidden');
    document.getElementById('removeLogoBtn').style.display = 'block';
  }

  // Slides
  renderSlidesList();

  // Video
  document.getElementById('setVideoUrl').value = state.settings.videoUrl || '';
  renderVideoPreview(state.settings.videoUrl);

  // Services
  renderServicesList();
  
  // Users
  renderUsersList();
}

function renderSlidesList() {
  const container = document.getElementById('slidesList');
  container.innerHTML = '';
  if (state.slides.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-muted)">Belum ada slide.</div>';
    return;
  }
  
  state.slides.forEach(s => {
    const div = document.createElement('div');
    div.className = 'slide-item';
    div.style.display = 'flex';
    div.style.gap = '16px';
    div.style.padding = '12px';
    div.style.background = 'var(--bg-2)';
    div.style.borderRadius = 'var(--r)';
    div.style.marginBottom = '12px';
    div.style.alignItems = 'center';
    
    div.innerHTML = `
      <img src="${s.image}" style="width:120px;height:80px;object-fit:cover;border-radius:4px" alt="Slide" />
      <div style="flex:1">
        <div style="font-weight:600;font-size:1.1rem;margin-bottom:4px">${s.title}</div>
        <div style="font-size:0.9rem;color:var(--text-muted)">${s.description || '-'}</div>
      </div>
      <div>
        <button class="btn btn-sm btn-danger action-btn" data-slideid="${s.id}" data-action="delslide">🗑 Hapus</button>
      </div>
    `;
    container.appendChild(div);
  });
}

function renderVideoPreview(url) {
  const container = document.getElementById('videoPreview');
  if (!url) {
    container.innerHTML = '<div style="text-align:center"><div style="font-size:3rem">🎬</div><p style="font-size:0.88rem;margin-top:8px">Preview akan muncul di sini</p></div>';
    return;
  }
  
  // Extract Video ID
  let videoId = '';
  try {
    if (url.includes('youtu.be/')) {
      videoId = url.split('youtu.be/')[1].split('?')[0];
    } else if (url.includes('youtube.com/watch')) {
      videoId = new URL(url).searchParams.get('v');
    }
  } catch (e) { console.error('Invalid Video URL'); }
  
  if (videoId) {
    container.innerHTML = `<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${videoId}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  } else {
    container.innerHTML = '<div style="text-align:center;color:var(--danger)">Format URL YouTube tidak valid.</div>';
  }
}

function renderServicesList() {
  const tbody = document.getElementById('servicesTableBody');
  tbody.innerHTML = '';
  
  if (state.services.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:1rem">Belum ada layanan.</td></tr>';
    return;
  }
  
  state.services.forEach((s, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${s.name}</td>
      <td>${formatCurrency(s.price)}</td>
      <td>
        <button class="btn btn-sm btn-danger action-btn" data-idx="${idx}" data-action="delservice">🗑 Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function renderUsersList() {
  const users = await DB_AUTH.getAllUsers();
  const container = document.getElementById('usersList');
  container.innerHTML = '';
  
  users.forEach(u => {
    const div = document.createElement('div');
    div.style.display = 'flex';
    div.style.justifyContent = 'space-between';
    div.style.alignItems = 'center';
    div.style.padding = '12px 16px';
    div.style.background = 'var(--bg-2)';
    div.style.borderRadius = 'var(--r)';
    div.style.marginBottom = '8px';
    
    div.innerHTML = `
      <div>
        <div style="font-weight:600">${u.fullname || u.username}</div>
        <div style="font-size:0.85rem;color:var(--text-muted)">@${u.username}</div>
      </div>
      <button class="btn btn-sm btn-danger action-btn" data-username="${u.username}" data-action="deluser" ${u.username === 'admin' ? 'disabled' : ''}>🗑 Hapus</button>
    `;
    container.appendChild(div);
  });
}

// ==========================================
// UTILS & EVENTS
// ==========================================
function renderPagination(containerId, totalPages, current, onPageClick) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  if (totalPages <= 1) return;
  
  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement('button');
    btn.className = `btn btn-sm ${i === current ? 'btn-primary' : 'btn-secondary'}`;
    btn.textContent = i;
    btn.addEventListener('click', () => onPageClick(i));
    container.appendChild(btn);
  }
}

function handleStatusUpdate(id, newStatus) {
  openConfirmModal(`Ubah status antrian menjadi <b>${newStatus.toUpperCase()}</b>?`, async () => {
    try {
      await DB_BOOKINGS.updateStatus(id, newStatus);
      showToast('Status berhasil diubah!');
      await loadData();
      updateUI();
    } catch (e) {
      showToast('Gagal mengubah status', 'danger');
    }
  });
}

function handleDeleteBooking(id) {
  openConfirmModal('Yakin ingin menghapus riwayat antrian ini?', async () => {
    try {
      await DB_BOOKINGS.delete(id);
      showToast('Antrian berhasil dihapus');
      await loadData();
      updateUI();
    } catch (e) {
      showToast('Gagal menghapus antrian', 'danger');
    }
  });
}

// Modals Setup
function setupEventListeners() {
  setupSettingsForms();
  setupBookingModal();
  setupSlideModal();
  setupServiceModal();
  setupUserModal();

  // Sidebar Toggle
  document.getElementById('hamburger').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarOverlay').classList.add('show');
  });
  
  const closeSidebar = () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('show');
  };
  document.getElementById('sidebarClose').addEventListener('click', closeSidebar);
  document.getElementById('sidebarOverlay').addEventListener('click', closeSidebar);

  // Navigation
  document.querySelectorAll('.sidebar-nav-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      switchPage(e.currentTarget.dataset.page);
    });
  });
  document.getElementById('seeAllTxBtn').addEventListener('click', () => switchPage('transactions'));

  // Action Buttons Delegation (Status, Delete)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.action-btn');
    if (!btn) return;
    
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    
    if (action === 'processing' || action === 'done' || action === 'cancel') {
      handleStatusUpdate(Number(id), action === 'cancel' ? 'cancelled' : action);
    } else if (action === 'delete') {
      handleDeleteBooking(Number(id));
    } else if (action === 'delslide') {
      const slideId = btn.dataset.slideid;
      openConfirmModal('Hapus slide ini?', async () => {
        await DB_SLIDES.delete(Number(slideId));
        await loadData();
        updateUI();
        showToast('Slide dihapus');
      });
    } else if (action === 'delservice') {
      const idx = Number(btn.dataset.idx);
      openConfirmModal('Hapus layanan ini?', async () => {
        state.services.splice(idx, 1);
        await DB_SETTINGS.setMany({ services: JSON.stringify(state.services) });
        await loadData();
        updateUI();
        showToast('Layanan dihapus');
      });
    } else if (action === 'deluser') {
      const username = btn.dataset.username;
      openConfirmModal(`Hapus user @${username}?`, async () => {
        await DB_AUTH.deleteUser(username);
        await loadData();
        updateUI();
        showToast('User dihapus');
      });
    }
  });

  // Dashboard Actions
  document.getElementById('dashRefreshBtn').addEventListener('click', async () => {
    await loadData();
    updateUI();
    showToast('Data diperbarui');
  });
  document.getElementById('dashAddBookingBtn').addEventListener('click', () => { if (window.openBookingModal) window.openBookingModal(); });
  
  // Queue Actions
  document.getElementById('addBookingBtn').addEventListener('click', () => { if (window.openBookingModal) window.openBookingModal(); });
  document.querySelectorAll('#page-queue .filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('#page-queue .filter-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      state.queueFilter = e.target.dataset.qfilter;
      queueCurrentPage = 1;
      renderQueue();
    });
  });
  document.getElementById('queueSearch').addEventListener('input', () => { queueCurrentPage = 1; renderQueue(); });
  document.getElementById('qStatusFilter').addEventListener('change', () => { queueCurrentPage = 1; renderQueue(); });

  // Tx Actions
  document.getElementById('txFilterBtn').addEventListener('click', () => {
    state.txFilter.from = document.getElementById('txDateFrom').value;
    state.txFilter.to = document.getElementById('txDateTo').value;
    txCurrentPage = 1;
    renderTransactions();
  });

  // Reports Actions
  document.querySelectorAll('#page-reports .filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('#page-reports .filter-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      state.reportPeriod = e.target.dataset.rperiod;
      renderReports();
    });
  });
  document.getElementById('generateReportBtn').addEventListener('click', () => {
    const data = generateReportData();
    if(data) showToast('Laporan di-generate');
  });
  document.getElementById('printReportBtn').addEventListener('click', () => {
    window.print(); // Simple browser print implementation
  });

  // Settings Tabs
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
      e.target.classList.add('active');
      document.getElementById(`stab-${e.target.dataset.stab}`).classList.add('active');
    });
  });
}

function setupSettingsForms() {
  // Logo Upload
  const logoArea = document.getElementById('logoUploadArea');
  const logoInput = document.getElementById('logoInput');
  const preview = document.getElementById('logoPreview');
  const placeholder = document.getElementById('logoPlaceholder');
  const removeBtn = document.getElementById('removeLogoBtn');

  logoArea.addEventListener('click', () => logoInput.click());
  logoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const base64 = ev.target.result;
        preview.src = base64;
        preview.classList.remove('hidden');
        placeholder.classList.add('hidden');
        removeBtn.style.display = 'block';
        state.settings.logoData = base64;
      };
      reader.readAsDataURL(file);
    }
  });

  removeBtn.addEventListener('click', () => {
    state.settings.logoData = '';
    preview.src = '';
    preview.classList.add('hidden');
    placeholder.classList.remove('hidden');
    removeBtn.style.display = 'none';
    logoInput.value = '';
  });

  document.getElementById('saveGeneralSettings').addEventListener('click', async () => {
    const s = {
      siteName: document.getElementById('setsiteName').value,
      whatsapp: document.getElementById('setWhatsapp').value,
      tagline: document.getElementById('setTagline').value,
      address: document.getElementById('setAddress').value,
      logoData: state.settings.logoData || ''
    };
    await DB_SETTINGS.setMany(s);
    showToast('Pengaturan umum disimpan');
    await loadData();
    updateUI();
  });

  document.getElementById('saveVideoBtn').addEventListener('click', async () => {
    const url = document.getElementById('setVideoUrl').value;
    await DB_SETTINGS.setMany({ videoUrl: url });
    showToast('Video URL disimpan');
    await loadData();
    updateUI();
  });

  // Danger Zone
  document.getElementById('clearBookingsBtn').addEventListener('click', () => {
    openConfirmModal('PERINGATAN: Menghapus semua antrian. Tidak bisa dikembalikan!', async () => {
      // In real app, you might want a specific DB method, but for now loop and delete or recreate store
      // Since it's IndexedDB, clearing the object store is faster. For simplicity here:
      showToast('Fitur ini perlu implementasi DB.clear() (Simulasi)', 'warning');
    });
  });
  
  document.getElementById('resetSettingsBtn').addEventListener('click', () => {
    openConfirmModal('Reset semua pengaturan ke awal?', async () => {
      await DB_SETTINGS.setMany({
        siteName: 'MotoWash Pro',
        whatsapp: '',
        tagline: '',
        address: '',
        logoData: '',
        videoUrl: '',
        services: [
          { name: 'Cuci Biasa (Bebek/Matic)', price: 15000 },
          { name: 'Cuci Biasa (Sport)', price: 20000 },
          { name: 'Cuci Salju (Matic)', price: 20000 },
          { name: 'Cuci Salju (Sport)', price: 25000 }
        ]
      });
      showToast('Pengaturan direset');
      await loadData();
      updateUI();
    });
  });
}

function setupBookingModal() {
  const modal = document.getElementById('bookingModal');
  const serviceSelect = document.getElementById('mService');
  
  window.openBookingModal = () => {
    // Populate Services
    serviceSelect.innerHTML = '<option value="">-- Pilih Layanan --</option>';
    state.services.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.name;
      opt.dataset.price = s.price;
      opt.textContent = `${s.name} - ${formatCurrency(s.price)}`;
      serviceSelect.appendChild(opt);
    });

    document.getElementById('mName').value = '';
    document.getElementById('mPhone').value = '';
    document.getElementById('mPlate').value = '';
    document.getElementById('mMotorType').innerHTML = '<option value="Matic">Matic</option><option value="Bebek">Bebek</option><option value="Sport">Sport</option><option value="Moge">Moge</option>';
    document.getElementById('mNotes').value = '';
    
    modal.classList.add('show');
  };

  const closeModal = () => modal.classList.remove('show');
  document.getElementById('bookingModalClose').addEventListener('click', closeModal);
  document.getElementById('bookingModalCancelBtn').addEventListener('click', closeModal);

  document.getElementById('bookingModalSaveBtn').addEventListener('click', async () => {
    const name = document.getElementById('mName').value;
    const phone = document.getElementById('mPhone').value;
    const plate = document.getElementById('mPlate').value.toUpperCase();
    const motorType = document.getElementById('mMotorType').value;
    const serviceName = serviceSelect.value;
    const notes = document.getElementById('mNotes').value;

    if (!name || !phone || !plate || !serviceName) {
      showToast('Mohon lengkapi form!', 'danger');
      return;
    }

    const price = Number(serviceSelect.options[serviceSelect.selectedIndex].dataset.price);

    const bookingData = {
      name, phone, plate, motorType, serviceName, price, notes,
      status: 'waiting'
    };

    try {
      await DB_BOOKINGS.create(bookingData);
      showToast('Antrian berhasil ditambahkan!');
      closeModal();
      await loadData();
      updateUI();
    } catch (e) {
      showToast('Gagal menambah antrian', 'danger');
    }
  });
}

function setupSlideModal() {
  const modal = document.getElementById('slideModal');
  let currentBase64 = '';
  
  document.getElementById('addSlideBtn').addEventListener('click', () => {
    document.getElementById('sTitle').value = '';
    document.getElementById('sDesc').value = '';
    document.getElementById('slideImgInput').value = '';
    currentBase64 = '';
    document.getElementById('slideImgPreview').classList.add('hidden');
    document.getElementById('slideImgPlaceholder').classList.remove('hidden');
    modal.classList.add('show');
  });

  const closeModal = () => modal.classList.remove('show');
  document.getElementById('slideModalClose').addEventListener('click', closeModal);
  document.getElementById('slideModalCancelBtn').addEventListener('click', closeModal);

  const imgArea = document.getElementById('slideImgArea');
  const imgInput = document.getElementById('slideImgInput');
  imgArea.addEventListener('click', () => imgInput.click());
  imgInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if(file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        currentBase64 = ev.target.result;
        document.getElementById('slideImgPreview').src = currentBase64;
        document.getElementById('slideImgPreview').classList.remove('hidden');
        document.getElementById('slideImgPlaceholder').classList.add('hidden');
      };
      reader.readAsDataURL(file);
    }
  });

  document.getElementById('slideModalSaveBtn').addEventListener('click', async () => {
    const title = document.getElementById('sTitle').value;
    const desc = document.getElementById('sDesc').value;
    
    if(!title || !currentBase64) {
      showToast('Judul dan Gambar wajib diisi!', 'danger');
      return;
    }
    
    await DB_SLIDES.add({ title, description: desc, image: currentBase64 });
    showToast('Slide ditambahkan');
    closeModal();
    await loadData();
    updateUI();
  });
}

function setupServiceModal() {
  const modal = document.getElementById('serviceModal');
  document.getElementById('addServiceBtn').addEventListener('click', () => {
    document.getElementById('svName').value = '';
    document.getElementById('svPrice').value = '';
    modal.classList.add('show');
  });

  const closeModal = () => modal.classList.remove('show');
  document.getElementById('serviceModalClose').addEventListener('click', closeModal);
  document.getElementById('serviceModalCancelBtn').addEventListener('click', closeModal);

  document.getElementById('serviceModalSaveBtn').addEventListener('click', async () => {
    const name = document.getElementById('svName').value;
    const price = Number(document.getElementById('svPrice').value);
    
    if(!name || price <= 0) {
      showToast('Isi nama dan harga layanan!', 'danger');
      return;
    }
    
    state.services.push({ name, price });
    await DB_SETTINGS.setMany({ services: JSON.stringify(state.services) });
    showToast('Layanan ditambahkan');
    closeModal();
    await loadData();
    updateUI();
  });
}

function setupUserModal() {
  const modal = document.getElementById('userModal');
  document.getElementById('addUserBtn').addEventListener('click', () => {
    document.getElementById('uFullname').value = '';
    document.getElementById('uUsername').value = '';
    document.getElementById('uPassword').value = '';
    modal.classList.add('show');
  });
  
  const closeModal = () => modal.classList.remove('show');
  document.getElementById('userModalClose').addEventListener('click', closeModal);
  document.getElementById('userModalCancelBtn').addEventListener('click', closeModal);
  
  document.getElementById('userModalSaveBtn').addEventListener('click', async () => {
    const fullname = document.getElementById('uFullname').value;
    const username = document.getElementById('uUsername').value;
    const password = document.getElementById('uPassword').value;
    
    if(!username || password.length < 6) {
      showToast('Username dan Password min. 6 karakter wajib diisi!', 'danger');
      return;
    }
    
    try {
      await DB_AUTH.register(username, password, fullname);
      showToast('User ditambahkan');
      closeModal();
      renderUsersList();
    } catch (e) {
      showToast(e.message, 'danger');
    }
  });
}

// Global Confirm Modal
let confirmCallback = null;
function openConfirmModal(message, callback) {
  document.getElementById('confirmMsg').innerHTML = message;
  confirmCallback = callback;
  document.getElementById('confirmModal').classList.add('show');
}
const closeConfirm = () => {
  document.getElementById('confirmModal').classList.remove('show');
  confirmCallback = null;
};
document.getElementById('confirmModalClose').addEventListener('click', closeConfirm);
document.getElementById('confirmCancelBtn').addEventListener('click', closeConfirm);
document.getElementById('confirmOkBtn').addEventListener('click', () => {
  if (confirmCallback) confirmCallback();
  closeConfirm();
});
