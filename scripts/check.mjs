// Type-checks the whole project, then lints only the files changed since the merge base
// with origin/main. The full lint runs on GitHub (.github/workflows/lint.yml).
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lintable = /\.([cm]?[jt]s|[jt]sx|vue)$/;

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function getChangedFiles() {
  let base;
  try {
    base = git('merge-base', 'origin/main', 'HEAD').trim();
  } catch {
    console.error('check: no merge base with origin/main. Run `git fetch origin main` first.');
    process.exit(1);
  }
  // Comparing the base to the working tree covers committed, staged and unstaged changes.
  const tracked = git('diff', '--name-only', '--diff-filter=d', '-z', base);
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
  const files = `${tracked}\0${untracked}`.split('\0').filter(x => lintable.test(x));
  return [...new Set(files)].sort();
}

function run(bin, ...args) {
  const result = spawnSync(process.execPath, [resolve(root, 'node_modules', bin), ...args], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`check: ${result.error.message}`);
  }
  return result.status === 0;
}

const files = getChangedFiles();
const typesOk = run('typescript/bin/tsc', '--noEmit');
let lintOk = true;
if (files.length === 0) {
  console.log('check: no changed files to lint');
} else {
  console.log(`check: linting ${files.length} changed file(s)`);
  lintOk = run('eslint/bin/eslint.js', '--concurrency', 'off', '--no-warn-ignored', '--', ...files);
}
process.exit(typesOk && lintOk ? 0 : 1);
