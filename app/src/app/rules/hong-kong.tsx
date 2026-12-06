import { ChevronRight } from "lucide-react-native";
import { palette } from "@/components/table-ui";
import { router, Stack, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { APP_LOCALE } from "@/locale";
import { HONG_KONG_PRESETS, presetCaption } from "@/rules/presets";
import { useRuleRepository } from "@/rules/repository";
import type { RuleSetup } from "@/rules/types";

export default function HongKongRulesScreen() {
  const repo = useRuleRepository();
  const [saved, setSaved] = useState<RuleSetup[]>([]);
  const [active, setActive] = useState<RuleSetup | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      Promise.all([repo.listSaved(), repo.getActive()]).then(
        ([nextSaved, nextActive]) => {
          if (!live) return;
          setSaved(nextSaved);
          setActive(nextActive);
        },
      );
      return () => {
        live = false;
      };
    }, [repo]),
  );

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: "香港" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <ThemedText accessibilityLanguage={APP_LOCALE} type="small">
          {active ? `現時玩法 ${active.name}` : "未選擇"}
        </ThemedText>

        <ThemedText type="subtitle">預設玩法</ThemedText>
        {HONG_KONG_PRESETS.map((preset) => (
          <Pressable
            accessibilityRole="button"
            key={preset.id}
            onPress={() =>
              router.push(`/rules/edit?kind=preset&id=${preset.id}` as Href)
            }
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: palette.selected },
            ]}
          >
            <View style={{ flex: 1, gap: Spacing.one }}>
              <ThemedText style={{ fontWeight: "600" }}>{preset.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {presetCaption(preset)} · 全銃
              </ThemedText>
            </View>
            <ChevronRight color={palette.muted} size={20} aria-hidden />
          </Pressable>
        ))}

        <ThemedText type="subtitle">自訂玩法</ThemedText>
        {saved.length === 0 ? <ThemedText>未有自訂玩法</ThemedText> : null}
        {saved.map((setup) => (
          <Pressable
            accessibilityRole="button"
            key={setup.id}
            onPress={() =>
              router.push(`/rules/edit?kind=saved&id=${setup.id}` as Href)
            }
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: palette.selected },
            ]}
          >
            <ThemedText style={{ flex: 1, fontWeight: "600" }}>
              {setup.name}
            </ThemedText>
            <ChevronRight color={palette.muted} size={20} aria-hidden />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/rules/edit?kind=custom" as Href)}
          style={({ pressed }) => [
            styles.row,
            pressed && { backgroundColor: palette.selected },
          ]}
        >
          <ThemedText style={{ flex: 1, fontWeight: "600" }}>增加玩法</ThemedText>
          <ChevronRight color={palette.muted} size={20} aria-hidden />
        </Pressable>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 24,
    gap: 16,
  },
  row: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: palette.surface,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
});
