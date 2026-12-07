// Localize known authentication messages for display; preserve unknown server details.
const ERROR_KEYS = {
    '密码错误': 'login.invalidCredentials',
    '用户名不能为空，且不能超过 64 个字符': 'login.invalidUsername',
    '密码不能为空': 'login.emptyPassword'
};

export function loginErrorMessage(message, t) {
    return ERROR_KEYS[message] ? t(ERROR_KEYS[message], null, message) : message;
}
