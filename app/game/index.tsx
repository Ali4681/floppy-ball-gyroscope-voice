import { Audio } from "expo-av";
import { router, useLocalSearchParams } from "expo-router";
import { Gyroscope } from "expo-sensors";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
const BALL_SIZE = 28;
const COLUMN_WIDTH = 75;
const COLUMN_GAP = 200;
const SAFE_AREA_TOP = 60;
const SAFE_AREA_BOTTOM = 100;

// Game difficulty levels
const DIFFICULTY_LEVELS = {
  1: { speed: 2, gapSize: 130, spawnRate: 180 },
  2: { speed: 2.5, gapSize: 125, spawnRate: 170 },
  3: { speed: 3, gapSize: 120, spawnRate: 160 },
  4: { speed: 3.5, gapSize: 115, spawnRate: 150 },
  5: { speed: 4, gapSize: 110, spawnRate: 140 },
};

interface Column {
  id: number;
  x: number;
  gapStart: number;
  gapEnd: number;
  passed: boolean;
  type: "normal" | "golden" | "danger";
}

interface PowerUp {
  id: number;
  x: number;
  y: number;
  type: "shield" | "slowmo" | "magnet" | "double";
  collected: boolean;
  animation: Animated.Value;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const GameScreen = () => {
  const { nickname, gameMode } = useLocalSearchParams<{
    nickname: string;
    gameMode?: string;
  }>();
  const playerName = nickname || "Floppy Ball Player";
  const isVoiceMode = gameMode === "voice";

  // Enhanced ball position with trail effect
  const ballX = useRef(
    new Animated.Value(screenWidth / 2 - BALL_SIZE / 2)
  ).current;
  const ballY = useRef(
    new Animated.Value(screenHeight / 2 - BALL_SIZE / 2)
  ).current;
  const ballScale = useRef(new Animated.Value(1)).current;
  const ballGlow = useRef(new Animated.Value(0)).current;

  // Game state
  const [isGameActive, setIsGameActive] = useState(false);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState(3);
  const [columns, setColumns] = useState<Column[]>([]);
  const [powerUps, setPowerUps] = useState<PowerUp[]>([]);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [gameOver, setGameOver] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showDamageEffect, setShowDamageEffect] = useState(false);

  // Ball trail positions for smooth trail effect
  const [ballTrail, setBallTrail] = useState<
    Array<{ x: number; y: number; opacity: number }>
  >([]);

  // Power-up states
  const [hasShield, setHasShield] = useState(false);
  const [isSlowMo, setIsSlowMo] = useState(false);
  const [hasMagnet, setHasMagnet] = useState(false);
  const [doublePoints, setDoublePoints] = useState(false);

  // Power-up timers
  const shieldTimer = useRef<number | null>(null);
  const slowMoTimer = useRef<number | null>(null);
  const magnetTimer = useRef<number | null>(null);
  const doublePointsTimer = useRef<number | null>(null);

  // Current ball position
  const currentBallX = useRef(screenWidth / 2 - BALL_SIZE / 2);
  const currentBallY = useRef(screenHeight / 2 - BALL_SIZE / 2);

