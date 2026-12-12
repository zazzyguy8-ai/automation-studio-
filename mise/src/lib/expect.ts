/**
 * A test harness small enough to read in one sitting, matching the parent
 * repo's convention of plain tsx scripts over a runner.
 */

let passed = 0;
let failed = 0;
const failures: string[] = [];
let suite = '';

export function describe(name: string): void {
  suite = name;
  console.log(`\n\x1b[1m${name}\x1b[0m`);
}

export function ok(condition: unknown, label: string): void {
  if (condition) {
    passed++;
    console.log(`  \x1b[32mok\x1b[0m   ${label}`);
  } else {
    failed++;
    failures.push(`${suite} / ${label}`);
    console.log(`  \x1b[31mFAIL\x1b[0m ${label}`);
  }
}

export function equal<T>(actual: T, expected: T, label: string): void {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (same) {
    passed++;
    console.log(`  \x1b[32mok\x1b[0m   ${label}`);
  } else {
    failed++;
    failures.push(`${suite} / ${label}`);
    console.log(`  \x1b[31mFAIL\x1b[0m ${label}`);
    console.log(`         expected ${JSON.stringify(expected)}`);
    console.log(`         actual   ${JSON.stringify(actual)}`);
  }
}

export function close(actual: number, expected: number, tolerance: number, label: string): void {
  const diff = Math.abs(actual - expected);
  if (diff <= tolerance) {
    passed++;
    console.log(`  \x1b[32mok\x1b[0m   ${label}`);
  } else {
    failed++;
    failures.push(`${suite} / ${label}`);
    console.log(`  \x1b[31mFAIL\x1b[0m ${label}`);
    console.log(`         expected ${expected} +/- ${tolerance}, got ${actual}`);
  }
}

export function throws(fn: () => unknown, label: string): void {
  try {
    fn();
    failed++;
    failures.push(`${suite} / ${label}`);
    console.log(`  \x1b[31mFAIL\x1b[0m ${label} (did not throw)`);
  } catch {
    passed++;
    console.log(`  \x1b[32mok\x1b[0m   ${label}`);
  }
}

export function report(name: string): void {
  console.log(`\n\x1b[1m${name}\x1b[0m: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}
