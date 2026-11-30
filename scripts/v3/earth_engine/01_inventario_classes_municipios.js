// ======================================================
// INVENTÁRIO DE CLASSES POR MUNICÍPIO E ANO
// BIOMA AMAZÔNIA BRASILEIRO
// ======================================================

// Este script verifica quantos exemplos de:
//
// classe 0: vegetação secundária persistente
// classe 1: vegetação secundária suprimida
//
// existem em cada município.
//
// Execute um estado e um ano-base por vez.

// ------------------------------------------------------
// 1. CONFIGURAÇÕES
// ------------------------------------------------------

var ESTADO_PROCESSAR = "Amazonas";
var ANO_PROCESSAR = 2018;

var PERCENTUAL_MINIMO_BIOMA = 50;
var AMOSTRAS_DESEJADAS_POR_CLASSE = 750;

var ESCALA_M = 30;
var AREA_PIXEL_HA = 0.09;

var TOLERANCIA_GEOMETRIA_M = 500;

var ASSET_BIOMAS = "projects/tp2-vegetacao-secundaria/assets/biomas_250mil";

// ------------------------------------------------------
// 2. ASSET DE VEGETAÇÃO SECUNDÁRIA
// ------------------------------------------------------

var produto = ee.Image(
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
    "mapbiomas_brazil_collection10_1_deforestation_secondary_vegetation_v3",
);

// ------------------------------------------------------
// 3. BIOMA AMAZÔNIA
// ------------------------------------------------------

var biomas = ee.FeatureCollection(ASSET_BIOMAS);

var biomaAmazonia = biomas.filter(ee.Filter.eq("Bioma", "Amazônia"));

var geometriaBiomaSimplificada = biomaAmazonia
  .geometry()
  .simplify(TOLERANCIA_GEOMETRIA_M);

// Máscara raster exata do Bioma Amazônia.
var mascaraBioma = ee.Image.constant(0)
  .byte()
  .paint(biomaAmazonia, 1)
  .selfMask();

// ------------------------------------------------------
// 4. ESTADO PROCESSADO
// ------------------------------------------------------

var estado = ee
  .FeatureCollection("FAO/GAUL/2015/level1")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.eq("ADM1_NAME", ESTADO_PROCESSAR));

print("Estado processado:", ESTADO_PROCESSAR);

print("Ano-base processado:", ANO_PROCESSAR);

print("Estado encontrado:", estado.size());

// ------------------------------------------------------
// 5. MUNICÍPIOS DO ESTADO
// ------------------------------------------------------

var municipiosEstado = ee
  .FeatureCollection("FAO/GAUL/2015/level2")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.eq("ADM1_NAME", ESTADO_PROCESSAR));

// ------------------------------------------------------
// 6. CALCULAR PERCENTUAL DO MUNICÍPIO NO BIOMA
// ------------------------------------------------------

var municipiosCandidatos = municipiosEstado
  .map(function (municipio) {
    var geometriaMunicipio = municipio
      .geometry()
      .simplify(TOLERANCIA_GEOMETRIA_M);

    ```
var areaMunicipioKm2 = geometriaMunicipio
  .area(
    TOLERANCIA_GEOMETRIA_M
  )
  .divide(1000000);

var geometriaNoBioma = geometriaMunicipio
  .intersection(
    geometriaBiomaSimplificada,
    ee.ErrorMargin(
      TOLERANCIA_GEOMETRIA_M
    )
  );

var areaBiomaKm2 = geometriaNoBioma
  .area(
    TOLERANCIA_GEOMETRIA_M
  )
  .divide(1000000);

var percentualNoBioma = areaBiomaKm2
  .divide(areaMunicipioKm2)
  .multiply(100);

return municipio.set({
  municipio: municipio.get("ADM2_NAME"),
  estado: municipio.get("ADM1_NAME"),
  area_municipio_km2: areaMunicipioKm2,
  area_bioma_km2: areaBiomaKm2,
  percentual_no_bioma: percentualNoBioma
});
```;
  })
  .filter(ee.Filter.gte("percentual_no_bioma", PERCENTUAL_MINIMO_BIOMA));

print("Municípios candidatos:", municipiosCandidatos.size());

// ------------------------------------------------------
// 7. CRIAR RÓTULOS
// ------------------------------------------------------

