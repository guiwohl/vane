"""Readings of the computer for Wavedeck: memory, processor, graphics card, programs and disks.

Standard library only; Windows through ctypes, Linux through /proc, macOS through vm_stat, sysctl and ps. The script runs every few
seconds, so nothing here starts a heavy tool. Each source may fail alone: its reading is then None or empty.
"""
import ctypes
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

WINDOWS = sys.platform == "win32"
MAC = sys.platform == "darwin"
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
PROGRAM_FOLDERS = ("~/.local/bin", "/opt/homebrew/bin", "/usr/local/bin")
INSTALLED_KEEP = 60

FRIENDLY = {"msedgewebview2": "WebView2", "code": "VS Code", "msmpeng": "Defender", "claude": "Claude"}
SYSTEM = {"msmpeng", "system", "svchost", "dwm", "explorer", "registry", "memory compression",
          "systemd", "xorg", "gnome-shell", "kwin_x11", "kwin_wayland", "windowserver", "kernel_task", "launchd"}


def friendly(name):
    return FRIENDLY.get(name.lower(), name)


def is_system(name):
    return name.lower() in SYSTEM


def attempt(func, *args):
    try:
        return func(*args)
    except Exception:
        return None


def _user():
    getuid = getattr(os, "getuid", None)
    if getuid:
        return str(getuid())
    try:
        import getpass
        return getpass.getuser()
    except Exception:
        return "user"


STATE_FILE = os.path.join(tempfile.gettempdir(), "wavedeck-" + re.sub(r"[^\w.-]", "_", _user()) + ".json")


def load_state():
    try:
        with open(STATE_FILE, encoding="utf-8") as f:
            state = json.load(f)
        return state if isinstance(state, dict) else {}
    except Exception:
        return {}


def save_state(state):
    try:
        temp = f"{STATE_FILE}.{os.getpid()}"
        # For this person's eyes only: it holds what the runs of Codex did, and the folder for temporary files may be shared.
        with open(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(state, f)
        os.replace(temp, STATE_FILE)
    except OSError:
        pass


def found(name):
    """Where a program is, None where it is not. One installed while the editor was open is in the person's PATH, but not yet in the
    editor's; an app that macOS or Linux started from its menu may have none of the person's folders in its own."""
    path = os.environ.get("PATH", "")
    if WINDOWS:
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
                path += os.pathsep + os.path.expandvars(winreg.QueryValueEx(key, "Path")[0])
        except OSError:
            pass
    else:
        path = os.pathsep.join([path, *(os.path.expanduser(folder) for folder in PROGRAM_FOLDERS)])
    return shutil.which(name, path=path)


def is_installed(state, name, keep=INSTALLED_KEEP):
    """Cached: a look through every folder of the PATH costs a few ms, and this runs every few seconds."""
    known = (state.get("installed") or {}).get(name)
    if known and 0 <= time.time() - known["at"] < keep:
        return known["is"]
    answer = found(name) is not None
    state["installed"] = {**(state.get("installed") or {}), name: {"at": time.time(), "is": answer}}
    return answer


def _run(*cmd):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=3, creationflags=NO_WINDOW, check=True).stdout


def parse_meminfo(text):
    """{'MemTotal': bytes, ...} from /proc/meminfo."""
    return {k: int(v) * 1024 for k, v in re.findall(r"^(\w+):\s+(\d+)\s*kB", text, re.M)}


def linux_memory(info, overcommit):
    """(ram, commit): ram as (used, total); commit as (committed, limit) only where the kernel enforces a limit (mode 2)."""
    total = info["MemTotal"]
    free = info.get("MemAvailable")
    if free is None:
        free = info.get("MemFree", 0) + info.get("Buffers", 0) + info.get("Cached", 0)
    has_limit = overcommit == 2 and "Committed_AS" in info and "CommitLimit" in info
    commit = (info["Committed_AS"], info["CommitLimit"]) if has_limit else None
    return (total - free, total), commit


def parse_proc_stat(text):
    """(idle, total) processor time from the first line of /proc/stat."""
    fields = [int(field) for field in text.splitlines()[0].split()[1:9]]
    return fields[3] + fields[4], sum(fields)


