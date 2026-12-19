import { Text } from "nsh";
import { Button as BaseButton } from "nsh/base";

/**
 * 应用自己的按钮：四种语义、两种尺寸，颜色与圆角都来自主题令牌。
 * 反馈分两层：hover 一层洗色（120ms），press 整体缩到 0.97 并加深洗色。
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
  secondary: "border border-border bg-background text-foreground hover:bg-accent active:bg-accent/80",
  ghost: "text-muted-foreground hover:bg-accent hover:text-foreground active:bg-accent/80",
  danger: "border border-destructive/25 bg-destructive/5 text-destructive hover:bg-destructive/10 active:bg-destructive/15",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-7 rounded-md px-2.5 text-xs",
  md: "h-8 rounded-lg px-3.5 text-sm",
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
      class={`flex-row items-center justify-center font-medium transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 disabled:opacity-40 ${VARIANT[variant()]} ${SIZE[size()]} ${props.class ?? ""}`}
    >
      <Text>{props.label}</Text>
    </BaseButton>
  );
}
