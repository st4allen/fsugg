# 安装与更新 FSUGG

[文档索引](./index.md) · [功能使用](./user-guide.md)

## 首次安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)，按其浏览器说明允许用户脚本运行。
2. 如使用过 FSU／FSUGG，先备份配置和锁定球员数据，再禁用其他 FSU 变体；不要同时运行。
3. 点击[完整脚本安装链接](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js)，确认名称为 **FSUGG**、发布者为 st4allen／FSUGG contributors，并检查权限。
4. 在 Tampermonkey 安装确认页确认安装；链接不会未经确认安装。
5. 打开或刷新 [EA Web App](https://www.ea.com/ea-sports-fc/ultimate-team/web-app/)，检查加载提示与“插件配置”，确认锁卡、排除规则后再操作球员。

安装链接走 jsDelivr CDN，首次正式发布并同步到 `cdn` 分支后才可用。不可用时，从 [GitHub Releases](https://github.com/st4allen/fsugg/releases) 获取已发布版本的 `fsugg.user.js` 附件，Pages 站点为备用镜像。GitHub、CDN、Pages 和第三方服务的网络可达性不保证。

## 旧版本迁移

- 独立身份是 `@name FSUGG` + `@namespace https://github.com/st4allen/fsugg`。旧 FSU 的 `GM_*` 存储不会自动迁移。
- 重新配置并核对锁定／排除球员；不要先删除唯一的备份。
- 旧开发版27.02可能被更新器判为高于新的27.0.1／27.1.0编号。此类用户应手动安装新版一次，再检查后续更新；不要为此改脚本身份。
- 积分评分上限及旧87+保护迁移规则见[功能指南](./user-guide.md#积分求解与评分上限)。

## 自动更新

| 用途 | 地址 |
|---|---|
| 完整安装脚本／`@downloadURL` | <https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js> |
| 版本元数据／`@updateURL` | <https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js> |
| 发布记录 | <https://github.com/st4allen/fsugg/releases> |

Tampermonkey 按自身设置检查元数据，发现更高版本后获取完整脚本。也可在扩展中手动“检查更新”；CDN 分支缓存最长约 12 小时，不是上线后立即更新所有用户。

只有正式标签发布会同步到 CDN 正式通道，合并 PR 不会立即更新用户脚本。不再使用原作者的 Greasy Fork 更新源，也不接受第三方业务配置中的脚本更新地址。

### Beta 内测版

内测安装链：<https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta/fsugg.user.js>（jsDelivr CDN 托管，可直接触发 Tampermonkey 安装；Pages `beta/` 子目录与 release 附件为兜底）。beta 与正式版同身份，装好后按 beta 更新链自动迭代；release 附件下载链接只作更新兜底，不要当作安装入口发给别人，它点开只会下载文件。

## 常见问题

### 链接只显示代码或下载文件

检查 Tampermonkey 是否启用、用户脚本权限是否符合扩展提示。仍不能触发安装时，在 Tampermonkey 新建脚本，将下载文件的**完整内容**粘贴并保存；仍需核对元数据和权限。

### 页面没有脚本提示或功能

确认脚本已启用、访问 EA Web App、其他 FSU 变体已禁用，然后完整刷新。不要反复向同一页面注入完整脚本，它会重复安装 hook、事件和计时器。

### 更新后异常

先检查实际安装版本与公开元数据版本是否一致，核对配置和排除规则。价格未知、库存加载失败或提交状态不明时，不要重复执行资产操作。

提交成功但快捷入口刷新失败，应先刷新并确认 EA 挑战状态，不要再提交一次。SBC 进入失败可返回重试；不把原生导航错误当作空挑战继续操作。

## 第三方服务与隐私

- FSUGG 非 EA 官方项目，不保证避免账户处罚。拍卖、球员移动、SBC 提交会影响真实资产。
- 当前保留 `@connect *` 和既有第三方集成，不是最小权限审计后的版本。
- 已删除 `api.fut.to` 访问及依赖功能。价格、模拟开包等功能仍可能依赖 FUT.GG、FUTBIN、`futcd.com`、`futnext.com`；这不是完全离线版本，部分旧地址可能失效。
- Lodash 使用两个既有外部 `@require` 地址，它们不是可靠的故障回退机制；依赖加载也可能受网络影响。
- 发布域名只托管脚本和安装页，不托管上述业务 API，不应把它们的地址盲目替换为 Pages。
- 向 [Issues](https://github.com/st4allen/fsugg/issues) 反馈时提供版本、浏览器、操作路径和脱敏错误；不要提供账户凭据、Cookie、会话令牌、未脱敏截图或完整原始日志。
