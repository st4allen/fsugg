const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { performance } = require("node:perf_hooks");
const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");
function block(start, end) {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from > 0 && to > from);
    return source.slice(from, to);
}

function auction() {
    let popupCount = 0, connected = true, price = 1000;
    const listed = [], notices = [];
    const observers = new Map();
    const observable = {
        observe(owner, callback) { observers.set(owner, callback); },
        unobserve(owner) { observers.delete(owner); },
    };
    function UTItemService() {}
    UTItemService.prototype.list = function (...args) {
        listed.push({ receiver: this, args });
        return observable;
    };
    const service = new UTItemService();
    const item = { definitionId: 123 };
    const button = { getRootElement: () => ({ isConnected: connected }) };
    const panel = { item, _onList(_, __, prices) {
        return service.list(this.item, prices.bidAmount, prices.buyAmount, prices.duration);
    } };
    const events = {
        fillListingPrices: async () => ({ bidAmount: 950, buyAmount: 1000 }),
        getCachePrice: () => ({ num: price }),
        popup() { popupCount++; },
        notice: (...args) => notices.push(args),
    };
    vm.runInNewContext(block("        const quickListingItems =", "        UTSelectItemFromClubViewController.prototype.updateItemList"), {
        events, UTItemService,
    });
    return {
        events, panel, item, button, listed, notices, service, observable, observers,
        respond(result) {
            for (const callback of [...observers.values()]) callback(observable, result);
        },
        count: () => popupCount,
        changePrice: () => { price = 900; },
        disconnect: () => { connected = false; },
    };
}

test("quick auction lists directly and only notifies after successful response", async () => {
    const f = auction();
    const pending = f.events.quickListAtLowPrice(f.panel, f.item, f.button);
    await f.events.quickListAtLowPrice(f.panel, f.item, f.button);
    await pending;
    assert.equal(f.count(), 0);
    assert.equal(f.listed.length, 1);
    assert.deepEqual(f.listed[0].args, [f.item, 950, 1000, 3600]);
    assert.equal(f.listed[0].receiver, f.service);
    assert.equal(f.notices.length, 0);
    f.respond({ success: true });
    f.respond({ success: true });
    assert.equal(f.notices.length, 1);
    assert.deepEqual(Array.from(f.notices[0][0]), ["notice.quickauctionlisted", "950", "1,000"]);
    assert.equal(f.notices[0][1], 0);
    assert.equal(f.observers.size, 0);
    assert.equal(f.panel._fsuQuickListing, false);
});

test("failed quick listing never shows a success notice or removes native observers", async () => {
    const f = auction();
    await f.events.quickListAtLowPrice(f.panel, f.item, f.button);
    let nativeCalls = 0;
    const nativeOwner = {};
    f.observable.observe(nativeOwner, () => nativeCalls++);
    f.respond({ success: false, status: 403 });
    assert.equal(f.notices.length, 0);
    assert.equal(nativeCalls, 1);
    assert.equal(f.observers.size, 1);
    assert.ok(f.observers.has(nativeOwner));
    assert.equal(f.panel._fsuQuickListing, false);
});

test("quick listing refuses a changed player, price, or detached button", async () => {
    for (const change of [(f) => { f.panel.item = {}; }, (f) => f.changePrice(), (f) => f.disconnect()]) {
        const f = auction();
        const pending = f.events.quickListAtLowPrice(f.panel, f.item, f.button);
        change(f);
        await pending;
        assert.equal(f.listed.length, 0);
        assert.equal(f.count(), 0);
        if (f.panel.item === f.item && f.button.getRootElement().isConnected) {
            assert.equal(f.notices[0][0], "notice.auctionchanged");
        }
    }
});

test("invalid listing prices never list or notify success", async () => {
    const f = auction();
    f.events.fillListingPrices = async () => undefined;
    await f.events.quickListAtLowPrice(f.panel, f.item, f.button);
    assert.equal(f.count(), 0);
    assert.equal(f.listed.length, 0);
    assert.equal(f.notices.length, 0);
});

test("ordinary listing preserves observable, native arguments, and notification behavior", () => {
    const f = auction();
    const result = f.service.list(f.item, 500, 600, 1800, "extra");
    assert.equal(result, f.observable);
    assert.deepEqual(f.listed[0].args, [f.item, 500, 600, 1800, "extra"]);
    assert.equal(f.observers.size, 0);
    f.respond({ success: true });
    assert.equal(f.notices.length, 0);
});

