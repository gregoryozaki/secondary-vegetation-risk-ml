// ======================================================
// DATASET TEMPORAL DE RISCO DE SUPRESSÃO
// EXECUÇÃO DE UM ANO-BASE POR VEZ
// ======================================================

// ------------------------------------------------------
// CONFIGURAÇÕES PRINCIPAIS
// ------------------------------------------------------

var ANO_PROCESSAR = 2018;
var AMOSTRAS_POR_CLASSE = 1000;
var RAIO_ENTORNO_M = 500;
var LIMITE_DISTANCIA_PIXELS = 512;
var ESCALA_M = 30;


var PROPRIEDADES_AMOSTRA = [
  'classe',
  'municipio',
  'estado',
  'conjunto',
  'ano_base',
  'ano_inicio_resultado',
  'ano_fim_resultado'
];

// ------------------------------------------------------
// ASSETS
// ------------------------------------------------------

var produto = ee.Image(
  'projects/mapbiomas-public/assets/brazil/lulc/collection10_1/' +
  'mapbiomas_brazil_collection10_1_deforestation_secondary_vegetation_v3'
);

var coberturaMapBiomas = ee.Image(
  'projects/mapbiomas-public/assets/brazil/lulc/collection10_1/' +
  'mapbiomas_brazil_collection10_1_coverage_v1'
);

var fogoAnual = ee.Image(
  'projects/mapbiomas-public/assets/brazil/fire/collection5/' +
  'mapbiomas_fire_collection5_annual_burned_v1'
);

var frequenciaFogo = ee.Image(
  'projects/mapbiomas-public/assets/brazil/fire/collection5/' +
  'mapbiomas_fire_collection5_fire_frequency_v1'
);

var anoUltimoFogo = ee.Image(
  'projects/mapbiomas-public/assets/brazil/fire/collection5/' +
  'mapbiomas_fire_collection5_year_last_fire_v1'
);

// ------------------------------------------------------
// MUNICÍPIOS
// ------------------------------------------------------

var municipios = ee.FeatureCollection(
  'FAO/GAUL/2015/level2'
);

var municipiosAmazonas = municipios
  .filter(ee.Filter.eq('ADM1_NAME', 'Amazonas'))
  .filter(ee.Filter.inList('ADM2_NAME', [
    'Tefe',
    'Coari',
    'Manacapuru',
    'Itacoatiara',
    'Parintins'
  ]))
  .map(function(municipio) {
    return municipio.set({
      municipio: municipio.get('ADM2_NAME'),
      estado: 'AM'
    });
  });

var municipioSantarem = municipios
  .filter(ee.Filter.eq('ADM1_NAME', 'Para'))
  .filter(ee.Filter.eq('ADM2_NAME', 'Santarem'))
  .map(function(municipio) {
    return municipio.set({
      municipio: municipio.get('ADM2_NAME'),
      estado: 'PA'
    });
  });

var municipiosSelecionados = municipiosAmazonas
  .merge(municipioSantarem);

var areaEstudo = municipiosSelecionados.geometry();

var municipiosTreino = ee.List([
  'Tefe',
  'Coari',
  'Manacapuru',
  'Itacoatiara'
]);

var municipiosValidacao = ee.List([
  'Parintins'
]);

print(
  'Municípios selecionados:',
  municipiosSelecionados.aggregate_array('municipio')
);

print(
  'Quantidade de municípios:',
  municipiosSelecionados.size()
);

// ------------------------------------------------------
// MAPA
// ------------------------------------------------------

Map.clear();
Map.centerObject(areaEstudo, 6);

var limites = municipiosSelecionados.style({
  color: '0000FF',
  fillColor: '00000000',
  width: 2
});

Map.addLayer(
  limites,
  {},
  'Municípios da área de estudo'
);

// ------------------------------------------------------
// ATRIBUTOS FIXOS DE RELEVO
// ------------------------------------------------------

var altitude = ee.Image('USGS/SRTMGL1_003')
  .select('elevation')
  .rename('altitude_m');

var declividade = ee.Terrain
  .slope(altitude)
  .rename('declividade_graus');

var atributosRelevo = altitude
  .addBands(declividade);

