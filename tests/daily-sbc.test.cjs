const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");

function block(start, end) {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from > 0 && to > from, `anchor not found: ${start}`);
    return source.slice(from, to);
}

function parseLocalization() {
    const start = source.indexOf("info.localization = {");
    const open = source.indexOf("{", start);
    let depth = 0, i = open;
    for (; i < source.length; i++) {
        const c = source[i];
        if (c === "{") depth++;
        if (c === "}") { depth--; if (depth === 0) break; }
    }
    return vm.runInNewContext(`(${source.slice(open, i + 1)})`);
}

test("all daily SBC messages parse at runtime and exist in three languages", () => {
    const loc = parseLocalization();
    const keys = [
        "daily.tab", "daily.btn", "daily.bar.todo", "daily.bar.done",
        "daily.panel.title", "daily.panel.order", "daily.goldopt",
        "daily.step.build", "daily.step.submit", "daily.step.pack",
        "daily.summary", "daily.stop.inventory", "daily.stop.load",
        "daily.stop.save", "daily.stop.submit", "daily.stop.closed",
        "daily.stop.nopack", "daily.stop.error", "daily.none",
        "daily.bar.running", "daily.step.inventory", "daily.step.list",
    ];
    for (const key of keys) {
        const entry = loc[key];
        assert.ok(Array.isArray(entry), `${key} missing or not an array`);
        assert.equal(entry.length, 3, `${key} needs 3 languages`);
        assert.ok(entry.every((x) => typeof x === "string" && x.length), `${key} has empty translation`);
    }
});

