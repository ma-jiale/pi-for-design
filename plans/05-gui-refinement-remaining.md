# GUI 优化 — 剩余工作计划书

> 状态：`src/App.tsx` 与 `src/preview/selectionBridge.ts` 已完成修改并落盘。
> 本文档列出**尚未修改**的部分。在完成第 1、2 节之前，界面会因缺少 CSS 类而错乱，e2e 会因按钮名变更而失败——请按顺序完成。

## 已完成（供对照，勿重复改）

- `src/App.tsx`：英文化全部 UI 字符串与意图关键词（crowded/spacing/airy、green/sage、引号提取三分支）；toast 改为 `{id, message, tone}` 队列（`showToast` helper，含 timer 清理）；缩放百分比用 tldraw `useValue` 订阅；移除 Undo 按钮、FPS 徽章及 `useFps`；图层树折叠（`collapsedIds` + `.layer-toggle` 按钮）与搜索（`layerQuery` 过滤为扁平列表）；History 非初始项 `disabled` + title 提示；提案操作行显示节点 label（`.operation-target`，带 `data-target`/`title`）、`onMouseEnter/Leave` 发 `preview:hover`；composer 自动增高（max 120px）、默认值为空、`apiReady=false` 时禁用并显示离线提示。
- `src/preview/selectionBridge.ts`：新增 `HOVER_ATTRIBUTE = "data-preview-hover"`、`isInboundHoverMessage`（匹配 `preview:hover`/`hover`）、`hoveredNodeIds` 状态；`paintSelection` 同时绘制 hover 属性；`onMessage` 优先处理 hover 消息（不回发、不改选中）。

## 1. `src/preview/preview.css` — hover 高亮样式

在选中样式（第 58 行附近 `[data-preview-selected="true"]`）旁新增：

```css
[data-preview-hover="true"]:not([data-preview-selected="true"]) {
  outline: 2px dashed #f2a33c !important;
  outline-offset: -2px !important;
}
```

与选中的实线蓝色（`#5367ff`）区分；选中态优先。

## 2. `src/styles.css` — 配套样式（App.tsx 新类名的落地）

### 2.1 Design token
`:root` 中新增 `--danger: #b3402a;`。

### 2.2 Toast 语义色（`.toast` 在 ~1427 行）
```css
.toast { border-left: 3px solid #d9d3cc; }
.toast--success { border-left-color: var(--green); }
.toast--error { border-left-color: var(--danger); color: #7a2e1d; }
```
（`.toast--info` 可不写规则，走默认。）

### 2.3 图层行重构（原 `.layer-row` 在 ~427–470 行）
JSX 结构已从单个 `<button.layer-row>` 变为：
```html
<div class="layer-row [is-selected]" style="padding-left:…">
  <button class="layer-toggle [is-collapsed]"><ChevronDown/></button>  <!-- 或 <span class="layer-spacer"/> -->
  <button class="layer-select"><span class="layer-role">◫</span><span>Label</span></button>
</div>
```
- `.layer-row` 改为 flex 容器（`display:flex; align-items:center; gap:4px;`），保留原 hover / `.is-selected` 背景色规则（选择器不变，仍作用于 div）。
- 原 button 上的字体/颜色/内边距样式迁移到 `.layer-select`：`flex:1; display:flex; align-items:center; gap:8px; background:none; border:0; text-align:left; cursor:pointer; padding: 4px 0;` 继承原字号与颜色。
- `.layer-toggle`：`width:16px; height:16px; display:grid; place-items:center; border:0; background:none; color:var(--muted); cursor:pointer; border-radius:4px;`
- `.layer-toggle svg { transition: transform 120ms ease; }`；`.layer-toggle.is-collapsed svg { transform: rotate(-90deg); }`
- `.layer-spacer` 保持宽 16px 占位（核对现有 ~453 行规则）。
- 新增 `.layer-empty { padding: 10px 12px; color: var(--muted); font-size: 11px; }`（搜索无结果提示）。

