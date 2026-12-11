"""Camada estacionária explícita; não implementa LQR/LQI."""
import numpy as np

def equilibrio_otimo(A,B,C,r,pesos):
    n,m=B.shape; E=np.column_stack((A,B))
    H=np.column_stack((C,np.zeros((len(C),m))))
    _,s,Vt=np.linalg.svd(E,full_matrices=True)
    tol=max(E.shape)*np.finfo(float).eps*(s[0] if len(s) else 0.)
    N=Vt[np.sum(s>tol):].T
    w=np.sqrt(pesos); D=w[:,None]*(H@N); alvo=w*r
    eta=np.linalg.lstsq(D,alvo,rcond=None)[0] if N.shape[1] else np.empty(0)
    z=N@eta
    return z[:n],z[n:],H@z,E@z,.5*np.sum(pesos*(H@z-r)**2)

def mistura(F=100.,capA=55.,capB=65.,minimo=.22,maximo=.28,
            custos=(.2,.6),cenarios=((.10,.40),)):
    if F<=0 or min(capA,capB)<0 or minimo>maximo:
        raise ValueError('Parâmetros inválidos')
    lo,hi=max(0,F-capB),min(F,capA)
    for a,b in cenarios:
        d=a-b
        if abs(d)<1e-14:
            if not minimo<=b<=maximo: return None
            continue
        u,v=(F*(minimo-b)/d,F*(maximo-b)/d)
        lo=max(lo,min(u,v));hi=min(hi,max(u,v))
    if lo>hi+1e-10: return None
    qa=hi if custos[0]<custos[1] else lo; qb=F-qa
    return np.array([qa,qb]),float(custos[0]*qa+custos[1]*qb),(lo,hi)
