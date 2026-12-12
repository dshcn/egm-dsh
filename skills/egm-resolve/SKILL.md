---
name: egm-resolve
license: Apache-2.0
disable-model-invocation: true
description: >-
  Elephant（大象）处置技能。接收来自并发 Goldfish（金鱼）评审者的扁平缺陷报告，
  通过交互式决策闸门为 PROPOSE FIX 项应用自动化修复，并管理交互式协商与再同步检查点。
metadata:
  logo: assets/icon.svg
---

# Goldfish 评审：处置（Resolve）

在 DeepSeek Harness (`dsh`) 中，请先阅读 [README.md](../../README.md)。

## 概述

本技能指导代理在主 Elephant（大象）上下文窗口内运行，用于解析来自并发 Goldfish（金鱼）评审者的扁平缺陷报告。它负责为合理的设计决策辩护、应用自动化的文本修复，并管理交互式协商检查点。

## 前置条件与上下文策略

*   **上下文建议（Elephant 记忆）**：本技能应在生成目标文档的持久对话会话（即 Elephant）中运行，以便回溯先前的设计推演并制定更高质量的修复方案。

## 输入参数

调用方或编排驱动器会精确提供以下参数：

*   **`TargetFile`**：目标文档的绝对路径或相对路径。
*   **`LineRange`**：精确的行号范围（或 `full file`）。
*   **`FindingsList`**：汇总自 Goldfish 评审者的扁平发现项列表。

## 执行工作流

### Step 1：输入校验与上下文收集

1.  **混合执行体验（Hybrid Execution UX）**：检测执行参数是否已提供：

    *   *自动模式（Automated Mode）*：若所有参数均已提供，则作为子流程静默执行。
    *   *独立人工模式（Standalone Human Mode）*：若省略了参数，则触发友好的引导流程。每次仅询问一项输入，每轮等待用户回复。待所有输入明确后，展示最终配置并确认用户已准备好继续。

2.  读取 `TargetFile` 的 `LineRange` 范围内容，并解析 `FindingsList`。

### Step 2：评估与分类

为每条发现项分配且仅分配以下一个类别：

*   **CONTEST**：批评不准确，或基于对代码库的误解。必须引用评审者能够读取到的证据：具体文件与符号，或文档中已记录的决策。
*   **ESCALATE**：批评不准确，但支撑证据位于评审者所能读取的所有文件之外（例如团队惯例或口头决策）。如实说明这一事实，不要修复该发现项，将其交由用户裁定。
*   **PROPOSE FIX**：批评有效。明确定义精确的文本替换或结构格式调整方案以弥合缺口。
*   **DECLINE**：该发现项为 Nit。予以记录，但不做修复。如果修复确有价值，也可对 Nit 使用 `PROPOSE FIX`。

严格遵守以下规则：

*   **申诉必须可核查。** “这是有意为之”不是证据。如果你无法引用评审者能够读取的证据，请使用 `ESCALATE` 或 `PROPOSE FIX`。
*   **不要仅为迎合评审者而堆砌上下文。** 仅当文档的人类读者需要该上下文时才添加；如果仅是零上下文子代理需要它，请使用 `ESCALATE`。
*   **不要申诉理解缺口。** 如果一名全新读者无法看懂文档，说明文档本身缺失上下文。
*   **不要擅自修改严重程度。** 如果你认为某个 `Blocker` 实为 `Nit`，请使用 `CONTEST` 并说明理由。
*   **记住你是被评审文档的作者。** 想要反驳的冲动本身不是评审者出错的证据。

### Step 3：生成修复报告

构造最终报告，并使用文件写入工具将其保存为 `goldfish_review_report.md`（位于工作目录或当前宿主环境的产物目录）。使用以下结构：

```markdown
# Goldfish Annotated Review Report

**Target:** `[TargetFile]` (`[LineRange]`)

## Prioritized Findings & AI Suggestions

{{range findings, ordered by Severity}}
### [Issue 1] [`[ReviewerPersona]`] - Severity: [Blocker | Major | Nit]
*   **Affected Scope:** [Lines Start-End]([RelativePath]#L[Start]-L[End]) ([Sub-header])
*   **Discrepancy Description:** [从 FindingsList 复制]
*   **Rationale:** [从 FindingsList 复制]
*   ***AI Suggestion:*** [CONTEST | ESCALATE | PROPOSE FIX | DECLINE]
*   ***Justification:*** [详细理由]
*   ***Proposed Edit:***
    *   Location: [行号/标题]
    *   Change: [精确的替换字符串或删除说明]
{{end}}
```

