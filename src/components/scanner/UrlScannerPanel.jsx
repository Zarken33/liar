import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  Layers,
  Link2,
  Loader2,
  Play,
  Radio,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { analyzeVideoUrl, resolveVideoUrl } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import LiveUrlStage from "@/components/scanner/LiveUrlStage";
import { cn } from "@/lib/utils";

const GUINEA_PIG_URL = "https://www.instagram.com/reel/Dg_jD7hhtrs/?lqvp=MWd6YmVraWNmeHY2eQ==";

export default function UrlScannerPanel({ knownFacts, customTitle, onOpenScanDossier }) {
  const [subMode, setSubMode] = useState("live"); // "live" | "bulk"

  // Live mode state
  const [singleUrl, setSingleUrl] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [liveMeta, setLiveMeta] = useState(null);
  const [liveScan, setLiveScan] = useState(null);
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveStage, setLiveStage] = useState("");

  // Silent bulk queue state
  const [bulkInput, setBulkInput] = useState("");
  const [bulkJobs, setBulkJobs] = useState([]);
  const [bulkRunning, setBulkRunning] = useState(false);

  const callResolve = useServerFn(resolveVideoUrl);
  const callAnalyzeUrl = useServerFn(analyzeVideoUrl);

  const handleLoadGuineaPig = () => {
    if (subMode === "live") {
      setSingleUrl(GUINEA_PIG_URL);
      toast.success("Loaded Instagram Reel guinea pig — click Watch & Analyze Live!");
    } else {
      setBulkInput((prev) => (prev.trim() ? `${prev.trim()}\n${GUINEA_PIG_URL}` : GUINEA_PIG_URL));
      toast.success("Added Instagram Reel guinea pig to silent bulk queue!");
    }
  };

  const handleStartLiveAnalysis = async () => {
    const trimmed = singleUrl.trim();
    if (!trimmed || liveRunning) return;
    setLiveRunning(true);
    setLiveScan(null);
    setLiveMeta(null);
    setLiveStage("Resolving video link, platform embed & extracting public claims...");

    try {
      const meta = await callResolve({ data: { url: trimmed } });
      setLiveMeta(meta);
      setLiveStage(
        meta.caption
          ? `Extracted ${meta.caption.length} chars from ${meta.author} — fact-checking every claim live...`
          : `Resolved ${meta.platform.toUpperCase()} link — running live web fact-check & manipulation scan...`,
      );

      const { scan } = await callAnalyzeUrl({
        data: {
          url: trimmed,
          extra_notes: extraNotes.trim(),
          known_facts: knownFacts || "",
          custom_title: customTitle || "",
        },
      });

      setLiveScan(scan);
      toast.success("Live link analysis complete and saved to Case History!");
    } catch (err) {
      toast.error(err?.message || "Could not analyze this URL. Check that it is a public video link.");
    } finally {
      setLiveRunning(false);
      setLiveStage("");
    }
  };

  const handleRunSilentBulk = async () => {
    const urls = bulkInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^https?:\/\//i.test(l))
      .slice(0, 10);

    if (urls.length === 0) {
      toast.error("Paste at least one valid http(s) Instagram, YouTube, TikTok, or MP4 link.");
      return;
    }

    const initialJobs = urls.map((url, idx) => ({
      id: `job-${Date.now()}-${idx}`,
      url,
      status: "queued", // queued | scanning | done | error
      scan: null,
      error: "",
    }));
    setBulkJobs(initialJobs);
    setBulkRunning(true);
    toast.success(`Silent bulk analysis started for ${urls.length} link${urls.length > 1 ? "s" : ""}...`);

    for (let i = 0; i < initialJobs.length; i++) {
      const job = initialJobs[i];
      setBulkJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: "scanning" } : j)));
      try {
        const { scan } = await callAnalyzeUrl({
          data: {
            url: job.url,
            known_facts: knownFacts || "",
          },
        });
        setBulkJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: "done", scan } : j)));
      } catch (err) {
        setBulkJobs((prev) =>
          prev.map((j) =>
            j.id === job.id ? { ...j, status: "error", error: err?.message || "Failed to analyze link" } : j,
          ),
        );
      }
    }

    setBulkRunning(false);
    toast.success("Silent bulk analysis complete — detailed reports are ready!");
  };

  const completedJobs = bulkJobs.filter((j) => j.status === "done" && j.scan);
  const deceptiveBulkCount = completedJobs.filter((j) => j.scan.verdict === "deceptive").length;
  const avgBulkTruth = completedJobs.length
    ? Math.round(
        completedJobs.reduce((acc, j) => acc + (Number(j.scan.global_truth_score) || 0), 0) / completedJobs.length,
      )
    : 0;

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Live On-Screen vs Silent Bulk Queue */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-border bg-background/70 p-1">
          <button
            type="button"
            onClick={() => setSubMode("live")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
              subMode === "live" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Radio className="h-3.5 w-3.5" />
            Live On-Screen Analysis
          </button>
          <button
            type="button"
            onClick={() => setSubMode("bulk")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
              subMode === "bulk" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Silent Bulk Queue
          </button>
        </div>

        <Button type="button" variant="secondary" size="sm" onClick={handleLoadGuineaPig} disabled={liveRunning || bulkRunning}>
          <FlaskConical className="mr-1.5 h-3.5 w-3.5 text-primary" />
          Load IG Guinea Pig Reel
        </Button>
      </div>

      {subMode === "live" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Globe className="h-4 w-4 text-primary shrink-0" />
              <span>Paste any Instagram Reel, YouTube, TikTok, or direct MP4/WebM video link to watch &amp; analyze live.</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={singleUrl}
                  onChange={(e) => setSingleUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleStartLiveAnalysis()}
                  placeholder="https://www.instagram.com/reel/... or https://youtube.com/watch?v=..."
                  disabled={liveRunning}
                  className="pl-9 bg-card"
                />
              </div>
              <Button type="button" onClick={handleStartLiveAnalysis} disabled={!singleUrl.trim() || liveRunning}>
                {liveRunning ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Analyzing Live...
                  </>
                ) : (
                  <>
                    <Play className="mr-1.5 h-4 w-4" />
                    Watch &amp; Analyze Live
                  </>
                )}
              </Button>
            </div>

            <Textarea
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              rows={2}
              disabled={liveRunning}
              placeholder="Optional: paste any extra spoken quote from the video not included in the caption..."
              className="bg-card/80 text-xs"
            />
          </div>

          {(liveMeta || liveRunning) && (
            <LiveUrlStage
              meta={liveMeta}
              scan={liveScan}
              analyzing={liveRunning}
              stageText={liveStage}
              onOpenFullReport={() => liveScan && onOpenScanDossier?.(liveScan)}
              onUpgradedScan={(fullScan) => onOpenScanDossier?.(fullScan)}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Layers className="h-4 w-4 text-primary shrink-0" />
                <span>Paste up to 10 links (one per line). They run silently in the background and save full dossiers.</span>
              </div>
              {bulkJobs.length > 0 && !bulkRunning && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setBulkJobs([])}>
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  Clear Queue
                </Button>
              )}
            </div>

            <Textarea
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              rows={4}
              disabled={bulkRunning}
              placeholder={`https://www.instagram.com/reel/Dg_jD7hhtrs/\nhttps://www.youtube.com/watch?v=...\nhttps://example.com/clip.mp4`}
              className="bg-card font-mono text-xs"
            />

            <Button type="button" className="w-full" onClick={handleRunSilentBulk} disabled={!bulkInput.trim() || bulkRunning}>
              {bulkRunning ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Running Silent Bulk Analysis ({completedJobs.length}/{bulkJobs.length} Done)...
                </>
              ) : (
                <>
                  <Layers className="mr-2 h-4 w-4" />
                  Run Silent Bulk Analysis
                </>
              )}
            </Button>
          </div>

          {bulkJobs.length > 0 && (
            <div className="space-y-3">
              {completedJobs.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-border bg-background/70 p-3">
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">Processed</div>
                    <div className="font-mono text-xl font-bold">
                      {completedJobs.length}/{bulkJobs.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-background/70 p-3">
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">Deceptive Flagged</div>
                    <div className="font-mono text-xl font-bold text-deception">{deceptiveBulkCount}</div>
                  </div>
                  <div className="rounded-xl border border-border bg-background/70 p-3">
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">Avg Global Truth</div>
                    <div className="font-mono text-xl font-bold text-primary">{avgBulkTruth}%</div>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {bulkJobs.map((job) => {
                  const s = job.scan;
                  const isDeceptive = s?.verdict === "deceptive";
                  const isTruthful = s?.verdict === "truthful";
                  return (
                    <div
                      key={job.id}
                      className="rounded-xl border border-border bg-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {job.status === "queued" && (
                            <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                              QUEUED
                            </span>
                          )}
                          {job.status === "scanning" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[10px] text-primary">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              SCANNING SILENTLY...
                            </span>
                          )}
                          {job.status === "error" && (
                            <span className="rounded-full border border-deception/40 bg-deception/15 px-2 py-0.5 font-mono text-[10px] text-deception">
                              ERROR
                            </span>
                          )}
                          {job.status === "done" && s && (
                            <>
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
                                  isDeceptive
                                    ? "border-deception/40 bg-deception/15 text-deception"
                                    : isTruthful
                                      ? "border-truth/40 bg-truth/15 text-truth"
                                      : "border-caution/40 bg-caution/15 text-caution",
                                )}
                              >
                                {isDeceptive ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                                {s.verdict}
                              </span>
                              <span className="font-mono text-[10px] text-primary">
                                TRUTH {Math.round(s.global_truth_score ?? 50)}% · CERTAINTY {Math.round(s.certainty_score ?? 0)}%
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {(s.statement_breakdown || []).length} claims
                              </span>
                            </>
                          )}
                        </div>

                        <div className="truncate text-xs font-medium text-foreground">
                          {s?.title || job.url}
                        </div>
                        {job.error && <p className="text-[11px] text-deception">{job.error}</p>}
                        {s?.summary && <p className="text-[11px] text-muted-foreground line-clamp-1">{s.summary}</p>}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-primary p-1.5"
                          aria-label="Open original link"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        {job.status === "done" && s && (
                          <Button type="button" size="sm" variant="secondary" onClick={() => onOpenScanDossier?.(s)}>
                            <FileText className="mr-1.5 h-3.5 w-3.5" />
                            Detailed Report
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
