    // =========================================================================
    // [ICTime-Mod] In-Game Rare Transmutation Chain Planner Panel
    // Mounted as a sub-tab inside ICTime's "时间计算 / Time Calc" tab.
    // Automatically reads live inventory & Alchemy loadout from ICTime state!
    // =========================================================================
    const FLATTENED_CATALYST_OPTIONS = [
        { hrid: "", shortZh: "无", shortEn: "None", labelZh: "无催化剂", labelEn: "None", color: "#8b949e", bg: "rgba(255,255,255,0.06)", border: "rgba(255,255,255,0.14)" },
        { hrid: "/items/catalyst_of_transmutation", shortZh: "转化 +15%", shortEn: "Trans +15%", labelZh: "转化催化剂", labelEn: "Catalyst of Transmutation", color: "#79b8ff", bg: "rgba(88,166,255,0.14)", border: "rgba(88,166,255,0.4)" },
        { hrid: "/items/prime_catalyst", shortZh: "至高 +25%", shortEn: "Prime +25%", labelZh: "至高催化剂", labelEn: "Prime Catalyst", color: "#d2a8ff", bg: "rgba(188,140,255,0.16)", border: "rgba(188,140,255,0.45)" },
    ];

    const rareChainUiState = {
        activeSubTab: "timecalc", // "timecalc" | "combateph" | "rarechain" | "settings"
        chainId: "sunstone",
        mode: "forward", // "forward" | "reverse"
        forwardInspectCat: "/items/catalyst_of_transmutation",
        forwardInspectTea: null, // null = live tea state; boolean = preview row override
        recycleOverrides: {}, // chainKey -> { itemHrid: boolean }
        customTargetHrid: "/items/gluttonous_energy",
        customSearchQuery: "",
        manualInventoryOverrides: {}, // itemHrid -> count (empty = use live bag)
        reverseQty: 5,
        reverseSortKey: "totalTime", // "totalTime" | "needed" | "actionTime"
        reverseSearchQuery: "",
        reverseOnlyPriced: false,
        reverseExcludeRareDrops: false,
        showRecyclePolicy: false,
        showAllFwdSources: false,
        showAllRevRows: false,
    };

    let _rareChainReverseCache = null;

    function getVisibleRareChainDefs() {
        return RARE_TRANSMUTE_CHAIN_DEFS.filter((d) => !d.hiddenInPanel);
    }

    function getRareChainDef() {
        const visible = getVisibleRareChainDefs();
        return visible.find((d) => d.id === rareChainUiState.chainId) || visible[0];
    }

    function getRareChainTargetOverride(def) {
        if (def.id === "custom") return rareChainUiState.customTargetHrid;
        return null;
    }

    function getRareChainActiveRecycleSet(def, topo) {
        const key = `${def.id}::${topo.targets.join(",")}`;
        const saved = rareChainUiState.recycleOverrides[key] || {};
        const active = new Set();
        for (const hrid of topo.intermediates) {
            const on = hrid in saved ? Boolean(saved[hrid]) : topo.defaultRecycleSet.has(hrid);
            if (on) active.add(hrid);
        }
        return { key, active };
    }

    function getRareChainInventoryMap(sources) {
        const liveMap = getLiveInventoryCountMap();
        const merged = new Map();
        for (const hrid of sources) {
            if (Object.prototype.hasOwnProperty.call(rareChainUiState.manualInventoryOverrides, hrid)) {
                const v = Number(rareChainUiState.manualInventoryOverrides[hrid] || 0);
                if (v > 0) merged.set(hrid, v);
            } else {
                const v = Number(liveMap.get(hrid) || 0);
                if (v > 0) merged.set(hrid, v);
            }
        }
        return { merged, liveMap };
    }

    function fmtRcNum(val, dec = 2) {
        if (!Number.isFinite(val)) return "∞";
        if (Math.abs(val) >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
        if (Math.abs(val) >= 1e4) return Math.round(val).toLocaleString();
        if (Math.abs(val) >= 100) return val.toFixed(1);
        if (Math.abs(val) >= 1) return val.toFixed(dec);
        if (val === 0) return "0";
        return val.toPrecision(3);
    }

    function escapeRcHtml(text) {
        return String(text ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function isIntentionalZeroTimeItem(itemHrid) {
        if (!itemHrid) return false;
        if (itemHrid === "/items/coin") return true;
        if (typeof ZERO_TIME_COMBAT_ESSENCE_HRIDS !== "undefined" && ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) return true;
        if (typeof LABYRINTH_ESSENCE_HRID !== "undefined" && itemHrid === LABYRINTH_ESSENCE_HRID) return true;
        return false;
    }

    function getBreakdownKindBadge(itemHrid, bd, unitSec) {
        if (bd) {
            switch (bd.kind) {
                case "action": {
                    const hasInputs = Array.isArray(bd.inputs) && bd.inputs.length > 0;
                    return {
                        label: hasInputs ? (isZh ? "制作" : "Craft") : (isZh ? "采集" : "Gather"),
                        color: hasInputs ? "#58a6ff" : "#3fb950",
                    };
                }
                case "alchemy": {
                    if (itemHrid === "/items/philosophers_stone" && typeof getFixedTransmutePlan === "function") {
                        const fp = getFixedTransmutePlan(itemHrid);
                        if (fp?.routeKind === "labyrinth") {
                            return { label: isZh ? "迷宫路线" : "Labyrinth", color: "#58a6ff" };
                        }
                        if (fp?.routeKind === "transmute_fallback") {
                            return { label: isZh ? "转化兜底" : "Transmute Fallback", color: "#f5b74a" };
                        }
                    }
                    if (typeof TEA_LEAF_ITEM_HRIDS !== "undefined" && TEA_LEAF_ITEM_HRIDS.has(itemHrid)) {
                        return { label: isZh ? "转化兜底" : "Transmute Fallback", color: "#f5b74a" };
                    }
                    return {
                        label: bd.alchemyMode === "decompose" ? (isZh ? "分解" : "Decompose") : (isZh ? "转化" : "Transmute"),
                        color: "#bc8cff",
                    };
                }
                case "sunstone":
                case "gem_transmute":
                    return { label: isZh ? "宝石联立转化" : "Gem Joint Solve", color: "#f0b429" };
                case "star_fragment":
                    return { label: isZh ? "镜子转化" : "Mirror Transmute", color: "#f0b429" };
                case "combat_zone_drop":
                    return { label: isZh ? "战斗 EPH" : "Combat EPH", color: "#3fb950" };
                case "dungeon_material":
                case "dungeon":
                    return { label: isZh ? "地牢" : "Dungeon", color: "#d2a8ff" };
                case "combat_material_transmute":
                    return { label: isZh ? "转化倒推" : "Transmute Value", color: "#bc8cff" };
                case "shop_purchase":
                    return { label: isZh ? "商店" : "Shop", color: "#79c0ff" };
                case "labyrinth_source":
                    return { label: isZh ? "迷宫" : "Labyrinth", color: "#58a6ff" };
                case "protection_shard":
                case "artisan_crate":
                case "task_shop":
                case "labyrinth_token":
                case "loot_container":
                    return { label: isZh ? "特殊估值" : "Derived", color: "#a5d6ff" };
                default:
                    return { label: bd.kind, color: "#9aa4bf" };
            }
        }
        if (unitSec === 0 && isIntentionalZeroTimeItem(itemHrid)) {
            return { label: isZh ? "零工时" : "0s", color: "#9aa4bf" };
        }
        if (unitSec == null || !Number.isFinite(unitSec) || (unitSec === 0 && !isIntentionalZeroTimeItem(itemHrid))) {
            return { label: isZh ? "未配置 ∞" : "Unconfigured ∞", color: "#f85149" };
        }
        return { label: isZh ? "直接计价" : "Direct", color: "#9aa4bf" };
    }

    function renderUpstreamCostTreeNode(itemHrid, neededCount, depth = 0, visited = new Set(), isReference = false) {
        const unitSec = calculateItemSeconds(itemHrid);
        const bd = typeof getStructuredTooltipBreakdown === "function" ? getStructuredTooltipBreakdown(itemHrid) : null;
        const badge = getBreakdownKindBadge(itemHrid, bd, unitSec);
        const hasValidUnit = Number.isFinite(unitSec) && (unitSec > 0 || (unitSec === 0 && isIntentionalZeroTimeItem(itemHrid)));
        const subtotalSec = hasValidUnit ? neededCount * unitSec : null;
        const itemName = getSafePanelItemName(itemHrid);
        const isCycle = visited.has(itemHrid);
        const nextVisited = new Set(visited);
        nextVisited.add(itemHrid);

        const bodyItems = [];
        const childNodes = [];
        const maxDepth = 5;

        if (isCycle) {
            bodyItems.push(isZh ? "（已在上方展开，避免循环重复显示）" : "(Already expanded above)");
        } else if (bd) {
            if (bd.kind === "action") {
                const effOut = Math.max(Number(bd.netOutputCount || bd.effectiveOutputCount || 1), 1e-9);
                const actionsNeeded = neededCount / effOut;
                const actTotal = actionsNeeded * Number(bd.actionSeconds || 0);
                const teaTotal = actionsNeeded * Number(bd.teaSecondsTotal || 0);
                const offTotal = actionsNeeded * Number(bd.offsetSecondsTotal || 0);
                bodyItems.push(
                    isZh
                        ? `单次耗时 ${formatAutoDuration(bd.actionSeconds)} · 效率 ${(Number(bd.efficiencyFraction || 0) * 100).toFixed(1)}% · 单次有效产出 ${fmtRcNum(effOut, 3)} · 需 ${fmtRcNum(actionsNeeded, 2)} 次`
                        : `Action ${formatAutoDuration(bd.actionSeconds)} · Eff ${(Number(bd.efficiencyFraction || 0) * 100).toFixed(1)}% · Out ${fmtRcNum(effOut, 3)} · ${fmtRcNum(actionsNeeded, 2)} acts`
                );
                const parts = [`${isZh ? "动作耗时" : "Action"} ${formatAutoDuration(actTotal)}`];
                if (teaTotal > 0) {
                    const teaNames = (bd.teas || []).map((t) => getSafePanelItemName(t.itemHrid)).filter(Boolean).join("/");
                    parts.push(`${isZh ? "茶饮" : "Tea"}${teaNames ? `(${teaNames})` : ""} ${formatAutoDuration(teaTotal)}`);
                }
                if (offTotal > 0) {
                    parts.push(`${isZh ? "副产抵扣" : "Offset"} -${formatAutoDuration(offTotal)}`);
                }
                bodyItems.push(parts.join(" · "));

                if (depth < maxDepth) {
                    const shownInputs = new Set();
                    if (Array.isArray(bd.inputs)) {
                        for (const inp of bd.inputs) {
                            if (!inp?.itemHrid || inp.itemHrid === "/items/coin") continue;
                            shownInputs.add(inp.itemHrid);
                            const childQty = actionsNeeded * Number(inp.count || 0);
                            if (!(childQty > 0)) continue;
                            childNodes.push(renderUpstreamCostTreeNode(inp.itemHrid, childQty, depth + 1, nextVisited, false));
                        }
                    }
                    // Include unpriced/infinite inputs skipped by getPerActionCostBreakdown
                    const rawAction = typeof findActionForItem === "function" ? findActionForItem(itemHrid) : null;
                    if (rawAction) {
                        const rawSummary = typeof getActionSummary === "function" ? getActionSummary(rawAction) : null;
                        const rawInputs = typeof getAdjustedInputs === "function" && rawSummary
                            ? getAdjustedInputs(rawAction, rawSummary)
                            : (rawAction.inputItems || []);
                        for (const inp of rawInputs) {
                            if (!inp?.itemHrid || inp.itemHrid === "/items/coin" || shownInputs.has(inp.itemHrid)) continue;
                            shownInputs.add(inp.itemHrid);
                            const childQty = actionsNeeded * Number(inp.count || 0);
                            if (!(childQty > 0)) continue;
                            childNodes.push(renderUpstreamCostTreeNode(inp.itemHrid, childQty, depth + 1, nextVisited, false));
                        }
                    }
                }
                if (!hasValidUnit) {
                    const reason = state.itemFailureReasonCache?.get(itemHrid) || (isZh ? "含未配置来源的上游材料（按 ∞ 无限时间计）" : "Depends on unconfigured material (∞)");
                    bodyItems.push(`${isZh ? "计价状态" : "Status"}：${reason}`);
                }
            } else if (bd.kind === "alchemy") {
                const expOut = Math.max(Number(bd.effectiveOutputCount || bd.expectedOutputCount || 0), 1e-12);
                const attemptsNeeded = neededCount / expOut;
                const actTotal = attemptsNeeded * Number(bd.actionSeconds || 0);
                const teaTotal = attemptsNeeded * Number(bd.teaSecondsTotal || 0);
                const catTotal = attemptsNeeded * Number(bd.catalyst?.totalSeconds || 0);
                const offTotal = attemptsNeeded * Number(bd.offsetSecondsTotal || 0);
                bodyItems.push(
                    isZh
                        ? `${bd.alchemyMode === "decompose" ? "分解" : "转化"}来源：${getSafePanelItemName(bd.sourceItemHrid || "")} · 成功率 ${(Number(bd.successChance || 0) * 100).toFixed(2)}% · 效率 ${(Number(bd.efficiencyFraction || 0) * 100).toFixed(1)}% · 期望产出 ${fmtRcNum(expOut, 4)}/次 · 需 ${fmtRcNum(attemptsNeeded, 2)} 次`
                        : `${bd.alchemyMode} from ${getSafePanelItemName(bd.sourceItemHrid || "")} · Succ ${(Number(bd.successChance || 0) * 100).toFixed(2)}% · Out ${fmtRcNum(expOut, 4)}/act`
                );
                const parts = [`${isZh ? "炼金动作" : "Act"} ${formatAutoDuration(actTotal)}`];
                if (teaTotal > 0) parts.push(`${isZh ? "茶饮" : "Tea"} ${formatAutoDuration(teaTotal)}`);
                if (bd.catalyst?.itemHrid && catTotal > 0) {
                    parts.push(`${getSafePanelItemName(bd.catalyst.itemHrid)} ${formatAutoDuration(catTotal)}`);
                }
                if (offTotal > 0) parts.push(`${isZh ? "自返还/副产抵扣" : "Return/Side Offset"} -${formatAutoDuration(offTotal)}`);
                bodyItems.push(parts.join(" · "));

                if (depth < maxDepth && bd.sourceItemHrid) {
                    const srcQty = attemptsNeeded * Number(bd.sourceCount || 1);
                    if (srcQty > 0) {
                        childNodes.push(renderUpstreamCostTreeNode(bd.sourceItemHrid, srcQty, depth + 1, nextVisited, false));
                    }
                }
                if (depth < maxDepth - 1 && bd.catalyst?.itemHrid && catTotal > 0) {
                    const catUnit = calculateItemSeconds(bd.catalyst.itemHrid);
                    const catQty = Number.isFinite(catUnit) && catUnit > 0 ? catTotal / catUnit : 0;
                    if (catQty > 0) {
                        childNodes.push(renderUpstreamCostTreeNode(bd.catalyst.itemHrid, catQty, depth + 1, nextVisited, false));
                    }
                }
            } else if (bd.kind === "gem_transmute" || bd.kind === "sunstone") {
                bodyItems.push(
                    isZh
                        ? `9×9 宝石/太阳石/保护之镜/星光碎片联立方程 · 单次转化成功率 ${(Number(bd.success || 0) * 100).toFixed(2)}% · 等效 ${fmtRcNum(bd.sunstoneEquivalent || 1, 4)} 太阳石（太阳石单价 ${formatAutoDuration(bd.sunstoneSeconds || 0)}）`
                        : `Joint Gem/Sunstone/Mirror linear solve · Succ ${(Number(bd.success || 0) * 100).toFixed(2)}% · ${fmtRcNum(bd.sunstoneEquivalent || 1, 4)} Sunstone eq`
                );
                if (Array.isArray(bd.rewards) && bd.rewards.length > 0) {
                    const rText = bd.rewards
                        .slice(0, 4)
                        .map((rw) => `${getSafePanelItemName(rw.itemHrid)}×${fmtRcNum(rw.count, 4)}(${formatAutoDuration(rw.totalSeconds)})`)
                        .join(" · ");
                    bodyItems.push(`${isZh ? "单次期望回报" : "Rewards/batch"}：${rText}`);
                }
                if (depth < maxDepth && !nextVisited.has("/items/philosophers_stone")) {
                    childNodes.push(renderUpstreamCostTreeNode("/items/philosophers_stone", 1, depth + 1, nextVisited, true));
                }
            } else if (bd.kind === "star_fragment") {
                bodyItems.push(
                    isZh
                        ? `保护之镜转化 · 成功率 ${(Number(bd.success || 0) * 100).toFixed(2)}% · 期望 ${fmtRcNum(bd.fragments || 0, 1)} 星光碎片/次 · 保护之镜单价 ${formatAutoDuration(bd.mirrorSeconds || 0)}`
                        : `Mirror transmute · Succ ${(Number(bd.success || 0) * 100).toFixed(2)}% · ${fmtRcNum(bd.fragments || 0, 1)}/act`
                );
                if (depth < maxDepth && !nextVisited.has("/items/mirror_of_protection")) {
                    childNodes.push(renderUpstreamCostTreeNode("/items/mirror_of_protection", 1, depth + 1, nextVisited, true));
                }
            } else if (bd.kind === "combat_zone_drop") {
                bodyItems.push(
                    isZh
                        ? `战斗地图 ${bd.zoneName} T${bd.tier} · ${bd.eph} EPH · ${bd.partySize}P · 期望 ${fmtRcNum(bd.dropsPerHour, 2)}/时`
                        : `${bd.zoneName} T${bd.tier} · ${bd.eph} EPH · ${bd.partySize}P · Avg ${fmtRcNum(bd.dropsPerHour, 2)}/hr`
                );
                const cPart = `${isZh ? "战斗挂机" : "Combat"} ${formatAutoDuration(neededCount * Number(bd.combatSecondsPerItem || bd.unitSeconds || 0))}`;
                const fPart = Number(bd.consumableSecondsPerItem || 0) > 0
                    ? ` + ${isZh ? "消耗品" : "Consumables"} ${formatAutoDuration(neededCount * bd.consumableSecondsPerItem)}`
                    : "";
                bodyItems.push(cPart + fPart);
            } else if (bd.kind === "dungeon_material" || bd.kind === "dungeon") {
                bodyItems.push(
                    isZh
                        ? `地牢来源：${bd.chestName || getSafePanelItemName(bd.chestItemHrid || itemHrid)}${bd.keyName ? ` + ${bd.keyName}` : ""}${bd.totalExpected ? ` · 期望 ${fmtRcNum(bd.totalExpected, 3)}/箱` : ""}`
                        : `Dungeon: ${bd.chestName || itemHrid}`
                );
            } else if (bd.kind === "combat_material_transmute") {
                bodyItems.push(
                    isZh
                        ? `战斗材料转化倒推：${getSafePanelItemName(bd.sourceHrid)} → ${getSafePanelItemName(bd.targetHrid)} · 成功率 ${(Number(bd.success || 0) * 100).toFixed(2)}%`
                        : `Combat mat transmute: ${getSafePanelItemName(bd.sourceHrid)} -> ${getSafePanelItemName(bd.targetHrid)}`
                );
            } else if (bd.kind === "shop_purchase") {
                bodyItems.push(
                    isZh
                        ? `商店购买：${fmtRcNum(bd.coinCost || 0, 0)} 金币/个`
                        : `Shop purchase: ${fmtRcNum(bd.coinCost || 0, 0)} coins/ea`
                );
            } else if (bd.kind === "labyrinth_source") {
                bodyItems.push(
                    isZh
                        ? `迷宫耗时 ${formatAutoDuration(bd.labyrinthSeconds || 0)} · 第 6–${bd.completedFloor} 层产出 ${fmtRcNum(bd.shardCount || 0, 2)} 精炼碎片`
                        : `Labyrinth ${formatAutoDuration(bd.labyrinthSeconds || 0)} · ${fmtRcNum(bd.shardCount || 0, 2)} shards`
                );
            }
        } else if (!hasValidUnit) {
            const reason = state.itemFailureReasonCache?.get(itemHrid) || (isZh
                ? "该材料当前未配置战斗/特殊来源（按 ∞ 无限时间计），可在「战斗配置」标签配置对应地图。"
                : "Unconfigured combat/special source (∞). Configure its zone in Combat Drop EPH.");
            bodyItems.push(reason);
        }

        const hasDetail = bodyItems.length > 0 || childNodes.length > 0;
        const unitLabel = hasValidUnit ? formatAutoDuration(unitSec) : "∞";
        const totalLabel = subtotalSec !== null ? formatAutoDuration(subtotalSec) : "∞";
        const qtyPrefix = isReference
            ? (isZh ? "参考锚点 1 个" : "Ref anchor ×1")
            : `×${fmtRcNum(neededCount, 2)}`;

        const headerHtml = `
            <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;flex:1;flex-wrap:wrap;">
                <span style="font-weight:${depth === 0 ? "700" : "600"};color:${isReference ? "#d2a8ff" : "#e6edf3"};">${escapeRcHtml(itemName)}</span>
                <span style="color:#f0b429;font-size:11px;font-weight:600;">${escapeRcHtml(qtyPrefix)}</span>
                <span style="font-size:10px;padding:1px 5px;border-radius:4px;border:1px solid ${badge.color}55;color:${badge.color};background:${badge.color}18;">${escapeRcHtml(badge.label)}</span>
            </span>
            <span style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap;font-size:11px;">
                <span style="color:#9aa4bf;">${isZh ? "单件" : "Unit"} ${escapeRcHtml(unitLabel)}</span>
                ${isReference ? "" : `<span style="color:${hasValidUnit ? "#3fb950" : "#f85149"};font-weight:700;">${escapeRcHtml(totalLabel)}</span>`}
            </span>
        `;

        if (!hasDetail) {
            const leaf = document.createElement("div");
            leaf.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-radius:6px;background:${depth % 2 === 0 ? "#161b2c" : "#121624"};border:1px solid rgba(255,255,255,0.08);`;
            leaf.innerHTML = headerHtml;
            return leaf;
        }

        const det = document.createElement("details");
        det.open = depth <= 1;
        det.style.cssText = `border-radius:6px;background:${depth % 2 === 0 ? "#161b2c" : "#121624"};border:1px solid rgba(255,255,255,${depth === 0 ? "0.18" : "0.09"});margin-top:${depth === 0 ? "0" : "4px"};`;

        const sum = document.createElement("summary");
        sum.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;cursor:pointer;list-style:none;user-select:none;";
        sum.innerHTML = `<span style="color:#79b8ff;font-size:10px;margin-right:2px;">▸</span>${headerHtml}`;
        det.appendChild(sum);

        const content = document.createElement("div");
        content.style.cssText = "padding:4px 8px 7px 16px;border-top:1px dashed rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:4px;";
        for (const line of bodyItems) {
            const p = document.createElement("div");
            p.style.cssText = "font-size:11px;color:#9aa4bf;line-height:1.45;";
            p.textContent = line;
            content.appendChild(p);
        }
        for (const child of childNodes) {
            content.appendChild(child);
        }
        det.appendChild(content);
        return det;
    }

    function buildSunstoneCombatZoneFarmRows(topo, solvedByCat, catInfoByHrid, conservation) {
        if (typeof getConfiguredCombatZoneHourlySnapshots !== "function") return [];
        const snapshots = getConfiguredCombatZoneHourlySnapshots();
        if (!Array.isArray(snapshots) || snapshots.length === 0) return [];
        const bestByKey = new Map();
        for (let sIdx = 0; sIdx < snapshots.length; sIdx += 1) {
            const snap = snapshots[sIdx];
            for (let cIdx = 0; cIdx < FLATTENED_CATALYST_OPTIONS.length; cIdx += 1) {
                const catOpt = FLATTENED_CATALYST_OPTIONS[cIdx];
                const solvedCat = solvedByCat.get(catOpt.hrid);
                if (!solvedCat?.unitStats) continue;
                let targetPerHour = 0;
                let actionsPerHour = 0;
                let actionSecPerHour = 0;
                let teaSecPerHour = 0;
                let catsPerHour = 0;
                const dropContribs = [];
                for (let tIdx = 0; tIdx < topo.sources.length; tIdx += 1) {
                    const srcHrid = topo.sources[tIdx];
                    const dph = Number(snap.dropsPerHourMap?.get(srcHrid) || 0);
                    if (!(dph > 0)) continue;
                    const u = solvedCat.unitStats.get(srcHrid);
                    if (!u || !(u.expectedTarget > 1e-9)) continue;
                    const contribTarget = dph * u.expectedTarget;
                    targetPerHour += contribTarget;
                    actionsPerHour += dph * u.expectedActions;
                    actionSecPerHour += dph * u.expectedActionSeconds;
                    teaSecPerHour += dph * u.expectedTeaSeconds;
                    catsPerHour += dph * u.expectedCatalysts;
                    dropContribs.push({
                        itemHrid: srcHrid,
                        dph,
                        perUnitTarget: u.expectedTarget,
                        targetPerHour: contribTarget,
                        isChest: Boolean(u.isChest),
                    });
                }
                if (!(targetPerHour > 1e-9)) continue;
                dropContribs.sort((a, b) => b.targetPerHour - a.targetPerHour);
                const catInfo = catInfoByHrid.get(catOpt.hrid) || { known: true, seconds: 0 };
                const catOk = !catOpt.hrid || Boolean(catInfo.known);
                const hoursNeeded = 1 / targetPerHour;
                const unitCombatTime = hoursNeeded * 3600;
                const unitConsumableTime = hoursNeeded * Number(snap.consumableSecondsPerHour || 0);
                const unitSourceTime = hoursNeeded * Number(snap.effectiveHourSeconds || 3600);
                const unitActionTime = hoursNeeded * actionSecPerHour;
                const unitTeaTime = hoursNeeded * teaSecPerHour;
                const unitCats = catOpt.hrid ? hoursNeeded * catsPerHour * conservation : 0;
                const unitCatCraftTime = catInfo.known ? unitCats * Number(catInfo.seconds || 0) : 0;
                const unitTotalTime = catOk
                    ? (unitSourceTime + unitActionTime + unitTeaTime + unitCatCraftTime)
                    : Infinity;
                const dedupKey = `${snap.zoneHrid}|${catOpt.hrid}`;
                const prev = bestByKey.get(dedupKey);
                const isBetter = !prev
                    || (Number.isFinite(unitTotalTime) && (!Number.isFinite(prev.unitTotalTime) || unitTotalTime < prev.unitTotalTime))
                    || (!Number.isFinite(unitTotalTime) && !Number.isFinite(prev.unitTotalTime) && hoursNeeded < prev.unitNeeded);
                if (!isBetter) continue;
                const partySuffix = snap.partySize > 1 ? ` · ${snap.partySize}P` : "";
                const zhName = `${snap.zoneName} T${snap.tier}${partySuffix}`;
                const enName = `${snap.zoneNameEn} T${snap.tier}${partySuffix}`;
                const dropNamesText = dropContribs
                    .map((d) => `${getSafePanelItemName(d.itemHrid)} ${state.itemDetailMap?.[d.itemHrid]?.name || ""}`)
                    .join(" ");
                bestByKey.set(dedupKey, {
                    isCombatZoneFarm: true,
                    hrid: snap.zoneHrid,
                    zhName,
                    enName,
                    zhLower: `${zhName} 战斗专刷 战斗 ${dropNamesText}`.toLowerCase(),
                    enLower: `${enName} combat farm ${dropNamesText}`.toLowerCase(),
                    catalystHrid: catOpt.hrid,
                    catOpt,
                    catInfo,
                    solvedRef: solvedCat,
                    u: null,
                    isChest: false,
                    rate: 1,
                    unitNeeded: hoursNeeded,
                    unitCombatTime,
                    unitConsumableTime,
                    unitActionTime,
                    unitTeaTime,
                    unitCats,
                    unitCatCraftTime,
                    unitActionsPerTarget: hoursNeeded * actionsPerHour,
                    transmuteTargetPerUnit: 0,
                    attachTargetPerUnit: 0,
                    effectiveTargetPerUnit: 0,
                    timeTier: catOk ? 0 : 2,
                    unitTotalTime,
                    unpricedInputs: [],
                    failReason: catOk ? "" : (isZh ? "催化剂制作耗时未知（∞）" : "Catalyst craft time N/A (∞)"),
                    combatFarmMeta: {
                        zoneHrid: snap.zoneHrid,
                        zoneName: snap.zoneName,
                        tier: snap.tier,
                        partySize: snap.partySize,
                        eph: snap.eph,
                        loadoutName: snap.loadoutName,
                        consumableSecondsPerHour: snap.consumableSecondsPerHour,
                        consumables: snap.consumables || [],
                        targetPerHour,
                        dropContribs,
                    },
                });
            }
        }
        return Array.from(bestByKey.values());
    }

    function openRareChainRouteDetailModal({
        def,
        topo,
        row,
        want,
        solved,
        liveSummary,
        catalystHrid,
        catInfo,
        conservation,
        teaSecPerAction,
    }) {
        const existing = document.getElementById("ictime-rc-detail-modal");
        if (existing) existing.remove();

        const targetHrid = topo.targets[0];
        const targetName = getSafePanelItemName(targetHrid);
        const srcName = row.zhName;
        const isFarm = Boolean(row.isCombatZoneFarm && row.combatFarmMeta);
        const farmMeta = isFarm ? row.combatFarmMeta : null;
        const explained = !isFarm && typeof solved.explainSource === "function" ? solved.explainSource(row.hrid) : null;
        const u = row.u || explained?.unit || solved.unitStats.get(row.hrid);
        const srcUnitSec = isFarm ? 3600 : calculateItemSeconds(row.hrid);
        const srcValid = isFarm ? true : (Number.isFinite(srcUnitSec) && (srcUnitSec > 0 || (srcUnitSec === 0 && isIntentionalZeroTimeItem(row.hrid))));
        const srcTotalSec = isFarm ? (Number(row.combatTime || 0) + Number(row.consumableTime || 0)) : (srcValid ? row.needed * srcUnitSec : Infinity);
        const teaTotalSec = Number(row.teaTime || 0);
        const totalActions = isFarm ? Number(row.totalActions || 0) : (row.needed * Number(u?.expectedActions || 0));
        const catName = catalystHrid ? getSafePanelItemName(catalystHrid) : (isZh ? "无催化剂" : "None");
        const hasLiveTea = Boolean(liveSummary?.teaBuffs?.activeTeas?.includes("/items/catalytic_tea"));
        const liveAlchLvl = Number(liveSummary?.effectiveLevel || getSkillLevel("/skills/alchemy") || 1);

        const overlay = document.createElement("div");
        overlay.id = "ictime-rc-detail-modal";
        overlay.style.cssText = "position:fixed;inset:0;z-index:999999;background:rgba(5,8,15,0.74);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;";

        const card = document.createElement("div");
        card.style.cssText = "width:min(960px,95vw);max-height:90vh;display:flex;flex-direction:column;background:#101422;color:#e6edf3;border:1px solid rgba(88,166,255,0.42);border-radius:12px;box-shadow:0 20px 56px rgba(0,0,0,0.72);overflow:hidden;font-size:12px;";

        const closeModal = () => {
            document.removeEventListener("keydown", onKeyDown);
            overlay.remove();
        };
        const onKeyDown = (ev) => {
            if (ev.key === "Escape") closeModal();
        };
        document.addEventListener("keydown", onKeyDown);
        overlay.addEventListener("click", (ev) => {
            if (ev.target === overlay) closeModal();
        });

        // Header
        const header = document.createElement("div");
        header.style.cssText = "flex-shrink:0;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px 16px;background:#161b2e;border-bottom:1px solid rgba(255,255,255,0.12);";
        const titleBox = document.createElement("div");
        const headerTitle = isFarm
            ? `${getCombatZoneIconHtml(row.hrid, null, 16)} ${isZh ? "战斗专刷" : "Combat Farm"}：${escapeRcHtml(srcName)} (${fmtRcNum(farmMeta.eph, 0)} EPH${farmMeta.loadoutName ? ` · ${escapeRcHtml(farmMeta.loadoutName)}` : ""}) → ${want} ${isZh ? "个" : "×"} ${itemIconHtml(targetHrid, 15)} ${escapeRcHtml(targetName)}`
            : `${itemIconHtml(row.hrid, 16)} ${escapeRcHtml(srcName)} → ${want} ${isZh ? "个" : "×"} ${itemIconHtml(targetHrid, 16)} ${escapeRcHtml(targetName)}`;
        titleBox.innerHTML = `
            <div style="font-size:14px;font-weight:800;color:#fff;">${headerTitle}</div>
            <div style="font-size:11px;color:#9aa4bf;margin-top:3px;">
                ${isZh ? `全链路计算拆解 · 炼金 Lv.${liveAlchLvl} · 催化剂：${escapeRcHtml(catName)} · 催化茶：${hasLiveTea ? "已开" : "未开"} · 节约：${((1 - conservation) * 100).toFixed(1)}%` : `Full chain breakdown · Alchemy Lv.${liveAlchLvl} · Catalyst: ${escapeRcHtml(catName)} · CatTea: ${hasLiveTea ? "ON" : "OFF"}`}
            </div>
        `;
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = "✕";
        closeBtn.title = isZh ? "关闭 (Esc)" : "Close (Esc)";
        closeBtn.style.cssText = "padding:4px 9px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#1f253d;color:#e6edf3;cursor:pointer;font-size:13px;font-weight:700;";
        closeBtn.addEventListener("click", closeModal);
        header.append(titleBox, closeBtn);
        card.appendChild(header);

        // Scrollable Body
        const body = document.createElement("div");
        body.style.cssText = "flex:1 1 auto;min-height:0;padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;";

        // KPI Summary Strip
        const kpiRow = document.createElement("div");
        kpiRow.style.cssText = "flex-shrink:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;";
        const totalStr = row.timeTier === 2
            ? "∞"
            : formatAutoDuration(row.totalTime);
        const unitTargetStr = row.timeTier === 2
            ? row.failReason
            : `${isZh ? "单件目标" : "Per unit"} ${formatAutoDuration(row.totalTime / want)}`;
        const kpis = [
            {
                title: isZh ? "铁牛总工时" : "Total IC Time",
                val: totalStr,
                sub: unitTargetStr,
                accent: row.timeTier === 0 ? "#3fb950" : "#f85149",
            },
            {
                title: isFarm ? (isZh ? "需战斗挂机时长" : "Combat Hours") : (isZh ? "需投入上游原料" : "Source Needed"),
                val: isFarm ? `${fmtRcNum(row.needed, 2)} ${isZh ? "小时" : "h"}` : `${fmtRcNum(row.needed, 2)}`,
                sub: isFarm
                    ? `${isZh ? "战斗" : "Combat"} ${formatAutoDuration(row.combatTime || 0)}${(row.consumableTime || 0) > 0 ? ` + ${isZh ? "消耗品" : "Cons"} ${formatAutoDuration(row.consumableTime || 0)}` : ""}`
                    : (srcValid
                        ? `${isZh ? "单件" : "Unit"} ${formatAutoDuration(srcUnitSec)} · ${isZh ? "共" : "Sum"} ${formatAutoDuration(srcTotalSec)}`
                        : (isZh ? "原料耗时 ∞（未配置战斗/特殊来源）" : "Source time ∞ (unconfigured)")),
                accent: "#f0b429",
            },
            {
                title: isZh ? "炼金转化耗时" : "Transmute Time",
                val: formatAutoDuration(row.actionTime),
                sub: `${isZh ? "预期" : "Exp"} ${fmtRcNum(totalActions, 1)} ${isZh ? "次" : "acts"}${teaTotalSec > 0 ? ` · ${isZh ? "茶" : "Tea"} ${formatAutoDuration(teaTotalSec)}` : ""}`,
                accent: "#58a6ff",
            },
            {
                title: isZh ? "催化剂制作耗时" : "Catalyst Craft",
                val: catalystHrid ? (catInfo.known ? formatAutoDuration(row.catCraftTime) : (isZh ? "未知" : "N/A")) : "0",
                sub: catalystHrid
                    ? `${fmtRcNum(row.cats, 1)} ${isZh ? "个" : "ea"}${catInfo.known ? ` × ${formatAutoDuration(catInfo.seconds)}` : ""}`
                    : (isZh ? "未启用催化剂" : "No catalyst"),
                accent: "#bc8cff",
            },
        ];
        for (const k of kpis) {
            const box = document.createElement("div");
            box.style.cssText = "background:#161b2e;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:8px 10px;";
            box.innerHTML = `<div style="font-size:11px;color:#9aa4bf;">${escapeRcHtml(k.title)}</div><div style="font-size:16px;font-weight:800;color:${k.accent};margin:2px 0;">${escapeRcHtml(k.val)}</div><div style="font-size:10px;color:#9aa4bf;line-height:1.35;">${escapeRcHtml(k.sub)}</div>`;
            kpiRow.appendChild(box);
        }
        body.appendChild(kpiRow);

        // Section 1: 4-Part Formula Summary
        const sec1 = document.createElement("div");
        sec1.style.cssText = "flex-shrink:0;background:#161b2e;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px 12px;";
        sec1.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:6px;color:#fff;">${skillIconHtml("alchemy", 15)}<span>${isZh ? "一、总工时汇总公式" : "1. Total Time Formula"}</span></div>`;
        const fTable = document.createElement("table");
        fTable.style.cssText = "width:100%;border-collapse:collapse;font-size:11px;";
        const consSummaryText = isFarm && farmMeta.consumables.length > 0
            ? farmMeta.consumables.map((c) => `${getSafePanelItemName(c.itemHrid)} ${fmtRcNum(c.perHour, 1)}/h`).join("、")
            : "";
        const fRows = isFarm
            ? [
                [
                    isZh ? "① 战斗挂机时间" : "1. Combat Farming",
                    `${fmtRcNum(row.needed, 2)}h × 1h（${fmtRcNum(farmMeta.targetPerHour, 3)} ${escapeRcHtml(targetName)}/${isZh ? "时" : "h"}）`,
                    formatAutoDuration(row.combatTime || 0),
                    "#f0b429",
                ],
                [
                    isZh ? "② 战斗消耗品" : "2. Combat Consumables",
                    consSummaryText
                        ? `${fmtRcNum(row.needed, 2)}h × (${escapeRcHtml(consSummaryText)})`
                        : (isZh ? "当前无战斗消耗品" : "No combat consumables"),
                    formatAutoDuration(row.consumableTime || 0),
                    "#ffa657",
                ],
                [
                    isZh ? "③ 炼金转化动作" : "3. Transmute Actions",
                    `${fmtRcNum(totalActions, 2)} ${isZh ? "次（按各阶段炼金效率折算）" : "actions (with efficiency)"}`,
                    formatAutoDuration(row.actionTime),
                    "#58a6ff",
                ],
                [
                    isZh ? "④ 炼金茶饮消耗" : "4. Alchemy Teas",
                    teaSecPerAction > 0
                        ? `${isZh ? "单次炼金茶" : "Tea/act"} ${formatAutoDuration(teaSecPerAction)} × ${fmtRcNum(totalActions, 2)} ${isZh ? "次（含效率折算）" : "acts"}`
                        : (isZh ? "当前未计入炼金茶耗时" : "No alchemy tea cost"),
                    formatAutoDuration(teaTotalSec),
                    "#79c0ff",
                ],
                [
                    isZh ? "⑤ 催化剂制作" : "5. Catalyst Crafting",
                    catalystHrid
                        ? `${escapeRcHtml(catName)} ${fmtRcNum(row.cats, 2)} ${isZh ? "个" : "ea"} × ${catInfo.known ? formatAutoDuration(catInfo.seconds) : (isZh ? "未知" : "N/A")}`
                        : (isZh ? "未使用催化剂" : "No catalyst"),
                    catalystHrid ? (catInfo.known ? formatAutoDuration(row.catCraftTime) : (isZh ? "未知" : "N/A")) : "0",
                    "#bc8cff",
                ],
            ]
            : [
                [
                    isZh ? "① 上游原料制备" : "1. Source Crafting",
                    `${fmtRcNum(row.needed, 2)} × ${srcValid ? formatAutoDuration(srcUnitSec) : "∞"}`,
                    srcValid ? formatAutoDuration(srcTotalSec) : "∞",
                    srcValid ? "#f0b429" : "#f85149",
                ],
                [
                    isZh ? "② 炼金转化动作" : "2. Transmute Actions",
                    `${fmtRcNum(totalActions, 2)} ${isZh ? "次（按各阶段炼金效率折算）" : "actions (with efficiency)"}`,
                    formatAutoDuration(row.actionTime),
                    "#58a6ff",
                ],
                [
                    isZh ? "③ 炼金茶饮消耗" : "3. Alchemy Teas",
                    teaSecPerAction > 0
                        ? `${isZh ? "单次炼金茶" : "Tea/act"} ${formatAutoDuration(teaSecPerAction)} × ${fmtRcNum(totalActions, 2)} ${isZh ? "次（含效率折算）" : "acts"}`
                        : (isZh ? "当前未计入炼金茶耗时" : "No alchemy tea cost"),
                    formatAutoDuration(teaTotalSec),
                    "#79c0ff",
                ],
                [
                    isZh ? "④ 催化剂制作" : "4. Catalyst Crafting",
                    catalystHrid
                        ? `${escapeRcHtml(catName)} ${fmtRcNum(row.cats, 2)} ${isZh ? "个" : "ea"} × ${catInfo.known ? formatAutoDuration(catInfo.seconds) : (isZh ? "未知" : "N/A")}`
                        : (isZh ? "未使用催化剂" : "No catalyst"),
                    catalystHrid ? (catInfo.known ? formatAutoDuration(row.catCraftTime) : (isZh ? "未知" : "N/A")) : "0",
                    "#bc8cff",
                ],
            ];
        if (Number(row.attachTargetPerUnit || 0) > 0) {
            const totalAttach = row.needed * row.attachTargetPerUnit;
            const sharePct = (100 * row.attachTargetPerUnit) / Math.max(row.effectiveTargetPerUnit, 1e-12);
            fRows.push([
                isZh ? "生产附带产出" : "Production Rare Drops",
                isZh
                    ? `每件原料：转化 ${fmtRcNum(row.transmuteTargetPerUnit, 5)} + 附带 ${fmtRcNum(row.attachTargetPerUnit, 5)} = ${fmtRcNum(row.effectiveTargetPerUnit, 5)}（本次附带 ${fmtRcNum(totalAttach, 3)} 个）`
                    : `Per source: transmute ${fmtRcNum(row.transmuteTargetPerUnit, 5)} + attached ${fmtRcNum(row.attachTargetPerUnit, 5)} = ${fmtRcNum(row.effectiveTargetPerUnit, 5)} (${fmtRcNum(totalAttach, 3)} total)`,
                isZh ? `附带占比 ${sharePct.toFixed(1)}%` : `${sharePct.toFixed(1)}% attached`,
                "#3fb950",
            ]);
        }
        fTable.innerHTML = fRows
            .map(([lbl, expr, val, col]) => `<tr style="border-bottom:1px solid rgba(255,255,255,0.06);"><td style="padding:4px;font-weight:600;">${lbl}</td><td style="padding:4px;color:#9aa4bf;">${expr}</td><td style="padding:4px;text-align:right;font-weight:700;color:${col};white-space:nowrap;">${val}</td></tr>`)
            .join("") +
            `<tr><td style="padding:5px 4px;font-weight:800;color:#fff;">${isZh ? "= 铁牛总工时" : "= Total IC Time"}</td><td style="padding:5px 4px;color:#9aa4bf;">${isZh ? `÷ 目标数量 ${want} 个 = 单件 ${row.timeTier === 2 ? "∞" : formatAutoDuration(row.totalTime / want)}` : `÷ ${want} target = ${row.timeTier === 2 ? "∞" : formatAutoDuration(row.totalTime / want)}/ea`}</td><td style="padding:5px 4px;text-align:right;font-weight:800;font-size:13px;color:${row.timeTier === 0 ? "#3fb950" : "#f85149"};white-space:nowrap;">${totalStr}</td></tr>`;
        sec1.appendChild(fTable);

        if (catalystHrid && row.cats > 0 && catInfo.known) {
            const catTreeWrap = document.createElement("div");
            catTreeWrap.style.marginTop = "6px";
            catTreeWrap.appendChild(renderUpstreamCostTreeNode(catalystHrid, row.cats, 2, new Set(), false));
            sec1.appendChild(catTreeWrap);
        }
        body.appendChild(sec1);

        // Section 2: Recursive Upstream Material Breakdown Tree (or Combat Farm Drop Contribution Table)
        const sec2 = document.createElement("div");
        sec2.style.cssText = "flex-shrink:0;background:#161b2e;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px 12px;";
        if (isFarm) {
            sec2.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:6px;color:#fff;">${getCombatZoneIconHtml(row.hrid, null, 15)}<span>${isZh ? `二、该图每小时宝箱与直掉宝石贡献拆解（${escapeRcHtml(srcName)}）` : `2. Hourly Chest & Direct Gem Contributions (${escapeRcHtml(srcName)})`}</span></div><div style="font-size:11px;color:#9aa4bf;margin-bottom:6px;">${isZh ? `合计 ${fmtRcNum(farmMeta.targetPerHour, 4)} ${escapeRcHtml(targetName)}/小时 → 获取 ${want} 个需挂机 ${fmtRcNum(row.needed, 2)} 小时` : `Total ${fmtRcNum(farmMeta.targetPerHour, 4)} ${escapeRcHtml(targetName)}/h → ${fmtRcNum(row.needed, 2)}h needed for ${want}`}</div>`;
            const cTable = document.createElement("table");
            cTable.style.cssText = "width:100%;border-collapse:collapse;font-size:11px;";
            cTable.innerHTML = `<thead><tr style="color:#9aa4bf;border-bottom:1px solid rgba(255,255,255,0.1);"><th style="text-align:left;padding:4px;">${isZh ? "掉落物品" : "Drop Item"}</th><th style="text-align:right;padding:4px;">${isZh ? "每小时掉落" : "Drops/h"}</th><th style="text-align:right;padding:4px;">${isZh ? `单件期望${escapeRcHtml(targetName)}` : "Target/ea"}</th><th style="text-align:right;padding:4px;">${isZh ? `每小时${escapeRcHtml(targetName)}贡献` : "Target/h"}</th><th style="text-align:right;padding:4px;">${isZh ? "贡献占比" : "Share"}</th></tr></thead>`;
            const cBody = document.createElement("tbody");
            for (const d of farmMeta.dropContribs) {
                const tr = document.createElement("tr");
                tr.style.borderBottom = "1px solid rgba(255,255,255,0.06)";
                const tag = d.isChest
                    ? `<span style="color:#f0b429;font-size:10px;">[${isZh ? "箱" : "Chest"}]</span>`
                    : `<span style="color:#58a6ff;font-size:10px;">[${isZh ? "直掉" : "Gem"}]</span>`;
                const share = farmMeta.targetPerHour > 0 ? (100 * d.targetPerHour / farmMeta.targetPerHour) : 0;
                tr.innerHTML = `<td style="padding:4px;">${escapeRcHtml(getSafePanelItemName(d.itemHrid))} ${tag}</td><td style="text-align:right;padding:4px;">${fmtRcNum(d.dph, 3)}</td><td style="text-align:right;padding:4px;color:#9aa4bf;">${fmtRcNum(d.perUnitTarget, 4)}</td><td style="text-align:right;padding:4px;color:#3fb950;font-weight:700;">${fmtRcNum(d.targetPerHour, 4)}</td><td style="text-align:right;padding:4px;color:#f0b429;">${share.toFixed(1)}%</td>`;
                cBody.appendChild(tr);
            }
            cTable.appendChild(cBody);
            sec2.appendChild(cTable);
        } else {
            sec2.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:6px;color:#fff;">${itemIconHtml(row.hrid, 15)}<span>${isZh ? `二、上游原料全链路工时拆解（${escapeRcHtml(srcName)} × ${fmtRcNum(row.needed, 2)}）` : `2. Full Upstream Cost Tree (${escapeRcHtml(srcName)} × ${fmtRcNum(row.needed, 2)})`}</span></div><div style="font-size:11px;color:#9aa4bf;margin-bottom:6px;">${isZh ? "点击节点可展开或收起子原料；宝石/太阳石节点下方附带贤者之石单价锚点以便追根溯源。" : "Click any node to expand/collapse sub-ingredients."}</div>`;
            sec2.appendChild(renderUpstreamCostTreeNode(row.hrid, row.needed, 0, new Set(), false));
        }
        body.appendChild(sec2);

        // Section 3: Markov Chain Transmutation Stage Breakdown
        if (explained && Array.isArray(explained.stages) && explained.stages.length > 0) {
            const sec3 = document.createElement("div");
            sec3.style.cssText = "flex-shrink:0;background:#161b2e;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px 12px;";
            sec3.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:4px;color:#fff;">${skillIconHtml("alchemy", 15)}<span>${isZh ? `三、转化马尔可夫链逐阶段拆解（单件 ${escapeRcHtml(srcName)} 期望产出 ${fmtRcNum(u.expectedTarget, 5)} ${escapeRcHtml(targetName)}）` : `3. Markov Transmutation Stages (yield ${fmtRcNum(u.expectedTarget, 5)}/in)`}</span></div><div style="font-size:11px;color:#9aa4bf;margin-bottom:6px;">${isZh ? `投入 ${fmtRcNum(row.needed, 2)} 个 ${escapeRcHtml(srcName)} 后，在当前循环策略下每个中间态的总经过量与直出目标贡献如下：` : `Total visits and target yield across each active state in the recycle loop:`}</div>`;

            const mTableWrap = document.createElement("div");
            mTableWrap.style.cssText = "width:100%;overflow-x:auto;overflow-y:visible;";
            const mTable = document.createElement("table");
            mTable.style.cssText = "width:100%;border-collapse:collapse;font-size:11px;";
            mTable.innerHTML = `<thead><tr style="color:#9aa4bf;border-bottom:1px solid rgba(255,255,255,0.1);"><th style="text-align:left;padding:5px 4px;white-space:nowrap;">${isZh ? "转化阶段物品" : "State Item"}</th><th style="text-align:right;padding:5px 4px;white-space:nowrap;">${isZh ? "成功率" : "Rate"}</th><th style="text-align:right;padding:5px 4px;white-space:nowrap;">${isZh ? "经过量(总)" : "Total Visits"}</th><th style="text-align:right;padding:5px 4px;white-space:nowrap;">${isZh ? "转化次数" : "Actions"}</th><th style="text-align:right;padding:5px 4px;white-space:nowrap;">${isZh ? "直出目标" : "Direct Target"}</th><th style="text-align:right;padding:5px 4px;white-space:nowrap;">${isZh ? "阶段动作耗时" : "Stage Time"}</th><th style="text-align:left;padding:5px 4px;">${isZh ? "主要去向" : "Transitions"}</th></tr></thead>`;
            const mBody = document.createElement("tbody");
            const showStages = explained.stages.slice(0, 30);
            for (const st of showStages) {
                const stVisits = row.needed * st.visits;
                const stActions = row.needed * st.actions;
                const stTarget = row.needed * st.directTarget;
                const stActTime = row.needed * st.actionSec;
                const dropsHtml = (st.drops || []).slice(0, 4).map((d) => {
                    const col = d.role === "target" ? "#f0b429" : d.role === "recycle" ? "#7ee787" : "#8b949e";
                    const tag = d.role === "target" ? "★" : d.role === "recycle" ? "↻" : "·";
                    return `<span style="display:inline-block;color:${col};white-space:nowrap;margin:1px 6px 1px 0;">${tag}${escapeRcHtml(getSafePanelItemName(d.itemHrid))}(${(d.dropRate * 100).toFixed(d.dropRate < 0.01 ? 2 : 1)}%)</span>`;
                }).join("");
                const tr = document.createElement("tr");
                tr.style.cssText = `border-bottom:1px solid rgba(255,255,255,0.06);background:${st.isStart ? "rgba(88,166,255,0.1)" : "transparent"};`;
                tr.innerHTML = `<td style="padding:5px 4px;white-space:nowrap;font-weight:${st.isStart ? "700" : "500"};">${st.isStart ? "▶ " : ""}${escapeRcHtml(getSafePanelItemName(st.hrid))}${st.isChest ? ` <span style="color:#f0b429;font-size:10px;">[${isZh ? "开箱" : "Open"}]</span>` : ""}</td><td style="padding:5px 4px;text-align:right;white-space:nowrap;">${st.isChest ? "100%" : `${(st.rate * 100).toFixed(2)}%`}</td><td style="padding:5px 4px;text-align:right;white-space:nowrap;">${fmtRcNum(stVisits, 2)}</td><td style="padding:5px 4px;text-align:right;white-space:nowrap;">${fmtRcNum(stActions, 2)}</td><td style="padding:5px 4px;text-align:right;white-space:nowrap;color:${stTarget > 0 ? "#f0b429" : "#8b949e"};font-weight:${stTarget > 0 ? "700" : "400"};">${stTarget > 1e-6 ? fmtRcNum(stTarget, 3) : "0"}</td><td style="padding:5px 4px;text-align:right;white-space:nowrap;">${formatAutoDuration(stActTime)}</td><td style="padding:5px 4px;font-size:10px;line-height:1.4;">${dropsHtml || "—"}</td>`;
                mBody.appendChild(tr);
            }
            mTable.appendChild(mBody);
            mTableWrap.appendChild(mTable);
            sec3.appendChild(mTableWrap);
            if (explained.stages.length > 30) {
                const moreNote = document.createElement("div");
                moreNote.style.cssText = "font-size:10px;color:#9aa4bf;margin-top:4px;";
                moreNote.textContent = isZh
                    ? `（循环池共 ${explained.stages.length} 个状态，仅展示经过量前 30 个）`
                    : `(${explained.stages.length} total states in loop; showing top 30 by visits)`;
                sec3.appendChild(moreNote);
            }
            body.appendChild(sec3);
        }

        // Section 4: Kept Byproducts (informational)
        const bypList = Array.from((u?.byproducts || new Map()).entries())
            .filter(([h, v]) => h !== "/items/coin" && row.needed * v > 1e-4)
            .map(([h, v]) => {
                const qty = row.needed * v;
                const bSec = calculateItemSeconds(h);
                const valSec = Number.isFinite(bSec) && bSec > 0 ? qty * bSec : null;
                return { h, qty, bSec, valSec };
            })
            .sort((a, b) => (b.valSec || 0) - (a.valSec || 0) || b.qty - a.qty);

        if (bypList.length > 0) {
            const sec4 = document.createElement("div");
            sec4.style.cssText = "flex-shrink:0;background:#161b2e;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px 12px;";
            const totalBypVal = bypList.reduce((acc, x) => acc + (x.valSec || 0), 0);
            sec4.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:4px;color:#fff;">${itemIconHtml("/items/purples_gift", 15)}<span>${isZh ? "四、伴生副产物期望（未从总工时中扣除，仅供参考）" : "4. Expected Byproducts (Not deducted from total time)"}</span></div>` +
                bypList.slice(0, 12).map((x) => `<span style="display:inline-flex;align-items:center;gap:3px;margin:2px 10px 2px 0;font-size:11px;color:#c9d1d9;">${itemIconHtml(x.h, 13)}${escapeRcHtml(getSafePanelItemName(x.h))}: <strong style="color:#aff5b4;">${fmtRcNum(x.qty, 2)}</strong>${x.valSec !== null ? ` <span style="color:#9aa4bf;">(≈${formatAutoDuration(x.valSec)})</span>` : ""}</span>`).join("") +
                (totalBypVal > 0 && row.timeTier === 0
                    ? `<div style="font-size:11px;color:#9aa4bf;margin-top:6px;">${isZh ? `可计价副产物参考总值：${formatAutoDuration(totalBypVal)} · 若扣除副产物后净工时约 ${formatAutoDuration(Math.max(0, row.totalTime - totalBypVal))}（单件 ${formatAutoDuration(Math.max(0, row.totalTime - totalBypVal) / want)}）` : `Priced byproducts ref: ${formatAutoDuration(totalBypVal)} · Net ref: ${formatAutoDuration(Math.max(0, row.totalTime - totalBypVal))}`}</div>`
                    : "");
            body.appendChild(sec4);
        }

        card.appendChild(body);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
    }

    function buildRareChainActionSummary(overrideUseTea = null) {
        const transmuteAction = state.actionDetailMap?.["/actions/alchemy/transmute"];
        if (!transmuteAction) return null;
        if (overrideUseTea === null) {
            return getActionSummary(transmuteAction);
        }
        const liveSummary = getActionSummary(transmuteAction);
        const hasLiveCatTea = Boolean(liveSummary?.teaBuffs?.activeTeas?.includes("/items/catalytic_tea"));
        if (overrideUseTea === false && hasLiveCatTea) {
            return getActionSummary(transmuteAction, "/items/catalytic_tea");
        }
        if (overrideUseTea === true && !hasLiveCatTea) {
            // Simulate adding Catalytic Tea (+5% * drinkConcentration) on top of live loadout
            const conc = Number(liveSummary?.teaBuffs?.drinkConcentration || 1);
            return {
                ...liveSummary,
                alchemySuccessFraction: Number(liveSummary.alchemySuccessFraction || 0) + 0.05 * conc,
            };
        }
        return liveSummary;
    }

    function getUnpricedCombatInputsForItem(itemHrid) {
        const action = typeof findActionForItem === "function" ? findActionForItem(itemHrid) : null;
        if (!action) return [];
        const list = Array.isArray(action.inputItems) ? [...action.inputItems] : [];
        if (action.upgradeItemHrid) {
            list.push({ itemHrid: action.upgradeItemHrid, count: 1 });
        }
        const missing = [];
        for (let i = 0; i < list.length; i += 1) {
            const inp = list[i];
            const inHrid = inp?.itemHrid;
            if (!inHrid || isIntentionalZeroTimeItem(inHrid)) continue;
            const inSec = calculateItemSeconds(inHrid);
            if (inSec == null || !Number.isFinite(inSec) || inSec <= 0) {
                missing.push(`${getSafePanelItemName(inHrid)}×${inp.count || 1}`);
            }
        }
        return missing;
    }

    function compareReverseRows(a, b, sortKey) {
        if (sortKey === "totalTime") {
            // Tier 0: full priced, Tier 2: unconfigured / infinite time (∞)
            if (a.timeTier !== b.timeTier) return a.timeTier - b.timeTier;
            const av = a.sortTotalTime;
            const bv = b.sortTotalTime;
            if (Number.isFinite(av) && Number.isFinite(bv) && av !== bv) return av - bv;
            if (Number.isFinite(av) !== Number.isFinite(bv)) return Number.isFinite(av) ? -1 : 1;
            return a.actionTime - b.actionTime;
        }
        const av = a[sortKey];
        const bv = b[sortKey];
        if (Number.isFinite(av) && Number.isFinite(bv) && av !== bv) return av - bv;
        if (Number.isFinite(av) !== Number.isFinite(bv)) return Number.isFinite(av) ? -1 : 1;
        return a.actionTime - b.actionTime;
    }

    function getCatalystUnitTimeInfo(catHrid) {
        if (!catHrid) return { seconds: 0, known: true };
        const sec = calculateItemSeconds(catHrid);
        if (Number.isFinite(sec) && sec > 0) {
            return { seconds: sec, known: true };
        }
        return { seconds: 0, known: false };
    }

    function renderRareChainSubPanel(host) {
        runWithPreservedScroll(host, () => renderRareChainSubPanelInner(host));
    }

    function renderRareChainSubPanelInner(host) {
        if (typeof ensureCombatPanelStyles === "function") ensureCombatPanelStyles();
        host.replaceChildren();
        host.className = "ictime-rare-chain-panel";
        host.style.cssText = "display:flex;flex-direction:column;gap:10px;color:#e6edf3;font-size:12px;";

        const transmuteAction = state.actionDetailMap?.["/actions/alchemy/transmute"];
        if (!state.itemDetailMap || !transmuteAction) {
            const msg = document.createElement("div");
            msg.textContent = isZh ? "等待游戏数据加载..." : "Waiting for game data...";
            msg.style.padding = "16px";
            host.appendChild(msg);
            return;
        }

        const def = getRareChainDef();
        const targetOverride = getRareChainTargetOverride(def);
        const topo = resolveRareChainTopology(def, targetOverride);
        const { key: chainKey, active: activeSet } = getRareChainActiveRecycleSet(def, topo);
        const { merged: invMap, liveMap } = getRareChainInventoryMap(topo.sources);
        const liveSummary = getActionSummary(transmuteAction);
        const teaBreakdown = getPerActionCostBreakdown(topo.targets[0], transmuteAction, liveSummary);
        const teaSecPerAction = Number(teaBreakdown?.teaSecondsTotal || 0);
        const hasLiveTea = Boolean(liveSummary?.teaBuffs?.activeTeas?.includes("/items/catalytic_tea"));
        const liveAlchLvl = Number(liveSummary?.effectiveLevel || getSkillLevel("/skills/alchemy") || 1);

        // 1. Preset chain selector pills (9 fixed + custom, single-language)
        const visibleDefs = getVisibleRareChainDefs();
        const presetWrap = document.createElement("div");
        presetWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;";
        for (const item of visibleDefs) {
            const btn = document.createElement("button");
            const active = item.id === def.id;
            btn.type = "button";
            const pillTargetHrid = item.id === "custom"
                ? rareChainUiState.customTargetHrid
                : (item.targetHrids?.[0] || "");
            const targetIcon = pillTargetHrid ? itemIconHtml(pillTargetHrid, 15) : skillIconHtml("alchemy", 14);
            btn.innerHTML = `${targetIcon}<span>${escapeRcHtml(isZh ? item.labelZh : item.labelEn)}</span>`;
            btn.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;cursor:pointer;font-size:12px;border:1px solid ${active ? "#58a6ff" : "rgba(255,255,255,0.16)"};background:${active ? "rgba(88,166,255,0.22)" : "#1c2033"};color:${active ? "#fff" : "#c9d1d9"};font-weight:${active ? "700" : "400"};`;
            btn.addEventListener("click", () => {
                rareChainUiState.chainId = item.id;
                rareChainUiState.showAllFwdSources = false;
                rareChainUiState.showAllRevRows = false;
                renderRareChainSubPanel(host);
            });
            presetWrap.appendChild(btn);
        }
        host.appendChild(presetWrap);

        // 2. Chain info + Mode switcher + Live status bar
        const ctrlBox = document.createElement("div");
        ctrlBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:8px;";

        const topRow = document.createElement("div");
        topRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const infoDiv = document.createElement("div");
        const activeTargetIcon = topo.targets[0] ? itemIconHtml(topo.targets[0], 17) : skillIconHtml("alchemy", 16);
        infoDiv.innerHTML = `<div style="display:flex;align-items:center;gap:6px;font-weight:700;font-size:13px;">${activeTargetIcon}<span>${escapeRcHtml(getSafePanelItemName(topo.targets[0]))}</span></div><div style="color:#9aa4bf;font-size:11px;margin-top:2px;">${escapeRcHtml(isZh ? def.descZh : def.descEn)}</div>`;
        topRow.appendChild(infoDiv);

        // Mode buttons
        const modeWrap = document.createElement("div");
        modeWrap.style.cssText = "display:inline-flex;background:#10131f;border-radius:6px;padding:2px;gap:2px;border:1px solid rgba(255,255,255,0.10);";
        for (const [mKey, mIconHtml, mLabel] of [
            ["forward", itemIconHtml("/items/large_artisans_crate", 13), isZh ? "背包清仓产出" : "Bag Yield"],
            ["reverse", skillIconHtml("alchemy", 13), isZh ? "最省工时路线" : "Best Route"],
        ]) {
            const mb = document.createElement("button");
            mb.type = "button";
            const isAct = rareChainUiState.mode === mKey;
            mb.innerHTML = `${mIconHtml}<span>${escapeRcHtml(mLabel)}</span>`;
            mb.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border:none;border-radius:5px;cursor:pointer;font-size:12px;font-weight:600;background:${isAct ? "#58a6ff" : "transparent"};color:${isAct ? "#0d1117" : "#9aa4bf"};`;
            mb.addEventListener("click", () => {
                rareChainUiState.mode = mKey;
                renderRareChainSubPanel(host);
            });
            modeWrap.appendChild(mb);
        }
        topRow.appendChild(modeWrap);
        ctrlBox.appendChild(topRow);

        // Custom quick-picks & target search bar
        if (def.id === "custom") {
            const quickRow = document.createElement("div");
            quickRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;align-items:center;";
            const qLbl = document.createElement("span");
            qLbl.style.cssText = "font-size:11px;color:#9aa4bf;";
            qLbl.textContent = isZh ? "常用收纳目标:" : "Quick picks:";
            quickRow.appendChild(qLbl);
            for (const qHrid of [
                "/items/gluttonous_energy",
                "/items/crushed_sunstone",
                "/items/crushed_philosophers_stone",
                "/items/firestorm",
            ]) {
                if (!state.itemDetailMap?.[qHrid]) continue;
                const isPick = rareChainUiState.customTargetHrid === qHrid;
                const qb = document.createElement("button");
                qb.type = "button";
                qb.textContent = getSafePanelItemName(qHrid);
                qb.style.cssText = `padding:2px 8px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid ${isPick ? "#f0b429" : "rgba(255,255,255,0.14)"};background:${isPick ? "rgba(240,180,41,0.18)" : "#141826"};color:${isPick ? "#f0b429" : "#c9d1d9"};`;
                qb.addEventListener("click", () => {
                    rareChainUiState.customTargetHrid = qHrid;
                    renderRareChainSubPanel(host);
                });
                quickRow.appendChild(qb);
            }
            ctrlBox.appendChild(quickRow);

            const searchRow = document.createElement("div");
            searchRow.style.cssText = "display:flex;gap:6px;align-items:center;flex-wrap:wrap;";
            const sInput = document.createElement("input");
            sInput.type = "text";
            sInput.value = rareChainUiState.customSearchQuery;
            sInput.placeholder = isZh ? "输入目标物品名称或关键词搜索（如 贪食能量/技能书/护符/钥匙碎片）..." : "Search target item...";
            sInput.style.cssText = "padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.2);background:#10131f;color:#fff;font-size:12px;";
            const { transmuteRev } = ensureTransmuteGraphIndex();
            const pickSelect = document.createElement("select");
            pickSelect.style.cssText = "flex:1;min-width:160px;padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.2);background:#10131f;color:#fff;font-size:12px;";

            function populateCustomOptions(q) {
                pickSelect.replaceChildren();
                const low = String(q || "").trim().toLowerCase();
                const matches = [];
                const seenOpt = new Set();
                const pushIfMatch = (hrid) => {
                    if (seenOpt.has(hrid)) return;
                    const zhName = getSafePanelItemName(hrid);
                    const enName = state.itemDetailMap[hrid]?.name || hrid;
                    if (!low || zhName.toLowerCase().includes(low) || enName.toLowerCase().includes(low) || hrid.includes(low)) {
                        seenOpt.add(hrid);
                        matches.push({ hrid, label: isZh ? zhName : enName, title: enName });
                    }
                };
                if (rareChainUiState.customTargetHrid && transmuteRev.has(rareChainUiState.customTargetHrid)) {
                    pushIfMatch(rareChainUiState.customTargetHrid);
                }
                for (const hrid of transmuteRev.keys()) {
                    pushIfMatch(hrid);
                    if (matches.length >= 80) break;
                }
                for (const m of matches) {
                    const opt = document.createElement("option");
                    opt.value = m.hrid;
                    opt.textContent = m.label;
                    if (m.title && m.title !== m.label) opt.title = m.title;
                    if (m.hrid === rareChainUiState.customTargetHrid) opt.selected = true;
                    pickSelect.appendChild(opt);
                }
            }
            populateCustomOptions(rareChainUiState.customSearchQuery);
            const sDebounced = bindImeDebouncedInput(sInput, (val) => {
                rareChainUiState.customSearchQuery = val;
                populateCustomOptions(val);
            }, 200);
            const sWrap = wrapClearableSearchInput(sInput, {
                wrapperCss: "flex:1;min-width:180px;",
                debouncedHandle: sDebounced,
                onClear: () => {
                    rareChainUiState.customSearchQuery = "";
                    populateCustomOptions("");
                },
            });
            pickSelect.addEventListener("change", () => {
                rareChainUiState.customTargetHrid = pickSelect.value;
                renderRareChainSubPanel(host);
            });
            searchRow.append(sWrap || sInput, pickSelect);
            ctrlBox.appendChild(searchRow);
        }

        // Live alchemy loadout & bag catalyst status bar (no manual catalyst dropdown)
        const statusRow = document.createElement("div");
        statusRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding-top:4px;border-top:1px dashed rgba(255,255,255,0.1);";

        const bagCatTrans = liveMap.get("/items/catalyst_of_transmutation") || 0;
        const bagCatPrime = liveMap.get("/items/prime_catalyst") || 0;
        const metaSpan = document.createElement("span");
        metaSpan.style.cssText = "color:#9aa4bf;font-size:11px;";
        metaSpan.textContent = isZh
            ? `实时炼金 Lv.${liveAlchLvl} · 催化茶:${hasLiveTea ? "已开" : "未开"} · 背包催化剂: 转化 ${bagCatTrans} / 至高 ${bagCatPrime}`
            : `Alchemy Lv.${liveAlchLvl} · CatTea:${hasLiveTea ? "ON" : "OFF"} · Bag Cat: Trans ${bagCatTrans} / Prime ${bagCatPrime}`;
        statusRow.appendChild(metaSpan);

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.textContent = isZh ? "同步实时背包" : "Sync Bag";
        refreshBtn.style.cssText = "padding:3px 8px;border-radius:5px;border:1px solid rgba(88,166,255,0.4);background:rgba(88,166,255,0.12);color:#79b8ff;cursor:pointer;font-size:11px;";
        refreshBtn.addEventListener("click", () => {
            rareChainUiState.manualInventoryOverrides = {};
            hydrateFromReactState({ refreshTooltips: false });
            renderRareChainSubPanel(host);
        });
        statusRow.appendChild(refreshBtn);
        ctrlBox.appendChild(statusRow);
        host.appendChild(ctrlBox);

        // 3. Recycle strategy toggle bar (collapsible to reduce vertical clutter)
        const recBox = document.createElement("div");
        recBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:7px 10px;";
        const activeInterCount = topo.intermediates.filter((h) => activeSet.has(h)).length;
        const keptInterCount = Math.max(0, topo.intermediates.length - activeInterCount);
        const hasCustomRecycle = topo.intermediates.some((h) => activeSet.has(h) !== topo.defaultRecycleSet.has(h));

        const recHdr = document.createElement("div");
        recHdr.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";
        const recTitle = document.createElement("div");
        recTitle.style.cssText = "font-size:11px;color:#9aa4bf;";
        recTitle.innerHTML = isZh
            ? `<strong style="color:#c9d1d9;">循环策略</strong>：目标 <strong style="color:#f0b429;">${getSafePanelItemName(topo.targets[0])}</strong> · 继续转化 <strong style="color:#aff5b4;">${activeInterCount}</strong> 项 / 保留副产 <strong style="color:#c9d1d9;">${keptInterCount}</strong> 项${hasCustomRecycle ? ' <span style="color:#79b8ff;">(已自定义)</span>' : ""}`
            : `<strong style="color:#c9d1d9;">Recycle Policy</strong>: Target <strong style="color:#f0b429;">${getSafePanelItemName(topo.targets[0])}</strong> · Continue <strong style="color:#aff5b4;">${activeInterCount}</strong> / Keep <strong style="color:#c9d1d9;">${keptInterCount}</strong>${hasCustomRecycle ? ' <span style="color:#79b8ff;">(Custom)</span>' : ""}`;

        const recToggleBtn = document.createElement("button");
        recToggleBtn.type = "button";
        recToggleBtn.textContent = rareChainUiState.showRecyclePolicy
            ? (isZh ? "收起 ▴" : "Hide ▴")
            : (isZh ? "调整循环策略 ▾" : "Edit Policy ▾");
        recToggleBtn.style.cssText = "padding:2px 8px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#c9d1d9;";
        recToggleBtn.addEventListener("click", () => {
            rareChainUiState.showRecyclePolicy = !rareChainUiState.showRecyclePolicy;
            renderRareChainSubPanel(host);
        });
        recHdr.append(recTitle, recToggleBtn);
        recBox.appendChild(recHdr);

        if (rareChainUiState.showRecyclePolicy) {
            const recHint = document.createElement("div");
            recHint.style.cssText = "font-size:10px;color:#8b949e;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,0.08);margin-bottom:6px;";
            recHint.textContent = isZh
                ? "点按切换中间产物：绿 = 继续向下转化 / 灰 = 停止并保留为副产物 / 金 = 目标产物"
                : "Click intermediates to toggle: Green = Continue / Grey = Keep as byproduct / Gold = Target";
            recBox.appendChild(recHint);

            const chipRow = document.createElement("div");
            chipRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;";
            for (const t of topo.targets) {
                const chip = document.createElement("span");
                chip.innerHTML = `${itemIconHtml(t, 13)}<span>${escapeRcHtml(getSafePanelItemName(t))}</span>`;
                chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:5px;font-size:11px;background:rgba(240,180,41,0.16);border:1px solid rgba(240,180,41,0.5);color:#f0b429;";
                chipRow.appendChild(chip);
            }
            for (const hrid of topo.intermediates) {
                const on = activeSet.has(hrid);
                const chip = document.createElement("button");
                chip.type = "button";
                chip.innerHTML = `${itemIconHtml(hrid, 13)}<span>${escapeRcHtml(getSafePanelItemName(hrid))}</span>`;
                chip.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:5px;font-size:11px;cursor:pointer;border:1px solid ${on ? "rgba(63,185,80,0.5)" : "rgba(255,255,255,0.14)"};background:${on ? "rgba(63,185,80,0.14)" : "#10131f"};color:${on ? "#aff5b4" : "#8b949e"};`;
                chip.addEventListener("click", () => {
                    if (!rareChainUiState.recycleOverrides[chainKey]) rareChainUiState.recycleOverrides[chainKey] = {};
                    rareChainUiState.recycleOverrides[chainKey][hrid] = !on;
                    renderRareChainSubPanel(host);
                });
                chipRow.appendChild(chip);
            }
            recBox.appendChild(chipRow);
        }
        host.appendChild(recBox);

        // 4. Mode-specific content
        if (rareChainUiState.mode === "forward") {
            const targetLabel = getSafePanelItemName(topo.targets[0]);
            const conservation = Math.max(0, 1 - Number(liveSummary?.conservationFraction || 0));

            // Flatten all 5 catalyst / tea schemes and evaluate up front (no manual catalyst dropdown)
            const combos = [
                { label: isZh ? "无加成" : "None", cat: "", tea: false },
                { label: isZh ? "仅催化茶" : "Catalytic Tea only", cat: "", tea: true },
                { label: isZh ? "仅转化催化剂 (+15%)" : "Transmute Cat (+15%)", cat: "/items/catalyst_of_transmutation", tea: false },
                { label: isZh ? "转化催化剂 + 催化茶" : "Transmute Cat + Tea", cat: "/items/catalyst_of_transmutation", tea: true },
                { label: isZh ? "至高催化剂 + 催化茶" : "Prime Cat + Tea", cat: "/items/prime_catalyst", tea: true },
            ];
            const cmpResults = combos.map((c) => {
                const sSum = buildRareChainActionSummary(c.tea);
                const cTeaSec = c.tea ? teaSecPerAction : 0;
                const r = solveTransmuteMarkovChain({
                    targetHrids: topo.targets,
                    activeHrids: activeSet,
                    sourceHrids: topo.sources,
                    inventoryMap: invMap,
                    actionSummary: sSum,
                    catalystItemHrid: c.cat,
                    teaSecondsPerAction: cTeaSec,
                });
                const cInfo = getCatalystUnitTimeInfo(c.cat);
                const catsUsed = c.cat ? r.totalCatalysts * conservation : 0;
                const cCraftSec = c.cat && cInfo.known ? catsUsed * cInfo.seconds : 0;
                const cTotalSec = r.totalActionSeconds + (r.totalTeaSeconds || 0) + cCraftSec;
                return { c, r, cInfo, catsUsed, cCraftSec, cTotalSec };
            });
            const teaOnlyBase = cmpResults[1]; // baseline for marginal extra target cost when adding catalyst

            const inspectTeaFlag = rareChainUiState.forwardInspectTea === null
                ? hasLiveTea
                : Boolean(rareChainUiState.forwardInspectTea);
            const activeItem = cmpResults.find((it) => it.c.cat === rareChainUiState.forwardInspectCat && it.c.tea === inspectTeaFlag)
                || cmpResults.find((it) => it.c.cat === rareChainUiState.forwardInspectCat)
                || cmpResults[0];
            const solved = activeItem.r;
            const inspectCat = activeItem.c.cat;
            const catNeed = activeItem.catsUsed;
            const catHave = inspectCat ? (liveMap.get(inspectCat) || 0) : 0;
            const catInfo = activeItem.cInfo;
            const catMakeSec = activeItem.cCraftSec;
            const catShortage = Math.max(0, catNeed - catHave);
            const catShortMakeSec = catInfo.known ? catShortage * catInfo.seconds : 0;
            const teaTotalSec = solved.totalTeaSeconds || 0;
            const grandTotalSec = activeItem.cTotalSec;

            // KPI Summary Cards (for currently selected preview scheme)
            const kpiGrid = document.createElement("div");
            kpiGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;";

            const catNote = !inspectCat
                ? (isZh ? "未启用催化剂" : "No catalyst")
                : !catInfo.known
                    ? (isZh ? `背包 ${Math.round(catHave)}（催化剂制作耗时未知，请先配置依赖）` : `Bag: ${Math.round(catHave)} (catalyst time N/A)`)
                    : catShortage <= 0
                        ? (isZh ? `制作耗时 ${formatAutoDuration(catMakeSec)} · 背包 ${Math.round(catHave)} 充足` : `Craft ${formatAutoDuration(catMakeSec)} · Bag ${Math.round(catHave)} OK`)
                        : (isZh ? `全制 ${formatAutoDuration(catMakeSec)} · 缺 ${Math.ceil(catShortage)} (补制 ${formatAutoDuration(catShortMakeSec)})` : `Craft ${formatAutoDuration(catMakeSec)} · Short ${Math.ceil(catShortage)} (${formatAutoDuration(catShortMakeSec)})`);

            const stdNote = solved.std !== null && solved.totalTarget > 0
                ? `±${fmtRcNum(solved.std, 1)} (80%: ${Math.max(0, Math.round(solved.totalTarget - 1.2816 * solved.std))}~${Math.round(solved.totalTarget + 1.2816 * solved.std)})`
                : (isZh ? "基于实时背包计算" : "From live inventory");

            const timeDetailParts = [
                `${isZh ? "转化" : "Act"} ${formatAutoDuration(solved.totalActionSeconds)}`,
            ];
            if (inspectCat) {
                timeDetailParts.push(
                    catInfo.known
                        ? `${isZh ? "催化剂" : "Cat"} ${formatAutoDuration(catMakeSec)}`
                        : `${isZh ? "催化剂耗时未知" : "Cat N/A"}`
                );
            }
            if (teaTotalSec > 0) {
                timeDetailParts.push(`${isZh ? "茶" : "Tea"} ${formatAutoDuration(teaTotalSec)}`);
            }

            const kpis = [
                { title: `${isZh ? "期望产出" : "Expected"} ${targetLabel}`, val: fmtRcNum(solved.totalTarget, 2), note: `${activeItem.c.label} · ${stdNote}`, gold: true },
                { title: isZh ? "总工时（转化+催化剂+茶）" : "Total Time (Act+Cat+Tea)", val: formatAutoDuration(grandTotalSec), note: timeDetailParts.join(" + "), gold: false },
                { title: isZh ? "消耗催化剂 & 制作耗时" : "Catalysts & Craft Time", val: Math.round(catNeed).toLocaleString(), note: catNote, gold: false },
                { title: isZh ? "转化次数 & 金币" : "Actions & Gold", val: `${Math.round(solved.totalActions).toLocaleString()} ${isZh ? "次" : ""}`, note: `${isZh ? "金币" : "Gold"} ${fmtRcNum(solved.totalCoins, 0)}`, gold: false },
            ];
            for (const k of kpis) {
                const c = document.createElement("div");
                c.style.cssText = `background:${k.gold ? "rgba(240,180,41,0.12)" : "#171b2b"};border:1px solid ${k.gold ? "rgba(240,180,41,0.45)" : "rgba(255,255,255,0.12)"};border-radius:8px;padding:9px 10px;`;
                c.innerHTML = `<div style="font-size:11px;color:#9aa4bf;">${escapeRcHtml(k.title)}</div><div style="font-size:18px;font-weight:800;color:${k.gold ? "#f0b429" : "#fff"};margin:2px 0;">${escapeRcHtml(k.val)}</div><div style="font-size:10px;color:#9aa4bf;">${escapeRcHtml(k.note)}</div>`;
                kpiGrid.appendChild(c);
            }
            host.appendChild(kpiGrid);

            // 5-Combo Flattened Catalyst/Tea Comparison Table (click row to inspect above/below)
            const cmpBox = document.createElement("div");
            cmpBox.className = "ict-table-wrap ict-scroll";
            cmpBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:9px 10px;";
            cmpBox.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:4px;">${skillIconHtml("alchemy", 14)}<span>${isZh ? "全部催化剂 / 催化茶方案对比（已自动展平，点击任意行切换详情预览）" : "All Catalyst / Tea Scenarios (click row to preview)"}</span></div>`;

            const cmpTable = document.createElement("table");
            cmpTable.style.cssText = "width:100%;border-collapse:collapse;font-size:11px;";
            cmpTable.innerHTML = `<thead><tr style="color:#9aa4bf;border-bottom:1px solid rgba(255,255,255,0.1);"><th style="text-align:left;padding:4px;">${isZh ? "方案" : "Setup"}</th><th style="text-align:right;padding:4px;">${isZh ? "期望产出" : "Output"}</th><th style="text-align:right;padding:4px;">${isZh ? "催化剂" : "Cat"}</th><th style="text-align:right;padding:4px;">${isZh ? "催化剂制作" : "Cat Craft"}</th><th style="text-align:right;padding:4px;">${isZh ? "转化耗时" : "Act Time"}</th><th style="text-align:right;padding:4px;">${isZh ? "总工时" : "Total Time"}</th><th style="text-align:right;padding:4px;" title="${isZh ? "相对仅喝茶：每多拿 1 个目标多花的总工时" : "Extra total time per additional target vs Tea-only"}">${isZh ? "增量工时/个" : "Extra/Unit"}</th></tr></thead>`;
            const cmpBody = document.createElement("tbody");
            for (const item of cmpResults) {
                const { c, r, cInfo, catsUsed, cCraftSec, cTotalSec } = item;
                const isCur = item === activeItem;
                let marginalText = "—";
                if (c.cat && teaOnlyBase) {
                    const extraOut = r.totalTarget - teaOnlyBase.r.totalTarget;
                    const extraTime = cTotalSec - teaOnlyBase.cTotalSec;
                    if (!cInfo.known) {
                        marginalText = isZh ? "未知" : "N/A";
                    } else if (extraOut > 1e-6 && extraTime > 0) {
                        marginalText = formatAutoDuration(extraTime / extraOut);
                    }
                }
                const tr = document.createElement("tr");
                tr.style.cssText = `cursor:pointer;border-bottom:1px solid rgba(255,255,255,0.06);background:${isCur ? "rgba(88,166,255,0.16)" : "transparent"};`;
                tr.innerHTML = `<td style="padding:4px;">${isCur ? "▶ " : ""}${escapeRcHtml(c.label)}</td><td style="text-align:right;padding:4px;color:#f0b429;font-weight:700;">${fmtRcNum(r.totalTarget, 2)}</td><td style="text-align:right;padding:4px;">${c.cat ? Math.round(catsUsed).toLocaleString() : "0"}</td><td style="text-align:right;padding:4px;color:#bc8cff;">${c.cat ? (cInfo.known ? formatAutoDuration(cCraftSec) : (isZh ? "未知" : "N/A")) : "0"}</td><td style="text-align:right;padding:4px;">${formatAutoDuration(r.totalActionSeconds)}</td><td style="text-align:right;padding:4px;color:#3fb950;font-weight:700;">${c.cat && !cInfo.known ? (isZh ? "缺催化剂工时" : "N/A") : formatAutoDuration(cTotalSec)}</td><td style="text-align:right;padding:4px;color:#9aa4bf;">${marginalText}</td>`;
                tr.addEventListener("click", () => {
                    rareChainUiState.forwardInspectCat = c.cat;
                    rareChainUiState.forwardInspectTea = c.tea;
                    renderRareChainSubPanel(host);
                });
                cmpBody.appendChild(tr);
            }
            cmpTable.appendChild(cmpBody);
            cmpBox.appendChild(cmpTable);
            host.appendChild(cmpBox);

            // Inventory input / override list (compact natural-flow grid, no nested scrollbar)
            const invBox = document.createElement("div");
            invBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:9px 10px;";
            invBox.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:6px;">${itemIconHtml("/items/guzzling_pouch", 14)}<span>${isZh ? "来源库存（自动读自背包，可直接改数字试算）" : "Source Inventory (Auto-loaded from bag, editable)"}</span></div>`;
            const invGrid = document.createElement("div");
            invGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;";
            const validFwdSources = topo.sources.filter((hrid) => {
                const u = solved.unitStats.get(hrid);
                return Boolean(u && ((u.expectedTarget > 0) || invMap.has(hrid)));
            }).sort((a, b) => {
                // Sort by live bag presence (stable while user edits manual quantities!)
                const la = liveMap.get(a) || 0;
                const lb = liveMap.get(b) || 0;
                if ((la > 0) !== (lb > 0)) return la > 0 ? -1 : 1;
                if (la !== lb) return lb - la;
                return (solved.unitStats.get(b)?.expectedTarget || 0) - (solved.unitStats.get(a)?.expectedTarget || 0);
            });
            const invOwnedCount = validFwdSources.filter((h) => (invMap.get(h) || 0) > 0).length;
            const fwdLimit = Math.max(24, invOwnedCount);
            const visibleFwdSources = rareChainUiState.showAllFwdSources
                ? validFwdSources
                : validFwdSources.slice(0, fwdLimit);
            for (const hrid of visibleFwdSources) {
                const u = solved.unitStats.get(hrid);
                const val = invMap.get(hrid) || 0;
                const row = document.createElement("div");
                row.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 7px;border-radius:5px;background:${val > 0 ? "rgba(88,166,255,0.1)" : "#121624"};border:1px solid ${val > 0 ? "rgba(88,166,255,0.35)" : "rgba(255,255,255,0.08)"};`;
                const left = document.createElement("div");
                left.style.cssText = "min-width:0;overflow:hidden;";
                left.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${itemIconHtml(hrid, 15)}<span style="overflow:hidden;text-overflow:ellipsis;">${escapeRcHtml(getSafePanelItemName(hrid))}</span></div><div style="font-size:10px;color:#9aa4bf;">${u.isChest ? (isZh ? "宝箱" : "Chest") : `${(u.rate * 100).toFixed(1)}%`} · 期望 ${fmtRcNum(val * u.expectedTarget, 2)}</div>`;
                const inp = document.createElement("input");
                inp.type = "number";
                inp.dataset.ictimeFocusKey = `rc-inv:${hrid}`;
                inp.min = "0";
                inp.value = val ? String(val) : "";
                inp.placeholder = "0";
                inp.style.cssText = "width:66px;padding:3px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#fff;font-size:11px;text-align:right;";
                inp.addEventListener("change", () => {
                    rareChainUiState.manualInventoryOverrides[hrid] = Math.max(0, Number(inp.value || 0));
                    renderRareChainSubPanel(host);
                });
                row.append(left, inp);
                invGrid.appendChild(row);
            }
            invBox.appendChild(invGrid);
            if (validFwdSources.length > fwdLimit) {
                const moreInvBtn = document.createElement("button");
                moreInvBtn.type = "button";
                moreInvBtn.textContent = rareChainUiState.showAllFwdSources
                    ? (isZh ? `收起未持有来源（仅显示 ${fwdLimit} 项）` : `Show top ${fwdLimit}`)
                    : (isZh ? `展开全部来源（剩余 ${validFwdSources.length - fwdLimit} 项）` : `Show all (${validFwdSources.length - fwdLimit} more)`);
                moreInvBtn.style.cssText = "margin-top:8px;width:100%;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.14);background:#10131f;color:#9aa4bf;";
                moreInvBtn.addEventListener("click", () => {
                    rareChainUiState.showAllFwdSources = !rareChainUiState.showAllFwdSources;
                    renderRareChainSubPanel(host);
                });
                invBox.appendChild(moreInvBtn);
            }
            host.appendChild(invBox);

            // Byproducts summary
            const bypEntries = Array.from(solved.totalByproducts.entries())
                .filter(([h, v]) => h !== "/items/coin" && v > 1e-4)
                .sort((a, b) => b[1] - a[1]);
            if (bypEntries.length > 0) {
                const bypBox = document.createElement("div");
                bypBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:8px 10px;font-size:11px;";
                bypBox.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;margin-bottom:4px;">${itemIconHtml("/items/purples_gift", 14)}<span>${isZh ? "保留副产物期望" : "Kept Byproducts"}</span></div>` +
                    bypEntries.slice(0, 10).map(([h, v]) => `<span style="display:inline-flex;align-items:center;gap:3px;margin:2px 8px 2px 0;color:#c9d1d9;">${itemIconHtml(h, 13)}${escapeRcHtml(getSafePanelItemName(h))}: <strong style="color:#aff5b4;">${fmtRcNum(v, 2)}</strong></span>`).join("");
                host.appendChild(bypBox);
            }
        } else {
            // REVERSE MODE: Best IronCow Time-Cost Route for N target items!
            const revBox = document.createElement("div");
            revBox.style.cssText = "background:#171b2b;border:1px solid rgba(255,255,255,0.10);border-radius:8px;padding:10px;";

            const revHeader = document.createElement("div");
            revHeader.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;";
            const wantWrap = document.createElement("label");
            wantWrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;font-weight:700;";
            wantWrap.innerHTML = `<span>${isZh ? "目标数量:" : "Target Qty:"}</span>`;
            const wantInput = document.createElement("input");
            wantInput.type = "number";
            wantInput.inputMode = "numeric";
            wantInput.dataset.ictimeFocusKey = "rc-rev-qty";
            wantInput.min = "1";
            wantInput.step = "1";
            rareChainUiState.reverseQty = Math.max(1, Math.round(Number(rareChainUiState.reverseQty) || 1));
            wantInput.value = String(rareChainUiState.reverseQty);
            wantInput.style.cssText = "width:76px;padding:4px 6px;border-radius:5px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#f0b429;font-weight:700;text-align:right;";
            wantInput.addEventListener("keydown", (ev) => {
                if (ev.key === "." || ev.key === "," || ev.key === "-" || ev.key === "+" || ev.key === "e" || ev.key === "E") {
                    ev.preventDefault();
                }
            });
            wantInput.addEventListener("change", () => {
                const parsed = Math.max(1, Math.floor(Number(wantInput.value || 1)));
                rareChainUiState.reverseQty = parsed;
                wantInput.value = String(parsed);
                renderRareChainSubPanel(host);
            });
            wantWrap.appendChild(wantInput);
            revHeader.appendChild(wantWrap);

            const sortWrap = document.createElement("div");
            sortWrap.style.cssText = "display:flex;gap:4px;";
            for (const [sk, sl] of [
                ["totalTime", isZh ? "按总铁牛工时" : "Total IC Time"],
                ["actionTime", isZh ? "按转化挂机耗时" : "Transmute Time"],
                ["needed", isZh ? "按所需原料数" : "Source Qty"],
            ]) {
                const sb = document.createElement("button");
                sb.type = "button";
                const act = rareChainUiState.reverseSortKey === sk;
                sb.textContent = sl;
                sb.style.cssText = `padding:3px 7px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid ${act ? "#58a6ff" : "rgba(255,255,255,0.16)"};background:${act ? "rgba(88,166,255,0.2)" : "#121624"};color:${act ? "#fff" : "#9aa4bf"};`;
                sb.addEventListener("click", () => {
                    rareChainUiState.reverseSortKey = sk;
                    renderRareChainSubPanel(host);
                });
                sortWrap.appendChild(sb);
            }
            revHeader.appendChild(sortWrap);
            revBox.appendChild(revHeader);

            const targetHrid0 = topo.targets[0];
            const supportsAttachedRare = typeof ATTACHED_RARE_TARGET_ITEM_HRID_SET !== "undefined" && ATTACHED_RARE_TARGET_ITEM_HRID_SET.has(targetHrid0);
            const attachEnabled = supportsAttachedRare && typeof isAttachedRareYieldEnabled === "function" && isAttachedRareYieldEnabled();

            const revCacheKey = [
                state.calculationRevision,
                chainKey,
                Array.from(activeSet).sort().join(","),
                liveAlchLvl,
                hasLiveTea ? 1 : 0,
                attachEnabled ? 1 : 0,
                teaSecPerAction.toFixed(6),
                Number(liveSummary?.seconds || 0).toFixed(6),
                Number(liveSummary?.equipmentEfficiencyFraction || 0).toFixed(6),
                Number(liveSummary?.buffEfficiencyFraction || 0).toFixed(6),
                Number(liveSummary?.alchemySuccessFraction || 0).toFixed(6),
                Number(liveSummary?.successRateFraction || 0).toFixed(6),
                Number(liveSummary?.conservationFraction || 0).toFixed(6),
            ].join("|");

            if (!_rareChainReverseCache || _rareChainReverseCache.key !== revCacheKey) {
                const conservation = Math.max(0, 1 - Number(liveSummary?.conservationFraction || 0));
                const solvedByCat = new Map();
                const catInfoByHrid = new Map();
                for (const opt of FLATTENED_CATALYST_OPTIONS) {
                    solvedByCat.set(opt.hrid, solveTransmuteMarkovChain({
                        targetHrids: topo.targets,
                        activeHrids: activeSet,
                        sourceHrids: topo.sources,
                        actionSummary: liveSummary,
                        catalystItemHrid: opt.hrid,
                        teaSecondsPerAction: teaSecPerAction,
                    }));
                    catInfoByHrid.set(opt.hrid, getCatalystUnitTimeInfo(opt.hrid));
                }

                const srcUnitSecMap = new Map();
                const unpricedMap = new Map();
                const baseRows = [];
                const solvedBase = solvedByCat.get("");
                for (const hrid of topo.sources) {
                    const u0 = solvedBase?.unitStats?.get(hrid);
                    if (!u0 || !(u0.expectedTarget > 1e-9)) continue;
                    const zhName = getSafePanelItemName(hrid);
                    const enName = state.itemDetailMap?.[hrid]?.name || hrid;
                    let srcUnitSec = srcUnitSecMap.get(hrid);
                    if (srcUnitSec === undefined) {
                        srcUnitSec = calculateItemSeconds(hrid);
                        srcUnitSecMap.set(hrid, srcUnitSec);
                    }
                    let unpricedInputs = unpricedMap.get(hrid);
                    if (unpricedInputs === undefined) {
                        unpricedInputs = getUnpricedCombatInputsForItem(hrid);
                        unpricedMap.set(hrid, unpricedInputs);
                    }

                    const srcAttachPerUnit = (attachEnabled && typeof getAttachedRareYieldPerItem === "function")
                        ? Math.max(0, Number(getAttachedRareYieldPerItem(hrid, targetHrid0) || 0))
                        : 0;
                    const optsToEmit = u0.expectedCatalysts <= 1e-9
                        ? [FLATTENED_CATALYST_OPTIONS[0]]
                        : FLATTENED_CATALYST_OPTIONS;
                    for (const catOpt of optsToEmit) {
                        const solvedCat = solvedByCat.get(catOpt.hrid);
                        const u = solvedCat?.unitStats?.get(hrid);
                        if (!u || !(u.expectedTarget > 1e-9)) continue;
                        let netAttachPerUnit = 0;
                        if (srcAttachPerUnit > 0) {
                            let keptByproductAttach = 0;
                            if (u.byproducts && u.byproducts.size > 0 && typeof getAttachedRareYieldPerItem === "function") {
                                for (const [bh, bq] of u.byproducts.entries()) {
                                    if (!(bq > 0)) continue;
                                    const bAttach = bh === hrid ? srcAttachPerUnit : Math.max(0, Number(getAttachedRareYieldPerItem(bh, targetHrid0) || 0));
                                    if (bAttach > 0) keptByproductAttach += bq * bAttach;
                                }
                            }
                            netAttachPerUnit = Math.max(0, srcAttachPerUnit - keptByproductAttach);
                        }
                        const effectiveTargetPerUnit = u.expectedTarget + netAttachPerUnit;
                        if (!(effectiveTargetPerUnit > 1e-9)) continue;
                        const catInfo = catInfoByHrid.get(catOpt.hrid);
                        const catOk = !catOpt.hrid || catInfo.known;
                        const unitNeeded = 1 / effectiveTargetPerUnit;
                        const unitActionTime = unitNeeded * u.expectedActionSeconds;
                        const unitTeaTime = unitNeeded * u.expectedTeaSeconds;
                        const unitCats = catOpt.hrid ? unitNeeded * u.expectedCatalysts * conservation : 0;
                        const unitCatCraftTime = catInfo.known ? unitCats * catInfo.seconds : 0;

                        let timeTier = 2;
                        let unitTotalTime = Infinity;
                        let failReason = "";

                        const srcValid = Number.isFinite(srcUnitSec) && (srcUnitSec > 0 || (srcUnitSec === 0 && isIntentionalZeroTimeItem(hrid)));
                        if (catOk && srcValid) {
                            timeTier = 0;
                            unitTotalTime = unitNeeded * srcUnitSec + unitActionTime + unitTeaTime + unitCatCraftTime;
                        } else {
                            timeTier = 2;
                            unitTotalTime = Infinity;
                            failReason = !catOk
                                ? (isZh ? "催化剂制作耗时未知（∞）" : "Catalyst craft time N/A (∞)")
                                : (state.itemFailureReasonCache?.get(hrid) || (isZh ? "该材料当前未配置战斗/特殊来源（按 ∞ 无限时间计）" : "Unconfigured combat/special source (∞)"));
                        }

                        baseRows.push({
                            hrid,
                            zhName,
                            enName,
                            zhLower: zhName.toLowerCase(),
                            enLower: enName.toLowerCase(),
                            catalystHrid: catOpt.hrid,
                            catOpt,
                            catInfo,
                            solvedRef: solvedCat,
                            u,
                            isChest: u.isChest,
                            rate: u.rate,
                            unitNeeded,
                            unitActionTime,
                            unitTeaTime,
                            unitCats,
                            unitCatCraftTime,
                            transmuteTargetPerUnit: u.expectedTarget,
                            attachTargetPerUnit: netAttachPerUnit,
                            effectiveTargetPerUnit,
                            timeTier,
                            unitTotalTime,
                            unpricedInputs,
                            failReason,
                        });
                    }
                }
                if (targetHrid0 === "/items/sunstone") {
                    const farmRows = buildSunstoneCombatZoneFarmRows(topo, solvedByCat, catInfoByHrid, conservation);
                    for (let i = 0; i < farmRows.length; i += 1) {
                        baseRows.push(farmRows[i]);
                    }
                }
                _rareChainReverseCache = { key: revCacheKey, conservation, baseRows };
            }

            const { conservation, baseRows } = _rareChainReverseCache;
            const want = Math.max(1, Math.floor(Number(rareChainUiState.reverseQty || 1)));

            const formulaHint = document.createElement("div");
            formulaHint.style.cssText = "font-size:11px;color:#9aa4bf;margin-bottom:6px;";
            formulaHint.textContent = isZh
                ? `总铁牛工时 = 原料工时 + 转化耗时 + 催化茶耗时 + 催化剂制作耗时${attachEnabled ? "（已计入生产原料附带的油/线/枝掉落）" : ""}（已自动展平无/转化/至高三种催化剂方案并统一排序）`
                : `Total IC Time = Source + Transmute + Tea + Catalyst Craft${attachEnabled ? " (includes production-attached rare drops)" : ""} (all catalyst variants flattened & ranked together)`;
            revBox.appendChild(formulaHint);

            // Search + filter bar for flattened routes
            const filterRow = document.createElement("div");
            filterRow.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px;";
            const revSearch = document.createElement("input");
            revSearch.type = "text";
            revSearch.dataset.ictimeFocusKey = "rc-rev-search";
            revSearch.value = rareChainUiState.reverseSearchQuery || "";
            revSearch.placeholder = isZh ? "筛选上游来源或催化剂（支持中文拼音输入）..." : "Filter sources or catalysts...";
            revSearch.style.cssText = "padding:4px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";
            let revSearchDebounced = null;
            const revSearchWrap = wrapClearableSearchInput(revSearch, {
                wrapperCss: "flex:1;min-width:180px;",
                debouncedHandle: { cancel: () => revSearchDebounced?.cancel?.() },
                onClear: () => {
                    rareChainUiState.reverseSearchQuery = "";
                    renderReverseResultsInto(revResultsWrap);
                },
            });
            const onlyPricedLbl = document.createElement("label");
            onlyPricedLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;cursor:pointer;";
            const onlyPricedChk = document.createElement("input");
            onlyPricedChk.type = "checkbox";
            onlyPricedChk.checked = Boolean(rareChainUiState.reverseOnlyPriced);
            onlyPricedChk.addEventListener("change", () => {
                rareChainUiState.reverseOnlyPriced = onlyPricedChk.checked;
                renderRareChainSubPanel(host);
            });
            onlyPricedLbl.append(onlyPricedChk, document.createTextNode(isZh ? "仅显示已计工时路线" : "Priced routes only"));
            const noRareLbl = document.createElement("label");
            noRareLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;cursor:pointer;";
            noRareLbl.title = isZh ? "隐藏仅来自稀有掉落表（rareDropTable）或宝箱容器的原料路线" : "Hide routes using rare-drop-only items";
            const noRareChk = document.createElement("input");
            noRareChk.type = "checkbox";
            noRareChk.checked = Boolean(rareChainUiState.reverseExcludeRareDrops);
            noRareChk.addEventListener("change", () => {
                rareChainUiState.reverseExcludeRareDrops = noRareChk.checked;
                renderRareChainSubPanel(host);
            });
            noRareLbl.append(noRareChk, document.createTextNode(isZh ? "不含稀有掉落" : "No rare drops"));
            filterRow.append(revSearchWrap || revSearch, onlyPricedLbl, noRareLbl);
            if (supportsAttachedRare) {
                const attachLbl = document.createElement("label");
                attachLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#aff5b4;cursor:pointer;";
                attachLbl.title = isZh
                    ? "开启后，油/线/枝的最省工时路线与物品悬浮窗定价都会计入挤奶/制酪/采集/伐木/缝纫/制作等上游生产过程中附带掉落的稀有产出（已抵扣保留副产）。"
                    : "When enabled, both Best Route and item tooltips include net production-attached rare drops for Oil/Thread/Branch.";
                const attachChk = document.createElement("input");
                attachChk.type = "checkbox";
                attachChk.checked = attachEnabled;
                attachChk.addEventListener("change", () => {
                    if (typeof setAttachedRareYieldEnabled === "function") {
                        setAttachedRareYieldEnabled(attachChk.checked);
                    }
                    renderRareChainSubPanel(host);
                });
                attachLbl.append(attachChk, document.createTextNode(isZh ? "计入生产附带产出" : "Include production rare drops"));
                filterRow.appendChild(attachLbl);
            }
            revBox.appendChild(filterRow);

            const revResultsWrap = document.createElement("div");

            function renderReverseResultsInto(targetWrap) {
                targetWrap.replaceChildren();
                const revQuery = String(rareChainUiState.reverseSearchQuery || "").trim().toLowerCase();
                const rows = [];
                for (let i = 0; i < baseRows.length; i += 1) {
                    const br = baseRows[i];
                    if (rareChainUiState.reverseOnlyPriced && br.timeTier === 2) continue;
                    if (rareChainUiState.reverseExcludeRareDrops && !br.isCombatZoneFarm && typeof isRareDropSourceItem === "function" && isRareDropSourceItem(br.hrid)) continue;
                    if (revQuery) {
                        const catTxt = `${br.catOpt.labelZh} ${br.catOpt.shortZh} ${br.catOpt.labelEn}`.toLowerCase();
                        if (!br.zhLower.includes(revQuery) && !br.enLower.includes(revQuery) && !br.hrid.includes(revQuery) && !catTxt.includes(revQuery)) {
                            continue;
                        }
                    }
                    const totalTime = br.timeTier === 2 ? Infinity : br.unitTotalTime * want;
                    rows.push({
                        isCombatZoneFarm: Boolean(br.isCombatZoneFarm),
                        combatFarmMeta: br.combatFarmMeta || null,
                        combatTime: br.isCombatZoneFarm ? br.unitCombatTime * want : 0,
                        consumableTime: br.isCombatZoneFarm ? br.unitConsumableTime * want : 0,
                        totalActions: br.isCombatZoneFarm ? br.unitActionsPerTarget * want : 0,
                        hrid: br.hrid,
                        zhName: br.zhName,
                        catalystHrid: br.catalystHrid,
                        catOpt: br.catOpt,
                        catInfo: br.catInfo,
                        solvedRef: br.solvedRef,
                        u: br.u,
                        isChest: br.isChest,
                        rate: br.rate,
                        needed: br.unitNeeded * want,
                        actionTime: br.unitActionTime * want,
                        teaTime: br.unitTeaTime * want,
                        cats: br.unitCats * want,
                        catCraftTime: br.unitCatCraftTime * want,
                        transmuteTargetPerUnit: br.transmuteTargetPerUnit,
                        attachTargetPerUnit: br.attachTargetPerUnit,
                        effectiveTargetPerUnit: br.effectiveTargetPerUnit,
                        timeTier: br.timeTier,
                        totalTime,
                        sortTotalTime: totalTime,
                        unpricedInputs: br.unpricedInputs,
                        failReason: br.failReason,
                    });
                }

                const sk = rareChainUiState.reverseSortKey;
                rows.sort((a, b) => compareReverseRows(a, b, sk));

                const pricedCount = rows.filter((r) => r.timeTier === 0).length;
                const missingCount = rows.filter((r) => r.timeTier === 2).length;
                const statLine = document.createElement("div");
                statLine.style.cssText = "font-size:11px;color:#9aa4bf;margin-bottom:6px;";
                statLine.textContent = isZh
                    ? `共 ${rows.length} 条方案（来源×催化剂已展平）：完整工时 ${pricedCount} 条 · 无限时间/未配置 ${missingCount} 条（点击任意行可弹窗查看全链路计算）`
                    : `${rows.length} flattened routes: ${pricedCount} priced · ${missingCount} infinite/unconfigured (click any row for details)`;
                targetWrap.appendChild(statLine);

                const rTableWrap = document.createElement("div");
                rTableWrap.className = "ict-table-wrap ict-scroll";
                const rTable = document.createElement("table");
                rTable.className = "ict-table";
                rTable.style.cssText = "width:100%;border-collapse:collapse;font-size:11px;";
                rTable.innerHTML = `<thead><tr style="color:#9aa4bf;border-bottom:1px solid rgba(255,255,255,0.1);"><th style="text-align:left;padding:4px;">${isZh ? "上游来源（点击看详情）" : "Source (click for details)"}</th><th style="text-align:left;padding:4px;">${isZh ? "催化剂" : "Catalyst"}</th><th style="text-align:right;padding:4px;">${isZh ? "所需数量" : "Needed"}</th><th class="ict-col-wide" style="text-align:right;padding:4px;">${isZh ? "催化剂消耗" : "Cat Cost"}</th><th class="ict-col-wide" style="text-align:right;padding:4px;">${isZh ? "转化耗时" : "Transmute"}</th><th style="text-align:right;padding:4px;">${isZh ? "总工时" : "Total IC Time"}</th></tr></thead>`;
                const rBody = document.createElement("tbody");
                const revLimit = 40;
                const revMaxCap = 200;
                const showCount = rareChainUiState.showAllRevRows
                    ? Math.min(rows.length, revMaxCap)
                    : Math.min(rows.length, revLimit);
                for (let i = 0; i < showCount; i += 1) {
                    const r = rows[i];
                    const tr = document.createElement("tr");
                    tr.style.cssText = "border-bottom:1px solid rgba(255,255,255,0.06);cursor:pointer;transition:background 0.12s;";
                    tr.title = isZh ? "点击弹窗查看完整全链路计算过程" : "Click to inspect full chain calculation";
                    tr.addEventListener("mouseenter", () => {
                        tr.style.background = "rgba(88,166,255,0.12)";
                    });
                    tr.addEventListener("mouseleave", () => {
                        tr.style.background = "transparent";
                    });
                    tr.addEventListener("click", () => {
                        openRareChainRouteDetailModal({
                            def,
                            topo,
                            row: r,
                            want,
                            solved: r.solvedRef,
                            liveSummary,
                            catalystHrid: r.catalystHrid,
                            catInfo: r.catInfo,
                            conservation,
                            teaSecPerAction,
                        });
                    });

                    let badgeHtml = r.isCombatZoneFarm
                        ? `<span style="color:#3fb950;font-size:10px;border:1px solid rgba(63,185,80,0.45);border-radius:3px;padding:0 3px;background:rgba(63,185,80,0.12);">${isZh ? "战斗专刷" : "Combat Farm"}</span> <span style="color:#8b949e;">(${fmtRcNum(r.combatFarmMeta?.eph || 0, 0)} EPH)</span>`
                        : r.isChest
                            ? '<span style="color:#f0b429;font-size:10px;">[箱]</span>'
                            : `<span style="color:#8b949e;">(${(r.rate * 100).toFixed(0)}%)</span>`;
                    if (r.unpricedInputs.length > 0) {
                        const tip = (isZh ? "含未配置战斗/特殊来源（按 ∞ 计）：" : "Unconfigured inputs (∞): ") + r.unpricedInputs.join("、");
                        badgeHtml += ` <span title="${escapeRcHtml(tip)}" style="color:#f85149;font-size:10px;border:1px solid rgba(248,81,73,0.45);border-radius:3px;padding:0 3px;">${isZh ? "缺来源 ∞" : "Missing ∞"}</span>`;
                    }

                    const catBadgeHtml = r.isChest
                        ? `<span style="color:#6e7681;font-size:10px;">—</span>`
                        : `<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:600;color:${r.catOpt.color};background:${r.catOpt.bg};border:1px solid ${r.catOpt.border};white-space:nowrap;">${escapeRcHtml(isZh ? r.catOpt.shortZh : r.catOpt.shortEn)}</span>`;

                    const catCellHtml = !r.catalystHrid
                        ? `<span style="color:#6e7681;">0</span>`
                        : `${Math.round(r.cats).toLocaleString()} <span style="color:#bc8cff;">(${r.catInfo.known ? formatAutoDuration(r.catCraftTime) : (isZh ? "未知" : "N/A")})</span>`;

                    let totalCellHtml;
                    if (r.timeTier === 0) {
                        totalCellHtml = `<span style="color:#3fb950;font-weight:700;">${formatAutoDuration(r.totalTime)}</span>`;
                    } else {
                        const shortReason = r.failReason.length > 14 ? `${r.failReason.slice(0, 14)}…` : r.failReason;
                        totalCellHtml = `<span title="${escapeRcHtml(r.failReason)}" style="color:#f85149;font-weight:700;">∞</span> <span title="${escapeRcHtml(r.failReason)}" style="color:#8b949e;font-size:10px;">${escapeRcHtml(shortReason)}</span>`;
                    }

                    if (i === 0 && r.timeTier === 0) tr.classList.add("is-best-row");
                    const srcRowIcon = r.isCombatZoneFarm
                        ? getCombatZoneIconHtml(r.hrid, null, 15)
                        : itemIconHtml(r.hrid, 15);
                    const bestTagHtml = i === 0 && r.timeTier === 0
                        ? `<span style="font-size:9px;padding:1px 4px;border-radius:3px;background:rgba(63,185,80,0.18);color:#3fb950;border:1px solid rgba(63,185,80,0.45);font-weight:700;">${isZh ? "最优" : "Best"}</span> `
                        : "";
                    const neededCellHtml = r.isCombatZoneFarm ? `${fmtRcNum(r.needed, 2)}h` : fmtRcNum(r.needed, 1);
                    tr.innerHTML = `<td style="padding:4px;"><div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">${srcRowIcon}${bestTagHtml}<span style="text-decoration:underline dotted rgba(88,166,255,0.55);text-underline-offset:2px;">${escapeRcHtml(r.zhName)}</span> ${badgeHtml}</div></td><td style="padding:4px;">${catBadgeHtml}</td><td style="text-align:right;padding:4px;color:#f0b429;font-weight:700;">${neededCellHtml}</td><td class="ict-col-wide" style="text-align:right;padding:4px;white-space:nowrap;">${catCellHtml}</td><td class="ict-col-wide" style="text-align:right;padding:4px;">${formatAutoDuration(r.actionTime)}</td><td style="text-align:right;padding:4px;">${totalCellHtml}</td>`;
                    rBody.appendChild(tr);
                }
                rTable.appendChild(rBody);
                rTableWrap.appendChild(rTable);
                targetWrap.appendChild(rTableWrap);
                if (rows.length > revLimit) {
                    const maxCapped = Math.min(rows.length, revMaxCap);
                    const moreRevBtn = document.createElement("button");
                    moreRevBtn.type = "button";
                    moreRevBtn.textContent = rareChainUiState.showAllRevRows
                        ? (isZh ? `收起（仅显示前 ${revLimit} 条）` : `Show top ${revLimit}`)
                        : (isZh ? `展开更多路线（当前 ${revLimit} / 共 ${maxCapped} 条）` : `Show more (${revLimit} / ${maxCapped})`);
                    moreRevBtn.style.cssText = "margin-top:8px;width:100%;padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.14);background:#10131f;color:#9aa4bf;";
                    moreRevBtn.addEventListener("click", () => {
                        rareChainUiState.showAllRevRows = !rareChainUiState.showAllRevRows;
                        renderReverseResultsInto(targetWrap);
                    });
                    targetWrap.appendChild(moreRevBtn);
                }
            }

            revSearchDebounced = bindImeDebouncedInput(revSearch, (val) => {
                rareChainUiState.reverseSearchQuery = val;
                renderReverseResultsInto(revResultsWrap);
            }, 300);
            renderReverseResultsInto(revResultsWrap);

            revBox.appendChild(revResultsWrap);
            host.appendChild(revBox);
        }
    }
