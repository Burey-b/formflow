from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate

# Extensions are created here, then initialized in create_app().
# This avoids circular imports as the app grows.
db = SQLAlchemy()
migrate = Migrate()
