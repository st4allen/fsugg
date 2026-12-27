const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "fsugg.js"), "utf8");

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

test("every autoRepeat.* key referenced by fy resolves in three languages", () => {
    const loc = parseLocalization();
    const referenced = new Set();
    for (const m of source.matchAll(/fy\(\[?"(autoRepeat\.[a-z.]+)"/g)) referenced.add(m[1]);
    assert.ok(referenced.size > 0, "autoRepeat keys are referenced");
    for (const key of referenced) {
        assert.ok(Object.prototype.hasOwnProperty.call(loc, key), `fy references missing key: ${key}`);
        assert.equal(loc[key].length, 3, `${key} needs 3 languages`);
        assert.ok(loc[key].every((x) => typeof x === "string" && x.length), `${key} has empty translation`);
    }
});

test("auto-repeat helpers are present in the source", () => {
    for (const fn of [
        "events.autoRepeatCapacity",
        "events.autoRepeatStop",
        "events.autoRepeatFinish",
        "events.autoRepeatOnSuccess",
        "events.showAutoRepeatSummary",
    ]) {
        assert.ok(source.includes(`${fn} =`), `missing helper: ${fn}`);
    }
});
