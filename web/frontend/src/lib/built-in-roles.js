import { translate } from './i18n-core.js';

// Do not use display names in API payloads, role files or agent prompts.
const BUILT_IN_ROLES = {
    "信息收集": {
        "key": "recon",
        "description": "资产发现与信息搜集专家"
    },
    "渗透测试": {
        "key": "pentest",
        "description": "专业渗透测试专家，全面深入的漏洞检测"
    },
    "Web框架测试": {
        "key": "webFramework",
        "description": "Web框架安全测试专家，专注于Web应用框架漏洞检测"
    },
    "API安全测试": {
        "key": "api",
        "description": "API安全测试专家，专注于API接口安全检测"
    },
    "Web应用扫描": {
        "key": "webScan",
        "description": "Web应用漏洞扫描专家，全面的Web安全检测"
    },
    "二进制分析": {
        "key": "binary",
        "description": "二进制分析与利用专家，擅长逆向工程和密码破解"
    },
    "后渗透测试": {
        "key": "postExploitation",
        "description": "后渗透测试专家，权限维持与横向移动"
    },
    "数字取证": {
        "key": "forensics",
        "description": "数字取证与隐写分析专家，文件与内存取证"
    },
    "综合漏洞扫描": {
        "key": "vulnerabilityScan",
        "description": "综合漏洞扫描专家，多类型漏洞检测"
    },
    "默认": {
        "key": "default",
        "description": "默认角色，不额外携带用户提示词，使用默认MCP"
    },
    "云安全审计": {
        "key": "cloud",
        "description": "云安全审计专家，多云环境安全检测"
    },
    "CTF": {
        "key": "ctf",
        "description": "CTF竞赛专家，擅长解题和漏洞利用"
    },
    "容器安全": {
        "key": "containers",
        "description": "容器与Kubernetes安全专家，容器环境安全检测"
    }
};

export function roleDisplayName(name, t = translate) {
    const role = BUILT_IN_ROLES[name];
    return role ? t(`builtinRoles.${role.key}.name`, null, name) : (name || '');
}

export function roleDisplayDescription(role, t = translate) {
    const original = role?.description || '';
    const builtin = BUILT_IN_ROLES[role?.name];
    // Custom descriptions are user content. Never replace them with a stock translation.
    return builtin && original === builtin.description
        ? t(`builtinRoles.${builtin.key}.description`, null, original)
        : original;
}
