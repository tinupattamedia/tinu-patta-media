import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, DUR = 1080, 1920, 30, 19.0
OUT = sys.argv[1]
REEL = '/home/claude/tinu-patta-media/reels/fakta-kapal-05.mp4'
FB = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
NAVY = (14, 26, 62); YEL = (244, 196, 66); WHITE = (255, 255, 255)

# reuse header pill + logo strip from an earlier reel's last frame
subprocess.run(['ffmpeg','-v','error','-y','-ss','29','-i',REEL,'-frames:v','1','/tmp/endframe.png'],check=True)
ef = Image.open('/tmp/endframe.png').convert('RGB')
def rcrop(box, r):
    im = ef.crop(box).convert('RGBA')
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0,0,im.size[0]-1,im.size[1]-1), r, fill=255)
    im.putalpha(m); return im
pill = rcrop((60,190,640,284), 46)
logos = rcrop((225,1330,855,1450), 26)

# background
yy = np.linspace(0,1,H)[:,None,None]
top = np.array([12,38,92]); bot = np.array([22,100,170])
bg = (top*(1-yy)+bot*yy)*np.ones((1,W,1))
BG = Image.fromarray(bg.astype('uint8')).convert('RGBA')

def font(s): return ImageFont.truetype(FB, s)

def text_layer(txt, size=76, y=330, maxw=960, line_gap=1.22, center=True):
    """*word* = yellow. returns RGBA layer"""
    f = font(size)
    toks = []
    hi = False
    for part in txt.split('*'):
        ws = part.split()
        if ws and toks and part[:1] in '.,?!:;' :
            toks[-1] = (toks[-1][0]+ws[0], toks[-1][1]); ws = ws[1:]
        for w in ws:
            toks.append((w, hi))
        hi = not hi
    lines, cur, curw = [], [], 0
    sp = f.getlength(' ')
    for w, h in toks:
        wl = f.getlength(w)
        if cur and curw + sp + wl > maxw:
            lines.append(cur); cur, curw = [], 0
        curw += (sp if cur else 0) + wl; cur.append((w,h,wl))
    if cur: lines.append(cur)
    lay = Image.new('RGBA',(W,H),(0,0,0,0)); d = ImageDraw.Draw(lay)
    yc = y
    for ln in lines:
        tw = sum(w[2] for w in ln) + sp*(len(ln)-1)
        x = (W-tw)/2
        for w,h,wl in ln:
            d.text((x,yc), w, font=f, fill=YEL if h else WHITE, stroke_width=9, stroke_fill=NAVY)
            x += wl+sp
        yc += size*line_gap
    return lay

def chip_layer(txt, y, size=38, fill=(14,26,62,235), col=YEL):
    f = font(size); tw = f.getlength(txt)
    lay = Image.new('RGBA',(W,H),(0,0,0,0)); d = ImageDraw.Draw(lay)
    x0 = (W-tw)/2-30
    d.rounded_rectangle((x0,y,x0+tw+60,y+size+36),30,fill=fill)
    d.text((x0+30,y+14), txt, font=f, fill=col)
    return lay

SCENES = [
 (0.0, 3.4, "Kapal punya *“hidung”* yang *tersembunyi* di bawah air. Untuk apa?", "di bawah permukaan air"),
 (3.4, 7.2, "Namanya *bulbous bow*, tonjolan bulat di haluan kapal.", "bulbous bow"),
 (7.2, 12.0, "Ia memecah gelombang haluan, sehingga *hambatan berkurang*.", "gelombang haluan + gelombang bulb"),
 (12.0, 15.2, "Hasilnya: *bahan bakar* bisa *lebih hemat*.", "hambatan air berkurang"),
 (15.2, 19.0, "Menurutmu, kenapa bentuknya *bulat*, bukan runcing? *Jawab di komentar.*", None),
]
cache = {}
for i,(a,b,t,c) in enumerate(SCENES):
    cache[i] = (text_layer(t, 74 if i<4 else 70, y=340), chip_layer(c, 1470) if c else None)

# ship geometry (local coords then transform)
WL = 1130
def T(p):
    return (40 + (p[0]-170)*0.85, WL + (p[1]-WL)*0.85)
