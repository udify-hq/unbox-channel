// No channel is read. Help text only.
// UX review 2026-12-21: the top-level help fits on one screen; each command's details sit behind `<command> --help`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const run = (args: string[]) => spawnSync(process.execPath, ["src/cli.ts", ...args], { encoding: "utf8" });

test("--help fits on one screen and points to each command's own help", () => {
  const help = run(["--help"]);
  assert.equal(help.status, 0, help.stderr);
  const lines = help.stdout.trimEnd().split("\n");
  assert.ok(lines.length <= 45, `--help printed ${lines.length} lines`);
  assert.ok(lines.every((line) => line.length <= 120), "a --help line is wider than 120 characters");
  assert.match(help.stdout, /unbox-channel @handle/);
  assert.match(help.stdout, /unbox-channel <command> --help/);
  assert.doesNotMatch(help.stdout, /--drop removes that position/);
});

test("each command's --help prints its details", () => {
  const cases: [string, RegExp][] = [
    ["breakdown", /--drop removes that position in the printed list/],
    ["channel", /--thumbnail-labels <file\.json>/],
    ["video", /--beats gives the beat names the caller already decided/],
    ["diff", /--against repeats, once per breakdown JSON file/],
    ["share", /1200×630 card/],
    ["explain", /prints how each number is computed/],
    ["mcp", /check_differentiation returns the same JSON as diff --json/],
    ["setup", /does not contact YouTube/],
  ];
  for (const [command, detail] of cases) {
    const help = run([command, "--help"]);
    assert.equal(help.status, 0, `${command}: ${help.stderr}`);
    assert.match(help.stdout, detail, command);
    assert.match(help.stdout, new RegExp(`unbox-channel ${command}`), command);
    for (const [other, otherDetail] of cases) if (other !== command) assert.doesNotMatch(help.stdout, otherDetail, `${command} --help shows ${other}`);
  }
});
