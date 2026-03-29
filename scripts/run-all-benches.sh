#!/bin/bash
# Run all benchmarks with --expose-gc enabled
# Usage: bash scripts/run-all-benches.sh

set -e

echo "🚀 Running all benchmarks with --expose-gc"
echo "=============================================="

BENCH_DIR="$(dirname "$0")/../benchmarks"
TS_NODE="node_modules/.bin/ts-node"
TSCONFIG="tsconfig.json"

run_bench() {
  local name=$1
  echo ""
  echo "▶ Running: $name"
  echo "----------------------------------------------"
  node --expose-gc --max-old-space-size=1024 \
    -r tsconfig-paths/register \
    -e "require('ts-node').register({ project: '${TSCONFIG}' }); require('${BENCH_DIR}/${name}')"
}

run_bench "logging.bench.ts"
run_bench "repo.bench.ts"
run_bench "concurrency.bench.ts"

echo ""
echo "✅ All benchmarks completed"
