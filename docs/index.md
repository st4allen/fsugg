# FSUGG 文档

[项目首页](../README.md) · [English overview](../README.en.md) · [更新记录](../CHANGELOG.md)

每个主题维护一份权威指南；README 只保留项目概览与快速安装。详细指南目前使用中文。

## 用户

- [安装与更新](./installation-guide.md)：安装、旧版本迁移、排障、第三方服务与隐私。
- [功能使用](./user-guide.md)：SBC 设置与快捷完成、转会、组合包筛选。

## 贡献者

- [贡献与本地开发](./contributing-guide.md)：环境、验证、Issue、PR 和维护者审查。
- [开发与接手](./development-guide.md)：架构、调试经验、原生契约与 AI 接手。
- [EA Web App DOM 清单](./ea-webapp-dom-map.md)：各视图选择器、列表模式与注入锚点，2026-12-23 基线。

## 维护者

- [如何发布](./release-guide.md)：首次启用 GitHub Pages、版本与标签、发布验收、失败恢复。
- [Cloudflare Pages 镜像](./cloudflare-pages-guide.md)：手动部署同一版本，后续自动同步边界。
- [27.1.1 发布说明](./releases/v27.1.1.md)：用户版发布正文。

## 技术分析

- [金币流失反馈排查（27.1.3）](./analysis/27.1.3-coins-loss-investigation.md)：源码枚举所有金币 / 球员卡变动路径，定位唯一真实支出方向与保护缺口。
