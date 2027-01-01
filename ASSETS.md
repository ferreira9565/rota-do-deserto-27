# Origem dos recursos

Só entram recursos de domínio público ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt)) ou feitos para este jogo. Estão guardados no projeto: nada é descarregado de outros sites enquanto se joga.

## Fotografia e fotogrametria: Poly Haven, CC0

[Poly Haven](https://polyhaven.com/license) publica tudo em CC0. O crédito não é obrigatório, mas é devido.

| Recurso | Autoria | Uso no jogo |
| --- | --- | --- |
| [Rocky Trail](https://polyhaven.com/a/rocky_trail) | Amal Kumar | `texturas/cor0`, `rel0`: pista de pedra solta |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers | `cor1`, `rel1`: rocha e encostas |
| [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) | Dario Barresi | `cor2`, `rel2`: areia com gravilha |
| [Sand 02](https://polyhaven.com/a/sand_02) | Charlotte Baglioni | `cor3`, `rel3`: areia solta |
| [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) | Rob Tuytel | `cor4`, `rel4`: solo seco |
| [Namaqualand Boulder 02](https://polyhaven.com/a/namaqualand_boulder_02) | Greg Zaal, Rico Cilliers | `models/cenario.glb`: penedos |
| [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03) | Jenelle van Heerden, Dario Barresi | penedos |
| [Namaqualand Boulder 05](https://polyhaven.com/a/namaqualand_boulder_05) | Jenelle van Heerden, Dario Barresi | penedos |
| [Namaqualand Stones 01](https://polyhaven.com/a/namaqualand_stones_01) | Greg Zaal, Jenelle van Heerden | pedras soltas |
| [Shrub 02](https://polyhaven.com/a/shrub_02) | Rico Cilliers | arbustos |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | ramos secos |

As texturas foram reduzidas, niveladas na cor e comprimidas em KTX2. Os modelos foram simplificados em vários níveis e comprimidos com Meshopt.

## Feitos para este jogo

| Recurso | Como |
| --- | --- |
| `models/ultimate/vehicle.glb` | Desenho original, modelado por Python no Blender (`ferramentas/modelo/`) |
| `texturas/po_a`, `po_b` | Nuvens de pó calculadas com luz de seis lados (`ferramentas/recursos.py`) |
| `marcas/*.svg` | Marcas inventadas: Kharif, Nortada, Tamarix, Xistral, Penedal, Alísio Lubrificantes, Duna+ Energia, Rota 27 Pneus e Maré Alta Café |
| Céu, sol e luz ambiente | Calculados no arranque por um modelo de atmosfera (`src/gfx/atmosphere.ts`). Não há HDRI |
| Terreno, sons e restantes veículos | Gerados por código |

Dois nomes do pedido inicial foram trocados: «Bravio» era quase igual a Bravia, antigo construtor português de camiões todo-o-terreno, e «Serrano» já é um carro de uma série de jogos conhecida. Uma pesquisa rápida na Web não encontrou marcas do setor com os outros nomes. Não substitui uma pesquisa de registo de marcas.

## Refazer os ficheiros

Precisa de Python com `bpy`, `numpy`, `scipy` e `pillow`, e de Node com `ktx2-encoder`, `sharp` e `@gltf-transform`. Não são precisos para jogar nem para compilar. O uso de cada guião está no topo do ficheiro.
