import { View } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { SPRING } from "./tokens";

/**
 * flip —— 开关旋钮跨越轨道时膨胀成清透玻璃（liquid-glass 的 Switch 动词）。
 *
 * NSH 用两层 + spring 位移表达：轨道是暗色胶囊，旋钮是玻璃球，
 * 开启时旋钮向右滑并轻微放大（1.1），关闭时弹回。
 * 只用于自动化视图的「启用/暂停」这类真开关，不做成所有按钮的通用形态。
 */

export function GlassSwitch(props: {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  class?: string;
}) {
  const on = () => props.value;
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel}
      onPress={() => props.onChange(!on())}
      disabled={props.disabled}
      class={`relative h-6 w-11 shrink-0 rounded-full border transition-[background-color,border-color] duration-200 ${
        on() ? "border-signal/40 bg-signal/25" : "border-foreground/10 bg-secondary"
      } ${props.class ?? ""}`}
      style={{ transitionTimingFunction: SPRING.flip }}
    >
      <View
        class={`absolute top-[2px] size-[18px] rounded-full glass backdrop-blur-xl border border-foreground/10 transition-all duration-200 ${
          on() ? "start-[22px] scale-110" : "start-[2px]"
        }`}
        style={{ transitionTimingFunction: SPRING.flip }}
      />
    </BaseButton>
  );
}
