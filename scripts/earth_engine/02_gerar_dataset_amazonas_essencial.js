// ======================================================
// DATASET AMAZONAS — RISCO DE SUPRESSÃO DA VEGETAÇÃO SECUNDÁRIA
// Versão essencial e otimizada para o Google Earth Engine
// ======================================================
//
// Unidade amostral:
// ponto localizado em vegetação secundária no ano-base.
//
// Classe:
// 0 = vegetação secundária persistente nos três anos seguintes;
// 1 = vegetação secundária suprimida em pelo menos um dos três anos.
//
// Recorte:
// 42 municípios do Amazonas com disponibilidade mínima das duas
// classes nos anos-base de 2018 a 2021.
//
// Execução:
// - escolha um ano-base;
// - o script cria sete tarefas, uma por lote de municípios;
// - execute no máximo duas tarefas simultaneamente.
//
// ======================================================


// ------------------------------------------------------
// 1. CONFIGURAÇÕES
// ------------------------------------------------------

var ANO_PROCESSAR = 2018;

// Use [1, 2, 3, 4, 5, 6, 7] para criar todos os lotes do ano.
// Para repetir somente um lote, use, por exemplo, [4].
var LOTES_PROCESSAR = [
  1,
  2,
  3,
  4,
  5,
  6,
  7
];

var AMOSTRAS_POR_CLASSE = 300;

var ESCALA_ATRIBUTOS_M = 30;
var MINIMO_OBSERVACOES_SENTINEL = 3;

var SEMENTE = 42;
var VALOR_AUSENTE = -9999;
var TILE_SCALE = 12;

var RAIO_CONTEXTO_CURTO_M = 300;
var RAIO_CONTEXTO_LONGO_M = 1000;
var MARGEM_PROCESSAMENTO_M = 1200;

var TOLERANCIA_GEOMETRIA_M = 100;

var PASTA_DRIVE =
  "TP2_IA_Dataset_Amazonas_Essencial";

var MOSTRAR_PREVIA_NO_MAPA = false;

if (
  ANO_PROCESSAR < 2018 ||
  ANO_PROCESSAR > 2021
) {
  throw new Error(
    "O ano-base deve estar entre 2018 e 2021."
  );
}


// ------------------------------------------------------
// 2. MUNICÍPIOS E DIVISÃO GEOGRÁFICA
// ------------------------------------------------------
//
// Os municípios foram divididos em lotes geograficamente próximos
// para reduzir a quantidade de imagens e regiões processadas por tarefa.
// ------------------------------------------------------

var LOTES_MUNICIPIOS = {
  1: [
    "Guajara",
    "Ipixuna",
    "Eirunepe",
    "Envira",
    "Pauini",
    "Boca Do Acre"
  ],

  2: [
    "Carauari",
    "Labrea",
    "Tefe",
    "Uarini",
    "Alvaraes",
    "Tapaua"
  ],

  3: [
    "Coari",
    "Canutama",
    "Humaita",
    "Caapiranga",
    "Beruri",
    "Manicore"
  ],

  4: [
    "Manacapuru",
    "Manaquiri",
    "Iranduba",
    "Novo Aripuana",
    "Manaus",
    "Careiro"
  ],

  5: [
    "Presidente Figueiredo",
    "Rio Preto Da Eva",
    "Careiro Da Varzea",
    "Borba",
    "Autazes",
    "Apui"
  ],

  6: [
    "Urucara",
    "Itacoatiara",
    "Sao Sebastiao Do Uatuma",
    "Itapiranga",
    "Nova Olinda Do Norte",
    "Silves"
  ],

  7: [
    "Maues",
    "Urucurituba",
    "Boa Vista Do Ramos",
    "Nhamunda",
    "Barreirinha",
    "Parintins"
  ]
};

var MUNICIPIOS_VALIDACAO = [
  "Apui",
  "Boca Do Acre",
  "Humaita",
  "Itacoatiara",
  "Manaus",
  "Parintins",
  "Presidente Figueiredo"
];

var MUNICIPIOS_TESTE = [
  "Borba",
  "Careiro",
  "Ipixuna",
  "Labrea",
  "Novo Aripuana",
  "Silves",
  "Tefe"
];

var MUNICIPIOS_TODOS = [];

Object.keys(
  LOTES_MUNICIPIOS
).forEach(
  function (numeroLote) {
    MUNICIPIOS_TODOS =
      MUNICIPIOS_TODOS.concat(
        LOTES_MUNICIPIOS[numeroLote]
      );
  }
);

