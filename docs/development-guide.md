# FSUGG 开发与接手指南 / Development handoff

本文件是可跨 harness 使用的长期经验文档，不是会话记录。先读 [AGENTS.md](../AGENTS.md)；用户操作与维护流程见[文档索引](./index.md)：[安装](./installation-guide.md)、[功能](./user-guide.md)、[贡献与 PR](./contributing-guide.md)、[发布与 Pages](./release-guide.md)。

**原生契约证据基线：2026-12-16；当前独立仓库开发版 FSUGG 27.0.3（预发布）。** 版本按赛季.主版本.次版本编号，正式首发计划为27.1.0。源码和当前测试优先于历史聊天；EA 原生方法会随更新变化，本文中的签名是曾观察到的契约，不是永久 API。不要用旧浏览器 tab ID、挑战 ID、账户数据或源码行号当定位依据。

## 1. 跨 harness 接手 / Bootstrap

### 推荐读取顺序

1. [AGENTS.md](../AGENTS.md)：最小工程与安全契约。
2. 当前任务对应技能：
   - [fsugg-develop-debug](../.agents/skills/fsugg-develop-debug/SKILL.md)：开发／调试。
   - [fsugg-sbc-inventory](../.agents/skills/fsugg-sbc-inventory/SKILL.md)：实际读题、库存规划和授权填草稿。
3. 本指南对应章节，再按符号查 [fsugg.js](../fsugg.js) 与 [tests/](../tests/)。

`.agents/skills/<name>/SKILL.md` 使用通用 `name` / `description` YAML frontmatter，不依赖 Copilot 专属工具。不同 harness 的发现路径和自动加载能力不同；**不能仅凭文件存在就保证 DeepSeekHarness 等会调用技能**。

不支持自动发现时，把以下提示交给 agent，无需复制整个旧聊天：

> 工作目录是 st4allen/fsugg 仓库根目录。先读 AGENTS.md，再读 .agents/skills/fsugg-develop-debug/SKILL.md 和 docs/development-guide.md 对应章节。检查当前源码和测试后完成我的任务。区分本地 mock、原生浏览器隔离验证和安装版端到端验证；不要为测试执行真实交易或提交 SBC。

如果 harness 只支持别的技能目录，可以在它的配置中指向这里，或将相应技能包复制到支持的目录；复制后应校正相对资源路径并保持同步。优先显式读文件，不维护多份容易漂移的项目规则。

原 FSU 工作区有 `fsu-develop-debug` 与 `fsu-sbc-inventory` 两个技能，分别解决开发调试和实际组阵问题。它们有价值，但曾依赖旧源码位置，并包含过时配置和历史实验描述。本仓库的两个新技能继承其方法，**不把旧任务的禁用名单、旧 UI 位置或测试结果变成默认行为**。

## 2. 工程与浏览器架构 / Architecture

### 不是普通网页应用

用户脚本通过 Tampermonkey 在 EA 页面中运行，直接包装 EA 的 view/controller/entity/service prototype。没有 React 开发服务器或稳定的公开 SDK。约 24k 行单文件是当前事实；新增一个功能不应顺手全面模块化。

| 定位符号／文件 | 责任 |
|---|---|
| `main()` / `futweb()` | URL 分流及 EA 功能初始化；不要因为存在 `@match` 就假定每个站点都有功能 |
| `events` | 业务 helper、UI、库存、日志、求解、网络 |
| `info` | 默认设置、运行状态、价格与元数据缓存 |
| `cntlr.current/right/left` | EA 导航控制器链；切页后必须重新核对 |
| `call` | 已保存的原生实现；包装时防止递归调到自己 |
| `fy` / `eafy` | 脚本本地化／EA 本地化；新增文本覆盖简中、繁中、英文 |
| `set` / `build` / `lock` / `SBCCount` | 设置、排除策略、锁卡、计数和 `GM_*` 存储 |
| `UTPlayerItemView.prototype.renderItem` | 卡片绘制、价格与交易状态 |
| `events.popup` / `events.ensureDialogButtons` | 弹窗兼容与退出生命周期 |
| `events.reloadPlayers` / `events.readSbcClub` | 后台预加载和全库存分页 |
| [scripts/build.mjs](../scripts/build.mjs) | 元数据、版本、域名与发布产物校验 |

源码末尾通过 `unsafeWindow` 暴露 `events`、`info`、`cntlr`、`call`、`fy`。在正确页面执行上下文中可检查是否存在；若不存在，可能是只有原生 EA、脚本未加载或执行上下文不对，**不应立即判断业务函数坏了**。FUT.GG 的 `futgg()` 分支目前没有启用，不能宣称该函数会自动运行。

### 原生 hook 不变量

```js
const nativeMethod = SomeEAView.prototype.someMethod;
SomeEAView.prototype.someMethod = function (...args) {
    const result = nativeMethod.apply(this, args);
    // Perform only the feature's additional work.
    return result;
};
```

转发全部参数及返回值；不要随意换成箭头函数。新增可选 API 应 feature-detect。EA 使用自己的 inheritance/superclass 机制：曾有 destructor 包装破坏 `this.superclass()`，不要盲目包装销毁链。异步回调还要验证 view/controller 存活和当前身份，不能仅保留旧引用。

## 3. 三种 SBC 路径 / SBC behaviors

| 功能 | 入口 | 当前作用和边界 |
|---|---|---|
| 评分阵容补全 | `events.getSbcCompletionPlan` → `events.applySbcCompletion` | 保留已有真实球员，填空位，执行草稿保存流程；不是提交 |
| 拼图库存求解 | `events.isPuzzleSbc` → `events.fillSbcFromInventory` → `events.sbcInventorySearch` | 重建非砖块位置，可尝试概念卡；当前按钮不另发保存／提交请求 |
| 积分求解 | `events.selectPointsSbcFromInventory` → `events.findPointsSbcSelection` | 操作 OneClick work-area 的选卡与映射，不走普通 squad 路径 |

