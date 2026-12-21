// Jest test sequencer that splits `--shard=i/n` by recorded duration.
//
// Jest's default sequencer splits test files across shards by a hash of their
// path, so slow suites can bunch up: on CI one shard ran 127s of tests while
// the average was 98s. This one sorts files slowest first and gives each to
// whichever shard has the least total time so far (longest-processing-time
// greedy), using durations recorded in jest-shard-timings.json.
//
// Only `shard()` changes. Ordering within a run is still Jest's default, and
// without `--shard` (every local run) this class behaves exactly like Jest's.
//
// Files missing from the timings file (new tests) count as the median
// duration. Refresh the timings with scripts/ci/update-jest-shard-timings.mjs.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import sequencerModule from "@jest/test-sequencer";

const DefaultSequencer = sequencerModule.default ?? sequencerModule;

const timings = JSON.parse(
  readFileSync(new URL("./jest-shard-timings.json", import.meta.url), "utf8"),
);

function median(values) {
  if (values.length === 0) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const fallbackSeconds = median(Object.values(timings));

export default class DurationShardSequencer extends DefaultSequencer {
  shard(tests, { shardIndex, shardCount }) {
    // Every shard computes the same assignment, so it must be deterministic:
    // ties on duration are broken by path, ties on load by shard number.
    const weighted = tests
      .map((test) => {
        const path = relative(test.context.config.rootDir, test.path).split("\\").join("/");
        return { test, path, seconds: timings[path] ?? fallbackSeconds };
      })
      .sort((a, b) => b.seconds - a.seconds || a.path.localeCompare(b.path));

    const loads = new Array(shardCount).fill(0);
    const mine = [];
    for (const item of weighted) {
      let target = 0;
      for (let i = 1; i < shardCount; i++) {
        if (loads[i] < loads[target]) target = i;
      }
      loads[target] += item.seconds;
      if (target === shardIndex - 1) mine.push(item.test);
    }
    return mine;
  }
}
