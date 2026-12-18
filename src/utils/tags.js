// =============================================
// Etiket (#hashtag) Normalizasyon & Türetme Yardımcıları
// =============================================

const KEYWORD_TAGS = [
  ['aydın', 'aydın'],
  ['efeler', 'efeler'],
  ['kuşadası', 'kuşadası'],
  ['nazilli', 'nazilli'],
  ['söke', 'söke'],
  ['didim', 'didim'],
  ['elektrikli', 'otomotiv'],
  ['otomobil', 'otomotiv'],
  ['ferrari', 'otomotiv'],
  ['zeytinyağ', 'tarım'],
  ['incir', 'tarım'],
  ['belediye', 'yerel-yönetim'],
  ['büyükşehir', 'yerel-yönetim'],
  ['kruvaziyer', 'turizm'],
  ['turist', 'turizm'],
  ['antik', 'tarih'],
  ['kpss', 'eğitim'],
  ['suriye', 'dış-politika'],
  ['diplomasi', 'dış-politika'],
  ['vapur', 'yaşam'],
  ['deprem', 'son-dakika'],
  ['yangın', 'asayiş'],
  ['itfaiye', 'asayiş'],
  ['altın', 'piyasalar'],
  ['dolar', 'piyasalar'],
  ['borsa', 'piyasalar'],
];

export function normalizeTag(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9ğüşıöç-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

export function parseTagInput(input) {
  if (!input || typeof input !== 'string') return [];
  const parts = input.split(/[,\s]+/);
  const seen = new Set();
  const result = [];
  for (const p of parts) {
    const clean = normalizeTag(p);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
      if (result.length >= 8) break;
    }
  }
  return result;
}

export function getNewsTags(news) {
  if (!news) return [];
  if (Array.isArray(news.tags) && news.tags.length > 0) {
    const cleaned = news.tags.map(normalizeTag).filter(Boolean);
    if (cleaned.length > 0) return Array.from(new Set(cleaned));
  }

  const derived = [];
  const push = (t) => {
    const clean = normalizeTag(t);
    if (clean && !derived.includes(clean)) derived.push(clean);
  };

  if (news.category) push(news.category);
  if (news.isHeadline) push('manşet');
  if (Array.isArray(news.media) && news.media.some((m) => m.type === 'video')) {
    push('video');
  }

  const haystack = `${news.title || ''} ${news.summary || ''}`.toLocaleLowerCase('tr-TR');
  for (const [needle, tag] of KEYWORD_TAGS) {
    if (haystack.includes(needle)) {
      push(tag);
      if (derived.length >= 4) break;
    }
  }

  return derived.slice(0, 5);
}
