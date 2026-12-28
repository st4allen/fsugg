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
class Element {
    constructor() {
        this._children = []; this.style = {}; this.listeners = {}; this._text = ""; this._classes = new Set();
        this.classList = {
            add: (c) => this._classes.add(c),
            remove: (c) => this._classes.delete(c),
            contains: (c) => this._classes.has(c),
            toggle: (c, force) => { const next = force ?? !this._classes.has(c); next ? this._classes.add(c) : this._classes.delete(c); return next; },
        };
    }
    get children() { return this._children; }
    get textContent() { return this._text; }
    set textContent(value) { this._text = String(value); this._children = []; }
    appendChild(node) { this._children.push(node); return node; }
    prepend(node) { this._children.unshift(node); }
    addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); }
}
function item(id, { player = true, duplicate = false, untradeable = true, discardable = true, rating = 80 } = {}) {
    return {
        id, definitionId: id + 100, duplicateId: duplicate ? id + 1000 : 0, tradable: !untradeable, rating,
        isPlayer: () => player, isDuplicate: () => duplicate, isDiscardable: () => discardable,
        getStaticData: () => ({ name: player ? `Player ${id}` : `Item ${id}` }),
    };
}
function fixture(options = {}) {
    const calls = [], notices = [], errors = [], storage = [], transfer = [], timers = new Set();
    let unassigned = options.unassigned ?? [], current, maxInFlight = 0, inFlight = 0;
    const controller = { getStorePacks: () => calls.push(["refresh"]) };
    current = controller;
    const draws = options.draws ?? [[item(1), item(2, { duplicate: true }), item(3, { duplicate: true, untradeable: false }),
        item(4, { player: false }), item(5, { player: false, duplicate: true })]];
    const response = (name, action) => ({
        observe(owner, callback) {
            calls.push([name]);
            inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
            if (options.hang === name) return;
            queueMicrotask(() => {
                inFlight--;
                const failure = options.fail === name;
                callback(this, failure ? { success: false, status: 521, error: { code: 521 } }
                    : { success: true, response: action() });
            });
        },
        unobserve() {},
    });
    const packs = draws.map((draw, index) => ({
        id: 10, isMyPack: true, tradable: false,
        open: () => response(`open ${index + 1}`, () => {
            unassigned = [...draw];
            if (options.pauseOnOpen) events.pause();
            if (options.leaveOnOpen) current = {};
            return { items: draw };
        }),
    }));
    packs.push({ id: 10, isMyPack: true, tradable: true, open() { throw new Error("wrong variant"); } });
    packs.push({ id: 10, isMyPack: false, tradable: false, open() { throw new Error("store purchase"); } });
    const popups = [], inputs = [], buttons = [];
    function Dialog(config) {
        this.config = config; this.view = { __msg: new Element() };
        this.onExit = { observe: (_, callback) => { this.exit = (option) => callback(this.onExit, option); }, unobserve() {} };
    }
    Dialog.prototype.init = function () {};
    Dialog.prototype.getView = function () { return this.view; };
    function Input() {
        this.value = 1; this.root = new Element();
        this._currencyInput = { getRootElement: () => new Element() };
        this._decrementBtn = this._incrementBtn = { getRootElement: () => new Element() };
        inputs.push(this);
    }
    Object.assign(Input.prototype, {
        init() {}, getRootElement() { return this.root; }, setMaxValue(value) { this.max = value; },
        setMinValue(value) { this.min = value; }, setValue(value) { this.value = value; }, getValue() { return this.value; },
    });
    const info = { run: {} };
    const events = {
        notice: (...args) => notices.push(args), showLoader: () => calls.push(["show"]),
        hideLoader: () => calls.push(["hide"]), changeLoadingText() {},
        pause: () => { info.run.openPacks = false; }, wait: async () => {},
        readLockStorage: async () => { calls.push(["storage"]); return Array(options.storageCount ?? storage.length).fill({}); },
        createElementWithConfig: (_, config) => Object.assign(new Element(), config),
        createButton: (_, text, callback, classes) => {
            const root = new Element();
            root.textContent = text;
            root.className = classes ?? "";
            const button = { getRootElement: () => root, setText: (value) => { root.textContent = value; },
                setInteractionState(value) { this.enabled = value; }, click: callback };
            buttons.push(button);
            return button;
        },
    };
    const context = {
        events, info, cntlr: { current: () => current }, AbortController, JSUtils: { isNumber: (value) => typeof value === "number" },
        EADialogViewController: Dialog, EADialogView: { Type: { MESSAGE: 1 } }, UTNumericInputSpinnerControl: Input,
        UTStandardButtonControl: function () {}, enums: { UIDialogOptions: { OK: 2, CANCEL: 3 } },
        gPopupClickShield: { setActivePopup: (popup) => popups.push(popup) },
        document: { createElement: () => new Element() },
        setTimeout(callback) { const timer = { callback }; timers.add(timer); return timer; },
        clearTimeout: (timer) => timers.delete(timer),
        ItemPile: { CLUB: 1, STORAGE: 2, TRANSFER: 3 }, PurchasePackType: { ALL: 0 },
        INVENTORY_TIMEOUT: 45000,
        fy: (key) => Array.isArray(key) ? `${key[0]}: ${key.slice(1).join(", ")}` : key,
        LOG: { info() {}, warn() {}, error() {}, debug() {}, once() {}, path: (u) => u },
        console: { error: (...args) => errors.push(args), log() {}, warn() {}, info() {}, debug() {} },
        repositories: {
            Store: { setDirty: () => calls.push(["dirty"]), myPacks: { values: () => packs } },
            Item: {
                unassigned: { reset() {} }, transfer: { reset() {} },
                getTransferItems: () => Array(options.transferCount ?? transfer.length).fill({}),
                getPileSize: (pile) => pile === 2 ? options.storageLimit ?? 100 : options.transferLimit ?? 100,
            },
        },
        services: {
            Store: { getPacks: () => response("packs", () => ({ packs })) },
            User: { getUser: () => ({ decrementNumUnopenedPacks: () => calls.push(["decrement"]) }) },
            Item: {
                requestUnassignedItems: () => response("unassigned", () => options.invalidUnassigned ? {} : { items: unassigned }),
                requestTransferItems: () => response("transfer", () => options.invalidTransfer ? {}
                    : { items: Array(options.transferCount ?? transfer.length).fill({}) }),
                move: (items, pile, storageFlag) => response(`move ${pile}`, () => {
                    calls.push(["moved", items.map((i) => i.id), pile, storageFlag]);
                    const moved = options.partial === pile ? items.slice(0, 1) : items;
                    unassigned = unassigned.filter((i) => !moved.includes(i));
                    if (pile === 2) storage.push(...moved);
                    if (pile === 3) transfer.push(...moved);
                    return { items: moved };
                }),
                discard: (items) => response("discard", () => {
                    assert.ok(items.every((i) => !i.isPlayer() && i.duplicateId > 0));
                    calls.push(["discarded", items.map((i) => i.id)]);
                    unassigned = unassigned.filter((i) => !items.includes(i));
                    return { items };
                }),
            },
        },
    };
    vm.runInNewContext(block("        const readSbcInventoryResponse =", "        events.readSbcClub ="), context);
    vm.runInNewContext(block("        let autoPackJob = null;", "        //** 25.21 批量开包：球员包结果弹窗"), context);
    vm.runInNewContext(block("        events.updateAutoPackButtons =", "        events.getMyPackFilterOptions ="), context);
    return { ...context, packs, calls, notices, errors, timers, inputs, popups, buttons, storage, transfer,
        unassigned: () => unassigned, concurrency: () => maxInFlight,
        run: (quantity = draws.length, tradable = false) => events.openPacks(10, "Test Pack", quantity, tradable) };
}

