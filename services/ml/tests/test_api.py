from fastapi.testclient import TestClient

from app.main import app
from app.questionnaire import FEATURES, OPTION_VALUES, QUESTIONS, trait_distribution, validate_answers


def answers_for(index: int) -> dict[str, str]:
    """All answers pointing to one dosha (0=Vata, 1=Pitta, 2=Kapha)."""
    return {f: OPTION_VALUES[f][index] for f in FEATURES}


def test_questionnaire_shape():
    assert len(QUESTIONS) == 17
    for q in QUESTIONS:
        assert [o["dosha"] for o in q["options"]] == ["Vata", "Pitta", "Kapha"]


def test_validate_answers():
    assert validate_answers(answers_for(0)) == []
    bad = answers_for(0) | {"skin": "Scaly"}
    bad.pop("sleep")
    problems = validate_answers(bad)
    assert any("sleep" in p for p in problems)
    assert any("Scaly" in p for p in problems)


def test_trait_distribution():
    assert trait_distribution(answers_for(1)) == {"Vata": 0.0, "Pitta": 100.0, "Kapha": 0.0}


def test_predict_pure_types():
    with TestClient(app) as client:
        for index, dosha in enumerate(["Vata", "Pitta", "Kapha"]):
            res = client.post("/predict", json={"answers": answers_for(index)})
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["prakriti"] == dosha
            assert body["dominant_dosha"] == dosha
            assert abs(sum(body["percentages"].values()) - 100) < 0.5
            assert abs(sum(body["probabilities"].values()) - 1) < 0.01


def test_predict_dual_type():
    mixed = {f: OPTION_VALUES[f][i % 2] for i, f in enumerate(FEATURES)}  # alternate Vata/Pitta
    with TestClient(app) as client:
        body = client.post("/predict", json={"answers": mixed}).json()
    assert body["percentages"]["Kapha"] < 20
    assert body["prakriti"] in {"Vata-Pitta", "Vata", "Pitta"}


def test_predict_rejects_bad_input():
    with TestClient(app) as client:
        res = client.post("/predict", json={"answers": {"skin": "Dry"}})
    assert res.status_code == 422


def test_questionnaire_and_health_endpoints():
    with TestClient(app) as client:
        assert client.get("/health").json()["model_loaded"] is True
        assert len(client.get("/questionnaire").json()["questions"]) == 17
        assert "selected_model" in client.get("/model").json()
