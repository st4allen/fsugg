const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "fsugg.js"), "utf8");
const version = source.match(/^\/\/ @version\s+(\S+)/m)[1];
const tag = `v${version}`;
const nextVersion = version.split(".").map(Number);
nextVersion[nextVersion.length - 1]++;

function fixture(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fsugg-publishing-"));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    for (const name of ["fsugg.js", "package.json", "LICENSE", "scripts/build.mjs", "site/index.html", "site/index.en.html"]) {
        const target = path.join(directory, name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(root, name), target);
    }
    return {
        directory,
        build(env = {}) {
            return spawnSync(process.execPath, ["scripts/build.mjs"], {
                cwd: directory, encoding: "utf8",
                env: { ...process.env, RELEASE_TAG: "", RELEASE_HISTORY: "", ...env },
            });
        },
        read(name) { return fs.readFileSync(path.join(directory, name), "utf8"); },
        write(name, value) { fs.writeFileSync(path.join(directory, name), value); },
    };
}

test("userscript embeds the red and ivory FSUGG PNG icon without an external request", () => {
    const icons = [...source.matchAll(/^\/\/ @icon\s+data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/gm)];
    assert.equal(icons.length, 1);
    const png = Buffer.from(icons[0][1], "base64");
    assert.equal(png.toString("base64"), icons[0][1]);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.toString("ascii", 12, 16), "IHDR");
    assert.equal(png.readUInt32BE(16), 64);
    assert.equal(png.readUInt32BE(20), 64);
    const colors = [];
    for (let offset = 8; offset < png.length;) {
        const length = png.readUInt32BE(offset);
        assert.ok(offset + length + 12 <= png.length);
        if (png.toString("ascii", offset + 4, offset + 8) === "PLTE") {
            for (let index = offset + 8; index < offset + 8 + length; index += 3) {
                colors.push([...png.subarray(index, index + 3)]);
            }
        }
        offset += length + 12;
    }
    assert.ok(colors.some(([r, g, b]) => r > 180 && g < 100 && b < 70));
    assert.ok(colors.some(([r, g, b]) => r > 230 && g > 210 && b > 180));
});

test("publishing builds exact source, matching metadata, site and verifiable checksums", (t) => {
    const f = fixture(t);
    const result = f.build({ RELEASE_TAG: tag });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(f.read("dist/fsugg.user.js"), source);
    const header = source.slice(0, source.indexOf("// ==/UserScript==") + "// ==/UserScript==".length);
    assert.equal(f.read("dist/fsugg.meta.js"), `${header}\n`);
    assert.ok(f.read("dist/index.html").includes(tag));
    assert.ok(!f.read("dist/index.html").includes("{{VERSION}}"));
    assert.ok(f.read("dist/index.en.html").includes(tag));
    assert.ok(!f.read("dist/index.en.html").includes("{{VERSION}}"));
    for (const line of f.read("dist/SHA256SUMS").trim().split("\n")) {
        const [hash, name] = line.split("  ");
        assert.equal(createHash("sha256").update(f.read(`dist/${name}`)).digest("hex"), hash);
    }
});

test("versions use season.major.minor consistently for development and stable releases", (t) => {
    assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version, version);
    const f = fixture(t);
    const packageJson = JSON.parse(f.read("package.json"));
    for (const candidate of ["27.0.1", "27.0.2", "27.1.0", "27.1.1", "27.2.0", "28.0.0"]) {
        f.write("fsugg.js", source.replace(/^\/\/ @version\s+\S+/m, `// @version      ${candidate}`));
        f.write("package.json", JSON.stringify({ ...packageJson, version: candidate }));
        const result = f.build({ RELEASE_TAG: `v${candidate}` });
        assert.equal(result.status, 0, result.stderr);
        assert.match(f.read("dist/fsugg.meta.js"), new RegExp(`^// @version\\s+${candidate.replace(/\./g, "\\.")}$`, "m"));
    }
    const newerMajor = f.build({ RELEASE_HISTORY: JSON.stringify([{ tagName: "v28.1.0" }]) });
    assert.notEqual(newerMajor.status, 0);
    assert.match(newerMajor.stderr, /newer stable release/);
});

