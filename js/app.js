/**
 * app.js — Landing Page & Booking Logic
 */
import { initDB } from './db.js';
import { generateTicketImage } from './queue-ticket.js';

// ── Helpers ────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
let DB = null;
let SETTINGS = {};
let SERVICES = [];
let selectedService = null;

function showLoader(v) { $('pageLoader').style.display = v ? 'flex' : 'none'; }

function showToast(msg, type = 'info') {
  const c = $('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.animation = 'slideOutRight .3s ease forwards'; setTimeout(() => t.remove(), 300); }, 3500);
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Apply Settings to DOM ──────────────────────────────────────────
async function applySettings() {
  const s = SETTINGS;
  const siteName = s.siteName || 'MotoWash Pro';
  const wa = s.whatsapp || '';
  const logo = s.logo || '';

  document.title = `${siteName} — Antrian Cuci Motor`;
  $('navSiteName').textContent = siteName;
  $('footerBrand').textContent = `🏍️ ${siteName}`;
  $('footerAddress').textContent = s.siteAddress || '';

  if (logo) {
    $('navLogoWrap').innerHTML = `<img src="${logo}" class="navbar-logo" alt="Logo" />`;
  }

  // Hero text
  const tagline = s.siteTagline || 'Cuci Motor Cepat & Tanpa Antri Panjang';
  const parts = tagline.split('&');
  if (parts.length > 1) {
    $('heroTitle').innerHTML = `${parts[0].trim()} <span>&${parts[1].trim()}</span>`;
  }

  // WhatsApp
  if (wa) {
    const waLink = `https://wa.me/${wa}`;
    $('footerWA').href = waLink;
  }

  // Video
  const videoUrl = s.videoUrl || '';
  if (videoUrl) {
    $('videoSection').style.display = 'block';
    $('videoWrap').innerHTML = buildVideoEmbed(videoUrl);
  }
}

function buildVideoEmbed(url) {
  let videoId = null;

  // YouTube detection
  const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  if (ytMatch) videoId = ytMatch[1];

  if (videoId) {
    return `<iframe src="https://www.youtube.com/embed/${videoId}?rel=0&showinfo=0" allowfullscreen allow="autoplay; encrypted-media"></iframe>`;
  }

  // Raw video file
  return `<video controls src="${url}" style="width:100%;height:100%"></video>`;
}

// ── Queue Status ───────────────────────────────────────────────────
async function loadQueueStatus() {
  const bookings = await DB.bookings.getToday();
  const processing = bookings.filter(b => b.status === 'processing');
  const waiting = bookings.filter(b => b.status === 'waiting');
  const done = bookings.filter(b => b.status === 'done');

  $('statTotal').textContent = bookings.length;
  $('statWaiting').textContent = waiting.length;
  $('statDone').textContent = done.length;

  if (processing.length > 0) {
    const curr = processing[0];
    $('currentQueue').textContent = curr.queueNumber;
    $('currentQueueName').textContent = curr.name;
  } else {
    $('currentQueue').textContent = '—';
    $('currentQueueName').textContent = 'Belum ada';
  }

  const wl = $('waitingList');
  if (waiting.length === 0) {
    wl.innerHTML = `<div style="text-align:center;padding:16px;color:var(--text-muted);font-size:0.85rem">Belum ada antrian menunggu</div>`;
  } else {
    wl.innerHTML = waiting.slice(0, 5).map(b => `
      <div class="queue-item">
        <div class="queue-item-number">${b.queueNumber}</div>
        <div class="queue-item-info">
          <div class="queue-item-name">${b.name}</div>
          <div class="queue-item-motor">${b.motorType} • ${formatTime(b.createdAt)}</div>
        </div>
      </div>
    `).join('');
  }
}

// ── Slider ────────────────────────────────────────────────────────
let sliderIndex = 0;
let sliderTimer = null;
let slides = [];

function renderSlider(slidesData) {
  slides = slidesData;
  const track = $('slidesTrack');
  const dots = $('sliderDots');

  if (!slidesData || slidesData.length === 0) {
    // Show default slide
    slides = [{ title: 'Selamat Datang!', description: 'Booking antrian cuci motor Anda sekarang.', image: '' }];
  }

  track.innerHTML = slides.map(s => `
    <div class="slide-item">
      ${s.image ? `<img src="${s.image}" alt="${s.title}" loading="lazy" />` : `<div style="background:linear-gradient(135deg,var(--bg-2),var(--bg-3));height:300px"></div>`}
      <div class="slide-overlay">
        <div class="slide-title">${s.title}</div>
        <div class="slide-desc">${s.description || ''}</div>
      </div>
    </div>
  `).join('');

  dots.innerHTML = slides.map((_, i) => `<div class="slider-dot${i === 0 ? ' active' : ''}" data-idx="${i}"></div>`).join('');

  dots.querySelectorAll('.slider-dot').forEach(d => {
    d.addEventListener('click', () => goToSlide(+d.dataset.idx));
  });

  startSlider();
}

function goToSlide(idx) {
  sliderIndex = (idx + slides.length) % slides.length;
  $('slidesTrack').style.transform = `translateX(-${sliderIndex * 100}%)`;
  document.querySelectorAll('.slider-dot').forEach((d, i) => d.classList.toggle('active', i === sliderIndex));
}

function startSlider() {
  if (sliderTimer) clearInterval(sliderTimer);
  if (slides.length > 1) sliderTimer = setInterval(() => goToSlide(sliderIndex + 1), 5000);
}

// ── Services ──────────────────────────────────────────────────────
function renderServices() {
  // Services grid (landing)
  const grid = $('servicesGrid');
  if (grid) {
    const icons = ['🛵', '🏍️', '🚲', '🏎️'];
    grid.innerHTML = SERVICES.map((s, i) => `
      <div class="service-card">
        <div class="service-card-icon">${icons[i % icons.length]}</div>
        <div class="service-card-name">${s.name}</div>
        <div class="service-card-price">Rp ${s.price.toLocaleString('id-ID')}</div>
      </div>
    `).join('');
  }

  // Motor type dropdown
  const motorSelect = $('fieldMotorType');
  if (motorSelect) {
    motorSelect.innerHTML = '<option value="">-- Pilih Jenis Motor --</option>' +
      SERVICES.map(s => `<option value="${s.name}">${s.name}</option>`).join('');

    motorSelect.addEventListener('change', () => {
      const found = SERVICES.find(s => s.name === motorSelect.value);
      if (found) {
        selectedService = found;
        $('fieldService').value = found.name;
        $('fieldPrice').value = found.price;
        renderServiceGrid();
      }
    });
  }

  // Service select grid (booking)
  renderServiceGrid();
}

function renderServiceGrid() {
  const container = $('serviceSelectGrid');
  if (!container) return;
  container.innerHTML = SERVICES.map(s => `
    <div class="service-option ${selectedService && selectedService.name === s.name ? 'selected' : ''}"
         data-sname="${s.name}" data-sprice="${s.price}">
      <div class="service-option-name">${s.name}</div>
      <div class="service-option-price">Rp ${s.price.toLocaleString('id-ID')}</div>
    </div>
  `).join('');

  container.querySelectorAll('.service-option').forEach(el => {
    el.addEventListener('click', () => {
      selectedService = { name: el.dataset.sname, price: +el.dataset.sprice };
      $('fieldService').value = selectedService.name;
      $('fieldPrice').value = selectedService.price;
      // Sync motorType dropdown
      const mt = $('fieldMotorType');
      if (mt) mt.value = selectedService.name;
      renderServiceGrid();
    });
  });
}

// ── Booking Form ──────────────────────────────────────────────────
function setupBookingForm() {
  const form = $('bookingForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = $('fieldName').value.trim();
    const phone = $('fieldPhone').value.trim();
    const plate = $('fieldPlate').value.trim().toUpperCase();
    const motorType = $('fieldMotorType').value;
    const service = $('fieldService').value;
    const price = +$('fieldPrice').value || 0;
    const notes = $('fieldNotes').value.trim();
    const btn = $('bookingSubmitBtn');

    if (!name || !phone || !plate || !motorType || !service) {
      showToast('Harap lengkapi semua field yang wajib diisi!', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = '⏳ Memproses...';

    try {
      const booking = await DB.bookings.create({ name, phone, plate, motorType, service, price, notes });
      showTicket(booking);
      form.reset();
      selectedService = null;
      renderServiceGrid();
      loadQueueStatus();
      showToast('Booking berhasil! Nomor antrian sudah siap.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan, coba lagi.', 'error');
    }

    btn.disabled = false;
    btn.textContent = '🎫 Dapatkan Nomor Antrian';
  });
}

// ── Ticket ────────────────────────────────────────────────────────
function showTicket(booking) {
  const siteName = SETTINGS.siteName || 'MotoWash Pro';
  const wa = SETTINGS.whatsapp || '';
  const logo = SETTINGS.logo || '';

  $('ticketShopName').textContent = siteName;
  if (logo) $('ticketLogo').innerHTML = `<img src="${logo}" style="width:48px;height:48px;object-fit:contain;border-radius:8px" />`;

  $('ticketNumber').textContent = booking.queueNumber;
  $('ticketDate').textContent = formatDate(booking.createdAt) + ' — ' + formatTime(booking.createdAt);

  $('ticketInfo').innerHTML = [
    ['Nama', booking.name],
    ['No. HP', booking.phone],
    ['Plat', booking.plate],
    ['Jenis Motor', booking.motorType],
    ['Layanan', `${booking.service} — Rp ${booking.price.toLocaleString('id-ID')}`],
    booking.notes ? ['Catatan', booking.notes] : null,
  ].filter(Boolean).map(([k, v]) => `
    <div class="ticket-info-row">
      <span class="ticket-info-key">${k}</span>
      <span class="ticket-info-val">${v}</span>
    </div>
  `).join('');

  // QR Code
  const qrEl = $('ticketQR');
  qrEl.innerHTML = '';
  const qrCanvas = document.createElement('canvas');
  qrEl.appendChild(qrCanvas);
  try {
    QRCode.toCanvas(qrCanvas, JSON.stringify({
      queue: booking.queueNumber, name: booking.name, plate: booking.plate,
    }), { width: 120, margin: 1, color: { dark: '#6C63FF', light: '#1a1a2e' } });
  } catch {}

  // Show modal
  $('ticketModal').classList.add('show');

  // Download
  $('downloadTicketBtn').onclick = async () => {
    try {
      const dataUrl = await generateTicketImage($('ticketCard'));
      const a = document.createElement('a');
      a.download = `tiket-${booking.queueNumber}.png`;
      a.href = dataUrl;
      a.click();
      showToast('Tiket berhasil diunduh!', 'success');
    } catch { showToast('Gagal download tiket.', 'error'); }
  };

  // Print
  $('printTicketBtn').onclick = () => {
    const w = window.open('', '', 'width=420,height=700');
    w.document.write(`<html><body style="background:#1a1a2e;display:flex;justify-content:center;padding:20px">${$('ticketCard').outerHTML}</body></html>`);
    w.document.close();
    w.print();
  };

  // WhatsApp
  if (wa) {
    const msg = encodeURIComponent(`Halo ${siteName}, saya sudah booking:\nNama: ${booking.name}\nPlat: ${booking.plate}\nNo. Antrian: *${booking.queueNumber}*`);
    $('shareWABtn').href = `https://wa.me/${wa}?text=${msg}`;
    $('shareWABtn').style.display = '';
  } else {
    $('shareWABtn').style.display = 'none';
  }

  $('ticketModalClose').onclick = () => $('ticketModal').classList.remove('show');
  $('ticketModal').onclick = (e) => { if (e.target === $('ticketModal')) $('ticketModal').classList.remove('show'); };
}

// ── Particles ─────────────────────────────────────────────────────
function createParticles() {
  const container = $('heroParticles');
  if (!container) return;
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      top: ${Math.random() * 100}%;
      animation-duration: ${4 + Math.random() * 8}s;
      animation-delay: ${Math.random() * 6}s;
      background: ${Math.random() > 0.5 ? 'var(--primary)' : 'var(--secondary)'};
      width: ${1 + Math.random() * 3}px;
      height: ${1 + Math.random() * 3}px;
    `;
    container.appendChild(p);
  }
}

// ── Slider controls ────────────────────────────────────────────────
function setupSliderControls() {
  $('sliderPrev')?.addEventListener('click', () => { goToSlide(sliderIndex - 1); startSlider(); });
  $('sliderNext')?.addEventListener('click', () => { goToSlide(sliderIndex + 1); startSlider(); });
}

// ── Auto-refresh queue ─────────────────────────────────────────────
function startAutoRefresh() {
  setInterval(loadQueueStatus, 30000); // every 30s
}

// ── QRCode library (loaded from CDN inline as global) ─────────────
function loadQRLib() {
  return new Promise(resolve => {
    if (window.QRCode) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = resolve;
    s.onerror = () => { console.error('Failed to load QR'); resolve(); };
    document.head.appendChild(s);
  });
}

// ── INIT ──────────────────────────────────────────────────────────
(async () => {
  try {
    await loadQRLib();
    const db = await initDB();
    DB = db;

    SETTINGS = await db.settings.getAll();
    const svcRaw = SETTINGS.services;
    SERVICES = typeof svcRaw === 'string' ? JSON.parse(svcRaw) : (svcRaw || []);

    await applySettings();
    await loadQueueStatus();

    const slidesData = await db.slides.getAll();
    renderSlider(slidesData);
    renderServices();
    setupBookingForm();
    setupSliderControls();
    createParticles();
    startAutoRefresh();
  } catch (err) {
    console.error('Initialization error:', err);
    showToast('Terjadi kesalahan memuat data: ' + err.message, 'error');
  } finally {
    showLoader(false);
  }

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