// ------------------------------------------------------
// FUNÇÕES AUXILIARES
// ------------------------------------------------------

function mascararNuvensSentinel(imagem) {
  var scl = imagem.select('SCL');

  var mascara = scl.neq(0)
    .and(scl.neq(1))
    .and(scl.neq(3))
    .and(scl.neq(7))
    .and(scl.neq(8))
    .and(scl.neq(9))
    .and(scl.neq(10))
    .and(scl.neq(11));

  return imagem
    .updateMask(mascara)
    .select(['B4', 'B8', 'B11', 'B12'])
    .divide(10000)
    .copyProperties(imagem, ['system:time_start']);
}

function adicionarIndicesSentinel(imagem) {
  var ndvi = imagem
    .normalizedDifference(['B8', 'B4'])
    .rename('ndvi_imagem');

  var nbr = imagem
    .normalizedDifference(['B8', 'B12'])
    .rename('nbr_imagem');

  var ndmi = imagem
    .normalizedDifference(['B8', 'B11'])
    .rename('ndmi_imagem');

  return imagem.addBands([
    ndvi,
    nbr,
    ndmi
  ]);
}

function criarIdadeVegetacao(anoBase) {
  var anos = ee.List
    .sequence(1987, anoBase)
    .reverse();

  var estadoInicial = ee.Dictionary({
    idade: ee.Image(0),
    continuar: ee.Image(1)
  });

  var resultado = ee.Dictionary(
    anos.iterate(function(ano, estado) {
      estado = ee.Dictionary(estado);

      var idadeAtual = ee.Image(
        estado.get('idade')
      );

      var continuar = ee.Image(
        estado.get('continuar')
      );

      var nomeBanda = ee.String('classification_')
        .cat(
          ee.Number(ano).format('%.0f')
        );

      var secundariaNoAno = produto
        .select(nomeBanda)
        .eq(3);

      var continuaSecundaria = continuar
        .and(secundariaNoAno);

      return ee.Dictionary({
        idade: idadeAtual.add(
          continuaSecundaria
        ),
        continuar: continuaSecundaria
      });
    }, estadoInicial)
  );

  return ee.Image(
    resultado.get('idade')
  )
    .rename('idade_vegetacao')
    .toByte();
}

function criarCompostoSentinel(inicio, fim) {
  var colecao = ee.ImageCollection(
    'COPERNICUS/S2_SR_HARMONIZED'
  )
    .filterBounds(areaEstudo)
    .filterDate(inicio, fim)
    .map(mascararNuvensSentinel)
    .map(adicionarIndicesSentinel);

  var bandasMedianas = colecao
    .select([
      'B4',
      'B8',
      'B11',
      'B12'
    ])
    .median()
    .rename([
      'b4_vermelho',
      'b8_infravermelho',
      'b11_swir1',
      'b12_swir2'
    ]);

  var indicesMedianos = colecao
    .select([
      'ndvi_imagem',
      'nbr_imagem',
      'ndmi_imagem'
    ])
    .median()
    .rename([
      'ndvi',
      'nbr',
      'ndmi'
    ]);

  var percentisNdvi = colecao
    .select('ndvi_imagem')
    .reduce(
      ee.Reducer.percentile([
        10,
        90
      ])
    );

  var amplitudeNdvi = percentisNdvi
    .select('ndvi_imagem_p90')
    .subtract(
      percentisNdvi.select(
        'ndvi_imagem_p10'
      )
    )
    .rename(
      'amplitude_ndvi_p90_p10'
    );

  return bandasMedianas
    .addBands(indicesMedianos)
    .addBands(amplitudeNdvi);
}

function criarAtributosSentinel(anoBase) {
  var inicioAnoBase = ee.Date.fromYMD(
    anoBase,
    1,
    1
  );

  var fimAnoBase = inicioAnoBase.advance(
    1,
    'year'
  );

  var inicioAnoAnterior = inicioAnoBase.advance(
    -1,
    'year'
  );

  var compostoAnoBase = criarCompostoSentinel(
    inicioAnoBase,
    fimAnoBase
  );

  var compostoAnoAnterior = criarCompostoSentinel(
    inicioAnoAnterior,
    inicioAnoBase
  );

  return compostoAnoBase.unmask(
    compostoAnoAnterior,
    false
  );
}