  // Game metrics
  const [gyroscopeData, setGyroscopeData] = useState({ x: 0, y: 0, z: 0 });
  const [gameTime, setGameTime] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);

  // Voice control state
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceDirection, setVoiceDirection] = useState<
    "up" | "down" | "neutral"
  >("neutral");
  const [audioLevel, setAudioLevel] = useState(0);
  const voiceControlInterval = useRef<number | null>(null);

  // Voice control setup
  const setupVoiceControl = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Microphone access is needed for voice control"
        );
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
    } catch (error) {
      console.error("Failed to setup audio", error);
      Alert.alert(
        "Audio Error",
        "Could not setup voice control. Try gyroscope mode instead."
      );
    }
  };

  // Start voice listening
  const startVoiceListening = async () => {
    // Skip if already listening or recording is active
    if (isListening || recording) {
      return;
    }

    try {
      // Ensure any existing recording is stopped and unloaded
      if (recording) {
        await stopVoiceListening();
      }

      const newRecording = new Audio.Recording();
      await newRecording.prepareToRecordAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      await newRecording.startAsync();
      setRecording(newRecording);
      setIsListening(true);

      // Clear any existing interval
      if (voiceControlInterval.current) {
        clearInterval(voiceControlInterval.current);
      }

      voiceControlInterval.current = setInterval(async () => {
        if (newRecording && isGameActive && !gameOver && !isPaused) {
          try {
            const status = await newRecording.getStatusAsync();
            if (status.isRecording && status.metering !== undefined) {
              const level = status.metering;
              setAudioLevel(Math.max(0, level + 60));
              const threshold = -45;
              const sensitivity = 12;
              if (level > threshold) {
                const intensity = level - threshold;
                const movement = Math.min(intensity * sensitivity, 25);
                const direction = level > -25 ? "up" : "down";
                setVoiceDirection(direction);
                const targetY = Math.max(
                  SAFE_AREA_TOP,
                  Math.min(
                    screenHeight - BALL_SIZE - SAFE_AREA_BOTTOM,
                    direction === "up"
                      ? currentBallY.current - movement
                      : currentBallY.current + movement
                  )
                );
                const smoothing = 0.7;
                currentBallY.current =
                  currentBallY.current * (1 - smoothing) + targetY * smoothing;
                updateBallTrail();
                Animated.timing(ballY, {
                  toValue: currentBallY.current,
                  duration: 50,
                  useNativeDriver: false,
                }).start();
              } else {
                setVoiceDirection("neutral");
              }
            }
          } catch (error) {
            console.error("Error monitoring audio", error);
          }
        }
      }, 100);
    } catch (error) {
      console.error("Failed to start voice listening", error);
      setIsListening(false);
    }
  };

  // Stop voice listening
  const stopVoiceListening = async () => {
    try {
      if (voiceControlInterval.current) {
        clearInterval(voiceControlInterval.current);
        voiceControlInterval.current = null;
      }
      if (recording) {
        try {
          const status = await recording.getStatusAsync();
          if (status.isRecording) {
            await recording.stopAndUnloadAsync();
          }
        } catch (error) {
          // Ignore errors for already unloaded recordings
          if (
            error instanceof Error &&
            !error.message.includes(
              "Cannot unload a Recording that has already been unloaded"
            )
          ) {
            console.error("Error stopping recording", error);
          }
        }
        setRecording(null);
      }
      setIsListening(false);
      setVoiceDirection("neutral");
      setAudioLevel(0);
    } catch (error) {
      console.error("Error in stopVoiceListening", error);
    }
  };

  // Enhanced control setup (gyroscope or voice)
  useEffect(() => {
    if (isVoiceMode) {
      setupVoiceControl();
      if (isGameActive && !gameOver && !isPaused) {
        startVoiceListening();
      } else {
        stopVoiceListening();
      }
    } else {
      Gyroscope.setUpdateInterval(16);
      const subscription = Gyroscope.addListener((data) => {
        setGyroscopeData(data);
        if (isGameActive && !gameOver && !isPaused) {
          const sensitivity = hasShield ? 3 : isSlowMo ? 6 : 4.5;
          const smoothing = 0.8;
          const targetX = currentBallX.current;
          const targetY = Math.max(
            SAFE_AREA_TOP,
            Math.min(
              screenHeight - BALL_SIZE - SAFE_AREA_BOTTOM,
              currentBallY.current + data.x * sensitivity
            )
          );
          currentBallY.current =
            currentBallY.current * (1 - smoothing) + targetY * smoothing;
          updateBallTrail();
          Animated.timing(ballY, {
            toValue: currentBallY.current,
            duration: 16,
            useNativeDriver: false,
          }).start();
        }
      });
      return () => {
        subscription?.remove();
        stopVoiceListening();
      };
    }

    // Cleanup on unmount or when isVoiceMode changes
    return () => {
      stopVoiceListening();
    };
  }, [isVoiceMode, isGameActive, gameOver, isPaused, hasShield, isSlowMo]);

  const updateBallTrail = () => {
    setBallTrail((prev) => {
      const newTrail = [
        {
          x: currentBallX.current + BALL_SIZE / 2,
          y: currentBallY.current + BALL_SIZE / 2,
          opacity: 1,
        },
        ...prev.slice(0, 8),
      ];
      return newTrail.map((point, index) => ({
        ...point,
        opacity: 1 - index / 8,
      }));
    });
  };

  useEffect(() => {
    if (isGameActive) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(ballGlow, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: false,
          }),
          Animated.timing(ballGlow, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: false,
          }),
        ])
      ).start();
    }
  }, [isGameActive]);

  const generateColumn = useCallback(
    (x: number): Column => {
      const difficulty =
        DIFFICULTY_LEVELS[Math.min(level, 5) as keyof typeof DIFFICULTY_LEVELS];
      const gapSize = difficulty.gapSize;
      const playableTop = SAFE_AREA_TOP;
      const playableBottom = screenHeight - SAFE_AREA_BOTTOM;
      const playableHeight = playableBottom - playableTop;
      const minDistanceFromEdge = 80;
      const availableHeight =
        playableHeight - gapSize - 2 * minDistanceFromEdge;
      const gapStart =
        playableTop + minDistanceFromEdge + Math.random() * availableHeight;
      const gapEnd = gapStart + gapSize;
      let type: Column["type"] = "normal";
      const rand = Math.random();
      if (rand < 0.1) type = "golden";
      else if (rand < 0.15) type = "danger";
      if (type === "danger") {
        const dangerGapSize = gapSize * 0.8;
        const adjustment = (gapSize - dangerGapSize) / 2;
        return {
          id: Date.now() + Math.random(),
          x,
          gapStart: gapStart + adjustment,
          gapEnd: gapEnd - adjustment,
          passed: false,
          type,
        };
      }
      return {
        id: Date.now() + Math.random(),
        x,
        gapStart,
        gapEnd,
        passed: false,
        type,
      };
    },
    [level]
  );

  const generatePowerUp = useCallback((x: number, y: number): PowerUp => {
    const types: PowerUp["type"][] = ["shield", "slowmo", "magnet", "double"];
    const type = types[Math.floor(Math.random() * types.length)];
    return {
      id: Date.now() + Math.random(),
      x,
      y,
      type,
      collected: false,
      animation: new Animated.Value(0),
    };
  }, []);

  const createParticles = useCallback(
    (x: number, y: number, color: string, count: number = 8) => {
      const newParticles: Particle[] = [];
      for (let i = 0; i < count; i++) {
        newParticles.push({
          id: Date.now() + Math.random() + i,
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 8,
          vy: (Math.random() - 0.5) * 8,
          life: 60,
          maxLife: 60,
          color,
          size: Math.random() * 4 + 2,
        });
      }
      setParticles((prev) => [...prev, ...newParticles]);
    },
    []
  );

  useEffect(() => {
    if (!isGameActive || gameOver || isPaused) return;
    const particleUpdate = setInterval(() => {
      setParticles((prev) =>
        prev
          .map((particle) => ({
            ...particle,
            x: particle.x + particle.vx,
            y: particle.y + particle.vy,
            vx: particle.vx * 0.98,
            vy: particle.vy * 0.98 + 0.1,
            life: particle.life - 1,
          }))
          .filter((particle) => particle.life > 0)
      );
    }, 16);
    return () => clearInterval(particleUpdate);
  }, [isGameActive, gameOver, isPaused]);

  useEffect(() => {
    if (isGameActive && !gameOver) {
      const initialColumns: Column[] = [];
      for (let i = 0; i < 4; i++) {
        initialColumns.push(generateColumn(screenWidth + i * COLUMN_GAP));
      }
      setColumns(initialColumns);
    }
  }, [isGameActive, gameOver, generateColumn]);

  useEffect(() => {
    if (!isGameActive || gameOver || isPaused) return;
    const timer = setInterval(() => {
      setGameTime((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isGameActive, gameOver, isPaused]);

  useEffect(() => {
    if (!isGameActive || gameOver || isPaused) return;
    const gameLoop = setInterval(() => {
      const difficulty =
        DIFFICULTY_LEVELS[Math.min(level, 5) as keyof typeof DIFFICULTY_LEVELS];
      const speed = isSlowMo ? difficulty.speed * 0.5 : difficulty.speed;
      setColumns((prevColumns) => {
        const newColumns = prevColumns.map((column) => ({
          ...column,
          x: column.x - speed,
        }));
        const filteredColumns = newColumns.filter(
          (column) => column.x > -COLUMN_WIDTH
        );
        const lastColumn = filteredColumns[filteredColumns.length - 1];
        if (!lastColumn || lastColumn.x < screenWidth - COLUMN_GAP) {
          filteredColumns.push(generateColumn(screenWidth));
          if (Math.random() < 0.15) {
            const gapY = lastColumn
              ? (lastColumn.gapStart + lastColumn.gapEnd) / 2
              : screenHeight / 2;
            setPowerUps((prev) => [
              ...prev,
              generatePowerUp(screenWidth, gapY),
            ]);
          }
        }
        const ballCenterX = currentBallX.current + BALL_SIZE / 2;
        const ballCenterY = currentBallY.current + BALL_SIZE / 2;
        let newScore = score;
        let newCombo = combo;
        filteredColumns.forEach((column) => {
          if (!column.passed && column.x + COLUMN_WIDTH < ballCenterX) {
            column.passed = true;
            let points = 1;
            if (column.type === "golden") points = 3;
            if (doublePoints) points *= 2;
            newScore += points;
            newCombo += 1;
            createParticles(
              ballCenterX,
              ballCenterY,
              column.type === "golden" ? "#FFD700" : "#4e54c8",
              6
            );
            Animated.sequence([
              Animated.timing(ballScale, {
                toValue: 1.2,
                duration: 100,
                useNativeDriver: false,
              }),
              Animated.timing(ballScale, {
                toValue: 1,
                duration: 100,
                useNativeDriver: false,
              }),
            ]).start();
            setScore(newScore);
            setCombo(newCombo);
            setMaxCombo((prev) => Math.max(prev, newCombo));
            if (newScore > 0 && newScore % 10 === 0) {
              const newLevel = Math.floor(newScore / 10) + 1;
              if (newLevel > level) {
                setLevel(newLevel);
                createParticles(
                  screenWidth / 2,
                  screenHeight / 2,
                  "#00FF00",
                  12
                );
                Vibration.vibrate(200);
              }
            }
          }
        });
        if (!hasShield) {
          const collision = filteredColumns.some((column) => {
            const ballInColumnRange =
              ballCenterX > column.x && ballCenterX < column.x + COLUMN_WIDTH;
            if (isVoiceMode) {
              return ballInColumnRange && ballCenterY >= column.gapEnd;
            } else {
              const ballInGap =
                ballCenterY >= column.gapStart && ballCenterY <= column.gapEnd;
              return ballInColumnRange && !ballInGap;
            }
          });
          const ballHitsBoundary =
            currentBallY.current <= SAFE_AREA_TOP ||
            currentBallY.current >= screenHeight - BALL_SIZE - SAFE_AREA_BOTTOM;
          if (collision || ballHitsBoundary) {
            setShowDamageEffect(true);
            setTimeout(() => setShowDamageEffect(false), 500);
            setLives((prev) => {
              const newLives = prev - 1;
              if (newLives <= 0) {
                setGameOver(true);
                setIsGameActive(false);
                if (newScore > highScore) {
                  setHighScore(newScore);
                }
                createParticles(ballCenterX, ballCenterY, "#FF0000", 15);
                Vibration.vibrate([100, 50, 100, 50, 200]);
                setTimeout(() => {
                  Alert.alert(
                    "Game Over!",
                    `${playerName}\nScore: ${newScore}\nMax Combo: ${maxCombo}\nTime: ${Math.floor(
                      gameTime / 60
                    )}:${(gameTime % 60)
                      .toString()
                      .padStart(2, "0")}\nLevel: ${level}`,
                    [
                      { text: "Play Again", onPress: resetGame },
                      { text: "Main Menu", onPress: () => router.back() },
                    ]
                  );
                }, 100);
              } else {
                createParticles(ballCenterX, ballCenterY, "#FF6B6B", 10);
                Vibration.vibrate(300);
                setCombo(0);
              }
              return newLives;
            });
          }
        }
        return filteredColumns;
      });
      setPowerUps((prevPowerUps) =>
        prevPowerUps
          .map((powerUp) => ({ ...powerUp, x: powerUp.x - speed }))
          .filter((powerUp) => powerUp.x > -40 && !powerUp.collected)
      );
    }, 16);
    return () => clearInterval(gameLoop);
  }, [
    isGameActive,
    gameOver,
    isPaused,
    score,
    combo,
    level,
    hasShield,
    isSlowMo,
    doublePoints,
    gameTime,
    maxCombo,
    currentBallX,
    currentBallY,
    generateColumn,
    generatePowerUp,
    createParticles,
    highScore,
    playerName,
  ]);

  useEffect(() => {
    if (!isGameActive || gameOver || isPaused) return;
    const ballCenterX = currentBallX.current + BALL_SIZE / 2;
    const ballCenterY = currentBallY.current + BALL_SIZE / 2;
    setPowerUps((prevPowerUps) =>
      prevPowerUps.map((powerUp) => {
        if (!powerUp.collected) {
          const distance = Math.sqrt(
            Math.pow(ballCenterX - (powerUp.x + 20), 2) +
              Math.pow(ballCenterY - (powerUp.y + 20), 2)
          );
          const magnetRange = hasMagnet ? 80 : 25;
          if (distance < magnetRange) {
            if (distance < 25) {
              powerUp.collected = true;
              activatePowerUp(powerUp.type);
              createParticles(
                powerUp.x + 20,
                powerUp.y + 20,
                getPowerUpColor(powerUp.type),
                12
              );
              Vibration.vibrate(100);
            } else if (hasMagnet) {
              const dx = ballCenterX - (powerUp.x + 20);
              const dy = ballCenterY - (powerUp.y + 20);
              const force = 3;
              powerUp.x += (dx / distance) * force;
              powerUp.y += (dy / distance) * force;
            }
          }
        }
        return powerUp;
      })
    );
  }, [isGameActive, gameOver, isPaused, currentBallX, currentBallY, hasMagnet]);

  const getPowerUpColor = (type: PowerUp["type"]) => {
    switch (type) {
      case "shield":
        return "#00BFFF";
      case "slowmo":
        return "#9966FF";
      case "magnet":
        return "#FFD700";
      case "double":
        return "#00FF00";
      default:
        return "#FFFFFF";
    }
  };

  const activatePowerUp = (type: PowerUp["type"]) => {
    const duration = 8000;
    switch (type) {
      case "shield":
        setHasShield(true);
        if (shieldTimer.current) clearTimeout(shieldTimer.current);
        shieldTimer.current = setTimeout(
          () => setHasShield(false),
          duration
        ) as unknown as number;
        break;
      case "slowmo":
        setIsSlowMo(true);
        if (slowMoTimer.current) clearTimeout(slowMoTimer.current);
        slowMoTimer.current = setTimeout(
          () => setIsSlowMo(false),
          duration
        ) as unknown as number;
        break;
      case "magnet":
        setHasMagnet(true);
        if (magnetTimer.current) clearTimeout(magnetTimer.current);
        magnetTimer.current = setTimeout(
          () => setHasMagnet(false),
          duration
        ) as unknown as number;
        break;
      case "double":
        setDoublePoints(true);
        if (doublePointsTimer.current) clearTimeout(doublePointsTimer.current);
        doublePointsTimer.current = setTimeout(
          () => setDoublePoints(false),
          duration
        ) as unknown as number;
        break;
    }
  };

  const startGame = () => {
    setIsGameActive(true);
    setGameOver(false);
    setIsPaused(false);
    setScore(0);
    setLevel(1);
    setLives(3);
    setCombo(0);
    setGameTime(0);
    setColumns([]);
    setPowerUps([]);
    setParticles([]);
    setBallTrail([]);
    setShowDamageEffect(false);
    setHasShield(false);
    setIsSlowMo(false);
    setHasMagnet(false);
    setDoublePoints(false);
    setVoiceDirection("neutral");
    setAudioLevel(0);
    currentBallX.current = screenWidth / 2 - BALL_SIZE / 2;
    currentBallY.current = screenHeight / 2 - BALL_SIZE / 2;
    Animated.timing(ballY, {
      toValue: screenHeight / 2 - BALL_SIZE / 2,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  const togglePause = () => {
    setIsPaused(!isPaused);
  };

  const resetGame = () => {
    setGameOver(false);
    startGame();
  };

  const getColumnColor = (type: Column["type"]) => {
    switch (type) {
      case "golden":
        return "#FFD700";
      case "danger":
        return "#FF4444";
      default:
        return "#ff6b6b";
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={[styles.gameArea, showDamageEffect && styles.damageEffect]}>
        {showDamageEffect && <View style={styles.damageOverlay} />}
        {ballTrail.map((point, index) => (
          <View
            key={index}
            style={[
              styles.ballTrail,
              {
                left: point.x - 4,
                top: point.y - 4,
                opacity: point.opacity * 0.6,
                transform: [{ scale: point.opacity }],
              },
            ]}
          />
        ))}
        {columns.map((column) => {
          const color = getColumnColor(column.type);
          return (
            <View key={column.id}>
              {!isVoiceMode && (
                <View
                  style={[
                    styles.columnPart,
                    {
                      left: column.x,
                      top: 0,
                      height: column.gapStart,
                      backgroundColor: color,
                      shadowColor: color,
                      borderBottomLeftRadius: 12,
                      borderBottomRightRadius: 12,
                    },
                  ]}
                />
              )}
              <View
                style={[
                  styles.columnPart,
                  {
                    left: column.x,
                    top: column.gapEnd,
                    height: screenHeight - column.gapEnd,
                    backgroundColor: color,
                    shadowColor: color,
                    borderTopLeftRadius: 12,
                    borderTopRightRadius: 12,
                  },
                ]}
              />
            </View>
          );
        })}
        {powerUps.map((powerUp) => (
          <View
            key={powerUp.id}
            style={[
              styles.powerUp,
              {
                left: powerUp.x,
                top: powerUp.y,
                backgroundColor: getPowerUpColor(powerUp.type),
              },
            ]}
          >
            <Text style={styles.powerUpText}>
              {powerUp.type === "shield" && "🛡️"}
              {powerUp.type === "slowmo" && "⏰"}
              {powerUp.type === "magnet" && "🧲"}
              {powerUp.type === "double" && "2️⃣"}
            </Text>
          </View>
        ))}
        {particles.map((particle) => (
          <View
            key={particle.id}
            style={[
              styles.particle,
              {
                left: particle.x,
                top: particle.y,
                width: particle.size,
                height: particle.size,
                backgroundColor: particle.color,
                opacity: particle.life / particle.maxLife,
              },
            ]}
          />
        ))}
        <Animated.View
          style={[
            styles.ball,
            {
              left: ballX,
              top: ballY,
              transform: [{ scale: ballScale }],
              backgroundColor: hasShield
                ? "#00BFFF"
                : isVoiceMode
                ? "#4ecdc4"
                : "#4e54c8",
              shadowColor: hasShield
                ? "#00BFFF"
                : isVoiceMode
                ? "#4ecdc4"
                : "#4e54c8",
              borderWidth: hasShield ? 2 : 0,
              borderColor: "#FFFFFF",
            },
          ]}
        >
          <Animated.View
            style={[
              styles.ballGlow,
              {
                opacity: ballGlow,
                backgroundColor: isVoiceMode
                  ? "rgba(78, 205, 196, 0.3)"
                  : "rgba(78, 84, 200, 0.3)",
              },
            ]}
          />
        </Animated.View>
        <View style={styles.hud}>
          <Text style={styles.playerName}>{playerName}</Text>
          <Text style={styles.score}>Score: {score}</Text>
          <Text style={styles.level}>Level: {level}</Text>
          <Text style={styles.lives}>❤️ {lives}</Text>
          {combo > 0 && <Text style={styles.combo}>Combo: {combo}x</Text>}
          <Text style={styles.gameMode}>
            {isVoiceMode ? "🎤 Voice Mode" : "📱 Gyroscope Mode"}
          </Text>
        </View>
        {isVoiceMode && isGameActive && (
          <View style={styles.voiceIndicators}>
            <View style={styles.audioLevelContainer}>
              <Text style={styles.audioLabel}>Volume</Text>
              <View
                style={[
                  styles.audioLevelBar,
                  { height: Math.max(5, audioLevel * 3) },
                ]}
              />
            </View>
            <Text style={styles.voiceDirection}>
              {voiceDirection === "up" && "⬆️ UP"}
              {voiceDirection === "down" && "⬇️ DOWN"}
              {voiceDirection === "neutral" && "🔘 STEADY"}
            </Text>
            <Text style={styles.voiceStatus}>
              {isListening ? "🎤 Listening..." : "🔇 Silent"}
            </Text>
          </View>
        )}
        <View style={styles.powerUpIndicators}>
          {hasShield && <Text style={styles.powerUpIndicator}>🛡️</Text>}
          {isSlowMo && <Text style={styles.powerUpIndicator}>⏰</Text>}
          {hasMagnet && <Text style={styles.powerUpIndicator}>🧲</Text>}
          {doublePoints && <Text style={styles.powerUpIndicator}>2️⃣</Text>}
        </View>
        {isGameActive && !gameOver && (
          <TouchableOpacity style={styles.pauseButton} onPress={togglePause}>
            <Text style={styles.pauseButtonText}>{isPaused ? "▶️" : "⏸️"}</Text>
          </TouchableOpacity>
        )}
        <View style={styles.gameStats}>
          <Text style={styles.statText}>
            Time: {Math.floor(gameTime / 60)}:
            {(gameTime % 60).toString().padStart(2, "0")}
          </Text>
          <Text style={styles.statText}>High Score: {highScore}</Text>
        </View>
        {isPaused && (
          <View style={styles.pauseOverlay}>
            <Text style={styles.pauseTitle}>Game Paused</Text>
            <TouchableOpacity style={styles.resumeButton} onPress={togglePause}>
              <Text style={styles.resumeButtonText}>Resume</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => router.back()}
            >
              <Text style={styles.menuButtonText}>Main Menu</Text>
            </TouchableOpacity>
          </View>
        )}
        {!isGameActive && !gameOver && (
          <View style={styles.startScreen}>
            <Text style={styles.instructionTitle}>🏀 Floppy Ball</Text>
            <Text style={styles.gameVersion}>
              {isVoiceMode ? "Voice Control Edition" : "Gyroscope Edition"}
            </Text>
            <View style={styles.featuresContainer}>
              <Text style={styles.featureTitle}>🎮 Game Features:</Text>
              <Text style={styles.feature}>
                • 🛡️ Shield Power-up - Temporary invincibility
              </Text>
              <Text style={styles.feature}>
                • ⏰ Slow Motion - Slows down time
              </Text>
              <Text style={styles.feature}>
                • 🧲 Magnet - Attracts power-ups
              </Text>
              <Text style={styles.feature}>
                • 2️⃣ Double Points - 2x score multiplier
              </Text>
              <Text style={styles.feature}>
                • 🏆 Achievements & Combo system
              </Text>
              <Text style={styles.feature}>
                • 🎯 Progressive difficulty levels
              </Text>
            </View>
            {isVoiceMode ? (
              <View style={styles.voiceInstructions}>
                <Text style={styles.instruction}>
                  🎤 Use your voice to control the ball!
                </Text>
                <Text style={styles.instruction}>💪 Loud sounds = Move UP</Text>
                <Text style={styles.instruction}>
                  🤫 Quiet sounds = Move DOWN
                </Text>
                <Text style={styles.instruction}>
                  🔇 Stay silent = Stay steady
                </Text>
              </View>
            ) : (
              <View>
                <Text style={styles.instruction}>
                  📱 Tilt your device to control the ball
                </Text>
                <Text style={styles.instruction}>
                  Collect power-ups and avoid obstacles!
                </Text>
              </View>
            )}
            {highScore > 0 && (
              <Text style={styles.highScoreDisplay}>
                🏆 Best Score: {highScore}
              </Text>
            )}
            <TouchableOpacity style={styles.startButton} onPress={startGame}>
              <Text style={styles.startButtonText}>
                {isVoiceMode ? "🎤 Start Voice Game" : "🚀 Start Adventure"}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f9f9fa",
  },
  gameArea: {
    flex: 1,
    position: "relative",
    backgroundColor: "#fafafd",
  },
  damageEffect: {
    borderWidth: 8,
    borderColor: "#FF0000",
    backgroundColor: "rgba(255, 0, 0, 0.1)",
  },
  damageOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 0, 0, 0.15)",
    zIndex: 50,
    pointerEvents: "none",
  },
  ballTrail: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4e54c8",
  },
  ball: {
    position: "absolute",
    width: BALL_SIZE,
    height: BALL_SIZE,
    borderRadius: BALL_SIZE / 2,
    backgroundColor: "#4e54c8",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 15,
    elevation: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  ballGlow: {
    position: "absolute",
    width: BALL_SIZE + 10,
    height: BALL_SIZE + 10,
    borderRadius: (BALL_SIZE + 10) / 2,
    backgroundColor: "rgba(78, 84, 200, 0.3)",
    top: -5,
    left: -5,
  },
  columnPart: {
    position: "absolute",
    width: COLUMN_WIDTH,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 10,
  },
  powerUp: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 10,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  powerUpText: {
    fontSize: 18,
  },
  particle: {
    position: "absolute",
    borderRadius: 50,
  },
  hud: {
    position: "absolute",
    top: SAFE_AREA_TOP,
    left: 20,
    zIndex: 100,
  },
  playerName: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  score: {
    color: "#4e54c8",
    fontSize: 28,
    fontWeight: "bold",
    marginTop: 2,
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  level: {
    color: "#FFD700",
    fontSize: 16,
    fontWeight: "bold",
    marginTop: 2,
  },
  lives: {
    color: "#FF6B6B",
    fontSize: 16,
    fontWeight: "bold",
    marginTop: 2,
  },
  combo: {
    color: "#00FF00",
    fontSize: 14,
    fontWeight: "bold",
    marginTop: 2,
  },
  gameMode: {
    color: "#FFD700",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 2,
  },
  voiceIndicators: {
    position: "absolute",
    top: SAFE_AREA_TOP + 140,
    right: 20,
    alignItems: "center",
    zIndex: 100,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: 10,
    padding: 10,
  },
  audioLevelContainer: {
    alignItems: "center",
    marginBottom: 5,
  },
  audioLabel: {
    color: "#fff",
    fontSize: 10,
    marginBottom: 3,
  },
  audioLevelBar: {
    width: 8,
    backgroundColor: "#00FF00",
    borderRadius: 4,
    minHeight: 5,
    maxHeight: 60,
  },
  voiceDirection: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 3,
    textAlign: "center",
  },
  voiceStatus: {
    color: "#4ecdc4",
    fontSize: 10,
    textAlign: "center",
  },
  voiceInstructions: {
    alignItems: "center",
    marginBottom: 10,
  },
  powerUpIndicators: {
    position: "absolute",
    top: SAFE_AREA_TOP,
    right: 20,
    flexDirection: "row",
    zIndex: 100,
  },
  powerUpIndicator: {
    fontSize: 24,
    marginLeft: 8,
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  pauseButton: {
    position: "absolute",
    top: SAFE_AREA_TOP + 120,
    right: 20,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 25,
    width: 50,
    height: 50,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  pauseButtonText: {
    fontSize: 20,
  },
  gameStats: {
    position: "absolute",
    bottom: SAFE_AREA_BOTTOM + 20,
    left: 20,
    zIndex: 100,
  },
  statText: {
    color: "#888",
    fontSize: 12,
    marginBottom: 2,
  },
  pauseOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2000,
  },
  pauseTitle: {
    color: "#fff",
    fontSize: 32,
    fontWeight: "bold",
    marginBottom: 40,
    textShadowColor: "rgba(78, 84, 200, 0.7)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  resumeButton: {
    backgroundColor: "#4e54c8",
    padding: 15,
    borderRadius: 25,
    marginBottom: 15,
    minWidth: 150,
    alignItems: "center",
    shadowColor: "#4e54c8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
    elevation: 8,
  },
  resumeButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  menuButton: {
    backgroundColor: "#666",
    padding: 15,
    borderRadius: 25,
    minWidth: 150,
    alignItems: "center",
  },
  menuButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  startScreen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.95)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
    paddingHorizontal: 20,
  },
  instructionTitle: {
    color: "#fff",
    fontSize: 32,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "center",
    textShadowColor: "rgba(120, 120, 255, 0.7)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  gameVersion: {
    color: "#FFD700",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 25,
    textAlign: "center",
  },
  featuresContainer: {
    backgroundColor: "rgba(78, 84, 200, 0.1)",
    borderRadius: 15,
    padding: 20,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "rgba(78, 84, 200, 0.3)",
    maxWidth: screenWidth * 0.9,
  },
  featureTitle: {
    color: "#4e54c8",
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "center",
  },
  feature: {
    color: "#a0a0e0",
    fontSize: 14,
    marginBottom: 4,
    textAlign: "left",
  },
  instruction: {
    color: "#a0a0e0",
    fontSize: 16,
    textAlign: "center",
    marginBottom: 8,
    paddingHorizontal: 20,
  },
  highScoreDisplay: {
    color: "#FFD700",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 15,
    marginBottom: 10,
    textShadowColor: "rgba(255, 215, 0, 0.5)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  startButton: {
    backgroundColor: "#4e54c8",
    padding: 18,
    borderRadius: 30,
    marginTop: 25,
    minWidth: 200,
    alignItems: "center",
    shadowColor: "#4e54c8",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  startButtonText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    textShadowColor: "rgba(0, 0, 0, 0.5)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
});

export default GameScreen;
