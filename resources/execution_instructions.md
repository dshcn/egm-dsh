# 执行指令（Execution Instructions）

本文件包含多个 Elephant-Goldfish Model（EGM，大象-金鱼模型）技能共享的内置执行规则，以及仅限 `egm-draft` 使用的起草专用规则。仅应用当前激活技能所引用的章节。

## 插件根目录资源路径（Plugin-Root Resource Paths）

内置角色定义（`agents/<file>.md`）、文档标准（`resources/document_standards/<name>.md`）、插件说明（`README.md`）以及本文件（`resources/execution_instructions.md`）均位于插件根目录，即每个技能文件夹（`<plugin-root>/skills/<skill-name>/`）往上的两级目录。

*   **本地 / 相对路径**：读取 `../../resources/execution_instructions.md`（或 `<plugin-root>/<path>`）。
*   **DeepSeek Harness (`dsh`)**：参考 [README.md](../README.md)，基于插件根目录解析 `resources/execution_instructions.md`、`agents/<file>.md` 与 `resources/document_standards/<name>.md`。
*   **无路径的 `<SKILL>` 注入**：如果宿主在注入技能时未提供其文件路径，请检查 `~/.gemini/config/plugins/egm/<path>`。

当 `<plugin-root>` 已知时，应将解析后的角色文件与标准的绝对路径传递给派生的子智能体（subagents）。基于技能相对路径的查找失败，并不意味着该文件在插件中缺失。
严禁用工作区中名称相似的文件替代内置角色定义、标准或执行指令。如果在解析 `<plugin-root>` 后仍无法读取必需的插件根目录文件，请如实说明无法读取，不要将其称为文件缺失；仅在文件工具不可用时，才应用当前激活技能的内联回退规则。

## 子智能体委派（Goldfish 隔离 / Subagent Delegation）

适用于会派生子智能体的技能（`egm-bootstrap`、`egm-brainstorm`、`egm-review` 和 `egm-review-loop`）：

Goldfish（金鱼）在没有任何历史对话记录的全新上下文中运行。请使用 DeepSeek Harness 的子代理工具（`@deepseek-ai/dsh-tool-subagent` / `ctx.subagents`）以全新一次性（one-shot）方式派生每个审查者子代理。每个子智能体均定义在 `agents/<file>.md` 中，请使用其 frontmatter 中的 `name`（例如 `egm-zoom-out`）作为只读 `agentPreset` 并启用 `read-only` 隔离；如未注册命名 preset，则派生通用只读子代理并指示它先读取对应的角色文件。严禁使用 `subagent_fork` 或复用审查者会话。请采用直接分派（direct dispatch）替代 `egm-synthesizer`（参见 [README.md](../README.md)）。如果当前会话没有子智能体工具，请遵循当前激活技能的回退规则（`egm-bootstrap` 在当前上下文内联运行侦察步骤；`egm-review`、`egm-brainstorm` 和 `egm-review-loop` 必须停止，告知用户在同一上下文中进行的审查不是 Goldfish 审查，并分享 https://egm.dev/install 以获取受支持的应用及完整插件安装方式；将该链接视为仅供人类查看的链接，不要抓取它）。

## 共享设计与审查约束（Shared Design & Review Constraints）

严格适用于 `egm-brainstorm`、`egm-draft` 和 `egm-review`（不适用于 `egm-bootstrap`）：

