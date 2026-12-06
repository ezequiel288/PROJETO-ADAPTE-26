import math
import sqlite3
from datetime import date, timedelta

from werkzeug.security import check_password_hash


ROLES = {"student", "teacher", "admin"}
ROLE_NAMES = {"student": "Aluno", "teacher": "Professor", "admin": "Administrador"}


class ServiceError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def required_text(data, field, label, maximum=200):
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ServiceError(f"{label} é obrigatório.")
    value = value.strip()
    if len(value) > maximum:
        raise ServiceError(f"{label} deve ter no máximo {maximum} caracteres.")
    return value


def _validated_evaluation_date(data):
    evaluation_date = required_text(data, "evaluation_date", "Data da avaliação", 10)
    try:
        parsed_date = date.fromisoformat(evaluation_date)
    except ValueError as error:
        raise ServiceError("A data deve estar no formato AAAA-MM-DD.") from error
    if parsed_date.isoformat() != evaluation_date:
        raise ServiceError("A data deve estar no formato AAAA-MM-DD.")
    return evaluation_date


def _validated_birth_date(data):
    birth_date = required_text(data, "birth_date", "Data de nascimento", 10)
    try:
        parsed_date = date.fromisoformat(birth_date)
    except ValueError as error:
        raise ServiceError("A data de nascimento deve estar no formato AAAA-MM-DD.") from error
    if parsed_date.isoformat() != birth_date:
        raise ServiceError("A data de nascimento deve estar no formato AAAA-MM-DD.")
    if parsed_date > date.today():
        raise ServiceError("A data de nascimento não pode estar no futuro.")
    return birth_date


def _validated_proesp_sex(data):
    proesp_sex = data.get("proesp_sex")
    if proesp_sex not in {"male", "female"}:
        raise ServiceError("Informe masculino ou feminino para a referência PROESP.")
    return proesp_sex


def _validated_measurement_result(value):
    if isinstance(value, bool):
        raise ServiceError("Resultado deve ser numérico.")
    try:
        result = float(value)
    except (OverflowError, TypeError, ValueError) as error:
        raise ServiceError("Resultado deve ser numérico.") from error
    if not math.isfinite(result) or result < 0:
        raise ServiceError("Resultado deve ser um número finito não negativo.")
    return result


def public_user(user):
    result = {
        key: user[key]
        for key in (
            "id", "name", "email", "role", "status", "registration",
            "birth_date", "proesp_sex", "created_at", "class_ids",
        )
        if key in user
    }
    result["role_name"] = ROLE_NAMES[user["role"]]
    return result


class AuthService:
    def __init__(self, users):
        self.users = users

    def authenticate(self, email, password):
        user = self.users.find_by_email(email)
        if not user or user["status"] != "active":
            return None
        if not check_password_hash(user["password_hash"], password):
            return None
        return user

    def authenticate_payload(self, data):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados de login em JSON.")
        email = required_text(data, "email", "E-mail", 254)
        password = data.get("password")
        if not isinstance(password, str) or not password:
            raise ServiceError("Senha é obrigatória.")
        user = self.authenticate(email, password)
        if not user:
            raise ServiceError("E-mail ou senha inválidos.", 401)
        return user


