import { useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import {
  UploadCloud, Image as ImageIcon, FileText, X, Check, Save,
  Shield, Eye, Upload, Send, Archive, Clock, CheckCircle, Trash2, Loader, Edit3,
  Play, Film, Lock, Monitor, Smartphone, Hash
} from 'lucide-react';
import AdaptiveMediaLayout from '../components/AdaptiveMediaLayout';
import { db } from '../db.js';
import {
  addNews, updateNews, deleteNews, toggleNewsStatus, setNewsStatus, addDriveMedia, linkMediaToNews,
  canAccessEditor, isPendingEditor
} from '../services/api.js';
import { useAllNews, useDraftNews, usePendingNews, useCurrentUser, useSettings } from '../hooks/useDB.js';
import { parseTagInput } from '../utils/tags.js';
import { useGoogleAuth } from '../contexts/GoogleAuthContext';
import { uploadFileToDrive, makeFilePublic, getOrCreateMediaFolder, getDriveThumbnailUrl, getDriveVideoThumbnailUrl } from '../services/googleDrive';
import { categories, authors } from '../data/lookups';
import './Editor.css';

// Benzersiz ID üretici — race condition'ı önlemek için
let _imgIdCounter = 0;
function generateImageId() {
  return `img_${Date.now()}_${++_imgIdCounter}`;
}

// Kelime ortasından kesmeden otomatik özet üret
function buildAutoSummary(text, maxLen = 160) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 60 ? sliced.slice(0, lastSpace) : sliced) + '...';
}

