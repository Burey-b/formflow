from datetime import datetime, timezone
import secrets
from app.extensions import db


class Form(db.Model):
    __tablename__ = "forms"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, default="")
    slug = db.Column(db.String(64), unique=True, nullable=False, index=True, default=lambda: secrets.token_urlsafe(8))
    is_published = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    fields = db.relationship("FormField", backref="form", lazy=True, cascade="all, delete-orphan", order_by="FormField.order")
    submissions = db.relationship("Submission", backref="form", lazy=True, cascade="all, delete-orphan")

    def to_dict(self, include_fields=False):
        data = {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "slug": self.slug,
            "is_published": self.is_published,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "submission_count": len(self.submissions),
        }
        if include_fields:
            data["fields"] = [f.to_dict() for f in self.fields]
        return data


class FormField(db.Model):
    __tablename__ = "form_fields"

    id = db.Column(db.Integer, primary_key=True)
    form_id = db.Column(db.Integer, db.ForeignKey("forms.id"), nullable=False, index=True)
    label = db.Column(db.String(200), nullable=False)
    field_type = db.Column(db.String(50), nullable=False)  # text, textarea, email, number, dropdown, checkbox, date
    required = db.Column(db.Boolean, default=False, nullable=False)
    options = db.Column(db.JSON, default=list)  # for dropdown/checkbox choices
    order = db.Column(db.Integer, default=0, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "label": self.label,
            "field_type": self.field_type,
            "required": self.required,
            "options": self.options or [],
            "order": self.order,
        }
