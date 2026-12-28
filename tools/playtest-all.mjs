#!/usr/bin/env node
// Plays one match of every game in a browser. Start `pnpm dev` first.
// Usage: pnpm playtest:all [--only a,b] [--share 2/8] [any option of `pnpm playtest` except --game and --out]
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";

/** A match is a TV and several phones, drawn without a graphics card. With too many at once the pages stop answering. */
const AT_ONCE = Math.min(3, Math.max(1, Math.floor(availableParallelism() / 4)));
const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const take = (name) => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
};
const only = take("--only")?.split(",");
/** `2/8` plays the second of eight shares, so that several machines can split the games. */
const [share, shares] = (take("--share") ?? "1/1").split("/").map(Number);
const games = readdirSync(resolve(root, "games"))
  .filter((id) => !id.startsWith("_") && (!only || only.includes(id)))
  .filter((_, i) => i % shares === share - 1);
const queue = [...games];
const failed = [];

const play = (game) =>
  new Promise((done) => {
    const script = resolve(root, "tools/playtest.mjs");
    const run = spawn(process.execPath, [script, "--game", game, ...args], { cwd: root });
    let output = "";
    for (const stream of [run.stdout, run.stderr]) stream.on("data", (text) => (output += text));
    run.on("close", (code) => {
      if (code !== 0) failed.push(game);
      console.log(`${code === 0 ? "PASS" : "FAIL"}  ${game}`);
      if (code !== 0) console.log(output.replace(/^/gm, "      "));
      done();
    });
  });

await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let game = queue.shift(); game; game = queue.shift()) await play(game);
  }),
);
console.log(failed.length > 0 ? `\nFailed: ${failed.join(", ")}` : `\nAll ${games.length} games passed.`);
process.exit(failed.length > 0 || games.length === 0 ? 1 : 0);
