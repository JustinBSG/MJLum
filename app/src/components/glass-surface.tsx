import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  View,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { ChevronLeft, type LucideIcon } from "lucide-react-native";

import { palette } from "./table-ui";
import { ThemedText } from "./themed-text";

export function useGlassAvailability() {
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (live) setReduceTransparency(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      (enabled) => {
        setReduceTransparency(enabled);
      },
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  const canUseGlass =
    isLiquidGlassAvailable() && isGlassEffectAPIAvailable() && !reduceTransparency;

  return { canUseGlass, reduceTransparency };
}

export function GlassSurface({
  children,
  style,
  isInteractive = false,
  tintColor,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  isInteractive?: boolean;
  tintColor?: ColorValue;
}) {
  const { canUseGlass, reduceTransparency } = useGlassAvailability();

  if (canUseGlass) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="light"
        isInteractive={isInteractive}
        tintColor={tintColor}
        style={[{ borderCurve: "continuous" }, style]}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        tintColor !== undefined && { backgroundColor: tintColor },
        reduceTransparency && tintColor === undefined && styles.fallbackSolid,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function GlassPillButton({
  label,
  icon: Icon,
  onPress,
  accessibilityLabel,
  disabled = false,
  primary = false,
}: {
  label?: string;
  icon?: LucideIcon;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  primary?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const iconColor = primary ? "#FFFFFF" : palette.primary;

  return (
    <GlassSurface
      isInteractive={!disabled}
      tintColor={primary ? palette.primary : undefined}
      style={[styles.pillSurface, primary && styles.pillPrimary]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          styles.pillPressable,
          !label && styles.pillIconOnly,
          pressed && { opacity: 0.75 },
          disabled && { opacity: 0.4 },
          focused && styles.pillFocus,
        ]}
      >
        {Icon ? <Icon size={20} color={iconColor} aria-hidden /> : null}
        {label ? (
          <ThemedText
            numberOfLines={1}
            style={[styles.pillLabel, primary && { color: "#FFFFFF" }]}
          >
            {label}
          </ThemedText>
        ) : null}
      </Pressable>
    </GlassSurface>
  );
}

export function GlassBackButton({
  label = "返回",
  onPress,
}: {
  label?: string;
  onPress: () => void;
}) {
  return (
    <GlassPillButton
      label={label}
      icon={ChevronLeft}
      accessibilityLabel={label}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 1,
    borderColor: palette.line,
    borderCurve: "continuous",
    boxShadow: "0 6px 20px rgba(23, 36, 59, 0.08)",
  },
  fallbackSolid: {
    backgroundColor: palette.surface,
  },
  pillSurface: {
    borderRadius: 999,
  },
  pillPrimary: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  pillPressable: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 999,
  },
  pillIconOnly: {
    paddingHorizontal: 10,
  },
  pillLabel: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    color: palette.ink,
  },
  pillFocus: {
    outlineWidth: 3,
    outlineColor: palette.primary,
    outlineOffset: 2,
  },
});
