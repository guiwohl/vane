import { engineNameOf } from "./servers";

const PLUGIN_PREFIX = "plugin_";
const PLUGIN_TOOL_PREFIX = /^plugin_([^_]+)_(.+)$/;

let installedPlugins: readonly string[] = [];

export function noteInstalledPlugins(names: readonly string[]): void {
  installedPlugins = [...names].sort((left, right) => right.length - left.length);
}

export function mcpCommandName(toolPrefixName: string): string {
  for (const plugin of installedPlugins) {
    const prefix = `${PLUGIN_PREFIX}${engineNameOf(plugin)}_`;
    if (toolPrefixName.startsWith(prefix) && toolPrefixName.length > prefix.length)
      return `plugin:${plugin}:${toolPrefixName.slice(prefix.length)}`;
  }
  return toolPrefixName.replace(PLUGIN_TOOL_PREFIX, "plugin:$1:$2");
}
