import { useEffect, useRef, useState } from "react";

type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null;
};
type RecognizerCtor = new () => Recognizer;

function getRecognizer(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as RecognizerCtor | null;
}

const OS_TIP = "To talk instead of type, use your computer's dictation: Windows key + H, or on a Mac, Edit → Start Dictation.";

// Speech to text in the browser. Falls back to a tip about the computer's own dictation.
export default function Dictation({ onText }: { onText: (t: string) => void }) {
  const Ctor = getRecognizer();
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("");
  const rec = useRef<Recognizer | null>(null);
  useEffect(() => () => rec.current?.stop(), []);

  if (!Ctor) return <p className="small muted">{OS_TIP}</p>;
  const C = Ctor;

  function start() {
    const r = new C();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let t = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
      if (t.trim()) onText(t.trim());
    };
    r.onerror = (e) => {
      setOn(false);
      setMsg(e.error === "not-allowed" || e.error === "service-not-allowed"
        ? `The microphone is blocked here. ${OS_TIP}`
        : "Recording stopped. Try again, or type instead.");
    };
    r.onend = () => setOn(false);
    try { r.start(); rec.current = r; setOn(true); setMsg("Listening. Talk it through, then click Stop."); }
    catch { setMsg(OS_TIP); }
  }

  function stop() { rec.current?.stop(); setOn(false); setMsg(""); }

  return (
    <div className="dictate">
      <button type="button" className={`btn-ghost mic${on ? " on" : ""}`} aria-pressed={on} onClick={on ? stop : start}>
        {on ? "■ Stop" : "🎤 Talk instead"}
      </button>
      {msg && <span className="small muted" aria-live="polite">{msg}</span>}
    </div>
  );
}
