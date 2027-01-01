# Som

Não há gravações. Tudo é calculado ao carregar a etapa, em `src/audio/`, e depois tocado em anel pelo Web Audio.

| Ficheiro | O que faz |
| --- | --- |
| `engineSynth.ts` | Um motor por classe: cada explosão é um impulso de pressão que percorre coletor, tubo e silenciador. Junta aspiração, batida do gasóleo, válvulas e turbulência do gás. Dá sete regimes a fundo e sete a cortar |
| `groundSynth.ts` | Pisos feitos de milhares de pedras com nota própria, areia, água, vento, ronco da carroçaria, pancadas e a acústica da cabina e do deserto |
| `bank.ts` | Prepara os anéis de cada classe aos poucos, sem prender o ecrã |
| `sound.ts` | Mesa de mistura: cruza regimes e carga sempre na mesma fase da cambota, e junta engrenagens, turbo, válvula de descarga, estouros no escape, pedras no fundo do carro, batentes, aterragens e uma camada grave do motor |

O som muda com a câmara: por trás ouve-se o escape inteiro e o eco do terreno; no capô, mais engrenagens e pedras; no interior, a chapa corta os agudos e devolve grave.

## Medido

Doze segundos da Etapa 1 com o Ultimate, na câmara de perseguição, gravados com `ferramentas/som.cjs`. A sonoridade final é parecida, por isso a comparação é justa.

| | Antes | Agora |
| --- | --- | --- |
| Energia entre 60 e 1000 Hz (o corpo do som) | 65 % | 82 % |
| Energia acima de 1 kHz | 29 % | 15 % |
| Sonoridade | −14,1 LUFS | −12,3 LUFS |
| Estéreo | não | sim |
| Amostras cortadas | 0 | 0 |

Só foi medido: ninguém o ouviu ainda num par de colunas.

## O jipe parecia uma motosserra

Foi a queixa de quem jogou, e os números confirmaram-na: o Stock tinha um pente de harmónicos limpos até aos 2 kHz e quase nenhum grave audível. Além disso, a caixa deixava o gasóleo andar um quarto do tempo encostado ao limitador.

Catorze segundos da Etapa 3 com o Stock, com a ponderação A (como ouve o ouvido):

| | Antes | Agora |
| --- | --- | --- |
| Energia de 60 a 500 Hz (o ronco) | 14 % | 63 % |
| Energia de 500 a 2000 Hz (a serra) | 75 % | 29 % |
| Centro do espectro | 1194 Hz | 770 Hz |
| Tempo acima das 3600 rpm, em seis etapas (limite: 4400) | 24 a 40 % | até 2 % |

O que mudou em `engineSynth.ts` e `sound.ts`:

- **Silenciador a sério** (`jet`): cada voz diz quanto se ouve a ponta do escape a ladrar. Era igual para todos os motores.
- **Cilindros desiguais** (`uneven`) e dois ramos de escape diferentes: enchem o espaço entre as notas, que é o resfolegar de um motor de trabalho.
- **Ruído de combustão** (`grit`) e bloco de ferro (`iron`): a batida do gasóleo fica mais surda.
- **Passagens de caixa** (`shiftAt` em `vehicles.ts`): o Stock e o Camião passam mais cedo.

Um teste em `audio.test.ts` falha se o Stock ou o Camião voltarem a perder o grave. Continua por ouvir numas colunas.
