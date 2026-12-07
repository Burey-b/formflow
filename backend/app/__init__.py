from flask import Flask, jsonify
from sqlalchemy import text
from .config import Config
from .extensions import db, migrate


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    migrate.init_app(app, db)

    # Import models so Flask-Migrate/Alembic can discover them.
    from app import models  # noqa: F401

    @app.get("/api/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            db_status = "connected"
        except Exception:
            db_status = "disconnected"
            return jsonify({"status": "error", "service": "formflow-backend", "database": db_status}), 500

        return jsonify({"status": "ok", "service": "formflow-backend", "database": db_status}), 200

    return app
