#!/usr/bin/env python3
"""usage: mk_reel_subs.py footage.mp4 ss audio.mp3 cover.jpg out.mp4 handle script.json
script.json: {"dur": 19, "badge": "TEKS", "segs": [[start,end,["baris1","baris2"]], ...]}
Cover (0.5s) disematkan di awal; narasi digeser 0.5 detik."""
import sys, json, subprocess
foot, ss, aud, cover, out, handle, sj = sys.argv[1:8]
sc = json.load(open(sj))
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def esc(t): return t.replace("\\", "\\\\").replace("'", "").replace(":", "\\:").replace("%", "")
dur = sc["dur"]
parts = ["[1:v]trim=0:%s,setpts=PTS-STARTPTS,scale=1080:1920,setsar=1,fps=30,eq=brightness=-0.05[v0]" % dur]
cur = "v0"; n = 0
for a, b, lines in sc["segs"]:
    for i, ln in enumerate(lines):
        y = 1130 + i * 100
        nxt = "d%d" % n; n += 1
        parts.append("[%s]drawtext=fontfile=%s:text='%s':fontsize=66:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=22:x=(w-text_w)/2:y=%d:enable='between(t,%s,%s)'[%s]" % (cur, F, esc(ln), y, a, b, nxt))
        cur = nxt
if sc.get("badge"):
    parts.append("[%s]drawtext=fontfile=%s:text='%s':fontsize=48:fontcolor=black:box=1:boxcolor=yellow@0.95:boxborderw=18:x=(w-text_w)/2:y=260[vb]" % (cur, F, esc(sc["badge"])))
    cur = "vb"
parts.append("[%s]drawtext=fontfile=%s:text='%s':fontsize=52:fontcolor=yellow:borderw=4:bordercolor=black:x=(w-text_w)/2:y=1700:enable='gte(t,%s)'[vm]" % (cur, F, esc(handle), dur - 4))
parts.append("[0:v]scale=1080:1920,setsar=1,fps=30,format=yuv420p[c]")
parts.append("[vm]format=yuv420p[vf]")
parts.append("[c][vf]concat=n=2:v=1:a=0[vout]")
parts.append("[2:a]adelay=500|500,apad,atrim=0:%s[aout]" % (dur + 0.5))
fc = ";".join(parts)
cmd = ["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "0.5", "-i", cover,
       "-ss", str(ss), "-t", str(dur), "-i", foot, "-i", aud,
       "-filter_complex", fc, "-map", "[vout]", "-map", "[aout]",
       "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "128k", "-shortest", out]
subprocess.check_call(cmd)
