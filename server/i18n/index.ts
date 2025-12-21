import en from './en.json';
import ko from './ko.json';

const translations: Record<string, any> = { en, ko };

export function translate(key: string, locale: string = 'en'): string {
  const lang = translations[locale] || translations['en'];
  const keys = key.split('.');
  let result: any = lang;
  
  for (const k of keys) {
    if (result && typeof result === 'object' && k in result) {
      result = result[k];
    } else {
      const fallback = translations['en'];
      let fallbackResult: any = fallback;
      for (const fk of keys) {
        if (fallbackResult && typeof fallbackResult === 'object' && fk in fallbackResult) {
          fallbackResult = fallbackResult[fk];
        } else {
          return key;
        }
      }
      // Handle arrays and strings
      if (Array.isArray(fallbackResult)) {
        return JSON.stringify(fallbackResult);
      }
      return typeof fallbackResult === 'string' ? fallbackResult : key;
    }
  }
  
  // Handle arrays and strings
  if (Array.isArray(result)) {
    return JSON.stringify(result);
  }
  return typeof result === 'string' ? result : key;
}

export function createTranslator(locale: string = 'en') {
  return (key: string) => translate(key, locale);
}

export const supportedLocales = ['en', 'ko'];
export const localeNames: Record<string, string> = {
  'en': 'English',
  'ko': '한국어'
};