var LISTA_VALIDACAO =
  ee.List(MUNICIPIOS_VALIDACAO);

var LISTA_TESTE =
  ee.List(MUNICIPIOS_TESTE);

function definirConjunto(
  nomeMunicipio
) {
  return ee.String(
    ee.Algorithms.If(
      LISTA_VALIDACAO.contains(
        nomeMunicipio
      ),
      "validacao",
      ee.Algorithms.If(
        LISTA_TESTE.contains(
          nomeMunicipio
        ),
        "teste",
        "treino"
      )
    )
  );
}


// ------------------------------------------------------
// 3. ATRIBUTOS
// ------------------------------------------------------
//
// Foram removidas operações de alto custo e baixa confiabilidade:
// - distâncias com fastDistanceTransform;
// - tamanho de fragmento calculado localmente;
// - densidade de borda;
// - janelas de 3000 m;
// - cálculo iterativo da idade da vegetação.
//
// As janelas de contexto usam kernel quadrado, compatível com
// a otimização boxcar do reduceNeighborhood.
//
// A orientação da vertente é representada por seno e cosseno.
// ------------------------------------------------------

var BANDAS_ATRIBUTOS = [
  "altitude_m",
  "declividade_graus",
  "orientacao_seno",
  "orientacao_cosseno",

  "b2_azul",
  "b3_verde",
  "b4_vermelho",
  "b8_nir",
  "b11_swir1",
  "b12_swir2",

  "ndvi",
  "nbr",
  "ndmi",
  "evi",
  "amplitude_ndvi",
  "amplitude_nbr",
  "observacoes_sentinel_ano_base",

  "ndvi_ano_anterior",
  "nbr_ano_anterior",
  "ndmi_ano_anterior",
  "observacoes_sentinel_ano_anterior",

  "delta_ndvi_1ano",
  "delta_nbr_1ano",
  "delta_ndmi_1ano",

  "precipitacao_anual_mm",
  "meses_secos_lt_100mm",
  "temperatura_media_c",
  "umidade_solo_media",

  "fogos_ultimos_3_anos",
  "frequencia_fogo_ate_ano_base",
  "anos_desde_ultimo_fogo",

  "floresta_entorno_300m_pct",
  "antropica_entorno_300m_pct",
  "vegetacao_secundaria_entorno_300m_pct",

  "floresta_entorno_1000m_pct",
  "pastagem_entorno_1000m_pct",
  "agricultura_entorno_1000m_pct",
  "antropica_entorno_1000m_pct",
  "vegetacao_secundaria_entorno_1000m_pct",
  "expansao_antropica_3anos_entorno_1000m_pct"
];

var COLUNAS_EXPORTAR = [
  "id_amostra",
  "classe",
  "estado",
  "municipio",
  "conjunto",
  "lote",
  "ano_base",
  "ano_inicio_resultado",
  "ano_fim_resultado",
  "longitude",
  "latitude",
  "bloco_espacial",
  "bloco_espaco_temporal"
].concat(
  BANDAS_ATRIBUTOS
);


// ------------------------------------------------------
// 4. ASSETS
// ------------------------------------------------------

var ASSET_BIOMAS =
  "projects/tp2-vegetacao-secundaria/assets/biomas_250mil";

var produtoVegetacaoSecundaria =
  ee.Image(
    "projects/mapbiomas-public/assets/brazil/lulc/" +
    "collection10_1/" +
    "mapbiomas_brazil_collection10_1_" +
    "deforestation_secondary_vegetation_v3"
  );

var coberturaMapBiomas =
  ee.Image(
    "projects/mapbiomas-public/assets/brazil/lulc/" +
    "collection10_1/" +
    "mapbiomas_brazil_collection10_1_coverage_v1"
  );

var fogoAnual =
  ee.Image(
    "projects/mapbiomas-public/assets/brazil/fire/" +
    "collection5/" +
    "mapbiomas_fire_collection5_annual_burned_v1"
  );

var frequenciaFogo =
  ee.Image(
    "projects/mapbiomas-public/assets/brazil/fire/" +
    "collection5/" +
    "mapbiomas_fire_collection5_fire_frequency_v1"
  );

var anoUltimoFogo =
  ee.Image(
    "projects/mapbiomas-public/assets/brazil/fire/" +
    "collection5/" +
    "mapbiomas_fire_collection5_year_last_fire_v1"
  );


