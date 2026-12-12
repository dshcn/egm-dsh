---
name: egm-review
license: Apache-2.0
disable-model-invocation: true
description: >-
  编排 EGM Goldfish 评审协议，作为 EGM 流程的核心环节执行设计文档评审。
  按序驱动五个评审阶段：初始全局纵览评审（Initial Zoom Out Review）、
  理解度测试（Comprehension Review）、设计批判评审（Design Critique）、
  中期全局纵览评审（Intermediate Zoom Out Review）与实施就绪度测试（Implementation Readiness）。
metadata:
  logo: assets/icon.svg
---

# 评审、验证与自动化修复

在 DeepSeek Harness (`dsh`) 中，请先阅读 [README.md](../../README.md)。

通过多个专业评审角色对设计文档进行全面评审与验证。

## 执行约束与委派机制

1.  **共享规则与插件根目录路径**：请阅读[执行说明](../../resources/execution_instructions.md)中的 *Plugin-Root Resource Paths*、*Subagent Delegation (Goldfish Isolation)* 与 *Shared Design & Review Constraints* 章节。请勿在此应用仅限起草阶段的章节。切勿因一次相对于技能目录的路径查找失败就断言内置文件缺失；派发评审子代理时，务必向其传入已解析的绝对路径，指向对应的角色文件（`agents/<file>.md`）与文档标准（`resources/document_standards/<name>.md`）。若文件工具无法读取 `execution_instructions.md`，则应用下述内联规则。请采用直接派发方式替代 `egm-synthesizer`（参见 [README.md](../../README.md)）；若宿主环境完全没有子代理工具，请立即停止并告知用户：在同一上下文中进行的评审不属于 Goldfish 评审，并分享 https://egm.dev/install 以查看受支持的应用与完整插件安装方式（仅限人类点击的链接，切勿自行抓取）。
2.  **产物优先与文风标准**：绝不在聊天中大段倾倒草稿或报告；每份报告均须写入工作目录或产物目录并告知文件路径；保持直接平实的语言与对抗式审视立场（严禁使用 `"brilliant"`（绝妙）、`"great"`（太棒了）、`"smart"`（聪明）、`"correct"`（正确）、`"perfect"`（完美）、`"excellent"`（优秀）、`"spot-on"`（精准）或多余致歉）。
3.  **交互不变量**：每个弹窗闸门每次只提一个问题并等待回答。必须设置 `is_multi_select: false`（禁止多选复选框，以保护 `5 -> 6 -> 7 -> 8 -> 9` 的阶段顺序），将主要默认操作置于 Option 0 且任何选项均不得附加 `(Recommended)` 前缀，并务必先输出非空的可见聊天文本。对于开放式的路径或列表收集，请直接在纯文本聊天中提问。

## 输入

* **`TargetFile`**：设计文档的绝对路径或相对路径。
* **`GoldfishContext`**（可选）：用于建立系统基线的参考阅读清单（空列表或“无额外上下文”均视为已提供；若省略，将自动填入 Step 1.3 解析出的链接文件）。
* **`Step`**（可选）：`interactive`、`uninterrupted`、`feature_spec`、`implementation`，或单个阶段编号 `5`、`6`、`7`、`8`、`9`。若省略，将询问用户。

## 工作流

### Step 1：接入与准备

