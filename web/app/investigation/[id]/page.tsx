"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Download, Plus, GitBranch, History, FileText,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter
} from "@/components/ui/dialog";
import {
  fetchCase, fetchEvidence, fetchTimeline, fetchGraph,
  fetchCaseAudit, createEvidenceApi,
  createRelationshipApi, deleteEvidenceApi,
  exportCasePdf, exportCaseJson, exportCaseCsv, exportCaseHtml
} from "@/lib/store";
import {
  CaseInfo, Evidence, TimelineEvent, GraphData,
  EvidenceType, VerificationStatus,
  RelationshipType
} from "@/lib/types";
import { InvestigationTimeline } from "@/components/investigation/timeline-view";
import { InvestigationGraph } from "@/components/investigation/graph-view";
import { EvidenceTable } from "@/components/investigation/evidence-table";
import { format, parseISO } from "date-fns";

const STATUS_COLORS: Record<string, string> = {
  Open: "bg-green-500/20 text-green-400 border-green-500/30",
  "In progress": "bg-blue-500/20 text-blue-400 border-blue-500/30",
  "Under review": "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  Closed: "bg-gray-500/20 text-gray-400 border-gray-500/30",
  Archived: "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

export default function CaseWorkspace() {
  const params = useParams();
  const caseId = Number(params?.id);

  const [caseInfo, setCaseInfo] = useState<CaseInfo | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [auditLog, setAuditLog] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"evidence" | "timeline" | "graph" | "audit">("evidence");

  // Dialog States
  const [evidenceDialogOpen, setEvidenceDialogOpen] = useState(false);
  const [relationshipDialogOpen, setRelationshipDialogOpen] = useState(false);

  // New Evidence Form
  const [newEvType, setNewEvType] = useState<EvidenceType>("user_note");
  const [newEvSource, setNewEvSource] = useState("");
  const [newEvUrl, setNewEvUrl] = useState("");
  const [newEvDesc, setNewEvDesc] = useState("");
  const [newEvStatus, setNewEvStatus] = useState<VerificationStatus>("unverified");

  // New Relationship Form
  const [relFrom, setRelFrom] = useState<number>(0);
  const [relTo, setRelTo] = useState<number>(0);
  const [relType, setRelType] = useState<RelationshipType>("related_to");
  const [relExp, setRelExp] = useState("");

  const loadCaseData = useCallback(async () => {
    if (!caseId) return;
    try {
      const [c, ev, tl, gr, au] = await Promise.all([
        fetchCase(caseId),
        fetchEvidence({ case_id: caseId }),
        fetchTimeline(caseId),
        fetchGraph(caseId),
        fetchCaseAudit(caseId),
      ]);
      setCaseInfo(c);
      setEvidence(ev.evidence);
      setTimeline(tl.events);
      setGraphData(gr);
      setAuditLog(au.audit);
    } catch (e) {
      console.error("Failed to load case data", e);
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    loadCaseData();
  }, [loadCaseData]);

  const handleCreateEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createEvidenceApi({
        case_id: caseId,
        evidence_type: newEvType,
        original_source: newEvSource,
        source_url: newEvUrl || undefined,
        description: newEvDesc,
        verification_status: newEvStatus,
      });
      setEvidenceDialogOpen(false);
      setNewEvSource("");
      setNewEvUrl("");
      setNewEvDesc("");
      loadCaseData();
    } catch (err) {
      console.error(err);
      alert("Failed to create evidence");
    }
  };

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relFrom || !relTo || relFrom === relTo) {
      alert("Please select two distinct pieces of evidence");
      return;
    }
    try {
      await createRelationshipApi({
        case_id: caseId,
        from_evidence_id: relFrom,
        to_evidence_id: relTo,
        relationship_type: relType,
        explanation: relExp,
        source: "analyst",
      });
      setRelationshipDialogOpen(false);
      setRelExp("");
      loadCaseData();
    } catch (err) {
      console.error(err);
      alert("Failed to link evidence");
    }
  };

  const handleDeleteEvidence = async (item: Evidence) => {
    if (!confirm(`Delete evidence ${item.evidence_id}?`)) return;
    try {
      await deleteEvidenceApi(item.id);
      loadCaseData();
    } catch (err) {
      console.error(err);
      alert("Failed to delete evidence");
    }
  };

  const handleExport = async (format: "pdf" | "json" | "csv" | "html") => {
    try {
      let blob: Blob;
      switch (format) {
        case "pdf": blob = await exportCasePdf(caseId); break;
        case "json": blob = await exportCaseJson(caseId); break;
        case "csv": blob = await exportCaseCsv(caseId); break;
        case "html": blob = await exportCaseHtml(caseId); break;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `case-${caseId}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Export failed");
    }
  };

  if (loading || !caseInfo) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link href="/investigation" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to Investigations
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport("pdf")}>
            <Download className="h-4 w-4 mr-1" /> Export PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("json")}>
            JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("html")}>
            HTML
          </Button>
        </div>
      </div>

      {/* Case Header */}
      <div className="bg-card border rounded-lg p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm text-muted-foreground">CASE #{caseInfo.id}</span>
              {caseInfo.reference && (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted">
                  REF: {caseInfo.reference}
                </span>
              )}
              <Badge className={STATUS_COLORS[caseInfo.status || "Open"]}>
                {caseInfo.status}
              </Badge>
              <Badge variant="outline" className="uppercase text-[10px]">
                {caseInfo.priority} priority
              </Badge>
            </div>
            <h1 className="text-2xl font-bold mt-2">{caseInfo.title}</h1>
            <p className="text-muted-foreground text-sm mt-1">{caseInfo.query}</p>
          </div>

          <div className="flex gap-2">
            <Button size="sm" onClick={() => setEvidenceDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Add Evidence
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRelationshipDialogOpen(true)}>
              <GitBranch className="h-4 w-4 mr-1" /> Link Evidence
            </Button>
          </div>
        </div>

        {caseInfo.tags && caseInfo.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {caseInfo.tags.map((t) => (
              <Badge key={t} variant="secondary" className="text-xs">
                #{t}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Main Tabs */}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab("evidence")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "evidence"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileText className="h-4 w-4" /> Evidence ({evidence.length})
        </button>
        <button
          onClick={() => setActiveTab("timeline")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "timeline"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <History className="h-4 w-4" /> Timeline ({timeline.length})
        </button>
        <button
          onClick={() => setActiveTab("graph")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "graph"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitBranch className="h-4 w-4" /> Graph ({graphData?.edges.length || 0})
        </button>
        <button
          onClick={() => setActiveTab("audit")}
          className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium text-sm transition-colors ${
            activeTab === "audit"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Shield className="h-4 w-4" /> Audit Log ({auditLog.length})
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === "evidence" && (
        <div className="bg-card border rounded-lg overflow-hidden">
          <EvidenceTable
            evidence={evidence}
            onView={() => {}}
            onDelete={handleDeleteEvidence}
          />
        </div>
      )}

      {activeTab === "timeline" && (
        <div className="bg-card border rounded-lg p-6">
          <InvestigationTimeline events={timeline} />
        </div>
      )}

      {activeTab === "graph" && graphData && (
        <InvestigationGraph data={graphData} />
      )}

      {activeTab === "audit" && (
        <div className="bg-card border rounded-lg p-4 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="p-3">Action</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Details</th>
                  <th className="p-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditLog.map((log) => (
                  <tr key={log.id}>
                    <td className="p-3 font-semibold text-primary">{log.action}</td>
                    <td className="p-3 text-muted-foreground">{log.actor}</td>
                    <td className="p-3">{log.details}</td>
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      {format(parseISO(log.timestamp), "yyyy-MM-dd HH:mm:ss")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Evidence Dialog */}
      <Dialog open={evidenceDialogOpen} onOpenChange={setEvidenceDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Evidence to Case</DialogTitle>
            <DialogDescription>
              Record an authoritative piece of evidence with attribution.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateEvidence} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Type</label>
                <Select value={newEvType} onValueChange={(v: any) => setNewEvType(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user_note">User Note</SelectItem>
                    <SelectItem value="document">Document</SelectItem>
                    <SelectItem value="external_url">External URL</SelectItem>
                    <SelectItem value="image_analysis">Image Analysis</SelectItem>
                    <SelectItem value="camera_record">Camera Record</SelectItem>
                    <SelectItem value="map_location">Map Location</SelectItem>
                    <SelectItem value="news_article">News Article</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Verification Status</label>
                <Select value={newEvStatus} onValueChange={(v: any) => setNewEvStatus(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unverified">Unverified</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                    <SelectItem value="disputed">Disputed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Original Source Attribution</label>
              <Input
                required
                placeholder="e.g. Shodan, Local Police Report, Analyst observation"
                value={newEvSource}
                onChange={(e) => setNewEvSource(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Source URL (Optional)</label>
              <Input
                type="url"
                placeholder="https://..."
                value={newEvUrl}
                onChange={(e) => setNewEvUrl(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                required
                placeholder="Detailed findings and observations..."
                value={newEvDesc}
                onChange={(e) => setNewEvDesc(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEvidenceDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Evidence</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link Evidence Dialog */}
      <Dialog open={relationshipDialogOpen} onOpenChange={setRelationshipDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link Evidence (Relationship)</DialogTitle>
            <DialogDescription>
              Explicitly connect two evidence items with an explanation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRelationship} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Source Evidence</label>
                <Select value={String(relFrom)} onValueChange={(v) => setRelFrom(Number(v))}>
                  <SelectTrigger><SelectValue placeholder="Select evidence" /></SelectTrigger>
                  <SelectContent>
                    {evidence.map((e) => (
                      <SelectItem key={e.id} value={String(e.id)}>
                        {e.evidence_id} - {e.original_source}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Target Evidence</label>
                <Select value={String(relTo)} onValueChange={(v) => setRelTo(Number(v))}>
                  <SelectTrigger><SelectValue placeholder="Select evidence" /></SelectTrigger>
                  <SelectContent>
                    {evidence.map((e) => (
                      <SelectItem key={e.id} value={String(e.id)}>
                        {e.evidence_id} - {e.original_source}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Relationship Type</label>
              <Select value={relType} onValueChange={(v: any) => setRelType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="leads_to">Leads To</SelectItem>
                  <SelectItem value="corroborates">Corroborates</SelectItem>
                  <SelectItem value="contradicts">Contradicts</SelectItem>
                  <SelectItem value="depicts">Depicts</SelectItem>
                  <SelectItem value="located_at">Located At</SelectItem>
                  <SelectItem value="source_of">Source Of</SelectItem>
                  <SelectItem value="mentions">Mentions</SelectItem>
                  <SelectItem value="related_to">Related To</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Explanation</label>
              <Textarea
                required
                placeholder="Why are these items connected? Be specific."
                value={relExp}
                onChange={(e) => setRelExp(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRelationshipDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Establish Relationship</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
