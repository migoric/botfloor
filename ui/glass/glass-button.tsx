import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "../icon";
import { GLASS_SIZE, SPRING } from "./tokens";

/**
 * press —— 按下去膨胀的玻璃按钮（liquid-glass 的 GlassButton 动词）。
 *
 * 与 Web 版的区别：NSH 在 macOS 26+ 用 NSGlassEffectView 真折射，Web 版用 shader 模拟。
 * 这里复刻的是它的交互语法——press 时玻璃体向外膨胀（scale 1.06）再弹回，
 * 用 spring(620,36) 而非 CSS ease；焦点环仍是信号橙，保留原生语义。
 *
 * primary 保持墨底作为视觉锚点（Liquid Glass HIG 里 prominent 按钮也是实色），
 * secondary / ghost 才露出玻璃材质——玻璃只给需要的控件，不等于把所有东西都变透明。
 */

export type GlassVariant = "primary" | "secondary" | "ghost" | "danger";
export type GlassSize = "xs" | "sm" | "md" | "lg";

const SURFACE: Record<GlassVariant, string> = {
  primary:
    "bg-primary text-primary-foreground border border-transparent hover:bg-primary/90",
  secondary:
    "glass backdrop-blur-xl border border-foreground/10 bg-card/40 text-foreground hover:bg-card/70",
  ghost:
    "text-muted-foreground hover:glass hover:backdrop-blur-xl hover:bg-card/40 hover:text-foreground",
  danger: "text-destructive hover:bg-destructive/10",
};

const PRESS =
  "transition-[background-color,border-color,color,transform] duration-200 active:scale-[1.06] motion-reduce:active:scale-100";

export function GlassButton(props: {
  label: string;
  onPress: () => void;
  variant?: GlassVariant;
  size?: GlassSize;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  /** 布局由调用方给：宽度、对齐、外边距 */
  class?: string;
}) {
  const variant = () => props.variant ?? "primary";
  const size = () => props.size ?? "md";
  return (
    <BaseButton
      testID={props.testID}
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      class={`flex-row items-center justify-center font-medium tracking-[-0.01em] focus-visible:border-ring disabled:opacity-40 ${PRESS} ${SURFACE[variant()]} ${GLASS_SIZE[size()]} ${props.class ?? ""}`}
      style={{ transitionTimingFunction: SPRING.press }}
    >
      <Text>{props.label}</Text>
    </BaseButton>
  );
}

/**
 * 图标按钮：glass 只在 hover / active 时浮出，静止时是安静的图标。
 * 避免满屏玻璃叠加——liquid-glass 的 layout 规则同样是「玻璃给控件，面板用普通元素」。
 */
export function GlassIconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
  size?: "sm" | "md";
  iconClass?: string;
  class?: string;
}) {
  const box = () => (props.size === "sm" ? "size-6" : "size-7");
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      class={`group shrink-0 flex-row items-center justify-center rounded-md transition-[transform,background-color] duration-200 hover:glass hover:backdrop-blur-xl hover:bg-card/50 active:scale-[1.08] active:bg-card/70 motion-reduce:active:scale-100 ${box()} ${props.class ?? ""}`}
      style={{ transitionTimingFunction: SPRING.press }}
    >
      <Icon
        name={props.icon}
        class={`size-4 transition-transform duration-200 group-hover:scale-110 ${props.iconClass ?? "tint-muted-foreground"}`}
      />
    </BaseButton>
  );
}