test("all owned pack types open in sequence and route every item without rating gates or player discards", async () => {
    const f = fixture();
    const result = await f.run();
    assert.equal(result.opened, 1); assert.equal(result.completed, 1); assert.equal(result.error, "");
    assert.deepEqual(Array.from(result.items, (i) => i.destination), ["club", "storage", "transfer", "club", "discard"]);
    assert.deepEqual(Array.from(result.items, (i) => i.rating), [80, 80, 80, null, null]);
    assert.equal(f.concurrency(), 1); assert.equal(f.unassigned().length, 0);
    assert.equal(f.popups.length, 1); assert.ok(f.calls.some(([name]) => name === "discarded"));
    assert.equal(f.info.run.openPacks, false);
});

test("native duplicate players use the tradable getter and have no untradeable field", () => {
    const f = fixture();
    for (const tradable of [true, false]) {
        const player = item(80, { duplicate: true });
        Object.defineProperty(player, "tradable", { get: () => tradable });
        assert.equal(player.untradeable, undefined);
        assert.equal(f.events.getAutoPackDestination(player), tradable ? "transfer" : "storage");
    }
});

test("quantity and exact tradeability selection cannot buy a store pack or open another variant", async () => {
    const f = fixture({ draws: [[item(1)], [item(2)], [item(3)]] });
    const result = await f.run(2);
    assert.equal(result.opened, 2);
    assert.deepEqual(f.calls.filter(([name]) => name.startsWith("open ")).map(([name]) => name), ["open 1", "open 2"]);
    const short = await f.run(4);
    assert.match(short.error, /packnotenough/);
    assert.equal(short.opened, 0);
});

