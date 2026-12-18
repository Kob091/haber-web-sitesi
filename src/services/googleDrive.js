// =============================================
// Google Drive API Service — Haber Portalı
// =============================================

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const CONFIGURED_FOLDER_NAME = (import.meta.env.VITE_DRIVE_FOLDER_NAME || '').trim();
const CONFIGURED_BACKUP_FOLDER = (import.meta.env.VITE_DRIVE_BACKUP_FOLDER || '').trim();
export const DRIVE_FOLDER_NAME = CONFIGURED_FOLDER_NAME || 'Haber Portalı Medya';

const FOLDER_STORAGE_KEY = 'haberportali_google_folder_info';

// ─── LOCAL CACHE OF VERIFIED DRIVE FOLDER METADATA ───────

export function getSavedMediaFolder() {
  try {
    const raw = localStorage.getItem(FOLDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.id && parsed?.name ? parsed : null;
  } catch {
    return null;
  }
}

export function saveMediaFolder(folder) {
  if (!folder?.id || !folder?.name) return;
  try {
    localStorage.setItem(FOLDER_STORAGE_KEY, JSON.stringify({
      id: folder.id,
      name: folder.name,
      webViewLink: folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`,
    }));
  } catch {
    // localStorage erişilemiyorsa sessizce geç
  }
}

export function clearSavedMediaFolder() {
  try {
    localStorage.removeItem(FOLDER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function fetchDriveFolderById(accessToken, folderId) {
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,webViewLink,trashed`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (res.status === 401) throw new Error('GOOGLE_AUTH_EXPIRED');
  if (!res.ok) return null;
  const folder = await res.json();
  if (!folder?.id || folder.trashed || folder.mimeType !== 'application/vnd.google-apps.folder') {
    return null;
  }
  return {
    id: folder.id,
    name: folder.name,
    webViewLink: folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`,
  };
}

// ─── FOLDER MANAGEMENT ──────────────────────────────────

/**
 * Bağlı Google Drive hesabındaki gerçek medya klasörünü (id, name, webViewLink) bulur.
 * 1. Önce mevcut Drive medya dosyalarının gerçek üst klasörünü (parents) Google Drive API'den okur.
 * 2. Daha önce doğrulanmış klasör ID'si varsa canlı olarak adını ve durumunu teyit eder.
 * 3. Uygulamanın erişebildiği mevcut Drive klasörlerini listeler (.env eşleşmesi veya mevcut medya klasörü).
 * 4. Hiç medya klasörü yoksa yeni klasör oluşturur.
 */
export async function resolveMediaFolder(accessToken, existingFileIds = []) {
  // 1) Mevcut senkronize Drive dosyalarının gerçek üst klasörünü (parents) sorgula
  for (const fileId of existingFileIds.slice(0, 5)) {
    if (!fileId) continue;
    try {
      const fileRes = await fetch(
        `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=id,name,parents,trashed`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (fileRes.status === 401) throw new Error('GOOGLE_AUTH_EXPIRED');
      if (!fileRes.ok) continue;
      const fileData = await fileRes.json();
      const parentId = fileData?.parents?.[0];
      if (!parentId) continue;

      const parentFolder = await fetchDriveFolderById(accessToken, parentId);
      if (parentFolder) {
        saveMediaFolder(parentFolder);
        return parentFolder;
      }
    } catch (err) {
      if (err?.message === 'GOOGLE_AUTH_EXPIRED') throw err;
    }
  }

  // 2) Daha önce doğrulanmış klasör ID'sini Drive'dan canlı teyit et
  const saved = getSavedMediaFolder();
  if (saved?.id) {
    const liveSaved = await fetchDriveFolderById(accessToken, saved.id);
    if (liveSaved) {
      saveMediaFolder(liveSaved);
      return liveSaved;
    }
    clearSavedMediaFolder();
  }

  // 3) Drive'daki mevcut uygulama klasörlerini canlı listele
  const listRes = await fetch(
    `${DRIVE_API}/files?q=${encodeURIComponent("mimeType='application/vnd.google-apps.folder' and trashed=false")}&fields=files(id,name,webViewLink,createdTime)&orderBy=createdTime asc&pageSize=50`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (listRes.status === 401) throw new Error('GOOGLE_AUTH_EXPIRED');
  if (listRes.ok) {
    const listData = await listRes.json();
    const folders = listData.files || [];

    if (folders.length > 0) {
      // .env'de belirtilen klasör adı Drive'da varsa öncelikle onu seç
      let matched = CONFIGURED_FOLDER_NAME
        ? folders.find((f) => f.name === CONFIGURED_FOLDER_NAME)
        : null;

      // Yoksa yedek klasörü olmayan mevcut ilk gerçek Drive klasörünü kullan
      if (!matched) {
        matched = folders.find((f) => {
          const lower = (f.name || '').toLowerCase();
          if (CONFIGURED_BACKUP_FOLDER && f.name === CONFIGURED_BACKUP_FOLDER) return false;
          return !lower.includes('yedek');
        });
      }

      if (matched) {
        const resolved = {
          id: matched.id,
          name: matched.name,
          webViewLink: matched.webViewLink || `https://drive.google.com/drive/folders/${matched.id}`,
        };
        saveMediaFolder(resolved);
        return resolved;
      }
    }
  }

  // 4) Hiç medya klasörü yoksa yeni oluştur
  const createRes = await fetch(`${DRIVE_API}/files?fields=id,name,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (createRes.status === 401) throw new Error('GOOGLE_AUTH_EXPIRED');
  if (!createRes.ok) throw new Error(`Drive klasörü oluşturulamadı (${createRes.status})`);
  const created = await createRes.json();
  const folderInfo = {
    id: created.id,
    name: created.name || DRIVE_FOLDER_NAME,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
  saveMediaFolder(folderInfo);
  return folderInfo;
}

/**
 * Gerçek medya klasörünün ID'sini döndürür (geriye dönük uyumlu wrapper)
 */
export async function getOrCreateMediaFolder(accessToken, existingFileIds = []) {
  const folder = await resolveMediaFolder(accessToken, existingFileIds);
  return folder.id;
}

// ─── FILE UPLOAD ─────────────────────────────────────────

/**
 * Dosyayı Google Drive'a yükle
 * @param {File} file - Yüklenecek dosya
 * @param {string} accessToken - OAuth access token
 * @param {string} folderId - Hedef klasör ID'si
 * @param {function} onProgress - Progress callback (0-100)
 * @returns {{ id, name, mimeType, webViewLink, webContentLink, thumbnailLink, size }}
 */
export async function uploadFileToDrive(file, accessToken, folderId, onProgress) {
  const metadata = {
    name: file.name,
    parents: [folderId],
  };

  // Multipart upload
  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', file);

  // XMLHttpRequest for progress tracking
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink,thumbnailLink,size,createdTime`);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const data = JSON.parse(xhr.responseText);
        resolve(data);
      } else {
        reject(new Error(`Upload failed: ${xhr.status} ${xhr.statusText}`));
      }
    };

    xhr.onerror = () => reject(new Error('Upload failed: network error'));
    xhr.send(form);
  });
}

