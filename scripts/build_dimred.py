#!/usr/bin/env python3
"""build_dimred.py - export PCA and t-SNE results for the similar-air-profiles maps.

Reads  data/processed/pk_city_monthly_clean.csv  (output of 01_data_preparation.ipynb)
Writes frontend/data/dimred.json

Run from the repo root:  python scripts/build_dimred.py
Needs pandas, numpy, scikit-learn (see notebooks/requirements.txt).
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import pairwise_distances

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dimred as dr  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "processed", "pk_city_monthly_clean.csv")
OUT = os.path.join(ROOT, "frontend", "data", "dimred.json")
N_PC = 4  # components exported for the biplot axes and loadings


def r(x, d=4):
    return round(float(x), d)


def main():
    clean = pd.read_csv(SRC)
    wide, features = dr.profile_matrix(clean)
    X = wide.to_numpy()
    Z, pca, scores, loadings = dr.run_pca(X)

    tsne = {}
    for p in dr.PERPLEXITIES:
        Y, kl = dr.run_tsne(Z, p)
        tsne[p] = {"Y": Y, "kl": kl}
        print(f"t-SNE perplexity {p:>2}: KL = {kl:.3f}")

    trust = dr.neighbour_scores(Z, {"pca": scores[:, :2], **{f"tsne{p}": t["Y"] for p, t in tsne.items()}})

    # 3 nearest city-years in the full 48-D standardized space (ground truth for "similar").
    D = pairwise_distances(Z)
    np.fill_diagonal(D, np.inf)
    nn = np.argsort(D, axis=1)[:, :3]

    annual = clean.groupby(["city", "year"])[[v[0] for v in dr.VARS]].mean()
    points = []
    for i, (city, year) in enumerate(wide.index):
        a = annual.loc[(city, year)]
        points.append({
            "city": city.lower(), "cityName": city, "year": int(year), "group": dr.GROUP_OF[city],
            "pc": [r(s, 3) for s in scores[i, :N_PC]],
            "tsne": {str(p): [r(t["Y"][i, 0], 3), r(t["Y"][i, 1], 3)] for p, t in tsne.items()},
            "annual": {v[1]: r(a[v[0]], 3) for v in dr.VARS},
            "nn": [int(j) for j in nn[i]],
            "nnDist": [r(D[i, j], 2) for j in nn[i]],
        })

    out = {
        "meta": {
            "source": "data/processed/pk_city_monthly_clean.csv",
            "built_by": "scripts/build_dimred.py",
            "n": len(points), "n_features": len(features),
            "description": "Each city-year is a 48-D vector (12 months x 4 variables), every column z-scored before PCA and t-SNE.",
            "vars": [{"id": v[1], "name": v[2], "unit": v[3]} for v in dr.VARS],
            "months": dr.MONTHS,
            "groups": [{"id": g, "name": n, "cities": cs} for g, n, cs in dr.GROUPS],
            "seed": dr.SEED, "k_neighbours": dr.K_NEIGHBOURS,
        },
        "features": features,
        "pca": {
            "explained": [r(x, 5) for x in pca.explained_variance_ratio_],
            "eigenvalues": [r(x, 4) for x in pca.explained_variance_],
            "loadings": [[r(x, 4) for x in row[:N_PC]] for row in loadings],  # 48 rows x N_PC
        },
        "tsne": {
            "perplexities": dr.PERPLEXITIES,
            "kl": {str(p): r(t["kl"], 4) for p, t in tsne.items()},
            "settings": "init='pca', learning_rate='auto', max_iter=2000, random_state=42",
        },
        "trustworthiness": {k: r(v, 4) for k, v in trust.items()},
        "points": points,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    ev = pca.explained_variance_ratio_
    print(f"PCA: PC1 {ev[0]:.1%}, PC2 {ev[1]:.1%}, PC1+PC2 {ev[:2].sum():.1%}")
    print("Trustworthiness (k=10):", {k: round(v, 3) for k, v in trust.items()})
    print(f"Wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
