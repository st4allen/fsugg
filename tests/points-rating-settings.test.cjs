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

class Element {
    constructor(tag) {
        this.tagName = tag; this.children = []; this.style = {}; this.dataset = {};
        this.className = ""; this.attributes = {}; this.listeners = {}; this.textContent = "";
        this.classList = { add: (...names) => { this.className = [...new Set([...this.className.split(" ").filter(Boolean), ...names])].join(" "); } };
    }
    set value(value) { this._value = String(value); }
    get value() { return this._value; }
    append(...children) {
        for (const child of children) {
            child.remove();
            child.parentElement = this;
            this.children.push(child);
        }
    }
    appendChild(child) { this.append(child); return child; }
    remove() {
        if (this.parentElement) {
            const children = this.parentElement.children;
            children.splice(children.indexOf(this), 1);
            this.parentElement = undefined;
        }
    }
    after(child) {
        const parent = this.parentElement;
        child.remove();
        child.parentElement = parent;
        parent.children.splice(parent.children.indexOf(this) + 1, 0, child);
    }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    querySelectorAll(selector) {
        const result = [];
        for (const child of this.children) {
            if (selector.startsWith(".") ? child.className.split(" ").includes(selector.slice(1)) : child.tagName === selector) result.push(child);
            result.push(...child.querySelectorAll(selector));
        }
        return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0]; }
}

function settingsFixture(savedSet = {}, savedBuild = {}) {
    const body = new Element("body"), writes = [], notices = [], buttons = [];
    const fields = block("            setfield: {", "            set: {},");
    const defaults = block("            build: {", "            league: {");
    const document = {
        createElement: (tag) => new Element(tag),
        querySelectorAll: (selector) => body.querySelectorAll(selector),
    };
    const info = {
        set: { goldenrange: 83, pointsratinglimit: 86, shield_league: [13], shield_flag: [] },
        setfield: vm.runInNewContext(`(${fields.slice(fields.indexOf("{"), fields.lastIndexOf("}") + 1)})`),
        build: vm.runInNewContext(`(${defaults.slice(defaults.indexOf("{"), defaults.lastIndexOf("}") + 1)})`),
        WIP_FEATURES: ["sbc_daily"], IS_BETA: true,
    };
    const events = {
        notice: (...args) => notices.push(args),
        createToggle(label, callback) {
            const root = new Element("div");
            const control = { __root: root, label,
                setLabel(value) { this.label = value; },
                toggle(value) { this.state = value; },
                getToggleState() { return this.state; },
                change(value) { this.state = value; callback(this); },
            };
            root.control = control;
            return control;
        },
        createButton(_, label, callback, classes) {
            const root = new Element("button");
            root.className = `btn-standard ${classes ?? ""}`;
            const button = { label, click: callback, getRootElement: () => root, setDisplay() {} };
            buttons.push(button);
            return button;
        },
    };
    const context = {
        events, info, set: {}, build: {}, document,
        fy: (key) => Array.isArray(key) ? key.join(":") : key,
        UTStandardButtonControl: function () {},
        GM_getValue: (key) => JSON.stringify(key === "set" ? savedSet : savedBuild),
        GM_setValue: (...args) => writes.push(args),
        _: { merge: Object.assign, pick: (object, keys) => Object.fromEntries(keys.filter((key) => key in object).map((key) => [key, object[key]])) },
        isPhone: () => false, console: { log() {}, warn() {} },
    };
    vm.runInNewContext(block("        events.refreshSbcRatingControls =", "        events.ignorePlayerPopup ="), context);
    vm.runInNewContext(block("        set.init =", "        //拍卖查询价格"), context);
    vm.runInNewContext(block("        build.init =", "        unsafeWindow.call ="), context);
    return { ...context, body, writes, notices, buttons };
}