// ------------------------------------------------------
// 5. LIMITES TERRITORIAIS
// ------------------------------------------------------

var biomas =
  ee.FeatureCollection(
    ASSET_BIOMAS
  );

var biomaAmazonia =
  biomas.filter(
    ee.Filter.eq(
      "Bioma",
      "Amazônia"
    )
  );

var geometriaBiomaAmazonia =
  biomaAmazonia.geometry();

var municipiosGaul =
  ee.FeatureCollection(
    "FAO/GAUL/2015/level2"
  )
    .filter(
      ee.Filter.eq(
        "ADM0_NAME",
        "Brazil"
      )
    )
    .filter(
      ee.Filter.eq(
        "ADM1_NAME",
        "Amazonas"
      )
    );

var municipiosAmazonasSelecionados =
  municipiosGaul.filter(
    ee.Filter.inList(
      "ADM2_NAME",
      MUNICIPIOS_TODOS
    )
  );


// ------------------------------------------------------
// 6. RELEVO
// ------------------------------------------------------

function criarAtributosRelevo() {
  var altitude =
    ee.Image(
      "USGS/SRTMGL1_003"
    )
      .select("elevation")
      .rename("altitude_m");

  var declividade =
    ee.Terrain
      .slope(altitude)
      .rename(
        "declividade_graus"
      );

  var orientacao =
    ee.Terrain
      .aspect(altitude);

  var orientacaoRadianos =
    orientacao.multiply(
      Math.PI / 180
    );

  var orientacaoSeno =
    orientacaoRadianos
      .sin()
      .rename(
        "orientacao_seno"
      );

  var orientacaoCosseno =
    orientacaoRadianos
      .cos()
      .rename(
        "orientacao_cosseno"
      );

  return altitude
    .addBands(declividade)
    .addBands(orientacaoSeno)
    .addBands(orientacaoCosseno);
}


// ------------------------------------------------------
// 7. SENTINEL-2
// ------------------------------------------------------

function mascararNuvensSentinel(
  imagem
) {
  var scl =
    imagem.select("SCL");

  var mascara =
    scl
      .neq(0)
      .and(scl.neq(1))
      .and(scl.neq(3))
      .and(scl.neq(7))
      .and(scl.neq(8))
      .and(scl.neq(9))
      .and(scl.neq(10))
      .and(scl.neq(11));

  return imagem
    .updateMask(mascara)
    .select([
      "B2",
      "B3",
      "B4",
      "B8",
      "B11",
      "B12"
    ])
    .divide(10000)
    .copyProperties(
      imagem,
      ["system:time_start"]
    );
}

function adicionarIndicesSentinel(
  imagem
) {
  var ndvi =
    imagem
      .normalizedDifference([
        "B8",
        "B4"
      ])
      .rename("ndvi_i");

  var nbr =
    imagem
      .normalizedDifference([
        "B8",
        "B12"
      ])
      .rename("nbr_i");

  var ndmi =
    imagem
      .normalizedDifference([
        "B8",
        "B11"
      ])
      .rename("ndmi_i");

  var evi =
    imagem.expression(
      "2.5 * ((nir - red) / " +
      "(nir + 6 * red - 7.5 * blue + 1))",
      {
        nir: imagem.select("B8"),
        red: imagem.select("B4"),
        blue: imagem.select("B2")
      }
    )
      .rename("evi_i");

  return imagem.addBands([
    ndvi,
    nbr,
    ndmi,
    evi
  ]);
}

function criarColecaoSentinel(
  ano,
  regiao
) {
  var inicio =
    ee.Date.fromYMD(
      ano,
      1,
      1
    );

  var fim =
    inicio.advance(
      1,
      "year"
    );

  return ee.ImageCollection(
    "COPERNICUS/S2_SR_HARMONIZED"
  )
    .filterBounds(regiao)
    .filterDate(inicio, fim)
    .filter(
      ee.Filter.lt(
        "CLOUDY_PIXEL_PERCENTAGE",
        80
      )
    )
    .map(
      mascararNuvensSentinel
    )
    .map(
      adicionarIndicesSentinel
    );
}

