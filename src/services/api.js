// =============================================
// HABER PORTALI — Merkezi API Fasadı
// =============================================
// Tüm bileşenler bu dosyayı kullanır.
// Her CRUD fonksiyonu:
//   1. Optimistic Update: Dexie'ye hemen yaz (UI anında)
//   2. Enqueue: WriteQueue'ya JSON Server isteğini ekle
//   3. Hata: Dexie rollback
// =============================================
import { db } from '../db.js';
import { enqueue } from './writeQueue.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { normalizeTag } from '../utils/tags.js';

// ─── SLUG ÜRETİCİ ──────────────────────────────────────
function generateSlug(title) {
  return '/haber/' + title
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60)
    .replace(/-+$/, '');
}

// ═══════════════════════════════════════════════════════
// NEWS
// ═══════════════════════════════════════════════════════

export async function addNews(newsData) {
  const now = Date.now();
  const slug = generateSlug(newsData.title);

  const normalizedTags = Array.isArray(newsData.tags)
    ? Array.from(new Set(newsData.tags.map(normalizeTag).filter(Boolean)))
    : undefined;

  const record = {
    ...newsData,
    ...(normalizedTags && normalizedTags.length > 0 ? { tags: normalizedTags } : {}),
    slug,
    status: newsData.status || 'draft',
    isHeadline: newsData.isHeadline || false,
    isBreaking: newsData.isBreaking || false,
    createdAt: now,
  };

  // 1. Optimistic: Dexie'ye yaz
  const id = await db.news.add(record);

  // 2. Queue: JSON Server'a gönder
  enqueue({
    method: 'POST',
    url: '/news',
    body: { ...record, id },
    table: 'news',
    onSuccess: () => console.log(`✅ Haber #${id} sunucuya kaydedildi`),
    onError: async () => {
      // Rollback
      try { await db.news.delete(id); } catch { /* rollback hatası yoksay */ }
    },
  });

  // 3. Log ekle
  const statusLabel = record.status === 'published'
    ? 'yayınlandı'
    : record.status === 'pending'
      ? 'onaya gönderildi'
      : 'taslak olarak kaydedildi';
  await addLog('success', 'Yeni haber eklendi', `"${newsData.title.slice(0, 50)}..." haberi ${statusLabel}`);
  return id;
}

export async function updateNews(id, changes) {
  // Önceki durumu sakla (rollback için)
  const prev = await db.news.get(id);

  // 1. Optimistic
  await db.news.update(id, changes);

  // 2. Queue
  enqueue({
    method: 'PATCH',
    url: `/news/${id}`,
    body: changes,
    table: 'news',
    onError: async () => {
      if (prev) await db.news.put(prev);
    },
  });

  await addLog('info', 'Haber güncellendi', `ID: ${id} haberi güncellendi`);
}

export async function deleteNews(id) {
  const news = await db.news.get(id);

  // 1. Optimistic
  await db.news.delete(id);

  // 2. Queue
  enqueue({
    method: 'DELETE',
    url: `/news/${id}`,
    table: 'news',
    onError: async () => {
      if (news) await db.news.add(news);
    },
  });

  await addLog('warning', 'Haber silindi', `"${news?.title?.slice(0, 50) || id}" haberi silindi`);
}

export async function setNewsStatus(id, newStatus) {
  const news = await db.news.get(id);
  if (!news) return null;
  const allowed = ['draft', 'pending', 'published'];
  const status = allowed.includes(newStatus) ? newStatus : 'draft';

  await db.news.update(id, { status });

  enqueue({
    method: 'PATCH',
    url: `/news/${id}`,
    body: { status },
    table: 'news',
  });

  const label = status === 'published' ? 'Yayında' : status === 'pending' ? 'Onay Bekliyor' : 'Taslak';
  await addLog('info', 'Haber durumu değişti', `"${news.title.slice(0, 40)}..." → ${label}`);
  return status;
}

export async function toggleNewsStatus(id) {
  const news = await db.news.get(id);
  if (!news) return;
  const newStatus = news.status === 'published' ? 'draft' : 'published';
  return setNewsStatus(id, newStatus);
}