function criarRotulos(anoBase) {
  var anoResultado1 = anoBase + 1;
  var anoResultado2 = anoBase + 2;
  var anoResultado3 = anoBase + 3;

  var vegetacaoBase = produto
    .select("classification_" + anoBase)
    .eq(3)
    .unmask(0);

  var vegetacaoAno1 = produto
    .select("classification_" + anoResultado1)
    .eq(3)
    .unmask(0);

  var vegetacaoAno2 = produto
    .select("classification_" + anoResultado2)
    .eq(3)
    .unmask(0);

  var vegetacaoAno3 = produto
    .select("classification_" + anoResultado3)
    .eq(3)
    .unmask(0);

  var supressaoAno1 = produto
    .select("classification_" + anoResultado1)
    .eq(6)
    .unmask(0);

  var supressaoAno2 = produto
    .select("classification_" + anoResultado2)
    .eq(6)
    .unmask(0);

  var supressaoAno3 = produto
    .select("classification_" + anoResultado3)
    .eq(6)
    .unmask(0);

  // Classe 1:
  // vegetação secundária no ano-base que foi
  // suprimida em pelo menos um dos 3 anos seguintes.
  var supressaoFutura = vegetacaoBase
    .and(supressaoAno1.or(supressaoAno2).or(supressaoAno3))
    .rename("supressao_futura");

  // Classe 0:
  // vegetação secundária que permaneceu como
  // vegetação secundária nos 3 anos seguintes.
  var persistente = vegetacaoBase
    .and(vegetacaoAno1)
    .and(vegetacaoAno2)
    .and(vegetacaoAno3)
    .rename("persistente");

  // Registros válidos para classificação.
  var rotulados = persistente.or(supressaoFutura);

  // Vegetação secundária que não se encaixou
  // em nenhuma das duas classes.
  var ambiguos = vegetacaoBase.and(rotulados.not()).rename("ambiguos");

  return {
    vegetacaoBase: vegetacaoBase,
    persistente: persistente,
    supressaoFutura: supressaoFutura,
    ambiguos: ambiguos,
  };
}

var rotulos = criarRotulos(ANO_PROCESSAR);

// ------------------------------------------------------
// 8. CALCULAR ÁREAS DAS CLASSES
// ------------------------------------------------------

var areaPixelHa = ee.Image.pixelArea().divide(10000);

var areaVegetacaoBase = areaPixelHa
  .updateMask(rotulos.vegetacaoBase)
  .updateMask(mascaraBioma)
  .rename("area_vegetacao_base_ha")
  .unmask(0);

var areaPersistente = areaPixelHa
  .updateMask(rotulos.persistente)
  .updateMask(mascaraBioma)
  .rename("area_persistente_ha")
  .unmask(0);

var areaSupressao = areaPixelHa
  .updateMask(rotulos.supressaoFutura)
  .updateMask(mascaraBioma)
  .rename("area_supressao_ha")
  .unmask(0);

var areaAmbigua = areaPixelHa
  .updateMask(rotulos.ambiguos)
  .updateMask(mascaraBioma)
  .rename("area_ambigua_ha")
  .unmask(0);

var imagemAreas = areaVegetacaoBase
  .addBands(areaPersistente)
  .addBands(areaSupressao)
  .addBands(areaAmbigua);

// ------------------------------------------------------
// 9. SOMAR AS ÁREAS POR MUNICÍPIO
// ------------------------------------------------------

var inventario = imagemAreas.reduceRegions({
  collection: municipiosCandidatos,

  reducer: ee.Reducer.sum(),

  scale: ESCALA_M,

  tileScale: 8,
});

// ------------------------------------------------------
// 10. CRIAR ESTATÍSTICAS FINAIS
// ------------------------------------------------------

