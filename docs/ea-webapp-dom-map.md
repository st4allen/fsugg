# EA FC Web App DOM 结构清单（开发定位锚点）

**证据基线：2026-12-23，本机内置浏览器、已登录 UT 会话、英文界面、视口压到 1280×900 后进入应用。** 本文记录当次遍历观察到的选择器与层级关系，供接手开发时快速定位锚点；EA 前端随赛季更新会改版，类名不是永久 API，改动前必须在当前页面现场复核。本文不记录账户余额、俱乐部名等任何账户数据。

## 1. 全局壳结构

```
.fc-header-view                       外层品牌条（h48，持久壳，不随业务视图重建）
├─ a.fc                               左侧品牌 / Back to FC（float:left，宽 144px）
└─ a.eaSports                         右侧品牌（float:right，宽 128px）

main.ut-root-view
└─ section.ut-tab-bar-view.game-navigation
   ├─ nav.ut-tab-bar                  左侧栏（背景图 Logo@1x.png）
   │  └─ .ut-tab-bar-item.icon-*      视图入口按钮（见第 2 节）
   └─ section.ut-navigation-container-view
      ├─ .ut-navigation-bar-view.navbar-style-landscape.currency-purchase
      │                                业务导航栏（每次进页重建，见第 5 节）
      │  ├─ H1.title                   当前视图标题
      │  ├─ .view-navbar-currency       货币区
      │  │  ├─ .view-navbar-currency-coins
      │  │  ├─ .view-navbar-currency-points
      │  │  └─ .view-navbar-currency-event-token
      │  ├─ .view-navbar-clubinfo       俱乐部信息（-est / -name / badge / entitlement）
      │  └─ .view-navbar-right
      └─ .ut-navigation-container-view--content
                                       当前视图根（各 hub / 列表都挂在这里）
```

## 2. 路由特征与当前页判定

- **无 hash 路由**：`location.hash` 恒为空，视图切换是 EA 内部状态驱动，不能靠 URL 判断当前页。
- 判定当前页两个依据：侧栏 `.ut-tab-bar-item.selected` 的文本，加上导航栏 `H1.title` 的文本。

## 3. 侧栏视图入口

| 视图 | 按钮选择器 | 导航标题 | 内容根类名 |
|---|---|---|---|
| Home | `.icon-home` | Home | `.grid.layout-hub` |
| Squads | `.icon-squad` | Squads | `.ut-squads-hub-view` |
| Transfers | `.icon-transfer` | Transfers | `.TransfersHub` |
| Store | `.icon-store` | Store | `.ut-store-hub-view` |
| Club | `.icon-club` | Club | `.ut-club-hub-view` |
| SBC | `.icon-sbc` | SBC | `.ut-sbc-hub-view` |
| Evolutions | `.icon-evolution` | Evolutions | `.ut-academy-hub-view` |
| Settings | `.icon-settings` | Settings | `.ut-app-settings.ut-content-container` |

## 4. 各视图入口瓦片与子结构

### Home（`.grid.layout-hub`）

| 瓦片 | 类名 |
|---|---|
| FC Hub | `.ut-tile-hub-objective` |
| SBC | `.ut-tile-hub-sbc` |
| 新闻轮播 | `.ut-hub-messages-tile-view` |
| Evolutions | `.ut-tile-hub-academy` |
| Transfer List | `.home-hub-transfer-tile` |
| Active Squad | 通用 `.tile`（无专属标记） |
| Competitions | `.ut-tile-hub-gamemodeshub` |

### Squads（`.ut-squads-hub-view`）

- Active Squad 通用 `.tile`；`.squad-management-tile`；`.totw-tile`（Team of the Week）。

### Transfers（`.TransfersHub`）

- `.ut-tile-transfer-market`（Search the Transfer Market）
- `.ut-tile-transfer-list`（Transfer List）
- `.ut-tile-transfer-targets`（Transfer Targets）
- `.ut-tile-external-link`（外部跳转入口）

### Store（`.ut-store-hub-view`）

- `.ut-unassigned-tile-view`（Unassigned Items）
- `.packs-tile`（Packs）；`.items-tile`（Items）；`.points-tile`（Points）
- `.ut-store-web-redirect-tile-view`（网页跳转）；`.disabled-tile`（禁用位）

### Club（`.ut-club-hub-view`）

- `.players-tile`（Players）
- `.ut-tile-hub-undo`（Quick Sell Recovery）
- `.sbc-storage-tile`；`.consumables-tile`；`.staff-tile`（Managers）
- `.ut-tile-hub-customize`（Stadium）；`.ut-leaderboards-tile-view`

