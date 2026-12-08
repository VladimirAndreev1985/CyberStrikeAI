import { readFileSync } from 'node:fs';
import { test, expect, visit } from './fixtures.mjs';

const statuses = [
    'draft', 'running', 'paused', 'waiting_progress', 'blocked', 'failed', 'waiting_input', 'waiting_retry',
    'recovering', 'uncertain', 'cleanup_unconfirmed', 'stopped_no_yield', 'completed', 'cancelled'
];

for (const lang of ['ru-RU', 'en-US', 'zh-CN']) {
    test.describe(`Deep assessment status filter (${lang})`, () => {
        test.use({ appLanguage: lang });

        test('shows localized labels and filters by the status ID', async ({ page, mockApi }) => {
            const { deepAssessments } = JSON.parse(readFileSync(new URL(`../../static/i18n/${lang}.json`, import.meta.url), 'utf8'));
            const main = await visit(page, 'deep-assessments');
            const filter = main.locator('.assessment-toolbar').getByRole('combobox');
            await filter.click();
            const list = page.getByRole('listbox');
            await expect(list.getByRole('option')).toHaveText([
                deepAssessments.all, ...statuses.map(status => deepAssessments.states[status])
            ]);

            await list.getByText(deepAssessments.states.stopped_no_yield, { exact: true }).click();
            await expect(filter).toHaveText(deepAssessments.states.stopped_no_yield);
            await expect.poll(() => {
                const request = mockApi.calls('GET', '/api/deep-assessments').at(-1);
                return new URLSearchParams(request?.query).get('status');
            }).toBe('stopped_no_yield');
            expect(mockApi.writes()).toEqual([]);
        });
    });
}
