/** 工作流页私有工具：图解析、节点字典、运行状态、工作流包错误码映射。 */
import { lookup } from '../../lib/i18n-lookup';

export const NODE_TYPES = [
    { value: 'start', labelKey: 'workflows.nodes.start' },
    { value: 'tool', labelKey: 'workflows.nodes.tool' },
    { value: 'agent', labelKey: 'workflows.nodes.agent' },
    { value: 'condition', labelKey: 'workflows.nodes.condition' },
    { value: 'hitl', labelKey: 'workflows.nodes.hitl' },
    { value: 'output', labelKey: 'workflows.nodes.output' },
    { value: 'end', labelKey: 'workflows.nodes.end' }
];

export const NODE_TYPE_KEYS = Object.fromEntries(NODE_TYPES.map(item => [item.value, item.labelKey]));

/** 按节点类型取本地化标签。 */
export function nodeTypeLabel(type, t) {
    const labelKey = NODE_TYPE_KEYS[String(type || '')];
    return labelKey ? (t || lookup)(labelKey) : (type || '—');
}

export const RUN_STATUS = {
    running: { labelKey: 'workflows.runStatus.running', color: 'blue' },
    awaiting_hitl: { labelKey: 'workflows.runStatus.awaitingHitl', color: 'amber' },
    completed: { labelKey: 'workflows.runStatus.completed', color: 'green' },
    failed: { labelKey: 'workflows.runStatus.failed', color: 'red' },
    cancelled: { labelKey: 'workflows.runStatus.cancelled', color: 'grey' },
    pending: { labelKey: 'workflows.runStatus.pending', color: 'amber' }
};

/** 按运行状态取本地化标签与颜色。 */
export function runStatusMeta(status, t) {
    const found = RUN_STATUS[String(status || '').toLowerCase()];
    if (!found) return { label: status || '—', color: 'grey' };
    return { label: (t || lookup)(found.labelKey), color: found.color };
}

export const GRAPH_TEMPLATE = {
    nodes: [
        { id: 'start', type: 'start', labelKey: 'workflows.nodes.start', position: { x: 80, y: 140 }, config: {} },
        { id: 'out', type: 'output', labelKey: 'workflows.nodes.output', position: { x: 380, y: 140 }, config: { output_key: 'result' } }
    ],
    edges: [{ id: 'e1', source: 'start', target: 'out', label: '' }],
    config: {}
};

/** 用当前语言填充模板节点 label（仅用于新建工作流的默认画布）。 */
export function graphTemplate(t) {
    const translate = t || lookup;
    return {
        ...GRAPH_TEMPLATE,
        nodes: GRAPH_TEMPLATE.nodes.map(node => ({ ...node, label: translate(node.labelKey) }))
    };
}

export const PACKAGE_ERROR_KEYS = {
    WFPKG_FILE_REQUIRED: 'workflows.package.errors.fileRequired',
    WFPKG_FILE_TOO_LARGE: 'workflows.package.errors.fileTooLarge',
    WFPKG_UNSUPPORTED_FORMAT: 'workflows.package.errors.unsupportedFormat',
    WFPKG_INVALID_ARCHIVE: 'workflows.package.errors.invalidArchive',
    WFPKG_INVALID_MANIFEST: 'workflows.package.errors.invalidManifest',
    WFPKG_CHECKSUM_MISMATCH: 'workflows.package.errors.checksumMismatch',
    WFPKG_MULTIPLE_WORKFLOWS: 'workflows.package.errors.multipleWorkflows',
    WFPKG_WORKFLOW_INVALID: 'workflows.package.errors.workflowInvalid',
    WFPKG_INSPECTION_NOT_FOUND: 'workflows.package.errors.inspectionNotFound',
    WFPKG_INSPECTION_EXPIRED: 'workflows.package.errors.inspectionExpired',
    WFPKG_INSPECTION_CONSUMED: 'workflows.package.errors.inspectionConsumed',
    WFPKG_CONFLICT_CHANGED: 'workflows.package.errors.conflictChanged',
    WFPKG_ID_CONFLICT: 'workflows.package.errors.idConflict',
    WFPKG_INVALID_ACTION: 'workflows.package.errors.invalidAction',
    WFPKG_INVALID_RENAME_ID: 'workflows.package.errors.invalidRenameId',
    WFPKG_OVERWRITE_CONFIRMATION_REQUIRED: 'workflows.package.errors.overwriteConfirmationRequired',
    WFPKG_IDEMPOTENCY_KEY_REQUIRED: 'workflows.package.errors.idempotencyKeyRequired',
    WFPKG_IDEMPOTENCY_KEY_REUSED: 'workflows.package.errors.idempotencyKeyReused',
    WFPKG_IMPORT_FAILED: 'workflows.package.errors.importFailed'
};

