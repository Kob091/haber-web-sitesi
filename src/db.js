// =============================================
// HABER PORTALI — IndexedDB Veritabanı (Dexie.js)
// Sadece şema tanımı — CRUD fonksiyonları services/api.js'e taşındı
// =============================================
import Dexie from 'dexie';

// ─── VERİTABANI TANIMI ──────────────────────────────────
export const db = new Dexie('HaberPortaliDB');

db.version(1).stores({
  news:     '++id, categoryId, slug, status, isHeadline, isBreaking, createdAt',
  users:    '++id, email, role, createdAt',
  logs:     '++id, type, createdAt',
  settings: 'key',
  breakingNews: '++id',
});

// Version 2 — Google Drive medya tablosu
db.version(2).stores({
  news:       '++id, categoryId, slug, status, isHeadline, isBreaking, createdAt',
  users:      '++id, email, role, createdAt',
  logs:       '++id, type, createdAt',
  settings:   'key',
  breakingNews: '++id',
  driveMedia: '++id, driveFileId, newsId, type, createdAt',
});

// Version 3 — Static veriler JSON Server'a taşındı (categories, authors, marketData, weatherData, pharmacyData)
db.version(3).stores({
  news:         '++id, categoryId, slug, status, isHeadline, isBreaking, createdAt',
  users:        '++id, email, role, createdAt',
  logs:         '++id, type, createdAt',
  settings:     'key',
  breakingNews: '++id',
  driveMedia:   '++id, driveFileId, newsId, type, createdAt',
  categories:   'id',
  authors:      '++id, name',
  marketData:   'id',
  weatherData:  '++id',
  pharmacyData: '++id, name, district',
});

// Version 4 — Drive URL migration: drive.google.com/thumbnail → lh3.googleusercontent.com
// Eski format tutarsız çalışıyor (rate-limit, 403), yeni format Google CDN üzerinden stabil
db.version(4).stores({
  news:         '++id, categoryId, slug, status, isHeadline, isBreaking, createdAt',
  users:        '++id, email, role, createdAt',
  logs:         '++id, type, createdAt',
  settings:     'key',
  breakingNews: '++id',
  driveMedia:   '++id, driveFileId, newsId, type, createdAt',
  categories:   'id',
  authors:      '++id, name',
  marketData:   'id',
  weatherData:  '++id',
  pharmacyData: '++id, name, district',
}).upgrade(async tx => {
  // Eski drive.google.com/thumbnail URL'lerini lh3 formatına dönüştür
  const migrateDriveUrl = (url) => {
    if (!url || typeof url !== 'string') return url;
    const match = url.match(/drive\.google\.com\/thumbnail\?id=([a-zA-Z0-9_-]+)(?:&|\u0026)sz=w(\d+)/);
    if (match) {
      return `https://lh3.googleusercontent.com/d/${match[1]}=w${match[2]}`;
    }
    return url;
  };

  // News tablosundaki image alanlarını güncelle
  await tx.table('news').toCollection().modify(news => {
    if (news.image && news.image.includes('drive.google.com/thumbnail')) {
      news.image = migrateDriveUrl(news.image);
    }
  });

  // DriveMedia tablosundaki URL alanlarını güncelle (videolar thumbnail endpoint'inde kalır)
  await tx.table('driveMedia').toCollection().modify(media => {
    if (media.type === 'video') return;
    if (media.thumbnailUrl) media.thumbnailUrl = migrateDriveUrl(media.thumbnailUrl);
    if (media.directUrl) media.directUrl = migrateDriveUrl(media.directUrl);
  });

  console.log('✅ Drive URL migration tamamlandı (v4)');
});
