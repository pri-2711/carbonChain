import { buildTemplate } from "@/lib/server/workbook";

// GET: the blank workbook (instructions, example rows and an empty Households sheet).
export async function GET() {
  const file = await buildTemplate();
  return new Response(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="carbon-chain-community-template.xlsx"',
      "cache-control": "no-store",
    },
  });
}
