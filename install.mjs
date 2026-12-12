#!/usr/bin/env node
// Copyright 2026 Google LLC.
// SPDX-License-Identifier: Apache-2.0

/**
 * Stage an isolated DeepSeek Harness (dsh) candidate installation (plugin +
 * agent presets + Cordis patch + SHA-256 manifest) without modifying `~/.dsh/`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  HOST_MIN_VERSION,
  buildOrchestratorPreset,
  buildReviewerPreset,
  loadReviewerPersonas,
  toYaml,
} from './lib/presets.mjs';

const REPO_ROOT = path.dirname(fileURLToPath(import.meta.url));

const RUNTIME_DIRS = Object.freeze(['lib', 'skills', 'agents', 'resources']);
const RUNTIME_FILES = Object.freeze(['package.json', 'icon.svg', 'LICENSE', 'README.md']);

const UNSAFE_PATH_CHARS = /[*?[\]{}!@`$\n\r]/;

function isInside(childPath, parentPath) {
  const rel = path.relative(parentPath, childPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function assertNoSymlinks(sourcePath, rootPath) {
  const rel = path.relative(rootPath, sourcePath);
  const parts = rel ? rel.split(path.sep) : [];
  let cursor = rootPath;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    if (fs.lstatSync(cursor).isSymbolicLink()) {
      throw new Error(`Refusing symlink in source tree: ${cursor}`);
    }
  }
}

function copyTreeNoSymlinks(sourceDir, destDir, rootPath) {
  assertNoSymlinks(sourceDir, rootPath);
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const src = path.join(sourceDir, entry.name);
    const dst = path.join(destDir, entry.name);
    const stat = fs.lstatSync(src);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing symlink in source tree: ${src}`);
    }
    if (stat.isDirectory()) {
      copyTreeNoSymlinks(src, dst, rootPath);
    } else if (stat.isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

function collectFilesRecursive(dir, baseDir = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files.sort((a, b) =>
    path.relative(baseDir, a).localeCompare(path.relative(baseDir, b)),
  );
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function toPosixPath(filePath) {
  return filePath.replace(/\\/g, '/');
}

function resolveParentRealpath(targetPath) {
  const segments = [];
  let cursor = path.resolve(targetPath);
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    segments.unshift(path.basename(cursor));
    cursor = parent;
  }
  const realBase = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  return path.join(realBase, ...segments);
}

function pathExistsOrSymlink(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (error) {
    if (error && error.code === 'ENOENT') return false;
    throw error;
  }
}

/**
 * Create a new DeepSeek Harness candidate installation at `destination`.
 * Refuses to overwrite existing paths or dangling symlinks, and removes partial
 * output if any step fails.
 *
 * @param {string} destinationArg
 * @returns {string} Path to the generated `cordis.patch.yml`
 */
export function install(destinationArg) {
  if (typeof destinationArg !== 'string' || !destinationArg.trim()) {
    throw new Error('Destination path is required');
  }
  const expanded = destinationArg.startsWith('~/')
    ? path.join(process.env.HOME || '', destinationArg.slice(2))
    : destinationArg;
  const absolute = path.resolve(expanded);

  if (pathExistsOrSymlink(absolute)) {
    const error = new Error(`Destination already exists: ${absolute}`);
    error.code = 'EEXIST';
    throw error;
  }

  const resolved = resolveParentRealpath(absolute);
  if (UNSAFE_PATH_CHARS.test(resolved)) {
    throw new Error('Installation path contains template or glob characters');
  }
  if (isInside(resolved, fs.realpathSync(REPO_ROOT))) {
    throw new Error('Install outside the source tree');
  }

  fs.mkdirSync(resolved, { recursive: true });
  try {
    return populate(resolved);
  } catch (error) {
    try {
      fs.rmSync(resolved, { recursive: true, force: true });
    } catch {
      // Fall through to report leftover directory if removal failed.
    }
    if (fs.existsSync(resolved)) {
      console.error(`Could not remove ${resolved}`);
    }
    throw error;
  }
}

function populate(destination) {
  const pluginDir = path.join(destination, 'plugin');
  const presetsDir = path.join(destination, 'agent-presets');

  fs.mkdirSync(pluginDir);
  for (const directory of RUNTIME_DIRS) {
    copyTreeNoSymlinks(
      path.join(REPO_ROOT, directory),
      path.join(pluginDir, directory),
      REPO_ROOT,
    );
  }
  for (const filename of RUNTIME_FILES) {
    const src = path.join(REPO_ROOT, filename);
    assertNoSymlinks(src, REPO_ROOT);
    fs.copyFileSync(src, path.join(pluginDir, filename));
  }

  const patchHeader =
    '# Copyright 2026 Google LLC. SPDX-License-Identifier: Apache-2.0\n' +
    '# Experimental DeepSeek Harness (dsh) profile patch for EGM.\n';

  const pluginPatchData = [
    {
      insert: [
        {
          id: 'egm',
          name: toPosixPath(pluginDir),
          config: {
            egmRoot: toPosixPath(pluginDir),
          },
        },
      ],
    },
  ];
  const patchText = `${patchHeader}${toYaml(pluginPatchData)}\n`;
  const rootPatchPath = path.join(destination, 'cordis.patch.yml');
  fs.writeFileSync(rootPatchPath, patchText, 'utf8');
  fs.writeFileSync(path.join(pluginDir, 'cordis.patch.yml'), patchText, 'utf8');

  // Generate the 8 read-only Goldfish reviewer presets and the primary egm orchestrator preset.
  const personas = loadReviewerPersonas(pluginDir);
  fs.mkdirSync(presetsDir);
  for (const persona of personas) {
    const preset = buildReviewerPreset(persona, pluginDir);
    const presetDir = path.join(presetsDir, preset.id);
    fs.mkdirSync(presetDir);
    fs.writeFileSync(path.join(presetDir, 'preset.yml'), preset.presetYml, 'utf8');
    fs.writeFileSync(path.join(presetDir, 'agent.cordis.yml'), preset.agentCordisYml, 'utf8');
  }

  const orchestrator = buildOrchestratorPreset(
    pluginDir,
    personas.map((persona) => persona.name),
    toPosixPath(pluginDir),
  );
  const orchestratorDir = path.join(presetsDir, orchestrator.id);
  fs.mkdirSync(orchestratorDir);
  fs.writeFileSync(path.join(orchestratorDir, 'preset.yml'), orchestrator.presetYml, 'utf8');
  fs.writeFileSync(
    path.join(orchestratorDir, 'agent.cordis.yml'),
    orchestrator.agentCordisYml,
    'utf8',
  );

  const pkg = JSON.parse(
    fs.readFileSync(path.join(pluginDir, 'package.json'), 'utf8'),
  );
  const sha256 = {};
  for (const filePath of collectFilesRecursive(pluginDir, destination)) {
    sha256[toPosixPath(path.relative(destination, filePath))] = sha256File(filePath);
  }

  fs.writeFileSync(
    path.join(destination, 'installation.json'),
    `${JSON.stringify(
      {
        name: pkg.name,
        version: pkg.version,
        host_min_version: HOST_MIN_VERSION,
        status: 'experimental',
        plugin_dir: toPosixPath(pluginDir),
        presets_dir: toPosixPath(presetsDir),
        sha256,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  return rootPatchPath;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const destinationArg = process.argv[2];
  if (!destinationArg || destinationArg === '-h' || destinationArg === '--help') {
    console.error('Usage: node install.mjs <new-destination-dir>');
    process.exit(destinationArg ? 0 : 2);
  }
  try {
    console.log(install(destinationArg));
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}