test("throwing native listing releases pending guard and quick-only marker", async () => {
    const f = auction();
    f.panel._onList = () => { throw new Error("native error"); };
    await assert.rejects(f.events.quickListAtLowPrice(f.panel, f.item, f.button), /native error/);
    assert.equal(f.panel._fsuQuickListing, false);
    f.service.list(f.item, 500, 600, 1800);
    assert.equal(f.observers.size, 0);
});

function points() {
    const events = {};
    vm.runInNewContext(block("        events.findPointsSbcSelection =", "        events.selectPointsSbcFromInventory ="), {
        events, performance, setTimeout, OneClickSBCWorkAreaTab: { STORAGE: "storage" },
    });
    return events;
}
function entry(id, points, tab = "club", rating = 80, tradable = false) {
    return { item: { id, rating, tradable, sbsScore: points }, tab };
}

test("points storage preference is independent and takes priority within the 20-point surplus band", async () => {
    const events = points(), inventory = [entry(1, 200), entry(2, 220, "storage")];
    const signal = new AbortController().signal;
    const normal = await events.findPointsSbcSelection(inventory, 200, 1, signal, false);
    const storage = await events.findPointsSbcSelection(inventory, 200, 1, signal, true);
    assert.equal(normal.entries[0].item.id, 1);
    assert.equal(storage.entries[0].item.id, 2);
    assert.equal(storage.points, 220);
});

test("close points solutions outrank storage and soft tradability preferences outside the surplus band", async () => {
    const events = points(), signal = new AbortController().signal;
    for (const preferStorage of [false, true]) {
        const result = await events.findPointsSbcSelection([
            entry(1, 200, "club", 80, true), entry(2, 300, "storage"),
        ], 200, 1, signal, preferStorage);
        assert.equal(result.points, 200);
        assert.equal(result.entries[0].item.id, 1);
    }
});

test("5000-point SBC uses the available 5010-point low-card solution at either rating cap instead of three 85s", async () => {
    const events = points(), signal = new AbortController().signal;
    const inventory = [
        ...Array.from({ length: 3 }, (_, index) => entry(index + 1, 2100, "storage", 85)),
        ...Array.from({ length: 15 }, (_, index) => entry(index + 4, 330, "club", 83)),
        ...Array.from({ length: 3 }, (_, index) => entry(index + 19, 20, "club", 55)),
    ];
    for (const ratingLimit of [84, 85]) {
        const result = await events.findPointsSbcSelection(inventory, 5000, 20, signal, true, ratingLimit);
        assert.equal(result.points, 5010);
        assert.equal(result.entries.length, 18);
        assert.ok(result.entries.every(({ item }) => item.rating < 85));
    }
});

test("the preferred surplus band includes 20 points but excludes 21 even for storage cards", async () => {
    const events = points();
    const result = await events.findPointsSbcSelection([
        entry(1, 5000), entry(2, 5020, "storage"), entry(3, 5021, "storage"), entry(4, 6300, "storage"),
    ], 5000, 1, new AbortController().signal, true, 85);
    assert.equal(result.points, 5020);
    assert.equal(result.entries[0].item.id, 2);
});

test("when no close solution exists, minimum surplus outranks storage and soft tradability preferences", async () => {
    const events = points(), signal = new AbortController().signal;
    for (const preferStorage of [false, true]) {
        const result = await events.findPointsSbcSelection([
            entry(1, 5100, "club", 85, true), entry(2, 5200), entry(3, 6300, "storage"),
        ], 5000, 1, signal, preferStorage, 85);
        assert.equal(result.points, 5100);
        assert.equal(result.entries[0].item.id, 1);
    }
});

test("surplus comparison uses raw points after GCD scaling and obeys the native card limit", async () => {
    const events = points(), signal = new AbortController().signal;
    const scaled = await events.findPointsSbcSelection([
        entry(1, 5010), entry(2, 5040, "storage"),
    ], 5001, 1, signal, true, 85);
    assert.equal(scaled.points, 5010);
    const inventory = [entry(1, 2500), entry(2, 2500), entry(3, 5100, "storage")];
    const limited = await events.findPointsSbcSelection(inventory, 5000, 1, signal, true, 85);
    assert.equal(limited.points, 5100);
    const expanded = await events.findPointsSbcSelection(inventory, 5000, 2, signal, true, 85);
    assert.equal(expanded.points, 5000);
});

test("storage preference never outranks the rating cap or tradability protection", async () => {
    const events = points(), signal = new AbortController().signal;
    for (const protectedStorage of [entry(2, 200, "storage", 87), entry(2, 200, "storage", 80, true)]) {
        const result = await events.findPointsSbcSelection([entry(1, 200), protectedStorage], 200, 1, signal, true, 86);
        assert.equal(result.entries[0].item.id, 1);
    }
});

