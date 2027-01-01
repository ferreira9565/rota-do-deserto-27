# Gráficos: troço de referência (fase 3)

Etapa 5, dos 1,8 aos 3,8 km: gravilha e depois dunas, com o Ultimate. Antes e depois nos mesmos pontos em `docs/capturas/fase-3/comparacao.jpg`. As outras regiões estão na secção da fase 4, mais abaixo. Os outros veículos ficam para a fase 5.

## O que mudou

- **Desenho:** `WebGPURenderer` do three.js 0.188 com materiais TSL. Sem WebGPU, ou se a placa perder o dispositivo, passa a WebGL 2.
- **Luz:** um modelo de atmosfera dá o céu, a cor do sol, a luz ambiente e a neblina ao longe. Sombras em três cascatas, oclusão ambiente, exposição automática e curva AgX.
- **Chão:** cinco camadas fotográficas misturadas por altura e inclinação, rocha com projeção tripla, sem repetição à vista, ondulação do vento. Junto ao carro a malha tem 12,5 cm e os sulcos têm relevo.
- **Dunas:** em crescente, com crista viva, face de escorregamento direita e dunas secundárias.
- **Pó:** nuvens iluminadas de seis lados, ordenadas, levadas pelo vento e suaves contra o chão.
- **Carro:** ver `docs/modelos.md`. Suspensão, direção, volante, braços e mãos seguem a física.
- **Câmara:** focal mais comprida e mais afastada. O tremor vem do chassis e a cabeça tem inércia.

## Os cinco piores defeitos encontrados, e a correção

1. **O carro e o painel ficavam desfocados em andamento.** O pó transparente escrevia a sua velocidade por cima da do carro. Deixou de escrever nesse canal.
2. **A cabeça do piloto tremia até 10 píxeis por fotograma.** Passou a ter dois filtros seguidos.
3. **Linhas e quadrados no pó.** Vinham de um arredondamento na escolha do desenho e da orla de cada nuvem.
4. **A pista quase não se via na gravilha**, o que prejudicava a navegação. Ganhou contraste.
5. **Mais de mil chamadas de desenho só por causa do carro.** As peças fixas juntaram-se e os materiais simples passaram a um só.

## Segunda afinação

- A oclusão ambiente de ecrã deixou de se aplicar aos veículos, que já a trazem calculada. Acabou o grão escuro no capô, no interior e na traseira vista através do pó.
- Limpa-vidros parado em baixo, fora da vista. Espumas da célula com pontas redondas e cintas.
- Espelhos virados para o piloto: mostram o céu e o horizonte atrás, mas não os outros carros.
- Na vista interior do Ultimate, a velocidade e o CAP só aparecem no painel do próprio carro. O aviso de zona limitada continua no ecrã.
- Logótipos escuros com chapa clara por trás.

## Medidas

Máquina: contentor na nuvem com 4 vCPU Xeon a 2,6 GHz e **sem placa gráfica**. Tudo foi desenhado por software, por isso não há aqui valores de imagens por segundo.

| Qualidade | Chamadas | Triângulos |
| --- | --- | --- |
| Baixa | cerca de 200 | 1,1 milhões |
| Média | 360 a 400 | 1,6 a 4,4 milhões |
| Alta | 300 a 400 | 1,5 a 4,4 milhões |

Memória de texturas na Alta a 1280 × 720: cerca de 200 MB. Simulação: 0,2 a 0,4 ms por passo. Descarga inicial: 29 MB. Os valores de cada ponto estão em `docs/capturas/fase-3/medidas.json`.

## O que ficou aquém ou por verificar

- As imagens por segundo numa placa a sério, incluindo o alvo de 60 fps.
- O WebGPU só foi testado em software e com um ecrã simulado, a 640 × 360. A imagem foi igual à do WebGL 2.
- O carro montado tem cerca de 217 mil triângulos com rodas, interior e tripulação.
- Os retrovisores não mostram adversários nem o pó.
- O nível Ultra, a resolução dinâmica mais fina, os vidros partidos e os painéis soltos ficam para a fase 6.
- O carregamento tem barra de progresso, mas é feito todo no arranque.

# Gráficos: restantes regiões (fase 4)

Antes e depois nos mesmos pontos em `docs/capturas/fase-4/comparacao.jpg`.

## O que mudou