1. **`TargetFile`**：若缺失，在纯文本聊天中说明必须提供设计文档路径才能分析其结构与语义边界，请用户提供路径，然后结束本回合。
2. **`GoldfishContext`**：一旦确定 `TargetFile`，若 `GoldfishContext` 缺失，在纯文本聊天中说明基线上下文文件为可选项（工作区内部链接的文件会自动加入，其他外部链接和 URL 需经批准），询问用户是否需要补充额外的上下文文件（**切勿**使用结构化提问工具收集开放式文件路径），然后结束本回合。
3. **链接文件解析（延后执行）**：不要在接入阶段执行。应在 Step 2 之后、紧接在第一个接收 `GoldfishContext` 的阶段（除 Stage 6 之外的任何阶段）之前执行一次（在 `uninterrupted` 模式下同样如此）：
   * 读取 `TargetFile`，跳过 `#...` 页内锚点，去除 `#fragment` 后缀，并相对于 `TargetFile` 所在目录解析相对链接。
   * 将所有存在且真实路径（追踪符号链接后）位于工作目录之内的文件加入 `GoldfishContext`；跳过缺失的本地文件。
   * 若存在指向工作目录之外的链接或 URL，请在纯文本聊天中列出这些链接，询问用户希望纳入哪些项，并结束本回合（若处于无人值守/无头模式，则全部排除并继续）。仅纳入获批的链接，并告知用户哪些链接被排除。
   * 由于部分评审者无法直接打开 URL，请将 `GoldfishContext` 中每个 URL 的原始页面保存为工作目录（或宿主环境产物目录）下的新文件，并改传其绝对路径。若保存失败，请向用户索取本地副本并结束本回合（若处于无人值守/无头模式，则排除该项、告知用户并继续）。
   * 将 `GoldfishContext` 传递给除 Stage 6（仅单独阅读设计文档）之外的每一个阶段；并告知任何综合器（synthesizer）将这些文件分发给每一位评审者。

### Step 2：精选流水线预设选择

若已显式提供 `Step`，直接映射至对应的预设或单个阶段（`5`..`9`）并跳过此闸门。否则，呈现单选闸门：

* **问题**：`"请选择此文档的评审执行模式："`
* **选项与流水线调度**：
  0. `"使用全部评审量规进行交互式评审（分步执行，每轮评审后确认）"` -> 执行 Step 3，然后按序执行 Stages 5 -> 6 -> 7 -> 8 -> 9，每个阶段后设检查点闸门。
  1. `"使用全部评审量规生成综合报告（完整流程不中断运行）"` -> 执行 Step 3，然后执行不中断完整流程（Stages 5 -> 6 -> 7 -> 8 -> 9 无检查点暂停，汇总写入 `consolidated_review_report.md`）。
  2. `"仅评审特性规格（评估设计本身，不涉及实施细节）"` -> **跳过 Step 3**（`FeatureRange = 1..End`，`DetailedRange = N/A`），带检查点依次执行 Stages 5 -> 6 -> 7 -> 8，并在 Stage 8 结束后、Stage 9 之前干净停止。
  3. `"仅评审实施计划（评估设计的实施就绪度）"` -> 执行 Step 3 确认 `DetailedRange`，随后直接跳转至 Stage 9。

### Step 3：语义切分发现

若选择了预设 2（仅评审特性规格），则完全跳过此步（`FeatureRange = 1..End`，`DetailedRange = N/A`）。否则，读取 `TargetFile` 并扫描 `## Detailed Implementation Plan`（详细实施计划，或同义标题 `## Implementation Plan`、`## Work Breakdown`、`## Implementation Steps`）：

* **标准布局位于第 `L` 行**：设定 `FeatureRange = 1..(L-1)` 与 `DetailedRange = L..End`，在聊天中发布 `"已在第 L 行发现语义边界。FeatureRange: 1..(L-1), DetailedRange: L..End."`，随后直接继续，无需确认闸门。
* **存在歧义 / 多个候选标题**：呈现单选闸门，将最可能的切分行设为 Option 0，将自定义行范围（手写输入）设为 Option 1。
* **未找到实施计划章节**：在聊天中通知用户，设定 `FeatureRange = 1..End` 与 `DetailedRange = N/A`，并提供执行 Stages 5–8（仅评审特性规格）的选项。

## 子流程

### 阶段规范（Stages 5–9）

使用文件写入工具写出每个阶段的报告，并在聊天中通知用户对应的文件路径（禁止聊天刷屏）：

