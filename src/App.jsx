import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { Wrench, Shield, LogIn } from 'lucide-react';
import { GoogleAuthProvider } from './contexts/GoogleAuthContext';
import { useSettings, useCurrentUser } from './hooks/useDB';
import { useTheme } from './hooks/useTheme';
import BackgroundDriveSync from './components/BackgroundDriveSync';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import Login from './pages/Login';
import NewsDetail from './pages/NewsDetail';
import Category from './pages/Category';
import Tag from './pages/Tag';
import DraftPreview from './pages/DraftPreview';
import Profile from './pages/Profile';
import WidgetManager from './components/WidgetManager';

const Editor = lazy(() => import('./pages/Editor'));
const SecretAdmin = lazy(() => import('./pages/SecretAdmin'));

function adjustHexColor(hex, delta) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return hex;
  const clamp = (n) => Math.max(0, Math.min(255, n));
  const r = clamp(parseInt(hex.slice(1, 3), 16) + delta);
  const g = clamp(parseInt(hex.slice(3, 5), 16) + delta);
  const b = clamp(parseInt(hex.slice(5, 7), 16) + delta);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// Canlı Site Ayarları (Tema Rengi + Site Başlığı + Karanlık Mod uyumu)
const SiteRuntimeEffects = () => {
  const settings = useSettings();
  const { isDark } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    if (!isDark && settings?.themeColor && /^#[0-9a-fA-F]{6}$/.test(settings.themeColor)) {
      root.style.setProperty('--primary-color', settings.themeColor);
      root.style.setProperty('--primary-light', adjustHexColor(settings.themeColor, 26));
      root.style.setProperty('--primary-dark', adjustHexColor(settings.themeColor, -24));
    } else {
      root.style.removeProperty('--primary-color');
      root.style.removeProperty('--primary-light');
      root.style.removeProperty('--primary-dark');
    }
  }, [settings?.themeColor, isDark]);

  useEffect(() => {
    if (settings?.siteTitle) {
      document.title = `${settings.siteTitle} — Modern Haber Sitesi & CMS`;
    }
  }, [settings?.siteTitle]);

  return null;
};

// Kısayol: Ctrl+Shift+K ile Sistem Konsoluna yönlendirme
const KonamiRedirect = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigate('/system-console');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);

  return null;
};

// Layout wrapper — sistem konsolu ve bakım modu yönetimi
const Layout = ({ children }) => {
  const location = useLocation();
  const settings = useSettings();
  const currentUser = useCurrentUser();

  const isSecretPanel = location.pathname === '/system-console';
  const isLoginPage = location.pathname === '/login';
  const isAdmin = currentUser?.role === 'admin';
  const maintenanceActive = Boolean(settings?.maintenanceMode);

  if (isSecretPanel) {
    return <>{children}</>;
  }

  if (maintenanceActive && !isAdmin && !isLoginPage) {
    return (
      <div className="maintenance-screen">
        <div className="maintenance-card">
          <div className="maintenance-icon">
            <Wrench size={30} />
          </div>
          <h1>{settings?.siteTitle || 'Haber Portalı'} Bakım Modunda</h1>
          <p>
            Daha hızlı ve güncel bir yayın deneyimi için planlı sistem bakımı yapıyoruz.
            Kısa süre içinde tekrar yayındayız.
          </p>
          <div className="maintenance-actions">
            <Link to="/login" className="maintenance-link">
              <LogIn size={15} /> Yönetici Girişi
            </Link>
            <Link to="/system-console" className="maintenance-link">
              <Shield size={15} /> Sistem Konsolu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {maintenanceActive && isAdmin && (
        <div className="maintenance-admin-bar">
          <span>⚠️ Bakım Modu aktif — site yalnızca yöneticilere açık.</span>
          <Link to="/system-console">Sistem Konsolundan Kapat</Link>
        </div>
      )}
      <Header />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        {children}
      </div>
      <Footer />
      <WidgetManager />
    </div>
  );
};

const PageLoader = () => (
  <div className="container mt-xl text-center" style={{ padding: '4rem 1rem', color: 'var(--text-secondary)' }}>
    Yükleniyor...
  </div>
);

function App() {
  return (
    <GoogleAuthProvider>
      <Router>
        <SiteRuntimeEffects />
        <BackgroundDriveSync />
        <KonamiRedirect />
        <Layout>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/"                     element={<Home />} />
              <Route path="/login"                element={<Login />} />
              <Route path="/profil"               element={<Profile />} />
              <Route path="/editor"               element={<Editor />} />
              <Route path="/haber/:slug"          element={<NewsDetail />} />
              <Route path="/kategori/:categoryId" element={<Category />} />
              <Route path="/etiket/:tag"          element={<Tag />} />
              <Route path="/taslak-onizleme/:id"  element={<DraftPreview />} />
              <Route path="/system-console"       element={<SecretAdmin />} />
              <Route path="*"                     element={<Home />} />
            </Routes>
          </Suspense>
        </Layout>
      </Router>
    </GoogleAuthProvider>
  );
}

export default App;
