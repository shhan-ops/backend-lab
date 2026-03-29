/**
 * Run All Benchmarks
 */
import { execSync } from 'child_process';

const benchmarks = ['logging.bench.ts', 'repo.bench.ts', 'concurrency.bench.ts'];

for (const bench of benchmarks) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`Running: ${bench}`);
  console.log('═'.repeat(60));
  try {
    execSync(
      `node --expose-gc node_modules/ts-node/bin/ts-node -r tsconfig-paths/register benchmarks/${bench}`,
      { stdio: 'inherit', cwd: process.cwd() },
    );
  } catch (e) {
    console.error(`Failed to run ${bench}:`, e);
  }
}
