import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Script } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = await readFile(resolve(root, "fsugg.js"), "utf8");
new Script(source, { filename: "fsugg.js" });
const header = source.match(/^\/\/ ==UserScript==\r?\n[\s\S]*?^\/\/ ==\/UserScript==\r?$/m)?.[0];
if (!header || !source.startsWith(header)) throw new Error("Missing userscript metadata header");

const metadata = new Map();
for (const match of header.matchAll(/^\/\/\s+@(\S+)\s+(.+)$/gm)) {
    const values = metadata.get(match[1]) ?? [];
    values.push(match[2].trim());
    metadata.set(match[1], values);
}
const expected = {
    name: "FSUGG",
    namespace: "https://github.com/st4allen/fsugg",
    homepageURL: "https://github.com/st4allen/fsugg",
    supportURL: "https://github.com/st4allen/fsugg/issues",
    source: "https://github.com/st4allen/fsugg",
    updateURL: "https://st4allen.github.io/fsugg/fsugg.meta.js",
    downloadURL: "https://st4allen.github.io/fsugg/fsugg.user.js",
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
const site = await readFile(resolve(root, "site/index.html"), "utf8");
if (!site.includes("{{VERSION}}")) throw new Error("Missing site version placeholder");
const englishSite = await readFile(resolve(root, "site/index.en.html"), "utf8");
if (!englishSite.includes("{{VERSION}}")) throw new Error("Missing English site version placeholder");
const license = await readFile(resolve(root, "LICENSE"), "utf8");
const files = new Map([
    ["fsugg.user.js", source],
    ["fsugg.meta.js", `${header}\n`],
    ["index.html", site.replaceAll("{{VERSION}}", version)],
    ["index.en.html", englishSite.replaceAll("{{VERSION}}", version)],
    ["LICENSE", license],
    [".nojekyll", ""],
]);
const checksums = [...files].map(([name, content]) =>
    `${createHash("sha256").update(content).digest("hex")}  ${name}`).join("\n");
files.set("SHA256SUMS", `${checksums}\n`);
const output = resolve(root, "dist");
await mkdir(output, { recursive: true });
for (const [name, content] of files) await writeFile(resolve(output, name), content);
console.log(`Built FSUGG ${version}: ${output}`);