def parse_vm_stat(text, total):
    """(used, total) bytes from `vm_stat`; what is free, inactive or speculative counts as available."""
    size = int(re.search(r"page size of (\d+) bytes", text)[1])
    pages = {k: int(v) for k, v in re.findall(r"^Pages ([\w ]+?):\s+(\d+)\.", text, re.M)}
    available = sum(pages.get(k, 0) for k in ("free", "inactive", "speculative")) * size
    return max(0, total - available), total


def parse_ps_cpu(text, cores):
    """Share of all cores in use, 0..100, from the %cpu column of `ps -A`."""
    numbers = re.findall(r"^\s*(\d+(?:[.,]\d+)?)\s*$", text, re.M)  # the header line is not a number
    busy = sum(float(number.replace(",", ".")) for number in numbers)
    return min(100.0, busy / max(1, cores))


def parse_ps_programs(text):
    """[(name, count, bytes)] from `ps -A -o rss=,comm=` (rss in KiB, comm a path), biggest first."""
    pairs = []
    for line in text.splitlines():
        found = re.match(r"\s*(\d+)\s+(.+?)\s*$", line)
        if found:
            pairs.append((os.path.basename(found[2]) or found[2], int(found[1]) * 1024))
    return group(pairs)


def parse_statm(text, page):
    """Resident bytes from /proc/<pid>/statm."""
    return int(text.split()[1]) * page


def group(pairs):
    """[(name, bytes)] -> [(name, count, bytes)], biggest first."""
    total = {}
    for name, size in pairs:
        count, bytes_ = total.get(name, (0, 0))
        total[name] = (count + 1, bytes_ + size)
    grouped = ((name, count, bytes_) for name, (count, bytes_) in total.items())
    return sorted(grouped, key=lambda program: -program[2])


class _Performance(ctypes.Structure):
    _fields_ = [("cb", ctypes.c_uint32)] + [(name, ctypes.c_size_t) for name in (
        "CommitTotal", "CommitLimit", "CommitPeak", "PhysicalTotal", "PhysicalAvailable", "SystemCache",
        "KernelTotal", "KernelPaged", "KernelNonpaged", "PageSize")] + [
        (name, ctypes.c_uint32) for name in ("HandleCount", "ProcessCount", "ThreadCount")]


def _windows_memory():
    info = _Performance()
    info.cb = ctypes.sizeof(info)
    if not ctypes.windll.psapi.GetPerformanceInfo(ctypes.byref(info), info.cb):
        raise ctypes.WinError()
    page = info.PageSize
    ram = ((info.PhysicalTotal - info.PhysicalAvailable) * page, info.PhysicalTotal * page)
    return ram, (info.CommitTotal * page, info.CommitLimit * page)


def _windows_times():
    idle, kernel, user = (ctypes.c_ulonglong() for _ in range(3))
    if not ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user)):
        raise ctypes.WinError()
    return idle.value, kernel.value + user.value


