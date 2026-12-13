const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");
const block = (start, end) => {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from >= 0 && to > from);
    return source.slice(from, to);
};

test("FUT.to requests and dependent state are removed without removing other price services", () => {
    assert.doesNotMatch(source, /api\.fut\.to|@connect\s+fut\.to/);
    assert.doesNotMatch(source, /info\.(?:playermeta|fgconfig|GGRRAR|fgList|fgGrades|specialPlayers|inpacks|evolutions|task\.sbc)\b|info\.base\.price/);
    assert.doesNotMatch(source, /events\.(?:fgCalc|fgPopup|isPrecious|applyQuickSbcConfig|sbcInfoFill|sbcSubPrice|goToInPacks)\b/);
    for (const service of ["www.fut.gg/api/fut/", "www.futbin.org/futbin/api/", "futcd.com", "futnext.com"]) {
        assert.ok(source.includes(service), service);
    }
    for (const feature of ["events.reloadPlayers", "events.updateMyPackFilter", "events.updateAutoPackButtons",
        "events.selectPointsSbcFromInventory", "events.getSbcCompletionPlan", "events.getQuickSbcEntry"]) {
        assert.ok(source.includes(feature), feature);
    }
});

test("removed metadata, recommendation and price-baseline settings are not offered", () => {
    assert.doesNotMatch(source, /"set\.card\.(?:meta|low)"|"set\.info\.(?:sbc|sbcf|pack)"|"valuableplayer\./);
    assert.doesNotMatch(source, /this\._fsu\.meta|\.fsu-other-low|existValue|lackValue/);
});

test("rating plans work without any price state and rank by available inventory then rating sum", () => {
    const get = (value, key) => key.split(".").reduce((result, part) => result?.[part], value);
    const lodash = {
        map: (values, callback) => values.map(typeof callback === "string" ? (value) => get(value, callback) : callback),
        filter: (values, callback) => values.filter(callback),
        countBy: (values) => values.reduce((result, value) => { result[value] = (result[value] || 0) + 1; return result; }, {}),
        uniq: (values) => [...new Set(values)], sum: (values) => values.reduce((sum, value) => sum + value, 0),
        concat: (...values) => values.flat(), slice: (values, start, end) => values.slice(start, end),
        indexOf: (values, value) => values.indexOf(value), take: (values, count) => values.slice(0, count),
        times: (count, callback) => Array.from({ length: count }, (_, index) => callback(index)),
        constant: (value) => () => value,
        flatMap: (values, callback) => Object.values(values).flatMap(callback),
        multicombinations: (values, count) => {
            assert.equal(count, 1);
            return values.map((value) => [value]);
        },
        orderBy: (values, keys, directions) => [...values].sort((left, right) => {
            for (let index = 0; index < keys.length; index++) {
                const key = keys[index], a = typeof key === "function" ? key(left) : left[key];
                const b = typeof key === "function" ? key(right) : right[key];
                if (a !== b) return (a < b ? -1 : 1) * (directions[index] === "desc" ? -1 : 1);
            }
            return 0;
        }),
    };
    const events = {
        ignorePlayerToCriteria: (criteria) => criteria,
        getItemBy: () => [85, 86, 87].map((rating) => ({ rating })),
    };
    vm.runInNewContext(block("        events.needRatingsCount =", "        //24.15 头部快捷入口"), {
        events, info: {}, _: lodash,
    });
    const slots = Array.from({ length: 10 }, (_, index) => ({
        item: { rating: 80, databaseId: index + 1, isValid: () => true },
    }));
    const plans = events.needRatingsCount(81, { getNonBrickSlots: () => slots, getAllBrickIndices: () => [] });
    assert.ok(plans.length > 0);
    assert.deepEqual(Array.from(plans[0].ratings), [86]);
    for (const plan of plans) {
        assert.ok(events.teamRatingCount(slots.map(({ item }) => item.rating).concat(plan.ratings)) >= 81);
        assert.deepEqual(Object.keys(plan).sort(), ["existRatings", "lackRatings", "ratings", "sum"]);
    }
});

test("evolution expiry counts use EA slots without remote new-evolution lists", () => {
    const calls = [], counts = [];
    function View() { this._navigation = { items: [{ id: 1 }] }; }
    View.prototype.setupTabs = function (...args) { calls.push({ owner: this, args }); };
    const view = new View(), categories = [{ id: 1, slotIds: [10, 11] }];
    const slots = {
        10: { status: "NOT_STARTED", endTime: Math.floor(Date.now() / 1000) + 3600, endTimePurchaseVisibility: 0 },
        11: { status: "NOT_STARTED", endTime: Math.floor(Date.now() / 1000) + 864000, endTimePurchaseVisibility: 0 },
    };
    vm.runInNewContext(block("        const UTAcademyHubView_setupTabs =", "        //26.02 进化：任务添加"), {
        UTAcademyHubView: View, info: {}, AcademySlotState: { NOT_STARTED: "NOT_STARTED" },
        repositories: { Academy: { getSlotById: (id) => slots[id] } },
        events: { navigationAddCount: (_, count) => counts.push(count) },
        _: { forEach: (values, callback) => values.forEach(callback), find: (values, callback) => values.find(callback),
            filter: (values, callback) => values.filter(callback), min: (values) => Math.min(...values) },
    });
    view.setupTabs(categories);
    assert.equal(calls[0].owner, view);
    assert.equal(calls[0].args[0], categories);
    assert.deepEqual(counts, [-1]);
});