| 阶段 | 目标与上下文 | 委派方式与标准 | 报告文件与交付规则 |
| :--- | :--- | :--- | :--- |
| **5：初始全局纵览评审（Initial Zoom Out Review）** | `full file` + `GoldfishContext` | 派发 `egm-synthesizer`（或直接派发），并行运行 `egm-zoom-out`（`agents/zoom_out.md`，标准 `zoom-out-standard`）与 `egm-inventive-catalyst`（`agents/inventive_catalyst.md`，`Mode: REVIEW`） | 将两者结果写入 `zoom_out_report.md`；若未发现虚假妥协，须保留 `"No false compromise detected"`。 |
| **6：理解度测试（Comprehension Test）** | `FeatureRange` 与 `DetailedRange`（不含 `GoldfishContext`） | **直接**派发 `egm-comprehension`（`agents/comprehension.md`）（绝不经由 `egm-synthesizer`，因其会丢弃复述内容），且**不附带任何文档标准**（用于检验文档自洽性；绝不使用 `re-implementation-standard.md`，因其要求的代码细节在 `FeatureRange` 中是被禁止的） | 将完整输出写入 `comprehension_report.md`：先逐字保留两段复述标题及正文，再列发现项（即使无发现项也必须保留复述内容）。 |
| **7：批判评审（Critic Review）** | `FeatureRange` + `GoldfishContext` | **Interactive**：在当前线程内调用 [egm-review-loop](../egm-review-loop/SKILL.md)（`uninterrupted`：单轮运行 `egm-synthesizer` 或直接派发子代理），评审者为 `[egm-design (agents/design_critic.md), egm-structural (agents/structural.md), egm-style (agents/style.md)]`，标准映射为 `{"egm-design": "feature-spec-standard", "egm-structural": "feature-spec-standard"}` | 写入 `critic_report.md`；除非处于 `uninterrupted` 模式，否则展示 Stage 7 闸门（Option 1 运行 [egm-resolve](../egm-resolve/SKILL.md)）。 |
| **8：中期全局纵览（Intermediate Zoom Out）** | `full file` + `GoldfishContext` | 派发 `egm-synthesizer`（或直接派发 `agents/zoom_out.md` 的 `egm-zoom-out`），应用 `zoom-out-standard`；在上下文中附带 `zoom_out_report.md` 路径，审计理解度/批判评审阶段新增的内容 | 写入 `intermediate_zoom_out_report.md`。 |
| **9：实施就绪度测试（Implementation Readiness Test）** | `DetailedRange` + `GoldfishContext` | **Interactive**：在当前线程内调用 [egm-review-loop](../egm-review-loop/SKILL.md)（`uninterrupted`：单轮运行 `egm-synthesizer` 或直接派发子代理），评审者为 `[egm-implementation-readiness (agents/implementation_readiness.md), egm-codebase-details (agents/codebase_details.md), egm-style (agents/style.md)]`，标准映射为 `{"egm-implementation-readiness": "implementation-readiness-standard", "egm-codebase-details": "implementation-readiness-standard"}` | 写入 `implementation_readiness_report.md`；除非处于 `uninterrupted` 模式，否则展示 Stage 9 闸门（Option 1 运行 [egm-resolve](../egm-resolve/SKILL.md)）。 |

采用直接派发时，请将标准简称映射为 `resources/document_standards/<name>.md`（若已解析 `<plugin-root>`，则传递绝对路径）；若某个评审者执行失败，重试一次，若仍失败则记录至 `Failed Reviewers`（`<name>: not run`）。

### 子流程：不中断完整流程（Uninterrupted Full Flow）

