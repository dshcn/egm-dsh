---
name: egm-review-loop
license: Apache-2.0
disable-model-invocation: true
description: >-
  通过自动化多代理评审循环执行 Elephant-Goldfish Model（EGM，大象-金鱼模型）中的
  对抗式评审流程，依据定性标准与结构模板审计文档并自动应用已批准的修复。适用于评审
  设计文档、README、功能规范、实现计划，或核查文档完整性与行文语调。
metadata:
  logo: assets/icon.svg
---

# Goldfish 评审：循环编排驱动器（Loop / Orchestration Driver）

在 DeepSeek Harness (`dsh`) 中，请先阅读 [README.md](../../README.md)。

## 概述

本技能作为核心编排引擎，驱动多代理评审循环。它协调两种截然不同的代理记忆模型：

*   **Goldfish（金鱼 / 对抗式审计者）**：在隔离、全新的上下文窗口中启动的子代理，不受历史偏见干扰，专门捕捉未明言的隐含假设。
*   **Elephant（大象 / 持久化处置者）**：保有完整项目知识的主代理上下文，负责评估评审发现项并应用已批准的修复。

驱动器负责管理参数接入、解析评审者与标准路径、在每轮迭代前无条件重新解析目标行号范围、按配置并发启动专职 Goldfish 审计子代理，并与 Elephant 上下文协作完成问题处置。

## 子代理委派（Delegation）

Goldfish 运行在不含任何对话历史的全新上下文中。请使用 DeepSeek Harness 的子代理工具生成全新一次性（one-shot）只读审查者子代理。每个子代理定义在 `agents/<file>.md` 中，请使用其 frontmatter 里的 `name`（例如 `egm-zoom-out`）作为只读 `agentPreset` 并启用 `read-only` 隔离；否则请生成通用只读子代理，并指示其首先阅读对应的角色定义文件。将提示词原样传入并等待报告返回。请采用直接派发（Direct Dispatch）而不是综合器（Synthesizer），详见 [README.md](../../README.md)。如果宿主环境完全不提供子代理工具，请立即停止并告知用户：在同一上下文中进行的评审不是 Goldfish 评审，并分享 https://egm.dev/install 供其了解受支持的应用与完整插件安装方式（此为仅供人类查阅的链接，请勿抓取该页面）。

## 输入参数

调用方或用户精确提供以下参数：

*   **`TargetFile`**：目标文档的绝对路径或相对路径。
*   **`SemanticTarget`**：语义定位描述字符串（例如：*“定位包含 SS-ID 'S1.12' 的 H4 区块”*），或 `full file`。
*   **`Reviewers`**：评审者名称列表（简名或文件路径）。
*   **`Standards`**：评审者名称到标准名称（简名或文件路径）的映射。
*   **`GoldfishContext`**：提供给评审者用于建立认知基线的阅读清单（源文件、目录或文档 URL）。调用方传入的空列表视为已提供，切勿再次向用户索要。部分评审者无法访问 URL，因此在第一轮评审之前，请先将每个 URL 的原始页面保存为工作目录（或宿主产物目录）中的新文件，并改为传递其绝对路径。若某页面无法保存，请向用户索要本地副本并结束本轮；若无人可响应（例如无头运行 headless run），则略过该项、告知用户并继续执行。

## 路径与标准解析逻辑

解析 `Reviewers` 与 `Standards` 中的名称时遵循以下规则：

*   **评审者简名（Reviewer Shortnames）**：将评审者简名（例如 `design_critic`、`structural`、`style`、`implementation_readiness`、`codebase_details`、`comprehension`、`zoom_out`）映射到 `agents/{name}.md`。角色文件定义了评审者的核心职责、审计维度与输出格式。
*   **标准简名（Standard Shortnames）**：将标准简名（例如 `feature-spec-standard`、`implementation-readiness-standard`、`zoom-out-standard`、`heilmeier-standard`、`re-implementation-standard`）映射到 `resources/document_standards/{name}.md`。
*   **自定义路径（Custom Paths）**：如果名称中包含斜杠（`/`），则将其视为绝对路径或工作区相对路径并直接读取。

## 执行工作流

### Step 1：输入接入与配置交互

评估已提供的输入参数（`TargetFile`、`SemanticTarget`、`Reviewers`、`Standards`、`GoldfishContext`）。

1.  **识别缺失输入**：确定哪些必需参数尚未提供。
2.  **交互式引导**：
    *   如果**全部**输入均已提供，直接进入 Step 2。
    *   如果缺失**部分或全部**输入，通过对话消息以每次一项的方式交互式向用户询问**仅缺失的输入**。
3.  **评审者推荐**：
    *   *功能规范（Feature Specs）*：推荐 `design_critic`（映射至 `resources/document_standards/feature-spec-standard.md`）与 `structural`（映射至 `resources/document_standards/feature-spec-standard.md`）。
    *   *实现计划（Implementation Plans）*：推荐 `implementation_readiness`（映射至 `resources/document_standards/implementation-readiness-standard.md`）与 `codebase_details`。
4.  **确认配置**：展示汇总后的评审方案（目标文档、评审者以及对应的标准映射），在继续前请求用户确认。

### Step 2：打磨循环（The Sharpening Loop / 迭代周期）