function criarAtributosClimaticos(anoBase) {
  var inicio = ee.Date.fromYMD(
    anoBase,
    1,
    1
  );

  var fim = inicio.advance(1, 'year');

  var chirps = ee.ImageCollection(
    'UCSB-CHG/CHIRPS/DAILY'
  )
    .filterDate(inicio, fim)
    .select('precipitation');

  var precipitacaoAnual = chirps
    .sum()
    .rename('precipitacao_anual_mm');

  var meses = ee.List.sequence(1, 12);

  var precipitacaoMensal =
    ee.ImageCollection.fromImages(
      meses.map(function(mes) {
        var inicioMes = ee.Date.fromYMD(
          anoBase,
          mes,
          1
        );

        var fimMes = inicioMes.advance(
          1,
          'month'
        );

        return chirps
          .filterDate(inicioMes, fimMes)
          .sum()
          .rename('precipitacao_mensal')
          .set('mes', mes);
      })
    );

  // Mês seco operacional: precipitação mensal abaixo de 100 mm.
  var quantidadeMesesSecos =
    precipitacaoMensal
      .map(function(imagem) {
        return imagem
          .lt(100)
          .rename('mes_seco');
      })
      .sum()
      .rename('meses_secos_lt_100mm')
      .toByte();

  var precipitacaoMesesSecos =
    precipitacaoMensal
      .map(function(imagem) {
        return imagem
          .where(imagem.gte(100), 0)
          .rename('chuva_mes_seco');
      })
      .sum()
      .rename('precipitacao_meses_secos_mm');

  var precipitacaoMinimaMensal =
    precipitacaoMensal
      .min()
      .rename(
        'precipitacao_minima_mensal_mm'
      );

  var era5 = ee.ImageCollection(
    'ECMWF/ERA5_LAND/MONTHLY_AGGR'
  )
    .filterDate(inicio, fim);

  var temperaturaMedia = era5
    .select('temperature_2m')
    .mean()
    .subtract(273.15)
    .rename('temperatura_media_c');

  var umidadeRelativa = era5
    .map(function(imagem) {
      var temperatura = imagem
        .select('temperature_2m')
        .subtract(273.15);

      var pontoOrvalho = imagem
        .select(
          'dewpoint_temperature_2m'
        )
        .subtract(273.15);

      var umidade = temperatura.expression(
        '100 * exp(' +
        '(17.625 * td) / (243.04 + td)' +
        ' - ' +
        '(17.625 * t) / (243.04 + t)' +
        ')',
        {
          t: temperatura,
          td: pontoOrvalho
        }
      );

      return umidade.rename(
        'umidade_relativa'
      );
    })
    .mean()
    .clamp(0, 100)
    .rename(
      'umidade_relativa_media_pct'
    );

  var umidadeSolo = era5
    .select(
      'volumetric_soil_water_layer_1'
    )
    .mean()
    .rename('umidade_solo_media');

  return precipitacaoAnual
    .addBands(quantidadeMesesSecos)
    .addBands(precipitacaoMesesSecos)
    .addBands(
      precipitacaoMinimaMensal
    )
    .addBands(temperaturaMedia)
    .addBands(umidadeRelativa)
    .addBands(umidadeSolo);
}

