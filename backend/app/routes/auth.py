from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import User
from app.utils.auth import generate_token, login_required

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.post("/register")
def register():
    data = request.get_json() or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name or not email or not password:
        return jsonify({"error": "name, email, and password are required"}), 400
    if len(password) < 6:
        return jsonify({"error": "password must be at least 6 characters"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "email already registered"}), 409

    user = User(name=name, email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    token = generate_token(user.id)
    return jsonify({"user": user.to_dict(), "token": token}), 201


@bp.post("/login")
def login():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "invalid email or password"}), 401

    token = generate_token(user.id)
    return jsonify({"user": user.to_dict(), "token": token}), 200


@bp.post("/logout")
@login_required
def logout():
    # Token auth is stateless; the client removes the token.
    return jsonify({"message": "logged out"}), 200


@bp.get("/me")
@login_required
def me():
    return jsonify({"user": request.current_user.to_dict()}), 200
