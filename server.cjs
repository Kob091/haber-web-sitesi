// =============================================
// HABER PORTALI — Custom JSON Server + Encrypted Drive Vault
// Her bileşenin JSON dosyasını okur, birleştirir, JSON Server'a sunar.
// DATA_VAULT_KEY (.env) tanımlıysa Drive medya ve Drive bağlı haberler
// disk üzerinde AES-256-GCM ile şifrelenmiş driveVault.enc.json dosyasında tutulur.
// =============================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jsonServer = require('json-server');

// ─── .env Dosyasını Harici Paket Olmadan Oku ────────────
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const DATA_DIR = path.join(__dirname, 'src', 'data');
const VAULT_FILE = path.join(DATA_DIR, 'driveVault.enc.json');
const GOOGLE_TOKEN_FILE = path.join(DATA_DIR, 'googleAuth.enc.json');
const VAULT_KEY = process.env.DATA_VAULT_KEY || '';
const GOOGLE_CLIENT_ID = process.env.VITE_GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const TOKEN_ENCRYPTION_SECRET = VAULT_KEY || GOOGLE_CLIENT_SECRET;

const FILES = {
  news:         path.join(DATA_DIR, 'news.json'),
  users:        path.join(DATA_DIR, 'users.json'),
  settings:     path.join(DATA_DIR, 'settings.json'),
  logs:         path.join(DATA_DIR, 'logs.json'),
  breakingNews: path.join(DATA_DIR, 'breakingNews.json'),
  driveMedia:   path.join(DATA_DIR, 'driveMedia.json'),
  categories:   path.join(DATA_DIR, 'categories.json'),
  authors:      path.join(DATA_DIR, 'authors.json'),
  marketData:   path.join(DATA_DIR, 'marketData.json'),
  weatherData:  path.join(DATA_DIR, 'weatherData.json'),
  pharmacyData: path.join(DATA_DIR, 'pharmacyData.json'),
};

// ─── AES-256-GCM Şifreleme / Çözme Yardımcıları ─────────
function deriveKey(secret) {
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptVault(payloadObj, secret) {
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payloadObj);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: true,
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptVault(vaultObj, secret) {
  const key = deriveKey(secret);
  const iv = Buffer.from(vaultObj.iv, 'base64');
  const tag = Buffer.from(vaultObj.tag, 'base64');
  const ciphertext = Buffer.from(vaultObj.data, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

function isDriveUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.includes('drive.google.com') || url.includes('googleusercontent.com');
}

function isDriveNews(item) {
  if (!item) return false;
  if (isDriveUrl(item.image)) return true;
  if (Array.isArray(item.media)) {
    return item.media.some((m) => m.driveFileId || isDriveUrl(m.url) || isDriveUrl(m.driveUrl));
  }
  return false;
}

function mergeById(baseArr, extraArr) {
  const map = new Map();
  for (const item of baseArr) map.set(item.id, item);
  for (const item of extraArr) map.set(item.id, item);
  return Array.from(map.values());
}

// Tüm dosyaları oku → birleşik DB oluştur
function loadDB() {
  const db = {};
  for (const [table, filePath] of Object.entries(FILES)) {
    try {
      db[table] = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch (err) {
      console.warn(`⚠️  ${table}.json okunamadı, boş array kullanılıyor:`, err.message);
      db[table] = [];
    }
  }

  // Şifreli Drive kasası varsa ve DATA_VAULT_KEY tanımlıysa çöz ve birleştir
  if (fs.existsSync(VAULT_FILE)) {
    if (VAULT_KEY) {
      try {
        const rawVault = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf-8'));
        if (rawVault && rawVault.encrypted) {
          const vaultData = decryptVault(rawVault, VAULT_KEY);
          const vaultMedia = Array.isArray(vaultData.driveMedia) ? vaultData.driveMedia : [];
          const vaultNews = Array.isArray(vaultData.driveNews) ? vaultData.driveNews : [];
          db.driveMedia = mergeById(db.driveMedia, vaultMedia);
          db.news = mergeById(db.news, vaultNews);
          console.log(`🔐 Şifreli Drive kasası çözüldü (${vaultMedia.length} medya, ${vaultNews.length} Drive haberi)`);
        }
      } catch (err) {
        console.warn('⚠️  Şifreli Drive kasası çözülemedi (anahtar uyuşmuyor olabilir):', err.message);
      }
    } else {
      console.log('🔒 Şifreli Drive kasası algılandı — çözmek için .env içine DATA_VAULT_KEY ekleyin (genel demo modu aktif)');
    }
  }

  return db;
}

// Her değişiklikte ilgili tabloyu kendi dosyasına yaz (2s debounce)
let writeTimer = null;
function saveDB(db) {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    if (VAULT_KEY) {
      const allNews = Array.isArray(db.news) ? db.news : [];
      const publicNews = allNews.filter((n) => !isDriveNews(n));
      const driveNews = allNews.filter((n) => isDriveNews(n));
      const driveMedia = Array.isArray(db.driveMedia) ? db.driveMedia : [];

      for (const [table, filePath] of Object.entries(FILES)) {
        try {
          if (table === 'news') {
            fs.writeFileSync(filePath, JSON.stringify(publicNews, null, 2), 'utf-8');
          } else if (table === 'driveMedia') {
            fs.writeFileSync(filePath, JSON.stringify([], null, 2), 'utf-8');
          } else if (db[table]) {
            fs.writeFileSync(filePath, JSON.stringify(db[table], null, 2), 'utf-8');
          }
        } catch (err) {
          console.error(`❌ ${table}.json yazılamadı:`, err.message);
        }
      }

      try {
        const encryptedPayload = encryptVault({ driveMedia, driveNews }, VAULT_KEY);
        fs.writeFileSync(VAULT_FILE, JSON.stringify(encryptedPayload, null, 2), 'utf-8');
        console.log('💾 Değişiklikler kaydedildi (Drive kasası AES-256-GCM ile şifrelendi)');
      } catch (err) {
        console.error('❌ driveVault.enc.json yazılamadı:', err.message);
      }
      return;
    }

    for (const [table, filePath] of Object.entries(FILES)) {
      if (db[table]) {
        try {
          fs.writeFileSync(filePath, JSON.stringify(db[table], null, 2), 'utf-8');
        } catch (err) {
          console.error(`❌ ${table}.json yazılamadı:`, err.message);
        }
      }
    }
    console.log('💾 Değişiklikler dosyalara kaydedildi');
  }, 2000);
}

// ─── Şifreli Google Refresh Token Deposu (gitignored) ───
function readGoogleTokenStore() {
  if (!TOKEN_ENCRYPTION_SECRET || !fs.existsSync(GOOGLE_TOKEN_FILE)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(GOOGLE_TOKEN_FILE, 'utf-8'));
    if (!raw || !raw.encrypted) return null;
    return decryptVault(raw, TOKEN_ENCRYPTION_SECRET);
  } catch (err) {
    console.warn('⚠️  Google token kasası okunamadı:', err.message);
    return null;
  }
}

