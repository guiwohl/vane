import type { ElementTable } from "claude-code";

import type { Fills } from "../../shared/palette";
import type { Places } from "./call-words";

export type Ui = ElementTable;

export type ActivityLook = {
  fills: Fills;
  accent: string;
  gapAbove: number;
  places: Places;
  openKeys: ReadonlySet<string>;
  toggle: (key: string) => void;
};
