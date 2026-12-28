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
        this.children = []; this.style = {}; this.className = ""; this.parentNode = null; this.attributes = {};
        this.classList = {
            add: (...names) => { this.className = [...new Set([...this.className.split(" ").filter(Boolean), ...names])].join(" "); },
            contains: (name) => this.className.split(" ").includes(name),
        };
    }
    get nextSibling() { return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] ?? null; }
    appendChild(node) { this.insertBefore(node, null); return node; }
    append(...nodes) { nodes.forEach((node) => this.appendChild(node)); }
    insertBefore(node, reference) {
        if (node.parentNode) node.parentNode.children.splice(node.parentNode.children.indexOf(node), 1);
        const index = reference ? this.children.indexOf(reference) : this.children.length;
        assert.ok(index >= 0); this.children.splice(index, 0, node); node.parentNode = this;
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    querySelectorAll(selector) {
        const results = [];
        for (const child of this.children) {
            if (child.classList.contains(selector.slice(1))) results.push(child);
            results.push(...child.querySelectorAll(selector));
        }
        return results;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}
function pack(id, name, tradable = false) {
    return { id, packName: name, tradable, contentType: "items", getPrice: () => 0 };
}
function fixture(saved = {}) {
    const body = new Element(), container = new Element(), navigation = new Element(), list = new Element();
    body.appendChild(container); container.append(navigation, list);
    const nativeCalls = [], tasks = [], buttons = [], writes = [], notices = [], scroll = [];
    const field = source.match(/setfield:\s*(\{[\s\S]*?\}),\s*set:\s*\{\}/);
    assert.ok(field);
    const info = { setfield: vm.runInNewContext(`(${field[1]})`), set: {}, run: {}, myPacksSort: "desc",
        WIP_FEATURES: ["sbc_daily"], IS_BETA: true };
    const view = { _navigation: { getRootElement: () => navigation }, __itemList: list,
        category: "mypacks", getStoreCategory() { return this.category; }, storePacks: [], debounceCallback() {} };
    list.addEventListener = (...args) => scroll.push(["add", ...args]);
    list.removeEventListener = (...args) => scroll.push(["remove", ...args]);
    function View() {}
    function Controller() {}
    const returnValue = {};
    Controller.prototype.viewDidAppear = function (...args) { nativeCalls.push({ appearance: true, owner: this, args }); return returnValue; };
    const controller = new Controller();
    controller.getView = () => view;
    let reloads = 0;
    controller.getStorePacks = () => { reloads++; };
    function Dropdown() { this.__root = new Element(); this.options = []; this.index = -1; }
    Dropdown.prototype.init = function () {};
    Dropdown.prototype.addTarget = function (_, callback) { this.callback = callback; };
    Dropdown.prototype.getId = function () { return this.options[this.index]?.id ?? -1; };
    Dropdown.prototype.setOptions = function (options) { this.options = options; this.index = 0; };
    Dropdown.prototype.setIndexById = function (id) {
        const index = this.options.findIndex((option) => option.id === id);
        if (index >= 0 && this.index !== index) { this.index = index; this.callback(this); }
    };
    Dropdown.prototype.select = function (id) { this.setIndexById(Number(id)); };
    const events = {
        getOddo: () => 0, truncateStrict: (name) => name, refreshSbcExclusionSettings() {},
        notice: (...args) => notices.push(args),
        createElementWithConfig(_, config) {
            const root = new Element(); root.classList.add(...(config.classList ?? []));
            Object.assign(root.style, config.style); root.textContent = config.textContent ?? ""; return root;
        },
        createButton(_, text, callback, classes) {
            const root = new Element(); root.className = `btn-standard ${classes}`;
            const button = { getRootElement: () => root, click: () => callback(button) };
            buttons.push(button); return button;
        },
        createToggle(label, callback) {
            const toggle = { label, state: false, toggle(value) { this.state = !!value; },
                getToggleState() { return this.state; }, change(value) { this.state = value; return callback(this); } };
            return toggle;
        },
    };
    const context = {
        events, info, set: {}, UTStoreView: View, UTStoreViewController: Controller, UTDropDownControl: Dropdown,
        UTStandardButtonControl: function () {}, UTDataProviderEntryDTO: function (id, _, text) { this.id = id; this.text = text; },
        EventType: { CHANGE: "change", SCROLL: "scroll" }, GameCurrency: { POINTS: 1, COINS: 0 },
        document: { createElement: () => new Element(), querySelectorAll: (selector) => body.querySelectorAll(selector) },
        cntlr: { current: () => controller }, services: { Localization: { localize: (name) => name } },
        repositories: { Item: { getUnassignedItems: () => [] }, Store: { getArticle: () => undefined } },
        _: { orderBy: (items, iteratee, order) => typeof iteratee === "function"
            ? [...items].sort((left, right) => (iteratee(left) - iteratee(right)) * (order === "desc" ? -1 : 1))
            : [...items] }, setTimeout: (callback) => tasks.push(callback),
        isPhone: () => false, console: { log() {}, warn() {} },
        fy: (key) => Array.isArray(key) ? `${key[0]} (${key.slice(1).join(",")})` : key,
        GM_getValue: (key, fallback) => key === "set" ? JSON.stringify({
            pointsratinglimit: 86, info_packagain: false, info_sbcagain: false, ...saved,
        }) : fallback,
        GM_setValue: (...args) => writes.push(args),
        call: { other: { store: { setPacks: function (items, ...args) {
            nativeCalls.push({ owner: this, items, args });
            this.storePacks = items.map((item) => {
                const root = new Element(); root.classList.add(item.tradable ? "is-tradeable" : "is-untradeable");
                return { articleId: item.id, __root: root, visible: true, getRootElement: () => root,
                    show() { this.visible = true; }, hide() { this.visible = false; } };
            });
            return returnValue;
        } } } },
    };
    vm.runInNewContext(block("        events.updateAutoPackButtons =", "        events.writePackReturns ="), context);
    vm.runInNewContext(block("        set.addToggle =", "        const fsuSC ="), context);
    vm.runInNewContext(block("        set.init =", "        //拍卖查询价格"), context);
    context.set.init();
    view.setPacks = View.prototype.setPacks;
    return { ...context, view, controller, body, container, nativeCalls, tasks, buttons, writes, scroll, returnValue,
        reloads: () => reloads, render: (items, ...args) => view.setPacks(items, ...args) };
}

test("first pack render immediately offers full names and real counts grouped across tradeability", () => {
    const f = fixture();
    f.events.truncateStrict = (name) => name.slice(0, 4);
    const items = [pack(200, "85+ Players"), pack(200, "85+ Players"), pack(200, "85+ Players", true), pack(100, "10 Players")];
    const extra = [{}, true, false, { fifth: true }, "extra"];
    assert.equal(f.render(items, ...extra), f.returnValue);
    const options = f.view._fsufilterOption.options;
    assert.deepEqual(Array.from(options, ({ id }) => id), [-1, 1, 100, 200]);
    assert.equal(options[0].text, "packfilter.all (4)");
    assert.equal(options[1].text, "pack.filter0 (1)");
    assert.equal(options[3].text, "85+ Players (3)");
    assert.equal(f.view.storePacks.length, 3, "Existing duplicate-pack grouping remains unchanged");
    assert.equal(f.view._fsufilterOption.getId(), -1);
    assert.equal(f.tasks.length, 1, "Options are ready before delayed pack decorations");
    assert.equal(f.nativeCalls[0].owner, f.view);
    assert.deepEqual(f.nativeCalls[0].args, extra);
    f.tasks.shift()();
    assert.equal(f.body.querySelectorAll(".fsu-pack-filter").length, 1);
});

test("name filtering covers both versions and remains selected after redraw without duplicating controls", () => {
    const f = fixture();
    const items = [pack(200, "85+ Players"), pack(200, "85+ Players", true), pack(100, "10 Players")];
    f.render(items);
    f.view._fsufilterOption.select("200");
    assert.deepEqual(f.view.storePacks.map((tile) => tile.visible), [true, true, false]);
    assert.equal(f.view.__itemList.scrollTop, 0);
    assert.equal(f.scroll.at(-1)[0], "remove");
    f.render(items);
    assert.equal(f.view._fsufilterOption.getId(), 200);
    assert.deepEqual(f.view.storePacks.map((tile) => tile.visible), [true, true, false]);
    assert.equal(f.buttons.length, 1);
    f.render([items[2]]);
    assert.equal(f.view._fsufilterOption.getId(), -1);
    assert.ok(f.view.storePacks.every((tile) => tile.visible));
    assert.equal(f.scroll.at(-1)[0], "add");
});

test("pack filter is a compact standalone widget, not the shared full-width SBC filter bar", () => {
    const f = fixture();
    f.render([pack(100, "Pack")]);
    const root = f.view._fsufilter, field = f.view._fsuPackFilterField;
    assert.equal(root.classList.contains("fsu-sbcfilter-box"), false);
    assert.equal(field.classList.contains("fsu-sbcfilter-option"), false);
    assert.equal(root.style.display, "flex");
    assert.equal(root.style.margin, ".5rem auto .25rem");
    assert.equal(root.style.padding, ".5rem 0 .25rem");
    assert.equal(root.style.width, "max-content");
    assert.equal(root.style.maxWidth, "calc(100% - 1rem)");
    assert.equal(field.style.width, "19rem");
    assert.equal(field.style.flex, "0 1 19rem");
    assert.equal(field.style.display, "flex");
    assert.equal(field.children.length, 1, "No redundant filter label");
    assert.equal(field.children[0], f.view._fsufilterOption.__root);
    assert.equal(field.children[0].attributes["aria-label"], "set.info.packfilter");
    assert.equal(f.buttons[0].getRootElement().style.margin, "0");
    assert.equal(field.children[0].style.height, "3rem");
    assert.equal(f.buttons[0].getRootElement().style.height, "3rem");
    f.render([pack(100, "Pack"), pack(200, "Other")]);
    assert.equal(root.style.display, "flex");
    assert.equal(root.style.width, "max-content", "Refreshing must retain the compact width");
    assert.equal(root.style.margin, ".5rem auto .25rem", "Refreshing must retain horizontal centering");
});

test("expanded pack panel is taller, scrollable and wraps full names without styling other dropdowns", () => {
    const f = fixture();
    f.render(Array.from({ length: 31 }, (_, index) => pack(100 + index, `Long full pack name ${index}`)));
    const root = f.view._fsufilter;
    const styles = root.children.filter((child) => child.textContent?.includes(".inline-list"));
    assert.equal(styles.length, 1);
    assert.match(styles[0].textContent, /\.fsu-pack-filter \.ut-drop-down-control \.inline-list \{/);
    assert.match(styles[0].textContent, /max-height: min\(32rem, 75vh\) !important/);
    assert.match(styles[0].textContent, /height: auto !important/);
    assert.match(styles[0].textContent, /overflow-y: auto/);
    assert.match(styles[0].textContent, /white-space: normal !important/);
    assert.match(styles[0].textContent, /padding: \.5rem \.9rem/);
    assert.equal(f.view._fsufilterOption.options.length, 32);
    f.render([pack(100, "Remaining pack")]);
    assert.equal(root.children.filter((child) => child.textContent?.includes(".inline-list")).length, 1);
    assert.match(f.view._fsufilterOption.options[1].text, /Remaining pack/);
});

test("tradeable filtering counts pack instances and falls back to all when none remain", () => {
    const f = fixture();
    f.render([pack(100, "Pack", true), pack(100, "Pack", true), pack(200, "Other")]);
    assert.equal(f.view._fsufilterOption.options[1].text, "pack.filter0 (2)");
    f.view._fsufilterOption.select(1);
    assert.deepEqual(f.view.storePacks.map((tile) => tile.visible), [true, false]);
    f.render([pack(200, "Other")]);
    assert.equal(f.view._fsufilterOption.getId(), -1);
    assert.ok(f.view.storePacks.every((tile) => tile.visible));
});

test("sorting preserves the chosen name and orders both tiles and options by the existing return value", () => {
    const f = fixture();
    f.events.getOddo = (id) => id;
    const items = [pack(100, "Pack"), pack(200, "Other")];
    f.render(items);
    assert.deepEqual(Array.from(f.view._fsufilterOption.options, ({ id }) => id), [-1, 200, 100]);
    assert.deepEqual(f.view.storePacks.map((tile) => tile.articleId), [200, 100]);
    f.view._fsufilterOption.select(200);
    f.buttons[0].click();
    f.render(items);
    assert.deepEqual(Array.from(f.view._fsufilterOption.options, ({ id }) => id), [-1, 100, 200]);
    assert.deepEqual(f.view.storePacks.map((tile) => tile.articleId), [100, 200]);
    assert.equal(f.view._fsufilterOption.getId(), 200);
    assert.deepEqual(f.view.storePacks.map((tile) => tile.visible), [false, true]);
});

test("configuration defaults on, persists an opt-out, restores all packs and retains sorting", async () => {
    const f = fixture();
    assert.equal(f.info.set.info_packfilter, true);
    assert.ok(f.info.setfield.info.includes("packfilter"));
    f.render([pack(100, "Pack"), pack(200, "Other")]);
    f.view._fsufilterOption.select(100);
    const toggle = f.set.addToggle("info", "packfilter");
    assert.equal(toggle.state, true);
    await toggle.change(false);
    assert.equal(JSON.parse(f.writes.at(-1)[1]).info_packfilter, false);
    assert.equal(f.view._fsuPackFilterField.style.display, "none");
    assert.equal(f.view._fsufilter.style.display, "flex");
    assert.ok(f.view.storePacks.every((tile) => tile.visible));
    f.buttons[0].click();
    assert.equal(f.info.myPacksSort, "asc");
    assert.equal(f.reloads(), 1);
    await toggle.change(true);
    assert.equal(f.view._fsuPackFilterField.style.display, "flex");
    assert.equal(fixture({ info_packfilter: false }).info.set.info_packfilter, false);
});

test("returning from settings reapplies a saved toggle even when the store was detached", () => {
    const f = fixture();
    f.render([pack(100, "Pack"), pack(200, "Other")]);
    f.view._fsufilterOption.select(100);
    f.body.children = [];
    f.set.save("info_packfilter", false);
    const extra = {};
    assert.equal(f.controller.viewDidAppear(extra), f.returnValue);
    assert.equal(f.view._fsuPackFilterField.style.display, "none");
    assert.ok(f.view.storePacks.every((tile) => tile.visible));
    assert.equal(f.nativeCalls.at(-1).owner, f.controller);
    assert.deepEqual(f.nativeCalls.at(-1).args, [extra]);
});

test("promotion categories and empty pack lists never retain hidden cards or stale choices", () => {
    const initial = fixture();
    initial.view.category = 3;
    initial.render([pack(100, "Pack")]);
    assert.equal(initial.view._fsufilter, undefined);
    const empty = fixture();
    empty.render([]);
    assert.equal(empty.view._fsufilter, undefined);
    const f = fixture();
    f.render([pack(100, "Pack"), pack(200, "Other")]);
    f.view._fsufilterOption.select(100);
    f.view.category = 3;
    f.render([pack(100, "Pack"), pack(200, "Other")]);
    assert.equal(f.view._fsufilter.style.display, "none");
    assert.ok(f.view.storePacks.every((tile) => tile.visible));
    f.view.category = "mypacks";
    f.render([]);
    assert.equal(f.view._fsufilter.style.display, "none");
    assert.equal(f.view._fsufilterOption.getId(), -1);
    f.render([pack(200, "Other")]);
    assert.equal(f.view._fsufilter.style.display, "flex");
    assert.equal(f.view._fsufilterOption.options[0].text, "packfilter.all (1)");
});
