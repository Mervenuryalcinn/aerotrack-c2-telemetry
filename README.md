# AeroTrack — C2, Telemetry & Network Diagnostics Engine

AeroTrack is a real-time Command & Control (C2), UAV telemetry simulation, geofence monitoring, and network diagnostics dashboard built with **FastAPI**, **WebSockets**, **React**, and **Leaflet**, orchestrated via **Docker Compose**.

## Key Features

* **Multi-UAV Real-Time Telemetry:** Simulates three UAV units (`BAYKAR-UAV-01`, `BAYKAR-UAV-02`, `BAYKAR-UAV-03`) streaming heading, coordinates, altitude, speed, battery level, and RSSI signal strength over WebSockets (`/ws/telemetry`).
* **Interactive Tactical Map (Leaflet):** Renders live UAV positions, flight trails, clickable markers for UAV selection, a toggleable auto-pan (`TAKİP: AÇIK / KAPALI`) control, and a visual geofence boundary circle.
* **Geofence & Battery Safeguards:** Computes Haversine distance from the operational center (`3500 m` radius) to log geofence breaches and returns, while supporting manual (`CHARGE`) and low-battery auto-recharge handling.
* **Operational Mode & Network Diagnostics:** Allows switching UAV modes (`PATROL`, `RECON`, `RELAY`) and running live DNS resolution and TCP socket checks (`DNS+TCP`) from the C2 panel.
* **Live Log Terminal & Persistent Storage:** Provides real-time log level filtering (`ALL`, `INFO`, `WARN/ALERT`), keyword search, `.log` export, buffer clearing, and persistent host-mounted log writing (`./logs/aerotrack.log`).

## Architecture

* **Backend (`backend/`):** Python & FastAPI service managing WebSocket telemetry broadcasts, command execution, Haversine geofence checks, TCP/DNS diagnostics, and file logging.
* **Frontend (`frontend/`):** React + Vite + Leaflet single-page dashboard with dark tactical UI, live sparkline trend switching (`İRTİFA` / `RSSI`), and log terminal controls.
* **Containerization (`docker-compose.yml`):** Runs backend and frontend services together and bind-mounts `./logs:/app/logs` for persistent log inspection on the host.

## Quick Start (Docker Compose)

Run from the project root directory:

```powershell
docker compose up --build -d

Dashboard (Frontend): http://localhost:5173

Backend Health Check: http://localhost:8000/health

Telemetry WebSocket: ws://localhost:8000/ws/telemetry

Get-Content .\logs\aerotrack.log -Tail 20

### 3. Git Durumunu Hızlıca Kontrol Et
Dosyaları oluşturduktan sonra terminalde şu komutla `logs/` klasörünün artık ignore listesinde olduğunu doğrulayabilirsin:

```powershell
git status