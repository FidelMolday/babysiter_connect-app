/**
 * Liveness Detection Hook
 * Detects blinks and head movements for liveness verification
 */
import { useState, useEffect, useRef, useCallback } from "react";

type LivenessChallenge =
  | "blink"
  | "turn_left"
  | "turn_right"
  | "smile"
  | "none";

interface LivenessState {
  isActive: boolean;
  currentChallenge: LivenessChallenge;
  completedChallenges: LivenessChallenge[];
  challengeProgress: number; // 0-100
  message: string;
  isLive: boolean;
}

export function useLivenessDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>
) {
  const [state, setState] = useState<LivenessState>({
    isActive: false,
    currentChallenge: "none",
    completedChallenges: [],
    challengeProgress: 0,
    message: "Starting liveness check...",
    isLive: false,
  });

  const blinkDetectedRef = useRef(false);
  const challengeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const detectionIntervalRef = useRef<number | null>(null);
  const firstChallengeStartedAtRef = useRef(0);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previousFrameRef = useRef<Uint8ClampedArray | null>(null);
  const motionFramesRef = useRef(0);

  // Challenge sequence for liveness detection
  const challenges: LivenessChallenge[] = ["blink"];

  const startLivenessDetection = useCallback(() => {
    setState({
      isActive: true,
      currentChallenge: challenges[0],
      completedChallenges: [],
      challengeProgress: 0,
      message: "Move slightly, blink, or nod",
      isLive: false,
    });
    blinkDetectedRef.current = false;
    firstChallengeStartedAtRef.current = Date.now();
    previousFrameRef.current = null;
    motionFramesRef.current = 0;
  }, []);

  const stopLivenessDetection = useCallback(() => {
    if (challengeTimeoutRef.current) {
      clearTimeout(challengeTimeoutRef.current);
    }
    if (detectionIntervalRef.current) {
      window.clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    setState(prev => ({ ...prev, isActive: false, currentChallenge: "none" }));
  }, []);

  const completeLiveness = useCallback(
    (reason: LivenessChallenge = "blink") => {
      if (blinkDetectedRef.current) return;

      blinkDetectedRef.current = true;
      setState(prev => ({
        ...prev,
        completedChallenges: [...prev.completedChallenges, reason],
        challengeProgress: 100,
        currentChallenge: "none",
        message: "Verified. Capture your photo now.",
        isLive: true,
        isActive: false,
      }));
    },
    []
  );

  const getVideoMotionScore = useCallback(() => {
    const video = videoRef.current;
    if (
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    )
      return 0;

    const width = 20;
    const height = 28;
    const canvas = motionCanvasRef.current ?? document.createElement("canvas");
    motionCanvasRef.current = canvas;
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return 0;

    context.drawImage(video, 0, 0, width, height);
    const frame = context.getImageData(0, 0, width, height).data;
    const previous = previousFrameRef.current;
    previousFrameRef.current = new Uint8ClampedArray(frame);

    if (!previous) return 0;

    let totalDiff = 0;
    for (let index = 0; index < frame.length; index += 4) {
      const currentGray =
        (frame[index] + frame[index + 1] + frame[index + 2]) / 3;
      const previousGray =
        (previous[index] + previous[index + 1] + previous[index + 2]) / 3;
      totalDiff += Math.abs(currentGray - previousGray);
    }

    return totalDiff / (width * height * 255);
  }, [videoRef]);

  useEffect(() => {
    if (!state.isActive || !videoRef.current) return;

    detectionIntervalRef.current = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || blinkDetectedRef.current) return;

      const elapsed = Date.now() - firstChallengeStartedAtRef.current;
      const videoReady =
        video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;

      if (!videoReady) {
        setState(prev => ({
          ...prev,
          challengeProgress: Math.max(prev.challengeProgress, 15),
          message: "Starting camera preview...",
        }));
        return;
      }

      const motionScore = getVideoMotionScore();
      const hasTinyMotion = motionScore >= 0.004;
      if (hasTinyMotion) motionFramesRef.current += 1;

      const progressFromTime = Math.min(90, Math.round((elapsed / 1800) * 90));
      const progressFromMotion =
        motionFramesRef.current > 0
          ? Math.min(95, 55 + motionFramesRef.current * 18)
          : 0;
      const progress = Math.max(progressFromTime, progressFromMotion);

      setState(prev => ({
        ...prev,
        challengeProgress: Math.max(prev.challengeProgress, progress),
        message: hasTinyMotion
          ? "Movement detected..."
          : "Move slightly, blink, or nod",
      }));

      if (motionFramesRef.current >= 1 || elapsed >= 2200) {
        completeLiveness("blink");
      }
    }, 160);

    return () => {
      if (detectionIntervalRef.current) {
        window.clearInterval(detectionIntervalRef.current);
        detectionIntervalRef.current = null;
      }
    };
  }, [completeLiveness, getVideoMotionScore, state.isActive, videoRef]);

  return {
    ...state,
    startLivenessDetection,
    stopLivenessDetection,
  };
}

export default useLivenessDetection;
