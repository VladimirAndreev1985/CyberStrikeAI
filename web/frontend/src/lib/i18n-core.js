/** Shared lookup for React components and presentation helpers. */
export function lookup(resource, key) {
    let node = resource;
    for (const part of String(key).split('.')) {
        if (node === null || typeof node !== 'object') return undefined;
        node = node[part];
    }
    return typeof node === 'string' ? node : undefined;
}

export function interpolate(template, vars) {
    if (!vars) return template;
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g,
        (match, name) => (vars[name] === undefined ? match : String(vars[name])));
}

export function createTranslator(resources, lang) {
    // Prefer English for missing Russian entries; keep other locales' behavior.
    const fallbacks = lang === 'ru-RU'
        ? [resources.current, resources.english, resources.fallback]
        : [resources.current, resources.fallback, resources.english];
    return (key, vars, fallback) => {
        if (!key) return fallback ?? '';
        const value = fallbacks.map(resource => lookup(resource, key))
            .find(item => item !== undefined);
        return interpolate(value ?? fallback ?? key, vars);
    };
}

let serverMessages = new Map();
let activeLanguage = 'zh-CN';
let activeTranslator = createTranslator({}, activeLanguage);

// Used only for presentation outside React (formatters and notifications).
// Components use useT(), so memoized labels update when the locale changes.
export function setActiveLocale(lang, resources) {
    activeLanguage = lang;
    activeTranslator = createTranslator(resources, lang);
    // Сервер возвращает готовый текст. Ключи находим только по полному совпадению с исходной строкой.
    serverMessages = new Map(Object.entries(resources.fallback?.serverMessages || {})
        .map(([key, source]) => [source, activeTranslator('serverMessages.' + key, null, source)]));
}

export function serverMessage(message) {
    return serverMessages.get(message) ?? message;
}

export function currentLanguage() {
    return activeLanguage;
}

export function translate(key, vars, fallback) {
    return activeTranslator(key, vars, fallback);
}

/**
 * Build display metadata once per translator. This keeps option identities stable
 * within a locale, and refreshes labels when dictionaries or the language change.
 * Stored values, protocol names and parser dictionaries are not localized here.
 */
export function localized(build) {
    const cache = new WeakMap();
    return (t = activeTranslator) => {
        // The global forwarding function stays the same when the locale changes.
        // Cache its current translator instead, just as for useT() callers.
        const translator = t === translate ? activeTranslator : t;
        if (!cache.has(translator)) cache.set(translator, build(translator));
        return cache.get(translator);
    };
}
