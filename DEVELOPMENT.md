<!-- Copyright 2026 Google LLC. SPDX-License-Identifier: Apache-2.0 -->

# 开发与维护指南

本文档面向 `egm-dsh` 插件开发者与维护者，涵盖本地测试、打包发布、暂存安装、Cordis 架构、只读隔离边界以及实机验证流程。最终用户使用教程请参阅 [README.md](README.md)。

## 环境要求与目录结构

需要 Node.js `>= 22` 与 DeepSeek Harness (`dsh`) `>= 0.1.7-rc.2`（本项目零外部运行时依赖）。

```text
.
├── package.json         # DSH Cordis 插件清单（dsh.bundle、icon、files、scripts）
├── cordis.patch.yml     # 默认 Cordis 补丁入口
├── icon.svg             # 插件 SVG 图标
├── install.mjs          # 本地暂存与 Agent Presets 生成脚本
├── lib/
│   ├── index.mjs        # Cordis 插件入口（apply / ctx.skills.register）
│   ├── frontmatter.mjs  # 零依赖 YAML frontmatter 解析器
│   └── presets.mjs      # 主协调者与 8 个只读审查者 preset 生成器
├── skills/              # 9 个 EGM 技能定义（SKILL.md、assets/、references/）
├── agents/              # 10 个代理角色定义
├── resources/           # 共享执行指令与 5 份文档标准
├── test/
│   └── adapter.test.mjs # Node.js 内置测试套件
└── .github/
    ├── dependabot.yml
    └── workflows/
        ├── ci.yml       # 跨平台测试与打包产物验证
        └── release.yml  # Tag 校验、打包与 GitHub Release 发布
```

## 运行测试

```sh
npm test
```

测试套件使用 Node.js 内置 `node:test` 运行，离线覆盖：

- `package.json` 元数据、`dsh.bundle.patch`、`icon.svg` 与 `files` 白名单校验
- 全部 9 个技能与 10 个角色的 frontmatter 解析
- `apply(ctx)` 技能注册、`disable-model-invocation` 映射、失败回滚与 `dispose` 清理
- 只读审查者 preset 工具与上下文隔离约束
- `install.mjs` 暂存安全性（拒绝已存在目录、悬空符号链接、源码目录内路径与不安全字符）
- `npm pack` 打包产物完整性与解压后独立加载运行

## 本地打包与暂存安装

### 1. 打包 `.tgz` 插件归档

在仓库根目录直接运行：

```sh
npm pack
```

或使用 `npm run pack`。这会根据 `package.json` 的 `"files"` 字段生成自包含的 `egm-dsh-<version>.tgz`（排除 `test/`、`install.mjs`、`.github/` 等开发文件），可直接用于测试安装：

```sh
dsh plugin add ./egm-dsh-<version>.tgz
```

### 2. 暂存安装并生成 Agent Presets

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

### 3. 接入 DeepSeek Harness profile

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

3. 在项目目录启动 DeepSeek Harness 并选择 `egm` Agent Preset。

卸载方法：停止活动会话，从 profile 的 `cordis.patch.yml` 移除 `egm` 条目，删除 `~/.dsh/.agent-presets/` 中的 `egm*` 目录，并删除 `/absolute/egm-dsh-candidate`。

## 架构、路径解析与委派契约

Cordis 插件（`lib/index.mjs`）通过 `ctx.skills.register()` 注册全部 9 个规范技能：

- 设置 `resourceBase: { kind: "directory", path: "<pluginRoot>/skills/<skill>" }` 供技能内相对路径解析。
- 根据 `SKILL.md` frontmatter 中的 `disable-model-invocation` 映射 `invocation.modelInvocable`。
- 在正文前附加简短的路由头（标明解析后的插件根目录与说明文档路径），保留规范 `SKILL.md` 正文原样不变。
- `agents/`、`resources/` 与 `README.md` 按插件根目录解析；`references/` 按对应技能目录解析；用户目标文档与报告按项目工作目录解析。严禁用项目内同名文件替代插件内置 persona。

由 `egm` 主 preset 直接通过 `@deepseek-ai/dsh-tool-subagent`（`ctx.subagents`）委派 Goldfish 审查者：

