<!--
Copyright 2026 Google LLC.
SPDX-License-Identifier: Apache-2.0
-->

# egm-bootstrap README 模板

供 `egm-bootstrap` 写入契约文件时使用的模板。`${target_filename}` 为配置的契约文件名（默认 `README.md`）。

## 📄 组件包（Peanuts）README 模板

```markdown
# [组件名称]

## Overview
[以通俗文字概述该组件的架构职责与目标]

## Interface
- [公开的类、函数与符号]
- [子目录列表及其契约的相对链接（例如 `./subdir/README.md` 或 `./subdir/${target_filename}`）]

## Invariants
- [开发者与智能体必须维护的状态不变量和调用不变量]

## Side Effects
- [状态变更、网络调用、磁盘访问、锁或外部副作用]

## Verification
- Run: `<test-command>`
```

## 📄 仓库根目录（Blueprint / Hay）README 模板

```markdown
# [仓库名称] Blueprint

## System Overview
[该子系统的高空架构概述]

[可选章节：如果根目录包含直接源文件时保留]
## Local Interface & Invariants
- [根文件夹中直接源文件的公开符号、不变量和副作用]

## Subdirectories & System Boundaries
- [子目录名称]：[指向现有子契约文件的相对链接（例如 `./subdir/README.md` 或 `./subdir/${target_filename}`）或 `./subdir/SKILL.md`] - [子契约/职责摘要]

## Global Invariants
- [跨越组件边界的系统级约束]

## Global Side Effects
- [受该子系统影响的共享资源、数据库或外部集成]

## System Verification
- Run: `<test-command>`
```

## 📄 中间蓝图（Intermediate Blueprint）README 模板

```markdown
# [目录名称]

## Overview
[该目录路径下归类的子目录与系统的事实性概述]

## Subdirectories & Boundaries
- [子目录名称]：[指向现有子契约文件的相对链接（例如 `./subdir/README.md` 或 `./subdir/${target_filename}`）或 `./subdir/SKILL.md`] - [子契约/职责摘要]
```
