"""Run from backend with python test_fuel.py (temporary SQLite database)."""
import json
import os
import tempfile
from datetime import datetime
from fastapi.testclient import TestClient

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["DATABASE_PATH"] = tmp + "/fuel.db"
        from app.main import app
        from app.database import SessionLocal, engine
        from app.models import Vehicle, Trip, FuelSettings, IgnoredFill
        with SessionLocal() as db:
            db.add_all([Vehicle(id=1, vin="A"), Vehicle(id=2, vin="B")])
            db.flush()
            for i, level in enumerate([20, 75, 12, 21, 31, None, 10, 90]):
                db.add(Trip(id=i+1, vehicle_id=1, external_id=i, distance_km=10,
                            start_date=datetime(2026,1,27+i) if i<4 else datetime(2026,2,i),
                            price_fuel=2 if i!=7 else None,
                            telemetry=json.dumps({"fuelLevel":level})))
            db.commit()
        c = TestClient(app)
        url = "/api/fuel?vin=A&month=2026-02"
        tank = "/api/fuel/tank?vin=A"
        correction = "/api/fuel/fills/5?vin=A"
        assert c.get(url).json()["fills"][0]["liters"] is None
        assert c.put(tank,json={"capacity":0}).status_code == 422
        assert c.put(tank,json={"capacity":50}).is_success
        assert c.get(url.replace("vin=A","vin=B")).json()["capacity"] is None
        assert c.put(correction.replace("vin=A","vin=B"),json={"ignored":True}).status_code==404
        last, first = c.get(url).json()["fills"]
        assert first["before"]==21 and first["after"]==31
        assert first["liters"]==5 and first["cost"]==10 and first["distance"]==30
        assert last["distance"]==30 and last["cost"] is None
        assert c.put(correction,json={"ignored":True}).is_success
        engine.dispose()
        last, first = TestClient(app).get(url).json()["fills"]
        assert first["ignored"] and last["distance"]==60 and last["liters"]==40
        assert c.put(correction,json={"ignored":False}).is_success
        assert c.get(url).json()["fills"][0]["distance"]==30
        assert c.put(correction,json={"ignored":True}).is_success
        assert c.delete("/api/trips").is_success
        with SessionLocal() as db:
            assert not db.query(IgnoredFill).count() and not db.query(FuelSettings).count()
        print("Fuel OK")
