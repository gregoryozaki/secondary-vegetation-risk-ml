// ============================================================================
// 01 - INVENTARIO OTIMIZADO DE AMOSTRAS VALIDAS - DATASET V4.3
// Bioma Amazonia em AC, AM, AP, MT, PA, RO e RR
//
// Principais mudancas:
// - usa o limite oficial IBGE 2025;
// - processa poucos municipios por tarefa;
// - nao calcula medianas Sentinel nem seis bandas espectrais no inventario;
// - conta blocos espaciais de 300 m, em vez de todos os pixels de 30 m;
// - evita duas reducoes estaduais completas que causavam timeout.
//
// Este script NAO gera o dataset final.
// ============================================================================

// -----------------------------------------------------------------------------
// 1. CONFIGURACOES
// -----------------------------------------------------------------------------

var ESTADO_PROCESSAR = "Acre";
var ANO_PROCESSAR = 2019;

// Cada tarefa processa apenas um lote pequeno.
var LOTE_PROCESSAR = 1;
var MUNICIPIOS_POR_LOTE = 4;

var AMOSTRAS_ALVO_POR_CLASSE = 100;
var MINIMO_AMOSTRAS_SECUNDARIO = 50;

var MINIMO_OBSERVACOES_SENTINEL = 3;
var LIMIAR_CLOUD_SCORE_CDF = 0.60;
var LIMITE_NUVENS_CENA_PCT = 80;

var APLICAR_FILTRO_BORDA = true;
var RAIO_FILTRO_BORDA_PIXELS = 1;

var ESCALA_REFERENCIA_M = 30;
var TAMANHO_BLOCO_M = 300;
var TOLERANCIA_GEOMETRIA_M = 100;

var TILE_SCALE = 16;
var PASTA_DRIVE = "TP2_IA_Bioma_Amazonia_V4_Inventario";

// Asset que deve ser criado com o ZIP oficial IBGE 2025.
var ASSET_BIOMAS =
  "projects/tp2-vegetacao-secundaria/assets/biomas_250mil_2025";

// O shapefile IBGE 2025 possui CD_BIOMA e NM_BIOMA.
var CAMPO_CODIGO_BIOMA = "CD_BIOMA";
var CODIGO_BIOMA_AMAZONIA = "1";

var ASSET_VEGETACAO_SECUNDARIA =
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
  "mapbiomas_brazil_collection10_1_deforestation_secondary_vegetation_v3";

var COLECAO_SENTINEL = "COPERNICUS/S2_SR_HARMONIZED";
var COLECAO_CLOUD_SCORE =
  "GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED";

var SIGLAS_POR_ESTADO = {
  "Acre": "AC",
  "Amazonas": "AM",
  "Amapa": "AP",
  "Mato Grosso": "MT",
  "Para": "PA",
  "Rondonia": "RO",
  "Roraima": "RR"
};

var SIGLA_PROCESSAR = SIGLAS_POR_ESTADO[ESTADO_PROCESSAR];

if (SIGLA_PROCESSAR === undefined) {
  throw new Error("Estado invalido na configuracao.");
}

if (ANO_PROCESSAR < 2018 || ANO_PROCESSAR > 2021) {
  throw new Error("Ano-base invalido.");
}

if (LOTE_PROCESSAR < 1 || MUNICIPIOS_POR_LOTE < 1) {
  throw new Error("Configuracao de lote invalida.");
}

// -----------------------------------------------------------------------------
// 2. RECORTE TERRITORIAL
// -----------------------------------------------------------------------------

var biomas = ee.FeatureCollection(ASSET_BIOMAS);

var biomaAmazonia = biomas.filter(
  ee.Filter.eq(CAMPO_CODIGO_BIOMA, CODIGO_BIOMA_AMAZONIA)
);

var geometriaBioma = biomaAmazonia
  .geometry()
  .simplify(TOLERANCIA_GEOMETRIA_M);

var estado = ee
  .FeatureCollection("FAO/GAUL/2015/level1")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.eq("ADM1_NAME", ESTADO_PROCESSAR));

var municipiosEstado = ee
  .FeatureCollection("FAO/GAUL/2015/level2")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.eq("ADM1_NAME", ESTADO_PROCESSAR))
  .filterBounds(geometriaBioma)
  .sort("ADM2_NAME");

var totalMunicipios = municipiosEstado.size();

var inicioLote = (LOTE_PROCESSAR - 1) * MUNICIPIOS_POR_LOTE;

var listaLote = municipiosEstado.toList(
  MUNICIPIOS_POR_LOTE,
  inicioLote
);

