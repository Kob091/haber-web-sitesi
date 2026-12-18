import { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import './AdaptiveMediaLayout.css';

/**
 * AdaptiveMediaLayout — İçeriğe göre otomatik düzen seçen medya galerisi
 * 
 * Props:
 *   media[] — { _id, url, type: 'image'|'video', driveUrl?, driveFileId? }
 *   content — metin (uzunluk analizi için)
 *   showCaption — boolean (varsayılan true)
 * 
 * Düzen Kuralları:
 *   0 medya                → Sadece metin
 *   1 fotoğraf              → Tam genişlik hero resim
 *   2-4 fotoğraf            → Hero + grid galeri (2 sütun)
 *   5+ fotoğraf             → Hero + carousel (kaydırmalı)
 *   1 video                 → Video player tam genişlik
 *   Video + fotoğraflar     → Video öne çıkar + fotoğraf grid alta
 *   Uzun metin (>1000 kar.) → Paragraflar arası medya serpilir
 */

function AdaptiveMediaLayout({ media = [], showCaption = true }) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [carouselIndex, setCarouselIndex] = useState(0);

  const images = (media || []).filter(m => m.type === 'image');
  const videos = (media || []).filter(m => m.type === 'video');

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIndex(prev => (prev - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        setLightboxIndex(prev => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, images.length]);

  if (!media || media.length === 0) return null;

  // ─── Lightbox ──────────────────────────────────
  const openLightbox = (idx) => {
    setLightboxIndex(idx);
    setLightboxOpen(true);
  };

  const closeLightbox = () => setLightboxOpen(false);

  const prevLightbox = () => {
    setLightboxIndex(prev => (prev - 1 + images.length) % images.length);
  };

  const nextLightbox = () => {
    setLightboxIndex(prev => (prev + 1) % images.length);
  };

  // ─── Video Player ──────────────────────────────
  const renderVideo = (video, className = '') => {
    const url = video.driveUrl || video.url;
    // Google Drive video → embed iframe
    if (video.driveFileId) {
      return (
        <div className={`adaptive-video-wrapper ${className}`}>
          <iframe
            src={`https://drive.google.com/file/d/${video.driveFileId}/preview`}
            className="adaptive-video-iframe"
            allow="autoplay; encrypted-media"
            allowFullScreen
            title="Video"
          />
        </div>
      );
    }
    // Lokal video → <video> tag
    return (
      <div className={`adaptive-video-wrapper ${className}`}>
        <video
          src={url}
          controls
          className="adaptive-video-player"
          preload="metadata"
        />
      </div>
    );
  };

  // ─── Hero Image ────────────────────────────────
  const renderHeroImage = (img, idx = 0) => (
    <div className="adaptive-hero" onClick={() => openLightbox(idx)}>
      <img src={img.driveUrl || img.url} alt="Haber görseli" />
      <div className="adaptive-hero-zoom">
        <Maximize2 size={20} />
      </div>
      {showCaption && <span className="adaptive-caption">Haber görseli</span>}
    </div>
  );

  // ─── Grid Gallery ──────────────────────────────
  const renderGrid = (items, startIdx = 0) => (
    <div className="adaptive-grid">
      {items.map((img, idx) => (
        <div
          key={img._id || idx}
          className="adaptive-grid-item"
          onClick={() => openLightbox(startIdx + idx)}
        >
          <img src={img.driveUrl || img.url} alt={`Galeri ${idx + 1}`} />
          <div className="adaptive-grid-zoom">
            <Maximize2 size={16} />
          </div>
        </div>
      ))}
    </div>
  );

  // ─── Carousel ──────────────────────────────────
  const renderCarousel = (items) => (
    <div className="adaptive-carousel">
      <div className="adaptive-carousel-track" style={{ transform: `translateX(-${carouselIndex * 100}%)` }}>
        {items.map((img, idx) => (
          <div key={img._id || idx} className="adaptive-carousel-slide">
            <img
              src={img.driveUrl || img.url}
              alt={`Slide ${idx + 1}`}
              onClick={() => openLightbox(idx)}
            />
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <>
          <button
            className="adaptive-carousel-btn prev"
            onClick={() => setCarouselIndex(prev => (prev - 1 + items.length) % items.length)}
          >
            <ChevronLeft size={24} />
          </button>
          <button
            className="adaptive-carousel-btn next"
            onClick={() => setCarouselIndex(prev => (prev + 1) % items.length)}
          >
            <ChevronRight size={24} />
          </button>
          <div className="adaptive-carousel-dots">
            {items.map((_, idx) => (
              <button
                key={idx}
                className={`adaptive-dot ${idx === carouselIndex ? 'active' : ''}`}
                onClick={() => setCarouselIndex(idx)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );

  // ─── DÜZEN SEÇİMİ ─────────────────────────────
  const renderLayout = () => {
    const hasVideo = videos.length > 0;
    const hasImages = images.length > 0;

    // Sadece 1 video
    if (hasVideo && !hasImages && videos.length === 1) {
      return renderVideo(videos[0], 'hero');
    }

    // Video + fotoğraflar → Video üstte, fotoğraflar grid alta
    if (hasVideo && hasImages) {
      return (
        <>
          {renderVideo(videos[0], 'hero')}
          {images.length <= 4 ? (
            renderGrid(images)
          ) : (
            renderCarousel(images)
          )}
          {videos.length > 1 && (
            <div className="adaptive-extra-videos">
              <h4>Diğer Videolar</h4>
              {videos.slice(1).map(v => renderVideo(v))}
            </div>
          )}
        </>
      );
    }

    // 1 fotoğraf → Hero
    if (images.length === 1) {
      return renderHeroImage(images[0]);
    }

    // 2-4 fotoğraf → Hero + Grid
    if (images.length >= 2 && images.length <= 4) {
      return (
        <>
          {renderHeroImage(images[0])}
          {renderGrid(images.slice(1), 1)}
        </>
      );
    }

    // 5+ fotoğraf → Hero + Carousel
    if (images.length >= 5) {
      return (
        <>
          {renderHeroImage(images[0])}
          {renderCarousel(images.slice(1))}
        </>
      );
    }

    return null;
  };

  return (
    <div className="adaptive-media-layout">
      {renderLayout()}

      {/* ─── LIGHTBOX ─── */}
      {lightboxOpen && images.length > 0 && (
        <div className="adaptive-lightbox" onClick={closeLightbox}>
          <div className="adaptive-lightbox-content" onClick={e => e.stopPropagation()}>
            <button className="adaptive-lightbox-close" onClick={closeLightbox}>
              <X size={24} />
            </button>
            <img
              src={images[lightboxIndex]?.driveUrl || images[lightboxIndex]?.url}
              alt={`Görsel ${lightboxIndex + 1}`}
            />
            {images.length > 1 && (
              <>
                <button className="adaptive-lightbox-nav prev" onClick={prevLightbox}>
                  <ChevronLeft size={32} />
                </button>
                <button className="adaptive-lightbox-nav next" onClick={nextLightbox}>
                  <ChevronRight size={32} />
                </button>
                <div className="adaptive-lightbox-counter">
                  {lightboxIndex + 1} / {images.length}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AdaptiveMediaLayout;
