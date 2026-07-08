"""Charger search tool — PostGIS corridor search along route"""
import json
from typing import Any
from langchain_core.tools import tool


@tool
async def search_chargers_along_route(
    route_waypoints: str,    # JSON array of {lat, lng, distance_from_start_km}
    corridor_km: float = 5,
    connector_types: str = "",   # comma-separated e.g. "CCS2,AC_TYPE_2"
    min_volt_score: float = 60,
    min_power_kw: float = 0,
    vehicle_type: str = "car",
) -> str:
    """
    Find EV charging stations within a corridor along a route.
    Uses PostGIS ST_DWithin for efficient geospatial search.

    Returns JSON array of chargers sorted by: availability > volt_score > distance_from_route
    Each charger includes: id, name, operator, lat, lng, status, volt_score, connectors,
    distance_from_route_m, price_per_kwh_min, is_fast_charger, amenities
    """
    db = search_chargers_along_route.db  # type: ignore — injected at runtime

    if db is None:
        # Dev fallback with mock data
        return json.dumps(_mock_chargers())

    try:
        waypoints = json.loads(route_waypoints)
    except (json.JSONDecodeError, TypeError):
        return json.dumps({"error": "Invalid route_waypoints JSON"})

    connector_list = [c.strip() for c in connector_types.split(",") if c.strip()]

    all_chargers: list[dict] = []
    seen_ids: set[str] = set()

    # Query chargers near each waypoint (deduplicate)
    for wp in waypoints:
        lat, lng = wp.get("lat"), wp.get("lng")
        if lat is None or lng is None:
            continue

        try:
            rows = await db.fetch(
                """
                SELECT
                  c.id, c.name, c.operator,
                  ST_Y(c.location::geometry) AS lat,
                  ST_X(c.location::geometry) AS lng,
                  c.status, c.volt_score, c.volt_score_color,
                  c.connectors, c.amenities, c.is_fast_charger,
                  c.vehicle_types, c.photos,
                  ST_Distance(
                    c.location::geography,
                    ST_MakePoint($2, $1)::geography
                  )::integer AS distance_from_route_m,
                  (
                    SELECT MIN((conn->>'pricePerKwh')::numeric)
                    FROM jsonb_array_elements(c.connectors) conn
                  ) AS price_per_kwh_min
                FROM chargers c
                WHERE c.deleted_at IS NULL
                  AND c.volt_score >= $3
                  AND ST_DWithin(
                    c.location::geography,
                    ST_MakePoint($2, $1)::geography,
                    $4
                  )
                  AND ($5::text[] IS NULL OR EXISTS (
                    SELECT 1 FROM jsonb_array_elements(c.connectors) conn
                    WHERE conn->>'type' = ANY($5::text[])
                  ))
                  AND ($6::text = '' OR $6 = ANY(c.vehicle_types))
                  AND ($7 = 0 OR EXISTS (
                    SELECT 1 FROM jsonb_array_elements(c.connectors) conn
                    WHERE (conn->>'powerKw')::numeric >= $7
                  ))
                ORDER BY
                  CASE WHEN c.status = 'available' THEN 0 ELSE 1 END,
                  c.volt_score DESC,
                  distance_from_route_m
                LIMIT 5
                """,
                lat, lng,
                min_volt_score,
                corridor_km * 1000,
                connector_list if connector_list else None,
                vehicle_type if vehicle_type != "car" else "",
                min_power_kw,
            )

            for row in rows:
                if row["id"] not in seen_ids:
                    seen_ids.add(row["id"])
                    charger = dict(row)
                    charger["connectors"] = (
                        json.loads(charger["connectors"])
                        if isinstance(charger["connectors"], str)
                        else charger["connectors"]
                    )
                    # Add warning for low VoltScore
                    if charger["volt_score"] < 60:
                        charger["warning"] = (
                            f"⚠️ Low VoltScore ({charger['volt_score']:.0f}/100) — may be unreliable"
                        )
                    all_chargers.append(charger)

        except Exception as e:
            print(f"DB query error for waypoint {wp}: {e}")

    # Sort final list
    all_chargers.sort(key=lambda c: (
        0 if c["status"] == "available" else 1,
        -c["volt_score"],
        c["distance_from_route_m"],
    ))

    return json.dumps(all_chargers[:20])  # top 20 unique chargers


def _mock_chargers() -> list[dict]:
    """Mock data for development without DB"""
    return [
        {
            "id": "mock-1",
            "name": "TATA Power EZ Charge — Krishnagiri",
            "operator": "TATA Power",
            "lat": 12.5266, "lng": 78.2138,
            "status": "available",
            "volt_score": 88,
            "volt_score_color": "green",
            "connectors": [{"id": "1", "type": "CCS2", "powerKw": 60, "status": "available", "pricePerKwh": 18}],
            "is_fast_charger": True,
            "distance_from_route_m": 800,
            "price_per_kwh_min": 18,
            "amenities": ["restroom", "food"],
        },
        {
            "id": "mock-2",
            "name": "Statiq Charging — Salem Bypass",
            "operator": "Statiq",
            "lat": 11.6571, "lng": 78.1460,
            "status": "available",
            "volt_score": 72,
            "volt_score_color": "yellow",
            "connectors": [{"id": "1", "type": "CCS2", "powerKw": 25, "status": "available", "pricePerKwh": 17}],
            "is_fast_charger": False,
            "distance_from_route_m": 1200,
            "price_per_kwh_min": 17,
            "amenities": [],
        },
    ]
