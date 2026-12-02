"""Flask application factory for the Library Book Manager API.

The factory pattern is used instead of a module-level ``app`` object so
that tests can build an independent application instance with its own
database path and configuration.
"""
import os

from flask import Flask, jsonify
from flask_cors import CORS

from .db import close_db, init_db


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application.

    Args:
        test_config: Optional overrides applied after the default config.
            Tests use this to point ``DATABASE`` at a temporary file.
    """
    app = Flask(__name__)
    CORS(app)

    base_dir = os.path.dirname(os.path.abspath(__file__))
    default_db = os.path.join(base_dir, "library.db")

    app.config.from_mapping(
        DATABASE=os.environ.get("DATABASE", default_db),
        SECRET_KEY=os.environ.get("SECRET_KEY", "dev-secret-key"),
    )

    if test_config:
        app.config.update(test_config)

    app.teardown_appcontext(close_db)

    # Imported here to avoid a circular import: routes imports the db layer.
    from . import routes

    app.register_blueprint(routes.bp)

    @app.route("/api/health")
    def health():
        return jsonify({"status": "ok"}), 200

    @app.route("/")
    def index():
        """Point callers at the API and the frontend.

        The backend is an API-only service, so hitting "/" used to return a
        bare 404. It now explains where the endpoints actually live.
        """
        return jsonify({
            "service": "Library Book Manager API",
            "api": "/api/books",
            "health": "/api/health",
            "frontend": "http://localhost:8080",
        }), 200

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": "Resource not found"}), 404

    @app.errorhandler(405)
    def method_not_allowed(error):
        return jsonify({"error": "Method not allowed"}), 405

    @app.errorhandler(500)
    def internal_server_error(error):
        return jsonify({"error": "Internal server error"}), 500

    # Ensure the schema exists when the app starts in normal mode. Tests
    # create their own schema so they can control the fixture lifecycle.
    if not test_config:
        with app.app_context():
            init_db()

    return app


if __name__ == "__main__":
    create_app().run(host="0.0.0.0", port=5000, debug=True)
