import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconName } from "./icon";

/**
 * 按钮：四种语义、四种尺寸。平、无阴影、无弹跳——按下只是颜色立刻压深一层。
 * 主按钮是主题的 primary（松绿），只在真正的主决定上出现。
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
  secondary: "border border-border bg-card text-foreground hover:bg-accent active:bg-selected",
  ghost: "text-muted-foreground hover:bg-foreground/5 hover:text-foreground active:bg-selected",
  danger: "text-destructive hover:bg-destructive/10 active:bg-destructive/15",
};

const SIZE: Record<ButtonSize, string> = {
  xs: "h-6 rounded-[7px] px-2 text-[11.5px]",
  sm: "h-7 rounded-[8px] px-2.5 text-[12px]",
  md: "h-8 rounded-[8px] px-3.5 text-[12.5px]",
  lg: "h-9 rounded-[9px] px-4 text-[13px]",
};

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
      class={`flex-row items-center justify-center font-medium transition-colors duration-100 disabled:opacity-40 ${VARIANT[variant()]} ${SIZE[size()]} ${props.class ?? ""}`}
    >
      <Text>{props.label}</Text>
    </BaseButton>
  );
}

/**
 * 图标按钮：工具栏、分区头的安静动作。
 * 桌面上紧凑（24 / 28），永远带 accessibilityLabel，图标颜色从主题取。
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
      class={`shrink-0 flex-row items-center justify-center rounded-[8px] transition-colors duration-100 hover:bg-foreground/5 active:bg-selected ${box()} ${props.class ?? ""}`}
    >
      <Icon name={props.icon} class={`size-4 ${props.iconClass ?? "tint-muted-foreground"}`} />
    </BaseButton>
  );
}