// ═══════════════════════════════════════════════════════
// USERS & RBAC (Okur / Onay Bekleyen Editör / Editör / Admin)
// ═══════════════════════════════════════════════════════

export function sanitizeSessionUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name || '',
    nickname: user.nickname || '',
    avatar: user.avatar || '',
    bio: user.bio || '',
    role: user.role || 'user',
    approvalStatus: user.approvalStatus || 'approved',
  };
}

export function getDisplayName(user) {
  if (!user) return '';
  return user.nickname?.trim() || user.name?.trim() || user.email || 'Kullanıcı';
}

export function canAccessEditor(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.role === 'editor' && user.approvalStatus !== 'pending';
}

export function isPendingEditor(user) {
  return Boolean(user && user.role === 'editor' && user.approvalStatus === 'pending');
}

export function syncSessionStorage(user) {
  if (!user) {
    localStorage.removeItem('user');
  } else {
    localStorage.setItem('user', JSON.stringify(sanitizeSessionUser(user)));
  }
  window.dispatchEvent(new Event('auth-change'));
}

export async function addUser(userData) {
  const normalizedEmail = userData.email.trim().toLowerCase();
  const exists = await db.users.where('email').equals(normalizedEmail).count();
  if (exists > 0) return null;

  // Güvenlik: Kayıt ekranından doğrudan admin rolü alınamaz; sadece 'user' (anında aktif) veya 'editor' (onay bekleyen)
  const requestedRole = userData.role === 'editor' ? 'editor' : 'user';
  const approvalStatus = requestedRole === 'editor' ? 'pending' : 'approved';

  const { password, ...safeData } = userData;
  const passwordHash = await hashPassword(password);
  const record = {
    ...safeData,
    email: normalizedEmail,
    name: (safeData.name || '').trim(),
    nickname: (safeData.nickname || '').trim(),
    avatar: safeData.avatar || '',
    bio: safeData.bio || '',
    role: requestedRole,
    approvalStatus,
    passwordHash,
    createdAt: Date.now(),
  };
  const id = await db.users.add(record);

  enqueue({
    method: 'POST',
    url: '/users',
    body: { ...record, id },
    table: 'users',
    onError: async () => { try { await db.users.delete(id); } catch { /* rollback hatası yoksay */ } },
  });

  const statusText = approvalStatus === 'pending' ? 'editör başvurusu yaptı (onay bekliyor)' : 'okur olarak kayıt oldu';
  await addLog('success', 'Yeni kullanıcı kaydı', `${normalizedEmail} — ${statusText}`);
  return { ...record, id };
}

export async function loginUser(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.users.where('email').equals(normalizedEmail).first();
  if (user) {
    const storedSecret = user.passwordHash || user.password;
    const isValid = await verifyPassword(password, storedSecret);
    if (isValid) {
      await addLog('info', 'Kullanıcı girişi', `${normalizedEmail} (${user.role}) giriş yaptı`);
      return user;
    }
  }
  await addLog('danger', 'Başarısız giriş denemesi', `${normalizedEmail} — hatalı e-posta veya şifre`);
  return null;
}

export async function updateUserProfile(id, updates) {
  const current = await db.users.get(id);
  if (!current) return null;

  const patch = {};
  if (updates.name !== undefined) patch.name = updates.name.trim();
  if (updates.nickname !== undefined) patch.nickname = updates.nickname.trim();
  if (updates.avatar !== undefined) patch.avatar = updates.avatar;
  if (updates.bio !== undefined) patch.bio = updates.bio.trim();

  if (updates.newPassword) {
    const validOld = await verifyPassword(updates.currentPassword || '', current.passwordHash || current.password);
    if (!validOld) {
      throw new Error('Mevcut şifreniz hatalı.');
    }
    patch.passwordHash = await hashPassword(updates.newPassword);
  }

  await db.users.update(id, patch);

  enqueue({
    method: 'PATCH',
    url: `/users/${id}`,
    body: patch,
    table: 'users',
    onError: async () => { await db.users.put(current); },
  });

  const updated = { ...current, ...patch };
  // Aktif oturumdaki kullanıcı kendisiyse localStorage'ı güncelle
  try {
    const session = JSON.parse(localStorage.getItem('user') || 'null');
    if (session && session.id === id) {
      syncSessionStorage(updated);
    }
  } catch { /* yoksay */ }

  await addLog('info', 'Profil güncellendi', `${updated.email} profil bilgilerini güncelledi`);
  return updated;
}