function criarAtributosSentinel(
  anoBase,
  regiao
) {
  var colecaoBase =
    criarColecaoSentinel(
      anoBase,
      regiao
    );

  var colecaoAnterior =
    criarColecaoSentinel(
      anoBase - 1,
      regiao
    );

  var bandasBase =
    colecaoBase
      .select([
        "B2",
        "B3",
        "B4",
        "B8",
        "B11",
        "B12"
      ])
      .median()
      .rename([
        "b2_azul",
        "b3_verde",
        "b4_vermelho",
        "b8_nir",
        "b11_swir1",
        "b12_swir2"
      ]);

  var indicesBase =
    colecaoBase
      .select([
        "ndvi_i",
        "nbr_i",
        "ndmi_i",
        "evi_i"
      ])
      .median()
      .rename([
        "ndvi",
        "nbr",
        "ndmi",
        "evi"
      ]);

  var percentis =
    colecaoBase
      .select([
        "ndvi_i",
        "nbr_i"
      ])
      .reduce(
        ee.Reducer.percentile([
          10,
          90
        ])
      );

  var amplitudeNdvi =
    percentis
      .select("ndvi_i_p90")
      .subtract(
        percentis.select(
          "ndvi_i_p10"
        )
      )
      .rename(
        "amplitude_ndvi"
      );

  var amplitudeNbr =
    percentis
      .select("nbr_i_p90")
      .subtract(
        percentis.select(
          "nbr_i_p10"
        )
      )
      .rename(
        "amplitude_nbr"
      );

  var observacoesBase =
    colecaoBase
      .select("B4")
      .count()
      .unmask(0)
      .rename(
        "observacoes_sentinel_ano_base"
      );

  var indicesAnterior =
    colecaoAnterior
      .select([
        "ndvi_i",
        "nbr_i",
        "ndmi_i"
      ])
      .median()
      .rename([
        "ndvi_ano_anterior",
        "nbr_ano_anterior",
        "ndmi_ano_anterior"
      ]);

  var observacoesAnterior =
    colecaoAnterior
      .select("B4")
      .count()
      .unmask(0)
      .rename(
        "observacoes_sentinel_ano_anterior"
      );

  var deltaNdvi =
    indicesBase
      .select("ndvi")
      .subtract(
        indicesAnterior.select(
          "ndvi_ano_anterior"
        )
      )
      .rename(
        "delta_ndvi_1ano"
      );

  var deltaNbr =
    indicesBase
      .select("nbr")
      .subtract(
        indicesAnterior.select(
          "nbr_ano_anterior"
        )
      )
      .rename(
        "delta_nbr_1ano"
      );

  var deltaNdmi =
    indicesBase
      .select("ndmi")
      .subtract(
        indicesAnterior.select(
          "ndmi_ano_anterior"
        )
      )
      .rename(
        "delta_ndmi_1ano"
      );

  var mascaraValida =
    observacoesBase
      .gte(
        MINIMO_OBSERVACOES_SENTINEL
      )
      .and(
        observacoesAnterior.gte(
          MINIMO_OBSERVACOES_SENTINEL
        )
      );

  var imagem =
    bandasBase
      .addBands(indicesBase)
      .addBands(amplitudeNdvi)
      .addBands(amplitudeNbr)
      .addBands(observacoesBase)
      .addBands(indicesAnterior)
      .addBands(observacoesAnterior)
      .addBands(deltaNdvi)
      .addBands(deltaNbr)
      .addBands(deltaNdmi);

  return {
    imagem: imagem,
    mascaraValida: mascaraValida
  };
}


// ------------------------------------------------------
// 8. CLIMA
// ------------------------------------------------------

function criarAtributosClimaticos(
  anoBase
) {
  var inicio =
    ee.Date.fromYMD(
      anoBase,
      1,
      1
    );

  var fim =
    inicio.advance(
      1,
      "year"
    );

  var chirps =
    ee.ImageCollection(
      "UCSB-CHG/CHIRPS/DAILY"
    )
      .filterDate(
        inicio,
        fim
      )
      .select(
        "precipitation"
      );

  var precipitacaoAnual =
    chirps
      .sum()
      .rename(
        "precipitacao_anual_mm"
      );

  var meses =
    ee.List.sequence(
      1,
      12
    );

  var precipitacaoMensal =
    ee.ImageCollection.fromImages(
      meses.map(
        function (mes) {
          var inicioMes =
            ee.Date.fromYMD(
              anoBase,
              mes,
              1
            );

          var fimMes =
            inicioMes.advance(
              1,
              "month"
            );

          return chirps
            .filterDate(
              inicioMes,
              fimMes
            )
            .sum()
            .rename(
              "precipitacao_mensal"
            );
        }
      )
    );

  var mesesSecos =
    precipitacaoMensal
      .map(
        function (imagem) {
          return imagem
            .lt(100)
            .rename(
              "mes_seco"
            );
        }
      )
      .sum()
      .rename(
        "meses_secos_lt_100mm"
      )
      .toByte();

  var era5 =
    ee.ImageCollection(
      "ECMWF/ERA5_LAND/MONTHLY_AGGR"
    )
      .filterDate(
        inicio,
        fim
      );

  var temperaturaMedia =
    era5
      .select(
        "temperature_2m"
      )
      .mean()
      .subtract(273.15)
      .rename(
        "temperatura_media_c"
      );

  var umidadeSolo =
    era5
      .select(
        "volumetric_soil_water_layer_1"
      )
      .mean()
      .rename(
        "umidade_solo_media"
      );

  return precipitacaoAnual
    .addBands(mesesSecos)
    .addBands(temperaturaMedia)
    .addBands(umidadeSolo);
}


