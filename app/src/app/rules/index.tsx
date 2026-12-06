import { ChevronRight } from "lucide-react-native";
import { palette } from "@/components/table-ui";
import { router, Stack, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { APP_LOCALE } from "@/locale";
import { RULE_FAMILIES } from "@/rules/presets";

export default function RulesScreen() {
  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: "玩法設定" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {RULE_FAMILIES.map((family) => (
          <Pressable
            accessibilityLanguage={APP_LOCALE}
            accessibilityRole="button"
            key={family.id}
            onPress={() =>
              router.push(
                (family.id === "hong-kong"
                  ? "/rules/hong-kong"
                  : `/rules/family?id=${family.id}`) as Href,
              )
            }
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: palette.selected },
            ]}
          >
            <ThemedText style={{ flex: 1, fontWeight: "600" }}>
              {family.label}
            </ThemedText>
            <ChevronRight color={palette.muted} size={20} aria-hidden />
          </Pressable>
        ))}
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
