import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Script } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));

// CHANNEL=stable -> tagged stable builds, existing behaviour, dist/
// CHANNEL=beta   -> prerelease builds from main, beta update/download URLs, dist-beta/
// CHANNEL=gf     -> Greasy Fork mirror, strips third-party update routing so
//                   installs from GF follow the GF install source, dist-gf/
const channel = (process.env.CHANNEL ?? "stable").trim().toLowerCase();
if (channel !== "stable" && channel !== "beta" && channel !== "gf") throw new Error(`Unknown CHANNEL: ${channel}`);
// jsDelivr serves files committed to the `cdn` branch (stable/ and beta/ subdirs).
// Release assets and Pages remain mirrors/fallbacks; the userscript self-update
// routing below points at the CDN channel.
const CDN_BASE = "https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn";
const CDN_STABLE_META = `${CDN_BASE}/stable/fsugg.meta.js`;
const CDN_STABLE_USER = `${CDN_BASE}/stable/fsugg.user.js`;
const CDN_BETA_META = `${CDN_BASE}/beta/fsugg.meta.js`;
const CDN_BETA_USER = `${CDN_BASE}/beta/fsugg.user.js`;

const source = await readFile(resolve(root, "fsugg.js"), "utf8");
new Script(source, { filename: "fsugg.js" });
const readHeader = (text) =>
    text.match(/^\/\/ ==UserScript==\r?\n[\s\S]*?^\/\/ ==\/UserScript==\r?$/m)?.[0];
const parseMetadata = (text) => {
    const result = new Map();
    for (const match of text.matchAll(/^\/\/\s+@(\S+)\s+(.+)$/gm)) {
        const values = result.get(match[1]) ?? [];
        values.push(match[2].trim());
        result.set(match[1], values);
    }
    return result;
};
const single = (map, key) => {
    const values = map.get(key);
    return values?.length === 1 ? values[0] : undefined;
};

const header = readHeader(source);
if (!header || !source.startsWith(header)) throw new Error("Missing userscript metadata header");

const metadata = parseMetadata(header);
const expected = {
    name: "FSUGG",
    namespace: "https://github.com/st4allen/fsugg",
    homepageURL: "https://github.com/st4allen/fsugg",
    supportURL: "https://github.com/st4allen/fsugg/issues",
    source: "https://github.com/st4allen/fsugg",
    updateURL: CDN_STABLE_META,
    downloadURL: CDN_STABLE_USER,
    license: "MIT",
};
for (const [key, value] of Object.entries(expected)) {
    const values = metadata.get(key);
    if (values?.length !== 1 || values[0] !== value) throw new Error(`Invalid @${key}: expected ${value}`);
}
const versions = metadata.get("version");
if (versions?.length !== 1 || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(versions[0])
    || versions[0].split(".").some((part) => !Number.isSafeInteger(Number(part)))) {
    throw new Error("Expected one canonical season.major.minor @version with safe integer components");
}
const version = versions[0];
const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const versionParts = version.split(".").map(Number);
if (packageJson.version !== version) throw new Error("package.json version must exactly match @version");
if (process.env.RELEASE_TAG && process.env.RELEASE_TAG !== `v${version}`) {
    throw new Error(`Release tag must be v${version}, received ${process.env.RELEASE_TAG}`);
}
if (process.env.RELEASE_HISTORY) {
    for (const { tagName } of JSON.parse(process.env.RELEASE_HISTORY)) {
        if (!/^v\d+(?:\.\d+)+$/.test(tagName)) continue;
        const previous = tagName.slice(1).split(".").map(Number);
        for (let index = 0; index < Math.max(previous.length, versionParts.length); index++) {
            const difference = (previous[index] ?? 0) - (versionParts[index] ?? 0);
            if (difference > 0) throw new Error(`Refusing to replace newer stable release ${tagName}`);
            if (difference < 0) break;
        }
    }
}
if (/update\.greasyfork\.org/.test(source) || /data\["updateURL"\]/.test(source)) {
    throw new Error("Upstream script update routing must not be present");
}

