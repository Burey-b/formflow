import os
from dotenv import load_dotenv

# Loads variables from a local .env file during development.
# In production, real environment variables come from the VM/Compose.
load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        # Default for local dev; Docker/VM will override this.
        "sqlite:///formflow.db",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
