import os
import sys
from pathlib import Path

# Make "app" importable when pytest runs from backend/.
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

# Configure a throwaway SQLite database before the app config is imported.
DB_PATH = BACKEND_DIR / "pytest-formflow.db"
if DB_PATH.exists():
    DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{DB_PATH.as_posix()}"
os.environ["SECRET_KEY"] = "pytest-secret"
