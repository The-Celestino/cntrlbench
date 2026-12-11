import numpy as np
from scipy.optimize import lsq_linear

def matrizes_incrementais(A, B, C, p, m):
    if not 1 <= m <= p:
        raise ValueError('Requer 1 <= m <= p.')
    nx, nu = B.shape
    ny = C.shape[0]
    Aa = np.block([[A, B], [np.zeros((nu,nx)), np.eye(nu)]])
    Ba = np.vstack((B, np.eye(nu)))
    Ca = np.hstack((C, np.zeros((ny,nu))))
    psi = np.vstack([Ca @ np.linalg.matrix_power(Aa,k) for k in range(1,p+1)])
    theta = np.zeros((p*ny,m*nu))
    for i in range(p):
        for j in range(min(i+1,m)):
            theta[i*ny:(i+1)*ny,j*nu:(j+1)*nu] = Ca @ np.linalg.matrix_power(Aa,i-j) @ Ba
    return psi, theta

A = np.array([[.82,.08],[.03,.75]])
B = np.array([[.20,.04],[.05,.22]])
C = np.eye(2)
p, m = 15, 2
psi, theta = matrizes_incrementais(A,B,C,p,m)
assert psi.shape == (30,4) and theta.shape == (30,4)
rng = np.random.default_rng(2026)
for _ in range(30):
    x, u, du = rng.normal(size=2), rng.normal(size=2), rng.normal(size=(m,2))
    previsto = psi @ np.r_[x,u] + theta @ du.ravel()
    real = []
    for i in range(p):
        if i < m: u = u + du[i]
        x = A @ x + B @ u
        real.extend(C @ x)
    np.testing.assert_allclose(previsto,real,rtol=1e-11,atol=1e-11)

def ensaio_mpc(fator=1., ruido=0., p=15, m=2, peso=.2):
    # Otimiza comandos absolutos; depois de m, mantém o último comando.
    # A transformação triangular converte comandos em incrementos.
    psi, theta = matrizes_incrementais(A,B,C,p,m)
    D = np.kron(np.eye(m)-np.eye(m,k=-1),np.eye(2))
    T = theta @ D
    W = np.vstack((T,np.sqrt(peso)*D))
    x = np.zeros(2); u = np.zeros(2); ys=[]; us=[]; refs=[]
    rng = np.random.default_rng(42)
    for k in range(100):
        r = np.array([.7,-.4]) if k>=10 else np.zeros(2)
        medida = x + rng.normal(0,ruido,2)
        v = np.r_[u,np.zeros(2*(m-1))]
        livre = psi @ np.r_[medida,u] - theta @ v
        alvo = np.r_[np.tile(r,p)-livre,np.sqrt(peso)*v]
        sol = lsq_linear(W,alvo,bounds=(-1.,1.))
        assert sol.success
        u = sol.x[:2]
        x = A @ x + fator*B @ u + (np.array([.03,-.02]) if k>=50 else 0.)
        ys.append(x.copy()); us.append(u.copy()); refs.append(r)
    y,u,r = map(np.asarray,(ys,us,refs))
    assert np.isfinite(y).all() and np.isfinite(u).all()
    assert np.max(np.abs(u)) <= 1+1e-8
    return np.abs(y-r).sum(axis=0), np.abs(np.diff(u,axis=0)).sum(axis=0)

for fator,ruido,p,m in [(1.,0.,15,2),(.8,0.,15,2),(1.2,.02,15,2),(1.,0.,5,1),(1.,0.,25,4)]:
    iae,tv=ensaio_mpc(fator,ruido,p,m)
    print(fator,ruido,p,m,iae,tv)
print('30 previsões equivalentes; 5 cenários com restrições verificadas.')