function criarAtributosFogo(anoBase) {
  var ano1 = anoBase - 2;
  var ano2 = anoBase - 1;
  var ano3 = anoBase;

  var queimouAno1 = fogoAnual
    .select(
      'burned_area_' + ano1
    )
    .unmask(0)
    .gt(0);

  var queimouAno2 = fogoAnual
    .select(
      'burned_area_' + ano2
    )
    .unmask(0)
    .gt(0);

  var queimouAno3 = fogoAnual
    .select(
      'burned_area_' + ano3
    )
    .unmask(0)
    .gt(0);

  var fogosUltimos3Anos =
    queimouAno1
      .add(queimouAno2)
      .add(queimouAno3)
      .rename(
        'fogos_ultimos_3_anos'
      )
      .toByte();

  var frequenciaAteAno =
    frequenciaFogo
      .select(
        'fire_frequency_1985_' +
        anoBase
      )
      .unmask(0)
      .rename(
        'frequencia_fogo_ate_ano_base'
      )
      .toByte();

  var teveFogoHistorico =
    frequenciaAteAno
      .gt(0)
      .rename('teve_fogo_historico')
      .toByte();

  var ultimoFogoAteAno =
    anoUltimoFogo
      .select(
        'classification_' + anoBase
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
        ee.Image.constant(anoBase)
          .subtract(
            ultimoFogoAteAno
          )
      )
      .rename(
        'anos_desde_ultimo_fogo'
      )
      .toInt16();

  var fogoRecente = queimouAno1
    .or(queimouAno2)
    .or(queimouAno3)
    .unmask(0);

  var vizinhanca = ee.Kernel.circle({
    radius: RAIO_ENTORNO_M,
    units: 'meters'
  });

  var areaQueimadaEntorno =
    fogoRecente
      .reduceNeighborhood({
        reducer: ee.Reducer.mean(),
        kernel: vizinhanca
      })
      .unmask(0)
      .multiply(100)
      .rename(
        'area_queimada_entorno_pct'
      );

  return fogosUltimos3Anos
    .addBands(frequenciaAteAno)
    .addBands(teveFogoHistorico)
    .addBands(anosDesdeUltimoFogo)
    .addBands(areaQueimadaEntorno);
}

function criarAtributosContexto(
  anoBase,
  vegetacaoBase
) {
  var cobertura = coberturaMapBiomas
    .select(
      'classification_' + anoBase
    );

  var vizinhanca = ee.Kernel.circle({
    radius: RAIO_ENTORNO_M,
    units: 'meters'
  });

  var pastagem = cobertura
    .eq(15)
    .unmask(0);

  var classesFloresta = [
    3,
    4,
    5,
    6,
    49
  ];

  var floresta = cobertura
    .remap(
      classesFloresta,
      classesFloresta.map(
        function() {
          return 1;
        }
      ),
      0
    )
    .unmask(0);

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

  var agricultura = cobertura
    .remap(
      classesAgricultura,
      classesAgricultura.map(
        function() {
          return 1;
        }
      ),
      0
    )
    .unmask(0);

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

  var antropica = cobertura
    .remap(
      classesAntropicas,
      classesAntropicas.map(
        function() {
          return 1;
        }
      ),
      0
    )
    .unmask(0);

  var pastagemEntorno = pastagem
    .reduceNeighborhood({
      reducer: ee.Reducer.mean(),
      kernel: vizinhanca
    })
    .multiply(100)
    .rename(
      'pastagem_entorno_pct'
    );

  var florestaEntorno = floresta
    .reduceNeighborhood({
      reducer: ee.Reducer.mean(),
      kernel: vizinhanca
    })
    .multiply(100)
    .rename(
      'floresta_entorno_pct'
    );

  var agriculturaEntorno =
    agricultura
      .reduceNeighborhood({
        reducer: ee.Reducer.mean(),
        kernel: vizinhanca
      })
      .multiply(100)
      .rename(
        'agricultura_entorno_pct'
      );

  var vegetacaoSecundariaEntorno =
    vegetacaoBase
      .unmask(0)
      .reduceNeighborhood({
        reducer: ee.Reducer.mean(),
        kernel: vizinhanca
      })
      .multiply(100)
      .rename(
        'vegetacao_secundaria_entorno_pct'
      );

  // Distância até a área antrópica mais próxima.
  // O valor máximo corresponde a aproximadamente 15,36 km.
  var distanciaAreaAntropica =
    antropica
      .fastDistanceTransform(
        LIMITE_DISTANCIA_PIXELS,
        'pixels',
        'squared_euclidean'
      )
      .sqrt()
      .multiply(ESCALA_M)
      .rename(
        'distancia_area_antropica_m'
      );

  // Distância interna até a borda da vegetação secundária.
  var pixelsForaVegetacao =
    vegetacaoBase
      .not()
      .unmask(1);

  var distanciaBordaVegetacao =
    pixelsForaVegetacao
      .fastDistanceTransform(
        LIMITE_DISTANCIA_PIXELS,
        'pixels',
        'squared_euclidean'
      )
      .sqrt()
      .multiply(ESCALA_M)
      .rename(
        'distancia_borda_vegetacao_m'
      );

  // Área aproximada do fragmento.
  // O connectedPixelCount é limitado a 1024 pixels,
  // equivalentes a aproximadamente 92,16 hectares.
  var tamanhoFragmento =
    vegetacaoBase
      .selfMask()
      .connectedPixelCount(
        1024,
        true
      )
      .multiply(0.09)
      .rename(
        'tamanho_fragmento_ha_aprox'
      );

  return pastagemEntorno
    .addBands(florestaEntorno)
    .addBands(agriculturaEntorno)
    .addBands(
      vegetacaoSecundariaEntorno
    )
    .addBands(
      distanciaAreaAntropica
    )
    .addBands(
      distanciaBordaVegetacao
    )
    .addBands(tamanhoFragmento);
}

