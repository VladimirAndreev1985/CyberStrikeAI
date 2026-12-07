import { currentLanguage, translate, localized } from '../../lib/i18n-core.js';
/** 任务页私有工具：状态字典、进度计算、错误文本归一化。 */

export const getQueueStatus = localized(t => ({
    pending: { label: t("tasks.pendingLabel", null, "待执行"), color: 'amber' },
    running: { label: t("c2.tasks.running", null, "执行中"), color: 'blue' },
    paused: { label: t("tasks.statusPaused", null, "已暂停"), color: 'grey' },
    completed: { label: t("timeline.completed", null, "已完成"), color: 'green' },
    cancelled: { label: t("c2.tasks.cancelled", null, "已取消"), color: 'grey' }
}));

export const getTaskStatus = localized(t => ({
    pending: { label: t("tasks.pendingLabel", null, "待执行"), color: 'amber' },
    running: { label: t("c2.tasks.running", null, "执行中"), color: 'blue' },
    completed: { label: t("timeline.completed", null, "已完成"), color: 'green' },
    failed: { label: t("skills.failure", null, "失败"), color: 'red' },
    cancelled: { label: t("c2.tasks.cancelled", null, "已取消"), color: 'grey' },
    blocked: { label: t("deepAssessments.states.blocked", null, "受阻"), color: 'orange' }
}));

export const getAgentModes = localized(t => ([
    { value: 'single', label: t("batchImportModal.agentModeSingle", null, "单代理（Pi SDK）") },
    { value: 'deep', label: 'Deep（DeepAgent）' },
    { value: 'plan_execute', label: 'Plan-Execute' },
    { value: 'supervisor', label: t("chat.agentModeSupervisorLabel", null, "Supervisor（专家路由）") }
]));

export const getHitlPolicies = localized(t => ([
    { value: '', label: t("batchImportModal.hitlInherit", null, "沿用全局设置") },
    { value: 'off', label: t("batchImportModal.hitlOff", null, "关闭审批") },
    { value: 'human', label: t("chat.hitlReviewerHuman", null, "人工审批") },
    { value: 'audit_agent', label: t("batchImportModal.hitlAgent", null, "Agent 审批") },
    { value: 'review_edit', label: t("batchImportModal.hitlReviewEdit", null, "Agent 审查编辑") }
]));

export const getScheduleModes = localized(t => ([
    { value: 'manual', label: t("batchImportModal.scheduleModeManual", null, "手工执行") },
    { value: 'cron', label: t("ui.tasks.cronSchedule", null, "Cron 调度") }
]));

export const getQueueStatusFilters = localized(t => ([
    { value: 'all', label: t("c2.tasks.filterAllStatuses", null, "全部状态") },
    { value: 'pending', label: t("tasks.pendingLabel", null, "待执行") },
    { value: 'running', label: t("c2.tasks.running", null, "执行中") },
    { value: 'paused', label: t("tasks.statusPaused", null, "已暂停") },
    { value: 'completed', label: t("timeline.completed", null, "已完成") },
    { value: 'cancelled', label: t("c2.tasks.cancelled", null, "已取消") }
]));

export function queueStats(queue) {
    const tasks = Array.isArray(queue?.tasks) ? queue.tasks : [];
    const total = tasks.length;
    const completed = tasks.filter(task => task.status === 'completed').length;
    const failed = tasks.filter(task => task.status === 'failed').length;
    const cancelled = tasks.filter(task => task.status === 'cancelled').length;
    const blocked = tasks.filter(task => task.status === 'blocked').length;
    const running = tasks.filter(task => task.status === 'running').length;
    const pending = tasks.filter(task => task.status === 'pending').length;
    const done = completed + failed + cancelled + blocked;
    const percent = total ? Math.round((done / total) * 100) : 0;
    return { total, completed, failed, cancelled, blocked, running, pending, done, percent };
}

export function agentModeLabel(mode) {
    return (getAgentModes().find(item => item.value === String(mode || 'single')) || getAgentModes()[0]).label;
}