class UserService:
    def __init__(self, users, classes):
        self.users = users
        self.classes = classes

    def find_by_id(self, user_id):
        return self.users.find_by_id(user_id)

    def list_users(self):
        return [public_user(user) for user in self.users.list_users()]

    def counts(self):
        return self.users.counts()

    def create(self, data):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados do usuário em JSON.")
        name = required_text(data, "name", "Nome")
        email = required_text(data, "email", "E-mail", 254)
        password = required_text(data, "password", "Senha", 128)
        role = data.get("role")
        if "@" not in email:
            raise ServiceError("Informe um e-mail válido.")
        if len(password) < 8:
            raise ServiceError("A senha deve ter pelo menos 8 caracteres.")
        if not isinstance(role, str) or role not in ROLES:
            raise ServiceError("Perfil inválido.")

        birth_date = None
        proesp_sex = None
        if role == "student":
            birth_date = _validated_birth_date(data)
            proesp_sex = _validated_proesp_sex(data)

        registration = data.get("registration")
        if registration is not None and (
            not isinstance(registration, str) or len(registration) > 100
        ):
            raise ServiceError("Matrícula inválida.")

        class_ids = data.get("class_ids", [])
        if role == "student" and data.get("class_id") is not None:
            class_ids = [data["class_id"]]
        if not isinstance(class_ids, list) or any(
            not isinstance(class_id, str) for class_id in class_ids
        ):
            raise ServiceError("Vínculos de turma inválidos.")
        class_ids = list(dict.fromkeys(class_ids))
        if role == "admin" and class_ids:
            raise ServiceError("Administradores não podem ser vinculados a turmas.")
        if not self.classes.all_exist(class_ids):
            raise ServiceError("Uma ou mais turmas não foram encontradas.")

        try:
            user = self.users.create(
                name, email, password, role, registration, class_ids,
                birth_date, proesp_sex,
            )
        except sqlite3.IntegrityError as error:
            raise ServiceError("Já existe uma conta com este e-mail.", 409) from error
        return public_user(user)

    def update_student_profile(self, user_id, data):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados do perfil em JSON.")
        student = self.users.find_by_id(user_id)
        if not student or student["role"] != "student":
            raise ServiceError("Aluno não encontrado.", 404)
        birth_date = _validated_birth_date(data)
        proesp_sex = _validated_proesp_sex(data)
        updated_student = self.users.update_student_profile(
            user_id, birth_date, proesp_sex
        )
        if not updated_student:
            raise ServiceError("Aluno não encontrado.", 404)
        return public_user(updated_student)

    def update_student(self, user_id, data):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados do aluno em JSON.")
        student = self.users.find_by_id(user_id)
        if not student or student["role"] != "student":
            raise ServiceError("Aluno não encontrado.", 404)

        name = required_text(data, "name", "Nome")
        email = required_text(data, "email", "E-mail", 254)
        if "@" not in email:
            raise ServiceError("Informe um e-mail válido.")
        new_password = data.get("password")
        if new_password == "":
            new_password = None
        elif new_password is not None:
            if not isinstance(new_password, str) or not new_password.strip():
                raise ServiceError("Senha inválida.")
            if len(new_password) < 8:
                raise ServiceError("A senha deve ter pelo menos 8 caracteres.")
            if len(new_password) > 128:
                raise ServiceError("Senha deve ter no máximo 128 caracteres.")
        registration = data.get("registration")
        if registration is not None and (
            not isinstance(registration, str) or len(registration) > 100
        ):
            raise ServiceError("Matrícula inválida.")
        birth_date = _validated_birth_date(data)
        proesp_sex = _validated_proesp_sex(data)
        class_ids = data.get("class_ids", [])
        if not isinstance(class_ids, list) or any(
            not isinstance(class_id, str) for class_id in class_ids
        ):
            raise ServiceError("Vínculos de turma inválidos.")
        class_ids = list(dict.fromkeys(class_ids))
        if not self.classes.all_exist(class_ids):
            raise ServiceError("Uma ou mais turmas não foram encontradas.")

        try:
            updated_student = self.users.update_student(
                user_id, name, email, registration, birth_date, proesp_sex,
                class_ids, new_password,
            )
        except sqlite3.IntegrityError as error:
            raise ServiceError("Já existe uma conta com este e-mail.", 409) from error
        if not updated_student:
            raise ServiceError("Aluno não encontrado.", 404)
        return public_user(updated_student)

    def delete_student(self, user_id):
        result = self.users.delete_student(user_id)
        if result == "not_found":
            raise ServiceError("Aluno não encontrado.", 404)
        if result == "has_evaluations":
            raise ServiceError(
                "Este aluno possui avaliações vinculadas e não pode ser apagado.",
                409,
            )


