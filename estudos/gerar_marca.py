"""Desenha o traço da marca CntrlBench e exporta os tamanhos do site."""

from pathlib import Path

from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parents[1]
ESCALA = 20
ORIGEM = (6, 44)
CURVAS = (
    ((15, 44), (16, 17), (27, 17)),
    ((37, 17), (32, 41), (43, 41)),
    ((49, 41), (51, 33), (58, 33)),
)
LARGURAS = (4.9, 8.4, 6.3, 4.6)


def desenhar():
    arte = Image.new("RGBA", (64 * ESCALA, 64 * ESCALA))
    desenho = ImageDraw.Draw(arte)
    inicio = ORIGEM
    for ((controle_a, controle_b, fim), largura_a, largura_b) in zip(CURVAS, LARGURAS, LARGURAS[1:]):
        for passo in range(121):
            t = passo / 120
            u = 1 - t
            x, y = (
                u**3 * a + 3 * u*u*t * b + 3 * u*t*t * c + t**3 * d
                for a, b, c, d in zip(inicio, controle_a, controle_b, fim)
            )
            fracao_largura = t*t * (3 - 2*t)
            raio = (largura_a + (largura_b - largura_a) * fracao_largura) / 2
            caixa = tuple(round(p * ESCALA) for p in (x-raio, y-raio, x+raio, y+raio))
            desenho.ellipse(caixa, fill="#0b3667")
        inicio = fim
    return arte


def main():
    arte = desenhar()
    for pasta in (RAIZ / "docs/marca", RAIZ / "toolbox-controle/site/marca"):
        for tamanho, nome in ((192, "cntrlbench.png"), (48, "cntrlbench-aba.png")):
            imagem = arte.resize((tamanho, tamanho), Image.Resampling.LANCZOS)
            imagem.save(pasta / nome, optimize=True)


if __name__ == "__main__":
    main()
