from pathlib import Path
import os
import secrets

path = Path(__file__).resolve().with_name(".env")
try:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    print("Plik .env już istnieje; zachowano jego wartości.")
else:
    content = "MASI_DB_NAME=masi\nMASI_DB_USER=masi\n"
    content += "MASI_DB_PASSWORD=" + secrets.token_urlsafe(24) + "\n"
    content += "MASI_DEMO_PASSWORD=" + secrets.token_urlsafe(18) + "\n"
    content += "MASI_API_PORT=8081\nMASI_WEB_PORT=8080\nMASI_FRONTEND_OUTPUT=dist/service-desk/browser\n"
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        stream.write(content)
    print("Utworzono lokalny plik .env. Hasła znajdują się wyłącznie w tym pliku.")
