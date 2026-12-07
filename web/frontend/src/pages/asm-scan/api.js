import { translate, localized } from '../../lib/i18n-core.js';
import { api } from '../../lib/http';

export const getProviderMeta = localized(t => ({
    arl: {
        id: 'arl',
        label: t("ui.asmScan.arl", null, "ARL / 灯塔"),
        version: '2.6.3',
        logo: '/static/images/asm/arl.png',
        supportsPresets: true,
        defaultAuthType: 'password',
        summary: t("ui.asmScan.assetDiscoveryPlatformWithSubdomainEnumerationPort", null, "资产灯塔系统，支持子域爆破、端口/服务指纹、站点识别、文件泄露、Nuclei 与弱口令策略。")
    },
    xingrin: {
        id: 'xingrin',
        label: t("ui.asmScan.xingrin", null, "XingRin / 星环"),
        version: 'v1.5.8',
        logo: '/static/images/asm/xingrin.png',
        supportsPresets: false,
        defaultAuthType: 'password',
        summary: t("ui.asmScan.pipelineScanningPlatformSupportingSubfinderNaabuHttpx", null, "星环流水线扫描平台，支持 Subfinder/Naabu/HTTPX/Katana/FFUF/Playwright/Nuclei。")
    },
    scopesentry: {
        id: 'scopesentry',
        label: 'ScopeSentry',
        version: 'v1.9.3',
        logo: '/static/images/asm/scopesentry.png',
        supportsPresets: true,
        defaultAuthType: 'password',
        summary: t("ui.asmScan.distributedAttackSurfaceManagementWithMultiNode", null, "分布式攻击面管理平台，支持多节点模板扫描、子域接管、爬虫、敏感信息与 POC 扫描。")
    }
}));

export function providerMeta(provider) {
    const key = String(provider || '').toLowerCase();
    return getProviderMeta()[key] || {
        id: key || 'unknown',
        label: provider || translate("ui.asmScan.unknownPlatform", null, "未知平台"),
        version: '',
        logo: '',
        supportsPresets: false,
        defaultAuthType: 'password',
        summary: ''
    };
}

export const getTaskStatusMeta = localized(t => ({
    submitted: { color: 'blue', label: t("ui.asmScan.submitted", null, "已提交") },
    running: { color: 'blue', label: t("ui.asmScan.scanning", null, "扫描中") },
    waiting: { color: 'cyan', label: t("ui.asmScan.queued", null, "排队等待") },
    scheduled: { color: 'purple', label: t("ui.asmScan.scheduledDefinition", null, "定时定义") },
    completed: { color: 'green', label: t("timeline.completed", null, "已完成") },
    stopped: { color: 'amber', label: t("c2.listeners.stopped", null, "已停止") },
    failed: { color: 'red', label: t("skills.failure", null, "失败") }
}));

export function taskStatusMeta(status) {
    const key = String(status || '').toLowerCase();
    return getTaskStatusMeta()[key] || { color: 'grey', label: status || translate("tasks.unknown", null, "未知") };
}

export const getSyncStatusMeta = localized(t => ({
    waiting: { color: 'grey', label: t("ui.asmScan.awaitingCompletion", null, "等待完成") },
    pending: { color: 'cyan', label: t("ui.asmScan.awaitingLocalStorage", null, "待本地化") },
    syncing: { color: 'blue', label: t("ui.asmScan.savingLocally", null, "本地化中") },
    completed: { color: 'green', label: t("ui.asmScan.storedLocally", null, "已本地化") },
    partial: { color: 'amber', label: t("ui.asmScan.partiallyComplete", null, "部分完成") },
    failed: { color: 'red', label: t("ui.asmScan.synchronizationFailed", null, "同步失败") }
}));

export function syncStatusMeta(status) {
    const key = String(status || '').toLowerCase();
    return getSyncStatusMeta()[key] || { color: 'grey', label: status || translate("tasks.unknown", null, "未知") };
}

export const getContinuationStatusMeta = localized(t => ({
    waiting: { color: 'cyan', label: t("ui.asmScan.awaitingScanAndLocalStorage", null, "等待扫描与本地化") },
    ready: { color: 'blue', label: t("ui.asmScan.readyForDelivery", null, "就绪待投递") },
    queued: { color: 'blue', label: t("ui.asmScan.waitingForTheCurrentTurnToFinish", null, "等待当前回合空闲") },
    running: { color: 'indigo', label: t("ui.asmScan.resumingAgent", null, "正在续跑 Agent") },
    retry: { color: 'amber', label: t("ui.asmScan.awaitingRetry", null, "等待重试") },
    completed: { color: 'green', label: t("ui.asmScan.resumeCompleted", null, "已唤醒完成") },
    agent_consumed: { color: 'teal', label: t("ui.asmScan.alreadyReadByTheAgent", null, "Agent 已主动读取") },
    user_stopped: { color: 'amber', label: t("ui.asmScan.cancelledBecauseTheUserStoppedTheConversation", null, "用户停止对话已取消") },
    cancelled: { color: 'grey', label: t("ui.asmScan.cancelledBecauseScanningStopped", null, "扫描终止已取消") },
    failed: { color: 'red', label: t("ui.asmScan.failedToResume", null, "唤醒失败") }
}));

