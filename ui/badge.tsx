import { Text, View } from "nsh";
import { STATE_META, type TaskState } from "../features/store";

/**
 * 状态标记：色点 + 词的胶囊，底是状态色的 10%。
 * 进行中的色点外有一圈 ping，颜色仍只是辅助，词才是意思。
 */

const TINT: Record<TaskState, string> = {
  queued: "bg-idle/10",
  running: "bg-running/10",
  needs_approval: "bg-approval/10",
  done: "bg-done/10",
  failed: "bg-failed/10",
};

export function StatusBadge(props: { state: TaskState; pulse?: boolean }) {
  const meta = () => STATE_META[props.state];
  return (
    <View class={`flex-row items-center gap-1.5 self-start rounded-full px-2 py-0.5 ${TINT[props.state]}`}>
      <View class="relative size-1.5 items-center justify-center">
        <If when={props.pulse}>
          <View class={`absolute size-1.5 animate-ping rounded-full opacity-60 ${meta().dot}`} />
        </If>
        <View class={`size-1.5 rounded-full ${meta().dot}`} />
      </View>
      <Text class={`text-[11px] font-medium ${meta().text}`}>{meta().label}</Text>
    </View>
  );
}
