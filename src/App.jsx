import { useState, useCallback, useRef } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function uploadAudit(file, datasetName) {
  const form = new FormData();
  form.append("file", file);
  form.append("dataset_name", datasetName || file.name.replace(".csv", ""));
  const res = await fetch(`${API_BASE}/audit/upload`, { method: "POST", body: form });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || "Upload failed"); }
  return res.json();
}
async function fetchAudit(id) {
  const res = await fetch(`${API_BASE}/audit/${id}/summary`);
  if (!res.ok) throw new Error("Could not load audit");
  return res.json();
}

const DEMO = {
  audit_id: "demo", dataset_name: "patient_support_tickets.csv",
  records_audited: 48320,
  health_score: { score: 61, label: "Needs attention" },
  issues_summary: { high: 2, medium: 2, low: 0 },
  findings: [
    { check: "Duplicate Detection", severity: "high",
      business_impact: "28% of your dataset contains duplicate records. Your model will see the same cases 3–4× more than others, becoming overconfident on patterns that don't reflect real-world distribution.",
      suggested_action: "Deduplicate on patient_id + note_text within a 24-hour window. Estimated clean records after fix: ~34,600.",
      cost_of_ignoring: "Eval metrics will look better than production performance. Model confidence scores will be systematically inflated.",
      fix_code: `import pandas as pd\n\ndf = pd.read_csv("your_dataset.csv")\nbefore = len(df)\ndf_clean = df.drop_duplicates(subset=['patient_id','note_text'], keep='first')\nprint(f"Removed: {before - len(df_clean)} duplicates")\ndf_clean.to_csv("your_dataset_clean.csv", index=False)` },
    { check: "Label Consistency", severity: "high",
      business_impact: "1,247 records (2.6%) may have incorrect labels. Your model is learning from examples where the assigned label contradicts the patterns in the content — corrupting the decision boundaries it applies in production.",
      suggested_action: "Review the top 200 flagged records. DataGuard's model disagreed with the label at 89%+ confidence. Re-label or exclude before training.",
      cost_of_ignoring: "Model learns incorrect decision logic. Hard to diagnose post-deployment because surface metrics appear normal.",
      fix_code: `import pandas as pd\n\ndf = pd.read_csv("your_dataset.csv")\nflagged = [42, 107, 203, 341, 512, 678, 891, 1024, 1203, 1447]\nflagged_df = df.loc[flagged].copy()\nflagged_df.to_csv("flagged_for_review.csv", index=True)\nprint(f"Exported {len(flagged_df)} records for review")` },
    { check: "Distribution Shift", severity: "medium",
      business_impact: "Vocabulary drift detected between 2022 and 2024 data (KL score 0.847). Your model trains on language patterns that no longer reflect how users communicate today.",
      suggested_action: "Option 1: Retrain on 2024+ data only. Option 2: Normalize older terminology to current vocabulary.",
      cost_of_ignoring: "Strong benchmark numbers will mask weak production performance.",
      fix_code: `import pandas as pd\n\ndf = pd.read_csv("your_dataset.csv")\ndf['created_at'] = pd.to_datetime(df['created_at'])\ndf_recent = df[df['created_at'] >= '2024-01-01']\nprint(f"Records after filter: {len(df_recent)}")\ndf_recent.to_csv("dataset_recent.csv", index=False)` },
    { check: "Missing Field Analysis", severity: "medium",
      business_impact: "'department' field is null in 18% of records. Nulls cluster in Q1 2023 — a pipeline ingestion failure, not random noise.",
      suggested_action: "Backfill from source CRM if available. Otherwise exclude 'department' as a feature or impute by category mode.",
      cost_of_ignoring: "Systematic bias toward complete records. Model underperforms on the user segment affected by the failure.",
      fix_code: `import pandas as pd\n\ndf = pd.read_csv("your_dataset.csv")\ndf['department'] = df['department'].fillna(df['department'].mode()[0])\ndf.to_csv("your_dataset_fixed.csv", index=False)\nprint(f"Fixed {len(df)} records")` },
  ],
};

const sev = {
  high:   { bg: "#FEF2F2", color: "#991B1B", dot: "#EF4444" },
  medium: { bg: "#FFFBEB", color: "#92400E", dot: "#F59E0B" },
  low:    { bg: "#F0FDF4", color: "#166534", dot: "#22C55E" },
};

