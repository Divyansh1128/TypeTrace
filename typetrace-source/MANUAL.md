# TypeTrace Complete Manual

## 1. Purpose

TypeTrace is a workbench for understanding keystroke dynamics: the timing pattern created when a person presses and releases keyboard keys. The project includes a browser-based descriptive lab and an offline machine-learning package for enrolled-user identification or verification.

The project answers two different questions:

1. **Session description:** What timing behavior appeared in this typing sample?
2. **Biometric comparison:** Is this sample similar to the timing profile previously enrolled for a known typist?

These must not be confused. The browser's rhythm score is descriptive, not identity confidence. Identity confidence exists only after supervised training and proper validation.

## 2. What keystroke dynamics can reveal

With suitable data, keystroke timing can describe:

- how long keys are held;
- how quickly the typist transitions between keys;
- whether consecutive keys overlap;
- overall input cadence;
- timing variability within a session;
- use of Backspace/Delete;
- similarity to an enrolled user's historical samples;
- unusual change relative to the same user's established baseline.

Potential causes of change include a different typist, keyboard, posture, task, language, injury, distraction, or ordinary day-to-day variation. The timing alone does not identify which cause is responsible.

## 3. What it cannot safely reveal

TypeTrace must not claim to determine:

- personality type;
- intelligence or competence;
- honesty or deception;
- emotional state;
- fatigue, stress, intoxication, or disease;
- intent or motivation;
- employment suitability.

Research may find group-level associations under controlled conditions, but that does not make individual diagnosis from one sample reliable. Treat these as prohibited interpretations unless a separate, ethically approved study validates a narrow claim for the exact population and condition.

## 4. Browser lab instructions

### Start a sample

1. Open TypeTrace.
2. Select **Start a 30-second sample**.
3. Place your hands naturally and type the displayed passage in the input box.
4. Do not deliberately type faster or slower.
5. Continue until at least 80 completed keys are shown.
6. Read the session findings below the capture panel.

The lab captures timing only while its textarea is focused. Normal typing elsewhere is not observed.

### Change the passage

Select **Change prompt** in the capture panel. A new prompt appears and the active sample resets. Use the same passage when comparing repeated fixed-text attempts. Different passages introduce different letter and digraph combinations.

### Export a profile

Select **Export timing profile**. The browser downloads a JSON file containing:

- export timestamp;
- whether the values came from the demo or a live sample;
- aggregate timing metrics;
- a privacy note.

It excludes the typed passage and individual key values. This export is for documentation and UI integration; it is not the 39-feature ML input dataset.

### Demo mode

**Explore a demo** restores a fixed illustrative profile so the interface can be inspected without typing. Demo numbers are not a prediction about the current user.

## 5. Browser metric definitions

### Dwell / hold time

The interval between pressing and releasing the same key:

```text
dwell_i = keyup_i − keydown_i
```

Higher values mean keys were held longer in that sample. Keyboard switches, accessibility settings, browser scheduling, and typing technique affect this value.

### Press–press interval

The interval between two consecutive key-down events:

```text
PP_i = keydown_(i+1) − keydown_i
```

It combines motor transition and pauses. TypeTrace uses its variability in the descriptive rhythm calculation.

### Release–press flight time

The interval between releasing one key and pressing the next:

```text
RP_i = keydown_(i+1) − keyup_i
```

A negative value means the next key was pressed before the earlier key was released. This overlap is normal in touch typing.

### Cadence

Completed key-down events per minute during the captured interval. It is not the same as words per minute and includes correction keys.

### Correction rate

The fraction of captured key-down events that are Backspace or Delete. It does not distinguish typo correction from intentional editing.

### Consistency

A within-sample regularity score derived from the relative variability of press–press intervals. It is useful for visualization and comparing similar tasks, but it is not a probability and is not used as the trained XGBoost confidence score.

### Rhythm

A descriptive blend of timing regularity and cadence balance. It is intentionally labeled as a UI summary—not a validated biometric score.

## 6. Install the web project

Requirements:

- Node.js 22.13 or newer;
- npm;
- a modern browser.

Commands:

```bash
npm install
npm run dev
```

Then open the URL printed by the development server.

Build validation:

```bash
npm run build
```

## 7. Install the machine-learning package

Python 3.10–3.12 is recommended.

Linux/macOS:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r ml/requirements.txt
```

Windows PowerShell:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r ml/requirements.txt
```

