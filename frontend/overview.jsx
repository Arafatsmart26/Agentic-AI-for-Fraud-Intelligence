import { useState, useId } from "react";
import {
  ArrowRight,
  ChevronRight,
  ArrowLeftRight,
  FolderSearch,
  TriangleAlert,
  Flag,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { num, usd, date, risks, colors } from "./shared";
import { CaseTable } from "./records";

export function range(data, days) {
  const last = data.rows.at(-1).timestamp.slice(0, 10);
  const keys = Array.from({ length: days }, (_, i) =>
    new Date(Date.parse(last) - (days - i - 1) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  return {
    keys,
    rows: data.rows.filter((r) => r.timestamp >= keys[0]),
    cases: data.cases.filter((c) => c.day >= keys[0]),
  };
}
function series(items, keys, value) {
  const map = new Map(keys.map((k) => [k, 0]));
  items.forEach((item) => {
    const key = item.day || item.timestamp.slice(0, 10);
    map.set(key, map.get(key) + value(item));
  });
  return [...map.values()];
}

function Area({ values, max, mini = false }) {
  const id = useId();
  const w = mini ? 110 : 800,
    h = mini ? 34 : 195;
  const path = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (i * w) / (values.length - 1) +
        " " +
        (h - (v / max) * h),
    )
    .join(" ");
  return (
    <svg
      className="area"
      aria-hidden="true"
      viewBox={"0 0 " + w + " " + h}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity={mini ? 0.19 : 0.25} />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + "V" + h + "H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth={mini ? 1.55 : 2.45}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Chart({ keys, rows, metric }) {
  const [index, focus] = useState(null);
  const value = metric === "Value";
  const values = series(rows, keys, (r) => (value ? r.cents : 1)),
    max = Math.max(...values, 1);
  const power = 10 ** Math.floor(Math.log10(max / 4)),
    step = Math.ceil(max / 4 / power) * power;
  const fmt = (v) => (value ? usd(v, true) : num(+v.toFixed(2)));
  const current =
    index === null ? values.length - 1 : Math.min(index, values.length - 1);
  const left = (100 * current) / (values.length - 1),
    bottom = (values[current] / (4 * step)) * 100;
  return (
    <div
      className="chart"
      role="slider"
      aria-label={"Daily transaction " + metric}
      aria-valuemin={1}
      aria-valuemax={keys.length}
      aria-valuenow={current + 1}
      aria-valuetext={date(keys[current]) + " · " + fmt(values[current])}
      tabIndex={0}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          focus(
            Math.max(
              0,
              Math.min(
                keys.length - 1,
                current + (e.key === "ArrowLeft" ? -1 : 1),
              ),
            ),
          );
        }
      }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        focus(
          Math.max(
            0,
            Math.round(((e.clientX - r.left) / r.width) * (keys.length - 1)),
          ),
        );
      }}
      onFocus={() => focus(current)}
      onBlur={() => focus(null)}
      onPointerLeave={() => focus(null)}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="gridline" style={{ top: i * 25 + "%" }}>
          <span>{fmt((4 - i) * step)}</span>
        </div>
      ))}
      <Area values={values} max={step * 4} />
      <div
        className={"cursor " + (index !== null ? "inspect" : "")}
        style={{ left: left + "%" }}
      >
        <span style={{ bottom: bottom + "%" }}>
          {index !== null && (
            <b style={{ transform: "translateX(-" + left + "%)" }}>
              {date(keys[current])} ·{" "}
              {value ? usd(values[current]) : num(values[current])}
            </b>
          )}
        </span>
      </div>
      <div className="ticks">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i}>
            {date(keys[Math.round((i * (keys.length - 1)) / 5)])}
          </span>
        ))}
      </div>
    </div>
  );
}

