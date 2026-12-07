import os
import secrets
from pathlib import Path

from flask import Flask

from backend.business.services import (
    AuthService,
    ClassService,
    DashboardService,
    EvaluationService,
    ReportService,
    SettingsService,
    UserService,
)
from backend.data.database import Database
from backend.data.repositories import (
    ClassRepository,
    EvaluationRepository,
    SettingsRepository,
    UserRepository,
)
from backend.presentation.controllers import register_controllers
from backend.presentation.views import views


def _environment_flag(name, default=False):
    value = os.environ.get(name)
    if value is None:
        return default

    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(f"{name} must be a boolean value.")


def create_app(test_config=None):
    app = Flask(__name__, static_folder=None)
    backend_directory = Path(__file__).resolve().parent
    is_render = os.environ.get("RENDER", "").strip().lower() == "true"
    configured_database = os.environ.get("ADAPTE_DATABASE")
    if configured_database:
        configured_database_path = Path(configured_database)
        if not configured_database_path.is_absolute():
            configured_database_path = backend_directory / configured_database_path
        configured_database = str(configured_database_path.resolve())

    default_database = (
        backend_directory / "data" / "render_demo.sqlite3"
        if is_render
        else backend_directory / "instance" / "adapte.sqlite3"
    )
    app.config.update(
        SECRET_KEY=os.environ.get("ADAPTE_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=configured_database or str(default_database),
        SEED_DEMO_DATA=_environment_flag("ADAPTE_SEED_DEMO_DATA", not is_render),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=_environment_flag("ADAPTE_HTTPS_ONLY", is_render),
        MAX_CONTENT_LENGTH=1024 * 1024,
    )
    if test_config:
        app.config.update(test_config)

    database = Database(app.config["DATABASE"])
    database.initialize(app.config["SEED_DEMO_DATA"])

    user_repository = UserRepository(database)
    class_repository = ClassRepository(database)
    evaluation_repository = EvaluationRepository(database)
    settings_repository = SettingsRepository(database)

    class_service = ClassService(class_repository)
    services = {
        "auth": AuthService(user_repository),
        "users": UserService(user_repository, class_repository),
        "classes": class_service,
        "evaluations": EvaluationService(evaluation_repository, class_service),
        "dashboard": DashboardService(
            user_repository, class_repository, evaluation_repository
        ),
        "settings": SettingsService(settings_repository),
        "reports": ReportService(evaluation_repository, class_service),
    }

    app.extensions["adapte_database"] = database
    app.extensions["adapte_services"] = services
    app.register_blueprint(views)
    register_controllers(app)
    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host=os.environ.get("ADAPTE_HOST", "0.0.0.0"),
        port=int(os.environ.get("ADAPTE_PORT", "5000")),
        debug=os.environ.get("ADAPTE_DEBUG") == "1",
    )
