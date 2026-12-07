import { translate, localized } from '../../lib/i18n-core.js';
/** MCP 管理页共用展示映射。 */

export const getConnectionStatus = localized(t => ({
    connected: { color: 'green', label: t("mcp.connected", null, "已连接") },
    connecting: { color: 'blue', label: t("ui.mcpManagement.connecting", null, "连接中") },
    disconnected: { color: 'amber', label: t("mcp.disconnected", null, "未连接") },
    disabled: { color: 'grey', label: t("toolGuard.ruleOff", null, "已停用") },
    error: { color: 'red', label: t("mcp.connectionFailed", null, "连接失败") }
}));

export function connectionMeta(status) {
    return getConnectionStatus()[String(status || '').toLowerCase()] || { color: 'grey', label: status || translate("tasks.unknown", null, "未知") };
}

export function transportOf(config) {
    if (!config) return 'http';
    return String(config.type || config.transport || (config.command ? 'stdio' : 'http')).toLowerCase();
}

export function toolKeyOf(tool) {
    if (!tool) return '';
    if (tool.is_external && tool.external_mcp) return `${tool.external_mcp}::${tool.name}`;
    return tool.name || '';
}

export function sourceLabel(tool) {
    if (!tool) return '—';
    return tool.is_external ? translate("ui.mcpManagement.external", { v0: (tool.external_mcp || translate("tasks.unknown", null, "未知")) }, "外部 · {{v0}}") : translate("ui.mcpManagement.builtIn", null, "内置");
}

export function parseToolListInput(text) {
    return String(text || '')
        .split(/[\n,;]/)
        .map(item => item.trim())
        .filter(Boolean);
}
