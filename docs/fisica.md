# Física de condução

Os seis veículos usam o mesmo modelo, em `src/physics/`. O Rapier só trata dos corpos e das colisões. A mota tem um controlo próprio por cima (`bike.ts`): equilíbrio, peso do piloto e quedas. Os dados de cada classe estão em `src/data/vehicles.ts`.

## Ultimate (fase 2)

Medido por `tests/physics.test.ts`, com 2400 kg em ordem de marcha e pressão média.

| Teste | Alvo | Antes | Agora |
| --- | --- | --- | --- |
| 0–100 km/h em gravilha | 5,5 a 7,5 s | 5,05 s | 6,8 s |
| 100–0 km/h em gravilha | 60 a 80 m | 59,0 m | 70 m com ABS, 72 m sem |
| Limite no círculo de 50 m | 55 a 68 km/h | 71 km/h | 60,5 km/h |
| Rampa de 15° com travão, 60 s | não escorrega nem treme | fugia em marcha-atrás | menos de 0,01 mm |
| Queda de 1 m | menos de 2 oscilações | 1 | nenhuma (−23 cm e assenta; antes −28, +7, −3) |
| Duna mole | pressão baixa com balanço sobe; alta e parado atasca | passa | passa |
| 30, 60 e 144 fps | igual | não testado | posição final idêntica, bit a bit |

## Módulos

| Ficheiro | O que faz |
| --- | --- |
| `clock.ts` | 120 passos por segundo e fração para interpolar o desenho |
| `tyre.ts` | Curva com pico e queda, slip ratio e deriva na mesma elipse, sensível à carga. A carcaça deforma-se como uma mola: é isso que segura o carro parado |
| `contact.ts` | 10 amostras por roda, em duas filas de cinco |
| `suspension.ts` | Mola macia com pré-carga e progressiva, amortecedor digressivo (firme nos movimentos lentos, aberto nas pancadas), mais firme no fundo do curso, batente. A estender, o amortecedor pode puxar a roda do chão |
| `engine.ts`, `transmission.ts` | Binário, ralenti, travão-motor, embraiagem, caixa de 6, três autoblocantes |
| `ground.ts`, `ruts.ts` | Aderência por piso, afundamento, resistência e sulcos |
| `steering.ts` | Ângulo máximo por velocidade, Ackermann, alinhamento com o volante solto |
| `aids.ts` | ABS, tração e estabilidade: só mexem em travões e gás |
| `bike.ts` | Mota: contra-brecagem, inclinação, peso do piloto, pés no chão e quedas |
| `car.ts` | Junta tudo. As peças rápidas correm a 480 Hz dentro de cada passo |

**Nenhuma ajuda empurra o chassis.** As únicas forças são as dos pneus, da suspensão, da gravidade, do ar e a reação à aceleração das rodas. Um teste põe o carro no ar e confirma que a rotação não muda sozinha.

## Os outros cinco (fase 5)

Medidos por `tests/fleet.test.ts`, em gravilha, com ajudas e pressão média. Entre parênteses, o modelo antigo.

| | Mota | Stock | Challenger | SSV | Camião |
| --- | --- | --- | --- | --- | --- |
| Massa em marcha (kg) | 265 | 2680 | 1187 | 1249 | 9757 |
| 0–100 km/h (s) | 9,6 (9,2) | 10,0 (8,9) | 6,4 (7,0) | 7,8 (7,5) | 9,8 (9,7) |
| 100–0 km/h (m) | 64 (63) | 74 (62) | 68 (58) | 70 (58) | 82 (61) |
| Círculo de 50 m (km/h) | 45 (69) | 60 (67) | 59 (70) | 60 (69) | 57 (67) |
| Velocidade em gravilha (km/h) | 153 (151) | 156 (149) | 134 (139) | 124 (129) | 134 (139) |
| Deriva em 60 s numa rampa de 15°, travado (m) | 0 (222) | 0 (276) | 0 (259) | 0 (248) | 0 (265) |

- **Stock:** pesado, com eixo rígido atrás, menos curso e mais afundamento. Precisa de baixar a pressão mais cedo.
- **Challenger e SSV:** leves e com muito curso. O SSV tem variador: não há mudanças, e o mostrador indica D ou R.
- **Camião:** eixos rígidos com molas de lâminas. Trava em mais metros, curva mais devagar e enterra-se.
- **Mota:** ninguém a segura por fora. O piloto vira o guiador para criar a força lateral, desloca o corpo e põe os pés no chão devagar. Cai se a inclinação passar do que o pneu dá ou com uma pancada forte, e no ar só roda contra o próprio corpo. Uma queda custa 7 s e danos.

