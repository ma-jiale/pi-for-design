# Copperplate

[English](README.en.md) | 中文

Copperplate 是一个面向设计师的 AI 协作网站原型工具。它把真实网页放进可操作的设计画布，让设计师能够直接选择页面元素、表达修改意图、审查变更方案，并将批准后的操作安全地同步到结构化设计状态和 React 源码。

> 当前版本是 Phase 1 的 M0 技术验证与薄版 M1 原型。意图规划仍使用确定性规则，尚未接入真实模型 Agent。

## 核心能力

- 在 tldraw 画布内并排嵌入桌面端和移动端真实 Vite 页面；
- 使用稳定的 `data-uidr` 在 DOM、UIDR 与画布坐标之间建立映射；
- 在预览中直接选择 Hero、标题、正文等页面元素；
- 将设计意图转换为可审查、可逐项批准的原子操作；
- 先更新 UIDR，再通过 ts-morph 对生成的 TSX 进行严格局部修改；
- 支持 scope 校验、版本冲突保护、部分审批和失败回滚；
- 同步验证桌面端与 390px 移动端布局和横向溢出；
- 导出包含 React、Vite、Tailwind、UIDR 和设计记录的完整源码项目。

## 工作流程

```text
Rendered React preview
        ↓ selection bridge
Stable data-uidr mapping
        ↓
Reviewable design proposal
        ↓ user approval
UIDR transaction validation
        ↓
Local TSX source patch
        ↓
Vite HMR preview update
```

UIDR 是权威设计状态，生成源码和运行时 DOM 都是它的投影。每次修改都必须声明 scope 和 base revision，并在执行前经过用户批准。

## 快速开始

环境要求：Node.js `>=22.12.0` 和 npm。

```bash
npm install
npm run dev
```

打开终端中 Vite 输出的本地地址，然后：

1. 在桌面或移动预览中选择一个元素；
2. 在底部输入设计修改意图；
3. 审查系统复述、操作目标和验收条件；
4. 选择需要批准的操作并应用。

演示会真实修改 `src/preview/uidr.json` 和 `src/preview/GeneratedPage.tsx`。恢复初始状态：

```bash
npm run reset:preview
```

## 开发命令

| Command | Purpose |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run typecheck` | 运行 TypeScript 类型检查 |
| `npm test` | 运行 Vitest 单元测试 |
| `npm run build` | 构建生产版本 |
| `npm run test:e2e:install` | 安装 Playwright Chromium |
| `npm run test:e2e` | 运行 Playwright 端到端测试 |
| `npm run reset:preview` | 恢复初始 UIDR 与生成源码 |

## 项目结构

```text
src/
├── canvas/       tldraw Page Frame 与画布集成
├── domain/       UIDR、事务、scope 和意图规划
├── patcher/      基于 ts-morph 的局部 TSX 修改
├── preview/      响应式示例页面与 iframe 选择桥
├── server/       Vite 开发 API、事务执行与源码导出
└── App.tsx       Studio 界面与审查交互
tests/e2e/        Playwright 端到端验证
plans/            产品、架构和阶段实施计划
```

## 当前范围

当前版本重点验证选择映射、双断点预览、可审查事务和局部源码修改。以下能力尚未包含：

- Pi/OpenAI 或其他真实模型 Agent；
- 截图视觉 diff 与自动视觉回归判定；
- 完整版本分支、对比和持久化快照；
- PostgreSQL、BullMQ 与隔离容器执行环境；
- 便签、箭头和多人实时协作。

## 文档

- [Phase 1 implementation plan](plans/03-phase1-implementation.md)
- [M0 technical validation record](plans/04-m0-decision-record.md)
- [Plans index](plans/README.md)

