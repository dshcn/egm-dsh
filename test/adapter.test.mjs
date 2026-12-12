// Copyright 2026 Google LLC.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { install } from '../install.mjs';
import { parseFrontmatter } from '../lib/frontmatter.mjs';
import {
  EXPECTED_SKILLS,
  REVIEWERS,
  apply,
  inject,
  loadCanonicalSkills,
  name as pluginName,
  resolveEgmRoot,
} from '../lib/index.mjs';
import {
  HOST_MIN_VERSION,
  buildOrchestratorPreset,
  buildReviewerPreset,
  loadReviewerPersonas,
} from '../lib/presets.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeTempDir(prefix = 'egm-dsh-test-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function createFakeCordisContext({ failOnSkillName = null } = {}) {
  const registered = new Map();
  const disposeListeners = [];

  const ctx = {
    skills: {
      register(skill) {
        if (failOnSkillName && skill.name === failOnSkillName) {
          throw new Error(`Simulated registration failure for ${skill.name}`);
        }
        registered.set(skill.name, skill);
        return () => {
          registered.delete(skill.name);
        };
      },
    },
    on(event, listener) {
      if (event === 'dispose') {
        disposeListeners.push(listener);
      }
    },
    triggerDispose() {
      for (const listener of disposeListeners) {
        listener();
      }
    },
  };

  return { ctx, registered };
}

describe('DeepSeek Harness Cordis plugin manifest and metadata', () => {
  it('declares valid dsh.bundle, icon, files, and scripts in package.json', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
    );

    assert.equal(pkg.name, 'egm-dsh');
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
    assert.equal(pkg.license, 'Apache-2.0');
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.icon, './icon.svg');
    assert.ok(fs.existsSync(path.join(REPO_ROOT, pkg.icon)));
    assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml');
    assert.ok(fs.existsSync(path.join(REPO_ROOT, pkg.dsh.bundle.patch)));
    assert.equal(pkg.engines.node, '>=24');
    assert.equal(pkg.engines.dsh, `>=${HOST_MIN_VERSION}`);
    assert.ok(pkg.peerDependencies['@deepseek-ai/cordis']);
    assert.equal(pkg.scripts.pack, 'npm pack');
    for (const requiredFile of [
      'cordis.patch.yml',
      'icon.svg',
      'LICENSE',
      'README.md',
      'lib/',
      'skills/',
      'agents/',
      'resources/',
    ]) {
      assert.ok(pkg.files.includes(requiredFile), `Missing files entry: ${requiredFile}`);
    }
  });

  it('exports Cordis plugin metadata (`name` and `inject`)', () => {
    assert.equal(pluginName, 'egm');
    assert.deepEqual(inject, ['skills']);
  });
});

describe('Frontmatter parser', () => {
  it('parses all canonical skills and reviewer personas without errors', () => {
    const skills = loadCanonicalSkills(REPO_ROOT);
    assert.equal(skills.length, EXPECTED_SKILLS.length);
    assert.deepEqual(
      skills.map((s) => s.name).sort(),
      [...EXPECTED_SKILLS].sort(),
    );

    const personas = loadReviewerPersonas(REPO_ROOT);
    assert.equal(personas.length, REVIEWERS.length);
    for (const persona of personas) {
      assert.match(persona.name, /^egm-[a-z-]+$/);
      assert.ok(persona.description.length > 5);
    }
  });

  it('rejects markdown missing frontmatter delimiters', () => {
    assert.throws(
      () => parseFrontmatter('# No frontmatter here\n', 'missing.md'),
      /leading frontmatter delimiter/,
    );
    assert.throws(
      () => parseFrontmatter('---\nname: broken\n', 'unclosed.md'),
      /closing frontmatter delimiter/,
    );
  });
});