| Região | Chão | Vegetação e cenário |
| --- | --- | --- |
| Algarve | Terra vermelha, com manchas de erva e xisto | Sobreiros com o tronco descortiçado, estevas em flor, moitas. Casas caiadas com telha, soco e molduras de cor. Ribeiros barrentos |
| Rekkam | Pedra partida escura e rocha cinzenta | Sem árvores: só ervas e matos secos, muita pedra |
| Merzouga | Areia alaranjada | Acácias isoladas. A Gara Medouar mostra as camadas de sedimento |
| Saara e Chegaga | As camadas do troço de referência | Acácias e, junto às aldeias, tamareiras |
| Plage Blanche | Areia de praia, molhada junto ao mar | Atlântico com rebentação e espuma. A neblina marítima aumenta ao aproximar da costa |
| Marraquexe | Terra rosada | Palmeiral e Alto Atlas com neve ao fundo |

- **Plantas:** modelos originais com três níveis de detalhe. Ao longe passam a uma imagem de si próprias. As folhas deixam passar a luz do sol e a sombra tem o recorte das folhas.
- **Aldeias:** geometria única por aldeia, com janelas e portas recuadas e uma torre. No sul são de taipa, com vigas à vista e merlões.
- **Chão por região:** cada região usa cinco de onze texturas e só descarrega as suas.
- **Física:** acácias e palmeiras novas têm colisão e ficam afastadas da pista. O percurso, o roadbook e as superfícies não mudaram.

## Os cinco piores defeitos encontrados, e a correção

1. **Folhas brancas contra o sol.** As folhas viradas para trás refletiam o céu como vidro. A normal passou a nunca ficar de costas e o brilho baixou.
2. **Sombras das árvores em blocos maciços.** A sombra ignorava o recorte das folhas.
3. **Mar sem ondas e praia quase preta.** A malha da rebentação estava virada ao contrário, e a areia molhada era escura de mais.
4. **Manchas roxas junto aos ribeiros e água azul.** O chão molhado refletia demasiado céu. A água passou a barrenta.
5. **Falta de pedras para um dos lados e triângulos a mais no Rekkam.** As pedras passaram a ser colocadas de perto para longe, e os penedos distantes deixaram de lançar sombra.

## Medidas

Mesma máquina da fase 3: 4 vCPU Xeon a 2,6 GHz, **sem placa gráfica**. Qualidade alta a 1280 × 720. Valores de cada ponto em `docs/capturas/fase-4/medidas.json`.

| Região | Chamadas, antes e depois | Triângulos, antes e depois | Texturas |
| --- | --- | --- | --- |
| Algarve | 396 → 441 | 5,1 → 4,1 milhões | 221 MB |
| Rekkam | 390 → 402 | 5,9 → 5,1 milhões | 221 MB |
| Merzouga | 370 → 362 | 1,7 → 1,7 milhões | 222 MB |
| Saara | 417 → 441 | 2,9 → 2,4 milhões | 221 MB |
| Plage Blanche | 371 → 376 | 1,9 → 1,8 milhões | 222 MB |
| Marraquexe | 347 → 379 | 5,0 → 3,6 milhões | 220 MB |

Simulação: 0,2 a 0,5 ms por passo.

## O que ficou aquém ou por verificar

- As imagens por segundo numa placa a sério continuam por medir. Os triângulos ainda são muitos para uma placa modesta: a fase 6 trata disso.
- O WebGPU foi testado em software no Prólogo e na Plage Blanche, a 640 × 360. As outras regiões só em WebGL 2.
- Ao longe, as árvores são imagens planas e a passagem entre níveis nota-se se se olhar com atenção.
- As casas não têm interior e repetem poucas formas. Não há pessoas nem animais.
- As ondas são um efeito visual: não há física do mar.

# Gráficos: veículos (fase 5)

Cada classe tem agora o seu modelo, com interior, tripulação e peças que seguem a física. A lista e os nós estão em `docs/modelos.md`. Capturas lado a lado em `docs/capturas/fase-5/`, sempre na etapa 5, metro 2300.

## O que mudou