### SBC（`.ut-sbc-hub-view`）

- 分类筛选 chips：`.ea-filter-bar-item-view`（selected 态加 `.selected`），顺序 All / Favourites / Players / Upgrades / Challenges / Icons / Foundations。
- 挑战卡片上：`.btn-favorite`（收藏）、`.ut-image-button-control.info-btn`（详情）。

### Evolutions（`.ut-academy-hub-view`）

- 筛选 chips：`.ea-filter-bar-item-view`，顺序 My Evolutions / Evolutions / Training Camp / Rewards / Cosmetics / Roles++ / PlayStyles+ Lab。
- 等级领取按钮类名前缀 `.ut-academy-slot-tile-view--bu`；翻页 `.flat.pagination.prev`。

### Settings（`.ut-app-settings.ut-content-container`）

- `.ut-app-settings-persona-selector > .persona`：账户身份区。
- `.ut-app-settings-actions > .ut-button-group`：操作行（Select Language / Sign out / Playtime / Measurement System / About 等）。

## 5. 列表与详情通用模式

### 分栏布局

物品 / 转会类列表统一用 `.ut-split-view.sidebar-right`：左侧列表 `.ui-layout-left`，右侧详情 `section.ut-navigation-container-view.ui-layout-right`。

### 俱乐部物品列表（Club → Players）

```
.ut-pinned-list-container.ut-club-search-results-view
├─ .ut-list-header
│  ├─ .ut-list-header-title        列表标题（Players）
│  └─ .ut-list-header-action       头部操作（Search）
├─ .inline-list-select.ut-drop-down-control   排序下拉
└─ .paginated-item-list.ut-pinned-list
   ├─ ul.paginated                 行卡片列表
   └─ .ut-pagination-control-view   Previous / Next
```

### 转会列表（Transfers → Transfer List）

- `.ut-transfer-list-view.ui-layout-left` 内按分段排列 `.ut-sectioned-item-list-view`：Sold Items / Unsold Items / Available Items / Active Transfers。
- 段头操作按钮：Clear Sold、Re-list All、Add Player 等。

### 右侧详情

- `.DetailView.has-next`，顶部显示 "slide N of M"。

### 行卡片

- 行卡片统一类名：`.ut-item-view--main.ut-item-view`。

## 6. 球员卡片内部结构

```
.ut-item-view--main.ut-item-view
└─ .playerOverview
   ├─ .rating                       评分（如 91）
   ├─ .position                     位置（如 CM）
   ├─ .playStyle.chemstyle250       化学风格
   ├─ .fut_icon.icon_chemistry_first_owner
   └─ .main-view.name               球员名
```

## 7. 自定义 DOM 注入经验

- **持久壳**：`.fc-header-view` 挂载的节点在 Home → SBC → Home 往返中保留；需要常驻页面的元素挂这里。
- **重建层**：`.ut-navigation-bar-view` 和各 hub / content 每次进视图重建，启动时单次注入的节点会被清掉。必须挂目标视图的 `_generate` 生命周期（参照登录页 `UTLoginView.prototype._generate` 模式），每次生成先按固定 id 删除旧节点再插入新节点，防止重复堆叠。
- **版本徽标原型**（尚未写入源码）：固定 id `fsugg-version-badge`，锚点为 `.fc-header-view` 内 `a.fc` 之后；样式 `color:#36b84b`、14px、lineHeight 48px、float left、marginLeft 16px、whiteSpace nowrap、pointerEvents none。文案走 `notice.succeededVersion` 三语（简中 / 繁中 / 英文，默认英文）；版本号读 `GM_info.script?.version`，回退脚本内 `FSU_VERSION` 常量。
- 真实页面事件里区分 `cntlr.current/right/left`，切页后重新核对控制器引用；不要保留旧 view 引用。

## 8. 未覆盖与待复核

- 本次未打开：转会市场搜索表单与结果页、SBC 详情 / 填阵 / 提交页、组合包打开流程；这些页面的选择器需要下次遍历补录。
- 云主机环境无 WebGL，EA 浏览器检测不通过，不能在云主机做页面级验证；真机或本机内置浏览器为准。
- 内置浏览器没有 Tampermonkey 与 `GM_*` 接口，完整脚本注入前需先补存储 / 样式 / 请求 shim。
- EA 自身 CSP 曾拦截 blob worker；本次主页加载正常，后续打包动画或后台逻辑异常时留意。
- 以上类名为 2026-12-23 观察值，赛季更新后优先用现场 DOM 核对，不要把本文当永久契约。
