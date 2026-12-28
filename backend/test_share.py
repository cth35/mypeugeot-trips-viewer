"""Run from backend with python test_share.py. Uses a disposable database."""
import os, tempfile, time
from fastapi.testclient import TestClient

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["DATABASE_PATH"] = tmp + "/test.db"
        from app.main import app
        client = TestClient(app, follow_redirects=False)
        data = b'[{"vin":"DEMO","trips":[{"id":42,"start":{"date":"2026-01-01T10:00:00Z"},"end":{"date":"2026-01-01T10:10:00Z"},"distance":4,"travelTime":600,"fuelConsumption":200000}]}]'
        def share(raw):
            r = client.post("/api/import/share", files={"file":("test.myp",raw,"application/octet-stream")})
            assert r.status_code == 303, r.text
            return r.headers["location"].split("=")[1]
        assert share(b'not JSON') == "invalid"
        assert share(b'{"foo":1}') == "invalid"
        assert client.get("/api/stats").json()==[]
        for expected in [1,0]:
            job = share(data)
            for _ in range(100):
                s = client.get("/api/import/"+job).json()
                if s.get("status") != "running": break
                time.sleep(.05)
            print(s)
            assert s["status"]=="done" and s["trips_imported"]==expected
            assert client.get("/api/stats").json()[0]["trip_count"]==1
        extra=data.replace(b'"id":42',b'"id":42,"fuelLevel":55,"fuelAutonomy":540,"daysUntilNextMaintenance":-1')
        r=client.post("/api/import",files={"file":("manual.json",extra)})
        assert r.status_code==200
        for _ in range(100):
            job=client.get("/api/import/"+r.json()["job_id"]).json()
            if job["status"]!="running": break
            time.sleep(.05)
        overview=client.get("/api/overview").json()
        assert overview["vehicle"]["fuelLevel"]==55
        assert overview["vehicle"]["fuelAutonomy"]==540
        assert "daysUntilNextMaintenance" not in overview["vehicle"]
        assert overview["imports"][0]["enriched"]==1
        assert len(overview["imports"])==3
        assert client.delete("/api/trips").is_success
        assert client.get("/api/overview").json()=={"vehicle":None,"imports":[]}
        assert client.get("/api/stats").json()==[]
