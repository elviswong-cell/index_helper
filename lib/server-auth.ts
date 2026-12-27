import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";

/**
 * Sign-in checks for API routes. Verifying an ID token only needs the project
 * id (Google's public keys do the rest), so no service account is required.
 */
const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "minds-56fa1";

export interface Caller {
  token: string;
  claims: DecodedIdToken;
}

/** The signed-in caller, or null when the token is missing, expired or invalid. */
export async function getCaller(req: Request): Promise<Caller | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const app = getApps()[0] ?? initializeApp({ projectId: PROJECT_ID });
  try {
    return { token, claims: await getAuth(app).verifyIdToken(token) };
  } catch {
    return null;
  }
}

/** Same test as isAdmin() in firestore.rules. */
export function isAdminCaller(caller: Caller): boolean {
  return caller.claims.admin === true;
}

/**
 * True when an admin has confirmed this person for at least one job. Reads
 * their own registrations with their own token, so firestore.rules applies.
 */
export async function hasConfirmedRegistration(caller: Caller): Promise<boolean> {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const base = emulator ? `http://${emulator}` : "https://firestore.googleapis.com";
  const res = await fetch(
    `${base}/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`,
    {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${caller.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "registrations" }],
          select: { fields: [{ fieldPath: "status" }] },
          where: {
            fieldFilter: {
              field: { fieldPath: "userId" },
              op: "EQUAL",
              value: { stringValue: caller.claims.uid },
            },
          },
        },
      }),
    },
  );
  if (!res.ok) throw new Error(`Registration lookup failed: ${res.status}`);
  const rows = (await res.json()) as {
    document?: { fields?: { status?: { stringValue?: string } } };
  }[];
  return rows.some((r) => r.document?.fields?.status?.stringValue === "confirmed");
}
