import { useState } from "react";
import { Download, ArrowRight, ScanSearch } from "lucide-react";
import { Modal, Choice, Status, Risk, usd, api } from "./shared";
import { Events } from "./records";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";

function download(data, c, rows, history) {
  const report = {
    generated: new Date().toISOString(),
    ledger: data.batch,
    scope: "USD, UTC. Analyst review only. AI drafts are unverified.",
    case: c,
    transactions: rows,
    checks: [
      "FATF 10: customer due diligence",
      "FATF 20: suspicion review under local rules",
      "FATF 21: confidentiality",
    ],
    guidance: data.guidance,
    history,
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  link.download = "ledger-" + data.batch + "-" + c.id + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
function Draft({ d }) {
  if (!d)
    return (
      <p>
        Run both local agents to investigate the evidence and identify missing
        information.
      </p>
    );
  return (
    <>
      <h3>Investigation · {d.investigator.evidence}</h3>
      <p>{d.investigator.observation}</p>
      <p>
        <strong>Alternative to test</strong> · {d.investigator.alternative}
      </p>
      <h3>
        AML review · {d.assessor.evidence} · {d.assessor.review}
      </h3>
      <p>{d.assessor.gap}</p>
      <p>{d.assessor.next_check}</p>
      <small>Drafted by {d.model} · Verify against evidence before use.</small>
    </>
  );
}
function Decision({ c, data, back, finish }) {
  const [note, setNote] = useState(""),
    [status, choose] = useState(c.status),
    [pending, wait] = useState(false),
    [error, fail] = useState("");
  async function save() {
    wait(true);
    try {
      await api(data.batch + "/" + c.id + "/review", {
        status,
        note,
        revision: c.revision,
      });
      await finish();
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <Modal locked={pending} title={"Record decision · " + c.id} close={back}>
      <p>
        {c.customer} · This update stays local. No report, message or payment
        action will be sent.
      </p>
      <div className="field">
        Status
        <Choice
          label="Status"
          value={status}
          onChange={choose}
          items={data.states}
        />
      </div>
      <label className="field">
        Rationale
        <Textarea
          placeholder="Summarize the evidence and next step"
          rows={5}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="between">
        <Button variant="outline" onClick={back} disabled={pending}>
          Back to case
        </Button>
        <Button disabled={pending || note.trim().length < 3} onClick={save}>
          Save decision
        </Button>
      </div>
    </Modal>
  );
}

export function CaseDrawer({ data, id, close, refresh, run, busy, error }) {
  const c = data.cases.find((x) => x.id === id);
  const [tab, setTab] = useState("Summary"),
    [decision, decide] = useState(false),
    [group, expand] = useState(0);
  const rows = data.rows.filter((r) => r.case === id),
    history = data.events.filter((e) => e.cid === id);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ref = (i) => (
    <button
      className="case-link"
      onClick={() => {
        expand(i);
        setTab("Evidence");
      }}
    >
      E{i + 1}
    </button>
  );
  if (decision)
    return (
      <Decision
        data={data}
        c={c}
        back={() => decide(false)}
        finish={async () => {
          await refresh();
          decide(false);
          setTab("History");
        }}
      />
    );
  return (
    <Modal
      drawer
      close={close}
      title={
        <span className="actions">
          {id} <Risk risk={c.risk} />
          <Status value={c.status} />
        </span>
      }
    >
      <div className="drawer-title">
        <h2>{c.customer}</h2>
        <p>
          {c.account} · {c.day} UTC
        </p>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="line" aria-label="Case details">
          {["Summary", "Evidence", "AML checks", "History"].map((t) => (
            <TabsTrigger key={t} value={t}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="Summary">
          <div className="summary">
            {[
              ["Gross activity", usd(c.total)],
              ["Transactions", c.count],
              ["Priority score", c.score + " / 100"],
            ].map(([label, v]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <section className="review">
            <div className="between">
              <strong className="actions">
                <ScanSearch size={18} />
                AI review
              </strong>
              <Button size="sm" onClick={() => run(c)} disabled={!!busy}>
                {busy
                  ? "Review running…"
                  : c.draft
                    ? "Run again"
                    : "Run AI review"}
              </Button>
            </div>
            {error && <p role="alert">{error}</p>}
            <Draft d={c.draft} />
          </section>
          <h3>Detected signals</h3>
          {c.findings.map((f, i) => (
            <article key={i}>
              <div className="between">
                <strong>
                  {ref(i)} · {f.title}
                </strong>
                <span>+{f.points}</span>
              </div>
              <p>{f.detail}</p>
            </article>
          ))}
        </TabsContent>
        <TabsContent value="Evidence">
          {tab === "Evidence" &&
            c.findings.map((f, i) => (
              <details key={i} open={group === i}>
                <summary>
                  E{i + 1} · {f.title} ({f.ids.length})
                </summary>
                <p>{f.detail}</p>
                {f.ids
                  .map((key) => byId.get(key))
                  .map((r) => (
                    <article key={r.id}>
                      <div className="between">
                        <strong>{r.id}</strong>
                        <strong className={r.direction}>
                          {r.direction === "in" ? "+" : "−"}
                          {usd(r.cents)}
                        </strong>
                      </div>
                      <p>
                        {r.timestamp.slice(11, 19)} UTC ·{" "}
                        {r.direction === "in" ? "From" : "To"} {r.counterparty}
                      </p>
                    </article>
                  ))}
              </details>
            ))}
          <p>
            Evidence groups can share transactions. The case total counts each
            ledger row once.
          </p>
        </TabsContent>
        <TabsContent value="AML checks">
          <h3>Customer due diligence · FATF 10</h3>
          <p>
            Confirm the customer profile, beneficial ownership where relevant,
            and expected activity.
          </p>
          {c.findings.map((f, i) => (
            <article key={i}>
              {ref(i)} · {f.question}
            </article>
          ))}
          <h3>Suspicion review · FATF 20</h3>
          <p>
            Document what remains unexplained. Have the designated officer
            promptly check local reporting obligations and deadlines.
          </p>
          <h3>Confidentiality · FATF 21</h3>
          <p>
            Keep this review restricted and check tipping-off rules before any
            contact.
          </p>
          <a href={data.guidance} target="_blank" rel="noreferrer">
            FATF Recommendations ↗
          </a>
          <p>
            General review prompts only. Apply the relevant jurisdiction and
            internal policy. No report is filed here.
          </p>
        </TabsContent>
        <TabsContent value="History">
          <Events items={history} />
        </TabsContent>
      </Tabs>
      <div className="between drawer-footer">
        <Button
          variant="outline"
          onClick={() => download(data, c, rows, history)}
        >
          <Download />
          Case file
        </Button>
        <Button disabled={busy === id} onClick={() => decide(true)}>
          Record decision <ArrowRight />
        </Button>
      </div>
    </Modal>
  );
}

export function Guide({ close }) {
  return (
    <Modal title="Analyst guide" close={close}>
      <h3>Detect</h3>
      <p>
        Import a synthetic USD ledger or explore the demo. The overview period
        ends on the last transaction. Each case groups one account on one UTC
        day. Flagged value adds all credits and debits on those account-days.
      </p>
      <h3>Investigate</h3>
      <p>
        Scores add signal weights up to 100. Low starts at 1, Medium at 40, High
        at 65 and Critical at 95. Scores indicate review priority, never
        probability of fraud.
      </p>
      <h3>Assess</h3>
      <p>
        Run a local AI review to generate two drafts. Verify every claim. Check
        local requirements and institutional procedures before any decision.
      </p>
      <h3>Act</h3>
      <p>
        Save a status with a rationale. Escalations stay in this workspace.
        Download a case file for offline review and keep it confidential.
      </p>
      <div className="review">
        Single-user prototype. The local database and downloaded reports are
        unencrypted. Use fictional or de-identified data only.
      </div>
    </Modal>
  );
}
export function Import({ close, load }) {
  const [file, pick] = useState(null),
    [error, fail] = useState(""),
    [pending, wait] = useState(false);
  async function submit() {
    wait(true);
    try {
      if (!file || file.size > 3000000)
        throw Error("Choose a CSV file up to 3 MB.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const result = await api("import", text);
      await load(result.batch);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <Modal title="Import transactions" close={close} locked={pending}>
      <p>
        Each CSV creates a separate local ledger. Use synthetic or de-identified
        data only. Do not include credentials.
      </p>
      <a className="link" href="/sample.csv" download>
        <Download size={15} />
        Download sample CSV
      </a>
      <p>
        Up to 10,000 rows, 3 MB, UTF-8. Include a unique transaction ID,
        timestamp with time zone, account ID, customer, direction (in or out),
        positive USD amount and counterparty.
      </p>
      <input
        className="file"
        type="file"
        accept=".csv,text/csv"
        aria-label="CSV file"
        onChange={(e) => pick(e.target.files[0])}
      />
      {error && <p role="alert">{error}</p>}
      <Button onClick={submit} disabled={!file || pending}>
        {pending ? "Analyzing…" : "Analyze transactions"}
      </Button>
    </Modal>
  );
}