// ------------------------------------------------------
// 9. FOGO
// ------------------------------------------------------

function criarAtributosFogo(
  anoBase
) {
  var queimouAno1 =
    fogoAnual
      .select(
        "burned_area_" +
        (anoBase - 2)
      )
      .unmask(0)
      .gt(0);

  var queimouAno2 =
    fogoAnual
      .select(
        "burned_area_" +
        (anoBase - 1)
      )
      .unmask(0)
      .gt(0);

  var queimouAno3 =
    fogoAnual
      .select(
        "burned_area_" +
        anoBase
      )
      .unmask(0)
      .gt(0);

  var fogosUltimos3Anos =
    queimouAno1
      .add(queimouAno2)
      .add(queimouAno3)
      .rename(
        "fogos_ultimos_3_anos"
      )
      .toByte();

  var frequenciaAteAno =
    frequenciaFogo
      .select(
        "fire_frequency_1985_" +
        anoBase
      )
      .unmask(0)
      .rename(
        "frequencia_fogo_ate_ano_base"
      )
      .toInt16();

  var ultimoFogo =
    anoUltimoFogo
      .select(
        "classification_" +
        anoBase
      )
      .unmask(0);

  var anosSemRegistro =
    anoBase - 1985 + 1;

  var anosDesdeUltimoFogo =
    ee.Image.constant(
      anosSemRegistro
    )
      .where(
        ultimoFogo.gt(0),
        ee.Image.constant(
          anoBase
        ).subtract(
          ultimoFogo
        )
      )
      .rename(
        "anos_desde_ultimo_fogo"
      )
      .toInt16();

  return fogosUltimos3Anos
    .addBands(frequenciaAteAno)
    .addBands(
      anosDesdeUltimoFogo
    );
}


// ------------------------------------------------------
// 10. CONTEXTO DA PAISAGEM
// ------------------------------------------------------

function criarMascaraClasses(
  cobertura,
  classes,
  nome
) {
  var valores =
    classes.map(
      function () {
        return 1;
      }
    );

  return cobertura
    .remap(
      classes,
      valores,
      0
    )
    .unmask(0)
    .rename(nome);
}

function criarMediaEntorno(
  imagem,
  raioM,
  nomesSaida
) {
  var kernel =
    ee.Kernel.square({
      radius: raioM,
      units: "meters",
      normalize: false
    });

  return imagem
    .reduceNeighborhood({
      reducer:
        ee.Reducer.mean(),
      kernel:
        kernel,
      inputWeight:
        "mask",
      skipMasked:
        false,
      optimization:
        "boxcar"
    })
    .multiply(100)
    .rename(
      nomesSaida
    );
}