test("invalid input stops before mutation", async () => {
    for (const value of [0, -1, 1.5, NaN, "2"]) {
        const f = fixture(); await f.run(value);
        assert.equal(f.calls.length, 0); assert.equal(f.notices.length, 1);
    }
});

test("leftover player cards settle to club before opening; unsupported items still stop", async () => {
    // 上一轮残留的玩家卡先归到俱乐部，清空未分配后继续开包，不自动卖/不丢弃。
    const f = fixture({ unassigned: [item(90)] });
    const result = await f.run();
    assert.equal(result.error, "");
    assert.ok(f.calls.some(([name]) => name.startsWith("open ")));
    assert.equal(f.unassigned().length, 0);

    // 球员 picks 等不可自动处理的物品留在未分配，停下并提示手动处理。
    const pick = item(99, { player: false, duplicate: true });
    pick.isPlayerPickItem = () => true;
    const g = fixture({ unassigned: [pick] });
    const stopped = await g.run();
    assert.match(stopped.error, /unassigned/);
    assert.ok(!g.calls.some(([name]) => name.startsWith("open ")));
    assert.equal(g.popups.length, 1);
});

test("full or unavailable storage/transfer stops before opening a pack", async () => {
    for (const options of [{ storageCount: 100 }, { transferCount: 100 }, { storageLimit: 0 }, { transferLimit: 0 }]) {
        const f = fixture(options), result = await f.run();
        assert.match(result.error, /openpack.full/);
        assert.equal(result.opened, 0); assert.equal(f.info.run.openPacks, false);
    }
});

test("insufficient space discovered after opening keeps the pack unassigned and stops", async () => {
    const f = fixture({ storageCount: 99, draws: [[item(1, { duplicate: true }), item(2, { duplicate: true })], [item(3)]] });
    const result = await f.run();
    assert.equal(result.opened, 1); assert.equal(result.completed, 0);
    assert.match(result.error, /openpack.full/); assert.equal(f.unassigned().length, 2);
    assert.ok(!f.calls.some(([name]) => name === "moved" || name === "open 2"));
});

test("a failed assignment retains earlier confirmed destinations and never opens the next pack", async () => {
    const f = fixture({ fail: "move 2", draws: [[item(1), item(2, { duplicate: true })], [item(3)]] });
    const result = await f.run();
    assert.equal(result.opened, 1); assert.equal(result.completed, 0);
    assert.deepEqual(Array.from(result.items, (i) => i.destination), ["club", "unknown"]);
    assert.match(result.error, /521/); assert.equal(f.errors.length, 1);
    assert.ok(!f.calls.some(([name]) => name === "open 2"));
});

test("success-shaped partial moves are detected by a fresh unassigned read", async () => {
    const f = fixture({ partial: 1, draws: [[item(1), item(2)], [item(3)]] });
    const result = await f.run();
    assert.deepEqual(Array.from(result.items, (i) => i.destination), ["club", "unassigned"]);
    assert.match(result.error, /assignmentfailed/); assert.equal(result.completed, 0);
});

test("open failure and malformed inventory responses stop, show summary and release the loader", async () => {
    for (const options of [{ fail: "open 1" }, { invalidUnassigned: true }, { invalidTransfer: true }]) {
        const f = fixture(options), result = await f.run();
        assert.ok(result.error); assert.equal(result.opened, 0);
        assert.equal(f.popups.length, 1); assert.equal(f.info.run.openPacks, false);
        assert.ok(f.calls.some(([name]) => name === "hide"));
    }
});

test("a full pile after the first pack prevents opening the next pack", async () => {
    const f = fixture({ storageLimit: 1, draws: [[item(1, { duplicate: true })], [item(2)]] });
    const result = await f.run();
    assert.equal(result.opened, 1); assert.equal(result.completed, 1);
    assert.equal(result.items[0].destination, "storage");
    assert.match(result.error, /openpack.full/);
});

