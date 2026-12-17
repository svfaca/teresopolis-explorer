# Teresópolis Explorer v10.3 (protótipo)

Cena 3D num raio de ~640 m em volta do Campus Alto (centro -22.4340, -42.9793), em three.js r187.
Abra servindo a pasta por HTTP (ex.: `python3 -m http.server` e abrir /v10/); por file:// o fetch dos dados não funciona.

## O que tem
- **Prédios extrudados (1.648)**: contornos Overture 2026-11-18 + os 8 prédios já conhecidos (6 blocos do campus, Casa da Cultura, Droga Raia) no lugar das duplicatas da Overture (8 removidas). Fachada com janelas a cada 3 m (textura procedural), cor do telhado = média da ortofoto IBGE 2006 dentro da pegada, cor das paredes sorteada (ilustrativa).
- **Ruas** com textura fixa de asfalto (ambientCG Asphalt025C), recortadas na grade de triângulos do relevo (5 m), então seguem o terreno sem flutuar. Faixa central amarela tracejada em vias de mão dupla com 7 m ou mais.
- **Calçadas** com textura fixa de concreto (ambientCG Concrete034), **2,0 m de largura e 15 cm acima da rua**, com meio-fio vertical só do lado da rua. Geradas por regra ao longo de primary/secondary/tertiary(+link)/residential/unclassified/living_street (exceto sidewalk=no), descontando ruas e prédios.
- **Carros (1.127, Kenney Car Kit)**: **posições procedurais, não reais**. Estacionados dos dois lados das vias com calçada (vaga a cada 5,6–7,5 m, ~42 % ocupadas em residenciais, 30 % nas demais), fora de 9 m dos cruzamentos; alguns "rodando" nas faixas das vias principais. InstancedMesh por modelo.
- **Árvores (27.667) e arbustos (611), Kenney Nature Kit**: natural=tree do OSM na posição real; o resto em grade de 3 m com sorteio pela densidade de NDVI do Sentinel-2 (20/08/2026) e dentro de mata do OSM, fora de ruas, calçadas e prédios. **Posições e alturas ilustrativas**. Até 900 m do centro.
- **Piscinas** do OSM (leisure=swimming_pool).
- **Base**: padrão = relevo próprio (GLO-30 refinado com curvas IBGE) + ortofoto IBGE 2006 1 m. Botão "Google 3D" troca para Google Photorealistic 3D Tiles (Cesium ion) mantendo os nossos objetos.

## v10.2: desempenho, correr mais rápido e spawn onde a câmera está
- **Desempenho**: de ~13,6 milhões de triângulos por quadro (54 chamadas) para ~0,3–0,56 M (~90–210 chamadas) no preset Média. Árvores e carros agora têm 3 níveis de detalhe por distância (modelo completo perto, bloco simples a média distância, octaedro para árvores longe), cortados por frustum na CPU (reconstruídos no máximo a cada 60 ms quando a câmera se mexe) e só os próximos projetam sombra; prédios, ruas, calçadas e meio-fios foram divididos em blocos com frustum culling; o relevo de 5 m foi dividido em 4x4 pedaços; o mapa de sombra só é redesenhado quando muda (câmera de voo parada = sem passe de sombra).
- **Qualidade** (botões Baixa / Média / Alta, salva em localStorage; padrão Média): resolução da imagem (0,75× / 1× do devicePixelRatio até 1 / até 2), sombras (desligadas / 2048 / 4096), distância dos níveis de detalhe das árvores (35 e 130 m / 70 e 250 m / 140 e 450 m) e dos carros (30 / 60 / 130 m), metade das árvores distantes na Baixa e anisotropia das texturas (2 / 4 / 16).
- **Andar**: botões Voar / Andar (ou tecla F). Ao apertar F o personagem nasce no chão **onde a câmera está olhando**: raio do centro da tela contra o relevo (e os prédios); se ele bate numa parede, nasce 1,2 m na frente dela; se bate num telhado ou cai dentro de prédio ou carro, vai para a vaga livre mais próxima; se não bate em nada (céu), nasce no chão logo abaixo da câmera; sempre dentro de 610 m do centro. Ele nasce virado para a direção da câmera. Ao voltar para Voar, a câmera orbital fica a 30 m atrás dele, olhando para ele.
- Personagem: Kenney Mini Characters (character-male-a, CC0), com animações idle, walk, sprint, jump e fall; altura 1,75 m.
- Controles: W A S D ou setas (relativos à câmera), Shift corre, Espaço pula, arrastar o mouse gira a câmera, roda aproxima.
- Velocidades: andar 1,6 m/s, correr 9,5 m/s; pulo 4,2 m/s com g = 9,81. A animação de corrida acelera até 1,7× conforme a velocidade.
- Chão: relevo próprio + 3 cm na rua, 15 cm na calçada (sobe o meio-fio suavemente), 5 cm em caminhos (grade de 0,5 m).
- Colisão 2D (raio 0,32 m) com as paredes dos prédios e com a caixa de cada carro; árvores não colidem.
- Câmera em terceira pessoa encurta quando uma parede fica entre ela e o personagem; colada na parede, esconde o corpo.
- Sliders de **Sensibilidade** (voar: girar/mover/zoom da câmera orbital; andar: girar com o mouse), de 0,2× a 3×, salvos no localStorage.

