# 如何发布 FSUGG

[文档索引](./index.md) · [贡献与开发](./contributing-guide.md) · [Cloudflare 镜像](./cloudflare-pages-guide.md)

本指南是正式发布的权威流程。所有命令在 **FSUGG 仓库根目录**执行，不在外层 awiki 仓库执行。示例使用首发 **27.1.0**；后续发版须将版本和标签一起替换。

## 最简单的发布路径

**启用一次 GitHub Pages → 准备并验证版本 → 提交到 main → 推版本标签 → 等工作流成功 → 验证安装链接 → 对外发布。**

不需要购买域名、手工上传网站、安装额外 npm 工具或配置个人访问令牌。首发先不做 Cloudflare；后续可上传同一份产物作镜像。

当前开发版27.0.3（预发布），首发计划27.1.0。本文和[发布说明草稿](./releases/v27.1.0.md)不代表已发布；线上状态以实际 GitHub Release、工作流和公开文件为准。

## 版本与产物

### 版本规则

本项目采用 **赛季.主版本.次版本**，不是通常的 major.minor.patch：

| 示例 | 含义 |
|---|---|
| `27.0.1` | FC27 上线前开发版 |
| `27.1.0` | FC27 第一个正式主版本 |
| `27.1.1` | 该主版本的下一次更新 |
| `27.2.0` | 下一主版本 |

源码 `@version`、[package.json](../package.json) 的 `version` 必须相同，标签加 `v` 前缀，例如 `27.1.0`／`27.1.0`／`v27.1.0`。Tampermonkey 使用**脚本头版本**，不是 GitHub Release 标题。

版本必须逐段递增，不复用或降低已经公开的版本。开发时不推 `v*` 标签：**当前工作流对所有 `v*` 标签都发布并部署，不会自动把27.0.x当作预发布。** 内测可手动安装本地产物，不走正式标签。

### 三个 JS 文件

| 文件 | 内容和维护方式 |
|---|---|
| [fsugg.js](../fsugg.js) | 唯一源码；在这里修改业务和元数据 |
| `dist/fsugg.user.js` | 与源码内容完全相同的安装文件，标准用户脚本后缀 |
| `dist/fsugg.meta.js` | 只有元数据头，用于轻量检查版本，没有功能代码 |

`npm run build` 不打包、不压缩业务源码，只校验并生成上述文件、双语安装页、许可、`.nojekyll` 和 `SHA256SUMS`。不手工修改／提交 `dist/`。

独立 `meta.js` 不是所有用户脚本的必需品，更新地址也可以指向完整脚本。但当前配置已使用独立元数据，生成它没有额外维护成本；不要删除文件却保留指向它的 `@updateURL`。

## 1. 一次性启用 GitHub Pages

