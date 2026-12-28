from itertools import pairwise
from re import fullmatch

from routing import check, fields, new_state, text

ANSWERS = {"kind", "topic", "situation", "question", "choice", "label", "note"}
DECISIONS = {
    "opening",
    "mirror",
    "cost",
    "stake",
    "fact",
    "conflict",
    "distribution",
    "alternative",
    "impartial",
    "evidence",
    "reconsider",
    "revisit",
}
OPTIONS = {
    "reason": {"outcome", "principle", "both", "neither"},
    "expression": {"facts", "test", "qualify", "explore", "open"},
    "allocation": {"practical", "principle", "exception", "neither"},
    "custom": {"outcome", "principle", "open"},
    "remaining": {"rule", "other", "neither", "open"},
    "difference": {"relevant", "exception", "explore", "revise", "open"},
    "unclear": {"facts", "explore", "plural", "incomparable", "open"},
    "shared": {"guides", "explains", "distinct", "decline", "open"},
    "scope": {"reasonA", "reasonB", "plural", "required", "personal"},
    "comparison": {"stronger", "equal", "incomparable", "open"},
    "detail": {"open"},
}
CLOSURES = {
    "skip": "decline",
    "open": "unresolved",
    "personal": "decline",
    "distinct": "independent",
    "explains": "unresolved",
    "exception": "exception",
    "incomparable": "incomparable",
    "equal": "equal",
}
TESTED = {
    "reason": "reason",
    "mirror": "role",
    "difference": "difference",
    "stake": "cost",
    "conflict": "tradeoff",
    "scope": "scope",
    "comparison": "comparison",
    "shared": "common",
    "remaining": "remaining",
    "alternative": "alternative",
    "evidence": "evidence",
    "fact": "evidence",
    "allocation": "reason",
    "unclear": "uncertainty",
}


PROBES = {"mandate", "minimum", "ownership", "custom", "defence", "resistance"}
SURVEY_DECISIONS = {"opening", "conflict", "swap", "effect", "role", "cost", "fact", "cooperation"} | PROBES
SURVEY_OPTIONS = {
    "reason": OPTIONS["reason"] | {"open", "alternative", "technical"},
    "missing": {"delay", "authentic", "defence", "shortage", "quota", "arrival", "different", "open"},
    "expression": {"qualify", "facts", "explore", "reject", "keep"},
    "difference": {
        "condition",
        "consent",
        "relevant",
        "revise",
        "explore",
        "exception",
        "incomparable",
        "reject",
        "open",
    },
    "unclear": {"facts", "plural", "reject", "open", "consent", "undecided"},
    "comparison": OPTIONS["comparison"] | {"explore", "decision", "policy"},
    "shared": {"guides", "explains", "independent", "reject", "open"},
    "authority": {"right", "outcome", "plural", "open"},
    "association": {"voluntary", "limited", "delegates", "specific", "open"},
    "production": {"commons", "private", "diverse", "reject", "open"},
    "motive": {"nonviolence", "risk", "personal", "neitherMotive", "open"},
    "remaining": {"rule", "other", "otherRule", "open"},
    "scope": {"personal", "permission", "required", "open"},
    "boundary": {"first", "second", "factor", "additional", "impact", "avoid", "different", "keep"},
    "critique": {"qualify", "concept", "inference", "different", "open"},
}
SURVEY_CLOSURES = {
    **CLOSURES,
    "keep": "decline",
    "independent": "independent",
    "specific": "decline",
    "undecided": "unresolved",
}
SURVEY_TESTED = {
    **TESTED,
    "role": "role",
    "swap": "role",
    "effect": "effect",
    "cost": "cost",
    "authority": "scope",
    "missing": "boundary",
    "boundary": "boundary",
    "critique": "critique",
    "mandate": "cost",
    "minimum": "tradeoff",
    "ownership": "tradeoff",
    "custom": "alternative",
    "defence": "tradeoff",
    "association": "scope",
    "cooperation": "cost",
    "production": "alternative",
    "resistance": "tradeoff",
    "motive": "reason",
}
SURVEY_FOLLOW = {
    "explore": {"shared"},
    "facts": {"fact", "boundary", "missing"},
    "alternative": {"effect"},
    "technical": {"effect"},
    "plural": {"comparison"},
    "relevant": {"boundary"},
    "qualify": {"boundary"},
    "neither": {"boundary"},
    "guides": {"role"},
    "first": {"role"},
    "second": {"cost"},
    "unsure": {"unclear"},
    "both": {"cost"},
    "principle": {"cost"},
    "outcome": {"effect"},
}