在持续循环中依次执行以下步骤：

#### 2.1 无条件目标重解析

在每一轮迭代开始前，无条件重新读取 `TargetFile`，并使用稳定的 `SemanticTarget` 字符串（例如定位目标标题）动态确定更新后的绝对起始行号与结束行号。即使文件在先前轮次中已被编辑，这也能保证绝对精准。（若指定为 `full file` 模式，则确认完整文件的行号边界。）

#### 2.2 评审集群执行

1.  **启动子代理集群**：
    生成子代理执行评审：
    *   **分层派发（Synthesizer）**：生成中间综合器子代理（`agents/synthesizer.md` / `egm-synthesizer`）。由综合器并行启动 Goldfish 评审集群、对发现项去重、写出报告产物，并仅返回一条汇总消息以避免污染根对话上下文。向其传递下方的“失败评审者”规则以及 `GoldfishContext`，并要求其将这些文件分发给每一位评审者。综合器的汇总结果必须为每一位被请求的评审者给出明确状态：`completed` 或 `not run`。
    *   **直接派发（Flat Swarm）**：或者，直接生成 `Reviewers` 中指定的每一个评审者子代理。指示每个子代理先读取其在 `agents/{name}.md` 中的角色定义，再依据 `resources/document_standards/` 中指定的标准对 `TargetFile` 的已解析行号范围进行审计，同时提供 `GoldfishContext`。
    *   每位评审者输出带有严重程度（🔴 Blocker、🟡 Major、🟢 Nit）、行号、偏差描述及理由的发现项。
2.  **汇总发现项**：将所有评审者的发现项收集为一个统一的扁平 `FindingsList`。为每条发现项分配稳定 ID（`<reviewer>-<round>-<n>`），并记录其来源评审者、严重程度与受影响范围。
3.  **失败评审者处理（Failed Reviewers）**：超时、失败或未返回报告的评审者视为**未执行评审**。对其进行一次重试；若再次失败，在报告中将其记录为 **`not run`**。绝不可将其视作“零发现评审者”。如果综合器的汇总结果中缺少某位已请求评审者的状态，同样将该评审者记录为 `not run`。

#### 2.3 汇总处置交接

1.  将 `TargetFile`、当前活动行号范围以及汇总后的 `FindingsList` 传递给 **`egm-resolve`** 工作流。
2.  在主 Elephant 上下文中执行处置工作流：
    *   将发现项归类为 `CONTEST` 与 `PROPOSE FIX`（及 `egm-resolve` 定义的其他处置类别）。
    *   使用文件写入工具保存 `goldfish_review_report.md`。
    *   展示交互式决策闸门（Auto accept、Continue、Interactive breakdown）。
    *   使用文件编辑工具将已批准的文本修复应用到 `TargetFile`。

#### 2.4 迭代检查与轮次边界

全新评审者在每一轮中的抽样视角不同，因此即便文档质量持续提升，完全零发现的轮次也较少见。请使用以下规则判定循环状态：

*   **已结案发现项（Settled findings）**：当某条发现项被成功申诉（contested）或记录为不修复（已接受风险）时，即视为已结案。跨轮次维护已结案列表；如果新评审者再次提出同一已结案发现项（相同受影响范围、相同问题），不要重新打开它。
*   **已修复发现项（Fixed findings）**：应用过修复并不等同于结案。若后续评审者在相同范围再次提出同一问题，说明修复失败或后续编辑重新引入了该问题，必须重新打开该发现项。
*   **干净轮次（Clean round）**：当且仅当本轮没有任何评审者提出尚未结案的 `Blocker` 或 `Major` 发现项时，该轮次为干净轮次。`Nit` 不构成阻塞。只要有任意评审者被记录为 `not run`，该轮次即**不是**干净轮次。该判定必须基于本轮的原始评审结果，在应用本轮修复**之前**作出。
*   **已收敛（Converged）**：连续出现两个干净轮次。仅一个干净轮次不足以判定收敛，因为下一轮全新评审者仍可能在同一段文本中发现不同的缺口。
*   **轮次上限（Cap）**：最多 5 轮。
*   **震荡（Churn）**：新发现项出现在某次已应用修复的影响范围内，且回滚该修复即可消除该发现项。

一旦达到**已收敛**，转入 Step 3。一旦触发**轮次上限**或**震荡**，按严重程度列出简短的未关闭发现项清单，然后向用户提出一个明确问题：接受现状并继续下一阶段、突破上限继续评审，还是将文档退回起草阶段。

**关键轮次交接要求**：每轮处置阶段结束后，循环驱动器**必须遵守 `egm-resolve` 中的轮次交接检查点**。驱动器必须在人类交互轮次之间保持空闲，仅在用户明确确认希望运行下一轮评审时，才循环回到 Step 2.1。

### Step 3：输出边界与最终检查点

完成评审循环后（已收敛、用户接受上限/震荡结果或手动中止）：

*   **程序化调用方**：若是作为 `egm-review` 的子流程运行，则干净退出并将执行权交回父工作流。
*   **手动调用**：在对话中输出完成总结：*“评审循环已在第 [N] 轮后完成（[converged | accepted at cap | halted]）。未关闭的发现项已记录在报告中。你希望进入下一阶段，还是有其他最终问题？”*
