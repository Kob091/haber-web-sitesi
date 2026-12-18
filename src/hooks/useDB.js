// =============================================
// Custom React Hooks — DB Live Queries
// =============================================
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.js';
import { getNewsTags, normalizeTag } from '../utils/tags.js';
import { categories as defaultCategories, breakingNews as defaultBreakingNews, marketData as defaultMarketData, pharmacyData as defaultPharmacyData } from '../data/lookups.js';

const CATEGORY_ORDER = new Map(defaultCategories.map((c, idx) => [c.id, idx]));

function readSessionUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ─── NEWS HOOKS ──────────────────────────────────────────

/** Tüm yayında olan haberler (sıralı) */
export function usePublishedNews() {
  return useLiveQuery(
    () => db.news.where('status').equals('published').reverse().sortBy('createdAt'),
    [], []
  );
}

/** Tüm haberler (editör/admin için) */
export function useAllNews() {
  return useLiveQuery(
    () => db.news.orderBy('createdAt').reverse().toArray(),
    [], []
  );
}

/** Kategoriye göre yayında haberler */
export function useNewsByCategory(categoryId) {
  return useLiveQuery(
    () => db.news
      .where({ categoryId, status: 'published' })
      .reverse()
      .sortBy('createdAt'),
    [categoryId], []
  );
}

/** Headline haberler */
export function useHeadlineNews() {
  return useLiveQuery(
    () => db.news
      .filter(n => n.isHeadline === true && n.status === 'published')
      .toArray(),
    [], []
  );
}

/** ID ile tek haber (taslak önizleme için) */
export function useNewsById(id) {
  return useLiveQuery(
    () => id ? db.news.get(id) : null,
    [id], null
  );
}

/** Slug ile tek haber */
export function useNewsBySlug(slug) {
  return useLiveQuery(
    () => db.news.where('slug').equals(slug).first(),
    [slug], null
  );
}

/** Son N haber (yayında) */
export function useLatestNews(count = 8) {
  return useLiveQuery(
    () => db.news
      .where('status').equals('published')
      .reverse()
      .sortBy('createdAt')
      .then(arr => arr.slice(0, count)),
    [count], []
  );
}

/** Son dakika haberleri */
export function useBreakingNews() {
  return useLiveQuery(
    async () => {
      const list = await db.breakingNews.toArray();
      return list.length > 0 ? list : defaultBreakingNews;
    },
    [], defaultBreakingNews
  );
}

/** Taslak haberler */
export function useDraftNews() {
  return useLiveQuery(
    () => db.news.where('status').equals('draft').reverse().sortBy('createdAt'),
    [], []
  );
}

/** Onay bekleyen haberler */
export function usePendingNews() {
  return useLiveQuery(
    () => db.news.where('status').equals('pending').reverse().sortBy('createdAt'),
    [], []
  );
}

/** Etikete (#hashtag) göre yayında haberler */
export function useNewsByTag(tag) {
  const target = normalizeTag(tag);
  return useLiveQuery(
    async () => {
      if (!target) return [];
      const all = await db.news.where('status').equals('published').reverse().sortBy('createdAt');
      return all.filter((n) => getNewsTags(n).includes(target));
    },
    [target], []
  );
}

