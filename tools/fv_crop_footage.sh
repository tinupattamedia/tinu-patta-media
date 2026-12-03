set -e
R=/home/claude/tinu-patta-media/reels/fakta-kapal-06n.mp4
# crop bawah bebas-teks: y 720..1840, 1080x1120
C="crop=1080:1120:0:720,setsar=1,fps=30"
Z1="crop=760:790:300:720,scale=1080:1120,setsar=1,fps=30"   # zoom kanan (kru)
Z2="crop=760:790:0:900,scale=1080:1120,setsar=1,fps=30"      # zoom kiri-bawah (konsol)
ffmpeg -v error -y -ss 20 -t 5 -i $R -ss 5 -t 3 -i $R -ss 0 -t 3 -i $R -ss 20 -t 5 -i $R -ss 20.5 -t 3 -i $R -filter_complex \
"[0:v]$C[a];[3:v]$Z2,trim=0:5,setpts=PTS-STARTPTS[z2];[4:v]$Z1,trim=0:3,setpts=PTS-STARTPTS[z1];[1:v]$C[b];[2:v]$C[c];[a][z1][z2][b][c]concat=n=5:v=1:a=0[o]" -map "[o]" -c:v libx264 -crf 20 -pix_fmt yuv420p fv.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 fv.mp4
