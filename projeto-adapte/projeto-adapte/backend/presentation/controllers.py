import csv
import io
from functools import wraps

from flask import Blueprint, Response, current_app, jsonify, request, session

from backend.business.services import ServiceError, public_user


api = Blueprint("api", __name__, url_prefix="/api")


def _services():
    return current_app.extensions["adapte_services"]


def require_roles(*roles):
    def decorator(function):
        @wraps(function)
        def wrapped(*args, **kwargs):
            user_id = session.get("user_id")
            user = _services()["users"].find_by_id(user_id) if user_id else None
            if not user:
                return jsonify(error="Autenticação necessária."), 401
            if user["status"] != "active":
                session.clear()
                return jsonify(error="Esta conta está inativa."), 403
            if roles and user["role"] not in roles:
                return jsonify(error="Você não tem permissão para esta ação."), 403
            request.adapte_user = user
            return function(*args, **kwargs)

        return wrapped

    return decorator


@api.errorhandler(ServiceError)
def handle_service_error(error):
    return jsonify(error=error.message), error.status_code


@api.get("/health")
def health():
    return jsonify(status="ok")


@api.post("/login")
def login():
    user = _services()["auth"].authenticate_payload(
        request.get_json(silent=True)
    )
    session.clear()
    session["user_id"] = user["id"]
    return jsonify(user=public_user(user))


@api.post("/logout")
def logout():
    session.clear()
    return jsonify(message="Sessão encerrada.")


@api.get("/me")
@require_roles()
def me():
    user = public_user(request.adapte_user)
    if request.adapte_user["role"] == "student":
        user["classes"] = _services()["classes"].student_classes(
            request.adapte_user["id"]
        )
        user["class_name"] = user["classes"][0]["name"] if user["classes"] else None
    return jsonify(user=user)


@api.get("/users")
@require_roles("admin")
def list_users():
    return jsonify(users=_services()["users"].list_users())


@api.post("/users")
@require_roles("admin")
def create_user():
    return jsonify(user=_services()["users"].create(request.get_json(silent=True))), 201


@api.put("/users/<user_id>/proesp-profile")
@require_roles("admin")
def update_student_proesp_profile(user_id):
    return jsonify(
        user=_services()["users"].update_student_profile(
            user_id, request.get_json(silent=True)
        )
    )


@api.put("/users/<user_id>")
@require_roles("admin")
def update_student(user_id):
    return jsonify(
        user=_services()["users"].update_student(
            user_id, request.get_json(silent=True)
        )
    )


@api.delete("/users/<user_id>")
@require_roles("admin")
def delete_student(user_id):
    _services()["users"].delete_student(user_id)
    return jsonify(message="Aluno apagado.")


@api.get("/classes")
@require_roles("teacher", "admin")
def list_classes():
    return jsonify(classes=_services()["classes"].list_for(request.adapte_user))


@api.get("/classes/<class_id>/students")
@require_roles("teacher", "admin")
def list_class_students(class_id):
    students = _services()["classes"].students(class_id, request.adapte_user)
    return jsonify(students=students)


@api.get("/evaluations")
@require_roles("student", "teacher", "admin")
def list_evaluations():
    records = _services()["evaluations"].list_for(
        request.adapte_user, request.args.get("student_id")
    )
    return jsonify(evaluations=records)


@api.get("/evaluations/<assessment_id>")
@require_roles("student", "teacher", "admin")
def get_evaluation(assessment_id):
    evaluation = _services()["evaluations"].find_for(
        request.adapte_user, assessment_id
    )
    return jsonify(evaluation=evaluation)


@api.post("/evaluations")
@require_roles("teacher")
def create_evaluation():
    data = request.get_json(silent=True)
    if isinstance(data, dict) and "measurements" in data:
        evaluation = _services()["evaluations"].create_many(
            data, request.adapte_user
        )
        return jsonify(evaluation=evaluation, evaluations=[evaluation]), 201
    evaluation = _services()["evaluations"].create(data, request.adapte_user)
    return jsonify(evaluation=evaluation), 201


@api.put("/evaluations/<assessment_id>")
@require_roles("teacher")
def update_evaluation(assessment_id):
    evaluation = _services()["evaluations"].update_many(
        assessment_id,
        request.get_json(silent=True),
        request.adapte_user,
    )
    return jsonify(evaluation=evaluation)


@api.post("/evaluations/<assessment_id>/publish")
@require_roles("teacher")
def publish_evaluation(assessment_id):
    evaluation = _services()["evaluations"].publish(
        assessment_id,
        request.adapte_user,
    )
    return jsonify(evaluation=evaluation)


@api.delete("/evaluations/<assessment_id>")
@require_roles("teacher")
def delete_evaluation(assessment_id):
    _services()["evaluations"].delete(
        assessment_id,
        request.adapte_user,
    )
    return jsonify(message="Avaliação apagada.")


@api.get("/dashboard")
@require_roles("student", "teacher", "admin")
def dashboard():
    return jsonify(_services()["dashboard"].get_for(request.adapte_user))


@api.get("/settings")
@require_roles("admin")
def get_settings():
    return jsonify(settings=_services()["settings"].get_all())


@api.put("/settings")
@require_roles("admin")
def update_settings():
    settings = _services()["settings"].update(request.get_json(silent=True))
    return jsonify(settings=settings)


@api.get("/reports")
@require_roles("teacher", "admin")
def report_data():
    result = _services()["reports"].get_for(
        request.adapte_user,
        request.args.get("period", "year"),
        request.args.get("class_id"),
    )
    return jsonify(result)


@api.get("/reports/export.csv")
@require_roles("teacher", "admin")
def export_report():
    reports = _services()["reports"]
    result = reports.get_for(
        request.adapte_user,
        request.args.get("period", "year"),
        request.args.get("class_id"),
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Aluno",
            "Turma",
            "Professor",
            "Avaliação",
            "Data",
            "Quantidade de indicadores",
            "Resultados",
            "Status",
            "Observações",
        ]
    )
    for record in result["evaluations"]:
        measurements = "; ".join(
            f'{item["evaluation_type"]}: {item["result"]} {item["unit"]}'.strip()
            for item in record["measurements"]
        )
        writer.writerow(
            [
                reports.safe_csv_text(record["student_name"]),
                reports.safe_csv_text(record["class_name"]),
                reports.safe_csv_text(record["teacher_name"]),
                reports.safe_csv_text(record["evaluation_type"]),
                record["evaluation_date"],
                record["measurement_count"],
                reports.safe_csv_text(measurements),
                record["status"],
                reports.safe_csv_text(record["observations"]),
            ]
        )
    return Response(
        "\ufeff" + output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=relatorio-avaliacoes.csv"},
    )


def register_controllers(app):
    app.register_blueprint(api)
