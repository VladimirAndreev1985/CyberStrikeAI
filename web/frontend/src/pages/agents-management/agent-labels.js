// All other stock definitions use <id>.md.
const orchestratorFiles = new Map([
    ['cyberstrike-deep', 'orchestrator.md'],
    ['cyberstrike-plan-execute', 'orchestrator-plan-execute.md'],
    ['cyberstrike-supervisor', 'orchestrator-supervisor.md']
]);

export function agentDisplayText(agent, field, sourceCatalog, t) {
    const original = agent?.[field] ?? '';
    const id = agent?.id;
    const stock = sourceCatalog?.builtinAgents?.[id];
    if (!stock || stock[field] !== original) return original;
    if (agent.filename !== (orchestratorFiles.get(id) ?? `${id}.md`)) return original;
    return t(`builtinAgents.${id}.${field}`, null, original);
}
