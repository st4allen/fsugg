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
const flush = () => new Promise(setImmediate);

function fixture({ cached = 0, storage = false } = {}) {
    const views = [], notices = [], warnings = [], stats = [], pages = [], storageRequests = [], waits = [];
    const items = { data: Array.from({ length: cached }, (_, id) => ({ id, pile: "club", isPlayer: () => true })),
        resets: 0, values() { return this.data; }, reset() { this.resets++; this.data = []; } };
    class Notification {
        static UIStates = { SHOWN: "shown", DISMISSING: "dismissing" };
        constructor(dto) {
            this.dto = dto; this.disposed = 0; this.nativeDisplays = 0;
            this.content = { textContent: dto.message, style: {} };
            this.root = { isConnected: false, classes: [], querySelector: () => this.content,
                appendChild() {},
                classList: { add: (name) => this.root.classes.push(name) } };
            views.push(this);
        }
        init() {}
        display() { this.nativeDisplays++; }
        getRootElement() { return this.root; }
        removeFromSuperview() { this.root.isConnected = false; }
        dealloc() { this.disposed++; }
    }
    const layer = { layouts: 0, getRootElement: () => ({}),
        addSubview(view) { view.root.isConnected = true; view.display(); },
        layoutSubviews() { this.layouts++; } };
    function observable() {
        const observers = new Map();
        return {
            observe(owner, callback) { observers.set(owner, callback); },
            unobserve(owner) { observers.delete(owner); },
            deliver(result) { [...observers.values()].forEach(callback => callback(this, result)); },
        };
    }
    const services = {
        Authentication: { utasSession: { id: "session-1" } },
        Club: {
            clubDao: { clubRepo: { items } },
            getStats() { const request = observable(); stats.push(request); return request; },
            search(criteria) { const request = observable(); request.criteria = criteria; pages.push(request); return request; },
        },
        Configuration: { checkFeatureEnabled: () => storage },
        Item: { searchStorageItems() { const request = observable(); storageRequests.push(request); return request; } },
        Notification: { queue: (message) => notices.push(message),
            clearAll() { throw new Error("Do not clear native notifications"); } },
    };
    const events = { notice: (key, type) => notices.push([key, type]),
        wait: (...args) => { waits.push(args); return Promise.resolve(); },
        refreshQuickSbcTiles() {}, showLoader() { throw new Error("Do not block the page"); },
        closeRosterFailNotice() {}, createRosterFailNotice() {} };
    const errors = [];
    const context = vm.createContext({
        events, services, info: { base: { state: true } },
        fy: (key) => Array.isArray(key) ? `${key[0]} ${key.slice(1).join("/")}` : key,
        UTNotificationView: Notification, UINotificationDTO: class { constructor(message, type) { this.message = message; this.type = type; } },
        UINotificationType: { NEUTRAL: 0 },
        getAppMain: () => ({ _UINotificationLayer: { getView: () => layer } }),
        UTSearchCriteriaDTO: class {}, UTServerSettingsRepository: { KEY: { STORAGE_PILE_ENABLED: "storage" } },
        ItemPile: { CLUB: "club" }, PileSearchType: { CLUB: "club" },
        AbortController, setTimeout, clearTimeout,
        setInterval: () => 0, clearInterval: () => {},
        INVENTORY_TIMEOUT: 45000,
        document: { createElement: () => ({ style: {}, classList: { add() {} }, appendChild() {} }) },
        LOG: { info() {}, warn: (...a) => warnings.push(a), error: (...a) => errors.push(a), debug() {}, once() {}, path: (u) => u },
        console: { warn: (...args) => warnings.push(args), log() {}, error() {}, info() {}, debug() {} },
    });
    vm.runInContext(block("        events.createLoadingProgress =", "        const dialogOptions ="), context);
    vm.runInContext(block("        const readInventoryWithRetry =", "        events.readLockStorage ="), context);
    //切片里真实的失败通知函数依赖完整 DOM/原生控件，这里还原为计数桩，避免延迟定时器触发真实渲染
    events.createRosterFailNotice = () => { errors.push(["roster-fail-notice"]); };
    events.closeRosterFailNotice = () => {};
    vm.runInContext(block("        let playerPreload;", "        const refreshHomeTaskTile ="), context);
    return { events, services, views, notices, warnings, errors, stats, pages, storageRequests, waits, items, layer,
        info: context.info,
        async deliverStats(count, index = 0) {
            stats[index].deliver({ success: true, data: { stats: [{ type: "players", count }] } });
            await flush();
        },
        async deliverPage(index, ids, retrievedAll) {
            pages[index].deliver({ success: true, data: { items: ids.map(id => ({ id, pile: "club" })), retrievedAll } });
            await flush();
        },
    };
}

