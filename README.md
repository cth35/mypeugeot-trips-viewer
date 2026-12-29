# Trajets — Tableau de bord Peugeot

Application self-hosted pour visualiser l'historique de trajets exporté depuis MyPeugeot (ou toute app connectée PSA/Stellantis au même format JSON) : import de fichier, statistiques par jour/semaine/mois/année, carte avec tracé estimé, trajets récurrents, records, et carte de chaleur des zones parcourues.

![Stack](https://img.shields.io/badge/backend-FastAPI%20%2B%20SQLite-009688) ![Stack](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB) ![Docker](https://img.shields.io/badge/deploy-docker%20compose-2496ED)

## Partage Android depuis MyPeugeot

[Configurer Caddy, installer le certificat et partager depuis MyPeugeot](#caddy-et-partage-android) · [Sauvegarde et mise à jour](INSTALLATION-PWA.md) · [English instructions](INSTALLATION-PWA.md#android-sharing)

Installez **Peugeot Trips** dans Chrome Android sur une origine HTTPS de confiance. Dans MyPeugeot, choisissez **Données de conduite → Exporter → Peugeot Trips**. Le serveur importe le fichier partagé et le tableau de bord affiche les nouveaux trajets et les doublons. L’import manuel reste disponible en HTTP.

**Réseau privé uniquement.** L’API ne demande pas d’authentification, y compris pour effacer les données. Ne publiez pas le serveur sur Internet.

## Nouveautés de la v2.1

- **Accueil** — choisissez le mois précédent ou le même mois de l’année précédente. Pour le mois en cours, les variations se limitent aux jours communs déjà écoulés, jour courant inclus. Les totaux restent ceux du mois affiché. Une référence absente ou nulle donne un tiret.
- **Trajets → Activité** — sélectionnez une année et un indicateur (distance, nombre de trajets, durée ou coût). Sur petit écran, choisissez un mois pour voir ses jours. Sélectionnez une date puis un trajet pour accéder à la carte. Comme les statistiques, les jours correspondent au début du trajet en UTC.
- **Carburant** — sélectionnez un véhicule si nécessaire, puis indiquez la capacité du réservoir en litres. Choisissez un mois. Les relevés proviennent du champ `fuelLevel` des exports et sont interprétés comme des pourcentages. Réimportez un export récent si les anciens trajets ne contiennent pas encore la jauge.

Une hausse d’au moins **10 points** entre deux relevés connus indique un plein probable, attribué au trajet du second relevé. La hausse nette multipliée par la capacité et divisée par 100 donne un volume approximatif. La consommation entre relevés, les arrondis et les trajets manquants influencent le résultat. Le prix au litre enregistré pour le second trajet sert à estimer le montant. Si un prix manque, le total des dépenses reste indisponible. Les dépenses estimées à la pompe peuvent donc différer du coût du carburant consommé sur l’accueil.

**Exclure** et **Restaurer** permettent de corriger les faux positifs sans modifier les trajets. La distance additionne les kilomètres importés depuis le précédent plein retenu, y compris si celui-ci appartient à un autre mois. La capacité et les exclusions sont partagées entre appareils, conservées dans SQLite et supprimées lors de l’effacement complet des données.

### Mise à jour depuis la v2.0.x

Sauvegardez la base comme indiqué ci-dessous. Conservez le nom du projet Compose, les fichiers de configuration et les volumes. Une fois la v2.1 intégrée à `main`, depuis le dossier du dépôt avec les options Compose habituelles (y compris Caddy si utilisé), lancez les commandes suivantes.

```bash
git pull --ff-only
docker compose up -d --build --force-recreate
```

Le backend crée automatiquement deux tables supplémentaires au démarrage. Aucun réimport obligatoire. L’adresse de la PWA et sa cible de partage restent identiques.

## Nouveautés de la v2.0

L’accueil affiche les données du dernier trajet importé, le bilan du mois et les trois derniers imports. Les indicateurs ne sont pas transmis en direct par le véhicule. Un tiret indique une valeur absente. Les résultats statistiques sont mis en cache dans le processus du serveur et recalculés après import ou suppression. Conservez un seul processus Uvicorn.

![Accueil sur ordinateur avec des données de démonstration](docs/pc.jpg)

[Aperçu mobile](docs/mobile.jpg) · [Historique des versions](CHANGELOG.md)

## Mise à jour depuis la v1.0

Conservez le répertoire, le nom du projet Compose, le fichier `.env`, les ports et les volumes existants. Si vous utilisiez `-p`, reprenez ce même nom à chaque commande. Un autre projet peut ouvrir une base vide. N’utilisez pas `down -v`.

Avant de changer de version, attendez la fin des imports et sauvegardez la base. Depuis le répertoire de la v1, sur le Raspberry Pi, avec le service backend en fonctionnement, exécutez les commandes suivantes. Pour Caddy, reprenez vos options Compose habituelles.

```bash
umask 077
docker compose exec -T backend python -c 'import sqlite3,os; db=sqlite3.connect(os.environ["DATABASE_PATH"]); db.backup(sqlite3.connect("/tmp/trips-backup.db"))' &&
docker compose cp backend:/tmp/trips-backup.db "../trips-v1-$(date +%Y%m%d-%H%M%S).db"
```

Vérifiez la sauvegarde et conservez-la en lieu sûr. Mettez à jour le code dans le même dossier puis reconstruisez les deux services ensemble.

```bash
docker compose up -d --build --force-recreate backend frontend
# Si Caddy est activé, utilisez à la place
docker compose -f docker-compose.yml -f compose.https.yml up -d --build --force-recreate
```

Vérifiez `/api/health`, le nombre de trajets et le partage Android. Réimportez éventuellement le dernier fichier MyPeugeot pour compléter les données manquantes. L’historique des imports commence avec la v2. Pour revenir en arrière, arrêtez la v2, conservez sa base séparément puis restaurez le code v1 et la sauvegarde v1 dans le volume initial avant de redémarrer.

## Personnalisation du véhicule

Pour une installation avec un seul véhicule, créez `frontend/.env.local` et déposez éventuellement votre photo dans `frontend/public/vehicle-local.png` (également possible en .jpg ou .webp). Sans configuration, un dessin générique est fourni.

```dotenv
VITE_VEHICLE_NAME=Peugeot 308 SW
VITE_VEHICLE_DETAILS=1.6 BlueHDi 100 · 2016
VITE_VEHICLE_IMAGE=vehicle-local.png
```

Reconstruisez avec `docker compose up -d --build --no-deps frontend`. Ces paramètres et cette image sont visibles par les visiteurs du tableau de bord. N’y placez aucun secret. Les fichiers locaux indiqués sont ignorés par Git.

## Fonctionnalités

- **Import de fichiers .myp et .json** avec barre de progression (import en tâche de fond, adapté à plusieurs années de données), déduplication automatique par identifiant de trajet.
- **Statistiques par période** : Jour / Semaine / Mois / Année, avec sélecteur de plage rapide façon Grafana (24h, 72h, 7j, 30j, 3 mois, tout).
- **KPI** : nombre de trajets, coût carburant, coût au km, consommation moyenne, distance, durée cumulée.
- **Graphiques** : distance & coût par période, évolution du prix moyen du carburant.
- **Trajets récurrents** : détection automatique des trajets répétés (même point de départ/arrivée), typiquement le trajet domicile-travail.
- **Records** : trajet le plus long, le plus cher, consommation la plus haute/basse, vitesse moyenne la plus élevée.
- **Liste de trajets filtrable** (par ville), avec tri et pagination.
- **Carte OpenStreetMap** : tracé routier estimé (OSRM) entre les points de départ/arrivée du trajet sélectionné, avec repli automatique sur un géocodage d'adresse (Nominatim) quand le GPS du trajet est manquant.
- **Carte de chaleur** de toutes les zones parcourues sur la période filtrée.
- Thème sombre, zoom carte au Ctrl+molette (pour ne pas interférer avec le défilement de la page).

## Démarrage

Pour importer manuellement depuis un navigateur, utilisez le démarrage HTTP ci-dessous. Pour partager directement depuis MyPeugeot, passez à [Caddy et partage Android](#caddy-et-partage-android). Une seule commande Compose démarrera les trois services.

```bash
docker compose up --build
```

Puis ouvrez **http://localhost:8095**.

- Frontend (Nginx + React) sur le port `8095`, proxifie `/api` vers le backend.
- Backend (FastAPI) en interne sur `8000`, persiste les données dans un volume Docker nommé (SQLite).
- Un fichier `sample-export.json` est fourni pour tester l'import immédiatement.

## Caddy et partage Android

Cette configuration permet de sélectionner **Peugeot Trips** dans le menu de partage du téléphone. Caddy reçoit les connexions HTTPS sur le port `8445` du Raspberry Pi et les transmet à Nginx. L’accès HTTP sur `8095` reste disponible. Aucun nom de domaine ni transfert de port sur la box ne sont nécessaires.

> **Réseau privé de confiance uniquement.** HTTPS chiffre le transfert mais ne contrôle pas qui peut utiliser l’API. Ne publiez aucun des deux ports sur Internet. Si le serveur contient déjà des trajets, [sauvegardez la base](INSTALLATION-PWA.md#mise-à-jour-sans-changer-de-base) et gardez le même projet Compose.

### 1. Démarrer Caddy sur le Raspberry Pi

Réservez une IP fixe au Raspberry Pi dans votre routeur. Remplacez `192.168.1.42` par cette IP dans les exemples. Depuis le répertoire contenant `docker-compose.yml`, ajoutez ou modifiez cette ligne dans `.env` sans écraser les autres réglages.

```dotenv
PI_IP=192.168.1.42
```

Démarrez les services et vérifiez que `frontend`, `backend` et `https` fonctionnent.

```sh
docker compose -f docker-compose.yml -f compose.https.yml up -d --build
docker compose -f docker-compose.yml -f compose.https.yml ps
```

Le [Caddyfile](Caddyfile) fourni utilise `tls internal` pour créer les certificats locaux et `default_sni {$PI_IP}` pour sélectionner le bon certificat lors d’un accès direct par IP. Conservez les deux options `-f` lors des mises à jour.

### 2. Récupérer le certificat de l’autorité locale

```sh
docker compose -f docker-compose.yml -f compose.https.yml cp https:/data/caddy/pki/authorities/local/root.crt ./peugeot-ca.crt
openssl x509 -in peugeot-ca.crt -noout -fingerprint -sha256
curl --cacert ./peugeot-ca.crt https://192.168.1.42:8445/api/health
```

La dernière commande doit renvoyer `{"status":"ok"}`. Si le certificat est introuvable au premier démarrage, attendez quelques secondes puis relancez la copie.

> Installer une autorité de certification étend la confiance du téléphone au-delà de cette application. Faites-le uniquement si vous contrôlez le Raspberry Pi et protégez le volume `caddy_data`. Transférez uniquement **peugeot-ca.crt** par un canal de confiance, par exemple par USB. Ne copiez jamais la clé privée. Si vous disposez déjà d’un reverse proxy HTTPS reconnu, utilisez-le à la place et passez à l’étape 4.

### 3. Installer le certificat sur Android

1. Copiez `peugeot-ca.crt` dans **Téléchargements** sur le téléphone.
2. Sur Samsung, ouvrez **Paramètres → Sécurité et confidentialité → Autres paramètres de sécurité → Installer depuis le stockage**. Les intitulés varient selon One UI. Recherchez « Certificat AC » ou « Certificat CA » si nécessaire.
3. Choisissez **Certificat AC** (autorité de certification), confirmez avec le code du téléphone et sélectionnez `peugeot-ca.crt`. Si une empreinte SHA-256 est affichée, comparez-la à celle du Raspberry Pi.
4. Connectez le téléphone au Wi-Fi local. Dans Chrome, ouvrez `https://192.168.1.42:8445/api/health`. Vérifiez la réponse sans ignorer d’alerte de certificat.

Si vous abandonnez cette configuration, retirez cette autorité de certification des paramètres du téléphone.

### 4. Installer Peugeot Trips dans Chrome

1. Ouvrez `https://192.168.1.42:8445/` sur le téléphone.
2. Dans le menu **⋮**, choisissez **Ajouter à l’écran d’accueil → Installer**. Un simple raccourci ne suffit pas pour apparaître dans les destinations de partage.
3. Attendez la fin de l’installation et ouvrez **Peugeot Trips** depuis son icône.

### 5. Envoyer un export depuis MyPeugeot

1. Gardez le téléphone connecté au réseau du Raspberry Pi.
2. Dans **MyPeugeot**, ouvrez **Paramètres → Données de conduite → Exporter**.
3. Dans le menu de partage Android, sélectionnez **Peugeot Trips**, éventuellement sous **Plus**. Ce choix envoie immédiatement le fichier `.myp` au serveur.
4. Le tableau de bord affiche la progression, puis le nombre de trajets importés et ignorés. Repartager le même export sans nouveau trajet doit donner **0 trajet importé**.

L’export reste manuel. Aucun service d’accessibilité ni seconde connexion Bluetooth ne sont nécessaires. Si le serveur est inaccessible, le transfert n’est pas mis en attente. Vérifiez le dernier import et recommencez une fois reconnecté.

### Dépannage

| Symptôme | Vérification |
|---|---|
| `address already in use` | Dans [compose.https.yml](compose.https.yml), remplacez le port hôte `8445` par un port libre, gardez le port interne `443` et relancez Compose. Adaptez ensuite les URL. |
| `Client sent an HTTP request to an HTTPS server` | Tapez explicitement `https://` devant l’adresse sur le port 8445. |
| `ERR_SSL_PROTOCOL_ERROR` | Vérifiez `PI_IP` et la présence de `default_sni {$PI_IP}` dans le bloc global du Caddyfile. Après modification, exécutez la commande ci-dessous. |
| Certificat non reconnu | Vérifiez que le certificat installé provient du volume Caddy actuel. Si ce volume a été recréé, retirez l’ancienne autorité et répétez les étapes 2 et 3. |
| Peugeot Trips absent du partage | Vérifiez que Chrome ouvre `/manifest.json` sur la même adresse HTTPS et que la PWA a été installée. Testez le partage d’un fichier `.myp` depuis **Mes fichiers**. |

```sh
docker compose -f docker-compose.yml -f compose.https.yml up -d --force-recreate --no-deps https
docker compose -f docker-compose.yml -f compose.https.yml logs --tail=30 https
```

## Utilisation

1. **Importer** un export JSON (glisser-déposer ou clic sur le bouton). Le fichier peut contenir plusieurs véhicules (VIN), chacun avec sa liste de trajets.
2. Choisir une **granularité** (Jour/Semaine/Mois/Année) ou une **plage rapide**, filtrer par véhicule et/ou dates.
3. Parcourir la **liste de trajets** (filtrable par ville) ou les panneaux **Trajets récurrents** / **Records** — cliquer sur un trajet l'affiche sur la carte.
4. Basculer entre **Trajet sélectionné** et **Carte de chaleur** au-dessus de la carte.
5. Dans **Imports**, **Effacer les données** vide la base pour repartir d'un import propre.

## Architecture

```
.
├── docker-compose.yml
├── sample-export.json
├── backend/                FastAPI + SQLAlchemy (SQLite)
│   └── app/
│       ├── main.py          point d'entrée + migration légère au démarrage
│       ├── models.py        Vehicle, Trip, GeocodeCache
│       ├── schemas.py       schémas Pydantic (API)
│       ├── query_utils.py   filtres communs, validation de coordonnées
│       ├── serializers.py   Trip -> schéma de sortie
│       └── routers/
│           ├── import_data.py   import JSON en tâche de fond (progression)
│           ├── trips.py         liste/filtre/suppression des trajets
│           ├── stats.py         agrégats, trajets récurrents, records, heatmap
│           └── geocode.py       géocodage d'adresse (Nominatim) avec cache
└── frontend/                React + Vite + Tailwind + Recharts + Leaflet
    └── src/
        ├── App.jsx
        └── components/
            ├── ImportPanel.jsx        import + barre de progression
            ├── QuickRangeSelector.jsx plage rapide façon Grafana
            ├── PeriodSelector.jsx     granularité jour/semaine/mois/année
            ├── StatsDashboard.jsx     KPI + graphiques
            ├── RecurringRoutes.jsx    trajets récurrents
            ├── RecordsPanel.jsx       records
            ├── TripList.jsx           liste filtrable, alignée en colonnes
            ├── TripMap.jsx            carte d'un trajet (OSRM + géocodage)
            ├── HeatMap.jsx            carte de chaleur
            └── CtrlScrollZoom.jsx     zoom carte au Ctrl+molette
```

## Notes techniques

### Conversion carburant

Le champ `fuelConsumption` de l'export n'est pas documenté officiellement. Vérifié empiriquement contre l'app MyPeugeot (233840 → 6.2 L/100km et 0.278 € pour un trajet de 3.80 km à 1.19 €/L) :

```
carburant consommé (L) = fuelConsumption / 1 000 000
coût du trajet (€)     = carburant consommé (L) × priceFuel
consommation (L/100km) = carburant consommé (L) / distance (km) × 100
```

### Valeurs aberrantes

Certains trajets ont une distance ou une durée négative (dates corrompues côté source, resets d'odométrie…). Ces trajets sont conservés (date, ville, coût…) mais la valeur négative devient **inconnue** plutôt que d'être devinée — elle n'entre pas dans les totaux et s'affiche comme telle dans la liste.

### Coordonnées GPS manquantes

Certains trajets ont des coordonnées à `-1, -1` (pas de fix GPS au démarrage). Si l'adresse est renseignée, l'app géocode via **Nominatim** (OpenStreetMap) et affiche un marqueur en pointillés pour signaler une position approximative. Les résultats sont mis en cache en base (table `geocode_cache`).

### Fuseau horaire

Les dates de l'export sont en UTC. L'API les renvoie avec un suffixe `Z` explicite ; le navigateur les convertit automatiquement vers l'heure locale de l'utilisateur.

### Migration de schéma

Le backend ajoute les colonnes manquantes prévues et la table des imports au démarrage. Si une ancienne base impose encore une durée non nulle, il bloque le démarrage sans supprimer les trajets. Une migration spécifique de cette ancienne contrainte est alors nécessaire.

## Limites connues

- Base SQLite mono-fichier : adapté à un usage personnel/single-user, pas à plusieurs utilisateurs concurrents en écriture.
- Liste de trajets limitée à 500 résultats par défaut (pagination simple, pas de virtualisation) ; un trajet sélectionné hors de cette page s'affiche épinglé en haut de la liste.
- Le géocodage et le tracé OSRM dépendent de services publics tiers (Nominatim, OSRM demo server) : limiter la fréquence d'usage et prévoir une dégradation possible si ces services sont indisponibles.

## Développement sans Docker

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# frontend (autre terminal)
cd frontend
npm install
npm run dev
```

En mode `npm run dev`, le frontend proxifie `/api` vers `http://backend:8000` (adapter `vite.config.js` en `http://localhost:8000` si le backend n'est pas lancé via Docker).

## License

Projet personnel, sans licence spécifique définie — à adapter selon vos besoins si vous le rendez public.