var municipiosLote = ee.FeatureCollection(listaLote)
  .map(function (municipio) {
    municipio = ee.Feature(municipio);

    var geometriaNoBioma = municipio
      .geometry()
      .intersection(
        geometriaBioma,
        ee.ErrorMargin(TOLERANCIA_GEOMETRIA_M)
      );

    return ee.Feature(geometriaNoBioma, {
      chave_municipio: ee.String(ESTADO_PROCESSAR)
        .cat("|")
        .cat(ee.String(municipio.get("ADM2_NAME"))),
      codigo_gaul: municipio.get("ADM2_CODE"),
      sigla_uf: SIGLA_PROCESSAR,
      estado: ESTADO_PROCESSAR,
      municipio: municipio.get("ADM2_NAME"),
      area_bioma_km2: geometriaNoBioma
        .area(TOLERANCIA_GEOMETRIA_M)
        .divide(1e6)
    });
  })
  .filter(ee.Filter.gt("area_bioma_km2", 0));

var regiaoLote = municipiosLote
  .geometry()
  .simplify(TOLERANCIA_GEOMETRIA_M);

var mascaraBioma = ee.Image.constant(1)
  .clip(geometriaBioma)
  .selfMask();

// -----------------------------------------------------------------------------
// 3. SENTINEL-2: SOMENTE CONTAGEM DE OBSERVACOES VALIDAS
// -----------------------------------------------------------------------------

function prepararBandaContagem(imagem) {
  var scl = imagem.select("SCL");

  var mascaraScl = scl
    .neq(0)
    .and(scl.neq(1))
    .and(scl.neq(3))
    .and(scl.neq(7))
    .and(scl.neq(8))
    .and(scl.neq(9))
    .and(scl.neq(10))
    .and(scl.neq(11));

  var mascaraCloudScore = imagem
    .select("cs_cdf")
    .gte(LIMIAR_CLOUD_SCORE_CDF);

  return imagem
    .select("B4")
    .updateMask(mascaraScl.and(mascaraCloudScore))
    .rename("observacao_valida");
}

function criarDisponibilidadeSentinel(ano, regiao) {
  var inicio = ee.Date.fromYMD(ano, 1, 1);
  var fim = inicio.advance(1, "year");

  var sentinel = ee
    .ImageCollection(COLECAO_SENTINEL)
    .filterBounds(regiao)
    .filterDate(inicio, fim)
    .filter(
      ee.Filter.lt(
        "CLOUDY_PIXEL_PERCENTAGE",
        LIMITE_NUVENS_CENA_PCT
      )
    );

  var cloudScore = ee
    .ImageCollection(COLECAO_CLOUD_SCORE)
    .filterBounds(regiao)
    .filterDate(inicio, fim);

  var vinculada = sentinel
    .linkCollection(cloudScore, ["cs_cdf"])
    .map(prepararBandaContagem);

  var observacoes = vinculada
    .count()
    .unmask(0)
    .rename("observacoes_validas");

  return {
    mascara: observacoes
      .gte(MINIMO_OBSERVACOES_SENTINEL)
      .rename("sentinel_valido"),
    quantidadeImagens: sentinel.size()
  };
}

var sentinelBase = criarDisponibilidadeSentinel(
  ANO_PROCESSAR,
  regiaoLote
);

var sentinelAnterior = criarDisponibilidadeSentinel(
  ANO_PROCESSAR - 1,
  regiaoLote
);

var mascaraSentinel = sentinelBase
  .mascara
  .and(sentinelAnterior.mascara);

// -----------------------------------------------------------------------------
// 4. ROTULOS
// -----------------------------------------------------------------------------

var produtoVegetacao = ee.Image(
  ASSET_VEGETACAO_SECUNDARIA
);

var projecaoReferencia = produtoVegetacao
  .select("classification_" + ANO_PROCESSAR)
  .projection();

var projecaoBlocos = projecaoReferencia
  .atScale(TAMANHO_BLOCO_M);

