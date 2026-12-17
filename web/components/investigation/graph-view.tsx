"use client";

import { useMemo, useRef, useState } from "react";
import { Download, GitBranch, User, Info, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GraphData, GraphNode, GraphEdge } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const COLORS: Record<string, string> = {
  evidence: "#86efac",
  case: "#4ade80",
  image_analysis: "#38bdf8",
  camera_record: "#a78bfa",
  map_location: "#fbbf24",
  news_article: "#f472b6",
  provider_result: "#34d399",
  external_url: "#c084fc",
  user_note: "#fb923c",
  document: "#60a5fa",
};

const VERIFICATION_COLORS: Record<string, string> = {
  verified: "#4ade80",
  unverified: "#94a3b8",
  disputed: "#f87171",
};

function short(value: string, max = 32): string {
  if (!value) return "";
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function InvestigationGraph({ data }: { data: GraphData }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);

  const { nodes, edges } = data;

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const centerX = 400;
    const centerY = 300;
    
    // Simple force-ish layout or circle layout
    const rootNodes = nodes.filter(n => n.category === 'case');
    const otherNodes = nodes.filter(n => n.category !== 'case');
    
    rootNodes.forEach((node, i) => {
      map.set(node.id, { x: centerX, y: centerY + (i * 40) });
    });

    otherNodes.forEach((node, index) => {
      const ring = Math.floor(index / 8) + 1;
      const angle = ((index % 8) / 8) * Math.PI * 2;
      const radius = 150 * ring;
      map.set(node.id, {
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius * 0.8,
      });
    });
    
    return map;
  }, [nodes]);

  function downloadSVG() {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("style", "background:#040705");
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veylsint-investigation-graph-${data.case_id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (nodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground bg-card/50 border rounded-lg">
        <GitBranch className="h-10 w-10 mb-4 opacity-20" />
        <h3 className="font-medium">No Graph Data</h3>
        <p className="text-sm max-w-xs mt-1">Relationships between evidence will appear here once defined.</p>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-4">
      <div className="relative panel overflow-hidden bg-[#030504] min-h-[500px]">
        <div className="absolute top-3 right-3 flex gap-2 z-10">
          <Button variant="outline" size="sm" className="h-8 text-[10px] bg-black/50" onClick={downloadSVG}>
            <Download className="h-3 w-3 mr-1" /> SVG
          </Button>
        </div>

        <svg 
          ref={svgRef} 
          viewBox="0 0 800 600" 
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onClick={() => {
            setSelectedNode(null);
            setSelectedEdge(null);
          }}
        >
          {/* Edges */}
          {edges.map((edge) => {
            const a = positions.get(edge.from);
            const b = positions.get(edge.to);
            if (!a || !b) return null;
            const isFocused = focus === edge.from || focus === edge.to || focus === edge.id;
            const isSelected = selectedEdge?.id === edge.id;
            
            return (
              <g key={edge.id} className="group">
                <line
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={isSelected ? "#4ade80" : isFocused ? "#2c6b47" : "#16241c"}
                  strokeWidth={isSelected ? 2 : 1}
                  className="transition-all duration-300"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdge(edge);
                    setSelectedNode(null);
                  }}
                />
                {/* Edge Label Trigger */}
                <circle 
                  cx={(a.x + b.x) / 2} 
                  cy={(a.y + b.y) / 2} 
                  r={8} 
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setFocus(edge.id)}
                  onMouseLeave={() => setFocus(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdge(edge);
                    setSelectedNode(null);
                  }}
                />
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const pos = positions.get(node.id);
            if (!pos) return null;
            const isFocused = focus === node.id;
            const isSelected = selectedNode?.id === node.id;
            const color = COLORS[node.category] || "#8ea79a";
            const vColor = node.verification_status ? VERIFICATION_COLORS[node.verification_status] : "#94a3b8";
            
            return (
              <g 
                key={node.id} 
                className="cursor-pointer"
                onMouseEnter={() => setFocus(node.id)}
                onMouseLeave={() => setFocus(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(node);
                  setSelectedEdge(null);
                }}
              >
                <circle
                  cx={pos.x} cy={pos.y}
                  r={node.category === 'case' ? 12 : 8}
                  fill={color}
                  stroke={isSelected ? "#fff" : vColor}
                  strokeWidth={isSelected ? 3 : 2}
                  className="transition-all duration-300"
                />
                <text
                  x={pos.x} y={pos.y + 22}
                  textAnchor="middle"
                  className={cn(
                    "text-[10px] font-mono fill-muted-foreground pointer-events-none select-none transition-colors",
                    (isFocused || isSelected) && "fill-foreground font-bold"
                  )}
                >
                  {short(node.label, 15)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Sidebar Details */}
      <div className="bg-card border rounded-lg p-4 space-y-4 overflow-y-auto max-h-[500px]">
        {selectedNode ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge style={{ backgroundColor: COLORS[selectedNode.category] + '20', color: COLORS[selectedNode.category] }}>
                {selectedNode.category}
              </Badge>
              {selectedNode.verification_status && (
                <Badge variant="outline" className={cn("text-[10px]", 
                  selectedNode.verification_status === 'verified' ? 'text-green-400 border-green-400/30' : 
                  selectedNode.verification_status === 'disputed' ? 'text-red-400 border-red-400/30' : ''
                )}>
                  {selectedNode.verification_status}
                </Badge>
              )}
            </div>
            <h3 className="font-bold break-words">{selectedNode.label}</h3>
            {selectedNode.description && (
              <p className="text-sm text-muted-foreground">{selectedNode.description}</p>
            )}
            <div className="space-y-1">
              {selectedNode.source && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <User className="h-3 w-3" /> {selectedNode.source}
                </div>
              )}
              {selectedNode.url && (
                <a href={selectedNode.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs text-primary hover:underline break-all">
                  <Link2 className="h-3 w-3" /> {selectedNode.url}
                </a>
              )}
            </div>
          </div>
        ) : selectedEdge ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Relationship</span>
            </div>
            <h3 className="font-bold text-accent">{selectedEdge.label.replace(/_/g, " ")}</h3>
            <div className="bg-muted/50 rounded p-2 text-xs font-mono">
              <div className="text-primary">{selectedEdge.from}</div>
              <div className="text-center py-1 text-muted-foreground">↓</div>
              <div className="text-primary">{selectedEdge.to}</div>
            </div>
            <p className="text-sm italic border-l-2 border-primary/30 pl-3">
              {selectedEdge.explanation}
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
              <User className="h-3 w-3" /> {selectedEdge.source}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground opacity-50">
            <Info className="h-8 w-8 mb-2" />
            <p className="text-xs">Select a node or connection to view details.</p>
          </div>
        )}
      </div>
    </div>
  );
}
