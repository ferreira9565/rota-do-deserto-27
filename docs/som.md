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