function criarRotulos(anoBase) {
  var vegetacaoBase = produtoVegetacao
    .select("classification_" + anoBase)
    .eq(3)
    .unmask(0)
    .and(mascaraBioma);

  var vegetacao1 = produtoVegetacao
    .select("classification_" + (anoBase + 1))
    .eq(3)
    .unmask(0);

  var vegetacao2 = produtoVegetacao
    .select("classification_" + (anoBase + 2))
    .eq(3)
    .unmask(0);

  var vegetacao3 = produtoVegetacao
    .select("classification_" + (anoBase + 3))
    .eq(3)
    .unmask(0);

  var supressao1 = produtoVegetacao
    .select("classification_" + (anoBase + 1))
    .eq(6)
    .unmask(0);

  var supressao2 = produtoVegetacao
    .select("classification_" + (anoBase + 2))
    .eq(6)
    .unmask(0);

  var supressao3 = produtoVegetacao
    .select("classification_" + (anoBase + 3))
    .eq(6)
    .unmask(0);

  var classe0Bruta = vegetacaoBase
    .and(vegetacao1)
    .and(vegetacao2)
    .and(vegetacao3)
    .rename("classe_0_bruta");

  var classe1Bruta = vegetacaoBase
    .and(supressao1.or(supressao2).or(supressao3))
    .rename("classe_1_bruta");

  var classe0Borda = classe0Bruta;
  var classe1Borda = classe1Bruta;

  if (APLICAR_FILTRO_BORDA) {
    classe0Borda = classe0Bruta.focalMin({
      radius: RAIO_FILTRO_BORDA_PIXELS,
      kernelType: "square",
      units: "pixels"
    });

    classe1Borda = classe1Bruta.focalMin({
      radius: RAIO_FILTRO_BORDA_PIXELS,
      kernelType: "square",
      units: "pixels"
    });
  }

  return {
    classe0Bruta: classe0Bruta,
    classe1Bruta: classe1Bruta,
    classe0Borda: classe0Borda.rename("classe_0_borda"),
    classe1Borda: classe1Borda.rename("classe_1_borda"),
    classe0Valida: classe0Borda
      .and(mascaraSentinel)
      .rename("classe_0_valida"),
    classe1Valida: classe1Borda
      .and(mascaraSentinel)
      .rename("classe_1_valida")
  };
}

var rotulos = criarRotulos(ANO_PROCESSAR);

// -----------------------------------------------------------------------------
// 5. AGREGACAO PARA BLOCOS DE 300 M
// -----------------------------------------------------------------------------

function ocuparBlocos(imagem, nomeSaida) {
  return imagem
    .unmask(0)
    .clip(regiaoLote)
    .reduceResolution({
      reducer: ee.Reducer.max(),
      maxPixels: 1024
    })
    .reproject(projecaoBlocos)
    .gt(0)
    .rename(nomeSaida)
    .toByte();
}

var imagemBlocos = ocuparBlocos(
  rotulos.classe0Bruta,
  "blocos_classe_0_bruta"
)
  .addBands(
    ocuparBlocos(
      rotulos.classe1Bruta,
      "blocos_classe_1_bruta"
    )
  )
  .addBands(
    ocuparBlocos(
      rotulos.classe0Borda,
      "blocos_classe_0_borda"
    )
  )
  .addBands(
    ocuparBlocos(
      rotulos.classe1Borda,
      "blocos_classe_1_borda"
    )
  )
  .addBands(
    ocuparBlocos(
      rotulos.classe0Valida,
      "blocos_classe_0_validos"
    )
  )
  .addBands(
    ocuparBlocos(
      rotulos.classe1Valida,
      "blocos_classe_1_validos"
    )
  );

var contagens = imagemBlocos.reduceRegions({
  collection: municipiosLote,
  reducer: ee.Reducer.sum(),
  scale: TAMANHO_BLOCO_M,
  crs: projecaoBlocos,
  tileScale: TILE_SCALE,
  maxPixelsPerRegion: 100000000
});

// -----------------------------------------------------------------------------
// 6. RESULTADO FINAL
// -----------------------------------------------------------------------------

function numeroOuZero(valor) {
  return ee.Number(
    ee.Algorithms.If(
      ee.Algorithms.IsEqual(valor, null),
      0,
      valor
    )
  );
}

