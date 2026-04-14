# job-recherche

> Application Node.js de recherche quotidienne d'emplois **Analyste en cybersécurité** (postes francophones au Canada) avec envoi automatique des résultats par courriel Gmail.

---

## ⚠️ LinkedIn – API officielle : la réalité

**LinkedIn n'offre pas d'API de recherche d'emplois publique et gratuite pour les développeurs individuels.**

L'API LinkedIn Jobs (Marketing Developer Platform) est réservée aux partenaires approuvés par LinkedIn et nécessite une demande formelle de partenariat corporate. Elle n'est **pas accessible** aux développeurs individuels sans contrat d'entreprise.

### Stratégie de remplacement choisie

Puisqu'aucune API officielle n'est accessible, l'adaptateur LinkedIn de cette application fonctionne en **mode fallback** : il scrape la page de résultats de recherche publique de LinkedIn (`https://www.linkedin.com/jobs/search/`) avec Cheerio (parseur HTML).

**Limitations importantes :**
- LinkedIn peut bloquer ou limiter les requêtes automatisées.
- La structure HTML peut changer à tout moment.
- Les Conditions d'utilisation de LinkedIn (section 8.2) **interdisent le scraping automatisé**. Utilisez cette fonctionnalité à titre personnel et non commercial uniquement, et à vos propres risques.
- Malgré ces contraintes, LinkedIn reste la source de **priorité la plus haute** dans l'application.

La même logique s'applique à **Indeed** (son API Publisher a été fermée) et aux autres sources (Jobboom, Jobillico, Workopolis) – toutes fonctionnent en mode fallback HTML.

---

## Table des matières

