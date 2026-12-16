import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Camera, Save, User, MapPin, Mail, Trash2 } from "lucide-react";
import LocationSearch from "@/components/LocationSearch";
import { geocodeAddress } from "@/lib/geocoding";

export default function ParentSettings() {
  const { user } = useAuth();

  // Helper to safely parse coordinates
  const parseCoord = (val: any): number | undefined => {
    if (val == null || val === "") return undefined;
    const num = Number(val);
    return Number.isNaN(num) ? undefined : num;
  };

  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    zipCode: "",
    address: "",
    locationLat: undefined as number | undefined,
    locationLng: undefined as number | undefined,
  });
  const [showEmailUpdate, setShowEmailUpdate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const utils = trpc.useUtils();
  useEffect(() => {
    if (user) {
      const lat = parseCoord(user.locationLat);
      const lng = parseCoord(user.locationLng);

      setForm({
        name: user.name ?? "",
        phone: user.phone ?? "",
        city: user.city ?? "",
        zipCode: user.zipCode ?? "",
        address: user.address ?? "",
        locationLat: lat,
        locationLng: lng,
      });
    }
  }, [user]);
  const updateProfile = trpc.auth.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile updated!");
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

  const [, navigate] = useLocation();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const deleteAccount = trpc.auth.deleteAccount.useMutation({
    onSuccess: () => {
      toast.success("Your account has been deleted.");
      localStorage.clear();
      navigate("/login");
    },
    onError: err => {
      toast.error(err.message);
      setDeletePassword("");
    },
  });

  const handleLocationSelect = (lat: number, lng: number, label: string) => {
    setForm(f => ({
      ...f,
      locationLat: lat,
      locationLng: lng,
      city: label,
      address: label,
    }));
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

  return (
    <DashboardLayout role="parent">
      <div className="container py-6 sm:py-8 px-4 sm:px-6 max-w-2xl">
        <h1 className="text-xl sm:text-2xl font-bold mb-4 sm:mb-6 flex items-center gap-2">
          <User className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
          Profile Settings
        </h1>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile Photo</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4 sm:gap-6">
                <Avatar className="w-16 h-16 sm:w-20 sm:h-20">
                  <AvatarImage src={user?.profilePhotoUrl ?? undefined} />
                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-xl sm:text-2xl">
                    {user?.name?.charAt(0) ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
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

          <Card>
            <CardHeader>
              <CardTitle className="text-base sm:text-lg">
                Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 sm:space-y-4">
                <div>
                  <Label>Full Name</Label>
                  <Input
                    value={form.name}
                    onChange={e =>
                      setForm(f => ({ ...f, name: e.target.value }))
                    }
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label>Email</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Input
                      value={user?.email ?? ""}
                      disabled
                      className="bg-muted flex-1"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowEmailUpdate(!showEmailUpdate)}
                      className="px-3"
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
                          className="w-full"
                        />
                      </div>
                      <div>
                        <Label>Confirm Password</Label>
                        <Input
                          type="password"
                          value={confirmPassword}
                          onChange={e => setConfirmPassword(e.target.value)}
                          placeholder="Your password"
                          className="w-full"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            updateEmail.mutate({
                              newEmail,
                              password: confirmPassword,
                            })
                          }
                          disabled={updateEmail.isPending}
                          className="w-full sm:w-auto"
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
                          className="w-full sm:w-auto"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <Label>Phone</Label>
                  <Input
                    value={form.phone}
                    onChange={e =>
                      setForm(f => ({ ...f, phone: e.target.value }))
                    }
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label className="flex items-center gap-2 mb-1">
                    <MapPin className="w-4 h-4" />
                    City / Location
                  </Label>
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
                  <Label>ZIP Code (Optional)</Label>
                  <Input
                    value={form.zipCode}
                    onChange={e =>
                      setForm(f => ({ ...f, zipCode: e.target.value }))
                    }
                    className="mt-1"
                  />
                </div>

                <Button
                  onClick={() => {
                    // Clean form data before sending
                    const cleanedForm = { ...form };

                    if (
                      cleanedForm.locationLat == null ||
                      Number.isNaN(cleanedForm.locationLat)
                    ) {
                      cleanedForm.locationLat = undefined;
                    }
                    if (
                      cleanedForm.locationLng == null ||
                      Number.isNaN(cleanedForm.locationLng)
                    ) {
                      cleanedForm.locationLng = undefined;
                    }

                    updateProfile.mutate(cleanedForm);
                  }}
                  disabled={updateProfile.isPending}
                  className="gap-2 w-full sm:w-auto"
                >
                  <Save className="w-4 h-4" />
                  {updateProfile.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Delete Account */}
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-600">
                <Trash2 className="w-5 h-5" />
                Danger Zone
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Permanently delete your account and all personal data. Your
                past bookings and reviews will be anonymized but remain visible
                to other users.
              </p>
              <Button
                variant="destructive"
                size="sm"
                className="gap-2"
                onClick={() => {
                  setDeletePassword("");
                  setDeleteDialogOpen(true);
                }}
              >
                <Trash2 className="w-4 h-4" />
                Delete My Account
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This action is permanent. Your profile will be removed, you won't
              be able to log in, and this cannot be undone. Your past bookings
              and reviews will be anonymized to maintain records for other users.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {user?.passwordHash && (
            <div className="px-6 pb-2">
              <Label htmlFor="delete-password">Enter your password to confirm</Label>
              <Input
                id="delete-password"
                type="password"
                value={deletePassword}
                onChange={e => setDeletePassword(e.target.value)}
                className="mt-1"
                placeholder="Your password"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={
                deleteAccount.isPending ||
                (!!user?.passwordHash && !deletePassword)
              }
              onClick={() => {
                if (user?.passwordHash && !deletePassword) return;
                deleteAccount.mutate({
                  password: deletePassword || undefined,
                });
              }}
            >
              {deleteAccount.isPending ? "Deleting..." : "Delete My Account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