## 8. Test the complete training flow

Generate deterministic synthetic data:

```bash
python ml/generate_demo_data.py --output data/demo_keystrokes.csv
```

Train XGBoost:

```bash
python ml/train.py \
  --input data/demo_keystrokes.csv \
  --output artifacts/demo \
  --model xgb
```

If XGBoost is temporarily unavailable, test extraction, splitting, artifact generation, and prediction with:

```bash
python ml/train.py \
  --input data/demo_keystrokes.csv \
  --output artifacts/demo-histgb \
  --model histgb
```

Synthetic results only prove that the software runs. They must not be quoted as model performance.

## 9. Prepare real data

### Recommended tidy CSV

Each row is one completed key event:

```csv
subject_id,sample_id,collection_id,key_index,key_code,press_ms,release_ms
user-01,u01-s01-a01,session-01,0,KeyT,0.0,92.4
user-01,u01-s01-a01,session-01,1,KeyH,145.2,229.8
```

Rules:

- `subject_id`: stable pseudonymous label for the participant;
- `sample_id`: one typing attempt;
- `collection_id`: recording session/day; strongly recommended;
- `press_ms`: key-down timestamp;
- `release_ms`: matching key-up timestamp;
- timestamps must use the same monotonic clock within a sample;
- one press/release pair should appear only once;
- discard or flag incomplete events rather than silently inventing release times.

### Challenge-1-style wide CSV

The extractor also recognizes rows with `press-0`, `release-0`, `press-1`, `release-1`, and so on. A subject label must be available under `subject_id`, `user`, `subject`, `participant`, or `label`.

### Seconds versus milliseconds

If the median positive consecutive press interval is below 10, the extractor treats timestamps as seconds and multiplies them by 1000. Inspect several derived timings manually before training.

## 10. Feature engineering in detail

The reference Kaggle notebook groups timing values into histogram buckets. TypeTrace formalizes that representation with fixed, documented bins.

For every sample it computes:

- hold/dwell vector;
- press–press vector;
- release–press vector.

Invalid extremes are filtered, then each vector is mapped to 13 normalized histogram bins. The final vector is:

```text
[13 hold bins | 13 PP bins | 13 RP bins] = 39 dimensions
```

Normalized counts reduce the direct effect of different sequence lengths. Fixed bins make the feature order stable across training and inference.

The default model does not use actual typed characters. This improves content privacy but removes digraph-specific information that may improve accuracy in some fixed-text systems.

## 11. Training command

```bash
python ml/train.py \
  --input PATH/keystrokes.csv \
  --output artifacts/experiment-01 \
  --model xgb \
  --seed 42 \
  --jobs -1
```

The trainer checks:

- non-empty input;
- valid press/release pairs;
- exactly 39 extracted features;
- at least four samples per subject;
- all subjects remain in the training split.

## 12. Split strategy

### Cross-session holdout

When every subject has two or more `collection_id` values, TypeTrace holds out the lexically last collection for each subject. Enrollment uses earlier sessions, and testing uses a different collection.

Name sortable sessions consistently, for example `2026-07-01`, `2026-07-08`, `2026-07-15`, or zero-padded `session-01`, `session-02`.

### Stratified sample holdout

If collection IDs are missing, TypeTrace uses a stratified random holdout. This preserves each identity across train and test but may overestimate generalization when attempts were captured together.

The chosen strategy is written to `metrics.json`.

## 13. Model outputs

### `model.joblib`

Contains:

- trained classifier;
- label encoder;
- ordered feature names;
- model kind;
- verification threshold;
- artifact format version.

Never load a Joblib/Pickle artifact from an untrusted source. Loading can execute code.

### `metrics.json`

Contains sample counts, subject counts, split strategy, accuracy, balanced accuracy, macro-F1, and verification metrics.

### `confusion_matrix.csv`

Rows are true subjects; columns are predicted subjects. Check whether errors concentrate on a few participants.

### `manifest.json`

Records labels, feature order, input reference, format version, and a deployment warning.

## 14. Identification versus verification

### Identification

Question: “Which enrolled user is the closest match?”

```bash
python ml/predict.py \
  --model artifacts/experiment-01/model.joblib \
  --input samples/query.csv
```

The result provides the top three enrolled identities and class probabilities.

### Verification

Question: “Does this sample match the claimed enrolled identity?”