### 评分补全：把“计划成功”和“保存成功”分开

- `events.needRatingsCount` 产生组合；`getSbcCompletionPlan` 检验候选，并有位置匹配路径。
- `applySbcCompletion` 防止同一 squad 并发保存；应用后逐 slot 比对 EA 实际接受的卡，再等待 `services.SBC.saveChallenge(challenge)`。
- `readSbcInventoryResponse` 负责 observable 等待、独立 owner、取消、8 秒超时和 HTTP／EA 错误保留。
- 失败区分 `apply` 与 `save`；只在 squad 仍是本次应用状态时回滚，避免覆盖用户在等待期间的编辑。清理 loader／pending 必须执行。
- 曾在原生浏览器成功保存并重新打开 `10x82+ Upgrade` 草稿，但**未复现用户安装版的同一失败**。这个历史结果不能证明当前安装版保存问题已解决。

日志：`[FUTGG][SBC补全][traceId][step]`，从 clicked/settings/inventory/plan 到 apply/save/rollback/cleanup。使用不可变快照；控制台对象展开时显示的后续状态不能替代发生时证据。

### 拼图判定不是 EA 官方分类

`isPuzzleSbc` 根据正化学要求或国家／联赛／俱乐部组合要求推断；积分和纯评分／TOTW 条件隐藏库存按钮。它不是完整的“EA 拼图类别”API。新增条件时同时测显示与隐藏场景。

库存搜索有预算，**没找到不等于数学无解，也不保证最少概念卡**。候选阶段的评分／化学估算只帮助搜索；最终调用隔离 challenge 的 `meetsRequirements()`，并比对实际 slot 内容。

### 积分不是评分

- 使用正整数原生 `sbsScore`、剩余目标 `scoreRequirement - submittedScore` 和 `getSelectionLimit()`，而非球员评分总和。
- 分组背包 DP 使用 GCD 缩放、有限卡数、32 MiB 内存预算和约 6.5 秒时间预算。`null` 表示未找到选择，`undefined` 表示预算未完成；UI 必须区分。
- `info.set.pointsratinglimit` 是 46–99 的硬上限，DP 与候选过滤均执行，不会在无解时回退到高分卡或自动提高。先选剩余目标～目标+20分的方案，范围内软目标为保护可交易卡→优先仓库（可关闭）→减少超额。若此范围无可行方案，先最小化超额，再比较上述偏好；不得因仓库偏好从5010分跳到6300分。
- DP 仍完整建立有限人数的可达状态；GCD 缩放后以 `floor((target + 20) / unit)` 判断偏好区间，不能把20当作缩放后的单位。按积分升序扫描，范围外只处理首个可达积分的所有人数状态，保证回退超额最小。预算不足不能声称无接近方案或回退最优；`sbc.points.filledSurplus` 仅在成功应用且超额>20时用原生中性提示显示超额与回退原因，普通成功提示仍用于≤20分。目标使用剩余要求，提示总分加回已提交积分。
- `pointsfirststorage` 与评分上限独立。旧 `pointsprotecthigh` 仅用于迁移：关闭者默认99，其他旧用户／新用户默认86，已有有效数值保留；不再有87+软罚分。
- 原生 model 的 `_itemEntityMap`、`_itemScoreMap`、`_itemTabMap` 与选卡一起更新；异常时恢复旧映射／选择，再刷新。
- 应用前核对选择、目标、限额、设置和候选仍一致；切页时取消。
- 按钮位置保持 **Auto Select / 自动选择旁边**，深青色样式，随 `setItems` 和 `viewDidAppear` 重新附着。不要恢复已撤销的右栏 footer／浮动布局。
- 积分页不再内嵌数字控件，改为求解左侧的“积分求解球员设置”按钮；`positionPointsButton` 按 Auto Select → 设置 → 求解顺序重挂，不能重复创建。设置打开 `ignorePlayerPopup(undefined, "points")`，评分控件在弹窗上部，每次1分、支持方向键和边界禁用。普通弹窗只用黄金上限，积分弹窗只用积分上限，并省略位置／普通补全／普通仓库选项。直接输入／点击均同步全局 `set`，连续点击不刷屏提示。数值输入、排除弹窗和设置页共用 `createSbcRatingControl`／`saveSbcRatingLimit`，验证整数范围并同步可访问标签。按钮必须是 `type="button"`，不能触发表单提交。积分设置只限制求解，不自动移除当前手选卡，也不改变 EA Auto Select。

### 最近入口与提交

普通 overview 和积分 work-area 进入时都记录组 ID 到 `events.SBCListInsertToFront`，不是挑战 ID。快捷入口上限、去重、已完成过滤和持久化由既有 helper 负责。

隐藏积分组通过 `UTOneClickSBCController.enterChallenge(owner, challenge, success, failure)`，成功后选手机 work-area 或桌面 split controller，调用 `initWithSBCSet(set, challenge.id)`。这个入口可能发起服务器 challenge，不能无副作用地随便调用测试。

`UTSBCService.submitOneClickChallenge(challenge, set, selectedIds)` 成功后才刷新入口；包装保留返回 observable，独立 observer 不占用原生 owner。**普通 SBC 右侧 `Exchange Players` 也是提交入口，不是交换库存卡；现在隐藏这一重复入口，保留主“提交”按钮。** 右侧走另一条 EA 原生控制器路径，不经过 FSUGG overview 的重复卡处理。详情初始化使用 `_btnExchange.hide()`，不移除节点：一键填充、重复填充、阵容补全及库存求解仍通过该节点的 `before()` 插入。重复进入仍须隐藏，不影响积分提交。基于 FUT.to 价格基准的珍贵球员标记及确认已删除，主提交不再读取价格节点判断是否需要这层额外确认。

