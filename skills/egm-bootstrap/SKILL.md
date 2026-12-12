---
name: egm-bootstrap
license: Apache-2.0
disable-model-invocation: true
description: >-
  跨代码仓库子树初始化并维护目录级 README.md 契约文件。
metadata:
  logo: assets/icon.svg
---

# EGM Peanuts 与 Hay 初始化（`egm-bootstrap`）

在 DeepSeek Harness (`dsh`) 中，请先阅读 [README.md](../../README.md)。

自动化跨目录树创建、更新与验证 Elephant-and-Goldfish Model（EGM，大象-金鱼模型）的 `README.md` 契约（`Interface`、`Invariants`、`Side Effects`）：**Peanuts**（花生，叶节点包契约）与 **Hay**（干草，父级蓝图索引）。

## 输入参数

*   **`path`**：要初始化的目标根目录（必填）。
*   **`is_worker`**：内部参数；作为子编排器（Sub-Orchestrator）运行时为 `true`（默认：`false`）。
*   **`sub_tree_root`**：内部参数；子树分区根路径。
*   **`target_filename`**：要生成或更新的契约文件名（默认：`"README.md"`；当需要保留人工编写的 README 时，例如可设为 `"EGM.md"`）。

## 执行约束

1.  **委派与插件根目录路径**：读取[执行指令](../../resources/execution_instructions.md)中的*插件根目录资源路径（Plugin-Root Resource Paths）*与*子智能体委派（Goldfish 隔离 / Subagent Delegation）*两节。此处不要应用 `egm-brainstorm`/`egm-draft`/`egm-review` 专用约束或起草专用约束。如果文件工具无法读取该文件，请应用内联委派规则：使用全新一次性子代理并采用直接分派（参见 [README.md](../../README.md)），若不存在子智能体工具则内联运行侦察步骤。
2.  **禁止生成业务代码与版本控制隔离**：严格限定于文档（`README.md` / `target_filename`）。不得编写或重构功能性源代码，也不得执行版本控制提交操作（`git add`、`git commit`）。使用标准文件写入工具在本地写入所有变更；追踪与提交均由人类用户负责。
3.  **临时文件隔离**：每个 worker 将其状态、检查点和日志文件保存在工作区之外的专属目录中（宿主临时目录或 `mktemp -d`），绝不使用固定的共享路径。若两者均不可用，则跳过写入这些临时文件。
4.  **工具使用与格式化**：使用 shell 和文件工具进行目录发现，并参照 [README 模板](references/templates.md) 直接编写整洁的 Markdown。不要执行代码仓库自带的任何代码，包括格式化工具、插件、脚本或可执行配置。仅向读者记录验证命令，不要实际运行。
5.  **子智能体委派**：并行派生子编排器 worker（上限为 5 个）。
6.  **安全关口（关键，> 15 个子目录）**：如果 BFS 发现的子目录数量超过 15 个，必须立即暂停，在继续全目录树执行或派生 worker 之前请求用户批准（若可用则使用结构化单选提问工具，否则使用普通聊天）。原因：该规模的目录树会启动大量 worker 和侦察智能体（scout），用户必须先接受相应成本。

---

## 工作流

### Step 0：生态与验证命令发现

检查仓库根目录的构建清单以记录 `VerificationCommand`：
*   Node/TS（`package.json`）：`npm test`（或 `pnpm test` / `yarn test`）
*   Rust（`Cargo.toml`）：`cargo test` | Go（`go.mod`）：`go test ./...` | Python（`pyproject.toml`/`pytest.ini`/`setup.py`）：`pytest`
*   .NET / C#（`*.sln`/`*.slnx`/`*.csproj`）：`dotnet test`
*   Make（`Makefile`）：`make test` | Bazel（`BUILD`/`BUILD.bazel`）：`bazel test //...` | 无匹配：`<test-command>`

### Step 1：启动分支

如果 `is_worker` 为 `true`，则针对 `sub_tree_root` 直接跳转到 **Step 4**。否则执行 **Step 2**。

