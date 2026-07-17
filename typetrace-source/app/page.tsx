"use client";

import { useMemo, useRef, useState } from "react";

type Stroke = {
  code: string;
  key: string;
  down: number;
  up?: number;
  dwell?: number;
  flight?: number;
  pressPress?: number;
};

type Metrics = {
  rhythm: number;
  consistency: number;
  dwell: number;
  flight: number;
  cadence: number;
  correctionRate: number;
  overlap: number;
  sampleCount: number;
  duration: number;
};

const DEMO: Metrics = {
  rhythm: 82,
  consistency: 91,
  dwell: 104,
  flight: 118,
  cadence: 246,
  correctionRate: 2.8,
  overlap: 8,
  sampleCount: 142,
  duration: 34,
};

const PROMPTS = [
  "A quiet rhythm emerges when familiar words move from thought to fingertips.",
  "Small pauses between keys can reveal more than raw typing speed alone.",
  "Reliable patterns need several sessions, not one unusually good attempt.",
];

const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

const deviation = (values: number[]) => {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
};

function calculateMetrics(strokes: Stroke[]): Metrics {
  const completed = strokes.filter((stroke) => typeof stroke.dwell === "number");
  const dwell = completed.map((stroke) => stroke.dwell as number).filter((value) => value < 900);
  const flight = strokes
    .map((stroke) => stroke.flight)
    .filter((value): value is number => typeof value === "number" && value > -350 && value < 1800);
  const pressPress = strokes
    .map((stroke) => stroke.pressPress)
    .filter((value): value is number => typeof value === "number" && value > 0 && value < 1800);
  const elapsed = strokes.length > 1 ? (strokes[strokes.length - 1].down - strokes[0].down) / 1000 : 0;
  const corrections = strokes.filter((stroke) => stroke.key === "Backspace" || stroke.key === "Delete").length;
  const intervalMean = mean(pressPress);
  const variability = intervalMean ? deviation(pressPress) / intervalMean : 1;
  const consistency = pressPress.length > 4 ? Math.round(Math.max(18, 100 - variability * 92)) : 0;
  const cadence = elapsed > 1 ? Math.round((strokes.length / elapsed) * 60) : 0;
  const correctionRate = strokes.length ? (corrections / strokes.length) * 100 : 0;
  const overlap = flight.length
    ? (flight.filter((value) => value < 0).length / flight.length) * 100
    : 0;
  const tempoBalance = cadence ? Math.max(0, 100 - Math.abs(cadence - 240) * 0.18) : 0;
  const rhythm = pressPress.length > 4
    ? Math.round(Math.max(12, consistency * 0.72 + tempoBalance * 0.28))
    : 0;

  return {
    rhythm,
    consistency,
    dwell: Math.round(mean(dwell)),
    flight: Math.round(mean(flight)),
    cadence,
    correctionRate: Number(correctionRate.toFixed(1)),
    overlap: Number(overlap.toFixed(1)),
    sampleCount: completed.length,
    duration: Math.round(elapsed),
  };
}

function Metric({ label, value, unit, note }: { label: string; value: string | number; unit?: string; note: string }) {
  return (
    <div className="metric-cell">
      <p>{label}</p>
      <div className="metric-value">
        <span>{value}</span>{unit && <small>{unit}</small>}
      </div>
      <em>{note}</em>
    </div>
  );
}