def validate_answer(row, survey=False):
    fields(row, ANSWERS)
    check(row.keys() == ANSWERS, "本题的回答字段不完整。")
    for key, limit in (
        ("topic", 48),
        ("kind", 20),
        ("choice", 20),
        ("question", 300),
        ("label", 280),
    ):
        text(row[key], limit)
    for key, limit in (("situation", 600), ("note", 1000)):
        check(
            isinstance(row[key], str) and len(row[key]) <= limit, "题设或补充文字无效。"
        )
    kind, choice = row["kind"], row["choice"]
    decisions = SURVEY_DECISIONS if survey else DECISIONS
    options = SURVEY_OPTIONS if survey else OPTIONS
    check(kind in decisions or kind in options, "无法识别网页中的题目。")
    allowed = {"yes", "no", "unsure"}
    if survey:
        if kind == "opening":
            check(
                choice in allowed and not row["note"],
                "初答只能选择支持、不支持或我拿不准。",
            )
            labels = {"yes": "支持", "no": "不支持", "unsure": "我拿不准"}
            check(row["label"] == labels[choice], "初答选择与文字不符。")
        elif kind == "fact":
            allowed = allowed | {"reject", "different"}
        elif kind == "conflict":
            allowed = {"a", "b", "unsure", "reject", "consent"}
        elif kind == "swap":
            allowed = {"a", "b", "unsure", "reject"}
        else:
            allowed = allowed | {"reject"}
    if kind not in decisions:
        allowed = options[kind]
        if survey and kind == "missing" and fullmatch(r"fact[1-9][0-9]*", choice):
            allowed = allowed | {choice}
    check(choice in allowed | {"skip", "own"}, "回答与题目不符。")
    if choice == "own":
        text(row["note"], 1000)
    if choice == "skip":
        check(kind != "opening" and not row["note"], "跳过的初答不能作为访谈议题。")


def selected(row):
    if row["choice"] == "own":
        return row["note"]
    return "\n".join(filter(None, (row["label"], row["note"])))


def tested_moves(trail):
    tested = {TESTED[row["kind"]] for row in trail if row["kind"] in TESTED}
    for index, row in enumerate(trail):
        if row["kind"] in {"distribution", "cost"}:
            reason = trail[index - 1]["choice"]
            if reason in {"practical", "outcome", "both"}:
                tested.update({"effect", "relief"})
            else:
                tested.add("cost")
    return sorted(tested)


def continue_with(trail, original):
    last = trail[-1]
    kind, choice = last["kind"], last["choice"]
    if choice in CLOSURES:
        return None
    if choice == "decline":
        return "clarify"
    if choice == "unsure" and kind == "evidence":
        return "after_evidence"
    if choice == "unsure" and kind == "reconsider":
        return "after_common"
    if choice == "unsure":
        return "uncertainty"
    if choice == "qualify" and not last["note"]:
        return "boundary"
    if choice == "neither" and not last["note"]:
        return "own_reason"
    if choice == "own" or last["note"]:
        return "example"
    if choice == "explore":
        return "common"
    if choice == "plural":
        return "comparison"
    if choice == "facts":
        return "evidence"
    if kind == "remaining":
        return "alternative"
    if kind in {"cost", "distribution"} and trail[0]["choice"] in {
        "outcome",
        "practical",
    }:
        return "remaining" if choice == original["choice"] else "difference"
    if kind in {"mirror", "cost", "distribution", "stake", "alternative"}:
        return "difference" if choice != original["choice"] else "limit"
    if kind in {"fact", "impartial", "reconsider", "revisit", "evidence", "conflict"}:
        return "conditional"
    if kind == "allocation" and choice == "practical":
        return "relief"
    if choice == "outcome":
        return "effect"
    if choice in {"principle", "test"}:
        return "cost"
    return "limit"


