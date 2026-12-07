from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Form, Submission, SubmissionAnswer

bp = Blueprint("public", __name__, url_prefix="/api/public/forms")


@bp.get("/<slug>")
def get_public_form(slug):
    form = Form.query.filter_by(slug=slug, is_published=True).first()
    if not form:
        return jsonify({"error": "form not found"}), 404
    return jsonify({"form": form.to_dict(include_fields=True)}), 200


@bp.post("/<slug>/submit")
def submit_public_form(slug):
    form = Form.query.filter_by(slug=slug, is_published=True).first()
    if not form:
        return jsonify({"error": "form not found"}), 404

    data = request.get_json() or {}
    answers = data.get("answers", [])
    answer_map = {a.get("field_id"): a.get("value", "") for a in answers if "field_id" in a}

    for field in form.fields:
        val = answer_map.get(field.id, "")
        if field.required and (val is None or str(val).strip() == ""):
            return jsonify({"error": f"'{field.label}' is required"}), 400

    submission = Submission(form_id=form.id)
    db.session.add(submission)
    db.session.flush()

    for field in form.fields:
        if field.id in answer_map:
            db.session.add(SubmissionAnswer(
                submission_id=submission.id,
                field_id=field.id,
                value=str(answer_map[field.id]),
            ))

    db.session.commit()
    return jsonify({"message": "submission received", "submission_id": submission.id}), 201