曾复现积分提交回包成功后 `changeHeaderSBCEntrance` 对缓存不存在的历史组直接调用 `isComplete()`，抛错阻断 native observable 后续监听。缺失组现在显式记录并从快捷列表清理；空缓存也清理 UI 和持久化列表，关闭入口时不刷新。点击已失效入口在禁用导航之前显式失败。积分成功回调只对附加刷新捕获并报告错误，不吞提交失败；UI 错误不能被误判为服务器没提交。先刷新确认状态，避免再次消耗卡。

SBC 进入时的 `setRightController(null)` 是另一条路径。核对 EA 11502 公开脚本：`UTBaseSquadSplitViewController.viewDidAppear` 使用 `getDefaultPanel()`，SBC 返回 `_challengeDetailsController`；`initWithSBCSet` 缺少挑战／squad 时不会完成初始化，而原生 setter 直接 `t.getView()`。FSUGG 不补造面板：空／不可用控制器明确记录 `[FUTGG][导航]` 并提示返回重试，保留现有面板。自动购买拦截只在标记开启且自定义右面板可用时替换；否则记录并沿用有效原生参数。包装透传全部参数、原生返回值和 `this`。这防止崩溃，不代表服务器缺失的挑战数据已恢复；安装版重试与真实进入仍需现场验证。

### 列表快捷完成：仅使用缓存方案

旧按钮放在 `sbcInfoFill` 内，而该函数先要求 `info.task.sbc.stat[setId]` 存在，调用又受 `info_sbc` 开关控制；价格数据不可用便整段跳过。快捷方案来自固定FC26远程配置，或overview打开后才调用 `oneFillCreationGF` 生成，且异步加载没有刷新已渲染tiles。列表计数还额外减1，恰好可完成一次反而禁用。

2026-12-18最终决定：优先减少额外EA请求，撤回列表自动发现方案。删除普通／每日升级名称白名单、砖块人数推断、自动元数据读取和重试队列。原因是用户实际遇到426／521，串行间隔不能保证EA接受请求；一次拒绝还会让后续暂停项分别弹失败通知。错误码具体含义未被证实，不直接归因为封号或限流。此前自动预加载的真实模块测试不作为当前功能交付。

`populateTiles` 独立调用 `updateQuickSbcTile`，不经过价格门禁；只按 `challengeId#setId` 查找已有有效方案，已加载的原生挑战ID用于排除旧方案。无方案则不显示快捷按钮、不请求要求、不在列表中生成方案。正常进入详情后，保留原有 `oneFillCreationGF(requirements,11-brickIndices.length)`，使用已加载阵容生成方案并刷新按钮；不检查任务名称、不要求提交或完成。FUT.to 远程配置路径及 `applyQuickSbcConfig` 已删除。

库存后台加载和本地方案生成后刷新可见按钮。`fastSBCQuantity(true,...)` 使用floor计算完整次数，false路径仍保留旧的清理重复卡需求估计。列表不再额外减1，0仍显示禁用状态。保留旧风险确认与原生`canSubmit`，不宣称快捷路径拥有普通主提交的全部插件保护；过期挑战ID在加载前拦截，清理旧方案、恢复view和loader；失败分支不再引用未定义的`i`／`l`。

回归 [quick-sbc.test.cjs](../tests/quick-sbc.test.cjs) 覆盖无缓存及反复重绘零元数据请求、原生要求已缓存也不在列表自动生成、不同名称正常详情初始化后缓存并刷新、砖块使用实际阵容人数、断开旧tile、缓存换ID、0／10／11／21／22人、库存完成后刷新、远程加载器不存在、确认取消和过期请求失败。正常详情初始化测试直接提取生产缓存逻辑，而不是测试里手写生成方案。完整Tampermonkey安装及消费性提交未验证。

2026-12-18用户的页面快照和控制台确认了新增代码的实际异常：`button.__currencyLabel`不存在，导致`populateTiles`在前面的普通SBC上中断，后面的青铜／黄金／白银升级连标记都未添加。EA 11502 `compiled_3.js` 的 `UTCurrencyButtonControl` 只生成 `__currencyAmount`，`setText`写入它；之前测试桩虚构了`__currencyLabel`，所以未发现。现在`setQuickSbcButtonDetails`创建独立`.fsu-quick-sbc-details` span，保留原生文字节点；列表、子挑战、要求面板和奖励重试均复用。要求面板用`setText(...)`更新，不给不存在的`setTitle`赋值，并在数量恢复时重新启用。`updateQuickSbcTileSafely`逐卡片记录异常及通知，避免再中断整批。

测试桩使用原生`__currencyAmount`及严格`getFirstValue(key)`签名（无参数返回-1）、字符串`keys()`。按用户快照的14个标题／顺序覆盖缓存快捷方案，前卡失败不阻断后续快捷按钮，以及完成任务不显示可执行按钮。减少额外请求不代表没有账号风险，不能承诺不封号。

UI使用独立`.fsu-quick-sbc-button`标记和作用域CSS，复用积分求解深青渐变（#123f4a→#1c5961）、薄荷边框及浅色文字；两行flex居中，长说明换行，禁用半透明，悬停不改变尺寸，键盘focus-visible及reduced-motion独立处理。只有含快捷按钮的列表challenge调整为纵向居中，按钮margin-block均为.75rem；不改其他原生按钮或请求逻辑。EA原生空tile／currency控件的无请求预览实测高度56.4px，上下margin均12px，启用／禁用及长说明无横向溢出；当前隐藏浏览器可能返回旧截图帧，应以计算样式和重新可见后的预览为准，不称为真实账号安装验证。

## 4. 库存、身份与锁卡 / Inventory and identity

