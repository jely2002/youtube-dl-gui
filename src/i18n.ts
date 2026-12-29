import { createI18n } from 'vue-i18n';
import en from './locales/en.json';
import esRaw from './locales/es.json';
import nlRaw from './locales/nl.json';
import itRaw from './locales/it.json';
import frRaw from './locales/fr.json';
import deRaw from './locales/de.json';
import nbRaw from './locales/nb.json';
import ruRaw from './locales/ru.json';
import trRaw from './locales/tr.json';
import ptPTRaw from './locales/pt-PT.json';
import ptBRRaw from './locales/pt-BR.json';
import zhTWRaw from './locales/zh-TW.json';
import ukRaw from './locales/uk.json';
import { detectBrowserLanguageCodes } from './helpers/subtitles/languages.ts';

export const availableLocales = {
  'en': true,
  'es': true,
  'nl': true,
  'it': true,
  'fr': true,
  'de': true,
  'nb': true,
  'ru': true,
  'tr': true,
  'pt-PT': true,
  'pt-BR': true,
  'zh-TW': true,
  'uk': true,
} as const;

type MessageSchema = typeof en;
export type Locale = keyof typeof availableLocales;

const es = esRaw as unknown as MessageSchema;
const nl = nlRaw as unknown as MessageSchema;
const it = itRaw as unknown as MessageSchema;
const fr = frRaw as unknown as MessageSchema;
const de = deRaw as unknown as MessageSchema;
const nb = nbRaw as unknown as MessageSchema;
const ru = ruRaw as unknown as MessageSchema;
const tr = trRaw as unknown as MessageSchema;
const ptPT = ptPTRaw as unknown as MessageSchema;
const ptBR = ptBRRaw as unknown as MessageSchema;
const zhTW = zhTWRaw as unknown as MessageSchema;
const uk = ukRaw as unknown as MessageSchema;

const localeAliases: Record<string, Locale> = {
  'pt': 'pt-PT',
  'pt-PT': 'pt-PT',
  'pt-BR': 'pt-BR',
  'zh': 'zh-TW',
  'zh-Hant': 'zh-TW',
  'zh-TW': 'zh-TW',
  'no': 'nb',
  'nb-NO': 'nb',
};

export function getDefaultLocale(): Locale {
  for (const code of detectBrowserLanguageCodes()) {
    if (code in availableLocales) {
      return code as Locale;
    }

    if (code in localeAliases) {
      return localeAliases[code];
    }

    const baseCode = code.split('-')[0];

    if (baseCode in availableLocales) {
      return baseCode as Locale;
    }

    if (baseCode in localeAliases) {
      return localeAliases[baseCode];
    }
  }

  return 'en';
}

export const i18n = createI18n<[MessageSchema], Locale, false>({
  locale: getDefaultLocale(),
  legacy: false,
  globalInjection: false,
  fallbackLocale: 'en',
  pluralRules: {
    uk: (choice, choicesLength) => {
      const n = Math.abs(Math.trunc(choice));
      if (choicesLength === 2) return n === 1 ? 0 : 1;
      if (choicesLength >= 3) {
        const lastTwo = n % 100;
        const lastOne = n % 10;
        if (lastOne === 1 && lastTwo !== 11) return 0;
        if (lastOne >= 2 && lastOne <= 4 && (lastTwo < 12 || lastTwo > 14)) return 1;
        return 2;
      }
      return 0;
    },
  },
  messages: {
    en,
    es,
    nl,
    it,
    fr,
    de,
    nb,
    ru,
    tr,
    'pt-PT': ptPT,
    'pt-BR': ptBR,
    'zh-TW': zhTW,
    uk,
  },
});
