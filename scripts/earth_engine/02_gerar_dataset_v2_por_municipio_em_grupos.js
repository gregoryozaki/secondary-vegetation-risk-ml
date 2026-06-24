// ======================================================
// DATASET V2 OTIMIZADO — RISCO DE SUPRESSÃO DA VEGETAÇÃO SECUNDÁRIA
// BIOMA AMAZÔNIA BRASILEIRO
// ======================================================
//
// EXECUÇÃO:
// - um estado por vez;
// - um ano-base por vez;
// - um município por vez;
// - atributos divididos em cinco tarefas menores.
//
// Cada arquivo contém as amostras de um único município.
// O conjunto treino/validação/teste é preservado nos metadados.
//
// Classe:
// 0 = vegetação secundária persistente nos 3 anos seguintes
// 1 = vegetação secundária suprimida em algum dos 3 anos
//
// ======================================================

// ------------------------------------------------------
// 1. CONFIGURAÇÕES QUE VOCÊ DEVE ALTERAR
// ------------------------------------------------------

var ESTADO_PROCESSAR = "Amapa";
var ANO_PROCESSAR = 2020;
var MUNICIPIO_PROCESSAR = "Ferreira Gomes";

// O script criará cinco tarefas independentes.
// Execute uma ou duas por vez na aba Tasks.
var GRUPOS_PROCESSAR = [
  "g1_espectral_relevo",
  "g2_clima_fogo",
  "g3_contexto_300_1000_expansao",
  "g4_contexto_3000",
  "g5_distancias_fragmentacao"
];

// Cada município foi previamente validado para possuir
// pelo menos 750 exemplos das duas classes nos 4 anos.
var AMOSTRAS_POR_CLASSE = 750;

var ESCALA_M = 30;
var SEMENTE = 42;
var VALOR_AUSENTE = -9999;

var LIMITE_DISTANCIA_PIXELS = 512;
var TOLERANCIA_GEOMETRIA_M = 100;

var MOSTRAR_PREVIA_NO_MAPA = false;

var PASTA_DRIVE = "TP2_IA_Dataset_V2";

// ------------------------------------------------------
// 2. MUNICÍPIOS SELECIONADOS
// ------------------------------------------------------

var CONFIGURACAO_MUNICIPIOS = {
  "Acre": {
    treino: [
      "Brasileia",
      "Manoel Urbano",
      "Porto Acre",
      "Porto Walter",
      "Xapuri"
    ],
    validacao: [
      "Senador Guiomard"
    ],
    teste: [
      "Mancio Lima"
    ]
  },

  "Amapa": {
    treino: [
      "Ferreira Gomes",
      "Porto Grande"
    ],
    validacao: [
      "Macapa"
    ],
    teste: [
      "Pedra Branca Do Amapari"
    ]
  },

  "Amazonas": {
    treino: [
      "Borba",
      "Careiro",
      "Labrea",
      "Novo Aripuana",
      "Tefe"
    ],
    validacao: [
      "Silves"
    ],
    teste: [
      "Ipixuna"
    ]
  },

  "Mato Grosso": {
    treino: [
      "Carlinda",
      "Cotriguacu",
      "Querencia",
      "Santo Afonso",
      "Tapurah"
    ],
    validacao: [
      "Mirassol D'oeste"
    ],
    teste: [
      "Confresa"
    ]
  },

  "Para": {
    treino: [
      "Inhangapi",
      "Jacunda",
      "Obidos",
      "Rio Maria",
      "Uruara"
    ],
    validacao: [
      "Cachoeira Do Piria"
    ],
    teste: [
      "Itaituba"
    ]
  },

  "Rondonia": {
    treino: [
      "Alta Floresta D'oeste",
      "Campo Novo De Rondonia",
      "Costa Marques",
      "Jaru",
      "Ministro Andreazza"
    ],
    validacao: [
      "Chupinguaia"
    ],
    teste: [
      "Candeias Do Jamari"
    ]
  },

  "Roraima": {
    treino: [
      "Bonfim",
      "Caracarai",
      "Iracema",
      "Normandia",
      "Rorainopolis"
    ],
    validacao: [
      "Caroebe"
    ],
    teste: [
      "Alto Alegre"
    ]
  }
};

var configuracaoEstado =
  CONFIGURACAO_MUNICIPIOS[ESTADO_PROCESSAR];

if (!configuracaoEstado) {
  throw new Error(
    "Estado inválido. Use: Acre, Amapa, Amazonas, " +
    "Mato Grosso, Para, Rondonia ou Roraima."
  );
}

if (
  ANO_PROCESSAR < 2018 ||
  ANO_PROCESSAR > 2021
) {
  throw new Error(
    "O ano-base deve estar entre 2018 e 2021."
  );
}

var nomesTreino = configuracaoEstado.treino;
var nomesValidacao = configuracaoEstado.validacao;
var nomesTeste = configuracaoEstado.teste;

var todosMunicipiosEstado = nomesTreino
  .concat(nomesValidacao)
  .concat(nomesTeste);

if (
  todosMunicipiosEstado.indexOf(
    MUNICIPIO_PROCESSAR
  ) === -1
) {
  throw new Error(
    "Município inválido para o estado selecionado: " +
    MUNICIPIO_PROCESSAR
  );
}

var nomesSelecionados = [
  MUNICIPIO_PROCESSAR
];

var listaTreino = ee.List(nomesTreino);
var listaValidacao = ee.List(nomesValidacao);

// ------------------------------------------------------
// 3. COLUNAS DO DATASET
// ------------------------------------------------------

