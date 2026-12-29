"""One tank per vehicle. Level readings come from the end of imported trips."""
import json
from calendar import monthrange
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FuelSettings, IgnoredFill, Trip, Vehicle
from ..query_utils import as_utc

router = APIRouter(prefix="/api/fuel", tags=["fuel"])
MIN_RISE = 10


class Tank(BaseModel):
    capacity: float = Field(gt=0, le=500, allow_inf_nan=False)


class Correction(BaseModel):
    ignored: bool


def vehicle_id(db, vin):
    row = db.query(Vehicle.id).filter(Vehicle.vin == vin).first()
    if not row:
        raise HTTPException(404, "Véhicule introuvable")
    return row.id


@router.put("/tank")
def tank(vin: str, body: Tank, db: Session = Depends(get_db)):
    vid = vehicle_id(db, vin)
    statement = insert(FuelSettings).values(vehicle_id=vid, capacity=body.capacity)
    db.execute(statement.on_conflict_do_update(
        index_elements=["vehicle_id"], set_={"capacity": body.capacity}))
    db.commit()
    return body


@router.put("/fills/{trip_id}")
def correct(trip_id: int, vin: str, body: Correction, db: Session = Depends(get_db)):
    vid = vehicle_id(db, vin)
    if not db.query(Trip.id).filter_by(vehicle_id=vid, id=trip_id).first():
        raise HTTPException(404, "Trajet introuvable")
    if body.ignored:
        db.execute(insert(IgnoredFill).values(trip_id=trip_id).on_conflict_do_nothing())
    else:
        db.query(IgnoredFill).filter_by(trip_id=trip_id).delete()
    db.commit()
    return body


@router.get("")
def history(vin: str, month: str = Query(pattern=r"^[1-9][0-9]{3}-(0[1-9]|1[0-2])$"),
            db: Session = Depends(get_db)):
    vid = vehicle_id(db, vin)
    start = datetime.strptime(month, "%Y-%m")
    end = start.replace(day=monthrange(start.year, start.month)[1], hour=23, minute=59, second=59, microsecond=999999)
    settings = db.get(FuelSettings, vid)
    capacity = settings.capacity if settings else None
    # Keep prior readings for boundary detection and distance since the last
    # accepted fill. Only send the selected month's data to the client.
    trips = db.query(Trip.id, Trip.start_date, Trip.distance_km, Trip.telemetry,
                     Trip.price_fuel, IgnoredFill.trip_id).outerjoin(
        IgnoredFill, Trip.id == IgnoredFill.trip_id
    ).filter(Trip.vehicle_id == vid, Trip.start_date <= end).order_by(
        Trip.start_date, Trip.id).yield_per(500)
    points, fills = [], []
    previous = last_fill = None
    distance = 0.0
    for tid, date, km, telemetry, price, ignored in trips:
        distance += km or 0
        level = json.loads(telemetry).get("fuelLevel") if telemetry else None
        if level is None:
            continue
        detected = previous is not None and level - previous >= MIN_RISE
        if date >= start:
            points.append(dict(date=as_utc(date), level=level, fill=detected and ignored is None))
            if detected:
                liters = (level - previous) * capacity / 100 if capacity else None
                fills.append(dict(id=tid, date=as_utc(date), before=previous, after=level,
                                  ignored=ignored is not None, liters=liters,
                                  cost=liters * price if liters and price and price > 0 else None,
                                  distance=distance-last_fill if last_fill is not None else None))
        if detected and ignored is None:
            last_fill = distance
        previous = level
    return dict(capacity=capacity, points=points, fills=fills[::-1], threshold=MIN_RISE)
