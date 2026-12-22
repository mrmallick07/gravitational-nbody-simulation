"""Run with the project's scientific Python environment to rebuild browser fixtures."""
import json
from pathlib import Path
import sys
import numpy as np

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1] / 'src'))
from nbody import initial_conditions as init, integrators, diagnostics
from nbody.gravity import acceleration
from nbody.constants import AU_G

def bodies(state):
    x,v,m=state
    return [dict(p=list(p),v=list(u),m=mass) for p,u,mass in zip(x,v,m)]

def padded(state):
    x,v,m=state
    return np.pad(x,((0,0),(0,3-x.shape[1]))),np.pad(v,((0,0),(0,3-v.shape[1]))),m

cases=[]
for name, state, g, eps, h in [
  ('circular',init.binary(),AU_G,0,1/512),
  ('elliptical',init.binary(e=.52),AU_G,0,.001),
  ('binary',init.binary(e=.15,peri=2.4,masses=(1.4,.98)),AU_G,0,.002),
  ('figure-eight',init.triple(),1.,0,.003),
  ('softened 3D',init.cluster(n=5),1.,.05,.001),
  ('planets',init.solar(),AU_G,0,1/8192)]:
    x,v,m=padded(state)
    def force(z):
        return acceleration(z,m,g,eps)
    reference={}
    for key,method in integrators.METHODS.items():
        y,u,a=x,v,None
        for _ in range(512):
            y,u,a=method(y,u,h,force,a)
        reference[key]=dict(p=y.tolist(),v=u.tolist(),
            E=diagnostics.energy(y,u,m,g,eps),L=diagnostics.angular(y,u,m).tolist())
    cases.append(dict(name=name,b=bodies((x,v,m)),G=g,eps=eps,h=h,acc=force(x).tolist(),reference=reference))
(here/'fixtures.json').write_text(json.dumps(cases,indent=1)+'\n')
(here.parent/'src'/'planets.json').write_text(json.dumps(bodies(init.solar()),indent=2)+'\n')