var BANDAS_ATRIBUTOS = [
  "altitude_m",
  "declividade_graus",
  "orientacao_vertente_graus",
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
  "ndvi_p10",
  "ndvi_p90",
  "amplitude_ndvi_p90_p10",
  "desvio_ndvi",
  "nbr_p10",
  "nbr_p90",
  "amplitude_nbr_p90_p10",
  "desvio_nbr",
  "ndmi_p10",
  "ndmi_p90",
  "amplitude_ndmi_p90_p10",
  "desvio_ndmi",
  "observacoes_sentinel_ano_base",
  "ndvi_t1",
  "nbr_t1",
  "ndmi_t1",
  "evi_t1",
  "observacoes_sentinel_ano_anterior",
  "delta_ndvi_1ano",
  "delta_nbr_1ano",
  "delta_ndmi_1ano",
  "delta_evi_1ano",
  "precipitacao_anual_mm",
  "meses_secos_lt_100mm",
  "precipitacao_meses_secos_mm",
  "precipitacao_minima_mensal_mm",
  "precipitacao_desvio_mensal_mm",
  "temperatura_media_c",
  "temperatura_p10_c",
  "temperatura_p90_c",
  "amplitude_temperatura_p90_p10_c",
  "umidade_relativa_media_pct",
  "umidade_solo_media",
  "fogos_ultimos_3_anos",
  "frequencia_fogo_ate_ano_base",
  "teve_fogo_historico",
  "anos_desde_ultimo_fogo",
  "area_queimada_entorno_500m_pct",
  "area_queimada_entorno_3000m_pct",
  "floresta_entorno_300m_pct",
  "pastagem_entorno_300m_pct",
  "agricultura_entorno_300m_pct",
  "antropica_entorno_300m_pct",
  "vegetacao_secundaria_entorno_300m_pct",
  "floresta_entorno_1000m_pct",
  "pastagem_entorno_1000m_pct",
  "agricultura_entorno_1000m_pct",
  "antropica_entorno_1000m_pct",
  "vegetacao_secundaria_entorno_1000m_pct",
  "floresta_entorno_3000m_pct",
  "pastagem_entorno_3000m_pct",
  "agricultura_entorno_3000m_pct",
  "antropica_entorno_3000m_pct",
  "vegetacao_secundaria_entorno_3000m_pct",
  "expansao_antropica_1ano_entorno_1000m_pct",
  "expansao_antropica_3anos_entorno_1000m_pct",
  "expansao_pastagem_3anos_entorno_1000m_pct",
  "expansao_agricultura_3anos_entorno_1000m_pct",
  "distancia_area_antropica_m",
  "distancia_pastagem_m",
  "distancia_agricultura_m",
  "distancia_expansao_antropica_recente_m",
  "idade_vegetacao",
  "distancia_borda_vegetacao_m",
  "tamanho_fragmento_ha_aprox",
  "densidade_borda_300m_pct",
  "densidade_borda_1000m_pct"
];

var COLUNAS_EXPORTAR = [
  "id_amostra",
  "classe",
  "estado",
  "municipio",
  "conjunto",
  "ano_base",
  "ano_inicio_resultado",
  "ano_fim_resultado",
  "longitude",
  "latitude",
  "bloco_espacial",
  "bloco_espaco_temporal",
  "altitude_m",
  "declividade_graus",
  "orientacao_vertente_graus",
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
  "ndvi_p10",
  "ndvi_p90",
  "amplitude_ndvi_p90_p10",
  "desvio_ndvi",
  "nbr_p10",
  "nbr_p90",
  "amplitude_nbr_p90_p10",
  "desvio_nbr",
  "ndmi_p10",
  "ndmi_p90",
  "amplitude_ndmi_p90_p10",
  "desvio_ndmi",
  "observacoes_sentinel_ano_base",
  "ndvi_t1",
  "nbr_t1",
  "ndmi_t1",
  "evi_t1",
  "observacoes_sentinel_ano_anterior",
  "delta_ndvi_1ano",
  "delta_nbr_1ano",
  "delta_ndmi_1ano",
  "delta_evi_1ano",
  "precipitacao_anual_mm",
  "meses_secos_lt_100mm",
  "precipitacao_meses_secos_mm",
  "precipitacao_minima_mensal_mm",
  "precipitacao_desvio_mensal_mm",
  "temperatura_media_c",
  "temperatura_p10_c",
  "temperatura_p90_c",
  "amplitude_temperatura_p90_p10_c",
  "umidade_relativa_media_pct",
  "umidade_solo_media",
  "fogos_ultimos_3_anos",
  "frequencia_fogo_ate_ano_base",
  "teve_fogo_historico",
  "anos_desde_ultimo_fogo",
  "area_queimada_entorno_500m_pct",
  "area_queimada_entorno_3000m_pct",
  "floresta_entorno_300m_pct",
  "pastagem_entorno_300m_pct",
  "agricultura_entorno_300m_pct",
  "antropica_entorno_300m_pct",
  "vegetacao_secundaria_entorno_300m_pct",
  "floresta_entorno_1000m_pct",
  "pastagem_entorno_1000m_pct",
  "agricultura_entorno_1000m_pct",
  "antropica_entorno_1000m_pct",
  "vegetacao_secundaria_entorno_1000m_pct",
  "floresta_entorno_3000m_pct",
  "pastagem_entorno_3000m_pct",
  "agricultura_entorno_3000m_pct",
  "antropica_entorno_3000m_pct",
  "vegetacao_secundaria_entorno_3000m_pct",
  "expansao_antropica_1ano_entorno_1000m_pct",
  "expansao_antropica_3anos_entorno_1000m_pct",
  "expansao_pastagem_3anos_entorno_1000m_pct",
  "expansao_agricultura_3anos_entorno_1000m_pct",
  "distancia_area_antropica_m",
  "distancia_pastagem_m",
  "distancia_agricultura_m",
  "distancia_expansao_antropica_recente_m",
  "idade_vegetacao",
  "distancia_borda_vegetacao_m",
  "tamanho_fragmento_ha_aprox",
  "densidade_borda_300m_pct",
  "densidade_borda_1000m_pct"
];

// ------------------------------------------------------
// 4. ASSETS
// ------------------------------------------------------

var ASSET_BIOMAS =
  "projects/tp2-vegetacao-secundaria/assets/biomas_250mil";

var produtoVegetacaoSecundaria = ee.Image(
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
  "mapbiomas_brazil_collection10_1_deforestation_secondary_vegetation_v3"
);

