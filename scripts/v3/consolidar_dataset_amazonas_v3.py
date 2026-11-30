from __future__ import annotations

import argparse
import json
import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd


PADRAO_ARQUIVO = re.compile(
    r"dataset_amazonas_essencial_(?P<ano>20\d{2})_lote_(?P<lote>\d{2})\.csv$"
)

ANOS_ESPERADOS = {2018, 2019, 2020, 2021}
LOTES_ESPERADOS = {1, 2, 3, 4, 5, 6, 7}
VALOR_AUSENTE = -9999

COLUNAS_METADADOS = [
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
    "bloco_espaco_temporal",
]

COLUNAS_ATRIBUTOS = [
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
    "expansao_antropica_3anos_entorno_1000m_pct",
]

COLUNAS_ESPERADAS = COLUNAS_METADADOS + COLUNAS_ATRIBUTOS


@dataclass(frozen=True)
class Caminhos:
    entrada: Path
    saida: Path

    @property
    def qualidade(self) -> Path:
        return self.saida / "quality"

    @property
    def consolidado(self) -> Path:
        return self.saida / "dataset_amazonas_essencial_2018_2021.csv.gz"

    @property
    def treino(self) -> Path:
        return self.saida / "dataset_amazonas_treino.csv.gz"

    @property
    def validacao(self) -> Path:
        return self.saida / "dataset_amazonas_validacao.csv.gz"

    @property
    def teste(self) -> Path:
        return self.saida / "dataset_amazonas_teste.csv.gz"

    @property
    def resumo(self) -> Path:
        return self.saida / "resumo_dataset.json"


def criar_argumentos() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Valida e consolida o dataset Amazonas v3."
    )
    parser.add_argument(
        "--entrada",
        type=Path,
        default=Path("data/raw/v3/dataset"),
    )
    parser.add_argument(
        "--saida",
        type=Path,
        default=Path("data/processed/v3"),
    )
    return parser.parse_args()


def listar_arquivos(entrada: Path) -> list[Path]:
    arquivos = sorted(entrada.glob("20*/*.csv"))

    if not arquivos:
        raise FileNotFoundError(
            f"Nenhum CSV encontrado em {entrada.resolve()}."
        )

    encontrados = set()

    for arquivo in arquivos:
        correspondencia = PADRAO_ARQUIVO.fullmatch(arquivo.name)

        if not correspondencia:
            raise ValueError(f"Nome de arquivo inválido: {arquivo.name}")

        encontrados.add(
            (
                int(correspondencia.group("ano")),
                int(correspondencia.group("lote")),
            )
        )

    esperados = {
        (ano, lote)
        for ano in ANOS_ESPERADOS
        for lote in LOTES_ESPERADOS
    }

    faltantes = sorted(esperados - encontrados)
    extras = sorted(encontrados - esperados)

    if faltantes:
        raise ValueError(f"Combinações ano/lote ausentes: {faltantes}")

    if extras:
        raise ValueError(f"Combinações ano/lote inesperadas: {extras}")

    if len(arquivos) != 28:
        raise ValueError(
            f"Esperados 28 arquivos, encontrados {len(arquivos)}."
        )

    return arquivos


def validar_colunas(df: pd.DataFrame, arquivo: Path) -> None:
    ausentes = sorted(set(COLUNAS_ESPERADAS) - set(df.columns))
    extras = sorted(set(df.columns) - set(COLUNAS_ESPERADAS))

    if ausentes:
        raise ValueError(f"{arquivo.name}: colunas ausentes: {ausentes}")

    if extras:
        raise ValueError(f"{arquivo.name}: colunas extras: {extras}")


