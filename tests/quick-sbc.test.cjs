const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");
function block(start, end) {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from >= 0 && to > from);
    return source.slice(from, to);
}
class Node {
    constructor(classes = []) {
        this.children = []; this.style = {}; this.parent = null;
        this.classes = new Set(classes);
        this.classList = { add: (...names) => names.forEach((name) => this.classes.add(name)) };
    }
    appendChild(node) {
        if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
        node.parent = this; this.children.push(node);
    }
    after(node) {
        if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
        node.parent = this.parent;
        this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, node);
    }
    querySelector(selector) {
        for (const child of this.children) {
            if (child.classes.has(selector.slice(1))) return child;
            const nested = child.querySelector(selector);
            if (nested) return nested;
        }
        return null;
    }
}
const KEY = { PLAYER_QUALITY: 1, PLAYER_LEVEL: 2, PLAYER_RARITY: 3, PLAYER_RARITY_GROUP: 4,
    PLAYER_MIN_OVR: 5, TEAM_RATING: 6, CHEMISTRY_POINTS: 7 };
function requirement(key, value, count = -1) {
    return { count, keys: () => [String(key)], getFirstKey: () => key,
        getFirstValue: (requestedKey) => requestedKey === key ? value : -1 };
}
function challenge(id = 501, level = 3, extra = []) {
    return { id, eligibilityRequirements: [requirement(KEY.PLAYER_QUALITY, level), ...extra],
        isBrickChallenge: () => false, isOneClickChallenge: () => false, squad: null };
}
function set(id = 10, name = "黄金升级", challenges = []) {
    return { id, name, challengesCount: 1, challenges, awards: [], completed: false, points: false,
        getChallenges() { return this.challenges; }, isComplete() { return this.completed; },
        isOneClickSBC() { return this.points; } };
}
function fixture() {
    let players = [], roots = [];
    const sets = new Map(), requests = [], buttons = [], executions = [], popups = [], errors = [], notices = [];
    const loader = { shown: 0, hidden: 0 };
    const info = { base: { fastsbc: {}, fastsbctips: false, state: true },
        task: { sbc: { stat: {} } }, set: { info_sbc: true, info_sbcf: false } };
    const makeTile = (data) => {
        const root = new Node(), content = new Node(["challenge"]);
        root.appendChild(content); roots.push(root);
        return { data, root, getRootElement: () => root, entries: 0,
            _tapDetected() { this.entries++; } };
    };
    const observable = (result) => {
        const listeners = new Map();
        const item = { unobserved: 0,
            observe(owner, callback) { listeners.set(owner, callback); if (result) callback(item, result); },
            unobserve(owner) { listeners.delete(owner); item.unobserved++; },
            deliver(value) { [...listeners.values()].forEach((callback) => callback(item, value)); } };
        return item;
    };
    const events = {
        createElementWithConfig(_, config) {
            const node = new Node(config.classList ?? []);
            Object.assign(node.style, config.style);
            return node;
        },
        createButton(_, text, callback, classes) {
            const root = new Node(classes.split(" "));
            const amount = new Node(["text"]);
            root.appendChild(amount);
            const button = { text, active: true, visible: true, __currencyAmount: amount,
                getRootElement: () => root, setText(value) { this.text = value; amount.textContent = value; },
                setInteractionState(value) { this.active = !!value; },
                show() { this.visible = true; }, hide() { this.visible = false; },
                click() { if (this.active) callback(button); } };
            buttons.push(button); return button;
        },
        getFastSbcSubText: () => "requirements",
        getItemBy: (_, criteria) => players.filter((player) =>
            (criteria.rs === undefined || criteria.rs === player.rs)
            && (criteria.rareflag === undefined || criteria.rareflag === player.rareflag)),
        ignorePlayerToCriteria: (criteria) => criteria,
        isSBCCache: (...ids) => executions.push(ids),
        popup: (_, __, callback) => popups.push(callback),
        notice: (...args) => notices.push(args),
        wait: () => Promise.resolve(),
        createLoadingProgress: () => ({ update() {}, close() {} }),
        showLoader: () => loader.shown++,
        hideLoader: () => loader.hidden++,
    };
    const get = (value, key) => key.split(".").reduce((result, part) => result?.[part], value);
    const lodash = {
        map: (value, callback) => Object.values(value).map(typeof callback === "string" ? (item) => item[callback] : callback),
        each: (value, callback) => Object.values(value).forEach(callback),
        size: (value) => value ? Object.keys(value).length : 0,
        isEmpty: (value) => !value || !Object.keys(value).length,
        cloneDeep: structuredClone, min: (value) => Math.min(...value), max: (value) => Math.max(...value),
        filter: (value, callback) => value.filter(callback),
        every: (value, callback) => Object.values(value).every(callback),
        isEqual: (left, right) => JSON.stringify(left) === JSON.stringify(right),
        sortBy: (value) => [...value].sort(), keys: Object.keys, uniq: (value) => [...new Set(value)],
        intersection: (left, right) => left.filter((item) => right.includes(item)),
        get, has: (value, key) => get(value, key) !== undefined,
        set: (value, key, data) => { value[key] = data; },
        includes: (value, item) => !!value?.includes(item),
        orderBy: (value) => value,
        forEach: (value, callback) => Object.values(value).forEach(callback),
        remove: (value, predicate) => {
            for (let index = value.length - 1; index >= 0; index--) {
                if (predicate(value[index])) value.splice(index, 1);
            }
        },
        join: (value, separator) => value.join(separator),
    };
    function Hub() {}
    function Requirements() {
        const parent = new Node(), confirm = new Node();
        parent.appendChild(confirm);
        this._btnConfirm = { getRootElement: () => confirm };
    }
    Requirements.prototype.render = function () {};
    const services = {
        SBC: { repository: { getSetById: (id) => sets.get(id) },
            requestChallengesForSet(data) {
                const request = observable();
                request.set = data;
                request.completed = false;
                const deliver = request.deliver;
                request.deliver = (value) => { request.completed = true; deliver(value); };
                requests.push(request); return request;
            },
            submitChallenge() { throw new Error("Rendering must never submit an SBC"); },
            loadChallenge() { throw new Error("Rendering must not start or modify a challenge"); },
        },
        Authentication: { utasSession: { id: "test-session" } },
        Localization: { localize: (key) => key },
        Notification: { queue: (message) => notices.push(["native", message]) },
        Configuration: { checkFeatureEnabled: () => false },
        Club: { clubDao: { clubRepo: { items: { values: () => players } } },
            getStats: () => observable({ success: true, data: { stats: [{ type: "players", count: players.length }] } }) },
    };
    const context = vm.createContext({
        info, events, services, SBCEligibilityKey: KEY, _: lodash,
        repositories: { Item: { getUnassignedItems: () => [] } },
        document: { querySelectorAll: (selector) => roots.filter((root) => root.classes.has(selector.slice(1))) },
        UTCurrencyButtonControl: function () {}, UTSBCHubView: Hub,
        UTSBCRequirementsView: Requirements,
        call: { task: { sbcT: function (data) { roots = []; this.sbcSetTiles = data.map(makeTile); } } },
        fy: (key) => Array.isArray(key) ? `${key[0]} (${key.slice(1).join(",")})` : key,
        console: { log() {}, error: (...args) => errors.push(args), warn: (...args) => errors.push(args) },
        AbortController, setTimeout, clearTimeout, ItemPile: { CLUB: "club" },
        UTServerSettingsRepository: { KEY: { STORAGE_PILE_ENABLED: "storage" } },
        NetworkErrorManager: { checkCriticalStatus: () => false },
        UtasErrorCode: { SERVICE_IS_DISABLED: 503 }, UINotificationType: { NEGATIVE: -1 },
    });
    vm.runInContext(block("        const readSbcInventoryResponse =", "        events.readSbcClub ="), context);
    vm.runInContext(block("        events.oneFillCreationGF =", "        //SBC任务是否有缓存检测"), context);
    vm.runInContext(block("        events.isEligibleForOneFill =", "        //指定ID填充SBC"), context);
    vm.runInContext(block("        events.fastSBCQuantity =", "        //未分配界面"), context);
    vm.runInContext(block("        events.setQuickSbcButtonDetails =", "        //SBC填充任务列表"), context);
    vm.runInContext(block("        UTSBCHubView.prototype.populateTiles =", "        events.sbcFilter ="), context);
    vm.runInContext(block("        events.sbcInfoFill =", "        events.getOddo ="), context);
    vm.runInContext(block("        let playerPreload;", "        const refreshHomeTaskTile ="), context);
    vm.runInContext(block("        events.fastSBC = async", "        //根据类型获取当前的view和controller"), context);
    vm.runInContext(block("        const UTSBCRequirementsView_render =", "        //26.04 通知特殊球员信息"), context);
    const hub = new Hub();
    const view = { active: true, setInteractionState(value) { this.active = !!value; } };
    hub.getView = () => view;
    events.getCurrent = () => hub;
    return { info, events, services, sets, requests, buttons, executions, popups, errors, notices, hub, view, loader,
        requirements: () => new Requirements(),
        tile(data) { sets.set(data.id, data); return makeTile(data); },
        render(data) { data.forEach((entry) => sets.set(entry.id, entry)); hub.populateTiles(data); return hub.sbcSetTiles; },
        cachePlan(challengeId = 501, setId = 10, plan = [{ c: 11, t: { rs: 2 } }]) {
            info.base.fastsbc[`${challengeId}#${setId}`] = plan;
        },
        cacheFromDetails(data, bricks = []) {
            context.detail = { _challenge: data, _squad: { getAllBrickIndices: () => bricks } };
            vm.runInContext(`(function () {
                ${block("                let oneFillCriteria = events.oneFillCreationGF(",
                    "                        const fastSbcStats =")}
                    }
                }
            }).call(detail);`, context);
        },
        setPlayers(count, rs = 2) { players = Array.from({ length: count }, () => ({
            rs, rareflag: 0, pile: "club", isPlayer: () => true,
        })); },
        async deliver(request, data = [challenge()], success = true, status = success ? 200 : 500) {
            if (success) sets.get(request.set.id).challenges = data;
            request.deliver({ success, status, error: success ? undefined : { code: status }, data: { challenges: data } });
            await new Promise(setImmediate);
        },
    };
}

