import AsyncStorage from '@react-native-async-storage/async-storage';
import en from '../i18n/en.json';
import ko from '../i18n/ko.json';

export type Locale = 'en' | 'ko';
export const supportedLocales: Locale[] = ['en', 'ko'];
export const localeNames: Record<Locale, string> = { en: 'EN', ko: '한국어' };

const translations: Record<Locale, any> = { en, ko };

let currentLocale: Locale = 'en';

export function setLocale(locale: Locale) {
  currentLocale = locale;
  AsyncStorage.setItem('locale', locale);
}

export async function loadLocale(): Promise<Locale> {
  const stored = await AsyncStorage.getItem('locale');
  if (stored && supportedLocales.includes(stored as Locale)) {
    currentLocale = stored as Locale;
  }
  return currentLocale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function t(key: string, params?: Record<string, string | number>): string {
  const keys = key.split('.');
  let value: any = translations[currentLocale];
  
  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      value = translations['en'];
      for (const k2 of keys) {
        if (value && typeof value === 'object' && k2 in value) {
          value = value[k2];
        } else {
          return key;
        }
      }
      break;
    }
  }
  
  if (typeof value !== 'string') {
    return key;
  }
  
  if (params) {
    return value.replace(/\{(\w+)\}/g, (_, paramKey) => 
      String(params[paramKey] ?? `{${paramKey}}`)
    );
  }
  
  return value;
}

export function tArray(key: string): string[] {
  const keys = key.split('.');
  let value: any = translations[currentLocale];
  
  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) {
      value = value[k];
    } else {
      return [];
    }
  }
  
  return Array.isArray(value) ? value : [];
}
