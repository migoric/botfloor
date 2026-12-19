import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/**
 * 状态标记：一个色点加一个词。颜色只是辅助，词才是意思。
 */
export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  return (
    <View class="flex-row items-center gap-1.5">
      <View class={`size-1.5 rounded-full ${meta().dot} ${props.pulse ? "animate-pulse" : ""}`} />
      <Text class={`text-xs ${meta().text}`}>{meta().label}</Text>
    </View>
  );
}
