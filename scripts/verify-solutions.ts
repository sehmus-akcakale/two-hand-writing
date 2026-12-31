/**
 * Runs every code solution in content/ against its cases.json.
 *
 *   npm run content:verify                    all lessons, all languages
 *   npm run content:verify -- two-sum lru     only these lessons
 *
 * Set CONTENT_DIR to check another folder, for example a draft pack.
 *
 * Needs python, node and a JDK on the PATH. A missing tool is a failure, never
 * a silent skip: a solution that was not run must not ship.
 */
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { compileContent } from '@thw/content-schema/compiler';
import { JAVASCRIPT_DRIVER, PYTHON_DRIVER, javaSources } from './verify/drivers.ts';
import type { CasesFile, SolutionJob } from './verify/types.ts';

const MIN_CASES = 4;
const TIMEOUT_MS = 60_000;
const contentDir = path.resolve(
  process.env['CONTENT_DIR'] ?? path.join(import.meta.dirname, '../content'),
);
const only = new Set(process.argv.slice(2));

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { timeout: TIMEOUT_MS });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('error', (error) => reject(new Error(`${command}: ${error.message}`)));
    child.on('close', (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`${command} exited with ${code}\n${stderr}`)),
    );
  });
}

function canonical(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map(canonical).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
}

const runners: Record<string, (jobs: SolutionJob[], dir: string) => Promise<string>> = {
  async python(jobs, dir) {
    await writeFile(path.join(dir, 'driver.py'), PYTHON_DRIVER);
    await writeFile(path.join(dir, 'jobs.json'), JSON.stringify(jobs));
    const python = process.env['PYTHON'] ?? (process.platform === 'win32' ? 'python' : 'python3');
    return run(python, [path.join(dir, 'driver.py'), path.join(dir, 'jobs.json')]);
  },
  async javascript(jobs, dir) {
    await writeFile(path.join(dir, 'driver.cjs'), JAVASCRIPT_DRIVER);
    await writeFile(path.join(dir, 'jobs.json'), JSON.stringify(jobs));
    return run(process.execPath, [path.join(dir, 'driver.cjs'), path.join(dir, 'jobs.json')]);
  },
  async java(jobs, dir) {
    const files = Object.entries(javaSources(jobs));
    for (const [name, source] of files) {
      await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
      await writeFile(path.join(dir, name), source);
    }
    const out = path.join(dir, 'out');
    const sources = files.map(([name]) => path.join(dir, name));
    await run('javac', ['-encoding', 'UTF-8', '-d', out, ...sources]);
    return run('java', ['-Dstdout.encoding=UTF-8', '-cp', out, 'main.Main']);
  },
};

const catalog = await compileContent(contentDir);
const problems: string[] = [];
const jobsByLanguage = new Map<string, SolutionJob[]>();
const casesBySlug = new Map<string, CasesFile>();

for (const { packId, lesson } of catalog.lessons) {
  if (lesson.kind !== 'code-problem' || (only.size > 0 && !only.has(lesson.slug))) continue;
  const file = path.join(contentDir, packId, lesson.slug, 'cases.json');
  let cases: CasesFile;
  try {
    cases = JSON.parse(await readFile(file, 'utf8')) as CasesFile;
  } catch (error) {
    problems.push(`${lesson.slug}: cases.json: ${String(error)}`);
    continue;
  }
  if (cases.cases.length < MIN_CASES)
    problems.push(`${lesson.slug}: needs at least ${MIN_CASES} cases`);
  casesBySlug.set(lesson.slug, cases);

  for (const exercise of lesson.exercises) {
    const entry = cases.entry[exercise.id];
    if (!entry || !(exercise.language in runners)) {
      problems.push(
        `${lesson.slug}/${exercise.id}: no entry name or no runner for ${exercise.language}`,
      );
      continue;
    }
    const jobs = jobsByLanguage.get(exercise.language) ?? [];
    jobs.push({ ...cases, slug: lesson.slug, code: exercise.text, entry });
    jobsByLanguage.set(exercise.language, jobs);
  }
}

const workDir = await mkdtemp(path.join(os.tmpdir(), 'thw-verify-'));
try {
  await Promise.all(
    [...jobsByLanguage].map(async ([language, jobs]) => {
      const dir = path.join(workDir, language);
      await mkdir(dir);
      const expected = jobs.reduce((sum, job) => sum + job.cases.length, 0);
      try {
        const output = await runners[language]!(jobs, dir);
        const lines = output.trim().split('\n').filter(Boolean);
        let passed = 0;
        for (const text of lines) {
          const line = JSON.parse(text) as {
            slug: string;
            index: number;
            value?: unknown;
            error?: string;
          };
          const cases = casesBySlug.get(line.slug)!;
          const testCase = cases.cases[line.index]!;
          const clean = cases.compare === 'unordered' ? canonical : (value: unknown) => value;
          if (
            line.error === undefined &&
            isDeepStrictEqual(clean(line.value), clean(testCase.expected))
          ) {
            passed += 1;
          } else {
            problems.push(
              `${line.slug}/${language} case ${line.index + 1}: args ${JSON.stringify(testCase.args)}, ` +
                `expected ${JSON.stringify(testCase.expected)}, got ${line.error ?? JSON.stringify(line.value)}`,
            );
          }
        }
        if (lines.length !== expected)
          problems.push(`${language}: ran ${lines.length} of ${expected} cases`);
        console.log(
          `${language}: ${passed}/${expected} cases passed in ${jobs.length} solution(s)`,
        );
      } catch (error) {
        problems.push(`${language}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }),
  );
} finally {
  await rm(workDir, { recursive: true, force: true });
}

const hasProblems = catalog.lessons.some(({ lesson }) => lesson.kind === 'code-problem');
if (hasProblems && jobsByLanguage.size === 0) problems.push('no solutions found to verify');
console.log(
  `${catalog.lessons.length} lesson(s) in ${catalog.packs.length} pack(s), revision ${catalog.revision}`,
);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