test("fresh settings exclude evolutions and only Premier League / CSL, and hide extra card information", () => {
    const f = settingsFixture();
    f.set.init();
    f.build.init();
    assert.equal(f.info.build.academy, true);
    assert.equal(f.info.build.league, true);
    assert.deepEqual(Array.from(f.info.set.shield_league), [13, 2012]);
    assert.equal(f.info.set.card_other, false);
    for (const key of f.info.setfield.card) {
        assert.equal(f.info.set[`card_${key}`], key !== "other");
    }
    assert.ok(!f.info.setfield.card.includes("meta"));
    assert.ok(!f.info.setfield.card.includes("low"));
    const main = f.events.createSbcExclusionSettings(true);
    assert.equal(main.children.find((child) => child.control?.label === "builder.academy").control.state, true);
    assert.match(source, /"set\.card\.other": \[\s*"惯用脚／花式／逆足／加速／进化提示"/);
    assert.doesNotMatch(source, /"price\.low"|"duplicate\.lowprice"/);
});

test("saved exclusion and card preferences survive while obsolete rating settings are discarded", () => {
    for (const enabled of [true, false]) {
        const f = settingsFixture({
            shield_league: enabled ? [53] : [], card_other: enabled, card_pos: false,
            card_meta: true, card_low: true,
        }, { academy: enabled, league: enabled });
        f.set.init();
        f.build.init();
        assert.equal(f.info.build.academy, enabled);
        assert.equal(f.info.build.league, enabled);
        assert.deepEqual(Array.from(f.info.set.shield_league), enabled ? [53] : []);
        assert.equal(f.info.set.card_other, enabled);
        assert.equal(f.info.set.card_pos, false);
        assert.ok(!Object.hasOwn(f.info.set, "card_meta"));
        assert.ok(!Object.hasOwn(f.info.set, "card_low"));
        f.set.save("card_other", !enabled);
        const saved = JSON.parse(f.writes.at(-1)[1]);
        assert.ok(!Object.hasOwn(saved, "card_meta"));
        assert.ok(!Object.hasOwn(saved, "card_low"));
    }
});

test("settings share exclusion toggles with the popup, use the standard grid and group actions/limits into two rows", () => {
    const f = settingsFixture();
    const main = f.events.createSbcExclusionSettings(true);
    const popup = f.events.createSbcExclusionSettings();
    f.body.append(main, popup);
    assert.equal(main.children.filter((child) => child.control).length, 9);
    assert.equal(popup.children.filter((child) => child.control).length, 8);
    assert.deepEqual(main.querySelectorAll(".fsu-sbc-rating-control").map((child) => child.dataset.ratingSetting),
        ["goldenrange", "pointsratinglimit"]);
    assert.equal(popup.children[0].dataset.ratingSetting, "goldenrange", "The ordinary popup places its gold stepper above the toggles");
    assert.equal(popup.querySelectorAll(".fsu-sbc-rating-control").length, 1);
    assert.equal(main.style.gridTemplateColumns, undefined, "Use existing desktop 3-column / phone 1-column CSS");
    const actions = main.querySelector(".fsu-sbc-exclusion-actions");
    const ratings = main.querySelector(".fsu-sbc-exclusion-ratings");
    assert.equal(actions.children.length, 2);
    assert.equal(ratings.children.length, 2);
    assert.equal(actions.style.gridColumn, "1 / -1");
    assert.equal(actions.style.display, "grid");
    assert.equal(actions.style.gridTemplateColumns, "repeat(2, minmax(0, 1fr))");
    assert.ok(actions.children.every((button) => button.className.includes("call-to-action") && button.style.width === "100%"));
    assert.equal(main.children[0].style.paddingRight, ".75rem");
    assert.equal(ratings.style.gridColumn, "1 / -1");
    assert.equal(main.children.length, 11, "Nine toggles followed by exactly two full-width rows");
    assert.equal(main.children.at(-2), ratings, "Rating limits precede the list buttons");
    assert.equal(main.children.at(-1), actions, "List buttons occupy the row below the rating limits");
    main.children[0].control.change(false);
    assert.equal(f.info.build.ignorepos, false);
    assert.equal(popup.children.find((child) => child.control?.label === "builder.ignorepos").control.state, false);
    assert.equal(JSON.parse(f.writes[0][1]).ignorepos, false);
    assert.equal(f.buttons.length, 2);
    const routes = [];
    f.events.ignorePlayerTypePopup = (...args) => routes.push(args);
    f.buttons[0].click();
    f.buttons[1].click();
    assert.deepEqual(routes.map(([type]) => type), [1, 2]);
    assert.ok(routes.every(([, , onClose]) => onClose === f.events.refreshSbcExclusionSettings));
    assert.match(block("        fsuSV.prototype._generate =", "        set.addToggle ="), /events.createSbcExclusionSettings\(true\)/);
    assert.match(block("        events.ignorePlayerPopup =", "        events.popup ="), /events.createSbcExclusionSettings\(false, mode\)/);
    assert.ok(!block("        events.ignorePlayerPopup =", "        events.popup =").includes("44405"));
});

test("points popup shows only applicable exclusions and a globally synchronized rating cap above the toggles", () => {
    const f = settingsFixture();
    const main = f.events.createSbcExclusionSettings(true);
    const points = f.events.createSbcExclusionSettings(false, "points");
    f.body.append(main, points);
    assert.equal(points.children[0].dataset.ratingSetting, "pointsratinglimit");
    assert.deepEqual(points.children.filter((child) => child.control).map((child) => child.control.label.replace(/\(\d+\)$/, "")),
        ["builder.untradeable", "builder.excludesquad", "builder.league", "builder.flag", "builder.academy", "builder.pointsfirststorage"]);
    const untradeable = points.children.find((child) => child.control?.label === "builder.untradeable").control;
    untradeable.change(false);
    assert.equal(f.info.build.untradeable, false);
    assert.equal(main.children[1].control.state, false);
    assert.equal(JSON.parse(f.writes[0][1]).untradeable, false);
    points.querySelectorAll("button")[1].listeners.click();
    assert.equal(f.info.set.pointsratinglimit, 87);
    assert.equal(main.querySelectorAll(".fsu-sbc-rating-control")[1].querySelector("input").value, "87");
    assert.equal(f.info.set.goldenrange, 83);
    const squad = points.children.find((child) => child.control?.label === "builder.excludesquad").control;
    squad.change(false);
    assert.equal(f.info.build.excludesquad, false);
    assert.equal(main.children.find((child) => child.control?.label === "builder.excludesquad").control.state, false);
    assert.equal(JSON.parse(f.writes.at(-1)[1]).excludesquad, false);
});

test("shared popups omit the old gold input action and return from list editors to the correct mode", () => {
    const f = settingsFixture();
    const dialogs = [], routes = [];
    f.events.getIgnoreText = () => "summary";
    f.events.createIgnorePlayerDialog = (title, message, options, exit) => {
        const root = new Element("div");
        const dialog = { title, options, exit, getView: () => ({ __msg: root }) };
        dialogs.push(dialog); f.body.append(root);
        return dialog;
    };
    f.events.ignorePlayerTypePopup = (type, text, onClose) => { routes.push(type); onClose(); };
    vm.runInNewContext(block("        events.ignorePlayerPopup =", "        events.popup ="),
        { ...f, gPopupClickShield: { setActivePopup() {} } });
    f.events.ignorePlayerPopup();
    assert.equal(dialogs[0].title, "playerignore.popupt");
    assert.deepEqual(Array.from(dialogs[0].options, ({ labelEnum }) => labelEnum), [44404, 44407, 44403]);
    f.events.ignorePlayerPopup(undefined, "points");
    assert.equal(dialogs[1].title, "sbc.points.settings");
    for (const option of [44404, 44407]) {
        dialogs.at(-1).exit(option);
        assert.equal(dialogs.at(-1).title, "sbc.points.settings");
        assert.equal(dialogs.at(-1).getView().__msg.children[0].children[0].dataset.ratingSetting, "pointsratinglimit");
    }
    assert.deepEqual(routes, [1, 2]);
});

test("settings put the exclusion section immediately after SBC operations rather than after all categories", () => {
    const f = settingsFixture();
    f.info.setfield = { card: ["pos"], sbc: ["top"], info: ["obj"] };
    f.set.addToggle = (_, key) => ({ getRootElement: () => new Element("div") });
    const i = new Element("div");
    const generate = block("        fsuSV.prototype._generate =", "        set.addToggle =");
    const from = generate.indexOf('                const exclusions =');
    const to = generate.indexOf("                this.__content.appendChild(i);", from);
    assert.ok(from > 0 && to > from);
    vm.runInNewContext(generate.slice(from, to), { ...f, i });
    assert.deepEqual(i.children.map((section) => section.querySelector("h4").textContent),
        ["set.card.title", "set.sbc.title", "playerignore.popupt", "set.info.title"]);
});

test("plus/minus controls persist globally and synchronize numeric inputs and accessible labels", () => {
    const f = settingsFixture();
    const numeric = f.events.createSbcRatingControl("pointsratinglimit");
    const stepper = f.events.createSbcRatingControl("pointsratinglimit");
    f.body.append(numeric, stepper);
    const input = stepper.querySelector("input");
    const [decrease, increase] = stepper.querySelectorAll("button");
    assert.deepEqual([input.type, input.min, input.max, input.step], ["number", "46", "99", "1"]);
    assert.deepEqual([decrease.type, increase.type], ["button", "button"], "Rating buttons must never submit a form");
    increase.listeners.click();
    assert.equal(f.info.set.pointsratinglimit, 87);
    assert.equal(JSON.parse(f.writes[0][1]).pointsratinglimit, 87);
    assert.equal(numeric.querySelector("input").value, "87");
    assert.match(input.attributes["aria-label"], /87$/);
    decrease.listeners.click();
    assert.equal(f.info.set.pointsratinglimit, 86);
    assert.equal(f.notices.length, 0, "Repeated stepping must not spam success toasts");
    numeric.querySelector("input").value = 90;
    numeric.querySelector("input").listeners.change();
    assert.equal(input.value, "90");
    assert.equal(f.notices.length, 1);
});

test("rating steppers enforce bounds, handle keyboard arrows and reject invalid intermediate text", () => {
    const f = settingsFixture();
    const root = f.events.createSbcRatingControl("pointsratinglimit");
    f.body.append(root);
    const input = root.querySelector("input");
    const [decrease, increase] = root.querySelectorAll("button");
    f.events.saveSbcRatingLimit("pointsratinglimit", 46);
    assert.equal(decrease.disabled, true);
    assert.equal(increase.disabled, false);
    const before = f.writes.length;
    decrease.listeners.click();
    assert.equal(f.writes.length, before);
    f.events.saveSbcRatingLimit("pointsratinglimit", 99);
    assert.equal(increase.disabled, true);
    let prevented = false;
    input.listeners.keydown({ key: "ArrowDown", preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(f.info.set.pointsratinglimit, 98);
    input.value = "bad";
    increase.listeners.click();
    assert.equal(f.info.set.pointsratinglimit, 98);
    assert.equal(input.value, "98");
    assert.equal(f.notices.at(-1)[0], "notice.seterror");
});

test("rating controls reject invalid input, restore displayed state and keep golden limit independent", () => {
    const f = settingsFixture();
    const numeric = f.events.createSbcRatingControl("pointsratinglimit");
    f.body.append(numeric);
    for (const value of ["", "abc", 45, 100, 86.5]) {
        numeric.querySelector("input").value = value;
        numeric.querySelector("input").listeners.change();
        assert.equal(f.info.set.pointsratinglimit, 86);
        assert.equal(numeric.querySelector("input").value, "86");
    }
    assert.equal(f.writes.length, 0);
    assert.equal(f.notices.length, 5);
    for (const value of [46, 99]) assert.equal(f.events.saveSbcRatingLimit("pointsratinglimit", value), true);
    assert.equal(f.events.saveSbcRatingLimit("goldenrange", 84), true);
    assert.equal(f.info.set.goldenrange, 84);
    assert.equal(f.info.set.pointsratinglimit, 99);
});

test("legacy 87+ option migrates to a numeric cap and valid saved caps survive reload", () => {
    for (const [savedSet, savedBuild, expected] of [
        [{}, {}, 86], [{}, { pointsprotecthigh: true }, 86],
        [{}, { pointsprotecthigh: false }, 99], [{ pointsratinglimit: 88 }, { pointsprotecthigh: true }, 88],
        [{ pointsratinglimit: 86.5 }, {}, 86], [{ pointsratinglimit: 100 }, {}, 86],
    ]) {
        const f = settingsFixture(savedSet, savedBuild);
        f.set.init();
        assert.equal(f.info.set.pointsratinglimit, expected);
    }
    const f = settingsFixture();
    f.events.saveSbcRatingLimit("pointsratinglimit", 89);
    const reloaded = settingsFixture(JSON.parse(f.writes[0][1]));
    reloaded.set.init();
    assert.equal(reloaded.info.set.pointsratinglimit, 89);
});

test("points settings button is reattached once to the left of the solver and opens the points popup", () => {
    const f = settingsFixture();
    const parent = new Element("div"), auto = new Element("button"), solve = new Element("button");
    parent.append(auto);
    f.body.append(parent);
    const view = {
        _autoSelectButton: { getRootElement: () => auto },
        _fsuPointsButton: { getRootElement: () => solve, setDisplay() {} },
    };
    vm.runInNewContext(block("            const positionPointsButton =", "            const setPointsItems =")
        + "\nevents.positionPointsButton = positionPointsButton;", f);
    f.events.positionPointsButton(view);
    f.events.positionPointsButton(view);
    assert.deepEqual(parent.children, [auto, view._fsuPointsSettingsButton.getRootElement(), solve]);
    assert.equal(f.buttons.length, 1);
    assert.equal(f.buttons[0].label, "sbc.points.settings");
    assert.equal(f.body.querySelectorAll(".fsu-sbc-rating-control").length, 0);
    const modes = [];
    f.events.ignorePlayerPopup = (...args) => modes.push(args[1]);
    f.buttons[0].click();
    assert.deepEqual(modes, ["points"]);
});

function selectionFixture(inventory, mutate, realFilters = false) {
    const selected = [], notices = [], warnings = [];
    let refreshCount = 0;
    const model = {
        getChallenge: () => challenge, getSelectedItemIds: () => selected.slice(), getSelectionLimit: () => 1,
        isItemSelectable: () => true, _itemEntityMap: new Map(), _itemScoreMap: new Map(), _itemTabMap: new Map(),
        clearSelection: () => { selected.length = 0; },
        selectItem: (item) => { selected.push(item.id); return true; },
        getSelectedCount: () => selected.length,
        getSelectedScore: () => selected.reduce((sum, id) => sum + model._itemScoreMap.get(id), 0),
    };
    const challenge = { scoreRequirement: 200, submittedScore: 0 };
    const current = {}, info = { set: { pointsratinglimit: 86, goldenrange: 83, shield_league: [13], shield_flag: [] },
        build: { pointsfirststorage: true, academy: false, league: false, flag: false, untradeable: false, excludesquad: false }, lock: [], squad: [] };
    const button = { getRootElement: () => ({ isConnected: true }), setInteractionState() {}, setText() {} };
    const controller = { getViewModel: () => model, _refreshCurrentPage() { refreshCount++; } };
    const events = {
        readPointsSbcInventory: async () => inventory,
        ignorePlayerToCriteria: () => ({}), getSbcExcludedPlayers: () => new Set(), getLockInventory: () => [],
        getItemBy: (_, __, ___, items) => items, notice: (...args) => notices.push(args),
    };
    const context = { events, info, cntlr: { current: () => current }, performance, AbortController, setTimeout, setInterval, clearInterval,
        OneClickSBCWorkAreaTab: { STORAGE: "storage" }, UINotificationType: { NEGATIVE: 2, POSITIVE: 0, NEUTRAL: 1 },
        fy: (key) => key, console: { error() {}, warn: (...args) => warnings.push(args) },
        _: { has: (object, key) => Object.hasOwn(object, key), isArray: Array.isArray,
            includes: (array, value) => array.includes(value), orderBy: (items) => items,
            map: (items) => items.map((slot) => slot.item.id) },
        repositories: { Squad: { squads: { get: () => undefined } } },
        services: { User: { getUser: () => ({ selectedPersona: 1 }) }, SBC: { isItemInSquad: () => false } },
    };
    if (realFilters) {
        vm.runInNewContext(block("        events.ignorePlayerToCriteria =", "        //25.13 排除联赛和不排除品质配置"), context);
        vm.runInNewContext(block("        events.getItemBy =", "        //计算球员加速模式"), context);
    }
    vm.runInNewContext(block("        events.findPointsSbcSelection =", "        const getNationDataProvider ="), context);
    if (mutate) {
        const search = events.findPointsSbcSelection;
        events.findPointsSbcSelection = async (...args) => {
            const result = await search(...args);
            mutate(info);
            return result;
        };
    }
    return { events, info, button, controller, selected, notices, warnings, services: context.services,
        repositories: context.repositories, refreshCount: () => refreshCount };
}
function entry(id, rating, score) {
    return { item: { id, databaseId: id, rating, sbsScore: score, tradable: false, concept: false, rareflag: 0,
        leagueId: 27, upgrades: null, loans: -1, endTime: -1, isPlayer: () => true, isEnrolledInAcademy: () => false }, tab: "storage" };
}

test("points solving honors actual tradability, league, evolution and special-card filters from shared popup settings", async () => {
    for (const type of ["untradeable", "league", "academy", "flag"]) {
        const bad = entry(1, 85, 200), good = entry(2, 85, 200);
        const f = selectionFixture([bad, good], undefined, true);
        f.info.build[type] = true;
        if (type === "untradeable") bad.item.tradable = true;
        if (type === "league") bad.item.leagueId = 13;
        if (type === "academy") bad.item.isEvolutionInProgress = () => true;
        if (type === "flag") { bad.item.rareflag = 4; good.item.rareflag = 3; f.info.set.shield_flag = [3]; }
        await f.events.selectPointsSbcFromInventory(f.button, f.controller);
        assert.deepEqual(f.selected, [2], `${type} setting must exclude the unsuitable card, independently of the gold cap`);
    }
});

test("points storage preference remains effective with the actual shared exclusion filters", async () => {
    const club = entry(1, 85, 200), storage = entry(2, 85, 200);
    club.tab = "club";
    const f = selectionFixture([club, storage], undefined, true);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [2]);
});

test("native squad indicator membership is excluded when enabled and becomes selectable when disabled", async () => {
    const f = selectionFixture([entry(1, 85, 200)], undefined, true);
    const checked = [];
    f.services.SBC.isItemInSquad = (id) => { checked.push(id); return id === 1; };
    f.info.build.excludesquad = true;
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, []);
    assert.ok(checked.length > 0 && checked.every((id) => typeof id === "number"));
    f.info.build.excludesquad = false;
    const before = checked.length;
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [1]);
    assert.equal(checked.length, before, "Disabled exclusion must not query membership or reject squad players");
});

