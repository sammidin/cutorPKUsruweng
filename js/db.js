/**
 * db.js - IndexedDB Database Layer
 * Antrian Cuci Motor PWA
 */

const DB_NAME = 'WashQueueDB';
const DB_VERSION = 2;

class Database {
  constructor() { this.db = null; }

  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { this.db = request.result; resolve(this); };
      request.onupgradeneeded = (e) => this._upgrade(e);
    });
  }

  _upgrade(event) {
    const db = event.target.result;
    if (!db.objectStoreNames.contains('users')) {
      const s = db.createObjectStore('users', { keyPath: 'id', autoIncrement: true });
      s.createIndex('username', 'username', { unique: true });
    }
    if (!db.objectStoreNames.contains('bookings')) {
      const s = db.createObjectStore('bookings', { keyPath: 'id', autoIncrement: true });
      s.createIndex('queueNumber', 'queueNumber', { unique: true });
      s.createIndex('status', 'status');
      s.createIndex('date', 'date');
    }
    if (!db.objectStoreNames.contains('settings')) {
      db.createObjectStore('settings', { keyPath: 'key' });
    }
    if (!db.objectStoreNames.contains('slides')) {
      const s = db.createObjectStore('slides', { keyPath: 'id', autoIncrement: true });
      s.createIndex('order', 'order');
    }
  }

  _tx(store, mode = 'readonly') { return this.db.transaction(store, mode).objectStore(store); }

  add(store, data) {
    return new Promise((res, rej) => {
      const r = this._tx(store, 'readwrite').add(data);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  get(store, key) {
    return new Promise((res, rej) => {
      const r = this._tx(store).get(key);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  getAll(store) {
    return new Promise((res, rej) => {
      const r = this._tx(store).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  put(store, data) {
    return new Promise((res, rej) => {
      const r = this._tx(store, 'readwrite').put(data);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  delete(store, key) {
    return new Promise((res, rej) => {
      const r = this._tx(store, 'readwrite').delete(key);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  getByIndex(store, idx, val) {
    return new Promise((res, rej) => {
      const tx = this.db.transaction(store, 'readonly');
      const r = tx.objectStore(store).index(idx).getAll(val);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  clear(store) {
    return new Promise((res, rej) => {
      const r = this._tx(store, 'readwrite').clear();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
}

// ── Booking Service ──────────────────────────────────────────────────────────
export class BookingService {
  constructor(db) { this.db = db; }

  async generateQueueNumber() {
    const today = new Date().toISOString().slice(0, 10);
    const all = await this.db.getByIndex('bookings', 'date', today);
    const num = String(all.length + 1).padStart(3, '0');
    return `A-${num}`;
  }

  async create(data) {
    const queueNumber = await this.generateQueueNumber();
    const now = new Date();
    const booking = {
      ...data,
      queueNumber,
      status: 'waiting',
      date: now.toISOString().slice(0, 10),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      processedAt: null,
      completedAt: null,
    };
    const id = await this.db.add('bookings', booking);
    return { ...booking, id };
  }

  async getAll() { return this.db.getAll('bookings'); }

  async getToday() {
    const today = new Date().toISOString().slice(0, 10);
    return this.db.getByIndex('bookings', 'date', today);
  }

  async getByDateRange(from, to) {
    const all = await this.db.getAll('bookings');
    return all.filter(b => b.date >= from && b.date <= to);
  }

  async updateStatus(id, status) {
    const booking = await this.db.get('bookings', id);
    if (!booking) throw new Error('Booking not found');
    const now = new Date().toISOString();
    booking.status = status;
    booking.updatedAt = now;
    if (status === 'processing') booking.processedAt = now;
    if (status === 'done') booking.completedAt = now;
    await this.db.put('bookings', booking);
    return booking;
  }

  async update(booking) { return this.db.put('bookings', booking); }
  async delete(id) { return this.db.delete('bookings', id); }
  async clearAll() { return this.db.clear('bookings'); }
}

// ── Settings Service ─────────────────────────────────────────────────────────
export class SettingsService {
  constructor(db) { this.db = db; }

  async get(key, def = null) {
    const s = await this.db.get('settings', key);
    return s !== undefined ? s.value : def;
  }

  async set(key, value) { return this.db.put('settings', { key, value }); }

  async getAll() {
    const all = await this.db.getAll('settings');
    return all.reduce((acc, s) => { acc[s.key] = s.value; return acc; }, {});
  }

  async setMany(obj) {
    for (const [key, value] of Object.entries(obj)) {
      await this.set(key, value);
    }
  }
}

// ── Auth Service ─────────────────────────────────────────────────────────────
export class AuthService {
  constructor(db) { this.db = db; }

  async hash(password) {
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(password));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async register(username, password, fullname = '', role = 'admin') {
    const hashed = await this.hash(password);
    return this.db.add('users', {
      username, password: hashed, fullname, role,
      createdAt: new Date().toISOString(),
    });
  }

  async login(username, password) {
    const hashed = await this.hash(password);
    const users = await this.db.getAll('users');
    const user = users.find(u => u.username === username && u.password === hashed);
    if (!user) return null;
    const token = btoa(JSON.stringify({ id: user.id, ts: Date.now() }));
    sessionStorage.setItem('wq_token', token);
    sessionStorage.setItem('wq_user', JSON.stringify({
      id: user.id, username: user.username,
      fullname: user.fullname, role: user.role,
    }));
    return user;
  }

  logout() {
    sessionStorage.removeItem('wq_token');
    sessionStorage.removeItem('wq_user');
  }

  getCurrentUser() {
    const s = sessionStorage.getItem('wq_user');
    return s ? JSON.parse(s) : null;
  }

  isLoggedIn() { return !!sessionStorage.getItem('wq_token'); }

  async hasUsers() {
    const users = await this.db.getAll('users');
    return users.length > 0;
  }

  async getAllUsers() { return this.db.getAll('users'); }

  async deleteUser(id) { return this.db.delete('users', id); }

  async changePassword(userId, newPassword) {
    const user = await this.db.get('users', userId);
    if (!user) throw new Error('User not found');
    user.password = await this.hash(newPassword);
    await this.db.put('users', user);
  }
}

// ── Slides Service ───────────────────────────────────────────────────────────
export class SlidesService {
  constructor(db) { this.db = db; }

  async getAll() {
    const slides = await this.db.getAll('slides');
    return slides.sort((a, b) => a.order - b.order);
  }

  async add(slide) {
    const slides = await this.getAll();
    return this.db.add('slides', { ...slide, order: slides.length + 1, active: true });
  }

  async update(slide) { return this.db.put('slides', slide); }
  async delete(id) { return this.db.delete('slides', id); }
}

// ── Initialize ───────────────────────────────────────────────────────────────
const _db = new Database();

export async function initDB() {
  await _db.init();
  const bookings = new BookingService(_db);
  const settings = new SettingsService(_db);
  const auth = new AuthService(_db);
  const slides = new SlidesService(_db);

  // Seed default settings if first run
  const siteName = await settings.get('siteName');
  if (!siteName) {
    await settings.setMany({
      siteName: 'MotoWash Pro',
      siteTagline: 'Cuci Motor Cepat & Bersih',
      siteAddress: 'Jl. Contoh No. 1, Kota Anda',
      whatsapp: '6281234567890',
      videoUrl: '',
      logo: '',
      themeColor: '#6C63FF',
      services: JSON.stringify([
        { name: 'Motor Matic', price: 15000 },
        { name: 'Motor Sport', price: 20000 },
        { name: 'Motor Bebek', price: 12000 },
        { name: 'Motor Besar (> 250cc)', price: 30000 },
      ]),
    });
  }

  return { bookings, settings, auth, slides };
}
