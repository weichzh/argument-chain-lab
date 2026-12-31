import json
import re
from collections import Counter
from pathlib import Path

PROTOCOL = json.loads(
    (Path(__file__).resolve().parents[1] / "assets/protocol.json").read_text(
        encoding="utf-8"
    )
)
LIMITS = PROTOCOL["limits"]
MOVES = PROTOCOL["moves"]
QUOTES = {"decision", "effect", "rule", "concern", "role"}
BASES = {"effect", "rule", "concern"}
CLOSED = {
    "exception",
    "incomparable",
    "unresolved",
    "decline",
    "skip",
    "equal",
    "independent",
}
FOLLOW = {
    "unsure": "uncertainty",
    "missing": "evidence",
    "qualify": "boundary",
    "explore": "common",
    "plural": "comparison",
    "norm": "scope",
    "changed": "difference",
    "reject": "clarify",
}
SIGNALS = CLOSED | set(FOLLOW) | {"said", "same", "revise"}
CONTINUATIONS = set(FOLLOW.values()) | {"remaining"}
INTRO = {"open", "broaden"}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def fields(data, allowed):
    check(isinstance(data, dict), "输入必须是 JSON 对象。")
    check(
        set(data) <= allowed,
        "包含未定义的字段。" + " ".join(sorted(set(data) - allowed)),
    )


def text(value, limit):
    check(
        isinstance(value, str) and 0 < len(value.strip()) <= limit,
        f"需提供 1 至 {limit} 字的文本。",
    )
    return value.strip()


def evidence(data, initial):
    fields(
        data,
        QUOTES
        | {"quote", "pair", "signal"}
        | ({"topic", "scene"} if initial else set()),
    )
    signal = data.get("signal", "said")
    check(isinstance(signal, str) and signal in SIGNALS, "未知的回答类型。")
    check(
        not initial or signal not in {"same", "changed", "revise", "skip"},
        "初答需要独立的判断或原话。",
    )
    if signal == "skip":
        check(len(data) == 1, "跳过时不记录其他内容。")
        return {"signal": signal}
    quote = text(data.get("quote"), 1600)
    result = {"quote": quote, "signal": signal}
    if initial:
        result["topic"] = text(data.get("topic"), 48)
        check(not re.search(r"[？?\n]", result["topic"]), "议题请用简短名词或短语。")
        if "scene" in data:
            result["scene"] = text(data["scene"], 300)
    for key in sorted(QUOTES & data.keys()):
        fragment = text(data[key], 280)
        check(fragment in quote, f"{key} 必须逐字取自本次回答。")
        result[key] = fragment
    if "pair" in data:
        pair = data["pair"]
        check(isinstance(pair, list) and len(pair) == 2, "需要两处明确的原话。")
        parts = [text(part, 200) for part in pair]
        check(
            all(part in quote for part in parts) and parts[0] != parts[1],
            "两处顾虑须有分别对应的原话。",
        )
        result["pair"] = parts
    return result


def append_topics(state, items):
    check(isinstance(items, list) and items, "请给出至少一条初答。")
    topics = state["topics"]
    check(len(topics) + len(items) <= LIMITS["topics"], "请只保留这次要谈的几个议题。")
    for raw in items:
        item = evidence(raw, True)
        check(
            all(normalized(t["topic"]) != normalized(item["topic"]) for t in topics),
            "同一议题的原话请放在一起。",
        )
        topics.append({"id": len(topics) + 1, **item})


def rows_for(state, number):
    return [r for r in state["history"] if r.get("id") == number]


def track(state, item):
    rows = rows_for(state, item["id"])
    answered = [r for r in rows if "answer" in r]
    changes = [r for r in answered if r["answer"]["signal"] == "revise"]
    web = item.get("web", {})
    original = changes[-1]["answer"] if changes else web.get("revision", item)
    previous = answered[-1] if answered else None
    last = previous["answer"] if previous else item
    used = {r["move"] for r in rows if r["move"] != "amend"}
    used.update(web.get("tested", []))
    facts = {k: original[k] for k in QUOTES | {"pair"} if k in original}
    for row in answered:
        if changes and row["turn"] <= changes[-1]["turn"]:
            continue
        if row["move"] in {
            "reason",
            "boundary",
            "conditional",
            "example",
            "limit",
            "own_reason",
        }:
            facts.update(
                {k: row["answer"][k] for k in QUOTES | {"pair"} if k in row["answer"]}
            )
    return {
        "id": item["id"],
        "topic": item["topic"],
        "original": original,
        "last": last,
        "previous": previous,
        "used": used,
        "facts": facts,
        "web": web if not changes else {},
        "count": sum(r["move"] != "amend" for r in answered),
        "closed": item["signal"] in CLOSED
        or web.get("closure") in CLOSED
        or any(r["answer"]["signal"] in CLOSED for r in answered),
    }


