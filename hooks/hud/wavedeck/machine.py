"""Prints one reading of the computer and the project as JSON."""
import json
import os
import subprocess
import sys
import time
from types import SimpleNamespace

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import codex  # noqa: E402
import computer as pc  # noqa: E402
import terminal  # noqa: E402

TOP_PROGRAMS = 6
# NVML loads the driver on every reading (~22 MB and ~30 ms on Windows), so the card is read once in this many seconds
# and the reading is held in between: every third reading at one each 3 s, at least one in each 12 s cell of the chart.
GPU_KEEP = 8


def git(*args):
    """Takes no lock, so it never gets in the way of a commit made at the same moment. Missing or too slow: a failed run."""
    try:
        return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", timeout=4,
                              env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}, creationflags=pc.NO_WINDOW)
    except (OSError, subprocess.SubprocessError):
        return subprocess.CompletedProcess(args, 127, "", "")


def no_work():
    return {"changed": None, "new": 0, "files": [], "ahead": None, "behind": 0, "upstream": "", "toPush": []}


def work(limit=5):
    """What is not committed and not pushed. `changed` is None where git did not answer in time; `ahead` where nothing can be pushed."""
    found = no_work()
    status = git("status", "--porcelain=v2", "--branch", "-z")
    if status.returncode != 0:
        return found
    changed, new = [], []
    entries = iter(status.stdout.split("\0"))
    for entry in entries:
        if entry.startswith("# branch.upstream "):
            found["upstream"] = entry.split(" ", 2)[2]
        elif entry.startswith("# branch.ab "):
            ahead, behind = entry.split()[2:4]
            found["ahead"], found["behind"] = int(ahead), -int(behind)
        elif entry.startswith("1 "):
            changed.append(entry.split(" ", 8)[8])
        elif entry.startswith("2 "):
            changed.append(entry.split(" ", 9)[9])
            next(entries, None)  # the name before the rename
        elif entry.startswith("u "):
            changed.append(entry.split(" ", 10)[10])
        elif entry.startswith("? "):
            new.append(entry[2:])
    found.update(changed=len(changed), new=len(new), files=(changed + new)[:limit])
    unpushed = ["HEAD", "--not", "--remotes"] if found["ahead"] is None else ["@{upstream}..HEAD"]
    if found["ahead"] is None and git("remote").stdout.strip():  # a branch that was never pushed
        counted = git("rev-list", "--count", *unpushed)
        found["ahead"] = int(counted.stdout) if counted.returncode == 0 else None
    if found["ahead"]:
        found["toPush"] = git("log", f"-{limit}", "--format=%s", *unpushed).stdout.splitlines()
    return found


def place(state, keep=15):
    """Cached: the status of a large repository is slow and this runs every few seconds."""
    cwd = os.getcwd()
    known = state.get("place") or {}
    if known.get("cwd") == cwd and "ahead" in known["place"] and time.time() - known["at"] < keep:
        return known["place"]
    found = {"root": cwd, "folder": os.path.basename(cwd) or cwd, "branch": "", "lastCommit": "", **no_work()}
    top = git("rev-parse", "--show-toplevel")
    if top.returncode == 0:
        root = os.path.normpath(top.stdout.strip())
        branch = git("symbolic-ref", "--short", "-q", "HEAD").stdout.strip() or git("rev-parse", "--short", "HEAD").stdout.strip()
        last_commit = git("log", "-1", "--format=%s").stdout.strip()
        found = {"root": root, "folder": os.path.basename(root), "branch": branch, "lastCommit": last_commit}
        found.update(work())
    state["place"] = {"cwd": cwd, "at": time.time(), "place": found}
    return found


def gpu(state, keep=GPU_KEEP):
    """The card's last reading while it is fresh; none (no NVIDIA card) is held as well, so NVML is not tried every time."""
    known = state.get("gpu")
    if isinstance(known, dict) and 0 <= time.time() - known.get("at", 0) < keep:
        return known.get("gpu")
    found = pc.attempt(pc.gpu)
    state["gpu"] = {"at": time.time(), "gpu": found}
    return found


def collect(options):
    state = pc.load_state()
    memory = pc.attempt(pc.memory) or {}
    cpu = pc.attempt(pc.cpu_percent, state)
    card = gpu(state)
    where = pc.attempt(place, state)
    programs = pc.attempt(pc.programs) or []

    def runs(name):
        return any(program[0].lower().startswith(name) for program in programs)

    of_codex = where and pc.attempt(codex.reading, where["root"], state, runs("codex"), None,
                                   pc.attempt(pc.is_installed, state, "codex"))
    spent = {"codex": pc.attempt(codex.spent, where["root"], state, options.since) or []} if where and options.since else None
    pc.save_state(state)
    ram, commit = memory.get("ram"), memory.get("commit")
    tight = bool(commit) and commit[0] / commit[1] >= 0.85
    top = [program for program in programs if not tight or not pc.is_system(program[0])]
    return {
        "ram": ram,
        "commit": commit,
        "cpu": cpu,
        "threads": os.cpu_count(),
        "gpu": card,
        "disks": [{"letter": letter, "free": free, "total": total} for letter, free, total in pc.attempt(pc.disks) or []],
        "top": [{"name": pc.friendly(name), "count": count, "bytes": size} for name, count, size in top[:TOP_PROGRAMS]],
        "place": where,
        "codex": of_codex,
        "spent": spent,
        "hasIcons": pc.attempt(terminal.has_icons),
        "error": None,
    }


def options_of(arguments):
    """`--since MS`, from when on tokens are counted. By hand, as argparse alone costs ~8 ms of a reading every 3 s."""
    options = SimpleNamespace(since=0)
    items = iter(arguments)
    for item in items:
        if item == "--since":
            options.since = int(next(items, "0")) // 1000
    return options


def main():
    options = options_of(sys.argv[1:])
    try:
        out = collect(options)
    except Exception as error:
        out = {"ram": None, "commit": None, "cpu": None, "threads": os.cpu_count() or 0, "gpu": None, "disks": [], "top": [],
               "place": None, "codex": None, "spent": None, "hasIcons": None, "error": f"{type(error).__name__}: {error}"}
    print(json.dumps(out))


if __name__ == "__main__":
    main()