- `repositories.Item.club.items.values()` 可能是部分缓存；与服务器统计和分页完成标志核对，不把部分库存当全集。
- `events.readSbcClub`：不可缓存 search、按 offset 分页、检查 `retrievedAll`、真实 ID 去重和分页推进。
- `events.readLockStorage`：`services.Item.searchStorageItems`，检查 `endOfList`；不要套用 club 标志。
- `events.readPointsSbcInventory`：按 work-area 的 club/search criteria 读取 CLUB／STORAGE，带 tab 标识；这是另一条 API 路径。
- `reloadPlayers` 后台、不阻塞首页；相关操作用 `info.base.state` 判断准备状态。不要用空数组伪装网络失败。当前普通库存按钮还结合 storage repository，不能据此声称它单独完整分页了仓库。
- `createLoadingProgress` 用原生`UTNotificationView(UINotificationDTO)`加入`getAppMain()._UINotificationLayer`，只在该实例上替换display以禁用自动消失，不改通知服务队列、计时器或click shield。更新原生p节点，结束仅移除本实例；用户关闭后不重建，原生DISMISSING动画负责自身清理，避免重复dealloc。通知组件异常明确记录／提示，但库存继续加载。
- 库存进度依次显示getStats、俱乐部实际人数／总数、仓库阶段；`readSbcClub`增加可选回调，在每页合并后传实际数量，保持原分页请求与间隔。同会话复用预加载promise和一条通知；会话替换立即关闭旧通知，finally再次清理具备幂等性。失败关闭进度并保留原库存错误提示。只表示库存预加载，不伪装为所有第三方任务数据总进度。
- [startup-progress.test.cjs](../tests/startup-progress.test.cjs)覆盖原生通知持久化、手动关闭／关闭动画、实际分页人数、仓库阶段、缓存免扫描、会话去重与替换、失败和UI异常不阻断数据。EA11502真实原生控件预览（模拟120/500、不发读取）在NotificationLayer右上角可见、opacity=1，通知服务timer未变化；关闭后移除，未做完整安装版启动验证。
- Item `id` 是实物卡实例；`definitionId` 是卡版本；`databaseId` 是球员身份。搜索／分配／概念卡／锁卡用错维度会重复使用同人、漏掉禁卡或误删实例。
- `events.getLockInventory`、`events.getSbcExcludedPlayers` 与 `lock.players` 将锁卡延伸到同球员版本／概念候选。锁卡 ID 和 database ID 不是可互换字段。
- 锁卡列表的每-controller Map 保留已有快照，异步刷新不应把窄查询结果当完整替换；只删除明确解锁的记录。无法匹配的旧 ID 不代表可以忽略保护，避免用覆盖列表的“解锁 #ID”面板补救。

持久化使用 `GM_*`，不是页面 localStorage。已存在的 `lock_26` / `lock_26_players` 是存储键，不应因为 FC27 或品牌更新直接改名。独立 FSUGG 与旧 FSU／DEV 安装不自动共享数据。原生浏览器无法代替用户安装版的配置／锁卡证据。

### 新设置的完整接线

`build.excludesquad` 默认true，经 `build.init` 保留已保存的false；设置页与两个 SBC 弹窗共用，摘要和补全日志包含此选项。`ignorePlayerToCriteria` 将其传给 `removeSquad`，`getItemBy` 必须尊重false，而不是“有键就排除”。EA 11502 原生积分行 DTO 用 `services.SBC.isItemInSquad(Number(item.id))` 生成 `isInSquad`，ItemView 把它用于右上角图标；实际筛选复用同一个检查，不读 DOM 图标，也不以旧的 `info.squad` 缓存代替可用的原生判断。旧版无此 API 时显式警告并沿用已载入的 active-squad 检查；原生检查抛错不能当作“不在阵容”。概念候选继续移除该条件，锁卡保护独立且不可绕过；求解期间改变排除导致候选失效时拒绝应用。

显示名“普通SBC评分上限”仍使用 `goldenrange`，不迁移存储键，也不改变其原黄金范围过滤语义；积分显示名为“积分SBC评分上限”。名单按钮用原生 `call-to-action`，桌面两等宽 grid 列撑满一行，手机单列；FSUGG 专用 `.fsu-setbox` 加1rem列间距，排除开关加左右padding。首页教程入口目前为 B 站 `https://space.bilibili.com/278129481`，不自动加载第三方内容。

默认值 → 多语言文本 → settings/exclude UI → `build.set` / 存储 → `getIgnoreText`／日志摘要 → 所有对应候选过滤与应用前检查 → 回归测试。`build.init` 只读取默认对象认识的键，防止旧选项复活。

`events.createSbcExclusionSettings(includeActions, mode)` 共用排除开关，按普通／积分模式过滤不适用项；弹窗评分控件在上部，旧黄金输入操作44405已移除。设置页在 `setfield.sbc` 后插入忽略配置，沿用 `.fsu-setbox` 桌面三列／手机单列样式；额外两行横跨网格，先放两个评分控件，再放两个名单按钮。原生 `.btn-standard` 可能带相邻／底部边距；仅在 SBC action 行和评分 field 内用 `margin: 0 !important` 清理，field 中数字框和按钮均为2rem，不只靠 flex 对齐，也不全局重置按钮。`set.save`／`build.set` 刷新可见控制；输入框与加减按钮不重建。名单编辑弹窗关闭时传回原模式，不能把积分弹窗退回普通模式。`build.flag`／`shield_flag` 对应特殊卡品质（`rareflag`），不是国家。

对齐验证不能只用没有 EA 样式的裸 DOM。隔离预览加载真实 helper／CSS，并模拟20px原生按钮相邻／底部边距；开关修复样式可复现10px错位。用 `getBoundingClientRect().top` 检验每个 action 行、评分 field 内控件差值≤1px，同时检查手机宽度不溢出。此类模拟预览不能代替已安装 EA 会话。

