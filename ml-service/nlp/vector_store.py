"""FAISS vector store with metadata. One flat inner-product index (cosine, because vectors are normalised).

Every document has a string doc_id and a meta dict, e.g.
  {"doc_type": "job", "job_id": "...", "company_id": "..."}
  {"doc_type": "resume", "student_id": "...", "resume_version": 3, "section": "projects"}
Re-adding a doc_id replaces it, and remove_where() deletes outdated vectors, so no duplicates are kept.
"""
import json
import threading
from pathlib import Path
import faiss
import numpy as np
from nlp.embedder import DIM, backend_name


class VectorStore:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self._reset()
        self._load()

    def _reset(self):
        self.index = faiss.IndexIDMap(faiss.IndexFlatIP(DIM))
        self.docs = {}        # int id -> {"doc_id", "text", "meta"}
        self.by_doc_id = {}   # doc_id -> int id
        self.next_id = 1

    # ---------- persistence ----------
    def _load(self):
        index_file, meta_file = self.folder / "index.faiss", self.folder / "meta.json"
        if not (index_file.exists() and meta_file.exists()):
            return
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        if meta.get("embedding_backend") != backend_name():
            print("Vector store was built with another embedding model - starting empty (backend will re-index).")
            return
        self.index = faiss.read_index(str(index_file))
        self.docs = {int(k): v for k, v in meta["docs"].items()}
        self.by_doc_id = {v["doc_id"]: k for k, v in self.docs.items()}
        self.next_id = meta["next_id"]

    def save(self):
        faiss.write_index(self.index, str(self.folder / "index.faiss"))
        (self.folder / "meta.json").write_text(json.dumps(
            {"embedding_backend": backend_name(), "next_id": self.next_id, "docs": self.docs}), encoding="utf-8")

    # ---------- write ----------
    def upsert(self, items, vectors, save=True):
        """items: list of {doc_id, text, meta}; vectors: matching normalised array."""
        with self.lock:
            self._remove_ids([self.by_doc_id[i["doc_id"]] for i in items if i["doc_id"] in self.by_doc_id])
            ids = np.arange(self.next_id, self.next_id + len(items), dtype="int64")
            self.next_id += len(items)
            self.index.add_with_ids(vectors, ids)
            for int_id, item in zip(ids, items):
                self.docs[int(int_id)] = {"doc_id": item["doc_id"], "text": item["text"], "meta": item.get("meta", {})}
                self.by_doc_id[item["doc_id"]] = int(int_id)
            if save:
                self.save()

    def _remove_ids(self, int_ids):
        if not int_ids:
            return
        self.index.remove_ids(np.array(int_ids, dtype="int64"))
        for i in int_ids:
            self.by_doc_id.pop(self.docs.pop(i)["doc_id"], None)

    def remove_where(self, flt):
        with self.lock:
            ids = [i for i, d in self.docs.items() if self._matches(d, flt)]
            self._remove_ids(ids)
            self.save()
            return len(ids)

    # ---------- read ----------
    @staticmethod
    def _matches(doc, flt):
        for key, wanted in (flt or {}).items():
            actual = doc["doc_id"] if key == "doc_id" else doc["meta"].get(key)
            if isinstance(wanted, list):      # a list means "value must be one of these"
                if actual not in wanted:
                    return False
            elif actual != wanted:
                return False
        return True

    def search(self, vector, k=5, flt=None):
        """Return the top-k documents (highest cosine similarity first) that match the metadata filter."""
        with self.lock:
            total = self.index.ntotal
            if total == 0:
                return []
            # A flat index is exact and fast at this scale, so with a filter we search everything and filter
            # afterwards. (For millions of vectors use IVF/HNSW with pre-filtering instead.)
            scores, ids = self.index.search(vector.reshape(1, -1), total if flt else min(k, total))
            results = []
            for score, int_id in zip(scores[0], ids[0]):
                doc = self.docs.get(int(int_id))
                if doc is None or not self._matches(doc, flt):
                    continue
                results.append({"doc_id": doc["doc_id"], "text": doc["text"], "meta": doc["meta"], "score": float(score)})
                if len(results) == k:
                    break
            return results

    def stats(self):
        counts = {}
        for d in self.docs.values():
            t = d["meta"].get("doc_type", "unknown")
            counts[t] = counts.get(t, 0) + 1
        return {"total": int(self.index.ntotal), "by_type": counts, "embedding_backend": backend_name()}