test("progress uses an independent persistent native notification without the queue or loading shield", () => {
    const f = fixture(), progress = f.events.createLoadingProgress(), view = f.views[0];
    assert.ok(view.root.classes.includes("fsu-loading-notice"));
    assert.equal(view.nativeDisplays, 0, "The native auto-dismiss timer must not start");
    assert.equal(view.state, "shown");
    progress.update(["loading.inventory.club", 30, 100]);
    assert.equal(view.content.textContent, "loading.inventory.title\nloading.inventory.club 30/100");
    assert.equal(f.notices.length, 0);
    progress.close(); progress.close();
    assert.equal(view.root.isConnected, false);
    assert.equal(view.disposed, 1);
    assert.doesNotMatch(block("        events.createLoadingProgress =", "        const dialogOptions ="),
        /clearAll|notificationTimer|notificationQueue|showLoader|click-shield/);
});

test("user-dismissed progress is not recreated or deallocated twice", () => {
    const f = fixture(), progress = f.events.createLoadingProgress(), view = f.views[0];
    view.removeFromSuperview(); view.dealloc();
    progress.update("loading.inventory.storage"); progress.close();
    assert.equal(view.disposed, 1);
    assert.equal(f.views.length, 1);
});

test("completion during native dismissal leaves cleanup to the native animation", () => {
    const f = fixture(), progress = f.events.createLoadingProgress(), view = f.views[0];
    const before = view.content.textContent;
    view.state = "dismissing";
    progress.update("loading.inventory.storage"); progress.close();
    assert.equal(view.content.textContent, before);
    assert.equal(view.disposed, 0);
    view.removeFromSuperview(); view.dealloc();
    assert.equal(view.disposed, 1);
});

test("startup updates actual club page counts and storage stage, then closes only its own notification", async () => {
    const f = fixture({ storage: true });
    const promise = f.events.reloadPlayers();
    assert.equal(f.info.base.state, false);
    await flush();
    const view = f.views[0];
    assert.ok(view.content.textContent.endsWith("loading.inventory.stats"));
    await f.deliverStats(3);
    assert.ok(view.content.textContent.endsWith("loading.inventory.club 0/3"));
    await f.deliverPage(0, [1, 2], false);
    assert.ok(view.content.textContent.endsWith("loading.inventory.club 2/3"));
    assert.equal(f.pages[1].criteria.offset, 2);
    await f.deliverPage(1, [3], true);
    assert.ok(view.content.textContent.endsWith("loading.inventory.storage"));
    f.storageRequests[0].deliver({ success: true, data: { items: [] } });
    await promise;
    assert.equal(f.info.base.state, true);
    assert.equal(view.root.isConnected, false);
    assert.equal(f.stats.length, 1);
    assert.equal(f.pages.length, 2);
    assert.equal(f.storageRequests.length, 1);
    assert.equal(f.waits.length, 1);
    assert.ok(f.notices.some(([key]) => key === "notice.ldatasuccess"));
});

test("same-session calls share one progress notification and cached inventory is not rescanned", async () => {
    const f = fixture({ cached: 2 });
    const first = f.events.reloadPlayers(), second = f.events.reloadPlayers();
    assert.equal(first, second);
    await flush();
    await f.deliverStats(2);
    await first;
    assert.equal(f.views.length, 1);
    assert.ok(f.views[0].content.textContent.endsWith("loading.inventory.club 2/2"));
    assert.equal(f.pages.length, 0);
    assert.equal(f.views[0].disposed, 1);
});

test("failed preloads close progress, record the failure and never claim completion", async () => {
    const f = fixture(), promise = f.events.reloadPlayers();
    await flush();
    f.stats[0].deliver({ success: false, status: 521, error: { code: 521 } });
    await promise;
    assert.equal(f.views[0].disposed, 1);
    assert.equal(f.info.base.state, false);
    assert.ok(f.errors.length >= 1, "the failure is logged");
    assert.ok(!f.notices.some(([key]) => key === "notice.ldatasuccess"));
});

test("session replacement closes stale progress without closing the new session's notification", async () => {
    const f = fixture(), first = f.events.reloadPlayers();
    await flush();
    f.services.Authentication.utasSession.id = "session-2";
    const second = f.events.reloadPlayers();
    await flush();
    assert.equal(f.views[0].disposed, 1);
    assert.equal(f.views[1].root.isConnected, true);
    await first;
    assert.equal(f.views[1].disposed, 0);
    await f.deliverStats(0, 1);
    await second;
    assert.equal(f.views[1].disposed, 1);
    assert.equal(f.notices.length, 0);
});

test("progress-control failure is explicitly reported but does not prevent inventory loading", async () => {
    const f = fixture();
    f.events.createLoadingProgress = () => { throw new Error("Notification layer unavailable"); };
    const promise = f.events.reloadPlayers();
    await flush();
    await f.deliverStats(0);
    await promise;
    assert.equal(f.info.base.state, true);
    assert.ok(f.notices.some(([key]) => key === "loading.inventory.unavailable"));
    assert.equal(f.warnings.length, 1);
});