已移除 `strictlypcik`（旧拼写）、`comprange`、`sbfirstcommon` 及其旧普通／稀有偏好。保留 `comprare`（优先非特殊）、评分上限和用户硬排除。用户说“不用特殊／进化卡”时仍要检查原生卡属性，不能只加一个软罚分。

## 5. 求解经验与当前缺口 / Solver lessons and gaps

历史 `Olympique de Marseille - OGC Nice` 排障表明：缺少卡片等级约束的启发评分、概念候选过窄、没有解后替换实物卡的确定性步骤，都可能使库存／概念搜索错过好方案。曾在某原生页面用真实库存找到零概念解，也在人工移除关键俱乐部卡的隔离场景找到一概念解。

**但当前独立源码不能照搬那次报告的全部结论：**

| 当前源码事实 | 后续可验证改进，不是已完成承诺 |
|---|---|
| `sbcInventorySearch` 的启发分支没有 `PLAYER_LEVEL`；未知规则仍交 native score/check，存在其他代码路径处理此枚举 | 为这条 solver 接线等级 scope/count，写重现／native 验证；不要称原生验收完全忽略等级 |
| 概念请求约 10 秒、目标来自规则和主要国籍；失败只累计最后错误／成功数 | 记录每批错误、区分认证失败与无候选；评估俱乐部种子、评分上限和预算，401/403 不继续轰炸 |
| `minimizeConcepts` 搜索惩罚并保留较优解，没有独立的搜索后实物替换阶段 | 保留预算逐个换回 owned 卡，每次 native 验证；不要宣称全局最少 |
| `[FUTGG][SBC补全]` 已存在，库存主要是失败日志 | 为库存阶段补可定位日志时先核对实际源码；不要让用户寻找当前不存在的 `[FUTGG][SBC库存]` 完整链 |
| 跨多关共享分配／回溯不在当前单关按钮中 | 先明确跨关授权与草稿状态，再设计分配、回溯和独立验收 |

这些是交接时的已知覆盖／实现缺口，**本次整理文档没有修改求解代码**。历史挑战 ID、库存数量和用户禁卡名单都不是测试 fixture 的永久默认值。概念接口曾对新旧请求形状都返回 401，不能无证据归因于某个新参数。

## 6. UI 与原生生命周期 / Compatibility lessons

### 双端 UI 验证（必做）

**任何 UI 改动都必须验证桌面和移动端的真实布局比例，不能只验证功能或把桌面容器缩窄。**

- 桌面至少覆盖1280×800和1440×900；移动至少覆盖320px窄屏、375／390px常见手机及430px宽屏。使用实际 viewport 触发媒体查询，记录CSS像素、字体／rem比例与缩放；手机截图的物理像素不等于CSS viewport。
- 使用当前EA真实CSS、字体和匹配的原生控件／弹窗DOM；检查媒体查询、原生按钮宽度、最小尺寸与嵌套容器。简化CSS或手写控件预览只能探索方案，不能作为双端通过证据。
- 双端截图并测量：输入框不塌缩且数字可读；按钮、标签无覆盖或横向溢出；短列标题和“俱乐部”等短去处保持一行。长姓名和安全警告允许换行，不得裁剪或用省略号隐藏必要内容；长结果列表在内部滚动，不能挤掉确认／取消。
- 覆盖简中／繁中／英文、单项及大数量、长姓名、全部去处、失败／待确认状态；保持触摸操作尺寸与桌面视觉比例，不以缩小所有文字来掩盖布局问题。
- 浏览器验证只使用合成数据并阻断交易、开包、分配和提交入口。明确区分“EA样式隔离预览”和“安装版真实设备”；若Safari／真实手机或必要原生环境不可用，报告限制，不能宣称移动端端到端已通过。

### 进化卡死

`UTAcademyHubView.generateSlot` 曾丢弃第二个参数，原生付费进化读货币配置时崩溃。当前使用 `...args` / `apply`。验证至少覆盖免费、付费和两种货币；不要只测一个进化。进化资格优先原生验算，PlayStyle+ 等本地猜测不能代替原生结果。

### 弹窗和遮罩

EA 曾使用 `continueOption` / `cancelOption`，旧 `dialogOptions` 可能不生成按钮。兼容 helper 可以补按钮，但 **`onExit.notify()` 异步**：通知后立刻回调／`dealloc()`／移除遮罩会清掉原生监听并堵住下次弹窗。

使用原生队列退出，只有一个防重复闸门；测试“打开→确认→再次打开→取消”、回调失败、队列与 clickshield 状态。不以 DOM 消失或日志“callback completed”单独认定生命周期成功。原生控件可能监听 TAP，DOM `.click()` 不一定等价；先查控件的实际事件契约，不盲目多次点击。

### 卡片价格与交易图标

- `renderItem` 转发额外参数／返回值，用递增 render sequence 屏蔽旧的延迟绘制。
- 判断当前小卡 marker，不能全页查相同 player ID；同人可同时出现在列表和右侧详情。
- 价格节点消失或仍属于旧父节点时重建；相同 ID 不等于可以直接跳过重绘。
- 交易状态使用独立 `.fsu-card-trade-status`，不用会被后续 `.fsu-cards` 清理的类；16px 原生图标、title/aria，概念卡／无效卡／积分 work-area 不显示。积分 `setItem` 再清理一次，因为构造时可能尚未接到父节点。
- 维持 native 水平布局；不要为一个按钮全局改宽度。溢价俱乐部区使用 native row／详情 pane，按可交易卡价格门槛筛选，不是价格／评分比；异步库存和报价错误需显式反馈。
- 溢价门槛默认 1000 金币；调整步长在 `<1000` 为 50、`1000–9999` 为 100、`>=10000` 为 500。候选还需满足可上架状态、非租借／概念／进行中进化等保护，不是“报价高就能卖”。
- 手机转会可用列表与未售列表的价格布局保持一致；不要恢复被移除的批量 toggle／全选控件。国家下拉中中国放在 Any 后是当前有意行为，仍转发原生参数并保留其他选项。

