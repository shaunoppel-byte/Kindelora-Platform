"""Bounded draft story discovery and technical QA; no release authorization."""
import hashlib
import json
import pathlib
import re
import subprocess
import urllib.parse
import urllib.request
from html import unescape

PAGE = "https://librivox.org/fairy-tales-and-stories-by-hans-christian-andersen/"
UA = "KINDELORA-Wellbeing-Draft/1.0 (+https://kindelora.pages.dev)"

def archive_url(url):
    try:
        u = urllib.parse.urlsplit(url)
        host = u.hostname or ""
        return u.scheme == "https" and not u.username and not u.password and (
            host == "archive.org" or host.endswith(".archive.org")
        ) and u.port is None
    except ValueError:
        return False

def deduplicate(urls):
    unique = {}
    for value in urls:
        url = unescape(value).replace("http://", "https://", 1)
        if not archive_url(url) or not urllib.parse.urlsplit(url).path.lower().endswith(".mp3"):
            continue
        key = re.sub(r"_(64|128)kb\.mp3$", ".mp3", urllib.parse.urlsplit(url).path, flags=re.I)
        if key not in unique or url.endswith("_128kb.mp3"):
            unique[key] = url
    return list(unique.values())

def fetch(url, limit):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=45) as response:
        host = urllib.parse.urlsplit(response.url).hostname
        if not host or (host not in ("librivox.org", "www.librivox.org") and not archive_url(response.url)):
            raise ValueError("Unexpected source host")
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Size limit exceeded")
        return data

def main():
    root = pathlib.Path("drafts")
    root.mkdir(exist_ok=False)
    html = fetch(PAGE, 2_000_000).decode()
    links = deduplicate(re.findall(r'href=["\'](https?://[^"\']+\.mp3)["\']', html, re.I))
    if not links:
        api = "https://librivox.org/api/feed/audiobooks/?title=Fairy%20Tales%20and%20Stories&format=json&extended=1"
        books = json.loads(fetch(api, 2_000_000)).get("books", [])
        for book in books:
            if "andersen" not in json.dumps(book.get("authors", [])).lower():
                continue
            links.extend(section.get("listen_url", "") for section in book.get("sections", []))
        links = deduplicate(links)
    results = []
    for i, url in enumerate(links[:6], 1):
        entry = {"id": f"story-{i:02}", "source": PAGE, "download": url,
                 "author": "Hans Christian Andersen", "creator": "",
                 "licenseClaim": "LibriVox US public-domain claim; territorial and narrator provenance pending",
                 "approved": False, "commercialRightsVerified": False}
        path = root / (entry["id"] + ".mp3")
        try:
            data = fetch(url, 20_000_000)
            path.write_bytes(data)
            subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-f", "null", "-"], check=True, timeout=90)
            duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)]))
            if not 1 <= duration <= 3600:
                raise ValueError("Duration outside draft ingestion limits")
            entry.update(durationSeconds=duration, sha256=hashlib.sha256(data).hexdigest())
        except Exception:
            entry["error"] = "Acquisition or decoding failed"
            path.unlink(missing_ok=True)
        results.append(entry)
    (root / "register.json").write_text(json.dumps(results, indent=2))
    if not any("sha256" in entry for entry in results):
        raise SystemExit("No technically validated story candidates")
    print("Technical candidate evidence recorded; rights and listening review pending")

if __name__ == "__main__":
    main()
