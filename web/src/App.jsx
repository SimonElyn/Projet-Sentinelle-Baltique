import { useEffect, useState } from "react";
import Globe from "./Globe.jsx";

const KINDS = { telecom: "câble télécom", power: "câble électrique", pipeline: "gazoduc" };

async function loadGeojson(name) {
  const response = await fetch(`/data/${name}.geojson`);
  if (!response.ok) throw new Error(`${name} : erreur ${response.status}`);
  return response.json();
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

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
      <Globe cables={data.cables} alerts={data.alerts} selected={selected} onSelect={setSelected} />
      <aside>
        <h1>Sentinelle Baltique</h1>
        <p>Une alerte est une question posée à un humain, pas une accusation.</p>
        <h2>{data.alerts.features.length} alertes</h2>
        <ul>
          {data.alerts.features.map((alert) => {
            const p = alert.properties;
            return (
              <li key={p.id}>
                <button aria-pressed={selected?.properties.id === p.id} onClick={() => setSelected(alert)}>
                  <strong>Navire {p.mmsi}</strong>
                  <span>risque {Math.round(p.score * 100)} %</span>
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
          Navires : Fintraffic / digitraffic.fi, CC BY 4.0. Câbles : EMODnet, Cogea Srl, CC BY 4.0.
          Fond : Natural Earth.
        </footer>
      </aside>
    </>
  );
}
