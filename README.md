# PumpGains — كول باش تولي غوووووول

**SUPPLEMENTS · GEAR · SPORT**

Application e-commerce front-end pour le marche marocain (prix en dirhams `DH`), dediee a la nutrition sportive, aux equipements de musculation, aux accessoires et aux vetements de sport.

## Lancer le projet en local

Open the project with the Live Server extension (right click on index.html > Open with Live Server). Les donnees initiales sont chargees depuis `data/seed.json` avec `fetch`, donc il faut un serveur local et ne pas ouvrir `index.html` directement en `file://`.

> **Note :** `crypto.subtle` (hachage PBKDF2 des mots de passe) exige une origine locale (`localhost` ou `127.0.0.1`) fournie par Live Server ou un autre serveur statique.

## Comptes de demonstration

Visibles sur la page de connexion lorsque `SHOW_DEMO_ACCOUNTS = true` dans `js/config.js` :

| Role | Email | Mot de passe |
| :--- | :--- | :--- |
| **Admin** | `admin@app.com` | `admin123` |
| **Client** | `user@app.com` | `user1234` |

Les anciens comptes de demonstration sont mis a jour automatiquement lors du prochain lancement, sans supprimer les autres donnees locales. Le mot de passe du compte client de demonstration passe de `user123` a `user1234`.

## Fonctionnalites principales

- **Catalogue 100 produits** sur 10 categories (Proteines, Creatine, Acides amines, Vitamines, Bruleurs, Halteres, Bancs/Cardio, Accessoires, Vetements, Sacs/Shakers), avec photos locales hors-ligne et images de secours SVG.
- **Boutique avancee** : recherche avec debounce de 300 ms apres la derniere frappe (suggestions a partir de 2 caracteres), filtres multi-criteres (categorie, marque, objectif, note min, prix max, stock), tri (dont meilleur *Pump Score*), pagination, vue grille/liste et skeletons.
- **Fiches produits & Signatures** :
  - **Pump Score (0-100)**, cout par dose et cout pour 25 g de proteines.
  - **Gorilla Coach (`#/coach`)** : calcul Mifflin-St Jeor (calories + macros + graphique Chart.js), construction gloutonne d'un stack adapte au budget en DH, ajout complet au panier en 1 clic.
  - **Gorilla Rank** : 5 paliers de fidelite (`Bebe Singe`, `Chimpanze`, `Orang-outan`, `Gorille`, `Dos Argente`) calcules sur les commandes livrees, avec remise automatique.
  - **Flash Pump** : 3 offres quotidiennes deterministes a `-20%` avec compte a rebours vers minuit (ou selection manuelle admin).
  - **Comparateur (`#/compare`)** : jusqu'a 3 produits cote a cote + radar Chart.js.
- **Panier, Coupons, Checkout WhatsApp & Facture PDF** : code promo saisissable depuis le panier ou le récapitulatif du checkout (vérification de l'activité, expiration, seuil minimum et limite d'utilisation), fusion panier invite/utilisateur, recalcul strict des prix depuis le catalogue, paiement a la livraison, message WhatsApp pre-rempli dans la langue active vers `+212776470690`, facture PDF generee localement via `html2pdf.js` (FR/AR RTL/EN).
- **Espace Administration (`#/admin/dashboard`)** : 6 KPIs animes, 6 graphiques Chart.js de types differents avec filtres periode/categorie, CRUD complet pour 5 entites (`Produits`, `Categories`, `Commandes`, `Utilisateurs`, `Coupons`) avec un `BaseRepository` unique, export CSV/PDF, parametres globaux, sauvegarde/restauration JSON et mode maintenance.
- **Multilingue & Themes** : Francais, Arabe (RTL complet via `dir="rtl"` et utilitaires logiques Tailwind `ms-*`/`me-*`/`ps-*`/`pe-*`), Anglais, theme sombre par defaut et theme clair.
  - Les libelles, le catalogue de demonstration (noms/descriptions/avis) et les parcours publics et d'administration sont localises. Le panneau d'administration permet de definir des textes distincts en FR/EN/AR pour la barre d'annonce et la banniere d'accueil.

## Accessibilite et validation W3C

- Les filtres de la boutique ont des libelles associes a leurs controles. Le tiroir panier retire ses descendants de l'ordre de focus lorsqu'il est ferme et rend le focus au bouton declencheur apres fermeture.
- Le formulaire d'inscription renseigne les attributs `autocomplete` correspondants et demande un choix explicite de ville.
- PumpGains est une SPA : `index.html` seul ne contient pas les vues generees en JavaScript. Pour les verifier avec le [Nu Html Checker](https://validator.w3.org/nu/), ouvre chaque route (`#/shop`, `#/coach`, `#/login`, `#/register`) dans le navigateur et soumets le HTML rendu via **Check by text input**. Recommence apres toute modification de balisage; les avertissements sont a distinguer des erreurs.

## Securite front-end (et limites honnetes)

Une application purement front-end stockee dans `localStorage` possede des **limites structurelles** : tout utilisateur ayant acces aux DevTools du navigateur peut inspecter ou modifier son `localStorage`, et il n'existe aucun serveur pour verifier l'integrite des jetons ou stocker des secrets. Dans ce cadre purement client, PumpGains applique les bonnes pratiques suivantes :

1. **PBKDF2 SHA-256 (100 000 iterations)** via `crypto.subtle` avec un sel aleatoire de 16 octets par utilisateur (aucun mot de passe en clair).
2. **Protection anti brute-force** : 5 echecs de connexion sur un email verrouillent les tentatives pendant 5 minutes.
3. **Jetons de session** generes par `crypto.getRandomValues` avec expiration (2h ou 7 jours avec *Rester connecte*) et re-validation dans `getCurrentUser()`.
4. **Gardes de routes et controle d'acces metier** : `requireAdmin()` est appele a l'entree de chaque fonction d'administration (jamais uniquement dans l'interface).
5. **Protection XSS & Validation** : echappement systematiquement applique via `esc()`, utilisation de `textContent`, bornage des nombres via `clampNumber()`, recalcul integral des prix du panier a partir du catalogue au checkout, champ honeypot a l'inscription et balise `<meta http-equiv="Content-Security-Policy">`.

## Notes d'implementation

- Les donnees sont persistees dans `localStorage` et une banniere indique l'etat de connexion. Il n'y a pas de service worker : le chargement complet de l'application hors-ligne n'est pas garanti, notamment au premier acces.
- Les visuels de marque (`assets/brand/*.png`), polices (`assets/fonts/*.ttf`) et bibliotheques JS (`libs/`) sont locaux. La webfont Tabler est chargee depuis jsDelivr et necessite une connexion pour afficher les icones.
