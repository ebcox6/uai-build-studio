import type { UaiUser } from "../../host/adapter";

const FLOW = [
  { key: "trigger", label: "Trigger", hint: "When it runs" },
  { key: "sources", label: "Sources", hint: "Where the information comes from" },
  { key: "steps", label: "Steps", hint: "What happens to it" },
  { key: "output", label: "Output", hint: "What comes out and where it goes" },
  { key: "review", label: "Review", hint: "Who checks it" },
];

const COMPONENTS = [
  "Saved prompt",
  "Knowledge vault",
  "Project",
  "Skill",
  "Scheduled task",
  "Saved tool",
  "Connector",
  "Image Studio",
];

export default function DesignView({ user }: { user: UaiUser | null }) {
  const school = user?.orgType === "school";

  return (
    <div className="split">
      <section className="card">
        <div className="card-title">
          <span className="step-num">01</span>
          <h2>Design your agent, task or automation</h2>
        </div>
        <p>
          Answer a few plain-language questions about the work you want help with. Your blueprint
          builds on the right as you go.
        </p>
        <ol className="how">
          <li>
            <strong>Tell us the outcome.</strong> What changes for you when this works.
          </li>
          <li>
            <strong>Walk through the work.</strong> Where the information lives, what should happen,
            and who reviews it.
          </li>
          <li>
            <strong>Get your result.</strong> A step-by-step guide, a ready-made build, or a request
            sent to the i-Tech team.
          </li>
        </ol>
        <p className="muted">
          {school
            ? "Examples will be tailored for schools."
            : "Examples will be tailored to your area of work."}
        </p>
        <button className="btn" disabled>
          Start designing
        </button>
        <p className="muted small">The interview arrives in Part 2.</p>
      </section>

      <section className="card">
        <div className="card-title">
          <span className="step-num">02</span>
          <h2>Live blueprint</h2>
        </div>
        <div className="flow">
          {FLOW.map((f) => (
            <div className="flow-step" key={f.key}>
              <div className="flow-label">{f.label}</div>
              <div className="muted small">{f.hint}: not set yet</div>
            </div>
          ))}
        </div>
        <h3 className="sub">Components</h3>
        <div className="chips">
          {COMPONENTS.map((c) => (
            <span className="chip" key={c}>
              {c}
            </span>
          ))}
        </div>
        <h3 className="sub">Build path</h3>
        <p className="muted">Not scored yet.</p>
      </section>
    </div>
  );
}
