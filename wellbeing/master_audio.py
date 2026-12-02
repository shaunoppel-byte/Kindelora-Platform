"""Offline cue mastering. No network, upload, or release side effects."""
import argparse, json, wave, array, sys
from pathlib import Path

def master(plan, source, output):
    rate=24000
    duration=plan["duration"]
    if not isinstance(duration,int) or not 1<=duration<=3600:
        raise ValueError("Invalid duration")
    samples=array.array("h",[0])*(duration*rate)
    previous_end=0
    for i,cue in enumerate(plan["cues"]):
        at=cue["at"]
        if not isinstance(at,int) or at<0 or at>=duration:
            raise ValueError("Invalid cue offset")
        with wave.open(str(source / f"{i:02d}.wav"),"rb") as w:
            if (w.getnchannels(),w.getsampwidth(),w.getframerate())!=(1,2,rate):
                raise ValueError("Expected mono PCM16 24kHz")
            data=array.array("h",w.readframes(w.getnframes()))
        if sys.byteorder!="little": data.byteswap()
        start=at*rate
        end=start+len(data)
        if not data or not any(data) or start<previous_end or end>len(samples):
            raise ValueError(f"Empty, overlapping or overflowing cue {i}")
        samples[start:end]=data
        previous_end=end
    if not plan["cues"]: raise ValueError("Empty plan")
    if sys.byteorder!="little": samples.byteswap()
    with wave.open(str(output),"wb") as w:
        w.setparams((1,2,rate,0,"NONE","not compressed"))
        w.writeframes(samples.tobytes())

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("plan",type=Path)
    p.add_argument("source",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    master(json.loads(a.plan.read_text()),a.source,a.output)