function criarAtributosContexto(
  anoBase,
  vegetacaoBase,
  regiaoProcessamento
) {
  var coberturaBase =
    coberturaMapBiomas
      .select(
        "classification_" +
        anoBase
      )
      .clip(
        regiaoProcessamento
      );

  var coberturaT3 =
    coberturaMapBiomas
      .select(
        "classification_" +
        (anoBase - 3)
      )
      .clip(
        regiaoProcessamento
      );

  var classesFloresta = [
    3,
    4,
    5,
    6,
    49
  ];

  var classesAgricultura = [
    18,
    19,
    20,
    35,
    36,
    39,
    40,
    41,
    46,
    47,
    48,
    62
  ];

  var classesAntropicas = [
    9,
    14,
    15,
    18,
    19,
    20,
    21,
    22,
    24,
    25,
    30,
    31,
    35,
    36,
    39,
    40,
    41,
    46,
    47,
    48,
    62,
    75
  ];

  var floresta =
    criarMascaraClasses(
      coberturaBase,
      classesFloresta,
      "floresta"
    );

  var pastagem =
    coberturaBase
      .eq(15)
      .unmask(0)
      .rename(
        "pastagem"
      );

  var agricultura =
    criarMascaraClasses(
      coberturaBase,
      classesAgricultura,
      "agricultura"
    );

  var antropica =
    criarMascaraClasses(
      coberturaBase,
      classesAntropicas,
      "antropica"
    );

  var antropicaT3 =
    criarMascaraClasses(
      coberturaT3,
      classesAntropicas,
      "antropica_t3"
    );

  var secundaria =
    vegetacaoBase
      .unmask(0)
      .clip(
        regiaoProcessamento
      )
      .rename(
        "vegetacao_secundaria"
      );

  var contexto300 =
    criarMediaEntorno(
      floresta
        .addBands(antropica)
        .addBands(secundaria),
      RAIO_CONTEXTO_CURTO_M,
      [
        "floresta_entorno_300m_pct",
        "antropica_entorno_300m_pct",
        "vegetacao_secundaria_entorno_300m_pct"
      ]
    );

  var expansaoAntropica3 =
    antropica
      .and(
        antropicaT3.not()
      )
      .rename(
        "expansao_antropica_3anos"
      );

  var contexto1000 =
    criarMediaEntorno(
      floresta
        .addBands(pastagem)
        .addBands(agricultura)
        .addBands(antropica)
        .addBands(secundaria)
        .addBands(
          expansaoAntropica3
        ),
      RAIO_CONTEXTO_LONGO_M,
      [
        "floresta_entorno_1000m_pct",
        "pastagem_entorno_1000m_pct",
        "agricultura_entorno_1000m_pct",
        "antropica_entorno_1000m_pct",
        "vegetacao_secundaria_entorno_1000m_pct",
        "expansao_antropica_3anos_entorno_1000m_pct"
      ]
    );

  return contexto300
    .addBands(contexto1000);
}


// ------------------------------------------------------
// 11. RÓTULOS
// ------------------------------------------------------

function criarRotulos(
  anoBase
) {
  var ano1 =
    anoBase + 1;

  var ano2 =
    anoBase + 2;

  var ano3 =
    anoBase + 3;

  var vegetacaoBase =
    produtoVegetacaoSecundaria
      .select(
        "classification_" +
        anoBase
      )
      .eq(3)
      .unmask(0);

  var supressaoFutura =
    produtoVegetacaoSecundaria
      .select(
        "classification_" +
        ano1
      )
      .eq(6)
      .or(
        produtoVegetacaoSecundaria
          .select(
            "classification_" +
            ano2
          )
          .eq(6)
      )
      .or(
        produtoVegetacaoSecundaria
          .select(
            "classification_" +
            ano3
          )
          .eq(6)
      )
      .and(
        vegetacaoBase
      )
      .rename(
        "supressao_futura"
      );

  var persistente =
    vegetacaoBase
      .and(
        produtoVegetacaoSecundaria
          .select(
            "classification_" +
            ano1
          )
          .eq(3)
      )
      .and(
        produtoVegetacaoSecundaria
          .select(
            "classification_" +
            ano2
          )
          .eq(3)
      )
      .and(
        produtoVegetacaoSecundaria
          .select(
            "classification_" +
            ano3
          )
          .eq(3)
      )
      .rename(
        "persistente"
      );

  var mascaraValida =
    persistente.or(
      supressaoFutura
    );

  var classe =
    ee.Image(0)
      .where(
        supressaoFutura.eq(1),
        1
      )
      .updateMask(
        mascaraValida
      )
      .rename(
        "classe"
      )
      .toByte();

  return {
    vegetacaoBase:
      vegetacaoBase,
    classe:
      classe
  };
}


// ------------------------------------------------------
// 12. IMAGEM FINAL
// ------------------------------------------------------

