# Copperplate

Copperplate 是一个面向设计师的 AI 协作网站原型工具。本仓库当前实现阶段一的第一个可运行版本：**M0 三项技术验证 + 薄版 M1 交互闭环**。

第一版刻意验证最危险、也最能决定后续架构的三件事：

- tldraw 画布内同时嵌入桌面与手机两个真实 Vite 页面；
- 页面元素通过稳定的 `data-uidr` 与 UIDR 节点、画布坐标对应；
- 设计事务先更新 UIDR，再由 ts-morph 对生成 TSX 做严格局部补丁。

## 运行

```bash
npm install
npm run dev
```

打开 `http://localhost:5173`。在任一预览中点击 Hero、标题或正文，输入修改意图；系统会先复述并列出原子操作，支持逐项勾选后再应用。

常用检查：

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e:install
npm run test:e2e
```

演示会真实修改 `src/preview/uidr.json` 和 `src/preview/GeneratedPage.tsx`。恢复初始状态：

```bash
npm run reset:preview
```

## 当前实现

- UIDR v0.1、事务、部分审批、scope 扩展、版本失配保护；
- tldraw Page Frame 自定义 shape，桌面 1180px 与手机 390px 并排；
- iframe 选区桥接、Shift 多选、DOM rect → 画布坐标换算；
- 高质量响应式咖啡品牌落地页，移动端重组导航、Hero 与内容栅格；
- 确定性意图规划基线，以及“先复述、后执行”的审批卡片；
- ts-morph 的文案、`className`、组件 prop 三类局部补丁；
- UIDR 先提交、源码失败时回滚，事务按 revision 串行化；
- 双断点溢出报告、FPS 采样、领域/补丁器/API/端到端测试；
- 浏览器直接导出完整 React/Vite/Tailwind 源码 ZIP，包含 UIDR 与设计决策记录。

## 本版本不包含

Pi 模型接入、截图视觉 diff、完整版本快照、导出前干净容器验证、PostgreSQL、BullMQ 与容器沙箱均按计划留在 M1–M3。界面中的便签与箭头也明确标记为 M2，而没有用占位行为冒充完成。

权威计划见 [阶段一实施计划](plans/03-phase1-implementation.md)，M0 结论见 [技术验证记录](plans/04-m0-decision-record.md)。
