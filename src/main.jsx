import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { hydrate } from './services/syncEngine.js'

// Eski sessionStorage anahtarlarını temizle (önceki sürümden kalan)
sessionStorage.removeItem('google_access_token');
sessionStorage.removeItem('google_user');

// JSON Server → Dexie hydrate (Offline-First cache'i doldur)
hydrate().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
});
