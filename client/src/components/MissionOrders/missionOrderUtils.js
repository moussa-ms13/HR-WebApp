/**
 * missionOrderUtils — shared helpers for «أمر بمهمة / Ordre de Mission».
 *
 * Page-2 annex overrides (destination display mode: 'pair' [من / إلى] vs 'direct' [داخل ولاية الشلف])
 * are persisted inside the existing nullable `Notes` column as a compact JSON envelope:
 *   {"n":"<internal note>","a":{"m":"direct","d":"داخل ولاية الشلف"}}
 *   {"n":"<internal note>","a":{"m":"pair","f":"الشلف","t":"الجزائر"}}
 * Plain-text notes and legacy envelopes remain fully supported. No DB schema change required.
 */

export const TIME_PERIODS = ['صباحا', 'مساءا'];
export const MAX_TRAVEL_GRID_DAYS = 7;

// Known cities/municipalities starting with root letter «ب» (not preposition «بـ»)
const ROOT_BA_PLACES = [
  'بوقادير',
  'برج بونعامة',
  'برج بوعريريج',
  'برج الأمير عبد القادر',
  'بني حواء',
  'بني راشد',
  'بومدفع',
  'بوراشد',
  'بطحية',
  'بوقرة',
  'بومرداس',
  'بجاية',
  'بسكرة',
  'بشار',
  'برج باجي مختار',
  'بني عباس',
];

/** Extracts a pure zero-padded "HH:MM" from any stored time string ("05:00 سا صباحا", "22 :00", "5:00"). */
export function extractPureTime(raw) {
  if (!raw) return '';
  const m = String(raw).match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (!m) return '';
  const hh = Math.min(23, Number(m[1]));
  return `${String(hh).padStart(2, '0')}:${m[2]}`;
}

/** Detects the period word stored with the time (defaults by hour when absent). */
export function extractPeriod(raw, hhmm = '') {
  const s = String(raw || '');
  if (/مساء/.test(s)) return 'مساءا';
  if (/صباح/.test(s)) return 'صباحا';
  const h = Number((hhmm || extractPureTime(s)).split(':')[0]);
  return Number.isFinite(h) && h >= 12 ? 'مساءا' : 'صباحا';
}

/** Suggested period for an "HH:MM" value. */
export function periodForTime(hhmm) {
  const h = Number(String(hhmm || '').split(':')[0]);
  return Number.isFinite(h) && h >= 12 ? 'مساءا' : 'صباحا';
}

/** Composes the Page-1 time text: "05:00 سا صباحا". Empty when no time. */
export function composeTimeText(hhmm, period) {
  const t = extractPureTime(hhmm);
  if (!t) return '';
  return `${t} سا ${period || periodForTime(t)}`;
}

/** Strips an attached Arabic preposition «بـ / ب» from a place name without corrupting root-«ب» towns. */
function stripAttachedBa(place) {
  const p = String(place || '').trim();
  if (!p) return '';
  if (p.startsWith('بال')) return p.slice(1); // بالشلف -> الشلف, بالسوقر -> السوقر
  if (p.startsWith('بـ')) return p.slice(2).trim();
  if (p.startsWith('بب')) return p.slice(1); // ببوقادير -> بوقادير, ببرج بونعامة -> برج بونعامة
  if (ROOT_BA_PLACES.some((root) => p === root || p.startsWith(`${root} `))) {
    return p;
  }
  if (p.startsWith('ب') && p.length > 2) {
    return p.slice(1); // بتنس -> تنس, بأولاد فارس -> أولاد فارس, بوادي الفضة -> وادي الفضة, بمليانة -> مليانة
  }
  return p;
}

/**
 * Derives a short place name for the Page-2 grid:
 * - "المديرية الجهوية للأملاك الوطنية بالشلف" -> "الشلف"
 * - "المديرية الجهوية للأملاك الوطنية" -> "الشلف"
 * - "المحافظة العقارية ببوقادير" -> "بوقادير"
 * - "المحافظة العقارية مليانة" -> "مليانة"
 * - "المديرية العامة للأملاك الوطنية بالجزائر العاصمة" / "ولاية الجزائر" -> "الجزائر"
 */
export function deriveShortPlace(raw, fallbackProvince = '') {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s) return String(fallbackProvince || '').trim();

  s = s.replace(/^(من|إلى|الى)\s*:?\s*/, '').trim();
  if (!s) return String(fallbackProvince || '').trim();

  // Regional Directorate in Chlef (with or without «بالشلف»)
  if (
    /المديرية الجهوية/.test(s) &&
    (/الأملاك الوطنية|للاملاك الوطنية/.test(s) || /الشلف/.test(s))
  ) {
    return 'الشلف';
  }

  // Explicit Algiers Capital phrasing
  if (/الجزائر العاصمة|بالجزائر العاصمة/.test(s)) {
    return 'الجزائر';
  }

  // "داخل ولاية X" / "عبر ولاية X" / "مديرية ... لولاية X" / "ولاية X"
  const wilayaMatch = s.match(/(?:لولاية|بولاية|ولاية)\s+(.+)$/);
  if (wilayaMatch) {
    return wilayaMatch[1].replace(/\s+العاصمة$/, '').trim();
  }

  // Land Registries & State Domains Inspectorates
  const unitMatch = s.match(
    /^(?:المحافظة العقارية|مفتشية أملاك الدولة|مديرية أملاك الدولة|مديرية مسح الأراضي(?:\s*والحفظ العقاري)?)\s+(.+)$/
  );
  if (unitMatch) {
    return stripAttachedBa(unitMatch[1].trim());
  }

  // Multi-word institution ending in «بالـ...» (e.g. "المديرية العامة للأملاك الوطنية بالجزائر")
  const trailingBal = s.match(/\sب(ال[^\s]+(?:\s[^\s]+)?)$/);
  if (trailingBal && s.split(' ').length > 2) {
    return trailingBal[1].replace(/\s+العاصمة$/, '').trim();
  }

  return s;
}

