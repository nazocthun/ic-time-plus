    // =========================================================================
    // [ICTime-Mod] Unified DOM Mutation Hub
    // Replaces 4 redundant document.body MutationObservers with a single
    // shared observer and fast-path filtering (fixes BattleLoot firing on
    // every unrelated DOM tick across the entire game page).
    // =========================================================================
    const BATTLE_PANEL_SELECTOR = '[class^="BattlePanel_battleUnitBattleInfo"], [class*="BattlePanel_lootedItems"]';

    function createDomMutationHub() {
        let observer = null;
        const handlers = new Map();

        function dispatch(mutations) {
            if (state.isShutDown || handlers.size === 0) return;

            let needBattleLoot = false;
            let needTaskTime = false;
            let needTimeCalcUi = false;
            const addedTooltips = [];

            const watchBattle = handlers.has("battleLoot");
            const watchTask = handlers.has("taskTime");
            const watchTooltip = handlers.has("tooltips");
            const isTabButtonVisible = Boolean(
                state.timeCalculatorTabButton?.isConnected &&
                typeof isTimeCalculatorRootVisible === "function" &&
                isTimeCalculatorRootVisible(state.timeCalculatorTabButton)
            );
            const watchTimeCalc = handlers.has("timeCalcUi") && !isTabButtonVisible;

            for (let i = 0; i < mutations.length; i += 1) {
                const mutation = mutations[i];
                const rawTarget = mutation.target;
                const elTarget = rawTarget instanceof Element ? rawTarget : rawTarget?.parentElement;

                // Fast skip mutations caused by ICTime's own injected DOM or known external task overlays
                if (elTarget?.classList) {
                    if (elTarget.closest?.(".ictime-battle-loot-time, .ictime-task-time, .mwi-personal-task-art, .mwi-personal-task-dungeons, .ictime-rare-chain-panel, .ictime-combat-eph-panel")) {
                        continue;
                    }
                }

                if (watchBattle && !needBattleLoot) {
                    if (elTarget?.closest?.(BATTLE_PANEL_SELECTOR)) {
                        needBattleLoot = true;
                    }
                }

                if (watchTask && !needTaskTime) {
                    if (elTarget?.closest?.(TASK_LIST_SELECTOR)) {
                        needTaskTime = true;
                    }
                }

                if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
                    const added = mutation.addedNodes;
                    for (let j = 0; j < added.length; j += 1) {
                        const node = added[j];
                        if (!(node instanceof HTMLElement)) continue;

                        if (watchTooltip && node.classList.contains("MuiTooltip-popper")) {
                            addedTooltips.push(node);
                        }
                        if (watchBattle && !needBattleLoot) {
                            if (node.matches?.(BATTLE_PANEL_SELECTOR) || node.querySelector?.(BATTLE_PANEL_SELECTOR)) {
                                needBattleLoot = true;
                            }
                        }
                        if (watchTask && !needTaskTime) {
                            if (node.matches?.(TASK_LIST_SELECTOR) || node.querySelector?.(TASK_LIST_SELECTOR)) {
                                needTaskTime = true;
                            }
                        }
                        if (watchTimeCalc && !needTimeCalcUi) {
                            if (shouldObserveTimeCalculatorRootNode(node)) {
                                needTimeCalcUi = true;
                            }
                        }
                    }
                }
            }

            if (watchTooltip && (addedTooltips.length > 0 || state.detailPanel)) {
                handlers.get("tooltips")(addedTooltips);
            }
            if (needBattleLoot) {
                handlers.get("battleLoot")();
            }
            if (needTaskTime) {
                handlers.get("taskTime")();
            }
            if (needTimeCalcUi) {
                handlers.get("timeCalcUi")();
            }
        }

        function ensureStarted() {
            if (observer || !document.body) return;
            observer = new MutationObserver(dispatch);
            observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        }

        return {
            register(name, fn) {
                handlers.set(name, fn);
                ensureStarted();
            },
            unregister(name) {
                handlers.delete(name);
                if (handlers.size === 0 && observer) {
                    observer.disconnect();
                    observer = null;
                }
            },
            disconnectAll() {
                handlers.clear();
                if (observer) {
                    observer.disconnect();
                    observer = null;
                }
            },
        };
    }

    const domMutationHub = createDomMutationHub();

    // Shared UI helper: preserves both outer ancestor scroll positions,
    // keyed inner scroll containers ([data-ictime-scroll-key]), and active
    // input focus ([data-ictime-focus-key]) across panel re-renders.
    function runWithPreservedScroll(host, renderFn) {
        if (!host) {
            renderFn();
            return;
        }
        const ancestorScrolls = [];
        let cur = host;
        while (cur && cur !== document.documentElement) {
            if (cur.scrollTop > 0 || cur.scrollLeft > 0) {
                ancestorScrolls.push([cur, cur.scrollTop, cur.scrollLeft]);
            }
            cur = cur.parentElement;
        }
        const innerScrolls = new Map();
        host.querySelectorAll("[data-ictime-scroll-key]").forEach((el) => {
            innerScrolls.set(el.dataset.ictimeScrollKey, [el.scrollTop, el.scrollLeft]);
        });

        let focusKey = "";
        let selStart = null;
        let selEnd = null;
        const activeEl = document.activeElement;
        if (activeEl && host.contains(activeEl) && activeEl.dataset?.ictimeFocusKey) {
            focusKey = activeEl.dataset.ictimeFocusKey;
            try {
                if (typeof activeEl.selectionStart === "number") {
                    selStart = activeEl.selectionStart;
                    selEnd = activeEl.selectionEnd;
                }
            } catch (_err) {}
        }

        renderFn();

        const restore = () => {
            if (innerScrolls.size > 0) {
                host.querySelectorAll("[data-ictime-scroll-key]").forEach((el) => {
                    const saved = innerScrolls.get(el.dataset.ictimeScrollKey);
                    if (saved) {
                        el.scrollTop = saved[0];
                        el.scrollLeft = saved[1];
                    }
                });
            }
            for (let i = 0; i < ancestorScrolls.length; i += 1) {
                const [el, st, sl] = ancestorScrolls[i];
                if (el.isConnected) {
                    el.scrollTop = st;
                    el.scrollLeft = sl;
                }
            }
            if (focusKey) {
                const candidates = host.querySelectorAll("[data-ictime-focus-key]");
                let nextEl = null;
                for (let i = 0; i < candidates.length; i += 1) {
                    if (candidates[i].dataset.ictimeFocusKey === focusKey) {
                        nextEl = candidates[i];
                        break;
                    }
                }
                if (nextEl && typeof nextEl.focus === "function") {
                    try {
                        nextEl.focus({ preventScroll: true });
                        if (selStart !== null && typeof nextEl.setSelectionRange === "function" && nextEl.type !== "number") {
                            nextEl.setSelectionRange(selStart, selEnd ?? selStart);
                        }
                    } catch (_err) {}
                }
            }
        };

        restore();
        requestAnimationFrame(restore);
    }

    function createDebouncedCallback(fn, waitMs = 120) {
        let timer = 0;
        function debounced(...args) {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                timer = 0;
                fn(...args);
            }, waitMs);
        }
        debounced.cancel = () => {
            if (timer) {
                clearTimeout(timer);
                timer = 0;
            }
        };
        return debounced;
    }

    function bindImeDebouncedInput(inputEl, onCommit, delayMs = 300) {
        if (!inputEl) return null;
        let isComposing = false;
        const debounced = createDebouncedCallback((val) => onCommit(val), delayMs);
        inputEl.addEventListener("compositionstart", () => {
            isComposing = true;
            debounced.cancel();
        });
        inputEl.addEventListener("compositionend", () => {
            isComposing = false;
            debounced(inputEl.value);
        });
        inputEl.addEventListener("input", (ev) => {
            if (isComposing || ev?.isComposing) return;
            debounced(inputEl.value);
        });
        return debounced;
    }

    function wrapClearableSearchInput(inputEl, { onClear, debouncedHandle = null, wrapperCss = "" } = {}) {
        if (!inputEl) return null;
        const wrap = document.createElement("div");
        wrap.className = "ict-search-wrap";
        wrap.style.cssText = `position:relative;display:inline-flex;align-items:center;${wrapperCss}`;

        inputEl.style.width = "100%";
        inputEl.style.boxSizing = "border-box";
        inputEl.style.paddingRight = "24px";

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "ict-search-clear";
        clearBtn.textContent = "×";
        const zh = typeof isZh !== "undefined" ? Boolean(isZh) : true;
        clearBtn.title = zh ? "清空" : "Clear";
        clearBtn.setAttribute("aria-label", "Clear");

        function syncClearBtn() {
            clearBtn.style.display = inputEl.value ? "inline-flex" : "none";
        }
        syncClearBtn();

        inputEl.addEventListener("input", syncClearBtn);
        inputEl.addEventListener("compositionend", syncClearBtn);
        inputEl.addEventListener("change", syncClearBtn);

        clearBtn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
        });
        clearBtn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            debouncedHandle?.cancel?.();
            inputEl.value = "";
            syncClearBtn();
            onClear?.("");
            inputEl.focus({ preventScroll: true });
        });

        wrap.syncClearBtn = syncClearBtn;
        wrap.append(inputEl, clearBtn);
        return wrap;
    }

    function computeCharacterCalcFingerprint(obj) {
        if (!obj || typeof obj !== "object") return "";
        const skills = [];
        for (const sk of getContainerValues(obj.characterSkillMap)) {
            if (sk?.skillHrid) {
                skills.push(`${sk.skillHrid}:${Number(sk.level || 0)}`);
            }
        }
        skills.sort();

        const equipped = [];
        const maxEnhByHrid = new Map();
        const itemMap = state.itemDetailMap;
        for (const it of getContainerValues(obj.characterItemMap)) {
            if (!it?.itemHrid) continue;
            const cnt = Number(it.count || 0);
            if (!Number.isFinite(cnt) || cnt <= 0) continue;
            const enh = Math.max(0, Number(it.enhancementLevel || 0));
            const loc = String(it.itemLocationHrid || "");
            if (loc && loc !== "/item_locations/inventory") {
                equipped.push(`${loc}:${it.itemHrid}:${enh}`);
            }
            if (enh > 0 || itemMap?.[it.itemHrid]?.equipmentDetail) {
                const prev = maxEnhByHrid.get(it.itemHrid);
                if (prev === undefined || enh > prev) maxEnhByHrid.set(it.itemHrid, enh);
            }
        }
        equipped.sort();
        const enhSig = Array.from(maxEnhByHrid.entries())
            .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
            .map(([h, e]) => `${h}:${e}`);

        const charInfo = obj.characterInfo || null;
        const labyrinthCaps = charInfo
            ? [charInfo.labyrinthTorchCap || 0, charInfo.labyrinthShroudCap || 0, charInfo.labyrinthBeaconCap || 0]
            : null;

        const ser = (c) => (c instanceof Map ? Array.from(c.entries()) : (c || null));

        return JSON.stringify([
            state.runtimeCharacterId || 0,
            skills,
            equipped,
            enhSig,
            ser(obj.characterHouseRoomMap),
            ser(obj.actionTypeDrinkSlotsMap),
            ser(obj.actionTypeFoodSlotsMap),
            ser(obj.characterLoadoutDict),
            ser(obj.characterTalismanMap),
            obj.characterSetting || null,
            obj.characterLabyrinth || null,
            labyrinthCaps,
            ser(obj.communityActionTypeBuffsDict),
            ser(obj.houseActionTypeBuffsDict),
            ser(obj.achievementActionTypeBuffsDict),
            ser(obj.personalActionTypeBuffsDict),
            ser(obj.consumableActionTypeBuffsDict),
            ser(obj.equipmentActionTypeBuffsDict),
            ser(obj.mooPassActionTypeBuffsDict),
            ser(obj.guildActionTypeBuffsDict),
            ser(obj.skillingActionTypeBuffsDict),
            ser(obj.skillingActionHridBuffsDict),
        ]);
    }
