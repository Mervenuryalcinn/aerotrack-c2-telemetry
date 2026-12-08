# AeroTrack — C2, Telemetry & Network Diagnostics Engine

AeroTrack is a real-time Command & Control (C2), UAV telemetry simulation, geofence monitoring, and network diagnostics dashboard built with **FastAPI**, **WebSockets**, **React**, and **Leaflet**, orchestrated via **Docker Compose**.

## Key Features

- **Multi-UAV Real-Time Telemetry:** Simulates three UAV units (`BAYKAR-UAV-01`, `BAYKAR-UAV-02`, `BAYKAR-UAV-03`) streaming heading, coordinates, altitude, speed, battery level, and RSSI signal strength over WebSockets (`/ws/telemetry`).
- **Interactive Tactical Map (Leaflet):** Displays live UAV positions, flight trails, clickable markers for UAV selection, a toggleable auto-pan (`TAKİP: AÇIK / KAPALI`) control, and a visual geofence boundary circle.
- **Geofence & Battery Safeguards:** Calculates Haversine distance from the operational center (3,500 m radius) to detect geofence breaches and returns, while supporting manual (`CHARGE`) and low-battery automatic recharge handling.
- **Operational Mode & Network Diagnostics:** Supports switching UAV modes (`PATROL`, `RECON`, `RELAY`) and running live DNS resolution and TCP socket checks (`DNS+TCP`) from the C2 panel.
- **Live Log Terminal & Persistent Storage:** Provides real-time log level filtering (`ALL`, `INFO`, `WARN/ALERT`), keyword search, `.log` export, buffer clearing, and persistent host-mounted log writing (`./logs/aerotrack.log`).

## Architecture

- **Backend (`backend/`):** Python and FastAPI service responsible for WebSocket telemetry broadcasts, command execution, Haversine geofence checks, TCP/DNS diagnostics, and file logging.
- **Frontend (`frontend/`):** React + Vite + Leaflet single-page dashboard featuring a dark tactical UI, live sparkline trend switching (`İRTİFA` / `RSSI`), and log terminal controls.
- **Containerization (`docker-compose.yml`):** Runs backend and frontend services together and bind-mounts `./logs:/app/logs` for persistent log inspection on the host.

## Quick Start (Docker Compose)

Run the following commands from the project root directory.

```powershell
docker compose up --build -d
```

### Access the Services

| Service | URL |
|---|---|
| Dashboard (Frontend) | http://localhost:5173 |
| Backend Health Check | http://localhost:8000/health |
| Telemetry WebSocket | ws://localhost:8000/ws/telemetry |

### Inspect Persistent Logs

To view the latest 20 log entries:

```powershell
Get-Content .\logs\aerotrack.log -Tail 20
```

### 3. Check Git Status

After creating the files, run the following command in the terminal to verify that the `logs/` directory is included in your `.gitignore` rules:

```powershell
git status
```
