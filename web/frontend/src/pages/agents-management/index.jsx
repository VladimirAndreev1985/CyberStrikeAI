import { useState } from 'react';
import { Button, Form, Input, Select, Space, Switch, Tag, Typography } from '@douyinfe/semi-ui';
import { IconDelete, IconEdit, IconPlus, IconRefresh, IconSearch } from '@douyinfe/semi-icons';
import { api } from '../../lib/http';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { roleDisplayName } from '../../lib/built-in-roles';
import { agentDisplayText } from './agent-labels';
import { useResource } from '../../components/hooks';
import { DataTable, ErrorBanner, JsonViewer, KeyValueList, MarkdownView, PageHeader, SectionCard, confirmAction, toastError, toastSuccess, Drawer } from '../../components/ui';

const { Text } = Typography;

export default function AgentsManagementPage() {
    const { t, sourceCatalog } = useI18n();
    const { hasPermission } = useAuth();
    const canWrite = hasPermission('agents:write');
    const canDelete = hasPermission('agents:delete');
    const [search, setSearch] = useState('');
    const [detail, setDetail] = useState(null);
    const [editor, setEditor] = useState(null);
    const [saving, setSaving] = useState(false);

    const agents = useResource(() => api.get('/multi-agent/markdown-agents'), []);
    const display = (agent, field) => agentDisplayText(agent, field, sourceCatalog, t);
    const kinds = [
        { value: 'sub', label: t("ui.agentsManagement.subagent", null, "子智能体") },
        { value: 'orchestrator', label: t("ui.agentsManagement.orchestrator", null, "编排器") },
        { value: 'plan_execute', label: t("ui.agentsManagement.planAndExecute", null, "计划执行") }
    ];
    const kindLabel = value => kinds.find(kind => kind.value === (value || 'sub'))?.label ?? value;
    const rows = (Array.isArray(agents.data?.agents) ? agents.data.agents : []).filter(item => {
        if (!search) return true;
        const needle = search.toLowerCase();
        return [item.name, item.id, item.filename, item.description, display(item, 'name'), display(item, 'description')]
            .some(value => String(value || '').toLowerCase().includes(needle));
    });

    const openDetail = async record => {
        try {
            setDetail(await api.get(`/multi-agent/markdown-agents/${encodeURIComponent(record.filename)}`));
        } catch (error) {
            toastError(error, t("ui.agentsManagement.failedToLoadAgent", null, "读取智能体失败"));
        }
    };

    const save = async () => {
        const values = await editor.form.validate();
        setSaving(true);
        try {
            await api.post('/multi-agent/markdown-agents', {
                filename: values.filename?.trim() || '',
                name: values.name.trim(),
                description: values.description?.trim() || '',
                instruction: values.instruction,
                kind: values.kind || 'sub',
                tools: String(values.tools || '').split(',').map(item => item.trim()).filter(Boolean)
            });
            toastSuccess(t("ui.agentsManagement.agentSaved", null, "智能体已保存"));
            setEditor(null);
            agents.reload();
        } catch (error) {
            toastError(error, t("ui.agentsManagement.failedToSaveAgent", null, "保存智能体失败"));
        } finally {
            setSaving(false);
        }
    };

    const remove = row => confirmAction({
        title: t("ui.agentsManagement.deleteAgent", { v0: display(row, 'name') || row.filename }, "删除智能体「{{v0}}」？"),
        onOk: async () => {
            await api.del(`/multi-agent/markdown-agents/${encodeURIComponent(row.filename)}`);
            toastSuccess(t("agentsPage.deleteOk", null, "已删除"));
            agents.reload();
        }
    });

    const columns = [
        {
            title: t("nav.agents", null, "智能体"), dataIndex: 'name', render: (_, record) => (
                <Space vertical spacing={0} align="start">
                    <Space>
                        <Text strong>{display(record, 'name') || record.id}</Text>
                        {record.is_orchestrator && <Tag size="small" color="purple">{t("ui.agentsManagement.orchestrator", null, "编排器")}</Tag>}
                    </Space>
                    <Text type="tertiary">{record.filename}</Text>
                </Space>
            )
        },
        { title: t("apiDocs.type", null, "类型"), dataIndex: 'kind', width: 110, render: value => <Tag size="small">{kindLabel(value)}</Tag> },
        { title: t("mcp.description", null, "描述"), dataIndex: 'description', render: (_, record) => <Text type="tertiary" ellipsis={{ showTooltip: true }} style={{ maxWidth: 460 }}>{display(record, 'description') || '—'}</Text> },
        {
            title: t("common.actions", null, "操作"), width: 180, render: (_, record) => (
                <Space>
                    <Button size="small" theme="borderless" onClick={() => openDetail(record)}>{t("hitl.viewDetail", null, "详情")}</Button>
                    {canWrite && <Button size="small" theme="borderless" aria-label={t('common.edit')} icon={<IconEdit />} onClick={() => setEditor({ record, form: {} })} />}
                    {canDelete && <Button size="small" theme="borderless" type="danger" aria-label={t('common.delete')} icon={<IconDelete />} onClick={() => remove(record)} />}
                </Space>
            )
        }
    ];

    return (
        <div>
            <PageHeader
                title={t('agents.title', null, '智能体管理')}
                description={agents.data?.dir ? t("ui.agentsManagement.directory", { v0: (agents.data.dir) }, "目录：{{v0}}") : t("ui.agentsManagement.subagentsAndOrchestratorsDefinedInMarkdownFiles", null, "以 Markdown 文件定义的子智能体与编排器。")}
                extra={(
                    <Space>
                        <Button icon={<IconRefresh />} onClick={() => agents.reload()} loading={agents.loading}>{t("common.refresh", null, "刷新")}</Button>
                        {canWrite && <Button theme="solid" type="primary" icon={<IconPlus />} onClick={() => setEditor({ record: null, form: {} })}>{t("ui.agentsManagement.newAgent", null, "新建智能体")}</Button>}
                    </Space>
                )}
            />
            {agents.data?.error && <ErrorBanner error={agents.data.error} />}
            <SectionCard title={t("ui.agentsManagement.agents", { v0: (rows.length) }, "智能体（{{v0}}）")}>
                <ErrorBanner error={agents.error} onRetry={() => agents.reload()} />
                <DataTable
                    columns={columns}
                    dataSource={rows}
                    rowKey="filename"
                    loading={agents.loading}
                    pagination={{ pageSize: 20 }}
                    toolbar={<Input prefix={<IconSearch />} value={search} onChange={setSearch} placeholder={t("ui.agentsManagement.searchByNameOrFilename", null, "搜索名称或文件名")} style={{ width: 280 }} />}
                />
            </SectionCard>

            <Drawer
                title={editor?.record ? t("ui.agentsManagement.editAgent", null, "编辑智能体") : t("ui.agentsManagement.newAgent", null, "新建智能体")}
                visible={Boolean(editor)}
                key={editor?.record?.filename || 'new-agent'}
                onCancel={() => setEditor(null)}
                onOk={save}
                confirmLoading={saving}
                width={760}
            >
                <Form
                    getFormApi={form => setEditor(current => (current ? { ...current, form } : current))}
                    initValues={editor?.record ? {
                        filename: editor.record.filename,
                        name: editor.record.name,
                        description: editor.record.description,
                        kind: editor.record.kind || 'sub'
                    } : { kind: 'sub' }}
                >
                    <Form.Input field="filename" label={t("ui.agentsManagement.filenameLeaveEmptyToGenerateAutomatically", null, "文件名（留空自动生成）")} placeholder={t("ui.agentsManagement.forExampleReconMd", null, "例如 recon.md")} />
                    <Form.Input field="name" label={t("c2.files.colName", null, "名称")} rules={[{ required: true, message: t("ui.agentsManagement.enterAName", null, "请输入名称") }]} />
                    <Form.Input field="description" label={t("mcp.description", null, "描述")} />
                    <Form.Select field="kind" label={t("apiDocs.type", null, "类型")} optionList={kinds} />
                    <Form.Input field="tools" label={t("ui.agentsManagement.toolsCommaSeparated", null, "工具（逗号分隔）")} placeholder="toolName, mcp::tool" />
                    <Form.TextArea field="instruction" label={t("ui.agentsManagement.instructionsMarkdown", null, "指令（Markdown）")} autosize={{ minRows: 8, maxRows: 20 }} />
                </Form>
            </Drawer>

            <Drawer title={display(detail, 'name') || t("ui.agentsManagement.agentDetails", null, "智能体详情")} visible={Boolean(detail)} onCancel={() => setDetail(null)} width={720}>
                {detail && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <KeyValueList items={[
                            { label: t("mcp.description", null, "描述"), value: display(detail, 'description') || '—' },
                            { label: t("chatFilesPage.colName", null, "文件名"), value: detail.filename },
                            { label: 'ID', value: detail.id },
                            { label: t("apiDocs.type", null, "类型"), value: kindLabel(detail.kind) },
                            { label: t("ui.agentsManagement.assignedRole", null, "绑定角色"), value: roleDisplayName(detail.bind_role, t) || '—' },
                            { label: t("ui.agentsManagement.maximumIterations", null, "最大迭代"), value: detail.max_iterations ?? '—' },
                            { label: t("hitl.colTool", null, "工具"), value: Array.isArray(detail.tools) && detail.tools.length ? detail.tools.join('、') : '—' }
                        ]} />
                        <MarkdownView content={detail.instruction || detail.raw || ''} />
                        <JsonViewer value={detail.raw || detail} title={t("ui.agentsManagement.rawMarkdown", null, "原始 Markdown")} collapsed />
                    </div>
                )}
            </Drawer>
        </div>
    );
}
