import { Fragment, useEffect, useState } from "react";
import type { HostAdapter } from "../../host/adapter";
import type { QueueItem, QueueStatus } from "../../schema/queue-item";
import { formatDate } from "../host";
import { DEMO_NOTICE } from "../config/features";

const STATUSES: QueueStatus[] = [
  "New",
  "Triage",
  "Waiting on requester",
  "In build",
  "Delivered",
  "Closed",
];

export default function QueueView({ host, demo = false }: { host: HostAdapter; demo?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [status, setStatus] = useState<QueueStatus | "">("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(null);
    host
      .listRequests(status ? { status } : undefined)
      .then(setItems)
      .catch(() => setError("We could not load the Build Queue. Refresh the page to try again."));
  }, [host, status]);

  return (
    <section className="card">
      <div className="card-title spread">
        <h2>Build Queue</h2>
        <label className="small">
          Status{" "}
          <select value={status} onChange={(e) => setStatus(e.target.value as QueueStatus | "")}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">{demo ? DEMO_NOTICE : "i-Tech admins only. Requests from every client organization arrive here."}</p>
      {error && <p className="error-inline">{error}</p>}
      {!error && items === null && <p className="muted">Loading the queue</p>}
      {items && items.length === 0 && (
        <div className="empty">
          <p>No requests{status ? ` with status "${status}"` : ""}.</p>
        </div>
      )}
      {items && items.length > 0 && (
        <table className="grid">
          <thead>
            <tr>
              <th>ID</th>
              <th>Organization</th>
              <th>Requester</th>
              <th>Request</th>
              <th>Kind</th>
              <th>Tier</th>
              <th>Status</th>
              <th>{demo ? "Saved" : "Submitted"}</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {items.map((q) => (
              <Fragment key={q.id}>
              <tr>
                <td>{q.id}</td>
                <td>{q.blueprint.requester.orgName}</td>
                <td>{q.blueprint.requester.name}</td>
                <td>{q.blueprint.task}</td>
                <td>{q.kind}</td>
                <td>{String(q.blueprint.routing.tier)}</td>
                <td>{demo ? (q.status === "New" ? "Saved in this browser, not sent" : q.status) : q.status}</td>
                <td>{formatDate(q.submittedAt)}</td>
                <td>
                  <button type="button" className="link-btn" aria-expanded={!!open[q.id]} onClick={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))}>
                    {open[q.id] ? "Hide" : "Details"}
                  </button>
                </td>
              </tr>
              {open[q.id] && (
                <tr>
                  <td colSpan={9}>
                    <div className="small"><strong>Blueprint inputs</strong></div>
                    <ul className="reasons">
                      {q.blueprint.inputs.length
                        ? q.blueprint.inputs.map((i, n) => <li key={n}><strong>{i.system}:</strong> {i.scope}</li>)
                        : <li className="muted">None</li>}
                    </ul>
                    <div className="small"><strong>Internal notes</strong> (includes technical answers)</div>
                    <ul className="reasons">
                      {q.internal.notes.length
                        ? q.internal.notes.map((n, k) => <li key={k}>{n}</li>)
                        : <li className="muted">None</li>}
                    </ul>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
