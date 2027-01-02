    // =========================================================================
    // [ICTime-Mod] Combat Zone EPH Drop-Time Engine
    // - Exact DP expected monsters per encounter (randomSpawnInfo + bossSpawns)
    // - Exact per-zone maxPartySize (1P for single monsters, 1-3P for planets)
    // - Full consumable time accounting (global default + per-zone override)
    // =========================================================================
    const COMBAT_EPH_STORAGE_PREFIX = "ICTimePlus_CombatEph_v1";
    const COMBAT_ESSENCE_EPH_PRICING_STORAGE_KEY = "ICTime_CombatEssenceEphPricing_v1";
    let _combatEssenceEphPricingCached = null;

    function isCombatEssenceEphPricingEnabled() {
        if (_combatEssenceEphPricingCached !== null) return _combatEssenceEphPricingCached;
        try {
            const raw = localStorage.getItem(COMBAT_ESSENCE_EPH_PRICING_STORAGE_KEY);
            _combatEssenceEphPricingCached = raw === "1" || raw === "true";
        } catch (_e) {
            _combatEssenceEphPricingCached = false;
        }
        return _combatEssenceEphPricingCached;
    }

    function setCombatEssenceEphPricingEnabled(enabled) {
        const next = Boolean(enabled);
        _combatEssenceEphPricingCached = next;
        if (typeof isTestServer === "undefined" || !isTestServer) {
            try {
                localStorage.setItem(COMBAT_ESSENCE_EPH_PRICING_STORAGE_KEY, next ? "1" : "0");
            } catch (_e) { /* ignore storage errors */ }
        }
        state.combatDropPlanMapCache = null;
        if (typeof clearCaches === "function") clearCaches();
        if (typeof rerenderTimeCalculatorPanel === "function") rerenderTimeCalculatorPanel();
        if (typeof hideIctimeDetailPanel === "function") hideIctimeDetailPanel();
        if (typeof refreshOpenTooltips === "function") refreshOpenTooltips();
        if (typeof updateBattleLootTimePanels === "function") updateBattleLootTimePanels();
        if (typeof renderAlchemyTransmuteInference === "function") renderAlchemyTransmuteInference();
        if (typeof renderEnhancingRecommendation === "function") renderEnhancingRecommendation();
        return next;
    }
    const COMBAT_ZONE_ZH_NAMES = {
        "/actions/combat/smelly_planet": "臭臭星球",
        "/actions/combat/fly": "苍蝇",
        "/actions/combat/rat": "杰瑞",
        "/actions/combat/skunk": "臭鼬",
        "/actions/combat/porcupine": "豪猪",
        "/actions/combat/slimy": "史莱姆",
        "/actions/combat/swamp_planet": "沼泽星球",
        "/actions/combat/frog": "青蛙",
        "/actions/combat/snake": "蛇",
        "/actions/combat/swampy": "沼泽怪",
        "/actions/combat/alligator": "鳄鱼",
        "/actions/combat/aqua_planet": "海洋星球",
        "/actions/combat/sea_snail": "海蜗牛",
        "/actions/combat/crab": "螃蟹",
        "/actions/combat/aquahorse": "海马",
        "/actions/combat/nom_nom": "大嘴鱼",
        "/actions/combat/turtle": "海龟",
        "/actions/combat/jungle_planet": "丛林星球",
        "/actions/combat/jungle_sprite": "丛林精灵",
        "/actions/combat/myconid": "蘑菇人",
        "/actions/combat/treant": "树人",
        "/actions/combat/centaur_archer": "半人马弓手",
        "/actions/combat/gobo_planet": "哥布林星球",
        "/actions/combat/gobo_stabby": "哥布林刺客",
        "/actions/combat/gobo_slashy": "哥布林剑士",
        "/actions/combat/gobo_smashy": "哥布林锤手",
        "/actions/combat/gobo_shooty": "哥布林射手",
        "/actions/combat/gobo_boomy": "哥布林法师",
        "/actions/combat/planet_of_the_eyes": "眼球星球",
        "/actions/combat/eye": "独眼",
        "/actions/combat/eyes": "双眼",
        "/actions/combat/veyes": "多眼",
        "/actions/combat/sorcerers_tower": "巫师之塔",
        "/actions/combat/novice_sorcerer": "见习巫师",
        "/actions/combat/ice_sorcerer": "寒冰巫师",
        "/actions/combat/flame_sorcerer": "烈焰巫师",
        "/actions/combat/elementalist": "元素师",
        "/actions/combat/bear_with_it": "熊熊乐园",
        "/actions/combat/gummy_bear": "软糖熊",
        "/actions/combat/panda": "熊猫",
        "/actions/combat/black_bear": "黑熊",
        "/actions/combat/grizzly_bear": "灰熊",
        "/actions/combat/polar_bear": "北极熊",
        "/actions/combat/golem_cave": "魔像洞穴",
        "/actions/combat/magnetic_golem": "磁力魔像",
        "/actions/combat/stalactite_golem": "钟乳石魔像",
        "/actions/combat/granite_golem": "花岗岩魔像",
        "/actions/combat/twilight_zone": "暮光之地",
        "/actions/combat/zombie": "僵尸",
        "/actions/combat/vampire": "吸血鬼",
        "/actions/combat/werewolf": "狼人",
        "/actions/combat/infernal_abyss": "炼狱深渊",
        "/actions/combat/abyssal_imp": "深渊小鬼",
        "/actions/combat/soul_hunter": "猎魂者",
        "/actions/combat/infernal_warlock": "炼狱术士",
        "/actions/combat/dragon_planet": "巨龙星球",
        "/actions/combat/evergreen_dragon": "常青龙",
        "/actions/combat/frostfire_dragon": "冰火龙",
        "/actions/combat/sky_dragon": "天空龙",
    };

    const combatEphState = {
        loadedCharId: null,
        combatDropRatePct: 0,
        combatDropQtyPct: 0,
        combatRareFindPct: 0,
        globalConsumables: [], // Array<{ itemHrid: string, perHour: number }>
        zones: {}, // zoneActionHrid -> { parties: { "1": { tiers: { "0".."5": { eph, consumables, simMeta } }, activeTier }, "2"?: { eph, tier, consumables }, "3"?: { eph, tier, consumables } } }
        simHours: 24,
        simOptMode: "ironcow_time", // "ironcow_time" | "eph"
        simMaxDeathsPerHour: 0,
        simSelectedSources: ["__equipped__"],
    };

    const MAX_COMBAT_DIFFICULTY_TIER = 5;

    let _zoneMonsterExpectCache = new Map();
    let _zoneMonsterCacheActionMapRef = null;
    let _cachedCombatZonesRef = null;
    let _cachedCombatZonesZh = null;
    let _cachedCombatZonesI18nSig = "";
    let _cachedCombatZonesList = [];
    let _cachedConsumableOptsRef = null;
    let _cachedConsumableOptsList = [];

    function getCombatEphStorageKey() {
        const charId = typeof getCurrentCharacterId === "function" ? getCurrentCharacterId() : 0;
        return `${COMBAT_EPH_STORAGE_PREFIX}:${charId || "default"}`;
    }

    const MAX_COMBAT_DRINK_SLOTS = 3;
    const MAX_COMBAT_FOOD_SLOTS = 3;

    function getCombatConsumableKind(itemHrid) {
        const cat = state.itemDetailMap?.[itemHrid]?.categoryHrid;
        if (cat === "/item_categories/food") return "food";
        if (cat === "/item_categories/drink") return "drink";
        return "other";
    }

    function normalizeConsumableList(list) {
        if (!Array.isArray(list)) return [];
        const out = [];
        const seen = new Set();
        let drinkCount = 0;
        let foodCount = 0;
        for (let i = 0; i < list.length; i += 1) {
            const entry = list[i];
            const itemHrid = String(entry?.itemHrid || "");
            const perHour = Math.max(0, Number(entry?.perHour || 0));
            if (!itemHrid || seen.has(itemHrid)) continue;
            const kind = getCombatConsumableKind(itemHrid);
            if (kind === "drink") {
                if (drinkCount >= MAX_COMBAT_DRINK_SLOTS) continue;
                drinkCount += 1;
            } else if (kind === "food") {
                if (foodCount >= MAX_COMBAT_FOOD_SLOTS) continue;
                foodCount += 1;
            }
            seen.add(itemHrid);
            out.push({ itemHrid, perHour });
        }
        return out;
    }

    function normalizeTierEntry(raw) {
        return {
            eph: Math.max(0, Number(raw?.eph || 0)),
            consumables: Array.isArray(raw?.consumables) ? normalizeConsumableList(raw.consumables) : null,
            simMeta: raw?.simMeta && typeof raw.simMeta === "object" ? raw.simMeta : null,
        };
    }

    function normalizePartyManualSlot(raw) {
        const slot = {
            eph: Math.max(0, Number(raw?.eph || 0)),
            tier: Math.max(0, Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.floor(Number(raw?.tier || 0)))),
            consumables: Array.isArray(raw?.consumables) ? normalizeConsumableList(raw.consumables) : null,
        };
        if (raw?.simMeta && typeof raw.simMeta === "object") {
            slot.simMeta = raw.simMeta;
        }
        return slot;
    }

    function normalizeCombatZoneEntry(raw, maxPartySize = 3) {
        const parties = {
            "1": { tiers: {}, activeTier: 0 },
        };
        if (!raw || typeof raw !== "object") {
            return { parties };
        }

        if (raw.parties && typeof raw.parties === "object") {
            const rawP1 = raw.parties["1"] || {};
            const rawTiers = rawP1.tiers && typeof rawP1.tiers === "object" ? rawP1.tiers : {};
            for (const [tKey, tVal] of Object.entries(rawTiers)) {
                const tNum = Math.floor(Number(tKey));
                if (!Number.isFinite(tNum) || tNum < 0 || tNum > MAX_COMBAT_DIFFICULTY_TIER) continue;
                const normT = normalizeTierEntry(tVal);
                if (normT.eph > 0 || Array.isArray(normT.consumables) || normT.simMeta) {
                    parties["1"].tiers[String(tNum)] = normT;
                }
            }
            const rawActive = Math.floor(Number(rawP1.activeTier ?? 0));
            parties["1"].activeTier = Number.isFinite(rawActive)
                ? Math.max(0, Math.min(MAX_COMBAT_DIFFICULTY_TIER, rawActive))
                : 0;

            if (maxPartySize > 1) {
                for (const pKey of ["2", "3"]) {
                    if (Number(pKey) > maxPartySize) continue;
                    const rawP = raw.parties[pKey];
                    if (rawP && typeof rawP === "object") {
                        const normP = normalizePartyManualSlot(rawP);
                        if (normP.eph > 0 || Array.isArray(normP.consumables) || normP.simMeta) {
                            parties[pKey] = normP;
                        }
                    }
                }
            }
            return { parties };
        }

        // Legacy flat schema migration: { eph, tier, partySize, consumables, simMeta }
        const p = Math.max(1, Math.min(maxPartySize, Math.floor(Number(raw.partySize || 1))));
        const t = Math.max(0, Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.floor(Number(raw.tier || 0))));
        const normCons = Array.isArray(raw.consumables) ? normalizeConsumableList(raw.consumables) : null;
        const eph = Math.max(0, Number(raw.eph || 0));
        const simMeta = raw.simMeta && typeof raw.simMeta === "object" ? raw.simMeta : null;
        if (p === 1) {
            if (eph > 0 || Array.isArray(normCons) || simMeta) {
                parties["1"].tiers[String(t)] = { eph, consumables: normCons, simMeta };
            }
            parties["1"].activeTier = t;
        } else if (eph > 0 || Array.isArray(normCons)) {
            parties[String(p)] = { eph, tier: t, consumables: normCons };
        }
        return { parties };
    }

    function isNormalizedZoneEntryEmpty(entry) {
        if (!entry?.parties) return true;
        const p1Tiers = entry.parties["1"]?.tiers || {};
        for (const tCfg of Object.values(p1Tiers)) {
            if (Number(tCfg?.eph || 0) > 0 || Array.isArray(tCfg?.consumables) || tCfg?.simMeta) return false;
        }
        for (const pKey of ["2", "3"]) {
            const pCfg = entry.parties[pKey];
            if (pCfg && (Number(pCfg.eph || 0) > 0 || Array.isArray(pCfg.consumables) || pCfg.simMeta)) return false;
        }
        return true;
    }

    function getCombatZoneEntry(zoneHrid, maxPartySize = 3) {
        return normalizeCombatZoneEntry(combatEphState.zones?.[zoneHrid], maxPartySize);
    }

    function ensureCombatZoneEntry(zoneHrid, maxPartySize = 3) {
        const normalized = normalizeCombatZoneEntry(combatEphState.zones?.[zoneHrid], maxPartySize);
        if (!combatEphState.zones || typeof combatEphState.zones !== "object") {
            combatEphState.zones = {};
        }
        combatEphState.zones[zoneHrid] = normalized;
        return normalized;
    }

    function pruneCombatZoneEntry(zoneHrid, maxPartySize = 3) {
        const raw = combatEphState.zones?.[zoneHrid];
        if (!raw) return;
        const normalized = normalizeCombatZoneEntry(raw, maxPartySize);
        if (isNormalizedZoneEntryEmpty(normalized)) {
            delete combatEphState.zones[zoneHrid];
        } else {
            combatEphState.zones[zoneHrid] = normalized;
        }
    }

    function hasAnyActiveZoneEph(zoneHrid, maxPartySize = 3) {
        const entry = getCombatZoneEntry(zoneHrid, maxPartySize);
        for (const tCfg of Object.values(entry.parties["1"]?.tiers || {})) {
            if (Number(tCfg?.eph || 0) > 0) return true;
        }
        if (maxPartySize > 1) {
            for (const pKey of ["2", "3"]) {
                if (Number(pKey) <= maxPartySize && Number(entry.parties[pKey]?.eph || 0) > 0) {
                    return true;
                }
            }
        }
        return false;
    }

    function loadCombatEphConfig() {
        const charId = typeof getCurrentCharacterId === "function" ? getCurrentCharacterId() : 0;
        if (combatEphState.loadedCharId === charId && combatEphState.loadedCharId !== null) {
            return;
        }
        combatEphState.loadedCharId = charId;
        try {
            const raw = typeof GM_getValue === "function"
                ? GM_getValue(getCombatEphStorageKey(), "")
                : localStorage.getItem(getCombatEphStorageKey());
            if (raw) {
                const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
                if (parsed && typeof parsed === "object") {
                    combatEphState.combatDropRatePct = Math.max(0, Number(parsed.combatDropRatePct || 0));
                    combatEphState.combatDropQtyPct = Math.max(0, Number(parsed.combatDropQtyPct || 0));
                    combatEphState.combatRareFindPct = Math.max(0, Number(parsed.combatRareFindPct || 0));
                    combatEphState.globalConsumables = normalizeConsumableList(parsed.globalConsumables);
                    const normalizedZones = {};
                    if (parsed.zones && typeof parsed.zones === "object") {
                        for (const [zHrid, zRaw] of Object.entries(parsed.zones)) {
                            const normZ = normalizeCombatZoneEntry(zRaw, 3);
                            if (!isNormalizedZoneEntryEmpty(normZ)) {
                                normalizedZones[zHrid] = normZ;
                            }
                        }
                    }
                    combatEphState.zones = normalizedZones;
                    combatEphState.simHours = Math.max(1, Math.min(168, Number(parsed.simHours || 24)));
                    combatEphState.simOptMode = parsed.simOptMode === "eph" ? "eph" : "ironcow_time";
                    combatEphState.simMaxDeathsPerHour = Number(parsed.simMaxDeathsPerHour ?? 0) > 0 ? 1 : 0;
                    combatEphState.simSelectedSources = Array.isArray(parsed.simSelectedSources) && parsed.simSelectedSources.length > 0
                        ? parsed.simSelectedSources.map(String)
                        : ["__equipped__"];
                    return;
                }
            }
        } catch (_err) {}
        combatEphState.combatDropRatePct = 0;
        combatEphState.combatDropQtyPct = 0;
        combatEphState.combatRareFindPct = 0;
        combatEphState.globalConsumables = [];
        combatEphState.zones = {};
        combatEphState.simHours = 24;
        combatEphState.simOptMode = "ironcow_time";
        combatEphState.simMaxDeathsPerHour = 0;
        combatEphState.simSelectedSources = ["__equipped__"];
    }

    function saveCombatEphConfig() {
        const payload = JSON.stringify({
            combatDropRatePct: combatEphState.combatDropRatePct,
            combatDropQtyPct: combatEphState.combatDropQtyPct,
            combatRareFindPct: combatEphState.combatRareFindPct,
            globalConsumables: combatEphState.globalConsumables,
            zones: combatEphState.zones,
            simHours: combatEphState.simHours,
            simOptMode: combatEphState.simOptMode,
            simMaxDeathsPerHour: combatEphState.simMaxDeathsPerHour,
            simSelectedSources: combatEphState.simSelectedSources,
        });
        try {
            if (typeof GM_setValue === "function") {
                GM_setValue(getCombatEphStorageKey(), payload);
            } else {
                localStorage.setItem(getCombatEphStorageKey(), payload);
            }
        } catch (_err) {}
        state.combatDropPlanMapCache = null;
        if (typeof clearCaches === "function") clearCaches();
        if (typeof refreshOpenTooltips === "function") refreshOpenTooltips();
    }

    function serializeCombatEphConfigForJson() {
        loadCombatEphConfig();
        return {
            combatDropRatePct: combatEphState.combatDropRatePct,
            combatDropQtyPct: combatEphState.combatDropQtyPct,
            combatRareFindPct: combatEphState.combatRareFindPct,
            globalConsumables: (combatEphState.globalConsumables || []).map((c) => ({
                itemHrid: c.itemHrid,
                perHour: c.perHour,
            })),
            zones: JSON.parse(JSON.stringify(combatEphState.zones || {})),
            simHours: combatEphState.simHours,
            simOptMode: combatEphState.simOptMode,
            simMaxDeathsPerHour: combatEphState.simMaxDeathsPerHour,
            simSelectedSources: Array.isArray(combatEphState.simSelectedSources) && combatEphState.simSelectedSources.length > 0
                ? combatEphState.simSelectedSources.map(String)
                : ["__equipped__"],
        };
    }

    function importCombatEphConfigFromObject(rawConfig) {
        if (!rawConfig || typeof rawConfig !== "object" || Array.isArray(rawConfig)) {
            return {
                ok: false,
                zoneCount: 0,
                message: isZh ? "战斗 EPH 数据格式无效" : "Invalid Combat EPH data",
            };
        }
        loadCombatEphConfig();
        combatEphState.combatDropRatePct = Math.max(0, Number(rawConfig.combatDropRatePct || 0));
        combatEphState.combatDropQtyPct = Math.max(0, Number(rawConfig.combatDropQtyPct || 0));
        combatEphState.combatRareFindPct = Math.max(0, Number(rawConfig.combatRareFindPct || 0));
        combatEphState.globalConsumables = normalizeConsumableList(rawConfig.globalConsumables);
        const normalizedZones = {};
        if (rawConfig.zones && typeof rawConfig.zones === "object") {
            for (const [zHrid, zRaw] of Object.entries(rawConfig.zones)) {
                if (!zHrid) continue;
                const normZ = normalizeCombatZoneEntry(zRaw, 3);
                if (!isNormalizedZoneEntryEmpty(normZ)) {
                    normalizedZones[zHrid] = normZ;
                }
            }
        }
        combatEphState.zones = normalizedZones;
        combatEphState.simHours = Math.max(1, Math.min(168, Number(rawConfig.simHours || 24)));
        combatEphState.simOptMode = rawConfig.simOptMode === "eph" ? "eph" : "ironcow_time";
        combatEphState.simMaxDeathsPerHour = Number(rawConfig.simMaxDeathsPerHour ?? 0) > 0 ? 1 : 0;
        combatEphState.simSelectedSources = Array.isArray(rawConfig.simSelectedSources) && rawConfig.simSelectedSources.length > 0
            ? rawConfig.simSelectedSources.map(String)
            : ["__equipped__"];
        saveCombatEphConfig();
        const zoneCount = Object.keys(normalizedZones).length;
        return {
            ok: true,
            zoneCount,
            message: isZh ? `已导入 ${zoneCount} 张战斗地图 EPH 配置` : `Imported ${zoneCount} combat zone EPH configs`,
        };
    }

    function getCombatZoneDisplayName(zoneAction) {
        if (!zoneAction) return "";
        if (isZh) {
            const liveActionZh = state.localizedActionNameMap?.get?.(zoneAction.hrid);
            if (liveActionZh) return liveActionZh;
            const fi = zoneAction.combatZoneInfo?.fightInfo;
            const spawns = fi?.randomSpawnInfo?.spawns;
            if (Array.isArray(spawns) && spawns.length === 1 && !(fi?.bossSpawns?.length)) {
                const liveMonsterZh = state.localizedMonsterNameMap?.get?.(spawns[0].combatMonsterHrid);
                if (liveMonsterZh) return liveMonsterZh;
            }
            if (COMBAT_ZONE_ZH_NAMES[zoneAction.hrid]) {
                return COMBAT_ZONE_ZH_NAMES[zoneAction.hrid];
            }
        }
        return zoneAction.name || zoneAction.hrid;
    }

    function getZoneMaxPartySize(zoneAction) {
        if (!zoneAction) return 1;
        const explicit = Number(zoneAction.maxPartySize || 0);
        if (explicit >= 1) return Math.floor(explicit);
        const fi = zoneAction.combatZoneInfo?.fightInfo;
        const isMainPlanet = Boolean(fi?.bossSpawns?.length) || (fi?.randomSpawnInfo?.spawns?.length || 0) > 1;
        return isMainPlanet ? 3 : 1;
    }

    function getAllNonDungeonCombatZones() {
        const actionMap = state.actionDetailMap;
        if (!actionMap) return [];
        const i18nSig = `${isZh}:${state.localizedActionNameMap?.size || 0}:${state.localizedMonsterNameMap?.size || 0}`;
        if (actionMap === _cachedCombatZonesRef && _cachedCombatZonesZh === isZh && _cachedCombatZonesI18nSig === i18nSig) {
            return _cachedCombatZonesList;
        }
        const zones = [];
        for (const action of Object.values(actionMap)) {
            if (action?.type !== "/action_types/combat") continue;
            const ci = action.combatZoneInfo;
            if (!ci || ci.isDungeon || ci.isMaze || !ci.fightInfo) continue;
            const fi = ci.fightInfo;
            const hasRandom = Array.isArray(fi.randomSpawnInfo?.spawns) && fi.randomSpawnInfo.spawns.length > 0;
            if (!hasRandom) continue;
            const maxPartySize = getZoneMaxPartySize(action);
            const isMainPlanet = maxPartySize > 1 || Boolean(fi.bossSpawns?.length) || fi.randomSpawnInfo.spawns.length > 1;
            zones.push({
                hrid: action.hrid,
                name: action.name || action.hrid,
                displayName: getCombatZoneDisplayName(action),
                maxDifficulty: Number(action.maxDifficulty || 0),
                maxPartySize,
                sortIndex: Number(action.sortIndex || 0),
                isMainPlanet,
                action,
            });
        }
        zones.sort((a, b) => a.sortIndex - b.sortIndex);
        _cachedCombatZonesRef = actionMap;
        _cachedCombatZonesZh = isZh;
        _cachedCombatZonesI18nSig = i18nSig;
        _cachedCombatZonesList = zones;
        return zones;
    }

    function collectZoneMonsterHridSet(zoneAction) {
        const set = new Set();
        const fi = zoneAction?.combatZoneInfo?.fightInfo;
        if (!fi) return set;
        for (const s of (fi.randomSpawnInfo?.spawns || [])) {
            if (s?.combatMonsterHrid) set.add(s.combatMonsterHrid);
        }
        for (const b of (fi.bossSpawns || [])) {
            if (b?.combatMonsterHrid) set.add(b.combatMonsterHrid);
        }
        return set;
    }

    function getCombatZonesGroupedByPlanet(zones) {
        const list = Array.isArray(zones) ? zones : [];
        const planets = list.filter((z) => z.isMainPlanet);
        const solos = list.filter((z) => !z.isMainPlanet);
        const groups = planets.map((planet) => ({
            planet,
            monsterSet: collectZoneMonsterHridSet(planet.action),
            children: [],
        }));
        const orphans = [];
        for (const solo of solos) {
            const soloMonsters = collectZoneMonsterHridSet(solo.action);
            let matchedGroup = null;
            for (const g of groups) {
                for (const m of soloMonsters) {
                    if (g.monsterSet.has(m)) {
                        matchedGroup = g;
                        break;
                    }
                }
                if (matchedGroup) break;
            }
            if (matchedGroup) {
                matchedGroup.children.push(solo);
            } else {
                orphans.push(solo);
            }
        }
        return {
            groups: groups.map(({ planet, children }) => ({ planet, children })),
            orphans,
        };
    }

    function getCombatConsumableOptions() {
        const itemMap = state.itemDetailMap;
        if (!itemMap) return [];
        if (itemMap === _cachedConsumableOptsRef) {
            return _cachedConsumableOptsList;
        }
        const options = [];
        for (const [hrid, item] of Object.entries(itemMap)) {
            const cat = item?.categoryHrid;
            const cd = item?.consumableDetail;
            if (!cd) continue;
            const usableInCombat = Boolean(cd.usableInActionTypeMap?.["/action_types/combat"]);
            if (cat === "/item_categories/food" && usableInCombat) {
                options.push({ itemHrid: hrid, kind: "food", sortIndex: Number(item.sortIndex || 0) });
            } else if (cat === "/item_categories/drink" && usableInCombat) {
                options.push({ itemHrid: hrid, kind: "drink", sortIndex: Number(item.sortIndex || 0) });
            }
        }
        options.sort((a, b) => (a.kind !== b.kind ? (a.kind === "drink" ? -1 : 1) : a.sortIndex - b.sortIndex));
        _cachedConsumableOptsRef = itemMap;
        _cachedConsumableOptsList = options;
        return options;
    }

    function getEquippedDrinkConcentrationMultiplier() {
        let conc = 1;
        try {
            if (typeof getActionSummary === "function" && state.actionDetailMap?.["/actions/alchemy/transmute"]) {
                const s = getActionSummary(state.actionDetailMap["/actions/alchemy/transmute"]);
                if (Number(s?.teaBuffs?.concentrationMultiplier) > 1) {
                    conc = Number(s.teaBuffs.concentrationMultiplier);
                    return conc;
                }
            }
        } catch (_err) {}
        try {
            const items = typeof getContainerValues === "function"
                ? getContainerValues(state.characterItems || state.characterItemMap)
                : (Array.isArray(state.characterItems) ? state.characterItems : []);
            let bestConc = 0;
            for (let i = 0; i < items.length; i += 1) {
                const it = items[i];
                if (!it?.itemHrid || it.itemLocationHrid !== "/item_locations/pouch" || !(Number(it.count ?? 1) > 0)) continue;
                const detail = state.itemDetailMap?.[it.itemHrid]?.equipmentDetail;
                if (!detail) continue;
                const base = Number(detail.combatStats?.drinkConcentration || detail.noncombatStats?.drinkConcentration || 0);
                const enh = Math.max(0, Number(it.enhancementLevel || 0));
                const perEnh = Number(detail.combatEnhancementBonuses?.drinkConcentration || detail.noncombatEnhancementBonuses?.drinkConcentration || 0);
                const enhMult = Number(state.enhancementLevelTotalBonusMultiplierTable?.[enh] ?? enh);
                const total = Math.max(0, base + perEnh * enhMult);
                if (total > bestConc) bestConc = total;
            }
            if (bestConc > 0) conc = 1 + bestConc;
        } catch (_err) {}
        return conc;
    }

    function readCombatBuffCategoryList(baseKey, sources) {
        for (let i = 0; i < sources.length; i += 1) {
            const src = sources[i];
            if (!src || typeof src !== "object") continue;
            for (const key of [`${baseKey}Dict`, `${baseKey}Map`]) {
                const dict = src[key];
                if (!dict) continue;
                const list = dict instanceof Map
                    ? dict.get("/action_types/combat")
                    : dict["/action_types/combat"];
                if (Array.isArray(list) && list.length > 0) {
                    return list;
                }
            }
        }
        return [];
    }

    function sumCombatBuffFraction(buff) {
        if (!buff) return 0;
        return (
            Number(buff.flatBoost || 0)
            + Number(buff.flatBoostLevelBonus || 0)
            + Number(buff.ratioBoost || 0)
            + Number(buff.ratioBoostLevelBonus || 0)
        );
    }

    function getLiveAutoCombatDropBuffs(consumablesList = null) {
        const appState = typeof getGameState === "function" ? getGameState() : null;
        const sources = [appState, state];
        const buffBases = [
            "communityActionTypeBuffs",
            "personalActionTypeBuffs",
            "houseActionTypeBuffs",
            "achievementActionTypeBuffs",
            "mooPassActionTypeBuffs",
            "guildActionTypeBuffs",
        ];
        let dropRateFrac = 0;
        let dropQtyFrac = 0;
        let rareFindFrac = 0;
        let communityDropQtyFrac = 0;

        for (let i = 0; i < buffBases.length; i += 1) {
            const base = buffBases[i];
            const list = readCombatBuffCategoryList(base, sources);
            for (let j = 0; j < list.length; j += 1) {
                const b = list[j];
                const amt = sumCombatBuffFraction(b);
                if (!(amt > 0)) continue;
                if (b.typeHrid === "/buff_types/combat_drop_rate") {
                    dropRateFrac += amt;
                } else if (b.typeHrid === "/buff_types/combat_drop_quantity") {
                    dropQtyFrac += amt;
                    if (base === "communityActionTypeBuffs") {
                        communityDropQtyFrac += amt;
                    }
                } else if (b.typeHrid === "/buff_types/rare_find") {
                    rareFindFrac += amt;
                }
            }
        }

        const conc = getEquippedDrinkConcentrationMultiplier();
        const consList = Array.isArray(consumablesList) ? consumablesList : (combatEphState.globalConsumables || []);
        let drinkDropRateFrac = 0;
        for (let i = 0; i < consList.length; i += 1) {
            const entry = consList[i];
            const itemHrid = entry?.itemHrid;
            const perHour = Math.max(0, Number(entry?.perHour || 0));
            if (!itemHrid || !(perHour > 0)) continue;
            const item = state.itemDetailMap?.[itemHrid];
            if (item?.categoryHrid !== "/item_categories/drink") continue;
            const cd = item?.consumableDetail;
            if (!Array.isArray(cd?.buffs) || cd.buffs.length === 0) continue;
            const baseDurSec = Math.max(10, Number(cd.buffs[0]?.duration || cd.cooldownDuration || 300e9) / 1e9);
            const effDurSec = Math.max(10, baseDurSec / conc);
            const fullDosePerHour = 3600 / effDurSec;
            const uptime = fullDosePerHour > 0 ? Math.min(1, perHour / fullDosePerHour) : 1;
            for (let j = 0; j < cd.buffs.length; j += 1) {
                const b = cd.buffs[j];
                const amt = (Number(b?.flatBoost || 0) + Number(b?.ratioBoost || 0)) * conc * uptime;
                if (!(amt > 0)) continue;
                if (b.typeHrid === "/buff_types/combat_drop_rate") {
                    dropRateFrac += amt;
                    drinkDropRateFrac += amt;
                } else if (b.typeHrid === "/buff_types/combat_drop_quantity") {
                    dropQtyFrac += amt;
                } else if (b.typeHrid === "/buff_types/rare_find") {
                    rareFindFrac += amt;
                }
            }
        }

        const roundPct = (frac) => Math.round(Math.max(0, frac) * 10000) / 100;
        return {
            dropRatePct: roundPct(dropRateFrac),
            dropQtyPct: roundPct(dropQtyFrac),
            rareFindPct: roundPct(rareFindFrac),
            communityDropQtyPct: roundPct(communityDropQtyFrac),
            drinkDropRatePct: roundPct(drinkDropRateFrac),
        };
    }

    function getEquippedCombatConsumableEntries() {
        const appState = typeof getGameState === "function" ? getGameState() : null;
        const drinkSlots = state.actionTypeDrinkSlotsMap?.["/action_types/combat"]
            || appState?.actionTypeDrinkSlotsDict?.["/action_types/combat"]
            || appState?.actionTypeDrinkSlotsMap?.["/action_types/combat"]
            || [];
        const foodSlots = state.actionTypeFoodSlotsMap?.["/action_types/combat"]
            || appState?.actionTypeFoodSlotsDict?.["/action_types/combat"]
            || appState?.actionTypeFoodSlotsMap?.["/action_types/combat"]
            || [];

        // Read drink concentration from equipped pouch if available
        const conc = getEquippedDrinkConcentrationMultiplier();

        const out = [];
        const seen = new Set();
        let drinksAdded = 0;
        for (const slot of (Array.isArray(drinkSlots) ? drinkSlots : [])) {
            if (drinksAdded >= MAX_COMBAT_DRINK_SLOTS) break;
            const hrid = slot?.itemHrid;
            if (!hrid || seen.has(hrid)) continue;
            seen.add(hrid);
            const item = state.itemDetailMap?.[hrid];
            const firstBuff = item?.consumableDetail?.buffs?.[0];
            const baseDurSec = Number(firstBuff?.duration || item?.consumableDetail?.cooldownDuration || 300e9) / 1e9;
            const effDurSec = Math.max(10, baseDurSec / conc);
            const perHour = Math.round((3600 / effDurSec) * 100) / 100;
            out.push({ itemHrid: hrid, perHour });
            drinksAdded += 1;
        }

        let foodsAdded = 0;
        for (const slot of (Array.isArray(foodSlots) ? foodSlots : [])) {
            if (foodsAdded >= MAX_COMBAT_FOOD_SLOTS) break;
            const hrid = slot?.itemHrid;
            if (!hrid || seen.has(hrid)) continue;
            seen.add(hrid);
            const item = state.itemDetailMap?.[hrid];
            const cdSec = Math.max(1, Number(item?.consumableDetail?.cooldownDuration || 60e9) / 1e9);
            const perHour = Math.round((3600 / cdSec) * 100) / 100;
            out.push({ itemHrid: hrid, perHour });
            foodsAdded += 1;
        }
        return out;
    }

    function getEffectiveZoneConsumables(zoneCfg) {
        if (zoneCfg && Array.isArray(zoneCfg.consumables)) {
            return zoneCfg.consumables;
        }
        return combatEphState.globalConsumables || [];
    }

    let _computingCombatConsumables = false;

    function computeCombatConsumablesSecondsPerHour(list) {
        if (_computingCombatConsumables || !Array.isArray(list) || list.length === 0) {
            return { totalSeconds: 0, rows: [] };
        }
        _computingCombatConsumables = true;
        try {
            let totalSeconds = 0;
            const rows = [];
            for (let i = 0; i < list.length; i += 1) {
                const entry = list[i];
                const hrid = entry?.itemHrid;
                const perHour = Math.max(0, Number(entry?.perHour || 0));
                if (!hrid || !(perHour > 0)) continue;
                if (state.activeItemSolveSet?.has(hrid)) continue;
                const unitSec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(hrid) : 0;
                const validSec = Number.isFinite(unitSec) && unitSec > 0 ? unitSec : 0;
                const secPerHour = validSec * perHour;
                totalSeconds += secPerHour;
                rows.push({ itemHrid: hrid, perHour, unitSeconds: validSec, secondsPerHour: secPerHour });
            }
            return { totalSeconds, rows };
        } finally {
            _computingCombatConsumables = false;
        }
    }

    // Exact expected monster kills per encounter using DP over MWI's randomSpawnInfo + bossSpawns
    function computeZoneExpectedMonstersPerEncounter(zoneAction) {
        if (state.actionDetailMap !== _zoneMonsterCacheActionMapRef) {
            _zoneMonsterExpectCache.clear();
            _zoneMonsterCacheActionMapRef = state.actionDetailMap;
        }
        if (_zoneMonsterExpectCache.has(zoneAction.hrid)) {
            return _zoneMonsterExpectCache.get(zoneAction.hrid);
        }

        const fi = zoneAction?.combatZoneInfo?.fightInfo;
        const result = new Map();
        if (!fi) return result;

        const hasBoss = Array.isArray(fi.bossSpawns) && fi.bossSpawns.length > 0;
        const battlesPerBoss = Math.max(1, Number(fi.battlesPerBoss || 10));
        const randomWeight = hasBoss ? (battlesPerBoss - 1) / battlesPerBoss : 1;
        const bossWeight = hasBoss ? 1 / battlesPerBoss : 0;

        const rsi = fi.randomSpawnInfo;
        const spawns = Array.isArray(rsi?.spawns) ? rsi.spawns : [];
        const maxSlots = Math.max(0, Math.floor(Number(rsi?.maxSpawnCount || 0)));
        const maxStr = Number(rsi?.maxTotalStrength || 0);
        const totalRate = spawns.reduce((s, sp) => s + Math.max(0, Number(sp.rate || 0)), 0);

        if (spawns.length > 0 && maxSlots > 0 && totalRate > 0) {
            const probs = spawns.map((sp) => Math.max(0, Number(sp.rate || 0)) / totalRate);
            const memo = new Map();

            function dp(slot, remStr) {
                if (slot >= maxSlots) return null;
                const key = `${slot}:${remStr}`;
                if (memo.has(key)) return memo.get(key);
                const expected = new Map();
                for (let i = 0; i < spawns.length; i += 1) {
                    const p = probs[i];
                    if (p <= 0) continue;
                    const sp = spawns[i];
                    const str = Number(sp.strength || 0);
                    if (str <= remStr) {
                        const mHrid = sp.combatMonsterHrid;
                        expected.set(mHrid, (expected.get(mHrid) || 0) + p);
                        const sub = dp(slot + 1, remStr - str);
                        if (sub) {
                            for (const [subM, subCnt] of sub.entries()) {
                                expected.set(subM, (expected.get(subM) || 0) + p * subCnt);
                            }
                        }
                    }
                }
                memo.set(key, expected);
                return expected;
            }

            const randExpected = dp(0, maxStr);
            if (randExpected) {
                for (const [mHrid, cnt] of randExpected.entries()) {
                    result.set(mHrid, (result.get(mHrid) || 0) + randomWeight * cnt);
                }
            }
        }

        if (hasBoss && bossWeight > 0) {
            for (const bsp of fi.bossSpawns) {
                const mHrid = bsp.combatMonsterHrid;
                if (!mHrid) continue;
                result.set(mHrid, (result.get(mHrid) || 0) + bossWeight);
            }
        }

        _zoneMonsterExpectCache.set(zoneAction.hrid, result);
        return result;
    }

    function computeZoneExpectedDropsPerHour(zoneAction, zoneCfg) {
        const monsters = state.cachedInitClientData?.combatMonsterDetailMap;
        const dropsPerHour = new Map();
        if (!monsters || !zoneAction || !zoneCfg) return dropsPerHour;

        const eph = Number(zoneCfg.eph || 0);
        if (!(eph > 0)) return dropsPerHour;
        const tier = Math.max(0, Math.min(Number(zoneAction.maxDifficulty || 0), Math.floor(Number(zoneCfg.tier || 0))));
        const maxPartySize = getZoneMaxPartySize(zoneAction);
        const partySize = Math.max(1, Math.min(maxPartySize, Math.floor(Number(zoneCfg.partySize || 1))));

        const hasSimBuffs = Boolean(
            zoneCfg.simMeta &&
            !zoneCfg.simMeta.allUnsafe &&
            Number.isFinite(Number(zoneCfg.simMeta.dropRatePct))
        );
        let dropRatePct;
        let dropQtyPct;
        let rareFindPct;
        if (hasSimBuffs) {
            dropRatePct = Number(zoneCfg.simMeta.dropRatePct);
            dropQtyPct = Number(zoneCfg.simMeta.dropQtyPct);
            rareFindPct = Number(zoneCfg.simMeta.rareFindPct);
        } else {
            const effCons = Array.isArray(zoneCfg.consumables)
                ? zoneCfg.consumables
                : (combatEphState.globalConsumables || []);
            const autoBuffs = getLiveAutoCombatDropBuffs(effCons);
            const manualRate = Number(combatEphState.combatDropRatePct || 0);
            const manualQty = Number(combatEphState.combatDropQtyPct || 0);
            const manualRare = Number(combatEphState.combatRareFindPct || 0);
            dropRatePct = manualRate > 0 ? manualRate : autoBuffs.dropRatePct;
            dropQtyPct = manualQty > 0 ? manualQty : autoBuffs.dropQtyPct;
            rareFindPct = manualRare > 0 ? manualRare : autoBuffs.rareFindPct;
        }

        const dropRateMult = 1 + Math.max(0, dropRatePct) / 100;
        const dropQtyMult = 1 + Math.max(0, dropQtyPct) / 100;
        const rareFindMult = 1 + Math.max(0, rareFindPct) / 100;
        const levelGapMult = hasSimBuffs && Number.isFinite(Number(zoneCfg.simMeta?.debuffOnLevelGap))
            ? Math.max(0.1, 1 + Number(zoneCfg.simMeta.debuffOnLevelGap))
            : 1;
        const tierMult = 1 + 0.1 * tier;

        const expectedMonsters = computeZoneExpectedMonstersPerEncounter(zoneAction);
        for (const [mHrid, killsPerEnc] of expectedMonsters.entries()) {
            const monster = monsters[mHrid];
            if (!monster || !(killsPerEnc > 0)) continue;
            const killsPerHour = ((eph * killsPerEnc) / partySize) * levelGapMult;

            if (Array.isArray(monster.dropTable)) {
                for (let i = 0; i < monster.dropTable.length; i += 1) {
                    const drop = monster.dropTable[i];
                    if ((Number(drop.minDifficultyTier || 0)) > tier) continue;
                    const rawRate = tierMult * (Number(drop.dropRate || 0) + Number(drop.dropRatePerDifficultyTier || 0) * tier);
                    const effRate = Math.min(1, Math.min(1, rawRate) * dropRateMult);
                    if (!(effRate > 0)) continue;
                    const avgCount = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                    const perHour = killsPerHour * effRate * avgCount * dropQtyMult;
                    if (perHour > 0) {
                        dropsPerHour.set(drop.itemHrid, (dropsPerHour.get(drop.itemHrid) || 0) + perHour);
                    }
                }
            }

            if (Array.isArray(monster.rareDropTable)) {
                for (let i = 0; i < monster.rareDropTable.length; i += 1) {
                    const drop = monster.rareDropTable[i];
                    if ((Number(drop.minDifficultyTier || 0)) > tier) continue;
                    const effRate = Math.min(1, Number(drop.dropRate || 0) * rareFindMult);
                    if (!(effRate > 0)) continue;
                    const avgCount = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                    const perHour = killsPerHour * effRate * avgCount * dropQtyMult;
                    if (perHour > 0) {
                        dropsPerHour.set(drop.itemHrid, (dropsPerHour.get(drop.itemHrid) || 0) + perHour);
                    }
                }
            }
        }
        return dropsPerHour;
    }

    function computeZoneBestDropsForParty1(zoneAction, p1Entry, globalConsSec) {
        const bestDrops = new Map();
        if (!zoneAction || !p1Entry?.tiers) return bestDrops;
        const maxDifficulty = Math.max(0, Number(zoneAction.maxDifficulty || 0));
        for (const [tKey, tCfg] of Object.entries(p1Entry.tiers)) {
            const t = Math.floor(Number(tKey));
            if (!Number.isFinite(t) || t < 0 || t > maxDifficulty) continue;
            const eph = Number(tCfg?.eph || 0);
            if (!(eph > 0)) continue;
            const hasCustomCons = Array.isArray(tCfg.consumables);
            const effConsSec = hasCustomCons
                ? computeCombatConsumablesSecondsPerHour(tCfg.consumables).totalSeconds
                : Number(globalConsSec || 0);
            const effHourSec = 3600 + effConsSec;
            const dphMap = computeZoneExpectedDropsPerHour(zoneAction, {
                eph,
                tier: t,
                partySize: 1,
                consumables: tCfg.consumables,
                simMeta: tCfg.simMeta || null,
            });
            const loadoutName = (tCfg.simMeta && !tCfg.simMeta.allUnsafe && tCfg.simMeta.loadoutName) ? tCfg.simMeta.loadoutName : "";
            for (const [itemHrid, dph] of dphMap.entries()) {
                if (!(dph > 0)) continue;
                const secondsPerItem = effHourSec / dph;
                const prev = bestDrops.get(itemHrid);
                if (!prev || secondsPerItem < prev.secondsPerItem) {
                    bestDrops.set(itemHrid, { dph, secondsPerItem, tier: t, loadoutName });
                }
            }
        }
        return bestDrops;
    }

    function getConfiguredCombatZoneHourlySnapshots() {
        loadCombatEphConfig();
        const snapshots = [];
        const actionMap = state.actionDetailMap;
        if (!actionMap || !state.cachedInitClientData?.combatMonsterDetailMap) {
            return snapshots;
        }

        let globalConsInfo = null;
        for (const [zoneHrid, rawZoneCfg] of Object.entries(combatEphState.zones || {})) {
            const zoneAction = actionMap[zoneHrid];
            if (!zoneAction || zoneAction.type !== "/action_types/combat") continue;
            const maxPartySize = getZoneMaxPartySize(zoneAction);
            const maxDifficulty = Math.max(0, Number(zoneAction.maxDifficulty || 0));
            const zoneEntry = normalizeCombatZoneEntry(rawZoneCfg, maxPartySize);

            const candidates = [];
            for (const [tKey, tCfg] of Object.entries(zoneEntry.parties["1"]?.tiers || {})) {
                const tier = Math.floor(Number(tKey));
                if (!Number.isFinite(tier) || tier < 0 || tier > maxDifficulty) continue;
                const eph = Number(tCfg?.eph || 0);
                if (!(eph > 0)) continue;
                candidates.push({
                    eph,
                    tier,
                    partySize: 1,
                    consumables: tCfg.consumables,
                    simMeta: tCfg.simMeta || null,
                });
            }

            if (maxPartySize > 1) {
                for (const pSize of [2, 3]) {
                    if (pSize > maxPartySize) continue;
                    const pCfg = zoneEntry.parties[String(pSize)];
                    if (!pCfg || !(Number(pCfg.eph || 0) > 0)) continue;
                    const tier = Math.max(0, Math.min(maxDifficulty, Math.floor(Number(pCfg.tier || 0))));
                    candidates.push({
                        eph: Number(pCfg.eph),
                        tier,
                        partySize: pSize,
                        consumables: pCfg.consumables,
                        simMeta: pCfg.simMeta || null,
                    });
                }
            }

            for (const cand of candidates) {
                const dphMap = computeZoneExpectedDropsPerHour(zoneAction, cand);
                let consInfo;
                if (Array.isArray(cand.consumables)) {
                    consInfo = computeCombatConsumablesSecondsPerHour(cand.consumables);
                } else {
                    if (!globalConsInfo) {
                        globalConsInfo = computeCombatConsumablesSecondsPerHour(combatEphState.globalConsumables || []);
                    }
                    consInfo = globalConsInfo;
                }
                const loadoutName = (cand.simMeta && !cand.simMeta.allUnsafe && cand.simMeta.loadoutName)
                    ? cand.simMeta.loadoutName
                    : "";
                snapshots.push({
                    zoneHrid,
                    zoneName: getCombatZoneDisplayName(zoneAction),
                    zoneNameEn: zoneAction.name || zoneHrid,
                    tier: cand.tier,
                    partySize: cand.partySize,
                    eph: cand.eph,
                    loadoutName,
                    effectiveHourSeconds: 3600 + consInfo.totalSeconds,
                    consumableSecondsPerHour: consInfo.totalSeconds,
                    consumables: consInfo.rows,
                    dropsPerHourMap: dphMap,
                });
            }
        }
        return snapshots;
    }

    function getCombatDropTimeMap() {
        loadCombatEphConfig();
        if (state.combatDropPlanMapCache) return state.combatDropPlanMapCache;

        const bestMap = new Map();
        const snapshots = getConfiguredCombatZoneHourlySnapshots();
        for (let i = 0; i < snapshots.length; i += 1) {
            const snap = snapshots[i];
            for (const [itemHrid, dropsPerHour] of snap.dropsPerHourMap.entries()) {
                if (itemHrid === "/items/coin") continue;
                if (!(dropsPerHour > 0)) continue;
                const secondsPerItem = snap.effectiveHourSeconds / dropsPerHour;
                const combatSecondsPerItem = 3600 / dropsPerHour;
                const consumableSecondsPerItem = snap.consumableSecondsPerHour / dropsPerHour;
                const prev = bestMap.get(itemHrid);
                if (!prev || secondsPerItem < prev.secondsPerItem) {
                    bestMap.set(itemHrid, {
                        kind: "combat_zone_drop",
                        itemHrid,
                        zoneHrid: snap.zoneHrid,
                        zoneName: snap.zoneName,
                        tier: snap.tier,
                        eph: snap.eph,
                        partySize: snap.partySize,
                        loadoutName: snap.loadoutName,
                        dropsPerHour,
                        effectiveHourSeconds: snap.effectiveHourSeconds,
                        consumableSecondsPerHour: snap.consumableSecondsPerHour,
                        consumables: snap.consumables,
                        combatSecondsPerItem,
                        consumableSecondsPerItem,
                        secondsPerItem,
                        unitSeconds: secondsPerItem,
                    });
                }
            }
        }

        state.combatDropPlanMapCache = bestMap;
        return bestMap;
    }

    function applyPartySimResultToZone(zoneHrid, maxPartySize, partySize, tier, simRes, meta = {}) {
        const pSize = Math.floor(Number(partySize || 0));
        if (pSize !== 2 && pSize !== 3) return false;
        const zoneAction = state.actionDetailMap?.[zoneHrid];
        const resolvedMaxParty = Math.max(
            Number(maxPartySize || 0),
            zoneAction ? getZoneMaxPartySize(zoneAction) : 3
        );
        if (resolvedMaxParty < pSize) return false;
        const maxDifficulty = Math.max(0, Number(zoneAction?.maxDifficulty ?? MAX_COMBAT_DIFFICULTY_TIER));
        const safeTier = Math.max(0, Math.min(maxDifficulty, Math.floor(Number(tier || 0))));
        const eph = Math.round(Math.max(0, Number(simRes?.encountersPerHour ?? simRes?.eph ?? 0)) * 10) / 10;
        if (!(eph > 0)) return false;

        const entry = ensureCombatZoneEntry(zoneHrid, resolvedMaxParty);
        const normCons = Array.isArray(simRes?.actualConsumables)
            ? normalizeConsumableList(simRes.actualConsumables)
            : null;
        const partyMembers = Array.isArray(meta.partyMembers)
            ? meta.partyMembers.map((x) => String(x || "").trim()).filter(Boolean)
            : [];
        const consInfo = computeCombatConsumablesSecondsPerHour(normCons || []);
        const dropRatePct = Math.round(Math.max(0, Number(simRes?.dropRatePct || 0)) * 100) / 100;
        const dropQtyPct = Math.round(Math.max(0, Number(simRes?.dropQtyPct || 0)) * 100) / 100;
        const rareFindPct = Math.round(Math.max(0, Number(simRes?.rareFindPct || 0)) * 100) / 100;
        const debuffOnLevelGap = Number.isFinite(Number(simRes?.debuffOnLevelGap))
            ? Math.round(Number(simRes.debuffOnLevelGap) * 10000) / 10000
            : 0;
        const deathsPerHour = Math.round(Math.max(0, Number(simRes?.deathsPerHour || 0)) * 1000) / 1000;
        const teamMaxDeathsPerHour = Math.round(
            Math.max(deathsPerHour, Number(simRes?.teamMaxDeathsPerHour || 0)) * 1000
        ) / 1000;

        entry.parties[String(pSize)] = {
            eph,
            tier: safeTier,
            consumables: normCons,
            simMeta: {
                allUnsafe: false,
                source: String(meta.source || "party_sim"),
                partySize: pSize,
                partyMembers,
                loadoutName: String(meta.loadoutName || `${pSize}P 队伍模拟`),
                deathsPerHour,
                teamMaxDeathsPerHour,
                simHours: Math.max(1, Math.round(Number(meta.simHours || simRes?.simulatedHours || 24))),
                optMode: String(meta.optMode || "ironcow_time"),
                dropRatePct,
                dropQtyPct,
                rareFindPct,
                debuffOnLevelGap,
                effectiveHourSec: Math.round(3600 + consInfo.totalSeconds),
                comparedCount: Number(meta.comparedCount || 1),
                summary: Array.isArray(meta.summary) ? meta.summary : [],
                updatedAt: Date.now(),
            },
        };
        if (meta.save !== false) {
            saveCombatEphConfig();
        }
        return true;
    }

    function getCombatZoneDropTimePlan(itemHrid) {
        if (!itemHrid) return null;
        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid) && !isCombatEssenceEphPricingEnabled()) return null;
        if (GEM_ITEM_HRIDS.has(itemHrid) || itemHrid === SUNSTONE_HRID) return null;
        const map = getCombatDropTimeMap();
        return map.get(itemHrid) || null;
    }
