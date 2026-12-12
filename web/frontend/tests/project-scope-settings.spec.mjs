import { test, expect, ready, visit, PROJECT, READ_PERMISSIONS } from './fixtures.mjs';

test('structured scope writes back to the existing JSON object', async ({ page, mockApi }) => {
    const path = `/api/projects/${PROJECT.id}`;
    const project = {
        ...PROJECT, scope_json: JSON.stringify({ targets: ['example.com'], custom: { keep: true } })
    };
    mockApi.respond('GET', path, { json: project });
    mockApi.respond('PUT', path, ({ body }) => {
        Object.assign(project, body);
        return { json: project };
    });

    await page.goto(`/static/app/#/projects?id=${PROJECT.id}&tab=settings`);
    const main = await ready(page);
    await main.getByRole('button', { name: '添加约束' }).click();
    const kind = main.getByRole('radiogroup', { name: '约束类型' });
    await kind.getByText('允许', { exact: true }).click();
    await expect(kind.getByRole('radio', { name: '允许' })).toBeChecked();
    await main.getByRole('textbox', { name: '约束内容' }).fill('只读维护窗口');
    const noise = main.getByRole('radiogroup', { name: '噪音档位' });
    await noise.getByText('低噪音', { exact: true }).click();
    await expect(noise.getByRole('radio', { name: '低噪音' })).toBeChecked();
    const audit = main.getByRole('switch', { name: '处置经验影子审计' });
    await audit.click();
    await expect(audit).toHaveAttribute('aria-checked', 'true');
    const readsBeforeSave = mockApi.calls('GET', path).length;
    await main.getByRole('button', { name: '保存更改' }).click();

    await expect.poll(() => mockApi.calls('PUT', path).length).toBe(1);
    const { scope_json, lessons_mode } = mockApi.calls('PUT', path)[0].body;
    expect(lessons_mode).toBe('shadow');
    expect(JSON.parse(scope_json)).toEqual({
        targets: ['example.com'],
        custom: { keep: true },
        constraints: [{ kind: 'allow', text: '只读维护窗口', origin: 'human' }],
        noise_profile: 'quiet'
    });
    await expect.poll(() => mockApi.calls('GET', path).length).toBeGreaterThan(readsBeforeSave);
    await expect(noise.getByRole('radio', { name: '低噪音' })).toBeChecked();
    await expect(audit).toHaveAttribute('aria-checked', 'true');
    await audit.scrollIntoViewIfNeeded();
});

test.describe('Строгий список адресов', () => {
    test.use({ appLanguage: 'ru-RU' });

    test('переключатель сохраняет выбор и остальные правила проекта', async ({ page, mockApi }) => {
        const path = `/api/projects/${PROJECT.id}`;
        const initial = { targets: ['docs.example.org'], exclude: ['old.docs.example.org'], extra: { revision: 3 } };
        const project = { ...PROJECT, scope_json: JSON.stringify(initial) };
        mockApi.respond('GET', path, { json: project });
        mockApi.respond('PUT', path, ({ body }) => {
            Object.assign(project, body);
            return { json: project };
        });
        const main = await visit(page, `projects?id=${PROJECT.id}&tab=settings`);
        const toggle = main.getByRole('switch', { name: /^Строгий список адресов/ });
        await expect(toggle).not.toBeChecked();
        for (const enabled of [true, false]) {
            await toggle.click();
            await main.getByRole('button', { name: 'Сохранить', exact: true }).click();
            await expect.poll(() => JSON.parse(project.scope_json)).toEqual({ ...initial, strict_targets: enabled });
            await page.reload();
            await expect(toggle).toHaveAttribute('aria-checked', String(enabled));
        }
    });

    test.describe('Доступ на чтение', () => {
        test.use({ appPermissions: READ_PERMISSIONS });

        test('показывает сохранённое состояние без права изменения', async ({ page, mockApi }) => {
            const path = `/api/projects/${PROJECT.id}`;
            mockApi.respond('GET', path, { json: { ...PROJECT, scope_json: '{"strict_targets":true}' } });
            const main = await visit(page, `projects?id=${PROJECT.id}&tab=settings`);
            const toggle = main.getByRole('switch', { name: /^Строгий список адресов/ });
            await expect(toggle).toBeChecked();
            await expect(toggle).toBeDisabled();
            expect(mockApi.calls('PUT', path)).toHaveLength(0);
        });
    });
});
