import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Shield, Lock, LogOut,
  LayoutDashboard, Newspaper, Users, Settings, ScrollText,
  FileText, UserCheck, BarChart3,
  Search, Trash2, Plus, Save, Check, Clock,
  AlertTriangle, Info, CheckCircle, XCircle,
  Globe, Palette, Bell, Send, Archive, Play,
  Camera, Upload, Link2, Image as ImageIcon, Film, HardDrive, CloudOff, RefreshCw,
  FolderOpen, ExternalLink, Database, Download, RotateCcw, KeyRound, Eye
} from 'lucide-react';
import { db } from '../db.js';
import { useAllNews, useAllUsers, useLogs, useSettings, useStats, useDriveMedia } from '../hooks/useDB';
import {
  addNews, deleteNews, toggleNewsStatus, setNewsStatus, deleteUser, setUserRole, getDisplayName,
  saveAllSettings, resetDatabase, addDriveMedia, deleteDriveMedia, linkMediaToNews, unlinkMedia
} from '../services/api.js';
import { useGoogleAuth } from '../contexts/GoogleAuthContext';
import { resolveMediaFolder, getSavedMediaFolder, uploadFileToDrive, makeFilePublic, listDriveFiles, deleteDriveFile as deleteDriveFileAPI, getDriveThumbnailUrl, getDriveVideoThumbnailUrl, formatFileSize, getFileType } from '../services/googleDrive';
import { createSnapshot, listSnapshots, restoreSnapshot, deleteSnapshot } from '../services/snapshotService';
import { categories, authors } from '../data/lookups';
import './SecretAdmin.css';

const SECRET_PIN = import.meta.env.VITE_ADMIN_PIN || '2698';

function formatRelativeTime(ts, now) {
  if (!ts) return '';
  const diff = now - ts;
  if (diff < 60000) return 'Az önce';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} dk önce`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} saat önce`;
  return new Date(ts).toLocaleDateString('tr-TR');
}

// ─── PIN SCREEN ───────────────────────────────────────────
const PinScreen = ({ onSuccess }) => {
  const [digits, setDigits] = useState(['', '', '', '']);
  const [error, setError] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRefs = useRef([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleChange = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const newDigits = [...digits];
    newDigits[index] = value;
    setDigits(newDigits);
    setError(false);
    setErrorMsg('');
    if (value && index < 3) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) inputRefs.current[index - 1]?.focus();
    if (e.key === 'Enter') handleSubmit();
  };

  const handleSubmit = () => {
    if (digits.join('') === SECRET_PIN) {
      onSuccess();
    } else {
      setError(true);
      setErrorMsg('Hatalı PIN kodu.');
      setDigits(['', '', '', '']);
      inputRefs.current[0]?.focus();
    }
  };

  return (
    <div className="pin-screen">
      <div className="pin-container">
        <div className="pin-lock-icon"><Lock size={36} /></div>
        <h1 className="pin-title">SİSTEM KONSOLU</h1>
        <p className="pin-subtitle">Güvenlik kodunu girin</p>
        <div className="pin-input-group">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el; }}
              type="password"
              maxLength={1}
              value={d}
              onChange={e => handleChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              className={`pin-digit ${error ? 'error' : ''}`}
              autoComplete="off"
            />
          ))}
        </div>
        <button className="pin-enter-btn" onClick={handleSubmit}>Erişim Sağla</button>
        {errorMsg && <p className="pin-error-msg">{errorMsg}</p>}
        <p className="pin-hint">Yetkisiz erişim girişimleri loglanmaktadır.</p>
      </div>
    </div>
  );
};

// ─── TOAST ───────────────────────────────────────────────
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);
  const icons = { success: <CheckCircle size={18} />, error: <XCircle size={18} />, info: <Info size={18} /> };
  return <div className={`sa-toast ${type}`}>{icons[type]} {message}</div>;
};

