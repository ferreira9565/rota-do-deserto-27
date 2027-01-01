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

O objetivo foi trocar a imagem calma e lavada por uma de reportagem de ralis: câmara baixa e perto, pista marcada, cascalho a voar, cor contida e quase nada escrito no ecrã. Capturas nos mesmos pontos em `docs/capturas/fase-6/`, antes à esquerda e depois à direita.

## O que mudou

- **Pista com leitura:** trilhos batidos e claros, cascalho solto entre eles e um cordão em cada borda. É só luz e cor; a malha da física não mudou.
- **Bermas:** mais pedras e erva seca até 26 m da pista.
- **Câmara:** mais perto, mais baixa e mais aberta com a velocidade.
- **Arrasto de movimento:** passou a funcionar em toda a imagem (ver defeito 1).
- **Pó e pedras:** cerca de três vezes mais pedras projetadas e pó mais duradouro, mas aberto à volta do carro.
- **Revelação:** negros fundos, contraste forte, cor viva mas contida, cantos um pouco escuros, nitidez e grão de sensor. O cursor **Cor e contraste**, nas Opções, vai de quase neutro a muito vivo.
- **Brilhos:** o pó fino deixou de tapar o verniz, que ficou mais polido; as cores escuras passaram a metalizadas; jantes, metais, faróis e vidros refletem mais. O reflexo ganhou linha de horizonte e manchas de chão, que é o que dá desenho à chapa.
- **Carro sujo desde a partida**, mais nas embaladeiras, atrás das rodas e na traseira.
- **Indicações:** saíram as caixas brancas. A navegação está em cima (rumo ao centro, roadbook à direita) e o estado do carro todo junto, em baixo à direita: conta-rotações, mudança, velocidade, piso, pneus e danos, estes só acima de 12 %. O tamanho segue o do ecrã, e em ecrãs muito largos tudo se aproxima do centro.
- **Comandos no ecrã:** volante contínuo à esquerda, pedais e travão de mão à direita, pausa e câmara no canto. Pressão, reparar e recuperar só aparecem quando servem.
- **Danos à vista:** a chapa amolga do lado da pancada. Capô, portas e guarda-lamas ganham folga, abanam e caem na pista. Com o motor castigado sai vapor e depois fumo.

## Os cinco piores defeitos encontrados, e a correção

1. **O pó apagava o arrasto do que estava por trás.** O three não mistura os canais auxiliares por omissão, e cada nuvem, mesmo transparente, escrevia por cima. Agora mistura-se com a opacidade do pó.
2. **O pó escondia o carro.** A zona limpa passou a acompanhar a distância da câmara, que no camião é maior.
3. **Chapa amolgada com ar de papel de alumínio.** As dobras ficaram mais largas e a luz menos facetada.
4. **Imagem escura, com os cantos fechados.** Subiu a exposição e os cantos perderam mais de metade do efeito.
5. **No telemóvel, o conta-rotações tapava o carro** e, ao alto, os botões tapavam o roadbook.

## Desempenho

- **Resolução dinâmica** (`src/gfx/pacer.ts`): desce até 60 % por degraus quando o fotograma passa dos 19 ms, e sobe com cautela. Só no fim baixa a qualidade. Testada com uma placa simulada (`tests/pacer.test.ts`).
- **Cenário cortado por sector:** para lá de 70 m, só se desenha o que está à frente da câmara.

Mesma máquina das outras fases: 4 vCPU, **sem placa gráfica**, WebGL 2 em software, qualidade alta, 1280 × 720. As contas incluem sombras e passos de ecrã; antes → depois.

| Ponto | Milhões de triângulos | Chamadas de desenho |
| --- | --- | --- |
| gravilha | 3,3 → 3,2 | 406 → 487 |
| algarve | 4,1 → 3,8 | 443 → 518 |
| rekkam | 5,1 → 4,7 | 404 → 486 |
| dunas | 1,9 → 1,9 | 380 → 456 |
| merzouga | 1,7 → 1,7 | 362 → 431 |
| marraquexe | 3,6 → 3,2 | 382 → 457 |
| prologo | 4,2 → 4,0 | 446 → 522 |
| agua | 3,9 → 3,5 | 424 → 510 |
| interior | 3,4 → 3,3 | 418 → 478 |
| carro-gravilha | 3,3 → 3,8 | 402 → 471 |

As chamadas subiram porque capô, portas e guarda-lamas passaram a ser peças separadas. Em troca da câmara mais aberta e das bermas mais cheias, os triângulos ficaram iguais ou abaixo em nove dos dez pontos. Subiram em `carro-gravilha`, porque a câmara fixa da ferramenta não usa o corte por sector.

## O que ficou aquém ou por verificar

- **60 fps a 1080p não foi confirmado.** Não há placa gráfica nesta máquina.
- Não há público nem fitas à beira da pista.
- As peças caídas ficam no chão, mas o carro passa por elas sem lhes tocar. A mota não perde peças.
- Os trilhos e as bermas da pista não se sentem na suspensão.
