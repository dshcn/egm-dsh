// Copyright 2026 Google LLC.
// SPDX-License-Identifier: Apache-2.0

/**
 * DeepSeek Harness (dsh) Cordis plugin for the Elephant-Goldfish Model (EGM).
 *
 * Registers canonical EGM skills from `skills/` via `ctx.skills.register()`
 * and resolves `agents/`, `resources/`, and `README.md` against the plugin root.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from './frontmatter.mjs';
import { EXPECTED_SKILLS, REVIEWERS, loadReviewerPersonas } from './presets.mjs';

export const name = 'egm';
export const inject = ['skills'];

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_RESOURCES = Object.freeze([
  'package.json',
  'README.md',
  'skills',
  'agents',
  'resources/execution_instructions.md',
  'resources/document_standards',
]);

function hasRequiredResources(candidateRoot) {
  return REQUIRED_RESOURCES.every((relative) =>
    fs.existsSync(path.join(candidateRoot, relative)),
  );
}

/**
 * Resolve the EGM plugin root containing `package.json`, `README.md`, `skills/`,
 * `agents/`, and `resources/`.
 *
 * Search order:
 * 1. Explicit `config.egmRoot`
 * 2. Package root (`<PACKAGE_ROOT>`)
 *
 * @param {{ egmRoot?: string }} [config={}]
 * @returns {string}
 */
export function resolveEgmRoot(config = {}) {
  const candidate =
    typeof config?.egmRoot === 'string' && config.egmRoot.trim()
      ? path.resolve(config.egmRoot)
      : PACKAGE_ROOT;

  if (hasRequiredResources(candidate)) {
    return candidate;
  }

  const missing = REQUIRED_RESOURCES.filter(
    (relative) => !fs.existsSync(path.join(candidate, relative)),
  );
  throw new Error(
    `EGM root is incomplete or missing (${candidate}). ` +
      `Missing required paths: ${missing.join(', ')}. ` +
      'Install the complete EGM package rather than copying skills/ alone.',
  );
}

function toDisplayPath(filePath) {
  return filePath.replace(/\\/g, '/');
}

/**
 * Load canonical EGM skills from `<egmRoot>/skills/<dir>/SKILL.md` as DSH
 * `SkillRegistration` payloads.
 *
 * @param {string} egmRoot
 * @returns {Array<{
 *   name: string,
 *   description: string,
 *   content: string,
 *   source: string,
 *   resourceBase: { kind: 'directory', path: string },
 *   invocation: { modelInvocable: boolean, userInvocable: boolean },
 *   metadata: Record<string, unknown>,
 * }>}
 */
export function loadCanonicalSkills(egmRoot) {
  const skillsDir = path.join(egmRoot, 'skills');
  const entries = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const guidePath = toDisplayPath(path.join(egmRoot, 'README.md'));
  const rootDisplay = toDisplayPath(egmRoot);
  const registrations = [];
  const seenNames = new Set();

  for (const entry of entries) {
    const skillDir = path.join(skillsDir, entry.name);
    const skillFile = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      continue;
    }
    const raw = fs.readFileSync(skillFile, 'utf8');
    const { frontmatter, body } = parseFrontmatter(raw, skillFile);

    if (typeof frontmatter.name !== 'string' || !frontmatter.name.trim()) {
      throw new Error(`Missing canonical skill name in ${skillFile}`);
    }
    if (typeof frontmatter.description !== 'string' || !frontmatter.description.trim()) {
      throw new Error(`Missing canonical skill description in ${skillFile}`);
    }

    const skillName = frontmatter.name.trim();
    if (seenNames.has(skillName)) {
      throw new Error(`Duplicate canonical skill name: ${skillName}`);
    }
    seenNames.add(skillName);

    const disableModelInvocation = frontmatter['disable-model-invocation'] === true;
    const dshPreamble = [
      '<!-- DeepSeek Harness 运行时路由头（下方为规范技能正文） -->',
      `在 DeepSeek Harness (\`dsh\`) 中，请先阅读 \`${guidePath}\`。`,
      `EGM 插件根目录：\`${rootDisplay}\`。请基于此根目录解析 \`agents/\`、\`resources/\` 与 \`README.md\`，并基于 \`${toDisplayPath(skillDir)}\` 解析 \`references/\`。`,
      '',
    ].join('\n');

    registrations.push({
      name: skillName,
      description: frontmatter.description.trim(),
      content: `${dshPreamble}${body}`,
      source: 'egm',
      resourceBase: {
        kind: 'directory',
        path: skillDir,
      },
      invocation: {
        modelInvocable: !disableModelInvocation,
        userInvocable: true,
      },
      metadata: {
        egmRoot: rootDisplay,
        canonicalSkillPath: toDisplayPath(skillFile),
        ...(frontmatter.metadata && typeof frontmatter.metadata === 'object'
          ? frontmatter.metadata
          : {}),
      },
    });
  }

  for (const expected of EXPECTED_SKILLS) {
    if (!seenNames.has(expected)) {
      throw new Error(`Missing expected canonical skill '${expected}' under ${skillsDir}`);
    }
  }

  // Validate all canonical reviewer personas exist so skills never register broken targets.
  loadReviewerPersonas(egmRoot);

  return registrations;
}

/**
 * Cordis plugin entrypoint for DeepSeek Harness.
 *
 * Registers every canonical EGM skill with `ctx.skills.register(...)` and returns
 * an idempotent disposer for clean Cordis teardown.
 *
 * @param {{ skills?: { register?: (skill: Record<string, unknown>) => (() => void) | void }, on?: (event: string, listener: () => void) => unknown }} ctx
 * @param {{ egmRoot?: string }} [config={}]
 * @returns {() => void}
 */
export function apply(ctx, config = {}) {
  if (!ctx?.skills || typeof ctx.skills.register !== 'function') {
    throw new Error(
      'DeepSeek Harness skill service (`ctx.skills.register`) is unavailable. ' +
        'Ensure `@deepseek-ai/dsh-skill` is mounted before loading `egm-dsh`.',
    );
  }

  const egmRoot = resolveEgmRoot(config);
  const registrations = loadCanonicalSkills(egmRoot);
  const disposers = [];

  try {
    for (const registration of registrations) {
      const dispose = ctx.skills.register(registration);
      if (typeof dispose === 'function') {
        disposers.push(dispose);
      }
    }
  } catch (error) {
    while (disposers.length > 0) {
      const dispose = disposers.pop();
      try {
        dispose();
      } catch {
        // Best-effort rollback of already-registered skills.
      }
    }
    throw error;
  }

  let disposed = false;
  const disposeAll = () => {
    if (disposed) return;
    disposed = true;
    while (disposers.length > 0) {
      const dispose = disposers.pop();
      dispose();
    }
  };

  if (typeof ctx.on === 'function') {
    ctx.on('dispose', disposeAll);
  }

  return disposeAll;
}

export { EXPECTED_SKILLS, REVIEWERS };
