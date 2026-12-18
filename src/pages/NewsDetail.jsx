import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock, User, Share2, Globe, MessageCircle, Link2, Check, ArrowLeft, Eye, MessageSquare } from 'lucide-react';
import { useNewsBySlug, useNewsByCategory } from '../hooks/useDB';
import { categories } from '../data/lookups';
import { getNewsTags } from '../utils/tags';
import AdaptiveMediaLayout from '../components/AdaptiveMediaLayout';
import './NewsDetail.css';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=400&q=60';

const NewsDetail = () => {
  const { slug } = useParams();
  const [copied, setCopied] = useState(false);
  const news = useNewsBySlug(`/haber/${slug}`);
  const relatedAll = useNewsByCategory(news?.categoryId || '');

  if (news === null || news === undefined) {
    return (
      <div className="container mt-xl text-center">
        <h2>Haber bulunamadı</h2>
        <Link to="/" className="back-link"><ArrowLeft size={16} /> Ana Sayfaya Dön</Link>
      </div>
    );
  }

  const cat = categories.find(c => c.id === news.categoryId);
  const related = relatedAll.filter(n => n.id !== news.id).slice(0, 3);

  // Medya dizisi oluştur (geriye uyumluluk: media[] yoksa tek image'dan üret)
  const newsMedia = (news.media && Array.isArray(news.media) && news.media.length > 0)
    ? news.media
    : (news.image ? [{ _id: 'hero', url: news.image, type: 'image' }] : []);

  const paragraphs = (news.content || '')
    .split(/\r?\n/)
    .map(p => p.trim())
    .filter(Boolean);

  const shareUrl = encodeURIComponent(window.location.href);
  const shareTitle = encodeURIComponent(news.title);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard izin verilmediyse sessizce geç */
    }
  };

  return (
    <main className="news-detail-page">
      <div className="container">
        <div className="detail-breadcrumb">
          <Link to="/">Ana Sayfa</Link>
          <span>/</span>
          <Link to={cat?.path || '/'}>{news.category}</Link>
          <span>/</span>
          <span className="current">{news.title.slice(0, 50)}{news.title.length > 50 ? '...' : ''}</span>
        </div>

        <div className="detail-layout">
          <article className="detail-main">
            <div className="detail-category-bar">
              <span className="cat-badge" style={{ backgroundColor: cat?.color }}>{news.category}</span>
              <span className="detail-date"><Clock size={14} /> {news.date} - {news.time}</span>
            </div>

            <h1 className="detail-title">{news.title}</h1>
            <p className="detail-summary">{news.summary}</p>

            <div className="detail-meta-bar">
              <div className="detail-author">
                <User size={16} />
                <span>{news.author}</span>
              </div>
              <div className="detail-stats">
                <span><Eye size={14} /> {((news.id * 137 + 1000) % 8000) + 1000}</span>
                <span><MessageSquare size={14} /> {(news.id * 7) % 50}</span>
              </div>
            </div>

            {/* Adaptif Medya Düzeni */}
            <AdaptiveMediaLayout media={newsMedia} />

            <div className="detail-content">
              {paragraphs.length > 0 ? (
                paragraphs.map((paragraph, idx) => <p key={idx}>{paragraph}</p>)
              ) : (
                <p>{news.summary}</p>
              )}
            </div>

            <div className="detail-share">
              <span className="share-label"><Share2 size={16} /> Paylaş:</span>
              <a
                className="share-btn facebook"
                href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook'ta paylaş"
              >
                <Globe size={18} />
              </a>
              <a
                className="share-btn twitter"
                href={`https://x.com/intent/tweet?url=${shareUrl}&text=${shareTitle}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X'te paylaş"
              >
                <MessageCircle size={18} />
              </a>
              <button
                type="button"
                className="share-btn"
                onClick={handleCopyLink}
                aria-label="Bağlantıyı kopyala"
                title={copied ? 'Kopyalandı!' : 'Bağlantıyı kopyala'}
                style={{ background: copied ? '#198754' : '#495057', color: '#fff' }}
              >
                {copied ? <Check size={18} /> : <Link2 size={18} />}
              </button>
            </div>

            <div className="detail-tags">
              {getNewsTags(news).map((tag) => (
                <Link key={tag} to={`/etiket/${encodeURIComponent(tag)}`} className="tag">
                  #{tag}
                </Link>
              ))}
            </div>
          </article>

          <aside className="detail-sidebar">
            <div className="sidebar-widget card">
              <h3 className="sidebar-title">İlgili Haberler</h3>
              {related.map(r => (
                <Link key={r.id} to={r.slug} className="sidebar-news-item">
                  <div className="sidebar-news-img">
                    <img
                      src={r.image}
                      alt={r.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={e => { e.target.src = FALLBACK_IMG; }}
                    />
                  </div>
                  <div className="sidebar-news-body">
                    <h4 className="line-clamp-2">{r.title}</h4>
                    <span className="card-meta"><Clock size={11} /> {r.time}</span>
                  </div>
                </Link>
              ))}
            </div>

            <div className="sidebar-widget card">
              <h3 className="sidebar-title">Popüler Haberler</h3>
              {relatedAll.slice(0, 5).map((n, idx) => (
                <Link key={n.id} to={n.slug} className="popular-item">
                  <span className="popular-rank">{idx + 1}</span>
                  <span className="popular-title line-clamp-2">{n.title}</span>
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default NewsDetail;
