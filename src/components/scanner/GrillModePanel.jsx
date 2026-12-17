import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Flame, Loader2, Mic, MicOff, Send, Timer } from "lucide-react";
import { toast } from "sonner";
import { generateGrillQuestions } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function GrillModePanel({ statement, knownFacts, grillQa, onGrillQaChange, disabled }) {
  const [questions, setQuestions] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [loadingQs, setLoadingQs] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [listening, setListening] = useState(false);

  const qStartRef = useRef(0);
  const tickRef = useRef(null);
  const recRef = useRef(null);

  const fetchQuestions = useServerFn(generateGrillQuestions);

  useEffect(() => {
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const startStopwatch = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    qStartRef.current = Date.now();
    setElapsedMs(0);
    tickRef.current = setInterval(() => {
      setElapsedMs(Date.now() - qStartRef.current);
    }, 80);
  };

  const handleStartGrill = async () => {
    if (!statement?.trim() || statement.trim().length < 5) {
      toast.error("Enter or speak your initial claim first so the AI can grill you on it.");
      return;
    }
    setLoadingQs(true);
    try {
      const res = await fetchQuestions({
        data: { statement: statement.trim(), known_facts: knownFacts || "" },
      });
      setQuestions(res.questions || []);
      setActiveIdx(0);
      setAnswer("");
      onGrillQaChange([]);
      startStopwatch();
      toast.success("Cognitive-load Grill Mode active — answer fast!");
    } catch {
      toast.error("Could not generate follow-up questions.");
    } finally {
      setLoadingQs(false);
    }
  };

  const toggleMic = () => {
    if (listening && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Speech recognition not supported in this browser; type your answer.");
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + " ";
      setAnswer(text.trim());
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleSubmitAnswer = () => {
    if (!answer.trim()) return;
    const latency = Math.max(200, Date.now() - qStartRef.current);
    const currentQ = questions[activeIdx];
    const nextQa = [
      ...grillQa,
      { question: currentQ.question, answer: answer.trim(), latency_ms: latency },
    ];
    onGrillQaChange(nextQa);
    setAnswer("");

    if (activeIdx + 1 < questions.length) {
      setActiveIdx(activeIdx + 1);
      startStopwatch();
    } else {
      if (tickRef.current) clearInterval(tickRef.current);
      toast.success("All 3 Grill Mode answers logged with response latency!");
    }
  };

  const completed = questions.length > 0 && grillQa.length >= questions.length;
  const activeQ = questions[activeIdx];

  return (
    <div className="rounded-xl border border-caution/35 bg-caution/5 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-heading text-sm font-semibold text-foreground">
            <Flame className="h-4 w-4 text-caution" />
            <span>Active Follow-Up Grill Mode (Beat Good Liars)</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Fires 3 unexpected cognitive-load trap questions and measures response latency (ms) &amp; contradictions.
          </p>
        </div>

        {questions.length === 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleStartGrill}
            disabled={disabled || loadingQs}
          >
            {loadingQs ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Flame className="mr-1.5 h-3.5 w-3.5 text-caution" />}
            Start 3-Question Grill
          </Button>
        )}
      </div>

      {questions.length > 0 && !completed && activeQ && (
        <div className="rounded-xl border border-border bg-card p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono uppercase text-caution font-bold">
              TRAP #{activeIdx + 1} / {questions.length} · {activeQ.tactic}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-primary font-semibold">
              <Timer className="h-3.5 w-3.5" />
              {(elapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
          <p className="font-heading text-sm sm:text-base font-semibold text-foreground">
            “{activeQ.question}”
          </p>
          <div className="flex gap-2">
            <Input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmitAnswer()}
              placeholder="Answer quickly (type or tap mic)..."
              className="bg-background/80"
            />
            <Button type="button" variant={listening ? "destructive" : "secondary"} size="icon" onClick={toggleMic}>
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            <Button type="button" size="sm" onClick={handleSubmitAnswer} disabled={!answer.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {completed && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-truth">
            <CheckCircle2 className="h-4 w-4" />
            3 COGNITIVE-LOAD RESPONSES LOCKED FOR ANALYSIS
          </div>
          <div className="grid gap-1.5 text-xs">
            {grillQa.map((qa, i) => (
              <div key={i} className="rounded-lg border border-border/70 bg-background/60 px-3 py-2 flex items-center justify-between gap-2">
                <span className="truncate text-foreground/90">
                  <strong>Q{i + 1}:</strong> {qa.answer}
                </span>
                <span className="font-mono text-[10px] text-caution shrink-0">{qa.latency_ms}ms</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
