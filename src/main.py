from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api.router import api_router
from src.apps.menu.images import ensure_menu_upload_dir
from src.core.config import settings
from src.db.session import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_menu_upload_dir()
    yield


app = FastAPI(
    title=settings.app_name,
    debug=settings.app_debug,
    lifespan=lifespan,
)
app.include_router(api_router, prefix="/api")
app.mount("/static", StaticFiles(directory="frontend/static"), name="static")


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/")
def frontend_index() -> FileResponse:
    return FileResponse("frontend/index.html")


@app.get("/auth")
def frontend_auth() -> FileResponse:
    return FileResponse("frontend/auth.html")


@app.get("/workspace")
def frontend_workspace() -> FileResponse:
    return FileResponse("frontend/workspace.html")


@app.get("/app-v2")
def frontend_v2() -> FileResponse:
    return FileResponse("frontend/v2.html")