1. 确认独立仓库是 [st4allen/fsugg](https://github.com/st4allen/fsugg)，且源码、测试、站点、许可、构建脚本和[发布工作流](../.github/workflows/release.yml)已推到 `main`。
2. 打开 **[Settings → Pages](https://github.com/st4allen/fsugg/settings/pages)**。
3. 在 **Build and deployment → Source** 选择 **GitHub Actions**，不要选择 **Deploy from a branch**，也不需套用新模板。
4. 在 **Settings → Actions → General** 确认所需 Actions 被允许。组织策略若限制工作流的写权限，请管理员允许；不需要用个人令牌绕过。
5. 如果 **Settings → Environments → github-pages** 限制可部署引用，允许正式 `v*` 标签。若启用部署审批，发布时需有人批准。

这一步只是启用托管，**不会自动上线网站**。普通推送 `main` 只运行 CI；下一次正式标签才运行发布部署。

默认站点为 <https://st4allen.github.io/fsugg/>，无需域名或 CNAME。若看不到设置，检查仓库管理权限和 GitHub 套餐／仓库可见性是否支持 Pages。

可选进阶设置：保护 `main`，要求 PR 与 `Validate`，禁止强推；保护 `v*` 标签，限制创建者。它们不是首次托管的前提，但即使未配置，也不要移动／删除已发布标签。

## 2. 准备本次版本

1. 检查工作区与分支，不混入无关改动：

   ```bash
   git status --short
   git branch --show-current
   ```

   如有未提交工作，先妥善保存或明确提交；不要为发版执行 reset／强制切换。

2. 在干净工作区同步 `main`：

   ```bash
   git switch main
   git pull --ff-only
   ```

3. 合并确定上线的功能，把 [fsugg.js](../fsugg.js) 的 `@version` 和 [package.json](../package.json) 的 `version` 同时改为 `27.1.0`。保留 `@name`／`@namespace` 和当前更新域名，不随版本变化改身份。
4. 整理 [CHANGELOG](../CHANGELOG.md)：开发中追加到 `Unreleased`；本次发版时移到带**实际日期**的版本标题，保留新的空 `Unreleased`。首发以 FSU26.09 为基线，后续只记录相对上一版的变化。
5. 准备[发布说明](./releases/v27.1.0.md)：用户亮点、修复、已知问题、升级注意事项；不写未完成或仅 mock 验证的功能为已成功。
6. 版本或概览变化时同步两份 README／相关指南。不要更改生成目录里的版本。

## 3. 本地验证与安装验收

```bash
npm run validate
```

需要 Node.js 22+，当前无需 `npm install`。必须看到语法、**全套测试**和构建都成功；构建成功不等于全套验证成功。

历史检查曾有首页文案断言不一致的失败。正式发版时检查当次结果并解决阻断，不绕过失败；不要将本文的历史记录视为当前测试状态。

然后用生成的 `dist/fsugg.user.js` 在 Tampermonkey 安装并完整刷新，至少检查：

- 实际脚本版本、依赖加载和首页设置入口；
- 保存设置／锁卡及排除规则，普通与积分设置同步；
- SBC 列表快捷入口、要求加载失败提示与重试；
- 组合包筛选、排序、开关及返回页面；
- 进化页面进入／退出、转会列表渲染。

区分 Node、原生隔离模块和完整安装验证，记录未覆盖范围。**不要为验收执行真实拍卖、球员移动或 SBC 提交**；填充／保存真实草稿也需明确授权。仅注入源码模块不算完整安装验收。

可在本地检查完整产物：

```bash
(cd dist && shasum -a 256 -c SHA256SUMS)
```

## 4. 提交版本并等待 main CI

在编辑器或 `git add` 中明确选择本次文件，检查暂存区再提交；不要盲目 `git add .` 混入用户材料、凭据或无关工作。以下命令假定需要发布的文件已经选择暂存：

```bash
git diff --cached --stat
git diff --cached --check
git commit -m "Release FSUGG 27.1.0"
git push origin main
```

打开 [GitHub Actions](https://github.com/st4allen/fsugg/actions)，确认 **CI → Validate** 在该提交上成功。然后确认本地 HEAD 就是待发布提交且工作区干净：

```bash
git status --short
git log -1 --oneline
```

`git status --short` 应无输出。若本地代码又变了或远端有新提交，重新确认要发布的提交与验证结果，不直接打标签。

## 5. 创建并推送正式标签

**推送标签就是发布触发器，执行前确认版本、提交、CI 和 Pages 设置。**

```bash
git tag -a v27.1.0 -m "FSUGG 27.1.0"
git push origin v27.1.0
```

标签已经存在时先检查原因，不用 `-f` 覆盖。此流程不需要先在 GitHub 手动创建 Release；否则容易形成重复操作。

## 6. 观察工作流并编辑 Release

在 [Actions](https://github.com/st4allen/fsugg/actions) 打开对应标签的 **Release and Pages**：

1. **Validate and release**：验证标签匹配源码版本、提交属于 `main`、全套检查成功，检查最近100个正式 Release 防止低版本覆盖，配置 Pages。
2. 创建 GitHub Release，上传 `fsugg.user.js`、`fsugg.meta.js`、`LICENSE`、`SHA256SUMS`，再上传完整站点产物。
3. **Deploy stable Pages**：将同一份产物部署到 `github-pages`；有审批时批准。

两个任务都成功才算部署完成。使用工作流自身的受限 `GITHUB_TOKEN`，无需额外个人访问令牌。

进入 [Releases](https://github.com/st4allen/fsugg/releases)，编辑本次正文：把自动生成的提交列表换成发布说明的用户版内容，必要时附英文摘要。**当前工作流不会自动读取本地发布说明文件**；不要复制“草稿”声明或内部检查清单。

## 7. 验证公开安装与更新

检查：

- [安装首页](https://st4allen.github.io/fsugg/)和英文页正常（Pages 备用镜像）；
- CDN [完整脚本](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js)与[元数据](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js)不是 HTML 错误页；
- 两份头部 `@version` 与发布版本一致；
- 已启用 Tampermonkey 的浏览器点击安装链接，能进入安装确认页并显示正确身份／版本；
- 安装后完整刷新，执行上面的关键验收。

命令行检查示例，不修改仓库文件：

```bash
release_check_dir=$(mktemp -d)
curl -fL https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js -o "$release_check_dir/fsugg.user.js"
curl -fL https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js -o "$release_check_dir/fsugg.meta.js"
node --check "$release_check_dir/fsugg.user.js"
grep '^// @version' "$release_check_dir/fsugg.user.js" "$release_check_dir/fsugg.meta.js"
```

任一命令失败先停止，不继续宣布成功。目视确认版本为27.1.0；如本地 `dist/` 仍来自**同一已发布提交**，可进一步：

```bash
cmp dist/fsugg.user.js "$release_check_dir/fsugg.user.js"
cmp dist/fsugg.meta.js "$release_check_dir/fsugg.meta.js"
rm "$release_check_dir/fsugg.user.js" "$release_check_dir/fsugg.meta.js"
rmdir "$release_check_dir"
```

比较应无输出且成功。清理只删除这两个测试文件和新建空目录。Release 附件的 `SHA256SUMS` 也包含站点文件，只有四个附件时不能对缺失站点文件直接执行整表校验。

首次发布没有旧的独立版本时，先验收首次安装；第二次发版再用上一版安装记录验证手动“检查更新”、设置保留与页面行为。旧27.02版本的迁移见[安装指南](./installation-guide.md#旧版本迁移)。

## 8. 宣传与下一次发布

公开文件与安装验收通过后，分享唯一稳定安装链接：

**<https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js>**

可同时附[安装首页](https://st4allen.github.io/fsugg/)、项目链接、版本亮点、账户风险与 Issue 入口，不把 `main` 原始源码或临时预览地址作为稳定安装源。

下一次例如27.1.1，重复步骤2–8，安装链接保持不变。Tampermonkey 按自身更新设置检查版本，CDN 分支缓存最长约 12 小时，不承诺立刻更新全部用户。

## Beta 内测通道

推送到 `main` 时 CI 的 **Beta build** 任务自动构建并覆盖固定 prerelease `beta`，不打扰正式用户；正式标签发布流程不受影响。

- **版本号**：在当前正式版本次版本号上加 1，后缀 `-beta.<Actions 运行号>`，例如正式版 `27.0.8` 对应 `27.0.9-beta.14`。`@name`／`@namespace` 与正式版相同，不会出现双实例。
- **安装链接**（jsDelivr CDN 托管，响应为 `application/javascript`，Tampermonkey 可识别并弹安装窗）：<https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta/fsugg.user.js>；Pages `beta/` 子目录与 release 附件为兜底。
- **更新链路**：脚本 `@updateURL`／`@downloadURL` 指向 CDN beta 通道 `https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta/...`。TM 更新走扩展内部请求拉取；release 附件链接只作兜底，点开只会下载，不能当安装链接。
- **通道隔离**：Pages 站点根目录保持线上正式版镜像，beta 产物只发布到 CDN `beta/` 与 Pages `beta/`；正式版用户的 `@updateURL` 指向 CDN 正式版 meta，收不到 beta。已装 beta 的用户后续自动收新版 beta；切换频道需重装一次（同身份，`GM_*` 存储保留）。
- **工作流**：`ci.yml` 的 `beta` 任务构建 `dist-beta/`，上传 prerelease，把 beta 副本推到 `cdn` 分支 `beta/` 并清 CDN 缓存，再镜像到 Pages `beta/`；`deploy-beta-pages` 任务负责部署。产物由 `scripts/build.mjs` 的 `CHANNEL=beta` 分支生成，只改版本号、三条更新路由和运行时常量。

## Greasy Fork 渠道

油叉（Greasy Fork）作为独立分发渠道，不参与 jsDelivr 自动更新链。

- **构建产物**：发版时 `release.yml` 的 **Build Greasy Fork mirror** 步骤以 `CHANNEL=gf` 构建 `dist-gf/`，脚本头剥离 `@updateURL`／`@downloadURL`，并随 stable 一起回写 `cdn` 分支 `gf/` 子目录。从油叉安装的用户由油叉自身安装源负责更新，不再回拉 jsDelivr。
- **后台绑定（首次上架一次性配置）**：在脚本管理后台把代码同步来源（Source code URL）填
  <https://raw.githubusercontent.com/st4allen/fsugg/cdn/gf/fsugg.user.js>，同步类型选 **webhook**（仓库 push 触发，最即时）；后台未开放 webhook 时选 **automatic**（油叉定时轮询）。
- **后续更新**：只要正式标签发布并回写 `cdn` 分支，油叉按绑定源拉到更高版本号即自动生成新版本，无需在 CI 里调用油叉接口。
- **描述**：油叉详情描述在后台填写；脚本头 `@description` 为列表简介，三通道共用。
- 油叉在大陆网络不可直连，后台绑定与首次验收需在本机浏览器完成；同步源是 raw 仓库地址，油叉服务器在海外拉取不受影响。

## 失败恢复与回滚

| 情况 | 处理 |
|---|---|
| 本地／main CI 失败 | 修复并重新验证，不推标签绕过 |
| 标签与源码版本不符，或提交不属于 main | 检查发布提交；修复代码并准备新版本／标签，不移动已公开标签 |
| Pages 未启用／标签部署被拒绝 | 修正设置或 Environment 规则，确认无更新版本后重跑失败工作流 |
| Release 已创建，部署失败 | 修正配置后重跑；工作流支持上传到已有 Release，不删除标签 |
| 已有更新版本上线 | 不重跑较旧版本部署；工作流的历史检查是保护，不是绕过它的理由 |
| 严重功能回归 | 将修复或回滚后的代码发布成**更高版本**，不要期待 Tampermonkey 自动降级 |
| 文件仍是旧版本 | 检查对应任务／公开元数据、缓存与实际安装版本，再判断是否完成 |

代码变化需要新提交／新版本；重跑旧标签不会读取新的 `main`。不要手工覆盖历史附件或低版本文件冒充修复。

需要第二托管平台时，参见[Cloudflare 镜像指南](./cloudflare-pages-guide.md)。域名迁移必须协调元数据、构建校验、安装页、文档及旧用户更新链路，不能只改 README。

参考：[GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。