### Origem dos dados

- **Challenger:** 920 kg e 2,10 m de largura máxima, 130 l, rodas até 840 mm. Regulamento técnico da FIA de 2024, anexo J, artigo 286 (fia.com).
- **SSV:** mínimo de 900 kg com turbo e 1,90 m de largura. Artigo 286A. Os cerca de 1000 kg do pedido são estimativa.
- **Camião:** mínimo de 8760 kg acima de 10 l, 2,55 m de largura, 300 mm de curso, três tripulantes. Artigo 287. Os cerca de 1000 cv são estimativa.
- **Stock:** o artigo 284 remete o peso para a ficha de homologação. Os cerca de 2400 kg, as medidas e o curso são estimativa.
- **Mota:** 449 cm³, 137 kg sem gasolina, 35 l, 304 e 280 mm de curso e 1520 mm entre eixos, da ficha pública de uma réplica de rali (ktm.com). Potência, piloto equipado e navegação são estimativas.
- Inércias, rigidez dos pneus, relações de caixa e aderência são estimativas, escolhidas para cumprir os alvos.

### Comando

A vibração depende do piso: fina em gravilha, grossa em pedra, surda em areia, mais as pancadas da suspensão (`src/core/feel.ts`). Não foi sentida num comando físico.

## Dados do Ultimate

- **Massa:** 2010 kg do regulamento de 2026 + 160 de tripulação + 90 de duas rodas suplentes + 140 de combustível = 2400 kg. Só os 2010 têm fonte; as restantes parcelas são estimativas que somam o valor do pedido.
- **Curso:** 350 mm, com fonte. **Molas:** 1,0 Hz à altura de marcha, com metade do curso para cada lado. **Amortecimento:** 0,50 a comprimir e 0,80 a estender nos movimentos lentos do corpo; acima de 0,25 m/s abre para 12 % e 20 % desse declive.
- **Motor:** cerca de 360 cv, valor do pedido não confirmado em fonte.
- **Por estimativa:** aderência de cada piso, massa das rodas, rigidez dos pneus, inércia e relações de caixa. Foram escolhidas para cumprir os alvos acima, não medidas num carro.
- **Combustível:** gasta cerca de um depósito por especial, porque uma especial do jogo representa centenas de quilómetros.

## Saltos

Duas queixas seguidas de que os carros saltavam demasiado. A primeira correção tratou das aterragens (largar o carro de 1 e de 2 m) e passou nos ensaios, mas não chegou: o que atirava o carro ao ar era o chão. As lombas tinham 14 a 23 m de raio no cimo, as valas saíam em rampa e as cristas de duna tinham 40 a 80 m de raio, com a aresta viva por baixo da passagem.

Média de nove especiais, com o piloto automático a fundo e sem abrandar para os perigos (`node ferramentas/saltos.cjs`):

| | Ultimate antes | Ultimate agora | Stock antes | Stock agora |
| --- | --- | --- | --- | --- |
| Tempo com as quatro rodas no ar | 4,1 % | 1,2 % | 3,8 % | 0,6 % |
| Tempo com alguma roda no ar | 13 % | 5 % | 12 % | 4 % |
| Saltos por km (mais de 0,12 s) | 2,5 | 1,0 | 3,0 | 0,7 |
| Salto mais longo | 2,5 s | 1,1 s | 6,1 s | 1,1 s |
| Aceleração vertical do chassis (rms) | 0,53 g | 0,31 g | 0,50 g | 0,27 g |

- **Pista:** nenhuma crista da linha tem menos de 150 m de raio, nem 120 m nas dunas. O traçado não mudou, só o perfil em altura.
- **Dunas:** a passagem batida é mais larga (9 m para cada lado, a desaparecer aos 44 m), porque no erg não há pista marcada e ninguém anda exatamente na linha.
- **Perigos:** lombas e valas com rampas compridas. Nas valas de nível 2 e 3, um rego estreito bate na suspensão sem fazer o carro voar.
- **Fora de pista:** os penedos ficam a mais de 11 m da berma e a ondulação curta é menor.
- **Suspensão:** molas mais macias e amortecimento menor junto à altura de marcha. Sozinha, mudava pouco.
- **Danos:** as pancadas no fim do curso pesam o triplo, para que ignorar o roadbook continue a sair caro.

