import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');

function runCmd(command, args, cwd, timeoutMs = 60_000, extraEnv = {}) {
  const start = Date.now();
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: timeoutMs,
    env: { ...process.env, ...extraEnv },
  });
  return {
    status: result.status,
    signal: result.signal,
    error: result.error?.message ?? null,
    timedOut: result.error?.code === 'ETIMEDOUT',
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    durationMs: Date.now() - start,
  };
}

function collectSourceFiles(dir, { excludeTests = false } = {}) {
  const files = [];
  if (!fs.existsSync(dir)) {
    return files;
  }

  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      const rel = path.relative(ROOT_DIR, fullPath).replaceAll(path.sep, '/');
      if (entry.isDirectory()) {
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === 'coverage' ||
          rel.includes('/src/generated')
        ) {
          continue;
        }
        if (excludeTests && rel.includes('/src/tests')) {
          continue;
        }
        stack.push(fullPath);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        if (
          excludeTests &&
          (/\.(test|dbtest)\.(ts|tsx)$/.test(entry.name) || rel.includes('/src/tests/'))
        ) {
          continue;
        }
        files.push(fullPath);
      }
    }
  }
  return files.sort();
}

function findPatternMatches(files, regex) {
  const matches = [];
  for (const file of files) {
    const rel = path.relative(ROOT_DIR, file).replaceAll(path.sep, '/');
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      regex.lastIndex = 0;
      if (regex.test(line)) {
        matches.push({ file: rel, line: idx + 1, text: line.trim() });
      }
    });
  }
  return matches;
}

function detectOversizedFunctions(files, maxFunctionLines = 50) {
  const findings = [];
  const fnSignatureRegex =
    /^(?:export\s+)?(?:async\s+)?(?:function\s+([A-Za-z0-9_]+)|(?:const|let)\s+([A-Za-z0-9_]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z0-9_]+)\s*(?::[^=]+)?=>|(?:public|private|protected)?\s*(?:async\s+)?([A-Za-z0-9_]+)\s*\([^)]*\)\s*(?::\s*[^{]+)?\{)/;

  for (const file of files) {
    const rel = path.relative(ROOT_DIR, file).replaceAll(path.sep, '/');
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);

    let activeFn = null;
    let braceDepth = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!activeFn && !trimmed.startsWith('//') && !trimmed.startsWith('*')) {
        const match = fnSignatureRegex.exec(trimmed);
        if (match && trimmed.includes('{') && !/^(if|for|while|switch|catch|else)\b/.test(trimmed)) {
          const name = match[1] || match[2] || match[3] || 'anonymous';
          if (name !== 'if' && name !== 'for' && name !== 'switch' && name !== 'catch') {
            activeFn = { name, startLine: i + 1 };
            braceDepth = 0;
          }
        }
      }

      if (activeFn) {
        for (const ch of line) {
          if (ch === '{') braceDepth += 1;
          else if (ch === '}') braceDepth -= 1;
        }
        if (braceDepth <= 0) {
          const length = i + 1 - activeFn.startLine + 1;
          if (length > maxFunctionLines) {
            findings.push({
              file: rel,
              line: activeFn.startLine,
              name: activeFn.name,
              length,
            });
          }
          activeFn = null;
          braceDepth = 0;
        }
      }
    }
  }
  return findings;
}

function evaluateBuildAndTypeSafety() {
  const deductions = [];
  let score = 0;

  const beTsc = runCmd('npx', ['tsc', '--noEmit'], BACKEND_DIR);
  const feTsc = runCmd('npx', ['tsc', '--noEmit'], FRONTEND_DIR);
  if (beTsc.status === 0) score += 5;
  else deductions.push(`backend/tsconfig.json:1 — tsc --noEmit failed (${beTsc.error ?? beTsc.stderr.slice(0, 120)})`);
  if (feTsc.status === 0) score += 5;
  else deductions.push(`frontend/tsconfig.json:1 — tsc --noEmit failed (${feTsc.error ?? feTsc.stderr.slice(0, 120)})`);

  const beBuild = runCmd('npm', ['run', 'build'], BACKEND_DIR);
  const feBuild = runCmd('npm', ['run', 'build'], FRONTEND_DIR);
  if (beBuild.status === 0) score += 5;
  else deductions.push(`backend/package.json:1 — npm run build failed (${beBuild.error ?? beBuild.stderr.slice(0, 120)})`);
  if (feBuild.status === 0) score += 5;
  else deductions.push(`frontend/package.json:1 — npm run build failed (${feBuild.error ?? feBuild.stderr.slice(0, 120)})`);

  const bePkg = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, 'package.json'), 'utf8'));
  const postinstall = bePkg.scripts?.postinstall ?? '';
  if (typeof postinstall === 'string' && postinstall.includes('prisma generate')) {
    score += 5;
  } else {
    deductions.push(`backend/package.json — missing "postinstall": "prisma generate"`);
  }

  return { category: 'Build & Type Safety', score, max: 25, deductions };
}

