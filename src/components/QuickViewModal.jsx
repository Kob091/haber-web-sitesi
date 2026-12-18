import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Clock, User, ExternalLink, Hash } from 'lucide-react';
import { categories } from '../data/lookups';
import { getNewsTags } from '../utils/tags';
import AdaptiveMediaLayout from './AdaptiveMediaLayout';
import './QuickViewModal.css';

const QuickViewModal = ({ news, onClose }) => {
  useEffect(() => {
    if (!news) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [news, onClose]);

  if (!news) return null;

  const cat = categories.find((c) => c.id === news.categoryId);
  const tags = getNewsTags(news);
  const newsMedia = (Array.isArray(news.media) && news.media.length > 0)
    ? news.media
    : (news.image ? [{ _id: `qv-${news.id}`, url: news.image, type: 'image' }] : []);
  const paragraphs = (news.content || '')
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      className="qv-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={news.title}
      onClick={onClose}
    >
      <div className="qv-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="qv-modal-header">
          <div className="qv-header-left">
            <span className="cat-badge" style={{ backgroundColor: cat?.color || 'var(--primary-color)' }}>
              {news.category || cat?.title || 'Güncel'}
            </span>
            <span className="qv-meta-chip">
              <Clock size={13} /> {news.date}{news.time ? ` · ${news.time}` : ''}
            </span>
            {news.author && (
              <span className="qv-meta-chip">
                <User size={13} /> {news.author}
              </span>
            )}
          </div>
          <div className="qv-header-actions">
            <Link to={news.slug} className="qv-full-link" onClick={onClose}>
              Tam Sayfaya Git <ExternalLink size={14} />
            </Link>
            <button type="button" className="qv-close-btn" onClick={onClose} aria-label="Kapat">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="qv-modal-body">
          <h2 className="qv-title">{news.title}</h2>
          {news.summary && <p className="qv-summary">{news.summary}</p>}

          <AdaptiveMediaLayout media={newsMedia} />

          <div className="qv-content">
            {paragraphs.length > 0 ? (
              paragraphs.map((p, idx) => <p key={idx}>{p}</p>)
            ) : (
              <p>{news.summary}</p>
            )}
          </div>

          {tags.length > 0 && (
            <div className="qv-tags">
              {tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/etiket/${encodeURIComponent(tag)}`}
                  className="qv-tag-pill"
                  onClick={onClose}
                >
                  <Hash size={12} /> {tag}
                </Link>
              ))}
            </div>
          )}

          <div className="qv-footer-cta">
            <button type="button" className="qv-footer-close" onClick={onClose}>
              Akışa Dön
            </button>
            <Link to={news.slug} className="qv-full-link" onClick={onClose}>
              Tam Sayfaya Git <ExternalLink size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickViewModal;
