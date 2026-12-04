/**
 * Ленивый переводчик для не-React модулей (http.js и т.п.).
 * Использует тот же localStorage-ключ и кэш ресурсов, что и I18nProvider:
 * provider регистрирует загруженные словари через registerResources(),
 * а lookup() берёт из них строку по ключу; если данных ещё нет —
 * возвращается английский fallback из embedded-словаря ниже.
 */
const STORAGE_KEY = 'csai_lang';
const RESOURCE_PREFIX = '/static/i18n';

const EMBEDDED_EN = {
    'common.operationFailed': 'Operation failed',
    'common.requestFailed': 'Request failed (HTTP {{status}})',
    'common.requestCancelled': 'Request cancelled',
    'common.networkError': 'Network connection failed; check the service status',
    'common.streamUnavailable': 'Server did not return a streaming response'
};

let current = null;

/** Вызывается I18nProvider'ом при загрузке ресурсов языка. */
export function registerResources(resources) {
    current = resources || null;
}

export function detectLang() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) return stored;
    } catch (error) { /* storage unavailable */ }
    return String(navigator.language || '').toLowerCase();
}

function loadResource(lang) {
    return fetch(`${RESOURCE_PREFIX}/${lang}.json`, { cache: 'no-cache' })
        .then(response => (response.ok ? response.json() : {}))
        .catch(() => ({}));
}

let inflight = null;
let loaded = new Map();

function resourcesFor(lang) {
    if (current) return Promise.resolve(current);
    if (loaded.has(lang)) return Promise.resolve(loaded.get(lang));
    if (!inflight) {
        inflight = loadResource(lang).then(resource => {
            loaded.set(lang, resource);
            inflight = null;
            return resource;
        });
    }
    return inflight;
}

function interpolate(template, vars) {
    if (!vars) return template;
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])));
}

function lookupIn(resource, key) {
    if (!resource) return undefined;
    let node = resource;
    for (const part of String(key).split('.')) {
        if (node === null || typeof node !== 'object') return undefined;
        node = node[part];
    }
    return typeof node === 'string' ? node : undefined;
}

/**
 * Синхронный перевод по ключу с English-fallback.
 * В момент первого вызова словарь может быть ещё не загружен — тогда
 * строка вернётся на английском; после загрузки все новые вызовы уже
 * используют актуальный язык.
 */
export function lookup(key, vars) {
    const embedded = EMBEDDED_EN[key];
    const fromCurrent = lookupIn(current, key);
    const template = fromCurrent ?? embedded;
    return template ? interpolate(template, vars) : (embedded ? interpolate(embedded, vars) : key);
}

/** Асинхронный вариант: дожидается загрузки словаря языка. */
export async function lookupAsync(key, vars) {
    const lang = detectLang();
    const resource = await resourcesFor(lang);
    const template = lookupIn(resource, key) ?? EMBEDDED_EN[key];
    return template ? interpolate(template, vars) : key;
}
