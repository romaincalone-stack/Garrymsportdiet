"use client";
import { Trouble } from "@/components/trouble";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <main className="auth"><div className="card"><Trouble error={error} retry={retry} home="/connexion" homeLabel="Aller à la connexion" /></div></main>;
}
