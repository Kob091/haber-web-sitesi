import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock, Eye, ChevronRight, Hash, Newspaper } from 'lucide-react';
import { useNewsByTag, usePopularTags } from '../hooks/useDB';
import { categories } from '../data/lookups';
import { normalizeTag } from '../utils/tags';
import QuickViewModal from '../components/QuickViewModal';
import './Category.css';

const Tag = () => {
  const { tag } = useParams();
  const decodedTag = normalizeTag(decodeURIComponent(tag || ''));
  const news = useNewsByTag(decodedTag);
  const popularTags = usePopularTags(14);
  const [quickViewNews, setQuickViewNews] = useState(null);

  const openQuickView = (e, item) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setQuickViewNews(item);
  };

  return (
    <main className="category-page">
      <div className="container">
        <div className="category-breadcrumb">
          <Link to="/">Ana Sayfa</Link>
          <ChevronRight size={14} />
          <span className="current">#{decodedTag}</span>
        </div>

        <div className="category-hero" style={{ borderLeftColor: 'var(--primary-color)' }}>
          <div className="category-hero-icon" style={{ background: 'var(--primary-color)' }}>
            <Hash size={24} />
          </div>
          <div>
            <h1 className="category-hero-title">#{decodedTag}</h1>
            <p className="category-hero-count">{news.length} ilgili haber bulundu</p>
          </div>
        </div>

        {popularTags.length > 0 && (
          <div className="hashtag-strip mb-lg" aria-label="Popüler etiketler">
            {popularTags.map((item) => (
              <Link
                key={item.tag}
                to={`/etiket/${encodeURIComponent(item.tag)}`}
                className={`hashtag-chip ${item.tag === decodedTag ? 'active' : ''}`}
              >
                #{item.tag} <span>{item.count}</span>
              </Link>
            ))}
          </div>
        )}

        {news.length === 0 ? (
          <div className="category-empty">
            <Newspaper size={48} />
            <p>#{decodedTag} etiketiyle eşleşen haber bulunamadı.</p>
          </div>
        ) : (
          <div className="category-grid">
            {news.map((n) => {
              const cat = categories.find((c) => c.id === n.categoryId);
              const views = ((n.id * 137 + 500) % 5000) + 500;
              return (
                <Link to={n.slug} key={n.id} className="category-news-card" onClick={(e) => openQuickView(e, n)}>
                  <div className="cn-img-wrap">
                    <img
                      src={n.image}
                      alt={n.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=60'; }}
                    />
                  </div>
                  <div className="cn-body">
                    <span className="cn-badge" style={{ backgroundColor: cat?.color || 'var(--primary-color)' }}>
                      {n.category || cat?.title || 'Güncel'}
                    </span>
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

export default Tag;
