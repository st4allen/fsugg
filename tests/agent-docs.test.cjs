const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const skills = ["fsugg-develop-debug", "fsugg-sbc-inventory"];
const files = [
    "AGENTS.md", "README.md", "README.en.md", "docs/index.md",
    "docs/installation-guide.md", "docs/user-guide.md", "docs/contributing-guide.md",
    "docs/release-guide.md", "docs/cloudflare-pages-guide.md",
    "docs/development-guide.md", "CHANGELOG.md", "docs/releases/v27.1.0.md",
    ...skills.map((name) => `.agents/skills/${name}/SKILL.md`),
];

test("every UI change requires native-style desktop and mobile viewport validation", () => {
    const agents = fs.readFileSync(path.join(root, "AGENTS.md"), "utf8");
    const skill = fs.readFileSync(path.join(root, ".agents/skills/fsugg-develop-debug/SKILL.md"), "utf8");
    const guide = fs.readFileSync(path.join(root, "docs/development-guide.md"), "utf8");
    assert.match(agents, /For every UI change, validate desktop and mobile viewport proportions/);
    assert.match(skill, /Every UI change must pass/);
    assert.match(guide, /### 双端 UI 验证（必做）/);
    assert.match(guide, /桌面至少覆盖1280×800和1440×900/);
    assert.match(guide, /320px窄屏/);
    assert.match(guide, /使用实际 viewport/);
    assert.match(guide, /使用当前EA真实CSS、字体/);
    assert.match(guide, /简化CSS或手写控件预览/);
    assert.match(guide, /报告限制，不能宣称移动端端到端已通过/);
});

test("portable agent entry, guide and skills have valid local resource links", () => {
    for (const filename of files) {
        const text = fs.readFileSync(path.join(root, filename), "utf8");
        assert.ok(!text.includes("/Users/"), `${filename} contains a machine-specific path`);
        assert.ok(!text.includes("file:///"), `${filename} contains a local browser URL`);
        for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
            if (/^(https?:|#)/.test(match[1])) continue;
            const target = match[1].split("#")[0];
            assert.ok(!path.isAbsolute(target), `${filename} contains an absolute resource link`);
            assert.ok(fs.existsSync(path.resolve(root, path.dirname(filename), target)),
                `${filename} has a broken resource link: ${target}`);
        }
    }
    for (const filename of ["README.md", "README.en.md"]) {
        const text = fs.readFileSync(path.join(root, filename), "utf8");
        assert.ok(text.includes("./AGENTS.md"));
        assert.ok(text.includes("./docs/development-guide.md"));
        for (const name of skills) assert.ok(text.includes(`./.agents/skills/${name}/SKILL.md`));
    }
});

test("project READMEs stay concise and route how-to topics to canonical guides", () => {
    const guides = [
        "installation-guide.md", "user-guide.md", "contributing-guide.md",
        "release-guide.md", "cloudflare-pages-guide.md", "development-guide.md",
    ];
    for (const filename of ["README.md", "README.en.md"]) {
        const text = fs.readFileSync(path.join(root, filename), "utf8");
        assert.ok(text.split("\n").length <= 85, `${filename} should remain an overview`);
        for (const guide of guides) assert.ok(text.includes(`./docs/${guide}`));
        assert.doesNotMatch(text, /git tag -a|git push origin|Settings → Pages/);
    }
    const index = fs.readFileSync(path.join(root, "docs/index.md"), "utf8");
    for (const guide of guides) assert.ok(index.includes(`./${guide}`));
    for (const filename of ["CHANGELOG.md", "docs/releases/v27.1.0.md"]) {
        const text = fs.readFileSync(path.join(root, filename), "utf8");
        assert.ok(text.includes("release-guide.md"));
        assert.ok(!text.includes("README.md#"));
    }
});

test("skill frontmatter exposes matching portable names and meaningful descriptions", () => {
    for (const name of skills) {
        const text = fs.readFileSync(path.join(root, `.agents/skills/${name}/SKILL.md`), "utf8");
        const header = text.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n/);
        assert.ok(header, `${name} missing frontmatter`);
        assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        assert.ok(name.length <= 64);
        assert.equal(header[1].match(/^name:\s*(.+)$/m)?.[1], name);
        const description = header[1].match(/^description:\s*"(.+)"$/m)?.[1];
        assert.ok(description && description.length <= 1024, `${name} invalid description`);
        assert.match(description, /Use for/i);
        assert.ok(!header[1].includes("tools:"), "Skills must not require harness-specific tool names");
    }
});
