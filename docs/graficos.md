# Gráficos: troço de referência (fase 3)

Etapa 5, dos 1,8 aos 3,8 km: gravilha e depois dunas, com o Ultimate. Antes e depois nos mesmos pontos em `docs/capturas/fase-3/comparacao.jpg`. O resto do jogo já usa o mesmo desenho, mas as outras regiões e veículos só são tratados nas fases 4 e 5.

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
