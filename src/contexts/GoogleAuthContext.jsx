// =============================================
// Google Auth Context — Haber Portalı
// =============================================
// Google Drive medya & yedekleme için OAuth 2.0 bağlantısı.
// 1. GOOGLE_CLIENT_SECRET (.env) tanımlıysa server.cjs üzerinden
//    Authorization Code Flow + AES-256-GCM şifreli refresh_token ile
//    arka planda SIFIR POPUP otomatik token yenileme çalışır.
// 2. GOOGLE_CLIENT_SECRET yoksa tarayıcı içi standart GIS akışına düşer.
// 3. Google GIS SDK ve popup yalnızca Admin Panelinde (/system-console)
//    ve yalnızca kullanıcı butona tıkladığında açılır.
// =============================================
import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { clearSavedMediaFolder } from '../services/googleDrive';

const GoogleAuthContext = createContext(null);

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const CODE_SCOPES = `${DRIVE_SCOPE} openid email profile`;
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const ADMIN_PATH = '/system-console';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'haberportali_google_access_token',
  USER: 'haberportali_google_user',
  EXPIRES_AT: 'haberportali_google_token_expires_at',
  HAS_GRANTED: 'haberportali_google_has_granted',
};

let gisLoadPromise = null;

function isOnAdminConsole() {
  return typeof window !== 'undefined' && window.location.pathname === ADMIN_PATH;
}

function loadGoogleGsiScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.oauth2) return Promise.resolve(true);
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      const check = setInterval(() => {
        if (window.google?.accounts?.oauth2) {
          clearInterval(check);
          resolve(true);
        }
      }, 100);
      setTimeout(() => {
        clearInterval(check);
        resolve(Boolean(window.google?.accounts?.oauth2));
      }, 10000);
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.oauth2));
    script.onerror = () => {
      gisLoadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function readSavedSession() {
  try {
    const hasGranted = localStorage.getItem(STORAGE_KEYS.HAS_GRANTED);
    const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
    const savedToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const expiresAt = parseInt(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) || '0', 10);
    if (!hasGranted || !savedUser) {
      return { isConnected: false, user: null, accessToken: null, expired: false };
    }
    const expired = !savedToken || Date.now() >= (expiresAt - 60000);
    return {
      isConnected: true,
      user: JSON.parse(savedUser),
      accessToken: savedToken || null,
      expired,
    };
  } catch {
    return { isConnected: false, user: null, accessToken: null, expired: false };
  }
}

