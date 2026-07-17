# TypeTrace — Keystroke Dynamics Lab

TypeTrace is a privacy-first keystroke dynamics project with two parts:

1. A polished browser lab that captures press/release timing locally and explains a typing session.
2. A reproducible Python baseline that converts hold, press–press and release–press timing distributions into 39 histogram features and trains an XGBoost identity model.

The machine-learning approach is based on Kartik Shenoy's [Keystroke Dynamics Analysis and Prediction with XGBoost](https://www.kaggle.com/code/kartik2112/keystroke-dynamics-analysis-and-prediction-w-xgb). TypeTrace keeps the notebook's histogram idea and adds reusable scripts, cross-session evaluation when session IDs exist, verification thresholds, FAR/FRR reporting, a prediction command, tests, and explicit scientific limitations.

## What the project tells you

From a typing sample, the browser lab can describe:

- average key hold/dwell time;
- release-to-next-press flight time;
- press cadence;
- within-sample timing consistency;
- correction rate;
- overlapping versus separated key transitions;
- whether the sample is long enough for a basic descriptive profile.

With multiple labeled enrollment sessions, the ML package can estimate which enrolled typist is the closest match or verify a claimed enrolled identity.

It must **not** be used to infer intelligence, honesty, personality, emotion, fatigue, stress, health, or a medical condition. These claims are not supported by one keystroke sample. Identity results are also device-, task-, language-, and population-sensitive.

## Project structure

```text
typetrace-keystroke/
├── app/
│   ├── page.tsx                 # Interactive browser lab
│   └── globals.css              # Editorial evidence-ledger visual system
├── ml/
│   ├── feature_extraction.py    # Wide/tidy CSV → 39 histogram features
│   ├── generate_demo_data.py    # Reproducible synthetic smoke-test data
│   ├── train.py                 # XGBoost training and evaluation
│   ├── predict.py               # Identification and claimed-user verification
│   ├── requirements.txt
│   └── tests/test_features.py
├── MANUAL.md                    # Complete user and research manual
├── README.md
└── package.json
```

## 1. Start the web interface

Requirements: Node.js 22.13 or newer and npm.

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal. The browser lab does not require the Python environment or a trained model.

Production check:

```bash
npm run build
```

### Browser lab privacy

Timing is captured only when the TypeTrace textarea is focused. The hosted demo performs calculations in browser memory. It does not send the passage or individual key events to a backend. “Export timing profile” creates a local JSON file containing aggregate metrics only.

## 2. Create the Python environment

Python 3.10–3.12 is recommended.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r ml/requirements.txt
```

Windows PowerShell activation:

```powershell
.venv\Scripts\Activate.ps1
```

## 3. Run a complete smoke test

The generator creates synthetic timing data for testing installation and code flow. It is not research evidence.

```bash
python ml/generate_demo_data.py --output data/demo_keystrokes.csv
python ml/train.py \
  --input data/demo_keystrokes.csv \
  --output artifacts/demo \
  --model xgb
```

Expected artifacts:

```text
artifacts/demo/
├── model.joblib
├── metrics.json
├── manifest.json
└── confusion_matrix.csv
```

Predict the demo samples:

```bash
python ml/predict.py \
  --model artifacts/demo/model.joblib \
  --input data/demo_keystrokes.csv
```

Verify a claimed enrolled user:

```bash
python ml/predict.py \
  --model artifacts/demo/model.joblib \
  --input data/demo_keystrokes.csv \
  --claimed-user user-00
```

## 4. Supported dataset formats

### A. Tidy format — recommended

One completed key per row:

| subject_id | sample_id | collection_id | key_index | key_code | press_ms | release_ms |
| --- | --- | --- | ---: | --- | ---: | ---: |
| user-01 | u01-s01-a01 | session-01 | 0 | KeyT | 0.0 | 92.4 |
| user-01 | u01-s01-a01 | session-01 | 1 | KeyH | 145.2 | 229.8 |

Required columns: `subject_id`, `sample_id`, `press_ms`, and `release_ms`. `collection_id` is strongly recommended because it enables cross-session holdout. `key_code` and `key_index` are useful for auditing but are not used by the default 39-feature model.

Accepted aliases are documented in `ml/feature_extraction.py`.

### B. Challenge-1-style wide format

One attempt per row:

| user | attempt | press-0 | release-0 | press-1 | release-1 | ... |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| user-01 | 1 | 0.000 | 0.092 | 0.145 | 0.230 | ... |

Timestamps may be in seconds or milliseconds. TypeTrace infers the unit from consecutive press intervals and converts seconds to milliseconds.

## 5. Feature engineering

For key `i`:

```text
Hold_i          = release_i − press_i
PressPress_i    = press_(i+1) − press_i
ReleasePress_i  = press_(i+1) − release_i
```

Each distribution is placed into 13 fixed timing bins and normalized by its sample count:

```text
13 hold bins + 13 press–press bins + 13 release–press bins = 39 features
```

This keeps the core representation close to the Kaggle reference while making feature order explicit and reproducible.

## 6. Training and evaluation

Default training:

```bash
python ml/train.py --input PATH_TO_DATA.csv --output artifacts/my_model
```

Options:

```text
--model xgb|histgb    Default: xgb. histgb is a dependency-light smoke-test baseline.
--test-size 0.25      Used only when collection/session IDs are unavailable.
--seed 42             Reproducible split and model seed.
--jobs -1             Parallel XGBoost workers.
```

Split behavior:

- If every user has at least two `collection_id` values, the final collection per user is held out. This better tests day/session change.
- Otherwise, a stratified sample holdout is used. This is less realistic and is reported clearly in `metrics.json`.

Reported metrics:

- accuracy;
- balanced accuracy;
- macro-F1;
- confusion matrix;
- estimated verification threshold;
- false acceptance rate (FAR);
- false rejection rate (FRR);
- approximate equal-error rate (EER).

Do not report accuracy alone. A model can appear accurate while failing particular users or accepting too many impostors.

## 7. Real data collection recommendation

For a defensible pilot:

- collect at least 8–12 samples per person;
- collect across at least 3 sessions on different days;
- keep a consistent fixed passage for fixed-text authentication;
- record keyboard/device, layout, operating system, language, and task condition;
- collect genuine and informed-consent impostor attempts;
- separate enrollment, threshold-development, and final test data;
- never tune the threshold on the final test set.

For deployment research, larger and more diverse samples are required.

## 8. Run tests

```bash
python -m unittest discover -s ml/tests -v
npm run build
```

## 9. Common problems

### `ModuleNotFoundError: xgboost`

Activate the virtual environment and install `ml/requirements.txt`. To test the remaining pipeline first:

```bash
python ml/train.py --input data/demo_keystrokes.csv --output artifacts/demo --model histgb
```

### “Every subject needs at least four samples”

The trainer rejects datasets that are too small for its holdout flow. Collect more attempts or correct subject/sample identifiers.

### Very high accuracy on a tiny dataset

Treat it as a warning, not proof. Check whether the same recording session, copied rows, or device-specific artifacts occur in both train and test data.

### Browser timings differ from the research dataset

Browser event scheduling, device latency, background load, and browser privacy controls affect resolution. Do not compare absolute values across collection software without calibration.

## License and use

The project code is provided as a research and educational baseline. Review dataset licensing separately. Do not deploy keystroke biometrics for covert monitoring, employment scoring, medical inference, or high-stakes access decisions without consent, security review, population-specific validation, and an accessible fallback.

