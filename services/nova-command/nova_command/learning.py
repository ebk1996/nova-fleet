from __future__ import annotations

import math
import os

from .agents import AGENTS
from .store import Store


def evaluate_observations(agent: str, baseline: float, observations: list[float], note: str = "", max_rounds: int = 3):
    """Evaluate a finite batch of measured candidates without changing source code."""
    if agent not in AGENTS:
        raise ValueError("unknown agent")
    try:
        score = float(baseline)
    except (TypeError, ValueError):
        raise ValueError("baseline must be a number")
    if not math.isfinite(score) or not 0 <= score <= 1:
        raise ValueError("baseline must be between 0 and 1")
    if not isinstance(observations, list) or not observations:
        raise ValueError("at least one measured observation is required")
    rounds = max(1, min(int(max_rounds), 5))
    results = []
    for index, candidate in enumerate(observations[:rounds], 1):
        try:
            candidate = float(candidate)
        except (TypeError, ValueError):
            raise ValueError("observations must be numeric")
        if not math.isfinite(candidate) or not 0 <= candidate <= 1:
            raise ValueError("scores must be finite and normalized between 0 and 1")
        outcome = "accepted" if candidate > score else "rejected"
        results.append({"round":index,"baseline":score,"candidate":candidate,"outcome":outcome,
                        "note":f"round={index}; {str(note)[:300]}"})
        if outcome == "accepted":
            score = candidate
    return {"agent":agent,"rounds":len(results),"final_score":score,"results":results,"code_modified":False}


class LearningEngine:
    """Finite, score-gated learning. It never edits its own code."""

    def __init__(self, store: Store):
        self.store = store
        configured = int(os.getenv("NOVA_MAX_LEARNING_ROUNDS", "3"))
        self.max_rounds = max(1, min(configured, 5))

    def run(
        self,
        agent: str,
        baseline: float,
        observations: list[float],
        note: str = "",
    ):
        evaluation = evaluate_observations(agent, baseline, observations, note, self.max_rounds)
        results = []
        for item in evaluation["results"]:
            result = self.store.record_experiment(agent, item["baseline"], item["candidate"], item["note"])
            results.append({**item, **result})
        return {"agent":agent,"rounds":len(results),"final_score":evaluation["final_score"],
                "results":results,"code_modified":False}
