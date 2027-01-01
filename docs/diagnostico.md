# Diagnóstico (fase 1)

Estado do jogo antes da passagem a gráficos realistas e física própria. Nenhum ficheiro de `src/` foi alterado nesta fase.

![Gravilha, dunas, interior e bivouac](capturas/fase-1/resumo.png)

As capturas saem de `ferramentas/capturas.cjs`, sempre nos mesmos pontos da etapa 5 (bivouac: depois do prólogo). Repetem-se em cada fase para comparar.

## 1. Medições

Máquina: contentor na nuvem, 4 núcleos Xeon a 2,6 GHz, **sem placa gráfica**. O desenho é feito por software (SwiftShader), a 1280×720, qualidade Alta.

| Ponto | Draw calls | Triângulos | Carro (triângulos) | Simulação | Desenho por software |
| --- | --- | --- | --- | --- | --- |
| Gravilha | 108 | 491 000 | 8 964 | 0,2 ms | 727 ms |
| Dunas | 113 | 347 000 | 8 964 | 0,2 ms | 648 ms |
| Interior | 113 | 489 000 | 4 404 | 0,3 ms | 745 ms |
| Panorama | 103 | 332 000 | 8 964 | 0,2 ms | 500 ms |

As contagens incluem a passagem das sombras e o pós-processamento.

- **Fps:** 1,3 a 2 por software. Este número não diz nada sobre um computador real: **os 60 fps não podem ser verificados aqui**.
- **Memória de texturas:** 8,4 MB de texturas do jogo e cerca de 118 MB de alvos de desenho a 720p, dos quais 64 MB são o mapa de sombras. São estimativas pelo tamanho e formato, não leituras da placa.
- **Processador:** 0,7 ms por fotograma em média, com picos de 6 a 14 ms ao gerar terreno. Um pico destes ocupa quase um fotograma inteiro.

## 2. Física atual face aos alvos (Ultimate)

| Teste | Alvo | Medido | |
| --- | --- | --- | --- |
| 0–100 km/h, gravilha | 5,5 a 7,5 s | 5,05 s | falha: leve demais |
| 100–0 km/h, gravilha | 60 a 80 m | 59,0 m | falha por pouco |
| Círculo de 50 m, gravilha | 55 a 68 km/h | 71 km/h | falha: agarra demais |
| Rampa de 15° com travão, 60 s | parado | **engata marcha-atrás e foge** | falha |
| Rampa de 15° com travão de mão, 60 s | parado | escorrega 4 m | falha |
| Queda de 1 m | menos de 2 oscilações | 1 oscilação (−20 cm, +3 cm) | passa |
| Duna: pressão baixa sobe, alta atasca | sim | sim, coberto por teste | passa |
| Igual a 30, 60 e 144 fps | sim | **não testado** | por verificar |

O que o código faz hoje e o pedido proíbe ou exige diferente:

- **Massa:** usa 2010 kg, sem tripulação, combustível nem suplentes. Não há consumo de combustível.
- **Pneus:** as rodas não têm inércia própria; a patinagem é aproximada a partir da força a mais. Não há slip ratio nem elipse de atrito completa. A baixa velocidade o modelo é viscoso, e por isso escorrega na rampa.
- **Contacto:** um único raio por roda, com ruído somado para imitar pedras.
- **Transmissão:** binário repartido pela carga, sem diferenciais nem embraiagem a sério.
- **Forças invisíveis no chassis:** binários que endireitam o carro no ar, amortecimento artificial de guinada e de arfagem no chão e, na mota, um binário que a mantém de pé e outro que impede o pião. Têm de desaparecer.
- **Mota:** é um carro de quatro rodas muito juntas, com a inclinação só no desenho.
- **Areia:** o afundamento é por roda e não fica no terreno: os sulcos são só desenho.

## 3. Os 10 defeitos que mais prejudicam o realismo

1. **Chão sem matéria.** Uma só textura de ruído e cor por vértice. De perto parece tecido esborratado: não há pedras, grão nem crosta. Ocupa mais de metade do ecrã.
2. **Carro de blocos.** 9 mil triângulos, superfícies planas, arcos de roda como tubos, faróis como discos brancos. Sem folgas entre painéis, sem interior visível pelos vidros.
3. **Pó sem volume.** Manchas claras, iguais em toda a parte, que tapam o carro. Falta a areia pesada que cai em cortina e a sombra própria.
4. **O carro assenta mal no chão.** Os rastos são riscas escuras pintadas, a roda não entra na areia e não deixa monte nem sulco.
5. **Dunas sem forma de duna.** Lombas suaves com manchas amarelas e laranja de cores muito distantes. Falta a crista afiada, a face de sotavento lisa e a areia a escorrer.
6. **Física com ajudas escondidas.** Ver a secção 2. O carro nunca se desequilibra como devia e escorrega quando está parado.
7. **Interior de caixas.** Sem mãos, alavanca, arco de segurança, interruptores nem pernas. O volante é um aro com uma barra.
8. **Luz pouco coerente.** Céu, luz ambiente e sol são cores escolhidas à mão, com contraste lavado. Uma só sombra de ±48 m: ao longe nada tem sombra.
9. **Horizonte curto e vegetação de brinquedo.** A neblina fecha a 1,5 km com montanhas pintadas no céu, e há um único tufo de erva repetido.
10. **Não há bivouac.** É uma folha de papel por cima da paisagem: sem tendas, camiões, luzes nem equipas.

## 4. Referências observadas

Vi três fotografias e li artigos. **Não consigo ver vídeo**, por isso o movimento da suspensão abaixo vem de descrições escritas, não de observação. As imagens serviram só para consulta e não estão no repositório.

