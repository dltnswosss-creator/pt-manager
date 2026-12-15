import { NextRequest } from "next/server";
import { getSettings, updateSettings } from "@/lib/settings";

export async function GET() {
  const settings = await getSettings();
  return Response.json(settings);
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const settings = await updateSettings(body);
  return Response.json(settings);
}