A 14 m da pista, a fundo sobre a hamada, ainda há cerca de dois saltos por quilómetro. `tests/jumps.test.ts` guarda estes limites em seis etapas, com o Ultimate e o Stock.

### Dunas

Queixa seguinte: nas dunas o carro levava energia a mais para a velocidade, e os saltos eram grandes demais. Eram duas causas, ambas do terreno e do piso:

- **A crista era uma rampa.** O barlavento subia sempre até ao cimo e cortava a direito. Agora deita-se antes da crista, que dobra com 30 m de raio, e a face desce a 24°.
- **A areia quase não travava.** A 80 km/h, sem gás, perdia-se só 0,5 m/s em cada segundo. A resistência da duna passou de 5 para 12,5 % do peso e a da areia mole de 7 para 17 %.

Na etapa 4, no mesmo sítio e com o Ultimate:

| | Antes | Agora |
| --- | --- | --- |
| A 50 km/h: comprimento e altura do salto | 23 a 25 m, 6 a 8 m | cerca de 10 m, 0,7 m |
| A 70 km/h | 26 a 38 m, 8 a 11 m | 18 a 23 m, 2 a 3,4 m |

`tests/dunes.test.ts` guarda os limites. Não entrou nenhuma força artificial. **Por estimativa:** os valores de resistência da areia, tirados da ordem de grandeza publicada para pneus em areia solta.

## Suspensão e pneus

Terceira queixa, e certa: a suspensão era rígida e quem trabalhava era o pneu. O amortecedor fazia força em proporção direta com a velocidade, por isso numa pedra ou numa lomba curta ficava quase bloqueado e a roda levava o carro atrás. O pneu, a 1,6 bar, devolvia a pancada.

- **Amortecedor digressivo:** segura o balanço do corpo e abre quando a roda sobe ou desce depressa.
- **Molas mais macias, com pré-carga.** A frequência desceu 14 a 17 % (na mota, 10 %). Com a roda pendurada, uma cinta segura a pré-carga e o chassis não a sente.
- **Curso do Stock:** 250 → 310 mm. Os outros já tinham o curso da classe, mas não o usavam.
- **Barras estabilizadoras:** 35 % mais macias, para cada roda trabalhar por si.
- **Pressões:** baixa 0,8 bar, média 1,2 e alta 1,8 (eram 1,0, 1,6 e 2,2), com pneus mais moles. Parado, o pneu do Stock cede 39 mm à pressão média e 49 à baixa.
- **Peso das rodas:** era aplicado na direção do chassis e puxava o carro para trás quando agachava. Passou a ir pelo chão.
- **Câmara de trás:** deixou de copiar o balanço do carro, para se ver a suspensão.

A 60 km/h na pista de ensaio:

| | Ultimate antes | Ultimate agora | Stock antes | Stock agora |
| --- | --- | --- | --- | --- |
| Lomba de 10 cm: pancada no chassis | 0,46 g | 0,33 g | 0,65 g | 0,35 g |
| Lombas seguidas de 20 cm: pancada máxima | 0,94 g | 0,67 g | 1,33 g | 0,65 g |
| As mesmas: tempo com rodas no ar | 9,9 % | 5,5 % | 25 % | 7,5 % |
| Curso usado nas etapas 2, 4 e 12 (98 % do tempo) | 192 mm | 300 mm | 133 mm | 262 mm |

`tests/suspension.test.ts` guarda isto nos seis veículos. **Por estimativa:** os declives do amortecedor e a rigidez dos pneus; não há dados publicados dos carros reais.

**O que piorou:** nas ondas compridas de 30 cm feitas a fundo, o curso chega ao batente. É o preço de molas macias, e por isso os danos no fundo do curso se mantêm.

## Pista de testes e telemetria

Treino > Pista de testes. **F2** abre o painel: carga, deriva, patinagem e curso de cada roda, elipse de atrito e botões para saltar entre ensaios. Em "Afinar" mexe-se na suspensão, travões, transmissão e aderência com o carro a andar. As alterações não ficam gravadas.

## Simplificações conhecidas

- Os sulcos mudam a altura e a firmeza, mas não prendem a roda de lado. Desde a fase 3 o desenho mostra-os com relevo junto ao carro.
- As rodas sobem e descem a direito. Não há variação de sopé nem de convergência, e o eixo rígido do Stock e do Camião só se vê: cada roda continua a mexer-se sozinha na física.
- Os adversários que se veem seguem a pista e não usam esta física nem deixam sulcos.
- O afundamento usa uma fórmula simples por carga, pressão e velocidade, não um modelo de solo completo.
