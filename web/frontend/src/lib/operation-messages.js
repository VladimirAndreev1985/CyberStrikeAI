import { serverMessage, translate } from './i18n-core.js';

// Переводим только известные сообщения сервера при выводе в интерфейсе.
// Данные запросов, содержимое файлов и ответы внешних сервисов сохраняем как есть.
const details = [
    ['生成备份失败: ', 'serverDetails.create'],
    ['备份校验失败: ', 'serverDetails.check'],
    ['创建沙箱失败（请检查 Docker、镜像和网络配置）: ', 'serverDetails.container']
];

export function operationError(message) {
    if (typeof message !== 'string') return message;
    for (const [prefix, key] of details) {
        if (message.startsWith(prefix)) {
            return translate(key, { detail: serverMessage(message.slice(prefix.length)) }, message);
        }
    }
    const min = /^备份加密口令至少需要 (\d+) 个非空字符$/u.exec(message);
    if (min) return translate('serverDetails.passwordMin', { min: min[1] }, message);
    const key = /^请配置 (\S+) 搜索 API Key$/u.exec(message);
    if (key) return translate('serverDetails.key', { provider: key[1] }, message);
    const length = /^搜索词须为 1–(\d+) 个字符$/u.exec(message);
    if (length) return translate('serverDetails.length', { limit: length[1] }, message);
    const status = /^(\S+) 搜索返回 HTTP (\d{3})，请检查密钥、额度或网络限制$/u.exec(message);
    if (status) return translate('serverDetails.status', { provider: status[1], status: status[2] }, message);
    const page = /^网页返回 HTTP (\d{3})(?:（证据 ([^）]+)）)?$/u.exec(message);
    if (page) return translate(page[2] ? 'serverDetails.pageEvidence' : 'serverDetails.page', { status: page[1], id: page[2] }, message);
    return serverMessage(message);
}

export function restoreInstructions(message, t) {
    if (typeof message !== 'string') return message;
    // Путь и кавычки уже подготовлены сервером. Вставляем команду целиком, без разбора аргументов.
    const prefix = '停止 CSAI 后，在部署目录执行 ';
    const suffix = '；完成后正常启动。恢复不会自动开始任务。';
    const encrypted = '（命令会安全提示输入备份口令，也可通过环境变量 CSAI_BACKUP_PASSPHRASE 提供）；请确保原 data/secret.key 或 CSAI_SECRET_KEY 已就位';
    if (!message.startsWith(prefix) || !message.endsWith(suffix)) return message;
    const body = message.slice(prefix.length, -suffix.length);
    const protectedCopy = body.endsWith(encrypted);
    const command = protectedCopy ? body.slice(0, -encrypted.length) : body;
    if (!command.startsWith('./cyberstrike-ai -config ') || !command.includes(' -restore-backup ')) return message;
    return t(protectedCopy ? 'backup.restoreEncrypted' : 'backup.restoreInstructions', { command }, message);
}

export function modelProbeError(message, t) {
    if (typeof message !== 'string') return message;
    const match = /^Model ("(?:[^"\\]|\\.)*"): ([\s\S]+)$/u.exec(message);
    if (!match) return message;
    const detail = match[2] === 'The provider returned an error without a message.'
        ? t('serverDetails.noDetail', null, match[2])
        : match[2];
    return t('serverDetails.model', { model: match[1], detail }, message);
}
