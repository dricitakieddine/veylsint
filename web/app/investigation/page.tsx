"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Plus, Search, Archive, Trash2, Edit, MoreVertical,
  FileText, Calendar, Eye, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { CaseInfo, WorkspaceStats } from "@/lib/types";
import { fetchCases, loadStats, archiveCaseApi, restoreCaseApi, deleteCaseApi, exportCasePdf, exportCaseJson, exportCaseCsv, exportCaseHtml } from "@/lib/store";
import { format, parseISO } from "date-fns";

const STATUS_COLORS: Record<string, string> = {
  Open: "bg-green-500/20 text-green-400 border-green-500/30",
  "In progress": "bg-blue-500/20 text-blue-400 border-blue-500/30",
  "Under review": "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  Closed: "bg-gray-500/20 text-gray-400 border-gray-500/30",
  Archived: "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-gray-500/20 text-gray-400",
  medium: "bg-blue-500/20 text-blue-400",
  high: "bg-orange-500/20 text-orange-400",
  critical: "bg-red-500/20 text-red-400",
};

export default function InvestigationWorkspace() {
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<WorkspaceStats | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [archivedFilter, setArchivedFilter] = useState<boolean | undefined>(undefined);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [deletingCaseId, setDeletingCaseId] = useState<number | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [casesRes, statsRes] = await Promise.all([
        fetchCases({ search, archived: archivedFilter, status: statusFilter, priority: priorityFilter, from_date: fromDate, to_date: toDate }),
        loadStats(),
      ]);
      setCases(casesRes.cases);
      setStats(statsRes);
    } catch (e) {
      console.error("Failed to load cases:", e);
    } finally {
      setLoading(false);
    }
  }, [search, archivedFilter, statusFilter, priorityFilter, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleArchive = async (caseId: number) => {
    try {
      await archiveCaseApi(caseId);
      load();
    } catch (e) {
      console.error("Failed to archive case:", e);
      alert("Failed to archive case");
    }
  };

  const handleRestore = async (caseId: number) => {
    try {
      await restoreCaseApi(caseId);
      load();
    } catch (e) {
      console.error("Failed to restore case:", e);
      alert("Failed to restore case");
    }
  };

  const handleDelete = async () => {
    if (!deletingCaseId) return;
    try {
      await deleteCaseApi(deletingCaseId);
      setDeleteConfirmOpen(false);
      setDeletingCaseId(null);
      load();
    } catch (e) {
      console.error("Failed to delete case:", e);
      alert("Failed to delete case");
    }
  };

  const handleExport = async (caseId: number, format: "pdf" | "json" | "csv" | "html") => {
    setExporting(caseId);
    try {
      let blob: Blob;
      let filename: string;
      switch (format) {
        case "pdf":
          blob = await exportCasePdf(caseId);
          filename = `veylsint-case-${caseId}.pdf`;
          break;
        case "json":
          blob = await exportCaseJson(caseId);
          filename = `veylsint-case-${caseId}.json`;
          break;
        case "csv":
          blob = await exportCaseCsv(caseId);
          filename = `veylsint-case-${caseId}.csv`;
          break;
        case "html":
          blob = await exportCaseHtml(caseId);
          filename = `veylsint-case-${caseId}.html`;
          break;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Export failed:", e);
      alert("Export failed");
    } finally {
      setExporting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Investigation Workspace</h1>
          <p className="text-muted-foreground mt-1">
            Manage cases, evidence, timelines, and relationships. Backend is the authoritative source.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/investigation/new" className="btn-primary">
            <Plus className="mr-2 h-4 w-4" />
            New Case
          </Link>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-card border p-4 rounded-lg">
            <p className="text-sm text-muted-foreground">Active Cases</p>
            <p className="text-2xl font-bold">{stats.cases - stats.archived}</p>
          </div>
          <div className="bg-card border p-4 rounded-lg">
            <p className="text-sm text-muted-foreground">Archived</p>
            <p className="text-2xl font-bold">{stats.archived}</p>
          </div>
          <div className="bg-card border p-4 rounded-lg">
            <p className="text-sm text-muted-foreground">Total Findings</p>
            <p className="text-2xl font-bold">{stats.findings}</p>
          </div>
          <div className="bg-card border p-4 rounded-lg">
            <p className="text-sm text-muted-foreground">Investigations</p>
            <p className="text-2xl font-bold">{stats.investigations}</p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-card border p-4 rounded-lg space-y-4">
        <div className="flex flex-wrap gap-4 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search cases..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="Open">Open</SelectItem>
              <SelectItem value="In progress">In progress</SelectItem>
              <SelectItem value="Under review">Under review</SelectItem>
              <SelectItem value="Closed">Closed</SelectItem>
              <SelectItem value="Archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
          <Select value={archivedFilter === undefined ? "" : String(archivedFilter)} onValueChange={(v) => setArchivedFilter(v === "" ? undefined : v === "true")}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Archived" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="false">Active</SelectItem>
              <SelectItem value="true">Archived</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-[160px]" placeholder="From" />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-[160px]" placeholder="To" />
          </div>
        </div>
      </div>

      {/* Cases Table */}
      <div className="bg-card border rounded-lg overflow-hidden">
        {cases.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <FileText className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium">No cases found</h3>
            <p className="text-muted-foreground mt-1">
              {search || statusFilter || priorityFilter || archivedFilter !== undefined
                ? "Try adjusting your filters or search terms."
                : "Create your first investigation case to get started."}
            </p>
            {(!search && !statusFilter && !priorityFilter && archivedFilter === undefined) && (
              <Link href="/investigation/new" className="btn-primary mt-4">
                <Plus className="mr-2 h-4 w-4" />
                Create Case
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Case</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Reference</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden md:table-cell">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden md:table-cell">Priority</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Tags</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Findings</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell">Updated</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {cases.map((c) => (
                    <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <Link href={`/investigation/${c.id}`} className="font-medium hover:text-primary transition-colors">
                          {c.title}
                        </Link>
                        <p className="text-sm text-muted-foreground truncate max-w-xs">{c.query}</p>
                        <p className="text-xs text-muted-foreground">{c.selector_type}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-sm">{c.reference || "—"}</td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <Badge className={STATUS_COLORS[c.status || "Open"] || "bg-gray-500/20 text-gray-400"}>
                          {c.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <Badge className={PRIORITY_COLORS[c.priority || "medium"] || "bg-gray-500/20 text-gray-400"}>
                          {c.priority}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {c.tags?.slice(0, 3).map((t) => (
                            <Badge key={t} variant="outline" className="text-xs">{t}</Badge>
                          ))}
                          {c.tags && c.tags.length > 3 && (
                            <Badge variant="outline" className="text-xs">+{c.tags.length - 3}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-sm text-muted-foreground">{c.finding_count}</td>
                      <td className="px-4 py-3 hidden lg:table-cell text-sm text-muted-foreground">
                        {c.updated_at ? format(parseISO(c.updated_at), "MMM d, yyyy HH:mm") : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/investigation/${c.id}`}>
                                <Eye className="mr-2 h-4 w-4" />
                                View
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href={`/investigation/${c.id}/edit`}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {c.archived ? (
                              <DropdownMenuItem onClick={() => handleRestore(c.id)}>
                                <Archive className="mr-2 h-4 w-4" />
                                Restore
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => handleArchive(c.id)}>
                                <Archive className="mr-2 h-4 w-4" />
                                Archive
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => {
                                setDeletingCaseId(c.id);
                                setDeleteConfirmOpen(true);
                              }}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleExport(c.id, "pdf")}
                              disabled={exporting === c.id}
                            >
                              <Download className="mr-2 h-4 w-4" />
                              Export PDF
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleExport(c.id, "json")}
                              disabled={exporting === c.id}
                            >
                              <FileText className="mr-2 h-4 w-4" />
                              Export JSON
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleExport(c.id, "csv")}
                              disabled={exporting === c.id}
                            >
                              <Calendar className="mr-2 h-4 w-4" />
                              Export CSV
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleExport(c.id, "html")}
                              disabled={exporting === c.id}
                            >
                              <FileText className="mr-2 h-4 w-4" />
                              Export HTML
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t bg-muted/30 text-sm text-muted-foreground">
              Showing {cases.length} of {stats?.cases || cases.length} cases
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Case</DialogTitle>
            <DialogDescription>
              This will permanently delete the case and all its evidence, findings, and relationships. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={!deletingCaseId}>
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}