# Teresópolis Explorer

Mapa 3D navegável de Teresópolis (RJ), construído com Three.js a partir de dados geográficos abertos: elevação **Copernicus GLO-30** refinada com as **curvas de nível do IBGE**, e edificações e vias do **OpenStreetMap**.

## Visão

O projeto começa pelo **Campus Alto do UNIFESO**, com terreno real, prédios georreferenciados e ruas acompanhando o relevo. O segundo campus previsto é o **Campus Quinta do Paraíso**, a outra unidade do UNIFESO em Teresópolis, no bairro da Prata. A ideia é expandir aos poucos para o resto da cidade e seus pontos turísticos, começando pelo **Mirante do Soberbo**, de onde se vê o **Dedo de Deus** e as montanhas da Serra dos Órgãos numa vista de média distância, mantendo a mesma base de dados reais. Outro ponto previsto é a **Feirinha do Alto (Feirarte)**, a feira de artesanato e roupas de frio no bairro do Alto, perto do campus. No Centro, entra também a **Calçada da Fama**, o calçadão comercial da antiga Rua Francisco Sá, inaugurado em 2003 e um dos pontos mais movimentados da cidade.

## Princípios

- Usar dados geográficos reais e não inventar informação.
- Deixar claro o que é medido e o que é estimado, como as alturas de prédios sem dado no OSM.
- Manter os dados (GeoJSON, elevação) separados da renderização.
- Rodar no navegador, inclusive no celular, sem depender de serviços externos.

## Estado

**Versão 5 publicada** em `index.html` (arquivo único, funciona offline): https://svfaca.github.io/teresopolis-explorer/

A v4 continua disponível em [v4.html](https://svfaca.github.io/teresopolis-explorer/v4.html).

- **Novo na v5: imagem real no terreno.** A superfície padrão é a **ortofoto do IBGE — Projeto RJ25** (folha 2716-3-SO, 1 m de resolução, voo de jul/2006; dado público do IBGE). Há uma alternativa mais recente, **Copernicus Sentinel-2 L2A** (20/08/2026, 10 m; aberta, "contém dados Copernicus Sentinel modificados (2026)"). O botão **🛰 Imagem** e o menu *Camadas → Superfície do terreno* alternam entre as imagens e o visual de relevo sombreado da v4.
- As imagens foram georreferenciadas em EPSG:31983, nas mesmas grades do terreno. O alinhamento com as vias e os prédios do OSM foi medido em ≈ 1–2,5 m, dentro da exatidão declarada da ortofoto (3–7 m); nenhuma correção foi aplicada. A fonte, a data, a resolução e a licença de cada imagem aparecem no painel **Dados**.
- Mantém tudo da v4: terreno Copernicus GLO-30 refinado pelas curvas de nível de 10 m do IBGE; vias do OSM num raio de 1,6 km; rótulos da R. Sebastião Lacerda, R. Maranhão, Av. Alberto Torres e Av. Oliveira Botelho; CESO; painel **Ruas**; vistas predefinidas; exportação GLB.
- Limites: a ortofoto é de **2006**, então o que foi construído depois não aparece nela. O Sentinel-2 é recente, mas com 10 m só mostra quadras e matas. A imagem fica colada num terreno de ≈ 30 m, então prédios e árvores da foto aparecem achatados. O relevo tem resolução de ≈ 30 m, e rampas curtas, de quarteirão, podem não aparecer. As alturas dos prédios são estimadas e marcadas como tal.

Próximos passos: vegetação, andares dos prédios do OSM, largura das vias e calçadas, e o letreiro; depois o Campus Quinta do Paraíso e os pontos turísticos (Mirante do Soberbo, Feirinha do Alto, Calçada da Fama).

## Fontes de dados

- Copernicus DEM GLO-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido sob licença COPERNICUS pela União Europeia e ESA.
- IBGE: Base Cartográfica Contínua BC25_RJ (curvas de nível e pontos cotados) e MDE RJ25.
- TOPODATA, INPE, folha 22S435ZN (derivado do SRTM), usado como comparação.
- OpenStreetMap © colaboradores do OpenStreetMap, licença ODbL.
- Imagem: IBGE — Ortofotomosaico 1:25.000 do Projeto RJ25 (ortofoto de 2006), dado público · contém dados Copernicus Sentinel modificados (2026).
