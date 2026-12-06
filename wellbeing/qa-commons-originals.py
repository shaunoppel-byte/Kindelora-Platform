"""First-pass source QA; never publishes or changes memberships."""
import hashlib
import importlib
import json
import math
import pathlib
import re
import tempfile
import unittest
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup
qa = importlib.import_module("qa-nps-candidates")
LIMIT = 64 * 1024 * 1024
ROWS = [
    ("commons-forest-creek", "Forest lawn creek.ogg", "Dsw4", "Public domain", 449),
    ("commons-lake-waves", "Waves.ogg", "Dsw4", "Public domain", 287),
    ("commons-rain-thunder", "Medium shower accompanied by thunders.ogg", "CutSomeSlackenstein", "CC BY 4.0", 851),
    ("commons-wood-thrush", "Wood Thrush.ogg", "G. McGrane", "Public domain", 641),
]
# Exact publisher "Original file" URLs independently checked on the four file pages.
ORIGINALS = {
    "commons-forest-creek": "https://upload.wikimedia.org/wikipedia/commons/9/9e/Forest_lawn_creek.ogg",
    "commons-lake-waves": "https://upload.wikimedia.org/wikipedia/commons/1/1f/Waves.ogg",
    "commons-rain-thunder": "https://upload.wikimedia.org/wikipedia/commons/d/dc/Medium_shower_accompanied_by_thunders.ogg",
    "commons-wood-thrush": "https://upload.wikimedia.org/wikipedia/commons/d/d4/Wood_Thrush.ogg",
}
def require(condition, reason):
    if not condition:
        raise ValueError(reason)
