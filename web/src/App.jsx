import { Earth, ShipWheel, TriangleAlert, Waves } from "lucide-react";
import { useEffect, useState } from "react";
import Globe from "./Globe.jsx";

const VIEW_BUTTONS = [["planet", "Planète", Earth], ["baltic", "Mer Baltique", Waves]];
const KINDS = { telecom: "câble télécom", power: "câble électrique", pipeline: "gazoduc", unknown: "câble de type inconnu" };
// En dessous, un navire à l'ancre bouge seulement avec les vagues.
const STOPPED_KNOTS = 0.5;

async function loadGeojson(name) {
  const response = await fetch(`/data/${name}.geojson`);
  if (!response.ok) throw new Error(`${name} : erreur ${response.status}`);
  return response.json();
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  // Un objet neuf à chaque clic : recliquer sur la même vue y ramène la caméra.
  const [view, setView] = useState({ name: "planet" });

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
            <button key={key} aria-pressed={!selected && view.name === key}
              onClick={() => { setSelected(null); setView({ name: key }); }}>
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </nav>
        <ul className="legend">
          {Object.entries(KINDS).map(([kind, label]) => <li key={kind} className={kind}>{label}</li>)}
        </ul>
        <h2><TriangleAlert size={18} aria-hidden /> {data.alerts.features.length} navires à vérifier</h2>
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
                    {p.sog < STOPPED_KNOTS ? "À l'arrêt" : `${p.sog} nœuds`}, à {p.distance_m} m d'un{" "}
                    {KINDS[p.cable_kind]} {p.cable_name && `(${p.cable_name})`}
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
          Pays : Natural Earth. Anneau rouge : plus il est rempli, plus le risque est élevé. Chiffre : navires regroupés, clique pour zoomer. Cadre en pointillés : zone surveillée.
        </footer>
      </aside>
    </>
  );
}
