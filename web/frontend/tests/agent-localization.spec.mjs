import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, ready, READ_PERMISSIONS } from './fixtures.mjs';

const endpoint = '/api/multi-agent/markdown-agents';
const ru = JSON.parse(readFileSync(new URL('../../static/i18n/ru-RU.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../../static/i18n/en-US.json', import.meta.url), 'utf8'));
const directory = new URL('../../../agents/', import.meta.url);
const agents = readdirSync(directory).filter(name => name.endsWith('.md')).map(filename => {
    const header = readFileSync(new URL(filename, directory), 'utf8').split(/^---\s*$/m)[1];
    const fields = Object.fromEntries([...header.matchAll(/^(id|name|description):[ \t]*(.+)$/gm)]
        .map(([, key, value]) => [key, value.trim()]));
    const isOrchestrator = filename.startsWith('orchestrator');
    return { ...fields, filename, kind: isOrchestrator ? 'orchestrator' : '', is_orchestrator: isOrchestrator };
});

test.use({ appLanguage: 'ru-RU', appPermissions: [...READ_PERMISSIONS, 'agents:write', 'agents:delete'] });

test('all packaged agent names and descriptions display in Russian and retain their original search terms', async ({ page, mockApi }) => {
    const record = agents.find(agent => agent.id === 'reporting-remediation');
    const instruction = 'Оригинал 原文 — test fixture';
    mockApi.respond('GET', endpoint, { json: { agents } });
    mockApi.respond('GET', endpoint + '/' + record.filename, { json: { ...record, instruction } });
    await page.goto('/static/app/#/agents-management');
    const main = await ready(page);
    const rows = main.locator('tbody tr');
    expect(Object.keys(ru.builtinAgents).sort()).toEqual(agents.map(agent => agent.id).sort());
    await expect(rows).toHaveCount(agents.length);
    for (const agent of agents) {
        const row = rows.filter({ hasText: agent.filename });
        const translation = ru.builtinAgents[agent.id];
        await expect(row.getByText(translation.name, { exact: true })).toBeVisible();
        await expect(row.locator('td').nth(1)).toHaveText(agent.is_orchestrator ? ru.ui.agentsManagement.orchestrator : ru.ui.agentsManagement.subagent);
        await expect(row.locator('td').nth(2)).toContainText(translation.description.slice(0, 25));
    }

    const search = main.getByPlaceholder(ru.ui.agentsManagement.searchByNameOrFilename);
    const russian = ru.builtinAgents[record.id];
    for (const query of [russian.name, russian.description, record.name, record.filename]) {
        await search.fill(query);
        await expect(rows).toHaveCount(1);
        await expect(rows).toContainText(russian.name);
    }
    await rows.getByRole('button', { name: ru.hitl.viewDetail }).click();
    const detail = page.getByRole('dialog', { name: russian.name });
    await expect(detail.getByText(russian.description, { exact: true })).toBeVisible();
    await expect(detail.getByText(instruction, { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();

    await search.fill(record.filename);
    await page.getByRole('button', { name: 'ru-RU' }).click();
    await page.getByText('English', { exact: true }).click();
    await expect(rows).toContainText(en.builtinAgents[record.id].name);
    expect(mockApi.writes()).toEqual([]);
});

test('custom metadata stays literal and editing a stock agent submits the source fields', async ({ page, mockApi }) => {
    const record = agents.find(agent => agent.id === 'reporting-remediation');
    const customName = { ...agents.find(agent => agent.id === 'cleanup-rollback'), name: '自定义名称' };
    const customDescription = { ...agents.find(agent => agent.id === 'recon'), description: 'Пользовательское описание 用户说明' };
    const copy = { ...record, filename: 'local-copy.md' };
    mockApi.respond('GET', endpoint, { json: { agents: [record, customName, customDescription, copy] } });
    // Inspect the outgoing metadata regardless of whether the server accepts the write.
    mockApi.respond('POST', endpoint, { status: 409, json: { error: 'Filename already exists' } });
    mockApi.respond('PUT', endpoint + '/' + record.filename, { json: {} });
    await page.goto('/static/app/#/agents-management');
    const main = await ready(page);
    const rowFor = agent => main.locator('tbody tr').filter({ hasText: agent.filename });
    await expect(rowFor(customName)).toContainText(customName.name);
    await expect(rowFor(customName)).toContainText(ru.builtinAgents[customName.id].description.slice(0, 25));
    await expect(rowFor(customDescription)).toContainText(ru.builtinAgents[customDescription.id].name);
    await expect(rowFor(customDescription)).toContainText(customDescription.description);
    await expect(rowFor(copy)).toContainText(record.name);
    const row = rowFor(record);
    await row.getByRole('button', { name: ru.common.delete, exact: true }).click();
    await expect(page.getByText(ru.ui.agentsManagement.deleteAgent.replace('{{v0}}', ru.builtinAgents[record.id].name), { exact: true })).toBeVisible();
    await page.getByRole('button', { name: ru.common.cancel, exact: true }).click();
    expect(mockApi.writes()).toEqual([]);

    await row.getByRole('button', { name: ru.common.edit, exact: true }).click();
    const editor = page.getByRole('dialog', { name: ru.ui.agentsManagement.editAgent });
    await expect(editor.locator('input[id="name"]')).toHaveValue(record.name);
    await expect(editor.locator('input[id="description"]')).toHaveValue(record.description);
    await editor.getByRole('button', { name: ru.common.ok, exact: true }).click();
    await expect.poll(() => mockApi.writes().length).toBe(1);
    expect(mockApi.writes()[0].body).toMatchObject({
        filename: record.filename, name: record.name, description: record.description
    });
});
