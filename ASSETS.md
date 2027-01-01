# Origem dos recursos

Só entram recursos de domínio público ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt)), a letra dos menus, de licença aberta, e o que foi feito para este jogo. Estão guardados no projeto: nada é descarregado de outros sites enquanto se joga.

## Fotografia e fotogrametria: Poly Haven, CC0

[Poly Haven](https://polyhaven.com/license) publica tudo em CC0. O crédito não é obrigatório, mas é devido.

| Recurso | Autoria | Uso no jogo |
| --- | --- | --- |
| [Rocky Trail](https://polyhaven.com/a/rocky_trail) | Amal Kumar | `texturas/cor0`, `rel0`: pista de pedra solta |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers | `cor1`, `rel1`: rocha e encostas |
| [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) | Dario Barresi | `cor2`, `rel2`: areia com gravilha |
| [Sand 02](https://polyhaven.com/a/sand_02) | Charlotte Baglioni | `cor3`, `rel3`: areia solta |
| [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) | Rob Tuytel | `cor4`, `rel4`: solo seco |
| [Red Dirt Mud 01](https://polyhaven.com/a/red_dirt_mud_01) | Rob Tuytel | `cor5`, `rel5`: terra vermelha |
| [Rock Ground](https://polyhaven.com/a/rock_ground) | Rob Tuytel | `cor6`, `rel6`: pedra partida do Rekkam |
| [Gray Rocks](https://polyhaven.com/a/gray_rocks) | Dimitrios Savva | `cor7`, `rel7`: rocha escura |
| [Red Mud Stones](https://polyhaven.com/a/red_mud_stones) | Rob Tuytel | `cor8`, `rel8`: pista de terra vermelha com pedra |
| [Coast Sand 01](https://polyhaven.com/a/coast_sand_01) | Rob Tuytel | `cor9`, `rel9`: areia da praia |
| [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) | Rob Tuytel | `cor10`, `rel10`: chão de erva e folhas |
| [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni | `models/vegetacao.glb`: casca das árvores |
| [Namaqualand Boulder 02](https://polyhaven.com/a/namaqualand_boulder_02) | Greg Zaal, Rico Cilliers | `models/cenario.glb`: penedos |
| [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03) | Jenelle van Heerden, Dario Barresi | penedos |
| [Namaqualand Boulder 05](https://polyhaven.com/a/namaqualand_boulder_05) | Jenelle van Heerden, Dario Barresi | penedos |
| [Namaqualand Stones 01](https://polyhaven.com/a/namaqualand_stones_01) | Greg Zaal, Jenelle van Heerden | pedras soltas |
| [Shrub 02](https://polyhaven.com/a/shrub_02) | Rico Cilliers | arbustos |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | ramos secos |

As texturas foram reduzidas, niveladas na cor e comprimidas em KTX2. Os modelos foram simplificados em vários níveis e comprimidos com Meshopt.

## Letra: Saira, SIL Open Font License 1.1

[Saira e Saira Semi Condensed](https://github.com/Omnibus-Type/Saira), de Omnibus-Type, nos menus. Ficheiros e licença em `src/ui/fontes/`.

## Feitos para este jogo

| Recurso | Como |
| --- | --- |
| `models/<classe>/vehicle.glb` (seis) | Desenhos originais, modelados por Python no Blender (`ferramentas/modelo/`) |
| `models/vegetacao.glb` | Sobreiro, acácia, tamareira, esteva e moita, com folhas desenhadas de raiz, por Python no Blender (`ferramentas/vegetacao.py`). Só a casca é fotografia |
| `texturas/po_a`, `po_b` | Nuvens de pó calculadas com luz de seis lados (`ferramentas/recursos.py`) |
| `miniaturas/*.webp` | Os seis veículos, fotografados na oficina do jogo por `ferramentas/miniaturas.cjs` |
| `etapas/*.webp` | Imagens do próprio jogo, uma por especial, tiradas por `ferramentas/revisor.cjs` |
| `marcas/*.svg` | Marcas inventadas: Kharif, Nortada, Tamarix, Xistral, Penedal, Alísio Lubrificantes, Duna+ Energia, Rota 27 Pneus e Maré Alta Café |
| Céu, sol e luz ambiente | Calculados no arranque por um modelo de atmosfera (`src/gfx/atmosphere.ts`). Não há HDRI |
| Terreno, aldeias, mar e sons | Gerados por código |

Dois nomes do pedido inicial foram trocados: «Bravio» era quase igual a Bravia, antigo construtor português de camiões todo-o-terreno, e «Serrano» já é um carro de uma série de jogos conhecida. Uma pesquisa rápida na Web não encontrou marcas do setor com os outros nomes. Não substitui uma pesquisa de registo de marcas.

## Refazer os ficheiros

Precisa de Python com `bpy`, `numpy`, `scipy` e `pillow`, e de Node com `ktx2-encoder`, `sharp` e `@gltf-transform`. Não são precisos para jogar nem para compilar. O uso de cada guião está no topo do ficheiro.