function Fingerprint({ metrics, activeKey, live }: { metrics: Metrics; activeKey: string; live: boolean }) {
  const ridges = [
    "M121 319C52 249 84 112 204 76C339 35 468 124 454 251C445 337 366 382 306 337C248 293 278 202 337 190C385 180 414 220 401 261",
    "M105 350C16 264 41 83 190 35C360-20 530 91 515 257C504 376 384 449 281 379C187 315 221 153 329 128C427 105 489 187 464 278",
    "M151 370C80 325 58 226 103 147C155 56 279 24 382 75C489 128 523 255 465 352",
    "M186 367C112 312 111 204 176 140C247 71 375 86 429 172C477 247 449 348 375 382",
    "M219 349C162 302 168 211 229 166C291 120 388 147 418 217C447 285 405 354 349 356",
    "M248 320C210 279 222 215 273 190C323 164 387 197 390 250C394 303 344 330 309 308C278 289 282 246 310 234",
  ];

  const keyLabel = activeKey.replace("Key", "").replace("Space", "␠").replace("Backspace", "⌫") || "F";

  return (
    <div className={`fingerprint-panel ${live ? "is-live" : ""}`} aria-label="Typing rhythm fingerprint visualization">
      <div className="panel-label"><span>Evidence map / 01</span><span>{live ? "Live sample" : "Illustrative sample"}</span></div>
      <svg viewBox="0 0 650 450" role="img" aria-label="Fingerprint made from keyboard timing paths">
        <g className="ridge-group">
          {ridges.map((path, index) => (
            <path key={path} d={path} style={{ animationDelay: `${index * 90}ms` }} />
          ))}
        </g>
        <g className="letter-ridge" aria-hidden="true">
          <text x="46" y="133">t y p e • t y p e • t y p e • t y p e</text>
          <text x="19" y="171">r h y t h m • r h y t h m • r h y t h m</text>
          <text x="31" y="211">d w e l l • f l i g h t • d w e l l • f l i g h t</text>
        </g>
        <path className="timing-path" d="M28 367C133 403 198 394 255 342C303 299 334 257 370 202C418 128 474 92 613 81" />
        <circle className="timing-dot dot-one" cx="255" cy="342" r="6" />
        <circle className="timing-dot dot-two" cx="370" cy="202" r="6" />
        <circle className="timing-dot dot-three" cx="526" cy="102" r="6" />
        <g className="annotation dwell-note">
          <text x="470" y="54">DWELL</text><text x="470" y="72">μ {metrics.dwell || "—"} ms</text>
          <path d="M464 61H423L398 103" />
        </g>
        <g className="annotation flight-note">
          <text x="42" y="411">FLIGHT μ {metrics.flight || "—"} ms</text>
          <path d="M171 402L213 375" />
        </g>
        <g className="active-key" transform="translate(541 278)">
          <rect width="76" height="76" rx="3" />
          <text x="38" y="49" textAnchor="middle">{keyLabel.slice(0, 2)}</text>
        </g>
      </svg>
      <div className="timing-axis"><span>0</span><span>250</span><span>500</span><span>750</span><span>1000 ms</span></div>
    </div>
  );
}

