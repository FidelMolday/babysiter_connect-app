import AdminLayout from "@/components/AdminLayout";
import { trpc } from "@/lib/trpc";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import {
  CheckCircle,
  Shield,
  X,
  Eye,
  Loader2,
  FileText,
  FileSpreadsheet,
  File,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import SEOHead from "@/components/SEOHead";

export default function AdminVerifications() {
  const [rejectNote, setRejectNote] = useState("");
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const { data: verifications, isLoading } =
    trpc.admin.listVerifications.useQuery(
      statusFilter !== "all" ? { status: statusFilter } : undefined
    );
  const utils = trpc.useUtils();
  const approve = trpc.admin.approveVerification.useMutation({
    onSuccess: () => {
      toast.success("Babysitter verified!");
      utils.admin.listVerifications.invalidate();
    },
  });
  const reject = trpc.admin.rejectVerification.useMutation({
    onSuccess: () => {
      toast.success("Verification rejected");
      utils.admin.listVerifications.invalidate();
    },
  });
  const bulkApprove = trpc.admin.bulkApproveVerifications.useMutation({
    onSuccess: data => {
      toast.success(`Approved ${data.count} verifications!`);
      utils.admin.listVerifications.invalidate();
    },
  });

  const handleReject = async (id: number) => {
    if (!rejectNote) {
      toast.error("Please provide a reason for rejection");
      return;
    }
    await reject.mutateAsync({ verificationId: id, reason: rejectNote });
    setRejectId(null);
    setRejectNote("");
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) {
      toast.error("No verifications selected");
      return;
    }
    await bulkApprove.mutateAsync({ userIds: selectedIds });
    setSelectedIds([]);
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    const filteredVerifications =
      verifications?.filter(
        v => statusFilter === "all" || v.status === statusFilter
      ) || [];
    const pendingIds = filteredVerifications
      .filter(v => v.status === "pending")
      .map(v => v.id);
    setSelectedIds(pendingIds);
  };

  const filteredVerifications = verifications?.filter(
    v => statusFilter === "all" || v.status === statusFilter
  );

  return (
    <AdminLayout>
      <SEOHead noindex />
      <div className="container py-8 max-w-6xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            Identity Verifications
          </h1>
          <Badge variant="outline" className="text-sm">
            {verifications?.length ?? 0} Total
          </Badge>
        </div>

        {/* Filters and Bulk Actions */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {selectedIds.length} selected
              </span>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700"
                onClick={handleBulkApprove}
                disabled={bulkApprove.isPending}
              >
                {bulkApprove.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-1" />
                    Bulk Approve
                  </>
                )}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          )}

          {selectedIds.length === 0 && (
            <Button size="sm" variant="outline" onClick={selectAll}>
              Select All Pending
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {!filteredVerifications || filteredVerifications.length === 0 ? (
              <div className="text-center py-20">
                <Shield className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">
                  No verifications found
                </h3>
                <p className="text-muted-foreground">
                  {statusFilter !== "all"
                    ? `No ${statusFilter} verifications`
                    : "No verifications yet"}
                </p>
              </div>
            ) : (
              filteredVerifications.map((v: any) => (
                <Card
                  key={v.id}
                  className={
                    v.status === "pending" ? "border-amber-200 shadow-md" : ""
                  }
                >
                  <CardContent className="p-6">
                    <div className="flex items-start gap-4">
                      {/* Checkbox for selection */}
                      {v.status === "pending" && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(v.id)}
                          onChange={() => toggleSelect(v.id)}
                          className="mt-1 w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                      )}

                      <Avatar className="w-12 h-12">
                        <AvatarImage
                          src={v.user?.profilePhotoUrl ?? undefined}
                        />
                        <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                          {v.user?.name?.charAt(0) ?? "?"}
                        </AvatarFallback>
                      </Avatar>

                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold">{v.user?.name}</span>
                          <Badge
                            className={
                              v.status === "pending"
                                ? "bg-amber-100 text-amber-800"
                                : v.status === "verified"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-red-100 text-red-800"
                            }
                          >
                            {v.status}
                          </Badge>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {v.user?.email}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          Submitted{" "}
                          {v.profile?.verificationSubmittedAt
                            ? new Date(
                                v.profile.verificationSubmittedAt
                              ).toLocaleDateString()
                            : "N/A"}
                        </div>
                      </div>
                    </div>

                    {/* Document Images */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
                      <VerificationDocumentCard
                        title="Government ID"
                        url={v.profile?.idDocumentUrl}
                      />
                      <VerificationDocumentCard
                        title="Selfie with ID"
                        url={v.profile?.selfieWithIdUrl}
                      />
                      <VerificationDocumentCard
                        title="Proof of Address"
                        url={v.profile?.proofOfAddressUrl}
                      />
                    </div>

                    {/* Certifications Section */}
                    {v.certifications && v.certifications.length > 0 && (
                      <div className="mt-6 border-t pt-4">
                        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                          <FileText className="w-4 h-4 text-emerald-600" />
                          Uploaded Certifications
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {v.certifications.map((cert: any) => (
                            <div
                              key={cert.id}
                              className="flex items-center justify-between p-3 bg-muted/30 rounded-lg border"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center">
                                  <FileText className="w-4 h-4 text-emerald-600" />
                                </div>
                                <div>
                                  <p className="text-xs font-medium">
                                    {cert.name}
                                  </p>
                                  {cert.issuedBy && (
                                    <p className="text-[10px] text-muted-foreground">
                                      by {cert.issuedBy}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {cert.documentUrl && (
                                <Button variant="ghost" size="sm" asChild>
                                  <a
                                    href={cert.documentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {v.status === "pending" && (
                      <div className="flex gap-2 mt-6">
                        <Button
                          size="sm"
                          className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                          onClick={() =>
                            approve.mutate({ verificationId: v.id })
                          }
                          disabled={approve.isPending}
                        >
                          <CheckCircle className="w-4 h-4" />
                          Approve All Documents
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                          onClick={() => setRejectId(v.id)}
                          disabled={reject.isPending}
                        >
                          <X className="w-4 h-4" />
                          Reject Documents
                        </Button>
                      </div>
                    )}

                    {/* Rejection form */}
                    {rejectId === v.id && (
                      <div className="mt-4 p-4 bg-red-50 rounded-lg space-y-3">
                        <p className="text-sm font-medium text-red-800">
                          Rejection Reason
                        </p>
                        <textarea
                          className="w-full p-2 border border-red-200 rounded-md text-sm"
                          rows={3}
                          placeholder="Explain why the documents were rejected..."
                          value={rejectNote}
                          onChange={e => setRejectNote(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleReject(v.id)}
                            disabled={reject.isPending}
                          >
                            Confirm Rejection
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectId(null);
                              setRejectNote("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Show admin note if rejected */}
                    {v.status === "rejected" && v.profile?.adminNote && (
                      <div className="mt-4 p-3 bg-red-50 rounded-lg">
                        <p className="text-sm font-medium text-red-800">
                          Rejection Reason:
                        </p>
                        <p className="text-sm text-red-700 mt-1">
                          {v.profile.adminNote}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function getFileType(
  url?: string | null
): "image" | "pdf" | "document" | "spreadsheet" | "text" | "unknown" {
  if (!url) return "unknown";
  const lower = url.toLowerCase();
  if (/\.(jpg|jpeg|png|gif|webp)$/.test(lower)) return "image";
  if (lower.endsWith(".pdf")) return "pdf";
  if (/\.(doc|docx|rtf|odt)$/.test(lower)) return "document";
  if (/\.(xls|xlsx)$/.test(lower)) return "spreadsheet";
  if (/\.(txt|csv)$/.test(lower)) return "text";
  return "unknown";
}

function FileTypeIcon({ type }: { type: ReturnType<typeof getFileType> }) {
  switch (type) {
    case "pdf":
    case "document":
    case "text":
      return <FileText className="w-10 h-10 text-muted-foreground" />;
    case "spreadsheet":
      return <FileSpreadsheet className="w-10 h-10 text-muted-foreground" />;
    default:
      return <File className="w-10 h-10 text-muted-foreground" />;
  }
}

function VerificationDocumentCard({
  title,
  url,
}: {
  title: string;
  url?: string | null;
}) {
  const fileType = getFileType(url);

  return (
    <div className="border rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium">{title}</p>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:text-primary/80"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
      </div>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block relative group"
        >
          {fileType === "image" ? (
            <>
              <img
                src={url}
                alt={title}
                className="w-full h-48 object-cover rounded-md group-hover:opacity-90 transition-opacity"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-md flex items-center justify-center">
                <ImageIcon className="w-8 h-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </>
          ) : (
            <div className="w-full h-48 bg-muted rounded-md flex flex-col items-center justify-center gap-2 group-hover:bg-muted/80 transition-colors">
              <FileTypeIcon type={fileType} />
              <span className="text-xs text-muted-foreground font-medium">
                {fileType === "pdf"
                  ? "PDF Document"
                  : fileType === "document"
                    ? "Document"
                    : fileType === "spreadsheet"
                      ? "Spreadsheet"
                      : fileType === "text"
                        ? "Text File"
                        : "File"}
              </span>
              <span className="text-[10px] text-primary group-hover:underline">
                Click to View
              </span>
            </div>
          )}
        </a>
      ) : (
        <div className="h-48 bg-muted/50 rounded-md flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <ImageIcon className="w-8 h-8 opacity-20" />
          <span className="text-xs">Not uploaded</span>
        </div>
      )}
    </div>
  );
}
