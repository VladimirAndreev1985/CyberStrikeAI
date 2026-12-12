import { test, expect, visit, UI_PERMISSIONS, PROJECT } from './fixtures.mjs';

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
    const command = "./cyberstrike-ai -config 'dir a/config.yaml' -restore-backup 'dir b/копия.csai-backup'";
    mockApi.respond('POST', '/api/config/backup/inspect', { json: {
        instructions: '停止 CSAI 后，在部署目录执行 ' + command + '（命令会安全提示输入备份口令，也可通过环境变量 CSAI_BACKUP_PASSPHRASE 提供）；请确保原 data/secret.key 或 CSAI_SECRET_KEY 已就位；完成后正常启动。恢复不会自动开始任务。',
        manifest: { entries: [{}], secret_key_excluded: true, external_secret_key: false }
    } });
    const main = await visit(page, 'settings?section=backup');
    await main.getByLabel('Выбрать файл резервной копии').setInputFiles({
        name: 'test.csai-backup', mimeType: 'application/octet-stream', buffer: Buffer.from('fixture')
    });
    const inspect = main.getByRole('button', { name: 'Загрузить и проверить копию' });
    await inspect.click();
    await expect(main.getByText('Введите пароль для расшифровки резервной копии.')).toBeVisible();
    expect(mockApi.calls('POST', '/api/config/backup/inspect')).toHaveLength(0);
    const password = main.getByLabel('Пароль для расшифровки копии');
    await password.fill('fixture-only');
    await inspect.click();
    await expect(password).toHaveValue('');
    await expect(main.getByText(/Остановите CSAI/)).toContainText(command);
    await expect(main.getByText(/Архив не содержит исходного ключа/)).toBeVisible();
    await expect(main.getByText(/Остановите CSAI/)).toContainText('CSAI_BACKUP_PASSPHRASE');
    expect(mockApi.calls('POST', '/api/config/backup/inspect')).toHaveLength(1);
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

test('Проверка пароля не отправляет короткое или неподтверждённое значение', async ({ page, mockApi }) => {
    const main = await visit(page, 'settings?section=backup');
    const download = main.getByRole('button', { name: 'Скачать зашифрованную копию' });
    await download.click();
    await expect(main.getByText(/Пароль резервной копии должен содержать/)).toBeVisible();
    await main.getByLabel('Пароль для архива (от 8 символов)').fill('test-data-only');
    await download.click();
    await expect(main.getByText('Пароли резервной копии не совпадают.')).toBeVisible();
    expect(mockApi.calls('POST', '/api/config/backup/export')).toHaveLength(0);
});

test('Хронология переводит статусы и счётчики, сохраняя исходные названия', async ({ page, mockApi }) => {
    mockApi.respond('GET', '/api/evidence/review', { json: {
        summary: { all_stopped: true, tool_executions: 1, blocked_tools: 0, failed_tools: 0, vulnerabilities_count: 1 },
        events: [
            { id: 'tool-fixture', title: 'fixture_event', status: 'success', category: 'tool_execution', summary: '15 ms' },
            { id: 'record-fixture', title: 'Проверка / 案例', status: 'high / confirmed', category: 'vulnerability', summary: 'example.test' }
        ]
    } });
    const main = await visit(page, 'evidence?conversation=fixture-conversation');
    await main.getByLabel('Тип записи').click();
    await page.getByText('Хронология диалога', { exact: true }).click();
    await expect(main.getByText('Выполнение и согласования завершены')).toBeVisible();
    await expect(main.getByText(/Вызовы инструментов — 1 · Заблокировано — 0/)).toBeVisible();
    await expect(main.getByText('Высокая / Подтверждена')).toBeVisible();
    await expect(main.getByText('Проверка / 案例')).toBeVisible();
    await expect(main.getByText('15 мс', { exact: true })).toBeVisible();
    expect(mockApi.writes()).toEqual([]);
});

test('Экспорт защищённой копии проверяет длину пароля и очищает оба поля', async ({ page, mockApi }) => {
    mockApi.respond('POST', '/api/config/backup/export', {
        headers: { 'content-disposition': 'attachment; filename="test.csai-backup"' },
        contentType: 'application/octet-stream',
        body: 'fixture-only'
    });
    const main = await visit(page, 'settings?section=backup');
    const password = main.getByLabel('Пароль для архива (от 8 символов)');
    const confirm = main.getByLabel('Повторите пароль для архива');
    const download = main.getByRole('button', { name: 'Скачать зашифрованную копию' });
    await password.fill('🔑🔑🔑🔑');
    await confirm.fill('🔑🔑🔑🔑');
    await download.click();
    await expect(main.getByText(/Пароль резервной копии должен содержать/)).toBeVisible();
    expect(mockApi.calls('POST', '/api/config/backup/export')).toHaveLength(0);
    const example = 'слово🔑12';
    await password.fill(example);
    await confirm.fill(example);
    const [archive] = await Promise.all([page.waitForEvent('download'), download.click()]);
    expect(archive.suggestedFilename()).toBe('test.csai-backup');
    expect(mockApi.calls('POST', '/api/config/backup/export').map(r => r.body)).toEqual([{ passphrase: example }]);
    await expect(password).toHaveValue('');
    await expect(confirm).toHaveValue('');
    await expect(main).not.toContainText(/[\u3400-\u9fff]/u);
});

test('Сверка каталогов MCP различает изменения и недоступность сервера', async ({ page, mockApi }) => {
    mockApi.respond('GET', '/api/config/operations', { json: { sandbox: { network: 'none' } } });
    const path = '/api/config/operations/health';
    let checks = 0;
    mockApi.respond('GET', path, () => ({ json: {
        backup_posture: { encrypted_export_required: true, secret_key_excluded: true, external_secret_key: true },
        sandbox: { available: true },
        external_mcp_trust: ++checks === 1
            ? { trusted: 1, drifted: 1, unreviewed: 2, drifted_servers: ['notes'], unavailable_servers: ['calendar'] }
            : { trusted: 5, drifted: 0, unreviewed: 0, drifted_servers: [], unavailable_servers: [] }
    } }));
    const settings = await visit(page, 'settings?section=operations');
    const check = settings.getByRole('button', { name: 'Проверить настройки и ограничения' });
    await expect(check).toBeVisible();
    expect(checks).toBe(0);
    await check.click();
    await expect(settings).toContainText('Совпадают с эталоном — 1 · Изменены — 1 · Без эталона — 2');
    await expect(settings).toContainText('параметры на серверах notes');
    await expect(settings).toContainText('Не удалось проверить каталоги MCP на серверах calendar');
    await expect(settings).toContainText('Файл secret.key исключён из копии');
    await expect(settings).not.toContainText(/[\u3400-\u9fff]|\{\{/u);
    await check.click();
    await expect(settings).toContainText('Совпадают с эталоном — 5');
    await expect(settings).not.toContainText('на серверах notes');
    await expect(settings).not.toContainText('на серверах calendar');
    expect(mockApi.writes()).toEqual([]);
});