### 我的组合包筛选

`events.getMyPackFilterOptions` 从 `_fsuPacks` 按 article ID 汇总数量，不用渲染后的唯一卡片数；显示完整本地化包名，不带可交易星号。`-1` 为全部，`1` 为可交易；类型选项同时覆盖可交易和不可交易版本。`events.updateMyPackFilter` 在原生 `setPacks` 之后同步更新，早于50ms卡片装饰；首建不读取未初始化下拉选项，刷新保留存在的选择，耗尽后重置全部。过滤监听仅注册一次，滚动监听每次过滤统一处理，不能放在逐卡循环。

`setfield.info.packfilter` 自动接入多语言三列配置，`set.init` 默认true且保留已保存的false；`set.save` 只对该开关刷新已连接的筛选根节点。关闭时恢复全部卡片，保留排序；其他商店分类及空列表隐藏筛选。原生 `viewDidAppear` 后刷新缓存页面，覆盖在设置页修改开关时商店 DOM 已脱离文档的情况；不用全局集合保留旧 controller。

EA 11502 的 `UTStoreView.setPacks(e,t,i,o,n)` 有五个参数，包装必须转发全部额外参数、receiver及返回值。原生 `UTStoreViewController.viewDidAppear` 会请求组合包并注册页面事件，必须先执行原实现。不重注入完整脚本、不通过实际开包验证。旧筛选块已移除，避免两套控件和回调竞争。

回归见 [pack-filter.test.cjs](../tests/pack-filter.test.cjs)：首绘、同 ID 两种版本计数、筛选／排序／刷新、耗尽回退、默认及保存的false、设置页返回、非我的组合包、空列表、原生参数和延迟装饰。源码提取测试使用原生控件／DOM 桩，不能当作已安装 EA 会话的端到端结果。

用户要求水平居中的组件，不是整行工具条：根节点只用 `.fsu-pack-filter`，以 `display:flex`／`width:max-content` 按内容占宽，左右auto居中；目前margin为`.5rem auto .25rem`、padding为`.5rem 0 .25rem`，收紧下方留白。下拉field为19rem，可在窄屏收缩，下拉和排序按钮同为3rem高。不要复用带背景的 `.fsu-sbcfilter-box` 或其label布局；刷新时保留组件宽度和自动左右边距。保留下拉无障碍标签及紧邻的排序按钮。

EA 11502 桌面 `UTDropDownControl.open` 把 `__list` 挂到控件的 `.inline-container`，用实际列表高度判断翻转；因此列表CSS限定在 `.fsu-pack-filter` 下，设置 `height:auto`／`max-height:min(32rem,75vh)`、滚动及长名称换行，不包装原生open、不修改其他下拉控件。手机原生picker不支持用CSS控制系统面板高度，继续保留原生行为。之前294px组件的隔离测量不适用于本次放大后的尺寸。

12项隔离布局加载EA 11502真实CSS、模拟原生列表DOM，以31个示例选项（含一个长名称）验证：1100×800px桌面面板512px、12个完整可见选项；组件360px宽、60px高，上padding8px、下padding4px、下margin4px。360／320px窄屏因长名称换行显示11项，其余可滚动至最后一项；三种宽度居中误差0、无横向溢出，其他下拉面板仍为224px。隔离预览不是完整安装版验证。

### 自动开包与物品安置

