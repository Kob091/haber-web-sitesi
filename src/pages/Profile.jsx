import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera, Trash2, Save, Shield, PenTool, User, Clock, CheckCircle,
  AlertCircle, Lock, ArrowRight, Sparkles
} from 'lucide-react';
import { useCurrentUser } from '../hooks/useDB';
import {
  updateUserProfile,
  requestEditorRole,
  getDisplayName,
  canAccessEditor,
  isPendingEditor,
} from '../services/api.js';
import './Profile.css';

function getInitials(user) {
  const src = (getDisplayName(user) || 'U').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toLocaleUpperCase('tr-TR');
  return src.slice(0, 2).toLocaleUpperCase('tr-TR');
}

function resizeImageToAvatarDataUrl(file, size = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Görsel okunamadı.'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function getRoleMeta(user) {
  if (!user) return { label: 'Misafir', tone: 'neutral', desc: '' };
  if (user.role === 'admin') {
    return {
      label: 'Admin',
      tone: 'admin',
      desc: 'Tüm içerik, kullanıcı yetkileri ve sistem konsoluna tam erişiminiz var.',
    };
  }
  if (isPendingEditor(user)) {
    return {
      label: 'Editör Onayı Bekliyor',
      tone: 'pending',
      desc: 'Editörlük başvurunuz yönetici incelemesinde. Onaylandığında Editör Paneli menünüzde otomatik açılır.',
    };
  }
  if (user.role === 'editor') {
    return {
      label: 'Editör',
      tone: 'editor',
      desc: 'Haber oluşturma, taslak düzenleme ve yayınlama yetkiniz aktif.',
    };
  }
  return {
    label: 'Okur',
    tone: 'user',
    desc: 'Haberleri takip edebilir, widget tercihlerinizi saklayabilir ve dilerseniz editörlük başvurusu yapabilirsiniz.',
  };
}

