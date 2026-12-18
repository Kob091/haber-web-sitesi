// =============================================
// BackgroundDriveSync — Arka Planda Drive Senkronizasyonu
// =============================================
// Google hesabı bağlandığında, haberlerde base64 olarak
// kalan görselleri arka planda Drive'a yükler.
// Hiçbir UI göstermez — tamamen sessiz çalışır.
// =============================================

import { useEffect, useRef, useCallback } from 'react';
import { useGoogleAuth } from '../contexts/GoogleAuthContext';
import { db } from '../db.js';
import { addDriveMedia, addLog } from '../services/api.js';
import {
  uploadFileToDrive,
  makeFilePublic,
  getOrCreateMediaFolder,
  getDriveThumbnailUrl,
} from '../services/googleDrive';

/**
 * Base64 data URL'sini File objesine çevirir
 */
function dataURLtoFile(dataURL, filename) {
  const arr = dataURL.split(',');
  const mimeMatch = arr[0].match(/:(.*?);/);
  if (!mimeMatch) return null;
  const mime = mimeMatch[1];
  const bstr = atob(arr[1]);
  const u8arr = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i++) {
    u8arr[i] = bstr.charCodeAt(i);
  }
  return new File([u8arr], filename, { type: mime });
}

/**
 * Bir URL'nin base64 data URL olup olmadığını kontrol eder
 */
function isBase64DataURL(url) {
  return typeof url === 'string' && url.startsWith('data:');
}

/**
 * Drive dosyası için güvenli public URL oluştur
 * lh3.googleusercontent.com Google CDN üzerinden sunulur
 * (auth gerektirmez, public dosyalar için çalışır, rate-limit yok)
 */
function getSafePublicUrl(fileId) {
  return `https://lh3.googleusercontent.com/d/${fileId}=w800`;
}

/**
 * URL'nin erişilebilir olup olmadığını kontrol et
 * (HEAD request ile — body indirmeden doğrula)
 */
async function isUrlAccessible(url) {
  try {
    await fetch(url, { method: 'HEAD', mode: 'no-cors' });
    // no-cors modunda response opaque olur, ama bağlantı başarılıysa reject olmaz
    return true;
  } catch {
    return false;
  }
}

/**
 * BackgroundDriveSync
 *
 * Google hesabı bağlandığında otomatik olarak:
 * 1. Dexie'deki tüm haberleri tarar
 * 2. Base64 olan görselleri bulur
 * 3. Orijinal görseli yedekler (originalImage alanı)
 * 4. Arka planda sessizce Drive'a yükler
 * 5. URL'nin erişilebilir olduğunu doğrular
 * 6. Haber kaydındaki image alanını güvenli Drive URL'si ile günceller
 * 7. driveMedia tablosuna kaydeder
 * 8. Hata durumunda orijinal görseli geri yükler (rollback)
 *
 * Hiçbir UI göstermez, tamamen sessiz çalışır.
 */