### Step 4：交互式处置闸门

如果存在任何分类为 `ESCALATE` 的发现项，请在对话消息中优先列出这些条目——它们需要用户的领域知识，而不仅仅是审批确认。

在继续之前，向用户输出一条可见的对话消息：*“我已将审计发现项整理至 `goldfish_review_report.md`。请查阅其中的发现项，并选择接下来的处理方式：

-   **直接在文件上批注**：在对话中或文件中审阅 `goldfish_review_report.md`，通过批注/编辑对特定条目进行批准、拒绝或申诉。
-   **自动接受（Auto accept）**：回复 "auto accept"（或“自动接受”）以批量应用所有建议修复（跳过已申诉的条目）。
-   **继续进入下一阶段（Continue to next phase）**：回复 "continue" 或 "no changes"（或“继续”/“不做修改”）以不应用任何修复并继续。
-   **逐项交互拆解（Interactive breakdown）**：回复 "interactive breakdown"（或“逐项拆解”）以在对话中逐条引导讲解每项建议编辑或申诉发现项的详细理由，再逐一决策。
-   **自定义指令 / 自由请求**：直接回复任何自定义指令、问题或计划外请求。”*

你**必须**在本轮响应中调用**零个工具**并立即让出活动执行权，停止执行并进入空闲状态，等待人类开发者在产物上批注/编辑或在对话中回复。

按以下规则解释用户的操作/回复：

-   **“Auto accept” / “Accept all suggestions” / “自动接受” / 用户未提出异议直接点击“Proceed”**：使用文件编辑工具，一次性批量将所有 AI 建议为 `PROPOSE FIX` 的修复直接应用到 `TargetFile` 的 `LineRange` 范围。所有分类为 `CONTEST`、`ESCALATE` 或 `DECLINE` 的条目必须显式跳过。随后进入 Step 5。
-   **“Continue to next phase” / “No changes” / “继续” / “不做修改”**：不应用任何自动化修复，随后进入 Step 5。
-   **“Interactive breakdown” / “逐项拆解”**：针对**所有**发现项（除 `DECLINE` 之外的所有类别）进入顺序逐项拆解循环：

    1.  对于每一项 `i`，输出一条可见的对话消息，以富文本 Markdown 展示完整的发现项详情与解释：

        ```markdown
        ### Breakdown Item [i]: [问题标题] [`[ReviewerPersona]`]
        * **Scope:** [Lines Start-End]([RelativePath]#L[Start]-L[End]) ([Sub-header])
        * **Description:** [问题描述]
        * **AI Suggestion:** [CONTEST | ESCALATE | PROPOSE FIX]
        * **Explanation & Justification:** [详细说明为何建议修复或为何提出申诉的理由与背景]
        * **Proposed Edit:** [精确的替换文本或删除说明]
        ```

        随后在对话中提示用户就该条目作出决定（调用**零个工具**并进入空闲状态）：

        *   若是 `PROPOSE FIX`：请用户回复 **接受建议修复（Accept proposed fix）**、**跳过/忽略（Skip / ignore）** 或 **讨论（Discuss）**。
        *   若是 `CONTEST`：请用户回复 **跳过/同意申诉（Skip / agree with contest）**、**推翻申诉并建议修复（Overrule contest (propose fix)）** 或 **讨论（Discuss）**。
        *   若是 `ESCALATE`：请用户回复 **确认不做修改（Confirm (no change)）**、**将该事实补充到文档中（Add the fact to the document）** 或 **讨论（Discuss）**。

    2.  在内部记忆清单中记录用户的每项决定（例如：*Item 1: Accepted*、*Item 2: Ignored*、*Item 3: Overruled*）。**在该顺序拆解循环期间严禁调用任何文件编辑工具。**

    3.  待所有条目决策完毕后，汇总所有已接受的编辑项，使用文件编辑工具统一执行，然后进入 Step 5。

-   **自定义指令 / 计划外编辑**：若用户给出针对性指令，按要求应用后继续流程。

### Step 5：处置后同步与退出

1.  **复核行结构**：如果对 `TargetFile` 进行了修改，验证文件在结构上仍然连贯且为合法 Markdown。
2.  将报告标记为已处置（在报告顶部添加一行 `Status: resolved`）。
3.  **交接退出**：干净地退出并将控制权交回调用方（例如 `egm-review-loop`），同时返回已接受修复项、已申诉项、已升级项、已拒绝（declined）项以及剩余未处理问题各自的数量统计。
