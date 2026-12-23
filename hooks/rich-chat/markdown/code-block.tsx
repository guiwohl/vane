import type { ElementTable, RenderElement, UiPressArgument } from "claude-code";

import { palette } from "../../shared/palette";
import { button } from "../../shared/pane-kit";
import { drawDiagram } from "../diagrams/diagram";
import { diagramView } from "../diagrams/diagram-view";
import type { CodeBlock } from "./markdown";
import { panel } from "./panel";
import type { ReplyLook } from "./reply-look";

export type Copy = (text: string, press: UiPressArgument) => void;

type CodeSpec = { key: string; block: CodeBlock; look: ReplyLook; width: number; copy: Copy };

const MAX_CODE_SOURCE = 10_000;
const DIAGRAM_LANGUAGE = "mermaid";
const COPY_CODE = "Copy";
const COPY_DIAGRAM = "Copy source";
const BUTTON_BRACKETS = "[  ]";

export function codeView(ui: ElementTable, spec: CodeSpec): RenderElement {
  const { key, block, look, width, copy } = spec;
  const isDiagram = block.isClosed && block.lang.toLowerCase() === DIAGRAM_LANGUAGE;
  if (!isDiagram) return codePanel(ui, spec);
  const source = block.lines.join("\n");
  const diagram = drawDiagram(source, width);
  if (diagram.kind === "failed") return codePanel(ui, spec, diagram.reason);
  const copyButton = button(ui, {
    key: `copy-${key}`,
    label: COPY_DIAGRAM,
    onPress: (press) => copy(source, press),
  });
  const copyWidth = COPY_DIAGRAM.length + BUTTON_BRACKETS.length;
  return diagramView(ui, { key, diagram, width, look, copyButton, copyWidth });
}

function codePanel(
  ui: ElementTable,
  { key, block, look, width, copy }: CodeSpec,
  failure?: string,
): RenderElement {
  const { Box, Text } = ui;
  const source = block.lines.join("\n");
  const copyButton = button(ui, {
    key: `copy-${key}`,
    label: COPY_CODE,
    onPress: (press) => copy(source, press),
    backgroundColor: look.band,
  });
  const body = (
    <Box flexDirection="column">
      {codeLines(ui, block, source, look, key)}
      {failure === undefined ? null : (
        <Text color={look.muted}>{`diagram could not be drawn: ${failure}`}</Text>
      )}
    </Box>
  );
  return panel(ui, {
    key,
    width,
    look,
    title: titleView(ui, block, look),
    right: [copyButton],
    body,
    background: look.body,
  });
}

function titleView({ Text }: ElementTable, block: CodeBlock, look: ReplyLook): RenderElement {
  if (block.file === undefined)
    return (
      <Text color={look.onBand ?? look.muted} backgroundColor={look.band}>
        {block.lang || "code"}
      </Text>
    );
  return (
    <Text weight="bold" color={palette.userText} backgroundColor={look.band}>
      {block.file}
    </Text>
  );
}

function codeLines(
  { Code, Text }: ElementTable,
  block: CodeBlock,
  source: string,
  look: ReplyLook,
  key: string,
): RenderElement | RenderElement[] {
  if (source.length <= MAX_CODE_SOURCE)
    return <Code source={source} language={block.lang || undefined} wrap="wrap" />;
  return block.lines.map((line, i) => (
    <Text key={`${key}.${i}`} color={look.text}>
      {line === "" ? " " : line}
    </Text>
  ));
}
