    // =========================================================================
    // [ICTime-Mod] Solo Combat Simulator Engine Integration
    // Reuses upstream ICTime v2.1.20's embedded Rust/WASM combat simulator in a
    // lazy on-demand Web Worker pool. Supports multi-loadout comparison and
    // one-click batch simulation for all solo / 1P planet zones (T0-T5).
    // =========================================================================
    const SIM_SUPPORTED_EQUIP_TYPES = new Set([
        "/equipment_types/head",
        "/equipment_types/body",
        "/equipment_types/legs",
        "/equipment_types/feet",
        "/equipment_types/hands",
        "/equipment_types/main_hand",
        "/equipment_types/two_hand",
        "/equipment_types/off_hand",
        "/equipment_types/pouch",
        "/equipment_types/back",
        "/equipment_types/neck",
        "/equipment_types/earrings",
        "/equipment_types/ring",
        "/equipment_types/belt",
        "/equipment_types/charm",
    ]);

    const SIM_COMBAT_BUFF_BASES = [
        "personalActionTypeBuffs",
        "communityActionTypeBuffs",
        "mooPassActionTypeBuffs",
        "guildActionTypeBuffs",
    ];
    const SIM_COMBAT_BUFF_DICT_KEYS = SIM_COMBAT_BUFF_BASES.flatMap((base) => [`${base}Dict`, `${base}Map`]);

    const SIM_COMBAT_SEAL_TYPES = new Set([
        "attack_speed",
        "cast_speed",
        "combat_drop",
        "critical_rate",
        "damage",
        "rare_find",
        "wisdom",
    ]);

    const SIM_WS_INCREMENTAL_FIELDS = [
        "characterItems",
        "characterEquipment",
        "characterSkills",
        "actionTypeFoodSlotsMap",
        "actionTypeDrinkSlotsMap",
        "combatUnit",
        "characterAbilities",
        "characterAbilityMap",
        "abilityCombatTriggersMap",
        "consumableCombatTriggersMap",
        "characterHouseRoomMap",
        "characterAchievements",
        "characterAchievementMap",
        "characterLoadoutMap",
        "characterTalismanMap",
        "characterTalismans",
        "characterBuffs",
        "communityBuffs",
        "characterLabyrinth",
        "characterInfo",
        ...SIM_COMBAT_BUFF_DICT_KEYS,
    ];

    let _simCapturedCharData = null;
    let _simWorkerPool = [];
    let _simWorkerReqId = 0;
    const _simJobQueue = [];

    function computeOptimalSimWorkerCount(maxWorkers = 12) {
        if (typeof navigator === "undefined") return 2;
        const hw = Math.floor(Number(navigator.hardwareConcurrency || 4));
        const ua = String(navigator.userAgent || "");
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
        const cap = isMobile ? Math.min(maxWorkers, 2) : maxWorkers;
        if (!Number.isFinite(hw) || hw <= 2) return Math.max(1, Math.min(cap, hw || 2));
        if (hw <= 4) return Math.max(2, Math.min(cap, hw - 1));
        return Math.max(2, Math.min(cap, hw - 2));
    }

    const combatSimRunState = {
        running: false,
        cancelled: false,
        done: 0,
        total: 0,
        currentLabel: "",
        lastSummaryText: "",
    };

    function initCombatSimWsHook() {
        if (typeof window === "undefined" || typeof MessageEvent === "undefined") return;
        if (window.__ictime_plus_sim_ws_hooked__) return;
        window.__ictime_plus_sim_ws_hooked__ = true;

        const desc = Object.getOwnPropertyDescriptor(MessageEvent.prototype, "data");
        if (!desc?.get) return;
        const origGet = desc.get;

        Object.defineProperty(MessageEvent.prototype, "data", {
            ...desc,
            get: function hookedSimWsData() {
                const socket = this.currentTarget;
                const msg = origGet.call(this);
                if (!socket || typeof socket.url !== "string" || !/milkywayidle(?:cn)?\.com/i.test(socket.url)) {
                    return msg;
                }
                if (typeof msg !== "string") return msg;
                const maybeInit = msg.includes("init_character_data");
                const maybeDelta = _simCapturedCharData && (
                    msg.includes("character") ||
                    msg.includes("endCharacter") ||
                    msg.includes("combatUnit") ||
                    msg.includes("actionType") ||
                    msg.includes("TriggersMap") ||
                    msg.includes("Talisman") ||
                    msg.includes("communityBuffs")
                );
                if (!maybeInit && !maybeDelta) return msg;

                try {
                    const parsed = JSON.parse(msg);
                    if (parsed?.type === "init_character_data") {
                        _simCapturedCharData = parsed;
                        return msg;
                    }
                    if (_simCapturedCharData && parsed && typeof parsed === "object") {
                        const prevAbilities = Array.isArray(parsed.endCharacterAbilities) && _simCapturedCharData.combatUnit
                            ? (_simCapturedCharData.combatUnit.combatAbilities || []).slice()
                            : null;

                        for (let i = 0; i < SIM_WS_INCREMENTAL_FIELDS.length; i += 1) {
                            const f = SIM_WS_INCREMENTAL_FIELDS[i];
                            if (parsed[f] !== undefined) {
                                _simCapturedCharData[f] = parsed[f];
                            }
                        }

                        if (Array.isArray(parsed.endCharacterItems) && Array.isArray(_simCapturedCharData.characterItems)) {
                            for (const updated of parsed.endCharacterItems) {
                                const idx = _simCapturedCharData.characterItems.findIndex((ci) => ci.id === updated.id);
                                if (idx !== -1) _simCapturedCharData.characterItems[idx] = updated;
                                else _simCapturedCharData.characterItems.push(updated);
                            }
                        }

                        if (prevAbilities && _simCapturedCharData.combatUnit) {
                            const slotMap = new Map();
                            const seenHrids = new Set();
                            let nextSlot = 1;
                            for (const a of prevAbilities) {
                                if (!a?.abilityHrid || seenHrids.has(a.abilityHrid)) continue;
                                seenHrids.add(a.abilityHrid);
                                if (a.slotNumber > 0) slotMap.set(a.slotNumber, { ...a });
                                else {
                                    slotMap.set(nextSlot, { ...a, slotNumber: nextSlot });
                                    nextSlot += 1;
                                }
                            }
                            for (const ab of parsed.endCharacterAbilities) {
                                if (ab.slotNumber > 0) {
                                    slotMap.set(ab.slotNumber, ab);
                                } else {
                                    for (const [slot, existing] of slotMap.entries()) {
                                        if (existing.abilityHrid === ab.abilityHrid) {
                                            slotMap.delete(slot);
                                            break;
                                        }
                                    }
                                }
                            }
                            _simCapturedCharData.combatUnit.combatAbilities =
                                Array.from(slotMap.values()).sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0));
                            _simCapturedCharData._wsAbilityTimestamp = Date.now();
                        }
                    }
                } catch (_err) {}
                return msg;
            },
        });
    }

    function mergeReactCharFields(targetObj, srcState) {
        if (!srcState || typeof srcState !== "object") return;
        const keys = [
            "characterItemMap", "characterItems", "characterEquipment", "characterItemByLocationMap",
            "characterSkillMap", "characterSkills",
            "actionTypeFoodSlotsDict", "actionTypeFoodSlotsMap",
            "actionTypeDrinkSlotsDict", "actionTypeDrinkSlotsMap",
            "combatUnit", "characterAbilities", "characterAbilityMap",
            "abilityCombatTriggersMap", "abilityCombatTriggersDict",
            "consumableCombatTriggersMap", "consumableCombatTriggersDict",
            "characterHouseRoomDict", "characterHouseRoomMap",
            "characterAchievements", "characterAchievementMap",
            "characterLoadoutDict", "characterLoadoutMap",
            "characterTalismanMap", "characterTalismans",
            "characterBuffs", "communityBuffs",
            "characterLabyrinth", "characterInfo", "character",
            ...SIM_COMBAT_BUFF_DICT_KEYS,
        ];
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (srcState[k] !== undefined && targetObj[k] === undefined) {
                targetObj[k] = srcState[k];
            }
        }
    }

    function getLiveCombatSimCharacterSnapshot() {
        const appState = typeof getGameState === "function" ? getGameState() : null;
        const snap = _simCapturedCharData ? { ..._simCapturedCharData } : {};

        const wsAbilityFresh = snap._wsAbilityTimestamp && (Date.now() - snap._wsAbilityTimestamp < 10000);
        const savedWsAbilities = wsAbilityFresh ? snap.combatUnit?.combatAbilities?.slice() : null;

        if (appState && typeof appState === "object") {
            const directOverlay = [
                "characterSkillMap", "characterSkills",
                "characterItemMap", "characterItems", "characterItemByLocationMap",
                "actionTypeDrinkSlotsDict", "actionTypeDrinkSlotsMap",
                "actionTypeFoodSlotsDict", "actionTypeFoodSlotsMap",
                "characterLoadoutDict", "characterLoadoutMap",
                "characterHouseRoomDict", "characterHouseRoomMap",
                "characterAchievements", "characterAchievementMap",
                "characterTalismanMap", "characterTalismans",
                "characterBuffs", "communityBuffs",
                "characterLabyrinth", "characterInfo", "character",
                "abilityCombatTriggersMap", "abilityCombatTriggersDict",
                "consumableCombatTriggersMap", "consumableCombatTriggersDict",
                "combatUnit", "characterAbilities", "characterAbilityMap",
                ...SIM_COMBAT_BUFF_DICT_KEYS,
            ];
            for (const k of directOverlay) {
                if (appState[k] !== undefined) snap[k] = appState[k];
            }
        }

        if (typeof document !== "undefined" && (!snap.combatUnit || !snap.characterAbilities || !snap.abilityCombatTriggersMap || !snap.characterAchievements || !snap.communityBuffs)) {
            try {
                const gamePage = document.querySelector('[class^="GamePage"]');
                const reactKey = gamePage ? Object.keys(gamePage).find((k) => k.startsWith("__reactFiber$")) : "";
                let node = reactKey ? gamePage[reactKey] : null;
                const visited = new Set();
                for (let i = 0; i < 20 && node; i += 1) {
                    if (visited.has(node)) break;
                    visited.add(node);
                    mergeReactCharFields(snap, node.stateNode?.state);
                    let hook = node.memoizedState;
                    for (let h = 0; h < 30 && hook; h += 1) {
                        const ms = hook.memoizedState;
                        if (ms && typeof ms === "object" && !Array.isArray(ms)) {
                            mergeReactCharFields(snap, ms);
                        }
                        hook = hook.next;
                    }
                    node = node.return;
                }
            } catch (_err) {}
        }

        if (savedWsAbilities && snap.combatUnit) {
            snap.combatUnit = { ...snap.combatUnit, combatAbilities: savedWsAbilities };
        }
        return { snap, appState: appState || {} };
    }

    function simContainerToValues(container) {
        if (!container) return [];
        if (container instanceof Map) return Array.from(container.values());
        if (Array.isArray(container)) return container;
        if (typeof container === "object") return Object.values(container);
        return [];
    }

    function simContainerToPlainObj(container) {
        if (!container) return {};
        if (container instanceof Map) return Object.fromEntries(container.entries());
        if (typeof container === "object") return container;
        return {};
    }

    function getAvailableCombatSimSources() {
        const { snap } = getLiveCombatSimCharacterSnapshot();
        const loadoutMap = snap.characterLoadoutMap || snap.characterLoadoutDict || state.characterLoadoutDict;
        const loadouts = simContainerToValues(loadoutMap)
            .filter((lo) => lo && lo.id != null)
            .sort((a, b) => {
                const aCmb = a.actionTypeHrid === "/action_types/combat" ? 0 : 1;
                const bCmb = b.actionTypeHrid === "/action_types/combat" ? 0 : 1;
                if (aCmb !== bCmb) return aCmb - bCmb;
                return Number(a.id) - Number(b.id);
            });

        const sources = [{
            id: "__equipped__",
            name: "当前穿戴装备",
            isEquipped: true,
            isCombatLoadout: true,
        }];
        for (const lo of loadouts) {
            sources.push({
                id: String(lo.id),
                name: lo.name || `#${lo.id}`,
                isEquipped: false,
                isCombatLoadout: lo.actionTypeHrid === "/action_types/combat",
                loadout: lo,
            });
        }
        return sources;
    }

    function normalizeSimBuffEntry(buff) {
        if (!buff?.typeHrid) return null;
        const flatBoost = (Number(buff.flatBoost || 0) || 0) + (Number(buff.flatBoostLevelBonus || 0) || 0);
        const ratioBoost = (Number(buff.ratioBoost || 0) || 0) + (Number(buff.ratioBoostLevelBonus || 0) || 0);
        return {
            uniqueHrid: String(buff.uniqueHrid || ""),
            typeHrid: String(buff.typeHrid || ""),
            ratioBoost,
            ratioBoostLevelBonus: 0,
            flatBoost,
            flatBoostLevelBonus: 0,
            startTime: String(buff.startTime || "0001-01-01T00:00:00Z"),
            duration: Math.max(0, Number(buff.duration || 0) || 0),
        };
    }

    function readFirstNonEmptyCombatBuffList(base, sources) {
        for (let s = 0; s < sources.length; s += 1) {
            const src = sources[s];
            if (!src || typeof src !== "object") continue;
            for (const key of [`${base}Dict`, `${base}Map`]) {
                const dict = src[key];
                if (!dict) continue;
                const rawList = dict instanceof Map
                    ? dict.get("/action_types/combat")
                    : dict["/action_types/combat"];
                if (Array.isArray(rawList) && rawList.length > 0) {
                    return rawList;
                }
            }
        }
        return [];
    }

    function getCombatSimExtraBuffs(snap, appState) {
        const buffs = [];
        const seen = new Set();
        const sources = [appState, snap, state];
        for (const base of SIM_COMBAT_BUFF_BASES) {
            const rawList = readFirstNonEmptyCombatBuffList(base, sources);
            for (const raw of rawList) {
                const norm = normalizeSimBuffEntry(raw);
                if (!norm || !norm.typeHrid) continue;
                const key = `${norm.typeHrid}|${norm.uniqueHrid}|${norm.ratioBoost}|${norm.flatBoost}`;
                if (seen.has(key)) continue;
                seen.add(key);
                buffs.push(norm);
            }
        }
        return buffs;
    }

    function buildWasmCombatBuffsList(snap, appState, now = Date.now()) {
        const buffs = [];
        const sources = [appState, snap, state];
        const seenSeals = new Set();
        let hasComDrop = false;
        let hasComExp = false;
        let hasMooPass = false;

        // 1) Personal combat seals from characterBuffs
        for (const src of sources) {
            if (!Array.isArray(src?.characterBuffs) || src.characterBuffs.length === 0) continue;
            for (const b of src.characterBuffs) {
                const type = String(b?.hrid || "").split("/").pop();
                if (!SIM_COMBAT_SEAL_TYPES.has(type)) continue;
                const end = Date.parse(b.expiresAt);
                if (!(end > now)) continue;
                const sealItem = `/items/seal_of_${type}`;
                if (seenSeals.has(sealItem)) continue;
                seenSeals.add(sealItem);
                buffs.push({ key: "seal", value: sealItem, end });
            }
            break;
        }

        // 2) Community buffs (level integer, NOT decimal!)
        for (const src of sources) {
            if (!Array.isArray(src?.communityBuffs) || src.communityBuffs.length === 0) continue;
            for (const b of src.communityBuffs) {
                const tail = String(b?.hrid || "").split("/").pop();
                const key = tail === "combat_drop_quantity" ? "comDrop" : (tail === "experience" ? "comExp" : "");
                if (!key || b.isDone) continue;
                const startMs = Date.parse(b.startTime);
                const endMs = Date.parse(b.expireTime);
                if (Number.isFinite(startMs) && startMs > now) continue;
                if (!(endMs > now)) continue;
                const lv = Math.max(1, Math.floor(Number(b.level || 1)));
                buffs.push({ key, value: lv, end: endMs });
                if (key === "comDrop") hasComDrop = true;
                if (key === "comExp") hasComExp = true;
            }
            break;
        }

        // Fallback: derive community buff integer level from communityActionTypeBuffsDict if communityBuffs wasn't populated
        if (!hasComDrop || !hasComExp) {
            const comList = readFirstNonEmptyCombatBuffList("communityActionTypeBuffs", sources);
            for (const raw of comList) {
                const norm = normalizeSimBuffEntry(raw);
                if (!norm) continue;
                if (!hasComDrop && norm.typeHrid === "/buff_types/combat_drop_quantity" && norm.flatBoost > 0) {
                    const lv = Math.max(1, Math.round((norm.flatBoost - 0.2) / 0.005) + 1);
                    buffs.push({ key: "comDrop", value: lv, end: now + 86400e3 });
                    hasComDrop = true;
                } else if (!hasComExp && norm.typeHrid === "/buff_types/wisdom" && norm.flatBoost > 0) {
                    const lv = Math.max(1, Math.round((norm.flatBoost - 0.2) / 0.005) + 1);
                    buffs.push({ key: "comExp", value: lv, end: now + 86400e3 });
                    hasComExp = true;
                }
            }
        }

        // 3) MooPass
        for (const src of sources) {
            const expStr = src?.characterInfo?.mooPassExpireTime;
            if (!expStr) continue;
            const endMs = Date.parse(expStr);
            if (endMs > now) {
                buffs.push({ key: "mooPass", value: true, end: endMs });
                hasMooPass = true;
            }
            break;
        }
        if (!hasMooPass) {
            const mooList = readFirstNonEmptyCombatBuffList("mooPassActionTypeBuffs", sources);
            if (mooList.length > 0) {
                buffs.push({ key: "mooPass", value: true, end: now + 86400e3 });
            }
        }

        return buffs;
    }

    function resolveSimTriggers(hrid, triggerMap, initClientData) {
        const explicit = triggerMap?.[hrid];
        const raw = Array.isArray(explicit) && explicit.length > 0
            ? explicit
            : (initClientData?.abilityDetailMap?.[hrid]?.defaultCombatTriggers
                || initClientData?.itemDetailMap?.[hrid]?.consumableDetail?.defaultCombatTriggers
                || initClientData?.itemDetailMap?.[hrid]?.defaultCombatTriggers
                || []);
        if (!Array.isArray(raw)) return [];
        return raw
            .map((t) => ({
                dependencyHrid: String(t?.dependencyHrid || ""),
                conditionHrid: String(t?.conditionHrid || ""),
                comparatorHrid: String(t?.comparatorHrid || ""),
                value: Number.isFinite(Number(t?.value)) ? Number(t.value) : 0,
            }))
            .filter((t) => t.dependencyHrid && t.conditionHrid && t.comparatorHrid);
    }

    function buildSimPlayerDto(sourceId, snap, appState, initClientData) {
        if (!initClientData) return null;
        const skillLevels = {
            attackLevel: 1,
            magicLevel: 1,
            meleeLevel: 1,
            rangedLevel: 1,
            defenseLevel: 1,
            staminaLevel: 1,
            intelligenceLevel: 1,
        };
        const skillRows = simContainerToValues(snap.characterSkills || snap.characterSkillMap || state.characterSkillMap);
        for (const sk of skillRows) {
            const type = sk?.skillHrid?.split("/").pop();
            if (type && Object.prototype.hasOwnProperty.call(skillLevels, `${type}Level`)) {
                skillLevels[`${type}Level`] = Math.max(1, Number(sk.level || 1));
            }
        }

        // House rooms
        const houseRooms = {};
        const houseRows = simContainerToValues(snap.characterHouseRoomMap || snap.characterHouseRoomDict || state.characterHouseRoomMap);
        for (const hr of houseRows) {
            if (hr?.houseRoomHrid && Number(hr.level) > 0) {
                houseRooms[hr.houseRoomHrid] = Number(hr.level);
            }
        }

        // Achievements
        const achievements = {};
        const achRows = simContainerToValues(snap.characterAchievements || snap.characterAchievementMap);
        for (const ach of achRows) {
            if (ach?.achievementHrid && ach.isCompleted) {
                achievements[ach.achievementHrid] = true;
            }
        }

        // Ability level lookup
        const abilityLevelMap = {};
        const charAbilityRows = simContainerToValues(snap.characterAbilities || snap.characterAbilityMap);
        for (const ab of charAbilityRows) {
            if (ab?.abilityHrid) abilityLevelMap[ab.abilityHrid] = Math.max(1, Number(ab.level || 1));
        }

        const charItems = simContainerToValues(snap.characterItems || snap.characterItemMap || state.characterItemMap);
        const equipment = {};
        const food = [null, null, null];
        const drinks = [null, null, null];
        // Upstream v2.1.20 Rust/WASM engine expects 0-indexed 5-slot abilities array
        const abilities = [null, null, null, null, null];

        const rawTalismanContainer = snap.characterTalismanMap || snap.characterTalismans || appState?.characterTalismanMap || state.characterTalismanMap;
        const talismanById = new Map();
        for (const t of simContainerToValues(rawTalismanContainer)) {
            if (!t) continue;
            if (t.id != null) {
                talismanById.set(String(t.id), t);
            }
        }
        if (rawTalismanContainer && typeof rawTalismanContainer === "object" && !(rawTalismanContainer instanceof Map) && !Array.isArray(rawTalismanContainer)) {
            for (const [k, t] of Object.entries(rawTalismanContainer)) {
                if (t && !talismanById.has(String(k))) {
                    talismanById.set(String(k), t);
                }
            }
        }
        const toTalismanDto = (t, slotIndexOverride = null) => {
            if (!t || !t.talismanTypeHrid) return null;
            const slotIndex = Number(slotIndexOverride ?? t.slotIndex ?? 0);
            if (!(slotIndex > 0)) return null;
            const modifiers = Array.isArray(t.modifiers)
                ? t.modifiers
                    .filter((m) => m && m.hrid)
                    .map((m) => ({ hrid: m.hrid, grade: Math.max(1, Number(m.grade || 1)) }))
                : [];
            return {
                talismanTypeHrid: t.talismanTypeHrid,
                modifiers,
                slotIndex,
            };
        };
        let characterTalismans = [];

        if (sourceId === "__equipped__") {
            if (charItems.length > 0) {
                for (const it of charItems) {
                    if (!it?.itemHrid || !it.itemLocationHrid) continue;
                    if (it.itemLocationHrid === "/item_locations/inventory" || !(Number(it.count ?? 1) > 0)) continue;
                    const eqType = initClientData?.itemDetailMap?.[it.itemHrid]?.equipmentDetail?.type
                        || it.itemLocationHrid.replace("/item_locations/", "/equipment_types/");
                    if (!SIM_SUPPORTED_EQUIP_TYPES.has(eqType)) continue;
                    equipment[eqType] = { hrid: it.itemHrid, enhancementLevel: Math.max(0, Number(it.enhancementLevel || 0)) };
                }
            } else if (snap.characterEquipment) {
                for (const it of simContainerToValues(snap.characterEquipment)) {
                    if (!it?.itemHrid || !it.itemLocationHrid) continue;
                    const eqType = initClientData?.itemDetailMap?.[it.itemHrid]?.equipmentDetail?.type
                        || it.itemLocationHrid.replace("/item_locations/", "/equipment_types/");
                    if (!SIM_SUPPORTED_EQUIP_TYPES.has(eqType)) continue;
                    equipment[eqType] = { hrid: it.itemHrid, enhancementLevel: Math.max(0, Number(it.enhancementLevel || 0)) };
                }
            }

            const triggerMap = {
                ...simContainerToPlainObj(snap.abilityCombatTriggersMap || snap.abilityCombatTriggersDict),
                ...simContainerToPlainObj(snap.consumableCombatTriggersMap || snap.consumableCombatTriggersDict),
            };

            const drinkMap = simContainerToPlainObj(snap.actionTypeDrinkSlotsMap || snap.actionTypeDrinkSlotsDict || state.actionTypeDrinkSlotsMap);
            const foodMap = simContainerToPlainObj(snap.actionTypeFoodSlotsMap || snap.actionTypeFoodSlotsDict || state.actionTypeFoodSlotsMap);
            const drinkSlots = Array.isArray(drinkMap["/action_types/combat"]) ? drinkMap["/action_types/combat"] : [];
            const foodSlots = Array.isArray(foodMap["/action_types/combat"]) ? foodMap["/action_types/combat"] : [];

            for (let i = 0; i < 3; i += 1) {
                const fh = foodSlots[i]?.itemHrid;
                if (fh) food[i] = { hrid: fh, triggers: resolveSimTriggers(fh, triggerMap, initClientData) };
                const dh = drinkSlots[i]?.itemHrid;
                if (dh) drinks[i] = { hrid: dh, triggers: resolveSimTriggers(dh, triggerMap, initClientData) };
            }

            const rawAbilities = Array.isArray(snap.combatUnit?.combatAbilities) && snap.combatUnit.combatAbilities.length > 0
                ? snap.combatUnit.combatAbilities
                : charAbilityRows.filter((a) => a?.slotNumber > 0);
            const seenAb = new Set();
            const deduped = rawAbilities
                .filter((a) => a?.abilityHrid && !seenAb.has(a.abilityHrid) && seenAb.add(a.abilityHrid))
                .sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0));
            let nextIdx = 0;
            for (const ab of deduped) {
                const lv = Math.max(1, Number(ab.level || abilityLevelMap[ab.abilityHrid] || 1));
                const entry = { hrid: ab.abilityHrid, level: lv, triggers: resolveSimTriggers(ab.abilityHrid, triggerMap, initClientData) };
                if (ab.slotNumber >= 1 && ab.slotNumber <= 5) {
                    abilities[ab.slotNumber - 1] = entry;
                } else {
                    while (nextIdx < 5 && abilities[nextIdx] !== null) nextIdx += 1;
                    if (nextIdx < 5) {
                        abilities[nextIdx] = entry;
                        nextIdx += 1;
                    }
                }
            }

            characterTalismans = simContainerToValues(rawTalismanContainer)
                .map((t) => toTalismanDto(t))
                .filter(Boolean)
                .sort((a, b) => a.slotIndex - b.slotIndex);
        } else {
            const loadoutMap = snap.characterLoadoutMap || snap.characterLoadoutDict || state.characterLoadoutDict;
            const loadouts = simContainerToValues(loadoutMap);
            const loadout = loadouts.find((lo) => String(lo?.id) === String(sourceId));
            if (!loadout) return null;

            const useExact = Boolean(loadout.useExactEnhancement);
            const maxEnhMap = new Map();
            if (!useExact) {
                for (const it of charItems) {
                    if (!it?.itemHrid || !(Number(it.count || 0) > 0)) continue;
                    const e = Math.max(0, Number(it.enhancementLevel || 0));
                    const cur = maxEnhMap.get(it.itemHrid);
                    if (cur === undefined || e > cur) maxEnhMap.set(it.itemHrid, e);
                }
            }

            for (const [slotHrid, rawVal] of Object.entries(loadout.wearableMap || {})) {
                if (!rawVal) continue;
                const parts = String(rawVal).split("::");
                if (parts.length < 4) continue;
                const itemHrid = parts[2];
                if (!itemHrid || itemHrid.includes("task_badge")) continue;
                const eqType = initClientData?.itemDetailMap?.[itemHrid]?.equipmentDetail?.type
                    || slotHrid.replace("/item_locations/", "/equipment_types/");
                if (!SIM_SUPPORTED_EQUIP_TYPES.has(eqType)) continue;
                const enhRaw = parseInt(parts[3], 10);
                const fallbackEnh = Number.isFinite(enhRaw) ? enhRaw : 0;
                const enh = useExact
                    ? Math.max(0, fallbackEnh)
                    : Math.max(0, maxEnhMap.has(itemHrid) ? maxEnhMap.get(itemHrid) : fallbackEnh);
                equipment[eqType] = { hrid: itemHrid, enhancementLevel: enh };
            }

            const triggerMap = {
                ...simContainerToPlainObj(loadout.abilityCombatTriggersMap),
                ...simContainerToPlainObj(loadout.consumableCombatTriggersMap),
            };

            const lFoods = Array.isArray(loadout.foodItemHrids) ? loadout.foodItemHrids : [];
            const lDrinks = Array.isArray(loadout.drinkItemHrids) ? loadout.drinkItemHrids : [];
            for (let i = 0; i < 3; i += 1) {
                const fh = lFoods[i];
                if (fh) food[i] = { hrid: fh, triggers: resolveSimTriggers(fh, triggerMap, initClientData) };
                const dh = lDrinks[i];
                if (dh) drinks[i] = { hrid: dh, triggers: resolveSimTriggers(dh, triggerMap, initClientData) };
            }

            for (const [slotStr, abHrid] of Object.entries(loadout.abilityMap || {})) {
                const slot = parseInt(slotStr, 10);
                if (!abHrid || !(slot >= 1 && slot <= 5)) continue;
                abilities[slot - 1] = {
                    hrid: abHrid,
                    level: Math.max(1, Number(abilityLevelMap[abHrid] || 1)),
                    triggers: resolveSimTriggers(abHrid, triggerMap, initClientData),
                };
            }

            const loadoutTalismans = [];
            for (const [slotStr, talId] of Object.entries(loadout.talismanIdMap || {})) {
                const slot = parseInt(slotStr, 10);
                if (!(slot > 0) || talId == null) continue;
                const t = talismanById.get(String(talId));
                const dto = toTalismanDto(t, slot);
                if (dto) loadoutTalismans.push(dto);
            }
            characterTalismans = loadoutTalismans.sort((a, b) => a.slotIndex - b.slotIndex);
        }

        // Only pass genuine guild combat buffs in guildCombatBuffs so W() shrine parsing is clean
        const guildCombatBuffs = readFirstNonEmptyCombatBuffList("guildActionTypeBuffs", [appState, snap, state])
            .map(normalizeSimBuffEntry)
            .filter(Boolean);

        const raw = {
            ...skillLevels,
            equipment,
            characterTalismans,
            food,
            drinks,
            abilities,
            houseRooms,
            achievements,
            guildCombatBuffs,
        };
        const buffs = buildWasmCombatBuffsList(snap, appState);

        return { raw, buffs };
    }

    function destroyCombatSimWorkerPool(reason = "Worker pool terminated") {
        const err = new Error(reason);
        while (_simJobQueue.length > 0) {
            const queued = _simJobQueue.shift();
            try { queued.reject(err); } catch (_err) {}
        }
        for (let i = 0; i < _simWorkerPool.length; i += 1) {
            const entry = _simWorkerPool[i];
            try { entry.worker.terminate(); } catch (_err) {}
            if (entry.pendingReject) {
                try { entry.pendingReject(err); } catch (_err) {}
            }
        }
        _simWorkerPool = [];
    }

    async function ensureCombatSimWorkerPool() {
        if (typeof state.createSharedWasmCombatWorker !== "function") {
            throw new Error("内置 WASM 战斗模拟引擎尚未初始化，请稍候或刷新页面重试");
        }
        if (_simWorkerPool.length > 0) {
            return _simWorkerPool;
        }
        const poolSize = computeOptimalSimWorkerCount(12);
        const workers = await Promise.all(
            Array.from({ length: poolSize }, () => state.createSharedWasmCombatWorker())
        );
        for (const worker of workers) {
            _simWorkerPool.push({ worker, busy: false, pendingReject: null });
        }
        return _simWorkerPool;
    }

    function dispatchNextSimJob() {
        while (_simJobQueue.length > 0) {
            if (combatSimRunState.cancelled) {
                const err = new Error("Cancelled");
                while (_simJobQueue.length > 0) {
                    const q = _simJobQueue.shift();
                    try { q.reject(err); } catch (_err) {}
                }
                return;
            }
            const entry = _simWorkerPool.find((w) => !w.busy);
            if (!entry) return;
            const job = _simJobQueue.shift();
            entry.busy = true;
            _simWorkerReqId += 1;
            const reqId = _simWorkerReqId;

            const cleanup = () => {
                entry.worker.removeEventListener("message", onMsg);
                entry.worker.removeEventListener("error", onErr);
                entry.pendingReject = null;
                entry.busy = false;
            };
            const onMsg = (ev) => {
                const d = ev?.data;
                if (!d || d.requestId !== reqId) return;
                cleanup();
                dispatchNextSimJob();
                if (d.type === "zone_error") job.reject(new Error(d.error || "Sim failed"));
                else job.resolve(d);
            };
            const onErr = (err) => {
                cleanup();
                dispatchNextSimJob();
                job.reject(new Error(err?.message || "Worker error"));
            };
            entry.pendingReject = (reasonErr) => {
                cleanup();
                job.reject(reasonErr);
            };
            entry.worker.addEventListener("message", onMsg);
            entry.worker.addEventListener("error", onErr);

            const nowMs = Date.now();
            const simPeople = Array.isArray(job.payload.people) && job.payload.people.length > 0
                ? job.payload.people
                : [job.payload.playerDto];
            const hasActiveSeals = simPeople.some((p) =>
                Array.isArray(p?.buffs) && p.buffs.some((b) => b.key === "seal" && b.end > nowMs)
            );
            const hours = Math.max(1, Math.round((Number(job.payload.simulationSeconds) || 86400) / 3600));
            entry.worker.postMessage({
                ictimePlusZone: true,
                requestId: reqId,
                selfIndex: Number.isInteger(job.payload.selfIndex) ? job.payload.selfIndex : 0,
                simPayload: {
                    people: simPeople,
                    zone: {
                        hrid: job.payload.zoneHrid,
                        difficultyTier: Math.max(0, Math.floor(Number(job.payload.difficultyTier) || 0)),
                    },
                    now: nowMs,
                    only: hasActiveSeals ? "on" : "off",
                    hours,
                },
            });
        }
    }

    function runSimJobInPool(jobPayload) {
        return new Promise((resolve, reject) => {
            if (combatSimRunState.cancelled) {
                reject(new Error("Cancelled"));
                return;
            }
            _simJobQueue.push({ payload: jobPayload, resolve, reject });
            dispatchNextSimJob();
        });
    }

    function pickBestLoadoutResult(results, optMode = "ironcow_time", maxDeathsPerHour = 0) {
        const safeMaxDeaths = Math.max(0, Number(maxDeathsPerHour || 0));
        const scored = results.map((r) => {
            if (r.error || !(r.encountersPerHour > 0)) {
                return { ...r, valid: false, safe: false, ironCowScore: Infinity, effectiveHourSec: 3600 };
            }
            const safe = r.deathsPerHour <= safeMaxDeaths + 1e-9;
            const consInfo = computeCombatConsumablesSecondsPerHour(r.actualConsumables || []);
            const effectiveHourSec = 3600 + consInfo.totalSeconds;
            const dropScale = (1 + Math.max(0, Number(r.dropQtyPct || 0)) / 100)
                * (1 + Math.max(0, Number(r.dropRatePct || 0)) / 100);
            const ironCowScore = effectiveHourSec / (r.encountersPerHour * Math.max(0.01, dropScale));
            return {
                ...r,
                valid: true,
                safe,
                consumablesSecondsPerHour: consInfo.totalSeconds,
                effectiveHourSec,
                ironCowScore,
            };
        });

        const safeList = scored.filter((r) => r.valid && r.safe);
        const sorter = (a, b) => {
            if (optMode === "eph") {
                if (b.encountersPerHour !== a.encountersPerHour) return b.encountersPerHour - a.encountersPerHour;
                return a.ironCowScore - b.ironCowScore;
            }
            if (a.ironCowScore !== b.ironCowScore) return a.ironCowScore - b.ironCowScore;
            return b.encountersPerHour - a.encountersPerHour;
        };

        if (safeList.length === 0) {
            const validList = scored.filter((r) => r.valid).sort((a, b) => {
                if (a.deathsPerHour !== b.deathsPerHour) return a.deathsPerHour - b.deathsPerHour;
                return a.ironCowScore - b.ironCowScore;
            });
            return {
                winner: null,
                allUnsafe: true,
                lowestDeath: validList[0] || null,
                ranked: validList.length > 0 ? validList : scored,
            };
        }

        safeList.sort(sorter);
        return {
            winner: safeList[0],
            allUnsafe: false,
            lowestDeath: null,
            ranked: scored.sort((a, b) => {
                if (a.safe !== b.safe) return a.safe ? -1 : 1;
                return sorter(a, b);
            }),
        };
    }

    function applySimTierWinnerToZone(zoneHrid, maxPartySize, tier, pickResult, simHours, optMode) {
        const entry = ensureCombatZoneEntry(zoneHrid, maxPartySize);
        if (!entry.parties["1"] || typeof entry.parties["1"] !== "object") {
            entry.parties["1"] = { tiers: {}, activeTier: 0 };
        }
        if (!entry.parties["1"].tiers || typeof entry.parties["1"].tiers !== "object") {
            entry.parties["1"].tiers = {};
        }

        const compactSummary = (pickResult.ranked || []).map((r) => ({
            sourceId: r.sourceId,
            sourceName: r.sourceName,
            eph: Math.round((r.encountersPerHour || 0) * 10) / 10,
            deathsPerHour: Math.round((r.deathsPerHour || 0) * 1000) / 1000,
            effectiveHourSec: Math.round(r.effectiveHourSec || 3600),
            ironCowScore: Number.isFinite(r.ironCowScore) ? r.ironCowScore : null,
            safe: Boolean(r.safe),
            error: r.error || "",
        }));

        if (pickResult.winner) {
            const w = pickResult.winner;
            entry.parties["1"].tiers[String(tier)] = {
                eph: Math.round(w.encountersPerHour * 10) / 10,
                consumables: normalizeConsumableList(w.actualConsumables || []),
                simMeta: {
                    allUnsafe: false,
                    loadoutId: w.sourceId,
                    loadoutName: w.sourceName,
                    deathsPerHour: Math.round(w.deathsPerHour * 1000) / 1000,
                    simHours,
                    optMode,
                    dropRatePct: Math.round(w.dropRatePct * 100) / 100,
                    dropQtyPct: Math.round(w.dropQtyPct * 100) / 100,
                    rareFindPct: Math.round(w.rareFindPct * 100) / 100,
                    effectiveHourSec: Math.round(w.effectiveHourSec || 3600),
                    ironCowScore: Number.isFinite(w.ironCowScore) ? w.ironCowScore : null,
                    comparedCount: compactSummary.length,
                    summary: compactSummary,
                },
            };
            return "updated";
        }

        const ld = pickResult.lowestDeath;
        entry.parties["1"].tiers[String(tier)] = {
            eph: 0,
            consumables: null,
            simMeta: {
                allUnsafe: true,
                lowestDeathLoadout: ld ? ld.sourceName : "",
                lowestDeathsPerHour: ld ? Math.round(ld.deathsPerHour * 1000) / 1000 : null,
                simHours,
                optMode,
                comparedCount: compactSummary.length,
                summary: compactSummary,
            },
        };
        return "unsafe";
    }

    function cancelCombatSim() {
        if (!combatSimRunState.running) return;
        combatSimRunState.cancelled = true;
        destroyCombatSimWorkerPool("Simulation cancelled by user");
    }

    function shouldPruneHigherTiers(simRes, maxDeathsPerHour) {
        if (!simRes || simRes.error) return false;
        if (!(Number(simRes.encounters || 0) > 0)) return true;
        const limit = Math.max(0, Number(maxDeathsPerHour || 0));
        const effDeaths = Math.max(
            Number(simRes.deathsPerHour || 0),
            Number(simRes.teamMaxDeathsPerHour || 0)
        );
        if (limit <= 0) {
            return effDeaths > 1e-9;
        }
        return effDeaths >= limit - 1e-9;
    }

    async function runCombatSimForZones({
        zoneSpecs,
        sourceIds,
        simHours = 24,
        optMode = "ironcow_time",
        maxDeathsPerHour = 0,
        onProgress = null,
    }) {
        if (combatSimRunState.running) {
            throw new Error("已有战斗模拟正在运行中");
        }
        const icd = state.cachedInitClientData;
        if (!icd) {
            throw new Error("等待游戏静态数据加载");
        }

        if (typeof hydrateFromReactState === "function") {
            hydrateFromReactState({ refreshTooltips: false });
        }
        const { snap, appState } = getLiveCombatSimCharacterSnapshot();
        const allSources = getAvailableCombatSimSources();
        const sourceMap = new Map(allSources.map((s) => [s.id, s]));

        const preparedSources = [];
        for (const sid of (sourceIds && sourceIds.length ? sourceIds : ["__equipped__"])) {
            const meta = sourceMap.get(String(sid));
            if (!meta) continue;
            const dto = buildSimPlayerDto(meta.id, snap, appState, icd);
            if (dto) preparedSources.push({ id: meta.id, name: meta.name, dto });
        }
        if (preparedSources.length === 0) {
            throw new Error("未能读取到所选配装的玩家战斗数据（请确认角色已进入游戏）");
        }

        await ensureCombatSimWorkerPool();

        const resolvedSpecs = zoneSpecs.map((zSpec) => {
            const maxTier = Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.max(0, Number(zSpec.maxTier ?? zSpec.tier ?? 0)));
            const tiers = (Array.isArray(zSpec.tiers) && zSpec.tiers.length > 0
                ? zSpec.tiers.map((x) => Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.max(0, Math.floor(Number(x)))))
                : Array.from({ length: maxTier + 1 }, (_, i) => i)
            ).sort((a, b) => a - b);
            return {
                ...zSpec,
                maxPartySize: Math.max(1, Number(zSpec.maxPartySize || 3)),
                tiers,
            };
        });

        const totalJobs = resolvedSpecs.reduce((acc, z) => acc + z.tiers.length, 0) * preparedSources.length;
        combatSimRunState.running = true;
        combatSimRunState.cancelled = false;
        combatSimRunState.done = 0;
        combatSimRunState.total = totalJobs;
        combatSimRunState.currentLabel = "准备中...";
        if (typeof onProgress === "function") onProgress();

        const simSeconds = Math.max(3600, Math.round(Number(simHours || 24) * 3600));
        let lastProgressTs = 0;
        const notifyProgress = (force = false) => {
            if (typeof onProgress !== "function") return;
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (!force && now - lastProgressTs < 80) return;
            lastProgressTs = now;
            onProgress();
        };
        const resultsByZoneTier = new Map();
        for (const zSpec of resolvedSpecs) {
            for (const t of zSpec.tiers) {
                resultsByZoneTier.set(`${zSpec.zoneHrid}::${t}`, []);
            }
        }

        let prunedJobs = 0;
        try {
            const chains = [];
            for (const zSpec of resolvedSpecs) {
                for (const srcObj of preparedSources) {
                    const runChain = async () => {
                        for (let idx = 0; idx < zSpec.tiers.length; idx += 1) {
                            if (combatSimRunState.cancelled) break;
                            const tier = zSpec.tiers[idx];
                            const jobLabel = `${zSpec.zoneName} T${tier} · ${srcObj.name}`;
                            let simRes = null;
                            try {
                                const res = await runSimJobInPool({
                                    zoneHrid: zSpec.zoneHrid,
                                    difficultyTier: tier,
                                    simulationSeconds: simSeconds,
                                    playerDto: srcObj.dto,
                                });
                                simRes = {
                                    ...res,
                                    sourceId: srcObj.id,
                                    sourceName: srcObj.name,
                                };
                                resultsByZoneTier.get(`${zSpec.zoneHrid}::${tier}`).push(simRes);
                            } catch (err) {
                                if (!combatSimRunState.cancelled) {
                                    resultsByZoneTier.get(`${zSpec.zoneHrid}::${tier}`).push({
                                        sourceId: srcObj.id,
                                        sourceName: srcObj.name,
                                        error: err?.message || String(err),
                                        encountersPerHour: 0,
                                        deathsPerHour: Infinity,
                                    });
                                }
                            } finally {
                                combatSimRunState.done += 1;
                                combatSimRunState.currentLabel = jobLabel;
                                notifyProgress(combatSimRunState.done >= totalJobs);
                            }

                            if (!combatSimRunState.cancelled && shouldPruneHigherTiers(simRes, maxDeathsPerHour)) {
                                const dStr = Math.round(Number(simRes.deathsPerHour || 0) * 100) / 100;
                                const pruneReason = !(Number(simRes.encounters || 0) > 0)
                                    ? `T${tier} 无法通关，剪枝跳过高层`
                                    : `T${tier} 死亡 ${dStr}/h 达上限，剪枝跳过高层`;
                                for (let rem = idx + 1; rem < zSpec.tiers.length; rem += 1) {
                                    const remTier = zSpec.tiers[rem];
                                    resultsByZoneTier.get(`${zSpec.zoneHrid}::${remTier}`).push({
                                        sourceId: srcObj.id,
                                        sourceName: srcObj.name,
                                        error: pruneReason,
                                        encountersPerHour: 0,
                                        deathsPerHour: Infinity,
                                    });
                                    prunedJobs += 1;
                                    combatSimRunState.done += 1;
                                    combatSimRunState.currentLabel = `${zSpec.zoneName} T${remTier} · ${srcObj.name} (剪枝跳过)`;
                                    notifyProgress(combatSimRunState.done >= totalJobs);
                                }
                                break;
                            }
                        }
                    };
                    chains.push(runChain());
                }
            }
            await Promise.all(chains);
            notifyProgress(true);

            if (combatSimRunState.cancelled) {
                combatSimRunState.lastSummaryText = `已手动中止（完成 ${combatSimRunState.done}/${totalJobs}）`;
                return { updatedZones: 0, updatedTiers: 0, unsafeTiers: 0, prunedJobs, cancelled: true };
            }

            let updatedZones = 0;
            let updatedTiers = 0;
            let unsafeTiers = 0;
            for (const zSpec of resolvedSpecs) {
                let bestSafeTier = -1;
                let bestSafeMetric = optMode === "eph" ? -Infinity : Infinity;
                let zoneHasSafe = false;

                for (const t of zSpec.tiers) {
                    const list = resultsByZoneTier.get(`${zSpec.zoneHrid}::${t}`) || [];
                    const pick = pickBestLoadoutResult(list, optMode, maxDeathsPerHour);
                    const outcome = applySimTierWinnerToZone(
                        zSpec.zoneHrid,
                        zSpec.maxPartySize,
                        t,
                        pick,
                        simHours,
                        optMode
                    );
                    if (outcome === "updated") {
                        updatedTiers += 1;
                        zoneHasSafe = true;
                        const w = pick.winner;
                        const metric = optMode === "eph" ? w.encountersPerHour : w.ironCowScore;
                        const isBetter = optMode === "eph"
                            ? (metric > bestSafeMetric)
                            : (metric < bestSafeMetric);
                        if (isBetter) {
                            bestSafeMetric = metric;
                            bestSafeTier = t;
                        }
                    } else {
                        unsafeTiers += 1;
                    }
                }

                const zEntry = combatEphState.zones[zSpec.zoneHrid];
                if (zEntry?.parties?.["1"]) {
                    zEntry.parties["1"].activeTier = bestSafeTier >= 0 ? bestSafeTier : (zSpec.tiers[0] ?? 0);
                }
                if (zoneHasSafe) updatedZones += 1;
            }

            saveCombatEphConfig();
            const pruneTxt = prunedJobs > 0 ? `，剪枝跳过 ${prunedJobs} 项高层` : "";
            combatSimRunState.lastSummaryText = `模拟完成（${preparedSources.length} 套配装 × ${resolvedSpecs.length} 图 × T0–T5）：${updatedZones} 图可用（${updatedTiers} 个安全难度档，${unsafeTiers} 个超死亡${pruneTxt}），2P/3P 未改动`;
            return { updatedZones, updatedTiers, unsafeTiers, prunedJobs, cancelled: false };
        } finally {
            combatSimRunState.running = false;
            if (typeof onProgress === "function") onProgress();
        }
    }

    async function runCurrentPartyCombatSim({
        zoneSpecs,
        simHours = 24,
        optMode = "ironcow_time",
        maxDeathsPerHour = 0,
        onProgress = null,
    }) {
        if (combatSimRunState.running) {
            throw new Error("已有战斗模拟正在运行中");
        }
        if (!state.cachedInitClientData) {
            throw new Error("等待游戏静态数据加载");
        }
        if (typeof state.collectCurrentPartyForSim !== "function") {
            throw new Error("队伍数据采集模块尚未初始化，请稍候重试");
        }
        if (typeof hydrateFromReactState === "function") {
            hydrateFromReactState({ refreshTooltips: false });
        }

        const party = await state.collectCurrentPartyForSim();
        const partySize = Number(party?.partySize || 0);
        if (partySize !== 2 && partySize !== 3) {
            throw new Error(`当前队伍人数为 ${partySize}P，仅支持 2P 或 3P 队伍模拟`);
        }

        const resolvedSpecs = (zoneSpecs || [])
            .filter((zSpec) => Math.max(1, Number(zSpec.maxPartySize || 1)) >= partySize)
            .map((zSpec) => {
                const maxTier = Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.max(0, Number(zSpec.maxTier ?? zSpec.tier ?? 0)));
                const tiers = (Array.isArray(zSpec.tiers) && zSpec.tiers.length > 0
                    ? zSpec.tiers.map((x) => Math.min(MAX_COMBAT_DIFFICULTY_TIER, Math.max(0, Math.floor(Number(x)))))
                    : Array.from({ length: maxTier + 1 }, (_, i) => i)
                ).sort((a, b) => a - b);
                return {
                    ...zSpec,
                    maxPartySize: Math.max(partySize, Number(zSpec.maxPartySize || 3)),
                    tiers,
                };
            });

        if (resolvedSpecs.length === 0) {
            throw new Error(`没有支持 ${partySize}P 组队的战斗地图可模拟`);
        }

        await ensureCombatSimWorkerPool();

        const totalJobs = resolvedSpecs.reduce((acc, z) => acc + z.tiers.length, 0);
        const memberLabel = (party.members || []).join(" / ");
        combatSimRunState.running = true;
        combatSimRunState.cancelled = false;
        combatSimRunState.done = 0;
        combatSimRunState.total = totalJobs;
        combatSimRunState.currentLabel = `${partySize}P 队伍准备中...`;
        if (typeof onProgress === "function") onProgress();

        const simSeconds = Math.max(3600, Math.round(Number(simHours || 24) * 3600));
        let lastProgressTs = 0;
        const notifyProgress = (force = false) => {
            if (typeof onProgress !== "function") return;
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (!force && now - lastProgressTs < 80) return;
            lastProgressTs = now;
            onProgress();
        };

        const resultsByZone = new Map();
        for (const zSpec of resolvedSpecs) {
            resultsByZone.set(zSpec.zoneHrid, []);
        }

        let prunedJobs = 0;
        try {
            const chains = resolvedSpecs.map((zSpec) => (async () => {
                for (let idx = 0; idx < zSpec.tiers.length; idx += 1) {
                    if (combatSimRunState.cancelled) break;
                    const tier = zSpec.tiers[idx];
                    const jobLabel = `${partySize}P · ${zSpec.zoneName} T${tier}`;
                    let simRes = null;
                    try {
                        const res = await runSimJobInPool({
                            zoneHrid: zSpec.zoneHrid,
                            difficultyTier: tier,
                            simulationSeconds: simSeconds,
                            people: party.people,
                            selfIndex: party.selfIndex,
                        });
                        const effDeaths = Math.max(
                            Number(res.deathsPerHour || 0),
                            Number(res.teamMaxDeathsPerHour || 0)
                        );
                        simRes = {
                            ...res,
                            tier,
                            deathsPerHour: effDeaths,
                            selfDeathsPerHour: Number(res.deathsPerHour || 0),
                            sourceId: `party_${partySize}p_T${tier}`,
                            sourceName: `${partySize}P T${tier}`,
                        };
                        resultsByZone.get(zSpec.zoneHrid).push(simRes);
                    } catch (err) {
                        if (!combatSimRunState.cancelled) {
                            resultsByZone.get(zSpec.zoneHrid).push({
                                tier,
                                sourceId: `party_${partySize}p_T${tier}`,
                                sourceName: `${partySize}P T${tier}`,
                                error: err?.message || String(err),
                                encountersPerHour: 0,
                                deathsPerHour: Infinity,
                            });
                        }
                    } finally {
                        combatSimRunState.done += 1;
                        combatSimRunState.currentLabel = jobLabel;
                        notifyProgress(combatSimRunState.done >= totalJobs);
                    }

                    if (!combatSimRunState.cancelled && shouldPruneHigherTiers(simRes, maxDeathsPerHour)) {
                        const dStr = Math.round(Number(simRes.deathsPerHour || 0) * 100) / 100;
                        const pruneReason = !(Number(simRes.encounters || 0) > 0)
                            ? `T${tier} 无法通关，剪枝跳过高层`
                            : `T${tier} 队伍最高死亡 ${dStr}/h 达上限，剪枝跳过高层`;
                        for (let rem = idx + 1; rem < zSpec.tiers.length; rem += 1) {
                            const remTier = zSpec.tiers[rem];
                            resultsByZone.get(zSpec.zoneHrid).push({
                                tier: remTier,
                                sourceId: `party_${partySize}p_T${remTier}`,
                                sourceName: `${partySize}P T${remTier}`,
                                error: pruneReason,
                                encountersPerHour: 0,
                                deathsPerHour: Infinity,
                            });
                            prunedJobs += 1;
                            combatSimRunState.done += 1;
                            combatSimRunState.currentLabel = `${partySize}P · ${zSpec.zoneName} T${remTier} (剪枝跳过)`;
                            notifyProgress(combatSimRunState.done >= totalJobs);
                        }
                        break;
                    }
                }
            })());
            await Promise.all(chains);
            notifyProgress(true);

            if (combatSimRunState.cancelled) {
                combatSimRunState.lastSummaryText = `${partySize}P 队伍模拟已中止（完成 ${combatSimRunState.done}/${totalJobs}）`;
                return { partySize, updatedZones: 0, unsafeZones: 0, prunedJobs, cancelled: true };
            }

            let updatedZones = 0;
            let unsafeZones = 0;
            for (const zSpec of resolvedSpecs) {
                const tierResults = resultsByZone.get(zSpec.zoneHrid) || [];
                const pick = pickBestLoadoutResult(tierResults, optMode, maxDeathsPerHour);
                if (pick.winner) {
                    const w = pick.winner;
                    const compactSummary = (pick.ranked || []).map((r) => ({
                        sourceId: r.sourceId,
                        sourceName: r.sourceName,
                        eph: Math.round((r.encountersPerHour || 0) * 10) / 10,
                        deathsPerHour: Math.round((r.deathsPerHour || 0) * 1000) / 1000,
                        effectiveHourSec: Math.round(r.effectiveHourSec || 3600),
                        ironCowScore: Number.isFinite(r.ironCowScore) ? r.ironCowScore : null,
                        safe: Boolean(r.safe),
                        error: r.error || "",
                    }));
                    applyPartySimResultToZone(
                        zSpec.zoneHrid,
                        zSpec.maxPartySize,
                        partySize,
                        w.tier,
                        {
                            ...w,
                            deathsPerHour: w.selfDeathsPerHour ?? w.deathsPerHour,
                            teamMaxDeathsPerHour: w.teamMaxDeathsPerHour ?? w.deathsPerHour,
                        },
                        {
                            source: "party_sim",
                            partyMembers: party.members,
                            loadoutName: `${partySize}P 队伍模拟`,
                            simHours,
                            optMode,
                            comparedCount: compactSummary.length,
                            summary: compactSummary,
                            save: false,
                        }
                    );
                    updatedZones += 1;
                } else {
                    unsafeZones += 1;
                }
            }

            saveCombatEphConfig();
            const pruneTxt = prunedJobs > 0 ? `，剪枝跳过 ${prunedJobs} 项高层` : "";
            combatSimRunState.lastSummaryText = `${partySize}P 队伍模拟完成（${memberLabel} · ${resolvedSpecs.length} 图）：${updatedZones} 图已写入 ${partySize}P${unsafeZones > 0 ? `，${unsafeZones} 图全阶超死亡` : ""}${pruneTxt}，1P 未改动`;
            return { partySize, updatedZones, unsafeZones, prunedJobs, cancelled: false };
        } finally {
            combatSimRunState.running = false;
            if (typeof onProgress === "function") onProgress();
        }
    }