export function continuationStatusMeta(status) {
    const key = String(status || '').toLowerCase();
    return getContinuationStatusMeta()[key] || { color: 'grey', label: status || translate("tasks.unknown", null, "未知") };
}

export const getResourceStatusMeta = localized(t => ({
    connected: { color: 'green', label: t("ui.asmScan.connectionHealthy", null, "连接正常") },
    ok: { color: 'green', label: t("ui.asmScan.connectionHealthy", null, "连接正常") },
    error: { color: 'red', label: t("ui.asmScan.connectionError", null, "连接异常") },
    failed: { color: 'red', label: t("ui.asmScan.connectionError", null, "连接异常") },
    unknown: { color: 'grey', label: t("ui.asmScan.notTested", null, "未测试") }
}));

export function resourceStatusMeta(status, enabled = true) {
    if (!enabled) return { color: 'grey', label: translate("toolGuard.ruleOff", null, "已停用") };
    const key = String(status || '').toLowerCase();
    return getResourceStatusMeta()[key] || { color: 'grey', label: status || translate("ui.asmScan.notTested", null, "未测试") };
}

export const getPresetMeta = localized(t => ({
    quick_discovery: { color: 'cyan', badge: t("ui.asmScan.lowLoad", null, "低负载") },
    information_collection: { color: 'blue', badge: t("nav.infoCollect", null, "信息收集") },
    vulnerability_assessment: { color: 'orange', badge: t("ui.asmScan.vulnerabilityInspection", null, "漏洞巡检") },
    full_scan: { color: 'red', badge: t("ui.asmScan.fullScan", null, "全量扫描") }
}));

export const DEFAULT_TASK_CENTER_PROMPT = `ASM 扫描结果已完成并已本地化。
平台：{{provider}}
资源 ID：{{resource_id}}
类型：{{task_type}}
任务 ID：{{task_id}}
任务名称：{{task_name}}
目标：{{targets}}
结果同步状态：{{sync_status}}

这是由 ASM 任务中心在扫描结果与截图全部本地化后启动的自动分析任务。请使用上述资源 ID 和任务 ID，通过 ASM MCP 读取本地化的资产、漏洞与截图结果，必要时调用 asm_import_assets / asm_import_vulnerabilities 沉淀到项目资产库和漏洞管理，并给出安全结论。`;

export const asmApi = {
    listResources: () => api.get('/asm/resources'),
    createResource: body => api.post('/asm/resources', body),
    updateResource: (id, body) => api.put(`/asm/resources/${encodeURIComponent(id)}`, body),
    deleteResource: id => api.del(`/asm/resources/${encodeURIComponent(id)}`),
    testResource: id => api.post(`/asm/resources/${encodeURIComponent(id)}/test`),
    getTaskProfile: id => api.get(`/asm/resources/${encodeURIComponent(id)}/task-profile`),
    listTaskOptions: (id, query) => api.get(`/asm/resources/${encodeURIComponent(id)}/task-options`, query),
    createTemplate: (id, body) => api.post(`/asm/resources/${encodeURIComponent(id)}/templates`, body),
    createTask: (id, body) => api.post(`/asm/resources/${encodeURIComponent(id)}/tasks`, body),

    listTasks: query => api.get('/asm/tasks', query),
    getTask: id => api.get(`/asm/tasks/${encodeURIComponent(id)}`),
    syncTask: id => api.post(`/asm/tasks/${encodeURIComponent(id)}/sync`),
    stopTask: id => api.post(`/asm/tasks/${encodeURIComponent(id)}/stop`),
    listTaskResults: (id, query) => api.get(`/asm/tasks/${encodeURIComponent(id)}/results`, query),
    getTaskResultDetail: (id, query) => api.get(`/asm/tasks/${encodeURIComponent(id)}/results/detail`, query),
    syncTaskResults: id => api.post(`/asm/tasks/${encodeURIComponent(id)}/results/sync`),
    syncTaskScreenshots: id => api.post(`/asm/tasks/${encodeURIComponent(id)}/screenshots/sync`),

    importTaskAssets: (id, body) => api.post(`/asm/tasks/${encodeURIComponent(id)}/import-assets`, body),
    importTaskVulnerabilities: (id, body) => api.post(`/asm/tasks/${encodeURIComponent(id)}/import-vulnerabilities`, body),

    listContinuations: query => api.get('/asm/agent-continuations', query),
    fetchScreenshotBlobUrl: async screenshotId => {
        const res = await api.raw(`/asm/screenshots/${encodeURIComponent(screenshotId)}/content`);
        const blob = await res.blob();
        return URL.createObjectURL(blob);
    }
};
