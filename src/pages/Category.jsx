import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock, Eye, ArrowLeft, ChevronRight, Newspaper } from 'lucide-react';
import { useNewsByCategory } from '../hooks/useDB';
import { categories } from '../data/lookups';
import QuickViewModal from '../components/QuickViewModal';
import './Category.css';

const Category = () => {
  const { categoryId } = useParams();
  const news = useNewsByCategory(categoryId);
  const cat = categories.find(c => c.id === categoryId);
  const [quickViewNews, setQuickViewNews] = useState(null);

  const openQuickView = (e, item) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setQuickViewNews(item);
  };

  if (!cat) {
    return (
      <div className="container mt-xl text-center">
        <h2>Kategori bulunamadı</h2>
        <Link to="/" className="back-link"><ArrowLeft size={16} /> Ana Sayfaya Dön</Link>
      </div>
    );
  }

  return (
    <main className="category-page">
      <div className="container">
        {/* Breadcrumb */}
        <div className="category-breadcrumb">
          <Link to="/">Ana Sayfa</Link>
          <ChevronRight size={14} />
          <span className="current">{cat.title}</span>
        </div>

        {/* Kategori Başlık */}
        <div className="category-hero" style={{ borderLeftColor: cat.color }}>
          <div className="category-hero-icon" style={{ background: cat.color }}>
            <Newspaper size={24} />
          </div>
          <div>
            <h1 className="category-hero-title">{cat.title}</h1>
            <p className="category-hero-count">{news.length} haber bulundu</p>
          </div>
        </div>

        {/* Haberler Grid */}
        {news.length === 0 ? (
          <div className="category-empty">
            <Newspaper size={48} />
            <p>Bu kategoride henüz haber yok.</p>
          </div>
        ) : (
          <div className="category-grid">
            {/* İlk haber — büyük featured kart */}
            {news[0] && (
              <Link to={news[0].slug} className="category-featured-card" onClick={(e) => openQuickView(e, news[0])}>
                <div className="cf-img-wrap">
                  <img
                    src={news[0].image}
                    alt={news[0].title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=60'; }}
                  />
                  <div className="cf-overlay" />
                </div>
                <div className="cf-body">
                  <span className="cf-badge" style={{ backgroundColor: cat.color }}>{cat.title}</span>
                  <h2 className="cf-title">{news[0].title}</h2>
                  <p className="cf-summary">{news[0].summary}</p>
                  <div className="cf-meta">
                    <Clock size={14} />
                    <span>{news[0].date} – {news[0].time}</span>
                  </div>
                </div>
              </Link>
            )}

            {/* Kalan haberler */}
            {news.slice(1).map(n => {
              const views = ((n.id * 137 + 500) % 5000) + 500;
              return (
                <Link to={n.slug} key={n.id} className="category-news-card" onClick={(e) => openQuickView(e, n)}>
                  <div className="cn-img-wrap">
                    <img
                      src={n.image}
                      alt={n.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={e => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=60'; }}
                    />
                  </div>
                  <div className="cn-body">
                    <span className="cn-badge" style={{ backgroundColor: cat.color }}>{cat.title}</span>
                    <h3 className="cn-title">{n.title}</h3>
                    <p className="cn-summary">{n.summary}</p>
                    <div className="cn-meta">
                      <span><Clock size={12} /> {n.date} – {n.time}</span>
                      <span><Eye size={12} /> {views}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      <QuickViewModal news={quickViewNews} onClose={() => setQuickViewNews(null)} />
    </main>
  );
};

export default Category;
