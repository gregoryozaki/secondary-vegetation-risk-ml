// ============================================================================
// 00 — VALIDAÇÃO LEVE DE FONTES E RECORTE ESPACIAL — DATASET V4
// Bioma Amazônia em AC, AM, AP, MT, PA, RO e RR
//
// Esta versão evita consultas muito pesadas no Console:
// - não conta todas as imagens Sentinel sobre 4 milhões de km²;
// - valida Sentinel-2 e Cloud Score+ em pontos de referência por estado;
// - limita o teste de vínculo a 100 imagens por estado e ano;
// - deixa os cálculos municipais detalhados para tarefas de exportação.
// ============================================================================

// ----------------------------------------------------------------------------
// 1. CONFIGURAÇÕES
// ----------------------------------------------------------------------------

var ANOS_BASE = [2018, 2019, 2020, 2021];
var ANOS_SENTINEL = [2017, 2018, 2019, 2020, 2021];

var TOLERANCIA_GEOMETRIA_M = 100;
var PASTA_DRIVE = "TP2_IA_Bioma_Amazonia_V4";
var MOSTRAR_MUNICIPIOS_NO_MAPA = false;

var ESTADOS_GAUL = [
  "Acre",
  "Amazonas",
  "Amapa",
  "Mato Grosso",
  "Para",
  "Rondonia",
  "Roraima"
];

var SIGLAS_POR_ESTADO = ee.Dictionary({
  Acre: "AC",
  Amazonas: "AM",
  Amapa: "AP",
  "Mato Grosso": "MT",
  Para: "PA",
  Rondonia: "RO",
  Roraima: "RR"
});

var ASSET_BIOMAS =
  "projects/tp2-vegetacao-secundaria/assets/biomas_250mil";

var ASSET_VEGETACAO_SECUNDARIA =
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
  "mapbiomas_brazil_collection10_1_deforestation_secondary_vegetation_v3";

var ASSET_COBERTURA =
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
  "mapbiomas_brazil_collection10_1_coverage_v1";

var ASSET_FOGO_ANUAL =
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_annual_burned_v1";

var ASSET_FREQUENCIA_FOGO =
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_fire_frequency_v1";

var ASSET_ANO_ULTIMO_FOGO =
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_year_last_fire_v1";

var COLECAO_SENTINEL = "COPERNICUS/S2_SR_HARMONIZED";
var COLECAO_CLOUD_SCORE =
  "GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED";
var COLECAO_CHIRPS = "UCSB-CHG/CHIRPS/DAILY";
var COLECAO_ERA5 = "ECMWF/ERA5_LAND/MONTHLY_AGGR";
var COLECAO_VIIRS = "NOAA/VIIRS/DNB/MONTHLY_V1/VCMSLCFG";
var ASSET_SRTM = "USGS/SRTMGL1_003";

// Pontos usados somente para validar disponibilidade das coleções.
// Não são usados para produzir amostras de treinamento.
var PONTOS_REFERENCIA = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Point([-67.81, -9.97]), {
    estado: "Acre",
    sigla_uf: "AC"
  }),
  ee.Feature(ee.Geometry.Point([-60.02, -3.12]), {
    estado: "Amazonas",
    sigla_uf: "AM"
  }),
  ee.Feature(ee.Geometry.Point([-51.05, 0.03]), {
    estado: "Amapa",
    sigla_uf: "AP"
  }),
  ee.Feature(ee.Geometry.Point([-56.08, -9.87]), {
    estado: "Mato Grosso",
    sigla_uf: "MT"
  }),
  ee.Feature(ee.Geometry.Point([-54.70, -2.44]), {
    estado: "Para",
    sigla_uf: "PA"
  }),
  ee.Feature(ee.Geometry.Point([-63.90, -8.76]), {
    estado: "Rondonia",
    sigla_uf: "RO"
  }),
  ee.Feature(ee.Geometry.Point([-60.67, 2.82]), {
    estado: "Roraima",
    sigla_uf: "RR"
  })
]);

// ----------------------------------------------------------------------------
// 2. FUNÇÕES AUXILIARES
// ----------------------------------------------------------------------------

