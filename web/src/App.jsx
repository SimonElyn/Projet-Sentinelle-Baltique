import { Earth, ShipWheel, TriangleAlert, Waves } from "lucide-react";
import { useEffect, useState } from "react";
import Globe from "./Globe.jsx";

const VIEW_BUTTONS = [["planet", "Planète", Earth], ["baltic", "Mer Baltique", Waves]];
const KINDS = { telecom: "câble télécom", power: "câble électrique", pipeline: "gazoduc", unknown: "câble de type inconnu" };

async function loadGeojson(name) {
  const response = await fetch(`/data/${name}.geojson`);
  if (!response.ok) throw new Error(`${name} : erreur ${response.status}`);
  return response.json();
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState("planet");

  useEffect(() => {
    Promise.all([loadGeojson("cables"), loadGeojson("alerts")])
      .then(([cables, alerts]) => setData({ cables, alerts }))
      .catch(setError);
  }, []);

  if (error) {
    return <p className="message">Données introuvables. Lance d'abord : python -m sentinelle.export</p>;
  }
  if (!data) return <p className="message">Chargement…</p>;

  return (
    <>
      <Globe cables={data.cables} alerts={data.alerts} selected={selected} onSelect={setSelected} view={view} />
      <aside>
        <h1>Sentinelle Baltique</h1>
        <p>Une alerte est une question posée à un humain, pas une accusation.</p>
        <nav>
          {VIEW_BUTTONS.map(([key, label, Icon]) => (
            <button key={key} aria-pressed={!selected && view === key}
              onClick={() => { setSelected(null); setView(key); }}>
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </nav>
        <ul className="legend">
          {Object.entries(KINDS).map(([kind, label]) => <li key={kind} className={kind}>{label}</li>)}
        </ul>
        <h2><TriangleAlert size={18} aria-hidden /> {data.alerts.features.length} alertes</h2>
        <ul className="alerts">
          {data.alerts.features.map((alert) => {
            const p = alert.properties;
            return (
              <li key={p.id}>
                <button aria-pressed={selected?.properties.id === p.id} onClick={() => setSelected(alert)}>
                  <strong><ShipWheel size={15} aria-hidden /> {p.mmsi}</strong>
                  <span>risque {Math.round(p.score * 100)} %</span>
                  <meter value={p.score} aria-hidden />
                  <small>
                    {p.sog} nœud, à {p.distance_m} m : {KINDS[p.cable_kind]} {p.cable_name ?? "sans nom"}
                    <br />
                    {new Date(p.seen_at).toLocaleString("fr-FR")}
                  </small>
                </button>
              </li>
            );
          })}
        </ul>
        <footer>
          Navires : Fintraffic / digitraffic.fi, CC BY 4.0, et <a href="https://openwaters.io/ais/">Open Waters AIS</a>. Câbles : EMODnet, Cogea Srl, CC BY 4.0.{" "}
          <a href="https://www.openstreetmap.org/copyright">© les contributeurs d'OpenStreetMap</a>, ODbL.
          Pays : Natural Earth. Faisceau rouge : plus il est haut, plus le risque est élevé. Cadre blanc : zone surveillée.
        </footer>
      </aside>
    </>
  );
}