test("beta channel changes only version and update routing, and ships from the jsDelivr beta channel", (t) => {
    const f = fixture(t);
    const base = "https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta";
    const [season, major, minor] = version.split(".").map(Number);
    const betaVersion = `${season}.${major}.${minor + 1}-beta.7`;
    const result = f.build({ CHANNEL: "beta", BETA_VERSION: betaVersion });
    assert.equal(result.status, 0, result.stderr);
    const betaUser = f.read("dist-beta/fsugg.user.js");
    const before = source.split("\n");
    const after = betaUser.split("\n");
    assert.equal(before.length, after.length);
    assert.deepEqual(
        before.map((line, index) => (line === after[index] ? null : after[index])).filter(Boolean),
        [
            `// @version      ${betaVersion}`,
            `// @downloadURL  ${base}/fsugg.user.js`,
            `// @updateURL    ${base}/fsugg.meta.js`,
            `        const FSU_VERSION = "${betaVersion}";`,
        ],
    );
    const betaMeta = f.read("dist-beta/fsugg.meta.js");
    assert.match(betaMeta, new RegExp(`^// @version\\s+${betaVersion.replace(/\./g, "\\.")}$`, "m"));
    assert.match(betaMeta, /^\/\/ @name\s+FSUGG$/m);
    assert.match(betaMeta, /^\/\/ @namespace\s+https:\/\/github\.com\/st4allen\/fsugg$/m);
    assert.ok(!fs.existsSync(path.join(f.directory, "dist")), "beta build must not write dist/");
    for (const env of [
        { CHANNEL: "beta" },
        { CHANNEL: "beta", BETA_VERSION: `${season}.${major}.${minor}-beta.1` },
        { CHANNEL: "beta", BETA_VERSION: `${season}.${major}.${minor + 1}` },
        { CHANNEL: "nightly", BETA_VERSION: betaVersion },
    ]) {
        assert.notEqual(f.build(env).status, 0, JSON.stringify(env));
    }
});

test("greasy fork mirror strips third-party update routing and ships only the script", (t) => {
    const f = fixture(t);
    const result = f.build({ CHANNEL: "gf" });
    assert.equal(result.status, 0, result.stderr);
    const gfUser = f.read("dist-gf/fsugg.user.js");
    const gfMeta = f.read("dist-gf/fsugg.meta.js");
    for (const text of [gfUser, gfMeta]) {
        assert.doesNotMatch(text, /^\/\/ @updateURL\s+/m);
        assert.doesNotMatch(text, /^\/\/ @downloadURL\s+/m);
    }
    assert.match(gfMeta, /^\/\/ @name\s+FSUGG$/m);
    assert.match(gfMeta, /^\/\/ @namespace\s+https:\/\/github\.com\/st4allen\/fsugg$/m);
    assert.match(gfMeta, new RegExp(`^// @version\\s+${version.replace(/\./g, "\\.")}$`, "m"));
    assert.ok(!fs.existsSync(path.join(f.directory, "dist")), "GF build must not write dist/");
    assert.ok(!fs.existsSync(path.join(f.directory, "dist-beta")), "GF build must not write dist-beta/");
    assert.ok(fs.existsSync(path.join(f.directory, "dist-gf/LICENSE")));
});

test("publishing rejects noncanonical or unsafe season.major.minor versions", (t) => {
    const f = fixture(t);
    const packageJson = JSON.parse(f.read("package.json"));
    for (const candidate of ["27.02", "27.0", "27.0.1.0", "027.0.1", "27.00.1", "27.0.01",
        "27.0.1-beta", "27.-1.0", "9007199254740992.0.0"]) {
        f.write("fsugg.js", source.replace(/^\/\/ @version\s+\S+/m, `// @version      ${candidate}`));
        f.write("package.json", JSON.stringify({ ...packageJson, version: candidate }));
        const result = f.build();
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /season\.major\.minor/);
    }
});