def survey_follow(row):
    kind, choice = row["kind"], row["choice"]
    if kind in {"conflict", "difference", "unclear"} and choice == "consent":
        return {"association"}
    if kind == "association" and choice == "voluntary":
        return {"cooperation"}
    if kind == "cooperation" and choice == "yes":
        return {"production"}
    if kind == "resistance" and choice == "yes":
        return {"motive"}
    if kind == "missing":
        return set() if choice in {"different", "open", "skip", "own"} else {"fact"}
    if kind in PROBES and choice in {"yes", "no"}:
        return {"scope", "difference"}
    if kind == "conflict" and choice in {"a", "b"}:
        return {"authority", "comparison", "swap"}
    if kind == "swap" and choice in {"a", "b"}:
        return {"comparison", "difference"}
    if kind in {"role", "cost", "effect", "fact"} and choice in {"yes", "no"}:
        return {"scope", "difference", "remaining"}
    if kind == "authority" and choice == "outcome":
        return set()
    return SURVEY_FOLLOW.get(choice, set())


def survey_move(openings, trail):
    original = openings[0]
    if not trail:
        if len(openings) > 1:
            return "contrast"
        if original["note"]:
            return "example"
        return "uncertainty" if original["choice"] == "unsure" else "reason"
    row = trail[-1]
    kind, choice = row["kind"], row["choice"]
    if choice in SURVEY_CLOSURES:
        return None
    if choice == "reject":
        return "clarify"
    if choice == "consent":
        return "scope"
    if kind == "association" and choice == "voluntary":
        return "cost"
    if kind == "cooperation" and choice == "no":
        return "difference"
    if kind == "resistance" and choice == "yes":
        return "reason"
    if choice == "own" or row["note"]:
        return "example"
    if kind == "critique" or choice == "revise":
        return "interpretation"
    if choice == "unsure":
        return "after_evidence" if kind == "fact" else "uncertainty"
    if choice == "plural":
        return "comparison"
    if choice == "explore":
        return "common"
    if kind == "missing" and choice != "different":
        return "evidence"
    if choice == "facts" or (kind in {"fact", "missing"} and choice == "different"):
        return "missing_fact"
    if choice in {"relevant", "qualify", "different"}:
        return "boundary"
    if choice in {"neither", "otherRule"}:
        return "own_reason"
    if choice == "condition":
        return "scope"
    if kind == "reason":
        return "effect" if choice in {"outcome", "alternative", "technical"} else "cost"
    if kind == "swap" and choice != trail[0]["choice"]:
        return "difference"
    if kind in {"mandate", "minimum"} and choice != original["choice"]:
        return "difference"
    if kind == "defence" and choice != openings[1]["choice"]:
        return "difference"
    if kind in PROBES or kind in {"conflict", "swap"}:
        return "conditional"
    if kind in {"role", "effect", "cost", "fact"}:
        if original["choice"] not in {"yes", "no"}:
            return "conditional"
        if choice != original["choice"]:
            return "difference"
        return "remaining" if kind == "effect" else "limit"
    if kind == "shared" and choice == "guides":
        return "example"
    if kind == "scope":
        return "justification"
    return "limit"


