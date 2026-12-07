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
    from app.routes.auth import bp as auth_bp
    from app.routes.forms import bp as forms_bp
    from app.routes.public import bp as public_bp
    from app.routes.submissions import bp as submissions_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(forms_bp)
    app.register_blueprint(public_bp)
    app.register_blueprint(submissions_bp)

    @app.get("/api/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            db_status = "connected"
        except Exception:
            return jsonify({"status": "error", "service": "formflow-backend", "database": "disconnected"}), 500
        return jsonify({"status": "ok", "service": "formflow-backend", "database": db_status}), 200

    # Dev convenience for local sqlite. In Docker/production use migrations.
    with app.app_context():
        db.create_all()

    return app
