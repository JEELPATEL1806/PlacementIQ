"""Turns text into normalised vectors. Default: Sentence Transformers (all-MiniLM-L6-v2, 384 dims).

EMBEDDING_BACKEND=hash uses a simple lexical hashing vectoriser instead. It needs no model download and
exists ONLY so the pipeline can be tested offline - it is NOT semantic. /health reports which backend is active.
"""
import os
import numpy as np

BACKEND = os.environ.get("EMBEDDING_BACKEND", "sentence-transformers")
MODEL_NAME = os.environ.get("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
DIM = 384
_model = None


def backend_name():
    return BACKEND if BACKEND == "hash" else MODEL_NAME


def embed_texts(texts):
    """Return a float32 array (n, 384) of L2-normalised vectors, so inner product == cosine similarity."""
    global _model
    if not texts:
        return np.zeros((0, DIM), dtype="float32")
    if BACKEND == "hash":
        from sklearn.feature_extraction.text import HashingVectorizer
        vec = HashingVectorizer(n_features=DIM, alternate_sign=False, norm="l2", ngram_range=(1, 2))
        return vec.transform(texts).toarray().astype("float32")
    if _model is None:
        from sentence_transformers import SentenceTransformer  # loaded lazily (slow import)
        _model = SentenceTransformer(MODEL_NAME)
    return np.asarray(_model.encode(texts, normalize_embeddings=True, show_progress_bar=False), dtype="float32")
