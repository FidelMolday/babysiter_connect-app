import { useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Search,
  Users,
  Shield,
  CheckCircle,
  Mail,
  ShieldCheck,
  ChevronRight,
  Star,
  StarOff,
} from "lucide-react";
import { useLocation } from "wouter";
import SEOHead from "@/components/SEOHead";

export default function AdminUsers() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [, navigate] = useLocation();
  const { data: users, isLoading } = trpc.admin.listUsers.useQuery({
    search: search || undefined,
    role: roleFilter !== "all" ? roleFilter : undefined,
  });
  const utils = trpc.useUtils();
  const suspendUser = trpc.admin.suspendUser.useMutation({
    onSuccess: () => {
      toast.success("User suspended");
      utils.admin.listUsers.invalidate();
    },
  });
  const unsuspendUser = trpc.admin.unsuspendUser.useMutation({
    onSuccess: () => {
      toast.success("User unsuspended");
      utils.admin.listUsers.invalidate();
    },
  });
  const verifyEmail = trpc.admin.verifyUserEmail.useMutation({
    onSuccess: () => {
      toast.success("Email verified!");
      utils.admin.listUsers.invalidate();
    },
  });
  const resendVerification = trpc.admin.resendUserVerification.useMutation({
    onSuccess: () => {
      toast.success("Verification email sent!");
    },
  });
  const toggleFeature = trpc.admin.toggleFeatureBabysitter.useMutation({
    onSuccess: () => {
      toast.success("Babysitter feature status updated!");
      utils.admin.listUsers.invalidate();
    },
  });

  const handleToggleFeature = (userId: number, currentlyFeatured: boolean) => {
    toggleFeature.mutate({ userId, featured: !currentlyFeatured });
  };

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-8">
        <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
          <Users className="w-6 h-6 text-primary" />
          User Management
        </h1>
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1 max-w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="w-full sm:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="parent">Parents</SelectItem>
              <SelectItem value="babysitter">Babysitters</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="h-16 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {users?.map((u: any) => (
                  <div
                    key={u.id}
                    className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => navigate(`/admin/users/${u.id}`)}
                  >
                    <Avatar className="w-10 h-10 flex-shrink-0">
                      <AvatarImage src={u.profilePhotoUrl ?? undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {u.name?.charAt(0) ?? "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-sm">{u.name}</span>
                        {u.role === "admin" && (
                          <Badge className="bg-purple-100 text-purple-800 text-xs">
                            Admin
                          </Badge>
                        )}
                        {u.isSuspended && (
                          <Badge className="bg-red-100 text-red-800 text-xs">
                            Suspended
                          </Badge>
                        )}
                        {u.isEmailVerified ? (
                          <Badge className="bg-emerald-100 text-emerald-800 text-xs flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            Verified
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 text-xs flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            Unverified
                          </Badge>
                        )}
                        {u.babysitterProfile?.isFeatured && (
                          <Badge className="bg-yellow-100 text-yellow-800 text-xs flex items-center gap-1">
                            <Star className="w-3 h-3 fill-yellow-600" />
                            Featured
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm text-muted-foreground truncate">
                        {u.email} • {u.appRole ?? "—"} • Joined{" "}
                        {new Date(u.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div
                      className="flex gap-1.5 sm:gap-2 flex-shrink-0"
                      onClick={e => e.stopPropagation()}
                    >
                      {!u.isEmailVerified && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-emerald-600 min-w-9 min-h-9 sm:min-w-0 sm:min-h-0"
                          onClick={() => verifyEmail.mutate({ userId: u.id })}
                        >
                          <ShieldCheck className="w-4 h-4" />
                        </Button>
                      )}
                      {!u.isEmailVerified && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-w-9 min-h-9 sm:min-w-0 sm:min-h-0"
                          onClick={() =>
                            resendVerification.mutate({ userId: u.id })
                          }
                        >
                          <Mail className="w-4 h-4" />
                        </Button>
                      )}
                      {u.appRole === "babysitter" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className={`min-w-9 min-h-9 sm:min-w-0 sm:min-h-0 ${u.babysitterProfile?.isFeatured ? "text-yellow-600" : "text-gray-600"}`}
                          onClick={() =>
                            handleToggleFeature(
                              u.id,
                              u.babysitterProfile?.isFeatured || false
                            )
                          }
                        >
                          {u.babysitterProfile?.isFeatured ? (
                            <StarOff className="w-4 h-4" />
                          ) : (
                            <Star className="w-4 h-4" />
                          )}
                        </Button>
                      )}
                      {u.isSuspended ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-emerald-600 text-xs whitespace-nowrap min-h-9 sm:min-h-8"
                          onClick={() => unsuspendUser.mutate({ userId: u.id })}
                        >
                          Unsuspend
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 border-red-200 hover:bg-red-50 text-xs whitespace-nowrap min-h-9 sm:min-h-8"
                          onClick={() => suspendUser.mutate({ userId: u.id })}
                        >
                          Suspend
                        </Button>
                      )}
                      <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    </div>
                  </div>
                ))}
                {(!users || users.length === 0) && (
                  <div className="p-8 text-center text-muted-foreground">
                    No users found
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