var coberturaMapBiomas = ee.Image(
  "projects/mapbiomas-public/assets/brazil/lulc/collection10_1/" +
  "mapbiomas_brazil_collection10_1_coverage_v1"
);

var fogoAnual = ee.Image(
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_annual_burned_v1"
);

var frequenciaFogo = ee.Image(
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_fire_frequency_v1"
);

var anoUltimoFogo = ee.Image(
  "projects/mapbiomas-public/assets/brazil/fire/collection5/" +
  "mapbiomas_fire_collection5_year_last_fire_v1"
);

// ------------------------------------------------------
// 5. BIOMA E MUNICÍPIOS
// ------------------------------------------------------

var biomas = ee.FeatureCollection(
  ASSET_BIOMAS
);

var biomaAmazonia = biomas.filter(
  ee.Filter.eq(
    "Bioma",
    "Amazônia"
  )
);

var geometriaBiomaAmazonia =
  biomaAmazonia.geometry();

var municipiosGaul = ee.FeatureCollection(
  "FAO/GAUL/2015/level2"
);

function definirConjunto(nomeMunicipio) {
  return ee.String(
    ee.Algorithms.If(
      listaTreino.contains(nomeMunicipio),
      "treino",
      ee.Algorithms.If(
        listaValidacao.contains(nomeMunicipio),
        "validacao",
        "teste"
      )
    )
  );
}

var municipiosSelecionados = municipiosGaul
  .filter(
    ee.Filter.eq(
      "ADM0_NAME",
      "Brazil"
    )
  )
  .filter(
    ee.Filter.eq(
      "ADM1_NAME",
      ESTADO_PROCESSAR
    )
  )
  .filter(
    ee.Filter.inList(
      "ADM2_NAME",
      nomesSelecionados
    )
  )
  .map(function (municipio) {
    var nomeMunicipio = ee.String(
      municipio.get("ADM2_NAME")
    );

    return municipio.set({
      municipio: nomeMunicipio,
      estado: ESTADO_PROCESSAR,
      conjunto: definirConjunto(
        nomeMunicipio
      )
    });
  });

var quantidadeEsperada = nomesSelecionados.length;

print("Estado:", ESTADO_PROCESSAR);
print("Ano-base:", ANO_PROCESSAR);
print("Município:", MUNICIPIO_PROCESSAR);

print(
  "Municípios encontrados:",
  municipiosSelecionados.aggregate_array(
    "municipio"
  ).sort()
);

print(
  "Quantidade encontrada:",
  municipiosSelecionados.size()
);

print(
  "Quantidade esperada:",
  quantidadeEsperada
);

var areaEstudo = municipiosSelecionados
  .geometry()
  .intersection(
    geometriaBiomaAmazonia,
    ee.ErrorMargin(
      TOLERANCIA_GEOMETRIA_M
    )
  );

// ------------------------------------------------------
// 6. RELEVO
// ------------------------------------------------------

var altitude = ee.Image(
  "USGS/SRTMGL1_003"
)
  .select("elevation")
  .rename("altitude_m");

var declividade = ee.Terrain
  .slope(altitude)
  .rename("declividade_graus");

var orientacaoVertente = ee.Terrain
  .aspect(altitude)
  .rename("orientacao_vertente_graus");

var atributosRelevo = altitude
  .addBands(declividade)
  .addBands(orientacaoVertente);

// ------------------------------------------------------
// 7. SENTINEL-2
// ------------------------------------------------------

