set -e
R=/home/claude/tinu-patta-media/reels/fakta-kapal-06n.mp4
C="crop=1080:1120:0:720,setsar=1,fps=30"
ZR="crop=760:790:320:720,scale=1080:1120,setsar=1,fps=30"
ZL="crop=760:790:0:800,scale=1080:1120,setsar=1,fps=30"
ffmpeg -v error -y -ss 2 -t 5 -i $R -ss 12 -t 3 -i $R -ss 7 -t 5 -i $R -ss 15 -t 3 -i $R -ss 13 -t 3 -i $R -filter_complex \
"[0:v]$C[a];[1:v]$ZR[b];[2:v]$C[c];[3:v]crop=1014:1050:33:800,scale=1080:1120,setsar=1,fps=30[d];[4:v]$ZL[e];[a][b][c][d][e]concat=n=5:v=1:a=0[o]" -map "[o]" -c:v libx264 -crf 20 -pix_fmt yuv420p fv10.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 fv10.mp4
ffmpeg -v error -y -i fv10.mp4 -vf "fps=1/3,scale=270:280,tile=7x1" -frames:v 1 f/fv10.jpg
