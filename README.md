# AeroTrack — C2, Telemetry & Network Diagnostics Engine

AeroTrack is a real-time Command & Control (C2), UAV telemetry simulation, geofence monitoring, and network diagnostics dashboard built with **FastAPI**, **WebSockets**, **React**, and **Leaflet**, orchestrated via **Docker Compose**.

## Key Features

- **Multi-UAV Real-Time Telemetry:** Simulates three UAV units (`BAYKAR-UAV-01`, `BAYKAR-UAV-02`, `BAYKAR-UAV-03`) streaming heading, coordinates, altitude, speed, battery level, and RSSI signal strength over WebSockets (`/ws/telemetry`).
- **Interactive Tactical Map (Leaflet):** Displays live UAV positions, flight trails, clickable markers for UAV selection, a toggleable auto-pan (`TAKİP: AÇIK / KAPALI`) control, and a visual geofence boundary circle.
- **Geofence & Battery Safeguards:** Calculates Haversine distance from the operational center (3,500 m radius) to detect geofence breaches and returns, while supporting manual (`CHARGE`) and low-battery automatic recharge handling.
- **Operational Mode & Network Diagnostics:** Supports switching UAV modes (`PATROL`, `RECON`, `RELAY`) and running live DNS resolution and TCP socket checks (`DNS+TCP`) from the C2 panel.
- **Live Log Terminal & Persistent Storage:** Provides real-time log level filtering (`ALL`, `INFO`, `WARN/ALERT`), keyword search, `.log` export, buffer clearing, and persistent host-mounted log writing (`./logs/aerotrack.log`).

## Architecture & Project Structure

```text
aerotrack-project/
├── backend/
│   ├── main.py           # FastAPI app, WebSocket telemetry, command handling, geofence & network diagnostics
│   ├── Dockerfile
│   └── requirements.txt
├── screenshot/
    ├── dashboard.png
├── frontend/
│   ├── src/
│   │   └── App.jsx       # React C2 dashboard, Leaflet map, sparkline charts & log terminal
│   ├── nginx.conf
│   ├── Dockerfile
│   └── package.json
├── logs/                 # Host-mounted persistent log output (ignored by Git)
└── docker-compose.yml    # Backend and frontend service orchestration
```

### System Components

- **Backend (`backend/`):** Built with Python and FastAPI, handles real-time UAV telemetry simulation, WebSocket communication, command execution, Haversine-based geofence monitoring, battery management, DNS/TCP network diagnostics, and persistent file logging.

- **Frontend (`frontend/`):** Built with React, Vite, and Leaflet, provides an interactive C2 dashboard featuring real-time UAV tracking, flight trails, telemetry visualizations, operational mode controls, network diagnostics, and a searchable live log terminal.

- **Persistent Logging (`logs/`):** Stores application logs on the host machine through Docker volume binding, ensuring log files remain accessible even after containers are restarted or recreated.

- **Containerization (`docker-compose.yml`):** Orchestrates the backend and frontend services using Docker Compose and configures persistent log storage through the `./logs:/app/logs` bind mount.

### Communication Flow

The backend generates UAV telemetry data and broadcasts updates through WebSockets. The React frontend receives these updates and dynamically refreshes the tactical map, telemetry indicators, and flight trails. User commands are sent to the backend for execution, while geofence events, battery alerts, and network diagnostic results are recorded in the live logging system.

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