def ler_arquivo(arquivo: Path) -> tuple[pd.DataFrame, dict]:
    correspondencia = PADRAO_ARQUIVO.fullmatch(arquivo.name)

    if correspondencia is None:
        raise ValueError(f"Nome inválido: {arquivo.name}")

    ano_arquivo = int(correspondencia.group("ano"))
    lote_arquivo = int(correspondencia.group("lote"))

    df = pd.read_csv(arquivo, low_memory=False)
    validar_colunas(df, arquivo)

    if df.empty:
        raise ValueError(f"{arquivo.name}: arquivo vazio.")

    df = df[COLUNAS_ESPERADAS].copy()

    ano_encontrado = set(df["ano_base"].dropna().astype(int).unique())
    lote_encontrado = set(df["lote"].dropna().astype(int).unique())

    if ano_encontrado != {ano_arquivo}:
        raise ValueError(
            f"{arquivo.name}: ano_base incompatível: {sorted(ano_encontrado)}"
        )

    if lote_encontrado != {lote_arquivo}:
        raise ValueError(
            f"{arquivo.name}: lote incompatível: {sorted(lote_encontrado)}"
        )

    classes = set(df["classe"].dropna().astype(int).unique())

    if not classes.issubset({0, 1}):
        raise ValueError(
            f"{arquivo.name}: classes inválidas: {sorted(classes)}"
        )

    estados = set(df["estado"].dropna().astype(str).str.strip().unique())

    if estados != {"Amazonas"}:
        raise ValueError(
            f"{arquivo.name}: estado inesperado: {sorted(estados)}"
        )

    df["municipio"] = df["municipio"].astype(str).str.strip()
    df["conjunto"] = df["conjunto"].astype(str).str.strip().str.lower()

    conjuntos = set(df["conjunto"].dropna().unique())
    conjuntos_validos = {"treino", "validacao", "teste"}

    if not conjuntos.issubset(conjuntos_validos):
        raise ValueError(
            f"{arquivo.name}: conjuntos inválidos: {sorted(conjuntos)}"
        )

    marcadores_ausentes = int(
        (df[COLUNAS_ATRIBUTOS] == VALOR_AUSENTE).sum().sum()
    )

    df[COLUNAS_ATRIBUTOS] = (
        df[COLUNAS_ATRIBUTOS]
        .replace(VALOR_AUSENTE, np.nan)
        .apply(pd.to_numeric, errors="coerce")
    )

    resumo = {
        "arquivo": str(arquivo),
        "ano": ano_arquivo,
        "lote": lote_arquivo,
        "linhas": int(len(df)),
        "municipios": int(df["municipio"].nunique()),
        "classe_0": int((df["classe"] == 0).sum()),
        "classe_1": int((df["classe"] == 1).sum()),
        "marcadores_menos_9999": marcadores_ausentes,
        "ausentes_apos_conversao": int(
            df[COLUNAS_ATRIBUTOS].isna().sum().sum()
        ),
        "ids_duplicados_no_arquivo": int(
            df["id_amostra"].duplicated().sum()
        ),
    }

    return df, resumo


def validar_consolidado(df: pd.DataFrame) -> None:
    if df.empty:
        raise ValueError("O dataset consolidado ficou vazio.")

    if df.shape[1] != 53:
        raise ValueError(
            f"Esperadas 53 colunas, encontradas {df.shape[1]}."
        )

    ids_nulos = int(df["id_amostra"].isna().sum())
    ids_duplicados = int(df["id_amostra"].duplicated().sum())

    if ids_nulos:
        raise ValueError(f"Foram encontrados {ids_nulos} IDs nulos.")

    if ids_duplicados:
        exemplos = (
            df.loc[
                df["id_amostra"].duplicated(keep=False),
                "id_amostra",
            ]
            .head(10)
            .tolist()
        )
        raise ValueError(
            f"Foram encontrados {ids_duplicados} IDs duplicados. "
            f"Exemplos: {exemplos}"
        )

    if set(df["ano_base"].astype(int).unique()) != ANOS_ESPERADOS:
        raise ValueError("Nem todos os anos esperados estão presentes.")

    combinacoes = (
        df.groupby(["ano_base", "lote"])
        .size()
        .reset_index(name="quantidade")
    )

    if len(combinacoes) != 28:
        raise ValueError(
            "O consolidado não contém as 28 combinações de ano e lote."
        )

    conjuntos_por_municipio = (
        df[["municipio", "conjunto"]]
        .drop_duplicates()
        .groupby("municipio")["conjunto"]
        .nunique()
    )

    inconsistentes = conjuntos_por_municipio[
        conjuntos_por_municipio > 1
    ]

    if not inconsistentes.empty:
        raise ValueError(
            "Municípios presentes em mais de um conjunto: "
            f"{inconsistentes.index.tolist()}"
        )


