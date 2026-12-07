import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.app import create_app
from backend.data.database import Database


class BackendApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        database_path = Path(self.temporary_directory.name) / "test.sqlite3"
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-secret",
                "DATABASE": str(database_path),
                "SEED_DEMO_DATA": True,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def login(self, email, password):
        return self.client.post(
            "/api/login",
            json={"email": email, "password": password},
        )

    def test_login_returns_user_and_sets_session(self):
        response = self.login("professor@exemplo.com", "Professor@2026")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["user"]["role"], "teacher")
        self.assertEqual(self.client.get("/api/me").status_code, 200)

    def test_deployment_environment_configures_database_seed_and_secure_cookie(self):
        database_path = Path(self.temporary_directory.name) / "deployment.sqlite3"
        relative_database_path = os.path.relpath(
            database_path, Path(__file__).resolve().parent,
        )
        with patch.dict(
            os.environ,
            {
                "ADAPTE_DATABASE": relative_database_path,
                "ADAPTE_SECRET_KEY": "deployment-test-secret",
                "ADAPTE_SEED_DEMO_DATA": "false",
                "ADAPTE_HTTPS_ONLY": "true",
            },
        ):
            app = create_app({"TESTING": True})

        self.assertEqual(app.config["DATABASE"], str(database_path))
        self.assertEqual(app.config["SECRET_KEY"], "deployment-test-secret")
        self.assertFalse(app.config["SEED_DEMO_DATA"])
        self.assertTrue(app.config["SESSION_COOKIE_SECURE"])
        with app.extensions["adapte_database"].connect() as connection:
            user_count = connection.execute(
                "SELECT COUNT(*) AS count FROM users"
            ).fetchone()["count"]
        self.assertEqual(user_count, 0)

    def test_render_defaults_to_snapshot_without_seeding_and_uses_secure_cookie(self):
        with patch.dict(os.environ, {"RENDER": "true"}, clear=True):
            with patch.object(Database, "initialize") as initialize:
                app = create_app({"TESTING": True})

        expected_database = (
            Path(__file__).resolve().parent / "data" / "render_demo.sqlite3"
        )
        self.assertEqual(app.config["DATABASE"], str(expected_database))
        self.assertFalse(app.config["SEED_DEMO_DATA"])
        self.assertTrue(app.config["SESSION_COOKIE_SECURE"])
        initialize.assert_called_once_with(False)

    def test_demo_student_is_added_to_existing_database(self):
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            connection.execute(
                "DELETE FROM evaluations WHERE student_id = ?",
                ("student-demo",),
            )
            connection.execute(
                "DELETE FROM users WHERE email = ?",
                ("aluno@exemplo.com",),
            )
        database.initialize(seed_demo_data=True)

        response = self.login("aluno@exemplo.com", "Aluno@2026")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["user"]["role"], "student")

    def test_demo_students_receive_fictional_birth_dates_without_overwriting_profiles(self):
        database = self.app.extensions["adapte_database"]
        expected_birth_dates = {
            "student-demo": "2018-04-15",
            "student-lucas": "2018-09-10",
            "student-ana": "2018-02-20",
            "student-pedro": "2019-07-12",
        }
        with database.connect() as connection:
            students = connection.execute(
                """SELECT id, birth_date, proesp_sex FROM users
                   WHERE id IN (?, ?, ?, ?)""",
                tuple(expected_birth_dates),
            ).fetchall()
            self.assertEqual(
                {student["id"]: student["birth_date"] for student in students},
                expected_birth_dates,
            )
            self.assertTrue(all(student["proesp_sex"] is None for student in students))
            connection.execute(
                "UPDATE users SET birth_date = ? WHERE id = ?",
                ("2014-06-01", "student-demo"),
            )

        database.initialize(seed_demo_data=True)

        with database.connect() as connection:
            preserved_birth_date = connection.execute(
                "SELECT birth_date FROM users WHERE id = ?",
                ("student-demo",),
            ).fetchone()["birth_date"]
        self.assertEqual(preserved_birth_date, "2014-06-01")

    def test_existing_database_migrates_student_proesp_profile_columns(self):
        legacy_path = Path(self.temporary_directory.name) / "legacy.sqlite3"
        connection = sqlite3.connect(legacy_path)
        try:
            connection.execute(
                """CREATE TABLE users (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
                    role TEXT NOT NULL, status TEXT NOT NULL,
                    registration TEXT, created_at TEXT NOT NULL
                )"""
            )
            connection.commit()
        finally:
            connection.close()

        Database(legacy_path).initialize(seed_demo_data=False)

        connection = sqlite3.connect(legacy_path)
        try:
            columns = {
                row[1] for row in connection.execute("PRAGMA table_info(users)")
            }
        finally:
            connection.close()
        self.assertIn("birth_date", columns)
        self.assertIn("proesp_sex", columns)

    def test_seed_evaluations_receive_assessment_ids(self):
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            row = connection.execute(
                """SELECT COUNT(*) AS measurements,
                          COUNT(DISTINCT assessment_id) AS assessments,
                          SUM(CASE WHEN assessment_id IS NULL THEN 1 ELSE 0 END) AS missing
                   FROM evaluations"""
            ).fetchone()

        self.assertEqual(row["measurements"], 6)
        self.assertEqual(row["assessments"], 6)
        self.assertEqual(row["missing"], 0)

    def test_student_cannot_access_administrator_or_teacher_endpoints(self):
        self.login("aluno@exemplo.com", "Aluno@2026")

        self.assertEqual(self.client.get("/api/users").status_code, 403)
        self.assertEqual(self.client.get("/api/classes").status_code, 403)

    def test_admin_can_create_student_and_assign_a_class(self):
        self.login("admin@exemplo.com", "Admin@2026")
        response = self.client.post(
            "/api/users",
            json={
                "name": "Novo aluno",
                "email": "novo@exemplo.com",
                "password": "SenhaForte@2026",
                "role": "student",
                "class_ids": ["class-2b"],
                "birth_date": "2012-06-15",
                "proesp_sex": "female",
            },
        )

        self.assertEqual(response.status_code, 201)
        student_id = response.json["user"]["id"]
        self.assertEqual(response.json["user"]["birth_date"], "2012-06-15")
        self.assertEqual(response.json["user"]["proesp_sex"], "female")
        students = self.client.get("/api/classes/class-2b/students").json["students"]
        student = next(student for student in students if student["id"] == student_id)
        self.assertEqual(student["birth_date"], "2012-06-15")
        self.assertEqual(student["proesp_sex"], "female")

    def test_student_profile_requires_valid_birth_date_and_proesp_sex(self):
        self.login("admin@exemplo.com", "Admin@2026")
        invalid_sex = self.client.post(
            "/api/users",
            json={
                "name": "Novo aluno",
                "email": "novo@exemplo.com",
                "password": "SenhaForte@2026",
                "role": "student",
                "birth_date": "2012-01-01",
                "proesp_sex": "unknown",
            },
        )
        future_birth_date = self.client.post(
            "/api/users",
            json={
                "name": "Outro aluno",
                "email": "outro@exemplo.com",
                "password": "SenhaForte@2026",
                "role": "student",
                "birth_date": "2030-01-01",
                "proesp_sex": "female",
            },
        )

        self.assertEqual(invalid_sex.status_code, 400)
        self.assertEqual(future_birth_date.status_code, 400)

    def test_admin_can_update_existing_student_proesp_profile(self):
        self.login("admin@exemplo.com", "Admin@2026")
        response = self.client.put(
            "/api/users/student-demo/proesp-profile",
            json={"birth_date": "2013-04-20", "proesp_sex": "male"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["user"]["birth_date"], "2013-04-20")
        self.assertEqual(response.json["user"]["proesp_sex"], "male")

    def test_admin_can_update_student_details_and_class_assignments(self):
        self.login("admin@exemplo.com", "Admin@2026")
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            original_password_hash = connection.execute(
                "SELECT password_hash FROM users WHERE id = ?",
                ("student-lucas",),
            ).fetchone()["password_hash"]

        response = self.client.put(
            "/api/users/student-lucas",
            json={
                "name": "Lucas Santos Atualizado",
                "email": "lucas.atualizado@exemplo.com",
                "registration": "2026-099",
                "class_ids": ["class-2b"],
                "birth_date": "2013-09-10",
                "proesp_sex": "male",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["user"]["name"], "Lucas Santos Atualizado")
        self.assertEqual(response.json["user"]["class_ids"], ["class-2b"])
        listed_users = self.client.get("/api/users").json["users"]
        updated_user = next(
            user for user in listed_users if user["id"] == "student-lucas"
        )
        self.assertEqual(updated_user["email"], "lucas.atualizado@exemplo.com")
        self.assertEqual(updated_user["registration"], "2026-099")
        self.assertEqual(updated_user["birth_date"], "2013-09-10")
        self.assertEqual(updated_user["proesp_sex"], "male")
        self.assertEqual(updated_user["class_ids"], ["class-2b"])
        with database.connect() as connection:
            password_hash = connection.execute(
                "SELECT password_hash FROM users WHERE id = ?",
                ("student-lucas",),
            ).fetchone()["password_hash"]
        self.assertEqual(password_hash, original_password_hash)

    def test_admin_can_set_new_password_when_editing_student(self):
        self.login("admin@exemplo.com", "Admin@2026")
        payload = {
            "name": "Lucas Santos",
            "email": "lucas@exemplo.com",
            "registration": "2026-002",
            "class_ids": ["class-2a"],
            "birth_date": "2013-09-10",
            "proesp_sex": "male",
        }
        invalid_password = self.client.put(
            "/api/users/student-lucas",
            json={**payload, "password": "curta"},
        )
        response = self.client.put(
            "/api/users/student-lucas",
            json={**payload, "password": "NovaSenha@2026"},
        )

        self.assertEqual(invalid_password.status_code, 400)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("password_hash", response.json["user"])
        self.assertEqual(
            self.login("lucas@exemplo.com", "Aluno@2026").status_code,
            401,
        )
        self.assertEqual(
            self.login("lucas@exemplo.com", "NovaSenha@2026").status_code,
            200,
        )

    def test_student_update_rejects_duplicate_email_and_unknown_class(self):
        self.login("admin@exemplo.com", "Admin@2026")
        payload = {
            "name": "Lucas Santos",
            "email": "ana@exemplo.com",
            "registration": "2026-002",
            "class_ids": ["class-2a"],
            "birth_date": "2013-09-10",
            "proesp_sex": "male",
        }
        duplicate_email = self.client.put(
            "/api/users/student-lucas", json=payload
        )
        payload["email"] = "lucas@exemplo.com"
        payload["class_ids"] = ["missing-class"]
        unknown_class = self.client.put(
            "/api/users/student-lucas", json=payload
        )

        self.assertEqual(duplicate_email.status_code, 409)
        self.assertEqual(unknown_class.status_code, 400)

    def test_admin_cannot_delete_student_with_evaluations(self):
        self.login("admin@exemplo.com", "Admin@2026")

        response = self.client.delete("/api/users/student-demo")

        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.json["error"],
            "Este aluno possui avaliações vinculadas e não pode ser apagado.",
        )
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            user_exists = connection.execute(
                "SELECT 1 FROM users WHERE id = ?", ("student-demo",)
            ).fetchone()
            evaluation_count = connection.execute(
                "SELECT COUNT(*) FROM evaluations WHERE student_id = ?",
                ("student-demo",),
            ).fetchone()[0]
        self.assertIsNotNone(user_exists)
        self.assertGreater(evaluation_count, 0)

    def test_admin_can_delete_student_without_evaluations(self):
        self.login("admin@exemplo.com", "Admin@2026")
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            connection.execute(
                "DELETE FROM evaluations WHERE student_id = ?",
                ("student-lucas",),
            )

        response = self.client.delete("/api/users/student-lucas")

        self.assertEqual(response.status_code, 200)
        listed_users = self.client.get("/api/users").json["users"]
        self.assertNotIn("student-lucas", {user["id"] for user in listed_users})

    def test_teacher_cannot_edit_or_delete_student(self):
        self.login("professor@exemplo.com", "Professor@2026")

        update = self.client.put(
            "/api/users/student-lucas",
            json={
                "name": "Lucas",
                "email": "lucas@exemplo.com",
                "birth_date": "2013-09-10",
                "proesp_sex": "male",
            },
        )
        delete = self.client.delete("/api/users/student-lucas")

        self.assertEqual(update.status_code, 403)
        self.assertEqual(delete.status_code, 403)

    def test_evaluation_reports_include_student_proesp_profile(self):
        self.login("admin@exemplo.com", "Admin@2026")
        self.client.put(
            "/api/users/student-demo/proesp-profile",
            json={"birth_date": "2013-04-20", "proesp_sex": "female"},
        )

        self.login("professor@exemplo.com", "Professor@2026")
        created = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "measurements": [
                    {"evaluation_type": "Peso", "result": 48, "unit": "kg"},
                    {"evaluation_type": "Altura", "result": 150, "unit": "cm"},
                ],
            },
        )
        assessment_id = created.json["evaluation"]["assessment_id"]

        individual = self.client.get(f"/api/evaluations/{assessment_id}")
        report_records = self.client.get(
            "/api/reports?period=90&class_id=class-2a"
        ).json["evaluations"]
        report = next(
            item for item in report_records
            if item["assessment_id"] == assessment_id
        )

        self.assertEqual(individual.json["evaluation"]["student_birth_date"], "2013-04-20")
        self.assertEqual(individual.json["evaluation"]["student_proesp_sex"], "female")
        self.assertEqual(report["student_birth_date"], "2013-04-20")
        self.assertEqual(report["student_proesp_sex"], "female")

    def test_teacher_cannot_update_student_proesp_profile(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.put(
            "/api/users/student-demo/proesp-profile",
            json={"birth_date": "2013-04-20", "proesp_sex": "male"},
        )

        self.assertEqual(response.status_code, 403)

    def test_invalid_api_shapes_return_client_errors(self):
        self.login("admin@exemplo.com", "Admin@2026")
        response = self.client.post(
            "/api/users",
            json={
                "name": "Usuário inválido",
                "email": "invalido@exemplo.com",
                "password": "SenhaForte@2026",
                "role": [],
            },
        )

        self.assertEqual(response.status_code, 400)

    def test_admin_can_save_settings_and_teacher_can_filter_reports(self):
        self.login("admin@exemplo.com", "Admin@2026")
        response = self.client.put(
            "/api/settings",
            json={
                "institution_name": "Escola Exemplo",
                "school_year": "2027",
                "contact_name": "Coordenação",
                "protocol": "Outro protocolo",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["settings"]["school_year"], "2027")
        self.assertEqual(response.json["settings"]["protocol"], "Outro protocolo")

        self.login("professor@exemplo.com", "Professor@2026")
        report = self.client.get("/api/reports?period=90&class_id=class-2a")
        self.assertEqual(report.status_code, 200)
        self.assertTrue(all(
            item["class_id"] == "class-2a"
            for item in report.json["evaluations"]
        ))
        self.assertEqual(self.client.get("/api/reports?period=unknown").status_code, 400)

    def test_teacher_creates_evaluation_and_student_can_read_it(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_type": "Flexibilidade",
                "evaluation_date": "2026-12-01",
                "result": "25.5",
                "unit": "cm",
                "observations": "Medição de teste",
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["evaluation"]["result"], 25.5)
        assessment_id = response.json["evaluation"]["assessment_id"]
        self.assertEqual(response.json["evaluation"]["status"], "pending")
        publish = self.client.post(
            f"/api/evaluations/{assessment_id}/publish"
        )
        self.assertEqual(publish.status_code, 200)
        self.assertEqual(publish.json["evaluation"]["status"], "completed")

        self.login("aluno@exemplo.com", "Aluno@2026")
        records = self.client.get("/api/evaluations").json["evaluations"]
        self.assertTrue(any(record["observations"] == "Medição de teste" for record in records))
        report = self.client.get(f"/api/evaluations/{assessment_id}")
        self.assertEqual(report.status_code, 200)
        self.assertEqual(len(report.json["evaluation"]["measurements"]), 1)

        self.login("lucas@exemplo.com", "Aluno@2026")
        self.assertEqual(
            self.client.get(f"/api/evaluations/{assessment_id}").status_code,
            404,
        )

    def test_teacher_can_create_single_evaluation_without_type(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "result": "65.4",
                "unit": "kg",
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.json["evaluation"]["evaluation_type"],
            "Avaliação física",
        )

    def test_teacher_can_create_one_batch_measurement_without_type(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "measurements": [{"result": "65.4", "unit": "kg"}],
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.json["evaluation"]["measurements"][0]["evaluation_type"],
            "Avaliação física",
        )

    def test_batch_measurements_without_type_use_general_type(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "measurements": [
                    {"result": "65.4", "unit": "kg"},
                    {"result": "170", "unit": "cm"},
                ],
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            [item["evaluation_type"] for item in response.json["evaluation"]["measurements"]],
            ["Avaliação física", "Avaliação física"],
        )

    def test_teacher_creates_multiple_measurements_in_one_evaluation(self):
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            before_count = connection.execute(
                "SELECT COUNT(DISTINCT assessment_id) FROM evaluations"
            ).fetchone()[0]

        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "observations": "Avaliação física completa",
                "measurements": [
                    {"evaluation_type": "Peso", "result": "65.4", "unit": "kg"},
                    {
                        "evaluation_type": "Flexibilidade — Sentar e Alcançar",
                        "result": "28",
                        "unit": "cm",
                    },
                ],
            },
        )

        self.assertEqual(response.status_code, 201)
        evaluation = response.json["evaluation"]
        self.assertEqual(len(response.json["evaluations"]), 1)
        self.assertEqual(evaluation["measurement_count"], 2)
        self.assertEqual(
            [item["evaluation_type"] for item in evaluation["measurements"]],
            ["Peso", "Flexibilidade — Sentar e Alcançar"],
        )
        self.assertEqual(evaluation["observations"], "Avaliação física completa")
        self.assertEqual(
            [item["result"] for item in evaluation["measurements"]],
            [65.4, 28.0],
        )
        with database.connect() as connection:
            after_count = connection.execute(
                "SELECT COUNT(DISTINCT assessment_id) FROM evaluations"
            ).fetchone()[0]
        self.assertEqual(after_count, before_count + 1)
        publish = self.client.post(
            f"/api/evaluations/{evaluation['assessment_id']}/publish"
        )
        self.assertEqual(publish.status_code, 200)

        self.login("aluno@exemplo.com", "Aluno@2026")
        report = self.client.get(
            f"/api/evaluations/{evaluation['assessment_id']}"
        )
        self.assertEqual(report.status_code, 200)
        self.assertEqual(
            report.json["evaluation"]["student_birth_date"],
            "2018-04-15",
        )
        self.assertIsNone(report.json["evaluation"]["student_proesp_sex"])
        self.assertEqual(
            [item["evaluation_type"] for item in report.json["evaluation"]["measurements"]],
            ["Peso", "Flexibilidade — Sentar e Alcançar"],
        )

        self.login("professor@exemplo.com", "Professor@2026")
        report_list = self.client.get(
            "/api/reports?period=90&class_id=class-2a"
        ).json["evaluations"]
        report_record = next(
            item for item in report_list
            if item["assessment_id"] == evaluation["assessment_id"]
        )
        self.assertEqual(len(report_record["measurements"]), 2)
        monthly_report = self.client.get(
            "/api/reports?period=90&class_id=class-2a"
        ).json["by_month"]
        self.assertTrue(all(
            "assessment_count" in month
            and "measurement_types" in month
            and "evaluations" in month
            for month in monthly_report
        ))
        self.assertTrue(any(
            month["count"] >= 2
            for month in monthly_report
        ))
        csv_report = self.client.get(
            "/api/reports/export.csv?period=90&class_id=class-2a"
        ).get_data(as_text=True)
        self.assertIn("Peso: 65.4 kg", csv_report)
        self.assertIn("Flexibilidade — Sentar e Alcançar: 28.0 cm", csv_report)

    def test_teacher_can_edit_draft_and_publish_it_to_student(self):
        self.login("professor@exemplo.com", "Professor@2026")
        created = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "observations": "Versão inicial",
                "measurements": [
                    {"evaluation_type": "Peso", "result": 65.0, "unit": "kg"},
                ],
            },
        )
        assessment_id = created.json["evaluation"]["assessment_id"]
        edited = self.client.put(
            f"/api/evaluations/{assessment_id}",
            json={
                "evaluation_date": "2026-12-02",
                "observations": "Versão revisada",
                "measurements": [
                    {"evaluation_type": "Peso", "result": 66.2, "unit": "kg"},
                    {
                        "evaluation_type": "Altura",
                        "result": 170,
                        "unit": "cm",
                    },
                ],
            },
        )
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(edited.json["evaluation"]["status"], "pending")
        self.assertEqual(edited.json["evaluation"]["measurement_count"], 2)

        self.login("aluno@exemplo.com", "Aluno@2026")
        draft_report = self.client.get(f"/api/evaluations/{assessment_id}")
        self.assertEqual(draft_report.status_code, 404)

        self.login("professor@exemplo.com", "Professor@2026")
        published = self.client.post(
            f"/api/evaluations/{assessment_id}/publish"
        )
        self.assertEqual(published.status_code, 200)

        self.login("aluno@exemplo.com", "Aluno@2026")
        report = self.client.get(f"/api/evaluations/{assessment_id}")
        self.assertEqual(report.status_code, 200)
        self.assertEqual(report.json["evaluation"]["status"], "completed")
        self.assertEqual(
            [item["evaluation_type"] for item in report.json["evaluation"]["measurements"]],
            ["Peso", "Altura"],
        )

    def test_teacher_can_delete_evaluation(self):
        self.login("professor@exemplo.com", "Professor@2026")
        created = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-03",
                "measurements": [
                    {"evaluation_type": "Peso", "result": 70.0, "unit": "kg"},
                ],
            },
        )
        assessment_id = created.json["evaluation"]["assessment_id"]
        deleted = self.client.delete(f"/api/evaluations/{assessment_id}")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(
            self.client.get(f"/api/evaluations/{assessment_id}").status_code,
            404,
        )

    def test_invalid_batch_measurement_does_not_save_partial_results(self):
        database = self.app.extensions["adapte_database"]
        with database.connect() as connection:
            before_count = connection.execute(
                "SELECT COUNT(*) FROM evaluations"
            ).fetchone()[0]

        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-demo",
                "evaluation_date": "2026-12-01",
                "measurements": [
                    {"evaluation_type": "Peso", "result": 65.4, "unit": "kg"},
                    {
                        "evaluation_type": "Flexibilidade",
                        "result": -1,
                        "unit": "cm",
                    },
                ],
            },
        )

        with database.connect() as connection:
            after_count = connection.execute(
                "SELECT COUNT(*) FROM evaluations"
            ).fetchone()[0]
        self.assertEqual(response.status_code, 400)
        self.assertEqual(after_count, before_count)

    def test_evaluation_rejects_student_outside_selected_class(self):
        self.login("professor@exemplo.com", "Professor@2026")
        response = self.client.post(
            "/api/evaluations",
            json={
                "class_id": "class-2a",
                "student_id": "student-ana",
                "evaluation_type": "Flexibilidade",
                "evaluation_date": "2026-12-01",
                "result": 25,
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("não pertence", response.json["error"])

    def test_static_frontend_does_not_expose_backend_sources(self):
        with self.client.get("/login.html") as response:
            self.assertEqual(response.status_code, 200)
        with self.client.get("/app.js") as response:
            self.assertEqual(response.status_code, 200)
        with self.client.get("/aluno-relatorio.html") as response:
            self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/backend/app.py").status_code, 404)


if __name__ == "__main__":
    unittest.main()
