import { View } from "nsh";

/** 品牌标记：四个小方块，右下角那块淡一档——一个入口，剩下的交给它。 */
export function BrandMark() {
  return (
    <View class="gap-[2px]">
      <View class="flex-row gap-[2px]">
        <View class="size-[4px] rounded-[1px] bg-foreground" />
        <View class="size-[4px] rounded-[1px] bg-foreground" />
      </View>
      <View class="flex-row gap-[2px]">
        <View class="size-[4px] rounded-[1px] bg-foreground" />
        <View class="size-[4px] rounded-[1px] bg-foreground/30" />
      </View>
    </View>
  );
}