class ClassService:
    def __init__(self, classes):
        self.classes = classes

    def list_for(self, user):
        return self.classes.list_for(user)

    def students(self, class_id, user):
        if user["role"] == "teacher" and not self.classes.teacher_assigned(
            class_id, user["id"]
        ):
            raise ServiceError("Turma não encontrada.", 404)
        return self.classes.students(class_id)

    def student_classes(self, student_id):
        return self.classes.student_classes(student_id)

    def assert_teacher_assigned(self, class_id, teacher_id):
        if not self.classes.teacher_assigned(class_id, teacher_id):
            raise ServiceError("Você não está vinculado a esta turma.", 403)

    def assert_student_in_class(self, class_id, student_id):
        if not self.classes.has_student(class_id, student_id):
            raise ServiceError("O aluno selecionado não pertence a esta turma.")

    def assert_exists_for_teacher(self, class_id, user):
        if class_id and user["role"] == "teacher" and not self.classes.teacher_assigned(
            class_id, user["id"]
        ):
            raise ServiceError("Turma não encontrada.", 404)


class EvaluationService:
    def __init__(self, evaluations, classes):
        self.evaluations = evaluations
        self.classes = classes

    def list_for(self, user, student_id=None):
        if student_id and user["role"] == "student":
            raise ServiceError(
                "Alunos só podem consultar os próprios registros.", 403
            )
        return self.evaluations.list_for(user, student_id)

    def find_for(self, user, assessment_id):
        evaluation = self.evaluations.find_for(user, assessment_id)
        if not evaluation:
            raise ServiceError("Avaliação não encontrada.", 404)
        return evaluation

    def create(self, data, teacher):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados da avaliação em JSON.")
        class_id = required_text(data, "class_id", "Turma", 100)
        student_id = required_text(data, "student_id", "Aluno", 100)
        evaluation_type = data.get("evaluation_type")
        if evaluation_type is None or (
            isinstance(evaluation_type, str) and not evaluation_type.strip()
        ):
            evaluation_type = "Avaliação física"
        evaluation_type = required_text(
            {"evaluation_type": evaluation_type},
            "evaluation_type",
            "Tipo de avaliação",
            120,
        )
        evaluation_date = _validated_evaluation_date(data)
        result = _validated_measurement_result(data.get("result"))
        unit = data.get("unit", "")
        observations = data.get("observations", "")
        if not isinstance(unit, str) or len(unit) > 30:
            raise ServiceError("Unidade inválida.")
        if not isinstance(observations, str) or len(observations) > 2000:
            raise ServiceError("Observações devem ter no máximo 2000 caracteres.")

        self.classes.assert_teacher_assigned(class_id, teacher["id"])
        self.classes.assert_student_in_class(class_id, student_id)
        return self.evaluations.create(
            {
                "student_id": student_id,
                "teacher_id": teacher["id"],
                "class_id": class_id,
                "evaluation_type": evaluation_type,
                "evaluation_date": evaluation_date,
                "result": result,
                "unit": unit.strip(),
                "observations": observations.strip(),
                "status": "pending",
            }
        )

    def create_many(self, data, teacher):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados da avaliação em JSON.")
        class_id = required_text(data, "class_id", "Turma", 100)
        student_id = required_text(data, "student_id", "Aluno", 100)
        evaluation_date = _validated_evaluation_date(data)
        observations = data.get("observations", "")
        measurements = data.get("measurements")
        if not isinstance(observations, str) or len(observations) > 2000:
            raise ServiceError("Observações devem ter no máximo 2000 caracteres.")
        if not isinstance(measurements, list) or not measurements:
            raise ServiceError("Informe pelo menos um resultado da avaliação.")

        validated_measurements = []
        for measurement in measurements:
            if not isinstance(measurement, dict):
                raise ServiceError("Os resultados da avaliação são inválidos.")
            evaluation_type = measurement.get("evaluation_type")
            if evaluation_type is None or (
                isinstance(evaluation_type, str) and not evaluation_type.strip()
            ):
                evaluation_type = "Avaliação física"
            evaluation_type = required_text(
                {"evaluation_type": evaluation_type},
                "evaluation_type",
                "Tipo de avaliação",
                120,
            )
            result = _validated_measurement_result(measurement.get("result"))
            unit = measurement.get("unit", "")
            if not isinstance(unit, str) or len(unit) > 30:
                raise ServiceError("Unidade inválida.")
            validated_measurements.append(
                {
                    "evaluation_type": evaluation_type,
                    "result": result,
                    "unit": unit.strip(),
                }
            )

        self.classes.assert_teacher_assigned(class_id, teacher["id"])
        self.classes.assert_student_in_class(class_id, student_id)
        return self.evaluations.create_many(
            [
                {
                    "student_id": student_id,
                    "teacher_id": teacher["id"],
                    "class_id": class_id,
                    "evaluation_type": measurement["evaluation_type"],
                    "evaluation_date": evaluation_date,
                    "result": measurement["result"],
                    "unit": measurement["unit"],
                    "observations": observations.strip(),
                    "status": "pending",
                }
                for measurement in validated_measurements
            ]
        )

    def update_many(self, assessment_id, data, teacher):
        if not isinstance(data, dict):
            raise ServiceError("Envie os dados da avaliação em JSON.")
        data = {**data, "class_id": data.get("class_id"), "student_id": data.get("student_id")}
        existing = self.evaluations.find_for(teacher, assessment_id)
        if not existing:
            raise ServiceError("Avaliação não encontrada.", 404)
        class_id = data.get("class_id") or existing["class_id"]
        student_id = data.get("student_id") or existing["student_id"]
        evaluation_date = data.get("evaluation_date") or existing["evaluation_date"]
        if "evaluation_date" in data:
            evaluation_date = _validated_evaluation_date(data)
        observations = data.get("observations", existing["observations"])
        measurements = data.get("measurements")
        if measurements is None:
            measurements = existing["measurements"]
        if not isinstance(observations, str) or len(observations) > 2000:
            raise ServiceError("Observações devem ter no máximo 2000 caracteres.")
        if not isinstance(measurements, list) or not measurements:
            raise ServiceError("Informe pelo menos um resultado da avaliação.")

        validated_measurements = []
        for measurement in measurements:
            if not isinstance(measurement, dict):
                raise ServiceError("Os resultados da avaliação são inválidos.")
            evaluation_type = measurement.get("evaluation_type") or "Avaliação física"
            evaluation_type = required_text(
                {"evaluation_type": evaluation_type},
                "evaluation_type",
                "Tipo de avaliação",
                120,
            )
            result = _validated_measurement_result(measurement.get("result"))
            unit = measurement.get("unit", "")
            if not isinstance(unit, str) or len(unit) > 30:
                raise ServiceError("Unidade inválida.")
            validated_measurements.append({
                "student_id": student_id,
                "teacher_id": teacher["id"],
                "class_id": class_id,
                "evaluation_type": evaluation_type,
                "evaluation_date": evaluation_date,
                "result": result,
                "unit": unit.strip(),
                "observations": observations.strip(),
            })

        self.classes.assert_teacher_assigned(class_id, teacher["id"])
        self.classes.assert_student_in_class(class_id, student_id)
        evaluation = self.evaluations.update_many(
            assessment_id,
            validated_measurements,
            teacher,
        )
        if not evaluation:
            raise ServiceError("Avaliação não encontrada.", 404)
        return evaluation

    def publish(self, assessment_id, teacher):
        evaluation = self.evaluations.publish(assessment_id, teacher)
        if not evaluation:
            raise ServiceError("Avaliação não encontrada.", 404)
        return evaluation

    def delete(self, assessment_id, teacher):
        deleted = self.evaluations.delete(assessment_id, teacher)
        if not deleted:
            raise ServiceError("Avaliação não encontrada.", 404)

    def summary(self, student_id=None, class_id=None):
        return self.evaluations.summary(student_id, class_id)