function sequenciaAnos(inicio, fim) {
  var anos = [];

  for (var ano = inicio; ano <= fim; ano += 1) {
    anos.push(ano);
  }

  return anos;
}

function criarNomesBandas(prefixo, anos) {
  return anos.map(function (ano) {
    return prefixo + ano;
  });
}

function imprimirValidacaoBandas(nomeFonte, imagem, bandasEsperadas) {
  var bandasDisponiveis = imagem.bandNames();
  var esperadas = ee.List(bandasEsperadas);
  var ausentes = esperadas.removeAll(bandasDisponiveis);

  print(nomeFonte + " — bandas esperadas:", esperadas);
  print(nomeFonte + " — bandas ausentes:", ausentes);
  print(
    nomeFonte + " — total de bandas disponíveis:",
    bandasDisponiveis.size()
  );
}

function criarResumoTemporalGlobal(nome, colecaoId, anos) {
  var colecao = ee.ImageCollection(colecaoId);

  return ee.FeatureCollection(
    anos.map(function (ano) {
      var inicio = ee.Date.fromYMD(ano, 1, 1);
      var fim = inicio.advance(1, "year");

      return ee.Feature(null, {
        fonte: nome,
        ano: ano,
        quantidade_imagens: colecao.filterDate(inicio, fim).size()
      });
    })
  );
}

// ----------------------------------------------------------------------------
// 3. BIOMA, ESTADOS E RECORTE
// ----------------------------------------------------------------------------

var biomas = ee.FeatureCollection(ASSET_BIOMAS);
var biomaAmazonia = biomas.filter(
  ee.Filter.eq("Bioma", "Amazônia")
);
var geometriaBiomaAmazonia = biomaAmazonia.geometry();

var estadosBrasil = ee
  .FeatureCollection("FAO/GAUL/2015/level1")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"));

var estadosSelecionados = estadosBrasil.filter(
  ee.Filter.inList("ADM1_NAME", ESTADOS_GAUL)
);

var areaEstudo = estadosSelecionados
  .geometry()
  .intersection(
    geometriaBiomaAmazonia,
    ee.ErrorMargin(TOLERANCIA_GEOMETRIA_M)
  );

var areaEstudoFeature = ee.FeatureCollection([
  ee.Feature(areaEstudo, {
    nome: "Bioma Amazônia nos sete estados selecionados"
  })
]);

print("Primeiro registro do asset de biomas:", biomas.first());
print("Valores encontrados em 'Bioma':", biomas.aggregate_array("Bioma").distinct());
print("Feições do Bioma Amazônia:", biomaAmazonia.size());
print(
  "Estados encontrados:",
  estadosSelecionados.aggregate_array("ADM1_NAME").sort()
);
print("Quantidade de estados:", estadosSelecionados.size());
print(
  "Área total do recorte em km²:",
  areaEstudo.area(TOLERANCIA_GEOMETRIA_M).divide(1e6)
);

// ----------------------------------------------------------------------------
// 4. RESUMO TERRITORIAL LEVE POR ESTADO
// ----------------------------------------------------------------------------

var municipiosBrasil = ee
  .FeatureCollection("FAO/GAUL/2015/level2")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"));

var resumoEstados = ee.FeatureCollection(
  ESTADOS_GAUL.map(function (nomeEstado) {
    var estado = estadosSelecionados
      .filter(ee.Filter.eq("ADM1_NAME", nomeEstado))
      .first();

    var geometriaEstadoNoBioma = ee.Feature(estado)
      .geometry()
      .intersection(
        geometriaBiomaAmazonia,
        ee.ErrorMargin(TOLERANCIA_GEOMETRIA_M)
      );

    var municipiosEstado = municipiosBrasil
      .filter(ee.Filter.eq("ADM1_NAME", nomeEstado))
      .filterBounds(geometriaEstadoNoBioma);

    return ee.Feature(null, {
      estado: nomeEstado,
      sigla_uf: SIGLAS_POR_ESTADO.get(nomeEstado),
      municipios_intersectados_preliminar: municipiosEstado.size(),
      area_bioma_km2: geometriaEstadoNoBioma
        .area(TOLERANCIA_GEOMETRIA_M)
        .divide(1e6)
    });
  })
);

