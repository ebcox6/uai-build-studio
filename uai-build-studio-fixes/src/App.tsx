import { useEffect, useState } from "react";
import type { HostAdapter, UaiUser } from "../host/adapter";
import { resolveHost, type HostMode } from "./host";
import DesignView from "./views/DesignView";
import MyRequestsView from "./views/MyRequestsView";
import QueueView from "./views/QueueView";
import { isDemoEnv } from "./config/features";

type Tab = "design" | "mine" | "queue";
const LOGO = `${import.meta.env.BASE_URL}uai-logo.png`;

function Logo({ className }: { className: string }) {
  return <img src={LOGO} alt="UAi by i-Tech" className={className} onError={(e) => { e.currentTarget.style.display = "none"; }} />;
}

export default function App() {
  const [mode, setMode] = useState<HostMode | "loading">("loading");
  const [host, setHost] = useState<HostAdapter | null>(null);
  const [user, setUser] = useState<UaiUser | null>(null);
  const [tab, setTab] = useState<Tab>("design");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const resolved = await resolveHost();
      setMode(resolved.mode);
      setHost(resolved.host);
      if (resolved.host) {
        try { setUser(await resolved.host.getUser()); }
        catch { setError("We could not load your UAi profile. Refresh the page or contact i-Tech Support."); }
      }
    })();
  }, []);

  if (mode === "loading" || mode === "locked" || !host) {
    return (
      <div className="center-screen">
        <div className="locked">
          <Logo className="locked-logo" />
          <h1>Build Studio</h1>
          {mode === "loading" ? <p className="muted">Loading</p> : (
            <>
              <p>Open UAi Build Studio from inside UnifiedAI.</p>
              <p className="muted small">Sign in to UnifiedAI and use the Build Studio link in the sidebar.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: Tab; label: string; show: boolean }> = [
    { id: "design", label: "Design", show: true },
    { id: "mine", label: "My requests", show: true },
    { id: "queue", label: "Build Queue", show: !!user?.isItechAdmin },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Logo className="brand-logo" /><span className="brand-name">Build Studio</span></div>
        <nav className="tabs" aria-label="Build Studio sections">
          {tabs.filter((t) => t.show).map((t) => (
            <button key={t.id} className={`tab${tab === t.id ? " active" : ""}`} aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </nav>
        <div className="who">{user ? `${user.name} · ${user.orgName}` : ""}</div>
      </header>
      {mode === "demo" && <div className="demo-banner">Demo mode. This version uses sample data, and nothing you enter is sent to i-Tech.</div>}
      {error && <div className="error">{error}</div>}
      <main className="content">
        {tab === "design" && <DesignView user={user} host={host} onOpenRequests={() => setTab("mine")} />}
        {tab === "mine" && <MyRequestsView host={host} demo={isDemoEnv(user?.userId)} />}
        {tab === "queue" && user?.isItechAdmin && <QueueView host={host} demo={isDemoEnv(user?.userId)} />}
      </main>
      <footer className="footer">i-Tech Support · UAi Build Studio · Version 0.9 (Parts 1 to 4 of 6)</footer>
    </div>
  );
}