const ProfileEditorForm = ({ user }) => {
  const [name, setName] = useState(user.name || '');
  const [nickname, setNickname] = useState(user.nickname || '');
  const [bio, setBio] = useState(user.bio || '');
  const [avatar, setAvatar] = useState(user.avatar || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const fileInputRef = useRef(null);

  const roleMeta = getRoleMeta(user);
  const previewName = nickname.trim() || name.trim() || user.email;

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', msg: 'Lütfen yalnızca görsel dosyası (JPG, PNG, WEBP) seçin.' });
      return;
    }
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      setAvatar(dataUrl);
      setFeedback({ type: 'info', msg: 'Profil fotoğrafı hazır — kaydetmek için "Değişiklikleri Kaydet" butonuna basın.' });
    } catch {
      setFeedback({ type: 'error', msg: 'Görsel işlenirken bir hata oluştu.' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword && newPassword.length < 4) {
      setFeedback({ type: 'error', msg: 'Yeni şifre en az 4 karakter olmalıdır.' });
      return;
    }

    try {
      setSaving(true);
      await updateUserProfile(user.id, {
        name,
        nickname,
        bio,
        avatar,
        currentPassword: newPassword ? currentPassword : '',
        newPassword: newPassword || '',
      });
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'success', msg: 'Profil bilgileriniz başarıyla güncellendi!' });
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message || 'Profil güncellenemedi.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEditor = async () => {
    setApplying(true);
    setFeedback(null);
    try {
      await requestEditorRole(user.id);
      setFeedback({
        type: 'success',
        msg: 'Editörlük başvurunuz yönetici onayına gönderildi!',
      });
    } catch {
      setFeedback({ type: 'error', msg: 'Başvuru sırasında bir hata oluştu.' });
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="profile-grid">
      {/* Sol Sütun — Önizleme & Yetki Kartı */}
      <aside className="profile-aside">
        <div className="profile-card profile-identity-card">
          <div className="profile-avatar-block">
            <div className="profile-avatar-lg">
              {avatar ? (
                <img src={avatar} alt={previewName} />
              ) : (
                <span>{getInitials({ ...user, name, nickname })}</span>
              )}
            </div>
            <div className="profile-avatar-actions">
              <button
                type="button"
                className="profile-btn secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera size={15} /> Fotoğraf Yükle
              </button>
              {avatar && (
                <button
                  type="button"
                  className="profile-btn ghost-danger"
                  onClick={() => setAvatar('')}
                  title="Fotoğrafı kaldır"
                >
                  <Trash2 size={15} />
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleAvatarChange}
              />
            </div>
          </div>

          <div className="profile-preview-info">
            <h2>{previewName}</h2>
            {nickname.trim() && name.trim() && (
              <p className="profile-real-name">{name.trim()}</p>
            )}
            <p className="profile-email">{user.email}</p>
            <span className={`profile-role-pill ${roleMeta.tone}`}>
              {user.role === 'admin' && <Shield size={13} />}
              {user.role === 'editor' && !isPendingEditor(user) && <PenTool size={13} />}
              {isPendingEditor(user) && <Clock size={13} />}
              {user.role === 'user' && <User size={13} />}
              {roleMeta.label}
            </span>
          </div>
        </div>

        {/* Yetki ve Hızlı Geçiş Kartı */}
        <div className="profile-card profile-role-card">
          <h3>Yetki Durumu</h3>
          <p className="profile-role-desc">{roleMeta.desc}</p>

          <div className="profile-role-actions">
            {canAccessEditor(user) && (
              <Link to="/editor" className="profile-btn primary full">
                <PenTool size={15} /> Editör Paneline Git <ArrowRight size={14} />
              </Link>
            )}

            {user.role === 'admin' && (
              <Link to="/system-console" className="profile-btn dark full">
                <Shield size={15} /> Sistem Konsolu <ArrowRight size={14} />
              </Link>
            )}

            {user.role === 'user' && (
              <button
                type="button"
                className="profile-btn accent full"
                onClick={handleRequestEditor}
                disabled={applying}
              >
                <Sparkles size={15} /> {applying ? 'Gönderiliyor...' : 'Editörlük Başvurusu Yap'}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Sağ Sütun — Düzenleme Formu */}
      <form className="profile-card profile-form-card" onSubmit={handleSubmit}>
        <div className="profile-form-header">
          <h1>Profili Düzenle</h1>
          <p>Görünen adınızı, takma adınızı, biyografinizi ve şifrenizi buradan güncelleyebilirsiniz.</p>
        </div>

        {feedback && (
          <div className={`profile-feedback ${feedback.type}`}>
            {feedback.type === 'success' ? <CheckCircle size={17} /> : <AlertCircle size={17} />}
            <span>{feedback.msg}</span>
          </div>
        )}

        <div className="profile-field-row">
          <div className="profile-field">
            <label htmlFor="profile-nickname">Takma Ad (Nickname)</label>
            <input
              id="profile-nickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Örn: GezginOkur"
              maxLength={32}
            />
            <span className="profile-field-hint">
              Takma ad yazarsanız menüde ve sitede adınız yerine bu görünür.
            </span>
          </div>

          <div className="profile-field">
            <label htmlFor="profile-name">Ad Soyad</label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adınız ve soyadınız"
              required
            />
          </div>
        </div>

        <div className="profile-field">
          <label htmlFor="profile-bio">Hakkımda</label>
          <textarea
            id="profile-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Kendiniz hakkında kısa bir not..."
            maxLength={240}
          />
        </div>

        <div className="profile-divider" />

        <div className="profile-security-section">
          <h3><Lock size={16} /> Şifre Değiştir <span className="optional-tag">(İsteğe bağlı)</span></h3>
          <div className="profile-field-row">
            <div className="profile-field">
              <label htmlFor="current-pass">Mevcut Şifre</label>
              <input
                id="current-pass"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Mevcut şifreniz"
              />
            </div>
            <div className="profile-field">
              <label htmlFor="new-pass">Yeni Şifre</label>
              <input
                id="new-pass"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="En az 4 karakter"
              />
            </div>
          </div>
        </div>

        <div className="profile-form-footer">
          <button type="submit" className="profile-btn primary" disabled={saving}>
            <Save size={16} /> {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      </form>
    </div>
  );
};

const Profile = () => {
  const navigate = useNavigate();
  const currentUser = useCurrentUser();

  if (!currentUser) {
    return (
      <main className="profile-page">
        <div className="container">
          <div className="profile-guard-card">
            <User size={40} className="profile-guard-icon" />
            <h2>Profilinizi düzenlemek için giriş yapın</h2>
            <p>Takma ad, profil fotoğrafı ve yetki durumunuzu yönetmek için hesabınıza giriş yapmanız gerekir.</p>
            <button type="button" className="profile-btn primary" onClick={() => navigate('/login')}>
              Giriş Sayfasına Git <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="profile-page">
      <div className="container">
        <ProfileEditorForm key={currentUser.id} user={currentUser} />
      </div>
    </main>
  );
};

export default Profile;
