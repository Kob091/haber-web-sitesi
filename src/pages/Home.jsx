import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ChevronRight, TrendingUp, Newspaper, Eye, ExternalLink, ChevronDown, Play } from 'lucide-react';
import MainSlider from '../components/MainSlider';
import QuickViewModal from '../components/QuickViewModal';
import { usePublishedNews, useNewsByCategory, useLatestNews } from '../hooks/useDB';
import { categories, authors } from '../data/lookups';
import './Home.css';

/* ------------------------------------------------------------------ */
/* Yardımcı bileşenler                                                  */
/* ------------------------------------------------------------------ */

const hasVideoMedia = (news) => Array.isArray(news?.media) && news.media.some(m => m.type === 'video');

const CategoryBadge = ({ category, color }) => (
  <span className="cat-badge" style={{ backgroundColor: color || 'var(--primary-color)' }}>
    {category}
  </span>
);

const SectionHeader = ({ title, link, icon }) => (
  <div className="section-header">
    <h2 className="section-title">
      {icon}
      {title}
    </h2>
    {link && (
      <Link to={link} className="section-more">
        Tümünü Gör <ChevronRight size={16} />
      </Link>
    )}
  </div>
);

/* ------------------------------------------------------------------ */
/* Bento Kart Bileşenleri                                               */
/* ------------------------------------------------------------------ */

const openQuickViewIfPlainClick = (e, news, onQuickView) => {
  if (!onQuickView) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  onQuickView(news);
};

/* Featured kart — resim üzerinde dark overlay ile başlık */
const BentoCardFeatured = ({ news, className = '', onQuickView }) => {
  const cat = categories.find(c => c.id === news.categoryId);
  return (
    <Link
      to={news.slug}
      className={`bento-card-featured ${className}`}
      onClick={(e) => openQuickViewIfPlainClick(e, news, onQuickView)}
    >
      <div className="card-img-wrap">
        <img src={news.image} alt={news.title} loading="lazy" referrerPolicy="no-referrer"
          onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=60'; }} />
        <CategoryBadge category={news.category} color={cat?.color} />
      </div>
      <div className="bento-overlay" />
      <div className="bento-card-body">
        <h3 className="bento-card-title line-clamp-2">{news.title}</h3>
        <p className="bento-card-summary line-clamp-2">{news.summary}</p>
        <div className="card-meta">
          <Clock size={13} />
          <span>{news.date} – {news.time}</span>
        </div>
      </div>
    </Link>
  );
};

/* Standard kart — beyaz arka planlı, resim üst kısımda */
const BentoCardStandard = ({ news, className = '', onQuickView }) => {
  const cat = categories.find(c => c.id === news.categoryId);
  return (
    <Link
      to={news.slug}
      className={`bento-card-standard ${className}`}
      onClick={(e) => openQuickViewIfPlainClick(e, news, onQuickView)}
    >
      <div className="card-img-wrap">
        <img src={news.image} alt={news.title} loading="lazy" referrerPolicy="no-referrer"
          onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=60'; }} />
        <CategoryBadge category={news.category} color={cat?.color} />
      </div>
      <div className="card-body">
        <h3 className="card-title line-clamp-2">{news.title}</h3>
        <p className="card-summary line-clamp-2">{news.summary}</p>
        <div className="card-meta">
          <Clock size={13} />
          <span>{news.date} – {news.time}</span>
        </div>
      </div>
    </Link>
  );
};

/* Compact kart — yatay, küçük resim + başlık */
const BentoCardCompact = ({ news, className = '', onQuickView }) => {
  const cat = categories.find(c => c.id === news.categoryId);
  const views = ((news.id * 137 + 500) % 5000) + 500;
  return (
    <Link
      to={news.slug}
      className={`bento-card-compact ${className}`}
      onClick={(e) => openQuickViewIfPlainClick(e, news, onQuickView)}
    >
      <div className="compact-img">
        <img src={news.image} alt={news.title} loading="lazy" referrerPolicy="no-referrer"
          onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=60'; }} />
        {hasVideoMedia(news) && (
          <span className="video-thumb-badge"><Play size={10} fill="currentColor" /> Video</span>
        )}
      </div>
      <div className="compact-body">
        <CategoryBadge category={news.category} color={cat?.color} />
        <h4 className="compact-title line-clamp-2">{news.title}</h4>
        <div className="card-meta">
          <Clock size={12} />
          <span>{news.date}</span>
          <span className="meta-dot">·</span>
          <Eye size={12} />
          <span>{views}</span>
        </div>
      </div>
    </Link>
  );
};

