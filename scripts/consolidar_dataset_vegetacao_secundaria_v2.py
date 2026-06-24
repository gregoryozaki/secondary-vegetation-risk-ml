from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd


# ============================================================
# 1. CONFIGURAÇÃO
# ============================================================

# Altere somente este caminho.
PASTA_DADOS = Path(
    "/home/gregoryozaki/Documentos/IA/TP2/"
    "secondary-vegetation-risk-ml/data/TP2_IA_Dataset_V2"
)

PASTA_SAIDA = PASTA_DADOS / "consolidados"
PASTA_MUNICIPIOS = PASTA_SAIDA / "municipios"

PASTA_SAIDA.mkdir(parents=True, exist_ok=True)
PASTA_MUNICIPIOS.mkdir(parents=True, exist_ok=True)

COLUNAS_METADADOS = [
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
]

GRUPOS_ESPERADOS = {
    "g1_espectral_relevo",
    "g2_clima_fogo",
    "g3_contexto_300_1000_expansao",
    "g4_contexto_3000",
    "g5_distancias_fragmentacao",
}

ESTADOS_SLUG = [
    "mato_grosso",
    "amazonas",
    "rondonia",
    "roraima",
    "amapa",
    "acre",
    "para",
]


# ============================================================
# 2. FUNÇÕES AUXILIARES
# ============================================================

def ler_csv(caminho: Path) -> pd.DataFrame:
    tabela = pd.read_csv(caminho, low_memory=False)

    if "id_amostra" not in tabela.columns:
        raise ValueError(f"Arquivo sem id_amostra: {caminho.name}")

    duplicados = int(tabela["id_amostra"].duplicated().sum())
    if duplicados:
        raise ValueError(
            f"{caminho.name} possui {duplicados} IDs duplicados."
        )

    return tabela


def identificar_estado(restante: str) -> tuple[str, str]:
    for estado in ESTADOS_SLUG:
        prefixo = estado + "_"
        if restante.startswith(prefixo):
            return estado, restante[len(prefixo):]

    raise ValueError(f"Estado não reconhecido: {restante}")


def interpretar_arquivo_grupo(
    caminho: Path,
) -> tuple[str, int, str, str] | None:
    nome = caminho.stem
    prefixo = "dataset_v2_"

    if not nome.startswith(prefixo):
        return None

    restante = nome[len(prefixo):]

    try:
        estado, restante = identificar_estado(restante)
    except ValueError:
        return None

    correspondencia = re.match(
        r"(?P<ano>\d{4})_"
        r"(?P<municipio>.+?)_"
        r"(?P<grupo>g\d_.+)$",
        restante,
    )

    if correspondencia is None:
        return None

    return (
        estado,
        int(correspondencia.group("ano")),
        correspondencia.group("municipio"),
        correspondencia.group("grupo"),
    )


def validar_metadados_iguais(
    base: pd.DataFrame,
    nova: pd.DataFrame,
    caminho: Path,
) -> None:
    if set(base["id_amostra"]) != set(nova["id_amostra"]):
        raise ValueError(
            f"IDs diferentes entre os grupos em {caminho.name}."
        )

    colunas = [
        coluna
        for coluna in COLUNAS_METADADOS
        if (
            coluna != "id_amostra"
            and coluna in base.columns
            and coluna in nova.columns
        )
    ]

    comparacao = base[["id_amostra"] + colunas].merge(
        nova[["id_amostra"] + colunas],
        on="id_amostra",
        how="inner",
        suffixes=("_base", "_nova"),
        validate="one_to_one",
    )

    for coluna in colunas:
        esquerda = comparacao[f"{coluna}_base"].fillna("__NA__").astype(str)
        direita = comparacao[f"{coluna}_nova"].fillna("__NA__").astype(str)

        if not bool((esquerda == direita).all()):
            raise ValueError(
                f"Metadados divergentes em '{coluna}' no arquivo "
                f"{caminho.name}."
            )


def unir_grupos_municipio(
    arquivos: list[Path],
    destino: Path,
) -> pd.DataFrame:
    informacoes = [interpretar_arquivo_grupo(caminho) for caminho in arquivos]
    grupos = {informacao[3] for informacao in informacoes if informacao}

    faltantes = GRUPOS_ESPERADOS - grupos
    extras = grupos - GRUPOS_ESPERADOS

    if faltantes:
        raise ValueError(
            f"Faltam grupos para {destino.name}: {sorted(faltantes)}"
        )

    if extras:
        raise ValueError(
            f"Grupos inesperados para {destino.name}: {sorted(extras)}"
        )

    arquivos = sorted(
        arquivos,
        key=lambda caminho: interpretar_arquivo_grupo(caminho)[3],
    )

    base = ler_csv(arquivos[0])

    for caminho in arquivos[1:]:
        nova = ler_csv(caminho)
        validar_metadados_iguais(base, nova, caminho)

        colunas_novas = [
            coluna
            for coluna in nova.columns
            if (
                coluna not in COLUNAS_METADADOS
                and coluna not in base.columns
            )
        ]

        base = base.merge(
            nova[["id_amostra"] + colunas_novas],
            on="id_amostra",
            how="inner",
            validate="one_to_one",
        )

    base.to_csv(destino, index=False, compression="gzip")
    return base


