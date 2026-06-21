// ======================================================
// VALIDAÇÃO DA ÁREA DE ESTUDO
// BIOMA AMAZÔNIA BRASILEIRO
// ======================================================

// ------------------------------------------------------
// 1. LIMITE DOS BIOMAS
// ------------------------------------------------------

var biomas = ee.FeatureCollection(
  "projects/tp2-vegetacao-secundaria/assets/biomas_250mil",
);

print("Primeiro registro dos biomas:", biomas.first());

print("Propriedades disponíveis:", biomas.first().propertyNames());

print("Biomas encontrados:", biomas.aggregate_array("Bioma").distinct().sort());

var biomaAmazonia = biomas.filter(ee.Filter.stringContains("Bioma", "Amaz"));

print("Quantidade de feições do Bioma Amazônia:", biomaAmazonia.size());

// ------------------------------------------------------
// 2. ESTADOS SELECIONADOS
// ------------------------------------------------------

var nomesEstados = [
  "Amazonas",
  "Para",
  "Acre",
  "Rondonia",
  "Roraima",
  "Amapa",
  "Mato Grosso",
];

var estadosBrasil = ee
  .FeatureCollection("FAO/GAUL/2015/level1")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.inList("ADM1_NAME", nomesEstados));

print(
  "Estados encontrados:",
  estadosBrasil.aggregate_array("ADM1_NAME").sort(),
);

print("Quantidade de estados:", estadosBrasil.size());

// ------------------------------------------------------
// 3. RECORTE DO BIOMA NOS ESTADOS
// ------------------------------------------------------

var areaEstudo = estadosBrasil
  .geometry()
  .intersection(biomaAmazonia.geometry(), ee.ErrorMargin(100));

var areaEstudoFeature = ee.FeatureCollection([
  ee.Feature(areaEstudo, {
    nome: "Bioma Amazônia brasileiro",
  }),
]);

print("Área de estudo em km²:", areaEstudo.area(100).divide(1000000));

// ------------------------------------------------------
// 4. MUNICÍPIOS CANDIDATOS
// ------------------------------------------------------

var municipiosBrasil = ee
  .FeatureCollection("FAO/GAUL/2015/level2")
  .filter(ee.Filter.eq("ADM0_NAME", "Brazil"))
  .filter(ee.Filter.inList("ADM1_NAME", nomesEstados));

var municipiosBiomaAmazonia = municipiosBrasil
  .filterBounds(areaEstudo)
  .map(function (municipio) {
    var geometriaNoBioma = municipio
      .geometry()
      .intersection(areaEstudo, ee.ErrorMargin(100));

    var areaBiomaKm2 = geometriaNoBioma.area(100).divide(1000000);

    var areaMunicipioKm2 = municipio.geometry().area(100).divide(1000000);

    var percentualNoBioma = areaBiomaKm2.divide(areaMunicipioKm2).multiply(100);

    return municipio.set({
      municipio: municipio.get("ADM2_NAME"),
      estado: municipio.get("ADM1_NAME"),
      area_bioma_km2: areaBiomaKm2,
      percentual_no_bioma: percentualNoBioma,
    });
  })
  .filter(ee.Filter.gte("percentual_no_bioma", 50));

print("Quantidade de municípios candidatos:", municipiosBiomaAmazonia.size());

print(
  "Quantidade por estado:",
  municipiosBiomaAmazonia.aggregate_histogram("estado"),
);

print(
  "Primeiros municípios:",
  municipiosBiomaAmazonia
    .select(["estado", "municipio", "area_bioma_km2", "percentual_no_bioma"])
    .sort("estado")
    .limit(30),
);

// ------------------------------------------------------
// 5. VISUALIZAÇÃO
// ------------------------------------------------------

Map.clear();

Map.centerObject(areaEstudoFeature, 4);

Map.addLayer(
  biomaAmazonia.style({
    color: "006400",
    fillColor: "228B2233",
    width: 2,
  }),
  {},
  "Bioma Amazônia completo",
);

Map.addLayer(
  areaEstudoFeature.style({
    color: "FF0000",
    fillColor: "FF000022",
    width: 3,
  }),
  {},
  "Área de estudo",
);

Map.addLayer(
  estadosBrasil.style({
    color: "0000FF",
    fillColor: "00000000",
    width: 2,
  }),
  {},
  "Estados selecionados",
);

Map.addLayer(
  municipiosBiomaAmazonia.style({
    color: "FFFF00",
    fillColor: "00000000",
    width: 1,
  }),
  {},
  "Municípios candidatos",
);

Export.table.toDrive({
  collection: municipiosBiomaAmazonia.select([
    "estado",
    "municipio",
    "area_bioma_km2",
    "percentual_no_bioma",
  ]),
  description: "municipios_candidatos_bioma_amazonia",
  folder: "TP2_IA",
  fileNamePrefix: "municipios_candidatos_bioma_amazonia",
  fileFormat: "CSV",
});
