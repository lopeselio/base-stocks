import Link from "next/link";
import { Pip } from "@/components/Pip";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <Pip mood="lost" size={112} />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">This page isn&apos;t in the basket</h1>
      <p className="mt-2 text-muted">The address may be wrong, or the basket wasn&apos;t made by Punnet&apos;s factory.</p>
      <Link href="/markets" className="mt-6 rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-hover">
        Browse baskets
      </Link>
    </div>
  );
}
