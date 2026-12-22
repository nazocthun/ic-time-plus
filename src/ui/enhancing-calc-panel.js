    // =========================================================================
    // [ICTime-Mod] IronCow Enhancing Calculator Panel UI
    // =========================================================================

    const ENHANCING_TEA_SHORT_NAMES_ZH = {
        "/items/enhancing_tea": "强化茶",
        "/items/super_enhancing_tea": "超强茶",
        "/items/ultra_enhancing_tea": "究极茶",
        "/items/blessed_tea": "祝福茶",
        "/items/wisdom_tea": "经验茶",
    };

    const ENHANCING_TEA_SHORT_NAMES_EN = {
        "/items/enhancing_tea": "Enh",
        "/items/super_enhancing_tea": "Super",
        "/items/ultra_enhancing_tea": "Ultra",
        "/items/blessed_tea": "Bless",
        "/items/wisdom_tea": "Wis",
    };

    const DEFAULT_ENHANCING_TARGET_PRESETS = [8, 10, 12, 14];

    function loadEnhancingFavorites() {
        try {
            const raw = localStorage.getItem(ENHANCING_FAVS_STORAGE_KEY);
            if (!raw) return new Set();
            const parsed = JSON.parse(raw);
            return new Set(Array.isArray(parsed) ? parsed.filter(Boolean) : []);
        } catch (_e) {
            return new Set();
        }
    }

    function saveEnhancingFavorites(favSet) {
        if (typeof isTestServer !== "undefined" && isTestServer) return;
        try {
            localStorage.setItem(ENHANCING_FAVS_STORAGE_KEY, JSON.stringify(Array.from(favSet)));
        } catch (_e) { /* ignore quota errors */ }
    }

    function loadEnhancingTargetPresets() {
        try {
            const raw = localStorage.getItem(ENHANCING_PRESETS_STORAGE_KEY);
            if (!raw) return DEFAULT_ENHANCING_TARGET_PRESETS.slice();
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return DEFAULT_ENHANCING_TARGET_PRESETS.slice();
            const clean = Array.from(new Set(
                parsed
                    .map((n) => Math.floor(Number(n)))
                    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 20)
            )).sort((a, b) => a - b);
            return clean.length > 0 ? clean : DEFAULT_ENHANCING_TARGET_PRESETS.slice();
        } catch (_e) {
            return DEFAULT_ENHANCING_TARGET_PRESETS.slice();
        }
    }

    function saveEnhancingTargetPresets(presets) {
        if (typeof isTestServer !== "undefined" && isTestServer) return;
        try {
            localStorage.setItem(ENHANCING_PRESETS_STORAGE_KEY, JSON.stringify(presets));
        } catch (_e) { /* ignore quota errors */ }
    }

    const enhancingCalcUiState = {
        selectedItemHrid: "",
        startLevel: 0,
        targetLevel: 10,
        includeBaseItem: true,
        includeTeaCost: true,
        selectedLoadoutId: "auto",
        selectedProtectionHrid: "",
        resultView: "prot", // "prot" | "ladder"
        showWhatIf: false,
        editingPresets: false,
        equipFilterMode: "all", // "all" | "owned" | "fav"
        searchQuery: "",
        paramOverrides: {
            enhancingLevel: null,
            observatoryLevel: null,
            enhancingSuccessPct: null,
            actionSpeedPct: null,
            conservationPct: null,
            baseWisdomPct: null,
            drinkConcentrationPct: null,
            activeTeas: null,
        },
        baseTimeHoursOverride: null,
        protectionTimeHoursOverride: null,
        materialTimeHoursOverrides: {},
        favorites: null,
        targetPresets: null,
    };

    function getEnhancingFavorites() {
        if (!enhancingCalcUiState.favorites) {
            enhancingCalcUiState.favorites = loadEnhancingFavorites();
        }
        return enhancingCalcUiState.favorites;
    }

    function toggleEnhancingFavorite(itemHrid) {
        const favs = getEnhancingFavorites();
        if (favs.has(itemHrid)) favs.delete(itemHrid);
        else favs.add(itemHrid);
        saveEnhancingFavorites(favs);
    }

    function getEnhancingTargetPresets() {
        if (!enhancingCalcUiState.targetPresets) {
            enhancingCalcUiState.targetPresets = loadEnhancingTargetPresets();
        }
        return enhancingCalcUiState.targetPresets;
    }

    function hasAnyEnhancingParamOverride() {
        const ov = enhancingCalcUiState.paramOverrides;
        return Boolean(
            ov.enhancingLevel != null ||
            ov.observatoryLevel != null ||
            ov.enhancingSuccessPct != null ||
            ov.actionSpeedPct != null ||
            ov.conservationPct != null ||
            ov.baseWisdomPct != null ||
            ov.drinkConcentrationPct != null ||
            Array.isArray(ov.activeTeas)
        );
    }

    function resetEnhancingParamOverrides() {
        enhancingCalcUiState.paramOverrides = {
            enhancingLevel: null,
            observatoryLevel: null,
            enhancingSuccessPct: null,
            actionSpeedPct: null,
            conservationPct: null,
            baseWisdomPct: null,
            drinkConcentrationPct: null,
            activeTeas: null,
        };
    }

    function hasAnyEnhancingEconomicOverride() {
        return Boolean(
            enhancingCalcUiState.baseTimeHoursOverride != null ||
            enhancingCalcUiState.protectionTimeHoursOverride != null ||
            Object.values(enhancingCalcUiState.materialTimeHoursOverrides || {}).some((v) => v != null)
        );
    }

    function resetEnhancingEconomicOverrides() {
        enhancingCalcUiState.baseTimeHoursOverride = null;
        enhancingCalcUiState.protectionTimeHoursOverride = null;
        enhancingCalcUiState.materialTimeHoursOverrides = {};
    }

    function parseOptionalHoursToSeconds(raw) {
        if (raw == null || String(raw).trim() === "") return null;
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) return null;
        return n * 3600;
    }

    function fmtEnhDuration(sec) {
        if (sec == null || !Number.isFinite(sec)) return "∞";
        if (sec <= 0) return "0s";
        if (typeof formatAutoDuration === "function") return formatAutoDuration(sec);
        if (sec >= 86400) return `${(sec / 86400).toFixed(2)}d`;
        if (sec >= 3600) return `${(sec / 3600).toFixed(2)}h`;
        if (sec >= 60) return `${(sec / 60).toFixed(1)}m`;
        return `${sec.toFixed(1)}s`;
    }

    function fmtEnhCount(val) {
        const n = Math.max(0, Number(val || 0));
        if (!Number.isFinite(n)) return "∞";
        if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
        if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
        if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
        if (n >= 100) return n.toFixed(1);
        if (n >= 10) return n.toFixed(1);
        if (n === 0) return "0";
        return n.toFixed(2).replace(/\.?0+$/, "");
    }

    function fmtEnhXpRate(val) {
        const n = Math.max(0, Number(val || 0));
        if (!Number.isFinite(n)) return "0";
        if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
        if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
        return Math.round(n).toLocaleString();
    }

    function fmtEnhHoursInputValue(val) {
        if (val == null || val === "") return "";
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0) return "";
        return String(n);
    }

    function fmtEnhAutoHoursPlaceholder(sec) {
        if (sec == null || !Number.isFinite(sec)) return isZh ? "手动填小时" : "Hours";
        if (sec === 0) return "0";
        const h = sec / 3600;
        if (h >= 10) return h.toFixed(1);
        if (h >= 1) return h.toFixed(2);
        return h.toFixed(3);
    }

    function makeEnhIconEl(itemHrid, size = 16) {
        if (itemHrid && typeof createIconSvg === "function" && typeof getIconHrefByItemHrid === "function") {
            const wrap = document.createElement("span");
            wrap.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;flex-shrink:0;`;
            wrap.appendChild(createIconSvg(getIconHrefByItemHrid(itemHrid), size));
            return wrap;
        }
        return null;
    }

    function createEnhModalShell(id, titleText, subtitleText, borderColor = "rgba(88,166,255,0.42)") {
        const existing = document.getElementById(id);
        if (existing) existing.remove();

        const overlay = document.createElement("div");
        overlay.id = id;
        overlay.style.cssText = "position:fixed;inset:0;z-index:999999;background:rgba(5,8,15,0.74);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;";

        const card = document.createElement("div");
        card.style.cssText = `width:min(900px,95vw);max-height:90vh;display:flex;flex-direction:column;background:#101422;color:#e6edf3;border:1px solid ${borderColor};border-radius:12px;box-shadow:0 20px 56px rgba(0,0,0,0.72);overflow:hidden;font-size:12px;`;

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

        const header = document.createElement("div");
        header.style.cssText = "flex-shrink:0;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:12px 16px;background:#161b2e;border-bottom:1px solid rgba(255,255,255,0.12);";

        const titleBox = document.createElement("div");
        const titleEl = document.createElement("div");
        titleEl.style.cssText = "font-size:14px;font-weight:800;color:#fff;";
        titleEl.textContent = titleText;
        titleBox.appendChild(titleEl);
        if (subtitleText) {
            const subEl = document.createElement("div");
            subEl.style.cssText = "font-size:11px;color:#9aa4bf;margin-top:3px;";
            subEl.textContent = subtitleText;
            titleBox.appendChild(subEl);
        }

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.textContent = "✕";
        closeBtn.title = isZh ? "关闭" : "Close";
        closeBtn.style.cssText = "width:28px;height:28px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:#0f1422;color:#cbd5e1;cursor:pointer;font-size:14px;line-height:1;flex-shrink:0;";
        closeBtn.addEventListener("click", closeModal);

        header.append(titleBox, closeBtn);

        const body = document.createElement("div");
        body.className = "ict-scroll";
        body.style.cssText = "flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px;";

        card.append(header, body);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        return { overlay, body, closeModal };
    }

    function openEnhancingUpstreamModal(itemHrid, neededCount = 1) {
        if (!itemHrid) return;
        const name = typeof getSafePanelItemName === "function" ? getSafePanelItemName(itemHrid) : itemHrid;
        const { body } = createEnhModalShell(
            "ictime-enh-upstream-modal",
            isZh ? `完整来源链路：${name}` : `Upstream Cost Chain: ${name}`,
            isZh ? `数量：${fmtEnhCount(neededCount)} 个 · 按当前铁牛工时体系展开` : `Qty: ${fmtEnhCount(neededCount)} · IronCow time breakdown`,
            "rgba(88,166,255,0.42)"
        );
        if (typeof renderUpstreamCostTreeNode === "function") {
            body.appendChild(renderUpstreamCostTreeNode(itemHrid, neededCount, 0, new Set(), false));
        } else {
            const empty = document.createElement("div");
            empty.style.cssText = "color:#9aa4bf;";
            empty.textContent = isZh ? "来源树渲染组件未加载" : "Upstream tree unavailable";
            body.appendChild(empty);
        }
    }

    function openEnhancingMirrorModal(itemHrid, mirrorPlan, bestRow) {
        if (!mirrorPlan?.mirrorMerge) return;
        const merge = mirrorPlan.mirrorMerge;
        const name = typeof getSafePanelItemName === "function" ? getSafePanelItemName(itemHrid) : itemHrid;
        const saved = bestRow && Number.isFinite(bestRow.totalSeconds) ? bestRow.totalSeconds - mirrorPlan.totalSeconds : 0;
        const { body } = createEnhModalShell(
            "ictime-enh-mirror-modal",
            isZh ? `贤者之镜合成方案：+${mirrorPlan.targetLevel} ${name}` : `Philosopher's Mirror Plan: +${mirrorPlan.targetLevel} ${name}`,
            isZh
                ? `总耗时 ${fmtEnhDuration(mirrorPlan.totalSeconds)}${saved > 0 ? ` · 比普通强化省 ${fmtEnhDuration(saved)}` : ""}`
                : `Total ${fmtEnhDuration(mirrorPlan.totalSeconds)}${saved > 0 ? ` · saves ${fmtEnhDuration(saved)}` : ""}`,
            "rgba(188,140,255,0.52)"
        );

        const tbl = document.createElement("table");
        tbl.className = "ict-table";
        const thead = document.createElement("thead");
        thead.innerHTML = isZh
            ? `<tr><th style="text-align:left;">投入项目</th><th style="text-align:right;">数量</th><th style="text-align:right;">单件工时</th><th style="text-align:right;">合计工时</th></tr>`
            : `<tr><th style="text-align:left;">Input</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Unit Time</th><th style="text-align:right;">Subtotal</th></tr>`;
        tbl.appendChild(thead);

        const tbody = document.createElement("tbody");
        const addRow = (hrid, label, qty, unitSec, totalSec, color = "#e6edf3") => {
            const tr = document.createElement("tr");
            const tdName = document.createElement("td");
            tdName.style.cssText = "padding:6px 5px;";
            const inner = document.createElement("div");
            inner.style.cssText = "display:flex;align-items:center;gap:6px;";
            const ic = makeEnhIconEl(hrid, 16);
            if (ic) inner.appendChild(ic);
            const span = document.createElement("span");
            span.textContent = label;
            span.style.color = color;
            if (hrid) {
                span.style.cursor = "pointer";
                span.style.textDecoration = "underline dotted rgba(255,255,255,0.3)";
                span.addEventListener("click", () => openEnhancingUpstreamModal(hrid, Math.max(1, qty)));
            }
            inner.appendChild(span);
            tdName.appendChild(inner);
            tr.appendChild(tdName);

            const tdQ = document.createElement("td");
            tdQ.style.cssText = "padding:6px 5px;text-align:right;color:#cbd5e1;";
            tdQ.textContent = fmtEnhCount(qty);
            const tdU = document.createElement("td");
            tdU.style.cssText = "padding:6px 5px;text-align:right;color:#9aa4bf;";
            tdU.textContent = unitSec == null ? "—" : fmtEnhDuration(unitSec);
            const tdT = document.createElement("td");
            tdT.style.cssText = `padding:6px 5px;text-align:right;font-weight:600;color:${color};`;
            tdT.textContent = fmtEnhDuration(totalSec);
            tr.append(tdQ, tdU, tdT);
            tbody.appendChild(tr);
        };

        for (const inp of merge.equipment || []) {
            addRow(
                inp.itemHrid,
                `+${inp.level} ${getSafePanelItemName(inp.itemHrid)}`,
                inp.count,
                inp.seconds,
                inp.count * inp.seconds,
                "#79b8ff"
            );
        }
        addRow(
            PHILOSOPHERS_MIRROR_HRID,
            getSafePanelItemName(PHILOSOPHERS_MIRROR_HRID),
            merge.mirrorCount,
            merge.mirrorSeconds,
            merge.mirrorCount * merge.mirrorSeconds,
            "#d2a8ff"
        );
        addRow("", isZh ? "合成动作与茶耗" : "Merge Actions & Tea", 1, null, (merge.actionSeconds || 0) + (merge.teaSeconds || 0), "#9aa4bf");

        tbl.appendChild(tbody);
        const cardWrap = document.createElement("div");
        cardWrap.className = "ict-card";
        cardWrap.appendChild(tbl);
        body.appendChild(cardWrap);
    }

    function openEnhancingRowDetailModal(comp, row) {
        if (!comp || !row) return;
        const itemName = getSafePanelItemName(comp.itemHrid);
        const protText = row.protectAt > 0
            ? (isZh ? `+${row.protectAt} 起保护` : `Protect from +${row.protectAt}`)
            : (isZh ? "不保护" : "No protection");
        const { body } = createEnhModalShell(
            "ictime-enh-detail-modal",
            isZh ? `强化明细：${itemName} +${row.startLevel} → +${row.targetLevel}` : `Enhancing Detail: ${itemName} +${row.startLevel} → +${row.targetLevel}`,
            `${protText} · ${isZh ? `期望 ${fmtEnhCount(row.attempts)} 次 · 单次 ${comp.params.attemptSeconds.toFixed(2)}s · 总工时 ${fmtEnhDuration(row.totalSeconds)}` : `${fmtEnhCount(row.attempts)} attempts · ${comp.params.attemptSeconds.toFixed(2)}s/att · Total ${fmtEnhDuration(row.totalSeconds)}`}`,
            row.isBest ? "rgba(63,185,80,0.55)" : "rgba(88,166,255,0.42)"
        );

        // 1. Time composition card
        const secCard = document.createElement("div");
        secCard.className = "ict-card";
        const secTitle = document.createElement("div");
        secTitle.style.cssText = "font-size:12px;font-weight:700;color:#79b8ff;margin-bottom:8px;";
        secTitle.textContent = isZh ? "铁牛工时构成" : "IronCow Time Breakdown";
        secCard.appendChild(secTitle);

        const tbl = document.createElement("table");
        tbl.className = "ict-table";
        tbl.innerHTML = isZh
            ? `<thead><tr><th style="text-align:left;">项目</th><th style="text-align:right;">数量</th><th style="text-align:right;">单件工时</th><th style="text-align:right;">合计工时</th></tr></thead>`
            : `<thead><tr><th style="text-align:left;">Item</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Unit Time</th><th style="text-align:right;">Subtotal</th></tr></thead>`;
        const tbody = document.createElement("tbody");

        const appendBreakRow = (hrid, label, qtyText, unitText, totalText, opts = {}) => {
            const tr = document.createElement("tr");
            if (opts.bold) tr.style.background = "rgba(88,166,255,0.08)";
            const tdL = document.createElement("td");
            tdL.style.cssText = "padding:5px;";
            const inner = document.createElement("div");
            inner.style.cssText = "display:flex;align-items:center;gap:6px;";
            const ic = hrid ? makeEnhIconEl(hrid, 16) : null;
            if (ic) inner.appendChild(ic);
            const span = document.createElement("span");
            span.textContent = label;
            span.style.color = opts.color || "#e6edf3";
            if (opts.bold) span.style.fontWeight = "700";
            if (hrid && !opts.noLink && hrid !== "/items/coin") {
                span.style.cursor = "pointer";
                span.style.textDecoration = "underline dotted rgba(255,255,255,0.35)";
                span.title = isZh ? "点击查看完整上游来源链路" : "Click to view upstream chain";
                span.addEventListener("click", () => openEnhancingUpstreamModal(hrid, opts.linkQty || 1));
            }
            inner.appendChild(span);
            tdL.appendChild(inner);

            const tdQ = document.createElement("td");
            tdQ.style.cssText = "padding:5px;text-align:right;color:#cbd5e1;";
            tdQ.textContent = qtyText;
            const tdU = document.createElement("td");
            tdU.style.cssText = "padding:5px;text-align:right;color:#9aa4bf;";
            tdU.textContent = unitText;
            const tdT = document.createElement("td");
            tdT.style.cssText = `padding:5px;text-align:right;color:${opts.totalColor || opts.color || "#e6edf3"};font-weight:${opts.bold ? "700" : "600"};`;
            tdT.textContent = totalText;
            tr.append(tdL, tdQ, tdU, tdT);
            tbody.appendChild(tr);
        };

        if (comp.includeBaseItem) {
            appendBreakRow(
                comp.itemHrid,
                isZh ? `装备本体 · ${itemName}` : `Base · ${itemName}`,
                "1",
                comp.econ.baseItem.unpriced ? (isZh ? "∞ 未配置" : "∞ Unpriced") : fmtEnhDuration(comp.econ.baseItem.effectiveSeconds),
                fmtEnhDuration(row.baseItemSeconds),
                { color: comp.econ.baseItem.unpriced ? "#f0b429" : "#e6edf3", totalColor: comp.econ.baseItem.unpriced ? "#f0b429" : "#79b8ff" }
            );
        }

        for (const m of row.materialEntries) {
            appendBreakRow(
                m.itemHrid,
                m.name,
                fmtEnhCount(m.totalCount),
                m.isCoin ? (isZh ? "0（不折算）" : "0") : (m.unpriced ? (isZh ? "∞ 未配置" : "∞ Unpriced") : fmtEnhDuration(m.unitSeconds)),
                m.isCoin ? "0s" : fmtEnhDuration(m.totalSeconds),
                {
                    color: m.unpriced ? "#f0b429" : (m.isCoin ? "#9aa4bf" : "#e6edf3"),
                    totalColor: m.unpriced ? "#f0b429" : "#cbd5e1",
                    linkQty: m.totalCount,
                }
            );
        }

        if (row.protectsConsumed > 0) {
            const pUnpriced = !Number.isFinite(row.protectionTotalSeconds);
            appendBreakRow(
                row.protectionItemHrid,
                isZh ? `保护消耗 · ${row.protectionItemName}` : `Protection · ${row.protectionItemName}`,
                `${fmtEnhCount(row.protectsConsumed)}${comp.params.conservationFraction > 0 ? ` (${isZh ? "原" : "raw"} ${fmtEnhCount(row.protectsRaw)})` : ""}`,
                pUnpriced ? (isZh ? "∞ 未配置" : "∞ Unpriced") : fmtEnhDuration(row.protectionUnitSeconds),
                fmtEnhDuration(row.protectionTotalSeconds),
                { color: pUnpriced ? "#f0b429" : "#d2a8ff", totalColor: pUnpriced ? "#f0b429" : "#d2a8ff", linkQty: row.protectsConsumed }
            );
        }

        appendBreakRow(
            "",
            isZh ? "强化挂机动作" : "Enhancing Actions",
            fmtEnhCount(row.attempts),
            `${comp.params.attemptSeconds.toFixed(2)}s`,
            fmtEnhDuration(row.actionSeconds),
            { color: "#3fb950", totalColor: "#3fb950", noLink: true }
        );

        if (comp.includeTeaCost && comp.params.teaBreakdown.length > 0) {
            for (const tea of comp.params.teaBreakdown) {
                const totalTeaQty = tea.countPerAttempt * row.attempts;
                const totalTeaSec = tea.secPerAttempt * row.attempts;
                appendBreakRow(
                    tea.itemHrid,
                    isZh ? `茶饮 · ${tea.name}` : `Tea · ${tea.name}`,
                    fmtEnhCount(totalTeaQty),
                    tea.unpriced ? (isZh ? "∞ 未配置" : "∞ Unpriced") : fmtEnhDuration(tea.unitSeconds),
                    tea.unpriced ? "0s" : fmtEnhDuration(totalTeaSec),
                    { color: "#bc8cff", totalColor: "#bc8cff", linkQty: totalTeaQty }
                );
            }
        }

        appendBreakRow(
            "",
            isZh ? "合计铁牛总工时" : "Total IronCow Time",
            "—",
            "—",
            fmtEnhDuration(row.totalSeconds),
            { bold: true, color: "#fff", totalColor: Number.isFinite(row.totalSeconds) ? "#3fb950" : "#f0b429", noLink: true }
        );

        tbl.appendChild(tbody);
        secCard.appendChild(tbl);
        body.appendChild(secCard);

        // 2. Per-level success rate table
        if (Array.isArray(row.perLevelSuccessRates) && row.perLevelSuccessRates.length > 0) {
            const rateCard = document.createElement("div");
            rateCard.className = "ict-card";
            const rateTitle = document.createElement("div");
            rateTitle.style.cssText = "font-size:12px;font-weight:700;color:#f0b429;margin-bottom:8px;";
            rateTitle.textContent = isZh
                ? `逐级成功率（成功率系数 ×${comp.params.totalBonus.toFixed(4)}${comp.params.blessedExtraChance > 0 ? ` · 祝福跳级 ${(comp.params.blessedExtraChance * 100).toFixed(2)}%` : ""}）`
                : `Per-Level Success Rates (Multiplier ×${comp.params.totalBonus.toFixed(4)})`;
            rateCard.appendChild(rateTitle);

            const rtbl = document.createElement("table");
            rtbl.className = "ict-table";
            rtbl.innerHTML = isZh
                ? `<thead><tr><th style="text-align:left;">阶段</th><th style="text-align:right;">基础概率</th><th style="text-align:right;">实际成功率</th><th style="text-align:right;">失败率</th><th style="text-align:center;">保护状态</th></tr></thead>`
                : `<thead><tr><th style="text-align:left;">Step</th><th style="text-align:right;">Base</th><th style="text-align:right;">Effective</th><th style="text-align:right;">Fail</th><th style="text-align:center;">Protected</th></tr></thead>`;
            const rtbody = document.createElement("tbody");
            for (const step of row.perLevelSuccessRates) {
                const tr = document.createElement("tr");
                tr.innerHTML = `
                    <td style="padding:4px 5px;color:#e6edf3;font-weight:600;">+${step.fromLevel} → +${step.toLevel}</td>
                    <td style="padding:4px 5px;text-align:right;color:#9aa4bf;">${(step.baseRate * 100).toFixed(1)}%</td>
                    <td style="padding:4px 5px;text-align:right;color:#3fb950;font-weight:600;">${(step.effectiveRate * 100).toFixed(2)}%</td>
                    <td style="padding:4px 5px;text-align:right;color:#f85149;">${(step.failRate * 100).toFixed(2)}%</td>
                    <td style="padding:4px 5px;text-align:center;color:${step.usesProtection ? "#d2a8ff" : "#6e7681"};">${step.usesProtection ? (isZh ? "🛡️ 保护" : "🛡️ Yes") : "—"}</td>
                `;
                rtbody.appendChild(tr);
            }
            rtbl.appendChild(rtbody);
            rateCard.appendChild(rtbl);
            body.appendChild(rateCard);
        }
    }

    function pickDefaultEnhanceableItem(equipList) {
        if (enhancingCalcUiState.selectedItemHrid && equipList.some((e) => e.itemHrid === enhancingCalcUiState.selectedItemHrid)) {
            return enhancingCalcUiState.selectedItemHrid;
        }
        const equipped = equipList.find((e) => e.isEquipped && e.equipmentType === "main_hand") || equipList.find((e) => e.isEquipped);
        if (equipped) return equipped.itemHrid;
        const owned = equipList.find((e) => e.ownedCount > 0);
        if (owned) return owned.itemHrid;
        return equipList[0]?.itemHrid || "";
    }

    function renderEnhancingCalcSubPanel(host) {
        if (typeof ensureCombatPanelStyles === "function") {
            ensureCombatPanelStyles();
        }
        const renderFn = () => renderEnhancingCalcSubPanelInner(host);
        if (typeof runWithPreservedScroll === "function") {
            runWithPreservedScroll(host, renderFn);
        } else {
            renderFn();
        }
    }

    function renderEnhancingCalcSubPanelInner(host) {
        host.replaceChildren();
        const root = document.createElement("div");
        root.className = "ictime-enhancing-calc-panel";
        root.style.cssText = "display:flex;flex-direction:column;gap:10px;color:#e6edf3;font-size:12px;";
        host.appendChild(root);

        const equipList = getEnhanceableEquipmentList();
        if (!equipList.length) {
            const emptyCard = document.createElement("div");
            emptyCard.className = "ict-card";
            emptyCard.style.cssText = "text-align:center;padding:24px;color:#9aa4bf;";
            emptyCard.textContent = isZh ? "未读取到可强化装备数据，请等待游戏初始化完成后再试。" : "No enhanceable equipment data loaded yet.";
            root.appendChild(emptyCard);
            return;
        }

        const prevItem = enhancingCalcUiState.selectedItemHrid;
        const selectedHrid = pickDefaultEnhanceableItem(equipList);
        if (selectedHrid !== prevItem) {
            enhancingCalcUiState.selectedItemHrid = selectedHrid;
            enhancingCalcUiState.selectedProtectionHrid = "";
            enhancingCalcUiState.baseTimeHoursOverride = null;
            enhancingCalcUiState.protectionTimeHoursOverride = null;
            enhancingCalcUiState.materialTimeHoursOverrides = {};
        }

        const selectedItemMeta = equipList.find((e) => e.itemHrid === selectedHrid) || equipList[0];
        const favs = getEnhancingFavorites();
        const rerender = () => renderEnhancingCalcSubPanel(host);

        const buildEngineConfig = () => {
            const matTimeSeconds = {};
            for (const [hrid, hrs] of Object.entries(enhancingCalcUiState.materialTimeHoursOverrides || {})) {
                const sec = parseOptionalHoursToSeconds(hrs);
                if (sec != null) matTimeSeconds[hrid] = sec;
            }
            return {
                itemHrid: selectedHrid,
                startLevel: enhancingCalcUiState.startLevel,
                targetLevel: enhancingCalcUiState.targetLevel,
                includeBaseItem: enhancingCalcUiState.includeBaseItem,
                includeTeaCost: enhancingCalcUiState.includeTeaCost,
                protectionItemHrid: enhancingCalcUiState.selectedProtectionHrid,
                baseTimeSeconds: parseOptionalHoursToSeconds(enhancingCalcUiState.baseTimeHoursOverride),
                protectionTimeSeconds: parseOptionalHoursToSeconds(enhancingCalcUiState.protectionTimeHoursOverride),
                materialTimeSeconds: matTimeSeconds,
                paramOverrides: {
                    ...enhancingCalcUiState.paramOverrides,
                    loadoutId: enhancingCalcUiState.selectedLoadoutId,
                },
            };
        };

        const comp = computeEnhancingComparisonTable(buildEngineConfig());
        const params = comp.params;
        const econ = comp.econ;
        const bestRow = comp.bestRow;
        const isParamOverridden = hasAnyEnhancingParamOverride();
        const isEconOverridden = hasAnyEnhancingEconomicOverride();

        // =====================================================================
        // 1. Top Character, Loadout & Tea Control Bar
        // =====================================================================
        const charCard = document.createElement("div");
        charCard.className = "ict-card";
        charCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const charTop = document.createElement("div");
        charTop.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const loadoutWrap = document.createElement("div");
        loadoutWrap.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;";

        const loadoutLabel = document.createElement("span");
        loadoutLabel.style.cssText = "font-size:11px;color:#9aa4bf;font-weight:600;";
        loadoutLabel.textContent = isZh ? "强化配装" : "Loadout";

        const loadoutSel = document.createElement("select");
        loadoutSel.style.cssText = "padding:4px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#0d1117;color:#e6edf3;font-size:11px;max-width:220px;";
        const addLoadoutOpt = (val, text) => {
            const opt = document.createElement("option");
            opt.value = val;
            opt.textContent = text;
            if (String(enhancingCalcUiState.selectedLoadoutId) === val) opt.selected = true;
            loadoutSel.appendChild(opt);
        };
        addLoadoutOpt("auto", isZh ? "自动默认强化配装" : "Auto Enhancing Loadout");
        addLoadoutOpt("current", isZh ? "当前穿戴" : "Current Gear");
        if (typeof listLoadouts === "function") {
            const sortedLoadouts = listLoadouts().slice().sort((a, b) => Number(a?.id || 0) - Number(b?.id || 0));
            for (const lo of sortedLoadouts) {
                if (!lo?.id) continue;
                const tag = lo.actionTypeHrid === ENHANCING_ACTION_TYPE ? (isZh ? " [强化]" : " [Enh]") : "";
                addLoadoutOpt(String(lo.id), `${lo.name || `#${lo.id}`}${tag}`);
            }
        }
        loadoutSel.addEventListener("change", () => {
            enhancingCalcUiState.selectedLoadoutId = loadoutSel.value;
            resetEnhancingParamOverrides();
            rerender();
        });
        loadoutWrap.append(loadoutLabel, loadoutSel);

        const metricChips = document.createElement("div");
        metricChips.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:5px;";
        const addChip = (text, color = "#cbd5e1", bg = "rgba(255,255,255,0.05)") => {
            const chip = document.createElement("span");
            chip.style.cssText = `padding:2px 7px;border-radius:4px;font-size:11px;color:${color};background:${bg};border:1px solid rgba(255,255,255,0.08);white-space:nowrap;`;
            chip.textContent = text;
            metricChips.appendChild(chip);
        };
        addChip(isZh ? `强化 Lv.${Math.round(params.enhancingLevel)}${params.teaEffects.skillLevelBonus > 0 ? `+${params.teaEffects.skillLevelBonus.toFixed(1).replace(/\.0$/, "")}` : ""}` : `Enh Lv.${Math.round(params.enhancingLevel)}`, "#79b8ff");
        addChip(isZh ? `天文台 Lv.${params.observatoryLevel}` : `Obs Lv.${params.observatoryLevel}`, "#cbd5e1");
        addChip(isZh ? `成功率 +${params.totalSuccessPct.toFixed(2)}%` : `Success +${params.totalSuccessPct.toFixed(2)}%`, "#3fb950");
        addChip(isZh ? `速度 +${params.speedBonus.toFixed(1)}%` : `Speed +${params.speedBonus.toFixed(1)}%`, "#58a6ff");
        if (params.conservationPct > 0) addChip(isZh ? `节省 ${params.conservationPct.toFixed(1)}%` : `Save ${params.conservationPct.toFixed(1)}%`, "#d2a8ff");
        if (params.concentration > 1.0001) addChip(isZh ? `浓缩 ×${params.concentration.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}` : `Conc ×${params.concentration.toFixed(2)}`, "#f0b429");
        addChip(isZh ? `单次 ${params.attemptSeconds.toFixed(2)}s` : `${params.attemptSeconds.toFixed(2)}s/att`, "#fff", "rgba(88,166,255,0.14)");
        loadoutWrap.appendChild(metricChips);

        const rightControls = document.createElement("div");
        rightControls.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;";

        const teaCostLabel = document.createElement("label");
        teaCostLabel.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#cbd5e1;cursor:pointer;white-space:nowrap;";
        const teaCostCb = document.createElement("input");
        teaCostCb.type = "checkbox";
        teaCostCb.checked = enhancingCalcUiState.includeTeaCost;
        teaCostCb.addEventListener("change", () => {
            enhancingCalcUiState.includeTeaCost = teaCostCb.checked;
            rerender();
        });
        teaCostLabel.append(teaCostCb, document.createTextNode(isZh ? "计入茶耗时" : "Include Tea"));

        const whatIfBtn = document.createElement("button");
        whatIfBtn.type = "button";
        whatIfBtn.textContent = isZh ? (enhancingCalcUiState.showWhatIf ? "收起参数模拟" : "参数模拟") : (enhancingCalcUiState.showWhatIf ? "Hide What-If" : "What-If");
        whatIfBtn.style.cssText = enhancingCalcUiState.showWhatIf || isParamOverridden
            ? "padding:4px 9px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:600;border:1px solid rgba(240,180,41,0.5);background:rgba(240,180,41,0.16);color:#f0b429;"
            : "padding:4px 9px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.16);background:#10131f;color:#cbd5e1;";
        whatIfBtn.addEventListener("click", () => {
            enhancingCalcUiState.showWhatIf = !enhancingCalcUiState.showWhatIf;
            rerender();
        });

        rightControls.append(teaCostLabel, whatIfBtn);
        if (isParamOverridden) {
            const resetBtn = document.createElement("button");
            resetBtn.type = "button";
            resetBtn.textContent = isZh ? "重置角色参数" : "Reset Stats";
            resetBtn.style.cssText = "padding:4px 9px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(248,81,73,0.45);background:rgba(248,81,73,0.12);color:#ff7b72;";
            resetBtn.addEventListener("click", () => {
                resetEnhancingParamOverrides();
                rerender();
            });
            rightControls.appendChild(resetBtn);
        }

        charTop.append(loadoutWrap, rightControls);
        charCard.appendChild(charTop);

        // Tea toggle strip (5 enhancing teas)
        const teaRow = document.createElement("div");
        teaRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.06);";
        const teaTitle = document.createElement("span");
        teaTitle.style.cssText = "font-size:11px;color:#9aa4bf;margin-right:2px;";
        teaTitle.textContent = isZh ? "强化茶饮" : "Teas";
        teaRow.appendChild(teaTitle);

        const activeTeaSet = new Set(params.activeTeas);
        for (const teaHrid of ENHANCING_TEA_OPTION_HRIDS) {
            const active = activeTeaSet.has(teaHrid);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.style.cssText = active
                ? "display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:5px;cursor:pointer;font-size:11px;font-weight:600;border:1px solid rgba(188,140,255,0.65);background:rgba(188,140,255,0.18);color:#e2c6ff;"
                : "display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.12);background:#0f1320;color:#9aa4bf;";
            const ic = makeEnhIconEl(teaHrid, 14);
            if (ic) btn.appendChild(ic);
            const label = isZh ? (ENHANCING_TEA_SHORT_NAMES_ZH[teaHrid] || getSafePanelItemName(teaHrid)) : (ENHANCING_TEA_SHORT_NAMES_EN[teaHrid] || teaHrid);
            btn.appendChild(document.createTextNode(label));
            const fullName = getSafePanelItemName(teaHrid);
            const tInfo = params.teaBreakdown.find((t) => t.itemHrid === teaHrid);
            btn.title = tInfo && tInfo.unitSeconds != null
                ? `${fullName} · ${fmtEnhDuration(tInfo.unitSeconds)}/${isZh ? "杯" : "ea"}`
                : fullName;
            btn.addEventListener("click", () => {
                const cur = new Set(params.activeTeas);
                if (cur.has(teaHrid)) cur.delete(teaHrid);
                else cur.add(teaHrid);
                enhancingCalcUiState.paramOverrides.activeTeas = Array.from(cur);
                rerender();
            });
            teaRow.appendChild(btn);
        }
        charCard.appendChild(teaRow);

        // Collapsible What-If parameter grid
        if (enhancingCalcUiState.showWhatIf) {
            const wiGrid = document.createElement("div");
            wiGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
            const fields = [
                ["enhancingLevel", isZh ? "技能等级" : "Enhancing Lv", params.base.enhancingLevel, "1", "0"],
                ["observatoryLevel", isZh ? "天文台等级" : "Observatory Lv", params.base.observatoryLevel, "1", "0"],
                ["enhancingSuccessPct", isZh ? "成功率加成(%)" : "Success (%)", Number(params.base.enhancingSuccessPct.toFixed(2)), "0.5", ""],
                ["actionSpeedPct", isZh ? "速度加成(%)" : "Speed (%)", Number(params.base.actionSpeedPct.toFixed(2)), "1", ""],
                ["conservationPct", isZh ? "节省(%)" : "Conservation (%)", Number(params.base.conservationPct.toFixed(2)), "0.5", "0"],
                ["baseWisdomPct", isZh ? "经验加成(%)" : "Wisdom (%)", Number(params.base.baseWisdomPct.toFixed(2)), "1", "0"],
                ["drinkConcentrationPct", isZh ? "饮料浓缩(%)" : "Concentration (%)", Number(params.base.drinkConcentrationPct.toFixed(2)), "0.5", "0"],
            ];
            for (const [key, labelText, baseVal, step, min] of fields) {
                const cell = document.createElement("label");
                cell.style.cssText = "display:flex;flex-direction:column;gap:3px;font-size:11px;color:#9aa4bf;";
                cell.textContent = labelText;
                const inp = document.createElement("input");
                inp.type = "number";
                inp.step = step;
                if (min !== "") inp.min = min;
                inp.placeholder = String(baseVal);
                inp.value = enhancingCalcUiState.paramOverrides[key] == null ? "" : String(enhancingCalcUiState.paramOverrides[key]);
                const overridden = enhancingCalcUiState.paramOverrides[key] != null;
                inp.style.cssText = `padding:4px 6px;border-radius:4px;border:1px solid ${overridden ? "rgba(240,180,41,0.55)" : "rgba(255,255,255,0.16)"};background:#0d1117;color:${overridden ? "#f0b429" : "#e6edf3"};font-size:11px;`;
                inp.addEventListener("change", () => {
                    const v = inp.value.trim();
                    enhancingCalcUiState.paramOverrides[key] = v === "" ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
                    rerender();
                });
                cell.appendChild(inp);
                wiGrid.appendChild(cell);
            }
            charCard.appendChild(wiGrid);
        }

        root.appendChild(charCard);

        // =====================================================================
        // 2. Upper 3-Column Input Grid
        // =====================================================================
        const topGrid = document.createElement("div");
        topGrid.className = "ict-enh-top-grid";
        topGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;align-items:stretch;";

        // --- Column 1: 装备本体成本 ---
        const baseCard = document.createElement("div");
        baseCard.className = "ict-card";
        baseCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const baseHdr = document.createElement("div");
        baseHdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
        const baseTitle = document.createElement("div");
        baseTitle.style.cssText = "font-size:12px;font-weight:700;color:#79b8ff;";
        baseTitle.textContent = isZh ? "装备本体成本" : "Base Item Cost";

        const incBaseLbl = document.createElement("label");
        incBaseLbl.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#cbd5e1;cursor:pointer;";
        const incBaseCb = document.createElement("input");
        incBaseCb.type = "checkbox";
        incBaseCb.checked = enhancingCalcUiState.includeBaseItem;
        incBaseCb.addEventListener("change", () => {
            enhancingCalcUiState.includeBaseItem = incBaseCb.checked;
            rerender();
        });
        incBaseLbl.append(incBaseCb, document.createTextNode(isZh ? "计入本体工时" : "Include Base"));
        baseHdr.append(baseTitle, incBaseLbl);
        baseCard.appendChild(baseHdr);

        if (enhancingCalcUiState.startLevel > 0) {
            const note = document.createElement("div");
            note.style.cssText = "font-size:10px;color:#9aa4bf;line-height:1.35;";
            note.textContent = isZh ? "从已有强化等级继续强化时可取消勾选，仅计算追加成本" : "Uncheck when enhancing an already owned item to count incremental cost only";
            baseCard.appendChild(note);
        }

        const baseBd = typeof getStructuredTooltipBreakdown === "function" ? getStructuredTooltipBreakdown(selectedHrid) : null;
        const baseBadge = typeof getBreakdownKindBadge === "function"
            ? getBreakdownKindBadge(selectedHrid, baseBd, econ.baseItem.autoSeconds)
            : { label: econ.baseItem.unpriced ? (isZh ? "未配置 ∞" : "Unpriced") : (isZh ? "自动计算" : "Auto"), color: econ.baseItem.unpriced ? "#f85149" : "#3fb950" };

        const baseInfoBox = document.createElement("div");
        baseInfoBox.style.cssText = "display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:6px;background:#10131f;border:1px solid rgba(255,255,255,0.08);";
        const bIcon = makeEnhIconEl(selectedHrid, 24);
        if (bIcon) baseInfoBox.appendChild(bIcon);
        const bMeta = document.createElement("div");
        bMeta.style.cssText = "flex:1;min-width:0;";
        const bNameRow = document.createElement("div");
        bNameRow.style.cssText = "display:flex;align-items:center;gap:5px;flex-wrap:wrap;";
        const bName = document.createElement("span");
        bName.style.cssText = "font-weight:700;color:#e6edf3;font-size:12px;";
        bName.textContent = econ.baseItem.name;
        const bBadge = document.createElement("span");
        bBadge.style.cssText = `font-size:10px;padding:1px 5px;border-radius:3px;border:1px solid ${baseBadge.color}55;color:${baseBadge.color};background:${baseBadge.color}18;`;
        bBadge.textContent = baseBadge.label;
        bNameRow.append(bName, bBadge);
        const bValRow = document.createElement("div");
        bValRow.style.cssText = `font-size:11px;margin-top:2px;color:${econ.baseItem.unpriced ? "#f0b429" : "#3fb950"};font-weight:600;`;
        bValRow.textContent = econ.baseItem.unpriced
            ? (isZh ? "∞ 未配置来源工时" : "∞ Source time unavailable")
            : `${fmtEnhDuration(econ.baseItem.effectiveSeconds)}${econ.baseItem.overridden ? (isZh ? "（手动覆盖）" : " (override)") : ""}`;
        bMeta.append(bNameRow, bValRow);
        baseInfoBox.appendChild(bMeta);
        baseCard.appendChild(baseInfoBox);

        const baseOvRow = document.createElement("div");
        baseOvRow.style.cssText = "display:flex;align-items:center;gap:6px;";
        const baseOvLbl = document.createElement("span");
        baseOvLbl.style.cssText = "font-size:11px;color:#9aa4bf;white-space:nowrap;";
        baseOvLbl.textContent = isZh ? "覆盖工时(小时)" : "Override (h)";
        const baseOvInp = document.createElement("input");
        baseOvInp.type = "number";
        baseOvInp.min = "0";
        baseOvInp.step = "0.1";
        baseOvInp.placeholder = fmtEnhAutoHoursPlaceholder(econ.baseItem.autoSeconds);
        baseOvInp.value = fmtEnhHoursInputValue(enhancingCalcUiState.baseTimeHoursOverride);
        baseOvInp.style.cssText = `flex:1;min-width:60px;padding:3px 6px;border-radius:4px;border:1px solid ${enhancingCalcUiState.baseTimeHoursOverride != null ? "rgba(240,180,41,0.55)" : "rgba(255,255,255,0.16)"};background:#0d1117;color:${enhancingCalcUiState.baseTimeHoursOverride != null ? "#f0b429" : "#e6edf3"};font-size:11px;text-align:right;`;
        baseOvInp.addEventListener("change", () => {
            const v = baseOvInp.value.trim();
            enhancingCalcUiState.baseTimeHoursOverride = v === "" ? null : (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
            rerender();
        });
        baseOvRow.append(baseOvLbl, baseOvInp);
        baseCard.appendChild(baseOvRow);

        const upstreamBtn = document.createElement("button");
        upstreamBtn.type = "button";
        upstreamBtn.textContent = isZh ? "查看完整来源链路" : "View Upstream Chain";
        upstreamBtn.style.cssText = "padding:4px 8px;border-radius:5px;cursor:pointer;font-size:11px;border:1px solid rgba(88,166,255,0.38);background:rgba(88,166,255,0.10);color:#79b8ff;font-weight:600;";
        upstreamBtn.addEventListener("click", () => openEnhancingUpstreamModal(selectedHrid, 1));
        baseCard.appendChild(upstreamBtn);

        const craftAct = typeof findActionForItem === "function" ? findActionForItem(selectedHrid) : null;
        if (craftAct && Array.isArray(craftAct.inputItems) && craftAct.inputItems.length > 0) {
            const recBox = document.createElement("div");
            recBox.style.cssText = "display:flex;flex-direction:column;gap:3px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.06);";
            const recTitle = document.createElement("div");
            recTitle.style.cssText = "font-size:10px;color:#9aa4bf;";
            recTitle.textContent = isZh ? "单步制作配方" : "Crafting Recipe";
            recBox.appendChild(recTitle);
            for (const inp of craftAct.inputItems) {
                if (!inp?.itemHrid) continue;
                const rLine = document.createElement("div");
                rLine.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:11px;";
                const left = document.createElement("div");
                left.style.cssText = "display:flex;align-items:center;gap:4px;min-width:0;cursor:pointer;";
                left.addEventListener("click", () => openEnhancingUpstreamModal(inp.itemHrid, Number(inp.count || 1)));
                const ric = makeEnhIconEl(inp.itemHrid, 14);
                if (ric) left.appendChild(ric);
                const rName = document.createElement("span");
                rName.style.cssText = "color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
                rName.textContent = `${getSafePanelItemName(inp.itemHrid)} ×${inp.count || 1}`;
                left.appendChild(rName);
                const sec = inp.itemHrid === "/items/coin" ? 0 : (typeof calculateItemSeconds === "function" ? calculateItemSeconds(inp.itemHrid) : null);
                const rVal = document.createElement("span");
                rVal.style.cssText = `font-size:10px;white-space:nowrap;color:${inp.itemHrid === "/items/coin" ? "#6e7681" : (Number.isFinite(sec) && sec > 0 ? "#9aa4bf" : "#f0b429")};`;
                rVal.textContent = inp.itemHrid === "/items/coin" ? "0" : (Number.isFinite(sec) && sec > 0 ? fmtEnhDuration(sec * Number(inp.count || 1)) : "∞");
                rLine.append(left, rVal);
                recBox.appendChild(rLine);
            }
            baseCard.appendChild(recBox);
        }

        // --- Column 2: 装备与目标选择 ---
        const midCard = document.createElement("div");
        midCard.className = "ict-card";
        midCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const midHdr = document.createElement("div");
        midHdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
        const midTitle = document.createElement("div");
        midTitle.style.cssText = "font-size:12px;font-weight:700;color:#e6edf3;";
        midTitle.textContent = isZh ? "装备与目标选择" : "Item & Target";

        const filterSeg = document.createElement("div");
        filterSeg.className = "ict-seg";
        for (const [fk, fl] of [["all", isZh ? "全部" : "All"], ["owned", isZh ? "已持有" : "Owned"], ["fav", isZh ? "收藏 ★" : "Fav ★"]]) {
            const fb = document.createElement("button");
            fb.type = "button";
            fb.className = `ict-seg-btn${enhancingCalcUiState.equipFilterMode === fk ? " is-active" : ""}`;
            fb.style.cssText = "padding:2px 6px;font-size:10px;";
            fb.textContent = fl;
            fb.addEventListener("click", () => {
                enhancingCalcUiState.equipFilterMode = fk;
                rerender();
            });
            filterSeg.appendChild(fb);
        }
        midHdr.append(midTitle, filterSeg);
        midCard.appendChild(midHdr);

        // Searchable equipment input with floating popover
        const searchBoxWrap = document.createElement("div");
        searchBoxWrap.style.cssText = "position:relative;";
        const searchInp = document.createElement("input");
        searchInp.type = "text";
        searchInp.placeholder = isZh ? "搜索装备名称..." : "Search equipment...";
        searchInp.autocomplete = "off";
        searchInp.value = enhancingCalcUiState.searchQuery;
        searchInp.style.cssText = "width:100%;box-sizing:border-box;padding:5px 8px;border-radius:5px;border:1px solid rgba(255,255,255,0.16);background:#0d1117;color:#e6edf3;font-size:11px;";

        const pop = document.createElement("div");
        pop.className = "ict-scroll";
        pop.style.cssText = "position:absolute;left:0;right:0;top:calc(100% + 4px);max-height:240px;overflow-y:auto;z-index:1000;display:none;background:#151929;border:1px solid rgba(88,166,255,0.4);border-radius:6px;box-shadow:0 12px 32px rgba(0,0,0,0.7);padding:3px;";

        const getFilteredEquip = (termRaw) => {
            const term = String(termRaw || "").trim().toLowerCase();
            return equipList.filter((item) => {
                if (enhancingCalcUiState.equipFilterMode === "owned" && item.ownedCount <= 0 && !item.isEquipped) return false;
                if (enhancingCalcUiState.equipFilterMode === "fav" && !favs.has(item.itemHrid)) return false;
                if (!term) return true;
                return item.name.toLowerCase().includes(term) || item.enName.toLowerCase().includes(term) || item.itemHrid.toLowerCase().includes(term);
            });
        };

        const populatePop = (termRaw) => {
            pop.replaceChildren();
            const filtered = getFilteredEquip(termRaw);
            if (!filtered.length) {
                const noRes = document.createElement("div");
                noRes.style.cssText = "padding:8px;text-align:center;color:#9aa4bf;font-size:11px;";
                noRes.textContent = isZh ? "无匹配装备" : "No matches";
                pop.appendChild(noRes);
                pop.style.display = "block";
                return;
            }
            for (const item of filtered.slice(0, 80)) {
                const row = document.createElement("div");
                row.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 7px;border-radius:4px;cursor:pointer;font-size:11px;background:${item.itemHrid === selectedHrid ? "rgba(88,166,255,0.16)" : "transparent"};`;
                row.addEventListener("mouseenter", () => {
                    row.style.background = "rgba(88,166,255,0.22)";
                });
                row.addEventListener("mouseleave", () => {
                    row.style.background = item.itemHrid === selectedHrid ? "rgba(88,166,255,0.16)" : "transparent";
                });
                row.addEventListener("mousedown", (ev) => {
                    ev.preventDefault();
                    enhancingCalcUiState.selectedItemHrid = item.itemHrid;
                    enhancingCalcUiState.selectedProtectionHrid = "";
                    enhancingCalcUiState.baseTimeHoursOverride = null;
                    enhancingCalcUiState.protectionTimeHoursOverride = null;
                    enhancingCalcUiState.materialTimeHoursOverrides = {};
                    enhancingCalcUiState.searchQuery = "";
                    pop.style.display = "none";
                    rerender();
                });

                const left = document.createElement("div");
                left.style.cssText = "display:flex;align-items:center;gap:6px;min-width:0;flex:1;";
                const ic = makeEnhIconEl(item.itemHrid, 16);
                if (ic) left.appendChild(ic);
                const nm = document.createElement("span");
                nm.style.cssText = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e6edf3;";
                nm.textContent = item.name;
                left.appendChild(nm);

                const right = document.createElement("div");
                right.style.cssText = "display:flex;align-items:center;gap:5px;flex-shrink:0;";
                const lv = document.createElement("span");
                lv.style.cssText = "font-size:10px;color:#9aa4bf;";
                lv.textContent = `Lv.${item.itemLevel}`;
                right.appendChild(lv);
                if (item.ownedCount > 0 || item.isEquipped) {
                    const ownBadge = document.createElement("span");
                    ownBadge.style.cssText = "font-size:10px;padding:1px 4px;border-radius:3px;background:rgba(63,185,80,0.15);color:#3fb950;";
                    ownBadge.textContent = item.maxEnhancementLevel > 0 ? `+${item.maxEnhancementLevel}` : (isZh ? "持有" : "Own");
                    right.appendChild(ownBadge);
                }
                const star = document.createElement("span");
                star.style.cssText = `font-size:12px;color:${favs.has(item.itemHrid) ? "#f0b429" : "#484f58"};cursor:pointer;padding:0 2px;`;
                star.textContent = favs.has(item.itemHrid) ? "★" : "☆";
                star.addEventListener("mousedown", (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    toggleEnhancingFavorite(item.itemHrid);
                    populatePop(searchInp.value);
                });
                right.appendChild(star);

                row.append(left, right);
                pop.appendChild(row);
            }
            pop.style.display = "block";
        };

        searchInp.addEventListener("focus", () => populatePop(searchInp.value));
        const searchDebounced = typeof bindImeDebouncedInput === "function"
            ? bindImeDebouncedInput(searchInp, (val) => {
                enhancingCalcUiState.searchQuery = val;
                populatePop(val);
            }, 180)
            : null;
        if (!searchDebounced) {
            searchInp.addEventListener("input", () => {
                enhancingCalcUiState.searchQuery = searchInp.value;
                populatePop(searchInp.value);
            });
        }
        const searchWrapped = typeof wrapClearableSearchInput === "function"
            ? wrapClearableSearchInput(searchInp, {
                wrapperCss: "width:100%;display:block;",
                debouncedHandle: searchDebounced,
                onClear: () => {
                    enhancingCalcUiState.searchQuery = "";
                    populatePop("");
                },
            })
            : searchInp;
        searchInp.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape") pop.style.display = "none";
        });
        const onDocClickPop = (ev) => {
            if (!searchBoxWrap.isConnected) {
                document.removeEventListener("click", onDocClickPop);
                return;
            }
            if (!searchBoxWrap.contains(ev.target)) pop.style.display = "none";
        };
        document.addEventListener("click", onDocClickPop);
        searchBoxWrap.append(searchWrapped, pop);
        midCard.appendChild(searchBoxWrap);

        // Selected equipment highlight card
        const selHighlight = document.createElement("div");
        selHighlight.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;background:rgba(88,166,255,0.08);border:1px solid rgba(88,166,255,0.32);";
        const selLeft = document.createElement("div");
        selLeft.style.cssText = "display:flex;align-items:center;gap:8px;min-width:0;";
        const selIc = makeEnhIconEl(selectedHrid, 32);
        if (selIc) selLeft.appendChild(selIc);
        const selMeta = document.createElement("div");
        selMeta.style.cssText = "min-width:0;";
        const selNameEl = document.createElement("div");
        selNameEl.style.cssText = "font-size:13px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
        selNameEl.textContent = selectedItemMeta.name;
        const selSubEl = document.createElement("div");
        selSubEl.style.cssText = "font-size:11px;color:#9aa4bf;margin-top:1px;";
        selSubEl.textContent = `Lv.${selectedItemMeta.itemLevel}${selectedItemMeta.ownedCount > 0 || selectedItemMeta.isEquipped ? ` · ${isZh ? "已持有" : "Owned"}${selectedItemMeta.maxEnhancementLevel > 0 ? ` +${selectedItemMeta.maxEnhancementLevel}` : ""}` : ""}`;
        selMeta.append(selNameEl, selSubEl);
        selLeft.appendChild(selMeta);

        const favBtn = document.createElement("button");
        favBtn.type = "button";
        favBtn.title = isZh ? "收藏/取消收藏" : "Toggle favorite";
        favBtn.textContent = favs.has(selectedHrid) ? "★" : "☆";
        favBtn.style.cssText = `background:transparent;border:none;font-size:18px;cursor:pointer;color:${favs.has(selectedHrid) ? "#f0b429" : "#6e7681"};padding:0 2px;flex-shrink:0;`;
        favBtn.addEventListener("click", () => {
            toggleEnhancingFavorite(selectedHrid);
            rerender();
        });
        selHighlight.append(selLeft, favBtn);
        midCard.appendChild(selHighlight);

        // Start & Target level controls
        const lvlRow = document.createElement("div");
        lvlRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:8px;";

        const startWrap = document.createElement("label");
        startWrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;";
        startWrap.textContent = isZh ? "起始" : "Start";
        const startInp = document.createElement("input");
        startInp.type = "number";
        startInp.min = "0";
        startInp.max = "19";
        startInp.step = "1";
        startInp.value = String(enhancingCalcUiState.startLevel);
        startInp.style.cssText = "width:46px;padding:3px 5px;border-radius:4px;border:1px solid rgba(255,255,255,0.18);background:#0d1117;color:#e6edf3;font-size:11px;text-align:center;";
        startInp.addEventListener("change", () => {
            const v = Math.max(0, Math.min(19, Math.floor(Number(startInp.value || 0))));
            enhancingCalcUiState.startLevel = v;
            if (enhancingCalcUiState.targetLevel <= v) {
                enhancingCalcUiState.targetLevel = Math.min(20, v + 1);
            }
            rerender();
        });
        startWrap.appendChild(startInp);

        const targetWrap = document.createElement("label");
        targetWrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:11px;color:#9aa4bf;";
        targetWrap.textContent = isZh ? "目标" : "Target";
        const targetInp = document.createElement("input");
        targetInp.type = "number";
        targetInp.min = "1";
        targetInp.max = "20";
        targetInp.step = "1";
        targetInp.value = String(enhancingCalcUiState.targetLevel);
        targetInp.style.cssText = "width:46px;padding:3px 5px;border-radius:4px;border:1px solid rgba(88,166,255,0.5);background:#0d1117;color:#79b8ff;font-size:11px;font-weight:700;text-align:center;";
        targetInp.addEventListener("change", () => {
            const v = Math.max(1, Math.min(20, Math.floor(Number(targetInp.value || 1))));
            enhancingCalcUiState.targetLevel = v;
            if (enhancingCalcUiState.startLevel >= v) {
                enhancingCalcUiState.startLevel = Math.max(0, v - 1);
            }
            rerender();
        });
        targetWrap.appendChild(targetInp);
        lvlRow.append(startWrap, targetWrap);

        if (selectedItemMeta.maxEnhancementLevel > 0 && selectedItemMeta.maxEnhancementLevel < 20) {
            const curChip = document.createElement("button");
            curChip.type = "button";
            curChip.textContent = isZh ? `当前 +${selectedItemMeta.maxEnhancementLevel}` : `Owned +${selectedItemMeta.maxEnhancementLevel}`;
            curChip.style.cssText = "padding:2px 6px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid rgba(63,185,80,0.4);background:rgba(63,185,80,0.12);color:#3fb950;";
            curChip.addEventListener("click", () => {
                const s = Math.min(19, selectedItemMeta.maxEnhancementLevel);
                enhancingCalcUiState.startLevel = s;
                if (enhancingCalcUiState.targetLevel <= s) enhancingCalcUiState.targetLevel = Math.min(20, s + 1);
                rerender();
            });
            lvlRow.appendChild(curChip);
        }
        midCard.appendChild(lvlRow);

        // Quick target presets with edit toggle
        const presetRow = document.createElement("div");
        presetRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:5px;";
        const gearBtn = document.createElement("button");
        gearBtn.type = "button";
        gearBtn.textContent = "⚙";
        gearBtn.title = isZh ? "自定义目标快捷档位" : "Edit target presets";
        gearBtn.style.cssText = `padding:2px 5px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid ${enhancingCalcUiState.editingPresets ? "rgba(88,166,255,0.55)" : "rgba(255,255,255,0.12)"};background:${enhancingCalcUiState.editingPresets ? "rgba(88,166,255,0.16)" : "#0f1320"};color:${enhancingCalcUiState.editingPresets ? "#79b8ff" : "#9aa4bf"};`;
        gearBtn.addEventListener("click", () => {
            enhancingCalcUiState.editingPresets = !enhancingCalcUiState.editingPresets;
            rerender();
        });
        presetRow.appendChild(gearBtn);

        const presets = getEnhancingTargetPresets();
        for (const p of presets) {
            const isSel = enhancingCalcUiState.targetLevel === p;
            const pb = document.createElement("button");
            pb.type = "button";
            pb.style.cssText = isSel
                ? "padding:2px 7px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:700;border:1px solid rgba(88,166,255,0.65);background:rgba(88,166,255,0.22);color:#79b8ff;"
                : "padding:2px 7px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid rgba(255,255,255,0.14);background:#0f1320;color:#cbd5e1;";
            pb.textContent = enhancingCalcUiState.editingPresets ? `+${p} ✕` : `+${p}`;
            pb.addEventListener("click", () => {
                if (enhancingCalcUiState.editingPresets) {
                    const next = presets.filter((x) => x !== p);
                    if (next.length > 0) {
                        enhancingCalcUiState.targetPresets = next;
                        saveEnhancingTargetPresets(next);
                    }
                } else {
                    enhancingCalcUiState.targetLevel = p;
                    if (enhancingCalcUiState.startLevel >= p) enhancingCalcUiState.startLevel = Math.max(0, p - 1);
                }
                rerender();
            });
            presetRow.appendChild(pb);
        }
        if (enhancingCalcUiState.editingPresets) {
            const addInp = document.createElement("input");
            addInp.type = "number";
            addInp.min = "1";
            addInp.max = "20";
            addInp.placeholder = "+N";
            addInp.style.cssText = "width:42px;padding:2px 4px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#0d1117;color:#fff;font-size:10px;text-align:center;";
            const addPresetBtn = document.createElement("button");
            addPresetBtn.type = "button";
            addPresetBtn.textContent = "+";
            addPresetBtn.style.cssText = "padding:2px 6px;border-radius:4px;cursor:pointer;font-size:11px;border:1px solid rgba(63,185,80,0.45);background:rgba(63,185,80,0.16);color:#3fb950;";
            const commitAdd = () => {
                const n = Math.floor(Number(addInp.value));
                if (!Number.isFinite(n) || n < 1 || n > 20) return;
                const next = Array.from(new Set([...presets, n])).sort((a, b) => a - b);
                enhancingCalcUiState.targetPresets = next;
                saveEnhancingTargetPresets(next);
                rerender();
            };
            addPresetBtn.addEventListener("click", commitAdd);
            addInp.addEventListener("keydown", (ev) => {
                if (ev.key === "Enter") commitAdd();
            });
            presetRow.append(addInp, addPresetBtn);
        }
        midCard.appendChild(presetRow);

        // --- Column 3: 强化消耗与保护 ---
        const costCard = document.createElement("div");
        costCard.className = "ict-card";
        costCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const costHdr = document.createElement("div");
        costHdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;";
        const costTitle = document.createElement("div");
        costTitle.style.cssText = "font-size:12px;font-weight:700;color:#d2a8ff;";
        costTitle.textContent = isZh ? "强化消耗与保护" : "Enhancing Cost & Protection";
        costHdr.appendChild(costTitle);

        if (isEconOverridden) {
            const rstEconBtn = document.createElement("button");
            rstEconBtn.type = "button";
            rstEconBtn.textContent = isZh ? "重置手动覆盖" : "Reset Overrides";
            rstEconBtn.style.cssText = "padding:2px 6px;border-radius:4px;cursor:pointer;font-size:10px;border:1px solid rgba(248,81,73,0.45);background:rgba(248,81,73,0.12);color:#ff7b72;";
            rstEconBtn.addEventListener("click", () => {
                resetEnhancingEconomicOverrides();
                rerender();
            });
            costHdr.appendChild(rstEconBtn);
        }
        costCard.appendChild(costHdr);

        // Per-attempt materials table
        const matTbl = document.createElement("table");
        matTbl.className = "ict-table";
        matTbl.innerHTML = isZh
            ? `<thead><tr><th style="text-align:left;">物品</th><th style="text-align:right;">每次</th><th style="text-align:right;">单件工时(h)</th></tr></thead>`
            : `<thead><tr><th style="text-align:left;">Item</th><th style="text-align:right;">/Att</th><th style="text-align:right;">Unit (h)</th></tr></thead>`;
        const matBody = document.createElement("tbody");
        for (const m of econ.materials) {
            const tr = document.createElement("tr");
            const tdN = document.createElement("td");
            tdN.style.cssText = "padding:4px 3px;";
            const inner = document.createElement("div");
            inner.style.cssText = "display:flex;align-items:center;gap:4px;";
            const ic = makeEnhIconEl(m.itemHrid, 14);
            if (ic) inner.appendChild(ic);
            const nm = document.createElement("span");
            nm.textContent = m.name;
            nm.style.cssText = `color:${m.unpriced ? "#f0b429" : "#e6edf3"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px;${!m.isCoin ? "cursor:pointer;" : ""}`;
            if (!m.isCoin) {
                nm.title = isZh ? "点击查看完整来源链路" : "View upstream chain";
                nm.addEventListener("click", () => openEnhancingUpstreamModal(m.itemHrid, m.countPerAttempt));
            }
            inner.appendChild(nm);
            tdN.appendChild(inner);

            const tdC = document.createElement("td");
            tdC.style.cssText = "padding:4px 3px;text-align:right;color:#cbd5e1;";
            tdC.textContent = m.countPerAttempt.toLocaleString();

            const tdU = document.createElement("td");
            tdU.style.cssText = "padding:4px 3px;text-align:right;";
            if (m.isCoin) {
                tdU.style.color = "#6e7681";
                tdU.style.fontSize = "10px";
                tdU.textContent = isZh ? "0 工时" : "0s";
            } else {
                const mInp = document.createElement("input");
                mInp.type = "number";
                mInp.min = "0";
                mInp.step = "0.01";
                mInp.placeholder = m.autoSeconds != null ? fmtEnhAutoHoursPlaceholder(m.autoSeconds) : "∞";
                mInp.value = fmtEnhHoursInputValue(enhancingCalcUiState.materialTimeHoursOverrides[m.itemHrid]);
                mInp.title = m.unpriced
                    ? (isZh ? "未配置来源工时，可在此手动填写小时数" : "Unpriced, enter manual hours")
                    : `${isZh ? "自动计算" : "Auto"}: ${fmtEnhDuration(m.autoSeconds)}`;
                mInp.style.cssText = `width:68px;padding:2px 4px;border-radius:4px;border:1px solid ${m.overridden ? "rgba(240,180,41,0.55)" : (m.unpriced ? "rgba(248,81,73,0.45)" : "rgba(255,255,255,0.14)")};background:#0d1117;color:${m.overridden ? "#f0b429" : (m.unpriced ? "#ff7b72" : "#e6edf3")};font-size:10px;text-align:right;`;
                mInp.addEventListener("change", () => {
                    const v = mInp.value.trim();
                    if (v === "") delete enhancingCalcUiState.materialTimeHoursOverrides[m.itemHrid];
                    else if (Number.isFinite(Number(v)) && Number(v) >= 0) enhancingCalcUiState.materialTimeHoursOverrides[m.itemHrid] = Number(v);
                    rerender();
                });
                tdU.appendChild(mInp);
            }
            tr.append(tdN, tdC, tdU);
            matBody.appendChild(tr);
        }
        matTbl.appendChild(matBody);
        costCard.appendChild(matTbl);

        // Protection item radio buttons
        if (econ.protectionOptions.length > 0) {
            const protBox = document.createElement("div");
            protBox.style.cssText = "display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);";
            const protLbl = document.createElement("div");
            protLbl.style.cssText = "font-size:10px;color:#9aa4bf;";
            protLbl.textContent = isZh ? "保护道具（🏆 自动优选最省工时）" : "Protection Item (🏆 Cheapest)";
            protBox.appendChild(protLbl);

            const protGrid = document.createElement("div");
            protGrid.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;";
            for (const opt of econ.protectionOptions) {
                const isActive = econ.activeProtection?.itemHrid === opt.itemHrid;
                const isRec = econ.recommendedProtectionHrid === opt.itemHrid;
                const pb = document.createElement("button");
                pb.type = "button";
                pb.style.cssText = isActive
                    ? "display:inline-flex;align-items:center;gap:4px;padding:4px 7px;border-radius:5px;cursor:pointer;font-size:10px;font-weight:600;border:1px solid rgba(88,166,255,0.68);background:rgba(88,166,255,0.18);color:#fff;"
                    : "display:inline-flex;align-items:center;gap:4px;padding:4px 7px;border-radius:5px;cursor:pointer;font-size:10px;border:1px solid rgba(255,255,255,0.12);background:#0f1320;color:#cbd5e1;";
                const pic = makeEnhIconEl(opt.itemHrid, 16);
                if (pic) pb.appendChild(pic);
                const shortTxt = `${isRec ? "🏆 " : ""}${opt.name} · ${opt.unpriced ? "∞" : fmtEnhDuration(opt.effectiveSeconds)}`;
                pb.appendChild(document.createTextNode(shortTxt));
                pb.addEventListener("click", () => {
                    enhancingCalcUiState.selectedProtectionHrid = opt.itemHrid;
                    enhancingCalcUiState.protectionTimeHoursOverride = null;
                    rerender();
                });
                protGrid.appendChild(pb);
            }
            protBox.appendChild(protGrid);

            if (econ.activeProtection) {
                const pOvRow = document.createElement("div");
                pOvRow.style.cssText = "display:flex;align-items:center;gap:6px;";
                const pOvLbl = document.createElement("span");
                pOvLbl.style.cssText = "font-size:10px;color:#9aa4bf;white-space:nowrap;";
                pOvLbl.textContent = isZh ? "覆盖保护工时(h)" : "Prot Override (h)";
                const pOvInp = document.createElement("input");
                pOvInp.type = "number";
                pOvInp.min = "0";
                pOvInp.step = "0.1";
                pOvInp.placeholder = fmtEnhAutoHoursPlaceholder(econ.activeProtection.autoSeconds);
                pOvInp.value = fmtEnhHoursInputValue(enhancingCalcUiState.protectionTimeHoursOverride);
                pOvInp.style.cssText = `flex:1;min-width:60px;padding:2px 5px;border-radius:4px;border:1px solid ${enhancingCalcUiState.protectionTimeHoursOverride != null ? "rgba(240,180,41,0.55)" : "rgba(255,255,255,0.16)"};background:#0d1117;color:${enhancingCalcUiState.protectionTimeHoursOverride != null ? "#f0b429" : "#e6edf3"};font-size:10px;text-align:right;`;
                pOvInp.addEventListener("change", () => {
                    const v = pOvInp.value.trim();
                    enhancingCalcUiState.protectionTimeHoursOverride = v === "" ? null : (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
                    rerender();
                });
                pOvRow.append(pOvLbl, pOvInp);
                protBox.appendChild(pOvRow);
            }
            costCard.appendChild(protBox);
        }

        topGrid.append(baseCard, midCard, costCard);
        root.appendChild(topGrid);

        // =====================================================================
        // 3. KPI Summary Strip (4 compact cards)
        // =====================================================================
        if (bestRow) {
            const kpiGrid = document.createElement("div");
            kpiGrid.className = "ict-kpi-grid";
            kpiGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;";

            const makeKpi = (title, mainVal, mainColor, subText, opts = {}) => {
                const card = document.createElement("div");
                card.className = "ict-card";
                card.style.cssText = `padding:9px 11px;display:flex;flex-direction:column;gap:3px;${opts.border ? `border-color:${opts.border};` : ""}${opts.onClick ? "cursor:pointer;" : ""}`;
                if (opts.onClick) card.addEventListener("click", opts.onClick);
                const t = document.createElement("div");
                t.style.cssText = "font-size:11px;color:#9aa4bf;display:flex;align-items:center;justify-content:space-between;gap:4px;";
                t.textContent = title;
                if (opts.badge) {
                    const b = document.createElement("span");
                    b.style.cssText = `font-size:10px;padding:1px 5px;border-radius:3px;background:${opts.badgeBg || "rgba(63,185,80,0.16)"};color:${opts.badgeColor || "#3fb950"};font-weight:700;`;
                    b.textContent = opts.badge;
                    t.appendChild(b);
                }
                const v = document.createElement("div");
                v.className = "ict-kpi-val";
                v.style.cssText = `font-size:18px;font-weight:800;color:${mainColor};line-height:1.2;`;
                v.textContent = mainVal;
                const s = document.createElement("div");
                s.style.cssText = "font-size:10px;color:#9aa4bf;line-height:1.35;";
                s.textContent = subText;
                card.append(t, v, s);
                return card;
            };

            const totalFinite = Number.isFinite(bestRow.totalSeconds);
            const matProtSum = bestRow.materialTotalSeconds + bestRow.protectionTotalSeconds;
            const protBadge = bestRow.protectAt > 0
                ? (isZh ? `🏆 +${bestRow.protectAt} 保` : `🏆 Prot +${bestRow.protectAt}`)
                : (isZh ? "🏆 不保护" : "🏆 No Prot");

            kpiGrid.appendChild(makeKpi(
                isZh ? "最优铁牛总工时" : "Optimal Total Time",
                fmtEnhDuration(bestRow.totalSeconds),
                totalFinite ? "#3fb950" : "#f0b429",
                isZh
                    ? `本体 ${fmtEnhDuration(bestRow.baseItemSeconds)} + 材 ${fmtEnhDuration(bestRow.materialTotalSeconds)} + 保 ${fmtEnhDuration(bestRow.protectionTotalSeconds)} + 挂机 ${fmtEnhDuration(bestRow.actionSeconds)}${comp.includeTeaCost && bestRow.teaSeconds > 0 ? ` + 茶 ${fmtEnhDuration(bestRow.teaSeconds)}` : ""}`
                    : `Base ${fmtEnhDuration(bestRow.baseItemSeconds)} + Mat ${fmtEnhDuration(bestRow.materialTotalSeconds)} + Prot ${fmtEnhDuration(bestRow.protectionTotalSeconds)} + Act ${fmtEnhDuration(bestRow.actionSeconds)}`,
                { badge: protBadge, border: totalFinite ? "rgba(63,185,80,0.35)" : "rgba(240,180,41,0.4)" }
            ));

            kpiGrid.appendChild(makeKpi(
                isZh ? "强化挂机耗时" : "Action Time",
                fmtEnhDuration(bestRow.actionSeconds),
                "#58a6ff",
                isZh
                    ? `期望 ${fmtEnhCount(bestRow.attempts)} 次 · 单次 ${params.attemptSeconds.toFixed(2)}s`
                    : `${fmtEnhCount(bestRow.attempts)} attempts · ${params.attemptSeconds.toFixed(2)}s/att`
            ));

            kpiGrid.appendChild(makeKpi(
                isZh ? "材料与保护折算" : "Mat & Protection",
                fmtEnhDuration(matProtSum),
                Number.isFinite(matProtSum) ? "#d2a8ff" : "#f0b429",
                isZh
                    ? `期望保护 ${fmtEnhCount(bestRow.protectsConsumed)} 个 · 损耗 ${Number.isFinite(bestRow.resourceSecondsPerHour) ? `${(bestRow.resourceSecondsPerHour / 3600).toFixed(2)}h/h` : "∞"}`
                    : `${fmtEnhCount(bestRow.protectsConsumed)} protects · Burn ${Number.isFinite(bestRow.resourceSecondsPerHour) ? `${(bestRow.resourceSecondsPerHour / 3600).toFixed(2)}h/h` : "∞"}`
            ));

            if (comp.philosophersMirrorPlan) {
                const mp = comp.philosophersMirrorPlan;
                const saved = Number.isFinite(bestRow.totalSeconds) ? bestRow.totalSeconds - mp.totalSeconds : 0;
                kpiGrid.appendChild(makeKpi(
                    isZh ? "贤者之镜合成更优" : "Mirror Merge Better",
                    fmtEnhDuration(mp.totalSeconds),
                    "#bc8cff",
                    isZh
                        ? `比普通强化省 ${fmtEnhDuration(saved)} · 点击查看合成明细`
                        : `Saves ${fmtEnhDuration(saved)} · Click for details`,
                    {
                        badge: isZh ? "推荐" : "Best",
                        badgeBg: "rgba(188,140,255,0.22)",
                        badgeColor: "#d2a8ff",
                        border: "rgba(188,140,255,0.5)",
                        onClick: () => openEnhancingMirrorModal(selectedHrid, mp, bestRow),
                    }
                ));
            } else {
                kpiGrid.appendChild(makeKpi(
                    isZh ? "经验效率" : "XP Efficiency",
                    `${fmtEnhXpRate(bestRow.xpPerHour)}/h`,
                    "#f0b429",
                    isZh
                        ? `总期望经验 ${fmtEnhXpRate(bestRow.totalXp)}${params.wisdomFraction > 0 ? ` · 含经验加成 +${(params.wisdomFraction * 100).toFixed(1)}%` : ""}`
                        : `Total XP ${fmtEnhXpRate(bestRow.totalXp)}`
                ));
            }

            root.appendChild(kpiGrid);
        }

        // =====================================================================
        // 4. Results Section: View Switch + Table
        // =====================================================================
        const resCard = document.createElement("div");
        resCard.className = "ict-card";
        resCard.style.cssText = "display:flex;flex-direction:column;gap:8px;";

        const resHdr = document.createElement("div");
        resHdr.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;";

        const viewSeg = document.createElement("div");
        viewSeg.className = "ict-seg";
        for (const [vk, vl] of [["prot", isZh ? "保护等级对比" : "Protect-From Comparison"], ["ladder", isZh ? "+1 ~ +20 阶梯总览" : "+1 ~ +20 Target Ladder"]]) {
            const vb = document.createElement("button");
            vb.type = "button";
            vb.className = `ict-seg-btn${enhancingCalcUiState.resultView === vk ? " is-active" : ""}`;
            vb.textContent = vl;
            vb.addEventListener("click", () => {
                enhancingCalcUiState.resultView = vk;
                rerender();
            });
            viewSeg.appendChild(vb);
        }

        const resHint = document.createElement("span");
        resHint.style.cssText = "font-size:11px;color:#9aa4bf;";
        resHint.textContent = enhancingCalcUiState.resultView === "prot"
            ? (isZh ? "点击任意行查看耗时构成与逐级成功率" : "Click any row for breakdown & per-level rates")
            : (isZh ? "点击任意目标等级切换到保护对比视图" : "Click any target row to inspect protect-from options");

        resHdr.append(viewSeg, resHint);
        resCard.appendChild(resHdr);

        const tableWrap = document.createElement("div");
        tableWrap.className = "ict-table-wrap ict-scroll";

        if (enhancingCalcUiState.resultView === "prot") {
            const tbl = document.createElement("table");
            tbl.className = "ict-table";
            const thead = document.createElement("thead");
            const hRow = document.createElement("tr");

            const addTh = (content, align = "right", title = "", extraClass = "") => {
                const th = document.createElement("th");
                if (extraClass) th.className = extraClass;
                th.style.textAlign = align;
                th.style.whiteSpace = "nowrap";
                if (title) th.title = title;
                if (typeof content === "string") th.textContent = content;
                else th.appendChild(content);
                hRow.appendChild(th);
            };

            addTh(isZh ? "保护起点" : "Prot", "left");
            addTh(isZh ? "期望次数" : "Attempts");
            addTh(isZh ? "挂机时间" : "Action");
            addTh(isZh ? "经验 / h" : "XP/h", "right", "", "ict-col-wide");
            for (const m of econ.materials) {
                const ic = makeEnhIconEl(m.itemHrid, 16);
                addTh(ic || m.name, "right", `${m.name} (${isZh ? "每次" : "/att"} ${m.countPerAttempt})`);
            }
            addTh(isZh ? "保护消耗" : "Protects");
            addTh(isZh ? "材料+保护工时" : "Mat+Prot");
            addTh(isZh ? "损耗 / h" : "Burn/h", "right", "", "ict-col-wide");
            addTh(isZh ? "铁牛总工时" : "Total Time");
            thead.appendChild(hRow);
            tbl.appendChild(thead);

            const tbody = document.createElement("tbody");
            for (const row of comp.rows) {
                const tr = document.createElement("tr");
                tr.style.cursor = "pointer";
                if (row.isBest) {
                    tr.classList.add("is-best-row");
                    tr.style.background = "rgba(63,185,80,0.10)";
                }
                const unpricedTip = row.unpricedReasons.length > 0
                    ? (isZh
                        ? `未配置来源工时：${row.unpricedReasons.map((r) => `${r.name}(${r.role})`).join("、")}。请前往战斗配置/地牢配置设置，或在上方手动覆盖小时数。`
                        : `Unpriced: ${row.unpricedReasons.map((r) => r.name).join(", ")}. Configure in Combat/Dungeon tab or override hours above.`)
                    : "";

                tr.addEventListener("click", () => openEnhancingRowDetailModal(comp, row));

                const addTd = (text, align = "right", css = "", title = "", extraClass = "") => {
                    const td = document.createElement("td");
                    if (extraClass) td.className = extraClass;
                    td.style.cssText = `padding:6px 5px;text-align:${align};white-space:nowrap;${css}`;
                    td.textContent = text;
                    if (title) td.title = title;
                    tr.appendChild(td);
                };

                addTd(
                    `${row.isBest ? "🏆 " : ""}${row.protectAt > 0 ? `+${row.protectAt}` : (isZh ? "不保护" : "None")}`,
                    "left",
                    `font-weight:${row.isBest ? "700" : "500"};color:${row.isBest ? "#3fb950" : "#e6edf3"};`
                );
                addTd(fmtEnhCount(row.attempts), "right", "color:#cbd5e1;");
                addTd(fmtEnhDuration(row.actionSeconds), "right", "color:#79b8ff;");
                addTd(fmtEnhXpRate(row.xpPerHour), "right", "color:#f0b429;", "", "ict-col-wide");

                for (const m of row.materialEntries) {
                    const mTitle = m.isCoin
                        ? `${m.name}: ${Math.round(m.totalCount).toLocaleString()} (0s)`
                        : `${m.name}: ${fmtEnhCount(m.totalCount)} · ${m.unpriced ? (isZh ? "∞ 未配置" : "∞ Unpriced") : fmtEnhDuration(m.totalSeconds)}`;
                    addTd(
                        fmtEnhCount(m.totalCount),
                        "right",
                        `color:${m.unpriced ? "#f0b429" : (m.isCoin ? "#9aa4bf" : "#cbd5e1")};`,
                        mTitle
                    );
                }

                addTd(
                    row.protectsConsumed > 0 ? fmtEnhCount(row.protectsConsumed) : "—",
                    "right",
                    `color:${row.protectsConsumed > 0 ? (!Number.isFinite(row.protectionTotalSeconds) ? "#f0b429" : "#d2a8ff") : "#6e7681"};`,
                    row.protectsConsumed > 0 ? `${row.protectionItemName}: ${fmtEnhDuration(row.protectionTotalSeconds)}` : ""
                );

                const matProtSum = row.materialTotalSeconds + row.protectionTotalSeconds;
                addTd(
                    fmtEnhDuration(matProtSum),
                    "right",
                    `color:${Number.isFinite(matProtSum) ? "#cbd5e1" : "#f0b429"};`,
                    unpricedTip
                );

                addTd(
                    Number.isFinite(row.resourceSecondsPerHour) ? `${(row.resourceSecondsPerHour / 3600).toFixed(2)}h/h` : "∞",
                    "right",
                    `color:${Number.isFinite(row.resourceSecondsPerHour) ? "#9aa4bf" : "#f0b429"};`,
                    unpricedTip,
                    "ict-col-wide"
                );

                addTd(
                    fmtEnhDuration(row.totalSeconds),
                    "right",
                    `font-weight:700;color:${Number.isFinite(row.totalSeconds) ? (row.isBest ? "#3fb950" : "#e6edf3") : "#f0b429"};`,
                    unpricedTip
                );

                tbody.appendChild(tr);
            }
            tbl.appendChild(tbody);
            tableWrap.appendChild(tbl);
        } else {
            // +1 ~ +20 Target Ladder view
            const ladder = computeEnhancingTargetLadder(buildEngineConfig());
            const tbl = document.createElement("table");
            tbl.className = "ict-table";
            tbl.innerHTML = isZh
                ? `<thead><tr>
                    <th style="text-align:left;">目标</th>
                    <th style="text-align:center;">最优保护</th>
                    <th class="ict-col-wide" style="text-align:left;">保护道具</th>
                    <th class="ict-col-wide" style="text-align:right;">期望次数</th>
                    <th class="ict-col-wide" style="text-align:right;">挂机时间</th>
                    <th style="text-align:right;">保护消耗</th>
                    <th style="text-align:right;">材料+保护</th>
                    <th style="text-align:right;">总工时</th>
                    <th style="text-align:right;">增量</th>
                </tr></thead>`
                : `<thead><tr>
                    <th style="text-align:left;">Target</th>
                    <th style="text-align:center;">Best Prot</th>
                    <th class="ict-col-wide" style="text-align:left;">Prot Item</th>
                    <th class="ict-col-wide" style="text-align:right;">Attempts</th>
                    <th class="ict-col-wide" style="text-align:right;">Action</th>
                    <th style="text-align:right;">Protects</th>
                    <th style="text-align:right;">Mat+Prot</th>
                    <th style="text-align:right;">Total Time</th>
                    <th style="text-align:right;">Delta</th>
                </tr></thead>`;
            const tbody = document.createElement("tbody");
            for (const item of ladder) {
                const r = item.bestRow;
                const isCurTarget = item.level === enhancingCalcUiState.targetLevel;
                const tr = document.createElement("tr");
                tr.style.cursor = "pointer";
                if (isCurTarget) {
                    tr.classList.add("is-active-row");
                    tr.style.background = "rgba(88,166,255,0.12)";
                }
                tr.addEventListener("click", () => {
                    enhancingCalcUiState.targetLevel = item.level;
                    enhancingCalcUiState.resultView = "prot";
                    rerender();
                });

                const unpricedTip = r.unpricedReasons.length > 0
                    ? (isZh ? `未配置：${r.unpricedReasons.map((u) => u.name).join("、")}` : `Unpriced: ${r.unpricedReasons.map((u) => u.name).join(", ")}`)
                    : "";

                const matProtSum = r.materialTotalSeconds + r.protectionTotalSeconds;
                const protItemLabel = item.philosophersMirrorPlan
                    ? (isZh ? "贤者之镜合成" : "Philosopher's Mirror")
                    : (r.protectsConsumed > 0 ? r.protectionItemName : "—");

                const safeUnpricedTip = typeof escapeRcHtml === "function" ? escapeRcHtml(unpricedTip) : unpricedTip;
                const safeProtLabel = typeof escapeRcHtml === "function" ? escapeRcHtml(protItemLabel) : protItemLabel;

                tr.innerHTML = `
                    <td style="padding:5px;font-weight:700;color:${isCurTarget ? "#79b8ff" : "#e6edf3"};">+${item.level}</td>
                    <td style="padding:5px;text-align:center;color:${item.philosophersMirrorPlan ? "#d2a8ff" : "#3fb950"};font-weight:600;">${item.philosophersMirrorPlan ? (isZh ? "镜像" : "Mirror") : (r.protectAt > 0 ? `+${r.protectAt}` : (isZh ? "不保护" : "None"))}</td>
                    <td class="ict-col-wide" style="padding:5px;color:${item.philosophersMirrorPlan ? "#d2a8ff" : "#cbd5e1"};">${safeProtLabel}</td>
                    <td class="ict-col-wide" style="padding:5px;text-align:right;color:#cbd5e1;">${fmtEnhCount(r.attempts)}</td>
                    <td class="ict-col-wide" style="padding:5px;text-align:right;color:#79b8ff;">${fmtEnhDuration(r.actionSeconds)}</td>
                    <td style="padding:5px;text-align:right;color:${r.protectsConsumed > 0 ? "#d2a8ff" : "#6e7681"};">${r.protectsConsumed > 0 ? fmtEnhCount(r.protectsConsumed) : "—"}</td>
                    <td style="padding:5px;text-align:right;color:${Number.isFinite(matProtSum) ? "#cbd5e1" : "#f0b429"};" title="${safeUnpricedTip}">${fmtEnhDuration(matProtSum)}</td>
                    <td style="padding:5px;text-align:right;font-weight:700;color:${Number.isFinite(item.effectiveTotalSeconds) ? (item.philosophersMirrorPlan ? "#d2a8ff" : "#3fb950") : "#f0b429"};" title="${safeUnpricedTip}">${fmtEnhDuration(item.effectiveTotalSeconds)}</td>
                    <td style="padding:5px;text-align:right;color:${Number.isFinite(item.deltaSeconds) ? "#9aa4bf" : "#f0b429"};">${Number.isFinite(item.deltaSeconds) ? `+${fmtEnhDuration(item.deltaSeconds)}` : "∞"}</td>
                `;
                tbody.appendChild(tr);
            }
            tbl.appendChild(tbody);
            tableWrap.appendChild(tbl);
        }

        resCard.appendChild(tableWrap);
        root.appendChild(resCard);
    }