test("raising the hard rating cap admits high-rated cards without disabling tradability protection", async () => {
    const events = points(), signal = new AbortController().signal;
    const inventory = [entry(1, 300), entry(2, 200, "club", 87)];
    const protectedResult = await events.findPointsSbcSelection(inventory, 200, 1, signal, false, 86);
    const unprotectedResult = await events.findPointsSbcSelection(inventory, 200, 1, signal, false, 87);
    assert.equal(protectedResult.entries[0].item.id, 1);
    assert.equal(unprotectedResult.entries[0].item.id, 2);
    const tradable = await events.findPointsSbcSelection([
        entry(1, 210), entry(2, 200, "storage", 87, true),
    ], 200, 1, signal, true, 99);
    assert.equal(tradable.entries[0].item.id, 1);
});

test("hard rating cap never falls back to higher-rated cards when no alternative exists", async () => {
    const events = points();
    const result = await events.findPointsSbcSelection([entry(1, 200, "club", 87)], 200, 1,
        new AbortController().signal, true, 86);
    assert.equal(result, null);
    const higher = await events.findPointsSbcSelection([entry(1, 200, "club", 87)], 200, 1,
        new AbortController().signal, true, 87);
    assert.equal(higher.entries[0].item.id, 1);
});

test("grouped points DP matches exhaustive storage-aware selection objectives", async () => {
    const events = points(), signal = new AbortController().signal;
    const compare = (a, b) => {
        for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return a[index] - b[index];
        return 0;
    };
    let seed = 123;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (const [preferStorage, ratingLimit] of [[false, 80], [false, 86], [false, 99], [true, 80], [true, 86], [true, 99]]) {
        for (let run = 0; run < 40; run++) {
            const step = run < 20 ? 50 : 10;
            const inventory = Array.from({ length: 6 }, (_, id) => entry(id,
                (1 + Math.floor(random() * (run < 20 ? 4 : 8))) * step, random() < .5 ? "club" : "storage",
                random() < .2 ? 87 : 80, random() < .3));
            const target = run < 20 ? 150 : 155, limit = 3;
            const objective = (selection) => {
                const total = selection.reduce((sum, { item }) => sum + item.sbsScore, 0);
                return [
                    Number(total > target + 20),
                    total > target + 20 ? total : 0,
                    selection.filter(({ item }) => item.tradable).length,
                    ...(preferStorage ? [selection.filter(({ tab }) => tab !== "storage").length] : []),
                    total,
                ];
            };
            let best;
            for (let mask = 1; mask < 1 << inventory.length; mask++) {
                const selection = inventory.filter((_, index) => mask & (1 << index));
                const value = objective(selection);
                if (selection.every(({ item }) => item.rating <= ratingLimit) && selection.length <= limit
                    && value.at(-1) >= target && (!best || compare(value, best) < 0)) best = value;
            }
            const result = await events.findPointsSbcSelection(inventory, target, limit, signal, preferStorage, ratingLimit);
            assert.equal(result === null, !best);
            if (result) {
                assert.deepEqual(objective(result.entries), best);
                assert.equal(result.points, objective(result.entries).at(-1));
                assert.equal(new Set(result.entries.map(({ item }) => item.id)).size, result.entries.length);
            }
        }
    }
});

test("obsolete FC27 options are removed and old stored values cannot reactivate them", () => {
    for (const option of ["strictlypcik", "comprange", "sbfirstcommon"]) assert.ok(!source.includes(option));
    const info = { build: { firststorage: true, pointsfirststorage: true, comprare: true } };
    const context = {
        build: {}, info,
        GM_getValue: () => JSON.stringify({
            firststorage: false, pointsfirststorage: false, comprare: false,
            strictlypcik: true, comprange: true, sbfirstcommon: true,
        }),
        _: { pick: (object, keys) => Object.fromEntries(keys.filter((key) => key in object).map((key) => [key, object[key]])),
            merge: Object.assign },
        console: { log() {} },
    };
    vm.runInNewContext(block("        build.init =", "        build.set ="), context);
    context.build.init();
    assert.deepEqual(info.build, { firststorage: false, pointsfirststorage: false, comprare: false });
    const popup = block("        events.createSbcExclusionSettings =", "        events.ignorePlayerPopup =");
    assert.match(popup, /"pointsfirststorage"/);
    const selection = block("        events.selectPointsSbcFromInventory =", "        const getNationDataProvider =");
    assert.match(selection, /preferStorage = !!info.build.pointsfirststorage/);
    assert.ok(!selection.includes("!!info.build.firststorage"));
    assert.match(popup, /"pointsratinglimit"/);
    assert.match(selection, /ratingLimit = info.set.pointsratinglimit/);
    assert.match(selection, /ratingLimit !== info.set.pointsratinglimit/);
    assert.ok(!selection.includes("pointsprotecthigh"));
});