export default function Home() {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activeKey, setActiveKey] = useState("");
  const [sampleText, setSampleText] = useState("");
  const [demoMode, setDemoMode] = useState(true);
  const [promptIndex, setPromptIndex] = useState(0);
  const [message, setMessage] = useState("Illustrative profile loaded");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const activeDown = useRef<Map<string, number>>(new Map());
  const previousDown = useRef<number | null>(null);
  const previousUp = useRef<number | null>(null);

  const liveMetrics = useMemo(() => calculateMetrics(strokes), [strokes]);
  const metrics = demoMode ? DEMO : liveMetrics;
  const ready = metrics.sampleCount >= 20;

  const startSample = () => {
    setDemoMode(false);
    setStrokes([]);
    setSampleText("");
    setActiveKey("");
    activeDown.current.clear();
    previousDown.current = null;
    previousUp.current = null;
    setMessage("Sample ready — begin typing naturally");
    document.getElementById("lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => inputRef.current?.focus(), 550);
  };

  const showDemo = () => {
    setDemoMode(true);
    setMessage("Illustrative profile loaded");
    document.getElementById("insights")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const now = performance.now();
    setDemoMode(false);
    setActiveKey(event.code);
    activeDown.current.set(event.code, now);
    const stroke: Stroke = {
      code: event.code,
      key: event.key,
      down: now,
      flight: previousUp.current === null ? undefined : now - previousUp.current,
      pressPress: previousDown.current === null ? undefined : now - previousDown.current,
    };
    previousDown.current = now;
    setStrokes((current) => [...current, stroke]);
    setMessage("Capturing timing only — your text never leaves this page");
  };

  const handleKeyUp = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const now = performance.now();
    const down = activeDown.current.get(event.code);
    if (typeof down !== "number") return;
    activeDown.current.delete(event.code);
    previousUp.current = now;
    setStrokes((current) => {
      const next = [...current];
      for (let index = next.length - 1; index >= 0; index -= 1) {
        if (next[index].code === event.code && next[index].up === undefined) {
          next[index] = { ...next[index], up: now, dwell: now - down };
          break;
        }
      }
      return next;
    });
    setActiveKey("");
  };

  const nextPrompt = () => {
    setPromptIndex((value) => (value + 1) % PROMPTS.length);
    startSample();
  };

  const exportProfile = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: demoMode ? "illustrative-demo" : "local-browser-sample",
      metrics,
      note: "Aggregated timing profile only. Typed text and individual key values are excluded.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "typetrace-profile.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const pace = metrics.cadence > 285 ? "Fast" : metrics.cadence > 180 ? "Measured" : "Deliberate";
  const correction = metrics.correctionRate < 3 ? "Low correction load" : metrics.correctionRate < 8 ? "Occasional revisions" : "Frequent revisions";
  const habit = metrics.consistency > 84 ? "Stable timing signature" : metrics.consistency > 65 ? "Moderately stable pattern" : "Variable timing pattern";

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="TypeTrace home">Type<span>Trace</span></a>
        <nav aria-label="Primary navigation">
          <a href="#lab">Lab</a><a href="#insights">Insights</a><a href="#method">Method</a><a href="#guide">Guide</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">Your typing has a rhythm</p>
          <h1>See the fingerprint between every key.</h1>
          <p className="lede">Capture dwell time, flight time, cadence and corrections — then turn them into an honest, privacy-first typing profile.</p>
          <div className="hero-actions">
            <button className="button button-primary" onClick={startSample}>Start a 30-second sample <span>↗</span></button>
            <button className="button button-secondary" onClick={showDemo}>Explore a demo</button>
          </div>
          <p className="privacy-line"><span>■</span> Local analysis · No text uploaded</p>
        </div>
        <Fingerprint metrics={metrics} activeKey={activeKey} live={!demoMode && strokes.length > 0} />
      </section>

      <section className="hero-metrics" aria-label="Current sample summary">
        <div className="evidence-index"><span>Evidence index</span><strong>TT—24—A1</strong><i aria-hidden="true" /></div>
        <Metric label="Rhythm" value={metrics.rhythm || "—"} note="Timing regularity" />
        <Metric label="Consistency" value={metrics.consistency || "—"} unit="%" note="Within this sample" />
        <Metric label="Average dwell" value={metrics.dwell || "—"} unit="ms" note="Key-down duration" />
      </section>

      <section className="lab-section" id="lab">
        <div className="section-intro">
          <p className="section-number">01 / Capture lab</p>
          <h2>Type once. Inspect the spaces in between.</h2>
          <p>The lab listens only while this box is focused. It calculates timing in your browser and does not send the passage or key events anywhere.</p>
        </div>
        <div className="lab-grid">
          <div className="capture-card">
            <div className="capture-head"><span>Copy this passage</span><button onClick={nextPrompt}>Change prompt ↻</button></div>
            <blockquote>{PROMPTS[promptIndex]}</blockquote>
            <textarea
              ref={inputRef}
              value={sampleText}
              onChange={(event) => setSampleText(event.target.value)}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              onBlur={() => setActiveKey("")}
              spellCheck={false}
              autoComplete="off"
              placeholder="Start typing here…"
              aria-label="Keystroke sample input"
            />
            <div className="capture-status"><span className={!demoMode && strokes.length ? "recording-dot active" : "recording-dot"} />{message}<strong>{demoMode ? "DEMO" : `${metrics.sampleCount} keys`}</strong></div>
          </div>

          <aside className="live-readout" aria-live="polite">
            <div className="readout-top"><span>Live readout</span><strong>{ready ? "Sample usable" : demoMode ? "Reference" : "Keep typing"}</strong></div>
            <dl>
              <div><dt>Dwell</dt><dd>{metrics.dwell || "—"}<small>ms</small></dd></div>
              <div><dt>Flight</dt><dd>{metrics.flight || "—"}<small>ms</small></dd></div>
              <div><dt>Cadence</dt><dd>{metrics.cadence || "—"}<small>keys/min</small></dd></div>
              <div><dt>Corrections</dt><dd>{metrics.correctionRate || "—"}<small>%</small></dd></div>
            </dl>
            <div className="sample-progress"><span style={{ width: `${Math.min(100, (metrics.sampleCount / 80) * 100)}%` }} /></div>
            <p>{demoMode ? "Demo values are illustrative." : ready ? "Enough events for a basic within-sample profile. More sessions are needed for identity matching." : "Aim for at least 80 completed keystrokes."}</p>
            <button className="text-action" onClick={exportProfile}>Export timing profile ↓</button>
          </aside>
        </div>
      </section>

      <section className="insights-section" id="insights">
        <div className="section-intro compact">
          <p className="section-number">02 / Typist profile</p>
          <h2>What this sample can—and cannot—say.</h2>
        </div>
        <div className="profile-grid">
          <article className="profile-lead">
            <p className="profile-kicker">Observed pattern</p>
            <h3>{pace} pace.<br />{habit}.</h3>
            <p>This describes the captured session, not your personality. Compare repeated sessions under similar conditions before treating it as a personal signature.</p>
            <div className="profile-stamp">Sample {demoMode ? "D-01" : "L-01"}<br /><span>{metrics.sampleCount} completed keys</span></div>
          </article>
          <div className="finding-list">
            <article><span>01</span><div><h3>Tempo</h3><strong>{pace}</strong><p>{metrics.cadence} keys per minute in this sample. This reflects motor pace and pauses, not writing ability.</p></div></article>
            <article><span>02</span><div><h3>Control</h3><strong>{correction}</strong><p>{metrics.correctionRate}% of captured key-down events were Backspace or Delete.</p></div></article>
            <article><span>03</span><div><h3>Transitions</h3><strong>{metrics.overlap > 18 ? "Frequent overlap" : "Mostly separated keys"}</strong><p>{metrics.overlap}% of transitions began before the previous key was released.</p></div></article>
            <article><span>04</span><div><h3>Identity use</h3><strong>{metrics.consistency > 80 ? "Promising after enrollment" : "Needs more samples"}</strong><p>Authentication requires several labeled sessions plus validation against genuine and impostor attempts.</p></div></article>
          </div>
        </div>
        <div className="claim-boundary">
          <strong>Important boundary</strong>
          <p>Keystroke timing may support identity verification and describe interaction patterns. By itself, it cannot reliably determine intelligence, honesty, personality, emotion, fatigue, stress, or a medical condition.</p>
        </div>
      </section>

      <section className="method-section" id="method">
        <div className="section-intro compact">
          <p className="section-number">03 / Method</p>
          <h2>Four timings become one behavioral signature.</h2>
        </div>
        <div className="method-grid">
          <article><span>H</span><h3>Hold / dwell</h3><p>Release time minus press time for the same key.</p><code>keyupᵢ − keydownᵢ</code></article>
          <article><span>PP</span><h3>Press–press</h3><p>Time between consecutive key-down events.</p><code>keydownᵢ₊₁ − keydownᵢ</code></article>
          <article><span>RP</span><h3>Release–press</h3><p>Gap—or overlap—between releasing one key and pressing the next.</p><code>keydownᵢ₊₁ − keyupᵢ</code></article>
          <article><span>↶</span><h3>Corrections</h3><p>Backspace and Delete frequency, reported only as a ratio.</p><code>corrections ÷ keys</code></article>
        </div>
        <div className="pipeline-strip" aria-label="Model pipeline">
          <span>Raw events</span><b>→</b><span>Timing features</span><b>→</b><span>Session statistics</span><b>→</b><span>XGBoost / baseline</span><b>→</b><span>Validated score</span>
        </div>
      </section>

      <section className="guide-section" id="guide">
        <div className="guide-copy">
          <p className="section-number">04 / Project guide</p>
          <h2>Train the model, then challenge it honestly.</h2>
          <p>The included project documentation covers dataset format, feature engineering, user-grouped evaluation, XGBoost training, threshold selection, browser capture, exports, privacy, and troubleshooting.</p>
          <div className="guide-actions"><a className="button button-primary" href="/docs/README.md" download>Download README <span>↓</span></a><a className="button button-secondary" href="/docs/MANUAL.md" download>Download manual</a></div>
          <a className="source-download" href="/downloads/typetrace-source.zip" download>Download the complete source package ↓</a>
        </div>
        <div className="guide-list" id="training">
          <div><span>01</span><p><strong>Collect</strong> 8–12 samples per person across at least 3 separate sessions.</p></div>
          <div><span>02</span><p><strong>Prepare</strong> press/release timestamps or the Challenge 1 wide CSV format.</p></div>
          <div><span>03</span><p><strong>Train</strong> the bundled XGBoost pipeline with user-disjoint checks and saved artifacts.</p></div>
          <div><span>04</span><p><strong>Evaluate</strong> macro-F1, confusion matrix, FAR, FRR and equal-error rate—not accuracy alone.</p></div>
        </div>
        <details className="manual-block" id="manual">
          <summary>Open the browser lab manual <span>+</span></summary>
          <div>
            <h3>Using the capture lab</h3>
            <ol><li>Select “Start a 30-second sample.”</li><li>Type the displayed passage naturally. Do not race the clock.</li><li>Continue until the counter reaches at least 80 completed keys.</li><li>Review the session-level findings and export the aggregated JSON profile if needed.</li></ol>
            <h3>Reading the result</h3>
            <p>Rhythm and consistency are descriptive scores calculated inside the current session. They are not model confidence. Identity confidence appears only after training on multiple labeled sessions and validating a decision threshold.</p>
            <h3>Privacy</h3>
            <p>The browser demo processes events locally. Exported profiles omit the passage and individual key values. For research collection, obtain informed consent and define retention and deletion policies before recording raw events.</p>
          </div>
        </details>
      </section>

      <footer>
        <a className="wordmark" href="#top">Type<span>Trace</span></a>
        <p>A research-minded keystroke dynamics workbench.</p>
        <div><a href="https://www.kaggle.com/code/kartik2112/keystroke-dynamics-analysis-and-prediction-w-xgb" target="_blank" rel="noreferrer">Reference notebook ↗</a><a href="/docs/MANUAL.md" download>Manual ↓</a><a href="/downloads/typetrace-source.zip" download>Source ↓</a></div>
      </footer>
    </main>
  );
}
