import { operationError } from './operation-messages.js';

export function eventStatus(value, t) {
    if (typeof value !== 'string') return value;
    return value.split(' / ').map(id => t('evidence.eventStatus.' + id, null, id)).join(' / ');
}

export function eventSummary(value, row, t, captureModeLabel) {
    if (typeof value !== 'string') return value;
    if (row.category === 'tool_execution') {
        const duration = /^(\d+) ms$/.exec(value);
        return duration ? t('evidence.elapsed', { time: duration[1] }, value) : operationError(value);
    }
    if (row.category === 'http_evidence') {
        const parts = value.split(' · ');
        if (parts.length === 2) return parts[0] + ' · ' + captureModeLabel(parts[1]);
    }
    // Комментарии согласующих и описания находок принадлежат пользователю.
    return value;
}
