/**
 * 项目页私有工具：分类/置信度字典、错误文本归一化、图谱配色。
 * 仅本项目目录内使用，不进入公共模块。
 */

export const FACT_CATEGORIES = [
    { value: 'target', labelKey: 'projects.factCategoryTarget' },
    { value: 'auth', labelKey: 'projects.factCategoryAuth' },
    { value: 'infra', labelKey: 'projects.factCategoryInfra' },
    { value: 'business', labelKey: 'projects.factCategoryBusiness' },
    { value: 'finding', labelKey: 'projects.factCategoryFinding' },
    { value: 'chain', labelKey: 'projects.factCategoryChain' },
    { value: 'exploit', labelKey: 'projects.factCategoryExploit' },
    { value: 'poc', labelKey: 'projects.factCategoryPoc' },
    { value: 'note', labelKey: 'projects.factCategoryNote' }
];

export const CATEGORY_LABEL_KEYS = {
    target: 'projects.factCategoryTarget',
    auth: 'projects.factCategoryAuth',
    infra: 'projects.factCategoryInfra',
    business: 'projects.factCategoryBusiness',
    finding: 'projects.factCategoryFinding',
    chain: 'projects.factCategoryChain',
    exploit: 'projects.factCategoryExploit',
    poc: 'projects.factCategoryPoc',
    note: 'projects.factCategoryNote',
    vuln: 'projects.graphNodeTypes.vulnerability',
    missing: 'projects.graphNodeTypes.missing'
};

/** 按 category key 取本地化标签（ru 下使用 projects.factCategory*）。 */
export function categoryLabel(key, t) {
    const k = String(key || '').toLowerCase();
    const labelKey = CATEGORY_LABEL_KEYS[k];
    return labelKey ? t(labelKey) : (key || '—');
}

export const CONFIDENCE_OPTIONS = [
    { value: 'tentative', labelKey: 'projects.confidenceTentative' },
    { value: 'confirmed', labelKey: 'projects.confidenceConfirmed' },
    { value: 'deprecated', labelKey: 'projects.confidenceDeprecated' }
];

export const CONFIDENCE_COLOR = {
    confirmed: 'green',
    tentative: 'amber',
    deprecated: 'grey'
};

/** 按 confidence key 取本地化标签与颜色。 */
export function confidenceMeta(value, t) {
    const key = String(value || '').toLowerCase();
    const map = {
        confirmed: { labelKey: 'projects.confidenceConfirmed' },
        tentative: { labelKey: 'projects.confidenceTentative' },
        deprecated: { labelKey: 'projects.confidenceDeprecated' }
    };
    const found = map[key];
    if (!found) return { label: value || '—', color: 'grey' };
    return { label: t(found.labelKey), color: CONFIDENCE_COLOR[key] || 'grey' };
}

export const PROJECT_STATUS = [
    { value: 'active', labelKey: 'projects.statusActive' },
    { value: 'archived', labelKey: 'projects.statusArchived' }
];

/** 图谱节点配色：与后端 GraphNodeType 对齐。 */
export const NODE_COLORS = {
    target: '#2563eb',
    auth: '#0891b2',
    infra: '#0d9488',
    finding: '#d97706',
    chain: '#db2777',
    exploit: '#7c3aed',
    poc: '#7c3aed',
    vulnerability: '#dc2626',
    note: '#64748b',
    missing: '#94a3b8'
};

export const NODE_TYPE_KEYS = {
    target: 'projects.graphNodeTypes.target',
    auth: 'projects.graphNodeTypes.auth',
    infra: 'projects.graphNodeTypes.infra',
    finding: 'projects.graphNodeTypes.finding',
    chain: 'projects.graphNodeTypes.chain',
    exploit: 'projects.graphNodeTypes.exploit',
    poc: 'projects.graphNodeTypes.poc',
    vulnerability: 'projects.graphNodeTypes.vulnerability',
    note: 'projects.graphNodeTypes.note',
    missing: 'projects.graphNodeTypes.missing'
};

/** 按 node type key 取本地化标签。 */
export function nodeTypeLabel(key, t) {
    const k = String(key || '').toLowerCase();
    const labelKey = NODE_TYPE_KEYS[k];
    return labelKey ? t(labelKey) : (key || '—');
}

export const EDGE_TYPE_HINTS = ['discovered_on', 'depends_on', 'leads_to', 'enables', 'exploits'];

/**
 * ApiError 的 message 可能是对象（工作流包等接口返回 {error:{code,message}}）。
 * 统一压成可展示字符串，避免把对象塞进 Banner/Toast。
 */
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

/** ErrorBanner 只接受带 message 的错误对象。 */
export function errorProp(error, fallback) {
    if (!error) return null;
    return { message: errText(error, fallback) || '—' };
}

export function factKeyOf(record) {
    return record?.fact_key || record?.key || record?.id || '';
}

export function isDeprecated(record) {
    return String(record?.confidence || '').toLowerCase() === 'deprecated';
}

/** 关系边（入边）文本框：每行 `type: source_fact_key`。 */
export function formatIncomingLinks(links) {
    if (!Array.isArray(links) || !links.length) return '';
    return links
        .map(edge => `${edge.edge_type || edge.type || ''}: ${edge.source_fact_key || edge.from || ''}`.trim())
        .join('\n');
}
