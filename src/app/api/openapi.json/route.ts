import { generateDocument } from "@/api/openapi";

export function GET() {
  return Response.json(generateDocument());
}
