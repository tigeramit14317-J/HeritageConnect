
from flask import Flask, jsonify, request, send_from_directory, g
from flask_cors import CORS
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from functools import wraps
import mysql.connector
import os
import secrets
import re
import os
from dotenv import load_dotenv

# --------------------------------------------------
# CREATE FLASK APPLICATION
# --------------------------------------------------

app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY")

app.config["SECRET_KEY"] = os.environ.get(
    "HERITAGECONNECT_SECRET_KEY"
) or secrets.token_hex(32)

token_serializer = URLSafeTimedSerializer(app.config["SECRET_KEY"])
TOKEN_EXPIRY = 12 * 60 * 60  # 12 hours

# --------------------------------------------------
# IMAGE UPLOAD FOLDER
# --------------------------------------------------

UPLOAD_FOLDER = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "public",
    "uploads"
)

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

# --------------------------------------------------
# CORS
# --------------------------------------------------

CORS(
    app,
    resources={
        r"/api/*": {
            "origins": [
                "http://localhost:5173",
                "http://127.0.0.1:5173"
            ]
        }
    }
)

# --------------------------------------------------
# MYSQL CONNECTION
# --------------------------------------------------


def get_db_connection():
    return mysql.connector.connect(
        host=os.getenv("DB_HOST", "localhost"),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=os.getenv("DB_NAME", "heritageconnect")
    )



# IMPORTANT:
# Replace YOUR_MYSQL_PASSWORD with the password
# already used in your previous app.py file.


# --------------------------------------------------
# CREATE USERS TABLE AUTOMATICALLY
# --------------------------------------------------

def create_users_table(connection):
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.commit()
    cursor.close()


# --------------------------------------------------
# AUTHENTICATION CHECK
# --------------------------------------------------

def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):

        auth_header = request.headers.get("Authorization", "")

        if not auth_header.startswith("Bearer "):
            return jsonify({
                "error": "Please log in to continue."
            }), 401

        token = auth_header.split(" ", 1)[1].strip()

        if not token:
            return jsonify({
                "error": "Login token is missing."
            }), 401

        try:
            user_data = token_serializer.loads(
                token,
                max_age=TOKEN_EXPIRY
            )

            g.user = user_data

        except SignatureExpired:
            return jsonify({
                "error": "Your login has expired. Please log in again."
            }), 401

        except BadSignature:
            return jsonify({
                "error": "Invalid login token. Please log in again."
            }), 401

        return function(*args, **kwargs)

    return wrapper


# --------------------------------------------------
# API 1: CHECK BACKEND STATUS
# --------------------------------------------------

@app.route("/api/health", methods=["GET"])
def health():
    connection = None

    try:
        connection = get_db_connection()
        create_users_table(connection)

        return jsonify({
            "status": "success",
            "message": "HeritageConnect backend is running!"
        })

    except mysql.connector.Error as error:
        return jsonify({
            "status": "error",
            "message": str(error)
        }), 500

    finally:
        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 2: REGISTER NEW USER
# --------------------------------------------------

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    email = data.get("email")
    password = data.get("password")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"error": "Name is required."}), 400

    if not isinstance(email, str):
        return jsonify({"error": "Valid email is required."}), 400

    email = email.strip().lower()

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    if not isinstance(password, str) or len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters."
        }), 400

    password_hash = generate_password_hash(password)

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        create_users_table(connection)

        cursor = connection.cursor()

        cursor.execute("""
            INSERT INTO users (name, email, password_hash)
            VALUES (%s, %s, %s)
        """, (
            name.strip(),
            email,
            password_hash
        ))

        connection.commit()

        return jsonify({
            "message": "Account created successfully! You can now log in."
        }), 201

    except mysql.connector.IntegrityError:
        return jsonify({
            "error": "An account with this email already exists."
        }), 409

    except mysql.connector.Error as error:
        if connection and connection.is_connected():
            connection.rollback()

        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 3: USER LOGIN
# --------------------------------------------------

