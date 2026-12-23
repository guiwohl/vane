import { palette } from "../hooks/shared/palette";

export type Node = { type: string; props?: Record<string, unknown>; children?: unknown };

function listOf(raw: unknown): unknown[] {
  if (raw === undefined || raw === null) return [];
  return Array.isArray(raw) ? raw.flat(Infinity) : [raw];
}

export function childrenOf(node: Node): Node[] {
  return listOf(node.children).filter(
    (child): child is Node => typeof child === "object" && child !== null,
  );
}

export function collect(node: Node, type: string): Node[] {
  const inner = childrenOf(node).flatMap((child) => collect(child, type));
  return node.type === type ? [node, ...inner] : inner;
}

export function textOf(node: Node): string {
  return listOf(node.children)
    .map((child) => (typeof child === "object" ? textOf(child as Node) : (child as string)))
    .join("");
}

export function findText(tree: Node, text: string): Node | undefined {
  return collect(tree, "Text").findLast((node) => textOf(node) === text);
}

export function panelRows(tree: Node): string[] {
  return collect(tree, "Text")
    .filter((row) => row.props?.backgroundColor === palette.panel)
    .map(textOf);
}

export function diagramPanels(tree: Node): Node[] {
  return collect(tree, "Box").filter(
    (box) => box.props?.alignSelf === "flex-start" && box.props.paddingX === 2,
  );
}

export function drawnRowsOf(panel: Node): Node[] {
  return childrenOf(childrenOf(panel)[1]!);
}

export function diagramRows(tree: Node): string[] {
  return diagramPanels(tree).flatMap(drawnRowsOf).map(textOf);
}
