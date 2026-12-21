    // =========================================================================
    // [ICTime-Mod] IronCow Enhancing Calculator Engine
    // =========================================================================

    const ENHANCING_TEA_OPTION_HRIDS = [
        "/items/enhancing_tea",
        "/items/super_enhancing_tea",
        "/items/ultra_enhancing_tea",
        "/items/blessed_tea",
        "/items/wisdom_tea",
    ];

    const ENHANCING_TEA_FALLBACK_BUFFS = {
        "/items/enhancing_tea": { skillLevelBonus: 3, blessedFraction: 0, wisdomFraction: 0, actionSpeedFraction: 0, enhancingSuccessFraction: 0 },
        "/items/super_enhancing_tea": { skillLevelBonus: 6, blessedFraction: 0, wisdomFraction: 0, actionSpeedFraction: 0, enhancingSuccessFraction: 0 },
        "/items/ultra_enhancing_tea": { skillLevelBonus: 8, blessedFraction: 0, wisdomFraction: 0, actionSpeedFraction: 0, enhancingSuccessFraction: 0 },
        "/items/blessed_tea": { skillLevelBonus: 0, blessedFraction: 0.01, wisdomFraction: 0, actionSpeedFraction: 0, enhancingSuccessFraction: 0 },
        "/items/wisdom_tea": { skillLevelBonus: 0, blessedFraction: 0, wisdomFraction: 0.12, actionSpeedFraction: 0, enhancingSuccessFraction: 0 },
    };

    const ENHANCING_FAVS_STORAGE_KEY = "ICTime_EnhancingFavs_v1";
    const ENHANCING_PRESETS_STORAGE_KEY = "ICTime_EnhancingTargetPresets_v1";

    function solveEnhancingMarkov(stopAt, protectAt, successMultiplier, blessedExtraChance, itemLevel = 1, wisdomFraction = 0, startLevel = 0) {
        const safeStop = Math.max(0, Math.min(20, Math.floor(Number(stopAt || 0))));
        const safeStart = Math.max(0, Math.min(safeStop, Math.floor(Number(startLevel || 0))));
        if (safeStart >= safeStop) {
            return {
                attempts: 0,
                protects: 0,
                totalXp: 0,
                startLevel: safeStart,
                stopAt: safeStop,
                protectAt: 0,
                perLevelSuccessRates: [],
            };
        }

        const rawProtect = Math.floor(Number(protectAt || 0));
        const effectiveProtectAt = (!rawProtect || rawProtect <= 0 || rawProtect >= safeStop)
            ? safeStop + 1
            : Math.max(1, rawProtect);
        const safeSuccessMult = Math.max(0, Number(successMultiplier || 0));
        const safeBlessed = Math.max(0, Number(blessedExtraChance || 0));
        const safeItemLevel = Math.max(1, Number(itemLevel || 1));
        const safeWisdom = Math.max(0, Number(wisdomFraction || 0));

        const size = safeStop + 1;
        const matrix = Array.from({ length: size }, () => Array(size).fill(0));
        const attemptsB = Array(size).fill(0);
        const protectsB = Array(size).fill(0);
        const xpB = Array(size).fill(0);
        const perLevelSuccessRates = [];

        matrix[safeStop][safeStop] = 1;

        for (let level = 0; level < safeStop; level += 1) {
            const baseRate = ENHANCING_SUCCESS_RATES[level] || ENHANCING_SUCCESS_RATES[ENHANCING_SUCCESS_RATES.length - 1];
            const pSuccess = clamp01(baseRate * safeSuccessMult);
            const pDouble = clamp01(pSuccess * safeBlessed);
            const pNormal = Math.max(0, pSuccess - pDouble);
            const pFail = Math.max(0, 1 - pSuccess);
            const usesProt = level >= effectiveProtectAt;
            const failDest = usesProt ? Math.max(0, level - 1) : 0;
            const normDest = Math.min(safeStop, level + 1);
            const dblDest = Math.min(safeStop, level + 2);

            matrix[level][level] = 1;
            matrix[level][normDest] -= pNormal;
            matrix[level][dblDest] -= pDouble;
            matrix[level][failDest] -= pFail;

            attemptsB[level] = 1;
            protectsB[level] = usesProt ? pFail : 0;

            const successXp = 1.4 * (1 + level) * (10 + safeItemLevel) * (1 + safeWisdom);
            xpB[level] = pSuccess * successXp + pFail * 0.1 * successXp;

            if (level >= safeStart) {
                perLevelSuccessRates.push({
                    fromLevel: level,
                    toLevel: level + 1,
                    baseRate,
                    effectiveRate: pSuccess,
                    doubleRate: pDouble,
                    failRate: pFail,
                    usesProtection: usesProt,
                });
            }
        }

        const attemptsVec = solveLinearSystem(matrix, attemptsB);
        const protectsVec = solveLinearSystem(matrix, protectsB);
        const xpVec = solveLinearSystem(matrix, xpB);
        if (!attemptsVec || !protectsVec || !xpVec) {
            return null;
        }

        return {
            attempts: Math.max(0, Number(attemptsVec[safeStart] || 0)),
            protects: Math.max(0, Number(protectsVec[safeStart] || 0)),
            totalXp: Math.max(0, Number(xpVec[safeStart] || 0)),
            startLevel: safeStart,
            stopAt: safeStop,
            protectAt: effectiveProtectAt > safeStop ? 0 : effectiveProtectAt,
            perLevelSuccessRates,
        };
    }

    function getEnhanceableEquipmentList() {
        const itemMap = state.itemDetailMap || {};
        const ownership = new Map();
        const addOwned = (entry, equipped) => {
            if (!entry?.itemHrid) return;
            const count = Math.max(0, Number(entry.count ?? (equipped ? 1 : 0)));
            const enh = Math.max(0, Number(entry.enhancementLevel || 0));
            const cur = ownership.get(entry.itemHrid) || { ownedCount: 0, maxEnhancementLevel: 0, isEquipped: false };
            cur.ownedCount += count;
            if (enh > cur.maxEnhancementLevel) cur.maxEnhancementLevel = enh;
            if (equipped) cur.isEquipped = true;
            ownership.set(entry.itemHrid, cur);
        };

        for (const item of state.characterItems || []) {
            if (!item?.itemHrid) continue;
            const isInv = !item.itemLocationHrid || item.itemLocationHrid === "/item_locations/inventory";
            if (isInv) addOwned(item, false);
        }
        if (typeof getEquippedItems === "function") {
            for (const item of getEquippedItems()) {
                if (item?.itemHrid) addOwned(item, true);
            }
        }

        const result = [];
        for (const [itemHrid, detail] of Object.entries(itemMap)) {
            if (!detail?.equipmentDetail || !Array.isArray(detail.enhancementCosts) || detail.enhancementCosts.length === 0) {
                continue;
            }
            const own = ownership.get(itemHrid);
            const rawType = String(detail.equipmentDetail.type || "");
            const equipmentType = rawType.includes("/") ? rawType.split("/").pop() : rawType;
            result.push({
                itemHrid,
                name: typeof getSafePanelItemName === "function" ? getSafePanelItemName(itemHrid) : (detail.name || itemHrid),
                enName: detail.name || itemHrid,
                itemLevel: Math.max(1, Number(detail.itemLevel || 1)),
                sortIndex: Number(detail.sortIndex || 0),
                equipmentType,
                ownedCount: own?.ownedCount || 0,
                maxEnhancementLevel: own?.maxEnhancementLevel || 0,
                isEquipped: Boolean(own?.isEquipped),
            });
        }

        result.sort((a, b) => {
            if (b.itemLevel !== a.itemLevel) return b.itemLevel - a.itemLevel;
            if (a.sortIndex !== b.sortIndex) return a.sortIndex - b.sortIndex;
            return a.name.localeCompare(b.name);
        });
        return result;
    }

    function getEnhancingBaseProfile(selectedLoadoutId = "auto") {
        let loadoutInfo = { source: "current", loadout: null };
        const idStr = String(selectedLoadoutId ?? "auto");
        if (idStr === "current") {
            loadoutInfo = { source: "current", loadout: null };
        } else if (idStr && idStr !== "auto" && typeof listLoadouts === "function") {
            const found = listLoadouts().find((l) => String(l?.id) === idStr);
            loadoutInfo = found
                ? { source: "custom", loadout: found }
                : (typeof resolveSkillingLoadout === "function" ? resolveSkillingLoadout(ENHANCING_ACTION_TYPE) : { source: "current", loadout: null });
        } else if (typeof resolveSkillingLoadout === "function") {
            loadoutInfo = resolveSkillingLoadout(ENHANCING_ACTION_TYPE);
        }

        const loadout = loadoutInfo.loadout || null;
        const bonuses = typeof getNoncombatLoadoutBonuses === "function"
            ? getNoncombatLoadoutBonuses(ENHANCING_ACTION_TYPE, loadout)
            : { totals: {}, talismanBuffs: [] };
        const totals = bonuses.totals || {};
        const globalBuffs = typeof getGlobalActionBuffs === "function"
            ? getGlobalActionBuffs(ENHANCING_ACTION_TYPE, bonuses.talismanBuffs || [])
            : [];
        const teaBuffs = typeof getTeaBuffsForLoadout === "function"
            ? getTeaBuffsForLoadout(ENHANCING_ACTION_TYPE, loadout)
            : { activeTeas: [], concentrationMultiplier: 1, durationSeconds: 300 };
        const sumType = (typeHrid) => (typeof sumBuffsByType === "function" ? sumBuffsByType(globalBuffs, typeHrid) : 0);

        const enhancingLevel = typeof getSkillLevel === "function" ? getSkillLevel("/skills/enhancing") : 1;
        const observatoryLevel = typeof getHouseRoomLevel === "function" ? getHouseRoomLevel("/house_rooms/observatory") : 0;
        const enhancingSuccessPct = (Number(totals.enhancingSuccess || 0) + sumType("/buff_types/enhancing_success")) * 100;
        const actionSpeedPct = (
            Number(totals.enhancingSpeed || 0) +
            Number(totals.skillingSpeed || 0) +
            sumType("/buff_types/action_speed")
        ) * 100;
        const conservationPct = clamp01(Number(totals.conservation || 0)) * 100;
        const baseWisdomPct = (
            Number(totals.enhancingExperience || 0) +
            Number(totals.skillingExperience || 0) +
            sumType("/buff_types/wisdom")
        ) * 100;
        const concentration = Math.max(1, Number(teaBuffs.concentrationMultiplier || 1));
        const drinkConcentrationPct = Math.max(0, (concentration - 1) * 100);
        const activeTeas = Array.isArray(teaBuffs.activeTeas) ? teaBuffs.activeTeas.filter(Boolean).slice() : [];

        let loadoutLabel = isZh ? "当前穿戴" : "Current Gear";
        if (loadout) {
            loadoutLabel = loadout.name || (loadoutInfo.source === "global"
                ? (isZh ? "全局默认配装" : "Global Default")
                : (isZh ? "自动默认强化配装" : "Default Enhancing Loadout"));
        } else if (idStr === "auto") {
            loadoutLabel = isZh ? "自动默认强化配装（当前穿戴）" : "Auto Enhancing (Current Gear)";
        }

        return {
            loadoutId: idStr,
            loadoutSource: loadoutInfo.source,
            loadout,
            loadoutLabel,
            enhancingLevel,
            observatoryLevel,
            enhancingSuccessPct,
            actionSpeedPct,
            conservationPct,
            baseWisdomPct,
            drinkConcentrationPct,
            activeTeas,
        };
    }

    function computeEnhancingTeaEffects(activeTeas, concentration) {
        const conc = Math.max(1, Number(concentration || 1));
        let skillLevelBonus = 0;
        let blessedFraction = 0;
        let wisdomFraction = 0;
        let actionSpeedFraction = 0;
        let enhancingSuccessFraction = 0;

        for (const teaHrid of activeTeas || []) {
            if (!teaHrid) continue;
            const detail = state.itemDetailMap?.[teaHrid];
            const buffs = detail?.consumableDetail?.buffs;
            if (Array.isArray(buffs) && buffs.length > 0) {
                for (const buff of buffs) {
                    const amount = Number(buff.flatBoost || 0);
                    if (buff.typeHrid === "/buff_types/enhancing_level") {
                        skillLevelBonus += amount;
                    } else if (buff.typeHrid === "/buff_types/blessed") {
                        blessedFraction += typeof getBuffAmount === "function" ? getBuffAmount(buff) : amount;
                    } else if (buff.typeHrid === "/buff_types/wisdom") {
                        wisdomFraction += typeof getBuffAmount === "function" ? getBuffAmount(buff) : amount;
                    } else if (buff.typeHrid === "/buff_types/action_speed") {
                        actionSpeedFraction += typeof getBuffAmount === "function" ? getBuffAmount(buff) : amount;
                    } else if (buff.typeHrid === "/buff_types/enhancing_success") {
                        enhancingSuccessFraction += typeof getBuffAmount === "function" ? getBuffAmount(buff) : amount;
                    }
                }
            } else {
                const fb = ENHANCING_TEA_FALLBACK_BUFFS[teaHrid];
                if (fb) {
                    skillLevelBonus += fb.skillLevelBonus;
                    blessedFraction += fb.blessedFraction;
                    wisdomFraction += fb.wisdomFraction;
                    actionSpeedFraction += fb.actionSpeedFraction;
                    enhancingSuccessFraction += fb.enhancingSuccessFraction;
                }
            }
        }

        return {
            skillLevelBonus: skillLevelBonus * conc,
            blessedFraction: blessedFraction * conc,
            wisdomFraction: wisdomFraction * conc,
            actionSpeedFraction: actionSpeedFraction * conc,
            enhancingSuccessFraction: enhancingSuccessFraction * conc,
        };
    }

    function computeEnhancingAttemptParams(itemHrid, paramOverrides = null) {
        const ov = paramOverrides || {};
        const base = getEnhancingBaseProfile(ov.loadoutId || "auto");
        const hasNum = (v) => v != null && v !== "" && Number.isFinite(Number(v));

        const enhancingLevel = hasNum(ov.enhancingLevel) ? Math.max(1, Number(ov.enhancingLevel)) : base.enhancingLevel;
        const observatoryLevel = hasNum(ov.observatoryLevel) ? Math.max(0, Number(ov.observatoryLevel)) : base.observatoryLevel;
        const enhancingSuccessPct = hasNum(ov.enhancingSuccessPct) ? Number(ov.enhancingSuccessPct) : base.enhancingSuccessPct;
        const actionSpeedPct = hasNum(ov.actionSpeedPct) ? Number(ov.actionSpeedPct) : base.actionSpeedPct;
        const conservationPct = hasNum(ov.conservationPct) ? Math.max(0, Math.min(100, Number(ov.conservationPct))) : base.conservationPct;
        const baseWisdomPct = hasNum(ov.baseWisdomPct) ? Math.max(0, Number(ov.baseWisdomPct)) : base.baseWisdomPct;
        const drinkConcentrationPct = hasNum(ov.drinkConcentrationPct) ? Math.max(0, Number(ov.drinkConcentrationPct)) : base.drinkConcentrationPct;
        const activeTeas = Array.isArray(ov.activeTeas) ? ov.activeTeas.filter(Boolean).slice() : base.activeTeas.slice();

        const hasCustomOverrides = Boolean(
            hasNum(ov.enhancingLevel) ||
            hasNum(ov.observatoryLevel) ||
            hasNum(ov.enhancingSuccessPct) ||
            hasNum(ov.actionSpeedPct) ||
            hasNum(ov.conservationPct) ||
            hasNum(ov.baseWisdomPct) ||
            hasNum(ov.drinkConcentrationPct) ||
            Array.isArray(ov.activeTeas)
        );

        const concentration = 1 + drinkConcentrationPct / 100;
        const durationSeconds = 300 / concentration;
        const teaEffects = computeEnhancingTeaEffects(activeTeas, concentration);

        const itemDetail = state.itemDetailMap?.[itemHrid];
        const itemLevel = Math.max(1, Number(itemDetail?.itemLevel || 1));
        const effectiveLevel = enhancingLevel + teaEffects.skillLevelBonus;
        const totalSuccessPct = enhancingSuccessPct + teaEffects.enhancingSuccessFraction * 100;
        const totalActionSpeedPct = actionSpeedPct + teaEffects.actionSpeedFraction * 100;

        let totalBonus = 1;
        if (effectiveLevel >= itemLevel) {
            totalBonus = 1 + (0.05 * (effectiveLevel + observatoryLevel - itemLevel) + totalSuccessPct) / 100;
        } else {
            totalBonus = (1 - 0.5 * (1 - effectiveLevel / itemLevel)) + (0.05 * observatoryLevel + totalSuccessPct) / 100;
        }
        const speedBonus = (enhancingLevel > itemLevel
            ? (effectiveLevel + observatoryLevel - itemLevel)
            : observatoryLevel) + totalActionSpeedPct;
        const rawBaseCost = Number(state.actionDetailMap?.[ENHANCING_ACTION_HRID]?.baseTimeCost || 12e9);
        const baseTimeSec = rawBaseCost / 1e9;
        const attemptSeconds = Math.max(baseTimeSec / Math.max(1 + speedBonus / 100, 0.01), 3);

        const wisdomFraction = Math.max(0, baseWisdomPct / 100 + teaEffects.wisdomFraction);
        const conservationFraction = clamp01(conservationPct / 100);
        const blessedExtraChance = Math.max(0, teaEffects.blessedFraction);

        const teaBreakdown = [];
        let teaSecondsPerAttempt = 0;
        let hasUnpricedTea = false;
        for (const teaHrid of activeTeas) {
            const rawUnit = typeof calculateItemSeconds === "function" ? calculateItemSeconds(teaHrid) : null;
            const countPerAttempt = attemptSeconds / Math.max(durationSeconds, 1);
            const priced = rawUnit != null && Number.isFinite(rawUnit) && rawUnit >= 0;
            const unitSeconds = priced ? rawUnit : 0;
            const secPerAttempt = priced ? countPerAttempt * unitSeconds : 0;
            if (!priced) hasUnpricedTea = true;
            teaSecondsPerAttempt += secPerAttempt;
            teaBreakdown.push({
                itemHrid: teaHrid,
                name: typeof getSafePanelItemName === "function" ? getSafePanelItemName(teaHrid) : teaHrid,
                unitSeconds: priced ? unitSeconds : null,
                countPerAttempt,
                secPerAttempt,
                unpriced: !priced,
            });
        }

        return {
            base,
            loadout: base.loadout,
            hasCustomOverrides,
            itemLevel,
            enhancingLevel,
            effectiveLevel,
            observatoryLevel,
            enhancingSuccessPct,
            totalSuccessPct,
            actionSpeedPct,
            totalActionSpeedPct,
            speedBonus,
            conservationPct,
            conservationFraction,
            baseWisdomPct,
            wisdomFraction,
            drinkConcentrationPct,
            concentration,
            durationSeconds,
            activeTeas,
            teaEffects,
            blessedExtraChance,
            totalBonus,
            baseTimeSec,
            attemptSeconds,
            teaBreakdown,
            teaSecondsPerAttempt,
            hasUnpricedTea,
        };
    }

    function resolveEnhancingItemEconomics(itemHrid, overrides = {}) {
        const itemDetail = state.itemDetailMap?.[itemHrid];
        const hasNum = (v) => v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;
        const isLifeCape = typeof isLifeSkillCapeItemHrid === "function" && isLifeSkillCapeItemHrid(itemHrid);
        const isUniqueLife = typeof UNIQUE_LIFE_EQUIPMENT_ITEM_HRIDS !== "undefined" && UNIQUE_LIFE_EQUIPMENT_ITEM_HRIDS.has(itemHrid);
        const isLabShoe = typeof isLabyrinthShoeItemHrid === "function" && isLabyrinthShoeItemHrid(itemHrid);
        const isLabStone = (h) => typeof isLabyrinthShoeCraftStoneItemHrid === "function" && isLabyrinthShoeCraftStoneItemHrid(h);

        // 1. Base equipment item time
        const autoBaseRaw = typeof getEnhancingBaseItemSeconds === "function"
            ? getEnhancingBaseItemSeconds(itemHrid)
            : (typeof calculateItemSeconds === "function" ? calculateItemSeconds(itemHrid) : null);
        const hasValidAutoBase = autoBaseRaw != null && Number.isFinite(autoBaseRaw) && (autoBaseRaw > 0 || (isLifeCape && autoBaseRaw === 0));
        const baseOverridden = hasNum(overrides.baseTimeSeconds);
        const baseEffective = baseOverridden
            ? Number(overrides.baseTimeSeconds)
            : (hasValidAutoBase ? Number(autoBaseRaw) : null);
        const baseItem = {
            itemHrid,
            name: typeof getSafePanelItemName === "function" ? getSafePanelItemName(itemHrid) : (itemDetail?.name || itemHrid),
            autoSeconds: hasValidAutoBase ? Number(autoBaseRaw) : null,
            effectiveSeconds: baseEffective,
            overridden: baseOverridden,
            unpriced: baseEffective == null,
            isLifeCape,
        };

        // 2. Enhancement materials per attempt
        const matOverrides = overrides.materialTimeSeconds || {};
        const materials = [];
        for (const cost of itemDetail?.enhancementCosts || []) {
            if (!cost?.itemHrid) continue;
            const mHrid = cost.itemHrid;
            const isCoin = mHrid === "/items/coin";
            const rawAuto = isCoin ? 0 : (typeof calculateItemSeconds === "function" ? calculateItemSeconds(mHrid) : null);
            const isZeroTime = isCoin ||
                (typeof ZERO_TIME_COMBAT_ESSENCE_HRIDS !== "undefined" && ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(mHrid)) ||
                (typeof LABYRINTH_ESSENCE_HRID !== "undefined" && mHrid === LABYRINTH_ESSENCE_HRID && rawAuto === 0);
            const hasValidAuto = isZeroTime || (rawAuto != null && Number.isFinite(rawAuto) && rawAuto > 0);
            const mOverridden = !isCoin && hasNum(matOverrides[mHrid]);
            const effective = isCoin
                ? 0
                : (mOverridden ? Number(matOverrides[mHrid]) : (hasValidAuto ? Number(rawAuto) : null));
            materials.push({
                itemHrid: mHrid,
                name: typeof getSafePanelItemName === "function" ? getSafePanelItemName(mHrid) : (state.itemDetailMap?.[mHrid]?.name || mHrid),
                countPerAttempt: Math.max(0, Number(cost.count || 0)),
                isCoin,
                isZeroTime,
                autoSeconds: hasValidAuto ? Number(isCoin ? 0 : rawAuto) : null,
                effectiveSeconds: effective,
                overridden: mOverridden,
                unpriced: effective == null,
            });
        }

        // 3. Protection options
        const rawProtOptions = typeof getEnhancingProtectionOptions === "function"
            ? getEnhancingProtectionOptions(itemHrid)
            : (itemHrid ? [itemHrid, MIRROR_OF_PROTECTION_HRID].filter((h, idx, arr) => h && arr.indexOf(h) === idx) : []);
        const protectionOptions = [];
        for (const pHrid of rawProtOptions) {
            if (!pHrid || pHrid === PHILOSOPHERS_MIRROR_HRID) continue;
            const isZeroExempt =
                (isUniqueLife && pHrid !== MIRROR_OF_PROTECTION_HRID) ||
                (isLabShoe && isLabStone(pHrid) && pHrid !== MIRROR_OF_PROTECTION_HRID) ||
                pHrid === "/items/coin";
            const rawAuto = isZeroExempt
                ? 0
                : (typeof calculateItemSeconds === "function" ? calculateItemSeconds(pHrid) : null);
            const hasValidAuto = rawAuto != null && Number.isFinite(rawAuto) && (rawAuto > 0 || (isZeroExempt && rawAuto >= 0));
            const isSelectedForOverride = overrides.protectionItemHrid ? overrides.protectionItemHrid === pHrid : false;
            const pOverridden = isSelectedForOverride && hasNum(overrides.protectionTimeSeconds);
            const effective = pOverridden
                ? Number(overrides.protectionTimeSeconds)
                : (hasValidAuto ? Number(rawAuto) : null);
            protectionOptions.push({
                itemHrid: pHrid,
                name: typeof getSafePanelItemName === "function" ? getSafePanelItemName(pHrid) : (state.itemDetailMap?.[pHrid]?.name || pHrid),
                isMirror: pHrid === MIRROR_OF_PROTECTION_HRID,
                isZeroExempt,
                autoSeconds: hasValidAuto ? Number(rawAuto) : null,
                effectiveSeconds: effective,
                overridden: pOverridden,
                unpriced: effective == null,
            });
        }

        const pricedOptions = protectionOptions
            .filter((o) => !o.unpriced && o.effectiveSeconds != null && Number.isFinite(o.effectiveSeconds))
            .sort((a, b) => a.effectiveSeconds - b.effectiveSeconds);
        const recommendedProtectionHrid = pricedOptions[0]?.itemHrid || protectionOptions[0]?.itemHrid || "";

        let activeProtection = null;
        if (overrides.protectionItemHrid) {
            activeProtection = protectionOptions.find((o) => o.itemHrid === overrides.protectionItemHrid) || null;
        }
        if (!activeProtection) {
            activeProtection = protectionOptions.find((o) => o.itemHrid === recommendedProtectionHrid) || null;
        }
        // Apply protectionTimeSeconds override if activeProtection defaulted to recommended and user provided override
        if (activeProtection && !activeProtection.overridden && hasNum(overrides.protectionTimeSeconds)) {
            activeProtection = {
                ...activeProtection,
                effectiveSeconds: Number(overrides.protectionTimeSeconds),
                overridden: true,
                unpriced: false,
            };
        }

        return {
            baseItem,
            materials,
            protectionOptions,
            activeProtection,
            recommendedProtectionHrid,
        };
    }

    function buildEnhancingRowsForTarget(startLevel, targetLevel, params, econ, includeBaseItem, includeTeaCost) {
        const safeTarget = Math.max(1, Math.min(20, Math.floor(Number(targetLevel || 1))));
        const safeStart = Math.max(0, Math.min(safeTarget, Math.floor(Number(startLevel || 0))));
        const candidates = [];
        if (safeTarget <= 1 || safeStart >= safeTarget) {
            candidates.push(0);
        } else {
            for (let p = 2; p < safeTarget; p += 1) {
                candidates.push(p);
            }
            candidates.push(0); // 0 = no protection
        }

        const activeProt = econ.activeProtection;
        const baseItemSeconds = includeBaseItem
            ? (econ.baseItem.unpriced ? Infinity : Number(econ.baseItem.effectiveSeconds || 0))
            : 0;
        const hasUnpricedMaterial = econ.materials.some((m) => m.unpriced);

        const rows = [];
        for (const protectAt of candidates) {
            const solved = solveEnhancingMarkov(
                safeTarget,
                protectAt,
                params.totalBonus,
                params.blessedExtraChance,
                params.itemLevel,
                params.wisdomFraction,
                safeStart
            );
            if (!solved) continue;

            const actionSeconds = solved.attempts * params.attemptSeconds;
            const teaSeconds = includeTeaCost ? solved.attempts * params.teaSecondsPerAttempt : 0;
            const xpPerHour = actionSeconds > 0 ? (solved.totalXp / actionSeconds) * 3600 : 0;
            const protectsConsumed = solved.protects * (1 - params.conservationFraction);

            const materialEntries = econ.materials.map((m) => {
                const totalCount = m.countPerAttempt * solved.attempts;
                const totalSeconds = m.unpriced
                    ? Infinity
                    : totalCount * Number(m.effectiveSeconds || 0);
                return {
                    itemHrid: m.itemHrid,
                    name: m.name,
                    isCoin: m.isCoin,
                    unpriced: m.unpriced,
                    countPerAttempt: m.countPerAttempt,
                    unitSeconds: m.effectiveSeconds,
                    totalCount,
                    totalSeconds,
                };
            });

            const materialTotalSeconds = hasUnpricedMaterial
                ? Infinity
                : materialEntries.reduce((sum, entry) => sum + (Number.isFinite(entry.totalSeconds) ? entry.totalSeconds : 0), 0);

            const protectionTotalSeconds = protectsConsumed > 0
                ? (!activeProt || activeProt.unpriced ? Infinity : protectsConsumed * Number(activeProt.effectiveSeconds || 0))
                : 0;

            const enhancingOnlySeconds = actionSeconds + teaSeconds + materialTotalSeconds + protectionTotalSeconds;
            const totalSeconds = baseItemSeconds + enhancingOnlySeconds;
            const resourceSeconds = materialTotalSeconds + protectionTotalSeconds + teaSeconds;
            const resourceSecondsPerHour = actionSeconds > 0
                ? (Number.isFinite(resourceSeconds) ? (resourceSeconds / (actionSeconds / 3600)) : Infinity)
                : 0;

            const unpricedReasons = [];
            if (includeBaseItem && econ.baseItem.unpriced) {
                unpricedReasons.push({ itemHrid: econ.baseItem.itemHrid, name: econ.baseItem.name, role: isZh ? "装备本体" : "Base Item" });
            }
            for (const m of econ.materials) {
                if (m.unpriced) unpricedReasons.push({ itemHrid: m.itemHrid, name: m.name, role: isZh ? "强化材料" : "Material" });
            }
            if (protectsConsumed > 0 && (!activeProt || activeProt.unpriced)) {
                unpricedReasons.push({
                    itemHrid: activeProt?.itemHrid || "",
                    name: activeProt?.name || (isZh ? "保护道具" : "Protection"),
                    role: isZh ? "保护道具" : "Protection",
                });
            }

            rows.push({
                protectAt,
                targetLevel: safeTarget,
                startLevel: safeStart,
                attempts: solved.attempts,
                protectsRaw: solved.protects,
                protectsConsumed,
                totalXp: solved.totalXp,
                xpPerHour,
                actionSeconds,
                teaSeconds,
                baseItemSeconds,
                materialEntries,
                materialTotalSeconds,
                protectionItemHrid: activeProt?.itemHrid || "",
                protectionItemName: activeProt?.name || (isZh ? "无" : "None"),
                protectionUnitSeconds: activeProt?.effectiveSeconds ?? null,
                protectionTotalSeconds,
                enhancingOnlySeconds,
                totalSeconds,
                resourceSecondsPerHour,
                perLevelSuccessRates: solved.perLevelSuccessRates,
                unpricedReasons,
                isBest: false,
            });
        }

        const finiteRows = rows.filter((r) => Number.isFinite(r.totalSeconds));
        let bestRow = null;
        if (finiteRows.length > 0) {
            bestRow = finiteRows.reduce((best, r) => (r.totalSeconds < best.totalSeconds ? r : best), finiteRows[0]);
        } else if (rows.length > 0) {
            bestRow = rows.reduce((best, r) => (r.actionSeconds < best.actionSeconds ? r : best), rows[0]);
        }
        if (bestRow) bestRow.isBest = true;

        return { rows, bestRow };
    }

    function computeEnhancingComparisonTable(config = {}) {
        const {
            itemHrid,
            startLevel = 0,
            targetLevel = 10,
            includeBaseItem = true,
            includeTeaCost = true,
            protectionItemHrid = "",
            baseTimeSeconds = null,
            protectionTimeSeconds = null,
            materialTimeSeconds = {},
            paramOverrides = null,
        } = config;

        const safeTarget = Math.max(1, Math.min(20, Math.floor(Number(targetLevel || 1))));
        const safeStart = Math.max(0, Math.min(safeTarget, Math.floor(Number(startLevel || 0))));
        const params = computeEnhancingAttemptParams(itemHrid, paramOverrides);
        const econ = resolveEnhancingItemEconomics(itemHrid, {
            protectionItemHrid,
            baseTimeSeconds,
            protectionTimeSeconds,
            materialTimeSeconds,
        });

        const { rows, bestRow } = buildEnhancingRowsForTarget(
            safeStart,
            safeTarget,
            params,
            econ,
            Boolean(includeBaseItem),
            Boolean(includeTeaCost)
        );

        const hasAnyEconomicOverride = Boolean(
            (baseTimeSeconds != null && baseTimeSeconds !== "") ||
            (protectionTimeSeconds != null && protectionTimeSeconds !== "") ||
            Object.values(materialTimeSeconds || {}).some((v) => v != null && v !== "") ||
            Boolean(protectionItemHrid)
        );

        let philosophersMirrorPlan = null;
        if (
            safeStart === 0 &&
            safeTarget >= 3 &&
            !params.hasCustomOverrides &&
            !hasAnyEconomicOverride &&
            includeBaseItem &&
            includeTeaCost &&
            typeof getEnhancingRecommendationForItem === "function" &&
            bestRow
        ) {
            try {
                const rec = getEnhancingRecommendationForItem(itemHrid, safeTarget, params.loadout);
                if (rec?.mirrorMerge && Number.isFinite(rec.totalSeconds) && rec.totalSeconds > 0 && rec.totalSeconds < bestRow.totalSeconds) {
                    philosophersMirrorPlan = rec;
                }
            } catch (_e) {
                philosophersMirrorPlan = null;
            }
        }

        return {
            itemHrid,
            startLevel: safeStart,
            targetLevel: safeTarget,
            includeBaseItem: Boolean(includeBaseItem),
            includeTeaCost: Boolean(includeTeaCost),
            params,
            econ,
            rows,
            bestRow,
            philosophersMirrorPlan,
        };
    }

    function computeEnhancingTargetLadder(config = {}) {
        const {
            itemHrid,
            startLevel = 0,
            includeBaseItem = true,
            includeTeaCost = true,
            protectionItemHrid = "",
            baseTimeSeconds = null,
            protectionTimeSeconds = null,
            materialTimeSeconds = {},
            paramOverrides = null,
        } = config;

        const safeStart = Math.max(0, Math.min(19, Math.floor(Number(startLevel || 0))));
        const params = computeEnhancingAttemptParams(itemHrid, paramOverrides);
        const econ = resolveEnhancingItemEconomics(itemHrid, {
            protectionItemHrid,
            baseTimeSeconds,
            protectionTimeSeconds,
            materialTimeSeconds,
        });

        const hasAnyEconomicOverride = Boolean(
            (baseTimeSeconds != null && baseTimeSeconds !== "") ||
            (protectionTimeSeconds != null && protectionTimeSeconds !== "") ||
            Object.values(materialTimeSeconds || {}).some((v) => v != null && v !== "") ||
            Boolean(protectionItemHrid)
        );

        const canCheckMirror = Boolean(
            safeStart === 0 &&
            !params.hasCustomOverrides &&
            !hasAnyEconomicOverride &&
            includeBaseItem &&
            includeTeaCost &&
            typeof getEnhancingRecommendationForItem === "function"
        );

        const ladder = [];
        let prevTotalSeconds = null;
        for (let level = Math.max(1, safeStart + 1); level <= 20; level += 1) {
            const { bestRow } = buildEnhancingRowsForTarget(
                safeStart,
                level,
                params,
                econ,
                Boolean(includeBaseItem),
                Boolean(includeTeaCost)
            );
            if (!bestRow) continue;

            let philosophersMirrorPlan = null;
            if (canCheckMirror && level >= 3) {
                try {
                    const rec = getEnhancingRecommendationForItem(itemHrid, level, params.loadout);
                    if (rec?.mirrorMerge && Number.isFinite(rec.totalSeconds) && rec.totalSeconds > 0 && rec.totalSeconds < bestRow.totalSeconds) {
                        philosophersMirrorPlan = rec;
                    }
                } catch (_e) {
                    philosophersMirrorPlan = null;
                }
            }

            const effectiveTotal = philosophersMirrorPlan ? philosophersMirrorPlan.totalSeconds : bestRow.totalSeconds;
            const deltaSeconds = (level === Math.max(1, safeStart + 1))
                ? effectiveTotal
                : (Number.isFinite(effectiveTotal) && Number.isFinite(prevTotalSeconds)
                    ? effectiveTotal - prevTotalSeconds
                    : Infinity);
            prevTotalSeconds = effectiveTotal;

            ladder.push({
                level,
                bestRow,
                philosophersMirrorPlan,
                effectiveTotalSeconds: effectiveTotal,
                deltaSeconds,
            });
        }
        return ladder;
    }
