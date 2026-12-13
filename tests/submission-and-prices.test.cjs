const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");
function block(start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);
    assert.ok(from > 0 && to > from);
    return source.slice(from, to);
}

function submitFixture(views) {
    function Controller() {}
    let submitted = 0, popup;
    const messages = [];
    const events = { popup: (...args) => { popup = args; } };
    const lodash = (items) => {
        let values = items;
        return {
            filter(callback) { values = values.filter(callback); return this; },
            map(callback) { values = values.map(callback); return this; },
            value() { return values; },
        };
    };
    lodash.filter = (items, callback) => items.filter(callback);
    vm.runInNewContext(block(
        "        UTSBCSquadOverviewViewController.prototype._submitChallenge =",
        "        //获得包和SBC进行存储",
    ), {
        UTSBCSquadOverviewViewController: Controller,
        events, _: lodash,
        repositories: { Item: { getUnassignedItems: () => [] } },
        call: { squad: { submit() { submitted++; } } },
        fy: (key) => key,
        console: { info: (...args) => messages.push(args) },
    });
    const controller = new Controller();
    controller._challenge = { id: 322, canSubmit: () => true };
    controller._squad = { getFieldPlayers: () => [{ _item: { definitionId: 1, untradeableCount: 1 } }] };
    controller.getView = () => ({ slotViews: views });
    return { controller, submitted: () => submitted, popup: () => popup, messages };
}

test("submit delegates to EA when card views exist but FSU price nodes are not yet rendered", () => {
    const f = submitFixture([
        { getItemView: () => ({ _fsu: {} }) },
        { getItemView: () => ({}) },
        undefined,
    ]);
    f.controller._submitChallenge();
    assert.equal(f.submitted(), 1);
    assert.equal(f.popup(), undefined);
    assert.ok(f.messages.some(([prefix]) => prefix.includes("Delegating to native submit")));
});

test("valuable-player warning still requires explicit confirmation before native submission", () => {
    const f = submitFixture([{
        getItemView: () => ({ _fsu: { priceItem: { classList: { contains: () => true } } } }),
    }]);
    f.controller._submitChallenge();
    assert.equal(f.submitted(), 0);
    const callback = f.popup()[2];
    callback(44409);
    assert.equal(f.submitted(), 0);
    callback(44408);
    assert.equal(f.submitted(), 1);
});

test("ordinary SBC hides the duplicate exchange button on each entry without removing its anchor or adjacent controls", () => {
    for (const [puzzle, hasChemistry] of [[true, 0], [true, 1], [false, 0]]) {
        const inserted = [], calls = [];
        const parent = { style: {} };
        const exchangeRoot = { style: {}, parentNode: parent, before: (node) => inserted.push(node) };
        const button = (name) => {
            const root = { name, style: {}, after() {} };
            return { getRootElement: () => root, addClass() {} };
        };
        const fsu = { hasChemistry, autoFillBtn: button("auto"), dupFillBtn: button("duplicates"),
            squadCmplBtn: button("completion"), fillSquadBtn: button("template") };
        const details = { style: {} };
        const view = {
            _btnExchange: { getRootElement: () => exchangeRoot, hide: () => { exchangeRoot.style.display = "none"; } },
            _btnSquadBuilder: button("builder"),
            _challengeDetails: { getRootElement: () => details, _groupRewardList: { getRootElement: () => ({ appendChild() {} }) } },
        };
        function Controller() {
            this._challenge = { squadController: { _fsu: fsu } };
            this.getView = () => view;
        }
        Controller.prototype.initWithSBCSet = function (...args) {
            calls.push({ owner: this, args });
            exchangeRoot.style.display = "block";
        };
        vm.runInNewContext(block("        const UTSBCSquadDetailPanelViewController_initWithSBCSet =",
            "        //26.04 进化属性展示计算"), {
            UTSBCSquadDetailPanelViewController: Controller,
            UTStandardButtonControl: function () {},
            info: { set: { sbc_autofill: true, sbc_dupfill: true, sbc_squadcmpl: true, sbc_template: true } },
            events: { isPuzzleSbc: () => puzzle, createButton: () => button("inventory") },
            fy: (key) => key,
        });
        const controller = new Controller(), set = {}, extra = {};
        for (let entry = 0; entry < 2; entry++) {
            controller.initWithSBCSet(set, 123, extra);
            assert.equal(exchangeRoot.style.display, "none");
            assert.equal(exchangeRoot.parentNode, parent, "The hidden native button remains an insertion anchor");
        }
        assert.ok(calls.every((call) => call.owner === controller));
        assert.deepEqual(calls.map((call) => call.args), [[set, 123, extra], [set, 123, extra]]);
        if (hasChemistry === 0) {
            assert.ok(inserted.some((node) => node.name === "auto"));
            assert.ok(inserted.some((node) => node.name === "duplicates"));
            assert.ok(inserted.some((node) => node.name === "completion"));
        }
        if (puzzle) {
            assert.ok(inserted.some((node) => node.name === "inventory"));
            assert.equal(fsu.inventorySolverBtn.sbcDetailController, controller);
        }
    }
});

