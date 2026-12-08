import { useEffect, useState } from "react";
import type { HostAdapter } from "../../host/adapter";
import type { QueueItem, QueueStatus } from "../../schema/queue-item";
import { formatDate } from "../host";

const STATUSES: QueueStatus[] = [
  "New",
  "Triage",
  "Waiting on requester",
  "In build",
  "Delivered",
  "Closed",
];

export default function QueueView({ host }: { host: HostAdapter }) {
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
      <p className="muted small">i-Tech admins only. Requests from every client organization arrive here.</p>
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
              <th>Submitted</th>
            </tr>
          </thead>
          <tbody>
            {items.map((q) => (
              <tr key={q.id}>
                <td>{q.id}</td>
                <td>{q.blueprint.requester.orgName}</td>
                <td>{q.blueprint.requester.name}</td>
                <td>{q.blueprint.task}</td>
                <td>{q.kind}</td>
                <td>{String(q.blueprint.routing.tier)}</td>
                <td>{q.status}</td>
                <td>{formatDate(q.submittedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