function criarImagemAtributos(
  anoBase,
  regiaoProcessamento
) {
  var relevo =
    criarAtributosRelevo();

  var sentinel =
    criarAtributosSentinel(
      anoBase,
      regiaoProcessamento
    );

  var clima =
    criarAtributosClimaticos(
      anoBase
    );

  var fogo =
    criarAtributosFogo(
      anoBase
    );

  var rotulos =
    criarRotulos(
      anoBase
    );

  var contexto =
    criarAtributosContexto(
      anoBase,
      rotulos.vegetacaoBase,
      regiaoProcessamento
    );

  var atributos =
    relevo
      .addBands(
        sentinel.imagem
      )
      .addBands(clima)
      .addBands(fogo)
      .addBands(contexto)
      .select(
        BANDAS_ATRIBUTOS
      )
      .toFloat()
      .clip(
        regiaoProcessamento
      )
      .unmask(
        VALOR_AUSENTE
      );

  var classeValida =
    rotulos.classe
      .updateMask(
        sentinel.mascaraValida
      )
      .clip(
        regiaoProcessamento
      );

  return {
    atributos:
      atributos,
    classe:
      classeValida
  };
}


// ------------------------------------------------------
// 13. METADADOS
// ------------------------------------------------------

function adicionarMetadados(
  amostra,
  municipio,
  anoBase,
  numeroLote
) {
  var coordenadas =
    amostra
      .geometry()
      .coordinates();

  var longitude =
    ee.Number(
      coordenadas.get(0)
    );

  var latitude =
    ee.Number(
      coordenadas.get(1)
    );

  var blocoLongitude =
    longitude
      .multiply(100)
      .floor();

  var blocoLatitude =
    latitude
      .multiply(100)
      .floor();

  var blocoEspacial =
    blocoLongitude
      .format("%.0f")
      .cat("_")
      .cat(
        blocoLatitude.format(
          "%.0f"
        )
      );

  var blocoEspacoTemporal =
    blocoEspacial
      .cat("_")
      .cat(
        ee.Number(
          anoBase
        ).format("%.0f")
      );

  var nomeMunicipio =
    ee.String(
      municipio.get(
        "municipio"
      )
    );

  var classe =
    ee.Number(
      amostra.get(
        "classe"
      )
    );

  var idAmostra =
    ee.String(
      "Amazonas"
    )
      .cat("_")
      .cat(
        nomeMunicipio
      )
      .cat("_")
      .cat(
        ee.Number(
          anoBase
        ).format("%.0f")
      )
      .cat("_c")
      .cat(
        classe.format("%.0f")
      )
      .cat("_x")
      .cat(
        longitude.format("%.6f")
      )
      .cat("_y")
      .cat(
        latitude.format("%.6f")
      );

  return amostra.set({
    id_amostra:
      idAmostra,
    estado:
      "Amazonas",
    municipio:
      nomeMunicipio,
    conjunto:
      municipio.get(
        "conjunto"
      ),
    lote:
      numeroLote,
    ano_base:
      anoBase,
    ano_inicio_resultado:
      anoBase + 1,
    ano_fim_resultado:
      anoBase + 3,
    longitude:
      longitude,
    latitude:
      latitude,
    bloco_espacial:
      blocoEspacial,
    bloco_espaco_temporal:
      blocoEspacoTemporal
  });
}


// ------------------------------------------------------
// 14. AMOSTRAGEM E EXPORTAÇÃO
// ------------------------------------------------------

