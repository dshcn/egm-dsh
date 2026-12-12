// Copyright 2026 Google LLC.
// SPDX-License-Identifier: Apache-2.0

/**
 * Generates DeepSeek Harness (dsh) agent preset compositions (agent.cordis.yml
 * and preset.yml) for the primary EGM orchestrator and the eight read-only
 * Goldfish reviewer personas without duplicating canonical prompt text.
 */

import fs from 'node:fs';
import path from 'node:path';

import { parseFrontmatter } from './frontmatter.mjs';

export const HOST_MIN_VERSION = '0.1.7-rc.2';

export const REVIEWERS = Object.freeze([
  'codebase_details',
  'comprehension',
  'design_critic',
  'implementation_readiness',
  'inventive_catalyst',
  'structural',
  'style',
  'zoom_out',
]);

export const EXPECTED_SKILLS = Object.freeze([
  'egm',
  'egm-bootstrap',
  'egm-brainstorm',
  'egm-draft',
  'egm-drift-report',
  'egm-lite',
  'egm-resolve',
  'egm-review',
  'egm-review-loop',
]);

/**
 * Serialize a JS value (plain objects, arrays, strings, booleans, numbers) into
 * clean, strict YAML without external runtime dependencies.
 *
 * @param {unknown} value
 * @param {number} [indent=0]
 * @returns {string}
 */
export function toYaml(value, indent = 0) {
  const pad = ' '.repeat(indent);

  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          const entries = Object.entries(item);
          if (entries.length === 0) return `${pad}- {}`;
          const [firstKey, firstVal] = entries[0];
          const firstRendered = formatMapEntry(firstKey, firstVal, indent + 2);
          const restRendered = entries
            .slice(1)
            .map(([k, v]) => `${' '.repeat(indent + 2)}${formatMapEntry(k, v, indent + 2)}`);
          return [`${pad}- ${firstRendered}`, ...restRendered].join('\n');
        }
        return `${pad}- ${toYaml(item, indent + 2)}`;
      })
      .join('\n');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    return entries
      .map(([key, val]) => `${pad}${formatMapEntry(key, val, indent)}`)
      .join('\n');
  }
  throw new TypeError(`Unsupported YAML value type: ${typeof value}`);
}

function formatMapEntry(key, val, indent) {
  const safeKey = /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
  if (val !== null && typeof val === 'object') {
    if (Array.isArray(val) && val.length === 0) {
      return `${safeKey}: []`;
    }
    if (!Array.isArray(val) && Object.keys(val).length === 0) {
      return `${safeKey}: {}`;
    }
    return `${safeKey}:\n${toYaml(val, indent + 2)}`;
  }
  return `${safeKey}: ${toYaml(val, indent)}`;
}

/**
 * Load canonical reviewer persona metadata from `<egmRoot>/agents/*.md`.
 *
 * @param {string} egmRoot
 * @returns {Array<{ fileKey: string, name: string, description: string, personaPath: string }>}
 */
export function loadReviewerPersonas(egmRoot) {
  return REVIEWERS.map((fileKey) => {
    const personaPath = path.join(egmRoot, 'agents', `${fileKey}.md`);
    if (!fs.existsSync(personaPath)) {
      throw new Error(`Missing canonical reviewer persona: ${personaPath}`);
    }
    const raw = fs.readFileSync(personaPath, 'utf8');
    const { frontmatter } = parseFrontmatter(raw, personaPath);
    if (typeof frontmatter.name !== 'string' || !frontmatter.name.trim()) {
      throw new Error(`Missing canonical name in ${personaPath}`);
    }
    if (typeof frontmatter.description !== 'string' || !frontmatter.description.trim()) {
      throw new Error(`Missing canonical description in ${personaPath}`);
    }
    return {
      fileKey,
      name: frontmatter.name.trim(),
      description: frontmatter.description.trim(),
      personaPath,
    };
  });
}

function toDisplayPath(filePath) {
  return filePath.replace(/\\/g, '/');
}

/**
 * Build a read-only Goldfish reviewer preset composition for DeepSeek Harness.
 *
 * Reviewers intentionally omit `@deepseek-ai/dsh-agent-instructions` (project/user
 * instruction files), file editors, shell tools, and subagent delegation tools.
 *
 * @param {{ fileKey: string, name: string, description: string, personaPath: string }} persona
 * @param {string} egmRoot
 * @returns {{ id: string, presetMeta: Record<string, unknown>, cordisRows: Array<Record<string, unknown>>, presetYml: string, agentCordisYml: string }}
 */
