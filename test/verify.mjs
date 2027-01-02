#!/usr/bin/env node
/**
 * Automated verification suite for refactored ICTime-Mod (dist/ICTime.user.js).
 * Tests alchemy formulas, O(1) reverse graph index, Markov solver on real MWI data,
 * Guzzling/Gluttonous/Prime Catalyst time-cost plans, and DomMutationHub filtering.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliArgs = new Set(process.argv.slice(2));
function getCurrentGitBranch() {
    try {
        return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
            cwd: path.join(__dirname, ".."),
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
        }).trim();
    } catch {
        return "main";
    }
}
const isBetaVerify = cliArgs.has("--beta") || (!cliArgs.has("--release") && getCurrentGitBranch() !== "main");
const expectedVersion = isBetaVerify ? "2.1.0-beta.2" : "2.1.0";
const bundleFileName = isBetaVerify ? "ICTime.beta.user.js" : "ICTime.user.js";
const bundlePath = path.join(__dirname, "..", "dist", bundleFileName);
const src = fs.readFileSync(bundlePath, "utf8");
const srcNorm = src.replace(/^\t+/gm, (m) => "    ".repeat(m.length));

// Load real MWI itemDetailMap & openableLootDropMap converted from bundled game-data.json
const compactPath = path.join(__dirname, "fixtures", "game-data.json");
const compact = JSON.parse(fs.readFileSync(compactPath, "utf8"));

const itemDetailMap = {};
const openableLootDropMap = {};
for (const [shortId, it] of Object.entries(compact)) {
    const hrid = `/items/${shortId}`;
    const entry = {
        hrid,
        name: it.name,
        itemLevel: it.lvl || 1,
        sellPrice: it.sell || 0,
        alchemyDetail: {},
    };
    if (it.drops) {
        entry.alchemyDetail = {
            bulkMultiplier: it.bulk || 1,
            transmuteSuccessRate: it.rate || 0,
            transmuteDropTable: it.drops.map(([tgt, dr, mn, mx]) => ({
                itemHrid: `/items/${tgt}`,
                dropRate: dr,
                minCount: mn,
                maxCount: mx,
            })),
        };
    }
    itemDetailMap[hrid] = entry;
    if (it.openDrops) {
        openableLootDropMap[hrid] = it.openDrops.map(([tgt, dr, mn, mx]) => ({
            itemHrid: `/items/${tgt}`,
            dropRate: dr,
            minCount: mn,
            maxCount: mx,
        }));
    }
}

function extract(startMarker, endMarker) {
    const s = srcNorm.indexOf(startMarker);
    const e = srcNorm.indexOf(endMarker, s);
    if (s === -1 || e === -1) throw new Error(`Extract failed: ${startMarker} -> ${endMarker}`);
    return srcNorm.slice(s, e);
}

// Verify MutationObserver consolidation in bundle
const bodyObsMatches = src.match(/observer\.observe\(document\.body/g) || [];
console.log(`document.body MutationObserver calls in bundle: ${bodyObsMatches.length} (expected: 1)`);
if (bodyObsMatches.length !== 1) {
    throw new Error(`Expected exactly 1 document.body MutationObserver, found ${bodyObsMatches.length}`);
}

const constBlock = extract("const TRANSMUTE_CATALYST_SUCCESS_BONUSES", "const MIRROR_TIME_SOURCE_ITEM_HRIDS");
const fnBlock = extract("function getAlchemyUnderLevelPenalty", "// =========================================================================\n    // [ICTime-Mod] Unified DOM Mutation Hub");
const domHubBlock = extract("// =========================================================================\n    // [ICTime-Mod] Unified DOM Mutation Hub", "// =========================================================================\n    // [ICTime-Mod] Combat Zone EPH Drop-Time Engine");
const combatDropBlock = extract("// =========================================================================\n    // [ICTime-Mod] Combat Zone EPH Drop-Time Engine", "// =========================================================================\n    // [ICTime-Mod] Solo Combat Simulator Engine Integration");
const simBlock = extract("// =========================================================================\n    // [ICTime-Mod] Solo Combat Simulator Engine Integration", "// =========================================================================\n    // [ICTime-Mod] Unified Transmutation Graph Index");
const engineBlock = extract("// [ICTime-Mod] Unified Transmutation Graph Index", "// =========================================================================\n    // [ICTime-Mod] In-Game Rare Transmutation Chain Planner Panel");

const state = {
    itemDetailMap,
    actionDetailMap: {
        "/actions/alchemy/transmute": { hrid: "/actions/alchemy/transmute", baseTimeCost: 20e9 },
    },
    cachedInitClientData: { openableLootDropMap },
    rareChainPlanCache: new Map(),
    teaLeafFallbackPlanCache: new Map(),
    computingTeaLeafFallbackSet: new Set(),
    itemTimeCache: new Map(),
    characterItems: [
        { itemHrid: "/items/pearl", count: 436, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
        { itemHrid: "/items/amber", count: 752, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
        { itemHrid: "/items/garnet", count: 185, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
        { itemHrid: "/items/jade", count: 455, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
        { itemHrid: "/items/moonstone", count: 161, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
        { itemHrid: "/items/amethyst", count: 489, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" },
    ],
};

// Mock plausible IronCow unit crafting times (seconds) to test getRareChainTimePlan pricing
const mockUnitSec = {
    "/items/catalyst_of_coinification": 60,
    "/items/catalyst_of_decomposition": 65,
    "/items/catalyst_of_transmutation": 90,
    "/items/artisan_tea": 18,
    "/items/blessed_tea": 20,
    "/items/catalytic_tea": 22,
    "/items/efficiency_tea": 19,
    "/items/ultra_alchemy_tea": 180,
    "/items/ultra_crafting_tea": 190,
    "/items/spaceberry_cake": 25,
    "/items/star_fruit_yogurt": 28,
    "/items/dragon_fruit_yogurt": 22,
    "/items/marsberry_cake": 21,
    "/items/spaceberry_donut": 24,
    "/items/star_fruit_gummy": 23,
    "/items/dragon_fruit_gummy": 20,
    "/items/marsberry_donut": 19,
    "/items/alchemists_top": 28800,
    "/items/foragers_top": 25200,
    "/items/guzzling_pouch": 120000,
    "/items/fluffy_red_hat": 4000,
    "/items/enhancers_top": 10000,
    "/items/celestial_alembic": 15000,
};

const mockActionByOutput = new Map([
    ["/items/alchemists_top", { inputItems: [{ itemHrid: "/items/thread_of_expertise", count: 8 }, { itemHrid: "/items/butter_of_proficiency", count: 6 }, { itemHrid: "/items/alchemy_essence", count: 140000 }, { itemHrid: "/items/umbral_leather", count: 200 }, { itemHrid: "/items/radiant_fabric", count: 200 }] }],
    ["/items/foragers_top", { inputItems: [{ itemHrid: "/items/thread_of_expertise", count: 8 }, { itemHrid: "/items/butter_of_proficiency", count: 6 }, { itemHrid: "/items/foraging_essence", count: 140000 }, { itemHrid: "/items/umbral_leather", count: 200 }, { itemHrid: "/items/radiant_fabric", count: 200 }] }],
    ["/items/enhancers_top", { inputItems: [{ itemHrid: "/items/thread_of_expertise", count: 8 }, { itemHrid: "/items/butter_of_proficiency", count: 6 }, { itemHrid: "/items/enhancing_essence", count: 140000 }, { itemHrid: "/items/umbral_leather", count: 200 }] }],
    ["/items/celestial_alembic", { inputItems: [{ itemHrid: "/items/sunstone", count: 5 }, { itemHrid: "/items/moonstone", count: 25 }, { itemHrid: "/items/star_fragment", count: 100 }] }],
    ["/items/guzzling_pouch", { inputItems: [{ itemHrid: "/items/guzzling_energy", count: 10 }, { itemHrid: "/items/umbral_leather", count: 3000 }, { itemHrid: "/items/radiant_fabric", count: 3000 }, { itemHrid: "/items/coin", count: 50000000 }], upgradeItemHrid: "/items/giant_pouch" }],
    ["/items/giant_pouch", { inputItems: [{ itemHrid: "/items/umbral_leather", count: 1000 }, { itemHrid: "/items/coin", count: 5000000 }] }],
    ["/items/fluffy_red_hat", { inputItems: [{ itemHrid: "/items/red_panda_fluff", count: 10 }, { itemHrid: "/items/umbral_leather", count: 100 }] }],
    ["/items/umbral_leather", { inputItems: [{ itemHrid: "/items/umbral_hide", count: 1 }] }],
    ["/items/radiant_fabric", { inputItems: [{ itemHrid: "/items/radiant_fiber", count: 1 }] }],
    ["/items/umbral_hide", { inputItems: [] }],
    ["/items/radiant_fiber", { inputItems: [] }],
]);
const mockCombatDropPlan = new Map();
state.combatDropPlanMapCache = mockCombatDropPlan;

const calcItemSecCalls = new Map();
const calcItemSecondsSpy = (hrid) => {
    calcItemSecCalls.set(hrid, (calcItemSecCalls.get(hrid) || 0) + 1);
    return mockUnitSec[hrid] ?? null;
};

const api = new Function(
    "state", "clamp01", "getSkillLevel", "getActionSummary", "getPerActionCostBreakdown",
    "getAlchemyDecomposeEfficiencyFraction", "calculateItemSeconds", "getContainerValues",
    "findActionForItem", "getLocalizedItemName",
    "FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES", "ESSENCE_DECOMPOSE_RULES", "ZERO_TIME_COMBAT_ESSENCE_HRIDS",
    "GEM_ITEM_HRIDS", "SUNSTONE_HRID", "isZh",
    `
    ${constBlock}
    ${fnBlock}
    ${domHubBlock}
    ${combatDropBlock}
    ${simBlock}
    ${engineBlock}
    return {
        RARE_TRANSMUTE_CHAIN_DEFS,
        ensureTransmuteGraphIndex,
        solveTransmuteMarkovChain,
        resolveRareChainTopology,
        getLiveInventoryCountMap,
        getRareChainTimePlan,
        isEligiblePhiloFallbackSource,
        getPhilosophersStoneTransmuteFallbackPlan,
        TEA_LEAF_ITEM_HRIDS,
        getTeaLeafTransmuteFallbackPlan,
        getAlchemyTransmuteSuccessChance,
        getAlchemyDecomposeSuccessChance,
        getAlchemyCoinifySuccessChance,
        computeCharacterCalcFingerprint,
        buildSimPlayerDto,
        buildWasmCombatBuffsList,
        computeOptimalSimWorkerCount,
        pickBestLoadoutResult,
        getCombatSimExtraBuffs,
        normalizeCombatZoneEntry,
        ensureCombatZoneEntry,
        pruneCombatZoneEntry,
        hasAnyActiveZoneEph,
        applySimTierWinnerToZone,
        applyPartySimResultToZone,
        runCurrentPartyCombatSim,
        getCombatDropTimeMap,
        getCombatZoneDropTimePlan,
        COMBAT_ZONE_ZH_NAMES,
        getAllNonDungeonCombatZones,
        getCombatZonesGroupedByPlanet,
        getCombatZoneDisplayName,
        getLiveAutoCombatDropBuffs,
        computeZoneExpectedDropsPerHour,
        shouldPruneHigherTiers,
        loadCombatEphConfig,
        combatEphState,
    };
    `
)(
    state,
    (v) => Math.max(0, Math.min(1, v)),
    () => 85,
    () => ({
        seconds: 10,
        effectiveLevel: 85,
        alchemySuccessFraction: 0.05,
        successRateFraction: 0,
        conservationFraction: 0,
        teaBuffs: { durationSeconds: 300, activeTeas: [] },
    }),
    () => ({ teaSecondsTotal: 1.5, teas: [] }),
    (hrid, summary) => Math.max(0, (summary.effectiveLevel - (itemDetailMap[hrid]?.itemLevel || 1)) / 100) + 0.1,
    calcItemSecondsSpy,
    (x) => (x instanceof Map ? Array.from(x.values()) : Array.isArray(x) ? x : Object.values(x || {})),
    (hrid) => mockActionByOutput.get(hrid) || null,
    (hrid, fallback) => fallback || hrid,
    {
        "/items/butter_of_proficiency": { sourceItemHrid: "/items/holy_sword" },
        "/items/thread_of_expertise": { sourceItemHrid: "/items/umbral_tunic" },
        "/items/branch_of_insight": { sourceItemHrid: "/items/arcane_crossbow" },
    },
    {
        "/items/alchemy_essence": { type: "fixed_source" },
        "/items/foraging_essence": { type: "fixed_source" },
    },
    new Set(),
    new Set(["/items/pearl", "/items/amber", "/items/garnet", "/items/jade", "/items/amethyst", "/items/moonstone"]),
    "/items/sunstone",
    true
);

const assertClose = (label, got, exp, tol = 1e-4) => {
    const err = Math.abs(got - exp);
    console.log(`  [PASS CHECK] ${label.padEnd(48)} got=${got.toFixed(4)} exp=${exp.toFixed(4)}`);
    if (err > tol) throw new Error(`Assertion failed for ${label}: got ${got}, exp ${exp}`);
};

// 1. Graph index check
const idx = api.ensureTransmuteGraphIndex();
console.log(`Graph index built: ${idx.transmuteRev.size} transmutable targets, ${idx.openableRev.size} openable targets`);
if (idx.transmuteRev.size < 500) throw new Error("Reverse index too small");

// 2. Exact Sunstone inventory yield across all 5 combos (matching our verified math!)
const sunDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "sunstone");
const sunTopo = api.resolveRareChainTopology(sunDef);
const liveInv = api.getLiveInventoryCountMap();

const comboExpected = [
    ["", 0, 140.594],
    ["", 0.05, 152.170],
    ["/items/catalyst_of_transmutation", 0, 177.600],
    ["/items/catalyst_of_transmutation", 0.05, 191.608],
    ["/items/prime_catalyst", 0.05, 219.970],
];
for (const [cat, teaFrac, exp] of comboExpected) {
    const res = api.solveTransmuteMarkovChain({
        targetHrids: sunTopo.targets,
        activeHrids: sunTopo.defaultRecycleSet,
        sourceHrids: sunTopo.sources,
        inventoryMap: liveInv,
        actionSummary: { seconds: 10, effectiveLevel: 85, alchemySuccessFraction: teaFrac, successRateFraction: 0 },
        catalystItemHrid: cat,
        teaSecondsPerAction: 0,
    });
    assertClose(`Sunstone (cat=${cat ? cat.split("/").pop() : "none"}, tea=${teaFrac})`, res.totalTarget, exp, 0.02);
}

// 3. Test all 10 chain topologies
for (const def of api.RARE_TRANSMUTE_CHAIN_DEFS) {
    const topo = api.resolveRareChainTopology(def);
    const res = api.solveTransmuteMarkovChain({
        targetHrids: topo.targets,
        activeHrids: topo.defaultRecycleSet,
        sourceHrids: topo.sources,
        actionSummary: { seconds: 10, effectiveLevel: 85, alchemySuccessFraction: 0.05, successRateFraction: 0 },
        catalystItemHrid: "/items/catalyst_of_transmutation",
    });
    if (res.singular) throw new Error(`Singular matrix in chain ${def.id}`);
    const valid = topo.sources.filter((h) => (res.unitStats.get(h)?.expectedTarget || 0) > 0);
    console.log(`  Chain [${def.id.padEnd(26)}]: target=${topo.targets[0].split("/").pop().padEnd(26)} validSources=${valid.length}`);
    if (valid.length === 0) throw new Error(`No valid sources for chain ${def.id}`);
}

// 4. Test Tooltip Rare Chain Pricing (Prime Catalyst, Guzzling Energy, Gluttonous Energy)
for (const target of ["/items/prime_catalyst", "/items/guzzling_energy", "/items/gluttonous_energy"]) {
    const plan = api.getRareChainTimePlan(target);
    if (!plan || !(plan.totalSeconds > 0)) {
        throw new Error(`getRareChainTimePlan failed for ${target}`);
    }
    // Feed priced prime_catalyst back into mockUnitSec so downstream energy chains can compare using Prime Catalyst too!
    mockUnitSec[target] = plan.totalSeconds;
    console.log(
        `  Tooltip Plan [${target.split("/").pop().padEnd(18)}]: bestSrc=${plan.sourceItemHrid.split("/").pop().padEnd(26)} cat=${(plan.catalystItemHrid || "none").split("/").pop().padEnd(25)} unitTime=${(plan.totalSeconds / 3600).toFixed(2)}h (output/entry=${plan.expectedOutputCount.toExponential(3)})`
    );
}

// Verify 3-catalyst cyclic Prime Catalyst is strictly cheaper than single-pass Coinify Catalyst!
const primePlan = api.getRareChainTimePlan("/items/prime_catalyst");
console.log(`  Prime Catalyst cyclic time = ${(primePlan.totalSeconds / 60).toFixed(2)} min (vs single-pass > 52 min!)`);
if (!(primePlan.totalSeconds < 2400)) throw new Error("Prime catalyst cyclic pricing should be significantly cheaper than single-pass");

// 5. Verify Forward mode totalTeaSeconds + Catalyst crafting time accounting
const fwdWithCat = api.solveTransmuteMarkovChain({
    targetHrids: sunTopo.targets,
    activeHrids: sunTopo.defaultRecycleSet,
    sourceHrids: sunTopo.sources,
    inventoryMap: liveInv,
    actionSummary: { seconds: 10, effectiveLevel: 85, alchemySuccessFraction: 0.05, successRateFraction: 0 },
    catalystItemHrid: "/items/catalyst_of_transmutation",
    teaSecondsPerAction: 1.5,
});
const catCraftSec = fwdWithCat.totalCatalysts * mockUnitSec["/items/catalyst_of_transmutation"];
console.log(
    `  Forward Sunstone+Cat: actTime=${(fwdWithCat.totalActionSeconds/3600).toFixed(2)}h, teaTime=${(fwdWithCat.totalTeaSeconds/3600).toFixed(2)}h, catCraftTime=${(catCraftSec/3600).toFixed(2)}h (${Math.round(fwdWithCat.totalCatalysts)} cats @ 90s)`
);
if (!(fwdWithCat.totalTeaSeconds > 0) || !(catCraftSec > 0)) {
    throw new Error("Expected positive totalTeaSeconds and catalyst crafting time");
}

// 6. Verify Philosopher's Stone includes Crushed Philo & combat materials (e.g. kraken_fang, red_panda_fluff)
const philoDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "philosophers_stone");
const philoTopo = api.resolveRareChainTopology(philoDef);
const philoSolved = api.solveTransmuteMarkovChain({
    targetHrids: philoTopo.targets,
    activeHrids: philoTopo.defaultRecycleSet,
    sourceHrids: philoTopo.sources,
    actionSummary: { seconds: 10, effectiveLevel: 95, alchemySuccessFraction: 0.05, successRateFraction: 0 },
    catalystItemHrid: "/items/catalyst_of_transmutation",
});
const philoValid = philoTopo.sources.filter((h) => (philoSolved.unitStats.get(h)?.expectedTarget || 0) > 0);
console.log(`  Philosopher's Stone total reachable sources (incl. combat mats via Crushed Philo): ${philoValid.length}`);
for (const mustHave of ["/items/sunstone", "/items/mirror_of_protection", "/items/crushed_philosophers_stone", "/items/kraken_fang", "/items/red_panda_fluff", "/items/gobo_rag"]) {
    const exp = philoSolved.unitStats.get(mustHave)?.expectedTarget || 0;
    if (!(exp > 0)) throw new Error(`Expected ${mustHave} to reach philosophers_stone`);
}

// 7. Verify Dual-Route Philosopher's Stone Fallback (Route 2 when Labyrinth is unavailable)
// 7a. Eligibility filter: accept pure skilling, reject coupled gems/enhancing_essence/refined/unpriced combat drops
for (const shouldAccept of ["/items/foragers_top", "/items/alchemists_top", "/items/guzzling_pouch"]) {
    if (!api.isEligiblePhiloFallbackSource(shouldAccept)) {
        throw new Error(`Expected ${shouldAccept} to be eligible for Philo fallback`);
    }
}
for (const shouldReject of [
    "/items/gatherer_cape_refined",
    "/items/sunstone",
    "/items/mirror_of_protection",
    "/items/celestial_alembic",
    "/items/enhancers_top",
    "/items/fluffy_red_hat", // red_panda_fluff is unpriced (no Combat EPH configured yet)
]) {
    if (api.isEligiblePhiloFallbackSource(shouldReject)) {
        throw new Error(`Expected ${shouldReject} to be REJECTED for Philo fallback`);
    }
}

// 7b. Fallback solver chooses cheapest eligible skilling route with exact self-return math
const fallbackNoCombat = api.getPhilosophersStoneTransmuteFallbackPlan();
if (!fallbackNoCombat || fallbackNoCombat.routeKind !== "transmute_fallback") {
    throw new Error("Expected valid transmute_fallback plan for Philosopher's Stone");
}
if (fallbackNoCombat.sourceItemHrid !== "/items/foragers_top") {
    throw new Error(`Expected foragers_top (cheapest eligible), got ${fallbackNoCombat.sourceItemHrid}`);
}
// Verify exact formula with self-return: (act + cat*p*E + src*E*(1 - p*r_self)) / (p*d*E)
{
    const p = fallbackNoCombat.successChance;
    const E = fallbackNoCombat.efficiencyMultiplier;
    const d = 0.08;
    const rSelf = 0.92;
    const src = mockUnitSec["/items/foragers_top"];
    const catSec = fallbackNoCombat.catalystItemHrid ? mockUnitSec[fallbackNoCombat.catalystItemHrid] : 0;
    const expectedUnit = (10 + p * E * catSec + src * E * (1 - p * rSelf)) / (p * d * E);
    assertClose("Philo fallback exact self-return cost (s)", fallbackNoCombat.totalSeconds, expectedUnit, 1e-4);
}
console.log(
    `  Philo Fallback (no Combat EPH): src=${fallbackNoCombat.sourceItemHrid.split("/").pop()} cat=${(fallbackNoCombat.catalystItemHrid || "none").split("/").pop()} unitTime=${(fallbackNoCombat.totalSeconds / 3600).toFixed(2)}h (succ=${(fallbackNoCombat.successChance * 100).toFixed(2)}%)`
);

// 7c. Once Combat Drop EPH prices red_panda_fluff, fluffy_red_hat becomes eligible & competes honestly
mockCombatDropPlan.set("/items/red_panda_fluff", { kind: "combat_zone_drop", secondsPerItem: 1200 });
if (!api.isEligiblePhiloFallbackSource("/items/fluffy_red_hat")) {
    throw new Error("Expected fluffy_red_hat to become eligible once red_panda_fluff is priced by Combat EPH");
}
mockUnitSec["/items/fluffy_red_hat"] = 800; // artificially cheap (~40h without catalyst) to prove it wins when cheaper
const fallbackWithCombat = api.getPhilosophersStoneTransmuteFallbackPlan();
if (!fallbackWithCombat || fallbackWithCombat.sourceItemHrid !== "/items/fluffy_red_hat") {
    throw new Error(`Expected fluffy_red_hat to compete & win when priced cheaply via Combat EPH, got ${fallbackWithCombat?.sourceItemHrid}`);
}
console.log(
    `  Philo Fallback (with Combat EPH): src=${fallbackWithCombat.sourceItemHrid.split("/").pop()} cat=${(fallbackWithCombat.catalystItemHrid || "none").split("/").pop()} unitTime=${(fallbackWithCombat.totalSeconds / 3600).toFixed(2)}h`
);

// 7d. Verify bundle-level hooks: cache isolation + dual-route fallback + route hint
for (const marker of [
    "rareChainPlanCache: state.rareChainPlanCache,",
    "computingPhiloFallbackPlan: state.computingPhiloFallbackPlan,",
    "const tryPhiloTransmuteFallback = () => {",
    'routeKind: itemHrid === "/items/philosophers_stone" ? "labyrinth" : "fixed",',
    "转化(转化来源)",
    "const baseSuccessChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary);",
]) {
    if (!src.includes(marker)) {
        throw new Error(`Missing expected bundle hook: ${marker}`);
    }
}

// 8. Verify explainSource(hrid) stage breakdown exact conservation (active source & chest source)
for (const testHrid of ["/items/pearl", "/items/large_treasure_chest"]) {
    const ex = fwdWithCat.explainSource(testHrid);
    if (!ex || !Array.isArray(ex.stages) || ex.stages.length === 0) {
        throw new Error(`explainSource failed for ${testHrid}`);
    }
    const sumTarget = ex.stages.reduce((s, st) => s + st.directTarget, 0);
    const sumActions = ex.stages.reduce((s, st) => s + st.actions, 0);
    const sumActSec = ex.stages.reduce((s, st) => s + st.actionSec, 0);
    const sumTeaSec = ex.stages.reduce((s, st) => s + st.teaSec, 0);
    const u = fwdWithCat.unitStats.get(testHrid);
    assertClose(`explainSource(${testHrid.split("/").pop()}).target`, sumTarget, u.expectedTarget, 1e-9);
    assertClose(`explainSource(${testHrid.split("/").pop()}).actions`, sumActions, u.expectedActions, 1e-9);
    assertClose(`explainSource(${testHrid.split("/").pop()}).actionSec`, sumActSec, u.expectedActionSeconds, 1e-9);
    assertClose(`explainSource(${testHrid.split("/").pop()}).teaSec`, sumTeaSec, u.expectedTeaSeconds, 1e-9);
}

// 9. Verify getRareChainTimePlan entry unit-sec caching (at most 1 lookup per entry across 3 catalysts)
state.rareChainPlanCache.clear();
calcItemSecCalls.clear();
const guzSpyPlan = api.getRareChainTimePlan("/items/guzzling_energy");
if (!guzSpyPlan) throw new Error("Expected guzzling_energy plan in entry-cache check");
for (const entryHrid of ["/items/artisan_tea", "/items/blessed_tea", "/items/catalytic_tea", "/items/efficiency_tea"]) {
    const cnt = calcItemSecCalls.get(entryHrid) || 0;
    if (cnt !== 1) {
        throw new Error(`Expected exactly 1 calculateItemSeconds call for ${entryHrid} across 3 catalysts, got ${cnt}`);
    }
}
console.log("  [PASS CHECK] getRareChainTimePlan entryUnitSecCache (1 call/entry across 3 catalysts)");

// 10. Verify computeCharacterCalcFingerprint (ignores resource/XP ticks, detects real stat/gear/buff changes, Map-safe)
{
    state.runtimeCharacterId = 12345;
    const baseObj = {
        characterSkillMap: new Map([["/skills/alchemy", { skillHrid: "/skills/alchemy", level: 90, experience: 1000 }]]),
        characterItemMap: new Map([
            ["p1", { itemHrid: "/items/pearl", count: 436, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" }],
            ["eq1", { itemHrid: "/items/philosophers_stone", count: 1, enhancementLevel: 3, itemLocationHrid: "/item_locations/off_hand" }],
        ]),
        characterHouseRoomMap: new Map([["/house_rooms/laboratory", { level: 5 }]]),
        actionTypeDrinkSlotsMap: { "/action_types/alchemy": [{ itemHrid: "/items/catalytic_tea" }] },
        actionTypeFoodSlotsMap: {},
        characterLoadoutDict: { "1": { id: 1, isDefault: true } },
        characterTalismanMap: new Map([["1", { itemHrid: "/items/basic_alchemy_charm", slotIndex: 1 }]]),
        characterSetting: {},
        characterLabyrinth: {},
        characterInfo: { labyrinthTorchCap: 2 },
        communityActionTypeBuffsDict: { "/action_types/alchemy": [{ typeHrid: "/buff_types/efficiency", flatBoost: 0.1 }] },
    };
    const fpBase = api.computeCharacterCalcFingerprint(baseObj);
    // Change XP & non-equipment inventory count -> fingerprint MUST remain identical
    const fpTick = api.computeCharacterCalcFingerprint({
        ...baseObj,
        characterSkillMap: new Map([["/skills/alchemy", { skillHrid: "/skills/alchemy", level: 90, experience: 999999 }]]),
        characterItemMap: new Map([
            ["p1", { itemHrid: "/items/pearl", count: 999, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" }],
            ["eq1", { itemHrid: "/items/philosophers_stone", count: 1, enhancementLevel: 3, itemLocationHrid: "/item_locations/off_hand" }],
        ]),
    });
    if (fpTick !== fpBase) throw new Error("Expected fingerprint unchanged on XP/resource tick");

    // Change skill level -> fingerprint MUST change
    const fpLvl = api.computeCharacterCalcFingerprint({
        ...baseObj,
        characterSkillMap: new Map([["/skills/alchemy", { skillHrid: "/skills/alchemy", level: 91, experience: 999999 }]]),
    });
    if (fpLvl === fpBase) throw new Error("Expected fingerprint change on skill level up");

    // Change equipped enhancement -> fingerprint MUST change
    const fpEnh = api.computeCharacterCalcFingerprint({
        ...baseObj,
        characterItemMap: new Map([
            ["p1", { itemHrid: "/items/pearl", count: 436, enhancementLevel: 0, itemLocationHrid: "/item_locations/inventory" }],
            ["eq1", { itemHrid: "/items/philosophers_stone", count: 1, enhancementLevel: 4, itemLocationHrid: "/item_locations/off_hand" }],
        ]),
    });
    if (fpEnh === fpBase) throw new Error("Expected fingerprint change on equipped enhancement level");

    // Change Map-backed house room -> fingerprint MUST change
    const fpHouse = api.computeCharacterCalcFingerprint({
        ...baseObj,
        characterHouseRoomMap: new Map([["/house_rooms/laboratory", { level: 6 }]]),
    });
    if (fpHouse === fpBase) throw new Error("Expected fingerprint change on Map-backed house room level");

    // Change drink slot -> fingerprint MUST change
    const fpDrink = api.computeCharacterCalcFingerprint({
        ...baseObj,
        actionTypeDrinkSlotsMap: { "/action_types/alchemy": [{ itemHrid: "/items/alchemy_tea" }] },
    });
    if (fpDrink === fpBase) throw new Error("Expected fingerprint change on drink slot");

    console.log("  [PASS CHECK] computeCharacterCalcFingerprint (XP/count invariant, Map & stat sensitive)");
}

// 11. Verify unified optimization markers in bundle
for (const marker of [
    "combatDropPlanMapCache: state.combatDropPlanMapCache,",
    "lastCalcFingerprint:",
    "ensurePhiloFallbackCandidateIndex",
    "_rareChainReverseCache",
    "computeCharacterCalcFingerprint(obj)",
]) {
    if (!src.includes(marker)) {
        throw new Error(`Missing optimization marker in bundle: ${marker}`);
    }
}
if (src.includes("_combatDropPlanMapCache")) {
    throw new Error("Legacy module-global _combatDropPlanMapCache should be completely removed from bundle");
}

// 12. Micro-benchmarks
{
    const t0 = performance.now();
    for (let i = 0; i < 50; i += 1) api.solveTransmuteMarkovChain({
        targetHrids: sunTopo.targets,
        activeHrids: sunTopo.defaultRecycleSet,
        sourceHrids: sunTopo.sources,
        inventoryMap: liveInv,
        actionSummary: { seconds: 10, effectiveLevel: 85, alchemySuccessFraction: 0.05, successRateFraction: 0 },
        catalystItemHrid: "/items/catalyst_of_transmutation",
    });
    const dtMarkov = (performance.now() - t0) / 50;

    const t1 = performance.now();
    for (let i = 0; i < 10; i += 1) {
        state.rareChainPlanCache.clear();
        api.getRareChainTimePlan("/items/guzzling_energy");
    }
    const dtRarePlan = (performance.now() - t1) / 10;

    const t2 = performance.now();
    for (let i = 0; i < 50; i += 1) api.getPhilosophersStoneTransmuteFallbackPlan();
    const dtPhiloFallback = (performance.now() - t2) / 50;

    console.log(
        `  [BENCHMARK] Markov(Sunstone)=${dtMarkov.toFixed(2)}ms | RarePlan(Guzzling)=${dtRarePlan.toFixed(2)}ms | PhiloFallback=${dtPhiloFallback.toFixed(2)}ms`
    );
}

// 13. Live v2.1.20 Rust/WASM combat simulator execution in Node 22 (Real MWI data + Dragon Planet + Belt & Talismans)
let realActionDetailMap = null;
let realFullGameData = null;
let runWasmWorkerJob = null;
{
    const packedMatch = src.match(/const packed = "([^"]+)"/);
    if (!packedMatch) {
        throw new Error("Missing embedded v2.1.20 WASM packed archive in bundle");
    }
    const rawArchive = zlib.gunzipSync(Buffer.from(packedMatch[1], "base64"));
    const wasmLen = rawArchive.readUInt32LE(0);
    const dataLen = rawArchive.readUInt32LE(4);
    const wasmBuf = rawArchive.subarray(8, 8 + wasmLen);
    const dataBuf = rawArchive.subarray(8 + wasmLen, 8 + wasmLen + dataLen);
    const rawWorkerJs = rawArchive.subarray(8 + wasmLen + dataLen).toString("utf8");
    const patchedWorkerJs = rawWorkerJs.replace(
        "H.quantity=c.combatDropQuantity[b]",
        "H.quantity=c.combatDropQuantity[b],H.dropRateMultiplier=c.dropRateMultiplier?.[b]??1,H.rareFindMultiplier=c.rareFindMultiplier?.[b]??1,H.debuffOnLevelGap=c.debuffOnLevelGap?.[b]??0,H.encounters=c.encounters||0,H.simulatedTime=c.simulatedTime||0"
    );
    if (patchedWorkerJs === rawWorkerJs) {
        throw new Error("Failed to apply WASM metrics patch in Test 13");
    }
    const dataText = dataBuf.toString("utf8");
    const parsedData = JSON.parse(dataText);
    realFullGameData = parsedData.definitions;
    realActionDetailMap = realFullGameData.actionDetailMap;

    const compiledWasm = await WebAssembly.compile(wasmBuf);
    const workerSelf = {
        payload: {
            wasm: compiledWasm,
            data: { text: async () => dataText },
        },
        postMessage() {},
    };
    new Function("self", patchedWorkerJs)(workerSelf);

    runWasmWorkerJob = async ({ zoneHrid, difficultyTier = 0, hours = 24, playerDto, people = null, selfIndex = 0 }) => {
        const nowMs = Date.now();
        const simPeople = Array.isArray(people) && people.length > 0 ? people : [playerDto];
        const hasActiveSeals = simPeople.some((p) => Array.isArray(p?.buffs) && p.buffs.some((b) => b.key === "seal" && b.end > nowMs));
        const only = hasActiveSeals ? "on" : "off";
        const resMap = await workerSelf.simulate({
            people: simPeople,
            zone: { hrid: zoneHrid, difficultyTier },
            now: nowMs,
            only,
            hours,
        });
        const out = resMap[only];
        const peopleOut = Array.isArray(out?.people) ? out.people : [];
        const pSelf = peopleOut[selfIndex] || peopleOut[0] || {};
        const usedObj = pSelf.used || {};
        const actualConsumables = Object.keys(usedObj)
            .filter((k) => Number(usedObj[k] || 0) > 0)
            .map((k) => ({ itemHrid: k, perHour: Math.round(Number(usedObj[k]) * 100) / 100 }));
        const drm = Number(pSelf.dropRateMultiplier ?? 1);
        const rfm = Number(pSelf.rareFindMultiplier ?? 1);
        const cdq = Number(pSelf.quantity ?? 0);
        const levelGap = Number(pSelf.debuffOnLevelGap ?? 0);
        const simTimeNs = Number(pSelf.simulatedTime || 0);
        const selfDeaths = Math.max(0, Number(pSelf.deaths || 0));
        const teamMaxDeaths = Math.max(selfDeaths, ...peopleOut.map((p) => Math.max(0, Number(p?.deaths || 0))));
        return {
            encounters: Math.max(0, Number(pSelf.encounters || 0)),
            encountersPerHour: Math.max(0, Number(out?.eph || 0)),
            deathsPerHour: selfDeaths,
            teamMaxDeathsPerHour: teamMaxDeaths,
            wipesPerHour: Math.max(0, Number(out?.wipes || 0)),
            simulatedHours: simTimeNs > 0 ? simTimeNs / 36e11 : hours,
            actualConsumables,
            dropRatePct: Number.isFinite(drm) ? Math.max(0, (drm - 1) * 100) : 0,
            rareFindPct: Number.isFinite(rfm) ? Math.max(0, (rfm - 1) * 100) : 0,
            dropQtyPct: Number.isFinite(cdq) ? Math.max(0, cdq * 100) : 0,
            debuffOnLevelGap: Number.isFinite(levelGap) ? levelGap : 0,
        };
    };

    const baseDto = {
        raw: {
            staminaLevel: 90,
            intelligenceLevel: 90,
            attackLevel: 95,
            meleeLevel: 95,
            defenseLevel: 95,
            rangedLevel: 90,
            magicLevel: 90,
            equipment: {
                "/equipment_types/main_hand": { hrid: "/items/holy_sword", enhancementLevel: 10 },
                "/equipment_types/off_hand": { hrid: "/items/holy_buckler", enhancementLevel: 8 },
                "/equipment_types/body": { hrid: "/items/holy_plate_body", enhancementLevel: 8 },
                "/equipment_types/legs": { hrid: "/items/holy_plate_legs", enhancementLevel: 8 },
            },
            characterTalismans: [],
            food: [
                {
                    hrid: "/items/apple_yogurt",
                    triggers: [{ dependencyHrid: "/combat_trigger_dependencies/self", conditionHrid: "/combat_trigger_conditions/missing_hp", comparatorHrid: "/combat_trigger_comparators/greater_than_equal", value: 25 }],
                },
                null,
                null,
            ],
            drinks: [
                { hrid: "/items/critical_coffee", triggers: [] },
                null,
                null,
            ],
            abilities: [null, null, null, null, null],
            houseRooms: { "/house_rooms/dojo": 6, "/house_rooms/gym": 6 },
            achievements: {},
            guildCombatBuffs: [
                { uniqueHrid: "/buff_uniques/guild_drop_rate", typeHrid: "/buff_types/combat_drop_rate", flatBoost: 0.12, ratioBoost: 0, duration: 0 },
                { uniqueHrid: "/buff_uniques/guild_spirit", typeHrid: "/buff_types/max_hitpoints", flatBoost: 0, ratioBoost: 0.2, duration: 0 },
            ],
        },
        buffs: [],
    };

    const tFly0 = performance.now();
    const flyRes = await runWasmWorkerJob({
        zoneHrid: "/actions/combat/fly",
        difficultyTier: 0,
        hours: 24,
        playerDto: baseDto,
    });
    const tFlyMs = performance.now() - tFly0;
    if (!(flyRes.encounters > 0) || !(flyRes.encountersPerHour > 0) || flyRes.deathsPerHour !== 0) {
        throw new Error(`Unexpected fly WASM sim result: ${JSON.stringify(flyRes)}`);
    }
    if (!(flyRes.dropRatePct >= 11.99)) {
        throw new Error(`Expected Guild dropRatePct >= 12%, got ${flyRes.dropRatePct}`);
    }
    console.log(
        `  [PASS CHECK] Live Rust/WASM Worker (Solo Fly 24h in ${tFlyMs.toFixed(1)}ms): EPH=${flyRes.encountersPerHour.toFixed(1)}, deaths=${flyRes.deathsPerHour}, dropRate=${flyRes.dropRatePct.toFixed(1)}%, cons=${flyRes.actualConsumables.map((c) => `${c.itemHrid.split("/").pop()}:${c.perHour}/h`).join(",")}`
    );

    const tAbyss0 = performance.now();
    const abyssRes = await runWasmWorkerJob({
        zoneHrid: "/actions/combat/infernal_abyss",
        difficultyTier: 0,
        hours: 24,
        playerDto: baseDto,
    });
    const tAbyssMs = performance.now() - tAbyss0;
    if (!(abyssRes.encounters > 0) || !(abyssRes.encountersPerHour > 0)) {
        throw new Error(`Unexpected infernal_abyss WASM sim result: ${JSON.stringify(abyssRes)}`);
    }
    console.log(
        `  [PASS CHECK] Live Rust/WASM Worker (Infernal Abyss 24h in ${tAbyssMs.toFixed(1)}ms): EPH=${abyssRes.encountersPerHour.toFixed(1)}, deaths=${abyssRes.deathsPerHour.toFixed(2)}/h, cons=${abyssRes.actualConsumables.length} items`
    );

    // 13b. Live WASM worker on Dragon Planet + Evergreen Dragon + Belt & Slotted Talisman support
    const dragonDto = {
        raw: {
            ...baseDto.raw,
            staminaLevel: 190,
            intelligenceLevel: 190,
            attackLevel: 200,
            meleeLevel: 200,
            defenseLevel: 200,
            equipment: {
                "/equipment_types/main_hand": { hrid: "/items/holy_sword", enhancementLevel: 16 },
                "/equipment_types/off_hand": { hrid: "/items/holy_buckler", enhancementLevel: 16 },
                "/equipment_types/body": { hrid: "/items/holy_plate_body", enhancementLevel: 16 },
                "/equipment_types/legs": { hrid: "/items/holy_plate_legs", enhancementLevel: 16 },
                "/equipment_types/belt": { hrid: "/items/dragon_belt", enhancementLevel: 12 },
            },
            food: [
                {
                    hrid: "/items/spaceberry_cake",
                    triggers: [{ dependencyHrid: "/combat_trigger_dependencies/self", conditionHrid: "/combat_trigger_conditions/missing_hp", comparatorHrid: "/combat_trigger_comparators/greater_than_equal", value: 150 }],
                },
                null,
                null,
            ],
            characterTalismans: [
                {
                    talismanTypeHrid: "/talisman_types/combat",
                    slotIndex: 1,
                    modifiers: [
                        { hrid: "/talisman_modifiers/attack_speed", grade: 5 },
                        { hrid: "/talisman_modifiers/armor", grade: 5 },
                    ],
                },
            ],
        },
        buffs: [],
    };
    const tDragon0 = performance.now();
    const dragonRes = await runWasmWorkerJob({
        zoneHrid: "/actions/combat/dragon_planet",
        difficultyTier: 0,
        hours: 24,
        playerDto: dragonDto,
    });
    const tDragonMs = performance.now() - tDragon0;
    if (!(dragonRes.encounters > 0) || !(dragonRes.encountersPerHour > 0)) {
        throw new Error(`Unexpected dragon_planet WASM sim result: ${JSON.stringify(dragonRes)}`);
    }
    const evergreenRes = await runWasmWorkerJob({
        zoneHrid: "/actions/combat/evergreen_dragon",
        difficultyTier: 0,
        hours: 24,
        playerDto: dragonDto,
    });
    if (!(evergreenRes.encounters > 0) || !(evergreenRes.encountersPerHour > 0)) {
        throw new Error(`Unexpected evergreen_dragon WASM sim result: ${JSON.stringify(evergreenRes)}`);
    }

    // Verify buildSimPlayerDto extracts WASM { raw, buffs }, 0-indexed 5-slot abilities, belt, talismans, and comDrop integer level
    const prevCachedIcd = state.cachedInitClientData;
    state.cachedInitClientData = realFullGameData;
    const eqSnap = {
        characterSkills: [{ skillHrid: "/skills/melee", level: 100 }],
        characterItems: [
            { itemHrid: "/items/dragon_belt", enhancementLevel: 10, count: 1, itemLocationHrid: "/item_locations/belt" },
            { itemHrid: "/items/holy_sword", enhancementLevel: 10, count: 1, itemLocationHrid: "/item_locations/main_hand" },
        ],
        combatUnit: {
            combatAbilities: [
                { abilityHrid: "/abilities/cleave", level: 80, slotNumber: 1 },
            ],
        },
        characterTalismanMap: {
            "501": { id: 501, slotIndex: 1, talismanTypeHrid: "/talisman_types/combat", modifiers: [{ hrid: "/talisman_modifiers/attack_speed", grade: 5 }] },
            "502": { id: 502, slotIndex: 0, talismanTypeHrid: "/talisman_types/combat", modifiers: [{ hrid: "/talisman_modifiers/armor", grade: 5 }] },
        },
        characterLoadoutMap: {
            "99": {
                id: 99,
                name: "DragonSet",
                useExactEnhancement: true,
                wearableMap: {
                    "/item_locations/belt": "0::/item_locations/belt::/items/dragon_belt::8",
                },
                talismanIdMap: { "1": 502 },
                foodItemHrids: [],
                drinkItemHrids: [],
                abilityMap: { "2": "/abilities/cleave" },
            },
        },
        communityActionTypeBuffsDict: {
            "/action_types/combat": [{
                uniqueHrid: "/buff_uniques/combat_community_buff",
                typeHrid: "/buff_types/combat_drop_quantity",
                flatBoost: 0.2,
                flatBoostLevelBonus: 0.095,
                ratioBoost: 0,
                ratioBoostLevelBonus: 0,
            }],
        },
    };
    const eqDtoBuilt = api.buildSimPlayerDto("__equipped__", eqSnap, {}, realFullGameData);
    const loDtoBuilt = api.buildSimPlayerDto("99", eqSnap, {}, realFullGameData);
    state.cachedInitClientData = prevCachedIcd;
    if (eqDtoBuilt?.raw?.equipment?.["/equipment_types/belt"]?.hrid !== "/items/dragon_belt"
        || eqDtoBuilt?.raw?.abilities?.length !== 5
        || eqDtoBuilt?.raw?.abilities?.[0]?.hrid !== "/abilities/cleave"
        || eqDtoBuilt?.raw?.characterTalismans?.length !== 1
        || eqDtoBuilt.raw.characterTalismans[0].slotIndex !== 1
        || loDtoBuilt?.raw?.equipment?.["/equipment_types/belt"]?.enhancementLevel !== 8
        || loDtoBuilt?.raw?.abilities?.[1]?.hrid !== "/abilities/cleave"
        || loDtoBuilt?.raw?.characterTalismans?.length !== 1
        || loDtoBuilt.raw.characterTalismans[0].modifiers?.[0]?.hrid !== "/talisman_modifiers/armor") {
        throw new Error(`WASM DTO extraction failed: eq=${JSON.stringify(eqDtoBuilt?.raw)}, lo=${JSON.stringify(loDtoBuilt?.raw)}`);
    }
    const comDropEntry = eqDtoBuilt?.buffs?.find((b) => b.key === "comDrop");
    if (comDropEntry?.value !== 20) {
        throw new Error(`Expected comDrop fallback integer level 20 (for 0.295), got ${JSON.stringify(comDropEntry)}`);
    }
    if (api.computeOptimalSimWorkerCount(12) < 2) {
        throw new Error("Expected computeOptimalSimWorkerCount >= 2");
    }
    console.log(
        `  [PASS CHECK] Live Rust/WASM Engine (Dragon Planet 24h in ${tDragonMs.toFixed(1)}ms EPH=${dragonRes.encountersPerHour.toFixed(1)}, Evergreen EPH=${evergreenRes.encountersPerHour.toFixed(1)}) + Belt/Talismans/0-idx Abilities/comDrop=20`
    );
}

// 14. Multi-loadout pickBestLoadoutResult verification
{
    const candA = {
        sourceId: "dying",
        sourceName: "玻璃大炮",
        encountersPerHour: 500,
        deathsPerHour: 1.5,
        dropQtyPct: 20,
        dropRatePct: 10,
        actualConsumables: [],
    };
    const candB = {
        sourceId: "expensive",
        sourceName: "高耗饮品套",
        encountersPerHour: 220,
        deathsPerHour: 0,
        dropQtyPct: 20,
        dropRatePct: 10,
        // mockUnitSec ultra_alchemy_tea = 180s -> 12/h = 2160s extra -> effectiveHour=5760 -> score = 5760/(220*1.32) = 19.83
        actualConsumables: [{ itemHrid: "/items/ultra_alchemy_tea", perHour: 12 }],
    };
    const candC = {
        sourceId: "efficient",
        sourceName: "低耗铁牛套",
        encountersPerHour: 200,
        deathsPerHour: 0,
        dropQtyPct: 20,
        dropRatePct: 10,
        // mockUnitSec artisan_tea = 18s -> 12/h = 216s extra -> effectiveHour=3816 -> score = 3816/(200*1.32) = 14.45 (wins ironcow_time!)
        actualConsumables: [{ itemHrid: "/items/artisan_tea", perHour: 12 }],
    };

    const pickIC = api.pickBestLoadoutResult([candA, candB, candC], "ironcow_time", 0);
    if (!pickIC.winner || pickIC.winner.sourceId !== "efficient") {
        throw new Error(`Expected 'efficient' in ironcow_time mode, got ${pickIC.winner?.sourceId}`);
    }
    const pickEph = api.pickBestLoadoutResult([candA, candB, candC], "eph", 0);
    if (!pickEph.winner || pickEph.winner.sourceId !== "expensive") {
        throw new Error(`Expected 'expensive' in eph mode, got ${pickEph.winner?.sourceId}`);
    }
    const pickUnsafe = api.pickBestLoadoutResult([candA], "ironcow_time", 0);
    if (!pickUnsafe.allUnsafe || pickUnsafe.winner !== null) {
        throw new Error("Expected allUnsafe=true when all loadouts exceed maxDeathsPerHour");
    }
    console.log("  [PASS CHECK] Multi-loadout pickBestLoadoutResult (ironcow_time vs eph vs death guard)");
}

// 15. Verify Combat Simulator bundle wiring
for (const marker of [
    "state.createSharedWasmCombatWorker = () => makeWorker()",
    "if (data.ictimePlusZone)",
    "initCombatSimWsHook()",
    "pickBestLoadoutResult",
    "runCombatSimForZones",
    "destroyCombatSimWorkerPool",
    '"guildActionTypeBuffsDict"',
    "normalizeCombatZoneEntry",
    "applySimTierWinnerToZone",
    "computeZoneBestDropsForParty1",
    "getDungeonTimeCatalog().combatDrops.has(itemHrid)",
    "chestKeyHrid",
    "bindImeDebouncedInput",
    "wrapClearableSearchInput",
    "getCombatZonesGroupedByPlanet",
    "useLabyrinthPhiloRoute: false",
    "labyrinthRunsPerStone",
    "ictimeMirrorUseLabyrinthPhilo",
    "FLATTENED_CATALYST_OPTIONS",
]) {
    if (!src.includes(marker)) {
        throw new Error(`Missing combat sim bundle hook: ${marker}`);
    }
}

// 16. Multi-party (1P/2P/3P) + Simultaneous T0-T5 + Global-Minimum Drop Pricing
{
    api.combatEphState.loadedCharId = 0;

    // 16a. Legacy flat schema migration
    const mig1p = api.normalizeCombatZoneEntry(
        { eph: 200, tier: 2, partySize: 1, consumables: [{ itemHrid: "/items/artisan_tea", perHour: 12 }] },
        3
    );
    if (mig1p.parties["1"]?.activeTier !== 2 || mig1p.parties["1"]?.tiers?.["2"]?.eph !== 200 || mig1p.parties["2"]) {
        throw new Error(`1P legacy migration failed: ${JSON.stringify(mig1p)}`);
    }
    const mig3p = api.normalizeCombatZoneEntry({ eph: 450, tier: 3, partySize: 3 }, 3);
    if (mig3p.parties["3"]?.eph !== 450 || mig3p.parties["3"]?.tier !== 3 || Object.keys(mig3p.parties["1"].tiers).length !== 0) {
        throw new Error(`3P legacy migration failed: ${JSON.stringify(mig3p)}`);
    }

    // 16b. 2P & 3P immutability under applySimTierWinnerToZone across T0..T5
    const testPlanetHrid = "/actions/combat/test_multi_planet";
    const testMobHrid = "/combat_monsters/test_multi_mob";
    state.actionDetailMap[testPlanetHrid] = {
        hrid: testPlanetHrid,
        name: "Test Multi Planet",
        type: "/action_types/combat",
        maxDifficulty: 5,
        maxPartySize: 3,
        combatZoneInfo: {
            fightInfo: {
                randomSpawnInfo: {
                    maxSpawnCount: 1,
                    maxTotalStrength: 1,
                    spawns: [{ combatMonsterHrid: testMobHrid, rate: 1, strength: 1 }],
                },
                bossSpawns: [],
            },
        },
    };
    state.cachedInitClientData.combatMonsterDetailMap = {
        ...(state.cachedInitClientData.combatMonsterDetailMap || {}),
        [testMobHrid]: {
            hrid: testMobHrid,
            dropTable: [
                { itemHrid: "/items/test_drop_a", dropRate: 0.5, dropRatePerDifficultyTier: 0, minCount: 1, maxCount: 1, minDifficultyTier: 0 },
                { itemHrid: "/items/test_drop_b", dropRate: 0.2, dropRatePerDifficultyTier: 0.1, minCount: 1, maxCount: 1, minDifficultyTier: 2 },
                { itemHrid: "/items/test_drop_c", dropRate: 0.4, dropRatePerDifficultyTier: 0, minCount: 1, maxCount: 1, minDifficultyTier: 4 },
                { itemHrid: "/items/blue_key_fragment", dropRate: 0.25, dropRatePerDifficultyTier: 0, minCount: 1, maxCount: 1, minDifficultyTier: 0 },
            ],
            rareDropTable: [],
        },
    };

    api.combatEphState.zones = {
        [testPlanetHrid]: {
            parties: {
                "1": { tiers: {}, activeTier: 0 },
                "2": { eph: 300, tier: 1, consumables: [{ itemHrid: "/items/artisan_tea", perHour: 12 }] },
                "3": { eph: 450, tier: 4, consumables: null },
            },
        },
    };
    const snap2p = JSON.stringify(api.combatEphState.zones[testPlanetHrid].parties["2"]);
    const snap3p = JSON.stringify(api.combatEphState.zones[testPlanetHrid].parties["3"]);

    const tierEphs = { 0: 500, 1: 350, 2: 200, 3: 220, 4: 100 }; // T5 will be unsafe
    for (let t = 0; t <= 4; t += 1) {
        const out = api.applySimTierWinnerToZone(
            testPlanetHrid,
            3,
            t,
            {
                winner: {
                    sourceId: `lo_${t}`,
                    sourceName: `配装T${t}`,
                    encountersPerHour: tierEphs[t],
                    deathsPerHour: 0,
                    dropRatePct: 0,
                    dropQtyPct: 0,
                    rareFindPct: 0,
                    effectiveHourSec: 3600,
                    ironCowScore: 3600 / tierEphs[t],
                    actualConsumables: [],
                },
                allUnsafe: false,
                lowestDeath: null,
                ranked: [],
            },
            24,
            "ironcow_time"
        );
        if (out !== "updated") throw new Error(`Expected updated for T${t}`);
    }
    const outT5 = api.applySimTierWinnerToZone(
        testPlanetHrid,
        3,
        5,
        { winner: null, allUnsafe: true, lowestDeath: { sourceName: "配装T4", deathsPerHour: 1.5 }, ranked: [] },
        24,
        "ironcow_time"
    );
    if (outT5 !== "unsafe") throw new Error("Expected unsafe for T5");

    if (
        JSON.stringify(api.combatEphState.zones[testPlanetHrid].parties["2"]) !== snap2p ||
        JSON.stringify(api.combatEphState.zones[testPlanetHrid].parties["3"]) !== snap3p
    ) {
        throw new Error("2P or 3P manual slots were mutated by applySimTierWinnerToZone!");
    }

    // 16c. Global-minimum drop pricing across 1P(T0-T5) + 2P + 3P
    state.combatDropPlanMapCache = null;
    const dropMap = api.getCombatDropTimeMap();
    const pA = dropMap.get("/items/test_drop_a");
    const pB = dropMap.get("/items/test_drop_b");
    const pC = dropMap.get("/items/test_drop_c");
    if (!pA || pA.partySize !== 1 || pA.tier !== 0) {
        throw new Error(`Expected test_drop_a via 1P T0, got ${JSON.stringify(pA)}`);
    }
    assertClose("Drop A min seconds (1P T0)", pA.secondsPerItem, 3600 / 250, 1e-6);

    if (!pB || pB.partySize !== 1 || pB.tier !== 3) {
        throw new Error(`Expected test_drop_b via 1P T3, got ${JSON.stringify(pB)}`);
    }
    assertClose("Drop B min seconds (1P T3)", pB.secondsPerItem, 3600 / 143, 1e-6);

    if (!pC || pC.partySize !== 3 || pC.tier !== 4) {
        throw new Error(`Expected test_drop_c via manual 3P T4, got ${JSON.stringify(pC)}`);
    }
    assertClose("Drop C min seconds (3P T4)", pC.secondsPerItem, 3600 / 84, 1e-6);

    const fragPlan = api.getCombatZoneDropTimePlan("/items/blue_key_fragment");
    if (!fragPlan || fragPlan.partySize !== 1 || fragPlan.tier !== 0) {
        throw new Error(`Expected blue_key_fragment combat drop plan via 1P T0, got ${JSON.stringify(fragPlan)}`);
    }
    assertClose("Key fragment min seconds (1P T0)", fragPlan.secondsPerItem, 3600 / (500 * 0.25), 1e-6);

    console.log("  [PASS CHECK] Multi-party (1P/2P/3P) + Simultaneous T0-T5 + Global-Minimum Drop Pricing");

    // 17. Planet grouping, 59 Chinese combat zone names (incl. Dragon Planet), 2-option death limit normalization, & i18n parser
    state.actionDetailMap = realActionDetailMap;
    state.localizedActionNameMap = new Map();
    state.localizedMonsterNameMap = new Map();
    const allZonesReal = api.getAllNonDungeonCombatZones();
    if (allZonesReal.length !== 59) {
        throw new Error(`Expected 59 real non-dungeon combat zones, got ${allZonesReal.length}`);
    }
    const missingZh = allZonesReal.filter((z) => !api.COMBAT_ZONE_ZH_NAMES[z.hrid] || !/[\u4e00-\u9fff]/.test(z.displayName));
    if (missingZh.length > 0) {
        throw new Error(`Missing Chinese combat zone names for: ${missingZh.map((z) => z.hrid).join(", ")}`);
    }
    const groupedReal = api.getCombatZonesGroupedByPlanet(allZonesReal);
    if (groupedReal.groups.length !== 12 || groupedReal.orphans.length !== 0) {
        throw new Error(`Expected 12 planet groups and 0 orphans, got groups=${groupedReal.groups.length}, orphans=${groupedReal.orphans.length}`);
    }
    const totalGroupedSolos = groupedReal.groups.reduce((s, g) => s + g.children.length, 0);
    if (totalGroupedSolos !== 47) {
        throw new Error(`Expected 47 grouped solo monsters across 12 planets, got ${totalGroupedSolos}`);
    }

    // Verify simMaxDeathsPerHour normalization (only 0 and 1)
    for (const [rawVal, expVal] of [[0, 0], [0.1, 1], [0.5, 1], [1, 1]]) {
        api.combatEphState.loadedCharId = null;
        globalThis.localStorage = {
            getItem: () => JSON.stringify({ simMaxDeathsPerHour: rawVal }),
            setItem: () => {},
        };
        api.loadCombatEphConfig();
        if (api.combatEphState.simMaxDeathsPerHour !== expVal) {
            throw new Error(`simMaxDeathsPerHour(${rawVal}) expected ${expVal}, got ${api.combatEphState.simMaxDeathsPerHour}`);
        }
    }
    delete globalThis.localStorage;

    // Verify bundle loadChineseNames extracts items, combat actions & monsters from i18n zh resource bundle
    const loadZhBlock = extract("async function loadChineseNames(i18n)", "    function getLocalizedItemName(");
    const mockI18nState = {
        translationLoadStarted: false,
        isShutDown: false,
        localizedItemNameMap: new Map(),
        localizedActionNameMap: new Map(),
        localizedMonsterNameMap: new Map(),
        itemTooltipDataCache: new Map(),
        timeCalculatorContainer: null,
        detailPanel: null,
    };
    const loadZhFn = new Function(
        "state", "refreshOpenTooltips",
        `let _cachedCombatZonesRef = null;\n${loadZhBlock}\nreturn loadChineseNames;`
    )(mockI18nState, () => {});
    await loadZhFn({
        getResourceBundle: () => ({
            itemNames: { "/items/cheese": "奶酪" },
            actionNames: { "/actions/combat/rat": "老杰瑞" },
            combatMonsterNames: { "/monsters/frog": "绿青蛙" },
        }),
    });
    if (
        mockI18nState.localizedItemNameMap.get("/items/cheese") !== "奶酪"
        || mockI18nState.localizedActionNameMap.get("/actions/combat/rat") !== "老杰瑞"
        || mockI18nState.localizedMonsterNameMap.get("/monsters/frog") !== "绿青蛙"
    ) {
        throw new Error(`loadChineseNames combat i18n failed`);
    }

    // Verify live i18n takes priority over static COMBAT_ZONE_ZH_NAMES fallback
    state.localizedActionNameMap.set("/actions/combat/rat", "官方杰瑞");
    state.actionDetailMap = { ...state.actionDetailMap };
    const refreshedZones = api.getAllNonDungeonCombatZones();
    const liveRat = refreshedZones.find((z) => z.hrid === "/actions/combat/rat");
    if (liveRat?.displayName !== "官方杰瑞") {
        throw new Error(`Expected live i18n priority for rat, got ${liveRat?.displayName}`);
    }

    console.log("  [PASS CHECK] Planet grouping (12/47/0 orphans), 59 Chinese zone names, 2-option death limit, & i18n parser");

    // 18. Lucky Coffee + Community Buff (Auto-Sim & Manual) + Death-Limit Pruning
    {
        // 18a. getCombatSimExtraBuffs handles Map/Dict fallback, non-empty shadowing, and flatBoostLevelBonus folding
        const extraFromMap = api.getCombatSimExtraBuffs(
            {
                communityActionTypeBuffsDict: { "/action_types/combat": [] }, // empty should not shadow state
            },
            {
                communityActionTypeBuffsMap: new Map([[
                    "/action_types/combat",
                    [{
                        uniqueHrid: "/buff_uniques/combat_community_buff",
                        typeHrid: "/buff_types/combat_drop_quantity",
                        flatBoost: 0.2,
                        flatBoostLevelBonus: 0.095,
                        ratioBoost: 0,
                        ratioBoostLevelBonus: 0,
                    }],
                ]]),
            }
        );
        if (extraFromMap.length !== 1) {
            throw new Error(`Expected 1 community buff from Map, got ${JSON.stringify(extraFromMap)}`);
        }
        assertClose("getCombatSimExtraBuffs folded flatBoost", extraFromMap[0].flatBoost, 0.295, 1e-6);

        // 18b. Live Rust/WASM worker verifies Lucky Coffee (with Guzzling Pouch +10) + Community Buff (level 20 => +29.5%)
        const luckyTriggers = realFullGameData.itemDetailMap["/items/lucky_coffee"].consumableDetail.defaultCombatTriggers;
        const r18 = await runWasmWorkerJob({
            zoneHrid: "/actions/combat/fly",
            difficultyTier: 0,
            hours: 24,
            playerDto: {
                raw: {
                    staminaLevel: 90, intelligenceLevel: 90, attackLevel: 95, meleeLevel: 95, defenseLevel: 95, rangedLevel: 90, magicLevel: 90,
                    equipment: {
                        "/equipment_types/main_hand": { hrid: "/items/holy_sword", enhancementLevel: 10 },
                        "/equipment_types/pouch": { hrid: "/items/guzzling_pouch", enhancementLevel: 10 },
                    },
                    characterTalismans: [],
                    food: [null, null, null],
                    drinks: [{ hrid: "/items/lucky_coffee", triggers: luckyTriggers }, null, null],
                    abilities: [null, null, null, null, null],
                    houseRooms: {},
                    achievements: {},
                    guildCombatBuffs: [],
                },
                buffs: [
                    { key: "comDrop", value: 20, end: Date.now() + 86400e3 },
                ],
            },
        });
        assertClose("Live WASM Lucky Coffee + Pouch+10 dropRatePct", r18.dropRatePct, 16.935, 0.05);
        assertClose("Live WASM Community Buff (Lv20) dropQtyPct", r18.dropQtyPct, 29.5, 0.05);

        // 18c. Manual 1P/2P/3P auto-applies Community Buff & Lucky Coffee when manual overrides are 0
        const prevItemMap = state.itemDetailMap;
        const prevActionMap = state.actionDetailMap;
        const prevComBuffs = state.communityActionTypeBuffsDict;
        const prevMonsters = state.cachedInitClientData.combatMonsterDetailMap;
        const prevCharItems = state.characterItems;
        const prevMultTable = state.enhancementLevelTotalBonusMultiplierTable;
        try {
            state.itemDetailMap = realFullGameData.itemDetailMap;
            state.actionDetailMap = realFullGameData.actionDetailMap;
            state.cachedInitClientData.combatMonsterDetailMap = realFullGameData.combatMonsterDetailMap;
            state.enhancementLevelTotalBonusMultiplierTable = realFullGameData.enhancementLevelTotalBonusMultiplierTable;
            state.characterItems = []; // no pouch => conc = 1
            state.communityActionTypeBuffsDict = {
                "/action_types/combat": [{
                    uniqueHrid: "/buff_uniques/combat_community_buff",
                    typeHrid: "/buff_types/combat_drop_quantity",
                    flatBoost: 0.2,
                    flatBoostLevelBonus: 0.095,
                    ratioBoost: 0,
                    ratioBoostLevelBonus: 0,
                }],
            };
            api.combatEphState.combatDropRatePct = 0;
            api.combatEphState.combatDropQtyPct = 0;
            api.combatEphState.combatRareFindPct = 0;
            const consWithLucky = [{ itemHrid: "/items/lucky_coffee", perHour: 12 }];
            const autoB = api.getLiveAutoCombatDropBuffs(consWithLucky);
            assertClose("Manual Auto-Buff Lucky Coffee dropRatePct", autoB.dropRatePct, 15, 1e-4);
            assertClose("Manual Auto-Buff Community dropQtyPct", autoB.dropQtyPct, 29.5, 1e-4);

            const ratAction = state.actionDetailMap["/actions/combat/rat"];
            const targetDrop = "/items/wheat"; // base dropRate=0.3 on /monsters/rat (< 0.8)
            const dphAuto = api.computeZoneExpectedDropsPerHour(ratAction, {
                eph: 100, tier: 0, partySize: 1, consumables: consWithLucky,
            });
            const dphNone = api.computeZoneExpectedDropsPerHour(ratAction, {
                eph: 100, tier: 0, partySize: 1, consumables: [],
            });
            const ratioAutoVsZeroCom = dphAuto.get(targetDrop) / dphNone.get(targetDrop);
            // Both have +29.5% qty; auto has +15% dropRate while none has +0% dropRate -> ratio = 1.15
            assertClose("Rat[wheat] Lucky Coffee 15% ratio", ratioAutoVsZeroCom, 1.15, 1e-4);

            // Manual override (> 0) overrides without double-counting
            api.combatEphState.combatDropQtyPct = 20;
            const dphManualQty = api.computeZoneExpectedDropsPerHour(ratAction, {
                eph: 100, tier: 0, partySize: 1, consumables: [],
            });
            assertClose("Manual override 20% vs auto 29.5% ratio", dphManualQty.get(targetDrop) / dphNone.get(targetDrop), 1.2 / 1.295, 1e-4);
        } finally {
            state.itemDetailMap = prevItemMap;
            state.actionDetailMap = prevActionMap;
            state.communityActionTypeBuffsDict = prevComBuffs;
            state.cachedInitClientData.combatMonsterDetailMap = prevMonsters;
            state.characterItems = prevCharItems;
            state.enhancementLevelTotalBonusMultiplierTable = prevMultTable;
            api.combatEphState.combatDropRatePct = 0;
            api.combatEphState.combatDropQtyPct = 0;
            api.combatEphState.combatRareFindPct = 0;
        }

        // 18d. Death-limit pruning checks (limit=0 and limit=1)
        const pruneCases = [
            [{ encounters: 100, deathsPerHour: 0 }, 0, false],
            [{ encounters: 100, deathsPerHour: 0.05 }, 0, true],
            [{ encounters: 0, deathsPerHour: 0 }, 0, true],
            [{ encounters: 100, deathsPerHour: 0.5 }, 1, false],
            [{ encounters: 100, deathsPerHour: 1.0 }, 1, true],
            [{ encounters: 100, deathsPerHour: 1.5 }, 1, true],
            [{ error: "sim err", encounters: 0, deathsPerHour: Infinity }, 1, false],
        ];
        for (const [resObj, lim, expPrune] of pruneCases) {
            const got = api.shouldPruneHigherTiers(resObj, lim);
            if (got !== expPrune) {
                throw new Error(`shouldPruneHigherTiers(${JSON.stringify(resObj)}, ${lim}) expected ${expPrune}, got ${got}`);
            }
        }

        console.log("  [PASS CHECK] Lucky Coffee + Community Buff (Auto-Sim & Manual) + Death-Limit Pruning");
    }

    // 19. Labyrinth Philosopher's Stone Route Toggle (default OFF -> transmute_fallback) + labyrinthRunsPerStone
    {
        const fixedTransmuteFnBlock = extract(
            "function getFixedTransmutePlan(itemHrid, stack = new Set()) {",
            "function getFixedAttachedRareTooltipPlan("
        );
        const test19State = {
            calculationScopeDepth: 1,
            assumedMaterialSeconds: null,
            actionDetailMap: {
                "/actions/alchemy/transmute": { hrid: "/actions/alchemy/transmute", baseTimeCost: 20e9 },
                "/actions/tailoring/gatherer_cape_refined": realFullGameData.actionDetailMap["/actions/tailoring/gatherer_cape_refined"],
            },
            itemDetailMap: realFullGameData.itemDetailMap,
            fixedTransmutePlanCache: new Map(),
            itemFailureReasonCache: new Map(),
            itemTooltipDataCache: new Map(),
            mirrorSettings: { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: false },
        };
        const getPlan19 = new Function(
            "state", "isZh", "MIRROR_OF_PROTECTION_HRID", "FIXED_TRANSMUTE_SOURCE_RULES",
            "STAR_FRAGMENT_HRID", "GEM_FRAGMENT_ITEM_HRIDS",
            "getMirrorTimeSettings", "getPhilosophersStoneTransmuteFallbackPlan", "getGemTransmuteSolution",
            "runCalculationRequest", "getDependencyFailureReason", "isRecursiveDependencyFailureReason",
            "getActionSummary", "getAlchemyTransmuteSuccessChance", "getAlchemyDecomposeEfficiencyFraction",
            "calculateItemSeconds", "itemDependsOnCurrentRecipe", "getLocalizedItemName",
            "findActionForItem", "getDisplayOutputCountPerAction", "getLabyrinthRefinementTimeInfo",
            `${fixedTransmuteFnBlock}\nreturn getFixedTransmutePlan;`
        )(
            test19State,
            true,
            "/items/mirror_of_protection",
            {
                "/items/philosophers_stone": {
                    sourceItemHrid: "/items/gatherer_cape_refined",
                    actionHrid: "/actions/alchemy/transmute",
                    catalystItemHrid: "/items/prime_catalyst",
                },
            },
            "/items/star_fragment",
            new Set(),
            () => test19State.mirrorSettings,
            () => ({ routeKind: "transmute_fallback", itemHrid: "/items/fluffy_red_hat", itemName: "Fluffy Red Hat", totalSeconds: 120000 }),
            () => null,
            (_k, fn) => fn(),
            (h) => `missing ${h}`,
            () => false,
            () => ({ seconds: 10, conservationFraction: 0, teaBuffs: { durationSeconds: 300, activeTeas: [], lessResourceFraction: 0 } }),
            () => 0.625,
            () => 0,
            (h) => (h === "/items/gatherer_cape_refined" ? 80000 : (h === "/items/prime_catalyst" ? 1800 : 0)),
            () => false,
            (h) => h,
            () => null,
            () => 1,
            () => ({ refinementShardCount: 16.875 })
        );

        // 19a. Toggle OFF (default) with 5h / 12F configured still takes transmute_fallback
        const offPlan = getPlan19("/items/philosophers_stone");
        if (offPlan?.routeKind !== "transmute_fallback") {
            throw new Error(`Expected transmute_fallback when useLabyrinthPhiloRoute=false, got ${JSON.stringify(offPlan)}`);
        }

        // 19b. Toggle ON uses Labyrinth route and computes exact runs per Philosopher's Stone
        test19State.fixedTransmutePlanCache.clear();
        test19State.mirrorSettings = { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: true };
        const onPlan = getPlan19("/items/philosophers_stone");
        if (onPlan?.routeKind !== "labyrinth") {
            throw new Error(`Expected labyrinth route when useLabyrinthPhiloRoute=true, got ${JSON.stringify(onPlan)}`);
        }
        assertClose("Labyrinth netCapesPerStone (p=0.625)", onPlan.netCapesPerStone, 7, 1e-6);
        assertClose("Labyrinth runsPerStone (5h/F12, 16.875 shards/run)", onPlan.labyrinthRunsPerStone, 700 / 16.875, 1e-4);

        console.log("  [PASS CHECK] Labyrinth Philo route switch (default OFF -> transmute) + runsPerStone");
    }

    // 20. Rare Chain panel refactor: single-language, 9 fixed + custom, tucked targets, flattened catalysts
    {
        const visibleDefs = api.RARE_TRANSMUTE_CHAIN_DEFS.filter((d) => !d.hiddenInPanel);
        const expectedIds = [
            "sunstone",
            "guzzling_energy",
            "prime_catalyst",
            "butter_of_proficiency",
            "thread_of_expertise",
            "branch_of_insight",
            "mirror_of_protection",
            "shard_of_protection",
            "philosophers_stone",
            "custom",
        ];
        const gotIds = visibleDefs.map((d) => d.id);
        if (JSON.stringify(gotIds) !== JSON.stringify(expectedIds)) {
            throw new Error(`Expected visible chain IDs ${JSON.stringify(expectedIds)}, got ${JSON.stringify(gotIds)}`);
        }
        for (const d of visibleDefs) {
            if (/[()A-Za-z]/.test(d.labelZh)) {
                throw new Error(`Expected pure Chinese labelZh without bilingual parens, got "${d.labelZh}"`);
            }
        }
        const glutDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "gluttonous_energy");
        if (!glutDef?.hiddenInPanel || !glutDef?.tooltipPriced) {
            throw new Error(`gluttonous_energy should stay hiddenInPanel + tooltipPriced: ${JSON.stringify(glutDef)}`);
        }

        // Verify tucked-away targets work cleanly under "custom" with preset recycle loops
        const customDef = visibleDefs.find((d) => d.id === "custom");
        for (const tuckedHrid of ["/items/gluttonous_energy", "/items/crushed_sunstone", "/items/crushed_philosophers_stone"]) {
            const topo = api.resolveRareChainTopology(customDef, tuckedHrid);
            if (!topo.sources.length) throw new Error(`No sources discovered for custom target ${tuckedHrid}`);
            const solved = api.solveTransmuteMarkovChain({
                targetHrids: topo.targets,
                activeHrids: topo.defaultRecycleSet,
                sourceHrids: topo.sources,
                actionSummary: { seconds: 10, effectiveLevel: 85, alchemySuccessFraction: 0.05, successRateFraction: 0 },
                catalystItemHrid: "/items/catalyst_of_transmutation",
            });
            const hasValid = topo.sources.some((h) => (solved.unitStats.get(h)?.expectedTarget || 0) > 0);
            if (!hasValid) throw new Error(`Invalid custom chain solve for ${tuckedHrid}`);
        }

        if (src.includes("catSelect") || src.includes("${zhName} (${enName})")) {
            throw new Error("Removed catalyst dropdown or bilingual select option still present in bundle");
        }
        console.log("  [PASS CHECK] Rare Chain UI refactor (single-language, 9 fixed + custom, flattened catalysts)");
    }
}

// 21. Verify unconfigured combat/special materials are priced as infinite (null / ∞) instead of 0s
{
    for (const forbidden of ["按 0s 计", "[战斗料0s]", "战斗掉落按 0s 计", "0s（未计战斗掉落）"]) {
        if (src.includes(forbidden)) {
            throw new Error(`Bundle still contains obsolete 0s pricing text: ${forbidden}`);
        }
    }
    for (const required of [
        'if (itemHrid === "/items/coin" || itemHrid === LABYRINTH_ESSENCE_HRID)',
        "未配置战斗/特殊来源（按 ∞ 无限时间计）",
        "if (LIFESKILL_CAPE_ITEM_HRIDS.has(itemHrid))",
        "isIntentionalZeroTimeItem",
    ]) {
        if (!src.includes(required)) {
            throw new Error(`Missing expected infinite-time pricing hook in bundle: ${required}`);
        }
    }

    const calcFnBlock = extract("function calculateItemSeconds(itemHrid, stack = new Set(), grossGathering = false)", "    function formatSignedPercent");
    let mockCombatDropSec = null;
    let mockDragonFragSec = null;
    let mockCombatTransmutePlan = null;
    const test21DungeonCatalog = {
        combatDrops: new Set(["/items/dragon_key_fragment"]),
        materials: new Set(),
        relatedItems: new Set(),
    };
    const test21Actions = new Map([
        ["/items/test_gobo_hat", {
            hrid: "/actions/tailoring/test_gobo_hat",
            type: "/action_types/tailoring",
            baseTimeCost: 10e9,
            inputItems: [
                { itemHrid: "/items/gobo_rag", count: 2 },
                { itemHrid: "/items/coin", count: 1000 },
            ],
            outputItems: [{ itemHrid: "/items/test_gobo_hat", count: 1 }],
        }],
    ]);
    const test21State = {
        calculationScopeDepth: 1,
        assumedMaterialSeconds: null,
        itemFailureReasonCache: new Map(),
        itemTimeCache: new Map(),
        activeItemSolveSet: new Set(),
        cyclicSolveDepth: 0,
        processingOffsetsCache: new Map(),
        itemDetailMap: {
            "/items/gobo_rag": { name: "Gobo Rag" },
            "/items/dragon_key_fragment": { name: "Dragon Key Fragment" },
            "/items/test_gobo_hat": { name: "Test Gobo Hat" },
            "/items/coin": { name: "Coin" },
            "/items/labyrinth_essence": { name: "Labyrinth Essence" },
            "/items/gobo_essence": { name: "Gobo Essence" },
        },
    };
    const calcItemSeconds21 = new Function(
        "state", "isZh", "runCalculationRequest", "isTraineeCharm",
        "MIRROR_TIME_SOURCE_ITEM_HRIDS", "getLabyrinthRefinementTimeInfo",
        "ZERO_TIME_COMBAT_ESSENCE_HRIDS", "isMissingDerivedRuntimeState", "ensureRuntimeStateFresh",
        "CRATE_MIRROR_SOURCE_HRIDS", "getCrateMirrorPlan",
        "STAR_FRAGMENT_HRID", "getStarFragmentTimePlan",
        "PROTECTION_SHARD_HRID", "getProtectionShardTimePlan",
        "SUNSTONE_HRID", "SUNSTONE_EQUIVALENT_GEM_HRIDS", "getGemTransmuteTimePlan",
        "TASK_SHOP_VALUE_ITEM_HRIDS", "getTaskShopTimePlan",
        "LOOT_CONTAINER_HRIDS", "LABYRINTH_TOKEN_HRID", "getLabyrinthTokenTimePlan", "getLootContainerTimePlan",
        "getConfiguredTimeCalculatorEntry", "getTimeCalculatorEntrySummary",
        "getDungeonTimeCatalog", "getCombatZoneDropTimePlan",
        "isTimeCalculatorSupportedItem", "getMissingConfiguredTimeReason",
        "getGeneralShopPurchaseTimeInfo", "getGeneralShopPurchaseInfo",
        "getDungeonMaterialPlan",
        "getFixedDecomposePlan", "FIXED_DECOMPOSE_SOURCE_RULES",
        "getRareChainTimePlan", "getFixedTransmutePlan", "FIXED_TRANSMUTE_SOURCE_RULES",
        "getFixedAttachedRareTooltipPlan", "FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES",
        "getEssenceDecomposePlan", "ESSENCE_DECOMPOSE_RULES",
        "findActionForItem",
        "getCombatMaterialTransmuteTimePlan",
        "getTeaLeafTransmuteFallbackPlan",
        "LABYRINTH_ESSENCE_HRID", "getLocalizedItemName",
        "calculateProcessingPair", "getActionSummary", "PROCESSABLE_ITEM_MAP", "SPECIAL_GATHERING_BYPRODUCTS", "isProductionAction",
        "getEffectiveOutputCountPerAction", "getAdjustedInputs", "getDependencyFailureReason",
        "itemDependsOnCurrentRecipe", "getDependentTeaTimeRelation", "isRecursiveDependencyFailureReason",
        "getProcessingOutputOffsets", "isOverflowZeroTimeItem", "getGatheringByproductCredits",
        "getCombatScrollValue", "isCombatEssenceEphPricingEnabled", "GEM_ITEM_HRIDS",
        `
        function getRecipeInputSeconds(_outputItemHrid, inputItemHrid, stack) {
            return calculateItemSeconds(inputItemHrid, stack, false);
        }
        ${calcFnBlock}
        return calculateItemSeconds;
        `
    )(
        test21State,
        true,
        (_k, fn) => fn(),
        () => false,
        new Set(),
        () => null,
        new Set(["/items/gobo_essence"]),
        () => false,
        () => {},
        new Set(),
        () => null,
        "/items/star_fragment",
        () => null,
        "/items/shard_of_protection",
        () => null,
        "/items/sunstone",
        new Set(),
        () => null,
        new Set(),
        () => null,
        new Set(),
        "/items/labyrinth_token",
        () => null,
        () => null,
        () => null,
        () => ({}),
        () => test21DungeonCatalog,
        (hrid) => {
            if (hrid === "/items/gobo_rag" && mockCombatDropSec != null) {
                return { kind: "combat_zone_drop", secondsPerItem: mockCombatDropSec };
            }
            if (hrid === "/items/dragon_key_fragment" && mockDragonFragSec != null) {
                return { kind: "combat_zone_drop", secondsPerItem: mockDragonFragSec };
            }
            return null;
        },
        () => false,
        (hrid) => `missing ${hrid}`,
        () => null,
        () => null,
        () => null,
        () => null,
        {},
        () => null,
        () => null,
        {},
        () => null,
        {},
        () => null,
        {},
        (hrid) => test21Actions.get(hrid) || null,
        () => mockCombatTransmutePlan,
        () => null,
        "/items/labyrinth_essence",
        (hrid, fallback) => fallback || hrid,
        () => null,
        () => ({ seconds: 10, teaBuffs: { durationSeconds: 300, activeTeas: [] } }),
        new Map(),
        {},
        () => true,
        () => 1,
        (action) => action.inputItems,
        (hrid) => test21State.itemFailureReasonCache.get(hrid) || `missing ${hrid}`,
        () => false,
        () => null,
        () => false,
        () => [],
        () => false,
        () => [],
        () => null,
        () => false,
        new Set()
    );

    // 21a. Unconfigured combat drop returns null (infinite), never 0, and sets failure reason
    const ragUnconfigured = calcItemSeconds21("/items/gobo_rag");
    if (ragUnconfigured !== null) {
        throw new Error(`Expected unconfigured /items/gobo_rag to return null (∞), got ${ragUnconfigured}`);
    }
    if (test21State.itemTimeCache.has("/items/gobo_rag")) {
        throw new Error("Expected unconfigured /items/gobo_rag not to cache 0 in itemTimeCache");
    }
    const ragReason = test21State.itemFailureReasonCache.get("/items/gobo_rag") || "";
    if (!ragReason.includes("未配置战斗/特殊来源") || !ragReason.includes("∞")) {
        throw new Error(`Unexpected failure reason for unconfigured combat drop: ${ragReason}`);
    }

    // 21b. Crafted item depending on unconfigured combat drop also returns null (∞)
    const hatUnconfigured = calcItemSeconds21("/items/test_gobo_hat");
    if (hatUnconfigured !== null) {
        throw new Error(`Expected /items/test_gobo_hat with unconfigured ingredient to return null (∞), got ${hatUnconfigured}`);
    }

    // 21c. Exempt items (/items/coin, /items/labyrinth_essence, ZERO_TIME_COMBAT_ESSENCE_HRIDS) keep returning 0
    for (const exempt of ["/items/coin", "/items/labyrinth_essence", "/items/gobo_essence"]) {
        const val = calcItemSeconds21(exempt);
        if (val !== 0) {
            throw new Error(`Expected exempt item ${exempt} to remain 0, got ${val}`);
        }
    }

    // 21d. Configuring Combat EPH prices both the drop (120s) and the dependent crafted item (10 + 2*120 = 250s)
    mockCombatDropSec = 120;
    test21State.itemTimeCache.clear();
    test21State.itemFailureReasonCache.clear();
    const ragPriced = calcItemSeconds21("/items/gobo_rag");
    const hatPriced = calcItemSeconds21("/items/test_gobo_hat");
    assertClose("Combat drop after EPH configured (s)", ragPriced, 120, 1e-6);
    assertClose("Crafted item after combat EPH configured (s)", hatPriced, 250, 1e-6);

    console.log("  [PASS CHECK] Unconfigured combat/special materials priced as infinite (null / ∞) & exempt items preserved");

    // 22. Verify upstream ICTime v1.0.56 rebase + multiplicative catalyst & infinite-time protections
    if (!src.includes(`// @version      ${expectedVersion}`) || !src.includes(`window.__ICTIME_VERSION__ = "${expectedVersion}"`)) {
        throw new Error(`Expected version ${expectedVersion} metadata in dist/${bundleFileName}`);
    }
    for (const staleSym of ["FLAT_DUNGEON_CHEST_HRID_SET", "TIME_CALCULATOR_ITEM_HRIDS", "getItemHridFromHoveredSource", "taskTimeRefreshFrame", "LABYRINTH_SHOE_ZERO_ENHANCEMENT_MATERIAL_ITEM_HRIDS"]) {
        if (new RegExp(`\\b${staleSym}\\b`).test(src)) {
            throw new Error(`Found stale removed symbol in bundle: ${staleSym}`);
        }
    }
    for (const marker1043 of [
        "function getDungeonTimeCatalog()",
        "function getItemTeaRecommendation(",
        "function buildCombatMaterialPoolTimePlans(",
        'dragon: "巨龙"',
        "SkillAction_skillAction__",
        "queueIctimeDetailVisibilityCheck",
        "getDynamicFlatDungeonGroups",
        "REFINEMENT_SHARD_EXPECTED_COUNT_PER_CHEST = 1.725",
        "LABYRINTH_SHARDS_PER_CHEST = 1.875",
        "function* iterateGemTransmuteTimePlans()",
        '"/items/ethereal_fiber"',
        '"/actions/foraging/ethereal_radiant_fiber"',
        "function publishLiveProfile(",
        "function observeLiveProfile(",
        'const LABYRINTH_ESSENCE_HRID = "/items/labyrinth_essence"',
    ]) {
        if (!src.includes(marker1043)) {
            throw new Error(`Missing upstream v1.0.56 / merged marker in bundle: ${marker1043}`);
        }
    }
    for (const forbiddenFlat of [
        "getAlchemyTransmuteSuccessChance(sourceHrid, summary) + catalystBonus",
        "getAlchemyTransmuteSuccessChance(sourceHrid, withoutTea) + catalystBonus",
        "+ getAlchemyTransmuteCatalystSuccessBonus(",
    ]) {
        if (src.includes(forbiddenFlat)) {
            throw new Error(`Found unpatched flat catalyst addition from upstream 1.0.43: ${forbiddenFlat}`);
        }
    }

    // Unprofitable 1.0.43 combat transmute pool/plan ({ netSeconds: -12, unitSeconds: 0 }) must still price as null (∞)
    mockCombatDropSec = null;
    mockCombatTransmutePlan = { kind: "combat_material_transmute", netSeconds: -12, unitSeconds: 0 };
    test21State.itemTimeCache.clear();
    test21State.itemFailureReasonCache.clear();
    const unprofRag = calcItemSeconds21("/items/gobo_rag");
    if (unprofRag !== null) {
        throw new Error(`Expected unprofitable transmute plan (unitSeconds=0) to fall back to null (∞), got ${unprofRag}`);
    }
    mockCombatTransmutePlan = null;

    // Dynamic key fragment (dragon_key_fragment) requires Combat EPH (null without EPH, finite with EPH)
    test21State.itemTimeCache.clear();
    test21State.itemFailureReasonCache.clear();
    const dragonMissing = calcItemSeconds21("/items/dragon_key_fragment");
    if (dragonMissing !== null) {
        throw new Error(`Expected unconfigured dragon_key_fragment to return null, got ${dragonMissing}`);
    }
    mockDragonFragSec = 450;
    test21State.itemTimeCache.clear();
    test21State.itemFailureReasonCache.clear();
    const dragonPriced = calcItemSeconds21("/items/dragon_key_fragment");
    assertClose("Dynamic dragon_key_fragment with Combat EPH (s)", dragonPriced, 450, 1e-6);

    console.log("  [PASS CHECK] Upstream v1.0.43 improvements merged cleanly with mod protections");

    // 23. Verify tea leaf transmutation fallback (Combat EPH priority -> cheapest transmutation w/ bulkMultiplier=2)
    {
        for (const marker of [
            "teaLeafFallbackPlanCache",
            "computingTeaLeafFallbackSet",
            "function getTeaLeafTransmuteFallbackPlan(",
            "TEA_LEAF_ITEM_HRIDS",
        ]) {
            if (!src.includes(marker)) {
                throw new Error(`Missing tea leaf fallback bundle marker: ${marker}`);
            }
        }

        const forageItems = [
            ["/items/apple", 4],
            ["/items/blueberry", 3],
            ["/items/arabica_coffee_bean", 10],
            ["/items/orange", 6],
            ["/items/blackberry", 4],
            ["/items/robusta_coffee_bean", 12],
            ["/items/plum", 8],
            ["/items/strawberry", 6],
            ["/items/liberica_coffee_bean", 15],
            ["/items/peach", 10],
            ["/items/mooberry", 8],
            ["/items/excelsa_coffee_bean", 18],
            ["/items/dragon_fruit", 12],
            ["/items/marsberry", 10],
            ["/items/fieriosa_coffee_bean", 22],
            ["/items/star_fruit", 14],
            ["/items/spaceberry", 12],
            ["/items/spacia_coffee_bean", 26],
        ];
        const savedUnitSec = new Map();
        const savedActions = new Map();
        const savedCombatDrops = new Map();
        for (const [h, s] of forageItems) {
            savedUnitSec.set(h, mockUnitSec[h]);
            savedActions.set(h, mockActionByOutput.get(h));
            mockUnitSec[h] = s;
            mockActionByOutput.set(h, { inputItems: [] });
        }
        for (const leaf of api.TEA_LEAF_ITEM_HRIDS) {
            savedCombatDrops.set(leaf, mockCombatDropPlan.get(leaf));
            savedUnitSec.set(leaf, mockUnitSec[leaf]);
            mockCombatDropPlan.delete(leaf);
            delete mockUnitSec[leaf];
        }
        const prevCombatCache = state.combatDropPlanMapCache;
        state.combatDropPlanMapCache = mockCombatDropPlan;
        state.teaLeafFallbackPlanCache.clear();
        state.computingTeaLeafFallbackSet.clear();

        try {
            // 23a. Unconfigured emp_tea_leaf falls back to cheapest transmutation with exact bulkMultiplier=2 math
            const empPlan = api.getTeaLeafTransmuteFallbackPlan("/items/emp_tea_leaf");
            if (!empPlan || empPlan.routeKind !== "transmute_fallback" || empPlan.bulkMultiplier !== 2) {
                throw new Error(`Invalid emp_tea_leaf fallback plan: ${JSON.stringify(empPlan)}`);
            }
            const srcDetail = itemDetailMap[empPlan.sourceItemHrid];
            const drops = srcDetail.alchemyDetail.transmuteDropTable;
            const p = empPlan.successChance;
            const E = empPlan.efficiencyMultiplier;
            const bulk = empPlan.bulkMultiplier;
            const catSec = empPlan.catalystItemHrid ? (mockUnitSec[empPlan.catalystItemHrid] || 0) : 0;
            let expectedSide = 0;
            for (const d of drops) {
                if (d.itemHrid === "/items/emp_tea_leaf" || d.itemHrid === "/items/coin") continue;
                const dSec = d.itemHrid === empPlan.sourceItemHrid ? mockUnitSec[empPlan.sourceItemHrid] : mockUnitSec[d.itemHrid];
                if (!Number.isFinite(dSec) || dSec <= 0) continue;
                expectedSide += p * d.dropRate * ((d.minCount + d.maxCount) / 2) * E * dSec;
            }
            const targetDrop = drops.find((d) => d.itemHrid === "/items/emp_tea_leaf");
            const expOut = p * targetDrop.dropRate * ((targetDrop.minCount + targetDrop.maxCount) / 2) * E;
            const expectedTotal = Math.max(0, empPlan.actionSeconds + empPlan.teaSecondsTotal + catSec * p * E + mockUnitSec[empPlan.sourceItemHrid] * bulk * E - expectedSide) / expOut;
            assertClose(`emp_tea_leaf fallback exact formula (${empPlan.sourceItemHrid.split("/").pop()})`, empPlan.totalSeconds, expectedTotal, 1e-6);

            // 23b. All 6 tea leaves resolve cleanly when foraged sources are priced
            for (const leaf of api.TEA_LEAF_ITEM_HRIDS) {
                const plan = api.getTeaLeafTransmuteFallbackPlan(leaf);
                if (!plan || !Number.isFinite(plan.totalSeconds) || !(plan.totalSeconds > 0)) {
                    throw new Error(`Expected valid tea leaf fallback plan for ${leaf}, got ${JSON.stringify(plan)}`);
                }
            }

            // 23c. Combat Drop EPH always overrides tea leaf fallback
            mockCombatDropPlan.set("/items/emp_tea_leaf", { kind: "combat_zone_drop", secondsPerItem: 5 });
            state.teaLeafFallbackPlanCache.clear();
            const overridden = api.getTeaLeafTransmuteFallbackPlan("/items/emp_tea_leaf");
            if (overridden !== null) {
                throw new Error(`Expected Combat Drop EPH to take priority over fallback, got ${JSON.stringify(overridden)}`);
            }
            mockCombatDropPlan.delete("/items/emp_tea_leaf");

            // 23d. Cheap Combat-EPH-priced adjacent tea leaf (red_tea_leaf) can be used as transmute source for emp_tea_leaf
            mockCombatDropPlan.set("/items/red_tea_leaf", { kind: "combat_zone_drop", secondsPerItem: 0.5 });
            mockUnitSec["/items/red_tea_leaf"] = 0.5;
            state.teaLeafFallbackPlanCache.clear();
            const viaRedLeaf = api.getTeaLeafTransmuteFallbackPlan("/items/emp_tea_leaf");
            if (!viaRedLeaf || viaRedLeaf.sourceItemHrid !== "/items/red_tea_leaf") {
                throw new Error(`Expected cheap EPH-priced red_tea_leaf to win for emp_tea_leaf, got ${viaRedLeaf?.sourceItemHrid}`);
            }
            console.log(`  [PASS CHECK] Tea leaf transmutation fallback (6/6 leaves, exact bulk=2 math, Combat EPH priority, adjacent leaf route)`);
        } finally {
            for (const [h] of forageItems) {
                if (savedUnitSec.get(h) === undefined) delete mockUnitSec[h];
                else mockUnitSec[h] = savedUnitSec.get(h);
                if (savedActions.get(h) === undefined) mockActionByOutput.delete(h);
                else mockActionByOutput.set(h, savedActions.get(h));
            }
            for (const leaf of api.TEA_LEAF_ITEM_HRIDS) {
                const prevDrop = savedCombatDrops.get(leaf);
                if (prevDrop === undefined) mockCombatDropPlan.delete(leaf);
                else mockCombatDropPlan.set(leaf, prevDrop);
                const prevSec = savedUnitSec.get(leaf);
                if (prevSec === undefined) delete mockUnitSec[leaf];
                else mockUnitSec[leaf] = prevSec;
            }
            state.combatDropPlanMapCache = prevCombatCache;
            state.teaLeafFallbackPlanCache.clear();
            state.computingTeaLeafFallbackSet.clear();
        }
    }

    // 24. Verify v1.0.56 Labyrinth chest formula, Mirage Nebula mappings, and test-server tab/cache behavior
    {
        // 24a. buildLabyrinthRefinementTimeInfo math (1 + (floor - 6)/5 chests, 1.875 shards/chest)
        const labFnBlock = extract("function buildLabyrinthRefinementTimeInfo()", "    function getRefinedCapeTimeInfo()");
        let mockMirrorSettings = { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: true };
        const buildLabInfo = new Function(
            "getMirrorTimeSettings", "getLabyrinthConfiguredConsumableCosts", "LABYRINTH_SHARDS_PER_CHEST",
            `${labFnBlock}\nreturn buildLabyrinthRefinementTimeInfo;`
        )(() => mockMirrorSettings, () => ({ rows: [], totalSeconds: 0 }), 1.875);

        const f12 = buildLabInfo();
        if (!f12) throw new Error("Expected F12 / 5h Labyrinth info to be non-null");
        assertClose("F12 Labyrinth refinementChestCount", f12.refinementChestCount, 9, 1e-9);
        assertClose("F12 Labyrinth refinementShardCount", f12.refinementShardCount, 16.875, 1e-9);
        assertClose("F12 Labyrinth shardSeconds", f12.shardSeconds, 18000 / 16.875, 1e-6);

        mockMirrorSettings = { labyrinthHours: 5, labyrinthFloor: 7, useLabyrinthPhiloRoute: true };
        const f7 = buildLabInfo();
        if (!f7) throw new Error("Expected F7 / 5h Labyrinth info to be non-null");
        assertClose("F7 Labyrinth refinementChestCount", f7.refinementChestCount, 1, 1e-9);
        assertClose("F7 Labyrinth refinementShardCount", f7.refinementShardCount, 1.875, 1e-9);

        mockMirrorSettings = { labyrinthHours: 5, labyrinthFloor: 6, useLabyrinthPhiloRoute: true };
        const f6 = buildLabInfo();
        if (f6 !== null) throw new Error(`Expected F6 / 5h Labyrinth info to be null, got ${JSON.stringify(f6)}`);

        // 24b. Mirage Nebula / Ethereal Fiber mappings (v2.1.20 GATHERING_BYPRODUCTS)
        if (!src.includes('["/items/ethereal_fiber", "/items/ethereal_fabric"]')) {
            throw new Error("Missing PROCESSABLE_ITEM_MAP entry for ethereal_fiber -> ethereal_fabric");
        }
        if (!src.includes('"/items/ethereal_fiber": { raw: "/items/radiant_fiber", rawKey: "etherealFiberRawByproductCredit", processedKey: "etherealFiberProcessedByproductCredit" }')) {
            throw new Error("Missing GATHERING_BYPRODUCTS entry for ethereal_fiber -> radiant_fiber");
        }

        // 24c. Test-server behavior: queueTimeCalculatorRefresh allowed, saveTimeCalculatorData clears caches without writing storage or syncing
        const queueRefreshBlock = extract("function queueTimeCalculatorRefresh()", "    function getConsumableValueDetailNormalized(");
        if (queueRefreshBlock.includes("isTestServer")) {
            throw new Error("Expected queueTimeCalculatorRefresh not to bail out on isTestServer");
        }
        let testQueueRan = false;
        const queueRefreshFn = new Function(
            "state", "shouldDeferTimeCalculatorRefresh", "requestAnimationFrame", "ensureTimeCalculatorUI",
            `${queueRefreshBlock}\nreturn queueTimeCalculatorRefresh;`
        )(
            { isShutDown: false, timeCalculatorRefreshPending: false, timeCalculatorRefreshQueued: false },
            () => false,
            (cb) => cb(),
            () => { testQueueRan = true; }
        );
        queueRefreshFn();
        if (!testQueueRan) {
            throw new Error("Expected queueTimeCalculatorRefresh to run ensureTimeCalculatorUI on test server");
        }

        const saveBlock = extract("function saveTimeCalculatorData(shouldClearDerivedCaches = true)", "    function handleTimeCalculatorStorageChange(");
        let saveCleared = 0;
        let storageWrites = 0;
        let syncCalls = 0;
        const saveState = { configuredTimeCalculatorEntryMap: new Map() };
        const saveFn = new Function(
            "isTestServer", "state", "clearCaches", "localStorage", "syncLiveCalculator",
            "getCurrentCharacterId", "getTimeCalculatorStorageKey", "TIME_CALCULATOR_DEFAULT_ESSENCE_SOURCE_ITEM_HRIDS",
            "normalizeDetailPanelScalePercent", "getMirrorTimeSettings", "normalizeTimeCalculatorEntry",
            `${saveBlock}\nreturn saveTimeCalculatorData;`
        )(
            true,
            saveState,
            () => { saveCleared += 1; },
            { setItem: () => { storageWrites += 1; } },
            () => { syncCalls += 1; return Promise.resolve(); },
            () => 1,
            () => "k",
            {},
            (x) => x,
            () => ({}),
            (x) => x
        );
        saveFn(true);
        if (saveState.configuredTimeCalculatorEntryMap !== null || saveCleared !== 1 || storageWrites !== 0 || syncCalls !== 0) {
            throw new Error(`Unexpected test-server saveTimeCalculatorData behavior: map=${saveState.configuredTimeCalculatorEntryMap}, cleared=${saveCleared}, writes=${storageWrites}, sync=${syncCalls}`);
        }
        console.log("  [PASS CHECK] Upstream v1.0.56 math (F12=9 chests/16.875 shards), Mirage Nebula, & test-server protections");
    }

    // 25. Regression: prevent temporary recursive-cycle cache poisoning on Butter of Proficiency / essences / attached rares
    {
        const workerPath = path.join(__dirname, "fixtures", "shykai_src_worker.js");
        const workerLines = fs.readFileSync(workerPath, "utf8").split("\n");
        const lineA = workerLines.find((l) => l.includes('"/actions/alchemy/coinify":{"hrid"'));
        const lineI = workerLines.find((l) => l.includes('"/items/abyssal_essence":{"hrid"'));
        const lineM = workerLines.find((l) => l.includes('"/monsters/fly":{"hrid"'));
        if (!lineA || !lineI || !lineM) {
            throw new Error("Failed to locate full game data lines in test/fixtures/shykai_src_worker.js");
        }
        const am = vm.runInNewContext(lineA.replace(/^.*?=\s*/, ""));
        const im = vm.runInNewContext(lineI.replace(/^.*?=\s*/, ""));
        const mm = vm.runInNewContext(lineM.replace(/^.*?=\s*/, ""));
        // Strip tea leaf drops so all 6 tea leaves must resolve via getTeaLeafTransmuteFallbackPlan
        for (const m of Object.values(mm)) {
            if (m.dropTable) m.dropTable = m.dropTable.filter((d) => !d.itemHrid.endsWith("_tea_leaf"));
            if (m.rareDropTable) m.rareDropTable = m.rareDropTable.filter((d) => !d.itemHrid.endsWith("_tea_leaf"));
        }
        const shopMap = {
            "/shop_items/cheese_sword": { hrid: "/shop_items/cheese_sword", itemHrid: "/items/cheese_sword", category: "/shop_categories/general", costs: [{ itemHrid: "/items/coin", count: 500 }] },
            "/shop_items/wooden_bow": { hrid: "/shop_items/wooden_bow", itemHrid: "/items/wooden_bow", category: "/shop_categories/general", costs: [{ itemHrid: "/items/coin", count: 500 }] },
        };
        const prefixMatch = src.match(/const COMBAT_EPH_STORAGE_PREFIX = "([^"]+)"/);
        if (!prefixMatch) throw new Error("COMBAT_EPH_STORAGE_PREFIX not found in bundle");
        const combatKey = `${prefixMatch[1]}:default`;
        const zones = {};
        for (const a of Object.values(am)) {
            if (a.type === "/action_types/combat" && !a.combatZoneInfo?.isDungeon) {
                zones[a.hrid] = { eph: 300, tier: 0, parties: { 1: { eph: 300, tier: 0, tiers: { 0: { eph: 300 } } } } };
            }
        }
        const storage = new Map([[combatKey, JSON.stringify({ version: 2, zones, globalConsumables: [] })]]);
        const simSandbox = {
            console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
            parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
            setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
            requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
            AbortController, URL, URLSearchParams, Blob,
            location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
            navigator: { language: "zh-CN", languages: ["zh-CN"] },
            localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
            document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
            GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
            GM_setValue: (k, v) => storage.set(k, v),
            GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
            MutationObserver: class { observe() {} disconnect() {} },
            Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
            addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
        };
        simSandbox.window = simSandbox;
        simSandbox.globalThis = simSandbox;
        simSandbox.unsafeWindow = simSandbox;
        simSandbox.self = simSandbox;
        vm.runInNewContext(src, simSandbox);
        const dbg = simSandbox.__ICTIME_DEBUG__;
        const st = dbg.state;
        st.actionDetailMap = am;
        st.itemDetailMap = im;
        st.shopItemDetailMap = shopMap;
        st.cachedInitClientData = { actionDetailMap: am, itemDetailMap: im, combatMonsterDetailMap: mm };
        st.enhancementLevelTotalBonusMultiplierTable = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
        st.characterSkillMap = Object.fromEntries(
            ["milking", "foraging", "woodcutting", "cheesesmithing", "crafting", "tailoring", "cooking", "brewing", "alchemy", "enhancing"]
                .map((s) => [`/skills/${s}`, { skillHrid: `/skills/${s}`, level: 100 }])
        );
        st.characterSkills = Object.values(st.characterSkillMap);
        st.characterItemMap = {};
        st.characterItems = [];
        st.characterItemByLocationMap = {};
        st.characterLoadoutDict = {};
        st.mirrorTimeSettings = { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: false };
        st.timeCalculatorLoadedCharacterId = 0;
        st.actionTypeDrinkSlotsMap = {
            "/action_types/milking": [{ itemHrid: "/items/ultra_milking_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/cheesesmithing": [{ itemHrid: "/items/ultra_cheesesmithing_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/crafting": [{ itemHrid: "/items/ultra_crafting_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/alchemy": [{ itemHrid: "/items/ultra_alchemy_tea" }, { itemHrid: "/items/catalytic_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/brewing": [{ itemHrid: "/items/ultra_brewing_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/cooking": [{ itemHrid: "/items/ultra_cooking_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/tailoring": [{ itemHrid: "/items/ultra_tailoring_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/foraging": [{ itemHrid: "/items/ultra_foraging_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/woodcutting": [{ itemHrid: "/items/ultra_woodcutting_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
        };
        const targets25 = [
            "/items/butter_of_proficiency",
            "/items/thread_of_expertise",
            "/items/branch_of_insight",
            "/items/catalyst_of_transmutation",
            "/items/philosophers_stone",
            "/items/mirror_of_protection",
            "/items/sunstone",
            "/items/enhancing_essence",
            "/items/prime_catalyst",
            "/items/guzzling_energy",
        ];
        for (const t of targets25) {
            const sec = dbg.calculateItemSeconds(t);
            const reason = st.itemFailureReasonCache.get(t) || "";
            if (!Number.isFinite(sec) || !(sec > 0)) {
                throw new Error(`Test 25 failed for ${t}: expected finite positive seconds, got ${sec} (reason=${reason})`);
            }
            if (reason.includes("递归依赖环") || reason.includes("recursive dependency cycle")) {
                throw new Error(`Test 25 found recursive cycle failure for ${t}: ${reason}`);
            }
        }
        console.log("  [PASS CHECK] No recursive-cycle cache poisoning (all 10 rare/catalyst targets resolved with 6-leaf fallback)");
    }

    // 26. Verify Oil/Thread/Branch chains only include their own intermediates and light them up by default
    {
        const oilDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "butter_of_proficiency");
        const threadDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "thread_of_expertise");
        const branchDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "branch_of_insight");

        const oilTopo = api.resolveRareChainTopology(oilDef);
        const threadTopo = api.resolveRareChainTopology(threadDef);
        const branchTopo = api.resolveRareChainTopology(branchDef);

        if (oilTopo.intermediates.length !== 22 || oilTopo.defaultRecycleSet.size !== 22) {
            throw new Error(`Expected butter_of_proficiency to have 22 scoped intermediates & 22 default-on, got ${oilTopo.intermediates.length} / ${oilTopo.defaultRecycleSet.size}`);
        }
        for (const bad of ["/items/radiant_robe_bottoms", "/items/umbral_tunic", "/items/arcane_bow", "/items/crushed_philosophers_stone"]) {
            if (oilTopo.intermediates.includes(bad) || oilTopo.sources.includes(bad)) {
                throw new Error(`Unexpected foreign intermediate/source ${bad} in butter_of_proficiency`);
            }
        }
        if (oilTopo.intermediates[0] !== "/items/thread_of_expertise" || oilTopo.intermediates[1] !== "/items/branch_of_insight") {
            throw new Error(`Expected peer rares first in butter_of_proficiency intermediates, got ${oilTopo.intermediates.slice(0, 3)}`);
        }
        if (!oilTopo.defaultRecycleSet.has("/items/holy_sword")) {
            throw new Error("Expected /items/holy_sword to be enabled by default in butter_of_proficiency");
        }
        const oilSolved = api.solveTransmuteMarkovChain({
            targetHrids: oilTopo.targets,
            activeHrids: oilTopo.defaultRecycleSet,
            sourceHrids: oilTopo.sources,
            actionSummary: { seconds: 10, effectiveLevel: 95, alchemySuccessFraction: 0.05, successRateFraction: 0 },
            catalystItemHrid: "/items/catalyst_of_transmutation",
        });
        const pSword = 0.5 * (1 + 0.15 + 0.05);
        const expOilFromSword = (pSword * 0.027) / (1 - pSword * 0.973);
        const peerGain = (pSword * 0.027); // note peers return butter too; verify solved > direct self-return
        const gotOilFromSword = oilSolved.unitStats.get("/items/holy_sword")?.expectedTarget || 0;
        if (!(gotOilFromSword > expOilFromSword * 0.999)) {
            throw new Error(`Expected holy_sword Oil yield (${gotOilFromSword}) >= self-return (${expOilFromSword})`);
        }
        // Without peers active, holy_sword must match exact self-return formula
        const oilSelfOnly = api.solveTransmuteMarkovChain({
            targetHrids: oilTopo.targets,
            activeHrids: new Set(["/items/holy_sword"]),
            sourceHrids: ["/items/holy_sword"],
            actionSummary: { seconds: 10, effectiveLevel: 95, alchemySuccessFraction: 0.05, successRateFraction: 0 },
            catalystItemHrid: "/items/catalyst_of_transmutation",
        });
        assertClose("Oil from holy_sword (self-return exact)", oilSelfOnly.unitStats.get("/items/holy_sword")?.expectedTarget, expOilFromSword, 1e-6);

        if (threadTopo.intermediates.length !== 12 || threadTopo.defaultRecycleSet.size !== 12) {
            throw new Error(`Expected thread_of_expertise to have 12 scoped intermediates & 12 default-on, got ${threadTopo.intermediates.length} / ${threadTopo.defaultRecycleSet.size}`);
        }
        for (const bad of ["/items/holy_sword", "/items/arcane_bow", "/items/crushed_philosophers_stone"]) {
            if (threadTopo.intermediates.includes(bad) || threadTopo.sources.includes(bad)) {
                throw new Error(`Unexpected foreign intermediate/source ${bad} in thread_of_expertise`);
            }
        }

        if (branchTopo.intermediates.length !== 8 || branchTopo.defaultRecycleSet.size !== 8) {
            throw new Error(`Expected branch_of_insight to have 8 scoped intermediates & 8 default-on, got ${branchTopo.intermediates.length} / ${branchTopo.defaultRecycleSet.size}`);
        }
        for (const bad of ["/items/holy_sword", "/items/radiant_robe_bottoms", "/items/crushed_philosophers_stone"]) {
            if (branchTopo.intermediates.includes(bad) || branchTopo.sources.includes(bad)) {
                throw new Error(`Unexpected foreign intermediate/source ${bad} in branch_of_insight`);
            }
        }
        void peerGain;
        console.log("  [PASS CHECK] Oil/Thread/Branch scoped intermediates (22/12/8), default-on recycle, & exact self-return yield");
    }

    // 27. Verify unified optimal Oil/Thread/Branch tooltip pricing & "计入生产附带产出" toggle agreement with Rare Chain reverse mode
    {
        if (!src.includes("计入生产附带产出")) {
            throw new Error("Missing '计入生产附带产出' toggle text in bundle");
        }
        const workerPath = path.join(__dirname, "fixtures", "shykai_src_worker.js");
        const workerLines = fs.readFileSync(workerPath, "utf8").split("\n");
        const lineA = workerLines.find((l) => l.includes('"/actions/alchemy/coinify":{"hrid"'));
        const lineI = workerLines.find((l) => l.includes('"/items/abyssal_essence":{"hrid"'));
        const lineM = workerLines.find((l) => l.includes('"/monsters/fly":{"hrid"'));
        const am = vm.runInNewContext(lineA.replace(/^.*?=\s*/, ""));
        const im = vm.runInNewContext(lineI.replace(/^.*?=\s*/, ""));
        const mm = vm.runInNewContext(lineM.replace(/^.*?=\s*/, ""));
        const shopMap = {
            "/shop_items/cheese_sword": { hrid: "/shop_items/cheese_sword", itemHrid: "/items/cheese_sword", category: "/shop_categories/general", costs: [{ itemHrid: "/items/coin", count: 500 }] },
            "/shop_items/wooden_bow": { hrid: "/shop_items/wooden_bow", itemHrid: "/items/wooden_bow", category: "/shop_categories/general", costs: [{ itemHrid: "/items/coin", count: 500 }] },
        };
        const prefixMatch = src.match(/const COMBAT_EPH_STORAGE_PREFIX = "([^"]+)"/);
        const combatKey = `${prefixMatch[1]}:default`;
        const zones = {};
        for (const a of Object.values(am)) {
            if (a.type === "/action_types/combat" && !a.combatZoneInfo?.isDungeon) {
                zones[a.hrid] = { eph: 300, tier: 0, parties: { 1: { eph: 300, tier: 0, tiers: { 0: { eph: 300 } } } } };
            }
        }
        const storage = new Map([[combatKey, JSON.stringify({ version: 2, zones, globalConsumables: [] })]]);
        const simSandbox = {
            console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
            parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
            setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
            requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
            AbortController, URL, URLSearchParams, Blob,
            location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
            navigator: { language: "zh-CN", languages: ["zh-CN"] },
            localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
            document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
            GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
            GM_setValue: (k, v) => storage.set(k, v),
            GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
            MutationObserver: class { observe() {} disconnect() {} },
            Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
            addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
        };
        simSandbox.window = simSandbox;
        simSandbox.globalThis = simSandbox;
        simSandbox.unsafeWindow = simSandbox;
        simSandbox.self = simSandbox;
        vm.runInNewContext(src, simSandbox);
        const dbg = simSandbox.__ICTIME_DEBUG__;
        const st = dbg.state;
        st.actionDetailMap = am;
        st.itemDetailMap = im;
        st.shopItemDetailMap = shopMap;
        st.cachedInitClientData = { actionDetailMap: am, itemDetailMap: im, combatMonsterDetailMap: mm };
        st.enhancementLevelTotalBonusMultiplierTable = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
        st.characterSkillMap = Object.fromEntries(
            ["milking", "foraging", "woodcutting", "cheesesmithing", "crafting", "tailoring", "cooking", "brewing", "alchemy", "enhancing"]
                .map((s) => [`/skills/${s}`, { skillHrid: `/skills/${s}`, level: 100 }])
        );
        st.characterSkills = Object.values(st.characterSkillMap);
        st.characterItemMap = {};
        st.characterItems = [];
        st.characterItemByLocationMap = {};
        st.characterLoadoutDict = {};
        st.mirrorTimeSettings = { labyrinthHours: 5, labyrinthFloor: 12, useLabyrinthPhiloRoute: false };
        st.timeCalculatorLoadedCharacterId = 0;
        st.actionTypeDrinkSlotsMap = {
            "/action_types/milking": [{ itemHrid: "/items/ultra_milking_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/cheesesmithing": [{ itemHrid: "/items/ultra_cheesesmithing_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/crafting": [{ itemHrid: "/items/ultra_crafting_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/alchemy": [{ itemHrid: "/items/ultra_alchemy_tea" }, { itemHrid: "/items/catalytic_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/brewing": [{ itemHrid: "/items/ultra_brewing_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/cooking": [{ itemHrid: "/items/ultra_cooking_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/tailoring": [{ itemHrid: "/items/ultra_tailoring_tea" }, { itemHrid: "/items/artisan_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/foraging": [{ itemHrid: "/items/ultra_foraging_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
            "/action_types/woodcutting": [{ itemHrid: "/items/ultra_woodcutting_tea" }, { itemHrid: "/items/processing_tea" }, { itemHrid: "/items/efficiency_tea" }],
        };

        const transmuteAction = am["/actions/alchemy/transmute"];
        const computeReverseUnitTime = (plan, attachOn, usePlanCatSec = false) => {
            const actionSummary = {
                seconds: plan.actionSeconds,
                effectiveLevel: 100,
                alchemySuccessFraction: 0,
                successRateFraction: 0,
                efficiencyFraction: plan.efficiencyFraction,
                equipmentEfficiencyFraction: plan.efficiencyFraction,
                buffEfficiencyFraction: 0,
                conservationFraction: 0,
            };
            // Match exact live transmute summary & tea seconds
            const teaSecPerAction = plan.teaSecondsTotal || 0;
            const solved = dbg.solveTransmuteMarkovChain({
                targetHrids: ["/items/butter_of_proficiency"],
                activeHrids: new Set([plan.itemHrid]),
                sourceHrids: [plan.itemHrid],
                actionSummary: dbg.getActionSummary ? dbg.getActionSummary(transmuteAction) : actionSummary,
                catalystItemHrid: plan.catalystItemHrid,
                teaSecondsPerAction: teaSecPerAction,
            });
            const u = solved.unitStats.get(plan.itemHrid);
            let netAttach = 0;
            if (attachOn) {
                const srcAttach = dbg.getAttachedRareYieldPerItem(plan.itemHrid, "/items/butter_of_proficiency");
                let keptAttach = 0;
                for (const [bh, bq] of u.byproducts.entries()) {
                    const bAttach = bh === plan.itemHrid ? srcAttach : dbg.getAttachedRareYieldPerItem(bh, "/items/butter_of_proficiency");
                    keptAttach += bq * bAttach;
                }
                netAttach = Math.max(0, srcAttach - keptAttach);
            }
            const unitNeeded = 1 / (u.expectedTarget + netAttach);
            const srcSec = dbg.calculateItemSeconds(plan.itemHrid);
            const catSec = plan.catalystItemHrid
                ? (usePlanCatSec ? plan.catalystSecondsTotal / (plan.successChance * plan.efficiencyMultiplier) : dbg.calculateItemSeconds(plan.catalystItemHrid))
                : 0;
            return unitNeeded * (srcSec + u.expectedActionSeconds + u.expectedTeaSeconds + u.expectedCatalysts * catSec);
        };

        // 27a. Default ON: optimizer returns valid global min across all 20 holy_* gear × 3 catalysts & matches Rare Chain reverse mode
        if (!dbg.isAttachedRareYieldEnabled()) {
            throw new Error("Expected isAttachedRareYieldEnabled() to default to true");
        }
        const planOn = dbg.getFixedAttachedRareTooltipPlan("/items/butter_of_proficiency");
        if (!planOn || !planOn.itemHrid.startsWith("/items/holy_")) {
            throw new Error(`Expected optimal Oil tooltip plan to pick a holy_* item, got ${planOn?.itemHrid}`);
        }
        if (!(planOn.inputAttachedTargetExpectedCount > 0)) {
            throw new Error(`Expected inputAttachedTargetExpectedCount > 0 when toggle ON, got ${planOn.inputAttachedTargetExpectedCount}`);
        }
        const revOn = computeReverseUnitTime(planOn, true, true);
        const relDiffOn = Math.abs(planOn.totalSeconds - revOn) / revOn;
        if (!(relDiffOn < 1e-6)) {
            throw new Error(`ON tooltip (${planOn.totalSeconds}) vs reverse (${revOn}) diverged by ${(relDiffOn * 100).toFixed(6)}%`);
        }

        // Verify optimizer result is strictly <= every other candidate (holy_sword / holy_bulwark / holy_plate_body across all 3 catalysts)
        const oilTopo = dbg.resolveRareChainTopology({ id: "butter_of_proficiency", targetHrids: ["/items/butter_of_proficiency"], defaultRecycle: [], sources: null, intermediates: [] });
        for (const hrid of ["/items/holy_sword", "/items/holy_bulwark", "/items/holy_plate_body"]) {
            if (!oilTopo.sources.includes(hrid)) continue;
            for (const catHrid of ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"]) {
                const candSec = computeReverseUnitTime({
                    itemHrid: hrid,
                    catalystItemHrid: catHrid,
                    actionSeconds: planOn.actionSeconds,
                    efficiencyFraction: planOn.efficiencyFraction,
                    teaSecondsTotal: planOn.teaSecondsTotal,
                }, true, false);
                if (candSec < planOn.totalSeconds * (1 - 1e-2)) {
                    throw new Error(`Optimizer missed cheaper ON route: ${hrid}+${catHrid}=${candSec} < ${planOn.itemHrid}+${planOn.catalystItemHrid}=${planOn.totalSeconds}`);
                }
            }
        }

        // 27b. Toggle OFF: zero attached drops, higher unit time (>15%), matches reverse mode with attach=false
        dbg.setAttachedRareYieldEnabled(false);
        const planOff = dbg.getFixedAttachedRareTooltipPlan("/items/butter_of_proficiency");
        if (!planOff || planOff.inputAttachedTargetExpectedCount !== 0 || planOff.knownOutputAttachedTargetExpectedCount !== 0) {
            throw new Error(`Expected 0 attached drops when toggle OFF, got input=${planOff?.inputAttachedTargetExpectedCount}, out=${planOff?.knownOutputAttachedTargetExpectedCount}`);
        }
        if (!(planOff.totalSeconds > planOn.totalSeconds * 1.15)) {
            throw new Error(`Expected toggle OFF (${planOff.totalSeconds}) to be >15% higher than ON (${planOn.totalSeconds})`);
        }
        const revOff = computeReverseUnitTime(planOff, false, true);
        const relDiffOff = Math.abs(planOff.totalSeconds - revOff) / revOff;
        if (!(relDiffOff < 1e-6)) {
            throw new Error(`OFF tooltip (${planOff.totalSeconds}) vs reverse (${revOff}) diverged by ${(relDiffOff * 100).toFixed(6)}%`);
        }
        console.log(`  [PASS CHECK] Unified Oil tooltip vs Rare Chain reverse (ON: ${planOn.itemHrid.split("/").pop()}+${(planOn.catalystItemHrid || "none").split("/").pop()}=${(planOn.totalSeconds / 86400).toFixed(2)}d, OFF: ${planOff.itemHrid.split("/").pop()}+${(planOff.catalystItemHrid || "none").split("/").pop()}=${(planOff.totalSeconds / 86400).toFixed(2)}d, exact diff<1e-6)`);
    }

    // 28. Verify Sunstone Combat Zone Dedicated Farming Routes (chests + direct gem drops combined)
    {
        if (!src.includes("战斗专刷") || !src.includes("function getConfiguredCombatZoneHourlySnapshots(") || !src.includes("function buildSunstoneCombatZoneFarmRows(")) {
            throw new Error("Missing Sunstone combat farm route markers in bundle");
        }
        const workerPath = path.join(__dirname, "fixtures", "shykai_src_worker.js");
        const workerLines = fs.readFileSync(workerPath, "utf8").split("\n");
        const am = vm.runInNewContext(workerLines.find((l) => l.includes('"/actions/alchemy/coinify":{"hrid"')).replace(/^.*?=\s*/, ""));
        const im = vm.runInNewContext(workerLines.find((l) => l.includes('"/items/abyssal_essence":{"hrid"')).replace(/^.*?=\s*/, ""));
        const mm = vm.runInNewContext(workerLines.find((l) => l.includes('"/monsters/fly":{"hrid"')).replace(/^.*?=\s*/, ""));
        const prefixMatch = src.match(/const COMBAT_EPH_STORAGE_PREFIX = "([^"]+)"/);
        const combatKey = `${prefixMatch[1]}:default`;
        const zones = {
            "/actions/combat/twilight_zone": {
                parties: {
                    1: {
                        tiers: {
                            0: { eph: 300 },
                            1: { eph: 250 },
                        },
                    },
                },
            },
            "/actions/combat/golem_cave": {
                parties: {
                    1: {
                        tiers: {
                            0: { eph: 350 },
                        },
                    },
                },
            },
        };
        const storage = new Map([[combatKey, JSON.stringify({
            combatDropRatePct: 0,
            combatDropQtyPct: 0,
            combatRareFindPct: 0,
            globalConsumables: [],
            zones,
        })]]);
        const simSandbox = {
            console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
            parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
            setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
            requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
            AbortController, URL, URLSearchParams, Blob,
            location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
            navigator: { language: "zh-CN", languages: ["zh-CN"] },
            localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
            document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
            GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
            GM_setValue: (k, v) => storage.set(k, v),
            GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
            MutationObserver: class { observe() {} disconnect() {} },
            Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
            addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
        };
        simSandbox.window = simSandbox;
        simSandbox.globalThis = simSandbox;
        simSandbox.unsafeWindow = simSandbox;
        simSandbox.self = simSandbox;
        vm.runInNewContext(src, simSandbox);
        const dbg = simSandbox.__ICTIME_DEBUG__;
        const st = dbg.state;
        st.actionDetailMap = am;
        st.itemDetailMap = im;
        st.cachedInitClientData = {
            actionDetailMap: am,
            itemDetailMap: im,
            combatMonsterDetailMap: mm,
            openableLootDropMap,
        };
        st.characterSkillMap = { "/skills/alchemy": { skillHrid: "/skills/alchemy", level: 100 } };
        st.characterSkills = Object.values(st.characterSkillMap);
        st.characterItemMap = {};
        st.characterItems = [];
        st.characterItemByLocationMap = {};
        st.characterLoadoutDict = {};

        const snaps = dbg.getConfiguredCombatZoneHourlySnapshots();
        if (snaps.length !== 3) {
            throw new Error(`Expected 3 snapshots (twilight T0/T1 + golem T0), got ${snaps.length}`);
        }
        const sunDef = api.RARE_TRANSMUTE_CHAIN_DEFS.find((d) => d.id === "sunstone");
        const sunTopo = dbg.resolveRareChainTopology(sunDef);
        const summary = { seconds: 10, effectiveLevel: 100, alchemySuccessFraction: 0.05, successRateFraction: 0, conservationFraction: 0.1 };
        const solvedByCat = new Map();
        const catInfoByHrid = new Map([
            ["", { known: true, seconds: 0 }],
            ["/items/catalyst_of_transmutation", { known: true, seconds: 150 }],
            ["/items/prime_catalyst", { known: true, seconds: 3000 }],
        ]);
        for (const catHrid of ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"]) {
            solvedByCat.set(catHrid, dbg.solveTransmuteMarkovChain({
                targetHrids: sunTopo.targets,
                activeHrids: sunTopo.defaultRecycleSet,
                sourceHrids: sunTopo.sources,
                actionSummary: summary,
                catalystItemHrid: catHrid,
                teaSecondsPerAction: 2,
            }));
        }
        const conservation = 0.9;
        const farmRows = dbg.buildSunstoneCombatZoneFarmRows(sunTopo, solvedByCat, catInfoByHrid, conservation);
        if (farmRows.length !== 6) {
            throw new Error(`Expected 6 deduplicated farm rows (2 zones × 3 catalysts), got ${farmRows.length}`);
        }
        const twiRow = farmRows.find((r) => r.hrid === "/actions/combat/twilight_zone" && r.catalystHrid === "/items/catalyst_of_transmutation");
        const golRow = farmRows.find((r) => r.hrid === "/actions/combat/golem_cave" && r.catalystHrid === "/items/catalyst_of_transmutation");
        if (!twiRow || !golRow) {
            throw new Error("Missing expected Twilight Zone or Golem Cave farm row");
        }
        const twiDrops = new Set(twiRow.combatFarmMeta.dropContribs.map((d) => d.itemHrid));
        if (!twiDrops.has("/items/large_treasure_chest") || !twiDrops.has("/items/moonstone")) {
            throw new Error(`Twilight Zone should combine chest + moonstone, got ${Array.from(twiDrops)}`);
        }
        const golDrops = new Set(golRow.combatFarmMeta.dropContribs.map((d) => d.itemHrid));
        if (!golDrops.has("/items/garnet") || !golDrops.has("/items/jade") || !golDrops.has("/items/amethyst")) {
            throw new Error(`Golem Cave should include direct garnet/jade/amethyst drops, got ${Array.from(golDrops)}`);
        }
        // Verify exact formula match for Twilight Zone row
        const twiSnap = snaps.find((s) => s.zoneHrid === "/actions/combat/twilight_zone" && s.tier === twiRow.combatFarmMeta.tier);
        const solvedT = solvedByCat.get("/items/catalyst_of_transmutation");
        let expTph = 0, expActSec = 0, expTeaSec = 0, expCats = 0;
        for (const h of sunTopo.sources) {
            const dph = twiSnap.dropsPerHourMap.get(h) || 0;
            if (!(dph > 0)) continue;
            const u = solvedT.unitStats.get(h);
            if (!u || !(u.expectedTarget > 1e-9)) continue;
            expTph += dph * u.expectedTarget;
            expActSec += dph * u.expectedActionSeconds;
            expTeaSec += dph * u.expectedTeaSeconds;
            expCats += dph * u.expectedCatalysts;
        }
        const expTotal = (1 / expTph) * (twiSnap.effectiveHourSeconds + expActSec + expTeaSec + expCats * conservation * 150);
        assertClose("Twilight Zone Sunstone farm unitTotalTime (s)", twiRow.unitTotalTime, expTotal, 1e-6);
        console.log(`  [PASS CHECK] Sunstone combat farm routes (Twilight ${(twiRow.unitTotalTime / 3600).toFixed(2)}h/ea, Golem ${(golRow.unitTotalTime / 3600).toFixed(2)}h/ea, chest+direct gems combined)`);
    }
}

// Test 29: solveEnhancingMarkov exactness vs upstream solveEnhancingAttempts + XP formula
{
    console.log("\n=== Test 29: solveEnhancingMarkov Exactness & Enhancing XP Formula ===");
    const enhRatesBlock = extract("const ENHANCING_SUCCESS_RATES", "const DUNGEON_CHEST_ITEM_HRIDS");
    const solveLinBlock = extract("function solveLinearSystem(", "function getEnhancingProtectionOptions(");
    const solveEnhBlock = extract("function solveEnhancingAttempts(", "function getEnhancingRecommendationForItem(");
    const enhEngineBlock = extract("// [ICTime-Mod] IronCow Enhancing Calculator Engine", "// =========================================================================\n    // [ICTime-Mod] IronCow Enhancing Calculator Panel UI");

    const ctx = {
        console, Math, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error,
        isNaN, isFinite,
        isZh: true,
        clamp01: (v) => Math.max(0, Math.min(1, Number(v || 0))),
        state: {
            itemDetailMap: {},
            actionDetailMap: { "/actions/enhancing/enhance": { baseTimeCost: 12e9 } },
            characterItems: [],
        },
    };
    vm.createContext(ctx);
    vm.runInContext(`${enhRatesBlock}\n${solveLinBlock}\n${solveEnhBlock}\n${enhEngineBlock}\nthis.__ENH_TEST__ = { solveEnhancingAttempts, solveEnhancingMarkov, ENHANCING_SUCCESS_RATES };`, ctx);
    const { solveEnhancingAttempts, solveEnhancingMarkov, ENHANCING_SUCCESS_RATES } = ctx.__ENH_TEST__;

    const orig = solveEnhancingAttempts(10, 5, 1.05, 0.01);
    const mod = solveEnhancingMarkov(10, 5, 1.05, 0.01, 100, 0.25, 0);
    assertClose("solveEnhancingMarkov attempts vs upstream", mod.attempts, orig.attempts, 1e-9);
    assertClose("solveEnhancingMarkov protects vs upstream", mod.protects, orig.protects, 1e-9);

    const noProt = solveEnhancingMarkov(10, 0, 1.05, 0.01, 100, 0.25, 0);
    if (noProt.protects !== 0) throw new Error(`Expected 0 protects when protectAt=0, got ${noProt.protects}`);
    if (!(noProt.attempts > mod.attempts)) {
        throw new Error(`Expected unprotected attempts (${noProt.attempts}) > protected attempts (${mod.attempts})`);
    }

    const from5 = solveEnhancingMarkov(10, 5, 1.05, 0.01, 100, 0.25, 5);
    if (!(from5.attempts < mod.attempts && from5.attempts > 0)) {
        throw new Error(`Expected +5→+10 attempts (${from5.attempts}) < +0→+10 attempts (${mod.attempts})`);
    }

    // Analytical 1-step check: +0 → +1
    const p1 = Math.min(1, ENHANCING_SUCCESS_RATES[0] * 1.1);
    const itemLevel = 100;
    const wisdom = 0.25;
    const step1 = solveEnhancingMarkov(1, 0, 1.1, 0, itemLevel, wisdom, 0);
    const expectedAttempts = 1 / p1;
    const expectedSuccessXp = 1.4 * 1 * (10 + itemLevel) * (1 + wisdom);
    const expectedXp = expectedAttempts * (p1 * expectedSuccessXp + (1 - p1) * 0.1 * expectedSuccessXp);
    assertClose("1-step attempts", step1.attempts, expectedAttempts, 1e-9);
    assertClose("1-step exact XP formula", step1.totalXp, expectedXp, 1e-9);
    console.log(`  [PASS CHECK] +0→+10 (prot +5): ${mod.attempts.toFixed(2)} att, ${mod.protects.toFixed(2)} prot, ${Math.round(mod.totalXp).toLocaleString()} XP | +5→+10: ${from5.attempts.toFixed(2)} att`);
}

// Test 30: computeEnhancingComparisonTable & computeEnhancingTargetLadder in full bundle
{
    console.log("\n=== Test 30: Enhancing Comparison Table, Overrides, Infinity & Ladder ===");
    const storage = new Map();
    const simSandbox = {
        console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        AbortController, URL, URLSearchParams, Blob,
        location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
        navigator: { language: "zh-CN", languages: ["zh-CN"] },
        localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
        GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
        GM_setValue: (k, v) => storage.set(k, v),
        GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
        MutationObserver: class { observe() {} disconnect() {} },
        Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
        addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
    };
    simSandbox.window = simSandbox;
    simSandbox.globalThis = simSandbox;
    simSandbox.unsafeWindow = simSandbox;
    simSandbox.self = simSandbox;
    vm.runInNewContext(src, simSandbox);
    const dbg = simSandbox.__ICTIME_DEBUG__;
    const st = dbg.state;

    const testItemMap = {
        "/items/test_sword": {
            hrid: "/items/test_sword",
            name: "Test Sword",
            itemLevel: 80,
            sortIndex: 1,
            equipmentDetail: { type: "/equipment_types/main_hand", noncombatStats: {}, noncombatEnhancementBonuses: {} },
            enhancementCosts: [
                { itemHrid: "/items/test_essence", count: 10 },
                { itemHrid: "/items/test_cheese", count: 5 },
                { itemHrid: "/items/test_gem", count: 1 },
                { itemHrid: "/items/coin", count: 2000 },
            ],
            protectionItemHrids: ["/items/test_prot"],
        },
        "/items/test_essence": { hrid: "/items/test_essence", name: "Test Essence", itemLevel: 80 },
        "/items/test_cheese": { hrid: "/items/test_cheese", name: "Test Cheese", itemLevel: 80 },
        "/items/test_gem": { hrid: "/items/test_gem", name: "Test Gem", itemLevel: 80 },
        "/items/test_prot": { hrid: "/items/test_prot", name: "Test Prot", itemLevel: 80 },
        "/items/mirror_of_protection": { hrid: "/items/mirror_of_protection", name: "Mirror of Protection", itemLevel: 90 },
        "/items/coin": { hrid: "/items/coin", name: "Coin", itemLevel: 1 },
    };
    const testActionMap = {
        "/actions/enhancing/enhance": { hrid: "/actions/enhancing/enhance", type: "/action_types/enhancing", baseTimeCost: 12e9 },
    };
    st.itemDetailMap = testItemMap;
    st.actionDetailMap = testActionMap;
    st.cachedInitClientData = { actionDetailMap: testActionMap, itemDetailMap: testItemMap };
    st.characterSkillMap = { "/skills/enhancing": { skillHrid: "/skills/enhancing", level: 95 } };
    st.characterSkills = Object.values(st.characterSkillMap);
    st.characterItems = [];
    st.characterItemByLocationMap = {};
    st.characterLoadoutDict = {};

    const equipList = dbg.getEnhanceableEquipmentList();
    if (equipList.length !== 1 || equipList[0].itemHrid !== "/items/test_sword") {
        throw new Error(`Expected only /items/test_sword in enhanceable list, got ${equipList.map((e) => e.itemHrid)}`);
    }

    // Without overrides or sources, totalSeconds must be Infinity (never 0)
    const unpricedComp = dbg.computeEnhancingComparisonTable({
        itemHrid: "/items/test_sword",
        startLevel: 0,
        targetLevel: 8,
        includeBaseItem: true,
        includeTeaCost: false,
    });
    if (unpricedComp.rows.length !== 7) {
        throw new Error(`Expected 7 rows ([2,3,4,5,6,7,0]) for target +8, got ${unpricedComp.rows.length}`);
    }
    const expectedProtSeq = [2, 3, 4, 5, 6, 7, 0];
    if (JSON.stringify(unpricedComp.rows.map((r) => r.protectAt)) !== JSON.stringify(expectedProtSeq)) {
        throw new Error(`Unexpected protectAt sequence: ${JSON.stringify(unpricedComp.rows.map((r) => r.protectAt))}`);
    }
    if (unpricedComp.bestRow.totalSeconds !== Infinity) {
        throw new Error(`Expected Infinity for unpriced materials, got ${unpricedComp.bestRow.totalSeconds}`);
    }

    // With manual overrides, all rows should become finite and bestRow must be global minimum
    const baseSec = 36000;
    const matSecs = {
        "/items/test_essence": 2,
        "/items/test_cheese": 10,
        "/items/test_gem": 30,
    };
    const pricedCfg = {
        itemHrid: "/items/test_sword",
        startLevel: 0,
        targetLevel: 8,
        includeBaseItem: true,
        includeTeaCost: false,
        baseTimeSeconds: baseSec,
        protectionItemHrid: "/items/test_prot",
        protectionTimeSeconds: 7200,
        materialTimeSeconds: matSecs,
        paramOverrides: { conservationPct: 0, enhancingLevel: 95, observatoryLevel: 4, activeTeas: [] },
    };
    const pricedComp = dbg.computeEnhancingComparisonTable(pricedCfg);
    if (!Number.isFinite(pricedComp.bestRow.totalSeconds)) {
        throw new Error(`Expected finite best totalSeconds with overrides, got ${pricedComp.bestRow.totalSeconds}`);
    }
    const minRowTotal = Math.min(...pricedComp.rows.map((r) => r.totalSeconds));
    assertClose("bestRow is minimum totalSeconds", pricedComp.bestRow.totalSeconds, minRowTotal, 1e-6);

    // Conservation must reduce protectsConsumed proportionally
    const saveComp = dbg.computeEnhancingComparisonTable({
        ...pricedCfg,
        paramOverrides: { conservationPct: 10, enhancingLevel: 95, observatoryLevel: 4, activeTeas: [] },
    });
    const r0 = pricedComp.rows.find((r) => r.protectAt === 5);
    const rSave = saveComp.rows.find((r) => r.protectAt === 5);
    assertClose("conservation 10% reduces protectsConsumed", rSave.protectsConsumed, r0.protectsConsumed * 0.9, 1e-9);

    // includeBaseItem: false subtracts exact baseItemSeconds from every row
    const noBaseComp = dbg.computeEnhancingComparisonTable({ ...pricedCfg, includeBaseItem: false });
    for (let i = 0; i < pricedComp.rows.length; i += 1) {
        assertClose(`includeBaseItem=false row prot=${pricedComp.rows[i].protectAt}`, pricedComp.rows[i].totalSeconds - noBaseComp.rows[i].totalSeconds, baseSec, 1e-6);
    }

    // Target ladder monotonicity from +1 to +15
    const ladder = dbg.computeEnhancingTargetLadder(pricedCfg);
    if (ladder.length !== 20) {
        throw new Error(`Expected 20 ladder rows (+1..+20), got ${ladder.length}`);
    }
    for (let i = 1; i < 15; i += 1) {
        if (!(ladder[i].effectiveTotalSeconds > ladder[i - 1].effectiveTotalSeconds)) {
            throw new Error(`Ladder not strictly increasing at +${ladder[i].level}: ${ladder[i].effectiveTotalSeconds} <= ${ladder[i - 1].effectiveTotalSeconds}`);
        }
    }
    console.log(`  [PASS CHECK] Comparison table (+8 best: prot +${pricedComp.bestRow.protectAt}, ${(pricedComp.bestRow.totalSeconds / 3600).toFixed(2)}h), overrides, Infinity, conservation, includeBaseItem, and +1..+20 ladder`);
}

// Test 31: Unified Settings JSON Import/Export (Dungeon + Combat EPH) & Dungeon tab cleanup
{
    console.log("\n=== Test 31: Settings Unified JSON Import/Export (Dungeon + Combat EPH) ===");
    const dungeonPanelBlock = extract("function renderTimeCalcDungeonSubPanelInner(host)", "function renderTimeCalcSettingsSubPanel(host)");
    if (dungeonPanelBlock.includes("导出 JSON") || dungeonPanelBlock.includes("导入 JSON")) {
        throw new Error("Dungeon sub-panel should not contain JSON import/export buttons anymore");
    }
    const settingsPanelBlock = extract("function renderTimeCalcSettingsSubPanelInner(host)", "// =========================================================================\n    // [ICTime-Mod] IronCow Enhancing Calculator Engine");
    if (!settingsPanelBlock.includes("数据导入与导出") || !settingsPanelBlock.includes("exportIctimePlusDataToJson")) {
        throw new Error("Settings sub-panel should contain unified Dungeon & Combat EPH JSON import/export UI");
    }

    const storage = new Map();
    const simSandbox = {
        console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        AbortController, URL, URLSearchParams, Blob,
        location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
        navigator: { language: "zh-CN", languages: ["zh-CN"] },
        localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
        GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
        GM_setValue: (k, v) => storage.set(k, v),
        GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
        MutationObserver: class { observe() {} disconnect() {} },
        Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
        addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
    };
    simSandbox.window = simSandbox;
    simSandbox.globalThis = simSandbox;
    simSandbox.unsafeWindow = simSandbox;
    simSandbox.self = simSandbox;
    vm.runInNewContext(src, simSandbox);
    const dbg = simSandbox.__ICTIME_DEBUG__;
    const st = dbg.state;

    // Seed Dungeon + Combat EPH data via unified import
    const seedBundle = {
        version: 1,
        type: "ICTimePlus_ConfigExport",
        dungeonEntries: [
            { itemHrid: "/items/chimerical_chest", dungeonTier: 0, partyCount: 5, runMinutes: 18.5, foods: [], drinks: [] },
        ],
        combatEph: {
            combatDropRatePct: 15,
            combatDropQtyPct: 20,
            combatRareFindPct: 5,
            globalConsumables: [{ itemHrid: "/items/lucky_coffee", perHour: 12 }],
            zones: {
                "/actions/combat/twilight_zone": {
                    parties: { "1": { activeTier: 0, tiers: { "0": { eph: 420, consumables: null, simMeta: null } } } },
                },
            },
            simHours: 12,
            simOptMode: "eph",
            simMaxDeathsPerHour: 1,
            simSelectedSources: ["__equipped__"],
        },
    };
    const imp1 = dbg.importIctimePlusDataFromJson(JSON.stringify(seedBundle));
    if (!imp1.ok || imp1.dungeonCount !== 1 || imp1.combatZoneCount !== 1) {
        throw new Error(`Unified import failed: ${JSON.stringify(imp1)}`);
    }

    // Export both and verify round-trip
    const exportedBoth = JSON.parse(dbg.exportIctimePlusDataToJson({ includeDungeon: true, includeCombatEph: true }));
    if (exportedBoth.type !== "ICTimePlus_ConfigExport") throw new Error("Unexpected export type");
    if (exportedBoth.dungeonEntries?.length !== 1 || exportedBoth.dungeonEntries[0].runMinutes !== 18.5) {
        throw new Error(`Dungeon export mismatch: ${JSON.stringify(exportedBoth.dungeonEntries)}`);
    }
    if (exportedBoth.combatEph?.zones?.["/actions/combat/twilight_zone"]?.parties?.["1"]?.tiers?.["0"]?.eph !== 420) {
        throw new Error(`Combat EPH export mismatch: ${JSON.stringify(exportedBoth.combatEph)}`);
    }

    // Legacy dungeon-only import must update dungeon WITHOUT wiping Combat EPH
    const legacyDungeon = [{ itemHrid: "/items/sinister_chest", dungeonTier: 0, partyCount: 5, runMinutes: 22, foods: [], drinks: [] }];
    const imp2 = dbg.importIctimePlusDataFromJson(JSON.stringify(legacyDungeon));
    if (!imp2.ok || imp2.dungeonCount !== 1 || imp2.combatZoneCount !== 0) {
        throw new Error(`Legacy dungeon import failed: ${JSON.stringify(imp2)}`);
    }
    const afterLegacy = JSON.parse(dbg.exportIctimePlusDataToJson({ includeDungeon: true, includeCombatEph: true }));
    if (afterLegacy.dungeonEntries[0].itemHrid !== "/items/sinister_chest") {
        throw new Error("Legacy dungeon import did not update dungeonEntries");
    }
    if (afterLegacy.combatEph?.zones?.["/actions/combat/twilight_zone"]?.parties?.["1"]?.tiers?.["0"]?.eph !== 420) {
        throw new Error("Legacy dungeon import must not wipe existing Combat EPH");
    }

    // Combat-only export/import must not wipe Dungeon
    const combatOnlyJson = dbg.exportIctimePlusDataToJson({ includeDungeon: false, includeCombatEph: true });
    const combatOnlyObj = JSON.parse(combatOnlyJson);
    if ("dungeonEntries" in combatOnlyObj) throw new Error("Combat-only export should omit dungeonEntries");
    combatOnlyObj.combatEph.zones["/actions/combat/golem_cave"] = {
        parties: { "1": { activeTier: 0, tiers: { "0": { eph: 510, consumables: null, simMeta: null } } } },
    };
    const imp3 = dbg.importIctimePlusDataFromJson(JSON.stringify(combatOnlyObj));
    if (!imp3.ok || imp3.combatZoneCount !== 2 || st.timeCalculatorEntries.length !== 1) {
        throw new Error(`Combat-only import failed or wiped dungeon: ${JSON.stringify(imp3)}, dungeonLen=${st.timeCalculatorEntries.length}`);
    }
    console.log("  [PASS CHECK] Unified Settings JSON import/export (Dungeon + Combat EPH, legacy compat, partial update isolation)");
}

// Test 32: Combat Essence EPH Pricing Switch + Unconfigured Fallback to 0s
{
    console.log("\n=== Test 32: Combat Essence EPH Pricing Toggle & 0s Fallback ===");
    const storage = new Map();
    const simSandbox = {
        console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        AbortController, URL, URLSearchParams, Blob,
        location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
        navigator: { language: "zh-CN", languages: ["zh-CN"] },
        localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
        GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
        GM_setValue: (k, v) => storage.set(k, v),
        GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
        MutationObserver: class { observe() {} disconnect() {} },
        Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
        addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
    };
    simSandbox.window = simSandbox;
    simSandbox.globalThis = simSandbox;
    simSandbox.unsafeWindow = simSandbox;
    simSandbox.self = simSandbox;
    vm.runInNewContext(src, simSandbox);
    const dbg = simSandbox.__ICTIME_DEBUG__;
    const st = dbg.state;

    const testActionMap = {
        "/actions/crafting/vampiric_bow": {
            hrid: "/actions/crafting/vampiric_bow",
            type: "/action_types/crafting",
            baseTimeCost: 20e9,
            inputItems: [{ itemHrid: "/items/vampire_fang", count: 1 }],
            outputItems: [{ itemHrid: "/items/vampiric_bow", count: 1 }],
        },
        "/actions/combat/swamp_planet": {
            hrid: "/actions/combat/swamp_planet",
            name: "Swamp Planet",
            type: "/action_types/combat",
            maxPartySize: 3,
            combatZoneInfo: {
                fightInfo: {
                    randomSpawnInfo: { maxSpawnCount: 1, maxTotalStrength: 10, spawns: [{ combatMonsterHrid: "/monsters/frog", rate: 1, strength: 1 }] },
                },
            },
        },
    };
    const testMonsterMap = {
        "/monsters/frog": {
            hrid: "/monsters/frog",
            name: "Frog",
            dropTable: [
                { itemHrid: "/items/swamp_essence", dropRate: 1, minCount: 2, maxCount: 2 },
            ],
            rareDropTable: [],
        },
    };
    const testItemMap = {
        "/items/swamp_essence": { hrid: "/items/swamp_essence", name: "Swamp Essence", itemLevel: 20 },
        "/items/vampire_fang": {
            hrid: "/items/vampire_fang",
            name: "Vampire Fang",
            itemLevel: 80,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/swamp_essence", count: 10 }] },
        },
        "/items/vampiric_bow": {
            hrid: "/items/vampiric_bow",
            name: "Vampiric Bow",
            itemLevel: 80,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/swamp_essence", count: 25 }] },
        },
        "/items/golem_essence": { hrid: "/items/golem_essence", name: "Golem Essence", itemLevel: 80 },
        "/items/chimerical_essence": { hrid: "/items/chimerical_essence", name: "Chimerical Essence", itemLevel: 80 },
    };
    st.actionDetailMap = testActionMap;
    st.itemDetailMap = testItemMap;
    st.cachedInitClientData = { actionDetailMap: testActionMap, itemDetailMap: testItemMap, combatMonsterDetailMap: testMonsterMap };

    // Configure swamp_planet 1P T0 EPH = 360 -> 720 swamp_essence/h -> 5.0s each
    dbg.importIctimePlusDataFromJson(JSON.stringify({
        version: 1,
        type: "ICTimePlus_ConfigExport",
        combatEph: {
            zones: {
                "/actions/crafting/vampiric_bow": {
            hrid: "/actions/crafting/vampiric_bow",
            type: "/action_types/crafting",
            baseTimeCost: 20e9,
            inputItems: [{ itemHrid: "/items/vampire_fang", count: 1 }],
            outputItems: [{ itemHrid: "/items/vampiric_bow", count: 1 }],
        },
        "/actions/combat/swamp_planet": {
                    parties: { "1": { activeTier: 0, tiers: { "0": { eph: 360, consumables: null, simMeta: null } } } },
                },
            },
        },
    }));

    // Default OFF -> swamp_essence is 0s
    if (dbg.isCombatEssenceEphPricingEnabled() !== false) {
        throw new Error("Expected combat essence EPH pricing switch to default to OFF");
    }
    assertClose("swamp_essence with switch OFF (s)", dbg.calculateItemSeconds("/items/swamp_essence"), 0, 1e-9);

    // Turn switch ON -> swamp_essence = 3600 / 720 = 5s; unconfigured golem_essence & dungeon chimerical_essence fall back to 0s
    dbg.setCombatEssenceEphPricingEnabled(true);
    assertClose("swamp_essence with switch ON (s)", dbg.calculateItemSeconds("/items/swamp_essence"), 5, 1e-6);
    assertClose("unconfigured golem_essence fallback (s)", dbg.calculateItemSeconds("/items/golem_essence"), 0, 1e-9);
    assertClose("dungeon chimerical_essence fallback (s)", dbg.calculateItemSeconds("/items/chimerical_essence"), 0, 1e-9);

    // Turn switch OFF again -> swamp_essence reverts to 0s
    dbg.setCombatEssenceEphPricingEnabled(false);
    assertClose("swamp_essence reverted to OFF (s)", dbg.calculateItemSeconds("/items/swamp_essence"), 0, 1e-9);
    console.log("  [PASS CHECK] Combat essence EPH pricing switch (OFF=0s, ON=5.0s for Swamp, unconfigured/dungeon fallback=0s)");
}

// Test 33: Dedicated Essence Source Tab, Settings Cleanup & Card Order
{
    console.log("\n=== Test 33: Essence Source Tab, Settings Cleanup & IO Card 2nd Position ===");
    const settingsBlock = extract("function renderTimeCalcSettingsSubPanelInner(host)", "// =========================================================================\n    // [ICTime-Mod] IronCow Enhancing Calculator Engine");
    if (settingsBlock.includes("材料来源与分解") || settingsBlock.includes("专精之线按光辉袍服")) {
        throw new Error("Settings sub-panel must not contain removed Material Sources card or radiantFabricThreadSource toggle");
    }
    const syncIdx = settingsBlock.indexOf("数据同步与重算");
    const ioIdx = settingsBlock.indexOf("数据导入与导出");
    const dispIdx = settingsBlock.indexOf("显示与悬浮窗");
    if (!(syncIdx >= 0 && ioIdx > syncIdx && dispIdx > ioIdx)) {
        throw new Error(`Expected Settings order Sync -> IO -> Display, got indices ${syncIdx}, ${ioIdx}, ${dispIdx}`);
    }

    const topBarBlock = extract("function renderTimeCalcTopBar(container)", "function createModernTimeCalcSearchControl(");
    const expectedTabs = ["地牢配置", "战斗配置", "炼金配置", "精华来源", "强化计算", "设置"];
    let lastPos = -1;
    for (const label of expectedTabs) {
        const pos = topBarBlock.indexOf(label);
        if (pos <= lastPos) {
            throw new Error(`Top bar missing or misordered tab: ${label}`);
        }
        lastPos = pos;
    }

    const storage = new Map();
    const simSandbox = {
        console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        AbortController, URL, URLSearchParams, Blob,
        location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
        navigator: { language: "zh-CN", languages: ["zh-CN"] },
        localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
        GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
        GM_setValue: (k, v) => storage.set(k, v),
        GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
        MutationObserver: class { observe() {} disconnect() {} },
        Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
        addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
    };
    simSandbox.window = simSandbox;
    simSandbox.globalThis = simSandbox;
    simSandbox.unsafeWindow = simSandbox;
    simSandbox.self = simSandbox;
    vm.runInNewContext(src, simSandbox);
    const dbg = simSandbox.__ICTIME_DEBUG__;
    const st = dbg.state;

    const testActionMap = {
        "/actions/alchemy/decompose": { hrid: "/actions/alchemy/decompose", type: "/action_types/alchemy", baseTimeCost: 20e9 },
        "/actions/foraging/green_tea": {
            hrid: "/actions/foraging/green_tea",
            type: "/action_types/foraging",
            baseTimeCost: 10e9,
            dropTable: [{ itemHrid: "/items/green_tea_leaf", dropRate: 1, minCount: 1, maxCount: 1 }],
            rareDropTable: [{ itemHrid: "/items/rare_test_hat", dropRate: 0.001, minCount: 1, maxCount: 1 }],
        },
        "/actions/crafting/vampiric_bow": {
            hrid: "/actions/crafting/vampiric_bow",
            type: "/action_types/crafting",
            baseTimeCost: 20e9,
            inputItems: [{ itemHrid: "/items/vampire_fang", count: 1 }],
            outputItems: [{ itemHrid: "/items/vampiric_bow", count: 1 }],
        },
        "/actions/combat/swamp_planet": {
            hrid: "/actions/combat/swamp_planet",
            name: "Swamp Planet",
            type: "/action_types/combat",
            maxPartySize: 3,
            combatZoneInfo: { fightInfo: { randomSpawnInfo: { maxSpawnCount: 1, maxTotalStrength: 10, spawns: [{ combatMonsterHrid: "/monsters/frog", rate: 1, strength: 1 }] } } },
        },
    };
    const testMonsterMap = {
        "/monsters/frog": {
            hrid: "/monsters/frog",
            name: "Frog",
            dropTable: [
                { itemHrid: "/items/swamp_essence", dropRate: 1, minCount: 2, maxCount: 2 },
                { itemHrid: "/items/goggles", dropRate: 0.0005, minCount: 1, maxCount: 1 },
                { itemHrid: "/items/magnifying_glass", dropRate: 0.0005, minCount: 1, maxCount: 1 },
                { itemHrid: "/items/eye_of_the_watcher", dropRate: 0.01, minCount: 1, maxCount: 1 },
                { itemHrid: "/items/burble_tea_leaf", dropRate: 0.2, minCount: 1, maxCount: 1 },
            ],
            rareDropTable: [{ itemHrid: "/items/vampire_fang", dropRate: 0.01, minCount: 1, maxCount: 1 }],
        },
    };
    const testItemMap = {
        "/items/brewing_essence": { hrid: "/items/brewing_essence", name: "Brewing Essence", itemLevel: 1 },
        "/items/green_tea_leaf": {
            hrid: "/items/green_tea_leaf",
            name: "Green Tea Leaf",
            itemLevel: 10,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/brewing_essence", count: 2 }] },
        },
        "/items/rare_test_hat": {
            hrid: "/items/rare_test_hat",
            name: "Rare Test Hat",
            itemLevel: 50,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/brewing_essence", count: 5 }] },
        },
        "/items/swamp_essence": { hrid: "/items/swamp_essence", name: "Swamp Essence", itemLevel: 20 },
        "/items/vampire_fang": {
            hrid: "/items/vampire_fang",
            name: "Vampire Fang",
            itemLevel: 80,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/swamp_essence", count: 10 }] },
        },
        "/items/vampiric_bow": {
            hrid: "/items/vampiric_bow",
            name: "Vampiric Bow",
            itemLevel: 80,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/swamp_essence", count: 25 }] },
        },
        "/items/chimerical_essence": { hrid: "/items/chimerical_essence", name: "Chimerical Essence", itemLevel: 80 },
        "/items/chimerical_chest": { hrid: "/items/chimerical_chest", name: "Chimerical Chest", itemLevel: 80 },
    };
    st.actionDetailMap = testActionMap;
    st.itemDetailMap = testItemMap;
    st.cachedInitClientData = { actionDetailMap: testActionMap, itemDetailMap: testItemMap, combatMonsterDetailMap: testMonsterMap };
    st.characterSkillMap = { "/skills/alchemy": { skillHrid: "/skills/alchemy", level: 100 }, "/skills/foraging": { skillHrid: "/skills/foraging", level: 100 } };
    st.characterSkills = Object.values(st.characterSkillMap);

    dbg.importIctimePlusDataFromJson(JSON.stringify({
        version: 1,
        type: "ICTimePlus_ConfigExport",
        dungeonEntries: [{ itemHrid: "/items/chimerical_chest", dungeonTier: 0, partyCount: 5, runMinutes: 15, foods: [], drinks: [] }],
        combatEph: { zones: { "/actions/combat/swamp_planet": { parties: { "1": { activeTier: 0, tiers: { "0": { eph: 360, consumables: null, simMeta: null } } } } } } },
    }));

    const brewRows = dbg.buildEssenceSourceRows("/items/brewing_essence", 100);
    if (!brewRows.some((r) => r.sourceKind === "decompose" && r.sourceHrid === "/items/green_tea_leaf" && r.isPriced && !r.isRareDrop)) {
        throw new Error(`Expected non-rare priced decompose route for brewing_essence from green_tea_leaf, got ${JSON.stringify(brewRows)}`);
    }
    if (!brewRows.some((r) => r.sourceKind === "decompose" && r.sourceHrid === "/items/rare_test_hat" && r.isRareDrop)) {
        throw new Error("Expected rare_test_hat decompose row to be flagged isRareDrop=true");
    }
    if (
        dbg.isRareDropSourceItem("/items/green_tea_leaf") !== false ||
        dbg.isRareDropSourceItem("/items/burble_tea_leaf") !== false ||
        dbg.isRareDropSourceItem("/items/rare_test_hat") !== true ||
        dbg.isRareDropSourceItem("/items/vampire_fang") !== true ||
        dbg.isRareDropSourceItem("/items/vampiric_bow") !== true ||
        dbg.isRareDropSourceItem("/items/goggles") !== true ||
        dbg.isRareDropSourceItem("/items/magnifying_glass") !== true ||
        dbg.isRareDropSourceItem("/items/eye_of_the_watcher") !== true
    ) {
        throw new Error("isRareDropSourceItem classification mismatch");
    }
    const swampRows = dbg.buildEssenceSourceRows("/items/swamp_essence", 100);
    if (!swampRows.some((r) => r.sourceKind === "combat_eph" && r.sourceHrid === "/actions/combat/swamp_planet" && Math.abs(r.unitTotalSeconds - 5) < 1e-6)) {
        throw new Error(`Expected combat_eph route (5s/ea) for swamp_essence, got ${JSON.stringify(swampRows)}`);
    }
    if (!swampRows.some((r) => r.sourceKind === "decompose" && r.sourceHrid === "/items/vampire_fang" && r.isRareDrop)) {
        throw new Error("Expected combat rare drop vampire_fang decompose row to be flagged isRareDrop=true");
    }
    if (!swampRows.some((r) => r.sourceKind === "decompose" && r.sourceHrid === "/items/vampiric_bow" && r.isRareDrop)) {
        throw new Error("Expected combat-rare-crafted vampiric_bow decompose row to be flagged isRareDrop=true");
    }
    const chimRows = dbg.buildEssenceSourceRows("/items/chimerical_essence", 100);
    if (!chimRows.some((r) => r.sourceKind === "dungeon_chest" && r.sourceHrid === "/items/chimerical_chest" && r.isPriced)) {
        throw new Error(`Expected priced dungeon_chest route for chimerical_essence, got ${JSON.stringify(chimRows)}`);
    }
    console.log("  [PASS CHECK] Essence Source tab (skilling/combat/dungeon rows), 6-tab order, Settings cleanup & IO 2nd position");
}

// Test 34: Attached Essence Drop Offset (e.g. holy_milk gathering -> milking_essence) + Toggle
{
    console.log("\n=== Test 34: Attached Essence Drop Offset & Toggle ===");
    const storage = new Map();
    const simSandbox = {
        console, Math, Date, JSON, Array, Object, Map, Set, Number, String, Boolean, RegExp, Error, TypeError, RangeError, Promise,
        parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
        requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        AbortController, URL, URLSearchParams, Blob,
        location: { hostname: "www.milkywayidle.com", origin: "https://www.milkywayidle.com", href: "https://www.milkywayidle.com/", search: "" },
        navigator: { language: "zh-CN", languages: ["zh-CN"] },
        localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        document: { body: null, documentElement: { lang: "zh-CN" }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {} }) },
        GM_getValue: (k, d) => (storage.has(k) ? storage.get(k) : d),
        GM_setValue: (k, v) => storage.set(k, v),
        GM_addValueChangeListener: () => 0, GM_removeValueChangeListener: () => {},
        MutationObserver: class { observe() {} disconnect() {} },
        Element: class {}, HTMLElement: class {}, Node: { TEXT_NODE: 3 }, WebSocket: class { constructor() {} },
        addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), crypto: globalThis.crypto, queueMicrotask: (fn) => Promise.resolve().then(fn),
    };
    simSandbox.window = simSandbox;
    simSandbox.globalThis = simSandbox;
    simSandbox.unsafeWindow = simSandbox;
    simSandbox.self = simSandbox;
    vm.runInNewContext(src, simSandbox);
    const dbg = simSandbox.__ICTIME_DEBUG__;
    const st = dbg.state;

    const testActionMap = {
        "/actions/alchemy/decompose": { hrid: "/actions/alchemy/decompose", type: "/action_types/alchemy", baseTimeCost: 20e9, levelRequirement: { skillHrid: "/skills/alchemy", level: 1 } },
        "/actions/milking/holy_cow": {
            hrid: "/actions/milking/holy_cow",
            type: "/action_types/milking",
            baseTimeCost: 10e9,
            levelRequirement: { skillHrid: "/skills/milking", level: 80 },
            dropTable: [{ itemHrid: "/items/holy_milk", dropRate: 1, minCount: 1, maxCount: 1 }],
            essenceDropTable: [{ itemHrid: "/items/milking_essence", dropRate: 0.25, minCount: 1, maxCount: 1 }],
        },
    };
    const testItemMap = {
        "/items/milking_essence": { hrid: "/items/milking_essence", name: "Milking Essence", itemLevel: 1 },
        "/items/holy_milk": {
            hrid: "/items/holy_milk",
            name: "Holy Milk",
            itemLevel: 80,
            alchemyDetail: { bulkMultiplier: 1, decomposeItems: [{ itemHrid: "/items/milking_essence", count: 1 }] },
        },
    };
    st.actionDetailMap = testActionMap;
    st.itemDetailMap = testItemMap;
    st.cachedInitClientData = { actionDetailMap: testActionMap, itemDetailMap: testItemMap };
    st.characterSkillMap = {
        "/skills/alchemy": { skillHrid: "/skills/alchemy", level: 80 },
        "/skills/milking": { skillHrid: "/skills/milking", level: 80 },
    };
    st.characterSkills = Object.values(st.characterSkillMap);
    st.characterItems = [];
    st.characterItemByLocationMap = {};
    st.characterLoadoutDict = {};

    // Attached essence yield per holy_milk should be 0.25 (dropRate 0.25, 1 holy_milk/action)
    assertClose("attached milking_essence per holy_milk", dbg.getAttachedEssenceYieldPerItem("/items/holy_milk", "/items/milking_essence"), 0.25, 1e-9);

    // Default ON: expected essence per decompose = 0.6 (direct) + 0.25 (attached) = 0.85; total cost = 20 + 10 = 30 -> 30 / 0.85
    if (!dbg.isAttachedEssenceYieldEnabled()) throw new Error("Expected attached essence toggle default ON");
    const secOn = dbg.calculateItemSeconds("/items/milking_essence");
    assertClose("milking_essence seconds with attached ON", secOn, 30 / 0.85, 1e-6);

    const rowsOn = dbg.buildEssenceSourceRows("/items/milking_essence", 100);
    const noCatOn = rowsOn.find((r) => r.sourceHrid === "/items/holy_milk" && !r.catalystHrid);
    assertClose("essence panel row unitTotalSeconds ON", noCatOn.unitTotalSeconds, 30 / 0.85, 1e-6);

    // Toggle OFF: expected essence per decompose = 0.6 -> 30 / 0.6 = 50s
    dbg.setAttachedEssenceYieldEnabled(false);
    const secOff = dbg.calculateItemSeconds("/items/milking_essence");
    assertClose("milking_essence seconds with attached OFF", secOff, 50, 1e-6);

    const rowsOff = dbg.buildEssenceSourceRows("/items/milking_essence", 100);
    const noCatOff = rowsOff.find((r) => r.sourceHrid === "/items/holy_milk" && !r.catalystHrid);
    assertClose("essence panel row unitTotalSeconds OFF", noCatOff.unitTotalSeconds, 50, 1e-6);
    console.log(`  [PASS CHECK] Attached essence offset (ON=${secOn.toFixed(2)}s vs OFF=${secOff.toFixed(2)}s, panel & global tooltip exact match)`);
    if (!src.includes("@container ictime-root (max-width: 540px)") || !src.includes("ict-table-wrap") || !src.includes("ict-col-wide")) {
        throw new Error("Expected 450px responsive container query & sticky table classes in bundle");
    }
}

// =========================================================================
// Test 35: Narrow vs Wide Responsive Tab Mounting (MainPanel <-> Sidebar)
// =========================================================================
console.log("\n=== Test 35: Narrow vs Wide Responsive Tab Mounting ===");
{
    const fnStart = src.indexOf("function isTimeCalculatorRootVisible(");
    const fnEnd = src.indexOf("function syncTimeCalculatorPanelHiddenState(", fnStart);
    if (fnStart === -1 || fnEnd === -1) {
        throw new Error("Could not extract responsive getTimeCalculatorPanelRoots helpers from bundle");
    }
    const helperCode = src.slice(fnStart, fnEnd);

    class FakeEl {
        constructor(className, opts = {}) {
            this.className = className;
            this.isConnected = true;
            this._visible = opts.visible ?? true;
            this._isSidebar = opts.isSidebar ?? false;
            this._tabsContainer = opts.tabsContainer || null;
            this._tabPanelsContainer = opts.tabPanelsContainer || null;
        }
        getBoundingClientRect() {
            return this._visible ? { width: 400, height: 40 } : { width: 0, height: 0 };
        }
        getClientRects() {
            return this._visible ? [{ width: 400, height: 40 }] : [];
        }
        closest(sel) {
            if (sel.includes("GamePage_characterManagementPanel") && this._isSidebar) return this;
            return null;
        }
        querySelector(sel) {
            if (sel.includes("TabsComponent_tabsContainer")) return this._tabsContainer;
            if (sel.includes("TabsComponent_tabPanelsContainer")) return this._tabPanelsContainer;
            return null;
        }
    }

    const mainTabs = new FakeEl("TabsComponent_tabsContainer__3BDUp", { visible: true });
    const mainPanels = new FakeEl("TabsComponent_tabPanelsContainer__26mzo", { visible: true });
    const mainRoot = new FakeEl("CharacterManagement_tabsComponentContainer__3oI5G", {
        visible: true,
        isSidebar: false,
        tabsContainer: mainTabs,
        tabPanelsContainer: mainPanels,
    });

    const sideTabs = new FakeEl("TabsComponent_tabsContainer__3BDUp", { visible: true });
    const sidePanels = new FakeEl("TabsComponent_tabPanelsContainer__26mzo", { visible: true });
    const sideRoot = new FakeEl("CharacterManagement_tabsComponentContainer__3oI5G", {
        visible: true,
        isSidebar: true,
        tabsContainer: sideTabs,
        tabPanelsContainer: sidePanels,
    });

    const sandbox35 = {
        HTMLElement: FakeEl,
        getComputedStyle: (el) => ({ display: el._visible ? "block" : "none", visibility: "visible" }),
        document: {
            querySelectorAll: () => [mainRoot, sideRoot],
        },
    };
    vm.runInNewContext(`${helperCode}\nthis.getTimeCalculatorPanelRoots = getTimeCalculatorPanelRoots;`, sandbox35);

    // 1) Wide mode: both visible -> must prefer right sidebar
    const wideRes = sandbox35.getTimeCalculatorPanelRoots();
    if (wideRes.tabsContainer !== sideTabs || wideRes.tabPanelsContainer !== sidePanels) {
        throw new Error("Wide mode should prefer visible right-sidebar CharacterManagement container");
    }

    // 2) Narrow mode: sidebar hidden via CSS, MainPanel visible -> must pick MainPanel
    sideRoot._visible = false;
    sideTabs._visible = false;
    const narrowRes = sandbox35.getTimeCalculatorPanelRoots();
    if (narrowRes.tabsContainer !== mainTabs || narrowRes.tabPanelsContainer !== mainPanels) {
        throw new Error("Narrow mode should fall back to visible MainPanel CharacterManagement container");
    }

    // 3) Back to Wide mode: sidebar visible again -> switches back to sidebar
    sideRoot._visible = true;
    sideTabs._visible = true;
    const backWideRes = sandbox35.getTimeCalculatorPanelRoots();
    if (backWideRes.tabsContainer !== sideTabs || backWideRes.tabPanelsContainer !== sidePanels) {
        throw new Error("Returning to wide mode should re-select visible right-sidebar container");
    }

    // 4) Verify relocation, resize, nav-click, and visibility-aware DomMutationHub markers exist in bundle
    if (!src.includes("state.timeCalculatorResizeHandler") || !src.includes("state.timeCalculatorNavClickHandler") || !src.includes("state.timeCalculatorTabBinding") || !src.includes("const isTabButtonVisible = Boolean(")) {
        throw new Error("Expected resize handler, nav-click handler, visibility-aware DomMutationHub, and timeCalculatorTabBinding in bundle");
    }

    console.log("  [PASS CHECK] Wide prefers right sidebar, narrow falls back to visible MainPanel, visibility-aware DomMutationHub & nav-click wired");
}

// =========================================================================
// Test 36: Upstream v2.1.20 Rebase (WASM Engine, 3-State Gathering Credit, Zero Gem Time, Scrolls/Tasks)
// =========================================================================
console.log("\n=== Test 36: Upstream v2.1.20 Rebase & Shared Rust/WASM Engine ===");
{
    for (const marker2120 of [
        "function isOverflowZeroTimeItem(",
        "function isRawByproductCreditEnabled(",
        "const GATHERING_BYPRODUCTS = {",
        "function createGemPriceStep(",
        "function* solveGemPriceIterations(",
        "function createTeaTrialCalculator(",
        "function* iterateTeaRecommendations(",
        "function loadPanelTeaRecommendation(",
        "holyMilkOverflow",
        "arcaneLogOverflow",
        "radiantFiberOverflow",
        "eternalMilkRawByproductCredit",
        "eternalMilkProcessedByproductCredit",
        "zeroGemTime",
        "hideCombatSimulation",
        "updateCombatScrollHistory",
        "updateCombatTaskHistory",
        "loadCombatEngine",
        "state.createSharedWasmCombatWorker = () => makeWorker()",
        "function loadChineseNames(i18n)",
        "正在比较用茶组合…",
        "window.scheduler?.yield",
    ]) {
        if (!src.includes(marker2120)) {
            throw new Error(`Missing upstream v2.1.20 marker in bundle: ${marker2120}`);
        }
    }
    for (const removed2120 of [
        "function getCountExpectationAtScaledValue(",
        "function getActionSecondsWithTea(",
        "function getAlchemySecondsWithTea(",
        "function getAlchemyTeaBenefits(",
        "newGatheringByproductCredit",
        "SHYKAI_SIM_WORKER_CHUNK",
    ]) {
        if (src.includes(removed2120)) {
            throw new Error(`Expected removed symbol to be gone in v2.1.20: ${removed2120}`);
        }
    }

    // Verify linear processing formula in getDropExpectedCounts:
    // drop: min=1, max=1, rate=1, qtyMul=1, proc=0.2, abundance=0.1 -> total=1*(1+0.2)=1.2, converted=0.24, base=0.96, processed=0.12
    const fnStart = srcNorm.indexOf("function getDropExpectedCounts(");
    const fnEnd = srcNorm.indexOf("function getDirectDisplayOutputCountPerAction(", fnStart);
    if (fnStart === -1 || fnEnd === -1) {
        throw new Error("Could not extract getDropExpectedCounts from bundle");
    }
    const dropSandbox = {
        clamp01: (v) => Math.max(0, Math.min(1, Number(v) || 0)),
    };
    vm.runInNewContext(`${srcNorm.slice(fnStart, fnEnd)}\nthis.getDropExpectedCounts = getDropExpectedCounts;`, dropSandbox);
    const expCounts = dropSandbox.getDropExpectedCounts({ dropRate: 1, minCount: 1, maxCount: 1 }, 1, 0.2, 0.1);
    assertClose("v2.1.20 totalExpectedCount (abundance=0.1)", expCounts.totalExpectedCount, 1.2, 1e-9);
    assertClose("v2.1.20 baseItemExpectedCount (proc=0.2)", expCounts.baseItemExpectedCount, 0.96, 1e-9);
    assertClose("v2.1.20 processedItemExpectedCount (lone 50%)", expCounts.processedItemExpectedCount, 0.12, 1e-9);
    console.log("  [PASS CHECK] Upstream v2.1.20 rebase, 3-state gathering credit, zeroGemTime, & shared Rust/WASM engine verified");
}

// =========================================================================
// Test 37: Current Party 2P / 3P Simulation Integration & Floating Window Write-Back
// =========================================================================
console.log("\n=== Test 37: Current Party 2P/3P WASM Simulation & Write-Back ===");
{
    for (const markerParty of [
        "state.getCurrentPartySimInfo =",
        "state.collectCurrentPartyForSim =",
        "function applyPartySimResultToZone(",
        "async function runCurrentPartyCombatSim(",
        "function importPartyEphFromFloatingReport(",
        "function partyEphImportButton(",
        'data-a="importPartyEph"',
        "H.debuffOnLevelGap=c.debuffOnLevelGap?.[b]??0",
        "teamMaxDeathsPerHour",
    ]) {
        if (!src.includes(markerParty)) {
            throw new Error(`Missing 2P/3P party simulation marker in bundle: ${markerParty}`);
        }
    }

    // 37a. Live 2P Rust/WASM simulation with selfIndex=1, Lucky Coffee + Community Buff + Level Gap
    const mkPlayer = (lv, hasLucky, comDropLv) => ({
        raw: {
            staminaLevel: lv,
            intelligenceLevel: lv,
            attackLevel: lv,
            meleeLevel: lv,
            defenseLevel: lv,
            rangedLevel: lv,
            magicLevel: lv,
            equipment: {
                "/equipment_types/main_hand": { hrid: "/items/holy_sword", enhancementLevel: 12 },
                "/equipment_types/off_hand": { hrid: "/items/holy_buckler", enhancementLevel: 10 },
                "/equipment_types/body": { hrid: "/items/holy_plate_body", enhancementLevel: 10 },
                "/equipment_types/legs": { hrid: "/items/holy_plate_legs", enhancementLevel: 10 },
            },
            characterTalismans: [],
            food: [null, null, null],
            drinks: [
                hasLucky
                    ? { hrid: "/items/lucky_coffee", triggers: realFullGameData.itemDetailMap["/items/lucky_coffee"].consumableDetail.defaultCombatTriggers }
                    : null,
                null,
                null,
            ],
            abilities: [null, null, null, null, null],
            houseRooms: {},
            achievements: {},
            guildCombatBuffs: [],
        },
        buffs: comDropLv > 0 ? [{ key: "comDrop", value: comDropLv, end: Date.now() + 86400e3 }] : [],
    });

    const pCarry = mkPlayer(140, false, 0);
    const pSelf = mkPlayer(100, true, 20);
    const party2pRes = await runWasmWorkerJob({
        zoneHrid: "/actions/combat/smelly_planet",
        difficultyTier: 0,
        hours: 24,
        people: [pCarry, pSelf],
        selfIndex: 1,
    });
    if (!(party2pRes.encountersPerHour > 0) || party2pRes.deathsPerHour !== 0) {
        throw new Error(`Unexpected 2P WASM sim result: ${JSON.stringify(party2pRes)}`);
    }
    assertClose("Live 2P WASM selfIndex=1 Lucky Coffee dropRatePct", party2pRes.dropRatePct, 15, 0.05);
    assertClose("Live 2P WASM selfIndex=1 Community Lv20 dropQtyPct", party2pRes.dropQtyPct, 29.5, 0.05);
    if (!(party2pRes.debuffOnLevelGap < -0.5)) {
        throw new Error(`Expected negative debuffOnLevelGap for Lv100 paired with Lv140, got ${party2pRes.debuffOnLevelGap}`);
    }

    // 37b. applyPartySimResultToZone writes 2P/3P with simMeta, preserves 1P, and competes in getCombatDropTimeMap
    const prevZones = api.combatEphState.zones;
    const prevActionMap37 = state.actionDetailMap;
    const prevMonsterMap37 = state.cachedInitClientData.combatMonsterDetailMap;
    const prevItemMap37 = state.itemDetailMap;
    const prevDropCache37 = state.combatDropPlanMapCache;
    try {
        state.actionDetailMap = realFullGameData.actionDetailMap;
        state.cachedInitClientData.combatMonsterDetailMap = realFullGameData.combatMonsterDetailMap;
        state.itemDetailMap = realFullGameData.itemDetailMap;
        api.combatEphState.zones = {
            "/actions/combat/swamp_planet": {
                parties: {
                    "1": {
                        activeTier: 0,
                        tiers: {
                            "0": { eph: 100, consumables: [], simMeta: { allUnsafe: false, loadoutName: "1P单刷", dropRatePct: 0, dropQtyPct: 0, rareFindPct: 0 } },
                        },
                    },
                },
            },
        };
        const ok2p = api.applyPartySimResultToZone(
            "/actions/combat/swamp_planet",
            3,
            2,
            2,
            {
                encountersPerHour: 480,
                deathsPerHour: 0,
                teamMaxDeathsPerHour: 0,
                simulatedHours: 24,
                actualConsumables: [{ itemHrid: "/items/lucky_coffee", perHour: 12 }],
                dropRatePct: 15,
                dropQtyPct: 29.5,
                rareFindPct: 0,
                debuffOnLevelGap: 0,
            },
            {
                source: "party_sim",
                partyMembers: ["玩家A", "我"],
                loadoutName: "2P 队伍模拟",
                simHours: 24,
                save: false,
            }
        );
        if (!ok2p) throw new Error("applyPartySimResultToZone returned false for valid 2P planet");

        // Reject solo-only monster (maxPartySize = 1)
        const badSolo = api.applyPartySimResultToZone("/actions/combat/fly", 1, 2, 0, { encountersPerHour: 500 }, { save: false });
        if (badSolo) throw new Error("applyPartySimResultToZone must reject 2P on maxPartySize=1 solo zone");

        // Verify 1P untouched & 2P simMeta preserved through normalizeCombatZoneEntry
        const normSwamp = api.normalizeCombatZoneEntry(api.combatEphState.zones["/actions/combat/swamp_planet"], 3);
        if (normSwamp.parties["1"]?.tiers?.["0"]?.eph !== 100) {
            throw new Error("2P party write must not overwrite 1P");
        }
        if (normSwamp.parties["2"]?.eph !== 480 || normSwamp.parties["2"]?.tier !== 2 || normSwamp.parties["2"]?.simMeta?.dropQtyPct !== 29.5 || normSwamp.parties["2"]?.simMeta?.partyMembers?.length !== 2) {
            throw new Error(`2P simMeta not preserved: ${JSON.stringify(normSwamp.parties["2"])}`);
        }

        // Verify 2P wins global min drop time over slower 1P (480 EPH / 2P * T2 * 1.15 * 1.295 >> 100 EPH / 1P * T0)
        state.combatDropPlanMapCache = null;
        const dropMap37 = api.getCombatDropTimeMap();
        const swampPlan = Array.from(dropMap37.values()).find((p) => p.zoneHrid === "/actions/combat/swamp_planet");
        if (!swampPlan || swampPlan.partySize !== 2 || swampPlan.tier !== 2) {
            throw new Error(`Expected 2P T2 to win swamp_planet drop pricing, got ${JSON.stringify(swampPlan)}`);
        }

        // Verify debuffOnLevelGap scales drops proportionally in computeZoneExpectedDropsPerHour
        const zoneAct = realFullGameData.actionDetailMap["/actions/combat/swamp_planet"];
        const dphNoGap = api.computeZoneExpectedDropsPerHour(zoneAct, {
            eph: 400, tier: 0, partySize: 2, consumables: [],
            simMeta: { allUnsafe: false, dropRatePct: 0, dropQtyPct: 0, rareFindPct: 0, debuffOnLevelGap: 0 },
        });
        const dphHalfGap = api.computeZoneExpectedDropsPerHour(zoneAct, {
            eph: 400, tier: 0, partySize: 2, consumables: [],
            simMeta: { allUnsafe: false, dropRatePct: 0, dropQtyPct: 0, rareFindPct: 0, debuffOnLevelGap: -0.5 },
        });
        const sampleKey = Array.from(dphNoGap.keys())[0];
        assertClose("debuffOnLevelGap -50% drop ratio", dphHalfGap.get(sampleKey) / dphNoGap.get(sampleKey), 0.5, 1e-6);

        // Verify shouldPruneHigherTiers triggers when teammate dies even if self deaths = 0
        if (!api.shouldPruneHigherTiers({ encounters: 100, deathsPerHour: 0, teamMaxDeathsPerHour: 0.5 }, 0)) {
            throw new Error("Expected teamMaxDeathsPerHour > 0 to prune higher tiers when maxDeathsPerHour = 0");
        }
    } finally {
        api.combatEphState.zones = prevZones;
        state.actionDetailMap = prevActionMap37;
        state.cachedInitClientData.combatMonsterDetailMap = prevMonsterMap37;
        state.itemDetailMap = prevItemMap37;
        state.combatDropPlanMapCache = prevDropCache37;
    }

    console.log(
        `  [PASS CHECK] Live 2P Rust/WASM (Swamp T2 EPH=${party2pRes.encountersPerHour.toFixed(1)}, gap=${party2pRes.debuffOnLevelGap.toFixed(2)}), 2P/3P simMeta preservation, team death pruning & global pricing`
    );
}

console.log("\nALL REFACTORED ICTIME-MOD VERIFICATION TESTS PASSED!");