describe('Cordis `apply(ctx)` skill registration and lifecycle', () => {
  it('registers all nine canonical skills with verbatim bodies and clean teardown', () => {
    const { ctx, registered } = createFakeCordisContext();
    const dispose = apply(ctx);

    assert.equal(registered.size, EXPECTED_SKILLS.length);
    for (const expectedName of EXPECTED_SKILLS) {
      assert.ok(registered.has(expectedName), `Missing registered skill: ${expectedName}`);
      const skill = registered.get(expectedName);
      const canonicalFile = path.join(REPO_ROOT, 'skills', expectedName, 'SKILL.md');
      const { frontmatter, body } = parseFrontmatter(
        fs.readFileSync(canonicalFile, 'utf8'),
        canonicalFile,
      );

      assert.equal(skill.source, 'egm');
      assert.equal(skill.description, frontmatter.description);
      assert.deepEqual(skill.resourceBase, {
        kind: 'directory',
        path: path.join(REPO_ROOT, 'skills', expectedName),
      });
      assert.equal(
        skill.invocation.modelInvocable,
        frontmatter['disable-model-invocation'] !== true,
      );
      assert.equal(skill.invocation.userInvocable, true);
      assert.ok(skill.content.includes('README.md'));
      assert.ok(skill.content.endsWith(body));
    }

    ctx.triggerDispose();
    assert.equal(registered.size, 0);
    assert.doesNotThrow(() => dispose());
  });

  it('rolls back already-registered skills if registration fails mid-way', () => {
    const { ctx, registered } = createFakeCordisContext({
      failOnSkillName: 'egm-review',
    });
    assert.throws(() => apply(ctx), /Simulated registration failure/);
    assert.equal(registered.size, 0);
  });

  it('fails clearly when ctx.skills.register is missing', () => {
    assert.throws(() => apply({}), /ctx\.skills\.register/);
  });

  it('rejects a skills-only root missing agents/ or resources/', () => {
    const tmp = makeTempDir();
    try {
      fs.cpSync(path.join(REPO_ROOT, 'skills'), path.join(tmp, 'skills'), {
        recursive: true,
      });
      assert.throws(
        () => resolveEgmRoot({ egmRoot: tmp }),
        /Install the complete EGM package/,
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Preset composition and Goldfish isolation contracts', () => {
  it('builds strictly read-only reviewer presets without instruction-file injection', () => {
    const personas = loadReviewerPersonas(REPO_ROOT);
    const forbiddenPlugins = new Set([
      '@deepseek-ai/dsh-agent-instructions',
      '@deepseek-ai/dsh-tool-str-replace-editor',
      '@deepseek-ai/dsh-tool-bash-persistent',
      '@deepseek-ai/dsh-tool-subagent',
    ]);

    for (const persona of personas) {
      const preset = buildReviewerPreset(persona, REPO_ROOT);
      assert.equal(preset.id, persona.name);

      const pluginNames = new Set(preset.cordisRows.map((row) => row.name));
      for (const forbidden of forbiddenPlugins) {
        assert.ok(
          !pluginNames.has(forbidden),
          `${persona.name} must not mount ${forbidden}`,
        );
      }

      const fsRow = preset.cordisRows.find((row) => row.name === '@deepseek-ai/dsh-tool-fs');
      assert.equal(fsRow?.config?.workspaceWrite, false);

      const promptRow = preset.cordisRows.find(
        (row) => row.name === '@deepseek-ai/dsh-system-prompt',
      );
      assert.equal(promptRow?.config?.includeRuntimeContext, false);

      const personaRow = preset.cordisRows.find(
        (row) => row.name === '@deepseek-ai/dsh-persona',
      );
      assert.ok(personaRow.config.text.includes(`agents/${persona.fileKey}.md`));
      assert.ok(personaRow.config.text.includes('incomplete review'));
      assert.ok(
        personaRow.config.text.includes(
          '仅在规范阶段明确要求且显式提供时，才读取先前报告。',
        ),
      );
      assert.ok(!personaRow.config.text.includes('Read-Only Protocol'));
    }
  });

  it('builds the primary egm orchestrator preset with direct dispatch and isolation rules', () => {
    const personas = loadReviewerPersonas(REPO_ROOT);
    const reviewerNames = personas.map((p) => p.name);
    const orchestrator = buildOrchestratorPreset(REPO_ROOT, reviewerNames);

    assert.equal(orchestrator.id, 'egm');
    const personaRow = orchestrator.cordisRows.find(
      (row) => row.name === '@deepseek-ai/dsh-persona',
    );
    for (const reviewerName of reviewerNames) {
      assert.ok(personaRow.config.text.includes(reviewerName));
    }
    assert.ok(personaRow.config.text.includes('严禁使用 subagent_fork'));
    assert.ok(personaRow.config.text.includes('严禁恢复或复用审查者会话'));
    assert.ok(personaRow.config.text.includes('read-only 隔离'));
    assert.ok(personaRow.config.text.includes('EGM artifact directory: <path>'));
    assert.ok(personaRow.config.text.includes('保留每一个人工审批关卡'));

    const pluginNames = new Set(orchestrator.cordisRows.map((row) => row.name));
    assert.ok(pluginNames.has('@deepseek-ai/dsh-tool-subagent'));
    assert.ok(pluginNames.has('egm-dsh'));
  });
});

describe('Staging installer (`install.mjs`)', () => {
  it('stages a self-contained relocatable plugin with checksums and presets', async () => {
    const tmp = makeTempDir();
    try {
      const destination = path.join(tmp, 'EGM candidate café');
      const patchPath = install(destination);

      assert.ok(fs.existsSync(patchPath));
      const identity = JSON.parse(
        fs.readFileSync(path.join(destination, 'installation.json'), 'utf8'),
      );
      const pkg = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
      );

      assert.equal(identity.name, pkg.name);
      assert.equal(identity.version, pkg.version);
      assert.equal(identity.host_min_version, HOST_MIN_VERSION);
      assert.equal(identity.status, 'experimental');

      for (const [relative, digest] of Object.entries(identity.sha256)) {
        const installedFile = path.join(destination, relative);
        const installedBytes = fs.readFileSync(installedFile);
        assert.equal(
          crypto.createHash('sha256').update(installedBytes).digest('hex'),
          digest,
        );
      }

      const presetsDir = path.join(destination, 'agent-presets');
      const presetDirs = fs.readdirSync(presetsDir).sort();
      const expectedPresetNames = [
        'egm',
        ...loadReviewerPersonas(REPO_ROOT).map((p) => p.name),
      ].sort();
      assert.deepEqual(presetDirs, expectedPresetNames);
      for (const presetName of expectedPresetNames) {
        assert.ok(fs.existsSync(path.join(presetsDir, presetName, 'preset.yml')));
        assert.ok(fs.existsSync(path.join(presetsDir, presetName, 'agent.cordis.yml')));
      }

      assert.deepEqual(
        fs.readFileSync(path.join(destination, 'plugin', 'icon.svg')),
        fs.readFileSync(path.join(REPO_ROOT, 'icon.svg')),
      );

      const stagedPluginUrl = pathToFileURL(
        path.join(destination, 'plugin', 'lib', 'index.mjs'),
      ).href;
      const stagedPlugin = await import(stagedPluginUrl);
      const { ctx, registered } = createFakeCordisContext();
      stagedPlugin.apply(ctx);
      assert.equal(registered.size, EXPECTED_SKILLS.length);
      assert.equal(
        registered.get('egm-review').resourceBase.path,
        path.join(destination, 'plugin', 'skills', 'egm-review'),
      );
      ctx.triggerDispose();
      assert.equal(registered.size, 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('refuses existing directories, dangling symlinks, repo-internal paths, and unsafe characters', () => {
    const tmp = makeTempDir();
    try {
      const existing = path.join(tmp, 'existing');
      fs.mkdirSync(existing);
      const sentinel = path.join(existing, 'keep.txt');
      fs.writeFileSync(sentinel, 'do not touch', 'utf8');
      assert.throws(() => install(existing), { code: 'EEXIST' });
      assert.equal(fs.readFileSync(sentinel, 'utf8'), 'do not touch');

      const dangling = path.join(tmp, 'dangling');
      fs.symlinkSync(path.join(tmp, 'absent'), dangling);
      assert.throws(() => install(dangling), { code: 'EEXIST' });
      assert.ok(fs.lstatSync(dangling).isSymbolicLink());

      assert.throws(
        () => install(path.join(REPO_ROOT, 'unused-dsh-test-dir')),
        /outside the source tree/,
      );

      for (const bad of ['bad*', 'bad?', 'bad[glob]', '{env:HOME}', '$ARGUMENTS']) {
        assert.throws(() => install(path.join(tmp, bad)), /template or glob/);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

function runNpmPack(packDestination, cacheDir) {
  const env = { ...process.env, npm_config_cache: cacheDir };
  const args = ['pack', '--pack-destination', packDestination];
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && /\.[cm]?js$/i.test(npmExecPath) && fs.existsSync(npmExecPath)) {
    return execFileSync(process.execPath, [npmExecPath, ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf8',
    });
  }
  const bundledNpmCli = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js',
  );
  if (fs.existsSync(bundledNpmCli)) {
    return execFileSync(process.execPath, [bundledNpmCli, ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf8',
    });
  }
  return execFileSync('npm', args, {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
}

describe('`npm pack` tarball build', () => {
  it('builds a self-contained .tgz from the repo root that loads standalone', async () => {
    const tmp = makeTempDir('egm-dsh-npm-pack-');
    const cacheDir = path.join(tmp, 'npm-cache');
    fs.mkdirSync(cacheDir);
    try {
      const stdout = runNpmPack(tmp, cacheDir);
      const tarballName = stdout.trim().split(/\r?\n/).pop();
      const tarballPath = path.join(tmp, tarballName);
      assert.ok(fs.existsSync(tarballPath), `Missing tarball: ${tarballPath}`);

      const extractDir = path.join(tmp, 'extracted');
      fs.mkdirSync(extractDir);
      execFileSync('tar', ['-xzf', tarballName, '-C', 'extracted'], { cwd: tmp });

      const pkgRoot = path.join(extractDir, 'package');
      assert.ok(fs.existsSync(path.join(pkgRoot, 'package.json')));
      assert.ok(fs.existsSync(path.join(pkgRoot, 'cordis.patch.yml')));
      assert.ok(fs.existsSync(path.join(pkgRoot, 'icon.svg')));
      assert.ok(fs.existsSync(path.join(pkgRoot, 'LICENSE')));
      assert.ok(fs.existsSync(path.join(pkgRoot, 'README.md')));
      assert.ok(!fs.existsSync(path.join(pkgRoot, 'test')));
      assert.ok(!fs.existsSync(path.join(pkgRoot, 'install.mjs')));

      const unpackedPluginUrl = pathToFileURL(
        path.join(pkgRoot, 'lib', 'index.mjs'),
      ).href;
      const unpackedPlugin = await import(unpackedPluginUrl);
      const { ctx, registered } = createFakeCordisContext();
      unpackedPlugin.apply(ctx);
      assert.equal(registered.size, EXPECTED_SKILLS.length);
      assert.equal(
        registered.get('egm-review').resourceBase.path,
        path.join(pkgRoot, 'skills', 'egm-review'),
      );
      ctx.triggerDispose();
      assert.equal(registered.size, 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