def concatenar_verticalmente(
    tabelas: list[pd.DataFrame],
    nome: str,
) -> pd.DataFrame:
    if not tabelas:
        raise ValueError(f"Nenhuma tabela recebida para {nome}.")

    referencia = set(tabelas[0].columns)

    for indice, tabela in enumerate(tabelas[1:], start=2):
        colunas = set(tabela.columns)

        if colunas != referencia:
            raise ValueError(
                f"Colunas incompatíveis em {nome}, tabela {indice}. "
                f"Faltantes={sorted(referencia - colunas)}; "
                f"extras={sorted(colunas - referencia)}"
            )

    resultado = pd.concat(tabelas, ignore_index=True)

    duplicados = int(resultado["id_amostra"].duplicated().sum())
    if duplicados:
        raise ValueError(
            f"{nome} possui {duplicados} IDs duplicados."
        )

    return resultado


def adicionar_papel(
    tabela: pd.DataFrame,
    papel: str,
    conjunto_modelagem: str | None = None,
) -> pd.DataFrame:
    resultado = tabela.copy()
    resultado["conjunto_original"] = resultado["conjunto"]
    resultado["papel_avaliacao"] = papel

    if conjunto_modelagem is None:
        resultado["conjunto_modelagem"] = resultado["conjunto"]
    else:
        resultado["conjunto_modelagem"] = conjunto_modelagem

    return resultado


def salvar(tabela: pd.DataFrame, nome: str) -> Path:
    caminho = PASTA_SAIDA / f"{nome}.csv.gz"
    tabela.to_csv(caminho, index=False, compression="gzip")

    print(
        f"Salvo: {caminho.name} | "
        f"{len(tabela):,} linhas | {tabela.shape[1]} colunas"
    )

    return caminho


# ============================================================
# 3. UNIR OS CINCO GRUPOS DE CADA MUNICÍPIO
# ============================================================

arquivos_grupos = []

for caminho in sorted(PASTA_DADOS.glob("dataset_v2_*_g*.csv")):
    informacao = interpretar_arquivo_grupo(caminho)
    if informacao is not None:
        arquivos_grupos.append((caminho, informacao))

grupos_por_municipio: dict[
    tuple[str, int, str],
    list[Path],
] = {}

for caminho, (estado, ano, municipio, grupo) in arquivos_grupos:
    chave = (estado, ano, municipio)
    grupos_por_municipio.setdefault(chave, []).append(caminho)

municipios_consolidados: dict[
    tuple[str, int, str],
    pd.DataFrame,
] = {}

print("\nUnindo grupos por município...")

for (estado, ano, municipio), arquivos in sorted(
    grupos_por_municipio.items()
):
    destino = (
        PASTA_MUNICIPIOS
        / f"dataset_v2_{estado}_{ano}_{municipio}.csv.gz"
    )

    tabela = unir_grupos_municipio(arquivos, destino)
    municipios_consolidados[(estado, ano, municipio)] = tabela

    print(
        f"  OK: {estado} | {ano} | {municipio} | "
        f"{len(tabela):,} linhas"
    )


# ============================================================
# 4. DATASET PRINCIPAL: ACRE + AMAPÁ, 2018–2021
# ============================================================

tabelas_principais = []

for ano in (2018, 2019, 2020, 2021):
    caminho = PASTA_DADOS / f"dataset_v2_acre_{ano}.csv"

    if not caminho.exists():
        raise FileNotFoundError(f"Arquivo ausente: {caminho.name}")

    tabelas_principais.append(ler_csv(caminho))

for ano in (2018, 2019, 2021):
    caminho = PASTA_DADOS / f"dataset_v2_amapa_{ano}.csv"

    if not caminho.exists():
        raise FileNotFoundError(f"Arquivo ausente: {caminho.name}")

    tabelas_principais.append(ler_csv(caminho))

tabelas_amapa_2020 = [
    tabela
    for (estado, ano, municipio), tabela
    in municipios_consolidados.items()
    if estado == "amapa" and ano == 2020
]

if len(tabelas_amapa_2020) != 4:
    raise ValueError(
        "Esperava quatro municípios completos do Amapá em 2020, "
        f"mas encontrei {len(tabelas_amapa_2020)}."
    )

amapa_2020 = concatenar_verticalmente(
    tabelas_amapa_2020,
    "Amapá 2020",
)

salvar(amapa_2020, "dataset_v2_amapa_2020")
tabelas_principais.append(amapa_2020)

