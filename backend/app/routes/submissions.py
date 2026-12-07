from flask import Blueprint, request, jsonify
from app.extensions import db
from app.models import Form, Submission
from app.utils.auth import login_required

bp = Blueprint("submissions", __name__, url_prefix="/api")


@bp.get("/forms/<int:form_id>/submissions")
@login_required
def list_submissions(form_id):
    form = Form.query.get(form_id)
    if not form or form.user_id != request.current_user.id:
        return jsonify({"error": "form not found"}), 404
    subs = Submission.query.filter_by(form_id=form.id).order_by(Submission.submitted_at.desc()).all()
    return jsonify({"submissions": [s.to_dict() for s in subs], "form": form.to_dict()}), 200


@bp.get("/submissions/<int:submission_id>")
@login_required
def get_submission(submission_id):
    sub = Submission.query.get(submission_id)
    if not sub or sub.form.user_id != request.current_user.id:
        return jsonify({"error": "submission not found"}), 404
    return jsonify({"submission": sub.to_dict(include_answers=True), "form": sub.form.to_dict()}), 200


@bp.delete("/submissions/<int:submission_id>")
@login_required
def delete_submission(submission_id):
    sub = Submission.query.get(submission_id)
    if not sub or sub.form.user_id != request.current_user.id:
        return jsonify({"error": "submission not found"}), 404
    db.session.delete(sub)
    db.session.commit()
    return jsonify({"message": "submission deleted"}), 200
