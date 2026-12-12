import { test, expect, visit, UI_PERMISSIONS } from './fixtures.mjs';

test.use({ appLanguage: 'ru-RU', appPermissions: [...UI_PERMISSIONS, 'config:write'] });

test('Проверка поиска показывает ответ сервиса на русском и не меняет настройки', async ({ page, mockApi }) => {
    mockApi.respond('GET', '/api/config/web-search', { json: { enabled: false, provider: 'deepseek', max_results: 5, timeout_seconds: 30 } });
    mockApi.respond('POST', '/api/config/web-search/test', { json: { success: false, error: 'deepseek 搜索返回 HTTP 429，请检查密钥、额度或网络限制' } });
    const main = await visit(page, 'settings?section=web-search');
    await expect(main.getByLabel('Ключ DeepSeek Search API', { exact: true })).toBeVisible();
    const check = main.getByRole('button', { name: 'Проверить поиск', exact: true });
    await check.click();
    await expect(main.getByText(/Сервис deepseek вернул HTTP 429/)).toBeVisible();
    mockApi.respond('POST', '/api/config/web-search/test', { json: { success: true, latency_ms: 22, response: { results: [] } } });
    await check.click();
    await expect(main.getByText(/22 мс · Найдено результатов — 0/)).toBeVisible();
    expect(mockApi.calls('PUT', '/api/config/web-search')).toHaveLength(0);
});

test('Проверка резервной копии сохраняет точную команду с пробелами и кавычками', async ({ page, mockApi }) => {
    const command = "./cyberstrike-ai -config 'dir a/config.yaml' -restore-backup 'dir b/копия.tar.gz'";
    mockApi.respond('POST', '/api/config/backup/inspect', { json: {
        instructions: '停止 CSAI 后，在部署目录执行 ' + command + '；完成后正常启动。恢复不会自动开始任务。',
        manifest: { entries: [{}], external_secret_key: true }
    } });
    const main = await visit(page, 'settings?section=backup');
    await expect(main.getByText(/Сохраните исходный ключ отдельно/)).toContainText('data/secret.key');
    await expect(main.getByText(/Сохраните исходный ключ отдельно/)).toContainText('.csai-backup');
    await expect(main.getByRole('button', { name: 'Скачать резервную копию', exact: true })).toBeVisible();
    await main.getByLabel('Выбрать файл резервной копии').setInputFiles({
        name: 'test.tar.gz', mimeType: 'application/gzip', buffer: Buffer.from('fixture')
    });
    await main.getByRole('button', { name: 'Загрузить и проверить копию' }).click();
    await expect(main.getByText(/Остановите CSAI/)).toContainText(command);
    await expect(main.getByText(/Для этой копии использовался внешний ключ CSAI_SECRET_KEY/)).toBeVisible();
    await expect(main).not.toContainText(/[\u3400-\u9fff]/u);
});

test('Общие функции и доказательства открываются на русском без отправки запроса', async ({ page, mockApi }) => {
    mockApi.respond('GET', '/api/config/operations', { json: { sandbox: { enabled: false, network: 'none' } } });
    const settings = await visit(page, 'settings?section=operations');
    await expect(settings.getByRole('switch', { name: 'Включить контейнеры для задач' })).toBeVisible();
    await expect(settings).not.toContainText(/[\u3400-\u9fff]/u);
    const main = await visit(page, 'evidence');
    await main.getByRole('button', { name: 'Новый HTTP-запрос' }).click();
    await expect(page.getByRole('button', { name: 'Отправить один раз' })).toBeVisible();
    expect(mockApi.calls('POST', '/api/evidence/request')).toHaveLength(0);
});
