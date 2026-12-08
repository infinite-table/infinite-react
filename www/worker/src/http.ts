/** An error the API answers with: its status and a message for the user */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // answers depend on who asks (the Authorization header)
      'cache-control': 'private, no-store',
      ...headers,
    },
  });
}

/** the JSON body of a request, refused above `maxBytes` */
export async function readJson(request: Request, maxBytes: number) {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw tooLarge(maxBytes);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw tooLarge(maxBytes);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, 'The request body is not JSON.');
  }
}

function tooLarge(maxBytes: number) {
  return new HttpError(
    413,
    `A saved grid can be at most ${Math.round(maxBytes / 1000)} KB.`,
  );
}
