# 贡献与本地开发

[文档索引](./index.md) · [开发与接手](./development-guide.md) · [发布指南](./release-guide.md)

## 环境与命令

需要 **Node.js 22+**。目前没有 npm 第三方开发依赖，无需 `npm install`。

```bash
git clone https://github.com/st4allen/fsugg.git
cd fsugg
npm run validate
```

| 命令 | 作用 |
|---|---|
| `npm run check` | 源码语法检查 |
| `npm test` | 全套 Node 回归 |
| `node --test tests/quick-sbc.test.cjs` | 示例：聚焦某个功能的测试 |
| `npm run build` | 校验元数据，生成安装文件与静态站点 |
| `npm run validate` | 按顺序运行语法、测试、构建，任一步失败即停止 |

## 目录与开发方式

| 路径 | 用途 |
|---|---|
| [fsugg.js](../fsugg.js) | 唯一用户脚本源码，在这里改功能 |
| [tests/](../tests/) | 提取实际源码函数的 Node 测试 |
| [scripts/build.mjs](../scripts/build.mjs) | 元数据、版本、更新源与发布产物校验 |
| [site/](../site/) | 无框架、无第三方运行时的双语安装页 |
| [CI](../.github/workflows/ci.yml) | PR／main 的检查与预览产物 |
| [Release and Pages](../.github/workflows/release.yml) | 正式标签发布与部署 |

保持单文件开发；不需为增加功能重构整个脚本。`dist/` 是忽略提交的生成目录，不手工修改。安装文件、元数据和版本策略见[发布指南](./release-guide.md#版本与产物)。

先运行最小相关测试，再执行全套验证。修改用户行为时更新[功能指南](./user-guide.md)；更改项目概览才同步两份 README。长期调试经验更新[开发指南](./development-guide.md)的现有章节，不创建重复会话笔记。

## 浏览器验证

明确区分三层证据：

1. **Node／VM 测试**：函数与分支回归，不证明 EA 当前实现。
2. **原生 EA 隔离验证**：真实原生控件／数据，不证明 Tampermonkey 注入、GM 存储和完整安装行为。
3. **完整 Tampermonkey 安装验证**：注入、依赖、配置和页面路径；未覆盖场景仍需说明。

缺少某层时如实报告，不把“不报错”当作功能成功。不要为测试执行真实交易、球员移动或 SBC 提交；填充／保存真实草稿也需明确授权。不要向同一页面反复注入完整脚本，更新安装后完整刷新。

## Issue 与 PR

1. 较大功能先开 [Issue](https://github.com/st4allen/fsugg/issues)，说明场景、预期与风险。
2. Fork，从 `main` 创建 `fix/xxx`、`feat/xxx` 或 `docs/xxx` 分支。
3. 改动聚焦单个问题，遵循现有风格，尽量增加重现测试；不要在普通功能 PR 随意提高发布版本。
4. 执行 `npm run validate`，记录测试、浏览器验证层次及限制，更新相关文档。
5. 向 `main` 提交 PR，填写关联 Issue、复现步骤、结果和限制。

反馈与 PR 不包含凭据、Cookie、令牌、未脱敏截图或完整账户日志。欢迎贡献测试、翻译、复现和小型兼容修复。

## 维护者审查

- 要求 `Validate` 成功，审查权限、外部请求与资产操作变化，并要求可复现证据。
- 不把 mock 通过当作安装版修复；必要时进行安全浏览器验证。
- 建议 squash merge，保留清晰 PR 标题和作者归属；大改动先讨论。
- Fork PR 工作流只使用只读 CI，不发布、不访问私有凭据，不改成 `pull_request_target` 执行贡献者代码。
- 合并只进入开发，由维护者单独准备版本与标签；详见[发布指南](./release-guide.md)。

## AI／其他 harness

入口为 [AGENTS.md](../AGENTS.md)，详细读取顺序、架构与历史经验在[开发与接手指南](./development-guide.md)。按任务读取：

- [fsugg-develop-debug](../.agents/skills/fsugg-develop-debug/SKILL.md)：开发、诊断和安全回归。
- [fsugg-sbc-inventory](../.agents/skills/fsugg-sbc-inventory/SKILL.md)：读题、保护卡片、求解及授权填草稿，不买卡／提交。

它们是普通 Markdown／通用 `SKILL.md`，不要求 Copilot。DeepSeekHarness 等未自动发现技能时，显式让 agent 读取上述文件；不能仅凭目录存在就保证自动调用。
