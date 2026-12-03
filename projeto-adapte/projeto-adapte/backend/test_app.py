import tempfile
import unittest
from pathlib import Path

from backend.app import create_app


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
            },
        )

        self.assertEqual(response.status_code, 201)
        student_id = response.json["user"]["id"]
        students = self.client.get("/api/classes/class-2b/students").json["students"]
        self.assertIn(student_id, [student["id"] for student in students])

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

        self.login("aluno@exemplo.com", "Aluno@2026")
        records = self.client.get("/api/evaluations").json["evaluations"]
        self.assertTrue(any(record["observations"] == "Medição de teste" for record in records))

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
        self.assertEqual(self.client.get("/backend/app.py").status_code, 404)


if __name__ == "__main__":
    unittest.main()