def from_survey(session, data):
    fields(data, {"schema", "version", "topic", "answers", "subject"})
    topic = text(data.get("topic"), 48)
    rows = data.get("answers")
    check(isinstance(rows, list) and rows, "请只导入一个主题。")
    for row in rows:
        validate_answer(row, True)
    count = next(
        (i for i, row in enumerate(rows) if row["kind"] != "opening"), len(rows)
    )
    openings, trail = rows[:count], rows[count:]
    check(count >= 1 and len(trail) <= 6, "初答或追问数量不符。")
    check(len({r["situation"] for r in openings}) == count, "初答情境重复。")
    joint = trail and trail[0]["kind"] == "conflict"
    association = next((row for row in trail if row["kind"] == "association"), None)
    if "subject" in data:
        check(joint or association, "只有共同情境或另行讨论的决定权可以单列议题。")
        text(data["subject"], 48)
    if joint:
        check(
            count == 2
            and openings[1]["topic"] != topic
            and all(row["choice"] == "yes" for row in openings),
            "共同情境需要两个议题的明确选择。",
        )
    else:
        check(all(r["topic"] == topic for r in openings), "不能混合不同主题。")
    check(
        openings[0]["topic"] == topic
        and all(r["topic"] == topic and r["kind"] != "opening" for r in trail),
        "请一次只接续一组追问。",
    )
    if trail:
        first = trail[0]["kind"]
        check(
            first in PROBES
            or first
            in {
                "critique",
                "conflict",
                "expression",
                "difference",
                "reason",
                "role",
                "unclear",
                "scope",
            },
            "缺少起始追问。",
        )
        if first != "critique":
            check(
                count == (2 if first in {"conflict", "difference"} | PROBES else 1),
                "原答数量不符。",
            )
        for prior, current in pairwise(trail):
            check(current["kind"] in survey_follow(prior), "追问顺序无效或议题已结束。")
    subjects = {"conflict", "association", "cooperation", "production", "resistance"}
    original = next(
        (row for row in reversed(trail) if row["kind"] in subjects and row["choice"] != "skip"),
        openings[0],
    )
    item = {
        "topic": topic if original is openings[0] else data.get("subject", topic),
        "quote": selected(original),
        "scene": original["situation"] + original["question"],
        "signal": "unsure" if original["choice"] == "unsure" else "said",
    }
    if original["choice"] in {"yes", "no", "a", "b"}:
        item["decision"] = original["label"]
    web = {
        "version": 2,
        "answers": rows,
        "tested": sorted(
            {
                SURVEY_TESTED[row["kind"]]
                for row in trail
                if row["kind"] in SURVEY_TESTED
            }
        ),
        "next": survey_move(openings, trail),
    }
    if trail and trail[-1]["choice"] == "revise":
        web["revision"] = {"quote": selected(trail[-1]), "signal": "revise"}
    if trail and trail[-1]["choice"] in SURVEY_CLOSURES:
        web["closure"] = SURVEY_CLOSURES[trail[-1]["choice"]]
    return new_state(session, True, [item], web)


def from_web(session, data):
    fields(data, {"schema", "version", "topic", "answers", "focus", "subject"})
    if (
        data.get("schema") == "stance-interview-topic"
        and type(data.get("version")) is int
        and data["version"] == 2
    ):
        return from_survey(session, data)
    check(
        data.get("schema") == "stance-interview-topic"
        and "subject" not in data
        and type(data.get("version")) is int
        and data["version"] == 1,
        "请使用网页中单独导出的本题记录。",
    )
    topic = text(data.get("topic"), 48)
    rows = data.get("answers")
    check(isinstance(rows, list) and 2 <= len(rows) <= 8, "需要一组初答和追问。")
    for row in rows:
        validate_answer(row)
    count = 2 if rows[1]["kind"] == "opening" else 1
    openings, trail = rows[:count], rows[count:]
    check(openings[0]["kind"] == "opening" and trail, "缺少初答或追问。")
    kinds = [row["kind"] for row in trail]
    check(
        "opening" not in kinds
        and len(set(kinds)) == len(kinds)
        and all(row["topic"] == topic for row in trail),
        "请一次只接续一组追问。",
    )
    check(
        all(row["choice"] not in CLOSURES for row in trail[:-1]),
        "停止后的内容不能作为同组回答。",
    )
    check((count == 2) == (kinds[0] in {"allocation", "conflict"}), "初答数量不符。")
    check((kinds[0] == "allocation") == ("focus" in data), "无法确定要讨论的题目。")
    focus = data.get("focus", 0)
    check(type(focus) is int and 0 <= focus < count, "题目索引无效。")
    original = openings[focus]
    joint = kinds[0] == "conflict"
    initial = openings if joint else [original]
    item = {
        "topic": topic,
        "quote": "\n".join(selected(row) for row in initial),
        "scene": "\n".join(row["situation"] + row["question"] for row in initial),
        "signal": "unsure" if not joint and original["choice"] == "unsure" else "said",
    }
    if not joint and original["choice"] in {"yes", "no"}:
        item["decision"] = original["label"]
    web = {
        "answers": rows,
        "tested": tested_moves(trail),
        "next": continue_with(trail, original),
    }
    if trail[-1]["choice"] in CLOSURES:
        web["closure"] = CLOSURES[trail[-1]["choice"]]
    if "focus" in data:
        web["focus"] = focus
    if trail[-1]["kind"] == "revisit" and trail[-1]["choice"] != "skip":
        revised = trail[-1]
        web["revision"] = {"quote": selected(revised), "signal": "revise"}
        if revised["choice"] in {"yes", "no"}:
            web["revision"]["decision"] = revised["label"]
    return new_state(session, True, [item], web)