```bash
python ml/predict.py \
  --model artifacts/experiment-01/model.joblib \
  --input samples/query.csv \
  --claimed-user user-07
```

The result includes the claimed-user score, validation threshold, and an accepted/rejected decision.

A rejection should trigger a safe secondary check—not permanent lockout or an accusation.

## 15. Evaluation terms

- **Accuracy:** fraction of test samples assigned the correct enrolled identity.
- **Balanced accuracy:** average recall across subjects; helps when class counts differ.
- **Macro-F1:** gives every subject equal weight and combines precision/recall.
- **FAR:** fraction of impostor claims accepted at a threshold.
- **FRR:** fraction of genuine claims rejected at a threshold.
- **EER:** operating point where FAR and FRR are approximately equal.

Thresholds must be selected on development data and evaluated once on untouched test data. The bundled baseline estimates a threshold on its holdout for convenience; a publication-quality study should add a separate threshold-development partition.

## 16. Data collection protocol

Minimum pilot recommendation per participant:

- 8–12 fixed-text samples;
- 3 or more collection sessions;
- different days or meaningful time separation;
- consistent passage and instructions;
- device and keyboard metadata;
- a small set of informed-consent impostor attempts.

Also record:

- browser/application and version;
- operating system;
- keyboard layout;
- physical keyboard model or laptop model;
- language and passage ID;
- whether the participant normally touch-types;
- accessibility settings that affect keys.

Do not secretly capture general typing. Limit collection to an explicit field and show a visible recording state.

## 17. Privacy and security

Keystroke timing is behavioral biometric data. Treat it as sensitive even when text content is removed.

Recommended safeguards:

- informed consent with a clear purpose;
- pseudonymous subject IDs;
- encryption at rest and in transit;
- strict access control;
- short retention and documented deletion;
- no raw passwords, messages, or unrelated text;
- separation of identity lookup data from timing data;
- audit logs for model access;
- rate limits and replay protection for authentication;
- accessible alternative authentication.

The browser demo intentionally avoids backend storage. A research deployment must implement these controls separately.

## 18. Common interpretation errors

### “The rhythm score is 90, so identity confidence is 90%”

False. Rhythm is a descriptive UI score. Trained verification confidence comes from the saved classifier and validated threshold.

### “The typist made many corrections, so they were stressed”

Unsupported. The passage may be unfamiliar, the keyboard may differ, or the user may be editing intentionally.

### “Accuracy is 99%, so the system is ready”

Not necessarily. Check session leakage, duplicate rows, class imbalance, FAR/FRR, sample count, device dependence, and untouched external validation.

### “A different pattern means an impostor”

Not necessarily. Legitimate behavior changes over time and across hardware or conditions. Use secondary verification.

## 19. Troubleshooting

### No events appear in the browser

Click inside the sample textarea. TypeTrace observes only that field. Avoid browser shortcuts using Control/Command/Alt during the sample.

### Dwell times look unusually small or large

Automated typing tools produce unrealistic event timing. Test with physical typing. Check whether the input uses seconds or milliseconds and inspect press/release pairing.

### XGBoost installation fails

Use a supported Python version and upgrade pip. Install from `ml/requirements.txt`. Use `--model histgb` only to smoke-test the code flow; it is not a drop-in claim of equivalent research performance.

### A subject disappears from training

Collect more samples and verify `subject_id`, `sample_id`, and `collection_id`. Every enrolled class must have training examples after splitting.

### Performance collapses across sessions

This is important evidence. Investigate device change, passage change, event resolution, collection protocol, and insufficient enrollment diversity instead of tuning on the test set.

## 20. Recommended next improvements

1. Add a separate development set for threshold calibration.
2. Compare XGBoost with distance-based baselines such as Manhattan distance.
3. Add digraph-aware features for fixed-text experiments.
4. Calibrate probabilities before presenting confidence.
5. Measure cross-device and cross-day robustness explicitly.
6. Add continual template update only after studying poisoning and drift risks.
7. Report confidence intervals across participants and sessions.
8. Add external validation on a second dataset.

## 21. Reference

The project is based on the feature-distribution and XGBoost direction demonstrated in [Keystroke Dynamics Analysis and Prediction with XGBoost](https://www.kaggle.com/code/kartik2112/keystroke-dynamics-analysis-and-prediction-w-xgb). That notebook describes press–press, release–press and hold features and groups timing distributions into histogram buckets before modeling.

