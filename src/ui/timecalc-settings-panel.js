    // =========================================================================
    // [ICTime-Mod] Unified Top Bar, Flat Dungeon & Refinement Chests Setup,
    // and Settings Panel (matching Combat EPH dark-slate card UX)
    // =========================================================================

    const dungeonPanelUiState = {
        expandedConsumableItemHrid: "", // chest itemHrid currently editing consumables inline
    };

    const settingsIoUiState = {
        exportIncludeDungeon: true,
        exportIncludeCombatEph: true,
    };

    function exportIctimePlusDataToJson({ includeDungeon = true, includeCombatEph = true } = {}) {
        const payload = {
            version: 1,
            type: "ICTimePlus_ConfigExport",
            exportedAt: new Date().toISOString(),
        };
        if (includeDungeon) {
            const chestSet = getFlatDungeonChestHridSet();
            const serialized = typeof serializeTimeCalculatorEntriesForJson === "function"
                ? serializeTimeCalculatorEntriesForJson()
                : { entries: [] };
            const rawEntries = Array.isArray(serialized) ? serialized : (serialized?.entries || []);
            payload.dungeonEntries = rawEntries.filter((e) => chestSet.has(e?.itemHrid));
        }
        if (includeCombatEph && typeof serializeCombatEphConfigForJson === "function") {
            payload.combatEph = serializeCombatEphConfigForJson();
        }
        return JSON.stringify(payload, null, 2);
    }

    function importIctimePlusDataFromJson(rawJson) {
        let parsed = null;
        try {
            parsed = JSON.parse(String(rawJson || ""));
        } catch (_err) {
            return {
                ok: false,
                dungeonCount: 0,
                combatZoneCount: 0,
                message: isZh ? "JSON 解析失败，请检查格式是否正确。" : "Failed to parse JSON.",
            };
        }

        let importedDungeon = false;
        let importedCombat = false;
        let dungeonCount = 0;
        let combatZoneCount = 0;

        // 1. Unified ICTimePlus bundle (may contain dungeonEntries and/or combatEph)
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
            (Object.prototype.hasOwnProperty.call(parsed, "dungeonEntries") || Object.prototype.hasOwnProperty.call(parsed, "combatEph"))) {
            if (Array.isArray(parsed.dungeonEntries) && typeof importTimeCalculatorEntriesFromJson === "function") {
                const res = importTimeCalculatorEntriesFromJson(JSON.stringify(parsed.dungeonEntries));
                if (res?.ok) {
                    importedDungeon = true;
                    dungeonCount = Number(res.count || 0);
                }
            }
            if (parsed.combatEph && typeof parsed.combatEph === "object" && typeof importCombatEphConfigFromObject === "function") {
                const res = importCombatEphConfigFromObject(parsed.combatEph);
                if (res?.ok) {
                    importedCombat = true;
                    combatZoneCount = Number(res.zoneCount || 0);
                }
            }
        } else if (Array.isArray(parsed) || (parsed && typeof parsed === "object" && Array.isArray(parsed.entries))) {
            // 2. Legacy ICTime dungeon-only JSON
            if (typeof importTimeCalculatorEntriesFromJson === "function") {
                const res = importTimeCalculatorEntriesFromJson(rawJson);
                if (!res?.ok) {
                    return { ok: false, dungeonCount: 0, combatZoneCount: 0, message: res?.message || (isZh ? "地牢配置导入失败" : "Dungeon import failed") };
                }
                importedDungeon = true;
                dungeonCount = Number(res.count || 0);
            }
        } else if (parsed && typeof parsed === "object" && parsed.zones && typeof parsed.zones === "object") {
            // 3. Standalone Combat EPH JSON
            if (typeof importCombatEphConfigFromObject === "function") {
                const res = importCombatEphConfigFromObject(parsed);
                if (!res?.ok) {
                    return { ok: false, dungeonCount: 0, combatZoneCount: 0, message: res?.message || (isZh ? "战斗 EPH 导入失败" : "Combat EPH import failed") };
                }
                importedCombat = true;
                combatZoneCount = Number(res.zoneCount || 0);
            }
        }

        if (!importedDungeon && !importedCombat) {
            return {
                ok: false,
                dungeonCount: 0,
                combatZoneCount: 0,
                message: isZh ? "未识别到有效的地牢配置或战斗 EPH 数据。" : "No valid Dungeon or Combat EPH data found.",
            };
        }

        if (typeof clearCaches === "function") clearCaches();
        if (typeof rerenderTimeCalculatorPanel === "function") rerenderTimeCalculatorPanel();
        if (typeof refreshOpenTooltips === "function") refreshOpenTooltips();
        if (typeof renderAlchemyTransmuteInference === "function") renderAlchemyTransmuteInference();
        if (typeof renderEnhancingRecommendation === "function") renderEnhancingRecommendation();

        const parts = [];
        if (importedDungeon) parts.push(isZh ? `地牢配置 ${dungeonCount} 项` : `${dungeonCount} dungeon entries`);
        if (importedCombat) parts.push(isZh ? `战斗 EPH ${combatZoneCount} 张地图` : `${combatZoneCount} combat zones`);
        return {
            ok: true,
            dungeonCount,
            combatZoneCount,
            message: isZh ? `导入成功：已更新${parts.join("、")}。` : `Imported: ${parts.join(", ")}.`,
        };
    }

    const FLAT_DUNGEON_GROUPS = [
        {
            id: "chimerical",
            nameZh: "奇幻地牢",
            nameEn: "Chimerical Den",
            baseChestHrid: "/items/chimerical_chest",
            refinementChestHrid: "/items/chimerical_refinement_chest",
            entryKeyHrid: "/items/chimerical_entry_key",
            chestKeyHrid: "/items/chimerical_chest_key",
        },
        {
            id: "sinister",
            nameZh: "阴森地牢",
            nameEn: "Sinister Circus",
            baseChestHrid: "/items/sinister_chest",
            refinementChestHrid: "/items/sinister_refinement_chest",
            entryKeyHrid: "/items/sinister_entry_key",
            chestKeyHrid: "/items/sinister_chest_key",
        },
        {
            id: "enchanted",
            nameZh: "秘法地牢",
            nameEn: "Enchanted Fortress",
            baseChestHrid: "/items/enchanted_chest",
            refinementChestHrid: "/items/enchanted_refinement_chest",
            entryKeyHrid: "/items/enchanted_entry_key",
            chestKeyHrid: "/items/enchanted_chest_key",
        },
        {
            id: "pirate",
            nameZh: "海盗地牢",
            nameEn: "Pirate Cove",
            baseChestHrid: "/items/pirate_chest",
            refinementChestHrid: "/items/pirate_refinement_chest",
            entryKeyHrid: "/items/pirate_entry_key",
            chestKeyHrid: "/items/pirate_chest_key",
        },
    ];

    function getChestKeyFragmentTooltip(chestKeyHrid) {
        if (!chestKeyHrid || typeof findActionForItem !== "function") return "";
        const act = findActionForItem(chestKeyHrid);
        const inputs = Array.isArray(act?.inputItems) ? act.inputItems : [];
        if (!inputs.length) return "";
        return inputs.map((inp) => {
            const name = getSafePanelItemName(inp.itemHrid);
            const sec = typeof calculateItemSeconds === "function" ? calculateItemSeconds(inp.itemHrid) : null;
            const secStr = Number.isFinite(sec) && sec > 0 ? formatAutoDuration(sec) : (isZh ? "未配置 EPH" : "No EPH");
            return `${name}×${inp.count || 1}: ${secStr}`;
        }).join("\n");
    }

    function getDynamicFlatDungeonGroups() {
        const groups = [...FLAT_DUNGEON_GROUPS];
        const seenBase = new Set(groups.map((g) => g.baseChestHrid));
        const chests = typeof getDungeonTimeCatalog === "function" ? (getDungeonTimeCatalog()?.chests || {}) : {};
        for (const [baseChestHrid, cfg] of Object.entries(chests)) {
            if (!baseChestHrid || seenBase.has(baseChestHrid)) continue;
            seenBase.add(baseChestHrid);
            const zhActionName = typeof state?.localizedActionNameMap?.get === "function"
                ? (state.localizedActionNameMap.get(`/actions/combat/${cfg.dungeonName?.toLowerCase()?.replace(/\s+/g, "_")}`) || "")
                : "";
            const nameEn = cfg.dungeonName || getSafePanelItemName(baseChestHrid);
            groups.push({
                id: baseChestHrid.replace("/items/", "").replace(/_chest$/, ""),
                nameZh: zhActionName || getSafePanelItemName(baseChestHrid).replace(/宝箱$/u, "地牢"),
                nameEn,
                baseChestHrid,
                refinementChestHrid: cfg.refinementChestItemHrid || "",
                entryKeyHrid: cfg.entryKeyItemHrid || "",
                chestKeyHrid: cfg.keyItemHrid || "",
            });
        }
        return groups;
    }

    function getFlatDungeonChestHridSet() {
        const set = new Set();
        for (const g of getDynamicFlatDungeonGroups()) {
            if (g.baseChestHrid) set.add(g.baseChestHrid);
            if (g.refinementChestHrid) set.add(g.refinementChestHrid);
        }
        return set;
    }

    function isRefinementChestItemHrid(itemHrid) {
        if (typeof getTimeCalculatorEntryType === "function") {
            return getTimeCalculatorEntryType(itemHrid) === "refinement_chest";
        }
        return REFINEMENT_CHEST_ITEM_HRIDS.includes(itemHrid);
    }

    function findDungeonTimeEntry(itemHrid) {
        return (state.timeCalculatorEntries || []).find((e) => e?.itemHrid === itemHrid) || null;
    }

    function getEffectiveDungeonTimeEntry(itemHrid) {
        const existing = findDungeonTimeEntry(itemHrid);
        if (existing) return existing;
        const isRef = isRefinementChestItemHrid(itemHrid);
        return {
            id: "",
            itemHrid,
            collapsed: false,
            dungeonTier: isRef ? 1 : 0,
            partyCount: 5,
            runMinutes: 0,
            quantityPer24h: 0,
            foods: [],
            drinks: [],
        };
    }

    function isDungeonEntryEmpty(entry) {
        if (!entry) return true;
        const hasTime = parseNonNegativeDecimal(entry.runMinutes) > 0;
        const hasFoods = Array.isArray(entry.foods) && entry.foods.length > 0;
        const hasDrinks = Array.isArray(entry.drinks) && entry.drinks.length > 0;
        return !hasTime && !hasFoods && !hasDrinks;
    }

    function mutateDungeonTimeEntry(itemHrid, mutator) {
        if (!Array.isArray(state.timeCalculatorEntries)) {
            state.timeCalculatorEntries = [];
        }
        let entry = findDungeonTimeEntry(itemHrid);
        let inserted = false;
        if (!entry) {
            const isRef = isRefinementChestItemHrid(itemHrid);
            entry = {
                id: `chest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                itemHrid,
                collapsed: false,
                dungeonTier: isRef ? 1 : 0,
                partyCount: 5,
                runMinutes: 0,
                quantityPer24h: 0,
                foods: [],
                drinks: [],
            };
            state.timeCalculatorEntries.push(entry);
            inserted = true;
        }
        mutator(entry);
        if (isDungeonEntryEmpty(entry)) {
            if (inserted || findDungeonTimeEntry(itemHrid)) {
                state.timeCalculatorEntries = state.timeCalculatorEntries.filter((e) => e?.itemHrid !== itemHrid);
            }
        }
        saveTimeCalculatorData();
    }

    function renderTimeCalcTopBar(container) {
        if (typeof ensureCombatPanelStyles === "function") {
            ensureCombatPanelStyles();
        }
        const chestHridSet = getFlatDungeonChestHridSet();
        const totalDungeonSlots = chestHridSet.size;
        const configuredDungeonCount = (state.timeCalculatorEntries || []).filter(
            (e) => e && chestHridSet.has(e.itemHrid) && parseNonNegativeDecimal(e.runMinutes) > 0
        ).length;
        const bar = document.createElement("div");
        bar.className = "ict-topbar";
        bar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.10);";

        const seg = document.createElement("div");
        seg.className = "ict-seg";
        seg.style.flexWrap = "wrap";

        const tabs = [
            ["timecalc", isZh ? `地牢配置${configuredDungeonCount > 0 ? ` (${configuredDungeonCount}/${totalDungeonSlots})` : ""}` : `Dungeon${configuredDungeonCount > 0 ? ` (${configuredDungeonCount}/${totalDungeonSlots})` : ""}`],
            ["combateph", isZh ? "战斗配置" : "Combat"],
            ["rarechain", isZh ? "炼金配置" : "Alchemy"],
            ["essences", isZh ? "精华来源" : "Essences"],
            ["enhancing", isZh ? "强化计算" : "Enhancing"],
            ["settings", isZh ? "设置" : "Settings"],
        ];
        for (const [tabKey, tabLabel] of tabs) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `ict-seg-btn${rareChainUiState.activeSubTab === tabKey ? " is-active" : ""}`;
            btn.textContent = tabLabel;
            btn.style.fontSize = "12px";
            btn.style.padding = "5px 12px";
            btn.addEventListener("click", () => {
                state.timeCalculatorSettingsOpen = false;
                rareChainUiState.activeSubTab = tabKey;
                renderTimeCalculatorPanel();
            });
            seg.appendChild(btn);
        }

        bar.append(seg);
        if (typeof isTestServer !== "undefined" && isTestServer && typeof liveProfile !== "undefined" && liveProfile?.name) {
            const syncBadge = document.createElement("span");
            syncBadge.style.cssText = "padding:3px 8px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid rgba(245,183,74,0.45);background:rgba(245,183,74,0.12);color:#f5b74a;white-space:nowrap;";
            syncBadge.textContent = isZh
                ? `🧪 测试服（已同步正式服：${liveProfile.name}）`
                : `🧪 Test (Live: ${liveProfile.name})`;
            bar.appendChild(syncBadge);
        }
        container.appendChild(bar);
    }

    function createModernTimeCalcSearchControl(options, placeholderText, addButtonText, onAdd, config = {}) {
        const {
            getDraftValue = () => "",
            setDraftValue = () => {},
            focusKey = "",
        } = config;

        const wrapper = document.createElement("div");
        wrapper.style.cssText = "display:flex;align-items:center;gap:6px;position:relative;";

        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = placeholderText;
        input.autocomplete = "off";
        input.value = String(getDraftValue() || "");
        if (focusKey) input.dataset.ictimeFocusKey = focusKey;
        input.style.cssText = "padding:4px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#0d1117;color:#fff;font-size:11px;";
        let searchWrap = null;

        const addButton = document.createElement("button");
        addButton.type = "button";
        addButton.textContent = `+ ${addButtonText}`;
        addButton.style.cssText = "padding:4px 10px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:600;white-space:nowrap;border:1px solid rgba(88,166,255,0.45);background:rgba(88,166,255,0.16);color:#79b8ff;";

        const searchResults = document.createElement("div");
        searchResults.className = "ict-scroll";
        searchResults.style.cssText = "position:absolute;left:0;right:0;top:calc(100% + 4px);max-height:220px;overflow-y:auto;z-index:1000;display:none;background:#151929;border:1px solid rgba(88,166,255,0.35);border-radius:6px;box-shadow:0 12px 32px rgba(0,0,0,0.65);padding:3px;";

        const optionMap = new Map(options.map((option) => [option.itemName.toLowerCase(), option]));
        let currentFiltered = [];

        const hideResults = () => {
            searchResults.style.display = "none";
        };

        const selectAndAddOption = (option) => {
            if (!option?.itemHrid) return;
            onAdd(option.itemHrid);
            input.value = "";
            searchWrap?.syncClearBtn?.();
            setDraftValue("");
            hideResults();
        };

        const populateResults = (filteredOptions) => {
            currentFiltered = filteredOptions;
            searchResults.replaceChildren();
            if (!filteredOptions.length) {
                hideResults();
                return;
            }
            for (const option of filteredOptions.slice(0, 60)) {
                const row = document.createElement("div");
                row.style.cssText = "display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:4px;cursor:pointer;font-size:11px;color:#e6edf3;";
                row.addEventListener("mouseenter", () => {
                    row.style.background = "rgba(88,166,255,0.16)";
                });
                row.addEventListener("mouseleave", () => {
                    row.style.background = "transparent";
                });
                row.addEventListener("mousedown", (ev) => {
                    ev.preventDefault();
                    selectAndAddOption(option);
                });
                if (typeof createIconSvg === "function" && typeof getIconHrefByItemHrid === "function") {
                    const iconWrap = document.createElement("div");
                    iconWrap.style.cssText = "display:inline-flex;flex-shrink:0;";
                    iconWrap.appendChild(createIconSvg(getIconHrefByItemHrid(option.itemHrid), 16));
                    row.appendChild(iconWrap);
                }
                const label = document.createElement("span");
                label.textContent = option.itemName;
                label.style.cssText = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
                row.appendChild(label);
                searchResults.appendChild(row);
            }
            searchResults.style.display = "block";
        };

        const filterNow = () => {
            const term = input.value.toLowerCase().trim();
            if (!term) {
                populateResults(options);
                return;
            }
            const filtered = options.filter((opt) =>
                opt.itemName.toLowerCase().includes(term) || opt.itemHrid.toLowerCase().includes(term)
            );
            populateResults(filtered);
        };

        const triggerAdd = () => {
            const term = input.value.trim().toLowerCase();
            const match = (term && optionMap.get(term)) || currentFiltered[0] || null;
            if (match) {
                selectAndAddOption(match);
            }
        };

        addButton.addEventListener("click", triggerAdd);
        input.addEventListener("focus", filterNow);
        const searchDebounced = typeof bindImeDebouncedInput === "function"
            ? bindImeDebouncedInput(input, (val) => {
                setDraftValue(val);
                filterNow();
            }, 200)
            : null;
        if (!searchDebounced) {
            input.addEventListener("input", () => {
                setDraftValue(input.value);
                filterNow();
            });
        }
        searchWrap = typeof wrapClearableSearchInput === "function"
            ? wrapClearableSearchInput(input, {
                wrapperCss: "flex:1;min-width:150px;",
                debouncedHandle: searchDebounced,
                onClear: () => {
                    setDraftValue("");
                    filterNow();
                },
            })
            : null;
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                triggerAdd();
            } else if (event.key === "Escape") {
                hideResults();
            }
        });

        const onDocClick = (event) => {
            if (!wrapper.isConnected) {
                document.removeEventListener("click", onDocClick);
                return;
            }
            if (!wrapper.contains(event.target)) {
                hideResults();
            }
        };
        document.addEventListener("click", onDocClick);

        wrapper.append(searchWrap || input, addButton, searchResults);
        return wrapper;
    }

    function buildDungeonConsumablesDrawer(host, itemHrid, chestTitle, entry) {
        const box = document.createElement("div");
        box.style.cssText = "padding:8px 10px;border-radius:6px;background:#10131f;border:1px solid rgba(188,140,255,0.35);display:flex;flex-direction:column;gap:7px;";

        const hdr = document.createElement("div");
        hdr.style.cssText = "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;";
        hdr.innerHTML = `<span style="font-weight:600;font-size:11px;color:#d2a8ff;">🍖 ${escapeRcHtml(chestTitle)} · ${isZh ? "每小时消耗品" : "Consumables (/hr)"}</span>`;

        const hdrBtns = document.createElement("div");
        hdrBtns.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:5px;";

        if (typeof getEquippedCombatConsumableEntries === "function") {
            const impBtn = document.createElement("button");
            impBtn.type = "button";
            impBtn.textContent = isZh ? "📥 导入当前饮料与食物" : "Import Equipped";
            impBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid rgba(63,185,80,0.45);background:rgba(63,185,80,0.12);color:#aff5b4;cursor:pointer;font-size:10px;";
            impBtn.addEventListener("click", () => {
                if (typeof hydrateFromReactState === "function") {
                    hydrateFromReactState({ refreshTooltips: false });
                }
                const equipped = getEquippedCombatConsumableEntries();
                if (!equipped.length) return;
                mutateDungeonTimeEntry(itemHrid, (e) => {
                    const foods = [];
                    const drinks = [];
                    equipped.forEach((x, idx) => {
                        const kind = getCombatConsumableKind(x.itemHrid);
                        const row = {
                            id: `${kind}-${Date.now()}-${idx}`,
                            itemHrid: x.itemHrid,
                            perHour: x.perHour,
                        };
                        if (kind === "food") foods.push(row);
                        else if (kind === "drink") drinks.push(row);
                    });
                    e.foods = foods;
                    e.drinks = drinks;
                });
                renderTimeCalcDungeonSubPanel(host);
            });
            hdrBtns.appendChild(impBtn);
        }

        const clearConsBtn = document.createElement("button");
        clearConsBtn.type = "button";
        clearConsBtn.textContent = isZh ? "清空" : "Clear";
        clearConsBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.16);background:#171b2b;color:#ff9492;cursor:pointer;font-size:10px;";
        clearConsBtn.addEventListener("click", () => {
            mutateDungeonTimeEntry(itemHrid, (e) => {
                e.foods = [];
                e.drinks = [];
            });
            renderTimeCalcDungeonSubPanel(host);
        });

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = isZh ? "收起" : "Close";
        closeBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#9aa4bf;cursor:pointer;font-size:10px;";
        closeBtn.addEventListener("click", () => {
            dungeonPanelUiState.expandedConsumableItemHrid = "";
            renderTimeCalcDungeonSubPanel(host);
        });

        hdrBtns.append(clearConsBtn, closeBtn);
        hdr.appendChild(hdrBtns);
        box.appendChild(hdr);

        const consSearch = createModernTimeCalcSearchControl(
            getTimeCalculatorConsumableOptions(),
            isZh ? "搜食物或饮料添加（支持中文拼音）..." : "Search food or drink...",
            isZh ? "加入" : "Add",
            (cItemHrid) => {
                const option = getTimeCalculatorConsumableOptions().find((candidate) => candidate.itemHrid === cItemHrid);
                if (!option) return;
                mutateDungeonTimeEntry(itemHrid, (e) => {
                    const targetKey = option.kind === "food" ? "foods" : "drinks";
                    const existing = [...(e.foods || []), ...(e.drinks || [])].find((it) => it.itemHrid === cItemHrid);
                    if (!existing) {
                        if (!Array.isArray(e[targetKey])) e[targetKey] = [];
                        e[targetKey].push({
                            id: `${targetKey.slice(0, -1)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            itemHrid: cItemHrid,
                            perHour: option.kind === "food" ? 60 : 12,
                        });
                    }
                });
                renderTimeCalcDungeonSubPanel(host);
            },
            {
                focusKey: `tc-cons-q:${itemHrid}`,
                getDraftValue: () => state.timeCalculatorDrafts?.consumableQueryByEntryId?.[itemHrid] || "",
                setDraftValue: (value) => {
                    if (!state.timeCalculatorDrafts) {
                        state.timeCalculatorDrafts = { addItemQuery: "", consumableQueryByEntryId: {} };
                    }
                    if (!state.timeCalculatorDrafts.consumableQueryByEntryId) {
                        state.timeCalculatorDrafts.consumableQueryByEntryId = {};
                    }
                    state.timeCalculatorDrafts.consumableQueryByEntryId[itemHrid] = String(value || "");
                },
            }
        );
        box.appendChild(consSearch);

        const allConsRows = [
            ...(entry.foods || []).map((item) => ({ kind: "foods", item })),
            ...(entry.drinks || []).map((item) => ({ kind: "drinks", item })),
        ];
        if (allConsRows.length > 0) {
            const listGrid = document.createElement("div");
            listGrid.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
            for (const { kind, item } of allConsRows) {
                const pill = document.createElement("div");
                pill.style.cssText = "display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:5px;background:#151929;border:1px solid rgba(255,255,255,0.12);font-size:11px;";
                if (typeof createIconSvg === "function" && typeof getIconHrefByItemHrid === "function") {
                    const iconWrap = document.createElement("div");
                    iconWrap.style.cssText = "display:inline-flex;flex-shrink:0;";
                    iconWrap.appendChild(createIconSvg(getIconHrefByItemHrid(item.itemHrid), 15));
                    pill.appendChild(iconWrap);
                }
                const cName = document.createElement("span");
                cName.textContent = getLocalizedItemName(item.itemHrid, state.itemDetailMap?.[item.itemHrid]?.name || item.itemHrid);
                cName.style.fontWeight = "600";

                const rateInp = document.createElement("input");
                rateInp.type = "number";
                rateInp.min = "0";
                rateInp.step = "0.01";
                rateInp.value = String(Number(item.perHour || 0));
                rateInp.dataset.ictimeFocusKey = `tc-rate:${itemHrid}:${item.id}`;
                rateInp.style.cssText = "width:56px;padding:1px 4px;border-radius:3px;border:1px solid rgba(255,255,255,0.18);background:#0d1117;color:#f0b429;font-size:11px;text-align:right;";
                const commitRate = () => {
                    mutateDungeonTimeEntry(itemHrid, (e) => {
                        const target = (e[kind] || []).find((x) => x.id === item.id);
                        if (target) target.perHour = Math.max(0, Number(rateInp.value || 0));
                    });
                    renderTimeCalcDungeonSubPanel(host);
                };
                rateInp.addEventListener("change", commitRate);
                rateInp.addEventListener("keydown", (ev) => {
                    if (ev.key === "Enter") {
                        ev.preventDefault();
                        rateInp.blur();
                    }
                });

                const unitEl = document.createElement("span");
                unitEl.textContent = "/h";
                unitEl.style.cssText = "font-size:10px;color:#8b949e;";

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.textContent = "×";
                delBtn.style.cssText = "border:none;background:transparent;color:#ff9492;cursor:pointer;font-size:13px;padding:0 2px;line-height:1;";
                delBtn.addEventListener("click", () => {
                    mutateDungeonTimeEntry(itemHrid, (e) => {
                        e[kind] = (e[kind] || []).filter((candidate) => candidate.id !== item.id);
                    });
                    renderTimeCalcDungeonSubPanel(host);
                });

                pill.append(cName, rateInp, unitEl, delBtn);
                listGrid.appendChild(pill);
            }
            box.appendChild(listGrid);
        }
        return box;
    }

    function renderFlatDungeonRow(host, itemHrid, isRefinement, group, chestKeySec) {
        const entry = getEffectiveDungeonTimeEntry(itemHrid);
        const runMinutes = parseNonNegativeDecimal(entry.runMinutes);
        const isActive = runMinutes > 0;
        const summary = isActive ? getTimeCalculatorEntrySummary(entry) : null;

        const row = document.createElement("div");
        row.style.cssText = isRefinement
            ? "display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:11px;padding:5px 7px;border-radius:6px;background:rgba(188,140,255,0.04);border:1px solid rgba(188,140,255,0.16);border-left:3px solid rgba(188,140,255,0.55);"
            : "display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:11px;padding:5px 7px;border-radius:6px;background:rgba(88,166,255,0.04);border:1px solid rgba(88,166,255,0.16);border-left:3px solid rgba(88,166,255,0.55);";

        if (typeof createIconSvg === "function" && typeof getIconHrefByItemHrid === "function") {
            const iconWrap = document.createElement("div");
            iconWrap.style.cssText = "display:inline-flex;flex-shrink:0;";
            iconWrap.appendChild(createIconSvg(getIconHrefByItemHrid(itemHrid), 17));
            row.appendChild(iconWrap);
        }

        const badge = document.createElement("span");
        badge.style.cssText = isRefinement
            ? "padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(188,140,255,0.14);color:#d2a8ff;border:1px solid rgba(188,140,255,0.35);white-space:nowrap;"
            : "padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(88,166,255,0.14);color:#79b8ff;border:1px solid rgba(88,166,255,0.35);white-space:nowrap;";
        badge.textContent = isRefinement ? (isZh ? "精炼箱" : "Refinement") : (isZh ? "普通箱 T0" : "Normal T0");
        row.appendChild(badge);

        if (isRefinement) {
            const tierSel = document.createElement("select");
            tierSel.style.cssText = "padding:2px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";
            for (const tierCfg of [{ value: "1", label: "T1" }, { value: "2", label: "T2" }]) {
                const opt = document.createElement("option");
                opt.value = tierCfg.value;
                opt.textContent = tierCfg.label;
                tierSel.appendChild(opt);
            }
            tierSel.value = String(normalizeDungeonTier(entry.dungeonTier || 1) || 1);
            tierSel.addEventListener("change", () => {
                const val = normalizeDungeonTier(tierSel.value || 1);
                mutateDungeonTimeEntry(itemHrid, (e) => {
                    e.dungeonTier = val;
                });
                renderTimeCalcDungeonSubPanel(host);
            });
            row.appendChild(tierSel);
        }

        const timeLbl = document.createElement("label");
        timeLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;color:#9aa4bf;";
        timeLbl.innerHTML = `<span style="font-size:10px;">${isZh ? "耗时(分)" : "Min"}</span>`;
        const timeInp = document.createElement("input");
        timeInp.type = "number";
        timeInp.min = "0";
        timeInp.step = "any";
        timeInp.inputMode = "decimal";
        timeInp.placeholder = "0";
        timeInp.dataset.ictimeFocusKey = `tc-time:${itemHrid}`;
        timeInp.value = runMinutes > 0 ? String(runMinutes) : "";
        timeInp.style.cssText = "width:64px;padding:2px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#f0b429;font-weight:700;font-size:11px;text-align:right;";

        let dirtyTime = false;
        timeInp.addEventListener("input", () => {
            dirtyTime = true;
            const nextMin = parseNonNegativeDecimal(timeInp.value);
            mutateDungeonTimeEntry(itemHrid, (e) => {
                e.runMinutes = nextMin;
            });
            state.timeCalculatorRefreshPending = true;
        });
        const flushTimeRender = () => {
            if (!dirtyTime) return;
            dirtyTime = false;
            state.timeCalculatorRefreshPending = false;
            renderTimeCalcDungeonSubPanel(host);
        };
        timeInp.addEventListener("change", () => {
            dirtyTime = true;
            const nextMin = parseNonNegativeDecimal(timeInp.value);
            mutateDungeonTimeEntry(itemHrid, (e) => {
                e.runMinutes = nextMin;
            });
            flushTimeRender();
        });
        timeInp.addEventListener("blur", flushTimeRender);
        timeInp.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") {
                ev.preventDefault();
                timeInp.blur();
            }
        });
        timeLbl.appendChild(timeInp);
        row.appendChild(timeLbl);

        const partySel = document.createElement("select");
        partySel.title = isZh ? "地牢队伍人数" : "Party size";
        partySel.style.cssText = "padding:2px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";
        for (let count = 1; count <= 5; count += 1) {
            const opt = document.createElement("option");
            opt.value = String(count);
            opt.textContent = `${count}P`;
            partySel.appendChild(opt);
        }
        partySel.value = String(normalizeDungeonPartyCount(entry.partyCount || 5));
        partySel.addEventListener("change", () => {
            const pCount = normalizeDungeonPartyCount(partySel.value || 5);
            mutateDungeonTimeEntry(itemHrid, (e) => {
                e.partyCount = pCount;
            });
            renderTimeCalcDungeonSubPanel(host);
        });
        row.appendChild(partySel);

        const consCount = (entry.foods?.length || 0) + (entry.drinks?.length || 0);
        const isExpanded = dungeonPanelUiState.expandedConsumableItemHrid === itemHrid;
        const consBtn = document.createElement("button");
        consBtn.type = "button";
        consBtn.textContent = consCount > 0 ? `🍖 ${isZh ? "消耗品" : "Cons"} (${consCount})` : `🍖 ${isZh ? "消耗品" : "Cons"}`;
        consBtn.style.cssText = `padding:2px 7px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid ${consCount > 0 || isExpanded ? "rgba(188,140,255,0.55)" : "rgba(255,255,255,0.14)"};background:${consCount > 0 || isExpanded ? "rgba(188,140,255,0.16)" : "#10131f"};color:${consCount > 0 || isExpanded ? "#d2a8ff" : "#9aa4bf"};`;
        consBtn.addEventListener("click", () => {
            dungeonPanelUiState.expandedConsumableItemHrid = isExpanded ? "" : itemHrid;
            renderTimeCalcDungeonSubPanel(host);
        });
        row.appendChild(consBtn);

        const resultWrap = document.createElement("div");
        resultWrap.style.cssText = "margin-left:auto;display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:10px;";
        if (isActive && summary) {
            if (summary.failureReason) {
                const warn = document.createElement("span");
                warn.style.cssText = "color:#f5b74a;font-weight:600;";
                warn.textContent = `⚠️ ${summary.failureReason}`;
                resultWrap.appendChild(warn);
            } else if (Number.isFinite(summary.secondsPerChest) && summary.secondsPerChest > 0) {
                const openKeyHrid = isRefinement && typeof getRefinementChestOpenKeyHrid === "function"
                    ? getRefinementChestOpenKeyHrid(itemHrid)
                    : group?.chestKeyHrid;
                const rowOpenKeySec = openKeyHrid === group?.chestKeyHrid
                    ? chestKeySec
                    : (openKeyHrid && typeof calculateItemSeconds === "function" ? calculateItemSeconds(openKeyHrid) : 0);
                const hasOpenKey = Number.isFinite(rowOpenKeySec) && rowOpenKeySec > 0;

                if (hasOpenKey && typeof getDungeonMaterialOpenCost === "function") {
                    const openCost = getDungeonMaterialOpenCost(itemHrid, summary.secondsPerChest, openKeyHrid, rowOpenKeySec);
                    const netKeySec = Number(openCost?.netKeySeconds || 0);
                    const grossOpenSec = summary.secondsPerChest + netKeySec;

                    const chestBadge = document.createElement("span");
                    chestBadge.className = "ict-drop-chip";
                    chestBadge.textContent = `${isZh ? "单箱" : "Chest"} ${formatAutoDuration(summary.secondsPerChest)}`;
                    resultWrap.appendChild(chestBadge);

                    const openBadge = document.createElement("span");
                    openBadge.style.cssText = "padding:1px 7px;border-radius:4px;font-size:11px;font-weight:700;background:rgba(63,185,80,0.14);color:#3fb950;border:1px solid rgba(63,185,80,0.35);white-space:nowrap;";
                    openBadge.textContent = `${isZh ? "开箱总计" : "Open Total"} ${formatAutoDuration(grossOpenSec)}`;
                    openBadge.title = isZh
                        ? `单箱耗时 ${formatAutoDuration(summary.secondsPerChest)} + 开箱钥匙净耗 ${formatAutoDuration(netKeySec)}（自返钥匙 ${(Number(openCost.returnedKeyCount || 0) * 100).toFixed(1)}%）；扣宝石/大宝箱抵扣后净开箱 ${formatAutoDuration(openCost.totalSecondsPerOpen)}`
                        : `Chest ${formatAutoDuration(summary.secondsPerChest)} + Net Key ${formatAutoDuration(netKeySec)} (after offsets: ${formatAutoDuration(openCost.totalSecondsPerOpen)})`;
                    resultWrap.appendChild(openBadge);

                    const subChip = document.createElement("span");
                    subChip.style.color = "#8b949e";
                    subChip.textContent = isZh
                        ? `🗝️入场${formatAutoDuration(summary.dungeonEntryKeyContributionSeconds || 0)} · 🔑开箱${formatAutoDuration(netKeySec)} · 🍰食${formatAutoDuration(summary.foodContributionSeconds || 0)} · ☕饮${formatAutoDuration(summary.drinkContributionSeconds || 0)}`
                        : `Entry ${formatAutoDuration(summary.dungeonEntryKeyContributionSeconds || 0)} · Key ${formatAutoDuration(netKeySec)} · Food ${formatAutoDuration(summary.foodContributionSeconds || 0)} · Drink ${formatAutoDuration(summary.drinkContributionSeconds || 0)}`;
                    resultWrap.appendChild(subChip);
                } else {
                    const totalBadge = document.createElement("span");
                    totalBadge.style.cssText = "padding:1px 7px;border-radius:4px;font-size:11px;font-weight:700;background:rgba(63,185,80,0.14);color:#3fb950;border:1px solid rgba(63,185,80,0.35);white-space:nowrap;";
                    totalBadge.textContent = `${isZh ? "单箱" : "Per Chest"} ${formatAutoDuration(summary.secondsPerChest)}`;
                    resultWrap.appendChild(totalBadge);

                    const missKey = document.createElement("span");
                    missKey.style.cssText = "color:#f5b74a;font-weight:600;";
                    missKey.textContent = isZh ? "⚠️ 开箱钥匙未计价" : "⚠️ Key unpriced";
                    const fragTip = getChestKeyFragmentTooltip(openKeyHrid);
                    if (fragTip) missKey.title = fragTip;
                    resultWrap.appendChild(missKey);

                    const subChip = document.createElement("span");
                    subChip.style.color = "#8b949e";
                    subChip.textContent = isZh
                        ? `🗝️入场${formatAutoDuration(summary.dungeonEntryKeyContributionSeconds || 0)} · 🍰食${formatAutoDuration(summary.foodContributionSeconds || 0)} · ☕饮${formatAutoDuration(summary.drinkContributionSeconds || 0)}`
                        : `Entry ${formatAutoDuration(summary.dungeonEntryKeyContributionSeconds || 0)} · Food ${formatAutoDuration(summary.foodContributionSeconds || 0)} · Drink ${formatAutoDuration(summary.drinkContributionSeconds || 0)}`;
                    resultWrap.appendChild(subChip);
                }
            }
        } else {
            const idle = document.createElement("span");
            idle.style.color = "#6e7681";
            idle.textContent = isZh ? "未配置" : "Not configured";
            resultWrap.appendChild(idle);
        }
        row.appendChild(resultWrap);

        return { row, entry, isActive, summary, isExpanded };
    }

    function renderTimeCalcDungeonSubPanel(host) {
        runWithPreservedScroll(host, () => renderTimeCalcDungeonSubPanelInner(host));
    }

    function renderTimeCalcDungeonSubPanelInner(host) {
        if (typeof ensureCombatPanelStyles === "function") ensureCombatPanelStyles();
        host.replaceChildren();
        host.className = "ictime-timecalc-panel";
        host.style.cssText = "display:flex;flex-direction:column;gap:8px;color:#e6edf3;font-size:12px;";

        // 1. Compact Command Bar
        const cmdCard = document.createElement("div");
        cmdCard.className = "ict-card";
        cmdCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const cmdTop = document.createElement("div");
        cmdTop.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const cmdTitle = document.createElement("div");
        cmdTitle.innerHTML = `<div style="font-weight:700;font-size:13px;color:#e6edf3;">⏱️ ${isZh ? "地牢宝箱与精炼箱子工时" : "Dungeon Chest & Refinement Chest Time"}</div><div style="font-size:11px;color:#8b949e;margin-top:1px;">${isZh ? "平铺填写地牢单次耗时与人数，地牢钥匙碎片自动由「战斗配置」计价" : "Configure run duration & party size directly; key fragments are auto-priced via Combat"}</div>`;

        const cmdBtns = document.createElement("div");
        cmdBtns.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

        const makeActionBtn = (label, border, bg, color) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = label;
            b.style.cssText = `padding:4px 9px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:600;border:1px solid ${border};background:${bg};color:${color};`;
            return b;
        };

        const importSimBtn = makeActionBtn(
            isZh ? "📥 模拟器导入" : "Import Sim",
            "rgba(63,185,80,0.45)", "rgba(63,185,80,0.14)", "#aff5b4"
        );
        importSimBtn.addEventListener("click", async () => {
            const ok = await importFromSimulatorSnapshot();
            alert(ok
                ? (isZh ? "模拟器数据导入完成。" : "Simulator data imported.")
                : (isZh ? "模拟器导入失败，请确认模拟器已运行、已有模拟结果，且角色一致。" : "Simulator import failed."));
        });

        cmdBtns.append(importSimBtn);
        cmdTop.append(cmdTitle, cmdBtns);
        cmdCard.appendChild(cmdTop);
        host.appendChild(cmdCard);

        // 2. Flat Dungeon Cards (classic 4 + any dynamically discovered dungeon from game data)
        const cardsWrap = document.createElement("div");
        cardsWrap.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        for (const group of getDynamicFlatDungeonGroups()) {
            const entryKeySec = group.entryKeyHrid && typeof calculateItemSeconds === "function" ? calculateItemSeconds(group.entryKeyHrid) : null;
            const chestKeySec = group.chestKeyHrid && typeof calculateItemSeconds === "function" ? calculateItemSeconds(group.chestKeyHrid) : null;
            const baseView = renderFlatDungeonRow(host, group.baseChestHrid, false, group, chestKeySec);
            const refView = group.refinementChestHrid
                ? renderFlatDungeonRow(host, group.refinementChestHrid, true, group, chestKeySec)
                : null;
            const isAnyActive = baseView.isActive || Boolean(refView?.isActive);

            const card = document.createElement("div");
            card.className = `ict-zone-card${isAnyActive ? " is-active" : ""}`;

            // Card Header: Status Dot + Dungeon Icon + Dungeon Name + Entry Key & Chest Open Key Prices
            const hdrRow = document.createElement("div");
            hdrRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;";

            const hdrLeft = document.createElement("div");
            hdrLeft.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;";
            const dot = document.createElement("span");
            dot.style.cssText = `width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${isAnyActive ? "#3fb950" : "rgba(255,255,255,0.22)"};`;
            hdrLeft.appendChild(dot);

            if (typeof createIconSvg === "function" && typeof getIconHrefByItemHrid === "function") {
                const iconWrap = document.createElement("div");
                iconWrap.style.cssText = "display:inline-flex;flex-shrink:0;";
                iconWrap.appendChild(createIconSvg(getIconHrefByItemHrid(group.entryKeyHrid), 18));
                hdrLeft.appendChild(iconWrap);
            }

            const titleEl = document.createElement("span");
            titleEl.style.cssText = "font-weight:700;font-size:12px;color:#e6edf3;";
            titleEl.textContent = isZh ? `${group.nameZh} (${group.nameEn})` : group.nameEn;
            hdrLeft.appendChild(titleEl);

            const keyChip = document.createElement("span");
            keyChip.className = "ict-drop-chip";
            if (Number.isFinite(entryKeySec) && entryKeySec > 0) {
                keyChip.innerHTML = `🗝️ ${isZh ? "入场钥匙" : "Entry Key"} <strong style="color:#f0b429;">${formatAutoDuration(entryKeySec)}</strong>`;
            } else {
                keyChip.style.color = "#6e7681";
                keyChip.textContent = isZh ? "🗝️ 入场钥匙未计价" : "🗝️ Entry key N/A";
            }
            hdrLeft.appendChild(keyChip);

            const chestKeyChip = document.createElement("span");
            chestKeyChip.className = "ict-drop-chip";
            const chestKeyFragTip = getChestKeyFragmentTooltip(group.chestKeyHrid);
            if (chestKeyFragTip) chestKeyChip.title = chestKeyFragTip;
            if (Number.isFinite(chestKeySec) && chestKeySec > 0) {
                chestKeyChip.innerHTML = `🔑 ${isZh ? "开箱钥匙" : "Chest Key"} <strong style="color:#79b8ff;">${formatAutoDuration(chestKeySec)}</strong>`;
            } else {
                chestKeyChip.style.color = "#6e7681";
                chestKeyChip.textContent = isZh ? "🔑 开箱钥匙未计价（请在战斗 EPH 配置碎片星球）" : "🔑 Chest key unpriced (set Combat EPH)";
            }
            hdrLeft.appendChild(chestKeyChip);

            hdrRow.appendChild(hdrLeft);
            card.appendChild(hdrRow);

            // Row 1: Normal Chest (T0) + optional inline consumables drawer
            card.appendChild(baseView.row);
            if (baseView.isExpanded) {
                card.appendChild(buildDungeonConsumablesDrawer(
                    host,
                    group.baseChestHrid,
                    `${group.nameZh} · ${isZh ? "普通箱 T0" : "Normal Chest"}`,
                    baseView.entry
                ));
            }

            // Row 2: Refinement Chest (T1/T2) + optional inline consumables drawer
            if (refView) {
                card.appendChild(refView.row);
                if (refView.isExpanded) {
                    card.appendChild(buildDungeonConsumablesDrawer(
                        host,
                        group.refinementChestHrid,
                        `${group.nameZh} · ${isZh ? "精炼箱子" : "Refinement Chest"}`,
                        refView.entry
                    ));
                }
            }

            cardsWrap.appendChild(card);
        }

        host.appendChild(cardsWrap);
    }

    function renderTimeCalcSettingsSubPanel(host) {
        runWithPreservedScroll(host, () => renderTimeCalcSettingsSubPanelInner(host));
    }

    function renderTimeCalcSettingsSubPanelInner(host) {
        if (typeof ensureCombatPanelStyles === "function") ensureCombatPanelStyles();
        host.replaceChildren();
        host.className = "ictime-settings-panel";
        host.style.cssText = "display:flex;flex-direction:column;gap:8px;color:#e6edf3;font-size:12px;";

        // Top Sync & Refresh Action Card
        const syncCard = document.createElement("div");
        syncCard.className = "ict-card";
        syncCard.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";
        const syncInfo = document.createElement("div");
        syncInfo.innerHTML = `<div style="font-weight:700;font-size:12px;color:#e6edf3;">🔄 ${isZh ? "数据同步与重算" : "Sync & Recalculate"}</div><div style="font-size:11px;color:#8b949e;margin-top:1px;">${isZh ? "同步最新角色装备/技能/Buff/背包数据，并清空全部工时与转化链缓存重新计算" : "Sync live character data, clear all caches, and recalculate"}</div>`;
        const refreshAllBtn = document.createElement("button");
        refreshAllBtn.type = "button";
        refreshAllBtn.dataset.ictimeTimeCalcRefreshButton = "true";
        refreshAllBtn.textContent = isZh ? "↻ 刷新全部工时" : "↻ Refresh All";
        refreshAllBtn.style.cssText = "padding:5px 12px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:700;border:1px solid rgba(88,166,255,0.45);background:rgba(88,166,255,0.16);color:#79b8ff;white-space:nowrap;";
        refreshAllBtn.addEventListener("click", () => {
            if (typeof hydrateFromReactState === "function") {
                hydrateFromReactState({ refreshTooltips: false });
            }
            clearCaches();
            rerenderTimeCalculatorPanel();
        });
        syncCard.append(syncInfo, refreshAllBtn);
        host.appendChild(syncCard);

        const makeSettingsCard = (title) => {
            const card = document.createElement("div");
            card.className = "ict-card";
            card.style.cssText = "display:flex;flex-direction:column;gap:8px;";
            const h = document.createElement("div");
            h.textContent = title;
            h.style.cssText = "font-weight:700;font-size:12px;color:#e6edf3;padding-bottom:5px;border-bottom:1px solid rgba(255,255,255,0.08);";
            card.appendChild(h);
            return card;
        };

        // 2nd Card: Unified Data Import & Export (Dungeon + Combat EPH)
        const ioCard = makeSettingsCard(isZh ? "📦 数据导入与导出（地牢配置 & 战斗 EPH）" : "📦 Data Import & Export (Dungeon & Combat EPH)");

        const chestHridSet = getFlatDungeonChestHridSet();
        const configuredDungeonCount = (state.timeCalculatorEntries || []).filter(
            (e) => e && chestHridSet.has(e.itemHrid) && parseNonNegativeDecimal(e.runMinutes) > 0
        ).length;
        if (typeof loadCombatEphConfig === "function") loadCombatEphConfig();
        const configuredCombatZoneCount = Object.keys(combatEphState?.zones || {}).length;

        const ioDesc = document.createElement("div");
        ioDesc.style.cssText = "font-size:11px;color:#8b949e;line-height:1.45;";
        ioDesc.textContent = isZh
            ? "支持统一或单独导出/导入地牢配置与战斗 EPH 数据（导入自动识别内容，并兼容旧版地牢 JSON；未包含的模块不会被清空）。"
            : "Export or import Dungeon and Combat EPH configs together or individually (auto-detects included sections and legacy Dungeon JSON).";
        ioCard.appendChild(ioDesc);

        const exportBar = document.createElement("div");
        exportBar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:6px;background:#10131f;border:1px solid rgba(255,255,255,0.08);";

        const scopeWrap = document.createElement("div");
        scopeWrap.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:12px;";
        const makeScopeCb = (labelText, checked, onChange) => {
            const lbl = document.createElement("label");
            lbl.style.cssText = "display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:11px;color:#e6edf3;";
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.checked = checked;
            cb.addEventListener("change", () => onChange(cb.checked));
            lbl.append(cb, document.createTextNode(labelText));
            return lbl;
        };
        scopeWrap.append(
            makeScopeCb(
                isZh ? `地牢配置（已配 ${configuredDungeonCount} 项）` : `Dungeon (${configuredDungeonCount})`,
                settingsIoUiState.exportIncludeDungeon,
                (v) => { settingsIoUiState.exportIncludeDungeon = v; }
            ),
            makeScopeCb(
                isZh ? `战斗 EPH（已配 ${configuredCombatZoneCount} 张图）` : `Combat EPH (${configuredCombatZoneCount} zones)`,
                settingsIoUiState.exportIncludeCombatEph,
                (v) => { settingsIoUiState.exportIncludeCombatEph = v; }
            )
        );

        const ioBtnWrap = document.createElement("div");
        ioBtnWrap.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;";
        const makeIoBtn = (text, border, bg, color) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = text;
            b.style.cssText = `padding:4px 10px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:600;border:1px solid ${border};background:${bg};color:${color};white-space:nowrap;`;
            return b;
        };

        const statusLine = document.createElement("div");
        statusLine.style.cssText = "font-size:11px;display:none;padding:5px 8px;border-radius:5px;";
        const showStatus = (ok, msg) => {
            statusLine.textContent = msg;
            statusLine.style.display = "block";
            statusLine.style.color = ok ? "#3fb950" : "#ff7b72";
            statusLine.style.background = ok ? "rgba(63,185,80,0.10)" : "rgba(248,81,73,0.10)";
            statusLine.style.border = ok ? "1px solid rgba(63,185,80,0.32)" : "1px solid rgba(248,81,73,0.35)";
        };

        const jsonTextarea = document.createElement("textarea");
        jsonTextarea.dataset.ictimeSettingsJsonInput = "true";
        jsonTextarea.placeholder = isZh
            ? "在此粘贴导出的 JSON 数据，或点击上方「导出」查看内容..."
            : "Paste exported JSON here, or click Export above...";
        jsonTextarea.style.cssText = "width:100%;box-sizing:border-box;min-height:96px;resize:vertical;padding:7px 9px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#0d1117;color:#e6edf3;font-size:11px;font-family:monospace;";

        const copyExportBtn = makeIoBtn(
            isZh ? "📤 复制导出 JSON" : "📤 Copy Export JSON",
            "rgba(88,166,255,0.45)", "rgba(88,166,255,0.14)", "#79b8ff"
        );
        copyExportBtn.addEventListener("click", async () => {
            if (!settingsIoUiState.exportIncludeDungeon && !settingsIoUiState.exportIncludeCombatEph) {
                showStatus(false, isZh ? "请至少勾选一项要导出的数据。" : "Select at least one data section to export.");
                return;
            }
            const json = exportIctimePlusDataToJson({
                includeDungeon: settingsIoUiState.exportIncludeDungeon,
                includeCombatEph: settingsIoUiState.exportIncludeCombatEph,
            });
            jsonTextarea.value = json;
            try {
                await navigator.clipboard.writeText(json);
                showStatus(true, isZh ? "导出 JSON 已复制到剪贴板，并已填入下方文本框。" : "Exported JSON copied to clipboard.");
            } catch (_err) {
                jsonTextarea.focus();
                jsonTextarea.select();
                showStatus(true, isZh ? "已生成导出 JSON 并选中下方文本框，请按 Ctrl/Cmd+C 复制。" : "Exported JSON placed in textarea below.");
            }
        });

        const downloadBtn = makeIoBtn(
            isZh ? "💾 下载 JSON 文件" : "💾 Download .json",
            "rgba(63,185,80,0.45)", "rgba(63,185,80,0.14)", "#aff5b4"
        );
        downloadBtn.addEventListener("click", () => {
            if (!settingsIoUiState.exportIncludeDungeon && !settingsIoUiState.exportIncludeCombatEph) {
                showStatus(false, isZh ? "请至少勾选一项要导出的数据。" : "Select at least one data section to export.");
                return;
            }
            const json = exportIctimePlusDataToJson({
                includeDungeon: settingsIoUiState.exportIncludeDungeon,
                includeCombatEph: settingsIoUiState.exportIncludeCombatEph,
            });
            const blob = new Blob([json], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
            a.href = url;
            a.download = `ictime-plus-config-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showStatus(true, isZh ? `已触发下载 ictime-plus-config-${stamp}.json` : `Downloaded ictime-plus-config-${stamp}.json`);
        });

        ioBtnWrap.append(copyExportBtn, downloadBtn);
        exportBar.append(scopeWrap, ioBtnWrap);
        ioCard.appendChild(exportBar);
        ioCard.appendChild(jsonTextarea);

        const importBar = document.createElement("div");
        importBar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = ".json,application/json";
        fileInput.style.display = "none";
        fileInput.addEventListener("change", () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const text = String(reader.result || "");
                jsonTextarea.value = text;
                const res = importIctimePlusDataFromJson(text);
                showStatus(res.ok, res.message);
                alert(res.message);
            };
            reader.readAsText(file);
            fileInput.value = "";
        });

        const importFileBtn = makeIoBtn(
            isZh ? "📂 选择 JSON 文件导入" : "📂 Import from File",
            "rgba(188,140,255,0.4)", "rgba(188,140,255,0.12)", "#d2a8ff"
        );
        importFileBtn.addEventListener("click", () => fileInput.click());

        const confirmImportBtn = makeIoBtn(
            isZh ? "✓ 确认导入并更新" : "✓ Confirm Import",
            "rgba(188,140,255,0.55)", "rgba(188,140,255,0.22)", "#e2c6ff"
        );
        confirmImportBtn.addEventListener("click", () => {
            const res = importIctimePlusDataFromJson(jsonTextarea.value);
            showStatus(res.ok, res.message);
            alert(res.message);
        });

        importBar.append(fileInput, importFileBtn, confirmImportBtn);
        ioCard.append(importBar, statusLine);
        host.appendChild(ioCard);

        const grid = document.createElement("div");
        grid.className = "ict-settings-grid";
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:8px;";

        const makeToggleRow = (labelText, checked, dataAttrKey, onChange) => {
            const row = document.createElement("label");
            row.style.cssText = "display:flex;align-items:center;gap:8px;cursor:pointer;font-size:11px;color:#c9d1d9;line-height:1.4;";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.checked = Boolean(checked);
            if (dataAttrKey) input.dataset[dataAttrKey] = "true";
            input.addEventListener("change", () => onChange(input.checked));
            const txt = document.createElement("span");
            txt.textContent = labelText;
            row.append(input, txt);
            return row;
        };

        // Card 1: Display & Panel
        const displayCard = makeSettingsCard(isZh ? "🖥️ 显示与悬浮窗" : "🖥️ Display & Panel");
        displayCard.appendChild(makeToggleRow(
            isZh ? "鼠标悬停自动显示详情面板" : "Automatically show detail panel",
            isAutoShowTimePanelEnabled(),
            "ictimeAutoShowTimePanel",
            (val) => setAutoShowTimePanelEnabled(val)
        ));

        const scaleRow = document.createElement("label");
        scaleRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#c9d1d9;";
        const scaleTxt = document.createElement("span");
        scaleTxt.textContent = isZh ? "详情面板缩放" : "Panel scale";
        const scaleSel = document.createElement("select");
        scaleSel.dataset.ictimeDetailPanelScale = "true";
        scaleSel.style.cssText = "min-width:92px;padding:3px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";
        for (let percent = 50; percent <= 150; percent += 10) {
            const opt = document.createElement("option");
            opt.value = String(percent);
            opt.textContent = `${percent}%`;
            scaleSel.appendChild(opt);
        }
        scaleSel.value = String(getDetailPanelScalePercent());
        scaleSel.addEventListener("change", () => setDetailPanelScalePercent(scaleSel.value));
        scaleRow.append(scaleTxt, scaleSel);
        displayCard.appendChild(scaleRow);

        if (typeof validCombatId === "function" && validCombatId(getCurrentCharacterId())) {
            displayCard.appendChild(makeToggleRow(
                "关闭原版战斗模拟悬浮窗",
                Boolean(state.hideCombatSimulation),
                "ictimeHideCombatSimulation",
                (val) => {
                    state.hideCombatSimulation = val;
                    saveTimeCalculatorData(false);
                    if (typeof refreshCombatSimulation === "function") refreshCombatSimulation();
                }
            ));
            const clearBtnBar = document.createElement("div");
            clearBtnBar.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;";
            const addClearBtn = (label, title, resetFn) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "ict-btn";
                btn.style.cssText = "font-size:11px;padding:3px 8px;";
                btn.textContent = label;
                btn.title = title;
                btn.addEventListener("click", async () => {
                    btn.disabled = true;
                    try {
                        await resetFn(null);
                        btn.textContent = "已" + label;
                    } catch {
                        btn.textContent = "清空失败";
                    }
                    setTimeout(() => { btn.disabled = false; btn.textContent = label; }, 1600);
                });
                clearBtnBar.appendChild(btn);
            };
            if (typeof updateCombatScrollHistory === "function") {
                addClearBtn("清空战斗卷轴价值", "清空此浏览器同服角色共用的历史最高省时", updateCombatScrollHistory);
            }
            if (typeof updateCombatTaskHistory === "function") {
                addClearBtn("清空战斗任务加速时间", "清空此浏览器同服所有角色按怪物记录的历史最高省时", updateCombatTaskHistory);
            }
            if (clearBtnBar.children.length > 0) displayCard.appendChild(clearBtnBar);
        }
        grid.appendChild(displayCard);

        // Card 2: Scrolls, Tasks & Gathering Credits
        const bonusCard = makeSettingsCard(isZh ? "📜 卷轴、任务与采集抵扣" : "📜 Scrolls, Tasks & Gathering Credits");
        const applyCalculationSettings = (changes) => {
            Object.assign(state, changes);
            saveTimeCalculatorData();
            if (isTestServer) clearCaches();
            rerenderTimeCalculatorPanel();
            hideIctimeDetailPanel();
            refreshOpenTooltips();
            updateBattleLootTimePanels();
            renderAlchemyTransmuteInference();
        };
        bonusCard.appendChild(makeToggleRow(
            isZh ? "美食卷轴常驻" : "Keep Gourmet Scroll active",
            isGourmetScrollPermanentEnabled(),
            "ictimeGourmetScrollPermanent",
            (val) => setGourmetScrollPermanentEnabled(val)
        ));
        bonusCard.appendChild(makeToggleRow(
            "宝石时间为 0（含太阳石在内的 7 种宝石时间计为 0，保留粉碎耗时）",
            Boolean(state.zeroGemTime),
            "ictimeZeroGemTime",
            (checked) => applyCalculationSettings({ zeroGemTime: checked })
        ));
        for (const [settingKey, labelText] of [
            [
                "newGatheringRareScrollCoverage",
                isZh ? "稀有卷轴常驻：永恒神圣奶牛、远古奥秘树、蜃景星云" : "Rare Scroll: Eternal Holy Cow, Ancient Arcane Tree & Mirage Nebula",
            ],
            [
                "newGatheringTaskCoverage",
                isZh ? "任务加成覆盖：永恒神圣奶牛、远古奥秘树、蜃景星云" : "Task bonuses: Eternal Holy Cow, Ancient Arcane Tree & Mirage Nebula",
            ],
        ]) {
            bonusCard.appendChild(makeToggleRow(labelText, state[settingKey], "", (checked) => {
                applyCalculationSettings({ [settingKey]: checked });
            }));
        }
        if (typeof GATHERING_BYPRODUCTS === "object" && GATHERING_BYPRODUCTS) {
            const creditTable = document.createElement("table");
            creditTable.style.cssText = "width:100%;border-spacing:0 4px;font-size:12px;color:#dde4f8;margin-top:6px;";
            const theadRow = creditTable.createTHead().insertRow();
            for (const [i, title] of ["材料", "溢出按0", "100级采集抵扣"].entries()) {
                const th = document.createElement("th");
                th.textContent = title;
                th.style.cssText = `color:#9ea9c6;font-weight:600;padding:0 4px 2px;text-align:${i === 0 ? "left" : "center"};`;
                theadRow.appendChild(th);
            }
            const tbody = creditTable.createTBody();
            for (const [itemHrid, entry] of Object.entries(GATHERING_BYPRODUCTS)) {
                const { raw, rawKey, processedKey } = entry;
                const overflowKey = OVERFLOW_ZERO_TIME_SETTING_BY_ITEM_HRID[raw];
                const name = getSafePanelItemName(raw);
                const product = getSafePanelItemName(PROCESSABLE_ITEM_MAP.get(raw));
                const target = getSafePanelItemName(itemHrid);
                const row = tbody.insertRow();
                const lblCell = row.insertCell();
                lblCell.textContent = name;
                lblCell.style.cssText = "padding:2px 4px;white-space:nowrap;";

                const ovCell = row.insertCell();
                ovCell.style.textAlign = "center";
                const ovInput = document.createElement("input");
                ovInput.type = "checkbox";
                ovInput.title = `所有配方中的${name}耗时按 0 计算`;
                ovCell.appendChild(ovInput);

                const modeCell = row.insertCell();
                const modeSel = document.createElement("select");
                modeSel.className = "ict-select";
                modeSel.style.cssText = "width:100%;padding:2px 6px;font-size:11px;";
                const fullOpt = new Option("全部抵扣", "full");
                modeSel.add(new Option("不抵扣", "none"));
                modeSel.add(new Option("仅加工抵扣", "processing"));
                modeSel.add(fullOpt);
                modeCell.appendChild(modeSel);

                const syncMode = () => {
                    ovInput.checked = Boolean(state[overflowKey]);
                    fullOpt.disabled = ovInput.checked;
                    const rawEnabled = typeof isRawByproductCreditEnabled === "function"
                        ? isRawByproductCreditEnabled(entry)
                        : (!ovInput.checked && Boolean(state[rawKey]));
                    modeSel.value = rawEnabled ? "full" : state[processedKey] ? "processing" : "none";
                    modeSel.title = ovInput.checked
                        ? `${name}已溢出，${target}最多只能抵扣${product}的加工耗时`
                        : `${target}全部抵扣时，剩余的${name}和加工出的${product}均按完整单价计算`;
                };
                ovInput.addEventListener("change", () => {
                    applyCalculationSettings({ [overflowKey]: ovInput.checked });
                    syncMode();
                });
                modeSel.addEventListener("change", () => {
                    const changes = {};
                    if (!ovInput.checked) changes[rawKey] = modeSel.value === "full";
                    if (modeSel.value !== "full") changes[processedKey] = modeSel.value === "processing";
                    applyCalculationSettings(changes);
                    syncMode();
                });
                syncMode();
            }
            bonusCard.appendChild(creditTable);
        }
        grid.appendChild(bonusCard);

        // Card 3: Labyrinth & Mirror of Protection (with Live Philosopher's Stone Route)
        const mirrorCard = makeSettingsCard(isZh ? "🌀 迷宫与保护之镜" : "🌀 Labyrinth & Mirror of Protection");
        const mirrorSettings = getMirrorTimeSettings();

        mirrorCard.appendChild(makeToggleRow(
            isZh ? "启用迷宫路线获取贤者之石（不开启时默认按转化来源计价）" : "Use Labyrinth route for Philosopher's Stone (default: transmute source)",
            mirrorSettings.useLabyrinthPhiloRoute,
            "ictimeMirrorUseLabyrinthPhilo",
            (checked) => {
                setMirrorTimeSettings({ ...getMirrorTimeSettings(), useLabyrinthPhiloRoute: checked });
            }
        ));

        const labGrid = document.createElement("div");
        labGrid.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;";
        const makeLabInput = (labelText, value, dataAttr, step, focusKey) => {
            const lbl = document.createElement("label");
            lbl.style.cssText = "display:flex;flex-direction:column;gap:4px;font-size:11px;color:#9aa4bf;";
            lbl.textContent = labelText;
            const inp = document.createElement("input");
            inp.type = "number";
            inp.min = "0";
            inp.step = step;
            inp.value = String(value || 0);
            inp.dataset[dataAttr] = "true";
            inp.dataset.ictimeFocusKey = focusKey;
            inp.style.cssText = "width:100%;box-sizing:border-box;padding:4px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#0d1117;color:#f0b429;font-weight:700;font-size:11px;";
            lbl.appendChild(inp);
            return { lbl, inp };
        };
        const hoursField = makeLabInput(isZh ? "迷宫总耗时（小时）" : "Labyrinth time (hours)", mirrorSettings.labyrinthHours, "ictimeMirrorLabyrinthHours", "0.01", "set-lab-hours");
        const floorField = makeLabInput(isZh ? "到达层数（≥7 通F7）" : "Reached floor", mirrorSettings.labyrinthFloor, "ictimeMirrorLabyrinthFloor", "1", "set-lab-floor");
        hoursField.inp.addEventListener("change", () => {
            setMirrorTimeSettings({ ...getMirrorTimeSettings(), labyrinthHours: hoursField.inp.value });
        });
        floorField.inp.addEventListener("change", () => {
            setMirrorTimeSettings({ ...getMirrorTimeSettings(), labyrinthFloor: floorField.inp.value });
        });
        labGrid.append(hoursField.lbl, floorField.lbl);
        mirrorCard.appendChild(labGrid);

        const philoRouteHint = document.createElement("div");
        philoRouteHint.style.cssText = "padding:7px 9px;border-radius:6px;background:rgba(88,166,255,0.08);border:1px solid rgba(88,166,255,0.22);font-size:11px;line-height:1.45;color:#cbd5e1;";
        const activePhiloPlan = typeof getFixedTransmutePlan === "function" ? getFixedTransmutePlan("/items/philosophers_stone") : null;
        if (activePhiloPlan?.routeKind === "labyrinth") {
            const runsHtml = Number.isFinite(activePhiloPlan.labyrinthRunsPerStone) && activePhiloPlan.labyrinthRunsPerStone > 0
                ? (isZh
                    ? ` · 需 <b style="color:#f0b429;">${fmtRcNum(activePhiloPlan.labyrinthRunsPerStone, 2)} 趟</b>迷宫`
                    : ` · <b style="color:#f0b429;">${fmtRcNum(activePhiloPlan.labyrinthRunsPerStone, 2)}</b> runs`)
                : "";
            philoRouteHint.innerHTML = isZh
                ? `<b style="color:#58a6ff;">🔮 贤者之石来路（路线 1 · 迷宫）</b>：${escapeRcHtml(activePhiloPlan.itemName)} 转化 · 约 <b style="color:#3fb950;">${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/个${runsHtml}（关闭开关或层数 &lt; 7 / 耗时设 0 将切到转化来源）`
                : `<b style="color:#58a6ff;">🔮 Philosopher's Stone (Route 1 · Labyrinth)</b>: ${escapeRcHtml(activePhiloPlan.itemName)} · <b style="color:#3fb950;">${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/ea${runsHtml}`;
        } else if (activePhiloPlan?.routeKind === "transmute_fallback") {
            const catLabel = activePhiloPlan.catalystItemHrid ? ` + ${getSafePanelItemName(activePhiloPlan.catalystItemHrid)}` : "";
            const reasonSuffix = !mirrorSettings.useLabyrinthPhiloRoute
                ? (isZh ? "（默认按转化来源；开启上方开关可切换为迷宫路线）" : " (default transmute source; toggle above for Labyrinth)")
                : (isZh ? "（迷宫层数需 ≥ 7 且耗时 &gt; 0 才生效）" : " (Labyrinth requires floor ≥ 7 & hours > 0)");
            philoRouteHint.innerHTML = isZh
                ? `<b style="color:#f5b74a;">🔮 贤者之石来路（路线 2 · 转化来源）</b>：${escapeRcHtml(activePhiloPlan.itemName)}${escapeRcHtml(catLabel)} 转化 · 约 <b style="color:#3fb950;">${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/个${reasonSuffix}`
                : `<b style="color:#f5b74a;">🔮 Philosopher's Stone (Route 2 · Transmute Source)</b>: ${escapeRcHtml(activePhiloPlan.itemName)}${escapeRcHtml(catLabel)} · <b style="color:#3fb950;">${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/ea${reasonSuffix}`;
        } else {
            philoRouteHint.textContent = isZh
                ? "🔮 贤者之石当前暂无可用路径（请检查迷宫配置或生活/炼金数据）"
                : "🔮 Philosopher's Stone route currently unavailable";
        }
        mirrorCard.appendChild(philoRouteHint);
        grid.appendChild(mirrorCard);

        host.appendChild(grid);
    }