export async function requestEditorRole(id) {
  const user = await db.users.get(id);
  if (!user || user.role === 'admin' || (user.role === 'editor' && user.approvalStatus === 'approved')) {
    return null;
  }

  const patch = { role: 'editor', approvalStatus: 'pending' };
  await db.users.update(id, patch);

  enqueue({
    method: 'PATCH',
    url: `/users/${id}`,
    body: patch,
    table: 'users',
  });

  const updated = { ...user, ...patch };
  try {
    const session = JSON.parse(localStorage.getItem('user') || 'null');
    if (session && session.id === id) {
      syncSessionStorage(updated);
    }
  } catch { /* yoksay */ }

  await addLog('info', 'Editörlük başvurusu', `${user.email} editörlük için onay bekliyor`);
  return updated;
}

export async function deleteUser(id) {
  const user = await db.users.get(id);
  if (user?.email === 'admin@haberportali.example') return false;

  await db.users.delete(id);

  enqueue({
    method: 'DELETE',
    url: `/users/${id}`,
    table: 'users',
    onError: async () => { if (user) await db.users.add(user); },
  });

  await addLog('warning', 'Kullanıcı silindi', `${user?.email} hesabı silindi`);
  return true;
}

export async function setUserRole(id, newRole, approvalStatus = 'approved') {
  const user = await db.users.get(id);
  if (!user || user.email === 'admin@haberportali.example') return false;

  const allowedRoles = ['user', 'editor', 'admin'];
  if (!allowedRoles.includes(newRole)) return false;

  const patch = { role: newRole, approvalStatus };
  await db.users.update(id, patch);

  enqueue({
    method: 'PATCH',
    url: `/users/${id}`,
    body: patch,
    table: 'users',
  });

  const labelMap = { user: 'Okur', editor: approvalStatus === 'pending' ? 'Editör (Beklemede)' : 'Editör', admin: 'Admin' };
  await addLog('info', 'Kullanıcı yetkisi güncellendi', `${user.email} → ${labelMap[newRole]}`);
  return true;
}

export async function toggleUserRole(id) {
  const user = await db.users.get(id);
  if (!user || user.email === 'admin@haberportali.example') return false;
  const nextRole = user.role === 'user' ? 'editor' : user.role === 'editor' ? 'admin' : 'user';
  await setUserRole(id, nextRole, 'approved');
  return nextRole;
}

// ═══════════════════════════════════════════════════════
// LOGS
// ═══════════════════════════════════════════════════════

export async function addLog(type, title, desc) {
  const record = { type, title, desc, createdAt: Date.now() };
  const id = await db.logs.add(record);

  enqueue({
    method: 'POST',
    url: '/logs',
    body: { ...record, id },
    table: 'logs',
  });
}

// ═══════════════════════════════════════════════════════
// SETTINGS
// ═══════════════════════════════════════════════════════

export async function getSetting(key) {
  const row = await db.settings.where('key').equals(key).first();
  return row?.value;
}

export async function setSetting(key, value) {
  const existing = await db.settings.where('key').equals(key).first();
  if (existing) {
    await db.settings.update(existing.key, { value });
    enqueue({
      method: 'PATCH',
      url: `/settings/${existing.id}`,
      body: { value },
      table: 'settings',
    });
  } else {
    const record = { key, value };
    const id = await db.settings.add(record);
    enqueue({
      method: 'POST',
      url: '/settings',
      body: { ...record, id },
      table: 'settings',
    });
  }
}

