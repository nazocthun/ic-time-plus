    // =========================================================================
    // [ICTime-Mod] Essence Source Planner Panel UI
    // Categorized multi-source comparison for Skilling, Combat, and Dungeon
    // (including Labyrinth) Essences, matching the Alchemy panel UX.
    // =========================================================================

    const ESSENCE_CATEGORY_DEFS = [
        {
            id: "skilling",
            nameZh: "生活精华",
            nameEn: "Skilling Essences",
            hrids: [
                "/items/milking_essence",
                "/items/foraging_essence",
                "/items/woodcutting_essence",
                "/items/cheesesmithing_essence",
                "/items/crafting_essence",
                "/items/tailoring_essence",
                "/items/cooking_essence",
                "/items/brewing_essence",
                "/items/alchemy_essence",
                "/items/enhancing_essence",
            ],
        },
        {
            id: "combat",
            nameZh: "战斗精华",
            nameEn: "Combat Essences",
            hrids: [
                "/items/swamp_essence",
                "/items/aqua_essence",
                "/items/jungle_essence",
                "/items/gobo_essence",
                "/items/eyessence",
                "/items/sorcerer_essence",
                "/items/bear_essence",
                "/items/golem_essence",
                "/items/twilight_essence",
                "/items/abyssal_essence",
            ],
        },
        {
            id: "dungeon",
            nameZh: "地牢精华（含迷宫）",
            nameEn: "Dungeon & Labyrinth Essences",
            hrids: [
                "/items/chimerical_essence",
                "/items/sinister_essence",
                "/items/enchanted_essence",
                "/items/pirate_essence",
                "/items/labyrinth_essence",
            ],
        },
    ];

    const DECOMPOSE_CATALYST_OPTIONS = [
        { hrid: "", shortZh: "无", shortEn: "None", color: "#8b949e", bg: "rgba(255,255,255,0.06)", border: "rgba(255,255,255,0.14)" },
        { hrid: "/items/catalyst_of_decomposition", shortZh: "分解 +15%", shortEn: "Decomp +15%", color: "#79b8ff", bg: "rgba(88,166,255,0.14)", border: "rgba(88,166,255,0.4)" },
        { hrid: "/items/prime_catalyst", shortZh: "至高 +25%", shortEn: "Prime +25%", color: "#d2a8ff", bg: "rgba(188,140,255,0.16)", border: "rgba(188,140,255,0.45)" },
    ];

    const ATTACHED_ESSENCE_YIELD_STORAGE_KEY = "ICTime_IncludeAttachedEssenceYield_v1";
    let _attachedEssenceYieldCached = null;
    const _attachedEssenceYieldMemo = new Map();

    function isAttachedEssenceYieldEnabled() {
        if (_attachedEssenceYieldCached !== null) return _attachedEssenceYieldCached;
        try {
            const raw = localStorage.getItem(ATTACHED_ESSENCE_YIELD_STORAGE_KEY);
            _attachedEssenceYieldCached = raw === null ? true : (raw === "1" || raw === "true");
        } catch (_e) {
            _attachedEssenceYieldCached = true;
        }
        return _attachedEssenceYieldCached;
    }

    function setAttachedEssenceYieldEnabled(enabled) {
        const next = Boolean(enabled);
        _attachedEssenceYieldCached = next;
        _attachedEssenceYieldMemo.clear();
        if (typeof isTestServer === "undefined" || !isTestServer) {
            try {
                localStorage.setItem(ATTACHED_ESSENCE_YIELD_STORAGE_KEY, next ? "1" : "0");
            } catch (_e) { /* ignore storage errors */ }
        }
        if (typeof clearCaches === "function") clearCaches();
        if (typeof rerenderTimeCalculatorPanel === "function") rerenderTimeCalculatorPanel();
        if (typeof hideIctimeDetailPanel === "function") hideIctimeDetailPanel();
        if (typeof refreshOpenTooltips === "function") refreshOpenTooltips();
        if (typeof updateBattleLootTimePanels === "function") updateBattleLootTimePanels();
        if (typeof renderAlchemyTransmuteInference === "function") renderAlchemyTransmuteInference();
        if (typeof renderEnhancingRecommendation === "function") renderEnhancingRecommendation();
        return next;
    }

    function getActionEssenceFindFraction(action) {
        if (!action?.type) return 0;
        const skillId = action.type.replace("/action_types/", "");
        const bonuses = typeof getNoncombatLoadoutBonuses === "function"
            ? getNoncombatLoadoutBonuses(action.type)
            : { totals: {}, talismanBuffs: [] };
        const totals = bonuses?.totals || {};
        const globalBuffs = typeof getGlobalActionBuffs === "function"
            ? getGlobalActionBuffs(action.type, bonuses?.talismanBuffs || [])
            : [];
        const equipEss = Number(totals[`${skillId}EssenceFind`] || 0) + Number(totals.skillingEssenceFind || 0);
        const buffEss = typeof sumBuffsByType === "function" ? sumBuffsByType(globalBuffs, "/buff_types/essence_find") : 0;
        return Math.max(0, equipEss + buffEss);
    }

    function getDirectEssenceOutputCountPerAction(action, targetEssenceHrid, summary) {
        if (!action || !targetEssenceHrid) return 0;
        const drops = action.essenceDropTable;
        if (!Array.isArray(drops) || drops.length === 0) return 0;
        const efficiencyMultiplier = 1 + Math.max(0, Number(summary?.efficiencyFraction || 0));
        const essenceFindMultiplier = Math.max(0, 1 + getActionEssenceFindFraction(action));
        let total = 0;
        for (const drop of drops) {
            if (drop?.itemHrid !== targetEssenceHrid) continue;
            total += typeof getExpectedDropCount === "function"
                ? getExpectedDropCount(drop)
                : clamp01(Number(drop.dropRate || 0)) * ((Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2);
        }
        return total * efficiencyMultiplier * essenceFindMultiplier;
    }

    function getAttachedEssenceYieldPerItem(itemHrid, targetEssenceHrid, stack = new Set()) {
        if (!itemHrid || !targetEssenceHrid) return 0;
        const cacheKey = `${itemHrid}::${targetEssenceHrid}`;
        if (_attachedEssenceYieldMemo.has(cacheKey)) {
            return _attachedEssenceYieldMemo.get(cacheKey);
        }
        if (stack.has(cacheKey)) return 0;

        const action = typeof findActionForItem === "function" ? findActionForItem(itemHrid) : null;
        if (!action || typeof getActionSummary !== "function" || typeof getEffectiveOutputCountPerAction !== "function") {
            _attachedEssenceYieldMemo.set(cacheKey, 0);
            return 0;
        }
        const summary = getActionSummary(action);
        const outputCount = getEffectiveOutputCountPerAction(action, itemHrid, summary);
        if (!Number.isFinite(outputCount) || outputCount <= 0) {
            _attachedEssenceYieldMemo.set(cacheKey, 0);
            return 0;
        }

        stack.add(cacheKey);
        let propagated = 0;
        const inputs = typeof getAdjustedInputs === "function" ? getAdjustedInputs(action, summary) : (action.inputItems || []);
        for (const input of inputs) {
            if (!input?.itemHrid) continue;
            const childYield = getAttachedEssenceYieldPerItem(input.itemHrid, targetEssenceHrid, stack);
            if (Number.isFinite(childYield) && childYield > 0) {
                propagated += Number(input.count || 0) * childYield;
            }
        }
        stack.delete(cacheKey);

        const direct = getDirectEssenceOutputCountPerAction(action, targetEssenceHrid, summary);
        const result = (direct + propagated) / outputCount;
        const safeResult = Number.isFinite(result) && result > 0 ? result : 0;
        _attachedEssenceYieldMemo.set(cacheKey, safeResult);
        return safeResult;
    }

    const essencePanelUiState = {
        categoryId: "skilling", // "skilling" | "combat" | "dungeon"
        selectedEssenceByCat: {
            skilling: "/items/milking_essence",
            combat: "/items/swamp_essence",
            dungeon: "/items/chimerical_essence",
        },
        targetQty: 1000,
        searchQuery: "",
        onlyPriced: false,
        excludeRareDrops: false,
        showAllRows: false,
    };

    let _rareDropSetActionRef = null;
    let _rareDropSetMonsterRef = null;
    let _rareDropItemHridSet = null;
    let _pureCombatRareHridSet = null;
    const _usesCombatRareMemo = new Map();

    function getRareDropItemHridSet() {
        const actionMap = state.actionDetailMap || null;
        const monsterMap = state.cachedInitClientData?.combatMonsterDetailMap || null;
        if (_rareDropItemHridSet && _rareDropSetActionRef === actionMap && _rareDropSetMonsterRef === monsterMap) {
            return _rareDropItemHridSet;
        }
        const normalSet = new Set();
        const rareSet = new Set();
        const combatRareSet = new Set();

        for (const action of Object.values(actionMap || {})) {
            if (!action) continue;
            for (const out of action.outputItems || []) {
                if (out?.itemHrid) normalSet.add(out.itemHrid);
            }
            for (const drop of action.dropTable || []) {
                if (drop?.itemHrid) normalSet.add(drop.itemHrid);
            }
            for (const rdrop of action.rareDropTable || []) {
                if (rdrop?.itemHrid) rareSet.add(rdrop.itemHrid);
            }
        }
        for (const monster of Object.values(monsterMap || {})) {
            if (!monster) continue;
            for (const drop of monster.dropTable || []) {
                const h = drop?.itemHrid;
                if (!h || h === "/items/coin") continue;
                const rate = Number(drop.dropRate || 0);
                const isEssence = typeof ZERO_TIME_COMBAT_ESSENCE_HRIDS !== "undefined" && ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(h);
                if (rate > 0.05 || isEssence) {
                    normalSet.add(h);
                } else if (rate > 0) {
                    rareSet.add(h);
                    combatRareSet.add(h);
                }
            }
            for (const rdrop of monster.rareDropTable || []) {
                if (rdrop?.itemHrid) {
                    rareSet.add(rdrop.itemHrid);
                    combatRareSet.add(rdrop.itemHrid);
                }
            }
        }
        if (typeof SPECIAL_GATHERING_BYPRODUCTS !== "undefined") {
            for (const hrid of Object.keys(SPECIAL_GATHERING_BYPRODUCTS)) {
                normalSet.add(hrid);
            }
        }
        const result = new Set();
        for (const hrid of rareSet) {
            if (!normalSet.has(hrid)) result.add(hrid);
        }
        const pureCombatRare = new Set();
        for (const hrid of combatRareSet) {
            if (!normalSet.has(hrid)) pureCombatRare.add(hrid);
        }
        if (typeof LOOT_CONTAINER_HRIDS !== "undefined") {
            for (const hrid of LOOT_CONTAINER_HRIDS) {
                if (!normalSet.has(hrid)) result.add(hrid);
            }
        }
        if (typeof CRATE_MIRROR_SOURCE_HRIDS !== "undefined") {
            for (const hrid of CRATE_MIRROR_SOURCE_HRIDS) {
                if (!normalSet.has(hrid)) result.add(hrid);
            }
        }
        _rareDropSetActionRef = actionMap;
        _rareDropSetMonsterRef = monsterMap;
        _rareDropItemHridSet = result;
        _pureCombatRareHridSet = pureCombatRare;
        _usesCombatRareMemo.clear();
        return result;
    }

    function itemUsesCombatRareDrop(itemHrid, stack = new Set()) {
        if (!itemHrid) return false;
        getRareDropItemHridSet();
        if (_pureCombatRareHridSet?.has(itemHrid)) return true;
        if (_usesCombatRareMemo.has(itemHrid)) return _usesCombatRareMemo.get(itemHrid);
        if (stack.has(itemHrid)) return false;

        const action = typeof findActionForItem === "function" ? findActionForItem(itemHrid) : null;
        if (!action || !Array.isArray(action.inputItems) || action.inputItems.length === 0) {
            _usesCombatRareMemo.set(itemHrid, false);
            return false;
        }
        stack.add(itemHrid);
        let uses = false;
        for (const inp of action.inputItems) {
            if (inp?.itemHrid && itemUsesCombatRareDrop(inp.itemHrid, stack)) {
                uses = true;
                break;
            }
        }
        stack.delete(itemHrid);
        _usesCombatRareMemo.set(itemHrid, uses);
        return uses;
    }

    function isRareDropSourceItem(itemHrid) {
        if (!itemHrid) return false;
        return getRareDropItemHridSet().has(itemHrid) || itemUsesCombatRareDrop(itemHrid);
    }

    function getEssenceDecomposeActionSummary() {
        const decomposeAction = state.actionDetailMap?.["/actions/alchemy/decompose"];
        if (decomposeAction && typeof getActionSummary === "function") {
            return getActionSummary(decomposeAction);
        }
        return {
            seconds: 20,
            effectiveLevel: typeof getSkillLevel === "function" ? getSkillLevel("/skills/alchemy") : 1,
            alchemySuccessFraction: 0,
            successRateFraction: 0,
            efficiencyFraction: 0,
            conservationFraction: 0,
            teaBuffs: { activeTeas: [], durationSeconds: 300 },
        };
    }

    function computeDecomposeCatalystUnitInfo(catHrid) {
        if (!catHrid) return { known: true, seconds: 0 };
        const sec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(catHrid) : null;
        if (sec != null && Number.isFinite(sec) && sec > 0) {
            return { known: true, seconds: sec };
        }
        return { known: false, seconds: Infinity };
    }

    function buildEssenceSourceRows(essenceHrid, targetQty = 1000) {
        const qty = Math.max(1, Math.floor(Number(targetQty || 1)));
        const rows = [];
        const itemMap = state.itemDetailMap || {};

        // 1. Combat Zone EPH sources (if any configured zone drops this essence)
        if (typeof getConfiguredCombatZoneHourlySnapshots === "function") {
            const snaps = getConfiguredCombatZoneHourlySnapshots();
            for (const snap of snaps) {
                const dph = Number(snap.dropsPerHourMap?.get(essenceHrid) || 0);
                if (!(dph > 0)) continue;
                const combatSecPerItem = 3600 / dph;
                const consSecPerItem = Number(snap.consumableSecondsPerHour || 0) / dph;
                const unitTotalSeconds = Number(snap.effectiveHourSeconds || 3600) / dph;
                const hoursNeeded = qty / dph;
                rows.push({
                    sourceKind: "combat_eph",
                    sourceHrid: snap.zoneHrid,
                    sourceName: snap.zoneName || snap.zoneHrid,
                    subLabel: `${snap.partySize || 1}P T${snap.tier} · ${fmtRcNum(snap.eph, 0)} EPH${snap.loadoutName ? ` · ${snap.loadoutName}` : ""}`,
                    catalystHrid: "",
                    catalystOpt: DECOMPOSE_CATALYST_OPTIONS[0],
                    rateLabel: `${fmtRcNum(dph, 1)}/${isZh ? "时" : "h"}`,
                    neededLabel: `${fmtRcNum(hoursNeeded, 2)}${isZh ? "时" : "h"}`,
                    neededCount: hoursNeeded,
                    actionSeconds: hoursNeeded * 3600,
                    teaSeconds: 0,
                    catalystSeconds: 0,
                    sourceMaterialSeconds: hoursNeeded * Number(snap.consumableSecondsPerHour || 0),
                    unitTotalSeconds,
                    totalSeconds: qty * unitTotalSeconds,
                    isPriced: Number.isFinite(unitTotalSeconds) && unitTotalSeconds > 0,
                    combatSnap: snap,
                    dropsPerHour: dph,
                });
            }
        }

        // 2. Dungeon Chest sources (for the 4 dungeon essences)
        const dungeonCatalog = typeof getDungeonTimeCatalog === "function" ? getDungeonTimeCatalog() : null;
        const chestsMap = dungeonCatalog?.chests || (typeof DUNGEON_CHEST_CONFIG !== "undefined" ? DUNGEON_CHEST_CONFIG : {});
        for (const [chestHrid, cfg] of Object.entries(chestsMap)) {
            const drops = Array.isArray(cfg?.drops) ? cfg.drops : [];
            let expPerChest = 0;
            for (const d of drops) {
                if (d?.itemHrid !== essenceHrid) continue;
                const rate = Number(d.dropRate || 0);
                const avg = (Number(d.minCount || 0) + Number(d.maxCount || 0)) / 2;
                expPerChest += rate * avg;
            }
            if (!(expPerChest > 0)) continue;
            const chestEntry = typeof getConfiguredTimeCalculatorEntry === "function"
                ? getConfiguredTimeCalculatorEntry(chestHrid)
                : null;
            const chestSummary = chestEntry && typeof getTimeCalculatorEntrySummary === "function"
                ? getTimeCalculatorEntrySummary(chestEntry)
                : null;
            const secPerChest = Number(chestSummary?.secondsPerChest || 0);
            const openKeyHrid = cfg.keyItemHrid || "";
            const keySec = openKeyHrid && typeof calculateItemSeconds === "function" ? Number(calculateItemSeconds(openKeyHrid) || 0) : 0;
            const openCost = secPerChest > 0 && keySec > 0 && typeof getDungeonMaterialOpenCost === "function"
                ? getDungeonMaterialOpenCost(chestHrid, secPerChest, openKeyHrid, keySec)
                : null;
            const grossChestSec = secPerChest > 0 ? (secPerChest + Number(openCost?.netKeySeconds || 0)) : Infinity;
            const unitTotalSeconds = Number.isFinite(grossChestSec) ? grossChestSec / expPerChest : Infinity;
            const chestsNeeded = qty / expPerChest;
            rows.push({
                sourceKind: "dungeon_chest",
                sourceHrid: chestHrid,
                sourceName: typeof getSafePanelItemName === "function" ? getSafePanelItemName(chestHrid) : chestHrid,
                subLabel: secPerChest > 0
                    ? (isZh ? `单箱期望 ${fmtRcNum(expPerChest, 1)} 个 · 单箱 ${formatAutoDuration(grossChestSec)}` : `${fmtRcNum(expPerChest, 1)}/chest · ${formatAutoDuration(grossChestSec)}/chest`)
                    : (isZh ? `单箱期望 ${fmtRcNum(expPerChest, 1)} 个 · 请在「地牢配置」填写耗时` : `${fmtRcNum(expPerChest, 1)}/chest · Unconfigured in Dungeon`),
                catalystHrid: "",
                catalystOpt: DECOMPOSE_CATALYST_OPTIONS[0],
                rateLabel: `${fmtRcNum(expPerChest, 1)}/${isZh ? "箱" : "chest"}`,
                neededLabel: `${fmtRcNum(chestsNeeded, 2)}${isZh ? "箱" : " chests"}`,
                neededCount: chestsNeeded,
                actionSeconds: Number.isFinite(grossChestSec) ? chestsNeeded * grossChestSec : Infinity,
                teaSeconds: 0,
                catalystSeconds: 0,
                sourceMaterialSeconds: 0,
                unitTotalSeconds,
                totalSeconds: Number.isFinite(unitTotalSeconds) ? qty * unitTotalSeconds : Infinity,
                isPriced: Number.isFinite(unitTotalSeconds) && unitTotalSeconds > 0,
            });
        }

        // 3. Alchemy Decompose sources (for skilling essences, enhancing essence, or any gear yielding this essence)
        const decomposeAction = state.actionDetailMap?.["/actions/alchemy/decompose"] || null;
        const actionSummary = getEssenceDecomposeActionSummary();
        const includeAttachedEssence = isAttachedEssenceYieldEnabled();
        const attachedFromDecompose = includeAttachedEssence && decomposeAction
            ? getDirectEssenceOutputCountPerAction(decomposeAction, essenceHrid, actionSummary)
            : 0;
        const conservation = 1 - clamp01(Number(actionSummary?.conservationFraction || 0));
        const teaPerAction = Number(actionSummary?.seconds || 20) / Math.max(Number(actionSummary?.teaBuffs?.durationSeconds || 300), 1);
        let teaSecPerAction = 0;
        for (const teaHrid of actionSummary?.teaBuffs?.activeTeas || []) {
            if (!teaHrid) continue;
            const tSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(teaHrid, new Set([essenceHrid])) : null;
            if (tSec != null && Number.isFinite(tSec) && tSec > 0) {
                teaSecPerAction += teaPerAction * tSec;
            }
        }
        const catInfoMap = new Map(DECOMPOSE_CATALYST_OPTIONS.map((opt) => [opt.hrid, computeDecomposeCatalystUnitInfo(opt.hrid)]));

        const activeFixedSource = (essenceHrid === "/items/brewing_essence" || essenceHrid === "/items/tailoring_essence") && typeof getConfiguredEssenceDecomposeSourceItemHrid === "function"
            ? getConfiguredEssenceDecomposeSourceItemHrid(essenceHrid)
            : (typeof ESSENCE_DECOMPOSE_RULES !== "undefined" && ESSENCE_DECOMPOSE_RULES[essenceHrid]?.sourceItemHrid) ||
              (typeof FIXED_DECOMPOSE_SOURCE_RULES !== "undefined" && FIXED_DECOMPOSE_SOURCE_RULES[essenceHrid]) ||
              "";

        for (const [srcHrid, detail] of Object.entries(itemMap)) {
            if (!detail || srcHrid === essenceHrid) continue;
            const decompList = detail?.alchemyDetail?.decomposeItems;
            if (!Array.isArray(decompList) || decompList.length === 0) continue;
            const match = decompList.find((e) => e?.itemHrid === essenceHrid);
            if (!match || !(Number(match.count || 0) > 0)) continue;

            const bulk = Math.max(1, Number(detail.alchemyDetail?.bulkMultiplier || 1));
            const outputCount = Number(match.count || 0) * bulk;
            const effFrac = typeof getAlchemyDecomposeEfficiencyFraction === "function"
                ? getAlchemyDecomposeEfficiencyFraction(srcHrid, actionSummary)
                : Number(actionSummary?.efficiencyFraction || 0);
            const effMult = 1 + effFrac;

            const srcUnitSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(srcHrid, new Set([essenceHrid])) : null;
            const srcPriced = srcUnitSec != null && Number.isFinite(srcUnitSec) && (srcUnitSec > 0 || (srcUnitSec === 0 && isIntentionalZeroTimeItem(srcHrid)));

            // Side outputs offset (excluding target essence and equipment)
            let sideOffsetPerSuccess = 0;
            for (const other of decompList) {
                if (!other?.itemHrid || other.itemHrid === essenceHrid) continue;
                const oDetail = itemMap[other.itemHrid];
                if (oDetail?.categoryHrid === "/item_categories/equipment") continue;
                const oSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(other.itemHrid, new Set([essenceHrid, srcHrid])) : null;
                if (oSec != null && Number.isFinite(oSec) && oSec > 0) {
                    sideOffsetPerSuccess += Number(other.count || 0) * bulk * oSec;
                }
            }

            const srcName = typeof getSafePanelItemName === "function" ? getSafePanelItemName(srcHrid) : (detail.name || srcHrid);
            const isValidSelectable = (essenceHrid === "/items/brewing_essence" && srcHrid.endsWith("_tea_leaf")) ||
                (essenceHrid === "/items/tailoring_essence" && srcHrid.endsWith("_hide"));
            const attachedFromSource = includeAttachedEssence
                ? bulk * effMult * getAttachedEssenceYieldPerItem(srcHrid, essenceHrid)
                : 0;
            const attachedPerAction = attachedFromSource + attachedFromDecompose;

            for (const catOpt of DECOMPOSE_CATALYST_OPTIONS) {
                const catInfo = catInfoMap.get(catOpt.hrid);
                const successChance = typeof getAlchemyDecomposeSuccessChance === "function"
                    ? getAlchemyDecomposeSuccessChance(srcHrid, actionSummary, catOpt.hrid)
                    : clamp01(0.6 * (catOpt.hrid === "/items/prime_catalyst" ? 1.25 : (catOpt.hrid ? 1.15 : 1)));
                const directExpPerAction = outputCount * successChance * effMult;
                const expPerAction = directExpPerAction + attachedPerAction;
                if (!(expPerAction > 1e-12)) continue;

                const actionsForQty = qty / expPerAction;
                const neededItems = actionsForQty * bulk * effMult;
                const actSec = actionsForQty * Number(actionSummary?.seconds || 20);
                const teaSec = actionsForQty * teaSecPerAction;
                const catCount = catOpt.hrid ? actionsForQty * successChance * conservation : 0;
                const catSec = catOpt.hrid ? (catInfo.known ? catCount * catInfo.seconds : Infinity) : 0;
                const srcMatSec = srcPriced ? neededItems * srcUnitSec : Infinity;
                const sideOffsetTotal = actionsForQty * successChance * effMult * sideOffsetPerSuccess;

                const totalSec = (Number.isFinite(srcMatSec) && Number.isFinite(catSec))
                    ? Math.max(0, actSec + teaSec + catSec + srcMatSec - sideOffsetTotal)
                    : Infinity;
                const unitTotalSeconds = Number.isFinite(totalSec) ? totalSec / qty : Infinity;

                rows.push({
                    sourceKind: "decompose",
                    sourceHrid: srcHrid,
                    sourceName: srcName,
                    subLabel: `${isZh ? "成功率" : "Succ"} ${(successChance * 100).toFixed(1)}% · ${isZh ? "每次期望" : "Avg"} ${fmtRcNum(expPerAction, 2)}${attachedPerAction > 1e-6 ? (isZh ? `（含附带 +${fmtRcNum(attachedPerAction, 3)}）` : ` (+${fmtRcNum(attachedPerAction, 3)} attached)`) : ""}${bulk > 1 ? ` · ×${bulk}` : ""}`,
                    catalystHrid: catOpt.hrid,
                    catalystOpt: catOpt,
                    rateLabel: `${(successChance * 100).toFixed(1)}%`,
                    neededLabel: fmtRcNum(neededItems, 1),
                    neededCount: neededItems,
                    actionSeconds: actSec,
                    teaSeconds: teaSec,
                    catalystSeconds: catSec,
                    sourceMaterialSeconds: srcMatSec,
                    sideOffsetTotal,
                    attachedPerAction,
                    unitTotalSeconds,
                    totalSeconds: totalSec,
                    isPriced: Number.isFinite(unitTotalSeconds) && unitTotalSeconds > 0,
                    isRareDrop: isRareDropSourceItem(srcHrid),
                    isActiveGlobalSource: srcHrid === activeFixedSource && (
                        (essenceHrid === "/items/enhancing_essence" && catOpt.hrid === "/items/prime_catalyst") ||
                        (essenceHrid !== "/items/enhancing_essence" && !catOpt.hrid)
                    ),
                    isSelectableForGlobal: isValidSelectable && !catOpt.hrid,
                });
            }
        }

        // Sort: priced ascending first, unpriced at bottom
        rows.sort((a, b) => {
            const af = Number.isFinite(a.unitTotalSeconds);
            const bf = Number.isFinite(b.unitTotalSeconds);
            if (af && !bf) return -1;
            if (!af && bf) return 1;
            if (af && bf && Math.abs(a.unitTotalSeconds - b.unitTotalSeconds) > 1e-9) {
                return a.unitTotalSeconds - b.unitTotalSeconds;
            }
            return a.sourceName.localeCompare(b.sourceName);
        });

        return rows;
    }

    function renderEssenceSourceSubPanel(host) {
        if (typeof ensureCombatPanelStyles === "function") ensureCombatPanelStyles();
        if (typeof runWithPreservedScroll === "function") {
            runWithPreservedScroll(host, () => renderEssenceSourceSubPanelInner(host));
        } else {
            renderEssenceSourceSubPanelInner(host);
        }
    }

    function renderEssenceSourceSubPanelInner(host) {
        host.replaceChildren();
        const root = document.createElement("div");
        root.className = "ictime-essence-panel";
        root.style.cssText = "display:flex;flex-direction:column;gap:10px;color:#e6edf3;font-size:12px;";
        host.appendChild(root);

        const rerender = () => renderEssenceSourceSubPanel(host);
        const activeCat = ESSENCE_CATEGORY_DEFS.find((c) => c.id === essencePanelUiState.categoryId) || ESSENCE_CATEGORY_DEFS[0];
        let selectedHrid = essencePanelUiState.selectedEssenceByCat[activeCat.id] || activeCat.hrids[0];
        if (!activeCat.hrids.includes(selectedHrid)) {
            selectedHrid = activeCat.hrids[0];
            essencePanelUiState.selectedEssenceByCat[activeCat.id] = selectedHrid;
        }

        // =====================================================================
        // 1. Top Category Switch & Essence Selector Card
        // =====================================================================
        const topCard = document.createElement("div");
        topCard.className = "ict-card";
        topCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const catBar = document.createElement("div");
        catBar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const catSeg = document.createElement("div");
        catSeg.className = "ict-seg";
        for (const cat of ESSENCE_CATEGORY_DEFS) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `ict-seg-btn${cat.id === activeCat.id ? " is-active" : ""}`;
            btn.textContent = isZh ? `${cat.nameZh} (${cat.hrids.length})` : `${cat.nameEn} (${cat.hrids.length})`;
            btn.addEventListener("click", () => {
                essencePanelUiState.categoryId = cat.id;
                essencePanelUiState.showAllRows = false;
                rerender();
            });
            catSeg.appendChild(btn);
        }
        catBar.appendChild(catSeg);

        // Category-specific controls on the right of category bar
        if (activeCat.id === "skilling") {
            const attEssLbl = document.createElement("label");
            attEssLbl.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:11px;color:#e6edf3;padding:3px 8px;border-radius:5px;background:rgba(63,185,80,0.10);border:1px solid rgba(63,185,80,0.32);";
            attEssLbl.title = isZh
                ? "计入采集/制作原料（以及分解动作本身）由 essenceDropTable 顺带产出的同类精华，并同步影响全局生活精华工时"
                : "Include attached essence drops from gathering/crafting inputs (and decompose action) in both this table and global essence pricing";
            const attCb = document.createElement("input");
            attCb.type = "checkbox";
            attCb.dataset.ictimeIncludeAttachedEssence = "true";
            attCb.checked = isAttachedEssenceYieldEnabled();
            attCb.addEventListener("change", () => {
                setAttachedEssenceYieldEnabled(attCb.checked);
            });
            attEssLbl.append(attCb, document.createTextNode(isZh ? "计入生产附带精华" : "Include attached essence drops"));
            catBar.appendChild(attEssLbl);
        } else if (activeCat.id === "combat") {
            const combatToggleLbl = document.createElement("label");
            combatToggleLbl.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:11px;color:#e6edf3;padding:3px 8px;border-radius:5px;background:rgba(88,166,255,0.10);border:1px solid rgba(88,166,255,0.32);";
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.dataset.ictimeCombatEssenceEphPricing = "true";
            cb.checked = typeof isCombatEssenceEphPricingEnabled === "function" ? isCombatEssenceEphPricingEnabled() : false;
            cb.addEventListener("change", () => {
                if (typeof setCombatEssenceEphPricingEnabled === "function") {
                    setCombatEssenceEphPricingEnabled(cb.checked);
                }
            });
            combatToggleLbl.append(cb, document.createTextNode(isZh ? "战斗精华按「战斗配置」EPH 计价（未配星球回退 0s）" : "Price combat essences via Combat EPH (0s fallback)"));
            catBar.appendChild(combatToggleLbl);
        } else if (activeCat.id === "dungeon") {
            const noteBadge = document.createElement("span");
            noteBadge.style.cssText = "font-size:11px;color:#9aa4bf;";
            noteBadge.textContent = isZh
                ? "地牢与迷宫精华在全局工时中按零工时（0s）副产物处理，下表提供宝箱分摊参考"
                : "Dungeon & Labyrinth essences are treated as 0s byproducts globally; chest-allocated reference shown below";
            catBar.appendChild(noteBadge);
        }
        topCard.appendChild(catBar);

        // Special global decompose selectors for Brewing Essence & Tailoring Essence (in Skilling category)
        if (activeCat.id === "skilling") {
            const cfgRow = document.createElement("div");
            cfgRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:6px 9px;border-radius:6px;background:#10131f;border:1px solid rgba(255,255,255,0.08);";
            const cfgTitle = document.createElement("span");
            cfgTitle.style.cssText = "font-size:11px;font-weight:700;color:#79b8ff;white-space:nowrap;";
            cfgTitle.textContent = isZh ? "全局默认分解来源" : "Global Decompose Source";
            cfgRow.appendChild(cfgTitle);

            for (const cfg of [
                { essenceHrid: "/items/brewing_essence", label: isZh ? "冲泡精华分解茶叶" : "Brewing essence leaf" },
                { essenceHrid: "/items/tailoring_essence", label: isZh ? "裁缝精华分解皮" : "Tailoring essence hide" },
            ]) {
                const wrap = document.createElement("label");
                wrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;font-size:11px;color:#c9d1d9;";
                const lbl = document.createElement("span");
                lbl.textContent = cfg.label;
                const sel = document.createElement("select");
                sel.dataset.ictimeTimeCalcEssenceSource = cfg.essenceHrid;
                sel.style.cssText = "padding:3px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#0d1117;color:#fff;font-size:11px;";
                const options = typeof getTimeCalculatorEssenceSourceOptions === "function"
                    ? getTimeCalculatorEssenceSourceOptions(cfg.essenceHrid)
                    : [];
                const curSrc = typeof getConfiguredEssenceDecomposeSourceItemHrid === "function"
                    ? getConfiguredEssenceDecomposeSourceItemHrid(cfg.essenceHrid)
                    : "";
                const optMap = new Map(options.map((o) => [o.itemHrid, o]));
                if (curSrc && !optMap.has(curSrc)) {
                    optMap.set(curSrc, {
                        itemHrid: curSrc,
                        itemName: typeof getSafePanelItemName === "function" ? getSafePanelItemName(curSrc) : curSrc,
                    });
                }
                for (const o of optMap.values()) {
                    const optEl = document.createElement("option");
                    optEl.value = o.itemHrid;
                    optEl.textContent = o.itemName;
                    sel.appendChild(optEl);
                }
                sel.value = curSrc;
                sel.addEventListener("change", () => {
                    if (typeof setTimeCalculatorEssenceSourceItemHrid === "function") {
                        setTimeCalculatorEssenceSourceItemHrid(cfg.essenceHrid, sel.value);
                    }
                    rerender();
                });
                wrap.append(lbl, sel);
                cfgRow.appendChild(wrap);
            }
            topCard.appendChild(cfgRow);
        }

        // Essence Pill Selector
        const pillWrap = document.createElement("div");
        pillWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
        for (const hrid of activeCat.hrids) {
            const isSel = hrid === selectedHrid;
            const unitSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(hrid) : null;
            const pill = document.createElement("button");
            pill.type = "button";
            pill.style.cssText = isSel
                ? "display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;cursor:pointer;font-size:11px;font-weight:700;border:1px solid rgba(88,166,255,0.72);background:rgba(88,166,255,0.20);color:#fff;"
                : "display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.12);background:#10131f;color:#cbd5e1;";
            const ic = typeof makeEnhIconEl === "function" ? makeEnhIconEl(hrid, 15) : null;
            if (ic) pill.appendChild(ic);
            const nm = typeof getSafePanelItemName === "function" ? getSafePanelItemName(hrid) : hrid;
            pill.appendChild(document.createTextNode(nm));
            const priceTag = document.createElement("span");
            priceTag.style.cssText = `font-size:10px;color:${Number.isFinite(unitSec) && unitSec > 0 ? "#3fb950" : "#8b949e"};`;
            priceTag.textContent = Number.isFinite(unitSec) && unitSec > 0 ? formatAutoDuration(unitSec) : "0s";
            pill.appendChild(priceTag);
            pill.addEventListener("click", () => {
                essencePanelUiState.selectedEssenceByCat[activeCat.id] = hrid;
                essencePanelUiState.showAllRows = false;
                rerender();
            });
            pillWrap.appendChild(pill);
        }
        topCard.appendChild(pillWrap);
        root.appendChild(topCard);

        // =====================================================================
        // 2. Selected Essence Global Pricing Summary + Filter Bar
        // =====================================================================
        const selName = typeof getSafePanelItemName === "function" ? getSafePanelItemName(selectedHrid) : selectedHrid;
        const globalUnitSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(selectedHrid) : null;
        const allRows = buildEssenceSourceRows(selectedHrid, essencePanelUiState.targetQty);
        const pricedRows = allRows.filter((r) => r.isPriced);
        const bestRow = pricedRows[0] || null;

        const ctrlCard = document.createElement("div");
        ctrlCard.className = "ict-card";
        ctrlCard.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const sumLeft = document.createElement("div");
        sumLeft.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;";
        const selIc = typeof makeEnhIconEl === "function" ? makeEnhIconEl(selectedHrid, 22) : null;
        if (selIc) sumLeft.appendChild(selIc);
        const sumText = document.createElement("div");
        const globalLabel = Number.isFinite(globalUnitSec) && globalUnitSec > 0
            ? formatAutoDuration(globalUnitSec)
            : (globalUnitSec === 0 ? "0s" : "∞");
        const bestHint = bestRow
            ? (isZh ? ` · 最优来源：${bestRow.sourceName}${bestRow.catalystHrid ? ` (${bestRow.catalystOpt.shortZh})` : ""} ${formatAutoDuration(bestRow.unitTotalSeconds)}/个` : ` · Best: ${bestRow.sourceName} ${formatAutoDuration(bestRow.unitTotalSeconds)}/ea`)
            : "";
        sumText.innerHTML = `<div style="font-weight:700;font-size:13px;color:#fff;">${escapeRcHtml(selName)} <span style="color:${Number.isFinite(globalUnitSec) && globalUnitSec > 0 ? "#3fb950" : "#9aa4bf"};font-size:12px;">${isZh ? "当前全局单价" : "Global"}: ${globalLabel}</span></div><div style="font-size:11px;color:#9aa4bf;margin-top:1px;">${isZh ? `共 ${allRows.length} 条来源方案（已计价 ${pricedRows.length} 条）` : `${allRows.length} routes (${pricedRows.length} priced)`}${escapeRcHtml(bestHint)}</div>`;
        sumLeft.appendChild(sumText);

        const filterRight = document.createElement("div");
        filterRight.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:8px;";

        const qtyWrap = document.createElement("label");
        qtyWrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;";
        qtyWrap.textContent = isZh ? "目标数量" : "Target Qty";
        const qtyInp = document.createElement("input");
        qtyInp.type = "number";
        qtyInp.min = "1";
        qtyInp.step = "100";
        qtyInp.value = String(essencePanelUiState.targetQty);
        qtyInp.style.cssText = "width:76px;padding:3px 6px;border-radius:4px;border:1px solid rgba(88,166,255,0.4);background:#0d1117;color:#79b8ff;font-weight:700;font-size:11px;text-align:right;";
        qtyInp.addEventListener("change", () => {
            essencePanelUiState.targetQty = Math.max(1, Math.floor(Number(qtyInp.value || 1)));
            rerender();
        });
        qtyWrap.appendChild(qtyInp);

        const searchInp = document.createElement("input");
        searchInp.type = "text";
        searchInp.placeholder = isZh ? "筛选来源名称..." : "Filter source...";
        searchInp.value = essencePanelUiState.searchQuery;
        searchInp.style.cssText = "width:140px;padding:3px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.16);background:#0d1117;color:#e6edf3;font-size:11px;";
        const debounced = typeof bindImeDebouncedInput === "function"
            ? bindImeDebouncedInput(searchInp, (val) => {
                essencePanelUiState.searchQuery = val;
                rerender();
            }, 220)
            : null;
        if (!debounced) {
            searchInp.addEventListener("input", () => {
                essencePanelUiState.searchQuery = searchInp.value;
                rerender();
            });
        }
        const searchWrap = typeof wrapClearableSearchInput === "function"
            ? wrapClearableSearchInput(searchInp, {
                debouncedHandle: debounced,
                onClear: () => {
                    essencePanelUiState.searchQuery = "";
                    rerender();
                },
            })
            : searchInp;

        const onlyPricedLbl = document.createElement("label");
        onlyPricedLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#cbd5e1;cursor:pointer;";
        const onlyPricedCb = document.createElement("input");
        onlyPricedCb.type = "checkbox";
        onlyPricedCb.checked = essencePanelUiState.onlyPriced;
        onlyPricedCb.addEventListener("change", () => {
            essencePanelUiState.onlyPriced = onlyPricedCb.checked;
            rerender();
        });
        onlyPricedLbl.append(onlyPricedCb, document.createTextNode(isZh ? "仅已计价" : "Priced only"));

        filterRight.append(qtyWrap, searchWrap, onlyPricedLbl);
        if (activeCat.id !== "dungeon") {
            const noRareLbl = document.createElement("label");
            noRareLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#cbd5e1;cursor:pointer;";
            noRareLbl.title = isZh ? "隐藏来自战斗/采集稀有掉落（含低概率怪物掉落及衍生合成装备）的分解路线" : "Hide decompose sources from combat/skilling rare drops (including low-rate monster drops and derived gear)";
            const noRareCb = document.createElement("input");
            noRareCb.type = "checkbox";
            noRareCb.checked = essencePanelUiState.excludeRareDrops;
            noRareCb.addEventListener("change", () => {
                essencePanelUiState.excludeRareDrops = noRareCb.checked;
                rerender();
            });
            noRareLbl.append(noRareCb, document.createTextNode(isZh ? "不含稀有掉落" : "No rare drops"));
            filterRight.appendChild(noRareLbl);
        }
        ctrlCard.append(sumLeft, filterRight);
        root.appendChild(ctrlCard);

        // =====================================================================
        // 3. Multi-Source Comparison Table
        // =====================================================================
        const q = essencePanelUiState.searchQuery.trim().toLowerCase();
        const filtered = allRows.filter((r) => {
            if (essencePanelUiState.onlyPriced && !r.isPriced) return false;
            if (activeCat.id !== "dungeon" && essencePanelUiState.excludeRareDrops && r.isRareDrop) return false;
            if (!q) return true;
            return r.sourceName.toLowerCase().includes(q) || r.sourceHrid.toLowerCase().includes(q) || r.subLabel.toLowerCase().includes(q);
        });

        const tableCard = document.createElement("div");
        tableCard.className = "ict-card";
        tableCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        if (filtered.length === 0) {
            const empty = document.createElement("div");
            empty.style.cssText = "padding:18px;text-align:center;color:#9aa4bf;font-size:12px;";
            if (selectedHrid === "/items/labyrinth_essence") {
                const ms = typeof getMirrorTimeSettings === "function" ? getMirrorTimeSettings() : { labyrinthHours: 0, labyrinthFloor: 0 };
                empty.textContent = isZh
                    ? `迷宫精华产自迷宫探索（当前设置：${ms.labyrinthHours || 0} 小时 · F${ms.labyrinthFloor || 0}），在工时计算中按零工时（0s）副产物处理。`
                    : "Labyrinth Essence comes from Labyrinth runs and is treated as 0s byproduct.";
            } else if (activeCat.id === "combat") {
                empty.textContent = isZh
                    ? `暂无「${selName}」的已配置战斗掉落来源，请前往「战斗配置」模拟或填写对应星球 EPH（未配星球时自动回退为 0s）。`
                    : `No configured combat EPH source for ${selName}. Configure the corresponding planet in Combat tab (falls back to 0s).`;
            } else {
                empty.textContent = isZh ? "当前筛选条件下无匹配来源。" : "No matching sources.";
            }
            tableCard.appendChild(empty);
            root.appendChild(tableCard);
            return;
        }

        const tblWrap = document.createElement("div");
        tblWrap.className = "ict-table-wrap ict-scroll";
        const tbl = document.createElement("table");
        tbl.className = "ict-table";
        tbl.innerHTML = isZh
            ? `<thead><tr>
                <th style="text-align:left;">来源</th>
                <th style="text-align:center;">方式 / 催化剂</th>
                <th class="ict-col-wide" style="text-align:right;">产出效率</th>
                <th style="text-align:right;">需投入（${essencePanelUiState.targetQty.toLocaleString()}个）</th>
                <th class="ict-col-wide" style="text-align:right;">动作+茶</th>
                <th style="text-align:right;">单颗工时</th>
                <th style="text-align:right;">总工时</th>
            </tr></thead>`
            : `<thead><tr>
                <th style="text-align:left;">Source</th>
                <th style="text-align:center;">Method / Catalyst</th>
                <th class="ict-col-wide" style="text-align:right;">Yield</th>
                <th style="text-align:right;">Needed (${essencePanelUiState.targetQty.toLocaleString()})</th>
                <th class="ict-col-wide" style="text-align:right;">Action+Tea</th>
                <th style="text-align:right;">Unit Time</th>
                <th style="text-align:right;">Total Time</th>
            </tr></thead>`;
        const tbody = document.createElement("tbody");

        const displayRows = essencePanelUiState.showAllRows ? filtered : filtered.slice(0, 40);
        for (let idx = 0; idx < displayRows.length; idx += 1) {
            const r = displayRows[idx];
            const isBest = idx === 0 && r.isPriced;
            const tr = document.createElement("tr");
            if (isBest) {
                tr.classList.add("is-best-row");
                tr.style.background = "rgba(63,185,80,0.08)";
            } else if (r.isActiveGlobalSource) {
                tr.classList.add("is-active-row");
                tr.style.background = "rgba(88,166,255,0.08)";
            }

            // Col 1: Source
            const tdSrc = document.createElement("td");
            tdSrc.style.cssText = "padding:6px 5px;";
            const srcBox = document.createElement("div");
            srcBox.style.cssText = "display:flex;align-items:center;gap:6px;";
            if (r.sourceKind === "combat_eph") {
                const zic = typeof createCombatZoneIconEl === "function" ? createCombatZoneIconEl(r.sourceHrid, null, 16) : null;
                if (zic) srcBox.appendChild(zic);
            } else {
                const ic = typeof makeEnhIconEl === "function" ? makeEnhIconEl(r.sourceHrid, 16) : null;
                if (ic) srcBox.appendChild(ic);
            }
            const nameWrap = document.createElement("div");
            const topLine = document.createElement("div");
            topLine.style.cssText = "display:flex;align-items:center;gap:5px;flex-wrap:wrap;";
            const nm = document.createElement("span");
            nm.style.cssText = `font-weight:${isBest ? "700" : "600"};color:${isBest ? "#3fb950" : "#e6edf3"};${r.sourceKind === "decompose" ? "cursor:pointer;text-decoration:underline dotted rgba(255,255,255,0.3);" : ""}`;
            nm.textContent = r.sourceName;
            if (isBest) {
                const bestTag = document.createElement("span");
                bestTag.style.cssText = "font-size:9px;padding:1px 4px;border-radius:3px;background:rgba(63,185,80,0.18);color:#3fb950;border:1px solid rgba(63,185,80,0.45);font-weight:700;";
                bestTag.textContent = isZh ? "最优" : "Best";
                topLine.appendChild(bestTag);
            }
            if (r.sourceKind === "decompose" && typeof openEnhancingUpstreamModal === "function") {
                nm.title = isZh ? "点击查看原料上游完整链路" : "Click to inspect upstream chain";
                nm.addEventListener("click", () => openEnhancingUpstreamModal(r.sourceHrid, Math.max(1, r.neededCount)));
            }
            topLine.appendChild(nm);

            if (r.isRareDrop) {
                const rareTag = document.createElement("span");
                rareTag.style.cssText = "font-size:9px;padding:1px 4px;border-radius:3px;background:rgba(240,180,41,0.14);color:#f0b429;border:1px solid rgba(240,180,41,0.35);";
                rareTag.textContent = isZh ? "稀有掉落" : "Rare";
                topLine.appendChild(rareTag);
            }
            if (r.isActiveGlobalSource) {
                const curTag = document.createElement("span");
                curTag.style.cssText = "font-size:9px;padding:1px 5px;border-radius:3px;background:rgba(88,166,255,0.18);color:#79b8ff;border:1px solid rgba(88,166,255,0.4);";
                curTag.textContent = isZh ? "全局采用" : "Active";
                topLine.appendChild(curTag);
            } else if (r.isSelectableForGlobal) {
                const useBtn = document.createElement("button");
                useBtn.type = "button";
                useBtn.textContent = isZh ? "设为全局" : "Set Global";
                useBtn.style.cssText = "font-size:9px;padding:1px 5px;border-radius:3px;cursor:pointer;background:rgba(255,255,255,0.06);color:#cbd5e1;border:1px solid rgba(255,255,255,0.16);";
                useBtn.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    if (typeof setTimeCalculatorEssenceSourceItemHrid === "function") {
                        setTimeCalculatorEssenceSourceItemHrid(selectedHrid, r.sourceHrid);
                    }
                    rerender();
                });
                topLine.appendChild(useBtn);
            }

            const subLine = document.createElement("div");
            subLine.style.cssText = "font-size:10px;color:#8b949e;margin-top:1px;";
            subLine.textContent = r.subLabel;
            nameWrap.append(topLine, subLine);
            srcBox.appendChild(nameWrap);
            tdSrc.appendChild(srcBox);

            // Col 2: Method / Catalyst badge
            const tdMethod = document.createElement("td");
            tdMethod.style.cssText = "padding:6px 5px;text-align:center;white-space:nowrap;";
            const badge = document.createElement("span");
            if (r.sourceKind === "combat_eph") {
                badge.style.cssText = "font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(63,185,80,0.14);color:#3fb950;border:1px solid rgba(63,185,80,0.35);font-weight:600;";
                badge.textContent = isZh ? "战斗掉落" : "Combat";
            } else if (r.sourceKind === "dungeon_chest") {
                badge.style.cssText = "font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(240,180,41,0.14);color:#f0b429;border:1px solid rgba(240,180,41,0.35);font-weight:600;";
                badge.textContent = isZh ? "地牢宝箱" : "Dungeon";
            } else {
                const c = r.catalystOpt;
                badge.style.cssText = `font-size:10px;padding:2px 6px;border-radius:4px;background:${c.bg};color:${c.color};border:1px solid ${c.border};font-weight:600;`;
                badge.textContent = `${isZh ? "分解 · " : "Decomp · "}${isZh ? c.shortZh : c.shortEn}`;
            }
            tdMethod.appendChild(badge);

            // Col 3..7
            const mkTd = (txt, color = "#cbd5e1", bold = false, extraClass = "") => {
                const td = document.createElement("td");
                if (extraClass) td.className = extraClass;
                td.style.cssText = `padding:6px 5px;text-align:right;white-space:nowrap;color:${color};font-weight:${bold ? "700" : "500"};`;
                td.textContent = txt;
                return td;
            };
            const actTeaSum = r.actionSeconds + r.teaSeconds;
            tr.append(
                tdSrc,
                tdMethod,
                mkTd(r.rateLabel, "#9aa4bf", false, "ict-col-wide"),
                mkTd(r.neededLabel, "#cbd5e1"),
                mkTd(Number.isFinite(actTeaSum) ? formatAutoDuration(actTeaSum) : "∞", "#79b8ff", false, "ict-col-wide"),
                mkTd(Number.isFinite(r.unitTotalSeconds) ? formatAutoDuration(r.unitTotalSeconds) : "∞", r.isPriced ? (isBest ? "#3fb950" : "#e6edf3") : "#f0b429", isBest),
                mkTd(Number.isFinite(r.totalSeconds) ? formatAutoDuration(r.totalSeconds) : "∞", r.isPriced ? (isBest ? "#3fb950" : "#e6edf3") : "#f0b429", true)
            );
            tbody.appendChild(tr);
        }
        tbl.appendChild(tbody);
        tblWrap.appendChild(tbl);
        tableCard.appendChild(tblWrap);

        if (filtered.length > 40) {
            const moreBtn = document.createElement("button");
            moreBtn.type = "button";
            moreBtn.textContent = essencePanelUiState.showAllRows
                ? (isZh ? "收起（仅显示前 40 条）" : "Show top 40")
                : (isZh ? `展开全部 ${filtered.length} 条方案` : `Show all ${filtered.length} routes`);
            moreBtn.style.cssText = "align-self:center;padding:4px 12px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#9aa4bf;";
            moreBtn.addEventListener("click", () => {
                essencePanelUiState.showAllRows = !essencePanelUiState.showAllRows;
                rerender();
            });
            tableCard.appendChild(moreBtn);
        }

        root.appendChild(tableCard);
    }
