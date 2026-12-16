/**
 * Face Detection Utility using face-api.js (CDN-based)
 * This module handles loading face-api.js from CDN and provides face detection functions
 */

declare global {
  interface Window {
    faceapi: any;
  }
}

let faceApiLoaded = false;
let faceApiLoading: Promise<void> | null = null;

/**
 * Load face-api.js from CDN if not already loaded
 */
export async function loadFaceApi(): Promise<any> {
  // If already loaded
  if (faceApiLoaded && window.faceapi) {
    return window.faceapi;
  }

  // If currently loading, wait for it
  if (faceApiLoading) {
    await faceApiLoading;
    return window.faceapi;
  }

  // Start loading
  faceApiLoading = (async () => {
    try {
      // Load face-api.js from CDN
      await loadScript(
        "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/dist/face-api.min.js"
      );

      if (!window.faceapi) {
        throw new Error("face-api.js failed to load");
      }

      // Load models from CDN in parallel
      const modelPath =
        "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model/";

      await Promise.all([
        window.faceapi.nets.tinyFaceDetector.loadFromUri(modelPath),
        window.faceapi.nets.faceLandmark68Net.loadFromUri(modelPath),
        window.faceapi.nets.faceExpressionNet.loadFromUri(modelPath),
        window.faceapi.nets.faceRecognitionNet.loadFromUri(modelPath),
      ]);

      faceApiLoaded = true;
      console.log("[FaceAPI] All models loaded successfully");
    } catch (error) {
      console.error("[FaceAPI] Failed to load:", error);
      faceApiLoading = null;
      throw error;
    }
  })();

  await faceApiLoading;
  return window.faceapi;
}

/**
 * Load a script from URL
 */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Check if script already exists
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.crossOrigin = "anonymous";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

/**
 * Detect faces in an image element
 */
export async function detectFaces(
  imageElement: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  scoreThreshold = 0.35
): Promise<any[]> {
  const faceapi = await loadFaceApi();

  const detectionOptions = new faceapi.TinyFaceDetectorOptions({
    inputSize: 416,
    scoreThreshold,
  });

  const detections = await faceapi
    .detectAllFaces(imageElement, detectionOptions)
    .withFaceLandmarks()
    .withFaceExpressions();

  return detections;
}

/**
 * Check if a face is present and centered in the frame
 */
export async function validateFacePosition(
  imageElement: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<{ valid: boolean; message: string; face?: any }> {
  try {
    const detections = await detectFaces(imageElement);

    if (detections.length === 0) {
      return {
        valid: false,
        message: "No face detected. Please position your face in the frame.",
      };
    }

    if (detections.length > 1) {
      return {
        valid: false,
        message:
          "Multiple faces detected. Please ensure only your face is in the frame.",
      };
    }

    const detection = detections[0];
    const box = detection.detection.box;
    const imageWidth =
      imageElement.width || (imageElement as any).videoWidth || 640;
    const imageHeight =
      imageElement.height || (imageElement as any).videoHeight || 480;

    // Check if face is roughly centered
    const faceCenterX = box.x + box.width / 2;
    const faceCenterY = box.y + box.height / 2;
    const imageCenterX = imageWidth / 2;
    const imageCenterY = imageHeight / 2;

    const offsetX = Math.abs(faceCenterX - imageCenterX) / imageWidth;
    const offsetY = Math.abs(faceCenterY - imageCenterY) / imageHeight;

    if (offsetX > 0.3 || offsetY > 0.3) {
      return { valid: false, message: "Please center your face in the frame." };
    }

    // Check if face is large enough (not too far)
    const faceArea = (box.width * box.height) / (imageWidth * imageHeight);
    if (faceArea < 0.1) {
      return { valid: false, message: "Please move closer to the camera." };
    }

    // Check if face is not too close
    if (faceArea > 0.6) {
      return { valid: false, message: "Please move back from the camera." };
    }

    return {
      valid: true,
      message: "Face detected and positioned correctly.",
      face: detection,
    };
  } catch (error) {
    console.error("[FaceDetection] Error:", error);
    return { valid: false, message: "Error detecting face. Please try again." };
  }
}

/**
 * Extract face descriptor for comparison
 */
export async function getFaceDescriptor(
  imageElement: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<Float32Array | null> {
  try {
    const faceapi = await loadFaceApi();

    const detectionOptions = new faceapi.TinyFaceDetectorOptions({
      inputSize: 320,
      scoreThreshold: 0.5,
    });

    const detection = await faceapi
      .detectSingleFace(imageElement, detectionOptions)
      .withFaceLandmarks()
      .withFaceDescriptor();

    return detection?.descriptor || null;
  } catch (error) {
    console.error("[FaceAPI] Error extracting descriptor:", error);
    return null;
  }
}

/**
 * Compare two face descriptors and return similarity score (0-1)
 */
export function compareFaces(
  descriptor1: Float32Array,
  descriptor2: Float32Array
): number {
  if (!descriptor1 || !descriptor2) return 0;

  // Calculate Euclidean distance
  let sum = 0;
  for (let i = 0; i < descriptor1.length; i++) {
    sum += Math.pow(descriptor1[i] - descriptor2[i], 2);
  }
  const distance = Math.sqrt(sum);

  // Convert distance to similarity score (0-1)
  // Typical face-api distance: 0.4-0.6 is good match
  const similarity = Math.max(0, 1 - distance / 0.6);
  return similarity;
}

/**
 * Check for liveness (basic - check eye blink)
 */
export async function detectBlink(
  imageElement: HTMLVideoElement
): Promise<boolean> {
  try {
    const avgEAR = await getEyeAspectRatio(imageElement);
    return avgEAR !== null && avgEAR < 0.24;
  } catch {
    return false;
  }
}

/**
 * Estimate how open the user's eyes are. Higher values mean more open.
 */
export async function getEyeAspectRatio(
  imageElement: HTMLVideoElement
): Promise<number | null> {
  const detections = await detectFaces(imageElement);
  if (detections.length === 0 || !detections[0].landmarks) return null;

  const landmarks = detections[0].landmarks;
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();

  const leftEAR = calculateEAR(leftEye);
  const rightEAR = calculateEAR(rightEye);

  return (leftEAR + rightEAR) / 2;
}

export async function getFaceLivenessMetrics(
  imageElement: HTMLVideoElement
): Promise<{ eyeRatio: number; faceCenterX: number } | null> {
  const detections = await detectFaces(imageElement);
  if (detections.length === 0 || !detections[0].landmarks) return null;

  const landmarks = detections[0].landmarks;
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const nose = landmarks.getNose();
  const imageWidth = imageElement.videoWidth || 640;
  const noseTip = nose[3];

  return {
    eyeRatio: (calculateEAR(leftEye) + calculateEAR(rightEye)) / 2,
    faceCenterX: noseTip.x / imageWidth,
  };
}

/**
 * Anti-spoofing: Check if image is from live camera or uploaded file
 */
export function isLikelyFromCamera(file: File): Promise<boolean> {
  // Check if file has camera metadata (basic check)
  // Most camera photos have EXIF data or specific dimensions
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      // Cameras typically produce images > 1MP
      const hasHighRes = img.width >= 1000 || img.height >= 1000;
      // Most camera photos are in landscape or portrait (not square thumbnails)
      const aspectRatio = img.width / img.height;
      const isReasonableAspect = aspectRatio > 0.7 && aspectRatio < 1.5;
      resolve(hasHighRes && isReasonableAspect);
    };
    img.onerror = () => resolve(false);
    img.src = URL.createObjectURL(file);
  }) as Promise<boolean>;
}