def _windows_programs():
    query = ctypes.windll.ntdll.NtQuerySystemInformation
    size = ctypes.c_ulong(1 << 20)
    for _ in range(6):
        buf = ctypes.create_string_buffer(size.value)
        status = query(5, buf, size.value, ctypes.byref(size)) & 0xFFFFFFFF
        if status != 0xC0000004:
            break
        size.value += 1 << 18
    if status:
        raise OSError(hex(status))
    base, offset, pairs = ctypes.addressof(buf), 0, []
    while True:
        at = base + offset
        length = ctypes.c_ushort.from_address(at + 0x38).value
        address = ctypes.c_size_t.from_address(at + 0x40).value
        name = ctypes.wstring_at(address, length // 2) if address and length else "System"
        pairs.append((re.sub(r"\.exe$", "", name, flags=re.I), ctypes.c_size_t.from_address(at + 0xC8).value))
        step = ctypes.c_ulong.from_address(at).value
        if not step:
            break
        offset += step
    return group(pairs)


def _windows_disks():
    mask = ctypes.windll.kernel32.GetLogicalDrives()
    out = []
    for i in range(26):
        letter = chr(65 + i)
        if mask >> i & 1 and ctypes.windll.kernel32.GetDriveTypeW(f"{letter}:\\") == 3:
            try:
                usage = shutil.disk_usage(f"{letter}:\\")
                out.append((letter, usage.free, usage.total))
            except OSError:
                pass
    return out


def _read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def _mac_total():
    return int(_run("sysctl", "-n", "hw.memsize"))


def memory():
    """{'ram': (used, total), 'commit': (used, limit) or None}."""
    if WINDOWS:
        ram, commit = _windows_memory()
    elif MAC:
        ram, commit = parse_vm_stat(_run("vm_stat"), _mac_total()), None
    else:
        mode = attempt(lambda: int(_read("/proc/sys/vm/overcommit_memory")))
        ram, commit = linux_memory(parse_meminfo(_read("/proc/meminfo")), mode)
    return {"ram": ram, "commit": commit}


def _times():
    return _windows_times() if WINDOWS else parse_proc_stat(_read("/proc/stat"))


def cpu_percent(state):
    """Average since the previous run; the first run measures over a short pause. macOS has no counters: `ps` gives a snapshot."""
    if MAC:
        return parse_ps_cpu(_run("ps", "-A", "-o", "%cpu"), os.cpu_count() or 1)
    now = _times()
    was, when = state.get("cpu"), state.get("cpu_at", 0)
    age = time.time() - when
    if was and age < 0.7 and "cpu_pct" in state:
        return state["cpu_pct"]
    if not was or age > 60 or now[1] <= was[1]:
        was = now
        time.sleep(0.12)
        now = _times()
    total = now[1] - was[1]
    pct = 100 * (1 - (now[0] - was[0]) / total) if total else 0.0
    state.update(cpu=now, cpu_at=time.time(), cpu_pct=pct)
    return pct


class _Rates(ctypes.Structure):
    _fields_ = [("gpu", ctypes.c_uint), ("memory", ctypes.c_uint)]


class _Memory(ctypes.Structure):
    _fields_ = [("total", ctypes.c_ulonglong), ("free", ctypes.c_ulonglong), ("used", ctypes.c_ulonglong)]


def gpu():
    """{'pct', 'temp', 'watts', 'vram': (used, total)} of the first NVIDIA card, through NVML."""
    if MAC:
        return None
    nvml = ctypes.CDLL("nvml.dll" if WINDOWS else "libnvidia-ml.so.1")

    def call(name, *args):
        if getattr(nvml, name)(*args):
            raise OSError(name)

    call("nvmlInit_v2")
    try:
        handle, rates, mem = ctypes.c_void_p(), _Rates(), _Memory()
        temp, power = ctypes.c_uint(), ctypes.c_uint()
        call("nvmlDeviceGetHandleByIndex_v2", 0, ctypes.byref(handle))
        call("nvmlDeviceGetUtilizationRates", handle, ctypes.byref(rates))
        call("nvmlDeviceGetMemoryInfo", handle, ctypes.byref(mem))
        call("nvmlDeviceGetTemperature", handle, 0, ctypes.byref(temp))
        try:
            call("nvmlDeviceGetPowerUsage", handle, ctypes.byref(power))
        except OSError:
            pass
        return {"pct": rates.gpu, "temp": temp.value, "watts": power.value / 1000, "vram": (mem.used, mem.total)}
    finally:
        nvml.nvmlShutdown()


def _linux_programs():
    page, pairs = os.sysconf("SC_PAGE_SIZE"), []
    for pid in os.listdir("/proc"):
        if pid.isdigit():
            try:
                pairs.append((_read(f"/proc/{pid}/comm").strip(), parse_statm(_read(f"/proc/{pid}/statm"), page)))
            except (OSError, ValueError, IndexError):
                pass
    return group(pairs)


def programs():
    """[(name, count, bytes)] by memory, biggest first."""
    if WINDOWS:
        return _windows_programs()
    if MAC:
        return parse_ps_programs(_run("ps", "-A", "-o", "rss=,comm="))
    return _linux_programs()


def disks():
    """[(letter, free, total)]: the fixed drives on Windows; elsewhere the root `/`, and the home volume as `~` when it is another device."""
    if WINDOWS:
        return _windows_disks()
    root = shutil.disk_usage("/")
    out = [("/", root.free, root.total)]
    home = os.path.expanduser("~")
    if os.stat(home).st_dev != os.stat("/").st_dev:
        usage = shutil.disk_usage(home)
        if usage.total != root.total:  # macOS splits one disk into a system and a data volume
            out.append(("~", usage.free, usage.total))
    return out
