from datetime import datetime
from typing import Optional, List
from collections import OrderedDict
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from functools import wraps
from threading import Lock

# One Uvicorn process in Compose. Never retain database sessions or ORM rows.
_cache = OrderedDict()
_lock = Lock()
_generation = 0


def invalidate_stats():
    global _generation
    with _lock:
        _generation += 1
        _cache.clear()


def cached(fn):
    @wraps(fn)
    def read(*args, **kwargs):
        if args:
            return fn(*args, **kwargs)
        key = (fn.__name__, tuple((k, v) for k, v in kwargs.items() if k != "db"))
        with _lock:
            generation = _generation
            if key in _cache:
                _cache.move_to_end(key)
                return _cache[key]
        value = fn(**kwargs)
        with _lock:
            if generation == _generation and (not isinstance(value, list) or len(value) <= 2500):
                _cache[key] = value
                if len(_cache) > 24:
                    _cache.popitem(last=False)
        return value
    return read


from ..database import get_db
from .. import models, schemas
from ..query_utils import base_trip_query, valid_coord, as_utc
from ..serializers import trip_to_out

router = APIRouter(prefix="/api/stats", tags=["stats"])


def bucket_key(dt: datetime, period: str):
    if period == "day":
        return dt.strftime("%Y-%m-%d"), dt.strftime("%d %b %Y")
    if period == "week":
        iso = dt.isocalendar()
        return f"{iso[0]}-W{iso[1]:02d}", f"Semaine {iso[1]} - {iso[0]}"
    if period == "month":
        return dt.strftime("%Y-%m"), dt.strftime("%b %Y")
    if period == "year":
        return dt.strftime("%Y"), dt.strftime("%Y")
    raise ValueError("période invalide")


@router.get("", response_model=List[schemas.StatBucket])
@cached
def get_stats(
    db: Session = Depends(get_db),
    period: str = Query("month", pattern="^(day|week|month|year)$"),
    vin: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
):
    T = models.Trip
    # Group weeks by their Sunday, including weeks across New Year.
    day = func.substr(T.start_date, 1, 10)
    group = (func.date(day, "weekday 0") if period == "week" else
             func.substr(T.start_date, 1, {"day": 10, "month": 7, "year": 4}[period]))
    rows = base_trip_query(db, vin, date_from, date_to).with_entities(
        func.min(T.start_date), func.count(), func.sum(T.distance_km),
        func.sum(T.travel_time_s), func.sum(T.cost), func.sum(T.fuel_liters)
    ).group_by(group).order_by(group).all()
    result = []
    for first, count, distance, seconds, cost, liters in rows:
        key, label = bucket_key(first, period)
        b = dict(period=key, label=label, trip_count=count, distance_km=distance or 0,
                 duration_min=(seconds or 0) / 60, cost=cost or 0, fuel_liters=liters or 0)
        avg_consumption = None
        avg_fuel_price = None
        avg_cost_per_km = None
        if b["distance_km"]:
            avg_consumption = round(b["fuel_liters"] / b["distance_km"] * 100, 2)
            avg_cost_per_km = round(b["cost"] / b["distance_km"], 3)
        if b["fuel_liters"]:
            avg_fuel_price = round(b["cost"] / b["fuel_liters"], 3)
        result.append(
            schemas.StatBucket(
                period=b["period"],
                label=b["label"],
                trip_count=b["trip_count"],
                distance_km=round(b["distance_km"], 2),
                duration_min=round(b["duration_min"], 1),
                cost=round(b["cost"], 2),
                avg_consumption_l_100km=avg_consumption,
                avg_fuel_price=avg_fuel_price,
                avg_cost_per_km=avg_cost_per_km,
            )
        )
    return result