function writeGoogleTokenStore(tokenObj) {
  if (!TOKEN_ENCRYPTION_SECRET) return false;
  const encrypted = encryptVault(tokenObj, TOKEN_ENCRYPTION_SECRET);
  fs.writeFileSync(GOOGLE_TOKEN_FILE, JSON.stringify(encrypted, null, 2), 'utf-8');
  return true;
}

function clearGoogleTokenStore() {
  try {
    if (fs.existsSync(GOOGLE_TOKEN_FILE)) fs.unlinkSync(GOOGLE_TOKEN_FILE);
  } catch {
    // ignore
  }
}

const server = jsonServer.create();
const router = jsonServer.router(loadDB());
const middlewares = jsonServer.defaults();

// Her yazma sonrası ayrı dosyalara kaydet
router.render = (req, res) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    saveDB(router.db.getState());
  }
  res.jsonp(res.locals.data);
};

server.use(middlewares);
server.use(jsonServer.bodyParser);

// ─── Google OAuth Backend Refresh Token Proxy ───────────
server.get('/google-auth/status', (_req, res) => {
  const backendEnabled = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
  const store = backendEnabled ? readGoogleTokenStore() : null;
  res.json({
    backendEnabled,
    hasRefreshToken: Boolean(store?.refresh_token),
    user: store?.user || null,
  });
});

server.post('/google-auth/exchange', async (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    return res.status(400).json({ error: 'backend_not_configured' });
  }
  const code = req.body?.code;
  if (!code) return res.status(400).json({ error: 'missing_code' });

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: 'postmessage',
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.status(400).json({ error: tokenData.error || 'exchange_failed', detail: tokenData.error_description });
    }

    let user = null;
    try {
      const uiRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (uiRes.ok) {
        const ui = await uiRes.json();
        user = { name: ui.name, email: ui.email, picture: ui.picture };
      }
    } catch {
      // userinfo opsiyonel
    }

    const existing = readGoogleTokenStore();
    const refreshToken = tokenData.refresh_token || existing?.refresh_token || '';
    if (refreshToken) {
      writeGoogleTokenStore({
        refresh_token: refreshToken,
        user: user || existing?.user || null,
        updatedAt: Date.now(),
      });
    }

    return res.json({
      access_token: tokenData.access_token,
      expires_in: tokenData.expires_in || 3600,
      user: user || existing?.user || null,
      hasRefreshToken: Boolean(refreshToken),
    });
  } catch (err) {
    console.error('❌ Google token exchange hatası:', err.message);
    return res.status(500).json({ error: 'exchange_exception' });
  }
});

server.post('/google-auth/refresh', async (_req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    return res.status(400).json({ error: 'backend_not_configured' });
  }
  const store = readGoogleTokenStore();
  if (!store?.refresh_token) {
    return res.status(401).json({ error: 'no_refresh_token' });
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: store.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      if (tokenData.error === 'invalid_grant') {
        clearGoogleTokenStore();
      }
      return res.status(401).json({ error: tokenData.error || 'refresh_failed' });
    }

    return res.json({
      access_token: tokenData.access_token,
      expires_in: tokenData.expires_in || 3600,
      user: store.user || null,
    });
  } catch (err) {
    console.error('❌ Google token refresh hatası:', err.message);
    return res.status(500).json({ error: 'refresh_exception' });
  }
});

server.post('/google-auth/revoke', async (_req, res) => {
  const store = readGoogleTokenStore();
  if (store?.refresh_token) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(store.refresh_token)}`, {
        method: 'POST',
      });
    } catch {
      // best-effort
    }
  }
  clearGoogleTokenStore();
  res.json({ ok: true });
});

server.use(router);
server.listen(3001, () => {
  console.log('🗄️  JSON Server → http://localhost:3001');
  console.log('   Tablolar:', Object.keys(FILES).join(', '));
  if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
    console.log('🔑 Google OAuth Backend Refresh Proxy aktif (sıfır popup otomatik yenileme)');
  }
});
