import { Text, View } from "nsh";
import { Input } from "nsh/base";
import { BotAvatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { SHADOW } from "../ui/surface";
import { botMood, dispatch, draft, routePreview } from "./store";

/**
 * 派活台：整个应用唯一的入口，所以它是主角，不是标题栏里的一条小输入框。
 * 输入时实时告诉你这句话会派给谁、会不会动到外部世界需要你批准。
 */
export function Composer() {
  const route = () => routePreview();
  return (
    <View class="px-4 pt-4">
      <View
        class={`gap-1 rounded-xl border border-border bg-card/80 p-2 transition-colors focus-within:border-ring ${SHADOW.card}`}
      >
        <View class="flex-row items-center gap-2">
          <View class="ml-1 size-7 items-center justify-center rounded-lg bg-linear-to-br from-primary to-chart-2">
            <View class="size-2 rotate-45 rounded-[2px] bg-primary-foreground" />
          </View>
          <Input
            testID="dispatch"
            value={draft()}
            onChange={({ value }) => draft.set(value)}
            onSubmit={() => dispatch()}
            submitBehavior="submit"
            returnKeyType="send"
            placeholder="派个活，比如：帮我写封邮件"
            class="h-9 min-w-0 flex-1 bg-transparent px-1 text-sm text-foreground placeholder:text-muted-foreground"
          />
          <Text class="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">⏎</Text>
          <Button label="派活" onPress={dispatch} disabled={draft().trim().length === 0} />
        </View>

        <If when={route()}>
          {(bot) => (
            <View class="flex-row items-center gap-2 px-2 pb-1 pt-0.5">
              <BotAvatar hue={bot().hue} mood={botMood(bot().id)} size="sm" />
              <Text class="text-xs text-foreground">{`将交给 ${bot().name}`}</Text>
              <Text class="text-xs text-muted-foreground">{bot().role}</Text>
              <View class="flex-1" />
              <If when={bot().acts}>
                <Text class="text-[11px] text-approval">最后一步会动到外部世界，需要你批准</Text>
              </If>
            </View>
          )}
        </If>
      </View>
    </View>
  );
}
