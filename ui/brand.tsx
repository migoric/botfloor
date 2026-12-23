import { View } from "nsh";
import { BotAvatar } from "./avatar";

/** 品牌标记：由小助（青碧小幽灵）出任门面，原生雪碧图逐帧动画。 */
export function BrandMark(props?: { tone?: "seal" | "adaptive"; size?: number }) {
  const px = () => props?.size ?? 40;
  return (
    <View class="shrink-0 items-center justify-center" style={{ width: px(), height: px() }}>
      <BotAvatar hue={1} mood="idle" name="小助" pixelSize={px()} />
    </View>
  );
}