principal = concatenar_verticalmente(
    tabelas_principais,
    "dataset principal",
)

principal = adicionar_papel(
    principal,
    papel="principal_acre_amapa",
)

salvar(
    principal,
    "dataset_principal_acre_amapa_2018_2021",
)


# ============================================================
# 5. TESTE EXTERNO: AMAZONAS 2021
# ============================================================

tabelas_amazonas_2021 = [
    tabela
    for (estado, ano, municipio), tabela
    in municipios_consolidados.items()
    if estado == "amazonas" and ano == 2021
]

if len(tabelas_amazonas_2021) != 7:
    raise ValueError(
        "Esperava sete municípios completos do Amazonas em 2021, "
        f"mas encontrei {len(tabelas_amazonas_2021)}."
    )

amazonas_externo = concatenar_verticalmente(
    tabelas_amazonas_2021,
    "Amazonas 2021 externo",
)

amazonas_externo = adicionar_papel(
    amazonas_externo,
    papel="externo_amazonas_2021",
    conjunto_modelagem="teste_externo",
)

salvar(
    amazonas_externo,
    "dataset_externo_amazonas_2021",
)


# ============================================================
# 6. BORBA 2018–2020: SOMENTE ANÁLISE COMPLEMENTAR
# ============================================================

tabelas_borba = []

for ano in (2018, 2019, 2020):
    caminho = PASTA_DADOS / f"dataset_v2_amazonas_{ano}_borba.csv"

    if caminho.exists():
        tabelas_borba.append(ler_csv(caminho))

if tabelas_borba:
    borba_complementar = concatenar_verticalmente(
        tabelas_borba,
        "Borba complementar",
    )

    borba_complementar = adicionar_papel(
        borba_complementar,
        papel="exploratorio_borba_2018_2020",
        conjunto_modelagem="somente_exploratorio",
    )

    salvar(
        borba_complementar,
        "dataset_exploratorio_borba_2018_2020",
    )
else:
    borba_complementar = None


# ============================================================
# 7. TABELA MESTRE COM TODOS OS DADOS DISPONÍVEIS
# ============================================================

partes_mestre = [principal, amazonas_externo]

if borba_complementar is not None:
    partes_mestre.append(borba_complementar)

mestre = concatenar_verticalmente(
    partes_mestre,
    "dataset mestre",
)

colunas_numericas = mestre.select_dtypes(
    include=[np.number]
).columns.tolist()

quantidade_marcadores = int(
    (mestre[colunas_numericas] == -9999).sum().sum()
)

mestre = mestre.replace(-9999, np.nan)

salvar(
    mestre,
    "dataset_mestre_todos_disponiveis",
)


# ============================================================
# 8. RELATÓRIOS DE QUALIDADE
# ============================================================

resumo = (
    mestre.groupby(
        [
            "papel_avaliacao",
            "conjunto_modelagem",
            "estado",
            "ano_base",
            "classe",
        ],
        dropna=False,
    )
    .size()
    .rename("quantidade")
    .reset_index()
)

resumo.to_csv(
    PASTA_SAIDA / "resumo_dataset_mestre.csv",
    index=False,
)

qualidade = pd.DataFrame(
    {
        "metrica": [
            "linhas",
            "colunas",
            "ids_duplicados",
            "marcadores_-9999_convertidos",
            "valores_ausentes_apos_conversao",
            "estados",
            "municipios",
            "anos",
        ],
        "valor": [
            len(mestre),
            mestre.shape[1],
            int(mestre["id_amostra"].duplicated().sum()),
            quantidade_marcadores,
            int(mestre.isna().sum().sum()),
            mestre["estado"].nunique(),
            mestre["municipio"].nunique(),
            mestre["ano_base"].nunique(),
        ],
    }
)

qualidade.to_csv(
    PASTA_SAIDA / "qualidade_dataset_mestre.csv",
    index=False,
)

print("\nResumo final:")
print(qualidade.to_string(index=False))

print("\nDistribuição por papel e conjunto:")
print(
    mestre.groupby(
        ["papel_avaliacao", "conjunto_modelagem"]
    ).size()
)


# ============================================================
# 9. EXEMPLO DE SEPARAÇÃO PARA TREINAMENTO
# ============================================================

treino = mestre[
    mestre["conjunto_modelagem"] == "treino"
].copy()

validacao = mestre[
    mestre["conjunto_modelagem"] == "validacao"
].copy()

teste = mestre[
    mestre["conjunto_modelagem"] == "teste"
].copy()

teste_externo = mestre[
    mestre["conjunto_modelagem"] == "teste_externo"
].copy()

print("\nConjuntos para modelagem:")
print("Treino:", len(treino))
print("Validação:", len(validacao))
print("Teste:", len(teste))
print("Teste externo Amazonas:", len(teste_externo))

print("\nConsolidação concluída.")
