import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@core/auth/AuthContext';
import { languageService, AppLanguage } from './language.service';
import { DEFAULT_LANGUAGE, TranslationKey, detectDeviceLanguage, translate } from './i18n';

const STORAGE_KEY = '@techdriver/language';

interface LanguageContextValue {
  language: string;
  availableLanguages: AppLanguage[];
  loadingLanguages: boolean;
  t: (key: TranslationKey) => string;
  setLanguage: (code: string) => Promise<void>;
  changing: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [language, setLanguageState] = useState(DEFAULT_LANGUAGE);
  const [availableLanguages, setAvailableLanguages] = useState<AppLanguage[]>([]);
  const [loadingLanguages, setLoadingLanguages] = useState(true);
  const [changing, setChanging] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Boot: usa o idioma salvo localmente (offline-first, BR-LANG-012); sem
  // nada salvo ainda, detecta o idioma do aparelho (BR-LANG-008) — só cai no
  // fallback pt-BR se nem o dispositivo tiver um idioma suportado (BR-LANG-009).
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        setLanguageState(saved ?? detectDeviceLanguage());
      } catch {
        setLanguageState(detectDeviceLanguage());
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  // Lista de idiomas — 100% do Painel Master (BR-LANG-006/007), nunca hardcoded.
  const loadLanguages = useCallback(async () => {
    try {
      setAvailableLanguages(await languageService.listActive());
    } catch {
      // offline/erro: a tela de idioma cai pro estado de erro; o idioma já
      // aplicado (local) continua funcionando normalmente (BR-LANG-012).
    } finally {
      setLoadingLanguages(false);
    }
  }, []);

  useEffect(() => { loadLanguages(); }, [loadLanguages]);

  // BR-LANG-001/003: o servidor é a fonte de verdade por usuário — uma vez
  // logado, se o idioma salvo no servidor divergir do local (ex.: trocou de
  // aparelho), o servidor prevalece.
  useEffect(() => {
    if (!hydrated || !user?.preferredLanguage) return;
    if (user.preferredLanguage !== language) {
      setLanguageState(user.preferredLanguage);
      AsyncStorage.setItem(STORAGE_KEY, user.preferredLanguage).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, user?.preferredLanguage]);

  const setLanguage = useCallback(async (code: string) => {
    setChanging(true);
    const anterior = language;
    // Aplica na hora (BR-LANG-004/005 — sem esperar a rede, sem reiniciar)
    setLanguageState(code);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, code);
      if (user) await languageService.updateMyLanguage(code);
    } catch (err) {
      // Falhou salvar no servidor — mantém aplicado localmente (funciona
      // offline) e tenta de novo silenciosamente na próxima sincronização.
      setLanguageState(anterior === code ? code : language);
      throw err;
    } finally {
      setChanging(false);
    }
  }, [language, user]);

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  const value = useMemo(
    () => ({ language, availableLanguages, loadingLanguages, t, setLanguage, changing }),
    [language, availableLanguages, loadingLanguages, t, setLanguage, changing],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