- **Stock:** redesenhado a partir de fotografias de um todo-o-terreno de cinco portas dos anos 90. Entrada de ar pequena e descentrada no capô, para-choques da cor do carro com proteção integrada, luzes de canto claras a dar a volta, farolins altos com grelha, tejadilho com aba, suplente com capa na porta de trás e jantes pretas. As fotografias não estão no projeto.
- **Camião:** cabina avançada, três tripulantes, lona sobre arcos e eixos rígidos com molas de lâminas que se veem trabalhar.
- **Challenger e SSV:** chassis tubular, suspensão à vista e guarda-lamas soltos do casco.
- **Mota:** forqueta e balança com curso. O piloto desloca o corpo, põe-se de pé nos saltos e apoia o pé ao parar.
- **Pintura por classe**, com três variantes que saem do número do carro. As marcas são todas inventadas.
- Cada modelo só é lido quando a classe é escolhida.

## Os cinco piores defeitos encontrados, e a correção

1. **Stock com a silhueta errada.** O habitáculo era alto demais e o para-choques era preto. Desceu 5,5 % e o para-choques passou à cor do carro.
2. **Mãos fora do volante no SSV e no Stock.** As peças do piloto eram deslocadas duas vezes ao gerar o modelo.
3. **Navegação fora da vista.** No camião e no Stock o roadbook saía pela direita do ecrã, e na mota ficava por baixo. Nos dois primeiros foi para junto do condutor. Na mota, o olhar baixa um pouco e os mostradores subiram para não tapar o roadbook.
4. **Luz de canto do Stock a furar o guarda-lamas**, e chapa com vincos à volta. O guarda-lamas ganhou o recorte certo e uma curva contínua.
5. **Camião com faróis apagados e sem marcas à frente e atrás.** As óticas estavam dentro da caixa e os decalques não chegavam à chapa.

Também corrigido: pintura com ruído nas chapas planas (divisão por zero no desenho das riscas) e, no menu, um modelo que chegava tarde e aparecia fora do sítio.

## Medidas

Mesma máquina: 4 vCPU Xeon a 2,6 GHz, **sem placa gráfica**. WebGL 2 em software, qualidade alta, 1280 × 720. Não servem para prever imagens por segundo.

| Classe | Triângulos do veículo | Chamadas do veículo | Triângulos da imagem |
| --- | --- | --- | --- |
| Stock | 205 mil | 45 | 3,3 milhões |
| Challenger | 173 mil | 52 | 3,1 milhões |
| SSV | 150 mil | 51 | 3,1 milhões |
| Camião | 205 mil | 46 | 3,3 milhões |
| Mota | 88 mil | 27 | 2,9 milhões |

## O que ficou aquém ou por verificar

- As imagens por segundo numa placa a sério continuam por medir.
- O WebGPU foi visto em software com o Stock e a mota, a 640 × 360. Os outros veículos só em WebGL 2.
- Os modelos montados passam dos 150 mil triângulos do pedido, porque a conta inclui rodas, interior e tripulação. De longe trocam para 24 mil e 5 mil.
- O Stock lembra o carro das fotografias, mas não é uma réplica: foi modelado a olho, sem medidas da carroçaria.
- O fato e as botas do piloto são lisos, sem dobras nem costuras.
- Os vidros não têm vibração, riscos nem reflexos do interior.

---

# Gráficos: imagem de rali (fase 6)

O objetivo foi trocar a imagem calma e lavada por uma de reportagem de ralis: câmara baixa e perto, pista marcada, cascalho a voar, cor contida e quase nada escrito no ecrã. Capturas nos mesmos pontos em `docs/capturas/fase-6/`, antes à esquerda e depois à direita. `etapas.jpg` junta as 13 especiais e `menus.jpg` os menus.

## O que mudou