def poly(pts): return [T(p) for p in pts]

def bow_curve():
    # below-water stem curve incl. bulb, bow facing right
    pts = [(190,1250),(790,1250),(835,1245),(850,1240)]
    # bulb: ellipse arc
    cx, cy, rx, ry = 905, 1195, 58, 42
    for a in np.linspace(math.radians(95), math.radians(-85), 18):
        pts.append((cx+rx*math.cos(a), cy-ry*math.sin(a)))
    pts += [(890,1150),(885,1130)]
    return pts

def draw_ship(img, bob, t):
    d = ImageDraw.Draw(img)
    # hull above water (navy w/ white band)
    above = [(170,1030),(915,1030),(885,1130),(190,1130)]
    d.polygon(poly(above), fill=(22,40,92))
    d.polygon(poly([(172,1030),(913,1030),(906,1052),(173,1052)]), fill=(240,240,245))
    # below water (antifouling red) incl. bulb
    below = [(190,1130)] + bow_curve()[:-2] + [(885,1130)]
    d.polygon(poly(below), fill=(208,58,58))
    d.ellipse([T((835,1148)),T((975,1242))], fill=(208,58,58), outline=(150,35,35), width=3)
    # superstructure (stern) + bridge
    d.rectangle([T((210,880)),T((365,1030))], fill=(246,246,250))
    d.rectangle([T((240,820)),T((335,880))], fill=(236,236,242))
    d.rectangle([T((252,835)),T((323,860))], fill=(30,60,120))
    for k in range(4):
        x = 225+k*34
        d.rectangle([T((x,900)),T((x+22,925))], fill=(30,60,120))
        d.rectangle([T((x,950)),T((x+22,975))], fill=(30,60,120))
    # funnel
    d.rectangle([T((290,770)),T((320,820))], fill=(244,196,66))
    # containers
    cols = [(236,134,58),(70,130,214),(244,196,66),(70,170,110),(214,80,80)]
    for r in range(2):
        for k in range(10):
            x0 = 385 + k*50
            d.rectangle([T((x0,1030-(r+1)*42)),T((x0+46,1030-r*42-2))], fill=cols[(k+r*2)%5])

def draw_water(img, t, bob):
    lay = Image.new('RGBA',(W,H),(0,0,0,0)); d = ImageDraw.Draw(lay)
    pts = [(0,H)]
    for x in range(0, W+1, 12):
        pts.append((x, WL - 7*math.sin(x/70 - t*2.2) - 3*math.sin(x/31 + t*3.1)))
    pts.append((W,H))
    d.polygon(pts[:1]+pts[1:], fill=(18,92,172,95))
    # crest line
    d.line(pts[1:-1], fill=(190,225,250,230), width=5)
    img.alpha_composite(lay)

def wave_pts(x0,x1,amp,phase,base,k=0.045):
    return [(x, base - amp*math.sin(k*(x-x0) - phase)) for x in range(x0,x1,6)]

def ease(x): x=max(0,min(1,x)); return x*x*(3-2*x)