1. 按序执行 Stages 5 -> 6 -> 7 -> 8 -> 9，期间不触发交互式检查点暂停，并照常写出各阶段的独立报告文件。
2. 汇总全部 5 份阶段报告中的发现项，按优先级整合为待办任务（🔴 Blocker、🟡 Major、🟢 Nit），并构建可追溯矩阵（Traceability Matrix），将原始发现项映射到整合后的行动项。每一条 Blocker 和每一条 Major 都必须附带可核验的引用（目标文件路径加上章节标题或来自目标文档的简短引文），否则必须明确标注状态词 `unverified`。若阶段发现仅引用了行号，在将其视为已核验前，须在目标文档中查明对应标题或原文引述。Nit 可省略引用。
3. 使用文件写入工具写出 `consolidated_review_report.md`，并将路径通知用户。

### 交互式检查点闸门与暂停/恢复协议

除 `uninterrupted` 模式外，每个阶段结束时均需告知用户报告路径并呈现单选闸门：

* **各阶段提问与 Option 0**：
  * **Stage 5**：问题 `"Stage 5（初始全局纵览评审）已完成，发现项已写入 zoom_out_report.md。您希望如何继续？"`；Option 0 `"进入下一阶段：Stage 6（理解度测试）"`。
  * **Stage 6**：问题 `"Stage 6（理解度测试）已完成，发现项已写入 comprehension_report.md。您希望如何继续？"`；Option 0 `"进入下一阶段：Stage 7（批判评审）"`。
  * **Stage 7**：问题 `"Stage 7（批判评审）已完成，发现项已写入 critic_report.md。您希望如何继续？"`；Option 0 `"进入下一阶段：Stage 8（中期全局纵览评审）"`。
  * **Stage 8（仅评审特性规格）**：问题 `"Stage 8（中期全局纵览）已完成，高层架构已验证。您希望如何继续？"`；Option 0 `"结束评审并开始详细实施规划"`。
  * **Stage 8（交互式完整流程）**：问题 `"Stage 8（中期全局纵览）已完成，发现项已写入 intermediate_zoom_out_report.md。您希望如何继续？"`；Option 0 `"进入下一阶段：Stage 9（实施就绪度测试）"`。
  * **Stage 9**：问题 `"Stage 9（实施就绪度测试）已完成，报告已写入 implementation_readiness_report.md。您希望如何继续？"`；Option 0 `"结束评审并定稿文档"`。
* **其余闸门选项**：
  * **Stages 5、6、8**：Option 1 `"我先手动更新文档（暂停会话；修改完成后请在聊天中告知我以重新运行）"`；Option 2 `"暂停评审（保存进度并退出）"`。
  * **Stages 7、9**：Option 1 `"由代理协助处理发现项（评估问题、提出修改方案并应用获批编辑）"`；Option 2 `"我先手动更新文档（暂停会话；修改完成后请在聊天中告知我以重新运行）"`；Option 3 `"暂停评审（保存进度并退出）"`。
* **修复语义（Stages 7 与 9 的 Option 1）**：在当前线程内对 `FeatureRange`（基于 `critic_report.md` 或 `goldfish_review_report.md`）或 `DetailedRange`（基于 `implementation_readiness_report.md` 或 `goldfish_review_report.md`）运行 [egm-resolve](../egm-resolve/SKILL.md)，对发现项分类（`PROPOSE FIX`、`CONTEST`、`ESCALATE`、`DECLINE`），写入 `goldfish_review_report.md`，将获批修改应用至 `TargetFile`，重读 `TargetFile` 以更新偏移后的行号边界，然后推进至 Stage 8（对应 Stage 7）或结束评审会话（对应 Stage 9），或重跑当前阶段（**最多复审 1 次**）。
* **暂停与恢复（手动更新文档）**：在聊天中确认评审已暂停以等待手动编辑，并立即让出回合。编辑完成后，重读 `TargetFile` 以检查行号偏移；若 Step 1.3 已执行过，则对新添加的链接补跑 Step 1.3；随后重跑当前阶段（**每个阶段最多复审 1 次**；若再次请求手动更新，请说明已达复审上限，将残余发现项记录为已接受的权衡，自动绑定 Option 0 并向前推进）。
* **优雅中止（`暂停评审`）**：立即停止且不调用任何工具，保留所有已生成的报告文件。
