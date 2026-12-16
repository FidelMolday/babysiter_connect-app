import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowRight, Baby, MapPin, Phone, Users } from "lucide-react";

import LocationSearch from "@/components/LocationSearch";
import { useRegion } from "@/contexts/RegionContext";

export default function OnboardingParent() {
  const { user } = useAuth();
  const { region } = useRegion();
  const [, navigate] = useLocation();
  const [form, setForm] = useState({
    phone: "",
    address: "",
    city: "",
    zipCode: "",
    numberOfChildren: 1,
    childrenAges: "",
    locationLat: 0,
    locationLng: 0,
  });
  const utils = trpc.useUtils();
  const updateProfile = trpc.auth.updateProfile.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      toast.success("Profile saved! Welcome to BabySitter Connect.");
      navigate("/dashboard");
    },
    onError: err => toast.error(err.message),
  });
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.city) {
      toast.error("Please select your location");
      return;
    }
    updateProfile.mutate({
      ...form,
      appRole: "parent",
      onboardingCompleted: true,
    });
  };

  const handleLocationSelect = (lat: number, lng: number, label: string) => {
    setForm(f => ({
      ...f,
      locationLat: lat,
      locationLng: lng,
      city: label,
      address: label,
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
            <Baby className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold">Set Up Your Parent Profile</h1>
          <p className="text-muted-foreground mt-2">
            Help babysitters understand your family's needs
          </p>
        </div>
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <Label className="flex items-center gap-2 mb-1">
                <Phone className="w-4 h-4" />
                Phone Number
              </Label>
              <Input
                placeholder={region === "KE" ? "+254 7XX XXX XXX" : "+1 (555) 000-0000"}
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              />
            </div>

            <div>
              <Label className="flex items-center gap-2 mb-1">
                <MapPin className="w-4 h-4" />
                Your Location
              </Label>
              <LocationSearch
                value={form.city}
                onChange={val => setForm(f => ({ ...f, city: val }))}
                onLocationSelect={handleLocationSelect}
                placeholder="Enter city or suburb..."
              />
              <p className="text-[10px] text-muted-foreground mt-1">
                Precise location helps us find babysitters nearest to you.
              </p>
            </div>

            <div>
              <Label className="flex items-center gap-2 mb-1">
                <MapPin className="w-4 h-4" />
                ZIP Code (Optional)
              </Label>
              <Input
                placeholder={region === "KE" ? "00100" : "10001"}
                value={form.zipCode}
                onChange={e =>
                  setForm(f => ({ ...f, zipCode: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="flex items-center gap-2 mb-1">
                <Users className="w-4 h-4" />
                Number of Children
              </Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={form.numberOfChildren}
                onChange={e =>
                  setForm(f => ({
                    ...f,
                    numberOfChildren: parseInt(e.target.value) || 1,
                  }))
                }
              />
            </div>
            <div>
              <Label className="mb-1 block">
                Children's Ages (e.g. "3, 5, 8")
              </Label>
              <Input
                placeholder="3, 5, 8"
                value={form.childrenAges}
                onChange={e =>
                  setForm(f => ({ ...f, childrenAges: e.target.value }))
                }
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={updateProfile.isPending}
            >
              {updateProfile.isPending ? (
                "Saving..."
              ) : (
                <>
                  <span>Complete Setup</span>
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
