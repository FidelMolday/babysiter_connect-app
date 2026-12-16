import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { geocodeAddress } from "@/lib/geocoding";
import {
  Camera,
  Save,
  Shield,
  Upload,
  CheckCircle,
  Clock,
  Mail,
  FileText,
  Plus,
  Trash2,
  ExternalLink,
  X,
  Banknote,
} from "lucide-react";
import LocationSearch from "@/components/LocationSearch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  detectUserCurrency,
  getExchangeRate,
  getCurrencySymbol,
} from "@/lib/currency";
import BabysitterPayoutGuide from "@/components/BabysitterPayoutGuide";
import SEOHead from "@/components/SEOHead";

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
  "German",
  "Italian",
];
const SERVICE_OPTIONS = [
  "Newborn Care",
  "Toddler Care",
  "School-Age Care",
  "Overnight Care",
  "Homework Help",
  "Meal Preparation",
  "Light Housekeeping",
  "Pet Care",
];

export default function BabysitterProfileEdit() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [form, setForm] = useState({
    bio: "",
    hourlyRate: "",
    dailyRate: "",
    monthlyRate: "",
    yearsExperience: 0,
    city: "",
    zipCode: "",
    specialNeedsExperience: false,
    locationLat: undefined as number | undefined,
    locationLng: undefined as number | undefined,
    country: "US",
    payoutMethod: "stripe_connect",
    payoutDetails: "",
    dateOfBirth: "",
  });
  const [selectedLangs, setSelectedLangs] = useState<string[]>([]);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [viewerCurrency, setViewerCurrency] = useState("USD");
  const [exchangeRate, setExchangeRate] = useState(130);

  useEffect(() => {
    detectUserCurrency()
      .then(setViewerCurrency)
      .catch(() => {});
    getExchangeRate()
      .then(setExchangeRate)
      .catch(() => {});
  }, []);

  const [name, setName] = useState("");
  const [showEmailUpdate, setShowEmailUpdate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [showPayoutGuide, setShowPayoutGuide] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");

  // Add Certification Form State
  const [isAddCertOpen, setIsAddCertOpen] = useState(false);
  const [newCert, setNewCert] = useState({
    name: "",
    issuedBy: "",
    file: null as File | null,
  });

  const { data: profileData } = trpc.babysitters.myProfile.useQuery();
  const profile = profileData?.profile as any;
  const certifications = (profileData?.certifications as any[]) ?? [];
  const utils = trpc.useUtils();
  const setupPayouts = trpc.payments.getConnectOnboardingLink.useMutation({
    onSuccess: data => {
      if (data.url) window.location.href = data.url;
    },
    onError: err => toast.error(err.message),
  });

  useEffect(() => {
    if (profile) {
      setForm({
        bio: profile.bio ?? "",
        hourlyRate: String(profile.hourlyRate ?? ""),
        dailyRate: String(profile.dailyRate ?? ""),
        monthlyRate: String(profile.monthlyRate ?? ""),
        yearsExperience: profile.yearsExperience ?? 0,
        city: profile.city ?? "",
        zipCode: profile.zipCode ?? "",
        specialNeedsExperience:
          profile.specialNeedsExperience === true ||
          profile.specialNeedsExperience === 1,
        locationLat:
          profile.locationLat != null ? Number(profile.locationLat) : undefined,
        locationLng:
          profile.locationLng != null ? Number(profile.locationLng) : undefined,
        country: profile.country ?? "US",
        payoutMethod: profile.payoutMethod ?? "stripe_connect",
        payoutDetails: "",
        dateOfBirth: profile.dateOfBirth ?? "",
      });
      if (
        ["manual", "mpesa"].includes(profile.payoutMethod) &&
        profile.payoutDetails
      ) {
        // payoutDetails is stored for backward compatibility
        // mpesaPhone column is the single source of truth for verification
      }
      try {
        setSelectedLangs(JSON.parse(profile.languages ?? "[]"));
      } catch {
        // Invalid JSON, keep default
      }
      try {
        setSelectedServices(JSON.parse(profile.servicesOffered ?? "[]"));
      } catch {
        // Invalid JSON, keep default
      }
    }
    if (user) setName(user.name ?? "");
  }, [profile, user]);

  // Ensure Kenyan profiles never show hourly rate
  useEffect(() => {
    if (profile) {
      const isKenya = form.country === "Kenya" || form.country === "KE";
      if (isKenya) {
        setForm(f => ({ ...f, hourlyRate: "" }));
      }
    }
  }, [profile?.id]);

  const updateProfile = trpc.babysitters.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile updated!");
      utils.babysitters.myProfile.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const addCertMutation = trpc.babysitters.addCertification.useMutation({
    onSuccess: () => {
      toast.success("Certification added!");
      setIsAddCertOpen(false);
      setNewCert({ name: "", issuedBy: "", file: null });
      utils.babysitters.myProfile.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const removeCertMutation = trpc.babysitters.removeCertification.useMutation({
    onSuccess: () => {
      toast.success("Certification removed");
      utils.babysitters.myProfile.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const updateUser = trpc.auth.updateProfile.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });
  const updateEmail = trpc.auth.updateEmail.useMutation({
    onSuccess: () => {
      toast.success("Verification email sent to new address!");
      setShowEmailUpdate(false);
      setNewEmail("");
      setConfirmPassword("");
      utils.auth.me.invalidate();
    },
    onError: err => toast.error(err.message),
  });
  const uploadPhoto = trpc.auth.uploadPhoto.useMutation({
    onSuccess: () => {
      toast.success("Photo updated!");
      utils.auth.me.refetch();
    },
    onError: err => toast.error(err.message),
  });

  const handleSave = async () => {
    const data: Record<string, unknown> = {
      ...form,
      languages: JSON.stringify(selectedLangs),
      servicesOffered: JSON.stringify(selectedServices),
    };

    // Geocode city to get coordinates if not already set
    if (form.city && (data.locationLat == null || data.locationLng == null)) {
      toast.loading("Getting location coordinates...", { id: "geocode" });
      const result = await geocodeAddress(form.city);
      if (result) {
        data.locationLat = result.lat;
        data.locationLng = result.lng;
        setForm(f => ({
          ...f,
          locationLat: result.lat,
          locationLng: result.lng,
        }));
        toast.success("Location coordinates updated!", { id: "geocode" });
      } else {
        toast.error("Could not find coordinates for this city", {
          id: "geocode",
        });
      }
    }

    // For Kenyan profiles: never send hourlyRate
    const isKenya = data.country === "Kenya" || data.country === "KE";
    if (isKenya) {
      delete data.hourlyRate;
    } else {
      if (!data.hourlyRate) delete data.hourlyRate;
    }
    if (!data.dailyRate) delete data.dailyRate;
    if (!data.monthlyRate) delete data.monthlyRate;
    if (!data.dateOfBirth) delete data.dateOfBirth;
    if (!data.zipCode) delete data.zipCode;
    if (data.locationLat == null || isNaN(data.locationLat as number))
      delete data.locationLat;
    if (data.locationLng == null || isNaN(data.locationLng as number))
      delete data.locationLng;

    if (data.country === "Kenya") {
      if (data.payoutMethod === "bank_transfer") {
        data.payoutMethod = "bank_transfer";
        data.payoutDetails = null; // Stripe Connect handles bank details
      } else {
        data.payoutMethod = "mpesa";
        data.payoutDetails = null; // phone stored in mpesaPhone column via verify flow
      }
    } else {
      data.payoutMethod = "stripe_connect";
      data.payoutDetails = null;
    }

    try {
      await updateProfile.mutateAsync(data as any);
      if (name !== user?.name) await updateUser.mutateAsync({ name });
      return true;
    } catch (err) {
      return false;
    }
  };

  const autoSavePayout = (country: string, payoutMethod: string) => {
    if (!profile || !profile.id) return;
    const data: Record<string, any> = { country };
    if (country === "Kenya") {
      data.payoutMethod = payoutMethod;
      data.payoutDetails = null; // phone stored in mpesaPhone column via verify flow
    } else {
      data.payoutMethod = "stripe_connect";
      data.payoutDetails = null;
    }
    updateProfile.mutate(data as any);
  };

  const handleConnectStripe = async () => {
    // Check if there are unsaved changes
    const hasChanges =
      !profile ||
      form.country !== profile.country ||
      form.bio !== profile.bio ||
      form.city !== profile.city ||
      form.hourlyRate !== String(profile.hourlyRate ?? "") ||
      name !== user?.name;

    if (hasChanges) {
      toast.info("Saving your profile changes before connecting to Stripe...");
      const success = await handleSave();
      if (!success) return; // Don't proceed if save failed
    }

    setupPayouts.mutate();
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadPhoto.mutate({ base64, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  const handleAddCert = async () => {
    if (!newCert.name || !newCert.file) {
      toast.error("Please provide both a name and a certificate file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      addCertMutation.mutate({
        name: newCert.name,
        issuedBy: newCert.issuedBy,
        base64,
        mimeType: newCert.file!.type,
        fileName: newCert.file!.name,
      });
    };
    reader.readAsDataURL(newCert.file);
  };

  const toggle = (
    arr: string[],
    setArr: (v: string[]) => void,
    val: string
  ) => {
    setArr(arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val]);
  };

  const isVerified = profile?.verificationStatus === "verified";
  const isPending = profile?.verificationStatus === "pending";

  const handleLocationSelect = (lat: number, lng: number, label: string) => {
    setForm(f => ({ ...f, locationLat: lat, locationLng: lng, city: label }));
  };

  return (
    <DashboardLayout role="babysitter">
      <SEOHead noindex />
      <div className="container py-8 max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Edit Profile</h1>
          <Button
            onClick={handleSave}
            disabled={updateProfile.isPending}
            className="gap-2"
          >
            <Save className="w-4 h-4" />
            {updateProfile.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>

        <div className="space-y-6">
          {/* Photo */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profile Photo</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6">
                <Avatar className="w-20 h-20">
                  <AvatarImage src={user?.profilePhotoUrl ?? undefined} />
                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-2xl">
                    {user?.name?.charAt(0) ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <label htmlFor="photo" className="cursor-pointer">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      asChild
                    >
                      <span>
                        <Camera className="w-4 h-4" />
                        {uploadPhoto.isPending
                          ? "Uploading..."
                          : "Change Photo"}
                      </span>
                    </Button>
                  </label>
                  <input
                    id="photo"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                  <p className="text-xs text-muted-foreground mt-2">
                    JPG, PNG up to 10MB
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Basic Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Full Name</Label>
                <Input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Email</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input
                    value={user?.email ?? ""}
                    disabled
                    className="bg-muted"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowEmailUpdate(!showEmailUpdate)}
                  >
                    <Mail className="w-4 h-4" />
                  </Button>
                </div>
                {showEmailUpdate && (
                  <div className="mt-3 p-4 bg-muted/50 rounded-lg space-y-3">
                    <div>
                      <Label>New Email</Label>
                      <Input
                        type="email"
                        value={newEmail}
                        onChange={e => setNewEmail(e.target.value)}
                        placeholder="new@email.com"
                      />
                    </div>
                    <div>
                      <Label>Confirm Password</Label>
                      <Input
                        type="password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Your password"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          updateEmail.mutate({
                            newEmail,
                            password: confirmPassword,
                          })
                        }
                        disabled={updateEmail.isPending}
                      >
                        {updateEmail.isPending
                          ? "Sending..."
                          : "Send Verification"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setShowEmailUpdate(false);
                          setNewEmail("");
                          setConfirmPassword("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <Label>About You</Label>
                <Textarea
                  value={form.bio}
                  onChange={e => setForm(f => ({ ...f, bio: e.target.value }))}
                  rows={4}
                  maxLength={2000}
                  className="mt-1 resize-none"
                  placeholder="Tell families about your experience..."
                />
                <p className="text-xs text-muted-foreground text-right mt-1">
                  {form.bio.length}/2000
                </p>
              </div>
              <div className={`grid grid-cols-1 gap-3 sm:gap-4 ${
                form.country === "Kenya" || form.country === "KE"
                  ? "sm:grid-cols-2"
                  : "sm:grid-cols-3"
              }`}>
                {(form.country !== "Kenya" && form.country !== "KE") && (
                  <div>
                    <Label>
                      Hourly Rate (
                      {getCurrencySymbol(
                        form.country === "Kenya" ? "KES" : "USD"
                      )}
                      )
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.50"
                      value={form.hourlyRate}
                      onChange={e =>
                        setForm(f => ({ ...f, hourlyRate: e.target.value }))
                      }
                      className="mt-1"
                      placeholder="e.g. 25"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Per hour</p>
                  </div>
                )}
                <div>
                  <Label>
                    Daily Rate (
                    {getCurrencySymbol(
                      form.country === "Kenya" ? "KES" : "USD"
                    )}
                    )
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={form.country === "Kenya" ? 500 : undefined}
                    step="1"
                    value={form.dailyRate}
                    onChange={e => {
                      const val = e.target.value;
                      if (val !== "" && (form.country === "Kenya" || form.country === "KE") && Number(val) > 500) {
                        toast.error("Maximum daily rate is KES 500");
                        return;
                      }
                      setForm(f => ({ ...f, dailyRate: val }));
                    }}
                    className="mt-1"
                    placeholder={
                      form.country === "Kenya" ? "e.g. 500" : "e.g. 150"
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {form.country === "Kenya" ? "Max KES 500 per day (8-10 hrs)" : "Full day (8-10 hrs)"}
                  </p>
                </div>
                <div>
                  <Label>
                    Monthly Rate (
                    {getCurrencySymbol(
                      form.country === "Kenya" ? "KES" : "USD"
                    )}
                    )
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={form.country === "Kenya" ? 15000 : undefined}
                    step="10"
                    value={form.monthlyRate}
                    onChange={e => {
                      const val = e.target.value;
                      if (val !== "" && (form.country === "Kenya" || form.country === "KE") && Number(val) > 15000) {
                        toast.error("Maximum monthly rate is KES 15,000");
                        return;
                      }
                      setForm(f => ({ ...f, monthlyRate: val }));
                    }}
                    className="mt-1"
                    placeholder={
                      form.country === "Kenya" ? "e.g. 15000" : "e.g. 3000"
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {form.country === "Kenya" ? "Max KES 15,000 per month" : "Prorated by days worked"}
                  </p>
                </div>
                {(form.country === "Kenya" || form.country === "KE") && (
                  <div className="col-span-full">
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      Hourly bookings are not available in Kenya. You offer daily and monthly services only.
                    </p>
                  </div>
                )}
              </div>
              <div>
                <Label>Years Experience</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.yearsExperience}
                  onChange={e =>
                    setForm(f => ({
                      ...f,
                      yearsExperience: parseInt(e.target.value) || 0,
                    }))
                  }
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Date of Birth</Label>
                <Input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={e =>
                    setForm(f => ({ ...f, dateOfBirth: e.target.value }))
                  }
                  max={new Date().toISOString().split("T")[0]}
                  className="mt-1"
                />
              </div>
              <div className="space-y-4">
                <div>
                  <Label>City / Base Location</Label>
                  <LocationSearch
                    value={form.city}
                    onChange={val => setForm(f => ({ ...f, city: val }))}
                    onLocationSelect={handleLocationSelect}
                    placeholder="Enter city or suburb..."
                    biasLat={form.locationLat}
                    biasLng={form.locationLng}
                  />
                </div>
                <div>
                  <Label>ZIP Code</Label>
                  <Input
                    value={form.zipCode}
                    onChange={e =>
                      setForm(f => ({ ...f, zipCode: e.target.value }))
                    }
                    className="mt-1"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Country & Payout */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Location & Payout</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Country</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 mt-1"
                  value={form.country}
                  onChange={e => {
                    const country = e.target.value;
                    const switchingToKES = country === "Kenya";
                    const switchingFromKES =
                      form.country === "Kenya" && country !== "Kenya";
                    const rate = exchangeRate;
                    const payoutMethod = switchingToKES
                      ? "mpesa"
                      : "stripe_connect";
                    setForm(f => ({
                      ...f,
                      country,
                      payoutMethod,
                      hourlyRate:
                        switchingToKES
                          ? ""
                          : switchingFromKES && f.hourlyRate
                            ? String(
                                Math.round(
                                  (Number(f.hourlyRate) / rate) * 100
                                ) / 100
                              )
                            : f.hourlyRate,
                      dailyRate:
                        switchingToKES && f.dailyRate
                          ? String(Math.round(Number(f.dailyRate) * rate))
                          : switchingFromKES && f.dailyRate
                            ? String(
                                Math.round((Number(f.dailyRate) / rate) * 100) /
                                  100
                              )
                            : f.dailyRate,
                      monthlyRate:
                        switchingToKES && f.monthlyRate
                          ? String(Math.round(Number(f.monthlyRate) * rate))
                          : switchingFromKES && f.monthlyRate
                            ? String(
                                Math.round(
                                  (Number(f.monthlyRate) / rate) * 100
                                ) / 100
                              )
                            : f.monthlyRate,
                    }));
                    if (country !== (profile?.country ?? "US"))
                      autoSavePayout(country, payoutMethod);
                  }}
                >
                  <option value="US">United States</option>
                  <option value="Kenya">Kenya</option>
                </select>
              </div>

              {form.country === "Kenya" ? (
                <div className="space-y-4">
                  <div>
                    <Label>Payout Method</Label>
                    <div className="flex gap-4 mt-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="kenyaPayoutMethod"
                          value="mpesa"
                          checked={
                            form.payoutMethod === "mpesa" ||
                            form.payoutMethod === "manual"
                          }
                          onChange={() => {
                            setForm(f => ({ ...f, payoutMethod: "mpesa" }));
                            if (form.payoutMethod !== "mpesa")
                              autoSavePayout("Kenya", "mpesa");
                          }}
                          className="accent-primary"
                        />
                        <span className="text-sm">M-Pesa</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="kenyaPayoutMethod"
                          value="bank_transfer"
                          checked={form.payoutMethod === "bank_transfer"}
                          onChange={() => {
                            setForm(f => ({
                              ...f,
                              payoutMethod: "bank_transfer",
                            }));
                            if (form.payoutMethod !== "bank_transfer")
                              autoSavePayout("Kenya", "bank_transfer");
                          }}
                          className="accent-primary"
                        />
                        <span className="text-sm">Bank Transfer</span>
                      </label>
                    </div>
                  </div>

                  {form.payoutMethod === "bank_transfer" ? (
                    <div>
                      <Label>Payout Method</Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        Payouts are sent via Stripe Connect to your connected
                        bank account.
                      </p>
                      {profile?.stripeConnectEnabled ? (
                        <Badge className="mt-2 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                          Stripe Connected
                        </Badge>
                      ) : (
                        <div className="mt-2 space-y-2">
                          <Badge
                            variant="outline"
                            className="text-amber-700 border-amber-300"
                          >
                            Not Connected
                          </Badge>
                          <p className="text-xs text-muted-foreground">
                            Connect a Stripe account to receive payouts.
                          </p>
                          <Button
                            size="sm"
                            onClick={() => setShowPayoutGuide(true)}
                            disabled={
                              setupPayouts.isPending || updateProfile.isPending
                            }
                          >
                            {setupPayouts.isPending || updateProfile.isPending
                              ? "Connecting..."
                              : "Connect Stripe Account"}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <Label>M-Pesa Phone Number</Label>
                      <div className="mt-1 flex items-center gap-3">
                        <span className="text-sm font-medium">
                          {profile?.mpesaPhone ?? "Not set"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        {profile?.mpesaVerified ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                            <CheckCircle className="w-3 h-3 mr-1" /> Verified
                          </Badge>
                        ) : profile?.mpesaPhone ? (
                          <>
                            <Badge
                              variant="outline"
                              className="text-amber-700 border-amber-300"
                            >
                              Not Verified
                            </Badge>
                            <Button
                              variant="link"
                              size="sm"
                              className="p-0 h-auto text-primary"
                              onClick={() =>
                                navigate(
                                  "/babysitter-dashboard/payout-settings?phone=" +
                                    encodeURIComponent(profile.mpesaPhone)
                                )
                              }
                            >
                              Verify Now
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="link"
                            size="sm"
                            className="p-0 h-auto text-primary"
                            onClick={() =>
                              navigate("/babysitter-dashboard/payout-settings")
                            }
                          >
                            Set Up M-Pesa
                          </Button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        You'll receive payouts via M-Pesa to this number.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <Label>Payout Method</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    Payouts are sent via Stripe Connect to your connected bank
                    account.
                  </p>
                  {profile?.stripeConnectEnabled ? (
                    <Badge className="mt-2 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                      Stripe Connected
                    </Badge>
                  ) : (
                    <div className="mt-2">
                      <Badge
                        variant="outline"
                        className="text-amber-700 border-amber-300"
                      >
                        Not Connected
                      </Badge>
                      <p className="text-xs text-muted-foreground mt-1">
                        Connect a Stripe account to receive payouts.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Certifications Management */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">Certifications</CardTitle>
              <Dialog open={isAddCertOpen} onOpenChange={setIsAddCertOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2">
                    <Plus className="w-4 h-4" /> Add New
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Certification</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="cert-name">Certification Name</Label>
                      <Input
                        id="cert-name"
                        placeholder="e.g. CPR Certified"
                        value={newCert.name}
                        onChange={e =>
                          setNewCert(c => ({ ...c, name: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="cert-issuer">Issued By (Optional)</Label>
                      <Input
                        id="cert-issuer"
                        placeholder="e.g. Red Cross"
                        value={newCert.issuedBy}
                        onChange={e =>
                          setNewCert(c => ({ ...c, issuedBy: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Certificate Document (Mandatory)</Label>
                      <div className="border-2 border-dashed rounded-lg p-4 text-center">
                        {newCert.file ? (
                          <div className="flex items-center justify-between p-2 bg-muted rounded-md">
                            <span className="text-sm truncate max-w-[200px]">
                              {newCert.file.name}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setNewCert(c => ({ ...c, file: null }))
                              }
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                            <p className="text-xs text-muted-foreground mb-2">
                              PDF or Image up to 10MB
                            </p>
                            <Input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              className="hidden"
                              id="cert-file-upload"
                              onChange={e =>
                                setNewCert(c => ({
                                  ...c,
                                  file: e.target.files?.[0] ?? null,
                                }))
                              }
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                document
                                  .getElementById("cert-file-upload")
                                  ?.click()
                              }
                            >
                              Select File
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setIsAddCertOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleAddCert}
                      disabled={addCertMutation.isPending}
                    >
                      {addCertMutation.isPending
                        ? "Adding..."
                        : "Add Certification"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {certifications.length > 0 ? (
                <div className="space-y-3">
                  {certifications.map(cert => (
                    <div
                      key={cert.id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <FileText className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{cert.name}</p>
                          {cert.issuedBy && (
                            <p className="text-xs text-muted-foreground">
                              Issued by {cert.issuedBy}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {cert.documentUrl && (
                          <Button variant="ghost" size="sm" asChild>
                            <a
                              href={cert.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => {
                            if (
                              window.confirm(
                                "Are you sure you want to remove this certification?"
                              )
                            ) {
                              removeCertMutation.mutate({ id: cert.id });
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 border-2 border-dashed rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    No certificates uploaded yet.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Languages */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Languages</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                {LANG_OPTIONS.map(lang => (
                  <div key={lang} className="flex items-center gap-2">
                    <Checkbox
                      id={`lang-${lang}`}
                      checked={selectedLangs.includes(lang)}
                      onCheckedChange={() =>
                        toggle(selectedLangs, setSelectedLangs, lang)
                      }
                    />
                    <label
                      htmlFor={`lang-${lang}`}
                      className="text-sm cursor-pointer"
                    >
                      {lang}
                    </label>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Services */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Services Offered</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                {SERVICE_OPTIONS.map(service => (
                  <div key={service} className="flex items-center gap-2">
                    <Checkbox
                      id={`service-${service}`}
                      checked={selectedServices.includes(service)}
                      onCheckedChange={() =>
                        toggle(selectedServices, setSelectedServices, service)
                      }
                    />
                    <label
                      htmlFor={`service-${service}`}
                      className="text-sm cursor-pointer"
                    >
                      {service}
                    </label>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Verification Status */}
          {profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Verification Status</CardTitle>
              </CardHeader>
              <CardContent>
                {isVerified ? (
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle className="w-5 h-5" />
                    <div>
                      <p className="font-medium">Verified</p>
                      <p className="text-sm text-muted-foreground">
                        Your identity has been verified. You can accept
                        bookings.
                      </p>
                    </div>
                  </div>
                ) : isPending ? (
                  <div className="flex items-center gap-2 text-amber-700">
                    <Clock className="w-5 h-5" />
                    <div>
                      <p className="font-medium">Verification Pending</p>
                      <p className="text-sm text-muted-foreground">
                        Documents submitted, waiting for admin review.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Not Verified</p>
                      <p className="text-sm text-muted-foreground mb-3">
                        Verify your identity to accept bookings.
                      </p>
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate("/babysitter-dashboard/verification")
                        }
                      >
                        Start Verification
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={showPayoutGuide} onOpenChange={setShowPayoutGuide}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="sr-only">Payout Setup Guide</DialogTitle>
          </DialogHeader>
          <BabysitterPayoutGuide
            onContinue={() => {
              setShowPayoutGuide(false);
              handleConnectStripe();
            }}
            onBack={() => setShowPayoutGuide(false)}
            loading={setupPayouts.isPending || updateProfile.isPending}
          />
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
