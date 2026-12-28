#!/usr/bin/env python3
"""Generate an editorially approved guest edition candidate; never deploy."""
import argparse
import datetime
import html
import json
import re
from pathlib import Path
from urllib.parse import quote

def render(page, edition):
    if edition.get("editorial_status") != "approved" or not edition.get("reviewer") or not edition.get("approved_at"):
        raise ValueError("Editorial approval record required")
    date = datetime.date.fromisoformat(edition["date"])
    if date.weekday() != 0:
        raise ValueError("Edition must be dated Monday")
    for key in ("title", "deck", "quote", "art_label"):
        if not isinstance(edition.get(key), str) or not edition[key].strip():
            raise ValueError("Missing " + key)
    paragraphs = edition.get("paragraphs")
    if not isinstance(paragraphs, list) or not paragraphs or not all(isinstance(p,str) and p.strip() for p in paragraphs):
        raise ValueError("Approved paragraphs required")
    if edition.get("quote_attribution") != "original":
        raise ValueError("This generator accepts original quotations only")
    e = html.escape
    start = page.index('<section class="section shell" id="new-year-reflection"')
    end = page.index('<section class="section shell" id="weekly-message"', start)
    section = page[start:end]
    body = section.index('<div class="message-body">') + len('<div class="message-body">')
    signature = section.index('<div class="monday-signature">', body)
    label = date.strftime("%A, ") + str(date.day) + date.strftime(" %B %Y")
    content = f'<p class="edition-date"><time datetime="{date.isoformat()}">{label}</time></p><h2 id="new-year-title">{e(edition["title"])}</h2><p class="deck">{e(edition["deck"])}</p>'
    content += "".join("<p>"+e(p)+"</p>" for p in paragraphs)
    content += '<blockquote class="monday-quote">'+e(edition["quote"])+'</blockquote><p class="monday-closing">Make your Monday matter. Carpe Diem!</p>'
    section = section[:body] + content + section[signature:]
    section = re.sub(r'(<div class="message-art"[^>]*><span>).*?(</span>)',lambda m:m[1]+e(edition["art_label"])+m[2],section,count=1)
    section = re.sub(r'(<div class="monday-audio-surface"><strong>).*?(</strong>)',lambda m:m[1]+e(edition["title"])+m[2],section,count=1)
    url = "https://kindelora.pages.dev/motivational-monday.html#new-year-reflection"
    wa = "https://wa.me/?text="+quote(edition["title"]+" | KINDELORA Motivational Monday\n"+url,safe="")
    section = re.sub(r'https://wa\.me/\?text=[^"]+',lambda m:wa,section,count=1)
    return page[:start]+section+page[end:]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition",type=Path)
    parser.add_argument("--template",type=Path,default=Path("motivational-monday.html"))
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    if args.output.resolve()==args.template.resolve() or args.output.exists():
        parser.error("Use a new candidate output path; no overwrite")
    result=render(args.template.read_text(encoding="utf-8"),json.loads(args.edition.read_text(encoding="utf-8")))
    args.output.write_text(result,encoding="utf-8")
if __name__=="__main__":
    main()
