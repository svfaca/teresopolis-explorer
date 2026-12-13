# Teresópolis Explorer v10 (protótipo local, não publicado)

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

## Regra das alturas
- Fonte: Google Open Buildings 2.5D Temporal 2023 (percentil 75 dentro da pegada, presença > 0,5), disponível para 1.410 dos 1.640 prédios da Overture no raio.
- O OBT superestima prédios baixos (casas térreas saíram com 6,5–9,1 m), então: **h_OBT <= 9,5 m -> 1 andar; acima -> round(h_OBT / 3) - 1 andares; altura = andares x 3,0 m + 0,6 m**.
- Sem OBT (230): **mediana dos andares dos 8 vizinhos com altura** (marcado como padrão).
- Campus: tabela de andares v7 (blocos 2, 4 e 6 = 4 andares x 3,2 m, informado pelo Sávio); outros blocos mantêm a estimativa da v8 (17 m); Casa da Cultura e Droga Raia 9 m (estimativa v8).
- Base do prédio = menor cota do terreno na pegada - 0,6 m; topo = cota média + altura.

## Reprodução
pipeline/buildings.py (venv com pyarrow) -> data/buildings_v10.json; pipeline/scene.py (venv com scipy/rasterio) -> data/scene_v10.json; `node build.mjs <saída> [VAR_DO_TOKEN]` -> index.html + data/ + assets/. Ruas do OSM baixadas pela API 0.6 /map em 13/12/2026.

Créditos e licenças: ver CREDITS.md.
