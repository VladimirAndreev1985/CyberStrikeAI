import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator, interpolate, localized, setActiveLocale, translate } from '../src/lib/i18n-core.js';
import { roleDisplayName, roleDisplayDescription } from '../src/lib/built-in-roles.js';
import { loginErrorMessage } from '../src/lib/login-labels.js';
import { modelProbeError, operationError, restoreInstructions } from '../src/lib/operation-messages.js';
import { makeLineage, readLineage } from '../src/pages/graph/lineage.js';
import { lineageLabel } from '../src/pages/graph/lineage-labels.js';
import { getInfoProviders } from '../src/pages/info-collect/components/providers.js';
import { relativeTime } from '../src/lib/format.js';

const dictionaries = Object.fromEntries(['ru-RU', 'en-US', 'zh-CN'].map(lang => [lang, JSON.parse(readFileSync(new URL(`../../static/i18n/${lang}.json`, import.meta.url), 'utf8'))]));
function flat(value, prefix = '') { return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => typeof item === 'object' && item !== null ? Object.entries(flat(item, `${prefix}${key}.`)) : [[prefix + key, item]])); }
const vars = value => [...value.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(match => match[1]).sort();
const resources = lang => ({ current: dictionaries[lang], english: dictionaries['en-US'], fallback: dictionaries['zh-CN'] });
const ru = createTranslator(resources('ru-RU'), 'ru-RU');

test('Russian covers every Chinese catalog entry with the same interpolation variables', () => {
    const source = flat(dictionaries['zh-CN']);
    const target = flat(dictionaries['ru-RU']);
    for (const [key, value] of Object.entries(source)) {
        assert.equal(typeof target[key], 'string', key);
        assert.deepEqual(vars(target[key]), vars(value), key);
        if (key !== 'lang.zhCN') assert.doesNotMatch(target[key], /[\u3400-\u9fff]/u, key);
    }
});

test('Russian fallback prefers English and preserves zero, false, empty and unknown variables', () => {
    const data = { current: { empty: '' }, english: { fallback: 'English' }, fallback: { fallback: '中文', only: '中文' } };
    const t = createTranslator(data, 'ru-RU');
    assert.equal(t('fallback'), 'English');
    assert.equal(t('empty'), '');
    assert.equal(t('missing', null, 'Explicit'), 'Explicit');
    assert.equal(createTranslator(data, 'zh-CN')('fallback'), '中文');
    assert.equal(interpolate('{{zero}}/{{flag}}/{{empty}}/{{missing}}', { zero: 0, flag: false, empty: '' }), '0/false//{{missing}}');
});

test('display metadata is stable within a locale and refreshes on language changes', () => {
    const options = localized(t => [{ value: 'active', label: t('common.save') }]);
    setActiveLocale('zh-CN', resources('zh-CN'));
    const first = options();
    assert.equal(first, options());
    assert.equal(first, options(translate));
    setActiveLocale('ru-RU', resources('ru-RU'));
    assert.notEqual(first, options());
    assert.equal(options()[0].label, 'Сохранить');
    assert.equal(options(translate)[0].label, 'Сохранить');
    assert.equal(options(), options(translate));
    assert.equal(options()[0].value, 'active');
    assert.equal(relativeTime(new Date()), ru('common.justNow'));
});

test('displaying built-in roles does not translate identifiers, custom descriptions or unknown errors', () => {
    const role = { name: 'Web应用扫描', description: 'Web应用漏洞扫描专家，全面的Web安全检测', user_prompt: '原始指令' };
    const original = JSON.stringify(role);
    assert.equal(roleDisplayName(role.name, ru), 'Сканирование веб-приложений');
    assert.doesNotMatch(roleDisplayDescription(role, ru), /[\u3400-\u9fff]/u);
    assert.equal(JSON.stringify(role), original);
    assert.equal(roleDisplayDescription({ ...role, description: '自定义说明' }, ru), '自定义说明');
    assert.equal(roleDisplayName('自定义角色', ru), '自定义角色');
    assert.equal(loginErrorMessage('密码错误', ru), 'Неверное имя пользователя или пароль');
    assert.equal(loginErrorMessage('custom server error', ru), 'custom server error');
});

test('changing display language preserves executable search examples and graph data', () => {
    const zh = createTranslator(resources('zh-CN'), 'zh-CN');
    const original = getInfoProviders(zh);
    const translated = getInfoProviders(ru);
    for (const key of Object.keys(original)) {
        assert.equal(translated[key].defaultFields, original[key].defaultFields);
        assert.equal(translated[key].maxSize, original[key].maxSize);
        assert.deepEqual(translated[key].queryPresets.map(row => row[1]), original[key].queryPresets.map(row => row[1]));
        assert.deepEqual(translated[key].fieldPresets.map(row => row[1]), original[key].fieldPresets.map(row => row[1]));
    }
    const graph = makeLineage([{ id: 'a', kind: 'target' }, { id: 'b', kind: 'finding', state: 'confirmed' }], [{ source: 'a', target: 'b', relation: 'produces' }]);
    const snapshot = JSON.stringify(readLineage(graph, 'b', true, true));
    assert.equal(graph.byId.get('b').group, '已确认');
    assert.equal(graph.byId.get('b').status, '已确认');
    assert.notEqual(lineageLabel(graph.byId.get('b').status, ru), '已确认');
    assert.equal(JSON.stringify(readLineage(graph, 'b', true, true)), snapshot);
});


test('every literal interface key has a Russian entry, including keys missing from all old dictionaries', () => {
    const target = flat(dictionaries['ru-RU']);
    const sourceRoot = new URL('../src/', import.meta.url);
    function files(directory) {
        return readdirSync(directory, { withFileTypes: true }).flatMap(item => {
            const url = new URL(item.name + (item.isDirectory() ? '/' : ''), directory);
            return item.isDirectory() ? files(url) : /\.(js|jsx)$/.test(item.name) ? [url] : [];
        });
    }
    for (const file of files(sourceRoot)) {
        const source = readFileSync(file, 'utf8');
        for (const match of source.matchAll(/\b(?:t|translate)(?:\?\.)?\(\s*(['"])([\w.-]+)\1\s*(?=[,)])/g)) {
            // This is an instruction sent to the model, not interface copy.
            if (match[2] === 'chat.filePrompt') continue;
            assert.equal(typeof target[match[2]], 'string', `${file.pathname}: ${match[2]}`);
        }
    }
});

test('Сообщения сервера переводятся при показе без подмены данных провайдера и команд', () => {
    setActiveLocale('ru-RU', resources('ru-RU'));
    assert.equal(operationError('备份校验失败: 备份包含重复条目'), 'Ошибка проверки резервной копии. В резервной копии обнаружены повторяющиеся записи.');
    assert.equal(operationError('脚本路径缺失'), 'Не указан путь к скрипту.');
    assert.equal(operationError('请配置 tavily 搜索 API Key'), 'Укажите ключ поискового API сервиса tavily.');
    assert.equal(operationError('搜索词须为 1–128 个字符'), 'Введите от 1 до 128 символов для поиска.');
    const raw = '外部消息 {{model}} — HTTP 429';
    assert.equal(operationError(raw), raw);
    assert.equal(restoreInstructions(raw, ru), raw);
    assert.equal(modelProbeError('Model "test": ' + raw, ru), 'Модель "test" — ' + raw);
    assert.equal(modelProbeError('Model "test": The provider returned an error without a message.', ru), 'Модель "test" — Провайдер вернул ошибку без пояснения.');
    setActiveLocale('zh-CN', resources('zh-CN'));
    assert.equal(operationError('脚本路径缺失'), '脚本路径缺失');
    setActiveLocale('ru-RU', resources('ru-RU'));
});

test('Проверка резервной копии на русском сохраняет команду и объясняет отказ из-за ключа', () => {
    setActiveLocale('ru-RU', resources('ru-RU'));
    const command = "./cyberstrike-ai -config 'путь/файл' -restore-backup 'a b.tar.gz'";
    const legacy = '停止 CSAI 后，在部署目录执行 ' + command + '；完成后正常启动。恢复不会自动开始任务。';
    assert.equal(restoreInstructions(legacy, ru), ru('backup.restoreInstructions', { command }));
    assert.equal(operationError('备份校验失败: 备份不允许包含明文 secret.key'), 'Ошибка проверки резервной копии. Копия не должна содержать незашифрованный файл secret.key.');
    assert.equal(operationError('备份校验失败: 备份口令错误或归档已损坏'), 'Ошибка проверки резервной копии. Неверный пароль или архив повреждён.');
    assert.match(ru('backup.warning'), /data\/secret\.key/);
    assert.match(ru('backup.archiveFormats'), /\.csai-backup/);
    assert.match(ru('backup.desc'), /AES-256-GCM/);
    assert.equal(operationError('备份加密口令至少需要 8 个非空字符'), 'Пароль резервной копии должен содержать не менее 8 символов.');
});
