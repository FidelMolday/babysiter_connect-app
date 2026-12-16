import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { CheckCircle, Heart, MapPin, Star, Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { detectUserCurrency, getExchangeRate } from "@/lib/currency";

export default function Favorites() {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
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
  const { data: favorites, isLoading } = trpc.favorites.list.useQuery(
    undefined,
    { enabled: isAuthenticated }
  );
  const utils = trpc.useUtils();
  const removeFav = trpc.favorites.remove.useMutation({
    onSuccess: () => {
      toast.success("Removed from favorites");
      utils.favorites.list.invalidate();
    },
  });

  return (
    <DashboardLayout>
      <div className="container py-8 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Heart className="w-6 h-6 text-red-500 fill-red-500" />
            Saved Babysitters
          </h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/search")}
          >
            Browse More
          </Button>
        </div>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : !favorites || favorites.length === 0 ? (
          <div className="text-center py-20">
            <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No saved babysitters</h3>
            <p className="text-muted-foreground mb-6">
              Save babysitters you like to quickly find them later.
            </p>
            <Button onClick={() => navigate("/search")}>
              Browse Babysitters
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {favorites.map(fav => {
              const isVerified = fav.profile?.verificationStatus === "verified";
              const rating = Number(fav.profile?.averageRating ?? 0);
              return (
                <Card
                  key={fav.id}
                  className="hover:shadow-md transition-shadow"
                >
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <Avatar className="w-14 h-14">
                          <AvatarImage
                            src={fav.user?.profilePhotoUrl ?? undefined}
                          />
                          <AvatarFallback className="bg-primary/10 text-primary font-bold">
                            {fav.user?.name?.charAt(0) ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                        {isVerified && (
                          <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center border-2 border-white">
                            <CheckCircle className="w-3 h-3 text-white fill-white" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">
                            {fav.user?.name}
                          </span>
                          {isVerified && (
                            <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200">
                              Verified
                            </Badge>
                          )}
                        </div>
                        {fav.profile?.city && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {fav.profile.city}
                          </p>
                        )}
                        {rating > 0 && (
                          <div className="flex items-center gap-1 mt-1">
                            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                            <span className="text-sm font-medium">
                              {rating.toFixed(1)}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        <div className="font-bold text-primary whitespace-nowrap">
                          {formatPrice(
                            fav.profile?.hourlyRate ?? 0,
                            viewerCurrency,
                            true,
                            exchangeRate
                          )}
                          /hr
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="min-h-10 sm:min-h-8"
                            onClick={() =>
                              navigate(`/babysitter/${fav.babysitterId}`)
                            }
                          >
                            View
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-500 hover:bg-red-50 min-h-10 sm:min-h-8 min-w-10 sm:min-w-8"
                            onClick={() =>
                              removeFav.mutate({
                                babysitterId: fav.babysitterId,
                              })
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
