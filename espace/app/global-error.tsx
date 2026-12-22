"use client";
import "./globals.css";
import { Trouble } from "@/components/trouble";

// Dernier recours, quand la mise en page générale elle-même échoue : cette page apporte ses propres balises html et body.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <head><title>Un problème est survenu · GM Sport et Nutrition</title></head>
      <body><main className="auth"><div className="card"><Trouble error={error} retry={retry} home="/" homeLabel="Retour au site" /></div></main></body>
    </html>
  );
}
