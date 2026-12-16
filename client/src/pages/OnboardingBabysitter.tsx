import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";
import {
  ArrowRight,
  Baby,
  DollarSign,
  MapPin,
  Camera,
  FileText,
  Upload,
  X,
  CheckCircle,
  Clock,
  RefreshCcw,
} from "lucide-react";
import LocationSearch from "@/components/LocationSearch";
import { loadFaceApi } from "@/lib/faceDetection";
import { useLivenessDetection } from "@/hooks/useLivenessDetection";
import { detectUserCountry } from "@/lib/currency";
import { getCurrentPosition } from "@/hooks/useGeolocation";

const CERT_OPTIONS = [
  "CPR Certified",
  "First Aid",
  "Early Childhood Education",
  "Newborn Care",
  "Special Needs",
];
const LANG_OPTIONS = [
  "English",
  "Spanish",
  "French",
  "Mandarin",
  "Arabic",
  "Portuguese",
];

type Step = 1 | 2 | 3 | 4 | 5 | 6;

export default function OnboardingBabysitter() {
  const [, navigate] = useLocation();
  const [step, setStep] = useState<Step>(1);

  const [gpsStatus, setGpsStatus] = useState<"idle" | "detecting" | "detected" | "denied" | "failed">("idle");
  const [locationLocked, setLocationLocked] = useState(false);

  const [form, setForm] = useState({
    bio: "",
    hourlyRate: "",
    dailyRate: "",
    monthlyRate: "",
    yearsExperience: 0,
    city: "",
    zipCode: "",
    specialNeedsExperience: false,
    locationLat: 0,
    locationLng: 0,
    currency: "USD",
    country: "US",
    dateOfBirth: "",
  });

  // GPS auto-detection on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setGpsStatus("detecting");
      try {
        const pos = await getCurrentPosition(10000);
        if (cancelled) return;
        const { latitude, longitude } = pos;
        const res = await fetch(
          `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`
        );
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          const feature = data.features?.[0];
          if (feature) {
            const props = feature.properties;
            const countryCode = props.countrycode || "";
            const countryName = props.country || "";
            const city =
              props.city || props.name || props.formatted || "";
            if (countryCode === "KE" || countryName === "Kenya") {
              setForm(f => ({
                ...f,
                locationLat: latitude,
                locationLng: longitude,
                city,
                country: "Kenya",
                currency: "KES",
              }));
              toast.info("Location detected: Kenya — rates set to KES");
            } else {
              setForm(f => ({
                ...f,
                locationLat: latitude,
                locationLng: longitude,
                city,
                country: "US",
                currency: "USD",
              }));
              toast.info("Location detected: United States — rates set to USD");
            }
            setLocationLocked(true);
            setGpsStatus("detected");
            return;
          }
        }
        if (cancelled) return;
        setGpsStatus("failed");
      } catch {
        if (cancelled) return;
        setGpsStatus("denied");
        // IP fallback: detect country from IP/timezone
        try {
          const ipCountry = await detectUserCountry();
          if (ipCountry === "KE") {
            setForm(f => ({
              ...f,
              country: "Kenya",
              currency: "KES",
            }));
            toast.info("Location detected via IP: Kenya — rates set to KES");
          }
        } catch {}
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const [selectedCerts, setSelectedCerts] = useState<string[]>([]);
  const [selectedLangs, setSelectedLangs] = useState<string[]>(["English"]);

  const [idFile, setIdFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [liveSelfieFile, setLiveSelfieFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [certFiles, setCertFiles] = useState<Record<string, File | null>>({});

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const liveness = useLivenessDetection(videoRef);

  const utils = trpc.useUtils();

  const updateProfile = trpc.auth.updateProfile.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      navigate("/babysitter-dashboard");
    },
    onError: err => toast.error(err.message),
  });

  const updateBabysitter = trpc.babysitters.updateProfile.useMutation({
    onError: err => toast.error(err.message),
  });
  const addCertification = trpc.babysitters.addCertification.useMutation({
    onError: err => toast.error(`Certification upload failed: ${err.message}`),
  });

  const submitVerification = trpc.babysitters.submitVerification.useMutation({
    onError: err => toast.error(err.message),
  });

  const uploadProfilePhoto = trpc.auth.uploadPhoto.useMutation({
    onError: err => toast.error(err.message),
  });

  const toggleCert = (cert: string) =>
    setSelectedCerts(prev =>
      prev.includes(cert) ? prev.filter(c => c !== cert) : [...prev, cert]
    );
  const toggleLang = (lang: string) =>
    setSelectedLangs(prev =>
      prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]
    );

  const handleLocationSelect = (
    lat: number,
    lng: number,
    label: string,
    data?: any
  ) => {
    if (locationLocked) {
      toast.info("Location is locked from GPS detection. Contact support to change.");
      return;
    }
    const detectedCountry = data?.properties?.country || "US";
    const detectedCurrency = detectedCountry === "Kenya" ? "KES" : "USD";
    const countryCode = data?.properties?.countrycode || "";
    const normalizedCountry = countryCode === "KE" ? "Kenya" : detectedCountry;
    setForm(f => ({
      ...f,
      locationLat: lat,
      locationLng: lng,
      city: label,
      currency: detectedCurrency,
      country: normalizedCountry,
    }));
    if (normalizedCountry === "Kenya") {
      toast.info("Currency set to KES based on your location in Kenya.");
    } else if (normalizedCountry) {
      toast.info(`Currency set to USD for ${normalizedCountry}.`);
    }
  };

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

  const nextStep = () => {
    if (step === 1) {
      const isKenya = form.country === "Kenya" || form.country === "KE";
      if (isKenya) {
        if (!form.dailyRate && !form.monthlyRate) {
          toast.error("Please set at least a daily or monthly rate");
          return;
        }
        if (Number(form.dailyRate) > 500) {
          toast.error("Daily rate cannot exceed KES 500");
          return;
        }
        if (Number(form.monthlyRate) > 15000) {
          toast.error("Monthly rate cannot exceed KES 15,000");
          return;
        }
      } else {
        if (!form.hourlyRate) {
          toast.error("Please set your hourly rate");
          return;
        }
      }
      if (!form.city) {
        toast.error("Please select your location");
        return;
      }
      if (!profilePhoto) {
        toast.error("Please upload a profile photo");
        return;
      }
    }
    if (step === 2) {
      const missingCerts = selectedCerts.filter(cert => !certFiles[cert]);
      if (missingCerts.length > 0) {
        toast.error(
          `Please upload certificates for: ${missingCerts.join(", ")}`
        );
        return;
      }
    }
    if (step === 3) {
      if (!idFile) {
        toast.error("Please upload your government ID");
        return;
      }
    }
    if (step === 4) {
      if (!selfieFile) {
        toast.error("Please upload your selfie with ID");
        return;
      }
    }
    if (step === 5) {
      if (!liveSelfieFile) {
        toast.error("Please take a live selfie");
        return;
      }
    }
    setStep(s => Math.min(6, s + 1) as Step);
  };

  const prevStep = () => {
    if (step === 5) stopCamera();
    setStep(s => Math.max(1, s - 1) as Step);
  };

  const handleFinalSubmit = async () => {
    try {
      const isKenya = form.country === "Kenya" || form.country === "KE";

      const submissionData: Record<string, unknown> = {
        ...form,
        hourlyRate: isKenya ? "" : form.hourlyRate.toString(),
        dailyRate: form.dailyRate.toString(),
        monthlyRate: form.monthlyRate.toString(),
        yearsExperience: Number(form.yearsExperience) || 0,
        locationLat: Number(form.locationLat) || 0,
        locationLng: Number(form.locationLng) || 0,
        specialNeedsExperience: !!form.specialNeedsExperience,
        certifications: JSON.stringify(selectedCerts),
        languages: JSON.stringify(selectedLangs),
      };
      if (!submissionData.hourlyRate) delete submissionData.hourlyRate;
      if (!submissionData.dailyRate) delete submissionData.dailyRate;
      if (!submissionData.monthlyRate) delete submissionData.monthlyRate;
      if (isNaN(submissionData.locationLat as number))
        delete submissionData.locationLat;
      if (isNaN(submissionData.locationLng as number))
        delete submissionData.locationLng;
      if (!submissionData.country) delete submissionData.country;

      await updateBabysitter.mutateAsync(submissionData);

      // Step 2: Upload certificates
      for (const cert of selectedCerts) {
        const file = certFiles[cert];
        if (file) {
          const base64 = await readFileAsBase64(file);
          await addCertification.mutateAsync({
            name: cert,
            base64,
            mimeType: file.type,
            fileName: file.name,
          });
        }
      }

      // Step 3: Compare faces between ID and live selfie
      toast.loading("Verifying identity...");
      const { compareFacesWithId } = await import("@/lib/faceDetection");
      const comparisonResult = await compareFacesWithId(
        idFile!,
        liveSelfieFile!
      );

      if (comparisonResult && comparisonResult.similarity < 0.6) {
        toast.error(
          "Face comparison failed. The live selfie doesn't match the ID photo. Please retake."
        );
        return;
      }

      toast.success("Identity verified! Submitting documents...");

      // Step 4: Read files as base64
      const idBase64 = await readFileAsBase64(idFile!);
      const selfieBase64 = await readFileAsBase64(selfieFile!);
      const liveSelfieBase64 = await readFileAsBase64(liveSelfieFile!);

      const verificationInput: any = {
        idBase64,
        idMimeType: idFile!.type,
        selfieBase64,
        selfieMimeType: selfieFile!.type,
        liveSelfieBase64,
        liveSelfieMimeType: liveSelfieFile!.type,
        faceMatchScore: comparisonResult?.similarity || 0,
      };

      if (proofFile) {
        verificationInput.proofOfAddressBase64 =
          await readFileAsBase64(proofFile);
        verificationInput.proofOfAddressMimeType = proofFile.type;
      }

      // Step 4: Submit verification
      await submitVerification.mutateAsync(verificationInput);

      // Step 5: Upload profile photo
      if (profilePhoto) {
        const photoBase64 = await readFileAsBase64(profilePhoto);
        await uploadProfilePhoto.mutateAsync({
          base64: photoBase64,
          mimeType: profilePhoto.type,
        });
      }

      // Step 6: Update user profile and mark onboarding complete
      await updateProfile.mutateAsync({
        appRole: "babysitter",
        onboardingCompleted: true,
      });
    } catch (error: any) {
      toast.error(error?.message || "Failed to complete onboarding");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 flex items-center justify-center mx-auto mb-4">
            <Baby className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold">Set Up Your Babysitter Profile</h1>
          <p className="text-muted-foreground mt-2">
            Complete your profile and verify your identity
          </p>
        </div>

        {/* Step Indicator */}
        <div className="hidden sm:flex items-center gap-2 mb-8">
          {[1, 2, 3, 4, 5, 6].map(s => (
            <div key={s} className="flex items-center flex-1">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                  step === s
                    ? "bg-emerald-600 text-white"
                    : step > s
                      ? "bg-green-500 text-white"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {step > s ? "✓" : s}
              </div>
              {s < 6 && (
                <div
                  className={`flex-1 h-1 ${step > s ? "bg-green-500" : "bg-muted"}`}
                />
              )}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-8">
          {/* Step 1: Profile Information */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold mb-1">
                  Profile Information
                </h2>
                <p className="text-sm text-muted-foreground">
                  Tell families about yourself
                </p>
              </div>

              {/* GPS Detection Status */}
              <div className={`rounded-lg px-4 py-3 text-sm ${
                gpsStatus === "detected"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : gpsStatus === "denied" || gpsStatus === "failed"
                    ? "bg-amber-50 border border-amber-200 text-amber-800"
                    : gpsStatus === "detecting"
                      ? "bg-blue-50 border border-blue-200 text-blue-800"
                      : "bg-muted/50 border border-border text-muted-foreground"
              }`}>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="font-medium">
                    {gpsStatus === "detected"
                      ? `Location detected: ${form.city || form.country}`
                      : gpsStatus === "denied"
                        ? "Location access denied — you can enter manually"
                        : gpsStatus === "failed"
                          ? "Could not detect location — please enter manually"
                          : gpsStatus === "detecting"
                            ? "Detecting your location..."
                            : "Location not yet detected"}
                  </span>
                  {gpsStatus === "detecting" && (
                    <span className="ml-auto w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  )}
                  {gpsStatus === "detected" && (
                    <CheckCircle className="w-4 h-4 ml-auto text-emerald-600" />
                  )}
                </div>
                {gpsStatus === "denied" && (
                  <p className="text-xs mt-1">
                    Enable location services in your browser for accurate detection. Profiles without verified location may face delays in approval.
                  </p>
                )}
              </div>

              <div>
                <Label className="mb-1 block">About You</Label>
                <Textarea
                  placeholder="Tell families about your experience, personality, and approach to childcare..."
                  value={form.bio}
                  onChange={e => setForm(f => ({ ...f, bio: e.target.value }))}
                  rows={4}
                  maxLength={2000}
                  className="resize-none"
                />
                <p className="text-xs text-muted-foreground text-right mt-1">
                  {form.bio.length}/2000
                </p>
              </div>

              {/* Profile Photo */}
              <div>
                <Label className="mb-2 block flex items-center gap-1">
                  <Camera className="w-4 h-4" />
                  Profile Photo <span className="text-red-500">*</span>
                </Label>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center overflow-hidden border-2 border-dashed border-muted-foreground/30 flex-shrink-0">
                    {profilePhoto ? (
                      <img
                        src={URL.createObjectURL(profilePhoto)}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-6 h-6 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <label htmlFor="profile-photo" className="cursor-pointer">
                      <Button variant="outline" size="sm" asChild>
                        <span>
                          <Upload className="w-3 h-3 mr-1" />
                          Choose Photo
                        </span>
                      </Button>
                    </label>
                    <input
                      id="profile-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={e => handleFileChange(setProfilePhoto, e)}
                    />
                    {profilePhoto && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="ml-2 text-red-600"
                        onClick={() => setProfilePhoto(null)}
                      >
                        <X className="w-3 h-3" />
                      </Button>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      JPG, PNG, WebP up to 10MB
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {form.country === "Kenya" || form.country === "KE" ? (
                  <>
                    <div>
                      <Label className="flex items-center gap-2 mb-1">
                        <DollarSign className="w-4 h-4" />
                        Daily Rate (KES)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={500}
                        placeholder="e.g. 500"
                        value={form.dailyRate}
                        onChange={e => {
                          const val = e.target.value;
                          if (val !== "" && Number(val) > 500) {
                            toast.error("Maximum daily rate is KES 500");
                            return;
                          }
                          setForm(f => ({ ...f, dailyRate: val }));
                        }}
                      />
                      <p className="text-xs text-muted-foreground mt-1">Max KES 500 per day (8-10 hrs)</p>
                    </div>
                    <div>
                      <Label className="flex items-center gap-2 mb-1">
                        <DollarSign className="w-4 h-4" />
                        Monthly Rate (KES)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={15000}
                        placeholder="e.g. 15000"
                        value={form.monthlyRate}
                        onChange={e => {
                          const val = e.target.value;
                          if (val !== "" && Number(val) > 15000) {
                            toast.error("Maximum monthly rate is KES 15,000");
                            return;
                          }
                          setForm(f => ({ ...f, monthlyRate: val }));
                        }}
                      />
                      <p className="text-xs text-muted-foreground mt-1">Max KES 15,000 per month</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Hourly bookings are not available in Kenya. You'll offer daily and monthly services.
                      </p>
                    </div>
                  </>
                ) : (
                  <div>
                    <Label className="flex items-center gap-2 mb-1">
                      <DollarSign className="w-4 h-4" />
                      Hourly Rate ({form.currency})
                    </Label>
                    <Input
                      type="number"
                      min={5}
                      max={10000}
                      placeholder="25"
                      value={form.hourlyRate}
                      onChange={e =>
                        setForm(f => ({ ...f, hourlyRate: e.target.value }))
                      }
                    />
                  </div>
                )}
                <div>
                  <Label className="mb-1 block">Years Experience</Label>
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    value={form.yearsExperience}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        yearsExperience: parseInt(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div>
                  <Label className="mb-1 block">Date of Birth</Label>
                  <Input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={e =>
                      setForm(f => ({ ...f, dateOfBirth: e.target.value }))
                    }
                    max={new Date().toISOString().split("T")[0]}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <Label className="flex items-center gap-2 mb-1">
                    <MapPin className="w-4 h-4" />
                    Your Base Location
                  </Label>
                  <LocationSearch
                    value={form.city}
                    onChange={val => setForm(f => ({ ...f, city: val }))}
                    onLocationSelect={handleLocationSelect}
                    placeholder={
                      locationLocked
                        ? "Location locked from GPS detection"
                        : "Enter city or suburb..."
                    }
                    showLocateMe={!locationLocked}
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {locationLocked
                      ? "Location verified by GPS. Contact support to change."
                      : "This helps families find you in their area."}
                  </p>
                </div>
                <div>
                  <Label className="mb-1 block">ZIP Code (Optional)</Label>
                  <Input
                    placeholder="10001"
                    value={form.zipCode}
                    onChange={e =>
                      setForm(f => ({ ...f, zipCode: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div>
                <Label className="mb-2 block">Certifications</Label>
                <div className="grid grid-cols-2 gap-2">
                  {CERT_OPTIONS.map(cert => (
                    <div key={cert} className="flex items-center gap-2">
                      <Checkbox
                        id={cert}
                        checked={selectedCerts.includes(cert)}
                        onCheckedChange={() => toggleCert(cert)}
                      />
                      <label htmlFor={cert} className="text-sm cursor-pointer">
                        {cert}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <Label className="mb-2 block">Languages</Label>
                <div className="grid grid-cols-2 gap-2">
                  {LANG_OPTIONS.map(lang => (
                    <div key={lang} className="flex items-center gap-2">
                      <Checkbox
                        id={lang}
                        checked={selectedLangs.includes(lang)}
                        onCheckedChange={() => toggleLang(lang)}
                      />
                      <label htmlFor={lang} className="text-sm cursor-pointer">
                        {lang}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="sn"
                  checked={form.specialNeedsExperience}
                  onCheckedChange={checked =>
                    setForm(f => ({ ...f, specialNeedsExperience: !!checked }))
                  }
                />
                <label htmlFor="sn" className="text-sm cursor-pointer">
                  I have special needs experience
                </label>
              </div>

              <div className="flex justify-end pt-4">
                <Button
                  onClick={nextStep}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Certificate Uploads */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold mb-1">
                  Upload Certificates
                </h2>
                <p className="text-sm text-muted-foreground">
                  Upload certificates for each selected certification (PDF or
                  image)
                </p>
              </div>

              <div className="space-y-4">
                {selectedCerts.map(cert => (
                  <div key={cert} className="border rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-5 h-5 text-emerald-600" />
                      <span className="font-medium text-sm">{cert}</span>
                    </div>
                    {certFiles[cert] ? (
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          <span className="text-sm">
                            {certFiles[cert]!.name}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setCertFiles(prev => ({ ...prev, [cert]: null }))
                          }
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="border-2 border-dashed rounded-lg p-4 text-center">
                        <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                        <p className="text-sm font-medium mb-1">
                          Upload {cert} Certificate
                        </p>
                        <p className="text-xs text-muted-foreground mb-3">
                          PDF or image file, max 10MB
                        </p>
                        <Input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          id={`cert-upload-${cert}`}
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) {
                              if (file.size > 10 * 1024 * 1024) {
                                toast.error("File must be under 10MB");
                                return;
                              }
                              setCertFiles(prev => ({ ...prev, [cert]: file }));
                            }
                          }}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            document
                              .getElementById(`cert-upload-${cert}`)
                              ?.click()
                          }
                        >
                          Select File
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={prevStep}>
                  ← Back
                </Button>
                <Button
                  onClick={nextStep}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Government ID Upload */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold mb-1">Government ID</h2>
                <p className="text-sm text-muted-foreground">
                  Upload a clear photo of your passport, national ID, or
                  driver's license
                </p>
              </div>

              <div className="border-2 border-dashed rounded-xl p-8 text-center hover:border-emerald-500 transition-colors">
                {idFile ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-emerald-600" />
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
                        className="max-h-48 mx-auto rounded-lg"
                      />
                    )}
                  </div>
                ) : (
                  <div>
                    <Upload className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium mb-1">
                      Click to upload or drag & drop
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Passport / National ID / Driver's License
                    </p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="image/*,.pdf"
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

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={prevStep}>
                  ← Back
                </Button>
                <Button
                  onClick={nextStep}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 4: Selfie with ID */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold mb-1">Selfie with ID</h2>
                <p className="text-sm text-muted-foreground">
                  Take a selfie holding your ID next to your face
                </p>
              </div>

              <Alert>
                <Camera className="w-4 h-4" />
                <AlertDescription>
                  Show your face clearly next to your open ID document. Make
                  sure both your face and ID details are visible.
                </AlertDescription>
              </Alert>

              <div className="border-2 border-dashed rounded-xl p-8 text-center hover:border-emerald-500 transition-colors">
                {selfieFile ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 text-emerald-600" />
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
                        className="max-h-48 mx-auto rounded-lg"
                      />
                    )}
                  </div>
                ) : (
                  <div>
                    <Camera className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium mb-1">Upload selfie with ID</p>
                    <p className="text-sm text-muted-foreground">
                      Clear photo of you holding your ID
                    </p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="image/*"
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
                  <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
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
                    accept="image/*,.pdf"
                    onChange={e => handleFileChange(setProofFile, e)}
                  />
                )}
              </div>

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={prevStep}>
                  ← Back
                </Button>
                <Button
                  onClick={nextStep}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 5: Live Selfie Verification */}
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold mb-1">
                  Live Selfie Verification
                </h2>
                <p className="text-sm text-muted-foreground">
                  Take a live photo of yourself to confirm your identity
                </p>
              </div>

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
                  <p className="text-sm text-blue-700">{liveness.message}</p>

                  {!liveness.isActive && liveness.challengeProgress === 0 && (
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
                className={`relative border-2 rounded-2xl overflow-hidden bg-slate-50 min-h-[300px] sm:min-h-[420px] aspect-[3/4] sm:min-h-0 sm:aspect-video flex items-center justify-center transition-colors ${liveness.isLive ? "border-emerald-400" : "border-emerald-100"}`}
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
                        className="rounded-full w-12 h-12 bg-emerald-600 hover:bg-emerald-700 p-0 shadow-lg disabled:opacity-50"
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
                  Next <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 6: Review & Submit */}

          {/* Step 6: Review & Submit */}
          {step === 6 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold mb-1">Review & Submit</h2>
                <p className="text-sm text-muted-foreground">
                  Verify your information before submitting
                </p>
              </div>

              <div className="space-y-4">
                <div className="p-4 bg-emerald-50 rounded-lg">
                  <h3 className="font-semibold mb-2">Profile Information</h3>
                  <div className="space-y-1 text-sm">
                    {(form.country === "Kenya" || form.country === "KE") ? (
                      <>
                        <p>
                          <span className="text-muted-foreground">Daily Rate:</span>{" "}
                          KES {form.dailyRate || "Not set"}
                        </p>
                        <p>
                          <span className="text-muted-foreground">Monthly Rate:</span>{" "}
                          KES {form.monthlyRate || "Not set"}
                        </p>
                      </>
                    ) : (
                      <p>
                        <span className="text-muted-foreground">Hourly Rate:</span>{" "}
                        {form.currency} {form.hourlyRate}
                      </p>
                    )}
                    <p>
                      <span className="text-muted-foreground">Experience:</span>{" "}
                      {form.yearsExperience} years
                    </p>
                    <p>
                      <span className="text-muted-foreground">Location:</span>{" "}
                      {form.city}
                    </p>
                    <p>
                      <span className="text-muted-foreground">
                        Certifications:
                      </span>{" "}
                      {selectedCerts.join(", ") || "None"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Languages:</span>{" "}
                      {selectedLangs.join(", ")}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="font-semibold">Documents to be submitted:</h3>
                  {selectedCerts.map(cert => (
                    <div
                      key={cert}
                      className="flex items-center gap-3 p-3 bg-green-50 rounded-lg"
                    >
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-sm">
                        {cert} certificate uploaded
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-sm">Government ID uploaded</span>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-sm">Selfie with ID uploaded</span>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                    <span className="text-sm">Live selfie captured</span>
                  </div>
                  {proofFile && (
                    <div className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-sm">Proof of address uploaded</span>
                    </div>
                  )}
                </div>
              </div>

              <Alert>
                <AlertDescription>
                  By submitting, you confirm these documents are genuine and
                  belong to you. Review typically takes 24-48 hours. You'll be
                  notified once complete.
                </AlertDescription>
              </Alert>

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={prevStep}>
                  ← Back
                </Button>
                <Button
                  onClick={handleFinalSubmit}
                  disabled={
                    updateBabysitter.isPending ||
                    submitVerification.isPending ||
                    updateProfile.isPending
                  }
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  {updateBabysitter.isPending ||
                  submitVerification.isPending ||
                  updateProfile.isPending
                    ? "Submitting..."
                    : "Submit for Verification"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
