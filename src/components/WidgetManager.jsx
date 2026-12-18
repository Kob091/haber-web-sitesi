import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  X, SlidersHorizontal, Cloud, TrendingUp, Clock, Flame, Cross,
  GripVertical, Minus, Plus, RotateCcw, ChevronLeft, ChevronRight, Phone, MapPin
} from 'lucide-react';
import WeatherWidget from './WeatherWidget';
import MarketTicker from './MarketTicker';
import { useBreakingNews, usePharmacyData } from '../hooks/useDB';
import './WidgetManager.css';

const DEFAULT_VISIBLE = {
  clock: true,
  breaking: true,
  market: true,
  weather: true,
  pharmacy: true,
};

const DEFAULT_COLLAPSED = {
  clock: false,
  breaking: false,
  market: false,
  weather: false,
  pharmacy: true, // Eczane listesi başlangıçta kompakt bar — tek tıkla açılır
};

const STORAGE_KEY_VISIBLE = 'hp_widget_visible_v2';
const STORAGE_KEY_COLLAPSED = 'hp_widget_collapsed_v2';
const STORAGE_KEY_OFFSETS = 'hp_widget_offsets_v2';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

/* ─── Canlı Tarih & Saat İçeriği ───────────────────────── */
const ClockWidgetBody = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const timeStr = now.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateStr = now.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dayStr = now.toLocaleDateString('tr-TR', { weekday: 'long' });

  return (
    <div className="fw-clock-box">
      <div className="fw-clock-time">{timeStr}</div>
      <div className="fw-clock-date">
        <span>{dateStr}</span>
        <span className="fw-clock-day">{dayStr}</span>
      </div>
    </div>
  );
};

/* ─── Son Dakika İçeriği ───────────────────────────────── */
const BreakingWidgetBody = () => {
  const breakingNews = useBreakingNews();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!breakingNews || breakingNews.length <= 1) return;
    const t = setInterval(() => {
      setIndex((prev) => (prev + 1) % breakingNews.length);
    }, 4500);
    return () => clearInterval(t);
  }, [breakingNews]);

  if (!breakingNews || breakingNews.length === 0) {
    return <p className="fw-empty-msg">Son dakika haberi yok.</p>;
  }

  const safeIdx = index % breakingNews.length;
  const item = breakingNews[safeIdx];

  return (
    <div className="fw-breaking-box">
      <Link to={item.slug} className="fw-breaking-link">
        <span className="fw-breaking-time">{item.time}</span>
        <span className="fw-breaking-title line-clamp-2">{item.title}</span>
      </Link>
      {breakingNews.length > 1 && (
        <div className="fw-breaking-nav">
          <span className="fw-breaking-counter">{safeIdx + 1} / {breakingNews.length}</span>
          <div className="fw-breaking-btns">
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev - 1 + breakingNews.length) % breakingNews.length)}
              aria-label="Önceki son dakika"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % breakingNews.length)}
              aria-label="Sonraki son dakika"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── Nöbetçi Eczaneler İçeriği ────────────────────────── */
const PharmacyWidgetBody = () => {
  const pharmacies = usePharmacyData();

  if (!pharmacies || pharmacies.length === 0) {
    return <p className="fw-empty-msg">Eczane verisi bulunamadı.</p>;
  }

  return (
    <div className="fw-pharmacy-list">
      {pharmacies.map((p) => (
        <div key={p.id} className="fw-pharmacy-item">
          <div className="fw-pharmacy-top">
            <strong>{p.name}</strong>
            <span className="fw-pharmacy-district">{p.district}</span>
          </div>
          <div className="fw-pharmacy-row">
            <MapPin size={11} />
            <span>{p.address}</span>
          </div>
          <a href={`tel:${p.phone.replace(/\s+/g, '')}`} className="fw-pharmacy-phone">
            <Phone size={11} /> {p.phone}
          </a>
        </div>
      ))}
    </div>
  );
};

