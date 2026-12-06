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
                """SELECT id, name, email, role, status, registration,
                          birth_date, proesp_sex, created_at
                   FROM users ORDER BY created_at DESC, name"""
            ).fetchall()
            class_rows = connection.execute(
                """SELECT student_id AS user_id, class_id FROM class_students
                   UNION ALL
                   SELECT teacher_id AS user_id, class_id FROM class_teachers"""
            ).fetchall()
            class_ids = {}
            for row in class_rows:
                class_ids.setdefault(row["user_id"], []).append(row["class_id"])
            users = [dict(row) for row in rows]
            for user in users:
                user["class_ids"] = class_ids.get(user["id"], [])
            return users

    def create(
        self, name, email, password, role, registration=None, class_ids=(),
        birth_date=None, proesp_sex=None,
    ):
        user = {
            "id": str(uuid.uuid4()),
            "name": name,
            "email": email,
            "role": role,
            "status": "active",
            "registration": registration,
            "birth_date": birth_date,
            "proesp_sex": proesp_sex,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        with self.database.connect() as connection:
            connection.execute(
                """INSERT INTO users
                   (id, name, email, password_hash, role, status, registration,
                    birth_date, proesp_sex, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    user["id"], name, email, generate_password_hash(password), role,
                    user["status"], registration, birth_date, proesp_sex,
                    user["created_at"],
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

    def update_student_profile(self, user_id, birth_date, proesp_sex):
        with self.database.connect() as connection:
            cursor = connection.execute(
                """UPDATE users SET birth_date = ?, proesp_sex = ?
                   WHERE id = ? AND role = 'student'""",
                (birth_date, proesp_sex, user_id),
            )
            if cursor.rowcount == 0:
                return None
            row = connection.execute(
                "SELECT * FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            return dict(row) if row else None

    def update_student(
        self, user_id, name, email, registration, birth_date, proesp_sex, class_ids,
        new_password=None,
    ):
        with self.database.connect() as connection:
            password_hash = (
                generate_password_hash(new_password)
                if new_password is not None
                else None
            )
            cursor = connection.execute(
                """UPDATE users
                   SET name = ?, email = ?, registration = ?,
                       birth_date = ?, proesp_sex = ?,
                       password_hash = COALESCE(?, password_hash)
                   WHERE id = ? AND role = 'student'""",
                (
                    name, email, registration, birth_date, proesp_sex,
                    password_hash, user_id,
                ),
            )
            if cursor.rowcount == 0:
                return None
            connection.execute(
                "DELETE FROM class_students WHERE student_id = ?", (user_id,)
            )
            connection.executemany(
                """INSERT INTO class_students (class_id, student_id)
                   VALUES (?, ?)""",
                [(class_id, user_id) for class_id in class_ids],
            )
            row = connection.execute(
                "SELECT * FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            student = dict(row) if row else None
            if student:
                student["class_ids"] = list(class_ids)
            return student

    def delete_student(self, user_id):
        with self.database.connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            student = connection.execute(
                "SELECT role FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            if not student or student["role"] != "student":
                return "not_found"
            evaluation = connection.execute(
                "SELECT 1 FROM evaluations WHERE student_id = ? LIMIT 1",
                (user_id,),
            ).fetchone()
            if evaluation:
                return "has_evaluations"
            connection.execute(
                "DELETE FROM users WHERE id = ? AND role = 'student'", (user_id,)
            )
            return "deleted"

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
                       COUNT(DISTINCT COALESCE(e.assessment_id, e.id)) AS evaluation_count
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
                """SELECT u.id, u.name, u.email, u.birth_date, u.proesp_sex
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
                SELECT e.*, s.name AS student_name,
                       s.birth_date AS student_birth_date,
                       s.proesp_sex AS student_proesp_sex,
                       t.name AS teacher_name,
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
                clauses.append("e.status = 'completed'")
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
            sql += (
                " ORDER BY e.evaluation_date DESC, e.created_at DESC, "
                "e.assessment_id DESC, e.measurement_order, e.id"
            )
            return self._group_rows(connection.execute(sql, params).fetchall())

    @staticmethod
    def _group_rows(rows):
        assessments = {}
        for row in rows:
            item = dict(row)
            assessment_id = item.get("assessment_id") or item["id"]
            assessment = assessments.get(assessment_id)
            if assessment is None:
                assessment = {
                    key: item[key]
                    for key in (
                        "student_id",
                        "teacher_id",
                        "class_id",
                        "evaluation_date",
                        "observations",
                        "status",
                        "created_at",
                        "student_name",
                        "student_birth_date",
                        "student_proesp_sex",
                        "teacher_name",
                        "class_name",
                    )
                    if key in item
                }
                assessment.update(
                    id=assessment_id,
                    assessment_id=assessment_id,
                    measurements=[],
                )
                assessments[assessment_id] = assessment
            assessment["measurements"].append(
                {
                    "evaluation_type": item["evaluation_type"],
                    "result": item["result"],
                    "unit": item["unit"],
                }
            )

        grouped = list(assessments.values())
        for assessment in grouped:
            first_measurement = assessment["measurements"][0]
            assessment["evaluation_type"] = (
                first_measurement["evaluation_type"]
                if len(assessment["measurements"]) == 1
                else "Avaliação física"
            )
            assessment["result"] = first_measurement["result"]
            assessment["unit"] = first_measurement["unit"]
            assessment["measurement_count"] = len(assessment["measurements"])
        return grouped

    def find_for(self, user, assessment_id):
        return next(
            (
                evaluation
                for evaluation in self.list_for(user)
                if evaluation["assessment_id"] == assessment_id
            ),
            None,
        )

    def create(self, values):
        return self.create_many([values])

    def create_many(self, values_list):
        assessment_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        evaluations = [
            {
                "id": str(uuid.uuid4()),
                "assessment_id": assessment_id,
                "measurement_order": position,
                **values,
                "created_at": created_at,
            }
            for position, values in enumerate(values_list)
        ]
        with self.database.connect() as connection:
            connection.executemany(
                """INSERT INTO evaluations
                   (id, assessment_id, measurement_order, student_id, teacher_id,
                    class_id, evaluation_type, evaluation_date, result, unit,
                       observations, status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                [
                    (
                        item["id"],
                        item["assessment_id"],
                        item["measurement_order"],
                        item["student_id"],
                        item["teacher_id"],
                        item["class_id"],
                        item["evaluation_type"],
                        item["evaluation_date"],
                        item["result"],
                        item["unit"],
                        item["observations"],
                        item.get("status", "pending"),
                        item["created_at"],
                    )
                    for item in evaluations
                ],
            )
        first_measurement = evaluations[0]
        assessment = {
            "id": assessment_id,
            "assessment_id": assessment_id,
            "student_id": first_measurement["student_id"],
            "teacher_id": first_measurement["teacher_id"],
            "class_id": first_measurement["class_id"],
            "evaluation_date": first_measurement["evaluation_date"],
            "observations": first_measurement["observations"],
            "status": first_measurement.get("status", "pending"),
            "created_at": created_at,
            "evaluation_type": (
                first_measurement["evaluation_type"]
                if len(evaluations) == 1
                else "Avaliação física"
            ),
            "result": first_measurement["result"],
            "unit": first_measurement["unit"],
            "measurements": [
                {
                    "evaluation_type": item["evaluation_type"],
                    "result": item["result"],
                    "unit": item["unit"],
                }
                for item in evaluations
            ],
            "measurement_count": len(evaluations),
        }
        return assessment

    def update_many(self, assessment_id, values_list, teacher):
        with self.database.connect() as connection:
            row = connection.execute(
                """SELECT status, created_at FROM evaluations
                   WHERE assessment_id = ? AND teacher_id = ? LIMIT 1""",
                (assessment_id, teacher["id"]),
            ).fetchone()
            if not row:
                return None
            connection.execute(
                "DELETE FROM evaluations WHERE assessment_id = ?",
                (assessment_id,),
            )
            created_at = row["created_at"]
            status = row["status"]
            new_id = str(uuid.uuid4())
            connection.executemany(
                """INSERT INTO evaluations
                   (id, assessment_id, measurement_order, student_id, teacher_id,
                    class_id, evaluation_type, evaluation_date, result, unit,
                    observations, status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                [
                    (
                        str(uuid.uuid4()),
                        assessment_id,
                        position,
                        values["student_id"],
                        values["teacher_id"],
                        values["class_id"],
                        values["evaluation_type"],
                        values["evaluation_date"],
                        values["result"],
                        values["unit"],
                        values["observations"],
                        status,
                        created_at,
                    )
                    for position, values in enumerate(values_list)
                ],
            )
        return self.find_for(teacher, assessment_id)

    def publish(self, assessment_id, teacher):
        with self.database.connect() as connection:
            row = connection.execute(
                """SELECT 1 FROM evaluations
                   WHERE assessment_id = ? AND teacher_id = ? LIMIT 1""",
                (assessment_id, teacher["id"]),
            ).fetchone()
            if not row:
                return None
            connection.execute(
                "UPDATE evaluations SET status = 'completed' WHERE assessment_id = ?",
                (assessment_id,),
            )
        return self.find_for(teacher, assessment_id)

    def delete(self, assessment_id, teacher):
        with self.database.connect() as connection:
            row = connection.execute(
                """SELECT 1 FROM evaluations
                   WHERE assessment_id = ? AND teacher_id = ? LIMIT 1""",
                (assessment_id, teacher["id"]),
            ).fetchone()
            if not row:
                return False
            connection.execute(
                "DELETE FROM evaluations WHERE assessment_id = ?",
                (assessment_id,),
            )
        return True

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
                f"""SELECT COUNT(DISTINCT COALESCE(assessment_id, id)) AS total,
                           COUNT(DISTINCT CASE WHEN status = 'pending'
                               THEN COALESCE(assessment_id, id) END) AS pending,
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
