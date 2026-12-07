import { useT } from '../../lib/i18n';
import { localized } from '../../lib/i18n-core.js';
/** 任务专属加密测试凭据库（AES-256-GCM 静态加密，前端永不回显明文，支撑多账号越权对照）。 */
import { useRef, useState } from 'react';
import { Button, Form, Space, Tag, Typography } from '@douyinfe/semi-ui';
import { IconDelete, IconPlus } from '@douyinfe/semi-icons';
import { useResource } from '../../components/hooks';
import { confirmAction, DataTable, Drawer, ErrorBanner, SectionCard, toastError, toastSuccess } from '../../components/ui';
import { api } from '../../lib/http';

const { Text } = Typography;

const getAuthKindLabels = localized(t => ({
    password: t("ui.deepAssessments.usernameAndPassword", null, "账号密码"),
    bearer: 'Bearer Token',
    cookie: 'Session Cookie',
    api_key: 'API Key',
    header: t("ui.deepAssessments.customHeader", null, "自定义 Header"),
    other: t("ui.deepAssessments.otherCredentials", null, "其他凭据")
}));

function CredentialEditor({ endpoint, item, onClose, onSaved }) {
    const t = useT();
    const formRef = useRef(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const isEdit = Boolean(item?.id);

    const submit = async values => {
        setSaving(true);
        setError(null);
        try {
            const payload = {
                label: String(values.label || '').trim(),
                role_tag: String(values.role_tag || '').trim(),
                auth_kind: values.auth_kind || 'password',
                username: String(values.username || '').trim(),
                target_scope: String(values.target_scope || '').trim(),
                secret: String(values.secret || ''),
                notes: String(values.notes || '').trim()
            };
            if (isEdit) {
                await api.put(`${endpoint}/${encodeURIComponent(item.id)}`, { ...payload, revision: item.revision });
            } else {
                await api.post(endpoint, payload);
            }
            toastSuccess(t("ui.deepAssessments.testCredentialsSavedEncrypted", null, "测试凭据已加密保存"));
            onSaved?.();
        } catch (err) {
            setError(err);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Drawer
            visible
            title={isEdit ? t("ui.deepAssessments.editTestCredentials", null, "编辑测试凭据") : t("ui.deepAssessments.addTestCredentials", null, "新增测试凭据")}
            aria-label={isEdit ? t("ui.deepAssessments.editTestCredentials", null, "编辑测试凭据") : t("ui.deepAssessments.addTestCredentials", null, "新增测试凭据")}
            onCancel={onClose}
            width={520}
            closable={!saving}
            closeOnEsc={!saving}
            maskClosable={!saving}
            footer={(
                <div className="assessment-form-actions">
                    <Button onClick={onClose} disabled={saving}>{t("common.cancel", null, "取消")}</Button>
                    <Button theme="solid" type="primary" onClick={() => formRef.current?.submitForm()} loading={saving}>{t("ui.deepAssessments.saveEncrypted", null, "加密保存")}</Button>
                </div>
            )}
        >
            <Text type="tertiary">{t("ui.deepAssessments.passwordsAndTokensAreEncryptedAtRest", null, "口令/令牌采用 AES-256-GCM 绑定当前测评 ID 静态加密存储，列表不回显明文；活跃 Worker 可通过 assessment_credentials 工具按角色取用做水平/垂直越权对照，回执落库自动脱敏。")}</Text>
            <Form
                getFormApi={inst => { formRef.current = inst; }}
                initValues={{ auth_kind: 'password', ...item, secret: '' }}
                labelPosition="top"
                onSubmit={submit}
                disabled={saving}
            >
                <div className="assessment-form-grid">
                    <Form.Input
                        field="label"
                        label={t("ui.deepAssessments.credentialName", null, "凭据名称")}
                        placeholder={t("ui.deepAssessments.forExampleRegularBuyerAccountA", null, "例如：普通买家账号 A")}
                        maxLength={120}
                        rules={[{ required: true, message: t("ui.deepAssessments.enterACredentialName", null, "请填写凭据名称") }]}
                    />
                    <Form.Input
                        field="role_tag"
                        label={t("ui.deepAssessments.roleIdentifierRecommended", null, "角色标识（推荐）")}
                        placeholder={t("ui.deepAssessments.forExampleAdminUserAUserB", null, "例如：admin / user_a / user_b")}
                        maxLength={80}
                    />
                    <Form.Select
                        field="auth_kind"
                        label={t("ui.asmScan.authenticationMethod", null, "认证方式")}
                        optionList={Object.entries(getAuthKindLabels(t)).map(([value, label]) => ({ value, label }))}
                        style={{ width: '100%' }}
                    />
                    <Form.Input
                        field="username"
                        label={t("ui.deepAssessments.usernameHeaderNameOptional", null, "账号名 / Header 名（选填）")}
                        placeholder={t("ui.deepAssessments.forExampleAliceCorpTestOrX", null, "例如：alice@corp.test 或 X-Api-Key")}
                        maxLength={200}
                    />
                </div>
                <Form.Input
                    field="target_scope"
                    label={t("ui.deepAssessments.targetOrLoginEndpointOptional", null, "适用目标或登录入口（选填）")}
                    placeholder={t("ui.deepAssessments.forExampleHttpsAppExampleComApi", null, "例如：https://app.example.com/api/login")}
                    maxLength={240}
                />
                <Form.Input
                    field="secret"
                    mode="password"
                    label={isEdit ? t("ui.deepAssessments.passwordTokenEmptyPreservesExistingEncryptedValue", { v0: (item.secret_hint || '') }, "密码 / Token（留空保留原密文 {{v0}}）") : t("ui.deepAssessments.passwordTokenPlaintext", null, "密码 / Token 原文")}
                    placeholder={isEdit ? t("ui.deepAssessments.leaveEmptyToKeepTheEncryptedValue", null, "不修改密文请留空") : t("ui.deepAssessments.enterPasswordBearerTokenOrCookieValue", null, "输入密码、Bearer Token 或 Cookie 值")}
                    rules={isEdit ? [] : [{ required: true, message: t("ui.deepAssessments.enterAPasswordOrToken", null, "请填写密码或令牌内容") }]}
                />
                <Form.TextArea field="notes" label={t("ui.deepAssessments.testNotesOptional", null, "测试说明（选填）")} rows={2} maxLength={1000} />
                <ErrorBanner error={error} />
            </Form>
        </Drawer>
    );
}

export default function TaskCredentialsCard({ id, canWrite, reloadToken }) {
    const t = useT();
    const endpoint = `/deep-assessments/${id}/credentials`;
    const resource = useResource(() => api.get(endpoint), [endpoint, reloadToken]);
    const items = resource.data?.credentials || [];
    const [editing, setEditing] = useState(null);

    const removeCred = record => {
        confirmAction({
            title: t("ui.deepAssessments.deleteTestCredentials", null, "删除测试凭据"),
            content: t("ui.deepAssessments.deleteTestCredentialsbebfb8", { v0: (record.label) }, "确认删除测试凭据「{{v0}}」？"),
            okText: t("common.delete", null, "删除"),
            onOk: async () => {
                try {
                    await api.del(`${endpoint}/${encodeURIComponent(record.id)}`);
                    toastSuccess(t("ui.deepAssessments.testCredentialsDeleted", null, "已删除测试凭据"));
                    resource.reload();
                } catch (err) {
                    toastError(err, t("hitl.deleteFailed", null, "删除失败"));
                }
            }
        });
    };

    const columns = [
        { title: t("ui.deepAssessments.credentialName", null, "凭据名称"), dataIndex: 'label', render: (v, r) => <Text strong>{v || r.id}</Text> },
        {
            title: t("ui.deepAssessments.roleTag", null, "角色标签"),
            dataIndex: 'role_tag',
            width: 120,
            render: v => v ? <Tag size="small" color="cyan">{v}</Tag> : '—'
        },
        {
            title: t("ui.deepAssessments.authenticationType", null, "认证类型"),
            dataIndex: 'auth_kind',
            width: 130,
            render: v => <Tag size="small">{getAuthKindLabels(t)[v] || v}</Tag>
        },
        { title: t("ui.deepAssessments.accountIdentifier", null, "账号 / 标识"), dataIndex: 'username', render: v => v || '—' },
        { title: t("ui.deepAssessments.maskedEncryptedValue", null, "密文掩码"), dataIndex: 'secret_hint', width: 120, render: v => <Text code>{v || '••••'}</Text> },
        { title: t("ui.deepAssessments.applicableScope", null, "适用范围"), dataIndex: 'target_scope', render: v => v || '—' },
        ...(canWrite ? [{
            title: t("common.actions", null, "操作"),
            width: 140,
            render: (_, record) => (
                <Space>
                    <Button size="small" theme="borderless" onClick={() => setEditing(record)}>{t("common.edit", null, "编辑")}</Button>
                    <Button size="small" type="danger" theme="borderless" icon={<IconDelete />} onClick={() => removeCred(record)} />
                </Space>
            )
        }] : [])
    ];

    return (
        <SectionCard
            title={t("ui.deepAssessments.taskTestCredentialVaultEncryptedAtRest", null, "任务专属测试凭据库（静态加密）")}
            description={t("ui.deepAssessments.configureTestAccountsForMultipleRolesAdmin", null, "配置多角色测试账号（如 admin / user_a / user_b）供 Worker 按需执行越权与鉴权对比，口令加密存储且回执自动脱敏。")}
            extra={canWrite ? (
                <Button icon={<IconPlus />} size="small" onClick={() => setEditing({ auth_kind: 'password' })}>{t("ui.deepAssessments.addCredentials", null, "新增凭据")}</Button>
            ) : null}
        >
            <ErrorBanner error={resource.error} onRetry={resource.reload} />
            <DataTable
                columns={columns}
                dataSource={items}
                rowKey="id"
                loading={resource.loading}
                pagination={false}
                emptyText={t("ui.deepAssessments.noTestAccountCredentialsConfigured", null, "暂未配置测试账号凭据。")}
            />
            {editing && canWrite ? (
                <CredentialEditor
                    endpoint={endpoint}
                    item={editing}
                    onClose={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        resource.reload();
                    }}
                />
            ) : null}
        </SectionCard>
    );
}
