import json
from pathlib import Path
import sys
def validate(data):
    if data.get("status")!="editorial-draft" or data.get("publicationAllowed") is not False:
        raise ValueError("Drafts must not authorize publication")
    ids=set()
    for episode in data["episodes"]:
        if episode["id"] in ids or episode["recordingStatus"]!="not-recorded" or episode["voice"]!="unassigned":
            raise ValueError("Invalid draft identity or recording status")
        ids.add(episode["id"])
        if len(episode["segments"])<5 or not all(isinstance(s,str) and s.strip() for s in episode["segments"]):
            raise ValueError("Incomplete script")
    return len(ids)
if __name__=="__main__":
    print(validate(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))),"draft scripts validated")