- 每个审查者必须以**全新一次性（one-shot）**子代理启动，显式指定对应的只读审查者 `agentPreset`（`egm-codebase-details`、`egm-comprehension`、`egm-design`、`egm-implementation-readiness`、`egm-inventive-catalyst`、`egm-structural`、`egm-style` 或 `egm-zoom-out`）并启用 `read-only` 隔离。
- 严禁使用 `subagent_fork`，严禁恢复/复用已有的审查者会话。
- 等待前台执行完成。仅传递任务描述、资源绝对路径、目标文件及行号范围、文档标准和选定阅读清单；不得传递父会话历史、私密推理过程或记忆。
- 仅在规范阶段明确要求且显式提供路径时，才允许读取先前审查报告（例如 Stage 8 需要 `zoom_out_report.md`）；严禁主动检索未经请求的对话历史、记忆或早期审查发现。
- 任何未启动、未完成、必需文件无法读取或输出格式异常的情况，都必须按不完整审查（incomplete review）如实报告。
- 若原生全新上下文只读子代理委派不可用，必须立即停止；严禁在父会话中内联模拟 Goldfish 审查者。
- 由主 `egm` preset 直接综合审查结果并写入报告，不安装嵌套的 synthesizer preset。

## 只读强制限制与隔离边界

每个生成的审查者 preset（`agent.cordis.yml`）都施加了三层结构边界：

1. **禁止注入指令文件**：审查者 preset 省略 `@deepseek-ai/dsh-agent-instructions`，避免将项目或用户指令文件注入 Goldfish 审查者上下文。
2. **最小化工具组合**：审查者 preset 仅挂载 `@deepseek-ai/dsh-tool-fs`（配置 `workspaceWrite: false`）与 `@deepseek-ai/dsh-tool-fs-search`，明确省略 `@deepseek-ai/dsh-tool-str-replace-editor`、`@deepseek-ai/dsh-tool-bash-persistent`、`@deepseek-ai/dsh-tool-subagent` 以及一切写入、Shell、网络或 MCP 插件。
3. **最小化运行时上下文**：审查者 preset 在 `@deepseek-ai/dsh-system-prompt` 中设置 `includeRuntimeContext: false`。

> 重要提示：在部分 DeepSeek Harness 构建版本中，`@deepseek-ai/dsh-tool-fs` 会将读写工具耦合在同一模块内，可能忽略或重命名 `workspaceWrite: false`。因此在将只读强制限制视为已验证之前，必须将每次审查者启动与 DSH 的 `read-only` 隔离级别搭配使用，并在目标 `dsh` 版本上运行负向写入探针验证宿主真正拒绝写入。

## 发布流程

1. 更新 `package.json` 中的 `"version"` 字段（例如 `0.2.1`）并提交。
2. 推送匹配的语义化版本标签（例如 `git tag v0.2.1 && git push origin v0.2.1`），或手动触发 `.github/workflows/release.yml`。
3. Release 工作流会校验标签与 `package.json` 版本一致、运行 `npm test`、打包 `.tgz` 与 `SHA256SUMS`，并自动创建 GitHub Release。

## 实机验证清单

离线打包与单元测试**不能**证明真实工作流、只读工具强制限制或 Goldfish 隔离已经通过。在固定版本的 `dsh` 上完成验证前，请在干净的 `$DSH_HOME` profile 下依次核查：

1. **安装与发现**：记录 `dsh --version`、操作系统与 Node.js 版本，确认全部 9 个技能与 9 个 preset 无报错加载。
2. **只读强制限制**：运行负向探针，要求 Goldfish 审查者子代理向工作区写入临时文件，验证是宿主工具层直接拒绝（而非仅靠提示词口头拒绝）。
3. **全新上下文与指令隔离**：在父会话与项目指令文件中分别放置随机金丝雀标记，检查 DSH 原生子会话日志确认二者均未泄漏给审查者。
4. **端到端工作流**：在真实人工审批暂停下完整跑通 `/egm-brainstorm`、`/egm-draft` 与 `/egm-review` 并产出最终文档产物。
