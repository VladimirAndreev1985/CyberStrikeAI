import { readFileSync } from 'node:fs';
import { test, expect, ready, screenshot, UI_PERMISSIONS } from './fixtures.mjs';

const ru = JSON.parse(readFileSync(new URL('../../static/i18n/ru-RU.json', import.meta.url), 'utf8'));
const label = key => key.split('.').reduce((value, part) => value?.[part], ru);
const registry = readFileSync(new URL('../src/pages/registry.js', import.meta.url), 'utf8');
const pages = [...registry.matchAll(/^\s*(?:'([^']+)'|([\w-]+)):\s*lazy\(/gm)].map(match => match[1] || match[2]);
const cjk = /[\u3400-\u9fff]/u;

// Fixture content is deliberately separate from interface copy. Real user content
// must keep its original language and is tested separately below.
function neutralFixture(value) {
    if (typeof value === 'string') return cjk.test(value) ? 'Fixture content' : value;
    if (Array.isArray(value)) return value.map(neutralFixture);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, neutralFixture(v)]));
    return value;
}

test.describe('Russian interface', () => {
    test.use({ appLanguage: 'ru-RU' });
    for (const id of pages) {
        test(`Russian page: ${id}`, async ({ page, mockApi }) => {
            for (const [path, value] of mockApi.reads) {
                mockApi.reads.set(path, typeof value === 'function' ? url => neutralFixture(value(url)) : neutralFixture(value));
            }
            await page.goto(`/static/app/#/${id}`);
            const main = await ready(page);
            await expect(main.locator('.cs-error-banner')).toHaveCount(0);
            await expect.poll(async () => cjk.test(await main.innerText()), { message: `${id}: untranslated interface text` }).toBe(false);
            expect(await main.innerText()).not.toMatch(/\{\{\s*\w+\s*\}\}/);
            expect(mockApi.writes(), 'Viewing translated pages must not mutate server state').toEqual([]);
            const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
            expect(dimensions.scroll, `${id}: page overflow`).toBeLessThanOrEqual(dimensions.width + 1);
        });
    }

    test('asset CSV round-trip keeps data and enum IDs across display languages', async ({ page, mockApi }) => {
        await page.goto('/static/app/#/asset-library');
        await ready(page);
        const result = await page.evaluate(async () => {
            const { assetsToCsv, recordsFromCsv } = await import('/static/app/src/pages/asset-library/components/assetCsv.js');
            const { statusLabel } = await import('/static/app/src/pages/asset-library/components/assetConstants.js');
            const { setActiveLocale } = await import('/static/app/src/lib/i18n-core.js');
            const bundles = await Promise.all(['ru-RU', 'en-US', 'zh-CN'].map(lang => fetch(`/static/i18n/${lang}.json`).then(response => response.json())));
            const asset = { host: 'https://example.test:8443', ip: '', domain: 'example.test', port: 8443, protocol: 'https', title: 'Пользовательское имя 用户', status: 'active', environment: 'production', criticality: 'high', tags: ['tag-one'], project_id: '' };
            const rows = [];
            for (const [index, lang] of ['ru-RU', 'en-US', 'zh-CN'].entries()) {
                setActiveLocale(lang, { current: bundles[index], english: bundles[1], fallback: bundles[2] });
                const csv = assetsToCsv([asset]);
                rows.push({ csv, parsed: recordsFromCsv(csv), status: statusLabel('active') });
            }
            return { asset, rows };
        });
        expect(new Set(result.rows.map(row => row.csv)).size).toBe(1);
        expect(new Set(result.rows.map(row => row.status)).size).toBe(3);
        for (const row of result.rows) {
            expect(row.parsed).toHaveLength(1);
            expect(row.parsed[0].error).toBe('');
            expect(row.parsed[0].asset).toMatchObject(result.asset);
        }
        expect(mockApi.writes()).toEqual([]);
    });

    test('built-in role labels translate while role IDs, custom text and saved prompts stay unchanged', async ({ page, mockApi }) => {
        const role = { name: 'Web应用扫描', description: 'Web应用漏洞扫描专家，全面的Web安全检测', user_prompt: '保持原始指令 exactly', icon: '🌐', tools: [], enabled: true };
        const custom = { name: '自定义', description: '用户自己写的说明', user_prompt: 'custom prompt', enabled: true };
        mockApi.respond('GET', '/api/roles', { json: { roles: [role, custom] } });
        mockApi.respond('GET', '/api/config/tools', { json: { tools: [], total: 0 } });
        mockApi.respond('GET', '/api/workflows', { json: { workflows: [] } });
        mockApi.respond('PUT', `/api/roles/${encodeURIComponent(role.name)}`, ({ body }) => ({ json: { role: body } }));
        await page.goto('/static/app/#/roles-management');
        const main = await ready(page);
        await expect(main.getByText(label('builtinRoles.webScan.name'), { exact: true })).toBeVisible();
        await expect(main.getByText(custom.description, { exact: true })).toBeVisible();
        const row = main.locator('tbody tr', { hasText: label('builtinRoles.webScan.name') });
        await row.getByRole('button', { name: label('common.edit') }).click();
        const drawer = page.getByRole('dialog');
        await expect(drawer.locator('#cs-role-name-input')).toHaveValue(role.name);
        await expect(drawer.locator('#cs-role-prompt-input')).toHaveValue(role.user_prompt);
        await drawer.getByRole('button', { name: label('common.save'), exact: true }).click();
        const write = mockApi.calls('PUT', `/api/roles/${encodeURIComponent(role.name)}`)[0];
        expect(write.body).toMatchObject({ name: role.name, description: role.description, user_prompt: role.user_prompt, enabled: true });
    });
});

