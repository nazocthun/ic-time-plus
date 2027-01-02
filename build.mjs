#!/usr/bin/env node
/**
 * Zero-dependency bundler for ICTime-Mod (MIT License).
 * Applies formula fixes, consolidates DOM observers into DomMutationHub,
 * injects the unified TransmuteChainEngine & RareChainPanel modules, and
 * emits a single-file Tampermonkey userscript at dist/ICTime.user.js.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliArgs = new Set(process.argv.slice(2));

function getCurrentGitBranch() {
    try {
        return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
            cwd: __dirname,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
        }).trim();
    } catch {
        return "main";
    }
}

const CURRENT_BRANCH = getCurrentGitBranch();
const IS_BETA_BUILD = cliArgs.has("--beta") || (!cliArgs.has("--release") && CURRENT_BRANCH !== "main");
const BASE_VERSION = "2.1.0";
const BETA_VERSION = "2.1.0-beta.2";
const BUILD_VERSION = IS_BETA_BUILD ? BETA_VERSION : BASE_VERSION;
const NAME_SUFFIX = IS_BETA_BUILD ? " (Beta)" : "";
const NAMESPACE_URI = IS_BETA_BUILD
    ? "https://github.com/nazocthun/ic-time-plus#beta"
    : "https://github.com/nazocthun/ic-time-plus";

function read(rel) {
    return fs.readFileSync(path.join(__dirname, rel), "utf8");
}

function replaceExact(src, target, replacement, label) {
    const idx = src.indexOf(target);
    if (idx === -1) {
        throw new Error(`[build] Anchor not found for: ${label}`);
    }
    if (src.indexOf(target, idx + 1) !== -1) {
        throw new Error(`[build] Anchor matched multiple times for: ${label}`);
    }
    return src.slice(0, idx) + replacement + src.slice(idx + target.length);
}

let code = read("ICTime.orig.user.js");
const domHubCode = read("src/core/dom-hub.js");
const combatDropEngineCode = read("src/core/combat-drop-engine.js");
const combatSimEngineCode = read("src/core/combat-sim-engine.js");
const transmuteEngineCode = read("src/core/transmute-engine.js");
const combatEphPanelCode = read("src/ui/combat-eph-panel.js");
const rareChainPanelCode = read("src/ui/rare-chain-panel.js");
const timecalcSettingsPanelCode = read("src/ui/timecalc-settings-panel.js");
const enhancingEngineCode = read("src/core/enhancing-engine.js");
const enhancingCalcPanelCode = read("src/ui/enhancing-calc-panel.js");
const essenceSourcePanelCode = read("src/ui/essence-source-panel.js");

// Normalize CRLF -> LF and leading Tabs -> 4 spaces for clean anchor patching (converted back to Tabs on emit for compact <2MB bundle)
if (code.includes("\r\n")) code = code.replace(/\r\n/g, "\n");
code = code.replace(/^\t+/gm, (m) => "    ".repeat(m.length));

// 1. Metadata & MIT header (unique @name & @namespace to avoid collision with upstream ICTime)
code = replaceExact(
    code,
    `// @name         ICTime
// @name:zh-CN   ICTime 时间计算
// @namespace    http://tampermonkey.net/
// @version      2.1.20
// @description  在 Milky Way Idle 中显示物品时间成本及相关辅助信息。
// @author       dakonglong`,
    `// @name         ICTime Plus${NAME_SUFFIX}
// @name:en      ICTime Plus${NAME_SUFFIX}
// @name:zh-CN   ICTime Plus 铁牛时间与稀有链计算${NAME_SUFFIX}
// @namespace    ${NAMESPACE_URI}
// @version      ${BUILD_VERSION}
// @description  Show item time cost, rare transmutation chains, and IronCow helper info in Milky Way Idle (MIT refactored fork).
// @description:en  Show item time cost, rare transmutation chains, and IronCow helper info in Milky Way Idle (MIT refactored fork).
// @description:zh-CN  在 Milky Way Idle 中显示物品时间成本、稀有转化链规划与铁牛辅助信息（MIT 重构增强版）。
// @author       nazocthun forked from dakonglong`,
    "header-meta"
);

code = replaceExact(
    code,
    `    window.__ICTIME_VERSION__ = "2.1.20";`,
    `    window.__ICTIME_VERSION__ = "${BUILD_VERSION}";
    const isZh = true;`,
    "runtime-version"
);

code = replaceExact(
    code,
    `// @run-at       document-start
// @downloadURL https://update.greasyfork.org/scripts/573779/ICTime.user.js
// @updateURL https://update.greasyfork.org/scripts/573779/ICTime.meta.js
// ==/UserScript==`,
    `// @run-at       document-start
// (Disabled upstream @downloadURL/@updateURL to protect local MIT fork)
// ==/UserScript==`,
    "header-urls"
);

// 2. Fix catalyst constants (0.075/0.125 flat -> 0.15/0.25 multiplicative ratio)
code = replaceExact(
    code,
    `    const FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES = {
        "/items/butter_of_proficiency": {
            sourceItemHrid: "/items/holy_sword",
            fallbackSourceItemHrids: ["/items/holy_bulwark"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.075,
        },
        "/items/thread_of_expertise": {
            sourceItemHrid: "/items/umbral_tunic",
            fallbackSourceItemHrids: ["/items/radiant_robe_top"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.075,
        },
        "/items/branch_of_insight": {
            sourceItemHrid: "/items/arcane_crossbow",
            fallbackSourceItemHrids: ["/items/arcane_bow"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.075,
        },
    };

    const TRANSMUTE_CATALYST_SUCCESS_BONUSES = {
        "/items/catalyst_of_transmutation": 0.075,
        "/items/prime_catalyst": 0.125,
    };`,
    `    const FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES = {
        "/items/butter_of_proficiency": {
            sourceItemHrid: "/items/holy_sword",
            fallbackSourceItemHrids: ["/items/holy_bulwark"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.15,
        },
        "/items/thread_of_expertise": {
            sourceItemHrid: "/items/umbral_tunic",
            fallbackSourceItemHrids: ["/items/radiant_robe_top"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.15,
        },
        "/items/branch_of_insight": {
            sourceItemHrid: "/items/arcane_crossbow",
            fallbackSourceItemHrids: ["/items/arcane_bow"],
            catalystItemHrid: "/items/catalyst_of_transmutation",
            catalystSuccessBonus: 0.15,
        },
    };

    const TRANSMUTE_CATALYST_SUCCESS_BONUSES = {
        "/items/catalyst_of_transmutation": 0.15,
        "/items/prime_catalyst": 0.25,
    };`,
    "catalyst-constants"
);

// 2b. Extend live MWI client bundle i18n parser with combat action & monster Chinese names
code = replaceExact(
    code,
    `        localizedItemNameMap: new Map(),`,
    `        localizedItemNameMap: new Map(),
        localizedActionNameMap: new Map(),
        localizedMonsterNameMap: new Map(),
        discoveredSpriteBaseMap: new Map(),`,
    "state-localized-maps"
);

code = replaceExact(
    code,
    `            const names = i18n.getResourceBundle("zh", "translation")?.itemNames;
            if (names && !state.isShutDown) {
                for (const [id, name] of Object.entries(names)) {
                    if (name) state.localizedItemNameMap.set(id, name);
                }`,
    `            const zhBundle = i18n.getResourceBundle("zh", "translation");
            const names = zhBundle?.itemNames;
            const actionNames = zhBundle?.actionNames;
            const monsterNames = zhBundle?.combatMonsterNames;
            if (actionNames && !state.isShutDown) {
                for (const [id, name] of Object.entries(actionNames)) {
                    if (name && id.startsWith("/actions/combat/")) state.localizedActionNameMap.set(id, name);
                }
            }
            if (monsterNames && !state.isShutDown) {
                for (const [id, name] of Object.entries(monsterNames)) {
                    if (name && id.startsWith("/monsters/")) state.localizedMonsterNameMap.set(id, name);
                }
            }
            if (names && !state.isShutDown) {
                for (const [id, name] of Object.entries(names)) {
                    if (name) state.localizedItemNameMap.set(id, name);
                }
                _cachedCombatZonesRef = null;
                state.combatDropPlanMapCache = null;`,
    "i18n-combat-actions"
);

// 3. Add rareChainPlanCache & actionTypeFoodSlotsMap to state and clearCaches()
code = replaceExact(
    code,
    `        actionTypeDrinkSlotsMap: null,`,
    `        actionTypeDrinkSlotsMap: null,
        actionTypeFoodSlotsMap: null,`,
    "state-food-slots"
);

code = replaceExact(
    code,
    `                actionTypeDrinkSlotsMap: appState.actionTypeDrinkSlotsDict,`,
    `                actionTypeDrinkSlotsMap: appState.actionTypeDrinkSlotsDict,
                actionTypeFoodSlotsMap: appState.actionTypeFoodSlotsDict || appState.actionTypeFoodSlotsMap || null,`,
    "hydrate-food-slots"
);

code = replaceExact(
    code,
    `        fixedTransmutePlanCache: new Map(),`,
    `        fixedTransmutePlanCache: new Map(),
        rareChainPlanCache: new Map(),
        teaLeafFallbackPlanCache: new Map(),
        computingTeaLeafFallbackSet: new Set(),
        combatDropPlanMapCache: null,
        computingPhiloFallbackPlan: false,
        lastCalcFingerprint: "",`,
    "state-cache"
);

code = replaceExact(
    code,
    `        state.fixedTransmutePlanCache.clear();`,
    `        state.fixedTransmutePlanCache.clear();
        state.rareChainPlanCache.clear();
        state.teaLeafFallbackPlanCache.clear();
        state.combatDropPlanMapCache = null;
        if (typeof _attachedEssenceYieldMemo !== "undefined") _attachedEssenceYieldMemo.clear();`,
    "clear-caches"
);

code = replaceExact(
    code,
    `        state.cyclicSolveDepth = 0;
        state.outputActionCache = null;
        state.maxEnhancementByItem = null;`,
    `        state.cyclicSolveDepth = 0;
        state.maxEnhancementByItem = null;`,
    "clear-caches-keep-output-action"
);

code = replaceExact(
    code,
    `            fixedTransmutePlanCache: state.fixedTransmutePlanCache,`,
    `            fixedTransmutePlanCache: state.fixedTransmutePlanCache,
            rareChainPlanCache: state.rareChainPlanCache,
            teaLeafFallbackPlanCache: state.teaLeafFallbackPlanCache,
            computingTeaLeafFallbackSet: state.computingTeaLeafFallbackSet,
            combatDropPlanMapCache: state.combatDropPlanMapCache,
            computingPhiloFallbackPlan: state.computingPhiloFallbackPlan,`,
    "snapshot-cache"
);

code = replaceExact(
    code,
    `        state.fixedTransmutePlanCache = new Map();`,
    `        state.fixedTransmutePlanCache = new Map();
        state.rareChainPlanCache = new Map();
        state.teaLeafFallbackPlanCache = new Map();
        state.computingTeaLeafFallbackSet = new Set();
        state.combatDropPlanMapCache = null;
        state.computingPhiloFallbackPlan = false;`,
    "isolate-cache-reset"
);

code = replaceExact(
    code,
    `            state.fixedTransmutePlanCache = snapshot.fixedTransmutePlanCache;`,
    `            state.fixedTransmutePlanCache = snapshot.fixedTransmutePlanCache;
            state.rareChainPlanCache = snapshot.rareChainPlanCache;
            state.teaLeafFallbackPlanCache = snapshot.teaLeafFallbackPlanCache;
            state.computingTeaLeafFallbackSet = snapshot.computingTeaLeafFallbackSet;
            state.combatDropPlanMapCache = snapshot.combatDropPlanMapCache;
            state.computingPhiloFallbackPlan = snapshot.computingPhiloFallbackPlan;`,
    "isolate-cache-restore"
);

// 3b. Optimize updateClientData & updateCharacterData to avoid 1-second full cache invalidations on XP/resource ticks
code = replaceExact(
    code,
    `        const actionDetailMap = normalizeActionDetailMap(obj);
        const itemDetailMap = normalizeItemDetailMap(obj);
        const shopItemDetailMap = normalizeShopItemDetailMap(obj);
        if (actionDetailMap) {
            state.actionDetailMap = actionDetailMap;
        }
        if (itemDetailMap) {
            state.itemDetailMap = itemDetailMap;
            state.itemNameToHrid.clear();
            for (const [itemHrid, item] of Object.entries(itemDetailMap)) {
                if (item?.name) {
                    state.itemNameToHrid.set(item.name, itemHrid);
                }
            }
        }
        if (shopItemDetailMap) {
            state.shopItemDetailMap = shopItemDetailMap;
        }
        if (obj.enhancementLevelTotalBonusMultiplierTable) {
            state.enhancementLevelTotalBonusMultiplierTable = obj.enhancementLevelTotalBonusMultiplierTable;
        }
        if (obj.talismanModifierDetailMap) {
            state.talismanModifierDetailMap = obj.talismanModifierDetailMap;
        }
    }`,
    `        const actionDetailMap = normalizeActionDetailMap(obj);
        const itemDetailMap = normalizeItemDetailMap(obj);
        const shopItemDetailMap = normalizeShopItemDetailMap(obj);
        const actionChanged = Boolean(actionDetailMap && actionDetailMap !== state.actionDetailMap);
        const itemChanged = Boolean(itemDetailMap && (itemDetailMap !== state.itemDetailMap || state.itemNameToHrid.size === 0));
        if (actionChanged) {
            state.actionDetailMap = actionDetailMap;
            state.outputActionCache = null;
        }
        if (itemChanged) {
            state.itemDetailMap = itemDetailMap;
            state.itemNameToHrid.clear();
            for (const [itemHrid, item] of Object.entries(itemDetailMap)) {
                if (item?.name) {
                    state.itemNameToHrid.set(item.name, itemHrid);
                }
            }
        }
        if (shopItemDetailMap) {
            state.shopItemDetailMap = shopItemDetailMap;
        }
        if (obj.enhancementLevelTotalBonusMultiplierTable) {
            state.enhancementLevelTotalBonusMultiplierTable = obj.enhancementLevelTotalBonusMultiplierTable;
        }
        if (obj.talismanModifierDetailMap) {
            state.talismanModifierDetailMap = obj.talismanModifierDetailMap;
        }
    }`,
    "smart-hydration-client"
);

code = replaceExact(
    code,
    `    function updateCharacterData(obj, { refreshTooltips = true } = {}) {
        if (!isTestServer && publishedCharacterId !== getCurrentCharacterId()) {
            runUiGuarded("publishLiveProfile", () => publishLiveProfile(obj));
        }
        // The test client still owns the session, recipes, item stats and action tables.
        if (liveProfile) obj = { ...obj, ...liveProfile.data };
        Object.assign(state, obj);
        state.characterSkills = getContainerValues(obj.characterSkillMap);
        state.characterItems = getContainerValues(obj.characterItemMap);
        clearCaches();
        if (state.timeCalculatorContainer?.isConnected &&
            state.timeCalculatorLoadedCharacterId !== null &&
            state.timeCalculatorLoadedCharacterId !== getCurrentCharacterId()) {
            rerenderTimeCalculatorPanel();
        }
        if (refreshTooltips) refreshOpenTooltips();
    }`,
    `    function updateCharacterData(obj, { refreshTooltips = true } = {}) {
        if (!isTestServer && publishedCharacterId !== getCurrentCharacterId()) {
            runUiGuarded("publishLiveProfile", () => publishLiveProfile(obj));
        }
        // The test client still owns the session, recipes, item stats and action tables.
        if (liveProfile) obj = { ...obj, ...liveProfile.data };
        Object.assign(state, obj);
        state.characterSkills = getContainerValues(obj.characterSkillMap);
        state.characterItems = getContainerValues(obj.characterItemMap);
        const nextFp = computeCharacterCalcFingerprint(obj) + (liveProfile ? \`|lp:\${liveProfile.id || ""}:\${liveProfile.calculator || ""}\` : "");
        if (nextFp !== state.lastCalcFingerprint) {
            state.lastCalcFingerprint = nextFp;
            clearCaches();
            if (state.timeCalculatorContainer?.isConnected &&
                state.timeCalculatorLoadedCharacterId !== null &&
                state.timeCalculatorLoadedCharacterId !== getCurrentCharacterId()) {
                rerenderTimeCalculatorPanel();
            }
            if (refreshTooltips) refreshOpenTooltips();
        }
    }`,
    "smart-hydration-character"
);

// 4. Fix Alchemy success-rate & under-level penalty formulas (0.5 -> 0.9, unified multiplicative stacking)
code = replaceExact(
    code,
    `    function getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary) {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const itemLevel = Math.max(1, Number(sourceItem.itemLevel || 0));
        const effectiveLevel = Math.max(0, Number(actionSummary.effectiveLevel || getSkillLevel("/skills/alchemy")));
        const levelMultiplier = effectiveLevel >= itemLevel
            ? 1
            : Math.max(0, 1 - 0.5 * (1 - effectiveLevel / itemLevel));
        const baseChance = 0.6 * levelMultiplier;
        const multipliedChance = baseChance * (1 + Number(actionSummary.alchemySuccessFraction || 0));
        return clamp01(multipliedChance + Number(actionSummary.successRateFraction || 0));
    }

    function getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary) {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const itemLevel = Math.max(1, Number(sourceItem.itemLevel || 0));
        const effectiveLevel = Math.max(0, Number(actionSummary.effectiveLevel || getSkillLevel("/skills/alchemy")));
        const levelMultiplier = effectiveLevel >= itemLevel
            ? 1
            : Math.max(0, 1 - 0.5 * (1 - effectiveLevel / itemLevel));
        const baseChance = Number(sourceItem.alchemyDetail?.transmuteSuccessRate || 0) * levelMultiplier;
        const multipliedChance = baseChance * (1 + Number(actionSummary.alchemySuccessFraction || 0));
        return clamp01(multipliedChance + Number(actionSummary.successRateFraction || 0));
    }

    function getAlchemyCoinifySuccessChance(sourceItemHrid, actionSummary) {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const baseChance = 0.7;
        const multipliedChance = baseChance * (1 + Number(actionSummary.alchemySuccessFraction || 0));
        return clamp01(multipliedChance + Number(actionSummary.successRateFraction || 0));
    }`,
    `    function getAlchemyUnderLevelPenalty(itemLevel, effectiveLevel) {
        const safeItemLevel = Math.max(1, Number(itemLevel || 0));
        const safeEffectiveLevel = Math.max(0, Number(effectiveLevel || 0));
        return safeEffectiveLevel >= safeItemLevel
            ? 0
            : (0.9 / safeItemLevel) * (safeEffectiveLevel - safeItemLevel);
    }

    function getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary, catalystItemHrid = "") {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const itemLevel = Math.max(1, Number(sourceItem.itemLevel || 0));
        const effectiveLevel = Math.max(0, Number(actionSummary.effectiveLevel || getSkillLevel("/skills/alchemy")));
        const levelPenalty = getAlchemyUnderLevelPenalty(itemLevel, effectiveLevel);
        const catalystBonus = catalystItemHrid === "/items/catalyst_of_decomposition"
            ? 0.15
            : catalystItemHrid === "/items/prime_catalyst"
                ? 0.25
                : 0;
        const multiplier = Math.max(0, 1 + catalystBonus + Number(actionSummary.alchemySuccessFraction || 0) + levelPenalty);
        return clamp01(0.6 * multiplier + Number(actionSummary.successRateFraction || 0));
    }

    function getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, catalystItemHrid = "", fallbackCatalystBonus = 0) {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const itemLevel = Math.max(1, Number(sourceItem.itemLevel || 0));
        const effectiveLevel = Math.max(0, Number(actionSummary.effectiveLevel || getSkillLevel("/skills/alchemy")));
        const levelPenalty = getAlchemyUnderLevelPenalty(itemLevel, effectiveLevel);
        const catalystBonus = getAlchemyTransmuteCatalystSuccessBonus(catalystItemHrid, fallbackCatalystBonus);
        const baseChance = Number(sourceItem.alchemyDetail?.transmuteSuccessRate || 0);
        const multiplier = Math.max(0, 1 + catalystBonus + Number(actionSummary.alchemySuccessFraction || 0) + levelPenalty);
        return clamp01(baseChance * multiplier + Number(actionSummary.successRateFraction || 0));
    }

    function getAlchemyCoinifySuccessChance(sourceItemHrid, actionSummary, catalystItemHrid = "") {
        const sourceItem = state.itemDetailMap?.[sourceItemHrid];
        if (!sourceItem || !actionSummary) {
            return 0;
        }
        const itemLevel = Math.max(1, Number(sourceItem.itemLevel || 0));
        const effectiveLevel = Math.max(0, Number(actionSummary.effectiveLevel || getSkillLevel("/skills/alchemy")));
        const levelPenalty = getAlchemyUnderLevelPenalty(itemLevel, effectiveLevel);
        const catalystBonus = catalystItemHrid === "/items/catalyst_of_coinification"
            ? 0.15
            : catalystItemHrid === "/items/prime_catalyst"
                ? 0.25
                : 0;
        const multiplier = Math.max(0, 1 + catalystBonus + Number(actionSummary.alchemySuccessFraction || 0) + levelPenalty);
        return clamp01(0.7 * multiplier + Number(actionSummary.successRateFraction || 0));
    }`,
    "alchemy-success-fns"
);

// 5. Inject modular core & UI blocks right after getAlchemyTransmuteCatalystSuccessBonus
code = replaceExact(
    code,
    `    function getAlchemyDecomposeEnhancingEssenceOutput(itemLevel, enhancementLevel) {`,
    `${domHubCode}\n\n${combatDropEngineCode}\n\n${combatSimEngineCode}\n\n${transmuteEngineCode}\n\n${combatEphPanelCode}\n\n${rareChainPanelCode}\n\n${timecalcSettingsPanelCode}\n\n${enhancingEngineCode}\n\n${enhancingCalcPanelCode}\n\n${essenceSourcePanelCode}\n\n    function getAlchemyDecomposeEnhancingEssenceOutput(itemLevel, enhancementLevel) {`,
    "inject-modules"
);

// 6. Update all 9 catalyst call sites
code = replaceExact(
    code,
    `        const actionSummary = getActionSummary(decomposeAction);
        const catalystMultiplier = catalystItemHrid === "/items/catalyst_of_decomposition"
            ? 1.15
            : catalystItemHrid === "/items/prime_catalyst"
                ? 1.25
                : 1;
        const successChance = clamp01(getAlchemyDecomposeSuccessChance(itemHrid, actionSummary) * catalystMultiplier);`,
    `        const actionSummary = getActionSummary(decomposeAction);
        const successChance = getAlchemyDecomposeSuccessChance(itemHrid, actionSummary, catalystItemHrid);`,
    "callsite-decompose-essence"
);

code = replaceExact(
    code,
    `        const mirrorSuccess = clamp01(getAlchemyTransmuteSuccessChance(MIRROR_OF_PROTECTION_HRID, summary) + getAlchemyTransmuteCatalystSuccessBonus(catalystHrid));`,
    `        const mirrorSuccess = getAlchemyTransmuteSuccessChance(MIRROR_OF_PROTECTION_HRID, summary, catalystHrid);`,
    "callsite-gem-mirror"
);

code = replaceExact(
    code,
    `            const catalyst = index === solarIndex ? catalystHrid : "";
            const success = clamp01(getAlchemyTransmuteSuccessChance(itemHrid, summary) + getAlchemyTransmuteCatalystSuccessBonus(catalyst));`,
    `            const catalyst = index === solarIndex ? catalystHrid : "";
            const success = getAlchemyTransmuteSuccessChance(itemHrid, summary, catalyst);`,
    "callsite-gem-loop"
);

code = replaceExact(
    code,
    `            const efficiency = action ? 1 : 1 + getAlchemyDecomposeEfficiencyFraction(sourceHrid, summary);
            const baseSuccess = getAlchemyTransmuteSuccessChance(sourceHrid, summary);
            const bulkCount = Number(alchemy.bulkMultiplier || 1);
            for (const { catalystHrid, catalystSeconds } of catalysts) {
                const success = clamp01(baseSuccess + getAlchemyTransmuteCatalystSuccessBonus(catalystHrid));`,
    `            const efficiency = action ? 1 : 1 + getAlchemyDecomposeEfficiencyFraction(sourceHrid, summary);
            const bulkCount = Number(alchemy.bulkMultiplier || 1);
            for (const { catalystHrid, catalystSeconds } of catalysts) {
                const success = getAlchemyTransmuteSuccessChance(sourceHrid, summary, catalystHrid);`,
    "callsite-combat-mat"
);

code = replaceExact(
    code,
    `                const success = clamp01(getAlchemyTransmuteSuccessChance(itemHrid, summary) + getAlchemyTransmuteCatalystSuccessBonus(catalystHrid));`,
    `                const success = getAlchemyTransmuteSuccessChance(itemHrid, summary, catalystHrid);`,
    "callsite-dungeon-mat"
);

// (Upstream v1.0.58 removed getAlchemySecondsWithTea; tea trials now call calculateItemSeconds directly via createTeaTrialCalculator.)

code = replaceExact(
    code,
    `            const baseSuccess = getAlchemyTransmuteSuccessChance(sourceHrid, summary);
            return {
                sourceHrid, reusable, rewards, rewardSeconds,
                crafted: buildCombatMaterialTransmuteTimePlan(sourceHrid, craftedRoutes.get(sourceHrid), members),
                routes: catalysts.flatMap(({ catalystHrid, catalystSeconds }) => {
                    const success = clamp01(baseSuccess + getAlchemyTransmuteCatalystSuccessBonus(catalystHrid));`,
    `            return {
                sourceHrid, reusable, rewards, rewardSeconds,
                crafted: buildCombatMaterialTransmuteTimePlan(sourceHrid, craftedRoutes.get(sourceHrid), members),
                routes: catalysts.flatMap(({ catalystHrid, catalystSeconds }) => {
                    const success = getAlchemyTransmuteSuccessChance(sourceHrid, summary, catalystHrid);`,
    "callsite-combat-pool"
);

code = replaceExact(
    code,
    `        const successChance = clamp01(getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary) * (catalystItemHrid ? 1.25 : 1));`,
    `        const successChance = getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary, catalystItemHrid);`,
    "callsite-fixed-decompose"
);

code = replaceExact(
    code,
    `        const actionSummary = getActionSummary(transmuteAction);
        const successChance = clamp01(getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary) + getAlchemyTransmuteCatalystSuccessBonus(rule.catalystItemHrid || ""));`,
    `        const actionSummary = getActionSummary(transmuteAction);
        const successChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, rule.catalystItemHrid || "");`,
    "callsite-fixed-transmute"
);

code = replaceExact(
    code,
    `        const actionSummary = getActionSummary(transmuteAction);
        const baseSuccessChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary);
        const catalystSuccessBonus = getAlchemyTransmuteCatalystSuccessBonus(
            rule.catalystItemHrid || "",
            rule.catalystSuccessBonus || 0
        );
        const successChance = clamp01(baseSuccessChance + catalystSuccessBonus);`,
    `        const actionSummary = getActionSummary(transmuteAction);
        const baseSuccessChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary);
        const catalystSuccessBonus = getAlchemyTransmuteCatalystSuccessBonus(
            rule.catalystItemHrid || "",
            rule.catalystSuccessBonus || 0
        );
        const successChance = getAlchemyTransmuteSuccessChance(
            sourceItemHrid,
            actionSummary,
            rule.catalystItemHrid || "",
            rule.catalystSuccessBonus || 0
        );`,
    "callsite-attached-rare"
);

code = replaceExact(
    code,
    `        const successChance = liveProfile
            ? clamp01(getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary) + getAlchemyTransmuteCatalystSuccessBonus(catalystItemHrid))
            : parseUiPercent(successNode?.textContent || 0);`,
    `        const successChance = liveProfile
            ? getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, catalystItemHrid)
            : parseUiPercent(successNode?.textContent || 0);`,
    "callsite-alchemy-inference-live"
);

// 7. Wire getRareChainTimePlan into calculateItemSeconds & getStructuredSpecialBreakdown
code = replaceExact(
    code,
    `            const fixedTransmutePlan = getFixedTransmutePlan(itemHrid, stack);
            if (fixedTransmutePlan) {`,
    `            const rareChainPlan = getRareChainTimePlan(itemHrid, stack);
            if (rareChainPlan) {
                state.itemFailureReasonCache.delete(itemHrid);
                state.itemTimeCache.set(itemHrid, rareChainPlan.totalSeconds);
                return rareChainPlan.totalSeconds;
            }

            const fixedTransmutePlan = getFixedTransmutePlan(itemHrid, stack);
            if (fixedTransmutePlan) {`,
    "hook-calculateItemSeconds"
);

code = replaceExact(
    code,
    `        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) {
            state.itemFailureReasonCache.delete(itemHrid);
            state.itemTimeCache.set(itemHrid, 0);
            return 0;
        }`,
    `        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) {
            if (typeof isCombatEssenceEphPricingEnabled === "function" && isCombatEssenceEphPricingEnabled()) {
                const essencePlan = typeof getCombatZoneDropTimePlan === "function" ? getCombatZoneDropTimePlan(itemHrid) : null;
                if (essencePlan && Number.isFinite(essencePlan.secondsPerItem) && essencePlan.secondsPerItem > 0) {
                    state.itemFailureReasonCache.delete(itemHrid);
                    state.itemTimeCache.set(itemHrid, essencePlan.secondsPerItem);
                    return essencePlan.secondsPerItem;
                }
            }
            state.itemFailureReasonCache.delete(itemHrid);
            state.itemTimeCache.set(itemHrid, 0);
            return 0;
        }`,
    "hook-combat-essence-eph-calc"
);

code = replaceExact(
    code,
    `        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) {
            return "战斗精华耗时按 0 计算";
        }`,
    `        if (ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(itemHrid)) {
            if (typeof isCombatEssenceEphPricingEnabled === "function" && isCombatEssenceEphPricingEnabled()) {
                const essencePlan = typeof getCombatZoneDropTimePlan === "function" ? getCombatZoneDropTimePlan(itemHrid) : null;
                if (essencePlan && Number.isFinite(essencePlan.secondsPerItem) && essencePlan.secondsPerItem > 0) {
                    return \`战斗精华 · \${essencePlan.zoneName} \${essencePlan.partySize}P T\${essencePlan.tier}（\${formatNumber(essencePlan.dropsPerHour)}/时）\`;
                }
                return "战斗精华（对应星球未配 EPH，回退按 0 计算）";
            }
            return "战斗精华耗时按 0 计算";
        }`,
    "hook-combat-essence-eph-tooltip"
);

// 7b. Hook Combat Zone EPH drop-time into calculateItemSeconds, Tooltip breakdown, and Shift detail card
code = replaceExact(
    code,
    `            if (isTimeCalculatorSupportedItem(itemHrid)) {
                const reason = getMissingConfiguredTimeReason(itemHrid);
                state.itemFailureReasonCache.set(itemHrid, reason);
                return null;
            }`,
    `            if (getDungeonTimeCatalog().combatDrops.has(itemHrid)) {
                const combatZoneDropPlan = getCombatZoneDropTimePlan(itemHrid);
                if (combatZoneDropPlan) {
                    state.itemFailureReasonCache.delete(itemHrid);
                    state.itemTimeCache.set(itemHrid, combatZoneDropPlan.secondsPerItem);
                    return combatZoneDropPlan.secondsPerItem;
                }
                state.itemFailureReasonCache.set(
                    itemHrid,
                    isZh ? "请在「战斗配置」配置对应星球以计算钥匙碎片" : "Configure Combat for key fragment"
                );
                return null;
            }

            if (isTimeCalculatorSupportedItem(itemHrid)) {
                const reason = getMissingConfiguredTimeReason(itemHrid);
                state.itemFailureReasonCache.set(itemHrid, reason);
                return null;
            }`,
    "hook-key-fragment-combat-eph"
);

code = replaceExact(
    code,
    `                const transmutePlan = getCombatMaterialTransmuteTimePlan(itemHrid);
                if (transmutePlan) {`,
    `                const combatZoneDropPlan = getCombatZoneDropTimePlan(itemHrid);
                if (combatZoneDropPlan) {
                    state.itemFailureReasonCache.delete(itemHrid);
                    state.itemTimeCache.set(itemHrid, combatZoneDropPlan.secondsPerItem);
                    return combatZoneDropPlan.secondsPerItem;
                }
                const transmutePlan = getCombatMaterialTransmuteTimePlan(itemHrid);
                if (transmutePlan) {`,
    "hook-combat-drop-calc"
);

// 7c. Treat any remaining non-action unconfigured combat/special source as infinite time (null) instead of 0s
code = replaceExact(
    code,
    `                const transmutePlan = getCombatMaterialTransmuteTimePlan(itemHrid);
                if (transmutePlan) {
                    state.itemTimeCache.set(itemHrid, transmutePlan.unitSeconds);
                    return transmutePlan.unitSeconds;
                }
                state.itemFailureReasonCache.delete(itemHrid);
                state.itemTimeCache.set(itemHrid, 0);
                return 0;`,
    `                const transmutePlan = getCombatMaterialTransmuteTimePlan(itemHrid);
                if (transmutePlan && Number.isFinite(transmutePlan.unitSeconds) && transmutePlan.unitSeconds > 0) {
                    state.itemTimeCache.set(itemHrid, transmutePlan.unitSeconds);
                    return transmutePlan.unitSeconds;
                }
                const teaLeafFallbackPlan = getTeaLeafTransmuteFallbackPlan(itemHrid, stack);
                if (teaLeafFallbackPlan && Number.isFinite(teaLeafFallbackPlan.totalSeconds) && teaLeafFallbackPlan.totalSeconds > 0) {
                    state.itemFailureReasonCache.delete(itemHrid);
                    if (stack.size === 0 && !teaLeafFallbackPlan.hadCyclicSkip) {
                        state.itemTimeCache.set(itemHrid, teaLeafFallbackPlan.totalSeconds);
                    }
                    return teaLeafFallbackPlan.totalSeconds;
                }
                if (itemHrid === "/items/coin" || itemHrid === LABYRINTH_ESSENCE_HRID) {
                    state.itemFailureReasonCache.delete(itemHrid);
                    state.itemTimeCache.set(itemHrid, 0);
                    return 0;
                }
                const missingName = typeof getLocalizedItemName === "function"
                    ? getLocalizedItemName(itemHrid, state.itemDetailMap?.[itemHrid]?.name || itemHrid)
                    : itemHrid;
                state.itemFailureReasonCache.set(
                    itemHrid,
                    isZh
                        ? \`「\${missingName}」未配置战斗/特殊来源（按 ∞ 无限时间计）\`
                        : \`\${missingName}: unconfigured combat/special source (∞)\`
                );
                return null;`,
    "hook-unconfigured-combat-infinite"
);

code = replaceExact(
    code,
    `    function getEnhancingBaseItemSeconds(itemHrid) {
        if (MIRROR_REFINED_CAPE_ITEM_HRIDS.has(itemHrid)) {
            const refinedCapeSeconds = Number(getRefinedCapeTimeInfo()?.refinedCapeSeconds || 0);
            if (Number.isFinite(refinedCapeSeconds) && refinedCapeSeconds > 0) {
                return refinedCapeSeconds;
            }
        }
        return calculateItemSeconds(itemHrid);
    }`,
    `    function getEnhancingBaseItemSeconds(itemHrid) {
        if (MIRROR_REFINED_CAPE_ITEM_HRIDS.has(itemHrid)) {
            const refinedCapeSeconds = Number(getRefinedCapeTimeInfo()?.refinedCapeSeconds || 0);
            if (Number.isFinite(refinedCapeSeconds) && refinedCapeSeconds > 0) {
                return refinedCapeSeconds;
            }
        }
        if (LIFESKILL_CAPE_ITEM_HRIDS.has(itemHrid)) {
            return 0;
        }
        return calculateItemSeconds(itemHrid);
    }`,
    "hook-enhancing-lifeskill-cape-zero"
);

code = replaceExact(
    code,
    `            (!findActionForItem(itemHrid) && getCombatMaterialTransmuteTimePlan(itemHrid)) || null;`,
    `            (!findActionForItem(itemHrid) && (getCombatZoneDropTimePlan(itemHrid) || getCombatMaterialTransmuteTimePlan(itemHrid))) || null;`,
    "hook-combat-drop-breakdown"
);

code = replaceExact(
    code,
    `        "combat_material_transmute",`,
    `        "combat_material_transmute",
        "combat_zone_drop",`,
    "hook-combat-drop-kind"
);

code = replaceExact(
    code,
    `        if (breakdown.kind === "combat_material_transmute") {`,
    `        if (breakdown.kind === "combat_zone_drop") {
            appendIctimeMetricGrid(panel, breakdown);
            const rows = [{
                itemHrid: breakdown.itemHrid,
                name: \`\${breakdown.zoneName} T\${breakdown.tier}\`,
                sub: [
                    \`\${breakdown.eph} EPH\`,
                    \`\${breakdown.partySize || 1}P\`,
                    breakdown.loadoutName || "",
                    \`\${isZh ? "期望" : "Avg"} \${fmtRcNum(breakdown.dropsPerHour, 2)}/\${isZh ? "时" : "hr"}\`,
                ].filter(Boolean).join(" · "),
                value: formatAutoDuration(breakdown.combatSecondsPerItem || breakdown.unitSeconds),
            }];
            if (breakdown.consumableSecondsPerItem > 0) {
                const consNames = (breakdown.consumables || [])
                    .map((c) => \`\${getSafePanelItemName(c.itemHrid)} \${c.perHour}/h\`)
                    .join("、");
                rows.push({
                    itemHrid: breakdown.consumables?.[0]?.itemHrid || "",
                    name: isZh ? "战斗消耗品（食物/饮料）" : "Combat Consumables",
                    sub: consNames || \`+\${formatAutoDuration(breakdown.consumableSecondsPerHour)}/h\`,
                    value: formatAutoDuration(breakdown.consumableSecondsPerItem),
                });
            }
            appendIctimeRowsSection(panel, isZh ? "战斗地图 EPH 掉落" : "Combat Zone EPH Drop", rows, "#3fb950");
            return true;
        }
        if (breakdown.kind === "combat_material_transmute") {`,
    "hook-combat-drop-render"
);

code = replaceExact(
    code,
    `    function getStructuredSpecialBreakdown(itemHrid, includeTeaBenefits = false) {
        const attachedRarePlan = getFixedAttachedRareTooltipPlan(itemHrid);
        const transmutePlan = attachedRarePlan ? null : getFixedTransmutePlan(itemHrid);
        const plan = attachedRarePlan || transmutePlan || getFixedDecomposePlan(itemHrid) || getEssenceDecomposePlan(itemHrid);`,
    `    function getStructuredSpecialBreakdown(itemHrid, includeTeaBenefits = false) {
        const attachedRarePlan = getFixedAttachedRareTooltipPlan(itemHrid);
        const rareChainPlan = attachedRarePlan ? null : getRareChainTimePlan(itemHrid);
        const transmutePlan = (attachedRarePlan || rareChainPlan) ? null : getFixedTransmutePlan(itemHrid);
        const teaLeafFallbackPlan = (attachedRarePlan || rareChainPlan || transmutePlan) ? null : getTeaLeafTransmuteFallbackPlan(itemHrid);
        const plan = attachedRarePlan || rareChainPlan || transmutePlan || teaLeafFallbackPlan || getFixedDecomposePlan(itemHrid) || getEssenceDecomposePlan(itemHrid);`,
    "hook-tooltip-breakdown"
);

code = replaceExact(
    code,
    `            baseOutputCount: Number(transmutePlan?.averageTargetCount ?? (plan.outputCount || plan.targetOutputCount || effectiveOutputCount)),`,
    `            baseOutputCount: Number((transmutePlan || teaLeafFallbackPlan)?.averageTargetCount ?? (plan.outputCount || plan.targetOutputCount || effectiveOutputCount)),`,
    "hook-tooltip-breakdown-base-output"
);

code = replaceExact(
    code,
    `        const fixedTransmutePlan = getFixedTransmutePlan(itemHrid);
        if (fixedTransmutePlan) {
            const parts = [`,
    `        const fixedTransmutePlan = getFixedTransmutePlan(itemHrid) || getTeaLeafTransmuteFallbackPlan(itemHrid);
        if (fixedTransmutePlan) {
            const parts = [`,
    "hook-tea-leaf-detail-text"
);

// 7c. Dual-route Philosopher's Stone (Route 1: Labyrinth Gatherer Cape (R); Route 2: Transmutation fallback)
code = replaceExact(
    code,
    `        const transmuteAction = state.actionDetailMap?.[rule.actionHrid || "/actions/alchemy/transmute"];
        const sourceItemHrid = rule.sourceItemHrid;
        const sourceItemDetail = state.itemDetailMap?.[sourceItemHrid];
        const transmuteDrop = (sourceItemDetail?.alchemyDetail?.transmuteDropTable || []).find((drop) => drop?.itemHrid === itemHrid);
        if (!transmuteAction || !sourceItemDetail || !transmuteDrop) {
            const failureReason = !transmuteDrop
                ? "转化产出无效，已截断"
                : getDependencyFailureReason(sourceItemHrid);
            state.itemFailureReasonCache.set(itemHrid, failureReason);
            state.fixedTransmutePlanCache.set(itemHrid, null);
            return null;
        }

        const actionSummary = getActionSummary(transmuteAction);
        const successChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, rule.catalystItemHrid || "");
        const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
        const efficiencyMultiplier = Math.max(1 + efficiencyFraction, 1);
        const averageTargetCount = ((Number(transmuteDrop.minCount || 0) + Number(transmuteDrop.maxCount || 0)) / 2) * Number(transmuteDrop.dropRate || 0);
        const expectedOutputCount = successChance * averageTargetCount * efficiencyMultiplier;
        if (!Number.isFinite(expectedOutputCount) || expectedOutputCount <= 0) {
            const failureReason = "转化期望无效，已截断";
            state.itemFailureReasonCache.set(itemHrid, failureReason);
            state.fixedTransmutePlanCache.set(itemHrid, null);
            return null;
        }

        const sourceStack = new Set(stack);
        sourceStack.add(itemHrid);
        const sourceItemSeconds = calculateItemSeconds(sourceItemHrid, sourceStack);
        if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds < 0) {
            const reason = getDependencyFailureReason(sourceItemHrid);
            state.itemFailureReasonCache.set(itemHrid, reason);
            if (!isRecursiveDependencyFailureReason(reason)) {
                state.fixedTransmutePlanCache.set(itemHrid, null);
            }
            return null;
        }`,
    `        const tryPhiloTransmuteFallback = () => {
            if (itemHrid !== "/items/philosophers_stone") return null;
            const fallbackPlan = getPhilosophersStoneTransmuteFallbackPlan(stack);
            if (!fallbackPlan) return null;
            state.itemFailureReasonCache.delete(itemHrid);
            state.fixedTransmutePlanCache.set(itemHrid, fallbackPlan);
            state.itemTooltipDataCache.delete(itemHrid);
            return fallbackPlan;
        };

        if (itemHrid === "/items/philosophers_stone" && !getMirrorTimeSettings().useLabyrinthPhiloRoute) {
            const fallbackPlan = tryPhiloTransmuteFallback();
            if (fallbackPlan) return fallbackPlan;
            const failureReason = "贤者之石转化来源不可用";
            state.itemFailureReasonCache.set(itemHrid, failureReason);
            state.fixedTransmutePlanCache.set(itemHrid, null);
            return null;
        }

        const transmuteAction = state.actionDetailMap?.[rule.actionHrid || "/actions/alchemy/transmute"];
        const sourceItemHrid = rule.sourceItemHrid;
        const sourceItemDetail = state.itemDetailMap?.[sourceItemHrid];
        const transmuteDrop = (sourceItemDetail?.alchemyDetail?.transmuteDropTable || []).find((drop) => drop?.itemHrid === itemHrid);
        if (!transmuteAction || !sourceItemDetail || !transmuteDrop) {
            const fallbackPlan = tryPhiloTransmuteFallback();
            if (fallbackPlan) return fallbackPlan;
            const failureReason = !transmuteDrop
                ? "转化产出无效，已截断"
                : getDependencyFailureReason(sourceItemHrid);
            state.itemFailureReasonCache.set(itemHrid, failureReason);
            state.fixedTransmutePlanCache.set(itemHrid, null);
            return null;
        }

        const actionSummary = getActionSummary(transmuteAction);
        const successChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, rule.catalystItemHrid || "");
        const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
        const efficiencyMultiplier = Math.max(1 + efficiencyFraction, 1);
        const averageTargetCount = ((Number(transmuteDrop.minCount || 0) + Number(transmuteDrop.maxCount || 0)) / 2) * Number(transmuteDrop.dropRate || 0);
        const expectedOutputCount = successChance * averageTargetCount * efficiencyMultiplier;
        if (!Number.isFinite(expectedOutputCount) || expectedOutputCount <= 0) {
            const fallbackPlan = tryPhiloTransmuteFallback();
            if (fallbackPlan) return fallbackPlan;
            const failureReason = "转化期望无效，已截断";
            state.itemFailureReasonCache.set(itemHrid, failureReason);
            state.fixedTransmutePlanCache.set(itemHrid, null);
            return null;
        }

        const sourceStack = new Set(stack);
        sourceStack.add(itemHrid);
        const sourceItemSeconds = calculateItemSeconds(sourceItemHrid, sourceStack);
        if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds < 0) {
            const fallbackPlan = tryPhiloTransmuteFallback();
            if (fallbackPlan) return fallbackPlan;
            const reason = getDependencyFailureReason(sourceItemHrid);
            state.itemFailureReasonCache.set(itemHrid, reason);
            if (!isRecursiveDependencyFailureReason(reason)) {
                state.fixedTransmutePlanCache.set(itemHrid, null);
            }
            return null;
        }`,
    "hook-philo-dual-route"
);

code = replaceExact(
    code,
    `    const MIRROR_TIME_DEFAULT_SETTINGS = { labyrinthHours: 5, labyrinthFloor: 12 };`,
    `    const MIRROR_TIME_DEFAULT_SETTINGS = { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: false };`,
    "mirror-default-settings-switch"
);

code = replaceExact(
    code,
    `    function setMirrorTimeSettings(nextSettings) {
        loadTimeCalculatorData();
        state.mirrorTimeSettings = {
            labyrinthHours: parseNonNegativeDecimal(nextSettings?.labyrinthHours),
            labyrinthFloor: Math.max(0, Math.floor(Number(nextSettings?.labyrinthFloor || 0))),
        };
        saveTimeCalculatorData();
        const hours = state.timeCalculatorContainer?.querySelector("[data-ictime-mirror-labyrinth-hours]");
        const floor = state.timeCalculatorContainer?.querySelector("[data-ictime-mirror-labyrinth-floor]");
        if (hours) hours.value = String(state.mirrorTimeSettings.labyrinthHours);
        if (floor) floor.value = String(state.mirrorTimeSettings.labyrinthFloor);
        queueTimeCalculatorSummaryRefresh();
        refreshOpenTooltips();
    }`,
    `    function setMirrorTimeSettings(nextSettings) {
        loadTimeCalculatorData();
        state.mirrorTimeSettings = {
            labyrinthHours: parseNonNegativeDecimal(nextSettings?.labyrinthHours),
            labyrinthFloor: Math.max(0, Math.floor(Number(nextSettings?.labyrinthFloor || 0))),
            useLabyrinthPhiloRoute: Boolean(nextSettings?.useLabyrinthPhiloRoute),
        };
        saveTimeCalculatorData();
        const hours = state.timeCalculatorContainer?.querySelector("[data-ictime-mirror-labyrinth-hours]");
        const floor = state.timeCalculatorContainer?.querySelector("[data-ictime-mirror-labyrinth-floor]");
        if (hours) hours.value = String(state.mirrorTimeSettings.labyrinthHours);
        if (floor) floor.value = String(state.mirrorTimeSettings.labyrinthFloor);
        if (rareChainUiState.activeSubTab === "settings" && state.timeCalculatorContainer?.isConnected) {
            renderTimeCalculatorPanel();
        } else {
            queueTimeCalculatorSummaryRefresh();
        }
        refreshOpenTooltips();
    }`,
    "mirror-set-settings-switch"
);

code = replaceExact(
    code,
    `    function saveTimeCalculatorData(shouldClearDerivedCaches = true) {
        if (isTestServer) return;`,
    `    function saveTimeCalculatorData(shouldClearDerivedCaches = true) {
        if (isTestServer) {
            state.configuredTimeCalculatorEntryMap = null;
            if (shouldClearDerivedCaches) {
                clearCaches();
            }
            return;
        }`,
    "hook-test-server-save-cache"
);

code = replaceExact(
    code,
    `    function queueTimeCalculatorRefresh() {
        if (isTestServer || state.isShutDown) {
            return;
        }`,
    `    function queueTimeCalculatorRefresh() {
        if (state.isShutDown) {
            return;
        }`,
    "hook-test-server-allow-tab"
);

code = replaceExact(
    code,
    `            const labyrinthHours = parseNonNegativeDecimal(parsedMirrorSettings.labyrinthHours ?? legacyHours);
            const labyrinthFloor = Math.floor(parseNonNegativeDecimal(parsedMirrorSettings.labyrinthFloor ?? MIRROR_TIME_DEFAULT_SETTINGS.labyrinthFloor));
            // Earlier versions wrote 0 hours / floor 6 even when no Labyrinth time had been entered.
            if (parsed.mirrorTimeSettingsVersion || labyrinthHours !== 0 || labyrinthFloor !== 6) {
                state.mirrorTimeSettings = { labyrinthHours, labyrinthFloor };
            }`,
    `            const labyrinthHours = parseNonNegativeDecimal(parsedMirrorSettings.labyrinthHours ?? legacyHours);
            const labyrinthFloor = Math.floor(parseNonNegativeDecimal(parsedMirrorSettings.labyrinthFloor ?? MIRROR_TIME_DEFAULT_SETTINGS.labyrinthFloor));
            const useLabyrinthPhiloRoute = parsedMirrorSettings.useLabyrinthPhiloRoute === true;
            // Earlier versions wrote 0 hours / floor 6 even when no Labyrinth time had been entered.
            if (parsed.mirrorTimeSettingsVersion || labyrinthHours !== 0 || labyrinthFloor !== 6) {
                state.mirrorTimeSettings = { labyrinthHours, labyrinthFloor, useLabyrinthPhiloRoute };
            }`,
    "mirror-load-settings-switch"
);

code = replaceExact(
    code,
    `        const plan = {
            itemHrid: sourceItemHrid,
            itemName: getLocalizedItemName(sourceItemHrid, sourceItemDetail?.name || sourceItemHrid),
            successChance,
            sourceItemSeconds,
            sourceSeconds,
            teaSecondsTotal,
            teas,
            catalystItemHrid: rule.catalystItemHrid || "",`,
    `        let labyrinthRunsPerStone = null;
        let netCapesPerStone = null;
        if (itemHrid === "/items/philosophers_stone") {
            const selfDrop = (sourceItemDetail?.alchemyDetail?.transmuteDropTable || []).find((d) => d?.itemHrid === sourceItemHrid);
            const selfReturnPerAction = selfDrop
                ? successChance * Number(selfDrop.dropRate || 0) * ((Number(selfDrop.minCount || 0) + Number(selfDrop.maxCount || 0)) / 2) * efficiencyMultiplier
                : 0;
            netCapesPerStone = expectedOutputCount > 0 ? Math.max(0, (efficiencyMultiplier - selfReturnPerAction) / expectedOutputCount) : 0;
            const capeAction = state.actionDetailMap?.["/actions/tailoring/gatherer_cape_refined"] || findActionForItem(sourceItemHrid);
            const capeSummary = capeAction ? getActionSummary(capeAction) : null;
            const capeShardInput = (capeAction?.inputItems || []).find((inp) => inp?.itemHrid === "/items/labyrinth_refinement_shard");
            const lessRes = Number(capeSummary?.teaBuffs?.lessResourceFraction || 0);
            const displayOut = capeAction && capeSummary ? Math.max(1, getDisplayOutputCountPerAction(capeAction, sourceItemHrid, capeSummary)) : 1;
            const shardsPerCape = Number(capeShardInput?.count || 100) * Math.max(0, 1 - lessRes) / displayOut;
            const labInfo = typeof getLabyrinthRefinementTimeInfo === "function" ? getLabyrinthRefinementTimeInfo() : null;
            if (labInfo?.refinementShardCount > 0 && netCapesPerStone > 0) {
                labyrinthRunsPerStone = (netCapesPerStone * shardsPerCape) / labInfo.refinementShardCount;
            }
        }
        const plan = {
            routeKind: itemHrid === "/items/philosophers_stone" ? "labyrinth" : "fixed",
            itemHrid: sourceItemHrid,
            sourceItemHrid,
            itemName: getLocalizedItemName(sourceItemHrid, sourceItemDetail?.name || sourceItemHrid),
            labyrinthRunsPerStone,
            netCapesPerStone,
            successChance,
            sourceItemSeconds,
            sourceSeconds,
            teaSecondsTotal,
            teas,
            catalystItemHrid: rule.catalystItemHrid || "",`,
    "hook-philo-route-tag"
);

code = replaceExact(
    code,
    `        const fixedTransmutePlan = getFixedTransmutePlan(itemHrid);
        if (fixedTransmutePlan) {
            return \`\${\`转化: \${fixedTransmutePlan.itemName}\`} | \${getLoadoutDisplayText(fixedTransmutePlan.action)}\`;
        }`,
    `        const fixedTransmutePlan = getFixedTransmutePlan(itemHrid) || getTeaLeafTransmuteFallbackPlan(itemHrid);
        if (fixedTransmutePlan) {
            if (fixedTransmutePlan.routeKind === "transmute_fallback") {
                const catName = fixedTransmutePlan.catalystItemHrid
                    ? getLocalizedItemName(fixedTransmutePlan.catalystItemHrid, state.itemDetailMap?.[fixedTransmutePlan.catalystItemHrid]?.name || fixedTransmutePlan.catalystItemHrid)
                    : "";
                const catText = catName ? \` | 催化剂: \${catName}\` : "";
                return \`转化(转化来源): \${fixedTransmutePlan.itemName}\${catText} | \${getLoadoutDisplayText(fixedTransmutePlan.action)}\`;
            }
            if (fixedTransmutePlan.routeKind === "labyrinth") {
                return \`转化(迷宫路线): \${fixedTransmutePlan.itemName} | \${getLoadoutDisplayText(fixedTransmutePlan.action)}\`;
            }
            return \`转化: \${fixedTransmutePlan.itemName} | \${getLoadoutDisplayText(fixedTransmutePlan.action)}\`;
        }`,
    "hook-philo-loadout-detail"
);

code = replaceExact(
    code,
    `    function getMirrorTimeInfo() {
        if (!state.calculationScopeDepth) {
            return runCalculationRequest("mirror-info", getMirrorTimeInfo);
        }
        const capeInfo = getRefinedCapeTimeInfo();
        if (!capeInfo) return null;
        return {
            ...capeInfo,
            philosophersStoneSeconds: calculateItemSeconds("/items/philosophers_stone"),
            crushedStoneSeconds: calculateItemSeconds("/items/crushed_philosophers_stone"),
            mirrorSeconds: calculateItemSeconds(MIRROR_OF_PROTECTION_HRID),
        };
    }`,
    `    function getMirrorTimeInfo() {
        if (!state.calculationScopeDepth) {
            return runCalculationRequest("mirror-info", getMirrorTimeInfo);
        }
        const useLabPhilo = Boolean(getMirrorTimeSettings().useLabyrinthPhiloRoute);
        const capeInfo = getRefinedCapeTimeInfo();
        const philosophersStoneSeconds = calculateItemSeconds("/items/philosophers_stone");
        if (!capeInfo && !(Number.isFinite(philosophersStoneSeconds) && philosophersStoneSeconds > 0)) return null;
        return {
            ...(capeInfo || {}),
            routeKind: (useLabPhilo && capeInfo) ? "labyrinth" : "transmute_fallback",
            philosophersStoneSeconds,
            crushedStoneSeconds: calculateItemSeconds("/items/crushed_philosophers_stone"),
            mirrorSeconds: calculateItemSeconds(MIRROR_OF_PROTECTION_HRID),
        };
    }`,
    "hook-mirror-time-info"
);

code = replaceExact(
    code,
    `        labyrinthInputs.append(hoursField.label, floorField.label);
        mirrorSection.appendChild(labyrinthInputs);`,
    `        labyrinthInputs.append(hoursField.label, floorField.label);
        mirrorSection.appendChild(labyrinthInputs);
        const philoRouteHint = document.createElement("div");
        philoRouteHint.style.cssText = "margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(88,166,255,0.08);border:1px solid rgba(88,166,255,0.22);font-size:0.74rem;line-height:1.45;color:#cbd5e1;";
        const activePhiloPlan = getFixedTransmutePlan("/items/philosophers_stone");
        if (activePhiloPlan?.routeKind === "labyrinth") {
            const runsTxt = Number.isFinite(activePhiloPlan.labyrinthRunsPerStone) && activePhiloPlan.labyrinthRunsPerStone > 0
                ? (isZh ? \` · 需 <b>\${fmtRcNum(activePhiloPlan.labyrinthRunsPerStone, 2)} 趟</b>迷宫\` : \` · <b>\${fmtRcNum(activePhiloPlan.labyrinthRunsPerStone, 2)}</b> runs\`)
                : "";
            philoRouteHint.innerHTML = isZh
                ? \`<b style="color:#58a6ff">🔮 贤者之石来路（路线 1 · 迷宫）</b>：\${activePhiloPlan.itemName} 转化 · 约 <b>\${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/个\${runsTxt}（关闭开关或层数 &lt; 7 / 耗时设 0 将切到转化来源）\`
                : \`<b style="color:#58a6ff">🔮 Philosopher's Stone (Route 1 · Labyrinth)</b>: \${activePhiloPlan.itemName} · <b>\${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/ea\${runsTxt}\`;
        } else if (activePhiloPlan?.routeKind === "transmute_fallback") {
            const catLabel = activePhiloPlan.catalystItemHrid ? \` + \${getSafePanelItemName(activePhiloPlan.catalystItemHrid)}\` : "";
            philoRouteHint.innerHTML = isZh
                ? \`<b style="color:#f5b74a">🔮 贤者之石来路（路线 2 · 转化来源）</b>：\${activePhiloPlan.itemName}\${catLabel} 转化 · 约 <b>\${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/个\`
                : \`<b style="color:#f5b74a">🔮 Philosopher's Stone (Route 2 · Transmute Source)</b>: \${activePhiloPlan.itemName}\${catLabel} · <b>\${formatAutoDuration(activePhiloPlan.totalSeconds)}</b>/ea\`;
        } else {
            philoRouteHint.textContent = isZh
                ? "🔮 贤者之石当前暂无可用路径（请检查迷宫配置或生活/炼金数据）"
                : "🔮 Philosopher's Stone route currently unavailable";
        }
        mirrorSection.appendChild(philoRouteHint);`,
    "hook-philo-route-hint"
);

// 7d. Prevent temporary recursive-cycle failures from poisoning plan/relation caches with null
code = replaceExact(
    code,
    `            const successChance = getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary);
            const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
            const efficiencyMultiplier = 1 + efficiencyFraction;
            const expectedOutputCount = outputCount * successChance * efficiencyMultiplier;
            if (!expectedOutputCount) {
                failureReason = "分解期望无效，已截断";`,
    `            const successChance = getAlchemyDecomposeSuccessChance(sourceItemHrid, actionSummary);
            const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
            const efficiencyMultiplier = 1 + efficiencyFraction;
            const directExpectedOutputCount = outputCount * successChance * efficiencyMultiplier;
            const attachedFromSource = (typeof isAttachedEssenceYieldEnabled === "function" && isAttachedEssenceYieldEnabled() && typeof getAttachedEssenceYieldPerItem === "function")
                ? bulkMultiplier * efficiencyMultiplier * getAttachedEssenceYieldPerItem(sourceItemHrid, itemHrid)
                : 0;
            const attachedFromDecompose = (typeof isAttachedEssenceYieldEnabled === "function" && isAttachedEssenceYieldEnabled() && typeof getDirectEssenceOutputCountPerAction === "function")
                ? getDirectEssenceOutputCountPerAction(decomposeAction, itemHrid, actionSummary)
                : 0;
            const expectedOutputCount = directExpectedOutputCount + attachedFromSource + attachedFromDecompose;
            if (!expectedOutputCount) {
                failureReason = "分解期望无效，已截断";`,
    "hook-essence-attached-yield"
);
code = replaceExact(
    code,
    `        if (best) {
            state.itemFailureReasonCache.delete(itemHrid);
        } else if (rule.type === "fixed_source") {
            const configuredSourceItemHrid = getConfiguredEssenceDecomposeSourceItemHrid(itemHrid);
            state.itemFailureReasonCache.set(itemHrid, failureReason || getDependencyFailureReason(configuredSourceItemHrid));
        } else if (failureReason) {
            state.itemFailureReasonCache.set(itemHrid, failureReason);
        }
        state.essencePlanCache.set(itemHrid, best);`,
    `        if (best) {
            state.itemFailureReasonCache.delete(itemHrid);
            state.essencePlanCache.set(itemHrid, best);
        } else {
            const resolvedReason = rule.type === "fixed_source"
                ? (failureReason || getDependencyFailureReason(getConfiguredEssenceDecomposeSourceItemHrid(itemHrid)))
                : failureReason;
            if (resolvedReason) {
                state.itemFailureReasonCache.set(itemHrid, resolvedReason);
            }
            if (!isRecursiveDependencyFailureReason(resolvedReason)) {
                state.essencePlanCache.set(itemHrid, null);
            }
        }`,
    "hook-essence-no-recursive-poison"
);

code = replaceExact(
    code,
    `        if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds < 0) {
            state.itemFailureReasonCache.set(itemHrid, getDependencyFailureReason(sourceItemHrid));
            state.fixedDecomposePlanCache.set(itemHrid, null);
            return null;
        }`,
    `        if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds < 0) {
            const reason = getDependencyFailureReason(sourceItemHrid);
            state.itemFailureReasonCache.set(itemHrid, reason);
            if (!isRecursiveDependencyFailureReason(reason)) {
                state.fixedDecomposePlanCache.set(itemHrid, null);
            }
            return null;
        }`,
    "hook-fixed-decompose-no-recursive-poison"
);

code = replaceExact(
    code,
    `        loadTimeCalculatorData();
        const sourceItemCandidates = itemHrid === "/items/thread_of_expertise" && state.radiantFabricThreadSource
            ? ["/items/radiant_robe_top"]
            : [rule.sourceItemHrid, ...(rule.fallbackSourceItemHrids || [])];
        const plan = buildAttachedRareTooltipPlan(itemHrid, rule, sourceItemCandidates, stack);
        if (plan) {
            state.itemFailureReasonCache.delete(itemHrid);
            state.itemTooltipDataCache.delete(itemHrid);
        }
        state.fixedAttachedRareTooltipPlanCache.set(itemHrid, plan);
        return plan;`,
    `        loadTimeCalculatorData();
        const peerSet = new Set(SKILLING_RARE_GROUP_HRIDS);
        let candidateSources = (ensureTransmuteGraphIndex().transmuteRev.get(itemHrid) || [])
            .map((e) => e?.sourceHrid)
            .filter((h) => h && h !== itemHrid && !peerSet.has(h));
        if (candidateSources.length === 0) {
            candidateSources = [rule.sourceItemHrid, ...(rule.fallbackSourceItemHrids || [])].filter(Boolean);
        }
        const catalystCandidates = ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"];
        let bestPlan = null;
        let lastFailureReason = "";
        for (const srcHrid of candidateSources) {
            for (const catHrid of catalystCandidates) {
                const candidateRule = {
                    ...rule,
                    sourceItemHrid: srcHrid,
                    fallbackSourceItemHrids: [],
                    catalystItemHrid: catHrid,
                    catalystSuccessBonus: getAlchemyTransmuteCatalystSuccessBonus(catHrid),
                };
                const candidatePlan = buildAttachedRareTooltipPlan(itemHrid, candidateRule, [srcHrid], stack);
                if (!candidatePlan) {
                    const failReason = state.itemFailureReasonCache.get(itemHrid) || "";
                    if (failReason && (!lastFailureReason || (isRecursiveDependencyFailureReason(lastFailureReason) && !isRecursiveDependencyFailureReason(failReason)))) {
                        lastFailureReason = failReason;
                    }
                    if (!catHrid) break;
                    continue;
                }
                if (Number.isFinite(candidatePlan.totalSeconds) && candidatePlan.totalSeconds > 0) {
                    if (!bestPlan || candidatePlan.totalSeconds < bestPlan.totalSeconds) {
                        bestPlan = candidatePlan;
                    }
                }
            }
        }
        if (bestPlan) {
            state.itemFailureReasonCache.delete(itemHrid);
            state.itemTooltipDataCache.delete(itemHrid);
            state.fixedAttachedRareTooltipPlanCache.set(itemHrid, bestPlan);
            return bestPlan;
        }
        if (lastFailureReason) {
            state.itemFailureReasonCache.set(itemHrid, lastFailureReason);
        }
        if (!isRecursiveDependencyFailureReason(state.itemFailureReasonCache.get(itemHrid))) {
            state.fixedAttachedRareTooltipPlanCache.set(itemHrid, null);
        }
        return null;`,
    "hook-attached-rare-optimal-plan"
);

code = replaceExact(
    code,
    `        const inputAttachedTargetExpectedCount =
            efficiencyMultiplier * Math.max(0, Number(getAttachedRareYieldPerItem(sourceItemHrid, itemHrid) || 0));`,
    `        const includeAttachedRare = typeof isAttachedRareYieldEnabled === "function" ? isAttachedRareYieldEnabled() : true;
        const inputAttachedTargetExpectedCount = includeAttachedRare
            ? efficiencyMultiplier * Math.max(0, Number(getAttachedRareYieldPerItem(sourceItemHrid, itemHrid) || 0))
            : 0;`,
    "hook-attached-rare-toggle-input"
);

code = replaceExact(
    code,
    `            const attachedRare = Math.max(0, Number(getAttachedRareYieldPerItem(drop.itemHrid, itemHrid) || 0));`,
    `            const attachedRare = includeAttachedRare
                ? Math.max(0, Number(getAttachedRareYieldPerItem(drop.itemHrid, itemHrid) || 0))
                : 0;`,
    "hook-attached-rare-toggle-output"
);

code = replaceExact(
    code,
    `        getFixedAttachedRareTooltipPlan,
        getAttachedRareYieldPerItem,`,
    `        getFixedAttachedRareTooltipPlan,
        getAttachedRareYieldPerItem,
        isAttachedRareYieldEnabled,
        setAttachedRareYieldEnabled,
        solveTransmuteMarkovChain,
        resolveRareChainTopology,
        getConfiguredCombatZoneHourlySnapshots,
        buildSunstoneCombatZoneFarmRows,
        solveEnhancingMarkov,
        computeEnhancingAttemptParams,
        computeEnhancingComparisonTable,
        computeEnhancingTargetLadder,
        getEnhanceableEquipmentList,
        exportIctimePlusDataToJson,
        importIctimePlusDataFromJson,
        isCombatEssenceEphPricingEnabled,
        setCombatEssenceEphPricingEnabled,
        buildEssenceSourceRows,
        isRareDropSourceItem,
        isAttachedEssenceYieldEnabled,
        setAttachedEssenceYieldEnabled,
        getAttachedEssenceYieldPerItem,`,
    "hook-debug-exports-attached-rare"
);

code = replaceExact(
    code,
    `        if (!dependsOnTarget(itemHrid)) {
            const directSeconds = calculateItemSeconds(itemHrid, stack);
            if (directSeconds == null || !Number.isFinite(directSeconds) || directSeconds < 0) {
                relations.set(itemHrid, null);
                return null;
            }
            const directRelation = {
                baseSeconds: directSeconds,
                targetSecondsCoefficient: 0,
            };
            relations.set(itemHrid, directRelation);
            return directRelation;
        }
        if (stack.has(itemHrid)) {
            relations.set(itemHrid, null);
            return null;
        }`,
    `        if (!dependsOnTarget(itemHrid)) {
            const directSeconds = calculateItemSeconds(itemHrid, stack);
            if (directSeconds == null || !Number.isFinite(directSeconds) || directSeconds < 0) {
                if (!isRecursiveDependencyFailureReason(state.itemFailureReasonCache.get(itemHrid))) {
                    relations.set(itemHrid, null);
                }
                return null;
            }
            const directRelation = {
                baseSeconds: directSeconds,
                targetSecondsCoefficient: 0,
            };
            relations.set(itemHrid, directRelation);
            return directRelation;
        }
        if (stack.has(itemHrid)) {
            return null;
        }`,
    "hook-linear-relation-no-recursive-poison"
);

// 8. Wire unified top bar & all 4 sub-tabs inside renderTimeCalculatorPanel
code = replaceExact(
    code,
    `        const entryMap = new Map();
        for (const entry of state.timeCalculatorEntries || []) {
            if (entry?.itemHrid && !entryMap.has(entry.itemHrid)) {
                entryMap.set(entry.itemHrid, entry);
            }
        }`,
    `        const entryMap = new Map();
        const validChestHrids = getFlatDungeonChestHridSet();
        for (const entry of state.timeCalculatorEntries || []) {
            if (entry?.itemHrid && validChestHrids.has(entry.itemHrid) && !entryMap.has(entry.itemHrid)) {
                entryMap.set(entry.itemHrid, entry);
            }
        }`,
    "hook-ignore-legacy-key-fragments"
);

code = replaceExact(
    code,
    `    function setTimeCalculatorSettingsOpen(open) {
        const nextValue = Boolean(open);
        if (state.timeCalculatorSettingsOpen === nextValue) {
            return;
        }
        state.timeCalculatorSettingsOpen = nextValue;
        const container = state.timeCalculatorContainer;
        const panel = container?.querySelector("[data-ictime-time-calc-settings-panel]");
        const button = container?.querySelector("[data-ictime-time-calc-settings-button]");
        if (panel) panel.style.display = nextValue ? "flex" : "none";
        if (button) {
            button.style.background = nextValue ? "#7682b6" : "#56628a";
            button.setAttribute("aria-expanded", String(nextValue));
        }
        if (!nextValue) flushPendingTimeCalculatorRefresh();
    }`,
    `    function setTimeCalculatorSettingsOpen(open) {
        state.timeCalculatorSettingsOpen = false;
        if (open) {
            rareChainUiState.activeSubTab = "settings";
        } else if (rareChainUiState.activeSubTab === "settings") {
            rareChainUiState.activeSubTab = "timecalc";
        }
        rerenderTimeCalculatorPanel();
    }`,
    "hook-settings-tab-redirect"
);

code = replaceExact(
    code,
    `        loadTimeCalculatorData();
        state.timeCalculatorRefreshPending = false;
        container.innerHTML = "";`,
    `        loadTimeCalculatorData();
        state.timeCalculatorRefreshPending = false;
        container.innerHTML = "";

        // [ICTime-Mod] Unified Top Bar: Dungeon -> Combat -> Alchemy -> Essences -> Enhancing -> Settings
        container.classList.add("ict-root-container");
        renderTimeCalcTopBar(container);
        const tabHost = document.createElement("div");
        container.appendChild(tabHost);

        if (rareChainUiState.activeSubTab === "combateph") {
            renderCombatEphSubPanel(tabHost);
            return;
        }
        if (rareChainUiState.activeSubTab === "rarechain") {
            renderRareChainSubPanel(tabHost);
            return;
        }
        if (rareChainUiState.activeSubTab === "essences") {
            renderEssenceSourceSubPanel(tabHost);
            return;
        }
        if (rareChainUiState.activeSubTab === "enhancing") {
            renderEnhancingCalcSubPanel(tabHost);
            return;
        }
        if (rareChainUiState.activeSubTab === "settings") {
            renderTimeCalcSettingsSubPanel(tabHost);
            return;
        }
        renderTimeCalcDungeonSubPanel(tabHost);
        return;`,
    "hook-timecalc-subtab"
);

// 9. Consolidate the 4 document.body MutationObservers into unified domMutationHub
code = replaceExact(
    code,
    `    function observeBattleLootTime() {
        state.battleLootObserver?.disconnect();
        const observer = new MutationObserver((mutations) => {
            if (state.isShutDown) return;
            if (mutations.some((mutation) => {
                const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
                return !target?.closest(".ictime-battle-loot-time");
            })) queueBattleLootTimeRefresh();
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        state.battleLootObserver = observer;
        queueBattleLootTimeRefresh();
    }`,
    `    function observeBattleLootTime() {
        state.battleLootObserver?.disconnect();
        state.battleLootObserver = null;
        domMutationHub.register("battleLoot", queueBattleLootTimeRefresh);
        queueBattleLootTimeRefresh();
    }`,
    "hub-battle-loot"
);

code = replaceExact(
    code,
    `    function observeTaskTime() {
        state.taskTimeObserver?.disconnect();
        const observer = new MutationObserver((mutations) => {
            if (mutations.some((mutation) => {
                const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
                if (target?.closest(TASK_DECORATION_SELECTOR)) return false;
                if (target?.closest(TASK_LIST_SELECTOR)) {
                    return mutation.type === "characterData" ||
                        [...mutation.addedNodes, ...mutation.removedNodes].some(node =>
                            node.nodeType === Node.TEXT_NODE || node instanceof Element &&
                            !node.matches(TASK_DECORATION_SELECTOR));
                }
                return Array.from(mutation.addedNodes).some((node) =>
                    node instanceof Element && (node.matches(TASK_LIST_SELECTOR) || node.querySelector(TASK_LIST_SELECTOR)));
            })) queueTaskTimeRefresh();
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        state.taskTimeObserver = observer;
        queueTaskTimeRefresh();
    }`,
    `    function observeTaskTime() {
        state.taskTimeObserver?.disconnect();
        state.taskTimeObserver = null;
        domMutationHub.register("taskTime", queueTaskTimeRefresh);
        queueTaskTimeRefresh();
    }`,
    "hub-task-time"
);

code = replaceExact(
    code,
    `    function observeTooltips() {
        if (state.tooltipObserver) {
            state.tooltipObserver.disconnect();
        }
        const observer = new MutationObserver((mutations) => {
            if (state.isShutDown) {
                return;
            }
            for (const mutation of mutations) {
                for (const addedNode of mutation.addedNodes) {
                    if (!(addedNode instanceof HTMLElement)) {
                        continue;
                    }
                    if (addedNode.classList.contains("MuiTooltip-popper")) {
                        runUiGuarded("observeTooltips", () => decorateTooltip(addedNode));
                    }
                }
            }
            queueIctimeDetailVisibilityCheck();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        state.tooltipObserver = observer;
    }`,
    `    function observeTooltips() {
        state.tooltipObserver?.disconnect();
        state.tooltipObserver = null;
        domMutationHub.register("tooltips", (addedTooltips) => {
            for (let i = 0; i < addedTooltips.length; i += 1) {
                const node = addedTooltips[i];
                runUiGuarded("observeTooltips", () => decorateTooltip(node));
            }
            queueIctimeDetailVisibilityCheck();
        });
    }`,
    "hub-tooltips"
);

code = replaceExact(
    code,
    `    function observeCharacterTabs() {
        if (state.timeCalculatorUiObserver) {
            state.timeCalculatorUiObserver.disconnect();
        }
        const observer = new MutationObserver((mutations) => {
            if (state.isShutDown || state.timeCalculatorTabButton?.isConnected ||
                (isTestServer && !isMissingDerivedRuntimeState())) {
                return;
            }
            for (const mutation of mutations) {
                for (const addedNode of mutation.addedNodes) {
                    if (shouldObserveTimeCalculatorRootNode(addedNode)) {
                        // On test, hydrate when the game mounts even without a calculator tab.
                        if (isTestServer) hydrateFromReactState();
                        else queueTimeCalculatorRefresh();
                        return;
                    }
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        state.timeCalculatorUiObserver = observer;
    }`,
    `    function observeCharacterTabs() {
        state.timeCalculatorUiObserver?.disconnect();
        state.timeCalculatorUiObserver = null;
        domMutationHub.register("timeCalcUi", () => {
            if (isTestServer && isMissingDerivedRuntimeState()) {
                hydrateFromReactState();
            }
            queueTimeCalculatorRefresh();
        });
        if (!state.timeCalculatorResizeHandler && typeof window !== "undefined" && typeof window.addEventListener === "function") {
            let resizeTimer = null;
            state.timeCalculatorResizeHandler = () => {
                if (resizeTimer) clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    resizeTimer = null;
                    if (!state.isShutDown) {
                        queueTimeCalculatorRefresh();
                    }
                }, 120);
            };
            window.addEventListener("resize", state.timeCalculatorResizeHandler, { passive: true });
        }
        if (!state.timeCalculatorNavClickHandler && typeof document !== "undefined" && typeof document.addEventListener === "function") {
            state.timeCalculatorNavClickHandler = () => {
                if (state.isShutDown) return;
                if (state.timeCalculatorTabButton?.isConnected && isTimeCalculatorRootVisible(state.timeCalculatorTabButton)) {
                    return;
                }
                requestAnimationFrame(() => {
                    if (!state.isShutDown) {
                        queueTimeCalculatorRefresh();
                    }
                });
            };
            document.addEventListener("click", state.timeCalculatorNavClickHandler, { passive: true, capture: true });
        }
    }`,
    "hub-timecalc-ui"
);

// Responsive narrow/wide tab mounting (prefer visible right sidebar, fallback to visible MainPanel CharacterManagement)
code = replaceExact(
    code,
    `    function getTimeCalculatorPanelRoots() {
        // On phones the inventory page and the hidden desktop sidebar coexist.
        const roots = document.querySelectorAll('[class^="CharacterManagement_tabsComponentContainer"]');
        const visible = Array.from(roots).find((node) => node.getClientRects().length) || roots[0];
        const tabsContainer = visible?.querySelector('[class*="TabsComponent_tabsContainer"]');
        const tabPanelsContainer = visible?.querySelector('[class*="TabsComponent_tabPanelsContainer"]');
        return {
            tabsContainer,
            tabPanelsContainer,
        };
    }`,
    `    function isTimeCalculatorRootVisible(el) {
        if (!(el instanceof HTMLElement) || !el.isConnected) {
            return false;
        }
        try {
            const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
            if (style && (style.display === "none" || style.visibility === "hidden")) {
                return false;
            }
            if (typeof el.getBoundingClientRect === "function") {
                const rect = el.getBoundingClientRect();
                if (rect && rect.width > 0 && rect.height > 0) {
                    return true;
                }
            }
            if (typeof el.getClientRects === "function") {
                return el.getClientRects().length > 0;
            }
        } catch {
            // Fall through in non-layout environments
        }
        return false;
    }

    function extractTimeCalculatorRootsFromContainer(container) {
        if (!(container instanceof HTMLElement)) {
            return null;
        }
        const tabsContainer =
            container.querySelector(':scope > [class*="TabsComponent_tabsComponent"] > [class*="TabsComponent_tabsContainer"]') ||
            container.querySelector('[class*="TabsComponent_tabsContainer"]');
        const tabPanelsContainer =
            container.querySelector(':scope > [class*="TabsComponent_tabsComponent"] > [class*="TabsComponent_tabPanelsContainer"]') ||
            container.querySelector('[class*="TabsComponent_tabPanelsContainer"]');
        if (!tabsContainer || !tabPanelsContainer) {
            return null;
        }
        return {
            container,
            tabsContainer,
            tabPanelsContainer,
        };
    }

    function getTimeCalculatorPanelRoots() {
        const containers = Array.from(document.querySelectorAll('[class*="CharacterManagement_tabsComponentContainer"]'));
        const candidates = [];
        for (const container of containers) {
            const roots = extractTimeCalculatorRootsFromContainer(container);
            if (!roots) {
                continue;
            }
            const isSidebar = Boolean(container.closest && container.closest('[class*="GamePage_characterManagementPanel"]'));
            const isVisible = isTimeCalculatorRootVisible(container) && isTimeCalculatorRootVisible(roots.tabsContainer);
            candidates.push({ ...roots, isSidebar, isVisible });
        }
        if (candidates.length === 0) {
            return { tabsContainer: null, tabPanelsContainer: null };
        }
        // Priority: 1) visible right sidebar (wide mode), 2) any visible CharacterManagement (narrow MainPanel), 3) first candidate (headless/VM fallback)
        const chosen =
            candidates.find((c) => c.isVisible && c.isSidebar) ||
            candidates.find((c) => c.isVisible) ||
            candidates.find((c) => c.isSidebar) ||
            candidates[0];
        return {
            tabsContainer: chosen.tabsContainer,
            tabPanelsContainer: chosen.tabPanelsContainer,
        };
    }`,
    "responsive-timecalc-roots"
);

// Share upstream v2.1.20 embedded Rust/WASM combat engine with ICTime Plus Combat EPH batch simulator
code = replaceExact(
    code,
    `        function installCombatWorker() {
            let archive;
            self.onmessage = async ({ data }) => {
                try {
                    if (data.wasm) { self.payload = data; archive = data.data; return; }
                    if (data.task) self.combatData ??= await archive.text();
                    const { batch, only, ...common } = data;`,
    `        function installCombatWorker() {
            let archive;
            self.onmessage = async ({ data }) => {
                try {
                    if (data.wasm) { self.payload = data; archive = data.data; return; }
                    if (data.task) self.combatData ??= await archive.text();
                    if (data.ictimePlusZone) {
                        const { requestId, simPayload, selfIndex } = data;
                        try {
                            const resMap = await self.simulate(simPayload);
                            const out = resMap[simPayload.only || "off"];
                            const peopleOut = Array.isArray(out?.people) ? out.people : [];
                            const idx = Number.isInteger(selfIndex) && selfIndex >= 0 && selfIndex < peopleOut.length ? selfIndex : 0;
                            const pSelf = peopleOut[idx] || peopleOut[0] || {};
                            const usedObj = pSelf.used || {};
                            const actualConsumables = [];
                            for (const chrid of Object.keys(usedObj)) {
                                const rate = Number(usedObj[chrid] || 0);
                                if (rate > 0) {
                                    actualConsumables.push({ itemHrid: chrid, perHour: Math.round(rate * 100) / 100 });
                                }
                            }
                            const drm = Number(pSelf.dropRateMultiplier ?? 1);
                            const rfm = Number(pSelf.rareFindMultiplier ?? 1);
                            const cdq = Number(pSelf.quantity ?? 0);
                            const levelGap = Number(pSelf.debuffOnLevelGap ?? 0);
                            const simTimeNs = Number(pSelf.simulatedTime || 0);
                            const simHoursOut = simTimeNs > 0 ? simTimeNs / 36e11 : Number(simPayload.hours || 24);
                            const selfDeaths = Math.max(0, Number(pSelf.deaths || 0));
                            let teamMaxDeaths = selfDeaths;
                            for (let pi = 0; pi < peopleOut.length; pi += 1) {
                                const pd = Math.max(0, Number(peopleOut[pi]?.deaths || 0));
                                if (pd > teamMaxDeaths) teamMaxDeaths = pd;
                            }
                            self.postMessage({
                                type: "zone_result",
                                requestId,
                                encounters: Math.max(0, Number(pSelf.encounters || 0)),
                                encountersPerHour: Math.max(0, Number(out?.eph || 0)),
                                deathsPerHour: selfDeaths,
                                teamMaxDeathsPerHour: teamMaxDeaths,
                                wipesPerHour: Math.max(0, Number(out?.wipes || 0)),
                                simulatedHours: simHoursOut,
                                actualConsumables,
                                dropRatePct: Number.isFinite(drm) ? Math.max(0, (drm - 1) * 100) : 0,
                                rareFindPct: Number.isFinite(rfm) ? Math.max(0, (rfm - 1) * 100) : 0,
                                dropQtyPct: Number.isFinite(cdq) ? Math.max(0, cdq * 100) : 0,
                                debuffOnLevelGap: Number.isFinite(levelGap) ? levelGap : 0,
                            });
                        } catch (zoneErr) {
                            self.postMessage({
                                type: "zone_error",
                                requestId,
                                error: zoneErr?.message || String(zoneErr),
                            });
                        }
                        return;
                    }
                    const { batch, only, ...common } = data;`,
    "wasm-worker-ictime-zone-handler"
);

code = replaceExact(
    code,
    `            const code = new Blob([archive.slice(js), "\\nself.prepareCombatTask = ", prepareCombatTask.toString(),
                ";(", installCombatWorker.toString(), ")();"],
                { type: "text/javascript" });`,
    `            const rawWorkerJs = await archive.slice(js).text();
            const patchedWorkerJs = rawWorkerJs.replace(
                "H.quantity=c.combatDropQuantity[b]",
                "H.quantity=c.combatDropQuantity[b],H.dropRateMultiplier=c.dropRateMultiplier?.[b]??1,H.rareFindMultiplier=c.rareFindMultiplier?.[b]??1,H.debuffOnLevelGap=c.debuffOnLevelGap?.[b]??0,H.encounters=c.encounters||0,H.simulatedTime=c.simulatedTime||0"
            );
            const code = new Blob([patchedWorkerJs, "\\nself.prepareCombatTask = ", prepareCombatTask.toString(),
                ";(", installCombatWorker.toString(), ")();"],
                { type: "text/javascript" });`,
    "wasm-worker-patch-metrics"
);

code = replaceExact(
    code,
    `        async function makeWorker() {`,
    `        state.createSharedWasmCombatWorker = () => makeWorker();
        function resolveLivePartyContext(s) {
            if (!s?.character?.id) return null;
            const myId = s.character.id;
            const a = s.characterActions?.[0];
            const battleUnits = vals(s.battlePlayers).filter((u) => u && !u.leftCombat);
            if (
                a?.actionHrid?.startsWith("/actions/combat/") &&
                battleUnits.length >= 2 &&
                battleUnits.length <= 3 &&
                battleUnits.some((u) => u.character?.id === myId)
            ) {
                return {
                    mode: "battle",
                    partyId: null,
                    zone: { hrid: a.actionHrid, difficultyTier: Number(a.difficultyTier || 0) },
                    units: battleUnits.map((u) => ({
                        character: { id: u.character?.id },
                        name: u.character?.name || String(u.character?.id || ""),
                        slotLoadout: 0,
                        combatAbilities: u.combatAbilities || [],
                        combatConsumables: u.combatConsumables || [],
                    })),
                };
            }
            const info = s.partyInfo;
            const party = info?.party;
            if (party?.id) {
                const partyUnits = vals(info.partySlotMap)
                    .filter((slot) => slot?.characterID)
                    .map((slot) => ({
                        character: { id: slot.characterID },
                        name: get(info.sharableCharacterMap, slot.characterID)?.name || String(slot.characterID),
                        slotLoadout: slot.characterLoadoutID || 0,
                    }));
                if (partyUnits.length >= 2 && partyUnits.length <= 3 && partyUnits.some((u) => u.character.id === myId)) {
                    return {
                        mode: "party",
                        partyId: party.id,
                        zone: {
                            hrid: party.actionHrid?.startsWith("/actions/combat/") ? party.actionHrid : "",
                            difficultyTier: Number(party.difficultyTier || 0),
                        },
                        units: partyUnits,
                    };
                }
            }
            return null;
        }
        state.getCurrentPartySimInfo = () => {
            const currentGame = game || findGame();
            const s = currentGame?.state;
            if (!s) return { inParty: false, partySize: 0, zoneHrid: "", difficultyTier: 0, members: [], missingNames: [] };
            game = currentGame;
            const prevHide = state.hideCombatSimulation;
            state.hideCombatSimulation = false;
            try { observePartyViews(); } finally { state.hideCombatSimulation = prevHide; }
            const ctx = resolveLivePartyContext(s);
            if (!ctx) return { inParty: false, partySize: 0, zoneHrid: "", difficultyTier: 0, members: [], missingNames: [] };
            const myId = s.character.id;
            const members = [];
            const missingNames = [];
            for (const u of ctx.units) {
                const id = u.character.id;
                const isSelf = id === myId;
                let ready = isSelf;
                let partial = false;
                if (!isSelf) {
                    let saved;
                    try { saved = JSON.parse(localStorage.getItem(prefix + id)); } catch {}
                    const p = forSimulation(saved, ctx.partyId);
                    const age = Date.now() - (p?.time || 0);
                    const hasFreshLocal = Boolean(p?.id === id && Number.isFinite(age) && age >= 0 && age <= cacheAge && (!ctx.partyId || p.slotLoadout === u.slotLoadout));
                    const peer = publicMember(s, id);
                    if (hasFreshLocal) {
                        ready = true;
                    } else if (peer) {
                        ready = true;
                        partial = true;
                    } else {
                        missingNames.push(u.name || String(id));
                    }
                }
                members.push({ id, name: u.name || String(id), isSelf, ready, partial });
            }
            return {
                inParty: true,
                mode: ctx.mode,
                partyId: ctx.partyId,
                partySize: ctx.units.length,
                zoneHrid: ctx.zone?.hrid || "",
                difficultyTier: Number(ctx.zone?.difficultyTier || 0),
                members,
                missingNames,
            };
        };
        state.collectCurrentPartyForSim = async () => {
            const currentGame = game || findGame();
            const s = currentGame?.state;
            if (!s) throw Error("等待游戏角色数据同步后再试");
            game = currentGame;
            const prevHide = state.hideCombatSimulation;
            state.hideCombatSimulation = false;
            try { observePartyViews(); } finally { state.hideCombatSimulation = prevHide; }
            const ctx = resolveLivePartyContext(s);
            if (!ctx) throw Error("未检测到当前 2P/3P 队伍（请先在游戏内加入 2–3 人队伍或进入组队战斗）");
            const ids = teamIds(ctx);
            if (!ids || ids.length < 2 || ids.length > 3) {
                throw Error("当前队伍人数需为 2 人或 3 人");
            }
            const requestedAt = Date.now();
            channel?.postMessage({ refresh: ids.filter((id) => id !== getCurrentCharacterId()) });
            await new Promise((r) => setTimeout(r, 160));
            const s2 = (game || findGame())?.state || s;
            const own = sync(s2, true);
            if (!own) throw Error("等待当前角色战斗数据同步后再试");
            const missing = [];
            const people = [];
            const members = [];
            let selfIndex = 0;
            for (const u of ctx.units) {
                const id = u.character.id;
                let saved;
                if (id === own.id) saved = { ...own, time: Date.now() };
                else try { saved = JSON.parse(localStorage.getItem(prefix + id)); } catch {}
                let p = forSimulation(saved, ctx.partyId);
                const peer = id !== own.id && publicMember(s2, id);
                if (id !== own.id && (!p || (ctx.partyId && p.slotLoadout !== u.slotLoadout) || (peer && p.time < requestedAt))) {
                    const record = await readCache(id);
                    if (!saved || (record && sameCombatInput(saved, record.person))) {
                        p = cachedMember(record, ctx.partyId, u.slotLoadout);
                    } else if (peer) {
                        p = null;
                    }
                }
                const age = Date.now() - (p?.time || 0);
                if (
                    p?.id !== id ||
                    !Number.isFinite(age) || age < 0 || age > cacheAge ||
                    (ctx.partyId ? p.slotLoadout !== u.slotLoadout : false)
                ) {
                    if (peer) {
                        if (id === own.id) selfIndex = people.length;
                        people.push({ ...peer, partyId: ctx.partyId });
                        members.push(peer.name || u.name || String(id));
                    } else {
                        missing.push(u.name || String(id));
                    }
                    continue;
                }
                if (id === own.id) selfIndex = people.length;
                people.push(p);
                members.push(p.name || u.name || String(id));
            }
            if (missing.length) {
                throw Error("缺少队友配装数据：" + missing.join("、") + "。请在游戏「我的队伍」中点击查看其资料与配装（或在同一浏览器切号登录同步）后重试。");
            }
            return {
                partySize: people.length,
                partyId: ctx.partyId,
                zone: ctx.zone,
                people: JSON.parse(JSON.stringify(people)),
                selfIndex,
                members,
                now: Date.now(),
            };
        };
        async function makeWorker() {`,
    "wasm-expose-worker-factory"
);

code = replaceExact(
    code,
    `            function importButton() {
                if (stale || !report.fragment || planView) return "";
                const reason = importBlockReason();
                const count = displayedComparison().count;
                const label = report.imported === displayedComparison() ? "已导入 " + count + " 人" : "导入时间面板";
                const title = reason || "覆盖 " + count + " 个完整角色的" + itemName(report.fragment) + "产量和吃喝消耗";
                return '<button type="button" class="import" data-a="import" title="' + escape(title) + '"' +
                    (reason ? " disabled" : "") + ">" + label + "</button>";
            }`,
    `            function importPartyEphFromFloatingReport(silent = false) {
                if (!report || stale || planView) return false;
                const out = report.results?.[mode];
                const pCount = report.people?.length || 0;
                if (!out || out.dungeon || pCount < 2 || pCount > 3) return false;
                const zHrid = report.zone?.hrid || "";
                const zAction = state.actionDetailMap?.[zHrid];
                if (!zAction || zAction.type !== "/action_types/combat" || zAction.combatZoneInfo?.isDungeon) return false;
                const myId = getCurrentCharacterId();
                const selfIdx = Math.max(0, report.people.findIndex((p) => p?.id === myId));
                const pSelf = out.people?.[selfIdx] || out.people?.[0] || {};
                const usedObj = pSelf.used || {};
                const actualConsumables = Object.keys(usedObj)
                    .filter((k) => Number(usedObj[k] || 0) > 0)
                    .map((k) => ({ itemHrid: k, perHour: Math.round(Number(usedObj[k]) * 100) / 100 }));
                const drm = Number(pSelf.dropRateMultiplier ?? 1);
                const rfm = Number(pSelf.rareFindMultiplier ?? 1);
                const cdq = Number(pSelf.quantity ?? 0);
                const levelGap = Number(pSelf.debuffOnLevelGap ?? 0);
                const selfDeaths = Math.max(0, Number(pSelf.deaths || 0));
                const teamMaxDeaths = Math.max(
                    selfDeaths,
                    ...(out.people || []).map((p) => Math.max(0, Number(p?.deaths || 0)))
                );
                const ok = typeof applyPartySimResultToZone === "function" && applyPartySimResultToZone(
                    zHrid,
                    getZoneMaxPartySize(zAction),
                    pCount,
                    Number(report.zone?.difficultyTier || 0),
                    {
                        encountersPerHour: Number(out.eph || 0),
                        deathsPerHour: selfDeaths,
                        teamMaxDeathsPerHour: teamMaxDeaths,
                        simulatedHours: 100,
                        actualConsumables,
                        dropRatePct: Number.isFinite(drm) ? Math.max(0, (drm - 1) * 100) : 0,
                        rareFindPct: Number.isFinite(rfm) ? Math.max(0, (rfm - 1) * 100) : 0,
                        dropQtyPct: Number.isFinite(cdq) ? Math.max(0, cdq * 100) : 0,
                        debuffOnLevelGap: Number.isFinite(levelGap) ? levelGap : 0,
                    },
                    {
                        source: "floating_sim",
                        partyMembers: report.people.map((p) => p?.name || String(p?.id || "")),
                        loadoutName: pCount + "P 悬浮窗模拟",
                        simHours: 100,
                    }
                );
                if (ok) {
                    report.partyEphImportedKey = mode + ":" + zHrid + ":" + Number(report.zone?.difficultyTier || 0);
                    if (!silent) {
                        rerenderTimeCalculatorPanel();
                        paint();
                    }
                }
                return ok;
            }
            function partyEphImportButton() {
                if (stale || planView || !report) return "";
                const out = report.results?.[mode];
                const pCount = report.people?.length || 0;
                if (!out || out.dungeon || pCount < 2 || pCount > 3 || !(Number(out.eph || 0) > 0)) return "";
                const zHrid = report.zone?.hrid || "";
                const zAction = state.actionDetailMap?.[zHrid];
                if (!zAction || zAction.type !== "/action_types/combat" || zAction.combatZoneInfo?.isDungeon) return "";
                const tier = Number(report.zone?.difficultyTier || 0);
                const doneKey = mode + ":" + zHrid + ":" + tier;
                const isDone = report.partyEphImportedKey === doneKey;
                const label = isDone ? ("已写入 " + pCount + "P") : ("写入 " + pCount + "P 战斗配置");
                const title = "将当前 " + pCount + "P T" + tier + " 模拟 EPH、吃喝与掉落加成写入 ICTime Plus「战斗配置」的 " + pCount + "P 槽位";
                return '<button type="button" class="import" data-a="importPartyEph" title="' + escape(title) + '">' + label + "</button>";
            }
            function importButton() {
                const partyBtn = partyEphImportButton();
                if (stale || !report.fragment || planView) return partyBtn;
                const reason = importBlockReason();
                const count = displayedComparison().count;
                const label = report.imported === displayedComparison() ? "已导入 " + count + " 人" : "导入时间面板";
                const title = reason || "覆盖 " + count + " 个完整角色的" + itemName(report.fragment) + "产量和吃喝消耗";
                return partyBtn + '<button type="button" class="import" data-a="import" title="' + escape(title) + '"' +
                    (reason ? " disabled" : "") + ">" + label + "</button>";
            }`,
    "wasm-floating-party-import-button"
);

code = replaceExact(
    code,
    `                } else if (a === "import") {
                    importCombatResults();
                    return;`,
    `                } else if (a === "importPartyEph") {
                    importPartyEphFromFloatingReport(false);
                    return;
                } else if (a === "import") {
                    importPartyEphFromFloatingReport(true);
                    importCombatResults();
                    return;`,
    "wasm-floating-party-import-click"
);

code = replaceExact(
    code,
    `    function shutdownInstance() {
        state.isShutDown = true;`,
    `    function shutdownInstance() {
        state.isShutDown = true;
        if (state.timeCalculatorResizeHandler && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
            window.removeEventListener("resize", state.timeCalculatorResizeHandler);
            state.timeCalculatorResizeHandler = null;
        }
        if (state.timeCalculatorNavClickHandler && typeof document !== "undefined" && typeof document.removeEventListener === "function") {
            document.removeEventListener("click", state.timeCalculatorNavClickHandler, true);
            state.timeCalculatorNavClickHandler = null;
        }
        domMutationHub.disconnectAll();
        destroyCombatSimWorkerPool("ICTime instance shutdown");`,
    "hub-shutdown"
);

code = replaceExact(
    code,
    `    preloadClientData();
})();`,
    `    initCombatSimWsHook();
    preloadClientData();
})();`,
    "hook-sim-ws-startup"
);

// Convert leading 4-space indentation back to Tabs to keep unminified bundle safely under Greasy Fork's 2 MB limit
code = code.replace(/^(?:    )+/gm, (m) => "\t".repeat(m.length / 4));

const distDir = path.join(__dirname, "dist");
fs.mkdirSync(distDir, { recursive: true });
const outFileName = IS_BETA_BUILD ? "ICTime.beta.user.js" : "ICTime.user.js";
const distOut = path.join(distDir, outFileName);
fs.writeFileSync(distOut, code, "utf8");

console.log(
    `Built ${distOut} [${IS_BETA_BUILD ? "BETA" : "RELEASE"} | branch=${CURRENT_BRANCH} | v${BUILD_VERSION}] (${(code.length / 1024).toFixed(1)} KB, ${code.split("\n").length} lines)`
);
