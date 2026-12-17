"use client";

import { TimelineEvent } from "@/lib/types";
import { format, parseISO } from "date-fns";
import { 
  FileText, Link2, History, AlertCircle, CheckCircle2, 
  HelpCircle, ExternalLink, Info, User
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const VERIFICATION_ICONS: Record<string, any> = {
  verified: CheckCircle2,
  unverified: HelpCircle,
  disputed: AlertCircle,
};

const VERIFICATION_COLORS: Record<string, string> = {
  verified: "text-green-400",
  unverified: "text-muted-foreground",
  disputed: "text-red-400",
};

export function InvestigationTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
        <History className="h-8 w-8 mb-2 opacity-20" />
        <p className="text-sm">No timeline events recorded.</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0 before:absolute before:inset-0 before:ml-5 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
      {events.map((event) => {
        const Icon = event.type === "evidence_collected" ? FileText : 
                     event.type === "relationship_created" ? Link2 : History;
        
        const verificationIcon = event.verification_status ? VERIFICATION_ICONS[event.verification_status] : null;
        const VerificationIcon = verificationIcon;

        return (
          <div key={event.id} className="relative flex items-start gap-4 pb-8 group last:pb-0">
            {/* Timeline Dot */}
            <div className={cn(
              "absolute left-5 -translate-x-1/2 flex items-center justify-center w-8 h-8 rounded-full border bg-card transition-colors group-hover:border-primary",
              event.type === "case_change" ? "bg-muted/50" : "bg-card"
            )}>
              <Icon className="h-4 w-4" />
            </div>

            <div className="pl-12 flex-1 pt-0.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold">{event.title}</h4>
                  {event.verification_status && VerificationIcon && (
                    <VerificationIcon className={cn("h-3.5 w-3.5", VERIFICATION_COLORS[event.verification_status])} />
                  )}
                  {event.confidence && (
                    <Badge variant="outline" className="text-[10px] h-4 px-1 uppercase tracking-wider">
                      {event.confidence}
                    </Badge>
                  )}
                </div>
                <time className="text-xs text-muted-foreground font-mono">
                  {format(parseISO(event.collection_timestamp), "MMM d, HH:mm:ss")}
                </time>
              </div>

              <p className="text-sm text-muted-foreground mb-2">{event.description}</p>

              {event.type === "evidence_collected" && (
                <div className="flex flex-wrap gap-2 items-center">
                  <Badge variant="secondary" className="text-[10px]">
                    {event.evidence_type}
                  </Badge>
                  {event.source_url && (
                    <a 
                      href={event.source_url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[10px] flex items-center gap-1 text-primary hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> Source
                    </a>
                  )}
                  {event.publication_timestamp && (
                    <span className="text-[10px] text-muted-foreground italic">
                      Published: {format(parseISO(event.publication_timestamp), "MMM d, yyyy")}
                    </span>
                  )}
                </div>
              )}

              {event.type === "relationship_created" && event.relationship && (
                <div className="bg-muted/30 border rounded p-2 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1 font-mono uppercase tracking-tighter">
                    <span className="text-primary">EVD-{event.relationship.from_evidence_id}</span>
                    <span className="text-[10px]">→</span>
                    <span className="text-accent">{event.relationship.relationship_type.replace(/_/g, " ")}</span>
                    <span className="text-[10px]">→</span>
                    <span className="text-primary">EVD-{event.relationship.to_evidence_id}</span>
                  </div>
                  <p className="italic text-foreground/80">{event.relationship.explanation}</p>
                  <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                    <User className="h-2.5 w-2.5" /> {event.relationship.source}
                  </div>
                </div>
              )}

              {event.type === "case_change" && event.audit && (
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span className="font-semibold uppercase text-primary/80">{event.audit.action}</span>
                  <span>by {event.audit.actor}</span>
                  <Info className="h-3 w-3" /> 
                  <span className="italic">{event.audit.details}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