print("Resumo territorial leve por estado:", resumoEstados.sort("sigla_uf"));
print(
  "Total preliminar de municípios intersectados:",
  resumoEstados.aggregate_sum("municipios_intersectados_preliminar")
);

// Coleção detalhada usada na exportação em lote.
// O cálculo exato de área é avaliado pela tarefa de exportação, não pelo Console.
var municipiosSelecionados = municipiosBrasil
  .filter(ee.Filter.inList("ADM1_NAME", ESTADOS_GAUL))
  .filterBounds(areaEstudo);

var municipiosCandidatosExportacao = municipiosSelecionados
  .map(function (municipio) {
    var geometriaMunicipio = municipio.geometry();

    var geometriaNoBioma = geometriaMunicipio.intersection(
      geometriaBiomaAmazonia,
      ee.ErrorMargin(TOLERANCIA_GEOMETRIA_M)
    );

    var areaMunicipioKm2 = geometriaMunicipio
      .area(TOLERANCIA_GEOMETRIA_M)
      .divide(1e6);

    var areaBiomaKm2 = geometriaNoBioma
      .area(TOLERANCIA_GEOMETRIA_M)
      .divide(1e6);

    var percentualNoBioma = ee.Number(
      ee.Algorithms.If(
        areaMunicipioKm2.gt(0),
        areaBiomaKm2.divide(areaMunicipioKm2).multiply(100),
        0
      )
    );

    var nomeEstado = ee.String(municipio.get("ADM1_NAME"));

    return ee.Feature(null, {
      estado: nomeEstado,
      sigla_uf: SIGLAS_POR_ESTADO.get(nomeEstado),
      municipio: municipio.get("ADM2_NAME"),
      area_municipio_km2: areaMunicipioKm2,
      area_bioma_km2: areaBiomaKm2,
      percentual_no_bioma: percentualNoBioma
    });
  })
  .filter(ee.Filter.gt("area_bioma_km2", 0));

print(
  "Amostra dos municípios antes do cálculo detalhado:",
  municipiosSelecionados
    .select(["ADM1_NAME", "ADM2_NAME"])
    .limit(15)
);

// ----------------------------------------------------------------------------
// 5. VALIDAÇÃO DOS ASSETS E BANDAS
// ----------------------------------------------------------------------------

var vegetacaoSecundaria = ee.Image(ASSET_VEGETACAO_SECUNDARIA);
var coberturaMapBiomas = ee.Image(ASSET_COBERTURA);
var fogoAnual = ee.Image(ASSET_FOGO_ANUAL);
var frequenciaFogo = ee.Image(ASSET_FREQUENCIA_FOGO);
var anoUltimoFogo = ee.Image(ASSET_ANO_ULTIMO_FOGO);
var srtm = ee.Image(ASSET_SRTM).select("elevation");

imprimirValidacaoBandas(
  "Vegetação secundária",
  vegetacaoSecundaria,
  criarNomesBandas("classification_", sequenciaAnos(2018, 2024))
);

imprimirValidacaoBandas(
  "Cobertura MapBiomas",
  coberturaMapBiomas,
  criarNomesBandas("classification_", sequenciaAnos(2014, 2021))
);

imprimirValidacaoBandas(
  "Fogo anual",
  fogoAnual,
  criarNomesBandas("burned_area_", sequenciaAnos(2016, 2021))
);

imprimirValidacaoBandas(
  "Frequência de fogo",
  frequenciaFogo,
  criarNomesBandas("fire_frequency_1985_", ANOS_BASE)
);

imprimirValidacaoBandas(
  "Ano do último fogo",
  anoUltimoFogo,
  criarNomesBandas("classification_", ANOS_BASE)
);

// ----------------------------------------------------------------------------
// 6. PROJEÇÕES
// ----------------------------------------------------------------------------

var pontoExemplo = ee.Geometry.Point([-60.02, -3.12]);

