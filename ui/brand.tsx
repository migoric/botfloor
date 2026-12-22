import { Image, View } from "nsh";
import spark from "../assets/icons/breeze-spark.svg";

/** 品牌标记（v32）：青碧渐变圆角方块 + 白色星芒，清透有辨识度。 */
export function BrandMark(props?: { tone?: "seal" | "adaptive"; size?: number }) {
  const px = () => props?.size ?? 34;
  return (
    <View
      class="shrink-0 items-center justify-center rounded-[11px]"
      style={{
        width: px(),
        height: px(),
        backgroundImage: "linear-gradient(135deg, #18bfa2 0%, #0b8c75 100%)",
        boxShadow: "0 6px 14px -4px rgba(11, 127, 107, 0.32), inset 0 1px 0 rgba(255,255,255,0.28)",
      }}
    >
      <Image src={spark} style={{ width: px() * 0.58, height: px() * 0.58, tintColor: "#ffffff" }} />
    </View>
  );
}