function readLineCoveragePct(workspaceDir) {
  const summaryPath = path.join(workspaceDir, 'coverage', 'coverage-summary.json');
  if (!fs.existsSync(summaryPath)) {
    return null;
  }
  const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
  return typeof summary.total?.lines?.pct === 'number' ? summary.total.lines.pct : null;
}

function evaluateTestsAndCoverage() {
  const deductions = [];
  let score = 0;

  const beTest = runCmd(
    'npx',
    ['vitest', 'run', '--coverage', '--coverage.reporter=json-summary'],
    BACKEND_DIR,
    60_000,
    { CI: 'true' },
  );
  const feTest = runCmd(
    'npx',
    ['vitest', 'run', '--coverage', '--coverage.reporter=json-summary'],
    FRONTEND_DIR,
    60_000,
    { CI: 'true' },
  );

  if (beTest.status === 0 && !beTest.timedOut) score += 8;
  else {
    deductions.push(
      `backend/vitest.config.ts:1 — Vitest failed or timed out (status=${beTest.status}, timedOut=${beTest.timedOut})`,
    );
  }

  if (feTest.status === 0 && !feTest.timedOut) score += 7;
  else {
    deductions.push(
      `frontend/vitest.config.ts:1 — Vitest failed or timed out (status=${feTest.status}, timedOut=${feTest.timedOut})`,
    );
  }

  const bePct = readLineCoveragePct(BACKEND_DIR);
  const fePct = readLineCoveragePct(FRONTEND_DIR);

  if (bePct === null || fePct === null) {
    deductions.push('coverage/coverage-summary.json — coverage summary missing');
  } else {
    const avgPct = (bePct + fePct) / 2;
    const covPoints = avgPct >= 75 ? 10 : Math.round((avgPct / 75) * 10 * 10) / 10;
    score += covPoints;
    if (avgPct < 75) {
      deductions.push(
        `coverage/coverage-summary.json — average line coverage ${avgPct.toFixed(2)}% is below 75%`,
      );
    }
  }

  return {
    category: 'Test Suite & Coverage',
    score,
    max: 25,
    deductions,
    meta: { bePct, fePct },
  };
}

