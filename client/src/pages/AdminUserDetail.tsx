import { useParams, useLocation } from "wouter";
import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Shield,
  ShieldCheck,
  User,
  Calendar,
  DollarSign,
  FileText,
  Image,
  ExternalLink,
} from "lucide-react";
import { formatPrice } from "@/lib/utils";
import SEOHead from "@/components/SEOHead";

export default function AdminUserDetail() {
  const { userId } = useParams<{ userId: string }>();
  const [, navigate] = useLocation();
  const { user: currentUser } = useAuth();
  const uid = parseInt(userId ?? "0");

  const { data, isLoading, isError, error } =
    trpc.admin.getUserDetails.useQuery({ userId: uid }, { enabled: uid > 0 });

  const suspendUser = trpc.admin.suspendUser.useMutation({
    onSuccess: () => {
      toast.success("User suspended");
    },
  });

  const unsuspendUser = trpc.admin.unsuspendUser.useMutation({
    onSuccess: () => {
      toast.success("User unsuspended");
    },
  });

  const verifyEmail = trpc.admin.verifyUserEmail.useMutation({
    onSuccess: () => {
      toast.success("Email verified!");
    },
  });

  if (isLoading)
    return (
      <AdminLayout>
        <SEOHead noindex />
        <div className="container py-12">
          <div className="h-48 bg-muted rounded-xl animate-pulse" />
        </div>
      </AdminLayout>
    );

  if (isError)
    return (
      <AdminLayout>
        <SEOHead noindex />
        <div className="container py-20 text-center">
          <h2 className="text-xl font-semibold mb-4">Error loading user</h2>
          <p className="text-muted-foreground">{error?.message}</p>
          <Button onClick={() => navigate("/admin/users")}>
            Back to Users
          </Button>
        </div>
      </AdminLayout>
    );

  if (!data)
    return (
      <AdminLayout>
        <SEOHead noindex />
        <div className="container py-20 text-center">
          <h2 className="text-xl font-semibold">User not found</h2>
        </div>
      </AdminLayout>
    );

  const { user, babysitterProfile, certifications, bookingStats } = data;

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-4xl">
        <div className="flex items-center gap-3 mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/admin/users")}
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <h1 className="text-2xl font-bold">User Details</h1>
        </div>

        {/* User Info Card */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row gap-6 items-start">
              <Avatar className="w-24 h-24">
                <AvatarImage src={user.profilePhotoUrl ?? undefined} />
                <AvatarFallback className="bg-primary/10 text-primary text-3xl font-bold">
                  {user.name?.charAt(0)?.toUpperCase() ?? "?"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 space-y-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-bold">{user.name}</h2>
                    {user.role === "admin" && (
                      <Badge className="bg-purple-100 text-purple-800">
                        Admin
                      </Badge>
                    )}
                    {user.isSuspended && (
                      <Badge className="bg-red-100 text-red-800">
                        Suspended
                      </Badge>
                    )}
                    {user.isEmailVerified ? (
                      <Badge className="bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        Email Verified
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-800 flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        Email Unverified
                      </Badge>
                    )}
                    <Badge variant="outline">{user.appRole ?? "parent"}</Badge>
                  </div>
                  <p className="text-muted-foreground flex items-center gap-1 mt-1">
                    <Mail className="w-4 h-4" />
                    {user.email}
                  </p>
                  {user.phone && (
                    <p className="text-muted-foreground flex items-center gap-1">
                      <Phone className="w-4 h-4" />
                      {user.phone}
                    </p>
                  )}
                </div>

                <div className="flex gap-2 flex-wrap">
                  {!user.isEmailVerified && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-emerald-600"
                      onClick={() => verifyEmail.mutate({ userId: uid })}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Verify Email
                    </Button>
                  )}
                  {user.isSuspended ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-emerald-600"
                      onClick={() => unsuspendUser.mutate({ userId: uid })}
                    >
                      Unsuspend User
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600"
                      onClick={() => suspendUser.mutate({ userId: uid })}
                    >
                      Suspend User
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <Separator className="my-6" />

            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div className="p-4 bg-muted/30 rounded-lg">
                <div className="text-sm text-muted-foreground">Location</div>
                <div className="font-medium flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {user.city || babysitterProfile?.city || "—"}{" "}
                  {(user.country || babysitterProfile?.country) &&
                    `(${user.country || babysitterProfile?.country})`}
                </div>
              </div>
              <div className="p-4 bg-muted/30 rounded-lg">
                <div className="text-sm text-muted-foreground">Joined</div>
                <div className="font-medium flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  {new Date(user.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="p-4 bg-muted/30 rounded-lg">
                <div className="text-sm text-muted-foreground">
                  Last Sign In
                </div>
                <div className="font-medium">
                  {new Date(user.lastSignedIn).toLocaleDateString()}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Babysitter Profile */}
        {babysitterProfile && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5 text-primary" />
                Babysitter Profile
                {babysitterProfile.verificationStatus === "verified" && (
                  <Badge className="bg-emerald-100 text-emerald-800">
                    Verified
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* ID Documents Section */}
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Identity Documents
                </h3>
                <div className="grid sm:grid-cols-3 gap-4">
                  <DocumentCard
                    title="Government ID"
                    url={babysitterProfile.idDocumentUrl}
                    status={babysitterProfile.verificationStatus}
                  />
                  <DocumentCard
                    title="Selfie with ID"
                    url={babysitterProfile.selfieWithIdUrl}
                    status={babysitterProfile.verificationStatus}
                  />
                  <DocumentCard
                    title="Proof of Address"
                    url={babysitterProfile.proofOfAddressUrl}
                    status={babysitterProfile.verificationStatus}
                  />
                </div>
              </div>

              <Separator />

              {/* Profile Details */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">
                    Hourly Rate
                  </span>
                  <p className="font-bold text-lg">
                    {formatPrice(
                      Number(babysitterProfile.hourlyRate ?? 0),
                      "USD",
                      true
                    )}
                    /hr
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">
                    Experience
                  </span>
                  <p className="font-medium">
                    {babysitterProfile.yearsExperience ?? 0} years
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Rating</span>
                  <p className="font-medium">
                    {Number(babysitterProfile.averageRating ?? 0).toFixed(1)} ⭐
                    ({babysitterProfile.totalReviews ?? 0} reviews)
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">
                    Response Rate
                  </span>
                  <p className="font-medium">
                    {babysitterProfile.responseRate ?? 100}%
                  </p>
                </div>
              </div>

              {babysitterProfile.bio && (
                <div>
                  <span className="text-sm text-muted-foreground">Bio</span>
                  <p className="mt-1 text-foreground leading-relaxed">
                    {babysitterProfile.bio}
                  </p>
                </div>
              )}

              {/* Certifications */}
              {certifications && certifications.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold mb-3 flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      Certifications
                    </h3>
                    <div className="space-y-2">
                      {certifications.map((cert: any) => (
                        <div
                          key={cert.id}
                          className="flex items-center gap-3 p-3 bg-emerald-50 rounded-lg"
                        >
                          <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                            <FileText className="w-5 h-5 text-emerald-600" />
                          </div>
                          <div className="flex-1">
                            <p className="font-medium">{cert.name}</p>
                            {cert.issuedBy && (
                              <p className="text-sm text-muted-foreground">
                                Issued by {cert.issuedBy}
                              </p>
                            )}
                          </div>
                          {cert.documentUrl && (
                            <a
                              href={cert.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Button size="sm" variant="ghost">
                                <ExternalLink className="w-4 h-4" />
                              </Button>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Booking Stats */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-primary" />
              Booking Statistics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="p-4 bg-blue-50 rounded-lg text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {bookingStats.total}
                </div>
                <div className="text-sm text-muted-foreground">
                  Total Bookings
                </div>
              </div>
              <div className="p-4 bg-emerald-50 rounded-lg text-center">
                <div className="text-2xl font-bold text-emerald-600">
                  {bookingStats.completed}
                </div>
                <div className="text-sm text-muted-foreground">Completed</div>
              </div>
              <div className="p-4 bg-amber-50 rounded-lg text-center">
                <div className="text-2xl font-bold text-amber-600">
                  {bookingStats.pending}
                </div>
                <div className="text-sm text-muted-foreground">Pending</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

function getExtLabel(url?: string | null): string {
  if (!url) return "";
  const lower = url.toLowerCase();
  if (/\.(jpg|jpeg)$/.test(lower)) return "JPEG Image";
  if (lower.endsWith(".png")) return "PNG Image";
  if (lower.endsWith(".gif")) return "GIF Image";
  if (lower.endsWith(".webp")) return "WebP Image";
  if (lower.endsWith(".pdf")) return "PDF Document";
  if (/\.(doc|docx)$/.test(lower)) return "Word Document";
  if (/\.(xls|xlsx)$/.test(lower)) return "Excel Spreadsheet";
  if (/\.(txt|csv)$/.test(lower)) return "Text File";
  if (lower.endsWith(".rtf")) return "RTF Document";
  if (lower.endsWith(".odt")) return "OpenDocument";
  return "File";
}

function DocumentCard({
  title,
  url,
  status,
}: {
  title: string;
  url?: string | null;
  status?: string;
}) {
  return (
    <div className="border rounded-lg p-4 text-center">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-2">
        <FileText className="w-6 h-6 text-muted-foreground" />
      </div>
      <p className="font-medium text-sm">{title}</p>
      {url ? (
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] text-muted-foreground">
            {getExtLabel(url)}
          </span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary hover:underline flex items-center gap-1"
          >
            View Document <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Not uploaded</p>
      )}
    </div>
  );
}
