"use client";
import { useEffect } from "react";

/** Message affiché quand une page ou une action échoue. Le détail technique reste dans le journal du serveur. */
export function Trouble({ error, retry, home, homeLabel }: { error: unknown; retry: () => void; home: string; homeLabel: string }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <>
      <h1>Un problème est survenu</h1>
      <p role="alert">La page n&apos;a pas pu s&apos;afficher. Vos informations enregistrées ne sont pas perdues. Réessayez dans un instant.</p>
      {/* Lien simple : recharge toute l'application, même si l'affichage est bloqué */}
      <div className="row"><button type="button" className="btn" onClick={() => retry()}>Réessayer</button><a className="btn ghost" href={home}>{homeLabel}</a></div>
    </>
  );
}