function criarRotulos(anoBase) {
  var anoResultado1 = anoBase + 1;
  var anoResultado2 = anoBase + 2;
  var anoResultado3 = anoBase + 3;

  var imagemAnoBase = produto
    .select(
      'classification_' + anoBase
    );

  var vegetacaoBase = imagemAnoBase
    .eq(3);

  var supressaoFutura = produto
    .select(
      'classification_' +
      anoResultado1
    )
    .eq(6)
    .or(
      produto
        .select(
          'classification_' +
          anoResultado2
        )
        .eq(6)
    )
    .or(
      produto
        .select(
          'classification_' +
          anoResultado3
        )
        .eq(6)
    )
    .and(vegetacaoBase)
    .selfMask();

  var persistente = vegetacaoBase
    .and(
      produto
        .select(
          'classification_' +
          anoResultado1
        )
        .eq(3)
    )
    .and(
      produto
        .select(
          'classification_' +
          anoResultado2
        )
        .eq(3)
    )
    .and(
      produto
        .select(
          'classification_' +
          anoResultado3
        )
        .eq(3)
    )
    .selfMask();

  var mascaraClasses = persistente
    .unmask(0)
    .or(
      supressaoFutura.unmask(0)
    );

  var classe = ee.Image(0)
    .where(
      supressaoFutura
        .unmask(0)
        .eq(1),
      1
    )
    .updateMask(mascaraClasses)
    .rename('classe')
    .toByte();

  return {
    vegetacaoBase: vegetacaoBase,
    persistente: persistente,
    supressaoFutura: supressaoFutura,
    classe: classe
  };
}

function definirConjunto(
  nomeMunicipio
) {
  return ee.String(
    ee.Algorithms.If(
      municipiosTreino.contains(
        nomeMunicipio
      ),
      'treino',
      ee.Algorithms.If(
        municipiosValidacao.contains(
          nomeMunicipio
        ),
        'validacao',
        'teste'
      )
    )
  );
}

function criarAmostras(
  classe,
  anoBase
) {
  return ee.FeatureCollection(
    municipiosSelecionados.iterate(
      function(item, acumulado) {
        var municipio = ee.Feature(
          item
        );

        var colecaoAtual =
          ee.FeatureCollection(
            acumulado
          );

        var nomeMunicipio =
          ee.String(
            municipio.get(
              'municipio'
            )
          );

        var conjunto = definirConjunto(
          nomeMunicipio
        );

        var amostrasMunicipio =
          classe.stratifiedSample({
            numPoints:
              AMOSTRAS_POR_CLASSE,
            classBand: 'classe',
            region:
              municipio.geometry(),
            scale: ESCALA_M,
            seed: 42 + anoBase,
            geometries: true,
            tileScale: 4
          })
          .map(function(amostra) {
            return amostra.set({
              municipio:
                nomeMunicipio,
              estado:
                municipio.get(
                  'estado'
                ),
              conjunto: conjunto,
              ano_base: anoBase,
              ano_inicio_resultado:
                anoBase + 1,
              ano_fim_resultado:
                anoBase + 3
            });
          });

        return colecaoAtual.merge(
          amostrasMunicipio
        );
      },
      ee.FeatureCollection([])
    )
  );
}

