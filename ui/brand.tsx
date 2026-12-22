import { Image, View } from "nsh";
import mascot from "../assets/avatars/router-idle.gif";

/** 品牌标记（v33）：由小助玩偶出任门面，原生呼吸微动画。 */
export function BrandMark(props?: { tone?: "seal" | "adaptive"; size?: number }) {
  const px = () => props?.size ?? 40;
  return (
    <View class="shrink-0 items-center justify-center" style={{ width: px(), height: px() }}>
      <Image src={mascot} style={{ width: px(), height: px() }} />
    </View>
  );
}
