import { Text, View } from "nsh";

/**
 * 键帽：快捷键提示（⌘F、⏎、⌘⏎、⌘K）。
 * 浅色面上是白底细边；tone="ink" 给侧栏用（侧栏现在是浅灰面，keycap 取侧栏自己的边界色）。
 */
export function Kbd(props: { label: string; tone?: "paper" | "ink"; class?: string }) {
  const tone = () =>
    props.tone === "ink"
      ? "border-sidebar-border bg-sidebar-active text-sidebar-muted-foreground"
      : "border-border bg-card text-faint";
  return (
    <View
      class={`h-[19px] min-w-[19px] shrink-0 flex-row items-center justify-center rounded-[5px] border px-1.5 ${tone()} ${props.class ?? ""}`}
    >
      <Text class={`text-[10px] font-medium leading-none ${props.tone === "ink" ? "text-sidebar-muted-foreground" : "text-faint"}`}>
        {props.label}
      </Text>
    </View>
  );
}
