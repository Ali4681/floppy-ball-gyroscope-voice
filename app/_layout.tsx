// app/_layout.tsx (replace your current one)
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { Platform, Text, View } from "react-native";
import "react-native-reanimated";

import { useColorScheme } from "@/hooks/useColorScheme";

// Dragon Quest RPG theme optimized for iPhone 14 Pro Max
const DragonQuestDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: "#4e54c8", // Dragon Quest purple/blue
    background: "#1a1a2e", // Deep space blue
    card: "rgba(78, 84, 200, 0.1)", // Subtle purple tint
    text: "#ffffff",
    border: "rgba(78, 84, 200, 0.3)", // Purple border
    notification: "#ff6b6b", // Coral red for alerts
  },
};

const DragonQuestLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: "#4e54c8", // Dragon Quest purple/blue
    background: "#ffffff", // Changed to white background
    card: "#ffffff",
    text: "#1a1a2e", // Dark text matching dark theme bg
    border: "rgba(78, 84, 200, 0.2)",
    notification: "#ff6b6b",
  },
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });

  // Dragon Quest styled loading screen for Pro Max
  if (!loaded) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colorScheme === "dark" ? "#1a1a2e" : "#ffffff", // Updated to white
        }}
      >
        <View
          style={{
            alignItems: "center",
            padding: 30,
            borderRadius: 20,
            backgroundColor:
              colorScheme === "dark"
                ? "rgba(78, 84, 200, 0.1)"
                : "rgba(78, 84, 200, 0.03)",
            borderWidth: 1,
            borderColor:
              colorScheme === "dark"
                ? "rgba(78, 84, 200, 0.3)"
                : "rgba(78, 84, 200, 0.2)",
          }}
        >
          <Text
            style={{
              color: "#4e54c8",
              fontSize: 24,
              fontWeight: "bold",
              marginBottom: 10,
              textShadowColor: "rgba(78, 84, 200, 0.5)",
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 10,
            }}
          >
            Dragon Quest RPG
          </Text>
          <Text
            style={{
              color: colorScheme === "dark" ? "#a0a0e0" : "#6b6b9e",
              fontSize: 16,
            }}
          >
            Loading your adventure...
          </Text>
        </View>
      </View>
    );
  }

  // Handle font loading error
  if (error) {
    console.warn("Font loading error:", error);
  }

  // Choose Dragon Quest theme based on color scheme
  const theme =
    colorScheme === "dark" ? DragonQuestDarkTheme : DragonQuestLightTheme;

  return (
    <ThemeProvider value={theme}>
      <Stack
        screenOptions={{
          headerShown: false,
          // Optimize for iPhone 14 Pro Max screen and game experience
          gestureEnabled: true,
          animation: "slide_from_right",
          // Handle the Dynamic Island and safe areas
          ...(Platform.OS === "ios" && {
            headerStatusBarHeight: 47, // Account for Dynamic Island
          }),
          // Default styling for all screens
          contentStyle: {
            backgroundColor: theme.colors.background,
          },
        }}
      >
        {/* Home/Character creation screen */}
        <Stack.Screen
          name="index"
          options={{
            headerShown: false,
            gestureEnabled: true,
          }}
        />

        {/* Game folder - this will use the game/_layout.tsx */}
        <Stack.Screen
          name="game"
          options={{
            headerShown: false,
            gestureEnabled: false,
            animation: "fade",
            presentation: "fullScreenModal",
          }}
        />

        {/* Not found screen */}
        <Stack.Screen
          name="+not-found"
          options={{
            title: "Quest Not Found",
            presentation: "modal",
            headerShown: true,
            headerStyle: {
              backgroundColor: theme.colors.card,
            },
            headerTitleStyle: {
              color: theme.colors.text,
              fontWeight: "bold",
            },
            headerTintColor: theme.colors.primary,
          }}
        />
      </Stack>

      {/* Status bar optimized for iPhone 14 Pro Max with Dynamic Island */}
      <StatusBar
        style={colorScheme === "dark" ? "light" : "dark"}
        backgroundColor="transparent"
        translucent={true}
        // Keep status bar visible for better UX on Pro Max
        hidden={false}
      />
    </ThemeProvider>
  );
}
