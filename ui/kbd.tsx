import { Text, View } from "nsh";

/**
 * 键帽：快捷键提示（⌘F、⏎、⌘⏎、⌘K）。
 * 不是文字装饰——侧栏派活、搜索、审批卡、空态里指向的都是真实绑定过的键位。
 */
export function Kbd(props: { label: string; class?: string }) {
  return (
    <View
      class={`h-[19px] min-w-[19px] shrink-0 flex-row items-center justify-center rounded-[4px] border border-border bg-card px-1.5 ${props.class ?? ""}`}
    >
      <Text class="text-[10px] font-medium leading-none text-faint">{props.label}</Text>
    </View>
  );
}
