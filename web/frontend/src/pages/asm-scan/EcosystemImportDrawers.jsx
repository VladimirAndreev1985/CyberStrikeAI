import { localized } from '../../lib/i18n-core.js';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banner, Button, Checkbox, Input, Select, Space, Switch, Tag, Typography } from '@douyinfe/semi-ui';
import { IconExternalOpen } from '@douyinfe/semi-icons';
import { useT } from '../../lib/i18n';
import { activeProjectOptions } from '../../lib/project-options';
import { Drawer, KeyValueList, toastError, toastSuccess } from '../../components/ui';
import { asmApi, providerMeta } from './api';

const { Text } = Typography;

const getAssetTypeOptions = localized(t => ([
    { value: 'site', label: t("ui.asmScan.websitesWebAssetsSite", null, "站点 / Web 资产 (site)") },
    { value: 'service', label: t("ui.asmScan.portServicesService", null, "端口服务 (service)") },
    { value: 'ip', label: t("ui.asmScan.ipHostsAndPortDetailsIp", null, "IP 主机与端口详情 (ip)") },
    { value: 'domain', label: t("ui.asmScan.subdomainRecordsDomain", null, "子域名记录 (domain)") }
]));

const getVulnTypeOptions = localized(t => ([
    { value: 'vulnerability', label: t("ui.asmScan.vulnerabilityFindingsVulnerability", null, "漏洞发现 (vulnerability)") },
    { value: 'nuclei_result', label: t("ui.asmScan.nucleiPocMatchesNucleiResult", null, "Nuclei POC 命中 (nuclei_result)") },
    { value: 'takeover', label: t("ui.asmScan.subdomainTakeoverRisksTakeover", null, "子域名接管风险 (takeover)") },
    { value: 'fileleak', label: t("ui.asmScan.sensitiveFileExposureFileleak", null, "敏感文件泄露 (fileleak)") },
    { value: 'sensitive', label: t("ui.asmScan.sensitiveInformationExposureSensitive", null, "敏感信息暴露 (sensitive)") }
]));

const getSeverityOptions = localized(t => ([
    { value: 'info', label: t("ui.asmScan.allSeveritiesIncludingInformational", null, "全部等级（含信息提示 Info）") },
    { value: 'low', label: t("ui.asmScan.lowAndAboveLow", null, "低危及以上 (Low+)") },
    { value: 'medium', label: t("ui.asmScan.mediumAndAboveMedium", null, "中危及以上 (Medium+)") },
    { value: 'high', label: t("ui.asmScan.highAndAboveHigh", null, "高危及以上 (High+)") },
    { value: 'critical', label: t("ui.asmScan.criticalOnly", null, "仅严重 (Critical)") }
]));

