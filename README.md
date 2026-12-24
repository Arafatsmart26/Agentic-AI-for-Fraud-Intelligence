# Agentic AI for Fraud Intelligence

**Detect. Investigate. Assess. Act.**

**[Download the Sentinel PowerPoint (.pptx)](https://github.com/Arafatsmart26/Agentic-AI-for-Fraud-Intelligence/releases/download/sentinel-deck-v1/Sentinel.pptx)**

Sentinel AI is a local, single-analyst prototype for reviewing suspicious USD payments. Run it on fictional or de-identified data. It requires no API key or paid service.

## Try a case

1. On a configured Windows machine, double-click **Start.cmd**. The app opens at [127.0.0.1:8766](http://127.0.0.1:8766/).
2. In **Demo data**, open Northstar Trading at the top of the queue. Four credits total $35,400, followed by a $34,200 debit. The gross activity is $69,600. Neither amount measures fraud loss.
3. Select **Run AI review**. Compare the investigator's hypothesis and the AML reviewer's follow-up with the cited evidence groups. A cold model can take a few minutes.
4. Open **Evidence** to see the individual transactions. Review **AML checks**, then **Record decision**. A rationale is required. **Case file** downloads a confidential JSON snapshot with the transactions, findings, drafts and history.

The demo covers the 30 complete UTC days before the database was created. Change ledgers with the selector in the header. Each import is independent. The date filter on Overview ends at the newest transaction in that ledger. The other views cover the full ledger.

## Windows setup for a fresh clone

Use Python 3.13 and PowerShell from the repository root. Dependencies and model weights require an initial download. Local inference uses your own hardware.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
git config --local core.hooksPath .githooks
```

Install [Ollama](https://ollama.com/download) for the optional language agents. Start the local Ollama service and download the models you want to use.

```powershell
ollama pull qwen3.5:9b
ollama pull qwen3:0.6b
.\Start.cmd
```

For the small model only, set `$env:FRAUD_MODEL = "qwen3:0.6b"` before starting the server. With the default configuration, the larger model drafts free text and the smaller model selects from predefined review prompts if the primary call fails. The case records which mode produced the result. The app never downloads a model automatically.

To run without opening a browser, use `.\.venv\Scripts\python.exe app.py`. Stop a foreground instance with Ctrl+C. Detection, evidence review, analyst notes and exports remain available without Ollama.

## How screening works

The screening agent groups transactions by account and UTC calendar day. Within each group, it adds the following illustrative weights, capped at 100.

| Signal | Trigger | Points |
| --- | --- | ---: |
| Rapid movement | Debit equals 85–110% of at least $5,000 of preceding credits in the last hour | 52 |
| High velocity | Five transactions in 30 minutes | 20 |
| Repetition | At least three equal payments of $5,000 or more in one direction | 35 |
| Multiple counterparties | At least four distinct names totaling $5,000 or more in one direction | 18 per direction |
| Large transfer | One payment of $20,000 or more | 32 |
| Anomaly | Isolation Forest score at least 0.69 | 18 |

With at least 100 account-days, an Isolation Forest fits the imported batch using log gross value, log count, credit share and counterparty count. It measures relative rarity within that sample. No labeled fraud outcomes or validation set are supplied. Smaller ledgers use rules alone. The model cannot infer intent, and common business activity can trigger alerts.

A positive score opens one case. Medium begins at 40, High at 65 and Critical at 95. These are demonstration priorities with no statutory significance. Repeated matches of a single rule usually contribute once. Evidence may overlap while gross case value counts each transaction once. UTC boundaries can split related payments. Equal timestamps follow CSV order.

## Investigation and AML review

The investigator receives generated observations keyed by evidence group. It selects a reference, describes the pattern and suggests a legitimate explanation to test. The AML agent receives the observations and first draft, identifies an information gap and proposes an internal check. Only the server can map evidence keys to transactions. The server validates output shape and reference membership. A valid reference does not establish that a conclusion is correct.

The checklist draws on [FATF Recommendations](https://www.fatf-gafi.org/en/publications/Fatfrecommendations/Fatf-recommendations.html) 10, 20 and 21 for customer due diligence, reporting review and confidentiality. No jurisdiction was selected. Qualified staff must verify current law, applicable deadlines, confidentiality restrictions and internal procedures. The software cannot file reports, send messages, freeze funds or decide whether wrongdoing occurred.

## CSV contract

Download the [sample CSV](http://127.0.0.1:8766/sample.csv) while the app is running. Use UTF-8, a header, at most 10,000 rows and up to 3 MB.

```csv
id,timestamp,account,customer,direction,amount_usd,counterparty
T001,2026-03-10T09:30:00Z,A001,Sample Co,in,24500.00,Buyer A
T002,2026-03-10T09:48:00Z,A001,Sample Co,out,23700.00,Vendor B
```

Transaction IDs must be unique within an import. IDs and account codes use up to 48 letters, digits, hyphens or underscores. Use consistent customer names for each account, timezone-aware ISO timestamps and positive USD amounts under one billion with at most two decimals. A malformed record rejects the whole batch.

## Privacy and limitations

- The application listens on IPv4 loopback. Keep it off shared networks. The only model endpoint is local Ollama on port 11434. Prompts omit raw customer names, account IDs, transaction IDs, counterparties and reviewer notes. They include derived amounts and activity patterns.
- SQLite data lives outside the repository at `~/.local/share/fraud-intelligence/cases.sqlite3`. Ledgers, notes and drafts persist across restarts. The database and downloaded case files are unencrypted. This prototype lacks user authentication, role separation, tamper-resistant retention and production validation. Other local processes could access data.
- Never paste credentials into source files, notes or imports. The Git hook blocks common secret patterns and sensitive filenames. It can miss secrets. Inspect staged changes before publishing. The hook must be enabled separately in each clone.
- A case update requires the expected revision. If another tab changed a case, refresh before retrying. Audit entries are appended through the app and remain editable by someone with direct database access.

## Interface

Use the sun or moon in the top bar to switch themes. The pause button stops the dot wave. The browser remembers both settings, and the wave starts paused when reduced motion is enabled. Select an overview metric or risk level to open the corresponding records. Use the chart's arrow keys to inspect daily values.

The React interface uses Base UI, shadcn/ui Base Nova components, Tailwind CSS and Lucide icons. The background adapts [React Bits DotGrid](https://reactbits.dev/backgrounds/dot-grid) with a Canvas fallback. Inter is bundled locally. The app serves its compiled assets from `static/`, so normal use requires no Node installation or CDN.

To edit the interface, install Node.js and run `npm ci`, change the source under `frontend/`, then run `npm run build`. Commit the rebuilt JavaScript and CSS with the source. License notices for the adapted components and typeface are under `frontend/`.

## Checks

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe guard.py --history
```

Tests use temporary databases and simulated model responses. For a live check, run the demo review above and verify the cited IDs and recorded model in the case file.
