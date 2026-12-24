import { useState } from "react";
import {
  ChevronRight,
  Search,
  ArrowRight,
  X,
  ScanSearch,
  FileSearch,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "./ui/table";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Choice, Status, Risk, risks, num, usd } from "./shared";

function Grid({ heads, children }) {
  if (!children.length) return <p className="empty">No matching records.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {heads.map((h) => (
            <TableHead key={h}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}
export function CaseTable({ cases, openCase }) {
  return (
    <Grid
      heads={[
        "Case ID",
        "Customer",
        "Primary signal",
        "Flagged value",
        "Risk",
        "Status",
        "",
      ]}
    >
      {cases.map((c) => (
        <TableRow
          className="clickable"
          key={c.id}
          onClick={() => openCase(c.id)}
        >
          <TableCell>
            <button className="case-link">{c.id}</button>
          </TableCell>
          <TableCell>
            <strong>{c.customer}</strong>
          </TableCell>
          <TableCell>{c.title}</TableCell>
          <TableCell className="amount">{usd(c.total)}</TableCell>
          <TableCell>
            <Risk risk={c.risk} />
          </TableCell>
          <TableCell>
            <Status value={c.status} />
          </TableCell>
          <TableCell>
            <ChevronRight size={15} />
          </TableCell>
        </TableRow>
      ))}
    </Grid>
  );
}
function Transactions({ rows, openCase }) {
  return (
    <Grid
      heads={[
        "Transaction",
        "UTC time",
        "Account",
        "Customer",
        "Counterparty",
        "Amount",
        "Case",
      ]}
    >
      {rows.map((r) => (
        <TableRow key={r.id}>
          <TableCell>{r.id}</TableCell>
          <TableCell>{r.timestamp.slice(0, 16).replace("T", " ")}</TableCell>
          <TableCell>{r.account}</TableCell>
          <TableCell>
            <strong>{r.customer}</strong>
          </TableCell>
          <TableCell>{r.counterparty}</TableCell>
          <TableCell className={"amount " + r.direction}>
            {r.direction === "in" ? "+" : "−"}
            {usd(r.cents)}
          </TableCell>
          <TableCell>
            {r.case ? (
              <button className="case-link" onClick={() => openCase(r.case)}>
                {r.case}
              </button>
            ) : (
              "—"
            )}
          </TableCell>
        </TableRow>
      ))}
    </Grid>
  );
}
export function Records({ data, options, openCase, tx }) {
  const [query, search] = useState(""),
    [filters, set] = useState(options),
    [offset, page] = useState(0);
  const { risk, status, scope, subset } = filters;
  function change(part) {
    page(0);
    set({ ...filters, ...part });
  }
  const q = query.toLowerCase().trim();
  const matches = (tx ? [...data.rows].reverse() : data.cases).filter(
    (r) =>
      (!q ||
        [
          r.id,
          r.customer,
          r.account,
          r.case,
          r.counterparty,
          r.title,
          r.day,
          r.timestamp,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)) &&
      (!scope || (r.day || r.timestamp) >= scope) &&
      (!risk || r.risk === risk) &&
      (!status || r.status === status) &&
      (!subset ||
        (r.status !== "Closed" &&
          (subset !== "Urgent" || risks.indexOf(r.risk) < 2))),
  );
  const start = Math.min(
      offset,
      Math.max(0, Math.floor((matches.length - 1) / 20) * 20),
    ),
    rows = matches.slice(start, start + 20);
  return (
    <section className="panel">
      <div className="filters">
        <label className="search">
          <Search size={16} />
          <Input
            aria-label="Search"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              page(0);
            }}
            placeholder={
              tx
                ? "Search transactions or counterparties"
                : "Search cases, accounts or customers"
            }
          />
        </label>
        {!tx && (
          <>
            <Choice
              label="Risk"
              items={["All risks", ...risks]}
              value={risk || "All risks"}
              onChange={(v) => change({ risk: v === "All risks" ? "" : v })}
            />
            <Choice
              label="Status"
              items={["All statuses", ...data.states]}
              value={status || "All statuses"}
              onChange={(v) =>
                change({ status: v === "All statuses" ? "" : v, subset: "" })
              }
            />
          </>
        )}
        {scope && (
          <Button
            variant="outline"
            onClick={() => change({ scope: "", subset: "" })}
          >
            {subset === "Urgent"
              ? "Open high & critical · "
              : subset
                ? "Open · "
                : ""}
            From {scope}
            <X />
          </Button>
        )}
      </div>
      {tx ? (
        <Transactions rows={rows} openCase={openCase} />
      ) : (
        <CaseTable cases={rows} openCase={openCase} />
      )}
      <div className="between pagination">
        <span>
          {matches.length
            ? num(start + 1) + "–" + num(start + rows.length) + " of "
            : ""}
          {num(matches.length)} records
        </span>
        <div className="actions">
          <Button
            disabled={!start}
            variant="outline"
            onClick={() => page(start - 20)}
          >
            Previous
          </Button>
          <Button
            disabled={start + 20 >= matches.length}
            variant="outline"
            onClick={() => page(start + 20)}
          >
            Next
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Events({ items, openCase }) {
  return items.length ? (
    items.map((e, i) => (
      <article key={i}>
        <div className="between">
          <strong>
            {e.cid && openCase && (
              <>
                <button className="case-link" onClick={() => openCase(e.cid)}>
                  {e.cid}
                </button>{" "}
                ·{" "}
              </>
            )}
            {e.action}
          </strong>
          <small>{e.stamp.slice(0, 19).replace("T", " ")} UTC</small>
        </div>
        {e.action === "AI review drafted" ? (
          <details>
            <summary>View saved draft</summary>
            <pre>{JSON.stringify(JSON.parse(e.note), null, 2)}</pre>
          </details>
        ) : (
          <p>{e.note}</p>
        )}
      </article>
    ))
  ) : (
    <p>No case updates yet.</p>
  );
}

export function Agents({ data, navigate }) {
  const model =
    new Set(data.rows.map((r) => r.account + "/" + r.timestamp.slice(0, 10)))
      .size >= 100;
  return (
    <>
      <div className="agent-grid">
        {[
          [
            ScanSearch,
            "Detect",
            "Screening agent",
            "Checks transfers, timing and counterparties. An Isolation Forest runs on ledgers with 100 or more account-days.",
            num(data.rows.length) +
              " transactions · " +
              (model ? "ML + rules" : "Rules"),
          ],
          [
            FileSearch,
            "Investigate",
            "Investigation agent",
            "Selects evidence, explains the pattern and proposes a legitimate explanation to test.",
            data.model,
          ],
          [
            ShieldCheck,
            "Assess",
            "AML review agent",
            "Challenges the explanation, identifies a gap and suggests a due diligence or reporting review check.",
            data.model,
          ],
          [
            UserCheck,
            "Act",
            "Analyst decision",
            "Record a reason, escalate for internal review or close a case. All decisions stay local.",
            data.events.filter((e) => e.cid && e.action !== "AI review drafted")
              .length + " analyst updates",
          ],
        ].map(([Icon, stage, title, desc, meta]) => (
          <section className="panel pad" key={stage}>
            <div className="accent flex items-center gap-2">
              <Icon size={18} />
              {stage}
            </div>
            <h2>{title}</h2>
            <p>{desc}</p>
            <small>{meta}</small>
          </section>
        ))}
      </div>
      <div className="panel pad">
        <h2>Local investigation</h2>
        <p>
          Open a case and select Run AI review. Both agents run on demand with
          Ollama. If the primary model cannot return a valid draft, Qwen 0.6B
          can select evidence and predefined checks on the CPU. Review every
          draft against the original transactions.
        </p>
        <Button onClick={() => navigate(1)}>
          Browse cases <ArrowRight />
        </Button>
      </div>
    </>
  );
}
