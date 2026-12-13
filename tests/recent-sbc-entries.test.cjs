const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");
function block(start, end) {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from > 0 && to > from);
    return source.slice(from, to);
}
function fixture(empty = false) {
    const sets = new Map(empty ? [] : [
        [1, { assetId: "one", isComplete: () => false }],
        [2, { assetId: "two", isComplete: () => true }],
        [4, { assetId: "four", isComplete: () => false }],
    ]);
    const warnings = [], writes = [], errors = [], notices = [];
    const root = { children: [], set innerHTML(_) { this.children = []; },
        appendChild(child) { this.children.push(child); } };
    const info = { set: { sbc_headentrance: true, headentrance_number: 2 },
        douagain: { sbc: 0, SBCList: [1, 2, 3], SBCListHtml: root } };
    const events = {
        createButton() {
            const element = { attributes: {}, setAttribute(key, value) { this.attributes[key] = value; },
                appendChild() {}, style: {} };
            return { __root: element, getRootElement: () => element };
        },
        createElementWithConfig: () => ({ setAttribute() {} }),
        notice: (...args) => notices.push(args),
    };
    const context = {
        events, info,
        services: { SBC: { repository: { sets: { length: sets.size }, getSetById: (id) => sets.get(id) ?? null } } },
        _: { indexOf: (items, id) => items.indexOf(id), filter: (items, callback) => items.filter(callback),
            map: (items, callback) => items.map(callback) },
        UTImageButtonControl: function () {}, AssetLocationUtils: { getSquadBuildingSetImageUri: (id) => id },
        GM_setValue: (_, value) => writes.push(JSON.parse(value)),
        console: { warn: (...args) => warnings.push(args), error: (...args) => errors.push(args) },
    };
    vm.runInNewContext(block("        events.SBCListInsertToFront =", "        events.goToSBC ="), context);
    vm.runInNewContext(block("        events.changeHeaderSBCEntrance =", "        UTSelectItemFromClubViewController.prototype.requestItems ="), context);
    return { ...context, sets, root, warnings, writes, errors, notices };
}

test("recent-header refresh removes completed and missing cached sets without throwing", () => {
    const f = fixture();
    assert.doesNotThrow(() => f.events.changeHeaderSBCEntrance());
    assert.deepEqual(Array.from(f.info.douagain.SBCList), [1]);
    assert.equal(f.root.children.length, 1);
    assert.deepEqual(f.writes.at(-1), [1]);
    assert.ok(f.warnings.some(([, details]) => details.setId === 3));
});

test("empty set cache clears stale header buttons and stored recent entries", () => {
    const f = fixture(true);
    f.root.children.push({});
    assert.doesNotThrow(() => f.events.changeHeaderSBCEntrance());
    assert.equal(f.info.douagain.SBCList.length, 0);
    assert.equal(f.root.children.length, 0);
    assert.deepEqual(f.writes.at(-1), []);
});

test("header pruning retains deduplication, ordering, limits and disabled-header behavior", () => {
    const f = fixture();
    f.info.douagain.SBCList = [1, 4];
    f.events.SBCListInsertToFront(4, 1);
    assert.deepEqual(Array.from(f.info.douagain.SBCList), [4, 1]);
    f.info.set.sbc_headentrance = false;
    f.info.douagain.SBCList.push(3);
    assert.doesNotThrow(() => f.events.changeHeaderSBCEntrance());
    assert.deepEqual(Array.from(f.info.douagain.SBCList), [4, 1, 3]);
});

test("a shortcut whose cached set disappeared fails explicitly without disabling navigation", () => {
    const notices = [], warnings = [];
    const events = { notice: (...args) => notices.push(args) };
    vm.runInNewContext(block("        events.goToSBC =", "        events.setPackTileText ="), {
        events, cntlr: { current() { throw new Error("Do not disable the view for a missing set"); } },
        console: { warn: (...args) => warnings.push(args) },
    });
    assert.doesNotThrow(() => events.goToSBC(null));
    assert.equal(notices.length, 1);
    assert.equal(warnings.length, 1);
});

test("successful points response with a stale shortcut does not interrupt native observers", () => {
    const f = fixture();
    const observers = new Map();
    const observable = {
        observe: (owner, callback) => observers.set(owner, callback),
        unobserve: (owner) => observers.delete(owner),
    };
    function Service() {}
    Service.prototype.submitOneClickChallenge = () => observable;
    const code = block("            const submitPointsChallenge =", "        const getSbcInventoryRules =");
    vm.runInNewContext(code.slice(0, code.lastIndexOf("\n        }")), { ...f, UTSBCService: Service });
    assert.equal(new Service().submitOneClickChallenge({ id: 8 }, { id: 1 }, [123]), observable);
    let nativeCalls = 0;
    observable.observe({}, () => nativeCalls++);
    assert.doesNotThrow(() => {
        for (const callback of [...observers.values()]) callback(observable, { success: true });
    });

    assert.equal(nativeCalls, 1);
    assert.equal(observers.size, 1);
    assert.deepEqual(Array.from(f.info.douagain.SBCList), [1]);
});

test("other shortcut refresh failures are logged without interrupting native submission completion", () => {
    const f = fixture();
    const observers = new Map();
    const observable = {
        observe: (owner, callback) => observers.set(owner, callback),
        unobserve: (owner) => observers.delete(owner),
    };
    function Service() {}
    Service.prototype.submitOneClickChallenge = () => observable;
    const code = block("            const submitPointsChallenge =", "        const getSbcInventoryRules =");
    f.events.changeHeaderSBCEntrance = () => { throw new Error("render failed"); };
    vm.runInNewContext(code.slice(0, code.lastIndexOf("\n        }")), { ...f, UTSBCService: Service });
    new Service().submitOneClickChallenge({ id: 8 }, { id: 1 }, [123]);
    let nativeCalls = 0;
    observable.observe({}, () => nativeCalls++);
    assert.doesNotThrow(() => {
        for (const callback of [...observers.values()]) callback(observable, { success: true });
    });
    assert.equal(nativeCalls, 1);
    assert.equal(f.errors.length, 1);
    assert.equal(f.notices[0][0], "sbc.points.headerRefreshFailed");
    assert.equal(observers.size, 1);
});
