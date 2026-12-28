"""Assemble the true coastline from the national outline.

Segments whose outward offset lands in a neighbouring country are borders;
the rest are coastline. The mainland coast is one continuous curve from
Gujarat, round Kanyakumari, to the Bengal delta, so the surviving runs are
chained into a single polyline.
"""
import json, math

rings = json.load(open('/tmp/geo/rings.json'))
main = rings[0]

# Generous neighbour blocks: only used to tell "border" from "coast".
NEIGH = [
 [[60,22],[70,22],[72,23],[75,23],[78,35],[76,38],[60,38]],      # Pakistan / Afghanistan
 [[80,26.0],[88.5,26.0],[88.5,30.6],[80,30.6]],                  # Nepal
 [[88.5,26.0],[92.5,26.0],[92.5,28.8],[88.5,28.8]],              # Bhutan
 [[76,29.0],[101,29.0],[101,47],[76,47]],                        # Tibet / China
 [[87.5,20.0],[93.5,20.0],[93.5,26.6],[87.5,26.6]],              # Bangladesh
 [[91.5,18.0],[102,18.0],[102,29.0],[91.5,29.0]],                # Myanmar
]

def pip(poly, x, y):
    c = False; n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i+1) % n]
        if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1)+x1: c = not c
    return c

def signed_area(r):
    return sum(r[i][0]*r[(i+1)%len(r)][1]-r[(i+1)%len(r)][0]*r[i][1] for i in range(len(r)))/2

ccw = signed_area(main) > 0

def outward(a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1
    return (dy/L, -dx/L) if ccw else (-dy/L, dx/L)

OFF = 0.09
coast = []
for i in range(len(main)):
    a = main[i]; b = main[(i+1) % len(main)]
    mx, my = (a[0]+b[0])/2, (a[1]+b[1])/2
    nx, ny = outward(a, b)
    if not any(pip(p, mx+nx*OFF, my+ny*OFF) for p in NEIGH):
        coast.append((mx, my))

runs, cur = [], [coast[0]]
for p in coast[1:]:
    if math.hypot(p[0]-cur[-1][0], p[1]-cur[-1][1]) > 0.35:
        runs.append(cur); cur = [p]
    else:
        cur.append(p)
runs.append(cur)

# The real coast is tropical; Himalayan border segments are not.
runs = [r for r in runs if sum(p[1] for p in r)/len(r) < 25.5 and len(r) > 40]
runs.sort(key=len, reverse=True)
print('coastal runs kept:', [len(r) for r in runs])

# chain them: repeatedly attach whichever run endpoint is nearest the chain end
chain = list(runs[0])
rest = runs[1:]
while rest:
    best, bi, flip = None, -1, False
    for i, r in enumerate(rest):
        for f in (False, True):
            p = r[0] if not f else r[-1]
            d = math.hypot(p[0]-chain[-1][0], p[1]-chain[-1][1])
            if best is None or d < best:
                best, bi, flip = d, i, f
    r = rest.pop(bi)
    chain.extend(reversed(r) if flip else r)

def rdp(pts, eps):
    if len(pts) < 8: return pts
    def seg(i0, i1, acc):
        if i1 <= i0+1: return
        ax, ay = pts[i0]; bx, by = pts[i1]; dx, dy = bx-ax, by-ay; L2 = dx*dx+dy*dy
        best, bi = -1, -1
        for i in range(i0+1, i1):
            px, py = pts[i]
            if L2 == 0: dd = math.hypot(px-ax, py-ay)
            else:
                t = max(0., min(1., ((px-ax)*dx+(py-ay)*dy)/L2))
                dd = math.hypot(px-(ax+t*dx), py-(ay+t*dy))
            if dd > best: best, bi = dd, i
        if best > eps:
            seg(i0, bi, acc); acc.append(bi); seg(bi, i1, acc)
    acc = [0]; seg(0, len(pts)-1, acc); acc.append(len(pts)-1)
    return [pts[i] for i in sorted(set(acc))]

co = rdp(chain, 0.004)
print('coastline points:', len(co))
print('  from', tuple(round(v,2) for v in co[0]), 'to', tuple(round(v,2) for v in co[-1]))

def dist_km(lon, lat):
    best = 1e9
    for i in range(len(co)-1):
        ax, ay = co[i]; bx, by = co[i+1]
        dx, dy = bx-ax, by-ay; L2 = dx*dx+dy*dy
        t = 0 if L2 == 0 else max(0., min(1., ((lon-ax)*dx+(lat-ay)*dy)/L2))
        best = min(best, math.hypot(lon-(ax+t*dx), lat-(ay+t*dy)))
    return best*111.0

print()
ok = 0; tot = 0
for n, lo, la, real in [('Mumbai',72.834,18.922,5),('Chennai',80.270,13.082,6),('Kolkata',88.363,22.572,140),
                        ('Kochi',76.267,9.931,3),('Visakhapatnam',83.301,17.686,2),('Surat',72.831,21.170,15),
                        ('Panaji',73.827,15.490,3),('Puri',85.830,19.810,1),('Mangaluru',74.843,12.914,2),
                        ('Rameswaram',79.310,9.280,1),('Paradip',86.610,20.320,1),('Porbandar',69.620,21.160,1),
                        ('Agra',78.010,27.180,600),('Delhi',77.209,28.614,700),('Bhopal',77.412,23.259,400),
                        ('Darjeeling',88.263,27.036,350),('Nagpur',79.088,21.146,500),('Jaipur',75.787,26.912,500),
                        ('Hyderabad',78.474,17.361,350),('Bengaluru',77.594,12.971,120)]:
    d = dist_km(lo, la); tot += 1
    err = abs(d-real)
    if err < max(60, real*0.6): ok += 1
    print(f'  {n:14s} {d:7.0f} km  (real ~{real})  {"ok" if err < max(60, real*0.6) else "BAD"}')
print(f'\n{ok}/{tot} within tolerance')
json.dump([[round(x,3),round(y,3)] for x,y in co], open('/tmp/geo/coast.json','w'))
