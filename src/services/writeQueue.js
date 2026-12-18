// =============================================
// HABER PORTALI — Write Queue (Message Queue)
// =============================================
// JSON Server'a yazma isteklerini sıraya dizer.
// 2 saniyelik debounce ile birleştirir.
// FIFO sırayla işler, 3x retry ile hata yönetimi.
// =============================================

const API_BASE = '/api';

// ─── Queue State (Module-level singleton) ────────────────
let queue = [];
let isFlushing = false;
let flushTimer = null;
const DEBOUNCE_MS = 2000;
const MAX_RETRIES = 3;

// ─── Event System — CRUD sonrası hook'ları tetikler ──────
const listeners = new Set();

export function onQueueComplete(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function notifyListeners(table) {
  listeners.forEach(cb => {
    try { cb(table); } catch (e) { console.error('Queue listener error:', e); }
  });
}

// ─── Enqueue — İsteği kuyruğa ekle ──────────────────────
export function enqueue(operation) {
  queue.push(operation);
  scheduleFlush();
}

// ─── Debounced Flush Zamanlayıcı ─────────────────────────
function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => flush(), DEBOUNCE_MS);
}

// ─── Flush — Kuyruğu sırayla işle ───────────────────────
async function flush() {
  if (isFlushing || queue.length === 0) return;
  isFlushing = true;

  // Mevcut kuyruğu al, yeni eklemeler yeni kuyruğa gitsin
  const batch = [...queue];
  queue = [];

  const affectedTables = new Set();

  for (const op of batch) {
    let success = false;
    let lastError = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const url = `${API_BASE}${op.url}`;
        const options = {
          method: op.method,
          headers: { 'Content-Type': 'application/json' },
        };
        if (op.body !== undefined && op.body !== null) {
          options.body = JSON.stringify(op.body);
        }

        const res = await fetch(url, options);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        }

        // Başarılı — response'u dön
        let data = null;
        try { data = await res.json(); } catch { /* empty response OK */ }

        if (op.onSuccess) op.onSuccess(data);
        if (op.table) affectedTables.add(op.table);
        success = true;
        break;
      } catch (err) {
        lastError = err;
        console.warn(`⚠️ Queue retry ${attempt}/${MAX_RETRIES}: ${op.method} ${op.url}`, err.message);
        if (attempt < MAX_RETRIES) {
          await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 500)); // Exponential backoff
        }
      }
    }

    if (!success) {
      console.error(`❌ Queue failed after ${MAX_RETRIES} retries: ${op.method} ${op.url}`, lastError);
      if (op.onError) op.onError(lastError);
    }
  }

  isFlushing = false;

  // Etkilenen tabloları bildir
  affectedTables.forEach(table => notifyListeners(table));

  // Flush sırasında yeni öğeler eklendiyse tekrar flush
  if (queue.length > 0) {
    scheduleFlush();
  }
}

// ─── Acil Flush (sayfa kapanırken) ───────────────────────
export function flushNow() {
  clearTimeout(flushTimer);
  if (queue.length > 0) {
    // navigator.sendBeacon kullanarak son istekleri gönder
    const batch = [...queue];
    queue = [];
    for (const op of batch) {
      try {
        const url = `${API_BASE}${op.url}`;
        const options = {
          method: op.method,
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
        };
        if (op.body !== undefined && op.body !== null) {
          options.body = JSON.stringify(op.body);
        }
        fetch(url, options).catch(() => {});
      } catch (e) {
        console.error('Flush on unload failed:', e);
      }
    }
  }
}

// Sayfa kapanırken kuyruktaki bekleyen istekleri gönder
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushNow);
}

// ─── Queue durumu ────────────────────────────────────────
export function getQueueStatus() {
  return {
    pending: queue.length,
    isFlushing,
  };
}