/* ─── Sürüklenebilir Yüzen Kart ────────────────────────── */
const FloatingCard = ({
  id,
  title,
  icon,
  accentClass = '',
  collapsed,
  offset,
  onToggleCollapse,
  onClose,
  onOffsetChange,
  children,
}) => {
  const dragState = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset?.x || 0,
      originY: offset?.y || 0,
    };
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!dragState.current) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    onOffsetChange(id, {
      x: dragState.current.originX + dx,
      y: dragState.current.originY + dy,
    });
  };

  const handlePointerUp = () => {
    dragState.current = null;
    setDragging(false);
  };

  const tx = offset?.x || 0;
  const ty = offset?.y || 0;

  return (
    <div
      className={`floating-widget ${accentClass} ${collapsed ? 'is-collapsed' : ''} ${dragging ? 'is-dragging' : ''}`}
      style={{ transform: `translate3d(${tx}px, ${ty}px, 0)` }}
    >
      <div
        className="widget-card-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Sürükleyerek taşıyabilirsiniz"
      >
        <span className="widget-floating-title">
          <GripVertical size={13} className="widget-drag-grip" />
          {icon}
          <span>{title}</span>
        </span>
        <div className="widget-header-actions">
          <button
            type="button"
            className="widget-icon-btn"
            onClick={() => onToggleCollapse(id)}
            aria-label={collapsed ? `${title} genişlet` : `${title} daralt`}
            title={collapsed ? 'Genişlet' : 'Daralt'}
          >
            {collapsed ? <Plus size={12} /> : <Minus size={12} />}
          </button>
          <button
            type="button"
            className="widget-icon-btn close"
            onClick={() => onClose(id)}
            aria-label={`${title} kapat`}
            title="Kapat"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {!collapsed && <div className="widget-card-body">{children}</div>}
    </div>
  );
};