var sentinelExemplo = ee.Image(
  ee.ImageCollection(COLECAO_SENTINEL)
    .filterBounds(pontoExemplo)
    .filterDate("2021-01-01", "2022-01-01")
    .first()
);

var projecaoReferencia = vegetacaoSecundaria
  .select("classification_2018")
  .projection();

print(
  "Projeção do rótulo MapBiomas 2018:",
  projecaoReferencia
);
print(
  "Projeção da cobertura MapBiomas 2018:",
  coberturaMapBiomas.select("classification_2018").projection()
);
print("Projeção do SRTM:", srtm.projection());
print(
  "Projeção Sentinel-2 B2:",
  sentinelExemplo.select("B2").projection()
);
print(
  "Projeção Sentinel-2 B11:",
  sentinelExemplo.select("B11").projection()
);
print(
  "Projeção de referência da geração v4:",
  projecaoReferencia
);

// ----------------------------------------------------------------------------
// 7. DISPONIBILIDADE SENTINEL E CLOUD SCORE EM PONTOS POR ESTADO
// ----------------------------------------------------------------------------

var disponibilidadeSentinelPorEstado = ee.FeatureCollection(
  PONTOS_REFERENCIA.toList(PONTOS_REFERENCIA.size()).map(
    function (item) {
      var ponto = ee.Feature(item);
      var geometria = ponto.geometry();

      return ee.FeatureCollection(
        ANOS_SENTINEL.map(function (ano) {
          var inicio = ee.Date.fromYMD(ano, 1, 1);
          var fim = inicio.advance(1, "year");

          var s2Ano = ee
            .ImageCollection(COLECAO_SENTINEL)
            .filterBounds(geometria)
            .filterDate(inicio, fim);

          var csAno = ee
            .ImageCollection(COLECAO_CLOUD_SCORE)
            .filterBounds(geometria)
            .filterDate(inicio, fim);

          var amostraS2 = s2Ano.limit(100);

          var vinculada = amostraS2
            .linkCollection(csAno, ["cs_cdf"])
            .map(function (imagem) {
              return imagem.set(
                "possui_cloud_score",
                imagem.bandNames().contains("cs_cdf")
              );
            });

          return ee.Feature(null, {
            estado: ponto.get("estado"),
            sigla_uf: ponto.get("sigla_uf"),
            ano: ano,
            imagens_sentinel_no_ponto: s2Ano.size(),
            imagens_cloud_score_no_ponto: csAno.size(),
            imagens_testadas_no_vinculo: amostraS2.size(),
            imagens_testadas_com_cloud_score: vinculada
              .filter(ee.Filter.eq("possui_cloud_score", true))
              .size()
          });
        })
      );
    }
  )
).flatten();

print(
  "Sentinel-2 e Cloud Score+ por estado e ano:",
  disponibilidadeSentinelPorEstado.sort("sigla_uf")
);

// ----------------------------------------------------------------------------
// 8. DISPONIBILIDADE GLOBAL DAS FONTES DE BAIXA RESOLUÇÃO
// ----------------------------------------------------------------------------

var disponibilidadeOutrasFontes = criarResumoTemporalGlobal(
  "CHIRPS Daily",
  COLECAO_CHIRPS,
  ANOS_BASE
)
  .merge(
    criarResumoTemporalGlobal(
      "ERA5-Land Monthly",
      COLECAO_ERA5,
      ANOS_BASE
    )
  )
  .merge(
    criarResumoTemporalGlobal(
      "VIIRS Nighttime Lights",
      COLECAO_VIIRS,
      ANOS_BASE
    )
  );

print(
  "Disponibilidade temporal de CHIRPS, ERA5-Land e VIIRS:",
  disponibilidadeOutrasFontes.sort("fonte")
);

// ----------------------------------------------------------------------------
// 9. BANDAS DAS COLEÇÕES
// ----------------------------------------------------------------------------

var primeiraSentinel = sentinelExemplo;