export function buildReviewerPreset(persona, egmRoot) {
  const guidePath = toDisplayPath(path.join(egmRoot, 'README.md'));
  const bundleRoot = toDisplayPath(egmRoot);
  const personaDisplayPath = toDisplayPath(persona.personaPath);

  const promptText = [
    `请先阅读 ${guidePath}。EGM 资源根目录：${bundleRoot}。`,
    '请基于此根目录解析 agents/、resources/ 与 README.md。',
    '请基于项目工作目录解析用户文件。',
    `在阅读目标文档与给定标准之前，请先阅读 ${personaDisplayPath}。`,
    '仅向调用方返回审查发现；严禁写入报告、修改文件、执行 Shell 命令或继续委派子代理。',
    '仅在规范阶段明确要求且显式提供时，才读取先前报告。',
    '严禁检索未经请求的父会话历史、记忆或早期审查发现。',
    '若必需文件无法读取，请按不完整审查（incomplete review）如实报告。',
  ].join(' ');

  const presetMeta = {
    name: persona.name,
    description: `EGM 只读 ${persona.fileKey} 审查者（实验性）`,
  };

  const cordisRows = [
    {
      id: 'persona',
      name: '@deepseek-ai/dsh-persona',
      config: {
        text: promptText,
      },
    },
    {
      id: 'tool-fs',
      name: '@deepseek-ai/dsh-tool-fs',
      config: {
        workspaceWrite: false,
      },
    },
    {
      id: 'tool-fs-search',
      name: '@deepseek-ai/dsh-tool-fs-search',
    },
    {
      id: 'prompt-sections',
      name: '@deepseek-ai/dsh-system-prompt',
      config: {
        includeHarnessIdentity: true,
        includeRuntimeContext: false,
        toolOrder: ['fs_read', 'fs_search'],
      },
    },
  ];

  const header = '# Copyright 2026 Google LLC. SPDX-License-Identifier: Apache-2.0\n';
  return {
    id: persona.name,
    presetMeta,
    cordisRows,
    presetYml: `${header}${toYaml(presetMeta)}\n`,
    agentCordisYml: `${header}${toYaml(cordisRows)}\n`,
  };
}

/**
 * Build the primary EGM orchestrator preset for DeepSeek Harness.
 *
 * @param {string} egmRoot
 * @param {string[]} reviewerNames
 * @param {string} [pluginSpec='egm-dsh']
 * @returns {{ id: string, presetMeta: Record<string, unknown>, cordisRows: Array<Record<string, unknown>>, presetYml: string, agentCordisYml: string }}
 */
export function buildOrchestratorPreset(egmRoot, reviewerNames, pluginSpec = 'egm-dsh') {
  const guidePath = toDisplayPath(path.join(egmRoot, 'README.md'));
  const bundleRoot = toDisplayPath(egmRoot);
  const reviewerList = reviewerNames.join(', ');

  const promptText = [
    `请先阅读 ${guidePath}。EGM 资源根目录：${bundleRoot}。`,
    '请基于此根目录解析 agents/、resources/ 与 README.md。',
    '请基于对应技能目录解析 references/。',
    '请基于项目工作目录解析用户文件与输出产物。',
    `严格遵循规范技能。使用全新一次性（one-shot）子代理直接委派审查者，显式指定已注册的只读审查者 agentPreset（${reviewerList}）并启用 read-only 隔离。`,
    '严禁使用 subagent_fork，严禁恢复或复用审查者会话。',
    '等待前台执行完成。仅传递任务描述、资源绝对路径、目标文档、标准与选定阅读清单，不得传递父会话历史、私密推理或记忆。',
    '若原生全新上下文只读委派或必需的审查结果缺失，立即停止；严禁内联模拟 Goldfish 审查者。',
    '在 brainstorm 后接 draft 时，必须先完成全部 7 个 brainstorm 审查者并将发现综合写入 concepts_brief.md 后再开始起草。',
    '在 review 流程中，进入下一阶段前必须先写入当前已完成阶段的报告。',
    '执行 Step 8 前，必须确认产物目录中存在 zoom_out_report.md 并将其绝对路径传给审查者；若缺失则停止。',
    '遵循用户提示词或已加载指令文件中的 "EGM artifact directory: <path>"；写入工作目录之外前必须先请用户确认。',
    '由你本人写入所有报告，并严格保留每一个人工审批关卡。',
  ].join(' ');

  const presetMeta = {
    name: 'egm',
    description: 'DeepSeek Harness 的 EGM 主协调者（实验性）',
  };

  const cordisRows = [
    {
      id: 'persona',
      name: '@deepseek-ai/dsh-persona',
      config: {
        text: promptText,
      },
    },
    {
      id: 'agent-instructions',
      name: '@deepseek-ai/dsh-agent-instructions',
      config: {
        maxBytes: 65536,
      },
    },
    {
      id: 'tool-fs',
      name: '@deepseek-ai/dsh-tool-fs',
      config: {
        workspaceWrite: true,
      },
    },
    {
      id: 'tool-fs-search',
      name: '@deepseek-ai/dsh-tool-fs-search',
    },
    {
      id: 'tool-str-replace-editor',
      name: '@deepseek-ai/dsh-tool-str-replace-editor',
    },
    {
      id: 'tool-subagent',
      name: '@deepseek-ai/dsh-tool-subagent',
    },
    {
      id: 'egm',
      name: pluginSpec,
      config: {
        egmRoot: bundleRoot,
      },
    },
    {
      id: 'prompt-sections',
      name: '@deepseek-ai/dsh-system-prompt',
      config: {
        includeHarnessIdentity: true,
        includeRuntimeContext: true,
      },
    },
  ];

  const header = '# Copyright 2026 Google LLC. SPDX-License-Identifier: Apache-2.0\n';
  return {
    id: 'egm',
    presetMeta,
    cordisRows,
    presetYml: `${header}${toYaml(presetMeta)}\n`,
    agentCordisYml: `${header}${toYaml(cordisRows)}\n`,
  };
}