- **Pista com leitura:** trilhos batidos e claros, cascalho solto entre eles e um cordão em cada borda. É só luz e cor; a malha da física não mudou.
- **Bermas:** mais pedras e erva seca até 26 m da pista.
- **Câmara:** mais perto, mais baixa e mais aberta com a velocidade.
- **Arrasto de movimento:** passou a funcionar em toda a imagem (ver defeito 1).
- **Pó e pedras:** cerca de três vezes mais pedras projetadas e pó mais duradouro, mas aberto à volta do carro.
- **Revelação:** negros fundos, contraste forte, cor viva mas contida, cantos um pouco escuros, nitidez e grão de sensor. O cursor **Cor e contraste**, nas Opções, vai de quase neutro a muito vivo.
- **Brilhos:** o pó fino deixou de tapar o verniz, que ficou mais polido; as cores escuras passaram a metalizadas; jantes, metais, faróis e vidros refletem mais. O reflexo ganhou linha de horizonte e manchas de chão, que é o que dá desenho à chapa.
- **Uma etapa, um ar:** chão, pedra, nuvens e poeira próprios em cada especial do Saara (`STAGE` em `src/world/palette.ts`), claridade e calor da imagem por região, e o Alto Atlas só do lado sul.
- **Costa:** a linha de água e o pé da falésia acompanham a pista na etapa 11.
- **Aldeias de taipa:** fiadas, furos das traves e reboco caído às manchas, em bege rosado.
- **Carro sujo desde a partida**, mais nas embaladeiras, atrás das rodas e na traseira.
- **Luz de princípio e fim de dia:** o rumo do sol continua a ser o da etapa, mas a altura fica entre 14° e 22°. Nuvens baixas com base carregada e bordos acesos, mais no Algarve e no Rekkam, poucas no deserto.
- **Erva que fecha os campos** (`src/world/meadow.ts`): molhos de lâminas semeados aos poucos em volta da câmara, a ondular ao vento e a acender em contraluz. Só onde existe mesmo: Algarve, estepe de alfa do Rekkam e planície de Marraquexe. No Saara há tufos ralos.
- **Afloramentos:** penedos grandes encostados uns aos outros, com colisão e sempre afastados da pista.
- **Lama:** salpicos em baixo, atrás e à volta das rodas, a desfazerem-se com a distância.
- **Indicações:** refeitas à maneira da transmissão de uma prova. Em cima ao centro, distância à próxima nota, bússola e rumo; por baixo, as duas notas seguintes em pictogramas. À esquerda, a barra da etapa com os waypoints. À direita, tempo e classificação ao ritmo atual. Em baixo ao centro, o painel do carro: distâncias, velocidade, mudança, rotação, travão e gás, avarias, temperatura e pneus. Uma baliza marca o waypoint na paisagem, com a mesma regra de distância da antiga seta. O roadbook em papel continua no interior dos carros, e no ecrã com a tecla B ou nas Opções. O tamanho segue o do ecrã, e em ecrãs muito largos tudo se aproxima do centro.
- **Menus:** o jogo abre numa oficina em 3D (`src/game/garage.ts`), com cena e luz próprias: lâmpadas de teto, portão aberto para as dunas, pneus, ferramenta e marcas no chão. O veículo escolhido fica ao centro e roda ao arrastar. Lista à esquerda, ficha à direita, faixa de veículos em baixo e, no cabeçalho, o rali em curso com posição e tempo. O bivouac passa-se na mesma oficina, com o carro tão sujo quanto gasto. O arranque deixou de preparar uma etapa só para servir de fundo.
- **Revisor:** `ferramentas/revisor.cjs` tira duas imagens por especial e reprova as que saem dos limites de luz, cor, triângulos ou arrumação das indicações. O limite de saturação, 0,62, é o valor mais alto medido nas imagens de referência. O juízo sobre a paisagem é de um agente à parte, `.claude/agents/revisor-etapas.md`.
- **Comandos no ecrã:** volante contínuo à esquerda, pedais e travão de mão à direita, pausa e câmara no canto. Pressão, reparar e recuperar só aparecem quando servem.
- **Danos à vista:** a chapa amolga do lado da pancada. Capô, portas e guarda-lamas ganham folga, abanam e caem na pista. Com o motor castigado sai vapor e depois fumo.

## Os cinco piores defeitos encontrados, e a correção

O primeiro apareceu ao fazer a ferramenta; os outros quatro são do revisor independente, que abriu as 26 imagens das 13 especiais.

1. **As capturas não mostravam o que se vê a jogar.** A ferramenta parava o relógio do browser e o fotómetro nunca media: as etapas do Saara saíam claras e lavadas. Corrigido na ferramenta. As imagens "antes" desta fase foram feitas com essa falha.
2. **Palas a tapar as rodas de trás, da cor do chão.** Pareciam caixas. Encurtadas no Xistral e no Kharif, e a borracha segura menos pó. A lama deixou de ter bordo recortado.
3. **Baliza fora do sítio.** Para não tapar as notas, descia e assentava no carro. Agora o pé fica sempre no waypoint e é a haste que encurta.
4. **Pista com aspeto de veio de madeira.** Os riscos eram contínuos, fortes e em ziguezague. Ficaram mais fracos, aos bocados e com curvas largas.
5. **Etapas do Saara todas iguais, e uma Plage Blanche sem mar à vista.** Cada etapa da 7 à 11 tem agora chão, pedra, nuvens e ar próprios, e a claridade é pedida por região. Na 11, a linha de água acompanha a pista a uns 40 m e a falésia fica do outro lado.

