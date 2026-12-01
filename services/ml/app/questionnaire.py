"""Prakriti (body-constitution) questionnaire.

The 17 traits and their answers come from the original AyurCare dataset
(`data/trialdata1.xlsx`). In that sheet each trait has three answers and the
column order is Vata, Pitta, Kapha. This module is the single source of truth:
the training script, the prediction API and the web form all read it.
"""

from __future__ import annotations

DOSHAS: tuple[str, str, str] = ("Vata", "Pitta", "Kapha")

# (feature, category, question, [(value_in_dataset, friendly_label), x3 in V/P/K order])
_RAW: list[tuple[str, str, str, list[tuple[str, str]]]] = [
    ("height", "Body", "What is your height compared to most people?", [
        ("Short", "Short, or very tall and lanky"),
        ("Normal", "Average height"),
        ("Tall", "Tall and well built"),
    ]),
    ("weight", "Body", "How does your weight usually behave?", [
        ("Underweight", "Underweight, hard to gain"),
        ("Normal", "Normal, stable"),
        ("Overweight", "Tends to be overweight, hard to lose"),
    ]),
    ("complexion", "Body", "What is your natural complexion?", [
        ("Brown", "Darker or brownish, dull"),
        ("Wheatish", "Wheatish, reddish or flushed"),
        ("Fair", "Fair, pale, bright"),
    ]),
    ("gait", "Body", "How do you usually walk?", [
        ("Fast", "Fast and light"),
        ("Normal", "Medium pace, purposeful"),
        ("Slow", "Slow and steady"),
    ]),
    ("voice", "Body", "How does your voice sound?", [
        ("Harsh", "Harsh, dry or cracking"),
        ("Thin", "Sharp, high pitched, clear"),
        ("Heavy", "Deep, heavy, pleasant"),
    ]),
    ("hair_color", "Body", "What is your hair colour like?", [
        ("Grey", "Greying, dull or brownish"),
        ("Very black", "Very black, or greying early"),
        ("Normal", "Normal dark, glossy"),
    ]),
    ("iris_color", "Body", "What colour are your eyes (iris)?", [
        ("Blue/Dark brown", "Blue-grey or dark brown, small and restless"),
        ("Black", "Black, sharp and penetrating"),
        ("Brown", "Brown, large and calm"),
    ]),
    ("skin", "Body", "How is your skin most of the time?", [
        ("Dry", "Dry, rough, cracks easily"),
        ("Normal", "Warm, soft, prone to rashes"),
        ("Oily/Moist", "Oily, moist, smooth"),
    ]),
    ("hair", "Body", "What is your hair texture?", [
        ("Dry", "Dry, frizzy, split ends"),
        ("Wheatish", "Fine and soft, light or reddish"),
        ("Oily/Moist", "Thick, oily, lustrous"),
    ]),
    ("muscles", "Body", "How would you describe your muscle build?", [
        ("Thin", "Thin, lean, poorly developed"),
        ("Normal", "Medium, well defined"),
        ("Fat", "Heavy, well covered, firm"),
    ]),
    ("nails", "Body", "How are your nails?", [
        ("Dry", "Dry, rough, brittle"),
        ("Thin", "Thin, soft, pinkish"),
        ("Oily/Moist", "Thick, smooth, shiny"),
    ]),
    ("bones", "Body", "How are your bones and joints?", [
        ("Thin, fragile", "Thin, prominent joints, crack easily"),
        ("Normal", "Medium, normal"),
        ("Thick and strong", "Thick, broad and strong"),
    ]),
    ("favorite_taste", "Diet", "Which taste do you prefer most?", [
        ("Sweet", "Sweet, warm foods and drinks"),
        ("Salty", "Salty or sour, and cold drinks"),
        ("Bitter", "Bitter, pungent, spicy"),
    ]),
    ("sleep", "Lifestyle", "How much do you sleep?", [
        ("Less", "Light, short, easily disturbed"),
        ("Normal", "Moderate and sound"),
        ("Over", "Deep and long, hard to wake up"),
    ]),
    ("appetite", "Diet", "How is your appetite?", [
        ("Irregular", "Irregular, sometimes hungry, sometimes not"),
        ("Excessive", "Strong, I get irritable if I skip a meal"),
        ("Moderate", "Steady and moderate, I can skip meals"),
    ]),
    ("temperament", "Mind", "How do you make decisions?", [
        ("Firm in decisions", "Quickly, but I often change my mind"),
        ("Angry in decisions", "Quickly and firmly, sometimes with anger"),
        ("Constant in decisions", "Slowly, then I stay constant"),
    ]),
    ("pain_tolerance", "Mind", "How do you handle physical pain?", [
        ("Highly tolerant", "I notice it a lot but carry on"),
        ("Moderately tolerant", "Moderately tolerant"),
        ("Low tolerance", "I find pain hard to bear"),
    ]),
]

# Original spreadsheet column names, used when importing trialdata1.xlsx.
SHEET_COLUMNS: dict[str, str] = {
    "height": "height", "Weight": "weight", "Complexion": "complexion", "Gait": "gait",
    "Voice": "voice", "Hair color": "hair_color", "Iris color": "iris_color", "skin": "skin",
    "hair": "hair", "muscles": "muscles", "nails": "nails", "Bones": "bones",
    "Favorite juice": "favorite_taste", "sleep": "sleep", "Appetite": "appetite",
    "Temperament": "temperament", "feeling of pain": "pain_tolerance",
}

QUESTIONS: list[dict] = [
    {
        "id": fid,
        "category": category,
        "text": text,
        "options": [
            {"value": value, "label": label, "dosha": DOSHAS[i]}
            for i, (value, label) in enumerate(opts)
        ],
    }
    for fid, category, text, opts in _RAW
]

FEATURES: list[str] = [q["id"] for q in QUESTIONS]
OPTION_VALUES: dict[str, list[str]] = {q["id"]: [o["value"] for o in q["options"]] for q in QUESTIONS}
OPTION_DOSHA: dict[str, dict[str, str]] = {
    q["id"]: {o["value"]: o["dosha"] for o in q["options"]} for q in QUESTIONS
}

assert len(QUESTIONS) == 17


def validate_answers(answers: dict[str, str]) -> list[str]:
    """Return a list of problems; empty if every question has a valid answer."""
    problems = [f"missing answer for '{f}'" for f in FEATURES if f not in answers]
    problems += [f"unknown question '{k}'" for k in answers if k not in OPTION_DOSHA]
    problems += [
        f"invalid answer '{v}' for '{k}'"
        for k, v in answers.items()
        if k in OPTION_DOSHA and v not in OPTION_DOSHA[k]
    ]
    return problems


def trait_distribution(answers: dict[str, str]) -> dict[str, float]:
    """Share of answers that point to each dosha, in percent (sums to 100)."""
    counts = {d: 0 for d in DOSHAS}
    for fid, value in answers.items():
        counts[OPTION_DOSHA[fid][value]] += 1
    total = sum(counts.values()) or 1
    return {d: round(100 * c / total, 1) for d, c in counts.items()}