test("native membership failures leave existing selections intact rather than silently treating players as unassigned", async () => {
    const f = selectionFixture([entry(1, 85, 200)], undefined, true);
    f.info.build.excludesquad = true;
    f.services.SBC.isItemInSquad = () => { throw new Error("membership failed"); };
    f.selected.push(9);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [9]);
    assert.equal(f.notices[0][0], "sbc.inventory.failed");
});

test("enabling squad exclusion during a search rejects stale selections before application", async () => {
    const f = selectionFixture([entry(1, 85, 200)], (info) => { info.build.excludesquad = true; }, true);
    f.services.SBC.isItemInSquad = (id) => id === 1;
    f.selected.push(9);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [9]);
    assert.equal(f.notices[0][0], "sbc.inventory.changed");
    assert.equal(f.refreshCount(), 0);
});

test("legacy squad exclusion explicitly falls back to loaded active-squad data and honors false criteria", () => {
    const f = selectionFixture([entry(1, 85, 200), entry(2, 85, 200)], undefined, true);
    delete f.services.SBC.isItemInSquad;
    f.services.Squad = { activeSquad: 123 };
    f.repositories.Squad.squads.get = () => ({ get: () => ({ getPlayers: () => [{ item: { id: 1 } }] }) });
    const items = [entry(1, 85, 200).item, entry(2, 85, 200).item];
    assert.deepEqual(Array.from(f.events.getItemBy(2, { removeSquad: true }, undefined, items), ({ id }) => id), [2]);
    assert.equal(f.warnings.length, 1);
    assert.deepEqual(Array.from(f.events.getItemBy(2, { removeSquad: false }, undefined, items), ({ id }) => id), [1, 2]);
    f.info.lock = [1];
    assert.deepEqual(Array.from(f.events.getItemBy(2, { removeSquad: false, lock: false }, undefined, items), ({ id }) => id), [2]);
});