Também corrigido, da mesma revisão: palmeiras no Rekkam, estevas em flor em janeiro, sol desenhado por cima das nuvens, pedrinhas claras no céu, folhas negras em contraluz, casas de taipa lisas e cor de laranja, os rivais empilhados no ponto zero do mapa até à partida, neve fora do Alto Atlas, terra de Marraquexe demasiado vermelha e números colados na barra da etapa.

## Revisão das etapas

`ferramentas/revisor.cjs` mede; o agente `revisor-etapas` olha. Duas imagens por especial, 960 × 540, qualidade alta. Na primeira leitura houve 1 aprovada, 10 com reservas e 2 reprovadas. Na segunda, depois das correções:

| Etapa | Medidas | Olhar | O que ainda se nota |
| --- | --- | --- | --- |
| P | passa | aprovada | não há alfarrobeiras |
| 1 | passa | aprovada | copa escura em contraluz |
| 2 | passa | aprovada | algumas pedras claras de mais |
| 3 | passa | aprovada | riscos escuros na pista, em baixo |
| 4 | passa | com reservas | a mesa tem perfil redondo, sem escarpa |
| 5 | passa | aprovada | |
| 6 | passa | aprovada | |
| 7 | passa | com reservas | pouca pedra solta para hamada |
| 8 | passa | com reservas | segunda metade vazia, parecida com a 7 |
| 9 | passa | com reservas | areia lisa, pouco relevo |
| 10 | passa | aprovada | moita quase negra |
| 11 | passa | com reservas | falta areia molhada a brilhar |
| 12 | passa | com reservas | neve do Atlas às manchas |

Depois desta segunda leitura ainda se mexeu na 1, 4, 7, 8, 9, 11 e 12: pedra solta, chão mais claro, sol de lado na 9, neve com sombra azulada e areia de Merzouga menos vermelha. Voltaram a passar nas medidas, mas o agente não as voltou a julgar.

## Desempenho

- **Resolução dinâmica** (`src/gfx/pacer.ts`): desce até 60 % por degraus quando o fotograma passa dos 19 ms, e sobe com cautela. Só no fim baixa a qualidade. Testada com uma placa simulada (`tests/pacer.test.ts`).
- **Cenário cortado por sector:** para lá de 70 m, só se desenha o que está à frente da câmara.

Mesma máquina das outras fases: 4 vCPU, **sem placa gráfica**, WebGL 2 em software, qualidade alta, 1280 × 720. As contas incluem sombras e passos de ecrã; antes → depois.

| Ponto | Milhões de triângulos | Chamadas de desenho |
| --- | --- | --- |
| gravilha | 3,3 → 3,4 | 406 → 497 |
| algarve | 4,1 → 4,9 | 443 → 535 |
| rekkam | 5,1 → 5,6 | 404 → 498 |
| dunas | 1,9 → 1,9 | 380 → 467 |
| merzouga | 1,7 → 1,7 | 362 → 444 |
| marraquexe | 3,6 → 3,8 | 382 → 471 |
| prologo | 4,2 → 5,1 | 446 → 552 |
| agua | 3,9 → 4,4 | 424 → 526 |
| interior | 3,4 → 3,4 | 418 → 490 |
| carro-gravilha | 3,3 → 4,1 | 402 → 484 |

As chamadas subiram porque capô, portas e guarda-lamas passaram a ser peças separadas e há mais tipos de erva e rocha. Os triângulos subiram onde há erva a fechar o campo: prólogo, Algarve, Rekkam e Marraquexe. No deserto aberto ficaram iguais. A oficina leva cerca de 0,46 milhões de triângulos e 156 chamadas.

## O que ficou aquém ou por verificar