function Distribution({ cases, showRisk }) {
  let pos = 0;
  const parts = risks.map((key) => {
    const count = cases.filter((c) => c.risk === key).length,
      portion = (count / (cases.length || 1)) * 100;
    const part = { key, count, portion, offset: -pos };
    pos += portion;
    return part;
  });
  return (
    <section className="panel graph">
      <div className="between">
        <h2>Risk distribution</h2>
        <span className="small">All cases</span>
      </div>
      <div className="breakdown">
        <div className="ring">
          <svg
            viewBox="0 0 120 120"
            strokeWidth="12"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="60" cy="60" r="52" stroke="var(--line)" />
            {parts.map(
              ({ key, count, portion, offset }) =>
                count > 0 && (
                  <circle
                    key={key}
                    cx="60"
                    cy="60"
                    r="52"
                    pathLength="100"
                    stroke={colors[key]}
                    strokeDasharray={
                      Math.max(portion * 0.82, portion - 0.8) + " 100"
                    }
                    strokeDashoffset={offset}
                  />
                ),
            )}
          </svg>
          <div>
            {num(cases.length)}
            <small>Cases</small>
          </div>
        </div>
        <div className="legend">
          {parts.map(({ key, count, portion }) => (
            <button
              key={key}
              disabled={!count}
              onClick={() => showRisk(key)}
              aria-label={"View " + count + " " + key + " cases"}
            >
              <i style={{ background: colors[key] }} />
              {key}
              <strong>{count}</strong>
              <span>{portion.toFixed(1)}%</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Overview({ period, openCase, navigate }) {
  const { keys, rows, cases } = period,
    open = cases.filter((c) => c.status !== "Closed");
  const high = open.filter((c) => ["Critical", "High"].includes(c.risk));
  const stats = [
    [
      "Transactions",
      num(rows.length),
      ArrowLeftRight,
      rows,
      () => 1,
      "var(--accent)",
    ],
    [
      "Flagged value",
      usd(
        cases.reduce((n, c) => n + c.total, 0),
        true,
      ),
      Flag,
      cases,
      (c) => c.total,
      "var(--accent)",
    ],
    [
      "Open cases",
      num(open.length),
      FolderSearch,
      open,
      () => 1,
      "var(--accent)",
    ],
    [
      "High & critical",
      num(high.length),
      TriangleAlert,
      high,
      () => 1,
      "var(--red)",
    ],
  ];
  const [metric, setMetric] = useState("Volume");
  return (
    <>
      <div className="stats">
        {stats.map(([label, value, Icon, items, fn, color], i) => {
          const v = series(items, keys, fn),
            spark =
              v.length > 14
                ? v
                    .filter((_, j) => j % 2 === 0)
                    .map((_, j) => v[j * 2] + (v[j * 2 + 1] || 0))
                : v;
          return (
            <button
              className="stat"
              key={label}
              onClick={() =>
                navigate(i === 0 ? 2 : 1, {
                  scope: keys[0],
                  subset: i === 2 ? "Open" : i === 3 ? "Urgent" : "",
                })
              }
            >
              <span className="stat-label">
                <Icon size={16} />
                {label}
                <ChevronRight size={13} />
              </span>
              <span className="value">
                {value}
                <span style={{ color }}>
                  <Area mini values={spark} max={Math.max(1, ...spark)} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="graphs">
        <Tabs
          value={metric}
          onValueChange={setMetric}
          className="panel graph activity"
        >
          <div className="between">
            <h2>Transaction activity</h2>
            <TabsList aria-label="Chart metric">
              {["Volume", "Value"].map((m) => (
                <TabsTrigger key={m} value={m}>
                  {m}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {["Volume", "Value"].map((m) => (
            <TabsContent key={m} value={m}>
              <Chart keys={keys} rows={rows} metric={m} />
            </TabsContent>
          ))}
        </Tabs>
        <Distribution
          cases={cases}
          showRisk={(risk) => navigate(1, { risk, scope: keys[0] })}
        />
      </div>
      <section className="panel queue">
        <div className="between section-title">
          <h2>Priority queue</h2>
          <button className="link" onClick={() => navigate(1)}>
            View all cases <ArrowRight size={15} />
          </button>
        </div>
        <CaseTable cases={open.slice(0, 6)} openCase={openCase} />
      </section>
      <p className="footnote">
        All amounts in USD. Flagged value includes both credits and debits on
        flagged account-days.
      </p>
    </>
  );
}
