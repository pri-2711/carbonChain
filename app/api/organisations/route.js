import organisations from "@/data/plantation-organisations.json";

// GET: plantation organisations whose contact details were checked on their own websites.
export async function GET() {
  return Response.json(organisations);
}
