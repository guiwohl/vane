"""Whether the font of Windows Terminal has the Nerd Font icons.

No program can ask a terminal for its font, but Windows Terminal writes it into its settings and tells each shell its profile.
"""
import glob
import json
import os
import re

SETTINGS = ("Packages/Microsoft.WindowsTerminal*/LocalState/settings.json", "Microsoft/Windows Terminal/settings.json")
DEFAULT_FACE = "Cascadia Mono"
#: The fonts of Windows itself. Of any other nothing is claimed: a person may have patched it.
WITHOUT_ICONS = {"cascadia mono", "cascadia code", "cascadia mono pl", "cascadia code pl", "consolas", "courier new", "lucida console"}
#: A string, which stays, or what JSON does not know: a comment, a comma before a bracket.
EXTRAS = re.compile(r'("(?:\\.|[^"\\])*")|//[^\n]*|/\*.*?\*/|,(?=\s*[}\]])', re.S)


def parsed(text):
    # Twice, as a comma may stand before a comment before a bracket.
    for _ in range(2):
        text = EXTRAS.sub(lambda match: match[1] or "", text)
    return json.loads(text)


def face_of(settings, profile_id):
    """The font of a profile; None where another program brought the profile and may have set a font these settings do not show."""
    profiles = settings.get("profiles") or {}
    every, listed = (profiles.get("defaults") or {}, profiles.get("list") or []) if isinstance(profiles, dict) else ({}, profiles)
    # `wt claude` runs in a profile made for it, which is in no list and has what all have.
    own = next((profile for profile in listed if str(profile.get("guid", "")).lower() == profile_id.lower()), {})
    for profile in (own, every):
        face = (profile.get("font") or {}).get("face") or profile.get("fontFace")
        if face:
            return face
    source = own.get("source") or ""
    return DEFAULT_FACE if source in ("", "Git") or source.startswith("Windows.Terminal.") else None


def has_icons(env=None):
    """False where the font is known to have none; None where nothing is known."""
    env = os.environ if env is None else env
    profile_id = env.get("WT_PROFILE_ID")
    # An editor opened from Windows Terminal inherits its variables, and draws in a font of its own.
    if not profile_id or env.get("TERM_PROGRAM"):
        return None
    files = [path for pattern in SETTINGS for path in glob.glob(os.path.join(env.get("LOCALAPPDATA", ""), pattern))]
    texts = []
    for path in files:
        with open(path, encoding="utf-8-sig") as f:
            texts.append(f.read())
    # Beside Windows Terminal there may be its Preview: the one that lists the profile is meant.
    if len(texts) > 1:
        texts = [text for text in texts if profile_id.lower() in text.lower()]
    if len(texts) != 1:
        return None
    face = face_of(parsed(texts[0]), profile_id)
    names = [name.strip().strip("'\"").lower() for name in (face or "").split(",")]
    return False if all(name in WITHOUT_ICONS for name in names) else None