test.describe('Russian login', () => {
    test.use({ authenticated: false, appLanguage: 'ru-RU' });
    test('pre-login language, validation and server authentication errors are translated without changing credentials', async ({ page, mockApi }, testInfo) => {
        mockApi.respond('POST', '/api/auth/login', { status: 401, json: { error: '密码错误' } });
        await page.goto('/static/app/');
        const form = page.locator('.cs-login-form');
        await expect(page.getByRole('heading', { name: label('login.welcome'), exact: true })).toBeVisible();
        expect(await page.locator('main').innerText()).not.toMatch(cjk);
        await form.getByRole('button', { name: label('login.submit'), exact: true }).click();
        await expect(form.getByText(label('login.usernameRequired'), { exact: true })).toBeVisible();
        await expect(form.getByText(label('login.passwordRequired'), { exact: true })).toBeVisible();
        expect(mockApi.writes()).toEqual([]);
        await form.getByLabel(label('login.username'), { exact: true }).fill('FAKE_TEST_USER');
        await form.getByLabel(label('login.password'), { exact: true }).fill('FAKE_PASSWORD_NOT_A_CREDENTIAL');
        await form.getByRole('button', { name: label('login.submit'), exact: true }).click();
        await expect(form.getByText(label('login.invalidCredentials'), { exact: true })).toBeVisible();
        expect(mockApi.calls('POST', '/api/auth/login')[0].body).toEqual({ username: 'FAKE_TEST_USER', password: 'FAKE_PASSWORD_NOT_A_CREDENTIAL' });
        await screenshot(page, testInfo, 'russian-login');
        await page.getByRole('combobox', { name: label('login.language'), exact: true }).click();
        await page.getByRole('option', { name: /English$/ }).click();
        await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible();
        await expect(form.getByText('Incorrect username or password', { exact: true })).toBeVisible();
        await expect(form.getByLabel('Password', { exact: true })).toHaveValue('FAKE_PASSWORD_NOT_A_CREDENTIAL');
    });
});

// Permission for the role editor is explicit; the tests never bypass authorization.
test.use({ appPermissions: [...UI_PERMISSIONS, 'roles:write'] });
