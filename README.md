# Sentinelle Baltique

Surveillance des navires qui passent près des câbles sous-marins de la mer Baltique.

Le système reçoit les positions des navires en direct, repère les comportements
suspects (par exemple un navire très lent juste au-dessus d'un câble), leur donne
un score de risque, fait enquêter des agents IA locaux et affiche le tout sur une
carte 2D ou un globe 3D.

> **Un humain décide toujours.** Le système propose, il ne sanctionne rien.
> L'envoi d'alertes vers l'extérieur est **simulé**.

## Pourquoi ce projet

Plusieurs câbles et gazoducs de la Baltique ont été endommagés ces dernières
années, souvent par des ancres traînées par des navires. Repérer tôt un
comportement anormal près d'un câble permet de prévenir les opérateurs.

## Comment ça marche (vue d'ensemble)

```
 Navires (AIS)          Câbles (EMODnet, OpenStreetMap)
      │                       │
      ▼                       ▼
 Réception MQTT ──► Kafka ──► Règles + Spark ──► PostGIS
                                   │                │
                                   ▼                ▼
                         Score de risque      Globe 3D (CesiumJS)
                                   │
                                   ▼
                     Agents IA locaux (Ollama) ──► Rapport ──► Humain
```

## Sources de données

| Donnée | Source | Accès | Licence |
|---|---|---|---|
| Positions des navires (AIS) | [Digitraffic](https://www.digitraffic.fi/en/marine-traffic/) (Fintraffic, Finlande) | MQTT sur websocket, `wss://meri.digitraffic.fi:443/mqtt`, topic `vessels-v2/+/location` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Navires du sud de la Baltique | [Open Waters AIS](https://openwaters.io/ais/) (récepteurs de bénévoles) | Flux web continu, `https://ais.openwaters.io/v1/stream` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), service gratuit pour un usage non commercial |
| Câbles et gazoducs | [EMODnet Human Activities](https://emodnet.ec.europa.eu/en/human-activities) | Service WFS : couches `bshcontiscables`, `pcablesbshcontis`, `pipelines` (gaz, pétrole, et longues conduites au contenu non précisé) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Câbles électriques et télécoms | [OpenStreetMap](https://www.openstreetmap.org/copyright) | API Overpass, `python -m sentinelle.osm` | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Câbles des îles estoniennes | [Registres officiels estoniens](https://gsavalik.envir.ee/geoserver/web/) (TTJA, Maa- ja Ruumiamet) | Service WFS, `python -m sentinelle.estonie` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Côtes et frontières | [Natural Earth](https://www.naturalearthdata.com/), via le paquet `world-atlas` | Livré avec la page web | Domaine public |
| Images radar (bonus) | xView3, Sentinel-1 (Copernicus) | Fichiers, pas en temps réel | à vérifier avant usage |

Chaque licence est vérifiée dans la documentation officielle **avant** d'écrire
le code qui utilise la donnée, et l'attribution demandée est ajoutée ici.

**Attributions**
- Positions des navires : « Source: Fintraffic / digitraffic.fi, license CC 4.0 BY ».
  Les positions sont filtrées (zone Baltique, vitesse connue) avant usage.
- Navires du sud : « Open Waters AIS (https://openwaters.io/ais/) ».
- Câbles et gazoducs : « This data was downloaded from the EMODnet Portal
  (https://emodnet.ec.europa.eu/en/). The data originator is Cogea Srl. »
- Câbles électriques et télécoms : © les contributeurs d'OpenStreetMap, licence ODbL.
  Une base de données tirée de ces tracés, si elle est publiée, doit garder cette licence.
- Câbles estoniens : Kliimaministeerium, TTJA et Maa- ja Ruumiamet. Pour la fibre optique,
  le registre donne les permis accordés : un câble peut ne pas être encore posé.
- Affichage : symboles militaires OTAN (APP-6) dessinés par
  [milsymbol](https://github.com/spatialillusions/milsymbol) (MIT), police
  [B612](https://b612-font.com/) d'Airbus (OFL). Un navire en alerte porte le symbole
  « navire marchand, identité inconnue », jamais « hostile ».

EMODnet ne donne en Baltique que les câbles des eaux allemandes. OpenStreetMap ajoute
les autres (Estlink, NordBalt, SwePol, C-Lion1...). Il est rempli par des bénévoles :
un câble peut encore manquer ou être mal placé, et les petits tronçons isolés sans
nom (moins de 5 km, ou 20 km si le type est inconnu) sont ignorés. Certaines lignes s'arrêtent en mer à une éolienne ;
d'autres, comme SE-D 4 ou DK-G 3, parce que la suite n'est dans aucune source ouverte
trouvée. Un navire peut donc passer sur un câble absent de la carte sans
déclencher d'alerte.

## Limites connues de la règle

Au sud, seuls les navires captés par des bénévoles sont visibles, surtout près des
côtes : une zone vide sur la carte ne veut pas dire qu'il n'y a aucun navire.

Un navire à l'ancre ou à quai près d'un gazoduc est lent et proche : il déclenche
une alerte même s'il est innocent. Une alerte est donc une question posée à un
humain, pas une accusation.

Certains tracés EMODnet sont schématiques (Nord Stream 2 est presque droit dans le
golfe de Finlande) : la distance affichée y est approximative.

## Avancement

| # | Étape | État |
|---|---|---|
| 1 | Structure et README | fait |
| 2 | PostGIS avec Docker | fait |
| 3 | Chargement des câbles | fait |
| 4 | Réception des positions AIS | fait |
| 5 | Envoi dans Kafka | fait |
| 6 | Alerte : navire lent près d'un câble | fait |
| 7 | Tests des règles | fait |
| 8 | Globe 3D simple | fait |
| 9 | Nettoyage avec Spark | à faire |
| 10 | Détection d'anomalies + MLflow | à faire |
| 11 | Agents : enquêteur, contradicteur, rédacteur | à faire |
| 12 | API, Airflow, surveillance, mise en ligne | à faire |

## Démarrer

Prérequis : Git, Docker Desktop, Python 3.12, Node 24.

```powershell
copy .env.example .env      # puis choisir un vrai mot de passe dans .env
docker compose up -d --wait # lance PostGIS et Kafka
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m sentinelle.cables # câbles et gazoducs d'EMODnet
python -m sentinelle.osm    # puis les câbles d'OpenStreetMap
python -m sentinelle.estonie # et ceux des registres estoniens
python -m sentinelle.ais --seconds 30  # affiche les positions AIS en direct
python -m sentinelle.producer          # navires du nord vers Kafka
python -m sentinelle.producer --source sud  # navires du sud (autre terminal)
python -m sentinelle.alerts            # dans un autre terminal : crée les alertes
python -m pytest            # lance les tests
```

Pour voir la carte (2D, ou globe 3D au choix), puis ouvrir http://localhost:5173 :

```powershell
python -m sentinelle.export # écrit les câbles et alertes pour la page web
cd web
npm install
npm run dev
```

Le fichier `.env` contient les mots de passe : il n'est jamais envoyé sur
GitHub (voir `.gitignore`).
