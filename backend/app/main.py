from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from .database import Base, engine
from .routers import import_data, trips, stats, geocode, fuel


def _ensure_schema():
    """Add nullable columns without deleting any existing trip."""
    inspector = inspect(engine)
    if "trips" not in inspector.get_table_names():
        return

    columns = {c["name"]: c for c in inspector.get_columns("trips")}

    travel_time_col = columns.get("travel_time_s")
    if travel_time_col is not None and travel_time_col["nullable"] is False:
        raise RuntimeError("Ancienne base incompatible. Sauvegardez-la puis migrez travel_time_s en colonne nullable.")

    expected_new_columns = {
        "telemetry": "TEXT",
        "start_postal_code": "VARCHAR",
        "start_country": "VARCHAR",
        "end_postal_code": "VARCHAR",
        "end_country": "VARCHAR",
    }
    missing = [name for name in expected_new_columns if name not in columns]
    if missing:
        with engine.begin() as conn:
            for name in missing:
                conn.execute(
                    text(f"ALTER TABLE trips ADD COLUMN {name} {expected_new_columns[name]}")
                )


_ensure_schema()
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Peugeot Trips API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(import_data.router)
app.include_router(trips.router)
app.include_router(stats.router)
app.include_router(geocode.router)
app.include_router(fuel.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
