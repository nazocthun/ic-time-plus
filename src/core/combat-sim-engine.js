    // =========================================================================
    // [ICTime-Mod] Solo Combat Simulator Engine Integration
    // Wraps shykai/MWICombatSimulatorTest engine (with Guild & Labyrinth fixes)
    // in a lazy on-demand Web Worker pool. Supports multi-loadout comparison
    // and one-click batch simulation for all solo / 1P planet zones.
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

    const LABYRINTH_UPGRADE_KEY_MAP = {
        "/buff_uniques/labyrinth_upgrade_attack_speed": "labyrinthAttackSpeedLevel",
        "/buff_uniques/labyrinth_upgrade_cast_speed": "labyrinthCastSpeedLevel",
        "/buff_uniques/labyrinth_upgrade_combat_damage": "labyrinthCombatDamageLevel",
        "/buff_uniques/labyrinth_upgrade_critical_rate": "labyrinthCriticalRateLevel",
        "/buff_uniques/labyrinth_upgrade_experience": "labyrinthExperienceLevel",
    };

    const SIM_WS_INCREMENTAL_FIELDS = [
        "characterItems",
        "characterEquipment",
        "characterSkills",
        "actionTypeFoodSlotsMap",
        "actionTypeDrinkSlotsMap",
        "combatUnit",
        "characterAbilities",
        "abilityCombatTriggersMap",
        "consumableCombatTriggersMap",
        "characterHouseRoomMap",
        "characterAchievements",
        "characterLoadoutMap",
        "characterTalismanMap",
        "characterTalismans",
        "characterLabyrinth",
        "characterInfo",
        ...SIM_COMBAT_BUFF_DICT_KEYS,
    ];

    let _simCapturedCharData = null;
    let _simWorkerPool = [];
    let _simWorkerBlobUrl = null;
    let _simWorkerGameDataRef = null;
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
        // Reserve 2 logical threads for the browser UI/game tab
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
                    msg.includes("Talisman")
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
            "characterItemMap", "characterItems", "characterEquipment",
            "characterSkillMap", "characterSkills",
            "actionTypeFoodSlotsDict", "actionTypeFoodSlotsMap",
            "actionTypeDrinkSlotsDict", "actionTypeDrinkSlotsMap",
            "combatUnit", "characterAbilities", "characterAbilityMap",
            "abilityCombatTriggersMap", "abilityCombatTriggersDict",
            "consumableCombatTriggersMap", "consumableCombatTriggersDict",
            "characterHouseRoomDict", "characterHouseRoomMap",
            "characterAchievements", "characterAchievementMap",
            "characterLoadoutDict", "characterLoadoutMap",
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

        // Always overlay live React fields for items/skills/slots/loadouts/buffs (except fresh WS abilities)
        const wsAbilityFresh = snap._wsAbilityTimestamp && (Date.now() - snap._wsAbilityTimestamp < 10000);
        const savedWsAbilities = wsAbilityFresh ? snap.combatUnit?.combatAbilities?.slice() : null;

        if (appState && typeof appState === "object") {
            const directOverlay = [
                "characterSkillMap", "characterSkills",
                "characterItemMap", "characterItems",
                "actionTypeDrinkSlotsDict", "actionTypeDrinkSlotsMap",
                "actionTypeFoodSlotsDict", "actionTypeFoodSlotsMap",
                "characterLoadoutDict", "characterLoadoutMap",
                "characterHouseRoomDict", "characterHouseRoomMap",
                "characterAchievements", "characterLabyrinth",
                "characterInfo", "character",
                "abilityCombatTriggersMap", "abilityCombatTriggersDict",
                "consumableCombatTriggersMap", "consumableCombatTriggersDict",
                "combatUnit", "characterAbilities",
                ...SIM_COMBAT_BUFF_DICT_KEYS,
            ];
            for (const k of directOverlay) {
                if (appState[k] !== undefined) snap[k] = appState[k];
            }
        }

        // Shallow walk nearby React fiber nodes for combatUnit / characterAbilities / triggers if still missing
        if (typeof document !== "undefined" && (!snap.combatUnit || !snap.characterAbilities || !snap.abilityCombatTriggersMap || !snap.characterAchievements)) {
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
            name: isZh ? "当前穿戴装备" : "Currently Equipped",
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

    function extractLabyrinthUpgradesForSim(snap, appState, extraBuffs) {
        const existingUniques = new Set((extraBuffs || []).map((b) => b.uniqueHrid).filter(Boolean));
        const candidates = [
            snap?.characterLabyrinth,
            appState?.characterLabyrinth,
            state?.characterLabyrinth,
            snap?.characterInfo,
            appState?.characterInfo,
            appState?.character,
        ];
        const upgrades = {};
        for (const [uniqueHrid, propKey] of Object.entries(LABYRINTH_UPGRADE_KEY_MAP)) {
            if (existingUniques.has(uniqueHrid)) continue; // already in personalActionTypeBuffsDict
            let level = 0;
            for (const obj of candidates) {
                const v = Math.floor(Number(obj?.[propKey] || 0));
                if (v > 0) {
                    level = v;
                    break;
                }
            }
            if (level > 0) upgrades[uniqueHrid] = level;
        }
        return upgrades;
    }

    function resolveSimTriggers(hrid, triggerMap, initClientData) {
        const explicit = triggerMap?.[hrid];
        const raw = Array.isArray(explicit) && explicit.length > 0
            ? explicit
            : (initClientData?.abilityDetailMap?.[hrid]?.defaultCombatTriggers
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

    function buildSimPlayerDto(sourceId, snap, appState, initClientData, extraBuffs) {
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
        for (const ab of simContainerToValues(snap.characterAbilities || snap.characterAbilityMap)) {
            if (ab?.abilityHrid) abilityLevelMap[ab.abilityHrid] = Math.max(1, Number(ab.level || 1));
        }

        const charItems = simContainerToValues(snap.characterItems || snap.characterItemMap || state.characterItemMap);
        const equipment = {};
        const food = [null, null, null];
        const drinks = [null, null, null];
        const abilities = [null, null, null, null, null, null];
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
        let slottedTalismans = [];

        if (sourceId === "__equipped__") {
            if (charItems.length > 0) {
                for (const it of charItems) {
                    if (!it?.itemHrid || !it.itemLocationHrid) continue;
                    if (it.itemLocationHrid === "/item_locations/inventory" || !(Number(it.count ?? 1) > 0)) continue;
                    const eqType = it.itemLocationHrid.replace("/item_locations/", "/equipment_types/");
                    if (!SIM_SUPPORTED_EQUIP_TYPES.has(eqType)) continue;
                    equipment[eqType] = { hrid: it.itemHrid, enhancementLevel: Math.max(0, Number(it.enhancementLevel || 0)) };
                }
            } else if (snap.characterEquipment) {
                for (const it of simContainerToValues(snap.characterEquipment)) {
                    if (!it?.itemHrid || !it.itemLocationHrid) continue;
                    const eqType = it.itemLocationHrid.replace("/item_locations/", "/equipment_types/");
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

            const rawAbilities = Array.isArray(snap.combatUnit?.combatAbilities) ? snap.combatUnit.combatAbilities : [];
            const seenAb = new Set();
            const deduped = rawAbilities
                .filter((a) => a?.abilityHrid && !seenAb.has(a.abilityHrid) && seenAb.add(a.abilityHrid))
                .sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0));
            let nextSlot = 1;
            for (const ab of deduped) {
                const lv = Math.max(1, Number(ab.level || abilityLevelMap[ab.abilityHrid] || 1));
                const entry = { hrid: ab.abilityHrid, level: lv, triggers: resolveSimTriggers(ab.abilityHrid, triggerMap, initClientData) };
                if (ab.slotNumber > 0 && ab.slotNumber <= 5) {
                    abilities[ab.slotNumber] = entry;
                } else if (nextSlot <= 5) {
                    abilities[nextSlot] = entry;
                    nextSlot += 1;
                }
            }

            slottedTalismans = simContainerToValues(rawTalismanContainer)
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

            for (const [slotHrid, raw] of Object.entries(loadout.wearableMap || {})) {
                if (!raw) continue;
                const eqType = slotHrid.replace("/item_locations/", "/equipment_types/");
                if (!SIM_SUPPORTED_EQUIP_TYPES.has(eqType)) continue;
                const parts = String(raw).split("::");
                if (parts.length < 4) continue;
                const itemHrid = parts[2];
                if (!itemHrid || itemHrid.includes("task_badge")) continue;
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
                abilities[slot] = {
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
            slottedTalismans = loadoutTalismans.sort((a, b) => a.slotIndex - b.slotIndex);
        }

        const labyrinthUpgrades = extractLabyrinthUpgradesForSim(snap, appState, extraBuffs);

        return {
            hrid: "player1",
            ...skillLevels,
            equipment,
            slottedTalismans,
            food,
            drinks,
            abilities,
            houseRooms,
            labyrinthUpgrades,
            guildBuffs: {},
            achievements,
            debuffOnLevelGap: 0,
        };
    }

    function buildCombatSimGameDataPayload() {
        const icd = state.cachedInitClientData;
        if (!icd) return null;
        const payload = {};
        for (let i = 0; i < SHYKAI_SIM_GAME_DATA_KEYS.length; i += 1) {
            const key = SHYKAI_SIM_GAME_DATA_KEYS[i];
            payload[key] = icd[key] || state[key] || {};
        }
        return payload;
    }

    function buildCombatSimWorkerSource(gameData) {
        const gameDataLine = `self.__gameData = ${JSON.stringify(gameData || {})};`;
        const prelude = `"use strict";
if (typeof console !== "undefined" && console && typeof console.log === "function") {
  console.log = function () {};
}
${gameDataLine}
var __webpack_modules__ = {};
var __webpack_module_cache__ = {};
function __webpack_require__(moduleId) {
  var cached = __webpack_module_cache__[moduleId];
  if (cached !== undefined) return cached.exports;
  var module = (__webpack_module_cache__[moduleId] = { exports: {} });
  var factory = __webpack_modules__[moduleId];
  if (!factory) throw new Error("Missing webpack module: " + moduleId);
  factory(module, module.exports, __webpack_require__);
  return module.exports;
}
__webpack_require__.o = function (obj, prop) {
  return Object.prototype.hasOwnProperty.call(obj, prop);
};
__webpack_require__.d = function (exports, definition) {
  for (var key in definition) {
    if (__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
      Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
    }
  }
};
__webpack_require__.r = function (exports) {
  if (typeof Symbol !== "undefined" && Symbol.toStringTag) {
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  }
  Object.defineProperty(exports, "__esModule", { value: true });
};
var __webpack_chunk_array__ = [];
__webpack_chunk_array__.push = function (data) {
  var moreModules = data[1] || {};
  for (var moduleId in moreModules) {
    if (__webpack_require__.o(moreModules, moduleId)) {
      __webpack_modules__[moduleId] = moreModules[moduleId];
    }
  }
};
self["webpackChunkmwicombatsimulator"] = __webpack_chunk_array__;`;

        const suffix = `
(function () {
  var Player = __webpack_require__("./src/combatsimulator/player.js").default;
  var CombatUnit = __webpack_require__("./src/combatsimulator/combatUnit.js").default;
  var EventQueue = __webpack_require__("./src/combatsimulator/events/eventQueue.js").default;
  var Zone = __webpack_require__("./src/combatsimulator/zone.js").default;
  var CombatSimulator = __webpack_require__("./src/combatsimulator/combatSimulator.js").default;
  var CombatStartEvent = __webpack_require__("./src/combatsimulator/events/combatStartEvent.js").default;
  var ONE_SECOND_NS = 1e9;
  var ONE_HOUR_NS = 3600 * ONE_SECOND_NS;

  // Hot-path optimization 1: Zero-allocation getBuffBoost / getBuffBoosts on CombatUnit (~28% CPU in upstream)
  var EMPTY_BOOSTS = Object.freeze([]);
  var ZERO_BOOST = Object.freeze({ ratioBoost: 0, flatBoost: 0 });
  CombatUnit.prototype.getBuffBoosts = function (type) {
    var buffs = this.combatBuffs;
    var first = null;
    var map = null;
    for (var k in buffs) {
      var b = buffs[k];
      if (!b || b.typeHrid !== type) continue;
      if (first === null) {
        first = b;
      } else if (map === null) {
        if (first.uniqueHrid === b.uniqueHrid) {
          var s1 = Math.abs(first.ratioBoost || 0) + Math.abs(first.flatBoost || 0);
          var s2 = Math.abs(b.ratioBoost || 0) + Math.abs(b.flatBoost || 0);
          if (s2 > s1) first = b;
        } else {
          map = Object.create(null);
          map[first.uniqueHrid] = first;
          map[b.uniqueHrid] = b;
        }
      } else {
        var u = b.uniqueHrid;
        var ex = map[u];
        if (!ex || (Math.abs(b.ratioBoost || 0) + Math.abs(b.flatBoost || 0)) > (Math.abs(ex.ratioBoost || 0) + Math.abs(ex.flatBoost || 0))) {
          map[u] = b;
        }
      }
    }
    if (first === null) return EMPTY_BOOSTS;
    if (map === null) return [{ ratioBoost: first.ratioBoost, flatBoost: first.flatBoost }];
    var out = [];
    for (var uk in map) {
      var mb = map[uk];
      out.push({ ratioBoost: mb.ratioBoost, flatBoost: mb.flatBoost });
    }
    return out;
  };
  CombatUnit.prototype.getBuffBoost = function (type) {
    var buffs = this.combatBuffs;
    var first = null;
    var map = null;
    for (var k in buffs) {
      var b = buffs[k];
      if (!b || b.typeHrid !== type) continue;
      if (first === null) {
        first = b;
      } else if (map === null) {
        if (first.uniqueHrid === b.uniqueHrid) {
          var s1 = Math.abs(first.ratioBoost || 0) + Math.abs(first.flatBoost || 0);
          var s2 = Math.abs(b.ratioBoost || 0) + Math.abs(b.flatBoost || 0);
          if (s2 > s1) first = b;
        } else {
          map = Object.create(null);
          map[first.uniqueHrid] = first;
          map[b.uniqueHrid] = b;
        }
      } else {
        var u = b.uniqueHrid;
        var ex = map[u];
        if (!ex || (Math.abs(b.ratioBoost || 0) + Math.abs(b.flatBoost || 0)) > (Math.abs(ex.ratioBoost || 0) + Math.abs(ex.flatBoost || 0))) {
          map[u] = b;
        }
      }
    }
    if (first === null) return ZERO_BOOST;
    if (map === null) return { ratioBoost: first.ratioBoost, flatBoost: first.flatBoost };
    var r = 0;
    var f = 0;
    for (var uk in map) {
      var mb = map[uk];
      r += mb.ratioBoost;
      f += mb.flatBoost;
    }
    return { ratioBoost: r, flatBoost: f };
  };

  // Hot-path optimization 2: Native binary min-heap on EventQueue (eliminates heap-js __spreadArray/__read ~17% CPU)
  function heapSiftUp(arr, i) {
    var item = arr[i];
    var t = item.time;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (arr[p].time <= t) break;
      arr[i] = arr[p];
      i = p;
    }
    arr[i] = item;
  }
  function heapSiftDown(arr, i, n) {
    var item = arr[i];
    var t = item.time;
    var half = n >> 1;
    while (i < half) {
      var l = (i << 1) + 1;
      var r = l + 1;
      var best = (r < n && arr[r].time < arr[l].time) ? r : l;
      if (t <= arr[best].time) break;
      arr[i] = arr[best];
      i = best;
    }
    arr[i] = item;
  }
  EventQueue.prototype.clear = function () {
    this._h = [];
  };
  EventQueue.prototype.addEvent = function (event) {
    var h = this._h || (this._h = []);
    h.push(event);
    heapSiftUp(h, h.length - 1);
  };
  EventQueue.prototype.getNextEvent = function () {
    var h = this._h;
    if (!h || h.length === 0) return undefined;
    var top = h[0];
    var last = h.pop();
    if (h.length > 0) {
      h[0] = last;
      heapSiftDown(h, 0, h.length);
    }
    return top;
  };
  EventQueue.prototype.containsEventOfType = function (type) {
    var h = this._h;
    if (!h) return false;
    for (var i = 0; i < h.length; i += 1) {
      if (h[i].type === type) return true;
    }
    return false;
  };
  EventQueue.prototype.containsEventOfTypeAndHrid = function (type, hrid) {
    var h = this._h;
    if (!h) return false;
    for (var i = 0; i < h.length; i += 1) {
      if (h[i].type === type && h[i].hrid === hrid) return true;
    }
    return false;
  };
  EventQueue.prototype.clearMatching = function (fn) {
    var h = this._h;
    if (!h || h.length === 0) return false;
    var write = 0;
    var cleared = false;
    for (var i = 0; i < h.length; i += 1) {
      if (fn(h[i])) {
        cleared = true;
      } else {
        h[write++] = h[i];
      }
    }
    if (!cleared) return false;
    h.length = write;
    for (var j = (write >> 1) - 1; j >= 0; j -= 1) {
      heapSiftDown(h, j, write);
    }
    return true;
  };
  EventQueue.prototype.getMatching = function (fn) {
    var h = this._h;
    if (!h) return null;
    for (var i = 0; i < h.length; i += 1) {
      if (fn(h[i])) return h[i];
    }
    return null;
  };

  function cloneVal(v) {
    if (v === null || v === undefined) return v;
    if (typeof structuredClone === "function") return structuredClone(v);
    return JSON.parse(JSON.stringify(v));
  }

  function runFastSimulate(simulator, simTimeLimitNs, maxDeathsPerHour) {
    simulator.reset();
    simulator.eventQueue.addEvent(new CombatStartEvent(0));

    var checkEarlyDeath = typeof maxDeathsPerHour === "number" && Number.isFinite(maxDeathsPerHour) && maxDeathsPerHour >= 0;
    var simHoursTotal = simTimeLimitNs / ONE_HOUR_NS;
    var guaranteedUnsafeDeaths = checkEarlyDeath
      ? (maxDeathsPerHour <= 0 ? 1 : Math.floor(maxDeathsPerHour * simHoursTotal) + 1)
      : Infinity;
    var fastDeathThreshold = Math.max(guaranteedUnsafeDeaths, 5);
    var abortedEarly = false;
    var ticks = 0;

    while (simulator.simulationTime < simTimeLimitNs) {
      var nextEvent = simulator.eventQueue.getNextEvent();
      if (!nextEvent) break;
      simulator.processEvent(nextEvent);
      if (checkEarlyDeath && ((++ticks & 255) === 0)) {
        var pDeaths = Number((simulator.simResult.deaths && simulator.simResult.deaths["player1"]) || 0);
        if (pDeaths >= guaranteedUnsafeDeaths && (simulator.simulationTime >= ONE_HOUR_NS || pDeaths >= fastDeathThreshold)) {
          abortedEarly = true;
          break;
        }
      }
    }

    simulator.simResult.isDungeon = Boolean(simulator.zone && simulator.zone.isDungeon);
    simulator.simResult.simulatedTime = simulator.simulationTime;
    for (var i = 0; i < simulator.players.length; i += 1) {
      simulator.simResult.setDropRateMultipliers(simulator.players[i]);
      simulator.simResult.setManaUsed(simulator.players[i]);
    }
    return { simResult: simulator.simResult, abortedEarly: abortedEarly };
  }

  async function runZoneJob(job) {
    var simSeconds = Math.max(60, Number(job.simulationSeconds) || 86400);
    var tier = Math.max(0, Math.floor(Number(job.difficultyTier) || 0));
    var zone = new Zone(job.zoneHrid, tier);
    if (zone.monsterSpawnInfo && Array.isArray(zone.monsterSpawnInfo.bossSpawns) && zone.monsterSpawnInfo.bossSpawns.length === 0) {
      zone.monsterSpawnInfo.bossSpawns = null;
    }
    var player = Player.createFromDTO(cloneVal(job.playerDto));
    player.extraBuffs = Array.isArray(job.playerExtraBuffs) ? cloneVal(job.playerExtraBuffs) : [];
    player.zoneBuffs = Array.isArray(zone.buffs) ? zone.buffs : [];

    var simulator = new CombatSimulator([player], zone, null, { enableHpMpVisualization: false });
    var maxDeathsArg = typeof job.earlyAbortMaxDeathsPerHour === "number" ? job.earlyAbortMaxDeathsPerHour : null;
    var runOut = runFastSimulate(simulator, Math.floor(simSeconds * ONE_SECOND_NS), maxDeathsArg);
    var simResult = runOut.simResult;
    var abortedEarly = runOut.abortedEarly;

    var encounters = Math.max(0, Number(simResult && simResult.encounters) || 0);
    var lastFinishNs = Number(simResult && simResult.lastEncounterFinishTime) || 0;
    var simTimeNs = Number(simResult && simResult.simulatedTime) || (simSeconds * ONE_SECOND_NS);
    var completedNs = lastFinishNs > 0 ? lastFinishNs : simTimeNs;
    var completedHours = completedNs > 0 ? completedNs / ONE_HOUR_NS : 0;
    var deathDenomHours = abortedEarly
      ? Math.max(completedHours, simTimeNs / ONE_HOUR_NS)
      : completedHours;

    var deaths = (simResult && simResult.deaths) || {};
    var playerDeaths = Math.max(0, Number(deaths["player1"]) || 0);
    var rawConsUsed = (simResult && simResult.consumablesUsed && simResult.consumablesUsed["player1"]) || {};
    var consumablesPerHour = [];
    for (var chrid in rawConsUsed) {
      if (!Object.prototype.hasOwnProperty.call(rawConsUsed, chrid)) continue;
      var cnt = Number(rawConsUsed[chrid] || 0);
      if (cnt > 0 && completedHours > 0) {
        consumablesPerHour.push({
          itemHrid: chrid,
          perHour: Math.round((cnt / completedHours) * 100) / 100,
        });
      }
    }

    var drm = Number(simResult && simResult.dropRateMultiplier && simResult.dropRateMultiplier["player1"]);
    var rfm = Number(simResult && simResult.rareFindMultiplier && simResult.rareFindMultiplier["player1"]);
    var cdq = Number(simResult && simResult.combatDropQuantity && simResult.combatDropQuantity["player1"]);
    if (!Number.isFinite(drm)) drm = 1;
    if (!Number.isFinite(rfm)) rfm = 1;
    if (!Number.isFinite(cdq)) cdq = 0;

    // If a drink buff (e.g. Lucky Coffee) was consumed during combat but expired right before simulation ended,
    // supplement its uptime-weighted drop boost so it isn't dropped at simulation end.
    var drinkConc = Math.max(0, Number(player.combatDetails && player.combatDetails.combatStats && player.combatDetails.combatStats.drinkConcentration) || 0);
    var pDrinks = Array.isArray(player.drinks) ? player.drinks : [];
    for (var di = 0; di < pDrinks.length; di += 1) {
      var pDrink = pDrinks[di];
      var dUsed = pDrink && pDrink.hrid ? Number(rawConsUsed[pDrink.hrid] || 0) : 0;
      if (!(dUsed > 0) || !Array.isArray(pDrink.buffs)) continue;
      for (var bi = 0; bi < pDrink.buffs.length; bi += 1) {
        var db = pDrink.buffs[bi];
        if (!db || !db.typeHrid) continue;
        if (player.combatBuffs && db.uniqueHrid && player.combatBuffs[db.uniqueHrid]) continue;
        var baseDurSec = Number(db.duration || pDrink.cooldownDuration || 300e9) / 1e9;
        var effDurSec = Math.max(10, baseDurSec / (1 + drinkConc));
        var uptime = completedHours > 0 ? Math.min(1, (dUsed * effDurSec) / (completedHours * 3600)) : 0;
        var effFlat = (Number(db.flatBoost || 0) || 0) * (1 + drinkConc) * uptime;
        var effRatio = (Number(db.ratioBoost || 0) || 0) * (1 + drinkConc) * uptime;
        if (db.typeHrid === "/buff_types/combat_drop_rate") {
          drm += drm * effRatio + effFlat;
        } else if (db.typeHrid === "/buff_types/rare_find") {
          rfm += rfm * effRatio + effFlat;
        } else if (db.typeHrid === "/buff_types/combat_drop_quantity") {
          cdq += (1 + cdq) * effRatio + effFlat;
        }
      }
    }

    return {
      encounters: encounters,
      encountersPerHour: completedHours > 0 ? encounters / completedHours : 0,
      deathsPerHour: deathDenomHours > 0 ? playerDeaths / deathDenomHours : 0,
      simulatedHours: completedHours,
      abortedEarly: abortedEarly,
      actualConsumables: consumablesPerHour,
      dropRatePct: Number.isFinite(drm) ? Math.max(0, (drm - 1) * 100) : 0,
      rareFindPct: Number.isFinite(rfm) ? Math.max(0, (rfm - 1) * 100) : 0,
      dropQtyPct: Number.isFinite(cdq) ? Math.max(0, cdq * 100) : 0,
    };
  }

  self.onmessage = async function (event) {
    var data = event && event.data ? event.data : {};
    if (data.type !== "simulate_zone") return;
    try {
      var res = await runZoneJob(data);
      res.type = "zone_result";
      res.requestId = data.requestId;
      self.postMessage(res);
    } catch (err) {
      self.postMessage({
        type: "zone_error",
        requestId: data.requestId,
        error: err && err.message ? err.message : String(err),
      });
    }
  };
})();`;

        return [prelude, SHYKAI_SIM_VENDOR_CHUNK, SHYKAI_SIM_WORKER_CHUNK, suffix].join("\n\n");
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
        if (_simWorkerBlobUrl) {
            try { URL.revokeObjectURL(_simWorkerBlobUrl); } catch (_err) {}
            _simWorkerBlobUrl = null;
        }
        _simWorkerPool = [];
        _simWorkerGameDataRef = null;
    }

    function ensureCombatSimWorkerPool() {
        const gameData = buildCombatSimGameDataPayload();
        if (!gameData) {
            throw new Error(isZh ? "缺少 initClientData 游戏数据，无法启动战斗模拟器" : "Missing initClientData");
        }
        if (_simWorkerPool.length > 0 && _simWorkerGameDataRef === state.cachedInitClientData) {
            return _simWorkerPool;
        }
        destroyCombatSimWorkerPool("Refreshing game data");

        const workerSource = buildCombatSimWorkerSource(gameData);
        const blob = new Blob([workerSource], { type: "text/javascript" });
        const blobUrl = URL.createObjectURL(blob);
        _simWorkerBlobUrl = blobUrl;
        const poolSize = computeOptimalSimWorkerCount(12);

        for (let i = 0; i < poolSize; i += 1) {
            const worker = new Worker(blobUrl);
            _simWorkerPool.push({ worker, busy: false, pendingReject: null });
        }
        _simWorkerGameDataRef = state.cachedInitClientData;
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
            entry.worker.postMessage({ ...job.payload, type: "simulate_zone", requestId: reqId });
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
        if (limit <= 0) {
            return Number(simRes.deathsPerHour || 0) > 1e-9;
        }
        return Number(simRes.deathsPerHour || 0) >= limit - 1e-9;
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
            throw new Error(isZh ? "已有战斗模拟正在运行中" : "Simulation already running");
        }
        const icd = state.cachedInitClientData;
        if (!icd) {
            throw new Error(isZh ? "等待游戏静态数据加载" : "Game data not ready");
        }

        if (typeof hydrateFromReactState === "function") {
            hydrateFromReactState({ refreshTooltips: false });
        }
        const { snap, appState } = getLiveCombatSimCharacterSnapshot();
        const extraBuffs = getCombatSimExtraBuffs(snap, appState);
        const allSources = getAvailableCombatSimSources();
        const sourceMap = new Map(allSources.map((s) => [s.id, s]));

        const preparedSources = [];
        for (const sid of (sourceIds && sourceIds.length ? sourceIds : ["__equipped__"])) {
            const meta = sourceMap.get(String(sid));
            if (!meta) continue;
            const dto = buildSimPlayerDto(meta.id, snap, appState, icd, extraBuffs);
            if (dto) preparedSources.push({ id: meta.id, name: meta.name, dto });
        }
        if (preparedSources.length === 0) {
            throw new Error(isZh ? "未能读取到所选配装的玩家战斗数据（请确认角色已进入游戏）" : "No valid player loadouts found");
        }

        ensureCombatSimWorkerPool();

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
        combatSimRunState.currentLabel = isZh ? "准备中..." : "Preparing...";
        if (typeof onProgress === "function") onProgress();

        const simSeconds = Math.max(3600, Math.round(Number(simHours || 24) * 3600));
        const safeMaxDeathsLimit = Math.max(0, Number(maxDeathsPerHour || 0));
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
                                    earlyAbortMaxDeathsPerHour: safeMaxDeathsLimit,
                                    playerDto: srcObj.dto,
                                    playerExtraBuffs: extraBuffs,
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
                                    ? (isZh ? `T${tier} 无法通关，剪枝跳过高层` : `Skipped (0 clears at T${tier})`)
                                    : (isZh ? `T${tier} 死亡 ${dStr}/h 达上限，剪枝跳过高层` : `Skipped (T${tier} deaths ${dStr}/h reached limit)`);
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
                combatSimRunState.lastSummaryText = isZh
                    ? `已手动中止（完成 ${combatSimRunState.done}/${totalJobs}）`
                    : `Cancelled (${combatSimRunState.done}/${totalJobs})`;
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
            const pruneTxtZh = prunedJobs > 0 ? `，剪枝跳过 ${prunedJobs} 项高层` : "";
            const pruneTxtEn = prunedJobs > 0 ? `, pruned ${prunedJobs} higher tiers` : "";
            combatSimRunState.lastSummaryText = isZh
                ? `模拟完成（${preparedSources.length} 套配装 × ${resolvedSpecs.length} 图 × T0–T5）：${updatedZones} 图可用（${updatedTiers} 个安全难度档，${unsafeTiers} 个超死亡${pruneTxtZh}），2P/3P 未改动`
                : `Done (${preparedSources.length} loadouts × ${resolvedSpecs.length} zones × T0–T5): ${updatedZones} zones active (${updatedTiers} safe tiers, ${unsafeTiers} unsafe${pruneTxtEn}), 2P/3P preserved`;
            return { updatedZones, updatedTiers, unsafeTiers, prunedJobs, cancelled: false };
        } finally {
            combatSimRunState.running = false;
            if (typeof onProgress === "function") onProgress();
        }
    }