function Nav({ page, setPage }) {
  const links = ["Home", "Free audit", "Dashboard", "Our story", "Trust center"];
  const ids   = ["home", "audit", "dashboard", "story", "trust"];
  return (
    <header style={{ position: "sticky", top: 0, zIndex: 50, borderBottom: "1px solid #E5E7EB", background: "rgba(255,255,255,0.95)", backdropFilter: "blur(8px)" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 1.5rem", height: 56 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }} onClick={() => setPage("home")}>
          <div style={{ width: 28, height: 28, background: "#4F46E5", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1L1 4.5V9.5L7 13L13 9.5V4.5L7 1Z" stroke="white" strokeWidth="1.5" fill="none"/><circle cx="7" cy="7" r="1.5" fill="white"/></svg>
          </div>
          <span style={{ fontWeight: 600, fontSize: 15, color: "#111827", letterSpacing: "-0.01em" }}>DataGuard</span>
        </div>
        <nav style={{ display: "flex", gap: 4 }}>
          {links.map((l, i) => (
            <button key={l} onClick={() => setPage(ids[i])} style={{
              padding: "6px 12px", borderRadius: 6, fontSize: 13, fontWeight: 500, border: "none", cursor: "pointer",
              background: page === ids[i] ? "#F3F4F6" : "transparent",
              color: page === ids[i] ? "#111827" : "#6B7280",
            }}>{l}</button>
          ))}
        </nav>
        <button onClick={() => setPage("audit")} style={{ background: "#4F46E5", color: "white", border: "none", padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", letterSpacing: "-0.01em" }}>
          Get free audit →
        </button>
      </div>
    </header>
  );
}

function Home({ setPage }) {
  return (
    <div style={{ background: "#FAFAFA" }}>
      {/* Hero */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "5rem 1.5rem 4rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4rem", alignItems: "center" }}>
        <div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#EEF2FF", color: "#4338CA", fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 20, marginBottom: "1.25rem", letterSpacing: "0.01em" }}>
            <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#4F46E5", display: "inline-block" }}></span>
            BUILT FOR AI STARTUPS
          </div>
          <h1 style={{ fontSize: 42, fontWeight: 800, lineHeight: 1.15, color: "#111827", marginBottom: "1.25rem", letterSpacing: "-0.03em" }}>
            Your model is only as good as{" "}
            <span style={{ color: "#4F46E5", position: "relative" }}>the data it trains on</span>
          </h1>
          <p style={{ fontSize: 16, color: "#6B7280", lineHeight: 1.75, marginBottom: "2rem", maxWidth: 420 }}>
            DataGuard catches duplicate records, label errors, distribution shift, and missing fields —
            before you waste weeks training on corrupted data.
          </p>
          <div style={{ display: "flex", gap: 10, marginBottom: "2rem" }}>
            <button onClick={() => setPage("audit")} style={{ background: "#4F46E5", color: "white", border: "none", padding: "12px 22px", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer", letterSpacing: "-0.01em" }}>
              Get a free audit →
            </button>
            <button onClick={() => setPage("dashboard")} style={{ background: "white", color: "#374151", border: "1px solid #E5E7EB", padding: "12px 22px", borderRadius: 10, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>
              See dashboard
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {["Raw data never stored — processed in memory only", "Human review required before any fix is applied", "Local Python library available — nothing leaves your server"].map(t => (
              <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#6B7280" }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6.5" stroke="#10B981"/><path d="M4 7L6 9L10 5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                {t}
              </div>
            ))}
          </div>
        </div>

        {/* Hero card — audit report preview */}
        <div style={{ position: "relative" }}>
          <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, overflow: "hidden", boxShadow: "0 4px 24px rgba(0,0,0,0.06)" }}>
            <div style={{ background: "#1E1B4B", padding: "10px 14px", display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#EF4444" }}/>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#F59E0B" }}/>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#10B981" }}/>
              <span style={{ marginLeft: 8, fontSize: 11, color: "#9CA3AF", fontFamily: "monospace" }}>DataGuard Audit Report</span>
            </div>
            <div style={{ padding: "1.25rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "1rem", padding: "0.875rem", background: "#FFFBEB", borderRadius: 10, border: "1px solid #FDE68A" }}>
                <div style={{ width: 52, height: 52, borderRadius: "50%", border: "3px solid #F59E0B", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ fontSize: 18, fontWeight: 700, color: "#92400E", lineHeight: 1 }}>61</span>
                  <span style={{ fontSize: 9, color: "#B45309" }}>/100</span>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Needs attention before training</div>
                  <div style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>2 high · 2 medium issues · 48,320 records</div>
                </div>
              </div>
              {[
                { sev: "high", title: "28% duplicate records", desc: "Model overweights repeated patterns" },
                { sev: "high", title: "1,247 mislabeled records", desc: "Corrupts decision boundaries in prod" },
                { sev: "medium", title: "Distribution shift detected", desc: "KL divergence score 0.847" },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", gap: 10, padding: "8px 0", borderBottom: i < 2 ? "1px solid #F3F4F6" : "none", alignItems: "flex-start" }}>
                  <span style={{ fontSize: 10, fontWeight: 600, padding: "2px 7px", borderRadius: 20, background: sev[item.sev].bg, color: sev[item.sev].color, whiteSpace: "nowrap", marginTop: 1 }}>{item.sev.toUpperCase()}</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#111827" }}>{item.title}</div>
                    <div style={{ fontSize: 11, color: "#9CA3AF" }}>{item.desc}</div>
                  </div>
                </div>
              ))}
              <div style={{ marginTop: "0.875rem", padding: "0.75rem", background: "#EEF2FF", borderRadius: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "#3730A3", marginBottom: 3 }}>Fix these before training</div>
                <div style={{ fontSize: 11, color: "#6366F1" }}>Estimated improvement: 15–25% better eval performance</div>
              </div>
            </div>
          </div>
          {/* Floating badge */}
          <div style={{ position: "absolute", top: -12, right: -12, background: "#10B981", color: "white", fontSize: 11, fontWeight: 700, padding: "6px 12px", borderRadius: 20, boxShadow: "0 2px 12px rgba(16,185,129,0.4)" }}>
            Training run saved ✓
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <div style={{ borderTop: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB", background: "white" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 0 }}>
          {[["60%","of AI projects fail due to data quality"],["80%","of ML engineer time spent cleaning data"],["$12.9M","average annual cost of bad data"],["<10%","of AI startups have quality tooling"]].map(([val, label], i) => (
            <div key={val} style={{ padding: "1.5rem", textAlign: "center", borderRight: i < 3 ? "1px solid #F3F4F6" : "none" }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#111827", letterSpacing: "-0.03em" }}>{val}</div>
              <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 4, lineHeight: 1.4 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Pain points */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#4F46E5", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>The problem</div>
          <h2 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: "0.75rem" }}>Bad data fails silently</h2>
          <p style={{ fontSize: 15, color: "#6B7280", maxWidth: 480, margin: "0 auto", lineHeight: 1.7 }}>Your model doesn't throw an error when it learns from corrupted data — it just produces wrong predictions in production.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }}>
          {[
            { color: "#EF4444", bg: "#FEF2F2", icon: "⊕", title: "Duplicate records", desc: "Your model sees the same examples multiple times and overweights those patterns — becoming overconfident on cases that don't reflect reality.", impact: "Inflated confidence on repeated cases" },
            { color: "#F59E0B", bg: "#FFFBEB", icon: "⊙", title: "Label errors", desc: "Mislabeled training examples teach your model incorrect decision boundaries that it then applies to real users in production.", impact: "Wrong behavior at critical moments" },
            { color: "#8B5CF6", bg: "#F5F3FF", icon: "⊞", title: "Distribution shift", desc: "Your training data vocabulary no longer matches how users communicate today — strong test scores hiding weak production results.", impact: "Gap between test and production" },
            { color: "#6B7280", bg: "#F9FAFB", icon: "⊟", title: "Missing fields", desc: "Null patterns that cluster around specific dates or sources indicate a pipeline failure — not random noise.", impact: "Systematic bias in predictions" },
          ].map(item => (
            <div key={item.title} style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1.25rem", borderTop: `3px solid ${item.color}` }}>
              <div style={{ width: 36, height: 36, background: item.bg, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, marginBottom: "0.875rem" }}>{item.icon}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>{item.title}</div>
              <p style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.6, marginBottom: 8 }}>{item.desc}</p>
              <div style={{ fontSize: 11, fontWeight: 600, color: item.color }}>↳ {item.impact}</div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section style={{ background: "white", borderTop: "1px solid #E5E7EB", borderBottom: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "4rem 1.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#4F46E5", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>How it works</div>
            <h2 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em" }}>Four steps from data to confidence</h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }}>
            {[
              { n: "01", color: "#4F46E5", title: "Connect your data", desc: "Upload a CSV or connect S3, PostgreSQL, or Snowflake. Under 10 minutes. Raw data processed in memory — never stored." },
              { n: "02", color: "#10B981", title: "Checks run in parallel", desc: "Duplicate detection, label errors, distribution shift, missing fields — all four simultaneously. 50K rows in under 3 minutes." },
              { n: "03", color: "#F59E0B", title: "Plain-English report", desc: "Every issue translated into business impact, not raw stats. Specific fix code included. Human makes the final call." },
              { n: "04", color: "#6366F1", title: "Continuous monitoring", desc: "Every new ingestion checked automatically. Slack alert fires before bad data reaches your training pipeline." },
            ].map((s, i) => (
              <div key={s.n} style={{ position: "relative" }}>
                {i < 3 && <div style={{ position: "absolute", top: 20, left: "calc(100% - 8px)", width: 16, height: 1, background: "#E5E7EB", zIndex: 1 }}/>}
                <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1.25rem" }}>
                  <div style={{ width: 36, height: 36, background: s.color, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "white", marginBottom: "0.875rem" }}>{s.n}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>{s.title}</div>
                  <p style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.6 }}>{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section style={{ maxWidth: 1100, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h2 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: "0.5rem" }}>DataGuard vs your alternatives</h2>
          <p style={{ fontSize: 14, color: "#9CA3AF" }}>Every other option either costs too much, takes too long, or misses the point.</p>
        </div>
        <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #E5E7EB" }}>
                {["Factor","Do nothing","Internal scripts","Hire data engineer","DataGuard"].map((h, i) => (
                  <th key={h} style={{ padding: "14px 16px", textAlign: i === 0 ? "left" : "center", fontWeight: 600, color: i === 4 ? "#4F46E5" : "#6B7280", background: i === 4 ? "#EEF2FF" : "white", fontSize: 12 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ["Setup time","—","1–2 weeks","3–6 months","< 10 min"],
                ["Monthly cost","Free","~$3K eng time","~$15K salary","$299"],
                ["AI-specific checks","✗","~","~","✓"],
                ["Model impact context","✗","✗","~","✓"],
                ["Continuous monitoring","✗","✗","✓","✓"],
                ["Audit trail","✗","✗","~","✓"],
              ].map(([label, ...vals]) => (
                <tr key={label} style={{ borderBottom: "1px solid #F3F4F6" }}>
                  <td style={{ padding: "12px 16px", fontWeight: 500, color: "#374151" }}>{label}</td>
                  {vals.map((v, i) => (
                    <td key={i} style={{ padding: "12px 16px", textAlign: "center", color: i === 3 ? "#4F46E5" : v === "✗" ? "#EF4444" : v === "✓" ? "#10B981" : "#9CA3AF", fontWeight: i === 3 ? 600 : 400, background: i === 3 ? "#F5F3FF" : "white" }}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pricing */}
      <section style={{ background: "white", borderTop: "1px solid #E5E7EB" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "4rem 1.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <h2 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: "0.5rem" }}>Simple pricing</h2>
            <p style={{ fontSize: 14, color: "#9CA3AF" }}>Start with a free audit. No credit card required.</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20, maxWidth: 860, margin: "0 auto" }}>
            {[
              { plan: "Starter", price: "$299", sub: "/month", desc: "For early-stage teams", feats: ["Up to 3 datasets","Full audit report","Email alerts","Auto-fix code"], featured: false },
              { plan: "Team", price: "$799", sub: "/month", desc: "For scaling teams", feats: ["Unlimited datasets","Slack alerts","Pre-training checklist","Priority support"], featured: true },
              { plan: "Enterprise", price: "Custom", sub: "", desc: "For regulated industries", feats: ["Compliance reports","On-premise option","Dedicated support","SLA guarantee"], featured: false },
            ].map(({ plan, price, sub, desc, feats, featured }) => (
              <div key={plan} style={{ border: featured ? "2px solid #4F46E5" : "1px solid #E5E7EB", borderRadius: 16, padding: "1.5rem", background: featured ? "#FAFAFA" : "white", position: "relative" }}>
                {featured && <div style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)", background: "#4F46E5", color: "white", fontSize: 11, fontWeight: 700, padding: "3px 12px", borderRadius: 20, whiteSpace: "nowrap" }}>Most popular</div>}
                <div style={{ fontSize: 13, fontWeight: 600, color: "#6B7280", marginBottom: 4 }}>{plan}</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: "#111827", letterSpacing: "-0.03em", marginBottom: 2 }}>{price}<span style={{ fontSize: 14, fontWeight: 400, color: "#9CA3AF" }}>{sub}</span></div>
                <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: "1.25rem" }}>{desc}</div>
                {feats.map(f => (
                  <div key={f} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: "1px solid #F3F4F6", fontSize: 13, color: "#374151" }}>
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6.5" stroke="#10B981"/><path d="M4 7L6 9L10 5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    {f}
                  </div>
                ))}
                <button onClick={() => setPage("audit")} style={{ width: "100%", marginTop: "1.25rem", padding: "10px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: featured ? "none" : "1px solid #E5E7EB", background: featured ? "#4F46E5" : "white", color: featured ? "white" : "#374151" }}>
                  {plan === "Enterprise" ? "Talk to us" : "Start free audit"}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function Audit() {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [dsName, setDsName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);
  const [open, setOpen] = useState({});
  const [fixes, setFixes] = useState({});
  const fileRef = useRef();

  const handleFile = (f) => {
    if (!f?.name.endsWith(".csv")) { setError("Please upload a CSV file."); return; }
    setFile(f); setDsName(f.name.replace(".csv", "")); setError(null);
  };

  const run = async (demo) => {
    setLoading(true); setError(null); setStep(2);
    try {
      if (demo) {
        await new Promise(r => setTimeout(r, 2200));
        setReport(DEMO);
      } else {
        const init = await uploadAudit(file, dsName);
        const full = await fetchAudit(init.audit_id);
        setReport(full);
      }
      setStep(3);
    } catch (e) {
      setError(e.message); setStep(1);
    } finally { setLoading(false); }
  };

  const reset = () => { setStep(1); setFile(null); setReport(null); setOpen({}); setFixes({}); setError(null); };

  const steps = ["Upload", "Checking", "Report", "Next steps"];
  const scoreColor = report ? (report.health_score.score >= 85 ? "#10B981" : report.health_score.score >= 65 ? "#F59E0B" : "#EF4444") : "#6B7280";

  return (
    <div style={{ background: "#F9FAFB", minHeight: "100vh" }}>
      <div style={{ maxWidth: 680, margin: "0 auto", padding: "2.5rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: 6 }}>Free data audit</h1>
          <p style={{ fontSize: 14, color: "#6B7280" }}>Find out what's wrong with your training data before your model learns it</p>
        </div>

        {/* Progress */}
        <div style={{ display: "flex", marginBottom: "2rem" }}>
          {steps.map((label, i) => {
            const n = i + 1;
            const done = step > n; const active = step === n;
            return (
              <div key={label} style={{ flex: 1, textAlign: "center", position: "relative" }}>
                {i < steps.length - 1 && <div style={{ position: "absolute", top: 13, left: "50%", width: "100%", height: 2, background: done ? "#4F46E5" : "#E5E7EB", zIndex: 0 }}/>}
                <div style={{ width: 26, height: 26, borderRadius: "50%", margin: "0 auto 6px", background: done || active ? "#4F46E5" : "white", border: `2px solid ${done || active ? "#4F46E5" : "#E5E7EB"}`, color: done || active ? "white" : "#9CA3AF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, position: "relative", zIndex: 1 }}>
                  {done ? "✓" : n}
                </div>
                <span style={{ fontSize: 11, color: active ? "#374151" : "#9CA3AF", fontWeight: active ? 600 : 400 }}>{label}</span>
              </div>
            );
          })}
        </div>

        {/* Step 1 */}
        {step === 1 && (
          <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, padding: "1.75rem" }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>Upload your dataset</h2>
            <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6, marginBottom: "1.25rem" }}>Upload a CSV file. Everything is processed in memory — your raw data is never stored on our servers.</p>

            <div onClick={() => fileRef.current?.click()}
              onDrop={(e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); }}
              onDragOver={(e) => e.preventDefault()}
              style={{ border: `2px dashed ${file ? "#4F46E5" : "#E5E7EB"}`, borderRadius: 12, padding: "2.5rem 1rem", textAlign: "center", cursor: "pointer", background: file ? "#F5F3FF" : "#FAFAFA", marginBottom: "1rem", transition: "all 0.15s" }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>↑</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: file ? "#4F46E5" : "#374151" }}>{file ? file.name : "Click to upload or drag and drop"}</div>
              <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>CSV · up to 100,000 rows</div>
              <input ref={fileRef} type="file" accept=".csv" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
            </div>

            {file && (
              <div style={{ marginBottom: "1rem" }}>
                <label style={{ fontSize: 12, fontWeight: 500, color: "#374151", display: "block", marginBottom: 4 }}>Dataset name</label>
                <input value={dsName} onChange={e => setDsName(e.target.value)} style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #E5E7EB", fontSize: 13, color: "#111827", outline: "none" }} />
              </div>
            )}

            {error && <div style={{ fontSize: 12, color: "#991B1B", padding: "8px 12px", background: "#FEF2F2", borderRadius: 8, marginBottom: "1rem", border: "1px solid #FECACA" }}>{error}<br/><span style={{ color: "#6B7280" }}>No backend? Click "Try demo audit" instead.</span></div>}

            <div style={{ display: "flex", gap: 10, marginBottom: "1rem" }}>
              {file && <button onClick={() => run(false)} disabled={loading} style={{ background: "#4F46E5", color: "white", border: "none", padding: "10px 20px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Run audit</button>}
              <button onClick={() => run(true)} style={{ background: "white", color: "#374151", border: "1px solid #E5E7EB", padding: "10px 20px", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>Try demo audit →</button>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1.25rem", paddingTop: "1rem", borderTop: "1px solid #F3F4F6" }}>
              {["Processed in memory only","Raw data never stored","Human review required"].map(t => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#9CA3AF" }}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5.5" stroke="#10B981"/><path d="M3.5 6L5 7.5L8.5 4" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  {t}
                </div>
              ))}
            </div>

            <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid #F3F4F6" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 500 }}>Or connect directly</div>
                <span style={{ fontSize: 10, fontWeight: 600, color: "#6366F1", background: "#EEF2FF", padding: "2px 8px", borderRadius: 20 }}>Coming soon</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {["Amazon S3", "PostgreSQL", "Snowflake"].map(s => (
                  <button key={s} title="Coming soon — use CSV upload for now" style={{ flex: 1, padding: "7px", border: "1px dashed #E5E7EB", borderRadius: 8, fontSize: 12, color: "#C4C4C4", background: "#FAFAFA", cursor: "not-allowed", fontWeight: 500 }}>{s}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, padding: "1.75rem" }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>Running checks</h2>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: "1.25rem" }}>
              Analyzing <strong style={{ color: "#111827" }}>{dsName || "your dataset"}</strong>
            </p>
            {[
              ["Duplicate detection", "Exact + near-duplicate via hashing and cosine similarity"],
              ["Label consistency", "Confident learning mislabel detection via TF-IDF + cleanlab"],
              ["Distribution shift", "KL divergence across time periods and vocabulary"],
              ["Missing field analysis", "Null clustering by date, source, and pipeline"],
            ].map(([name, desc], i) => (
              <div key={name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: i < 3 ? "1px solid #F3F4F6" : "none" }}>
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#EEF2FF", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ fontSize: 14, animation: "spin 1s linear infinite", display: "inline-block" }}>◌</span>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{name}</div>
                  <div style={{ fontSize: 11, color: "#9CA3AF" }}>{desc}</div>
                </div>
                <span style={{ fontSize: 11, color: "#4F46E5", fontWeight: 500 }}>Running…</span>
              </div>
            ))}
            <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
          </div>
        )}

        {/* Step 3 */}
        {step === 3 && report && (
          <div>
            <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, padding: "1.25rem", marginBottom: 12 }}>
              <div style={{ display: "flex", gap: "1.25rem", alignItems: "center" }}>
                <div style={{ width: 64, height: 64, borderRadius: "50%", border: `3px solid ${scoreColor}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: scoreColor + "15", flexShrink: 0 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, color: scoreColor, lineHeight: 1, letterSpacing: "-0.02em" }}>{report.health_score.score}</span>
                  <span style={{ fontSize: 10, color: scoreColor, fontWeight: 500 }}>/100</span>
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 4, letterSpacing: "-0.01em" }}>{report.health_score.label}</div>
                  <div style={{ fontSize: 12, color: "#6B7280" }}>
                    {report.issues_summary.high} high · {report.issues_summary.medium} medium · {report.issues_summary.low} low severity · {report.records_audited?.toLocaleString()} records
                  </div>
                </div>
              </div>
            </div>

            {report.findings.map((f, idx) => (
              <div key={idx} style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, marginBottom: 8, overflow: "hidden" }}>
                <div onClick={() => setOpen(p => ({ ...p, [idx]: !p[idx] }))}
                  style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", cursor: "pointer" }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: sev[f.severity].dot, marginTop: 6, flexShrink: 0 }}/>
                  <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: sev[f.severity].bg, color: sev[f.severity].color, whiteSpace: "nowrap", marginTop: 1 }}>{f.severity.toUpperCase()}</span>
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "#111827", letterSpacing: "-0.01em" }}>{f.check}</span>
                  <span style={{ color: "#9CA3AF", fontSize: 16, transform: open[idx] ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>⌄</span>
                </div>
                {open[idx] && (
                  <div style={{ padding: "0 14px 14px", borderTop: "1px solid #F3F4F6" }}>
                    {[
                      ["Business impact", f.business_impact, "#F59E0B"],
                      ["Suggested action", f.suggested_action, "#4F46E5"],
                      ["Cost of ignoring", f.cost_of_ignoring, "#EF4444"],
                    ].map(([label, val, color]) => (
                      <div key={label} style={{ marginTop: 10 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>{label}</div>
                        <div style={{ fontSize: 13, color: "#374151", lineHeight: 1.6, paddingLeft: 10, borderLeft: `2px solid ${color}` }}>{val}</div>
                      </div>
                    ))}
                    {fixes[idx] ? (
                      <div style={{ marginTop: 10 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Fix code</div>
                        <pre style={{ background: "#1E1B4B", color: "#C7D2FE", borderRadius: 10, padding: "1rem", fontSize: 11, overflowX: "auto", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{fixes[idx]}</pre>
                      </div>
                    ) : (
                      <button onClick={() => setFixes(p => ({ ...p, [idx]: f.fix_code }))} style={{ marginTop: 10, background: "#EEF2FF", color: "#4338CA", border: "none", padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                        View fix code →
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            <div style={{ display: "flex", gap: 10, marginTop: "1rem" }}>
              <button onClick={() => setStep(4)} style={{ background: "#4F46E5", color: "white", border: "none", padding: "10px 20px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>See next steps →</button>
              <button onClick={reset} style={{ background: "white", color: "#374151", border: "1px solid #E5E7EB", padding: "10px 20px", borderRadius: 8, fontSize: 13, cursor: "pointer" }}>Run another audit</button>
            </div>
          </div>
        )}

        {/* Step 4 */}
        {step === 4 && report && (
          <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 16, padding: "1.75rem" }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>Your data is not ready to train on</h2>
            <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6, marginBottom: "1.25rem" }}>Fix the {report.issues_summary.high} high-severity issues before your next training run.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: "1.25rem" }}>
              {[
                ["Estimated fix time", "2–3 engineering days for all issues"],
                ["Expected improvement", "15–25% better eval performance after cleaning"],
                ["Runway saved", "One failed training run costs 2–4 weeks of engineering time"],
              ].map(([k, v]) => (
                <div key={k} style={{ display: "flex", gap: 10, padding: "10px 12px", background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 1 }}><circle cx="8" cy="8" r="7.5" stroke="#10B981"/><path d="M5 8L7 10L11 6" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  <div style={{ fontSize: 13, color: "#374151" }}><strong style={{ color: "#111827" }}>{k}:</strong> {v}</div>
                </div>
              ))}
            </div>
            <div style={{ padding: "1.25rem", background: "#EEF2FF", borderRadius: 12, border: "1px solid #C7D2FE" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#3730A3", marginBottom: 4, letterSpacing: "-0.01em" }}>Start monitoring for $299/month</div>
              <div style={{ fontSize: 12, color: "#6366F1", lineHeight: 1.6, marginBottom: "1rem" }}>Every new ingestion checked automatically. Slack alert the moment something crosses a threshold. Full audit history for your investor data room.</div>
              <button
                onClick={() => window.open("mailto:hello@dataguard.ai?subject=I want to start monitoring&body=Hi, I just ran a DataGuard audit and want to set up continuous monitoring. Dataset: " + (report?.dataset_name || "my dataset"), "_blank")}
                style={{ background: "#4F46E5", color: "white", border: "none", padding: "10px 20px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Start monitoring → (get in touch)
              </button>
              <div style={{ fontSize: 11, color: "#6366F1", marginTop: 8, opacity: 0.8 }}>We'll set you up manually within 24 hours — billing via Stripe coming soon.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Dashboard({ setPage }) {
  const datasets = [
    { name: "patient_support_v3", records: "48,320", score: 61, color: "#F59E0B", bg: "#FFFBEB", tc: "#92400E", updated: "2h ago" },
    { name: "clinical_notes_v2",  records: "22,100", score: 74, color: "#10B981", bg: "#F0FDF4", tc: "#166534", updated: "1d ago" },
    { name: "billing_labels_v1",  records: "9,800",  score: 88, color: "#10B981", bg: "#F0FDF4", tc: "#166534", updated: "3d ago" },
    { name: "intake_forms_raw",   records: "4,200",  score: 42, color: "#EF4444", bg: "#FEF2F2", tc: "#991B1B", updated: "5d ago" },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", minHeight: "calc(100vh - 56px)", background: "#F9FAFB" }}>
      <aside style={{ background: "white", borderRight: "1px solid #E5E7EB", padding: "1rem 0" }}>
        <div style={{ padding: "0 1rem 1rem", borderBottom: "1px solid #F3F4F6", marginBottom: "0.5rem" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>NovaMed AI</div>
          <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>Team plan · 4 datasets</div>
        </div>
        {[["⊞","Overview",true],["⊟","Datasets",false],["↗","Audits",false],["🔔","Alerts",false],["⊕","Slack",false],["⊙","Connectors",false],["⊘","Settings",false]].map(([icon,label,active]) => (
          <div key={label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 1rem", fontSize: 13, fontWeight: active ? 600 : 400, color: active ? "#3730A3" : "#6B7280", background: active ? "#EEF2FF" : "transparent", borderRight: active ? "2px solid #4F46E5" : "none", cursor: "pointer" }}>
            <span style={{ fontSize: 15 }}>{icon}</span>{label}
            {label === "Alerts" && <span style={{ marginLeft: "auto", background: "#FEF2F2", color: "#991B1B", fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 10 }}>3</span>}
          </div>
        ))}
      </aside>
      <main style={{ padding: "1.5rem", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "#111827", letterSpacing: "-0.01em" }}>Overview</h1>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ background: "white", border: "1px solid #E5E7EB", padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 500, color: "#374151", cursor: "pointer" }}>↑ Upload dataset</button>
            <button onClick={() => setPage("audit")} style={{ background: "#4F46E5", color: "white", border: "none", padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>↻ Run audit</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: "1.25rem" }}>
          {[["Avg health score","61/100","Needs attention","#F59E0B"],["Datasets monitored","4","All connected","#10B981"],["Open issues","9","3 high severity","#EF4444"],["Last audit","2h ago","Ran successfully","#10B981"]].map(([label,val,sub,color]) => (
            <div key={label} style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 10, padding: "1rem" }}>
              <div style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 500, marginBottom: 6 }}>{label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em" }}>{val}</div>
              <div style={{ fontSize: 11, color, fontWeight: 500, marginTop: 3 }}>{sub}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1rem" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: "0.875rem", display: "flex", justifyContent: "space-between", letterSpacing: "-0.01em" }}>
              Open issues <span style={{ fontSize: 11, fontWeight: 400, color: "#9CA3AF" }}>by model impact</span>
            </div>
            {[
              { s: "high",   t: "28% duplicate records in patient_support_v3",    d: "Model overweights repeated patterns." },
              { s: "high",   t: "1,247 potentially mislabeled records",           d: "Incorrect decision boundaries in prod." },
              { s: "medium", t: "Distribution shift — KL score 0.847",            d: "Vocab drift between 2022 and 2024 data." },
              { s: "medium", t: "18% null in department field",                   d: "Pipeline failure in Q1 2023." },
            ].map((issue, i) => (
              <div key={i} style={{ display: "flex", gap: 10, padding: "9px 0", borderBottom: i < 3 ? "1px solid #F9FAFB" : "none" }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: sev[issue.s].dot, marginTop: 7, flexShrink: 0 }}/>
                <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 20, background: sev[issue.s].bg, color: sev[issue.s].color, whiteSpace: "nowrap", marginTop: 2, height: "fit-content" }}>{issue.s.toUpperCase()}</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", marginBottom: 2 }}>{issue.t}</div>
                  <div style={{ fontSize: 11, color: "#9CA3AF" }}>{issue.d}</div>
                  <div style={{ fontSize: 11, color: "#4F46E5", marginTop: 3, cursor: "pointer", fontWeight: 500 }} onClick={() => setPage("audit")}>View fix →</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1rem" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: "0.875rem", letterSpacing: "-0.01em", display: "flex", justifyContent: "space-between" }}>
                Datasets <span style={{ fontSize: 11, fontWeight: 500, color: "#4F46E5", cursor: "pointer" }}>View all →</span>
              </div>
              {datasets.map(ds => (
                <div key={ds.name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: "1px solid #F9FAFB" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ds.name}</div>
                    <div style={{ fontSize: 10, color: "#9CA3AF" }}>{ds.records} records · {ds.updated}</div>
                    <div style={{ height: 3, background: "#F3F4F6", borderRadius: 2, marginTop: 4, overflow: "hidden" }}><div style={{ width: `${ds.score}%`, height: "100%", background: ds.color, borderRadius: 2 }}/></div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 10px", borderRadius: 20, background: ds.bg, color: ds.tc }}>{ds.score}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1rem", flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: "0.875rem", letterSpacing: "-0.01em" }}>Recent activity</div>
              {[
                ["#EF4444","New ingestion — 312 label issues flagged","2h ago"],
                ["#10B981","billing_labels_v1 audit passed — no issues","1d ago"],
                ["#F59E0B","Distribution shift in clinical_notes_v2","1d ago"],
                ["#10B981","Duplicate fix — 13,400 records removed","3d ago"],
                ["#EF4444","intake_forms_raw — 58% missing fields","5d ago"],
              ].map(([dot, text, time], i) => (
                <div key={i} style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: i < 4 ? "1px solid #F9FAFB" : "none", fontSize: 11, color: "#6B7280" }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: dot, marginTop: 4, flexShrink: 0 }}/>
                  <div style={{ flex: 1 }}>{text}</div>
                  <div style={{ color: "#9CA3AF", whiteSpace: "nowrap", fontWeight: 500 }}>{time}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Story({ setPage }) {
  return (
    <div style={{ background: "#F9FAFB", minHeight: "100vh" }}>
      <div style={{ maxWidth: 680, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#4F46E5", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Why we built DataGuard</div>
        <h1 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: 6 }}>The system I wished existed</h1>
        <div style={{ fontSize: 13, color: "#9CA3AF", marginBottom: "2rem" }}>A founder note</div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "1rem 1.25rem", background: "white", border: "1px solid #E5E7EB", borderRadius: 12, marginBottom: "2rem" }}>
          <div style={{ width: 44, height: 44, borderRadius: "50%", background: "#4F46E5", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700, color: "white", flexShrink: 0 }}>S</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Subekshyaa</div>
            <div style={{ fontSize: 12, color: "#6B7280" }}>Founder, DataGuard · Previously data quality engineer, Cedar Gate Technologies</div>
          </div>
        </div>
        {["Two years ago I was a data quality engineer at Cedar Gate Technologies, a company building AI for healthcare. My job was to make sure the data going into clinical models was clean before it affected patient decisions.",
          "One afternoon I was reviewing a batch of training records for a model that flagged high-risk patients from clinical notes. I noticed something — a retry bug in our ingestion pipeline had been silently duplicating records for three months. Nearly 30% of our training set was corrupted."
        ].map((t, i) => <p key={i} style={{ fontSize: 15, color: "#374151", lineHeight: 1.8, marginBottom: "1.25rem" }}>{t}</p>)}
        <blockquote style={{ borderLeft: "3px solid #4F46E5", paddingLeft: "1.25rem", margin: "1.75rem 0" }}>
          <p style={{ fontSize: 16, color: "#374151", lineHeight: 1.8, fontStyle: "italic" }}>The model had been learning that certain patient presentations were far more common than they actually were. It was becoming overconfident in exactly the wrong places.</p>
        </blockquote>
        {["We caught it before it reached production. But only because I happened to be manually reviewing that batch that afternoon. There was no system. No alert. No automated check watching the pipeline.",
          "I spent the next few weeks building internal tooling to catch this class of problem automatically. Over the following year it caught four more significant issues — mislabeled records, distribution shift after a system migration, a missing field pattern tracing back to a specific data vendor.",
        ].map((t, i) => <p key={i} style={{ fontSize: 15, color: "#374151", lineHeight: 1.8, marginBottom: "1.25rem" }}>{t}</p>)}
        <blockquote style={{ borderLeft: "3px solid #4F46E5", paddingLeft: "1.25rem", margin: "1.75rem 0" }}>
          <p style={{ fontSize: 16, color: "#374151", lineHeight: 1.8, fontStyle: "italic" }}>Every time I thought: this should exist as a product. Every AI team is going to face this. Most of them won't have someone manually reviewing training batches on the right afternoon.</p>
        </blockquote>
        <p style={{ fontSize: 15, color: "#374151", lineHeight: 1.8, marginBottom: "1.25rem" }}>DataGuard is that system — rebuilt so any AI team can use it in ten minutes without a data engineering background. The goal isn't to find duplicate records. It's to make sure AI teams never waste a training run on data they would have cleaned if they'd known it was broken.</p>
        <div style={{ marginTop: "2rem", padding: "1.5rem", background: "white", border: "1px solid #E5E7EB", borderRadius: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>If any of this sounds familiar</div>
          <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6, marginBottom: "1rem" }}>Send us one dataset. We'll run a full audit and show you exactly what's broken — no cost, no obligation.</p>
          <button onClick={() => setPage("audit")} style={{ background: "#4F46E5", color: "white", border: "none", padding: "10px 20px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Get a free audit →</button>
        </div>
      </div>
    </div>
  );
}

function Trust({ setPage }) {
  return (
    <div style={{ background: "#F9FAFB", minHeight: "100vh" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#4F46E5", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Trust center</div>
        <h1 style={{ fontSize: 32, fontWeight: 800, color: "#111827", letterSpacing: "-0.02em", marginBottom: 8 }}>How DataGuard handles your data</h1>
        <p style={{ fontSize: 15, color: "#6B7280", lineHeight: 1.7, marginBottom: "2.5rem", maxWidth: 540 }}>We're asking you to connect your most sensitive assets. Here's exactly how we handle them — no vague promises.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, marginBottom: "2.5rem" }}>
          {[
            ["Processed in memory","All checks run in memory. Raw records are never written to disk on our servers.","#4F46E5"],
            ["Never stored","Raw data deleted immediately after checks complete. We only keep the audit summary.","#10B981"],
            ["Human in the loop","DataGuard never automatically modifies your data. Every action requires approval.","#F59E0B"],
            ["Local execution option","Our Python library runs checks in your own environment. Nothing leaves your server.","#8B5CF6"],
            ["Encrypted transit","All data encrypted with TLS 1.3. No unencrypted connections supported.","#06B6D4"],
            ["Full audit trail","Complete history of every audit. Exportable on demand for investors or compliance.","#EF4444"],
          ].map(([title, desc, color]) => (
            <div key={title} style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1.25rem" }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: color, marginBottom: 10 }}/>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>{title}</div>
              <p style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.6 }}>{desc}</p>
            </div>
          ))}
        </div>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: "#111827", marginBottom: "1rem", letterSpacing: "-0.01em" }}>Specific guarantees</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: "2rem" }}>
          {[
            ["We never train our own models on your data.","Your dataset is used only for the checks you requested. Full stop."],
            ["We never sell or share your data with third parties.","DataGuard is a service, not a data broker."],
            ["We never automatically modify your data.","Every suggested fix requires explicit human approval before anything changes."],
            ["You can delete all audit history at any time.","One click in settings removes all stored audit results permanently."],
            ["The local Python library is fully open source.","Run everything locally. Only upload the summary report if you choose."],
            ["Healthcare customers:","HIPAA-compatible with local execution option. BAA available for enterprise customers."],
          ].map(([bold, rest]) => (
            <div key={bold} style={{ display: "flex", gap: 10, padding: "10px 14px", background: "white", border: "1px solid #E5E7EB", borderRadius: 8 }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 1 }}><circle cx="8" cy="8" r="7.5" stroke="#10B981"/><path d="M5 8L7 10L11 6" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.5 }}><strong style={{ color: "#111827" }}>{bold}</strong> {rest}</p>
            </div>
          ))}
        </div>
        <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 12, padding: "1.5rem" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 6, letterSpacing: "-0.01em" }}>Questions about security or compliance?</div>
          <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6, marginBottom: "1rem" }}>Happy to do a security review call, provide architecture docs, or discuss enterprise compliance requirements.</p>
          <button onClick={() => setPage("audit")} style={{ background: "white", color: "#374151", border: "1px solid #E5E7EB", padding: "9px 18px", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>Talk to us →</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState("home");
  return (
    <div style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>
      <Nav page={page} setPage={setPage} />
      {page === "home"      && <Home      setPage={setPage} />}
      {page === "audit"     && <Audit />}
      {page === "dashboard" && <Dashboard setPage={setPage} />}
      {page === "story"     && <Story     setPage={setPage} />}
      {page === "trust"     && <Trust     setPage={setPage} />}
    </div>
  );
}
