"""What the runs of another coding agent (Codex) have in common: which belong to this project, which still run, and how
what they did is said."""
import os
import re

KEEP_FINISHED = 3600
STALE_OPEN_SECONDS = 1800
TITLE_CHARS = 300
ANSWER_CHARS = 600
ACTION_CHARS = 160
ACTIONS_KEPT = 5
SHOWN = ("id", "parent", "title", "ctx", "window", "sent", "cached", "out", "model", "effort", "cwd", "tools", "answer")


LIMIT_KEEP_SECONDS = 7 * 86_400  # the longest window: an older reading says nothing


def recent(limits, now):
    return [limit for limit in limits if now - limit["at"] / 1000 < LIMIT_KEEP_SECONDS]


def one_line(text, most):
    line = " ".join(text.split())
    return line if len(line) <= most else line[:most - 1] + "…"


def answer_of(text):
    """The start of an answer as it reads: a link by its words, without the marks of bold and code."""
    return one_line(re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text).replace("**", "").replace("`", ""), ANSWER_CHARS)


def short_path(path):
    """The file and its folder."""
    return "/".join(path.replace("\\", "/").split("/")[-2:])


def action(tool, about, has_failed):
    return {"tool": tool, "text": one_line(f"{tool} → {about}" if about else tool, ACTION_CHARS), "isError": has_failed}


def is_inside(folder, root):
    here, there = (os.path.normcase(os.path.normpath(path)) + os.sep for path in (root, folder))
    return there.startswith(here)


def note_spent(spent, at, model, sent, cached, out):
    """Adds to the tokens of the turn that began `at`, those of each model apart."""
    if spent and spent[-1][:2] == [at, model]:
        sent, cached, out = (was + more for was, more in zip(spent.pop()[2:], (sent, cached, out)))
    spent.append([at, model, sent, cached, out])


def spent_since(spent, since):
    """The tokens of the turns that began since then, by model."""
    models = {}
    for at, model, *amounts in spent:
        if at >= since:
            models[model] = [was + more for was, more in zip(models.get(model, (0, 0, 0)), amounts)]
    return [{"model": model, "sent": sent, "cached": cached, "out": out} for model, (sent, cached, out) in models.items()]


def of_project(items, root, is_named=lambda item: False):
    """The items of this project; each has an id, a parent and a cwd. A child belongs where the run it came from does."""
    by_id = {item["id"]: item for item in items}

    def top(item):
        while item["parent"] in by_id:
            item = by_id[item["parent"]]
        return item

    return [item for item in items if is_named(top(item)) or is_inside(top(item)["cwd"], root)]


def rows_of(items, root, is_running, now, is_named=lambda item: False):
    """`items` have what is SHOWN, with start, end, isOpen, isCut, hasFailed and touched.
    `is_running`: whether any process of that agent is alive; without one an open turn was cut short."""
    rows = []
    for item in of_project(items, root, is_named):
        live = item["isOpen"] and is_running and now - item["touched"] < STALE_OPEN_SECONDS
        end = None if live else item["end"] or item["touched"]
        if end and now - end > KEEP_FINISHED:
            continue
        status = "running" if live else "failed" if item["hasFailed"] else "stopped" if item["isOpen"] or item["isCut"] else "done"
        rows.append({**{key: item[key] for key in SHOWN}, "status": status,
                     "startedAt": int(item["start"] * 1000), "endedAt": end and int(end * 1000)})
    return rows