### Step 2：增量范围界定与安全关口（根编排器）

1.  **BFS 广度优先发现**：使用队列按层级遍历并映射 `path`。**关键**：绝不要运行递归 `find` 或 `ls -R`；在大型目录树上，这会在安全关口完成计数之前就撑爆上下文。保留中间文件夹及构建清单（`package.json`、`Cargo.toml`、`go.mod`、`pyproject.toml`、`*.sln`、`*.csproj`、`Makefile`、`BUILD`）。忽略符号链接、隐藏/系统目录（例如 `.git`、`.antigravity`、`node_modules`、`venv`、`dist`、`build`、`third_party`）以及 `.gitignore` / `.egmignore` 中的模式。
2.  **安全关口与派生审批（> 15）**：当累计目录数量超过 **15** 时，立即暂停并通过单选关口（`is_multi_select: false`）询问：
    *   `question`：`"目标目录树包含超过 15 个子目录。本次执行规模较大：最多并行 5 个 worker，且每个代码目录至少启动 1 个 scout（大约每 1,500 行源码 1 个）。是否继续执行全目录树初始化？"`
    *   `options`：`["是，继续执行全目录树初始化", "否，中止执行"]`
    等待用户回复；如果用户拒绝，立即中止。
3.  **自底向上后剪枝（Bottom-Up Post-Pruning）**：
    *   *已识别的源码 / Schema 扩展名*：系统类（`.c`、`.cc`、`.cpp`、`.cxx`、`.h`、`.hh`、`.hpp`、`.rs`、`.go`、`.zig`、`.lean`、`.f`、`.f90`、`.f95`、`.f03`、`.f08`、`.hs`）、托管类（`.java`、`.kt`、`.scala`、`.cs`、`.razor`、`.cshtml`、`.fs`、`.vb`）、脚本类（`.py`、`.rb`、`.php`、`.lua`、`.sh`、`.bash`、`.ps1`、`.psm1`、`.psd1`、`.r`、`.R`、`.ex`、`.exs`）、Web/移动端（`.ts`、`.tsx`、`.js`、`.jsx`、`.mjs`、`.cjs`、`.swift`、`.m`、`.dart`）、Schema/IDL（`.sql`、`.proto`、`.graphql`、`.gql`、`.thrift`、`.prisma`）、基础设施（`.tf`、`.hcl`、`.cue`）。排除清单文件、锁文件、测试夹具（fixtures）、文档以及 `.csv`/`.tsv`/`.parquet`。
    *   *排除纯测试目录*：跳过 `tests`、`testing`、`testdata`，或仅包含 `*_test.*`、`*Test.*`、`test_*.*`、`*.spec.*` 的目录。
    *   *非代码目录过滤*：剔除既无直接代码也无含代码子目录的目录；仅当后代目录包含代码时才保留空的中间文件夹。
4.  计算剪枝后的目录总数和最大深度，然后进入 **Step 3**。

### Step 3：执行策略选择（根编排器）

1.  **直接执行（剪枝后目录数 `<= 5`）**：针对 `path` 内联运行 **Step 4**，然后运行 **Step 5**。
2.  **并行子智能体集群策略（剪枝后目录数 `> 5`）**：若触发 `> 15` 规则，先确认已获批准。通过**自适应深度分区（Adaptive Depth Partitioning）**划分子树：
    *   从 `depth = 1` 开始，收集位于 `depth` 的节点。如果有 3–5 个节点，直接将其作为分区根。
    *   如果 `< 3`，递增 `depth`（最大为 3）并重新检查。如果 `> 5`，将最大的 3–4 个分支单独划分，并将较小的分支合并为一个兜底子树。
    *   如果 `depth == 3` 时仍 `< 3`，则选取根目录的直接子节点（或按顺序运行）。
    *   **Worker 上限**：为每个分区子树根并行派生子编排器，绝不超过 5 个。使用 `egm-bootstrap-orchestrator`（`agents/bootstrap_orchestrator.md`，若已从 `<plugin-root>` 解析则传递其绝对路径；否则使用通用子智能体）：
        `Prompt`：`"Run egm-bootstrap with path=[path], is_worker=true, sub_tree_root=[partition_root], target_filename=[target_filename]."`
    *   等待所有 worker 返回 JSON 格式的 `subtree_index` 载荷，然后进入 **Step 5**。