test("a failed quick sell is not retried and preserves all unsold items", async () => {
    const f = fixture({ fail: "discard", draws: [[item(1, { player: false, duplicate: true })], [item(2)]] });
    const result = await f.run();
    assert.equal(result.opened, 1); assert.equal(result.items[0].destination, "unknown");
    assert.equal(f.unassigned().length, 1);
    assert.equal(f.calls.filter(([name]) => name === "discard").length, 1);
});

test("player picks and non-discardable duplicates are never quick-sold or chosen automatically", async () => {
    const pick = item(1, { player: false, duplicate: true });
    pick.isPlayerPickItem = () => true;
    for (const unsupported of [pick, item(2, { player: false, duplicate: true, discardable: false })]) {
        const f = fixture({ draws: [[unsupported]] }), result = await f.run();
        assert.match(result.error, /openpack.unsupported/);
        assert.equal(result.items[0].destination, "unassigned");
        assert.ok(!f.calls.some(([name]) => name === "discard"));
    }
});

test("timeout reports an unknown destination without retrying a mutating request", async () => {
    const f = fixture({ hang: "move 1", draws: [[item(1)]] });
    const task = f.run();
    for (let i = 0; i < 15; i++) await new Promise((resolve) => setImmediate(resolve));
    assert.equal(f.timers.size, 1);
    [...f.timers][0].callback();
    const result = await task;
    assert.match(result.error, /timeout/); assert.equal(result.items[0].destination, "unknown");
    assert.equal(f.calls.filter(([name]) => name === "move 1").length, 1);
});

test("pause or navigation change finishes the current pack but does not open another", async () => {
    for (const options of [{ pauseOnOpen: true }, { leaveOnOpen: true }]) {
        const f = fixture({ ...options, draws: [[item(1)], [item(2)]] });
        const result = await f.run();
        assert.equal(result.opened, 1); assert.equal(result.completed, 1); assert.equal(result.stopped, true);
        assert.equal(result.items[0].destination, "club");
    }
});

test("concurrent jobs and repeat confirmation events cannot double-open", async () => {
    const f = fixture();
    const first = f.run();
    await f.run();
    await first;
    assert.ok(f.notices.some(([key]) => key === "openpack.busy"));
    assert.equal(f.calls.filter(([name]) => name === "open 1").length, 1);
    const g = fixture();
    const popup = g.events.openPacksConfirmPopup(10, "Test Pack", 1, false);
    assert.equal(g.inputs[0].value, 1);
    popup.exit(3); assert.ok(!g.calls.some(([name]) => name.startsWith("open ")));
    const h = fixture();
    let starts = 0;
    h.events.openPacks = () => { starts++; };
    const confirm = h.events.openPacksConfirmPopup(10, "Test Pack", 1, false);
    confirm.exit(2); confirm.exit(2);
    assert.equal(starts, 1);
});

test("maximum fills the exact selected pack count without opening until confirmation", () => {
    for (const count of [1, 3, 50]) {
        for (const tradable of [false, true]) {
            const f = fixture(), starts = [];
            f.events.openPacks = (...args) => starts.push(args);
            const popup = f.events.openPacksConfirmPopup(10, "Test Pack", count, tradable);
            assert.equal(f.inputs[0].value, 1);
            assert.equal(f.inputs[0].max, count);
            const max = f.buttons[0];
            assert.equal(max.getRootElement().textContent, "openpack.max");
            assert.equal(max.getRootElement().title, `openpack.maxhint: ${count}`);
            assert.ok(max.getRootElement().className.includes("call-to-action"));
            const heading = popup.getView().__msg.children[0];
            const row = popup.getView().__msg.children[1];
            assert.equal(popup.getView().__msg.style.padding, "0 clamp(.5rem, 3vw, 2rem)");
            assert.equal(popup.getView().__msg.style.overflowY, "auto");
            assert.equal(heading.className, "fsu-auto-pack-quantity-heading");
            assert.equal(heading.children[0].textContent, "openpack.quantity");
            assert.equal(heading.children[1], max.getRootElement());
            assert.equal(heading.style.display, "flex");
            assert.equal(heading.style.alignItems, "center");
            assert.equal(row.className, "fsu-auto-pack-quantity");
            assert.equal(row.children[0], f.inputs[0].getRootElement());
            assert.equal(row.children.length, 1);
            assert.equal(row.style.width, "100%");
            assert.equal(f.inputs[0].getRootElement().style.display, "grid");
            assert.equal(f.inputs[0].getRootElement().style.gridTemplateColumns, "2.5rem minmax(0, 1fr) 2.5rem");
            assert.equal(f.inputs[0].getRootElement().style.minWidth, "0");
            assert.equal(f.inputs[0].getRootElement().style.width, "100%");
            assert.equal(max.getRootElement().style.width, "auto", "Override EA dialog buttons' native width:100%");
            assert.equal(max.getRootElement().style.whiteSpace, "nowrap");
            max.click();
            max.click();
            assert.equal(f.inputs[0].value, count);
            assert.equal(starts.length, 0);
            assert.equal(f.calls.length, 0, "Filling the maximum makes no EA requests");
            popup.exit(2);
            popup.exit(2);
            assert.deepEqual(starts, [[10, "Test Pack", count, tradable]]);
        }
    }
});

