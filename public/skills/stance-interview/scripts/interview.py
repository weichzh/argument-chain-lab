import argparse
import json
import os
import re
import secrets
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

sys.dont_write_bytecode = True

from routing import (
    PROTOCOL,
    amend,
    check,
    current,
    fields,
    frame,
    new_state,
    respond,
    summary,
    topic_index,
)
from web_record import from_web


def directory():
    base = (
        os.environ.get("XDG_STATE_HOME")
        or os.environ.get("LOCALAPPDATA")
        or Path.home() / ".local" / "state"
    )
    return (
        Path(os.environ.get("STANCE_INTERVIEW_HOME") or Path(base) / "stance-interview")
        .expanduser()
        .resolve()
    )


def read_input():
    raw = sys.stdin.buffer.read(65537)
    check(len(raw) <= 65536, "输入超过 64 KiB，请只摘取相关原话。")
    data = json.loads(raw.decode("utf-8-sig"))
    check(isinstance(data, dict), "输入必须是 JSON 对象。")
    return data


@contextmanager
def exclusive(path):
    with os.fdopen(os.open(path, os.O_RDWR | os.O_CREAT, 0o600), "r+b") as lock:
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def save(path, state):
    fd, temp = tempfile.mkstemp(dir=path.parent, prefix=".interview-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(state, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    finally:
        Path(temp).unlink(missing_ok=True)


def load(path):
    check(
        path.is_file() and not path.is_symlink(), "找不到该访谈。请用 list 核对编号。"
    )
    state = json.loads(path.read_text(encoding="utf-8"))
    check(
        isinstance(state, dict) and state.get("version") == PROTOCOL["version"],
        "无法识别记录版本。",
    )
    check(state.get("session") == path.stem, "访谈编号与文件不符。")
    check(
        state.get("status") in {"active", "paused", "complete", "ended"},
        "访谈状态无效。",
    )
    check(
        isinstance(state.get("topics"), list)
        and isinstance(state.get("history"), list),
        "访谈记录不完整。",
    )
    check(state["serial"] == len(state["history"]) + 1, "记录顺序不完整。")
    if state["status"] in {"active", "paused"}:
        check(state["pending"]["turn"] == state["serial"], "待答问题与记录不符。")
    return state


def transition(state, command, data):
    if command == "frame":
        frame(state, data)
    elif command == "reply":
        respond(state, data)
    elif command == "amend":
        amend(state, data)
    elif command == "pause":
        check(state["status"] == "active", "当前没有正在进行的访谈。")
        state["status"] = "paused"
    elif command == "resume":
        check(state["status"] == "paused", "只有暂停的访谈可以继续。")
        state["status"] = "active"
    elif command == "end":
        state["status"] = "ended"
        state["pending"] = None


def run():
    parser = argparse.ArgumentParser(description="在本地记录并安排一次立场访谈。")
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("new")
    source = create.add_mutually_exclusive_group()
    source.add_argument("--seed", action="store_true", help="从标准输入读取初答")
    source.add_argument("--web", action="store_true", help="从标准输入读取网页单题记录")
    create.add_argument("--single", action="store_true", help="只讨论用户已提出的问题")
    commands.add_parser("list")
    for name in (
        "next",
        "frame",
        "reply",
        "topics",
        "amend",
        "pause",
        "resume",
        "end",
        "summary",
    ):
        commands.add_parser(name).add_argument("session")
    args = parser.parse_args()
    root = directory()
    command = args.command
    if command == "list":
        return {
            "sessions": [
                {"session": path.stem, "status": load(path)["status"]}
                for path in sorted(
                    root.glob("*.json"),
                    key=lambda file: file.stat().st_mtime,
                    reverse=True,
                )
                if re.fullmatch("[0-9a-f]{12}", path.stem) and not path.is_symlink()
            ]
        }
    if command == "new":
        root.mkdir(parents=True, exist_ok=True, mode=0o700)
        session = secrets.token_hex(6)
        if args.web:
            state = from_web(session, read_input())
        else:
            data = read_input() if args.seed else {}
            fields(data, {"items"})
            check(not args.seed or "items" in data, "请在 items 中提供初答。")
            state = new_state(session, args.single, data.get("items"))
        path = root / f"{session}.json"
        with exclusive(root / ".lock"):
            check(not path.exists(), "编号已存在，请重试。")
            save(path, state)
        return current(state)
    check(
        re.fullmatch("[0-9a-f]{12}", args.session) and root.is_dir(), "请核对访谈编号。"
    )
    path = root / f"{args.session}.json"
    views = {"next": current, "summary": summary, "topics": topic_index}
    if command in views:
        return views[command](load(path))
    data = read_input() if command in {"reply", "frame", "amend"} else None
    with exclusive(root / ".lock"):
        state = load(path)
        transition(state, command, data)
        result = current(state)
        save(path, state)
    return result


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        print(json.dumps(run(), ensure_ascii=False))
    except (ValueError, OSError, KeyError, IndexError, TypeError) as error:
        message = (
            str(error)
            if isinstance(error, ValueError)
            else "无法读写本地访谈，请检查文件和目录。"
        )
        print(json.dumps({"error": message}, ensure_ascii=False))
        sys.exit(1)
