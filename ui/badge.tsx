import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/**
 * 状态（v26）：一个 6px 色点 + 一句中性文字，托在清透玻璃胶囊里。
 * liquid-glass 的 GlassBadge 动词（flow）：文字穿过玻璃，颜色只负责一眼分辨，
 * 意思永远由文字说。玻璃底极淡（card/40），不抢文字。
 */
export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  return (
    <View class="glass backdrop-blur-xl shrink-0 flex-row items-center gap-1.5 rounded-full border border-foreground/10 bg-card/40 px-2 py-0.5">
      <View class={`size-1.5 rounded-full ${meta().dot} ${props.pulse ? "animate-pulse" : ""}`} />
      <Text class="text-small font-medium text-muted-foreground">{meta().label}</Text>
    </View>
  );
}
