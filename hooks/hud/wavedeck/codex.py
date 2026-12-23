"""Codex CLI's limits, runs and agents, read from the records it keeps of its sessions."""
import glob
import json
import os
import time
from datetime import datetime

from runs import ACTIONS_KEPT, TITLE_CHARS, action, answer_of, note_spent, of_project, one_line, recent, rows_of, short_path, spent_since

# A turn's record is often longer than 2 MB, as it holds the pictures and outputs of the turn: this much of one is read the
# first time, then only what was added since.
FIRST_BYTES = 16 << 20
HEAD_CHARS = 400
RECORD_MARKERS = (b'"token_count"', b'"task_started"', b'"task_complete"', b'"turn_aborted"', b'"turn_context"')
ITEM_MARKERS = (b'"UserMessage"', b'"CommandExecution"', b'"FileChange"', b'"Extension"', b'"McpToolCall"', b'"ImageView"')
TOKEN_KEYS = ("input_tokens", "cached_input_tokens", "output_tokens")
LIMIT_KEYS = ("used_percent", "resets_at", "window_minutes")
HOME = os.environ.get("CODEX_HOME") or os.path.join(os.path.expanduser("~"), ".codex")


def moment(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()


def spawn_of(meta):
    source = meta.get("source")
    subagent = (source if isinstance(source, dict) else {}).get("subagent") or {}
    return (subagent.get("thread_spawn") or {}) if isinstance(subagent, dict) else {}


def action_of(item):
    """One thing a run did, as the log names those of Claude: its tool, then what it was about."""
    kind, has_failed = item["type"], item.get("status") == "failed"
    if kind == "CommandExecution":
        command = next((part.get("cmd") for part in item.get("parsed_cmd") or []), None) or (item.get("command") or [""])[-1]
        return action("Shell", command, has_failed)
    if kind == "FileChange":
        return action("Edit", ", ".join(short_path(path) for path in item.get("changes") or {}), has_failed)
    if kind == "McpToolCall":
        return action(item.get("tool") or "MCP", "", has_failed)
    if kind == "ImageView":
        return action("View", short_path(item.get("path") or ""), has_failed)
    return action(item.get("kind") or "Tool", item.get("query") or "", has_failed)


def apply_item(out, item):
    if item["type"] != "UserMessage":
        out["tools"] = [*out["tools"], action_of(item)][-ACTIONS_KEPT:]
    elif not out["asked"]:
        out["asked"] = one_line(" ".join(part.get("text") or "" for part in item["content"]), TITLE_CHARS)


def apply_count(out, body, at):
    info = body.get("info") or {}
    total = info.get("total_token_usage") or {}
    out["ctx"] = (info.get("last_token_usage") or {}).get("total_tokens") or out["ctx"]
    out["window"] = info.get("model_context_window") or out["window"]
    if total:
        # The first count of a record may hold what was spent before it began: only its last request is of this one.
        before = [out["sent"], out["cached"], out["out"]] if out["spent"] else [
            (total.get(key) or 0) - ((info.get("last_token_usage") or {}).get(key) or 0) for key in TOKEN_KEYS]
        out["sent"], out["cached"], out["out"] = after = [total.get(key) or 0 for key in TOKEN_KEYS]
        note_spent(out["spent"], out["start"], out["model"], *(max(0, now - was) for now, was in zip(after, before)))
    limits = body.get("rate_limits") or {}
    # Codex may report a limit of another kind, under another name; a report without one is from before they had names.
    if limits.get("primary") and limits.get("limit_id") in (None, "codex"):
        out["limits"], out["seen"], out["plan"] = [limits.get("primary"), limits.get("secondary")], at, limits.get("plan_type") or ""


def apply_record(out, row):
    body, kind = row["payload"], row["payload"].get("type")
    if row["type"] == "turn_context":
        out["model"], out["effort"] = body.get("model") or "", body.get("effort") or ""
    elif kind == "item_completed":
        apply_item(out, body["item"])
    elif kind == "task_started":
        out["isOpen"], out["isCut"], out["hasFailed"] = True, False, False
        out["start"], out["end"] = body.get("started_at") or moment(row["timestamp"]), None
    elif kind in ("task_complete", "turn_aborted"):
        out["isOpen"], out["isCut"] = False, kind == "turn_aborted"
        out["end"] = body.get("completed_at") or moment(row["timestamp"])
        error = body.get("error") or {}
        out["hasFailed"] = bool(error)
        out["answer"] = answer_of(error.get("message") or body.get("last_agent_message") or "")
    elif kind == "token_count":
        # Counts come only within a turn: one whose start is further back than what was read is open all the same.
        out["isOpen"], out["end"] = True, None
        apply_count(out, body, moment(row["timestamp"]))


def is_told(line):
    head = line[:HEAD_CHARS]
    return any(marker in head for marker in (ITEM_MARKERS if b'"item_completed"' in head else RECORD_MARKERS))


def fresh_session(file):
    meta = json.loads(file.readline())["payload"]
    spawn = spawn_of(meta)
    return {
        "id": meta["id"],
        "parent": spawn.get("parent_thread_id"),
        "nick": spawn.get("agent_nickname") or "",
        "task": (spawn.get("agent_path") or "").rsplit("/", 1)[-1].replace("_", " "),
        "asked": "",
        "cwd": meta.get("cwd", ""),
        "start": moment(meta["timestamp"]),
        "end": None,
        "isOpen": False,
        "isCut": False,
        "hasFailed": False,
        "ctx": 0,
        "window": 0,
        "sent": 0,
        "cached": 0,
        "out": 0,
        "spent": [],
        "model": "",
        "effort": "",
        "tools": [],
        "answer": "",
        "limits": None,
        "plan": "",
        "seen": 0,
    }


def session(path, known=None):
    """One record file: who it is, whether its last turn has ended, and its last token count. `known` is what an earlier reading
    made of its first `offset` bytes; the rest is read on top of it."""
    with open(path, "rb") as file:
        size = file.seek(0, os.SEEK_END)
        file.seek(0)
        if known and known["offset"] <= size:
            out = {**known["value"], "spent": list(known["value"]["spent"])}
            file.seek(known["offset"])
        else:
            out = fresh_session(file)
            if size - file.tell() > FIRST_BYTES:
                file.seek(size - FIRST_BYTES)
                file.readline()  # the end of a record cut in two
        offset = file.tell()
        for line in file:
            if not line.endswith(b"\n"):  # still being written
                break
            offset += len(line)
            if not is_told(line):
                continue
            try:
                apply_record(out, json.loads(line))
            except (ValueError, KeyError, TypeError):
                continue
    return {"offset": offset, "value": out}


def load_sessions(state):
    """The recent record files, read on only where a file has changed."""
    folders = sorted(glob.glob(os.path.join(HOME, "sessions", "*", "*", "*")))[-10:]
    files = [file for folder in folders for file in glob.glob(os.path.join(glob.escape(folder), "*.jsonl"))]
    known, fresh, sessions = state.get("codex") or {}, {}, []
    for path in sorted(files, key=os.path.getmtime)[-40:]:
        stat = os.stat(path)
        stamp = [stat.st_mtime, stat.st_size]
        entry = known.get(path)
        if not entry or "spent" not in entry.get("value", {}):  # kept by an older version
            entry = None
        if not entry or entry["stamp"] != stamp:
            try:
                entry = {"stamp": stamp, **session(path, entry)}
            except Exception:
                continue
        fresh[path] = entry
        sessions.append({**entry["value"], "touched": stat.st_mtime})
    state["codex"] = fresh
    return sessions


def limits_of(sessions):
    """The limits as Codex last reported them, with the time of that report: whether a window has ended since is for the reader to say."""
    limited = max((item for item in sessions if item["limits"]), key=lambda item: item["seen"], default=None)
    windows = limited["limits"] if limited else []
    return [
        {"pct": window["used_percent"], "resetsAt": window["resets_at"] * 1000, "minutes": window["window_minutes"],
         "at": int(limited["seen"] * 1000)}
        for window in windows
        if isinstance(window, dict) and all(isinstance(window.get(key), (int, float)) for key in LIMIT_KEYS)
    ]


def reading(root, state, is_running, now=None, is_installed=False):
    """None where Codex is not installed and has left nothing that still says something."""
    now = now or time.time()
    sessions = load_sessions(state)

    def title_of(item):
        if item["parent"]:
            return f"{item['nick']}: {item['task']}"
        return item["asked"]

    titled = [{**item, "title": title_of(item)} for item in sessions]
    rows = rows_of(titled, root, is_running, now)
    limits = limits_of(sessions)
    if not is_installed and not rows and not recent(limits, now):
        return None
    newest = max(sessions, key=lambda item: item["touched"], default={"model": "", "effort": ""})
    plan = max(sessions, key=lambda item: item["seen"], default={"plan": ""})["plan"]
    return {"model": newest["model"], "effort": newest["effort"], "plan": plan,
            "limits": limits, "runs": rows}


def spent(root, state, since):
    """The tokens of this project's turns since then, by model, of the records the last reading found."""
    sessions = [entry["value"] for entry in (state.get("codex") or {}).values()]
    return spent_since([turn for item in of_project(sessions, root) for turn in item["spent"]], since)
