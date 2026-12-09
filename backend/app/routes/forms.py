from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Form, FormField, Submission
from app.utils.auth import login_required

bp = Blueprint("forms", __name__, url_prefix="/api/forms")


def _owned_form_or_404(form_id):
    form = Form.query.get(form_id)
    if not form or form.user_id != request.current_user.id:
        return None
    return form


@bp.get("")
@login_required
def list_forms():
    forms = Form.query.filter_by(user_id=request.current_user.id).order_by(Form.created_at.desc()).all()
    return jsonify({"forms": [f.to_dict() for f in forms]}), 200


@bp.post("")
@login_required
def create_form():
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "title is required"}), 400

    form = Form(user_id=request.current_user.id, title=title, description=(data.get("description") or "").strip())
    db.session.add(form)
    db.session.flush()

    for i, field in enumerate(data.get("fields", [])):
        label = (field.get("label") or "").strip()
        field_type = (field.get("field_type") or "text").strip()
        if not label:
            continue
        db.session.add(FormField(
            form_id=form.id,
            label=label,
            field_type=field_type,
            required=bool(field.get("required", False)),
            options=field.get("options") or [],
            order=field.get("order", i),
        ))

    db.session.commit()
    return jsonify({"form": form.to_dict(include_fields=True)}), 201


@bp.get("/<int:form_id>")
@login_required
def get_form(form_id):
    form = _owned_form_or_404(form_id)
    if not form:
        return jsonify({"error": "form not found"}), 404
    return jsonify({"form": form.to_dict(include_fields=True)}), 200


@bp.put("/<int:form_id>")
@login_required
def update_form(form_id):
    form = _owned_form_or_404(form_id)
    if not form:
        return jsonify({"error": "form not found"}), 404
    data = request.get_json() or {}

    if "title" in data:
        title = (data.get("title") or "").strip()
        if not title:
            return jsonify({"error": "title is required"}), 400
        form.title = title
    if "description" in data:
        form.description = (data.get("description") or "").strip()
    if "is_published" in data:
        form.is_published = bool(data["is_published"])

    if "fields" in data:
        # Field ids are referenced by submission_answers. Replacing the field
        # list after answers exist would orphan or delete those answers, and
        # PostgreSQL enforces the foreign key (SQLite does not by default).
        # Title/description/publish stay editable; only the schema is locked.
        has_submissions = db.session.query(Submission.id).filter_by(form_id=form.id).first() is not None
        if has_submissions:
            return jsonify({"error": "cannot change fields after the form has submissions"}), 409
        FormField.query.filter_by(form_id=form.id).delete()
        for i, field in enumerate(data.get("fields", [])):
            label = (field.get("label") or "").strip()
            if not label:
                continue
            db.session.add(FormField(
                form_id=form.id,
                label=label,
                field_type=(field.get("field_type") or "text").strip(),
                required=bool(field.get("required", False)),
                options=field.get("options") or [],
                order=field.get("order", i),
            ))

    db.session.commit()
    return jsonify({"form": form.to_dict(include_fields=True)}), 200


@bp.delete("/<int:form_id>")
@login_required
def delete_form(form_id):
    form = _owned_form_or_404(form_id)
    if not form:
        return jsonify({"error": "form not found"}), 404
    db.session.delete(form)
    db.session.commit()
    return jsonify({"message": "form deleted"}), 200


@bp.post("/<int:form_id>/publish")
@login_required
def publish_form(form_id):
    form = _owned_form_or_404(form_id)
    if not form:
        return jsonify({"error": "form not found"}), 404
    form.is_published = True
    db.session.commit()
    return jsonify({"form": form.to_dict()}), 200
