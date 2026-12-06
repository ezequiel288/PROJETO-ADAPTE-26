import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from werkzeug.security import generate_password_hash


class Database:
    def __init__(self, path):
        self.path = str(path)

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def initialize(self, seed_demo_data=True):
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)

        with self.connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
                    status TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'inactive')),
                    registration TEXT,
                    birth_date TEXT,
                    proesp_sex TEXT CHECK (proesp_sex IN ('male', 'female')),
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS school_classes (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    school_year INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS class_students (
                    class_id TEXT NOT NULL REFERENCES school_classes(id) ON DELETE CASCADE,
                    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    PRIMARY KEY (class_id, student_id)
                );
                CREATE TABLE IF NOT EXISTS class_teachers (
                    class_id TEXT NOT NULL REFERENCES school_classes(id) ON DELETE CASCADE,
                    teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    PRIMARY KEY (class_id, teacher_id)
                );
                CREATE TABLE IF NOT EXISTS evaluations (
                    id TEXT PRIMARY KEY,
                    student_id TEXT NOT NULL REFERENCES users(id),
                    teacher_id TEXT NOT NULL REFERENCES users(id),
                    class_id TEXT NOT NULL REFERENCES school_classes(id),
                    assessment_id TEXT,
                    measurement_order INTEGER,
                    evaluation_type TEXT NOT NULL,
                    evaluation_date TEXT NOT NULL,
                    result REAL NOT NULL CHECK (result >= 0),
                    unit TEXT NOT NULL DEFAULT '',
                    observations TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'completed'
                        CHECK (status IN ('completed', 'pending')),
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_evaluations_student_date
                    ON evaluations(student_id, evaluation_date DESC);
                CREATE INDEX IF NOT EXISTS idx_evaluations_class_date
                    ON evaluations(class_id, evaluation_date DESC);
                """
            )
            user_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(users)")
            }
            if "birth_date" not in user_columns:
                connection.execute("ALTER TABLE users ADD COLUMN birth_date TEXT")
            if "proesp_sex" not in user_columns:
                connection.execute("ALTER TABLE users ADD COLUMN proesp_sex TEXT")
            evaluation_columns = {
                row["name"]
                for row in connection.execute("PRAGMA table_info(evaluations)")
            }
            if "assessment_id" not in evaluation_columns:
                connection.execute(
                    "ALTER TABLE evaluations ADD COLUMN assessment_id TEXT"
                )
            if "measurement_order" not in evaluation_columns:
                connection.execute(
                    "ALTER TABLE evaluations ADD COLUMN measurement_order INTEGER"
                )
            connection.execute(
                """CREATE INDEX IF NOT EXISTS idx_evaluations_assessment
                   ON evaluations(assessment_id)"""
            )
            has_users = connection.execute(
                "SELECT 1 FROM users LIMIT 1"
            ).fetchone()
            if seed_demo_data and not has_users:
                self._seed(connection)
            if seed_demo_data:
                self._ensure_demo_student(connection)
                self._ensure_demo_student_birth_dates(connection)
            self._migrate_assessment_ids(connection)

    @staticmethod
    def _migrate_assessment_ids(connection):
        rows = connection.execute(
            """SELECT id, student_id, teacher_id, class_id, evaluation_date,
                      observations, status, created_at, assessment_id
               FROM evaluations
               WHERE assessment_id IS NULL OR assessment_id = ''"""
               " ORDER BY created_at, id"
        ).fetchall()
        groups = {}
        for row in rows:
            key = (
                row["student_id"],
                row["teacher_id"],
                row["class_id"],
                row["evaluation_date"],
                row["observations"],
                row["status"],
                row["created_at"],
            )
            groups.setdefault(key, []).append(row["id"])

        for evaluation_ids in groups.values():
            assessment_id = (
                evaluation_ids[0]
                if len(evaluation_ids) == 1
                else str(uuid.uuid4())
            )
            connection.executemany(
                "UPDATE evaluations SET assessment_id = ? WHERE id = ?",
                [(assessment_id, evaluation_id) for evaluation_id in evaluation_ids],
            )

        unordered = connection.execute(
            """SELECT id, assessment_id FROM evaluations
               WHERE measurement_order IS NULL
               ORDER BY assessment_id, created_at, id"""
        ).fetchall()
        positions = {}
        for row in unordered:
            assessment_id = row["assessment_id"] or row["id"]
            position = positions.get(assessment_id, 0)
            connection.execute(
                "UPDATE evaluations SET measurement_order = ? WHERE id = ?",
                (position, row["id"]),
            )
            positions[assessment_id] = position + 1

    @staticmethod
    def _ensure_demo_student(connection):
        exists = connection.execute(
            "SELECT 1 FROM users WHERE email = ? COLLATE NOCASE",
            ("aluno@exemplo.com",),
        ).fetchone()
        if exists:
            return

        student_id = str(uuid.uuid4())
        connection.execute(
            """INSERT INTO users
               (id, name, email, password_hash, role, registration, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                student_id,
                "Alex Silva",
                "aluno@exemplo.com",
                generate_password_hash("Aluno@2026"),
                "student",
                "2026-001",
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        class_row = connection.execute(
            """SELECT id FROM school_classes WHERE name = ?
               ORDER BY school_year DESC LIMIT 1""",
            ("2º ano A",),
        ).fetchone()
        if class_row:
            connection.execute(
                """INSERT OR IGNORE INTO class_students (class_id, student_id)
                   VALUES (?, ?)""",
                (class_row["id"], student_id),
            )

    @staticmethod
    def _ensure_demo_student_birth_dates(connection):
        # Fictitious dates approximate the demo students' 2026 school years.
        birth_dates = {
            "aluno@exemplo.com": "2018-04-15",
            "lucas@exemplo.com": "2018-09-10",
            "ana@exemplo.com": "2018-02-20",
            "pedro@exemplo.com": "2019-07-12",
        }
        connection.executemany(
            """UPDATE users SET birth_date = ?
               WHERE email = ? COLLATE NOCASE
               AND role = 'student' AND birth_date IS NULL""",
            [(birth_date, email) for email, birth_date in birth_dates.items()],
        )

    @staticmethod
    def _seed(connection):
        created_at = datetime.now(timezone.utc).isoformat()
        accounts = [
            ("student-demo", "Alex Silva", "aluno@exemplo.com", "Aluno@2026", "student", "2026-001"),
            ("teacher-demo", "Mariana Lima", "professor@exemplo.com", "Professor@2026", "teacher", None),
            ("admin-demo", "Administrador", "admin@exemplo.com", "Admin@2026", "admin", None),
            ("student-lucas", "Lucas Santos", "lucas@exemplo.com", "Aluno@2026", "student", "2026-002"),
            ("student-ana", "Ana Oliveira", "ana@exemplo.com", "Aluno@2026", "student", "2026-003"),
            ("student-pedro", "Pedro Costa", "pedro@exemplo.com", "Aluno@2026", "student", "2026-004"),
        ]
        connection.executemany(
            """INSERT INTO users
               (id, name, email, password_hash, role, registration, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            [
                (uid, name, email, generate_password_hash(password), role, registration, created_at)
                for uid, name, email, password, role, registration in accounts
            ],
        )
        classes = [
            ("class-2a", "2º ano A", 2026),
            ("class-2b", "2º ano B", 2026),
            ("class-1a", "1º ano A", 2026),
            ("class-3a", "3º ano A", 2026),
        ]
        connection.executemany(
            "INSERT INTO school_classes (id, name, school_year) VALUES (?, ?, ?)",
            classes,
        )
        connection.executemany(
            "INSERT INTO class_teachers (class_id, teacher_id) VALUES (?, ?)",
            [(class_id, "teacher-demo") for class_id, _, _ in classes],
        )
        connection.executemany(
            "INSERT INTO class_students (class_id, student_id) VALUES (?, ?)",
            [
                ("class-2a", "student-demo"),
                ("class-2a", "student-lucas"),
                ("class-2b", "student-ana"),
                ("class-1a", "student-pedro"),
            ],
        )
        records = [
            ("student-demo", "Flexibilidade", "2026-11-05", 24.0, "cm", "completed"),
            ("student-demo", "Resistência", "2026-10-28", 8.0, "min", "pending"),
            ("student-demo", "Agilidade", "2026-10-14", 12.5, "segundos", "completed"),
            ("student-lucas", "Flexibilidade", "2026-11-12", 27.0, "cm", "completed"),
            ("student-ana", "Resistência", "2026-11-11", 7.5, "min", "pending"),
            ("student-pedro", "Agilidade", "2026-11-10", 11.8, "segundos", "completed"),
        ]
        connection.executemany(
            """INSERT INTO evaluations
               (id, student_id, teacher_id, class_id, evaluation_type,
                evaluation_date, result, unit, status, created_at)
               VALUES (?, ?, 'teacher-demo', ?, ?, ?, ?, ?, ?, ?)""",
            [
                (
                    str(uuid.uuid4()),
                    student_id,
                    connection.execute(
                        "SELECT class_id FROM class_students WHERE student_id = ?",
                        (student_id,),
                    ).fetchone()["class_id"],
                    evaluation_type,
                    evaluation_date,
                    result,
                    unit,
                    status,
                    created_at,
                )
                for student_id, evaluation_type, evaluation_date, result, unit, status in records
            ],
        )
        connection.executemany(
            "INSERT INTO settings (key, value) VALUES (?, ?)",
            [
                ("institution_name", "Instituição de Ensino"),
                ("school_year", "2026"),
                ("contact_name", ""),
                ("protocol", "PROESP"),
            ],
        )
