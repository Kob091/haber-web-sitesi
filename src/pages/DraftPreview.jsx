import { useParams, Link, useNavigate } from 'react-router-dom';
import { Clock, User, ArrowLeft, Eye, AlertTriangle, Send, FileText, Check } from 'lucide-react';
import { useNewsById, useCurrentUser } from '../hooks/useDB';
import { setNewsStatus, canAccessEditor } from '../services/api.js';
import { categories } from '../data/lookups';
import AdaptiveMediaLayout from '../components/AdaptiveMediaLayout';
import './DraftPreview.css';

const DraftPreview = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  const news = useNewsById(parseInt(id, 10));

  if (!canAccessEditor(currentUser)) {
    return (
      <div className="container mt-xl text-center">
        <h2>Bu önizlemeye erişim yetkiniz yok</h2>
        <Link to="/" className="back-link"><ArrowLeft size={16} /> Ana Sayfaya Dön</Link>
      </div>
    );
  }

  if (news === null || news === undefined) {
    return (
      <div className="container mt-xl text-center">
        <h2>Haber bulunamadı</h2>
        <Link to="/editor" className="back-link"><ArrowLeft size={16} /> Editöre Dön</Link>
      </div>
    );
  }

  const cat = categories.find(c => c.id === news.categoryId);
  const newsMedia = (news.media && Array.isArray(news.media) && news.media.length > 0)
    ? news.media
    : (news.image ? [{ _id: 'draft-hero', url: news.image, type: 'image' }] : []);

  const handlePublish = async () => {
    await setNewsStatus(news.id, 'published');
    navigate('/editor');
  };

  const handleSubmitForReview = async () => {
    await setNewsStatus(news.id, 'pending');
    navigate('/editor');
  };

  return (
    <main className="draft-preview-page">
      <div className="container">
        {/* Uyarı Banner */}
        <div className="draft-warning-banner">
          <AlertTriangle size={18} />
          <span>
            {news.status === 'draft'
              ? 'Bu bir taslak önizlemesidir — haber henüz yayınlanmadı.'
              : news.status === 'pending'
                ? 'Bu haber yönetici onay kuyruğunda bekliyor.'
                : 'Bu haber zaten yayında.'}
          </span>
        </div>

        {/* Üst Aksiyonlar */}
        <div className="draft-actions-bar">
          <Link to="/editor" className="draft-action-btn secondary">
            <ArrowLeft size={16} /> Editöre Dön
          </Link>
          <div className="draft-actions-right">
            {news.status === 'draft' && (
              <button className="draft-action-btn secondary" onClick={handleSubmitForReview}>
                <Clock size={16} /> Onaya Gönder
              </button>
            )}
            {news.status !== 'published' && currentUser?.role === 'admin' && (
              <button className="draft-action-btn primary" onClick={handlePublish}>
                {news.status === 'pending' ? <><Check size={16} /> Onayla &amp; Yayınla</> : <><Send size={16} /> Yayınla</>}
              </button>
            )}
          </div>
        </div>

        {/* Makale Önizleme */}
        <article className="draft-article">
          <div className="draft-meta-top">
            <span className="draft-cat-badge" style={{ backgroundColor: cat?.color }}>
              {news.category || cat?.title || 'Güncel'}
            </span>
            <span className="draft-status-badge" data-status={news.status}>
              {news.status === 'draft'
                ? <><FileText size={12} /> Taslak</>
                : news.status === 'pending'
                  ? <><Clock size={12} /> Onay Bekliyor</>
                  : <><Eye size={12} /> Yayında</>}
            </span>
          </div>

          <h1 className="draft-title">{news.title}</h1>

          {news.summary && (
            <p className="draft-summary">{news.summary}</p>
          )}

          <div className="draft-meta-bar">
            <div className="draft-author">
              <User size={16} />
              <span>{news.author || 'Editör'}</span>
            </div>
            <div className="draft-date">
              <Clock size={14} />
              <span>{news.date} – {news.time}</span>
            </div>
          </div>

          <AdaptiveMediaLayout media={newsMedia} />

          <div className="draft-content">
            {news.content ? (
              news.content.split(/\r?\n/).filter(p => p.trim()).map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))
            ) : (
              <p className="text-muted">İçerik bulunmuyor.</p>
            )}
          </div>
        </article>
      </div>
    </main>
  );
};

export default DraftPreview;