### 2.4 搜索框（`.sidebar-search` 在 ~357–390 行）
- 移除/失效 `.sidebar-search kbd` 规则（JSX 已删 `<kbd>⌘F</kbd>`）。
- 若有针对 `input[disabled]` 的样式一并清理（输入框现已启用）。
- 新增 `.sidebar-search-clear`：小号无边框按钮，`color:var(--muted)`，hover 变 `--ink`，绝对定位或 flex 排在行尾均可。
- `.sidebar-section-label button` 规则已无对应元素（`•••` 已删），可删除。

### 2.5 History 禁用态（`.history-item` 附近）
```css
.history-item:disabled { opacity: 0.55; cursor: default; }
.history-item:disabled:hover { background: transparent; }  /* 取消 hover 效果，按现有 hover 规则调整 */
```

### 2.6 Composer（`.composer-main textarea` 在 ~871 行）
- `max-height: 120px; overflow-y: auto;`（与 App.tsx 的 `COMPOSER_MAX_HEIGHT = 120` 对应）。
- `textarea:disabled { opacity: .6; cursor: not-allowed; }`
- 新增 `.composer-offline { color: var(--danger); }`（或琥珀色警示，任选其一）。

### 2.7 提案操作目标（原 `.operation-list label code`）
JSX 中 `<code>` 已改为 `<span class="operation-target">`（显示人类可读 label）。将原 code 规则改写/新增：
```css
.operation-target { display: block; margin-top: 2px; font-size: 10px; color: var(--muted); }
```
不再用等宽字体（内容是 label 而非 ID；ID 在 title tooltip 里）。

### 2.8 清理死规则
- 删除 `.fps-badge` 全部规则（~220–247 行）及共享选择器列表中的引用（~81 行）。
- 全文 grep `fps-badge` 确认无残留。

## 3. `index.html`

第 2 行 `lang="zh-CN"` → `lang="en"`。

## 4. `tests/e2e/m0.spec.ts`

两处涉及提交流程的用例（"maps a rendered DOM selection…" 不受影响）：

1. **按钮名**：`getByRole('button', { name: '提交设计修改意图' })` → `{ name: 'Submit design intent' }`。
2. **composer 不再有默认预填**，提交前必须先输入英文意图：
   ```ts
   await page.getByLabel('Design intent').fill('Too crowded — give the title more breathing room')
   ```
   该文案命中 crowded 分支，产出与原中文默认值相同的两个操作（node_hero / node_hero_title）。
3. **操作目标断言**：`.proposal-card .operation-list code` 选择器已不存在，改为：
   ```ts
   const targets = page.locator('.proposal-card .operation-list .operation-target')
   await expect(targets).toHaveCount(2)
   await expect(targets.nth(0)).toHaveAttribute('data-target', 'node_hero')
   await expect(targets.nth(1)).toHaveAttribute('data-target', 'node_hero_title')
   ```
4. 第 27/38 行 `getByText('node_hero_body', { exact: true })` 仍然有效（selection card 的 `<code>` 保留了原始 ID），无需改。
5. （可选）补一条 hover 高亮用例：hover 操作行后断言 iframe 内元素带 `data-preview-hover="true"`。

**不改**：`src/domain/intent-planner.ts` 及其单测（未接入 UI，中文正则保留不影响）、`GeneratedPage.tsx`、服务端代码。

## 5. 验证清单

1. `npm run typecheck`
2. `npm test`（domain/patcher/server 单测应全绿——本次未触及这些模块）
3. `npm run test:e2e`（3 个用例）
4. 手动/截图验证（可复用 Playwright 截图脚本，dev server 跑在 screen 会话 `copperplate-demo`）：
   - 界面无中文残留；滚轮/触控板缩放后百分比实时变化
   - 连续触发两次 toast，第二条不被提前清掉；失败 toast 带红色左边框
   - 图层树折叠/展开、搜索过滤、搜索清空按钮可用
   - 提交英文意图三分支（crowded / green / 带引号文案）→ 提案卡片显示节点 label；悬停操作行或图层行时对应 iframe 元素出现橙色虚线高亮
   - History 非初始项呈禁用态且 tooltip 为 "Version rollback coming in M1"
5. 验证通过后按 AGENTS.md 流程重启 screen 会话加载新代码（HMR 通常已生效，重启为保险）。
