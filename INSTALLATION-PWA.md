# Peugeot Trips sur Raspberry Pi et Galaxy S24

## Mise à jour sans changer de base
Conserver le dossier et le nom du projet Docker Compose actuel. Dans son dossier, avant de remplacer les fichiers, faire une sauvegarde cohérente en dehors du projet.

```sh
docker compose stop backend
docker compose cp backend:/data ./sauvegarde-data
docker compose start backend
```

Conserver une copie du code existant et du .env. Mettre à jour les sources dans le même répertoire. Ne pas supprimer le volume trips_data ni lancer down -v. Aucune migration supplémentaire. Attention, le code d'origine dans backend/app/main.py peut recréer les tables sur une ancienne base dont travel_time_s est obligatoire. Conserver la sauvegarde. Ne pas démarrer sous un autre nom de projet, qui pourrait créer un volume vide.

## Si un reverse proxy HTTPS existe déjà
```sh
docker compose up -d --build
```
Utiliser une origine HTTPS de confiance dédiée à l'application à la racine /, pointant vers le port 8095. Autoriser les POST jusqu’à 50 Mio, formulaire compris. Laisser passer les redirections relatives. Ne pas configurer de redirection vers une page de connexion pendant le partage. Garder le service sur le réseau de confiance. L’API existante n'a pas d'authentification et permet aussi de supprimer les données. Ne jamais ouvrir les ports de l’application sur Internet.

## Option HTTPS locale si le Pi est uniquement en HTTP
Réserver une adresse IPv4 fixe au Pi. Ajouter dans le .env du dossier Compose la ligne PI_IP=192.168.1.42 en remplaçant l’adresse par celle du Pi. Les commandes suivantes ajoutent Caddy et conservent le port HTTP 8095.
```sh
docker compose -f docker-compose.yml -f compose.https.yml up -d --build
docker compose -f docker-compose.yml -f compose.https.yml cp https:/data/caddy/pki/authorities/local/root.crt ./peugeot-ca.crt
openssl x509 -in peugeot-ca.crt -noout -fingerprint -sha256
```
Si Caddy démarre encore, attendre puis répéter la copie. Utiliser les deux options -f lors des prochaines mises à jour avec Caddy. Copier uniquement le certificat public peugeot-ca.crt par USB depuis une machine de confiance. Ne jamais copier la clé privée. Installer une autorité de certification donne une confiance étendue à son détenteur. Choisir cette option uniquement si tu maîtrises le Pi et protèges son volume caddy_data. Sur le S24, chercher « Installer depuis le stockage » ou « Certificat CA » dans les paramètres de sécurité. Retirer cette autorité si elle n’est plus utilisée. Si tu préfères ne pas installer d’autorité, utiliser un reverse proxy avec certificat déjà reconnu.

## Installation Android
1. Ouvrir https://192.168.1.42:8445/ (adresse à remplacer) ou ton adresse HTTPS existante dans Chrome sur le Wi-Fi local. Aucune alerte de certificat ne doit apparaître. Vérifier /api/health et /manifest.json sur la même origine.
2. Menu Chrome, Ajouter à l’écran d’accueil, Installer. Un simple raccourci ne suffit pas. Si seule la création d’un raccourci est proposée, vérifier HTTPS, les icônes et la disponibilité de l’installation WebAPK sur ce téléphone. L’installation peut dépendre des services Chrome même pour un serveur LAN.
3. Depuis Mes fichiers, partager un .myp ou le fichier fictif sample-export.json renommé en test.myp (uniquement sur une base de test, il ajoute un véhicule DEMO). Puis essayer dans MyPeugeot, Paramètres, Données de conduite, Exporter, Peugeot Trips.
4. Le choix de Peugeot Trips lance immédiatement l’import sur le Pi. Le tableau de bord indique la progression et les nouveaux trajets. Aucun service d’accessibilité requis. Le serveur doit être accessible au moment du partage. Aucune file d’attente hors ligne. Si le partage échoue, utiliser le bouton d’import manuel.
5. Le filtre application/octet-stream peut afficher Peugeot Trips pour d'autres fichiers. Ne partager que des exports de confiance. Le nouveau parcours ne fait appel à aucun serveur de transfert tiers. Les services existants du tableau de bord (cartographie, géocodage, polices) restent inchangés.

## Vérification côté serveur
Le serveur reçoit un fichier multipart file sur POST /api/import/share puis redirige en HTTP 303 vers le tableau de bord. Le même importeur traite les deux modes. Pour tester dans une base temporaire, depuis le dossier backend avec les dépendances installées, exécuter python test_share.py. La directive Nginx d'origine limite la requête à 50 Mio.

## Android sharing

Use a trusted private network. The API has no authentication. Keep the existing Compose project name and back up the SQLite volume before upgrading. With an existing trusted HTTPS proxy, use the standard Compose file and serve the app at the origin root. Otherwise set PI_IP in .env to the Raspberry Pi LAN address and run the following commands.

```sh
docker compose -f docker-compose.yml -f compose.https.yml up -d --build
docker compose -f docker-compose.yml -f compose.https.yml cp https:/data/caddy/pki/authorities/local/root.crt ./peugeot-ca.crt
```

Only install the public CA certificate on Android if you control the server and can protect its private key. Transfer it over a trusted channel. Open https://YOUR_PI_IP:8445/ in Chrome without certificate warnings and install the app as a WebAPK. In MyPeugeot, export your driving data and select Peugeot Trips. This immediately uploads the file and opens the dashboard. The server must be reachable. Manual imports still work over HTTP.
