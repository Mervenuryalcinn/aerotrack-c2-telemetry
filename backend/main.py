import asyncio
import datetime
import json
import math
import os
import random
import socket
import time
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="AeroTrack C2, Telemetry & Network Engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

LOG_DIR = os.getenv("AEROTRACK_LOG_DIR", "logs")
os.makedirs(LOG_DIR, exist_ok=True)
LOG_FILE_PATH = os.path.join(LOG_DIR, "aerotrack.log")

logs_buffer: list[dict] = []


def add_log(level: str, message: str):
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    formatted = f"[{timestamp}] [{level}] {message}"
    logs_buffer.append({
        "timestamp": timestamp,
        "level": level,
        "message": message,
        "raw": formatted,
    })
    if len(logs_buffer) > 80:
        logs_buffer.pop(0)

    try:
        with open(LOG_FILE_PATH, "a", encoding="utf-8") as f:
            f.write(formatted + "\n")
    except OSError:
        pass


def check_tcp_port(host: str, port: int, timeout: float = 1.0) -> tuple[bool, float]:
    start = time.perf_counter()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            return True, elapsed_ms
    except OSError:
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        return False, elapsed_ms


def check_dns_and_host(target_host: str, port: int = 443) -> str:
    try:
        resolved_ip = socket.gethostbyname(target_host)
        reachable, rtt_ms = check_tcp_port(resolved_ip, port, timeout=1.5)
        return f"DNS {target_host} -> {resolved_ip} | TCP:{port} {'OPEN' if reachable else 'FILTERED/CLOSED'} ({rtt_ms} ms)"
    except socket.gaierror as exc:
        return f"DNS resolution failed for {target_host}: {exc}"


GEOFENCE_CENTER = (39.9334, 32.8597)
GEOFENCE_RADIUS_M = 3500.0
geofence_breached_uavs: set[str] = set()


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


drones_state = {
    "BAYKAR-UAV-01": {
        "lat": 39.9334,
        "lng": 32.8597,
        "heading": 45.0,
        "altitude_m": 485.0,
        "speed_kmh": 122.0,
        "battery_pct": 92.0,
        "mode": "PATROL",
    },
    "BAYKAR-UAV-02": {
        "lat": 39.9420,
        "lng": 32.8450,
        "heading": 135.0,
        "altitude_m": 540.0,
        "speed_kmh": 134.0,
        "battery_pct": 32.0,
        "mode": "RECON",
    },
    "BAYKAR-UAV-03": {
        "lat": 39.9250,
        "lng": 32.8750,
        "heading": 290.0,
        "altitude_m": 410.0,
        "speed_kmh": 108.0,
        "battery_pct": 78.0,
        "mode": "RELAY",
    },
}

add_log("INFO", f"AeroTrack engine started. Persistent log path: {LOG_FILE_PATH}")


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "active_uavs": len(drones_state),
        "log_file": LOG_FILE_PATH,
    }