export function GoogleAuthProvider({ children }) {
  const [isConnected, setIsConnected] = useState(() => readSavedSession().isConnected);
  const [user, setUser] = useState(() => readSavedSession().user);
  const [accessToken, setAccessToken] = useState(() => readSavedSession().accessToken);
  const [isLoading, setIsLoading] = useState(false);
  const [tokenRenewalNeeded, setTokenRenewalNeeded] = useState(() => readSavedSession().expired);
  const [backendRefreshEnabled, setBackendRefreshEnabled] = useState(false);
  const [hasBackendRefreshToken, setHasBackendRefreshToken] = useState(false);

  const tokenClientRef = useRef(null);
  const codeClientRef = useRef(null);
  const expiryTimerRef = useRef(null);
  const refreshPromiseRef = useRef(null);
  const hasBackendRefreshRef = useRef(false);
  const isConfigured = Boolean(CLIENT_ID);

  useEffect(() => {
    hasBackendRefreshRef.current = hasBackendRefreshToken;
  }, [hasBackendRefreshToken]);

  const isTokenValid = useCallback(() => {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const expiresAt = parseInt(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) || '0', 10);
    if (!token || !expiresAt) return false;
    return Date.now() < (expiresAt - 60000);
  }, []);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const applyNewSession = useCallback((token, expiresInSec, userData) => {
    const expiresAtMs = Date.now() + (expiresInSec || 3600) * 1000;
    setAccessToken(token);
    setTokenRenewalNeeded(false);
    setIsConnected(true);
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, token);
    localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, expiresAtMs.toString());
    localStorage.setItem(STORAGE_KEYS.HAS_GRANTED, 'true');
    if (userData) {
      setUser(userData);
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData));
    }
    return token;
  }, []);

  // ─── BACKEND REFRESH TOKEN İLE SESSİZ YENİLEME (0 POPUP) ──

  const refreshViaBackend = useCallback(async () => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    refreshPromiseRef.current = (async () => {
      try {
        const res = await fetch('/api/google-auth/refresh', { method: 'POST' });
        if (!res.ok) {
          if (res.status === 401) {
            setHasBackendRefreshToken(false);
            hasBackendRefreshRef.current = false;
            setTokenRenewalNeeded(true);
          }
          return null;
        }
        const data = await res.json();
        if (!data?.access_token) return null;
        return applyNewSession(data.access_token, data.expires_in, data.user);
      } catch {
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    return refreshPromiseRef.current;
  }, [applyNewSession]);

  const markTokenExpired = useCallback(() => {
    clearExpiryTimer();
    if (hasBackendRefreshRef.current) {
      refreshViaBackend();
    } else {
      setTokenRenewalNeeded(true);
    }
  }, [clearExpiryTimer, refreshViaBackend]);

  // ─── BACKEND DURUM KONTROLÜ (POPUP AÇMAZ) ──────────────

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/google-auth/status');
        if (!res.ok || cancelled) return;
        const status = await res.json();
        if (cancelled) return;
        setBackendRefreshEnabled(Boolean(status.backendEnabled));
        setHasBackendRefreshToken(Boolean(status.hasRefreshToken));
        hasBackendRefreshRef.current = Boolean(status.hasRefreshToken);

        if (status.hasRefreshToken) {
          if (status.user) {
            setUser(status.user);
            setIsConnected(true);
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(status.user));
            localStorage.setItem(STORAGE_KEYS.HAS_GRANTED, 'true');
          }
          // Mevcut yerel token yoksa veya süresi dolduysa sessizce arka planda yenile (0 popup)
          if (!isTokenValid()) {
            await refreshViaBackend();
          }
        }
      } catch {
        // Backend çevrimdışıysa sessizce frontend modunda devam et
      }
    })();
    return () => { cancelled = true; };
  }, [isTokenValid, refreshViaBackend]);

  // ─── TOKEN SÜRE TAKİBİ ─────────────────────────────────

  useEffect(() => {
    if (!isConnected || !CLIENT_ID) return;
    clearExpiryTimer();

    const expiresAt = parseInt(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) || '0', 10);
    // Backend refresh varsa süreden 3 dk önce sessizce yenile; yoksa 1 dk önce uyarı göster
    const leadMs = hasBackendRefreshToken ? 180000 : 60000;
    const remainingMs = expiresAt - Date.now() - leadMs;

    if (remainingMs > 0) {
      expiryTimerRef.current = setTimeout(() => {
        if (hasBackendRefreshRef.current) {
          refreshViaBackend();
        } else {
          setTokenRenewalNeeded(true);
        }
      }, remainingMs);
    }

    return () => clearExpiryTimer();
  }, [isConnected, accessToken, hasBackendRefreshToken, clearExpiryTimer, refreshViaBackend]);

  // ─── STANDART IMPLICIT TOKEN CALLBACK (FALLBACK) ───────

  const handleTokenResponse = useCallback(async (response) => {
    if (response.error) {
      console.error('Google Auth hatası:', response.error);
      setIsLoading(false);
      return;
    }

    const token = response.access_token;
    const expiresIn = response.expires_in || 3600;
    let userData = null;

    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const userInfo = await userInfoRes.json();
      userData = {
        name: userInfo.name,
        email: userInfo.email,
        picture: userInfo.picture,
      };
    } catch (err) {
      console.error('Kullanıcı bilgisi alınamadı:', err);
    }

    applyNewSession(token, expiresIn, userData);
    setIsLoading(false);
  }, [applyNewSession]);

  // ─── AUTHORIZATION CODE CALLBACK (BACKEND REFRESH) ─────

  const handleCodeResponse = useCallback(async (response) => {
    if (response.error || !response.code) {
      console.error('Google Code Auth hatası:', response.error);
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/google-auth/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: response.code }),
      });
      const data = await res.json();
      if (!res.ok || !data?.access_token) {
        console.error('Backend token takası başarısız:', data);
        setIsLoading(false);
        return;
      }

      setHasBackendRefreshToken(Boolean(data.hasRefreshToken));
      hasBackendRefreshRef.current = Boolean(data.hasRefreshToken);
      applyNewSession(data.access_token, data.expires_in, data.user);
    } catch (err) {
      console.error('Token exchange istisnası:', err);
    } finally {
      setIsLoading(false);
    }
  }, [applyNewSession]);

  // ─── ADMIN PANELİ İÇİN ON-DEMAND GIS CLIENTS ───────────

  const ensureAdminTokenClient = useCallback(async () => {
    if (!CLIENT_ID || !isOnAdminConsole()) return null;
    if (tokenClientRef.current) return tokenClientRef.current;

    const loaded = await loadGoogleGsiScript();
    if (!loaded || !window.google?.accounts?.oauth2) return null;

    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: handleTokenResponse,
      error_callback: () => setIsLoading(false),
    });
    tokenClientRef.current = client;
    return client;
  }, [handleTokenResponse]);

  const ensureAdminCodeClient = useCallback(async () => {
    if (!CLIENT_ID || !isOnAdminConsole()) return null;
    if (codeClientRef.current) return codeClientRef.current;

    const loaded = await loadGoogleGsiScript();
    if (!loaded || !window.google?.accounts?.oauth2) return null;

    const client = window.google.accounts.oauth2.initCodeClient({
      client_id: CLIENT_ID,
      scope: CODE_SCOPES,
      ux_mode: 'popup',
      callback: handleCodeResponse,
      error_callback: () => setIsLoading(false),
    });
    codeClientRef.current = client;
    return client;
  }, [handleCodeResponse]);

  const prepareAdminDriveAuth = useCallback(() => {
    if (!CLIENT_ID || !isOnAdminConsole()) return;
    if (backendRefreshEnabled) {
      ensureAdminCodeClient();
    } else {
      ensureAdminTokenClient();
    }
  }, [backendRefreshEnabled, ensureAdminCodeClient, ensureAdminTokenClient]);

  // ─── GEÇERLİ TOKEN AL (ASLA POPUP AÇMAZ) ───────────────

  const getValidToken = useCallback(async () => {
    const currentToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const expiresAt = parseInt(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) || '0', 10);

    if (currentToken && Date.now() < (expiresAt - 60000)) {
      return currentToken;
    }

    // Backend refresh_token aktifse tamamen sessizce yenile (0 popup)
    if (hasBackendRefreshRef.current) {
      const refreshed = await refreshViaBackend();
      if (refreshed) return refreshed;
    }

    if (localStorage.getItem(STORAGE_KEYS.HAS_GRANTED)) {
      setTokenRenewalNeeded(true);
    }
    return null;
  }, [refreshViaBackend]);

  // ─── GOOGLE İLE BAĞLAN (YALNIZCA ADMİN PANELİNDEN) ─────

  const connectGoogle = useCallback(async () => {
    if (!isOnAdminConsole()) {
      console.warn('Google Drive bağlantısı yalnızca Admin Panelinden (/system-console) başlatılabilir.');
      return;
    }
    if (!CLIENT_ID) return;
    setIsLoading(true);
    setTokenRenewalNeeded(false);

    if (backendRefreshEnabled) {
      const codeClient = await ensureAdminCodeClient();
      if (!codeClient) {
        setIsLoading(false);
        return;
      }
      codeClient.requestCode();
      return;
    }

    const client = await ensureAdminTokenClient();
    if (!client) {
      setIsLoading(false);
      return;
    }
    client.requestAccessToken({ prompt: 'consent' });
  }, [backendRefreshEnabled, ensureAdminCodeClient, ensureAdminTokenClient]);

  // ─── OTURUMU YENİLE (ÖNCE BACKEND 0-POPUP, SONRA FALLBACK) ─

  const renewSession = useCallback(async () => {
    if (!isOnAdminConsole()) return;
    if (!CLIENT_ID) return;

    setTokenRenewalNeeded(false);
    setIsLoading(true);

    if (hasBackendRefreshRef.current) {
      const refreshed = await refreshViaBackend();
      if (refreshed) {
        setIsLoading(false);
        return;
      }
    }

    if (backendRefreshEnabled) {
      const codeClient = await ensureAdminCodeClient();
      if (!codeClient) {
        setIsLoading(false);
        return;
      }
      codeClient.requestCode();
      return;
    }

    const client = await ensureAdminTokenClient();
    if (!client) {
      setIsLoading(false);
      return;
    }
    client.requestAccessToken({
      prompt: '',
      ...(user?.email ? { hint: user.email } : {}),
    });
  }, [backendRefreshEnabled, ensureAdminCodeClient, ensureAdminTokenClient, refreshViaBackend, user]);

  // ─── BAĞLANTIYI KES ────────────────────────────────────

  const disconnectGoogle = useCallback(async () => {
    clearExpiryTimer();
    if (accessToken) {
      window.google?.accounts?.oauth2?.revoke?.(accessToken);
    }
    try {
      await fetch('/api/google-auth/revoke', { method: 'POST' });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    setIsConnected(false);
    setHasBackendRefreshToken(false);
    hasBackendRefreshRef.current = false;
    setTokenRenewalNeeded(false);
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
    localStorage.removeItem(STORAGE_KEYS.HAS_GRANTED);
    clearSavedMediaFolder();
  }, [accessToken, clearExpiryTimer]);

  const value = {
    isConfigured,
    isConnected,
    user,
    accessToken,
    isLoading,
    tokenRenewalNeeded,
    backendRefreshEnabled,
    hasBackendRefreshToken,
    prepareAdminDriveAuth,
    connectGoogle,
    disconnectGoogle,
    renewSession,
    markTokenExpired,
    isTokenValid,
    getValidToken,
  };

  return (
    <GoogleAuthContext.Provider value={value}>
      {children}
    </GoogleAuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGoogleAuth() {
  const context = useContext(GoogleAuthContext);
  if (!context) {
    throw new Error('useGoogleAuth must be used within a GoogleAuthProvider');
  }
  return context;
}

export default GoogleAuthContext;
