from app import create_app

app = create_app()

if __name__ == "__main__":
    # Local development only. In Docker we will use gunicorn.
    app.run(host="0.0.0.0", port=5000, debug=True)
