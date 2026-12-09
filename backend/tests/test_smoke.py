import uuid

from app import create_app


def test_full_form_lifecycle():
    app = create_app()
    client = app.test_client()
    email = f"user-{uuid.uuid4().hex[:8]}@example.com"

    # Register + authenticate
    res = client.post(
        "/api/auth/register",
        json={"name": "Tester", "email": email, "password": "secret1"},
    )
    assert res.status_code == 201
    token = res.get_json()["token"]
    auth = {"Authorization": f"Bearer {token}"}

    res = client.get("/api/auth/me", headers=auth)
    assert res.status_code == 200
    assert res.get_json()["user"]["email"] == email

    # Unauthenticated access is rejected
    assert client.get("/api/forms").status_code == 401

    # Create a form with two fields
    res = client.post(
        "/api/forms",
        headers=auth,
        json={
            "title": "Feedback",
            "description": "Smoke test",
            "fields": [
                {"label": "Name", "field_type": "text", "required": True},
                {"label": "Rating", "field_type": "dropdown", "options": ["Good", "Bad"]},
            ],
        },
    )
    assert res.status_code == 201
    form = res.get_json()["form"]
    assert len(form["fields"]) == 2

    # Publish and read the public form
    res = client.post(f"/api/forms/{form['id']}/publish", headers=auth)
    assert res.status_code == 200
    assert res.get_json()["form"]["is_published"] is True

    res = client.get(f"/api/public/forms/{form['slug']}")
    assert res.status_code == 200
    fields = res.get_json()["form"]["fields"]

    # Submit a valid answer set
    res = client.post(
        f"/api/public/forms/{form['slug']}/submit",
        json={
            "answers": [
                {"field_id": fields[0]["id"], "value": "Alice"},
                {"field_id": fields[1]["id"], "value": "Good"},
            ]
        },
    )
    assert res.status_code == 201

    # Missing required answer is rejected
    res = client.post(
        f"/api/public/forms/{form['slug']}/submit",
        json={"answers": [{"field_id": fields[0]["id"], "value": ""}]},
    )
    assert res.status_code == 400

    # Submission is visible to the owner
    res = client.get(f"/api/forms/{form['id']}/submissions", headers=auth)
    assert res.status_code == 200
    assert len(res.get_json()["submissions"]) == 1

    # Field schema is locked once answers exist (prevents FK violations)
    res = client.put(
        f"/api/forms/{form['id']}",
        headers=auth,
        json={"fields": [{"label": "Other", "field_type": "text"}]},
    )
    assert res.status_code == 409

    # Metadata remains editable
    res = client.put(
        f"/api/forms/{form['id']}",
        headers=auth,
        json={"title": "Feedback v2"},
    )
    assert res.status_code == 200
    assert res.get_json()["form"]["title"] == "Feedback v2"

    # Delete cascades through submissions/answers
    assert client.delete(f"/api/forms/{form['id']}", headers=auth).status_code == 200

    # Health endpoint reports a live database connection
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json()["database"] == "connected"