/** 状态展示：Cron 队列在「本轮完成」时强调循环调度，底层 status 不变。 */
export function queueStatusView(queue) {
    const base = getQueueStatus()[String(queue?.status || '')] || { label: queue?.status || '—', color: 'grey' };
    const cronOn = queue?.scheduleMode === 'cron' && queue?.scheduleEnabled !== false;
    const nextRun = queue?.nextRunAt ? new Date(queue.nextRunAt) : null;
    const nextText = nextRun && Number.isFinite(nextRun.getTime()) ? nextRun.toLocaleString(currentLanguage(), { hour12: false }) : '';
    const stats = queueStats(queue);
    const blockedNote = stats.blocked > 0 ? (queue?.lastRunError || translate("ui.tasks.blocked", { v0: (stats.blocked) }, "{{v0}} 项受阻")) : '';
    if (stats.blocked > 0 && stats.completed === 0 && stats.failed === 0) {
        return { ...base, label: translate("ui.tasks.blockedItems", { v0: (stats.blocked) }, "受阻（{{v0}} 项）"), color: 'orange', sublabel: blockedNote };
    }
    if (cronOn && queue?.status === 'completed') {
        const unfinished = stats.failed > 0 || stats.blocked > 0;
        return {
            ...base,
            label: unfinished ? translate("ui.tasks.currentRunFinishedScheduleRepeats", null, "本轮已结束 · 定时循环中") : translate("tasks.statusCronCycleIdle", null, "本轮已完成 · 定时循环中"),
            color: stats.failed > 0 ? 'red' : (stats.blocked > 0 ? 'orange' : base.color),
            sublabel: blockedNote || (nextText ? translate("ui.tasks.nextRun", { v0: (nextText) }, "下次执行：{{v0}}") : ''),
            note: translate("tasks.cronRoundDoneProgressHint", null, "定时队列：子任务已跑完，到点将自动下一轮")
        };
    }
    if (cronOn && queue?.status === 'pending' && nextText) {
        return { ...base, sublabel: translate("ui.tasks.cronScheduledNext", { v0: (nextText) }, "Cron 已排程 · 下次 {{v0}}") };
    }
    if (queue?.status === 'completed' && stats.failed > 0) {
        const blockedText = stats.blocked > 0 ? translate("ui.tasks.blocked191a61", { v0: (stats.blocked) }, "，{{v0}} 项受阻") : '';
        return { ...base, label: translate("ui.tasks.finishedFailed", { v0: (stats.failed), v1: (blockedText) }, "已结束（{{v0}} 项失败{{v1}}）"), color: 'red', sublabel: blockedNote };
    }
    if (queue?.status === 'completed' && stats.blocked > 0) {
        return { ...base, label: translate("ui.tasks.finishedBlocked", { v0: (stats.blocked) }, "已结束（{{v0}} 项受阻）"), color: 'orange', sublabel: blockedNote };
    }
    return { ...base, sublabel: '' };
}

export function durationText(start, end) {
    if (!start) return '—';
    const from = new Date(start).getTime();
    const to = end ? new Date(end).getTime() : Date.now();
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return '—';
    const seconds = Math.round((to - from) / 1000);
    if (seconds < 60) return translate("ui.deepAssessments.seconds", { v0: (seconds) }, "{{v0}} 秒");
    if (seconds < 3600) return translate("ui.deepAssessments.minSec", { v0: (Math.floor(seconds / 60)), v1: (seconds % 60) }, "{{v0}} 分 {{v1}} 秒");
    return translate("ui.mcpMonitor.hoursMin", { v0: (Math.floor(seconds / 3600)), v1: (Math.floor((seconds % 3600) / 60)) }, "{{v0}} 小时 {{v1}} 分");
}

export function errText(error, fallback = translate("mcp.operationFailed", null, "操作失败")) {
    if (!error) return fallback;
    if (typeof error === 'string') return error;
    const payload = error.payload;
    if (payload && typeof payload === 'object') {
        const body = payload.error;
        if (typeof body === 'string' && body) return body;
        if (body && typeof body === 'object') {
            const message = typeof body.message === 'string' ? body.message : '';
            const code = typeof body.code === 'string' ? body.code : '';
            if (message) return code ? `${message}（${code}）` : message;
        }
        if (typeof payload.message === 'string' && payload.message) return payload.message;
    }
    if (typeof error.message === 'string' && error.message && error.message !== '[object Object]') return error.message;
    return fallback;
}

export function errorProp(error, fallback = translate("common.loadFailed", null, "加载失败")) {
    if (!error) return null;
    return { message: errText(error, fallback) };
}
