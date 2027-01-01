# Rota do Deserto 27

Jogo 3D de rally-raid no browser: prólogo e doze etapas, do Algarve a Marraquexe. Navega-se com um roadbook, poupa-se a máquina e gere-se o tempo total. Quem vai sempre a fundo parte o carro ou perde-se.

**Projeto de fãs não oficial.** Sem marcas, pilotos ou equipas reais.

## Jogar

No browser, sem instalar nada: **https://ferreira9565.github.io/rota-do-deserto-27/**

O jogo corre na placa gráfica de quem joga. Se travar, baixa a **Qualidade gráfica** nas Opções; F3 mostra as imagens por segundo.

### No teu computador

Precisa de Node 20.19 ou mais recente e de um browser com WebGPU ou WebGL 2. O jogo escolhe sozinho; `?webgl` no endereço força o segundo.

```bash
npm install && npm run dev
```

Depois abre o endereço que aparece no terminal. Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm run build` | Verifica os tipos e gera a versão final em `dist/` |
| `npm run preview` | Serve a versão final |
| `npm test` | Corre os testes, incluindo todas as especiais com piloto automático |
| `python3 ferramentas/ficheiro-unico.py rota.html` | Depois do `build`, junta o jogo num só HTML (cerca de 100 MB) que abre sem instalar nada |
| `bash ferramentas/pagina.sh` | Depois do `build`, põe o jogo na página pública (ramo `gh-pages`) |

## Modos

- **Rali completo**: 13 especiais, ligações, dia de descanso, bivouac com assistência limitada e etapas maratona (8 e 9). Grava sozinho no browser depois de cada especial, reparação e jornada. Se saíres a meio de uma especial, ela recomeça do princípio.
- **Etapa única**: qualquer especial, com qualquer veículo.
- **Treino**: circuito com balizas, sem danos.

Seis veículos (Mota, Ultimate, Stock, Challenger, SSV e Camião) e três níveis (Fácil, Normal e Lenda).

## Controlos

| Ação | Teclado | Comando |
| --- | --- | --- |
| Conduzir | WASD ou setas | Manípulo esquerdo e gatilhos |
| Travão de mão | Espaço | A |
| Acertar o conta-quilómetros à nota | F | RB |
| Conta-quilómetros −10 m / +10 m | Z / X | Cruzeta baixo / cima |
| Pressão dos pneus (até 20 km/h) | Q / T | Cruzeta esquerda / direita |
| Reparar, parado | G | LB |
| Cavar, atascado | E | X |
| Recuperar, com penalização | R | B |
| Câmara | C | Y |
| Roadbook em papel no ecrã | B | |
| Voz do copiloto | V | |
| Mudanças, com caixa manual | J e K | LB e RB |
| Telemetria (Ultimate) | F2 | |
| Imagens por segundo | F3 | |
| Pausa | P ou Esc | Start |

O jogo abre na **oficina**: à esquerda o que podes fazer, à direita a ficha do veículo, em baixo os seis veículos. Arrasta para rodar o que está ao centro. As notas da ficha saem dos números do modelo físico.

Em **Opções** escolhes a qualidade gráfica (Baixa, Média ou Alta), as sombras, o arrastamento de movimento e a resolução dinâmica, e afinas a cor e o contraste e o tamanho das indicações. Com a resolução dinâmica ligada, se o computador não chegar aos 60 fps o jogo baixa primeiro a resolução e só depois a qualidade, e volta a subir quando há folga.

As ajudas à condução (ABS, tração, estabilidade e caixa automática) ligam-se e desligam-se uma a uma, também nas Opções. Com todas desligadas tens a simulação completa. Com caixa manual, reparar e acertar passam para os cliques dos manípulos do comando.

Em ecrãs táteis, o polegar esquerdo desliza no volante, que é contínuo, e o direito passa do gás para o travão sem levantar. Os botões de pressão, reparar e recuperar só aparecem quando servem. Tocar nos pictogramas da próxima nota acerta o conta-quilómetros.

## Como se lê o roadbook

Cada linha tem a distância total e a parcial, o desenho do cruzamento (entra-se por baixo, sai-se pela seta), o rumo de saída (CAP) e o perigo, de `!` a `!!!`. Um círculo com W marca um waypoint obrigatório: falhá-lo custa 60 s. Nas etapas 2, 7 e 9 há pistas falsas, por isso confirma sempre o CAP depois do cruzamento.

## Como se comporta o carro

- **O acelerador solta a traseira** e faz derrapar; levantar o pé abranda e fecha a curva.
- **Trava antes de virar**: a travar, o carro vira menos. O travão de mão roda-o em curvas apertadas.
- Os pneus demoram um instante a responder: nas mudanças de direção, antecipa o volante.
- Os mais leves (Ultimate, Challenger e SSV) deslizam mais; o Stock e o Camião são mais lentos a reagir, travam em mais metros e enterram-se mais na areia.
- **As pancadas veem-se**: a chapa amolga do lado que bateu, e capô, portas e guarda-lamas podem cair. Vapor no capô quer dizer motor em sofrimento. Nas Opções, **Danos** desliga tudo isto, mesmo a meio de uma etapa.
- **A mota inclina-se antes de virar**, por isso pede a curva cedo. Cai com inclinação a mais ou com uma pancada forte, e cada queda custa 7 s.

## Estrutura

```
src/
  data/      etapas, veículos, pisos, dificuldades e adversários
  world/     terreno por seed, dunas, vegetação, céu, água e aldeias
  physics/   pneus, suspensão, transmissão, areia, ajudas e mota
  vehicle/   modelos, pintura, danos e piloto automático
  nav/       notas, navegador, desenho do roadbook e copiloto
  rally/     cronómetro, penalizações, classificações, bivouac e adversários em pista
  save/      gravação em localStorage
  game/      sessão: junta simulação, regras e desenho
  gfx/       atmosfera, pós-processamento, recursos e níveis de qualidade
  ui/ audio/ fx/ core/
tests/       física, etapas, veículos, rali e gravação
```

O modelo físico, os alvos e as medições estão em `docs/fisica.md`; os gráficos em `docs/graficos.md`; o estado de partida em `docs/diagnostico.md`. Em Treino há uma pista de testes, e F2 mostra a telemetria. `ferramentas/capturas.cjs` repete as capturas de comparação. `ferramentas/revisor.cjs` percorre todas as especiais e verifica luz, cor, indicações e condução; o agente `.claude/agents/revisor-etapas.md` julga as imagens contra uma ficha da paisagem real.

Para afinar o jogo, começa por `src/data/stages.ts` (percurso, pisos, hora do dia, tempestades) e `src/data/vehicles.ts` (massa, motor, suspensão, areia). Se mudares a geração de uma etapa, corre `npm test`: o tempo de referência `ref` tem de ficar a menos de 6 % do que o piloto automático faz, porque é dele que saem os tempos dos adversários.

`?auto` no endereço liga o piloto automático e `?s=2000` faz partir do metro 2000.

O chão, as rochas e os matos secos usam fotografia CC0 guardada em `public/`; a origem está em `ASSETS.md`. Os seis veículos são modelos próprios, descritos em `docs/modelos.md`, e as árvores e arbustos do Algarve, das aldeias e do deserto também são originais. Os sons são gerados por código.
