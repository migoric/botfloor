import { Text, View } from "nsh";

/**
 * 键帽：快捷键提示（⌘F、⏎、⌘⏎、⌘K）。
 * 不是文字装饰——派活、搜索、审批卡、空态、命令面板里指向的都是真实绑定过的键位。
 * tone="ink" 给墨色侧栏上的键帽用（不再是一张浅色小卡片）。
 */
export function Kbd(props: { label: string; tone?: "paper" | "ink"; class?: string }) {
  const tone = () =>
    props.tone === "ink"
      ? "border-sidebar-border bg-sidebar-foreground/10 text-sidebar-muted-foreground"
      : "border-border bg-card text-faint";
  return (
    <View
      class={`h-[19px] min-w-[19px] shrink-0 flex-row items-center justify-center rounded-[4px] border px-1.5 ${tone()} ${props.class ?? ""}`}
    >
      <Text class={`text-[10px] font-medium leading-none ${props.tone === "ink" ? "text-sidebar-muted-foreground" : "text-faint"}`}>
        {props.label}
      </Text>
    </View>
  );
}
