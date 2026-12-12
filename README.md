<p align="center">
  <img src="icon.svg" width="64" height="64" alt="Elephant-Goldfish Model">
</p>

<h1 align="center">Elephant-Goldfish Model (EGM) — DeepSeek Harness 插件</h1>

<p align="center">带着上下文构思，用全新视角评审设计文档。</p>

**EGM** 是一套面向 [DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness) 的中文设计协作与评审插件，把软件设计拆成三个清晰的角色：

- **Elephant（大象）**：保留你的项目上下文、需求背景与历史决策，陪你一起构思并起草方案。
- **Goldfish（金鱼）**：在**没有先前对话记忆**的全新只读子代理中独立审查文档与源码，像刚加入团队的新成员一样挑出隐含假设、逻辑漏洞与实施风险。
- **你**：在每个关键节点拍板架构权衡、审批章节内容，并决定最终要实现什么。

## 安装

需要 DeepSeek Harness (`dsh`) `>= 0.1.7-rc.2`（Node.js `>= 22`）。

1. 前往本仓库的 **Releases** 页面下载最新的插件压缩包 `egm-dsh-<version>.tgz`。
2. 在终端中安装插件：

   ```sh
   dsh plugin add ./egm-dsh-<version>.tgz
   ```

3. 重启 DeepSeek Harness 会话，即可在项目中使用全部 EGM 技能。

> 请安装完整插件包，不要只单独复制某个 `SKILL.md`——技能在运行时需要读取内置的审查者角色与文档标准。

## 快速上手教程

### 场景一：不确定从哪一步开始

直接输入 `/egm` 并描述你的任务，插件会根据当前项目状态与你提供的文档，自动选择或继续最合适的工作流：

```text
/egm 帮我评审 docs/designs/webhook.md 并整理修改建议
```

### 场景二：你已经有一份设计文档、README 或 PR 计划

想在写代码前用独立视角挑毛病，运行 5 阶段 Goldfish 评审：

```text
/egm-review docs/designs/webhook.md
```

评审按阶段推进（整体精简 → 盲测理解 → 深度批评 → 中期复核 → 实施就绪度）：
1. 每个阶段会把详细发现写入独立的 Markdown 报告文件（例如 `zoom_out_report.md`、`critic_report.md`），并在聊天中给出文件路径，不会把长篇报告直接刷屏到对话里。
2. 每个阶段结束后都会暂停，由你决定继续下一阶段、先修订文档，还是暂停评审。
3. 如需按报告逐项修改文档，运行：

   ```text
   /egm-resolve
   ```

   插件会先列出每条建议修改与争议项，经你明确批准后才修改文件。

想检查已有设计文档和当前代码是否脱节，运行：

```text
/egm-drift-report docs/designs/
```

插件会对比文档与源码，输出带日期的差异报告 `YYYY-MM-DD_DRIFT_REPORT.md`，由你决定更新文档还是修改代码。

### 场景三：你只有一个想法，还没有文档

以“为项目新增 Webhook 投递功能”为例，按 3 步从想法走到可评审的设计稿：

1. **头脑风暴与概念压测**

   ```text
   /egm-brainstorm 为项目增加 Webhook 投递功能，需要考虑失败重试与重复事件幂等。
   ```

   先通过几轮提问理清边界与权衡，再由 7 个不同视角的 Goldfish 审查者独立挑刺，最终将共识写入 `concepts_brief.md` 等待你确认。

2. **逐章起草设计文档**

   ```text
   /egm-draft
   ```

   基于 `concepts_brief.md`（或你提供的笔记）逐章起草 `design_draft.md`。每写完一章都会暂停等你审阅，确认后再继续下一章。

3. **独立评审与修订**

   ```text
   /egm-review design_draft.md
   ```

   用全新视角的 Goldfish 审查者检验成稿，再通过 `/egm-resolve` 处理需要采纳的修改建议。审批通过后，即可让助手开始编码实现。

### 场景四：小改动、局部重构或缺陷修复

不需要写完整设计文档时，使用轻量 5 步快速协议：

```text
/egm-lite 优化订单超时重试逻辑，避免并发重复扣款
```

## 全部技能一览

| 技能 | 适用场景 |
| :--- | :--- |
| [/egm](skills/egm/SKILL.md) | 统一入口：根据你的任务和项目上下文自动选择或恢复工作流 |
| [/egm-brainstorm](skills/egm-brainstorm/SKILL.md) | 探索想法、压测概念并生成 `concepts_brief.md` |
| [/egm-draft](skills/egm-draft/SKILL.md) | 逐章起草设计文档 `design_draft.md` |
| [/egm-review](skills/egm-review/SKILL.md) | 5 阶段独立 Goldfish 设计评审流水线 |
| [/egm-review-loop](skills/egm-review-loop/SKILL.md) | 自定义审查者与文档标准，运行多轮自动化评审与修订闭环 |
| [/egm-resolve](skills/egm-resolve/SKILL.md) | 汇总审查发现，经你审批后应用文档修改 |
| [/egm-lite](skills/egm-lite/SKILL.md) | 面向小迭代、规范修订、局部重构与 Bug 修复的轻量 5 步协议 |
| [/egm-bootstrap](skills/egm-bootstrap/SKILL.md) | 自底向上递归为现有代码库生成或更新目录级 `README.md` 契约文档 |
| [/egm-drift-report](skills/egm-drift-report/SKILL.md) | 对比已提交文档与当前代码库，生成漂移报告 |

## 自定义产物输出目录

默认情况下，草稿与审查报告会写入当前项目工作目录。如果你想把中间产物统一放到指定子目录（例如 `.dev/docs`），只需在你的提问中或项目指令文件（如 `AGENTS.md`）里加上一行：

```text
EGM artifact directory: .dev/docs
```

- 相对路径会基于当前项目工作目录解析。
- 如果指令文件中的路径解析到工作目录之外，插件会在创建或写入前先请你确认；若你拒绝，则回退到当前工作目录。
- 最终定稿的设计文档仍建议提交到项目的 `docs/designs/` 目录。

## 使用说明与边界

- **独立评审保障**：Goldfish 审查必须运行在独立的全新只读子代理中。如果当前会话环境不支持独立只读子代理，评审会主动停止并提示，不会在原对话里“假装独立评审”。
- **人工审批关卡**：头脑风暴确认、逐章起草、评审阶段切换以及修改落盘都会暂停等待你确认，AI 不会越权替你做架构决定。
- **定位说明**：EGM 帮助你尽早发现设计盲点与需求歧义，不能替代单元测试与代码审查。

## 开发与贡献

如果你需要从源码构建、本地测试、打包 `.tgz`、配置自定义 Agent Presets 或了解 Cordis 插件架构与隔离验证清单，请参阅 [DEVELOPMENT.md](DEVELOPMENT.md)。

## 许可证

[Apache 2.0](LICENSE)。基于 [google/elephant-goldfish-model](https://github.com/google/elephant-goldfish-model) 适配。