// ─── MAKE FILE PUBLIC ────────────────────────────────────

/**
 * Drive dosyasını herkese açık (viewable) yap
 */
export async function makeFilePublic(fileId, accessToken) {
  await fetch(`${DRIVE_API}/files/${fileId}/permissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      role: 'reader',
      type: 'anyone',
    }),
  });

  // Public URL'leri al
  const res = await fetch(
    `${DRIVE_API}/files/${fileId}?fields=webViewLink,webContentLink,thumbnailLink`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  return res.json();
}

// ─── LIST FILES ──────────────────────────────────────────

/**
 * Klasördeki dosyaları listele
 */
export async function listDriveFiles(accessToken, folderId) {
  const query = folderId
    ? `'${folderId}' in parents and trashed=false`
    : `trashed=false`;

  const res = await fetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType,size,createdTime,webViewLink,webContentLink,thumbnailLink)&orderBy=createdTime desc&pageSize=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (res.status === 401) throw new Error('GOOGLE_AUTH_EXPIRED');
  if (!res.ok) throw new Error(`Drive listeleme hatası (${res.status})`);
  const data = await res.json();
  return data.files || [];
}

// ─── DELETE FILE ─────────────────────────────────────────

/**
 * Drive'dan dosya sil
 */
export async function deleteDriveFile(fileId, accessToken) {
  const res = await fetch(`${DRIVE_API}/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.ok;
}

// ─── GET FILE THUMBNAIL URL ──────────────────────────────

/**
 * Drive dosyası için embed/thumbnail URL oluştur
 */
export function getDriveThumbnailUrl(fileId) {
  return `https://lh3.googleusercontent.com/d/${fileId}=w400`;
}

/**
 * Drive video dosyaları için poster/kapak URL'si (dikey/yatay tüm videolarda stabil çalışır)
 */
export function getDriveVideoThumbnailUrl(fileId, width = 800) {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`;
}

export function getDriveEmbedUrl(fileId) {
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

export function getDriveDirectUrl(fileId) {
  return `https://lh3.googleusercontent.com/d/${fileId}=w800`;
}

// ─── HELPERS ─────────────────────────────────────────────

/**
 * Dosya boyutunu okunabilir formata çevir
 */
export function formatFileSize(bytes) {
  if (!bytes) return '—';
  const num = parseInt(bytes, 10);
  if (num < 1024) return `${num} B`;
  if (num < 1048576) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1073741824) return `${(num / 1048576).toFixed(1)} MB`;
  return `${(num / 1073741824).toFixed(1)} GB`;
}

/**
 * MIME type'a göre dosya tipi (image/video)
 */
export function getFileType(mimeType) {
  if (!mimeType) return 'other';
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  return 'other';
}