用户操作规则见[功能指南](./user-guide.md#自动开包)。替换旧`events.openPacks`，不并存第二条批量执行路径。`updateAutoPackButtons`在原生`setPacks`后同步挂载标准按钮，独立于50ms价格／装饰回调；复用数量弹窗，默认1，使用`_fsuDialogOptions`适配现有原生按钮回退，不再读不存在的`__currencyLabel`。

数量标题独立为多语言`openpack.quantity`，与“最大”同行，原生数字stepper独占下一行。“最大”显式`width:auto`，数字控件`width:100%`，避免EA的`.ea-dialog-view button.btn-standard{width:100%}`让按钮挤塌输入框；不要再把最大按钮放进数字控件所在的flex行。移动端问题截图证明，未加载真实EA CSS的旧窄容器预览不能证明此行为。

汇总表字号`.875rem`、行高1.35、单元格padding`.35rem .2rem`；“包次”、评分和短去处使用nowrap／内容宽度，姓名使用剩余空间。长姓名以及“未分配／待确认”的完整警告可换行，保留全部结果和内部滚动，不截断重要信息。

这两个弹窗的消息区水平padding使用`clamp(.5rem,3vw,2rem)`，移动端释放原生32px边距占用，桌面保持原有比例。确认正文可内部滚动，结果列表的高度同时受viewport及按钮预留空间限制；长说明／长列表不能把确认、取消挤出视口。

包详情footer仅在含`.fsu-bulkopen`时使用可换行flex；自动按钮`white-space:nowrap`、`min-width:max-content`且不收缩，字号clamp(.75rem,1.2vw,.9rem)，原生打开按钮分配剩余宽度并保留完整标签所需的最小宽度。极窄空间让按钮组换行，不拆开自动开包文字和数量、不截断。EA原生空包详情与标准按钮的无请求预览验证320／360／440／600／920px卡片、中文数量1／12／999及英文999共20例，Range行数均1且footer无横向溢出；没有实际开包。

执行锁在首次await之前设置，保证单任务；只从刷新后的`repositories.Store.myPacks`选择相同ID、`isMyPack`和`tradable`的实体。开包后重新请求未分配列表，以EA的`isDuplicate/duplicateId`和物品布尔`tradable`属性为依据，不用可能不完整的本地俱乐部缓存猜测重复。仓库通过完整分页读取，转会通过原生请求刷新；容量使用`getPileSize`，不硬编码100。每批移动／快速出售成功后重新读取未分配，检测成功形状的部分失败。

复用`readSbcInventoryResponse`的一次性观察者和8s超时，不重试资产操作；已发出的请求超时后可能已执行，汇总保持待确认。当前包处理完才响应暂停，不因暂停把后续包继续打开。快售只允许非球员重复物品，挑选物品不自动选择／出售；旧球员包结果弹窗仍供其他奖励预览使用，新汇总不截断玩家列表、不触发额外价格加载。

参考用户提供的Enhancer ZIP只读观察其“逐包→刷新未分配→分类处理”的模式，没有执行或复制扩展源码；其吞掉读取错误／忽略满容量返回值的行为不采用。[auto-pack.test.cjs](../tests/auto-pack.test.cjs)覆盖分流、数量和版本隔离、容量、失败／部分失败／超时、暂停／导航、确认去重及完整汇总。真实开包和物品移动未在调试中执行，安装版服务行为尚需验证。

2026-12-19双端比例回归加载EA11502真实CSS及真实字体，使用匹配的弹窗／控件DOM与生产确认、汇总函数。按实测CSS像素校准viewport（本轮DPR1.25）：320×568、375×740、384×680、390×844、430×932、1280×800、1440×900，覆盖三语言、数量1／99999、25条完整结果、全部去处及成功／失败，共84例全部通过。输入框最窄138px，短姓名／俱乐部行约30.1px；标题与最大同行，无横向溢出，底部按钮均在弹窗内。全部数据合成、开包入口只记录参数；这是EA样式隔离验证，不是Safari或真实手机Tampermonkey安装版端到端验证。

2026-12-18原生EA控件预览（页面已退出登录）：注入生产确认／汇总函数及通用UI helper，开包入口替换为记录参数，未发送任何资产请求。原生数量输入默认1，输入3并派发插件回退按钮click后捕获数量3和不可交易版本；实际取消枚举为3。模拟25条结果全部进入表格，包含评分与去处；当时的高度测量不适用于当前紧凑样式。预览只证明UI和确认参数，不证明真实开包或分配；测试模块与临时文件在验证后清理。

后续用户报告开一包后“EA数据不完整”，截图五条结果都已标为未分配。这定位到分组阶段，而非必然是开包响应长度不匹配。真实EA仓库球员没有`untradeable`字段，`tradable`为布尔；原生`isStorable/isTradeableDuplicate`也使用后者。错误是插件对不存在字段作类型校验，测试桩曾虚构该字段。改用`tradable`，测试桩删除`untradeable`并覆盖原生getter的两种状态。

用户明确授权后，用截图对应的5x75–82包（ID20633）最多2个进行真实验证：提取修复后的生产执行／库存／UI helper，守卫只准该不可交易已拥有包最多2次，不准购买／快速出售，移动仅限这两包返回的新物品ID。结果opened2、completed2、error为空；两次各5张发俱乐部，服务端定向俱乐部查询确认全部10张，未分配为空，刷新包列表确认该类型剩1个。未抽到重复球员，仓库／转会实际分配未覆盖；当前原生页没有安装FSUGG，所以这是真实服务与生产模块验证，不是完整Tampermonkey安装验证。测试模块／文件清理，真实汇总弹窗保留给用户。

## 7. 快速拍卖与外部价格 / Listing and prices

**用户已澄清的最终语义：没有确认弹窗，直接上架；成功后右上角通知“以多少钱列出”。**

`events.fillListingPrices` 只展开原生表单并填写起拍／即买价，不交易；检查 item、按钮连接、价格限额和正报价。`events.quickListAtLowPrice` 复用校验，调用 native panel `_onList(null, null, { bidAmount, buyAmount, duration: 3600 })`。

曾观察 native `_onList` 调用 `services.Item.list`，只处理失败通知，没有成功价格 toast。因此当前 `UTItemService.prototype.list` 包装：

- 用 WeakSet 标识仅快速上架发起的请求。
- 保留原生参数、`this` 和 observable identity；用独立 owner 监听一次。
- **只有 `result.success` 才提示价格**。调用 `_onList` 或请求发出不是交易成功。
- 原生失败通知和普通上架行为不变；等待、过期 item／价格、重复回调和抛错用桩验证，绝不真的上架。

价格日志 `[FUTGG][Price]` 应包含当前年份、来源、定义 ID 和错误，不能将 403／未知价格缓存为零。`events.getPriceForUrl` 的主要请求使用 `info.base.year`，但 **初始化里仍有 `/player-prices/26/` 探测请求**，不能宣称所有网络年份已修正。历史直接访问 FUT.GG 的 26／27 两种地址都返回 403，当前真实价格恢复仍需安装版验证。

## 8. 可复用的验证方法 / Evidence and tests

| 层次 | 可证明 | 不能证明 |
|---|---|---|
| 源码提取 Node/VM 测试 | 实际函数分支、参数转发、优化目标、超时／回滚／重复事件（仅已覆盖部分） | EA 当前实现、GM 权限／存储、用户安装版结果 |
| 原生浏览器隔离对象／业务桩 | 当前 native 签名、化学／验收、DOM／队列契约 | 完整 Tampermonkey 初始化、真实服务交易成功 |
| 已安装 Tampermonkey | 注入、依赖、版本、配置与页面完整路径 | 自动保证所有场景／所有第三方接口稳定 |

现有测试权威位置：

- [auction-and-points-settings.test.cjs](../tests/auction-and-points-settings.test.cjs)：快速上架成功／失败与 ordinary 路径、过期状态、积分 DP 小规模穷举、独立设置、旧设置迁移、最近入口和积分路由。
- [submission-and-prices.test.cjs](../tests/submission-and-prices.test.cjs)：缺价格节点提交桩、旧珍贵标记不再拦截、主要请求年份、显式失败、小卡定位、绘制序列和重建。
- [futto-removal.test.cjs](../tests/futto-removal.test.cjs)：FUT.to 请求／状态／设置不存在，其他服务保留，无价格状态的评分组合与 EA 到期提示。
- [publishing.test.cjs](../tests/publishing.test.cjs)：构建、标签／版本、更新源、站点／文档链接、旧配置不能改变更新入口。
- [agent-docs.test.cjs](../tests/agent-docs.test.cjs)：跨 harness 入口、技能元数据和相对链接，不让文档携带机器路径。
- [points-rating-settings.test.cjs](../tests/points-rating-settings.test.cjs)：共用排除设置／模式与名单返回、section 顺序、设置按钮位置／重绘、数字同步与边界、迁移、真实候选过滤接线、硬上限及过期结果拒绝。
- [recent-sbc-entries.test.cjs](../tests/recent-sbc-entries.test.cjs)：缺失／完成组、空缓存、入口失效和关闭入口、真实源码成功回调不能打断后续 native observer；不实际提交。
- [navigation-and-home.test.cjs](../tests/navigation-and-home.test.cjs)：空面板显式失败、自动购买面板边界、原生参数／返回值、配置及唯一“一起改进”首页入口，保留后台初次加载。

历史保存事务、锁卡、普通库存／等级等曾有额外测试或浏览器实验，但**当前这些测试文件没有随独立仓库保留**。恢复／改动对应功能时应增加覆盖，而不是宣称旧测试仍在当前 suite。测试数量以本次命令输出为准。

```bash
node --test tests/auction-and-points-settings.test.cjs
npm run validate
git diff --check
```

写 source-extracted 测试时断言起止锚点存在，提取真实函数，不重写一份理想实现。Mock 必须匹配 lodash／native 语义：曾错误 mock `flatMap(undefined)`，导致假失败；应修 mock，而不是给 production 加掩盖问题的默认值。异步失败不返回成功对象，不吞 HTTP／EA code。

### 现场日志取证顺序

1. 记录脚本 metadata 版本、目标页面和复现动作；不用用户截图行号直接定位本地源码。
2. 用 completion trace 区分 click/config/inventory/plan/apply/save/rollback；提交看 `[FUTGG][SBC提交]` 的等待警告／native delegation。
3. 价格看年份／来源／HTTP 错误；配置看 `[FSUGG][Config]`。旧 `[FSU]` / `[FUTGG]` 前缀仍可存在，不代表加载的是另一份脚本。
4. 只提取最小脱敏片段，不输出 Authentication 对象、session ID、完整库存或所有 GM 数据。
5. 清理临时探针／stub／timer，恢复 native 方法。共享浏览器不是可随意重置的测试沙箱。

## 9. 本地开发闭环的真实状态 / DEV loader status

**未实现。** 目前是修改源码→本地检查→构建→手工安装／发布更新→安装版验证。安装首页已做本地预览，不等于 EA 页面注入／端到端验证。发布线上状态需查当前 GitHub，而不是引用旧会话“已／未发布”。

安装站点默认中文 [index.html](../site/index.html)，通过 English 链接进入独立 [index.en.html](../site/index.en.html)，不在同一页重复双语说明。构建替换双方版本并包含两个页面的校验和。首页保留“插件配置”和唯一“一起改进”入口，文案为“欢迎报告问题、贡献代码、改进功能。”，链接 GitHub 项目主页；左上角不再插入使用说明与贡献链接，并清理残留的 `.header_explain`。初次后台加载未移除。

后续若用户要实现 DEV loader，最低设计要求：

- 一次性安装 DEV 脚本，由 loopback-only 服务提供最新源码和 hash。
- Loader 自身声明实际 `@grant`、`@require`、`@match`、执行环境与时机；`eval` 源码不会重新应用元数据。注意 CSP／worker／扩展沙箱限制，不能假定 blob Worker 可用。
- DEV 与正式版本不能同时运行；新身份不自动继承 `GM_*`，需明确迁移配置／锁卡。
- 每次完整刷新，不热重注入所有 prototype hook；显示**源代码 hash**与 loader metadata 版本的区别。
- 绑定 `127.0.0.1`，不要暴露仓库／账户到公网。管理 helper 的具体进程并在不用时停止。
- 必须在实际有 Tampermonkey 的浏览器验证。工具只能到 native-only 页面时，可以测原生契约，但不称闭环已完成；可在用户授权后使用实际桌面浏览器能力。

## 10. 发布与知识维护 / Maintenance

发布身份、安装／元数据地址、Release 标签、Pages 与回滚见[发布指南](./release-guide.md)，PR 安全流程见[贡献指南](./contributing-guide.md)，不在技能中重复维护。构建检查 version 与 npm 格式、旧更新源和较新 Release；PR CI 不发布，正式标签才部署。FUT.to 业务配置入口已删除，脚本升级只走既有发布元数据。

长期维护规则：

- 新的稳定契约／真实复现 → 更新本指南对应章节；技能只保留工作流，AGENTS 只保留所有任务都需要的规则。
- 新 feature → 追加相关测试、符号入口和验证边界；不需要新建一份独立“会话总结”。
- 过时／撤销方案 → 替换权威描述，并标出历史教训；不要让确认弹窗、旧积分按钮位置、常规／稀有偏好复活。
- 不提交临时 logs、cookies、库存 dump、浏览器 page ID、账户数据或其他工作区的绝对路径。
