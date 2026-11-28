# serverako-status.

Page de statut publique de Serverako (status.serverako.com, BACKLOG 9.8), hébergée sur Vercel, **hors de la machine Serverako** : elle reste lisible quand la plateforme est en panne.

## Fonctionnement

- **Sondes** : `.github/workflows/probe.yml` lance `scripts/probe.mjs` sur les URLs de `status.config.json`. Il est déclenché toutes les 5 minutes par le Worker Cloudflare `worker/` (`workflow_dispatch`) : GitHub saute la plupart des tâches planifiées des petits dépôts, le `schedule` du workflow ne reste qu'en secours. Un composant n'est en panne qu'après deux essais ratés à 5 s d'écart.
- **Historique** : `status.json` sur la branche `data` (état courant, mesures des dernières 24 h, cumul par jour sur 90 jours), réécrite en un seul commit à chaque passage. Vercel ne déploie pas cette branche (`vercel.json`).
- **Page** : `src/app/page.tsx` relit `status.json` au plus toutes les minutes (`cacheLife('minutes')`, URL `STATUS_DATA_URL`, par défaut le fichier brut de la branche `data` sur GitHub). Sans mesure depuis 20 minutes, elle annonce que les sondes sont en retard au lieu d'afficher un état périmé.
- **Alertes par email** : quand un composant change d'état (panne, puis rétablissement avec la durée), `scripts/probe.mjs` envoie un email par l'API Brevo. Un seul email par changement, pas un toutes les 5 minutes. Secrets du dépôt GitHub (Settings → Secrets and variables → Actions) : `BREVO_APIKEY`, `BREVO_SENDER_EMAIL` (expéditeur validé chez Brevo), `ALERT_TO` (adresses séparées par des virgules). Vercel n'en a pas besoin. Test : Actions → `probe` → *Run workflow* en cochant « Envoyer un email de test ». Si Brevo refuse l'envoi, le workflow échoue et GitHub envoie sa propre notification d'échec.
- **Incidents et maintenances** : un fichier Markdown par incident dans `incidents/` (voir `incidents/README.md`), publié par `git push`.

## Composants sondés

| id | URL | Attendu |
| --- | --- | --- |
| `apps` | `https://status-probe.serverako.com/` (nom inexistant) | toute réponse < 500 : Cloudflare, tunnel et Traefik répondent (502/530 = tunnel coupé) |
| `api` | `https://api.serverako.com/health` | 200 : l'API joint Postgres et Redis |
| `dashboard` | `https://app.serverako.com/` | 200 |
| `site` | `https://serverako.com/` | 200 |

## Worker de déclenchement (`worker/`)

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → *Generate new token* : dépôt `serverako-status` uniquement, permission **Actions : Read and write** (rien d'autre), expiration au choix (à renouveler avant échéance).
2. `cd worker && pnpm dlx wrangler login` (compte Cloudflare de serverako.com).
3. `pnpm dlx wrangler deploy`, puis `pnpm dlx wrangler secret put GITHUB_TOKEN` et coller le token.
4. Vérifier : onglet Actions du dépôt, un passage `workflow_dispatch` toutes les 5 minutes ; erreurs éventuelles dans `pnpm dlx wrangler tail`.

## Développement

```bash
pnpm install
node scripts/probe.mjs status.config.json /tmp/status.json   # une mesure locale
STATUS_DATA_FILE=/tmp/status.json pnpm dev
```

## Mise en place

1. Repo GitHub **public** (la page lit `status.json` sur raw.githubusercontent.com) avec les branches `main` et `data`.
2. Actions → workflow `probe` → *Run workflow* pour la première mesure. GitHub désactive les workflows planifiés d'un repo public après 60 jours sans activité : le réactiver depuis l'onglet Actions si la page annonce des sondes en retard.
3. Vercel : importer le repo (preset Next.js, aucune variable obligatoire), domaine `status.serverako.com`, puis chez Cloudflare un CNAME `status` → `cname.vercel-dns.com` **non proxifié** (il prime sur le joker `*.serverako.com` du tunnel).
