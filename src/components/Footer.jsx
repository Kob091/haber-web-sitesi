import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, Globe, MessageCircle, Camera, Play, ChevronRight } from 'lucide-react';
import './Footer.css';

const Footer = () => {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-col footer-brand">
              <h3 className="footer-logo">HABER<span>PORTALI</span></h3>
              <p className="footer-desc">
                Haber Portalı; son dakika gelişmelerini, güncel, asayiş, ekonomi, spor ve siyaset haberlerini hızlı ve modern bir arayüzle okuyuculara ulaştırır.
              </p>
              <div className="footer-social">
                <a href="#top" className="social-link" aria-label="Web"><Globe size={18} /></a>
                <a href="#top" className="social-link" aria-label="Sosyal"><MessageCircle size={18} /></a>
                <a href="#top" className="social-link" aria-label="Galeri"><Camera size={18} /></a>
                <a href="#top" className="social-link" aria-label="Video"><Play size={18} /></a>
              </div>
            </div>

            <div className="footer-col">
              <h4 className="footer-heading">Kategoriler</h4>
              <ul className="footer-links">
                <li><Link to="/kategori/guncel"><ChevronRight size={14} /> Güncel</Link></li>
                <li><Link to="/kategori/asayis"><ChevronRight size={14} /> Asayiş</Link></li>
                <li><Link to="/kategori/ekonomi"><ChevronRight size={14} /> Ekonomi</Link></li>
                <li><Link to="/kategori/spor"><ChevronRight size={14} /> Spor</Link></li>
                <li><Link to="/kategori/siyaset"><ChevronRight size={14} /> Siyaset</Link></li>
                <li><Link to="/kategori/yasam"><ChevronRight size={14} /> Yaşam</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4 className="footer-heading">Platform</h4>
              <ul className="footer-links">
                <li><Link to="/"><ChevronRight size={14} /> Ana Sayfa</Link></li>
                <li><Link to="/kategori/magazin"><ChevronRight size={14} /> Magazin</Link></li>
                <li><Link to="/profil"><ChevronRight size={14} /> Profilim</Link></li>
                <li><Link to="/login"><ChevronRight size={14} /> Giriş / Üye Ol</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4 className="footer-heading">İletişim</h4>
              <div className="footer-contact">
                <div className="contact-item">
                  <MapPin size={16} />
                  <span>Efeler, Aydın / Türkiye</span>
                </div>
                <div className="contact-item">
                  <Phone size={16} />
                  <span>0256 000 00 00</span>
                </div>
                <div className="contact-item">
                  <Mail size={16} />
                  <span>info@haberportali.example</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container">
          <p>© 2026 Haber Portalı. Açık kaynak demo haber platformu.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
