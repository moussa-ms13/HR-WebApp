/**
 * missionOrderUtils — shared helpers for «أمر بمهمة / Ordre de Mission».
 *
 * Page-2 annex overrides (short "من" / "إلى" for the travel grid + attestation city) are
 * persisted inside the existing nullable `Notes` column as a compact JSON envelope:
 *   {"n":"<internal note>","a":{"f":"الشلف","t":"الجزائر","c":"الشلف"}}
 * Plain-text notes (legacy rows) remain fully supported. No DB schema change required.
 */

export const TIME_PERIODS = ['صباحا', 'مساءا'];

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

/** Derives a short place for the Page-2 grid: "المديرية الجهوية للأملاك الوطنية بالشلف" -> "الشلف", "ولاية الجزائر" -> "الجزائر". */
export function deriveShortPlace(raw) {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s) return '';
  s = s.replace(/^(إلى|الى)\s*:?\s*/, '');
  const wilaya = s.match(/^ولاية\s+(.+)$/);
  if (wilaya) return wilaya[1].trim();
  const tail = s.match(/(?:لولاية|ولاية)\s+(.+)$/);
  if (tail) return tail[1].trim();
  const bi = s.match(/\sب(ال[^\s]+(?:\s[^\s]+)?)$/);
  if (bi && s.split(' ').length > 2) return bi[1].trim();
  return s;
}

/** Parses the Notes column into { note, annex: { from, to, city } }. */
export function parseMissionNotes(notes) {
  const empty = { note: '', annex: { from: '', to: '', city: '' } };
  if (!notes) return empty;
  const raw = String(notes);
  if (raw.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && ('a' in obj || 'n' in obj)) {
        return {
          note: String(obj.n || ''),
          annex: {
            from: String(obj.a?.f || ''),
            to: String(obj.a?.t || ''),
            city: String(obj.a?.c || ''),
          },
        };
      }
    } catch (_) {
      /* legacy plain text */
    }
  }
  return { ...empty, note: raw };
}

/** Serializes note + annex overrides back into the Notes column (≤ 500 chars). */
export function serializeMissionNotes(note, annex = {}) {
  const n = String(note || '').trim();
  const a = {
    f: String(annex.from || '').trim(),
    t: String(annex.to || '').trim(),
    c: String(annex.city || '').trim(),
  };
  if (!a.f && !a.t && !a.c) return n || null;
  const json = JSON.stringify(n ? { n, a } : { a });
  return json.length <= 500 ? json : JSON.stringify({ n: n.slice(0, Math.max(0, 500 - (json.length - n.length))), a });
}
