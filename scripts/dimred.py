"""dimred.py - Phase 4: PCA and t-SNE of city-year pollution profiles.

Shared by notebooks/04_pca_tsne.ipynb and scripts/build_dimred.py, so the notebook and the
dashboard show exactly the same numbers.

Each city-year is one 48-dimensional vector: 12 monthly values x 4 variables
(PM2.5, AOD, rainfall, NO2). 8 cities x 20 years = 160 observations. Every one of the 48
columns is standardized (z-score) before PCA / t-SNE, so a variable with large units
(rain in mm) does not dominate one with small units (AOD).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE, trustworthiness
from sklearn.preprocessing import StandardScaler

VARS = [  # (column in the clean CSV, dashboard id, display name, unit)
    ("pm25", "pm25", "PM2.5", "µg/m³"),
    ("aod", "aod", "AOD", "dimensionless"),
    ("rain_mm", "rain_mm", "Rainfall", "mm/month"),
    ("no2_e15", "no2", "NO₂", "×10¹⁵ molec/cm²"),
]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

# Geographic groups used to colour the maps. This is the hypothesis from the proposal
# ("do cities group by geography?"), not something the methods are told about.
GROUPS = [
    ("punjab", "Punjab plains", ["Lahore", "Faisalabad", "Multan"]),
    ("north", "North (Potohar & KP)", ["Islamabad", "Peshawar"]),
    ("southwest", "Sindh & Balochistan", ["Karachi", "Hyderabad", "Quetta"]),
]
GROUP_OF = {c: g for g, _, cs in GROUPS for c in cs}

PERPLEXITIES = [5, 15, 30, 50]
SEED = 42
K_NEIGHBOURS = 10  # for the trustworthiness score


def profile_matrix(clean: pd.DataFrame):
    """Wide 160 x 48 matrix. Rows = (city, year), columns = (variable, month) in VARS x MONTHS order."""
    wide = clean.pivot_table(index=["city", "year"], columns="month_num", values=[v[0] for v in VARS])
    wide = wide[[(v[0], m) for v in VARS for m in range(1, 13)]]  # fixed column order
    if wide.isna().any().any():
        raise ValueError("profile matrix has gaps; every city-year needs all 12 months")
    features = [{"var": v[1], "month": m, "label": f"{v[2]} {MONTHS[m - 1]}"} for v in VARS for m in range(1, 13)]
    return wide, features


def run_pca(X: np.ndarray):
    Z = StandardScaler().fit_transform(X)
    pca = PCA(random_state=SEED).fit(Z)
    scores = pca.transform(Z)
    # Loadings = eigenvector x sqrt(eigenvalue), rescaled so each one is exactly the correlation of a
    # standardized feature with the component (StandardScaler uses n, PCA's eigenvalues use n - 1).
    n = Z.shape[0]
    loadings = pca.components_.T * np.sqrt(pca.explained_variance_ * (n - 1) / n)
    return Z, pca, scores, loadings


def run_tsne(Z: np.ndarray, perplexity: float, seed: int = SEED):
    ts = TSNE(n_components=2, perplexity=perplexity, init="pca", learning_rate="auto",
              max_iter=2000, random_state=seed)
    Y = ts.fit_transform(Z)
    return Y, float(ts.kl_divergence_)


def neighbour_scores(Z, embeddings: dict, k: int = K_NEIGHBOURS):
    """Trustworthiness (0..1): how far the 2-D map keeps each point's k nearest 48-D neighbours."""
    return {name: float(trustworthiness(Z, Y, n_neighbors=k)) for name, Y in embeddings.items()}