/* Küçük kart (hero sidebar) */
const NewsCardSmall = ({ news, onQuickView }) => {
  const cat = categories.find(c => c.id === news.categoryId);
  return (
    <Link
      to={news.slug}
      className="news-card-sm"
      onClick={(e) => openQuickViewIfPlainClick(e, news, onQuickView)}
    >
      <div className="sm-img-wrap">
        <img src={news.image} alt={news.title} loading="lazy" referrerPolicy="no-referrer"
          onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=60'; }} />
        {hasVideoMedia(news) && (
          <span className="video-thumb-badge"><Play size={10} fill="currentColor" /></span>
        )}
      </div>
      <div className="sm-body">
        <CategoryBadge category={news.category} color={cat?.color} />
        <h4 className="sm-title line-clamp-2">{news.title}</h4>
        <div className="card-meta">
          <Clock size={12} />
          <span>{news.time}</span>
        </div>
      </div>
    </Link>
  );
};

/* Sponsorlu içerik kartı */
const SponsoredCard = ({ className = '' }) => (
  <div className={`sponsored-card ${className}`}>
    <div className="sponsored-badge">Sponsorlu İçerik</div>
    <div className="sponsored-img-wrap">
      <img
        src="https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=400&q=80"
        alt="Sponsorlu"
        loading="lazy"
      />
    </div>
    <div className="sponsored-body">
      <h4 className="sponsored-title">
        Aydın'da Yeni Konut Projesi: Erken Kayıt Fırsatlarını Kaçırmayın
      </h4>
      <p className="sponsored-desc line-clamp-2">
        Modern mimarisiyle Aydın'ın en prestijli lokasyonunda yaşam başlıyor.
        %0 peşinat ve 120 ay vade ile hayalinizdeki eve kavuşun.
      </p>
      <span className="sponsored-link flex items-center gap-xs">
        Detaylı Bilgi <ExternalLink size={14} />
      </span>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Ana sayfa                                                            */
/* ------------------------------------------------------------------ */
const Home = () => {
  // DB'den veri çek (yayında olanlar)
  const allNews  = usePublishedNews();
  const latest   = useLatestNews(8);
  const guncel   = useNewsByCategory('guncel');
  const asayis   = useNewsByCategory('asayis');
  const spor     = useNewsByCategory('spor');
  const ekonomi  = useNewsByCategory('ekonomi');
  const siyaset  = useNewsByCategory('siyaset');

  // Hızlı Önizleme (Quick View) modalı
  const [quickViewNews, setQuickViewNews] = useState(null);

  // Sonsuz kaydırma
  const [loadCount, setLoadCount] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const loadMore = useCallback(() => {
    setIsLoading(true);
    setTimeout(() => {
      setLoadCount(prev => prev + 1);
      setIsLoading(false);
    }, 800);
  }, []);

  // Her batch için sabit bir slice alıyoruz (Math.random yok)
  const batchSize = 4;
  const infiniteNews = allNews.slice(0, loadCount * batchSize).map((n, i) => ({
    ...n,
    _key: `${n.id}-${i}`,
  }));

  return (
    <main className="main-content">
      {/* ═══════════════════════════════════════════════════════
          HERO — Manşet Slider + Yan Haber Kartları
          ═══════════════════════════════════════════════════════ */}
      <section className="hero-section">
        <div className="container">
          <div className="hero-bento">
            <div className="hero-main">
              <MainSlider onQuickView={setQuickViewNews} />
            </div>
            <div className="hero-side-card">
              {latest.slice(0, 4).map(news => (
                <NewsCardSmall key={news.id} news={news} onQuickView={setQuickViewNews} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          GÜNCEL + SPONSORLU — Bento Grid
          İlk haber büyük featured, diğerleri standard + sponsorlu kart
          ═══════════════════════════════════════════════════════ */}
      <section className="bento-section">
        <div className="container">
          <SectionHeader title="Güncel" link="/kategori/guncel" icon={<TrendingUp size={20} />} />
          <div className="bento-grid">
            {guncel[0] && (
              <BentoCardFeatured news={guncel[0]} className="bento-span-2c" onQuickView={setQuickViewNews} />
            )}
            {guncel[1] && (
              <BentoCardStandard news={guncel[1]} onQuickView={setQuickViewNews} />
            )}
            <SponsoredCard />
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          ASAYİŞ — Bento Grid
          İlk haber büyük (2 sütun), diğerleri compact
          ═══════════════════════════════════════════════════════ */}
      <section className="bento-section">
        <div className="container">
          <SectionHeader title="Asayiş" link="/kategori/asayis" />
          <div className="bento-grid">
            {asayis[0] && (
              <BentoCardFeatured news={asayis[0]} className="bento-span-2c" onQuickView={setQuickViewNews} />
            )}
            {asayis.slice(1, 3).map(news => (
              <BentoCardCompact key={news.id} news={news} onQuickView={setQuickViewNews} />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          SPOR — Bento Grid
          İlk haber büyük featured, diğerleri standard
          ═══════════════════════════════════════════════════════ */}
      <section className="category-section spor-bg">
        <div className="container">
          <SectionHeader title="Spor" link="/kategori/spor" />
          <div className="bento-grid">
            {spor[0] && (
              <BentoCardFeatured news={spor[0]} className="bento-span-2c2r" onQuickView={setQuickViewNews} />
            )}
            {spor.slice(1, 3).map(news => (
              <BentoCardStandard key={news.id} news={news} onQuickView={setQuickViewNews} />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          EKONOMİ + SİYASET — Bento Grid (tek grid'de birleşik)
          ═══════════════════════════════════════════════════════ */}
      <section className="bento-section">
        <div className="container">
          <SectionHeader title="Ekonomi & Siyaset" />
          <div className="bento-grid">
            {ekonomi[0] && (
              <BentoCardFeatured news={ekonomi[0]} className="bento-span-2c" onQuickView={setQuickViewNews} />
            )}
            {siyaset[0] && (
              <BentoCardFeatured news={siyaset[0]} className="bento-span-2c" onQuickView={setQuickViewNews} />
            )}
            {ekonomi.slice(1, 3).map(news => (
              <BentoCardCompact key={news.id} news={news} onQuickView={setQuickViewNews} />
            ))}
            {siyaset.slice(1, 3).map(news => (
              <BentoCardCompact key={news.id} news={news} onQuickView={setQuickViewNews} />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          YAZARLAR
          ═══════════════════════════════════════════════════════ */}
      <section className="authors-section">
        <div className="container">
          <SectionHeader title="Yazarlarımız" />
          <div className="authors-grid">
            {authors.map(author => (
              <div key={author.id} className="author-card">
                <img
                  src={author.avatar}
                  alt={author.name}
                  className="author-avatar"
                  onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(author.name)}&size=100&background=122d4a&color=fff`; }}
                />
                <h4 className="author-name">{author.name}</h4>
                <span className="author-role">{author.role}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════
          KEŞFET (Sonsuz Kaydırma) — 2 sütunlu grid
          ═══════════════════════════════════════════════════════ */}
      <section className="infinite-scroll-section">
        <div className="container">
          <SectionHeader title="Keşfet" icon={<Newspaper size={20} />} />
          <div className="infinite-grid">
            {infiniteNews.map(news => (
              <BentoCardCompact key={news._key} news={news} onQuickView={setQuickViewNews} />
            ))}
          </div>
          {infiniteNews.length < allNews.length && (
            <div className="load-more-wrap">
              <button
                className="load-more-btn"
                onClick={loadMore}
                disabled={isLoading}
              >
                {isLoading ? (
                  <span className="loading-spinner" />
                ) : (
                  <>
                    <ChevronDown size={18} />
                    Daha Fazla Haber Yükle
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      <QuickViewModal news={quickViewNews} onClose={() => setQuickViewNews(null)} />
    </main>
  );
};

export default Home;
