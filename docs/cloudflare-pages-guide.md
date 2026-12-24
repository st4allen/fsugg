# Cloudflare Pages 镜像指南

[文档索引](./index.md) · [正式发布流程](./release-guide.md)

首发只用 GitHub Pages。需要第二个下载地址时，再把 Cloudflare 当作**同版本镜像**，不维护两套独立版本／更新源。

## 最简单：手动上传

1. 完成一次成功的 GitHub 正式发布，确认本地产物来自同一标签，不能上传开发中的 `main` 或过期 `dist/`。需要重建时，在干净的对应标签检出上运行 `npm run build`，不要破坏现有未提交工作。
2. Cloudflare 控制台 → **Workers & Pages** → 创建应用 → 进入 **Pages** → 上传预构建资源／拖放上传（**Direct Upload**）。名称可能调整，注意不是 Workers 应用。
3. 创建项目，上传整个 `dist/` 文件夹或其 ZIP。部署根目录直接包含 `index.html`、`index.en.html`、`fsugg.user.js`、`fsugg.meta.js` 等，不多套一层 `dist/`。
4. 使用控制台给出的实际地址，例如 `https://<项目名>.pages.dev/fsugg.user.js`。名字可能被占用，不预先假定一定为 `fsugg.pages.dev`。
5. 检查网站、安装确认页与版本，确保和 GitHub 正式发布一致，再分享镜像链接。

以后每次 GitHub 正式部署完成后，上传同版产物到这个项目。保持同一生产地址，不把随机预览地址作为长期安装链接；不上传旧版本“回滚”已更新用户。

## 镜像与自动更新的区别

当前安装页使用相对的 `./fsugg.user.js` 安装链接，因此 Cloudflare 页面上的安装按钮也会从 Cloudflare 下载。

但脚本头的 `@updateURL`／`@downloadURL` 固定指向 **jsDelivr CDN**（`cdn` 分支 stable/ 通道）：即使从 Cloudflare 安装，后续自动更新仍走 CDN。静态镜像不自动实现“CDN 不可用时也能更新”。

静态镜像也不会托管原脚本的价格、配置或球员数据 API。详见[第三方服务](./installation-guide.md#第三方服务与隐私)。

## 后续自动同步

初期不需要 Wrangler、Cloudflare API Token 或新工作流。需要节省上传操作时，再在已有正式标签流程中通过 Wrangler 上传**同一份 `dist/`**，保持同一标签驱动两平台。把最小权限令牌存入 GitHub Actions Secrets，不提交到源码。

Direct Upload 项目可以继续使用 Wrangler 自动上传，不需改成 Git 集成。它不能原地切换为 Git 集成项目，需另建项目。

如果选择 Cloudflare Git 集成，基础参数：

| 项目 | 值 |
|---|---|
| 框架 | None |
| Node | 22或更新的受支持版本 |
| 构建命令 | `npm run build` |
| 输出目录 | `dist` |
| 根目录 | FSUGG 仓库根 |

默认生产分支 `main` 每次推送都会部署，**不符合本项目只有正式标签才发布的规则**。先设计发布分支／生产部署限制，再启用；不能把 `npm run build` 成功当作正式发版验证。

## 将 Cloudflare 改为主更新源

仅在确有需要时迁移，需协调：

- 源码 `@updateURL`／`@downloadURL`；
- 构建脚本的固定地址校验；
- 安装页、中英文 README 与相关指南；
- 旧更新源上的过渡版本，使已安装用户能获取新地址。

保持 `@name` 和 `@namespace` 不变。只改网站链接不能迁移已安装用户，也不要直接关闭旧更新源。

参考：[Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [静态站点](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/)。
