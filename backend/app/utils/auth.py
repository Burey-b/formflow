from functools import wraps
from flask import request, jsonify, current_app
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from app.models import User

TOKEN_SALT = "formflow-auth"


def _serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])


def generate_token(user_id: int) -> str:
    return _serializer().dumps({"user_id": user_id}, salt=TOKEN_SALT)


def verify_token(token: str, max_age_seconds: int = 60 * 60 * 24 * 7):
    data = _serializer().loads(token, salt=TOKEN_SALT, max_age=max_age_seconds)
    return data.get("user_id")


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify({"error": "Authentication required"}), 401
        token = auth.split(" ", 1)[1].strip()
        try:
            user_id = verify_token(token)
        except (BadSignature, SignatureExpired):
            return jsonify({"error": "Invalid or expired token"}), 401
        user = User.query.get(user_id)
        if not user:
            return jsonify({"error": "User not found"}), 401
        request.current_user = user
        return fn(*args, **kwargs)

    return wrapper
