// Déclencheur des sondes : GitHub saute la plupart des tâches planifiées des petits dépôts (2 passages
// en 22 h au lieu de ~260), alors que les déclenchements manuels (workflow_dispatch) sont toujours
// exécutés. Ce Worker lance donc le workflow `probe` toutes les 5 minutes (cron de wrangler.toml).
// Secret GITHUB_TOKEN : token « fine-grained » limité au dépôt serverako-status, permission Actions en
// écriture et rien d'autre. Pas de route HTTP publique (workers_dev = false, pas de handler fetch).

const REPO = 'heriniaina-rak/serverako-status';
const WORKFLOW = 'probe.yml';

const worker = {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(dispatch(env));
  },
};
export default worker;

async function dispatch(env) {
  if (!env.GITHUB_TOKEN) throw new Error('secret GITHUB_TOKEN absent (wrangler secret put GITHUB_TOKEN)');
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'serverako-status-trigger',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  // 204 attendu ; une erreur apparaît dans les logs du Worker (wrangler tail, onglet Logs du dashboard).
  if (res.status !== 204) throw new Error(`GitHub a répondu ${res.status} : ${(await res.text()).slice(0, 200)}`);
}
