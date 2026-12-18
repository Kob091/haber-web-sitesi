// =============================================
// HABER PORTALI — Snapshot Backup (Disaster Recovery)
// =============================================
// Admin panelinden tetiklenen Google Drive yedekleme servisi.
// Tüm tabloları JSON olarak dışa aktarır ve Drive'a yükler.
// =============================================
import { uploadFileToDrive } from './googleDrive.js';
import { addLog } from './api.js';

const API_BASE = '/api';
const BACKUP_FOLDER_NAME = import.meta.env.VITE_DRIVE_BACKUP_FOLDER || 'Haber Portalı Yedekler';

// ─── Tüm tabloları JSON Server'dan çek ──────────────────
async function fetchAllData() {
  const tables = ['news', 'users', 'settings', 'logs', 'breakingNews', 'driveMedia', 'categories', 'authors', 'marketData', 'weatherData', 'pharmacyData'];
  const data = {};

  for (const table of tables) {
    try {
      const res = await fetch(`${API_BASE}/${table}`);
      if (res.ok) {
        data[table] = await res.json();
      } else {
        data[table] = [];
      }
    } catch {
      data[table] = [];
    }
  }

  return data;
}

// ─── Yedek klasörünü bul veya oluştur ────────────────────
async function getOrCreateBackupFolder(accessToken) {
  // Mevcut klasörü ara
  const q = encodeURIComponent(`name='${BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await searchRes.json();

  if (searchData.files?.length > 0) {
    return searchData.files[0].id;
  }

  // Yoksa oluştur
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const folder = await createRes.json();
  return folder.id;
}

// ─── Snapshot Oluştur ve Drive'a Yükle ───────────────────
export async function createSnapshot(accessToken) {
  if (!accessToken) throw new Error('Google Drive bağlantısı gerekli');

  const data = await fetchAllData();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `haberportali_backup_${timestamp}.json`;

  // JSON → Blob → File
  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const file = new File([blob], fileName, { type: 'application/json' });

  // Drive'a özel (private) olarak yükle — yedekler hassas veri içerir, herkese açılmaz
  const folderId = await getOrCreateBackupFolder(accessToken);
  const uploaded = await uploadFileToDrive(file, accessToken, folderId);

  await addLog('success', 'Yedekleme tamamlandı', `"${fileName}" Drive'a yüklendi (${(jsonString.length / 1024).toFixed(1)} KB)`);

  return {
    fileId: uploaded.id,
    fileName,
    size: jsonString.length,
    tableCount: Object.keys(data).length,
    recordCount: Object.values(data).reduce((sum, arr) => sum + arr.length, 0),
  };
}

// ─── Drive'daki Yedekleri Listele ────────────────────────
export async function listSnapshots(accessToken) {
  if (!accessToken) return [];

  try {
    const folderId = await getOrCreateBackupFolder(accessToken);
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,createdTime,size)&orderBy=createdTime desc`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    return data.files || [];
  } catch (err) {
    console.error('Yedek listesi alınamadı:', err);
    return [];
  }
}

// ─── Yedeği Geri Yükle ──────────────────────────────────
export async function restoreSnapshot(fileId, accessToken) {
  if (!accessToken || !fileId) throw new Error('Geçersiz parametreler');

  // Drive'dan dosyayı indir
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`Drive'dan indirme başarısız: ${res.status}`);

  const data = await res.json();
  const tables = ['news', 'users', 'settings', 'logs', 'breakingNews', 'driveMedia', 'categories', 'authors', 'marketData', 'weatherData', 'pharmacyData'];

  // Her tablo için JSON Server'a yaz
  for (const table of tables) {
    if (!data[table]) continue;

    // Mevcut verileri sil
    const existingRes = await fetch(`${API_BASE}/${table}`);
    if (existingRes.ok) {
      const existing = await existingRes.json();
      for (const item of existing) {
        await fetch(`${API_BASE}/${table}/${item.id}`, { method: 'DELETE' });
      }
    }

    // Yeni verileri ekle
    for (const item of data[table]) {
      await fetch(`${API_BASE}/${table}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
    }
  }

  // Dexie cache'ini zorla senkronize et
  const { forceSync } = await import('./syncEngine.js');
  await forceSync();

  await addLog('success', 'Yedek geri yüklendi', `Dosya ID: ${fileId}`);

  return {
    success: true,
    recordCount: Object.values(data).reduce((sum, arr) => sum + (arr?.length || 0), 0),
  };
}

// ─── Eski Yedeği Sil ─────────────────────────────────────
export async function deleteSnapshot(fileId, accessToken) {
  if (!accessToken || !fileId) throw new Error('Geçersiz parametreler');

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) throw new Error(`Yedek silinemedi: ${res.status}`);
  await addLog('warning', 'Yedek silindi', `Drive dosyası silindi: ${fileId}`);
  return true;
}
