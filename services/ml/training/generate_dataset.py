"""Generate a synthetic, labelled Prakriti dataset.

Why not the original approach?
The old notebook picked every answer uniformly at random and then labelled each
row by counting answers. A model trained on that only re-learns the counting
rule, and uniform answers describe nobody real (most rows end up "mixed").

Here every synthetic person first gets a hidden constitution: a Vata/Pitta/Kapha
mix drawn around one of seven Prakriti types. Their answers are then sampled
from that mix, with per-person noise and per-question reliability, the way real
self-reported answers are noisy. The label comes from the hidden mix, not from
the answers, so the model has to learn to infer the constitution from imperfect
evidence. The hidden mix is also kept so a second model can estimate the
Vata/Pitta/Kapha percentages.

Usage: python -m training.generate_dataset --rows 6000 --seed 42
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from app.questionnaire import DOSHAS, FEATURES, OPTION_VALUES

# Dirichlet concentration (Vata, Pitta, Kapha) for each Prakriti type, plus how
# common the type is. Single-dosha and dual types are the most common in
# Ayurvedic literature; balanced (Sama/Tridoshic) Prakriti is rare.
ARCHETYPES: dict[str, tuple[tuple[float, float, float], float]] = {
    "Vata": ((9.0, 3.0, 2.5), 0.17),
    "Pitta": ((3.0, 9.0, 2.5), 0.17),
    "Kapha": ((2.5, 3.0, 9.0), 0.17),
    "Vata-Pitta": ((7.5, 7.5, 2.5), 0.15),
    "Vata-Kapha": ((7.5, 2.5, 7.5), 0.11),
    "Pitta-Kapha": ((2.5, 7.5, 7.5), 0.15),
    "Tridoshic": ((10.0, 10.0, 10.0), 0.08),
}

# Gap thresholds used to name a constitution from its hidden mix.
SINGLE_GAP = 0.08  # leader must beat the runner-up by this much to be single-dosha
TRI_SPREAD = 0.10  # max minus min below this means balanced


def label_from_mix(mix: np.ndarray) -> str:
    order = np.argsort(mix)[::-1]
    top, second, third = mix[order]
    if top - third < TRI_SPREAD:
        return "Tridoshic"
    if top - second < SINGLE_GAP:
        pair = sorted(order[:2])
        return f"{DOSHAS[pair[0]]}-{DOSHAS[pair[1]]}"
    return DOSHAS[order[0]]


def generate(rows: int, seed: int) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    names = list(ARCHETYPES)
    weights = np.array([ARCHETYPES[n][1] for n in names])
    weights /= weights.sum()

    # Some traits (body build, weight) are more telling than others (taste, pain).
    reliability = rng.uniform(0.65, 1.0, size=len(FEATURES))
    sharpness = 2.2  # >1 makes the dominant dosha show up more clearly in answers

    records = []
    for _ in range(rows):
        archetype = names[rng.choice(len(names), p=weights)]
        mix = rng.dirichlet(ARCHETYPES[archetype][0])
        noise = rng.uniform(0.03, 0.25)  # how carelessly this person answers

        p = mix**sharpness
        p /= p.sum()
        row: dict[str, object] = {}
        for j, feature in enumerate(FEATURES):
            eps = noise + (1 - reliability[j]) * 0.4
            probs = (1 - eps) * p + eps / 3
            row[feature] = OPTION_VALUES[feature][rng.choice(3, p=probs)]
        row.update({"vata": mix[0], "pitta": mix[1], "kapha": mix[2]})
        row["prakriti"] = label_from_mix(mix)
        records.append(row)
    return pd.DataFrame.from_records(records)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--rows", type=int, default=6000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out", type=Path, default=Path("data/prakriti_synthetic.csv"))
    args = parser.parse_args()

    df = generate(args.rows, args.seed)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    df.round({"vata": 4, "pitta": 4, "kapha": 4}).to_csv(args.out, index=False)
    print(f"Wrote {len(df)} rows to {args.out}")
    print(df["prakriti"].value_counts().to_string())


if __name__ == "__main__":
    main()
