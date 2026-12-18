import { handleApi } from "@/lib/api/router";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  return handleApi(req);
}

export async function POST(req: Request) {
  return handleApi(req);
}

export async function PUT(req: Request) {
  return handleApi(req);
}

export async function DELETE(req: Request) {
  return handleApi(req);
}

export async function PATCH(req: Request) {
  return handleApi(req);
}

export async function OPTIONS(req: Request) {
  return handleApi(req);
}
