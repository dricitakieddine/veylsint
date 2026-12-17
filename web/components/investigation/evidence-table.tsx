"use client";

import { Evidence } from "@/lib/types";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Trash2, Eye, ExternalLink, FileText, CheckCircle2, AlertCircle, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<string, any> = {
  image_analysis: FileText,
  camera_record: FileText,
  map_location: FileText,
  news_article: FileText,
  provider_result: FileText,
  external_url: ExternalLink,
  user_note: FileText,
  document: FileText,
};

const CONFIDENCE_COLORS: Record<string, string> = {
  low: "bg-red-500/20 text-red-400",
  medium: "bg-yellow-500/20 text-yellow-400",
  high: "bg-green-500/20 text-green-400",
};

const VERIFICATION_COLORS: Record<string, string> = {
  verified: "text-green-400",
  unverified: "text-muted-foreground",
  disputed: "text-red-400",
};

const VERIFICATION_ICONS: Record<string, any> = {
  verified: CheckCircle2,
  unverified: HelpCircle,
  disputed: AlertCircle,
};

export function EvidenceTable({
  evidence,
  onView,
  onDelete,
}: {
  evidence: Evidence[];
  onView?: (evidence: Evidence) => void;
  onDelete?: (evidence: Evidence) => void;
}) {
  if (evidence.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
        <FileText className="h-8 w-8 mb-2 opacity-20" />
        <p className="text-sm">No evidence collected.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-muted/50">
          <tr className="text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
            <th className="px-4 py-3">Evidence ID</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Source</th>
            <th className="px-4 py-3 hidden md:table-cell">Collection Time</th>
            <th className="px-4 py-3">Verification</th>
            <th className="px-4 py-3 hidden sm:table-cell">Confidence</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {evidence.map((item) => {
            const Icon = TYPE_ICONS[item.evidence_type] || FileText;
            const VerificationIcon = VERIFICATION_ICONS[item.verification_status] || HelpCircle;
            return (
              <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-primary">{item.evidence_id}</td>
                <td className="px-4 py-3">
                  <Badge variant="secondary" className="font-mono text-[9.5px]">
                    <Icon className="h-3 w-3 mr-1" />
                    {item.evidence_type}
                  </Badge>
                </td>
                <td className="px-4 py-3 max-w-[200px]">
                  <p className="text-xs truncate">{item.original_source}</p>
                  {item.source_url && (
                    <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="text-[9px] text-primary hover:underline flex items-center gap-0.5">
                      <ExternalLink className="h-2.5 w-2.5" /> source
                    </a>
                  )}
                </td>
                <td className="px-4 py-3 hidden md:table-cell text-xs text-muted-foreground font-mono">
                  {item.collection_timestamp ? format(parseISO(item.collection_timestamp), "MMM d, HH:mm") : "—"}
                </td>
                <td className="px-4 py-3">
                  <span className={cn("flex items-center gap-1 text-xs", VERIFICATION_COLORS[item.verification_status])}>
                    <VerificationIcon className="h-3 w-3" />
                    {item.verification_status}
                  </span>
                </td>
                <td className="px-4 py-3 hidden sm:table-cell">
                  <Badge className={cn("text-[9px]", CONFIDENCE_COLORS[item.confidence])}>
                    {item.confidence}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-1">
                    {onView && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onView(item)} aria-label="View evidence">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {onDelete && (
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => onDelete(item)} aria-label="Delete evidence">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
