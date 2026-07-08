"""Weather tool for range adjustment"""
import json
import os
import httpx
from langchain_core.tools import tool


@tool
async def get_weather(lat: float, lng: float) -> str:
    """
    Fetch current weather at coordinates for EV range calculation.
    Temperature affects battery chemistry: cold/hot reduces range.

    Returns JSON with: temp_celsius, humidity, condition, wind_speed_kmh
    """
    api_key = os.environ.get("OPENWEATHER_API_KEY")

    if api_key:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://api.openweathermap.org/data/2.5/weather",
                params={"lat": lat, "lon": lng, "appid": api_key, "units": "metric"},
            )
            if resp.status_code == 200:
                data = resp.json()
                return json.dumps({
                    "temp_celsius": data["main"]["temp"],
                    "humidity": data["main"]["humidity"],
                    "condition": data["weather"][0]["main"],
                    "wind_speed_kmh": round(data["wind"].get("speed", 0) * 3.6, 1),
                    "source": "openweathermap",
                })

    # Default: typical Indian highway weather
    return json.dumps({
        "temp_celsius": 32.0,
        "humidity": 65,
        "condition": "Clear",
        "wind_speed_kmh": 15,
        "source": "default",
    })
