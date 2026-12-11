import Link from "next/link";

export default function CtaLink({ href, className = "", children }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-3 rounded-full bg-forest text-center text-white transition hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-leaf ${className}`}
    >
      {children}
    </Link>
  );
}
