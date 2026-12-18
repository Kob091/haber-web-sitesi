// =============================================
// HABER PORTALI — Kriptografi Yardımcıları
// =============================================
// Tarayıcı yerleşik Web Crypto API ile tuzlu SHA-256 şifre hash'leme.
// Düz metin şifreler hiçbir zaman JSON dosyasına veya IndexedDB'ye yazılmaz.
// Format: "sha256:<saltHex>:<hashHex>"
// =============================================

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(byteLength = 16) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Parolayı rastgele (veya verilen) salt ile SHA-256 hash'ler.
 */
export async function hashPassword(password, saltHex = generateSaltHex()) {
  const data = new TextEncoder().encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return `sha256:${saltHex}:${bytesToHex(new Uint8Array(digest))}`;
}

/**
 * Girilen parolayı saklanan hash (veya geriye uyumluluk için eski düz metin) ile doğrular.
 */
export async function verifyPassword(password, storedValue) {
  if (!storedValue || typeof storedValue !== 'string') return false;

  if (storedValue.startsWith('sha256:')) {
    const parts = storedValue.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    const computed = await hashPassword(password, saltHex);
    const computedHex = computed.split(':')[2];
    if (computedHex.length !== expectedHex.length) return false;
    let diff = 0;
    for (let i = 0; i < computedHex.length; i++) {
      diff |= computedHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
    }
    return diff === 0;
  }

  // Geriye uyumluluk (eski düz metin kayıtlar)
  return storedValue === password;
}