def trusted(url):
    p = urllib.parse.urlsplit(url)
    return (p.scheme == "https" and p.hostname in {"commons.wikimedia.org", "upload.wikimedia.org"}
            and not p.username and not p.password and p.port in (None, 443) and not p.fragment)
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        require(trusted(newurl) and urllib.parse.urlsplit(newurl).hostname == urllib.parse.urlsplit(req.full_url).hostname, "Unexpected redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)
def fetch(url, limit):
    require(trusted(url), "Untrusted URL")
    request = urllib.request.Request(url, headers={"User-Agent": "KINDELORA-Wellbeing-QA/1.0 (https://kindelora.pages.dev/)"})
    with urllib.request.build_opener(Redirect()).open(request, timeout=45) as response:
        require(trusted(response.geturl()), "Untrusted final URL")
        body = response.read(limit + 1)
        require(0 < len(body) <= limit, "Response size outside bound")
        return body, response.headers.get("Content-Type", "")
def metadata_text(meta, key):
    value=meta.get(key, {}).get("value", "")
    return " ".join(BeautifulSoup(value, "html.parser").stripped_strings) if "<" in value or "&" in value else value.strip()
def validate_info(row, payload, check_url=True):
    _, title, creator, license_name, _ = row
    pages = payload["query"]["pages"]
    require(len(pages) == 1, "Ambiguous file response")
    page = pages[0]
    require(page.get("title") == "File:" + title and not page.get("missing"), "Wrong file identity")
    images = page.get("imageinfo", [])
    require(len(images) == 1, "Ambiguous original")
    info = images[0]
    meta = info["extmetadata"]
    require(metadata_text(meta, "Artist") == creator, "Creator mismatch")
    require(metadata_text(meta, "Credit").casefold() == "own work", "Original creator declaration missing")
    require(metadata_text(meta, "LicenseShortName") == license_name, "File licence mismatch")
    if license_name == "CC BY 4.0":
        require(metadata_text(meta, "LicenseUrl").rstrip("/") == "https://creativecommons.org/licenses/by/4.0", "Unexpected attribution licence")
    require(not metadata_text(meta, "Restrictions"), "Additional usage restrictions")
    url = info["url"]
    u = urllib.parse.urlsplit(url)
    if check_url:
        require(is_original(url,title), "Not exact original file")
    require(info.get("mime") in {"audio/ogg", "application/ogg"} and 0 < info["size"] <= LIMIT, "Unexpected original format or size")
    require(re.fullmatch(r"[a-z0-9]{31,40}", info.get("sha1", "")), "Missing source checksum")
    return info
def is_original(url,title):
    u=urllib.parse.urlsplit(url)
    return (trusted(url) and u.hostname=="upload.wikimedia.org" and not u.query
            and re.fullmatch(r"/wikipedia/commons/[0-9a-f]/[0-9a-f]{2}/[^/]+",u.path)
            and urllib.parse.unquote(u.path.rsplit("/",1)[-1]).replace("_"," ")==title)
def primary_original(row, html):
    cid,title,_,_,_=row
    expected=ORIGINALS[cid]
    require(is_original(expected,title),"Invalid pinned original")
    soup=BeautifulSoup(html,"html.parser")
    links=set()
    for a in soup.select(".fullMedia a[href], a.internal[href]"):
        url=urllib.parse.urljoin("https://commons.wikimedia.org",a["href"])
        if is_original(url,title):
            links.add(url)
    require(links=={expected},"Primary page original link missing or changed")
    return expected
def choose_original(row, info):
    expected=ORIGINALS[row[0]]
    if info["url"]==expected and is_original(expected,row[1]):
        return expected,"api-original"
    # Never fetch the unexpected API URL. Require the exact primary file page
    # to corroborate the independently recorded publisher link.
    page="https://commons.wikimedia.org/wiki/File:"+urllib.parse.quote(row[1].replace(" ","_"))
    html,ctype=fetch(page,4*1024*1024)
    require(ctype.split(";",1)[0].strip().lower()=="text/html","Primary page is not HTML")
    return primary_original(row,html),"primary-page-original"
def inspect(row, directory):
    cid, title, creator, license_name, expected_duration = row
    query = urllib.parse.urlencode({"action":"query","titles":"File:"+title,"prop":"imageinfo","iiprop":"url|mime|size|sha1|extmetadata","format":"json","formatversion":"2"})
    raw, ctype = fetch("https://commons.wikimedia.org/w/api.php?" + query, 4*1024*1024)
    require("json" in ctype, "Non-JSON metadata response")
    info = validate_info(row, json.loads(raw),check_url=False)
    original,method=choose_original(row,info)
    raw, ctype = fetch(original, LIMIT)
    require(ctype.split(";")[0] in {"audio/ogg","application/ogg","application/octet-stream"}, "Non-audio response")
    require(len(raw) == info["size"], "Original file size mismatch")
    sha = hashlib.sha1(raw).hexdigest()
    published = info["sha1"]
    require(sha == published or int(sha, 16) == int(published, 36), "Original checksum mismatch")
    path = directory / (cid + ".ogg")
    path.write_bytes(raw)
    probe = json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration,bit_rate:stream=codec_name,codec_type,sample_rate,channels","-of","json",str(path)]).stdout)
    duration = float(probe["format"]["duration"])
    streams = probe["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="vorbis", "Not single original Vorbis audio")
    require(math.isfinite(duration) and duration >= 120 and abs(duration-expected_duration)<=3, "Unexpected duration")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","ebur128=peak=true","-f","null","-"]).stderr.rsplit("Summary:",1)[-1]
    require("Integrated loudness:" in stats and "True peak:" in stats, "Missing objective metrics")
    return {"candidate":cid,"creator":creator,"title":title,"license":license_name,
            "sourcePage":"https://commons.wikimedia.org/wiki/File:"+urllib.parse.quote(title.replace(" ","_")),
            "licenseUrl":metadata_text(info["extmetadata"],"LicenseUrl"),
            "attributionRequired":license_name=="CC BY 4.0","originalUrl":original,"originalDiscovery":method,
            "sha256":hashlib.sha256(raw).hexdigest(),"duration":duration,"probe":probe,
            "sourceMetadataVerified":True,"fullDecodeVerified":True,"loudnessSummary":stats.strip(),
            "approved":False,"browserPlaybackVerified":False,"deploymentVerified":False}
def main():
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-commons-") as directory:
        for row in ROWS:
            try:
                report.append(inspect(row,pathlib.Path(directory)))
            except Exception as exc:
                report.append({"candidate":row[0],"blockedReason":str(exc)[:240],"approved":False})
    print(json.dumps({"recordings":report,"successfulDecodes":sum(r.get("fullDecodeVerified") is True for r in report),"approved":False},indent=2))
    if not any(r.get("fullDecodeVerified") for r in report):
        raise SystemExit("No original audio successfully decoded")
class SourceTests(unittest.TestCase):
    def fixture(self):
        return {"query":{"pages":[{"title":"File:Forest lawn creek.ogg","imageinfo":[{"url":"https://upload.wikimedia.org/wikipedia/commons/a/ab/Forest_lawn_creek.ogg","mime":"audio/ogg","size":100,"sha1":"a"*40,"extmetadata":{"Artist":{"value":"<b>Dsw4</b>"},"Credit":{"value":"Own work"},"LicenseShortName":{"value":"Public domain"}}}]}]}}
    def test_exact_original(self):
        self.assertEqual(validate_info(ROWS[0],self.fixture())["size"],100)
    def test_wrong_licence_creator_or_source(self):
        for key,value in [("LicenseShortName","CC BY-NC"),("Artist","Another person"),("Credit","Unknown"),("Restrictions","Personality rights")]:
            p=self.fixture()
            p["query"]["pages"][0]["imageinfo"][0]["extmetadata"][key]={"value":value}
            with self.assertRaises(ValueError):
                validate_info(ROWS[0],p)
    def test_preview_or_wrong_file(self):
        for url in ["https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/Forest_lawn_creek.ogg/preview.mp3","https://upload.wikimedia.org/wikipedia/commons/a/ab/Other.ogg","https://example.org/Forest_lawn_creek.ogg"]:
            p=self.fixture()
            p["query"]["pages"][0]["imageinfo"][0]["url"]=url
            with self.assertRaises(ValueError):
                validate_info(ROWS[0],p)
    def test_primary_original_exact(self):
        expected=ORIGINALS[ROWS[0][0]]
        html=f'<div class="fullMedia"><a href="{expected}">Original file</a></div>'
        self.assertEqual(primary_original(ROWS[0],html),expected)
    def test_primary_original_wrong_or_ambiguous(self):
        expected=ORIGINALS[ROWS[0][0]]
        other=expected.replace("/9/9e/","/a/ab/")
        for html in (f'<div class="fullMedia"><a href="{other}">Original file</a></div>',
                     f'<div class="fullMedia"><a href="{expected}">Original</a><a href="{other}">Other</a></div>',
                     f'<a href="{expected}">Unscoped</a>'):
            with self.assertRaises(ValueError):
                primary_original(ROWS[0],html)
    def test_fallback_does_not_fetch_unexpected_api_url(self):
        from unittest.mock import patch
        expected=ORIGINALS[ROWS[0][0]]
        html=f'<div class="fullMedia"><a href="{expected}">Original</a></div>'
        with patch(__name__+".fetch",return_value=(html,"text/html")) as fetch_mock:
            self.assertEqual(choose_original(ROWS[0],{"url":"https://example.org/preview.ogg"}),(expected,"primary-page-original"))
            self.assertTrue(fetch_mock.call_args.args[0].startswith("https://commons.wikimedia.org/wiki/File:"))
    def test_wrong_page(self):
        p=self.fixture()
        p["query"]["pages"][0]["title"]="File:Other.ogg"
        with self.assertRaises(ValueError):
            validate_info(ROWS[0],p)
    def test_attribution_licence_exact(self):
        p=self.fixture()
        page=p["query"]["pages"][0]
        page["title"]="File:"+ROWS[2][1]
        info=page["imageinfo"][0]
        info["url"]="https://upload.wikimedia.org/wikipedia/commons/a/ab/Medium_shower_accompanied_by_thunders.ogg"
        info["extmetadata"].update({"Artist":{"value":ROWS[2][2]},"LicenseShortName":{"value":"CC BY 4.0"},"LicenseUrl":{"value":"https://creativecommons.org/licenses/by/4.0/"}})
        validate_info(ROWS[2],p)
        info["extmetadata"]["LicenseUrl"]["value"]="https://creativecommons.org/licenses/by-nc/4.0/"
        with self.assertRaises(ValueError):
            validate_info(ROWS[2],p)
if __name__=="__main__":
    import sys
    if sys.argv[1:]==["--test"]:
        unittest.main(argv=[sys.argv[0]])
    else:
        main()
