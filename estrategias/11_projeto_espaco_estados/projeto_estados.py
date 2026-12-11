"""Ackermann e integração RK4 explícitos — ENGF96."""
import numpy as np

def controlabilidade(A,B):
    return np.column_stack([np.linalg.matrix_power(A,k)@B for k in range(len(A))])
def observabilidade(A,C):
    return np.vstack([C@np.linalg.matrix_power(A,k) for k in range(len(A))])
def ackermann(A,B,polos):
    n=len(A); W=controlabilidade(A,B); I=np.eye(n)
    if B.shape!=(n,1) or len(polos)!=n or np.linalg.matrix_rank(W)!=n:
        raise ValueError('Ackermann requer uma entrada e controlabilidade plena')
    coef=np.real_if_close(np.poly(polos))
    if np.iscomplexobj(coef):
        raise ValueError('Polos complexos precisam de pares conjugados')
    phi=coef[0]*I
    for a in coef[1:]:
        phi=A@phi+a*I
    return (np.linalg.solve(W.T,I[-1])@phi)[None,:]
def rk4(f,z0,t):
    t=np.asarray(t); z=np.empty((len(t),len(z0))); z[0]=z0
    for k,dt in enumerate(np.diff(t)):
        x=z[k]; ti=t[k]
        a=f(ti,x); b=f(ti+dt/2,x+dt*a/2)
        c=f(ti+dt/2,x+dt*b/2); d=f(ti+dt,x+dt*c)
        z[k+1]=x+dt*(a+2*b+2*c+d)/6
    return z
A=np.array([[0.,1.,0.],[0.,0.,1.],[-1.,-5.,-6.]])
B=np.array([[0.],[0.],[1.]])
C=np.array([[1.,0.,0.]])
x0=np.ones(3); p=[-.1,-2,-.5]
def regulador(vel=1.,fatorA=1.,fatorB=1.,limite=np.inf,dt=.01):
    t=np.linspace(0,30,round(30/dt)+1); K=ackermann(A,B,np.array(p)*vel)
    def f(_,x):
        return fatorA*A@x+B[:,0]*fatorB*np.clip(-(K@x).item(),-limite,limite)
    x=rk4(f,x0,t); u=np.clip((-x@K.T).ravel(),-limite,limite)
    return t,x,u,K
pc=[-10.]*3
Kobs=ackermann(A,B,pc)
def observador(polo=-10.,fatorA=1.,fatorB=1.,ruido=0.,limite=np.inf,dt=.002):
    Ke=ackermann(A.T,C.T,[polo]*3).T; t=np.linspace(0,2,round(2/dt)+1)
    def f(t,z):
        x,xt=np.split(z,2); u=np.clip(-(Kobs@xt).item(),-limite,limite)
        y=(C@x).item()+ruido*np.sin(2*np.pi*7*t)
        return np.r_[fatorA*A@x+fatorB*B[:,0]*u,
                     A@xt+B[:,0]*u+Ke[:,0]*(y-(C@xt).item())]
    z=rk4(f,np.r_[x0,np.zeros(3)],t); x,xt=np.split(z,2,axis=1)
    u=np.clip((-xt@Kobs.T).ravel(),-limite,limite)
    return t,x,xt,u,Ke
m,M,g,l=1.,10.,9.8,.5
Ap=np.array([[0,0,1,0],[0,0,0,1],[0,-m*g/M,0,0],[0,(M+m)*g/(M*l),0,0]],float)
Bp=np.array([[0],[0],[1/M],[-1/(M*l)]],float); Cp=np.eye(4)[[0]]
def aumentar(A,B,C):
    n=len(A)
    return np.block([[A,np.zeros((n,1))],[-C,np.zeros((1,1))]]),np.vstack([B,[[0.]]])
Aa,Ba=aumentar(Ap,Bp,Cp)
pp=[-1+1j*np.sqrt(3),-1-1j*np.sqrt(3),-5,-5,-5]
Ks=ackermann(Aa,Ba,pp)
def servo(r=1.,fatorM=1.,limite=np.inf,dt=.005):
    t=np.linspace(0,10,round(10/dt)+1); Mp=M*fatorM
    Ar=Ap.copy(); Ar[2,1]=-m*g/Mp; Ar[3,1]=(Mp+m)*g/(Mp*l)
    Br=Bp.copy(); Br[2,0]=1/Mp; Br[3,0]=-1/(Mp*l)
    def f(_,z):
        x=z[:4]; u=np.clip(-(Ks@z).item(),-limite,limite)
        return np.r_[Ar@x+Br[:,0]*u,r-(Cp@x).item()]
    z=rk4(f,np.zeros(5),t); u=np.clip((-z@Ks.T).ravel(),-limite,limite)
    return t,z,u
