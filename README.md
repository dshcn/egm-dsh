<p align="center">
  <img src="icon.svg" width="64" height="64" alt="Elephant-Goldfish Model">
</p>

<h1 align="center">Elephant-Goldfish Model (EGM) — DeepSeek Harness 插件</h1>

<p align="center">带着上下文构思，用全新视角评审设计文档。</p>

本仓库是面向运行在 Node.js `>= 22` 上的 [DeepSeek Harness (`dsh`)](https://github.com/deepseek-ai/deepseek-harness) `>= 0.1.7-rc.2` 的自包含 Cordis 插件（`egm-dsh`，全中文技能、审查者角色与文档标准），基于 Cordis 插件运行时（`@deepseek-ai/cordis`）、技能注册表（`ctx.skills.register()`）、Agent Preset（`agent.cordis.yml` / `preset.yml`）以及子代理委派（`@deepseek-ai/dsh-tool-subagent`）。

- **Elephant（大象）** 掌握项目上下文与历史决策，负责探索需求与起草设计文档。
- **Goldfish（金鱼）** 审查者在无父会话上下文的全新只读子代理中独立审视文档与源码，暴露隐含假设与盲点。
- **你** 负责架构权衡、审批关卡与最终实施决策。

> 离线打包与单元测试**不能**证明真实工作流、只读工具强制限制或 Goldfish 隔离已经通过。在固定版本的 `dsh` 上完成实机安装、工作流运行与隔离验证之前，本插件保持实验性状态。

## 打包与安装

需要 Node.js `>= 22` 与 DeepSeek Harness `>= 0.1.7-rc.2`。

### 方式一：直接通过 `npm pack` 打包 `.tgz`

在仓库根目录直接运行：

```sh
npm pack
```

会生成自包含的 `egm-dsh-<version>.tgz`（内含 `package.json`、`cordis.patch.yml`、`icon.svg`、`LICENSE`、`README.md`、`lib/`、`skills/`、`agents/` 与 `resources/`），可直接安装到 DeepSeek Harness：

```sh
dsh plugin add ./egm-dsh-<version>.tgz
```

### 方式二：暂存安装并生成 Agent Presets

运行暂存脚本会将完整插件复制到新目录，并自动生成 9 个 DeepSeek Harness Agent Presets 与 profile 补丁，不会修改 `~/.dsh/` 或项目配置；若目标目录已存在或是悬空符号链接则直接拒绝，暂存失败时自动清理半成品目录：

```sh
node install.mjs /absolute/egm-dsh-candidate
dsh --version
```

生成目录包含：

- `/absolute/egm-dsh-candidate/plugin/`：自包含的 ESM Cordis 插件及完整的 `skills/`、`agents/`、`resources/`、`icon.svg`、`package.json`、`cordis.patch.yml`、`LICENSE` 与 `README.md`。
- `/absolute/egm-dsh-candidate/agent-presets/`：9 个 DeepSeek Harness Agent Preset（主协调者 `egm` 加上 8 个只读 Goldfish 审查者），各自包含 `preset.yml` 与 `agent.cordis.yml`。
- `/absolute/egm-dsh-candidate/cordis.patch.yml`：指向暂存插件目录的 Cordis profile 补丁，可直接合并到目标 profile。
- `/absolute/egm-dsh-candidate/installation.json`：记录包标识、最低宿主要求、`experimental` 状态以及全部插件文件的 SHA-256 校验和。

### 接入 DeepSeek Harness profile

1. 将暂存生成的 presets 复制或链接到 DeepSeek Harness 的 presets 目录（例如 `$DSH_HOME/.agent-presets/` 或 `~/.dsh/.agent-presets/`）：

   ```sh
   mkdir -p ~/.dsh/.agent-presets
   cp -R /absolute/egm-dsh-candidate/agent-presets/* ~/.dsh/.agent-presets/
   ```

2. 将 `/absolute/egm-dsh-candidate/cordis.patch.yml` 合并到目标 profile 的 `~/.dsh/profiles/<profile>/cordis.patch.yml`，或通过 `dsh plugin add` 安装：

   ```sh
   dsh plugin add /absolute/egm-dsh-candidate/plugin
   ```

   请注意：Cordis 补丁覆盖会整体替换目标条目的 `config` 对象而非深度合并，因此请确保 `egmRoot` 持续指向插件根目录。

3. 在项目目录启动 DeepSeek Harness 并选择 `egm` Agent Preset。切勿只复制 `skills/` 而不安装完整插件——技能在运行时需要读取 `agents/` 与 `resources/document_standards/`。

卸载方法：停止活动会话，从 profile 的 `cordis.patch.yml` 移除 `egm` 条目，删除 `~/.dsh/.agent-presets/` 中的 `egm*` 目录，并删除 `/absolute/egm-dsh-candidate`。

## 包含的技能

| 技能 | 用途 |
| :--- | :--- |
| [egm](skills/egm/SKILL.md) | 根据任务、项目上下文和可用工具自动选择或恢复合适的工作流 |
| [egm-brainstorm](skills/egm-brainstorm/SKILL.md) | 头脑风暴与 7 视角 Goldfish 概念压力测试，产出 `concepts_brief.md` |
| [egm-draft](skills/egm-draft/SKILL.md) | 逐章起草设计文档 `design_draft.md`，每章经人工确认后再继续 |
| [egm-review](skills/egm-review/SKILL.md) | 5 阶段独立 Goldfish 评审流水线（Zoom Out、Comprehension、Critic、Intermediate Zoom Out、Implementation Readiness） |
| [egm-review-loop](skills/egm-review-loop/SKILL.md) | 按自定义审查者与标准运行自动化多轮评审与修复闭环 |
| [egm-resolve](skills/egm-resolve/SKILL.md) | 汇总并逐项处理 Goldfish 审查发现，经人工确认后应用修改 |
| [egm-lite](skills/egm-lite/SKILL.md) | 面向小改动、局部重构和缺陷修复的轻量 5 步快速协议 |
| [egm-bootstrap](skills/egm-bootstrap/SKILL.md) | 自底向上递归为现有代码库生成或更新目录级 `README.md` 契约文档 |
| [egm-drift-report](skills/egm-drift-report/SKILL.md) | 对比已提交设计文档与当前源码，生成 `YYYY-MM-DD_DRIFT_REPORT.md` |

## 路径解析与委派规则

Cordis 插件为每个规范技能设置 `resourceBase: { kind: "directory", path: "<pluginRoot>/skills/<skill>" }`，根据每个技能的 `disable-model-invocation` frontmatter 设置 `invocation.modelInvocable`，并在正文前附加简短的路由头（标明解析后的插件根目录与本说明路径），保留规范 `SKILL.md` 正文原样不变。

路径解析规则：

- `agents/`、`resources/` 与 `README.md` 按 EGM 插件根目录解析。
- `references/` 按对应技能的规范目录解析。
- 用户目标文档与生成的报告按项目工作目录解析。严禁用项目内的同名文件替代插件内置 persona。

由 `egm` 主 preset 直接通过 `@deepseek-ai/dsh-tool-subagent`（`ctx.subagents`）委派 Goldfish 审查者：

- 每个审查者必须以**全新一次性（one-shot）**子代理启动，显式指定对应的只读审查者 `agentPreset`（`egm-codebase-details`、`egm-comprehension`、`egm-design`、`egm-implementation-readiness`、`egm-inventive-catalyst`、`egm-structural`、`egm-style` 或 `egm-zoom-out`）并启用 `read-only` 隔离。
- 严禁使用 `subagent_fork`，严禁恢复/复用已有的审查者会话。
- 等待前台执行完成。仅传递任务描述、资源绝对路径、目标文件及行号范围、文档标准和选定阅读清单；不得传递父会话历史、私密推理过程或记忆。
- 仅在规范阶段明确要求且显式提供路径时，才允许读取先前审查报告（例如 Stage 8 需要 `zoom_out_report.md`）；严禁主动检索未经请求的对话历史、记忆或早期审查发现。
- 任何未启动、未完成、必需文件无法读取或输出格式异常的情况，都必须按不完整审查（incomplete review）如实报告。
- 若原生全新上下文只读子代理委派不可用，必须立即停止；严禁在父会话中内联模拟 Goldfish 审查者。
- 由主 `egm` preset 直接综合审查结果并写入报告，不安装嵌套的 synthesizer preset。

在 brainstorm 后接 draft 时，必须先完成全部 7 个 brainstorm 审查者并将结果综合写入 `concepts_brief.md`，然后才进入起草阶段。在 review 流程中，必须在进入下一阶段前写入当前已完成阶段的报告。在执行 Step 8 之前，必须核实产物目录中已存在 `zoom_out_report.md` 并将其绝对路径传给审查者；若缺失则停止。

## 只读强制限制与隔离边界

每个生成的审查者 preset（`agent.cordis.yml`）都施加了三层结构边界：

1. **禁止注入指令文件**：审查者 preset 省略 `@deepseek-ai/dsh-agent-instructions`，避免将项目或用户指令文件注入 Goldfish 审查者上下文。
2. **最小化工具组合**：审查者 preset 仅挂载 `@deepseek-ai/dsh-tool-fs`（配置 `workspaceWrite: false`）与 `@deepseek-ai/dsh-tool-fs-search`，明确省略 `@deepseek-ai/dsh-tool-str-replace-editor`、`@deepseek-ai/dsh-tool-bash-persistent`、`@deepseek-ai/dsh-tool-subagent` 以及一切写入、Shell、网络或 MCP 插件。
3. **最小化运行时上下文**：审查者 preset 在 `@deepseek-ai/dsh-system-prompt` 中设置 `includeRuntimeContext: false`。

> 重要提示：在部分 DeepSeek Harness 构建版本中，`@deepseek-ai/dsh-tool-fs` 会将读写工具耦合在同一模块内，可能忽略或重命名 `workspaceWrite: false`。因此在将只读强制限制视为已验证之前，必须将每次审查者启动与 DSH 的 `read-only` 隔离级别搭配使用，并在目标 `dsh` 版本上运行负向写入探针验证宿主真正拒绝写入。

## 产物目录与人工审批关卡

遵循用户提示词或已加载指令文件中的 `EGM artifact directory: <path>` 配置。相对路径相对于项目工作目录解析。如果指令文件中设置的路径在跟随符号链接后解析到工作目录之外，必须在创建目录或写入前请求用户确认；如果用户拒绝或无人可确认，则回退到工作目录并说明原因。

严格保留规范技能中的每一个就绪确认、输入确认、章节审批与阶段审批关卡。当 DeepSeek Harness 当前界面不提供结构化提问工具时，在普通聊天中一次提出一个问题并等待用户回复。

## 开发、测试与实机验证清单

```sh
npm test
```

`npm test` 会离线验证 frontmatter 解析、`ctx.skills.register()` 行为、preset 组合、原子化暂存与 `npm pack` 打包。在固定 `dsh` 版本上进行实机验证时，建议按以下四项核查：

1. **安装与发现**：确认 `dsh --version` 与全部 9 个技能、9 个 preset 无报错加载。
2. **只读强制限制**：运行负向探针，要求 Goldfish 审查者子代理向工作区写入临时文件，验证是宿主工具层直接拒绝。
3. **全新上下文与指令隔离**：在父会话与项目指令文件中分别放置随机金丝雀标记，检查 DSH 子会话日志确认二者均未泄漏给审查者。
4. **端到端工作流**：在真实人工审批暂停下完整跑通 `/egm-brainstorm`、`/egm-draft` 与 `/egm-review` 并产出最终文档产物。

## 许可证

[Apache 2.0](LICENSE)。基于 [google/elephant-goldfish-model](https://github.com/google/elephant-goldfish-model) 适配。
