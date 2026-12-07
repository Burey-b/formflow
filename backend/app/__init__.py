from flask import Flask, jsonify
from .config import Config
from .extensions import db, migrate


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    migrate.init_app(app, db)

    @app.get("/api/health")
    def health():
        # Minimal health check for now. We will add DB connectivity next.
        return jsonify({"status": "ok", "service": "formflow-backend"}), 200

    return app