/** Popüler etiketler */
export function usePopularTags(limit = 12) {
  return useLiveQuery(
    async () => {
      const all = await db.news.where('status').equals('published').toArray();
      const counts = new Map();
      for (const n of all) {
        for (const t of getNewsTags(n)) {
          counts.set(t, (counts.get(t) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([tag, count]) => ({ tag, count }));
    },
    [limit], []
  );
}

// ─── USER HOOKS ──────────────────────────────────────────

/** Tüm kullanıcılar */
export function useAllUsers() {
  return useLiveQuery(
    () => db.users.orderBy('createdAt').reverse().toArray(),
    [], []
  );
}

/** Oturum açmış kullanıcının canlı DB kaydı (rol/onay/profil değişikliklerini anında yansıtır) */
export function useCurrentUser() {
  const [session, setSession] = useState(() => readSessionUser());

  useEffect(() => {
    const sync = () => setSession(readSessionUser());
    window.addEventListener('auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const liveUser = useLiveQuery(
    async () => {
      if (!session?.id) return null;
      const found = await db.users.get(session.id);
      if (found) return found;
      if (session.email) {
        return (await db.users.where('email').equals(session.email).first()) || null;
      }
      return null;
    },
    [session?.id, session?.email],
    undefined
  );

  if (!session) return null;
  return liveUser === undefined ? session : (liveUser || session);
}

// ─── LOG HOOKS ───────────────────────────────────────────

/** Son N log */
export function useLogs(count = 20) {
  return useLiveQuery(
    () => db.logs
      .orderBy('createdAt')
      .reverse()
      .limit(count)
      .toArray(),
    [count], []
  );
}

// ─── SETTINGS HOOKS ──────────────────────────────────────

/** Tüm ayarlar (obje olarak) */
export function useSettings() {
  return useLiveQuery(async () => {
    const rows = await db.settings.toArray();
    const obj = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    return obj;
  }, [], {});
}

// ─── STATS HOOKS ─────────────────────────────────────────

/** Dashboard istatistikleri */
export function useStats() {
  return useLiveQuery(async () => {
    const totalNews     = await db.news.count();
    const publishedNews = await db.news.where('status').equals('published').count();
    const draftNews     = await db.news.where('status').equals('draft').count();
    const pendingNews   = await db.news.where('status').equals('pending').count();
    const totalUsers    = await db.users.count();
    return { totalNews, publishedNews, draftNews, pendingNews, totalUsers };
  }, [], { totalNews: 0, publishedNews: 0, draftNews: 0, pendingNews: 0, totalUsers: 0 });
}

// ─── DRIVE MEDIA HOOKS ───────────────────────────────────

/** Tüm Drive medya kayıtları */
export function useDriveMedia() {
  return useLiveQuery(
    () => db.driveMedia.orderBy('createdAt').reverse().toArray(),
    [], []
  );
}

/** Habere bağlı medyalar */
export function useMediaByNewsId(newsId) {
  return useLiveQuery(
    () => newsId ? db.driveMedia.where('newsId').equals(newsId).toArray() : [],
    [newsId], []
  );
}

// ─── STATIC DATA HOOKS ──────────────────────────────────

/** Tüm kategoriler (editoryal sırada) */
export function useCategories() {
  return useLiveQuery(
    async () => {
      const list = await db.categories.toArray();
      if (list.length === 0) return defaultCategories;
      return [...list].sort(
        (a, b) => (CATEGORY_ORDER.get(a.id) ?? 99) - (CATEGORY_ORDER.get(b.id) ?? 99)
      );
    },
    [], defaultCategories
  );
}

/** Tüm yazarlar */
export function useAuthors() {
  return useLiveQuery(
    () => db.authors.toArray(),
    [], []
  );
}

/** Piyasa verileri */
export function useMarketData() {
  return useLiveQuery(
    async () => {
      const list = await db.marketData.toArray();
      return list.length > 0 ? list : defaultMarketData;
    },
    [], defaultMarketData
  );
}

/** Hava durumu verisi (tek kayıt) */
export function useWeatherData() {
  return useLiveQuery(
    async () => {
      const arr = await db.weatherData.toArray();
      return arr[0] || { city: 'Efeler', temp: 28, condition: 'Güneşli', icon: 'sun' };
    },
    [], { city: 'Efeler', temp: 28, condition: 'Güneşli', icon: 'sun' }
  );
}

/** Eczane verileri */
export function usePharmacyData() {
  return useLiveQuery(
    async () => {
      const list = await db.pharmacyData.toArray();
      return list.length > 0 ? list : defaultPharmacyData;
    },
    [], defaultPharmacyData
  );
}