function criarExportacaoLote(
  numeroLote
) {
  var nomesLote =
    LOTES_MUNICIPIOS[
      numeroLote
    ];

  if (!nomesLote) {
    throw new Error(
      "Lote inválido: " +
      numeroLote
    );
  }

  var municipiosLote =
    municipiosGaul
      .filter(
        ee.Filter.inList(
          "ADM2_NAME",
          nomesLote
        )
      )
      .map(
        function (municipio) {
          var nomeMunicipio =
            ee.String(
              municipio.get(
                "ADM2_NAME"
              )
            );

          return municipio.set({
            municipio:
              nomeMunicipio,
            estado:
              "Amazonas",
            conjunto:
              definirConjunto(
                nomeMunicipio
              )
          });
        }
      );

  var areaLote =
    municipiosLote
      .geometry()
      .intersection(
        geometriaBiomaAmazonia,
        ee.ErrorMargin(
          TOLERANCIA_GEOMETRIA_M
        )
      );

  var regiaoProcessamento =
    areaLote.buffer(
      MARGEM_PROCESSAMENTO_M
    );

  var imagemFinal =
    criarImagemAtributos(
      ANO_PROCESSAR,
      regiaoProcessamento
    );

  var amostras =
    ee.FeatureCollection(
      municipiosLote.iterate(
        function (
          item,
          acumulado
        ) {
          var municipio =
            ee.Feature(item);

          var resultado =
            ee.FeatureCollection(
              acumulado
            );

          var regiaoMunicipio =
            municipio
              .geometry()
              .intersection(
                geometriaBiomaAmazonia,
                ee.ErrorMargin(
                  TOLERANCIA_GEOMETRIA_M
                )
              );

          var pontosClasses =
            imagemFinal.classe
              .stratifiedSample({
                numPoints:
                  AMOSTRAS_POR_CLASSE,
                classBand:
                  "classe",
                classValues: [
                  0,
                  1
                ],
                classPoints: [
                  AMOSTRAS_POR_CLASSE,
                  AMOSTRAS_POR_CLASSE
                ],
                region:
                  regiaoMunicipio,
                scale:
                  ESCALA_ATRIBUTOS_M,
                seed:
                  SEMENTE +
                  ANO_PROCESSAR +
                  numeroLote * 100,
                geometries:
                  true,
                tileScale:
                  TILE_SCALE,
                dropNulls:
                  true
              });

          var amostrasMunicipio =
            imagemFinal.atributos
              .sampleRegions({
                collection:
                  pontosClasses,
                properties: [
                  "classe"
                ],
                scale:
                  ESCALA_ATRIBUTOS_M,
                geometries:
                  true,
                tileScale:
                  TILE_SCALE
              })
              .map(
                function (amostra) {
                  return adicionarMetadados(
                    amostra,
                    municipio,
                    ANO_PROCESSAR,
                    numeroLote
                  );
                }
              );

          return resultado.merge(
            amostrasMunicipio
          );
        },
        ee.FeatureCollection([])
      )
    );

  var amostrasSemGeometria =
    amostras.map(
      function (registro) {
        return ee.Feature(
          null,
          registro.toDictionary(
            COLUNAS_EXPORTAR
          )
        );
      }
    );

  var numeroLoteTexto =
    (
      numeroLote < 10
        ? "0"
        : ""
    ) + numeroLote;

  var nomeExportacao =
    "dataset_amazonas_essencial_" +
    ANO_PROCESSAR +
    "_lote_" +
    numeroLoteTexto;

  Export.table.toDrive({
    collection:
      amostrasSemGeometria,
    description:
      nomeExportacao,
    folder:
      PASTA_DRIVE,
    fileNamePrefix:
      nomeExportacao,
    fileFormat:
      "CSV",
    selectors:
      COLUNAS_EXPORTAR
  });

  print(
    "Tarefa criada:",
    nomeExportacao
  );

  print(
    "Municípios do lote " +
    numeroLote + ":",
    municipiosLote
      .aggregate_array(
        "municipio"
      )
      .sort()
  );

  print(
    "Máximo esperado no lote " +
    numeroLote + ":",
    nomesLote.length *
    AMOSTRAS_POR_CLASSE *
    2
  );
}


// ------------------------------------------------------
// 15. EXECUÇÃO
// ------------------------------------------------------

print(
  "Ano-base:",
  ANO_PROCESSAR
);

print(
  "Quantidade de atributos:",
  BANDAS_ATRIBUTOS.length
);

print(
  "Municípios selecionados:",
  MUNICIPIOS_TODOS.length
);

print(
  "Máximo esperado para o ano:",
  MUNICIPIOS_TODOS.length *
  AMOSTRAS_POR_CLASSE *
  2
);

LOTES_PROCESSAR.forEach(
  function (numeroLote) {
    criarExportacaoLote(
      numeroLote
    );
  }
);


// ------------------------------------------------------
// 16. MAPA
// ------------------------------------------------------

Map.clear();

Map.centerObject(
  municipiosAmazonasSelecionados,
  6
);

Map.addLayer(
  municipiosAmazonasSelecionados.style({
    color:
      "FFFF00",
    fillColor:
      "00000000",
    width:
      1
  }),
  {},
  "42 municípios selecionados"
);

if (
  MOSTRAR_PREVIA_NO_MAPA
) {
  var primeiroLote =
    LOTES_PROCESSAR[0];

  var municipiosPrevia =
    municipiosGaul.filter(
      ee.Filter.inList(
        "ADM2_NAME",
        LOTES_MUNICIPIOS[
          primeiroLote
        ]
      )
    );

  Map.addLayer(
    municipiosPrevia.style({
      color:
        "FF0000",
      fillColor:
        "00000000",
      width:
        2
    }),
    {},
    "Lote de prévia"
  );
}
