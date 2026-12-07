import { useT } from '../../lib/i18n';
import { localized } from '../../lib/i18n-core.js';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@douyinfe/semi-ui';
import DagCanvas from '../graph/DagCanvas';
import { makeLineage } from '../graph/lineage';

const getTypes = localized(t => ({domain:t("assets.domain", null, "域名"), subdomain:t("ui.deepAssessments.subdomain", null, "子域名"), ip:t("c2.sessions.ip", null, "IP 地址"), service:t("assets.service", null, "服务"), application:t("chat.hitlApply", null, "应用"), endpoint:t("ui.deepAssessments.endpoint", null, "端点")}));
const kindLabel = kind => getTypes()[kind] || kind;
const serviceTitle = a => [a.host || a.domain || a.ip || a.id, a.port].filter(Boolean).join(':');

export default function AssetDag({graph, onAsset}) {
    const t = useT();
    const [selectedId,setSelected] = useState('');
    const [focusId,setFocus] = useState('');
    const memory = useRef(new Map());
    const data = useMemo(() => {
        const assets = graph.assets || [];
        const raw = graph.nodes?.length ? graph.nodes : assets.map(a => ({
            id:'asset:'+a.id, title:a.host || a.domain || a.ip || a.id, kind:'service', asset_ids:[a.id]
        }));
        const model = makeLineage(raw,graph.edges || []);
        const byAsset = new Map(assets.map(a => [a.id,a]));
        for (const node of raw) {
            if (node.kind !== 'service') continue;
            const asset = byAsset.get(node.asset_ids?.[0]);
            if (asset) model.byId.get(node.id).status = [asset.protocol?.toUpperCase(), asset.port].filter(Boolean).join(' · ');
        }
        return {model, raw:new Map(raw.map(n => [n.id,n])), assets:byAsset};
    }, [graph]);
    const focus = data.model.byId.has(focusId) ? focusId : '';
    const view = useMemo(() => {
        if (!focus) return {nodes:[...data.model.byId.values()],links:data.model.links};
        const links = data.model.links.filter(e => e.source === focus || e.target === focus);
        const ids = new Set([focus,...links.flatMap(e => [e.source,e.target])]);
        return {nodes:[...ids].map(id => data.model.byId.get(id)),links};
    }, [data,focus]);
    const selected = data.raw.get(selectedId);
    const relatedAssets = (selected?.asset_ids || []).map(id => data.assets.get(id)).filter(Boolean);
    if (!view.nodes.length) return <p className="assessment-hint">{t("ui.deepAssessments.noLinkedAssetNodesOnThisPage", null, "本页暂无已关联的资产节点。")}</p>;
    return <div className="lineage-reader">
        {focus && <div className="lineage-heading"><strong>{t("ui.deepAssessments.nodeFocus", null, "节点聚焦 · ")}{data.model.byId.get(focus).title}</strong>
            <Button size="small" onClick={() => {setFocus(''); setSelected('');}}>{t("ui.deepAssessments.returnToPageGraph", null, "返回本页全图")}</Button></div>}
        <DagCanvas key={focus} viewKey={focus} memory={memory} groupDetails={!focus} nodes={view.nodes} links={view.links}
            selectedId={selectedId} anchor={focus} onSelect={setSelected} onFocus={setFocus} kindLabel={kindLabel} label={t("ui.deepAssessments.assetRelationshipCanvas", null, "资产关系画布")} />
        <div className="lineage-foot"><span>{t("ui.deepAssessments.thisPage", null, "本页 ")}{view.nodes.length}{t("ui.deepAssessments.nodes", null, " 个节点 · ")}{view.links.length}{t("ui.deepAssessments.relationships", null, " 条关系")}</span>
            {selected ? <div className="lineage-filters">
                {selectedId !== focus && <Button size="small" onClick={() => setFocus(selectedId)}>{t("ui.deepAssessments.focusOnThisNode", null, "聚焦此节点")}</Button>}
                {relatedAssets.map(a => <Button key={a.id} size="small" onClick={() => onAsset(a)}>{t("ui.deepAssessments.assetDetails", null, "资产详情 · ")}{serviceTitle(a)}</Button>)}
            </div> : <span>{t("ui.deepAssessments.clickToViewLinkedAssetsDoubleClick", null, "单击查看关联资产 · 双击聚焦")}</span>}
        </div>
    </div>;
}
