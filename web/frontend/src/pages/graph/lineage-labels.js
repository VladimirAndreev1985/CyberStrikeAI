// Presentation only: graph status, grouping, folding and paths keep their original values.
const LABEL_KEYS = {
    "规划": "hitl.fieldPlanning",
    "指引": "ui.graph.guides",
    "依赖": "ui.graph.dependsOn",
    "产出": "ui.graph.produces",
    "支持": "ui.graph.supports",
    "派生": "ui.graph.derives",
    "复核": "ui.graph.reviews",
    "提供依据": "ui.graph.providesBasis",
    "执行": "ui.graph.executes",
    "记录": "ui.graph.record",
    "归纳": "ui.graph.summarizes",
    "提供服务": "ui.graph.exposesService",
    "关联": "ui.deepAssessments.link",
    "承载": "ui.graph.hosts",
    "发现关联": "ui.graph.discoveredOn",
    "引出": "ui.graph.leadsTo",
    "提供条件": "ui.graph.enables",
    "利用关联": "ui.graph.exploitationLink",
    "包含": "ui.graph.contains",
    "属于": "ui.graph.partOf",
    "关联漏洞": "projects.tabVulns",
    "已确认": "dashboard.statusConfirmed",
    "待确认": "projects.graphConfidence.tentative",
    "待独立复核": "ui.graph.awaitingIndependentReview",
    "复核未定": "ui.graph.reviewInconclusive",
    "历史待核对": "ui.graph.historicalRecordAwaitingVerification",
    "已否定": "ui.graph.refuted",
    "误报": "dashboard.statusFalsePositive",
    "已修复": "dashboard.statusFixed",
    "已忽略": "dashboard.statusIgnored",
    "状态未记录": "ui.graph.statusNotRecorded"
};

export function lineageLabel(value, t) {
    const indirect = /^经 (\d+) 项$/.exec(value || '');
    if (indirect) return t('ui.graph.viaNodes', { count: indirect[1] }, value);
    return LABEL_KEYS[value] ? t(LABEL_KEYS[value], null, value) : value;
}