var primeiroCloudScore = ee.Image(
  ee.ImageCollection(COLECAO_CLOUD_SCORE)
    .filterBounds(pontoExemplo)
    .filterDate("2021-01-01", "2022-01-01")
    .first()
);

var primeiroChirps = ee.Image(
  ee.ImageCollection(COLECAO_CHIRPS)
    .filterDate("2021-01-01", "2022-01-01")
    .first()
);

var primeiroEra5 = ee.Image(
  ee.ImageCollection(COLECAO_ERA5)
    .filterDate("2021-01-01", "2022-01-01")
    .first()
);

var primeiroViirs = ee.Image(
  ee.ImageCollection(COLECAO_VIIRS)
    .filterDate("2021-01-01", "2022-01-01")
    .first()
);

imprimirValidacaoBandas(
  "Sentinel-2",
  primeiraSentinel,
  ["B2", "B3", "B4", "B8", "B11", "B12", "SCL"]
);

imprimirValidacaoBandas(
  "Cloud Score+",
  primeiroCloudScore,
  ["cs", "cs_cdf"]
);

imprimirValidacaoBandas(
  "CHIRPS",
  primeiroChirps,
  ["precipitation"]
);

imprimirValidacaoBandas(
  "ERA5-Land",
  primeiroEra5,
  ["temperature_2m", "volumetric_soil_water_layer_1"]
);

imprimirValidacaoBandas(
  "VIIRS",
  primeiroViirs,
  ["avg_rad", "cf_cvg"]
);

imprimirValidacaoBandas(
  "SRTM",
  ee.Image(ASSET_SRTM),
  ["elevation"]
);

// ----------------------------------------------------------------------------
// 10. VISUALIZAÇÃO
// ----------------------------------------------------------------------------

Map.clear();
Map.centerObject(areaEstudoFeature, 4);

Map.addLayer(
  biomaAmazonia.style({
    color: "006400",
    fillColor: "228B2222",
    width: 2
  }),
  {},
  "Bioma Amazônia completo"
);

Map.addLayer(
  estadosSelecionados.style({
    color: "0057B8",
    fillColor: "00000000",
    width: 2
  }),
  {},
  "Estados selecionados"
);

Map.addLayer(
  areaEstudoFeature.style({
    color: "FF0000",
    fillColor: "FF000022",
    width: 2
  }),
  {},
  "Área efetiva do estudo"
);

Map.addLayer(
  PONTOS_REFERENCIA,
  {color: "FFFFFF"},
  "Pontos de validação das coleções"
);

if (MOSTRAR_MUNICIPIOS_NO_MAPA) {
  Map.addLayer(
    municipiosSelecionados.style({
      color: "FFD700",
      fillColor: "00000000",
      width: 1
    }),
    {},
    "Municípios intersectados"
  );
}

// ----------------------------------------------------------------------------
// 11. EXPORTAÇÕES
// ----------------------------------------------------------------------------

Export.table.toDrive({
  collection: resumoEstados.sort("sigla_uf"),
  description: "v4_resumo_territorial_estados",
  folder: PASTA_DRIVE,
  fileNamePrefix: "v4_resumo_territorial_estados",
  fileFormat: "CSV"
});

Export.table.toDrive({
  collection: municipiosCandidatosExportacao,
  description: "v4_municipios_candidatos_bioma_amazonia",
  folder: PASTA_DRIVE,
  fileNamePrefix: "v4_municipios_candidatos_bioma_amazonia",
  fileFormat: "CSV"
});

Export.table.toDrive({
  collection: disponibilidadeSentinelPorEstado,
  description: "v4_disponibilidade_sentinel_cloudscore",
  folder: PASTA_DRIVE,
  fileNamePrefix: "v4_disponibilidade_sentinel_cloudscore",
  fileFormat: "CSV"
});

print("============================================================");
print("VALIDAÇÃO LEVE V4 CONFIGURADA.");
print("As fontes e bandas são validadas sem consultar toda a coleção");
print("Sentinel-2 sobre os 4 milhões de km² de uma só vez.");
print("Execute as três tarefas na aba Tasks.");
print("Nenhuma amostra de treinamento foi gerada.");
print("============================================================");
