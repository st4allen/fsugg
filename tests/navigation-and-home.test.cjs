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
function splitFixture(leftController) {
    const calls = [], warnings = [], notices = [];
    const result = {};
    function Split() { this.leftController = leftController; }
    Split.prototype.setRightController = function (...args) {
        args[0].getView();
        calls.push({ owner: this, args });
        this.rightController = args[0];
        return result;
    };
    vm.runInNewContext(block("        const UTSplitViewController_setRightController =", "        //** 25.20 球员自动购买 右侧界面tabs创造"), {
        UTSplitViewController: Split,
        _: { has: (object, key) => Object.hasOwn(object, key) },
        console: { warn: (...args) => warnings.push(args) },
        events: { notice: (...args) => notices.push(args) },
    });
    return { split: new Split(), calls, warnings, notices, result };
}
const panel = () => ({ getView: () => ({}) });

test("split navigation preserves native receiver, all arguments and return value", () => {
    const f = splitFixture({ className: "UTSBCSquadOverviewController" });
    const right = panel(), extra = {};
    assert.equal(f.split.setRightController(right, true, extra), f.result);
    assert.equal(f.calls[0].owner, f.split);
    assert.deepEqual(f.calls[0].args, [right, true, extra]);
});

test("inactive auto-buy markers never replace a valid native pane with null", () => {
    const f = splitFixture({ className: "UTClubSearchResultsViewController", _fsuAutoBuy: false, _fsuAutoBuyRight: null });
    const right = panel();
    assert.doesNotThrow(() => f.split.setRightController(right));
    assert.equal(f.calls[0].args[0], right);
});

test("active auto-buy requires a usable custom pane and otherwise retains the native pane explicitly", () => {
    const f = splitFixture({ className: "UTClubSearchResultsViewController", _fsuAutoBuy: true, _fsuAutoBuyRight: null });
    const right = panel();
    assert.doesNotThrow(() => f.split.setRightController(right));
    assert.equal(f.calls[0].args[0], right);
    assert.equal(f.warnings.length, 1);
    const custom = panel();
    f.split.leftController._fsuAutoBuyRight = custom;
    assert.equal(f.split.setRightController(right, false, 123), f.result);
    assert.deepEqual(f.calls[1].args, [custom, false, 123]);
});

test("uninitialized SBC panes report failure without calling native getView on null or replacing an existing pane", () => {
    const f = splitFixture({ className: "UTSBCSquadOverviewController" });
    const previous = panel();
    f.split.rightController = previous;
    for (const value of [null, undefined]) {
        assert.doesNotThrow(() => f.split.setRightController(value));
    }
    assert.equal(f.calls.length, 0);
    assert.equal(f.split.rightController, previous);
    assert.equal(f.warnings.length, 2);
    assert.equal(f.notices.length, 2);
    assert.ok(f.notices.every(([key, type]) => key === "notice.viewnotready" && type === 2));
});

test("home keeps configuration, one project entry and the support modal without duplicate entries", () => {
    const tiles = [], links = [], nativeCalls = [], waits = [], supportCalls = [];
    function Home() {}
    function Settings() {}
    const view = new Home();
    view._sbcTile = { __root: { after() {} } };
    const navigation = { pushViewController: (controller) => assert.ok(controller instanceof Settings) };
    vm.runInNewContext(block("        UTHomeHubView.prototype._generate =", "        let playerPreload;"), {
        UTHomeHubView: Home, fsuSC: Settings,
        call: { task: { home: function (...args) { nativeCalls.push([this, args]); } } },
        info: { base: { sytle: "" } }, fy: (key) => key,
        GM_addStyle() {}, GM_openInTab: (...args) => links.push(args),
        cntlr: { current: () => ({ getNavigationController: () => navigation }) },
        events: {
            createTile(title, text, click) {
                const tile = { title, text, click, __root: { after() {} } };
                tiles.push(tile); return tile;
            },
            waitForClickShieldToHide: (callback) => waits.push(callback),
            openSupportModal: () => supportCalls.push({}),
        },
        console: { log() {}, warn() {} },
    });
    view._generate("native-argument");
    assert.equal(nativeCalls[0][0], view);
    assert.deepEqual(Array.from(nativeCalls[0][1]), ["native-argument"]);
    assert.deepEqual(tiles.map(({ title }) => title), ["tile.settitle", "tile.projecttitle", "tile.tutorialtitle"]);
    assert.match(source, /"tile\.projecttitle": \["一起改进",/);
    assert.match(source, /"tile\.projecttext": \["欢迎报告问题，贡献想法和代码。",/);
    assert.match(source, /"tile\.tutorialtitle": \["支持FSUGG",/);
    tiles.forEach(({ click }) => click());
    assert.deepEqual(links.map(([url]) => url), ["https://github.com/st4allen/fsugg"]);
    assert.equal(supportCalls.length, 1);
    assert.equal(waits.length, 1, "Initial data loading remains; only the manual reload tile is removed");
});

test("support modal groups feedback / PR / social / sponsor and reuses log copy", () => {
    const modal = block("events.openSupportModal = () => {", "//26.04 默契球员读取");
    // 反馈与贡献：Issues 报告、Issues 建议、PR 链接
    assert.match(modal, /https:\/\/github\.com\/st4allen\/fsugg\/issues/);
    assert.match(modal, /https:\/\/github\.com\/st4allen\/fsugg\/pulls/);
    // 抖音新链接、赞赏文档地址
    assert.match(modal, /https:\/\/v\.douyin\.com\/lhZ2aZ0g2PE\//);
    assert.match(modal, /docs\/misc\/sponsor\.md/);
    // 报告错误里的一键复制日志复用公共方法
    assert.match(modal, /events\.copyLogs\(\)/);

    const keys = [
        "support.section.feedback", "support.section.social",
        "support.report", "support.reportDesc", "support.copyLog", "support.issue",
        "support.suggest", "support.suggestDesc", "support.pr", "support.prDesc",
        "support.sponsor", "support.sponsorDesc",
    ];
    for (const key of keys) {
        const esc = key.replace(/\./g, "\\.");
        const m = source.match(new RegExp(`"${esc}": \\[`));
        assert.ok(m, `missing localization key ${key}`);
        const line = source.slice(m.index, source.indexOf("]", m.index) + 1);
        const arr = JSON.parse(line.slice(line.indexOf("["), line.indexOf("]") + 1));
        assert.equal(arr.length, 3, `${key} needs 3 languages`);
    }
});