const Editor = () => {
  const currentUser  = useCurrentUser();
  const allNewsItems = useAllNews();
  const draftItems   = useDraftNews();
  const pendingItems = usePendingNews();
  const settings     = useSettings();

  // Google Auth (sessiz — UI'da gösterilmez)
  const { isConnected: isGoogleConnected, getValidToken } = useGoogleAuth();

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState('guncel');
  const [authorName, setAuthorName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [media, setMedia] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [activeTab, setActiveTab] = useState('editor');
  const [toast, setToast] = useState(null);
  const [editingNewsId, setEditingNewsId] = useState(null);

  const canDirectPublish = currentUser?.role === 'admin' || Boolean(settings?.autoPublish);
  const parsedTags = parseTagInput(tagsInput);

  // Crop state
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [currentImageIdx, setCurrentImageIdx] = useState(null);
  const [crop, setCrop] = useState({ unit: '%', width: 80, height: 60, x: 10, y: 10 });

  const imgRef = useRef(null);
  const fileInputRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToastMsg = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  // ─── SILENT DRIVE UPLOAD ────────────────────────────
  const silentDriveUpload = useCallback(async (file, mediaType = 'image') => {
    if (!isGoogleConnected) return null;

    const validToken = await getValidToken();
    if (!validToken) {
      console.warn('Geçerli token alınamadı, Drive upload atlanıyor');
      showToastMsg('Google oturumu yenilenemedi, lokal olarak kaydedildi', 'error');
      return null;
    }

    try {
      const existingMedia = await db.driveMedia.toArray();
      const existingIds = existingMedia.map((m) => m.driveFileId).filter(Boolean);
      const folderId = await getOrCreateMediaFolder(validToken, existingIds);
      const uploaded = await uploadFileToDrive(file, validToken, folderId);
      await makeFilePublic(uploaded.id, validToken);

      const safeUrl = mediaType === 'video'
        ? `https://drive.google.com/file/d/${uploaded.id}/view`
        : `https://lh3.googleusercontent.com/d/${uploaded.id}=w800`;

      const mediaId = await addDriveMedia({
        driveFileId: uploaded.id,
        name: uploaded.name,
        mimeType: uploaded.mimeType,
        driveUrl: `https://drive.google.com/file/d/${uploaded.id}/view`,
        thumbnailUrl: mediaType === 'video' ? getDriveVideoThumbnailUrl(uploaded.id, 800) : getDriveThumbnailUrl(uploaded.id),
        directUrl: safeUrl,
        type: mediaType,
        size: uploaded.size,
        newsId: null,
      });

      return { driveFileId: uploaded.id, driveUrl: safeUrl, mediaId };
    } catch (err) {
      console.error('Silent Drive upload failed:', err);
      showToastMsg('Drive yükleme başarısız oldu, lokal olarak kaydedildi', 'error');
      return null;
    }
  }, [isGoogleConnected, getValidToken, showToastMsg]);

  const selectedCategory = categories.find(c => c.id === categoryId);

  // ─── PDF'den metin çıkarma (on-demand lazy import) ────
  const extractTextFromPDF = useCallback(async (file) => {
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const textParts = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        textParts.push(pageText);
      }
      return textParts.join('\n\n');
    } catch (err) {
      console.error('PDF okuma hatası:', err);
      showToastMsg('PDF dosyası okunamadı. Dosya bozuk olabilir.', 'error');
      return null;
    }
  }, [showToastMsg]);

  // ─── DOCX'ten metin çıkarma (on-demand lazy import) ───
  const extractTextFromDOCX = useCallback(async (file) => {
    try {
      const mammoth = await import('mammoth');
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    } catch (err) {
      console.error('DOCX okuma hatası:', err);
      showToastMsg('DOCX dosyası okunamadı. Dosya bozuk olabilir.', 'error');
      return null;
    }
  }, [showToastMsg]);

  // ─── Metin dosyasını editöre yerleştirme ────────────────
  const applyTextToEditor = useCallback((text) => {
    if (!text || !text.trim()) return;
    if (!title) {
      const lines = text.split('\n').filter(l => l.trim());
      if (lines.length > 0) {
        setTitle(lines[0].trim());
        setContent(lines.slice(1).join('\n').trim());
      }
    } else {
      setContent(prev => prev + (prev ? '\n\n' : '') + text);
    }
  }, [title]);

  const processFile = useCallback((file) => {
    const fileName = file.name.toLowerCase();

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const localUrl = ev.target.result;
        const imageId = generateImageId();

        setMedia(prev => [...prev, { _id: imageId, url: localUrl, file, type: 'image', uploading: true }]);

        const driveResult = await silentDriveUpload(file, 'image');

        if (driveResult) {
          setMedia(prev => prev.map(m =>
            m._id === imageId
              ? { ...m, url: driveResult.driveUrl, driveFileId: driveResult.driveFileId, driveUrl: driveResult.driveUrl, mediaId: driveResult.mediaId, uploading: false }
              : m
          ));
        } else {
          setMedia(prev => prev.map(m =>
            m._id === imageId ? { ...m, uploading: false } : m
          ));
        }
      };
      reader.readAsDataURL(file);

    } else if (file.type.startsWith('video/')) {
      const videoId = generateImageId();
      const localUrl = URL.createObjectURL(file);

      setMedia(prev => [...prev, { _id: videoId, url: localUrl, file, type: 'video', uploading: true }]);

      (async () => {
        const driveResult = await silentDriveUpload(file, 'video');

        if (driveResult) {
          setMedia(prev => prev.map(m =>
            m._id === videoId
              ? { ...m, driveFileId: driveResult.driveFileId, driveUrl: driveResult.driveUrl, mediaId: driveResult.mediaId, uploading: false }
              : m
          ));
          showToastMsg('Video yüklendi!');
        } else {
          setMedia(prev => prev.map(m =>
            m._id === videoId ? { ...m, uploading: false } : m
          ));
          showToastMsg('Video lokal olarak eklendi');
        }
      })();

    } else if (file.type === 'application/pdf' || fileName.endsWith('.pdf')) {
      showToastMsg('PDF okunuyor...');
      extractTextFromPDF(file).then(text => {
        if (text) {
          applyTextToEditor(text);
          showToastMsg('PDF metni başarıyla çıkarıldı!');
        }
      });

    } else if (
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      fileName.endsWith('.docx')
    ) {
      showToastMsg('DOCX okunuyor...');
      extractTextFromDOCX(file).then(text => {
        if (text) {
          applyTextToEditor(text);
          showToastMsg('DOCX metni başarıyla çıkarıldı!');
        }
      });

    } else if (file.type === 'application/msword' || fileName.endsWith('.doc')) {
      showToastMsg('Eski .doc formatı desteklenmiyor. Lütfen dosyayı DOCX olarak kaydedin.', 'error');

    } else if (file.type === 'text/plain' || fileName.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        applyTextToEditor(ev.target.result);
      };
      reader.readAsText(file);

    } else {
      showToastMsg('Desteklenen formatlar: Resim (JPG/PNG), Video (MP4/WEBM), Metin (TXT), PDF, DOCX', 'error');
    }
  }, [silentDriveUpload, extractTextFromPDF, extractTextFromDOCX, applyTextToEditor, showToastMsg]);

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length > 0) {
      Array.from(e.dataTransfer.files).forEach(processFile);
    }
  };
  const handleFileSelect = (e) => {
    if (e.target.files?.length > 0) {
      Array.from(e.target.files).forEach(processFile);
      e.target.value = '';
    }
  };

  const openCropModal = (index) => {
    if (media[index]?.type !== 'image') return;
    setCurrentImageIdx(index);
    setCropModalOpen(true);
  };

  const handleSaveCrop = () => {
    const img = imgRef.current;
    if (img && currentImageIdx !== null && crop?.width && crop?.height) {
      try {
        const scaleX = img.naturalWidth / img.width;
        const scaleY = img.naturalHeight / img.height;
        const pxX = crop.unit === '%' ? (crop.x / 100) * img.width : crop.x;
        const pxY = crop.unit === '%' ? (crop.y / 100) * img.height : crop.y;
        const pxW = crop.unit === '%' ? (crop.width / 100) * img.width : crop.width;
        const pxH = crop.unit === '%' ? (crop.height / 100) * img.height : crop.height;

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(pxW * scaleX));
        canvas.height = Math.max(1, Math.round(pxH * scaleY));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(
          img,
          pxX * scaleX,
          pxY * scaleY,
          pxW * scaleX,
          pxH * scaleY,
          0,
          0,
          canvas.width,
          canvas.height
        );
        const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setMedia(prev => prev.map((item, idx) =>
          idx === currentImageIdx ? { ...item, url: croppedDataUrl, driveUrl: null } : item
        ));
        showToastMsg('Görsel kırpıldı ve güncellendi!');
      } catch {
        showToastMsg('Kırpma ayarları kaydedildi!');
      }
    }
    setCropModalOpen(false);
  };

  const removeMedia = (index) => {
    setMedia(prev => {
      const target = prev[index];
      if (target?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // ─── TASLAKTAN EDİTÖRE YÜKLE ────────────────────────
  const loadDraftToEditor = (news) => {
    setTitle(news.title || '');
    setSubtitle(news.summary || '');
    setContent(news.content || '');
    setCategoryId(news.categoryId || 'guncel');
    setAuthorName(news.author || '');
    setTagsInput(Array.isArray(news.tags) ? news.tags.map((t) => `#${t}`).join(', ') : '');
    setEditingNewsId(news.id);

    if (news.media && Array.isArray(news.media) && news.media.length > 0) {
      setMedia(news.media.map(m => ({ ...m, _id: m._id || generateImageId(), uploading: false })));
    } else if (news.image && news.image !== 'https://images.unsplash.com/photo-1504711434969-e33886168d3c?w=600&q=80') {
      setMedia([{ _id: generateImageId(), url: news.image, type: 'image', uploading: false }]);
    } else {
      setMedia([]);
    }

    setActiveTab('editor');
    showToastMsg('Taslak editöre yüklendi, düzenleyebilirsiniz');
  };

  // ─── SAVE HANDLERS ──────────────────────────────────
  const saveNewsAndLinkMedia = async (status) => {
    if (!title.trim()) { showToastMsg('Başlık boş olamaz!', 'error'); return; }

    const firstImage = media.find(m => m.type === 'image');
    const firstDriveVideo = media.find(m => m.type === 'video' && m.driveFileId);
    const mainImage = firstImage?.driveUrl
      || firstImage?.url
      || (firstDriveVideo ? getDriveVideoThumbnailUrl(firstDriveVideo.driveFileId, 800) : null)
      || 'https://images.unsplash.com/photo-1504711434969-e33886168d3c?w=600&q=80';

    const cleanMedia = media.map(m => ({
      _id: m._id,
      url: m.driveUrl || m.url,
      type: m.type,
      driveFileId: m.driveFileId || null,
      driveUrl: m.driveUrl || null,
      mediaId: m.mediaId || null,
    }));

    const resolvedSummary = subtitle.trim() || buildAutoSummary(content);
    const cleanTags = parseTagInput(tagsInput);
    let newsId;

    if (editingNewsId) {
      await updateNews(editingNewsId, {
        title: title.trim(),
        summary: resolvedSummary,
        content: content.trim(),
        categoryId,
        category: selectedCategory?.title || 'Güncel',
        author: authorName || 'Editör',
        tags: cleanTags,
        image: mainImage,
        media: cleanMedia,
        status,
      });
      newsId = editingNewsId;
    } else {
      newsId = await addNews({
        title: title.trim(),
        summary: resolvedSummary,
        content: content.trim(),
        categoryId,
        category: selectedCategory?.title || 'Güncel',
        author: authorName || 'Editör',
        tags: cleanTags,
        image: mainImage,
        media: cleanMedia,
        date: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        status,
        isHeadline: false,
      });
    }

    for (const m of media) {
      if (m.mediaId && newsId) {
        try {
          await linkMediaToNews(m.mediaId, newsId);
        } catch (err) {
          console.error('Media link error:', err);
        }
      }
    }

    clearForm();
    return newsId;
  };

  const handleSaveDraft = async () => {
    const id = await saveNewsAndLinkMedia('draft');
    if (id) showToastMsg('Taslak olarak kaydedildi!');
  };

  const handleSubmitForReview = async () => {
    const id = await saveNewsAndLinkMedia('pending');
    if (id) showToastMsg('Haber yönetici onay kuyruğuna gönderildi!');
  };

  const handlePublish = async () => {
    if (!canDirectPublish) {
      await handleSubmitForReview();
      return;
    }
    const id = await saveNewsAndLinkMedia('published');
    if (id) showToastMsg('Haber yayınlandı!');
  };

  const clearForm = () => {
    setTitle(''); setSubtitle(''); setContent('');
    setCategoryId('guncel'); setAuthorName(''); setTagsInput('');
    setMedia([]);
    setEditingNewsId(null);
  };

  const handleApprovePending = async (id) => {
    await setNewsStatus(id, 'published');
    showToastMsg('Haber onaylanıp yayına alındı!');
  };

  const handleSendDraftToReview = async (id) => {
    await setNewsStatus(id, 'pending');
    showToastMsg('Haber onaya gönderildi!');
  };

  const handleToggleStatus = async (id) => {
    const newStatus = await toggleNewsStatus(id);
    showToastMsg(newStatus === 'published' ? 'Haber yayına alındı!' : 'Haber taslağa çekildi!');
  };

  const handleDelete = async (id) => {
    await deleteNews(id);
    showToastMsg('Haber silindi!');
  };

  const currentDate = new Date().toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  // Yetki kontrolü: yalnızca Admin veya onaylı Editör erişebilir
  if (!canAccessEditor(currentUser)) {
    const pending = isPendingEditor(currentUser);
    return (
      <div className="container mt-xl mb-xl">
        <div className="editor-access-card">
          <div className={`editor-access-icon ${pending ? 'pending' : ''}`}>
            {pending ? <Clock size={34} /> : <Lock size={34} />}
          </div>
          <h2>
            {!currentUser
              ? 'Editör Paneline Erişim İçin Giriş Yapın'
              : pending
                ? 'Editörlük Başvurunuz Onay Bekliyor'
                : 'Editör Yetkisi Gerekli'}
          </h2>
          <p>
            {!currentUser
              ? 'Haber eklemek ve taslakları yönetmek için yetkili bir Editör veya Admin hesabıyla giriş yapmalısınız.'
              : pending
                ? 'Başvurunuz yönetici incelemesindedir. Onay verildiğinde Editör Paneli hesabınızda otomatik olarak açılacaktır.'
                : 'Bu ekran yalnızca onaylı Editör ve Admin hesaplarına açıktır. Profil sayfanızdan editörlük başvurusunda bulunabilirsiniz.'}
          </p>
          <div className="editor-access-actions">
            {!currentUser ? (
              <Link to="/login" className="submit-btn bg-primary">Giriş Yap</Link>
            ) : (
              <Link to="/profil" className="submit-btn bg-primary">Profil Sayfama Git</Link>
            )}
            <Link to="/" className="submit-btn bg-secondary">Ana Sayfaya Dön</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="editor-page container mt-lg mb-xl">
      {/* Header */}
      <div className="editor-header flex justify-between items-center mb-md">
        <h2><Shield size={24} className="inline mr-sm text-danger" /> Editör Paneli</h2>
        <div className="editor-tabs flex gap-sm">
          <button
            className={`tab-btn ${activeTab === 'editor' ? 'active' : ''}`}
            onClick={() => setActiveTab('editor')}
          >
            <FileText size={16} /> Yeni Haber
          </button>
          <button
            className={`tab-btn ${activeTab === 'drafts' ? 'active' : ''}`}
            onClick={() => setActiveTab('drafts')}
          >
            <Archive size={16} /> Taslaklar
            {draftItems.length > 0 && <span className="tab-badge">{draftItems.length}</span>}
          </button>
          <button
            className={`tab-btn ${activeTab === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveTab('pending')}
          >
            <Clock size={16} /> Onay Bekleyen
            {pendingItems.length > 0 && <span className="tab-badge pending">{pendingItems.length}</span>}
          </button>
          <button
            className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            <Eye size={16} /> Tüm Haberler
            <span className="tab-badge">{allNewsItems.length}</span>
          </button>
        </div>
      </div>

      {/* ═══════════ EDITOR TAB ═══════════ */}
      {activeTab === 'editor' && (
        <>
          {!showPreview ? (
            <>
              {editingNewsId && (
                <div className="editing-banner" style={{
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: '8px',
                  padding: '10px 16px',
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}>
                  <span style={{ color: '#f59e0b', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Edit3 size={16} /> Taslak düzenleniyor
                  </span>
                  <button
                    onClick={clearForm}
                    style={{
                      background: 'rgba(108, 117, 125, 0.15)',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '4px 12px',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                      fontSize: '13px',
                    }}
                  >
                    <X size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Vazgeç
                  </button>
                </div>
              )}

              {/* Drop Zone */}
              <div
                className={`dropzone ${isDragging ? 'dragging' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <UploadCloud size={48} className="text-muted mb-sm" />
                <h3>Dosyaları Buraya Sürükleyin</h3>
                <p className="text-sm text-muted">Metin (TXT, PDF, DOCX), Görseller (JPG/PNG) veya Video (MP4/WEBM)</p>
                <button
                  className="file-select-btn mt-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} /> veya Dosya Seçin
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                />
              </div>

              {/* Editor Grid */}
              <div className="admin-grid mt-lg">
                <div className="editor-section">
                  <h4 className="flex items-center gap-xs mb-sm"><FileText size={18} /> İçerik Editörü</h4>

                  <input
                    type="text"
                    className="editor-title-input"
                    placeholder="Haber başlığını yazın..."
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />

                  <input
                    type="text"
                    className="editor-subtitle-input"
                    placeholder="Alt başlık (isteğe bağlı)..."
                    value={subtitle}
                    onChange={e => setSubtitle(e.target.value)}
                  />

                  <div className="editor-meta-row">
                    <div className="editor-meta-field">
                      <label>Kategori</label>
                      <select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                        {categories.filter(c => c.id !== 'resmi-ilanlar').map(c => (
                          <option key={c.id} value={c.id}>{c.title}</option>
                        ))}
                      </select>
                    </div>
                    <div className="editor-meta-field">
                      <label>Yazar</label>
                      <select value={authorName} onChange={e => setAuthorName(e.target.value)}>
                        <option value="">Seçin...</option>
                        {authors.map(a => (
                          <option key={a.id} value={a.name}>{a.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="editor-tags-field">
                    <label><Hash size={13} /> Etiketler (virgülle ayırın)</label>
                    <input
                      type="text"
                      className="editor-tags-input"
                      placeholder="Örn: #aydın, #ekonomi, #otomotiv"
                      value={tagsInput}
                      onChange={e => setTagsInput(e.target.value)}
                    />
                    {parsedTags.length > 0 && (
                      <div className="editor-tags-preview">
                        {parsedTags.map((t) => (
                          <span key={t} className="editor-tag-chip">#{t}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  <textarea
                    className="editor-textarea"
                    placeholder="Haber metnini buraya yazın veya bir .txt, .pdf, .docx dosyası sürükleyip bırakın..."
                    value={content}
                    onChange={e => setContent(e.target.value)}
                  />

                  {/* Action Buttons */}
                  <div className="editor-actions mt-md">
                    <button className="submit-btn bg-secondary flex items-center gap-xs" onClick={handleSaveDraft}>
                      <Save size={18} /> Taslak Kaydet
                    </button>
                    <button
                      className="submit-btn bg-primary flex items-center gap-xs"
                      onClick={() => setShowPreview(true)}
                    >
                      <Eye size={18} /> Önizleme
                    </button>
                    <button className="submit-btn editor-review-btn flex items-center gap-xs" onClick={handleSubmitForReview}>
                      <Clock size={18} /> Onaya Gönder
                    </button>
                    {canDirectPublish && (
                      <button className="submit-btn bg-success flex items-center gap-xs" onClick={handlePublish}>
                        <Send size={18} /> Yayınla
                      </button>
                    )}
                  </div>
                </div>

                <div className="gallery-section">
                  <h4 className="flex items-center gap-xs mb-sm"><ImageIcon size={18} /> Medya Galerisi</h4>
                  <p className="text-xs text-muted mb-sm">Resme çift tıklayarak kırpabilirsiniz. Silmek için × butonuna basın.</p>
                  <div className="image-grid">
                    {media.map((item, idx) => (
                      <div
                        key={item._id || idx}
                        className={`gallery-item hover-lift ${item.uploading ? 'gallery-uploading' : ''}`}
                        onDoubleClick={() => !item.uploading && openCropModal(idx)}
                      >
                        {item.type === 'video' ? (
                          <div className="gallery-video-preview">
                            {item.driveFileId ? (
                              <img
                                src={getDriveVideoThumbnailUrl(item.driveFileId, 400)}
                                alt={`video-${idx}`}
                                referrerPolicy="no-referrer"
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            ) : (
                              <video src={item.url} preload="metadata" />
                            )}
                            <div className="gallery-video-play"><Play size={24} /></div>
                            <div className="gallery-video-badge"><Film size={12} /> Video</div>
                          </div>
                        ) : (
                          <img
                            src={item.driveUrl || item.url}
                            alt={`gallery-${idx}`}
                            onError={e => { if (item.url && item.url !== e.target.src) e.target.src = item.url; }}
                          />
                        )}
                        {item.uploading && (
                          <div className="gallery-upload-overlay">
                            <Loader size={20} className="spinner" />
                            <span>Yükleniyor...</span>
                          </div>
                        )}
                        {item.driveFileId && !item.uploading && (
                          <div className="gallery-cloud-badge" title="Cloud'a yüklendi">☁️</div>
                        )}
                        <button className="gallery-remove-btn" onClick={(e) => { e.stopPropagation(); removeMedia(idx); }}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    {media.length === 0 && (
                      <div className="empty-gallery">Henüz medya yüklenmedi.</div>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* === LIVE PREVIEW === */
            <div className="live-preview-container">
              <div className="preview-toolbar mb-md">
                <div className="preview-actions flex gap-sm">
                  <button
                    className="submit-btn bg-secondary flex items-center gap-xs"
                    onClick={() => setShowPreview(false)}
                  >
                    <FileText size={18} /> Editöre Dön
                  </button>
                  <button className="submit-btn bg-primary flex items-center gap-xs" onClick={handleSaveDraft}>
                    <Save size={18} /> Taslak
                  </button>
                  <button className="submit-btn editor-review-btn flex items-center gap-xs" onClick={handleSubmitForReview}>
                    <Clock size={18} /> Onaya Gönder
                  </button>
                  {canDirectPublish && (
                    <button className="submit-btn bg-success flex items-center gap-xs" onClick={handlePublish}>
                      <Send size={18} /> Yayınla
                    </button>
                  )}
                </div>
                <div className="preview-device-switch" role="group" aria-label="Önizleme cihaz boyutu">
                  <button
                    type="button"
                    className={`preview-device-btn ${previewDevice === 'desktop' ? 'active' : ''}`}
                    onClick={() => setPreviewDevice('desktop')}
                  >
                    <Monitor size={15} /> Masaüstü
                  </button>
                  <button
                    type="button"
                    className={`preview-device-btn ${previewDevice === 'mobile' ? 'active' : ''}`}
                    onClick={() => setPreviewDevice('mobile')}
                  >
                    <Smartphone size={15} /> Mobil (390px)
                  </button>
                </div>
              </div>
              <div className="preview-badge">
                <Eye size={14} /> Canlı Önizleme ({previewDevice === 'mobile' ? 'Mobil Görünüm' : 'Masaüstü Görünüm'})
              </div>
              <div className={`preview-viewport ${previewDevice === 'mobile' ? 'is-mobile' : ''}`}>
                <article className="preview-article">
                  <div className="preview-meta">
                    <span className="preview-category" style={{ background: selectedCategory?.color }}>
                      {selectedCategory?.title || 'Güncel'}
                    </span>
                    <span className="preview-date">{currentDate}</span>
                  </div>
                  <h1 className="preview-title">{title || 'Haber başlığı buraya gelecek...'}</h1>
                  {subtitle && <h2 className="preview-subtitle">{subtitle}</h2>}

                  <AdaptiveMediaLayout media={media} />

                  <div className="preview-body">
                    {content ? (
                      content.split(/\r?\n/).filter(p => p.trim()).map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))
                    ) : (
                      <p className="text-muted">Haber metni buraya gelecek...</p>
                    )}
                  </div>
                  {parsedTags.length > 0 && (
                    <div className="editor-tags-preview mt-md">
                      {parsedTags.map((t) => (
                        <span key={t} className="editor-tag-chip">#{t}</span>
                      ))}
                    </div>
                  )}
                </article>
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══════════ DRAFTS TAB ═══════════ */}
      {activeTab === 'drafts' && (
        <div className="news-list-section">
          <h3 className="flex items-center gap-xs mb-md"><Archive size={20} /> Taslak Haberler ({draftItems.length})</h3>
          {draftItems.length === 0 ? (
            <div className="empty-state">
              <Archive size={48} className="text-muted" />
              <p>Henüz taslak haber yok.</p>
            </div>
          ) : (
            <div className="news-table">
              {draftItems.map(news => (
                <div className="news-row" key={news.id}>
                  <div className="news-row-info">
                    <span className="news-row-category" style={{ color: categories.find(c => c.id === news.categoryId)?.color }}>
                      {news.category}
                    </span>
                    <h4 className="news-row-title">{news.title}</h4>
                    <span className="news-row-meta">
                      <Clock size={12} /> {news.date} — {news.author}
                    </span>
                  </div>
                  <div className="news-row-actions">
                    <button className="action-btn edit" onClick={() => loadDraftToEditor(news)} title="Düzenle">
                      <Edit3 size={14} /> Düzenle
                    </button>
                    <Link to={`/taslak-onizleme/${news.id}`} className="action-btn preview" title="Önizle">
                      <Eye size={14} /> Önizle
                    </Link>
                    <button className="action-btn review" onClick={() => handleSendDraftToReview(news.id)}>
                      <Clock size={14} /> Onaya Gönder
                    </button>
                    {canDirectPublish && (
                      <button className="action-btn publish" onClick={() => handleToggleStatus(news.id)}>
                        <Send size={14} /> Yayınla
                      </button>
                    )}
                    <button className="action-btn delete" onClick={() => handleDelete(news.id)}>
                      <Trash2 size={14} /> Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════ PENDING REVIEW TAB ═══════════ */}
      {activeTab === 'pending' && (
        <div className="news-list-section">
          <h3 className="flex items-center gap-xs mb-md"><Clock size={20} /> Onay Bekleyen Haberler ({pendingItems.length})</h3>
          {pendingItems.length === 0 ? (
            <div className="empty-state">
              <Clock size={48} className="text-muted" />
              <p>Onay kuyruğunda bekleyen haber yok.</p>
            </div>
          ) : (
            <div className="news-table">
              {pendingItems.map(news => (
                <div className="news-row" key={news.id}>
                  <div className="news-row-info">
                    <div className="flex items-center gap-xs">
                      <span className="news-row-category" style={{ color: categories.find(c => c.id === news.categoryId)?.color }}>
                        {news.category}
                      </span>
                      <span className="status-badge pending"><Clock size={12} /> Onay Bekliyor</span>
                    </div>
                    <h4 className="news-row-title">{news.title}</h4>
                    <span className="news-row-meta">
                      <Clock size={12} /> {news.date} — {news.author}
                    </span>
                  </div>
                  <div className="news-row-actions">
                    <button className="action-btn edit" onClick={() => loadDraftToEditor(news)}>
                      <Edit3 size={14} /> Düzenle
                    </button>
                    <Link to={`/taslak-onizleme/${news.id}`} className="action-btn preview">
                      <Eye size={14} /> Önizle
                    </Link>
                    {currentUser?.role === 'admin' && (
                      <button className="action-btn publish" onClick={() => handleApprovePending(news.id)}>
                        <Check size={14} /> Onayla &amp; Yayınla
                      </button>
                    )}
                    <button className="action-btn delete" onClick={() => handleDelete(news.id)}>
                      <Trash2 size={14} /> Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══════════ ALL NEWS TAB ═══════════ */}
      {activeTab === 'all' && (
        <div className="news-list-section">
          <h3 className="flex items-center gap-xs mb-md"><Eye size={20} /> Tüm Haberler ({allNewsItems.length})</h3>
          <div className="news-table">
            {allNewsItems.map(news => (
              <div className="news-row" key={news.id}>
                <div className="news-row-info">
                  <div className="flex items-center gap-xs">
                    <span className="news-row-category" style={{ color: categories.find(c => c.id === news.categoryId)?.color }}>
                      {news.category}
                    </span>
                    <span className={`status-badge ${news.status}`}>
                      {news.status === 'published'
                        ? <><CheckCircle size={12} /> Yayında</>
                        : news.status === 'pending'
                          ? <><Clock size={12} /> Onay Bekliyor</>
                          : <><Archive size={12} /> Taslak</>}
                    </span>
                  </div>
                  <h4 className="news-row-title">{news.title}</h4>
                  <span className="news-row-meta">
                    <Clock size={12} /> {news.date} — {news.author}
                  </span>
                </div>
                <div className="news-row-actions">
                  <button
                    className={`action-btn ${news.status === 'published' ? 'unpublish' : 'publish'}`}
                    onClick={() => handleToggleStatus(news.id)}
                  >
                    {news.status === 'published' ? <><Archive size={14} /> Taslağa Çek</> : <><Send size={14} /> Yayınla</>}
                  </button>
                  <button className="action-btn delete" onClick={() => handleDelete(news.id)}>
                    <Trash2 size={14} /> Sil
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Crop Modal */}
      {cropModalOpen && currentImageIdx !== null && (
        <div className="modal-overlay">
          <div className="crop-modal glass-card">
            <div className="modal-header flex justify-between items-center mb-md">
              <h4>Görseli Düzenle</h4>
              <button onClick={() => setCropModalOpen(false)} className="icon-btn"><X size={20} /></button>
            </div>
            <div className="crop-container">
              <ReactCrop crop={crop} onChange={c => setCrop(c)}>
                <img ref={imgRef} src={media[currentImageIdx]?.url} style={{ maxHeight: '60vh' }} alt="Crop target" crossOrigin="anonymous" />
              </ReactCrop>
            </div>
            <div className="modal-footer mt-md flex justify-end gap-sm">
              <button className="submit-btn bg-primary" onClick={() => setCropModalOpen(false)}>İptal</button>
              <button className="submit-btn bg-success flex items-center gap-xs" onClick={handleSaveCrop}>
                <Check size={18} /> Kırpmayı Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`editor-toast ${toast.type}`}>
          {toast.type === 'success' ? <CheckCircle size={18} /> : <X size={18} />}
          {toast.msg}
        </div>
      )}
    </div>
  );
};

export default Editor;
