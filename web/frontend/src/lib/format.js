/** 格式化工具：时间、数字、字节、状态色板。 */

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];

export const SEVERITY_COLOR = {
    critical: 'red',
    high: 'orange',
    medium: 'amber',
    low: 'blue',
    info: 'grey'
};

export const SEVERITY_LABEL_KEYS = {
    critical: 'dashboard.severityCritical',
    high: 'dashboard.severityHigh',
    medium: 'dashboard.severityMedium',
    low: 'dashboard.severityLow',
    info: 'dashboard.severityInfo'
};

/** 按 severity key 取本地化标签。 */
export function severityLabel(key, t) {
    const k = String(key || '').toLowerCase();
    const labelKey = SEVERITY_LABEL_KEYS[k];
    return labelKey && t ? t(labelKey) : (key || '—');
}

export const STATUS_COLOR = {
    running: 'blue',
    pending: 'amber',
    queued: 'amber',
    paused: 'grey',
    success: 'green',
    succeeded: 'green',
    completed: 'green',
    done: 'green',
    failed: 'red',
    error: 'red',
    cancelled: 'grey',
    canceled: 'grey',
    stopped: 'grey',
    active: 'green',
    inactive: 'grey',
    online: 'green',
    offline: 'grey',
    open: 'red',
    closed: 'green',
    archived: 'grey'
};

function defaultLocale() {
    try {
        return localStorage.getItem('csai_lang') || navigator.language || 'zh-CN';
    } catch (error) {
        return 'zh-CN';
    }
}

export function formatDateTime(value, locale) {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    return date.toLocaleString(locale || defaultLocale(), { hour12: false });
}

export function formatDate(value, locale) {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    return date.toLocaleDateString(locale || defaultLocale());
}

export function formatTime(value, locale) {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    return date.toLocaleTimeString(locale || defaultLocale(), { hour12: false });
}

export function relativeTime(value, t) {
    if (!value) return '—';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    const diff = Date.now() - date.getTime();
    if (diff < 60_000) return t?.('common.justNow') || '—';
    if (diff < 3_600_000) return t?.('common.minutesAgo', { n: Math.floor(diff / 60_000) }) || '—';
    if (diff < 86_400_000) return t?.('common.hoursAgo', { n: Math.floor(diff / 3_600_000) }) || '—';
    if (diff < 30 * 86_400_000) return t?.('common.daysAgo', { n: Math.floor(diff / 86_400_000) }) || '—';
    return formatDate(value);
}

export function formatBytes(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value < 0) return '—';
    if (value < 1024) return `${value} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let size = value / 1024;
    let index = 0;
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
    return `${size.toFixed(size >= 100 ? 0 : 1)} ${units[index]}`;
}

export function formatNumber(value, locale) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '—';
    return number.toLocaleString(locale || defaultLocale());
}

export function formatDuration(seconds) {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value < 0) return '—';
    if (value < 1) return `${Math.round(value * 1000)} ms`;
    if (value < 60) return `${value.toFixed(1)} s`;
    const minutes = Math.floor(value / 60);
    const rest = Math.round(value % 60);
    if (minutes < 60) return `${minutes}m ${rest}s`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatPercent(value, digits = 1) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '—';
    return `${(number * (number <= 1 ? 100 : 1)).toFixed(digits)}%`;
}

export function severityColor(severity) {
    return SEVERITY_COLOR[String(severity || '').toLowerCase()] || 'grey';
}

export function statusColor(status) {
    return STATUS_COLOR[String(status || '').toLowerCase()] || 'grey';
}

export function truncate(text, length = 120) {
    const value = String(text ?? '');
    return value.length > length ? `${value.slice(0, length)}…` : value;
}

export function humanizeKey(key) {
    return String(key || '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\w/, match => match.toUpperCase());
}
