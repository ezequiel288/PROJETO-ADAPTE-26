import uuid
from datetime import datetime, timezone

from werkzeug.security import generate_password_hash


class UserRepository:
    def __init__(self, database):
        self.database = database

    def find_by_email(self, email):
        with self.database.connect() as connection:
            row = connection.execute(
                "SELECT * FROM users WHERE email = ? COLLATE NOCASE", (email,)
            ).fetchone()
            return dict(row) if row else None

    def find_by_id(self, user_id):
        with self.database.connect() as connection:
            row = connection.execute(
                "SELECT * FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            return dict(row) if row else None

    def list_users(self):
        with self.database.connect() as connection:
            rows = connection.execute(
                """SELECT id, name, email, role, status, registration, created_at
                   FROM users ORDER BY created_at DESC, name"""
            ).fetchall()
            return [dict(row) for row in rows]

    def create(self, name, email, password, role, registration=None, class_ids=()):
        user = {
            "id": str(uuid.uuid4()),
            "name": name,
            "email": email,
            "role": role,
            "status": "active",
            "registration": registration,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        with self.database.connect() as connection:
            connection.execute(
                """INSERT INTO users
                   (id, name, email, password_hash, role, status, registration, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    user["id"], name, email, generate_password_hash(password), role,
                    user["status"], registration, user["created_at"],
                ),
            )
            if role in {"student", "teacher"}:
                table = "class_students" if role == "student" else "class_teachers"
                user_column = "student_id" if role == "student" else "teacher_id"
                connection.executemany(
                    f"INSERT INTO {table} (class_id, {user_column}) VALUES (?, ?)",
                    [(class_id, user["id"]) for class_id in class_ids],
                )
        return user

    def counts(self):
        with self.database.connect() as connection:
            rows = connection.execute(
                "SELECT role, COUNT(*) AS count FROM users GROUP BY role"
            ).fetchall()
            return {row["role"]: row["count"] for row in rows}


class ClassRepository:
    def __init__(self, database):
        self.database = database

    def list_for(self, user):
        with self.database.connect() as connection:
            sql = """
                SELECT c.id, c.name, c.school_year,
                       COUNT(DISTINCT cs.student_id) AS student_count,
                       COUNT(DISTINCT e.id) AS evaluation_count
                FROM school_classes c
                LEFT JOIN class_students cs ON cs.class_id = c.id
                LEFT JOIN evaluations e ON e.class_id = c.id
            """
            params = []
            if user["role"] == "teacher":
                sql += """ JOIN class_teachers ct ON ct.class_id = c.id
                           AND ct.teacher_id = ?"""
                params.append(user["id"])
            sql += " GROUP BY c.id ORDER BY c.school_year DESC, c.name"
            return [
                dict(row)
                for row in connection.execute(sql, params).fetchall()
            ]

    def students(self, class_id):
        with self.database.connect() as connection:
            rows = connection.execute(
                """SELECT u.id, u.name, u.email
                   FROM class_students cs JOIN users u ON u.id = cs.student_id
                   WHERE cs.class_id = ? AND u.status = 'active'
                   ORDER BY u.name""",
                (class_id,),
            ).fetchall()
            return [dict(row) for row in rows]

    def student_classes(self, student_id):
        with self.database.connect() as connection:
            rows = connection.execute(
                """SELECT c.id, c.name, c.school_year
                   FROM class_students cs
                   JOIN school_classes c ON c.id = cs.class_id
                   WHERE cs.student_id = ?
                   ORDER BY c.school_year DESC, c.name""",
                (student_id,),
            ).fetchall()
            return [dict(row) for row in rows]

    def has_student(self, class_id, student_id):
        with self.database.connect() as connection:
            return connection.execute(
                "SELECT 1 FROM class_students WHERE class_id = ? AND student_id = ?",
                (class_id, student_id),
            ).fetchone() is not None

    def teacher_assigned(self, class_id, teacher_id):
        with self.database.connect() as connection:
            return connection.execute(
                "SELECT 1 FROM class_teachers WHERE class_id = ? AND teacher_id = ?",
                (class_id, teacher_id),
            ).fetchone() is not None

    def all_exist(self, class_ids):
        if not class_ids:
            return True
        placeholders = ",".join("?" for _ in class_ids)
        with self.database.connect() as connection:
            count = connection.execute(
                f"SELECT COUNT(*) FROM school_classes WHERE id IN ({placeholders})",
                class_ids,
            ).fetchone()[0]
            return count == len(set(class_ids))


class EvaluationRepository:
    def __init__(self, database):
        self.database = database

    def list_for(self, user, student_id=None):
        with self.database.connect() as connection:
            sql = """
                SELECT e.*, s.name AS student_name, t.name AS teacher_name,
                       c.name AS class_name
                FROM evaluations e
                JOIN users s ON s.id = e.student_id
                JOIN users t ON t.id = e.teacher_id
                JOIN school_classes c ON c.id = e.class_id
            """
            clauses, params = [], []
            if user["role"] == "student":
                clauses.append("e.student_id = ?")
                params.append(user["id"])
            elif user["role"] == "teacher":
                clauses.append(
                    """EXISTS (SELECT 1 FROM class_teachers ct
                       WHERE ct.class_id = e.class_id AND ct.teacher_id = ?)"""
                )
                params.append(user["id"])
                if student_id:
                    clauses.append("e.student_id = ?")
                    params.append(student_id)
            elif student_id:
                clauses.append("e.student_id = ?")
                params.append(student_id)
            if clauses:
                sql += " WHERE " + " AND ".join(clauses)
            sql += " ORDER BY e.evaluation_date DESC, e.created_at DESC"
            return [
                dict(row)
                for row in connection.execute(sql, params).fetchall()
            ]

    def create(self, values):
        evaluation = {
            "id": str(uuid.uuid4()),
            **values,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        with self.database.connect() as connection:
            connection.execute(
                """INSERT INTO evaluations
                   (id, student_id, teacher_id, class_id, evaluation_type,
                    evaluation_date, result, unit, observations, status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)""",
                (
                    evaluation["id"], values["student_id"], values["teacher_id"],
                    values["class_id"], values["evaluation_type"],
                    values["evaluation_date"], values["result"], values["unit"],
                    values["observations"], evaluation["created_at"],
                ),
            )
        return evaluation

    def summary(self, student_id=None, class_id=None):
        clauses, params = [], []
        if student_id:
            clauses.append("student_id = ?")
            params.append(student_id)
        if class_id:
            clauses.append("class_id = ?")
            params.append(class_id)
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        with self.database.connect() as connection:
            row = connection.execute(
                f"""SELECT COUNT(*) AS total,
                           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
                           MAX(evaluation_date) AS latest
                    FROM evaluations{where}""",
                params,
            ).fetchone()
            return {
                "total": row["total"] or 0,
                "pending": row["pending"] or 0,
                "latest_date": row["latest"],
            }


class SettingsRepository:
    def __init__(self, database):
        self.database = database

    def get_all(self):
        with self.database.connect() as connection:
            return {
                row["key"]: row["value"]
                for row in connection.execute("SELECT key, value FROM settings")
            }

    def update(self, values):
        with self.database.connect() as connection:
            connection.executemany(
                """INSERT INTO settings (key, value) VALUES (?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value""",
                values.items(),
            )
        return self.get_all()