/**
 * Suggests the optimal Page-2 «الوجهات» representation from DepartureLocation & Destination:
 * - Direct single-label mode (e.g. "داخل ولاية الشلف") when Destination is inside Chlef or starts with «داخل».
 * - Pair mode ("من: الشلف" / "إلى: الجزائر") when travelling outside Chlef.
 */
export function suggestAnnexDestination(
  departureLocation = '',
  destination = '',
  fallbackProvince = ''
) {
  const dest = String(destination || '').trim().replace(/\s+/g, ' ');
  const shortFrom = deriveShortPlace(departureLocation, fallbackProvince) || 'الشلف';

  if (!dest) {
    return {
      mode: 'pair',
      directLabel: 'داخل ولاية الشلف',
      from: shortFrom,
      to: '',
    };
  }

  if (/^داخل\s+/.test(dest)) {
    return {
      mode: 'direct',
      directLabel: dest,
      from: shortFrom,
      to: deriveShortPlace(dest) || 'الشلف',
    };
  }

  if (/(?:^|\s|ب|ل)(?:ولاية\s+)?الشلف(?:\s|$)/.test(dest)) {
    return {
      mode: 'direct',
      directLabel: 'داخل ولاية الشلف',
      from: shortFrom,
      to: 'الشلف',
    };
  }

  return {
    mode: 'pair',
    directLabel: 'داخل ولاية الشلف',
    from: shortFrom,
    to: deriveShortPlace(dest),
  };
}

/** Parses a date input into timezone-safe { y, m, d } integers (returns null if invalid/sentinel). */
export function parseYmdParts(dateInput) {
  if (!dateInput) return null;
  if (typeof dateInput === 'string') {
    const t = dateInput.trim();
    const iso = t.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]);
      const d = Number(iso[3]);
      if (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) return { y, m, d };
    }
    const dmy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      const d = Number(dmy[1]);
      const m = Number(dmy[2]);
      const y = Number(dmy[3]);
      if (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) return { y, m, d };
    }
  }
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return null;
  const y = dt.getUTCFullYear();
  if (y <= 1900) return null;
  return { y, m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

/**
 * Computes the inclusive list of formatted "YYYY/MM/DD" dates from departureDate to returnDate
 * using pure UTC calendar-day arithmetic (immune to local timezone / DST offsets).
 * Capped at `maxDays` (default 7) so Page 2 strictly fits on 1 single A4 sheet.
 */
export function buildMissionDaysList(
  departureDate,
  returnDate,
  maxDays = MAX_TRAVEL_GRID_DAYS
) {
  const start = parseYmdParts(departureDate);
  if (!start) return [];
  const end = parseYmdParts(returnDate) || start;

  const startMs = Date.UTC(start.y, start.m - 1, start.d);
  const endMs = Math.max(startMs, Date.UTC(end.y, end.m - 1, end.d));
  const DAY_MS = 24 * 60 * 60 * 1000;

  const totalSpanDays = Math.floor((endMs - startMs) / DAY_MS) + 1;
  const count = Math.min(Math.max(1, totalSpanDays), maxDays);

  const days = [];
  for (let i = 0; i < count; i += 1) {
    const cur = new Date(startMs + i * DAY_MS);
    const yyyy = cur.getUTCFullYear();
    const mm = String(cur.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(cur.getUTCDate()).padStart(2, '0');
    days.push(`${yyyy}/${mm}/${dd}`);
  }
  return {
    days,
    totalSpanDays,
    isCapped: totalSpanDays > maxDays,
  };
}

/**
 * Parses the Notes column into { note, annex: { mode, direct, from, to, hasSavedAnnex } }.
 * Note: Attestation place (`بـ:`) on Page 2 is intentionally kept permanently blank per official standard.
 */
export function parseMissionNotes(notes) {
  const empty = {
    note: '',
    annex: { mode: '', direct: '', from: '', to: '', hasSavedAnnex: false },
  };
  if (!notes) return empty;
  const raw = String(notes);
  if (raw.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && ('a' in obj || 'n' in obj)) {
        const a = obj.a && typeof obj.a === 'object' ? obj.a : null;
        const mode =
          a?.m === 'direct' || a?.m === 'pair'
            ? a.m
            : a?.d
            ? 'direct'
            : a?.f || a?.t
            ? 'pair'
            : '';
        return {
          note: String(obj.n || ''),
          annex: {
            mode,
            direct: String(a?.d || ''),
            from: String(a?.f || ''),
            to: String(a?.t || ''),
            hasSavedAnnex: Boolean(mode),
          },
        };
      }
    } catch (_) {
      /* legacy plain text */
    }
  }
  return { ...empty, note: raw };
}

/** Serializes internal note + Page-2 annex destination settings back into Notes (≤ 500 chars). */
export function serializeMissionNotes(note, annex = {}) {
  const n = String(note || '').trim();
  const mode = annex.mode === 'direct' || annex.mode === 'pair' ? annex.mode : '';

  let a = null;
  if (mode === 'direct') {
    const d = String(annex.direct || '').trim();
    if (d) a = { m: 'direct', d };
  } else if (mode === 'pair') {
    const f = String(annex.from || '').trim();
    const t = String(annex.to || '').trim();
    if (f || t) a = { m: 'pair', f, t };
  }

  if (!a) return n || null;
  const json = JSON.stringify(n ? { n, a } : { a });
  if (json.length <= 500) return json;
  const maxNoteLen = Math.max(0, 500 - (json.length - n.length));
  return JSON.stringify({ n: n.slice(0, maxNoteLen), a });
}
