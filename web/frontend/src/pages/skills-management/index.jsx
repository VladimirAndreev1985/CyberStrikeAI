import { useEffect, useState } from 'react';
import { Button, Form, Input, List, Space, Tag, TextArea, Typography } from '@douyinfe/semi-ui';
import { IconDelete, IconPlus, IconRefresh, IconSearch } from '@douyinfe/semi-icons';
import { api } from '../../lib/http';
import { useAuth } from '../../lib/auth';
import { useT } from '../../lib/i18n';
import { useDebounced, useResource } from '../../components/hooks';
import { DataTable, ErrorBanner, KeyValueList, MarkdownView, PageHeader, SectionCard, confirmAction, toastError, toastSuccess, Drawer } from '../../components/ui';
import { formatBytes, formatDateTime } from '../../lib/format';

const { Text } = Typography;

export default function SkillsManagementPage() {
    const t = useT();
    const { hasPermission } = useAuth();
    const canWrite = hasPermission('skills:write');
    const canDelete = hasPermission('skills:delete');
    const [search, setSearch] = useState('');
    const debounced = useDebounced(search, 300);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [detail, setDetail] = useState(null);
    const [editor, setEditor] = useState(null);
    const [saving, setSaving] = useState(false);

    const skills = useResource(
        () => api.get('/skills', { search: debounced || undefined, limit: pageSize, offset: (page - 1) * pageSize }),
        [debounced, page, pageSize]
    );
    const rows = Array.isArray(skills.data?.skills) ? skills.data.skills : [];
    const total = Number(skills.data?.total || 0);

    const save = async () => {
        const values = await editor.form.validate();
        setSaving(true);
        try {
            await api.post('/skills', {
                name: values.name.trim(),
                description: values.description.trim(),
                content: values.content
            });
            toastSuccess(t("ui.skillsManagement.skillCreated", null, "技能已创建"));
            setEditor(null);
            skills.reload();
        } catch (error) {
            toastError(error, t("ui.skillsManagement.failedToCreateSkill", null, "创建技能失败"));
        } finally {
            setSaving(false);
        }
    };

    const remove = row => confirmAction({
        title: t("ui.skillsManagement.deleteSkill", { v0: (row.name) }, "删除技能「{{v0}}」？"),
        content: t("ui.skillsManagement.theSkillDirectoryAndAllItsFiles", null, "该技能目录及其全部文件会被移除。"),
        onOk: async () => {
            await api.del(`/skills/${encodeURIComponent(row.id || row.name)}`);
            toastSuccess(t("agentsPage.deleteOk", null, "已删除"));
            skills.reload();
        }
    });

    const columns = [
        {
            title: t("nav.skills", null, "技能"), dataIndex: 'name', render: (value, record) => (
                <Space vertical spacing={0} align="start">
                    <Text strong>{value || record.id}</Text>
                    <Text type="tertiary" ellipsis={{ showTooltip: true }} style={{ maxWidth: 420 }}>{record.description}</Text>
                </Space>
            )
        },
        { title: t("pluginHub.version", null, "版本"), dataIndex: 'version', width: 100, render: value => value || '—' },
        { title: t("update.colPath", null, "文件"), dataIndex: 'file_count', width: 80, render: value => String(value ?? '—') },
        { title: t("c2.files.colSize", null, "大小"), dataIndex: 'file_size', width: 100, render: value => formatBytes(value) },
        { title: t("pluginHub.updatedAt", null, "更新时间"), dataIndex: 'mod_time', width: 170, render: value => (value ? formatDateTime(value) : '—') },
        {
            title: t("common.actions", null, "操作"), width: 140, render: (_, record) => (
                <Space>
                    <Button size="small" theme="borderless" onClick={() => setDetail(record)}>{t("hitl.viewDetail", null, "详情")}</Button>
                    {canDelete && <Button size="small" theme="borderless" type="danger" icon={<IconDelete />} onClick={() => remove(record)} />}
                </Space>
            )
        }
    ];

    return (
        <div>
            <PageHeader
                title={t('skills.managementTitle', null, '技能管理')}
                description={t("ui.skillsManagement.skillsAreDirectoriesUnderTheSkillRoot", null, "技能以目录形式存放在技能根目录，SKILL.md 描述触发条件与用法。")}
                extra={(
                    <Space>
                        <Button icon={<IconRefresh />} onClick={() => skills.reload()} loading={skills.loading}>{t("common.refresh", null, "刷新")}</Button>
                        {canWrite && <Button theme="solid" type="primary" icon={<IconPlus />} onClick={() => setEditor({ form: {} })}>{t("ui.skillsManagement.newSkill", null, "新建技能")}</Button>}
                    </Space>
                )}
            />
            <SectionCard title={t("ui.skillsManagement.skills", { v0: (total) }, "技能（{{v0}}）")}>
                <ErrorBanner error={skills.error} onRetry={() => skills.reload()} />
                <DataTable
                    columns={columns}
                    dataSource={rows}
                    rowKey={record => record.id || record.name}
                    loading={skills.loading}
                    pagination={{
                        currentPage: page,
                        pageSize,
                        total,
                        onPageChange: setPage,
                        onPageSizeChange: size => { setPageSize(size); setPage(1); }
                    }}
                    toolbar={<Input prefix={<IconSearch />} value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder={t("ui.skillsManagement.searchSkillNamesOrDescriptions", null, "搜索技能名称或描述")} style={{ width: 280 }} />}
                />
            </SectionCard>

            <Drawer title={t("ui.skillsManagement.newSkill", null, "新建技能")} visible={Boolean(editor)} key="new-skill" onCancel={() => setEditor(null)} onOk={save} confirmLoading={saving} width={720}>
                <Form getFormApi={form => setEditor(current => (current ? { ...current, form } : current))}>
                    <Form.Input field="name" label={t("ui.skillsManagement.directoryName", null, "目录名")} placeholder={t("ui.skillsManagement.lowercaseLettersDigitsAndHyphens", null, "小写字母、数字、连字符")} rules={[{ required: true, message: t("ui.skillsManagement.enterDirectoryName", null, "请输入目录名") }, { pattern: /^[a-z0-9-]+$/, message: t("ui.skillsManagement.onlyLowercaseLettersDigitsAndHyphensAre", null, "只允许小写字母、数字与连字符") }]} />
                    <Form.Input field="description" label={t("mcp.description", null, "描述")} rules={[{ required: true, message: t("ui.skillsManagement.enterADescription", null, "请输入描述") }]} />
                    <Form.TextArea field="content" label={t("ui.skillsManagement.skillMdBody", null, "SKILL.md 正文")} rules={[{ required: true, message: t("ui.skillsManagement.enterBodyText", null, "请输入正文") }]} autosize={{ minRows: 10, maxRows: 24 }} />
                </Form>
            </Drawer>

            <SkillDetail skill={detail} onClose={() => setDetail(null)} canWrite={canWrite} />
        </div>
    );
}

