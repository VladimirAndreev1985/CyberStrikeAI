/** HITL 页共用：决策/审批方映射、载荷解析、审批时效文案。 */
import { formatDateTime } from '../../lib/format';
import { lookup } from '../../lib/i18n-lookup';

export const HITL_MODES = [
    { value: 'off', labelKey: 'hitl.modeOff', hintKey: 'hitl.modeOffHint' },
    { value: 'approval', labelKey: 'hitl.modeApproval', hintKey: 'hitl.modeApprovalHint' },
    { value: 'review_edit', labelKey: 'hitl.modeReviewEdit', hintKey: 'hitl.modeReviewEditHint' }
];

const DECISION_COLOR = { approve: 'green', reject: 'red' };
const DECIDED_BY_KEYS = {
    human: 'hitl.decidedByHuman',
    audit_agent: 'hitl.decidedByAgent',
    system: 'hitl.decidedBySystem',
    manual: 'hitl.decidedByManual'
};

export function normalizeMode(mode) {
    const value = String(mode || '').trim().toLowerCase().replace(/-/g, '_');
    if (value === 'feedback' || value === 'followup') return 'approval';
    return ['off', 'approval', 'review_edit'].includes(value) ? value : 'off';
}

export function modeLabel(mode, t) {
    const value = normalizeMode(mode);
    const found = HITL_MODES.find(item => item.value === value);
    if (!found) return value;
    const translate = t || lookup;
    return translate(found.labelKey);
}

export function reviewerValue(reviewer) {
    const value = String(reviewer || '').trim().toLowerCase();
    return value === 'audit_agent' || value === 'agent' || value === 'ai' ? 'audit_agent' : 'human';
}

export function reviewerLabel(reviewer, t) {
    const translate = t || lookup;
    return reviewerValue(reviewer) === 'audit_agent' ? translate('hitl.reviewerAgent') : translate('hitl.reviewerHumanApproval');
}

export function decisionLabel(decision, t) {
    const value = String(decision || '').trim().toLowerCase();
    if (value === 'approve') return (t || lookup)('hitl.decisionApprove');
    if (value === 'reject') return (t || lookup)('hitl.decisionReject');
    return decision || '—';
}

export function decisionColor(decision) {
    return DECISION_COLOR[String(decision || '').toLowerCase()] || 'grey';
}

export function decidedByLabel(value, t) {
    const key = String(value || '').trim().toLowerCase();
    const labelKey = DECIDED_BY_KEYS[key];
    return labelKey ? (t || lookup)(labelKey) : (value || '—');
}

export function decisionStatusLabel(status, t) {
    const key = String(status || '').trim().toLowerCase();
    const map = {
        pending: 'hitl.statusPendingApproval',
        decided: 'hitl.statusDecided',
        timeout: 'hitl.statusTimeoutRejected',
        cancelled: 'hitl.statusCancelled'
    };
    const labelKey = map[key];
    return labelKey ? (t || lookup)(labelKey) : (status || '—');
}

/** payload 在库中是 JSON 字符串；旧会话也可能是对象。 */
export function parsePayload(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
        return {};
    }
}

/** 优先取结构化参数 argumentsObj，其次解析 arguments 字符串。 */
export function payloadArguments(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.argumentsObj && typeof payload.argumentsObj === 'object') return payload.argumentsObj;
    if (typeof payload.arguments === 'string' && payload.arguments.trim()) {
        try {
            const parsed = JSON.parse(payload.arguments);
            if (parsed && typeof parsed === 'object') return parsed;
        } catch (error) {
            return { raw: payload.arguments };
        }
    }
    if (payload.arguments && typeof payload.arguments === 'object') return payload.arguments;
    return null;
}

export function contextBlocks(payload, t) {
    if (!payload || typeof payload !== 'object') return [];
    const translate = t || lookup;
    return [
        { key: 'userMessage', label: translate('hitl.contextUserMessage'), value: payload.userMessage },
        { key: 'thinking', label: translate('hitl.contextThinking'), value: payload.thinking },
        { key: 'reasoningChain', label: translate('hitl.contextReasoningChain'), value: payload.reasoningChain },
        { key: 'planning', label: translate('hitl.contextPlanning'), value: payload.planning }
    ].filter(item => String(item.value || '').trim());
}

export function executionResult(payload) {
    const result = payload?.executionResult;
    if (!result || typeof result !== 'object') return null;
    const text = String(result.result || '').trim();
    if (!text) return null;
    return { success: result.success === true, text };
}

export function approvalDeadlineText(payload, t) {
    const approval = payload?.hitlApproval;
    if (!approval || typeof approval !== 'object') return '';
    const translate = t || lookup;
    const timeoutSeconds = Number(approval.timeoutSeconds) || 0;
    if (timeoutSeconds <= 0) return translate('hitl.noTimeoutLimit');
    const expiresAt = approval.expiresAt ? new Date(approval.expiresAt) : null;
    if (expiresAt && Number.isFinite(expiresAt.getTime())) {
        if (expiresAt.getTime() <= Date.now()) return translate('hitl.expiredAt', { time: formatDateTime(expiresAt) });
        return translate('hitl.deadlineAt', { time: formatDateTime(expiresAt) });
    }
    return translate('hitl.decideWithinSeconds', { n: timeoutSeconds });
}

export function formatHitlTime(value) {
    return value ? formatDateTime(value) : '—';
}

export function parseToolTokens(text) {
    return String(text || '')
        .split(/[\n,，;；]/)
        .map(item => item.trim())
        .filter(Boolean)
        .filter((item, index, list) => list.indexOf(item) === index);
}

export function summarizePayload(payload, t) {
    const translate = t || lookup;
    const parts = [];
    if (payload?.userMessage) parts.push(translate('hitl.contextUserMessage'));
    if (payload?.thinking) parts.push(translate('hitl.contextThinking'));
    if (payload?.executionResult) parts.push(translate('hitl.contextExecutionResult'));
    return parts.length ? parts.join(' · ') : '—';
}