function adicionarMetadadosFinais(
  colecao,
  anoBase
) {
  return colecao.map(
    function(amostra) {
      var coordenadas =
        amostra.geometry()
          .coordinates();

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
          .format('%.0f')
          .cat('_')
          .cat(
            blocoLatitude
              .format('%.0f')
          );

      var blocoEspacoTemporal =
        blocoEspacial
          .cat('_')
          .cat(
            ee.Number(anoBase)
              .format('%.0f')
          );

      var nomeMunicipio =
        ee.String(
          amostra.get(
            'municipio'
          )
        );

      var idAmostra =
        nomeMunicipio
          .cat('_')
          .cat(
            ee.Number(anoBase)
              .format('%.0f')
          )
          .cat('_')
          .cat(
            ee.String(
              amostra.id()
            )
          );

      return amostra.set({
        id_amostra: idAmostra,
        longitude: longitude,
        latitude: latitude,
        bloco_espacial:
          blocoEspacial,
        bloco_espaco_temporal:
          blocoEspacoTemporal
      });
    }
  );
}

// ------------------------------------------------------
// FUNÇÃO PRINCIPAL POR ANO
// ------------------------------------------------------

function criarDatasetAno(anoBase) {
  var rotulos = criarRotulos(
    anoBase
  );

  var amostras = criarAmostras(
    rotulos.classe,
    anoBase
  );

  print(
    'Ano ' + anoBase + ' - antes dos atributos:',
    amostras.size()
  );

  print(
    'Ano ' + anoBase + ' - classes antes dos atributos:',
    amostras.aggregate_histogram('classe')
  );

  var atributosContexto =
    criarAtributosContexto(
      anoBase,
      rotulos.vegetacaoBase
    );

  var idadeVegetacao =
    criarIdadeVegetacao(
      anoBase
    );

  var atributosFogo =
    criarAtributosFogo(
      anoBase
    );

  var atributosSentinel =
    criarAtributosSentinel(
      anoBase
    );

  var atributosClimaticos =
    criarAtributosClimaticos(
      anoBase
    );

  var atributos = atributosRelevo
    .addBands(atributosContexto)
    .addBands(idadeVegetacao)
    .addBands(atributosFogo)
    .addBands(atributosSentinel)
    .addBands(
      atributosClimaticos
    );

  var amostrasComAtributos =
    atributos.sampleRegions({
      collection: amostras,
      properties:
        PROPRIEDADES_AMOSTRA,
      scale: ESCALA_M,
      geometries: true,
      tileScale: 8
    });

  var datasetAno =
    adicionarMetadadosFinais(
      amostrasComAtributos,
      anoBase
    );

  print(
    'Ano ' + anoBase +
    ' - quantidade de atributos:',
    atributos.bandNames().size()
  );

  print(
    'Ano ' + anoBase +
    ' - total após atributos:',
    datasetAno.size()
  );

  print(
    'Ano ' + anoBase +
    ' - classes após atributos:',
    datasetAno.aggregate_histogram(
      'classe'
    )
  );

  return datasetAno;
}

// ------------------------------------------------------
// PROCESSAMENTO E EXPORTAÇÃO DE UM ANO
// ------------------------------------------------------

var datasetAno = criarDatasetAno(
  ANO_PROCESSAR
);

print(
  'Ano processado:',
  ANO_PROCESSAR
);

print(
  'Quantidade final:',
  datasetAno.size()
);

print(
  'Distribuição das classes:',
  datasetAno.aggregate_histogram(
    'classe'
  )
);

print(
  'Distribuição por conjunto:',
  datasetAno.aggregate_histogram(
    'conjunto'
  )
);

print(
  'Quantidade de blocos espaciais:',
  datasetAno.aggregate_count_distinct(
    'bloco_espacial'
  )
);

print(
  'Primeiro registro:',
  datasetAno.first().toDictionary()
);

Export.table.toDrive({
  collection: datasetAno,
  description:
    'dataset_vegetacao_secundaria_' +
    ANO_PROCESSAR,
  folder: 'TP2_IA',
  fileNamePrefix:
    'dataset_vegetacao_secundaria_' +
    ANO_PROCESSAR,
  fileFormat: 'CSV'
});