export async function getAllSettings() {
  const rows = await db.settings.toArray();
  const obj = {};
  rows.forEach(r => { obj[r.key] = r.value; });
  return obj;
}

export async function saveAllSettings(settingsObj) {
  const entries = Object.entries(settingsObj);
  for (const [key, value] of entries) {
    const existing = await db.settings.where('key').equals(key).first();
    if (existing) {
      await db.settings.update(existing.key, { value });
      enqueue({
        method: 'PATCH',
        url: `/settings/${existing.id}`,
        body: { key, value },
        table: 'settings',
      });
    } else {
      const record = { key, value };
      const id = await db.settings.add(record);
      enqueue({
        method: 'POST',
        url: '/settings',
        body: { ...record, id },
        table: 'settings',
      });
    }
  }
  await addLog('success', 'Ayarlar güncellendi', 'Site ayarları kaydedildi');
}

// ═══════════════════════════════════════════════════════
// DATABASE RESET
// ═══════════════════════════════════════════════════════

export async function resetDatabase() {
  // Dexie temizle (haberler ve loglar)
  await db.news.clear();
  await db.breakingNews.clear();
  await db.logs.clear();
  // NOT: users, settings ve driveMedia temizlenMEZ

  // JSON Server'dan seed verilerini çek ve Dexie'ye yükle
  try {
    // Sunucudaki verileri sil ve yeniden yükle
    const newsRes = await fetch('/api/news');
    const breakingRes = await fetch('/api/breakingNews');

    if (newsRes.ok) {
      const news = await newsRes.json();
      if (news.length > 0) await db.news.bulkPut(news);
    }
    if (breakingRes.ok) {
      const breaking = await breakingRes.json();
      if (breaking.length > 0) await db.breakingNews.bulkPut(breaking);
    }
  } catch (err) {
    console.error('Reset sırasında sunucu hatası:', err);
  }

  await addLog('success', 'Veritabanı sıfırlandı', 'Haberler ve loglar yeniden yüklendi');
  console.log('🔄 Veritabanı sıfırlandı');
}

// ═══════════════════════════════════════════════════════
// DRIVE MEDIA
// ═══════════════════════════════════════════════════════

export async function addDriveMedia(mediaData) {
  const record = { ...mediaData, createdAt: Date.now() };
  const id = await db.driveMedia.add(record);

  enqueue({
    method: 'POST',
    url: '/driveMedia',
    body: { ...record, id },
    table: 'driveMedia',
  });

  await addLog('success', 'Drive medya eklendi', `"${mediaData.name}" Drive'a yüklendi`);
  return id;
}

export async function linkMediaToNews(mediaId, newsId) {
  await db.driveMedia.update(mediaId, { newsId });
  enqueue({
    method: 'PATCH',
    url: `/driveMedia/${mediaId}`,
    body: { newsId },
    table: 'driveMedia',
  });

  const media = await db.driveMedia.get(mediaId);
  const news = await db.news.get(newsId);
  await addLog('info', 'Medya habere bağlandı', `"${media?.name}" → "${news?.title?.slice(0, 40)}..."`);
}

export async function unlinkMedia(mediaId) {
  await db.driveMedia.update(mediaId, { newsId: null });
  enqueue({
    method: 'PATCH',
    url: `/driveMedia/${mediaId}`,
    body: { newsId: null },
    table: 'driveMedia',
  });
  await addLog('info', 'Medya bağlantısı kaldırıldı', `ID: ${mediaId}`);
}

export async function deleteDriveMedia(id) {
  const media = await db.driveMedia.get(id);
  await db.driveMedia.delete(id);

  enqueue({
    method: 'DELETE',
    url: `/driveMedia/${id}`,
    table: 'driveMedia',
    onError: async () => { if (media) await db.driveMedia.add(media); },
  });

  await addLog('warning', 'Drive medya silindi', `"${media?.name || id}" silindi`);
}

export async function getMediaByNewsId(newsId) {
  return db.driveMedia.where('newsId').equals(newsId).toArray();
}