function evaluateSecurityAndHygiene() {
  const deductions = [];
  let score = 0;

  const ignoreCheck = runCmd('git', ['check-ignore', 'backend/.env', '.env'], ROOT_DIR);
  const beExampleExists = fs.existsSync(path.join(BACKEND_DIR, '.env.example'));
  const feExampleExists = fs.existsSync(path.join(FRONTEND_DIR, '.env.example'));
  if (ignoreCheck.status === 0 && beExampleExists && feExampleExists) {
    score += 7;
  } else {
    if (ignoreCheck.status !== 0) deductions.push('.gitignore:1 — .env is not ignored by Git');
    if (!beExampleExists) deductions.push('backend/.env.example — missing');
    if (!feExampleExists) deductions.push('frontend/.env.example — missing');
  }

  const prodFiles = [
    ...collectSourceFiles(path.join(BACKEND_DIR, 'src'), { excludeTests: true }),
    ...collectSourceFiles(path.join(BACKEND_DIR, 'prisma'), { excludeTests: true }),
    ...collectSourceFiles(path.join(FRONTEND_DIR, 'src'), { excludeTests: true }),
  ];

  const secretPatterns = [
    /(?:JWT_SECRET|secret)\s*[:=]\s*['"][^'"]{6,}['"]/i,
    /postgres(?:ql)?:\/\/[^'"`\s]+:[^'"`\s]+@/i,
    /sk-(?:proj|live|test)-[A-Za-z0-9]{12,}/,
    /(?:\|\||\?\?)\s*['"][^'"]*secret[^'"]*['"]/i,
  ];

  const secretHits = [];
  for (const regex of secretPatterns) {
    secretHits.push(...findPatternMatches(prodFiles, regex));
  }

  if (secretHits.length === 0) {
    score += 8;
  } else {
    score += Math.max(0, 8 - secretHits.length * 4);
    for (const hit of secretHits) {
      deductions.push(`${hit.file}:${hit.line} — possible hardcoded/fallback secret`);
    }
  }

  const appSrc = fs.readFileSync(path.join(BACKEND_DIR, 'src', 'app.ts'), 'utf8');
  const openCorsWithCreds =
    /origin\s*:\s*(?:\*|true|['"]\*['"])/.test(appSrc) && /credentials\s*:\s*true/.test(appSrc);
  const authRepoSrc = fs.readFileSync(
    path.join(BACKEND_DIR, 'src', 'modules', 'auth', 'auth.repository.ts'),
    'utf8',
  );
  const hasExplicitSelect =
    authRepoSrc.includes('SAFE_USER_SELECT') && authRepoSrc.includes('select:');

  if (!openCorsWithCreds && hasExplicitSelect) {
    score += 5;
  } else {
    if (openCorsWithCreds) {
      deductions.push('backend/src/app.ts — open CORS paired with credentials: true');
    }
    if (!hasExplicitSelect) {
      deductions.push(
        'backend/src/modules/auth/auth.repository.ts — missing explicit Prisma select projection',
      );
    }
  }

  return { category: 'Security & Secret Hygiene', score, max: 20, deductions };
}

function evaluateStaticCodeQuality() {
  const deductions = [];
  const allSrcFiles = [
    ...collectSourceFiles(path.join(BACKEND_DIR, 'src')),
    ...collectSourceFiles(path.join(FRONTEND_DIR, 'src')),
  ];
  const prodSrcFiles = [
    ...collectSourceFiles(path.join(BACKEND_DIR, 'src'), { excludeTests: true }),
    ...collectSourceFiles(path.join(FRONTEND_DIR, 'src'), { excludeTests: true }),
  ];

  const anyHits = findPatternMatches(allSrcFiles, /:\s*any\b|\bas\s+any\b|@ts-ignore/);
  const anyScore = Math.max(0, 8 - anyHits.length * 2);
  for (const hit of anyHits) {
    deductions.push(`${hit.file}:${hit.line} — unsafe type suppression (${hit.text})`);
  }

  const largeFiles = [];
  for (const file of prodSrcFiles) {
    const lineCount = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    if (lineCount > 250) {
      largeFiles.push({
        file: path.relative(ROOT_DIR, file).replaceAll(path.sep, '/'),
        line: lineCount,
      });
    }
  }
  const longFunctions = detectOversizedFunctions(prodSrcFiles, 35);
  const complexityIssues = largeFiles.length + longFunctions.length;
  const complexityScore = Math.max(0, 6 - complexityIssues);

  for (const lf of largeFiles) {
    deductions.push(`${lf.file}:1 — file has ${lf.line} lines (> 250)`);
  }
  for (const fn of longFunctions) {
    deductions.push(`${fn.file}:${fn.line} — function "${fn.name}" has ${fn.length} lines (> 35)`);
  }

  const slopHits = findPatternMatches(
    allSrcFiles,
    /\/\/\s*(?:Rest of your code|TODO:\s*implement|Claude|Gemini|Antigravity)/i,
  );
  const consoleHits = findPatternMatches(prodSrcFiles, /\bconsole\.log\s*\(/).filter(
    (hit) => hit.file !== 'backend/src/index.ts',
  );

  const slopIssues = slopHits.length + consoleHits.length;
  const slopScore = Math.max(0, 6 - slopIssues * 2);
  for (const hit of slopHits) {
    deductions.push(`${hit.file}:${hit.line} — leftover AI comment (${hit.text})`);
  }
  for (const hit of consoleHits) {
    deductions.push(`${hit.file}:${hit.line} — stray console.log (${hit.text})`);
  }

  return {
    category: 'Static Quality & Slop Check',
    score: anyScore + complexityScore + slopScore,
    max: 20,
    deductions,
  };
}

function evaluateRepoHygieneAndDocs() {
  const deductions = [];
  let score = 0;

  const readmePath = path.join(ROOT_DIR, 'README.md');
  if (fs.existsSync(readmePath)) {
    const readme = fs.readFileSync(readmePath, 'utf8');
    const hasSetup = /quick start|local setup|setup/i.test(readme);
    const hasTests = /running tests|test report|npm test/i.test(readme);
    const hasArch = /architecture/i.test(readme);
    if (readme.length > 500 && hasSetup && hasTests && hasArch) {
      score += 5;
    } else {
      deductions.push('README.md:1 — missing required length (>500 chars) or setup/test/arch section');
    }
  } else {
    deductions.push('README.md — file missing');
  }

  const commitCountRes = runCmd('git', ['rev-list', '--count', 'HEAD'], ROOT_DIR);
  const commitCount = Number.parseInt(commitCountRes.stdout.trim(), 10) || 0;
  const trackedFilesRes = runCmd('git', ['ls-files'], ROOT_DIR);
  const trackedFiles = trackedFilesRes.stdout.split(/\r?\n/).filter(Boolean);
  const badTracked = trackedFiles.filter(
    (file) => file.endsWith('.bundle') || file.startsWith('.antigravity/'),
  );

  const statusRes = runCmd('git', ['status', '--porcelain'], ROOT_DIR);
  const badStaged = statusRes.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((line) => /\.(bundle)$|\.antigravity\//.test(line));

  if (commitCount >= 3 && badTracked.length === 0 && badStaged.length === 0) {
    score += 5;
  } else {
    if (commitCount < 3) {
      deductions.push(`git log — only ${commitCount} commit(s) found (< 3)`);
    }
    for (const file of badTracked) {
      deductions.push(`${file}:1 — forbidden artifact tracked in Git`);
    }
    for (const line of badStaged) {
      deductions.push(`${line.trim()} — untracked/staged temporary bundle or AI directory`);
    }
  }

  return { category: 'Repo Hygiene & Documentation', score, max: 10, deductions };
}

function padRight(value, width) {
  const str = String(value);
  return str.length >= width ? str : str + ' '.repeat(width - str.length);
}

function printScorecard(results) {
  const col1 = 30;
  const col2 = 12;
  const col3 = 8;
  const border = `+${'-'.repeat(col1 + 2)}+${'-'.repeat(col2 + 2)}+${'-'.repeat(col3 + 2)}+`;

  console.log('\n=== Repository Evaluation Scorecard ===');
  console.log(border);
  console.log(
    `| ${padRight('Category', col1)} | ${padRight('Score', col2)} | ${padRight('Status', col3)} |`,
  );
  console.log(border);

  let totalScore = 0;
  let totalMax = 0;

  for (const r of results) {
    totalScore += r.score;
    totalMax += r.max;
    const status = r.score === r.max ? 'PASS' : r.score >= r.max * 0.7 ? 'WARN' : 'FAIL';
    console.log(
      `| ${padRight(r.category, col1)} | ${padRight(`${r.score} / ${r.max}`, col2)} | ${padRight(status, col3)} |`,
    );
  }

  console.log(border);
  const roundedTotal = Math.round(totalScore * 10) / 10;
  console.log(
    `| ${padRight('TOTAL', col1)} | ${padRight(`${roundedTotal} / ${totalMax}`, col2)} | ${padRight(roundedTotal >= 85 ? 'PASS' : 'FAIL', col3)} |`,
  );
  console.log(border);

  const testResult = results.find((r) => r.meta);
  if (testResult?.meta) {
    console.log(
      `Line Coverage: backend=${testResult.meta.bePct ?? 'n/a'}%, frontend=${testResult.meta.fePct ?? 'n/a'}%`,
    );
  }

  const allDeductions = results.flatMap((r) =>
    r.deductions.map((d) => `[${r.category}] ${d}`),
  );

  if (allDeductions.length > 0) {
    console.log('\nDeductions:');
    for (const d of allDeductions) {
      console.log(`  - ${d}`);
    }
  } else {
    console.log('\nDeductions: None');
  }

  console.log(`\nShortlist Readiness Score: ${roundedTotal} / 100\n`);
  return roundedTotal;
}

const results = [
  evaluateBuildAndTypeSafety(),
  evaluateTestsAndCoverage(),
  evaluateSecurityAndHygiene(),
  evaluateStaticCodeQuality(),
  evaluateRepoHygieneAndDocs(),
];

const finalScore = printScorecard(results);
process.exit(finalScore >= 85 ? 0 : 1);
