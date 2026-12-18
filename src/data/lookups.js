// =============================================
// HABER PORTALI — LOOKUP (Sabit Referans) VERİLERİ
// =============================================
// Kategori listesi, yazar listesi, piyasa bandı,
// hava durumu, eczane — sabit site verileri.
// JSON Server'da tutulur, burası senkron köprü.
// =============================================

import categoriesData from './categories.json';
import authorsData from './authors.json';
import marketDataArr from './marketData.json';
import weatherDataArr from './weatherData.json';
import pharmacyDataArr from './pharmacyData.json';
import breakingNewsData from './breakingNews.json';

/** Site kategorileri (Güncel, Asayiş, Spor, vb.) */
export const categories   = categoriesData;

/** Yazar/editör listesi */
export const authors      = authorsData;

/** Piyasa verileri (Dolar, Euro, Altın, vb.) */
export const marketData   = marketDataArr;

/** Hava durumu (Efeler) */
export const weatherData  = weatherDataArr[0] || { city: 'Efeler', temp: 28, condition: 'Güneşli', icon: 'sun' };

/** Nöbetçi eczane listesi */
export const pharmacyData = pharmacyDataArr;

/** Son dakika haberleri */
export const breakingNews = breakingNewsData;