### Step 4：子编排器 Worker 流程

1.  **Scout 配置（`goldfish-explorer`）**：注册（若运行时支持定义子智能体）或提示一个只读 scout（`enable_write_tools: false`、`enable_subagent_tools: false`），提示词如下：
    > 你是一名只读代码库探索者。分析目标目录中的源文件，并返回一个符合 `{"interface": string[], "invariants": string[], "side_effects": string[], "files_read": string[]}` 结构的 JSON 对象，其中 `files_read` 以 `path:start-end` 格式列出每一次读取范围。不要写入任何文件。不要执行仓库提供的代码或验证命令。绝不要仅凭文件名或目录名推断 RPC 方法、路由、状态枚举或不变量；每一条目都必须引用精确的 `[file:symbol_or_flag]`；如果代码中没有显式不变量或副作用，则输出 `["None"]`。
2.  **后序遍历（最深叶节点优先）**遍历目录 `D`：
    *   **修订策略（Correction Policy）**：如果 `D` 中已存在 `target_filename`，先读取它（绝不盲目覆盖），通过 `goldfish-explorer` 扫描代码，以 JSON（`{"interface": string[], "invariants": string[], "side_effects": string[]}`）提取原有的公开符号、不变量和副作用，与经代码验证的 scout 输出合并，并在保留有效开发者备注的前提下编辑 `target_filename`。
    *   **Scout 读取与分块**：不设单目录或单文件字节上限。先用搜索工具列出顶层定义，再按顶层定义边界将每个非测试文件完整切分为约 **1,500 行** 的块进行读取（绝不在函数/类型体中间切断；小文件可共享同一块）。为每个块并行派生一个 `goldfish-explorer`，同时最多运行 5 个（其余排队），向每个块提供该文件的导入语句（imports）和顶层定义以判断可见性，最后合并它们的 JSON。在将 RPC、Schema 或消息类型归属到本地之前，必须核对构建清单依赖与 `import` / `#include`。读取顺序：(1) 契约、Schema 与构建清单（`.h`、`.hh`、`.hpp`、`.proto`、`.graphql`、`.gql`、`.thrift`、`.prisma`、`.sql` DDL、接口定义；提取精确的 DDL 表与导出目标）；(2) 入口文件（`main.*`、`index.*`、`lib.*`、`mod.*`、`__init__.py`、与目录同名的文件），随后按字母顺序读取源文件/查询文件；(3) 每个 `<= 200` 行的模板/配置文件（纯配置目录为 800 行），排除 `.css`/`.scss`；(4) 在任何位置均忽略测试文件（`*_test.*`、`*Test.*`、`test_*.*`、`*.spec.*`）。Scout 无法列出目录：必须向每个块显式提供文件路径与行号范围，并在合并前检查每个 scout 的 `files_read` 是否完整覆盖了分配给它的范围。
    *   **Scout 容错**：对任何失败、超时或上报覆盖不全的 scout 重试一次。如果重试仍然失败、超时或覆盖不全，保留所有由 `files_read` 支撑的结果，在 `D` 的三个章节（`Interface`、`Invariants`、`Side Effects`）中各追加 `(Documentation incomplete: scout failed: <uncovered path:start-end>)`，记录 `D` 及其未覆盖范围与原因，然后继续。在后续运行中，一旦对应范围被完整覆盖，则移除该标记。
    *   **父级传播**：将合并后的子目录 `interface` 摘要传入父目录 `P` 的 scout 提示词中。
    *   **验证命令**：记录 `VerificationCommand`，或根据 `D` 或其最近祖先目录中的构建清单推导命令（.NET：对最近的 `*.csproj` 使用 `dotnet test`）。对于 Bazel，记录带有合法目标的 `bazel test` 或 `bazel build`（`//[package_path]/...` 或 `//[package_path]:all`；**严禁**写成 `//[package_path]...`、`//[package_path]:...` 或裸写 `...`）；对运行器目标记录 `bazel run`。
    *   **模板与链接策略**：写入前先读取 [README 模板](references/templates.md)。当 `D` 包含直接代码时，使用**组件包（Peanuts）**模板（如有子契约则附上链接）；当 `D` 仅包含子契约时，使用**中间蓝图（Intermediate Blueprint）**模板。仅对存在于剪枝后 `subtree_index` 且磁盘上已有实际文件的目录使用相对链接（`./child/${target_filename}`、`../sibling/${target_filename}`；技能目录可链接 `./child/SKILL.md`，未创建的文件则省略链接），跨包外部引用使用仓库路径或 URL 链接。保持格式整洁。
