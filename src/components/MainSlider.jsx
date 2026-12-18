import { Link } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, Navigation, EffectFade } from 'swiper/modules';
import { Clock, Play } from 'lucide-react';
import { useHeadlineNews } from '../hooks/useDB';
import { categories } from '../data/lookups';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import 'swiper/css/effect-fade';
import './MainSlider.css';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=1200&q=80';

const MainSlider = ({ onQuickView }) => {
  const headlines = useHeadlineNews();

  if (!headlines || headlines.length === 0) return null;

  const handleSlideClick = (e, news) => {
    if (!onQuickView) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onQuickView(news);
  };

  return (
    <div className="main-slider-container">
      <Swiper
        modules={[Autoplay, Pagination, Navigation, EffectFade]}
        effect="fade"
        fadeEffect={{ crossFade: true }}
        navigation={true}
        autoplay={{ delay: 5500, disableOnInteraction: false, pauseOnMouseEnter: true }}
        pagination={{ clickable: true }}
        loop={headlines.length > 1}
        className="main-swiper"
      >
        {headlines.map((news) => {
          const cat = categories.find((c) => c.id === news.categoryId);
          const hasVideo = Array.isArray(news.media) && news.media.some((m) => m.type === 'video');
          return (
            <SwiperSlide key={news.id}>
              <Link to={news.slug} className="slider-item" onClick={(e) => handleSlideClick(e, news)}>
                <div className="slider-img-wrapper">
                  <img
                    src={news.image}
                    alt={news.title}
                    className="slider-img"
                    referrerPolicy="no-referrer"
                    onError={(e) => { e.target.src = FALLBACK_IMG; }}
                  />
                  <div className="slider-overlay" />
                </div>
                <div className="slider-content">
                  <div className="slider-badges">
                    <span
                      className="slider-category"
                      style={cat?.color ? { backgroundColor: cat.color } : undefined}
                    >
                      {news.category}
                    </span>
                    {hasVideo && (
                      <span className="slider-video-pill">
                        <Play size={11} fill="currentColor" /> Video
                      </span>
                    )}
                    {news.date && (
                      <span className="slider-meta">
                        <Clock size={12} /> {news.date}{news.time ? ` · ${news.time}` : ''}
                      </span>
                    )}
                  </div>
                  <h2 className="slider-title line-clamp-2">{news.title}</h2>
                  {news.summary && (
                    <p className="slider-summary line-clamp-2">{news.summary}</p>
                  )}
                </div>
              </Link>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </div>
  );
};

export default MainSlider;
