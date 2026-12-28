# Teresópolis Explorer

![Views](https://visitor-badge.laobi.icu/badge?page_id=svfaca.teresopolis-explorer&left_text=Views)

Mapa 3D navegável de Teresópolis (RJ), construído com Three.js a partir de dados geográficos abertos: elevação **Copernicus GLO-30** refinada com as **curvas de nível do IBGE**, e edificações e vias do **OpenStreetMap**.

## Visão

O projeto começa pelo **Campus Alto**, com terreno real, prédios georreferenciados e ruas acompanhando o relevo. O segundo campus previsto é o **Campus Quinta do Paraíso**, a outra unidade em Teresópolis, no bairro da Prata. A ideia é expandir aos poucos para o resto da cidade e seus pontos turísticos, começando pelo **Mirante do Soberbo**, de onde se vê o **Dedo de Deus** e as montanhas da Serra dos Órgãos numa vista de média distância, mantendo a mesma base de dados reais. Outro ponto previsto é a **Feirinha do Alto (Feirarte)**, a feira de artesanato e roupas de frio no bairro do Alto, perto do campus. No Centro, entra também a **Calçada da Fama**, o calçadão comercial da antiga Rua Francisco Sá, inaugurado em 2003 e um dos pontos mais movimentados da cidade.

## Princípios

- Usar dados geográficos reais e não inventar informação.
- Deixar claro o que é medido e o que é estimado, como as alturas de prédios sem dado no OSM.
- Manter os dados (GeoJSON, elevação) separados da renderização.
- Rodar no navegador, inclusive no celular, sem depender de serviços externos.

## Estado

**Versão 10.4 publicada** em `v10/`: https://svfaca.github.io/teresopolis-explorer/v10/

**Versão 11 (molde da cidade inteira) publicada** em `v11/`: https://svfaca.github.io/teresopolis-explorer/v11/ — base sem polimento de toda a cidade, com os 49 bairros do IBGE, 1.605 tiles de 250 m carregados por streaming com cache LRU, 52.423 prédios reais, 6.921 trechos de vias e o relevo Copernicus GLO-30 da Serra dos Órgãos.

A versão 9 continua em `index.html`: https://svfaca.github.io/teresopolis-explorer/

Versões anteriores:
- [v8](https://svfaca.github.io/teresopolis-explorer/v8.html): fachadas procedurais dos blocos do campus.
- [v7](https://svfaca.github.io/teresopolis-explorer/v7.html): prédios do campus e ruas próximas.
- [v6](https://svfaca.github.io/teresopolis-explorer/v6.html): vegetação.
- [v5](https://svfaca.github.io/teresopolis-explorer/v5.html): imagem real no terreno (ortofoto IBGE 2006 e Sentinel-2 2026).
- [v4](https://svfaca.github.io/teresopolis-explorer/v4.html): terreno GLO-30 refinado com as curvas do IBGE.

O que mudou desde a v5:

- **v6, vegetação.** Árvores ilustrativas na mata, nas áreas verdes e nas árvores pontuais do **OpenStreetMap**, mais uma camada separada de "vegetação densa derivada do NDVI" (Sentinel-2, 20/08/2026), que só aparece onde o OSM não marca mata. As posições e alturas das árvores são ilustrativas, não medidas, e a vegetação pode ser desligada em *Camadas*.
- **v7, prédios do campus e ruas próximas.**
  - Os 6 blocos do campus vêm do OSM. O CESO (2 blocos) e a E.M. Ginda Bloch foram digitalizados da ortofoto IBGE 2006 e estão marcados como tal.
  - **4 andares nos blocos 2 (da frente), 4 e 6 (de trás)**, informados pelo Sávio. A altura fica em 12,8 m (4 × 3,2 m), estimada pela contagem de andares. A identificação desses blocos ainda precisa ser confirmada.
  - As demais alturas são estimadas e marcadas como tal: 17 m nos blocos 1, 3 e 5 e 9 m (valor padrão) no CESO e na Ginda Bloch.
  - Larguras das ruas próximas **medidas na ortofoto** IBGE 2006, com incerteza de ±2 m. Calçadas só onde o OSM tem a tag, com largura assumida.
  - Cada prédio tem um popup com a origem da pegada, os andares e a altura, com a fonte indicada.
- **v8, fachadas procedurais** nos 6 blocos do campus, num **estilo aproximado tirado de referência visual** (capturas do Google Street View). As texturas são desenhadas por código: reboco branco, pilastras cinza-escuro, faixas de janelas em fita e marquise no térreo; blocos 1 e 3 em cinza-escuro com terraços escalonados. **Nenhuma imagem de terceiros foi incorporada**, e a atribuição de estilo a cada bloco não está confirmada. Os popups dizem "fachada: estilo aproximado a partir de referência visual (Street View, não incorporada)".
- **v9, Google Photorealistic 3D Tiles via Cesium ion.**
  - O modo **Fotorrealista (Google 3D)** mostra a malha 3D fotográfica do Google (Cesium ion, asset 2275207), carregada com a biblioteca `3d-tiles-renderer`. É o modo padrão.
  - **Atribuição:** no canto inferior direito aparecem o logo do Google, o do Cesium ion e os créditos dos dados dos tiles visíveis.
  - **Alternância e fallback:** o botão ◈ alterna para a cena procedural da v8, que continua inteira no arquivo. Se os tiles não carregarem (sem rede, token recusado), a página volta sozinha para a v8. Abrir com `?v8` começa direto na cena v8.
  - No modo 3D, os prédios da v8 aparecem só como contornos amarelos, para conferir o alinhamento. As fichas continuam mostrando os dados e as fontes da v8, e nenhum dado delas vem do Google.
  - Posicionamento: transformação de coordenadas ECEF para a grade UTM 23S local, com a ondulação geoidal EGM2008. A diferença para a cena v8 fica em torno de 1–4 m na horizontal e poucos metros na vertical.
  - Limite: vista de perto, na altura dos olhos, a malha do Google nesta área fica borrada e deformada. As vistas aéreas e oblíquas são as mais úteis.
  - O modo 3D precisa de internet. A cena v8 continua funcionando offline.
- Mantém tudo da v5: ortofoto IBGE 2006 e Sentinel-2 2026 no terreno, terreno Copernicus GLO-30 refinado pelas curvas de nível do IBGE, vias do OSM, painel **Ruas**, vistas predefinidas e exportação GLB.
- Limites: a ortofoto é de **2006**, então o que foi construído depois não aparece nela. O relevo tem resolução de ≈ 30 m, e rampas curtas, de quarteirão, podem não aparecer. A vegetação é ilustrativa e deixa a cena mais pesada no celular.

- **v10.4, campus 3D completo.** O campus passa a ser um modelo próprio em glTF com materiais PBR (`v10/assets/campus/campus_complete_local.glb`), no lugar dos módulos anteriores da entrada.
  - **Fachada frontal** na ladeira real da R. Sebastião Lacerda: muros `M1`–`M5`, entradas `E1` (Entrada Principal) e `E2` (Entrada Secundária), a Clínica-Escola de Odontologia (`M3b`) e a entrada do CESO (`E4`). A entrada `E5` do CESO fica na R. Maranhão.
  - **Blocos internos** `B1`–`B10` nas pegadas reais. O `B4` (Prédio Waldir Barbosa Moreira) foi corrigido para 2 pavimentos, com telhado cerâmico de 4 águas.
  - **Áreas ao ar livre mapeadas:** `R3` (pátio central com a subida da rampa da `E1`), `R7`/`R8` (praça com jardineiras-banco de madeira, escada e rampa, ao lado da saída do `B1`), `R9` (jardim com bancos curvos e passarela, entre o CESO e o `B10`) e `R10` (varanda com pérgola na face sul do `B6`).
  - Os prédios do OSM que ocupavam o campus ficam de fora, para não duplicar os blocos modelados. As placas das entradas estão sem letreiro e sem logo.
  - O pipeline segue portável: modelos em **glTF + PBR**, separados do app.

Próximos passos: confirmar os andares e o estilo de fachada de cada bloco, e o letreiro; depois o Campus Quinta do Paraíso e os pontos turísticos (Mirante do Soberbo, Feirinha do Alto, Calçada da Fama).

## Fontes de dados

- Copernicus DEM GLO-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido sob licença COPERNICUS pela União Europeia e ESA.
- IBGE: Base Cartográfica Contínua BC25_RJ (curvas de nível e pontos cotados) e MDE RJ25.
- TOPODATA, INPE, folha 22S435ZN (derivado do SRTM), usado como comparação.
- OpenStreetMap © colaboradores do OpenStreetMap, licença ODbL.
- Imagem: IBGE — Ortofotomosaico 1:25.000 do Projeto RJ25 (ortofoto de 2006), dado público · contém dados Copernicus Sentinel modificados (2026).

## Créditos de IA

A modelagem procedural, os scripts de montagem/renderização e a integração da v10.4 contaram com:

- **Grok Bot** ([@grokbot](https://github.com/grokbot)): orquestração, revisão visual e integração do build.
- **Gemini** ([@gemini-code-assist](https://github.com/apps/gemini-code-assist) — modelos 4 Helium, 3.8 Flash e 3.6 Flash): kit paramétrico da fachada frontal (`M1`–`M5`, `E1`, `E2`), áreas ao ar livre (`R3`, `R7`/`R8`, `R9`, `R10`) e scripts de preview.
- **Qwen** ([@qwencoder](https://github.com/qwencoder) — Qwen 4 35B A3B): Clínica-Escola de Odontologia (`M3b`), entrada `E4`, blocos `B1`–`B10` e empacotamento do mundo.
- **Hunyuan3D-2** ([Tencent-Hunyuan/Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2)): malha base da entrada `E5` do CESO (R. Maranhão).

## Licença e Direitos Autorais

Copyright © 2026 **Sávio Emmanuel**. Todos os direitos reservados (`All Rights Reserved`). Veja o arquivo [LICENSE](LICENSE).

O código, a arquitetura, os modelos 3D originais e o design do **Teresópolis Explorer** não possuem licença open-source e não podem ser copiados, redistribuídos ou usados comercialmente sem autorização prévia por escrito. Dados geográficos e pacotes de terceiros (OSM, Copernicus, IBGE, Overture Maps, Open Buildings 2.5D e assets CC0) seguem suas licenças originais.
