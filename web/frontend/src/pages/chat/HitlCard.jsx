import { translate, localized, serverMessage } from '../../lib/i18n-core.js';
/** Карточка HITL показывает инструмент и параметры. Запрос можно одобрить, отклонить или проигнорировать. */
import { useMemo, useState } from 'react';
import { Button, Card, Collapse, Input, Space, Tag, Typography } from '@douyinfe/semi-ui';
import { IconTick, IconClose } from '@douyinfe/semi-icons';
import { useT } from '../../lib/i18n';
import { formatDateTime } from '../../lib/format';
import { prettyJson } from './stream';

const { Text } = Typography;

const getModeLabel = localized(t => ({
    approval: t("ui.chat.approveOnly", null, "仅审批"),
    feedback: t("ui.chat.approveWithFeedback", null, "审批并反馈"),
    followup: t("ui.chat.approveAndAskAFollowUp", null, "审批并追问"),
    review_edit: t("chat.hitlModeReviewEdit", null, "审查编辑")
}));

export function parseHitlItem(item) {
    if (!item) return null;
    let payload = item.payload;
    if (typeof payload === 'string') {
        try {
            payload = JSON.parse(payload);
        } catch (error) {
            payload = null;
        }
    }
    if (!payload || typeof payload !== 'object') payload = {};
    const args = payload.argumentsObj && typeof payload.argumentsObj === 'object'
        ? payload.argumentsObj
        : (payload.arguments || null);
    return {
        ...item,
        payload,
        interruptId: String(item.id || item.interruptId || ''),
        toolName: String(item.toolName || payload.toolName || translate("chat.unknownTool", null, "未知工具")),
        mode: String(item.mode || payload.mode || 'approval').toLowerCase(),
        args
    };
}

export default function HitlCard({ item, busy, readOnly, onApprove, onReject, onDismiss }) {
    const t = useT();
    const data = useMemo(() => parseHitlItem(item), [item]);
    const [comment, setComment] = useState('');
    if (!data) return null;
    const argsText = prettyJson(data.args, 4000);
    const modeLabel = getModeLabel(t)[data.mode] || data.mode;
    const disabled = readOnly || busy || !data.interruptId;
    return (
        <Card
            className="chat-hitl-card"
            bordered
            title={(
                <span className="chat-hitl-title">
                    <span>{t('chat.hitlTitle', null, '人工审批')}</span>
                    <Tag size="small" color="orange" shape="circle">{modeLabel}</Tag>
                    <span className="chat-hitl-tool">{data.toolName}</span>
                </span>
            )}
            headerExtraContent={(
                <Text type="tertiary" size="small">
                    {data.createdAt ? formatDateTime(data.createdAt) : ''}
                </Text>
            )}
        >
            <div className="chat-hitl-meta">
                {data.reviewer && <Text type="tertiary" size="small">{t("ui.chat.reviewer", null, "审批人：")}{data.reviewer === 'audit_agent' ? t("ui.chat.auditAgent", null, "审计代理") : t("hitl.reviewerHuman", null, "人工")}</Text>}
                {data.expiresAt && <Text type="tertiary" size="small">{t("ui.chat.expires", null, "到期：")}{formatDateTime(data.expiresAt)}</Text>}
                {data.conversationId && <Text type="tertiary" size="small">{t("hitl.conversationLabel", null, "会话：")}{String(data.conversationId).slice(0, 8)}</Text>}
            </div>
            {argsText && (
                <Collapse className="chat-block-collapse">
                    <Collapse.Panel itemKey="1" header={<span className="chat-block-title">{t("ui.chat.callArguments", null, "调用参数")}</span>}>
                        <pre className="chat-pre">{argsText}</pre>
                        {data.payload.scriptSnapshot?.applicable && (
                            <details>
                                <summary>
                                    {t('hitl.scriptSnapshotTitle', null, '脚本审查快照')} · {data.payload.scriptSnapshot.complete ? t('hitl.scriptSnapshotComplete', null, '完整') : t('hitl.scriptSnapshotManual', null, '需人工核对')}
                                </summary>
                                <pre className="chat-pre">
                                    {[data.payload.scriptSnapshot.path, data.payload.scriptSnapshot.sha256, serverMessage(data.payload.scriptSnapshot.problem), data.payload.scriptSnapshot.content].filter(Boolean).join('\n')}
                                </pre>
                            </details>
                        )}
                    </Collapse.Panel>
                </Collapse>
            )}
            <div className="chat-hitl-actions">
                <Input
                    size="small"
                    placeholder={t('chat.hitlComment', null, '审批备注（拒绝时建议填写原因）')}
                    disabled={readOnly}
                    value={comment}
                    onChange={setComment}
                    className="chat-hitl-comment"
                />
                <Space>
                    <Button
                        theme="solid"
                        size="small"
                        icon={<IconTick />}
                        disabled={disabled}
                        onClick={() => onApprove(data, comment)}
                    >
                        {t('chat.hitlApprove', null, '批准')}
                    </Button>
                    <Button
                        type="danger"
                        size="small"
                        icon={<IconClose />}
                        disabled={disabled}
                        onClick={() => onReject(data, comment)}
                    >
                        {t('chat.hitlReject', null, '拒绝')}
                    </Button>
                    <Button size="small" theme="borderless" disabled={disabled} onClick={() => onDismiss(data)}>
                        {t('chat.hitlDismiss', null, '忽略')}
                    </Button>
                </Space>
            </div>
        </Card>
    );
}
