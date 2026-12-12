// Copyright 2026 Google LLC.
// SPDX-License-Identifier: Apache-2.0

/**
 * Zero-dependency YAML frontmatter parser for canonical EGM Markdown files.
 * Supports flat scalars, quoted strings, booleans, folded/literal block scalars,
 * and one-level nested mappings used by skills/ and agents/.
 */

function parseScalar(raw) {
  const value = raw.trim();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    if (value.startsWith('"')) {
      return JSON.parse(value);
    }
    return value.slice(1, -1).replaceAll("''", "'");
  }
  return value;
}

function foldBlockLines(lines, style) {
  const isLiteral = style.startsWith('|');
  const chomp = style.endsWith('-') ? 'strip' : style.endsWith('+') ? 'keep' : 'clip';

  let content;
  if (isLiteral) {
    content = lines.join('\n');
  } else {
    // Fold single newlines between non-empty lines into spaces; preserve paragraph breaks.
    const out = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (i === 0) {
        out.push(line);
      } else if (line === '' || lines[i - 1] === '') {
        out.push('\n' + line);
      } else {
        out.push(' ' + line);
      }
    }
    content = out.join('');
  }

  if (chomp === 'strip') {
    return content.replace(/\n+$/, '');
  }
  if (chomp === 'keep') {
    return content + '\n';
  }
  return content.replace(/\n+$/, '') + '\n';
}

function parseSimpleYaml(yamlText, sourceLabel) {
  const lines = yamlText.replace(/\r\n/g, '\n').split('\n');
  const result = {};

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) {
      i += 1;
      continue;
    }

    const match = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(rawLine);
    if (!match) {
      throw new Error(`Unsupported frontmatter line in ${sourceLabel}: ${rawLine}`);
    }
    const [, key, rest] = match;
    const trimmedRest = rest.trim();

    if (/^[>|][+-]?$/.test(trimmedRest)) {
      // Multiline block scalar.
      const blockLines = [];
      let blockIndent = null;
      i += 1;
      while (i < lines.length) {
        const nextLine = lines[i];
        if (!nextLine.trim()) {
          blockLines.push('');
          i += 1;
          continue;
        }
        const indentMatch = /^( +)/.exec(nextLine);
        if (!indentMatch) {
          break;
        }
        const indent = indentMatch[1].length;
        if (blockIndent === null) {
          blockIndent = indent;
        }
        if (indent < blockIndent) {
          break;
        }
        blockLines.push(nextLine.slice(blockIndent));
        i += 1;
      }
      result[key] = foldBlockLines(blockLines, trimmedRest);
      continue;
    }

    if (trimmedRest === '') {
      // Nested mapping (e.g., metadata:).
      const nested = {};
      let hasEntries = false;
      i += 1;
      while (i < lines.length) {
        const nextLine = lines[i];
        if (!nextLine.trim() || nextLine.trim().startsWith('#')) {
          i += 1;
          continue;
        }
        const nestedMatch = /^ +([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(nextLine);
        if (!nestedMatch) {
          break;
        }
        nested[nestedMatch[1]] = parseScalar(nestedMatch[2]);
        hasEntries = true;
        i += 1;
      }
      result[key] = hasEntries ? nested : null;
      continue;
    }

    result[key] = parseScalar(trimmedRest);
    i += 1;
  }

  return result;
}

/**
 * Extract YAML frontmatter and verbatim Markdown body from a file's text.
 *
 * @param {string} markdownText
 * @param {string} [sourceLabel='<unknown>']
 * @returns {{ frontmatter: Record<string, unknown>, body: string }}
 */
export function parseFrontmatter(markdownText, sourceLabel = '<unknown>') {
  const normalized = markdownText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  let startIndex = -1;
  const searchLimit = Math.min(lines.length, 15);
  for (let idx = 0; idx < searchLimit; idx += 1) {
    if (lines[idx].trim() === '---') {
      startIndex = idx;
      break;
    }
  }
  if (startIndex === -1) {
    throw new Error(`No leading frontmatter delimiter ('---') found in ${sourceLabel}`);
  }

  let endIndex = -1;
  for (let idx = startIndex + 1; idx < lines.length; idx += 1) {
    if (lines[idx].trim() === '---') {
      endIndex = idx;
      break;
    }
  }
  if (endIndex === -1) {
    throw new Error(`No closing frontmatter delimiter ('---') found in ${sourceLabel}`);
  }

  const yamlText = lines.slice(startIndex + 1, endIndex).join('\n');
  const frontmatter = parseSimpleYaml(yamlText, sourceLabel);
  const body = lines.slice(endIndex + 1).join('\n').replace(/^\n+/, '');
  return { frontmatter, body };
}