def options(line):
    last = line["last"]
    signal = last["signal"]
    if line["closed"] or line["count"] >= LIMITS["per_topic"]:
        return []
    used = line["used"]
    facts = line["facts"]
    previous = line["previous"]
    if line["web"] and not previous:
        move = line["web"]["next"]
        return [move] if move and move not in used else []
    if signal == "changed" and previous and previous["move"] in {"effect", "relief"}:
        return []
    follow = FOLLOW.get(signal)
    explained = bool(BASES & last.keys())
    if signal == "unsure" and "concern" in last:
        follow = "relief"
    elif signal == "unsure" and "pair" in last:
        follow = "tradeoff"
    elif signal == "changed" and explained:
        follow = None
    if (
        signal == "same"
        and previous
        and previous["move"] in {"effect", "relief"}
        and "decision" in facts
    ):
        follow = "alternative" if explained or "rule" in facts else "remaining"
    if follow and follow not in used:
        return [follow]
    if signal in FOLLOW and signal != "changed":
        return []
    choices = []
    if (
        previous
        and previous["move"] in {"remaining", "own_reason"}
        and "remaining" in used
        and signal == "said"
        and explained
    ):
        choices.append("alternative")
    if "pair" in facts:
        choices.append("tradeoff")
    if "effect" in facts:
        choices.append("effect")
    if "concern" in facts:
        choices.append("relief")
    if not used and not (BASES | {"pair"}) & facts.keys():
        choices.append("reason")
    if "role" in facts:
        choices.append("role")
    new_basis = previous and previous["move"] in {"example", "own_reason"} and explained
    if (
        "decision" in facts
        and "alternative" not in used
        and (not line["web"] or new_basis)
    ):
        choices.append("cost")
    return [choice for choice in choices if choice not in used]


def choose(state):
    history = state["history"]
    topics = state["topics"]
    if not topics:
        return None if history else ("open", None)
    latest = history[-1] if history else {}
    signal = latest.get("answer", {}).get("signal")
    if latest.get("id") and signal in {"qualify", "reject", "explore"}:
        line = track(state, topics[latest["id"] - 1])
        move = FOLLOW[signal]
        if not line["closed"] and move not in line["used"]:
            return move, line
    if (
        not state["single"]
        and topics[0]["signal"] not in CLOSED
        and len(topics) < LIMITS["initial_topics"]
        and not any(r["move"] == "broaden" for r in history)
    ):
        return "broaden", None
    turns = [
        r for r in history if r.get("id") and "answer" in r and r["move"] != "amend"
    ]
    if len(turns) >= LIMITS["total"]:
        return None
    recent = turns[-LIMITS["consecutive"] :]
    frequency = Counter(t["move"] for t in turns)
    candidates = []
    for topic in topics:
        line = track(state, topic)
        for index, move in enumerate(options(line)):
            consecutive = len(recent) == LIMITS["consecutive"] and all(
                t["id"] == line["id"] for t in recent
            )
            repeated = bool(turns and turns[-1]["move"] == move)
            if move in {"scope", "comparison"} and frequency[move]:
                continue
            if repeated and move not in {"clarify", "boundary"}:
                continue
            connected = move in CONTINUATIONS and line["previous"] is not None
            priority = (
                consecutive,
                not connected,
                line["count"],
                repeated,
                frequency[move],
                index,
                line["id"],
            )
            candidates.append((priority, move, line))
    if not candidates:
        return None
    _, move, line = min(candidates, key=lambda candidate: candidate[0])
    return move, line