def frame(t):
    img = BG.copy()
    bob = 5*math.sin(t*1.6)
    ship = Image.new('RGBA',(W,H),(0,0,0,0))
    draw_ship(ship, bob, t)
    shipl = Image.new('RGBA',(W,H),(0,0,0,0)); shipl.alpha_composite(ship,(0,int(bob)))
    img.alpha_composite(shipl)
    draw_water(img, t, bob)
    d = ImageDraw.Draw(img)
    bx, by = T((905,1195)); by += bob
    # bulb highlight
    if t>=0.0:
        pulse = 0.5+0.5*math.sin(t*5)
        r = 70+8*pulse
        a = 1.0 if t<12 else max(0,1-(t-12)/0.8)
        if a>0:
            lay = Image.new('RGBA',(W,H),(0,0,0,0)); dd = ImageDraw.Draw(lay)
            dd.ellipse((bx-r,by-r*0.75,bx+r,by+r*0.75), outline=(244,196,66,int(255*a)), width=7)
            img.alpha_composite(lay)
        # arrow + label
        if 3.4 <= t < 12:
            k = ease((t-3.4)/0.5)
            lay = Image.new('RGBA',(W,H),(0,0,0,0)); dd = ImageDraw.Draw(lay)
            ax, ay = bx-10, by+85
            dd.line([(ax-80,ay+150),(ax,ay+10)], fill=(244,196,66,int(255*k)), width=8)
            dd.polygon([(ax,ay),(ax-22,ay+30),(ax+6,ay+36)], fill=(244,196,66,int(255*k)))
            img.alpha_composite(lay)
    # wave interference scene 7.2-12
    if 7.2 <= t < 15.2:
        base = WL + bob
        x0, x1 = int(bx+70), 1050
        ph = t*5
        p = min(1,(t-7.2)/1.0)
        amp = 30
        al = int(255*ease(p)) if t<14.4 else int(255*max(0,1-(t-14.4)/0.8))
        lay = Image.new('RGBA',(W,H),(0,0,0,0)); dd = ImageDraw.Draw(lay)
        yb1 = base-110
        if t<12.0:
            dd.line(wave_pts(x0,x1,amp,ph,base-150), fill=(255,255,255,al), width=8)
            dd.line(wave_pts(x0,x1,amp,ph+math.pi,base-150+75), fill=(120,230,255,al), width=8)
            q = ease((t-9.0)/1.8) if t>9 else 0
            dd.line(wave_pts(x0,x1,amp*(1-0.85*q),ph,base-150+175), fill=(244,196,66,al), width=10)
        else:
            dd.line(wave_pts(x0,x1,amp*0.15,ph,base-150+175), fill=(244,196,66,al), width=10)
        img.alpha_composite(lay)
        f = font(30)
        lay2 = Image.new('RGBA',(W,H),(0,0,0,0)); d2 = ImageDraw.Draw(lay2)
        if t<12.0:
            for txt,yv,col in (("gelombang haluan",base-150-70,(255,255,255)),("gelombang bulb",base-150+75-70,(120,230,255)),("hasil: lebih datar",base-150+175-70,YEL)):
                if txt.startswith("hasil") and t<9.0: continue
                d2.text((x0,yv), txt, font=f, fill=col+(al,), stroke_width=5, stroke_fill=NAVY+(al,))
        img.alpha_composite(lay2)
    # captions
    for i,(a,b,_,_) in enumerate(SCENES):
        if a <= t < b or (i==0 and t<b):
            tl, ch = cache[i]
            fa = ease((t-a)/0.25) if i>0 else 1.0
            fo = ease((b-t)/0.2) if i<len(SCENES)-1 else 1.0
            al = fa*fo
            lay = tl.copy()
            lay.putalpha(lay.getchannel('A').point(lambda v: int(v*al)))
            img.alpha_composite(lay)
            if ch is not None:
                l2 = ch.copy(); l2.putalpha(l2.getchannel('A').point(lambda v: int(v*al)))
                img.alpha_composite(l2)
    # header
    img.alpha_composite(pill,(60,190))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((678,200,1022,272),36,fill=YEL)
    d.text((850,236),"FAKTA KAPAL #6",font=font(34),fill=NAVY,anchor='mm')
    # outro
    if t >= 15.2:
        k = ease((t-15.2)/0.4)
        l = logos.copy(); l.putalpha(l.getchannel('A').point(lambda v:int(v*k)))
        img.alpha_composite(l,(225,1330))
        f = font(50); lay = Image.new('RGBA',(W,H),(0,0,0,0)); dd = ImageDraw.Draw(lay)
        dd.text((540,1500),"Ikuti @tinu_patta",font=f,fill=YEL+(int(255*k),),anchor='mm',stroke_width=7,stroke_fill=NAVY+(int(255*k),))
        img.alpha_composite(lay)
    return img.convert('RGB')

if __name__=='__main__':
    if len(sys.argv)>2:
        for tt in sys.argv[2:]:
            frame(float(tt)).save(f'/tmp/f/t{tt}.png')
        sys.exit()
    p = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
        '-c:v','libx264','-preset','medium','-crf','24','-pix_fmt','yuv420p','-an',OUT],stdin=subprocess.PIPE)
    for n in range(int(DUR*FPS)):
        p.stdin.write(frame(n/FPS).tobytes())
    p.stdin.close(); p.wait()
