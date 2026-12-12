---
name: egm-drift-report
license: Apache-2.0
disable-model-invocation: true
description: >-
  对所有设计文档运行漂移检测，检查文档与代码的一致性，并生成包含差异项的可执行报告。当用户要求检测漂移或检查某个目录下所有设计文档或 README 的一致性时使用。
metadata:
  logo: assets/icon.svg
---

# 检测设计与代码之间的漂移（Drift）

在 DeepSeek Harness (`dsh`) 中，请先阅读 [README.md](../../README.md)。

当用户要求检测所有设计文档或一组 README 的漂移时，目标是识别出所有代码库已偏离或未能实现对应设计文档/README 所描述规格的地方。

1.  **检查输入**：确认已提供包含设计文档或 README 的目录。如果未提供，请要求用户指定目标目录。
2.  **列出文档**：列出该设计目录中的所有文件。
3.  **逐一分析**：针对**每一份**设计文档：

    *   **理解上下文**：阅读该设计文档。识别其意图、拟议变更以及提到的具体文件名/符号。
    *   **定位源码**：在源码树中找到对应的源代码文件。如果路径未显式给出，使用代码搜索或 grep 定位文档中提到的相关类、函数或 API 端点。提示用户向文档补充缺失的链接，以降低未来检测的成本。
    *   **核实代码**：读取这些源文件的当前状态。
    *   **检测漂移**：将设计与代码现实进行比对。重点排查以下问题：
        *   缺失功能（Missing Features）：文档中描述但代码中不存在的逻辑。
        *   不完整模型（Incomplete Models）：缺少设计中所规定字段的 Dataclass/Class/Struct/Proto。
        *   逻辑捷径（Logic Shortcuts）：原本规划为动态逻辑却写死了硬编码值。
        *   架构偏离（Architectural Divergence）：实际实现采用了与提案不同的设计模式或库。
    *   **过滤输出**：**仅**报告差异项。不要描述正常工作的部分或一致之处。如果代码与设计完全匹配，输出 `"No drift detected."`。
    *   **引用证据**：针对每项差异，同时记录设计要求（文档路径与行号）和代码证据（文件路径与行号，或未找到任何结果的检索记录）。缺少任一证据的差异不得报告。
    *   **分类**：将每项差异标记为以下类别之一：
        *   `Missing implementation`（缺失实现）：设计要求了该项，但代码中毫无踪迹。
        *   `Intentional deviation`（有意偏离）：代码是有意为之的差异。必须引用记录该决策的 commit、issue、代码注释或后续设计文档。
        *   `Unexplained deviation`（未说明的偏离）：代码存在差异，且没有任何记录说明原因。
    *   **确定优先级**：将每项差异评定为 `High`、`Medium` 或 `Low`，并用一句话说明理由。如果信任该设计的读者会据此构建出错误实现，应评定为更高优先级；如果仅是措辞或命名差异，则评定为较低优先级。
    *   **提出建议动作**：推荐唯一一项动作：`Code change`（按设计补全代码实现）、`Design correction`（更新文档以匹配代码）或 `Accept deviation`（由维护者记录代码偏离的原因）。对于有意偏离（`Intentional deviation`），绝不建议 `Code change`。

4.  **生成报告**：产出一份列出所有已发现差异的统一报告。

    *   使用文件写入工具，将每个文件的分析结果追加写入 `{YYYY-MM-DD}_DRIFT_REPORT.md`。
    *   按优先级排序列出发现项，`High` 排在最前。
    *   严格格式：

        ```markdown
        ## <DESIGN_DOC_NAME>

        *   **[<Priority>] <Classification>**: <差异说明>
            *   Design: <文档路径:行号 与对应需求>
            *   Code: <文件:行号，或未找到结果的搜索记录>
            *   Record: <仅针对 Intentional deviation，填写记录该决策的 commit、issue、代码注释或后续设计；其他情况省略>
            *   Priority: <一句话理由>
            *   Proposed action: <Code change | Design correction | Accept deviation>
        <或 "No drift detected">
        ```

    *   不要编辑代码或设计文档。报告仅提出修改建议，由人类审批后再决定是否执行。

5.  **执行指引**

    -   保持严谨。如果设计文档提到了某个特定对象、字段或文件名，而代码中没有，这就属于应当报告的漂移。同时双向核查覆盖率：如果代码中存在某些逻辑未被任何设计文档或 README 引用，同样属于应当报告的漂移。
    -   充分读取文件，确保你查看的是代码的当前最新状态，而不是依赖记忆。
    -   按顺序逐个处理文件，确保工具输出缓冲区不会溢出。
