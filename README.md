<div align="center">

# Haber Portalı — Modern Haber Sitesi & İçerik Yönetim Sistemi

**Local-First (IndexedDB + JSON Server)** mimarisi, **Bento Grid** haber akışı, **zengin dosya destekli editör paneli** ve **Google Drive medya entegrasyonu** ile geliştirilmiş uçtan uca React haber platformu.

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Dexie.js](https://img.shields.io/badge/Dexie.js-IndexedDB-0F172A?style=flat-square)](https://dexie.org/)
[![JSON Server](https://img.shields.io/badge/JSON%20Server-REST%20API-16A34A?style=flat-square)](https://github.com/typicode/json-server)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)](./LICENSE)

</div>

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%">
      <strong>Ana Sayfa (Manşet Slider, Son Dakika &amp; Bento Grid)</strong><br />
      <img src="./docs/screenshots/home.png" alt="Haber Portalı Ana Sayfa" />
    </td>
    <td width="50%">
      <strong>Haber Detay &amp; Adaptif Medya Galerisi</strong><br />
      <img src="./docs/screenshots/news-detail.png" alt="Haber Detay Sayfası" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Editör Paneli (TXT / PDF / DOCX / Görsel / Video)</strong><br />
      <img src="./docs/screenshots/editor.png" alt="Editör Paneli" />
    </td>
    <td width="50%">
      <strong>Sistem Konsolu (Dashboard, Medya &amp; Loglar)</strong><br />
      <img src="./docs/screenshots/admin-dashboard.png" alt="Sistem Konsolu Dashboard" />
    </td>
  </tr>
</table>

---

## Öne Çıkan Özellikler

### Okur Arayüzü & Kişiselleştirme
- **Bento Grid & Modüler Mizanpaj:** 460px dengeli manşet slider (Swiper), kategori bazlı vitrin blokları (Güncel, Asayiş, Spor, Ekonomi, Siyaset, Yaşam, Magazin), yazar bölümü ve kademeli yüklenen **Keşfet** akışı.
- **Okuyucu Karanlık Modu (Dark Mode) & Dinamik Tema:** Üst menüden tek tıkla Aydınlık / Karanlık tema geçişi (`localStorage` kalıcı) ve Sistem Konsolu üzerinden canlı uygulanabilen kurumsal tema rengi & bakım modu.
- **Hızlı Önizleme (Quick View) & Dinamik `#Etiket` Navigasyonu:** Haber kartına tıklandığında akıştan kopmadan doğrudan modal önizleme (`QuickViewModal`) açılır, içindeki **Tam Sayfaya Git** ile asıl haber sayfasına geçilir; detayda tıklanabilir `#etiket` chipleri ve `/etiket/:tag` filtre sayfası bulunur.
- **Tek Satırlı Modern Navigasyon & Çekmeceli Profil:** Editoryal kategori sıralaması, küçük görselli anlık arama ve sağdan açılan rol bazlı **Çekmeceli Profil** menüsü (profil fotoğrafı, takma ad / nickname, hızlı erişim bağlantıları).
- **5 Adet Sürüklenebilir Yüzen Widget (`WidgetManager`):** *Tarih & Saat*, *Son Dakika*, *Piyasalar*, *Hava Durumu* ve *Nöbetçi Eczaneler* — başlıklarından sürüklenebilir, daraltılabilir, kapatılabilir ve tercihler `localStorage`'da saklanır.
- **Profil Düzenleme (`/profil`):** Profil fotoğrafı yükleme (Canvas ile 256×256 optimize), takma ad (nickname), biyografi, parola değiştirme ve okurlar için tek tıkla editörlük başvurusu.
- **Adaptif Medya Galerisi (`AdaptiveMediaLayout`):** Haberdeki medya sayısına ve türüne göre (tek görsel hero, 2-4 görsel grid, 5+ görsel carousel, Google Drive video embed) otomatik yerleşim seçimi ve klavye destekli Lightbox.

### Rol & Yetki Sistemi (RBAC)
- **Okur (`user`):** Kayıt olduğunda anında aktif olur; profilini düzenleyebilir ve dilerse editörlük başvurusu yapabilir.
- **Editör (`editor`):** Kayıt sırasında *Editör Başvurusu* seçildiğinde hesap **onay bekliyor (`pending`)** durumunda açılır; yönetici Sistem Konsolu'ndan onayladığında Editör Paneli erişimi otomatik aktifleşir.
- **Admin (`admin`):** Kayıt ekranından alınamaz; yalnızca Sistem Konsolu'ndaki yetki yönetiminden yükseltilebilir.

### Editör Paneli (`/editor`)
- **Çoklu Dosya Sürükle-Bırak:** `.txt`, `.pdf` (`pdfjs-dist`), `.docx` (`mammoth`) dosyalarından otomatik başlık/metin çıkarma; görsel, video ve `#etiket` ekleme.
- **Tarayıcı İçi Görsel Kırpma:** `react-image-crop` + Canvas API ile yüklenen görselleri anında kırpma.
- **Haber Onay Kuyruğu & Masaüstü / Mobil (`390px`) Önizleme:** *Taslak → Onay Bekliyor → Yayında* iş akışı, mevcut taslakları düzenleme ve canlı önizlemede tek tıkla Masaüstü/Mobil görünüm geçişi.

### Sistem Konsolu (`/system-console` veya `Ctrl + Shift + K`)
- **PIN Korumalı Yönetim Paneli:** Canlı haber, onay kuyruğu, kullanıcı ve taslak istatistikleri, kategori dağılım grafiği ve gerçek zamanlı aktivite logları.
- **Kullanıcı, İçerik & Canlı Site Ayarları:** Onay bekleyen haber ve editör başvurularını tek tıkla onaylama, canlı tema rengi / bakım modu / otomatik yayınlama kontrolü.
- **Google Drive Medya, Gerçek Klasör Algılama & Snapshot Yedekleme:** Yalnızca Admin Panelinde yüklenen OAuth 2.0 (GIS) akışı, `GOOGLE_CLIENT_SECRET` ile `server.cjs` üzerinden AES-256-GCM şifreli `refresh_token` destekli **sıfır popup otomatik token yenileme**, gerçek Drive klasör adı/bağlantısı algılama, tek tıkla **Drive Snapshot Yedekle / Geri Yükle** ve yerel JSON dışa aktarma.

---

## Sistem Mimarisi (Local-First)

Uygulama, arayüz tepki süresini milisaniye seviyesinde tutmak ve ağ gecikmelerinden bağımsız çalışabilmek için **5 katmanlı Local-First** veri akışı kullanır:

```mermaid
flowchart LR
    UI["React UI<br/>(Pages &amp; Components)"] -->|"useLiveQuery()"| DEXIE["Dexie.js<br/>(IndexedDB Cache)"]
    UI -->|"CRUD (Optimistic UI)"| API["services/api.js"]
    API -->|"1. Anlık yazma"| DEXIE
    API -->|"2. Kuyruğa ekle"| QUEUE["WriteQueue<br/>(2s Debounce · FIFO · 3x Retry)"]
    QUEUE -->|"HTTP /api/*"| SERVER["server.cjs<br/>(Custom JSON Server)"]
    SERVER -->|"Debounced Disk Write"| JSON["src/data/*.json<br/>(11 Modüler Tablo)"]
    SERVER -.->|"Açılışta Hydrate"| SYNC["syncEngine.js"]
    SYNC -.-> DEXIE
    UI -.->|"OAuth 2.0 (Opsiyonel)"| DRIVE["Google Drive API<br/>(Medya CDN &amp; Private Backup)"]
```

### Çözülen Başlıca Mühendislik Problemleri
- **İyimser Arayüz & Yazma Kuyruğu:** `Dexie.js` üzerinden 1–5 ms okuma/yazma tepki süresi sağlanırken, `WriteQueue` ardışık yazmaları 2 saniye debounce + FIFO sıralama ve hata durumunda geri alma (rollback) ile `json-server`'a aktarır.
- **Tuzlu SHA-256 Parola Hash'leme & Şifreli Drive Kasası:** Kullanıcı parolaları tarayıcı Web Crypto API (`src/utils/crypto.js`) ile tuzlu SHA-256 hash olarak saklanır. Kişisel Google Drive medya ve haber kayıtları ise `server.cjs` üzerinde `.env` içindeki `DATA_VAULT_KEY` ile **AES-256-GCM** şifrelenerek `driveVault.enc.json` kasasında tutulur; anahtar olmadan uygulama genel demo haberlerle güvenle açılır.
- **Google Drive CDN Geçişi (Dexie v4 Migration):** Rate-limit üreten eski `drive.google.com/thumbnail` bağlantıları yerine `lh3.googleusercontent.com/d/{id}` CDN formatına şema yükseltmesi (`db.version(4).upgrade`) uygulanmıştır.
- **İsteğe Bağlı Kod Bölme (Code Splitting):** Ağır kütüphaneler (`pdfjs-dist`, `mammoth`) ve yönetim sayfaları (`Editor`, `SecretAdmin`) lazy-load edilerek ilk açılış paket boyutu minimize edilmiştir.
- **Çerçevesiz Özel CSS Tasarım Sistemi:** Bootstrap/Tailwind yerine `:root` CSS değişkenleri, glassmorphism kartları ve özel responsive grid kurallarıyla sıfırdan yazılmış stil mimarisi.

---

## Kullanılan Teknolojiler

| Katman | Teknolojiler |
| --- | --- |
| **Frontend** | React 19, Vite 5, React Router DOM 7, Lucide React, Swiper 12 |
| **Yerel Veritabanı & Senkronizasyon** | Dexie.js 4 (`IndexedDB`), `dexie-react-hooks`, Custom `WriteQueue` & `SyncEngine` |
| **Mock Backend** | Custom `json-server` (`server.cjs`), `concurrently` |
| **Doküman & Medya İşleme** | `pdfjs-dist` (PDF), `mammoth` (DOCX), `react-image-crop` |
| **Bulut Entegrasyonu (Opsiyonel)** | Google Identity Services (OAuth 2.0), Google Drive API v3 |
| **Kod Kalitesi** | ESLint 10, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` |

---

## Kurulum ve Çalıştırma

### Gereksinimler
- **Node.js** 18+ ve **npm**

### 1. Projeyi Klonlayın ve Bağımlılıkları Kurun
```bash
git clone https://github.com/Kob091/haber-web-sitesi.git
cd haber-web-sitesi
npm install
```

### 2. Ortam Değişkenlerini Ayarlayın (Opsiyonel)
Google Drive entegrasyonunu veya özel yönetici PIN'ini kullanmak isterseniz `.env.example` dosyasını kopyalayın:

```bash
cp .env.example .env
```

> `.env` dosyası oluşturulmadan da uygulama **yerel modda (IndexedDB + JSON Server)** eksiksiz şekilde çalışır.

### 3. Geliştirme Sunucusunu Başlatın
Tek komutla hem Vite arayüzünü (`http://localhost:5173`) hem de modüler JSON Server API'sini (`http://localhost:3001`) başlatın:

```bash
npm run dev
```

### Diğer Komutlar
```bash
npm run build    # Üretim derlemesi (dist/)
npm run preview  # Üretim derlemesini önizle
npm run lint     # ESLint kod kalite kontrolü
```

---

## Demo Hesapları ve Kısayollar

| Özellik | Yol / Kısayol | Demo Bilgileri |
| --- | --- | --- |
| **Admin Girişi** | `/login` | `admin@haberportali.example` / `admin` |
| **Onaylı Editör Girişi** | `/login` | `editor@haberportali.example` / `editor123` |
| **Okur Girişi** | `/login` | `okur@haberportali.example` / `okur123` |
| **Profil Düzenleme** | `/profil` (Çekmeceli Profil'den) | Fotoğraf, takma ad, şifre ve editörlük başvurusu |
| **Editör Paneli** | `/editor` | Yalnızca Admin ve onaylı Editör erişebilir |
| **Sistem Konsolu** | `/system-console` veya `Ctrl + Shift + K` | Varsayılan PIN: `2698` (`VITE_ADMIN_PIN`) |

> **Not:** Bu proje bir staj / portföy çalışmasıdır. Kimlik doğrulama ve JSON Server katmanı geliştirme/demo amaçlıdır; üretim ortamı için sunucu taraflı kimlik doğrulama ve kalıcı veritabanı ile değiştirilmelidir.

---

## Proje Yapısı

```text
haber-web-sitesi/
├── docs/
│   └── screenshots/          # README ekran görüntüleri
├── public/
│   └── favicon.svg           # Özel uygulama ikonu
├── src/
│   ├── components/           # Header (+ Çekmeceli Profil & Dark Mode), Footer, MainSlider, QuickViewModal,
│   │                         # AdaptiveMediaLayout, WidgetManager (5 Yüzen Widget), MarketTicker, WeatherWidget, BackgroundDriveSync
│   ├── contexts/             # GoogleAuthContext (Admin-only GIS + Backend refresh_token 0-popup proxy)
│   ├── data/                 # Modüler JSON tabloları + şifreli driveVault.enc.json + lookups.js
│   ├── hooks/                # useDB.js (Dexie useLiveQuery + etiket/onay/kullanıcı), useTheme.js
│   ├── pages/                # Home, Category, Tag, NewsDetail, Profile, Editor, DraftPreview, Login, SecretAdmin
│   ├── services/             # api.js, syncEngine.js, writeQueue.js, googleDrive.js, snapshotService.js
│   ├── utils/                # crypto.js (SHA-256 parola hash), tags.js (#etiket yardımcıları)
│   ├── App.jsx               # Rotalar, lazy loading ve kısayol yönlendirici
│   ├── db.js                 # Dexie.js IndexedDB şeması (v1 → v4)
│   └── main.jsx              # Uygulama giriş noktası ve ilk hydrate
├── server.cjs                # Çoklu JSON dosyasını birleştiren özel JSON Server
├── .env.example              # Örnek ortam değişkenleri
├── vite.config.js            # Vite proxy ve manualChunks yapılandırması
└── package.json
```

---

## Lisans

Bu proje [MIT Lisansı](./LICENSE) altında lisanslanmıştır.
