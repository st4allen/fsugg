# FSUGG

基于 FSU 的 **EA SPORTS FC 27 Web App 社区维护版用户脚本**，通过 Tampermonkey 提供 SBC、转会、进化和组合包界面增强。

[English](./README.en.md) · [安装](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js) · [更新记录](./CHANGELOG.md) · [发布版本](https://github.com/st4allen/fsugg/releases) · [问题反馈](https://github.com/st4allen/fsugg/issues)

[![CI](https://github.com/st4allen/fsugg/actions/workflows/ci.yml/badge.svg)](https://github.com/st4allen/fsugg/actions/workflows/ci.yml)

## 主要功能

- **SBC**：评分阵容补全、拼图库存求解、积分求解与最近快捷入口、基础／每日升级快捷完成；重复挑战可按设定轮次自动再来，可选自动开奖励包，遇错即停。
- **球员保护**：锁卡与排除规则、当前阵容球员排除、普通／积分 SBC 独立评分上限。
- **转会**：列表价格展示、低价填表、直接快速拍卖与成功价格提示。
- **组合包**：按完整包名、数量和可交易状态筛选，排序／刷新后保留选择，默认开启。
- **自动开包**：选择已拥有的包和数量，自动分配物品，容量不足／遇错停止，汇总球员评分与去处。
- **进化与界面**：进化页面兼容、弹窗生命周期修复、统一设置入口。

## 快速安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/)，按扩展提示允许用户脚本运行。
2. 禁用其他 FSU 变体，点击 **[安装 FSUGG](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js)**，核对名称、发布者与权限后确认。
3. 刷新 [EA Web App](https://www.ea.com/ea-sports-fc/ultimate-team/web-app/)，检查脚本加载提示和配置。

> 安装链接走 jsDelivr CDN，首次正式发布并同步到 `cdn` 分支后才可用；不可用时可从 [GitHub Releases](https://github.com/st4allen/fsugg/releases) 下载安装文件，Pages 站点为备用镜像。旧 FSU 的设置不会自动迁移，请保留备份并重新确认锁卡／排除规则。

完整安装、迁移与排障见[安装指南](./docs/installation-guide.md)。Tampermonkey 使用[版本元数据](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js)检查更新；只有正式标签发布会同步到 CDN 正式通道，合并 PR 不会立即更新用户脚本。

## 项目状态与风险

当前正式版 **27.1.1**；beta 预发布通道仅用于后续验证，不随正式版下发。

- 本项目**非 EA 官方项目**，与 EA、FUT.GG、FUTBIN 等无隶属关系，不承诺避免账户处罚。
- 拍卖、球员移动和 SBC 提交影响真实资产；操作前检查球员及设置，不为调试执行真实交易或提交。
- EA 更新和第三方数据／依赖服务可能导致功能失效；复杂求解不保证全局最优，未知价格不应当作零。
- 当前保留广泛网络权限（包括 `@connect *`），不是最小权限审计后的版本。

服务依赖、数据与反馈注意事项见[安装指南](./docs/installation-guide.md#第三方服务与隐私)。

## 文档

| 文档 | 内容 |
|---|---|
| [文档索引](./docs/index.md) | 按用户／贡献者／维护者选择入口 |
| [安装指南](./docs/installation-guide.md) | 安装、更新、旧版本迁移与排障 |
| [功能使用指南](./docs/user-guide.md) | SBC 设置、快捷完成、转会与组合包 |
| [贡献与本地开发](./docs/contributing-guide.md) | 开发环境、验证、Issue／PR 与审查 |
| [如何发布](./docs/release-guide.md) | Pages 一次性设置、版本、标签、上线检查与回滚 |
| [Cloudflare 镜像](./docs/cloudflare-pages-guide.md) | 同版本产物上传及更新源边界 |
| [开发与接手指南](./docs/development-guide.md) | 架构、源码定位、调试经验与 AI 接手 |
| [金币流失排查分析](./docs/analysis/27.1.3-coins-loss-investigation.md) | 源码枚举金币／球员卡变动路径，定位支出方向与缺口 |

## 参与贡献

欢迎反馈问题、贡献测试、翻译和小型兼容修复。请先阅读[贡献指南](./docs/contributing-guide.md)，提交脱敏的复现步骤；不要公开 Cookie、令牌或账户信息。

AI 开发入口：[AGENTS.md](./AGENTS.md)。任务技能：[开发／调试](./.agents/skills/fsugg-develop-debug/SKILL.md) · [库存 SBC 操作](./.agents/skills/fsugg-sbc-inventory/SKILL.md)。

## 致谢与许可

基于 **Futcd_kcka 的 FSU**，保留原作者归属，使用 [MIT License](./LICENSE)。感谢原作者与社区贡献者。FSUGG 的维护与更新渠道独立于原 FSU；第三方服务、品牌与数据权利属于各自权利人。
