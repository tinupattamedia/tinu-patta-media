#!/bin/bash
# usage: mkcover.sh video.mp4 out.jpg "BARIS1" "BARIS2" seek_seconds
v="$1"; o="$2"; l1="$3"; l2="$4"; t="${5:-2}"
F=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
ffmpeg -y -loglevel error -ss "$t" -i "$v" -frames:v 1 -vf "split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:5,eq=brightness=-0.25[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,drawbox=x=0:y=1180:w=1080:h=520:color=black@0.55:t=fill,drawtext=fontfile=$F:text='$l1':fontsize=104:fontcolor=yellow:borderw=6:bordercolor=black:x=(w-text_w)/2:y=1240,drawtext=fontfile=$F:text='$l2':fontsize=104:fontcolor=white:borderw=6:bordercolor=black:x=(w-text_w)/2:y=1380,drawtext=fontfile=$F:text='Tinu Patta - Direktur Crewing':fontsize=48:fontcolor=white:borderw=3:bordercolor=black:x=(w-text_w)/2:y=1600" -q:v 2 "$o"