inventario = inventario.map(function (municipio) {
  var areaVegetacaoHa = ee.Number(municipio.get("area_vegetacao_base_ha"));

  ```
var areaPersistenteHa = ee.Number(
  municipio.get(
    "area_persistente_ha"
  )
);

var areaSupressaoHa = ee.Number(
  municipio.get(
    "area_supressao_ha"
  )
);

var areaAmbiguaHa = ee.Number(
  municipio.get(
    "area_ambigua_ha"
  )
);

var pixelsVegetacao = areaVegetacaoHa
  .divide(AREA_PIXEL_HA)
  .round();

var pixelsPersistentes = areaPersistenteHa
  .divide(AREA_PIXEL_HA)
  .round();

var pixelsSuprimidos = areaSupressaoHa
  .divide(AREA_PIXEL_HA)
  .round();

var pixelsAmbiguos = areaAmbiguaHa
  .divide(AREA_PIXEL_HA)
  .round();

var totalRotulado = pixelsPersistentes
  .add(pixelsSuprimidos);

var prevalenciaSupressao = ee.Number(
  ee.Algorithms.If(
    totalRotulado.gt(0),

    pixelsSuprimidos
      .divide(totalRotulado)
      .multiply(100),

    0
  )
);

var proporcaoRotulada = ee.Number(
  ee.Algorithms.If(
    pixelsVegetacao.gt(0),

    totalRotulado
      .divide(pixelsVegetacao)
      .multiply(100),

    0
  )
);

var menorClasse = pixelsPersistentes
  .min(pixelsSuprimidos);

var possui750PorClasse = menorClasse
  .gte(
    AMOSTRAS_DESEJADAS_POR_CLASSE
  );

var possui500PorClasse = menorClasse
  .gte(500);

var possui250PorClasse = menorClasse
  .gte(250);

var amostrasDisponiveis = menorClasse
  .min(
    AMOSTRAS_DESEJADAS_POR_CLASSE
  )
  .floor();

return municipio.set({
  ano_base: ANO_PROCESSAR,

  ano_inicio_resultado:
    ANO_PROCESSAR + 1,

  ano_fim_resultado:
    ANO_PROCESSAR + 3,

  pixels_vegetacao_secundaria_aprox:
    pixelsVegetacao,

  pixels_persistentes_aprox:
    pixelsPersistentes,

  pixels_suprimidos_aprox:
    pixelsSuprimidos,

  pixels_ambiguos_aprox:
    pixelsAmbiguos,

  total_pixels_rotulados_aprox:
    totalRotulado,

  prevalencia_supressao_pct:
    prevalenciaSupressao,

  proporcao_rotulada_pct:
    proporcaoRotulada,

  possui_750_por_classe:
    possui750PorClasse,

  possui_500_por_classe:
    possui500PorClasse,

  possui_250_por_classe:
    possui250PorClasse,

  amostras_recomendadas_por_classe:
    amostrasDisponiveis
});
```;
});

// ------------------------------------------------------
// 11. RESUMOS NO CONSOLE
// ------------------------------------------------------

print("Quantidade de municípios analisados:", inventario.size());

print(
  "Municípios com 750 exemplos por classe:",
  inventario.filter(ee.Filter.eq("possui_750_por_classe", true)).size(),
);

print(
  "Municípios com 500 exemplos por classe:",
  inventario.filter(ee.Filter.eq("possui_500_por_classe", true)).size(),
);

print(
  "Municípios com 250 exemplos por classe:",
  inventario.filter(ee.Filter.eq("possui_250_por_classe", true)).size(),
);

// ------------------------------------------------------
// 12. VISUALIZAÇÃO
// ------------------------------------------------------

Map.clear();

Map.centerObject(estado, 6);

Map.addLayer(
  biomaAmazonia.style({
    color: "006400",
    fillColor: "228B2233",
    width: 2,
  }),
  {},
  "Bioma Amazônia",
);

Map.addLayer(
  municipiosCandidatos.style({
    color: "FFFF00",
    fillColor: "00000000",
    width: 1,
  }),
  {},
  "Municípios candidatos",
);

var municipiosCom750 = inventario.filter(
  ee.Filter.eq("possui_750_por_classe", true),
);

Map.addLayer(
  municipiosCom750.style({
    color: "00FF00",
    fillColor: "00FF0033",
    width: 2,
  }),
  {},
  "Municípios com 750 por classe",
);

// ------------------------------------------------------
// 13. EXPORTAR CSV
// ------------------------------------------------------

var nomeEstadoArquivo = ESTADO_PROCESSAR.toLowerCase().replace(" ", "_");

var nomeExportacao =
  "inventario_classes_" + nomeEstadoArquivo + "_" + ANO_PROCESSAR;

Export.table.toDrive({
  collection: inventario.select([
    "estado",
    "municipio",

    ```
"ano_base",
"ano_inicio_resultado",
"ano_fim_resultado",

"area_municipio_km2",
"area_bioma_km2",
"percentual_no_bioma",

"area_vegetacao_base_ha",
"area_persistente_ha",
"area_supressao_ha",
"area_ambigua_ha",

"pixels_vegetacao_secundaria_aprox",
"pixels_persistentes_aprox",
"pixels_suprimidos_aprox",
"pixels_ambiguos_aprox",
"total_pixels_rotulados_aprox",

"prevalencia_supressao_pct",
"proporcao_rotulada_pct",

"possui_750_por_classe",
"possui_500_por_classe",
"possui_250_por_classe",

"amostras_recomendadas_por_classe"
```,
  ]),

  description: nomeExportacao,

  folder: "TP2_IA",

  fileNamePrefix: nomeExportacao,

  fileFormat: "CSV",
});
