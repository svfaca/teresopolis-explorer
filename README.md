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

**Versão 4 publicada** em `index.html` (arquivo único, funciona offline): https://svfaca.github.io/teresopolis-explorer/

- Campus Alto do UNIFESO em 3D com terreno **Copernicus GLO-30 refinado pelas curvas de nível de 10 m do IBGE** (validação cruzada: RMS frente às curvas de 7,9 m para 5,2 m; pontos cotados independentes 4,3 → 4,4 m). TOPODATA (terreno da v3) e GLO-30 puro ficam como comparação em *Camadas → Terreno*.
- Vias do OpenStreetMap num raio de 1,6 km acompanhando o relevo; rótulos da R. Sebastião Lacerda, R. Maranhão, Av. Alberto Torres e Av. Oliveira Botelho; marcador do CESO.
- Painel **Ruas** com o perfil (subida/descida, %) de cada rua, comparando os modelos de elevação com as curvas do IBGE. A R. Maranhão aparece íngreme (≈ 8–12 % em média, até ~19 % em frente ao CESO).
- Vistas predefinidas, incluindo **Vista Oliveira Botelho**; camada opcional com as curvas de 10 m do IBGE; exportação GLB.
- Limite: o relevo tem resolução de ≈ 30 m. Rampas curtas, de quarteirão, podem não aparecer. As alturas dos prédios são estimadas e marcadas como tal.

Próximos passos: Campus Quinta do Paraíso e pontos turísticos (Mirante do Soberbo, Feirinha do Alto, Calçada da Fama).

## Fontes de dados

- Copernicus DEM GLO-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido sob licença COPERNICUS pela União Europeia e ESA.
- IBGE: Base Cartográfica Contínua BC25_RJ (curvas de nível e pontos cotados) e MDE RJ25.
- TOPODATA, INPE, folha 22S435ZN (derivado do SRTM), usado como comparação.
- OpenStreetMap © colaboradores do OpenStreetMap, licença ODbL.
