import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import hi from './hi.json';
import gu from './gu.json';
i18n.use(initReactI18next).init({
    resources: {
        en: { translation: en },
        hi: { translation: hi },
        gu: { translation: gu },
    },
    lng: localStorage.getItem('ss_lang') || 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
});
export default i18n;
