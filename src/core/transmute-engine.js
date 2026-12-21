    // =========================================================================
    // [ICTime-Mod] Unified Transmutation Graph Index & Rare Chain Engine
    // - O(1) reverse lookup index for all transmutable items & openable chests
    // - Exact absorbing Markov chain solver: (I - P_AA)^{-1}
    // - Declarative Rare Chain Registry for Tooltip pricing + Inventory Planner
    // =========================================================================
    const RARE_TRANSMUTE_CHAIN_DEFS = [
        {
            id: "sunstone",
            icon: "☀️",
            labelZh: "太阳石",
            labelEn: "Sunstone",
            descZh: "6 种基础宝石 (+ 宝箱) 循环转化太阳石；默认保留星光碎片。",
            descEn: "6 base gems (+ chests) cycled into Sunstone; Star Fragments kept by default.",
            targetHrids: ["/items/sunstone"],
            defaultRecycle: [
                "/items/pearl", "/items/amber", "/items/garnet",
                "/items/jade", "/items/amethyst", "/items/moonstone",
            ],
            sources: [
                "/items/pearl", "/items/amber", "/items/garnet",
                "/items/jade", "/items/amethyst", "/items/moonstone",
                "/items/star_fragment", "/items/shard_of_protection",
                "/items/small_treasure_chest", "/items/medium_treasure_chest", "/items/large_treasure_chest",
                "/items/small_artisans_crate", "/items/medium_artisans_crate", "/items/large_artisans_crate",
                "/items/chimerical_chest", "/items/sinister_chest", "/items/enchanted_chest", "/items/pirate_chest",
            ],
            intermediates: [
                "/items/pearl", "/items/amber", "/items/garnet",
                "/items/jade", "/items/amethyst", "/items/moonstone",
                "/items/star_fragment", "/items/shard_of_protection",
            ],
            tooltipPriced: false, // Handled by ICTime's coupled gem-mirror-philo solver
        },
        {
            id: "guzzling_energy",
            icon: "🥤",
            labelZh: "暴饮能量",
            labelEn: "Guzzling Energy",
            descZh: "4 种高阶功能茶（工匠/祝福/催化/效率）及究极茶/咖啡循环转化为暴饮能量。",
            descEn: "High-tier functional teas & Ultra drinks cycled into Guzzling Energy.",
            targetHrids: ["/items/guzzling_energy"],
            defaultRecycle: [
                "/items/artisan_tea", "/items/blessed_tea", "/items/catalytic_tea", "/items/efficiency_tea",
                "/items/ultra_alchemy_tea", "/items/ultra_brewing_tea", "/items/ultra_cheesesmithing_tea",
                "/items/ultra_cooking_tea", "/items/ultra_crafting_tea", "/items/ultra_enhancing_tea",
                "/items/ultra_foraging_tea", "/items/ultra_milking_tea", "/items/ultra_tailoring_tea",
                "/items/ultra_woodcutting_tea", "/items/ultra_attack_coffee", "/items/ultra_defense_coffee",
                "/items/ultra_intelligence_coffee", "/items/ultra_magic_coffee", "/items/ultra_melee_coffee",
                "/items/ultra_ranged_coffee", "/items/ultra_stamina_coffee",
            ],
            sources: null, // Auto-discovered from reverse index
            intermediates: null,
            tooltipPriced: true,
            pricingPools: [
                {
                    id: "tier75_teas",
                    recycle: ["/items/artisan_tea", "/items/blessed_tea", "/items/catalytic_tea", "/items/efficiency_tea"],
                    entryCandidates: ["/items/artisan_tea", "/items/blessed_tea", "/items/catalytic_tea", "/items/efficiency_tea"],
                    catalysts: ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"],
                },
                {
                    id: "ultra_drinks",
                    autoFromTarget: true,
                    skipWhenComputingPhilo: true,
                    exclude: ["/items/gluttonous_energy", "/items/guzzling_energy", "/items/artisan_tea", "/items/blessed_tea", "/items/catalytic_tea", "/items/efficiency_tea"],
                    catalysts: ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"],
                },
            ],
        },
        {
            id: "prime_catalyst",
            icon: "🧪",
            labelZh: "至高催化剂",
            labelEn: "Prime Catalyst",
            descZh: "3 种基础催化剂（点金/分解/转化）完整循环转化出至高催化剂。",
            descEn: "All 3 base catalysts cycled into Prime Catalyst.",
            targetHrids: ["/items/prime_catalyst"],
            defaultRecycle: [
                "/items/catalyst_of_coinification",
                "/items/catalyst_of_decomposition",
                "/items/catalyst_of_transmutation",
            ],
            sources: [
                "/items/catalyst_of_coinification",
                "/items/catalyst_of_decomposition",
                "/items/catalyst_of_transmutation",
            ],
            intermediates: [
                "/items/catalyst_of_coinification",
                "/items/catalyst_of_decomposition",
                "/items/catalyst_of_transmutation",
            ],
            tooltipPriced: true,
            pricingPools: [
                {
                    id: "base_catalysts_cycle",
                    recycle: [
                        "/items/catalyst_of_coinification",
                        "/items/catalyst_of_decomposition",
                        "/items/catalyst_of_transmutation",
                    ],
                    // Use coinification/decomposition as cycle-free entry points (transmutation catalyst crafts from enhancing essence)
                    entryCandidates: [
                        "/items/catalyst_of_coinification",
                        "/items/catalyst_of_decomposition",
                    ],
                    catalysts: [""],
                },
            ],
        },
        {
            id: "butter_of_proficiency",
            icon: "🧈",
            labelZh: "精通之油",
            labelEn: "Butter of Proficiency",
            descZh: "专精之线 / 洞察之枝互转，以及神圣系与相关高阶装备转化获取精通之油。",
            descEn: "Thread/Branch mutual transmutation & Holy gear routes into Butter of Proficiency.",
            targetHrids: ["/items/butter_of_proficiency"],
            defaultRecycle: [
                "/items/thread_of_expertise",
                "/items/branch_of_insight",
            ],
            sources: null,
            intermediates: [
                "/items/thread_of_expertise",
                "/items/branch_of_insight",
            ],
            tooltipPriced: false,
        },
        {
            id: "thread_of_expertise",
            icon: "🧵",
            labelZh: "专精之线",
            labelEn: "Thread of Expertise",
            descZh: "精通之油 / 洞察之枝互转，以及暗影 / 光辉等高阶装备转化获取专精之线。",
            descEn: "Butter/Branch mutual transmutation & Umbral/Radiant gear routes into Thread of Expertise.",
            targetHrids: ["/items/thread_of_expertise"],
            defaultRecycle: [
                "/items/butter_of_proficiency",
                "/items/branch_of_insight",
            ],
            sources: null,
            intermediates: [
                "/items/butter_of_proficiency",
                "/items/branch_of_insight",
            ],
            tooltipPriced: false,
        },
        {
            id: "branch_of_insight",
            icon: "🌿",
            labelZh: "洞察之枝",
            labelEn: "Branch of Insight",
            descZh: "精通之油 / 专精之线互转，以及奥术系等高阶装备转化获取洞察之枝。",
            descEn: "Butter/Thread mutual transmutation & Arcane gear routes into Branch of Insight.",
            targetHrids: ["/items/branch_of_insight"],
            defaultRecycle: [
                "/items/butter_of_proficiency",
                "/items/thread_of_expertise",
            ],
            sources: null,
            intermediates: [
                "/items/butter_of_proficiency",
                "/items/thread_of_expertise",
            ],
            tooltipPriced: false,
        },
        {
            id: "mirror_of_protection",
            icon: "🪞",
            labelZh: "保护之镜",
            labelEn: "Mirror of Protection",
            descZh: "贤者之石碎片、大型工匠匣、贤者之石等转化或开箱获取保护之镜。",
            descEn: "Crushed Philosopher's Stone, crates, and Philosopher's Stone -> Mirror of Protection.",
            targetHrids: ["/items/mirror_of_protection"],
            defaultRecycle: ["/items/crushed_philosophers_stone"],
            sources: [
                "/items/crushed_philosophers_stone", "/items/prime_catalyst",
                "/items/butter_of_proficiency", "/items/thread_of_expertise", "/items/branch_of_insight",
                "/items/large_artisans_crate", "/items/philosophers_stone",
            ],
            intermediates: [
                "/items/crushed_philosophers_stone", "/items/prime_catalyst",
                "/items/crushed_sunstone", "/items/crushed_moonstone",
            ],
            tooltipPriced: false,
        },
        {
            id: "shard_of_protection",
            icon: "🛡️",
            labelZh: "保护碎片",
            labelEn: "Shard of Protection",
            descZh: "星光碎片与各阶工匠匣转化或开箱获取保护碎片。",
            descEn: "Star Fragments & Artisan Crates -> Shard of Protection.",
            targetHrids: ["/items/shard_of_protection"],
            defaultRecycle: [],
            sources: null,
            intermediates: ["/items/star_fragment"],
            tooltipPriced: false,
        },
        {
            id: "philosophers_stone",
            icon: "🔮",
            labelZh: "贤者之石",
            labelEn: "Philosopher's Stone",
            descZh: "太阳石、保护之镜、高阶装备与精炼披风冲击贤者之石；打开「贤者之石碎片」循环可连带计入首领与战斗掉落材料。",
            descEn: "Sunstone, Mirror of Protection, and endgame gear -> Philosopher's Stone.",
            targetHrids: ["/items/philosophers_stone"],
            defaultRecycle: ["/items/sunstone", "/items/mirror_of_protection", "/items/crushed_philosophers_stone"],
            sources: null,
            intermediates: [
                "/items/sunstone", "/items/mirror_of_protection", "/items/crushed_philosophers_stone",
                "/items/moonstone", "/items/star_fragment",
            ],
            tooltipPriced: false,
        },
        {
            id: "custom",
            icon: "🔍",
            labelZh: "自定义目标",
            labelEn: "Custom Target",
            descZh: "收纳贪食能量、太阳石碎片、贤者之石碎片、技能书、护符、钥匙碎片等全可转化物品。",
            descEn: "Includes Gluttonous Energy, Crushed Sunstone, Crushed Philo, books, charms, and all transmutable items.",
            targetHrids: ["/items/gluttonous_energy"],
            defaultRecycle: [],
            sources: null,
            intermediates: null,
            tooltipPriced: false,
        },
        {
            id: "gluttonous_energy",
            hiddenInPanel: true,
            icon: "🍰",
            labelZh: "贪食能量",
            labelEn: "Gluttonous Energy",
            descZh: "高阶食物循环转化为贪食能量。",
            descEn: "High-tier foods cycled into Gluttonous Energy.",
            targetHrids: ["/items/gluttonous_energy"],
            defaultRecycle: [
                "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
                "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
                "/items/dragon_fruit_gummy", "/items/marsberry_donut",
            ],
            sources: [
                "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
                "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
                "/items/dragon_fruit_gummy", "/items/marsberry_donut", "/items/guzzling_energy",
            ],
            intermediates: [
                "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
                "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
                "/items/dragon_fruit_gummy", "/items/marsberry_donut", "/items/guzzling_energy",
            ],
            tooltipPriced: true,
            pricingPools: [
                {
                    id: "high_tier_foods",
                    recycle: [
                        "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
                        "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
                        "/items/dragon_fruit_gummy", "/items/marsberry_donut",
                    ],
                    entryCandidates: [
                        "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
                        "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
                        "/items/dragon_fruit_gummy", "/items/marsberry_donut",
                    ],
                    catalysts: ["", "/items/catalyst_of_transmutation", "/items/prime_catalyst"],
                },
            ],
        },
    ];

    const CUSTOM_TARGET_PRESET_RECYCLE = {
        "/items/gluttonous_energy": [
            "/items/spaceberry_cake", "/items/star_fruit_yogurt", "/items/dragon_fruit_yogurt",
            "/items/marsberry_cake", "/items/spaceberry_donut", "/items/star_fruit_gummy",
            "/items/dragon_fruit_gummy", "/items/marsberry_donut",
        ],
        "/items/crushed_sunstone": [
            "/items/crushed_pearl", "/items/crushed_amber", "/items/crushed_garnet",
            "/items/crushed_jade", "/items/crushed_amethyst", "/items/crushed_moonstone",
        ],
        "/items/crushed_philosophers_stone": [],
    };

    const SKILLING_RARE_GROUP_HRIDS = [
        "/items/butter_of_proficiency",
        "/items/thread_of_expertise",
        "/items/branch_of_insight",
    ];

    const ATTACHED_RARE_TOGGLE_STORAGE_KEY = "ICTime_IncludeAttachedRareYield_v1";

    function isAttachedRareYieldEnabled() {
        if (typeof state.includeAttachedRareYield !== "boolean") {
            try {
                const raw = localStorage.getItem(ATTACHED_RARE_TOGGLE_STORAGE_KEY);
                state.includeAttachedRareYield = raw !== "0";
            } catch (_err) {
                state.includeAttachedRareYield = true;
            }
        }
        return state.includeAttachedRareYield;
    }

    function setAttachedRareYieldEnabled(enabled) {
        const next = Boolean(enabled);
        state.includeAttachedRareYield = next;
        try {
            localStorage.setItem(ATTACHED_RARE_TOGGLE_STORAGE_KEY, next ? "1" : "0");
        } catch (_err) {}
        if (typeof _rareChainReverseCache !== "undefined") {
            _rareChainReverseCache = null;
        }
        clearCaches();
        if (typeof refreshOpenTooltips === "function") refreshOpenTooltips();
        if (typeof hideIctimeDetailPanel === "function") hideIctimeDetailPanel();
    }

    const RARE_CHAIN_BY_TARGET = new Map();
    for (const def of RARE_TRANSMUTE_CHAIN_DEFS) {
        if (def.tooltipPriced) {
            for (const targetHrid of def.targetHrids) {
                RARE_CHAIN_BY_TARGET.set(targetHrid, def);
            }
        }
    }

    let _cachedGraphItemMapRef = null;
    let _cachedGraphOpenMapRef = null;
    let _transmuteReverseIndex = new Map();
    let _openableReverseIndex = new Map();

    function ensureTransmuteGraphIndex() {
        const itemMap = state.itemDetailMap;
        const openMap = state.cachedInitClientData?.openableLootDropMap || null;
        if (!itemMap) {
            return { transmuteRev: _transmuteReverseIndex, openableRev: _openableReverseIndex };
        }
        if (itemMap === _cachedGraphItemMapRef && openMap === _cachedGraphOpenMapRef) {
            return { transmuteRev: _transmuteReverseIndex, openableRev: _openableReverseIndex };
        }

        const transmuteRev = new Map();
        const openableRev = new Map();

        for (const [sourceHrid, item] of Object.entries(itemMap)) {
            const table = item?.alchemyDetail?.transmuteDropTable;
            if (!Array.isArray(table) || table.length === 0) continue;
            for (let i = 0; i < table.length; i += 1) {
                const drop = table[i];
                const targetHrid = drop?.itemHrid;
                if (!targetHrid) continue;
                const avgCount = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                const dropRate = Number(drop.dropRate || 0);
                if (dropRate <= 0 || avgCount <= 0) continue;
                let list = transmuteRev.get(targetHrid);
                if (!list) {
                    list = [];
                    transmuteRev.set(targetHrid, list);
                }
                list.push({ sourceHrid, dropRate, avgCount, expected: dropRate * avgCount });
            }
        }

        if (openMap && typeof openMap === "object") {
            for (const [chestHrid, drops] of Object.entries(openMap)) {
                if (!Array.isArray(drops)) continue;
                for (let i = 0; i < drops.length; i += 1) {
                    const drop = drops[i];
                    const targetHrid = drop?.itemHrid;
                    if (!targetHrid) continue;
                    const avgCount = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                    const dropRate = Number(drop.dropRate || 0);
                    if (dropRate <= 0 || avgCount <= 0) continue;
                    let list = openableRev.get(targetHrid);
                    if (!list) {
                        list = [];
                        openableRev.set(targetHrid, list);
                    }
                    list.push({ chestHrid, dropRate, avgCount, expected: dropRate * avgCount });
                }
            }
        }

        _cachedGraphItemMapRef = itemMap;
        _cachedGraphOpenMapRef = openMap;
        _transmuteReverseIndex = transmuteRev;
        _openableReverseIndex = openableRev;
        return { transmuteRev, openableRev };
    }

    function invertMatrixGaussian(matrix) {
        const n = matrix.length;
        if (n === 0) return [];
        const aug = new Array(n);
        for (let i = 0; i < n; i += 1) {
            const row = new Float64Array(2 * n);
            for (let j = 0; j < n; j += 1) row[j] = matrix[i][j];
            row[n + i] = 1;
            aug[i] = row;
        }
        for (let col = 0; col < n; col += 1) {
            let piv = col;
            let maxAbs = Math.abs(aug[col][col]);
            for (let r = col + 1; r < n; r += 1) {
                const v = Math.abs(aug[r][col]);
                if (v > maxAbs) { maxAbs = v; piv = r; }
            }
            if (maxAbs < 1e-12) return null;
            if (piv !== col) {
                const tmp = aug[col];
                aug[col] = aug[piv];
                aug[piv] = tmp;
            }
            const pivRow = aug[col];
            const diag = pivRow[col];
            for (let c = col; c < 2 * n; c += 1) pivRow[c] /= diag;
            for (let r = 0; r < n; r += 1) {
                if (r === col) continue;
                const row = aug[r];
                const factor = row[col];
                if (factor === 0) continue;
                for (let c = col; c < 2 * n; c += 1) row[c] -= factor * pivRow[c];
            }
        }
        const inv = new Array(n);
        for (let i = 0; i < n; i += 1) {
            const row = new Array(n);
            for (let j = 0; j < n; j += 1) row[j] = aug[i][n + j];
            inv[i] = row;
        }
        return inv;
    }

    function solveTransmuteMarkovChain({
        targetHrids,
        activeHrids,
        sourceHrids,
        inventoryMap = null,
        actionSummary,
        catalystItemHrid = "",
        teaSecondsPerAction = 0,
    }) {
        const itemMap = state.itemDetailMap;
        const openMap = state.cachedInitClientData?.openableLootDropMap || {};
        if (!itemMap || !actionSummary) return null;

        const targetSet = new Set(targetHrids);
        const activeList = Array.from(activeHrids).filter(
            (hrid) => !targetSet.has(hrid) && itemMap[hrid]?.alchemyDetail?.transmuteDropTable?.length > 0
        );
        const idxA = new Map();
        activeList.forEach((hrid, idx) => idxA.set(hrid, idx));
        const n = activeList.length;

        const baseActionSec = Number(actionSummary.seconds || 20);
        const teaSecBase = Math.max(0, Number(teaSecondsPerAction || 0));

        function oneStep(hrid) {
            const item = itemMap[hrid];
            const ad = item?.alchemyDetail;
            if (!ad?.transmuteDropTable?.length) {
                const openDrops = openMap[hrid];
                if (Array.isArray(openDrops) && openDrops.length > 0) {
                    const toA = [];
                    const toStopped = new Map();
                    for (let i = 0; i < openDrops.length; i += 1) {
                        const d = openDrops[i];
                        const exp = Number(d.dropRate || 0) * (Number(d.minCount || 0) + Number(d.maxCount || 0)) / 2;
                        if (exp <= 0) continue;
                        const aIdx = idxA.get(d.itemHrid);
                        if (aIdx !== undefined) toA.push([aIdx, exp]);
                        else toStopped.set(d.itemHrid, (toStopped.get(d.itemHrid) || 0) + exp);
                    }
                    return { toA, toStopped, actions: 0, cats: 0, coins: 0, actionSec: 0, teaSec: 0, rate: 1, isChest: true, bulk: 1, maxCount: 2 };
                }
                return { toA: [], toStopped: new Map(), actions: 0, cats: 0, coins: 0, actionSec: 0, teaSec: 0, rate: 0, isChest: false, bulk: 1, maxCount: 1 };
            }

            const bulk = Math.max(1, Number(ad.bulkMultiplier || 1));
            const p = getAlchemyTransmuteSuccessChance(hrid, actionSummary, catalystItemHrid);
            const effMult = Math.max(1, 1 + getAlchemyDecomposeEfficiencyFraction(hrid, actionSummary));
            const actionsPerUnit = 1 / bulk;
            const catsPerUnit = actionsPerUnit * p;
            const coinPerUnit = Math.max(50, Math.floor(Number(item.sellPrice || 0) / 5));
            const actionSecPerUnit = (actionsPerUnit * baseActionSec) / effMult;
            const teaSecPerUnit = (actionsPerUnit * teaSecBase) / effMult;

            const toA = [];
            const toStopped = new Map();
            let maxCount = 1;
            const table = ad.transmuteDropTable;
            for (let i = 0; i < table.length; i += 1) {
                const d = table[i];
                const mx = Number(d.maxCount || 1);
                if (mx > maxCount) maxCount = mx;
                const avg = (Number(d.minCount || 0) + mx) / 2;
                const exp = actionsPerUnit * p * Number(d.dropRate || 0) * avg;
                if (exp <= 0) continue;
                const aIdx = idxA.get(d.itemHrid);
                if (aIdx !== undefined) toA.push([aIdx, exp]);
                else toStopped.set(d.itemHrid, (toStopped.get(d.itemHrid) || 0) + exp);
            }
            return { toA, toStopped, actions: actionsPerUnit, cats: catsPerUnit, coins: coinPerUnit, actionSec: actionSecPerUnit, teaSec: teaSecPerUnit, rate: p, isChest: false, bulk, maxCount };
        }

        const stepA = activeList.map(oneStep);
        const IminusP = Array.from({ length: n }, (_, i) => {
            const row = new Array(n).fill(0);
            row[i] = 1;
            return row;
        });
        for (let i = 0; i < n; i += 1) {
            for (const [j, prob] of stepA[i].toA) {
                IminusP[i][j] -= prob;
            }
        }

        const N = n > 0 ? invertMatrixGaussian(IminusP) : [];
        if (n > 0 && !N) {
            return { singular: true, unitStats: new Map() };
        }

        const immTargetA = stepA.map((st) => {
            let sum = 0;
            for (const t of targetHrids) sum += st.toStopped.get(t) || 0;
            return sum;
        });

        const targetPerA = new Float64Array(n);
        const actionsPerA = new Float64Array(n);
        const catsPerA = new Float64Array(n);
        const coinsPerA = new Float64Array(n);
        const actionSecPerA = new Float64Array(n);
        const teaSecPerA = new Float64Array(n);

        for (let i = 0; i < n; i += 1) {
            let tg = 0, ac = 0, ct = 0, cn = 0, as = 0, ts = 0;
            const rowN = N[i];
            for (let j = 0; j < n; j += 1) {
                const nij = rowN[j];
                if (nij === 0) continue;
                tg += nij * immTargetA[j];
                ac += nij * stepA[j].actions;
                ct += nij * stepA[j].cats;
                cn += nij * stepA[j].coins;
                as += nij * stepA[j].actionSec;
                ts += nij * stepA[j].teaSec;
            }
            targetPerA[i] = tg;
            actionsPerA[i] = ac;
            catsPerA[i] = ct;
            coinsPerA[i] = cn;
            actionSecPerA[i] = as;
            teaSecPerA[i] = ts;
        }

        const allSingleParticleActive = stepA.every((st) => st.bulk === 1 && st.maxCount <= 1);

        function evalSource(hrid) {
            const aIdx = idxA.get(hrid);
            if (aIdx !== undefined) {
                const byproducts = new Map();
                const rowN = N[aIdx];
                for (let j = 0; j < n; j += 1) {
                    const nij = rowN[j];
                    if (nij === 0) continue;
                    for (const [bh, bv] of stepA[j].toStopped.entries()) {
                        if (!targetSet.has(bh)) byproducts.set(bh, (byproducts.get(bh) || 0) + nij * bv);
                    }
                }
                return {
                    expectedTarget: targetPerA[aIdx],
                    expectedActions: actionsPerA[aIdx],
                    expectedCatalysts: catsPerA[aIdx],
                    expectedCoins: coinsPerA[aIdx],
                    expectedActionSeconds: actionSecPerA[aIdx],
                    expectedTeaSeconds: teaSecPerA[aIdx],
                    rate: stepA[aIdx].rate,
                    isChest: false,
                    singleParticle: allSingleParticleActive,
                    byproducts,
                };
            }
            const st = oneStep(hrid);
            let tg = 0;
            for (const t of targetHrids) tg += st.toStopped.get(t) || 0;
            let ac = st.actions, ct = st.cats, cn = st.coins, as = st.actionSec, ts = st.teaSec;
            const byproducts = new Map();
            for (const [bh, bv] of st.toStopped.entries()) {
                if (!targetSet.has(bh)) byproducts.set(bh, bv);
            }
            for (const [j, exp] of st.toA) {
                tg += exp * targetPerA[j];
                ac += exp * actionsPerA[j];
                ct += exp * catsPerA[j];
                cn += exp * coinsPerA[j];
                as += exp * actionSecPerA[j];
                ts += exp * teaSecPerA[j];
                const rowN = N[j];
                for (let k = 0; k < n; k += 1) {
                    const njk = rowN[k];
                    if (njk === 0) continue;
                    for (const [bh, bv] of stepA[k].toStopped.entries()) {
                        if (!targetSet.has(bh)) byproducts.set(bh, (byproducts.get(bh) || 0) + exp * njk * bv);
                    }
                }
            }
            return {
                expectedTarget: tg,
                expectedActions: ac,
                expectedCatalysts: ct,
                expectedCoins: cn,
                expectedActionSeconds: as,
                expectedTeaSeconds: ts,
                rate: st.rate,
                isChest: st.isChest,
                singleParticle: !st.isChest && st.bulk === 1 && st.maxCount <= 1 && allSingleParticleActive,
                byproducts,
            };
        }

        const unitStats = new Map();
        for (const hrid of sourceHrids) {
            unitStats.set(hrid, evalSource(hrid));
        }

        let totalTarget = 0, totalActions = 0, totalCatalysts = 0, totalCoins = 0, totalActionSeconds = 0, totalTeaSeconds = 0;
        let canExactVar = true;
        let exactVar = 0;
        const totalByproducts = new Map();
        const contribs = [];

        if (inventoryMap) {
            for (const hrid of sourceHrids) {
                const qty = Number(inventoryMap.get(hrid) || 0);
                if (!(qty > 0)) continue;
                const u = unitStats.get(hrid);
                if (!u) continue;
                if (!u.singleParticle || u.expectedTarget > 1) canExactVar = false;
                const cTarget = qty * u.expectedTarget;
                totalTarget += cTarget;
                totalActions += qty * u.expectedActions;
                totalCatalysts += qty * u.expectedCatalysts;
                totalCoins += qty * u.expectedCoins;
                totalActionSeconds += qty * u.expectedActionSeconds;
                totalTeaSeconds += qty * u.expectedTeaSeconds;
                if (canExactVar) exactVar += qty * u.expectedTarget * (1 - u.expectedTarget);
                for (const [bh, bv] of u.byproducts.entries()) {
                    totalByproducts.set(bh, (totalByproducts.get(bh) || 0) + qty * bv);
                }
                contribs.push({ hrid, qty, rate: u.rate, isChest: u.isChest, perUnit: u.expectedTarget, total: cTarget });
            }
        }

        function buildOutgoingDrops(hrid) {
            const ad = itemMap[hrid]?.alchemyDetail;
            const table = ad?.transmuteDropTable;
            if (Array.isArray(table) && table.length > 0) {
                return table
                    .map((d) => {
                        const avgCount = (Number(d.minCount || 0) + Number(d.maxCount || 0)) / 2;
                        const dropRate = Number(d.dropRate || 0);
                        const role = targetSet.has(d.itemHrid)
                            ? "target"
                            : idxA.has(d.itemHrid)
                                ? "recycle"
                                : "keep";
                        return { itemHrid: d.itemHrid, dropRate, avgCount, role };
                    })
                    .filter((d) => d.dropRate > 0 && d.avgCount > 0)
                    .sort((a, b) => {
                        const rank = { target: 0, recycle: 1, keep: 2 };
                        if (rank[a.role] !== rank[b.role]) return rank[a.role] - rank[b.role];
                        return b.dropRate * b.avgCount - a.dropRate * a.avgCount;
                    });
            }
            const openDrops = openMap[hrid];
            if (Array.isArray(openDrops) && openDrops.length > 0) {
                return openDrops
                    .map((d) => {
                        const avgCount = (Number(d.minCount || 0) + Number(d.maxCount || 0)) / 2;
                        const dropRate = Number(d.dropRate || 0);
                        const role = targetSet.has(d.itemHrid)
                            ? "target"
                            : idxA.has(d.itemHrid)
                                ? "recycle"
                                : "keep";
                        return { itemHrid: d.itemHrid, dropRate, avgCount, role };
                    })
                    .filter((d) => d.dropRate > 0 && d.avgCount > 0 && (d.role !== "keep" || d.dropRate >= 0.01))
                    .sort((a, b) => {
                        const rank = { target: 0, recycle: 1, keep: 2 };
                        if (rank[a.role] !== rank[b.role]) return rank[a.role] - rank[b.role];
                        return b.dropRate * b.avgCount - a.dropRate * a.avgCount;
                    })
                    .slice(0, 8);
            }
            return [];
        }

        function explainSource(hrid) {
            const stages = [];
            const aIdx = idxA.get(hrid);
            if (aIdx !== undefined) {
                const rowN = N[aIdx];
                for (let j = 0; j < n; j += 1) {
                    const v = rowN[j];
                    if (!(v > 1e-12)) continue;
                    const st = stepA[j];
                    const sh = activeList[j];
                    stages.push({
                        hrid: sh,
                        visits: v,
                        actions: v * st.actions,
                        cats: v * st.cats,
                        coins: v * st.coins,
                        actionSec: v * st.actionSec,
                        teaSec: v * st.teaSec,
                        directTarget: v * immTargetA[j],
                        rate: st.rate,
                        isChest: false,
                        bulk: st.bulk,
                        isStart: sh === hrid,
                        drops: buildOutgoingDrops(sh),
                    });
                }
            } else {
                const st = oneStep(hrid);
                let directTg = 0;
                for (const t of targetHrids) directTg += st.toStopped.get(t) || 0;
                stages.push({
                    hrid,
                    visits: 1,
                    actions: st.actions,
                    cats: st.cats,
                    coins: st.coins,
                    actionSec: st.actionSec,
                    teaSec: st.teaSec,
                    directTarget: directTg,
                    rate: st.rate,
                    isChest: st.isChest,
                    bulk: st.bulk,
                    isStart: true,
                    drops: buildOutgoingDrops(hrid),
                });
                const visitVec = new Float64Array(n);
                for (const [j, exp] of st.toA) {
                    const rowN = N[j];
                    for (let k = 0; k < n; k += 1) {
                        visitVec[k] += exp * rowN[k];
                    }
                }
                for (let k = 0; k < n; k += 1) {
                    const v = visitVec[k];
                    if (!(v > 1e-12)) continue;
                    const stk = stepA[k];
                    const sh = activeList[k];
                    stages.push({
                        hrid: sh,
                        visits: v,
                        actions: v * stk.actions,
                        cats: v * stk.cats,
                        coins: v * stk.coins,
                        actionSec: v * stk.actionSec,
                        teaSec: v * stk.teaSec,
                        directTarget: v * immTargetA[k],
                        rate: stk.rate,
                        isChest: false,
                        bulk: stk.bulk,
                        isStart: false,
                        drops: buildOutgoingDrops(sh),
                    });
                }
            }
            stages.sort((a, b) => {
                if (a.isStart !== b.isStart) return a.isStart ? -1 : 1;
                if (Math.abs(b.visits - a.visits) > 1e-12) return b.visits - a.visits;
                return b.directTarget - a.directTarget;
            });
            return {
                hrid,
                unit: unitStats.get(hrid) || evalSource(hrid),
                stages,
            };
        }

        return {
            singular: false,
            unitStats,
            totalTarget,
            std: canExactVar ? Math.sqrt(exactVar) : null,
            totalActions,
            totalCatalysts,
            totalCoins,
            totalActionSeconds,
            totalTeaSeconds,
            totalByproducts,
            contribs,
            explainSource,
        };
    }

    // Resolve topology (sources, intermediates, default recycle set) for any chain def
    function resolveRareChainTopology(def, targetOverride = null) {
        const { transmuteRev, openableRev } = ensureTransmuteGraphIndex();
        const itemMap = state.itemDetailMap || {};
        const targets = targetOverride ? [targetOverride] : def.targetHrids.slice();
        const targetSet = new Set(targets);

        let sources = [];
        let intermediates = [];
        const isSkillingRareTarget = SKILLING_RARE_GROUP_HRIDS.includes(targets[0]);

        const useStatic = Array.isArray(def.sources) && (!targetOverride || targetOverride === def.targetHrids[0]);
        if (useStatic) {
            sources = def.sources.filter((h) => itemMap[h] || state.cachedInitClientData?.openableLootDropMap?.[h]);
            intermediates = (def.intermediates || []).filter((h) => itemMap[h] && !targetSet.has(h));
        } else {
            const srcSet = new Set();
            const interSet = new Set();
            for (const t of targets) {
                for (const e of (transmuteRev.get(t) || [])) {
                    if (!targetSet.has(e.sourceHrid)) {
                        srcSet.add(e.sourceHrid);
                        interSet.add(e.sourceHrid);
                    }
                }
                for (const e of (openableRev.get(t) || [])) {
                    srcSet.add(e.chestHrid);
                }
            }
            if (def.id === "philosophers_stone") {
                srcSet.add("/items/crushed_philosophers_stone");
                for (const e of (transmuteRev.get("/items/crushed_philosophers_stone") || [])) {
                    if (!targetSet.has(e.sourceHrid)) srcSet.add(e.sourceHrid);
                }
            }
            for (const dInter of (def.intermediates || [])) {
                if (!targetSet.has(dInter) && itemMap[dInter]?.alchemyDetail?.transmuteDropTable?.length) {
                    interSet.add(dInter);
                }
            }
            if (!isSkillingRareTarget) {
                for (const s of Array.from(srcSet)) {
                    const table = itemMap[s]?.alchemyDetail?.transmuteDropTable || [];
                    for (const d of table) {
                        if (!targetSet.has(d.itemHrid) && itemMap[d.itemHrid]?.alchemyDetail?.transmuteDropTable?.length) {
                            if (srcSet.has(d.itemHrid) || interSet.size < 28) interSet.add(d.itemHrid);
                        }
                    }
                }
            }
            sources = Array.from(srcSet).sort((a, b) => {
                const aOpen = !itemMap[a]?.alchemyDetail?.transmuteDropTable?.length;
                const bOpen = !itemMap[b]?.alchemyDetail?.transmuteDropTable?.length;
                if (aOpen !== bOpen) return aOpen ? 1 : -1;
                const score = (hrid) => {
                    const ad = itemMap[hrid]?.alchemyDetail;
                    if (!ad?.transmuteDropTable) return 0;
                    const d = ad.transmuteDropTable.find((x) => targetSet.has(x.itemHrid));
                    return d ? Number(ad.transmuteSuccessRate || 0) * Number(d.dropRate || 0) : 0;
                };
                return score(b) - score(a);
            });
            if (isSkillingRareTarget) {
                const peerSet = new Set(SKILLING_RARE_GROUP_HRIDS);
                const peers = SKILLING_RARE_GROUP_HRIDS.filter((h) => !targetSet.has(h) && interSet.has(h));
                const gear = sources.filter((h) => !peerSet.has(h) && interSet.has(h));
                intermediates = peers.concat(gear);
            } else {
                intermediates = Array.from(interSet).filter((h) => !targetSet.has(h));
            }
        }

        let defaultSet;
        if (def.id === "custom" && Object.prototype.hasOwnProperty.call(CUSTOM_TARGET_PRESET_RECYCLE, targets[0])) {
            defaultSet = new Set(CUSTOM_TARGET_PRESET_RECYCLE[targets[0]].filter((h) => !targetSet.has(h)));
            for (const h of defaultSet) {
                if (!intermediates.includes(h) && itemMap[h]?.alchemyDetail?.transmuteDropTable?.length) {
                    intermediates.push(h);
                }
            }
        } else {
            defaultSet = new Set((def.defaultRecycle || []).filter((h) => !targetSet.has(h)));
            if (isSkillingRareTarget) {
                for (const h of intermediates) {
                    defaultSet.add(h);
                }
            } else if (def.id === "custom" || def.id === "guzzling_energy") {
                const rareSinks = new Set([
                    "/items/philosophers_stone", "/items/crushed_philosophers_stone",
                    "/items/mirror_of_protection", "/items/sunstone",
                    "/items/guzzling_energy", "/items/gluttonous_energy",
                ]);
                for (const h of intermediates) {
                    if (sources.includes(h) && !rareSinks.has(h)) defaultSet.add(h);
                }
            }
        }
        return { targets, sources, intermediates, defaultRecycleSet: defaultSet };
    }

    // Read live inventory counts (base items, enhancementLevel === 0) directly from ICTime state
    function getLiveInventoryCountMap() {
        const counts = new Map();
        const items = state.characterItems || getContainerValues(state.characterItemMap);
        if (!Array.isArray(items)) return counts;
        for (let i = 0; i < items.length; i += 1) {
            const item = items[i];
            if (!item || !item.itemHrid) continue;
            if (Number(item.enhancementLevel || 0) !== 0) continue;
            // Only count unequipped inventory items
            if (item.itemLocationHrid && item.itemLocationHrid !== "/item_locations/inventory") continue;
            const c = Number(item.count || 0);
            if (c > 0) counts.set(item.itemHrid, (counts.get(item.itemHrid) || 0) + c);
        }
        return counts;
    }

    // =========================================================================
    // [ICTime-Mod] Tooltip Time-Cost Pricing for Newly Supported Rare Chains
    // Automatically prices Guzzling Energy, Gluttonous Energy, and cyclic
    // Prime Catalyst (3-catalyst loop) by comparing all candidate pools &
    // catalysts and picking the lowest IronCow total time cost per unit!
    // =========================================================================
    function getRareChainTimePlan(itemHrid, stack = new Set()) {
        const def = RARE_CHAIN_BY_TARGET.get(itemHrid);
        if (!def || !Array.isArray(def.pricingPools) || !state.itemDetailMap) {
            return null;
        }
        if (state.rareChainPlanCache.has(itemHrid)) {
            return state.rareChainPlanCache.get(itemHrid);
        }

        const transmuteAction = state.actionDetailMap?.["/actions/alchemy/transmute"];
        if (!transmuteAction) return null;

        const actionSummary = getActionSummary(transmuteAction);
        const teaBreakdown = getPerActionCostBreakdown(itemHrid, transmuteAction, actionSummary);
        const teaSecondsPerAction = Number(teaBreakdown?.teaSecondsTotal || 0);
        const conservationFactor = Math.max(0, 1 - Number(actionSummary.conservationFraction || 0));
        const { transmuteRev } = ensureTransmuteGraphIndex();

        const childStack = new Set(stack);
        childStack.add(itemHrid);

        const catalystCostCache = new Map([["", 0]]);
        function getCatalystSec(catHrid) {
            if (catalystCostCache.has(catHrid)) return catalystCostCache.get(catHrid);
            if (catHrid === itemHrid || childStack.has(catHrid)) {
                catalystCostCache.set(catHrid, null);
                return null;
            }
            const sec = calculateItemSeconds(catHrid, childStack);
            const valid = Number.isFinite(sec) && sec > 0 ? sec : null;
            catalystCostCache.set(catHrid, valid);
            return valid;
        }

        let bestPlan = null;
        const entryUnitSecCache = new Map();
        function getEntryUnitSec(entryHrid) {
            if (entryUnitSecCache.has(entryHrid)) return entryUnitSecCache.get(entryHrid);
            const sec = calculateItemSeconds(entryHrid, childStack);
            const valid = Number.isFinite(sec) && sec > 0 ? sec : null;
            entryUnitSecCache.set(entryHrid, valid);
            return valid;
        }

        for (const pool of def.pricingPools) {
            if (pool.skipWhenComputingPhilo && (state.computingPhiloFallbackPlan || childStack.has("/items/philosophers_stone"))) {
                continue;
            }
            let recycleList = pool.recycle ? pool.recycle.slice() : [];
            let entries = pool.entryCandidates ? pool.entryCandidates.slice() : [];
            if (pool.autoFromTarget) {
                const excludeSet = new Set(pool.exclude || []);
                const discovered = (transmuteRev.get(itemHrid) || [])
                    .map((e) => e.sourceHrid)
                    .filter((h) => !excludeSet.has(h) && h !== itemHrid);
                recycleList = discovered;
                entries = discovered;
            }
            if (entries.length === 0) continue;

            for (const catHrid of (pool.catalysts || [""])) {
                const catUnitSec = getCatalystSec(catHrid);
                if (catHrid && catUnitSec === null) continue;

                const solved = solveTransmuteMarkovChain({
                    targetHrids: [itemHrid],
                    activeHrids: new Set(recycleList),
                    sourceHrids: entries,
                    actionSummary,
                    catalystItemHrid: catHrid,
                    teaSecondsPerAction,
                });
                if (!solved || solved.singular) continue;

                for (const entryHrid of entries) {
                    const u = solved.unitStats.get(entryHrid);
                    if (!u || !(u.expectedTarget > 0)) continue;
                    const sourceUnitSec = getEntryUnitSec(entryHrid);
                    if (sourceUnitSec === null) continue;

                    const catalystTotalSec = catHrid ? u.expectedCatalysts * catUnitSec * conservationFactor : 0;
                    const grossSecPerEntry = sourceUnitSec + u.expectedActionSeconds + u.expectedTeaSeconds + catalystTotalSec;

                    // Credit non-coin byproducts if cleanly priceable without cycles
                    let byproductCreditSec = 0;
                    for (const [bHrid, bCnt] of u.byproducts.entries()) {
                        if (bHrid === "/items/coin" || bHrid === itemHrid || childStack.has(bHrid)) continue;
                        if (bCnt <= 1e-9) continue;
                        const bSec = state.itemTimeCache.get(bHrid);
                        if (Number.isFinite(bSec) && bSec > 0) {
                            byproductCreditSec += bCnt * bSec;
                        }
                    }

                    const netSecPerEntry = Math.max(0, grossSecPerEntry - byproductCreditSec);
                    const totalSecondsPerTarget = netSecPerEntry / u.expectedTarget;
                    if (!Number.isFinite(totalSecondsPerTarget) || totalSecondsPerTarget <= 0) continue;

                    if (!bestPlan || totalSecondsPerTarget < bestPlan.totalSeconds) {
                        const effFrac = getAlchemyDecomposeEfficiencyFraction(entryHrid, actionSummary);
                        bestPlan = {
                            kind: "rare_chain_transmute",
                            chainId: def.id,
                            poolId: pool.id,
                            action: transmuteAction,
                            sourceItemHrid: entryHrid,
                            catalystItemHrid: catHrid,
                            successChance: u.rate,
                            efficiencyFraction: effFrac,
                            bulkMultiplier: Math.max(1, Number(state.itemDetailMap[entryHrid]?.alchemyDetail?.bulkMultiplier || 1)),
                            expectedOutputCount: u.expectedTarget,
                            averageTargetCount: u.expectedTarget,
                            sourceItemSeconds: sourceUnitSec,
                            inputSecondsTotal: sourceUnitSec,
                            actionSeconds: u.expectedActionSeconds,
                            teaSecondsTotal: u.expectedTeaSeconds,
                            teas: teaBreakdown?.teas || [],
                            catalystSecondsTotal: catalystTotalSec,
                            sideOutputSeconds: byproductCreditSec,
                            totalSeconds: totalSecondsPerTarget,
                            expectedActionsPerEntry: u.expectedActions,
                            expectedCatalystsPerEntry: u.expectedCatalysts,
                        };
                    }
                }
            }
        }

        if (stack.size === 0 && !state.computingPhiloFallbackPlan) {
            state.rareChainPlanCache.set(itemHrid, bestPlan);
        }
        return bestPlan;
    }

    // =========================================================================
    // [ICTime-Mod] Dual-Route Philosopher's Stone Fallback (Transmutation Route)
    // Route 1 (Primary): Labyrinth refined Gatherer Cape (when Labyrinth >= F7).
    // Route 2 (Fallback when Labyrinth cannot be run): Optimal non-Labyrinth
    // transmutation source among all cycle-free, genuinely priced craftable
    // equipment (Skilling tops/bottoms, Pouches, and Combat-EPH/Dungeon gear
    // whose drop inputs have real positive time costs — never unpriced 0s).
    // =========================================================================
    const PHILO_FALLBACK_FORBIDDEN_DEPS = new Set([
        "/items/philosophers_stone",
        "/items/crushed_philosophers_stone",
        "/items/sunstone",
        "/items/mirror_of_protection",
        "/items/star_fragment",
        "/items/pearl",
        "/items/amber",
        "/items/garnet",
        "/items/jade",
        "/items/amethyst",
        "/items/moonstone",
        "/items/crushed_pearl",
        "/items/crushed_amber",
        "/items/crushed_garnet",
        "/items/crushed_jade",
        "/items/crushed_amethyst",
        "/items/crushed_moonstone",
        "/items/crushed_sunstone",
        "/items/labyrinth_refinement_shard",
        "/items/labyrinth_refinement_chest",
        "/items/enhancing_essence",
    ]);

    let _philoCandItemMapRef = null;
    let _philoCandActionMapRef = null;
    let _philoCandList = [];
    let _philoCandMap = new Map();

    function ensurePhiloFallbackCandidateIndex() {
        const itemMap = state.itemDetailMap;
        const actionMap = state.actionDetailMap;
        if (!itemMap || !actionMap) {
            return { candList: [], candMap: new Map() };
        }
        if (itemMap === _philoCandItemMapRef && actionMap === _philoCandActionMapRef) {
            return { candList: _philoCandList, candMap: _philoCandMap };
        }

        const { transmuteRev } = ensureTransmuteGraphIndex();
        const candidateEdges = transmuteRev.get("/items/philosophers_stone") || [];
        const candList = [];
        const candMap = new Map();

        for (let i = 0; i < candidateEdges.length; i += 1) {
            const sourceItemHrid = candidateEdges[i]?.sourceHrid;
            if (!sourceItemHrid || sourceItemHrid === "/items/philosophers_stone") continue;
            if (sourceItemHrid.endsWith("_refined")) continue;
            if (PHILO_FALLBACK_FORBIDDEN_DEPS.has(sourceItemHrid)) continue;

            const detail = itemMap[sourceItemHrid];
            const drops = detail?.alchemyDetail?.transmuteDropTable;
            if (!Array.isArray(drops) || !drops.some((d) => d?.itemHrid === "/items/philosophers_stone" && Number(d.dropRate || 0) > 0)) {
                continue;
            }
            if (typeof findActionForItem !== "function" || !findActionForItem(sourceItemHrid)) {
                continue;
            }

            const visited = new Set();
            const queue = [sourceItemHrid];
            const requiredExternalLeaves = new Set();
            let valid = true;

            while (queue.length > 0) {
                const cur = queue.pop();
                if (!cur || visited.has(cur)) continue;
                visited.add(cur);
                if (PHILO_FALLBACK_FORBIDDEN_DEPS.has(cur)) {
                    valid = false;
                    break;
                }

                const action = findActionForItem(cur);
                if (action) {
                    const inputs = action.inputItems || [];
                    for (let k = 0; k < inputs.length; k += 1) {
                        const inpHrid = inputs[k]?.itemHrid;
                        if (inpHrid && !visited.has(inpHrid)) queue.push(inpHrid);
                    }
                    if (action.upgradeItemHrid && !visited.has(action.upgradeItemHrid)) {
                        queue.push(action.upgradeItemHrid);
                    }
                    continue;
                }

                // Static always-priced leaves
                if (cur === "/items/coin") continue;
                if (typeof ZERO_TIME_COMBAT_ESSENCE_HRIDS !== "undefined" && ZERO_TIME_COMBAT_ESSENCE_HRIDS.has(cur)) continue;
                if (typeof TEA_LEAF_ITEM_HRIDS !== "undefined" && TEA_LEAF_ITEM_HRIDS.has(cur)) continue;
                if (typeof FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES !== "undefined" && FIXED_ATTACHED_RARE_TOOLTIP_SOURCE_RULES[cur]) continue;
                if (typeof FIXED_DECOMPOSE_SOURCE_RULES !== "undefined" && FIXED_DECOMPOSE_SOURCE_RULES[cur]) continue;
                if (typeof FIXED_TRANSMUTE_SOURCE_RULES !== "undefined" && FIXED_TRANSMUTE_SOURCE_RULES[cur]) continue;
                if (typeof ESSENCE_DECOMPOSE_RULES !== "undefined" && ESSENCE_DECOMPOSE_RULES[cur]) continue;
                if (RARE_CHAIN_BY_TARGET.has(cur)) continue;
                if (typeof getGeneralShopPurchaseInfo === "function" && getGeneralShopPurchaseInfo(cur)) continue;

                // Dynamic combat / dungeon / time-calc drop leaf — verified at query time
                requiredExternalLeaves.add(cur);
            }

            if (valid) {
                const entry = {
                    sourceItemHrid,
                    requiredExternalLeaves: Array.from(requiredExternalLeaves),
                };
                candList.push(entry);
                candMap.set(sourceItemHrid, entry);
            }
        }

        _philoCandItemMapRef = itemMap;
        _philoCandActionMapRef = actionMap;
        _philoCandList = candList;
        _philoCandMap = candMap;
        return { candList, candMap };
    }

    function hasAllExternalPhiloLeavesPriced(entry) {
        const leaves = entry.requiredExternalLeaves;
        for (let i = 0; i < leaves.length; i += 1) {
            const cur = leaves[i];
            if (typeof getConfiguredTimeCalculatorEntry === "function" && getConfiguredTimeCalculatorEntry(cur)) continue;
            if (typeof getDungeonMaterialPlan === "function" && getDungeonMaterialPlan(cur)) continue;
            if (typeof getCombatZoneDropTimePlan === "function" && getCombatZoneDropTimePlan(cur)) continue;
            return false;
        }
        return true;
    }

    function isEligiblePhiloFallbackSource(sourceItemHrid) {
        if (!sourceItemHrid) return false;
        const { candMap } = ensurePhiloFallbackCandidateIndex();
        const entry = candMap.get(sourceItemHrid);
        if (!entry) return false;
        return hasAllExternalPhiloLeavesPriced(entry);
    }

    function getPhilosophersStoneTransmuteFallbackPlan(stack = new Set()) {
        const itemHrid = "/items/philosophers_stone";
        if (state.computingPhiloFallbackPlan) {
            return null;
        }
        const transmuteAction = state.actionDetailMap?.["/actions/alchemy/transmute"];
        if (!transmuteAction || !state.itemDetailMap) {
            return null;
        }

        const { candList } = ensurePhiloFallbackCandidateIndex();
        if (candList.length === 0) {
            return null;
        }

        state.computingPhiloFallbackPlan = true;
        try {
            const actionSummary = getActionSummary(transmuteAction);
            const actionSeconds = Number(actionSummary?.seconds || 0);
            const conservationFactor = Math.max(0, 1 - Number(actionSummary?.conservationFraction || 0));

            const sourceStack = new Set(stack);
            sourceStack.add(itemHrid);

            const teaPerAction = actionSeconds / Math.max(actionSummary?.teaBuffs?.durationSeconds || 300, 1);
            let teaSecondsTotal = 0;
            const teas = [];
            for (const teaItemHrid of (actionSummary?.teaBuffs?.activeTeas || [])) {
                if (typeof itemDependsOnCurrentRecipe === "function" && itemDependsOnCurrentRecipe(teaItemHrid, itemHrid)) {
                    continue;
                }
                const teaSeconds = calculateItemSeconds(teaItemHrid, new Set(sourceStack));
                if (teaSeconds == null || !Number.isFinite(teaSeconds) || teaSeconds < 0) {
                    continue;
                }
                const tSec = teaPerAction * teaSeconds;
                teaSecondsTotal += tSec;
                teas.push({ itemHrid: teaItemHrid, totalSeconds: tSec });
            }

            const catalystOptions = [{ hrid: "", seconds: 0 }];
            for (const catHrid of ["/items/catalyst_of_transmutation", "/items/prime_catalyst"]) {
                if (sourceStack.has(catHrid)) continue;
                const catSec = calculateItemSeconds(catHrid, new Set(sourceStack));
                if (Number.isFinite(catSec) && catSec > 0) {
                    catalystOptions.push({ hrid: catHrid, seconds: catSec });
                }
            }

            let bestPlan = null;

            for (let i = 0; i < candList.length; i += 1) {
                const cand = candList[i];
                if (!hasAllExternalPhiloLeavesPriced(cand)) continue;
                const sourceItemHrid = cand.sourceItemHrid;

                const sourceItemDetail = state.itemDetailMap[sourceItemHrid];
                const dropTable = sourceItemDetail?.alchemyDetail?.transmuteDropTable || [];
                const transmuteDrop = dropTable.find((d) => d?.itemHrid === itemHrid);
                if (!transmuteDrop) continue;

                const sourceItemSeconds = calculateItemSeconds(sourceItemHrid, new Set(sourceStack));
                if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds <= 0) {
                    continue;
                }

                const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
                const efficiencyMultiplier = Math.max(1 + efficiencyFraction, 1);
                const averageTargetCount = ((Number(transmuteDrop.minCount || 0) + Number(transmuteDrop.maxCount || 0)) / 2) * Number(transmuteDrop.dropRate || 0);
                if (!Number.isFinite(averageTargetCount) || averageTargetCount <= 0) continue;

                const sourceSeconds = sourceItemSeconds * efficiencyMultiplier;
                const sideDropSecCache = new Map();

                for (let c = 0; c < catalystOptions.length; c += 1) {
                    const catOpt = catalystOptions[c];
                    const successChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, catOpt.hrid);
                    const expectedOutputCount = successChance * averageTargetCount * efficiencyMultiplier;
                    if (!Number.isFinite(expectedOutputCount) || expectedOutputCount <= 0) continue;

                    const catalystSecondsTotal = catOpt.hrid
                        ? catOpt.seconds * successChance * efficiencyMultiplier * conservationFactor
                        : 0;

                    let sideOutputSeconds = 0;
                    const sideOutputs = [];
                    for (let dIdx = 0; dIdx < dropTable.length; dIdx += 1) {
                        const drop = dropTable[dIdx];
                        if (!drop?.itemHrid || drop.itemHrid === itemHrid || drop.itemHrid === "/items/coin") continue;
                        const avgCnt = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                        const expCnt = successChance * Number(drop.dropRate || 0) * avgCnt * efficiencyMultiplier;
                        if (!Number.isFinite(expCnt) || expCnt <= 0) continue;

                        let outSec = null;
                        if (drop.itemHrid === sourceItemHrid) {
                            outSec = sourceItemSeconds;
                        } else if (!PHILO_FALLBACK_FORBIDDEN_DEPS.has(drop.itemHrid)) {
                            if (sideDropSecCache.has(drop.itemHrid)) {
                                outSec = sideDropSecCache.get(drop.itemHrid);
                            } else {
                                const candSec = calculateItemSeconds(drop.itemHrid, new Set(sourceStack));
                                outSec = Number.isFinite(candSec) && candSec > 0 ? candSec : null;
                                sideDropSecCache.set(drop.itemHrid, outSec);
                            }
                        }
                        if (!Number.isFinite(outSec) || outSec <= 0) continue;

                        const expSec = expCnt * outSec;
                        sideOutputSeconds += expSec;
                        sideOutputs.push({
                            itemHrid: drop.itemHrid,
                            itemName: typeof getLocalizedItemName === "function"
                                ? getLocalizedItemName(drop.itemHrid, state.itemDetailMap?.[drop.itemHrid]?.name || drop.itemHrid)
                                : (state.itemDetailMap?.[drop.itemHrid]?.name || drop.itemHrid),
                            expectedCount: expCnt,
                            outputSeconds: outSec,
                            expectedSeconds: expSec,
                        });
                    }

                    const netSeconds = Math.max(0, actionSeconds + teaSecondsTotal + catalystSecondsTotal + sourceSeconds - sideOutputSeconds);
                    const totalSeconds = netSeconds / expectedOutputCount;
                    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) continue;

                    if (!bestPlan || totalSeconds < bestPlan.totalSeconds) {
                        const itemName = typeof getLocalizedItemName === "function"
                            ? getLocalizedItemName(sourceItemHrid, sourceItemDetail?.name || sourceItemHrid)
                            : (sourceItemDetail?.name || sourceItemHrid);
                        bestPlan = {
                            routeKind: "transmute_fallback",
                            itemHrid: sourceItemHrid,
                            sourceItemHrid,
                            itemName,
                            successChance,
                            sourceItemSeconds,
                            sourceSeconds,
                            teaSecondsTotal,
                            teas,
                            catalystItemHrid: catOpt.hrid,
                            catalystSecondsTotal,
                            sideOutputSeconds,
                            netSeconds,
                            expectedStarFragments: 0,
                            actionSeconds,
                            rawActionSeconds: actionSummary.seconds,
                            efficiencyFraction,
                            efficiencyMultiplier,
                            expectedOutputCount,
                            averageTargetCount,
                            transmuteDropRate: Number(transmuteDrop.dropRate || 0),
                            totalSeconds,
                            sideOutputs,
                            action: transmuteAction,
                        };
                    }
                }
            }

            return bestPlan;
        } finally {
            state.computingPhiloFallbackPlan = false;
        }
    }

    // =========================================================================
    // [ICTime-Mod] Tea Leaf Transmutation Fallback
    // Priority: Combat Drop EPH -> Cheapest Transmutation from foraged sources
    // (coffee beans / berries / fruits) or EPH-priced adjacent tea leaves.
    // =========================================================================
    const TEA_LEAF_ITEM_HRIDS = new Set([
        "/items/green_tea_leaf",
        "/items/black_tea_leaf",
        "/items/burble_tea_leaf",
        "/items/moolong_tea_leaf",
        "/items/red_tea_leaf",
        "/items/emp_tea_leaf",
    ]);

    function getTeaLeafTransmuteFallbackPlan(itemHrid, stack = new Set()) {
        if (!TEA_LEAF_ITEM_HRIDS.has(itemHrid)) {
            return null;
        }
        // Combat Drop EPH always takes priority when configured for this tea leaf
        if (typeof getCombatZoneDropTimePlan === "function" && getCombatZoneDropTimePlan(itemHrid)) {
            return null;
        }
        if (stack.size === 0 && state.teaLeafFallbackPlanCache?.has(itemHrid)) {
            return state.teaLeafFallbackPlanCache.get(itemHrid);
        }
        const guardSet = state.computingTeaLeafFallbackSet || (state.computingTeaLeafFallbackSet = new Set());
        if (guardSet.has(itemHrid)) {
            return null;
        }
        const transmuteAction = state.actionDetailMap?.["/actions/alchemy/transmute"];
        if (!transmuteAction || !state.itemDetailMap) {
            return null;
        }

        const { transmuteRev } = ensureTransmuteGraphIndex();
        const candidateEdges = transmuteRev.get(itemHrid) || [];
        const candidates = [];
        for (let i = 0; i < candidateEdges.length; i += 1) {
            const sourceItemHrid = candidateEdges[i]?.sourceHrid;
            if (!sourceItemHrid || sourceItemHrid === itemHrid || stack.has(sourceItemHrid)) continue;
            const hasGatherAction = typeof findActionForItem === "function" && Boolean(findActionForItem(sourceItemHrid));
            const hasAdjacentLeafEph = TEA_LEAF_ITEM_HRIDS.has(sourceItemHrid) &&
                typeof getCombatZoneDropTimePlan === "function" &&
                Boolean(getCombatZoneDropTimePlan(sourceItemHrid));
            if (hasGatherAction || hasAdjacentLeafEph) {
                candidates.push(sourceItemHrid);
            }
        }
        if (candidates.length === 0) {
            return null;
        }

        guardSet.add(itemHrid);
        try {
            const actionSummary = getActionSummary(transmuteAction);
            const actionSeconds = Number(actionSummary?.seconds || 0);
            const conservationFactor = Math.max(0, 1 - Number(actionSummary?.conservationFraction || 0));

            const sourceStack = new Set(stack);
            sourceStack.add(itemHrid);

            const teaPerAction = actionSeconds / Math.max(actionSummary?.teaBuffs?.durationSeconds || 300, 1);
            let teaSecondsTotal = 0;
            let teaCyclicSkip = false;
            const teas = [];
            for (const teaItemHrid of (actionSummary?.teaBuffs?.activeTeas || [])) {
                if (
                    teaItemHrid === itemHrid ||
                    sourceStack.has(teaItemHrid) ||
                    (typeof itemDependsOnCurrentRecipe === "function" && itemDependsOnCurrentRecipe(teaItemHrid, itemHrid))
                ) {
                    teaCyclicSkip = true;
                    continue;
                }
                const teaSeconds = calculateItemSeconds(teaItemHrid, new Set(sourceStack));
                if (teaSeconds == null || !Number.isFinite(teaSeconds) || teaSeconds < 0) {
                    teaCyclicSkip = true;
                    continue;
                }
                const tSec = teaPerAction * teaSeconds;
                teaSecondsTotal += tSec;
                teas.push({ itemHrid: teaItemHrid, totalSeconds: tSec });
            }

            const catalystOptions = [{ hrid: "", seconds: 0 }];
            for (const catHrid of ["/items/catalyst_of_transmutation", "/items/prime_catalyst"]) {
                if (sourceStack.has(catHrid)) continue;
                const catSec = calculateItemSeconds(catHrid, new Set(sourceStack));
                if (Number.isFinite(catSec) && catSec > 0) {
                    catalystOptions.push({ hrid: catHrid, seconds: catSec });
                }
            }

            let bestPlan = null;
            const sideDropSecCache = new Map();

            for (let i = 0; i < candidates.length; i += 1) {
                const sourceItemHrid = candidates[i];
                const sourceItemDetail = state.itemDetailMap[sourceItemHrid];
                const dropTable = sourceItemDetail?.alchemyDetail?.transmuteDropTable || [];
                const transmuteDrop = dropTable.find((d) => d?.itemHrid === itemHrid);
                if (!transmuteDrop) continue;

                const sourceItemSeconds = calculateItemSeconds(sourceItemHrid, new Set(sourceStack));
                if (sourceItemSeconds == null || !Number.isFinite(sourceItemSeconds) || sourceItemSeconds <= 0) {
                    continue;
                }

                const bulkMultiplier = Math.max(1, Number(sourceItemDetail?.alchemyDetail?.bulkMultiplier || 1));
                const efficiencyFraction = getAlchemyDecomposeEfficiencyFraction(sourceItemHrid, actionSummary);
                const efficiencyMultiplier = Math.max(1 + efficiencyFraction, 1);
                const averageTargetCount = ((Number(transmuteDrop.minCount || 0) + Number(transmuteDrop.maxCount || 0)) / 2) * Number(transmuteDrop.dropRate || 0);
                if (!Number.isFinite(averageTargetCount) || averageTargetCount <= 0) continue;

                const sourceBaseSeconds = sourceItemSeconds * bulkMultiplier;
                const sourceSeconds = sourceBaseSeconds * efficiencyMultiplier;

                for (let c = 0; c < catalystOptions.length; c += 1) {
                    const catOpt = catalystOptions[c];
                    const successChance = getAlchemyTransmuteSuccessChance(sourceItemHrid, actionSummary, catOpt.hrid);
                    const expectedOutputCount = successChance * averageTargetCount * efficiencyMultiplier;
                    if (!Number.isFinite(expectedOutputCount) || expectedOutputCount <= 0) continue;

                    const catalystSecondsTotal = catOpt.hrid
                        ? catOpt.seconds * successChance * efficiencyMultiplier * conservationFactor
                        : 0;

                    let sideOutputSeconds = 0;
                    let sideCyclicSkip = false;
                    const sideOutputs = [];
                    for (let dIdx = 0; dIdx < dropTable.length; dIdx += 1) {
                        const drop = dropTable[dIdx];
                        if (!drop?.itemHrid || drop.itemHrid === itemHrid || drop.itemHrid === "/items/coin") continue;
                        const avgCnt = (Number(drop.minCount || 0) + Number(drop.maxCount || 0)) / 2;
                        const expCnt = successChance * Number(drop.dropRate || 0) * avgCnt * efficiencyMultiplier;
                        if (!Number.isFinite(expCnt) || expCnt <= 0) continue;

                        let outSec = null;
                        if (drop.itemHrid === sourceItemHrid) {
                            outSec = sourceItemSeconds;
                        } else if (sourceStack.has(drop.itemHrid)) {
                            sideCyclicSkip = true;
                            continue;
                        } else if (sideDropSecCache.has(drop.itemHrid)) {
                            outSec = sideDropSecCache.get(drop.itemHrid);
                            if (outSec === null) sideCyclicSkip = true;
                        } else {
                            const candSec = calculateItemSeconds(drop.itemHrid, new Set(sourceStack));
                            outSec = Number.isFinite(candSec) && candSec > 0 ? candSec : null;
                            if (outSec === null) sideCyclicSkip = true;
                            sideDropSecCache.set(drop.itemHrid, outSec);
                        }
                        if (!Number.isFinite(outSec) || outSec <= 0) continue;

                        const expSec = expCnt * outSec;
                        sideOutputSeconds += expSec;
                        sideOutputs.push({
                            itemHrid: drop.itemHrid,
                            itemName: typeof getLocalizedItemName === "function"
                                ? getLocalizedItemName(drop.itemHrid, state.itemDetailMap?.[drop.itemHrid]?.name || drop.itemHrid)
                                : (state.itemDetailMap?.[drop.itemHrid]?.name || drop.itemHrid),
                            expectedCount: expCnt,
                            outputSeconds: outSec,
                            expectedSeconds: expSec,
                        });
                    }

                    const netSeconds = Math.max(0, actionSeconds + teaSecondsTotal + catalystSecondsTotal + sourceSeconds - sideOutputSeconds);
                    const totalSeconds = netSeconds / expectedOutputCount;
                    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) continue;

                    if (!bestPlan || totalSeconds < bestPlan.totalSeconds) {
                        const itemName = typeof getLocalizedItemName === "function"
                            ? getLocalizedItemName(sourceItemHrid, sourceItemDetail?.name || sourceItemHrid)
                            : (sourceItemDetail?.name || sourceItemHrid);
                        bestPlan = {
                            kind: "tea_leaf_transmute_fallback",
                            routeKind: "transmute_fallback",
                            itemHrid: sourceItemHrid,
                            sourceItemHrid,
                            itemName,
                            bulkMultiplier,
                            successChance,
                            sourceItemSeconds,
                            sourceBaseSeconds,
                            sourceSeconds,
                            teaSecondsTotal,
                            teas,
                            catalystItemHrid: catOpt.hrid,
                            catalystSecondsTotal,
                            sideOutputSeconds,
                            netSeconds,
                            actionSeconds,
                            rawActionSeconds: actionSummary.seconds,
                            efficiencyFraction,
                            efficiencyMultiplier,
                            expectedOutputCount,
                            averageTargetCount,
                            transmuteDropRate: Number(transmuteDrop.dropRate || 0),
                            totalSeconds,
                            sideOutputs,
                            action: transmuteAction,
                            hadCyclicSkip: teaCyclicSkip || sideCyclicSkip,
                        };
                    }
                }
            }

            if (stack.size === 0 && state.teaLeafFallbackPlanCache && (!bestPlan || !bestPlan.hadCyclicSkip)) {
                state.teaLeafFallbackPlanCache.set(itemHrid, bestPlan);
            }
            return bestPlan;
        } finally {
            guardSet.delete(itemHrid);
        }
    }
