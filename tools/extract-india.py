import json, math, sys
from collections import defaultdict

SRC='/tmp/geo/india.geojson'
LON0, LON1 = 67.5, 98.0
LAT0, LAT1 = 6.0, 38.0
RES = 0.005                      # ~550 m cells
W = int(round((LON1-LON0)/RES)); H = int(round((LAT1-LAT0)/RES))
print(f'grid {W}x{H} = {W*H/1e6:.1f}M cells', file=sys.stderr)

mask = bytearray(W*H)

def fill_polygon(ring):
    """Scanline fill a lon/lat ring into the mask (even-odd rule)."""
    ys = [p[1] for p in ring]
    j0 = max(0, int((min(ys)-LAT0)/RES)); j1 = min(H-1, int((max(ys)-LAT0)/RES))
    n = len(ring)
    for j in range(j0, j1+1):
        y = LAT0 + (j+0.5)*RES
        xs = []
        for i in range(n):
            x1,y1 = ring[i]; x2,y2 = ring[(i+1)%n]
            if (y1 <= y < y2) or (y2 <= y < y1):
                t = (y-y1)/(y2-y1)
                xs.append(x1 + t*(x2-x1))
        if not xs: continue
        xs.sort()
        for k in range(0, len(xs)-1, 2):
            i0 = max(0, int(math.ceil((xs[k]-LON0)/RES - 0.5)))
            i1 = min(W-1, int((xs[k+1]-LON0)/RES + 0.5))
            row = j*W
            for i in range(i0, i1+1):
                mask[row+i] = 1

d = json.load(open(SRC))
nfeat = 0
for f in d['features']:
    g = f['geometry']
    polys = [g['coordinates']] if g['type']=='Polygon' else g['coordinates']
    for poly in polys:
        # outer ring fills, holes (if any) clear
        fill_polygon(poly[0]); nfeat += 1
        for hole in poly[1:]:
            fill_hole = hole
            # simple: re-scanline with 0
            ys=[p[1] for p in fill_hole]
            j0=max(0,int((min(ys)-LAT0)/RES)); j1=min(H-1,int((max(ys)-LAT0)/RES))
            nn=len(fill_hole)
            for j in range(j0,j1+1):
                y=LAT0+(j+0.5)*RES; xs=[]
                for i in range(nn):
                    x1,y1=fill_hole[i]; x2,y2=fill_hole[(i+1)%nn]
                    if (y1<=y<y2) or (y2<=y<y1):
                        xs.append(x1+(y-y1)/(y2-y1)*(x2-x1))
                xs.sort()
                for k in range(0,len(xs)-1,2):
                    i0=max(0,int(math.ceil((xs[k]-LON0)/RES-0.5))); i1=min(W-1,int((xs[k+1]-LON0)/RES+0.5))
                    row=j*W
                    for i in range(i0,i1+1): mask[row+i]=0
print('polygons filled:', nfeat, ' land cells:', sum(mask), file=sys.stderr)

# ---- marching squares
MS = {
 0:[], 1:[('L','T')], 2:[('T','R')], 3:[('L','R')], 4:[('R','B')],
 5:[('L','T'),('R','B')], 6:[('T','B')], 7:[('L','B')], 8:[('B','L')],
 9:[('T','B')], 10:[('T','R'),('B','L')], 11:[('R','B')], 12:[('L','R')],
 13:[('T','R')], 14:[('L','T')], 15:[],
}
segs = []
for j in range(H-1):
    row = j*W; row2 = row+W
    for i in range(W-1):
        tl = mask[row+i]; tr = mask[row+i+1]; br = mask[row2+i+1]; bl = mask[row2+i]
        idx = tl | (tr<<1) | (br<<2) | (bl<<3)
        if idx == 0 or idx == 15: continue
        for a,b in MS[idx]:
            def pt(e):
                if e=='T': return (2*i+1, 2*j)
                if e=='R': return (2*i+2, 2*j+1)
                if e=='B': return (2*i+1, 2*j+2)
                return (2*i, 2*j+1)
            segs.append((pt(a), pt(b)))
print('marching-squares segments:', len(segs), file=sys.stderr)

# chain segments into rings
adj = defaultdict(list)
for k,(a,b) in enumerate(segs):
    adj[a].append((b,k)); adj[b].append((a,k))
used = [False]*len(segs)
rings = []
for k0 in range(len(segs)):
    if used[k0]: continue
    a,b = segs[k0]; used[k0]=True
    ring=[a,b]; start=a; cur=b; prev=a
    while cur != start:
        nxt=None
        for (c,kk) in adj[cur]:
            if not used[kk] and c != prev:
                nxt=(c,kk); break
        if nxt is None: break
        c,kk = nxt; used[kk]=True
        ring.append(c); prev, cur = cur, c
    if cur == start and len(ring) > 8:
        rings.append(ring)
print('rings chained:', len(rings), file=sys.stderr)

def to_ll(p): return (LON0 + (p[0]/2)*RES, LAT0 + (p[1]/2)*RES)
def area(r):
    s=0
    for i in range(len(r)):
        x1,y1=r[i]; x2,y2=r[(i+1)%len(r)]
        s+=x1*y2-x2*y1
    return abs(s)/2

def rdp(pts, eps):
    if len(pts) < 8: return pts
    def seg(i0,i1,acc):
        if i1 <= i0+1: return
        ax,ay=pts[i0]; bx,by=pts[i1]; dx,dy=bx-ax,by-ay; L2=dx*dx+dy*dy
        best,bi=-1,-1
        for i in range(i0+1,i1):
            px,py=pts[i]
            if L2==0: dd=math.hypot(px-ax,py-ay)
            else:
                t=max(0.0,min(1.0,((px-ax)*dx+(py-ay)*dy)/L2))
                dd=math.hypot(px-(ax+t*dx),py-(ay+t*dy))
            if dd>best: best,bi=dd,i
        if best>eps:
            seg(i0,bi,acc); acc.append(bi); seg(bi,i1,acc)
    acc=[0]; seg(0,len(pts)-1,acc); acc.append(len(pts)-1)
    return [pts[i] for i in sorted(set(acc))]

ll_rings=[]
for r in rings:
    ll=[to_ll(p) for p in r]
    ll_rings.append(ll)
ll_rings.sort(key=area, reverse=True)
print('top ring areas (deg2):', [round(area(r),3) for r in ll_rings[:8]], file=sys.stderr)
print('total land area (deg2):', round(sum(area(r) for r in ll_rings),2), file=sys.stderr)

EPS=0.0025
out=[]
for r in ll_rings:
    if area(r) < 0.0006: continue
    s = rdp(r, EPS)
    if len(s) >= 6:
        out.append([[round(x,3),round(y,3)] for x,y in s])
print('kept rings:', len(out), 'points:', sum(len(r) for r in out), file=sys.stderr)
json.dump(out, open('/tmp/geo/rings.json','w'))
