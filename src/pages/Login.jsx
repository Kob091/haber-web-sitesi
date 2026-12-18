import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, User, UserCheck, PenTool, AlertCircle, CheckCircle, AtSign } from 'lucide-react';
import { addUser, loginUser, syncSessionStorage, canAccessEditor } from '../services/api.js';
import './Login.css';

const Login = () => {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [signupRole, setSignupRole] = useState('user'); // 'user' (anında aktif) | 'editor' (onay bekler)
  const [formData, setFormData] = useState({ email: '', password: '', name: '', nickname: '' });
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (isLogin) {
      const user = await loginUser(formData.email, formData.password);
      if (user) {
        syncSessionStorage(user);
        if (canAccessEditor(user)) {
          navigate('/editor');
        } else {
          navigate('/');
        }
      } else {
        setError('E-posta veya şifre hatalı.');
      }
    } else {
      const created = await addUser({
        email: formData.email,
        password: formData.password,
        name: formData.name,
        nickname: formData.nickname,
        role: signupRole,
      });

      if (!created) {
        setError('Bu e-posta adresi ile zaten kayıt olunmuş.');
        return;
      }

      syncSessionStorage(created);

      if (created.approvalStatus === 'pending') {
        navigate('/profil');
      } else {
        navigate('/');
      }
    }
  };

  return (
    <div className="login-page">
      <div className="login-container glass-card hover-lift">
        <div className="login-header">
          <h1 className="logo-text text-center">HABER<span className="text-primary">PORTALI</span></h1>
          <p className="text-center text-muted mt-sm">
            {isLogin ? 'Hesabınıza giriş yapın' : 'Yeni hesap oluşturun'}
          </p>
        </div>

        {!isLogin && (
          <div className="role-selector mb-md">
            <button
              type="button"
              className={`role-btn ${signupRole === 'user' ? 'active' : ''}`}
              onClick={() => setSignupRole('user')}
            >
              <User size={17} /> Okur
            </button>
            <button
              type="button"
              className={`role-btn ${signupRole === 'editor' ? 'active admin-role' : ''}`}
              onClick={() => setSignupRole('editor')}
            >
              <PenTool size={17} /> Editör Başvurusu
            </button>
          </div>
        )}

        {!isLogin && signupRole === 'editor' && (
          <div className="login-info-note mb-md">
            <CheckCircle size={15} />
            <span>Editör hesapları yönetici onayından sonra aktif olur. Onaylanana kadar okur yetkileriyle profilinizi düzenleyebilirsiniz.</span>
          </div>
        )}

        {error && (
          <div className="login-error flex items-center gap-xs">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && (
          <div className="login-info-note mb-md">
            <CheckCircle size={15} />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          {!isLogin && (
            <>
              <div className="input-group">
                <UserCheck size={18} className="input-icon" />
                <input
                  type="text"
                  placeholder="Ad Soyad"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="input-group">
                <AtSign size={18} className="input-icon" />
                <input
                  type="text"
                  placeholder="Takma Ad / Nickname (isteğe bağlı)"
                  value={formData.nickname}
                  onChange={e => setFormData({ ...formData, nickname: e.target.value })}
                  maxLength={32}
                />
              </div>
            </>
          )}

          <div className="input-group">
            <Mail size={18} className="input-icon" />
            <input
              type="email"
              placeholder="E-posta adresi"
              value={formData.email}
              onChange={e => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>

          <div className="input-group">
            <Lock size={18} className="input-icon" />
            <input
              type="password"
              placeholder="Şifre"
              value={formData.password}
              onChange={e => setFormData({ ...formData, password: e.target.value })}
              required
            />
          </div>

          <button
            type="submit"
            className={`submit-btn ${!isLogin && signupRole === 'editor' ? 'bg-danger' : 'bg-primary'}`}
          >
            {isLogin ? 'Giriş Yap' : signupRole === 'editor' ? 'Editör Başvurusu Gönder' : 'Okur Olarak Kayıt Ol'}
          </button>
        </form>

        <div className="login-footer mt-md text-center">
          <p className="text-sm">
            {isLogin ? 'Hesabınız yok mu?' : 'Zaten hesabınız var mı?'}
            <button
              type="button"
              className="text-link ml-sm"
              onClick={() => { setIsLogin(!isLogin); setError(''); setInfoMsg(''); }}
            >
              {isLogin ? 'Kayıt Ol' : 'Giriş Yap'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
