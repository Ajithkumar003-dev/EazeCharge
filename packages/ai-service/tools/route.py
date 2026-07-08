"""Route fetching tool — OLA Maps / Google Maps Directions"""
import json
import os
import httpx
from langchain_core.tools import tool


@tool
async def get_route(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    avoid_tolls: bool = False,
) -> str:
    """
    Fetch driving route between two coordinates using OLA Maps / Google Maps API.

    Returns JSON with:
      distance_km, duration_min, polyline (encoded),
      waypoints (every ~20km), elevation_profile_available,
      is_highway_dominant, summary
    """
    ola_api_key = os.environ.get("OLA_MAPS_API_KEY")
    google_api_key = os.environ.get("GOOGLE_MAPS_API_KEY")

    if ola_api_key:
        # Try OLA Maps first (India-optimized)
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(
                    "https://api.olamaps.io/routing/v1/directions",
                    params={
                        "origin": f"{origin_lat},{origin_lng}",
                        "destination": f"{dest_lat},{dest_lng}",
                        "api_key": ola_api_key,
                        "avoid": "tolls" if avoid_tolls else "",
                    },
                )
                if response.status_code == 200:
                    data = response.json()
                    route = data["routes"][0]
                    leg = route["legs"][0]
                    distance_km = leg["distance"]["value"] / 1000
                    duration_min = leg["duration"]["value"] / 60
                    polyline = route.get("overview_polyline", {}).get("points", "")

                    waypoints = _extract_waypoints(leg, interval_km=20)

                    return json.dumps({
                        "distance_km": round(distance_km, 1),
                        "duration_min": round(duration_min),
                        "polyline": polyline,
                        "waypoints": waypoints,
                        "is_highway_dominant": distance_km > 50,
                        "summary": leg.get("summary", f"{round(distance_km)}km route"),
                        "source": "ola_maps",
                    })
        except Exception as e:
            print(f"OLA Maps failed: {e}, falling back to Google Maps")

    if google_api_key:
        # Fallback to Google Maps
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                "https://maps.googleapis.com/maps/api/directions/json",
                params={
                    "origin": f"{origin_lat},{origin_lng}",
                    "destination": f"{dest_lat},{dest_lng}",
                    "key": google_api_key,
                    "avoid": "tolls" if avoid_tolls else "",
                    "mode": "driving",
                },
            )
            data = response.json()

            if data["status"] != "OK":
                return json.dumps({"error": f"Route not found: {data['status']}"})

            route = data["routes"][0]
            leg = route["legs"][0]
            distance_km = leg["distance"]["value"] / 1000
            duration_min = leg["duration"]["value"] / 60
            polyline = route["overview_polyline"]["points"]

            waypoints = _extract_waypoints_google(leg, interval_km=20)

            return json.dumps({
                "distance_km": round(distance_km, 1),
                "duration_min": round(duration_min),
                "polyline": polyline,
                "waypoints": waypoints,
                "is_highway_dominant": distance_km > 50,
                "summary": leg.get("summary", f"{round(distance_km)}km route"),
                "source": "google_maps",
            })

    # Dev fallback — return mock data
    return json.dumps({
        "distance_km": 300.0,
        "duration_min": 240,
        "polyline": "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
        "waypoints": [
            {"lat": origin_lat, "lng": origin_lng, "distance_from_start_km": 0},
            {"lat": (origin_lat + dest_lat) / 2, "lng": (origin_lng + dest_lng) / 2, "distance_from_start_km": 150},
            {"lat": dest_lat, "lng": dest_lng, "distance_from_start_km": 300},
        ],
        "is_highway_dominant": True,
        "summary": "Mock route (configure OLA_MAPS_API_KEY or GOOGLE_MAPS_API_KEY)",
        "source": "mock",
    })


def _extract_waypoints(leg: dict, interval_km: float = 20) -> list[dict]:
    """Extract waypoints every interval_km from OLA Maps leg steps"""
    waypoints = []
    cumulative_km = 0
    next_waypoint_km = 0

    for step in leg.get("steps", []):
        step_km = step.get("distance", {}).get("value", 0) / 1000
        if cumulative_km >= next_waypoint_km:
            loc = step.get("start_location", {})
            waypoints.append({
                "lat": loc.get("lat", 0),
                "lng": loc.get("lng", 0),
                "distance_from_start_km": round(cumulative_km, 1),
            })
            next_waypoint_km += interval_km
        cumulative_km += step_km

    return waypoints


def _extract_waypoints_google(leg: dict, interval_km: float = 20) -> list[dict]:
    """Extract waypoints every interval_km from Google Maps leg steps"""
    return _extract_waypoints(leg, interval_km)