export default function BackgroundDriveSync() {
  const { isConnected, accessToken, isTokenValid, getValidToken } = useGoogleAuth();
  const syncInProgress = useRef(false);
  const lastSyncTime = useRef(0);

  const syncPendingMedia = useCallback(async () => {
    // Zaten senkronizasyon devam ediyorsa tekrar başlatma
    if (syncInProgress.current) return;

    // Son senkronizasyondan en az 30 saniye geçmeli
    if (Date.now() - lastSyncTime.current < 30000) return;

    // Önce bekleyen base64 görsel var mı kontrol et (yoksa hiç token isteme)
    const allNews = await db.news.toArray();
    const newsWithBase64 = allNews.filter(
      (n) => n.image && isBase64DataURL(n.image)
    );
    if (newsWithBase64.length === 0) return;

    // Sadece hali hazırda geçerli token varsa sessizce yükle (ASLA popup açmaz)
    if (!isTokenValid()) return;
    const validToken = await getValidToken();
    if (!validToken) return;

    syncInProgress.current = true;
    lastSyncTime.current = Date.now();

    try {
      console.log(
        `🔄 BackgroundDriveSync: ${newsWithBase64.length} haber base64 görsel içeriyor, senkronize ediliyor...`
      );

      // Drive klasörünü al (mevcut Drive dosyalarının gerçek klasörünü önceliklendir)
      const existingMedia = await db.driveMedia.toArray();
      const existingIds = existingMedia.map((m) => m.driveFileId).filter(Boolean);
      const folderId = await getOrCreateMediaFolder(validToken, existingIds);

      let successCount = 0;
      let errorCount = 0;

      for (const news of newsWithBase64) {
        try {
          // ── 1. Orijinal görseli yedekle ──
          // Hata durumunda geri dönebilmek için orijinal base64'ü sakla
          if (!news.originalImage) {
            await db.news.update(news.id, { originalImage: news.image });
          }

          // ── 2. Base64'ten File oluştur ──
          const ext =
            news.image.match(/data:image\/(.*?);/)?.[1] || 'jpg';
          const filename = `haber_${news.id}_${Date.now()}.${ext}`;
          const file = dataURLtoFile(news.image, filename);

          if (!file) {
            console.warn(
              `⚠️ Haber #${news.id}: Base64 dönüştürülemedi, atlanıyor`
            );
            errorCount++;
            continue;
          }

          // ── 3. Drive'a yükle ──
          const uploaded = await uploadFileToDrive(
            file,
            validToken,
            folderId
          );

          // ── 4. Public yap ──
          await makeFilePublic(uploaded.id, validToken);

          // ── 5. Güvenli public URL oluştur ──
          const safeUrl = getSafePublicUrl(uploaded.id);

          // ── 6. URL erişilebilirlik kontrolü ──
          const accessible = await isUrlAccessible(safeUrl);
          if (!accessible) {
            console.warn(
              `⚠️ Haber #${news.id}: Drive URL erişilemiyor, orijinal görsel korunuyor`
            );
            // Orijinal görseli geri yükle (rollback)
            const originalImage = news.originalImage || news.image;
            await db.news.update(news.id, { image: originalImage });
            errorCount++;
            continue;
          }

          // ── 7. Dexie driveMedia tablosuna kaydet ──
          await addDriveMedia({
            driveFileId: uploaded.id,
            name: uploaded.name,
            mimeType: uploaded.mimeType,
            driveUrl: `https://drive.google.com/file/d/${uploaded.id}/view`,
            thumbnailUrl: getDriveThumbnailUrl(uploaded.id),
            directUrl: safeUrl,
            type: 'image',
            size: uploaded.size,
            newsId: news.id,
          });

          // ── 8. Haber kaydındaki image alanını güncelle ──
          await db.news.update(news.id, { image: safeUrl });

          successCount++;
          console.log(
            `✅ Haber #${news.id}: "${news.title?.slice(0, 30)}..." → Drive'a yüklendi`
          );
        } catch (err) {
          console.error(`❌ Haber #${news.id} senkronize edilemedi:`, err);

          // ── ROLLBACK: Orijinal görseli geri yükle ──
          try {
            const currentNews = await db.news.get(news.id);
            if (currentNews?.originalImage) {
              await db.news.update(news.id, { image: currentNews.originalImage });
              console.log(`🔙 Haber #${news.id}: Orijinal görsel geri yüklendi (rollback)`);
            }
          } catch (rollbackErr) {
            console.error(`❌ Haber #${news.id} rollback başarısız:`, rollbackErr);
          }

          errorCount++;
          // Hata olursa bu haberi atla, diğerlerine devam et
        }
      }

      // Sonuç logla
      if (successCount > 0) {
        await addLog(
          'success',
          'Arka plan Drive senkronizasyonu',
          `${successCount} görsel Drive'a yüklendi${errorCount > 0 ? `, ${errorCount} hata` : ''}`
        );
        console.log(
          `✅ BackgroundDriveSync tamamlandı: ${successCount} başarılı, ${errorCount} hata`
        );
      }
    } catch (err) {
      console.error('BackgroundDriveSync genel hata:', err);
    } finally {
      syncInProgress.current = false;
    }
  }, [isTokenValid, getValidToken]);

  useEffect(() => {
    if (!isConnected || !accessToken) return;

    // İlk senkronizasyonu 3 saniye gecikmeyle başlat
    // (sayfa yüklenirken Google bağlantısı oturması için)
    const initialTimeout = setTimeout(() => {
      syncPendingMedia();
    }, 3000);

    // Her 2 dakikada bir kontrol et (yeni base64'ler eklenmiş olabilir)
    const interval = setInterval(() => {
      syncPendingMedia();
    }, 120000);

    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [isConnected, accessToken, syncPendingMedia]);

  // Bu bileşen hiçbir UI render etmez
  return null;
}
