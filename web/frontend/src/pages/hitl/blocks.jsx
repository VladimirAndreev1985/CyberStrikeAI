import { useT } from '../../lib/i18n';
/** HITL 载荷上下文区块：用户消息 / 思考 / 推理 / 计划 / 上次执行结果。 */
import { contextBlocks, executionResult } from './utils';

export default function ContextBlocks({ payload }) {
    const t = useT();
    const blocks = contextBlocks(payload);
    const exec = executionResult(payload);
    if (!blocks.length && !exec) return null;
    return (
        <div className="hitl-context-blocks">
            {blocks.map(block => (
                <div className="hitl-context-block" key={block.key}>
                    <span className="hitl-context-label">{block.label}</span>
                    <pre className="hitl-context-text">{String(block.value)}</pre>
                </div>
            ))}
            {exec && (
                <div className={`hitl-context-block ${exec.success ? 'hitl-state-success' : 'hitl-state-failed'}`}>
                    <span className="hitl-context-label">{t("ui.hitl.executionResult", { v0: (exec.success ? t("skills.success", null, "成功") : t("skills.failure", null, "失败")) }, "执行结果（{{v0}}）")}</span>
                    <pre className="hitl-context-text">{exec.text}</pre>
                </div>
            )}
        </div>
    );
}