def schedule(state):
    pick = choose(state)
    state["serial"] += 1
    state["pending"] = None
    if pick is None:
        state["status"] = "complete"
        return
    move, line = pick
    pending = {"turn": state["serial"], "move": move}
    if line:
        pending["id"] = line["id"]
    if "need" not in MOVES[move]:
        topic = line["topic"] if line else ""
        change = ""
        if move == "remaining":
            if line["previous"]:
                change = line["previous"]["change"]
            else:
                change = (
                    line["web"]["answers"][-1]["situation"]
                    .removeprefix("假设")
                    .rstrip("。")
                )
        pending["question"] = MOVES[move]["question"].format(topic=topic, change=change)
    state["pending"] = pending


def new_state(session_id, single, items, web=None):
    state = {
        "version": PROTOCOL["version"],
        "session": session_id,
        "status": "active",
        "single": single,
        "serial": 0,
        "topics": [],
        "history": [],
    }
    if items is not None:
        append_topics(state, items)
    if web:
        state["topics"][0]["web"] = web
    schedule(state)
    return state


def context(state, pending):
    if "id" not in pending:
        return {}
    item = state["topics"][pending["id"] - 1]
    line = track(state, item)
    result = {
        "topic": item["topic"],
        "quote": line["original"]["quote"],
        **line["facts"],
    }
    if "scene" in item:
        result["scene"] = item["scene"]
    web = item.get("web", {})
    if web.get("version") == 4:
        rows = web["answers"]
        result["web"] = {"answers": rows, "focus": web["focus"], "last": rows[-1]}
        if line["web"]:
            focus = rows[web["focus"]]
            result["scene"] = "\n".join(filter(None, (focus["situation"], focus["question"])))
            if focus["note"].strip():
                result["quote"] = focus["note"]
    elif line["web"]:
        rows = line["web"]["answers"]
        result["web"] = {
            "last": rows[-1],
            "tested": line["web"]["tested"],
        }
        prior = next(
            (row for row in reversed(rows[:-1]) if row["kind"] != "opening"), None
        )
        if prior:
            result["web"]["prior"] = prior
        if line["web"].get("version") == 3:
            result["web"]["original"] = rows[0]
            if rows[1:-2]:
                result["web"]["earlier"] = rows[1:-2]
        if line["web"].get("version") == 2:
            if "confirmed" in line["web"]:
                result["web"]["confirmed"] = line["web"]["confirmed"]
            if "options" in rows[0] or "revision" in line["web"] or any(row["kind"] == "conflict" for row in rows):
                result["web"]["original"] = rows[0]
            related = [row for row in rows[1:] if row["kind"] == "opening"]
            if related:
                result["web"]["related"] = related
            earlier = [row for row in rows[:-2] if row["kind"] != "opening"]
            if earlier:
                result["web"]["earlier"] = earlier
    previous = line["previous"]
    if previous and (
        pending["move"] in CONTINUATIONS | {"alternative"}
        or line["last"]["signal"] == "unsure"
    ):
        result["previous"] = {
            "question": previous["question"],
            "quote": previous["answer"]["quote"],
        }
        if line["last"]["signal"] == "unsure":
            result.update(
                {k: line["last"][k] for k in ("concern", "pair") if k in line["last"]}
            )
    return result


def current(state):
    result = {"session": state["session"], "status": state["status"]}
    if state["status"] != "active":
        return result
    pending = state["pending"]
    result.update({k: v for k, v in pending.items() if k != "prediction"})
    if "id" in pending:
        result["source"] = context(state, pending)
    if "question" in pending:
        return {**result, "action": "ask"}
    return {**result, "action": "frame", "need": MOVES[pending["move"]]["need"]}


def normalized(value):
    return re.sub(r"[\W_]", "", value).casefold()


def verify_serial(state, data):
    turn = data.get("turn")
    check(type(turn) is int and turn == state["serial"], "问题已变更。请读取当前问题。")


def require_turn(state, data):
    check(state["status"] == "active", "本次访谈未在进行中。")
    verify_serial(state, data)
    return state["pending"]


def record_prediction(state, item, pending):
    if pending["move"] not in {"effect", "cost", "relief", "role", "alternative"}:
        return
    if not item.get("decision") or item.get("web") or item["signal"] != "said":
        return
    rows = rows_for(state, item["id"])
    basis = [
        row["turn"] for row in rows if row.get("answer", {}).get("signal") == "same"
    ]
    if not basis or any(
        row.get("answer", {}).get("signal") not in {None, "said", "same"}
        for row in rows
    ):
        return
    pending["prediction"] = {
        "expected": "same",
        "decision": item["decision"],
        "prior_turns": basis,
    }