test("cached shortcuts render without third-party prices or prior completion", () => {
    for (const displayPrices of [false, true]) {
        const f = fixture(); f.info.set.info_sbc = displayPrices; f.setPlayers(11);
        f.cachePlan();
        const [tile] = f.render([set(10, "黄金升级", [challenge()])]);
        assert.equal(tile._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
        assert.equal(tile._fsufastsbcbtn.active, true);
        assert.equal(f.requests.length, 0);
        assert.equal(f.executions.length, 0);
        assert.equal(f.info.base.fastsbc["501#10"][0].c, 11);
    }
    const f = fixture(); f.setPlayers(11, 1);
    f.cachePlan(601, 20, [{ c: 11, t: { rs: 1 } }]);
    const tile = f.tile(set(20, "Silver Upgrade", [challenge(601, 2)]));
    f.events.updateQuickSbcTile(tile);
    assert.equal(tile._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
});

test("actual native currency buttons have no currencyLabel but still render text and separate details", () => {
    const f = fixture(); f.setPlayers(11);
    f.cachePlan();
    const [tile] = f.render([set(10, "黄金升级", [challenge()])]);
    const button = tile._fsufastsbcbtn, root = button.getRootElement();
    assert.equal(button.__currencyLabel, undefined);
    assert.equal(button.__currencyAmount.textContent, "fastsbc.sbcbtntext (1)");
    assert.equal(root.querySelector(".fsu-quick-sbc-details").innerHTML, "requirements");
    assert.ok(root.querySelector(".fsu-quick-sbc-details").classes.has("subtext"));
    assert.ok(root.classes.has("fsu-quick-sbc-button"));
    assert.deepEqual(root.style, { width: "100%" }, "Keep presentation in scoped CSS rather than inline overrides");
    assert.equal(f.errors.length, 0);
    f.events.updateQuickSbcTile(tile);
    assert.equal(root.children.length, 2);
    f.events.setQuickSbcButtonDetails(button, "");
    assert.equal(root.querySelector(".fsu-quick-sbc-details").style.display, "none");
    assert.equal(button.__currencyAmount.textContent, "fastsbc.sbcbtntext (1)");
});

test("quick buttons have scoped presentation, centered spacing and explicit interaction states", () => {
    const css = block("        GM_addStyle(`\n            button.currency.call-to-action.fsu-challengefastbtn.fsu-quick-sbc-button",
        "        GM_addStyle(`\n            .fsu-setbox");
    assert.match(css, /align-items: center; justify-content: center/);
    assert.match(css, /min-height: 2\.75rem/);
    assert.match(css, /border-radius: \.5rem/);
    assert.match(css, /background: linear-gradient\(135deg, #123f4a, #1c5961\)/);
    assert.match(css, /border: 1px solid #65d8ce/);
    assert.match(css, /color: #e7fffb/);
    assert.match(css, /overflow-wrap: anywhere/);
    assert.match(css, /\.challenge:has\(> button\.fsu-quick-sbc-button\)/);
    assert.match(css, /margin: \.75rem auto/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /:not\(\.disabled\):not\(:disabled\)/);
    assert.match(css, /:is\(\.disabled, :disabled\)/);
    assert.match(css, /prefers-reduced-motion: reduce/);
    assert.doesNotMatch(css, /services\.|setTimeout|requestChallenges/);
});

test("uncached lists never prefetch requirements or generate upgrade plans, including after redraw", async () => {
    const f = fixture();
    const names = ["黄金升级", "白银升级", "青铜升级", "每日黄金升级", "每日白银升级", "每日青铜升级",
        "Gold Upgrade", "Daily Silver Upgrade", "任意名称的SBC"];
    const data = names.map((name, index) => set(index + 1, name, index % 2 ? [challenge(500 + index)] : []));
    for (let index = 0; index < 3; index++) {
        const tiles = f.render(data);
        f.events.refreshQuickSbcTiles();
        await new Promise(setImmediate);
        assert.ok(tiles.every((tile) => tile._fsufastsbcbtn === undefined));
        assert.equal(f.requests.length, 0);
        assert.deepEqual(f.info.base.fastsbc, {});
        assert.equal(f.notices.filter(([key]) => key === "fastsbc.loadfailed").length, 0);
        assert.equal(f.errors.length, 0);
    }
    assert.equal(f.executions.length, 0);
    assert.equal(f.events.isBasicUpgradeSet, undefined);
    assert.equal(f.events.loadBasicQuickSbcPlan, undefined);
});

test("normal detail initialization caches plans and refreshes shortcuts without names or completion", () => {
    for (const name of ["Gold Upgrade", "每日黄金升级", "任意名称的SBC"]) {
        const f = fixture(), data = challenge(501);
        data.setId = 10;
        const [tile] = f.render([set(10, name, [data])]);
        assert.equal(tile._fsufastsbcbtn, undefined);
        f.setPlayers(11);
        f.cacheFromDetails(data);
        assert.equal(f.info.base.fastsbc["501#10"][0].c, 11);
        assert.equal(tile._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
        assert.equal(tile.data.completed, false);
        assert.equal(tile.data.timesCompleted, undefined);
        assert.equal(f.requests.length, 0);
        assert.equal(f.executions.length, 0);
    }
    const f = fixture(), daily = challenge(407);
    daily.setId = 294;
    daily.eligibilityRequirements = [requirement(KEY.PLAYER_LEVEL, 2, 5), requirement(KEY.PLAYER_LEVEL, 1, 5)];
    const [tile] = f.render([set(294, "任意名称的每日挑战", [daily])]);
    f.cacheFromDetails(daily, [0]);
    assert.deepEqual(JSON.parse(JSON.stringify(f.info.base.fastsbc["407#294"])).map(group => ({ c: group.c, rs: group.t.rs })),
        [{ c: 5, rs: 1 }, { c: 5, rs: 0 }]);
    assert.ok(tile._fsufastsbcbtn.visible);
    assert.equal(f.requests.length, 0);
});

test("a failing earlier tile reports an error without suppressing all later basic upgrades", () => {
    const f = fixture(); f.setPlayers(11);
    for (const [challengeId, setId] of [[501, 10], [601, 20], [701, 30]]) f.cachePlan(challengeId, setId);
    const bad = set(1, "每日黄金升级");
    bad.getChallenges = () => { throw new Error("broken tile"); };
    const tiles = f.render([bad, set(10, "青铜升级", [challenge(501, 1)]),
        set(20, "黄金升级", [challenge(601, 3)]), set(30, "白银升级", [challenge(701, 2)])]);
    assert.equal(f.errors.length, 1);
    assert.equal(f.notices[0][0], "fastsbc.loadfailed");
    assert.ok(tiles.slice(1).every((tile) => tile._fsufastsbcbtn.visible));
    assert.equal(tiles[2]._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
});

test("snapshot ordering with earlier ordinary SBCs still reaches all three basic upgrades", () => {
    const f = fixture(); f.setPlayers(11);
    const names = ["混合活动球员挑选 3 选 1", "赛季活动混合升级", "总评最高 91 基础超级巨星升级",
        "83+ TOTW 1-13 升级", "80+ 黄金球员 3 选 1", "85+ 升级", "10 名 82+ 球员升级",
        "年度回顾球员挑选 4 选 1", "每日黄金升级", "青铜升级", "黄金升级", "白银升级",
        "每日白银升级", "每日青铜升级"];
    const data = names.map((name, index) => set(index + 1, name));
    for (const index of [0, 1, 2, 3, 5, 7]) data[index].points = true;
    for (const index of [12, 13]) data[index].completed = true;
    for (const index of [4, 6, 8]) {
        f.info.base.fastsbc[`${500 + index}#${index + 1}`] = [{ c: 11, t: { rs: 2 } }];
    }
    data[9].challenges = [challenge(601, 1)];
    data[10].challenges = [challenge(701, 3)];
    data[11].challenges = [challenge(801, 2)];
    for (const [challengeId, setId] of [[601, 10], [701, 11], [801, 12]]) f.cachePlan(challengeId, setId);
    const tiles = f.render(data);
    for (const index of [4, 6, 8, 9, 10, 11]) {
        assert.ok(tiles[index].root.querySelector(".challenge").querySelector(".fsu-challengefastbtn"), names[index]);
        assert.equal(tiles[index]._fsufastsbcbtn.__currencyLabel, undefined);
    }
    assert.equal(tiles[10]._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
    assert.equal(tiles[12]._fsufastsbcbtn, undefined);
    assert.equal(tiles[13]._fsufastsbcbtn, undefined);
    assert.equal(f.errors.length, 0);
    assert.equal(f.executions.length, 0);
});

test("requirements shortcut uses native text API and re-enables when inventory becomes sufficient", () => {
    const f = fixture(), view = f.requirements();
    f.info.base.fastsbc["501#10"] = [{ c: 11, t: { rs: 2 } }];
    const entity = { id: 501, setId: 10, isCompleted: () => false };
    f.setPlayers(10);
    view.render(entity);
    const button = view._fsu.fastSbcBtn;
    assert.equal(button.active, false);
    f.setPlayers(11);
    view.render(entity);
    assert.equal(button.active, true);
    assert.equal(button.__currencyAmount.textContent, "fastsbc.sbcbtntext (1)");
    assert.equal(button.getRootElement().querySelector(".fsu-quick-sbc-details").innerHTML, "requirements");
    assert.equal(f.buttons.length, 1);
    assert.equal(button.__currencyLabel, undefined);
});

test("late cached plans update only current connected tiles without requesting requirements", async () => {
    const f = fixture(); f.setPlayers(11);
    const data = set(), first = f.tile(data);
    f.events.updateQuickSbcTile(first);
    f.events.updateQuickSbcTile(first);
    assert.equal(first._fsufastsbcbtn, undefined);
    const [current] = f.render([data]);
    f.cachePlan();
    f.events.refreshQuickSbcTiles();
    await new Promise(setImmediate);
    assert.equal(current._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
    assert.equal(first._fsufastsbcbtn, undefined, "Detached old tiles are not mutated");
    assert.equal(f.requests.length, 0);
    assert.equal(f.executions.length, 0);
    f.events.updateQuickSbcTile(current);
    assert.equal(current.root.querySelector(".challenge").children.length, 1);
});

test("replaced native challenge IDs hide stale shortcuts without fetching new requirements", async () => {
    const f = fixture(); f.setPlayers(11);
    f.cachePlan();
    const tile = f.tile(set(10, "Gold Upgrade", [challenge(501)]));
    f.events.updateQuickSbcTile(tile);
    const [replacement] = f.render([set(10, "Gold Upgrade", [challenge(777)])]);
    await new Promise(setImmediate);
    assert.equal(replacement._fsufastsbcbtn, undefined);
    assert.equal(f.requests.length, 0);
    f.cachePlan(777);
    f.events.refreshQuickSbcTiles();
    f.info.base.fastsbctips = true;
    replacement._fsufastsbcbtn.click();
    assert.deepEqual(f.executions, [[10, 777]]);
});

test("one complete squad is enabled, partial squads are not rounded up, zero inventory still shows a button", () => {
    const f = fixture(), tile = f.tile(set(10, "Gold Upgrade", [challenge()]));
    f.cachePlan();
    for (const [players, count] of [[0, 0], [10, 0], [11, 1], [21, 1], [22, 2]]) {
        f.setPlayers(players);
        f.events.updateQuickSbcTile(tile);
        assert.equal(tile._fsufastsbcbtn.text, `fastsbc.sbcbtntext (${count})`);
        assert.equal(tile._fsufastsbcbtn.active, count > 0);
    }
    assert.equal(f.buttons.length, 1);
    f.setPlayers(10);
    const plan = f.info.base.fastsbc["501#10"];
    assert.equal(f.events.fastSBCQuantity(true, [], plan), 0);
    assert.equal(f.events.fastSBCQuantity(false, [], plan), 1, "Keep the legacy duplicate-clearance estimate");
});

test("background inventory completion refreshes an initially disabled shortcut", async () => {
    const f = fixture(), tile = f.tile(set(10, "Gold Upgrade", [challenge()]));
    f.cachePlan();
    f.events.updateQuickSbcTile(tile);
    assert.equal(tile._fsufastsbcbtn.active, false);
    f.setPlayers(11);
    await f.events.reloadPlayers();
    assert.equal(f.info.base.state, true);
    assert.equal(tile._fsufastsbcbtn.active, true);
    assert.equal(tile._fsufastsbcbtn.text, "fastsbc.sbcbtntext (1)");
});

test("late remote configuration refreshes custom tiles without overwriting a locally derived upgrade plan", () => {
    const f = fixture(); f.setPlayers(11);
    const custom = f.tile(set(20, "Custom SBC"));
    f.events.updateQuickSbcTile(custom);
    assert.equal(custom._fsufastsbcbtn, undefined);
    const local = [{ c: 11, t: { rs: 2 } }];
    f.info.base.fastsbc["501#10"] = local;
    f.events.applyQuickSbcConfig({
        "601#20": { t: Date.now() / 1000 + 60, g: [{ c: 11, t: { rs: 2 } }] },
        "501#10": { t: Date.now() / 1000 + 60, g: [{ c: 1, t: { rs: 0 } }] },
        "701#30": { t: 1, g: [{ c: 11, t: { rs: 2 } }] },
    });
    assert.equal(custom._fsufastsbcbtn.active, true);
    assert.equal(f.info.base.fastsbc["501#10"], local);
    assert.equal(f.info.base.fastsbc["701#30"], undefined);
    assert.throws(() => f.events.applyQuickSbcConfig([]), /configuration object/);
});

test("native challenge IDs select a matching cached plan rather than stale season configuration", () => {
    const f = fixture(); f.setPlayers(11);
    f.info.base.fastsbc["999#10"] = [{ c: 11, t: { rs: 0 } }];
    f.cachePlan();
    const tile = f.tile(set(10, "Gold Upgrade", [challenge(501)]));
    f.events.updateQuickSbcTile(tile);
    f.info.base.fastsbctips = true;
    tile._fsufastsbcbtn.click();
    assert.deepEqual(f.executions, [[10, 501]]);
});

test("shortcut keeps the risk confirmation and never executes on rendering or cancellation", () => {
    const f = fixture(); f.setPlayers(11);
    f.cachePlan();
    const tile = f.tile(set(10, "Gold Upgrade", [challenge()]));
    f.events.updateQuickSbcTile(tile);
    tile._fsufastsbcbtn.click();
    assert.equal(f.executions.length, 0);
    f.popups[0](1);
    assert.equal(f.executions.length, 0);
    tile._fsufastsbcbtn.click();
    f.popups[1](2);
    assert.deepEqual(f.executions, [[10, 501]]);
});

test("uncached unsupported SBCs have no shortcut; cached multi-challenge entry and completion exclusions remain", () => {
    const f = fixture();
    const data = set(10, "Gold Upgrade", [challenge(501, 3, [requirement(KEY.TEAM_RATING, 80)])]);
    const tile = f.tile(data);
    f.events.updateQuickSbcTile(tile);
    assert.equal(f.info.base.fastsbc["501#10"], undefined);
    assert.equal(tile._fsufastsbcbtn, undefined);
    f.cachePlan();
    f.events.updateQuickSbcTile(tile);
    data.completed = true; f.events.updateQuickSbcTile(tile);
    assert.equal(tile._fsufastsbcbtn.visible, false);
    const multi = set(20, "Custom SBC"); multi.challengesCount = 2;
    f.info.base.fastsbc["601#20"] = [{ c: 11, t: { rs: 2 } }];
    const other = f.tile(multi); f.events.updateQuickSbcTile(other); other._fsufastsbcbtn.click();
    assert.equal(other.entries, 1);
    const points = set(30, "Gold Upgrade"); points.points = true;
    const third = f.tile(points); f.events.updateQuickSbcTile(third);
    assert.equal(third._fsufastsbcbtn, undefined);
    assert.equal(f.requests.length, 0);
});

test("an expired shortcut cannot load an undefined challenge or leave the loading overlay stuck", async () => {
    const f = fixture(); f.setPlayers(11);
    const tile = f.tile(set(10, "Gold Upgrade", [challenge(501)]));
    f.events.updateQuickSbcTile(tile);
    f.info.base.fastsbc["999#10"] = [{ c: 11, t: { rs: 2 } }];
    await f.events.fastSBC(10, 999);
    await f.deliver(f.requests[0], [challenge(501)]);
    assert.equal(f.info.base.fastsbc["999#10"], undefined);
    assert.equal(f.view.active, true);
    assert.equal(f.loader.hidden, 1);
    assert.equal(f.notices[0][0], "fastsbc.loadfailed");
    assert.equal(f.errors.length, 1);
});

test("failed challenge requests use the real view and native notification rather than undefined variables", async () => {
    const f = fixture();
    f.sets.set(10, set(10, "Gold Upgrade", [challenge(501)]));
    await f.events.fastSBC(10, 501);
    await f.deliver(f.requests[0], [], false);
    assert.equal(f.view.active, true);
    assert.equal(f.loader.hidden, 1);
    assert.equal(f.notices[0][0], "native");
    assert.equal(f.notices[0][1][0], "notification.sbcChallenges.failedToLoad");
});

test("a removed SBC set reports a retryable error without issuing requests or showing a loader", async () => {
    const f = fixture();
    await f.events.fastSBC(404, 501);
    assert.equal(f.requests.length, 0);
    assert.equal(f.loader.shown, 0);
    assert.equal(f.notices[0][0], "fastsbc.loadfailed");
    assert.equal(f.errors.length, 1);
});