test("squad-exclusion defaults protect squads while saved opt-outs remain unchanged", () => {
    const code = block("            build: {", "            league: {");
    const defaults = vm.runInNewContext(`(${code.slice(code.indexOf("{"), code.lastIndexOf("}") + 1)})`);
    assert.equal(defaults.excludesquad, true);
    for (const saved of [{}, { excludesquad: false }, { excludesquad: true }]) {
        const info = { build: { ...defaults } }, build = {};
        vm.runInNewContext(block("        build.init =", "        build.set ="), {
            info, build, GM_getValue: () => JSON.stringify(saved), console: { log() {} },
            _: { merge: Object.assign, pick: (object, keys) => Object.fromEntries(keys.filter((key) => key in object).map((key) => [key, object[key]])) },
        });
        build.init();
        assert.equal(info.build.excludesquad, saved.excludesquad ?? true);
    }
});

test("missing native membership and active-squad data fail explicitly without consuming the existing selection", async () => {
    const f = selectionFixture([entry(1, 85, 200)], undefined, true);
    delete f.services.SBC.isItemInSquad;
    f.info.build.excludesquad = true;
    f.info.squad = [];
    f.selected.push(9);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [9]);
    assert.equal(f.notices[0][0], "sbc.inventory.failed");
    assert.equal(f.warnings.length, 1);
});

