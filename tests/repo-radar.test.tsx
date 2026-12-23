import { describe, expect, mock, test } from "claude-code/testing";

import { buildTree, layout, tileFor } from "../hooks/hud/repo-radar/layout";

const LEAST_NAMED_COLUMNS = 8;
const FOLDERS = 40;
const PATHS = Array.from({ length: FOLDERS }, (_, folder) =>
  Array.from({ length: folder + 1 }, (_, i) => `area${folder % 9}/folder${folder}/f${i}.ts`),
).flat();
const LISTING_LINE = ".rw-r--r-- 64k lowh 23 Dec 14:02 cart.ts";

describe("repo radar", () => {
  test("every tile is wide enough for a name and none overlap", () => {
    for (const columns of [36, 58, 70]) {
      const tiles = layout(buildTree(PATHS), columns, 14);
      const seen = new Set<string>();
      for (const tile of tiles) {
        expect(tile.x1 - tile.x0).toBeGreaterThanOrEqual(LEAST_NAMED_COLUMNS);
        expect(tile.x1).toBeLessThanOrEqual(columns);
        for (let y = tile.y0; y < tile.y1; y++)
          for (let x = tile.x0; x < tile.x1; x++) {
            expect(seen.has(`${x},${y}`)).toBe(false);
            seen.add(`${x},${y}`);
          }
      }
      for (const path of PATHS) expect(tileFor(tiles, path)).toBeDefined();
    }
  });

  test("a failed read counts only when its path is in the repository", async ($, on) => {
    mock.clock(on);
    mock.env(on, { HOME: "/home/me" });
    on("session.cwd", () => ({ value: "/repo" }));
    on("config.list", () => ({ value: [] }));
    on("session.start", (_$, e) => ({ cwd: e.cwd }));
    on("process.run", (_$, e) => {
      const { argv } = e as unknown as { argv: string[] };
      const stdout = argv.includes("ls-files") ? PATHS.join("\n") : "/repo\n";
      return { value: { exitCode: 0, stdout, stderr: "" } as never };
    });
    on("tool.call", () => ({ result: "missing", isError: true }) as never);
    await $.session.start({ cwd: "/repo", surface: "terminal", isInteractive: true });

    await $.tool.call({ tool: "Read", file_path: LISTING_LINE });
    await $.tool.call({ tool: "Read", file_path: "/repo/area0/folder0/f0.ts" });

    const pane = await $.ui.mount({
      plugin: "vane",
      surface: "terminal",
      component: "Pane",
      requestId: "radar",
      props: { bodyColumns: 66 } as never,
      viewport: { columns: 180, rows: 50 },
    });
    const drawn = JSON.stringify(await pane.drawn());
    expect(drawn).toContain("area0/folder0");
    expect(drawn).not.toContain(".rw-r");
    await pane.unmount();
  });
});