// Beta builds rewrite exactly three metadata lines plus the runtime version constant,
// then ship from the jsDelivr CDN beta channel so the channel can self-update.
// The GF mirror strips the third-party update/download URL so installs from
// Greasy Fork follow the GF install source instead of the jsDelivr channel.
let outputSource = source;
let outputVersion = version;
const outputDirectory = channel === "beta" ? "dist-beta" : channel === "gf" ? "dist-gf" : "dist";
if (channel === "beta") {
    const betaVersion = (process.env.BETA_VERSION ?? "").trim();
    const betaMatch = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-beta\.([1-9]\d*)$/.exec(betaVersion);
    if (!betaMatch) throw new Error("CHANNEL=beta requires BETA_VERSION such as 27.0.9-beta.1");
    const [season, major, minor] = versionParts;
    if (Number(betaMatch[1]) !== season || Number(betaMatch[2]) !== major
        || Number(betaMatch[3]) !== minor + 1) {
        throw new Error(
            `BETA_VERSION must be ${season}.${major}.${minor + 1}-beta.N, received ${betaVersion}`);
    }
    outputVersion = betaVersion;
    outputSource = source
        .replace(/^(\/\/ @version\s+)\S+$/m, `$1${betaVersion}`)
        .replace(/^(\/\/ @updateURL\s+)\S+$/m, `$1${CDN_BETA_META}`)
        .replace(/^(\/\/ @downloadURL\s+)\S+$/m, `$1${CDN_BETA_USER}`)
        .replace(`const FSU_VERSION = "${version}";`, `const FSU_VERSION = "${betaVersion}";`);
    new Script(outputSource, { filename: "fsugg.user.js" });
    const betaHeader = readHeader(outputSource);
    const betaMetadata = parseMetadata(betaHeader);
    if (single(betaMetadata, "version") !== betaVersion) throw new Error("Beta @version rewrite failed");
    if (single(betaMetadata, "updateURL") !== CDN_BETA_META) {
        throw new Error("Beta @updateURL rewrite failed");
    }
    if (single(betaMetadata, "downloadURL") !== CDN_BETA_USER) {
        throw new Error("Beta @downloadURL rewrite failed");
    }
    for (const key of ["name", "namespace", "match", "require", "grant", "connect"]) {
        if (JSON.stringify(betaMetadata.get(key)) !== JSON.stringify(metadata.get(key))) {
            throw new Error(`Beta build must not change @${key}`);
        }
    }
    if (!outputSource.includes(`const FSU_VERSION = "${betaVersion}";`)) {
        throw new Error("Beta FSU_VERSION rewrite failed");
    }
}
if (channel === "gf") {
    outputSource = source
        .replace(/^\/\/ @updateURL\s+.*\r?\n/m, "")
        .replace(/^\/\/ @downloadURL\s+.*\r?\n/m, "");
    new Script(outputSource, { filename: "fsugg.user.js" });
    const gfHeader = readHeader(outputSource);
    const gfMetadata = parseMetadata(gfHeader);
    if (gfMetadata.get("updateURL") || gfMetadata.get("downloadURL")) {
        throw new Error("GF build must not carry a third-party update/download URL");
    }
    for (const key of ["name", "namespace", "version", "match", "require", "grant", "connect"]) {
        if (JSON.stringify(gfMetadata.get(key)) !== JSON.stringify(metadata.get(key))) {
            throw new Error(`GF build must not change @${key}`);
        }
    }
}

const outputHeader = readHeader(outputSource);
const license = await readFile(resolve(root, "LICENSE"), "utf8");
const files = new Map();
if (channel === "beta" || channel === "gf") {
    files.set("fsugg.user.js", outputSource);
    files.set("fsugg.meta.js", `${outputHeader}\n`);
    files.set("LICENSE", license);
} else {
    const site = await readFile(resolve(root, "site/index.html"), "utf8");
    if (!site.includes("{{VERSION}}")) throw new Error("Missing site version placeholder");
    const englishSite = await readFile(resolve(root, "site/index.en.html"), "utf8");
    if (!englishSite.includes("{{VERSION}}")) throw new Error("Missing English site version placeholder");
    files.set("fsugg.user.js", outputSource);
    files.set("fsugg.meta.js", `${outputHeader}\n`);
    files.set("index.html", site.replaceAll("{{VERSION}}", version));
    files.set("index.en.html", englishSite.replaceAll("{{VERSION}}", version));
    files.set("LICENSE", license);
    files.set(".nojekyll", "");
}
const checksums = [...files].map(([name, content]) =>
    `${createHash("sha256").update(content).digest("hex")}  ${name}`).join("\n");
files.set("SHA256SUMS", `${checksums}\n`);
const output = resolve(root, outputDirectory);
await mkdir(output, { recursive: true });
for (const [name, content] of files) await writeFile(resolve(output, name), content);
console.log(`Built FSUGG ${outputVersion} (${channel}): ${output}`);
