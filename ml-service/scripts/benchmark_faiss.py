"""Measures real FAISS retrieval latency with time.perf_counter().

Two things are measured SEPARATELY and labelled clearly:
  A) FAISS search only        - query vector already computed
  B) Full matching retrieval  - embed the query text with the embedding model + FAISS search

Usage:
  python -m scripts.benchmark_faiss                      # uses the live index in vector_store/ (after `npm run seed`)
  python -m scripts.benchmark_faiss --from-json          # builds a temporary index from data/jobs_sample.json
                                                          # (create it first with: cd backend && npm run export:jobs)
Results are printed and saved to benchmarks/faiss_latency.json.
"""
import argparse
import json
import random
import tempfile
import time
from pathlib import Path
import numpy as np
from nlp.embedder import embed_texts, backend_name
from nlp.vector_store import VectorStore
from nlp.skills import CATALOG

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--from-json", action="store_true")
parser.add_argument("--queries", type=int, default=200)
args = parser.parse_args()

if args.from_json:
    jobs = json.loads((ROOT / "data" / "jobs_sample.json").read_text())
    store = VectorStore(tempfile.mkdtemp())
    docs = [{"doc_id": f"job:{i}", "meta": {"doc_type": "job"},
             "text": f"{j['role']} at {j['companyName']}. {j['description']} Required skills: {', '.join(j['requiredSkills'])}."}
            for i, j in enumerate(jobs)]
    store.upsert(docs, embed_texts([d["text"] for d in docs]))
else:
    store = VectorStore(ROOT / "vector_store")

n_jobs = store.stats()["by_type"].get("job", 0)
if n_jobs == 0:
    raise SystemExit("No job vectors found. Run `npm run seed` (with the ML service running) or use --from-json.")

# realistic student-style queries built from random skill combinations
all_skills = [s for c in CATALOG["categories"].values() for s in c["skills"]]
random.seed(1)
queries = [f"Target role: student. Skills: {', '.join(random.sample(all_skills, 6))}. Projects: built an app using {random.choice(all_skills)}."
           for _ in range(args.queries)]
vectors = embed_texts(queries)

for v in vectors[:10]:  # warm-up (not measured)
    store.search(v, 10, {"doc_type": "job"})


def summarise(ms):
    a = np.array(ms)
    return {"mean_ms": round(a.mean(), 3), "p50_ms": round(np.percentile(a, 50), 3), "p95_ms": round(np.percentile(a, 95), 3),
            "p99_ms": round(np.percentile(a, 99), 3), "max_ms": round(a.max(), 3), "n_queries": len(a)}


search_only = []
for v in vectors:
    t = time.perf_counter()
    store.search(v, 10, {"doc_type": "job"})
    search_only.append((time.perf_counter() - t) * 1000)

pipeline = []
for q in queries[:100]:
    t = time.perf_counter()
    store.search(embed_texts([q])[0], 10, {"doc_type": "job"})
    pipeline.append((time.perf_counter() - t) * 1000)

report = {"job_vectors_indexed": n_jobs, "embedding_backend": backend_name(), "index_type": "faiss IndexFlatIP (exact, cosine)",
          "A_faiss_search_only": summarise(search_only),
          "B_embed_query_plus_search": summarise(pipeline),
          "target": "< 120 ms", "note": "Measured on this machine; CPU, model and index size change the result."}
(ROOT / "benchmarks").mkdir(exist_ok=True)
(ROOT / "benchmarks" / "faiss_latency.json").write_text(json.dumps(report, indent=2))
print(json.dumps(report, indent=2))
