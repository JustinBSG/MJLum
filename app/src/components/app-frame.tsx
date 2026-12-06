import type { ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { GlassBackButton } from "./glass-surface";
import { palette } from "./table-ui";
import { ThemedText } from "./themed-text";
export function AppFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const titles: Record<string, string> = {
    "/rules": "玩法設定",
    "/rules/hong-kong": "香港玩法",
    "/rules/family": "玩法",
    "/session/seat": "玩家入座",
  };
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: palette.background, paddingTop: 12 }}
    >
      {titles[path] ? (
        <View
          style={{
            paddingHorizontal: 20,
            paddingBottom: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <GlassBackButton
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          />
          <ThemedText type="title">{titles[path]}</ThemedText>
        </View>
      ) : null}
      {children}
    </SafeAreaView>
  );
}
