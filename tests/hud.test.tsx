import { describe, expect, mock, test } from "claude-code/testing";
import type { On } from "claude-code";

const DECKS = [
  { command: "hud:wd", pane: "wavedeck", shows: "Computer" },
  { command: "hud:gd", pane: "glitchdeck", shows: "MAIN" },
  { command: "hud:rr", pane: "radar", shows: "FEED" },
];

type Panes = { shown: Set<string> };

describe("hud commands", () => {
  for (const { command, pane } of DECKS)
    test(`/${command} opens its own pane and closes it when run again`, async ($, on) => {
      const panes = panesOf(on);
      const run = { command, args: "", origin: { kind: "composer" }, presentation: "inline" };

      await $.command.run(run as never);
      expect([...panes.shown]).toEqual([pane]);

      await $.command.run(run as never);
      expect([...panes.shown]).toEqual([]);
    });

  for (const { pane, shows } of DECKS)
    test(`the ${pane} pane draws before anything has happened`, async ($, on) => {
      panesOf(on);
      const mounted = await $.ui.mount({
        plugin: "vane",
        surface: "terminal",
        component: "Pane",
        requestId: pane,
        props: {
          title: pane,
          isFocused: false,
          bodyColumns: 66,
          placement: "dock",
          scroll: { offset: 0, bodyRows: 50 },
          view: {},
        } as never,
        viewport: { columns: 180, rows: 50 },
      });

      const tree = JSON.stringify(await mounted.drawn());

      expect(tree.toLowerCase()).toContain(shows.toLowerCase());
      await mounted.unmount();
    });
});

function panesOf(on: On): Panes {
  const panes: Panes = { shown: new Set() };
  mock.clock(on);
  mock.env(on, { HOME: "/home/me" });
  on("ui.panes", () => ({
    value: [...panes.shown].map((id) => ({
      id,
      title: id,
      isShown: true,
      isFocused: false,
      isPlaced: true,
    })),
  }));
  on("ui.open", (_$, e) => {
    panes.shown.add(e.id);
    return { value: { isPlaced: true } };
  });
  on("ui.close", (_$, e) => {
    panes.shown.delete(e.id);
    return { value: undefined };
  });
  return panes;
}
