"use client";
import { Trouble } from "@/components/trouble";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <Trouble error={error} retry={retry} home="/espace" homeLabel="Retour à l'accueil" />;
}
