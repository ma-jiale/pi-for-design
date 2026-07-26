# M0 技术验证记录

> 日期：2026-07-26  
> 版本：Copperplate v0.1（M0 + 薄版 M1）  
> 依据：[03-phase1-implementation.md](03-phase1-implementation.md) 的 S1–S3

## 结论摘要

第一版已把三个 spike 组合成同一条可运行链路：

```text
tldraw Page Frame
  → Vite iframe 真实页面
  → data-uidr 点击 / Shift 多选
  → DOM rect 换算为画布坐标
  → 设计师输入意图
  → 复述 + 原子操作审批
  → UIDR revision/scope 校验
  → ts-morph 精确修改生成 TSX
  → 手机与桌面 iframe 同步更新
```

静态结构验证已完成：UIDR JSON 可解析，包含 95 个节点；所有 children 引用有效；源码中 71 个静态 `data-uidr` 无重复；Hero 三种补丁目标均具有唯一 AST 定位点；UIDR 与源码 seed 均逐字一致。

第一版同时提供源码 ZIP 导出：浏览器可下载独立的 React + TypeScript + Vite + Tailwind 工程，其中包含当前生成页面、样式、UIDR 快照和设计决策记录。M3 仍需补上“在干净容器里安装、构建、测试通过后才允许导出”的质量闸门。

正式的浏览器性能数据、TypeScript 构建、Vitest 与 Playwright 结果需要在 npm 依赖成功安装后补录。当前执行环境的外部命令审批后端持续返回 503，因此本记录不把“已实现”误写成“已达到 60fps”。

## S1：画布嵌入真实预览

实现：

- tldraw 自定义 `PageFrameShape`；
- 同一 Vite 应用提供 Studio 与 `preview.html` 两个入口；
- 桌面 frame 使用 1180 × 760，手机 frame 使用 390 × 844；
- iframe 保持真实 CSS viewport，画布只负责平移、缩放和编排；
- Studio 采样 `requestAnimationFrame`，低于 30fps 时显示红色状态；
- 预览通过受控 `postMessage` 传递选择和几何信息，不直接跨 frame 读写 DOM。

架构决定：第一版采用“同源双入口”减少构建 Worker 尚未完成时的端口与 CORS 噪音。M1 接入独立沙箱后，消息协议保持不变，只替换 iframe URL。

待测通过标准：

- 常规缩放/平移目标 60fps，底线 30fps；
- iframe 可滚动、可点选，链接和按钮在设计模式下不误导航；
- 桌面与手机 frame 可同时存在且互不污染 viewport。

## S2：UIDR、DOM 与画布坐标映射

实现：

- 编译产物的关键 JSX 注入稳定 `data-uidr`；
- 点击选择最近的 `[data-uidr]`；Shift 点击维护多选；
- 父窗口向两个 frame 广播选择，确保跨断点同步高亮；
- frame 回传元素 viewport rect、document rect、overflow 与 viewport 指标；
- Studio 使用 Page Frame 的画布位置与 42px chrome 偏移，将 DOM rect 换算为 tldraw page 坐标；
- UIDR 领域层提供子树遍历和共同父节点查找。

静态结果：

- UIDR 节点：95；
- 静态 JSX locator：71；
- 关键链路 `node_page / node_nav / node_hero / node_hero_title / node_hero_body / node_hero_visual` 均唯一；
- UIDR children 悬空引用：0；
- HeroVisual 使用组件调用上的字面量 locator，运行时把 ID 透传到实际 DOM，避免 AST 重复定位。

架构决定：源码映射不永久依赖行号。稳定 ID 是主键，文件与 AST 路径可重建；行号仅作为展示信息。

## S3：ts-morph 局部补丁

实现三类操作：

1. `set_text`：只允许空节点、单一静态 JSXText 或静态字符串表达式；
2. `set_class`：只替换目标 `className` initializer；
3. `set_prop`：只替换或插入指定 JSX prop，禁止修改 `data-uidr`。

安全约束：

- 事务必须引用当前 UIDR `revision`，旧版本返回 409；
- 先用 UIDR 树扩展 scope，再用 JSX 祖先链二次验证；
- 支持 `approved` 与 `partially_approved`，部分审批必须完整列出接受/拒绝的 operation id；
- 先计算下一份 UIDR，再生成源码补丁；落盘失败会恢复原 UIDR；
- 写文件采用同目录临时文件 + rename，避免半写入；
- 返回每次操作前后的精确偏移、修改文本和上下文片段，供后续视觉/代码 diff 使用。

架构决定：UIDR 始终是权威。ts-morph 不是另一个状态源，而是把已经批准的 UIDR 事务投影到规整生成代码的执行器。

## 响应式验证样例

Morrow Coffee 预览不是桌面等比缩小：

- 桌面导航链接在手机端隐藏，换成菜单按钮；
- Hero 从双栏改成纵向，并重新安排视觉与文案顺序；
- CTA 从横排改为整宽纵排；
- 商品、产地、文章、订阅与页脚均切换为移动端专用结构；
- bridge 会报告 document 与 viewport 宽度差，Studio 将横向溢出作为事务验收状态。

## 后续动作

1. 安装依赖后执行 `npm run typecheck && npm test && npm run build`；
2. 安装 Chromium 后执行 `npm run test:e2e`，记录 S1 帧率和 S2 点击命中数据；
3. M1 将预览迁入独立构建 Worker/沙箱，复用现有消息协议；
4. 用同一 schema 实现 UIDR → React/Tailwind 项目生成，而不是只维护 seed；
5. M2 接入截图 diff、圈选/箭头/便签和真正的模型规划器；
6. 在产品化或对外分发前完成 tldraw 当前版本商业许可复核。
