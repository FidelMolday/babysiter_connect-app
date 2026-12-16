import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  Camera,
  CheckCircle,
  Clock,
  FileText,
  Upload,
  X,
  RefreshCcw,
} from "lucide-react";
import { loadFaceApi } from "@/lib/faceDetection";
import { useLivenessDetection } from "@/hooks/useLivenessDetection";
import SEOHead from "@/components/SEOHead";

type Step = 1 | 2 | 3 | 4 | 5;

export default function BabysitterVerification() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  // ALL hooks at the top
  const profileQuery = trpc.babysitters.myProfile.useQuery();
  const [step, setStep] = useState<Step>(1);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [liveSelfieFile, setLiveSelfieFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showResubmitWizard, setShowResubmitWizard] = useState(false);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const liveness = useLivenessDetection(videoRef);

  const submitVerification = trpc.babysitters.submitVerification.useMutation({
    onSuccess: () => {
      toast.success("Documents submitted for review!");
      setShowResubmitWizard(false);
      utils.babysitters.myProfile.invalidate();
    },
    onError: error => {
      toast.error(error.message);
    },
  });

  const handleFileChange = (
    setter: React.Dispatch<React.SetStateAction<File | null>>,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("File must be under 10MB");
        return;
      }
      setter(file);
    }
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        toast.error(
          "Camera access is only available over HTTPS or localhost. Please use a secure connection."
        );
        return;
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
        });
      } catch {
        // Fallback: try without facingMode constraint
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      setCameraStream(stream);
      setIsCameraActive(true);
      // Start liveness after camera is active; video element will mount on re-render
      liveness.startLivenessDetection();
      // Preload face-api models in background during liveness check
      loadFaceApi().catch(() => {});
    } catch (err: any) {
      console.error("[Camera] Error:", err.name, err.message);
      const msg =
        err.name === "NotAllowedError"
          ? "Camera access was denied. Please allow camera access in your browser settings."
          : err.name === "NotFoundError"
            ? "No camera found. Please connect a camera and try again."
            : err.name === "NotReadableError"
              ? "Camera is busy or in use by another application. Please close other apps and try again."
              : "Could not access camera. Please ensure a camera is connected and you have given permission.";
      toast.error(msg);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (!isCameraActive || !cameraStream || !videoRef.current) return;

    videoRef.current.srcObject = cameraStream;
    videoRef.current.play().catch(() => {
      toast.error("Could not start camera preview. Please try again.");
    });
  }, [cameraStream, isCameraActive]);

  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach(track => track.stop());
    };
  }, [cameraStream]);

  const capturePhoto = async () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext("2d");
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);

        canvasRef.current.toBlob(
          blob => {
            if (blob) {
              const file = new File([blob], "live-selfie.jpg", {
                type: "image/jpeg",
              });
              setLiveSelfieFile(file);
              stopCamera();
              toast.success("Live selfie captured successfully!");
            }
          },
          "image/jpeg",
          0.85
        );
      }
    }
  };

  const handleSubmit = async () => {
    if (!idFile || !selfieFile || !liveSelfieFile) {
      toast.error("Please upload ID, selfie and take a live selfie");
      return;
    }

    setSubmitting(true);
    try {
      // Step 1: Compare faces between ID and live selfie
      toast.loading("Verifying identity...");

      console.log("[Verification] Step 1: Loading face detection...");
      const { compareFacesWithId } = await import("@/lib/faceDetection");

      console.log("[Verification] Step 2: Comparing faces...");
      const comparisonResult = await compareFacesWithId(idFile, liveSelfieFile);

      if (comparisonResult && comparisonResult.similarity < 0.6) {
        toast.error(
          "Face comparison failed. The live selfie doesn't match the ID photo. Please retake."
        );
        setSubmitting(false);
        return;
      }

      toast.success("Identity verified! Submitting documents...");

      // Step 3: Read files and submit
      console.log("[Verification] Step 3: Reading ID file...");
      const idBase64 = await readFileAsBase64(idFile);
      console.log("[Verification] Step 4: Reading selfie file...");
      const selfieBase64 = await readFileAsBase64(selfieFile);
      console.log("[Verification] Step 5: Reading live selfie file...");
      const liveSelfieBase64 = await readFileAsBase64(liveSelfieFile);

      const input: any = {
        idBase64,
        idMimeType: idFile.type,
        selfieBase64,
        selfieMimeType: selfieFile.type,
        liveSelfieBase64,
        liveSelfieMimeType: liveSelfieFile.type,
        faceMatchScore: comparisonResult?.similarity || 0,
      };

      if (proofFile) {
        console.log("[Verification] Step 6: Reading proof file...");
        input.proofOfAddressBase64 = await readFileAsBase64(proofFile);
        input.proofOfAddressMimeType = proofFile.type;
      }

      console.log("[Verification] Step 7: Calling API...");
      const result = await submitVerification.mutateAsync(input);
      console.log("[Verification] Step 8: Success!", result);
    } catch (error: any) {
      console.error("[Verification] Error:", error);
      toast.error(error?.message || "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  const nextStep = () => {
    if (step === 1 && !idFile) {
      toast.error("Please upload your government ID");
      return;
    }
    if (step === 2 && !selfieFile) {
      toast.error("Please upload your selfie with ID");
      return;
    }
    if (step === 3 && !liveSelfieFile) {
      toast.error("Please take a live selfie");
      return;
    }
    setStep(s => Math.min(5, s + 1) as Step);
  };

  const prevStep = () => {
    if (step === 3 || step === 4) stopCamera();
    setStep(s => Math.max(1, s - 1) as Step);
  };

  // Get status from query
  const profile = profileQuery.data?.profile as any;
  const status = profile?.verificationStatus;
  const isVerified = status === "verified";
  const isPending = status === "pending";
  const isRejected = status === "rejected";
  const isNotSubmitted = !status || status === "not_submitted";

  // Show wizard if: not verified, OR (pending/rejected AND showResubmitWizard is true), OR not submitted
  const showWizard =
    !isVerified && (isNotSubmitted || showResubmitWizard || isRejected);

  return (
    <DashboardLayout>
      <SEOHead noindex />
      {showWizard ? (
        // 3-Step Wizard
        <div className="container max-w-2xl mx-auto py-8 px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Verify Your Identity</h1>
            <p className="text-muted-foreground">
              Complete your verification to start accepting bookings
            </p>
          </div>

          {/* Step Indicator */}
          <div className="hidden sm:flex items-center gap-2 mb-8">
            {[1, 2, 3, 4].map(s => (
              <div key={s} className="flex items-center flex-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    step === s
                      ? "bg-primary text-white"
                      : step > s
                        ? "bg-green-500 text-white"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {step > s ? "✓" : s}
                </div>
                {s < 4 && (
                  <div
                    className={`flex-1 h-1 ${step > s ? "bg-green-500" : "bg-muted"}`}
                  />
                )}
              </div>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                {step === 1 && "Government ID"}
                {step === 2 && "Selfie with ID"}
                {step === 3 && "Live Selfie Verification"}
                {step === 4 && "Review & Submit"}
              </CardTitle>
              <CardDescription>
                {step === 1 &&
                  "Upload a clear photo of your passport, national ID, or driver's license"}
                {step === 2 &&
                  "Take a selfie holding your ID next to your face for identity confirmation"}
                {step === 3 &&
                  "Take a live photo of yourself to confirm your identity"}
                {step === 4 &&
                  "Review your documents before submitting for verification"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Step 1: Government ID */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="border-2 border-dashed rounded-xl p-8 text-center hover:border-primary/50 transition-colors">
                    {idFile ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            <span className="text-sm font-medium">
                              {idFile.name}
                            </span>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setIdFile(null)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                        {idFile.type.startsWith("image/") && (
                          <img
                            src={URL.createObjectURL(idFile)}
                            alt="ID Preview"
                            className="max-h-48 mx-auto rounded-l"
                          />
                        )}
                      </div>
                    ) : (
                      <div>
                        <Upload className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                        <p className="font-medium mb-1">
                          Drag & drop or click to upload
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Passport / National ID / Driver's License
                        </p>
                      </div>
                    )}
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      id="id-upload"
                      onChange={e => handleFileChange(setIdFile, e)}
                    />
                    {!idFile && (
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() =>
                          document.getElementById("id-upload")?.click()
                        }
                      >
                        Select File
                      </Button>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground space-y-1">
                    <p>✓ JPG, PNG, or PDF</p>
                    <p>✓ Max 10MB</p>
                    <p>✓ Must be clear and unobstructed</p>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={nextStep}>Next →</Button>
                  </div>
                </div>
              )}

              {/* Step 2: Selfie with ID */}
              {step === 2 && (
                <div className="space-y-4">
                  <Alert>
                    <Camera className="w-4 h-4" />
                    <AlertDescription>
                      Show your face clearly next to your open ID document. Make
                      sure both your face and ID details are visible.
                    </AlertDescription>
                  </Alert>

                  <div className="border-2 border-dashed rounded-xl p-8 text-center">
                    {selfieFile ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FileText className="w-5 h-5 text-primary" />
                            <span className="text-sm font-medium">
                              {selfieFile.name}
                            </span>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelfieFile(null)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                        {selfieFile.type.startsWith("image/") && (
                          <img
                            src={URL.createObjectURL(selfieFile)}
                            alt="Selfie Preview"
                            className="max-h-48 mx-auto rounded-l"
                          />
                        )}
                      </div>
                    ) : (
                      <div>
                        <Camera className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                        <p className="font-medium mb-1">
                          Upload selfie with ID
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Clear photo of you holding your ID
                        </p>
                      </div>
                    )}
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      id="selfie-upload"
                      onChange={e => handleFileChange(setSelfieFile, e)}
                    />
                    {!selfieFile && (
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() =>
                          document.getElementById("selfie-upload")?.click()
                        }
                      >
                        Select Photo
                      </Button>
                    )}
                  </div>

                  {/* Optional: Proof of Address */}
                  <div className="pt-4 border-t">
                    <p className="text-sm font-medium mb-2">
                      Proof of Address (Optional but recommended)
                    </p>
                    <p className="text-xs text-muted-foreground mb-3">
                      Utility bill or bank statement dated within 3 months
                    </p>
                    {proofFile ? (
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-l">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          <span className="text-sm">{proofFile.name}</span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setProofFile(null)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      <Input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={e => handleFileChange(setProofFile, e)}
                      />
                    )}
                  </div>

                  <div className="flex justify-between pt-4">
                    <Button variant="outline" onClick={prevStep}>
                      ← Back
                    </Button>
                    <Button onClick={nextStep}>Next →</Button>
                  </div>
                </div>
              )}

              {/* Step 3: Live Selfie Verification */}
              {step === 3 && (
                <div className="space-y-5">
                  <Alert>
                    <Camera className="w-4 h-4" />
                    <AlertDescription>
                      Take a live photo of yourself to confirm your identity.
                      Make sure your face is clearly visible.
                    </AlertDescription>
                  </Alert>

                  {/* Liveness Detection Progress */}
                  {isCameraActive && !liveness.isLive && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-blue-800">
                          Liveness Check
                        </span>
                        <span className="text-xs text-blue-600">
                          {liveness.challengeProgress}%
                        </span>
                      </div>
                      <div className="w-full bg-blue-200 rounded-full h-2 mb-3">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                          style={{ width: `${liveness.challengeProgress}%` }}
                        />
                      </div>
                      <p className="text-sm text-blue-700">
                        {liveness.message}
                      </p>

                      {!liveness.isActive &&
                        liveness.challengeProgress === 0 && (
                          <Button
                            onClick={liveness.startLivenessDetection}
                            className="mt-3 bg-blue-600 hover:bg-blue-700"
                            size="sm"
                          >
                            Start Liveness Check
                          </Button>
                        )}
                    </div>
                  )}

                  <div
                    className={`relative border-2 rounded-2xl overflow-hidden bg-slate-50 min-h-[420px] aspect-[3/4] sm:min-h-0 sm:aspect-video flex items-center justify-center transition-colors ${liveness.isLive ? "border-emerald-400" : "border-emerald-100"}`}
                  >
                    {isCameraActive ? (
                      <>
                        <video
                          ref={videoRef}
                          autoPlay
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4 sm:items-center">
                          <div
                            className={`max-w-[75%] rounded-full px-3 py-1.5 text-xs font-medium leading-snug shadow-sm ${liveness.isLive ? "bg-emerald-600 text-white" : "bg-white/85 text-slate-700 backdrop-blur"}`}
                          >
                            {liveness.isLive
                              ? "Verified - capture now"
                              : liveness.message}
                          </div>
                          <div className="rounded-full bg-white/85 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur">
                            {liveness.challengeProgress}%
                          </div>
                        </div>
                        {!liveness.isLive && (
                          <div className="pointer-events-none absolute inset-x-8 top-20 bottom-24 rounded-[999px] border-2 border-white/80 shadow-[0_0_0_999px_rgba(15,23,42,0.18)] sm:inset-10 sm:rounded-full" />
                        )}
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-4">
                          <Button
                            onClick={capturePhoto}
                            disabled={!liveness.isLive}
                            className="rounded-full w-12 h-12 bg-primary hover:bg-primary/90 p-0 shadow-lg disabled:opacity-50"
                          >
                            <div className="w-8 h-8 rounded-full border-4 border-white" />
                          </Button>
                          <Button
                            onClick={stopCamera}
                            variant="outline"
                            className="rounded-full w-12 h-12 bg-white/80 backdrop-blur p-0"
                          >
                            <X className="w-6 h-6" />
                          </Button>
                        </div>
                      </>
                    ) : liveSelfieFile ? (
                      <div className="relative w-full h-full">
                        <img
                          src={URL.createObjectURL(liveSelfieFile)}
                          alt="Live Selfie"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm">
                          <CheckCircle className="h-4 w-4" />
                          Captured and ready
                        </div>
                        <Button
                          onClick={startCamera}
                          variant="outline"
                          className="absolute bottom-4 right-4 bg-white/80 backdrop-blur gap-2"
                        >
                          <RefreshCcw className="w-4 h-4" /> Retake
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center p-8">
                        <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Camera className="w-10 h-10" />
                        </div>
                        <p className="font-medium mb-4">
                          Click below to start your camera
                        </p>
                        <Button
                          onClick={startCamera}
                          className="bg-emerald-600 hover:bg-emerald-700"
                        >
                          Open Camera
                        </Button>
                      </div>
                    )}
                    <canvas ref={canvasRef} className="hidden" />
                  </div>

                  {!liveness.isLive && isCameraActive && (
                    <Alert>
                      <AlertDescription>
                        Please complete the liveness check before capturing your
                        photo. Follow the on-screen instructions.
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex justify-between pt-4">
                    <Button variant="outline" onClick={prevStep}>
                      ← Back
                    </Button>
                    <Button
                      onClick={nextStep}
                      disabled={!liveSelfieFile}
                      className="bg-emerald-600 hover:bg-emerald-700"
                    >
                      Next →
                    </Button>
                  </div>
                </div>
              )}

              {/* Step 4: Review & Submit */}
              {step === 4 && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="font-semibold">
                      Documents to be submitted:
                    </h3>

                    <div className="flex items-center gap-3 p-3 bg-green-50 rounded-l">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-sm">Government ID uploaded</span>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-green-50 rounded-l">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-sm">Selfie with ID uploaded</span>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-green-50 rounded-l">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-sm">Live selfie captured</span>
                    </div>

                    {proofFile && (
                      <div className="flex items-center gap-3 p-3 bg-green-50 rounded-l">
                        <CheckCircle className="w-5 h-5 text-green-600" />
                        <span className="text-sm">
                          Proof of address uploaded
                        </span>
                      </div>
                    )}
                  </div>

                  <Alert>
                    <AlertDescription>
                      By submitting, you confirm these documents are genuine and
                      belong to you. Review typically takes 24-48 hours. You'll
                      be notified once complete.
                    </AlertDescription>
                  </Alert>

                  <div className="flex justify-between pt-4">
                    <Button variant="outline" onClick={prevStep}>
                      ← Back
                    </Button>
                    <Button onClick={handleSubmit} disabled={submitting}>
                      {submitting ? "Submitting..." : "Submit for Review"}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : isVerified ? (
        // Verified
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardContent className="pt-6 text-center">
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold mb-2">
                Verification Approved!
              </h2>
              <p className="text-muted-foreground mb-6">
                Your identity has been verified. You can now accept bookings.
              </p>
              <Button onClick={() => navigate("/babysitter-dashboard")}>
                Go to Dashboard
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : isPending ? (
        // Pending - show status
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardContent className="pt-6">
              <div className="text-center mb-6">
                <Clock className="w-16 h-16 text-amber-500 mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">
                  Verification Pending
                </h2>
                <p className="text-muted-foreground">
                  Your documents have been submitted and are under review.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-green-500" />
                  <span className="text-sm">Documents submitted</span>
                  <Badge variant="outline" className="ml-auto">
                    {profile?.verificationSubmittedAt
                      ? new Date(
                          profile.verificationSubmittedAt
                        ).toLocaleDateString()
                      : "N/A"}
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-amber-500" />
                  <span className="text-sm">Under admin review</span>
                  <Badge variant="outline" className="ml-auto">
                    24-48h
                  </Badge>
                </div>
                <div className="flex items-center gap-3 opacity-40">
                  <div className="w-5 h-5 rounded-full border-2" />
                  <span className="text-sm">Decision</span>
                  <Badge variant="secondary" className="ml-auto">
                    Pending
                  </Badge>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setShowResubmitWizard(true);
                    setStep(1);
                  }}
                >
                  Resubmit with New Photos
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => navigate("/babysitter-dashboard")}
                >
                  Dashboard
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : isRejected ? (
        // Rejected
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardContent className="pt-6">
              <div className="text-center mb-6">
                <X className="w-16 h-16 text-red-500 mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">
                  Verification Rejected
                </h2>
                <Alert className="mt-4">
                  <AlertDescription>
                    {profile?.adminNote ||
                      "Your documents were rejected. Please resubmit with clearer images."}
                  </AlertDescription>
                </Alert>
              </div>
              <Button
                className="w-full mt-4"
                onClick={() => {
                  setShowResubmitWizard(true);
                  setStep(1);
                }}
              >
                Resubmit Documents
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        // Not started - show wizard
        <div className="container max-w-2xl mx-auto py-8 px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Verify Your Identity</h1>
            <p className="text-muted-foreground">
              Complete your verification to start accepting bookings
            </p>
          </div>
          {/* Step 1 UI here */}
        </div>
      )}
    </DashboardLayout>
  );
}
