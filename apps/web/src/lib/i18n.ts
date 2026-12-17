/**
 * English / Urdu for the interface. Keys are the English text itself, so a string with no
 * Urdu entry simply stays English. Event messages from the server (the activity feed and
 * history lists) stay English: they are generated text with IDs and place names in them.
 *
 * The whole UI layer remounts when the language changes (see App), so `t()` can be a plain
 * function and needs no hook in every component.
 */
import { create } from 'zustand';
import { UR } from './i18n.ur';

export type Lang = 'en' | 'ur';
const KEY = 'yardline.lang';

const initial = (): Lang => {
  try {
    return localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en';
  } catch {
    return 'en';
  }
};

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: initial(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* private mode */
    }
    applyDocumentLang(lang);
    set({ lang });
  },
}));

export function applyDocumentLang(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.classList.toggle('lang-ur', lang === 'ur');
}

/** Translate a fixed UI string. `{n}`-style placeholders are filled from `vars`. */
export function t(text: string, vars?: Record<string, string | number>) {
  const lang = useLang.getState().lang;
  let out = lang === 'ur' ? (UR[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}
