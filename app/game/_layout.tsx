// game/_layout.tsx
import { useColorScheme } from "@/hooks/useColorScheme";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";

export default function GameLayout() {
  const colorScheme = useColorScheme();

  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <Stack
        screenOptions={{
          headerShown: false,
          // Game-specific optimizations
          gestureEnabled: false, // Prevent accidental swipes during gameplay
          animation: "none", // No animation for better performance

          // Full screen configuration
          contentStyle: {
            backgroundColor: "transparent",
          },

          // iPhone 14 Pro Max optimizations
          ...(Platform.OS === "ios" && {
            // Handle Dynamic Island and notch
            headerStatusBarHeight: 0,
            // Ensure full screen for immersive gaming
            presentation: "fullScreenModal",
          }),
        }}
      >
        {/* Main game screen with gyroscope ball control */}
        <Stack.Screen
          name="index"
          options={{
            title: "Floppy Ball",
            headerShown: false,
            // Disable all gestures during active gameplay
            gestureEnabled: false,
            // Use fastest animation for performance
            animation: "none",
            // Full screen configuration
            contentStyle: {
              backgroundColor: "transparent",
            },
          }}
        />
      </Stack>

      {/* Game-specific status bar configuration - Hidden for full screen */}
      <StatusBar
        style="light"
        backgroundColor="transparent"
        translucent={true}
        // Hide status bar for full screen gaming experience
        hidden={true}
        // Ensure it doesn't interfere with game controls
        networkActivityIndicatorVisible={false}
      />
    </View>
  );
}
