from datetime import datetime, timezone
from app.extensions import db


class Submission(db.Model):
    __tablename__ = "submissions"

    id = db.Column(db.Integer, primary_key=True)
    form_id = db.Column(db.Integer, db.ForeignKey("forms.id"), nullable=False, index=True)
    submitted_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    answers = db.relationship("SubmissionAnswer", backref="submission", lazy=True, cascade="all, delete-orphan")

    def to_dict(self, include_answers=False):
        data = {
            "id": self.id,
            "form_id": self.form_id,
            "submitted_at": self.submitted_at.isoformat(),
        }
        if include_answers:
            data["answers"] = [a.to_dict() for a in self.answers]
        return data


class SubmissionAnswer(db.Model):
    __tablename__ = "submission_answers"

    id = db.Column(db.Integer, primary_key=True)
    submission_id = db.Column(db.Integer, db.ForeignKey("submissions.id"), nullable=False, index=True)
    field_id = db.Column(db.Integer, db.ForeignKey("form_fields.id"), nullable=False)
    value = db.Column(db.Text, default="")

    field = db.relationship("FormField")

    def to_dict(self):
        return {
            "id": self.id,
            "field_id": self.field_id,
            "label": self.field.label if self.field else None,
            "value": self.value,
        }
