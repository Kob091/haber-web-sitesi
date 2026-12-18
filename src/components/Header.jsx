import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu, X, Search, User, LogOut, PenTool, Shield,
  ChevronDown, Clock, Settings, ChevronRight, Moon, Sun, LayoutGrid
} from 'lucide-react';
import { useCategories, usePublishedNews, useCurrentUser } from '../hooks/useDB';
import { useTheme } from '../hooks/useTheme';
import {
  getDisplayName,
  canAccessEditor,
  isPendingEditor,
  syncSessionStorage,
} from '../services/api.js';
import './Header.css';

function getInitials(user) {
  const source = (getDisplayName(user) || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toLocaleUpperCase('tr-TR');
  return source.slice(0, 2).toLocaleUpperCase('tr-TR');
}

function getRoleBadge(user) {
  if (!user) return { label: '', tone: '' };
  if (user.role === 'admin') return { label: 'Admin', tone: 'admin' };
  if (isPendingEditor(user)) return { label: 'Onay Bekliyor', tone: 'pending' };
  if (user.role === 'editor') return { label: 'Editör', tone: 'editor' };
  return { label: 'Okur', tone: 'user' };
}

const FALLBACK_THUMB = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=120&q=60';
const PRIMARY_NAV_IDS = ['guncel', 'asayis', 'ekonomi', 'spor'];

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const categories = useCategories();
  const publishedNews = usePublishedNews();
  const currentUser = useCurrentUser();
  const { isDark, toggleTheme } = useTheme();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef(null);
  const megaWrapRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
      if (megaWrapRef.current && !megaWrapRef.current.contains(e.target)) {
        setMegaMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setMobileMenuOpen(false);
        setProfileDrawerOpen(false);
        setMegaMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('tr-TR');
  const searchResults = normalizedQuery.length >= 2
    ? publishedNews
        .filter((n) =>
          n.title.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
          n.category?.toLocaleLowerCase('tr-TR').includes(normalizedQuery)
        )
        .slice(0, 5)
    : [];

  const handleLogout = () => {
    syncSessionStorage(null);
    setProfileDrawerOpen(false);
    setMobileMenuOpen(false);
    navigate('/');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchResults[0]) {
      navigate(searchResults[0].slug);
      setSearchQuery('');
      setSearchFocused(false);
      setMobileMenuOpen(false);
    }
  };

  const displayName = getDisplayName(currentUser);
  const roleBadge = getRoleBadge(currentUser);
  const hasEditorAccess = canAccessEditor(currentUser);
  const pendingEditor = isPendingEditor(currentUser);

  const primaryCategories = PRIMARY_NAV_IDS
    .map((id) => categories.find((c) => c.id === id))
    .filter(Boolean);
  const secondaryCategories = categories.filter((c) => !PRIMARY_NAV_IDS.includes(c.id));
  const isSecondaryActive = secondaryCategories.some((c) => location.pathname === c.path);
  const megaLatestNews = publishedNews.slice(0, 3);

  const getCategoryCount = (catId) =>
    publishedNews.filter((n) => n.categoryId === catId).length;

  return (
    <>
      <header className={`header ${isScrolled ? 'header-scrolled' : ''}`}>
        <div className="main-nav-container">
          <div className="container main-nav-inner">
            <div className="nav-brand-group">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Menüyü aç/kapat"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>

              <Link to="/" className="logo" onClick={() => setMobileMenuOpen(false)}>
                <span className="logo-mark" aria-hidden="true">H</span>
                <span className="logo-text">HABER<span className="text-primary">PORTALI</span></span>
              </Link>
            </div>

            <nav className="main-nav" aria-label="Ana kategoriler">
              <ul>
                {primaryCategories.map((cat) => {
                  const isActive = location.pathname === cat.path;
                  return (
                    <li key={cat.id}>
                      <Link
                        to={cat.path}
                        className={`nav-link ${isActive ? 'active' : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setMegaMenuOpen(false)}
                      >
                        {cat.title}
                      </Link>
                    </li>
                  );
                })}
                <li className="nav-mega-wrap" ref={megaWrapRef}>
                  <button
                    type="button"
                    className={`nav-more-btn ${megaMenuOpen || isSecondaryActive ? 'active' : ''}`}
                    onClick={() => setMegaMenuOpen((prev) => !prev)}
                    aria-expanded={megaMenuOpen}
                    aria-haspopup="true"
                  >
                    <LayoutGrid size={14} />
                    <span>Bölümler</span>
                    <ChevronDown size={14} className={`nav-more-chevron ${megaMenuOpen ? 'open' : ''}`} />
                  </button>

                  {megaMenuOpen && (
                    <div className="nav-mega-menu" role="menu">
                      <div className="mega-col-cats">
                        <div className="mega-col-heading">Diğer Bölümler</div>
                        <div className="mega-cat-grid">
                          {secondaryCategories.map((cat) => {
                            const isActive = location.pathname === cat.path;
                            return (
                              <Link
                                key={cat.id}
                                to={cat.path}
                                className={`mega-cat-item ${isActive ? 'active' : ''}`}
                                onClick={() => setMegaMenuOpen(false)}
                              >
                                <span className="mega-cat-dot" style={{ backgroundColor: cat.color || 'var(--primary-color)' }} />
                                <span className="mega-cat-name">{cat.title}</span>
                                <span className="mega-cat-count">{getCategoryCount(cat.id)}</span>
                              </Link>
                            );
                          })}
                        </div>

                        <div className="mega-col-heading mega-sub-heading">Ana Bölümler</div>
                        <div className="mega-cat-grid">
                          {primaryCategories.map((cat) => {
                            const isActive = location.pathname === cat.path;
                            return (
                              <Link
                                key={cat.id}
                                to={cat.path}
                                className={`mega-cat-item ${isActive ? 'active' : ''}`}
                                onClick={() => setMegaMenuOpen(false)}
                              >
                                <span className="mega-cat-dot" style={{ backgroundColor: cat.color || 'var(--primary-color)' }} />
                                <span className="mega-cat-name">{cat.title}</span>
                                <span className="mega-cat-count">{getCategoryCount(cat.id)}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mega-col-latest">
                        <div className="mega-col-heading">Son Eklenenler</div>
                        <div className="mega-latest-list">
                          {megaLatestNews.map((item) => (
                            <Link
                              key={item.id}
                              to={item.slug}
                              className="mega-latest-item"
                              onClick={() => setMegaMenuOpen(false)}
                            >
                              <img
                                src={item.image}
                                alt=""
                                className="mega-latest-thumb"
                                referrerPolicy="no-referrer"
                                onError={(e) => { e.target.src = FALLBACK_THUMB; }}
                              />
                              <div className="mega-latest-info">
                                <span className="mega-latest-cat">{item.category}</span>
                                <span className="mega-latest-title line-clamp-2">{item.title}</span>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              </ul>
            </nav>

            <div className="nav-right-group">
              <div className="search-bar-wrap hide-on-mobile" ref={searchWrapRef}>
                <form className={`nav-search-box ${searchFocused ? 'focused' : ''}`} onSubmit={handleSearchSubmit}>
                  <Search size={15} className="nav-search-icon" />
                  <input
                    type="text"
                    placeholder="Haber ara..."
                    className="nav-search-input"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Haber ara"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="nav-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Aramayı temizle"
                    >
                      <X size={13} />
                    </button>
                  )}
                </form>

                {searchFocused && normalizedQuery.length >= 2 && (
                  <div className="header-search-dropdown" role="listbox">
                    {searchResults.length > 0 ? (
                      searchResults.map((item) => (
                        <Link
                          key={item.id}
                          to={item.slug}
                          className="search-result-item"
                          onClick={() => {
                            setSearchQuery('');
                            setSearchFocused(false);
                          }}
                        >
                          <img
                            src={item.image}
                            alt=""
                            className="search-result-thumb"
                            referrerPolicy="no-referrer"
                            onError={(e) => { e.target.src = FALLBACK_THUMB; }}
                          />
                          <div className="search-result-info">
                            <span className="search-result-cat">{item.category}</span>
                            <span className="search-result-title line-clamp-2">{item.title}</span>
                          </div>
                        </Link>
                      ))
                    ) : (
                      <div className="search-result-empty">&ldquo;{searchQuery}&rdquo; için haber bulunamadı</div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="nav-theme-toggle"
                onClick={toggleTheme}
                aria-label={isDark ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
                title={isDark ? 'Aydınlık Mod' : 'Karanlık Mod'}
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              {currentUser ? (
                <button
                  type="button"
                  className="nav-profile-trigger"
                  onClick={() => setProfileDrawerOpen(true)}
                  aria-label="Profil çekmecesini aç"
                  aria-expanded={profileDrawerOpen}
                >
                  <span className="nav-profile-avatar">
                    {currentUser.avatar ? (
                      <img src={currentUser.avatar} alt={displayName} />
                    ) : (
                      getInitials(currentUser)
                    )}
                  </span>
                  <span className="nav-profile-name hide-on-mobile">{displayName}</span>
                  <ChevronDown size={14} className="nav-profile-chevron hide-on-mobile" />
                </button>
              ) : (
                <Link to="/login" className="nav-login-btn">
                  <User size={15} />
                  <span>Giriş Yap</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Mobil Çekmece Menü */}
        {mobileMenuOpen && (
          <div className="mobile-nav-drawer">
            <div className="container mobile-drawer-inner">
              <form className="mobile-search-form" onSubmit={handleSearchSubmit}>
                <Search size={16} className="nav-search-icon" />
                <input
                  type="text"
                  placeholder="Haber ara..."
                  className="mobile-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </form>

              {normalizedQuery.length >= 2 && (
                <div className="mobile-search-results">
                  {searchResults.length > 0 ? (
                    searchResults.map((item) => (
                      <Link
                        key={item.id}
                        to={item.slug}
                        className="mobile-nav-link"
                        onClick={() => {
                          setSearchQuery('');
                          setMobileMenuOpen(false);
                        }}
                      >
                        {item.title}
                      </Link>
                    ))
                  ) : (
                    <div className="search-result-empty">Sonuç bulunamadı</div>
                  )}
                </div>
              )}

              <nav className="mobile-cat-list" aria-label="Mobil kategoriler">
                {categories.map((cat) => {
                  const isActive = location.pathname === cat.path;
                  return (
                    <Link
                      key={cat.id}
                      to={cat.path}
                      className={`mobile-nav-link ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {cat.title}
                    </Link>
                  );
                })}
              </nav>

              <div className="mobile-drawer-footer">
                <button
                type="button"
                className="nav-theme-toggle"
                onClick={toggleTheme}
                aria-label={isDark ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
                title={isDark ? 'Aydınlık Mod' : 'Karanlık Mod'}
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              {currentUser ? (
                  <button
                    type="button"
                    className="mobile-action-btn primary"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setProfileDrawerOpen(true);
                    }}
                  >
                    <User size={15} /> {displayName}
                  </button>
                ) : (
                  <Link to="/login" className="mobile-action-btn primary" onClick={() => setMobileMenuOpen(false)}>
                    <User size={15} /> Giriş / Üye Ol
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Sağdan Açılan Çekmeceli Profil */}
      {profileDrawerOpen && currentUser && (
        <div
          className="profile-drawer-backdrop"
          onClick={() => setProfileDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Profil menüsü"
        >
          <aside className="profile-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="profile-drawer-head">
              <h3>Hesabım</h3>
              <button
                type="button"
                className="profile-drawer-close"
                onClick={() => setProfileDrawerOpen(false)}
                aria-label="Profil çekmecesini kapat"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-drawer-card">
              <div className="profile-drawer-avatar">
                {currentUser.avatar ? (
                  <img src={currentUser.avatar} alt={displayName} />
                ) : (
                  <span>{getInitials(currentUser)}</span>
                )}
              </div>
              <div className="profile-drawer-meta">
                <h4>{displayName}</h4>
                {currentUser.nickname?.trim() && currentUser.name?.trim() && (
                  <span className="drawer-real-name">{currentUser.name}</span>
                )}
                <span className="drawer-email">{currentUser.email}</span>
                <span className={`drawer-role-badge ${roleBadge.tone}`}>
                  {currentUser.role === 'admin' && <Shield size={12} />}
                  {currentUser.role === 'editor' && !pendingEditor && <PenTool size={12} />}
                  {pendingEditor && <Clock size={12} />}
                  {currentUser.role === 'user' && <User size={12} />}
                  {roleBadge.label}
                </span>
              </div>
            </div>

            {pendingEditor && (
              <div className="profile-drawer-pending">
                <Clock size={16} />
                <span>Editörlük başvurunuz yönetici onayı bekliyor. Onaylandığında Editör Paneli burada aktif olacak.</span>
              </div>
            )}

            <nav className="profile-drawer-nav">
              <Link
                to="/profil"
                className={`drawer-nav-item ${location.pathname === '/profil' ? 'active' : ''}`}
                onClick={() => setProfileDrawerOpen(false)}
              >
                <span className="drawer-nav-left"><Settings size={17} /> Profili Düzenle</span>
                <ChevronRight size={15} />
              </Link>

              {hasEditorAccess && (
                <Link
                  to="/editor"
                  className={`drawer-nav-item ${location.pathname === '/editor' ? 'active' : ''}`}
                  onClick={() => setProfileDrawerOpen(false)}
                >
                  <span className="drawer-nav-left"><PenTool size={17} /> Editör Paneli</span>
                  <ChevronRight size={15} />
                </Link>
              )}

              {currentUser.role === 'admin' && (
                <Link
                  to="/system-console"
                  className="drawer-nav-item admin-item"
                  onClick={() => setProfileDrawerOpen(false)}
                >
                  <span className="drawer-nav-left"><Shield size={17} /> Sistem Konsolu</span>
                  <ChevronRight size={15} />
                </Link>
              )}
            </nav>

            <div className="profile-drawer-footer">
              <button type="button" className="drawer-logout-btn" onClick={handleLogout}>
                <LogOut size={16} /> Çıkış Yap
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};

export default Header;
