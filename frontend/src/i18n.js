import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import zh from '../public/locales/zh/translation.json';
import en from '../public/locales/en/translation.json';

const resources = {
  zh: { translation: zh },
  en: { translation: en },
};

i18n.use(initReactI18next).init({
  resources,
  lng: localStorage.getItem('bambu-lang') || 'zh',
  fallbackLng: 'zh',
  interpolation: { escapeValue: false },
});

export default i18n;
