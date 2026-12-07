import { useT } from '../../lib/i18n';
/** Planner 假设账本、利用能力账本与五维路由穷尽门禁（Discovery Gate）状态面板。 */
import { Button, Space, Tag, Typography } from '@douyinfe/semi-ui';
import { useResource } from '../../components/hooks';
import { DataTable, ErrorBanner, SectionCard } from '../../components/ui';
import { api } from '../../lib/http';

const { Text } = Typography;

export default function PlannerLedgerCard({ id, reloadToken }) {
    const t = useT();
    const resource = useResource(() => api.get(`/deep-assessments/${id}/ledger`), [id, reloadToken]);
    const data = resource.data;
    const hypotheses = data?.hypotheses || [];
    const capabilities = data?.capabilities || [];
    const discoveries = data?.discovery_artifacts || [];
    const policy = data?.capability_policy || 'shadow';

    const openHyps = hypotheses.filter(item => item.status === 'open').length;
    const closedHyps = hypotheses.filter(item => item.status === 'closed').length;
    const verifiedCaps = capabilities.filter(item => item.status === 'held' && item.verified).length;

    const hypColumns = [
        {
            title: t("assets.status", null, "状态"),
            dataIndex: 'status',
            width: 90,
            render: val => <Tag size="small" color={val === 'closed' ? 'grey' : 'blue'}>{val === 'closed' ? t("deepAssessments.disabled", null, "已关闭") : t("ui.deepAssessments.exploring", null, "探索中")}</Tag>
        },
        { title: t("ui.deepAssessments.planningHypothesis", null, "规划假设"), dataIndex: 'hypothesis' },
        {
            title: t("ui.deepAssessments.closureReasonReopeningBasis", null, "关闭原因 / 重开依据"),
            width: 260,
            render: (_, row) => row.reopen_reason
                ? t("ui.deepAssessments.reopened", { v0: (row.reopen_reason) }, "重开：{{v0}}")
                : (row.close_reason || row.direction || '—')
        }
    ];

    const capColumns = [
        {
            title: t("assets.status", null, "状态"),
            dataIndex: 'status',
            width: 110,
            render: (val, row) => {
                if (val === 'held') {
                    return <Tag size="small" color={row.verified ? 'green' : 'amber'}>{row.verified ? t("ui.deepAssessments.verifiedCapability", null, "已验证持有") : t("ui.deepAssessments.availableUnverified", null, "持有待证")}</Tag>;
                }
                if (val === 'closed') return <Tag size="small" color="grey">{t("ui.deepAssessments.unreachable", null, "不可达")}</Tag>;
                return <Tag size="small" color="cyan">{t("ui.deepAssessments.notYetAcquired", null, "待获取")}</Tag>;
            }
        },
        {
            title: t("ui.deepAssessments.subjectActionObject", null, "主体 · 动作 → 客体"),
            render: (_, row) => <Text strong>{`${row.holder} · ${row.verb} → ${row.object}`}</Text>
        },
        { title: t("ui.deepAssessments.verificationBasis", null, "验证依据"), dataIndex: 'evidence_note', render: val => val || '—' }
    ];

    const discColumns = [
        { title: t("ui.deepAssessments.targetSurface", null, "目标面"), dataIndex: 'surface', width: 200 },
        {
            title: t("ui.deepAssessments.fivePartVerificationStatus", null, "五维核验状态"),
            dataIndex: 'complete',
            width: 120,
            render: val => <Tag size="small" color={val ? 'green' : 'amber'}>{val ? t("ui.deepAssessments.allFivePresent", null, "五项齐全") : t("ui.deepAssessments.somePartsMissing", null, "尚有缺项")}</Tag>
        },
        {
            title: t("ui.deepAssessments.wordlistNestingParametersMethodsStaticReview", null, "字典 / 嵌套 / 参数 / 方法 / 静态审查"),
            render: (_, row) => (
                <Text size="small" type="tertiary">
                    {t("ui.deepAssessments.wordlistNestingParametersMethodsJsDocs", { v0: (row.wordlist || '—'), v1: (row.entries_tested || 0), v2: ((row.nested_paths || []).length), v3: ((row.parameters_tested || []).length), v4: ((row.method_matrix || []).join('/')), v5: ((row.static_docs_js || []).length) }, "字典 {{v0}}({{v1}}) · 嵌套 {{v2}} · 参数 {{v3}} · 方法 {{v4}} · JS/文档 {{v5}}")}
                </Text>
            )
        }
    ];

    return (
        <SectionCard
            title={t("ui.deepAssessments.planningLedgersAndRouteDiscoveryGate", null, "规划双账本与路由发现门禁")}
            description={t("ui.deepAssessments.closedHypothesesPreventRepeatedUnproductiveExplorationAll", null, "已关闭假设阻止同方向无效打转；宣称路由空间穷尽须集齐五项发现工件。")}
            extra={(
                <Space>
                    <Tag color={policy === 'strict' ? 'red' : 'blue'}>
                        {policy === 'strict' ? t("ui.deepAssessments.capabilityLedgerStrictGate", null, "能力账本：Strict 强门禁") : t("ui.deepAssessments.capabilityLedgerShadowGuidance", null, "能力账本：Shadow 引导")}
                    </Tag>
                    <Button size="small" onClick={() => resource.reload()} loading={resource.loading}>{t("common.refresh", null, "刷新")}</Button>
                </Space>
            )}
        >
            <ErrorBanner error={resource.error} onRetry={() => resource.reload()} />
            <div className="assessment-tab assessment-coverage">
                <Space wrap>
                    <Tag color="blue">{t("ui.deepAssessments.openHypotheses", { v0: (openHyps) }, "开启假设 · {{v0}}")}</Tag>
                    <Tag color="grey">{t("ui.deepAssessments.closedHypotheses", { v0: (closedHyps) }, "已关闭假设 · {{v0}}")}</Tag>
                    <Tag color="green">{t("ui.deepAssessments.verifiedCapabilities", { v0: (verifiedCaps), v1: (capabilities.length) }, "已验证利用能力 · {{v0}} / {{v1}}")}</Tag>
                    <Tag color="purple">{t("ui.deepAssessments.routeDiscoveryArtifacts", { v0: (discoveries.length) }, "路由发现工件 · {{v0}}")}</Tag>
                </Space>
                {hypotheses.length > 0 ? (
                    <section>
                        <Text strong>{t("ui.deepAssessments.hypothesisLedger", null, "假设账本（Hypotheses）")}</Text>
                        <DataTable columns={hypColumns} dataSource={hypotheses} rowKey="id" pagination={hypotheses.length > 6 ? undefined : false} />
                    </section>
                ) : null}
                {capabilities.length > 0 ? (
                    <section>
                        <Text strong>{t("ui.deepAssessments.capabilityLedger", null, "利用能力账本（Capabilities）")}</Text>
                        <DataTable columns={capColumns} dataSource={capabilities} rowKey="id" pagination={capabilities.length > 6 ? undefined : false} />
                    </section>
                ) : null}
                {discoveries.length > 0 ? (
                    <section>
                        <Text strong>{t("ui.deepAssessments.fivePartRouteDiscoveryEvidence", null, "五维路由发现工件（Discovery Gate）")}</Text>
                        <DataTable columns={discColumns} dataSource={discoveries} rowKey="surface" pagination={false} />
                    </section>
                ) : null}
                {!resource.loading && hypotheses.length === 0 && capabilities.length === 0 && discoveries.length === 0 ? (
                    <Text type="tertiary">{t("ui.deepAssessments.hypothesesCapabilitiesAndRouteDiscoveryArtifactsProduced", null, "规划器与执行步骤产生假设、能力或路由枚举工件后在此展示。")}</Text>
                ) : null}
            </div>
        </SectionCard>
    );
}
