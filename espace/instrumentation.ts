// Au démarrage du serveur : effacement des données arrivées à la fin de leur durée de conservation, puis toutes les heures.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { purgeExpired } = await import("./lib/retention");
  const purge = () => purgeExpired().catch(e => console.error("Effacement des données expirées impossible :", e instanceof Error ? e.message : e));
  setTimeout(purge, 60_000).unref();
  setInterval(purge, 60 * 60_000).unref();
}