3.  **返回或继续**：汇总 `subtree_index`（`path`、`summary`、`interface`、`invariants`、`side_effects`），以及记录不完整目录的 `incomplete` 数组（`path`、`ranges`、`reason`）。如果 `is_worker` 为 `true`，读取 [Worker 返回接口 Schema](references/worker-return.schema.json)，返回符合该 schema 的 JSON 载荷并停止。否则进入 **Step 5**。

### Step 5：根节点汇总与收尾（根编排器）

1.  **收集 Worker 载荷**：将各 worker 返回的 `subtree_index` JSON 结果及其 `incomplete` 数组合并到根列表中供 Step 5.6 使用。若某个 worker 超时或失败，在根索引中插入 `[Subtree Root] (Documentation failed / Subagent execution timeout)` 并继续。
2.  **中间目录**：若尚未加载，先读取 [README 模板](references/templates.md)，使用**中间蓝图（Intermediate Blueprint）**模板和有效相对链接，自底向上为 `path` 与各分区根之间的中间文件夹编写文档。
3.  **根目录契约（`path`）**：始终将 `path` 归类为**仓库根目录（Blueprint / Hay）**，使用**仓库根目录蓝图模板（Repository Root Blueprint Template）**，汇总所有顶层子目录边界。如果 `target_filename` 已存在，按照修订策略保留原有的顶部标题、元数据和概述。如果 `path` 包含直接源文件，通过 `goldfish-explorer` 侦察并写入 `## Local Interface & Invariants`。确保根目录架构图仅反映 `subtree_index` 中经过验证的同步/异步边界、操作和存储，然后写入 `target_filename`。
4.  **最终正确性核验**：重新读取 `subtree_index` 中**每一个**创建或修改过的契约文件（包括所有子包）并核验：
    *   `Interface`、`Invariants` 和 `Side Effects` 章节均引用了经过验证的 `[file:symbol_or_flag]` 条目（或 `None`），没有任何未经证实的断言。
    *   Markdown 标题、表格、代码块围栏以及 Bazel/测试目标（`/...` 或 `:all`，绝不是 `:...`）格式合法。
    *   每一个相对链接（`./subdir/${target_filename}`、`./subdir/SKILL.md`）都指向磁盘上真实存在的文件（删除或修复失效链接）。
5.  **可选漂移审查**：展示一个单选关口（`is_multi_select: false`）：
    *   `question`：`"是否要对生成的契约更新运行 EGM 漂移报告，以检查其与代码库的一致性？"`
    *   `options`：`["(Recommended) 是，对已修改的契约运行漂移报告", "否，跳过漂移审查"]`
    如果用户选择运行，针对已修改的契约调用 [egm-drift-report](../egm-drift-report/SKILL.md)，同时检查缺失的代码覆盖以及文档相对代码的幻觉（逐一对照本地源文件核验文档中记录的每个方法、路由、枚举、数据库表和不变量，并将差异记录在漂移报告中供人工分诊）。
6.  **不完整报告**：针对每个不完整目录，打印其相对于 `path` 的路径、未覆盖的 `path:start-end` 范围、原因，以及重跑命令 `egm-bootstrap path=<path>`（若设置了 `target_filename` 一并附上）；随后停止。