1. [Fonctionnalités](#fonctionnalités)
2. [Architecture](#architecture)
3. [Prérequis](#prérequis)
4. [Installation](#installation)
5. [Configuration](#configuration)
6. [Utilisation](#utilisation)
7. [Structure du projet](#structure-du-projet)
8. [Exemple de courriel HTML](#exemple-de-courriel-html)
9. [Limitations connues](#limitations-connues)

---

## Fonctionnalités

- 🔍 Recherche quotidienne automatique d'offres d'emploi (Analyste cybersécurité, postes francophones au Canada)
- 📋 Sources priorisées : LinkedIn → Indeed → Jobboom / Jobillico / Workopolis
- 🇫🇷 Détection de langue (franc) – seuls les postes en français sont retenus
- 🇨🇦 Filtrage géographique – Canada uniquement
- 📧 Envoi par Gmail (nodemailer + App Password)
- 🔁 Déduplication inter-sources et inter-exécutions (`data/sentJobs.json`)
- 📅 Planificateur node-cron configurable
- 🧪 Mode dry-run (affiche les résultats sans envoyer d'e-mail)
- 📝 Rapport de rejet détaillé (pourquoi un poste a été exclu)
- 🔄 Gestion des erreurs et retries (axios-retry)
- 📜 Logs structurés (winston)

---

## Architecture

```
Pattern Adapter par source
┌─────────────┐   ┌──────────┐   ┌──────────────┐
│  linkedin.js │   │ indeed.js│   │otherSources.js│
│  (fallback) │   │(fallback)│   │  (fallback)  │
└──────┬──────┘   └────┬─────┘   └──────┬───────┘
       │               │                │
       └───────────────┴────────────────┘
                       │  rawJobs[]
               ┌───────▼────────┐
               │ filterService  │  (role + pays + langue)
               └───────┬────────┘
               ┌───────▼────────┐
               │ dedupeService  │  (sentJobs.json)
               └───────┬────────┘
               ┌───────▼────────┐
               │  emailService  │  (Gmail SMTP)
               └────────────────┘
```

---

## Prérequis

- **Node.js >= 20** (LTS)
- Un compte **Gmail** avec la vérification en deux étapes activée
- Un **App Password Gmail** (voir https://myaccount.google.com/apppasswords)

---

## Installation

```bash
# 1. Cloner le dépôt
git clone https://github.com/dassierod/job-recherche.git
cd job-recherche

# 2. Installer les dépendances
npm install

# 3. Copier le fichier d'environnement
cp .env.example .env

# 4. Éditer .env avec vos informations Gmail
nano .env
```

---

## Configuration

Éditez le fichier `.env` :

| Variable | Description | Défaut |
|---|---|---|
| `GMAIL_USER` | Adresse Gmail | *(obligatoire)* |
| `GMAIL_APP_PASSWORD` | App Password Gmail | *(obligatoire)* |
| `RECIPIENT_EMAIL` | Adresse destinataire | = `GMAIL_USER` |
| `SEARCH_KEYWORDS` | Mots-clés séparés par virgule | voir `.env.example` |
| `COUNTRY_FILTER` | Filtre pays | `canada` |
| `ENABLE_LINKEDIN` | Activer LinkedIn | `true` |
| `ENABLE_INDEED` | Activer Indeed | `true` |
| `ENABLE_OTHER_SOURCES` | Activer Jobboom/Jobillico/Workopolis | `true` |
| `CRON_SCHEDULE` | Expression cron | `0 8 * * *` (08h00) |
| `DRY_RUN` | Mode test sans envoi | `false` |
| `HTTP_TIMEOUT_MS` | Timeout HTTP en ms | `15000` |
| `HTTP_RETRIES` | Nombre de retries | `3` |
| `LOG_LEVEL` | Niveau de logs | `info` |

---

## Utilisation

### Démarrage normal (avec planificateur)

```bash
npm start
```

L'application :
1. Effectue une recherche immédiatement au démarrage
2. Planifie les recherches suivantes selon `CRON_SCHEDULE` (par défaut : 08h00 chaque jour)

### Mode dry-run (sans envoi de courriel)

```bash
npm run dry-run
# ou
DRY_RUN=true npm start
```

### Exécution des tests

```bash
npm test
```

---

## Structure du projet

```
job-recherche/
├── index.js                  # Orchestrateur principal + planificateur cron
├── package.json
├── .env.example              # Variables d'environnement (template)
├── .gitignore
├── config/
│   └── config.js             # Configuration centralisée
├── sources/                  # Adaptateurs sources (pattern Adapter)
│   ├── linkedin.js           # LinkedIn (fallback – scraping HTML)
│   ├── indeed.js             # Indeed Canada (fallback – scraping HTML)
│   └── otherSources.js       # Jobboom, Jobillico, Workopolis (fallback)
├── services/
│   ├── emailService.js       # Envoi Gmail + génération HTML
│   ├── filterService.js      # Filtrage rôle / pays / langue
│   ├── dedupeService.js      # Déduplication (sentJobs.json)
│   └── languageService.js    # Détection de langue (franc)
├── utils/
│   └── logger.js             # Logger winston
├── data/
│   └── sentJobs.json         # Base de données locale (gitignored)
├── logs/                     # Fichiers de logs (gitignored)
└── tests/                    # Tests unitaires Jest
    ├── filterService.test.js
    ├── dedupeService.test.js
    ├── emailService.test.js
    └── adapters.test.js
```

---

## Exemple de courriel HTML

```
┌─────────────────────────────────────────────────────────┐
│  🔐 Offres – Analyste en cybersécurité                  │
│  lundi 10 juin 2024                                      │
│  [ 3 nouvelles offres trouvées ]                         │
├─────────────────────────────────────────────────────────┤
│  LinkedIn                                                │
│  ┌────────────────────────────────────────────────────┐ │
│  │ Analyste en cybersécurité                          │ │
│  │ 🏢 BanqueNationale  📍 Montréal, QC  📅 2024-06-09 │ │
│  │ Rejoignez notre équipe de cybersécurité...         │ │
│  │ [LinkedIn] [🇫🇷 Français]                          │ │
│  └────────────────────────────────────────────────────┘ │
│                                                          │
│  Indeed                                                  │
│  ┌────────────────────────────────────────────────────┐ │
│  │ Analyste sécurité informatique                     │ │
│  │ 🏢 InfoSec Québec  📍 Québec City, QC              │ │
│  │ [Indeed] [🇫🇷 Français]                            │ │
│  └────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────┤
│  Ce courriel a été généré automatiquement par            │
│  job-recherche.                                          │
└─────────────────────────────────────────────────────────┘
```

---

## Limitations connues

| Source | Statut | Limitation |
|---|---|---|
| **LinkedIn** | Fallback (scraping) | Pas d'API publique. Peut bloquer les requêtes. TOS interdisent le scraping. |
| **Indeed** | Fallback (scraping) | API Publisher fermée. Résultats partiels possibles. |
| **Jobboom** | Fallback (scraping) | Pas d'API. Structure HTML variable. |
| **Jobillico** | Fallback (scraping) | Pas d'API. Structure HTML variable. |
| **Workopolis** | Fallback (scraping) | Pas d'API. Structure HTML variable. |

### Recommandations pour une production robuste

1. **LinkedIn** : Demander l'accès au LinkedIn Marketing Developer Platform pour une API officielle.
2. **Indeed** : Contacter Indeed pour accès à une API partenaire.
3. **Alternative** : Utiliser des services tiers agrégateurs (ex. Adzuna API, JSearch RapidAPI).
4. Ajouter des délais aléatoires entre les requêtes (déjà en place dans les adaptateurs).
5. Utiliser des proxies rotatifs pour éviter les blocages (non inclus dans cette version).

---

*Projet développé à des fins personnelles et éducatives.*
