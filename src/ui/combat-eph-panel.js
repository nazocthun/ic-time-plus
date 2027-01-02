    // =========================================================================
    // [ICTime-Mod] Combat Zone EPH Panel UI
    // Placed right BEFORE the Rare Transmutation Chain tab inside Time Calc.
    // - Enforces exact maxPartySize (1P for single monsters, 1-3P for planets)
    // - Global & per-zone combat consumables (foods & drinks) time accounting
    // =========================================================================
    const combatEphUiState = {
        activeView: "zones", // "zones" | "drops"
        zoneScope: "all", // "all" | "active"
        searchQuery: "",
        showManualDefaults: false,
        showAllPartyRows: false,
        expandedPlanets: new Set(),
        expandedPartyZones: new Set(),
        expandedConsumableKey: "", // "${zoneHrid}:1:${tier}" or "${zoneHrid}:2" or "${zoneHrid}:3"
        dropSearchQuery: "",
        dropPartyFilter: "all", // "all" | "1p" | "party"
        dropSortKey: "time", // "time" | "dph" | "zone"
        clearConfirmPending: false,
        _liveProgressUpdater: null,
    };

    function ensureCombatPanelStyles() {
        if (typeof document === "undefined" || document.getElementById("ictime-mod-ui-styles")) return;
        const style = document.createElement("style");
        style.id = "ictime-mod-ui-styles";
        style.textContent = `
            .ictime-combat-eph-panel, .ictime-rare-chain-panel, .ictime-timecalc-panel, .ictime-settings-panel, .ictime-enhancing-calc-panel, .ictime-essence-panel {
                font-variant-numeric: tabular-nums;
            }
            .ictime-combat-eph-panel input:focus,
            .ictime-combat-eph-panel select:focus,
            .ictime-rare-chain-panel input:focus,
            .ictime-rare-chain-panel select:focus,
            .ictime-timecalc-panel input:focus,
            .ictime-timecalc-panel select:focus,
            .ictime-timecalc-panel textarea:focus,
            .ictime-settings-panel input:focus,
            .ictime-settings-panel select:focus,
            .ictime-enhancing-calc-panel input:focus,
            .ictime-enhancing-calc-panel select:focus,
            .ictime-essence-panel input:focus,
            .ictime-essence-panel select:focus {
                outline: none;
                border-color: #58a6ff !important;
                box-shadow: 0 0 0 2px rgba(88, 166, 255, 0.16);
            }
            .ict-card {
                background: #171b2b;
                border: 1px solid rgba(255, 255, 255, 0.10);
                border-radius: 8px;
                padding: 10px 12px;
            }
            .ict-card-sim {
                background: linear-gradient(180deg, rgba(88,166,255,0.06) 0%, #171b2b 100%);
                border-color: rgba(88, 166, 255, 0.30);
            }
            .ict-zone-card {
                background: #151929;
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 8px;
                padding: 8px 10px;
                display: flex;
                flex-direction: column;
                gap: 6px;
                transition: border-color 0.12s, background 0.12s;
            }
            .ict-zone-card:hover {
                border-color: rgba(255, 255, 255, 0.18);
            }
            .ict-zone-card.is-active {
                background: rgba(63, 185, 80, 0.05);
                border-color: rgba(63, 185, 80, 0.28);
            }
            .ict-seg {
                display: inline-flex;
                background: #0e111b;
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 6px;
                padding: 2px;
                gap: 2px;
            }
            .ict-seg-btn {
                padding: 4px 10px;
                border: none;
                border-radius: 4px;
                cursor: pointer;
                font-size: 11px;
                font-weight: 600;
                background: transparent;
                color: #9aa4bf;
                transition: background 0.12s, color 0.12s;
            }
            .ict-seg-btn:hover {
                color: #e6edf3;
                background: rgba(255, 255, 255, 0.05);
            }
            .ict-seg-btn.is-active {
                background: #58a6ff;
                color: #0d1117;
            }
            .ict-scroll::-webkit-scrollbar {
                width: 6px;
                height: 6px;
            }
            .ict-scroll::-webkit-scrollbar-thumb {
                background: rgba(255, 255, 255, 0.16);
                border-radius: 3px;
            }
            .ict-scroll::-webkit-scrollbar-track {
                background: transparent;
            }
            .ict-table {
                width: 100%;
                border-collapse: collapse;
                font-size: 11px;
            }
            .ict-table thead th {
                position: sticky;
                top: 0;
                z-index: 1;
                background: #141827;
                color: #9aa4bf;
                font-weight: 600;
                padding: 6px 5px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.12);
            }
            .ict-table tbody tr {
                border-bottom: 1px solid rgba(255, 255, 255, 0.05);
            }
            .ict-table tbody tr:hover {
                background: rgba(255, 255, 255, 0.03);
            }
            .ict-drop-chip {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 1px 6px;
                border-radius: 4px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                font-size: 10px;
                color: #c9d1d9;
                white-space: nowrap;
            }
            .ict-search-wrap {
                position: relative;
                display: inline-flex;
                align-items: center;
            }
            .ict-search-clear {
                position: absolute;
                right: 4px;
                top: 50%;
                transform: translateY(-50%);
                width: 16px;
                height: 16px;
                border: none;
                border-radius: 50%;
                background: rgba(255, 255, 255, 0.08);
                color: #9aa4bf;
                font-size: 12px;
                line-height: 1;
                cursor: pointer;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 0;
            }
            .ict-search-clear:hover {
                background: rgba(255, 255, 255, 0.2);
                color: #fff;
            }
            .ict-planet-group {
                display: flex;
                flex-direction: column;
                gap: 5px;
            }
            .ict-planet-children {
                margin-left: 14px;
                padding-left: 10px;
                border-left: 2px solid rgba(88, 166, 255, 0.28);
                display: flex;
                flex-direction: column;
                gap: 5px;
            }
            .ict-zone-card.is-child {
                background: #121625;
                padding: 6px 9px;
            }
            .ict-root-container {
                container-type: inline-size;
                container-name: ictime-root;
                box-sizing: border-box;
                max-width: 100%;
            }
            .ict-root-container *, .ict-root-container *::before, .ict-root-container *::after {
                box-sizing: border-box;
            }
            .ict-table-wrap {
                width: 100%;
                max-width: 100%;
                overflow-x: auto;
                -webkit-overflow-scrolling: touch;
                border-radius: 6px;
            }
            .ict-table-wrap .ict-table th:first-child,
            .ict-table-wrap .ict-table td:first-child {
                position: sticky;
                left: 0;
                z-index: 2;
            }
            .ict-table-wrap .ict-table thead th:first-child {
                z-index: 3;
                background: #141827;
                box-shadow: 2px 0 6px rgba(0, 0, 0, 0.35);
            }
            .ict-table-wrap .ict-table tbody td:first-child {
                background: #171b2b;
                box-shadow: 2px 0 6px rgba(0, 0, 0, 0.28);
            }
            .ict-table-wrap .ict-table tbody tr:hover td:first-child {
                background: #1e2438;
            }
            .ict-table-wrap .ict-table tbody tr.is-best-row td:first-child {
                background: #182b24;
            }
            .ict-table-wrap .ict-table tbody tr.is-active-row td:first-child {
                background: #18253a;
            }
            @container ictime-root (max-width: 540px) {
                .ict-topbar {
                    gap: 6px !important;
                    margin-bottom: 8px !important;
                    padding-bottom: 6px !important;
                }
                .ict-topbar .ict-seg {
                    display: grid !important;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    width: 100%;
                    gap: 3px;
                    padding: 3px;
                }
                .ict-topbar .ict-seg-btn {
                    font-size: 11px !important;
                    padding: 6px 4px !important;
                    text-align: center;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ict-card {
                    padding: 8px 9px !important;
                }
                .ict-zone-card {
                    padding: 7px 8px !important;
                }
                .ict-seg-btn {
                    padding: 4px 7px;
                    font-size: 11px;
                }
                .ict-table {
                    font-size: 10.5px !important;
                }
                .ict-table thead th {
                    padding: 5px 4px !important;
                    font-size: 10px !important;
                }
                .ict-table tbody td {
                    padding: 5px 4px !important;
                }
                .ict-table-wrap .ict-table th:first-child,
                .ict-table-wrap .ict-table td:first-child {
                    max-width: 136px;
                    white-space: normal !important;
                    word-break: break-word;
                    line-height: 1.3;
                }
                .ict-col-wide {
                    display: none !important;
                }
                .ict-kpi-grid {
                    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
                    gap: 6px !important;
                }
                .ict-kpi-val {
                    font-size: 15px !important;
                }
                .ict-enh-top-grid,
                .ict-settings-grid {
                    grid-template-columns: minmax(0, 1fr) !important;
                }
            }
            @media (max-width: 540px) {
                .ict-topbar .ict-seg {
                    display: grid !important;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    width: 100%;
                }
                .ict-col-wide {
                    display: none !important;
                }
            }
        `;
        (document.head || document.documentElement)?.appendChild(style);
    }

    let _spriteDiscoveryInFlight = false;

    function discoverSpriteBaseHref(spriteName) {
        if (!spriteName) return "";
        const cached = state.discoveredSpriteBaseMap?.get?.(spriteName);
        if (cached) return cached;

        if (typeof getSpriteBaseHref === "function") {
            const domFound = getSpriteBaseHref(spriteName);
            if (domFound && domFound.includes(`${spriteName}_sprite.`)) {
                state.discoveredSpriteBaseMap?.set?.(spriteName, domFound);
                return domFound;
            }
        }

        if (typeof performance !== "undefined" && typeof performance.getEntriesByType === "function") {
            const entries = performance.getEntriesByType("resource") || [];
            for (let i = 0; i < entries.length; i += 1) {
                const name = String(entries[i]?.name || "");
                if (name.includes(`${spriteName}_sprite.`) && name.endsWith(".svg")) {
                    state.discoveredSpriteBaseMap?.set?.(spriteName, name);
                    return name;
                }
            }
        }

        if (!_spriteDiscoveryInFlight && typeof fetch === "function" && typeof document !== "undefined") {
            _spriteDiscoveryInFlight = true;
            const urlSet = new Set();
            for (const node of document.querySelectorAll("script[src]")) {
                if (node.src && node.src.startsWith(location.origin) && node.src.endsWith(".js")) {
                    urlSet.add(node.src);
                }
            }
            if (typeof performance !== "undefined" && typeof performance.getEntriesByType === "function") {
                for (const entry of performance.getEntriesByType("resource") || []) {
                    const u = String(entry?.name || "");
                    if (u.startsWith(location.origin) && u.includes("/static/js/") && u.endsWith(".js")) {
                        urlSet.add(u);
                    }
                }
            }
            const scriptUrls = Array.from(urlSet);
            (async () => {
                let foundAny = false;
                try {
                    const spriteRegex = /(?:^|["'`(\s])(\/?static\/media\/(combat_monsters|actions|items|skills|misc)_sprite\.[a-zA-Z0-9_-]+\.svg)/g;
                    for (const src of scriptUrls) {
                        if (state.discoveredSpriteBaseMap?.has("combat_monsters") && state.discoveredSpriteBaseMap?.has("actions")) break;
                        try {
                            const res = await fetch(src, { credentials: "same-origin", cache: "force-cache" });
                            if (!res.ok) continue;
                            const text = await res.text();
                            if (!text.includes("_sprite.")) continue;
                            spriteRegex.lastIndex = 0;
                            let m;
                            while ((m = spriteRegex.exec(text))) {
                                const rawPath = m[1];
                                const spriteKey = m[2];
                                if (spriteKey && rawPath && !state.discoveredSpriteBaseMap?.has(spriteKey)) {
                                    const normPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
                                    state.discoveredSpriteBaseMap?.set(spriteKey, `${location.origin}${normPath}`);
                                    foundAny = true;
                                }
                            }
                        } catch (_e) { /* ignore */ }
                    }
                } finally {
                    _spriteDiscoveryInFlight = false;
                    if (foundAny) {
                        const cPanel = document.querySelector(".ictime-combat-eph-panel");
                        if (cPanel?.isConnected && typeof renderCombatEphSubPanel === "function") renderCombatEphSubPanel(cPanel);
                        const ePanel = document.querySelector(".ictime-essence-panel");
                        if (ePanel?.parentElement?.isConnected && typeof renderEssenceSourceSubPanel === "function") renderEssenceSourceSubPanel(ePanel.parentElement);
                        const rPanel = document.querySelector(".ictime-rare-chain-panel");
                        if (rPanel?.isConnected && typeof renderRareChainSubPanel === "function") renderRareChainSubPanel(rPanel);
                    }
                }
            })();
        }

        if (typeof getSpriteBaseHref === "function") {
            const fallback = getSpriteBaseHref(spriteName);
            if (fallback) return fallback;
        }
        return "";
    }

    function makeGameIconHtml(href, size = 14) {
        if (!href) return "";
        const safeHref = typeof escapeRcHtml === "function" ? escapeRcHtml(href) : href;
        return `<svg width="${size}" height="${size}" style="display:inline-block;vertical-align:-2px;flex-shrink:0;"><use href="${safeHref}" xlink:href="${safeHref}"></use></svg>`;
    }

    function itemIconHtml(itemHrid, size = 14) {
        if (!itemHrid || typeof getIconHrefByItemHrid !== "function") return "";
        return makeGameIconHtml(getIconHrefByItemHrid(itemHrid), size);
    }

    function skillIconHtml(skillKey, size = 14) {
        if (!skillKey || typeof getIconHrefByTimeShareSkill !== "function") return "";
        return makeGameIconHtml(getIconHrefByTimeShareSkill(skillKey), size);
    }

    function getCombatZoneIconHref(zoneHrid, zoneAction = null) {
        const act = zoneAction || state.actionDetailMap?.[zoneHrid] || null;
        const zoneId = String(zoneHrid || act?.hrid || "").split("/").pop();
        const fi = act?.combatZoneInfo?.fightInfo;
        const spawns = Array.isArray(fi?.randomSpawnInfo?.spawns) ? fi.randomSpawnInfo.spawns : [];
        const bosses = Array.isArray(fi?.bossSpawns) ? fi.bossSpawns : [];
        const isSingleMonster = spawns.length === 1 && bosses.length === 0;
        const primaryMonsterHrid = isSingleMonster
            ? spawns[0]?.combatMonsterHrid
            : (bosses[0]?.combatMonsterHrid || spawns[spawns.length - 1]?.combatMonsterHrid || spawns[0]?.combatMonsterHrid || "");
        const primaryMonsterId = String(primaryMonsterHrid || "").split("/").pop();

        const monsterSprite = discoverSpriteBaseHref("combat_monsters");
        const actionsSprite = discoverSpriteBaseHref("actions");

        if (isSingleMonster) {
            if (monsterSprite && primaryMonsterId) return `${monsterSprite}#${primaryMonsterId}`;
        } else {
            if (actionsSprite && zoneId) return `${actionsSprite}#${zoneId}`;
            if (monsterSprite && primaryMonsterId) return `${monsterSprite}#${primaryMonsterId}`;
        }
        return typeof getIconHrefByTimeShareSkill === "function" ? getIconHrefByTimeShareSkill("combat") : "";
    }

    function getCombatZoneIconHtml(zoneHrid, zoneAction = null, size = 15) {
        return makeGameIconHtml(getCombatZoneIconHref(zoneHrid, zoneAction), size);
    }

    function createCombatZoneIconEl(zoneHrid, zoneAction = null, size = 16) {
        const href = getCombatZoneIconHref(zoneHrid, zoneAction);
        if (!href || typeof createIconSvg !== "function") return null;
        const wrap = document.createElement("span");
        wrap.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;flex-shrink:0;`;
        wrap.appendChild(createIconSvg(href, size));
        return wrap;
    }

    let _zoneSigDropsMonsterMapRef = null;
    const _zoneSigDropsCache = new Map();

    function isPureCombatDropItem(itemHrid) {
        if (!itemHrid || itemHrid === "/items/coin") return false;
        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) return false;
        if (GEM_ITEM_HRIDS.has(itemHrid) || itemHrid === SUNSTONE_HRID) return false;
        if (typeof LOOT_CONTAINER_HRIDS !== "undefined" && LOOT_CONTAINER_HRIDS.has(itemHrid)) return false;
        if (typeof CRATE_MIRROR_SOURCE_HRIDS !== "undefined" && CRATE_MIRROR_SOURCE_HRIDS.has(itemHrid)) return false;
        if (typeof findActionForItem === "function" && findActionForItem(itemHrid)) return false;
        return true;
    }

    function getZoneSignatureDropNames(zoneAction) {
        const monsters = state.cachedInitClientData?.combatMonsterDetailMap;
        if (!monsters || !zoneAction?.hrid) return [];
        if (monsters !== _zoneSigDropsMonsterMapRef) {
            _zoneSigDropsCache.clear();
            _zoneSigDropsMonsterMapRef = monsters;
        }
        if (_zoneSigDropsCache.has(zoneAction.hrid)) {
            return _zoneSigDropsCache.get(zoneAction.hrid);
        }
        const expectedMonsters = computeZoneExpectedMonstersPerEncounter(zoneAction);
        const itemSet = new Set();
        for (const mHrid of expectedMonsters.keys()) {
            const m = monsters[mHrid];
            if (!m) continue;
            for (const d of [...(m.dropTable || []), ...(m.rareDropTable || [])]) {
                if (isPureCombatDropItem(d.itemHrid)) itemSet.add(d.itemHrid);
            }
        }
        const list = Array.from(itemSet);
        _zoneSigDropsCache.set(zoneAction.hrid, list);
        return list;
    }

    function buildConsumableEditorWidget({ list, onChange, host, showImportDrinks = false, titleHtml = "" }) {
        const box = document.createElement("div");
        box.style.cssText = "display:flex;flex-direction:column;gap:6px;";

        const drinkCount = list.filter((x) => getCombatConsumableKind(x.itemHrid) === "drink").length;
        const foodCount = list.filter((x) => getCombatConsumableKind(x.itemHrid) === "food").length;
        const existingSet = new Set(list.map((x) => x.itemHrid));

        const headerLine = document.createElement("div");
        headerLine.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;";
        if (titleHtml) {
            const t = document.createElement("div");
            t.innerHTML = titleHtml;
            headerLine.appendChild(t);
        }
        const quotaBadge = document.createElement("span");
        quotaBadge.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;";
        quotaBadge.innerHTML = `${itemIconHtml("/items/lucky_coffee", 13)} <strong style="color:${drinkCount >= MAX_COMBAT_DRINK_SLOTS ? "#ffb36b" : "#c9d1d9"};">${drinkCount}/${MAX_COMBAT_DRINK_SLOTS}</strong> · ${itemIconHtml("/items/spaceberry_cake", 13)} <strong style="color:${foodCount >= MAX_COMBAT_FOOD_SLOTS ? "#ffb36b" : "#c9d1d9"};">${foodCount}/${MAX_COMBAT_FOOD_SLOTS}</strong>`;
        headerLine.appendChild(quotaBadge);
        box.appendChild(headerLine);

        const consInfo = computeCombatConsumablesSecondsPerHour(list);
        const allOptions = getCombatConsumableOptions();

        // Add row: search + dropdown + perHour + Add button + optional Import Combat Drinks & Foods
        const addRow = document.createElement("div");
        addRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

        const filterInp = document.createElement("input");
        filterInp.type = "text";
        filterInp.placeholder = isZh ? "搜食物/饮料..." : "Search food/drink...";
        filterInp.style.cssText = "width:120px;padding:3px 6px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";

        const sel = document.createElement("select");
        sel.style.cssText = "flex:1;min-width:150px;padding:3px 6px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";

        const perHrInp = document.createElement("input");
        perHrInp.type = "number";
        perHrInp.min = "0";
        perHrInp.step = "1";
        perHrInp.value = "12";
        perHrInp.title = isZh ? "每小时消耗数量（饮料默认 12 次/时，食物冷却上限 60 次/时，可按实际调整）" : "Consumed per hour";
        perHrInp.style.cssText = "width:60px;padding:3px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#f0b429;font-size:11px;text-align:right;";

        const perHrUnit = document.createElement("span");
        perHrUnit.textContent = isZh ? "次/时" : "/hr";
        perHrUnit.style.cssText = "color:#9aa4bf;font-size:11px;";

        const addBtn = document.createElement("button");
        addBtn.type = "button";

        const limitHint = document.createElement("div");
        limitHint.style.cssText = "font-size:11px;color:#ffb36b;display:none;";

        function syncAddButtonState() {
            const hrid = sel.value;
            const kind = getCombatConsumableKind(hrid);
            const alreadyIn = existingSet.has(hrid);
            const fullDrink = !alreadyIn && kind === "drink" && drinkCount >= MAX_COMBAT_DRINK_SLOTS;
            const fullFood = !alreadyIn && kind === "food" && foodCount >= MAX_COMBAT_FOOD_SLOTS;
            const blocked = fullDrink || fullFood;

            addBtn.disabled = blocked;
            addBtn.textContent = alreadyIn ? (isZh ? "更新次数" : "Update") : (isZh ? "+ 添加" : "+ Add");
            addBtn.style.cssText = blocked
                ? "padding:3px 9px;border-radius:4px;border:1px solid rgba(255,255,255,0.12);background:#1a1d2a;color:#6e7681;cursor:not-allowed;font-size:11px;"
                : "padding:3px 9px;border-radius:4px;border:1px solid rgba(88,166,255,0.45);background:rgba(88,166,255,0.16);color:#79b8ff;cursor:pointer;font-size:11px;font-weight:600;";

            if (fullDrink) {
                limitHint.textContent = isZh ? "饮料已达上限（最多 3 种），请先删除一个再添加" : "Max 3 drinks reached. Remove one first.";
                limitHint.style.display = "block";
            } else if (fullFood) {
                limitHint.textContent = isZh ? "食物已达上限（最多 3 种），请先删除一个再添加" : "Max 3 foods reached. Remove one first.";
                limitHint.style.display = "block";
            } else {
                limitHint.style.display = "none";
            }
        }

        function populateSel(q) {
            sel.replaceChildren();
            const low = String(q || "").trim().toLowerCase();
            let count = 0;
            for (const opt of allOptions) {
                const zh = getSafePanelItemName(opt.itemHrid);
                const en = state.itemDetailMap?.[opt.itemHrid]?.name || opt.itemHrid;
                if (low && !zh.toLowerCase().includes(low) && !en.toLowerCase().includes(low) && !opt.itemHrid.includes(low)) {
                    continue;
                }
                const el = document.createElement("option");
                el.value = opt.itemHrid;
                el.textContent = `${opt.kind === "drink" ? (isZh ? "[饮] " : "[D] ") : (isZh ? "[食] " : "[F] ")}${zh}`;
                sel.appendChild(el);
                count += 1;
                if (count >= 80) break;
            }
            syncAddButtonState();
        }
        populateSel("");
        const filterDebounced = bindImeDebouncedInput(filterInp, (val) => populateSel(val), 200);
        const filterWrap = wrapClearableSearchInput(filterInp, {
            debouncedHandle: filterDebounced,
            wrapperCss: "width:128px;",
            onClear: () => populateSel(""),
        });
        sel.addEventListener("change", () => {
            const kind = getCombatConsumableKind(sel.value);
            const curEx = list.find((x) => x.itemHrid === sel.value);
            if (curEx) perHrInp.value = String(curEx.perHour);
            else perHrInp.value = kind === "food" ? "60" : "12";
            syncAddButtonState();
        });

        addBtn.addEventListener("click", () => {
            const hrid = sel.value;
            const ph = Math.max(0, Number(perHrInp.value || 0));
            if (!hrid || !(ph > 0)) return;
            const kind = getCombatConsumableKind(hrid);
            const next = list.slice();
            const existing = next.find((x) => x.itemHrid === hrid);
            if (existing) {
                existing.perHour = ph;
            } else {
                if (kind === "drink" && drinkCount >= MAX_COMBAT_DRINK_SLOTS) return;
                if (kind === "food" && foodCount >= MAX_COMBAT_FOOD_SLOTS) return;
                next.push({ itemHrid: hrid, perHour: ph });
            }
            onChange(normalizeConsumableList(next));
            renderCombatEphSubPanel(host);
        });

        addRow.append(filterWrap || filterInp, sel, perHrInp, perHrUnit, addBtn);

        if (showImportDrinks) {
            const impBtn = document.createElement("button");
            impBtn.type = "button";
            impBtn.textContent = isZh ? "导入当前饮料与食物" : "Import Drinks & Foods";
            impBtn.title = isZh ? "读取当前角色装备的战斗饮料槽（最多3）与食物槽（最多3）" : "Import currently equipped combat drinks (max 3) & foods (max 3)";
            impBtn.style.cssText = "padding:3px 8px;border-radius:4px;border:1px solid rgba(63,185,80,0.45);background:rgba(63,185,80,0.12);color:#aff5b4;cursor:pointer;font-size:11px;";
            impBtn.addEventListener("click", () => {
                if (typeof hydrateFromReactState === "function") {
                    hydrateFromReactState({ refreshTooltips: false });
                }
                const equipped = getEquippedCombatConsumableEntries();
                if (!equipped.length) {
                    limitHint.textContent = isZh ? "未检测到当前装备的战斗饮料或食物槽" : "No equipped combat drinks or foods found";
                    limitHint.style.display = "block";
                    return;
                }
                // Replace slots cleanly with currently equipped combat drinks & foods (respecting 3+3 cap)
                onChange(normalizeConsumableList(equipped));
                renderCombatEphSubPanel(host);
            });
            addRow.appendChild(impBtn);
        }
        box.appendChild(addRow);
        box.appendChild(limitHint);

        // Current configured consumable pills/rows
        if (list.length > 0) {
            const rowMap = new Map(consInfo.rows.map((r) => [r.itemHrid, r]));
            const listWrap = document.createElement("div");
            listWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
            for (let idx = 0; idx < list.length; idx += 1) {
                const entry = list[idx];
                const info = rowMap.get(entry.itemHrid);
                const chip = document.createElement("div");
                chip.style.cssText = "display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:5px;background:#121624;border:1px solid rgba(255,255,255,0.14);font-size:11px;";

                const nameEl = document.createElement("span");
                nameEl.textContent = getSafePanelItemName(entry.itemHrid);
                nameEl.style.fontWeight = "600";

                const qInp = document.createElement("input");
                qInp.type = "number";
                qInp.min = "0";
                qInp.step = "0.5";
                qInp.value = String(entry.perHour);
                qInp.style.cssText = "width:52px;padding:1px 4px;border-radius:3px;border:1px solid rgba(255,255,255,0.18);background:#0d1117;color:#f0b429;font-size:11px;text-align:right;";
                qInp.addEventListener("change", () => {
                    const next = list.slice();
                    const val = Math.max(0, Number(qInp.value || 0));
                    if (val > 0) next[idx] = { itemHrid: entry.itemHrid, perHour: val };
                    else next.splice(idx, 1);
                    onChange(next);
                    renderCombatEphSubPanel(host);
                });

                const costSpan = document.createElement("span");
                costSpan.style.cssText = "color:#3fb950;font-size:10px;";
                costSpan.textContent = info && info.secondsPerHour > 0
                    ? `/h (+${formatAutoDuration(info.secondsPerHour)})`
                    : (isZh ? "/h (工时0)" : "/h (0s)");

                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.textContent = "×";
                delBtn.style.cssText = "border:none;background:transparent;color:#ff9492;cursor:pointer;font-size:13px;padding:0 2px;line-height:1;";
                delBtn.addEventListener("click", () => {
                    const next = list.slice();
                    next.splice(idx, 1);
                    onChange(next);
                    renderCombatEphSubPanel(host);
                });

                chip.append(nameEl, qInp, costSpan, delBtn);
                listWrap.appendChild(chip);
            }
            box.appendChild(listWrap);
        }

        const sumLine = document.createElement("div");
        sumLine.style.cssText = "font-size:11px;color:#9aa4bf;";
        sumLine.innerHTML = consInfo.totalSeconds > 0
            ? (isZh
                ? `每挂机 1 小时折合总工时 = 1h + 消耗品 <strong style="color:#bc8cff;">${formatAutoDuration(consInfo.totalSeconds)}</strong> = <strong style="color:#3fb950;">${formatAutoDuration(3600 + consInfo.totalSeconds)}</strong>`
                : `Effective hour cost = 1h + consumables <strong style="color:#bc8cff;">${formatAutoDuration(consInfo.totalSeconds)}</strong> = <strong style="color:#3fb950;">${formatAutoDuration(3600 + consInfo.totalSeconds)}</strong>`)
            : (isZh ? "当前未配置消耗品（每挂机 1 小时按 1h 计算）" : "No consumables configured (1h per combat hour)");
        box.appendChild(sumLine);

        return box;
    }

    function renderCombatEphSubPanel(host) {
        runWithPreservedScroll(host, () => renderCombatEphSubPanelInner(host));
    }

    function computeZoneHeaderBestDrops(zoneAction, zoneEntry, globalConsSec) {
        const bestMap = computeZoneBestDropsForParty1(zoneAction, zoneEntry?.parties?.["1"], globalConsSec);
        const result = new Map();
        for (const [itemHrid, info] of bestMap.entries()) {
            result.set(itemHrid, { ...info, partySize: 1 });
        }
        const maxPartySize = getZoneMaxPartySize(zoneAction);
        const maxDifficulty = Math.max(0, Number(zoneAction.maxDifficulty || 0));
        if (maxPartySize > 1) {
            for (let pSize = 2; pSize <= maxPartySize; pSize += 1) {
                const pCfg = zoneEntry?.parties?.[String(pSize)];
                const pEph = Number(pCfg?.eph || 0);
                if (!(pEph > 0)) continue;
                const pTier = Math.max(0, Math.min(maxDifficulty, Math.floor(Number(pCfg.tier || 0))));
                const pConsSec = Array.isArray(pCfg.consumables)
                    ? computeCombatConsumablesSecondsPerHour(pCfg.consumables).totalSeconds
                    : Number(globalConsSec || 0);
                const pEffHourSec = 3600 + pConsSec;
                const dphMap = computeZoneExpectedDropsPerHour(zoneAction, { eph: pEph, tier: pTier, partySize: pSize });
                for (const [itemHrid, dph] of dphMap.entries()) {
                    if (!(dph > 0)) continue;
                    const secondsPerItem = pEffHourSec / dph;
                    const prev = result.get(itemHrid);
                    if (!prev || secondsPerItem < prev.secondsPerItem) {
                        result.set(itemHrid, { dph, secondsPerItem, tier: pTier, partySize: pSize, loadoutName: "" });
                    }
                }
            }
        }
        return result;
    }

    function renderCombatEphSubPanelInner(host) {
        ensureCombatPanelStyles();
        host.replaceChildren();
        host.className = "ictime-combat-eph-panel";
        host.style.cssText = "display:flex;flex-direction:column;gap:8px;color:#e6edf3;font-size:12px;";

        loadCombatEphConfig();
        const zones = getAllNonDungeonCombatZones();
        if (!zones.length || !state.cachedInitClientData?.combatMonsterDetailMap) {
            const msg = document.createElement("div");
            msg.textContent = isZh ? "等待战斗地图与怪物数据加载..." : "Waiting for combat zone & monster data...";
            msg.style.padding = "16px";
            host.appendChild(msg);
            return;
        }

        const globalConsSec = computeCombatConsumablesSecondsPerHour(combatEphState.globalConsumables).totalSeconds;
        const bestMap = getCombatDropTimeMap();
        const activeDrops = Array.from(bestMap.values())
            .filter((p) => isPureCombatDropItem(p.itemHrid));
        const activeZoneCount = zones.filter((z) => hasAnyActiveZoneEph(z.hrid, z.maxPartySize)).length;
        const mainPlanetCount = zones.filter((z) => z.isMainPlanet).length;

        // =====================================================================
        // 1. Primary Hero Card: Auto Combat Simulator (Multi-Loadout · 1P T0-T5)
        // =====================================================================
        const simCard = document.createElement("div");
        simCard.className = "ict-card ict-card-sim";
        simCard.style.cssText = "display:flex;flex-direction:column;gap:7px;";

        const simSources = typeof getAvailableCombatSimSources === "function" ? getAvailableCombatSimSources() : [];
        const validSourceIds = new Set(simSources.map((s) => s.id));
        let selectedSourceSet = new Set((combatEphState.simSelectedSources || ["__equipped__"]).filter((id) => validSourceIds.has(id)));
        if (selectedSourceSet.size === 0 && simSources.length > 0) {
            selectedSourceSet = new Set([simSources[0].id]);
        }

        async function triggerBatchSim(targetZones) {
            if (combatSimRunState.running) return;
            const zoneSpecs = targetZones.map((z) => ({
                zoneHrid: z.hrid,
                zoneName: z.displayName,
                maxPartySize: z.maxPartySize,
                maxTier: Math.min(MAX_COMBAT_DIFFICULTY_TIER, z.maxDifficulty),
            }));
            if (zoneSpecs.length === 0) return;
            combatSimRunState.lastSummaryText = "";
            setTimeout(() => renderCombatEphSubPanel(host), 0);
            try {
                await runCombatSimForZones({
                    zoneSpecs,
                    sourceIds: Array.from(selectedSourceSet),
                    simHours: combatEphState.simHours || 24,
                    optMode: combatEphState.simOptMode || "ironcow_time",
                    maxDeathsPerHour: combatEphState.simMaxDeathsPerHour ?? 0,
                    onProgress: () => combatEphUiState._liveProgressUpdater?.(),
                });
            } catch (err) {
                combatSimRunState.lastSummaryText = `⚠️ ${err?.message || String(err)}`;
            }
            if (host?.isConnected) renderCombatEphSubPanel(host);
        }

        async function triggerPartyBatchSim(targetZones) {
            if (combatSimRunState.running) return;
            if (typeof runCurrentPartyCombatSim !== "function") return;
            const zoneSpecs = targetZones.map((z) => ({
                zoneHrid: z.hrid,
                zoneName: z.displayName,
                maxPartySize: z.maxPartySize,
                maxTier: Math.min(MAX_COMBAT_DIFFICULTY_TIER, z.maxDifficulty),
            }));
            if (zoneSpecs.length === 0) return;
            combatSimRunState.lastSummaryText = "";
            setTimeout(() => renderCombatEphSubPanel(host), 0);
            try {
                await runCurrentPartyCombatSim({
                    zoneSpecs,
                    simHours: combatEphState.simHours || 24,
                    optMode: combatEphState.simOptMode || "ironcow_time",
                    maxDeathsPerHour: combatEphState.simMaxDeathsPerHour ?? 0,
                    onProgress: () => combatEphUiState._liveProgressUpdater?.(),
                });
            } catch (err) {
                combatSimRunState.lastSummaryText = `⚠️ ${err?.message || String(err)}`;
            }
            if (host?.isConnected) renderCombatEphSubPanel(host);
        }

        const simHeaderRow = document.createElement("div");
        simHeaderRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const liveSimBuffs = typeof getLiveAutoCombatDropBuffs === "function"
            ? getLiveAutoCombatDropBuffs(combatEphState.globalConsumables)
            : { dropRatePct: 0, dropQtyPct: 0, rareFindPct: 0, communityDropQtyPct: 0, drinkDropRatePct: 0 };
        const eqCombatDrinks = typeof getEquippedCombatConsumableEntries === "function"
            ? getEquippedCombatConsumableEntries().filter((e) => getCombatConsumableKind(e.itemHrid) === "drink")
            : [];
        const hasLuckyEquipped = eqCombatDrinks.some((e) => e.itemHrid === "/items/lucky_coffee");
        const simLiveBuffHtml = isZh
            ? (liveSimBuffs.communityDropQtyPct > 0
                ? `<span style="color:#3fb950;">社区掉落数量 +${liveSimBuffs.communityDropQtyPct}%</span>`
                : `<span style="color:#6e7681;">社区掉落数量 +0%</span>`)
                + (hasLuckyEquipped ? ` · <span style="color:#f0b429;">当前饮品含幸运咖啡</span>` : "")
            : `Com Qty +${liveSimBuffs.communityDropQtyPct}%${hasLuckyEquipped ? " · Lucky Coffee" : ""}`;

        const simTitleBox = document.createElement("div");
        simTitleBox.innerHTML = `<div style="display:flex;align-items:center;gap:5px;font-weight:700;font-size:13px;color:#79b8ff;">${skillIconHtml("combat", 15)}<span>${isZh ? "自动战斗模拟 (1P · T0–T5)" : "Auto Combat Simulator (1P · T0-T5)"}</span></div><div style="font-size:11px;color:#8b949e;margin-top:1px;">${isZh ? "自动读取配装真实属性与消耗品（含幸运咖啡/浓缩）· 低层达死亡上限自动剪枝 · 绝不覆盖 2P/3P" : "Uses live stats & consumables · Prunes tiers above death limit · Preserves manual 2P/3P"} · ${simLiveBuffHtml}</div>`;
        simHeaderRow.appendChild(simTitleBox);

        const simBtnGroup = document.createElement("div");
        simBtnGroup.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

        const simPlanetsBtn = document.createElement("button");
        simPlanetsBtn.type = "button";
        simPlanetsBtn.disabled = combatSimRunState.running;
        simPlanetsBtn.innerHTML = `${itemIconHtml("/items/star_fragment", 13)} ${isZh ? `模拟 ${mainPlanetCount} 主星球` : `Sim ${mainPlanetCount} Planets`}`;
        simPlanetsBtn.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:700;cursor:${combatSimRunState.running ? "not-allowed" : "pointer"};border:1px solid rgba(88,166,255,0.55);background:${combatSimRunState.running ? "#1a1d2a" : "rgba(88,166,255,0.18)"};color:${combatSimRunState.running ? "#6e7681" : "#79b8ff"};`;
        simPlanetsBtn.addEventListener("click", () => {
            triggerBatchSim(zones.filter((z) => z.isMainPlanet));
        });

        const simAllBtn = document.createElement("button");
        simAllBtn.type = "button";
        simAllBtn.disabled = combatSimRunState.running;
        simAllBtn.innerHTML = `${skillIconHtml("combat", 13)} ${isZh ? `模拟全部 (${zones.length})` : `Sim All (${zones.length})`}`;
        simAllBtn.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:700;cursor:${combatSimRunState.running ? "not-allowed" : "pointer"};border:1px solid rgba(63,185,80,0.55);background:${combatSimRunState.running ? "#1a1d2a" : "rgba(63,185,80,0.18)"};color:${combatSimRunState.running ? "#6e7681" : "#aff5b4"};`;
        simAllBtn.addEventListener("click", () => {
            triggerBatchSim(zones);
        });

        simBtnGroup.append(simPlanetsBtn, simAllBtn);
        if (combatSimRunState.running) {
            const stopBtn = document.createElement("button");
            stopBtn.type = "button";
            stopBtn.textContent = isZh ? "⏹️ 停止" : "Stop";
            stopBtn.style.cssText = "padding:5px 10px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid rgba(248,81,73,0.55);background:rgba(248,81,73,0.18);color:#ff9492;";
            stopBtn.addEventListener("click", () => {
                cancelCombatSim();
                combatEphUiState._liveProgressUpdater?.();
            });
            simBtnGroup.appendChild(stopBtn);
        }
        simHeaderRow.appendChild(simBtnGroup);
        simCard.appendChild(simHeaderRow);

        // Loadout multi-select pills
        const loRow = document.createElement("div");
        loRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;align-items:center;";
        const loLbl = document.createElement("span");
        loLbl.style.cssText = "font-size:11px;color:#9aa4bf;";
        loLbl.textContent = isZh ? "配装:" : "Loadouts:";
        loRow.appendChild(loLbl);

        for (const src of simSources) {
            const on = selectedSourceSet.has(src.id);
            const pill = document.createElement("button");
            pill.type = "button";
            pill.textContent = `${on ? "✓ " : ""}${src.name}`;
            pill.title = src.isEquipped
                ? (isZh ? "当前正在穿戴的装备/技能/消耗品" : "Currently equipped")
                : (src.isCombatLoadout ? (isZh ? "战斗配装" : "Combat loadout") : (isZh ? "非战斗分类配装" : "Other loadout"));
            pill.style.cssText = `padding:2px 8px;border-radius:999px;cursor:pointer;font-size:11px;border:1px solid ${on ? "#58a6ff" : "rgba(255,255,255,0.16)"};background:${on ? "rgba(88,166,255,0.22)" : "#10131f"};color:${on ? "#fff" : (src.isCombatLoadout ? "#c9d1d9" : "#6e7681")};font-weight:${on ? "600" : "400"};`;
            pill.addEventListener("click", () => {
                if (combatSimRunState.running) return;
                if (selectedSourceSet.has(src.id)) {
                    if (selectedSourceSet.size <= 1) return;
                    selectedSourceSet.delete(src.id);
                } else {
                    selectedSourceSet.add(src.id);
                }
                combatEphState.simSelectedSources = Array.from(selectedSourceSet);
                saveCombatEphConfig();
                renderCombatEphSubPanel(host);
            });
            loRow.appendChild(pill);
        }

        const combatLoadoutsOnly = simSources.filter((s) => s.isEquipped || s.isCombatLoadout);
        if (combatLoadoutsOnly.length > 1) {
            const pickAllCmbBtn = document.createElement("button");
            pickAllCmbBtn.type = "button";
            pickAllCmbBtn.textContent = isZh ? "全选战斗" : "All Combat";
            pickAllCmbBtn.style.cssText = "padding:2px 7px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid rgba(63,185,80,0.4);background:rgba(63,185,80,0.12);color:#aff5b4;";
            pickAllCmbBtn.addEventListener("click", () => {
                if (combatSimRunState.running) return;
                combatEphState.simSelectedSources = combatLoadoutsOnly.map((s) => s.id);
                saveCombatEphConfig();
                renderCombatEphSubPanel(host);
            });
            loRow.appendChild(pickAllCmbBtn);
        }
        simCard.appendChild(loRow);

        // Sim params + progress status row
        const simCtrlRow = document.createElement("div");
        simCtrlRow.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:11px;padding-top:2px;border-top:1px dashed rgba(255,255,255,0.08);";

        const makeSel = (lblText, curVal, opts, onChg) => {
            const wrap = document.createElement("label");
            wrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;color:#9aa4bf;";
            wrap.textContent = lblText;
            const sel = document.createElement("select");
            sel.style.cssText = "padding:2px 6px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#10131f;color:#fff;font-size:11px;";
            for (const [v, t] of opts) {
                const o = document.createElement("option");
                o.value = String(v);
                o.textContent = t;
                if (String(v) === String(curVal)) o.selected = true;
                sel.appendChild(o);
            }
            sel.addEventListener("change", () => onChg(sel.value));
            wrap.appendChild(sel);
            return wrap;
        };

        simCtrlRow.appendChild(makeSel(
            isZh ? "时长:" : "Hours:",
            combatEphState.simHours || 24,
            [[6, "6h"], [12, "12h"], [24, isZh ? "24h (推荐)" : "24h"], [48, "48h"]],
            (v) => {
                combatEphState.simHours = Number(v || 24);
                saveCombatEphConfig();
            }
        ));
        simCtrlRow.appendChild(makeSel(
            isZh ? "择优:" : "Optimize:",
            combatEphState.simOptMode || "ironcow_time",
            [
                ["ironcow_time", isZh ? "铁牛最省工时 (含消耗品)" : "Lowest IC Time"],
                ["eph", isZh ? "最高 EPH" : "Highest EPH"],
            ],
            (v) => {
                combatEphState.simOptMode = v;
                saveCombatEphConfig();
            }
        ));
        simCtrlRow.appendChild(makeSel(
            isZh ? "死亡上限:" : "Max Deaths:",
            Number(combatEphState.simMaxDeathsPerHour ?? 0) > 0 ? 1 : 0,
            [
                [0, isZh ? "0 次/h (零翻车)" : "0/hr"],
                [1, isZh ? "≤1 次/h" : "≤1/hr"],
            ],
            (v) => {
                combatEphState.simMaxDeathsPerHour = Number(v || 0) > 0 ? 1 : 0;
                saveCombatEphConfig();
            }
        ));

        const progBox = document.createElement("div");
        progBox.style.cssText = "flex:1;min-width:180px;display:flex;flex-direction:column;gap:3px;";
        const progText = document.createElement("div");
        progText.style.cssText = "font-size:11px;color:#9aa4bf;text-align:right;";
        const progBarOuter = document.createElement("div");
        progBarOuter.style.cssText = "height:5px;border-radius:3px;background:#10131f;overflow:hidden;display:none;";
        const progBarFill = document.createElement("div");
        progBarFill.style.cssText = "height:100%;width:0%;background:linear-gradient(90deg,#58a6ff,#3fb950);transition:width 0.12s;";
        progBarOuter.appendChild(progBarFill);
        progBox.append(progText, progBarOuter);

        function refreshSimProgressUi() {
            if (combatSimRunState.running) {
                const pct = combatSimRunState.total > 0
                    ? Math.min(100, Math.round((combatSimRunState.done / combatSimRunState.total) * 100))
                    : 0;
                progBarOuter.style.display = "block";
                progBarFill.style.width = `${pct}%`;
                progText.style.color = "#79b8ff";
                progText.style.textAlign = "left";
                progText.textContent = `⏳ ${combatSimRunState.done}/${combatSimRunState.total} (${pct}%) · ${combatSimRunState.currentLabel}`;
            } else {
                progBarOuter.style.display = "none";
                progText.style.color = combatSimRunState.lastSummaryText ? "#aff5b4" : "#8b949e";
                progText.style.textAlign = "right";
                progText.textContent = combatSimRunState.lastSummaryText
                    || (isZh ? `已选 ${selectedSourceSet.size} 套配装 · 就绪` : `${selectedSourceSet.size} loadout(s) ready`);
            }
        }
        combatEphUiState._liveProgressUpdater = refreshSimProgressUi;
        refreshSimProgressUi();

        simCtrlRow.appendChild(progBox);
        simCard.appendChild(simCtrlRow);

        // Current Party 2P / 3P Simulation Row (based on live party)
        const partyInfo = typeof state.getCurrentPartySimInfo === "function"
            ? state.getCurrentPartySimInfo()
            : { inParty: false, partySize: 0, zoneHrid: "", difficultyTier: 0, members: [], missingNames: [] };
        const partyRow = document.createElement("div");
        partyRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:6px;background:rgba(240,180,41,0.06);border:1px solid rgba(240,180,41,0.24);";

        const partyStatusBox = document.createElement("div");
        partyStatusBox.style.cssText = "display:flex;flex-direction:column;gap:2px;font-size:11px;min-width:180px;flex:1;";
        const partyZoneObj = partyInfo.zoneHrid ? zones.find((z) => z.hrid === partyInfo.zoneHrid && z.maxPartySize >= partyInfo.partySize) : null;
        if (partyInfo.inParty && (partyInfo.partySize === 2 || partyInfo.partySize === 3)) {
            const memberChips = partyInfo.members.map((m) => {
                const color = m.isSelf ? "#79b8ff" : (m.ready ? "#aff5b4" : "#ff9492");
                const suffix = m.isSelf ? "(我)" : (m.ready ? (m.partial ? "(公开)" : "") : "(缺配装)");
                return `<span style="color:${color};font-weight:${m.isSelf ? "700" : "500"};">${escapeRcHtml(m.name)}${suffix}</span>`;
            }).join(" · ");
            const curZoneTxt = partyZoneObj
                ? ` · 当前图：${escapeRcHtml(partyZoneObj.displayName)} T${partyInfo.difficultyTier}`
                : "";
            const missingHint = partyInfo.missingNames.length > 0
                ? `<div style="font-size:10px;color:#ff9492;">请在「我的队伍」点击查看 ${escapeRcHtml(partyInfo.missingNames.join("、"))} 的资料与配装（或切号登录）</div>`
                : `<div style="font-size:10px;color:#8b949e;">基于当前 ${partyInfo.partySize}P 队伍模拟 T0–T5 并择优写入 ${partyInfo.partySize}P 槽位（绝不覆盖 1P）</div>`;
            partyStatusBox.innerHTML = `<div style="color:#f0b429;font-weight:700;">当前队伍 ${partyInfo.partySize}P：${memberChips}${curZoneTxt}</div>${missingHint}`;
        } else {
            partyStatusBox.innerHTML = `<div style="color:#f0b429;font-weight:700;">队伍模拟（2P / 3P）</div><div style="font-size:10px;color:#8b949e;">未检测到 2–3 人队伍 · 加入队伍或进入组队战斗后可一键写入 2P/3P，也可在原版悬浮窗点「写入 2P/3P」</div>`;
        }

        const partyBtnGroup = document.createElement("div");
        partyBtnGroup.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";
        const canRunParty = !combatSimRunState.running && partyInfo.inParty && (partyInfo.partySize === 2 || partyInfo.partySize === 3);

        if (partyZoneObj) {
            const simPartyCurBtn = document.createElement("button");
            simPartyCurBtn.type = "button";
            simPartyCurBtn.disabled = !canRunParty;
            simPartyCurBtn.textContent = `模拟 ${partyInfo.partySize}P 当前图 (${partyZoneObj.displayName})`;
            simPartyCurBtn.style.cssText = `padding:4px 9px;border-radius:6px;font-size:11px;font-weight:700;cursor:${canRunParty ? "pointer" : "not-allowed"};border:1px solid rgba(240,180,41,0.55);background:${canRunParty ? "rgba(240,180,41,0.18)" : "#1a1d2a"};color:${canRunParty ? "#f0b429" : "#6e7681"};`;
            simPartyCurBtn.addEventListener("click", () => {
                triggerPartyBatchSim([partyZoneObj]);
            });
            partyBtnGroup.appendChild(simPartyCurBtn);
        }

        const simPartyPlanetsBtn = document.createElement("button");
        simPartyPlanetsBtn.type = "button";
        simPartyPlanetsBtn.disabled = !canRunParty;
        simPartyPlanetsBtn.textContent = canRunParty
            ? `模拟 ${partyInfo.partySize}P · ${mainPlanetCount} 主星球`
            : "模拟当前队伍 (2P/3P)";
        simPartyPlanetsBtn.title = canRunParty
            ? `用当前 ${partyInfo.partySize}P 队伍批量模拟全部 ${mainPlanetCount} 个主星球的 T0–T5，并择优写入 ${partyInfo.partySize}P`
            : "请先在游戏内组建 2–3 人队伍或进入组队战斗";
        simPartyPlanetsBtn.style.cssText = `padding:4px 9px;border-radius:6px;font-size:11px;font-weight:700;cursor:${canRunParty ? "pointer" : "not-allowed"};border:1px solid rgba(240,180,41,0.5);background:${canRunParty ? "rgba(240,180,41,0.14)" : "#1a1d2a"};color:${canRunParty ? "#f8d477" : "#6e7681"};`;
        simPartyPlanetsBtn.addEventListener("click", () => {
            triggerPartyBatchSim(zones.filter((z) => z.isMainPlanet));
        });
        partyBtnGroup.appendChild(simPartyPlanetsBtn);

        const refreshPartyBtn = document.createElement("button");
        refreshPartyBtn.type = "button";
        refreshPartyBtn.disabled = combatSimRunState.running;
        refreshPartyBtn.textContent = "检测队伍";
        refreshPartyBtn.style.cssText = "padding:4px 8px;border-radius:6px;font-size:11px;cursor:pointer;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#c9d1d9;";
        refreshPartyBtn.addEventListener("click", () => {
            renderCombatEphSubPanel(host);
        });
        partyBtnGroup.appendChild(refreshPartyBtn);

        partyRow.append(partyStatusBox, partyBtnGroup);
        simCard.appendChild(partyRow);
        host.appendChild(simCard);

        // =====================================================================
        // 2. Collapsed-by-Default Single-Line Drawer: Manual EPH Defaults
        // =====================================================================
        const consCount = (combatEphState.globalConsumables || []).length;
        const defaultsBox = document.createElement("div");
        defaultsBox.className = "ict-card";
        defaultsBox.style.cssText = "padding:7px 10px;display:flex;flex-direction:column;gap:8px;";

        const defSummaryRow = document.createElement("div");
        defSummaryRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const defSummaryLeft = document.createElement("div");
        defSummaryLeft.style.cssText = "font-size:11px;color:#9aa4bf;";
        const consTag = consCount > 0
            ? (globalConsSec > 0 ? `${consCount} 项 (+${formatAutoDuration(globalConsSec)}/h)` : `${consCount} 项`)
            : (isZh ? "未设" : "None");
        const autoDefBuffs = typeof getLiveAutoCombatDropBuffs === "function"
            ? getLiveAutoCombatDropBuffs(combatEphState.globalConsumables)
            : { dropRatePct: 0, dropQtyPct: 0, rareFindPct: 0, communityDropQtyPct: 0, drinkDropRatePct: 0 };
        const effDefRate = Number(combatEphState.combatDropRatePct || 0) > 0
            ? `${combatEphState.combatDropRatePct}%${isZh ? "(手)" : ""}`
            : `${autoDefBuffs.dropRatePct}%${autoDefBuffs.dropRatePct > 0 ? (isZh ? "(自)" : "(auto)") : ""}`;
        const effDefQty = Number(combatEphState.combatDropQtyPct || 0) > 0
            ? `${combatEphState.combatDropQtyPct}%${isZh ? "(手)" : ""}`
            : `${autoDefBuffs.dropQtyPct}%${autoDefBuffs.communityDropQtyPct > 0 ? (isZh ? "(社区)" : "(com)") : ""}`;
        const effDefRare = Number(combatEphState.combatRareFindPct || 0) > 0
            ? `${combatEphState.combatRareFindPct}%${isZh ? "(手)" : ""}`
            : `${autoDefBuffs.rareFindPct}%${autoDefBuffs.rareFindPct > 0 ? (isZh ? "(自)" : "(auto)") : ""}`;
        defSummaryLeft.innerHTML = isZh
            ? `<strong style="color:#c9d1d9;">手动默认参数</strong>（2P/3P 与手填 1P 继承）：掉落率 <span style="color:#e6edf3;">+${effDefRate}</span> · 数量 <span style="color:#3fb950;">+${effDefQty}</span> · 稀有 <span style="color:#e6edf3;">+${effDefRare}</span> · 消耗品 <span style="color:#bc8cff;">${consTag}</span>`
            : `<strong style="color:#c9d1d9;">Manual Defaults</strong> (for 2P/3P & manual 1P): Rate <span style="color:#e6edf3;">+${effDefRate}</span> · Qty <span style="color:#3fb950;">+${effDefQty}</span> · Rare <span style="color:#e6edf3;">+${effDefRare}</span> · Cons <span style="color:#bc8cff;">${consTag}</span>`;

        const defBtnGroup = document.createElement("div");
        defBtnGroup.style.cssText = "display:inline-flex;align-items:center;gap:6px;";

        const toggleDefBtn = document.createElement("button");
        toggleDefBtn.type = "button";
        toggleDefBtn.textContent = combatEphUiState.showManualDefaults
            ? (isZh ? "收起设置 ▴" : "Hide ▴")
            : (isZh ? "展开设置 ▾" : "Edit ▾");
        toggleDefBtn.style.cssText = "padding:2px 8px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#c9d1d9;";
        toggleDefBtn.addEventListener("click", () => {
            combatEphUiState.showManualDefaults = !combatEphUiState.showManualDefaults;
            combatEphUiState.clearConfirmPending = false;
            renderCombatEphSubPanel(host);
        });

        const clearAllBtn = document.createElement("button");
        clearAllBtn.type = "button";
        clearAllBtn.textContent = combatEphUiState.clearConfirmPending
            ? (isZh ? "确认清空全部 EPH？" : "Confirm Clear?")
            : (isZh ? "清空 EPH" : "Clear EPH");
        clearAllBtn.style.cssText = combatEphUiState.clearConfirmPending
            ? "padding:2px 8px;border-radius:4px;border:1px solid #f85149;background:rgba(248,81,73,0.28);color:#fff;cursor:pointer;font-size:11px;font-weight:700;"
            : "padding:2px 8px;border-radius:4px;border:1px solid rgba(248,81,73,0.35);background:rgba(248,81,73,0.10);color:#ff9492;cursor:pointer;font-size:11px;";
        clearAllBtn.addEventListener("click", () => {
            if (!combatEphUiState.clearConfirmPending) {
                combatEphUiState.clearConfirmPending = true;
                renderCombatEphSubPanel(host);
                return;
            }
            combatEphState.zones = {};
            combatEphUiState.expandedConsumableKey = "";
            combatEphUiState.clearConfirmPending = false;
            saveCombatEphConfig();
            renderCombatEphSubPanel(host);
        });

        defBtnGroup.append(toggleDefBtn, clearAllBtn);
        defSummaryRow.append(defSummaryLeft, defBtnGroup);
        defaultsBox.appendChild(defSummaryRow);

        if (combatEphUiState.showManualDefaults) {
            const defNote = document.createElement("div");
            defNote.style.cssText = "font-size:11px;color:#8b949e;padding-top:4px;border-top:1px dashed rgba(255,255,255,0.08);";
            defNote.textContent = isZh
                ? "说明：自动模拟更新的 1P 直接采用参选配装的真实掉落率（含幸运咖啡与浓缩）、社区掉落数量 Buff 与实际消耗品；手动 2P/3P 或手改 1P 当下方加成填 0 时自动读取实时社区 Buff 与已配幸运咖啡，填 >0 则手动覆盖。"
                : "Note: Auto-simulated 1P uses loadout stats/consumables directly. For manual 2P/3P or 1P overrides, 0 auto-reads live community buffs & configured drinks; >0 overrides manually.";
            defaultsBox.appendChild(defNote);

            const buffRow = document.createElement("div");
            buffRow.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;align-items:center;";
            for (const f of [
                { key: "combatDropRatePct", label: isZh ? "战斗掉落率 %" : "Drop Rate %", hint: isZh ? "0=自动读取已配幸运咖啡（含浓缩）；填 >0 则手动覆盖（如 15）" : "0=auto; >0 manual" },
                { key: "combatDropQtyPct", label: isZh ? "掉落数量 %" : "Drop Qty %", hint: isZh ? "0=自动读取社区 Buff（当前自动识别 +" + autoDefBuffs.communityDropQtyPct + "%）；填 >0 则手动覆盖" : "0=auto; >0 manual" },
                { key: "combatRareFindPct", label: isZh ? "稀有发现 %" : "Rare Find %", hint: isZh ? "0=自动读取；填 >0 则手动覆盖（影响宝箱等稀有表）" : "0=auto; >0 manual" },
            ]) {
                const lbl = document.createElement("label");
                lbl.style.cssText = "display:inline-flex;align-items:center;gap:5px;";
                lbl.innerHTML = `<span style="color:#9aa4bf;font-size:11px;">${f.label}</span>`;
                const inp = document.createElement("input");
                inp.type = "number";
                inp.min = "0";
                inp.step = "0.5";
                inp.value = String(combatEphState[f.key] || 0);
                inp.title = f.hint;
                inp.style.cssText = "width:64px;padding:3px 6px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#10131f;color:#fff;font-size:11px;text-align:right;";
                inp.addEventListener("change", () => {
                    combatEphState[f.key] = Math.max(0, Number(inp.value || 0));
                    saveCombatEphConfig();
                    renderCombatEphSubPanel(host);
                });
                lbl.appendChild(inp);
                buffRow.appendChild(lbl);
            }
            defaultsBox.appendChild(buffRow);

            const innerConsWrap = document.createElement("div");
            innerConsWrap.style.cssText = "padding-top:6px;border-top:1px dashed rgba(255,255,255,0.08);";
            innerConsWrap.appendChild(buildConsumableEditorWidget({
                list: combatEphState.globalConsumables || [],
                onChange: (next) => {
                    combatEphState.globalConsumables = normalizeConsumableList(next);
                    saveCombatEphConfig();
                },
                host,
                showImportDrinks: true,
                titleHtml: `<div style="display:inline-flex;align-items:center;gap:4px;font-weight:600;font-size:11px;color:#c9d1d9;">${itemIconHtml("/items/spaceberry_cake", 13)}<span>${isZh ? "默认战斗消耗品" : "Default Combat Consumables"}</span></div>`,
            }));
            defaultsBox.appendChild(innerConsWrap);
        }
        host.appendChild(defaultsBox);

        // =====================================================================
        // 3. Segmented Main View Switcher (Zones Config vs Drop Pricing Summary)
        // =====================================================================
        const viewSwitchBar = document.createElement("div");
        viewSwitchBar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const viewSeg = document.createElement("div");
        viewSeg.className = "ict-seg";
        for (const [vKey, vIconHtml, vLabel] of [
            ["zones", skillIconHtml("combat", 13), isZh ? `地图与 EPH 配置 (${activeZoneCount}/${zones.length})` : `Zones (${activeZoneCount}/${zones.length})`],
            ["drops", itemIconHtml("/items/large_treasure_chest", 13), isZh ? `已接入掉落工时汇总 (${activeDrops.length})` : `Drop Pricing (${activeDrops.length})`],
        ]) {
            const vb = document.createElement("button");
            vb.type = "button";
            vb.className = `ict-seg-btn${combatEphUiState.activeView === vKey ? " is-active" : ""}`;
            vb.style.cssText = "display:inline-flex;align-items:center;gap:4px;";
            vb.innerHTML = `${vIconHtml}<span>${escapeRcHtml(vLabel)}</span>`;
            vb.addEventListener("click", () => {
                combatEphUiState.activeView = vKey;
                combatEphUiState.clearConfirmPending = false;
                renderCombatEphSubPanel(host);
            });
            viewSeg.appendChild(vb);
        }
        viewSwitchBar.appendChild(viewSeg);

        const viewHint = document.createElement("span");
        viewHint.style.cssText = "font-size:11px;color:#8b949e;";
        viewHint.textContent = isZh
            ? "掉落按全部 1P(T0–T5) 与手填 2P/3P 的最低单件工时计价"
            : "Drop pricing picks global minimum across 1P(T0-T5) & 2P/3P";
        viewSwitchBar.appendChild(viewHint);
        host.appendChild(viewSwitchBar);

        // =====================================================================
        // 4A. VIEW: Zone Cards (1P Auto T0-T5 + Optional Manual 2P/3P)
        // =====================================================================
        if (combatEphUiState.activeView === "zones") {
            if (combatEphUiState.zoneScope !== "all" && combatEphUiState.zoneScope !== "active") {
                combatEphUiState.zoneScope = "all";
            }
            const zoneCard = document.createElement("div");
            zoneCard.className = "ict-card";
            zoneCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

            const toolbar = document.createElement("div");
            toolbar.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

            const { groups: planetGroups, orphans: orphanZones } = getCombatZonesGroupedByPlanet(zones);

            const scopeSeg = document.createElement("div");
            scopeSeg.className = "ict-seg";
            for (const [sKey, sIconHtml, sLabel] of [
                ["all", itemIconHtml("/items/star_fragment", 12), isZh ? `星球分组 (${planetGroups.length} 组)` : `Planets (${planetGroups.length})`],
                ["active", "", isZh ? `仅已配置 (${activeZoneCount})` : `Active (${activeZoneCount})`],
            ]) {
                const sb = document.createElement("button");
                sb.type = "button";
                sb.className = `ict-seg-btn${combatEphUiState.zoneScope === sKey ? " is-active" : ""}`;
                sb.style.cssText = "display:inline-flex;align-items:center;gap:4px;";
                sb.innerHTML = `${sIconHtml}<span>${escapeRcHtml(sLabel)}</span>`;
                sb.addEventListener("click", () => {
                    combatEphUiState.zoneScope = sKey;
                    if (sKey === "active") {
                        for (const g of planetGroups) {
                            const pActive = hasAnyActiveZoneEph(g.planet.hrid, g.planet.maxPartySize);
                            const hasActiveChild = g.children.some((c) => hasAnyActiveZoneEph(c.hrid, c.maxPartySize));
                            if (!pActive && hasActiveChild) {
                                combatEphUiState.expandedPlanets.add(g.planet.hrid);
                            }
                        }
                    }
                    renderCombatEphSubPanel(host);
                });
                scopeSeg.appendChild(sb);
            }
            toolbar.appendChild(scopeSeg);

            const searchInp = document.createElement("input");
            searchInp.type = "text";
            searchInp.dataset.ictimeFocusKey = "ce-search";
            searchInp.value = combatEphUiState.searchQuery || "";
            searchInp.placeholder = isZh ? "搜星球/怪物名或掉落物（支持中文拼音）..." : "Search planet, monster, or drop...";
            searchInp.style.cssText = "padding:4px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#fff;font-size:11px;";
            let searchDebounced = null;
            const searchWrap = wrapClearableSearchInput(searchInp, {
                wrapperCss: "flex:1;min-width:170px;",
                debouncedHandle: { cancel: () => searchDebounced?.cancel?.() },
                onClear: () => {
                    combatEphUiState.searchQuery = "";
                    renderZoneCardsInto(listWrap);
                },
            });
            toolbar.appendChild(searchWrap || searchInp);

            const expandAllBtn = document.createElement("button");
            expandAllBtn.type = "button";
            toolbar.appendChild(expandAllBtn);

            const partyToggleBtn = document.createElement("button");
            partyToggleBtn.type = "button";
            partyToggleBtn.textContent = combatEphUiState.showAllPartyRows
                ? (isZh ? "仅显已填 2P/3P" : "Hide Empty 2P/3P")
                : (isZh ? "展开全部 2P/3P" : "Show All 2P/3P");
            partyToggleBtn.style.cssText = `padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid ${combatEphUiState.showAllPartyRows ? "rgba(240,180,41,0.5)" : "rgba(255,255,255,0.14)"};background:${combatEphUiState.showAllPartyRows ? "rgba(240,180,41,0.14)" : "#10131f"};color:${combatEphUiState.showAllPartyRows ? "#f0b429" : "#9aa4bf"};`;
            partyToggleBtn.addEventListener("click", () => {
                combatEphUiState.showAllPartyRows = !combatEphUiState.showAllPartyRows;
                renderCombatEphSubPanel(host);
            });
            toolbar.appendChild(partyToggleBtn);
            zoneCard.appendChild(toolbar);

            const listWrap = document.createElement("div");
            listWrap.style.cssText = "display:flex;flex-direction:column;gap:7px;";

            let currentExpandablePlanetHrids = [];
            function syncExpandAllBtn() {
                const count = currentExpandablePlanetHrids.length;
                const allExpanded = count > 0 && currentExpandablePlanetHrids.every((h) => combatEphUiState.expandedPlanets.has(h));
                expandAllBtn.disabled = count === 0;
                expandAllBtn.textContent = allExpanded
                    ? (isZh ? "折叠全部" : "Collapse All")
                    : (isZh ? "展开全部" : "Expand All");
                expandAllBtn.title = isZh ? "展开或折叠所有星球下的单刷怪物列表" : "Expand or collapse all planet monster lists";
                expandAllBtn.style.cssText = `padding:4px 8px;border-radius:5px;cursor:${count === 0 ? "not-allowed" : "pointer"};font-size:11px;border:1px solid ${allExpanded ? "rgba(88,166,255,0.5)" : "rgba(255,255,255,0.14)"};background:${allExpanded ? "rgba(88,166,255,0.16)" : "#10131f"};color:${count === 0 ? "#6e7681" : (allExpanded ? "#79b8ff" : "#c9d1d9")};`;
            }

            expandAllBtn.addEventListener("click", () => {
                if (currentExpandablePlanetHrids.length === 0) return;
                const allExpanded = currentExpandablePlanetHrids.every((h) => combatEphUiState.expandedPlanets.has(h));
                if (allExpanded) {
                    for (const h of currentExpandablePlanetHrids) {
                        combatEphUiState.expandedPlanets.delete(h);
                    }
                } else {
                    for (const h of currentExpandablePlanetHrids) {
                        combatEphUiState.expandedPlanets.add(h);
                    }
                }
                renderZoneCardsInto(listWrap);
            });

            function buildConsInlineBox(titleText, currentList, onSaveList, onResetList) {
                const box = document.createElement("div");
                box.style.cssText = "padding:7px 9px;border-radius:6px;background:#10131f;border:1px solid rgba(188,140,255,0.35);";
                const hdr = document.createElement("div");
                hdr.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;";
                hdr.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;font-weight:600;font-size:11px;color:#d2a8ff;">${itemIconHtml("/items/spaceberry_cake", 13)}<span>${escapeRcHtml(titleText)}</span></span>`;
                const btns = document.createElement("div");
                btns.style.cssText = "display:inline-flex;gap:6px;";
                const resetBtn = document.createElement("button");
                resetBtn.type = "button";
                resetBtn.textContent = isZh ? "恢复继承全局" : "Reset Global";
                resetBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#191e30;color:#c9d1d9;cursor:pointer;font-size:10px;";
                resetBtn.addEventListener("click", () => {
                    onResetList();
                    combatEphUiState.expandedConsumableKey = "";
                    saveCombatEphConfig();
                    renderCombatEphSubPanel(host);
                });
                const closeBtn = document.createElement("button");
                closeBtn.type = "button";
                closeBtn.textContent = isZh ? "收起" : "Close";
                closeBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#9aa4bf;cursor:pointer;font-size:10px;";
                closeBtn.addEventListener("click", () => {
                    combatEphUiState.expandedConsumableKey = "";
                    renderCombatEphSubPanel(host);
                });
                btns.append(resetBtn, closeBtn);
                hdr.appendChild(btns);
                box.appendChild(hdr);

                const effectiveList = Array.isArray(currentList)
                    ? currentList
                    : (combatEphState.globalConsumables || []).map((x) => ({ ...x }));
                box.appendChild(buildConsumableEditorWidget({
                    list: effectiveList,
                    onChange: (next) => {
                        onSaveList(normalizeConsumableList(next));
                        saveCombatEphConfig();
                    },
                    host,
                    showImportDrinks: true,
                }));
                return box;
            }

            function matchesZoneQuery(z, q) {
                if (!q) return true;
                if (z.displayName.toLowerCase().includes(q) || z.name.toLowerCase().includes(q) || z.hrid.includes(q)) {
                    return true;
                }
                const dropHrids = getZoneSignatureDropNames(z.action);
                return dropHrids.some((dh) => {
                    const zh = getSafePanelItemName(dh).toLowerCase();
                    const en = (state.itemDetailMap?.[dh]?.name || "").toLowerCase();
                    return zh.includes(q) || en.includes(q) || dh.includes(q);
                });
            }

            function buildZoneCard(z, { isChild = false, childToggleBtn = null } = {}) {
                const zoneEntry = getCombatZoneEntry(z.hrid, z.maxPartySize);
                const p1 = zoneEntry.parties["1"] || { tiers: {}, activeTier: 0 };
                const maxSimTier = Math.min(MAX_COMBAT_DIFFICULTY_TIER, z.maxDifficulty);
                const activeTier = Math.max(0, Math.min(z.maxDifficulty, Math.floor(Number(p1.activeTier || 0))));
                const tKey = String(activeTier);
                const tCfg = p1.tiers?.[tKey] || { eph: 0, consumables: null, simMeta: null };
                const ephVal = Number(tCfg.eph || 0);
                const hasCustomCons = Array.isArray(tCfg.consumables);
                const effConsSec = hasCustomCons
                    ? computeCombatConsumablesSecondsPerHour(tCfg.consumables).totalSeconds
                    : globalConsSec;

                const p2 = zoneEntry.parties["2"];
                const p3 = zoneEntry.parties["3"];
                const has2p = Boolean(p2 && (Number(p2.eph || 0) > 0 || Array.isArray(p2.consumables)));
                const has3p = Boolean(p3 && (Number(p3.eph || 0) > 0 || Array.isArray(p3.consumables)));
                const isAnyActive = hasAnyActiveZoneEph(z.hrid, z.maxPartySize);

                const card = document.createElement("div");
                card.className = `ict-zone-card${isAnyActive ? " is-active" : ""}${isChild ? " is-child" : ""}`;

                const hdrRow = document.createElement("div");
                hdrRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;";

                const hdrLeft = document.createElement("div");
                hdrLeft.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;flex:1;";
                const dot = document.createElement("span");
                dot.style.cssText = `width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${isAnyActive ? "#3fb950" : "rgba(255,255,255,0.22)"};`;
                const zNameEl = document.createElement("span");
                zNameEl.style.cssText = `display:inline-flex;align-items:center;gap:5px;font-weight:${z.isMainPlanet ? "700" : "600"};font-size:12px;color:${isAnyActive ? "#e6edf3" : "#c9d1d9"};white-space:nowrap;`;
                zNameEl.innerHTML = `${getCombatZoneIconHtml(z.hrid, z.action, z.isMainPlanet ? 16 : 15)}<span>${escapeRcHtml(z.displayName)}</span>`;
                zNameEl.title = z.name && z.name !== z.displayName ? `${z.displayName} (${z.name})` : z.displayName;
                hdrLeft.append(dot, zNameEl);

                    if (isAnyActive) {
                        const bestZoneDrops = computeZoneHeaderBestDrops(z.action, zoneEntry, globalConsSec);
                        const topDrops = Array.from(bestZoneDrops.entries())
                            .filter(([h]) => isPureCombatDropItem(h))
                            .sort((a, b) => {
                                const ar = state.itemDetailMap?.[a[0]]?.categoryHrid === "/item_categories/resource" ? 0 : 1;
                                const br = state.itemDetailMap?.[b[0]]?.categoryHrid === "/item_categories/resource" ? 0 : 1;
                                if (ar !== br) return ar - br;
                                return a[1].secondsPerItem - b[1].secondsPerItem;
                            })
                            .slice(0, 3);
                        for (const [h, info] of topDrops) {
                            const chip = document.createElement("span");
                            chip.className = "ict-drop-chip";
                            const srcTag = info.partySize > 1
                                ? `${info.partySize}P·T${info.tier}`
                                : (info.tier > 0 ? `T${info.tier}` : "");
                            chip.innerHTML = `${escapeRcHtml(getSafePanelItemName(h))} <strong style="color:#3fb950;">${formatAutoDuration(info.secondsPerItem)}</strong>${srcTag ? `<span style="color:${info.partySize > 1 ? "#f0b429" : "#8b949e"};">(${srcTag})</span>` : ""}`;
                            hdrLeft.appendChild(chip);
                        }
                    } else {
                        const sigDrops = getZoneSignatureDropNames(z.action)
                            .filter((h) => state.itemDetailMap?.[h]?.categoryHrid === "/item_categories/resource")
                            .slice(0, 3);
                        if (sigDrops.length) {
                            const sigSpan = document.createElement("span");
                            sigSpan.style.cssText = "font-size:10px;color:#6e7681;";
                            sigSpan.textContent = sigDrops.map((h) => getSafePanelItemName(h)).join(" · ");
                            hdrLeft.appendChild(sigSpan);
                        }
                    }

                    const hdrRight = document.createElement("div");
                    hdrRight.style.cssText = "display:inline-flex;align-items:center;gap:5px;flex-shrink:0;";

                    if (childToggleBtn) {
                        hdrRight.appendChild(childToggleBtn);
                    }

                    if (z.maxPartySize > 1) {
                        const isPartyExpanded = combatEphUiState.showAllPartyRows
                            || combatEphUiState.expandedPartyZones.has(z.hrid)
                            || has2p
                            || has3p;
                        const pStatusTag = has2p && has3p ? "2P·3P✓" : (has2p ? "2P✓" : (has3p ? "3P✓" : "2P/3P"));
                        const pBtn = document.createElement("button");
                        pBtn.type = "button";
                        pBtn.textContent = `${pStatusTag}${isPartyExpanded && !has2p && !has3p && !combatEphUiState.showAllPartyRows ? " ▴" : ""}`;
                        pBtn.title = isZh ? "展开或收起手动 2P / 3P 组队槽位" : "Toggle manual 2P/3P party slots";
                        pBtn.style.cssText = `padding:2px 7px;border-radius:4px;cursor:pointer;font-size:10px;font-weight:600;border:1px solid ${has2p || has3p ? "rgba(240,180,41,0.5)" : "rgba(255,255,255,0.14)"};background:${has2p || has3p ? "rgba(240,180,41,0.14)" : "#10131f"};color:${has2p || has3p ? "#f0b429" : "#9aa4bf"};`;
                        pBtn.addEventListener("click", () => {
                            if (combatEphUiState.expandedPartyZones.has(z.hrid)) {
                                combatEphUiState.expandedPartyZones.delete(z.hrid);
                            } else {
                                combatEphUiState.expandedPartyZones.add(z.hrid);
                            }
                            renderCombatEphSubPanel(host);
                        });
                        hdrRight.appendChild(pBtn);
                    }

                    const oneSimBtn = document.createElement("button");
                    oneSimBtn.type = "button";
                    oneSimBtn.innerHTML = `${skillIconHtml("combat", 12)}<span>${maxSimTier > 0 ? `T0–T${maxSimTier}` : (isZh ? "模拟" : "Sim")}</span>`;
                    oneSimBtn.disabled = combatSimRunState.running;
                    oneSimBtn.title = isZh
                        ? `同时模拟 ${z.displayName} 1P 的 T0–T${maxSimTier}（对比所选 ${selectedSourceSet.size} 套配装并写入，绝不改动 2P/3P）`
                        : `Simulate 1P T0-T${maxSimTier}`;
                    oneSimBtn.style.cssText = `display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:4px;cursor:${combatSimRunState.running ? "not-allowed" : "pointer"};font-size:10px;font-weight:700;white-space:nowrap;border:1px solid rgba(88,166,255,0.45);background:rgba(88,166,255,0.14);color:${combatSimRunState.running ? "#6e7681" : "#79b8ff"};`;
                    oneSimBtn.addEventListener("click", () => {
                        if (combatSimRunState.running) return;
                        (async () => {
                            combatSimRunState.lastSummaryText = "";
                            setTimeout(() => renderCombatEphSubPanel(host), 0);
                            try {
                                await runCombatSimForZones({
                                    zoneSpecs: [{
                                        zoneHrid: z.hrid,
                                        zoneName: z.displayName,
                                        maxPartySize: z.maxPartySize,
                                        maxTier: maxSimTier,
                                    }],
                                    sourceIds: Array.from(selectedSourceSet),
                                    simHours: combatEphState.simHours || 24,
                                    optMode: combatEphState.simOptMode || "ironcow_time",
                                    maxDeathsPerHour: combatEphState.simMaxDeathsPerHour ?? 0,
                                    onProgress: () => combatEphUiState._liveProgressUpdater?.(),
                                });
                            } catch (err) {
                                combatSimRunState.lastSummaryText = `⚠️ ${err?.message || String(err)}`;
                            }
                            if (host?.isConnected) renderCombatEphSubPanel(host);
                        })();
                    });
                    hdrRight.appendChild(oneSimBtn);
                    hdrRow.append(hdrLeft, hdrRight);
                    card.appendChild(hdrRow);

                    const p1Row = document.createElement("div");
                    p1Row.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:11px;";

                    const p1Badge = document.createElement("span");
                    p1Badge.style.cssText = "padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(88,166,255,0.14);color:#79b8ff;border:1px solid rgba(88,166,255,0.35);white-space:nowrap;";
                    p1Badge.textContent = z.maxPartySize > 1 ? (isZh ? "1P 自动" : "1P Auto") : "1P";
                    p1Row.appendChild(p1Badge);

                    if (maxSimTier > 0) {
                        const pillsWrap = document.createElement("div");
                        pillsWrap.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:3px;";
                        for (let t = 0; t <= maxSimTier; t += 1) {
                            const stCfg = p1.tiers?.[String(t)];
                            const stEph = Number(stCfg?.eph || 0);
                            const stUnsafe = Boolean(stCfg?.simMeta?.allUnsafe);
                            const isActiveT = t === activeTier;
                            const pillBtn = document.createElement("button");
                            pillBtn.type = "button";
                            pillBtn.textContent = stEph > 0 ? `T${t}:${Math.round(stEph)}` : (stUnsafe ? `T${t}:✕` : `T${t}`);
                            const sm = stCfg?.simMeta;
                            const buffSummaryTxt = sm && !sm.allUnsafe && Number.isFinite(Number(sm.dropRatePct))
                                ? ` · 掉落率+${sm.dropRatePct || 0}% 数量+${sm.dropQtyPct || 0}%`
                                : "";
                            const unsafeDetailTxt = sm?.lowestDeathsPerHour != null
                                ? (isZh ? `全配装超死亡 (最低${sm.lowestDeathsPerHour}/h)` : `All unsafe (min ${sm.lowestDeathsPerHour}/h)`)
                                : (isZh ? "低层达死亡上限（已剪枝跳过）" : "Pruned (lower tier exceeded death limit)");
                            pillBtn.title = stEph > 0
                                ? `T${t}: ${stEph} EPH · ${sm?.loadoutName || (isZh ? "手动" : "Manual")}${buffSummaryTxt}`
                                : (stUnsafe ? `T${t}: ${unsafeDetailTxt}` : `T${t}: ${isZh ? "点击查看或手填" : "Click to inspect/edit"}`);
                            const bg = stEph > 0 ? "rgba(63,185,80,0.16)" : (stUnsafe ? "rgba(248,81,73,0.14)" : "#10131f");
                            const fg = stEph > 0 ? "#aff5b4" : (stUnsafe ? "#ff9492" : "#6e7681");
                            const bd = isActiveT ? "#58a6ff" : (stEph > 0 ? "rgba(63,185,80,0.38)" : "rgba(255,255,255,0.12)");
                            pillBtn.style.cssText = `padding:2px 6px;border-radius:4px;cursor:pointer;font-size:10px;line-height:1.25;border:1px solid ${bd};background:${bg};color:${fg};font-weight:${isActiveT ? "700" : "500"};`;
                            pillBtn.addEventListener("click", () => {
                                const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                entry.parties["1"].activeTier = t;
                                saveCombatEphConfig();
                                renderCombatEphSubPanel(host);
                            });
                            pillsWrap.appendChild(pillBtn);
                        }
                        p1Row.appendChild(pillsWrap);
                    }

                    const ephWrap = document.createElement("label");
                    ephWrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;color:#9aa4bf;margin-left:auto;";
                    ephWrap.innerHTML = `<span style="font-size:10px;">T${activeTier} EPH</span>`;
                    const ephInp = document.createElement("input");
                    ephInp.type = "number";
                    ephInp.dataset.ictimeFocusKey = `ce-eph:${z.hrid}:1:${activeTier}`;
                    ephInp.min = "0";
                    ephInp.step = "10";
                    ephInp.placeholder = "0";
                    ephInp.value = ephVal > 0 ? String(ephVal) : "";
                    ephInp.style.cssText = "width:60px;padding:2px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#f0b429;font-weight:700;font-size:11px;text-align:right;";
                    ephInp.addEventListener("change", () => {
                        const v = Math.max(0, Number(ephInp.value || 0));
                        const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                        if (v > 0 || Array.isArray(tCfg.consumables)) {
                            entry.parties["1"].tiers[tKey] = {
                                eph: v,
                                consumables: tCfg.consumables ?? null,
                                simMeta: null,
                            };
                        } else {
                            delete entry.parties["1"].tiers[tKey];
                        }
                        pruneCombatZoneEntry(z.hrid, z.maxPartySize);
                        saveCombatEphConfig();
                        renderCombatEphSubPanel(host);
                    });
                    ephWrap.appendChild(ephInp);

                    const expandKey1 = `${z.hrid}:1:${activeTier}`;
                    const isExpanded1 = combatEphUiState.expandedConsumableKey === expandKey1;
                    const consBtn = document.createElement("button");
                    consBtn.type = "button";
                    consBtn.innerHTML = hasCustomCons
                        ? `${itemIconHtml("/items/spaceberry_cake", 12)} <span>${effConsSec > 0 ? `+${formatAutoDuration(effConsSec)}` : (isZh ? "无" : "0")}</span>`
                        : (isZh ? "全局" : "Global");
                    consBtn.title = isZh ? `配置 ${z.displayName} 1P T${activeTier} 独立消耗品` : "Override consumables for this tier";
                    consBtn.style.cssText = `display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid ${hasCustomCons || isExpanded1 ? "rgba(188,140,255,0.55)" : "rgba(255,255,255,0.14)"};background:${hasCustomCons || isExpanded1 ? "rgba(188,140,255,0.16)" : "#10131f"};color:${hasCustomCons || isExpanded1 ? "#d2a8ff" : "#9aa4bf"};`;
                    consBtn.addEventListener("click", () => {
                        combatEphUiState.expandedConsumableKey = isExpanded1 ? "" : expandKey1;
                        renderCombatEphSubPanel(host);
                    });

                    p1Row.append(ephWrap, consBtn);

                    if (tCfg.simMeta) {
                        const buffHeaderLine = !tCfg.simMeta.allUnsafe && Number.isFinite(Number(tCfg.simMeta.dropRatePct))
                            ? [(isZh
                                ? `已应用加成: 掉落率 +${tCfg.simMeta.dropRatePct || 0}% · 掉落数量 +${tCfg.simMeta.dropQtyPct || 0}% · 稀有 +${tCfg.simMeta.rareFindPct || 0}%`
                                : `Applied buffs: DropRate +${tCfg.simMeta.dropRatePct || 0}% · DropQty +${tCfg.simMeta.dropQtyPct || 0}% · Rare +${tCfg.simMeta.rareFindPct || 0}%`)]
                            : [];
                        const summaryLines = (tCfg.simMeta.summary || []).map((s) =>
                            s.error
                                ? `${s.sourceName}: ${s.error}`
                                : `${s.sourceName}: ${s.eph} EPH · 死${s.deathsPerHour}/h · 1h折${formatAutoDuration(s.effectiveHourSec)}${s.safe ? "" : " [超死亡]"}`
                        );
                        const detailTip = [...buffHeaderLine, ...summaryLines].join("\n");
                        const simChip = document.createElement("span");
                        simChip.title = detailTip;
                        if (tCfg.simMeta.allUnsafe) {
                            simChip.style.cssText = "font-size:10px;color:#f85149;white-space:nowrap;";
                            simChip.textContent = `T${activeTier} 超死亡`;
                        } else {
                            const multiTxt = tCfg.simMeta.comparedCount > 1 ? ` (${tCfg.simMeta.comparedCount}选1)` : "";
                            simChip.style.cssText = "display:inline-flex;align-items:center;gap:3px;font-size:10px;color:#79b8ff;white-space:nowrap;";
                            simChip.innerHTML = `${skillIconHtml("combat", 12)}<span>${escapeRcHtml(tCfg.simMeta.loadoutName + multiTxt)}</span>`;
                        }
                        p1Row.appendChild(simChip);
                    }

                    card.appendChild(p1Row);

                    if (isExpanded1) {
                        card.appendChild(buildConsInlineBox(
                            `${z.displayName} · 1P T${activeTier} ${isZh ? "独立消耗品配置" : "Consumables"}`,
                            tCfg.consumables,
                            (normList) => {
                                const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                entry.parties["1"].tiers[tKey] = {
                                    eph: ephVal,
                                    consumables: normList,
                                    simMeta: tCfg.simMeta || null,
                                };
                            },
                            () => {
                                const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                if (entry.parties["1"].tiers[tKey]) {
                                    entry.parties["1"].tiers[tKey].consumables = null;
                                }
                                pruneCombatZoneEntry(z.hrid, z.maxPartySize);
                            }
                        ));
                    }

                    const showPartyBox = z.maxPartySize > 1 && (
                        combatEphUiState.showAllPartyRows
                        || combatEphUiState.expandedPartyZones.has(z.hrid)
                        || has2p
                        || has3p
                    );
                    if (showPartyBox) {
                        const partyBox = document.createElement("div");
                        partyBox.style.cssText = "margin-top:2px;padding:6px 8px;border-radius:6px;background:rgba(240,180,41,0.04);border:1px solid rgba(240,180,41,0.18);border-left:3px solid rgba(240,180,41,0.6);display:flex;flex-direction:column;gap:5px;";

                        for (let pSize = 2; pSize <= z.maxPartySize; pSize += 1) {
                            const pKey = String(pSize);
                            const pCfg = zoneEntry.parties[pKey] || { eph: 0, tier: 0, consumables: null };
                            const pEph = Number(pCfg.eph || 0);
                            const pTier = Math.max(0, Math.min(z.maxDifficulty, Math.floor(Number(pCfg.tier || 0))));
                            const pHasCustomCons = Array.isArray(pCfg.consumables);
                            const pEffConsSec = pHasCustomCons
                                ? computeCombatConsumablesSecondsPerHour(pCfg.consumables).totalSeconds
                                : globalConsSec;
                            const pEffHourSec = 3600 + pEffConsSec;

                            const pRow = document.createElement("div");
                            pRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:11px;";

                            const pBadge = document.createElement("span");
                            const pSm = pCfg.simMeta;
                            const isPartySimulated = Boolean(pSm && !pSm.allUnsafe);
                            pBadge.style.cssText = isPartySimulated
                                ? "padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(63,185,80,0.16);color:#aff5b4;border:1px solid rgba(63,185,80,0.4);white-space:nowrap;"
                                : "padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;background:rgba(240,180,41,0.14);color:#f0b429;border:1px solid rgba(240,180,41,0.35);white-space:nowrap;";
                            pBadge.textContent = isPartySimulated
                                ? (pSm.source === "floating_sim" ? `${pSize}P 悬浮窗` : `${pSize}P 队伍模拟`)
                                : `${pSize}P 手动`;
                            if (isPartySimulated) {
                                const tipLines = [];
                                if (Array.isArray(pSm.partyMembers) && pSm.partyMembers.length > 0) {
                                    tipLines.push(`队伍成员: ${pSm.partyMembers.join(" / ")}`);
                                }
                                tipLines.push(`死亡: 自己 ${pSm.deathsPerHour || 0}/h · 全队最高 ${pSm.teamMaxDeathsPerHour ?? pSm.deathsPerHour ?? 0}/h`);
                                tipLines.push(`已应用加成: 掉落率 +${pSm.dropRatePct || 0}% · 掉落数量 +${pSm.dropQtyPct || 0}% · 稀有 +${pSm.rareFindPct || 0}%`);
                                if (Number(pSm.debuffOnLevelGap || 0) < -1e-4) {
                                    tipLines.push(`等级差掉落惩罚: ${Math.round(Number(pSm.debuffOnLevelGap) * 1000) / 10}%`);
                                }
                                for (const s of (pSm.summary || [])) {
                                    tipLines.push(s.error
                                        ? `${s.sourceName}: ${s.error}`
                                        : `${s.sourceName}: ${s.eph} EPH · 死${s.deathsPerHour}/h · 1h折${formatAutoDuration(s.effectiveHourSec)}${s.safe ? "" : " [超死亡]"}`
                                    );
                                }
                                pBadge.title = tipLines.join("\n");
                            }

                            const pTierSel = document.createElement("select");
                            pTierSel.style.cssText = "padding:2px 4px;border-radius:4px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#c9d1d9;font-size:10px;";
                            for (let t = 0; t <= z.maxDifficulty; t += 1) {
                                const opt = document.createElement("option");
                                opt.value = String(t);
                                opt.textContent = `T${t}`;
                                if (t === pTier) opt.selected = true;
                                pTierSel.appendChild(opt);
                            }
                            pTierSel.addEventListener("change", () => {
                                const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                entry.parties[pKey] = {
                                    eph: pEph,
                                    tier: Number(pTierSel.value || 0),
                                    consumables: pCfg.consumables ?? null,
                                    simMeta: null,
                                };
                                pruneCombatZoneEntry(z.hrid, z.maxPartySize);
                                saveCombatEphConfig();
                                renderCombatEphSubPanel(host);
                            });

                            const pEphInp = document.createElement("input");
                            pEphInp.type = "number";
                            pEphInp.dataset.ictimeFocusKey = `ce-eph:${z.hrid}:${pSize}`;
                            pEphInp.min = "0";
                            pEphInp.step = "10";
                            pEphInp.placeholder = "EPH";
                            pEphInp.value = pEph > 0 ? String(pEph) : "";
                            pEphInp.style.cssText = "width:60px;padding:2px 5px;border-radius:4px;border:1px solid rgba(240,180,41,0.28);background:#0d1117;color:#f0b429;font-weight:700;font-size:11px;text-align:right;";
                            pEphInp.addEventListener("change", () => {
                                const v = Math.max(0, Number(pEphInp.value || 0));
                                const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                if (v > 0 || Array.isArray(pCfg.consumables)) {
                                    entry.parties[pKey] = {
                                        eph: v,
                                        tier: pTier,
                                        consumables: pCfg.consumables ?? null,
                                        simMeta: null,
                                    };
                                } else {
                                    delete entry.parties[pKey];
                                }
                                pruneCombatZoneEntry(z.hrid, z.maxPartySize);
                                saveCombatEphConfig();
                                renderCombatEphSubPanel(host);
                            });

                            const pExpandKey = `${z.hrid}:${pSize}`;
                            const pIsExpanded = combatEphUiState.expandedConsumableKey === pExpandKey;
                            const pConsBtn = document.createElement("button");
                            pConsBtn.type = "button";
                            pConsBtn.innerHTML = pHasCustomCons
                                ? `${itemIconHtml("/items/spaceberry_cake", 12)} <span>${pEffConsSec > 0 ? `+${formatAutoDuration(pEffConsSec)}` : (isZh ? "无" : "0")}</span>`
                                : (isZh ? "全局" : "Global");
                            pConsBtn.style.cssText = `display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid ${pHasCustomCons || pIsExpanded ? "rgba(188,140,255,0.55)" : "rgba(255,255,255,0.14)"};background:${pHasCustomCons || pIsExpanded ? "rgba(188,140,255,0.16)" : "#10131f"};color:${pHasCustomCons || pIsExpanded ? "#d2a8ff" : "#8b949e"};`;
                            pConsBtn.addEventListener("click", () => {
                                combatEphUiState.expandedConsumableKey = pIsExpanded ? "" : pExpandKey;
                                renderCombatEphSubPanel(host);
                            });

                            const pDropPreview = document.createElement("div");
                            pDropPreview.style.cssText = "flex:1;display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:10px;color:#8b949e;";
                            if (pEph > 0) {
                                const dphMap = computeZoneExpectedDropsPerHour(z.action, { ...pCfg, eph: pEph, tier: pTier, partySize: pSize });
                                const topP = Array.from(dphMap.entries())
                                    .filter(([h]) => isPureCombatDropItem(h))
                                    .sort((a, b) => {
                                        const ar = state.itemDetailMap?.[a[0]]?.categoryHrid === "/item_categories/resource" ? 0 : 1;
                                        const br = state.itemDetailMap?.[b[0]]?.categoryHrid === "/item_categories/resource" ? 0 : 1;
                                        if (ar !== br) return ar - br;
                                        return b[1] - a[1];
                                    })
                                    .slice(0, 3);
                                pDropPreview.innerHTML = topP.length
                                    ? topP.map(([h, dph]) => `<span class="ict-drop-chip">${escapeRcHtml(getSafePanelItemName(h))} <strong style="color:#f0b429;">${fmtRcNum(dph, 2)}/h</strong> <span style="color:#3fb950;">(${formatAutoDuration(pEffHourSec / dph)})</span></span>`).join("")
                                    : `<span>${isZh ? "已生效" : "Active"}</span>`;
                            } else {
                                pDropPreview.textContent = "可手填、基于当前队伍一键模拟，或从原版悬浮窗写入（1P 模拟不覆盖）";
                            }

                            pRow.append(pBadge, pTierSel, pEphInp, pConsBtn, pDropPreview);
                            partyBox.appendChild(pRow);

                            if (pIsExpanded) {
                                partyBox.appendChild(buildConsInlineBox(
                                    `${z.displayName} · ${pSize}P ${isZh ? "独立消耗品配置" : "Consumables"}`,
                                    pCfg.consumables,
                                    (normList) => {
                                        const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                        entry.parties[pKey] = {
                                            eph: pEph,
                                            tier: pTier,
                                            consumables: normList,
                                            simMeta: pCfg.simMeta || null,
                                        };
                                    },
                                    () => {
                                        const entry = ensureCombatZoneEntry(z.hrid, z.maxPartySize);
                                        if (entry.parties[pKey]) {
                                            entry.parties[pKey].consumables = null;
                                        }
                                        pruneCombatZoneEntry(z.hrid, z.maxPartySize);
                                    }
                                ));
                            }
                        }
                        card.appendChild(partyBox);
                    }

                    return card;
            }

            function renderZoneCardsInto(targetWrap) {
                targetWrap.replaceChildren();
                currentExpandablePlanetHrids = [];
                const q = String(combatEphUiState.searchQuery || "").trim().toLowerCase();
                const isActiveOnly = combatEphUiState.zoneScope === "active" && !q;
                let renderedCount = 0;

                for (const g of planetGroups) {
                    const { planet, children } = g;
                    const planetActive = hasAnyActiveZoneEph(planet.hrid, planet.maxPartySize);
                    const activeChildren = children.filter((c) => hasAnyActiveZoneEph(c.hrid, c.maxPartySize));

                    let visibleChildren;
                    if (q) {
                        const planetMatched = matchesZoneQuery(planet, q);
                        const matchedChildren = children.filter((c) => matchesZoneQuery(c, q));
                        if (!planetMatched && matchedChildren.length === 0) continue;
                        visibleChildren = matchedChildren.length > 0 ? matchedChildren : children;
                    } else if (isActiveOnly) {
                        if (!planetActive && activeChildren.length === 0) continue;
                        visibleChildren = activeChildren;
                    } else {
                        visibleChildren = children;
                    }

                    const hasChildMatchInSearch = Boolean(q && children.some((c) => matchesZoneQuery(c, q)));
                    const isExpanded = hasChildMatchInSearch || (visibleChildren.length > 0 && combatEphUiState.expandedPlanets.has(planet.hrid));
                    if (visibleChildren.length > 0) {
                        currentExpandablePlanetHrids.push(planet.hrid);
                    }

                    let childToggleBtn = null;
                    if (visibleChildren.length > 0) {
                        const activeChildCount = activeChildren.length;
                        const countBadge = activeChildCount > 0 && !isActiveOnly
                            ? `${activeChildCount}/${visibleChildren.length}`
                            : String(visibleChildren.length);
                        childToggleBtn = document.createElement("button");
                        childToggleBtn.type = "button";
                        childToggleBtn.textContent = `${isExpanded ? "▾" : "▸"} ${isZh ? `单刷 (${countBadge})` : `Monsters (${countBadge})`}`;
                        childToggleBtn.title = isExpanded
                            ? (isZh ? "收起该星球单刷怪物" : "Collapse monsters")
                            : (isZh ? "展开该星球单刷怪物" : "Expand monsters");
                        const hi = isExpanded || activeChildCount > 0;
                        childToggleBtn.style.cssText = `padding:2px 7px;border-radius:4px;cursor:pointer;font-size:10px;font-weight:600;white-space:nowrap;border:1px solid ${isExpanded ? "rgba(88,166,255,0.5)" : (activeChildCount > 0 ? "rgba(63,185,80,0.42)" : "rgba(255,255,255,0.14)")};background:${isExpanded ? "rgba(88,166,255,0.16)" : (activeChildCount > 0 ? "rgba(63,185,80,0.10)" : "#10131f")};color:${hi ? (isExpanded ? "#79b8ff" : "#aff5b4") : "#9aa4bf"};`;
                        childToggleBtn.addEventListener("click", () => {
                            if (combatEphUiState.expandedPlanets.has(planet.hrid)) {
                                combatEphUiState.expandedPlanets.delete(planet.hrid);
                            } else {
                                combatEphUiState.expandedPlanets.add(planet.hrid);
                            }
                            renderZoneCardsInto(targetWrap);
                        });
                    }

                    const groupEl = document.createElement("div");
                    groupEl.className = "ict-planet-group";
                    groupEl.appendChild(buildZoneCard(planet, { isChild: false, childToggleBtn }));

                    if (isExpanded && visibleChildren.length > 0) {
                        const childrenWrap = document.createElement("div");
                        childrenWrap.className = "ict-planet-children";
                        for (const child of visibleChildren) {
                            childrenWrap.appendChild(buildZoneCard(child, { isChild: true }));
                        }
                        groupEl.appendChild(childrenWrap);
                    }

                    targetWrap.appendChild(groupEl);
                    renderedCount += 1;
                }

                for (const orphan of orphanZones) {
                    const orphanActive = hasAnyActiveZoneEph(orphan.hrid, orphan.maxPartySize);
                    if (isActiveOnly && !orphanActive) continue;
                    if (q && !matchesZoneQuery(orphan, q)) continue;
                    targetWrap.appendChild(buildZoneCard(orphan, { isChild: false }));
                    renderedCount += 1;
                }

                syncExpandAllBtn();

                if (renderedCount === 0) {
                    const empty = document.createElement("div");
                    empty.style.cssText = "padding:18px;text-align:center;color:#8b949e;font-size:11px;";
                    empty.textContent = isZh ? "当前筛选条件下没有匹配的战斗地图。" : "No matching combat zones.";
                    targetWrap.appendChild(empty);
                }
            }

            searchDebounced = bindImeDebouncedInput(searchInp, (val) => {
                combatEphUiState.searchQuery = val;
                renderZoneCardsInto(listWrap);
            }, 300);
            renderZoneCardsInto(listWrap);

            zoneCard.appendChild(listWrap);
            host.appendChild(zoneCard);
            return;
        }

        // =====================================================================
        // 4B. VIEW: Searchable & Sortable Global-Minimum Drop Pricing Summary
        // =====================================================================
        const sumCard = document.createElement("div");
        sumCard.className = "ict-card";
        sumCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const sumToolbar = document.createElement("div");
        sumToolbar.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

        const dropSearchInp = document.createElement("input");
        dropSearchInp.type = "text";
        dropSearchInp.dataset.ictimeFocusKey = "ce-sum-search";
        dropSearchInp.value = combatEphUiState.dropSearchQuery || "";
        dropSearchInp.placeholder = isZh ? "搜索掉落物、地图或配装名（支持中文拼音输入）..." : "Filter drops, zones, or loadouts...";
        dropSearchInp.style.cssText = "padding:4px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#fff;font-size:11px;";
        let dropSearchDebounced = null;
        const dropSearchWrap = wrapClearableSearchInput(dropSearchInp, {
            wrapperCss: "flex:1;min-width:170px;",
            debouncedHandle: { cancel: () => dropSearchDebounced?.cancel?.() },
            onClear: () => {
                combatEphUiState.dropSearchQuery = "";
                renderDropSummaryInto(sumResultsWrap);
            },
        });

        const partySeg = document.createElement("div");
        partySeg.className = "ict-seg";
        for (const [pfKey, pfLbl] of [
            ["all", isZh ? "全部" : "All"],
            ["1p", isZh ? "仅 1P" : "1P Only"],
            ["party", isZh ? "仅 2P/3P" : "2P/3P"],
        ]) {
            const pb = document.createElement("button");
            pb.type = "button";
            pb.className = `ict-seg-btn${combatEphUiState.dropPartyFilter === pfKey ? " is-active" : ""}`;
            pb.textContent = pfLbl;
            pb.addEventListener("click", () => {
                combatEphUiState.dropPartyFilter = pfKey;
                renderCombatEphSubPanel(host);
            });
            partySeg.appendChild(pb);
        }

        const sortSel = document.createElement("select");
        sortSel.style.cssText = "padding:4px 7px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#fff;font-size:11px;";
        for (const [sk, sl] of [
            ["time", isZh ? "按单件总工时 ↑" : "Total Time ↑"],
            ["dph", isZh ? "按掉落/时 ↓" : "Drops/hr ↓"],
            ["zone", isZh ? "按最优地图" : "By Zone"],
        ]) {
            const o = document.createElement("option");
            o.value = sk;
            o.textContent = sl;
            if (combatEphUiState.dropSortKey === sk) o.selected = true;
            sortSel.appendChild(o);
        }
        sortSel.addEventListener("change", () => {
            combatEphUiState.dropSortKey = sortSel.value;
            renderCombatEphSubPanel(host);
        });

        sumToolbar.append(dropSearchWrap || dropSearchInp, partySeg, sortSel);
        sumCard.appendChild(sumToolbar);

        const sumResultsWrap = document.createElement("div");

        function renderDropSummaryInto(targetWrap) {
            targetWrap.replaceChildren();
            const dq = String(combatEphUiState.dropSearchQuery || "").trim().toLowerCase();
            const filteredDrops = activeDrops.filter((p) => {
                if (combatEphUiState.dropPartyFilter === "1p" && p.partySize !== 1) return false;
                if (combatEphUiState.dropPartyFilter === "party" && p.partySize <= 1) return false;
                if (!dq) return true;
                const zh = getSafePanelItemName(p.itemHrid).toLowerCase();
                const en = (state.itemDetailMap?.[p.itemHrid]?.name || "").toLowerCase();
                return zh.includes(dq)
                    || en.includes(dq)
                    || p.itemHrid.includes(dq)
                    || p.zoneName.toLowerCase().includes(dq)
                    || (p.loadoutName || "").toLowerCase().includes(dq);
            });

            filteredDrops.sort((a, b) => {
                if (combatEphUiState.dropSortKey === "dph") {
                    return b.dropsPerHour - a.dropsPerHour;
                }
                if (combatEphUiState.dropSortKey === "zone") {
                    const cmp = a.zoneName.localeCompare(b.zoneName);
                    return cmp !== 0 ? cmp : a.secondsPerItem - b.secondsPerItem;
                }
                return a.secondsPerItem - b.secondsPerItem;
            });

            if (activeDrops.length === 0) {
                const empty = document.createElement("div");
                empty.style.cssText = "color:#8b949e;font-size:11px;padding:18px;text-align:center;";
                empty.textContent = isZh
                    ? "尚未配置任何地图的 EPH。切回「地图与 EPH 配置」运行自动模拟或填写 EPH 即可生成。"
                    : "No zone EPH configured yet. Switch to Zones tab to run simulation or enter EPH.";
                targetWrap.appendChild(empty);
            } else if (filteredDrops.length === 0) {
                const empty = document.createElement("div");
                empty.style.cssText = "color:#8b949e;font-size:11px;padding:18px;text-align:center;";
                empty.textContent = isZh ? "没有符合筛选条件的掉落物品。" : "No matching drop items.";
                targetWrap.appendChild(empty);
            } else {
                const sumWrap = document.createElement("div");
                sumWrap.className = "ict-table-wrap ict-scroll";
                const sTable = document.createElement("table");
                sTable.className = "ict-table";
                sTable.innerHTML = `<thead><tr><th style="text-align:left;">${isZh ? "战斗掉落物品" : "Item"}</th><th style="text-align:left;">${isZh ? "最优来源（最低工时）" : "Best Source"}</th><th style="text-align:right;">${isZh ? "掉落/时" : "Drops/hr"}</th><th class="ict-col-wide" style="text-align:right;">${isZh ? "战斗耗时" : "Combat"}</th><th class="ict-col-wide" style="text-align:right;">${isZh ? "消耗品耗时" : "Cons."}</th><th style="text-align:right;">${isZh ? "单件总工时" : "Total Time"}</th></tr></thead>`;
                const sBody = document.createElement("tbody");
                for (const p of filteredDrops) {
                    const tr = document.createElement("tr");
                    const isParty = p.partySize > 1;
                    const pStyle = isParty
                        ? "background:rgba(240,180,41,0.14);color:#f0b429;border:1px solid rgba(240,180,41,0.35);"
                        : "background:rgba(88,166,255,0.14);color:#79b8ff;border:1px solid rgba(88,166,255,0.35);";
                    const loadoutHtml = p.loadoutName
                        ? ` <span style="color:#6e7681;font-size:10px;">· ${escapeRcHtml(p.loadoutName)}</span>`
                        : "";
                    tr.innerHTML = `<td style="padding:5px;font-weight:600;color:#e6edf3;"><div style="display:flex;align-items:center;gap:5px;">${itemIconHtml(p.itemHrid, 16)}<span>${escapeRcHtml(getSafePanelItemName(p.itemHrid))}</span></div></td><td style="padding:5px;color:#9aa4bf;"><div style="display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;">${getCombatZoneIconHtml(p.zoneHrid, null, 15)}<span>${escapeRcHtml(p.zoneName)}</span> <span style="color:#c9d1d9;">T${p.tier}</span> <span style="padding:0 5px;border-radius:3px;font-size:10px;font-weight:700;${pStyle}">${p.partySize}P</span> <span style="color:#8b949e;">${p.eph} EPH</span>${loadoutHtml}</div></td><td style="text-align:right;padding:5px;color:#f0b429;">${fmtRcNum(p.dropsPerHour, 2)}/h</td><td class="ict-col-wide" style="text-align:right;padding:5px;">${formatAutoDuration(p.combatSecondsPerItem)}</td><td class="ict-col-wide" style="text-align:right;padding:5px;color:#bc8cff;">${p.consumableSecondsPerItem > 0 ? formatAutoDuration(p.consumableSecondsPerItem) : "0"}</td><td style="text-align:right;padding:5px;color:#3fb950;font-weight:700;">${formatAutoDuration(p.secondsPerItem)}</td>`;
                    sBody.appendChild(tr);
                }
                sTable.appendChild(sBody);
                sumWrap.appendChild(sTable);
                targetWrap.appendChild(sumWrap);
            }
        }

        dropSearchDebounced = bindImeDebouncedInput(dropSearchInp, (val) => {
            combatEphUiState.dropSearchQuery = val;
            renderDropSummaryInto(sumResultsWrap);
        }, 300);
        renderDropSummaryInto(sumResultsWrap);

        sumCard.appendChild(sumResultsWrap);
        host.appendChild(sumCard);
    }