export function ImportAssetsDrawer({ visible, task, projects, itemKeys = [], onCancel, onSuccess }) {
    const t = useT();
    const navigate = useNavigate();
    const [projectId, setProjectId] = useState('');
    const [createCollection, setCreateCollection] = useState(true);
    const [collectionName, setCollectionName] = useState('');
    const [assetTypes, setAssetTypes] = useState(['site', 'service', 'ip', 'domain']);
    const [submitting, setSubmitting] = useState(false);
    const [lastResult, setLastResult] = useState(null);

    useEffect(() => {
        if (!visible || !task) return;
        setLastResult(null);
        setProjectId(task.project_id || '');
        const providerLabel = providerMeta(task.provider).label;
        const title = task.name || task.target || task.id;
        setCollectionName(`ASM · ${providerLabel} · ${title}`);
    }, [visible, task]);

    const projectOptions = activeProjectOptions(projects, t);

    const handleSubmit = async () => {
        if (!task?.id) return;
        setSubmitting(true);
        try {
            const payload = await asmApi.importTaskAssets(task.id, {
                project_id: projectId,
                create_collection: Boolean(projectId && createCollection),
                collection_name: projectId && createCollection ? collectionName.trim() : '',
                asset_types: assetTypes,
                item_keys: itemKeys
            });
            setLastResult(payload);
            toastSuccess(t("ui.asmScan.importCompleteCreatedUpdated", { v0: (payload.created || 0), v1: (payload.updated || 0) }, "导入完成：新增 {{v0}} 条，更新 {{v1}} 条"));
            onSuccess?.(payload);
        } catch (err) {
            toastError(err, t("ui.asmScan.failedToImportIntoAssetLibrary", null, "导入统一资产库失败"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Drawer
            title={t("ui.asmScan.importIntoAssetLibrary", null, "导入统一资产库")}
            visible={visible}
            onCancel={onCancel}
            width={560}
            confirmLoading={submitting}
            onOk={handleSubmit}
            okText={t("ui.asmScan.startAssetImport", null, "开始导入资产库")}
        >
            {task && (
                <div className="asm-form-stack">
                    <Banner
                        type="info"
                        bordered
                        closeIcon={null}
                        description={t("ui.asmScan.mergeLocallyStoredAsmWebsitesIpsSubdomains", null, "将 ASM 任务已本地化的站点、IP、子域名与端口服务自动按 目标+端口+协议 去重合并至平台统一「资产库」，可直接用于后续批量扫描与深度测评。")}
                    />
                    <KeyValueList
                        columns={1}
                        items={[
                            { label: t("ui.asmScan.sourceTask", null, "来源任务"), value: `${task.name || t("tasks.unnamedTask", null, "未命名任务")} (${task.id})` },
                            { label: t("ui.asmScan.asmPlatform", null, "ASM 平台"), value: `${providerMeta(task.provider).label} · ${task.resource_name || ''}` },
                            { label: t("ui.asmScan.scanTarget", null, "扫描目标"), value: task.target || '—' },
                            itemKeys.length > 0 ? { label: t("ui.asmScan.selectedScope", null, "勾选范围"), value: t("ui.asmScan.importOnlyTheSelectedRecords", { v0: (itemKeys.length) }, "仅导入当前勾选的 {{v0}} 条记录") } : null
                        ]}
                    />

                    <div className="asm-form-field">
                        <Text strong>{t("ui.asmScan.projectOptional", null, "归属项目（可选）")}</Text>
                        <Select
                            placeholder={t("ui.asmScan.noProjectGlobalPersonalAssetLibrary", null, "不绑定项目（写入全局/个人资产库）")}
                            optionList={projectOptions}
                            value={projectId}
                            onChange={val => setProjectId(val || '')}
                            showClear
                            filter
                            style={{ width: '100%' }}
                        />
                    </div>

                    {projectId && (
                        <div className="asm-subcard">
                            <div className="asm-switch-item">
                                <Text strong>{t("ui.asmScan.alsoCreateAProjectAssetCollectionFor", null, "同时创建项目资产集合（供深度测评直接选用）")}</Text>
                                <Switch checked={createCollection} onChange={setCreateCollection} />
                            </div>
                            {createCollection && (
                                <Input
                                    value={collectionName}
                                    onChange={setCollectionName}
                                    placeholder={t("ui.asmScan.enterAssetCollectionName", null, "输入资产集合名称")}
                                />
                            )}
                        </div>
                    )}

                    <div className="asm-form-field">
                        <Text strong>{t("ui.asmScan.dataTypesToImport", null, "导入数据类型")}</Text>
                        <Checkbox.Group
                            value={assetTypes}
                            onChange={vals => setAssetTypes(vals)}
                            options={getAssetTypeOptions(t)}
                            direction="vertical"
                        />
                    </div>

                    {lastResult && (
                        <div className="asm-subcard">
                            <Space wrap>
                                <Tag color="green">{t("ui.asmScan.created", null, "新增 ")}{lastResult.created || 0}</Tag>
                                <Tag color="blue">{t("ui.asmScan.updated", null, "更新 ")}{lastResult.updated || 0}</Tag>
                                <Tag color="grey">{t("ui.asmScan.skipped", null, "跳过 ")}{lastResult.skipped || 0}</Tag>
                                {lastResult.collection?.name && <Tag color="purple">{t("ui.asmScan.collection", null, "集合：")}{lastResult.collection.name}</Tag>}
                            </Space>
                            <Space>
                                <Button
                                    size="small"
                                    icon={<IconExternalOpen />}
                                    onClick={() => navigate(projectId ? `/asset-library?project_id=${encodeURIComponent(projectId)}` : '/asset-library')}
                                >{t("ui.asmScan.openAssetLibrary", null, "前往资产库查看")}</Button>
                                {projectId && (
                                    <Button
                                        size="small"
                                        type="tertiary"
                                        icon={<IconExternalOpen />}
                                        onClick={() => navigate(`/deep-assessments?project_id=${encodeURIComponent(projectId)}`)}
                                    >{t("ui.asmScan.openDeepAssessments", null, "前往深度测评")}</Button>
                                )}
                            </Space>
                        </div>
                    )}
                </div>
            )}
        </Drawer>
    );
}

export function ImportVulnerabilitiesDrawer({ visible, task, projects, itemKeys = [], onCancel, onSuccess }) {
    const t = useT();
    const navigate = useNavigate();
    const [projectId, setProjectId] = useState('');
    const [minSeverity, setMinSeverity] = useState('low');
    const [includeExposures, setIncludeExposures] = useState(false);
    const [resultTypes, setResultTypes] = useState(['vulnerability', 'nuclei_result', 'takeover']);
    const [submitting, setSubmitting] = useState(false);
    const [lastResult, setLastResult] = useState(null);

    useEffect(() => {
        if (!visible) return;
        setLastResult(null);
        setProjectId(task?.project_id || '');
    }, [visible, task]);

    const toggleExposures = checked => {
        setIncludeExposures(checked);
        setResultTypes(prev => {
            const set = new Set(prev);
            if (checked) {
                set.add('fileleak');
                set.add('sensitive');
            } else {
                set.delete('fileleak');
                set.delete('sensitive');
            }
            return [...set];
        });
    };

    const projectOptions = activeProjectOptions(projects, t);

    const handleSubmit = async () => {
        if (!task?.id) return;
        setSubmitting(true);
        try {
            const payload = await asmApi.importTaskVulnerabilities(task.id, {
                project_id: projectId,
                min_severity: minSeverity,
                include_exposures: includeExposures,
                result_types: resultTypes,
                item_keys: itemKeys
            });
            setLastResult(payload);
            toastSuccess(t("ui.asmScan.vulnerabilityImportCompleteCreatedDuplicatesSkipped", { v0: (payload.created || 0), v1: (payload.skipped_duplicate || 0) }, "漏洞导入完成：新建 {{v0}} 条，去重跳过 {{v1}} 条"));
            onSuccess?.(payload);
        } catch (err) {
            toastError(err, t("ui.asmScan.failedToImportVulnerabilities", null, "导入漏洞管理失败"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Drawer
            title={t("ui.asmScan.importVulnerabilitiesWithRetestingAndDeepAssessments", null, "导入漏洞管理（支持复测与深度测评）")}
            visible={visible}
            onCancel={onCancel}
            width={560}
            confirmLoading={submitting}
            onOk={handleSubmit}
            okText={t("ui.asmScan.startVulnerabilityImport", null, "开始导入漏洞管理")}
        >
            {task && (
                <div className="asm-form-stack">
                    <Banner
                        type="info"
                        bordered
                        closeIcon={null}
                        description={t("ui.asmScan.importAsmVulnerabilitiesNucleiMatchesAndSubdomain", null, "将 ASM 检出的漏洞、Nuclei 命中与子域接管风险按漏洞指纹去重导入「漏洞管理」，导入后可直接发起 Agent 一键复测或纳入项目安全复盘。")}
                    />
                    <KeyValueList
                        columns={1}
                        items={[
                            { label: t("ui.asmScan.sourceTask", null, "来源任务"), value: `${task.name || t("tasks.unnamedTask", null, "未命名任务")} (${task.id})` },
                            { label: t("ui.asmScan.asmPlatform", null, "ASM 平台"), value: `${providerMeta(task.provider).label} · ${task.resource_name || ''}` },
                            itemKeys.length > 0 ? { label: t("ui.asmScan.selectedScope", null, "勾选范围"), value: t("ui.asmScan.importOnlyTheSelectedRecords", { v0: (itemKeys.length) }, "仅导入当前勾选的 {{v0}} 条记录") } : null
                        ]}
                    />

                    <div className="asm-form-field">
                        <Text strong>{t("ui.asmScan.projectOptional", null, "归属项目（可选）")}</Text>
                        <Select
                            placeholder={t("ui.asmScan.noLinkedProject", null, "不绑定项目")}
                            optionList={projectOptions}
                            value={projectId}
                            onChange={val => setProjectId(val || '')}
                            showClear
                            filter
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div className="asm-form-field">
                        <Text strong>{t("ui.asmScan.minimumSeverity", null, "最低严重等级筛选")}</Text>
                        <Select
                            optionList={getSeverityOptions(t)}
                            value={minSeverity}
                            onChange={val => setMinSeverity(val || 'info')}
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div className="asm-switch-item">
                        <Text strong>{t("ui.asmScan.includeFileAndInformationExposureFileleakSensitive", null, "同时包含敏感文件泄露与敏感信息暴露 (fileleak / sensitive)")}</Text>
                        <Switch checked={includeExposures} onChange={toggleExposures} />
                    </div>

                    <div className="asm-form-field">
                        <Text strong>{t("ui.asmScan.riskResultCategories", null, "风险结果来源类别")}</Text>
                        <Checkbox.Group
                            value={resultTypes}
                            onChange={vals => setResultTypes(vals)}
                            options={getVulnTypeOptions(t)}
                            direction="vertical"
                        />
                    </div>

                    {lastResult && (
                        <div className="asm-subcard">
                            <Space wrap>
                                <Tag color="red">{t("ui.asmScan.vulnerabilitiesCreated", null, "新建漏洞 ")}{lastResult.created || 0}</Tag>
                                <Tag color="grey">{t("ui.asmScan.duplicatesSkipped", null, "重复跳过 ")}{lastResult.skipped_duplicate || 0}</Tag>
                                <Tag color="amber">{t("ui.asmScan.filteredBySeverity", null, "低等级过滤 ")}{lastResult.skipped_severity || 0}</Tag>
                            </Space>
                            <Space>
                                <Button
                                    size="small"
                                    icon={<IconExternalOpen />}
                                    onClick={() => navigate(projectId ? `/vulnerabilities?project_id=${encodeURIComponent(projectId)}` : '/vulnerabilities')}
                                >{t("ui.asmScan.openVulnerabilitiesForRetesting", null, "前往漏洞管理复测")}</Button>
                            </Space>
                        </div>
                    )}
                </div>
            )}
        </Drawer>
    );
}