function SkillDetail({ skill, onClose, canWrite }) {
    const t = useT();
    const [files, setFiles] = useState([]);
    const [activeFile, setActiveFile] = useState('');
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!skill) return;
        setFiles([]);
        setActiveFile('');
        setContent('');
        api.get(`/skills/${encodeURIComponent(skill.id || skill.name)}/files`)
            .then(payload => setFiles(Array.isArray(payload?.files) ? payload.files : []))
            .catch(() => setFiles([]));
    }, [skill]);

    const openFile = async path => {
        setLoading(true);
        try {
            const payload = await api.get(`/skills/${encodeURIComponent(skill.id || skill.name)}/file`, { path });
            setActiveFile(path);
            setContent(payload?.content || '');
        } catch (error) {
            toastError(error, t("ui.skillsManagement.failedToReadFile", null, "读取文件失败"));
        } finally {
            setLoading(false);
        }
    };

    const saveFile = async () => {
        setSaving(true);
        try {
            await api.put(`/skills/${encodeURIComponent(skill.id || skill.name)}/file`, { path: activeFile, content });
            toastSuccess(t("ui.skillsManagement.fileSaved", null, "文件已保存"));
        } catch (error) {
            toastError(error, t("ui.skillsManagement.failedToSaveFile", null, "保存文件失败"));
        } finally {
            setSaving(false);
        }
    };

    const fileList = files.map(item => (typeof item === 'string' ? item : item.path || item.name));

    return (
        <Drawer title={skill?.name || t("ui.skillsManagement.skillDetails", null, "技能详情")} visible={Boolean(skill)} onCancel={onClose} width={860}>
            {skill && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <KeyValueList items={[
                        { label: t("ui.skillsManagement.directoryName", null, "目录名"), value: skill.id || skill.dir_name },
                        { label: t("pluginHub.version", null, "版本"), value: skill.version || '—' },
                        { label: t("deepAssessments.exploration.path", null, "路径"), value: skill.path },
                        { label: t("ui.skillsManagement.fileCount", null, "文件数"), value: skill.file_count },
                        { label: t("ui.skillsManagement.triggerWords", null, "触发词"), value: Array.isArray(skill.triggers) ? skill.triggers.join('、') : '—' },
                        { label: t("assets.tagsLabel", null, "标签"), value: Array.isArray(skill.tags) ? skill.tags.join('、') : '—' }
                    ]} />
                    <Text type="tertiary">{skill.description}</Text>
                    <div style={{ display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: 12 }}>
                        <div style={{ border: '1px solid var(--semi-color-border)', borderRadius: 8, maxHeight: 420, overflow: 'auto' }}>
                            <List
                                dataSource={fileList}
                                renderItem={item => (
                                    <List.Item
                                        main={<Text size="small" ellipsis={{ showTooltip: true }}>{item}</Text>}
                                        onClick={() => openFile(item)}
                                        style={{ cursor: 'pointer', background: item === activeFile ? 'var(--semi-color-primary-light-default)' : undefined }}
                                    />
                                )}
                                emptyContent={t("ui.skillsManagement.noFiles", null, "暂无文件")}
                            />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <Space>
                                <Text strong>{activeFile || t("ui.skillsManagement.selectAFileOnTheLeftTo", null, "选择左侧文件查看内容")}</Text>
                                {canWrite && activeFile && <Button size="small" loading={saving} onClick={saveFile}>{t("common.save", null, "保存")}</Button>}
                            </Space>
                            {activeFile
                                ? <TextArea value={content} onChange={setContent} autosize={{ minRows: 20, maxRows: 30 }} disabled={!canWrite} />
                                : <MarkdownView content={skill.description || '—'} />}
                            {loading && <Text type="tertiary">{t("ui.skillsManagement.loading", null, "读取中…")}</Text>}
                        </div>
                    </div>
                </div>
            )}
        </Drawer>
    );
}
