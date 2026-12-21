import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "./icon";
import { SETTLE } from "./atmosphere";

/**
 * 按钮：四种语义、四种尺寸，按「墨块」走。
 * 主按钮是墨色、骨白字、顶光内阴影 + 落影，悬停时上浮 1pt、阴影加深，按下压回原位并缩到 0.97；
 * 次按钮是白底细边；幽灵按钮只在悬停时浮一层灰。焦点环用信号橙。
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground shadow-sm hover:-translate-y-px hover:bg-primary/90 hover:shadow-md active:translate-y-0 active:bg-primary/80 active:shadow-sm disabled:opacity-40 disabled:shadow-none",
  secondary:
    "border border-border bg-card text-foreground shadow-sm hover:-translate-y-px hover:border-foreground/15 hover:bg-accent hover:shadow-md active:translate-y-0 active:bg-selected active:shadow-sm",
  ghost: "text-muted-foreground hover:bg-foreground/5 hover:text-foreground active:bg-selected",
  danger: "text-destructive hover:bg-destructive/10 active:bg-destructive/15",
};

const SIZE: Record<ButtonSize, string> = {
  xs: "h-6 rounded-[6px] px-2 text-[11.5px]",
  sm: "h-7 rounded-[7px] px-2.5 text-[12px]",
  md: "h-8 rounded-[8px] px-3.5 text-[12.5px]",
  lg: "h-9 rounded-[9px] px-4 text-[13px]",
};

const MOTION =
  "transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 ease-out active:scale-[0.97] motion-reduce:active:scale-100 motion-reduce:hover:translate-y-0";

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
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
      class={`flex-row items-center justify-center font-medium tracking-[-0.01em] focus-visible:border-ring disabled:opacity-40 ${MOTION} ${VARIANT[variant()]} ${SIZE[size()]} ${props.class ?? ""}`}
      style={{ transitionTimingFunction: `cubic-bezier(${SETTLE.join(", ")})` }}
    >
      <Text>{props.label}</Text>
    </BaseButton>
  );
}

/**
 * 图标按钮：工具栏、分区头的安静动作。
 * 桌面上紧凑（24 / 28），永远带 accessibilityLabel；按下缩到 0.94，悬停时图标从灰转墨。
 */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
  size?: "sm" | "md";
  iconClass?: string;
  /** 布局由调用方给 */
  class?: string;
}) {
  const box = () => (props.size === "sm" ? "size-6" : "size-7");
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      class={`group shrink-0 flex-row items-center justify-center rounded-[7px] transition-[transform,background-color] duration-150 ease-out hover:bg-foreground/5 active:scale-[0.94] active:bg-selected motion-reduce:active:scale-100 ${box()} ${props.class ?? ""}`}
      style={{ transitionTimingFunction: `cubic-bezier(${SETTLE.join(", ")})` }}
    >
      <Icon name={props.icon} class={`size-4 transition-transform duration-200 ease-out group-hover:scale-110 ${props.iconClass ?? "tint-muted-foreground"}`} />
    </BaseButton>
  );
}
