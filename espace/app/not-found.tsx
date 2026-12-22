import Link from "next/link";
import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <AuthCard lazyLogo title="Page introuvable" lead="Cette page n'existe pas ou n'existe plus. Vérifiez l'adresse, ou repartez d'ici."
      foot={<a href="/">Retour au site</a>}>
      <Link className="btn block" href="/connexion">Mon espace</Link>
    </AuthCard>
  );
}