class DashboardService:
    def __init__(self, users, classes, evaluations):
        self.users = users
        self.classes = classes
        self.evaluations = evaluations

    def get_for(self, user):
        if user["role"] == "student":
            summary = self.evaluations.summary(student_id=user["id"])
            records = self.evaluations.list_for(user)[:5]
            return {
                "role": user["role"],
                "summary": summary,
                "recent_evaluations": records,
            }
        if user["role"] == "teacher":
            class_list = self.classes.list_for(user)
            records = self.evaluations.list_for(user)
            return {
                "role": user["role"],
                "summary": {
                    "students": sum(item["student_count"] for item in class_list),
                    "classes": len(class_list),
                    "evaluations": len(records),
                    "pending": sum(item["status"] == "pending" for item in records),
                },
                "recent_evaluations": records[:8],
                "class_ids": [item["id"] for item in class_list],
            }
        return {"role": user["role"], "summary": {"users": self.users.counts()}}


class SettingsService:
    def __init__(self, settings):
        self.settings = settings

    def get_all(self):
        return self.settings.get_all()

    def update(self, data):
        if not isinstance(data, dict):
            raise ServiceError("Envie as configurações em JSON.")
        institution = required_text(
            data, "institution_name", "Nome da instituição", 200
        )
        school_year = required_text(data, "school_year", "Ano letivo", 4)
        if not school_year.isdigit() or len(school_year) != 4:
            raise ServiceError("Ano letivo deve ter quatro dígitos.")
        contact_name = data.get("contact_name", "")
        if not isinstance(contact_name, str) or len(contact_name) > 200:
            raise ServiceError("Responsável inválido.")
        protocol = data.get("protocol", "PROESP")
        if not isinstance(protocol, str) or protocol not in {
            "PROESP",
            "Outro protocolo",
        }:
            raise ServiceError("Protocolo de avaliação inválido.")
        return self.settings.update(
            {
                "institution_name": institution,
                "school_year": school_year,
                "contact_name": contact_name.strip(),
                "protocol": protocol,
            }
        )


