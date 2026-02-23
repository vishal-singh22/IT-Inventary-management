"""
IT Inventory Management System — FastAPI entry point.

"""
import logging, os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "config/.env"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)
log = logging.getLogger("inventory")

APP_ENV = os.getenv("APP_ENV", "development")

# QA #17: hide docs in production
_docs_url  = None if APP_ENV == "production" else "/api/docs"
_redoc_url = None if APP_ENV == "production" else "/api/redoc"

from backend.database import init_db, purge_expired_tokens
from backend.routes import auth, vendors, hardware, assignments, dashboard


# MAIN-001: Use lifespan context manager (replaces deprecated @app.on_event)
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    purge_expired_tokens()  # BUG-005: clean up expired blocklist rows on every startup
    if APP_ENV != "production":
        log.warning(
            "APP_ENV=%s — API docs and detailed error messages are ENABLED. "
            "Set APP_ENV=production before go-live.", APP_ENV
        )
    yield


app = FastAPI(
    title="IT Inventory Management System",
    version="2.1.0",
    docs_url=_docs_url,
    redoc_url=_redoc_url,
    lifespan=lifespan,
)

# QA #8: read allowed origins from env; no wildcard with credentials
_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000")
_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# QA #21: log real traceback; include detail only in development
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    log.exception("Unhandled exception on %s %s", request.method, request.url.path)
    detail = str(exc) if APP_ENV != "production" else "An unexpected server error occurred."
    return JSONResponse(status_code=500, content={"detail": detail})


# ── API Routes ────────────────────────────────────────────────────────────────
app.include_router(auth.router,        prefix="/api")
app.include_router(vendors.router,     prefix="/api")
app.include_router(hardware.router,    prefix="/api")
app.include_router(assignments.router, prefix="/api")
app.include_router(dashboard.router,   prefix="/api")


# ── Serve Frontend ────────────────────────────────────────────────────────────
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "frontend")

if os.path.isdir(FRONTEND_DIR):
    app.mount(
        "/static",
        StaticFiles(directory=os.path.join(FRONTEND_DIR, "static")),
        name="static",
    )

    @app.get("/", include_in_schema=False)
    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str = ""):
        if full_path.startswith("api/"):
            return JSONResponse(
                status_code=404,
                content={"detail": "Not Found", "path": f"/{full_path}"},
            )
        index = os.path.join(FRONTEND_DIR, "index.html")
        if os.path.exists(index):
            return FileResponse(index)
        return JSONResponse({"message": "IT Inventory API", "docs": _docs_url})

else:

    @app.get("/{full_path:path}", include_in_schema=False)
    async def api_catch_all(full_path: str):
        return JSONResponse(
            status_code=404,
            content={"detail": "Not Found", "path": f"/{full_path}"},
        )


@app.get("/api", include_in_schema=False)
def api_root():
    return {"message": "IT Inventory Management API v2.1", "docs": _docs_url}
