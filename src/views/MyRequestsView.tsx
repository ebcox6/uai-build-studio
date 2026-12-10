import { useEffect, useState } from "react";
import type { HostAdapter } from "../../host/adapter";
import type { RequesterView } from "../../schema/queue-item";
import { formatDate } from "../host";
import { requesterStatus } from "../../schema/states";

export default function MyRequestsView({ host }: { host: HostAdapter }) {
  const [items, setItems] = useState<RequesterView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    host
      .listMyRequests()
      .then(setItems)
      .catch(() => setError("We could not load your requests. Refresh the page to try again."));
  }, [host]);

  return (
    <section className="card">
      <div className="card-title">
        <h2>My requests</h2>
      </div>
      {error && <p className="error-inline">{error}</p>}
      {!error && items === null && <p className="muted">Loading your requests</p>}
      {items && items.length === 0 && (
        <div className="empty">
          <p>You have no requests yet.</p>
          <p className="small">Requests you send to the i-Tech team from the Design tab appear here with their status.</p>
        </div>
      )}
      {items && items.length > 0 && (
        <table className="grid">
          <thead>
            <tr>
              <th>Request</th>
              <th>What you asked for</th>
              <th>Type</th>
              <th>Status</th>
              <th>Submitted</th>
              <th>Last update</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.blueprint.task}</td>
                <td>{r.kind}</td>
                <td>{requesterStatus(r.status)}</td>
                <td>{formatDate(r.submittedAt)}</td>
                <td>{formatDate(r.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
