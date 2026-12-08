import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const UAV_COLORS = {
  "BAYKAR-UAV-01": "#00e5ff",
  "BAYKAR-UAV-02": "#ffab00",
  "BAYKAR-UAV-03": "#76ff03",
};

function createDroneIcon(color, heading) {
  return L.divIcon({
    className: "uav-custom-icon",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="transform: rotate(${heading}deg); width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="${color}" stroke="#0d1117" stroke-width="1.5">
          <polygon points="12,2 21,20 12,15 3,20" />
        </svg>
      </div>
    `,
  });
}

function MetricSparkline({
  values = [],
  color = "#58a6ff",
  title = "İRTİFA TRENDİ",
  unit = "m",
}) {
  if (!Array.isArray(values) || values.length < 2) {
    return (
      <div style={{ fontSize: "11px", color: "#8b949e" }}>
        Grafik için veri toplanıyor...
      </div>
    );
  }

  const width = 320;
  const height = 58;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const points = values
    .map((v, i) => {
      const num = Number(v) || 0;
      const x = (i / (values.length - 1)) * (width - 12) + 6;
      const y = height - 8 - ((num - minVal) / span) * (height - 18);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div style={{ background: "#0d1117", padding: "8px", borderRadius: "4px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "10px",
          color: "#8b949e",
          marginBottom: "4px",
        }}
      >
        <span>
          {title} (SON {values.length} sn)
        </span>
        <span>
          MIN {minVal}
          {unit} / MAX {maxVal}
          {unit}
        </span>
      </div>
      <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
        <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
      </svg>
    </div>
  );
}

export default function App() {
  const [packet, setPacket] = useState(null);
  const [selectedUav, setSelectedUav] = useState("BAYKAR-UAV-01");
  const [connState, setConnState] = useState("CONNECTING");
  const [followMap, setFollowMap] = useState(true);
  const [chartMetric, setChartMetric] = useState("ALT"); // "ALT" | "RSSI"
  const [testHost, setTestHost] = useState("localhost");
  const [testPort, setTestPort] = useState("8000");
  const [logFilter, setLogFilter] = useState("ALL");
  const [logQuery, setLogQuery] = useState("");
  const [altHistory, setAltHistory] = useState({
    "BAYKAR-UAV-01": [],
    "BAYKAR-UAV-02": [],
    "BAYKAR-UAV-03": [],
  });
  const [rssiHistory, setRssiHistory] = useState({
    "BAYKAR-UAV-01": [],
    "BAYKAR-UAV-02": [],
    "BAYKAR-UAV-03": [],
  });

  const wsRef = useRef(null);
  const followMapRef = useRef(followMap);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const polylinesRef = useRef({});
  const routesRef = useRef({
    "BAYKAR-UAV-01": [],
    "BAYKAR-UAV-02": [],
    "BAYKAR-UAV-03": [],
  });

  useEffect(() => {
    followMapRef.current = followMap;
  }, [followMap]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current).setView([39.9334, 32.8597], 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    Object.keys(UAV_COLORS).forEach((uavId) => {
      const color = UAV_COLORS[uavId];
      polylinesRef.current[uavId] = L.polyline([], {
        color,
        weight: 2.5,
        opacity: 0.75,
      }).addTo(map);

      const marker = L.marker([39.9334, 32.8597], {
        icon: createDroneIcon(color, 0),
      })
        .addTo(map)
        .bindPopup(uavId);

      marker.on("click", () => {
        setSelectedUav(uavId);
      });

      markersRef.current[uavId] = marker;
    });
    L.circle([39.9334, 32.8597], {
      radius: 3500,
      color: "#f85149",
      weight: 1.5,
      dashArray: "6, 6",
      fillColor: "#f85149",
      fillOpacity: 0.05,
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ws = new WebSocket("ws://localhost:8000/ws/telemetry");
    wsRef.current = ws;

    ws.onopen = () => setConnState("CONNECTED");
    ws.onclose = () => setConnState("DISCONNECTED");
    ws.onerror = () => setConnState("ERROR");

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setPacket(data);

      if (!data.drones) return;

      setAltHistory((prev) => {
        const next = { ...prev };
        Object.entries(data.drones).forEach(([uavId, info]) => {
          const arr = [...(next[uavId] || []), Number(info.altitude_m) || 0];
          if (arr.length > 25) arr.shift();
          next[uavId] = arr;
        });
        return next;
      });

      setRssiHistory((prev) => {
        const next = { ...prev };
        Object.entries(data.drones).forEach(([uavId, info]) => {
          const arr = [...(next[uavId] || []), Number(info.signal_dbm) || -60];
          if (arr.length > 25) arr.shift();
          next[uavId] = arr;
        });
        return next;
      });

      if (!mapInstanceRef.current) return;

      Object.entries(data.drones).forEach(([uavId, info]) => {
        const latLng = [info.latitude, info.longitude];
        routesRef.current[uavId].push(latLng);
        if (routesRef.current[uavId].length > 60) {
          routesRef.current[uavId].shift();
        }

        const marker = markersRef.current[uavId];
        const polyline = polylinesRef.current[uavId];

        if (marker && polyline) {
          marker.setLatLng(latLng);
          marker.setIcon(createDroneIcon(UAV_COLORS[uavId] || "#00e5ff", info.heading));
          polyline.setLatLngs(routesRef.current[uavId]);
        }

        if (uavId === selectedUav && followMapRef.current) {
          mapInstanceRef.current.panTo(latLng, { animate: true });
        }
      });
    };

    return () => {
      ws.close();
    };
  }, [selectedUav]);

  const sendCommand = (payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleSelectUav = (uavId) => {
    setSelectedUav(uavId);
    const drone = packet?.drones?.[uavId];
    if (drone && mapInstanceRef.current) {
      mapInstanceRef.current.panTo([drone.latitude, drone.longitude], { animate: true });
    }
  };

  const normalizedLogs = Array.isArray(packet?.logs)
    ? packet.logs.map((item) => {
        if (typeof item === "string") {
          return { level: "INFO", raw: item };
        }
        return {
          level: String(item?.level || "INFO"),
          raw: String(item?.raw || item?.message || ""),
        };
      })
    : [];

  const trimmedQuery = logQuery.trim().toLowerCase();
  const filteredLogs = normalizedLogs.filter((log) => {
    const levelMatch =
      logFilter === "ALL"
        ? true
        : logFilter === "WARN_ALERT"
        ? ["WARN", "ALERT", "ERROR"].includes(log.level)
        : log.level === logFilter;

    if (!levelMatch) return false;
    if (!trimmedQuery) return true;
    return log.raw.toLowerCase().includes(trimmedQuery);
  });

  const downloadLogs = () => {
    const lines = normalizedLogs.map((l) => l.raw).join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aerotrack-logs-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeDrone = packet?.drones?.[selectedUav];
  const currentMode = activeDrone?.mode || "PATROL";

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.85fr 1.15fr",
        gridTemplateRows: "1fr 235px",
        height: "100vh",
        backgroundColor: "#0d1117",
        color: "#e6edf3",
        fontFamily: "Consolas, monospace",
        gap: "8px",
        padding: "8px",
        boxSizing: "border-box",
      }}
    >
      <div
        ref={mapContainerRef}
        style={{
          border: "1px solid #30363d",
          borderRadius: "6px",
          overflow: "hidden",
        }}
      />

      <div
        style={{
          backgroundColor: "#161b22",
          border: "1px solid #30363d",
          borderRadius: "6px",
          padding: "12px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "8px",
          overflowY: "auto",
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px",
              gap: "6px",
            }}
          >
            <span
              style={{
                fontWeight: "bold",
                color: "#58a6ff",
                fontSize: "12px",
                whiteSpace: "nowrap",
              }}
            >
              AEROTRACK C2 PANEL
            </span>
            <div style={{ display: "flex", gap: "4px", alignItems: "center", flexShrink: 0 }}>
              <button
                onClick={() => setFollowMap((prev) => !prev)}
                title="Seçili İHA hareket ettikçe haritanın otomatik kaymasını aç/kapat"
                style={{
                  padding: "2px 6px",
                  borderRadius: "4px",
                  fontSize: "10px",
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  backgroundColor: followMap ? "#1f6feb22" : "#21262d",
                  color: followMap ? "#79c0ff" : "#8b949e",
                  border: `1px solid ${followMap ? "#388bfd" : "#30363d"}`,
                }}
              >
                TAKİP:{followMap ? "AÇIK" : "KAPALI"}
              </button>
              <span
                style={{
                  padding: "2px 7px",
                  borderRadius: "4px",
                  fontSize: "10px",
                  whiteSpace: "nowrap",
                  backgroundColor: connState === "CONNECTED" ? "#1f6feb33" : "#f8514933",
                  color: connState === "CONNECTED" ? "#58a6ff" : "#ff7b72",
                  border: `1px solid ${connState === "CONNECTED" ? "#58a6ff" : "#ff7b72"}`,
                }}
              >
                {connState}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px", marginBottom: "10px" }}>
            {Object.keys(UAV_COLORS).map((uavId) => (
              <button
                key={uavId}
                onClick={() => handleSelectUav(uavId)}
                style={{
                  flex: 1,
                  padding: "6px 4px",
                  fontSize: "11px",
                  cursor: "pointer",
                  borderRadius: "4px",
                  backgroundColor: selectedUav === uavId ? "#238636" : "#0d1117",
                  color: "#e6edf3",
                  border: `1px solid ${selectedUav === uavId ? "#3fb950" : "#30363d"}`,
                }}
              >
                {uavId.replace("BAYKAR-", "")}
              </button>
            ))}
          </div>

          {activeDrone ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "6px",
                  fontSize: "12px",
                }}
              >
                <div style={{ background: "#0d1117", padding: "7px", borderRadius: "4px" }}>
                  <div style={{ color: "#8b949e", fontSize: "10px" }}>KOORDİNAT</div>
                  <div>
                    {activeDrone.latitude}, {activeDrone.longitude}
                  </div>
                </div>
                <div style={{ background: "#0d1117", padding: "7px", borderRadius: "4px" }}>
                  <div style={{ color: "#8b949e", fontSize: "10px" }}>İRTİFA / YÖN</div>
                  <div>
                    {activeDrone.altitude_m} m | {activeDrone.heading}°
                  </div>
                </div>
                <div style={{ background: "#0d1117", padding: "7px", borderRadius: "4px" }}>
                  <div style={{ color: "#8b949e", fontSize: "10px" }}>HIZ / MOD</div>
                  <div>
                    {activeDrone.speed_kmh} km/h | {activeDrone.mode}
                  </div>
                </div>
                <div
                  style={{
                    background: "#0d1117",
                    padding: "7px",
                    borderRadius: "4px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <div>
                    <div style={{ color: "#8b949e", fontSize: "10px" }}>BATARYA / RSSI</div>
                    <div style={{ color: activeDrone.battery_pct < 25 ? "#ff7b72" : "#e6edf3" }}>
                      %{activeDrone.battery_pct} | {activeDrone.signal_dbm} dBm
                    </div>
                  </div>
                  <button
                    onClick={() => sendCommand({ action: "CHARGE", drone_id: selectedUav })}
                    title="Seçili İHA bataryasını %100 yap"
                    style={{
                      padding: "3px 6px",
                      fontSize: "10px",
                      cursor: "pointer",
                      borderRadius: "3px",
                      backgroundColor: "#21262d",
                      color: "#7ee787",
                      border: "1px solid #30363d",
                    }}
                  >
                    ŞARJ
                  </button>
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "4px",
                    marginBottom: "4px",
                  }}
                >
                  <button
                    onClick={() => setChartMetric("ALT")}
                    style={{
                      padding: "2px 6px",
                      fontSize: "10px",
                      cursor: "pointer",
                      borderRadius: "3px",
                      backgroundColor: chartMetric === "ALT" ? "#1f6feb" : "#0d1117",
                      color: "#e6edf3",
                      border: "1px solid #30363d",
                    }}
                  >
                    İRTİFA
                  </button>
                  <button
                    onClick={() => setChartMetric("RSSI")}
                    style={{
                      padding: "2px 6px",
                      fontSize: "10px",
                      cursor: "pointer",
                      borderRadius: "3px",
                      backgroundColor: chartMetric === "RSSI" ? "#1f6feb" : "#0d1117",
                      color: "#e6edf3",
                      border: "1px solid #30363d",
                    }}
                  >
                    RSSI
                  </button>
                </div>

                {chartMetric === "ALT" ? (
                  <MetricSparkline
                    values={altHistory[selectedUav] || []}
                    color={UAV_COLORS[selectedUav] || "#58a6ff"}
                    title="İRTİFA TRENDİ"
                    unit="m"
                  />
                ) : (
                  <MetricSparkline
                    values={rssiHistory[selectedUav] || []}
                    color="#d2a8ff"
                    title="SİNYAL (RSSI) TRENDİ"
                    unit="dBm"
                  />
                )}
              </div>
            </div>
          ) : (
            <div style={{ color: "#8b949e", fontSize: "12px" }}>Telemetri bekleniyor...</div>
          )}
        </div>

        <div
          style={{
            borderTop: "1px solid #30363d",
            paddingTop: "8px",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", gap: "6px" }}>
            {["PATROL", "RECON", "RELAY"].map((m) => {
              const isActiveMode = currentMode === m;
              return (
                <button
                  key={m}
                  onClick={() => sendCommand({ action: "SET_MODE", drone_id: selectedUav, mode: m })}
                  style={{
                    flex: 1,
                    padding: "5px",
                    fontSize: "11px",
                    fontWeight: isActiveMode ? "bold" : "normal",
                    cursor: "pointer",
                    borderRadius: "4px",
                    backgroundColor: isActiveMode ? "#1f6feb" : "#21262d",
                    color: isActiveMode ? "#ffffff" : "#e6edf3",
                    border: `1px solid ${isActiveMode ? "#58a6ff" : "#30363d"}`,
                  }}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: "6px" }}>
            <input
              type="text"
              value={testHost}
              onChange={(e) => setTestHost(e.target.value)}
              placeholder="Host/DNS"
              style={{
                flex: 1,
                padding: "5px 6px",
                backgroundColor: "#0d1117",
                color: "#e6edf3",
                border: "1px solid #30363d",
                borderRadius: "4px",
                fontSize: "11px",
              }}
            />
            <input
              type="number"
              value={testPort}
              onChange={(e) => setTestPort(e.target.value)}
              placeholder="Port"
              style={{
                width: "66px",
                padding: "5px 6px",
                backgroundColor: "#0d1117",
                color: "#e6edf3",
                border: "1px solid #30363d",
                borderRadius: "4px",
                fontSize: "11px",
              }}
            />
            <button
              onClick={() =>
                sendCommand({ action: "DNS_CHECK", host: testHost, port: Number(testPort) })
              }
              style={{
                padding: "5px 8px",
                fontSize: "11px",
                cursor: "pointer",
                borderRadius: "4px",
                backgroundColor: "#1f6feb",
                color: "#ffffff",
                border: "none",
              }}
            >
              DNS+TCP
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          gridColumn: "1 / -1",
          backgroundColor: "#010409",
          border: "1px solid #30363d",
          borderRadius: "6px",
          padding: "10px 12px",
          overflowY: "auto",
          fontSize: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "6px",
            flexWrap: "wrap",
            gap: "6px",
          }}
        >
          <span style={{ color: "#8b949e", fontWeight: "bold" }}>
            [AĞ, DNS, SOCKET &amp; TELEMETRİ LOG TERMİNALİ] — GW:{" "}
            {packet?.gateway_ip || "192.168.1.50"} | PORT: {packet?.port || 8000}
          </span>
          <div style={{ display: "flex", gap: "4px", alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="text"
              value={logQuery}
              onChange={(e) => setLogQuery(e.target.value)}
              placeholder="Log ara (UAV-02, DNS...)"
              style={{
                padding: "2px 6px",
                fontSize: "10px",
                width: "135px",
                backgroundColor: "#0d1117",
                color: "#e6edf3",
                border: "1px solid #30363d",
                borderRadius: "3px",
              }}
            />
            {[
              { id: "ALL", label: "ALL" },
              { id: "INFO", label: "INFO" },
              { id: "WARN_ALERT", label: "WARN/ALERT" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setLogFilter(f.id)}
                style={{
                  padding: "2px 7px",
                  fontSize: "10px",
                  cursor: "pointer",
                  borderRadius: "3px",
                  backgroundColor: logFilter === f.id ? "#30363d" : "#0d1117",
                  color: "#e6edf3",
                  border: "1px solid #30363d",
                }}
              >
                {f.label}
              </button>
            ))}
            <button
              onClick={downloadLogs}
              style={{
                padding: "2px 7px",
                fontSize: "10px",
                cursor: "pointer",
                borderRadius: "3px",
                backgroundColor: "#238636",
                color: "#ffffff",
                border: "none",
              }}
            >
              .LOG İndir
            </button>
            <button
              onClick={() => sendCommand({ action: "CLEAR_LOGS" })}
              style={{
                padding: "2px 7px",
                fontSize: "10px",
                cursor: "pointer",
                borderRadius: "3px",
                backgroundColor: "#21262d",
                color: "#e6edf3",
                border: "1px solid #30363d",
              }}
            >
              Temizle
            </button>
          </div>
        </div>

        {filteredLogs.length ? (
          filteredLogs.map((log, idx) => {
            const isDanger = ["ALERT", "ERROR", "WARN"].includes(log.level);
            return (
              <div
                key={idx}
                style={{
                  color: isDanger ? "#ff7b72" : "#7ee787",
                  lineHeight: "1.45",
                }}
              >
                {log.raw}
              </div>
            );
          })
        ) : (
          <div style={{ color: "#8b949e" }}>Seçili filtreye uygun log kaydı yok.</div>
        )}
      </div>
    </div>
  );
}