export const PACKAGE_ACTIONS = {
    create: { labelKey: 'workflows.package.resolution.createTitle', hintKey: 'workflows.package.resolution.createHint' },
    keep_existing: { labelKey: 'workflows.package.resolution.keepExisting', hintKey: 'workflows.package.resolution.keepExistingHint' },
    overwrite: { labelKey: 'workflows.package.resolution.overwrite', hintKey: 'workflows.package.resolution.overwriteHint' },
    rename: { labelKey: 'workflows.package.resolution.rename', hintKey: 'workflows.package.resolution.renameHint' }
};

/** 按冲突动作取本地化 label/hint。 */
export function packageActionMeta(action, t) {
    const found = PACKAGE_ACTIONS[action];
    if (!found) return null;
    const translate = t || lookup;
    return { label: translate(found.labelKey), hint: translate(found.hintKey) };
}

export const CONFLICT_ACTIONS = {
    none: ['create'],
    identical: ['keep_existing'],
    id_conflict: ['keep_existing', 'overwrite', 'rename']
};

export function allowedActions(conflictState) {
    return (CONFLICT_ACTIONS[conflictState] || []).slice();
}

export function parseGraph(raw, t) {
    const translate = t || lookup;
    if (!raw || !String(raw).trim()) return { graph: null, error: translate('workflows.graphEmpty') };
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return { graph: null, error: translate('workflows.graphMustBeObject') };
        return {
            graph: {
                nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
                edges: Array.isArray(parsed.edges) ? parsed.edges : [],
                config: parsed.config || {}
            },
            error: null
        };
    } catch (error) {
        return { graph: null, error: error.message || translate('workflows.jsonParseFailed') };
    }
}

export function graphSummary(raw) {
    const { graph, error } = parseGraph(raw);
    if (!graph) return { nodes: [], edges: [], error };
    return { nodes: graph.nodes, edges: graph.edges, error: null };
}

export function shortHash(value, size = 12) {
    const text = String(value || '');
    if (!text) return '—';
    const body = text.startsWith('sha256:') ? text.slice(7) : text;
    return body.length > size ? `${body.slice(0, size)}…` : body;
}

export function errText(error, fallback) {
    if (!error) return fallback ?? '';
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
    return fallback ?? '';
}

export function errorProp(error, fallback) {
    if (!error) return null;
    return { message: errText(error, fallback) || '—' };
}

export function packageErrorCode(error) {
    const body = error?.payload?.error;
    if (body && typeof body === 'object' && typeof body.code === 'string') return body.code;
    return '';
}

/** 工作流包接口用 {error:{code,message}}，优先按 code 取本地化提示。 */
export function packageErrorText(error, t) {
    const translate = t || lookup;
    const code = packageErrorCode(error);
    if (code && PACKAGE_ERROR_KEYS[code]) {
        const text = translate(PACKAGE_ERROR_KEYS[code]);
        if (text && text !== PACKAGE_ERROR_KEYS[code]) return text;
    }
    return errText(error, translate('common.operationFailed'));
}

export function createIdempotencyKey() {
    const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (!cryptoApi || typeof cryptoApi.randomUUID !== 'function') return '';
    return cryptoApi.randomUUID();
}