test("installation pages separate languages with reciprocal links and omit the old backup step", () => {
    const chinese = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
    const english = fs.readFileSync(path.join(root, "site/index.en.html"), "utf8");
    assert.match(chinese, /<html lang="zh-CN">/);
    assert.match(english, /<html lang="en">/);
    assert.match(chinese, /href="\.\/index\.en\.html"[^>]*>English<\/a>/);
    assert.match(english, /href="\.\/index\.html"[^>]*>中文<\/a>/);
    assert.doesNotMatch(chinese, /Community-maintained Web App enhancements|Get started|Contribute|备份原脚本设置/);
    assert.doesNotMatch(english, /开始使用|一起改进|back up your old settings/i);
    for (const site of [chinese, english]) {
        assert.match(site, /href="\.\/fsugg\.user\.js"/);
        assert.match(site, /https:\/\/github.com\/st4allen\/fsugg\/issues/);
        assert.match(site, /https:\/\/github.com\/st4allen\/fsugg\/pulls/);
    }
});

test("release rejects tag/version mismatch and deployment of an older stable version", (t) => {
    const f = fixture(t);
    assert.notEqual(f.build({ RELEASE_TAG: "v0.0" }).status, 0);
    const newer = f.build({ RELEASE_HISTORY: JSON.stringify([{ tagName: `v${nextVersion.join(".")}` }]) });
    assert.notEqual(newer.status, 0);
    assert.match(newer.stderr, /newer stable release/);
    assert.equal(f.build({ RELEASE_HISTORY: JSON.stringify([{ tagName: tag }, { tagName: "v0.0" }]) }).status, 0);
});

test("publishing rejects wrong identity, upstream update routing and inconsistent package versions", (t) => {
    const f = fixture(t);
    for (const invalid of [
        source.replace("// @name         FSUGG", "// @name         FSU"),
        source.replace("https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js", "https://update.greasyfork.org/old.meta.js"),
        `${source}\n// data["updateURL"]`,
    ]) {
        f.write("fsugg.js", invalid);
        assert.notEqual(f.build().status, 0);
    }
    f.write("fsugg.js", source);
    const packageJson = JSON.parse(f.read("package.json"));
    packageJson.version = "0.0.0";
    f.write("package.json", JSON.stringify(packageJson));
    assert.notEqual(f.build().status, 0);
});

test("FUT.to configuration is absent and cannot influence script update routing", () => {
    assert.doesNotMatch(source, /api\.fut\.to|@connect\s+fut\.to|data\["updateURL"\]/);
    assert.match(source, /^\/\/ @updateURL\s+https:\/\/cdn\.jsdelivr\.net\/gh\/st4allen\/fsugg@cdn\/stable\/fsugg\.meta\.js$/m);
});

test("README and site installation URLs agree with the userscript metadata", () => {
    for (const filename of ["README.md", "README.en.md"]) {
        const text = fs.readFileSync(path.join(root, filename), "utf8");
        for (const url of [
            "https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js",
            "https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js",
            "https://github.com/st4allen/fsugg/issues",
        ]) assert.ok(text.includes(url), `${filename} missing ${url}`);
        for (const match of text.matchAll(/\]\(\.\/([^#)]+)(?:#[^)]*)?\)/g)) {
            assert.ok(fs.existsSync(path.join(root, match[1])), `${filename} broken link: ${match[1]}`);
        }
    }
    const site = fs.readFileSync(path.join(root, "site/index.html"), "utf8");
    assert.ok(site.includes('href="./fsugg.user.js"'));
    assert.ok(site.includes('href="./fsugg.meta.js"'));
});
