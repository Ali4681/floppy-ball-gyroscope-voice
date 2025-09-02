// app/index.tsx (rename your App.tsx to this)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type FormData = {
  email: string;
  nickname: string;
};

export default function HomeScreen() {
  const { control, handleSubmit, setValue, watch } = useForm<FormData>();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  // Watch form values to enable/disable play buttons
  const watchedNickname = watch("nickname");
  const watchedEmail = watch("email");

  // Animation on component mount
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        easing: Easing.out(Easing.exp),
        useNativeDriver: true,
      }),
    ]).start();

    // Load saved data
    const loadData = async () => {
      try {
        const savedEmail = await AsyncStorage.getItem("email");
        const savedNickname = await AsyncStorage.getItem("nickname");
        if (savedEmail) setValue("email", savedEmail);
        if (savedNickname) setValue("nickname", savedNickname);
      } catch (error) {
        console.log("Error loading data", error);
      }
    };
    loadData();
  }, []);

  // Save data
  const onSubmit = async (data: FormData) => {
    try {
      await AsyncStorage.setItem("email", data.email);
      await AsyncStorage.setItem("nickname", data.nickname);

      Alert.alert("Saved!", "Your data has been stored locally 📱", [
        {
          text: "OK",
          onPress: () => {
            console.log("Data saved successfully");
          },
        },
      ]);
    } catch (error) {
      Alert.alert("Error", "Could not save data");
    }
  };

  // Navigate to gyroscope game
  const playGyroscope = async () => {
    if (watchedNickname) {
      try {
        // Save current data first
        await AsyncStorage.setItem("email", watchedEmail || "");
        await AsyncStorage.setItem("nickname", watchedNickname);

        // Navigate to game with gyroscope mode
        router.push({
          pathname: "/game",
          params: {
            nickname: watchedNickname,
            gameMode: "gyroscope",
          },
        });
      } catch (error) {
        Alert.alert("Error", "Could not save data");
      }
    } else {
      Alert.alert("Missing Info", "Please enter a character name first!");
    }
  };

  // Navigate to voice game
  const playVoiceGame = async () => {
    if (watchedNickname) {
      try {
        // Save current data first
        await AsyncStorage.setItem("email", watchedEmail || "");
        await AsyncStorage.setItem("nickname", watchedNickname);

        // Navigate to game with voice mode
        router.push({
          pathname: "/game",
          params: {
            nickname: watchedNickname,
            gameMode: "voice",
          },
        });
      } catch (error) {
        Alert.alert("Error", "Could not save data");
      }
    } else {
      Alert.alert("Missing Info", "Please enter a character name first!");
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoid}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <Animated.View
            style={[
              styles.animatedContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* Logo and Game Title */}
            <View style={styles.header}>
              {/* Floppy Ball Logo */}
              <View style={styles.logoContainer}>
                <View style={styles.ballLogo}>
                  <Text style={styles.ballEmoji}>⚽</Text>
                </View>
              </View>
              <Text style={styles.title}>Floppy Ball</Text>
              <Text style={styles.subtitle}>Choose Your Game Mode</Text>
            </View>

            {/* Form Container */}
            <View style={styles.formContainer}>
              {/* Email */}
              <Text style={styles.label}>Email Address</Text>
              <Controller
                control={control}
                name="email"
                defaultValue=""
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your email"
                    placeholderTextColor="#aaa"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />

              {/* Nickname */}
              <Text style={styles.label}>Player Name</Text>
              <Controller
                control={control}
                name="nickname"
                defaultValue=""
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.input}
                    placeholder="Choose your player name"
                    placeholderTextColor="#aaa"
                    autoCapitalize="none"
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />

              {/* Buttons Container */}
              <View style={styles.buttonsContainer}>
                {/* Save Button */}
                <TouchableOpacity
                  style={styles.button}
                  onPress={handleSubmit(onSubmit)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.buttonText}>💾 Save Player Data</Text>
                </TouchableOpacity>

                {/* Play Gyroscope Button */}
                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.gyroscopeButton,
                    !watchedNickname && styles.disabledButton,
                  ]}
                  onPress={playGyroscope}
                  activeOpacity={0.8}
                  disabled={!watchedNickname}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      styles.playButtonText,
                      !watchedNickname && styles.disabledButtonText,
                    ]}
                  >
                    📱 Play Gyroscope
                  </Text>
                </TouchableOpacity>

                {/* Play with Voice Button */}
                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.voiceButton,
                    !watchedNickname && styles.disabledButton,
                  ]}
                  onPress={playVoiceGame}
                  activeOpacity={0.8}
                  disabled={!watchedNickname}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      styles.playButtonText,
                      !watchedNickname && styles.disabledButtonText,
                    ]}
                  >
                    🎤 Play with Voice
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>
                Your progress will be saved locally
              </Text>
              <Text style={styles.gameInfo}>
                🏀 Floppy Ball - Two ways to play!
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#1a1a2e",
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
  },
  animatedContainer: {
    paddingHorizontal: 25,
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  logoContainer: {
    marginBottom: 15,
  },
  ballLogo: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#ff6b6b",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#fff",
    shadowColor: "#ff6b6b",
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 10,
  },
  ballEmoji: {
    fontSize: 50,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginBottom: 5,
    textShadowColor: "rgba(255, 107, 107, 0.7)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  subtitle: {
    fontSize: 18,
    color: "#a0a0e0",
    textAlign: "center",
  },
  formContainer: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: 20,
    padding: 25,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#e6e6ff",
    marginBottom: 8,
    marginLeft: 5,
  },
  input: {
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderWidth: 1,
    borderColor: "#4e54c8",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    fontSize: 16,
    color: "#333",
    shadowColor: "#4e54c8",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.23,
    shadowRadius: 2.62,
    elevation: 4,
  },
  buttonsContainer: {
    gap: 15,
  },
  button: {
    backgroundColor: "#4e54c8",
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
    shadowColor: "#4e54c8",
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.37,
    shadowRadius: 7.49,
    elevation: 12,
  },
  gyroscopeButton: {
    backgroundColor: "#ff6b6b",
    shadowColor: "#ff6b6b",
  },
  voiceButton: {
    backgroundColor: "#4ecdc4",
    shadowColor: "#4ecdc4",
  },
  disabledButton: {
    backgroundColor: "#666",
    shadowColor: "#666",
  },
  buttonText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 18,
  },
  playButtonText: {
    fontSize: 16,
  },
  disabledButtonText: {
    color: "#ccc",
  },
  footer: {
    marginTop: 30,
    alignItems: "center",
  },
  footerText: {
    color: "#888",
    fontSize: 14,
    fontStyle: "italic",
  },
  gameInfo: {
    color: "#ff6b6b",
    fontSize: 12,
    fontStyle: "italic",
    marginTop: 5,
    textAlign: "center",
  },
});