@router.get("/recurring", response_model=List[schemas.RecurringRoute])
@cached
def get_recurring_routes(
    db: Session = Depends(get_db),
    vin: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    min_occurrences: int = Query(2, ge=2),
    limit: int = Query(15, ge=1, le=100),
):
    T = models.Trip
    trips = base_trip_query(db, vin, date_from, date_to).with_entities(
        T.start_lat, T.start_lon, T.end_lat, T.end_lon, T.start_city, T.end_city,
        T.start_street, T.end_street, T.distance_km, T.travel_time_s, T.cost, T.start_date
    )

    def route_key(t):
        if valid_coord(t.start_lat, t.start_lon) and valid_coord(t.end_lat, t.end_lon):
            return (
                round(t.start_lat, 3),
                round(t.start_lon, 3),
                round(t.end_lat, 3),
                round(t.end_lon, 3),
            )
        if t.start_city and t.end_city:
            return (t.start_city, t.start_street or "", t.end_city, t.end_street or "")
        return None

    groups: dict = {}
    for t in trips:
        key = route_key(t)
        if key is None:
            continue
        groups.setdefault(key, []).append(t)

    routes = []
    for ts in groups.values():
        if len(ts) < min_occurrences:
            continue
        ref = ts[0]
        distances = [t.distance_km for t in ts if t.distance_km]
        durations = [t.travel_time_s for t in ts if t.travel_time_s]
        costs = [t.cost for t in ts if t.cost is not None]
        routes.append(
            schemas.RecurringRoute(
                start_label=f"{ref.start_street or ''} {ref.start_city or '?'}".strip(),
                end_label=f"{ref.end_street or ''} {ref.end_city or '?'}".strip(),
                start_lat=ref.start_lat if valid_coord(ref.start_lat, ref.start_lon) else None,
                start_lon=ref.start_lon if valid_coord(ref.start_lat, ref.start_lon) else None,
                end_lat=ref.end_lat if valid_coord(ref.end_lat, ref.end_lon) else None,
                end_lon=ref.end_lon if valid_coord(ref.end_lat, ref.end_lon) else None,
                trip_count=len(ts),
                avg_distance_km=round(sum(distances) / len(distances), 2) if distances else 0.0,
                avg_duration_min=round(sum(durations) / len(durations) / 60, 1) if durations else None,
                avg_cost=round(sum(costs) / len(costs), 2) if costs else None,
                total_cost=round(sum(costs), 2) if costs else None,
                first_date=as_utc(min(t.start_date for t in ts)),
                last_date=as_utc(max(t.start_date for t in ts)),
            )
        )

    routes.sort(key=lambda r: r.trip_count, reverse=True)
    return routes[:limit]


@router.get("/records", response_model=schemas.RecordsOut)
@cached
def get_records(
    db: Session = Depends(get_db),
    vin: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
):
    T = models.Trip
    q = base_trip_query(db, vin, date_from, date_to)
    longest = q.order_by(func.coalesce(T.distance_km, 0).desc(), T.id).first()
    if not longest:
        return schemas.RecordsOut()
    priciest = q.filter(T.cost.isnot(None)).order_by(T.cost.desc(), T.id).first()
    measured = q.filter(T.consumption_l_100km.isnot(None))
    highest_consumption = measured.order_by(T.consumption_l_100km.desc(), T.id).first()
    lowest_consumption = measured.order_by(T.consumption_l_100km, T.id).first()
    speed = T.distance_km / (T.travel_time_s / 3600.0)
    fastest_trip = q.filter(T.distance_km > 0, T.travel_time_s > 0).order_by(speed.desc(), T.id).first()
    fastest_kmh = fastest_trip.distance_km / (fastest_trip.travel_time_s / 3600) if fastest_trip else None

    return schemas.RecordsOut(
        longest_distance=trip_to_out(longest) if longest else None,
        priciest=trip_to_out(priciest) if priciest else None,
        highest_consumption=trip_to_out(highest_consumption) if highest_consumption else None,
        lowest_consumption=trip_to_out(lowest_consumption) if lowest_consumption else None,
        fastest_avg_speed=trip_to_out(fastest_trip) if fastest_trip else None,
        fastest_avg_speed_kmh=round(fastest_kmh, 1) if fastest_kmh else None,
    )


@router.get("/heatmap", response_model=List[schemas.HeatPoint])
def get_heatmap(
    db: Session = Depends(get_db),
    vin: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
):
    trips = base_trip_query(db, vin, date_from, date_to).all()
    points = []
    for t in trips:
        if valid_coord(t.start_lat, t.start_lon):
            points.append(schemas.HeatPoint(lat=t.start_lat, lon=t.start_lon))
        if valid_coord(t.end_lat, t.end_lon):
            points.append(schemas.HeatPoint(lat=t.end_lat, lon=t.end_lon))
    return points