/* ─── Widget Manager ───────────────────────────────────── */
const WidgetManager = () => {
  const [visible, setVisible] = useState(() => readJson(STORAGE_KEY_VISIBLE, DEFAULT_VISIBLE));
  const [collapsed, setCollapsed] = useState(() => readJson(STORAGE_KEY_COLLAPSED, DEFAULT_COLLAPSED));
  const [offsets, setOffsets] = useState(() => readJson(STORAGE_KEY_OFFSETS, {}));
  const [showPanel, setShowPanel] = useState(false);

  const toggleVisible = (key) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(STORAGE_KEY_VISIBLE, JSON.stringify(next));
      return next;
    });
  };

  const closeWidget = (key) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: false };
      localStorage.setItem(STORAGE_KEY_VISIBLE, JSON.stringify(next));
      return next;
    });
  };

  const toggleCollapse = (key) => {
    setCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(STORAGE_KEY_COLLAPSED, JSON.stringify(next));
      return next;
    });
  };

  const updateOffset = (key, pos) => {
    setOffsets((prev) => {
      const next = { ...prev, [key]: pos };
      localStorage.setItem(STORAGE_KEY_OFFSETS, JSON.stringify(next));
      return next;
    });
  };

  const resetPositions = () => {
    setOffsets({});
    setVisible(DEFAULT_VISIBLE);
    setCollapsed(DEFAULT_COLLAPSED);
    localStorage.removeItem(STORAGE_KEY_OFFSETS);
    localStorage.setItem(STORAGE_KEY_VISIBLE, JSON.stringify(DEFAULT_VISIBLE));
    localStorage.setItem(STORAGE_KEY_COLLAPSED, JSON.stringify(DEFAULT_COLLAPSED));
  };

  const allCollapsed = Object.keys(DEFAULT_VISIBLE).every((k) => !visible[k] || collapsed[k]);
  const toggleAllCollapse = () => {
    const nextState = !allCollapsed;
    const next = {
      clock: nextState,
      breaking: nextState,
      market: nextState,
      weather: nextState,
      pharmacy: nextState,
    };
    setCollapsed(next);
    localStorage.setItem(STORAGE_KEY_COLLAPSED, JSON.stringify(next));
  };

  const activeCount = Object.values(visible).filter(Boolean).length;

  // Orta boy masaüstü ekranlarda (1025-1680px) yüzen widget rayının içerikle çakışmaması için body sınıfı
  useEffect(() => {
    const hasDocked = Object.keys(DEFAULT_VISIBLE).some((k) => {
      if (!visible[k]) return false;
      const off = offsets[k];
      return !off || (Math.abs(off.x || 0) < 40 && Math.abs(off.y || 0) < 40);
    });
    document.body.classList.toggle('has-floating-rail', hasDocked);
    return () => document.body.classList.remove('has-floating-rail');
  }, [visible, offsets]);

  return (
    <>
      <div className="floating-widgets-rail">
        {visible.clock && (
          <FloatingCard
            id="clock"
            title="Tarih & Saat"
            icon={<Clock size={13} />}
            collapsed={collapsed.clock}
            offset={offsets.clock}
            onToggleCollapse={toggleCollapse}
            onClose={closeWidget}
            onOffsetChange={updateOffset}
          >
            <ClockWidgetBody />
          </FloatingCard>
        )}

        {visible.breaking && (
          <FloatingCard
            id="breaking"
            title="Son Dakika"
            icon={<Flame size={13} />}
            accentClass="breaking-floating"
            collapsed={collapsed.breaking}
            offset={offsets.breaking}
            onToggleCollapse={toggleCollapse}
            onClose={closeWidget}
            onOffsetChange={updateOffset}
          >
            <BreakingWidgetBody />
          </FloatingCard>
        )}

        {visible.market && (
          <FloatingCard
            id="market"
            title="Piyasalar"
            icon={<TrendingUp size={13} />}
            collapsed={collapsed.market}
            offset={offsets.market}
            onToggleCollapse={toggleCollapse}
            onClose={closeWidget}
            onOffsetChange={updateOffset}
          >
            <MarketTicker />
          </FloatingCard>
        )}

        {visible.weather && (
          <FloatingCard
            id="weather"
            title="Hava Durumu"
            icon={<Cloud size={13} />}
            collapsed={collapsed.weather}
            offset={offsets.weather}
            onToggleCollapse={toggleCollapse}
            onClose={closeWidget}
            onOffsetChange={updateOffset}
          >
            <WeatherWidget />
          </FloatingCard>
        )}

        {visible.pharmacy && (
          <FloatingCard
            id="pharmacy"
            title="Nöbetçi Eczaneler"
            icon={<Cross size={13} />}
            accentClass="pharmacy-floating"
            collapsed={collapsed.pharmacy}
            offset={offsets.pharmacy}
            onToggleCollapse={toggleCollapse}
            onClose={closeWidget}
            onOffsetChange={updateOffset}
          >
            <PharmacyWidgetBody />
          </FloatingCard>
        )}
      </div>

      {/* Her zaman erişilebilir Widget Kontrol Butonu */}
      <div className="widget-settings-toggle">
        <button
          type="button"
          className={`settings-btn shadow-md ${showPanel ? 'open' : ''}`}
          onClick={() => setShowPanel((prev) => !prev)}
          aria-label="Yüzen widget ayarları"
          title="Yüzen Widget'lar"
        >
          <SlidersHorizontal size={19} />
          <span className="widget-count-pill">{activeCount}</span>
        </button>

        {showPanel && (
          <div className="settings-panel">
            <div className="settings-panel-head">
              <h4 className="settings-title">Yüzen Widget&apos;lar</h4>
              <button
                type="button"
                className="widget-icon-btn"
                onClick={() => setShowPanel(false)}
                aria-label="Paneli kapat"
              >
                <X size={13} />
              </button>
            </div>
            <p className="settings-subtitle">Başlıklarından tutup ekranda sürükleyebilirsiniz.</p>

            <label className="setting-row">
              <input type="checkbox" checked={visible.clock} onChange={() => toggleVisible('clock')} />
              <Clock size={14} /> Tarih &amp; Saat
            </label>
            <label className="setting-row">
              <input type="checkbox" checked={visible.breaking} onChange={() => toggleVisible('breaking')} />
              <Flame size={14} /> Son Dakika
            </label>
            <label className="setting-row">
              <input type="checkbox" checked={visible.market} onChange={() => toggleVisible('market')} />
              <TrendingUp size={14} /> Piyasalar
            </label>
            <label className="setting-row">
              <input type="checkbox" checked={visible.weather} onChange={() => toggleVisible('weather')} />
              <Cloud size={14} /> Hava Durumu
            </label>
            <label className="setting-row">
              <input type="checkbox" checked={visible.pharmacy} onChange={() => toggleVisible('pharmacy')} />
              <Cross size={14} /> Nöbetçi Eczaneler
            </label>

            <div className="settings-panel-actions">
              <button type="button" className="settings-mini-btn" onClick={toggleAllCollapse}>
                {allCollapsed ? 'Tümünü Aç' : 'Tümünü Daralt'}
              </button>
              <button type="button" className="settings-mini-btn reset" onClick={resetPositions}>
                <RotateCcw size={12} /> Sıfırla
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default WidgetManager;
