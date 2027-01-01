import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

function cli(...args: string[]) {
  return execFileSync(process.execPath, ["--import", "tsx", "src/cli.ts", ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      DB_PATH: ":memory:",
    },
  });
}

it("rejects an unknown command with the real command list", () => {
  let out = "";
  let code = 0;
  try {
    out = cli("bogus-command");
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; status?: number };
    out = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    code = err.status ?? 1;
  }
  expect(code).toBe(1);
  expect(out).toContain("serve");
  expect(out).toContain("mcp");
  expect(out).toContain("purge");
}, 15000);

it("purge runs cleanly against an empty database", () => {
  const out = cli("purge");
  expect(out).toContain("Purged");
}, 15000);