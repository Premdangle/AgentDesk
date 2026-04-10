import { create } from 'zustand'
import en from './locales/en.json'
import es from './locales/es.json'
import ja from './locales/ja.json'
import zh from './locales/zh.json'
import fr from './locales/fr.json'
import de from './locales/de.json'

// ── Types ───────────────────────────────────────────────────────────────────

export type Locale = 'en' | 'es' | 'ja' | 'zh' | 'fr' | 'de'

type Messages = Record<string, string>

const LOCALES: Record<Locale, Messages> = { en, es, ja, zh, fr, de }

export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  ja: '日本語',
  zh: '中文',
  fr: 'Français',
  de: 'Deutsch',
}

// ── Store ───────────────────────────────────────────────────────────────────

interface I18nState {
  locale: Locale
  setLocale: (locale: Locale) => void
}

export const useI18nStore = create<I18nState>((set) => ({
  locale: 'en',
  setLocale: (locale) => set({ locale }),
}))

// ── Hook ────────────────────────────────────────────────────────────────────

/**
 * Translation hook. Returns a `t()` function that looks up keys
 * in the current locale, falling back to English.
 *
 * Usage:
 *   const { t } = useTranslation()
 *   t('chat.send')  // → "Send" or "Enviar" etc.
 */
export function useTranslation() {
  const locale = useI18nStore((s) => s.locale)

  function t(key: string, fallback?: string): string {
    const messages = LOCALES[locale] ?? LOCALES.en
    return messages[key] ?? LOCALES.en[key] ?? fallback ?? key
  }

  return { t, locale }
}

/**
 * Get locale string for injecting into AI system prompts.
 * Returns empty string for English (default), locale instruction for others.
 */
export function getLocaleInstruction(locale: Locale): string {
  if (locale === 'en') return ''
  const name = LOCALE_NAMES[locale]
  return `\n\nIMPORTANT: Respond in ${name} (${locale}).`
}
