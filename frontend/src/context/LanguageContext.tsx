import React, { createContext, useContext, useState } from 'react';
import { translateCategory, translateItem, translateUi, type AppLanguage } from '../lib/i18n';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (l: AppLanguage) => void;
  t: (key: string) => string;
  tCat: (name: string) => string;
  tItem: (name: string) => { primary: string; secondary?: string };
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    return (localStorage.getItem('pos_lang') as AppLanguage) || 'ta';
  });

  const setLang = (l: AppLanguage) => {
    localStorage.setItem('pos_lang', l);
    setLangState(l);
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        t: (key) => translateUi(key, lang),
        tCat: (name) => translateCategory(name, lang),
        tItem: (name) => translateItem(name, lang),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