test("entering the points work area records its set ID in the shared recent-SBC entry list", () => {
    function Controller() {}
    let nativeArgs;
    Controller.prototype.viewDidAppear = function (...args) { nativeArgs = args; return "native"; };
    const entries = [], info = { douagain: { sbc: 0 } };
    const context = {
        UTOneClickSBCWorkAreaViewController: Controller, info,
        events: { SBCListInsertToFront: (...args) => entries.push(args) },
        positionPointsButton() {},
    };
    vm.runInNewContext(block("            const appear = UTOneClickSBCWorkAreaViewController.prototype.viewDidAppear;",
        "            const submitPointsChallenge ="), context);
    const controller = new Controller();
    controller.getView = () => ({});
    controller.getViewModel = () => ({ getChallenge: () => ({ id: 33, scoreRequirement: 1000 }), getSet: () => ({ id: 99 }) });
    assert.equal(controller.viewDidAppear("argument"), "native");
    assert.deepEqual(nativeArgs, ["argument"]);
    assert.equal(info.douagain.sbc, 99);
    assert.deepEqual(entries, [[99, 1]]);
    controller.getViewModel = () => ({ getChallenge: () => ({ scoreRequirement: 0 }), getSet: () => ({ id: 88 }) });
    controller.viewDidAppear();
    assert.equal(entries.length, 1);
});

test("points submission refreshes recent entries only on success and preserves the native observable", () => {
    for (const success of [false, true]) {
        function Service() {}
        let args, callback, owner, refreshes = 0, unobserved;
        const observable = {
            observe(context, cb) { owner = context; callback = cb; },
            unobserve(context) { unobserved = context; },
        };
        Service.prototype.submitOneClickChallenge = function (...input) { args = input; return observable; };
        const info = { douagain: { sbc: 0 } };
        const code = block("            const submitPointsChallenge =", "        const getSbcInventoryRules =");
        vm.runInNewContext(code.slice(0, code.lastIndexOf("\n        }")), {
            UTSBCService: Service, info, events: { changeHeaderSBCEntrance: () => refreshes++ },
        });
        const challenge = { id: 1 }, set = { id: 99 }, players = [123];
        assert.equal(new Service().submitOneClickChallenge(challenge, set, players), observable);
        assert.deepEqual(args, [challenge, set, players]);
        callback(observable, { success });
        assert.equal(unobserved, owner);
        assert.equal(refreshes, Number(success));
        assert.equal(info.douagain.sbc, success ? 99 : 0);
    }
});

test("hidden points-SBC shortcut uses the native one-click entry flow instead of loading a squad", () => {
    for (const phone of [false, true]) {
        let requestCallback, oneClickCalls = 0, regularLoads = 0;
        const interactions = [], pushed = [];
        const challenge = { id: 33, scoreRequirement: 1000 };
        const set = { id: 99, hidden: true };
        const navigation = { pushViewController: (controller) => pushed.push(controller) };
        const controller = { getView: () => ({ setInteractionState: (value) => interactions.push(value) }),
            getNavigationController: () => navigation };
        class WorkArea {
            initWithSBCSet(set, id) { this.set = set; this.id = id; this.phone = true; }
        }
        class Split {
            initWithSBCSet(set, id) { this.set = set; this.id = id; this.phone = false; }
        }
        const events = {};
        vm.runInNewContext(block("        events.goToSBC =", "        events.setPackTileText ="), {
            events, cntlr: { current: () => controller }, UTSBCHubView: { Event: { TILE_SELECTED: "tile" } },
            services: { SBC: {
                requestChallengesForSet: () => ({ observe: (owner, callback) => { requestCallback = callback; } }),
                loadChallenge: () => { regularLoads++; throw new Error("points SBC must not load an ordinary squad"); },
            } },
            UTOneClickSBCController: { enterChallenge(owner, item, done) {
                assert.equal(owner, controller); assert.equal(item, challenge); oneClickCalls++; done();
            } },
            UTOneClickSBCWorkAreaViewController: WorkArea, UTOneClickSBCWorkAreaSplitViewController: Split,
            isPhone: () => phone,
        });
        events.goToSBC(set);
        requestCallback({ unobserve() {} }, { success: true, data: { challenges: [challenge] } });
        assert.equal(oneClickCalls, 1);
        assert.equal(regularLoads, 0);
        assert.equal(pushed[0].id, 33);
        assert.equal(pushed[0].set, set);
        assert.equal(pushed[0].phone, phone);
        assert.deepEqual(interactions, [false, true]);
    }
});