test("FUT.GG price requests use the current game year for direct and proxy sources", async () => {
    for (const apiPlatform of [1, 2]) {
        let url;
        const events = {
            externalRequest: async (method, target) => {
                url = target;
                return JSON.stringify({ data: [{ eaId: 123, price: 900 }] });
            },
        };
        vm.runInNewContext(block("        events.getPriceForUrl =", "        events.externalRequest ="), {
            events, info: { apiPlatform, apiProxy: "http://localhost/proxy", base: { year: 27, platform: "pc" } },
            _: { map: (items, callback) => items.map(callback) }, console: { log() {} },
        });
        const result = await events.getPriceForUrl([123], { quiet: true });
        assert.match(url, /player-prices\/27\/\?ids=123&platform=pc/);
        assert.equal(result[123].n, 900);
    }
});

test("price request errors remain explicit instead of being cached as zero prices", async () => {
    const events = { externalRequest: async () => { throw new Error("price server unavailable"); } };
    vm.runInNewContext(block("        events.getPriceForUrl =", "        events.externalRequest ="), {
        events, info: { apiPlatform: 1, base: { year: 27, platform: "pc" } }, console: { log() {} },
    });
    await assert.rejects(events.getPriceForUrl([123], { quiet: true }), /price server unavailable/);
});

test("small-card classification uses its own marker, not another copy of the same player", () => {
    const code = block("                        let cs = 0;", "                        if (cs !== 0) {");
    const classes = (target) => ({ className: target, contains: () => false });
    for (const won of [false, true]) {
        const marker = {
            matches: () => false,
            closest: (selector) => won && selector === ".listFUTItem.won" ? {} : null,
        };
        const context = {
            pm: { 1: "selector" }, marker,
            controller: { className: "UTTransferListViewController" },
            parentNode: { closest: (selector) => selector === ".ut-transfer-list-view" ? classes("transfer") : null },
            isPhone: () => false,
            document: { querySelector: () => { throw new Error("must not select another player's node"); } },
            result: null,
        };
        vm.runInNewContext(`(function () { ${code} result = cs; }).call({ __root: { querySelector: () => marker } });`, context);
        assert.equal(context.result, won ? 1 : 2);
    }
});

test("card wrapper forwards native arguments and ignores obsolete delayed renders", () => {
    const prefix = block("        UTPlayerItemView.prototype.renderItem =", "                    this._fsu ??= {};");
    const callbacks = [];
    let nativeArgs;
    function View() {}
    const context = {
        UTPlayerItemView: View,
        call: { view: { card(...args) { nativeArgs = args; return "native-result"; } } },
        events: { renderCardTradeStatus() {} },
        setTimeout: (callback) => callbacks.push(callback),
    };
    vm.runInNewContext(prefix + "\n throw new Error('current render reached'); }, 10); } return result; };", context);
    const view = new View();
    view.__root = {};
    const item = { isValid: () => true };
    const slot = {};
    assert.equal(view.renderItem(item, "colors", slot), "native-result");
    assert.deepEqual(nativeArgs, [item, "colors", slot]);
    view.renderItem(item, "colors", slot);
    assert.doesNotThrow(callbacks[0]);
    assert.throws(callbacks[1], /current render reached/);
});

test("repeated card rendering rebuilds missing or old-parent prices but retains current prices", () => {
    const code = block("                    const parentNode = this.__root.parentNode;", "                    const unassignedIds =");
    const parent = { getAttribute: () => "0" };
    const root = { parentNode: parent, querySelector: () => ({ getAttribute: () => "123" }) };
    const context = { p: { id: 123 }, info: { set: { card_price: true } } };
    const check = vm.runInNewContext(`(function () { ${code} return "rebuild"; })`, context);
    assert.equal(check.call({ __root: root, _fsu: { squadIndex: 0 } }), "rebuild");
    assert.equal(check.call({
        __root: root, _fsu: { squadIndex: 0, priceBox: { parentNode: {} } },
    }), "rebuild");
    assert.equal(check.call({
        __root: root, _fsu: { squadIndex: 0, priceBox: { parentNode: parent } },
    }), undefined);
});
