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
    require(re.fullmatch(r"(?:[a-f0-9]{40}|[a-z0-9]{31})", info.get("sha1", "")), "Missing source checksum")
    return info
def is_original(url,title):
    u=urllib.parse.urlsplit(url)
    return (trusted(url) and u.hostname=="upload.wikimedia.org" and not u.query
            and re.fullmatch(r"/wikipedia/commons/[0-9a-f]/[0-9a-f]{2}/[^/]+",u.path)
            and urllib.parse.unquote(u.path.rsplit("/",1)[-1]).replace("_"," ")==title)
def canonical_original(title):
    filename=title.replace(" ","_")
    digest=hashlib.md5(filename.encode("utf-8")).hexdigest()
    return "https://upload.wikimedia.org/wikipedia/commons/"+digest[0]+"/"+digest[:2]+"/"+urllib.parse.quote(filename,safe="")
def choose_original(row, info):
    expected=ORIGINALS[row[0]]
    require(expected==canonical_original(row[1]) and is_original(expected,row[1]),"Invalid pinned canonical original")
    # The pinned URL is the publisher's documented public original.
    # Do not request an unexpected API URL. All bytes still must match
    # the exact file's API size and SHA-1 before decoding.
    return expected,("api-original" if info["url"]==expected else "pinned-canonical-original")
def verify_original_bytes(raw, info):
    require(len(raw)==info["size"],"Original file size mismatch")
    published=info["sha1"]
    actual=hashlib.sha1(raw).hexdigest()
    if re.fullmatch(r"[a-f0-9]{40}",published):
        match=actual==published
    elif re.fullmatch(r"[a-z0-9]{31}",published):
        match=int(actual,16)==int(published,36)
    else:
        match=False
    require(match,"Original checksum mismatch")
def inspect(row, directory):
    cid, title, creator, license_name, expected_duration = row
    query = urllib.parse.urlencode({"action":"query","titles":"File:"+title,"prop":"imageinfo","iiprop":"url|mime|size|sha1|extmetadata","format":"json","formatversion":"2"})
    raw, ctype = fetch("https://commons.wikimedia.org/w/api.php?" + query, 4*1024*1024)
    require("json" in ctype, "Non-JSON metadata response")
    info = validate_info(row, json.loads(raw),check_url=False)
    original,method=choose_original(row,info)
    raw, ctype = fetch(original, LIMIT)
    require(ctype.split(";")[0] in {"audio/ogg","application/ogg","application/octet-stream"}, "Non-audio response")
    verify_original_bytes(raw, info)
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
    def test_all_pinned_originals_match_canonical_paths(self):
        for row in ROWS:
            expected=ORIGINALS[row[0]]
            self.assertEqual(canonical_original(row[1]),expected)
            self.assertEqual(choose_original(row,{"url":expected}),(expected,"api-original"))
    def test_unexpected_api_url_never_requested(self):
        from unittest.mock import patch
        row=ROWS[0]
        with patch(__name__+".fetch") as fetch_mock:
            self.assertEqual(choose_original(row,{"url":"https://example.org/preview.ogg"}),(ORIGINALS[row[0]],"pinned-canonical-original"))
            fetch_mock.assert_not_called()
    def test_invalid_pin_rejected(self):
        from unittest.mock import patch
        with patch.dict(ORIGINALS,{ROWS[0][0]:"https://upload.wikimedia.org/wikipedia/commons/a/ab/Forest_lawn_creek.ogg"}):
            with self.assertRaisesRegex(ValueError,"Invalid pinned canonical"):
                choose_original(ROWS[0],{"url":""})
    def test_original_bytes_integrity(self):
        raw=b"example original"
        info={"size":len(raw),"sha1":hashlib.sha1(raw).hexdigest()}
        verify_original_bytes(raw,info)
        with self.assertRaisesRegex(ValueError,"size mismatch"):
            verify_original_bytes(raw+b"x",info)
        with self.assertRaisesRegex(ValueError,"checksum mismatch"):
            verify_original_bytes(b"X"+raw[1:],info)
    def test_base36_checksum(self):
        raw=b"example original"
        n=int(hashlib.sha1(raw).hexdigest(),16)
        digits=""
        while n:
            n,r=divmod(n,36)
            digits="0123456789abcdefghijklmnopqrstuvwxyz"[r]+digits
        verify_original_bytes(raw,{"size":len(raw),"sha1":digits.zfill(31)})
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
