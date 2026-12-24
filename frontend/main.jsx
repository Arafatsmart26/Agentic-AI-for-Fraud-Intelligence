import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import {
  Database,
  Sun,
  Moon,
  CircleHelp,
  Upload,
  CalendarDays,
  Pause,
  Play,
  Menu,
  LockKeyhole,
} from "lucide-react";
import { Button } from "./ui/button";
import { api, Choice, date } from "./shared";
import { Wave } from "./wave";
import { Overview, range } from "./overview";
import { Records, Agents, Events } from "./records";
import { CaseDrawer, Guide, Import } from "./cases";

const font = new FontFace("Inter", inter, { weight: "100 900" });
font
  .load()
  .then((f) => document.fonts.add(f))
  .catch(() => {});
const pages = [
  "Overview",
  "Investigations",
  "Transactions",
  "AI agents",
  "Audit log",
];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const bootTheme = localStorage.getItem("theme") === "light" ? "light" : "dark";
document.documentElement.className = bootTheme;

function App() {
  const [theme, setTheme] = useState(bootTheme),
    [paused, pause] = useState(
      motion.matches || localStorage.getItem("paused") === "true",
    );
  const [page, setPage] = useState(0),
    [options, setOptions] = useState({}),
    [data, setData] = useState(null),
    [days, periodLength] = useState(30);
  const [modal, show] = useState(""),
    [menu, toggle] = useState(false),
    [busy, wait] = useState(""),
    [error, fail] = useState(null),
    [notice, notify] = useState("");
  const latest = useRef(0),
    batch = useRef(1);
  const period = useMemo(() => data && range(data, days), [data, days]);
  function navigate(n, opts = {}) {
    setOptions(opts);
    setPage(n);
    toggle(false);
    show("");
    window.scrollTo(0, 0);
  }
  async function load(id, reset = false) {
    const req = ++latest.current;
    const doc = await api(id);
    if (req !== latest.current) return;
    batch.current = id;
    setData(doc);
    localStorage.setItem("batch", id);
    if (reset) {
      navigate(0);
      fail(null);
    }
  }
  useEffect(() => {
    load(Number(localStorage.getItem("batch")) || 1)
      .catch(() => load(1))
      .catch(() => notify("Unable to load ledger. Restart the local server."));
    const update = (e) =>
      pause(e.matches || localStorage.getItem("paused") === "true");
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (notice && data) {
      const timer = setTimeout(() => notify(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [notice, data]);
  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.className = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  }
  async function run(c) {
    wait(c.id);
    fail(null);
    try {
      await api(data.batch + "/" + c.id + "/investigate", {
        revision: c.revision,
      });
      if (batch.current === data.batch) {
        await load(data.batch);
        notify("AI review saved for " + c.id + ".");
      }
    } catch (e) {
      if (batch.current === data.batch) {
        fail({ id: c.id, message: e.message });
        notify(e.message);
      }
    } finally {
      wait("");
    }
  }
  if (!data)
    return <div className="empty">{notice || "Loading local workspace…"}</div>;
  const start = period.keys[0],
    end = period.keys.at(-1);
  const legend =
    date(start) +
    (start.slice(0, 4) !== end.slice(0, 4) ? ", " + start.slice(0, 4) : "") +
    " – " +
    date(end) +
    ", " +
    end.slice(0, 4) +
    " · UTC";
  const subtitle = [
    legend,
    "Review signals, evidence and decisions across the full ledger.",
    "Search payments and trace them back to investigations.",
    "Local screening, investigation and AML review.",
    "Analysis runs, saved drafts and analyst decisions · UTC",
  ];
  const close = () => show("");
  const switchLabel =
    "Switch to " + (theme === "dark" ? "light" : "dark") + " mode";
  const pauseLabel = (paused ? "Play" : "Pause") + " background animation";
  return (
    <>
      <header>
        <div className="container-x bar">
          <button className="brand" onClick={() => navigate(0)}>
            <img src="/static/mark.svg" alt="" />
            Sentinel
          </button>
          <nav className={menu ? "shown" : ""} aria-label="Workspace">
            {pages.map((p, i) => (
              <button
                key={i}
                aria-current={page === i ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                {p}
              </button>
            ))}
          </nav>
          <div className="tools">
            <Choice
              label="Ledger"
              icon={Database}
              className="source"
              items={data.batches.map((b) => ({
                label: b.name + (b.id > 1 ? " #" + b.id : ""),
                value: b.id,
              }))}
              value={data.batch}
              onChange={(v) => load(v, true).catch((e) => notify(e.message))}
            />
            <span className="divider" />
            <Button
              size="icon"
              variant="ghost"
              title={switchLabel}
              aria-label={switchLabel}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title={pauseLabel}
              aria-label={pauseLabel}
              onClick={() => {
                localStorage.setItem("paused", String(!paused));
                pause(!paused);
              }}
            >
              {paused ? <Play /> : <Pause />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Analyst guide"
              aria-label="Analyst guide"
              onClick={() => show("guide")}
            >
              <CircleHelp />
            </Button>
            <Button
              className="mobile-menu"
              size="icon"
              variant="ghost"
              aria-expanded={menu}
              aria-label="Navigation"
              onClick={() => toggle(!menu)}
            >
              <Menu />
            </Button>
          </div>
        </div>
      </header>
      <div className="background">
        <Wave paused={paused} />
      </div>
      <main className="container-x" onClick={() => toggle(false)}>
        <div className="heading between">
          <div>
            <h1>{page ? pages[page] : "Fraud overview"}</h1>
            <p>{subtitle[page]}</p>
          </div>
          <div className="actions">
            {!page && (
              <Choice
                label="Period"
                icon={CalendarDays}
                value={days}
                items={[7, 14, 30].map((v) => ({
                  label: "Last " + v + " days",
                  value: v,
                }))}
                onChange={periodLength}
              />
            )}
            {page < 3 && (
              <Button
                size="lg"
                className="import"
                onClick={() => show("import")}
              >
                <Upload />
                Import CSV
              </Button>
            )}
          </div>
        </div>
        {!page && (
          <Overview period={period} openCase={show} navigate={navigate} />
        )}
        {(page === 1 || page === 2) && (
          <Records
            key={page + "-" + data.batch}
            data={data}
            options={options}
            tx={page === 2}
            openCase={show}
          />
        )}
        {page === 3 && <Agents data={data} navigate={navigate} />}
        {page === 4 && (
          <div className="panel pad">
            <Events items={data.events} openCase={show} />
          </div>
        )}
        <footer className="between">
          <span className="actions">
            <LockKeyhole size={13} />
            Local only
          </span>
          <button onClick={() => show("guide")}>Analyst guide</button>
        </footer>
      </main>
      {modal === "guide" && <Guide close={close} />}
      {modal === "import" && (
        <Import
          close={close}
          load={async (id) => {
            await load(id, true);
            notify("Ledger imported and screened.");
          }}
        />
      )}
      {modal.startsWith("FI-") && (
        <CaseDrawer
          id={modal}
          key={modal}
          data={data}
          close={close}
          run={run}
          error={error?.id === modal ? error.message : null}
          busy={busy}
          refresh={() => load(data.batch)}
        />
      )}
      {notice && !modal && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