**Interior de um carro em dunas** ([Wikimedia Commons, 2018](https://commons.wikimedia.org/wiki/File:Dakar18-Barth-En_Pisco-Etapa2-Vista_desde_dentro_del_auto_(Boris_Vaculík).png))
- Lá fora quase estoura de claro; o interior fica escuro e sem cor. É o contrário do que temos.
- Tabliê preto fosco, cheio de interruptores pequenos. Dois ecrãs à frente do copiloto.
- Tubos cinzentos grossos dos dois lados, tubagem de ar flexível, duas alavancas altas ao centro.
- As mãos e as pernas dos dois ocupam o terço de baixo da imagem. Há pó em todas as superfícies.

**Carro a furar uma crista** ([Wikimedia Commons, 2009](https://commons.wikimedia.org/wiki/File:Rally_Dakar_2009_14.jpg))
- A areia comporta-se de duas maneiras ao mesmo tempo: cortina pesada, densa e estriada, que cai em poucos metros, e véu fino que fica no ar.
- O centro da nuvem é opaco e escuro; as bordas acendem-se com o sol. A cor vai de castanho-alaranjado a creme na mesma nuvem.
- Metade do carro desaparece. O pó sai à frente e dos lados, não só atrás das rodas.

**Piloto de mota** ([Wikimedia Commons, 2014](https://commons.wikimedia.org/wiki/File:Dakar_2014_-_David_Batalla_(Spain)_-_20726209209.jpg))
- A sujidade é por camadas: mais densa nos joelhos, mangas e costuras, quase ausente no capacete.
- A areia ao sol do meio-dia é castanho-acinzentada, pouco saturada. A nossa está laranja demais.

**Dunas de Merzouga** (artigos: [NASA](https://earthobservatory.nasa.gov/images/153562/sandy-sculptures-in-moroccos-erg-chebbi), [Audley](https://www.audleytravel.com/us/morocco/places-to-go/the-erg-chebbi))
- Dunas em estrela, que passam os 150 m segundo a NASA. As nossas são muito mais baixas.
- A cor vai do amarelo ao ocre com a altura do sol: deve nascer da luz, não de areia pintada de laranja.

**Condução** (artigos: [Red Bull](https://www.redbull.com/us-en/10-tips-for-mastering-the-desert-at-dakar-rally), [evo](https://www.evo.co.uk/mini/countryman/15824/what-its-like-to-drive-minis-all4-racing-dakar-winning-car/page/0/2))
- Conta mais manter o balanço do que a velocidade. Travar em areia mole é meio caminho para atascar.
- Na areia mole é preciso mais acelerador e cerca de um quarto de volta de volante para o carro escorregar.

**Jogos do género** (críticas: [GamingBolt](https://gamingbolt.com/dakar-desert-rally-review-almost-great), [Racing Games](https://racinggames.gg/reviews/does-dakar-desert-rally-review-a-rough-ride/), [Operation Sports](https://operationsports.com/dakar-desert-rally-review-grueling-but-shallow))
- As críticas elogiam a escala e a variedade. Queixam-se de física incoerente nos choques, de motas que fazem pião por tudo e por nada, de quebras de fps com muitos carros juntos e de adversários que batem no jogador.

## 5. Dados dos veículos

- **Confirmado em fonte secundária, Ultimate:** 2010 kg a gasolina, 2,30 m de largura, 350 mm de curso e rodas completas de 910 a 940 mm ([Racemarket](https://racemarket.net/rally-raid/raid-vehicles-for-sale/ultimate-t1)). Os pneus de 37" aparecem num construtor ([Red-Lined](https://www.motorsport.co.za/red-lined-unveils-rally-raid-supercar/)).
- **Confirmado em fonte secundária, Camião:** 8760 kg com motor acima de 10 litros ([Wikipedia](https://en.wikipedia.org/wiki/Group_T5)).
- **Divergente, 920 kg com turbo:** uma fonte diz 920 kg e outra 900 kg para 2026.
- **Por confirmar:** potência e limites de velocidade de todas as classes, massa do Stock, do SSV e da mota. Ficam marcados como estimativa em `vehicles.ts`.
- **Mudança de regra em 2027:** segundo uma das fontes, a massa mínima passa a incluir a tripulação e o equipamento ([biser3a](https://biser3a.com/dakar-rally-car-t1-explained/)). Com essa regra, somar a tripulação a 2010 kg contaria duas vezes. Mantenho os 2400 kg em ordem de marcha do pedido, que correspondem à regra de 2026.
- O site da FIA recusa pedidos automáticos, por isso **não li o regulamento original**.

## 6. Meios disponíveis

| Meio | Estado |
| --- | --- |
| Blender | Não instalado, mas o módulo Python `bpy` 5.3.1 funciona e exportou um GLB de teste |
| Poly Haven (CC0) | Acessível: 131 texturas de terreno, incluindo areia, gravilha, placas de rocha e terra vermelha |
| Three.js | 0.188.0, a versão mais recente publicada |
| WebGPU | Testável só por software |
| Compressão KTX2 | Ferramenta por instalar; resolve-se na fase 3 |
| Placa gráfica, comando, colunas | Não existem aqui |

## 7. Riscos

- **Equilíbrio do rali.** Os tempos dos adversários saem do piloto automático. Nova física obriga a voltar a medir as 13 especiais e a adaptar o piloto automático.
- **Mudança de renderer.** O terreno, o céu, o pó e o pós-processamento usam GLSL e têm de ser reescritos em TSL.
- **Tamanho.** Hoje o jogo tem 5 MB e cabe num ficheiro HTML. Com texturas e modelos passa a dezenas de MB e deixa de caber assim.
- **Triângulos.** Um carro de 80 a 150 mil triângulos mais adversários exige LOD desde o início.
