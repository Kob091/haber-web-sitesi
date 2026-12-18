// =============================================
// HABER PORTALI — Sync Engine (Hydrate Motoru)
// =============================================
// İlk açılışta JSON Server'dan verileri çekip
// Dexie.js (IndexedDB) cache'ine yazar.
// Bu sayede UI her zaman lokal cache'den okur (Offline-First).
// =============================================
import { db } from '../db.js';

const API_BASE = '/api';
let _hydrated = false;

// ─── Tablo listesi ve Dexie karşılıkları ─────────────────
const TABLES = [
  { name: 'news',         endpoint: '/news' },
  { name: 'users',        endpoint: '/users' },
  { name: 'settings',     endpoint: '/settings' },
  { name: 'logs',         endpoint: '/logs' },
  { name: 'breakingNews', endpoint: '/breakingNews' },
  { name: 'driveMedia',   endpoint: '/driveMedia' },
  { name: 'categories',   endpoint: '/categories' },
  { name: 'authors',      endpoint: '/authors' },
  { name: 'marketData',   endpoint: '/marketData' },
  { name: 'weatherData',  endpoint: '/weatherData' },
  { name: 'pharmacyData', endpoint: '/pharmacyData' },
];

// ─── Hydrate — JSON Server → Dexie ──────────────────────
export async function hydrate() {
  if (_hydrated) return;

  console.log('🔄 Hydrate başlıyor — JSON Server → Dexie cache...');

  try {
    // Tüm tabloları paralel çek
    const results = await Promise.allSettled(
      TABLES.map(async (table) => {
        const res = await fetch(`${API_BASE}${table.endpoint}`);
        if (!res.ok) throw new Error(`${table.name}: HTTP ${res.status}`);
        const data = await res.json();
        return { name: table.name, data };
      })
    );

    // Başarılı olanları Dexie'ye yaz
    await db.transaction('rw', db.tables, async () => {
      for (const result of results) {
        if (result.status === 'fulfilled') {
          const { name, data } = result.value;
          const table = db.table(name);
          await table.clear();
          if (data.length > 0) {
            await table.bulkPut(data);
          }
          console.log(`  ✅ ${name}: ${data.length} kayıt`);
        } else {
          console.warn(`  ⚠️ ${result.reason?.message || 'Bilinmeyen hata'}`);
        }
      }
    });

    _hydrated = true;
    console.log('✅ Hydrate tamamlandı — Dexie cache güncel');
  } catch (err) {
    console.error('❌ Hydrate hatası:', err);
    // Hydrate başarısız olsa bile uygulama açılsın
    // Dexie'deki eski cache varsa o kullanılır (Offline-First)
    _hydrated = true;
    console.warn('⚠️ Offline modda başlatılıyor — mevcut Dexie cache kullanılacak');
  }
}

// ─── Tek tablo senkronizasyonu ───────────────────────────
export async function syncTable(tableName) {
  try {
    const tableConfig = TABLES.find(t => t.name === tableName);
    if (!tableConfig) return;

    const res = await fetch(`${API_BASE}${tableConfig.endpoint}`);
    if (!res.ok) return;
    const data = await res.json();

    const table = db.table(tableName);
    await table.clear();
    if (data.length > 0) {
      await table.bulkPut(data);
    }
  } catch (err) {
    console.warn(`syncTable(${tableName}) hatası:`, err.message);
  }
}

// ─── Manuel senkronizasyon (admin panelinden) ────────────
export async function forceSync() {
  _hydrated = false;
  await hydrate();
}

// ─── Durum kontrolü ──────────────────────────────────────
export function isHydrated() {
  return _hydrated;
}
