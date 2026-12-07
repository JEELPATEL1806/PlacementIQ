"""Flask ML service: resume analysis, placement prediction, embeddings, FAISS search and K-Means.
Only the Node backend should call this service (it is not meant to be exposed to browsers)."""
import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv()

from flask import Flask, jsonify, request
from ml import predict
from nlp import resume_parser
from nlp.embedder import embed_texts, backend_name
from nlp.vector_store import VectorStore

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024
store = VectorStore(Path(__file__).parent / "vector_store")


@app.before_request
def check_internal_key():
    key = os.environ.get("INTERNAL_API_KEY", "").strip()
    if key.startswith("["):   # "[PASTE ... HERE]" placeholder = not configured
        key = ""
    if key and request.path != "/health" and request.headers.get("X-Internal-Key") != key:
        return jsonify({"error": "Unauthorized"}), 401


@app.errorhandler(ValueError)
def bad_input(err):
    return jsonify({"error": str(err)}), 422


@app.errorhandler(FileNotFoundError)
def model_missing(err):
    return jsonify({"error": str(err)}), 503


@app.get("/health")
def health():
    return jsonify({"status": "ok", "embedding_backend": backend_name(), "vectors": store.stats()})


@app.get("/models/info")
def models_info():
    return jsonify(predict.model_info())


# ---------- resume ----------
@app.post("/resume/analyze")
def analyze_resume():
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "No file uploaded"}), 400
    raw = resume_parser.extract_text(file.read())
    if len(raw.strip()) < 50:
        raise ValueError("No readable text found. Scanned/image-only PDFs are not supported.")
    parsed = resume_parser.parse_resume(raw)
    parsed["score"] = round(predict.score_resume(parsed["features"]), 1)   # ML number
    parsed["feedback"] = resume_parser.build_feedback(parsed)               # rule-based text
    return jsonify(parsed)


@app.post("/resume/score")
def resume_score():
    """Re-score a resume from edited features (used after the student corrects extracted projects)."""
    features = (request.get_json() or {}).get("features", {})
    return jsonify({"score": round(predict.score_resume(features), 1), "feedback": resume_parser.build_feedback({"features": features})})


# ---------- placement + clustering (clustering is kept for internal use; it is not shown to students) ----------
@app.post("/placement/predict")
def placement():
    return jsonify(predict.predict_placement(request.get_json() or {}))


@app.post("/cluster")
def cluster():
    body = request.get_json() or {}
    return jsonify(predict.cluster_students(body.get("rows", []), body.get("student"), body.get("min_rows", 10)))


# ---------- embeddings + FAISS ----------
@app.post("/embed")
def embed():
    texts = (request.get_json() or {}).get("texts", [])
    return jsonify({"embeddings": embed_texts(texts).tolist()})


@app.post("/vectors/upsert")
def vectors_upsert():
    docs = (request.get_json() or {}).get("docs", [])
    if not docs:
        return jsonify({"upserted": 0})
    for i in range(0, len(docs), 128):  # embed in batches; save the index once at the end
        batch = docs[i:i + 128]
        store.upsert(batch, embed_texts([d["text"] for d in batch]), save=(i + 128 >= len(docs)))
    return jsonify({"upserted": len(docs)})


@app.post("/vectors/delete")
def vectors_delete():
    flt = (request.get_json() or {}).get("filter") or {}
    if not flt:
        raise ValueError("A filter is required")
    return jsonify({"deleted": store.remove_where(flt)})


@app.post("/vectors/search")
def vectors_search():
    body = request.get_json() or {}
    if not body.get("query"):
        raise ValueError("query is required")
    vector = embed_texts([body["query"]])[0]
    return jsonify({"results": store.search(vector, int(body.get("k", 5)), body.get("filter"))})


@app.get("/vectors/stats")
def vectors_stats():
    return jsonify(store.stats())


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)))
