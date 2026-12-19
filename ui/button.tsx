import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";

/**
 * 应用自己的按钮：只有四种语义、两种尺寸，颜色与圆角都来自主题令牌。
 * 页面只挑 variant 和 size，不各自调样式。
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
  secondary: "border border-border bg-background text-foreground hover:bg-accent active:bg-accent/80",
  ghost: "text-muted-foreground hover:bg-accent hover:text-foreground active:bg-accent/80",
  danger: "border border-border bg-background text-destructive hover:bg-destructive/10 active:bg-destructive/15",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-7 rounded-md px-2 text-xs",
  md: "h-8 rounded-md px-3 text-sm",
};

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** 布局由调用方给：宽度、对齐、外边距 */
  class?: string;
}) {
  const variant = () => props.variant ?? "primary";
  const size = () => props.size ?? "md";
  return (
    <BaseButton
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      class={`flex-row items-center justify-center font-medium transition-colors disabled:opacity-40 ${VARIANT[variant()]} ${SIZE[size()]} ${props.class ?? ""}`}
    >
      <Text>{props.label}</Text>
    </BaseButton>
  );
}