@app.websocket("/ws/telemetry")
async def telemetry_endpoint(websocket: WebSocket):
    await websocket.accept()
    client_ip = websocket.client.host if websocket.client else "unknown"
    client_port = websocket.client.port if websocket.client else 0
    add_log("INFO", f"C2 client connected from {client_ip}:{client_port}")

    async def receive_commands():
        try:
            while True:
                raw_msg = await websocket.receive_text()
                cmd_data = json.loads(raw_msg)
                action = cmd_data.get("action")
                target_uav = cmd_data.get("drone_id", "BAYKAR-UAV-01")

                if action == "NET_CHECK":
                    port_to_check = int(cmd_data.get("port", 8000))
                    reachable, rtt_ms = check_tcp_port("127.0.0.1", port_to_check)
                    level = "INFO" if reachable else "WARN"
                    add_log(
                        level,
                        f"Socket probe 127.0.0.1:{port_to_check} -> {'REACHABLE' if reachable else 'UNREACHABLE'} (RTT: {rtt_ms} ms)",
                    )
                elif action == "DNS_CHECK":
                    host_to_check = str(cmd_data.get("host", "localhost")).strip() or "localhost"
                    port_to_check = int(cmd_data.get("port", 8000))
                    result = await asyncio.to_thread(check_dns_and_host, host_to_check, port_to_check)
                    add_log("INFO", result)
                elif action == "SET_MODE" and target_uav in drones_state:
                    new_mode = cmd_data.get("mode", "PATROL")
                    drones_state[target_uav]["mode"] = new_mode
                    add_log("INFO", f"[{target_uav}] operational mode set to {new_mode}")
                elif action == "CHARGE" and target_uav in drones_state:
                    drones_state[target_uav]["battery_pct"] = 100.0
                    add_log("INFO", f"[{target_uav}] battery recharged to %100.0")
                elif action == "CLEAR_LOGS":
                    logs_buffer.clear()
                    add_log("INFO", "In-memory log buffer cleared by operator")
        except WebSocketDisconnect:
            pass
        except Exception as exc:
            add_log("ERROR", f"Command handler exception: {exc}")

    listener_task = asyncio.create_task(receive_commands())

    try:
        tick = 0
        while True:
            tick += 1
            payload_drones = {}

            for uav_id, st in drones_state.items():
                st["heading"] = (st["heading"] + random.uniform(-14.0, 14.0)) % 360.0
                rad = math.radians(st["heading"])
                step = 0.00045
                st["lat"] += math.cos(rad) * step
                st["lng"] += math.sin(rad) * step
                st["altitude_m"] = round(
                    max(250.0, min(700.0, st["altitude_m"] + random.uniform(-5.0, 5.0))), 1
                )
                st["speed_kmh"] = round(
                    max(80.0, min(165.0, st["speed_kmh"] + random.uniform(-3.5, 3.5))), 1
                )

                next_battery = round(st["battery_pct"] - 0.08, 2)
                if next_battery <= 12.0:
                    st["battery_pct"] = 100.0
                    add_log("INFO", f"[{uav_id}] Battery depleted to %12.0, auto-recharged to %100.0")
                else:
                    st["battery_pct"] = next_battery
                    if st["battery_pct"] < 25.0 and tick % 6 == 0:
                        add_log("ALERT", f"[{uav_id}] Low battery threshold: %{st['battery_pct']}")

                dist_m = haversine_meters(
                    GEOFENCE_CENTER[0], GEOFENCE_CENTER[1], st["lat"], st["lng"]
                )
                is_outside = dist_m > GEOFENCE_RADIUS_M
                if is_outside and uav_id not in geofence_breached_uavs:
                    geofence_breached_uavs.add(uav_id)
                    add_log(
                        "WARN",
                        f"[{uav_id}] Geofence breach! Distance={round(dist_m)}m > {int(GEOFENCE_RADIUS_M)}m",
                    )
                elif not is_outside and uav_id in geofence_breached_uavs:
                    geofence_breached_uavs.remove(uav_id)
                    add_log(
                        "INFO",
                        f"[{uav_id}] Returned inside geofence ({round(dist_m)}m)",
                    )

                payload_drones[uav_id] = {
                    "drone_id": uav_id,
                    "latitude": round(st["lat"], 6),
                    "longitude": round(st["lng"], 6),
                    "heading": round(st["heading"], 1),
                    "altitude_m": st["altitude_m"],
                    "speed_kmh": st["speed_kmh"],
                    "battery_pct": st["battery_pct"],
                    "mode": st["mode"],
                    "signal_dbm": random.randint(-75, -48),
                }

            if tick % 5 == 0:
                reachable, rtt_ms = check_tcp_port("127.0.0.1", 8000)
                level = "WARN" if rtt_ms > 80 or not reachable else "DEBUG"
                add_log(
                    level,
                    f"Telemetry link TCP:8000 [{'UP' if reachable else 'DOWN'}] | RTT={rtt_ms}ms | UAVs={len(payload_drones)}",
                )

            packet = {
                "timestamp": datetime.datetime.now().strftime("%H:%M:%S"),
                "network_status": "CONNECTED",
                "gateway_ip": "192.168.1.50",
                "port": 8000,
                "geofence": {
                    "lat": GEOFENCE_CENTER[0],
                    "lng": GEOFENCE_CENTER[1],
                    "radius_m": GEOFENCE_RADIUS_M,
                },
                "drones": payload_drones,
                "logs": logs_buffer[-30:],
            }

            await websocket.send_text(json.dumps(packet))
            await asyncio.sleep(1)

    except WebSocketDisconnect:
        add_log("WARN", f"C2 client disconnected ({client_ip}:{client_port})")
    finally:
        listener_task.cancel()