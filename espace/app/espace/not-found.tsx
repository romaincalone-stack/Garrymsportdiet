import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>Page introuvable</h1>
      <p>Ce contenu n&apos;existe pas ou n&apos;est plus publié.</p>
      <Link className="btn" href="/espace">Retour à l&apos;accueil</Link>
    </>
  );
}
