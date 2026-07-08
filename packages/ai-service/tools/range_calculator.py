"""Range calculator tool — physics-based with weather + terrain adjustment"""
import json
from langchain_core.tools import tool

# Vehicle consumption lookup (Wh/km). Sourced from ARAI testing + real-world data.
VEHICLE_CONSUMPTION: dict[str, dict[str, float]] = {
    # make_model: {city, highway} Wh/km
    "tata_nexon ev": {"city": 105, "highway": 130},
    "tata_nexon ev prime": {"city": 105, "highway": 130},
    "tata_nexon ev max": {"city": 95, "highway": 120},
    "tata_tigor ev": {"city": 110, "highway": 138},
    "tata_punch ev": {"city": 90, "highway": 115},
    "mg_zs ev": {"city": 90, "highway": 115},
    "mg_comet ev": {"city": 100, "highway": 130},
    "hyundai_kona electric": {"city": 80, "highway": 105},
    "hyundai_ioniq 5": {"city": 70, "highway": 90},
    "kia_ev6": {"city": 68, "highway": 88},
    "byd_atto 3": {"city": 75, "highway": 98},
    # Bikes
    "ola electric_s1 pro": {"city": 20, "highway": 28},
    "ola electric_s1": {"city": 25, "highway": 35},
    "ola electric_s1 air": {"city": 25, "highway": 35},
    "ather energy_450x": {"city": 20, "highway": 28},
    "ather energy_450s": {"city": 22, "highway": 30},
    "tvs_iqube s": {"city": 25, "highway": 35},
    "bajaj_chetak premium": {"city": 24, "highway": 32},
}
DEFAULT_CONSUMPTION = {"city": 130, "highway": 160}  # conservative fallback

MIN_SOC_RESERVE = 15  # never plan to arrive below 15%
SAFETY_BUFFER = 0.85  # additional 15% safety margin


def get_consumption(make: str, model: str, is_highway: bool) -> float:
    key = f"{make.lower()}_{model.lower()}"
    specs = VEHICLE_CONSUMPTION.get(key, DEFAULT_CONSUMPTION)
    return specs["highway"] if is_highway else specs["city"]


@tool
def calculate_range(
    make: str,
    model: str,
    battery_kwh: float,
    battery_pct: int,
    temp_celsius: float = 28.0,
    is_highway: bool = True,
    net_elevation_gain_m: float = 0.0,
) -> str:
    """
    Calculate realistic EV range accounting for:
    - Vehicle model efficiency curve
    - Current battery state of charge
    - Temperature impact on battery chemistry
    - Highway vs city driving pattern
    - Net elevation gain (positive = uphill = more energy)

    Returns JSON with:
      realistic_range_km, safe_range_km, efficiency_wh_per_km,
      temp_impact_pct, elevation_impact_pct, usable_soc_pct
    """
    # Base efficiency
    base_wh_per_km = get_consumption(make, model, is_highway)

    # Temperature factor (Arrhenius-based approximation)
    if temp_celsius < 15:
        temp_factor = 1.0 - (15 - temp_celsius) * 0.015  # 1.5% per °C below 15
    elif temp_celsius > 40:
        temp_factor = 1.0 - (temp_celsius - 40) * 0.010  # 1% per °C above 40
    else:
        temp_factor = 1.0

    temp_impact_pct = round((1.0 - temp_factor) * 100, 1)

    # Elevation factor: ~100 Wh extra per 100m net gain per km driven
    # This is a rough estimate; actual depends on gradient profile
    elevation_penalty = max(0, net_elevation_gain_m / 1000) * 100  # Wh/km extra
    elevation_factor = 1.0 + elevation_penalty / base_wh_per_km
    elevation_impact_pct = round((elevation_factor - 1.0) * 100, 1)

    # Adjusted efficiency
    adjusted_wh_per_km = (base_wh_per_km / temp_factor) * elevation_factor

    # Usable energy: from current SOC down to MIN_SOC_RESERVE
    usable_soc_pct = max(0, battery_pct - MIN_SOC_RESERVE)
    usable_energy_wh = battery_kwh * 1000 * usable_soc_pct / 100

    # Realistic range
    realistic_range_km = usable_energy_wh / adjusted_wh_per_km
    safe_range_km = realistic_range_km * SAFETY_BUFFER  # 15% extra buffer

    return json.dumps({
        "realistic_range_km": round(realistic_range_km, 1),
        "safe_range_km": round(safe_range_km, 1),
        "efficiency_wh_per_km": round(adjusted_wh_per_km, 1),
        "temp_impact_pct": temp_impact_pct,
        "elevation_impact_pct": elevation_impact_pct,
        "usable_soc_pct": usable_soc_pct,
        "min_soc_reserve": MIN_SOC_RESERVE,
    })