@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify({
            "error": "Email and password are required."
        }), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        create_users_table(connection)

        cursor = connection.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, name, email, password_hash
            FROM users
            WHERE email = %s
        """, (email.strip().lower(),))

        user = cursor.fetchone()

        if not user or not check_password_hash(
            user["password_hash"],
            password
        ):
            return jsonify({
                "error": "Incorrect email or password."
            }), 401

        token = token_serializer.dumps({
            "user_id": user["id"],
            "email": user["email"]
        })

        return jsonify({
            "message": "Login successful!",
            "token": token,
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"]
            }
        })

    except mysql.connector.Error as error:
        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 4: LOGOUT
# --------------------------------------------------

@app.route("/api/logout", methods=["POST"])
@login_required
def logout():
    return jsonify({
        "message": "Logout successful. Please clear the login token."
    })


# --------------------------------------------------
# API 5: GET ALL HERITAGE SITES
# --------------------------------------------------

@app.route("/api/heritage", methods=["GET"])
def get_heritage():
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            "SELECT * FROM heritage_sites ORDER BY id DESC"
        )

        sites = cursor.fetchall()

        return jsonify(sites)

    except mysql.connector.Error as error:
        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 6: ADD HERITAGE SITE
# --------------------------------------------------

@app.route("/api/heritage", methods=["POST"])
@login_required
def add_heritage():
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    location = data.get("location")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"error": "Name is required."}), 400

    if not isinstance(location, str) or not location.strip():
        return jsonify({"error": "Location is required."}), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        query = """
            INSERT INTO heritage_sites
            (name, location, description, image, history, latitude, longitude)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """

        values = (
            name.strip(),
            location.strip(),
            data.get("description"),
            data.get("image"),
            data.get("history"),
            data.get("latitude") or None,
            data.get("longitude") or None
        )

        cursor.execute(query, values)
        connection.commit()

        return jsonify({
            "message": "Heritage site added successfully!",
            "id": cursor.lastrowid
        }), 201

    except mysql.connector.Error as error:
        if connection and connection.is_connected():
            connection.rollback()

        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 7: UPDATE HERITAGE SITE
# --------------------------------------------------

@app.route("/api/heritage/<int:site_id>", methods=["PUT"])
@login_required
def update_heritage(site_id):
    data = request.get_json(silent=True) or {}

    name = data.get("name")
    location = data.get("location")

    if not isinstance(name, str) or not name.strip():
        return jsonify({"error": "Name is required."}), 400

    if not isinstance(location, str) or not location.strip():
        return jsonify({"error": "Location is required."}), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        query = """
            UPDATE heritage_sites
            SET name = %s,
                location = %s,
                description = %s,
                image = %s,
                history = %s,
                latitude = %s,
                longitude = %s
            WHERE id = %s
        """

        values = (
            name.strip(),
            location.strip(),
            data.get("description"),
            data.get("image"),
            data.get("history"),
            data.get("latitude") or None,
            data.get("longitude") or None,
            site_id
        )

        cursor.execute(query, values)
        connection.commit()

        if cursor.rowcount == 0:
            cursor.execute(
                "SELECT id FROM heritage_sites WHERE id = %s",
                (site_id,)
            )

            if cursor.fetchone() is None:
                return jsonify({
                    "error": "Heritage site not found."
                }), 404

        return jsonify({
            "message": "Heritage site updated successfully!"
        })

    except mysql.connector.Error as error:
        if connection and connection.is_connected():
            connection.rollback()

        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 8: DELETE HERITAGE SITE
# --------------------------------------------------

@app.route("/api/heritage/<int:site_id>", methods=["DELETE"])
@login_required
def delete_heritage(site_id):
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute(
            "DELETE FROM heritage_sites WHERE id = %s",
            (site_id,)
        )

        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({
                "error": "Heritage site not found."
            }), 404

        return jsonify({
            "message": "Heritage site deleted successfully!"
        })

    except mysql.connector.Error as error:
        if connection and connection.is_connected():
            connection.rollback()

        return jsonify({"error": str(error)}), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# --------------------------------------------------
# API 9: UPLOAD HERITAGE PHOTOGRAPH
# --------------------------------------------------

@app.route("/api/upload", methods=["POST"])
@login_required
def upload_image():
    if "image" not in request.files:
        return jsonify({"error": "No image selected."}), 400

    image = request.files["image"]

    if image.filename == "":
        return jsonify({"error": "No image selected."}), 400

    filename = secure_filename(image.filename)

    if not filename:
        return jsonify({"error": "Invalid filename."}), 400

    allowed_extensions = {"png", "jpg", "jpeg", "webp"}

    extension = (
        filename.rsplit(".", 1)[-1].lower()
        if "." in filename else ""
    )

    if extension not in allowed_extensions:
        return jsonify({
            "error": "Only PNG, JPG, JPEG, and WEBP images are allowed."
        }), 400

    base, ext = os.path.splitext(filename)
    final_filename = filename
    counter = 1

    while os.path.exists(
        os.path.join(app.config["UPLOAD_FOLDER"], final_filename)
    ):
        final_filename = f"{base}_{counter}{ext}"
        counter += 1

    image.save(
        os.path.join(app.config["UPLOAD_FOLDER"], final_filename)
    )

    return jsonify({
        "message": "Image uploaded successfully!",
        "image_url": f"/uploads/{final_filename}"
    }), 201


# --------------------------------------------------
# API 10: DISPLAY UPLOADED PHOTOGRAPHS
# --------------------------------------------------

@app.route("/uploads/<path:filename>", methods=["GET"])
def serve_uploaded_image(filename):
    return send_from_directory(
        app.config["UPLOAD_FOLDER"],
        filename
    )


# --------------------------------------------------
# START FLASK SERVER
# --------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
