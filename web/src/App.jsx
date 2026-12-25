import { useEffect, useState } from "react";
import { formatPosition, formatTime } from "./format.js";
import Globe from "./Globe.jsx";
import { shipSymbol } from "./ships.js";

const VIEWS = { flat: "Carte 2D", globe: "Globe 3D" };
const KINDS = { telecom: "Câble télécom", power: "Câble électrique", pipeline: "Gazoduc", unknown: "Type inconnu" };
// En dessous, un navire à l'ancre bouge seulement avec les vagues.
const STOPPED_KNOTS = 0.5;

async function loadGeojson(name) {
  const response = await fetch(`/data/${name}.geojson`);
  if (!response.ok) throw new Error(`${name} : erreur ${response.status}`);
  return response.json();
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <output>{formatTime(now)}</output>;
}

function ContactSheet({ alert, onClose }) {
  const p = alert.properties;
  return (
    <section className="sheet">
      <header>
        <span dangerouslySetInnerHTML={{ __html: shipSymbol(26).asSVG() }} />
        <h2>MMSI {p.mmsi}</h2>
        <button onClick={onClose}>Fermer</button>
      </header>
      <dl>
        <dt>Risque</dt><dd>{Math.round(p.score * 100)} %</dd>
        <dt>Position</dt><dd>{formatPosition(alert.geometry.coordinates)}</dd>
        <dt>Vitesse</dt><dd>{p.sog} nœud{p.sog >= 2 && "s"}{p.sog < STOPPED_KNOTS && " (à l'arrêt)"}</dd>
        <dt>Ouvrage</dt><dd>{KINDS[p.cable_kind]}{p.cable_name && `, ${p.cable_name}`}</dd>
        <dt>Distance</dt><dd>{p.distance_m} m</dd>
        <dt>Relevé</dt><dd>{formatTime(p.seen_at)}</dd>
      </dl>
      <p>À vérifier par un humain. Une alerte n'est pas une accusation.</p>
    </section>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  // Un objet neuf à chaque clic : recliquer sur la même vue y ramène la caméra.
  const [view, setView] = useState({ name: "flat" });

  useEffect(() => {
    Promise.all([loadGeojson("cables"), loadGeojson("alerts")])
      .then(([cables, alerts]) => setData({ cables, alerts }))
      .catch(setError);
  }, []);

  if (error) {
    return <p className="message">Données introuvables. Lance d'abord : python -m sentinelle.export</p>;
  }
  if (!data) return <p className="message">Chargement…</p>;

  const alerts = data.alerts.features;
  const lastSeen = Math.max(...alerts.map((alert) => new Date(alert.properties.seen_at)));
  const count = (kind) => data.cables.features.filter((cable) => cable.properties.kind === kind).length;

  return (
    <>
      <header className="bar">
        <h1>Sentinelle Baltique</h1>
        <nav>
          {Object.entries(VIEWS).map(([name, label]) => (
            <button key={name} aria-pressed={view.name === name}
              onClick={() => { setSelected(null); setView({ name }); }}>
              {label}
            </button>
          ))}
        </nav>
        {alerts.length > 0 && <p>Dernier relevé <output>{formatTime(lastSeen)}</output></p>}
        <p>Heure UTC <Clock /></p>
      </header>
      <Globe cables={data.cables} alerts={data.alerts} selected={selected} onSelect={setSelected} view={view} />
      <aside>
        {selected && <ContactSheet alert={selected} onClose={() => { setSelected(null); setView({ ...view }); }} />}
        <section className="contacts">
          <h2>Navires à vérifier <output>{alerts.length}</output></h2>
          <p className="columns" aria-hidden><span>MMSI</span><span>Ouvrage</span><span>Dist.</span><span>Risque</span></p>
          <ul>
            {alerts.map((alert) => {
              const p = alert.properties;
              return (
                <li key={p.id}>
                  <button aria-pressed={selected?.properties.id === p.id} onClick={() => setSelected(alert)}>
                    <span>{p.mmsi}</span>
                    <span className={p.cable_kind}>{KINDS[p.cable_kind]}</span>
                    <span>{p.distance_m} m</span>
                    <span>{Math.round(p.score * 100)} %</span>
                    <meter value={p.score} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2>Ouvrages surveillés <output>{data.cables.features.length}</output></h2>
          <ul className="legend">
            {Object.entries(KINDS).map(([kind, label]) => (
              <li key={kind} className={kind}><span>{label}</span><output>{count(kind)}</output></li>
            ))}
          </ul>
        </section>
        <details>
          <summary>Sources et licences</summary>
          <p>
            Navires : Fintraffic / digitraffic.fi, CC BY 4.0, et <a href="https://openwaters.io/ais/">Open Waters AIS</a>.
            Câbles : EMODnet, Cogea Srl, CC BY 4.0 ; ministère du Climat, TTJA et Maa- ja Ruumiamet (Estonie), CC BY 4.0.{" "}
            Pays : Natural Earth.
          </p>
        </details>
        <p className="credit"><a href="https://www.openstreetmap.org/copyright">© les contributeurs d'OpenStreetMap</a>, ODbL</p>
      </aside>
    </>
  );
}
