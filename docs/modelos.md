# Modelos de veículos

Se existir `public/models/<classe>/vehicle.glb`, o jogo usa-o. Por agora só se procura o do `ultimate`; as outras classes continuam com o modelo antigo, feito por código, até à fase 5.

## Kharif K1 (Ultimate)

Desenho original. Gera-se com:

```bash
python ferramentas/modelo/carro.py carro.glb
```

```bash
node ferramentas/glb.mjs carro.glb public/models/ultimate/vehicle.glb
```

São cerca de 220 mil triângulos montados, com rodas, interior e tripulação. Acima de 32 m da câmara os adversários usam `longe1` (24 mil) e acima de 110 m `longe2` (5 mil).

## Convenções

- Metros, escala 1. No GLB: **+X** direita, **+Y** cima, **−Z** frente. No Blender: +X direita, +Y frente, +Z cima.
- A origem é o centro do chassis, à altura do eixo das rodas em repouso. Eixos a ±1,5 m, rodas a ±0,98 m, raio 0,47 m.
- As cores de vértice (`COLOR_0`) guardam a oclusão ambiente. Só se usa o canal vermelho.
- O material é reconhecido pelo **nome**; cor e rugosidade vêm do código (`LOOK` em `src/vehicle/carModel.ts`). Nomes especiais: `pintura` (faixas da equipa, por posição), `decalque` (atlas de marcas 4 × 2, usa UV), `vidro` e `ecra_*`.

## Nós

| Nó | Origem e eixos | Quem o mexe |
| --- | --- | --- |
| `corpo`, `frente`, `capot`, `porta_e/d`, `gl_fe/fd/te/td`, `traseira`, `tejadilho`, `vidro_f`, `suplente0/1` | chassis | fixos; separados para os danos da fase 6 |
| `interior`, `bancos`, `piloto`, `navegador` | chassis | fixos |
| `piloto_cabeca` | chassis | escondida na vista interior |
| `ecra_dados`, `ecra_roadbook`, `ecra_nav` | chassis, UV 0–1 | recebem a imagem do jogo |
| `roda`, `roda_longe` | centro da roda, lado direito, eixo X | rotação e direção |
| `travao` | centro da roda, lado direito | direção |
| `braco_inf`, `braco_sup`, `semieixo`, `tirante` | articulação do chassis em 0, da roda em +X = 1 | esticados entre os dois pontos |
| `amort_corpo`, `mola` | topo em 0, para −Y | dois por roda, seguem o curso |
| `amort_haste` | base em 0, para +Y | dois por roda, seguem o curso |
| `volante` | cubo, roda em Z | direção |
| `mao` | aro na origem, mão direita (a esquerda é o espelho) | direção |
| `braco_cima`, `antebraco` | articulação em 0, +X = 1 | dois ossos entre ombro e pulso |
| `longe1`, `longe2` | chassis, sem rodas | trocados pela distância |

Os pontos de fixação da suspensão estão em `SUSP`, no mesmo ficheiro. Um nó em falta fica invisível, sem erro.