def frame(state, data):
    fields(data, {"turn", "change"})
    pending = require_turn(state, data)
    check("question" not in pending, "本题已经确定。")
    if data.get("change", "") is None:
        state["history"].append({**pending, "unavailable": True})
        schedule(state)
        return
    change = text(data.get("change"), 140).rstrip("。.")
    check(
        normalized(change) and not re.search(r"[？?。！!\n]", change),
        "只填一项情境变化，不要写提问或选项。",
    )
    check(
        all(
            normalized(change) != normalized(r.get("change", ""))
            for r in state["history"]
        ),
        "该假设已经问过。",
    )
    item = state["topics"][pending["id"] - 1]
    check(
        all(
            normalized(change.removeprefix("假设"))
            != normalized(row["situation"].removeprefix("假设"))
            for row in item.get("web", {}).get("answers", [])
        ),
        "网页中已经讨论过这个假设。",
    )
    topic = item["topic"]
    record_prediction(state, item, pending)
    pending["change"] = change
    pending["question"] = MOVES[pending["move"]]["question"].format(
        topic=topic, change=change
    )


def respond(state, data):
    fields(data, {"turn", "answer", "items"})
    pending = require_turn(state, data)
    check("question" in pending, "请先补全当前情境。")
    if pending["move"] in INTRO:
        if "answer" in data:
            check(
                data["answer"] == {"signal": "skip"} and "items" not in data,
                "请使用 items 记录初答，或跳过。",
            )
            pending["answer"] = data["answer"]
        else:
            start = len(state["topics"])
            append_topics(state, data.get("items"))
            pending["added"] = list(range(start + 1, len(state["topics"]) + 1))
    else:
        pending["answer"] = evidence(data.get("answer"), False)
        if "items" in data:
            append_topics(state, data["items"])
    state["history"].append(pending)
    schedule(state)


def topic_index(state):
    return {
        "session": state["session"],
        "turn": state["serial"],
        "topics": [
            {"id": item["id"], "topic": item["topic"]} for item in state["topics"]
        ],
    }


def amend(state, data):
    fields(data, {"turn", "id", "answer"})
    verify_serial(state, data)
    number = data.get("id")
    check(
        type(number) is int and 1 <= number <= len(state["topics"]), "请核对议题编号。"
    )
    answer = evidence(data.get("answer"), False)
    check(answer["signal"] == "revise", "修订必须有当事人明确的新判断。")
    state["history"].append(
        {
            "turn": state["serial"],
            "move": "amend",
            "id": number,
            "answer": answer,
        }
    )
    pending = state["pending"]
    if pending and pending.get("id") == number:
        schedule(state)
        return
    state["serial"] += 1
    if pending:
        pending["turn"] = state["serial"]


def prediction_results(rows):
    return [
        {
            **row["prediction"],
            "turn": row["turn"],
            "question": row["question"],
            "actual": row["answer"]["signal"],
            "quote": row["answer"].get("quote"),
            "matched": {"same": True, "changed": False}.get(row["answer"]["signal"]),
        }
        for row in rows
        if "prediction" in row
    ]


def summary(state):
    results = []
    for item in state["topics"]:
        rows = [r for r in rows_for(state, item["id"]) if "answer" in r]
        corrected = [r for r in rows if r["answer"]["signal"] == "revise"]
        results.append(
            {
                "initial": item,
                "checks": prediction_results(rows),
                "original_now": corrected[-1]["answer"]["quote"]
                if corrected
                else item.get("web", {}).get("revision", item)["quote"],
                "dialogue": [
                    {
                        "move": r["move"],
                        "question": r.get("question"),
                        "answer": r["answer"],
                    }
                    for r in rows
                ],
            }
        )
    return {
        "session": state["session"],
        "status": state["status"],
        "topics": results,
        "progress": {
            "topics": len(results),
            "examined": sum(
                bool(item["initial"].get("web", {}).get("tested"))
                or any(
                    row["move"] != "amend" and row["answer"]["signal"] != "skip"
                    for row in item["dialogue"]
                )
                for item in results
            ),
            "compared": sum(
                check["matched"] is not None
                for item in results
                for check in item["checks"]
            ),
        },
    }
