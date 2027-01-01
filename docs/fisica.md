# Física do Ultimate (fase 2)

O Ultimate usa um modelo próprio em `src/physics/`. O Rapier só trata dos corpos e das colisões. Os outros cinco veículos continuam no modelo antigo (`src/vehicle/vehicleSim.ts`) até à fase 5.

## Resultados

Medidos por `tests/physics.test.ts`, com 2400 kg em ordem de marcha e pressão média.

| Teste | Alvo | Antes | Agora |
| --- | --- | --- | --- |
| 0–100 km/h em gravilha | 5,5 a 7,5 s | 5,05 s | 6,8 s |
| 100–0 km/h em gravilha | 60 a 80 m | 59,0 m | 70 m com ABS, 72 m sem |
| Limite no círculo de 50 m | 55 a 68 km/h | 71 km/h | 60,5 km/h |
| Rampa de 15° com travão, 60 s | não escorrega nem treme | fugia em marcha-atrás | menos de 0,01 mm |
| Queda de 1 m | menos de 2 oscilações | 1 | 1,5 (−28, +7, −3 cm) |
| Duna mole | pressão baixa com balanço sobe; alta e parado atasca | passa | passa |
| 30, 60 e 144 fps | igual | não testado | posição final idêntica, bit a bit |

## Módulos

| Ficheiro | O que faz |
| --- | --- |
| `clock.ts` | 120 passos por segundo e fração para interpolar o desenho |
| `tyre.ts` | Curva com pico e queda, slip ratio e deriva na mesma elipse, sensível à carga. A carcaça deforma-se como uma mola: é isso que segura o carro parado |
| `contact.ts` | 10 amostras por roda, em duas filas de cinco |
| `suspension.ts` | Mola progressiva, amortecimento diferente a comprimir e a estender, mais firme no fundo do curso, batente |
| `engine.ts`, `transmission.ts` | Binário, ralenti, travão-motor, embraiagem, caixa de 6, três autoblocantes |
| `ground.ts`, `ruts.ts` | Aderência por piso, afundamento, resistência e sulcos |
| `steering.ts` | Ângulo máximo por velocidade, Ackermann, alinhamento com o volante solto |
| `aids.ts` | ABS, tração e estabilidade: só mexem em travões e gás |
| `car.ts` | Junta tudo. As peças rápidas correm a 480 Hz dentro de cada passo |

**Nenhuma ajuda empurra o chassis.** As únicas forças são as dos pneus, da suspensão, da gravidade, do ar e a reação à aceleração das rodas. Um teste põe o carro no ar e confirma que a rotação não muda sozinha.

## Dados usados

- **Massa:** 2010 kg do regulamento de 2026 + 160 de tripulação + 90 de duas rodas suplentes + 140 de combustível = 2400 kg. Só os 2010 têm fonte; as restantes parcelas são estimativas que somam o valor do pedido.
- **Curso:** 350 mm, com fonte. **Molas:** 1,5 Hz. **Amortecimento:** 0,32 a comprimir e 0,46 a estender, média de 0,39.
- **Motor:** cerca de 360 cv, valor do pedido não confirmado em fonte.
- **Por estimativa:** aderência de cada piso, massa das rodas, rigidez dos pneus, inércia e relações de caixa. Foram escolhidas para cumprir os alvos acima, não medidas num carro.
- **Combustível:** gasta cerca de um depósito por especial, porque uma especial do jogo representa centenas de quilómetros.

## Pista de testes e telemetria

Treino > Pista de testes. **F2** abre o painel: carga, deriva, patinagem e curso de cada roda, elipse de atrito e botões para saltar entre ensaios. Em "Afinar" mexe-se na suspensão, travões, transmissão e aderência com o carro a andar. As alterações não ficam gravadas.

## Simplificações conhecidas

- Os sulcos mudam a altura e a firmeza, mas não prendem a roda de lado. Desde a fase 3 o desenho mostra-os com relevo junto ao carro.
- As rodas sobem e descem a direito. Não há variação de sopé nem de convergência.
- Os adversários que se veem seguem a pista e não usam esta física nem deixam sulcos.
- O afundamento usa uma fórmula simples por carga, pressão e velocidade, não um modelo de solo completo.
