import { Text, View } from "nsh";

/**
 * 键帽：快捷键提示（⌘F、⏎、⌘⏎、⌘K）。
 * 浅色面上是白底细边 + 一道 1px 底沿；tone="ink" 给骨白侧栏用（半透明白键，压在灰面上有实体感）。
 */
export function Kbd(props: { label: string; tone?: "paper" | "ink" | "solid"; class?: string }) {
  const tone = () =>
    props.tone === "solid"
      ? "border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground"
      : props.tone === "ink"
        ? "border-sidebar-border bg-card/75 text-sidebar-muted-foreground"
        : "border-border bg-card text-faint";
  const ink = () => (props.tone === "ink" ? "text-sidebar-muted-foreground" : props.tone === "solid" ? "text-primary-foreground" : "text-faint");
  return (
    <View
      class={`h-[19px] min-w-[19px] shrink-0 flex-row items-center justify-center rounded-[6px] border px-1.5 ${tone()} ${props.class ?? ""}`}
      style={{ boxShadow: props.tone === "solid" ? "none" : props.tone === "ink" ? "0 1px 0 rgba(0,0,0,0.05)" : "0 1px 0 rgba(16,16,18,0.06)" }}
    >
      <Text class={`text-[10.5px] font-medium leading-none ${ink()}`}>
        {props.label}
      </Text>
    </View>
  );
}
