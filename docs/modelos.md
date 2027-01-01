# Modelos de veículos

Cada classe lê `public/models/<classe>/vehicle.glb` na primeira vez que é escolhida. Sem ficheiro, joga-se com um bloco das mesmas medidas. Para trocar um modelo, basta pôr outro GLB com os nós da tabela abaixo.

## Os seis

Desenhos originais, feitos por Python no Blender. Triângulos montados, com rodas, interior e tripulação:

| Classe | Modelo | Guião | Triângulos | GLB |
| --- | --- | --- | --- | --- |
| `ultimate` | Kharif K1 | `carro.py` | 217 mil | 2,1 MB |
| `stock` | Xistral Longo | `stock.py` | 215 mil | 2,0 MB |
| `challenger` | Nortada T3 | `challenger.py` | 182 mil | 1,8 MB |
| `ssv` | Alísio Lebre | `ssv.py` | 160 mil | 1,7 MB |
| `camiao` | Penedal P10 | `camiao.py` | 219 mil | 2,2 MB |
| `mota` | Tamarix 450 R | `mota.py` | 105 mil | 1,2 MB |

O Xistral Longo inspira-se nas proporções de um todo-o-terreno de cinco portas dos anos 90. Nome, emblema, letras e matrícula são inventados ou ficaram em branco.

Cada modelo tem dois níveis de longe: `longe1` (24 mil) e `longe2` (5 mil). As distâncias de troca estão em `src/vehicle/rigs.ts`.

```bash
python ferramentas/modelo/stock.py stock.glb
```

```bash
node ferramentas/glb.mjs stock.glb public/models/stock/vehicle.glb
```

| Ficheiro | O que faz |
| --- | --- |
| `base.py`, `chapa.py` | Ferramentas: tubos, tornos, painéis com folga, chapas curvas recortadas |
| `mecanica.py` | Roda, travão, braços, amortecedores e suplentes, à medida de cada classe |
| `cabina.py`, `membros.py` | Painel, bancos, tripulação, capacete e braços |
| `saida.py` | Decalques, oclusão, níveis de longe e exportação |
| `ver.py` | Previsão rápida. Com `RAPIDO=1` o guião salta a oclusão e os níveis |

## Convenções

- Metros, escala 1. No GLB: **+X** direita, **+Y** cima, **−Z** frente. No Blender: +X direita, +Y frente, +Z cima.
- A origem é o centro do chassis, à altura do eixo das rodas em repouso. Eixos, via e raio são os de `src/data/vehicles.ts`.
- As cores de vértice (`COLOR_0`) guardam a oclusão ambiente. Só se usa o canal vermelho.
- O material é reconhecido pelo **nome**; cor e rugosidade vêm do código (`LOOK` em `src/vehicle/skin.ts`) e a pintura de `src/vehicle/paints.ts`. Nomes especiais: `pintura` (faixas da equipa, por posição), `decalque` (atlas de marcas 4 × 2, usa UV), `vidro` e `ecra_*`.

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
| `eixo_f`, `eixo_t` | meio do eixo rígido | sobe e inclina com as duas rodas |
| `feixe` | fixação no quadro em 0, eixo a −Y = 1 | achata quando o eixo sobe |
| `volante` | cubo, roda em Z | direção |
| `mao` | aro na origem, mão direita (a esquerda é o espelho) | direção |
| `braco_cima`, `antebraco` | articulação em 0, +X = 1 | dois ossos entre ombro e pulso |
| `garfo`, `garfo_baixo` | eixos da mota | rodam na coluna de direção; o de baixo desliza com a roda |
| `balanca` | eixos da mota | roda no seu eixo com a roda de trás |
| `tronco`, `perna_cima`, `perna_baixo` | eixos da mota; pernas com a articulação em 0, à medida | peso do piloto, pés no chão |
| `longe1`, `longe2` | chassis, sem rodas | trocados pela distância |

Os pontos de fixação da suspensão, do volante e das escovas estão em `src/vehicle/rigs.ts`; os da mota em `bikeModel.ts`. Um nó em falta fica invisível, sem erro.