/**
 * Generate device fingerprint (basic)
 */
export function getDeviceFingerprint(): string {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx!.textBaseline = "top";
  ctx!.font = "14px Arial";
  ctx!.fillText("Device fingerprint", 2, 2);

  const fingerprint = canvas.toDataURL();
  const deviceInfo = {
    userAgent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform,
    screenResolution: `${screen.width}x${screen.height}`,
    colorDepth: screen.colorDepth,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    canvasHash: fingerprint.slice(-50), // Last 50 chars as simple hash
  };

  return btoa(JSON.stringify(deviceInfo)).slice(0, 100);
}

/**
 * Validate photo timestamp (ensure photo is recent)
 */
export function validatePhotoTimestamp(file: File): boolean {
  // Check if file was created recently (within last 5 minutes)
  // This is a basic check - EXIF data would be better but requires more processing
  return file.lastModified > Date.now() - 5 * 60 * 1000;
}

/**
 * Calculate Eye Aspect Ratio
 */
function calculateEAR(eye: any[]): number {
  // Simplified EAR calculation
  const v1 = distance(eye[1], eye[5]);
  const v2 = distance(eye[2], eye[4]);
  const h = distance(eye[0], eye[3]);
  return (v1 + v2) / (2 * h);
}

function distance(p1: any, p2: any): number {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

export default {
  loadFaceApi,
  detectFaces,
  validateFacePosition,
  getFaceDescriptor,
  compareFaces,
  detectBlink,
  getEyeAspectRatio,
  getFaceLivenessMetrics,
};

/**
 * Downscale an image element to a max dimension (preserves aspect ratio)
 * for faster face detection processing
 */
function downscaleImageElement(
  img: HTMLImageElement,
  maxSize: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  let { width, height } = img;
  if (width > height && width > maxSize) {
    height = Math.round((height * maxSize) / width);
    width = maxSize;
  } else if (height > maxSize) {
    width = Math.round((width * maxSize) / height);
    height = maxSize;
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Compare face in ID photo with live selfie
 * Returns similarity score and match result
 */
export async function compareFacesWithId(
  idFile: File,
  liveSelfieFile: File
): Promise<{ similarity: number; match: boolean } | null> {
  try {
    // Load both images
    const idImage = await fileToImageElement(idFile);
    const liveImage = await fileToImageElement(liveSelfieFile);

    // Downscale to 640px max for faster processing
    const idScaled = downscaleImageElement(idImage, 640);
    const liveScaled = downscaleImageElement(liveImage, 640);

    // Get face descriptors from downscaled images
    const idDescriptor = await getFaceDescriptor(idScaled);
    const liveDescriptor = await getFaceDescriptor(liveScaled);

    if (!idDescriptor || !liveDescriptor) {
      console.error("[FaceComparison] Could not extract face descriptors");
      return null;
    }

    // Compare faces
    const similarity = compareFaces(idDescriptor, liveDescriptor);
    const match = similarity >= 0.6; // 60% similarity threshold

    console.log(
      `[FaceComparison] Similarity: ${similarity.toFixed(2)}, Match: ${match}`
    );

    return { similarity, match };
  } catch (error) {
    console.error("[FaceComparison] Error:", error);
    return null;
  }
}

/**
 * Convert File to Image element
 */
function fileToImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