test("every daily.* key referenced by fy actually resolves in the localization object", () => {
    const loc = parseLocalization();
    const referenced = new Set();
    for (const m of source.matchAll(/fy\(\[?"(daily\.[a-z.]+)"/g)) referenced.add(m[1]);
    for (const key of referenced) {
        assert.ok(Object.prototype.hasOwnProperty.call(loc, key), `fy references missing key: ${key}`);
        assert.equal(loc[key].length, 3, `${key} needs 3 languages`);
    }
});

test("daily runner passes a plain string (not a key-array) to changeLoadingText", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.doesNotMatch(runner, /changeLoadingText\([^\n]*\[\s*`/);
});

test("daily runner reloads the latest challenge instance for every rep, not once up front", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.match(runner, /const reloadChallenge = async/);
    assert.match(runner, /await reloadChallenge\(rep\)/);
    // 重载函数定义在 for 循环外，不能直接引用循环块级变量 rep（会 ReferenceError），只能用入参 repIdx
    const reloadBody = block("const reloadChallenge = async", "return { ch, freshSet };");
    assert.doesNotMatch(reloadBody, /\brep\b(?!Idx)/);
    // requestChallengesForSet lives inside the per-reload helper, reused each rep
    assert.match(runner, /requestChallengesForSet\(freshSet\)/);
    // 每轮先 requestSets 刷新仓库，避免拿到已失效的旧挑战实例
    assert.match(runner, /services\.SBC\.requestSets\(\)/);
    // 每轮都无条件 loadChallenge 刷新最新实例，不依赖旧 squad 是否存在
    assert.match(runner, /await dailyObs\(services\.SBC\.loadChallenge\((?:ch|picked)\)\)/);
    assert.doesNotMatch(runner, /if \(!ch\.squad\)/);
});

test("hub bar is hooked into the SBC views; no dedicated daily category is injected", () => {
    // 不再注入独立「每日」分类标签
    assert.doesNotMatch(source, /UTSBCCategoryDTO\(\s*997,/);
    assert.match(source, /events\.dailySets\(\)/);
    const populate = block("        UTSBCHubView.prototype.populateTiles =", "        //SBC子任务列表展示");
    assert.match(populate, /events\.dailyBar\(this, e\)/);
});

test("daily SBC is a WIP feature: default off, visible only in beta, gated by featureOn", () => {
    // 设置分组仍注册 daily 开关（beta 设置页可渲染）
    const setfieldStart = source.indexOf("setfield: {");
    const open = source.indexOf("{", setfieldStart);
    let depth = 0, i = open;
    for (; i < source.length; i++) {
        const c = source[i];
        if (c === "{") depth++;
        if (c === "}") { depth--; if (depth === 0) break; }
    }
    const setfield = vm.runInNewContext(`(${source.slice(open, i + 1)})`);
    assert.ok(setfield.sbc.includes("daily"));

    // 通道判断基于版本后缀；daily 登记进 WIP 清单（挂 info 而非顶层 const）
    assert.match(source, /info\.IS_BETA = \/\s*-beta\\\./);
    assert.match(source, /info\.WIP_FEATURES = \["sbc_daily"\]/);
    assert.match(source, /events\.featureOn = /);

    // 配置缺省：WIP 功能默认关闭；不再有强制 false 覆盖
    const init = block("set.init = function () {", "set.save = function");
    assert.match(init, /info\.WIP_FEATURES\.includes\(c\) \? false :/);
    assert.doesNotMatch(init, /b\["sbc_daily"\] = false/);
    assert.doesNotMatch(init, /sbcDailyOn/);

    // 设置页：非 beta 跳过 WIP 项，不渲染开关
    assert.match(source, /info\.WIP_FEATURES\.includes\(cfgKey\) && !info\.IS_BETA\) continue/);

    // 横条渲染、一键运行两处门控走 featureOn（stable 隐藏、beta 可手动开启）
    const bar = block("events.dailyBar = (view, displayed) => {", "events.dailyStart =");
    assert.match(bar, /if \(!events\.featureOn\("sbc_daily"\)\)/);
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.match(runner, /if \(!events\.featureOn\("sbc_daily"\)\) return/);

    // 三语文案齐全
    const loc = parseLocalization();
    assert.ok(Array.isArray(loc["set.sbc.daily"]));
    assert.equal(loc["set.sbc.daily"].length, 3);
});

test("daily bar shows regardless of active category and anchors below the navigation row", () => {
    const bar = block("events.dailyBar = (view, displayed) => {", "events.dailyStart =");
    // 不按当前分区过滤：不再用 displayed.every/some 判断列表是否全是每日 SBC
    assert.doesNotMatch(bar, /displayed\.every\(/);
    assert.doesNotMatch(bar, /displayed\.some\(/);
    // 还有未完成项才挂横条，全部完成则清理返回
    assert.match(bar, /!todo\.length/);
    // 锚定到分类标签行（chips）之后、卡片列表之前
    assert.match(bar, /ea-filter-bar-item-view/);
    assert.match(bar, /tabRow\.nextSibling/);
    // 不能用含 navigation 的类名兜底，否则会误命中业务导航栏、把横条挤到列表末尾
    assert.doesNotMatch(bar, /class\*=['"]navigation/);
});

test("daily runner sorts bronze before silver before gold and opens gold packs only when opted in", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.match(runner, /events\.dailyTier/);
    assert.match(runner, /bronze\|铜|銅/);
    assert.match(runner, /silver\|银|銀/);
    assert.match(runner, /gold\|金/);
    // gold pack (tier 2) stays closed unless openGold is checked
    assert.match(runner, /tier < 2 \|\| openGold/);
    // each opened pack is counted against the inventory report
    assert.match(runner, /sum\.packs/);
    assert.match(runner, /sum\.opened/);
    assert.match(runner, /sum\.used/);
});

test("daily runner reuses inventory solving and never buys concepts from the market", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.match(runner, /events\.sbcInventorySearch/);
    assert.match(runner, /events\.readSbcClub/);
    assert.doesNotMatch(runner, /buyCore|listingCache|fsuBuy|searchAuction|buyNow/);
});

test("detection only matches daily-keyword refresh sets, not generic upgrades", () => {
    const sets = block("        events.dailySets =", "        events.dailyStatus =");
    assert.match(sets, /dailyKeyword = \/每日\|daily\|每天\/i/);
    assert.match(sets, /dailyKeyword && tier !== 3/);
    assert.doesNotMatch(sets, /升级|升級|upgrade/);
});

test("daily chain opens reward packs through the quiet pack pipeline without per-pack summary popups", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    assert.match(runner, /openPacks\([^\n]*\{ quiet: true \}/);
    const openPacks = block("        events.openPacks = async", "        //** 25.21 批量开包");
    assert.match(openPacks, /const quiet = !!opts\.quiet/);
    assert.match(openPacks, /if \(!quiet\)/);
});

test("daily chain tolerates reward-pack failures and keeps going instead of breaking", () => {
    const runner = block("        let dailyJob = null;", "        //24.20 临时解决秒数无法显示的问题");
    // 提交成功后的开包收尾异常只记一条警告 fail，继续后续轮次，不中断整链
    assert.match(runner, /每日 SBC 奖励包收尾异常，继续后续轮次/);
    assert.match(runner, /sum\.fails\.push\(`\$\{set\.name\}: \$\{fy\(\["daily\.stop\.nopack/);
    // 只有主动暂停/离开（stopped 且无 error）才停止
    assert.match(runner, /else if \(packReport && packReport\.stopped\)/);
});

test("daily tier classifier returns the right bucket for names", () => {
    const runner = block("        events.dailyTier =", "        events.dailyAwardPack =");
    const f = vm.runInNewContext(
        `(function () {
            ${runner.replace(/^\s*events\.dailyTier =/, "const dailyTier =")}
            return { bronze: dailyTier({ name: "Bronze Upgrade" }), silver: dailyTier({ name: "Silver Upgrade" }), gold: dailyTier({ name: "Gold Upgrade" }) };
        })()`,
    );
    assert.equal(f.bronze, 0);
    assert.equal(f.silver, 1);
    assert.equal(f.gold, 2);
});

test("quality (bronze/silver/gold) is a grouped-count rule, not a per-card pre-filter", () => {
    const solver = block("events.sbcInventorySearch = async", "events.fillSbcFromInventory");
    // 不能在候选池阶段用 every 要求每张卡同时满足所有品质规则，否则混合要求会滤掉低 tier 卡
    assert.doesNotMatch(solver, /quality\.every/);
    // 评分阶段要为品质规则按 tier 数量计 deficit；后端品质 key 有 PLAYER_QUALITY / PLAYER_LEVEL 两种，都要认
    assert.match(solver, /case "PLAYER_QUALITY"/);
    assert.match(solver, /case "PLAYER_LEVEL"/);
    assert.match(solver, /key === "PLAYER_QUALITY" \|\| key === "PLAYER_LEVEL"/);
});