- **60 fps a 1080p não foi confirmado.** Não há placa gráfica nesta máquina. Os pontos com erva são os mais pesados; a resolução dinâmica deve compensar, mas só foi testada com uma placa simulada.
- **Comparado com um jogo comercial de ralis:** a luz, o enquadramento, o pó e as indicações estão perto. A distância está na vegetação, feita de poucos modelos repetidos, no pormenor das rochas e dos edifícios vistos de perto, e na falta de público e fitas.
- As peças caídas ficam no chão, mas o carro passa por elas sem lhes tocar. A mota não perde peças.
- Os trilhos e as bermas da pista não se sentem na suspensão.
- Há contornos serrilhados no carro nas capturas. A ferramenta só desenha 12 fotogramas; falta ver com o jogo a correr.

# Gráficos: recursos digitalizados (fase 7)

A distância que faltava estava em quatro sítios: plantas desenhadas à mão, chão liso, casas pintadas por fórmula e encostas de terra sem rocha. Os quatro passaram a partir de fotografias e digitalizações CC0 (lista em `ASSETS.md`), mantendo o percurso, o roadbook e a paisagem de cada região.

## O que mudou

- **Árvores e matos:** sobreiros, acácias, aroeiras e espinheiros vêm de plantas digitalizadas. `ferramentas/arvores.py` fica com o tronco e os ramos grossos, junta as folhas em molhos e fotografa cada molho com cor, recorte e relevo. Três níveis: inteira até 48 m, reduzida até 140 m, fotografia de si própria daí para a frente. A tamareira continua a ser a nossa.
- **Chão com fundo:** em qualidade alta, até 15 m do carro, desce-se pelo relevo da fotografia ao longo do olhar e procura-se quem faça sombra. As pedras tapam o que está atrás. Calcula-se uma vez por ponto, para a camada que manda ali. É só imagem: a malha da física não mudou.
- **Falésias e paredes de rocha:** três rochas digitalizadas encostadas às encostas com mais de 27°, só onde o terreno as ampara. Aparecem sobretudo no Rekkam, na mesa da etapa 4 e nas etapas 10 e 11.
- **Casas:** reboco, pedra e telha fotografados. As de taipa ganharam cimo gasto e irregular, casota de escada no terraço, goteiras e mantas a secar.
- **Pó:** mais denso e mais duradouro, e faz sombra no chão.

## Medidas

Mesma máquina: 4 vCPU, **sem placa gráfica**, WebGL 2 em software, qualidade alta. No Algarve, parado junto às árvores (etapa 1, 40 %), a imagem passou de 4,9 para 5,8 milhões de triângulos antes de aligeirar as pedras e os penedos ao longe. Depois disso, `ferramentas/revisor.cjs` passou pelas 13 etapas, com duas imagens por etapa, e todas ficaram dentro dos limites:

| Etapa | Milhões de triângulos | Chamadas de desenho |
| --- | --- | --- |
| P | 5,3 e 5,1 | 532 e 537 |
| 1 | 5,0 e 5,4 | 536 e 524 |
| 2 | 4,7 e 5,2 | 472 e 489 |
| 3 | 3,9 e 5,6 | 490 e 488 |
| 4 | 1,4 e 3,9 | 435 e 490 |
| 5 | 3,1 e 1,5 | 505 e 461 |
| 6 | 1,6 e 3,1 | 420 e 494 |
| 7 | 3,7 e 3,6 | 488 e 475 |
| 8 | 2,1 e 2,7 | 458 e 496 |
| 9 | 1,7 e 1,7 | 474 e 476 |
| 10 | 1,9 e 3,3 | 448 e 518 |
| 11 | 2,2 e 2,5 | 497 e 497 |
| 12 | 4,0 e 4,2 | 479 e 498 |

Vistas as 26 imagens, um defeito: no deserto as moitas eram escuras, verdes e em forma de vaso. Passaram a baixas, redondas e acinzentadas. Foram confirmadas nas etapas 10 e 11; o revisor não voltou a correr depois disso, nem o agente que julga a paisagem.

O jogo compilado passou de 58 para 79 MB. Cada jogador descarrega no arranque mais cerca de 15 MB (vegetação e rochas); o chão e as paredes vêm com a etapa.

## O que ficou aquém ou por verificar

- **Fluidez numa placa gráfica a sério não foi medida.** O relevo do chão e a sombra do pó são os custos novos; a qualidade média não tem o primeiro.
- As falésias não têm colisão: ficam a mais de 16 m da pista, em encostas que os carros não sobem.
- Algumas pontas de rocha ainda se veem soltas do terreno ao perto.
- As estevas passaram a ser representadas por um arbusto de folha escura parecido; não há digitalização livre de esteva.