def salvar_relatorios(
    df: pd.DataFrame,
    resumos_arquivos: list[dict],
    caminhos: Caminhos,
) -> dict:
    caminhos.qualidade.mkdir(parents=True, exist_ok=True)

    pd.DataFrame(resumos_arquivos).to_csv(
        caminhos.qualidade / "qualidade_arquivos.csv",
        index=False,
    )

    (
        df.groupby(["ano_base", "lote", "classe"])
        .size()
        .rename("quantidade")
        .reset_index()
        .to_csv(
            caminhos.qualidade / "distribuicao_ano_lote_classe.csv",
            index=False,
        )
    )

    (
        df.groupby(["conjunto", "municipio", "ano_base", "classe"])
        .size()
        .rename("quantidade")
        .reset_index()
        .to_csv(
            caminhos.qualidade / "distribuicao_municipio_ano_classe.csv",
            index=False,
        )
    )

    faltantes = pd.DataFrame(
        {
            "atributo": COLUNAS_ATRIBUTOS,
            "quantidade_ausente": [
                int(df[coluna].isna().sum())
                for coluna in COLUNAS_ATRIBUTOS
            ],
            "percentual_ausente": [
                float(df[coluna].isna().mean() * 100)
                for coluna in COLUNAS_ATRIBUTOS
            ],
        }
    ).sort_values("percentual_ausente", ascending=False)

    faltantes.to_csv(
        caminhos.qualidade / "dados_faltantes.csv",
        index=False,
    )

    resumo = {
        "linhas": int(len(df)),
        "colunas": int(df.shape[1]),
        "atributos_preditivos": len(COLUNAS_ATRIBUTOS),
        "anos": sorted(df["ano_base"].astype(int).unique().tolist()),
        "municipios": int(df["municipio"].nunique()),
        "municipios_por_conjunto": {
            conjunto: int(parte["municipio"].nunique())
            for conjunto, parte in df.groupby("conjunto")
        },
        "linhas_por_conjunto": {
            conjunto: int(len(parte))
            for conjunto, parte in df.groupby("conjunto")
        },
        "classes": {
            str(int(classe)): int(quantidade)
            for classe, quantidade in (
                df["classe"].value_counts().sort_index().items()
            )
        },
        "ids_duplicados": int(df["id_amostra"].duplicated().sum()),
        "valores_ausentes": int(
            df[COLUNAS_ATRIBUTOS].isna().sum().sum()
        ),
        "arquivos_processados": len(resumos_arquivos),
        "maior_percentual_ausente": (
            None
            if faltantes.empty
            else {
                "atributo": str(faltantes.iloc[0]["atributo"]),
                "percentual": float(
                    faltantes.iloc[0]["percentual_ausente"]
                ),
            }
        ),
    }

    with caminhos.resumo.open("w", encoding="utf-8") as arquivo:
        json.dump(resumo, arquivo, indent=2, ensure_ascii=False)

    return resumo


def salvar_datasets(df: pd.DataFrame, caminhos: Caminhos) -> None:
    caminhos.saida.mkdir(parents=True, exist_ok=True)

    df.to_csv(
        caminhos.consolidado,
        index=False,
        compression="gzip",
    )

    destinos = {
        "treino": caminhos.treino,
        "validacao": caminhos.validacao,
        "teste": caminhos.teste,
    }

    for conjunto, destino in destinos.items():
        parte = df.loc[df["conjunto"] == conjunto].copy()

        if parte.empty:
            raise ValueError(f"O conjunto {conjunto} ficou vazio.")

        parte.to_csv(
            destino,
            index=False,
            compression="gzip",
        )


def main() -> None:
    argumentos = criar_argumentos()
    caminhos = Caminhos(argumentos.entrada, argumentos.saida)

    arquivos = listar_arquivos(caminhos.entrada)
    partes = []
    resumos = []

    print(f"Arquivos encontrados: {len(arquivos)}")

    for indice, arquivo in enumerate(arquivos, start=1):
        print(f"[{indice:02d}/28] {arquivo}")
        parte, resumo = ler_arquivo(arquivo)
        partes.append(parte)
        resumos.append(resumo)

    dataset = pd.concat(partes, ignore_index=True, sort=False)
    dataset = dataset.sort_values(
        ["conjunto", "municipio", "ano_base", "classe", "id_amostra"]
    ).reset_index(drop=True)

    validar_consolidado(dataset)
    salvar_datasets(dataset, caminhos)
    resumo = salvar_relatorios(dataset, resumos, caminhos)

    print("\nConsolidação concluída.")
    print(f"Linhas: {resumo['linhas']:,}".replace(",", "."))
    print(f"Colunas: {resumo['colunas']}")
    print(f"Atributos: {resumo['atributos_preditivos']}")
    print(f"Municípios: {resumo['municipios']}")
    print(f"Classes: {resumo['classes']}")
    print(f"Ausentes: {resumo['valores_ausentes']:,}".replace(",", "."))
    print(f"Dataset: {caminhos.consolidado}")
    print(f"Resumo: {caminhos.resumo}")


if __name__ == "__main__":
    main()
