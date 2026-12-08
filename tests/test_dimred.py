"""Similarity-map checks: frontend/data/dimred.json matches a fresh PCA run and is internally consistent.
Run from the repo root: python tests/test_dimred.py  (needs pandas, numpy, scikit-learn)."""
import json, os, sys
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import dimred as dr  # noqa: E402

d = json.load(open(os.path.join(ROOT, "frontend", "data", "dimred.json"), encoding="utf-8"))
wide, feats = dr.profile_matrix(pd.read_csv(os.path.join(ROOT, "data", "processed", "pk_city_monthly_clean.csv")))
Z, pca, scores, loadings = dr.run_pca(wide.to_numpy())
ok = 0
def check(name, cond):
    global ok
    print(("[PASS] " if cond else "[FAIL] ") + name); ok += bool(cond)
    if not cond: sys.exit(1)

check("160 city-years x 48 features", Z.shape == (160, 48) and d["meta"]["n"] == 160 and len(d["features"]) == 48)
check("explained variance sums to 1", abs(sum(d["pca"]["explained"]) - 1) < 1e-3)
check("explained variance matches a fresh run", np.allclose(d["pca"]["explained"], pca.explained_variance_ratio_, atol=1e-4))
# PCA sign is arbitrary per component: compare up to sign
sgn = np.sign([np.dot(scores[:, k], [p["pc"][k] for p in d["points"]]) for k in range(4)])
check("PC scores match a fresh run (up to sign)", np.allclose(scores[:, :4] * sgn, [p["pc"] for p in d["points"]], atol=2e-3))
corr = np.array([[np.corrcoef(Z[:, j], scores[:, k])[0, 1] for k in range(4)] for j in range(48)])
check("loadings equal corr(feature, PC score)", np.allclose(np.array(d["pca"]["loadings"]), corr * sgn, atol=2e-3))
D = np.linalg.norm(Z[:, None] - Z[None], axis=2); np.fill_diagonal(D, np.inf)
check("nearest neighbours are the 48-D nearest", all(p["nn"][0] == int(np.argmin(D[i])) for i, p in enumerate(d["points"])))
check("every point has t-SNE coords for each perplexity", all(len(p["tsne"]) == len(d["tsne"]["perplexities"]) for p in d["points"]))
check("trustworthiness in [0, 1]", all(0 <= v <= 1 for v in d["trustworthiness"].values()))
print(f"{ok} checks passed")
