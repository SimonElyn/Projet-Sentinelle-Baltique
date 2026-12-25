# Projet : Sentinelle Baltique

## Étape en cours
**Étape 2 — PostGIS avec Docker** (bloquée tant que Docker Desktop n'est pas installé)

Historique :
- [x] 1. Structure et README (2026-12-25)
- [ ] 2. PostGIS avec Docker
- [ ] 3. Chargement des câbles
- [ ] 4. Réception des positions AIS
- [ ] 5. Envoi dans Kafka
- [ ] 6. Alerte : navire lent près d'un câble
- [ ] 7. Tests des règles
- [ ] 8. Globe 3D simple
- [ ] 9. Nettoyage avec Spark
- [ ] 10. Détection d'anomalies + MLflow
- [ ] 11. Agents : enquêteur, contradicteur, rédacteur
- [ ] 12. API, Airflow, surveillance, mise en ligne

## Machine de l'utilisateur (vérifiée le 2026-12-25)
- Windows 11 Famille, AMD Ryzen 5 4500U (6 cœurs)
- RAM : 7,4 Go (très juste) — GPU intégré AMD Radeon, pas de NVIDIA
- Disque C : ~21 Go libres
- Git 2.39, Python 3.12, Node 24, Java 17, Ollama 0.40 (aucun modèle), WSL2 + Ubuntu
- Docker : ABSENT (à installer à l'étape 2)
- Modèle conseillé : qwen3.5:4b (le 9b ne tient pas en mémoire)
- Conséquence : ne jamais lancer tous les services en même temps.

## Qui je suis
Je veux devenir data / AI engineer. Je parle français.
Explique simplement, sans jargon non expliqué.

## Le projet
Surveiller les navires près des câbles sous-marins de
la Baltique, leur donner un score de risque, faire
enquêter des agents IA et afficher tout sur un globe 3D.
Un humain décide toujours. L'envoi d'alertes est simulé.

## Données
- AIS en direct : Digitraffic (Finlande), MQTT sur
  websocket wss://meri.digitraffic.fi:443/mqtt,
  topics vessels-v2/# (sog, cog, lat, lon)
- Câbles : EMODnet
- Satellite radar (bonus, pas en temps réel) : xView3,
  Sentinel-1
Vérifie la documentation et les licences avant de coder.

## Outils
Docker, PostgreSQL + PostGIS, Kafka, Spark Structured
Streaming, dbt, scikit-learn (Isolation Forest), MLflow,
LangGraph, Ollama, pgvector, Langfuse, FastAPI,
React + CesiumJS, Airflow, GitHub Actions, Grafana.
Ajoute-les seulement au moment où on en a besoin.

## Agents : Ollama en local
- LangGraph + langchain-ollama, aucune API d'IA payante.
- Vérifie ma RAM et mon GPU, puis propose le modèle
  (qwen3.5:4b ou qwen3.5:9b), avec appel d'outils.
- Nom du modèle configurable dans .env.
- Embeddings (pgvector) en local aussi.
- Teste les agents sur des cas connus, mesure les
  réponses inventées et le temps de réponse.
- Les agents tournent seulement sur les alertes.
- En ligne sans GPU : agents gardés sur mon ordi, ou
  rapports pré-générés clairement indiqués.

## Comment travailler avec moi (mode quotidien, décidé le 2026-12-25)
- Claude réalise tout le projet, étape par étape, dans l'ordre.
- Une tâche programmée tourne une fois par jour, à une heure
  au hasard entre 9 h et 21 h. Si l'ordi est éteint, on décale
  au lendemain.
- Chaque jour : avancer une partie de l'étape en cours, lancer
  le code et les tests, puis commit + push sur
  https://github.com/SimonElyn/Projet-Sentinelle-Baltique (branche main).
- Jamais de code cassé poussé : si ça bloque, pas de push,
  et le PDF du jour explique le blocage.
- Commits à la vraie date, jamais antidatés, avec la ligne
  Co-Authored-By: Claude.
- Chaque jour, un PDF dans rapports/AAAA-MM-JJ.pdf (dossier ignoré
  par Git, jamais poussé) : à quoi sert l'étape, le code expliqué
  bloc par bloc comme un cours, ce qui reste, une question de
  révision. Outil : python rapports/outil/faire_pdf.py.
- Explique simplement, sans jargon non expliqué.
- Mots de passe dans .env, jamais sur GitHub.
- Ce dont seul l'utilisateur est capable (installer Docker,
  se connecter à un site, accepter une licence) : le noter
  en tête du PDF et attendre.
- Enregistre cette fiche dans CLAUDE.md et notes-y
  l'étape en cours.

## Règles de code
- Code simple et lisible : la solution la plus courte
  qui reste claire.
- Fais uniquement l'étape en cours. Rien « au cas où ».
- Un fichier = un rôle. Fonctions courtes, noms clairs.
- Pas d'abstraction avant qu'elle serve deux fois.
- Réutilise l'existant avant d'écrire du nouveau.
- Demande avant d'ajouter une dépendance ou un service.
- Commentaires : seulement pour expliquer « pourquoi ».
- Type hints, gestion des erreurs utile, logs sobres.
- Un test pour chaque règle importante.
- Lance le code et les tests avant de dire que ça marche.
- Aucun secret dans le code.

## Économie
- Machine : filtre les données tôt, limite la mémoire
  des conteneurs, n'allume que les services utiles.
- IA : un appel au modèle seulement sur une alerte.
- Toi : lis seulement les fichiers nécessaires, modifie
  sans tout réécrire, réponds court.
- Les explications restent complètes, mais sans
  répétition.

## Avant chaque commit
Relis le diff, supprime le superflu et dis-moi ce qui
pourrait encore être simplifié.
