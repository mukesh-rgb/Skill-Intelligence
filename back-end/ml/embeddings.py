"""
Semantic similarity service.

Primary backend: Sentence Transformers ("all-MiniLM-L6-v2"), which turns each
text into a 384-dimensional vector so that texts with similar MEANING are close
together, even when they use different words.

Fallback backend: TF-IDF (word + character n-grams) from scikit-learn. Used
automatically if sentence-transformers is not installed or the model cannot be
downloaded, so the app always works. The active backend is reported in every
result so the report/UI can say which method was used.

Thresholds differ per backend because their similarity scales differ.
"""

import logging
import os
from functools import lru_cache

import numpy as np

log = logging.getLogger("embeddings")

MODEL_NAME = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

# Similarity thresholds per backend
THRESHOLDS = {
    "sentence-transformers": {"strong": 0.62, "medium": 0.50, "skill_alias": 0.72},
    "tfidf": {"strong": 0.45, "medium": 0.32, "skill_alias": 0.75},
}


@lru_cache(maxsize=1)
def _load_model():
    if os.getenv("DISABLE_SENTENCE_TRANSFORMERS") == "1":
        return None
    try:
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer(MODEL_NAME)
        log.info("Loaded Sentence Transformer model %s", MODEL_NAME)
        return model
    except Exception as error:  # not installed, or model download failed
        log.warning("Sentence Transformers unavailable (%s); using TF-IDF fallback", error)
        return None


def backend_name() -> str:
    return "sentence-transformers" if _load_model() is not None else "tfidf"


def thresholds() -> dict:
    return THRESHOLDS[backend_name()]


def _normalize(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return matrix / norms


def embed(texts: list) -> np.ndarray:
    """Sentence-Transformer embeddings (normalised). Only valid for that backend."""
    model = _load_model()
    vectors = model.encode(list(texts), batch_size=64, show_progress_bar=False)
    return _normalize(np.asarray(vectors, dtype=np.float32))


def similarity_matrix(texts_a: list, texts_b: list) -> np.ndarray:
    """Cosine similarity between every text in A and every text in B (shape len(A) x len(B))."""
    if not texts_a or not texts_b:
        return np.zeros((len(texts_a), len(texts_b)), dtype=np.float32)

    model = _load_model()
    if model is not None:
        return embed(texts_a) @ embed(texts_b).T

    # TF-IDF fallback: fit on both lists so they share one vocabulary
    from sklearn.feature_extraction.text import TfidfVectorizer
    from scipy.sparse import hstack

    corpus = list(texts_a) + list(texts_b)
    word = TfidfVectorizer(analyzer="word", ngram_range=(1, 2), lowercase=True, sublinear_tf=True)
    char = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), lowercase=True, sublinear_tf=True)
    matrix = hstack([word.fit_transform(corpus), char.fit_transform(corpus)]).tocsr()
    dense = _normalize(matrix.toarray().astype(np.float32))
    a, b = dense[: len(texts_a)], dense[len(texts_a):]
    return a @ b.T