test("points controller uses the hard cap and reports failure without selecting or relaxing it", async () => {
    const f = selectionFixture([entry(1, 87, 200)]);
    f.selected.push(9);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [9]);
    assert.equal(f.info.set.pointsratinglimit, 86);
    assert.equal(f.notices[0][0][0], "sbc.points.ratingNoResult");
    assert.equal(f.refreshCount(), 0);
    f.info.set.pointsratinglimit = 87;
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [1]);
    assert.equal(f.refreshCount(), 1);
});

test("points controller reports minimum-surplus fallback against the remaining requirement", async () => {
    const f = selectionFixture([entry(1, 85, 230), entry(2, 85, 300)]);
    const challenge = f.controller.getViewModel().getChallenge();
    challenge.scoreRequirement = 500;
    challenge.submittedScore = 300;
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [1]);
    assert.equal(f.refreshCount(), 1);
    assert.deepEqual(Array.from(f.notices[0][0]), ["sbc.points.filledSurplus", 1, "530", "500", "30"]);
    assert.equal(f.notices[0][1], 1);
    assert.equal(f.info.set.pointsratinglimit, 86);
});

test("points controller treats exactly 20 surplus points as an ordinary successful fill", async () => {
    const f = selectionFixture([entry(1, 85, 220)]);
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, [1]);
    assert.equal(f.notices[0][0][0], "sbc.points.filled");
    assert.equal(f.notices[0][1], 0);
});

test("changing the global cap while solving rejects stale results before application", async () => {
    const f = selectionFixture([entry(1, 86, 200)], (info) => { info.set.pointsratinglimit = 85; });
    await f.events.selectPointsSbcFromInventory(f.button, f.controller);
    assert.deepEqual(f.selected, []);
    assert.equal(f.notices[0][0], "sbc.inventory.changed");
    assert.equal(f.refreshCount(), 0);
});

test("points DP rejects invalid rating limits and excludes unknown ratings", async () => {
    const events = {};
    vm.runInNewContext(block("        events.findPointsSbcSelection =", "        events.selectPointsSbcFromInventory ="),
        { events, performance, setTimeout, OneClickSBCWorkAreaTab: { STORAGE: "storage" } });
    for (const limit of [45, 100, 86.5, true]) {
        await assert.rejects(events.findPointsSbcSelection([entry(1, 86, 200)], 200, 1,
            new AbortController().signal, true, limit), /invalid points rating limit/);
    }
    const result = await events.findPointsSbcSelection([entry(1, undefined, 200)], 200, 1,
        new AbortController().signal, true, 86);
    assert.equal(result, null);
});
