# Teresópolis Explorer

Mapa 3D navegável de Teresópolis (RJ), construído com Three.js a partir de dados geográficos abertos: elevação **TOPODATA (INPE)** e edificações e vias do **OpenStreetMap**.

## Visão

O projeto começa pelo **Campus Alto do UNIFESO**, com terreno real, prédios georreferenciados e ruas acompanhando o relevo. O segundo campus previsto é o **Campus Quinta do Paraíso**, a outra unidade do UNIFESO em Teresópolis, no bairro da Prata. A ideia é expandir aos poucos para o resto da cidade e seus pontos turísticos, começando pelo **Mirante do Soberbo**, de onde se vê o **Dedo de Deus** e as montanhas da Serra dos Órgãos numa vista de média distância, mantendo a mesma base de dados reais. Outro ponto previsto é a **Feirinha do Alto (Feirarte)**, a feira de artesanato e roupas de frio no bairro do Alto, perto do campus. No Centro, entra também a **Calçada da Fama**, o calçadão comercial da antiga Rua Francisco Sá, inaugurado em 2003 e um dos pontos mais movimentados da cidade.

## Princípios

- Usar dados geográficos reais e não inventar informação.
- Deixar claro o que é medido e o que é estimado, como as alturas de prédios sem dado no OSM.
- Manter os dados (GeoJSON, elevação) separados da renderização.
- Rodar no navegador, inclusive no celular, sem depender de serviços externos.

## Estado

Repositório recém-criado. O código da versão 3 (visualizador Three.js do Campus Alto) e o pipeline de dados serão adicionados em seguida.

## Fontes de dados

- TOPODATA, INPE, folha 22S435ZN (derivado do SRTM).
- OpenStreetMap © colaboradores do OpenStreetMap, licença ODbL.