*   **产物优先交付（Artifact-First Delivery，强制）**：**严禁**直接在聊天窗口中输出大段的提案、草稿、摘要或审查报告。必须使用文件写入工具将其直接写入工作目录（或宿主配置的产物目录，若有），在聊天中分享文件路径或可点击链接，并请用户审阅。
*   **通俗直白表达标准（Plain-English Standard）**：撰写概念简报、规格说明、摘要、报告及沟通内容时，使用简洁、直接、无黑话的通俗语言。具体阐明技术机制。不要通过笼统概括抹去实质内容，也不要依赖流行热词、营销式形容词（如 *seamless* / 无缝、*robust* / 健壮、*blazingly fast* / 极速）或装饰性副词（如 *seamlessly* / 无缝地、*effortlessly* / 毫不费力地、*literally* / 简直、*drastically* / 大幅地、*obviously* / 显然）。
*   **对抗式严谨（禁止迎合 / Adversarial Rigor）**：绝不默认附和。在肯定任何观点之前，必须对想法、策略和意见进行压力测试，找出薄弱环节、边界情况和盲区。在提及优点之前，先指出存在的问题、遗漏项或风险。绝不机械复述用户的表述框架，也不条件反射式地认可未经证实的结论；要揭示用户忽略的因素、最有力的反方论点，以及相反观点是否站得住脚。只有在经过严谨、客观的审视之后，才可以表示赞同。
    *   **禁用赞美形容词（禁止奉承）**：绝不对用户的输入、纠正或决策使用奉承性的认可形容词，例如 `"brilliant"`、`"great"`、`"smart"`、`"correct"`、`"perfect"`、`"excellent"`、`"spot-on"`（以及“精彩”、“很棒”、“聪明”、“太对了”、“完美”、“优秀”、“一针见血”等）。
    *   **不要道歉**：被纠正时，直接陈述修正后的逻辑即可。
*   **交互不变量（Interaction Invariants）**：在每一个交互式单选关口（如果宿主具备如 `ask_question` 之类的结构化提问工具则使用该工具，否则在普通聊天中进行），每次只问一个问题并等待回答。设置 `is_multi_select: false`，提供清晰、面向行动的选项且不加 `(Recommended)` 前缀，且绝不在可见聊天文本为空的情况下发出结构化提问调用。开放式文本输入（例如文件路径或列表）应在普通聊天中询问。详见 [README.md](../README.md)。

## 起草专用执行规则（仅限 `egm-draft`）

**严格**仅在 `egm-draft` 期间适用（绝不适用于 `egm-bootstrap`、`egm-review` 或其他工作流）：

*   **仅限设计范围（Design-Only Scope）**：严禁在源码树中编写、修改或构建任何生产实现文件（例如 `.h`、`.cc`、`.py`、`.go`）。你只能在 Markdown 草稿代码块或临时草稿（scratchpad）文件中编写代码。
    *   **临时草稿位置（关键）**：源码树中残留的代码文件可能被误认为是已审查的实现代码。你**必须**仅在项目源码树之外写入任何临时草稿代码文件——即当前会话的活动临时目录（scratch directory），如果宿主没有提供该目录，则使用 `mktemp -d` 创建一个新的私有目录。如果两者都不可用，请将代码保留在 Markdown 草稿代码块中。不要使用固定的共享路径（如 `/tmp/scratch.py`）。**严禁**在项目源码树内的任何位置创建 `.h`、`.cc`、`.py`、`.go` 或任何其他代码文件。
    *   **如何回应**：如果用户在该设计工作流激活期间要求进行生产实现，请解释该工作流仅产出设计文档和示意性代码。清晰标注任何 Markdown 或临时草稿示例。不要暗示生产文件已被更改。询问用户是要继续设计，还是退出当前工作流以进行实现。
*   **显式共识关口（Explicit Consensus Gates）**：在每个步骤转换处，必须与用户确认并达成明确一致。未经用户明确的“继续/放行（go-ahead）”许可，不得保存文档或进入下一步。不要轻易放行，应在每一步都对用户提出质询与挑战。
*   **一次只问一个问题（One Question at a Time）**：严禁在单条回复中提出超过一个问题。你必须只提出一个问题或澄清请求，等待用户回复后才能继续。不要将多个问题打包在一起，也不要列出问题清单让用户一次性回答。
*   **禁止输出摘要（No Summaries）**：在最终回复中**绝对不得**包含“工作摘要（Summary of work）”、“状态（Status）”、“遵循情况（Adherence）”或“规则检查表（Rule checklist）”。仅回复技术内容和下一步操作。
*   **矛盾审计（Contradiction Auditing）**：如果你检测到用户的新要求与早期的目标或架构存在矛盾，**绝对不得修改任何文件**。你只能用纯文本回复用户，指出该矛盾并请求解决。在发现矛盾的同一轮回复中，严禁规划或执行任何文件写入或编辑工具。
