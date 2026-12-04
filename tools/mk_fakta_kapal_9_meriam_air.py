import sys, subprocess, importlib.util
sys.argv=['mk','dummy']
spec=importlib.util.spec_from_file_location('m7','/tmp/mk7.py'); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
from PIL import Image, ImageDraw
W,H=1080,1920
S=[
 (0.0,3.4,"Kapal ini *menyemprot air* ke udara. Untuk apa?","semburan air di laut"),
 (3.4,8.0,"Itu *meriam air* (water monitor), alat pemadam kebakaran di kapal.","meriam air = water monitor"),
 (8.0,13.0,"Kapal pendukung lepas pantai memakainya untuk *membantu pemadaman*.","kapal pendukung lepas pantai"),
 (13.0,16.0,"Krunya rutin *berlatih* agar selalu siap.","latihan dan siaga"),
 (16.0,19.0,"Pernah melihat kapal menyemprotkan air seperti ini? *Tulis di komentar.*",None),
]
cache={i:(m.text_layer(t,70 if i!=2 else 64,y=330),m.chip_layer(c,1790,size=36) if c else None) for i,(a,b,t,c) in enumerate(S)}
BG=m.BG
fv=subprocess.Popen(['ffmpeg','-v','error','-i','/tmp/fv9.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
out=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-','-c:v','libx264','-preset','medium','-crf','23','-pix_fmt','yuv420p','-an','/tmp/v9.mp4'],stdin=subprocess.PIPE)
FS=1080*1120*3
only=[float(x) for x in sys.argv[2:]]
for n in range(19*30):
    t=n/30
    buf=fv.stdout.read(FS)
    img=BG.copy()
    img.alpha_composite(Image.frombytes('RGB',(1080,1120),buf).convert('RGBA'),(0,730))
    # fade navy band above footage for text legibility
    for i,(a,b,_,_) in enumerate(S):
        if a<=t<b:
            tl,ch=cache[i]
            fa=m.ease((t-a)/0.25) if i>0 else 1.0
            fo=m.ease((b-t)/0.2) if i<4 else 1.0
            al=fa*fo
            l=tl.copy(); l.putalpha(l.getchannel('A').point(lambda v:int(v*al))); img.alpha_composite(l)
            if ch is not None:
                c2=ch.copy(); c2.putalpha(c2.getchannel('A').point(lambda v:int(v*al))); img.alpha_composite(c2)
    img.alpha_composite(m.pill,(60,190))
    d=ImageDraw.Draw(img); d.rounded_rectangle((678,200,1022,272),36,fill=m.YEL); d.text((850,236),"FAKTA KAPAL #9",font=m.font(34),fill=m.NAVY,anchor='mm')
    if t>=16.0:
        k=m.ease((t-16.0)/0.4)
        l=m.logos.copy(); l.putalpha(l.getchannel('A').point(lambda v:int(v*k))); img.alpha_composite(l,(225,1690))
        lay=Image.new('RGBA',(W,H),(0,0,0,0)); dd=ImageDraw.Draw(lay)
        dd.text((540,1830),"Ikuti @tinu_patta",font=m.font(50),fill=m.YEL+(int(255*k),),anchor='mm',stroke_width=7,stroke_fill=m.NAVY+(int(255*k),)); img.alpha_composite(lay)
    rgb=img.convert('RGB')
    if only and any(abs(t-x)<0.02 for x in only): rgb.save(f'/tmp/f/p8_{t:.1f}.png')
    out.stdin.write(rgb.tobytes())
out.stdin.close(); out.wait()