var inventario = contagens.map(function (municipio) {
  municipio = ee.Feature(municipio);

  var c0Bruta = numeroOuZero(
    municipio.get("blocos_classe_0_bruta")
  ).round();

  var c1Bruta = numeroOuZero(
    municipio.get("blocos_classe_1_bruta")
  ).round();

  var c0Borda = numeroOuZero(
    municipio.get("blocos_classe_0_borda")
  ).round();

  var c1Borda = numeroOuZero(
    municipio.get("blocos_classe_1_borda")
  ).round();

  var c0Valida = numeroOuZero(
    municipio.get("blocos_classe_0_validos")
  ).round();

  var c1Valida = numeroOuZero(
    municipio.get("blocos_classe_1_validos")
  ).round();

  var menorClasse = c0Valida.min(c1Valida);

  var recomendadas = menorClasse
    .min(AMOSTRAS_ALVO_POR_CLASSE)
    .floor();

  var retencao0 = ee.Number(
    ee.Algorithms.If(
      c0Bruta.gt(0),
      c0Valida.divide(c0Bruta).multiply(100),
      0
    )
  );

  var retencao1 = ee.Number(
    ee.Algorithms.If(
      c1Bruta.gt(0),
      c1Valida.divide(c1Bruta).multiply(100),
      0
    )
  );

  return ee.Feature(null, {
    chave_municipio: municipio.get("chave_municipio"),
    codigo_gaul: municipio.get("codigo_gaul"),
    sigla_uf: municipio.get("sigla_uf"),
    estado: municipio.get("estado"),
    municipio: municipio.get("municipio"),
    area_bioma_km2: municipio.get("area_bioma_km2"),

    ano_base: ANO_PROCESSAR,
    ano_inicio_resultado: ANO_PROCESSAR + 1,
    ano_fim_resultado: ANO_PROCESSAR + 3,

    lote: LOTE_PROCESSAR,
    municipios_por_lote: MUNICIPIOS_POR_LOTE,

    blocos_classe_0_bruta: c0Bruta,
    blocos_classe_1_bruta: c1Bruta,
    blocos_classe_0_borda: c0Borda,
    blocos_classe_1_borda: c1Borda,
    blocos_classe_0_validos: c0Valida,
    blocos_classe_1_validos: c1Valida,

    taxa_retencao_classe_0_pct: retencao0,
    taxa_retencao_classe_1_pct: retencao1,

    amostras_recomendadas_por_classe: recomendadas,
    apto_100_por_classe: recomendadas.gte(
      AMOSTRAS_ALVO_POR_CLASSE
    ),
    apto_50_por_classe: recomendadas.gte(
      MINIMO_AMOSTRAS_SECUNDARIO
    ),

    imagens_sentinel_ano_base:
      sentinelBase.quantidadeImagens,
    imagens_sentinel_ano_anterior:
      sentinelAnterior.quantidadeImagens,

    minimo_observacoes_sentinel:
      MINIMO_OBSERVACOES_SENTINEL,
    limiar_cloud_score_cdf:
      LIMIAR_CLOUD_SCORE_CDF,
    tamanho_bloco_m:
      TAMANHO_BLOCO_M
  });
});

// -----------------------------------------------------------------------------
// 7. CONSOLE E EXPORTACAO
// -----------------------------------------------------------------------------

print("============================================================");
print("INVENTARIO V4.3 OTIMIZADO");
print("Estado:", ESTADO_PROCESSAR);
print("Ano-base:", ANO_PROCESSAR);
print("Lote:", LOTE_PROCESSAR);
print("Municipios por lote:", MUNICIPIOS_POR_LOTE);
print("Total de municipios candidatos:", totalMunicipios);
print("Inicio do lote:", inicioLote);
print(
  "Municipios deste lote:",
  municipiosLote.aggregate_array("municipio")
);
print(
  "Imagens Sentinel ano-base no lote:",
  sentinelBase.quantidadeImagens
);
print(
  "Imagens Sentinel ano anterior no lote:",
  sentinelAnterior.quantidadeImagens
);
print("============================================================");

Map.clear();
Map.centerObject(municipiosLote, 7);

Map.addLayer(
  municipiosLote.style({
    color: "FFD700",
    fillColor: "00000000",
    width: 2
  }),
  {},
  "Municipios do lote"
);

var nomeExportacao =
  "inventario_v4_3_" +
  SIGLA_PROCESSAR +
  "_" +
  ANO_PROCESSAR +
  "_lote_" +
  ("0" + LOTE_PROCESSAR).slice(-2);

Export.table.toDrive({
  collection: inventario,
  description: nomeExportacao,
  folder: PASTA_DRIVE,
  fileNamePrefix: nomeExportacao,
  fileFormat: "CSV",
  selectors: [
    "chave_municipio",
    "codigo_gaul",
    "sigla_uf",
    "estado",
    "municipio",
    "area_bioma_km2",
    "ano_base",
    "ano_inicio_resultado",
    "ano_fim_resultado",
    "lote",
    "municipios_por_lote",
    "blocos_classe_0_bruta",
    "blocos_classe_1_bruta",
    "blocos_classe_0_borda",
    "blocos_classe_1_borda",
    "blocos_classe_0_validos",
    "blocos_classe_1_validos",
    "taxa_retencao_classe_0_pct",
    "taxa_retencao_classe_1_pct",
    "amostras_recomendadas_por_classe",
    "apto_100_por_classe",
    "apto_50_por_classe",
    "imagens_sentinel_ano_base",
    "imagens_sentinel_ano_anterior",
    "minimo_observacoes_sentinel",
    "limiar_cloud_score_cdf",
    "tamanho_bloco_m"
  ]
});
