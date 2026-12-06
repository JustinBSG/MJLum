import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Switch,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Check, ChevronRight, type LucideIcon } from "lucide-react-native";

import { GlassSurface } from "./glass-surface";
import { ThemedText } from "./themed-text";

export const palette = {
  ink: "#17243B",
  muted: "#475569",
  primary: "#1E3A8A",
  background: "#F8FAFC",
  surface: "#FFFFFF",
  line: "#CBD5E1",
  selected: "#E8EEF9",
  positive: "#166534",
  negative: "#B42318",
};

const OUTER_STYLE_KEYS = new Set<string>([
  "flex",
  "flexGrow",
  "flexShrink",
  "flexBasis",
  "width",
  "minWidth",
  "maxWidth",
  "alignSelf",
  "margin",
  "marginTop",
  "marginBottom",
  "marginLeft",
  "marginRight",
  "marginHorizontal",
  "marginVertical",
]);

function splitActionStyle(style: StyleProp<ViewStyle>): {
  outerStyle: ViewStyle;
  innerStyle: ViewStyle;
} {
  const flat = StyleSheet.flatten(style);
  if (!flat) return { outerStyle: {}, innerStyle: {} };
  const outerStyle: Record<string, unknown> = {};
  const innerStyle: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (value === undefined) continue;
    if (OUTER_STYLE_KEYS.has(key)) {
      outerStyle[key] = value;
    } else {
      innerStyle[key] = value;
    }
  }
  return {
    outerStyle: outerStyle as ViewStyle,
    innerStyle: innerStyle as ViewStyle,
  };
}

export function Action({
  label,
  onPress,
  selected = false,
  disabled = false,
  primary = false,
  icon: Icon,
  style,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  primary?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}) {
  const [focus, setFocus] = useState(false);
  const toggle = / (開|關|啟用|關閉)$/.test(label);
  const title = label
    .replace(/ (開|關|啟用|關閉)$/, "")
    .replaceAll("Jackpot", "彩池");
  if (toggle)
    return (
      <View style={s.toggle}>
        <ThemedText style={{ flex: 1 }}>{title}</ThemedText>
        <Switch
          accessibilityLabel={title}
          disabled={disabled}
          value={selected}
          onValueChange={onPress}
          thumbColor={palette.surface}
          hitSlop={8}
          trackColor={{ false: "#94A3B8", true: palette.primary }}
        />
      </View>
    );
  const { outerStyle, innerStyle } = splitActionStyle(style);
  const iconColor = primary ? "#FFFFFF" : palette.primary;
  return (
    <GlassSurface
      isInteractive={!disabled}
      tintColor={primary ? palette.primary : selected ? palette.selected : undefined}
      style={[
        s.glassBase,
        selected && s.selectedSurface,
        primary && s.primarySurface,
        disabled && { opacity: 0.4 },
        outerStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        onPress={onPress}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={({ pressed }) => [
          s.action,
          primary && s.primaryInner,
          pressed && { opacity: 0.72 },
          focus && s.focus,
          innerStyle,
        ]}
      >
        {Icon ? <Icon size={20} color={iconColor} aria-hidden /> : null}
        <ThemedText
          numberOfLines={1}
          style={[
            { flexShrink: 1, fontWeight: "600", color: palette.ink },
            selected && { color: palette.primary, fontWeight: "700" },
            primary && { color: "#FFFFFF", fontWeight: "700" },
          ]}
        >
          {title}
        </ThemedText>
        {selected ? (
          <Check size={18} color={primary ? "#FFFFFF" : palette.primary} aria-hidden />
        ) : null}
      </Pressable>
    </GlassSurface>
  );
}

export function MenuRow({
  title,
  description,
  onPress,
  icon: Icon,
}: {
  title: string;
  description?: string;
  onPress: () => void;
  icon: LucideIcon;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        s.menu,
        pressed && { backgroundColor: palette.selected, borderColor: palette.primary },
      ]}
    >
      <View style={s.menuIconBadge}>
        <Icon color={palette.primary} size={22} aria-hidden />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <ThemedText style={{ fontWeight: "600" }}>{title}</ThemedText>
        {description ? (
          <ThemedText themeColor="textSecondary" type="small">
            {description}
          </ThemedText>
        ) : null}
      </View>
      <ChevronRight color={palette.muted} size={20} aria-hidden />
    </Pressable>
  );
}

const s = StyleSheet.create({
  glassBase: {
    borderRadius: 999,
  },
  selectedSurface: {
    borderColor: palette.primary,
  },
  primarySurface: {
    borderColor: palette.primary,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryInner: {
    minHeight: 56,
  },
  focus: { outlineWidth: 3, outlineColor: palette.primary, outlineOffset: 3 },
  toggle: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: palette.line,
    width: "100%",
  },
  menu: {
    minHeight: 68,
    padding: 14,
    backgroundColor: palette.surface,
    borderRadius: 22,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: palette.line,
    boxShadow: "0 2px 10px rgba(23, 36, 59, 0.05)",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  menuIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: palette.selected,
    alignItems: "center",
    justifyContent: "center",
  },
});