test("maximum remains editable and cancellation never starts opening", () => {
    const f = fixture(), starts = [];
    f.events.openPacks = (...args) => starts.push(args);
    const popup = f.events.openPacksConfirmPopup(10, "Test Pack", 5, false);
    f.buttons[0].click();
    f.inputs[0].setValue(2);
    popup.exit(2);
    assert.deepEqual(starts, [[10, "Test Pack", 2, false]]);
    const g = fixture();
    const cancelled = g.events.openPacksConfirmPopup(10, "Test Pack", 5, false);
    g.buttons[0].click();
    cancelled.exit(3);
    assert.equal(g.calls.length, 0);
});

test("invalid available counts do not create a maximum button or confirmation popup", () => {
    for (const count of [0, -1, 1.5, NaN, "3"]) {
        const f = fixture();
        assert.equal(f.events.openPacksConfirmPopup(10, "Test Pack", count, false), undefined);
        assert.equal(f.buttons.length, 0);
        assert.equal(f.popups.length, 0);
        assert.ok(f.notices.some(([key]) => key === "openpack.invalidquantity"));
        assert.equal(f.calls.length, 0);
    }
});

test("summary lists all acquired players, scores and destinations, including beyond the old 20-player limit", () => {
    const f = fixture();
    const items = Array.from({ length: 25 }, (_, i) => ({ pack: 1, name: `<Player ${i}>`, rating: 80 + i % 10, destination: "club" }));
    const popup = f.events.showAutoPackSummary({ packName: "Pack", requested: 1, opened: 1, completed: 1, items, error: "", stopped: false });
    const list = popup.getView().__msg.children[2];
    const table = list.children[1];
    const tbody = table.children[1];
    assert.equal(tbody.children.length, 25);
    assert.equal(tbody.children[24].children[1].textContent, "<Player 24>");
    assert.equal(tbody.children[24].children[2].textContent, "84");
    assert.equal(tbody.children[24].children[3].textContent, "openpack.destination.club");
});

test("sort checkbox row toggles between pack order and high-to-low rating, non-player items stay last", () => {
    const f = fixture();
    const items = [
        { pack: 1, name: "C", rating: 70, destination: "club" },
        { pack: 1, name: "A", rating: 90, destination: "club" },
        { pack: 1, name: "Item", rating: null, destination: "storage" },
        { pack: 1, name: "B", rating: 84, destination: "club" },
    ];
    const popup = f.events.showAutoPackSummary({ packName: "Pack", requested: 1, opened: 1, completed: 1, items, error: "", stopped: false });
    const list = popup.getView().__msg.children[2];
    const sortRow = f.buttons[0];
    const sortBox = sortRow.getRootElement().children[0];
    const sortText = sortRow.getRootElement().children[1];
    const table = list.children[1];
    const tbody = table.children[1];
    const names = () => tbody.children.map((row) => row.children[1].textContent);
    // 默认包次顺序，勾选框为空，评分表头为纯文字
    assert.equal(sortText.textContent, "openpack.sort.rating");
    assert.equal(sortBox.textContent, "");
    assert.equal(table.children[0].children[2].textContent, "openpack.column.rating");
    assert.deepEqual(names(), ["C", "A", "Item", "B"]);
    // 勾选：评分降序，非物品排末尾，勾选框打勾
    sortRow.click();
    assert.equal(sortBox.textContent, "✓");
    assert.deepEqual(names(), ["A", "B", "C", "Item"]);
    // 取消勾选：恢复包次顺序
    sortRow.click();
    assert.equal(sortBox.textContent, "");
    assert.deepEqual(names(), ["C", "A", "Item", "B"]);
});

