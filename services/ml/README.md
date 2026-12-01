# AyurCare ML service

FastAPI service that predicts a person's **Prakriti** (Ayurvedic body constitution) from a 17-question questionnaire.

| Endpoint | What it does |
| --- | --- |
| `GET /questionnaire` | The 17 questions and their Vata / Pitta / Kapha answers |
| `POST /predict` | `{ "answers": { "height": "Short", ... } }` → Prakriti type, confidence, class probabilities, V/P/K percentages |
| `GET /model` | Training metrics: model comparison, test scores, confusion matrix |
| `GET /health` | Liveness check |

When `ML_API_KEY` is set, `/predict` and `/model` require the `x-internal-key` header (the Node API sends it).

## Data

`data/trialdata1.xlsx` is the original AyurCare trait sheet: 17 traits, each with three answers in Vata, Pitta, Kapha order. There is no real labelled patient data, so the training set is synthetic:

1. Each synthetic person gets a hidden Vata/Pitta/Kapha mix, drawn (Dirichlet) around one of seven Prakriti types: Vata, Pitta, Kapha, Vata-Pitta, Vata-Kapha, Pitta-Kapha, Tridoshic.
2. Answers are sampled from that mix with per-person noise and per-question reliability, because self-reported answers are imperfect.
3. The **label comes from the hidden mix**, not from counting answers.

The original notebook picked answers uniformly at random and labelled rows by counting them, so a model could only re-learn the counting rule. This generator gives the model a real inference problem and also lets a regressor learn V/P/K percentages.

## Training

```bash
pip install -r requirements-dev.txt
python -m training.generate_dataset   # writes data/prakriti_synthetic.csv (6,000 rows, seed 42)
python -m training.train              # writes models/prakriti_model.joblib + models/metrics.json
python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

`train.py` compares four classifiers with stratified 5-fold cross-validation, then scores the best on a held-out 20% test set:

| Model | CV accuracy | CV macro-F1 |
| --- | --- | --- |
| **Logistic regression (selected)** | **77.0%** | 0.52 |
| Logistic regression, class-balanced | 71.2% | 0.58 |
| Random forest | 75.7% | 0.37 |
| Histogram gradient boosting | 73.4% | 0.46 |

Held-out test set: **76.9% accuracy** over 7 types, **90.3%** of predictions name the correct dominant dosha, and the V/P/K percentages are within **±6.4 points** on average. Dual types and Tridoshic are the hardest to tell apart from 17 answers. The class-balanced model finds them more often but makes the confidence scores shown to users less honest, so plain logistic regression is used.
