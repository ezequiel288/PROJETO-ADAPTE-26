from pathlib import Path

from flask import Blueprint, jsonify, send_from_directory


ROOT = Path(__file__).resolve().parents[2]
views = Blueprint("views", __name__)


@views.get("/")
def index():
    return send_from_directory(ROOT, "index.html")


@views.get("/<path:filename>")
def frontend(filename):
    if Path(filename).name != filename or Path(filename).suffix not in {
        ".html",
        ".js",
        ".css",
    }:
        return jsonify(error="Recurso não encontrado."), 404
    return send_from_directory(ROOT, filename)