test("summary keeps short columns on one line and preserves long names and safety warnings", () => {
    const f = fixture();
    const destinations = ["club", "storage", "transfer", "discard", "unassigned", "unknown"];
    const items = destinations.map((destination, index) => ({
        pack: index + 1, name: "A very long player name that must remain readable", rating: 99, destination,
    }));
    const popup = f.events.showAutoPackSummary({ packName: "Pack", requested: 6, opened: 6, completed: 6, items, error: "", stopped: false });
    assert.equal(popup.getView().__msg.style.maxHeight, "calc(90vh - 12rem)");
    assert.equal(popup.getView().__msg.style.overflowY, "auto");
    const list = popup.getView().__msg.children[2], table = list.children[1];
    assert.equal(list.style.overflow, "auto");
    assert.equal(list.style.maxHeight, "min(55vh, calc(90vh - 16rem))");
    assert.equal(table.style.fontSize, ".875rem");
    assert.equal(table.style.lineHeight, "1.35");
    const tbody = table.children[1];
    for (const [index, row] of tbody.children.entries()) {
        assert.equal(row.children[0].style.whiteSpace, "nowrap");
        assert.equal(row.children[2].style.whiteSpace, "nowrap");
        assert.equal(row.children[1].textContent, items[index].name);
        assert.equal(row.children[1].style.overflowWrap, "anywhere");
        assert.equal(row.children[3].style.whiteSpace, index < 4 ? "nowrap" : "normal");
        assert.equal(row.children[3].textContent, `openpack.destination.${destinations[index]}`);
        assert.ok(row.children.every((cell) => cell.style.padding === ".35rem .2rem"));
        assert.ok(row.children.every((cell) => cell.style.textOverflow !== "ellipsis"));
    }
    for (const index of [0, 2, 3]) assert.equal(table.children[0].children[index].style.whiteSpace, "nowrap");
});

test("buttons appear for non-player packs, refresh counts and preserve the chosen variant", () => {
    const f = fixture();
    const root = { classList: { contains: () => true } }, container = new Element();
    const tile = { articleId: 10, getRootElement: () => root, __articleActionContainer: container };
    const pack = { packId: 10, packName: "Items Pack", count: 3, tradable: false, isPlayers: false };
    const view = { getStoreCategory: () => "mypacks", storePacks: [tile], _fsuPacks: { "10-false": pack } };
    let args;
    f.events.openPacksConfirmPopup = (...values) => { args = values; };
    f.events.updateAutoPackButtons(view);
    assert.equal(container.children.length, 1);
    assert.match(container.children[0].textContent, /\(3\)/);
    pack.count = 2; f.events.updateAutoPackButtons(view);
    tile._fsuAutoPackButton.click();
    assert.equal(container.children.length, 1);
    assert.deepEqual(args, [10, "Items Pack", 2, false]);
    assert.match(container.children[0].textContent, /\(2\)/);
});

test("auto-opening labels reserve intrinsic width and stay on one line without changing other pack footers", () => {
    const css = block("        GM_addStyle(`\n            .ut-store-pack-details-view .ut-store-pack-details-view--footer:has(> .fsu-bulkopen)",
        "        GM_addStyle(`\n            #NotificationLayer");
    assert.match(css, /white-space: nowrap/);
    assert.match(css, /flex: 0 0 auto; width: auto; min-width: max-content/);
    assert.match(css, /font-size: clamp\(\.75rem, 1\.2vw, \.9rem\)/);
    assert.match(css, /> button:not\(\.fsu-bulkopen\)/);
    assert.match(css, /flex-wrap: wrap/);
    assert.match(css, /flex: 1 1 auto; width: auto; min-width: max-content/);
    assert.doesNotMatch(css, /overflow: hidden|text-overflow: ellipsis|request|openPacks/);
});

test("new auto-opening UI messages provide all existing languages", () => {
    for (const key of ["max", "maxhint", "quantity"]) {
        const match = source.match(new RegExp(`"openpack\\.${key}": \\[([^\\n]+)\\]`));
        assert.ok(match, key);
        assert.equal(vm.runInNewContext(`[${match[1]}]`).length, 3);
    }
    const keys = [...source.matchAll(/"openpack\.(?:destination|column)\.[^"]+": \[([^\n]+)\]/g)];
    assert.equal(keys.length, 10);
    for (const [, value] of keys) assert.equal(vm.runInNewContext(`[${value}]`).length, 3);
    assert.doesNotMatch(block("        events.updateAutoPackButtons =", "        events.getMyPackFilterOptions ="), /__currencyLabel/);
});
