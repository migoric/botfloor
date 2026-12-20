import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/**
 * 状态：一个 6px 色点 + 一句中性文字。
 * 颜色只负责一眼分辨，意思永远由文字说；不铺色底、不做胶囊。
 */
export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  return (
    <View class="shrink-0 flex-row items-center gap-1.5">
      <View class={`size-1.5 rounded-full ${meta().dot} ${props.pulse ? "animate-pulse" : ""}`} />
      <Text class="text-[11.5px] font-medium text-muted-foreground">{meta().label}</Text>
    </View>
  );
}