// ─── MAIN SECRET ADMIN ──────────────────────────────────
const SecretAdmin = () => {
  const [authenticated, setAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const [newsSearch, setNewsSearch] = useState('');
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // DB live queries
  const newsList = useAllNews();
  const usersList = useAllUsers();
  const logs = useLogs(20);
  const settings = useSettings();
  const stats = useStats();
  const driveMediaList = useDriveMedia();

  // Google Auth
  const {
    isConfigured: isGoogleConfigured,
    isConnected: isGoogleConnected,
    user: googleUser,
    accessToken: googleAccessToken,
    tokenRenewalNeeded,
    backendRefreshEnabled,
    hasBackendRefreshToken,
    prepareAdminDriveAuth,
    connectGoogle,
    disconnectGoogle,
    renewSession,
    markTokenExpired,
    isLoading: googleLoading,
    getValidToken,
  } = useGoogleAuth();

  // Media upload state
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [mediaDragging, setMediaDragging] = useState(false);
  const [linkingMediaId, setLinkingMediaId] = useState(null);
  const [mediaFolder, setMediaFolder] = useState(() => getSavedMediaFolder());
  const [refreshingDrive, setRefreshingDrive] = useState(false);
  const mediaFileInputRef = useRef(null);

  // Snapshot Backup (Drive) state
  const [snapshots, setSnapshots] = useState([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState(null);

  // Settings draft state (sadece kullanıcı düzenlediğinde dolur)
  const [draftSettings, setDraftSettings] = useState(null);

  const [newNewsForm, setNewNewsForm] = useState({ title: '', summary: '', categoryId: 'guncel', author: '' });

  const showToast = useCallback((message, type = 'success') => setToast({ message, type }), []);

  const syncMissingDriveFiles = useCallback(async (files) => {
    const existing = await db.driveMedia.toArray();
    const existingIds = new Set(existing.map((m) => m.driveFileId));
    let importedCount = 0;

    for (const file of files) {
      if (existingIds.has(file.id)) continue;
      const type = getFileType(file.mimeType);
      if (type !== 'image' && type !== 'video') continue;

      await addDriveMedia({
        driveFileId: file.id,
        name: file.name,
        mimeType: file.mimeType,
        driveUrl: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
        thumbnailUrl: type === 'video' ? getDriveVideoThumbnailUrl(file.id, 800) : getDriveThumbnailUrl(file.id),
        directUrl: type === 'video'
          ? `https://drive.google.com/file/d/${file.id}/view`
          : `https://lh3.googleusercontent.com/d/${file.id}=w800`,
        type,
        size: file.size || '0',
        newsId: null,
      });
      importedCount++;
    }
    return importedCount;
  }, []);

  const handleDisconnectGoogle = useCallback(() => {
    disconnectGoogle();
    setMediaFolder(null);
  }, [disconnectGoogle]);

  // Medya veya Yedekleme sekmesi açıldığında Google GIS SDK'yı yalnızca Admin Panelinde hazırla (popup açmaz)
  useEffect(() => {
    if (authenticated && (activeTab === 'media' || activeTab === 'backups') && isGoogleConfigured) {
      prepareAdminDriveAuth();
    }
  }, [authenticated, activeTab, isGoogleConfigured, prepareAdminDriveAuth]);

  const loadSnapshots = useCallback(async () => {
    const validToken = await getValidToken();
    if (!validToken) return;
    try {
      setLoadingSnapshots(true);
      const list = await listSnapshots(validToken);
      setSnapshots(list);
    } catch (err) {
      console.error('Snapshot list error:', err);
      showToast('Drive yedek listesi alınamadı', 'error');
    } finally {
      setLoadingSnapshots(false);
    }
  }, [getValidToken, showToast]);

  useEffect(() => {
    if (!authenticated || !isGoogleConnected || activeTab !== 'backups') return;
    let cancelled = false;
    (async () => {
      const validToken = await getValidToken();
      if (!validToken || cancelled) return;
      try {
        setLoadingSnapshots(true);
        const list = await listSnapshots(validToken);
        if (!cancelled) setSnapshots(list);
      } catch (err) {
        if (!cancelled) {
          console.error('Snapshot list error:', err);
          showToast('Drive yedek listesi alınamadı', 'error');
        }
      } finally {
        if (!cancelled) setLoadingSnapshots(false);
      }
    })();
    return () => { cancelled = true; };
  }, [authenticated, isGoogleConnected, googleAccessToken, activeTab, getValidToken, showToast]);

  const handleCreateSnapshot = async () => {
    const validToken = await getValidToken();
    if (!validToken) {
      showToast('Önce Google Drive hesabınızı bağlayın veya oturumu yenileyin.', 'error');
      return;
    }
    try {
      setCreatingSnapshot(true);
      const result = await createSnapshot(validToken);
      showToast(`Yedek alındı: ${result.fileName} (${result.recordCount} kayıt)`);
      await loadSnapshots();
    } catch (err) {
      console.error('Create snapshot error:', err);
      showToast(`Yedek oluşturulamadı: ${err.message}`, 'error');
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handleRestoreSnapshot = async (fileId) => {
    const validToken = await getValidToken();
    if (!validToken) {
      showToast('Geri yükleme için geçerli Drive oturumu gerekiyor.', 'error');
      return;
    }
    try {
      setRestoringId(fileId);
      const result = await restoreSnapshot(fileId, validToken);
      setConfirmRestoreId(null);
      showToast(`Yedek geri yüklendi! (${result.recordCount} kayıt senkronize edildi)`);
    } catch (err) {
      console.error('Restore snapshot error:', err);
      showToast(`Geri yükleme başarısız: ${err.message}`, 'error');
    } finally {
      setRestoringId(null);
    }
  };

  const handleDeleteSnapshot = async (fileId) => {
    const validToken = await getValidToken();
    if (!validToken) {
      showToast('Silme işlemi için geçerli Drive oturumu gerekiyor.', 'error');
      return;
    }
    try {
      await deleteSnapshot(fileId, validToken);
      showToast("Yedek dosyası Drive'dan silindi.");
      await loadSnapshots();
    } catch (err) {
      console.error('Delete snapshot error:', err);
      showToast('Yedek silinemedi', 'error');
    }
  };

  const handleDownloadLocalBackup = async () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        news: await db.news.toArray(),
        users: await db.users.toArray(),
        settings: await db.settings.toArray(),
        logs: await db.logs.toArray(),
        breakingNews: await db.breakingNews.toArray(),
        driveMedia: await db.driveMedia.toArray(),
        categories: await db.categories.toArray(),
        authors: await db.authors.toArray(),
        marketData: await db.marketData.toArray(),
        weatherData: await db.weatherData.toArray(),
        pharmacyData: await db.pharmacyData.toArray(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `haberportali_local_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Yerel JSON yedeği indirildi!');
    } catch {
      showToast('Yerel yedek oluşturulamadı', 'error');
    }
  };

  const loadDriveFiles = useCallback(async () => {
    const validToken = await getValidToken();
    if (!validToken) {
      showToast('Google Drive oturum süresi dolmuş. Yukarıdan "Oturumu Yenile" butonuna tıklayın.', 'info');
      return;
    }
    try {
      setRefreshingDrive(true);
      const existingMedia = await db.driveMedia.toArray();
      const existingIds = existingMedia.map((m) => m.driveFileId).filter(Boolean);
      const folder = await resolveMediaFolder(validToken, existingIds);
      setMediaFolder(folder);
      const files = await listDriveFiles(validToken, folder.id);
      const imported = await syncMissingDriveFiles(files);
      if (imported > 0) {
        showToast(`"${folder.name}" klasöründen ${imported} yeni medya senkronize edildi!`);
      } else {
        showToast(`"${folder.name}" klasörü güncel (${files.length} dosya).`, 'info');
      }
    } catch (err) {
      if (err?.message === 'GOOGLE_AUTH_EXPIRED') {
        markTokenExpired();
        showToast('Google Drive oturumu geçersiz veya süresi dolmuş. "Oturumu Yenile"ye tıklayın.', 'error');
      } else {
        console.error('Drive files load error:', err);
        showToast('Drive dosyaları yüklenemedi', 'error');
      }
    } finally {
      setRefreshingDrive(false);
    }
  }, [getValidToken, markTokenExpired, syncMissingDriveFiles, showToast]);

  // Drive klasörünü ve dosyaları canlı olarak Drive API'den doğrula
  useEffect(() => {
    if (!authenticated || !isGoogleConnected || activeTab !== 'media') return;
    let cancelled = false;
    (async () => {
      const validToken = await getValidToken();
      if (!validToken || cancelled) return;
      try {
        setRefreshingDrive(true);
        const existingMedia = await db.driveMedia.toArray();
        const existingIds = existingMedia.map((m) => m.driveFileId).filter(Boolean);
        const folder = await resolveMediaFolder(validToken, existingIds);
        if (cancelled) return;
        setMediaFolder(folder);
        const files = await listDriveFiles(validToken, folder.id);
        if (cancelled) return;
        const imported = await syncMissingDriveFiles(files);
        if (!cancelled && imported > 0) {
          showToast(`"${folder.name}" klasöründen ${imported} medya senkronize edildi!`);
        }
      } catch (err) {
        if (!cancelled) {
          if (err?.message === 'GOOGLE_AUTH_EXPIRED') {
            markTokenExpired();
          } else {
            console.error('Drive files load error:', err);
            showToast('Drive dosyaları yüklenemedi', 'error');
          }
        }
      } finally {
        if (!cancelled) setRefreshingDrive(false);
      }
    })();
    return () => { cancelled = true; };
  }, [authenticated, isGoogleConnected, googleAccessToken, activeTab, getValidToken, markTokenExpired, syncMissingDriveFiles, showToast]);

  // Medya yükleme handler
  const handleMediaUpload = async (files) => {
    if (!isGoogleConnected) {
      showToast('Önce Google hesabınızı bağlayın!', 'error');
      return;
    }

    const validToken = await getValidToken();
    if (!validToken) {
      showToast('Google oturum süresi dolmuş. Yukarıdan "Oturumu Yenile" butonuna tıklayın.', 'error');
      return;
    }

    let targetFolder = mediaFolder;
    if (!targetFolder?.id) {
      const existingMedia = await db.driveMedia.toArray();
      const existingIds = existingMedia.map((m) => m.driveFileId).filter(Boolean);
      targetFolder = await resolveMediaFolder(validToken, existingIds);
      setMediaFolder(targetFolder);
    }

    for (const file of files) {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        showToast(`"${file.name}" desteklenmiyor. Sadece resim/video yüklenebilir.`, 'error');
        continue;
      }

      try {
        setIsUploading(true);
        setUploadProgress(0);

        const uploaded = await uploadFileToDrive(file, validToken, targetFolder.id, (p) => setUploadProgress(p));
        const publicData = await makeFilePublic(uploaded.id, validToken);
        const fileType = getFileType(uploaded.mimeType);

        await addDriveMedia({
          driveFileId: uploaded.id,
          name: uploaded.name,
          mimeType: uploaded.mimeType,
          driveUrl: publicData.webViewLink || uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
          thumbnailUrl: fileType === 'video' ? getDriveVideoThumbnailUrl(uploaded.id, 800) : getDriveThumbnailUrl(uploaded.id),
          directUrl: fileType === 'video'
            ? `https://drive.google.com/file/d/${uploaded.id}/view`
            : `https://lh3.googleusercontent.com/d/${uploaded.id}=w800`,
          type: fileType,
          size: uploaded.size,
          newsId: null,
        });

        showToast(`"${file.name}" → "${targetFolder.name}" klasörüne yüklendi!`);
      } catch (err) {
        console.error('Upload error:', err);
        showToast(`"${file.name}" yüklenemedi: ${err.message}`, 'error');
      }
    }

    setIsUploading(false);
    setUploadProgress(null);
    await loadDriveFiles();
  };

  // Medya silme handler
  const handleDeleteMedia = async (media) => {
    try {
      const validToken = await getValidToken();
      if (validToken) {
        await deleteDriveFileAPI(media.driveFileId, validToken);
      }
      await deleteDriveMedia(media.id);
      showToast('Medya silindi!');
      await loadDriveFiles();
    } catch (err) {
      console.error('Delete error:', err);
      showToast('Medya silinemedi', 'error');
    }
  };

  // Habere bağlama handler ("0" → bağlantıyı kaldır, "" → seçim yok)
  const handleLinkMedia = async (mediaId, newsId) => {
    if (!newsId) return;
    try {
      if (newsId === '0') {
        await unlinkMedia(mediaId);
        showToast('Medya bağlantısı kaldırıldı');
      } else {
        await linkMediaToNews(mediaId, parseInt(newsId, 10));
        showToast('Medya habere bağlandı!');
      }
      setLinkingMediaId(null);
    } catch {
      showToast('İşlem başarısız', 'error');
    }
  };

  const handleMediaDragOver = (e) => { e.preventDefault(); setMediaDragging(true); };
  const handleMediaDragLeave = (e) => { e.preventDefault(); setMediaDragging(false); };
  const handleMediaDrop = (e) => {
    e.preventDefault();
    setMediaDragging(false);
    if (e.dataTransfer.files?.length > 0) {
      handleMediaUpload(Array.from(e.dataTransfer.files));
    }
  };
  const handleMediaFileSelect = (e) => {
    if (e.target.files?.length > 0) {
      handleMediaUpload(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const currentDate = new Date(nowTs).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const currentTime = new Date(nowTs).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  // Category stats
  const catStats = categories.filter(c => c.id !== 'resmi-ilanlar').map(cat => ({
    label: cat.title, count: newsList.filter(n => n.categoryId === cat.id).length
  }));
  const maxCount = Math.max(...catStats.map(c => c.count), 1);

  const handleDeleteNews = async (id) => { await deleteNews(id); showToast('Haber silindi'); };
  const handleToggleNews = async (id) => {
    const s = await toggleNewsStatus(id);
    showToast(s === 'published' ? 'Haber yayına alındı!' : 'Haber taslağa çekildi!');
  };
  const handleApproveNews = async (id) => {
    await setNewsStatus(id, 'published');
    showToast('Haber onaylandı ve yayına alındı!');
  };
  const handleReturnToDraft = async (id) => {
    await setNewsStatus(id, 'draft');
    showToast('Haber taslağa geri çekildi.', 'info');
  };

  const handleAddNews = async (e) => {
    e.preventDefault();
    if (!newNewsForm.title.trim()) return;
    const cat = categories.find(c => c.id === newNewsForm.categoryId);
    await addNews({
      title: newNewsForm.title, summary: newNewsForm.summary,
      content: newNewsForm.summary, categoryId: newNewsForm.categoryId,
      category: cat?.title || 'Güncel', author: newNewsForm.author || 'Admin',
      image: 'https://images.unsplash.com/photo-1504711434969-e33886168d3c?w=600&q=80',
      date: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      status: 'published',
    });
    setNewNewsForm({ title: '', summary: '', categoryId: 'guncel', author: '' });
    showToast('Yeni haber eklendi!');
  };

  const handleDeleteUser = async (id) => {
    const ok = await deleteUser(id);
    showToast(ok ? 'Kullanıcı silindi' : 'Ana admin silinemez!', ok ? 'success' : 'error');
  };

  const handleRoleChange = async (id, newRole) => {
    const ok = await setUserRole(id, newRole, 'approved');
    showToast(ok ? 'Kullanıcı yetkisi güncellendi!' : 'Ana admin değiştirilemez!', ok ? 'success' : 'error');
  };

  const handleApproveEditor = async (id) => {
    const ok = await setUserRole(id, 'editor', 'approved');
    if (ok) showToast('Editör başvurusu onaylandı!');
  };

  const handleRejectEditor = async (id) => {
    const ok = await setUserRole(id, 'user', 'approved');
    if (ok) showToast('Başvuru reddedildi, kullanıcı Okur rolüne alındı.', 'info');
  };

  const pendingEditors = usersList.filter((u) => u.role === 'editor' && u.approvalStatus === 'pending');
  const pendingNews = newsList.filter((n) => n.status === 'pending');

  const s = draftSettings ?? settings;

  const handleSaveSettings = async () => {
    if (s && Object.keys(s).length > 0) {
      await saveAllSettings(s);
      setDraftSettings(null);
      showToast('Ayarlar kaydedildi!');
    }
  };

  const filteredNews = newsSearch
    ? newsList.filter(n => n.title.toLowerCase().includes(newsSearch.toLowerCase()) || n.categoryId?.includes(newsSearch.toLowerCase()))
    : newsList;

  const getCatTitle = (id) => categories.find(c => c.id === id)?.title || id;
  const getCatColor = (id) => categories.find(c => c.id === id)?.color || '#6366f1';

  const themeColors = ['#122d4a', '#1e3a5f', '#0f172a', '#1a1a2e', '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#22c55e', '#06b6d4', '#f59e0b', '#64748b'];

  const navItems = [
    { id: 'dashboard', icon: <LayoutDashboard size={18} />, label: 'Dashboard' },
    { id: 'news', icon: <Newspaper size={18} />, label: 'Haberler', badge: pendingNews.length > 0 ? `${pendingNews.length} onay` : newsList.length },
    { id: 'media', icon: <Camera size={18} />, label: 'Medya (Drive)', badge: driveMediaList.length || null },
    { id: 'backups', icon: <Database size={18} />, label: 'Yedekleme (Drive)', badge: snapshots.length || null },
    { id: 'users', icon: <Users size={18} />, label: 'Kullanıcılar & Yetki', badge: pendingEditors.length > 0 ? `${pendingEditors.length} onay` : usersList.length },
    { id: 'settings', icon: <Settings size={18} />, label: 'Site Ayarları' },
    { id: 'logs', icon: <ScrollText size={18} />, label: 'Aktivite Logları' },
  ];

  const tabTitles = {
    dashboard: 'Dashboard',
    news: 'Haber Yönetimi & Onay Kuyruğu',
    media: 'Medya Yönetimi (Google Drive)',
    backups: 'Snapshot Yedekleme & Geri Yükleme',
    users: 'Kullanıcı Yönetimi',
    settings: 'Site Ayarları',
    logs: 'Aktivite Logları',
  };

  if (!authenticated) return <PinScreen onSuccess={() => setAuthenticated(true)} />;

  return (
    <div className="secret-admin">
      <aside className="sa-sidebar">
        <div className="sa-sidebar-brand">
          <div className="sa-brand-icon"><Shield size={20} /></div>
          <div className="sa-brand-text"><h3>HABER PORTALI</h3><span>Sistem Konsolu</span></div>
        </div>
        <nav className="sa-sidebar-nav">
          <p className="sa-nav-section-title">Ana Menü</p>
          {navItems.map(item => (
            <button
              key={item.id}
              className={`sa-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon} {item.label}
              {item.badge != null && <span className="nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="sa-sidebar-footer">
          <button className="sa-logout-btn" onClick={() => { setAuthenticated(false); window.location.href = '/'; }}>
            <LogOut size={16} /> Oturumu Kapat
          </button>
        </div>
      </aside>

      <main className="sa-main">
        <div className="sa-topbar">
          <div className="sa-topbar-left"><h2>{tabTitles[activeTab]}</h2><p>{currentDate} — {currentTime}</p></div>
          <div className="sa-topbar-right">
            <div className="sa-status-dot" title="Sistem Aktif" /><span style={{ fontSize: '0.8rem', color: '#64748b' }}>Aktif</span>
            <div className="sa-admin-avatar">SY</div>
          </div>
        </div>

        <div className="sa-content" key={activeTab}>

          {/* ══ DASHBOARD ══ */}
          {activeTab === 'dashboard' && (<>
            <div className="sa-stats-grid">
              <div className="sa-stat-card"><div className="sa-stat-header"><div className="sa-stat-icon purple"><FileText size={22} /></div><span className="sa-stat-change up">↑ {stats.publishedNews}</span></div><div className="sa-stat-value">{stats.totalNews}</div><div className="sa-stat-label">Toplam Haber</div></div>
              <div className="sa-stat-card"><div className="sa-stat-header"><div className="sa-stat-icon green"><UserCheck size={22} /></div><span className="sa-stat-change up">↑ {stats.totalUsers}</span></div><div className="sa-stat-value">{stats.totalUsers}</div><div className="sa-stat-label">Kayıtlı Kullanıcı</div></div>
              <div className="sa-stat-card"><div className="sa-stat-header"><div className="sa-stat-icon amber"><BarChart3 size={22} /></div><span className="sa-stat-change up">Aktif</span></div><div className="sa-stat-value">{stats.publishedNews}</div><div className="sa-stat-label">Yayındaki Haber</div></div>
              <div className="sa-stat-card"><div className="sa-stat-header"><div className="sa-stat-icon pink"><Archive size={22} /></div><span className="sa-stat-change down">{stats.pendingNews > 0 ? `${stats.pendingNews} onay` : 'Bekliyor'}</span></div><div className="sa-stat-value">{stats.draftNews + stats.pendingNews}</div><div className="sa-stat-label">Taslak &amp; Onay Bekleyen</div></div>
            </div>
            <div className="sa-charts-grid">
              <div className="sa-chart-card"><h3>Kategori Bazlı Haber Dağılımı</h3>
                <div className="sa-bar-chart">{catStats.map((cat, idx) => (
                  <div className="sa-bar-row" key={cat.label}><span className="sa-bar-label">{cat.label}</span>
                    <div className="sa-bar-track"><div className={`sa-bar-fill c${idx + 1}`} style={{ width: `${Math.max((cat.count / maxCount) * 100, 12)}%` }}>{cat.count}</div></div>
                  </div>))}</div>
              </div>
              <div className="sa-chart-card"><h3>Son Aktiviteler</h3>
                <div className="sa-activity-list">{logs.slice(0, 5).map(log => (
                  <div className="sa-activity-item" key={log.id}>
                    <div className={`sa-activity-dot ${log.type === 'success' ? 'green' : log.type === 'info' ? 'blue' : log.type === 'warning' ? 'amber' : 'red'}`} />
                    <div><div className="sa-activity-text"><strong>{log.title}</strong></div><div className="sa-activity-time">{formatRelativeTime(log.createdAt, nowTs)}</div></div>
                  </div>))}</div>
              </div>
            </div>
            <div className="sa-table-card"><div className="sa-table-header"><h3>Son Haberler</h3></div>
              <table className="sa-table"><thead><tr><th>Başlık</th><th>Kategori</th><th>Durum</th><th>Tarih</th></tr></thead>
                <tbody>{newsList.slice(0, 5).map(n => (<tr key={n.id}>
                  <td style={{ maxWidth: 350, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</td>
                  <td><span className="category-badge" style={{ background: `${getCatColor(n.categoryId)}20`, color: getCatColor(n.categoryId) }}>{getCatTitle(n.categoryId)}</span></td>
                  <td><span className="category-badge" style={{ background: n.status === 'published' ? 'rgba(34,197,94,0.12)' : n.status === 'pending' ? 'rgba(56,189,248,0.16)' : 'rgba(245,158,11,0.12)', color: n.status === 'published' ? '#22c55e' : n.status === 'pending' ? '#38bdf8' : '#f59e0b' }}>{n.status === 'published' ? 'Yayında' : n.status === 'pending' ? 'Onay Bekliyor' : 'Taslak'}</span></td>
                  <td style={{ color: '#64748b', fontSize: '0.82rem' }}>{n.date}</td>
                </tr>))}</tbody></table>
            </div>
          </>)}

          {/* ══ NEWS ══ */}
          {activeTab === 'news' && (<>
            {pendingNews.length > 0 && (
              <div className="sa-pending-card">
                <div className="sa-table-header">
                  <h3><Clock size={18} style={{ color: '#f59e0b' }} /> Onay Bekleyen Haberler ({pendingNews.length})</h3>
                </div>
                <div className="sa-pending-list">
                  {pendingNews.map((n) => (
                    <div className="sa-pending-row" key={n.id}>
                      <div>
                        <div style={{ fontWeight: 600, color: '#f1f5f9' }}>{n.title}</div>
                        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                          {getCatTitle(n.categoryId)} · {n.author || 'Editör'} · {n.date} {n.time}
                        </div>
                      </div>
                      <div className="sa-pending-actions">
                        <a href={`/taslak-onizleme/${n.id}`} target="_blank" rel="noopener noreferrer" className="action-btn drive-open">
                          <Eye size={14} /> Önizle
                        </a>
                        <button className="action-btn approve" onClick={() => handleApproveNews(n.id)}>
                          <Check size={14} /> Onayla &amp; Yayınla
                        </button>
                        <button className="action-btn edit" onClick={() => handleReturnToDraft(n.id)}>
                          <Archive size={14} /> Taslağa Çek
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form className="sa-add-news-form" onSubmit={handleAddNews}>
              <h3><Plus size={18} /> Hızlı Haber Ekle</h3>
              <div className="sa-form-group"><label>Başlık</label>
                <input className="sa-form-input" placeholder="Haber başlığı..." value={newNewsForm.title} onChange={e => setNewNewsForm({ ...newNewsForm, title: e.target.value })} required /></div>
              <div className="sa-form-group"><label>Özet</label>
                <textarea className="sa-form-textarea" placeholder="Özet..." value={newNewsForm.summary} onChange={e => setNewNewsForm({ ...newNewsForm, summary: e.target.value })} style={{ minHeight: 80 }} /></div>
              <div className="sa-form-row">
                <div className="sa-form-group"><label>Kategori</label>
                  <select className="sa-form-input" value={newNewsForm.categoryId} onChange={e => setNewNewsForm({ ...newNewsForm, categoryId: e.target.value })}>
                    {categories.filter(c => c.id !== 'resmi-ilanlar').map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>
                <div className="sa-form-group"><label>Yazar</label>
                  <select className="sa-form-input" value={newNewsForm.author} onChange={e => setNewNewsForm({ ...newNewsForm, author: e.target.value })}>
                    <option value="">Seçin...</option>{authors.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}</select></div>
              </div>
              <button className="sa-add-btn" type="submit"><Plus size={16} /> Ekle &amp; Yayınla</button>
            </form>
            <div className="sa-table-card">
              <div className="sa-table-header"><h3>Tüm Haberler ({filteredNews.length})</h3>
                <div className="sa-search-box"><Search size={16} /><input placeholder="Ara..." value={newsSearch} onChange={e => setNewsSearch(e.target.value)} /></div></div>
              <div style={{ overflowX: 'auto' }}><table className="sa-table"><thead><tr><th>ID</th><th>Başlık</th><th>Kategori</th><th>Durum</th><th>İşlemler</th></tr></thead>
                <tbody>{filteredNews.slice(0, 30).map(n => (<tr key={n.id}>
                  <td style={{ color: '#475569', fontFamily: 'monospace' }}>#{n.id}</td>
                  <td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</td>
                  <td><span className="category-badge" style={{ background: `${getCatColor(n.categoryId)}20`, color: getCatColor(n.categoryId) }}>{getCatTitle(n.categoryId)}</span></td>
                  <td><span className="category-badge" style={{ background: n.status === 'published' ? 'rgba(34,197,94,0.12)' : n.status === 'pending' ? 'rgba(56,189,248,0.16)' : 'rgba(245,158,11,0.12)', color: n.status === 'published' ? '#22c55e' : n.status === 'pending' ? '#38bdf8' : '#f59e0b' }}>{n.status === 'published' ? 'Yayında' : n.status === 'pending' ? 'Onay Bekliyor' : 'Taslak'}</span></td>
                  <td>
                    {n.status === 'pending' ? (
                      <>
                        <button className="action-btn approve" onClick={() => handleApproveNews(n.id)}><Check size={14} /> Onayla</button>
                        <button className="action-btn edit" onClick={() => handleReturnToDraft(n.id)}><Archive size={14} /> Taslak</button>
                      </>
                    ) : (
                      <button className="action-btn edit" onClick={() => handleToggleNews(n.id)}>{n.status === 'published' ? <><Archive size={14} /> Taslak</> : <><Send size={14} /> Yayınla</>}</button>
                    )}
                    <button className="action-btn delete" onClick={() => handleDeleteNews(n.id)}><Trash2 size={14} /> Sil</button>
                  </td>
                </tr>))}</tbody></table></div>
            </div>
          </>)}

          {/* ══ USERS & PERMISSIONS ══ */}
          {activeTab === 'users' && (<>
            {pendingEditors.length > 0 && (
              <div className="sa-pending-card">
                <div className="sa-table-header">
                  <h3><Clock size={18} style={{ color: '#f59e0b' }} /> Onay Bekleyen Editör Başvuruları ({pendingEditors.length})</h3>
                </div>
                <div className="sa-pending-list">
                  {pendingEditors.map((u) => (
                    <div className="sa-pending-row" key={u.id}>
                      <div className="sa-user-cell">
                        <div className="sa-user-avatar">
                          {u.avatar ? <img src={u.avatar} alt="" /> : (getDisplayName(u).slice(0, 2).toUpperCase())}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: '#f1f5f9' }}>{getDisplayName(u)}</div>
                          <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{u.email}</div>
                        </div>
                      </div>
                      <div className="sa-pending-actions">
                        <button className="action-btn approve" onClick={() => handleApproveEditor(u.id)}>
                          <Check size={14} /> Editör Olarak Onayla
                        </button>
                        <button className="action-btn delete" onClick={() => handleRejectEditor(u.id)}>
                          <XCircle size={14} /> Reddet (Okur Yap)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="sa-table-card">
              <div className="sa-table-header">
                <h3>Kullanıcı ve Yetki Yönetimi ({usersList.length})</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Admin rolü yalnızca buradan yükseltilebilir</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Kullanıcı</th>
                      <th>E-posta</th>
                      <th>Durum</th>
                      <th>Yetki (Rol)</th>
                      <th>Kayıt</th>
                      <th>İşlem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: '#475569' }}>Henüz kullanıcı yok.</td></tr>
                    ) : (usersList.map((u) => {
                      const isRoot = u.email === 'admin@haberportali.example';
                      const isPending = u.role === 'editor' && u.approvalStatus === 'pending';
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="sa-user-cell">
                              <div className="sa-user-avatar">
                                {u.avatar ? <img src={u.avatar} alt="" /> : (getDisplayName(u).slice(0, 2).toUpperCase())}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600 }}>{getDisplayName(u)}</div>
                                {u.nickname && u.name && (
                                  <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{u.name}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={{ color: '#94a3b8' }}>{u.email}</td>
                          <td>
                            <span className={`sa-approval-badge ${isPending ? 'pending' : 'approved'}`}>
                              {isPending ? <><Clock size={12} /> Onay Bekliyor</> : <><CheckCircle size={12} /> Onaylı</>}
                            </span>
                          </td>
                          <td>
                            <select
                              className={`sa-role-select ${u.role}`}
                              value={u.role}
                              disabled={isRoot}
                              onChange={(e) => handleRoleChange(u.id, e.target.value)}
                              title={isRoot ? 'Ana yönetici değiştirilemez' : 'Kullanıcı yetkisini değiştir'}
                            >
                              <option value="user">Okur</option>
                              <option value="editor">Editör</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td style={{ color: '#64748b', fontSize: '0.82rem' }}>{formatRelativeTime(u.createdAt, nowTs)}</td>
                          <td>
                            {isPending && (
                              <button className="action-btn approve" onClick={() => handleApproveEditor(u.id)} title="Onayla">
                                <Check size={14} /> Onayla
                              </button>
                            )}
                            <button className="action-btn delete" onClick={() => handleDeleteUser(u.id)} disabled={isRoot}>
                              <Trash2 size={14} /> Sil
                            </button>
                          </td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>
            </div>
          </>)}

          {/* ══ SETTINGS ══ */}
          {activeTab === 'settings' && s && (
            <div className="sa-settings-grid">
              <div className="sa-settings-card">
                <h3><Globe size={18} /> Genel Ayarlar</h3>
                <div className="sa-form-group"><label>Site Başlığı</label>
                  <input className="sa-form-input" value={s.siteTitle || ''} onChange={e => setDraftSettings({ ...s, siteTitle: e.target.value })} /></div>
                <div className="sa-form-group"><label>Site Açıklaması</label>
                  <textarea className="sa-form-textarea" value={s.siteDesc || ''} onChange={e => setDraftSettings({ ...s, siteDesc: e.target.value })} /></div>
                <button className="sa-save-btn" onClick={handleSaveSettings}><Save size={16} /> Kaydet</button>
              </div>
              <div className="sa-settings-card">
                <h3><Palette size={18} /> Tema Rengi</h3>
                <div className="sa-color-grid" style={{ marginBottom: 24 }}>
                  {themeColors.map(c => <div key={c} className={`sa-color-swatch ${s.themeColor === c ? 'selected' : ''}`} style={{ background: c }}
                    onClick={() => setDraftSettings({ ...s, themeColor: c })} />)}
                </div>
                <h3 style={{ marginTop: 16 }}><Bell size={18} /> Sistem Kontrolleri</h3>
                <div>
                  {[{ k: 'maintenanceMode', t: 'Bakım Modu', d: 'Siteyi geçici kapatır' }, { k: 'emailNotifs', t: 'E-posta Bildirimleri', d: 'Yeni haber bildirimleri' }, { k: 'autoPublish', t: 'Otomatik Yayınlama', d: 'Taslakları otomatik yayınlar' }].map(item => (
                    <div className="sa-toggle-row" key={item.k}>
                      <div className="sa-toggle-info"><h4>{item.t}</h4><p>{item.d}</p></div>
                      <label className="sa-toggle"><input type="checkbox" checked={!!s[item.k]} onChange={e => setDraftSettings({ ...s, [item.k]: e.target.checked })} /><span className="sa-toggle-slider" /></label>
                    </div>
                  ))}
                </div>
                <h3 style={{ marginTop: 24 }}><AlertTriangle size={18} /> Veritabanı İşlemleri</h3>
                <div className="sa-toggle-row">
                  <div className="sa-toggle-info"><h4>Veritabanını Sıfırla</h4><p>Tüm haberleri ve logları temizleyip varsayılan verileri yeniden yükler</p></div>
                  <button className="sa-add-btn" style={{ background: '#dc2626' }} onClick={async () => { await resetDatabase(); showToast('Veritabanı sıfırlandı ve yeniden dolduruldu!'); }}>Sıfırla</button>
                </div>
              </div>
            </div>
          )}

          {/* ══ MEDIA (DRIVE) ══ */}
          {activeTab === 'media' && (<>
            <div className="sa-google-connect-card">
              <div className="sa-google-card-left">
                <div className={`sa-google-status-icon ${isGoogleConnected ? 'connected' : ''}`}>
                  {isGoogleConnected ? <HardDrive size={24} /> : <CloudOff size={24} />}
                </div>
                <div className="sa-google-info">
                  <h3>{isGoogleConnected ? 'Google Drive Bağlı' : 'Google Drive Bağlı Değil'}</h3>
                  {isGoogleConnected && googleUser ? (
                    <div className="sa-google-user-block">
                      <div className="sa-google-user">
                        {googleUser.picture && <img src={googleUser.picture} alt="" className="sa-google-avatar" referrerPolicy="no-referrer" />}
                        <div>
                          <span className="sa-google-name">{googleUser.name}</span>
                          <span className="sa-google-email">{googleUser.email}</span>
                        </div>
                      </div>
                      <div className="sa-drive-pills-row">
                        {mediaFolder && (
                          <a
                            href={mediaFolder.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sa-drive-folder-pill"
                            title="Bağlı Google Drive klasörünü yeni sekmede aç"
                          >
                            <FolderOpen size={13} />
                            <span>Bağlı Klasör: {mediaFolder.name}</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                        {hasBackendRefreshToken ? (
                          <span className="sa-drive-refresh-pill active">
                            <KeyRound size={12} /> Otomatik Token Yenileme Aktif (0 Popup)
                          </span>
                        ) : backendRefreshEnabled ? (
                          <span className="sa-drive-refresh-pill ready">
                            <KeyRound size={12} /> Otomatik Yenileme Hazır (Tek Seferlik Bağlanın)
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <p>
                      {isGoogleConfigured
                        ? "Google Drive girişi yalnızca bu Admin Panelinden yapılır. Fotoğraf ve videoları yönetmek için hesabınızı bağlayın."
                        : 'Google Drive entegrasyonu için .env dosyasına VITE_GOOGLE_CLIENT_ID ekleyin.'}
                    </p>
                  )}
                </div>
              </div>
              <div className="sa-google-card-actions">
                {isGoogleConnected ? (
                  <button className="sa-google-disconnect-btn" onClick={handleDisconnectGoogle}>
                    <CloudOff size={16} /> Bağlantıyı Kes
                  </button>
                ) : (
                  <button className="sa-google-connect-btn" onClick={connectGoogle} disabled={googleLoading || !isGoogleConfigured}>
                    <svg width="18" height="18" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    {googleLoading ? 'Bağlanıyor...' : 'Google ile Bağlan'}
                  </button>
                )}
              </div>
            </div>

            {tokenRenewalNeeded && (
              <div className="sa-editor-status-card warning">
                <div className="sa-editor-status-icon warning">
                  <AlertTriangle size={20} />
                </div>
                <div className="sa-editor-status-content" style={{ flex: 1 }}>
                  <h4>Google Drive Oturum Süresi Doldu</h4>
                  <p>Medya yüklemeye ve senkronize etmeye devam etmek için oturumu tek tıkla yenileyin.</p>
                </div>
                <button className="sa-google-connect-btn" onClick={renewSession}>
                  <RefreshCw size={15} /> Oturumu Yenile
                </button>
              </div>
            )}

            {isGoogleConnected ? (
              <div className="sa-editor-status-card success">
                <div className="sa-editor-status-icon success">
                  <CheckCircle size={20} />
                </div>
                <div className="sa-editor-status-content">
                  <h4>
                    {mediaFolder
                      ? `Bağlı Drive Klasörü: ${mediaFolder.name}`
                      : refreshingDrive
                        ? 'Google Drive Klasörü Doğrulanıyor...'
                        : 'Google Drive Medya Senkronizasyonu Hazır'}
                  </h4>
                  <p>
                    {mediaFolder ? (
                      <>
                        Dosyalar doğrudan Google Drive hesabınızdaki <strong>&ldquo;{mediaFolder.name}&rdquo;</strong> klasöründen çekiliyor ve yeni yüklemeler bu klasöre kaydediliyor.{' '}
                        <a
                          href={mediaFolder.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="sa-drive-inline-link"
                        >
                          Drive&apos;da Aç <ExternalLink size={12} />
                        </a>
                      </>
                    ) : refreshingDrive ? (
                      "Mevcut medya dosyalarınızın bulunduğu gerçek Google Drive klasörü sorgulanıyor..."
                    ) : (
                      'Bağlı orijinal Drive klasörünü doğrulamak için yukarıdan "Oturumu Yenile" veya "Drive ile Senkronize Et" butonuna tıklayın.'
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div className="sa-editor-status-card warning">
                <div className="sa-editor-status-icon warning">
                  <AlertTriangle size={20} />
                </div>
                <div className="sa-editor-status-content">
                  <h4>Google Drive Bağlı Değil — Yeni Yüklemeler Lokalde Tutulur</h4>
                  <p>
                    Hesabınızı yukarıdan bağladığınızda Google Drive&apos;daki orijinal medya klasörünüz API üzerinden otomatik algılanır ve gerçek klasör adı burada gösterilir.
                    {driveMediaList.length > 0 && ` Aşağıdaki ${driveMediaList.length} kayıt doğrudan Google Drive dosya bağlantılarından listelenmektedir.`}
                  </p>
                </div>
              </div>
            )}

            {isGoogleConnected && (
              <div
                className={`sa-media-dropzone ${mediaDragging ? 'dragging' : ''} ${isUploading ? 'uploading' : ''}`}
                onDragOver={handleMediaDragOver}
                onDragLeave={handleMediaDragLeave}
                onDrop={handleMediaDrop}
              >
                {isUploading ? (
                  <div className="sa-upload-progress">
                    <div className="sa-progress-circle">
                      <svg viewBox="0 0 36 36">
                        <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="rgba(99,102,241,0.15)" strokeWidth="3" />
                        <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#818cf8" strokeWidth="3" strokeDasharray={`${uploadProgress}, 100`} strokeLinecap="round" />
                      </svg>
                      <span className="sa-progress-text">{uploadProgress}%</span>
                    </div>
                    <p>Yükleniyor...</p>
                  </div>
                ) : (
                  <>
                    <Upload size={40} />
                    <h4>Fotoğraf veya Video Yükle</h4>
                    <p>Sürükle &amp; bırak veya dosya seçin — doğrudan Google Drive'a yüklenecek</p>
                    <button className="sa-media-select-btn" onClick={() => mediaFileInputRef.current?.click()}>
                      <Camera size={16} /> Dosya Seç
                    </button>
                    <input
                      ref={mediaFileInputRef}
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={handleMediaFileSelect}
                    />
                  </>
                )}
              </div>
            )}

            {(isGoogleConnected || driveMediaList.length > 0) && (
              <div className="sa-media-gallery-card">
                <div className="sa-table-header">
                  <h3><ImageIcon size={18} /> Yüklenen Medyalar ({driveMediaList.length})</h3>
                  {isGoogleConnected && (
                    <button className="sa-media-refresh-btn" onClick={loadDriveFiles} disabled={refreshingDrive}>
                      <RefreshCw size={14} className={refreshingDrive ? 'spinning' : ''} /> Drive ile Senkronize Et
                    </button>
                  )}
                </div>
                {driveMediaList.length === 0 ? (
                  <div className="sa-media-empty">
                    <Camera size={48} />
                    <p>Henüz medya yüklenmedi.</p>
                    <span>Yukarıdaki alandan fotoğraf veya video yükleyin.</span>
                  </div>
                ) : (
                  <div className="sa-media-grid">
                    {driveMediaList.map(media => (
                      <div className="sa-media-item" key={media.id}>
                        <div className="sa-media-thumb">
                          {media.type === 'video' ? (
                            <div className="sa-media-video-thumb has-poster">
                              <img
                                src={media.thumbnailUrl || getDriveVideoThumbnailUrl(media.driveFileId, 400)}
                                alt={media.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => { e.target.style.display = 'none'; }}
                              />
                              <div className="sa-video-play-pill"><Play size={18} fill="currentColor" /></div>
                            </div>
                          ) : (
                            <img
                              src={media.thumbnailUrl || media.directUrl}
                              alt={media.name}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => { e.target.src = media.directUrl || ''; }}
                            />
                          )}
                          <div className="sa-media-type-badge">
                            {media.type === 'video' ? <Film size={12} /> : <ImageIcon size={12} />}
                          </div>
                        </div>
                        <div className="sa-media-info">
                          <h5 title={media.name}>{media.name}</h5>
                          <span className="sa-media-size">{formatFileSize(media.size)}</span>
                          {media.newsId ? (
                            <div className="sa-media-linked">
                              <Link2 size={12} />
                              <span>{newsList.find(n => n.id === media.newsId)?.title?.slice(0, 25) || 'Bağlı'}...</span>
                            </div>
                          ) : (
                            <span className="sa-media-unlinked">Bağlı değil</span>
                          )}
                        </div>
                        <div className="sa-media-actions">
                          {linkingMediaId === media.id ? (
                            <div className="sa-media-link-dropdown">
                              <select
                                onChange={(e) => handleLinkMedia(media.id, e.target.value)}
                                defaultValue=""
                                autoFocus
                              >
                                <option value="">— Haber Seçin —</option>
                                <option value="0">Bağlantıyı Kaldır</option>
                                {newsList.filter(n => n.status === 'published').slice(0, 30).map(n => (
                                  <option key={n.id} value={n.id}>#{n.id} {n.title.slice(0, 40)}</option>
                                ))}
                              </select>
                              <button className="sa-media-cancel-link" onClick={() => setLinkingMediaId(null)}>
                                <XCircle size={14} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button className="action-btn edit" onClick={() => setLinkingMediaId(media.id)} title="Habere Bağla">
                                <Link2 size={14} /> Bağla
                              </button>
                              <a
                                className="action-btn drive-open"
                                href={media.driveUrl || `https://drive.google.com/file/d/${media.driveFileId}/view`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Google Drive'da Aç"
                              >
                                <ExternalLink size={13} /> Drive
                              </a>
                              <button className="action-btn delete" onClick={() => handleDeleteMedia(media)} title="Sil">
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>)}

          {/* ══ BACKUPS (DRIVE SNAPSHOT) ══ */}
          {activeTab === 'backups' && (<>
            <div className="sa-google-connect-card">
              <div className="sa-google-card-left">
                <div className={`sa-google-status-icon ${isGoogleConnected ? 'connected' : ''}`}>
                  <Database size={24} />
                </div>
                <div className="sa-google-info">
                  <h3>Veritabanı Snapshot Yedekleme</h3>
                  <p>
                    {isGoogleConnected
                      ? 'Tüm 11 veritabanı tablosu tek tıkla özel (private) JSON snapshot olarak Google Drive yedek klasörüne kaydedilir ve geri yüklenebilir.'
                      : 'Google Drive bulut yedeklemesi için hesabınızı bağlayın veya aşağıdan yerel JSON yedeği indirin.'}
                  </p>
                </div>
              </div>
              <div className="sa-google-card-actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="sa-media-refresh-btn" onClick={handleDownloadLocalBackup}>
                  <Download size={15} /> Yerel JSON İndir
                </button>
                {isGoogleConnected ? (
                  <button className="sa-save-btn" style={{ marginTop: 0 }} onClick={handleCreateSnapshot} disabled={creatingSnapshot}>
                    <Upload size={15} /> {creatingSnapshot ? 'Yedekleniyor...' : "Drive'a Yedek Al"}
                  </button>
                ) : (
                  <button className="sa-google-connect-btn" onClick={connectGoogle} disabled={googleLoading || !isGoogleConfigured}>
                    <HardDrive size={15} /> {googleLoading ? 'Bağlanıyor...' : 'Google ile Bağlan'}
                  </button>
                )}
              </div>
            </div>

            {tokenRenewalNeeded && (
              <div className="sa-editor-status-card warning">
                <div className="sa-editor-status-icon warning"><AlertTriangle size={20} /></div>
                <div className="sa-editor-status-content" style={{ flex: 1 }}>
                  <h4>Google Drive Oturum Süresi Doldu</h4>
                  <p>Yedekleme ve geri yükleme için oturumu yenileyin.</p>
                </div>
                <button className="sa-google-connect-btn" onClick={renewSession}>
                  <RefreshCw size={15} /> Oturumu Yenile
                </button>
              </div>
            )}

            <div className="sa-table-card">
              <div className="sa-table-header">
                <h3><Database size={18} /> Google Drive Yedekleri ({snapshots.length})</h3>
                {isGoogleConnected && (
                  <button className="sa-media-refresh-btn" onClick={loadSnapshots} disabled={loadingSnapshots}>
                    <RefreshCw size={14} className={loadingSnapshots ? 'spinning' : ''} /> Listeyi Yenile
                  </button>
                )}
              </div>
              {!isGoogleConnected ? (
                <div className="sa-media-empty">
                  <CloudOff size={44} />
                  <p>Google Drive bağlı değil</p>
                  <span>Bulut snapshot yedeklerini görmek ve geri yüklemek için Google hesabınızı bağlayın.</span>
                </div>
              ) : snapshots.length === 0 ? (
                <div className="sa-media-empty">
                  <Database size={44} />
                  <p>{loadingSnapshots ? 'Yedekler yükleniyor...' : 'Henüz Drive snapshot yedeği yok'}</p>
                  <span>Yukarıdaki &ldquo;Drive&apos;a Yedek Al&rdquo; butonuna tıklayarak ilk yedeğinizi oluşturabilirsiniz.</span>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Dosya Adı</th>
                        <th>Tarih</th>
                        <th>Boyut</th>
                        <th>İşlemler</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshots.map((snap) => (
                        <tr key={snap.id}>
                          <td style={{ fontFamily: 'monospace', color: '#e2e8f0' }}>{snap.name}</td>
                          <td style={{ color: '#94a3b8', fontSize: '0.82rem' }}>
                            {snap.createdTime ? new Date(snap.createdTime).toLocaleString('tr-TR') : '—'}
                          </td>
                          <td>{formatFileSize(snap.size)}</td>
                          <td>
                            {confirmRestoreId === snap.id ? (
                              <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                <button
                                  className="action-btn approve"
                                  onClick={() => handleRestoreSnapshot(snap.id)}
                                  disabled={restoringId === snap.id}
                                >
                                  <Check size={14} /> {restoringId === snap.id ? 'Yükleniyor...' : 'Onayla'}
                                </button>
                                <button className="action-btn edit" onClick={() => setConfirmRestoreId(null)}>
                                  İptal
                                </button>
                              </span>
                            ) : (
                              <>
                                <button className="action-btn edit" onClick={() => setConfirmRestoreId(snap.id)}>
                                  <RotateCcw size={14} /> Geri Yükle
                                </button>
                                <button className="action-btn delete" onClick={() => handleDeleteSnapshot(snap.id)}>
                                  <Trash2 size={14} /> Sil
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>)}

          {/* ══ LOGS ══ */}
          {activeTab === 'logs' && (
            <div className="sa-table-card">
              <div className="sa-table-header"><h3>Sistem Logları</h3><span style={{ fontSize: '0.8rem', color: '#64748b' }}>Gerçek zamanlı</span></div>
              <div className="sa-log-list">{logs.map(log => (
                <div className="sa-log-item" key={log.id}>
                  <div className={`sa-log-icon ${log.type}`}>
                    {log.type === 'success' ? <CheckCircle size={18} /> : log.type === 'info' ? <Info size={18} /> : log.type === 'warning' ? <AlertTriangle size={18} /> : <XCircle size={18} />}
                  </div>
                  <div className="sa-log-content"><h4>{log.title}</h4><p>{log.desc}</p></div>
                  <span className="sa-log-time">{formatRelativeTime(log.createdAt, nowTs)}</span>
                </div>
              ))}</div>
            </div>
          )}
        </div>
      </main>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
};

export default SecretAdmin;