function mascararNuvensSentinel(imagem) {
  var scl = imagem.select("SCL");

  var mascara = scl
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

function adicionarIndicesSentinel(imagem) {
  var ndvi = imagem
    .normalizedDifference([
      "B8",
      "B4"
    ])
    .rename("ndvi_imagem");

  var nbr = imagem
    .normalizedDifference([
      "B8",
      "B12"
    ])
    .rename("nbr_imagem");

  var ndmi = imagem
    .normalizedDifference([
      "B8",
      "B11"
    ])
    .rename("ndmi_imagem");

  var evi = imagem.expression(
    "2.5 * ((nir - red) / " +
    "(nir + 6 * red - 7.5 * blue + 1))",
    {
      nir: imagem.select("B8"),
      red: imagem.select("B4"),
      blue: imagem.select("B2")
    }
  )
    .rename("evi_imagem");

  return imagem.addBands([
    ndvi,
    nbr,
    ndmi,
    evi
  ]);
}

function criarColecaoSentinel(ano) {
  var inicio = ee.Date.fromYMD(
    ano,
    1,
    1
  );

  var fim = inicio.advance(
    1,
    "year"
  );

  return ee.ImageCollection(
    "COPERNICUS/S2_SR_HARMONIZED"
  )
    .filterBounds(areaEstudo)
    .filterDate(inicio, fim)
    .filter(
      ee.Filter.lt(
        "CLOUDY_PIXEL_PERCENTAGE",
        80
      )
    )
    .map(mascararNuvensSentinel)
    .map(adicionarIndicesSentinel);
}

function criarCompostoSentinelBase(ano) {
  var colecao = criarColecaoSentinel(
    ano
  );

  var bandasMedianas = colecao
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

  var indicesMedianos = colecao
    .select([
      "ndvi_imagem",
      "nbr_imagem",
      "ndmi_imagem",
      "evi_imagem"
    ])
    .median()
    .rename([
      "ndvi",
      "nbr",
      "ndmi",
      "evi"
    ]);

  var percentisNdvi = colecao
    .select("ndvi_imagem")
    .reduce(
      ee.Reducer.percentile([
        10,
        90
      ])
    );

  var ndviP10 = percentisNdvi
    .select("ndvi_imagem_p10")
    .rename("ndvi_p10");

  var ndviP90 = percentisNdvi
    .select("ndvi_imagem_p90")
    .rename("ndvi_p90");

  var amplitudeNdvi = ndviP90
    .subtract(ndviP10)
    .rename(
      "amplitude_ndvi_p90_p10"
    );

  var desvioNdvi = colecao
    .select("ndvi_imagem")
    .reduce(
      ee.Reducer.stdDev()
    )
    .rename("desvio_ndvi");

  var percentisNbr = colecao
    .select("nbr_imagem")
    .reduce(
      ee.Reducer.percentile([
        10,
        90
      ])
    );

  var nbrP10 = percentisNbr
    .select("nbr_imagem_p10")
    .rename("nbr_p10");

  var nbrP90 = percentisNbr
    .select("nbr_imagem_p90")
    .rename("nbr_p90");

  var amplitudeNbr = nbrP90
    .subtract(nbrP10)
    .rename(
      "amplitude_nbr_p90_p10"
    );

  var desvioNbr = colecao
    .select("nbr_imagem")
    .reduce(
      ee.Reducer.stdDev()
    )
    .rename("desvio_nbr");

  var percentisNdmi = colecao
    .select("ndmi_imagem")
    .reduce(
      ee.Reducer.percentile([
        10,
        90
      ])
    );

  var ndmiP10 = percentisNdmi
    .select("ndmi_imagem_p10")
    .rename("ndmi_p10");

  var ndmiP90 = percentisNdmi
    .select("ndmi_imagem_p90")
    .rename("ndmi_p90");

  var amplitudeNdmi = ndmiP90
    .subtract(ndmiP10)
    .rename(
      "amplitude_ndmi_p90_p10"
    );

  var desvioNdmi = colecao
    .select("ndmi_imagem")
    .reduce(
      ee.Reducer.stdDev()
    )
    .rename("desvio_ndmi");

  var observacoes = colecao
    .select("B4")
    .count()
    .unmask(0)
    .rename(
      "observacoes_sentinel_ano_base"
    );

  return bandasMedianas
    .addBands(indicesMedianos)
    .addBands(ndviP10)
    .addBands(ndviP90)
    .addBands(amplitudeNdvi)
    .addBands(desvioNdvi)
    .addBands(nbrP10)
    .addBands(nbrP90)
    .addBands(amplitudeNbr)
    .addBands(desvioNbr)
    .addBands(ndmiP10)
    .addBands(ndmiP90)
    .addBands(amplitudeNdmi)
    .addBands(desvioNdmi)
    .addBands(observacoes);
}

function criarCompostoSentinelAnterior(
  ano
) {
  var colecao = criarColecaoSentinel(
    ano
  );

  var indices = colecao
    .select([
      "ndvi_imagem",
      "nbr_imagem",
      "ndmi_imagem",
      "evi_imagem"
    ])
    .median()
    .rename([
      "ndvi_t1",
      "nbr_t1",
      "ndmi_t1",
      "evi_t1"
    ]);

  var observacoes = colecao
    .select("B4")
    .count()
    .unmask(0)
    .rename(
      "observacoes_sentinel_ano_anterior"
    );

  return indices.addBands(
    observacoes
  );
}

function criarAtributosSentinel(
  anoBase
) {
  var base = criarCompostoSentinelBase(
    anoBase
  );

  var anterior =
    criarCompostoSentinelAnterior(
      anoBase - 1
    );

  // Preenche apenas os quatro índices do ano-base.
  // O composto completo possui 23 bandas, enquanto a imagem
  // usada como preenchimento possui somente quatro bandas.
  var indicesBasePreenchidos = base
    .select([
      "ndvi",
      "nbr",
      "ndmi",
      "evi"
    ])
    .unmask(
      anterior
        .select([
          "ndvi_t1",
          "nbr_t1",
          "ndmi_t1",
          "evi_t1"
        ])
        .rename([
          "ndvi",
          "nbr",
          "ndmi",
          "evi"
        ]),
      false
    );

  var basePreenchida = base.addBands(
    indicesBasePreenchidos,
    null,
    true
  );

  var deltaNdvi = basePreenchida
    .select("ndvi")
    .subtract(
      anterior.select("ndvi_t1")
    )
    .rename("delta_ndvi_1ano");

  var deltaNbr = basePreenchida
    .select("nbr")
    .subtract(
      anterior.select("nbr_t1")
    )
    .rename("delta_nbr_1ano");

  var deltaNdmi = basePreenchida
    .select("ndmi")
    .subtract(
      anterior.select("ndmi_t1")
    )
    .rename("delta_ndmi_1ano");

  var deltaEvi = basePreenchida
    .select("evi")
    .subtract(
      anterior.select("evi_t1")
    )
    .rename("delta_evi_1ano");

  return basePreenchida
    .addBands(anterior)
    .addBands(deltaNdvi)
    .addBands(deltaNbr)
    .addBands(deltaNdmi)
    .addBands(deltaEvi);
}

// ------------------------------------------------------
// 8. CLIMA
// ------------------------------------------------------

function criarAtributosClimaticos(
  anoBase
) {
  var inicio = ee.Date.fromYMD(
    anoBase,
    1,
    1
  );

  var fim = inicio.advance(
    1,
    "year"
  );

  var chirps = ee.ImageCollection(
    "UCSB-CHG/CHIRPS/DAILY"
  )
    .filterDate(inicio, fim)
    .select("precipitation");

  var precipitacaoAnual = chirps
    .sum()
    .rename(
      "precipitacao_anual_mm"
    );

  var meses = ee.List.sequence(
    1,
    12
  );

  var precipitacaoMensal =
    ee.ImageCollection.fromImages(
      meses.map(function (mes) {
        var inicioMes =
          ee.Date.fromYMD(
            anoBase,
            mes,
            1
          );

        var fimMes = inicioMes.advance(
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
          )
          .set(
            "mes",
            mes
          );
      })
    );

  var mesesSecos = precipitacaoMensal
    .map(function (imagem) {
      return imagem
        .lt(100)
        .rename("mes_seco");
    })
    .sum()
    .rename(
      "meses_secos_lt_100mm"
    )
    .toByte();

  var chuvaMesesSecos =
    precipitacaoMensal
      .map(function (imagem) {
        return imagem
          .where(
            imagem.gte(100),
            0
          )
          .rename(
            "chuva_mes_seco"
          );
      })
      .sum()
      .rename(
        "precipitacao_meses_secos_mm"
      );

  var precipitacaoMinima =
    precipitacaoMensal
      .min()
      .rename(
        "precipitacao_minima_mensal_mm"
      );

  var precipitacaoDesvio =
    precipitacaoMensal
      .reduce(
        ee.Reducer.stdDev()
      )
      .rename(
        "precipitacao_desvio_mensal_mm"
      );

  var era5 = ee.ImageCollection(
    "ECMWF/ERA5_LAND/MONTHLY_AGGR"
  )
    .filterDate(inicio, fim);

  var temperaturaColecao = era5
    .select("temperature_2m")
    .map(function (imagem) {
      return imagem
        .subtract(273.15)
        .rename(
          "temperatura_c"
        );
    });

  var temperaturaMedia =
    temperaturaColecao
      .mean()
      .rename(
        "temperatura_media_c"
      );

  var percentisTemperatura =
    temperaturaColecao.reduce(
      ee.Reducer.percentile([
        10,
        90
      ])
    );

  var temperaturaP10 =
    percentisTemperatura
      .select(
        "temperatura_c_p10"
      )
      .rename(
        "temperatura_p10_c"
      );

  var temperaturaP90 =
    percentisTemperatura
      .select(
        "temperatura_c_p90"
      )
      .rename(
        "temperatura_p90_c"
      );

  var amplitudeTemperatura =
    temperaturaP90
      .subtract(
        temperaturaP10
      )
      .rename(
        "amplitude_temperatura_p90_p10_c"
      );

  var umidadeRelativa = era5
    .map(function (imagem) {
      var temperatura = imagem
        .select("temperature_2m")
        .subtract(273.15);

      var pontoOrvalho = imagem
        .select(
          "dewpoint_temperature_2m"
        )
        .subtract(273.15);

      return temperatura.expression(
        "100 * exp(" +
        "(17.625 * td) / (243.04 + td)" +
        " - " +
        "(17.625 * t) / (243.04 + t)" +
        ")",
        {
          t: temperatura,
          td: pontoOrvalho
        }
      )
        .rename(
          "umidade_relativa"
        );
    })
    .mean()
    .clamp(
      0,
      100
    )
    .rename(
      "umidade_relativa_media_pct"
    );

  var umidadeSolo = era5
    .select(
      "volumetric_soil_water_layer_1"
    )
    .mean()
    .rename(
      "umidade_solo_media"
    );

  return precipitacaoAnual
    .addBands(mesesSecos)
    .addBands(chuvaMesesSecos)
    .addBands(precipitacaoMinima)
    .addBands(precipitacaoDesvio)
    .addBands(temperaturaMedia)
    .addBands(temperaturaP10)
    .addBands(temperaturaP90)
    .addBands(amplitudeTemperatura)
    .addBands(umidadeRelativa)
    .addBands(umidadeSolo);
}

// ------------------------------------------------------
// 9. FOGO
// ------------------------------------------------------

function criarMediaEntorno(
  imagem,
  raioM,
  nomesSaida
) {
  var kernel = ee.Kernel.circle({
    radius: raioM,
    units: "meters"
  });

  return imagem
    .reduceNeighborhood({
      reducer: ee.Reducer.mean(),
      kernel: kernel
    })
    .multiply(100)
    .rename(nomesSaida);
}

function criarAtributosFogo(
  anoBase
) {
  var ano1 = anoBase - 2;
  var ano2 = anoBase - 1;
  var ano3 = anoBase;

  var queimouAno1 = fogoAnual
    .select(
      "burned_area_" + ano1
    )
    .unmask(0)
    .gt(0);

  var queimouAno2 = fogoAnual
    .select(
      "burned_area_" + ano2
    )
    .unmask(0)
    .gt(0);

  var queimouAno3 = fogoAnual
    .select(
      "burned_area_" + ano3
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

  var teveFogoHistorico =
    frequenciaAteAno
      .gt(0)
      .rename(
        "teve_fogo_historico"
      )
      .toByte();

  var ultimoFogoAteAno =
    anoUltimoFogo
      .select(
        "classification_" +
        anoBase
      )
      .unmask(0);

  var periodoSemRegistro =
    anoBase - 1985 + 1;

  var anosDesdeUltimoFogo =
    ee.Image.constant(
      periodoSemRegistro
    )
      .where(
        ultimoFogoAteAno.gt(0),
        ee.Image.constant(
          anoBase
        ).subtract(
          ultimoFogoAteAno
        )
      )
      .rename(
        "anos_desde_ultimo_fogo"
      )
      .toInt16();

  var fogoRecente =
    queimouAno1
      .or(queimouAno2)
      .or(queimouAno3)
      .rename("fogo_recente");

  var entorno500 =
    criarMediaEntorno(
      fogoRecente,
      500,
      [
        "area_queimada_entorno_500m_pct"
      ]
    );

  var entorno3000 =
    criarMediaEntorno(
      fogoRecente,
      3000,
      [
        "area_queimada_entorno_3000m_pct"
      ]
    );

  return fogosUltimos3Anos
    .addBands(frequenciaAteAno)
    .addBands(teveFogoHistorico)
    .addBands(anosDesdeUltimoFogo)
    .addBands(entorno500)
    .addBands(entorno3000);
}

// ------------------------------------------------------
// 10. CONTEXTO, PRESSÃO E FRAGMENTAÇÃO
// ------------------------------------------------------

function criarMascaraClasses(
  cobertura,
  classes,
  nome
) {
  var valores = classes.map(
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

function criarDistancia(
  alvo,
  nome
) {
  return alvo
    .unmask(0)
    .fastDistanceTransform(
      LIMITE_DISTANCIA_PIXELS,
      "pixels",
      "squared_euclidean"
    )
    .sqrt()
    .multiply(ESCALA_M)
    .rename(nome);
}

function criarAtributosContexto(
  anoBase,
  vegetacaoBase
) {
  var coberturaBase =
    coberturaMapBiomas.select(
      "classification_" +
      anoBase
    );

  var coberturaT1 =
    coberturaMapBiomas.select(
      "classification_" +
      (anoBase - 1)
    );

  var coberturaT3 =
    coberturaMapBiomas.select(
      "classification_" +
      (anoBase - 3)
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

  var floresta = criarMascaraClasses(
    coberturaBase,
    classesFloresta,
    "floresta"
  );

  var pastagem = coberturaBase
    .eq(15)
    .unmask(0)
    .rename("pastagem");

  var agricultura = criarMascaraClasses(
    coberturaBase,
    classesAgricultura,
    "agricultura"
  );

  var antropica = criarMascaraClasses(
    coberturaBase,
    classesAntropicas,
    "antropica"
  );

  var antropicaT1 = criarMascaraClasses(
    coberturaT1,
    classesAntropicas,
    "antropica_t1"
  );

  var antropicaT3 = criarMascaraClasses(
    coberturaT3,
    classesAntropicas,
    "antropica_t3"
  );

  var pastagemT3 = coberturaT3
    .eq(15)
    .unmask(0)
    .rename("pastagem_t3");

  var agriculturaT3 =
    criarMascaraClasses(
      coberturaT3,
      classesAgricultura,
      "agricultura_t3"
    );

  var vegetacaoSecundaria =
    vegetacaoBase
      .unmask(0)
      .rename(
        "vegetacao_secundaria"
      );

  var contextoBase = floresta
    .addBands(pastagem)
    .addBands(agricultura)
    .addBands(antropica)
    .addBands(
      vegetacaoSecundaria
    );

  var contexto300 = criarMediaEntorno(
    contextoBase,
    300,
    [
      "floresta_entorno_300m_pct",
      "pastagem_entorno_300m_pct",
      "agricultura_entorno_300m_pct",
      "antropica_entorno_300m_pct",
      "vegetacao_secundaria_entorno_300m_pct"
    ]
  );

  var contexto1000 =
    criarMediaEntorno(
      contextoBase,
      1000,
      [
        "floresta_entorno_1000m_pct",
        "pastagem_entorno_1000m_pct",
        "agricultura_entorno_1000m_pct",
        "antropica_entorno_1000m_pct",
        "vegetacao_secundaria_entorno_1000m_pct"
      ]
    );

  var contexto3000 =
    criarMediaEntorno(
      contextoBase,
      3000,
      [
        "floresta_entorno_3000m_pct",
        "pastagem_entorno_3000m_pct",
        "agricultura_entorno_3000m_pct",
        "antropica_entorno_3000m_pct",
        "vegetacao_secundaria_entorno_3000m_pct"
      ]
    );

  var expansaoAntropica1 =
    antropica
      .and(
        antropicaT1.not()
      )
      .rename(
        "expansao_antropica_1ano"
      );

  var expansaoAntropica3 =
    antropica
      .and(
        antropicaT3.not()
      )
      .rename(
        "expansao_antropica_3anos"
      );

  var expansaoPastagem3 =
    pastagem
      .and(
        pastagemT3.not()
      )
      .rename(
        "expansao_pastagem_3anos"
      );

  var expansaoAgricultura3 =
    agricultura
      .and(
        agriculturaT3.not()
      )
      .rename(
        "expansao_agricultura_3anos"
      );

  var expansoes = expansaoAntropica1
    .addBands(expansaoAntropica3)
    .addBands(expansaoPastagem3)
    .addBands(expansaoAgricultura3);

  var expansoesEntorno =
    criarMediaEntorno(
      expansoes,
      1000,
      [
        "expansao_antropica_1ano_entorno_1000m_pct",
        "expansao_antropica_3anos_entorno_1000m_pct",
        "expansao_pastagem_3anos_entorno_1000m_pct",
        "expansao_agricultura_3anos_entorno_1000m_pct"
      ]
    );

  var distanciaAntropica =
    criarDistancia(
      antropica,
      "distancia_area_antropica_m"
    );

  var distanciaPastagem =
    criarDistancia(
      pastagem,
      "distancia_pastagem_m"
    );

  var distanciaAgricultura =
    criarDistancia(
      agricultura,
      "distancia_agricultura_m"
    );

  var distanciaExpansao =
    criarDistancia(
      expansaoAntropica3,
      "distancia_expansao_antropica_recente_m"
    );

  var pixelsForaVegetacao =
    vegetacaoSecundaria
      .not()
      .unmask(1);

  var distanciaBorda =
    criarDistancia(
      pixelsForaVegetacao,
      "distancia_borda_vegetacao_m"
    );

  var tamanhoFragmento =
    vegetacaoSecundaria
      .selfMask()
      .connectedPixelCount(
        1024,
        true
      )
      .multiply(0.09)
      .rename(
        "tamanho_fragmento_ha_aprox"
      );

  var maximoLocal =
    vegetacaoSecundaria
      .focalMax({
        radius: 1,
        units: "pixels"
      });

  var minimoLocal =
    vegetacaoSecundaria
      .focalMin({
        radius: 1,
        units: "pixels"
      });

  var borda = maximoLocal
    .neq(minimoLocal)
    .rename("borda");

  var densidadeBorda300 =
    criarMediaEntorno(
      borda,
      300,
      [
        "densidade_borda_300m_pct"
      ]
    );

  var densidadeBorda1000 =
    criarMediaEntorno(
      borda,
      1000,
      [
        "densidade_borda_1000m_pct"
      ]
    );

  return contexto300
    .addBands(contexto1000)
    .addBands(contexto3000)
    .addBands(expansoesEntorno)
    .addBands(distanciaAntropica)
    .addBands(distanciaPastagem)
    .addBands(distanciaAgricultura)
    .addBands(distanciaExpansao)
    .addBands(distanciaBorda)
    .addBands(tamanhoFragmento)
    .addBands(densidadeBorda300)
    .addBands(densidadeBorda1000);
}

// ------------------------------------------------------
// 11. IDADE DA VEGETAÇÃO
// ------------------------------------------------------

function criarIdadeVegetacao(
  anoBase
) {
  var anos = ee.List
    .sequence(
      1987,
      anoBase
    )
    .reverse();

  var estadoInicial = ee.Dictionary({
    idade: ee.Image(0),
    continuar: ee.Image(1)
  });

  var resultado = ee.Dictionary(
    anos.iterate(
      function (ano, estado) {
        estado = ee.Dictionary(
          estado
        );

        var idadeAtual = ee.Image(
          estado.get("idade")
        );

        var continuar = ee.Image(
          estado.get("continuar")
        );

        var nomeBanda = ee.String(
          "classification_"
        )
          .cat(
            ee.Number(ano).format(
              "%.0f"
            )
          );

        var secundariaNoAno =
          produtoVegetacaoSecundaria
            .select(nomeBanda)
            .eq(3);

        var continuaSecundaria =
          continuar.and(
            secundariaNoAno
          );

        return ee.Dictionary({
          idade: idadeAtual.add(
            continuaSecundaria
          ),
          continuar:
            continuaSecundaria
        });
      },
      estadoInicial
    )
  );

  return ee.Image(
    resultado.get("idade")
  )
    .rename(
      "idade_vegetacao"
    )
    .toByte();
}

// ------------------------------------------------------
// 12. RÓTULOS
// ------------------------------------------------------

function criarRotulos(
  anoBase
) {
  var ano1 = anoBase + 1;
  var ano2 = anoBase + 2;
  var ano3 = anoBase + 3;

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
      .and(vegetacaoBase)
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
      .rename("persistente");

  var mascaraValida =
    persistente
      .or(supressaoFutura);

  var classe = ee.Image(0)
    .where(
      supressaoFutura.eq(1),
      1
    )
    .updateMask(
      mascaraValida
    )
    .rename("classe")
    .toByte();

  return {
    vegetacaoBase:
      vegetacaoBase,
    classe:
      classe
  };
}

// ------------------------------------------------------
// 13. GRUPOS DE ATRIBUTOS
// ------------------------------------------------------
//
// Os mesmos pontos são usados nas cinco tarefas.
// Depois, os CSVs serão unidos pelo campo id_amostra.
// ------------------------------------------------------

var BANDAS_GRUPOS = {
  "g1_espectral_relevo": [
    "altitude_m",
    "declividade_graus",
    "orientacao_vertente_graus",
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
    "ndvi_p10",
    "ndvi_p90",
    "amplitude_ndvi_p90_p10",
    "desvio_ndvi",
    "nbr_p10",
    "nbr_p90",
    "amplitude_nbr_p90_p10",
    "desvio_nbr",
    "ndmi_p10",
    "ndmi_p90",
    "amplitude_ndmi_p90_p10",
    "desvio_ndmi",
    "observacoes_sentinel_ano_base",
    "ndvi_t1",
    "nbr_t1",
    "ndmi_t1",
    "evi_t1",
    "observacoes_sentinel_ano_anterior",
    "delta_ndvi_1ano",
    "delta_nbr_1ano",
    "delta_ndmi_1ano",
    "delta_evi_1ano"
  ],

  "g2_clima_fogo": [
    "precipitacao_anual_mm",
    "meses_secos_lt_100mm",
    "precipitacao_meses_secos_mm",
    "precipitacao_minima_mensal_mm",
    "precipitacao_desvio_mensal_mm",
    "temperatura_media_c",
    "temperatura_p10_c",
    "temperatura_p90_c",
    "amplitude_temperatura_p90_p10_c",
    "umidade_relativa_media_pct",
    "umidade_solo_media",
    "fogos_ultimos_3_anos",
    "frequencia_fogo_ate_ano_base",
    "teve_fogo_historico",
    "anos_desde_ultimo_fogo",
    "area_queimada_entorno_500m_pct",
    "area_queimada_entorno_3000m_pct"
  ],

  "g3_contexto_300_1000_expansao": [
    "floresta_entorno_300m_pct",
    "pastagem_entorno_300m_pct",
    "agricultura_entorno_300m_pct",
    "antropica_entorno_300m_pct",
    "vegetacao_secundaria_entorno_300m_pct",
    "floresta_entorno_1000m_pct",
    "pastagem_entorno_1000m_pct",
    "agricultura_entorno_1000m_pct",
    "antropica_entorno_1000m_pct",
    "vegetacao_secundaria_entorno_1000m_pct",
    "expansao_antropica_1ano_entorno_1000m_pct",
    "expansao_antropica_3anos_entorno_1000m_pct",
    "expansao_pastagem_3anos_entorno_1000m_pct",
    "expansao_agricultura_3anos_entorno_1000m_pct"
  ],

  "g4_contexto_3000": [
    "floresta_entorno_3000m_pct",
    "pastagem_entorno_3000m_pct",
    "agricultura_entorno_3000m_pct",
    "antropica_entorno_3000m_pct",
    "vegetacao_secundaria_entorno_3000m_pct"
  ],

  "g5_distancias_fragmentacao": [
    "distancia_area_antropica_m",
    "distancia_pastagem_m",
    "distancia_agricultura_m",
    "distancia_expansao_antropica_recente_m",
    "idade_vegetacao",
    "distancia_borda_vegetacao_m",
    "tamanho_fragmento_ha_aprox",
    "densidade_borda_300m_pct",
    "densidade_borda_1000m_pct"
  ]
};

var COLUNAS_METADADOS = [
  "id_amostra",
  "classe",
  "estado",
  "municipio",
  "conjunto",
  "ano_base",
  "ano_inicio_resultado",
  "ano_fim_resultado",
  "longitude",
  "latitude",
  "bloco_espacial",
  "bloco_espaco_temporal"
];

GRUPOS_PROCESSAR.forEach(
  function (grupo) {
    if (!BANDAS_GRUPOS[grupo]) {
      throw new Error(
        "Grupo de atributos inválido: " +
        grupo
      );
    }
  }
);

// ------------------------------------------------------
// 14. PONTOS FIXOS E METADADOS
// ------------------------------------------------------

function adicionarMetadadosDeterministicos(
  amostra,
  municipio,
  anoBase
) {
  var coordenadas =
    amostra.geometry().coordinates();

  var longitude = ee.Number(
    coordenadas.get(0)
  );

  var latitude = ee.Number(
    coordenadas.get(1)
  );

  var blocoLongitude =
    longitude
      .multiply(10)
      .floor();

  var blocoLatitude =
    latitude
      .multiply(10)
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

  var classe = ee.Number(
    amostra.get("classe")
  );

  // ID baseado em coordenadas, classe, ano e município.
  // Assim, o mesmo ponto recebe o mesmo ID em todos os grupos.
  var idAmostra =
    ee.String(
      ESTADO_PROCESSAR
    )
      .cat("_")
      .cat(nomeMunicipio)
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
      ESTADO_PROCESSAR,
    municipio:
      nomeMunicipio,
    conjunto:
      municipio.get(
        "conjunto"
      ),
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

var municipioSelecionado =
  ee.Feature(
    municipiosSelecionados.first()
  );

var regiaoMunicipio =
  municipioSelecionado
    .geometry()
    .intersection(
      geometriaBiomaAmazonia,
      ee.ErrorMargin(
        TOLERANCIA_GEOMETRIA_M
      )
    );

var rotulosAno =
  criarRotulos(
    ANO_PROCESSAR
  );

var pontosFixos =
  rotulosAno.classe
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
        ESCALA_M,
      seed:
        SEMENTE +
        ANO_PROCESSAR,
      geometries:
        true,
      tileScale:
        8,
      dropNulls:
        true
    })
    .map(function (amostra) {
      return adicionarMetadadosDeterministicos(
        amostra,
        municipioSelecionado,
        ANO_PROCESSAR
      );
    });

print(
  "Quantidade de pontos fixos:",
  pontosFixos.size()
);

// ------------------------------------------------------
// 15. IMAGEM DE CADA GRUPO
// ------------------------------------------------------

function criarImagemGrupo(
  grupo,
  anoBase
) {
  var bandasGrupo =
    BANDAS_GRUPOS[grupo];

  var imagem;

  if (
    grupo ===
    "g1_espectral_relevo"
  ) {
    imagem = atributosRelevo
      .addBands(
        criarAtributosSentinel(
          anoBase
        )
      );
  }

  if (
    grupo ===
    "g2_clima_fogo"
  ) {
    imagem =
      criarAtributosClimaticos(
        anoBase
      )
        .addBands(
          criarAtributosFogo(
            anoBase
          )
        );
  }

  if (
    grupo ===
    "g3_contexto_300_1000_expansao"
    ||
    grupo ===
    "g4_contexto_3000"
    ||
    grupo ===
    "g5_distancias_fragmentacao"
  ) {
    imagem =
      criarAtributosContexto(
        anoBase,
        rotulosAno.vegetacaoBase
      );

    if (
      grupo ===
      "g5_distancias_fragmentacao"
    ) {
      imagem = imagem.addBands(
        criarIdadeVegetacao(
          anoBase
        )
      );
    }
  }

  return imagem
    .select(
      bandasGrupo
    )
    .toFloat()
    .unmask(
      VALOR_AUSENTE
    );
}

// ------------------------------------------------------
// 16. VISUALIZAÇÃO
// ------------------------------------------------------

Map.clear();

Map.centerObject(
  municipiosSelecionados,
  8
);

Map.addLayer(
  municipiosSelecionados.style({
    color: "FFFF00",
    fillColor: "00000000",
    width: 2
  }),
  {},
  "Município selecionado"
);

if (MOSTRAR_PREVIA_NO_MAPA) {
  Map.addLayer(
    pontosFixos,
    {},
    "Pontos fixos"
  );
}

// ------------------------------------------------------
// 17. EXPORTAÇÕES POR GRUPO
// ------------------------------------------------------

var NOMES_ARQUIVOS_ESTADOS = {
  "Acre": "acre",
  "Amapa": "amapa",
  "Amazonas": "amazonas",
  "Mato Grosso": "mato_grosso",
  "Para": "para",
  "Rondonia": "rondonia",
  "Roraima": "roraima"
};

var nomeEstadoArquivo =
  NOMES_ARQUIVOS_ESTADOS[
    ESTADO_PROCESSAR
  ];

var nomeMunicipioArquivo =
  MUNICIPIO_PROCESSAR
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/ /g, "_");

GRUPOS_PROCESSAR.forEach(
  function (grupo) {
    var bandasGrupo =
      BANDAS_GRUPOS[grupo];

    var imagemGrupo =
      criarImagemGrupo(
        grupo,
        ANO_PROCESSAR
      );

    var amostrasGrupo =
      imagemGrupo
        .sampleRegions({
          collection:
            pontosFixos,
          properties:
            COLUNAS_METADADOS,
          scale:
            ESCALA_M,
          geometries:
            false,
          tileScale:
            8
        });

    var colunasGrupo =
      COLUNAS_METADADOS.concat(
        bandasGrupo
      );

    var nomeExportacao =
      "dataset_v2_" +
      nomeEstadoArquivo +
      "_" +
      ANO_PROCESSAR +
      "_" +
      nomeMunicipioArquivo +
      "_" +
      grupo;

    Export.table.toDrive({
      collection:
        amostrasGrupo,
      description:
        nomeExportacao,
      folder:
        PASTA_DRIVE,
      fileNamePrefix:
        nomeExportacao,
      fileFormat:
        "CSV",
      selectors:
        colunasGrupo
    });

    print(
      "Tarefa criada:",
      nomeExportacao
    );

    print(
      "Quantidade de atributos do grupo " +
      grupo + ":",
      bandasGrupo.length
    );
  }
);

print(
  "Total de tarefas criadas:",
  GRUPOS_PROCESSAR.length
);

print(
  "Máximo esperado por tarefa:",
  AMOSTRAS_POR_CLASSE * 2
);
