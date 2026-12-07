/**
 * 国际化：复用仓库既有 web/static/i18n/*.json 词条，保持与后端/文档一致的键名。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createTranslator, setActiveLocale } from './i18n-core';

export const LANGUAGES = [
    { id: 'zh-CN', label: '简体中文' },
    { id: 'en-US', label: 'English' },
    { id: 'ru-RU', label: 'Русский' },
    { id: 'ar-SA', label: 'العربية' }
];

const STORAGE_KEY = 'csai_lang';
const DEFAULT_LANG = 'zh-CN';
const RESOURCE_PREFIX = '/static/i18n';
const cache = new Map();

export function detectLanguage() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && LANGUAGES.some(item => item.id === stored)) return stored;
    } catch (error) { /* storage unavailable */ }
    const nav = String(navigator.language || '').toLowerCase();
    if (nav.startsWith('zh')) return 'zh-CN';
    if (nav.startsWith('ru')) return 'ru-RU';
    if (nav.startsWith('ar')) return 'ar-SA';
    if (nav.startsWith('en')) return 'en-US';
    return DEFAULT_LANG;
}

function loadResource(lang) {
    if (!cache.has(lang)) {
        cache.set(lang, fetch(`${RESOURCE_PREFIX}/${lang}.json`, { cache: 'no-cache' })
            .then(response => (response.ok ? response.json() : {}))
            .catch(() => ({})));
    }
    return cache.get(lang);
}

const I18nContext = createContext({ lang: DEFAULT_LANG, t: key => key, sourceCatalog: undefined, ready: false, setLanguage: () => {} });

export function I18nProvider({ children }) {
    const [lang, setLang] = useState(detectLanguage);
    const [resources, setResources] = useState({});
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        Promise.all([loadResource(lang), loadResource(DEFAULT_LANG), loadResource('en-US')])
            .then(([current, fallback, english]) => {
                if (cancelled) return;
                setActiveLocale(lang, { current, fallback, english });
                setResources({ current, fallback, english });
                setReady(true);
            });
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === 'ar-SA' ? 'rtl' : 'ltr';
        try { localStorage.setItem(STORAGE_KEY, lang); } catch (error) { /* ignore */ }
        return () => { cancelled = true; };
    }, [lang]);

    const t = useMemo(() => createTranslator(resources, lang), [resources, lang]);

    const setLanguage = useCallback(next => {
        if (!next || next === lang) return;
        setReady(false);
        setLang(next);
        window.dispatchEvent(new CustomEvent('csai:languagechange', { detail: { lang: next } }));
    }, [lang]);

    const sourceCatalog = resources.fallback;
    const value = useMemo(() => ({ lang, t, sourceCatalog, ready, setLanguage }), [lang, t, sourceCatalog, ready, setLanguage]);
    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
    return useContext(I18nContext);
}

export function useT() {
    return useContext(I18nContext).t;
}