class ReportService:
    def __init__(self, evaluations, classes):
        self.evaluations = evaluations
        self.classes = classes

    def get_for(self, user, period="year", class_id=None):
        if period not in {"year", "30", "90", "all"}:
            raise ServiceError("Período inválido.")
        self.classes.assert_exists_for_teacher(class_id, user)
        records = self.evaluations.list_for(user)
        if class_id:
            records = [record for record in records if record["class_id"] == class_id]
        today = date.today()
        if period == "year":
            records = [
                record for record in records
                if record["evaluation_date"][:4] == str(today.year)
            ]
        elif period != "all":
            # Sem limite superior: avaliações com data futura não somem do relatório.
            cutoff = (today - timedelta(days=int(period))).isoformat()
            records = [
                record for record in records
                if record["evaluation_date"] >= cutoff
            ]
        by_month = {}
        for record in records:
            month = record["evaluation_date"][:7]
            month_data = by_month.setdefault(
                month,
                {
                    "count": 0,
                    "assessment_count": 0,
                    "measurement_types": [],
                    "evaluations": [],
                },
            )
            month_data["count"] += record.get(
                "measurement_count",
                len(record.get("measurements", [])),
            )
            month_data["assessment_count"] += 1
            for measurement in record.get("measurements", []):
                measurement_type = measurement["evaluation_type"]
                if measurement_type not in month_data["measurement_types"]:
                    month_data["measurement_types"].append(measurement_type)
            month_data["evaluations"].append({
                "assessment_id": record["assessment_id"],
                "evaluation_date": record["evaluation_date"],
                "evaluation_type": record["evaluation_type"],
                "student_name": record["student_name"],
                "class_name": record["class_name"],
                "teacher_name": record["teacher_name"],
                "status": record["status"],
                "observations": record["observations"],
                "measurements": record["measurements"],
            })
        return {
            "summary": {
                "total": len(records),
                "completed": sum(record["status"] == "completed" for record in records),
                "pending": sum(record["status"] == "pending" for record in records),
                "measurement_count": sum(
                    record.get("measurement_count", len(record.get("measurements", [])))
                    for record in records
                ),
            },
            "by_month": [
                {
                    "month": month,
                    "count": data["count"],
                    "assessment_count": data["assessment_count"],
                    "measurement_types": data["measurement_types"],
                    "evaluations": data["evaluations"],
                }
                for month, data in sorted(by_month.items())
            ],
            "evaluations": records,
        }

    @staticmethod
    def safe_csv_text(value):
        text = str(value or "")
        if text.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")):
            return "'" + text
        return text