## v10.3: rampa da R. Sebastião Lacerda e entrada do campus
- **Rampa íngreme**: o GLO-30 é um modelo de superfície (radar); na R. Sebastião Lacerda os blocos do campus (12,8–17 m) e as árvores o levantam vários metros. Só uma curva de nível de 10 m (910 m) cruza a rua, então o refino da v9 não tirava um degrau de ~9 m entre a quadra da escola e o campus (y -95 a -55). `pipeline/terrain.py` ajusta um perfil longitudinal da rua às curvas IBGE BC25 de 10 m (com o cruzamento da 910 m fixado), suaviza (mínimos quadrados com penalidade de curvatura, estações de 5 m), emenda ao terreno antigo nas pontas e nivela 7 m para cada lado do eixo com transição de 15 m. O mesmo vale para a via interna do campus (way/822525951). Perfis e estatísticas em `data/perfis_v10.json`.
- Frente do campus (145 m): antes média 5,3 %, máx. em 5 m 34,1 %; depois média 4,6 %, máx. 6,4 %. Trecho da rampa (50 m): antes média 20,0 %, máx. 34,1 %; depois média 5,7 %, máx. 6,1 %.
- **Paralelepípedo**: só onde o Street View (jul/2024) mostra, na R. Sebastião Lacerda (y -174 a +106) e na entrada; o resto continua em asfalto.
- **Entrada frontal**: o OSM não tem nó de portão. Posição = cruzamento da via interna do campus (way/822525951) com a borda de trás da calçada modelada; é a única via que sai do polígono do campus nessa rua entre a quadra cercada da escola e o bloco de 4 andares, como na foto do Street View ("1309 R. Sebastião Lacerda", jul/2024). Módulos glTF próprios (`pipeline/entrance.py`, `assets/entrada/`): portal com guarita e placa (sem logo/texto), muro com talude, muro e painéis de cerca azul; posicionados por `data/entrada_v10.json`. Medidas estimadas pela foto, não levantadas em campo. Caixas de colisão para o modo Andar; o vão do portão fica livre. Nova vista **Entrada**.

- **v10.3b, muro da frente e portão dos fundos** (pipeline/frente.py, roda depois de entrance.py e scene.py): o muro segue a borda de trás da calçada modelada do lado do campus, da ponta norte do muro da entrada (u 15) até u 161, onde começa a calçada da R. Maranhão. Trecho u 15 a 127,6: muro_talude (112,7 m); portão dos fundos em u 130 (vão 4,0 m); trecho u 132,4 a 161: muro liso (28,6 m), na frente do Ceso (way/208795606, mesmo operador FESO). Total acrescentado: 141,3 m. O estilo dos dois trechos é suposição: não há foto deles, e o OSM não tem barrier=wall/fence nem a ortofoto IBGE 2006 mostra o muro. Portão dos fundos: nó OSM 7927263556 (barrier=gate) sobre a via de serviço way/822525950 (parking_aisle), que cruza a borda oeste do campus ~3 m ao sul do Ceso; centrado na abertura da calçada (u 128 a 132). Módulo próprio com dois postes e duas folhas de grade abertas 90 graus para dentro, sem placa. Um prédio da Overture (4092bcb6, ~9 x 6 m) encosta no portão e tapa ~1,7 m do lado norte do vão; o resto do vão dá passagem. Nova vista **Portão fundos**.

## Regra das alturas
- Fonte: Google Open Buildings 2.5D Temporal 2023 (percentil 75 dentro da pegada, presença > 0,5), disponível para 1.410 dos 1.640 prédios da Overture no raio.
- O OBT superestima prédios baixos (casas térreas saíram com 6,5–9,1 m), então: **h_OBT <= 9,5 m -> 1 andar; acima -> round(h_OBT / 3) - 1 andares; altura = andares x 3,0 m + 0,6 m**.
- Sem OBT (230): **mediana dos andares dos 8 vizinhos com altura** (marcado como padrão).
- Campus: tabela de andares v7 (blocos 2, 4 e 6 = 4 andares x 3,2 m, informado pelo Sávio); outros blocos mantêm a estimativa da v8 (17 m); Casa da Cultura e Droga Raia 9 m (estimativa v8).
- Base do prédio = menor cota do terreno na pegada - 0,6 m; topo = cota média + altura.

## Reprodução
pipeline/ tem as fontes do app (main.js, walk.js, lod.js, tiles3d.js, template.html, build.mjs). pipeline/buildings.py (venv com pyarrow) -> data/buildings_v10.json; pipeline/terrain.py -> data/terrain_v10.json + data/perfis_v10.json; pipeline/entrance.py -> assets/entrada/*.glb + data/entrada_v10.json; pipeline/frente.py -> assets/entrada/portao_fundos.glb + bloco frente em data/entrada_v10.json; pipeline/scene.py (venv com scipy/rasterio) -> data/scene_v10.json; `node build.mjs <saída> [VAR_DO_TOKEN]` -> index.html + data/ + assets/. Ruas do OSM baixadas pela API 0.6 /map em 13/12/2026.

Créditos e licenças: ver CREDITS.md.
